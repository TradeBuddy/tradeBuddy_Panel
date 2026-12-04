import { Link } from "react-router-dom";
import { useAppSelector } from "../app/hooks";
import { LOCKED_LOOKUP_ARGS, useGetLockedTradesQuery } from "../api/tradesApi";
import { STATE_LABEL, TONE_CLASS, lockTitle, recommendationMeta } from "../features/lockedTrades/format";

const FINAL = new Set(["EXPIRED", "CLOSED", "ARCHIVED"]);

/**
 * Shown next to "no suitable strategy": that verdict is about opening a NEW
 * trade and says nothing about one already held on the same underlying - so
 * point straight at that position and what its own plan says now.
 */
export function HeldPositionNotice({ symbol }: { symbol: string }) {
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const { data } = useGetLockedTradesQuery(LOCKED_LOOKUP_ARGS, { skip: !isAuthenticated });
  const held = (data?.items ?? []).filter((trade) => trade.underlyingSymbol.toUpperCase() === symbol.toUpperCase() && !FINAL.has(trade.monitorStatus));
  if (held.length === 0) return null;
  return (
    <div className="mt-3 rounded-md border border-primary/30 bg-primary-soft px-3 py-2 text-2xs text-ink" role="note" aria-label={`Your ${symbol} positions`}>
      <p className="m-0">
        <strong>You already have {held.length === 1 ? "a trade" : `${held.length} trades`} on {symbol}.</strong> "No suitable strategy" is about opening a new trade - it doesn't tell you what to do with
        {held.length === 1 ? " this one" : " these"}. Follow {held.length === 1 ? "its" : "each"} own plan:
      </p>
      <ul className="mt-1.5 flex flex-col gap-1">
        {held.map((trade) => {
          const rec = trade.paused ? null : recommendationMeta(trade.current?.recommendation?.action ?? trade.recommendation, trade.tradeState);
          return (
            <li key={trade.id} className="flex flex-wrap items-center gap-2">
              <Link className="font-semibold text-primary hover:underline" to={`/trades/${trade.id}`}>{lockTitle(trade)}</Link>
              <span className="text-ink-muted">{STATE_LABEL[trade.tradeState]}</span>
              {rec && <span className={`rounded-full border px-2 py-0.5 font-bold ${TONE_CLASS[rec.tone]}`}>{rec.label}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
