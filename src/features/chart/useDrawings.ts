import { useCallback, useEffect, useState } from "react";
import { parseDrawings, type Drawing } from "../../components/drawings/geometry";

/** More than anyone draws by hand - a ceiling so a runaway loop can't fill the browser's storage. */
export const MAX_DRAWINGS = 200;
const keyFor = (symbol: string) => `tradebuddy.drawings.${symbol.toUpperCase()}`;

function load(symbol: string): Drawing[] {
  try {
    return parseDrawings(localStorage.getItem(keyFor(symbol)));
  } catch {
    return [];
  }
}

/**
 * A symbol's drawings, kept in this browser like TradingView keeps them per symbol - the same lines show on every
 * timeframe of that symbol, since they're anchored to time and price, not to bars.
 */
export function useDrawings(symbol: string) {
  const [drawings, setDrawings] = useState<Drawing[]>(() => load(symbol));
  useEffect(() => setDrawings(load(symbol)), [symbol]);
  const update = useCallback(
    (next: Drawing[]) => {
      const capped = next.slice(-MAX_DRAWINGS);
      setDrawings(capped);
      try {
        if (capped.length) localStorage.setItem(keyFor(symbol), JSON.stringify(capped));
        else localStorage.removeItem(keyFor(symbol));
      } catch {
        /* Private mode / blocked storage - drawings last for this visit only. */
      }
    },
    [symbol]
  );
  return { drawings, setDrawings: update };
}
