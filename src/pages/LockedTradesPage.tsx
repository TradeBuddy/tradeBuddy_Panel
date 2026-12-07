import { LockedProfitSummary } from "../components/LockedProfitSummary";
import { useId, useState, type ReactNode } from "react";
import {
  Activity,
  AlertCircle,
  AlertOctagon,
  Archive,
  ArrowRight,
  ArrowUpDown,
  ArrowUpRight,
  Bell,
  ChevronRight,
  Clock,
  Eye,
  Gauge,
  Info,
  PauseCircle,
  Radio,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  WifiOff,
  X,
  type LucideIcon,
} from "lucide-react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import {
  LOCKED_LOOKUP_ARGS,
  useArchiveTradeMutation,
  useGetLockedTradesQuery,
} from "../api/tradesApi";
import { BuyAction } from "../components/BuyButton";
import { InfoTip } from "../components/InfoTip";
import { adviceGuide, guide } from "../features/guide/glossary";
import {
  holdingTotals,
  ideaTotals,
  isLockedIdea,
} from "../features/lockedTrades/holdings";
import {
  AUTO_PILOT_RULE_LABEL,
  autoPilotLevelsText,
} from "../features/lockedTrades/autoPilotLevels";
import {
  useGetWatchlistQuery,
  useRemoveFromWatchlistMutation,
} from "../api/watchlistApi";
import type {
  LockedTradeDto,
  LockedTradeFilter,
  LockedTradeSort,
  WatchlistItemDto,
} from "../api/types";
import { useAppTheme } from "../features/theme/ThemeProvider";
import {
  DISPLAY_META,
  PNL_KIND_LABEL,
  SEVERITY_PILL,
  STATE_LABEL,
  STATUS_META,
  TONE_CLASS,
  dateTime,
  displayStatusOf,
  label,
  legText,
  lockTitle,
  money,
  openEndedProfit,
  recommendationMeta,
  percentChange,
  onlyEntryCost,
  plainStatus,
  price,
  ratio,
  rulesPnl,
  signedMoney,
  timeAgo,
  timeToExpiry,
} from "../features/lockedTrades/format";

/** STOCKS = followed stocks only; everything else filters the locked setups on the server. */
type WatchFilter = LockedTradeFilter | "STOCKS";

interface FilterChipMeta {
  value: WatchFilter;
  label: string;
  icon: LucideIcon;
  tone: "cyan" | "indigo" | "profit" | "warn" | "loss" | "muted";
}

const SCOPE_FILTERS: FilterChipMeta[] = [
  { value: "WATCHING", label: "All watching", icon: Eye, tone: "cyan" },
  { value: "STOCKS", label: "Followed stocks", icon: Star, tone: "indigo" },
  { value: "CLOSED", label: "Removed / closed", icon: Archive, tone: "muted" },
];

const GRADE_FILTERS: FilterChipMeta[] = [
  { value: "HIGH", label: "High grade", icon: ShieldCheck, tone: "profit" },
  { value: "MEDIUM", label: "Medium grade", icon: Activity, tone: "warn" },
  { value: "LOW", label: "Low grade", icon: AlertCircle, tone: "loss" },
];

const SIGNAL_FILTERS: FilterChipMeta[] = [
  {
    value: "PROFIT_TARGET",
    label: "Profit target reached",
    icon: Target,
    tone: "profit",
  },
  { value: "WEAKENING", label: "Weakening", icon: TrendingDown, tone: "warn" },
  {
    value: "INVALID",
    label: "Invalid / expired",
    icon: AlertOctagon,
    tone: "loss",
  },
  { value: "EXPIRY", label: "Expiry approaching", icon: Clock, tone: "warn" },
  { value: "STALE", label: "Stale data", icon: WifiOff, tone: "muted" },
  { value: "PAUSED", label: "Paused", icon: PauseCircle, tone: "muted" },
];

const FILTER_CHIP_ACTIVE_DARK: Record<FilterChipMeta["tone"], string> = {
  cyan: "border-blue-400/70 bg-blue-500/20 text-blue-200 shadow-sm",
  indigo: "border-blue-400/70 bg-blue-500/20 text-blue-200 shadow-sm",
  profit: "border-emerald-400/70 bg-emerald-500/20 text-emerald-200 shadow-sm",
  warn: "border-amber-400/70 bg-amber-500/20 text-amber-200 shadow-sm",
  loss: "border-rose-400/70 bg-rose-500/20 text-rose-200 shadow-sm",
  muted: "border-slate-500/70 bg-slate-700/60 text-slate-100 shadow-sm",
};

const FILTER_CHIP_ACTIVE_LIGHT: Record<FilterChipMeta["tone"], string> = {
  cyan: "border-blue-600 bg-blue-600 text-white shadow-sm",
  indigo: "border-blue-600 bg-blue-600 text-white shadow-sm",
  profit: "border-emerald-600 bg-emerald-600 text-white shadow-sm",
  warn: "border-amber-500 bg-amber-500 text-white shadow-sm",
  loss: "border-rose-600 bg-rose-600 text-white shadow-sm",
  muted: "border-[#363d4d] bg-slate-700 text-white shadow-sm",
};

const FILTER_ICON_COLOR: Record<FilterChipMeta["tone"], string> = {
  cyan: "text-blue-700 dark:text-blue-400",
  indigo: "text-blue-700 dark:text-blue-400",
  profit: "text-emerald-700 dark:text-emerald-400",
  warn: "text-amber-700 dark:text-amber-400",
  loss: "text-rose-700 dark:text-rose-400",
  muted: "text-slate-600 dark:text-slate-400",
};

const SORTS: Array<{ value: LockedTradeSort; label: string }> = [
  { value: "urgency", label: "Alert urgency" },
  { value: "latest", label: "Latest change" },
  { value: "pnl", label: "Estimated P&L" },
  { value: "risk", label: "Risk (max loss)" },
  { value: "expiry", label: "Expiry" },
  { value: "confidence", label: "Confidence" },
];

const PAGE_SIZE = 20;

/** Statuses worth naming next to the badge on the detail page - the nuance the 4-state badge leaves out. */
const DETAIL_ONLY = new Set([
  "IMPROVING",
  "WEAKENING",
  "EXPIRY_APPROACHING",
  "DATA_STALE",
  "PAUSED",
  "INVALID",
  "EXPIRED",
  "ARCHIVED",
]);

const CARD_TOP_BAR: Record<string, string> = {
  good: "bg-gradient-to-r from-emerald-500 via-blue-400 to-blue-500",
  info: "bg-gradient-to-r from-blue-400 via-sky-500 to-blue-500",
  warn: "bg-gradient-to-r from-amber-500 via-orange-400 to-transparent",
  bad: "bg-gradient-to-r from-rose-500 via-pink-500 to-transparent",
  muted: "bg-gradient-to-r from-slate-500 to-transparent",
};

const CARD_CORNER_WASH_LIGHT: Record<string, string> = {
  good: "bg-transparent",
  info: "bg-transparent",
  warn: "bg-transparent",
  bad: "bg-transparent",
  muted: "bg-transparent",
};

const CARD_CORNER_WASH_DARK: Record<string, string> = {
  good: "bg-transparent",
  info: "bg-transparent",
  warn: "bg-transparent",
  bad: "bg-transparent",
  muted: "bg-transparent",
};

/* ── Shared Dashboard Section Header ─────────────────────────────────── */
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
    <div className="locked-section-header mb-2.5 flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span
          className="h-3.5 w-1 shrink-0 rounded-full bg-[#2962ff]"
          aria-hidden
        />
        <h2
          className={`m-0 shrink-0 text-[0.68rem] font-extrabold uppercase tracking-[0.16em] ${
            dark ? "text-slate-300" : "text-slate-600"
          }`}
        >
          {children}
        </h2>
        <span
          className={`hidden h-px flex-1 sm:block ${
            dark
              ? "bg-gradient-to-r from-slate-800/90 to-transparent"
              : "bg-gradient-to-r from-slate-200 to-transparent"
          }`}
          aria-hidden
        />
      </div>
      {aside}
    </div>
  );
}

/* ── Compact KPI Mini Sparkline SVG (Matches DashboardPage & RadarPage) ─ */
function KpiMiniCurve({
  color,
  variant,
}: {
  color: string;
  variant: "rise" | "wave" | "pulse" | "dip";
}) {
  const uid = useId().replace(/:/g, "");
  const path =
    variant === "rise"
      ? "M2 20 C 12 19, 18 13, 28 14 C 38 15, 44 6, 54 7 C 62 8, 68 3, 74 4"
      : variant === "wave"
        ? "M2 14 C 12 18, 22 7, 34 10 C 44 13, 54 5, 64 9 C 69 11, 72 8, 74 7"
        : variant === "pulse"
          ? "M2 16 L 14 16 L 22 9 L 30 19 L 40 6 L 50 15 L 62 10 L 74 11"
          : "M2 6 C 14 8, 22 17, 34 14 C 46 11, 56 19, 74 16";
  const area = `${path} L 74 24 L 2 24 Z`;
  return (
    <svg
      viewBox="0 0 76 24"
      className="h-6 w-[76px] shrink-0 overflow-visible"
      aria-hidden
    >
      <defs>
        <linearGradient id={uid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${uid})`} />
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** The card badge (Active / Target reached / Review now / Closed); `detail` also names the monitor's finer status. */
export function StatusChip({
  trade,
  detail = false,
}: {
  trade: Pick<LockedTradeDto, "displayStatus" | "monitorStatus" | "tradeState">;
  detail?: boolean;
}) {
  const badge = DISPLAY_META[displayStatusOf(trade)];
  const fine = STATUS_META[trade.monitorStatus] ?? {
    label: label(trade.monitorStatus),
    tone: "muted" as const,
  };
  return (
    <>
      <span
        className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-2xs font-bold ${TONE_CLASS[badge.tone]}`}
        title={`Monitor: ${fine.label}`}
      >
        {badge.label}
      </span>
      <InfoTip entry={guide("status", displayStatusOf(trade))} />
      {detail && DETAIL_ONLY.has(trade.monitorStatus) && (
        <span className="inline-flex items-center gap-1 text-2xs font-semibold text-ink-muted">
          {fine.label}
          <InfoTip entry={guide("status", trade.monitorStatus)} />
        </span>
      )}
    </>
  );
}


/** The P&L figure - always says which kind it is, and shows nothing when it can't be trusted. */
export function PnlFigure({
  trade,
  showNote = true,
  size = "md",
}: {
  trade: LockedTradeDto;
  showNote?: boolean;
  size?: "md" | "lg";
}) {
  const { dark } = useAppTheme();
  const { value, kind, note } = trade.pnl;
  const big = size === "lg" ? "text-xl sm:text-2xl" : "text-sm";
  if (value === null || kind === null) {
    return (
      <div className="text-right">
        <span className="text-[0.58rem] font-extrabold uppercase tracking-wider text-slate-400">
          P&amp;L
        </span>
        <strong
          className={`block ${big} font-extrabold ${dark ? "text-slate-300" : "text-slate-600"}`}
        >
          Not available
        </strong>
        <span className="block max-w-[260px] text-2xs text-slate-400">
          {note}
        </span>
      </div>
    );
  }
  const flat =
    kind === "SIMULATED" &&
    trade.pnl.costs?.total != null &&
    Math.abs(value) < trade.pnl.costs.total;
  // A new position that has only paid its spread: grey "entry cost", not a red loss.
  const entryOnly = !flat && onlyEntryCost(trade, value);
  return (
    <div className="text-right" title={note}>
      <span className="inline-flex items-center gap-1 text-[0.58rem] font-extrabold uppercase tracking-wider text-slate-400">
        {PNL_KIND_LABEL[kind]}
        {trade.pnl.atClose ? " · at last close" : ""}
        <InfoTip
          entry={guide("money", trade.pnl.atClose ? "AT_CLOSE" : kind)}
        />
      </span>
      <strong
        className={`block ${big} font-extrabold tracking-tight tabular-nums ${
          flat || entryOnly
            ? dark
              ? "text-slate-300"
              : "text-slate-600"
            : value >= 0
              ? `text-profit ${dark ? "!text-emerald-400" : "!text-emerald-600"}`
              : `text-loss ${dark ? "!text-rose-400" : "!text-rose-600"}`
        }`}
      >
        {signedMoney(value)}
      </strong>
      {flat && (
        <span className="block text-2xs text-slate-400">
          ≈ flat - smaller move than trade cost
        </span>
      )}
      {entryOnly && (
        <span className="block text-2xs text-slate-400">
          entry cost (spread) - not a loss; the market hasn&apos;t moved against you
        </span>
      )}
      <AfterCosts trade={trade} />
      {showNote && (
        <span className="block max-w-[260px] text-2xs text-slate-400">
          {note}
        </span>
      )}
      {kind === "SIMULATED" &&
        value < 0 &&
        trade.pnl.pnlNetExecutable === undefined && (
          <span className="block max-w-[260px] text-[0.65rem] text-slate-400">
            Untraded idea. Bid/ask spread can create a starting loss; the
            monitor recommendation checks if action is needed.
          </span>
        )}
    </div>
  );
}

function AfterCosts({ trade }: { trade: LockedTradeDto }) {
  const { dark } = useAppTheme();
  const { value, pnlNetExecutable: net, costs } = trade.pnl;
  if (
    net === null ||
    net === undefined ||
    value === null ||
    Math.abs(value - net) < 1
  )
    return null;
  const parts = costs
    ? [
        costs.entrySpread ? `entry spread ${money(costs.entrySpread)}` : null,
        costs.exitSpread ? `exit spread ${money(costs.exitSpread)}` : null,
        costs.charges ? `charges ${money(costs.charges)}` : null,
      ]
        .filter(Boolean)
        .join(" + ")
    : "";
  return (
    <span
      className={`block text-[0.65rem] tabular-nums ${dark ? "text-slate-400" : "text-slate-500"}`}
      title={
        parts
          ? `Difference: ${parts}. Exit rules use this after-cost value.`
          : "Exit rules use this after-cost value."
      }
    >
      After spread &amp; charges:{" "}
      <strong className={onlyEntryCost(trade, net) ? (dark ? "text-slate-300" : "text-slate-600") : net >= 0 ? "text-emerald-500" : "text-rose-500"}>
        {signedMoney(net)}
      </strong>{" "}
      <InfoTip entry={guide("money", "AFTER_COSTS")} />
    </span>
  );
}

/** Auto-pilot's own exit rule for a position it manages - what it will actually book and cut at. */
export function AutoPilotLevelsLine({ trade }: { trade: LockedTradeDto }) {
  const { dark } = useAppTheme();
  if (!trade.autoPilot) return null;
  const { target, stop, when } = autoPilotLevelsText(
    trade.autoPilot,
    trade.underlyingSymbol,
  );
  return (
    <p
      className={`mt-2 mb-0 text-2xs ${dark ? "text-slate-300" : "text-slate-600"}`}
      title={trade.autoPilot.detail}
    >
      <strong className={dark ? "text-white" : "text-slate-900"}>
        {AUTO_PILOT_RULE_LABEL[trade.autoPilot.rule]}:
      </strong>{" "}
      books at <strong className="text-emerald-500">{target}</strong> · cuts at{" "}
      <strong className="text-rose-500">{stop}</strong>
      {when ? ` · ${when}` : ""}{" "}
      <span className="text-slate-400">(after charges)</span>
    </p>
  );
}

/** Where the P&L sits between risk limit and target. */
export function RangeBar({ trade }: { trade: LockedTradeDto }) {
  const { dark } = useAppTheme();
  const managed = trade.autoPilot;
  const stop = managed?.stopNetPnl ?? trade.effectiveRules.stopPnl;
  const target = managed?.targetNetPnl ?? trade.effectiveRules.targetPnl;
  if (!(stop < 0) || !(target > 0) || trade.tradeState === "EXITED")
    return null;
  const value = rulesPnl(trade);
  const span = target - stop;
  const zero = Math.min(98, Math.max(2, ((0 - stop) / span) * 100));
  const at =
    value === null
      ? null
      : Math.min(98, Math.max(2, ((value - stop) / span) * 100));
  return (
    <div
      className={`rounded-xl border px-3 py-2 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200/80 bg-slate-50/75"}`}
    >
      <div
        role="meter"
        aria-label="P&L between risk limit and target"
        aria-valuemin={stop}
        aria-valuemax={target}
        aria-valuenow={value ?? undefined}
        aria-valuetext={value === null ? "not available" : signedMoney(value)}
      >
        <svg
          viewBox="0 0 100 14"
          preserveAspectRatio="none"
          className="block h-3.5 w-full overflow-visible"
          aria-hidden
        >
          <defs>
            <linearGradient
              id={`rb-${trade.id}-${dark ? "d" : "l"}`}
              x1="0"
              y1="0"
              x2="1"
              y2="0"
            >
              <stop offset="0%" stopColor={dark ? "#be123c" : "#fecdd3"} />
              <stop
                offset={`${zero}%`}
                stopColor={dark ? "#334155" : "#e2e8f0"}
              />
              <stop offset="100%" stopColor={dark ? "#059669" : "#a7f3d0"} />
            </linearGradient>
          </defs>
          <rect
            x="0"
            y="4"
            width="100"
            height="6"
            rx="3"
            fill={`url(#rb-${trade.id}-${dark ? "d" : "l"})`}
          />
          <line
            x1={zero}
            y1="1.5"
            x2={zero}
            y2="12.5"
            stroke={dark ? "#94a3b8" : "#64748b"}
            strokeWidth="0.9"
          />
          {at !== null && (
            <>
              <circle
                cx={at}
                cy="7"
                r="4.8"
                fill={value! >= 0 ? "#10b981" : "#f43f5e"}
                fillOpacity="0.28"
              />
              <circle
                cx={at}
                cy="7"
                r="3.2"
                fill={value! >= 0 ? "#10b981" : "#ef4444"}
                stroke={dark ? "#12151c" : "#ffffff"}
                strokeWidth="1"
              />
            </>
          )}
        </svg>
      </div>
      <div
        className={`mt-1 flex items-center justify-between text-[0.62rem] font-semibold tabular-nums ${dark ? "text-slate-400" : "text-slate-500"}`}
      >
        <span>Risk limit {money(stop)}</span>
        <span className="text-slate-400">
          {value === null ? "waiting for live prices" : "Break-even (₹0)"}
        </span>
        <span>Target {signedMoney(target)}</span>
      </div>
      {trade.pnl.pnlNetExecutable !== undefined && (
        <p className="mt-0.5 mb-0 text-center text-[0.6rem] text-slate-400">
          Marker = after spread &amp; charges
        </p>
      )}
    </div>
  );
}

function Stat({
  name,
  from,
  to,
  format = price,
  note,
  invert = false,
  dark,
}: {
  name: string;
  from: number | null | undefined;
  to: number | null | undefined;
  format?: (v: number | null | undefined) => string;
  note?: string;
  invert?: boolean;
  dark: boolean;
}) {
  const change = percentChange(from, to);
  const tone =
    change === null || Math.abs(change) < 0.05
      ? "text-slate-400"
      : change > 0 !== invert
        ? "text-emerald-500"
        : "text-rose-500";
  return (
    <div
      className={`rounded-xl border px-2.5 py-2 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200/90 bg-slate-50/80"}`}
    >
      <span className="block text-[0.54rem] font-extrabold uppercase tracking-wider text-slate-400">
        {name}
      </span>
      <span className="mt-0.5 flex flex-wrap items-baseline gap-x-1 text-[0.76rem] tabular-nums">
        <span
          className={`font-medium ${dark ? "text-slate-400" : "text-slate-500"}`}
        >
          {format(from)}
        </span>
        <span className="text-slate-500" aria-hidden>
          →
        </span>
        <strong
          className={`font-extrabold ${dark ? "text-slate-100" : "text-slate-900"}`}
        >
          {format(to)}
        </strong>
        {change !== null && (
          <span className={`text-[0.62rem] font-bold ${tone}`}>
            {change > 0 ? "+" : ""}
            {change.toFixed(Math.abs(change) < 1 ? 2 : 1)}%
          </span>
        )}
      </span>
      {note && (
        <span className="mt-0.5 block text-[0.58rem] text-slate-400">
          {note}
        </span>
      )}
    </div>
  );
}

function LegChip({
  leg,
  dark,
}: {
  leg: LockedTradeDto["legs"][number];
  dark: boolean;
}) {
  const buy = leg.action === "BUY";
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 font-mono text-[0.64rem] font-bold ${
        buy
          ? dark
            ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
            : "border-emerald-200 bg-emerald-50 text-emerald-800"
          : dark
            ? "border-rose-500/35 bg-rose-500/15 text-rose-300"
            : "border-rose-200 bg-rose-50 text-rose-800"
      }`}
    >
      {legText(leg)}
    </span>
  );
}

/** One locked idea or held position - shared with HoldingsPage. */
export function LockedTradeCard({
  trade,
  actions,
}: {
  trade: LockedTradeDto;
  actions?: ReactNode;
}) {
  const { dark } = useAppTheme();
  const snap = trade.snapshot;
  const current = trade.current;
  const meta = DISPLAY_META[displayStatusOf(trade)];
  const stale = trade.dataStale || !current?.reliable;
  const entryValue =
    current?.entryValuePerUnit ?? snap?.entry.entryPerUnit ?? null;
  const valueNow =
    stale ||
    current?.valuePerUnit === null ||
    current?.valuePerUnit === undefined
      ? null
      : current.valuePerUnit;
  const radarScore = current?.radar?.score ?? null;
  const expiryLeft = timeToExpiry(trade.nearestExpiry);
  const expirySoon =
    current && trade.nearestExpiry ? current.hoursToExpiry <= 48 : false;
  const action = current?.recommendation?.action ?? trade.recommendation;
  const rec = ["CLOSED", "ARCHIVED", "EXPIRED", "PAUSED"].includes(
    trade.monitorStatus,
  )
    ? null
    : recommendationMeta(action, trade.tradeState);
  const plain = adviceGuide(action, trade.tradeState);
  const cardTone = rec?.tone ?? meta.tone;

  return (
    <section
      className={`relative flex h-full flex-col justify-between overflow-hidden rounded-[16px] border transition-all hover:-translate-y-px ${
        dark
          ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_12px_28px_-14px_rgba(0,0,0,0.9)] hover:border-[#363d4d]"
          : "border-slate-300/80 bg-white shadow-[0_1px_2px_rgba(9,14,26,0.04),0_12px_28px_-14px_rgba(15,23,42,0.1)] hover:border-blue-300/90"
      }`}
      aria-label={`${trade.underlyingSymbol} ${label(trade.strategy)}`}
    >
      <div
        className={`h-[3px] w-full shrink-0 ${CARD_TOP_BAR[cardTone] ?? CARD_TOP_BAR.muted}`}
        aria-hidden
      />
      <div
        className={`pointer-events-none absolute inset-0 ${(dark ? CARD_CORNER_WASH_DARK : CARD_CORNER_WASH_LIGHT)[cardTone] ?? ""}`}
        aria-hidden
      />

      <div className="relative z-10 flex flex-1 flex-col gap-3 p-4">
        {/* Top Row: Identity + Status Chips | P&L Figure */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-2.5">
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border text-xs font-extrabold ${
                  dark
                    ? "border-blue-500/35 bg-blue-500/15 text-blue-400"
                    : "border-blue-200 bg-blue-50 text-blue-700"
                }`}
                aria-hidden
              >
                {trade.underlyingSymbol.slice(0, 2)}
              </span>
              <div className="min-w-0">
                <Link
                  to={`/trades/${trade.id}`}
                  className={`block truncate text-[0.95rem] font-extrabold tracking-tight no-underline ${
                    dark
                      ? "text-white hover:text-blue-400"
                      : "text-slate-900 hover:text-blue-700"
                  }`}
                >
                  {trade.underlyingSymbol}{" "}
                  <span
                    className={`font-semibold ${dark ? "text-slate-400" : "text-slate-500"}`}
                  >
                    · {lockTitle(trade)}
                  </span>
                </Link>
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  {rec && (
                    <span className="inline-flex items-center gap-1">
                      <span
                        className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-[0.62rem] font-bold ${TONE_CLASS[rec.tone]}`}
                        title="Monitor recommendation"
                      >
                        {rec.label}
                      </span>
                      <InfoTip entry={adviceGuide(action, trade.tradeState)} />
                    </span>
                  )}
                  <StatusChip trade={trade} />
                  <span
                    className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-[0.62rem] font-semibold ${
                      dark
                        ? "border-[#363d4d] bg-slate-800/80 text-slate-300"
                        : "border-slate-200 bg-slate-50 text-slate-600"
                    }`}
                  >
                    {STATE_LABEL[trade.tradeState]}
                  </span>
                  {trade.tradeState === "ENTERED" && (
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[0.62rem] font-semibold ${trade.verification === "BROKER_MATCHED" ? TONE_CLASS.good : "border-slate-500/30 text-slate-400"}`}
                    >
                      {trade.verification === "BROKER_MATCHED"
                        ? "Broker-verified"
                        : "Not broker-verified"}
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[0.62rem] font-semibold ${
                      expirySoon
                        ? TONE_CLASS.warn
                        : dark
                          ? "border-[#363d4d] bg-slate-800/80 text-slate-300"
                          : "border-slate-200 bg-slate-50 text-slate-600"
                    }`}
                  >
                    <Clock size={10} aria-hidden /> {expiryLeft}
                    {trade.nearestExpiry ? ` · ${trade.nearestExpiry}` : ""}
                  </span>
                  {trade.pendingAlerts > 0 && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.62rem] font-bold ${trade.pendingSeverity ? SEVERITY_PILL[trade.pendingSeverity] : "bg-slate-700 text-slate-200"}`}
                    >
                      <Bell size={10} aria-hidden /> {trade.pendingAlerts}{" "}
                      {trade.pendingAlerts === 1 ? "alert" : "alerts"}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {trade.legs.map((leg, index) => (
                <LegChip
                  key={`${leg.instrumentKey}-${index}`}
                  leg={leg}
                  dark={dark}
                />
              ))}
            </div>
          </div>
          <PnlFigure trade={trade} showNote={false} size="lg" />
        </div>

        {/* Action Banner */}
        {rec && plain && (
          <div
            className={`rounded-xl border p-3 ${
              rec.tone === "good"
                ? dark
                  ? "border-emerald-500/35 bg-emerald-950/35 text-slate-100"
                  : "border-emerald-200/90 bg-emerald-50/75 text-slate-900"
                : rec.tone === "warn"
                  ? dark
                    ? "border-amber-500/35 bg-amber-950/30 text-slate-100"
                    : "border-amber-200/90 bg-amber-50/80 text-slate-900"
                  : rec.tone === "bad"
                    ? dark
                      ? "border-rose-500/35 bg-rose-950/35 text-slate-100"
                      : "border-rose-200/90 bg-rose-50/80 text-slate-900"
                    : dark
                      ? "border-blue-500/35 bg-blue-950/30 text-slate-100"
                      : "border-blue-200/90 bg-blue-50/65 text-slate-900"
            }`}
            role="status"
            aria-label={`Action suggestion: ${rec.label}`}
          >
            <div className="flex items-start gap-2">
              <span
                className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full px-1.5 text-[0.6rem] font-black shadow-sm ${
                  rec.tone === "good"
                    ? "bg-emerald-600 text-white"
                    : rec.tone === "warn"
                      ? "bg-amber-500 text-white"
                      : rec.tone === "bad"
                        ? "bg-rose-600 text-white"
                        : "bg-blue-600 text-white"
                }`}
                aria-hidden
              >
                {rec.tone === "good"
                  ? "✓"
                  : rec.tone === "bad"
                    ? "✕"
                    : rec.tone === "warn"
                      ? "!"
                      : "i"}
              </span>
              <div className="min-w-0 flex-1 text-[0.68rem]">
                <span className="font-extrabold uppercase tracking-wide">
                  {rec.tone === "good"
                    ? "Action Suggested: "
                    : rec.tone === "warn"
                      ? "Warning Action: "
                      : rec.tone === "bad"
                        ? "Action Needed: "
                        : "Status: "}
                  {rec.label}
                </span>
                <p
                  className={`mt-0.5 mb-0 leading-relaxed ${dark ? "text-slate-300" : "text-slate-600"}`}
                >
                  {plain.meaning}
                </p>
                {plain.action && (
                  <div
                    className={`mt-1.5 flex flex-wrap items-center gap-1.5 rounded-lg border px-2.5 py-1 ${
                      dark
                        ? "border-[#272c38] bg-[#12151c] text-slate-100"
                        : "border-slate-200/90 bg-white/95 text-slate-900"
                    }`}
                  >
                    <strong
                      className={`font-bold ${dark ? "text-blue-400" : "text-blue-700"}`}
                    >
                      What to do:
                    </strong>
                    <span>{plain.action}</span>
                    {trade.tradeState === "ENTERED" &&
                      [
                        "EXIT",
                        "BOOK_FULL",
                        "BOOK_PARTIAL",
                        "PROTECT_PROFIT",
                      ].includes(action ?? "") && (
                        <span className="font-semibold text-rose-500">
                          → Click the red Exit button to record this close.
                        </span>
                      )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <LockedProfitSummary trade={trade} />
        <RangeBar trade={trade} />
        <AutoPilotLevelsLine trade={trade} />

        {/* Bento Telemetry Pods */}
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          <Stat
            dark={dark}
            name="Value per unit"
            from={entryValue === null ? null : Math.abs(entryValue)}
            to={valueNow === null ? null : Math.abs(valueNow)}
            invert={trade.exitPlan.kind === "CREDIT"}
            note={
              trade.exitPlan.kind === "CREDIT"
                ? "credit at lock → close cost"
                : "paid at lock → current value"
            }
          />
          <Stat
            dark={dark}
            name="Underlying"
            from={snap?.spot}
            to={current?.spot}
          />
          <Stat
            dark={dark}
            name="Model fit"
            from={snap?.baseScore ?? snap?.score}
            to={radarScore}
            format={(v) =>
              v === null || v === undefined ? "—" : String(Math.round(v))
            }
            note={
              radarScore === null
                ? "radar not offering it now"
                : snap?.grade
                  ? `${label(snap.grade.level)} grade at lock`
                  : snap?.confidenceLevel
                    ? `${label(snap.confidenceLevel)} confidence at lock`
                    : undefined
            }
          />
          {openEndedProfit(trade) ? (
            <div
              className={`rounded-xl border px-2.5 py-2 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200/90 bg-slate-50/80"}`}
            >
              <span className="block text-[0.54rem] font-extrabold uppercase tracking-wider text-slate-400">
                Target / risk limit
              </span>
              {trade.autoPilot ? (
                <span
                  className="mt-0.5 block text-[0.76rem] tabular-nums"
                  title={trade.autoPilot.detail}
                >
                  <strong className="text-emerald-500">
                    {
                      autoPilotLevelsText(
                        trade.autoPilot,
                        trade.underlyingSymbol,
                      ).target
                    }
                  </strong>{" "}
                  <span className="text-slate-500">/</span>{" "}
                  <strong className="text-rose-500">
                    {
                      autoPilotLevelsText(
                        trade.autoPilot,
                        trade.underlyingSymbol,
                      ).stop
                    }
                  </strong>
                </span>
              ) : (
                <span className="mt-0.5 block text-[0.76rem] tabular-nums">
                  <strong className="text-emerald-500">
                    {signedMoney(trade.effectiveRules.targetPnl)}
                  </strong>{" "}
                  <span className="text-slate-500">/</span>{" "}
                  <strong className="text-rose-500">
                    {money(trade.effectiveRules.stopPnl)}
                  </strong>
                </span>
              )}
              <span className="mt-0.5 block text-[0.58rem] text-slate-400">
                {trade.autoPilot
                  ? "auto-pilot's own levels"
                  : "open-ended max profit"}
              </span>
            </div>
          ) : (
            <Stat
              dark={dark}
              name="Reward / risk"
              from={snap?.riskRewardRatio}
              to={current?.remainingRiskReward}
              format={ratio}
              note="at lock → remaining"
            />
          )}
        </div>

        {snap && snap.missing.length > 0 && (
          <p className="m-0 text-[0.62rem] text-slate-400">
            Not available at lock: {snap.missing.slice(0, 4).join(", ")}
            {snap.missing.length > 4 ? ` +${snap.missing.length - 4} more` : ""}
          </p>
        )}
      </div>

      {/* Footer Strip */}
      <div
        className={`relative z-10 flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5 text-[0.65rem] ${dark ? "border-[#272c38]/90 bg-[#141820]" : "border-slate-200/80 bg-slate-50/85"}`}
      >
        <span
          className={`flex min-w-0 items-center gap-1.5 ${rec?.tone && rec.tone !== "muted" ? `${TONE_CLASS[rec.tone]} rounded-full border px-2 py-0.5 font-semibold` : dark ? "text-slate-300" : "text-slate-600"}`}
        >
          <Info size={12} className="shrink-0" aria-hidden />
          <span className="truncate">
            {current?.reasons[0] ? plainStatus(current.reasons[0]) : "Waiting for the first check."}
          </span>
        </span>
        <span
          className={`flex flex-wrap items-center gap-2.5 ${dark ? "text-slate-400" : "text-slate-500"}`}
        >
          <span
            className={`inline-flex items-center gap-1.5 ${trade.dataStale ? "font-semibold text-amber-500" : ""}`}
          >
            <i
              className={`inline-block h-1.5 w-1.5 rounded-full ${trade.dataStale ? "bg-amber-500" : current?.marketOpen ? "bg-emerald-500" : "bg-slate-400"}`}
              aria-hidden
            />
            Data {timeAgo(trade.lastQuoteAt)}
            {current && !current.marketOpen ? " · market closed" : ""}
          </span>
          <span>
            Max loss{" "}
            {money(
              trade.maxLoss === null
                ? null
                : trade.maxLoss * (trade.lots - trade.exitedLots),
            )}{" "}
            · {trade.lots - trade.exitedLots} lot
            {trade.lots - trade.exitedLots === 1 ? "" : "s"}
          </span>
          <span>Locked {dateTime(trade.lockedAt)}</span>
          {actions}
          <Link
            to={`/trades/${trade.id}`}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[0.68rem] font-bold no-underline transition-colors ${
              dark
                ? "border-[#363d4d] bg-[#12151c] text-blue-400 hover:border-blue-400"
                : "border-slate-200 bg-white text-blue-700 hover:border-blue-300"
            }`}
          >
            Details <ChevronRight size={12} aria-hidden />
          </Link>
        </span>
      </div>
    </section>
  );
}

/** Pro KPI Telemetry Strip matching DashboardPage & RadarPage. */
function SummaryStrip({
  items,
  follows,
  dark,
}: {
  items: LockedTradeDto[];
  follows: number;
  dark: boolean;
}) {
  if (items.length === 0 && follows === 0) return null;
  const ideas = ideaTotals(items);
  const held = holdingTotals(items);
  const ideaCosts = items
    .filter((t) => isLockedIdea(t) && t.pnl.kind === "SIMULATED")
    .reduce<
      number | null
    >((total, t) => (total === null || t.pnl.costs?.total == null ? null : total + t.pnl.costs.total), 0);
  const ideasFlat =
    ideas.simulated !== null &&
    ideaCosts !== null &&
    ideaCosts > 0 &&
    Math.abs(ideas.simulated) < ideaCosts;

  const tiles: Array<{
    title: string;
    value: string;
    tone: string;
    sub: string;
    badgeText: string;
    badgeTone: string;
    icon: LucideIcon;
    iconBg: string;
    stroke: string;
    curve: "rise" | "wave" | "pulse" | "dip";
  }> = [
    {
      title: "Watching",
      value: String(ideas.count + follows),
      tone: dark ? "text-white" : "text-slate-900",
      sub: `${ideas.count} setup${ideas.count === 1 ? "" : "s"} locked · ${follows} stock${follows === 1 ? "" : "s"} followed`,
      badgeText: "Live Scope",
      badgeTone: dark
        ? "border-blue-500/35 bg-blue-500/15 text-blue-400"
        : "border-blue-200 bg-blue-50 text-blue-700",
      icon: Eye,
      iconBg: dark
        ? "bg-blue-500/15 text-blue-400 ring-1 ring-blue-500/30"
        : "bg-blue-50 text-blue-600 ring-1 ring-blue-200",
      stroke: "#2962ff",
      curve: "rise",
    },
    {
      title: "Need attention",
      value: String(ideas.attention),
      tone: ideas.attention
        ? dark
          ? "text-rose-400"
          : "text-rose-700"
        : dark
          ? "text-emerald-400"
          : "text-emerald-700",
      sub: ideas.attention
        ? "review, target or urgent alert"
        : "nothing needs you now",
      badgeText: ideas.attention ? "Action Queue" : "Healthy",
      badgeTone: ideas.attention
        ? dark
          ? "border-rose-500/35 bg-rose-500/15 text-rose-300"
          : "border-rose-200 bg-rose-50 text-rose-700"
        : dark
          ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
          : "border-emerald-200 bg-emerald-50 text-emerald-700",
      icon: AlertCircle,
      iconBg: ideas.attention
        ? dark
          ? "bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30"
          : "bg-rose-50 text-rose-600 ring-1 ring-rose-200"
        : dark
          ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
          : "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200",
      stroke: ideas.attention ? "#f43f5e" : "#10b981",
      curve: ideas.attention ? "pulse" : "wave",
    },
    {
      title: "Ideas (simulated)",
      value: ideas.simulated === null ? "—" : signedMoney(ideas.simulated),
      tone:
        ideas.simulated === null || ideasFlat
          ? dark
            ? "text-slate-200"
            : "text-slate-700"
          : ideas.simulated >= 0
            ? "text-emerald-400"
            : "text-rose-400",
      sub: ideasFlat
        ? "≈ flat - less than trade cost"
        : "not traded - not portfolio P&L",
      badgeText: "Paper Track",
      badgeTone: dark
        ? "border-blue-500/35 bg-blue-500/15 text-blue-300"
        : "border-blue-200 bg-blue-50 text-blue-700",
      icon: Activity,
      iconBg: dark
        ? "bg-blue-500/15 text-blue-300 ring-1 ring-blue-500/30"
        : "bg-blue-50 text-blue-600 ring-1 ring-blue-200",
      stroke:
        ideas.simulated !== null && ideas.simulated < 0 ? "#f43f5e" : "#818cf8",
      curve: ideas.simulated !== null && ideas.simulated < 0 ? "dip" : "rise",
    },
    {
      title: "Holdings (estimated)",
      value: held.count && held.pnl !== null ? signedMoney(held.pnl) : "—",
      tone:
        held.pnl === null
          ? dark
            ? "text-slate-200"
            : "text-slate-700"
          : held.pnl >= 0
            ? "text-emerald-400"
            : "text-rose-400",
      sub: held.count
        ? `${held.count} bought - on Current Holdings`
        : "nothing bought yet",
      badgeText: "Live Positions",
      badgeTone: dark
        ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
        : "border-amber-200 bg-amber-50 text-amber-800",
      icon: ShieldCheck,
      iconBg: dark
        ? "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30"
        : "bg-amber-50 text-amber-600 ring-1 ring-amber-200",
      stroke: held.pnl !== null && held.pnl < 0 ? "#f43f5e" : "#f59e0b",
      curve: held.pnl !== null && held.pnl < 0 ? "dip" : "wave",
    },
  ];

  return (
    <div
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
      aria-label="Watchlist summary"
    >
      {tiles.map((t) => {
        const Icon = t.icon;
        return (
          <div
            key={t.title}
            className={`relative flex flex-col justify-between gap-2 overflow-hidden rounded-[14px] border px-3.5 py-3 transition-colors ${
              dark
                ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.8)] hover:border-[#363d4d]"
                : "border-slate-200/90 bg-white shadow-sm hover:border-slate-300"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${t.iconBg}`}
              >
                <Icon size={13} aria-hidden />
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[0.58rem] font-extrabold uppercase tracking-wider ${t.badgeTone}`}
              >
                {t.badgeText}
              </span>
            </div>

            <div className="flex items-end justify-between gap-2">
              <div className="min-w-0">
                <span
                  className={`block truncate text-[0.6rem] font-extrabold uppercase tracking-[0.11em] ${dark ? "text-slate-400" : "text-slate-500"}`}
                >
                  {t.title}
                </span>
                <strong
                  className={`mt-0.5 block text-[1.28rem] font-extrabold leading-tight tracking-tight tabular-nums ${t.tone}`}
                >
                  {t.value}
                </strong>
                <span
                  className={`mt-0.5 block truncate text-[0.62rem] ${dark ? "text-slate-400" : "text-slate-500"}`}
                >
                  {t.sub}
                </span>
              </div>
              <KpiMiniCurve color={t.stroke} variant={t.curve} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ideaCaution(trade: LockedTradeDto): string | undefined {
  if (trade.dataStale)
    return "Its live prices are stale - check the price in your broker first.";
  const action = trade.current?.recommendation?.action ?? trade.recommendation;
  if (!action || action === "HOLD") return undefined;
  return `The latest check says "${recommendationMeta(action, "IDEA")?.label ?? label(action)}" - the setup isn't what it was when you added it.`;
}

function IdeaActions({
  trade,
  dark,
}: {
  trade: LockedTradeDto;
  dark: boolean;
}) {
  const [archive, archiveState] = useArchiveTradeMutation();
  if (!isLockedIdea(trade)) return null;
  return (
    <>
      <BuyAction
        symbol={trade.underlyingSymbol}
        strategy={trade.strategy}
        legs={trade.legs}
        maxLossPerLot={trade.maxLoss}
        idea={trade}
        notReadyNote={ideaCaution(trade)}
      />
      <button
        type="button"
        disabled={archiveState.isLoading}
        onClick={() =>
          void archive({ id: trade.id, reason: "Removed from watchlist" })
        }
        aria-label={`Remove ${trade.underlyingSymbol} ${trade.strategy} from watchlist`}
        title="Stops monitoring it - kept in your history"
        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[0.68rem] font-bold transition-colors disabled:opacity-45 cursor-pointer ${
          dark
            ? "border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
            : "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
        }`}
      >
        <Trash2 size={12} aria-hidden /> Remove
      </button>
    </>
  );
}

const DIRECTION: Record<string, string> = {
  UP: "Bullish",
  DOWN: "Bearish",
  NEUTRAL: "Sideways",
  UNCERTAIN: "Uncertain",
};
const GRADE_TONE: Record<string, "good" | "warn" | "bad"> = {
  HIGH: "good",
  MEDIUM: "warn",
  LOW: "bad",
};

/** Compact Dashboard-aligned Bento Card for a followed stock. */
function WatchlistCard({
  item,
  onRemove,
  removing,
  dark,
}: {
  item: WatchlistItemDto;
  onRemove: () => void;
  removing: boolean;
  dark: boolean;
}) {
  const then = item.then ?? null;
  const now = item.now ?? null;
  const tone = item.radar
    ? item.radar.status === "READY"
      ? "good"
      : "info"
    : "muted";
  const move = percentChange(then?.spot, now?.spot);
  const setupLink = `/opportunity/${item.underlyingSymbol}/${item.radar?.strategy ?? item.strategy ?? "best"}`;
  const direction = (value: { direction: string } | null | undefined) =>
    value ? (DIRECTION[value.direction] ?? label(value.direction)) : "—";
  const isUp = move !== null ? move >= 0 : true;
  const isFlat = move === null || Math.abs(move) < 0.05;

  const hasSpots = then?.spot != null && now?.spot != null;
  const deltaEndX =
    move === null ? 50 : Math.min(92, Math.max(8, 50 + move * 8));

  return (
    <section
      className={`group relative flex h-full flex-col justify-between overflow-hidden rounded-[16px] border transition-all hover:-translate-y-px ${
        dark
          ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_12px_28px_-14px_rgba(0,0,0,0.9)] hover:border-[#363d4d]"
          : "border-slate-300/80 bg-white shadow-[0_1px_2px_rgba(9,14,26,0.04),0_12px_28px_-14px_rgba(15,23,42,0.1)] hover:border-blue-300/90"
      }`}
      aria-label={`Watching ${item.underlyingSymbol}`}
    >
      <div
        className={`h-[3px] w-full shrink-0 ${CARD_TOP_BAR[tone] ?? CARD_TOP_BAR.muted}`}
        aria-hidden
      />
      <div
        className={`pointer-events-none absolute inset-0 ${(dark ? CARD_CORNER_WASH_DARK : CARD_CORNER_WASH_LIGHT)[tone] ?? ""}`}
        aria-hidden
      />

      <div className="relative z-10 flex flex-1 flex-col gap-3 p-4">
        {/* Top Row: Identity + Badges | Compact Spot Pod */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border text-xs font-extrabold ${
                dark
                  ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
                  : "border-amber-200 bg-amber-50 text-amber-700"
              }`}
              aria-hidden
            >
              {item.underlyingSymbol.slice(0, 2)}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-1.5">
                <Link
                  to={setupLink}
                  className={`truncate text-[0.95rem] font-extrabold tracking-tight no-underline ${
                    dark
                      ? "text-white hover:text-blue-400"
                      : "text-slate-900 hover:text-blue-700"
                  }`}
                >
                  {item.underlyingSymbol}
                </Link>
                <span
                  className={`text-[0.72rem] font-semibold ${dark ? "text-slate-400" : "text-slate-500"}`}
                >
                  ·{" "}
                  {item.radar
                    ? item.radar.strategyLabel
                    : item.strategy
                      ? label(item.strategy)
                      : "Monitoring for qualifying setup"}
                </span>
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-1">
                <span
                  className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[0.62rem] font-bold ${
                    dark
                      ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
                      : "border-amber-200 bg-amber-50 text-amber-700"
                  }`}
                >
                  <Star size={10} fill="currentColor" aria-hidden /> Watchlist
                </span>
                {item.radar && (
                  <span
                    className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-[0.62rem] font-bold ${TONE_CLASS[tone]}`}
                  >
                    {label(item.radar.status)}
                  </span>
                )}
                {item.radar?.grade && (
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[0.62rem] font-bold ${TONE_CLASS[GRADE_TONE[item.radar.grade] ?? "muted"]}`}
                  >
                    {label(item.radar.grade)}
                  </span>
                )}
                {item.newSetup && (
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[0.62rem] font-bold ${TONE_CLASS.good}`}
                  >
                    New setup since added
                  </span>
                )}
                {item.addedBy === "AUTO_PILOT" && (
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[0.62rem] font-bold ${TONE_CLASS.good}`}
                    title={item.autoPilotReason ?? undefined}
                  >
                    Auto-pilot · buys when Ready
                  </span>
                )}
                {item.dataStatus && item.dataStatus !== "LIVE" && (
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[0.62rem] font-semibold ${TONE_CLASS.warn}`}
                  >
                    {label(item.dataStatus)}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div
            className={`flex flex-col items-end rounded-xl border px-3 py-1.5 shrink-0 ${
              dark
                ? "border-[#272c38]/90 bg-[#12151c]"
                : "border-slate-200/90 bg-slate-50/85"
            }`}
          >
            <span className="text-[0.54rem] font-extrabold uppercase tracking-wider text-slate-400">
              Current Spot
            </span>
            <strong
              className={`text-[1.05rem] font-extrabold leading-tight tracking-tight tabular-nums ${dark ? "text-white" : "text-slate-950"}`}
            >
              {price(now?.spot)}
            </strong>
            {move !== null && (
              <span
                className={`mt-0.5 inline-flex items-center gap-1 text-[0.6rem] font-bold tabular-nums ${
                  isFlat
                    ? dark
                      ? "text-slate-400"
                      : "text-slate-600"
                    : isUp
                      ? dark
                        ? "text-emerald-400"
                        : "text-emerald-700"
                      : dark
                        ? "text-rose-400"
                        : "text-rose-700"
                }`}
              >
                {!isFlat &&
                  (isUp ? (
                    <TrendingUp size={10} aria-hidden />
                  ) : (
                    <TrendingDown size={10} aria-hidden />
                  ))}
                {move > 0 ? "+" : ""}
                {move.toFixed(2)}% since added
              </span>
            )}
          </div>
        </div>

        {/* Balanced 4-Tile Bento Snapshot Strip */}
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          <Stat
            dark={dark}
            name="Underlying"
            from={then?.spot}
            to={now?.spot}
          />
          <Stat
            dark={dark}
            name="Model fit"
            from={then?.setup?.score}
            to={now?.setup?.score}
            format={(v) =>
              v === null || v === undefined ? "—" : String(Math.round(v))
            }
            note={now?.setup ? undefined : "awaiting setup"}
          />
          <div
            className={`rounded-xl border px-2.5 py-2 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200/90 bg-slate-50/80"}`}
          >
            <span className="block text-[0.54rem] font-extrabold uppercase tracking-wider text-slate-400">
              Best setup
            </span>
            <span className="mt-0.5 flex flex-wrap items-baseline gap-x-1 text-[0.76rem]">
              <span
                className={`font-medium ${dark ? "text-slate-400" : "text-slate-500"}`}
              >
                {then?.setup?.label ?? "—"}
              </span>
              <span className="text-slate-500" aria-hidden>
                →
              </span>
              <strong
                className={`font-extrabold ${dark ? "text-slate-100" : "text-slate-900"}`}
              >
                {now?.setup?.label ?? "None yet"}
              </strong>
            </span>
          </div>
          <div
            className={`rounded-xl border px-2.5 py-2 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200/90 bg-slate-50/80"}`}
          >
            <span className="block text-[0.54rem] font-extrabold uppercase tracking-wider text-slate-400">
              Prediction
            </span>
            <span className="mt-0.5 flex flex-wrap items-baseline gap-x-1 text-[0.76rem]">
              <span
                className={`font-medium ${dark ? "text-slate-400" : "text-slate-500"}`}
              >
                {direction(then?.prediction)}
              </span>
              <span className="text-slate-500" aria-hidden>
                →
              </span>
              <strong
                className={`font-extrabold ${dark ? "text-slate-100" : "text-slate-900"}`}
              >
                {direction(now?.prediction)}
              </strong>
            </span>
          </div>
        </div>

        {/* Compact Drift Bar + Activity Timeline */}
        {(hasSpots ||
          (item.changes && item.changes.length > 0) ||
          (item.addedBy === "AUTO_PILOT" && item.autoPilotReason)) && (
          <div
            className={`flex flex-col gap-2 rounded-xl border p-2.5 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200/80 bg-slate-50/75"}`}
          >
            {hasSpots && (
              <div
                className={`flex items-center gap-2 text-[0.6rem] font-bold tabular-nums ${dark ? "text-slate-400" : "text-slate-500"}`}
              >
                <span className="shrink-0">Added {price(then?.spot)}</span>
                <svg
                  viewBox="0 0 100 10"
                  className="h-2.5 flex-1 overflow-visible"
                  aria-hidden
                >
                  <rect
                    x="0"
                    y="3.5"
                    width="100"
                    height="3"
                    rx="1.5"
                    fill={dark ? "#1e293b" : "#e2e8f0"}
                  />
                  <line
                    x1="50"
                    y1="1"
                    x2="50"
                    y2="9"
                    stroke={dark ? "#64748b" : "#94a3b8"}
                    strokeWidth="1"
                  />
                  <rect
                    x={Math.min(50, deltaEndX)}
                    y="3.5"
                    width={Math.max(2, Math.abs(deltaEndX - 50))}
                    height="3"
                    rx="1.5"
                    fill={isUp ? "#10b981" : "#ef4444"}
                  />
                  <circle
                    cx={deltaEndX}
                    cy="5"
                    r="3"
                    fill={isUp ? "#10b981" : "#ef4444"}
                    stroke={dark ? "#12151c" : "#ffffff"}
                    strokeWidth="1"
                  />
                </svg>
                <span
                  className={`shrink-0 ${isFlat ? "" : isUp ? "text-emerald-500" : "text-rose-500"}`}
                >
                  Now {price(now?.spot)}
                </span>
              </div>
            )}

            <div
              className={`flex flex-wrap items-center justify-between gap-2 ${hasSpots ? `border-t pt-2 ${dark ? "border-[#272c38]/80" : "border-slate-200/80"}` : ""}`}
            >
              <div className="min-w-0 flex-1">
                <span className="block text-[0.56rem] font-extrabold uppercase tracking-wider text-slate-400">
                  {item.addedBy === "AUTO_PILOT"
                    ? "Since auto-pilot added it"
                    : "Since you added it"}{" "}
                  {then ? `· ${dateTime(then.at)}` : ""}
                </span>
                {item.changes && item.changes.length > 0 ? (
                  <ul
                    className={`mt-1 mb-0 flex flex-wrap list-none gap-x-4 gap-y-1 pl-0 text-[0.68rem] ${dark ? "text-slate-300" : "text-slate-700"}`}
                  >
                    {item.changes.map((change) => (
                      <li
                        key={change}
                        className="inline-flex items-center gap-1.5"
                      >
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${isUp ? "bg-emerald-500" : "bg-rose-500"}`}
                          aria-hidden
                        />
                        <span>{change}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p
                    className={`mt-0.5 mb-0 text-[0.68rem] ${dark ? "text-slate-400" : "text-slate-500"}`}
                  >
                    Monitoring live spot &amp; option chains for qualifying
                    setups.
                  </p>
                )}
              </div>

              {item.addedBy === "AUTO_PILOT" && item.autoPilotReason && (
                <p
                  className={`m-0 rounded-lg border px-2.5 py-1 text-[0.66rem] ${dark ? "border-blue-500/30 bg-blue-500/10 text-blue-200" : "border-blue-200/80 bg-blue-50/60 text-slate-800"}`}
                >
                  {item.autoPilotReason}
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer Action Bar */}
      <div
        className={`relative z-10 flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5 text-[0.65rem] ${dark ? "border-[#272c38]/90 bg-[#141820]" : "border-slate-200/80 bg-slate-50/85"}`}
      >
        <span
          className={`flex min-w-0 items-center gap-1.5 ${dark ? "text-slate-300" : "text-slate-600"}`}
        >
          <Info
            size={12}
            className={`shrink-0 ${dark ? "text-blue-400" : "text-blue-500"}`}
            aria-hidden
          />
          <span className="truncate">
            {item.radar ? (
              <>
                Radar now: {item.radar.strategyLabel} · model fit{" "}
                {Math.round(item.radar.score)} ·{" "}
                {timeAgo(item.radar.lastRecalculated)}
              </>
            ) : (
              item.note
            )}
          </span>
        </span>
        <span
          className={`flex flex-wrap items-center gap-2 ${dark ? "text-slate-400" : "text-slate-500"}`}
        >
          <span>Added {dateTime(item.createdAt)}</span>
          {item.radar?.legs?.length ? (
            <BuyAction
              symbol={item.underlyingSymbol}
              strategy={item.radar.strategy}
              legs={item.radar.legs}
              entryPerUnit={item.radar.entryPerUnit ?? undefined}
              maxLossPerLot={item.radar.maxLoss}
              notReadyNote={
                item.radar.status === "READY"
                  ? undefined
                  : `The radar shows it as ${label(item.radar.status)}, not Ready - it hasn't passed every entry check.`
              }
            />
          ) : null}
          <button
            type="button"
            disabled={removing}
            onClick={onRemove}
            aria-label={`Remove ${item.underlyingSymbol} from watchlist`}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[0.68rem] font-bold transition-colors disabled:opacity-45 cursor-pointer ${
              dark
                ? "border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                : "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
            }`}
          >
            <Trash2 size={12} aria-hidden /> Remove
          </button>
          <Link
            to={setupLink}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[0.68rem] font-bold no-underline transition-colors ${
              dark
                ? "border-[#363d4d] bg-[#12151c] text-blue-400 hover:border-blue-400"
                : "border-slate-200 bg-white text-blue-700 hover:border-blue-300"
            }`}
          >
            Details <ArrowUpRight size={12} aria-hidden />
          </Link>
        </span>
      </div>
    </section>
  );
}

/* ── Sticky Right Sidebar: Watchlist Intelligence (Matches RadarPage & DashboardPage) ── */
function WatchlistHealthGauge({
  healthyCount,
  attentionCount,
  followedCount,
  activeSetupsCount,
  dark,
}: {
  healthyCount: number;
  attentionCount: number;
  followedCount: number;
  activeSetupsCount: number;
  dark: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const totalMonitored = healthyCount + attentionCount;
  const healthRatio =
    totalMonitored === 0 ? 0 : (healthyCount - attentionCount) / totalMonitored;
  const angleDeg = totalMonitored === 0 ? 0 : Math.round(healthRatio * 68);
  const statusLabel =
    totalMonitored === 0
      ? followedCount > 0
        ? "Monitoring Stocks"
        : "No Active Setups"
      : attentionCount === 0
        ? "All Healthy"
        : attentionCount > healthyCount
          ? "Review Needed"
          : "Mixed Signals";
  const statusTone =
    totalMonitored === 0
      ? dark
        ? "text-blue-400"
        : "text-blue-700"
      : attentionCount === 0
        ? dark
          ? "text-emerald-400"
          : "text-emerald-700"
        : attentionCount > healthyCount
          ? dark
            ? "text-rose-400"
            : "text-rose-700"
          : dark
            ? "text-amber-400"
            : "text-amber-700";

  return (
    <div
      className={`rounded-xl border px-3 py-2.5 ${
        dark
          ? "border-[#272c38] bg-[#12151c]"
          : "border-slate-300/85 bg-[#f4f7fc]"
      }`}
    >
      <div className="flex flex-col items-center">
        <svg
          viewBox="0 0 180 96"
          className="h-[88px] w-[170px] overflow-visible"
          aria-hidden
        >
          <defs>
            <linearGradient
              id={`wh-arc-${uid}`}
              x1="0%"
              y1="0%"
              x2="100%"
              y2="0%"
            >
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="50%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#10b981" />
            </linearGradient>
          </defs>
          <path
            d="M 22 80 A 68 68 0 0 1 158 80"
            fill="none"
            stroke={dark ? "rgba(148,163,184,0.14)" : "rgba(148,163,184,0.22)"}
            strokeWidth="10"
            strokeLinecap="round"
          />
          <path
            d="M 22 80 A 68 68 0 0 1 158 80"
            fill="none"
            stroke={`url(#wh-arc-${uid})`}
            strokeWidth="10"
            strokeLinecap="round"
          />
          <g transform={`translate(90, 80) rotate(${angleDeg})`}>
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="-54"
              stroke={dark ? "#f8fafc" : "#0f172a"}
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx="0" cy="0" r="5" fill={dark ? "#f8fafc" : "#0f172a"} />
            <circle cx="0" cy="0" r="2.2" fill="#2962ff" />
          </g>
          <text x="16" y="94" fontSize="8" fontWeight="700" fill="#ef4444">
            Alerts
          </text>
          <text
            x="90"
            y="10"
            textAnchor="middle"
            fontSize="8"
            fontWeight="700"
            fill={dark ? "#94a3b8" : "#64748b"}
          >
            Health
          </text>
          <text
            x="164"
            y="94"
            textAnchor="end"
            fontSize="8"
            fontWeight="700"
            fill="#10b981"
          >
            Ready
          </text>
        </svg>
      </div>

      <div className="mt-1 flex items-center justify-between text-xs">
        <span
          className={`font-extrabold uppercase tracking-wider ${statusTone}`}
        >
          {statusLabel}
        </span>
        <span
          className={`text-[0.62rem] font-bold tabular-nums ${dark ? "text-slate-400" : "text-slate-500"}`}
        >
          {activeSetupsCount} active · {followedCount} followed
        </span>
      </div>

      <div className="mt-2 grid grid-cols-3 gap-1.5 text-center text-[0.62rem]">
        <div
          className={`rounded-lg border px-2 py-1 ${dark ? "border-emerald-500/30 bg-emerald-950/25 text-emerald-300" : "border-emerald-200 bg-emerald-50 text-emerald-700"}`}
        >
          <span className="block text-[0.54rem] uppercase opacity-80">
            Healthy
          </span>
          <strong className="font-extrabold">{healthyCount}</strong>
        </div>
        <div
          className={`rounded-lg border px-2 py-1 ${dark ? "border-rose-500/30 bg-rose-950/25 text-rose-300" : "border-rose-200 bg-rose-50 text-rose-700"}`}
        >
          <span className="block text-[0.54rem] uppercase opacity-80">
            Attention
          </span>
          <strong className="font-extrabold">{attentionCount}</strong>
        </div>
        <div
          className={`rounded-lg border px-2 py-1 ${dark ? "border-amber-500/30 bg-amber-950/25 text-amber-300" : "border-amber-200 bg-amber-50 text-amber-800"}`}
        >
          <span className="block text-[0.54rem] uppercase opacity-80">
            Stocks
          </span>
          <strong className="font-extrabold">{followedCount}</strong>
        </div>
      </div>
    </div>
  );
}

/** Locked setups and followed stocks - Dashboard/Radar-aligned terminal cockpit + sticky intelligence rail. */
function WatchlistTab({
  dark,
  summaryItems,
  followedItems,
  monitorMeta,
}: {
  dark: boolean;
  summaryItems: LockedTradeDto[];
  followedItems: WatchlistItemDto[];
  monitorMeta: { lastPassAt: string | null; intervalMs: number } | undefined;
}) {
  const [filter, setFilter] = useState<WatchFilter>("WATCHING");
  const [sort, setSort] = useState<LockedTradeSort>("urgency");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const stocksOnly = filter === "STOCKS";
  const { data, isLoading, isError, isFetching } = useGetLockedTradesQuery(
    {
      filter: stocksOnly ? "WATCHING" : filter,
      sort,
      page,
      pageSize: PAGE_SIZE,
    },
    { skipPollingIfUnfocused: true, pollingInterval: 15_000 },
  );
  const [unfollow, unfollowState] = useRemoveFromWatchlistMutation();

  const rawLocks = stocksOnly ? [] : (data?.items ?? []);
  const rawStocks =
    (filter === "WATCHING" || stocksOnly) && page === 1 ? followedItems : [];

  const q = search.trim().toLowerCase();
  const locks = q
    ? rawLocks.filter((t) =>
        `${t.underlyingSymbol} ${t.strategy}`.toLowerCase().includes(q),
      )
    : rawLocks;
  const stocks = q
    ? rawStocks.filter((w) =>
        `${w.underlyingSymbol} ${w.radar?.strategyLabel ?? ""}`
          .toLowerCase()
          .includes(q),
      )
    : rawStocks;

  const totalPages =
    data && !stocksOnly ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const empty =
    !isLoading &&
    !isError &&
    !data?.serverOutdated &&
    locks.length === 0 &&
    stocks.length === 0;
  const allFilterChips = [
    ...SCOPE_FILTERS,
    ...GRADE_FILTERS,
    ...SIGNAL_FILTERS,
  ];
  const activeFilterMeta =
    allFilterChips.find((f) => f.value === filter) ?? SCOPE_FILTERS[0];

  // Active monitor counts exclude already exited/closed records so sidebar health matches KPI totals.
  const activeSetups = summaryItems.filter(
    (t) =>
      t.tradeState !== "EXITED" &&
      !["CLOSED", "ARCHIVED", "EXPIRED"].includes(t.monitorStatus),
  );
  const ideasSummary = ideaTotals(summaryItems);
  const heldSummary = holdingTotals(summaryItems);
  const closedCount = Math.max(0, summaryItems.length - activeSetups.length);
  const healthyCount = Math.max(
    0,
    activeSetups.length - ideasSummary.attention,
  );
  const newSetupCount = followedItems.filter((w) => w.newSetup).length;

  const renderRibbonChip = (option: FilterChipMeta) => {
    const active = filter === option.value;
    const Icon = option.icon;
    return (
      <button
        key={option.value}
        type="button"
        aria-pressed={active}
        onClick={() => {
          setFilter(option.value);
          setPage(1);
        }}
        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[0.62rem] font-bold transition-all cursor-pointer whitespace-nowrap ${
          active
            ? dark
              ? FILTER_CHIP_ACTIVE_DARK[option.tone]
              : FILTER_CHIP_ACTIVE_LIGHT[option.tone]
            : dark
              ? "border-[#363d4d]/90 bg-[#1f2533] text-slate-300 hover:border-blue-400/50 hover:text-white"
              : "border-slate-300/90 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700"
        }`}
      >
        <Icon
          size={11}
          className={
            active
              ? dark
                ? "text-current"
                : "text-white"
              : FILTER_ICON_COLOR[option.tone]
          }
          aria-hidden
        />
        <span>{option.label}</span>
      </button>
    );
  };

  return (
    <>
      {/* ════════════════════════════════════════════════════════════════
          ZONE 2: MONITOR FOCUS BAR (Compact Radar Spotlight Equivalent)
      ════════════════════════════════════════════════════════════════ */}
      <div
        className={`relative z-10 flex flex-wrap items-center justify-between gap-3 overflow-hidden rounded-[16px] border px-4 py-2.5 ${
          dark
            ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.75)]"
            : "border-slate-300/80 bg-white shadow-sm"
        }`}
      >
        <div
          className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] ${
            ideasSummary.attention > 0
              ? "bg-gradient-to-r from-amber-500 via-rose-500 to-blue-500"
              : "bg-gradient-to-r from-emerald-500 via-blue-500 to-blue-500"
          }`}
          aria-hidden
        />
        <div className="locked-monitor-copy flex flex-wrap items-center gap-3 min-w-0">
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ring-1 ${
              ideasSummary.attention > 0
                ? dark
                  ? "bg-amber-500/15 text-amber-300 ring-amber-500/30"
                  : "bg-amber-50 text-amber-600 ring-amber-200"
                : dark
                  ? "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30"
                  : "bg-emerald-50 text-emerald-600 ring-emerald-200"
            }`}
          >
            <Sparkles size={15} aria-hidden />
          </span>
          <div className="min-w-0">
            <span
              className={`block text-[0.6rem] font-extrabold uppercase tracking-[0.14em] ${dark ? "text-blue-400" : "text-blue-700"}`}
            >
              Monitor Dispatch
            </span>
            <p
              className={`m-0 truncate text-xs font-semibold ${dark ? "text-slate-200" : "text-slate-700"}`}
            >
              {ideasSummary.attention > 0
                ? `${ideasSummary.attention} item${ideasSummary.attention === 1 ? " needs" : "s need"} review or action — check weakening, target, or expiry alerts.`
                : newSetupCount > 0
                  ? `${newSetupCount} followed stock${newSetupCount === 1 ? " now has" : "s now have"} a new qualifying setup on the radar.`
                  : "Live watchlist tick monitor is active — alerts surface here as market conditions evolve."}
            </p>
          </div>
        </div>

        <div className="locked-monitor-actions flex flex-wrap items-center gap-2 shrink-0">
          {ideasSummary.attention > 0 && (
            <button
              type="button"
              onClick={() => {
                setFilter("WEAKENING");
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-2xs font-bold cursor-pointer transition-colors ${
                dark
                  ? "border-amber-500/35 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                  : "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
              }`}
            >
              Filter alerts <ArrowRight size={12} aria-hidden />
            </button>
          )}
          <Link
            to="/radar"
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-2xs font-bold no-underline transition-colors ${
              dark
                ? "border-[#363d4d] bg-[#141820] text-slate-200 hover:border-blue-400/60 hover:text-blue-400"
                : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 hover:text-blue-700"
            }`}
          >
            Scan Radar <ArrowRight size={12} aria-hidden />
          </Link>
        </div>
      </div>

      {/* ════════════════════════════════════════════════════════════════
          ZONE 3: 2-COLUMN TERMINAL WORKSPACE (Matches RadarPage & DashboardPage)
      ════════════════════════════════════════════════════════════════ */}
      <section
        aria-label="Watchlist Workspace"
        className="relative z-10 grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_310px]"
      >
        {/* ── LEFT MAIN WORKSPACE: SCOPE BAR + GRADE/ALERT RIBBON + CARDS ── */}
        <div className="flex min-w-0 flex-col gap-3">
          {/* Segmented Scope Bar + Search + Sort (Matches RadarPage's View Switcher) */}
          <div
            className={`locked-scope-bar flex flex-wrap items-center justify-between gap-2.5 rounded-[16px] border px-3.5 py-2.5 ${
              dark
                ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.8)]"
                : "border-slate-300/80 bg-white shadow-sm"
            }`}
          >
            <div
              className={`locked-scope-tabs inline-flex flex-wrap items-center gap-1 rounded-xl border p-1 ${
                dark
                  ? "border-[#272c38] bg-[#12151c]"
                  : "border-slate-300/75 bg-slate-100"
              }`}
              role="group"
              aria-label="Filter scope"
            >
              {SCOPE_FILTERS.map((option) => {
                const active = filter === option.value;
                const Icon = option.icon;
                const badgeCount =
                  option.value === "WATCHING"
                    ? ideasSummary.count + followedItems.length
                    : option.value === "STOCKS"
                      ? followedItems.length
                      : closedCount;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setFilter(option.value);
                      setPage(1);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-[9px] border-0 px-3 py-1.5 text-xs font-bold cursor-pointer transition-all ${
                      active
                        ? dark
                          ? "bg-slate-800 text-blue-400 shadow-sm"
                          : "bg-white text-blue-800 shadow-sm"
                        : dark
                          ? "bg-transparent text-slate-400 hover:text-slate-100"
                          : "bg-transparent text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    <Icon size={12} aria-hidden />
                    <span>{option.label}</span>
                    <small
                      className={`rounded-full px-1.5 py-0.5 text-[0.6rem] font-extrabold tabular-nums ${
                        active
                          ? dark
                            ? "bg-blue-500/20 text-blue-400"
                            : "bg-blue-50 text-blue-700"
                          : dark
                            ? "bg-slate-800 text-slate-300"
                            : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {badgeCount}
                    </small>
                  </button>
                );
              })}
            </div>

            <div className="locked-scope-tools flex flex-wrap items-center gap-2 flex-1 justify-end">
              <div
                className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-2xs transition-colors ${
                  dark
                    ? "border-[#272c38] bg-[#12151c] text-slate-200 focus-within:border-blue-500/60"
                    : "border-slate-200 bg-slate-50 text-slate-800 focus-within:border-blue-400"
                }`}
              >
                <Search
                  size={12}
                  className="shrink-0 text-slate-400"
                  aria-hidden
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter symbol…"
                  aria-label="Search watchlist symbols"
                  className={`w-28 sm:w-36 border-0 bg-transparent p-0 text-2xs font-medium outline-none focus:shadow-none ${
                    dark
                      ? "text-slate-100 placeholder:text-slate-500"
                      : "text-slate-900 placeholder:text-slate-400"
                  }`}
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    aria-label="Clear search"
                    className="cursor-pointer bg-transparent p-0 text-slate-400 hover:text-slate-200"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>

              <div
                className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-2xs ${
                  dark
                    ? "border-[#272c38] bg-[#12151c] text-slate-300"
                    : "border-slate-200 bg-slate-50 text-slate-600"
                }`}
              >
                <ArrowUpDown
                  size={11}
                  className={dark ? "text-blue-400" : "text-blue-500"}
                  aria-hidden
                />
                <select
                  aria-label="Sort watchlist"
                  value={sort}
                  onChange={(event) =>
                    setSort(event.target.value as LockedTradeSort)
                  }
                  className={`border-0 bg-transparent p-0 pr-1 text-2xs font-bold outline-none focus:shadow-none ${
                    dark
                      ? "text-slate-100 [color-scheme:dark]"
                      : "text-slate-800"
                  }`}
                >
                  {SORTS.map((option) => (
                    <option
                      key={option.value}
                      value={option.value}
                      className={dark ? "bg-[#171b24] text-slate-100" : ""}
                    >
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Main Watched Feed Card (Matches RadarPage's "Market opportunities") */}
          <div
            className={`overflow-hidden rounded-[20px] border ${
              dark
                ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_20px_48px_-20px_rgba(0,0,0,0.85)]"
                : "border-slate-300/80 bg-white shadow-[0_1px_2px_rgba(9,14,26,0.04),0_12px_28px_-14px_rgba(15,23,42,0.1)]"
            }`}
          >
            {/* Header Bar */}
            <div
              className={`locked-feed-header flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 ${
                dark
                  ? "border-[#272c38] bg-[#141820]"
                  : "border-slate-200 bg-transparent"
              }`}
            >
              <div className="locked-feed-title flex items-center gap-3">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ring-1 ${
                    dark
                      ? "bg-blue-500/15 text-blue-400 ring-blue-500/30"
                      : "bg-blue-50 text-blue-600 ring-blue-200/80"
                  }`}
                >
                  <Star size={15} aria-hidden />
                </span>
                <div>
                  <strong
                    className={`block text-sm font-extrabold leading-snug ${dark ? "text-slate-100" : "text-slate-900"}`}
                  >
                    Watched setups &amp; stocks
                  </strong>
                  <span
                    className={`block text-2xs ${dark ? "text-slate-400" : "text-slate-500"}`}
                  >
                    Showing{" "}
                    <strong
                      className={dark ? "text-blue-400" : "text-blue-700"}
                    >
                      {activeFilterMeta.label}
                    </strong>{" "}
                    · real-time condition &amp; price delta monitoring.
                  </span>
                </div>
              </div>

              <div className="locked-feed-actions flex items-center gap-2">
                {(filter !== "WATCHING" || search !== "") && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilter("WATCHING");
                      setSearch("");
                      setPage(1);
                    }}
                    className={`rounded-full border px-2.5 py-1 text-[0.65rem] font-bold cursor-pointer transition-colors ${
                      dark
                        ? "border-[#363d4d] bg-[#171b24] text-blue-400 hover:border-blue-400/60"
                        : "border-slate-200 bg-white text-blue-700 hover:border-blue-300"
                    }`}
                  >
                    Reset view
                  </button>
                )}
                <span
                  className={`result-count !rounded-full !border !px-3 !py-1 !text-xs !font-bold ${
                    dark
                      ? "!border-emerald-500/35 !bg-emerald-500/15 !text-emerald-300"
                      : "!border-emerald-200 !bg-emerald-50 !text-emerald-700"
                  }`}
                >
                  <i />
                  {locks.length + stocks.length} shown
                </span>
              </div>
            </div>

            {/* Single-Flow Grade & Monitor Filter Pill Ribbon (Matches RadarPage's Sort & Filter bar) */}
            <div
              className={`locked-alert-ribbon flex flex-wrap items-center gap-1.5 border-b px-4 py-2.5 ${
                dark
                  ? "border-[#272c38] bg-[#141820]"
                  : "border-slate-200 bg-slate-50/90"
              }`}
              role="group"
              aria-label="Filter the watchlist"
            >
              <span className="locked-alert-label mr-1 inline-flex shrink-0 items-center gap-1.5 text-[0.6rem] font-extrabold uppercase tracking-wider text-slate-400">
                <SlidersHorizontal size={11} aria-hidden />
                Grade &amp; Alerts
              </span>
              {GRADE_FILTERS.map(renderRibbonChip)}
              <span
                className={`mx-1 h-3.5 w-px ${dark ? "bg-slate-800" : "bg-slate-300"}`}
                aria-hidden
              />
              {SIGNAL_FILTERS.map(renderRibbonChip)}
            </div>

            {/* Recessed Feed Container */}
            <div
              className={`flex flex-col gap-3.5 p-3 sm:p-4 ${dark ? "bg-[#0f1115]" : "bg-slate-100/70"}`}
            >
              {data?.serverOutdated && (
                <p
                  className={`m-0 rounded-xl border p-3.5 text-2xs font-medium ${dark ? "border-amber-500/35 bg-amber-500/15 text-amber-200" : "border-amber-300/80 bg-amber-50 text-amber-900"}`}
                  role="alert"
                >
                  The server is running an older backend without locked-trade
                  monitoring. Deploy the latest backend and run the database
                  migration - until then setups can't be watched live.
                </p>
              )}

              {isLoading && (
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {Array.from({ length: 4 }, (_, i) => (
                    <div
                      key={`sk${i}`}
                      className={`h-40 animate-pulse rounded-2xl border ${dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-200 bg-white/80"}`}
                      aria-hidden
                    />
                  ))}
                </div>
              )}

              {isError && (
                <p
                  className={`m-0 rounded-xl border p-3.5 text-xs font-semibold ${
                    dark
                      ? "border-rose-500/30 bg-rose-500/10 text-rose-400"
                      : "border-rose-300 bg-rose-50 text-rose-800"
                  }`}
                  role="alert"
                >
                  Could not load your watchlist. Retrying automatically.
                </p>
              )}

              {empty && (
                <div
                  className={`flex flex-col items-center gap-3 rounded-[16px] border border-dashed p-10 text-center ${
                    dark
                      ? "border-[#272c38] bg-[#171b24]"
                      : "border-slate-300 bg-white"
                  }`}
                >
                  <span
                    className={`flex h-12 w-12 items-center justify-center rounded-2xl ring-4 ${dark ? "bg-blue-500/15 text-blue-400 ring-blue-500/10" : "bg-blue-50 text-blue-600 ring-blue-100/80"}`}
                  >
                    <Star size={20} aria-hidden />
                  </span>
                  <p
                    className={`m-0 text-sm font-bold ${dark ? "text-white" : "text-slate-900"}`}
                  >
                    {q
                      ? `No watched items match "${search}".`
                      : filter === "WATCHING"
                        ? "Your watchlist is empty."
                        : "Nothing on your watchlist matches this filter."}
                  </p>
                  {filter === "WATCHING" && !q && (
                    <p
                      className={`m-0 max-w-md text-2xs leading-relaxed ${dark ? "text-slate-400" : "text-slate-500"}`}
                    >
                      Press the star on any{" "}
                      <Link
                        className={`font-semibold hover:underline ${dark ? "text-blue-400" : "text-blue-600"}`}
                        to="/radar"
                      >
                        Radar
                      </Link>{" "}
                      row. A setup is locked and monitored live with alerts; a
                      stock with no setup is followed until one appears.
                    </p>
                  )}
                </div>
              )}

              {/* Locked Setups */}
              {locks.length > 0 && (
                <div className="flex flex-col gap-3">
                  {locks.map((trade) => (
                    <LockedTradeCard
                      key={trade.id}
                      trade={trade}
                      actions={<IdeaActions trade={trade} dark={dark} />}
                    />
                  ))}
                </div>
              )}

              {/* Followed Stocks Bento Grid */}
              {stocks.length > 0 && (
                <div className="flex flex-col gap-2.5">
                  {locks.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <span
                          className="h-3 w-1 shrink-0 rounded-full bg-amber-400"
                          aria-hidden
                        />
                        <span
                          className={`text-[0.65rem] font-extrabold uppercase tracking-[0.14em] ${dark ? "text-slate-400" : "text-slate-600"}`}
                        >
                          Followed Stocks · Monitoring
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
                        {stocks.length} stock{stocks.length === 1 ? "" : "s"}
                      </span>
                    </div>
                  )}

                  <div
                    className={`grid grid-cols-1 gap-3 ${stocks.length > 1 ? "lg:grid-cols-2" : ""}`}
                  >
                    {stocks.map((item) => (
                      <WatchlistCard
                        key={item.id}
                        item={item}
                        dark={dark}
                        removing={unfollowState.isLoading}
                        onRemove={() => void unfollow(item.id)}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Pagination Footer */}
            {data && !stocksOnly && data.total > PAGE_SIZE && (
              <div
                className={`flex items-center justify-between gap-3 border-t px-4 py-3 text-2xs ${dark ? "border-[#272c38] bg-[#141820] text-slate-400" : "border-slate-200 bg-slate-50/90 text-slate-600"}`}
              >
                <span>
                  Showing {(page - 1) * PAGE_SIZE + 1}–
                  {Math.min(page * PAGE_SIZE, data.total)} of {data.total}
                </span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                    className={`rounded-lg border px-3 py-1.5 text-2xs font-bold disabled:opacity-40 cursor-pointer ${
                      dark
                        ? "border-[#363d4d] bg-[#171b24] text-slate-200 hover:border-blue-400/50"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    Previous
                  </button>
                  <span className="font-semibold">
                    Page {page} of {totalPages}
                    {isFetching ? " · updating" : ""}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className={`rounded-lg border px-3 py-1.5 text-2xs font-bold disabled:opacity-40 cursor-pointer ${
                      dark
                        ? "border-[#363d4d] bg-[#171b24] text-slate-200 hover:border-blue-400/50"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>

          {locks.length > 0 && (
            <p
              className={`m-0 rounded-xl border px-4 py-2.5 text-2xs shadow-sm ${dark ? "border-[#272c38]/90 bg-[#171b24] text-slate-400" : "border-slate-200/80 bg-white/85 text-slate-500"}`}
            >
              Simulated = a setup you did not buy: mid prices now vs mid when
              you added it, so it starts near ₹0. "After spread &amp; charges"
              is what closing it now at bid/ask would give - the exit rules use
              that. Nothing is shown as profit when live prices are stale.
              {data?.monitor.lastPassAt
                ? ` Monitor last ran ${timeAgo(data.monitor.lastPassAt)} (every ${Math.round(data.monitor.intervalMs / 1000)}s).`
                : ""}
            </p>
          )}
        </div>

        {/* ── RIGHT STICKY SIDEBAR: WATCHLIST INTELLIGENCE (Matches RadarPage & DashboardPage) ── */}
        <aside className="flex min-w-0 flex-col gap-3 xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)] xl:overflow-y-auto xl:pr-0.5 [scrollbar-width:thin]">
          <SectionHeader dark={dark}>Watchlist Intelligence</SectionHeader>

          {/* Card 1: Signal Health Gauge */}
          <div
            className={`relative flex flex-col gap-2.5 overflow-hidden rounded-[16px] border border-l-[3px] border-l-blue-500 p-3.5 ${
              dark
                ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_14px_30px_-16px_rgba(0,0,0,0.85)]"
                : "border-slate-300/80 bg-white shadow-sm"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[0.62rem] font-extrabold uppercase tracking-[0.13em] text-blue-400">
                <Gauge size={12} aria-hidden /> Signal Health
              </span>
              <span
                className={`text-[0.6rem] font-bold tabular-nums ${dark ? "text-slate-400" : "text-slate-500"}`}
              >
                {ideasSummary.count + followedItems.length} watched
              </span>
            </div>

            <WatchlistHealthGauge
              healthyCount={healthyCount}
              attentionCount={ideasSummary.attention}
              followedCount={followedItems.length}
              activeSetupsCount={activeSetups.length}
              dark={dark}
            />
          </div>

          {/* Card 2: Exposure Mix */}
          <div
            className={`relative flex flex-col gap-2.5 overflow-hidden rounded-[16px] border border-l-[3px] border-l-amber-500 p-3.5 ${
              dark
                ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_14px_30px_-16px_rgba(0,0,0,0.85)]"
                : "border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)]"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 text-[0.65rem] font-extrabold uppercase tracking-[0.13em] ${dark ? "text-amber-400" : "text-amber-700"}`}
              >
                <Activity size={12} aria-hidden /> Exposure Mix
              </span>
              <Link
                to="/holdings"
                className={`text-[0.62rem] font-bold no-underline ${dark ? "text-blue-400 hover:text-blue-400" : "text-blue-700 hover:text-blue-800"}`}
              >
                Holdings →
              </Link>
            </div>

            <div
              className={`flex flex-col gap-1.5 rounded-xl border p-2.5 text-[0.68rem] ${dark ? "border-[#272c38] bg-[#12151c] text-slate-300" : "border-slate-300/85 bg-[#f4f7fc] text-slate-700"}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span>Locked setup ideas</span>
                <strong
                  className={`tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}
                >
                  {ideasSummary.count}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Followed stocks</span>
                <strong
                  className={`tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}
                >
                  {followedItems.length}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>New qualifying setups</span>
                <strong
                  className={`tabular-nums ${newSetupCount > 0 ? (dark ? "text-emerald-400" : "text-emerald-700") : dark ? "text-slate-300" : "text-slate-700"}`}
                >
                  {newSetupCount}
                </strong>
              </div>
              <div
                className={`mt-1 flex items-center justify-between gap-2 border-t pt-1.5 ${dark ? "border-[#272c38]" : "border-slate-200"}`}
              >
                <span>Active bought positions</span>
                <strong
                  className={`tabular-nums ${dark ? "text-amber-300" : "text-amber-700"}`}
                >
                  {heldSummary.count}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Removed / closed history</span>
                <strong
                  className={`tabular-nums ${dark ? "text-slate-400" : "text-slate-600"}`}
                >
                  {closedCount}
                </strong>
              </div>
            </div>
          </div>

          {/* Card 3: Live Monitor Telemetry */}
          <div
            className={`relative flex flex-col gap-2 overflow-hidden rounded-[16px] border border-l-[3px] border-l-emerald-500 p-3.5 ${
              dark
                ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_14px_30px_-16px_rgba(0,0,0,0.85)]"
                : "border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)]"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 text-[0.65rem] font-extrabold uppercase tracking-[0.13em] ${dark ? "text-emerald-400" : "text-emerald-700"}`}
              >
                <Radio size={12} aria-hidden /> Live Monitor
              </span>
              <Link
                to="/radar"
                className={`text-[0.62rem] font-bold no-underline ${dark ? "text-blue-400 hover:text-blue-400" : "text-blue-700 hover:text-blue-800"}`}
              >
                Add from Radar →
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[0.64rem]">
              <div
                className={`rounded-lg border px-2.5 py-1.5 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-slate-50"}`}
              >
                <span className="block text-[0.55rem] uppercase text-slate-400">
                  Poll cadence
                </span>
                <strong
                  className={`font-bold tabular-nums ${dark ? "text-slate-100" : "text-slate-800"}`}
                >
                  {monitorMeta
                    ? `${Math.round(monitorMeta.intervalMs / 1000)}s`
                    : "15s"}
                </strong>
              </div>
              <div
                className={`rounded-lg border px-2.5 py-1.5 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-slate-50"}`}
              >
                <span className="block text-[0.55rem] uppercase text-slate-400">
                  Last pass
                </span>
                <strong
                  className={`block truncate font-bold ${dark ? "text-slate-100" : "text-slate-800"}`}
                >
                  {monitorMeta?.lastPassAt
                    ? timeAgo(monitorMeta.lastPassAt)
                    : "Live sync"}
                </strong>
              </div>
            </div>
          </div>
        </aside>
      </section>
    </>
  );
}

/**
 * Every locked idea and followed stock, monitored against its ORIGINAL
 * recommendation. Simulated (idea), estimated (entered) and realized
 * (closed) money is always labelled.
 */
export function LockedTradesPage() {
  const [params] = useSearchParams();
  const { dark } = useAppTheme();
  const { data: lookupData } = useGetLockedTradesQuery(LOCKED_LOOKUP_ARGS, {
    skipPollingIfUnfocused: true,
    pollingInterval: 15_000,
  });
  const { data: followedData } = useGetWatchlistQuery(undefined, {
    skipPollingIfUnfocused: true,
    pollingInterval: 30_000,
  });

  const tab = params.get("tab");
  if (tab === "pnl") return <Navigate to="/pnl" replace />;
  if (tab === "outcomes") return <Navigate to="/insights" replace />;
  if (tab === "holdings") return <Navigate to="/holdings" replace />;

  const summaryItems = lookupData?.items ?? [];
  const followedItems = followedData ?? [];
  const todayIst = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Kolkata",
  });

  return (
    <div
      data-dashboard-themed="true"
      className={`locked-trades-page min-h-[calc(100vh-40px)] pb-10 transition-colors duration-200 ${
        dark ? "bg-[#0f1115] text-slate-100" : "bg-[#eaeff7] text-slate-900"
      }`}
    >
      {/* ════════════════════════════════════════════════════════════════
          ZONE 0: TOP TERMINAL STATUS RIBBON (Matches DashboardPage & RadarPage)
      ════════════════════════════════════════════════════════════════ */}
      <div
        className={`border-b px-4 py-2 text-[0.65rem] ${
          dark
            ? "border-[#272c38]/90 bg-[#141820] text-slate-300"
            : "border-slate-200 bg-white text-slate-600"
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
              Live Signal &amp; Stock Tracker · Real-Time Watchlist
            </span>
          </div>

          <div className="flex items-center gap-3 font-bold uppercase tracking-[0.12em]">
            <span className="inline-flex items-center gap-1.5">
              <Clock
                size={11}
                className={dark ? "text-blue-400" : "text-blue-600"}
                aria-hidden
              />
              {todayIst}
            </span>
            {lookupData?.monitor?.lastPassAt && (
              <span
                className={`hidden items-center gap-1.5 md:inline-flex ${dark ? "text-slate-400" : "text-slate-500"}`}
              >
                Last check {timeAgo(lookupData.monitor.lastPassAt)}
              </span>
            )}
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.6rem] font-bold ${
              dark
                ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                : "border-emerald-200 bg-emerald-50 text-emerald-700"
            }`}
          >
            <span
              className="h-1.5 w-1.5 rounded-full bg-emerald-400"
              aria-hidden
            />
            LIVE MONITOR
          </span>
        </div>
      </div>

      <div className="page relative flex flex-col gap-4 pt-3.5">
        {/* Ambient radial backdrop */}
        <div
          className={`pointer-events-none absolute -inset-x-6 -top-4 h-[360px] ${
            dark ? "bg-transparent" : "bg-transparent"
          }`}
          aria-hidden
        />

        {/* ════════════════════════════════════════════════════════════════
            ZONE 1: COMMAND HEADER + 4-CARD KPI TELEMETRY STRIP
        ════════════════════════════════════════════════════════════════ */}
        <header className="relative z-10 flex flex-col gap-4">
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <div className="flex flex-col gap-1">
              <h1
                className={`m-0 text-2xl font-extrabold tracking-tight sm:text-[1.75rem] ${dark ? "text-white" : "text-slate-950"}`}
              >
                Watchlist
              </h1>
              <p
                className={`m-0 max-w-3xl text-xs leading-relaxed ${dark ? "text-slate-400" : "text-slate-500"}`}
              >
                Locked setups kept as you added them and monitored live for
                improvements, weakening, or invalidation — plus followed stocks
                awaiting setups.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                to="/radar"
                className={`group inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold no-underline transition-all ${
                  dark
                    ? "border-[#272c38] bg-[#171b24] text-slate-200 hover:border-blue-400/60 hover:text-blue-400"
                    : "border-slate-300 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-700"
                }`}
              >
                Radar <ArrowRight size={13} aria-hidden />
              </Link>
              <Link
                to="/pnl"
                className={`group inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold no-underline transition-all ${
                  dark
                    ? "border-blue-500/35 bg-blue-500/15 text-blue-200 hover:bg-blue-500/25"
                    : "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
                }`}
              >
                <Wallet size={14} aria-hidden />
                P&amp;L
                <ArrowRight
                  size={13}
                  className="transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </Link>
            </div>
          </div>

          <SummaryStrip
            items={summaryItems}
            follows={followedItems.length}
            dark={dark}
          />
        </header>

        {/* ════════════════════════════════════════════════════════════════
            ZONE 2 + 3: MONITOR DISPATCH + 2-COL WORKSPACE + STICKY RAIL
        ════════════════════════════════════════════════════════════════ */}
        <WatchlistTab
          dark={dark}
          summaryItems={summaryItems}
          followedItems={followedItems}
          monitorMeta={lookupData?.monitor}
        />

        {/* ════════════════════════════════════════════════════════════════
            ZONE 4: TERMINAL FOOTER
        ════════════════════════════════════════════════════════════════ */}
        <footer
          className={`relative z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-2xs shadow-sm ${
            dark
              ? "border-[#272c38]/90 bg-[#171b24] text-slate-400"
              : "border-slate-200/80 bg-white/85 text-slate-500"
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
              Decision support only — simulated watchlist P&amp;L tracks
              untraded ideas against lock mid price and is not portfolio
              P&amp;L.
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
