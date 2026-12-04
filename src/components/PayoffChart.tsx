import type { PayoffCurvePointDto, PayoffDto } from "../api/types";

const CHART_LEFT = 34;
const CHART_RIGHT = 562;
const CHART_TOP = 20;
const CHART_BOTTOM = 164;

/**
 * Only used when a caller hands us a payoff with no precomputed curve (older
 * cached data, tests, etc.) - a straight-line approximation between max loss
 * and max profit around the breakeven. The real, strategy-accurate shape
 * (flat tops/bottoms for spreads and condors) always comes from the
 * backend's own curvePoints when present.
 */
function buildFallbackCurve(payoff: PayoffDto, spot: number): PayoffCurvePointDto[] {
  const breakeven = payoff.breakevens[0] ?? spot;
  const range = Math.max(Math.abs(spot - breakeven) * 3, spot * 0.04);
  const min = spot - range;
  const max = spot + range;
  // maxLoss is null for unlimited-risk strategies (SHORT_STRADDLE/SHORT_STRANGLE) -
  // there's no real cap to plot, so stand in a wide illustrative bound just for
  // this fallback line; the backend's own curvePoints (used whenever present)
  // already show the true, uncapped shape instead of this approximation.
  const lossBound = payoff.maxLoss ?? Math.max(Math.abs(payoff.netPremium), spot * 0.05) * 4;
  const maxProfit = payoff.maxProfit ?? lossBound * 1.6;

  return Array.from({ length: 25 }, (_, i) => {
    const price = min + ((max - min) * i) / 24;
    const progress = (price - breakeven) / Math.max(max - breakeven, 1);
    const pnl = Math.max(-lossBound, Math.min(maxProfit, progress * (maxProfit + lossBound)));
    return { underlyingPrice: price, pnl };
  });
}

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);

export function PayoffChart({ payoff, spot }: { payoff: PayoffDto; spot: number }) {
  const curve = payoff.curvePoints && payoff.curvePoints.length > 1 ? payoff.curvePoints : buildFallbackCurve(payoff, spot);

  const prices = curve.map((point) => point.underlyingPrice);
  const pnls = curve.map((point) => point.pnl);
  const priceMin = Math.min(...prices);
  const priceMax = Math.max(...prices);
  const pnlMin = payoff.maxLoss !== null ? Math.min(...pnls, -payoff.maxLoss) : Math.min(...pnls);
  const pnlMax = Math.max(...pnls, payoff.maxProfit ?? -Infinity);

  const xScale = (price: number) =>
    CHART_LEFT + ((price - priceMin) / Math.max(priceMax - priceMin, 1)) * (CHART_RIGHT - CHART_LEFT);
  const yScale = (pnl: number) =>
    CHART_BOTTOM - ((pnl - pnlMin) / Math.max(pnlMax - pnlMin, 1)) * (CHART_BOTTOM - CHART_TOP);

  const yZero = Math.min(CHART_BOTTOM, Math.max(CHART_TOP, yScale(0)));
  const points = curve.map((point) => `${xScale(point.underlyingPrice)},${yScale(point.pnl)}`).join(" ");
  const firstX = xScale(curve[0].underlyingPrice);
  const lastX = xScale(curve[curve.length - 1].underlyingPrice);
  const regionPolygon = `${points} ${lastX},${yZero} ${firstX},${yZero}`;

  const spotX = xScale(Math.min(Math.max(spot, priceMin), priceMax));
  const visibleBreakevens = payoff.breakevens.filter((be) => be >= priceMin && be <= priceMax);

  return (
    <div className="payoff-chart">
      <svg viewBox="0 0 600 190" role="img" aria-label="Payoff at expiry across the underlying price range">
        <defs>
          <linearGradient id="profitFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#00b386" stopOpacity=".3" />
            <stop offset="1" stopColor="#00b386" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="lossFill" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor="#e0393e" stopOpacity=".22" />
            <stop offset="1" stopColor="#e0393e" stopOpacity="0" />
          </linearGradient>
          <clipPath id="profitClip">
            <rect x="0" y="0" width="600" height={yZero} />
          </clipPath>
          <clipPath id="lossClip">
            <rect x="0" y={yZero} width="600" height={190 - yZero} />
          </clipPath>
        </defs>

        <line x1={CHART_LEFT} y1={yZero} x2={CHART_RIGHT} y2={yZero} className="axis-line" />

        {payoff.maxProfit !== null && (
          <line x1={CHART_LEFT} y1={yScale(payoff.maxProfit)} x2={CHART_RIGHT} y2={yScale(payoff.maxProfit)} className="profit-ref-line" />
        )}
        {payoff.maxLoss !== null && (
          <line x1={CHART_LEFT} y1={yScale(-payoff.maxLoss)} x2={CHART_RIGHT} y2={yScale(-payoff.maxLoss)} className="loss-ref-line" />
        )}

        {visibleBreakevens.map((be) => (
          <line key={be} x1={xScale(be)} y1={CHART_TOP} x2={xScale(be)} y2={CHART_BOTTOM} className="breakeven-line" />
        ))}

        <line x1={spotX} y1={CHART_TOP} x2={spotX} y2={CHART_BOTTOM} className="spot-line" />

        <polygon points={regionPolygon} fill="url(#profitFill)" clipPath="url(#profitClip)" />
        <polygon points={regionPolygon} fill="url(#lossFill)" clipPath="url(#lossClip)" />
        <polyline points={points} className="payoff-line" />

        {visibleBreakevens.map((be) => (
          <text key={be} x={xScale(be)} y="15" textAnchor="middle" className="breakeven-label">
            BE
          </text>
        ))}

        <text x={spotX} y="180" textAnchor="middle">
          Current ₹{spot.toLocaleString("en-IN")}
        </text>
        <text x={CHART_LEFT} y="180">
          ₹{Math.round(priceMin).toLocaleString("en-IN")}
        </text>
        <text x={CHART_RIGHT} y="180" textAnchor="end">
          ₹{Math.round(priceMax).toLocaleString("en-IN")}
        </text>
      </svg>
      <div className="chart-legend">
        <span><i className="profit" />Profit region</span>
        <span><i className="loss" />Loss region</span>
        <span><i className="spot" />Current price</span>
        <span><i className="breakeven" />Breakeven</span>
      </div>
      <div className="chart-ref-legend">
        {payoff.maxProfit !== null && <span>Max profit {money(payoff.maxProfit)}</span>}
        <span className={payoff.maxLoss === null ? "value-negative" : undefined}>
          Max loss {payoff.maxLoss !== null ? money(payoff.maxLoss) : "Unlimited"}
        </span>
      </div>
      {payoff.riskWarning && <p className="risk-warning">⚠ {payoff.riskWarning}</p>}
    </div>
  );
}
