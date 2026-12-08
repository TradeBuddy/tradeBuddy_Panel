import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { RadioTower } from "lucide-react";
import {
  useDisconnectCentralAccountMutation,
  useGetCentralAccountsQuery,
  useGetUpstoxAppQuery,
  useLazyGetCentralLoginUrlQuery,
  useRemoveCentralAppMutation,
  useSaveCentralAppMutation,
} from "../../api/connectionApi";
import type { CentralSlotDto } from "../../api/types";
import { istDateTime } from "../../api/subscriptionTypes";
import { PasswordInput } from "../../components/PasswordInput";

const SLOT_NAME: Record<number, string> = { 1: "Primary", 2: "Backup 1", 3: "Backup 2" };

const EMPTY_SLOTS: CentralSlotDto[] = ([1, 2, 3] as const).map((slot) => ({
  slot,
  status: "NOT_SET_UP",
  usable: false,
  active: false,
  coolingDownUntil: null,
  connectedAt: null,
  tokenExpiresAt: null,
  upstoxAccount: null,
  apiKey: null,
  lastFailureAt: null,
  lastFailureReason: null,
}));

/**
 * The central Upstox accounts: up to three, and EVERY user's live data runs
 * on them - the feed uses account 1, fails over to 2 and then 3 when a token
 * is rejected or the feed keeps failing, and moves back up as soon as a
 * higher account works again. Users have no Upstox setup of their own.
 * Upstox tokens expire daily, so each account needs a reconnect every trading morning.
 */
export function CentralUpstoxCard({ dark, surfaceClass }: { dark: boolean; surfaceClass: string }) {
  const { data, isLoading, isError, error, refetch } = useGetCentralAccountsQuery(undefined, { pollingInterval: 30_000, skipPollingIfUnfocused: true });
  // Always show the three accounts, so there is somewhere to click Connect even before (or if) the list loads.
  const slots: CentralSlotDto[] = data ?? EMPTY_SLOTS;
  const [params, setParams] = useSearchParams();
  const justConnected = params.get("upstox") === "connected";
  const connectError = params.get("upstox_error");
  const clearParams = () => {
    params.delete("upstox");
    params.delete("upstox_error");
    setParams(params, { replace: true });
  };

  const active = slots.find((s) => s.active) ?? null;
  const anyUsable = slots.some((s) => s.usable);
  const live = Boolean(active) || anyUsable;
  const tone = !data ? "neutral" : live ? (active && active.slot !== 1 ? "amber" : "emerald") : "rose";
  const accent = { emerald: "border-l-emerald-500", amber: "border-l-amber-500", rose: "border-l-rose-500", neutral: "border-l-slate-400" }[tone];
  const iconTone = {
    emerald: dark ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300" : "border-emerald-200 bg-emerald-50 text-emerald-700",
    amber: dark ? "border-amber-500/35 bg-amber-500/15 text-amber-300" : "border-amber-200 bg-amber-50 text-amber-800",
    rose: dark ? "border-rose-500/35 bg-rose-500/15 text-rose-300" : "border-rose-200 bg-rose-50 text-rose-700",
    neutral: dark ? "border-slate-600 bg-slate-700/30 text-slate-300" : "border-slate-200 bg-slate-50 text-slate-600",
  }[tone];

  const headline = isLoading
    ? "Checking…"
    : isError
      ? "Couldn't load the central accounts"
      : !live
      ? "Live data is OFF for all users - no account works"
      : active && active.slot !== 1
        ? `Live data is ON - running on ${SLOT_NAME[active.slot]} (account ${active.slot})`
        : "Live data is ON for all users";

  return (
    <section aria-label="Central Upstox accounts" className={`flex flex-col gap-4 rounded-[20px] border border-l-[4px] p-5 ${accent} ${surfaceClass}`}>
      <div className="flex min-w-0 items-start gap-3.5">
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${iconTone}`}>
          <RadioTower size={20} aria-hidden />
        </span>
        <div className="min-w-0">
          <span className={`text-xs font-bold ${dark ? "text-blue-400" : "text-blue-700"}`}>Central Upstox accounts</span>
          <h2 className={`m-0 mt-0.5 text-base font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>{headline}</h2>
          <p className={`m-0 mt-1 text-sm ${dark ? "text-slate-300" : "text-slate-600"}`}>
            Every user's live prices, option chain and radar run on these accounts. If account 1 fails, the feed switches to 2, then 3 - and back
            to 1 once it works again. Use three different Upstox accounts, and reconnect them each trading morning (Upstox tokens expire daily).
          </p>
          {isError && (
            <p className="m-0 mt-1.5 text-xs font-bold text-rose-500" role="alert">
              {(error as { message?: string } | undefined)?.message ?? "The server didn't return the account list."}{" "}
              <button type="button" className="cursor-pointer border-0 bg-transparent p-0 text-xs font-bold underline" onClick={() => void refetch()}>
                Retry
              </button>
            </p>
          )}
          {justConnected && (
            <p className={`m-0 mt-1.5 text-xs font-bold ${dark ? "text-emerald-300" : "text-emerald-700"}`} role="status">
              Upstox account connected.{" "}
              <button type="button" className="cursor-pointer border-0 bg-transparent p-0 text-xs font-bold underline" onClick={clearParams}>
                Dismiss
              </button>
            </p>
          )}
          {connectError && (
            <p className="m-0 mt-1.5 text-xs font-bold text-rose-500" role="alert">
              Upstox connection failed: {connectError}{" "}
              <button type="button" className="cursor-pointer border-0 bg-transparent p-0 text-xs font-bold underline" onClick={clearParams}>
                Dismiss
              </button>
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        {slots.map((slot) => (
          <SlotCard key={slot.slot} slot={slot} dark={dark} />
        ))}
      </div>
      <AppSetupHint dark={dark} />
    </section>
  );
}

function statusText(slot: CentralSlotDto): { label: string; tone: "good" | "warn" | "bad" | "off" } {
  if (slot.status === "NOT_SET_UP") return { label: "Not set up", tone: "off" };
  if (slot.status === "DISCONNECTED") return { label: "Disconnected", tone: "off" };
  if (!slot.usable) return { label: "Expired", tone: "bad" };
  if (slot.coolingDownUntil) return { label: "Failing - skipped", tone: "warn" };
  return { label: "Connected", tone: "good" };
}

function SlotCard({ slot, dark }: { slot: CentralSlotDto; dark: boolean }) {
  const [fetchLoginUrl, loginUrlState] = useLazyGetCentralLoginUrlQuery();
  const [disconnect, disconnectState] = useDisconnectCentralAccountMutation();
  const [confirming, setConfirming] = useState(false);
  const [editingApp, setEditingApp] = useState(false);
  const { label, tone } = statusText(slot);

  const chip = {
    good: dark ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300" : "border-emerald-200 bg-emerald-50 text-emerald-700",
    warn: dark ? "border-amber-500/35 bg-amber-500/15 text-amber-300" : "border-amber-200 bg-amber-50 text-amber-800",
    bad: dark ? "border-rose-500/35 bg-rose-500/15 text-rose-300" : "border-rose-200 bg-rose-50 text-rose-700",
    off: dark ? "border-slate-600 bg-slate-700/30 text-slate-300" : "border-slate-200 bg-slate-50 text-slate-600",
  }[tone];
  const muted = dark ? "text-slate-400" : "text-slate-600";
  const secondaryBtn = `cursor-pointer rounded-xl border px-3 py-2 text-xs font-bold disabled:opacity-60 ${
    dark ? "border-[#363d4d] bg-[#171b24] text-slate-200 hover:border-blue-500/50" : "border-slate-300 bg-white text-slate-800 hover:border-blue-400"
  }`;

  const connect = async () => {
    const result = await fetchLoginUrl(slot.slot);
    if (result.data?.loginUrl) window.location.href = result.data.loginUrl;
  };

  return (
    <div
      className={`flex flex-col gap-2.5 rounded-2xl border p-4 ${
        slot.active ? (dark ? "border-emerald-500/50 bg-emerald-500/5" : "border-emerald-400 bg-emerald-50/40") : dark ? "border-[#272c38]" : "border-slate-200"
      }`}
      aria-label={`Central account ${slot.slot}`}
    >
      <div className="flex items-center justify-between gap-2">
        <strong className={`text-sm ${dark ? "text-white" : "text-slate-950"}`}>
          {slot.slot}. {SLOT_NAME[slot.slot]}
        </strong>
        <div className="flex items-center gap-1.5">
          {slot.active && <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10.5px] font-extrabold text-white">LIVE FEED</span>}
          <span className={`rounded-full border px-2 py-0.5 text-[10.5px] font-extrabold ${chip}`}>{label}</span>
        </div>
      </div>

      <dl className={`m-0 grid gap-0.5 text-xs ${muted}`}>
        {slot.upstoxAccount && <div>Upstox account: {slot.upstoxAccount}</div>}
        {slot.tokenExpiresAt && <div>Token valid until {istDateTime(slot.tokenExpiresAt)}</div>}
        {slot.coolingDownUntil && <div>Retried after {istDateTime(slot.coolingDownUntil)}</div>}
        {slot.lastFailureReason && slot.lastFailureAt && (
          <div className="text-rose-500">
            Last failure: {slot.lastFailureReason} ({istDateTime(slot.lastFailureAt)})
          </div>
        )}
        <div>API app: {slot.apiKey ? `own (key …${slot.apiKey.slice(-4)})` : "server default"}</div>
      </dl>

      {loginUrlState.isError && (
        <p className="m-0 text-xs font-bold text-rose-500" role="alert">
          Couldn't start the Upstox login. Please try again.
        </p>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-2">
        {confirming ? (
          <>
            <span className={`text-xs font-semibold ${muted}`}>{slot.active ? "Feed moves to the next account." : "Disconnect?"}</span>
            <button
              type="button"
              onClick={async () => {
                setConfirming(false);
                await disconnect(slot.slot).unwrap().catch(() => undefined);
              }}
              className="cursor-pointer rounded-xl border-0 bg-rose-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-rose-700"
            >
              Disconnect
            </button>
            <button type="button" onClick={() => setConfirming(false)} className={secondaryBtn}>
              Cancel
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={connect}
              disabled={loginUrlState.isFetching}
              className="cursor-pointer rounded-xl border-0 bg-[#2962ff] px-3 py-2 text-xs font-extrabold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {loginUrlState.isFetching ? "Preparing…" : slot.status === "NOT_SET_UP" || slot.status === "DISCONNECTED" ? "Connect" : slot.usable ? "Refresh token" : "Reconnect"}
            </button>
            {(slot.status === "CONNECTED" || slot.status === "EXPIRED") && (
              <button type="button" onClick={() => setConfirming(true)} disabled={disconnectState.isLoading} className={secondaryBtn}>
                Disconnect
              </button>
            )}
            <button type="button" onClick={() => setEditingApp((v) => !v)} className={secondaryBtn} aria-expanded={editingApp}>
              API app
            </button>
          </>
        )}
      </div>

      {editingApp && <SlotAppForm slot={slot} dark={dark} onDone={() => setEditingApp(false)} />}
    </div>
  );
}

/** An Upstox "Indie" app only lets its creator sign in - each account can use its own app instead of the server's. */
function SlotAppForm({ slot, dark, onDone }: { slot: CentralSlotDto; dark: boolean; onDone: () => void }) {
  const [apiKey, setApiKey] = useState(slot.apiKey ?? "");
  const [apiSecret, setApiSecret] = useState("");
  const [save, saveState] = useSaveCentralAppMutation();
  const [remove, removeState] = useRemoveCentralAppMutation();
  const input = `w-full rounded-lg border px-2.5 py-1.5 text-xs ${dark ? "border-[#363d4d] bg-[#12151c] text-slate-100" : "border-slate-300 bg-white text-slate-900"}`;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    await save({ slot: slot.slot, apiKey: apiKey.trim(), apiSecret: apiSecret.trim() })
      .unwrap()
      .then(onDone)
      .catch(() => undefined);
  };

  return (
    <form onSubmit={submit} className="grid gap-2">
      <input className={input} placeholder="API key" value={apiKey} onChange={(e) => setApiKey(e.target.value)} aria-label={`API key for account ${slot.slot}`} required />
      <PasswordInput
        className={`${input} pr-10`}
        placeholder="API secret"
        toggleLabel="API secret"
        autoComplete="off"
        value={apiSecret}
        onChange={(e) => setApiSecret(e.target.value)}
        aria-label={`API secret for account ${slot.slot}`}
        required
      />
      {saveState.isError && (
        <p className="m-0 text-xs font-bold text-rose-500" role="alert">
          {(saveState.error as { message?: string }).message ?? "Couldn't save the app."}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={saveState.isLoading} className="cursor-pointer rounded-xl border-0 bg-[#2962ff] px-3 py-1.5 text-xs font-extrabold text-white disabled:opacity-60">
          {saveState.isLoading ? "Saving…" : "Save app"}
        </button>
        {slot.apiKey && (
          <button
            type="button"
            disabled={removeState.isLoading}
            onClick={() => void remove(slot.slot).unwrap().then(onDone).catch(() => undefined)}
            className="cursor-pointer rounded-xl border-0 bg-transparent px-2 py-1.5 text-xs font-bold text-rose-500"
          >
            Use server app
          </button>
        )}
      </div>
    </form>
  );
}

function AppSetupHint({ dark }: { dark: boolean }) {
  const { data } = useGetUpstoxAppQuery();
  if (!data?.redirectUri) return null;
  return (
    <p className={`m-0 text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>
      Own Upstox API app: set its Redirect URL to <code>{data.redirectUri}</code>
      {data.webhookUrl && (
        <>
          {" "}
          and its Notifier webhook to <code>{data.webhookUrl}</code>
        </>
      )}
      .
    </p>
  );
}
