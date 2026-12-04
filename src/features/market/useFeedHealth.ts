import { useEffect, useState } from "react";
import { useAppSelector } from "../../app/hooks";
import { isNseSessionOpen } from "../../utils/marketHours";

/** No tick for this long during the session = the feed is stalled, even if the socket is connected. */
export const STALL_AFTER_MS = 20_000;

export type FeedHealth =
  | { kind: "live"; lastTickAgoMs: number }
  | { kind: "stalled"; lastTickAgoMs: number | null }
  | { kind: "closed" }
  | { kind: "locked" }
  | { kind: "reconnecting" };

/**
 * What the user actually gets, not just whether a socket is open: "live"
 * only while ticks keep arriving. Connected + entitled + market open + no
 * ticks = "stalled" (the server's broker feed isn't streaming).
 */
export function useFeedHealth(): FeedHealth {
  const marketUp = useAppSelector((state) => state.market.connected);
  const radarUp = useAppSelector((state) => state.radar?.connected ?? false);
  const entitled = useAppSelector((state) => state.market.entitled);
  const lastTickAt = useAppSelector((state) => state.market.lastTickAt);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(timer);
  }, []);

  if (!marketUp || !radarUp) return { kind: "reconnecting" };
  if (entitled === false) return { kind: "locked" };
  if (!isNseSessionOpen(now)) return { kind: "closed" };
  const ago = lastTickAt === null ? null : now - lastTickAt;
  return ago !== null && ago <= STALL_AFTER_MS ? { kind: "live", lastTickAgoMs: ago } : { kind: "stalled", lastTickAgoMs: ago };
}
