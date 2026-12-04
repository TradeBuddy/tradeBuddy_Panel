import type { CandlestickPoint } from "../utils/candles";
import type { StrategyDefinition, StrategyResult } from "../utils/strategies";

function fmt2(value: number): string {
  return value.toFixed(2);
}

/**
 * The strategy's current position, read off its most recent fill: which
 * way, why, the fill price and bar, and how far price has moved since.
 * Fills follow TradingView's order handling - an order placed on a bar's
 * close fills on a later bar - so a fill shown here doesn't vanish when a
 * bar closes; an order still waiting to fill isn't shown at all.
 */
export function StrategySuggestion({
  definition,
  result,
  candles,
  timeframeLabel,
  eyebrow,
}: {
  definition: StrategyDefinition;
  result: StrategyResult;
  candles: CandlestickPoint[];
  timeframeLabel: string;
  /** Who/what this call is for, shown above it - e.g. "For you · Swing Trader · 1h candles". */
  eyebrow?: string;
}) {
  const title = definition.params ? `${definition.label} (${definition.params})` : definition.label;

  if (candles.length < definition.minBars) {
    return (
      <div className="strategy-suggestion neutral">
        <div className="strategy-suggestion-body">
          {eyebrow && <span className="strategy-suggestion-eyebrow">{eyebrow}</span>}
          <span>
            <strong>{title}</strong> needs at least {definition.minBars} {timeframeLabel} candles to give a signal -
            only {candles.length} loaded{candles.length === 0 ? " yet" : ". Try a shorter timeframe"}.
          </span>
        </div>
      </div>
    );
  }

  const latest = result.signals[result.signals.length - 1];
  if (!latest) {
    return (
      <div className="strategy-suggestion neutral">
        <div className="strategy-suggestion-body">
          {eyebrow && <span className="strategy-suggestion-eyebrow">{eyebrow}</span>}
          <span>
            No <strong>{title}</strong> buy/sell signal in the loaded {timeframeLabel} candles yet.
          </span>
        </div>
      </div>
    );
  }

  const lastIndex = candles.length - 1;
  const barsAgo = lastIndex - latest.index;
  const current = candles[lastIndex].close;
  const movePct = latest.price !== 0 ? ((current - latest.price) / latest.price) * 100 : 0;
  const signalTime = new Date(candles[latest.index].timestamp).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  const sideClass = latest.side === "BUY" ? "buy" : "sell";

  return (
    <div className={`strategy-suggestion ${sideClass}`}>
      <span className={`strategy-suggestion-badge ${sideClass}`}>{latest.side}</span>
      <div className="strategy-suggestion-body">
        {eyebrow && <span className="strategy-suggestion-eyebrow">{eyebrow}</span>}
        <div>
          <strong>{definition.reason[latest.side]}</strong>
        </div>
        <div className="strategy-suggestion-meta">
          {title} · {latest.side === "BUY" ? "bought" : "sold"} at {fmt2(latest.price)} on {signalTime} (
          {barsAgo === 0 ? "this bar" : `${barsAgo} bar${barsAgo === 1 ? "" : "s"} ago`}) · now {fmt2(current)} (
          {movePct >= 0 ? "+" : ""}
          {fmt2(movePct)}%)
        </div>
        <div className="strategy-suggestion-disclaimer">
          Mechanical signal using the same rules as TradingView's built-in {definition.label} strategy. Not
          investment advice.
        </div>
      </div>
    </div>
  );
}
