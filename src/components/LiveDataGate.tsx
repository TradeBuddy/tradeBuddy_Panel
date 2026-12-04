import { useEffect, useState, type ReactNode } from "react";
import { Link2 } from "lucide-react";
import { Link } from "react-router-dom";
import { useGetConnectionStatusQuery, useLazyGetLoginUrlQuery } from "../api/connectionApi";
import { useAppSelector } from "../app/hooks";
import type { ApiErrorShape } from "../api/baseApi";
import { StaleFeedPrompt } from "./StaleFeedPrompt";

// Re-checked on an interval as a backstop - the websocket normally flips the
// lock instantly, this catches anything it can't (e.g. socket down).
const STATUS_POLL_MS = 30_000;
// While the market socket is up and confirming access, it reports any change itself - the poll just idles.
const STATUS_POLL_CONFIRMED_MS = 5 * 60_000;

/**
 * Live market data is per user: only someone with their OWN connected Upstox
 * account gets it (the backend enforces this on the REST routes and the
 * websockets). This is the matching UI: the page always renders, but while
 * the user has no usable connection it sits blurred and inert behind a
 * "connect your account" popup, and the live data (which the backend won't
 * send) fills in over the websocket the moment they are connected.
 *
 * It locks/unlocks from two signals - the connection-status query and the
 * `live-access` frames on the market socket - so a disconnect, an expired
 * token or a reconnect changes the screen immediately, without a reload.
 */
export function LiveDataGate({ children, inline = false }: { children: ReactNode; inline?: boolean }) {
  const socketEntitled = useAppSelector((state) => state.market.entitled);
  const socketConnected = useAppSelector((state) => state.market.connected);
  const { data, error, isLoading, refetch } = useGetConnectionStatusQuery(undefined, {
    skipPollingIfUnfocused: true,
    pollingInterval: socketConnected && socketEntitled === true ? STATUS_POLL_CONFIRMED_MS : STATUS_POLL_MS,
  });
  const [fetchLoginUrl, loginUrlState] = useLazyGetLoginUrlQuery();
  const [dismissedInline, setDismissedInline] = useState(false);

  // The socket learns about a change (e.g. the daily token just arrived) before
  // the cached status does - re-check right away so the popup doesn't linger
  // until the next poll.
  useEffect(() => {
    if (socketEntitled !== null) {
      void refetch();
    }
  }, [socketEntitled, refetch]);

  const notConnected = (error as ApiErrorShape | undefined)?.status === 404;
  const tokenExpired = Boolean(data?.tokenExpiresAt && new Date(data.tokenExpiresAt) <= new Date());
  const statusUsable = data?.status === "CONNECTED" && !tokenExpired;

  // Only a definite "no usable connection" locks the page. While the status is
  // still loading, or on any other error (network blip, server error), the
  // page stays open - the backend still refuses live data to anyone without a
  // connection, so nothing leaks either way.
  const statusBlocked = notConnected || (Boolean(data) && !statusUsable);
  const locked = statusBlocked || socketEntitled === false;
  const expired = Boolean(data) && (tokenExpired || data?.status === "EXPIRED");

  const handleConnect = async () => {
    const result = await fetchLoginUrl();
    if (result.data?.loginUrl) {
      window.location.href = result.data.loginUrl;
    }
  };

  if (inline) {
    return (
      <div className="flex flex-col">
        {locked && !isLoading && !dismissedInline && (
          <div
            role="status"
            className="mx-auto mt-3 flex w-[calc(100%-2rem)] max-w-[1640px] flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-ink shadow-sm dark:border-amber-500/40 dark:bg-amber-500/10"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <Link2 size={16} className="shrink-0 text-amber-700 dark:text-amber-400" aria-hidden />
              <div className="min-w-0">
                <strong className="font-bold">
                  {expired ? "Upstox session expired" : "Connect Upstox for live prices"}
                </strong>
                <span className="ml-2 text-xs text-ink-muted">
                  You can still browse your watchlist, preferences, and saved positions below.
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="cursor-pointer rounded-xl border-0 bg-[#2962ff] px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-blue-700"
                onClick={handleConnect}
                disabled={loginUrlState.isFetching}
              >
                {loginUrlState.isFetching ? "Preparing…" : expired ? "Reconnect Upstox" : "Connect Upstox"}
              </button>
              <Link
                to="/connection"
                className="rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-bold text-ink no-underline hover:border-blue-400"
              >
                Setup guide
              </Link>
              <button
                type="button"
                onClick={() => setDismissedInline(true)}
                className="cursor-pointer rounded-lg border-0 bg-transparent px-2 py-1 text-xs font-semibold text-ink-muted hover:text-ink"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
        {!locked && (
          <StaleFeedPrompt
            onReconnect={handleConnect}
            reconnecting={loginUrlState.isFetching}
            reconnectFailed={loginUrlState.isError}
          />
        )}
        {children}
      </div>
    );
  }

  return (
    <div className={locked ? "live-gate is-locked" : "live-gate"}>
      {/* Keyed on the lock state so the page remounts - and re-fetches - the
          moment access is granted, instead of keeping the 403s it got while locked. */}
      <div
        key={locked ? "locked" : "live"}
        className="live-gate-content"
        aria-hidden={locked || undefined}
        {...(locked ? { inert: "" } : {})}
      >
        {children}
      </div>

      {/* Connected but the prices stopped: ask to reconnect (the locked popup below covers "not connected"). */}
      {!locked && <StaleFeedPrompt onReconnect={handleConnect} reconnecting={loginUrlState.isFetching} reconnectFailed={loginUrlState.isError} />}

      {locked && !isLoading && (
        <div className="live-gate-overlay">
          <div className="live-gate-card" role="dialog" aria-modal="true" aria-labelledby="live-gate-title">
            <div className="live-gate-icon">
              <Link2 size={22} />
            </div>
            <h2 id="live-gate-title">{expired ? "Reconnect your Upstox account" : "Connect your Upstox account"}</h2>
            <p>
              {expired
                ? "Your Upstox session has expired. Reconnect to bring live prices, the option chain and the radar back."
                : "Live prices, the option chain and the radar are shown only for your own connected Upstox account."}
            </p>
            <button type="button" className="btn-primary" onClick={handleConnect} disabled={loginUrlState.isFetching}>
              {loginUrlState.isFetching ? "Preparing…" : expired ? "Reconnect Upstox" : "Connect Upstox"}
            </button>
            {loginUrlState.isError && <p className="live-gate-error">Couldn’t start the connection. Please try again.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
