import { useEffect } from "react";
import { useGetLiveDataStatusQuery } from "../../api/connectionApi";
import { useAppSelector } from "../../app/hooks";

// Backstop poll - the market socket's `live-access` frames normally flip the state instantly.
const POLL_MS = 30_000;
const POLL_CONFIRMED_MS = 5 * 60_000;

/**
 * Whether live market data is on for this user. It comes from ONE central
 * Upstox account that an admin connects - users don't connect their own for
 * prices, the option chain or the radar.
 */
export function useLiveData(options: { skip?: boolean } = {}) {
  const socketEntitled = useAppSelector((state) => state.market.entitled);
  const socketConnected = useAppSelector((state) => state.market.connected);
  const { data, isLoading, isError, refetch } = useGetLiveDataStatusQuery(undefined, {
    skip: options.skip,
    skipPollingIfUnfocused: true,
    pollingInterval: socketConnected && socketEntitled === true ? POLL_CONFIRMED_MS : POLL_MS,
  });

  // The socket hears about a change (central account connected/expired) before the cached status does.
  useEffect(() => {
    if (socketEntitled !== null && !options.skip) void refetch();
  }, [socketEntitled, refetch, options.skip]);

  // Only a definite "off" counts as off: while loading or on a network error the page stays usable
  // (the server still refuses live data when it is really off, so nothing leaks).
  const off = (Boolean(data) && !data!.live) || socketEntitled === false;
  return {
    live: !off && !isLoading && !isError && Boolean(data),
    off,
    isLoading,
    source: data?.source ?? null,
    centralExpired: data?.central.expired ?? false,
  };
}
