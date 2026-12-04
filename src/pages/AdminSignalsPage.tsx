import { useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  FlaskConical,
  Radar,
  RefreshCw,
  Search,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { useGetSignalBoardQuery, useRunStrategyBacktestMutation, type SignalBoardDto } from "../api/adminApi";
import { useAppTheme } from "../features/theme/ThemeProvider";

const inr = (v: number | null): string => (v === null ? "—" : `₹${Math.round(Math.abs(v)).toLocaleString("en-IN")}`);

const CHECK_LABEL: Record<string, string> = {
  PROVEN_EDGE: "Backtest edge",
  RISK_REWARD: "Risk / reward",
  COVERS_COSTS: "Target covers costs",
  TREND: "Today's trend",
  RADAR_AND_INDICATORS: "Radar + TradingView",
  CONCENTRATION: "Not over-concentrated",
};

const TRADER_TYPES = [
  "OPTIONS_TRADER",
  "SCALPER",
  "INTRADAY_TRADER",
  "SWING_TRADER",
  "SHORT_TERM_INVESTOR",
  "POSITIONAL_TRADER",
  "LONG_TERM_INVESTOR",
  "CONSERVATIVE_INVESTOR",
];

const typeLabel = (t: string): string => t.toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const strategyLabel = (s: string): string =>
  s
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

function trendBadgeCls(dir: string | null | undefined, dark: boolean): string {
  if (dir === "UP" || dir === "BUY") {
    return dark
      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
      : "border-emerald-200 bg-emerald-50 text-emerald-700";
  }
  if (dir === "DOWN" || dir === "SELL") {
    return dark
      ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
      : "border-rose-200 bg-rose-50 text-rose-700";
  }
  return dark ? "border-[#363d4d] bg-[#12151c] text-slate-300" : "border-slate-300 bg-slate-100 text-slate-600";
}

function scoreToneCls(score: number, dark: boolean): string {
  if (score > 0.2) {
    return dark
      ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
      : "border-emerald-200 bg-emerald-50 text-emerald-700";
  }
  if (score < -0.2) {
    return dark
      ? "border-rose-500/35 bg-rose-500/15 text-rose-300"
      : "border-rose-200 bg-rose-50 text-rose-700";
  }
  return dark ? "border-[#363d4d] bg-[#12151c] text-slate-300" : "border-slate-200 bg-slate-100 text-slate-600";
}

function SymbolCard({ s, dark }: { s: SignalBoardDto["symbols"][number]; dark: boolean }): JSX.Element {
  const buy = s.verdict.startsWith("BUY");
  const topBar = buy ? "bg-emerald-500" : s.trendToday === "UP" ? "bg-[#2962ff]" : s.trendToday === "DOWN" ? "bg-rose-500" : "bg-slate-400";
  const compositeScore = s.indicators?.score ?? 0;
  const meterPct = Math.min(100, Math.max(0, ((compositeScore + 1) / 2) * 100));

  return (
    <article
      className={`admin-signal-card flex h-full flex-col overflow-hidden rounded-[20px] border transition-colors ${
        dark
          ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_14px_34px_-16px_rgba(0,0,0,0.85)]"
          : "border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)]"
      }`}
    >
      <div className={`h-[3px] w-full shrink-0 ${topBar}`} aria-hidden />

      {/* Header */}
      <div
        className={`flex flex-col gap-2.5 border-0 border-b border-solid p-4 ${
          dark ? "border-[#272c38] bg-[#141820]" : "border-slate-200 bg-[#f4f7fc]"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-xs font-extrabold ${
                dark ? "border-blue-500/35 bg-blue-500/15 text-blue-300" : "border-blue-200 bg-blue-50 text-blue-700"
              }`}
            >
              {s.symbol.slice(0, 2)}
            </span>
            <div>
              <h2 className={`m-0 text-base font-extrabold tracking-tight ${dark ? "text-white" : "text-slate-950"}`}>
                {s.symbol}
              </h2>
              <span className={`text-xs font-bold tabular-nums ${dark ? "text-slate-300" : "text-slate-600"}`}>
                {s.price === null ? "No live price" : s.price.toLocaleString("en-IN")}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-1.5">
            <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${trendBadgeCls(s.trendToday, dark)}`}>
              {s.trendToday === "UP" ? <TrendingUp size={11} aria-hidden /> : s.trendToday === "DOWN" ? <TrendingDown size={11} aria-hidden /> : null}
              Today {s.trendToday ?? "unknown"}
            </span>
            <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${trendBadgeCls(s.prediction?.direction, dark)}`}>
              Radar {s.prediction ? `${s.prediction.direction} (${Math.round(s.prediction.probabilityUp * 100)}% up)` : "no prediction"}
            </span>
          </div>
        </div>

        {/* Auto-pilot Verdict Banner */}
        <div
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold ${
            buy
              ? dark
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : "border-emerald-300 bg-emerald-50 text-emerald-800"
              : dark
                ? "border-[#272c38] bg-[#12151c] text-slate-200"
                : "border-slate-200 bg-white text-slate-800"
          }`}
        >
          <span className={`h-2 w-2 shrink-0 rounded-full ${buy ? "bg-emerald-500" : "bg-slate-400"}`} aria-hidden />
          <span>Auto-pilot: {s.verdict}</span>
        </div>
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col gap-4 p-4">
        {/* TradingView Indicators */}
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className={`m-0 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider ${dark ? "text-slate-300" : "text-slate-600"}`}>
              <BarChart3 size={13} className={dark ? "text-blue-400" : "text-blue-600"} aria-hidden />
              TradingView indicators (daily)
            </h3>
            {s.indicators && (
              <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums ${scoreToneCls(s.indicators.score, dark)}`}>
                score {s.indicators.score.toFixed(2)}
              </span>
            )}
          </div>

          {s.indicators ? (
            <div className={`overflow-hidden rounded-xl border ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-[#f4f7fc]"}`}>
              {/* Composite score bar */}
              <div className={`flex items-center gap-2 border-0 border-b border-solid px-3 py-2 ${dark ? "border-[#272c38]" : "border-slate-200"}`}>
                <span className={`text-[10.5px] font-bold ${dark ? "text-rose-400" : "text-rose-600"}`}>SELL</span>
                <div className={`relative h-1.5 flex-1 overflow-hidden rounded-full ${dark ? "bg-[#272c38]" : "bg-slate-200"}`}>
                  <div
                    className={`h-full rounded-full ${compositeScore >= 0.2 ? "bg-emerald-500" : compositeScore <= -0.2 ? "bg-rose-500" : "bg-blue-500"}`}
                    style={{ width: `${meterPct}%` }}
                  />
                </div>
                <span className={`text-[10.5px] font-bold ${dark ? "text-emerald-400" : "text-emerald-700"}`}>BUY</span>
              </div>

              <table className="w-full border-collapse text-xs tabular-nums">
                <tbody>
                  {s.indicators.components.map((c) => {
                    const sig = c.score > 0.2 ? "BUY" : c.score < -0.2 ? "SELL" : "NEUTRAL";
                    return (
                      <tr
                        key={c.name}
                        className={`border-0 border-t border-solid first:border-t-0 ${dark ? "border-[#272c38]/80" : "border-slate-200/80"}`}
                      >
                        <td className={`px-3 py-2 font-medium ${dark ? "text-slate-200" : "text-slate-800"}`}>{c.name}</td>
                        <td className={`px-2 py-2 text-right font-semibold ${dark ? "text-slate-400" : "text-slate-600"}`}>
                          {Number.isFinite(c.value) ? c.value.toFixed(2) : "—"}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <span className={`inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold ${scoreToneCls(c.score, dark)}`}>
                            {sig}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div
              className={`rounded-xl border border-dashed p-3.5 text-xs ${
                dark ? "border-[#272c38] bg-[#12151c] text-slate-400" : "border-slate-300 bg-[#f4f7fc] text-slate-600"
              }`}
            >
              Not available (no live price or not enough daily history).
            </div>
          )}
        </div>

        {/* Radar Setups */}
        <div className="mt-auto">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className={`m-0 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider ${dark ? "text-slate-300" : "text-slate-600"}`}>
              <Radar size={13} className={dark ? "text-emerald-400" : "text-emerald-600"} aria-hidden />
              Radar setups
            </h3>
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                dark ? "border-[#272c38] bg-[#12151c] text-slate-300" : "border-slate-200 bg-slate-100 text-slate-700"
              }`}
            >
              {s.setups.length}
            </span>
          </div>

          {s.setups.length === 0 ? (
            <div
              className={`rounded-xl border border-dashed px-3.5 py-3 text-xs ${
                dark ? "border-[#272c38] bg-[#12151c] text-slate-400" : "border-slate-300 bg-[#f4f7fc] text-slate-600"
              }`}
            >
              Nothing on the radar for this symbol.
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {s.setups.map((setup) => (
                <div
                  key={setup.strategy}
                  className={`rounded-xl border p-3 ${
                    dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-[#f4f7fc]"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className={`text-xs font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
                      {strategyLabel(setup.strategy)}
                    </strong>
                    <span className={`rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${trendBadgeCls(setup.leans, dark)}`}>
                      {setup.leans}
                    </span>
                    <span
                      className={`ml-auto rounded-md border px-2 py-0.5 text-[10.5px] font-extrabold ${
                        setup.autoPilotWouldBuy
                          ? dark
                            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                            : "border-emerald-300 bg-emerald-50 text-emerald-700"
                          : dark
                            ? "border-[#363d4d] bg-[#171b24] text-slate-300"
                            : "border-slate-300 bg-white text-slate-600"
                      }`}
                    >
                      {setup.autoPilotWouldBuy ? "WOULD BUY" : setup.radarReady ? "BLOCKED" : "NOT READY"}
                    </span>
                  </div>

                  <p className={`m-0 mt-1 text-[11px] font-medium ${dark ? "text-slate-400" : "text-slate-600"}`}>
                    {setup.radarStatus} · score <b className={dark ? "text-slate-200" : "text-slate-900"}>{Math.round(setup.confidenceScore)}</b> · risk{" "}
                    <span className="text-rose-600 dark:text-rose-400">{inr(setup.maxLoss)}</span> / reward{" "}
                    <span className="text-emerald-600 dark:text-emerald-400">{setup.maxProfit === null ? "uncapped" : inr(setup.maxProfit)}</span>
                  </p>

                  <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0 text-xs">
                    {setup.checks.map((c) => (
                      <li key={c.check} className="flex items-start gap-1.5">
                        {c.pass ? (
                          <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-emerald-500" aria-hidden />
                        ) : (
                          <XCircle size={13} className="mt-0.5 shrink-0 text-rose-500" aria-hidden />
                        )}
                        <span className="min-w-0 leading-snug">
                          <b className={c.pass ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}>
                            {CHECK_LABEL[c.check] ?? c.check}:
                          </b>{" "}
                          <span className={dark ? "text-slate-300" : "text-slate-700"}>{c.detail}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

function BacktestBanner({ data, dark }: { data: SignalBoardDto; dark: boolean }): JSX.Element | null {
  const [run, { isLoading }] = useRunStrategyBacktestMutation();
  const running = data.backtestRun.running;
  const last = data.backtestRun.last;
  if (data.verdictsStored && !running && !last?.error) return null;

  return (
    <section
      className={`rounded-[18px] border border-l-[4px] p-4 ${
        running
          ? dark
            ? "border-[#272c38] border-l-[#2962ff] bg-[#171b24]"
            : "border-slate-300 border-l-[#2962ff] bg-white shadow-sm"
          : dark
            ? "border-rose-500/35 border-l-rose-500 bg-rose-500/10"
            : "border-rose-300 border-l-rose-500 bg-rose-50"
      }`}
    >
      {running ? (
        <div className="flex items-center gap-3 text-xs font-semibold">
          <RefreshCw size={15} className="shrink-0 animate-spin text-[#2962ff]" aria-hidden />
          <span className={dark ? "text-slate-200" : "text-slate-800"}>
            Backtest running for {running.scopes.join(" + ").toLowerCase()} since{" "}
            {new Date(running.startedAt).toLocaleTimeString("en-IN")} — the table below updates automatically when finished.
          </span>
        </div>
      ) : (
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <AlertTriangle size={18} className="mt-0.5 shrink-0 text-rose-500" aria-hidden />
            <div>
              <strong className={`block text-sm font-extrabold ${dark ? "text-rose-200" : "text-rose-900"}`}>
                {last?.error
                  ? `Last backtest failed: ${last.error}`
                  : "No backtest results stored yet — auto-pilot buys nothing until validation runs."}
              </strong>
              <p className={`m-0 mt-0.5 text-xs ${dark ? "text-rose-200/80" : "text-rose-800"}`}>
                Indices take 1–2 minutes; stocks take longer (also runs automatically every evening at 18:30 IST).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => void run({ scopes: ["INDEX"] })}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-0 bg-[#2962ff] px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:opacity-60"
            >
              <FlaskConical size={13} aria-hidden /> Run indices backtest
            </button>
            <button
              type="button"
              disabled={isLoading}
              onClick={() => void run({ scopes: ["INDEX", "STOCK"] })}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors disabled:opacity-60 ${
                dark
                  ? "border-[#363d4d] bg-[#171b24] text-slate-200 hover:border-blue-500/50"
                  : "border-slate-300 bg-white text-slate-800 hover:border-blue-400"
              }`}
            >
              Run indices + stocks
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function StrategyPills({ items, dark }: { items: string[]; dark: boolean }) {
  if (!items.length) {
    return (
      <span
        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
          dark ? "border-[#272c38] bg-[#12151c] text-slate-400" : "border-slate-200 bg-slate-100 text-slate-500"
        }`}
      >
        Nothing proven
      </span>
    );
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((x) => (
        <span
          key={x}
          className={`inline-flex rounded-lg border px-2 py-0.5 text-[11px] font-bold ${
            dark
              ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {strategyLabel(x)}
        </span>
      ))}
    </div>
  );
}

function ProvenTable({ data, dark }: { data: SignalBoardDto; dark: boolean }): JSX.Element {
  return (
    <section
      className={`admin-signal-matrix overflow-hidden rounded-[20px] border ${
        dark
          ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_14px_34px_-16px_rgba(0,0,0,0.85)]"
          : "border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)]"
      }`}
    >
      <div
        className={`admin-signal-matrix-header flex flex-wrap items-center justify-between gap-2 border-0 border-b border-solid px-5 py-3.5 ${
          dark ? "border-[#272c38] bg-[#141820]" : "border-slate-200 bg-[#f4f7fc]"
        }`}
      >
        <div className="flex items-start gap-2.5">
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
              dark ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300" : "border-emerald-200 bg-emerald-50 text-emerald-700"
            }`}
          >
            <ShieldCheck size={16} aria-hidden />
          </span>
          <div>
            <h2 className={`m-0 text-sm font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
              What auto-pilot may buy, per trading type
            </h2>
            <p className={`m-0 mt-0.5 text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>
              Strategies with proven profit after costs in the nightly walk-forward backtest at each holding period.
            </p>
          </div>
        </div>
      </div>

      <div className="admin-signal-matrix-scroll overflow-x-auto">
        <table className="w-full min-w-[740px] border-collapse text-left text-xs">
          <thead>
            <tr
              className={`border-0 border-b border-solid text-[10.5px] font-extrabold uppercase tracking-wider ${
                dark ? "border-[#272c38] bg-[#141820]/70 text-slate-400" : "border-slate-200 bg-slate-50 text-slate-500"
              }`}
            >
              <th className="px-5 py-3">Trading type</th>
              <th className="px-3 py-3">Hold</th>
              <th className="px-3 py-3">Indices</th>
              <th className="px-5 py-3">Stocks</th>
            </tr>
          </thead>
          <tbody>
            {data.provenByTraderType.map((row) => {
              const selected = row.traderType === data.traderType;
              return (
                <tr
                  key={row.traderType}
                  className={`border-0 border-b border-solid transition-colors last:border-b-0 ${
                    selected
                      ? dark
                        ? "border-[#272c38] bg-blue-500/10"
                        : "border-slate-200 bg-blue-50/70"
                      : dark
                        ? "border-[#272c38]/70 hover:bg-[#1d222e]"
                        : "border-slate-200/80 hover:bg-slate-50"
                  }`}
                >
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <span className={`font-bold ${selected ? (dark ? "text-blue-300" : "text-blue-800") : dark ? "text-slate-200" : "text-slate-900"}`}>
                        {typeLabel(row.traderType)}
                      </span>
                      {selected && (
                        <span className="rounded-md bg-[#2962ff] px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                          Viewing
                        </span>
                      )}
                    </div>
                  </td>
                  <td className={`whitespace-nowrap px-3 py-3 font-semibold tabular-nums ${dark ? "text-slate-300" : "text-slate-600"}`}>
                    {row.horizonDays} day{row.horizonDays === 1 ? "" : "s"}
                  </td>
                  <td className="px-3 py-3">
                    <StrategyPills items={row.INDEX} dark={dark} />
                  </td>
                  <td className="px-5 py-3">
                    <StrategyPills items={row.STOCK} dark={dark} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function AdminSignalsPage(): JSX.Element {
  const { dark } = useAppTheme();
  const [symbols, setSymbols] = useState("NIFTY,BANKNIFTY,SENSEX");
  const [query, setQuery] = useState("NIFTY,BANKNIFTY,SENSEX");
  const [traderType, setTraderType] = useState("OPTIONS_TRADER");
  const { data, isFetching, error, refetch } = useGetSignalBoardQuery(
    { symbols: query, traderType },
    { skipPollingIfUnfocused: true, pollingInterval: 30_000, refetchOnMountOrArgChange: true },
  );

  const selectCls = `h-9 cursor-pointer rounded-xl border !px-3 !py-0 text-xs font-bold outline-none transition-colors ${
    dark
      ? "border-[#272c38] bg-[#12151c] text-slate-100 hover:border-[#363d4d] focus:border-blue-500/60 [color-scheme:dark]"
      : "border-slate-300 bg-[#f4f7fc] text-slate-800 hover:border-slate-400 focus:border-blue-500 focus:bg-white [color-scheme:light]"
  }`;

  const activeChecks = data
    ? [
        data.checksOn.provenEdge && "Backtest edge",
        data.checksOn.trend && "Trend",
        data.checksOn.radarAndIndicators && "Radar + TradingView",
      ]
        .filter(Boolean)
        .join(" · ") || "None"
    : "";

  return (
    <div
      data-dashboard-themed="true"
      className={`admin-signals-page min-h-full pb-10 transition-colors ${dark ? "bg-[#0f1115] text-slate-100" : "bg-[#eaeff7] text-slate-900"}`}
    >
      {/* ── TOP STATUS RIBBON ─────────────────────────────────────────────── */}
      <div
        className={`border-0 border-b border-solid px-4 py-2 text-xs sm:px-6 ${
          dark
            ? "border-[#272c38]/90 bg-[#12151c] text-slate-400"
            : "border-slate-300/90 bg-white text-slate-700 shadow-[0_1px_4px_rgba(15,23,42,0.04)]"
        }`}
      >
        <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {data ? (
              <>
                <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${trendBadgeCls(data.marketTrend, dark)}`}>
                  NIFTY today {data.marketTrend ?? "unknown"}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                    data.radarData === "LIVE"
                      ? dark
                        ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                        : "border-emerald-300 bg-emerald-50 text-emerald-800"
                      : dark
                        ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                        : "border-amber-300 bg-amber-50 text-amber-800"
                  }`}
                >
                  Radar data: {data.radarData}
                </span>
                <span className="hidden text-xs font-medium md:inline">
                  Checks on: <strong className={dark ? "text-slate-200" : "text-slate-800"}>{activeChecks}</strong> ·{" "}
                  {typeLabel(data.traderType ?? "no type")} ({data.horizonDays}-day hold)
                </span>
              </>
            ) : (
              <span className="text-[11px] font-bold uppercase tracking-wider">Signal Engine Diagnostics · Polling every 30s</span>
            )}
          </div>

          <div className="flex items-center gap-2 text-[11px] font-semibold">
            {isFetching && (
              <span className="inline-flex items-center gap-1 text-blue-400">
                <RefreshCw size={11} className="animate-spin" aria-hidden /> Updating…
              </span>
            )}
            <span>Auto-refreshes every 30s</span>
          </div>
        </div>
      </div>

      <div className="page admin-signals-content flex flex-col gap-5 pt-5">
        {/* ── HEADER + QUERY CONTROLS ─────────────────────────────────────── */}
        <header className="admin-signals-command flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
          <div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.14em] ${
                dark ? "border-blue-500/35 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-700"
              }`}
            >
              <Activity size={11} aria-hidden /> Signal Engine Inspector
            </span>
            <h1 className={`m-0 mt-1.5 text-2xl font-extrabold tracking-tight sm:text-[1.75rem] ${dark ? "text-white" : "text-slate-950"}`}>
              Signals
            </h1>
            <p className={`m-0 mt-0.5 text-sm ${dark ? "text-slate-300" : "text-slate-600"}`}>
              Radar setups, daily TradingView indicator reads, and every auto-pilot buy check across symbols.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setQuery(symbols);
            }}
            className={`admin-signals-filter-bar flex flex-wrap items-center gap-2 rounded-2xl border p-2 ${
              dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-300/90 bg-white shadow-sm"
            }`}
          >
            <select value={traderType} onChange={(e) => setTraderType(e.target.value)} aria-label="Trader type" className={selectCls}>
              {TRADER_TYPES.map((t) => (
                <option key={t} value={t}>
                  {typeLabel(t)}
                </option>
              ))}
            </select>

            <div className="relative min-w-[210px] flex-1 sm:w-64 sm:flex-none">
              <Search
                size={13}
                className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 ${dark ? "text-slate-400" : "text-slate-500"}`}
                aria-hidden
              />
              <input
                value={symbols}
                onChange={(e) => setSymbols(e.target.value.toUpperCase())}
                aria-label="Symbols"
                placeholder="NIFTY,BANKNIFTY,SENSEX"
                className={`h-9 w-full rounded-xl border !pl-8 !pr-3 text-xs font-bold outline-none transition-colors ${
                  dark
                    ? "border-[#272c38] bg-[#12151c] text-slate-100 placeholder:text-slate-500 focus:border-blue-500/60"
                    : "border-slate-300 bg-[#f4f7fc] text-slate-900 placeholder:text-slate-500 focus:border-blue-500 focus:bg-white"
                }`}
              />
            </div>

            <button
              type="submit"
              className="inline-flex h-9 cursor-pointer items-center justify-center rounded-xl border-0 bg-[#2962ff] px-4 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-blue-700"
            >
              Show
            </button>
            <button
              type="button"
              onClick={() => void refetch()}
              disabled={isFetching}
              className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition-colors disabled:opacity-60 ${
                dark
                  ? "border-[#363d4d] bg-[#12151c] text-slate-200 hover:border-blue-500/50 hover:text-white"
                  : "border-slate-300 bg-slate-50 text-slate-700 hover:border-blue-400 hover:bg-white"
              }`}
            >
              <RefreshCw size={12} className={isFetching ? "animate-spin" : ""} aria-hidden />
              Refresh
            </button>
          </form>
        </header>

        {error && (
          <div
            role="alert"
            className={`rounded-2xl border p-4 text-xs font-semibold ${
              dark ? "border-rose-500/35 bg-rose-500/10 text-rose-300" : "border-rose-300 bg-rose-50 text-rose-800"
            }`}
          >
            Could not load signals.
          </div>
        )}

        {data ? (
          <>
            <BacktestBanner data={data} dark={dark} />
            <ProvenTable data={data} dark={dark} />
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
              {data.symbols.map((s) => (
                <SymbolCard key={s.symbol} s={s} dark={dark} />
              ))}
            </div>
          </>
        ) : (
          !error && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className={`h-80 animate-pulse rounded-[20px] border ${dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-200 bg-white"}`}
                />
              ))}
            </div>
          )
        )}
      </div>
    </div>
  );
}
