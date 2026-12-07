import { useState, type ReactNode } from "react";
import { Activity, Cpu, History, Lock, Power, RotateCcw, ShieldAlert, SlidersHorizontal } from "lucide-react";
import { Dialog } from "../components/Dialog";
import { StrategyLifecycleCard } from "../components/futures/StrategyLifecycleCard";
import {
  FUTURES_FEATURE_LABELS,
  useActivateEngineConfigVersionMutation,
  useGetEngineAuditQuery,
  useGetEngineConfigKeysQuery,
  useGetEngineConfigVersionsQuery,
  useGetEngineFlagsQuery,
  useRollbackEngineConfigMutation,
  useSetEngineFlagMutation,
  type AdminAuditEntryDto,
  type EngineFlagDto,
} from "../api/futuresApi";

/**
 * Admin > Futures controls. Feature switches for the Futures module, its versioned configuration and the audit trail.
 * A feature runs only when its server switch (env) AND its admin switch are on AND the module itself is on.
 * Nothing here can turn on live trading - that switch is locked off in this build.
 */

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—");

function Chip({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-solid px-2.5 py-0.5 text-[11px] font-bold ${
        on
          ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300"
          : "border-slate-300 bg-slate-100 text-slate-600 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-400"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${on ? "bg-emerald-500" : "bg-slate-400 dark:bg-slate-500"}`} aria-hidden />
      {children}
    </span>
  );
}

/** Why an admin-enabled flag still isn't effective. */
function blockedReason(flag: EngineFlagDto, master: EngineFlagDto | undefined): string | null {
  if (flag.locked) return "Locked off in this build";
  if (!flag.envMaster) return `Server switch off - set ${flag.key}=true in the server .env`;
  if (!flag.adminEnabled) return null;
  if (flag.key !== "FUTURES_ENABLED" && master && !master.effective) return "Needs the Futures module (FUTURES_ENABLED) on";
  return null;
}

function describeChange(entry: AdminAuditEntryDto): string {
  const enabled = (value: unknown) =>
    value && typeof value === "object" && "enabled" in value ? ((value as { enabled: boolean }).enabled ? "on" : "off") : null;
  const version = (value: unknown) =>
    value && typeof value === "object" && "version" in value ? (value as { version: number | null }).version : undefined;
  const b = enabled(entry.before);
  const a = enabled(entry.after);
  if (b !== null && a !== null) return `${b} → ${a}`;
  const bv = version(entry.before);
  const av = version(entry.after);
  if (av !== undefined) return `${bv === undefined ? "" : `${bv ?? "defaults"} → `}v${av}`;
  return "";
}

function ReasonDialog({
  title,
  subtitle,
  confirmLabel,
  busy,
  error,
  onConfirm,
  onClose,
}: {
  title: string;
  subtitle: string;
  confirmLabel: string;
  busy: boolean;
  error: string | null;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const valid = reason.trim().length >= 3;
  return (
    <Dialog
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <button
            type="button"
            className="inline-flex h-9 cursor-pointer items-center justify-center rounded-xl border border-solid border-slate-300 bg-white px-4 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-200 dark:hover:bg-[#1b202c]"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="button"
            className="inline-flex h-9 cursor-pointer items-center justify-center rounded-xl border-0 bg-[#2962ff] px-4 text-xs font-extrabold text-white shadow-[0_6px_16px_-4px_rgba(41,98,255,0.5)] transition hover:bg-[#1e53e5] disabled:cursor-not-allowed disabled:opacity-50"
            disabled={!valid || busy}
            onClick={() => onConfirm(reason.trim())}
          >
            {busy ? "Saving…" : confirmLabel}
          </button>
        </>
      }
    >
      <div data-dashboard-themed="true" className="text-slate-900 dark:text-slate-100">
        <label className="block text-xs font-bold text-slate-800 dark:text-slate-200" htmlFor="futures-reason">
          Reason (saved in the audit log)
        </label>
        <textarea
          id="futures-reason"
          className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white p-3 text-xs text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#2962ff] focus:ring-2 focus:ring-[#2962ff]/20 dark:border-[#2e3545] dark:bg-[#0f131a] dark:text-slate-100 dark:placeholder:text-slate-500"
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. start collecting contract data after the server audit"
        />
        {!valid && reason.length > 0 && (
          <p className="m-0 mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">At least 3 characters.</p>
        )}
        {error && (
          <p
            role="alert"
            className="m-0 mt-2.5 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300"
          >
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}

function FlagsCard() {
  const { data: flags, isLoading, isError } = useGetEngineFlagsQuery();
  const [setFlag, { isLoading: saving }] = useSetEngineFlagMutation();
  const [pending, setPending] = useState<EngineFlagDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const master = flags?.find((f) => f.key === "FUTURES_ENABLED");

  const confirm = async (reason: string) => {
    if (!pending) return;
    setError(null);
    try {
      await setFlag({ key: pending.key, enabled: !pending.adminEnabled, reason }).unwrap();
      setPending(null);
    } catch (e) {
      setError((e as { message?: string }).message ?? "Could not change the switch");
    }
  };

  return (
    <section
      className="admin-futures-panel admin-futures-flags overflow-hidden rounded-[20px] border border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)] dark:border-[#272c38]/90 dark:bg-[#171b24] dark:shadow-[0_14px_34px_-16px_rgba(0,0,0,0.85)]"
      aria-labelledby="futures-flags-title"
    >
      <div className="border-0 border-b border-solid border-slate-200 bg-[#f4f7fc] px-5 py-3.5 dark:border-[#272c38] dark:bg-[#141820]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-[#2962ff] dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-400">
              <Power size={16} aria-hidden />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="futures-flags-title" className="m-0 text-sm font-extrabold text-slate-950 dark:text-white">
                  Feature switches
                </h2>
                {master && <Chip on={master.effective}>Module {master.effective ? "on" : "off"}</Chip>}
                <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300">
                  <Lock size={11} aria-hidden />
                  Live trading locked off
                </span>
              </div>
              <p className="m-0 mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                A feature runs only when its <strong className="text-slate-900 dark:text-slate-200">server switch</strong> (set in{" "}
                <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-[10.5px] dark:bg-[#232938]">.env</code>) and{" "}
                <strong className="text-slate-900 dark:text-slate-200">admin switch</strong> are both on, and the Futures module itself is on.
              </p>
            </div>
          </div>
          {flags && (
            <span className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-700 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-300">
              {flags.filter((f) => f.effective).length} / {flags.length} running
            </span>
          )}
        </div>
      </div>

      {isLoading && <p className="m-0 px-5 py-6 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">Loading switches…</p>}
      {isError && (
        <p className="m-0 px-5 py-6 text-center text-xs font-semibold text-rose-600 dark:text-rose-400">
          Couldn&apos;t load the switches. The engine admin API may not be deployed on this server yet.
        </p>
      )}
      {flags && (
        <div className="admin-futures-table-scroll overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-0 border-b border-solid border-slate-200 bg-slate-50/70 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-400">
                <th className="px-5 py-2.5">Feature</th>
                <th className="px-3 py-2.5">Server switch</th>
                <th className="px-3 py-2.5">Admin switch</th>
                <th className="px-3 py-2.5">Running</th>
                <th className="px-5 py-2.5 text-right" aria-label="Action" />
              </tr>
            </thead>
            <tbody>
              {flags.map((flag) => {
                const blocked = blockedReason(flag, master);
                return (
                  <tr
                    key={flag.key}
                    className="border-0 border-b border-solid border-slate-200/80 transition-colors last:border-b-0 hover:bg-slate-50/70 dark:border-[#272c38]/75 dark:hover:bg-white/[0.02]"
                  >
                    <td className="px-5 py-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-950 dark:text-white">{FUTURES_FEATURE_LABELS[flag.key] ?? flag.key}</span>
                        <code className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:border-[#2e3545] dark:bg-[#12151c] dark:text-slate-400">
                          {flag.key}
                        </code>
                      </div>
                      <div className="mt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">{flag.description}</div>
                    </td>
                    <td className="px-3 py-2.5 align-middle">
                      <Chip on={flag.envMaster}>{flag.envMaster ? "On" : "Off"}</Chip>
                    </td>
                    <td className="px-3 py-2.5 align-middle">
                      <div className="flex flex-wrap items-center gap-2">
                        <Chip on={flag.adminEnabled}>{flag.adminEnabled ? "On" : "Off"}</Chip>
                        {flag.updatedAt && (
                          <span className="text-[11px] tabular-nums text-slate-400 dark:text-slate-500">{when(flag.updatedAt)}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 align-middle">
                      <Chip on={flag.effective}>{flag.effective ? "Running" : "Not running"}</Chip>
                      {blocked && <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{blocked}</div>}
                    </td>
                    <td className="px-5 py-2.5 text-right align-middle">
                      {flag.locked ? (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-500 dark:border-[#2e3545] dark:bg-[#12151c] dark:text-slate-400">
                          <Lock size={11} aria-hidden />
                          Locked
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setError(null);
                            setPending(flag);
                          }}
                          className={
                            flag.adminEnabled
                              ? "inline-flex h-7 cursor-pointer items-center justify-center rounded-lg border border-solid border-slate-300 bg-white px-3 text-[11px] font-bold text-slate-700 transition hover:bg-slate-50 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-200 dark:hover:bg-[#1c212c]"
                              : "inline-flex h-7 cursor-pointer items-center justify-center rounded-lg border-0 bg-[#2962ff] px-3 text-[11px] font-extrabold text-white shadow-[0_4px_12px_-3px_rgba(41,98,255,0.45)] transition hover:bg-[#1e53e5]"
                          }
                        >
                          {flag.adminEnabled ? "Turn off" : "Turn on"}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {pending && (
        <ReasonDialog
          title={`${pending.adminEnabled ? "Turn off" : "Turn on"} ${FUTURES_FEATURE_LABELS[pending.key] ?? pending.key}?`}
          subtitle={
            pending.adminEnabled
              ? "The feature stops within a few seconds."
              : pending.envMaster
                ? "The feature starts once the Futures module is on."
                : "The server switch is off, so this alone won't start it."
          }
          confirmLabel={pending.adminEnabled ? "Turn off" : "Turn on"}
          busy={saving}
          error={error}
          onConfirm={confirm}
          onClose={() => setPending(null)}
        />
      )}
    </section>
  );
}

function ConfigVersions({ configKey }: { configKey: string }) {
  const { data: versions } = useGetEngineConfigVersionsQuery(configKey);
  const [activate, { isLoading: activating }] = useActivateEngineConfigVersionMutation();
  const [rollback, { isLoading: rollingBack }] = useRollbackEngineConfigMutation();
  const [pending, setPending] = useState<{ kind: "activate"; version: number } | { kind: "rollback" } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const confirm = async (reason: string) => {
    if (!pending) return;
    setError(null);
    try {
      if (pending.kind === "activate") await activate({ key: configKey, version: pending.version, reason }).unwrap();
      else await rollback({ key: configKey, reason }).unwrap();
      setPending(null);
    } catch (e) {
      setError((e as { message?: string }).message ?? "Could not change the configuration");
    }
  };

  if (!versions) return null;
  return (
    <div className="mt-2">
      {versions.length === 0 ? (
        <p className="m-0 text-[11.5px] text-slate-500 dark:text-slate-400">No custom versions yet — engine defaults active.</p>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-[#272c38] dark:bg-[#171b24]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-0 border-b border-solid border-slate-200 bg-slate-50/80 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:border-[#272c38] dark:bg-[#141820] dark:text-slate-400">
                  <th className="px-3 py-2">Version</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Created</th>
                  <th className="px-3 py-2">Note</th>
                  <th className="px-3 py-2 text-right" aria-label="Action" />
                </tr>
              </thead>
              <tbody>
                {versions.map((v) => (
                  <tr
                    key={v.id}
                    className="border-0 border-b border-solid border-slate-200/80 last:border-b-0 dark:border-[#272c38]/75"
                  >
                    <td className="px-3 py-2 font-mono font-bold text-slate-950 dark:text-white">v{v.version}</td>
                    <td className="px-3 py-2">
                      <Chip on={v.status === "ACTIVE"}>{v.status.toLowerCase()}</Chip>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 tabular-nums text-slate-600 dark:text-slate-300">{when(v.createdAt)}</td>
                    <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{v.note ?? "—"}</td>
                    <td className="px-3 py-2 text-right">
                      {v.status !== "ACTIVE" && (
                        <button
                          type="button"
                          className="inline-flex h-7 cursor-pointer items-center rounded-lg border border-solid border-slate-300 bg-white px-2.5 text-[11px] font-bold text-[#2962ff] transition hover:bg-blue-50 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-blue-400 dark:hover:bg-blue-500/15"
                          onClick={() => {
                            setError(null);
                            setPending({ kind: "activate", version: v.version });
                          }}
                        >
                          Activate
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {versions.some((v) => v.status === "ARCHIVED" && v.activatedAt) && (
        <button
          type="button"
          className="mt-2 inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border border-solid border-slate-300 bg-white px-2.5 text-[11px] font-bold text-slate-700 transition hover:bg-slate-50 dark:border-[#363d4d] dark:bg-[#171b24] dark:text-slate-200 dark:hover:bg-[#1e2432]"
          onClick={() => {
            setError(null);
            setPending({ kind: "rollback" });
          }}
        >
          <RotateCcw size={12} />
          Roll back to the previous version
        </button>
      )}
      {pending && (
        <ReasonDialog
          title={pending.kind === "activate" ? `Activate ${configKey} v${pending.version}?` : `Roll back ${configKey}?`}
          subtitle={
            pending.kind === "activate"
              ? "The current version is archived, not deleted - you can roll back."
              : "Re-activates the version that was live before the current one."
          }
          confirmLabel={pending.kind === "activate" ? "Activate" : "Roll back"}
          busy={activating || rollingBack}
          error={error}
          onConfirm={confirm}
          onClose={() => setPending(null)}
        />
      )}
    </div>
  );
}

function ConfigCard() {
  const { data: keys, isError } = useGetEngineConfigKeysQuery();
  return (
    <section
      className="admin-futures-panel admin-futures-config flex flex-col overflow-hidden rounded-[20px] border border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)] dark:border-[#272c38]/90 dark:bg-[#171b24] dark:shadow-[0_14px_34px_-16px_rgba(0,0,0,0.85)]"
      aria-labelledby="futures-config-title"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-0 border-b border-solid border-slate-200 bg-[#f4f7fc] px-5 py-3.5 dark:border-[#272c38] dark:bg-[#141820]">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-600 dark:border-indigo-500/35 dark:bg-indigo-500/15 dark:text-indigo-400">
            <SlidersHorizontal size={16} aria-hidden />
          </span>
          <div>
            <h2 id="futures-config-title" className="m-0 text-sm font-extrabold text-slate-950 dark:text-white">
              Configuration versions
            </h2>
            <p className="m-0 mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Immutable thresholds &amp; risk limits with one-click rollback.
            </p>
          </div>
        </div>
        {keys && (
          <span className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-700 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-300">
            {keys.length} scopes
          </span>
        )}
      </div>

      <div className="flex-1 p-4">
        {isError && <p className="m-0 py-4 text-center text-xs font-semibold text-rose-600 dark:text-rose-400">Couldn&apos;t load the configuration.</p>}
        {keys && keys.length === 0 && (
          <p className="m-0 rounded-2xl border border-dashed border-slate-300 bg-[#f8fafd] px-4 py-6 text-center text-xs font-semibold text-slate-500 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-400">
            No Futures settings are registered yet.
          </p>
        )}
        {keys && keys.length > 0 && (
          <div className="flex flex-col gap-2.5">
            {keys.map((k) => (
              <div
                key={k.key}
                className="rounded-xl border border-slate-200 bg-[#f8fafd] p-3 dark:border-[#272c38] dark:bg-[#12151c]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <code className="rounded-md border border-slate-300 bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-slate-950 dark:border-[#363d4d] dark:bg-[#171b24] dark:text-white">
                    {k.key}
                  </code>
                  <span className="rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[10.5px] font-bold text-slate-600 dark:border-[#363d4d] dark:bg-[#171b24] dark:text-slate-300">
                    {k.activeVersion === null ? "Defaults in use" : `Live: v${k.activeVersion} · ${when(k.activatedAt)}`}
                  </span>
                </div>
                <p className="m-0 mt-1 text-[11.5px] leading-snug text-slate-600 dark:text-slate-400">{k.description}</p>
                <ConfigVersions configKey={k.key} />
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function AuditCard() {
  const { data: entries, isError } = useGetEngineAuditQuery({ limit: 50 });
  return (
    <section
      className="admin-futures-panel admin-futures-audit flex flex-col overflow-hidden rounded-[20px] border border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)] dark:border-[#272c38]/90 dark:bg-[#171b24] dark:shadow-[0_14px_34px_-16px_rgba(0,0,0,0.85)]"
      aria-labelledby="futures-audit-title"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-0 border-b border-solid border-slate-200 bg-[#f4f7fc] px-5 py-3.5 dark:border-[#272c38] dark:bg-[#141820]">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-200 bg-cyan-50 text-cyan-700 dark:border-cyan-500/35 dark:bg-cyan-500/15 dark:text-cyan-400">
            <History size={16} aria-hidden />
          </span>
          <div>
            <h2 id="futures-audit-title" className="m-0 text-sm font-extrabold text-slate-950 dark:text-white">
              Audit log
            </h2>
            <p className="m-0 mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Immutable record of every switch and config change, newest first.
            </p>
          </div>
        </div>
        {entries && (
          <span className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-700 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-300">
            {entries.length} entries
          </span>
        )}
      </div>

      {isError && <p className="m-0 px-5 py-6 text-center text-xs font-semibold text-rose-600 dark:text-rose-400">Couldn&apos;t load the audit log.</p>}
      {entries && entries.length === 0 && (
        <p className="m-0 px-5 py-8 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">No changes yet.</p>
      )}
      {entries && entries.length > 0 && (
        <div className="admin-futures-table-scroll max-h-[440px] flex-1 overflow-auto">
          <table className="w-full min-w-[540px] border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10">
              <tr className="border-0 border-b border-solid border-slate-200 bg-slate-50 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-400">
                <th className="px-4 py-2.5">When</th>
                <th className="px-3 py-2.5">Who</th>
                <th className="px-3 py-2.5">What</th>
                <th className="px-3 py-2.5">Change</th>
                <th className="px-4 py-2.5">Reason</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr
                  key={e.id}
                  className="border-0 border-b border-solid border-slate-200/80 last:border-b-0 hover:bg-slate-50/70 dark:border-[#272c38]/75 dark:hover:bg-white/[0.02]"
                >
                  <td className="whitespace-nowrap px-4 py-2.5 text-[11.5px] tabular-nums text-slate-600 dark:text-slate-300">
                    {when(e.createdAt)}
                  </td>
                  <td className="max-w-[130px] truncate px-3 py-2.5 font-mono text-[11px] text-slate-700 dark:text-slate-300" title={e.actorId ?? "system"}>
                    {e.actorId ?? "system"}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-bold capitalize text-slate-950 dark:text-white">{e.action.replace(/_/g, " ").toLowerCase()}</div>
                    <code className="mt-0.5 inline-block font-mono text-[10.5px] text-slate-500 dark:text-slate-400">{e.entityId}</code>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    {describeChange(e) ? (
                      <span className="inline-flex rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-bold text-[#2962ff] dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-300">
                        {describeChange(e)}
                      </span>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500">—</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-slate-700 dark:text-slate-200">{e.reason ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function FuturesSummaryStrip() {
  const { data: flags } = useGetEngineFlagsQuery();
  const { data: keys } = useGetEngineConfigKeysQuery();
  const { data: audit } = useGetEngineAuditQuery({ limit: 50 });

  const master = flags?.find((f) => f.key === "FUTURES_ENABLED");
  const runningCount = flags?.filter((f) => f.effective).length ?? 0;
  const totalFlags = flags?.length ?? 0;
  const customConfigs = keys?.filter((k) => k.activeVersion !== null).length ?? 0;

  return (
    <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <div className="rounded-2xl border border-slate-300/90 border-t-[3px] border-t-emerald-500 bg-white p-4 shadow-sm dark:border-[#272c38] dark:border-t-emerald-500 dark:bg-[#171b24]">
        <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <span>Active Features</span>
          <Activity size={13} className="text-emerald-500" aria-hidden />
        </div>
        <div className="mt-1.5 flex items-baseline justify-between">
          <span className="text-2xl font-extrabold tabular-nums text-slate-950 dark:text-white">
            {runningCount} <span className="text-sm font-semibold text-slate-400">/ {totalFlags}</span>
          </span>
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Running now</span>
        </div>
      </div>

      <div
        className={`rounded-2xl border border-slate-300/90 border-t-[3px] bg-white p-4 shadow-sm dark:border-[#272c38] dark:bg-[#171b24] ${
          master?.effective ? "border-t-[#2962ff] dark:border-t-[#2962ff]" : "border-t-amber-500 dark:border-t-amber-500"
        }`}
      >
        <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <span>Master Module</span>
          <Power size={13} className={master?.effective ? "text-[#2962ff]" : "text-amber-500"} aria-hidden />
        </div>
        <div className="mt-1.5 flex items-baseline justify-between">
          <span className="text-2xl font-extrabold text-slate-950 dark:text-white">{master?.effective ? "Online" : "Offline"}</span>
          <span className="font-mono text-[11px] font-bold text-slate-500 dark:text-slate-400">FUTURES_ENABLED</span>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-300/90 border-t-[3px] border-t-indigo-500 bg-white p-4 shadow-sm dark:border-[#272c38] dark:border-t-indigo-500 dark:bg-[#171b24]">
        <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <span>Config Profiles</span>
          <SlidersHorizontal size={13} className="text-indigo-500" aria-hidden />
        </div>
        <div className="mt-1.5 flex items-baseline justify-between">
          <span className="text-2xl font-extrabold tabular-nums text-slate-950 dark:text-white">{keys?.length ?? 0}</span>
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {customConfigs > 0 ? `${customConfigs} versioned` : "Engine defaults"}
          </span>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-300/90 border-t-[3px] border-t-cyan-500 bg-white p-4 shadow-sm dark:border-[#272c38] dark:border-t-cyan-500 dark:bg-[#171b24]">
        <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <span>Audit Trail</span>
          <History size={13} className="text-cyan-500" aria-hidden />
        </div>
        <div className="mt-1.5 flex items-baseline justify-between">
          <span className="text-2xl font-extrabold tabular-nums text-slate-950 dark:text-white">{audit?.length ?? 0}</span>
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Logged actions</span>
        </div>
      </div>
    </section>
  );
}

export function AdminFuturesPage() {
  return (
    <div
      data-dashboard-themed="true"
      className="admin-futures-page min-h-full bg-[#eaeff7] pb-10 text-slate-900 transition-colors dark:bg-[#0f1115] dark:text-slate-100"
    >
      {/* ── TOP STATUS RIBBON ─────────────────────────────────────────────── */}
      <div className="border-0 border-b border-solid border-slate-300/90 bg-white px-4 py-2 text-xs text-slate-700 shadow-[0_1px_4px_rgba(15,23,42,0.04)] dark:border-[#272c38]/90 dark:bg-[#12151c] dark:text-slate-400 sm:px-6">
        <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2962ff]" aria-hidden />
              Futures Engine Control Plane
            </span>
            <span className="opacity-35">|</span>
            <span className="font-semibold">Options engine unaffected</span>
          </div>
          <span className="rounded-full border border-slate-300 bg-slate-50 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 dark:border-[#363d4d] dark:bg-[#171b24] dark:text-slate-300">
            Audited Control Plane
          </span>
        </div>
      </div>

      <div className="page admin-futures-content flex flex-col gap-5 pt-5">
        {/* ── COMMAND HERO HEADER ─────────────────────────────────────────── */}
        <header>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-blue-700 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-400">
            <Cpu size={11} aria-hidden /> Module Governance
          </span>
          <h1 className="m-0 mt-1.5 text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white sm:text-[1.75rem]">
            Futures controls
          </h1>
          <p className="m-0 mt-1 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Switches, settings and audit trail for the Futures module. Options are not affected by anything on this page.
          </p>
        </header>

        {/* ── KPI SUMMARY STRIP ───────────────────────────────────────────── */}
        <FuturesSummaryStrip />

        {/* ── DEVELOPMENT GUARD CALLOUT ───────────────────────────────────── */}
        <div
          role="note"
          className="flex items-center gap-3 rounded-2xl border border-solid border-amber-300/90 border-l-[4px] border-l-amber-500 bg-amber-50/75 px-4 py-3 text-xs leading-relaxed text-amber-950 shadow-sm dark:border-amber-500/30 dark:border-l-amber-500 dark:bg-amber-500/[0.08] dark:text-amber-100"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-amber-300 bg-amber-100 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/20 dark:text-amber-300">
            <ShieldAlert size={15} aria-hidden />
          </span>
          <p className="m-0">
            Futures is in development. Turn features on in order (module, then market data) and only after the server checks in the plan are done. Live order placement does not exist in this build.
          </p>
        </div>

        {/* ── FEATURE SWITCHES ────────────────────────────────────────────── */}
        <FlagsCard />

        {/* ── STRATEGY LIFECYCLE: approval / suspension ─────────────────────── */}
        <StrategyLifecycleCard />

        {/* ── BENTO 2-COLUMN BOTTOM ROW: CONFIG VERSIONS + AUDIT LOG ──────── */}
        <div className="admin-futures-workspace grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="xl:col-span-5">
            <ConfigCard />
          </div>
          <div className="xl:col-span-7">
            <AuditCard />
          </div>
        </div>
      </div>
    </div>
  );
}
