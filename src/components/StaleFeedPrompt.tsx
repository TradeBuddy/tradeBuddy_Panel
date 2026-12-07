import { useEffect, useRef, useState } from "react";
import { WifiOff } from "lucide-react";
import { Dialog } from "./Dialog";
import { useAppSelector } from "../app/hooks";
import { useFeedHealth } from "../features/market/useFeedHealth";

/** Stale this long before asking - a short gap in ticks is normal and recovers on its own. */
export const STALE_PROMPT_AFTER_MS = 30_000;
/** "Not now" keeps it away this long (it comes back only if prices are still stale). */
export const STALE_SNOOZE_MS = 5 * 60_000;
const SNOOZE_KEY = "tradebuddy.staleFeedSnoozedUntil";

const agoText = (ms: number | null) => (ms === null ? "a while" : ms < 90_000 ? `${Math.round(ms / 1000)}s` : `${Math.round(ms / 60_000)} min`);

function readSnooze(): number {
  try {
    return Number(sessionStorage.getItem(SNOOZE_KEY)) || 0;
  } catch {
    return 0;
  }
}

/**
 * Prices are stale while the market is open: Upstox stopped streaming (the server says its feed is stale, this browser
 * has had no tick for a while, or the radar's last scan read stale data). After a short grace period this asks the
 * viewer to reconnect Upstox - a fresh login usually restores the feed. Closes itself as soon as prices flow again.
 */
export function useStaleFeed(): { stale: boolean; lastPriceAgoMs: number | null } {
  const health = useFeedHealth();
  const serverFeed = useAppSelector((state) => state.market.serverFeed);
  const radarStale = useAppSelector((state) => state.radar?.summary?.dataStatus === "STALE" && state.radar.summary.isMarketOpen !== false);
  const sessionOpen = health.kind === "live" || health.kind === "stalled";
  const stale = sessionOpen && (health.kind === "stalled" || serverFeed?.stale === true || radarStale);
  const lastPriceAgoMs = serverFeed?.lastTickAgoMs ?? (health.kind === "stalled" ? health.lastTickAgoMs : null);
  return { stale, lastPriceAgoMs };
}

/**
 * Live data runs on the central (admin) Upstox account, so a trader can't fix a stale feed by reconnecting - this just
 * says so. Pass onReconnect only where the viewer owns that account (the admin console).
 */
export function StaleFeedPrompt({ onReconnect, reconnecting = false, reconnectFailed = false }: { onReconnect?: () => void; reconnecting?: boolean; reconnectFailed?: boolean } = {}) {
  const { stale, lastPriceAgoMs } = useStaleFeed();
  const staleSince = useRef<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [snoozedUntil, setSnoozedUntil] = useState(readSnooze);

  useEffect(() => {
    if (!stale) {
      staleSince.current = null;
      return;
    }
    staleSince.current ??= Date.now();
    const timer = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(timer);
  }, [stale]);

  const due = stale && staleSince.current !== null && now - staleSince.current >= STALE_PROMPT_AFTER_MS && now >= snoozedUntil;
  if (!due) return null;

  const snooze = () => {
    const until = Date.now() + STALE_SNOOZE_MS;
    setSnoozedUntil(until);
    try {
      sessionStorage.setItem(SNOOZE_KEY, String(until));
    } catch {
      // Not remembered across reloads - still snoozed on this page.
    }
  };

  return (
    <Dialog
      role="alertdialog"
      title="Live prices are stale"
      subtitle={`Upstox hasn't sent a fresh price for ${agoText(lastPriceAgoMs)}.`}
      onClose={snooze}
      busy={reconnecting}
      width={440}
      footer={
        <>
          <button type="button" className={onReconnect ? "btn-secondary text-2xs" : "btn-primary px-4 py-1.5 text-xs"} onClick={snooze} disabled={reconnecting}>
            {onReconnect ? "Not now" : "OK"}
          </button>
          {onReconnect && (
            <button type="button" className="btn-primary px-4 py-1.5 text-xs" onClick={onReconnect} disabled={reconnecting}>
              {reconnecting ? "Preparing…" : "Reconnect Upstox"}
            </button>
          )}
        </>
      }
    >
      <div className="flex gap-3 text-2xs text-ink-muted">
        <WifiOff size={20} className="shrink-0 text-warn" aria-hidden />
        <div className="grid gap-1.5">
          <p>Prices, P&amp;L and Radar signals on screen may be out of date, and buying is paused until live data returns.</p>
          <p>
            {onReconnect
              ? "Reconnecting the central Upstox account usually fixes it. If it keeps happening, Upstox may be having trouble - check again in a few minutes."
              : "If it keeps happening, please contact your admin - prices resume on their own once the feed is back."}
          </p>
          {reconnectFailed && <p className="text-loss" role="alert">Couldn't start the reconnection. Please try again.</p>}
        </div>
      </div>
    </Dialog>
  );
}
