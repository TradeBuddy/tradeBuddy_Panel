import { useState, type ReactNode } from "react";
import { RadioTower } from "lucide-react";
import { useLiveData } from "../features/market/useLiveData";
import { StaleFeedPrompt } from "./StaleFeedPrompt";
import { ContactAdminButton, liveDataOffCopy, useRegisterLiveDataGate } from "./ContactAdminNotice";

/**
 * Live market data comes from ONE central Upstox account that an admin
 * connects - users never connect their own for prices, the option chain or
 * the radar. While that central account is offline (not connected yet, or its
 * daily token expired) the page sits blurred behind a "contact your admin"
 * notice, and the data fills in over the websocket the moment the admin
 * reconnects - no reload. Users have no Upstox setup of their own.
 *
 * It locks/unlocks from two signals - GET /connection/live-status and the
 * `live-access` frames on the market socket.
 */
export function LiveDataGate({ children, inline = false }: { children: ReactNode; inline?: boolean }) {
  const { off: locked, isLoading, centralExpired } = useLiveData();
  useRegisterLiveDataGate();
  const [dismissedInline, setDismissedInline] = useState(false);

  const { title, message } = liveDataOffCopy(centralExpired);

  if (inline) {
    return (
      <div className="flex flex-col">
        {locked && !isLoading && !dismissedInline && (
          <div
            role="status"
            className="mx-auto mt-3 flex w-[calc(100%-2rem)] max-w-[1640px] flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-ink shadow-sm dark:border-amber-500/40 dark:bg-amber-500/10"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <RadioTower size={16} className="shrink-0 text-amber-700 dark:text-amber-400" aria-hidden />
              <div className="min-w-0">
                <strong className="font-bold">{title}</strong>
                <span className="ml-2 text-xs text-ink-muted">
                  Please contact your admin. You can still browse your watchlist, preferences, and saved positions below.
                </span>
              </div>
            </div>
            <ContactAdminButton className="rounded-xl border-0 bg-[#2962ff] px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-blue-700" />
            <button
              type="button"
              onClick={() => setDismissedInline(true)}
              className="cursor-pointer rounded-lg border-0 bg-transparent px-2 py-1 text-xs font-semibold text-ink-muted hover:text-ink"
            >
              Dismiss
            </button>
          </div>
        )}
        {!locked && <StaleFeedPrompt />}
        {children}
      </div>
    );
  }

  return (
    <div className={locked ? "live-gate is-locked" : "live-gate"}>
      {/* Keyed on the lock state so the page remounts - and re-fetches - the
          moment live data returns, instead of keeping the 403s it got while locked. */}
      <div
        key={locked ? "locked" : "live"}
        className="live-gate-content"
        aria-hidden={locked || undefined}
        {...(locked ? { inert: "" } : {})}
      >
        {children}
      </div>

      {!locked && <StaleFeedPrompt />}

      {locked && !isLoading && (
        <div className="live-gate-overlay">
          <div className="live-gate-card" role="dialog" aria-modal="true" aria-labelledby="live-gate-title">
            <div className="live-gate-icon">
              <RadioTower size={22} />
            </div>
            <h2 id="live-gate-title">{title}</h2>
            <p>{message}</p>
            <ContactAdminButton className="btn-primary" />
          </div>
        </div>
      )}
    </div>
  );
}
