import {
  Activity, AlertTriangle, ArrowRight, ArrowUpRight, BarChart2, Bell, Briefcase,
  CalendarCheck, CandlestickChart as CandleIcon, CheckCircle2, Clock,
  Gauge, LineChart, Link2, MoveHorizontal, Radar, ShieldAlert, Sparkles,
  TrendingDown, TrendingUp, Wifi, WifiOff, type LucideIcon,
} from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  BaselineSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  type UTCTimestamp,
} from "lightweight-charts";
import { useAppSelector } from "../app/hooks";
import { useRadarSummary } from "../features/radar/useRadarSummary";
import { useGetDashboardMarketDataQuery } from "../api/marketApi";
import { useGetCandlesQuery } from "../api/candleApi";
import { useMergedTick } from "../features/market/useMergedTick";
import { useTickHistory } from "../features/market/useTickHistory";
import { TRADABLE_INDICES, MARKET_INDICATORS } from "../constants/watchlist";
import { IndexCard } from "../components/IndexCard";
import { Sparkline } from "../components/Sparkline";
import { AutoTradingToggle } from "../components/AutoTradingToggle";
import { PositionsOverview } from "../components/PositionsOverview";
import { riskLabel, riskTierForStrategy } from "../utils/risk";
import { radarTopPick } from "./RadarPage";
import { isWeakSetup, signalPill } from "../utils/setupQuality";
import { VERDICT_LABEL, rewardRatio, theoreticalMax, verdictOf } from "../features/radar/radarView";
import type { MarketSnapshotDto, RankedOpportunityDto, ScoreBreakdownDto } from "../api/types";
import { ageLabel, isStaleIso } from "../utils/freshness";
import { SubscriptionStatusCard } from "../components/SubscriptionStatusCard";
import { SetupChecklistBanner } from "../components/SetupChecklistBanner";
import { useGetConnectionStatusQuery } from "../api/connectionApi";
import { LOCKED_LOOKUP_ARGS, useGetLockedTradesQuery } from "../api/tradesApi";
import { isHolding } from "../features/lockedTrades/holdings";
import { lockTitle, needsAttention, recommendationMeta, signedMoney } from "../features/lockedTrades/format";
import type { ApiErrorShape } from "../api/baseApi";
import { withLiveBar } from "../utils/candles";
import { computeChange } from "../utils/priceChange";
import { TIMEFRAMES } from "../utils/timeframes";
import { useAppTheme } from "../features/theme/ThemeProvider";
import { ema, rsi, sma } from "../utils/strategies";
import { stdev } from "../utils/indicators";

/* ── helpers ─────────────────────────────────────────────────────────── */
const TERMINAL_TIMEFRAMES = TIMEFRAMES.filter((tf) =>
  ["5minute", "15minute", "30minute", "1hour", "day"].includes(tf.interval)
);

const label = (v: string) =>
  v.split("_").map((w) => w[0] + w.slice(1).toLowerCase()).join(" ");

const money = (v: number | null) =>
  v === null
    ? "Unlimited"
    : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(v);

function greeting(now = new Date()) {
  const h = Number(now.toLocaleString("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function toChartTime(timestamp: string): UTCTimestamp {
  const date = new Date(timestamp);
  return (Math.floor(date.getTime() / 1000) - date.getTimezoneOffset() * 60) as UTCTimestamp;
}

function sentimentScore(s: string | undefined): number {
  if (!s) return 0;
  if (s.includes("STRONG_BULLISH")) return 2;
  if (s.includes("BULLISH")) return 1;
  if (s.includes("STRONG_BEARISH")) return -2;
  if (s.includes("BEARISH")) return -1;
  return 0;
}

function formatNum(v: number | null | undefined, digits = 2): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return v.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/* ── types ───────────────────────────────────────────────────────────── */
type Tone = "profit" | "loss" | "warn" | "muted" | "primary";
type Mood = { text: string; icon: LucideIcon; tone: Tone };
type ChartStyle = "candles" | "baseline";

/* ── theme style maps ────────────────────────────────────────────────── */
const ICON_TILE_LIGHT: Record<Tone, string> = {
  profit:  "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80",
  loss:    "bg-rose-50 text-rose-600 ring-1 ring-rose-200/80",
  warn:    "bg-amber-50 text-amber-600 ring-1 ring-amber-200/80",
  muted:   "bg-slate-100 text-slate-600 ring-1 ring-slate-200/80",
  primary: "bg-blue-50 text-blue-600 ring-1 ring-blue-200/80",
};
const ICON_TILE_DARK: Record<Tone, string> = {
  profit:  "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30",
  loss:    "bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30",
  warn:    "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30",
  muted:   "bg-slate-800 text-slate-300 ring-1 ring-slate-700",
  primary: "bg-blue-500/15 text-blue-400 ring-1 ring-blue-500/30",
};
const DOT_BG: Record<Tone, string> = {
  profit:  "bg-emerald-500",
  loss:    "bg-rose-500",
  warn:    "bg-amber-500",
  muted:   "bg-slate-400",
  primary: "bg-blue-500",
};
const CONDITION_WASH: Record<Tone, string> = {
  profit:  "bg-transparent",
  loss:    "bg-transparent",
  warn:    "bg-transparent",
  primary: "bg-transparent",
  muted:   "bg-transparent",
};
const CONDITION_ACCENT: Record<Tone, string> = {
  profit:  "border-l-[3px] border-l-emerald-500",
  loss:    "border-l-[3px] border-l-rose-500",
  warn:    "border-l-[3px] border-l-amber-500",
  primary: "border-l-[3px] border-l-blue-500",
  muted:   "border-l-[3px] border-l-slate-400",
};
const STATUS_PILL_LIGHT: Record<string, string> = {
  READY:    "bg-emerald-50 text-emerald-800 border-emerald-300",
  WATCH:    "bg-amber-50 text-amber-800 border-amber-300",
  EMERGING: "bg-blue-50 text-blue-800 border-blue-300",
};
const STATUS_PILL_DARK: Record<string, string> = {
  READY:    "bg-emerald-400/15 text-emerald-200 border-emerald-400/35",
  WATCH:    "bg-amber-400/15 text-amber-200 border-amber-400/35",
  EMERGING: "bg-blue-400/15 text-blue-200 border-blue-400/35",
};
const SETUP_TOP_BAR: Record<string, string> = {
  READY:    "bg-gradient-to-r from-emerald-500 via-teal-400 to-blue-500",
  WATCH:    "bg-gradient-to-r from-amber-500 via-orange-400 to-blue-500",
  EMERGING: "bg-gradient-to-r from-blue-500 via-violet-500 to-blue-500",
};

/* ── sentiment ───────────────────────────────────────────────────────── */
function formatSentiment(s: string | undefined): Mood {
  if (!s) return { text: "Analyzing", icon: Activity, tone: "muted" };
  const text = label(s).replace(/^Strong /, "Strongly ");
  if (s.includes("BULLISH")) return { text, icon: TrendingUp, tone: "profit" };
  if (s.includes("BEARISH")) return { text, icon: TrendingDown, tone: "loss" };
  return { text, icon: MoveHorizontal, tone: "warn" };
}

/* ── why reasons ─────────────────────────────────────────────────────── */
function whyReasons(item: RankedOpportunityDto): string[] {
  const r: string[] = [item.prediction?.summary ?? item.reason];
  const e = item.marketEvidence;
  if (item.scoreBreakdown.regimeClarity > 0)
    r.push(`${label(e.regimeSentiment)} structure with a clear ${label(e.regimeCondition).toLowerCase()} regime.`);
  if (e.putCallRatio !== null)
    r.push(`Put/call ratio at ${e.putCallRatio.toFixed(2)} — ${e.putCallRatio < 1 ? "call-side positioning" : "put-side support"} in open interest.`);
  if (e.averageIv !== null)
    r.push(`Average IV of ${(e.averageIv * 100).toFixed(1)}% keeps premium pricing ${item.scoreBreakdown.ivPositioning >= 0 ? "favorable" : "elevated"} for this structure.`);
  if (item.scoreBreakdown.liquidity > 0)
    r.push("Live bid/ask spreads and volume confirm healthy liquidity on these legs.");
  return r;
}

/* ── sub-components ──────────────────────────────────────────────────── */

function SectionHeader({
  children,
  aside,
  dark,
}: {
  children: ReactNode;
  aside?: ReactNode;
  dark: boolean;
}) {
  return (
    <div className="section-header mb-2.5 flex flex-wrap items-center justify-between gap-2.5">
      <div className="section-header-content flex min-w-0 flex-1 items-center gap-2">
        <span className="h-3.5 w-1 shrink-0 rounded-full bg-[#2962ff]" aria-hidden />
        <h2
          className={`section-header-title m-0 min-w-0 text-[0.68rem] font-extrabold uppercase tracking-[0.16em] ${
            dark ? "text-slate-300" : "text-slate-600"
          }`}
        >
          {children}
        </h2>
        <span
          className={`hidden h-px flex-1 sm:block ${
            dark ? "bg-gradient-to-r from-slate-800/90 to-transparent" : "bg-gradient-to-r from-slate-200 to-transparent"
          }`}
          aria-hidden
        />
      </div>
      {aside && <div className="section-header-aside shrink-0">{aside}</div>}
    </div>
  );
}

function NavPill({ to, children, dark }: { to: string; children: ReactNode; dark: boolean }) {
  return (
    <Link
      to={to}
      className={`group inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[0.65rem] font-bold uppercase tracking-wider no-underline shadow-sm transition-all ${
        dark
          ? "border-[#363d4d]/80 bg-[#1b202b] text-slate-200 hover:border-blue-400/60 hover:bg-slate-800 hover:text-blue-400"
          : "border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
      }`}
    >
      {children}
    </Link>
  );
}

function ConditionCard({
  title,
  icon: Icon,
  tone,
  value,
  dark,
  children,
}: {
  title: string;
  icon: LucideIcon;
  tone: Tone;
  value: ReactNode;
  dark: boolean;
  children?: ReactNode;
}) {
  const iconTile = dark ? ICON_TILE_DARK[tone] : ICON_TILE_LIGHT[tone];
  return (
    <div
      className={`relative flex flex-col justify-start gap-3 overflow-hidden rounded-[18px] border ${CONDITION_ACCENT[tone]} p-4 transition-all duration-200 hover:-translate-y-0.5 ${
        dark
          ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_14px_30px_-16px_rgba(0,0,0,0.85)] hover:border-[#363d4d]"
          : "border-slate-300/80 bg-white shadow-[0_1px_2px_rgba(9,14,26,0.04),0_12px_28px_-14px_rgba(15,23,42,0.1)] hover:border-blue-300/80"
      }`}
    >
      <div className={`pointer-events-none absolute inset-0 ${CONDITION_WASH[tone]}`} aria-hidden />
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${iconTile}`} aria-hidden>
            <Icon size={15} />
          </span>
          <span className={`text-[0.64rem] font-extrabold uppercase tracking-[0.13em] ${dark ? "text-slate-400" : "text-slate-500"}`}>
            {title}
          </span>
        </div>
        <span className={`inline-flex h-5 w-5 items-center justify-center rounded-full ${dark ? "bg-slate-800/90" : "bg-slate-100/90"}`}>
          <span className={`h-2 w-2 rounded-full ${DOT_BG[tone]}`} aria-hidden />
        </span>
      </div>
      <div className="relative z-10">
        <div className={`text-[1rem] font-extrabold leading-snug tracking-tight ${dark ? "text-slate-50" : "text-slate-900"}`}>
          {value}
        </div>
        {children && <div className="mt-2.5">{children}</div>}
      </div>
    </div>
  );
}

function ConfidenceRing({ score, dark }: { score: number; dark: boolean }) {
  const uid = useId().replace(/:/g, "");
  const clamped = Math.min(100, Math.max(0, Math.round(score)));
  const r = 15;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  return (
    <div className="relative flex h-10 w-10 shrink-0 items-center justify-center">
      <svg width="40" height="40" viewBox="0 0 40 40" className="-rotate-90" aria-hidden>
        <circle cx="20" cy="20" r={r} fill="none" stroke={dark ? "rgba(148,163,184,0.18)" : "rgba(148,163,184,0.25)"} strokeWidth="3.5" />
        <circle
          cx="20"
          cy="20"
          r={r}
          fill="none"
          stroke={`url(#${uid})`}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
        <defs>
          <linearGradient id={uid} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="100%" stopColor="#2962ff" />
          </linearGradient>
        </defs>
      </svg>
      <span className={`absolute text-[0.62rem] font-extrabold tabular-nums ${dark ? "text-slate-100" : "text-slate-800"}`}>
        {clamped}
      </span>
    </div>
  );
}

function StatTile({
  label: lbl,
  value,
  tone,
  title,
  ringScore,
  dark,
}: {
  label: string;
  value: ReactNode;
  tone?: "profit" | "loss" | "neutral";
  title?: string;
  ringScore?: number;
  dark: boolean;
}) {
  const wrap = dark
    ? tone === "profit"
      ? "bg-emerald-950/35 border-emerald-500/30"
      : tone === "loss"
        ? "bg-rose-950/35 border-rose-500/30"
        : "bg-[#0e1523] border-[#272c38]"
    : tone === "profit"
      ? "bg-gradient-to-b from-emerald-50 to-white border-emerald-300/90"
      : tone === "loss"
        ? "bg-gradient-to-b from-rose-50 to-white border-rose-300/90"
        : "bg-white border-slate-300/90";

  const val = dark
    ? tone === "profit"
      ? "text-emerald-300"
      : tone === "loss"
        ? "text-rose-300"
        : "text-slate-100"
    : tone === "profit"
      ? "text-emerald-700"
      : tone === "loss"
        ? "text-rose-700"
        : "text-slate-900";

  return (
    <div className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 shadow-sm ${wrap}`} title={title}>
      <div className="min-w-0">
        <p className={`m-0 mb-0.5 text-[0.65rem] font-bold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-600"}`}>
          {lbl}
        </p>
        <p className={`m-0 truncate text-[0.98rem] font-extrabold tracking-tight tabular-nums ${val}`}>{value}</p>
      </div>
      {typeof ringScore === "number" && <ConfidenceRing score={ringScore} dark={dark} />}
    </div>
  );
}

function LiveDot({ connected, dark = false }: { connected: boolean; dark?: boolean }) {
  const dotColor = connected ? (dark ? "bg-emerald-400" : "bg-emerald-500") : dark ? "bg-rose-400" : "bg-rose-500";
  return (
    <span className="relative flex h-2 w-2 shrink-0">
      {connected && <i className={`absolute inline-flex h-full w-full animate-ping rounded-full ${dotColor} opacity-75`} />}
      <i className={`relative inline-flex h-2 w-2 rounded-full ${dotColor}`} />
    </span>
  );
}

/* ── Donut Breakdown Ring (Image 1 Options Flow / Image 2 Asset Allocation) ── */
function SetupDonutCard({ best, dark }: { best: RankedOpportunityDto; dark: boolean }) {
  const finitePayoff =
    !theoreticalMax(best) &&
    best.maxLoss !== null &&
    best.maxProfit !== null &&
    best.maxLoss > 0 &&
    best.maxProfit > 0;

  const bd = best.scoreBreakdown;
  const rawFactors = [bd.regimeClarity, bd.liquidity, bd.ivPositioning, bd.vixAdjustment, bd.expirySweetSpot, bd.riskRewardScore, bd.eventRiskPenalty, bd.riskLevelAdjustment];
  const posEdge = Math.max(1, rawFactors.filter((v) => v > 0).reduce((a, b) => a + b, 0));
  const negDrag = Math.abs(rawFactors.filter((v) => v < 0).reduce((a, b) => a + b, 0));

  const primaryVal = finitePayoff ? best.maxProfit! : posEdge;
  const secondaryVal = finitePayoff ? best.maxLoss! : negDrag;
  const total = Math.max(1, primaryVal + secondaryVal);
  const primaryPct = Math.round((primaryVal / total) * 100);
  const secondaryPct = 100 - primaryPct;

  const r = 34;
  const c = 2 * Math.PI * r;
  const primaryArc = (primaryPct / 100) * c;
  const secondaryArc = c - primaryArc;

  return (
    <div
      className={`rounded-xl border p-3.5 ${
        dark ? "border-[#272c38] bg-[#141820]" : "border-slate-200/90 bg-white"
      }`}
    >
      <div className="mb-2.5 flex items-center justify-between">
        <span className={`text-[0.62rem] font-extrabold uppercase tracking-[0.13em] ${dark ? "text-slate-400" : "text-slate-500"}`}>
          {finitePayoff ? "Payoff Breakdown" : "Factor Balance"}
        </span>
        <span className={`text-[0.6rem] font-bold tabular-nums ${dark ? "text-blue-400" : "text-blue-600"}`}>
          {finitePayoff ? (rewardRatio(best) ?? "Defined") : `Fit ${Math.round(best.confidenceScore)}`}
        </span>
      </div>

      <div className="flex items-center gap-3.5">
        <div className="relative flex h-[86px] w-[86px] shrink-0 items-center justify-center">
          <svg viewBox="0 0 88 88" className="h-full w-full -rotate-90" aria-hidden>
            <circle
              cx="44"
              cy="44"
              r={r}
              fill="none"
              stroke={dark ? "rgba(30,41,59,0.8)" : "rgba(226,232,240,0.8)"}
              strokeWidth="10"
            />
            {secondaryArc > 0 && (
              <circle
                cx="44"
                cy="44"
                r={r}
                fill="none"
                stroke="#ef4444"
                strokeWidth="10"
                strokeDasharray={`${secondaryArc} ${c}`}
                strokeDashoffset={-primaryArc}
              />
            )}
            <circle
              cx="44"
              cy="44"
              r={r}
              fill="none"
              stroke="#10b981"
              strokeWidth="10"
              strokeDasharray={`${primaryArc} ${c}`}
              strokeLinecap="round"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className={`text-[0.55rem] font-bold uppercase ${dark ? "text-slate-400" : "text-slate-500"}`}>
              {finitePayoff ? "Reward" : "Edge"}
            </span>
            <strong className={`text-sm font-extrabold tabular-nums ${dark ? "text-white" : "text-slate-900"}`}>
              {primaryPct}%
            </strong>
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-1.5 text-[0.68rem]">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-500">
              <i className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden />
              {finitePayoff ? "Reward" : "+Edge"}
            </span>
            <strong className={`font-mono font-bold tabular-nums ${dark ? "text-slate-100" : "text-slate-800"}`}>
              {primaryPct}%
            </strong>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-rose-500">
              <i className="h-2 w-2 rounded-full bg-rose-500" aria-hidden />
              {finitePayoff ? "Risk" : "-Drag"}
            </span>
            <strong className={`font-mono font-bold tabular-nums ${dark ? "text-slate-100" : "text-slate-800"}`}>
              {secondaryPct}%
            </strong>
          </div>
          {best.probabilityOfProfit !== null && best.probabilityOfProfit !== undefined && (
            <div className={`mt-0.5 flex items-center justify-between border-t pt-1 text-[0.62rem] ${dark ? "border-[#272c38] text-slate-400" : "border-slate-200 text-slate-500"}`}>
              <span>PoP</span>
              <strong className={`tabular-nums ${dark ? "text-blue-400" : "text-blue-700"}`}>
                {Math.round(best.probabilityOfProfit)}%
              </strong>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Score Breakdown Red/Green Signal Bars (pure SVG, zero style=) ───── */
function SignalBreakdownBars({
  breakdown,
  dark,
}: {
  breakdown: ScoreBreakdownDto;
  dark: boolean;
}) {
  const factors = [
    { key: "Regime", val: breakdown.regimeClarity },
    { key: "Liquid", val: breakdown.liquidity },
    { key: "IV", val: breakdown.ivPositioning },
    { key: "VIX", val: breakdown.vixAdjustment },
    { key: "Expiry", val: breakdown.expirySweetSpot },
    { key: "R:R", val: breakdown.riskRewardScore },
    { key: "Event", val: breakdown.eventRiskPenalty },
  ];
  const maxAbs = Math.max(10, ...factors.map((f) => Math.abs(f.val)));

  return (
    <div
      className={`rounded-xl border px-3.5 py-2.5 ${
        dark ? "border-[#272c38] bg-[#141820]" : "border-slate-300/90 bg-white shadow-sm"
      }`}
    >
      <div className="mb-2 flex items-center justify-between text-[0.62rem] font-bold uppercase tracking-wider">
        <span className={dark ? "text-slate-400" : "text-slate-500"}>Signal Factor Bars</span>
        <span className="flex items-center gap-2 tabular-nums">
          <span className="inline-flex items-center gap-1 text-emerald-500">
            <i className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" /> +Edge
          </span>
          <span className="inline-flex items-center gap-1 text-rose-500">
            <i className="inline-block h-1.5 w-1.5 rounded-full bg-rose-500" /> -Drag
          </span>
        </span>
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {factors.map((f) => {
          const pct = Math.min(100, Math.max(12, Math.round((Math.abs(f.val) / maxAbs) * 100)));
          const positive = f.val >= 0;
          const neutral = f.val === 0;
          const barHeight = Math.round((pct / 100) * 28);
          return (
            <div key={f.key} className="flex flex-col items-center gap-1" title={`${f.key}: ${f.val >= 0 ? "+" : ""}${f.val.toFixed(1)}`}>
              <span
                className={`text-[0.58rem] font-extrabold tabular-nums ${
                  neutral
                    ? dark
                      ? "text-slate-500"
                      : "text-slate-400"
                    : positive
                      ? dark
                        ? "text-emerald-400"
                        : "text-emerald-600"
                      : dark
                        ? "text-rose-400"
                        : "text-rose-600"
                }`}
              >
                {f.val > 0 ? `+${Math.round(f.val)}` : Math.round(f.val)}
              </span>
              <svg viewBox="0 0 24 32" className="h-8 w-6 overflow-visible" aria-hidden>
                <rect
                  x="6"
                  y="2"
                  width="12"
                  height="28"
                  rx="3"
                  fill={dark ? "rgba(30,41,59,0.7)" : "rgba(226,232,240,0.65)"}
                />
                <rect
                  x="6"
                  y={30 - barHeight}
                  width="12"
                  height={barHeight}
                  rx="3"
                  fill={neutral ? "#64748b" : positive ? "#10b981" : "#ef4444"}
                />
              </svg>
              <span className={`text-[0.55rem] font-bold uppercase ${dark ? "text-slate-400" : "text-slate-500"}`}>
                {f.key}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ── Semicircular Technicals / Sentiment Gauge (pure SVG, zero style=) ── */
function SentimentSpeedometer({
  sentiment,
  directionText,
  bullCount,
  neutralCount,
  bearCount,
  dark,
}: {
  sentiment: string | undefined;
  directionText: string;
  bullCount: number;
  neutralCount: number;
  bearCount: number;
  dark: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const score = sentimentScore(sentiment); // -2 .. +2
  const angleDeg = score === -2 ? -68 : score === -1 ? -34 : score === 1 ? 34 : score === 2 ? 68 : 0;
  const labelTone =
    score > 0
      ? dark
        ? "text-emerald-400"
        : "text-emerald-600"
      : score < 0
        ? dark
          ? "text-rose-400"
          : "text-rose-600"
        : dark
          ? "text-amber-300"
          : "text-amber-600";

  return (
    <div
      className={`rounded-xl border px-3 py-2.5 ${
        dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-300/85 bg-[#f4f7fc]"
      }`}
    >
      <svg viewBox="0 0 220 120" className="mx-auto block w-full max-w-[230px] overflow-visible" aria-hidden>
        <defs>
          <linearGradient id={`${uid}-arc`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#ef4444" />
            <stop offset="30%" stopColor="#f97316" />
            <stop offset="50%" stopColor="#eab308" />
            <stop offset="72%" stopColor="#22c55e" />
            <stop offset="100%" stopColor="#10b981" />
          </linearGradient>
        </defs>

        <path
          d="M 28 98 A 82 82 0 0 1 192 98"
          fill="none"
          stroke={dark ? "rgba(30,41,59,0.9)" : "rgba(226,232,240,0.9)"}
          strokeWidth="12"
          strokeLinecap="round"
        />

        <path
          d="M 28 98 A 82 82 0 0 1 192 98"
          fill="none"
          stroke={`url(#${uid}-arc)`}
          strokeWidth="10"
          strokeLinecap="round"
        />

        <text x="14" y="114" fontSize="7.5" fontWeight="700" fill={dark ? "#fca5a5" : "#dc2626"}>
          Strong Sell
        </text>
        <text x="20" y="54" fontSize="7.5" fontWeight="700" fill={dark ? "#94a3b8" : "#64748b"}>
          Sell
        </text>
        <text x="110" y="10" textAnchor="middle" fontSize="7.5" fontWeight="700" fill={dark ? "#cbd5e1" : "#475569"}>
          Neutral
        </text>
        <text x="188" y="54" textAnchor="end" fontSize="7.5" fontWeight="700" fill={dark ? "#94a3b8" : "#64748b"}>
          Buy
        </text>
        <text x="206" y="114" textAnchor="end" fontSize="7.5" fontWeight="700" fill={dark ? "#6ee7b7" : "#059669"}>
          Strong Buy
        </text>

        <g transform={`rotate(${angleDeg} 110 98)`}>
          <line
            x1="110"
            y1="98"
            x2="110"
            y2="29"
            stroke={dark ? "#f8fafc" : "#0f172a"}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle cx="110" cy="29" r="3" fill={score > 0 ? "#10b981" : score < 0 ? "#ef4444" : "#eab308"} />
        </g>
        <circle cx="110" cy="98" r="6" fill={dark ? "#12151c" : "#ffffff"} stroke={dark ? "#e2e8f0" : "#0f172a"} strokeWidth="2.5" />
      </svg>

      <div className="mt-1 flex items-center justify-between border-t border-slate-500/15 pt-2 text-[0.66rem]">
        <span className={`font-extrabold uppercase tracking-wider ${labelTone}`}>{directionText}</span>
        <div className="flex items-center gap-2.5 font-bold tabular-nums">
          <span className="text-rose-500">Bear {bearCount}</span>
          <span className={dark ? "text-amber-300" : "text-amber-600"}>Neutral {neutralCount}</span>
          <span className="text-emerald-500">Bull {bullCount}</span>
        </div>
      </div>
    </div>
  );
}

/* ── Pro Multi-Pane Chart Terminal (Candles + BOLL + EMA + S/R + MACD) ── */
function LiveMarketTerminal({
  symbol,
  snapshot,
  dark,
}: {
  symbol: string;
  snapshot: MarketSnapshotDto | undefined;
  dark: boolean;
}) {
  const [interval, setInterval] = useState<string>("day");
  const [chartStyle, setChartStyle] = useState<ChartStyle>("candles");
  const tf = useMemo(
    () => TERMINAL_TIMEFRAMES.find((t) => t.interval === interval) ?? TERMINAL_TIMEFRAMES[TERMINAL_TIMEFRAMES.length - 1],
    [interval]
  );

  const { merged, isLive } = useMergedTick(snapshot);
  const history = useTickHistory(merged?.instrumentKey, merged?.ltp);
  const change = merged ? computeChange(merged.ltp, merged.prevClose) : null;
  const isUp = change ? change.change >= 0 : true;

  const { currentData: candles, isFetching: candlesLoading } = useGetCandlesQuery(
    { instrumentKey: merged?.instrumentKey ?? "", interval: tf.interval, days: tf.days },
    { skip: !merged?.instrumentKey, pollingInterval: 20000, skipPollingIfUnfocused: true }
  );

  const liveCandles = useMemo(
    () => withLiveBar(candles ?? [], merged?.ltp, tf.intervalMs).candles,
    [candles, merged?.ltp, tf.intervalMs]
  );

  // Deduplicate + sort ascending and compute live indicator telemetry for ribbon + chart
  const { sorted, indicators } = useMemo(() => {
    const dedup = new Map<number, (typeof liveCandles)[number]>();
    for (const c of liveCandles) {
      dedup.set(toChartTime(c.timestamp), c);
    }
    const bars = Array.from(dedup.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([t, c]) => ({ time: t as UTCTimestamp, ...c }));

    if (bars.length < 2) {
      return {
        sorted: bars,
        indicators: null,
      };
    }

    const closes = bars.map((b) => b.close);
    const ema9 = ema(closes, 9);
    const ema21 = ema(closes, 21);
    const bbMid = sma(closes, 20);
    const bbDev = stdev(closes, 20);
    const bbUpper = bbMid.map((m, i) => (m !== null && bbDev[i] !== null ? m + 2 * bbDev[i]! : null));
    const bbLower = bbMid.map((m, i) => (m !== null && bbDev[i] !== null ? m - 2 * bbDev[i]! : null));
    const rsi14 = rsi(closes, 14);
    const ema12 = ema(closes, 12);
    const ema26 = ema(closes, 26);
    const macdLine = ema12.map((f, i) => (f !== null && ema26[i] !== null ? f - ema26[i]! : null));
    const macdSig = ema(macdLine, 9);
    const macdHist = macdLine.map((m, i) => (m !== null && macdSig[i] !== null ? m - macdSig[i]! : null));

    const lookback = bars.slice(-40);
    const resistance = merged?.dayHigh ?? Math.max(...lookback.map((b) => b.high));
    const support = merged?.dayLow ?? Math.min(...lookback.map((b) => b.low));

    const lastIdx = bars.length - 1;
    return {
      sorted: bars,
      indicators: {
        ema9,
        ema21,
        bbMid,
        bbUpper,
        bbLower,
        rsi14,
        macdLine,
        macdSig,
        macdHist,
        resistance,
        support,
        lastEma9: ema9[lastIdx],
        lastEma21: ema21[lastIdx],
        lastBbUpper: bbUpper[lastIdx],
        lastBbMid: bbMid[lastIdx],
        lastBbLower: bbLower[lastIdx],
        lastRsi: rsi14[lastIdx],
        lastMacd: macdLine[lastIdx],
      },
    };
  }, [liveCandles, merged?.dayHigh, merged?.dayLow]);

  const chartHostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = chartHostRef.current;
    if (!el || sorted.length < 2 || !indicators) return;

    const showMacdPane = sorted.length >= 28 && indicators.macdHist.some((v) => v !== null);
    const chartHeight = el.clientHeight || 400;

    const chart = createChart(el, {
      width: el.clientWidth,
      height: chartHeight,
      layout: {
        background: { type: ColorType.Solid, color: dark ? "#12151c" : "#ffffff" },
        textColor: dark ? "#94a3b8" : "#475569",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: dark ? "rgba(30, 41, 59, 0.48)" : "rgba(226, 232, 240, 0.7)" },
        horzLines: { color: dark ? "rgba(30, 41, 59, 0.48)" : "rgba(226, 232, 240, 0.7)" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: dark ? "rgba(148, 163, 184, 0.4)" : "rgba(100, 116, 139, 0.35)", style: LineStyle.Dashed },
        horzLine: { color: dark ? "rgba(148, 163, 184, 0.4)" : "rgba(100, 116, 139, 0.35)", style: LineStyle.Dashed },
      },
      rightPriceScale: {
        borderColor: dark ? "#1e293b" : "#e2e8f0",
      },
      timeScale: {
        borderColor: dark ? "#1e293b" : "#e2e8f0",
        timeVisible: true,
        secondsVisible: false,
      },
      handleScale: { axisPressedMouseMove: true, mouseWheel: false, pinch: true },
    });

    const basePrice = merged?.prevClose ?? sorted[0].open;

    if (chartStyle === "candles") {
      const candleSeries = chart.addSeries(CandlestickSeries, {
        upColor: "#10b981",
        downColor: "#ef4444",
        borderUpColor: "#10b981",
        borderDownColor: "#ef4444",
        wickUpColor: "#10b981",
        wickDownColor: "#ef4444",
      });
      candleSeries.setData(
        sorted.map((b) => ({ time: b.time, open: b.open, high: b.high, low: b.low, close: b.close }))
      );

      // Resistance & Support dashed horizontal lines
      const lastClose = sorted[sorted.length - 1].close;
      if (Number.isFinite(indicators.resistance)) {
        candleSeries.createPriceLine({
          price: indicators.resistance,
          color: "rgba(239, 68, 68, 0.78)",
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: Math.abs(indicators.resistance - lastClose) / lastClose > 0.0025,
          title: "RES",
        });
      }
      if (Number.isFinite(indicators.support)) {
        candleSeries.createPriceLine({
          price: indicators.support,
          color: "rgba(16, 185, 129, 0.78)",
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: Math.abs(indicators.support - lastClose) / lastClose > 0.0025,
          title: "SUP",
        });
      }

      const toLinePoints = (vals: Array<number | null>) =>
        sorted.flatMap((b, i) => (vals[i] !== null ? [{ time: b.time, value: vals[i]! }] : []));

      const ema9Pts = toLinePoints(indicators.ema9);
      if (ema9Pts.length >= 2) {
        const s = chart.addSeries(LineSeries, { color: "#f59e0b", lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
        s.setData(ema9Pts);
      }
      const ema21Pts = toLinePoints(indicators.ema21);
      if (ema21Pts.length >= 2) {
        const s = chart.addSeries(LineSeries, { color: "#2962ff", lineWidth: 2, priceLineVisible: false, lastValueVisible: false });
        s.setData(ema21Pts);
      }
      const bbUpPts = toLinePoints(indicators.bbUpper);
      const bbLowPts = toLinePoints(indicators.bbLower);
      if (bbUpPts.length >= 2 && bbLowPts.length >= 2) {
        const up = chart.addSeries(LineSeries, {
          color: dark ? "rgba(96, 165, 250, 0.45)" : "rgba(59, 130, 246, 0.4)",
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        up.setData(bbUpPts);
        const low = chart.addSeries(LineSeries, {
          color: dark ? "rgba(96, 165, 250, 0.45)" : "rgba(59, 130, 246, 0.4)",
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        low.setData(bbLowPts);
      }
    } else {
      const baselineSeries = chart.addSeries(BaselineSeries, {
        baseValue: { type: "price", price: basePrice },
        topLineColor: "#10b981",
        topFillColor1: dark ? "rgba(16, 185, 129, 0.36)" : "rgba(16, 185, 129, 0.28)",
        topFillColor2: dark ? "rgba(16, 185, 129, 0.02)" : "rgba(16, 185, 129, 0.02)",
        bottomLineColor: "#ef4444",
        bottomFillColor1: dark ? "rgba(239, 68, 68, 0.02)" : "rgba(239, 68, 68, 0.02)",
        bottomFillColor2: dark ? "rgba(239, 68, 68, 0.38)" : "rgba(239, 68, 68, 0.28)",
        lineWidth: 2,
      });
      baselineSeries.setData(sorted.map((b) => ({ time: b.time, value: b.close })));
    }

    // Bottom Volume / bar-range histogram inside Pane 0
    const hasVol = sorted.some((b) => (b.volume ?? 0) > 0);
    const histSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "",
      lastValueVisible: false,
      priceLineVisible: false,
    });
    histSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });
    histSeries.setData(
      sorted.map((b) => ({
        time: b.time,
        value: hasVol ? (b.volume ?? 0) : Math.max(0.05, b.high - b.low),
        color: b.close >= b.open ? "rgba(16, 185, 129, 0.38)" : "rgba(239, 68, 68, 0.38)",
      }))
    );

    // Pane 1: MACD (12, 26, 9) lower oscillator sub-pane (Image 1 style)
    if (showMacdPane) {
      const macdHistPts = sorted.flatMap((b, i) => {
        const h = indicators.macdHist[i];
        if (h === null) return [];
        return [{
          time: b.time,
          value: h,
          color: h >= 0 ? "rgba(16, 185, 129, 0.65)" : "rgba(239, 68, 68, 0.65)",
        }];
      });
      const macdPts = sorted.flatMap((b, i) =>
        indicators.macdLine[i] !== null ? [{ time: b.time, value: indicators.macdLine[i]! }] : []
      );
      const sigPts = sorted.flatMap((b, i) =>
        indicators.macdSig[i] !== null ? [{ time: b.time, value: indicators.macdSig[i]! }] : []
      );

      if (macdHistPts.length >= 2) {
        const mh = chart.addSeries(HistogramSeries, { lastValueVisible: false, priceLineVisible: false }, 1);
        mh.setData(macdHistPts);
      }
      if (macdPts.length >= 2) {
        const ml = chart.addSeries(LineSeries, { color: "#38bdf8", lineWidth: 1, lastValueVisible: false, priceLineVisible: false }, 1);
        ml.setData(macdPts);
      }
      if (sigPts.length >= 2) {
        const sl = chart.addSeries(LineSeries, { color: "#f59e0b", lineWidth: 1, lastValueVisible: false, priceLineVisible: false }, 1);
        sl.setData(sigPts);
      }

      const panes = chart.panes();
      if (panes.length >= 2) {
        panes[0].setStretchFactor(0.73);
        panes[1].setStretchFactor(0.27);
      }
    }

    chart.timeScale().fitContent();

    const ro = new ResizeObserver(() => {
      if (chartHostRef.current) {
        chart.applyOptions({
          width: chartHostRef.current.clientWidth,
          height: chartHostRef.current.clientHeight || 400,
        });
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [sorted, indicators, chartStyle, dark, merged?.prevClose]);

  const istDateLabel = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

  return (
    <div
      className={`flex flex-1 min-w-0 flex-col overflow-hidden rounded-[20px] border ${
        dark
          ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_20px_48px_-20px_rgba(0,0,0,0.85)]"
          : "border-slate-300/80 bg-white shadow-[0_1px_2px_rgba(9,14,26,0.04),0_16px_36px_-18px_rgba(15,23,42,0.12)]"
      }`}
    >
      {/* Terminal Top Header */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2.5 border-b px-4 py-2.5 ${
          dark ? "border-[#272c38] bg-[#1b202b]" : "border-slate-200/85 bg-slate-50/75"
        }`}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-extrabold tracking-wide ${
              isUp
                ? dark
                  ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/35"
                  : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                : dark
                  ? "bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/35"
                  : "bg-rose-50 text-rose-700 ring-1 ring-rose-200"
            }`}
          >
            {symbol} · NSE
          </span>
          {isLive && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.58rem] font-extrabold uppercase tracking-wider ${
                dark
                  ? "bg-emerald-500/15 text-emerald-400"
                  : "border border-emerald-300 bg-emerald-50 text-emerald-800"
              }`}
            >
              <LiveDot connected dark={dark} /> Live
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Timeframe Selector */}
          <div
            className={`inline-flex items-center rounded-lg border p-0.5 ${
              dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-white"
            }`}
          >
            {TERMINAL_TIMEFRAMES.map((item) => {
              const active = item.interval === interval;
              return (
                <button
                  key={item.interval}
                  type="button"
                  onClick={() => setInterval(item.interval)}
                  className={`cursor-pointer rounded-md border-0 px-2 py-1 text-[0.65rem] font-bold transition-colors ${
                    active
                      ? dark
                        ? "bg-slate-800 text-blue-400"
                        : "bg-blue-600 text-white"
                      : dark
                        ? "bg-transparent text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                        : "bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Chart Style Switcher */}
          <div
            className={`inline-flex items-center rounded-lg border p-0.5 ${
              dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-white"
            }`}
          >
            <button
              type="button"
              onClick={() => setChartStyle("candles")}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-md border-0 px-2 py-1 text-[0.65rem] font-bold transition-colors ${
                chartStyle === "candles"
                  ? dark
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-emerald-600 text-white"
                  : dark
                    ? "bg-transparent text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                    : "bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <CandleIcon size={12} aria-hidden />
              Candles
            </button>
            <button
              type="button"
              onClick={() => setChartStyle("baseline")}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-md border-0 px-2 py-1 text-[0.65rem] font-bold transition-colors ${
                chartStyle === "baseline"
                  ? dark
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-emerald-600 text-white"
                  : dark
                    ? "bg-transparent text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                    : "bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <LineChart size={12} aria-hidden />
              Baseline
            </button>
          </div>

          <Link
            to={`/instrument/${encodeURIComponent(symbol)}`}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[0.65rem] font-bold no-underline transition-colors ${
              dark
                ? "border-[#363d4d] bg-slate-800/80 text-slate-200 hover:border-blue-400/60 hover:text-blue-400"
                : "border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-700"
            }`}
          >
            Terminal <ArrowUpRight size={12} aria-hidden />
          </Link>
        </div>
      </div>

      {/* Image 1 Style 4-Cell Quote Strip: DATE | PREV CLOSE | LAST PRICE | CHANGE */}
      <div
        className={`grid grid-cols-2 gap-2 border-b px-4 py-2.5 sm:grid-cols-4 ${
          dark ? "border-[#272c38]/90 bg-[#141820]" : "border-slate-300/85 bg-[#f4f7fc]"
        }`}
      >
        <div>
          <span className={`block text-[0.6rem] font-bold uppercase tracking-widest ${dark ? "text-slate-400" : "text-slate-600"}`}>Session Date</span>
          <strong className={`text-xs font-bold tabular-nums ${dark ? "text-slate-200" : "text-slate-900"}`}>
            {istDateLabel}
          </strong>
        </div>
        <div>
          <span className={`block text-[0.6rem] font-bold uppercase tracking-widest ${dark ? "text-slate-400" : "text-slate-600"}`}>Prev Close</span>
          <strong className={`text-xs font-bold tabular-nums ${dark ? "text-slate-200" : "text-slate-900"}`}>
            {merged ? formatNum(merged.prevClose) : "—"}
          </strong>
        </div>
        <div>
          <span className={`block text-[0.6rem] font-bold uppercase tracking-widest ${dark ? "text-slate-400" : "text-slate-600"}`}>Last Price</span>
          <strong className={`text-sm font-extrabold tabular-nums ${isUp ? (dark ? "text-emerald-400" : "text-emerald-700") : dark ? "text-rose-400" : "text-rose-700"}`}>
            {merged ? formatNum(merged.ltp) : "—"}
          </strong>
        </div>
        <div>
          <span className={`block text-[0.6rem] font-bold uppercase tracking-widest ${dark ? "text-slate-400" : "text-slate-600"}`}>Change</span>
          <strong className={`text-xs font-extrabold tabular-nums ${isUp ? (dark ? "text-emerald-400" : "text-emerald-700") : dark ? "text-rose-400" : "text-rose-700"}`}>
            {change
              ? `${change.change >= 0 ? "+" : ""}${change.change.toFixed(2)} (${change.changePct >= 0 ? "+" : ""}${change.changePct.toFixed(2)}%)`
              : "—"}
          </strong>
        </div>
      </div>

      {/* Image 1 Style Technical Indicator Ribbon: BOLL | EMA(9) | EMA(21) | RSI(14) | RES / SUP */}
      {indicators && (
        <div
          className={`flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-4 py-1.5 font-mono text-[0.65rem] tabular-nums ${
            dark ? "border-[#272c38]/80 bg-[#12151c] text-slate-400" : "border-slate-300/75 bg-white text-slate-700"
          }`}
        >
          <span>
            <strong className={dark ? "text-sky-400" : "text-sky-700"}>BOLL(20,2)</strong>{" "}
            {indicators.lastBbUpper !== null ? `${formatNum(indicators.lastBbUpper, 0)} / ${formatNum(indicators.lastBbMid, 0)} / ${formatNum(indicators.lastBbLower, 0)}` : "—"}
          </span>
          <span>
            <strong className={dark ? "text-amber-400" : "text-amber-700"}>EMA(9)</strong> {formatNum(indicators.lastEma9, 1)}
          </span>
          <span>
            <strong className={dark ? "text-blue-400" : "text-blue-700"}>EMA(21)</strong> {formatNum(indicators.lastEma21, 1)}
          </span>
          <span>
            <strong className={dark ? "text-violet-400" : "text-violet-700"}>RSI(14)</strong> {formatNum(indicators.lastRsi, 1)}
          </span>
          <span className="ml-auto flex items-center gap-3">
            <span className={dark ? "text-rose-400" : "font-bold text-rose-700"}>RES {formatNum(indicators.resistance, 1)}</span>
            <span className={dark ? "text-emerald-400" : "font-bold text-emerald-700"}>SUP {formatNum(indicators.support, 1)}</span>
          </span>
        </div>
      )}

      {/* Main Chart Canvas (flex-1 fills full cockpit height) */}
      <div className={`relative min-h-[470px] flex-1 w-full ${dark ? "bg-[#12151c]" : "bg-white"}`}>
        {sorted.length >= 2 ? (
          <>
            <div ref={chartHostRef} className="absolute inset-0" />
            {sorted.length >= 28 && indicators?.macdHist.some((v) => v !== null) && (
              <div
                className={`pointer-events-none absolute bottom-[28%] left-3 z-10 rounded px-1.5 py-0.5 font-mono text-[0.58rem] font-bold tracking-wider ${
                  dark ? "bg-[#12151c]/85 text-slate-400" : "bg-white/85 text-slate-500"
                }`}
              >
                MACD (12, 26, 9)
              </div>
            )}
          </>
        ) : history.length >= 2 ? (
          <div className="flex h-full min-h-[470px] flex-col justify-between p-4">
            <div className="flex items-center justify-between text-2xs">
              <span className={dark ? "text-slate-400" : "text-slate-500"}>
                Intraday Live Tick Feed · Baseline {merged?.prevClose?.toLocaleString("en-IN") ?? "—"}
              </span>
              <span className="font-bold text-emerald-500">Live Tick Curve</span>
            </div>
            <div className="flex-1 py-2">
              <Sparkline data={history} baseline={merged?.prevClose} width={680} height={360} filled dark={dark} />
            </div>
          </div>
        ) : (
          <div className="flex h-full min-h-[470px] flex-col items-center justify-center gap-2 p-6 text-center">
            <BarChart2 size={24} className={dark ? "text-slate-600" : "text-slate-400"} aria-hidden />
            <p className={`m-0 text-xs font-bold ${dark ? "text-slate-300" : "text-slate-700"}`}>
              {candlesLoading ? `Loading ${symbol} ${tf.label} chart…` : `Waiting for ${symbol} market ticks`}
            </p>
            <p className={`m-0 text-2xs ${dark ? "text-slate-500" : "text-slate-400"}`}>
              Switch symbols from the Market Dashboard or open the full charting terminal.
            </p>
          </div>
        )}
      </div>

      {/* Bottom Session OHLC Summary Strip */}
      {merged && (
        <div
          className={`grid grid-cols-2 gap-2 border-t px-4 py-2 text-[0.64rem] tabular-nums sm:grid-cols-4 ${
            dark ? "border-[#272c38] bg-[#171b24] text-slate-400" : "border-slate-200/80 bg-slate-50/70 text-slate-500"
          }`}
        >
          <div>
            Prev Close <strong className={`ml-1 ${dark ? "text-slate-200" : "text-slate-800"}`}>{merged.prevClose?.toLocaleString("en-IN") ?? "—"}</strong>
          </div>
          <div>
            Day Low <strong className="ml-1 text-rose-500">{merged.dayLow?.toLocaleString("en-IN") ?? "—"}</strong>
          </div>
          <div>
            Day High <strong className="ml-1 text-emerald-500">{merged.dayHigh?.toLocaleString("en-IN") ?? "—"}</strong>
          </div>
          <div className="text-right">
            {chartStyle === "candles" ? "EMA-9/21 · BOLL · MACD" : "Red/Green Baseline"}
          </div>
        </div>
      )}
    </div>
  );
}

/* ── page ────────────────────────────────────────────────────────────── */
export function DashboardPage() {
  const wsConnected = useAppSelector((s) => s.market.connected);
  const userName    = useAppSelector((s) => s.auth?.user?.name?.split(" ")[0]);
  const settings    = useAppSelector((s) => s.localSettings);
  const { theme, dark } = useAppTheme();

  const [selectedSymbol, setSelectedSymbol] = useState<string>(MARKET_INDICATORS[0]);

  const { data: marketData, isLoading: isMarketLoading } = useGetDashboardMarketDataQuery();
  const { data, isFetching } = useRadarSummary();
  const { data: connectionStatus, error: connError, isLoading: isConnLoading } = useGetConnectionStatusQuery();
  const { data: lockedTrades } = useGetLockedTradesQuery(LOCKED_LOOKUP_ARGS);

  const tokenExpired = Boolean(connectionStatus?.tokenExpiresAt && new Date(connectionStatus.tokenExpiresAt) <= new Date());
  const connMissing = (connError as ApiErrorShape | undefined)?.status === 404;
  const brokerHealthy = Boolean(connectionStatus && connectionStatus.status === "CONNECTED" && !tokenExpired && !connError);
  const brokerNeedsAction = !isConnLoading && (!brokerHealthy || connMissing);

  const openHoldings = useMemo(
    () => (lockedTrades?.items ?? []).filter((t) => isHolding(t)),
    [lockedTrades?.items]
  );
  const attentionTrades = useMemo(
    () => openHoldings.filter((t) => needsAttention(t)),
    [openHoldings]
  );
  const topThreeSetups = useMemo(
    () => (data?.topOpportunities ?? []).slice(0, 3),
    [data?.topOpportunities]
  );
  const actionableCount = useMemo(
    () => (data?.topOpportunities ?? []).filter((o) => !isWeakSetup(o) && (o.status === "READY" || o.status === "WATCH")).length,
    [data?.topOpportunities]
  );

  const byIndex   = TRADABLE_INDICES.map((sym) => (marketData ?? []).find((r) => r.symbol === sym));
  const vix       = (marketData ?? []).find((r) => r.symbol === "INDIA VIX");
  const indexMood = TRADABLE_INDICES.map((sym) => data?.topOpportunities.find((o) => o.underlyingSymbol === sym));

  const selectedSnapshot = (marketData ?? []).find((r) => r.symbol === selectedSymbol) ?? byIndex[0];

  const direction = formatSentiment(data?.marketMode.sentiment);
  const best      = data ? radarTopPick(data.topOpportunities, settings) : undefined;
  const bestPill  = best ? signalPill(best.recommendationState ?? best.status, isWeakSetup(best), label) : null;

  const showPayoffGauge = Boolean(
    best &&
    !theoreticalMax(best) &&
    best.maxLoss !== null &&
    best.maxProfit !== null &&
    best.maxLoss > 0 &&
    best.maxProfit > 0
  );
  const payoffLossPct = showPayoffGauge && best
    ? Math.round((best.maxLoss! / (best.maxLoss! + best.maxProfit!)) * 100)
    : 50;

  let bullCount = 0;
  let neutralCount = 0;
  let bearCount = 0;
  for (const m of indexMood) {
    const sc = m ? sentimentScore(m.marketEvidence.regimeSentiment) : 0;
    if (sc > 0) bullCount += 1;
    else if (sc < 0) bearCount += 1;
    else if (m) neutralCount += 1;
  }

  const todayIst = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Kolkata",
  });

  const asOfLabel = data?.lastRecalculated
    ? new Date(data.lastRecalculated).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
        timeZone: "Asia/Kolkata",
      })
    : todayIst;

  return (
    <div
      data-dashboard-themed="true"
      className={`dashboard-page min-h-[calc(100vh-40px)] pb-10 transition-colors duration-200 ${
        dark ? "bg-[#0f1115] text-slate-100" : "bg-[#eaeff7] text-slate-900"
      }`}
    >
      {/* ════════════════════════════════════════════════════════════════
          ZONE 0: TOP TERMINAL MACRO STATUS RIBBON (Image 1 Top Bar)
      ════════════════════════════════════════════════════════════════ */}
      <div
        className={`border-b px-4 py-2 text-[0.7rem] ${
          dark
            ? "border-[#272c38]/90 bg-[#141820] text-slate-300"
            : "border-slate-300/90 bg-white text-slate-700 shadow-[0_1px_4px_rgba(15,23,42,0.04)]"
        }`}
      >
        <div className="mx-auto flex max-w-[1560px] flex-wrap items-center justify-between gap-2.5">
          {/* Left: Macro / Event Alert */}
          <a
            href="#event-risk"
            className="flex min-w-0 items-center gap-2 no-underline hover:underline"
          >
            <span
              className={`inline-flex h-2 w-2 shrink-0 rounded-full ${
                data?.majorEventRisk.active
                  ? dark
                    ? "bg-amber-400"
                    : "bg-amber-600"
                  : dark
                    ? "bg-emerald-400"
                    : "bg-emerald-600"
              }`}
              aria-hidden
            />
            <span
              className={`truncate font-extrabold uppercase tracking-[0.1em] ${
                data?.majorEventRisk.active
                  ? dark
                    ? "text-amber-400"
                    : "text-amber-700"
                  : dark
                    ? "text-blue-400"
                    : "text-blue-700"
              }`}
            >
              {data?.majorEventRisk.active
                ? `EVENT RISK: ${data.majorEventRisk.name}${data.majorEventRisk.riskLevel ? ` (${label(data.majorEventRisk.riskLevel)})` : ""}`
                : "MACRO MONITOR: NO MAJOR EVENT RISK"}
            </span>
          </a>

          {/* Center: Session & Date */}
          <div className="flex items-center gap-2.5 font-bold uppercase tracking-[0.12em]">
            <span className="inline-flex items-center gap-1.5">
              <Clock size={11} className={dark ? "text-blue-400" : "text-blue-600"} aria-hidden />
              {todayIst}
            </span>
            {data?.isMarketOpen === false && (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.62rem] font-extrabold ${
                  dark
                    ? "border-[#363d4d] bg-slate-800/80 text-slate-300"
                    : "border-slate-300 bg-slate-100 text-slate-800"
                }`}
              >
                <BarChart2 size={10} aria-hidden />
                Market closed
              </span>
            )}
          </div>

          {/* Right: India VIX + Live Feed */}
          <div className="flex items-center gap-3">
            {data?.indiaVix && (
              <span className={`hidden items-center gap-1.5 font-semibold md:inline-flex ${dark ? "text-slate-300" : "text-slate-600"}`}>
                <Activity size={11} className={dark ? "text-blue-400" : "text-blue-600"} aria-hidden />
                India VIX <strong className="tabular-nums">{data.indiaVix.current.toFixed(2)}</strong> · {label(data.indiaVix.trend)}
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.6rem] font-extrabold uppercase tracking-wider ${
                wsConnected
                  ? dark
                    ? "border-emerald-400/35 bg-emerald-400/15 text-emerald-300"
                    : "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : dark
                    ? "border-rose-400/35 bg-rose-400/15 text-rose-300"
                    : "border-rose-200 bg-rose-50 text-rose-700"
              }`}
            >
              <LiveDot connected={wsConnected} dark={dark} />
              {wsConnected
                ? <><Wifi size={10} aria-hidden /> Live feed</>
                : <><WifiOff size={10} aria-hidden /> Reconnecting…</>}
            </span>
          </div>
        </div>
      </div>

      <div className="page relative flex flex-col gap-5 pt-4">
        {/* Ambient radial glow */}
        <div
          className="pointer-events-none absolute -inset-x-6 -top-4 h-[380px] bg-transparent"
          aria-hidden
        />

        {/* ════════════════════════════════════════════════════════════════
            ZONE 1: TODAY'S STATUS + RECOMMENDED NEXT ACTION + SETUP CHECKLIST
        ════════════════════════════════════════════════════════════════ */}
        <header className="relative z-10 flex flex-col gap-4">
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <div className="flex flex-col gap-1">
              <h1 className={`m-0 text-2xl font-extrabold tracking-tight sm:text-[1.75rem] ${dark ? "text-white" : "text-slate-950"}`}>
                {greeting()}{userName ? `, ${userName}` : ""}
              </h1>
              <p className={`m-0 text-sm ${dark ? "text-slate-300" : "text-slate-600"}`}>
                Tell me what deserves your attention right now — status, next action, and open risk first.
              </p>
            </div>

            <div
              className={`empty:hidden lg:max-w-[540px] ${
                dark
                  ? "[&_section]:!m-0 [&_section]:!rounded-[16px] [&_section]:!border [&_section]:!border-[#272c38] [&_section]:!bg-[#171b24] [&_section]:!text-slate-100 [&_section]:!px-4 [&_section]:!py-2.5 [&_section]:!shadow-sm [&_section]:!flex-nowrap [&_section]:!gap-3 [&_section_span]:!text-slate-200 [&_section_strong]:!text-white [&_section_small]:!text-slate-400 [&_section>span]:!text-xs [&_section>span>span:first-child]:!h-8 [&_section>span>span:first-child]:!w-8 [&_section>span>span:first-child]:!rounded-xl [&_section>span>span:first-child]:!bg-blue-500/15 [&_section>span>span:first-child]:!text-blue-400 [&_a]:!border-[#363d4d] [&_a]:!bg-slate-800 [&_a]:!text-slate-100"
                  : "[&_section]:!m-0 [&_section]:!rounded-[16px] [&_section]:!border [&_section]:!border-slate-300/80 [&_section]:!bg-white [&_section]:!px-4 [&_section]:!py-2.5 [&_section]:!shadow-sm [&_section]:!flex-nowrap [&_section]:!gap-3 [&_section>span]:!text-xs [&_section>span>span:first-child]:!h-8 [&_section>span>span:first-child]:!w-8 [&_section>span>span:first-child]:!rounded-xl [&_section>span>span:first-child]:!bg-blue-50 [&_section>span>span:first-child]:!text-blue-600"
              }`}
            >
              <SubscriptionStatusCard />
            </div>
          </div>

          {/* 1. Today's Status 4-Card Strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className={`rounded-2xl border border-l-[3px] border-l-blue-500 p-4 ${dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)]"}`}>
              <span className={`text-xs font-semibold ${dark ? "text-slate-400" : "text-slate-600"}`}>Market status</span>
              <div className={`mt-1.5 flex items-center gap-2 text-lg font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
                <span className={`h-2.5 w-2.5 rounded-full ${data?.isMarketOpen !== false ? "bg-emerald-500" : dark ? "bg-slate-400" : "bg-slate-500"}`} aria-hidden />
                {data?.isMarketOpen !== false ? "Market open" : "Market closed"}
              </div>
              <span className={`mt-1 block text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>
                {data?.isMarketOpen !== false ? "Live scanning active in IST" : "NSE session: 9:15 AM – 3:30 PM IST"}
              </span>
            </div>

            <Link
              to="/connection"
              className={`rounded-2xl border border-l-[3px] p-4 no-underline transition-colors ${
                brokerNeedsAction
                  ? dark
                    ? "border-rose-500/40 border-l-rose-500 bg-[#171b24] hover:border-rose-400"
                    : "border-rose-300 border-l-rose-500 bg-white hover:border-rose-500 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)]"
                  : dark
                    ? "border-[#272c38] border-l-emerald-500 bg-[#171b24] hover:border-emerald-500/50"
                    : "border-slate-300/90 border-l-emerald-500 bg-white hover:border-emerald-400 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)]"
              }`}
            >
              <span className={`text-xs font-semibold ${dark ? "text-slate-400" : "text-slate-600"}`}>Broker connection</span>
              <div
                className={`mt-1.5 flex items-center gap-2 text-lg font-extrabold ${
                  brokerNeedsAction
                    ? dark
                      ? "text-rose-400"
                      : "text-rose-700"
                    : dark
                      ? "text-emerald-300"
                      : "text-emerald-700"
                }`}
              >
                <Link2 size={17} aria-hidden />
                {brokerNeedsAction ? (tokenExpired ? "Session expired" : "Needs attention") : "Upstox connected"}
              </div>
              <span className={`mt-1 block text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>
                {brokerNeedsAction ? "Reconnect to restore live prices →" : "Live ticks & quotes active"}
              </span>
            </Link>

            <Link
              to="/radar"
              className={`rounded-2xl border border-l-[3px] border-l-[#2962ff] p-4 no-underline transition-colors ${
                dark ? "border-[#272c38] bg-[#171b24] hover:border-blue-500/60" : "border-slate-300/90 bg-white hover:border-blue-400 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)]"
              }`}
            >
              <span className={`text-xs font-semibold ${dark ? "text-slate-400" : "text-slate-600"}`}>Actionable setups</span>
              <div className={`mt-1.5 flex items-center gap-2 text-lg font-extrabold tabular-nums ${dark ? "text-white" : "text-slate-950"}`}>
                <Radar size={17} className={dark ? "text-blue-400" : "text-blue-600"} aria-hidden />
                {actionableCount > 0 ? `${actionableCount} ready / watch` : `${data?.totalOpportunitiesFound ?? 0} scanned`}
              </div>
              <span className={`mt-1 block text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>
                Open Radar to inspect setups →
              </span>
            </Link>

            <Link
              to="/holdings"
              className={`rounded-2xl border border-l-[3px] p-4 no-underline transition-colors ${
                attentionTrades.length > 0
                  ? dark
                    ? "border-amber-500/40 border-l-amber-500 bg-[#171b24] hover:border-amber-400"
                    : "border-amber-300 border-l-amber-500 bg-white hover:border-amber-500 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)]"
                  : dark
                    ? "border-[#272c38] border-l-emerald-500 bg-[#171b24] hover:border-emerald-500/50"
                    : "border-slate-300/90 border-l-emerald-500 bg-white hover:border-emerald-400 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)]"
              }`}
            >
              <span className={`text-xs font-semibold ${dark ? "text-slate-400" : "text-slate-600"}`}>Positions needing attention</span>
              <div
                className={`mt-1.5 flex items-center gap-2 text-lg font-extrabold tabular-nums ${
                  attentionTrades.length > 0
                    ? dark
                      ? "text-amber-400"
                      : "text-amber-700"
                    : dark
                      ? "text-white"
                      : "text-slate-950"
                }`}
              >
                <Briefcase
                  size={17}
                  className={
                    attentionTrades.length > 0
                      ? dark
                        ? "text-amber-400"
                        : "text-amber-600"
                      : dark
                        ? "text-emerald-400"
                        : "text-emerald-600"
                  }
                  aria-hidden
                />
                {attentionTrades.length} needing review
              </div>
              <span className={`mt-1 block text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>
                {openHoldings.length} total open position{openHoldings.length === 1 ? "" : "s"} →
              </span>
            </Link>
          </div>

          {/* 2. Primary Recommended Next Action Spotlight Card */}
          <div
            className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-l-[4px] p-5 shadow-sm ${
              brokerNeedsAction
                ? dark
                  ? "border-rose-500/40 border-l-rose-500 bg-[#171b24]"
                  : "border-rose-300 border-l-rose-600 bg-rose-50"
                : attentionTrades.length > 0
                  ? dark
                    ? "border-amber-500/40 border-l-amber-500 bg-[#171b24]"
                    : "border-amber-300 border-l-amber-600 bg-amber-50"
                  : dark
                    ? "border-blue-500/40 border-l-[#2962ff] bg-[#171b24]"
                    : "border-blue-300 border-l-[#2962ff] bg-white shadow-[0_2px_12px_-3px_rgba(37,99,235,0.12)]"
            }`}
          >
            <div className="flex min-w-0 items-start gap-3.5">
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
                  brokerNeedsAction
                    ? dark
                      ? "border-rose-500/40 bg-rose-500/15 text-rose-400"
                      : "border-rose-300 bg-rose-100 text-rose-700"
                    : attentionTrades.length > 0
                      ? dark
                        ? "border-amber-500/40 bg-amber-500/15 text-amber-400"
                        : "border-amber-300 bg-amber-100 text-amber-800"
                      : dark
                        ? "border-blue-500/40 bg-blue-500/15 text-blue-400"
                        : "border-blue-300 bg-blue-100 text-blue-700"
                }`}
              >
                {brokerNeedsAction ? (
                  <Link2 size={20} aria-hidden />
                ) : attentionTrades.length > 0 ? (
                  <ShieldAlert size={20} aria-hidden />
                ) : (
                  <Sparkles size={20} aria-hidden />
                )}
              </span>
              <div className="min-w-0">
                <span className={`text-xs font-bold ${dark ? "text-blue-400" : "text-blue-700"}`}>Recommended next action</span>
                <h2 className={`m-0 mt-0.5 text-lg font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
                  {brokerNeedsAction
                    ? "Your Upstox connection needs attention"
                    : attentionTrades.length > 0
                      ? `You have ${attentionTrades.length} position${attentionTrades.length === 1 ? "" : "s"} needing review`
                      : actionableCount > 0
                        ? `You have ${actionableCount} setup${actionableCount === 1 ? "" : "s"} worth reviewing`
                        : (data?.totalOpportunitiesFound ?? 0) > 0
                          ? `You have ${data?.totalOpportunitiesFound} market setup${data?.totalOpportunitiesFound === 1 ? "" : "s"} on Radar`
                          : "No urgent trades right now — check Calendar or Watchlist"}
                </h2>
                <p className={`m-0 mt-1 text-sm ${dark ? "text-slate-300" : "text-slate-600"}`}>
                  {brokerNeedsAction
                    ? "Reconnect your broker session so live prices, option chain, and alerts stay up to date."
                    : attentionTrades.length > 0
                      ? "One or more open holdings hit a target, stop, or exit advisory — review the plan before acting."
                      : actionableCount > 0
                        ? "Sorted by reward-to-risk and rule quality. Open Radar to compare setups or add them to your watchlist."
                        : "Live scanning continues automatically. Review your upcoming events or monitor existing watchlist ideas."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {brokerNeedsAction ? (
                <Link
                  to="/connection"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#2962ff] px-4 py-2.5 text-sm font-extrabold text-white no-underline hover:bg-blue-700"
                >
                  Reconnect Upstox <ArrowRight size={15} aria-hidden />
                </Link>
              ) : attentionTrades.length > 0 ? (
                <Link
                  to="/holdings"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#2962ff] px-4 py-2.5 text-sm font-extrabold text-white no-underline hover:bg-blue-700"
                >
                  Review Holdings <ArrowRight size={15} aria-hidden />
                </Link>
              ) : (
                <Link
                  to="/radar"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#2962ff] px-4 py-2.5 text-sm font-extrabold text-white no-underline hover:bg-blue-700"
                >
                  Review Radar <ArrowRight size={15} aria-hidden />
                </Link>
              )}
              <Link
                to="/alerts"
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-sm font-bold no-underline ${
                  dark ? "border-[#272c38] bg-[#12151c] text-slate-200 hover:border-[#363d4d]" : "border-slate-200 bg-white text-slate-700"
                }`}
              >
                <Bell size={15} aria-hidden /> Alerts
              </Link>
            </div>
          </div>

          {/* 3. First-Look Highlighted Event Risk Banner */}
          {data && (
            <div
              id="event-risk"
              role="status"
              aria-label="Macro event risk status"
              className={`scroll-mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-l-[4px] px-4 py-3 transition-colors ${
                data.majorEventRisk.active
                  ? dark
                    ? "border-amber-500/45 border-l-amber-400 bg-amber-500/15 text-slate-100"
                    : "border-amber-300 border-l-amber-500 bg-amber-50 text-slate-900"
                  : dark
                    ? "border-emerald-500/30 border-l-emerald-400 bg-emerald-500/10 text-slate-200"
                    : "border-emerald-200 border-l-emerald-500 bg-emerald-50/70 text-slate-800"
              }`}
            >
              <div className="flex min-w-0 items-start gap-3 sm:items-center">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                    data.majorEventRisk.active
                      ? dark
                        ? "border-amber-400/40 bg-amber-500/20 text-amber-300"
                        : "border-amber-300 bg-amber-100 text-amber-700"
                      : dark
                        ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-300"
                        : "border-emerald-200 bg-emerald-100 text-emerald-700"
                  }`}
                >
                  {data.majorEventRisk.active ? (
                    <AlertTriangle size={17} aria-hidden />
                  ) : (
                    <CalendarCheck size={17} aria-hidden />
                  )}
                </span>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-xs font-bold ${
                        data.majorEventRisk.active
                          ? dark
                            ? "border-amber-400/45 bg-amber-500/20 text-amber-200"
                            : "border-amber-300 bg-amber-100 text-amber-800"
                          : dark
                            ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-300"
                            : "border-emerald-200 bg-emerald-100 text-emerald-700"
                      }`}
                    >
                      {data.majorEventRisk.active
                        ? `Event risk · ${data.majorEventRisk.riskLevel ? `${label(data.majorEventRisk.riskLevel)} impact` : "Active"}`
                        : "Event risk · Clear"}
                    </span>
                    <strong className={`truncate text-sm font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
                      {data.majorEventRisk.active ? data.majorEventRisk.name : "No major macro event risk today"}
                    </strong>
                  </div>
                  <p className={`m-0 mt-0.5 text-xs ${dark ? "text-slate-300" : "text-slate-600"}`}>
                    {data.majorEventRisk.warning
                      ? data.majorEventRisk.warning
                      : "No RBI policy, inflation print, or high-impact macro shock flagged for the current expiry session."}
                  </p>
                </div>
              </div>

              <Link
                to="/calendar"
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-extrabold no-underline transition-colors ${
                  data.majorEventRisk.active
                    ? dark
                      ? "border-amber-400/45 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30"
                      : "border-amber-300 bg-white text-amber-900 hover:bg-amber-100"
                    : dark
                      ? "border-[#272c38] bg-[#171b24] text-emerald-300 hover:border-emerald-500/40"
                      : "border-emerald-200 bg-white text-emerald-800 hover:bg-emerald-50"
                }`}
              >
                Calendar <ArrowRight size={13} aria-hidden />
              </Link>
            </div>
          )}

          {/* Unified Setup Progress Checklist (replaces scattered gate interruptions) */}
          <SetupChecklistBanner />

          {/* 4. Current Positions & Top 3 Opportunities (Above Detailed Analytics) */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Current Positions Table */}
            <section
              aria-label="Current positions summary"
              className={`rounded-2xl border p-4 lg:col-span-6 ${
                dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-200 bg-white shadow-sm"
              }`}
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className={`m-0 text-sm font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
                    Current positions
                  </h2>
                  <span className={`text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}>
                    Symbol, current P&amp;L, advice, and risk status
                  </span>
                </div>
                <Link to="/holdings" className={`text-xs font-bold no-underline hover:underline ${dark ? "text-blue-400" : "text-blue-700"}`}>
                  All holdings →
                </Link>
              </div>

              {openHoldings.length === 0 ? (
                <div className={`rounded-xl border border-dashed p-6 text-center text-sm ${dark ? "border-[#272c38] bg-[#12151c] text-slate-400" : "border-slate-300 bg-[#f4f7fc] text-slate-700"}`}>
                  No open holdings right now. Review setups on{" "}
                  <Link to="/radar" className={`font-bold no-underline hover:underline ${dark ? "text-blue-400" : "text-blue-700"}`}>
                    Radar
                  </Link>{" "}
                  or check your{" "}
                  <Link to="/trades" className={`font-bold no-underline hover:underline ${dark ? "text-blue-400" : "text-blue-700"}`}>
                    Watchlist
                  </Link>
                  .
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className={`border-b text-left text-xs font-bold ${dark ? "border-[#272c38] text-slate-400" : "border-slate-200 text-slate-600"}`}>
                        <th className="px-2 pb-2">Symbol</th>
                        <th className="px-2 pb-2 text-right">Current P&amp;L</th>
                        <th className="px-2 pb-2">Recommended action</th>
                        <th className="px-2 pb-2 text-right">Risk status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {openHoldings.slice(0, 4).map((pos) => {
                        const rec = recommendationMeta(pos.current?.recommendation?.action ?? pos.recommendation, pos.tradeState);
                        const needsAct = needsAttention(pos);
                        const pnlVal = pos.pnl.value;
                        return (
                          <tr
                            key={pos.id}
                            className={`border-b transition-colors last:border-0 ${
                              dark ? "border-[#272c38]/70 hover:bg-[#1b2230]/85" : "border-slate-200 hover:bg-slate-100/75"
                            }`}
                          >
                            <td className="px-2 py-2.5">
                              <Link to={`/trades/${pos.id}`} className={`font-bold no-underline hover:underline ${dark ? "text-white" : "text-slate-900"}`}>
                                {pos.underlyingSymbol}
                              </Link>
                              <div className={`text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>{lockTitle(pos)}</div>
                            </td>
                            <td
                              className={`py-2.5 px-2 text-right font-extrabold tabular-nums ${
                                pnlVal === null
                                  ? dark
                                    ? "text-slate-400"
                                    : "text-slate-500"
                                  : pnlVal >= 0
                                    ? dark
                                      ? "text-emerald-400"
                                      : "text-emerald-700"
                                    : dark
                                      ? "text-rose-400"
                                      : "text-rose-700"
                              }`}
                            >
                              {pnlVal === null ? "—" : signedMoney(pnlVal)}
                            </td>
                            <td className="py-2.5 px-2 text-xs font-semibold">
                              <span className={dark ? "text-slate-200" : "text-slate-800"}>{rec?.label ?? "Monitor"}</span>
                            </td>
                            <td className="py-2.5 pl-2 text-right">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-bold ${
                                  needsAct
                                    ? dark
                                      ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                                      : "border-amber-300 bg-amber-50 text-amber-800"
                                    : dark
                                      ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                                      : "border-emerald-300 bg-emerald-50 text-emerald-800"
                                }`}
                              >
                                {needsAct ? "Review" : "Normal"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Top 3 Opportunities Summary */}
            <section
              aria-label="Top three opportunities"
              className={`rounded-2xl border p-4 lg:col-span-6 ${
                dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)]"
              }`}
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className={`m-0 text-sm font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
                    Top setups right now
                  </h2>
                  <span className={`text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>
                    Top 3 ideas filtered for risk and reward
                  </span>
                </div>
                <Link to="/radar" className={`text-xs font-bold no-underline hover:underline ${dark ? "text-blue-400" : "text-blue-700"}`}>
                  Open Radar →
                </Link>
              </div>

              {topThreeSetups.length === 0 ? (
                <div className={`rounded-xl border border-dashed p-6 text-center text-sm ${dark ? "border-[#272c38] bg-[#12151c] text-slate-400" : "border-slate-300 bg-[#f4f7fc] text-slate-700"}`}>
                  No qualifying setups found right now. Adjust filters in Preferences or check back during market hours.
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {topThreeSetups.map((opp) => {
                    const v = verdictOf(opp);
                    return (
                      <Link
                        key={`${opp.underlyingSymbol}-${opp.strategy}`}
                        to={`/opportunity/${opp.underlyingSymbol}/${opp.strategy}`}
                        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 no-underline transition-colors ${
                          dark ? "border-[#272c38] bg-[#12151c] hover:border-blue-500/50" : "border-slate-300 bg-[#f4f7fc] hover:border-blue-400 hover:bg-blue-50/40"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <strong className={`text-sm font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
                              {opp.underlyingSymbol}
                            </strong>
                            <span className={`text-xs font-semibold ${dark ? "text-slate-300" : "text-slate-700"}`}>
                              {opp.strategyLabel}
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-xs font-bold ${
                                v.verdict === "BEST"
                                  ? dark
                                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                                    : "border-emerald-300 bg-emerald-50 text-emerald-800"
                                  : v.verdict === "GOOD"
                                    ? dark
                                      ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                                      : "border-amber-300 bg-amber-50 text-amber-800"
                                    : dark
                                      ? "border-slate-600 bg-slate-800 text-slate-300"
                                      : "border-slate-300 bg-slate-100 text-slate-700"
                              }`}
                            >
                              {VERDICT_LABEL[v.verdict]}
                            </span>
                          </div>
                          <div className={`mt-1 text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>
                            Risk: <strong className={dark ? "text-rose-400" : "text-rose-700"}>{money(opp.maxLoss)}</strong> · Reward:{" "}
                            <strong className={dark ? "text-emerald-400" : "text-emerald-700"}>
                              {theoreticalMax(opp) ? "Open-ended" : money(opp.maxProfit)}
                            </strong>
                          </div>
                        </div>
                        <span className={`inline-flex shrink-0 items-center gap-1 text-xs font-extrabold ${dark ? "text-blue-400" : "text-blue-700"}`}>
                          View setup <ArrowRight size={13} aria-hidden />
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </header>

        {/* Detailed Analytics Divider Header (Below Primary Action & Summaries) */}
        <div className="relative z-10 pt-1">
          <SectionHeader dark={dark}>Detailed Market &amp; Setup Analytics</SectionHeader>
        </div>

        {/* ════════════════════════════════════════════════════════════════
            ZONE 2: 3-COLUMN PRO TRADING COCKPIT (Image 1 Core Layout)
            Left: Position Tracker & Event Risk | Center: Chart Terminal | Right: Market Dashboard
        ════════════════════════════════════════════════════════════════ */}
        <section
          aria-label="Live Markets"
          className="relative z-10 grid grid-cols-1 items-stretch gap-4 xl:grid-cols-[288px_minmax(0,1fr)_305px]"
        >
          {/* ── LEFT COLUMN: POSITION TRACKER + EVENT RISK + TOP SIGNAL SPOTLIGHT ── */}
          <aside id="position-tracker" className="flex min-w-0 flex-col gap-3 scroll-mt-4" aria-label="Your Money">
            <SectionHeader
              dark={dark}
              aside={
                <NavPill dark={dark} to="/pnl">
                  View P&amp;L <ArrowRight size={10} />
                </NavPill>
              }
            >
              Position Tracker
            </SectionHeader>

            <div
              className={`flex flex-col [&>div]:!mb-0 [&>div]:!grid-cols-1 [&>div]:!gap-2.5 [&_section]:!rounded-[15px] [&_section]:!border [&_section]:!border-t-[3px] [&_section[aria-label='Current_holdings']]:!border-t-emerald-500 [&_section[aria-label='Watchlist']]:!border-t-blue-500 [&_section>div:first-child]:!px-3.5 [&_section>div:first-child]:!py-2 [&_section>div:nth-child(2)]:!p-3.5 [&_strong.text-2xl]:!text-[1.35rem] [&_strong.text-2xl]:!tracking-tight [&_dl]:!grid [&_dl]:!grid-cols-3 [&_dl]:!gap-1.5 [&_dl]:!mt-2.5 [&_dl]:!mb-0 [&_dl>div]:!rounded-[8px] [&_dl>div]:!border [&_dl>div]:!px-2 [&_dl>div]:!py-1 [&_dl>div]:!text-center [&_dl_dt]:!text-[0.55rem] [&_dl_dt]:!uppercase [&_dl_dt]:!tracking-wide [&_dl_dd]:!text-[0.76rem] [&_dl_dd]:!mt-0.5 [&_p]:!mt-2.5 [&_p]:!mb-0 [&_p]:!pt-2.5 ${
                dark
                  ? "[&_section]:!border-[#272c38]/90 [&_section]:!bg-[#171b24] [&_section]:!text-slate-100 [&_section]:!shadow-[0_12px_28px_-16px_rgba(0,0,0,0.8)] [&_section:hover]:!border-[#363d4d] [&_section>div:first-child]:!bg-[#141820] [&_section>div:first-child]:!border-[#272c38] [&_h2]:!text-slate-100 [&_strong]:!text-white [&_p]:!text-slate-400 [&_dl>div]:!border-[#272c38] [&_dl>div]:!bg-[#12151c] [&_dl_dt]:!text-slate-400 [&_dl_dd]:!text-slate-100 [&_li]:!border-[#272c38] [&_li]:!bg-[#12151c] [&_a]:!text-blue-400"
                  : "[&_section]:!border-slate-300/80 [&_section]:!bg-white [&_section]:!shadow-sm [&_section:hover]:!border-blue-300/80 [&_section>div:first-child]:!bg-slate-50/90 [&_dl>div]:!border-slate-200/90 [&_dl>div]:!bg-slate-50"
              }`}
            >
              <PositionsOverview />
            </div>
          </aside>

          {/* ── CENTER COLUMN: MAIN INTERACTIVE PRO CHART TERMINAL ── */}
          <div id="live-chart" className="flex h-full min-w-0 flex-col scroll-mt-4">
            <SectionHeader
              dark={dark}
              aside={
                <span className={`text-[0.62rem] font-semibold ${dark ? "text-slate-400" : "text-slate-500"}`}>
                  {selectedSymbol} · Multi-Pane Technicals
                </span>
              }
            >
              Live Market Chart
            </SectionHeader>

            <LiveMarketTerminal
              symbol={selectedSymbol}
              snapshot={selectedSnapshot}
              dark={dark}
            />
          </div>

          {/* ── RIGHT COLUMN: MARKET DASHBOARD (5 COMPACT INDEX CARDS + VIX MONITOR) ── */}
          <aside className="flex h-full min-w-0 flex-col gap-2">
            <SectionHeader
              dark={dark}
              aside={
                <NavPill dark={dark} to="/market">
                  Full Watch <ArrowRight size={10} />
                </NavPill>
              }
            >
              Market Dashboard
            </SectionHeader>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:flex xl:flex-1 xl:flex-col xl:justify-between">
              {MARKET_INDICATORS.map((sym, i) => (
                <IndexCard
                  key={sym}
                  symbol={sym}
                  snapshot={sym === "INDIA VIX" ? vix : byIndex[i]}
                  isLoading={isMarketLoading}
                  variant="terminal"
                  compact
                  theme={theme}
                  selected={selectedSymbol === sym}
                  onSelect={() => setSelectedSymbol(sym)}
                />
              ))}
            </div>

            {data?.indiaVix && (
              <div
                className={`rounded-[14px] border p-3 ${
                  dark
                    ? "border-[#272c38]/90 bg-[#171b24] text-slate-300"
                    : "border-slate-300/90 bg-white text-slate-700 shadow-sm"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`inline-flex items-center gap-1.5 text-[0.65rem] font-extrabold uppercase tracking-[0.13em] ${dark ? "text-blue-400" : "text-blue-700"}`}>
                    <Gauge size={11} aria-hidden /> India VIX Volatility
                  </span>
                  <strong className={`text-xs font-extrabold tabular-nums ${dark ? "text-white" : "text-slate-900"}`}>
                    {data.indiaVix.current.toFixed(2)}
                  </strong>
                </div>
                <p className={`m-0 mt-1 text-[0.72rem] leading-snug ${dark ? "text-slate-400" : "text-slate-600"}`}>
                  India VIX {label(data.indiaVix.trend)} · {label(data.indiaVix.regime)} — {data.indiaVix.commentary}
                </p>
              </div>
            )}
          </aside>
        </section>

        {/* ════════════════════════════════════════════════════════════════
            ZONE 3: TODAY'S BEST SETUP (Execution Cockpit + Donut + Rationale)
        ════════════════════════════════════════════════════════════════ */}
        <section id="best-setup" className="relative z-10 flex min-w-0 flex-col" aria-label="Today's Best Setup">
          <SectionHeader dark={dark} aside={<NavPill dark={dark} to="/radar">Open Radar <ArrowRight size={10} /></NavPill>}>
            Today's Best Setup
          </SectionHeader>

          {best ? (
            <div
              className={`flex flex-col overflow-hidden rounded-[22px] border ${
                dark
                  ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_20px_48px_-20px_rgba(0,0,0,0.85)]"
                  : "border-slate-300/90 bg-white shadow-[0_2px_12px_-3px_rgba(15,23,42,0.09)]"
              }`}
            >
              <div className={`h-[3px] w-full ${SETUP_TOP_BAR[best.status] ?? "bg-slate-400"}`} aria-hidden />

              {/* Top Opportunity Bar */}
              <div
                className={`flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5 ${
                  dark
                    ? "border-[#272c38] bg-[#141820] text-slate-50"
                    : "border-slate-200 bg-[#f4f7fc] text-slate-900"
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-xl ring-1 ${
                      dark
                        ? "bg-emerald-500/20 text-emerald-300 ring-emerald-400/35"
                        : "bg-emerald-100 text-emerald-700 ring-emerald-300"
                    }`}
                  >
                    <Sparkles size={15} aria-hidden />
                  </span>
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <span className={`text-[0.7rem] font-extrabold uppercase tracking-[0.14em] ${dark ? "text-blue-400" : "text-blue-700"}`}>
                      Top Opportunity
                    </span>
                    {data && (
                      <span className={`text-2xs font-medium ${dark ? "text-slate-300/80" : "text-slate-600"}`}>
                        best of {data.totalOpportunitiesFound} across {data.trackedUnderlyingsCount} underlyings
                      </span>
                    )}
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[0.68rem] font-extrabold uppercase tracking-wider ${
                    (dark ? STATUS_PILL_DARK : STATUS_PILL_LIGHT)[best.status] ??
                    (dark ? "bg-white/10 text-slate-200 border-white/20" : "bg-slate-100 text-slate-700 border-slate-300")
                  }`}
                >
                  {bestPill!.text === "Ready" && <LiveDot connected dark={dark} />}
                  {bestPill!.text}
                </span>
              </div>

              {/* Internal Split: Execution Ticket | Donut & Quant Rationale Timeline */}
              <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.35fr)_minmax(290px,0.85fr)]">
                {/* Left: Execution Ticket */}
                <div className="flex flex-col justify-between gap-4 p-5">
                  <div className="flex flex-col gap-4">
                    {/* Symbol + Strategy + Meta */}
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <span
                          className={`mb-1.5 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.66rem] font-extrabold tracking-wide ${
                            dark
                              ? "border-blue-500/30 bg-blue-500/15 text-blue-400"
                              : "border-blue-200 bg-blue-50 text-blue-700"
                          }`}
                        >
                          {best.underlyingSymbol}
                        </span>
                        <h2 className={`m-0 text-xl font-extrabold leading-tight tracking-tight sm:text-[1.4rem] ${dark ? "text-white" : "text-slate-900"}`}>
                          {best.strategyLabel}
                        </h2>
                      </div>

                      <div className={`flex flex-wrap items-center gap-1.5 text-2xs ${dark ? "text-slate-300" : "text-slate-600"}`}>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-semibold ${
                            dark ? "border-[#363d4d] bg-slate-800/80" : "border-slate-200 bg-slate-50"
                          }`}
                        >
                          <CalendarCheck size={11} className={dark ? "text-blue-400" : "text-blue-600"} aria-hidden />
                          {best.legs[0]
                            ? new Date(best.legs[0].expiry).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }).toUpperCase()
                            : "—"}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-1 font-semibold ${
                            isStaleIso(best.lastRecalculated)
                              ? dark
                                ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                                : "border-rose-200 bg-rose-50 text-rose-700"
                              : dark
                                ? "border-[#363d4d] bg-slate-800/80 text-slate-300"
                                : "border-slate-200 bg-slate-50 text-slate-600"
                          }`}
                        >
                          {ageLabel(best.lastRecalculated)}
                        </span>
                        {best.decision && (
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-1 font-bold ${
                              dark
                                ? "border-[#363d4d] bg-slate-800 text-slate-100"
                                : "border-slate-200 bg-slate-50 text-slate-800"
                            }`}
                          >
                            {label(best.decision)}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Structured Order Legs Cards */}
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {best.legs.map((leg, i) => (
                        <div
                          key={i}
                          className={`flex items-center justify-between gap-3 rounded-xl border border-l-[3px] px-3.5 py-2.5 shadow-sm transition-all hover:-translate-y-px ${
                            leg.action === "BUY" ? "border-l-emerald-500" : "border-l-rose-500"
                          } ${
                            dark
                              ? "border-[#272c38] bg-[#141820] hover:border-[#363d4d]"
                              : "border-slate-200/90 bg-gradient-to-b from-white to-slate-50/90 hover:border-blue-300"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`rounded-lg px-2 py-0.5 text-[0.66rem] font-extrabold tracking-wider ${
                                leg.action === "BUY"
                                  ? dark
                                    ? "bg-emerald-500/20 text-emerald-300"
                                    : "bg-emerald-100 text-emerald-800"
                                  : dark
                                    ? "bg-rose-500/20 text-rose-300"
                                    : "bg-rose-100 text-rose-800"
                              }`}
                            >
                              {leg.action}
                            </span>
                            <span className={`truncate font-mono text-sm font-bold tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>
                              {leg.optionType === "EQ" ? "Held shares" : `${leg.strike.toLocaleString("en-IN")} ${leg.optionType}`}
                            </span>
                          </div>
                          <span className={`text-[0.6rem] font-bold uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>
                            0{i + 1}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Held-back / Invalidation Notice */}
                    {(best.invalidationConditions?.length || best.heldBack?.length) && (
                      <div
                        className={`rounded-xl border px-3.5 py-2.5 text-2xs ${
                          dark
                            ? "border-amber-500/35 bg-amber-500/10 text-slate-300"
                            : "border-amber-300/75 bg-amber-50/85 text-slate-700"
                        }`}
                      >
                        {best.heldBack?.map((line, i) => (
                          <div key={`h${i}`} className={`font-semibold ${dark ? "text-amber-300" : "text-amber-900"}`}>
                            ⚠ Held back: {line}
                          </div>
                        ))}
                        {best.invalidationConditions?.find((l) => l.startsWith("Spot breaks")) && (
                          <div className={`mt-0.5 ${dark ? "text-slate-300" : "text-slate-600"}`}>
                            Invalidates if:{" "}
                            <strong className={`font-semibold ${dark ? "text-white" : "text-slate-900"}`}>
                              {best.invalidationConditions.find((l) => l.startsWith("Spot breaks"))}
                            </strong>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Unified Quant Metrics Pod + Signal Factor Bars + Risk/Reward Chart */}
                    <div
                      className={`flex flex-col gap-2.5 rounded-2xl border p-3 ${
                        dark ? "border-[#272c38] bg-[#141820]" : "border-slate-200/90 bg-slate-50/75"
                      }`}
                    >
                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        <StatTile
                          label="Verdict · fit"
                          value={`${VERDICT_LABEL[verdictOf(best).verdict]} · ${Math.round(best.confidenceScore)}`}
                          ringScore={Math.round(best.confidenceScore)}
                          dark={dark}
                        />
                        <StatTile
                          label="Reward / ₹1 risk"
                          value={rewardRatio(best) ?? "Open-ended"}
                          title={`${riskLabel(riskTierForStrategy(best.strategy))}-risk strategy`}
                          dark={dark}
                        />
                        <StatTile label="Max Loss" value={money(best.maxLoss)} tone="loss" dark={dark} />
                        <StatTile
                          label="Max Profit"
                          value={theoreticalMax(best) ? "Large if moves far" : money(best.maxProfit)}
                          tone="profit"
                          dark={dark}
                        />
                      </div>

                      {showPayoffGauge && (
                        <div
                          className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-[0.66rem] font-bold ${
                            dark
                              ? "border-[#272c38] bg-[#141820] text-slate-400"
                              : "border-slate-200/80 bg-white text-slate-500"
                          }`}
                        >
                          <span className="shrink-0 text-rose-500 tabular-nums">Risk {payoffLossPct}%</span>
                          <svg
                            viewBox="0 0 100 8"
                            preserveAspectRatio="none"
                            className={`h-2 flex-1 overflow-hidden rounded-full ${dark ? "bg-slate-800" : "bg-slate-200"}`}
                            aria-hidden
                          >
                            <rect x="0" y="0" width={payoffLossPct} height="8" className="fill-rose-500" />
                            <rect x={payoffLossPct} y="0" width={100 - payoffLossPct} height="8" className="fill-emerald-500" />
                          </svg>
                          <span className="shrink-0 text-emerald-500 tabular-nums">Reward {100 - payoffLossPct}%</span>
                        </div>
                      )}

                      <SignalBreakdownBars breakdown={best.scoreBreakdown} dark={dark} />
                    </div>
                  </div>

                  {/* Primary CTA */}
                  <div className="pt-0.5">
                    <Link
                      to={`/opportunity/${best.underlyingSymbol}/${best.strategy}`}
                      className="group inline-flex items-center gap-2 rounded-xl bg-[#2962ff] px-5 py-2.5 text-sm font-extrabold text-white no-underline shadow-sm transition-colors hover:bg-blue-700 hover:shadow-md"
                    >
                      View Full Opportunity
                      <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </Link>
                  </div>
                </div>

                {/* Right: Breakdown Donut + Connected Vertical Quant Rationale Timeline */}
                <div
                  className={`flex flex-col gap-3.5 border-t p-5 lg:border-t-0 lg:border-l ${
                    dark ? "border-[#272c38] bg-[#141820]" : "border-slate-200 bg-slate-50/85"
                  }`}
                >
                  <SetupDonutCard best={best} dark={dark} />

                  <div className={`flex items-center gap-2 text-[0.68rem] font-extrabold uppercase tracking-[0.12em] ${dark ? "text-slate-300" : "text-slate-600"}`}>
                    <CheckCircle2 size={13} className="shrink-0 text-emerald-500" aria-hidden />
                    Why this is showing
                  </div>
                  <ul
                    className={`relative m-0 flex list-none flex-col gap-2.5 pl-0 before:absolute before:left-[15px] before:top-4 before:bottom-4 before:w-px before:content-[''] ${
                      dark ? "before:bg-slate-800" : "before:bg-blue-200/80"
                    }`}
                  >
                    {whyReasons(best).map((reason, i) => (
                      <li
                        key={i}
                        className={`relative flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-2xs leading-relaxed shadow-sm transition-colors ${
                          dark
                            ? "border-[#272c38] bg-[#1b202b] text-slate-300 hover:border-[#363d4d]"
                            : "border-slate-200/90 bg-white text-slate-600 hover:border-blue-200"
                        }`}
                      >
                        <span
                          className={`relative z-10 mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-mono text-[0.6rem] font-bold ring-2 ${
                            dark
                              ? "bg-blue-500/15 text-blue-400 ring-[#1b202b]"
                              : "bg-blue-50 text-blue-700 ring-white"
                          }`}
                        >
                          0{i + 1}
                        </span>
                        <span>{reason}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          ) : (
            <div
              className={`flex flex-wrap items-center justify-between gap-4 rounded-[18px] border border-l-[4px] border-l-[#2962ff] px-5 py-4 shadow-sm ${
                dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-300 bg-white"
              }`}
            >
              <div className="flex items-center gap-3.5">
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1 ${dark ? "bg-blue-500/15 ring-blue-500/30" : "bg-blue-50 ring-blue-200"}`}>
                  <Sparkles size={19} className={dark ? "text-blue-400" : "text-blue-600"} aria-hidden />
                </span>
                <div>
                  <p className={`m-0 text-sm font-extrabold ${dark ? "text-slate-100" : "text-slate-900"}`}>
                    {isFetching
                      ? "Scanning the market…"
                      : data?.isMarketOpen === false
                        ? "Markets are closed"
                        : data && data.totalOpportunitiesFound > 0
                          ? `${data.totalOpportunitiesFound} opportunities active — none pass your strict profile filter`
                          : "No setup right now"}
                  </p>
                  <p className={`m-0 mt-0.5 text-2xs leading-relaxed ${dark ? "text-slate-400" : "text-slate-500"}`}>
                    {isFetching
                      ? "Scanning every tracked underlying for the best setup."
                      : data?.isMarketOpen === false
                        ? "NSE trading hours are 9:15 AM – 3:30 PM IST, Mon–Fri. Radar resumes when the market reopens."
                        : data && data.totalOpportunitiesFound > 0
                          ? `Your Risk (${riskLabel(settings.maxRisk)}) & Min Fit (${settings.minConfidence}+) rules filtered all ${data.totalOpportunitiesFound} signals out of Today's Best Setup.`
                          : "No qualifying opportunity across any tracked underlying right now."}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {data && data.totalOpportunitiesFound > 0 && (
                  <Link
                    to="/preferences"
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold no-underline transition-colors ${
                      dark
                        ? "border-[#363d4d] bg-[#12151c] text-slate-200 hover:border-[#4b5563]"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    Adjust Filters
                  </Link>
                )}
                <Link
                  to="/radar"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2962ff] px-3.5 py-2 text-xs font-extrabold text-white no-underline transition-colors hover:bg-blue-700"
                >
                  Open Radar{data?.totalOpportunitiesFound ? ` (${data.totalOpportunitiesFound})` : ""} <ArrowRight size={13} aria-hidden />
                </Link>
              </div>
            </div>
          )}
        </section>

        {/* ════════════════════════════════════════════════════════════════
            ZONE 4: MARKET CONDITIONS — RECOMMENDATION, FEEDS & AUTO-TRADING
            (Image 1 Bottom Row: Recommendation Gauge | Market Feeds | Auto Pilot)
        ════════════════════════════════════════════════════════════════ */}
        <section id="market-conditions" className="relative z-10 scroll-mt-4" aria-label="Market Conditions">
          <SectionHeader dark={dark}>Market Conditions</SectionHeader>
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
            <ConditionCard title="Market Direction · Technicals" icon={direction.icon} tone={direction.tone} value={direction.text} dark={dark}>
              <SentimentSpeedometer
                sentiment={data?.marketMode.sentiment}
                directionText={direction.text}
                bullCount={bullCount}
                neutralCount={neutralCount}
                bearCount={bearCount}
                dark={dark}
              />
              <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                {TRADABLE_INDICES.map((sym, i) => {
                  const mood = indexMood[i] ? formatSentiment(indexMood[i]!.marketEvidence.regimeSentiment) : null;
                  return (
                    <span
                      key={sym}
                      className={`inline-flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-[0.68rem] font-semibold ${
                        dark
                          ? "border-[#272c38] bg-[#12151c] text-slate-200"
                          : "border-slate-200/90 bg-slate-50 text-slate-700"
                      }`}
                      title={mood?.text ?? "No reading"}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <i className={`inline-block h-1.5 w-1.5 rounded-full ${mood ? DOT_BG[mood.tone] : "bg-slate-400"}`} aria-hidden />
                        {sym}
                      </span>
                      <span className={`text-[0.6rem] font-bold ${mood?.tone === "profit" ? "text-emerald-500" : mood?.tone === "loss" ? "text-rose-500" : "text-amber-500"}`}>
                        {mood ? (mood.tone === "profit" ? "Bull" : mood.tone === "loss" ? "Bear" : "Flat") : "—"}
                      </span>
                    </span>
                  );
                })}
              </div>
            </ConditionCard>

            <ConditionCard
              title="Market Regime"
              icon={Activity}
              tone="primary"
              value={
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>{data ? label(data.marketMode.condition) : "Analyzing"}</span>
                  {data && (
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[0.58rem] font-bold uppercase tracking-wider ${
                        dark
                          ? "border-blue-500/30 bg-blue-500/10 text-blue-400"
                          : "border-blue-200 bg-blue-50 text-blue-700"
                      }`}
                    >
                      {label(data.optionsEnvironment)}
                    </span>
                  )}
                </div>
              }
              dark={dark}
            >
              {data?.marketMode.description && (
                <p className={`m-0 mb-2.5 text-2xs leading-relaxed ${dark ? "text-slate-400" : "text-slate-500"}`}>
                  {data.marketMode.description}
                </p>
              )}
              <div className="grid grid-cols-2 gap-1.5">
                {TRADABLE_INDICES.map((sym, i) => {
                  const mood = indexMood[i];
                  return (
                    <div
                      key={sym}
                      className={`flex flex-col justify-between gap-1 rounded-lg border px-2.5 py-2 text-[0.68rem] ${
                        dark
                          ? "border-[#272c38] bg-[#12151c] text-slate-400"
                          : "border-slate-300/85 bg-[#f4f7fc] text-slate-600"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className={`font-bold ${dark ? "text-blue-400" : "text-blue-700"}`}>{sym}</span>
                        <strong className={`truncate font-bold ${dark ? "text-slate-100" : "text-slate-900"}`}>
                          {mood ? label(mood.marketEvidence.regimeCondition) : "—"}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between text-[0.62rem] tabular-nums">
                        <span>PCR {mood && mood.marketEvidence.putCallRatio !== null ? mood.marketEvidence.putCallRatio.toFixed(2) : "—"}</span>
                        <span>IV {mood && mood.marketEvidence.averageIv !== null ? `${(mood.marketEvidence.averageIv * 100).toFixed(1)}%` : "—"}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </ConditionCard>

            <div
              className={`flex flex-col [&_section]:!m-0 [&_section]:flex [&_section]:flex-1 [&_section]:flex-col [&_section]:justify-start [&_section]:!rounded-[18px] [&_section]:!border [&_section]:!border-l-[3.5px] [&_section]:!p-4 [&_h2]:!text-sm [&_h2]:!font-extrabold [&_button[role='switch']]:!rounded-full [&_button[role='switch']]:!px-4 [&_button[role='switch']]:!py-2 [&_button[role='switch']]:!font-bold [&_button[role='switch']]:!shadow-sm ${
                dark
                  ? "[&_section]:!border-[#272c38]/90 [&_section]:!border-l-blue-500 [&_section]:!bg-[#171b24] [&_section]:!text-slate-100 [&_h2]:!text-white [&_p]:!text-slate-400 [&_section]:!shadow-[0_14px_30px_-16px_rgba(0,0,0,0.85)]"
                  : "[&_section]:!border-slate-300/90 [&_section]:!border-l-blue-600 [&_section]:!bg-white [&_section]:!text-slate-900 [&_h2]:!text-slate-950 [&_p]:!text-slate-600 [&_section]:!shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)]"
              }`}
            >
              <AutoTradingToggle />
            </div>
          </div>
        </section>

        {/* ════════════════════════════════════════════════════════════════
            TERMINAL FOOTER (Image 1 & Image 2 Bottom Bar)
        ════════════════════════════════════════════════════════════════ */}
        <footer
          className={`relative z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-2xs shadow-sm ${
            dark
              ? "border-[#272c38]/90 bg-[#171b24] text-slate-400"
              : "border-slate-300/90 bg-white text-slate-600"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <ShieldAlert size={14} className={dark ? "shrink-0 text-blue-400" : "shrink-0 text-blue-600"} aria-hidden />
            <span>Decision support only — not investment advice. Always review risk before acting on any setup.</span>
          </div>
          <div className="flex items-center gap-4 text-[0.6rem] font-bold uppercase tracking-[0.12em] tabular-nums">
            <span>ALL TIMES IN IST</span>
            <span className={dark ? "text-blue-400" : "text-blue-600"}>MARKET DATA AS OF {asOfLabel}</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
