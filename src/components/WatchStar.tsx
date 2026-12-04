import { useState } from "react";
import { Star } from "lucide-react";
import { useAppSelector } from "../app/hooks";
import { LOCKED_LOOKUP_ARGS, useArchiveTradeMutation, useGetLockedTradesQuery } from "../api/tradesApi";
import { useAddToWatchlistMutation, useGetWatchlistQuery, useRemoveFromWatchlistMutation } from "../api/watchlistApi";
import type { RankedOpportunityDto } from "../api/types";
import { apiError, structureKey } from "../features/lockedTrades/format";
import { isLockedIdea } from "../features/lockedTrades/holdings";
import { LockTradeButton } from "./LockTradeButton";

/**
 * The one watchlist toggle. With a setup, watching locks it (its exact legs are
 * monitored live, with alerts); without one, the stock is followed until a
 * setup appears. Either way it lands on the same Watchlist, and pressing the
 * filled star takes it off again - the lock is archived, kept in history.
 */
export function WatchStar({ symbol, opp, weakNote }: { symbol: string; opp?: RankedOpportunityDto; weakNote?: string }) {
  const isAuthenticated = useAppSelector((state) => state.auth?.isAuthenticated);
  const { data: locks } = useGetLockedTradesQuery(LOCKED_LOOKUP_ARGS, { skip: !isAuthenticated });
  const { data: watchlist } = useGetWatchlistQuery(undefined, { skip: !isAuthenticated });
  const [follow, followState] = useAddToWatchlistMutation();
  const [unfollow, unfollowState] = useRemoveFromWatchlistMutation();
  const [archive, archiveState] = useArchiveTradeMutation();
  const [error, setError] = useState<string | null>(null);
  const busy = followState.isLoading || unfollowState.isLoading || archiveState.isLoading;

  const ideas = (locks?.items ?? []).filter((trade) => isLockedIdea(trade) && trade.underlyingSymbol === symbol);
  // A setup row is watched through its own lock; a stock row through any live lock on the stock.
  const locked = opp ? ideas.filter((trade) => structureKey(trade.underlyingSymbol, trade.strategy, trade.legs ?? []) === structureKey(symbol, opp.strategy, opp.legs)) : ideas;
  const followed = (watchlist ?? []).find((item) => item.underlyingSymbol === symbol && item.strategy === null);
  const watched = locked.length > 0 || !!followed;

  const run = async (work: () => Promise<unknown>) => {
    setError(null);
    try {
      await work();
    } catch (err) {
      setError(apiError(err, "Watchlist update failed - try again."));
    }
  };
  const unwatch = () => run(() => Promise.all([...locked.map((trade) => archive({ id: trade.id, reason: "Removed from watchlist" }).unwrap()), ...(followed ? [unfollow(followed.id).unwrap()] : [])]));

  if (!watched && opp) {
    // Locking can ask first (low grade, strikes moved) - the lock button already handles that.
    return <LockTradeButton symbol={symbol} strategy={opp.strategy} legs={opp.legs} entryPerUnit={opp.exitPlan?.entryPerUnit} weakNote={weakNote} compact icon="watch" />;
  }

  return (
    <>
      <button
        type="button"
        className={`row-action ${watched ? "text-warn" : ""}`}
        aria-pressed={watched}
        aria-label={watched ? `Remove ${symbol} from watchlist` : `Add ${symbol} to watchlist`}
        title={error ?? (watched ? (locked.length ? "On your watchlist - its setup is locked and monitored. Press to remove" : "On your watchlist. Press to remove") : "Add to watchlist")}
        disabled={busy}
        onClick={() => void (watched ? unwatch() : run(() => follow({ symbol }).unwrap()))}
      >
        <Star size={15} fill={watched ? "currentColor" : "none"} />
      </button>
      {error && <span role="status" className="text-2xs text-loss">{error}</span>}
    </>
  );
}
