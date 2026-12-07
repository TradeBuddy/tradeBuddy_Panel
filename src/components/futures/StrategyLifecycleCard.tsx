import { useMemo, useState, type ReactNode } from "react";
import { GitBranch } from "lucide-react";
import { Dialog } from "../Dialog";
import {
  useGetFuturesLifecycleQuery,
  usePromoteFuturesStrategyMutation,
  type StrategyLifecycleRowDto,
  type StrategyLifecycleState,
} from "../../api/futuresApi";

/**
 * Admin > Futures: every strategy version x style x side with its lifecycle. Only ACTIVE can make a live setup READY.
 * HISTORICAL_PASSED / PAPER_TESTING / VALIDATED collect forward paper trades without ever being READY. Approval is
 * offered only for VALIDATED (the server re-checks the evidence); suspension is always allowed.
 */

const STATES: StrategyLifecycleState[] = ["ACTIVE", "VALIDATED", "PAPER_TESTING", "HISTORICAL_PASSED", "BACKTESTING", "SUSPENDED", "FAILED", "RESEARCH"];

const TONE: Record<StrategyLifecycleState, string> = {
  ACTIVE: "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300",
  VALIDATED: "border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-300",
  PAPER_TESTING: "border-cyan-300 bg-cyan-50 text-cyan-800 dark:border-cyan-500/35 dark:bg-cyan-500/15 dark:text-cyan-300",
  HISTORICAL_PASSED: "border-cyan-300 bg-cyan-50 text-cyan-800 dark:border-cyan-500/35 dark:bg-cyan-500/15 dark:text-cyan-300",
  BACKTESTING: "border-slate-300 bg-slate-50 text-slate-700 dark:border-[#363d4d] dark:bg-[#171b24] dark:text-slate-300",
  RESEARCH: "border-slate-300 bg-slate-50 text-slate-500 dark:border-[#363d4d] dark:bg-[#171b24] dark:text-slate-400",
  SUSPENDED: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300",
  FAILED: "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300",
};

const label = (s: string) => s.replace(/_/g, " ").toLowerCase();
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—");

function Badge({ state }: { state: StrategyLifecycleState }) {
  return <span className={`inline-flex whitespace-nowrap rounded-md border px-2 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wide ${TONE[state]}`}>{label(state)}</span>;
}

function ActionButton({ children, onClick, danger }: { children: ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-7 cursor-pointer items-center rounded-lg border border-solid px-2.5 text-[11px] font-extrabold transition ${danger ? "border-amber-300 bg-white text-amber-800 hover:bg-amber-50 dark:border-amber-500/35 dark:bg-[#12151c] dark:text-amber-300" : "border-blue-300 bg-[#2962ff] text-white hover:bg-[#1e53e5] dark:border-blue-500/40"}`}
    >
      {children}
    </button>
  );
}

function ConfirmDialog({ row, toState, onClose }: { row: StrategyLifecycleRowDto; toState: "ACTIVE" | "SUSPENDED"; onClose: () => void }) {
  const [promote, { isLoading }] = usePromoteFuturesStrategyMutation();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const valid = reason.trim().length >= 3;
  const confirm = async () => {
    setError(null);
    try {
      await promote({ profile: row.profile, strategyId: row.strategyId, side: row.side, toState, reason: reason.trim() }).unwrap();
      onClose();
    } catch (e) {
      setError((e as { message?: string; data?: { message?: string } }).data?.message ?? (e as { message?: string }).message ?? "Could not change the lifecycle");
    }
  };
  const name = `${row.strategyId} ${row.side} · ${label(row.profile)} · v${row.strategyVersion}`;
  return (
    <Dialog
      title={toState === "ACTIVE" ? "Approve for live recommendations" : "Suspend strategy"}
      subtitle={name}
      onClose={onClose}
      busy={isLoading}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={isLoading} className="inline-flex h-9 cursor-pointer items-center rounded-xl border border-solid border-slate-300 bg-white px-4 text-xs font-bold text-slate-700 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-200">
            Cancel
          </button>
          <button type="button" onClick={confirm} disabled={!valid || isLoading} className="inline-flex h-9 cursor-pointer items-center rounded-xl border-0 bg-[#2962ff] px-4 text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50">
            {isLoading ? "Saving…" : toState === "ACTIVE" ? "Approve" : "Suspend"}
          </button>
        </>
      }
    >
      <div className="text-xs text-slate-800 dark:text-slate-200">
        <p className="m-0 mb-2 leading-relaxed">
          {toState === "ACTIVE"
            ? `Setups from this strategy version can become READY for users. ${row.historicalTrades} historical trades, ${row.forward.completed} forward paper trades. The server re-checks the evidence before saving.`
            : "This version stops making READY setups and stops paper trading. Turning it back on needs a fresh validation and another approval."}
        </p>
        <label htmlFor="lifecycle-reason" className="block font-bold">Reason (saved with the decision)</label>
        <textarea id="lifecycle-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white p-3 text-xs text-slate-900 outline-none focus:border-[#2962ff] dark:border-[#2e3545] dark:bg-[#0f131a] dark:text-slate-100" />
        {error && <p role="alert" className="m-0 mt-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 font-semibold text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300">{error}</p>}
      </div>
    </Dialog>
  );
}

export function StrategyLifecycleCard() {
  const { data, isLoading, isError } = useGetFuturesLifecycleQuery();
  const [filter, setFilter] = useState<StrategyLifecycleState | "ALL">("ALL");
  const [pending, setPending] = useState<{ row: StrategyLifecycleRowDto; toState: "ACTIVE" | "SUSPENDED" } | null>(null);
  const rows = useMemo(() => {
    const order = (s: StrategyLifecycleState) => STATES.indexOf(s);
    return (data?.rows ?? []).filter((r) => filter === "ALL" || r.state === filter).sort((a, b) => order(a.state) - order(b.state) || a.strategyId.localeCompare(b.strategyId) || a.profile.localeCompare(b.profile));
  }, [data, filter]);

  return (
    <section
      className="admin-futures-panel overflow-hidden rounded-[20px] border border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)] dark:border-[#272c38]/90 dark:bg-[#171b24]"
      aria-labelledby="futures-lifecycle-title"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-0 border-b border-solid border-slate-200 bg-[#f4f7fc] px-5 py-3.5 dark:border-[#272c38] dark:bg-[#141820]">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-400">
            <GitBranch size={16} aria-hidden />
          </span>
          <div>
            <h2 id="futures-lifecycle-title" className="m-0 text-sm font-extrabold text-slate-950 dark:text-white">Strategy lifecycle</h2>
            <p className="m-0 mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Only ACTIVE strategies can make a setup READY. {data?.requireApproval ? "Activation needs an administrator's approval." : "Approval is switched off in config - VALIDATED goes ACTIVE automatically."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by lifecycle">
          {(["ALL", ...STATES] as const).map((s) => {
            const n = s === "ALL" ? data?.rows.length ?? 0 : data?.counts[s] ?? 0;
            if (s !== "ALL" && n === 0) return null;
            return (
              <button
                key={s}
                type="button"
                aria-pressed={filter === s}
                onClick={() => setFilter(s)}
                className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-solid px-2.5 text-[11px] font-bold ${filter === s ? "border-[#2962ff] bg-[#2962ff] text-white" : "border-slate-300 bg-white text-slate-700 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-300"}`}
              >
                {s === "ALL" ? "All" : label(s)} <span className="tabular-nums opacity-75">{n}</span>
              </button>
            );
          })}
        </div>
      </div>

      {isLoading && <p className="m-0 px-5 py-6 text-center text-xs text-slate-500">Loading…</p>}
      {isError && <p className="m-0 px-5 py-6 text-center text-xs font-semibold text-rose-600 dark:text-rose-400">Couldn&apos;t load the strategy lifecycle.</p>}
      {data && (
        <div className="max-h-[520px] overflow-auto">
          <table className="w-full min-w-[900px] border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10">
              <tr className="border-0 border-b border-solid border-slate-200 bg-slate-50 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-400">
                <th className="px-4 py-2.5">Strategy</th>
                <th className="px-3 py-2.5">Style</th>
                <th className="px-3 py-2.5">Lifecycle</th>
                <th className="px-3 py-2.5 text-right">History trades</th>
                <th className="px-3 py-2.5 text-right">Forward paper</th>
                <th className="px-3 py-2.5">Validated</th>
                <th className="px-3 py-2.5">Why</th>
                <th className="px-4 py-2.5"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.profile}:${r.strategyId}:${r.side}`} className="border-0 border-b border-solid border-slate-200/80 last:border-b-0 dark:border-[#272c38]/75">
                  <td className="px-4 py-2.5">
                    <div className="font-bold text-slate-950 dark:text-white">{r.strategyId} <span className={r.side === "BUY" ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}>{r.side}</span></div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{r.strategyName} · v{r.strategyVersion}{r.enabled ? "" : " · not enabled"}</div>
                  </td>
                  <td className="px-3 py-2.5 capitalize text-slate-700 dark:text-slate-300">{label(r.profile)}</td>
                  <td className="px-3 py-2.5"><Badge state={r.state} /></td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{r.historicalTrades}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{r.forward.completed} / {r.forward.required}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-slate-600 dark:text-slate-300">
                    {when(r.validatedAt)}
                    {r.validationStale && <span className="ml-1 font-bold text-amber-700 dark:text-amber-400">stale</span>}
                  </td>
                  <td className="max-w-[340px] px-3 py-2.5 text-slate-700 dark:text-slate-200">
                    {r.reason}
                    {r.promotion && <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">Last decision: {label(r.promotion.toState)} by {r.promotion.actor === "system" ? "monitor" : "admin"} · {when(r.promotion.at)}</div>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right">
                    {r.state === "VALIDATED" && !r.validationStale && <ActionButton onClick={() => setPending({ row: r, toState: "ACTIVE" })}>Approve</ActionButton>}
                    {r.state !== "SUSPENDED" && r.state !== "RESEARCH" && r.state !== "FAILED" && (
                      <span className="ml-1.5"><ActionButton danger onClick={() => setPending({ row: r, toState: "SUSPENDED" })}>Suspend</ActionButton></span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pending && <ConfirmDialog row={pending.row} toState={pending.toState} onClose={() => setPending(null)} />}
    </section>
  );
}
