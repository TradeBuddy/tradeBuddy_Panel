export interface CandlestickPoint {
  timestamp: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export interface LiveCandles {
  candles: CandlestickPoint[];
  /** True when the backend's last bar is more than one full interval old and the live price got its own extra bar. */
  isFeedStale: boolean;
}

/**
 * Folds the instrument's current ticking LTP into the candle list so the
 * chart (and any strategy run over it) sees a "live" last bar.
 *
 * The live price only melts into the last bar while that bar's own bucket
 * hasn't fully elapsed yet. If the backend's candle aggregation has
 * stalled and the "last" bar it returned is more than one full interval
 * in the past, melting live ticks into it would silently stretch a real
 * historical candle into an increasingly inaccurate blob with a frozen,
 * misleading timestamp. Instead, an honest new bar is appended for the
 * live price alone and `isFeedStale` is set so the page can say the
 * candle feed itself is lagging.
 */
export function withLiveBar(
  candles: CandlestickPoint[],
  liveClose: number | null | undefined,
  intervalMs: number,
  now: number = Date.now()
): LiveCandles {
  if (liveClose == null || candles.length === 0) return { candles, isFeedStale: false };

  const lastCandle = candles[candles.length - 1];
  const lastCandleEndMs = new Date(lastCandle.timestamp).getTime() + intervalMs;
  if (now - lastCandleEndMs > intervalMs) {
    return {
      candles: [
        ...candles,
        {
          timestamp: new Date(Math.floor(now / intervalMs) * intervalMs).toISOString(),
          open: liveClose,
          high: liveClose,
          low: liveClose,
          close: liveClose,
        },
      ],
      isFeedStale: true,
    };
  }

  return {
    candles: candles.map((candle, index) =>
      index === candles.length - 1
        ? {
            ...candle,
            close: liveClose,
            high: Math.max(candle.high, liveClose),
            low: Math.min(candle.low, liveClose),
          }
        : candle
    ),
    isFeedStale: false,
  };
}
