import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useGetAllMarketDataQuery } from "../api/marketApi";
import { OptionChainPanel } from "../components/OptionChainPanel";
import { useMergedTick } from "../features/market/useMergedTick";
import { computeChange } from "../utils/priceChange";
import { TRADABLE_INDICES } from "../constants/watchlist";

export function OptionChainPage() {
  // ?symbol= lets other views (the OI chain drawer's "Full page") deep-link a specific underlying.
  const [searchParams, setSearchParams] = useSearchParams();
  const underlyingSymbol = searchParams.get("symbol")?.toUpperCase() || "NIFTY";
  const setUnderlyingSymbol = (symbol: string) => setSearchParams({ symbol }, { replace: true });

  // Reuses the same bulk /market query the dashboard already made (RTK
  // Query cache hit, not a second network call) to build the underlying
  // picker dynamically from whatever the backend actually tracks, instead
  // of a hardcoded list. India VIX is excluded - it has no option chain.
  const { data: marketData } = useGetAllMarketDataQuery();

  const underlyingOptions = useMemo(() => {
    const symbols = (marketData ?? [])
      .map((item) => item.symbol)
      .filter((symbol) => symbol !== "INDIA VIX");

    const indices = TRADABLE_INDICES.filter((symbol) => symbols.includes(symbol));
    const stocks = symbols.filter((symbol) => !TRADABLE_INDICES.includes(symbol)).sort();

    return [...indices, ...stocks];
  }, [marketData]);

  const underlyingSnapshot = useMemo(
    () => (marketData ?? []).find((item) => item.symbol === underlyingSymbol),
    [marketData, underlyingSymbol]
  );
  const { merged: mergedUnderlying } = useMergedTick(underlyingSnapshot);
  const underlyingChange = mergedUnderlying ? computeChange(mergedUnderlying.ltp, mergedUnderlying.prevClose) : null;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Option Chain</h1>
          <p className="page-subtitle">Live call and put quotes by strike, for any tracked index or stock.</p>
        </div>
      </div>

      <OptionChainPanel
        underlyingSymbol={underlyingSymbol}
        underlyingPrice={mergedUnderlying?.ltp}
        underlyingChange={underlyingChange}
        leadingControl={
          <select value={underlyingSymbol} onChange={(e) => setUnderlyingSymbol(e.target.value)}>
            {underlyingOptions.map((symbol) => (
              <option key={symbol} value={symbol}>
                {symbol}
              </option>
            ))}
          </select>
        }
      />
    </div>
  );
}
