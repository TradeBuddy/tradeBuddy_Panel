import { Link, Navigate } from "react-router-dom";
import { ChartCandlestick, CircleCheck, CircleDashed } from "lucide-react";
import { FUTURES_FEATURE_LABELS, useGetFuturesStatusQuery, type FuturesFeatureKey } from "../api/futuresApi";
import { FuturesMarketTable } from "../features/futures/FuturesMarketTable";

/**
 * Futures overview (trader app). Reachable only while the Futures module is on - otherwise it sends the user home.
 * It shows which Futures features are running; data panels (Radar, analysis, paper trading) appear here as each one
 * is switched on. Nothing is shown that the server didn't send.
 */

const USER_FEATURES: FuturesFeatureKey[] = [
  "FUTURES_MARKET_DATA_ENABLED",
  "FUTURES_RADAR_ENABLED",
  "FUTURES_PREDICTION_ENABLED",
  "FUTURES_PAPER_TRADING_ENABLED",
  "FUTURES_ROLLOVER_ENABLED",
];

const LINKS: Array<{ to: string; title: string; text: string; flag: FuturesFeatureKey }> = [
  { to: "/futures/radar", title: "Futures Radar", text: "BUY / SELL / NO TRADE with entry, stop-loss, targets and the reasons", flag: "FUTURES_RADAR_ENABLED" },
  { to: "/futures/predictions", title: "Predictions", text: "every BUY / SELL issued, and what happened next", flag: "FUTURES_PREDICTION_ENABLED" },
  { to: "/futures/paper", title: "Paper trading", text: "a virtual futures account with real order-book fills", flag: "FUTURES_PAPER_TRADING_ENABLED" },
  { to: "/futures/rollover", title: "Rollover", text: "current vs next month, rollover % and expiry stage", flag: "FUTURES_ROLLOVER_ENABLED" },
  { to: "/futures/backtest", title: "Backtest", text: "how each strategy would have done after costs, with a pass / fail verdict", flag: "FUTURES_BACKTEST_ENABLED" },
];

export function FuturesOverviewPage() {
  const { data: status, isLoading, isError } = useGetFuturesStatusQuery();
  if (isLoading) return <div className="page p-6"><p className="empty-state">Loading…</p></div>;
  if (isError || !status?.enabled) return <Navigate to="/" replace />;

  const anyRunning = USER_FEATURES.some((key) => status.features[key]);
  return (
    <div className="page p-4 md:p-6">
      <div className="page-header">
        <div>
          <h1 className="flex items-center gap-2"><ChartCandlestick size={22} className="text-primary" />Futures</h1>
          <p className="page-subtitle">Index and stock futures analysis: BUY, SELL or NO TRADE, with entry, stop-loss and targets. Separate from your options Radar and trades.</p>
        </div>
      </div>
      <div className="mb-4 grid gap-3 md:grid-cols-2">
        {LINKS.filter((l) => status.features[l.flag]).map((l) => (
          <Link key={l.to} to={l.to} className="card flex items-center justify-between p-4 no-underline">
            <span><strong className="text-ink">{l.title}</strong> <span className="text-sm text-ink-muted">— {l.text}</span></span>
            <span className="text-sm font-semibold text-primary">Open →</span>
          </Link>
        ))}
      </div>
      {status.features.FUTURES_MARKET_DATA_ENABLED && <div className="mb-4"><FuturesMarketTable /></div>}
      <section className="card p-4">
        <h2 className="m-0 text-base font-bold text-ink">What's available</h2>
        <ul className="m-0 mt-3 grid list-none gap-2 p-0 sm:grid-cols-2">
          {USER_FEATURES.map((key) => {
            const on = status.features[key];
            return (
              <li key={key} className="flex items-center gap-2 text-sm">
                {on ? <CircleCheck size={16} className="text-profit" /> : <CircleDashed size={16} className="text-ink-faint" />}
                <span className={on ? "font-semibold text-ink" : "text-ink-muted"}>{FUTURES_FEATURE_LABELS[key]}</span>
                <span className="text-xs text-ink-faint">{on ? "running" : "coming soon"}</span>
              </li>
            );
          })}
        </ul>
        {!anyRunning && <p className="m-0 mt-3 text-sm text-ink-muted">Futures is being set up. No futures opportunities are generated yet - they'll appear here once market data and the Futures Radar are switched on.</p>}
        {anyRunning && !status.features.FUTURES_RADAR_ENABLED && <p className="m-0 mt-3 text-sm text-ink-muted">Live futures prices, basis and OI buildup are available above. BUY / SELL / NO TRADE opportunities come with the Futures Radar.</p>}
      </section>
      <p className="mt-4 text-xs text-ink-faint">Futures carry unlimited risk in either direction and use margin; a stop-loss limits planned risk but can't guarantee it in a gap. Nothing here is investment advice.</p>
    </div>
  );
}
