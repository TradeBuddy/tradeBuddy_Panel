import { WatchStar } from "../components/WatchStar";
import { AiReviewNote } from "../components/AiReviewNote";
import { AutoTradeSignals } from "../features/radar/AutoTradeSignals";
import { BuyButton } from "../components/BuyButton";
import { InfoTip } from "../components/InfoTip";
import { guide, radarStateGuide } from "../features/guide/glossary";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Eye,
  EyeOff,
  Gauge,
  History,
  LayoutGrid,
  Radio,
  RefreshCw,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Table2,
  Target,
  TrendingUp,
  Waves,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { timelineAllSeen } from "../features/radar/signalTimelineSlice";
import { useAppTheme } from "../features/theme/ThemeProvider";
import { useRadarSelection } from "../features/radar/useRadarSelection";
import {
  RADAR_STOCKS_PATH,
  RadarScopeSummary,
} from "../features/radar/StockSelector";
import {
  PAST_CATEGORY_LABEL,
  PastOpportunities,
  defaultPastQuery,
} from "../features/radar/PastOpportunities";
import { SignalPayoffGraph } from "../features/radar/SignalPayoffGraph";
import { ColumnHeader } from "../features/radar/ColumnHeader";
import {
  ColumnPicker,
  useHiddenColumns,
  type PickableColumn,
} from "../features/radar/ColumnPicker";
import {
  DEFAULT_SORT,
  EMPTY_FILTERS,
  EXIT_TYPE_LABEL,
  NO_STRATEGY,
  SIGNAL_LABEL,
  VERDICT_FILTER_LABEL,
  activeChips,
  columnActive,
  exitTypeOf,
  expiryOf,
  loadFilters,
  passesColumnFilters,
  resetColumn,
  saveFilters,
  signalOf,
  sortRows,
  statusOf,
  strategyOf,
  verdictValueOf,
  type ColumnFilters,
  type ColumnKey,
  type ExitType,
  type NoSetupRow,
  type RadarRow,
  type Range,
  type SignalValue,
  type SortColumn,
  type SortState,
  type VerdictValue,
} from "../features/radar/columnFilters";
import { useRadarSummary } from "../features/radar/useRadarSummary";
import { useGetPastOpportunitiesQuery } from "../api/radarApi";
import { isWeakSetup, signalPill, weakReason } from "../utils/setupQuality";
import { reasonLabel } from "../features/radar/reasonLabels";
import {
  LEAN_LABEL,
  VERDICT_LABEL,
  theoreticalMax,
  daysLeft,
  daysLeftText,
  inr,
  istDate,
  istTime,
  leanOf,
  legsText,
  premiumText,
  rewardRatio,
  sortOpportunities,
  againstYourTimeframes,
  timeframeFitText,
  timingOf,
  verdictOf,
  type Verdict,
  edgeHoldText,
} from "../features/radar/radarView";
import { setupDecisionText } from "../utils/timeframeRecommendation";
import { chanceText } from "../utils/holdingOutlook";
import { traderProfileFor } from "../utils/traderProfiles";
import type {
  RadarSelectionDto,
  RadarSummaryDto,
  RankedOpportunityDto,
  ScoreBreakdownDto,
} from "../api/types";
import { TRADABLE_INDICES } from "../constants/watchlist";
import { RISK_ORDER, riskLabel, riskTierForStrategy } from "../utils/risk";
import { ageLabel, isStaleIso } from "../utils/freshness";
import { SocketStatus } from "../components/SocketStatus";
import { OiChainButton } from "../components/OiChainButton";

const label = (value: string) =>
  value
    .split("_")
    .map((word) => word[0] + word.slice(1).toLowerCase())
    .join(" ");
type Bucket = "NIFTY" | "BANKNIFTY" | "FINNIFTY" | "SENSEX" | "STOCKS";

function bucketOf(symbol: string): Bucket {
  return (TRADABLE_INDICES as string[]).includes(symbol)
    ? (symbol as Bucket)
    : "STOCKS";
}

function byEdge(a: RankedOpportunityDto, b: RankedOpportunityDto): number {
  const ea = a.expectedEdge?.edgePerRisk ?? -Infinity;
  const eb = b.expectedEdge?.edgePerRisk ?? -Infinity;
  return ea !== eb ? eb - ea : b.confidenceScore - a.confidenceScore;
}

function bestPerSymbol(
  opportunities: RankedOpportunityDto[],
): RankedOpportunityDto[] {
  const bySymbol = new Map<string, RankedOpportunityDto>();
  const against = againstYourTimeframes;
  const usable = new Set(
    opportunities
      .filter((opp) => !against(opp))
      .map((opp) => opp.underlyingSymbol),
  );
  for (const opp of opportunities)
    if (
      opp.symbolLead &&
      !bySymbol.has(opp.underlyingSymbol) &&
      !(against(opp) && usable.has(opp.underlyingSymbol))
    )
      bySymbol.set(opp.underlyingSymbol, opp);
  for (const opp of sortOpportunities(opportunities, "BEST")) {
    if (against(opp) && usable.has(opp.underlyingSymbol)) continue;
    if (!bySymbol.has(opp.underlyingSymbol))
      bySymbol.set(opp.underlyingSymbol, opp);
  }
  return Array.from(bySymbol.values());
}

function emptyScanReason(
  decisions: Array<{ noTradeCodes?: string[] }>,
  dataStatus?: string,
): string {
  const total = decisions.length;
  const count = (code: string) =>
    decisions.filter((d) => d.noTradeCodes?.includes(code)).length;
  const noHistory = count("INSUFFICIENT_HISTORY");
  const stale = count("DATA_STALE");
  if (total > 0 && noHistory >= total / 2) {
    return `No daily price history on the server for ${noHistory} of ${total} symbols, so the radar can't read a trend and passes on all of them. The server backfills history automatically once a broker connection is active (within ~15 minutes); an admin can also run "npm run sync:candles -- --interval=day --all" on the server.`;
  }
  if (dataStatus === "STALE" || (total > 0 && stale >= total / 2)) {
    return "Market data isn't live right now (feed disconnected or prices too old), so no setup can be qualified. It resumes automatically when fresh prices arrive.";
  }
  if (total === 0)
    return "The radar hasn't completed a scan yet - it runs every few seconds while the market is open.";
  return `All ${total} symbols were evaluated and none passed every check - "no trade" is a valid answer. See "Why no trade" below for each symbol's reason.`;
}

const SHOW_NO_TRADE_KEY = "radar.showNoTrade";
const PAGE_SIZE_KEY = "radar.pageSize";
const PAGE_SIZES = [10, 25, 50, 100] as const;

function readShowNoTrade(): boolean {
  try {
    return localStorage.getItem(SHOW_NO_TRADE_KEY) === "true";
  } catch {
    return false;
  }
}

function readPageSize(): number {
  try {
    const saved = Number(localStorage.getItem(PAGE_SIZE_KEY));
    return (PAGE_SIZES as readonly number[]).includes(saved) ? saved : 25;
  } catch {
    return 25;
  }
}

function remember(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Ignore storage errors when localStorage is unavailable. */
  }
}

export function buyBlockReason(
  opp: Pick<RankedOpportunityDto, "legs" | "status" | "lastRecalculated">,
  market: { isMarketOpen?: boolean; dataStatus?: string } | undefined,
): string | null {
  if (market?.isMarketOpen === false)
    return "Market closed - last evaluation, not executable";
  if (
    market?.dataStatus === "STALE" ||
    opp.status === "STALE" ||
    isStaleIso(opp.lastRecalculated)
  )
    return "Prices are stale - wait for live data";
  if (opp.legs.length === 0) return "No contracts to buy";
  return null;
}

const CURRENT_COLUMNS: PickableColumn[] = [
  { id: "rank", label: "# Rank" },
  { id: "stock", label: "Stock", fixed: true },
  { id: "strategy", label: "Strategy" },
  { id: "verdict", label: "Verdict" },
  { id: "reward", label: "Risk → reward" },
  { id: "maxLoss", label: "Max loss / lot" },
  { id: "profit", label: "Expected profit / lot" },
  { id: "chance", label: "Chance" },
  { id: "expiry", label: "Expiry" },
  { id: "plan", label: "Exit plan" },
  { id: "signal", label: "Signal" },
  { id: "actions", label: "Actions", fixed: true },
];
const CURRENT_COLUMNS_KEY = "tradebuddy.radar.current.hiddenColumns";
type Shows = (id: string) => boolean;

/* ── KPI Mini Curve & Card (Matches DashboardPage Row 1) ─────────────── */
type KpiTone = "profit" | "primary" | "indigo" | "warn";

function KpiMiniCurve({
  color,
  variant,
}: {
  color: string;
  variant: "up" | "steady" | "pulse" | "wave";
}) {
  const uid = useId().replace(/:/g, "");
  const path =
    variant === "up"
      ? "M2 22 L16 19 L28 21 L44 13 L58 15 L74 8 L88 10 L104 4"
      : variant === "steady"
        ? "M2 18 L18 15 L34 16 L50 11 L68 12 L84 9 L104 7"
        : variant === "pulse"
          ? "M2 20 L18 14 L32 19 L48 9 L64 16 L80 6 L104 11"
          : "M2 16 L18 20 L34 11 L52 17 L70 8 L86 13 L104 6";

  return (
    <svg
      viewBox="0 0 108 26"
      className="h-7 w-24 shrink-0 overflow-visible"
      aria-hidden
    >
      <defs>
        <linearGradient id={`${uid}-g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.34" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${path} L104 26 L2 26 Z`} fill={`url(#${uid}-g)`} />
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx="104"
        cy={
          variant === "up"
            ? 4
            : variant === "steady"
              ? 7
              : variant === "pulse"
                ? 11
                : 6
        }
        r="2.5"
        fill={color}
      />
    </svg>
  );
}

function RadarKpiCard({
  label: lbl,
  value,
  sub,
  badge,
  icon: Icon,
  tone,
  curve,
  dark,
  action,
}: {
  label: string;
  value: ReactNode;
  sub: string;
  badge: string;
  icon: LucideIcon;
  tone: KpiTone;
  curve: "up" | "steady" | "pulse" | "wave";
  dark: boolean;
  action?: ReactNode;
}) {
  const stroke =
    tone === "profit"
      ? "#10b981"
      : tone === "warn"
        ? "#f59e0b"
        : tone === "indigo"
          ? "#818cf8"
          : "#2962ff";

  const iconCls = dark
    ? tone === "profit"
      ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
      : tone === "warn"
        ? "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30"
        : tone === "indigo"
          ? "bg-blue-500/15 text-blue-300 ring-1 ring-blue-500/30"
          : "bg-blue-500/15 text-blue-400 ring-1 ring-blue-500/30"
    : tone === "profit"
      ? "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80"
      : tone === "warn"
        ? "bg-amber-50 text-amber-600 ring-1 ring-amber-200/80"
        : tone === "indigo"
          ? "bg-blue-50 text-blue-600 ring-1 ring-blue-200/80"
          : "bg-blue-50 text-blue-700 ring-1 ring-blue-200/80";

  const badgeCls = dark
    ? tone === "profit"
      ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
      : tone === "warn"
        ? "border-amber-500/30 bg-amber-500/15 text-amber-300"
        : tone === "indigo"
          ? "border-blue-500/30 bg-blue-500/15 text-blue-300"
          : "border-blue-500/30 bg-blue-500/15 text-blue-400"
    : tone === "profit"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : tone === "warn"
        ? "border-amber-200 bg-amber-50 text-amber-800"
        : tone === "indigo"
          ? "border-blue-200 bg-blue-50 text-blue-700"
          : "border-blue-200 bg-blue-50 text-blue-700";

  const wash =
    tone === "profit"
      ? "bg-transparent"
      : tone === "warn"
        ? "bg-transparent"
        : tone === "indigo"
          ? "bg-transparent"
          : "bg-transparent";

  return (
    <div
      className={`relative flex flex-col justify-between gap-2 overflow-hidden rounded-[16px] border px-4 py-3.5 transition-all hover:-translate-y-0.5 ${
        dark
          ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.8)] hover:border-[#363d4d]"
          : "border-slate-300/80 bg-white shadow-[0_4px_16px_-10px_rgba(15,23,42,0.12)] hover:border-blue-300"
      }`}
    >
      <div
        className={`pointer-events-none absolute inset-0 ${wash}`}
        aria-hidden
      />
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${iconCls}`}
          >
            <Icon size={13} aria-hidden />
          </span>
          <span
            className={`truncate text-[0.62rem] font-extrabold uppercase tracking-[0.12em] ${dark ? "text-slate-400" : "text-slate-500"}`}
          >
            {lbl}
          </span>
        </div>
        <span
          className={`shrink-0 rounded-full border px-2 py-0.5 text-[0.58rem] font-bold ${badgeCls}`}
        >
          {badge}
        </span>
      </div>

      <div className="relative z-10 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <strong
            className={`block truncate text-xl font-extrabold tracking-tight tabular-nums sm:text-[1.45rem] ${dark ? "text-white" : "text-slate-950"}`}
          >
            {value}
          </strong>
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <span
              className={`truncate text-[0.64rem] ${dark ? "text-slate-400" : "text-slate-500"}`}
            >
              {sub}
            </span>
            {action}
          </div>
        </div>
        <KpiMiniCurve color={stroke} variant={curve} />
      </div>
    </div>
  );
}

/* ── Signal Factor Bars (matching DashboardPage) ─────────────────────── */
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
        dark
          ? "border-[#272c38] bg-[#141820]"
          : "border-slate-300/90 bg-white shadow-sm"
      }`}
    >
      <div className="mb-2 flex items-center justify-between text-[0.62rem] font-bold uppercase tracking-wider">
        <span className={dark ? "text-slate-400" : "text-slate-500"}>
          Signal Factor Bars
        </span>
        <span className="flex items-center gap-2 tabular-nums">
          <span className="inline-flex items-center gap-1 text-emerald-500">
            <i className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />{" "}
            +Edge
          </span>
          <span className="inline-flex items-center gap-1 text-rose-500">
            <i className="inline-block h-1.5 w-1.5 rounded-full bg-rose-500" />{" "}
            -Drag
          </span>
        </span>
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {factors.map((f) => {
          const pct = Math.min(
            100,
            Math.max(12, Math.round((Math.abs(f.val) / maxAbs) * 100)),
          );
          const positive = f.val >= 0;
          const neutral = f.val === 0;
          const barHeight = Math.round((pct / 100) * 26);
          return (
            <div
              key={f.key}
              className="flex flex-col items-center gap-1"
              title={`${f.key}: ${f.val >= 0 ? "+" : ""}${f.val.toFixed(1)}`}
            >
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
              <svg
                viewBox="0 0 24 30"
                className="h-7 w-6 overflow-visible"
                aria-hidden
              >
                <rect
                  x="6"
                  y="2"
                  width="12"
                  height="26"
                  rx="3"
                  fill={dark ? "rgba(30,41,59,0.7)" : "rgba(226,232,240,0.65)"}
                />
                <rect
                  x="6"
                  y={28 - barHeight}
                  width="12"
                  height={barHeight}
                  rx="3"
                  fill={neutral ? "#64748b" : positive ? "#10b981" : "#ef4444"}
                />
              </svg>
              <span
                className={`text-[0.55rem] font-bold uppercase ${dark ? "text-slate-400" : "text-slate-500"}`}
              >
                {f.key}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ── Payoff / Factor Donut (matching DashboardPage) ──────────────────── */
function SetupDonutCard({
  opp,
  dark,
}: {
  opp: RankedOpportunityDto;
  dark: boolean;
}) {
  const finitePayoff =
    !theoreticalMax(opp) &&
    opp.maxLoss !== null &&
    opp.maxProfit !== null &&
    opp.maxLoss > 0 &&
    opp.maxProfit > 0;

  const bd = opp.scoreBreakdown;
  const rawFactors = [
    bd.regimeClarity,
    bd.liquidity,
    bd.ivPositioning,
    bd.vixAdjustment,
    bd.expirySweetSpot,
    bd.riskRewardScore,
    bd.eventRiskPenalty,
    bd.riskLevelAdjustment,
  ];
  const posEdge = Math.max(
    1,
    rawFactors.filter((v) => v > 0).reduce((a, b) => a + b, 0),
  );
  const negDrag = Math.abs(
    rawFactors.filter((v) => v < 0).reduce((a, b) => a + b, 0),
  );

  const primaryVal = finitePayoff ? opp.maxProfit! : posEdge;
  const secondaryVal = finitePayoff ? opp.maxLoss! : negDrag;
  const total = Math.max(1, primaryVal + secondaryVal);
  const primaryPct = Math.round((primaryVal / total) * 100);
  const secondaryPct = 100 - primaryPct;

  const r = 30;
  const c = 2 * Math.PI * r;
  const primaryArc = (primaryPct / 100) * c;
  const secondaryArc = c - primaryArc;

  return (
    <div
      className={`rounded-xl border p-3.5 ${
        dark ? "border-[#272c38] bg-[#141820]" : "border-slate-200/90 bg-white"
      }`}
    >
      <div className="mb-2 flex items-center justify-between">
        <span
          className={`text-[0.6rem] font-extrabold uppercase tracking-[0.13em] ${dark ? "text-slate-400" : "text-slate-500"}`}
        >
          {finitePayoff ? "Payoff Breakdown" : "Factor Balance"}
        </span>
        <span
          className={`text-[0.6rem] font-bold tabular-nums ${dark ? "text-blue-400" : "text-blue-600"}`}
        >
          {finitePayoff
            ? (rewardRatio(opp) ?? "Defined")
            : `Fit ${Math.round(opp.confidenceScore)}`}
        </span>
      </div>

      <div className="flex items-center gap-3.5">
        <div className="relative flex h-[76px] w-[76px] shrink-0 items-center justify-center">
          <svg
            viewBox="0 0 78 78"
            className="h-full w-full -rotate-90"
            aria-hidden
          >
            <circle
              cx="39"
              cy="39"
              r={r}
              fill="none"
              stroke={dark ? "rgba(30,41,59,0.8)" : "rgba(226,232,240,0.8)"}
              strokeWidth="9"
            />
            {secondaryArc > 0 && (
              <circle
                cx="39"
                cy="39"
                r={r}
                fill="none"
                stroke="#ef4444"
                strokeWidth="9"
                strokeDasharray={`${secondaryArc} ${c}`}
                strokeDashoffset={-primaryArc}
              />
            )}
            <circle
              cx="39"
              cy="39"
              r={r}
              fill="none"
              stroke="#10b981"
              strokeWidth="9"
              strokeDasharray={`${primaryArc} ${c}`}
              strokeLinecap="round"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span
              className={`text-[0.52rem] font-bold uppercase ${dark ? "text-slate-400" : "text-slate-500"}`}
            >
              {finitePayoff ? "Reward" : "Edge"}
            </span>
            <strong
              className={`text-xs font-extrabold tabular-nums ${dark ? "text-white" : "text-slate-900"}`}
            >
              {primaryPct}%
            </strong>
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-1 text-[0.66rem]">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-500">
              <i className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden />
              {finitePayoff ? "Reward" : "+Edge"}
            </span>
            <strong
              className={`font-mono font-bold tabular-nums ${dark ? "text-slate-100" : "text-slate-800"}`}
            >
              {primaryPct}%
            </strong>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-rose-500">
              <i className="h-2 w-2 rounded-full bg-rose-500" aria-hidden />
              {finitePayoff ? "Risk" : "-Drag"}
            </span>
            <strong
              className={`font-mono font-bold tabular-nums ${dark ? "text-slate-100" : "text-slate-800"}`}
            >
              {secondaryPct}%
            </strong>
          </div>
          {opp.probabilityOfProfit !== null &&
            opp.probabilityOfProfit !== undefined && (
              <div
                className={`mt-0.5 flex items-center justify-between border-t pt-1 text-[0.6rem] ${dark ? "border-[#272c38] text-slate-400" : "border-slate-200 text-slate-500"}`}
              >
                <span>PoP</span>
                <strong
                  className={`tabular-nums ${dark ? "text-blue-400" : "text-blue-700"}`}
                >
                  {Math.round(opp.probabilityOfProfit)}%
                </strong>
              </div>
            )}
        </div>
      </div>
    </div>
  );
}

function CardActions({
  symbol,
  detail,
  children,
  blockReason,
  dark,
}: {
  symbol: string;
  detail: string;
  children?: ReactNode;
  blockReason?: string | null;
  dark: boolean;
}) {
  return (
    <div className="flex flex-col items-end gap-1">
      <div
        className={`inline-flex items-center gap-1 rounded-xl border px-1.5 py-1 [&_.row-action]:!opacity-100 [&_.row-action]:!border ${
          dark
            ? "border-[#272c38] bg-[#12151c] [&_.row-action]:!border-[#272c38] [&_.row-action]:!bg-[#1b202b] [&_.row-action]:!text-slate-300 [&_.row-action:hover:not(:disabled)]:!border-blue-400/60 [&_.row-action:hover:not(:disabled)]:!text-blue-400"
            : "border-slate-200/95 bg-slate-50/90 [&_.row-action]:!border-slate-200 [&_.row-action]:!bg-white [&_.row-action]:!text-slate-600 [&_.row-action:hover:not(:disabled)]:!border-blue-300 [&_.row-action:hover:not(:disabled)]:!text-blue-700"
        }`}
      >
        {children}
        <OiChainButton symbol={symbol} variant="icon" />
        <Link
          className="row-action"
          to={detail}
          aria-label={`View ${symbol} details`}
          title="Details"
        >
          <ArrowUpRight size={14} />
        </Link>
      </div>
      {blockReason && (
        <span
          className={`text-[0.6rem] font-medium text-right max-w-[190px] ${dark ? "text-slate-400" : "text-slate-500"}`}
        >
          {blockReason}
        </span>
      )}
    </div>
  );
}

function NoSetupCard({
  row,
  dark,
}: {
  row: NoSetupRow;
  shows: Shows;
  dark: boolean;
}) {
  const detail = `/opportunity/${row.symbol}/best`;
  const chip = row.codes[0] ? reasonLabel(row.codes[0]) : "No setup";
  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs ${
        dark
          ? "border-[#272c38]/90 bg-[#171b24] text-slate-200"
          : "border-slate-200 bg-white text-slate-800"
      }`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <Link
          to={detail}
          className={`shrink-0 font-extrabold no-underline ${dark ? "text-white hover:text-blue-400" : "text-slate-900 hover:text-blue-700"}`}
        >
          {row.symbol}
        </Link>
        <span className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[0.62rem] font-semibold ${dark ? "border-[#363d4d] bg-[#12151c] text-slate-300" : "border-slate-200 bg-slate-50 text-slate-600"}`}>
          {chip}
        </span>
        <span className={`truncate text-[0.7rem] ${dark ? "text-slate-400" : "text-slate-500"}`} title={row.reason}>
          {row.reason}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <WatchStar symbol={row.symbol} />
        <Link
          to={detail}
          className={`text-[0.68rem] font-bold no-underline ${dark ? "text-blue-400" : "text-blue-600"}`}
        >
          View →
        </Link>
      </div>
    </div>
  );
}

const VERDICT_STYLE_LIGHT: Record<Verdict, string> = {
  BEST: "bg-emerald-100 text-emerald-800 border-emerald-300",
  GOOD: "bg-emerald-50 text-emerald-700 border-emerald-200",
  WEAK: "bg-rose-50 text-rose-700 border-rose-200",
};

const VERDICT_STYLE_DARK: Record<Verdict, string> = {
  BEST: "bg-emerald-500/20 text-emerald-200 border-emerald-400/50 shadow-sm",
  GOOD: "bg-emerald-500/15 text-emerald-300 border-emerald-500/45",
  WEAK: "bg-rose-500/15 text-rose-300 border-rose-500/45",
};

const CARD_LEFT_BAR: Record<Verdict, string> = {
  BEST: "border-l-[3.5px] border-l-emerald-400",
  GOOD: "border-l-[3.5px] border-l-emerald-500",
  WEAK: "border-l-[3.5px] border-l-rose-500",
};

const CARD_TOP_BAR: Record<Verdict, string> = {
  BEST: "bg-[#2962ff]",
  GOOD: "bg-gradient-to-r from-emerald-500 via-teal-400 to-blue-500",
  WEAK: "bg-gradient-to-r from-rose-500 via-amber-400 to-transparent",
};

const CARD_CORNER_WASH: Record<Verdict, string> = {
  BEST: "bg-transparent",
  GOOD: "bg-transparent",
  WEAK: "bg-transparent",
};

function signalPillClasses(pillClassName: string, dark: boolean): string {
  const c = pillClassName.toLowerCase();
  if (
    c === "ready" ||
    c === "qualified" ||
    c === "strengthening" ||
    c === "active"
  ) {
    return dark
      ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
      : "border-emerald-200 bg-emerald-50 text-emerald-700";
  }
  if (
    c === "watch" ||
    c === "emerging" ||
    c === "wait_confirmation" ||
    c === "recalculate"
  ) {
    return dark
      ? "border-amber-500/45 bg-amber-500/15 text-amber-300"
      : "border-amber-200 bg-amber-50 text-amber-800";
  }
  if (
    c === "weak_setup" ||
    c === "weakening" ||
    c === "decaying" ||
    c === "invalidated" ||
    c === "expired" ||
    c === "sell"
  ) {
    return dark
      ? "border-rose-500/45 bg-rose-500/15 text-rose-300"
      : "border-rose-200 bg-rose-50 text-rose-700";
  }
  return dark
    ? "border-[#363d4d] bg-slate-800/80 text-slate-300"
    : "border-slate-200 bg-slate-100 text-slate-600";
}

export function VerdictChip({ opp }: { opp: RankedOpportunityDto }) {
  const { dark } = useAppTheme();
  const { verdict, why } = verdictOf(opp);
  const title = opp.grade
    ? [
        opp.grade.summary,
        ...opp.grade.factors.map(
          (f) => `${f.name}: ${label(f.level)} - ${f.detail}`,
        ),
        opp.grade.cap ? `Capped: ${opp.grade.cap}` : "",
      ]
        .filter(Boolean)
        .join("\n")
    : why;
  return (
    <span className="inline-flex items-center gap-1">
      <span
        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-2xs font-bold ${
          dark ? VERDICT_STYLE_DARK[verdict] : VERDICT_STYLE_LIGHT[verdict]
        }`}
        title={title}
        aria-label={`${VERDICT_LABEL[verdict]} setup. ${why}`}
      >
        {VERDICT_LABEL[verdict]}
      </span>
      <InfoTip entry={guide("radar", verdict)} />
    </span>
  );
}

export function notReadyNote(
  opp: Pick<
    RankedOpportunityDto,
    "status" | "recommendationState" | "heldBack"
  >,
): string | undefined {
  if (
    opp.status === "READY" &&
    (opp.recommendationState ?? "QUALIFIED") === "QUALIFIED"
  )
    return undefined;
  const held = opp.heldBack?.[0];
  return `The radar shows it as ${label(opp.recommendationState ?? opp.status)}, not Ready - it hasn't passed every entry check${held ? ` (${held})` : ""}.`;
}

function SetupCard({
  opp,
  rank,
  blockReason,
  shows,
  dark,
  fullSpan = false,
}: {
  opp: RankedOpportunityDto;
  rank: number;
  blockReason: string | null;
  shows: Shows;
  dark: boolean;
  fullSpan?: boolean;
}) {
  const { verdict, why } = verdictOf(opp);
  const timing = timingOf(opp);
  const weak = isWeakSetup(opp);
  const pill = signalPill(opp.recommendationState ?? opp.status, weak, label);
  const days = daysLeft(opp.expiry);
  const ratio = rewardRatio(opp);
  const lean = leanOf(opp.strategy);
  const fit =
    setupDecisionText(
      opp.multiTimeframe,
      (type) => traderProfileFor(type)?.title ?? type,
    ) ?? timeframeFitText(opp.timeframeSignal);
  const detail = `/opportunity/${opp.underlyingSymbol}/${opp.strategy}`;
  const chance = chanceText(opp);
  const [showAnalysis, setShowAnalysis] = useState(fullSpan);
  const showTelemetry =
    shows("reward") ||
    shows("maxLoss") ||
    shows("profit") ||
    shows("chance") ||
    shows("expiry") ||
    shows("plan");

  const tileBase = dark
    ? "rounded-xl border border-[#272c38]/90 bg-[#12151c] px-2.5 py-2"
    : "rounded-xl border border-slate-200/90 bg-slate-50/80 px-2.5 py-2";

  return (
    <article
      className={`group relative flex h-full flex-col justify-between overflow-hidden rounded-[16px] border ${CARD_LEFT_BAR[verdict]} transition-all hover:-translate-y-px ${
        fullSpan ? "lg:col-span-2" : ""
      } ${
        dark
          ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_12px_28px_-14px_rgba(0,0,0,0.9)] hover:border-[#363d4d]"
          : "border-slate-300/80 bg-white shadow-[0_1px_2px_rgba(9,14,26,0.04),0_12px_28px_-14px_rgba(15,23,42,0.1)] hover:border-blue-300/90"
      }`}
    >
      <div
        className={`h-[3px] w-full shrink-0 ${CARD_TOP_BAR[verdict]}`}
        aria-hidden
      />
      <div
        className={`pointer-events-none absolute inset-0 ${CARD_CORNER_WASH[verdict]}`}
        aria-hidden
      />

      <div className="relative z-10 flex flex-1 flex-col justify-between gap-2.5 p-3.5">
        {/* ── Header Row: Identity & Status / Actions ── */}
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            {shows("rank") && (
              <span
                className={`inline-flex h-6 min-w-[26px] shrink-0 items-center justify-center rounded-[8px] px-1.5 text-[0.7rem] font-extrabold tabular-nums ${
                  rank === 1
                    ? "bg-gradient-to-br from-emerald-500 to-blue-500 text-slate-950 shadow-[0_4px_10px_-2px_rgba(16,185,129,0.45)]"
                    : dark
                      ? "border border-[#363d4d] bg-[#1f2533] text-slate-300"
                      : "bg-slate-100 text-slate-600"
                }`}
              >
                {rank}
              </span>
            )}

            <span
              className={`inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] border text-[0.72rem] font-extrabold ${
                dark
                  ? "border-blue-500/35 bg-blue-500/15 text-blue-400"
                  : "border-blue-200 bg-blue-50 text-blue-700"
              }`}
            >
              {opp.underlyingSymbol.slice(0, 2)}
            </span>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <Link
                  to={detail}
                  className={`text-[0.95rem] font-extrabold tracking-tight no-underline ${
                    dark
                      ? "text-white hover:text-blue-400"
                      : "text-slate-900 hover:text-blue-700"
                  }`}
                >
                  {opp.underlyingSymbol}
                </Link>
                {timing.fresh && (
                  <span
                    className={`inline-flex rounded-full border px-1.5 py-0.5 text-[0.55rem] font-extrabold uppercase ${
                      dark
                        ? "border-blue-500/35 bg-blue-500/15 text-blue-400"
                        : "border-blue-200 bg-blue-50 text-blue-700"
                    }`}
                  >
                    New
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`text-[0.64rem] font-bold ${
                    lean === "BULLISH"
                      ? dark
                        ? "text-emerald-400"
                        : "text-emerald-700"
                      : lean === "BEARISH"
                        ? dark
                          ? "text-rose-400"
                          : "text-rose-700"
                        : dark
                          ? "text-slate-400"
                          : "text-slate-600"
                  }`}
                >
                  {LEAN_LABEL[lean]} view
                </span>
                {opp.bestFit && (
                  <span className={`text-[0.6rem] font-bold ${dark ? "text-emerald-300" : "text-emerald-700"}`} title={opp.bestFit.detail}>
                    · {opp.bestFit.label} · {opp.bestFit.exit}
                  </span>
                )}
                {opp.shortTermOnly && (
                  <span
                    className={`text-[0.6rem] font-semibold ${dark ? "text-amber-400" : "text-amber-700"}`}
                    title="The daily trend points the other way; the short-term read is confident in this direction. Offered to same-day traders only - close it the same day."
                  >
                    · Same-day only
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {shows("verdict") && <VerdictChip opp={opp} />}
            {shows("signal") && (
              <span className="inline-flex items-center">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-2xs font-extrabold tracking-wide ${signalPillClasses(pill.className, dark)}`}
                  title={[
                    opp.decision ? `Decision: ${label(opp.decision)}` : null,
                    ...(opp.heldBack ?? []).map((line) => `Held back: ${line}`),
                    opp.invalidationConditions?.[0]
                      ? `Invalidates if: ${opp.invalidationConditions.find((line) => line.startsWith("Spot breaks")) ?? opp.invalidationConditions[0]}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join("\n")}
                >
                  <i
                    className="h-1.5 w-1.5 rounded-full bg-current"
                    aria-hidden
                  />
                  {pill.text}
                </span>
                <InfoTip
                  className="ml-1"
                  entry={
                    pill.className === "weak_setup"
                      ? guide("radar", "LOW_GRADE")
                      : radarStateGuide(opp.recommendationState ?? opp.status)
                  }
                />
              </span>
            )}
            <CardActions
              symbol={opp.underlyingSymbol}
              detail={detail}
              blockReason={blockReason}
              dark={dark}
            >
              <BuyButton
                symbol={opp.underlyingSymbol}
                strategy={opp.strategy}
                legs={opp.legs}
                entryPerUnit={opp.exitPlan?.entryPerUnit}
                maxLossPerLot={opp.maxLoss}
                weakNote={weak ? weakReason(opp, inr) : undefined}
                notReadyNote={notReadyNote(opp)}
                disabled={blockReason !== null}
                disabledReason={blockReason ?? undefined}
              />
              <WatchStar
                symbol={opp.underlyingSymbol}
                opp={opp}
                weakNote={weak ? weakReason(opp, inr) : undefined}
              />
            </CardActions>
          </div>
        </div>

        {/* ── Simple Primary Decision Strip (Answers What / Worth Considering / Why / Risk vs Reward) ── */}
        <div
          className={`flex flex-col gap-2.5 rounded-xl border p-3.5 ${
            dark
              ? "border-[#272c38]/90 bg-[#12151c]"
              : "border-slate-200/90 bg-slate-50/80"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              to={detail}
              className={`text-sm font-extrabold no-underline ${
                dark
                  ? "text-white hover:text-blue-400"
                  : "text-slate-950 hover:text-blue-700"
              }`}
            >
              {label(opp.strategy)}
            </Link>
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
              <span className={dark ? "text-slate-300" : "text-slate-600"}>
                {VERDICT_LABEL[verdict]}
              </span>
              <span className="opacity-40">·</span>
              <span className={dark ? "text-slate-200" : "text-slate-800"}>
                {pill.text}
              </span>
            </div>
          </div>

          {/* Plain-language Why */}
          <p
            className={`m-0 text-xs leading-relaxed ${dark ? "text-slate-300" : "text-slate-700"}`}
          >
            {opp.heldBack?.[0] ? opp.heldBack[0] : why}
          </p>
          {!opp.heldBack?.[0]?.startsWith("AI check") && <AiReviewNote review={opp.aiReview} />}

          {/* Clean 2-Metric Risk vs Potential Reward Bar */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div
              className={`rounded-lg border px-2.5 py-2 ${dark ? "border-rose-500/25 bg-rose-500/10" : "border-rose-200 bg-rose-50/70"}`}
            >
              <span
                className={`block text-xs font-semibold ${dark ? "text-slate-300" : "text-slate-600"}`}
              >
                Risk (max loss)
              </span>
              <strong
                className={`mt-0.5 block text-sm font-extrabold tabular-nums ${dark ? "text-rose-300" : "text-rose-700"}`}
              >
                {inr(opp.maxLoss)}
              </strong>
            </div>
            <div
              className={`rounded-lg border px-2.5 py-2 ${dark ? "border-emerald-500/25 bg-emerald-500/10" : "border-emerald-200 bg-emerald-50/70"}`}
            >
              <span
                className={`flex items-center gap-1 text-xs font-semibold ${dark ? "text-slate-300" : "text-slate-600"}`}
              >
                Potential reward
                {theoreticalMax(opp) && (
                  <InfoTip entry={guide("radar", "MAX_PROFIT")} />
                )}
              </span>
              <strong
                className={`mt-0.5 block text-sm font-extrabold tabular-nums ${dark ? "text-emerald-300" : "text-emerald-700"}`}
              >
                {theoreticalMax(opp) ? "Open-ended" : inr(opp.maxProfit)}
              </strong>
            </div>
          </div>

          {/* Primary Next Actions + Expand Analysis Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={detail}
                className="inline-flex items-center gap-1 rounded-xl bg-[#2962ff] px-3 py-1.5 text-xs font-extrabold text-white no-underline hover:bg-blue-700"
              >
                View setup <ArrowRight size={12} aria-hidden />
              </Link>
              {opp.legs.length > 0 && (
                <span
                  className={`text-xs font-medium ${dark ? "text-slate-400" : "text-slate-600"}`}
                >
                  {opp.legs
                    .map((l) =>
                      l.optionType === "EQ"
                        ? "Shares"
                        : `${l.strike}${l.optionType}`,
                    )
                    .join(" / ")}
                </span>
              )}
            </div>

            <button
              type="button"
              aria-expanded={showAnalysis}
              onClick={() => setShowAnalysis((open) => !open)}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors ${
                dark
                  ? "border-[#363d4d] bg-[#171b24] text-slate-200 hover:border-blue-500/50 hover:text-blue-400"
                  : "border-slate-200 bg-white text-slate-700 hover:border-blue-400 hover:text-blue-700"
              }`}
            >
              {showAnalysis ? (
                <>
                  Hide analysis <ChevronUp size={13} aria-hidden />
                </>
              ) : (
                <>
                  Show analysis <ChevronDown size={13} aria-hidden />
                </>
              )}
            </button>
          </div>
        </div>

        {/* ── Expandable Detailed Technical Analysis Section ── */}
        {showAnalysis && (
          <div
            className={
              fullSpan
                ? "grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1.45fr)_minmax(290px,0.9fr)]"
                : "flex flex-col gap-2.5"
            }
          >
            <div className="flex min-w-0 flex-col gap-2.5">
              {shows("strategy") && (
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                    dark
                      ? "border-[#272c38]/90 bg-[#12151c]"
                      : "border-slate-200/90 bg-slate-50/75"
                  }`}
                >
                  <div
                    className="flex min-w-0 flex-wrap items-center gap-1.5"
                    aria-label={legsText(opp)}
                  >
                    {opp.legs.map((leg, i) => (
                      <span
                        key={i}
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-xs font-semibold ${
                          dark
                            ? "border-[#272c38] bg-[#171b24] text-slate-200"
                            : "border-slate-200/90 bg-white text-slate-800"
                        }`}
                      >
                        <span
                          className={`rounded px-1 text-[11px] font-extrabold ${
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
                        <span className="tabular-nums">
                          {leg.optionType === "EQ"
                            ? "shares"
                            : `${leg.strike} ${leg.optionType}`}
                        </span>
                      </span>
                    ))}
                  </div>
                  <span
                    className={`flex items-center gap-1 text-xs font-medium tabular-nums ${dark ? "text-slate-400" : "text-slate-600"}`}
                  >
                    {premiumText(opp.netPremium)} per lot
                    {opp.marginRequired
                      ? ` · margin ~${inr(opp.marginRequired)}`
                      : ""}
                    <InfoTip entry={guide("radar", "MARGIN_REQUIRED")} />
                  </span>
                </div>
              )}

              {/* ── Visual Payoff & Buy/Sell Signal Graph ── */}
              <SignalPayoffGraph
                strategy={opp.strategy}
                lean={lean}
                legs={opp.legs}
                maxProfit={opp.maxProfit}
                maxLoss={opp.maxLoss}
                netPremium={opp.netPremium}
                chancePct={chance?.value ?? opp.probabilityOfProfit ?? null}
                breakevens={opp.breakevens}
                statusTone={
                  verdict === "WEAK"
                    ? "weak"
                    : pill.className === "ready"
                      ? "ready"
                      : pill.className === "watch"
                        ? "watch"
                        : "neutral"
                }
                dark={dark}
              />

              {/* ── 3x2 Bento Telemetry Pods ── */}
              {showTelemetry && (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {shows("reward") && (
                    <div className={tileBase}>
                      <span
                        className={`flex items-center gap-1 text-xs font-bold ${dark ? "text-slate-400" : "text-slate-600"}`}
                      >
                        Risk to reward
                        <InfoTip entry={guide("radar", "BREAKEVEN")} />
                      </span>
                      <strong
                        className={`mt-0.5 block text-sm font-extrabold tabular-nums ${dark ? "text-white" : "text-slate-900"}`}
                      >
                        {ratio ?? "—"}
                      </strong>
                      <span
                        className={`block truncate text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}
                      >
                        {opp.breakevens.length > 0
                          ? `Breakeven ${opp.breakevens.map((b) => Math.round(b)).join("/")}`
                          : theoreticalMax(opp)
                            ? "Uncapped upside"
                            : `Max ${inr(opp.maxProfit)}`}
                      </span>
                    </div>
                  )}

                  {shows("maxLoss") && (
                    <div
                      className={`rounded-xl border px-2.5 py-2 ${
                        dark
                          ? "border-rose-500/25 bg-rose-500/[0.06]"
                          : "border-rose-300/80 bg-rose-50/80"
                      }`}
                    >
                      <span
                        className={`block text-xs font-bold ${dark ? "text-slate-400" : "text-slate-600"}`}
                      >
                        Max loss / lot
                      </span>
                      <strong
                        className={`mt-0.5 block text-sm font-extrabold tabular-nums ${dark ? "text-rose-300" : "text-rose-700"}`}
                      >
                        {inr(opp.maxLoss)}
                      </strong>
                      <span
                        className={`block truncate text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}
                      >
                        after estimated costs
                      </span>
                    </div>
                  )}

                  {shows("profit") && (
                    <div
                      className={`rounded-xl border px-2.5 py-2 ${
                        dark
                          ? "border-emerald-500/25 bg-emerald-500/[0.06]"
                          : "border-emerald-300/80 bg-emerald-50/80"
                      }`}
                    >
                      <span
                        className={`flex items-center gap-1 text-xs font-bold ${dark ? "text-slate-400" : "text-slate-600"}`}
                      >
                        Expected edge
                        <InfoTip entry={guide("radar", "EXPECTED_EDGE")} />
                      </span>
                      {opp.expectedEdge ? (
                        <>
                          <strong
                            className={`mt-0.5 block text-sm font-extrabold tabular-nums ${
                              opp.expectedEdge.netEdge > 0
                                ? dark
                                  ? "text-emerald-300"
                                  : "text-emerald-700"
                                : dark
                                  ? "text-rose-300"
                                  : "text-rose-700"
                            }`}
                          >
                            {opp.expectedEdge.netEdge > 0 ? "+" : ""}
                            {inr(opp.expectedEdge.netEdge)}
                          </strong>
                          <span
                            className={`block truncate text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}
                            title="Expected P&L after costs under the forecast - a model estimate, not a promise"
                          >
                            {(opp.expectedEdge.edgePerRisk * 100).toFixed(1)}%
                            of risk · {edgeHoldText(opp.expectedEdge)}
                          </span>
                        </>
                      ) : (
                        <span className="mt-0.5 block text-xs font-semibold text-slate-500">
                          —
                        </span>
                      )}
                    </div>
                  )}

                  {shows("chance") && (
                    <div className={tileBase} title={chance?.title}>
                      <span
                        className={`block text-xs font-bold ${dark ? "text-slate-400" : "text-slate-600"}`}
                      >
                        Chance
                      </span>
                      {chance ? (
                        <>
                          <strong
                            className={`mt-0.5 block text-sm font-extrabold tabular-nums ${dark ? "text-white" : "text-slate-900"}`}
                          >
                            {chance.value}%
                          </strong>
                          <span
                            className={`block truncate text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}
                          >
                            {chance.label.startsWith("chance of profit · ")
                              ? chance.label.slice("chance of profit · ".length)
                              : "to expiry"}
                          </span>
                        </>
                      ) : (
                        <span className="mt-0.5 block text-xs font-semibold text-slate-500">
                          —
                        </span>
                      )}
                    </div>
                  )}

                  {shows("expiry") && (
                    <div className={tileBase}>
                      <span
                        className={`block text-xs font-bold ${dark ? "text-slate-400" : "text-slate-600"}`}
                      >
                        Expiry
                      </span>
                      <strong
                        className={`mt-0.5 block text-sm font-extrabold tabular-nums ${dark ? "text-white" : "text-slate-900"}`}
                      >
                        {opp.expiry ? istDate(opp.expiry) : "—"}
                      </strong>
                      {days !== null && (
                        <span
                          className={`block truncate text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}
                        >
                          {daysLeftText(days)}
                        </span>
                      )}
                    </div>
                  )}

                  {shows("plan") && (
                    <div className={tileBase}>
                      <span
                        className={`block text-xs font-bold ${dark ? "text-slate-400" : "text-slate-600"}`}
                      >
                        Exit plan
                      </span>
                      {opp.exitPlan ? (
                        <div
                          className={`mt-0.5 text-xs leading-snug ${dark ? "text-slate-300" : "text-slate-600"}`}
                        >
                          <span
                            className={`font-bold tabular-nums ${dark ? "text-emerald-300" : "text-emerald-700"}`}
                          >
                            +{inr(opp.exitPlan.targetPnl)}
                          </span>
                          {" · "}
                          <span
                            className={`font-bold tabular-nums ${dark ? "text-rose-300" : "text-rose-700"}`}
                          >
                            {inr(opp.exitPlan.stopPnl)}
                          </span>
                          {opp.exitPlan.timeStopAt && (
                            <span
                              className={`block truncate text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}
                              title={opp.exitPlan.timeStopRule}
                            >
                              {opp.exitPlan.timeStopHard
                                ? `Close ${istTime(opp.exitPlan.timeStopAt)}, ${istDate(opp.exitPlan.timeStopAt)}`
                                : `Exit by ${istDate(opp.exitPlan.timeStopAt)}`}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="mt-0.5 block text-xs font-semibold text-slate-500">
                          —
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {fullSpan && (
              <div className="flex min-w-0 flex-col justify-between gap-2.5">
                <SetupDonutCard opp={opp} dark={dark} />
                <SignalBreakdownBars
                  breakdown={opp.scoreBreakdown}
                  dark={dark}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Bottom Intelligence & Freshness Footer (Visible when analysis open, or compact age cue) ── */}
      {showAnalysis && (shows("verdict") || shows("signal")) && (
        <div
          className={`relative z-10 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t px-3.5 py-2.5 text-xs ${
            dark
              ? "border-[#272c38]/90 bg-[#141820]"
              : "border-slate-300/85 bg-[#f4f7fc]"
          }`}
        >
          {shows("verdict") && (
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                  dark
                    ? "border-blue-500/30 bg-blue-500/15 text-blue-400"
                    : "border-blue-200/80 bg-blue-50/75 text-blue-800"
                }`}
                title="How well the strategy suits the current market - a ranking, not a probability"
              >
                Model fit {opp.confidenceScore}
                <InfoTip entry={guide("radar", "CONFIDENCE")} />
              </span>
              {fit && (
                <span
                  className={`inline-flex items-center font-semibold ${
                    fit.tone === "good"
                      ? dark
                        ? "text-emerald-300"
                        : "text-emerald-700"
                      : fit.tone === "bad"
                        ? dark
                          ? "text-rose-300"
                          : "text-rose-700"
                        : dark
                          ? "text-slate-300"
                          : "text-slate-600"
                  }`}
                  title={fit.title}
                >
                  {fit.text}
                  <InfoTip
                    className="ml-1"
                    entry={guide("radar", "TIMEFRAME_SIGNAL")}
                  />
                </span>
              )}
              {opp.cluster && !opp.cluster.leader && (
                <span
                  className={dark ? "text-slate-400" : "text-slate-500"}
                  title="These setups win or lose together on the same market move - taking several multiplies one bet, it doesn't spread the risk."
                >
                  Same bet ({opp.cluster.size}{" "}
                  {lean === "BEARISH"
                    ? "bearish"
                    : lean === "BULLISH"
                      ? "bullish"
                      : "similar"}{" "}
                  move together)
                </span>
              )}
            </div>
          )}

          {shows("signal") && (
            <div
              className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs shrink-0 ${dark ? "text-slate-400" : "text-slate-500"}`}
            >
              {timing.since && (
                <span
                  className={`font-semibold ${dark ? "text-slate-200" : "text-slate-700"}`}
                >
                  {timing.since}
                </span>
              )}
              {timing.status && <span>{timing.status}</span>}
              <span
                className={
                  isStaleIso(opp.lastRecalculated)
                    ? dark
                      ? "font-bold text-rose-400"
                      : "font-bold text-rose-700"
                    : ""
                }
              >
                updated {ageLabel(opp.lastRecalculated)}
              </span>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

type RadarSettings = {
  minConfidence: number;
  maxRisk: (typeof RISK_ORDER)[number];
  preferredMarkets: Bucket[];
};

function scopeToSettings(
  opportunities: RankedOpportunityDto[],
  settings: RadarSettings,
  picked?: (symbol: string) => boolean,
) {
  const maxRiskIndex = RISK_ORDER.indexOf(settings.maxRisk);
  const restricted = settings.preferredMarkets.length > 0;
  const scoped = bestPerSymbol(opportunities).map((opp) => ({
    opp,
    bucket: bucketOf(opp.underlyingSymbol),
    tier: riskTierForStrategy(opp.strategy),
  }));
  const finalRows = scoped
    .filter(({ opp }) => opp.confidenceScore >= settings.minConfidence)
    .filter(({ tier }) => RISK_ORDER.indexOf(tier) <= maxRiskIndex)
    .filter(
      ({ opp, bucket }) =>
        !restricted ||
        settings.preferredMarkets.includes(bucket) ||
        Boolean(picked?.(opp.underlyingSymbol)),
    )
    .sort((a, b) => byEdge(a.opp, b.opp))
    .map(({ opp, tier }) => ({ opp, tier }));
  return { scoped, finalRows };
}

export function radarTopPick(
  opportunities: RankedOpportunityDto[],
  settings: RadarSettings,
): RankedOpportunityDto | undefined {
  return sortOpportunities(
    scopeToSettings(opportunities, settings).finalRows.map(({ opp }) => opp),
    "BEST",
  )[0];
}

type View = "CURRENT" | "PAST";

/** Compact 5-tile Dashboard telemetry strip — market mood, VIX, options climate, event risk, and coverage. */
function MarketStrip({
  data,
  setups,
  dark,
}: {
  data: RadarSummaryDto;
  setups: number;
  dark: boolean;
}) {
  const sentiment = data.marketMode?.sentiment ?? "";
  const isBull = sentiment === "BULLISH";
  const isBear = sentiment === "BEARISH";
  const vix = data.indiaVix;
  const event = data.majorEventRisk;

  const tileBase = `flex items-center gap-2.5 min-w-0 rounded-[14px] border px-3 py-2.5 transition-colors ${
    dark
      ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_8px_20px_-14px_rgba(0,0,0,0.8)] hover:border-[#363d4d]"
      : "border-slate-200/90 bg-white shadow-sm hover:border-slate-300"
  }`;

  return (
    <section
      className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
      aria-label="Market right now"
    >
      {/* 1. Market mood */}
      <div className={tileBase}>
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
            isBull
              ? dark
                ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                : "border-emerald-200 bg-emerald-50 text-emerald-700"
              : isBear
                ? dark
                  ? "border-rose-500/35 bg-rose-500/15 text-rose-300"
                  : "border-rose-200 bg-rose-50 text-rose-700"
                : dark
                  ? "border-blue-500/35 bg-blue-500/15 text-blue-400"
                  : "border-blue-200 bg-blue-50 text-blue-700"
          }`}
        >
          <Activity size={14} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <span
            className={`block text-[0.56rem] font-extrabold uppercase tracking-[0.12em] ${dark ? "text-slate-400" : "text-slate-500"}`}
          >
            Market mood
          </span>
          <strong
            className={`mt-0.5 block truncate text-xs font-extrabold ${dark ? "text-slate-100" : "text-slate-900"}`}
          >
            {sentiment ? label(sentiment) : "—"}
            {data.marketMode?.condition && (
              <span
                className={`font-semibold ${dark ? "text-slate-400" : "text-slate-500"}`}
              >
                {" "}
                · {label(data.marketMode.condition)}
              </span>
            )}
          </strong>
        </div>
      </div>

      {/* 2. India VIX */}
      <div className={tileBase}>
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
            dark
              ? "border-violet-500/35 bg-violet-500/15 text-violet-300"
              : "border-violet-200 bg-violet-50 text-violet-700"
          }`}
        >
          <Gauge size={14} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <span
            className={`block text-[0.56rem] font-extrabold uppercase tracking-[0.12em] ${dark ? "text-slate-400" : "text-slate-500"}`}
          >
            India VIX
          </span>
          <strong
            className={`mt-0.5 flex items-baseline gap-1.5 truncate text-xs font-extrabold tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}
          >
            <span>{vix ? vix.current.toFixed(2) : "—"}</span>
            {vix?.changePercent != null && (
              <span
                className={`text-[0.66rem] font-bold ${
                  vix.changePercent < 0
                    ? dark
                      ? "text-emerald-400"
                      : "text-emerald-600"
                    : vix.changePercent > 0
                      ? dark
                        ? "text-rose-400"
                        : "text-rose-600"
                      : dark
                        ? "text-slate-400"
                        : "text-slate-500"
                }`}
              >
                {vix.changePercent > 0 ? "▲" : vix.changePercent < 0 ? "▼" : ""}{" "}
                {Math.abs(vix.changePercent).toFixed(1)}%
              </span>
            )}
          </strong>
        </div>
      </div>

      {/* 3. Options climate */}
      <div className={tileBase}>
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
            dark
              ? "border-blue-500/35 bg-blue-500/15 text-blue-400"
              : "border-blue-200 bg-blue-50 text-blue-700"
          }`}
        >
          <Waves size={14} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <span
            className={`block text-[0.56rem] font-extrabold uppercase tracking-[0.12em] ${dark ? "text-slate-400" : "text-slate-500"}`}
          >
            Options climate
          </span>
          <strong
            className={`mt-0.5 block truncate text-xs font-extrabold ${dark ? "text-slate-100" : "text-slate-900"}`}
          >
            {label(data.optionsEnvironment)}
          </strong>
        </div>
      </div>

      {/* 4. Event risk */}
      <div className={tileBase}>
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
            event?.active
              ? dark
                ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
                : "border-amber-200 bg-amber-50 text-amber-700"
              : dark
                ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                : "border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          <CalendarClock size={14} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <span
            className={`block text-[0.56rem] font-extrabold uppercase tracking-[0.12em] ${dark ? "text-slate-400" : "text-slate-500"}`}
          >
            Event risk
          </span>
          <strong
            className={`mt-0.5 block truncate text-xs font-extrabold ${
              event?.active
                ? dark
                  ? "text-amber-200"
                  : "text-amber-800"
                : dark
                  ? "text-slate-100"
                  : "text-slate-900"
            }`}
            title={
              event?.active
                ? `${event.name ?? "Event ahead"}${event.riskLevel ? ` · ${label(event.riskLevel)}` : ""}`
                : "Nothing major"
            }
          >
            {event?.active
              ? `${event.name ?? "Event ahead"}${event.riskLevel ? ` · ${label(event.riskLevel)}` : ""}`
              : "Nothing major"}
          </strong>
        </div>
      </div>

      {/* 5. Coverage */}
      <div className={tileBase}>
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
            dark
              ? "border-blue-500/35 bg-blue-500/15 text-blue-300"
              : "border-blue-200 bg-blue-50 text-blue-700"
          }`}
        >
          <ScanSearch size={14} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <span
            className={`block text-[0.56rem] font-extrabold uppercase tracking-[0.12em] ${dark ? "text-slate-400" : "text-slate-500"}`}
          >
            Coverage
          </span>
          <strong
            className={`mt-0.5 block truncate text-xs font-extrabold tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}
          >
            {data.trackedUnderlyingsCount} stocks
            <span
              className={`font-semibold ${dark ? "text-slate-400" : "text-slate-500"}`}
            >
              {" "}
              · {setups} {setups === 1 ? "setup" : "setups"}
            </span>
          </strong>
        </div>
      </div>
    </section>
  );
}

export function RadarPage() {
  const settings = useAppSelector((state) => state.localSettings);
  const dispatch = useAppDispatch();
  const { data, isLoading, isLive } = useRadarSummary();
  const radarSelection = useRadarSelection();
  const { selection, inSelection } = radarSelection;
  const { dark } = useAppTheme();
  const [radarTab, setRadarTab] = useState<"SIGNALS" | "SCANNER">("SIGNALS");

  const [view, setView] = useState<View>("CURRENT");
  const [displayMode, setDisplayMode] = useState<"cards" | "table">(() => {
    try {
      return localStorage.getItem("tradebuddy.radar.current.displayMode") ===
        "table"
        ? "table"
        : "cards";
    } catch {
      return "cards";
    }
  });
  const toggleDisplayMode = (mode: "cards" | "table") => {
    setDisplayMode(mode);
    remember("tradebuddy.radar.current.displayMode", mode);
  };
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(readPageSize);
  const [showNoTrade, setShowNoTrade] = useState(readShowNoTrade);
  const [filters, setFiltersState] = useState<ColumnFilters>(loadFilters);
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT);
  const columnState = useHiddenColumns(CURRENT_COLUMNS_KEY, CURRENT_COLUMNS);
  const { shows } = columnState;
  const setFilters = (next: ColumnFilters) => {
    setFiltersState(next);
    saveFilters(next);
    setPage(1);
  };
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const changeSelection = (
    next: Pick<RadarSelectionDto, "mode" | "instrumentKeys">,
  ) => {
    setSelectionError(null);
    setPage(1);
    radarSelection
      .save(next)
      .catch(() =>
        setSelectionError(
          "Couldn't save your stock selection - it's unchanged. Try again.",
        ),
      );
  };

  const pastSymbols = selection.mode === "ALL" ? null : selection.symbols;
  const { data: past, isError: pastFailed } = useGetPastOpportunitiesQuery(
    defaultPastQuery(pastSymbols, settings),
    {
      skip: pastSymbols !== null && pastSymbols.length === 0,
      pollingInterval: 5 * 60_000,
      skipPollingIfUnfocused: true,
    },
  );

  const timelineCount = useAppSelector(
    (state) => state.signalTimeline?.entries.length ?? 0,
  );
  useEffect(() => {
    if (view === "CURRENT") dispatch(timelineAllSeen());
  }, [dispatch, view, timelineCount, data?.lastRecalculated]);

  const preferredBuckets = settings.preferredMarkets;
  const marketsRestricted = preferredBuckets.length > 0;
  const picked = selection.mode === "CUSTOM" ? inSelection : undefined;
  const { scoped, finalRows } = useMemo(
    () => scopeToSettings(data?.topOpportunities ?? [], settings, picked),
    [data, settings, picked],
  );

  const allNoSetupRows = useMemo(() => {
    const withSetup = new Set(finalRows.map(({ opp }) => opp.underlyingSymbol));
    const inMarkets = (symbol: string) =>
      !marketsRestricted ||
      preferredBuckets.includes(bucketOf(symbol)) ||
      Boolean(picked?.(symbol));
    const rows = new Map<string, NoSetupRow>();
    const add = (symbol: string, row: Omit<NoSetupRow, "symbol">) => {
      if (!withSetup.has(symbol) && !rows.has(symbol) && inMarkets(symbol))
        rows.set(symbol, { symbol, ...row });
    };
    for (const { opp, tier } of scoped) {
      const reason =
        opp.confidenceScore < settings.minConfidence
          ? `Best setup (${label(opp.strategy)}, model fit ${opp.confidenceScore}) is below your minimum model fit of ${settings.minConfidence}`
          : `Best setup (${label(opp.strategy)}) is ${riskLabel(tier)} risk - above your maximum risk setting`;
      add(opp.underlyingSymbol, {
        reason,
        codes: ["YOUR_SETTINGS"],
        market: null,
      });
    }
    for (const row of data?.blockedForYou ?? [])
      add(row.underlyingSymbol, {
        reason: `${row.strategyLabel}: ${row.reason}`,
        codes: [],
        market: null,
      });
    for (const row of data?.symbolDecisions ?? []) {
      add(row.underlyingSymbol, {
        reason: row.noTradeReason ?? row.reason,
        codes: row.noTradeCodes ?? [],
        market: row.marketState ?? null,
      });
    }
    return [...rows.values()].sort((a, b) => a.symbol.localeCompare(b.symbol));
  }, [
    data,
    finalRows,
    scoped,
    settings.minConfidence,
    marketsRestricted,
    preferredBuckets,
    picked,
  ]);

  const selectedSetups = finalRows.filter(({ opp }) =>
    inSelection(opp.underlyingSymbol),
  );
  const selectedNoSetup = allNoSetupRows.filter((row) =>
    inSelection(row.symbol),
  );
  const allRows: RadarRow[] = [
    ...selectedSetups.map(({ opp }) => ({
      kind: "setup" as const,
      symbol: opp.underlyingSymbol,
      opp,
    })),
    ...(showNoTrade
      ? selectedNoSetup.map((row) => ({
          kind: "none" as const,
          symbol: row.symbol,
          row,
        }))
      : []),
  ];
  const tableRows = sortRows(
    allRows.filter((row) => passesColumnFilters(row, filters)),
    sort,
  );
  const filteredSetups = tableRows
    .filter(
      (row): row is Extract<RadarRow, { kind: "setup" }> =>
        row.kind === "setup",
    )
    .map((row) => row.opp);

  const bestCount = filteredSetups.filter(
    (opp) => verdictOf(opp).verdict === "BEST",
  ).length;
  const weakCount = filteredSetups.filter(
    (opp) => verdictOf(opp).verdict === "WEAK",
  ).length;
  const goodOrBetter = filteredSetups.length - weakCount;
  const pastCount =
    pastSymbols !== null && pastSymbols.length === 0 ? 0 : past?.total;
  const pastBreakdown = past?.categoryCounts
    ? (
        Object.entries(past.categoryCounts) as Array<
          [keyof typeof PAST_CATEGORY_LABEL, number]
        >
      )
        .filter(([, count]) => count > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(
          ([category, count]) =>
            `${count} ${PAST_CATEGORY_LABEL[category].toLowerCase()}`,
        )
        .join(" · ")
    : "";

  const optionsFor = <T extends string>(
    column: ColumnKey,
    value: (row: RadarRow) => T | null,
    text: (value: T) => string,
  ) => {
    const without = resetColumn(filters, column);
    const counts = new Map<T, number>();
    for (const row of allRows) {
      if (!passesColumnFilters(row, without)) continue;
      const v = value(row);
      if (v !== null) counts.set(v, (counts.get(v) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([v, count]) => ({ value: v, label: text(v), count }))
      .sort((a, b) => a.label.localeCompare(b.label));
  };
  const listFilter = (
    column: ColumnKey,
    field:
      | "stocks"
      | "strategies"
      | "verdicts"
      | "signals"
      | "statuses"
      | "exitTypes"
      | "expiries",
    value: (row: RadarRow) => string | null,
    text: (value: string) => string,
    searchable = false,
  ) => ({
    kind: "list" as const,
    options: optionsFor(column, value, text),
    selected: filters[field] as string[],
    onChange: (next: string[]) => setFilters({ ...filters, [field]: next }),
    searchable,
  });
  const rangeFilter = (
    field: "reward" | "maxLoss" | "profit" | "chance",
    unit?: string,
    step?: number,
    hint?: string,
  ) => ({
    kind: "range" as const,
    value: filters[field],
    onChange: (next: Range) => setFilters({ ...filters, [field]: next }),
    unit,
    step,
    hint,
  });
  const header = (
    title: string,
    column: ColumnKey | null,
    sortColumn: SortColumn | undefined,
    filter: Parameters<typeof ColumnHeader>[0]["filter"],
    className = "",
    extra?: ReactNode,
  ) => (
    <ColumnHeader
      title={title}
      sortColumn={sortColumn}
      sort={sort}
      onSort={(next) => {
        setSort(next);
        setPage(1);
      }}
      filter={filter}
      active={column ? columnActive(filters, column) : false}
      onReset={
        column ? () => setFilters(resetColumn(filters, column)) : undefined
      }
      className={className}
      extra={extra}
    />
  );
  const chips = activeChips(filters);
  const marketNote =
    data?.isMarketOpen === false
      ? `Market closed - showing the last evaluation${data.lastRecalculated ? ` (${ageLabel(data.lastRecalculated)})` : ""}. Nothing here can be bought until the market reopens.`
      : data?.dataStatus === "STALE"
        ? "Prices aren't live (feed paused or stale) - these are the last readings and can't be bought until fresh prices arrive."
        : null;

  const totalPages = Math.max(1, Math.ceil(tableRows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageRows = tableRows.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );
  const noneSelected =
    selection.mode === "CUSTOM" && selection.instrumentKeys.length === 0;

  const todayIst = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Kolkata",
  });

  return (
    <div
      data-dashboard-themed="true"
      className={`min-h-[calc(100vh-40px)] pb-10 transition-colors duration-200 ${
        dark ? "bg-[#0f1115] text-slate-100" : "bg-[#eaeff7] text-slate-900"
      }`}
    >
      {/* ════════════════════════════════════════════════════════════════
          ZONE 0: TOP TERMINAL STATUS RIBBON (Matches DashboardPage)
      ════════════════════════════════════════════════════════════════ */}
      <div
        className={`border-b px-4 py-2 text-[0.68rem] ${
          dark
            ? "border-[#272c38]/90 bg-[#141820] text-slate-300"
            : "border-slate-300/90 bg-white text-slate-700 shadow-[0_1px_4px_rgba(15,23,42,0.04)]"
        }`}
      >
        <div className="mx-auto flex max-w-[1560px] flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <Radio
              size={12}
              className={dark ? "text-blue-400" : "text-blue-600"}
              aria-hidden
            />
            <span
              className={`font-extrabold uppercase tracking-[0.14em] ${dark ? "text-blue-400" : "text-blue-700"}`}
            >
              Options Intelligence · Live Market Scan
            </span>
          </div>

          <div className="flex items-center gap-2.5 font-bold uppercase tracking-[0.12em]">
            <span className="inline-flex items-center gap-1.5">
              <Clock
                size={11}
                className={dark ? "text-blue-400" : "text-blue-600"}
                aria-hidden
              />
              {todayIst}
            </span>
            {data?.indiaVix && (
              <span
                className={`hidden items-center gap-1.5 md:inline-flex ${dark ? "text-slate-300" : "text-slate-600"}`}
              >
                <Activity
                  size={11}
                  className={dark ? "text-blue-400" : "text-blue-600"}
                  aria-hidden
                />
                India VIX{" "}
                <strong className="tabular-nums">
                  {data.indiaVix.current.toFixed(2)}
                </strong>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <SocketStatus />
            {!isLive && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.6rem] font-bold ${
                  dark
                    ? "border-[#363d4d] bg-slate-800/80 text-blue-400"
                    : "border-blue-200 bg-blue-50 text-blue-700"
                }`}
              >
                <RefreshCw size={10} className="spin" /> Loading…
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="page relative flex flex-col gap-4 pt-3.5">
        {/* Ambient radial glow */}
        <div
          className={`pointer-events-none absolute -inset-x-6 -top-4 h-[380px] ${
            dark ? "bg-transparent" : "bg-transparent"
          }`}
          aria-hidden
        />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className={`m-0 text-xl font-extrabold tracking-tight sm:text-[1.5rem] ${dark ? "text-white" : "text-slate-950"}`}>
              Options Radar
            </h1>
            <p className={`m-0 mt-0.5 text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>
              Simple buy signals in Trade Signals, or explore all {filteredSetups.length} scanned stocks in Market Scanner.
            </p>
          </div>
          <div className={`inline-flex items-center gap-1 rounded-xl border p-1 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-slate-100"}`} role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={radarTab === "SIGNALS"}
              onClick={() => setRadarTab("SIGNALS")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${radarTab === "SIGNALS" ? (dark ? "bg-slate-800 text-blue-400 shadow-sm" : "bg-white text-blue-700 shadow-sm") : (dark ? "text-slate-400 hover:text-slate-200" : "text-slate-600 hover:text-slate-900")}`}
            >
              Trade Signals
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={radarTab === "SCANNER"}
              onClick={() => setRadarTab("SCANNER")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${radarTab === "SCANNER" ? (dark ? "bg-slate-800 text-blue-400 shadow-sm" : "bg-white text-blue-700 shadow-sm") : (dark ? "text-slate-400 hover:text-slate-200" : "text-slate-600 hover:text-slate-900")}`}
            >
              Market Scanner ({tableRows.length})
            </button>
          </div>
        </div>

        {radarTab === "SIGNALS" && <AutoTradeSignals dark={dark} scannerSummary={data} />}

        {radarTab === "SCANNER" && (
        <>
        {/* ════════════════════════════════════════════════════════════════
            ZONE 1: MARKET STRIP + 4-CARD KPI STRIP
        ════════════════════════════════════════════════════════════════ */}
        <header className="relative z-10 flex flex-col gap-3.5">
          <div className="flex flex-col justify-end gap-3 lg:flex-row lg:items-center">
            <div className="flex flex-col gap-2 lg:max-w-[560px]">
              <div
                className={
                  dark
                    ? "[&_.radar-scope]:!m-0 [&_.radar-scope]:!rounded-[16px] [&_.radar-scope]:!border [&_.radar-scope]:!border-[#272c38] [&_.radar-scope]:!bg-[#171b24] [&_.radar-scope]:!text-slate-100 [&_.radar-scope]:!px-4 [&_.radar-scope]:!py-2.5 [&_.radar-scope]:!shadow-sm [&_.radar-scope_strong]:!text-white [&_.radar-scope_svg]:!text-blue-400 [&_.radar-scope-link]:!rounded-full [&_.radar-scope-link]:!border [&_.radar-scope-link]:!border-blue-500/35 [&_.radar-scope-link]:!bg-blue-500/15 [&_.radar-scope-link]:!px-3 [&_.radar-scope-link]:!py-1 [&_.radar-scope-link]:!text-blue-400 [&_.radar-scope-link]:!font-bold [&_.radar-scope-list]:!text-slate-400"
                    : "[&_.radar-scope]:!m-0 [&_.radar-scope]:!rounded-[16px] [&_.radar-scope]:!border [&_.radar-scope]:!border-slate-300/80 [&_.radar-scope]:!bg-white [&_.radar-scope]:!px-4 [&_.radar-scope]:!py-2.5 [&_.radar-scope]:!shadow-sm [&_.radar-scope_svg]:!text-blue-600 [&_.radar-scope-link]:!rounded-full [&_.radar-scope-link]:!border [&_.radar-scope-link]:!border-blue-200 [&_.radar-scope-link]:!bg-blue-50 [&_.radar-scope-link]:!px-3 [&_.radar-scope-link]:!py-1 [&_.radar-scope-link]:!text-blue-700 [&_.radar-scope-link]:!font-bold"
                }
              >
                <RadarScopeSummary
                  selection={selection}
                  loading={radarSelection.isLoading}
                />
              </div>
              {selectionError && (
                <p className="form-error m-0" role="alert">
                  {selectionError}
                </p>
              )}
            </div>
          </div>

          {data && (
            <MarketStrip data={data} setups={finalRows.length} dark={dark} />
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <RadarKpiCard
              label="Setups now"
              value={filteredSetups.length}
              sub={
                filteredSetups.length === 0
                  ? "for your stocks and filters"
                  : `${goodOrBetter} good or better · ${weakCount} weak`
              }
              badge="Live Scan"
              icon={TrendingUp}
              tone="primary"
              curve="up"
              dark={dark}
            />
            <RadarKpiCard
              label="Best grade"
              value={bestCount}
              sub="strong on profit, risk and liquidity"
              badge="Top Tier"
              icon={ShieldCheck}
              tone="profit"
              curve="steady"
              dark={dark}
            />
            <RadarKpiCard
              label="Good or better"
              value={goodOrBetter}
              sub="qualified actionable setups"
              badge="Actionable"
              icon={Target}
              tone="indigo"
              curve="pulse"
              dark={dark}
            />
            <RadarKpiCard
              label="Past · Today"
              value={
                pastCount === undefined
                  ? "—"
                  : pastCount.toLocaleString("en-IN")
              }
              sub={
                pastFailed
                  ? "couldn't load"
                  : pastCount === undefined
                    ? "loading…"
                    : pastBreakdown || "none ended today"
              }
              badge="Archive"
              icon={History}
              tone="warn"
              curve="wave"
              dark={dark}
              action={
                pastCount !== undefined && pastCount > 0 ? (
                  <button
                    type="button"
                    className={`inline-flex items-center gap-0.5 border-0 bg-transparent p-0 text-[0.64rem] font-bold cursor-pointer ${
                      dark
                        ? "text-blue-400 hover:text-blue-400"
                        : "text-blue-600 hover:text-blue-800"
                    }`}
                    onClick={() => setView("PAST")}
                  >
                    See them <ArrowRight size={10} aria-hidden />
                  </button>
                ) : undefined
              }
            />
          </div>
        </header>

        {/* ════════════════════════════════════════════════════════════════
            ZONE 3: FULL-WIDTH MARKET SCANNER WORKSPACE
        ════════════════════════════════════════════════════════════════ */}
        <section
          aria-label="Radar Workspace"
          className="relative z-10 grid grid-cols-1 items-start gap-4 "
        >
          {/* ── LEFT MAIN WORKSPACE: VIEW SWITCHER + MARKET OPPORTUNITIES ── */}
          <div className="flex min-w-0 flex-col gap-3">
            {/* View Switcher + Quick Filter Controls */}
              <div
              className={`radar-view-toolbar flex flex-wrap items-center justify-between gap-3 rounded-[16px] border px-3.5 py-2.5 ${
                dark
                  ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.8)]"
                  : "border-slate-300/80 bg-white shadow-sm"
              }`}
            >
              <div
                className={`inline-flex items-center gap-1 rounded-xl border p-1 ${
                  dark
                    ? "border-[#272c38] bg-[#12151c]"
                    : "border-slate-300/75 bg-slate-100"
                }`}
                role="tablist"
                aria-label="Opportunities"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={view === "CURRENT"}
                  className={`inline-flex items-center gap-2 rounded-[9px] border-0 px-3 py-1.5 text-xs font-bold cursor-pointer transition-all ${
                    view === "CURRENT"
                      ? dark
                        ? "bg-slate-800 text-blue-400 shadow-sm"
                        : "bg-white text-blue-800 shadow-sm"
                      : dark
                        ? "bg-transparent text-slate-400 hover:text-slate-100"
                        : "bg-transparent text-slate-500 hover:text-slate-900"
                  }`}
                  onClick={() => setView("CURRENT")}
                >
                  <TrendingUp size={13} /> Current opportunities{" "}
                  <small
                    className={`rounded-full px-2 py-0.5 text-[0.64rem] font-extrabold tabular-nums ${
                      view === "CURRENT"
                        ? dark
                          ? "bg-blue-500/20 text-blue-400"
                          : "bg-blue-50 text-blue-700"
                        : dark
                          ? "bg-slate-800 text-slate-300"
                          : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {tableRows.length}
                  </small>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={view === "PAST"}
                  className={`inline-flex items-center gap-2 rounded-[9px] border-0 px-3 py-1.5 text-xs font-bold cursor-pointer transition-all ${
                    view === "PAST"
                      ? dark
                        ? "bg-slate-800 text-blue-400 shadow-sm"
                        : "bg-white text-blue-800 shadow-sm"
                      : dark
                        ? "bg-transparent text-slate-400 hover:text-slate-100"
                        : "bg-transparent text-slate-500 hover:text-slate-900"
                  }`}
                  onClick={() => setView("PAST")}
                >
                  <History size={13} /> Past opportunities{" "}
                  <small
                    className={`rounded-full px-2 py-0.5 text-[0.64rem] font-extrabold tabular-nums ${
                      view === "PAST"
                        ? dark
                          ? "bg-blue-500/20 text-blue-400"
                          : "bg-blue-50 text-blue-700"
                        : dark
                          ? "bg-slate-800 text-slate-300"
                          : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {pastCount !== undefined
                      ? pastCount.toLocaleString("en-IN")
                      : "0"}
                  </small>
                </button>
              </div>

              {view === "CURRENT" && (
                <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
                  <label
                    className={`radar-toggle inline-flex items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      dark
                        ? "border-[#363d4d]/80 bg-[#12151c] text-slate-200 hover:border-blue-400/50 hover:text-blue-400"
                        : "border-slate-300/80 bg-slate-50 text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
                    }`}
                    title="Hide setups that repeat a higher-ranked idea (same direction on the same market factor) - they win and lose together"
                  >
                    <input
                      type="checkbox"
                      checked={filters.hideRepeats}
                      onChange={(event) =>
                        setFilters({
                          ...filters,
                          hideRepeats: event.target.checked,
                        })
                      }
                    />{" "}
                    Hide repeats
                  </label>

                  {selectedNoSetup.length > 0 && (
                    <button
                      type="button"
                      className={`radar-toggle inline-flex items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                        dark
                          ? "border-[#363d4d]/80 bg-[#12151c] text-slate-200 hover:border-blue-400/50 hover:text-blue-400"
                          : "border-slate-300/80 bg-slate-50 text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
                      }`}
                      onClick={() => {
                        setShowNoTrade(!showNoTrade);
                        remember(SHOW_NO_TRADE_KEY, String(!showNoTrade));
                        setPage(1);
                      }}
                      aria-pressed={!showNoTrade}
                    >
                      {showNoTrade ? <EyeOff size={13} /> : <Eye size={13} />}
                      {showNoTrade
                        ? "Hide stocks with no setup"
                        : `Show stocks with no setup (${selectedNoSetup.length})`}
                    </button>
                  )}
                </div>
              )}
            </div>

            {view === "PAST" ? (
              <PastOpportunities
                symbols={selection.mode === "ALL" ? null : selection.symbols}
              />
            ) : (
              <>
                {(chips.length > 0 || sort.column !== "best") && (
                  <div
                    className={`radar-active-filters !rounded-xl !border !px-3.5 !py-2 ${
                      dark
                        ? "!border-[#272c38] !bg-[#171b24] !text-slate-300 [&_.radar-clear]:!text-blue-400 [&_.stock-chip.filter]:!border-blue-500/35 [&_.stock-chip.filter]:!bg-blue-500/15 [&_.stock-chip.filter]:!text-blue-200"
                        : "!border-slate-200 !bg-white"
                    }`}
                    aria-label="Active filters"
                  >
                    <span className="radar-active-count">
                      <SlidersHorizontal size={13} aria-hidden /> {chips.length}{" "}
                      filter{chips.length === 1 ? "" : "s"}
                    </span>
                    {chips.map((chip) => (
                      <span key={chip.key} className="stock-chip filter">
                        {chip.text}
                        <button
                          type="button"
                          aria-label={`Remove filter ${chip.text}`}
                          onClick={() => setFilters(chip.remove(filters))}
                        >
                          <X size={11} />
                        </button>
                      </span>
                    ))}
                    {chips.length > 0 && (
                      <button
                        type="button"
                        className="radar-clear"
                        onClick={() => setFilters(EMPTY_FILTERS)}
                      >
                        Clear all filters
                      </button>
                    )}
                    {sort.column !== "best" && (
                      <button
                        type="button"
                        className="radar-clear"
                        onClick={() => setSort(DEFAULT_SORT)}
                      >
                        Back to Best first
                      </button>
                    )}
                  </div>
                )}

                {marketNote && (
                  <p className="radar-market-note" role="status">
                    {marketNote}
                  </p>
                )}

                <section
                  className={`overflow-visible rounded-[20px] border ${
                    dark
                      ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_20px_48px_-20px_rgba(0,0,0,0.85)]"
                      : "border-slate-300/80 bg-white shadow-[0_1px_2px_rgba(9,14,26,0.04),0_12px_28px_-14px_rgba(15,23,42,0.1)]"
                  }`}
                >
                  {/* Header Bar */}
                  <div
                className={`radar-results-header flex flex-wrap items-center justify-between gap-3 rounded-t-[19px] border-b px-4 py-3 ${
                      dark
                        ? "border-[#272c38] bg-[#141820]"
                        : "border-slate-200 bg-transparent"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ring-1 ${
                          dark
                            ? "bg-blue-500/15 text-blue-400 ring-blue-500/30"
                            : "bg-blue-50 text-blue-600 ring-blue-200/80"
                        }`}
                      >
                        <Zap size={15} aria-hidden />
                      </span>
                      <div>
                        <strong
                          className={`block text-sm font-extrabold leading-snug ${dark ? "text-slate-100" : "text-slate-900"}`}
                        >
                          Market opportunities
                        </strong>
                        <span
                          className={`block text-2xs ${dark ? "text-slate-400" : "text-slate-500"}`}
                        >
                          Best setups first: verdict, expected edge per unit of
                          risk. Model estimates - not promises.{" "}
                          <Link
                            to="/guide#radar"
                            className={`font-bold hover:underline ${dark ? "text-blue-400" : "text-blue-600"}`}
                          >
                            What do these labels mean?
                          </Link>
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {/* Cards / Table View Toggle */}
                      <div
                        role="group"
                        aria-label="Opportunities layout view"
                        className={`inline-flex items-center rounded-xl border p-0.5 ${
                          dark
                            ? "border-[#363d4d]/90 bg-[#12151c]"
                            : "border-slate-200 bg-slate-100"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleDisplayMode("cards")}
                          aria-pressed={displayMode === "cards"}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-0 px-2.5 py-1 text-[11px] font-bold transition-colors ${
                            displayMode === "cards"
                              ? dark
                                ? "bg-blue-500/20 text-blue-200"
                                : "bg-white text-blue-700 shadow-sm"
                              : dark
                                ? "bg-transparent text-slate-400 hover:text-slate-200"
                                : "bg-transparent text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          <LayoutGrid size={12} aria-hidden /> Cards
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleDisplayMode("table")}
                          aria-pressed={displayMode === "table"}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-0 px-2.5 py-1 text-[11px] font-bold transition-colors ${
                            displayMode === "table"
                              ? dark
                                ? "bg-blue-500/20 text-blue-200"
                                : "bg-white text-blue-700 shadow-sm"
                              : dark
                                ? "bg-transparent text-slate-400 hover:text-slate-200"
                                : "bg-transparent text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          <Table2 size={12} aria-hidden /> Table
                        </button>
                      </div>

                      <span
                        className={`result-count !rounded-full !border !px-3 !py-1 !text-xs !font-bold ${
                          dark
                            ? "!border-emerald-500/35 !bg-emerald-500/15 !text-emerald-300"
                            : "!border-emerald-200 !bg-emerald-50 !text-emerald-700"
                        }`}
                      >
                        <i />
                        {tableRows.length} of {allRows.length} shown
                      </span>
                      <div
                        className={
                          dark
                            ? "[&_.past-columns_summary]:!border-[#363d4d] [&_.past-columns_summary]:!bg-[#1b202b] [&_.past-columns_summary]:!text-slate-200 [&_.past-columns_summary_small]:!bg-slate-800 [&_.past-columns_summary_small]:!text-blue-400 [&_.past-columns-menu]:!border-[#363d4d] [&_.past-columns-menu]:!bg-[#171b24]"
                            : ""
                        }
                      >
                        <ColumnPicker {...columnState} />
                      </div>
                    </div>
                  </div>

                  {/* Interactive Sort & Filter Pill Ribbon */}
                  <div
                    className={`radar-filter-ribbon flex flex-wrap items-center gap-2 border-b px-4 py-2 ${
                      dark
                        ? "border-[#272c38] bg-[#141820]"
                        : "border-slate-200 bg-slate-50/90"
                    }`}
                  >
                    <span className="inline-flex shrink-0 items-center gap-1.5 text-[0.6rem] font-extrabold uppercase tracking-wider text-slate-400">
                      <SlidersHorizontal size={11} aria-hidden />
                      Sort &amp; Filter
                    </span>
                    <table
                      className={`radar-filter-table block w-auto min-w-0 flex-1 border-collapse [&_thead]:block [&_tr]:flex [&_tr]:flex-wrap [&_tr]:items-center [&_tr]:gap-1 [&_th.radar-th]:relative [&_th.radar-th]:inline-flex [&_th.radar-th]:items-center [&_th.radar-th]:rounded-full [&_th.radar-th]:border [&_th.radar-th]:px-2 [&_th.radar-th]:py-0.5 [&_th.radar-th]:text-[0.62rem] [&_th.radar-th]:font-bold [&_th.radar-th]:normal-case [&_th.radar-th]:tracking-normal [&_th.radar-th]:shadow-sm [&_th.radar-th.num_.radar-th-inner]:w-auto [&_th.radar-th.num_.radar-th-inner]:justify-start [&_th.radar-th_.radar-filter-pop]:top-[calc(100%+6px)] [&_th.radar-th_.radar-filter-pop]:left-0 [&_th.radar-th_.radar-filter-pop]:right-auto [&_th.radar-th_.radar-filter-pop]:z-40 md:[&_th.radar-th:nth-last-child(-n+2)_.radar-filter-pop]:left-auto md:[&_th.radar-th:nth-last-child(-n+2)_.radar-filter-pop]:right-0 ${
                        dark
                          ? "[&_th.radar-th]:border-[#363d4d]/90 [&_th.radar-th]:bg-[#1f2533] [&_th.radar-th]:text-slate-200 [&_th.radar-th:hover]:border-blue-400/60 [&_th.radar-th_.radar-th-sort.sorted]:text-blue-400 [&_th.radar-th_.radar-filter-pop]:!border-[#363d4d] [&_th.radar-th_.radar-filter-pop]:!bg-[#171b24]"
                          : "[&_th.radar-th]:border-slate-300/90 [&_th.radar-th]:bg-white [&_th.radar-th]:text-slate-600 [&_th.radar-th:hover]:border-blue-300 [&_th.radar-th_.radar-th-sort.sorted]:text-blue-700"
                      }`}
                      role="presentation"
                    >
                      <thead>
                        <tr>
                          {header(
                            "Stock",
                            "stock",
                            "stock",
                            listFilter(
                              "stock",
                              "stocks",
                              (row) => row.symbol,
                              (v) => v,
                              true,
                            ),
                          )}
                          {shows("strategy") &&
                            header(
                              "Strategy",
                              "strategy",
                              "strategy",
                              listFilter(
                                "strategy",
                                "strategies",
                                strategyOf,
                                (v) =>
                                  v === NO_STRATEGY
                                    ? "No suitable strategy"
                                    : label(v),
                                true,
                              ),
                              "",
                              <label className="radar-filter-extra">
                                <span>Market view</span>
                                <select
                                  value={filters.lean}
                                  onChange={(event) =>
                                    setFilters({
                                      ...filters,
                                      lean: event.target
                                        .value as ColumnFilters["lean"],
                                    })
                                  }
                                >
                                  <option value="ALL">Any</option>
                                  {(
                                    Object.keys(LEAN_LABEL) as Array<
                                      keyof typeof LEAN_LABEL
                                    >
                                  ).map((lean) => (
                                    <option key={lean} value={lean}>
                                      {LEAN_LABEL[lean]}
                                    </option>
                                  ))}
                                </select>
                              </label>,
                            )}
                          {shows("verdict") &&
                            header(
                              "Verdict",
                              "verdict",
                              "verdict",
                              listFilter(
                                "verdict",
                                "verdicts",
                                verdictValueOf,
                                (v) => VERDICT_FILTER_LABEL[v as VerdictValue],
                              ),
                            )}
                          {shows("reward") &&
                            header(
                              "Risk → reward",
                              "reward",
                              "reward",
                              rangeFilter(
                                "reward",
                                "₹ per ₹1 risk",
                                0.1,
                                "Reward per ₹1 of risk, e.g. 1.5 = 1 : 1.5. Open-ended and unlimited ones have no ratio and are hidden while set.",
                              ),
                              "num",
                            )}
                          {shows("maxLoss") &&
                            header(
                              "Max loss / lot",
                              "maxLoss",
                              "maxLoss",
                              rangeFilter(
                                "maxLoss",
                                "₹",
                                500,
                                "Unlimited-loss setups have no number and are hidden while a range is set.",
                              ),
                              "num",
                            )}
                          {shows("profit") &&
                            header(
                              "Expected profit / lot",
                              "profit",
                              "profit",
                              rangeFilter("profit", "₹", 100),
                              "num",
                            )}
                          {shows("chance") &&
                            header(
                              "Chance",
                              "chance",
                              "chance",
                              rangeFilter("chance", "%", 5),
                              "num",
                            )}
                          {shows("expiry") &&
                            header(
                              "Expiry",
                              "expiry",
                              "expiry",
                              listFilter("expiry", "expiries", expiryOf, (v) =>
                                istDate(`${v}T10:00:00.000Z`),
                              ),
                            )}
                          {shows("plan") &&
                            header(
                              "Exit plan",
                              "exitPlan",
                              undefined,
                              listFilter(
                                "exitPlan",
                                "exitTypes",
                                exitTypeOf,
                                (v) => EXIT_TYPE_LABEL[v as ExitType],
                              ),
                            )}
                          {shows("signal") &&
                            header(
                              "Signal",
                              "signal",
                              "signal",
                              listFilter(
                                "signal",
                                "signals",
                                signalOf,
                                (v) => SIGNAL_LABEL[v as SignalValue],
                              ),
                              "",
                              <div className="radar-filter-extra">
                                <span>Opportunity status</span>
                                {optionsFor("status", statusOf, label).map(
                                  (option) => (
                                    <label
                                      key={option.value}
                                      className="radar-filter-check"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={filters.statuses.includes(
                                          option.value,
                                        )}
                                        onChange={() =>
                                          setFilters({
                                            ...filters,
                                            statuses: filters.statuses.includes(
                                              option.value,
                                            )
                                              ? filters.statuses.filter(
                                                  (v) => v !== option.value,
                                                )
                                              : [
                                                  ...filters.statuses,
                                                  option.value,
                                                ],
                                          })
                                        }
                                      />
                                      {option.label}{" "}
                                      <small>{option.count}</small>
                                    </label>
                                  ),
                                )}
                              </div>,
                            )}
                        </tr>
                      </thead>
                    </table>
                  </div>

                  {/* Cards Bento Stream (matching DashboardPage terminal grid) */}
                  <div
                    className={`flex flex-col gap-4 p-3 sm:p-4 ${dark ? "bg-[#0f1115]" : "bg-slate-100/70"}`}
                  >
                    {isLoading && (
                      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                        {Array.from({ length: 4 }, (_, i) => (
                          <div
                            key={`sk${i}`}
                            className={`h-36 animate-pulse rounded-2xl border ${dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-200 bg-white/80"}`}
                            aria-hidden
                          />
                        ))}
                      </div>
                    )}

                    {!isLoading &&
                      (() => {
                        const indexed = pageRows.map((item, idx) => ({
                          item,
                          rank: (currentPage - 1) * pageSize + idx + 1,
                        }));
                        const setupEntries = indexed.filter(
                          (
                            e,
                          ): e is {
                            item: Extract<typeof e.item, { kind: "setup" }>;
                            rank: number;
                          } => e.item.kind === "setup",
                        );
                        const noneEntries = indexed.filter(
                          (
                            e,
                          ): e is {
                            item: Extract<typeof e.item, { kind: "none" }>;
                            rank: number;
                          } => e.item.kind === "none",
                        );

                        return (
                          <>
                            {setupEntries.length > 0 &&
                              displayMode === "cards" && (
                                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                                  {setupEntries.map(({ item, rank }, idx) => (
                                    <SetupCard
                                      key={`${item.symbol}_${item.opp.strategy}`}
                                      opp={item.opp}
                                      rank={rank}
                                      blockReason={buyBlockReason(
                                        item.opp,
                                        data,
                                      )}
                                      shows={shows}
                                      dark={dark}
                                      fullSpan={
                                        setupEntries.length % 2 === 1 &&
                                        idx === 0
                                      }
                                    />
                                  ))}
                                </div>
                              )}

                            {setupEntries.length > 0 &&
                              displayMode === "table" && (
                                <div
                                  className={`overflow-x-auto rounded-2xl border ${
                                    dark
                                      ? "border-[#272c38]/90 bg-[#171b24]"
                                      : "border-slate-200 bg-white"
                                  }`}
                                >
                                  <table className="w-full min-w-[920px] border-collapse text-left text-xs">
                                    <thead
                                      className={`border-b text-[10px] font-extrabold uppercase tracking-wider ${
                                        dark
                                          ? "border-[#272c38] bg-[#141820] text-slate-400"
                                          : "border-slate-200 bg-slate-50 text-slate-500"
                                      }`}
                                    >
                                      <tr>
                                        {shows("rank") && (
                                          <th className="py-2.5 pl-3.5 pr-2">
                                            #
                                          </th>
                                        )}
                                        <th className="px-2.5 py-2.5">
                                          Stock &amp; Signal
                                        </th>
                                        {shows("strategy") && (
                                          <th className="px-2.5 py-2.5">
                                            Strategy &amp; Buy/Sell Legs
                                          </th>
                                        )}
                                        {shows("verdict") && (
                                          <th className="px-2.5 py-2.5">
                                            Grade
                                          </th>
                                        )}
                                        {shows("signal") && (
                                          <th className="px-2.5 py-2.5">
                                            Status
                                          </th>
                                        )}
                                        {shows("reward") && (
                                          <th className="px-2.5 py-2.5 text-right">
                                            R : R / Graph
                                          </th>
                                        )}
                                        {shows("maxLoss") && (
                                          <th className="px-2.5 py-2.5 text-right">
                                            Max Loss
                                          </th>
                                        )}
                                        {shows("profit") && (
                                          <th className="px-2.5 py-2.5 text-right">
                                            Exp. Profit
                                          </th>
                                        )}
                                        {shows("chance") && (
                                          <th className="px-2.5 py-2.5 text-right">
                                            Chance
                                          </th>
                                        )}
                                        {shows("expiry") && (
                                          <th className="px-2.5 py-2.5">
                                            Expiry
                                          </th>
                                        )}
                                        {shows("plan") && (
                                          <th className="px-2.5 py-2.5">
                                            Exit Plan
                                          </th>
                                        )}
                                        <th className="py-2.5 pl-2 pr-3.5 text-right">
                                          Actions
                                        </th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {setupEntries.map(({ item, rank }) => {
                                        const opp = item.opp;
                                        const { verdict } = verdictOf(opp);
                                        const lean = leanOf(opp.strategy);
                                        const weak = isWeakSetup(opp);
                                        const pill = signalPill(
                                          opp.recommendationState ?? opp.status,
                                          weak,
                                          label,
                                        );
                                        const blockReason = buyBlockReason(
                                          opp,
                                          data,
                                        );
                                        const detail = `/opportunity/${opp.underlyingSymbol}/${opp.strategy}`;
                                        const chance = chanceText(opp);
                                        const ratio = rewardRatio(opp);
                                        const edgePct =
                                          opp.maxProfit !== null &&
                                          opp.maxLoss !== null &&
                                          opp.maxProfit + opp.maxLoss > 0
                                            ? Math.min(
                                                92,
                                                Math.max(
                                                  8,
                                                  Math.round(
                                                    (opp.maxProfit /
                                                      (opp.maxProfit +
                                                        opp.maxLoss)) *
                                                      100,
                                                  ),
                                                ),
                                              )
                                            : (chance?.value ?? 50);

                                        return (
                                          <tr
                                            key={`${item.symbol}_${opp.strategy}_row`}
                                            className={`border-b transition-colors ${
                                              dark
                                                ? "border-[#272c38]/70 hover:bg-[#1d222e]"
                                                : "border-slate-100 hover:bg-slate-50/90"
                                            }`}
                                          >
                                            {shows("rank") && (
                                              <td
                                                className={`py-2.5 pl-3.5 pr-2 font-extrabold tabular-nums ${dark ? "text-slate-400" : "text-slate-600"}`}
                                              >
                                                {rank}
                                              </td>
                                            )}
                                            <td className="px-2.5 py-2.5">
                                              <Link
                                                to={detail}
                                                className={`block text-xs font-extrabold no-underline ${
                                                  dark
                                                    ? "text-white hover:text-blue-400"
                                                    : "text-slate-900 hover:text-blue-700"
                                                }`}
                                              >
                                                {opp.underlyingSymbol}
                                              </Link>
                                              <span
                                                className={`text-[10px] font-bold ${
                                                  lean === "BULLISH"
                                                    ? dark
                                                      ? "text-emerald-400"
                                                      : "text-emerald-700"
                                                    : lean === "BEARISH"
                                                      ? dark
                                                        ? "text-rose-400"
                                                        : "text-rose-700"
                                                      : dark
                                                        ? "text-slate-400"
                                                        : "text-slate-600"
                                                }`}
                                              >
                                                {LEAN_LABEL[lean]} · Fit{" "}
                                                {Math.round(
                                                  opp.confidenceScore,
                                                )}
                                              </span>
                                            </td>
                                            {shows("strategy") && (
                                              <td className="px-2.5 py-2.5">
                                                <div
                                                  className={`font-bold ${dark ? "text-slate-100" : "text-slate-900"}`}
                                                >
                                                  {label(opp.strategy)}
                                                </div>
                                                <div className="mt-1 flex flex-wrap gap-1">
                                                  {opp.legs
                                                    .slice(0, 2)
                                                    .map((leg, i) => (
                                                      <span
                                                        key={i}
                                                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-extrabold ${
                                                          leg.action === "BUY"
                                                            ? dark
                                                              ? "bg-emerald-500/20 text-emerald-300"
                                                              : "bg-emerald-100 text-emerald-800"
                                                            : dark
                                                              ? "bg-rose-500/20 text-rose-300"
                                                              : "bg-rose-100 text-rose-800"
                                                        }`}
                                                      >
                                                        {leg.action}{" "}
                                                        {leg.optionType === "EQ"
                                                          ? "EQ"
                                                          : `${leg.strike} ${leg.optionType}`}
                                                      </span>
                                                    ))}
                                                </div>
                                              </td>
                                            )}
                                            {shows("verdict") && (
                                              <td className="px-2.5 py-2.5">
                                                <VerdictChip opp={opp} />
                                              </td>
                                            )}
                                            {shows("signal") && (
                                              <td className="px-2.5 py-2.5">
                                                <span
                                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${signalPillClasses(pill.className, dark)}`}
                                                >
                                                  <i className="h-1.5 w-1.5 rounded-full bg-current" />
                                                  {pill.text}
                                                </span>
                                              </td>
                                            )}
                                            {shows("reward") && (
                                              <td className="px-2.5 py-2.5 text-right tabular-nums">
                                                <div
                                                  className={`font-extrabold ${dark ? "text-white" : "text-slate-900"}`}
                                                >
                                                  {ratio ?? "Open"}
                                                </div>
                                                <div
                                                  className={`ml-auto mt-1 h-1.5 w-16 overflow-hidden rounded-full ${dark ? "bg-slate-800" : "bg-slate-200"}`}
                                                >
                                                  <div
                                                    className={`h-full rounded-full ${verdict === "WEAK" ? "bg-rose-400" : "bg-emerald-400"}`}
                                                    style={{
                                                      width: `${edgePct}%`,
                                                    }}
                                                  />
                                                </div>
                                              </td>
                                            )}
                                            {shows("maxLoss") && (
                                              <td
                                                className={`px-2.5 py-2.5 text-right font-extrabold tabular-nums ${dark ? "text-rose-400" : "text-rose-700"}`}
                                              >
                                                {inr(opp.maxLoss)}
                                              </td>
                                            )}
                                            {shows("profit") && (
                                              <td className="px-2.5 py-2.5 text-right tabular-nums">
                                                {opp.expectedEdge ? (
                                                  <strong
                                                    className={
                                                      opp.expectedEdge.netEdge >
                                                      0
                                                        ? dark
                                                          ? "text-emerald-400"
                                                          : "text-emerald-700"
                                                        : dark
                                                          ? "text-rose-400"
                                                          : "text-rose-700"
                                                    }
                                                  >
                                                    {opp.expectedEdge.netEdge >
                                                    0
                                                      ? "+"
                                                      : ""}
                                                    {inr(
                                                      opp.expectedEdge.netEdge,
                                                    )}
                                                  </strong>
                                                ) : (
                                                  "—"
                                                )}
                                              </td>
                                            )}
                                            {shows("chance") && (
                                              <td
                                                className={`px-2.5 py-2.5 text-right font-bold tabular-nums ${dark ? "text-slate-200" : "text-slate-800"}`}
                                              >
                                                {chance
                                                  ? `${chance.value}%`
                                                  : "—"}
                                              </td>
                                            )}
                                            {shows("expiry") && (
                                              <td
                                                className={`px-2.5 py-2.5 tabular-nums ${dark ? "text-slate-300" : "text-slate-700"}`}
                                              >
                                                {opp.expiry
                                                  ? istDate(opp.expiry)
                                                  : "—"}
                                              </td>
                                            )}
                                            {shows("plan") && (
                                              <td className="px-2.5 py-2.5 text-[11px] tabular-nums">
                                                {opp.exitPlan ? (
                                                  <span className="whitespace-nowrap">
                                                    <span
                                                      className={`font-bold ${dark ? "text-emerald-400" : "text-emerald-700"}`}
                                                    >
                                                      +
                                                      {inr(
                                                        opp.exitPlan.targetPnl,
                                                      )}
                                                    </span>
                                                    {" / "}
                                                    <span
                                                      className={`font-bold ${dark ? "text-rose-400" : "text-rose-700"}`}
                                                    >
                                                      {inr(
                                                        opp.exitPlan.stopPnl,
                                                      )}
                                                    </span>
                                                  </span>
                                                ) : (
                                                  "—"
                                                )}
                                              </td>
                                            )}
                                            <td className="py-2.5 pl-2 pr-3.5 text-right">
                                              <CardActions
                                                symbol={opp.underlyingSymbol}
                                                detail={detail}
                                                dark={dark}
                                              >
                                                <BuyButton
                                                  symbol={opp.underlyingSymbol}
                                                  strategy={opp.strategy}
                                                  legs={opp.legs}
                                                  entryPerUnit={
                                                    opp.exitPlan?.entryPerUnit
                                                  }
                                                  maxLossPerLot={opp.maxLoss}
                                                  weakNote={
                                                    weak
                                                      ? weakReason(opp, inr)
                                                      : undefined
                                                  }
                                                  notReadyNote={notReadyNote(
                                                    opp,
                                                  )}
                                                  disabled={
                                                    blockReason !== null
                                                  }
                                                  disabledReason={
                                                    blockReason ?? undefined
                                                  }
                                                />
                                                <WatchStar
                                                  symbol={opp.underlyingSymbol}
                                                  opp={opp}
                                                  weakNote={
                                                    weak
                                                      ? weakReason(opp, inr)
                                                      : undefined
                                                  }
                                                />
                                              </CardActions>
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              )}

                            {noneEntries.length > 0 && (
                              <div className="flex flex-col gap-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                                  <div className="flex min-w-0 flex-1 items-center gap-2">
                                    <span
                                      className={`h-3 w-1 shrink-0 rounded-full ${
                                        dark ? "bg-slate-600" : "bg-slate-400"
                                      }`}
                                      aria-hidden
                                    />
                                    <span
                                      className={`text-[0.66rem] font-extrabold uppercase tracking-[0.14em] ${
                                        dark
                                          ? "text-slate-400"
                                          : "text-slate-600"
                                      }`}
                                    >
                                      Evaluated · No Qualifying Setup
                                    </span>
                                    <span
                                      className={`hidden h-px flex-1 sm:block ${
                                        dark
                                          ? "bg-gradient-to-r from-slate-800 to-transparent"
                                          : "bg-gradient-to-r from-slate-300/80 to-transparent"
                                      }`}
                                      aria-hidden
                                    />
                                  </div>
                                  <span
                                    className={`rounded-full border px-2 py-0.5 text-[0.6rem] font-bold tabular-nums ${
                                      dark
                                        ? "border-[#272c38] bg-[#171b24] text-slate-400"
                                        : "border-slate-200 bg-white text-slate-600"
                                    }`}
                                  >
                                    {noneEntries.length} stock
                                    {noneEntries.length === 1 ? "" : "s"}
                                  </span>
                                </div>

                                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 2xl:grid-cols-3">
                                  {noneEntries.map(({ item }) => (
                                    <NoSetupCard
                                      key={`none_${item.symbol}`}
                                      row={item.row}
                                      shows={shows}
                                      dark={dark}
                                    />
                                  ))}
                                </div>
                              </div>
                            )}
                          </>
                        );
                      })()}

                    {isLoading && (
                      <p className="radar-empty" role="status">
                        Scanning every tracked underlying…
                      </p>
                    )}

                    {!isLoading && filteredSetups.length === 0 && (
                      <div
                        className={`rounded-xl border border-dashed py-5 px-4 text-center ${dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-300 bg-white"}`}
                      >
                        {noneSelected ? (
                          <p
                            className={`text-2xs m-0 ${dark ? "text-slate-400" : "text-slate-500"}`}
                          >
                            No stocks selected.{" "}
                            <Link
                              className={`font-semibold hover:underline ${dark ? "text-blue-400" : "text-blue-600"}`}
                              to={RADAR_STOCKS_PATH}
                            >
                              Pick stocks in Preferences
                            </Link>
                            , or{" "}
                            <button
                              type="button"
                              className={`font-semibold hover:underline ${dark ? "text-blue-400" : "text-blue-600"}`}
                              onClick={() =>
                                changeSelection({
                                  mode: "ALL",
                                  instrumentKeys: [],
                                })
                              }
                            >
                              show all stocks
                            </button>
                            .
                          </p>
                        ) : chips.length > 0 &&
                          allRows.some((row) => row.kind === "setup") ? (
                          <p
                            className={`text-2xs m-0 ${dark ? "text-slate-400" : "text-slate-500"}`}
                          >
                            Your filters hide all {selectedSetups.length} setup
                            {selectedSetups.length === 1 ? "" : "s"} for your
                            stocks.{" "}
                            <button
                              type="button"
                              className={`font-semibold hover:underline ${dark ? "text-blue-400" : "text-blue-600"}`}
                              onClick={() => setFilters(EMPTY_FILTERS)}
                            >
                              Clear all filters
                            </button>
                          </p>
                        ) : data && data.isMarketOpen === false ? (
                          <p
                            className={`text-2xs m-0 ${dark ? "text-slate-400" : "text-slate-500"}`}
                          >
                            Markets are closed (NSE trading hours are 9:15 AM –
                            3:30 PM IST, Mon–Fri). Options Radar has nothing to
                            scan right now — it'll pick back up when the market
                            reopens.
                          </p>
                        ) : data && data.totalOpportunitiesFound === 0 ? (
                          <p
                            className={`text-2xs m-0 ${dark ? "text-slate-400" : "text-slate-500"}`}
                          >
                            {emptyScanReason(
                              data.symbolDecisions ?? [],
                              data.dataStatus,
                            )}
                          </p>
                        ) : scoped.length > 0 &&
                          selectedSetups.length === 0 &&
                          selection.mode === "ALL" ? (
                          <p
                            className={`text-2xs m-0 ${dark ? "text-slate-400" : "text-slate-500"}`}
                          >
                            {scoped.length} opportunit
                            {scoped.length === 1 ? "y" : "ies"} found, but your{" "}
                            <Link
                              to="/preferences"
                              className={
                                dark
                                  ? "text-blue-400 hover:underline"
                                  : "text-blue-600 hover:underline"
                              }
                            >
                              Settings
                            </Link>{" "}
                            are hiding all of them — currently requiring a model
                            fit of {settings.minConfidence}+,{" "}
                            {riskLabel(settings.maxRisk)} risk or lower
                            {marketsRestricted
                              ? `, and only ${preferredBuckets.join(", ")}`
                              : ""}
                            . Loosen those to see them.
                          </p>
                        ) : (
                          <p
                            className={`text-2xs m-0 ${dark ? "text-slate-400" : "text-slate-500"}`}
                          >
                            No opportunities for your selected stocks right now.
                            The radar will update automatically.
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {!isLoading && tableRows.length > 0 && (
                    <div
                      className={`radar-pager rounded-b-[19px] !border-t !px-4 !py-3 ${
                        dark
                          ? "!border-[#272c38] !bg-[#141820]"
                          : "!border-slate-200 !bg-slate-50/90"
                      }`}
                    >
                      <span>
                        Showing {(currentPage - 1) * pageSize + 1}–
                        {Math.min(currentPage * pageSize, tableRows.length)} of{" "}
                        {tableRows.length}
                      </span>
                      <span className="radar-pager-controls">
                        <label>
                          Rows
                          <select
                            value={pageSize}
                            onChange={(event) => {
                              setPageSize(Number(event.target.value));
                              remember(PAGE_SIZE_KEY, event.target.value);
                              setPage(1);
                            }}
                            aria-label="Rows per page"
                          >
                            {PAGE_SIZES.map((size) => (
                              <option key={size} value={size}>
                                {size}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button
                          type="button"
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                          disabled={currentPage <= 1}
                          aria-label="Previous page"
                        >
                          <ChevronLeft size={13} /> Prev
                        </button>
                        <strong>
                          Page {currentPage} of {totalPages}
                        </strong>
                        <button
                          type="button"
                          onClick={() =>
                            setPage((p) => Math.min(totalPages, p + 1))
                          }
                          disabled={currentPage >= totalPages}
                          aria-label="Next page"
                        >
                          Next <ChevronRight size={13} />
                        </button>
                      </span>
                    </div>
                  )}
                </section>
              </>
            )}
          </div>


        </section>
        </>
        )}

        {/* Bottom Terminal Footer (Matches DashboardPage) */}
        <footer
          className={`relative z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-2xs shadow-sm ${
            dark
              ? "border-[#272c38]/90 bg-[#171b24] text-slate-400"
              : "border-slate-300/90 bg-white text-slate-600"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <ShieldAlert
              size={14}
              className={
                dark ? "shrink-0 text-blue-400" : "shrink-0 text-blue-600"
              }
              aria-hidden
            />
            <span>
              Decision support only — not investment advice. Always review risk
              before acting on any setup.
            </span>
          </div>
          <span className="text-[0.6rem] font-bold uppercase tracking-[0.12em] tabular-nums">
            ALL TIMES IN IST
          </span>
        </footer>
      </div>
    </div>
  );
}
