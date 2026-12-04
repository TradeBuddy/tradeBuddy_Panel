import { useEffect, useState, type ReactNode } from "react";
import { AlertTriangle, CalendarClock, CheckCircle2, ExternalLink, KeyRound, ListTree, Lock, Radar, RefreshCw, ShieldCheck, Timer, Unplug, Wallet, type LucideIcon } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import {
  useDisconnectMutation,
  useGetConnectionStatusQuery,
  useLazyGetLoginUrlQuery,
} from "../api/connectionApi";
import type { ApiErrorShape } from "../api/baseApi";
import { Dialog } from "../components/Dialog";
import { UpstoxAutoLoginSetup } from "../components/UpstoxAutoLoginSetup";
import { UpstoxAppSetup } from "../components/UpstoxAppSetup";

type State = "CONNECTED" | "EXPIRED" | "DISCONNECTED" | "NOT_CONNECTED";

const STATE_META: Record<State, { label: string; pill: string; dot: string; note: string }> = {
  CONNECTED: { label: "Connected", pill: "border-profit/30 bg-profit-soft text-profit", dot: "bg-profit", note: "Live prices, the radar and broker checks are running on your account." },
  EXPIRED: { label: "Session expired", pill: "border-warn/40 bg-warn-soft text-warn", dot: "bg-warn", note: "Upstox ended the session. Reconnect to bring live prices and the radar back." },
  DISCONNECTED: { label: "Disconnected", pill: "border-border bg-surface-alt text-ink-muted", dot: "bg-ink-faint", note: "The account was disconnected. Reconnect any time to bring live data back." },
  NOT_CONNECTED: { label: "Not connected", pill: "border-border bg-surface-alt text-ink-muted", dot: "bg-ink-faint", note: "Link your Upstox account to see live prices, the option chain and the radar." },
};

const UNLOCKS: Array<{ icon: LucideIcon; title: string; text: string }> = [
  { icon: Radar, title: "Live radar and prices", text: "Setups are scanned and priced from your own live feed." },
  { icon: ListTree, title: "Option chain", text: "Strikes, open interest and Greeks for every tracked underlying." },
  { icon: Wallet, title: "Broker checks", text: "\"Check with broker\" matches the positions you recorded against Upstox." },
];

const dateTime = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** "in 5h 10m" / "3d ago" - how far a time is from now, in words. */
function relative(iso: string, now = Date.now()): string {
  const minutes = Math.round((Date.parse(iso) - now) / 60_000);
  const abs = Math.abs(minutes);
  const text = abs < 1 ? "under a minute" : abs < 60 ? `${abs}m` : abs < 24 * 60 ? `${Math.floor(abs / 60)}h ${abs % 60}m` : `${Math.floor(abs / (24 * 60))}d`;
  return minutes >= 0 ? `in ${text}` : `${text} ago`;
}

function Detail({ icon: Icon, name, value, sub, tone = "text-ink" }: { icon: LucideIcon; name: string; value: ReactNode; sub?: ReactNode; tone?: string }) {
  return (
    <div className="flex gap-2.5 rounded-lg bg-surface-alt px-3 py-2.5">
      <Icon size={15} className="mt-0.5 shrink-0 text-ink-faint" aria-hidden />
      <div className="min-w-0">
        <span className="block text-2xs font-semibold uppercase tracking-wide text-ink-faint">{name}</span>
        <strong className={`block text-sm ${tone}`}>{value}</strong>
        {sub && <span className="block text-2xs text-ink-muted">{sub}</span>}
      </div>
    </div>
  );
}

export function ConnectionPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: status, error, isLoading, isFetching, refetch } = useGetConnectionStatusQuery();
  const [fetchLoginUrl, loginUrlState] = useLazyGetLoginUrlQuery();
  const [disconnect, disconnectState] = useDisconnectMutation();
  const [confirming, setConfirming] = useState(false);

  // The OAuth round trip can land back here with ?connected=1 or ?error=… - read once, then strip from the URL.
  const [callbackError] = useState(() => searchParams.get("error"));
  useEffect(() => {
    if (searchParams.has("connected") || searchParams.has("error")) {
      if (searchParams.get("connected") === "1") refetch();
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const notConnected = (error as ApiErrorShape | undefined)?.status === 404;
  const loadFailed = Boolean(error) && !notConnected;
  // A token past its expiry is expired even if the server still says CONNECTED - same rule as the live-data gate.
  const tokenExpired = Boolean(status?.tokenExpiresAt && new Date(status.tokenExpiresAt) <= new Date());
  const state: State = !status ? "NOT_CONNECTED" : status.status === "CONNECTED" && tokenExpired ? "EXPIRED" : status.status;
  const meta = STATE_META[state];
  const connected = state === "CONNECTED";

  const handleConnect = async () => {
    const result = await fetchLoginUrl();
    if (result.data?.loginUrl) {
      window.location.href = result.data.loginUrl;
    }
  };

  const handleDisconnect = async () => {
    await disconnect();
    setConfirming(false);
    refetch();
  };

  const connectLabel = loginUrlState.isFetching ? "Preparing…" : state === "NOT_CONNECTED" ? "Connect Upstox" : "Reconnect Upstox";

  return (
    <div className="page p-4 md:p-6">
      <header className="page-header">
        <div>
          <h1>Broker connection</h1>
          <p className="page-subtitle">Your Upstox account powers live prices, the option chain and the radar. You sign in on Upstox itself - TradeBuddy never sees your password.</p>
        </div>
      </header>

      {callbackError && (
        <p className="mb-4 flex items-center gap-2 rounded-lg border border-loss/30 bg-loss-soft px-3 py-2 text-2xs text-loss" role="alert">
          <AlertTriangle size={14} aria-hidden /> Upstox couldn't be connected: {callbackError}. Try again below.
        </p>
      )}
      {loadFailed && (
        <p className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-loss/30 bg-loss-soft px-3 py-2 text-2xs text-loss" role="alert">
          <AlertTriangle size={14} aria-hidden /> Couldn't check the connection.
          <button type="button" className="btn-secondary text-2xs" onClick={() => refetch()}><RefreshCw size={12} aria-hidden /> Try again</button>
        </p>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="rounded-xl border border-border bg-surface shadow-sm" aria-label="Upstox connection">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#7b2ff7] to-[#5a1fd1] text-lg font-extrabold text-white shadow-sm" aria-hidden>U</span>
              <div>
                <strong className="block text-base text-ink">Upstox</strong>
                <span className="text-2xs text-ink-muted">Broker · OAuth 2.0 authorization</span>
              </div>
            </div>
            {isLoading ? (
              <span className="text-2xs text-ink-faint">Checking…</span>
            ) : (
              <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-2xs font-bold ${meta.pill}`}>
                <span className="relative flex h-1.5 w-1.5">
                  {connected && <i className="absolute inline-flex h-full w-full animate-ping rounded-full bg-profit opacity-75" />}
                  <i className={`relative inline-flex h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                </span>
                {meta.label}
              </span>
            )}
          </div>

          <div className="p-4">
            <p className="m-0 flex items-start gap-2 text-xs text-ink">
              {connected ? <CheckCircle2 size={15} className="mt-px shrink-0 text-profit" aria-hidden /> : <Unplug size={15} className="mt-px shrink-0 text-ink-faint" aria-hidden />}
              {meta.note}
            </p>

            {status && (
              <div className="mt-4 grid gap-2 sm:grid-cols-3">
                <Detail icon={CalendarClock} name="Connected since" value={dateTime(status.connectedAt)} sub={relative(status.connectedAt)} />
                <Detail
                  icon={Timer}
                  name="Session ends"
                  value={status.tokenExpiresAt ? dateTime(status.tokenExpiresAt) : "Not reported"}
                  sub={status.tokenExpiresAt ? (tokenExpired ? `ended ${relative(status.tokenExpiresAt)}` : relative(status.tokenExpiresAt)) : undefined}
                  tone={tokenExpired ? "text-warn" : "text-ink"}
                />
                <Detail icon={KeyRound} name="Account" value={status.broker} sub={`id ${status.id.slice(0, 8)}`} />
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
              {!connected && (
                <button type="button" className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs" onClick={handleConnect} disabled={loginUrlState.isFetching}>
                  <ExternalLink size={14} aria-hidden /> {connectLabel}
                </button>
              )}
              {connected && (
                <>
                  <button type="button" className="btn-secondary text-2xs" onClick={handleConnect} disabled={loginUrlState.isFetching} title="Sign in on Upstox again - starts a fresh session">
                    <RefreshCw size={13} aria-hidden /> {loginUrlState.isFetching ? "Preparing…" : "Reconnect"}
                  </button>
                  <button type="button" className="card-action card-action-close px-3 py-1.5 text-2xs" onClick={() => setConfirming(true)}>
                    <Unplug size={13} aria-hidden /> Disconnect
                  </button>
                </>
              )}
              <button type="button" className="card-action card-action-link ml-auto text-2xs" onClick={() => refetch()} disabled={isFetching}>
                <RefreshCw size={12} className={isFetching ? "animate-spin" : undefined} aria-hidden /> {isFetching ? "Checking…" : "Refresh status"}
              </button>
            </div>
            {loginUrlState.isError && <p className="mb-0 mt-2 text-2xs text-loss" role="alert">Couldn't start the Upstox sign-in. Please try again.</p>}
          </div>
        </section>

        <aside className="flex flex-col gap-4">
          <section className="rounded-xl border border-border bg-surface p-4 shadow-sm" aria-label="What the connection unlocks">
            <h2 className="m-0 text-xs font-bold text-ink">What it unlocks</h2>
            <ul className="m-0 mt-3 flex list-none flex-col gap-3 p-0">
              {UNLOCKS.map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex gap-2.5">
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${connected ? "bg-primary-soft text-primary" : "bg-surface-alt text-ink-faint"}`} aria-hidden><Icon size={15} /></span>
                  <span className="text-2xs">
                    <strong className="block text-xs text-ink">{title}</strong>
                    <span className="text-ink-muted">{text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-xl border border-border bg-surface p-4 shadow-sm" aria-label="Security">
            <h2 className="m-0 flex items-center gap-1.5 text-xs font-bold text-ink"><ShieldCheck size={14} className="text-profit" aria-hidden /> Your account stays yours</h2>
            <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0 text-2xs text-ink-muted">
              <li className="flex gap-2"><Lock size={12} className="mt-px shrink-0 text-ink-faint" aria-hidden /> You sign in on Upstox's own page. Only if you turn on daily login on Telegram does TradeBuddy keep your mobile and PIN, encrypted.</li>
              <li className="flex gap-2"><Timer size={12} className="mt-px shrink-0 text-ink-faint" aria-hidden /> Upstox sessions last about a day, so you'll reconnect when one ends.</li>
              <li className="flex gap-2"><Unplug size={12} className="mt-px shrink-0 text-ink-faint" aria-hidden /> Disconnect here any time to revoke TradeBuddy's access.</li>
            </ul>
          </section>
        </aside>
      </div>

      <UpstoxAppSetup />
      <UpstoxAutoLoginSetup />

      {confirming && (
        <Dialog
          title="Disconnect Upstox?"
          subtitle="Live prices, the option chain and the radar stop until you reconnect."
          onClose={() => setConfirming(false)}
          busy={disconnectState.isLoading}
          width={420}
          footer={
            <>
              <button type="button" className="btn-secondary text-2xs" onClick={() => setConfirming(false)} disabled={disconnectState.isLoading}>Stay connected</button>
              <button type="button" className="btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-xs" onClick={() => void handleDisconnect()} disabled={disconnectState.isLoading}>
                <Unplug size={14} aria-hidden /> {disconnectState.isLoading ? "Disconnecting…" : "Disconnect"}
              </button>
            </>
          }
        >
          <p className="m-0 text-xs text-ink-muted">TradeBuddy stops reading from your Upstox account. You can reconnect any time from this page.</p>
        </Dialog>
      )}
    </div>
  );
}
