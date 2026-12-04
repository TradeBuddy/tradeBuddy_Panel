import { useEffect } from "react";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import { useGetOpportunityQuery } from "../../api/opportunityApi";
import { radarSymbolWatched } from "./radarSlice";
import type { OpportunityResponseDto } from "../../api/types";

/**
 * One underlying's opportunity detail, kept live: tells useRadarSocket (via
 * radarSymbolWatched) which symbol this page is on, and that socket pushes a
 * personalized recompute on every background scan while it stays mounted.
 * The REST call still fires exactly once per symbol, as the fallback shown
 * before the socket's first frame for THIS symbol arrives - same
 * REST-once-then-socket-takes-over pattern as useRadarSummary.
 *
 * Personalized, unlike useRadarSummary's shared broadcast: risk level is a
 * scoring input that can change which strikes get picked, not just the score,
 * so this can't be a generic push - see radar.gateway.ts.
 */
export function useOpportunityDetail(symbol: string): {
  data: OpportunityResponseDto | undefined;
  isLoading: boolean;
  isLive: boolean;
} {
  const dispatch = useAppDispatch();
  const watchedSymbol = useAppSelector((state) => state.radar.watchedSymbol);
  const liveDetail = useAppSelector((state) => state.radar.opportunityDetail);
  const rest = useGetOpportunityQuery(symbol);

  useEffect(() => {
    dispatch(radarSymbolWatched(symbol));
    return () => {
      // Only clear if nothing else has already taken over watching a
      // different symbol (e.g. this effect's cleanup running after a fast
      // symbol-to-symbol navigation already set the new one).
      dispatch((_dispatch, getState) => {
        if (getState().radar.watchedSymbol === symbol) {
          _dispatch(radarSymbolWatched(null));
        }
      });
    };
  }, [dispatch, symbol]);

  // liveDetail is only ever populated for `watchedSymbol` (radarSlice clears
  // it on every symbol change) - this guard is what stops a still-in-flight
  // update for the PREVIOUS symbol being shown for a split second here.
  const live = watchedSymbol === symbol ? liveDetail : null;

  return {
    data: live ?? rest.data,
    isLoading: live === null && rest.isLoading,
    isLive: live !== null,
  };
}
