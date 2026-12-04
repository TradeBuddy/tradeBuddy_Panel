import { useAppSelector } from "../../app/hooks";
import { useGetRadarTopOpportunitiesQuery } from "../../api/radarApi";
import type { RadarSummaryDto } from "../../api/types";

/**
 * The Radar summary (ranked opportunities, max loss/profit, greeks -
 * everything), kept live: the websocket pushes a fresh one on connect and
 * again on every background scan while the market's open (~every 3s), so
 * this prefers that over polling REST. The REST call still fires exactly
 * once, as the fallback shown before the socket's first frame arrives (page
 * just opened, or the socket is still reconnecting) - never polled, since
 * the socket supersedes it the moment a frame lands.
 */
export function useRadarSummary(): {
  data: RadarSummaryDto | undefined;
  isLoading: boolean;
  isFetching: boolean;
  /** True once the socket has delivered at least one summary - REST's one-time fetch is showing otherwise. */
  isLive: boolean;
} {
  const liveSummary = useAppSelector((state) => state.radar.summary);
  const rest = useGetRadarTopOpportunitiesQuery();

  return {
    data: liveSummary ?? rest.data,
    isLoading: liveSummary === null && rest.isLoading,
    isFetching: liveSummary === null && rest.isFetching,
    isLive: liveSummary !== null,
  };
}
