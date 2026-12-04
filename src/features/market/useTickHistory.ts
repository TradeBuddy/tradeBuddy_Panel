import { useEffect, useRef, useState } from "react";

/**
 * Accumulates a rolling client-side price history for one instrument, fed by
 * whatever LTP the caller is currently observing (REST snapshot merged with
 * live ticks). There's no historical-candle endpoint on the backend yet, so
 * this is a session-only "since you opened this page" series, not multi-day
 * history - reset whenever the instrument itself changes (e.g. navigating
 * from one symbol's detail page to another without unmounting).
 */
export function useTickHistory(
  instrumentKey: string | undefined,
  ltp: number | undefined,
  maxPoints = 180
): number[] {
  const [history, setHistory] = useState<number[]>([]);
  const keyRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (instrumentKey !== keyRef.current) {
      keyRef.current = instrumentKey;
      setHistory(ltp !== undefined ? [ltp] : []);
    }
  }, [instrumentKey, ltp]);

  useEffect(() => {
    if (ltp === undefined) return;
    setHistory((prev) => {
      if (prev.length > 0 && prev[prev.length - 1] === ltp) return prev;
      const next = [...prev, ltp];
      return next.length > maxPoints ? next.slice(next.length - maxPoints) : next;
    });
  }, [ltp, maxPoints]);

  return history;
}
