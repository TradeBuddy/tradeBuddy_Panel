import { useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Ban,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  Eye,
  EyeOff,
  Gauge,
  Hourglass,
  LayoutGrid,
  RefreshCw,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Target,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import {
  type OpportunityRankingDto,
  type RankedOpportunityDto,
  useGetFuturesRadarQuery,
  useGetFuturesResearchQuery,
  useGetFuturesSignalsQuery,
  useGetFuturesStatusQuery,
  type ClassificationStatus,
  type FuturesPredictionDto,
  type FuturesProfile,
  type FuturesRadarArgs,
  type FuturesSignal,
} from "../api/futuresApi";
import { FuturesTradeDialog, type TradeTicketInput } from "../features/futures/FuturesTradeDialog";
import { ActiveSignals, dataLabel, dataTone } from "../features/futures/FuturesDecisionPanels";
import { WatchStar } from "../components/WatchStar";
import { AlertBell, ResearchTrackPanel, YourAlertsPanel } from "../features/futures/FuturesAlerts";
import { useAppTheme } from "../features/theme/ThemeProvider";

/**
 * Futures Opportunity Radar - Executive Pro Terminal workspace matching DashboardPage & Options Radar.
 * Combines the decision-first Today's Answer, Profit Honesty, Best Candidates / Expected Return Ranking,
 * Top to Monitor, Alerts & Research Tracking, Reading Guide, Top Signal Spotlight, and Cards | Table explorer.
 */

const inr = (v: number | null | undefined, d = 2) =>
  v === null || v === undefined ? "—" : v.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });

const rupees = (v: number | null | undefined) =>
  v === null || v === undefined ? "—" : `₹${Math.round(Math.abs(v)).toLocaleString("en-IN")}`;

const signedRupees = (v: number | null) =>
  v === null ? "—" : `${v >= 0 ? "+" : "−"}₹${Math.abs(Math.round(v)).toLocaleString("en-IN")}`;

const signedR = (v: number | null) => (v === null ? "—" : `${v >= 0 ? "+" : ""}${v.toFixed(2)}R`);

const ago = (iso: string | null) =>
  iso ? `${Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000))}s ago` : "never";

const label = (s: string) =>
  s
    .split("_")
    .map((w) => (w ? w[0] + w.slice(1).toLowerCase() : ""))
    .join(" ");

const expiryText = (iso: string) =>
  new Date(`${iso}T00:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

const PAGE_SIZE = 25;
const SIGNAL_TEXT: Record<FuturesSignal, string> = { BUY: "BUY", SELL: "SELL", NO_TRADE: "NO TRADE" };
const STATUS_LABEL: Record<FuturesPredictionDto["status"], string> = {
  READY: "Ready",
  WATCH: "Watch",
  EMERGING: "Emerging",
  RESEARCH: "Research",
  NEUTRAL: "Neutral",
  AVOID: "Avoid",
  NO_DATA: "No data",
  PAUSED: "Paused",
  REJECTED: "Avoid",
};
const STATUS_RANK: Record<FuturesPredictionDto["status"], number> = {
  READY: 0,
  WATCH: 1,
  RESEARCH: 2,
  EMERGING: 3,
  PAUSED: 4,
  NEUTRAL: 5,
  AVOID: 6,
  NO_DATA: 7,
  REJECTED: 8,
};

/** The score behind the row's call: the signal side's score, or the stronger side for NO TRADE. */
const scoreOf = (p: FuturesPredictionDto) =>
  p.signal === "BUY"
    ? p.technicalScore.buy
    : p.signal === "SELL"
      ? p.technicalScore.sell
      : Math.max(p.technicalScore.buy, p.technicalScore.sell);

const CLASS_RANK: Record<ClassificationStatus, number> = {
  READY: 0,
  WATCH: 1,
  AVOID: 2,
  EMERGING: 3,
  NO_TRADE: 4,
  DATA_UNAVAILABLE: 5,
};

/** Status words a non-trader understands (the technical name stays in the tooltip). */
const CLASS_TEXT: Record<ClassificationStatus, string> = {
  READY: "Ready to trade",
  WATCH: "Almost ready",
  EMERGING: "Early signs",
  AVOID: "Avoid",
  NO_TRADE: "No trade",
  DATA_UNAVAILABLE: "No data",
};

const CLASS_HELP: Record<ClassificationStatus, string> = {
  READY: "Every check passed and the strategy made money in past testing - the only status to act on.",
  WATCH: "Close to a trade, but something is still missing (shown underneath). Don't act yet.",
  EMERGING: "The market is starting to lean one way. Nothing to do yet.",
  AVOID: "A trade is possible, but it's a bad idea right now (reason underneath).",
  NO_TRADE: "Nothing worth doing in this contract right now.",
  DATA_UNAVAILABLE: "Prices or history are missing, so no decision is made.",
};

/** What the user sees: the engine's status, plus RESEARCH (ready but unproven - paper only) and NEUTRAL (no direction). */
type UiStatus = ClassificationStatus | "RESEARCH" | "NEUTRAL" | "PAUSED";
const UI_TEXT: Record<UiStatus, string> = {
  ...CLASS_TEXT,
  RESEARCH: "Research · paper only",
  NEUTRAL: "Neutral",
  PAUSED: "Paused · paper only",
};
const UI_HELP: Record<UiStatus, string> = {
  ...CLASS_HELP,
  RESEARCH:
    "Every live check passed, but the strategy isn't proven in past testing yet. It is paper traded automatically to build evidence, and you can paper trade it too (virtual money) - it is not a recommendation.",
  NEUTRAL: "No clear direction - buy and sell evidence are balanced. Nothing to do.",
  PAUSED:
    "This trading style is switched off because it lost money in past testing. The setup is paper traded automatically for evidence - never a real trade.",
};

export function uiStatus(p: FuturesPredictionDto): UiStatus {
  const c = p.classification;
  if (!c) return p.signal !== "NO_TRADE" && p.status === "READY" ? "READY" : "NO_TRADE";
  if (c.status === "WATCH" && c.research && c.reasonCodes.includes("PROFILE_PAUSED" as never)) return "PAUSED";
  if (c.status === "WATCH" && c.research) return "RESEARCH";
  if (c.status === "NO_TRADE" && c.direction === "NEUTRAL") return "NEUTRAL";
  return c.status;
}

/** The engine's reason codes as one short plain sentence. */
const REASON_TEXT: Record<string, string> = {
  INSUFFICIENT_VALIDATION: "Strategy not proven in past testing yet",
  NEGATIVE_HISTORICAL_EXPECTANCY: "This strategy lost money in past testing",
  SCORE_BELOW_READY: "Signs not strong enough yet",
  SCORE_BELOW_WATCH: "Only weak signs",
  DIRECTION_GAP: "Buy and sell signs too close to call",
  CONFLICTING_SIGNALS: "Buy and sell signs disagree",
  NO_STRATEGY_CONDITIONS: "No trade setup forming",
  NEUTRAL_BIAS: "No clear direction",
  ENTRY_CUTOFF: "Too late in the day - next session",
  INTRADAY_CUTOFF: "Too late in the day - next session",
  MARKET_SESSION_CLOSED: "Market closed - for the next session",
  LOW_LIQUIDITY: "Too few buyers and sellers (wide spread)",
  POOR_RISK_REWARD: "Possible profit too small for the risk",
  EVENT_RISK: "Big news event coming up",
  EXPIRY_RISK: "Too close to contract expiry",
  STALE_QUOTE: "Prices not updating",
  INSUFFICIENT_HISTORY: "Not enough price history",
  LOW_DATA_COVERAGE: "Not enough data to judge",
  NO_ATR: "Not enough price history",
  NO_BASIS: "Futures and stock prices don't line up",
  INVALID_CONTRACT: "Contract details missing",
  RISK_KILL_SWITCH: "New trades paused by the admin",
  AWAITING_CONFIRMATION: "Waiting for one more confirming check",
  AGAINST_MARKET_TREND: "Goes against the overall market trend",
  PROFILE_PAUSED: "Intraday paused - lost money in past testing",
  EVENT_IN_HOLDING_WINDOW: "Big economic event within the next day",
  VIX_RISING: "Market fear (India VIX) rising fast",
};

/** Reasons that explain a row best, shown ahead of the first code. */
const FIRST_REASON = ["PROFILE_PAUSED", "AGAINST_MARKET_TREND", "EVENT_IN_HOLDING_WINDOW", "VIX_RISING"];
const SKIP_REASON = new Set(["VALIDATED", "ALL_CHECKS_PASSED", "MARGIN_NOT_CHECKED", "EXPIRY_UNKNOWN", "RESEARCH_REPLAY_ONLY"]);

/** The first meaningful reason, in plain words (null when there's nothing to explain). */
export function plainReason(p: FuturesPredictionDto): string | null {
  const codes = p.classification?.reasonCodes ?? [];
  const code = FIRST_REASON.find((c) => codes.includes(c as never)) ?? codes.find((c) => !SKIP_REASON.has(c));
  return code ? REASON_TEXT[code] ?? label(code) : null;
}

const rankOf = (p: FuturesPredictionDto) =>
  p.classification ? CLASS_RANK[p.classification.status] : Number(p.signal === "NO_TRADE") * 4 + STATUS_RANK[p.status];

/** Not a signal: everything except READY and WATCH (AVOID, EMERGING, NO TRADE, DATA UNAVAILABLE) - hidden by default. */
const isQuiet = (p: FuturesPredictionDto) =>
  p.classification ? p.classification.status !== "READY" && p.classification.status !== "WATCH" : p.signal === "NO_TRADE";

export function ticketFromPrediction(p: FuturesPredictionDto): TradeTicketInput | null {
  const research = !!p.classification?.research && p.classification.status === "WATCH";
  const side = p.signal !== "NO_TRADE" ? p.signal : research && p.classification!.direction !== "NEUTRAL" ? p.classification!.direction : null;
  if ((side !== "BUY" && side !== "SELL") || p.entryRange.minimum === null) return null;
  const c = p.classification;
  return {
    instrument: p.instrument,
    instrumentKey: p.instrumentKey,
    contract: p.contract,
    side,
    lotSize: p.lotSize,
    price: p.referencePrice,
    stopLoss: p.stopLoss,
    target: p.targets[1]?.level ?? p.targets[0]?.level ?? null,
    predictionId: p.signal !== "NO_TRADE" ? p.predictionId : null,
    status: c
      ? c.status === "READY"
        ? "Ready"
        : research
          ? "Research - strategy not proven yet, paper trading only"
          : c.status === "WATCH"
            ? "Watch - not confirmed yet"
            : c.status
      : p.status,
    strategy: p.strategyName ?? c?.candidateStrategyId ?? null,
    entry: `${p.entryRange.minimum}–${p.entryRange.maximum}`,
    targets: p.targets.map((t) => t.level),
    riskPerLot: p.plannedRisk,
    rewardRisk: p.netRewardRisk,
    reason: c && c.status !== "READY" ? c.reasons[0]?.message ?? null : null,
    recommendedLots: p.eligibility ? p.eligibility.permittedLots ?? 0 : null,
    sizeNote: sizeReason(p),
  };
}

/** Capital at which one lot fits the user's risk % (one lot's loss at the stop / risk %); null without the inputs. */
export function capitalNeeded(p: FuturesPredictionDto): number | null {
  const e = p.eligibility;
  if (!e?.riskPerLot || !e.riskBudget || !e.capital) return null;
  const riskPct = e.riskBudget / e.capital;
  return riskPct > 0 ? e.riskPerLot / riskPct : null;
}

const formatLakh = (v: number) => (v >= 1e7 ? `${(v / 1e7).toFixed(2)} crore` : `${(v / 1e5).toFixed(1)} lakh`);
const affordable = (p: FuturesPredictionDto) => (p.eligibility?.permittedLots ?? 0) > 0;

export function sizeReason(p: FuturesPredictionDto): string | null {
  const e = p.eligibility;
  if (!e) return null;
  if ((e.permittedLots ?? 0) > 0) return `fits your ${e.riskBudget !== null ? `₹${e.riskBudget.toLocaleString("en-IN")} ` : ""}risk budget`;
  if (!e.capital) return "set your trading capital in Preferences first";
  if (e.riskLots === 0 && e.riskPerLot) {
    const need = capitalNeeded(p);
    return `one lot risks ₹${Math.round(e.riskPerLot).toLocaleString("en-IN")}, above your ₹${(e.riskBudget ?? 0).toLocaleString("en-IN")} risk budget${need ? ` - needs about ₹${formatLakh(need)} capital at your risk %` : ""}`;
  }
  if (e.marginLots === 0) return "margin for one lot is more than your capital allows";
  return e.reasons.find((r) => !r.startsWith("Not actionable")) ?? "not a trade right now";
}

const byBest = (a: FuturesPredictionDto, b: FuturesPredictionDto) =>
  a.rank && b.rank
    ? a.rank.group - b.rank.group || b.rank.score - a.rank.score
    : rankOf(a) - rankOf(b) || scoreOf(b) - scoreOf(a);

export function paperTradeHref(p: FuturesPredictionDto): string {
  return `/futures/paper?${new URLSearchParams({
    instrumentKey: p.instrumentKey,
    side: p.signal,
    stop: String(p.stopLoss ?? ""),
    target: String(p.targets[1]?.level ?? p.targets[0]?.level ?? ""),
    predictionId: p.predictionId,
  }).toString()}`;
}

const detailPath = (p: FuturesPredictionDto) => `/futures/radar/${p.profile}/${encodeURIComponent(p.instrument)}`;
const stop = (event: MouseEvent) => event.stopPropagation();

const SHOW_NO_TRADE_KEY = "futures.radar.showNoTrade";
const DISPLAY_MODE_KEY = "futures.radar.displayMode";

function readShowNoTrade(): boolean {
  try {
    return localStorage.getItem(SHOW_NO_TRADE_KEY) === "true";
  } catch {
    return false;
  }
}

function remember(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Ignore storage errors */
  }
}

/* ---------- Shared Theme Badges & Cards ---------- */

function signalBadgeCls(signal: FuturesSignal): string {
  if (signal === "BUY") {
    return "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/45 dark:bg-emerald-500/15 dark:text-emerald-300";
  }
  if (signal === "SELL") {
    return "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/45 dark:bg-rose-500/15 dark:text-rose-300";
  }
  return "border-slate-300 bg-slate-100 text-slate-600 dark:border-[#363d4d] dark:bg-slate-800/80 dark:text-slate-300";
}

function uiStatusBadgeCls(status: UiStatus | FuturesPredictionDto["status"]): string {
  if (status === "READY") {
    return "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/45 dark:bg-emerald-500/15 dark:text-emerald-300";
  }
  if (status === "RESEARCH") {
    return "border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-500/45 dark:bg-violet-500/15 dark:text-violet-300";
  }
  if (status === "WATCH" || status === "EMERGING") {
    return "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/45 dark:bg-amber-500/15 dark:text-amber-300";
  }
  if (status === "AVOID" || status === "REJECTED") {
    return "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/45 dark:bg-rose-500/15 dark:text-rose-300";
  }
  return "border-slate-300 bg-slate-100 text-slate-700 dark:border-[#363d4d] dark:bg-slate-800/80 dark:text-slate-300";
}

function UiStatusPill({ status, labelText, title }: { status: UiStatus | FuturesPredictionDto["status"]; labelText: string; title?: string }) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${uiStatusBadgeCls(status)}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {labelText}
    </span>
  );
}

function SignalPill({ p }: { p: FuturesPredictionDto }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10.5px] font-extrabold ${signalBadgeCls(p.signal)}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {SIGNAL_TEXT[p.signal]}
    </span>
  );
}

/** BUY vs SELL evidence as two small bars - a ranking, not a probability. */
function ScoreBars({ p }: { p: FuturesPredictionDto }) {
  const pct = (v: number, max: number) => `${Math.min(100, Math.max(0, (v / Math.max(1, max)) * 100))}%`;
  return (
    <div
      className="flex min-w-[125px] flex-col gap-1.5 text-[11px] font-bold tabular-nums"
      title={`Best possible with the data available: BUY ${p.technicalScore.buyMax}, SELL ${p.technicalScore.sellMax}. A ranking, not a win probability.`}
    >
      <div className="grid grid-cols-[26px_1fr_24px] items-center gap-1.5">
        <small className="text-[10px] font-bold text-slate-500 dark:text-slate-400">Buy</small>
        <span className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-[#272c38]">
          <i className="block h-full rounded-full bg-gradient-to-r from-emerald-400 to-emerald-600" style={{ width: pct(p.technicalScore.buy, p.technicalScore.buyMax) }} />
        </span>
        <b className="text-right text-emerald-600 dark:text-emerald-400">{p.technicalScore.buy.toFixed(0)}</b>
      </div>
      <div className="grid grid-cols-[26px_1fr_24px] items-center gap-1.5">
        <small className="text-[10px] font-bold text-slate-500 dark:text-slate-400">Sell</small>
        <span className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-[#272c38]">
          <i className="block h-full rounded-full bg-gradient-to-r from-rose-400 to-rose-600" style={{ width: pct(p.technicalScore.sell, p.technicalScore.sellMax) }} />
        </span>
        <b className="text-right text-rose-600 dark:text-rose-400">{p.technicalScore.sell.toFixed(0)}</b>
      </div>
    </div>
  );
}

function KpiCard({
  title,
  value,
  sub,
  badge,
  icon: Icon,
  tone,
  dark,
  action,
}: {
  title: string;
  value: ReactNode;
  sub: string;
  badge: string;
  icon: LucideIcon;
  tone: "primary" | "profit" | "indigo" | "warn";
  dark: boolean;
  action?: ReactNode;
}) {
  const iconCls = dark
    ? tone === "profit"
      ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
      : tone === "warn"
        ? "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30"
        : "bg-blue-500/15 text-blue-400 ring-1 ring-blue-500/30"
    : tone === "profit"
      ? "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80"
      : tone === "warn"
        ? "bg-amber-50 text-amber-600 ring-1 ring-amber-200/80"
        : "bg-blue-50 text-blue-700 ring-1 ring-blue-200/80";

  return (
    <div
      className={`relative flex flex-col justify-between gap-2 overflow-hidden rounded-[16px] border px-4 py-3.5 transition-all ${
        dark
          ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.8)] hover:border-[#363d4d]"
          : "border-slate-300/80 bg-white shadow-sm hover:border-blue-300"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${iconCls}`}>
            <Icon size={13} aria-hidden />
          </span>
          <span className={`truncate text-[0.65rem] font-extrabold uppercase tracking-[0.1em] ${dark ? "text-slate-400" : "text-slate-500"}`}>
            {title}
          </span>
        </div>
        <span
          className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
            dark ? "border-[#272c38] bg-[#12151c] text-slate-300" : "border-slate-200 bg-slate-50 text-slate-600"
          }`}
        >
          {badge}
        </span>
      </div>

      <div>
        <strong className={`block text-xl font-extrabold tracking-tight tabular-nums sm:text-[1.4rem] ${dark ? "text-white" : "text-slate-950"}`}>
          {value}
        </strong>
        <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2">
          <span className={`truncate text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>{sub}</span>
          {action}
        </div>
      </div>
    </div>
  );
}

/** Visual Trade Plan Ladder (Stop -> Entry -> T1 -> T2) + BUY/SELL Evidence Graph for Card View */
function FuturesPlanGraph({ p, dark }: { p: FuturesPredictionDto; dark: boolean }) {
  const buyPct = Math.min(100, Math.max(0, (p.technicalScore.buy / Math.max(1, p.technicalScore.buyMax)) * 100));
  const sellPct = Math.min(100, Math.max(0, (p.technicalScore.sell / Math.max(1, p.technicalScore.sellMax)) * 100));
  const leanSide =
    p.signal !== "NO_TRADE"
      ? p.signal
      : p.classification?.direction === "BUY" || p.classification?.direction === "SELL"
        ? p.classification.direction
        : p.technicalScore.buy >= p.technicalScore.sell
          ? "BUY"
          : "SELL";

  const hasPlan = p.entryRange.minimum !== null && p.stopLoss !== null && p.targets.length > 0;
  const entryMid =
    p.entryRange.minimum !== null && p.entryRange.maximum !== null
      ? (p.entryRange.minimum + p.entryRange.maximum) / 2
      : p.referencePrice;
  const t1 = p.targets[0]?.level ?? null;
  const t2 = p.targets[1]?.level ?? p.targets[0]?.level ?? null;

  let entryPos = 35;
  let t1Pos = 68;
  let t2Pos = 92;
  if (hasPlan && p.stopLoss !== null && entryMid !== null && t2 !== null && t2 !== p.stopLoss) {
    const span = Math.abs(t2 - p.stopLoss);
    entryPos = Math.min(82, Math.max(18, (Math.abs(entryMid - p.stopLoss) / span) * 100));
    if (t1 !== null) {
      t1Pos = Math.min(92, Math.max(entryPos + 8, (Math.abs(t1 - p.stopLoss) / span) * 100));
    }
    t2Pos = 96;
  }

  return (
    <div className={`rounded-xl border p-2.5 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200/90 bg-slate-50/80"}`}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
            leanSide === "BUY"
              ? dark
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : "border-emerald-200 bg-emerald-50 text-emerald-700"
              : dark
                ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {leanSide === "BUY" ? <ArrowUpRight size={10} /> : <ArrowDownRight size={10} />}
          {p.signal !== "NO_TRADE" ? `${p.signal} Setup` : `Leaning ${leanSide}`}
        </span>

        <div className="flex items-center gap-3 text-[10.5px] font-bold tabular-nums">
          <span className="inline-flex items-center gap-1.5 text-emerald-500 dark:text-emerald-400">
            Buy {p.technicalScore.buy.toFixed(0)}
            <span className={`inline-block h-1.5 w-12 overflow-hidden rounded-full ${dark ? "bg-slate-800" : "bg-slate-200"}`}>
              <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${buyPct}%` }} />
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-500 dark:text-rose-400">
            Sell {p.technicalScore.sell.toFixed(0)}
            <span className={`inline-block h-1.5 w-12 overflow-hidden rounded-full ${dark ? "bg-slate-800" : "bg-slate-200"}`}>
              <span className="block h-full rounded-full bg-rose-500" style={{ width: `${sellPct}%` }} />
            </span>
          </span>
        </div>
      </div>

      {hasPlan ? (
        <div>
          <div className={`relative h-2 w-full overflow-hidden rounded-full ${dark ? "bg-slate-800" : "bg-slate-200"}`}>
            <div className="absolute inset-y-0 left-0 bg-rose-500/65" style={{ width: `${entryPos}%` }} />
            <div className="absolute inset-y-0 bg-emerald-500/75" style={{ left: `${entryPos}%`, width: `${100 - entryPos}%` }} />
            <div className="absolute bottom-0 top-0 w-1 bg-blue-400 shadow" style={{ left: `${entryPos}%` }} title="Entry zone" />
            <div className="absolute bottom-0 top-0 w-0.5 bg-emerald-200" style={{ left: `${t1Pos}%` }} title="Target 1" />
            <div className="absolute bottom-0 top-0 w-0.5 bg-white" style={{ left: `${t2Pos}%` }} title="Target 2" />
          </div>
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[10.5px] font-bold tabular-nums">
            <span className="text-rose-600 dark:text-rose-400">Stop {inr(p.stopLoss, 1)}</span>
            <span className={dark ? "text-blue-400" : "text-blue-700"}>
              Entry {inr(p.entryRange.minimum, 1)}–{inr(p.entryRange.maximum, 1)}
            </span>
            <span className="text-emerald-600 dark:text-emerald-400">
              T1 {inr(t1, 1)}
              {t2 && t2 !== t1 ? ` · T2 ${inr(t2, 1)}` : ""}
            </span>
          </div>
        </div>
      ) : p.referenceLevels?.lean ? (
        <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-semibold tabular-nums">
          <span className="text-slate-500 dark:text-slate-400">Reference plan:</span>
          <span className="text-blue-600 dark:text-blue-400">Entry ~{inr(p.referenceLevels.lean.entry, 1)}</span>
          <span className="text-rose-600 dark:text-rose-400">Stop {inr(p.referenceLevels.lean.stopLoss, 1)}</span>
          <span className="text-emerald-600 dark:text-emerald-400">T1 {inr(p.referenceLevels.lean.targets[0], 1)}</span>
        </div>
      ) : (
        <div className={`text-[11px] font-medium ${dark ? "text-slate-400" : "text-slate-500"}`}>
          {label(p.marketRegime.directional)} · {label(p.marketRegime.volatility)} volatility · OI{" "}
          {p.oiClassification === "UNAVAILABLE" ? "—" : label(p.oiClassification)}
        </div>
      )}
    </div>
  );
}

function FuturesSetupCard({
  p,
  rank,
  paperOn,
  dark,
  onOpen,
  onTrade,
}: {
  p: FuturesPredictionDto;
  rank: number;
  paperOn: boolean;
  dark: boolean;
  onOpen: () => void;
  onTrade: (t: TradeTicketInput) => void;
}) {
  const ticket = ticketFromPrediction(p);
  const traded = p.signal !== "NO_TRADE";
  const s = p.scenarioPerLot;
  const st = uiStatus(p);
  const reason = p.classification && p.classification.status !== "READY" ? plainReason(p) : null;
  const topBorder =
    p.signal === "BUY"
      ? "bg-[#2962ff]"
      : p.signal === "SELL"
        ? "bg-gradient-to-r from-rose-500 via-amber-400 to-transparent"
        : st === "RESEARCH"
          ? "bg-gradient-to-r from-violet-500 via-blue-500 to-transparent"
          : p.classification?.status === "WATCH"
            ? "bg-gradient-to-r from-amber-400 via-blue-400 to-transparent"
            : "bg-gradient-to-r from-slate-500/60 to-transparent";

  const tileBase = dark
    ? "rounded-xl border border-[#272c38]/90 bg-[#12151c] px-2.5 py-2"
    : "rounded-xl border border-slate-200/90 bg-slate-50/80 px-2.5 py-2";

  return (
    <article
      onClick={onOpen}
      className={`group relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-[16px] border transition-all hover:-translate-y-px ${
        dark
          ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_12px_28px_-14px_rgba(0,0,0,0.85)] hover:border-[#363d4d]"
          : "border-slate-300/80 bg-white shadow-sm hover:border-blue-300"
      }`}
    >
      <div className={`h-[3px] w-full shrink-0 ${topBorder}`} aria-hidden />

      <div className="flex flex-1 flex-col justify-between gap-2.5 p-3.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={`inline-flex h-6 min-w-[24px] shrink-0 items-center justify-center rounded-lg border px-1.5 text-[11px] font-extrabold tabular-nums ${
                rank === 1 && traded
                  ? "border-emerald-400 bg-gradient-to-br from-emerald-400 to-blue-400 text-slate-950"
                  : dark
                    ? "border-[#363d4d] bg-[#1f2533] text-slate-300"
                    : "border-slate-200 bg-slate-100 text-slate-600"
              }`}
            >
              {rank}
            </span>
            <span
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border text-[11px] font-extrabold ${
                dark ? "border-blue-500/35 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-700"
              }`}
            >
              {p.instrument.slice(0, 2)}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <strong className={`truncate text-sm font-extrabold tracking-tight ${dark ? "text-white group-hover:text-blue-400" : "text-slate-950"}`}>
                  {p.instrument}
                </strong>
                <span className={`text-xs font-bold tabular-nums ${dark ? "text-slate-300" : "text-slate-700"}`}>
                  {inr(p.referencePrice)}
                </span>
                {p.changePct !== null && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                      p.changePct >= 0
                        ? dark
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-emerald-50 text-emerald-700"
                        : dark
                          ? "bg-rose-500/15 text-rose-300"
                          : "bg-rose-50 text-rose-700"
                    }`}
                  >
                    {p.changePct >= 0 ? "+" : ""}
                    {p.changePct.toFixed(2)}%
                  </span>
                )}
              </div>
              <div className={`mt-0.5 truncate text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                Exp {expiryText(p.expiry)} · Lot {p.lotSize.toLocaleString("en-IN")}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5" onClick={stop}>
            {paperOn && (
              <button
                type="button"
                disabled={!ticket}
                onClick={() => ticket && onTrade(ticket)}
                title={ticket ? `Paper trade (${ticket.side})` : `Trade unavailable — ${UI_TEXT[st]}`}
                aria-label={
                  ticket
                    ? `${st === "RESEARCH" ? "Paper trade" : "Trade"} ${p.instrument} (${ticket.side === "BUY" ? "buy" : "sell"})`
                    : `Trade unavailable for ${p.instrument}`
                }
                className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  ticket
                    ? ticket.side === "BUY"
                      ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                      : "border-rose-500/45 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25"
                    : dark
                      ? "border-[#272c38] bg-[#12151c] text-slate-500"
                      : "border-slate-200 bg-slate-50 text-slate-400"
                }`}
              >
                <ShoppingCart size={13} />
              </button>
            )}
            <AlertBell instrument={p.instrument} profile={p.profile} compact />
            <WatchStar symbol={p.instrument} />
            <Link
              to={detailPath(p)}
              state={{ prediction: p }}
              aria-label={`View ${p.instrument} details`}
              className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
                dark
                  ? "border-[#272c38] bg-[#12151c] text-slate-300 hover:border-blue-400/60 hover:text-blue-400"
                  : "border-slate-200 bg-slate-50 text-slate-600 hover:border-blue-300 hover:text-blue-700"
              }`}
            >
              <ArrowUpRight size={13} />
            </Link>
          </div>
        </div>

        <div
          className={`flex flex-wrap items-center justify-between gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] ${
            dark ? "border-[#272c38]/80 bg-[#12151c]" : "border-slate-200 bg-slate-50/90"
          }`}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <SignalPill p={p} />
            <UiStatusPill status={st} labelText={UI_TEXT[st]} title={UI_HELP[st]} />
            {(p.strategyName || p.classification?.candidateStrategyId) && (
              <span className={`font-bold ${dark ? "text-slate-200" : "text-slate-800"}`}>
                · {p.strategyName ?? p.classification?.candidateStrategyId}
              </span>
            )}
          </div>
        </div>

        <FuturesPlanGraph p={p} dark={dark} />

        <div className="grid grid-cols-2 gap-1.5">
          <div className={tileBase}>
            <span className={`block text-[10px] font-extrabold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-600"}`}>
              Profit / Loss per Lot
            </span>
            {s ? (
              <>
                <strong className={`mt-0.5 block text-xs font-extrabold tabular-nums ${dark ? "text-emerald-400" : "text-emerald-700"}`}>
                  +{rupees(s.netProfitAtTarget1)} <span className={`text-[10px] font-semibold ${dark ? "text-slate-400" : "text-slate-600"}`}>at T1</span>
                </strong>
                <span className={`block text-[10.5px] font-bold tabular-nums ${dark ? "text-rose-400" : "text-rose-700"}`}>
                  −{rupees(s.netLossAtStop)} at stop
                </span>
              </>
            ) : p.referenceLevels?.lean ? (
              <>
                <strong className={`mt-0.5 block text-xs font-extrabold tabular-nums ${dark ? "text-emerald-400" : "text-emerald-700"}`}>
                  +{rupees(p.referenceLevels.lean.netProfitAtTarget1)}
                </strong>
                <span className={`block text-[10.5px] font-bold tabular-nums ${dark ? "text-rose-400" : "text-rose-700"}`}>
                  −{rupees(p.referenceLevels.lean.netLossAtStop)} stop
                </span>
              </>
            ) : (
              <span className={`mt-0.5 block text-xs font-semibold ${dark ? "text-slate-400" : "text-slate-500"}`}>
                {p.plannedRisk !== null ? `${rupees(p.plannedRisk)} risk` : "—"}
              </span>
            )}
          </div>

          <div className={tileBase}>
            <span className={`block text-[10px] font-extrabold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-600"}`}>
              Reward : Risk &amp; Margin
            </span>
            <strong className={`mt-0.5 block text-xs font-extrabold tabular-nums ${dark ? "text-white" : "text-slate-900"}`}>
              {p.netRewardRisk !== null ? `1 : ${p.netRewardRisk.toFixed(2)}` : "—"}
            </strong>
            <span className={`block truncate text-[10.5px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
              {p.eligibility?.marginPerLot != null ? `Margin ≈ ${rupees(p.eligibility.marginPerLot)}` : `Lot ${p.lotSize}`}
            </span>
          </div>
        </div>
      </div>

      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-t px-3.5 py-2 text-[11px] ${
          dark ? "border-[#272c38]/80 bg-[#141820] text-slate-400" : "border-slate-200/80 bg-slate-50 text-slate-600"
        }`}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {reason && <span className={`truncate ${dark ? "text-slate-300" : "text-slate-700"}`}>{reason}</span>}
          {p.dataStatus && p.dataStatus !== "LIVE" && (
            <span className={`font-semibold ${dataTone(p.dataStatus)}`}>{dataLabel(p.dataStatus)}</span>
          )}
        </div>
        <span className="shrink-0 font-semibold">{p.expectedHoldingDuration}</span>
      </div>
    </article>
  );
}

/* ---------- Table Row Component ---------- */

function FuturesRow({
  p,
  rank,
  paperOn,
  dark,
  onOpen,
  onTrade,
}: {
  p: FuturesPredictionDto;
  rank: number;
  paperOn: boolean;
  dark: boolean;
  onOpen: () => void;
  onTrade: (t: TradeTicketInput) => void;
}) {
  const ticket = ticketFromPrediction(p);
  const traded = p.signal !== "NO_TRADE";
  const s = p.scenarioPerLot;
  const st = uiStatus(p);

  return (
    <tr
      onClick={onOpen}
      className={`cursor-pointer border-0 border-b border-solid align-top transition-colors ${
        dark ? "border-[#272c38]/80 hover:bg-[#1d222e]" : "border-slate-200/80 hover:bg-slate-50"
      }`}
    >
      <td className="px-3 py-3 text-center">
        <span
          className={`inline-flex h-6 min-w-[24px] items-center justify-center rounded-md border px-1.5 text-[11px] font-extrabold tabular-nums ${
            dark ? "border-[#272c38] bg-[#12151c] text-slate-400" : "border-slate-200 bg-slate-100 text-slate-600"
          }`}
        >
          {rank}
        </span>
      </td>

      <td className="min-w-[165px] px-3 py-3">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-[11px] font-extrabold ${
              dark ? "border-blue-500/35 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-700"
            }`}
          >
            {p.instrument.slice(0, 2)}
          </span>
          <strong className={`text-xs font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>{p.instrument}</strong>
        </div>
        <div className="mt-1 flex items-center gap-1.5 text-xs font-bold tabular-nums">
          <span className={dark ? "text-slate-200" : "text-slate-800"}>{inr(p.referencePrice)}</span>
          {p.changePct !== null && (
            <span className={p.changePct >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}>
              {p.changePct >= 0 ? "+" : ""}
              {p.changePct.toFixed(2)}%
            </span>
          )}
        </div>
        <div className={`mt-0.5 text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`} title={p.contract}>
          {p.contract}
        </div>
        <div className={`text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
          Exp {expiryText(p.expiry)} · Lot {p.lotSize.toLocaleString("en-IN")}
        </div>
      </td>

      <td className="min-w-[185px] px-3 py-3">
        <div className="flex flex-col items-start gap-1">
          {p.classification ? (
            <>
              <UiStatusPill status={st} labelText={UI_TEXT[st]} title={UI_HELP[st]} />
              {p.classification.status !== "READY" && plainReason(p) && (
                <span
                  className={`max-w-[220px] text-[11px] leading-snug ${dark ? "text-slate-400" : "text-slate-600"}`}
                  title={p.classification.reasons.map((r) => r.message).join("\n")}
                >
                  {plainReason(p)}
                </span>
              )}
            </>
          ) : (
            <UiStatusPill status={p.status} labelText={STATUS_LABEL[p.status] ?? label(p.status)} />
          )}
          {p.personalBlock && (
            <span title={p.personalBlock} className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
              <Ban size={10} /> Blocked for you
            </span>
          )}
        </div>
      </td>

      <td className="min-w-[160px] px-3 py-3">
        <div className="flex flex-col items-start gap-1">
          <SignalPill p={p} />
          {p.strategyName && <span className={`text-xs font-bold ${dark ? "text-slate-200" : "text-slate-800"}`}>{p.strategyName}</span>}
          {!traded && p.classification && p.classification.direction !== "NEUTRAL" && (
            <span className={`text-[11px] font-semibold ${dark ? "text-slate-300" : "text-slate-700"}`}>
              {p.classification.direction === "BUY" ? "Leaning BUY" : "Leaning SELL"}
              {p.classification.candidateStrategyId ? ` · ${p.classification.candidateStrategyId}` : ""}
            </span>
          )}
        </div>
      </td>

      <td className="min-w-[205px] px-3 py-3 text-xs tabular-nums">
        {p.entryRange.minimum !== null ? (
          <dl className="m-0 flex flex-col gap-0.5">
            <div className="grid grid-cols-[44px_1fr] gap-2">
              <dt className={`text-[10.5px] font-extrabold uppercase ${dark ? "text-slate-400" : "text-slate-500"}`}>Entry</dt>
              <dd className={`m-0 font-bold ${dark ? "text-slate-200" : "text-slate-800"}`}>
                {inr(p.entryRange.minimum)}–{inr(p.entryRange.maximum)}
              </dd>
            </div>
            <div className="grid grid-cols-[44px_1fr] gap-2">
              <dt className={`text-[10.5px] font-extrabold uppercase ${dark ? "text-slate-400" : "text-slate-500"}`}>Stop</dt>
              <dd className="m-0 font-bold text-rose-600 dark:text-rose-400">{inr(p.stopLoss)}</dd>
            </div>
            {p.targets.slice(0, 2).map((t, i) => (
              <div key={i} className="grid grid-cols-[44px_1fr] gap-2">
                <dt className={`text-[10.5px] font-extrabold uppercase ${dark ? "text-slate-400" : "text-slate-500"}`}>Exit {i + 1}</dt>
                <dd className="m-0 font-bold text-emerald-600 dark:text-emerald-400">{inr(t.level)}</dd>
              </div>
            ))}
          </dl>
        ) : p.referenceLevels?.lean ? (
          <dl className="m-0 flex flex-col gap-0.5 opacity-85">
            <div className="grid grid-cols-[44px_1fr] gap-2">
              <dt className={`text-[10.5px] font-extrabold uppercase ${dark ? "text-slate-400" : "text-slate-500"}`}>Entry</dt>
              <dd className={`m-0 font-bold ${dark ? "text-slate-200" : "text-slate-800"}`}>~{inr(p.referenceLevels.lean.entry)}</dd>
            </div>
            <div className="grid grid-cols-[44px_1fr] gap-2">
              <dt className={`text-[10.5px] font-extrabold uppercase ${dark ? "text-slate-400" : "text-slate-500"}`}>Stop</dt>
              <dd className="m-0 font-bold text-rose-600 dark:text-rose-400">{inr(p.referenceLevels.lean.stopLoss)}</dd>
            </div>
            {p.referenceLevels.lean.targets.slice(0, 2).map((t, i) => (
              <div key={i} className="grid grid-cols-[44px_1fr] gap-2">
                <dt className={`text-[10.5px] font-extrabold uppercase ${dark ? "text-slate-400" : "text-slate-500"}`}>Exit {i + 1}</dt>
                <dd className="m-0 font-bold text-emerald-600 dark:text-emerald-400">{inr(t)}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <span className={dark ? "text-slate-500" : "text-slate-400"}>—</span>
        )}
      </td>

      <td className="whitespace-nowrap px-3 py-3 text-right text-xs tabular-nums">
        {s ? (
          <div className="flex flex-col items-end gap-0.5">
            <strong className="font-extrabold text-emerald-600 dark:text-emerald-400">+{rupees(s.netProfitAtTarget1)}</strong>
            <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400">−{rupees(s.netLossAtStop)} stop</span>
          </div>
        ) : p.referenceLevels?.lean ? (
          <div className="flex flex-col items-end gap-0.5">
            <strong className="font-extrabold text-emerald-600 dark:text-emerald-400">
              +{rupees(p.referenceLevels.lean.netProfitAtTarget1)}
            </strong>
            <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
              −{rupees(p.referenceLevels.lean.netLossAtStop)} stop
            </span>
          </div>
        ) : (
          <span className={dark ? "text-slate-500" : "text-slate-400"}>—</span>
        )}
      </td>

      <td className="px-3 py-3">
        <ScoreBars p={p} />
      </td>

      <td className="px-3 py-3 text-right" onClick={stop}>
        <div className="inline-flex items-center justify-end gap-1.5">
          {paperOn && (
            <button
              type="button"
              disabled={!ticket}
              onClick={() => ticket && onTrade(ticket)}
              aria-label={
                ticket
                  ? `${st === "RESEARCH" ? "Paper trade" : "Trade"} ${p.instrument} (${ticket.side === "BUY" ? "buy" : "sell"})`
                  : `Trade unavailable for ${p.instrument} - ${(p.classification?.status ?? "NO_TRADE").replace(/_/g, " ")}`
              }
              title={
                ticket
                  ? st === "RESEARCH"
                    ? "Paper trade this research setup - virtual money, strategy not proven yet"
                    : "Trade this READY signal (paper)"
                  : `Trade unavailable - ${(p.classification?.status ?? "NO TRADE").replace(/_/g, " ")}. Watchlist and details stay available.`
              }
              className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                ticket
                  ? ticket.side === "BUY"
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/45 dark:bg-emerald-500/15 dark:text-emerald-300"
                    : "border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-500/45 dark:bg-rose-500/15 dark:text-rose-300"
                  : dark
                    ? "border-[#272c38] bg-[#12151c] text-slate-500"
                    : "border-slate-200 bg-slate-50 text-slate-400"
              }`}
            >
              <ShoppingCart size={13} aria-hidden />
            </button>
          )}
          <AlertBell instrument={p.instrument} profile={p.profile} compact />
          <WatchStar symbol={p.instrument} />
          <Link
            to={detailPath(p)}
            state={{ prediction: p }}
            aria-label={`View ${p.instrument} details`}
            title="Details"
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
              dark
                ? "border-[#272c38] bg-[#12151c] text-slate-300 hover:border-blue-400/60 hover:text-blue-400"
                : "border-slate-300 bg-slate-50 text-slate-600 hover:border-blue-400 hover:text-blue-700"
            }`}
          >
            <ArrowUpRight size={13} />
          </Link>
        </div>
      </td>
    </tr>
  );
}

/* ---------- Plain-Language & Decision Intelligence Panels ---------- */

const PROFILES: FuturesProfile[] = ["SWING", "POSITIONAL", "INTRADAY"];
const PROFILE_HELP: Record<string, string> = {
  SWING: "Held for a few sessions",
  POSITIONAL: "Held for a few weeks",
  INTRADAY: "Opened and closed the same day",
};

const GUIDE_KEY = "futures.radar.guideOpen";
const readGuideOpen = () => {
  try {
    return localStorage.getItem(GUIDE_KEY) !== "false";
  } catch {
    return true;
  }
};

const MARKET_CHECK = "Not against the market trend";

function MarketTrendNote({ items, profile, dark }: { items: FuturesPredictionDto[]; profile?: FuturesProfile; dark: boolean }) {
  const detail = items.map((p) => p.riskChecks?.find((c) => c.check === MARKET_CHECK)?.detail).find((d) => d && !/unavailable/.test(d));
  const m = detail?.match(/^(\S+) daily trend (up|down|sideways)/);
  const paused = profile === "INTRADAY";
  if (!m && !paused) return null;
  const [, bench, dir] = m ?? [];
  const allowed =
    dir === "up" ? "only BUY setups are allowed" : dir === "down" ? "only SELL setups are allowed" : "BUY and SELL setups are both allowed";
  return (
    <div
      role="note"
      className={`flex flex-col gap-1 rounded-xl border border-l-[3.5px] border-l-[#2962ff] px-4 py-2.5 text-xs leading-relaxed ${
        dark ? "border-[#272c38] bg-[#171b24] text-slate-300" : "border-slate-300/85 bg-white text-slate-700 shadow-sm"
      }`}
    >
      {m && (
        <p className="m-0">
          <strong className={dir === "up" ? "text-emerald-600 dark:text-emerald-400" : dir === "down" ? "text-rose-600 dark:text-rose-400" : ""}>
            {bench} trend: {dir}
          </strong>{" "}
          — {allowed}. In a year of testing, trades against the overall market trend lost money in every trading style, so they&apos;re blocked.
        </p>
      )}
      {paused && (
        <p className="m-0">
          <strong className={dark ? "text-amber-300" : "text-amber-800"}>Intraday suggestions are paused.</strong> In a year of testing, intraday setups lost money after costs in every period we checked. You can still see them to learn and paper trade them — they&apos;re never shown as Ready.
        </p>
      )}
    </div>
  );
}

function OppCard({ title, o, empty }: { title: string; o: RankedOpportunityDto | null; empty: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-2xl border border-slate-200 bg-[#f4f7fc] p-3.5 text-xs dark:border-[#272c38] dark:bg-[#12151c]">
      <small className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">{title}</small>
      {o ? (
        <>
          <strong className="text-sm font-extrabold text-slate-950 dark:text-white">
            {o.side} {o.instrument}{" "}
            <span className="font-semibold text-slate-500 dark:text-slate-400">
              · {label(o.profile)} · {o.strategyId} {o.strategyName}
            </span>
          </strong>
          <span className="text-slate-700 dark:text-slate-300">
            Expected per lot (conservative):{" "}
            <b className={(o.conservativeNetPerLot ?? 0) > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}>
              {signedRupees(o.conservativeNetPerLot)}
            </b>{" "}
            ({signedR(o.conservativeR)}) · typical {signedRupees(o.expectedNetPerLot)}
          </span>
          <span className="text-slate-500 dark:text-slate-400">
            Won{" "}
            {o.history
              ? `${o.history.winRate.toFixed(0)}% of ${o.history.trades} past trades (at worst ~${o.history.winRateLow.toFixed(0)}%)`
              : "no history"}{" "}
            · avg win {signedRupees(o.avgNetWinPerLot)} / loss {signedRupees(o.avgNetLossPerLot === null ? null : -o.avgNetLossPerLot)}
          </span>
        </>
      ) : (
        <p className="m-0 text-slate-600 dark:text-slate-400">{empty}</p>
      )}
    </div>
  );
}

/**
 * Expected-return ranking across all 54 contracts and every style: the strongest validated recommendation (usually
 * none - NO TRADE), kept apart from the strongest research candidate (paper only), and the top five to monitor.
 */
export function ExpectedReturnPanel({ ranking }: { ranking: OpportunityRankingDto }) {
  return (
    <section
      aria-label="Opportunities by expected return"
      className="overflow-hidden rounded-[20px] border border-slate-300/85 bg-white shadow-sm dark:border-[#272c38] dark:bg-[#171b24]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-0 border-b border-solid border-slate-200 bg-[#f4f7fc] px-5 py-3.5 dark:border-[#272c38] dark:bg-[#141820]">
        <div>
          <strong className="block text-sm font-extrabold text-slate-950 dark:text-white">Opportunities by expected return</strong>
          <p className="m-0 mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            {ranking.note} Expected values come from each strategy&apos;s past trades applied to today&apos;s plan; &quot;conservative&quot; uses the low end of its win rate.
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full border px-3 py-1 text-xs font-extrabold ${
            ranking.decision === "TRADE"
              ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/45 dark:bg-emerald-500/15 dark:text-emerald-300"
              : "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/45 dark:bg-amber-500/15 dark:text-amber-300"
          }`}
        >
          {ranking.decision === "TRADE" ? "Validated trade available" : "NO TRADE"}
        </span>
      </div>

      <div className="flex flex-col gap-4 p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <OppCard
            title="Strongest validated recommendation"
            o={ranking.validated}
            empty="None - no strategy has passed testing with a positive conservative edge."
          />
          <OppCard
            title="Strongest research candidate (paper only)"
            o={ranking.research}
            empty="None with enough history right now."
          />
        </div>

        {ranking.monitor.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#272c38]">
            <table className="w-full min-w-[820px] border-collapse text-left text-xs tabular-nums" aria-label="Top five to monitor">
              <thead>
                <tr className="border-0 border-b border-solid border-slate-200 bg-slate-50/80 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:border-[#272c38] dark:bg-[#141820] dark:text-slate-400">
                  <th className="px-3 py-2.5">#</th>
                  <th className="px-3 py-2.5">Contract</th>
                  <th className="px-3 py-2.5">Side · strategy</th>
                  <th className="px-3 py-2.5 text-right">Won (worst case)</th>
                  <th className="px-3 py-2.5 text-right">Avg win / loss per lot</th>
                  <th className="px-3 py-2.5 text-right">Expected per lot</th>
                  <th className="px-3 py-2.5 text-right">Typical adverse move</th>
                  <th className="px-3 py-2.5 text-right">Gap risk per lot</th>
                  <th className="px-3 py-2.5 text-right">Fits you</th>
                  <th className="px-3 py-2.5">Role</th>
                </tr>
              </thead>
              <tbody>
                {ranking.monitor.map((o, i) => (
                  <tr
                    key={`${o.instrument}-${o.profile}-${o.side}`}
                    className="border-0 border-b border-solid border-slate-100 last:border-b-0 dark:border-[#272c38]/70"
                  >
                    <td className="px-3 py-2.5 font-extrabold text-slate-400">{i + 1}</td>
                    <td className="px-3 py-2.5">
                      <strong className="block font-extrabold text-slate-950 dark:text-white">{o.instrument}</strong>
                      <small className="text-[11px] text-slate-500 dark:text-slate-400">
                        {label(o.profile)} · exp {o.expiry}
                      </small>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={o.side === "BUY" ? "font-extrabold text-emerald-600 dark:text-emerald-400" : "font-extrabold text-rose-600 dark:text-rose-400"}>
                        {o.side}
                      </span>{" "}
                      <span className="text-slate-500 dark:text-slate-400">{o.strategyId}</span>
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-700 dark:text-slate-300">
                      {o.history ? `${o.history.winRate.toFixed(0)}% (${o.history.winRateLow.toFixed(0)}%)` : "—"}
                      <small className="block text-[10.5px] text-slate-500 dark:text-slate-400">{o.history?.trades ?? 0} trades</small>
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-700 dark:text-slate-300">
                      {signedRupees(o.avgNetWinPerLot)} / {signedRupees(o.avgNetLossPerLot === null ? null : -o.avgNetLossPerLot)}
                    </td>
                    <td className={`px-3 py-2.5 text-right font-extrabold ${(o.conservativeNetPerLot ?? 0) > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                      <b>{signedRupees(o.conservativeNetPerLot)}</b>
                      <small className="block font-normal text-slate-500 dark:text-slate-400">typical {signedRupees(o.expectedNetPerLot)}</small>
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-700 dark:text-slate-300">
                      {o.expectedAdversePts === null ? "—" : `${o.expectedAdversePts.toFixed(1)} pts`}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-700 dark:text-slate-300" title={o.notes.join("\n")}>
                      {o.gapRiskPerLot === null ? "—" : `₹${o.gapRiskPerLot.toLocaleString("en-IN")}`}
                      {o.gapBeyondStop ? <small className="block font-bold text-rose-600 dark:text-rose-400">past the stop</small> : null}
                      {o.eventInWindow ? <small className="block text-amber-600 dark:text-amber-300">event ahead</small> : null}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-slate-700 dark:text-slate-300">
                      {o.affordableLots === null ? "set capital" : o.affordableLots > 0 ? `${o.affordableLots} lot` : "0 lots"}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">
                      {o.role === "VALIDATED" ? "Trade" : o.role === "RESEARCH" ? "Research · paper" : "Monitor"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

const FORWARD_REVIEW_TRADES = 30;

/**
 * "Will following this make money?" - the honest answer in plain words, from live numbers only.
 */
export function ProfitHonesty({
  items,
  capitalSet,
  riskPct,
}: {
  items: FuturesPredictionDto[];
  capitalSet: boolean;
  riskPct: number | null;
}) {
  const { data: research } = useGetFuturesResearchQuery(undefined, { pollingInterval: 5 * 60_000, skipPollingIfUnfocused: true });
  const ready = items.filter((p) => uiStatus(p) === "READY").length;
  const researchSetups = items.filter((p) => uiStatus(p) === "RESEARCH");
  const withPlan = items.filter((p) => ["READY", "RESEARCH"].includes(uiStatus(p)));
  const fits = withPlan.filter((p) => (p.eligibility?.riskLots ?? 0) >= 1 && (p.eligibility?.marginLots ?? 1) >= 1).length;
  const finished = research?.byStrategy.reduce((a, s) => a + s.evaluated, 0) ?? 0;
  const won = research?.byStrategy.reduce((a, s) => a + (s.winRate !== null ? (s.winRate / 100) * s.evaluated : 0), 0) ?? 0;
  const avgR = finished ? (research?.byStrategy.reduce((a, s) => a + (s.avgNetR ?? 0) * s.evaluated, 0) ?? 0) / finished : null;

  return (
    <section
      aria-label="Will following this make money?"
      className={`flex flex-col justify-between overflow-hidden rounded-[20px] border border-l-[4px] bg-white shadow-sm dark:bg-[#171b24] ${
        ready
          ? "border-slate-300/85 border-l-emerald-500 dark:border-[#272c38] dark:border-l-emerald-500"
          : "border-slate-300/85 border-l-amber-500 dark:border-[#272c38] dark:border-l-amber-500"
      }`}
    >
      <div className="p-5">
        <div className="flex items-start gap-3">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
              ready
                ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300"
                : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300"
            }`}
          >
            <ShieldCheck size={17} aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="m-0 text-base font-extrabold tracking-tight text-slate-950 dark:text-white">
              Will following this make money?
            </h2>
            <p className="m-0 mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              {ready ? (
                <>
                  <strong className="font-extrabold text-emerald-700 dark:text-emerald-300">Possibly - but nothing is guaranteed.</strong>{" "}
                  {ready} Ready trade{ready === 1 ? "" : "s"} passed every test on past data. Past results can still fail; size small and always use the stop.
                </>
              ) : (
                <>
                  <strong className="font-extrabold text-amber-800 dark:text-amber-300">Not proven yet.</strong> Nothing here has passed testing, so nothing on this page is a suggestion to trade real money.
                </>
              )}
            </p>
          </div>
        </div>

        <ul className="m-0 mt-4 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2">
          <li className="rounded-xl border border-slate-200 bg-[#f4f7fc] px-3 py-2.5 text-xs leading-relaxed text-slate-700 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-300">
            <b className="font-extrabold text-slate-950 dark:text-white">{ready}</b> ready to trade - only these passed testing (100+ past trades, wins at least 1.3× losses, profitable in 5 of 6 periods).
          </li>
          <li className="rounded-xl border border-slate-200 bg-[#f4f7fc] px-3 py-2.5 text-xs leading-relaxed text-slate-700 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-300">
            <b className="font-extrabold text-slate-950 dark:text-white">{researchSetups.length}</b> research setup{researchSetups.length === 1 ? "" : "s"} (paper only). Their strategies looked promising on past data, but the same months were used to design them - that isn&apos;t proof.
          </li>
          <li className="rounded-xl border border-slate-200 bg-[#f4f7fc] px-3 py-2.5 text-xs leading-relaxed text-slate-700 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-300">
            Real-time proof so far: <b className="font-extrabold text-slate-950 dark:text-white">{finished}</b> of {FORWARD_REVIEW_TRADES} paper trades finished
            {finished >= FORWARD_REVIEW_TRADES && avgR !== null
              ? <> - won {Math.round((100 * won) / finished)}%, average {avgR >= 0 ? "+" : ""}{avgR.toFixed(2)}R per trade{avgR > 0 ? " (promising, still not a guarantee)" : " (losing so far)"}.</>
              : <> - too few to judge yet. A strategy is only reviewed after {FORWARD_REVIEW_TRADES}.</>}
          </li>
          <li className="rounded-xl border border-slate-200 bg-[#f4f7fc] px-3 py-2.5 text-xs leading-relaxed text-slate-700 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-300">
            {!capitalSet
              ? <>Set your trading capital in <Link to="/preferences" className="font-bold text-[#2962ff] underline dark:text-blue-400">Preferences</Link> to see which setups fit you.</>
              : withPlan.length === 0
                ? <>Your capital: nothing to size right now.</>
                : fits === 0
                  ? <>Your capital: <b className="font-extrabold text-slate-950 dark:text-white">none</b> of these fit - one lot would risk more than {riskPct ?? 0.25}% of your capital. That rule protects you; it isn&apos;t a bug.</>
                  : <>Your capital: <b className="font-extrabold text-slate-950 dark:text-white">{fits}</b> of {withPlan.length} fit your {riskPct ?? 0.25}% risk per trade.</>}
          </li>
        </ul>
      </div>

      <p className="m-0 border-0 border-t border-solid border-slate-200 bg-[#f4f7fc] px-5 py-2.5 text-[11px] font-medium text-slate-600 dark:border-[#272c38] dark:bg-[#141820] dark:text-slate-400">
        Futures use leverage — a price gap can lose more than the stop. Until a setup shows <b className="text-slate-900 dark:text-white">Ready</b>, paper trade only.
      </p>
    </section>
  );
}

function TodayAnswer({
  ready,
  counts,
  checked,
  gateOn,
  loading,
  onOpen,
  why,
}: {
  ready: FuturesPredictionDto[];
  counts: Partial<Record<UiStatus, number>>;
  checked: number;
  gateOn: boolean;
  loading: boolean;
  onOpen: (p: FuturesPredictionDto) => void;
  why: Array<{ reason: string; count: number }>;
}) {
  const chip = (n: number | undefined, text: string, toneCls: string) =>
    n ? (
      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${toneCls}`}>
        <b className="font-extrabold tabular-nums">{n}</b>
        <span>{text}</span>
      </span>
    ) : null;

  return (
    <section
      aria-label="Today's answer"
      className={`flex flex-col justify-between overflow-hidden rounded-[20px] border border-l-[4px] bg-white p-5 shadow-sm dark:bg-[#171b24] ${
        ready.length
          ? "border-slate-300/85 border-l-emerald-500 dark:border-[#272c38] dark:border-l-emerald-500"
          : "border-slate-300/85 border-l-amber-500 dark:border-[#272c38] dark:border-l-amber-500"
      }`}
    >
      <div>
        <div className="flex items-start gap-3.5">
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
              ready.length
                ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300"
                : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300"
            }`}
          >
            {ready.length ? <CircleCheck size={20} aria-hidden /> : <Hourglass size={20} aria-hidden />}
          </span>

          <div className="min-w-0 flex-1">
            <span className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
              Today&apos;s answer
            </span>
            {loading ? (
              <h2 className="m-0 mt-0.5 text-lg font-extrabold tracking-tight text-slate-950 dark:text-white">
                Checking every contract…
              </h2>
            ) : ready.length ? (
              <>
                <h2 className="m-0 mt-0.5 text-lg font-extrabold tracking-tight text-slate-950 dark:text-white">
                  {ready.length} trade{ready.length === 1 ? "" : "s"} ready to consider
                </h2>
                <p className="m-0 mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Every check passed and the strategy behind {ready.length === 1 ? "it" : "each"} made money in past testing. Open one to see the full plan before you decide.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {ready.slice(0, 6).map((p) => (
                    <button
                      key={p.predictionId}
                      type="button"
                      onClick={() => onOpen(p)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-0 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition hover:brightness-110 ${
                        p.signal === "SELL" ? "bg-rose-600" : "bg-emerald-600"
                      }`}
                    >
                      {p.signal} {p.instrument} <ArrowRight size={13} aria-hidden />
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <h2 className="m-0 mt-0.5 text-lg font-extrabold tracking-tight text-slate-950 dark:text-white">
                  No trade right now
                </h2>
                <p className="m-0 mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  We checked {checked ? `all ${checked} contracts` : "every contract"} and none passed all the rules
                  {gateOn ? " with a strategy that made money in past testing" : ""} - NO TRADE is the call for now. Waiting is a valid choice; a suggestion appears here the moment one qualifies.
                </p>
                {why.length > 0 && (
                  <ul
                    aria-label="Why no trade"
                    className="m-0 mt-3 grid list-none grid-cols-1 gap-1.5 p-0 sm:grid-cols-2"
                  >
                    {why.slice(0, 4).map((w) => (
                      <li
                        key={w.reason}
                        className="flex items-center gap-2 rounded-xl border border-slate-200 bg-[#f4f7fc] px-3 py-1.5 text-xs text-slate-700 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-300"
                      >
                        <b className="inline-flex min-w-[24px] justify-center rounded-md bg-white px-1.5 py-0.5 text-[11px] font-extrabold text-slate-950 shadow-sm dark:bg-[#171b24] dark:text-white">
                          {w.count}
                        </b>
                        <span className="truncate">{w.reason.charAt(0).toLowerCase() + w.reason.slice(1)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {!loading && (
        <div className="mt-4 flex flex-wrap gap-2 border-0 border-t border-solid border-slate-200 pt-3.5 dark:border-[#272c38]">
          {chip(counts.RESEARCH, "ready but unproven (paper only)", "border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-500/40 dark:bg-violet-500/15 dark:text-violet-300")}
          {chip(counts.WATCH, "almost ready", "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300")}
          {chip(counts.EMERGING, "showing early signs", "border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-300")}
          {chip(counts.AVOID, "to avoid", "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300")}
          {chip(counts.NEUTRAL, "with no clear direction", "border-slate-300 bg-slate-100 text-slate-700 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-300")}
          {chip((counts.NO_TRADE ?? 0) + (counts.DATA_UNAVAILABLE ?? 0), "with nothing to do", "border-slate-300 bg-slate-100 text-slate-700 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-300")}
        </div>
      )}
    </section>
  );
}

function whyCounts(items: FuturesPredictionDto[]): Array<{ reason: string; count: number }> {
  const counts = new Map<string, number>();
  for (const p of items) {
    if (p.classification?.status === "READY") continue;
    const r = plainReason(p) ?? "No clear direction";
    counts.set(r, (counts.get(r) ?? 0) + 1);
  }
  return [...counts].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count);
}

function missingOf(p: FuturesPredictionDto): string {
  if (uiStatus(p) === "RESEARCH") return "Proof in past testing (paper trade it meanwhile)";
  const step = p.readiness?.nextStep?.replace(/^Waiting for: /, "").replace(/ \(.*$/, "");
  return step || plainReason(p) || "—";
}

const LIVE_ORDER: UiStatus[] = ["READY", "RESEARCH", "WATCH", "EMERGING"];
function bestOf(items: FuturesPredictionDto[], keep: (p: FuturesPredictionDto) => boolean): FuturesPredictionDto | null {
  const pool = items.filter((p) => LIVE_ORDER.includes(uiStatus(p)) && keep(p));
  pool.sort((a, b) => LIVE_ORDER.indexOf(uiStatus(a)) - LIVE_ORDER.indexOf(uiStatus(b)) || (b.classification?.setupScore ?? 0) - (a.classification?.setupScore ?? 0));
  return pool[0] ?? null;
}

/**
 * "Best of" across every style: best validated opportunity + strongest bullish, bearish, Swing & Positional candidates.
 */
export function BestPicks({ items, onOpen }: { items: FuturesPredictionDto[]; onOpen: (p: FuturesPredictionDto) => void }) {
  const lean = (p: FuturesPredictionDto) => p.classification?.direction ?? "NEUTRAL";
  const validated = bestOf(items, (p) => uiStatus(p) === "READY");
  const cells: Array<[string, FuturesPredictionDto | null]> = [
    ["Best bullish", bestOf(items, (p) => lean(p) === "BUY")],
    ["Best bearish", bestOf(items, (p) => lean(p) === "SELL")],
    ["Best Swing", bestOf(items, (p) => p.profile === "SWING")],
    ["Best Positional", bestOf(items, (p) => p.profile === "POSITIONAL")],
  ];
  if (!items.length) return null;

  return (
    <section
      aria-label="Best candidates"
      className="flex flex-col gap-3 rounded-[20px] border border-slate-300/85 bg-white p-4 shadow-sm dark:border-[#272c38] dark:bg-[#171b24] sm:p-5"
    >
      <div
        className={`rounded-2xl border border-l-[4px] px-4 py-3 ${
          validated
            ? "border-emerald-300 border-l-emerald-500 bg-emerald-50/70 dark:border-emerald-500/40 dark:border-l-emerald-500 dark:bg-emerald-500/10"
            : "border-slate-200 border-l-slate-400 bg-[#f4f7fc] dark:border-[#272c38] dark:border-l-slate-500 dark:bg-[#12151c]"
        }`}
      >
        <small className="block text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
          Best validated opportunity
        </small>
        {validated ? (
          <button
            type="button"
            onClick={() => onOpen(validated)}
            className="mt-1 inline-flex cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-sm font-extrabold text-slate-950 hover:text-[#2962ff] dark:text-white dark:hover:text-blue-400"
          >
            <strong>{validated.instrument}</strong>
            <span>
              {validated.classification?.direction} · {label(validated.profile)}
            </span>
            <ArrowRight size={14} aria-hidden />
          </button>
        ) : (
          <p className="m-0 mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            None right now - no strategy has passed testing yet. Everything below is research or monitoring only, not a recommendation.
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cells.map(([title, p]) => {
          const st = p ? uiStatus(p) : null;
          return (
            <div
              key={title}
              className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200 bg-[#f4f7fc] p-3.5 transition-colors hover:border-blue-300 dark:border-[#272c38] dark:bg-[#12151c] dark:hover:border-[#363d4d]"
            >
              <small className="mb-1.5 block text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                {title}
              </small>
              {p && st ? (
                <button
                  type="button"
                  onClick={() => onOpen(p)}
                  aria-label={`${title}: ${p.instrument}`}
                  className="flex w-full cursor-pointer flex-col items-start gap-1.5 border-0 bg-transparent p-0 text-left focus-visible:outline-2 focus-visible:outline-blue-500"
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <strong className="truncate text-sm font-extrabold text-slate-950 dark:text-white">{p.instrument}</strong>
                    <span
                      className={`shrink-0 text-xs font-extrabold ${
                        lean(p) === "BUY"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : lean(p) === "SELL"
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-slate-500"
                      }`}
                    >
                      {lean(p) === "BUY" ? "▲ BUY" : lean(p) === "SELL" ? "▼ SELL" : "Neutral"}
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    {label(p.profile)} · {p.classification?.candidateStrategyId ?? "—"} · {Math.round(p.classification?.setupScore ?? 0)}/100
                  </span>
                  <UiStatusPill status={st} labelText={UI_TEXT[st]} />
                </button>
              ) : (
                <p className="m-0 py-1 text-xs font-medium text-slate-500 dark:text-slate-400">Nothing forming</p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function TopToMonitor({ items, onOpen }: { items: FuturesPredictionDto[]; onOpen: (p: FuturesPredictionDto) => void }) {
  const watch = items.filter((p) => ["READY", "RESEARCH", "WATCH", "EMERGING"].includes(uiStatus(p))).slice(0, 5);
  if (!watch.length) return null;

  return (
    <section
      aria-label="Top opportunities to monitor today"
      className="overflow-hidden rounded-[20px] border border-slate-300/85 bg-white shadow-sm dark:border-[#272c38] dark:bg-[#171b24]"
    >
      <div className="border-0 border-b border-solid border-slate-200 bg-[#f4f7fc] px-5 py-3.5 dark:border-[#272c38] dark:bg-[#141820]">
        <strong className="block text-sm font-extrabold text-slate-950 dark:text-white">
          Top opportunities to monitor today
        </strong>
        <span className="mt-0.5 block text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          The strongest contracts right now and what each still needs. Not trades — a short list worth watching. Tap <b className="text-slate-900 dark:text-white">Alert me</b> to be told when one moves up, instead of checking back.
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-left text-xs tabular-nums" aria-label="Top opportunities">
          <thead>
            <tr className="border-0 border-b border-solid border-slate-200 bg-slate-50/70 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:border-[#272c38] dark:bg-[#141820]/70 dark:text-slate-400">
              <th className="w-10 px-4 py-2.5 text-center">#</th>
              <th className="px-3 py-2.5">Contract</th>
              <th className="px-3 py-2.5">Leaning</th>
              <th className="px-3 py-2.5 text-right">Evidence</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5">Still needs</th>
              <th className="px-4 py-2.5 text-right">
                <span className="sr-only">Alert</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {watch.map((p, i) => {
              const dir = p.classification?.direction ?? "NEUTRAL";
              const st = uiStatus(p);
              return (
                <tr
                  key={p.predictionId}
                  onClick={() => onOpen(p)}
                  tabIndex={0}
                  onKeyDown={(e) => e.key === "Enter" && onOpen(p)}
                  className="cursor-pointer border-0 border-b border-solid border-slate-100 transition-colors last:border-b-0 hover:bg-slate-50 dark:border-[#272c38]/70 dark:hover:bg-[#1d222e]"
                >
                  <td className="px-4 py-3 text-center font-extrabold text-slate-400">{i + 1}</td>
                  <td className="px-3 py-3">
                    <div className="flex items-baseline gap-2">
                      <strong className="text-xs font-extrabold text-slate-950 dark:text-white">{p.instrument}</strong>
                      <small className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{inr(p.referencePrice)}</small>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={`font-extrabold ${
                        dir === "BUY"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : dir === "SELL"
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {dir === "BUY" ? "▲ Bullish" : dir === "SELL" ? "▼ Bearish" : "Neutral"}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-right font-bold text-slate-900 dark:text-slate-100">
                    <b>{Math.round(p.classification?.setupScore ?? scoreOf(p))}</b>
                    <small className="ml-0.5 text-[11px] font-normal text-slate-500 dark:text-slate-400">/100</small>
                  </td>
                  <td className="px-3 py-3">
                    <UiStatusPill status={st} labelText={UI_TEXT[st]} title={UI_HELP[st]} />
                  </td>
                  <td className="px-3 py-3 text-slate-600 dark:text-slate-300">{missingOf(p)}</td>
                  <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                    <AlertBell instrument={p.instrument} profile={p.profile} />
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

function GuideItem({ term, children, status }: { term: string; children: ReactNode; status?: UiStatus | FuturesPredictionDto["status"] }) {
  return (
    <div className="grid grid-cols-1 gap-1.5 rounded-xl border border-slate-200 bg-[#f4f7fc] px-3.5 py-2.5 dark:border-[#272c38] dark:bg-[#12151c] sm:grid-cols-[155px_minmax(0,1fr)] sm:items-center sm:gap-3">
      <dt className="font-extrabold text-slate-950 dark:text-white">
        {status ? <UiStatusPill status={status} labelText={term} /> : <span className="text-xs font-extrabold">{term}</span>}
      </dt>
      <dd className="m-0 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{children}</dd>
    </div>
  );
}

/** One-line meanings of every status and column, open on the first visit; the choice is remembered. */
function HowToRead() {
  const [open, setOpen] = useState(readGuideOpen);
  return (
    <details
      open={open}
      onToggle={(e) => {
        const next = (e.currentTarget as HTMLDetailsElement).open;
        setOpen(next);
        try {
          localStorage.setItem(GUIDE_KEY, String(next));
        } catch {
          /* remembered for this visit only */
        }
      }}
      className="group overflow-hidden rounded-[20px] border border-slate-300/85 bg-white shadow-sm dark:border-[#272c38] dark:bg-[#171b24]"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 bg-[#f4f7fc] px-5 py-3.5 text-sm font-extrabold text-[#2962ff] transition-colors hover:bg-blue-50/50 dark:bg-[#141820] dark:text-blue-400 dark:hover:bg-[#181d27] [&::-webkit-details-marker]:hidden">
        <span className="inline-flex items-center gap-2">
          <CircleHelp size={16} aria-hidden />
          How to read this page
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-600 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-300">
          {open ? "Hide" : "Show"}
          <ChevronDown size={13} className={`transition-transform duration-150 ${open ? "rotate-180" : ""}`} aria-hidden />
        </span>
      </summary>

      <div className="grid grid-cols-1 gap-5 p-4 sm:p-5 lg:grid-cols-2">
        <dl className="m-0 flex flex-col gap-2">
          <span className="mb-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
            What each status means
          </span>
          <GuideItem term={CLASS_TEXT.READY} status="READY">{CLASS_HELP.READY}</GuideItem>
          <GuideItem term={UI_TEXT.RESEARCH} status="RESEARCH">{UI_HELP.RESEARCH}</GuideItem>
          <GuideItem term={CLASS_TEXT.WATCH} status="WATCH">{CLASS_HELP.WATCH}</GuideItem>
          <GuideItem term={CLASS_TEXT.EMERGING} status="EMERGING">{CLASS_HELP.EMERGING}</GuideItem>
          <GuideItem term={CLASS_TEXT.AVOID} status="AVOID">{CLASS_HELP.AVOID}</GuideItem>
          <GuideItem term={UI_TEXT.NEUTRAL} status="NEUTRAL">{UI_HELP.NEUTRAL}</GuideItem>
          <GuideItem term={UI_TEXT.PAUSED} status="PAUSED">{UI_HELP.PAUSED}</GuideItem>
          <GuideItem term={CLASS_TEXT.NO_TRADE} status="NO_TRADE">{CLASS_HELP.NO_TRADE}</GuideItem>
        </dl>

        <dl className="m-0 flex flex-col gap-2">
          <span className="mb-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
            What the numbers mean
          </span>
          <GuideItem term="BUY / SELL">
            BUY = profit if the price rises. SELL = profit if it falls (you sell first, buy back later).
          </GuideItem>
          <GuideItem term="Entry · Stop · T1 T2 T3">
            Enter inside the entry range. Exit at the stop if it goes wrong - that caps the loss. T1, T2 and T3 are profit targets.
          </GuideItem>
          <GuideItem term="Profit / loss per lot">
            What one lot makes at each target, or loses at the stop, after brokerage and taxes.
          </GuideItem>
          <GuideItem term="Evidence">
            How strongly the charts point to buy vs sell, out of 100. It ranks the evidence - it is not the chance of winning.
          </GuideItem>
          <GuideItem term="Swing / Positional / Intraday">
            Swing trades are held for a few days, Positional for a few weeks. Intraday trades are opened and closed the same day.
          </GuideItem>
        </dl>
      </div>

      <p className="m-0 border-0 border-t border-solid border-slate-200 bg-[#f4f7fc] px-5 py-2.5 text-xs text-slate-600 dark:border-[#272c38] dark:bg-[#141820] dark:text-slate-400">
        Futures use borrowed money (margin): a price gap can lose more than the stop. Try ideas with paper trading first - it uses virtual money.
      </p>
    </details>
  );
}

/** The Futures side of the switch while the Futures Radar isn't running - said plainly, with the way back. */
function FuturesRadarOff({ moduleOn, dark }: { moduleOn: boolean; dark: boolean }) {
  return (
    <div className={`min-h-full p-6 ${dark ? "bg-[#0f1115] text-slate-100" : "bg-[#eaeff7] text-slate-900"}`}>
      <section
        className={`mx-auto flex max-w-xl flex-col items-center gap-3 rounded-[22px] border p-8 text-center ${
          dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-300/90 bg-white shadow-sm"
        }`}
      >
        <span
          className={`flex h-12 w-12 items-center justify-center rounded-2xl border ${
            dark ? "border-blue-500/35 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-600"
          }`}
        >
          <TrendingUp size={22} aria-hidden />
        </span>
        <h1 className="m-0 text-xl font-extrabold">Futures Radar is coming soon</h1>
        <p className={`m-0 text-xs leading-relaxed ${dark ? "text-slate-400" : "text-slate-600"}`}>
          {moduleOn
            ? "Futures is set up, but its Radar isn't switched on yet. Once enabled, BUY/SELL index and stock futures plans appear here."
            : "Futures signals aren't switched on yet. Once enabled, BUY/SELL index and stock futures plans appear here."}
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Link
            to="/radar"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2962ff] px-4 py-2 text-xs font-extrabold text-white no-underline hover:bg-blue-700"
          >
            Back to Options Radar
          </Link>
          {moduleOn && (
            <Link
              to="/futures"
              className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold no-underline ${
                dark ? "border-[#363d4d] bg-[#12151c] text-slate-200" : "border-slate-300 bg-slate-50 text-slate-700"
              }`}
            >
              Futures overview
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}

/* ---------- Main Page Component ---------- */

export function FuturesRadarPage() {
  const navigate = useNavigate();
  const { dark } = useAppTheme();
  const { data: status, isLoading: statusLoading } = useGetFuturesStatusQuery();
  const [args, setArgs] = useState<FuturesRadarArgs>({ profile: "SWING" });
  const [showNoTrade, setShowNoTrade] = useState(readShowNoTrade);
  const [affordableOnly, setAffordableOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [displayMode, setDisplayMode] = useState<"table" | "cards">(() => {
    try {
      return localStorage.getItem(DISPLAY_MODE_KEY) === "cards" ? "cards" : "table";
    } catch {
      return "table";
    }
  });
  const toggleDisplayMode = (mode: "table" | "cards") => {
    setDisplayMode(mode);
    remember(DISPLAY_MODE_KEY, mode);
  };

  const radarOn = !!status?.features.FUTURES_RADAR_ENABLED;
  const { data, error, isLoading } = useGetFuturesRadarQuery(args, {
    skip: !radarOn,
    pollingInterval: 30_000,
    skipPollingIfUnfocused: true,
  });
  const { data: allStyles } = useGetFuturesRadarQuery({}, { skip: !radarOn, pollingInterval: 60_000, skipPollingIfUnfocused: true });
  const gateOn = !!data?.status.evidenceGate?.enabled;
  const signalsOn = !!status?.features.FUTURES_PREDICTION_ENABLED;
  const { data: activeData } = useGetFuturesSignalsQuery(
    { lifecycle: "ACTIVE", pageSize: 50 },
    { skip: !radarOn || !signalsOn, pollingInterval: 60_000, skipPollingIfUnfocused: true },
  );
  const { data: pendingData } = useGetFuturesSignalsQuery(
    { lifecycle: "PENDING_ENTRY", pageSize: 50 },
    { skip: !radarOn || !signalsOn, pollingInterval: 60_000, skipPollingIfUnfocused: true },
  );
  const activeRows = useMemo(
    () =>
      [...(activeData?.items ?? []), ...(pendingData?.items ?? [])].filter(
        (r) => !args.profile || r.profile === args.profile,
      ),
    [activeData, pendingData, args.profile],
  );
  const [ticket, setTicket] = useState<TradeTicketInput | null>(null);
  const [moreFilters, setMoreFilters] = useState(false);

  const items = useMemo(() => [...(data?.items ?? [])].sort(byBest), [data]);

  if (statusLoading) {
    return (
      <div className={`min-h-full p-6 ${dark ? "bg-[#0f1115]" : "bg-[#eaeff7]"}`}>
        <p className={`text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}>Loading Futures Radar…</p>
      </div>
    );
  }
  if (!status?.enabled || !radarOn) return <FuturesRadarOff moduleOn={!!status?.enabled} dark={dark} />;

  const code = (error as { code?: string } | undefined)?.code;
  const paperOn = !!status.features.FUTURES_PAPER_TRADING_ENABLED;

  const signals = items.filter((p) => p.signal !== "NO_TRADE");
  const buys = signals.filter((p) => p.signal === "BUY").length;
  const ready = signals.filter((p) => p.status === "READY").length;
  const noTrade = items.filter(isQuiet).length;
  const top = signals[0];
  const shown = showNoTrade ? items : items.filter((p) => !isQuiet(p));
  const rows = affordableOnly ? shown.filter(affordable) : shown;
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const sum = data?.status;
  const market = sum?.market;
  const overview = sum?.overview;

  const setFilter = (next: FuturesRadarArgs) => {
    setArgs(next);
    setPage(1);
  };
  const toggleNoTrade = (next: boolean) => {
    setShowNoTrade(next);
    setPage(1);
    remember(SHOW_NO_TRADE_KEY, String(next));
  };
  const open = (p: FuturesPredictionDto) => navigate(detailPath(p), { state: { prediction: p } });
  const topSide = top?.signal === "SELL" ? "sell" : "buy";

  const selectCls = `h-8 cursor-pointer rounded-lg border !py-0 !px-2.5 text-xs font-bold leading-normal outline-none transition-colors ${
    dark
      ? "border-[#272c38] bg-[#12151c] text-slate-200 hover:border-[#363d4d] focus:border-blue-500/60 [color-scheme:dark]"
      : "border-slate-300 bg-white text-slate-700 hover:border-slate-400 focus:border-blue-500 [color-scheme:light]"
  }`;

  const cardSurface = dark
    ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_14px_34px_-16px_rgba(0,0,0,0.85)]"
    : "border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)]";

  const statusCounts = items.reduce<Partial<Record<UiStatus, number>>>((acc, p) => {
    const k = uiStatus(p);
    acc[k] = (acc[k] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div
      data-dashboard-themed="true"
      className={`min-h-full pb-10 transition-colors ${dark ? "bg-[#0f1115] text-slate-100" : "bg-[#eaeff7] text-slate-900"}`}
    >
      {/* ── TOP STATUS RIBBON ──────────────────────────────────────────────── */}
      <div
        className={`border-0 border-b border-solid px-4 py-2 text-[11px] sm:px-6 ${
          dark ? "border-[#272c38]/90 bg-[#12151c] text-slate-400" : "border-slate-300/90 bg-white text-slate-700 shadow-[0_1px_4px_rgba(15,23,42,0.04)]"
        }`}
      >
        <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 font-extrabold uppercase tracking-[0.12em]">
              <span className={`h-1.5 w-1.5 rounded-full ${market?.open ? "bg-emerald-500 animate-pulse" : dark ? "bg-blue-400" : "bg-blue-600"}`} />
              FUTURES INTELLIGENCE · {market?.open ? "MARKET OPEN" : "MARKET CLOSED"}
            </span>
            {overview && (
              <>
                <span className="opacity-35">|</span>
                <span className="font-semibold tabular-nums">
                  {overview.contractsScanned ?? 0} of {overview.contractsAvailable ?? 0} Contracts Scanned
                </span>
                <span className="hidden opacity-35 sm:inline">|</span>
                <span className="hidden font-semibold sm:inline">
                  Breadth: <strong className={dark ? "text-emerald-400" : "text-emerald-700"}>{overview.breadth.bullish}↑</strong>{" "}
                  <strong className={dark ? "text-rose-400" : "text-rose-700"}>{overview.breadth.bearish}↓</strong>{" "}
                  <span>{overview.breadth.neutral}→</span>
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {data?.status.lastRunAt ? (
              <span
                title={`${data.status.evaluated} checks in the last run`}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${
                  dark ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300" : "border-emerald-300 bg-emerald-50 text-emerald-800"
                }`}
              >
                <Activity size={11} />
                Evaluated {ago(data.status.lastRunAt)} · every {data.status.evaluationSeconds}s
              </span>
            ) : (
              <span className={`inline-flex items-center gap-1 text-[11px] font-bold ${dark ? "text-blue-400" : "text-blue-700"}`}>
                <RefreshCw size={11} className="animate-spin" /> Scanning…
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="page relative flex flex-col gap-4 pt-4">
        {/* ── COMMAND HEADER + SECTOR SNAPSHOT ───────────────────────────── */}
        <header className="relative z-10 flex flex-col gap-3.5">
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-end">
            <div>
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider ${
                    dark ? "border-blue-500/35 bg-blue-500/10 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-700"
                  }`}
                >
                  <TrendingUp size={11} /> Live Futures Scan
                </span>
                {overview?.marketRegime && (
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                      dark ? "border-[#272c38] bg-[#171b24] text-slate-300" : "border-slate-300 bg-white text-slate-700"
                    }`}
                  >
                    {overview.marketRegime.basis}: {label(overview.marketRegime.directional)} · {label(overview.marketRegime.volatility)}
                  </span>
                )}
              </div>
              <h1 className={`m-0 text-xl font-extrabold tracking-tight sm:text-[1.6rem] ${dark ? "text-white" : "text-slate-950"}`}>
                Futures Radar
              </h1>
              <p className={`m-0 mt-0.5 max-w-3xl text-xs sm:text-[0.82rem] ${dark ? "text-slate-400" : "text-slate-600"}`}>
                Tells you when to buy or sell index and stock futures — entry zone, stop-loss, targets, and per-lot net P&amp;L. Strongest setups first.
              </p>
            </div>

            {overview && (overview.strongestSectors.length > 0 || overview.weakestSectors.length > 0) && (
              <div className={`flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-2.5 text-xs ${cardSurface}`}>
                {overview.strongestSectors.length > 0 && (
                  <div className="min-w-0">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Strongest Sectors</div>
                    <div className="font-bold text-emerald-600 dark:text-emerald-400">
                      {overview.strongestSectors.map((x) => `${x.sector} ${x.medianChangePercent >= 0 ? "+" : ""}${x.medianChangePercent}%`).join(" · ")}
                    </div>
                  </div>
                )}
                {overview.weakestSectors.length > 0 && (
                  <div className={`border-0 border-l border-solid pl-3 ${dark ? "border-[#272c38]" : "border-slate-200"}`}>
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Weakest Sectors</div>
                    <div className="font-bold text-rose-600 dark:text-rose-400">
                      {overview.weakestSectors.map((x) => `${x.sector} ${x.medianChangePercent >= 0 ? "+" : ""}${x.medianChangePercent}%`).join(" · ")}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ── KPI STRIP ── */}
          {!error && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard
                title="Signals Now"
                value={signals.length}
                sub={`${buys} buy · ${signals.length - buys} sell`}
                badge={label(args.profile ?? "SWING")}
                icon={TrendingUp}
                tone="primary"
                dark={dark}
              />
              <KpiCard
                title="Ready Calls"
                value={ready}
                sub={
                  sum?.validatedStrategies !== undefined
                    ? `${sum.validatedStrategies} validated strateg${sum.validatedStrategies === 1 ? "y" : "ies"}`
                    : "passed every entry check"
                }
                badge="Actionable"
                icon={ShieldCheck}
                tone="profit"
                dark={dark}
              />
              <KpiCard
                title="No Trade / Quiet"
                value={noTrade}
                sub="rules didn't pass — staying out"
                badge="Filtered"
                icon={Hourglass}
                tone="indigo"
                dark={dark}
                action={
                  status.features.FUTURES_PREDICTION_ENABLED && (
                    <Link to="/futures/signals" className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2962ff] no-underline hover:underline dark:text-blue-400">
                      Signal history <ArrowRight size={11} />
                    </Link>
                  )
                }
              />
              <KpiCard
                title="Contracts Evaluated"
                value={items.length}
                sub={`Watch ${sum?.counts?.WATCH ?? 0} · Emerging ${sum?.counts?.EMERGING ?? 0}`}
                badge="NSE F&O"
                icon={Gauge}
                tone="warn"
                dark={dark}
              />
            </div>
          )}
        </header>

        <section aria-label="Why you mostly see NO TRADE" className={`relative z-10 rounded-2xl border px-4 py-3 text-xs ${dark ? "border-[#272c38] bg-[#12151d] text-slate-300" : "border-slate-200 bg-white text-slate-700"}`}>
          <p className="m-0 font-bold">Why you mostly see NO TRADE</p>
          <p className="m-0 mt-1">
            Futures signals are still being tested, so most of the day you will see <b>NO TRADE</b> or <b>ALMOST READY</b> - that is normal, not a fault.
            NO TRADE = no setup passed all the checks. ALMOST READY = a setup is forming but not confirmed yet.
            Futures buy / sell recommendations stay switched off until testing proves they make money. For a trade today, use the Options Radar's "What to buy now".
          </p>
        </section>

        {/* Active Signals Tracker & Connection Errors */}
        {activeRows.length > 0 && (
          <ActiveSignals rows={activeRows} priceOf={(sym) => items.find((x) => x.instrument === sym)?.referencePrice ?? null} />
        )}
        {code === "BROKER_NOT_CONNECTED" && (
          <section className={`rounded-2xl border p-4 text-xs ${dark ? "border-amber-500/35 bg-amber-500/10 text-amber-200" : "border-amber-300 bg-amber-50 text-amber-900"}`}>
            Connect your Upstox account to stream live Futures Radar scans.{" "}
            <Link to="/connection" className="font-extrabold underline">
              Go to Connection →
            </Link>
          </section>
        )}
        {error && code !== "BROKER_NOT_CONNECTED" && (
          <section className={`rounded-2xl border p-4 text-xs ${dark ? "border-rose-500/35 bg-rose-500/10 text-rose-300" : "border-rose-300 bg-rose-50 text-rose-800"}`}>
            Couldn&apos;t load the Futures Radar. {(error as { message?: string }).message ?? ""}
          </section>
        )}

        {!error && (
          <>
            {/* ── PLAIN-LANGUAGE VERDICT + HONEST EXPECTANCY ── */}
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <TodayAnswer
                ready={items.filter((p) => (p.classification ? p.classification.status === "READY" : p.signal !== "NO_TRADE" && p.status === "READY"))}
                counts={statusCounts}
                checked={data?.status.overview?.analysed ?? items.length}
                gateOn={gateOn}
                loading={isLoading || !data?.status.lastRunAt}
                onOpen={open}
                why={whyCounts(items)}
              />

              {!isLoading && data?.status.lastRunAt ? (
                <ProfitHonesty
                  items={allStyles?.items ?? items}
                  capitalSet={!!data.status.capitalSet}
                  riskPct={data.status.riskPerTradePct ?? null}
                />
              ) : (
                <section
                  aria-label="Will following this make money?"
                  className={`flex items-center justify-center rounded-[20px] border p-6 text-xs ${cardSurface} ${dark ? "text-slate-400" : "text-slate-500"}`}
                >
                  Evaluating historical validation and forward paper proof…
                </section>
              )}
            </div>

            {/* ── EXPECTED RETURN / BEST OF CANDIDATES ── */}
            {!isLoading && (allStyles?.ranking ?? data?.ranking) ? (
              <ExpectedReturnPanel ranking={(allStyles?.ranking ?? data?.ranking)!} />
            ) : (
              !isLoading && allStyles && <BestPicks items={allStyles.items} onOpen={open} />
            )}

            {/* ── TOP TO MONITOR + YOUR ALERTS + RESEARCH TRACK ── */}
            {!isLoading && <TopToMonitor items={items} onOpen={open} />}
            <YourAlertsPanel />
            <ResearchTrackPanel />
            <HowToRead />

            {/* ── TOP FUTURES SIGNAL SPOTLIGHT (WHEN LIVE SIGNAL ACTIVE) ── */}
            {top && (
              <article
                className={`relative overflow-hidden rounded-[20px] border p-5 ${cardSurface} ${
                  topSide === "buy" ? "border-l-[4px] border-l-emerald-500" : "border-l-[4px] border-l-rose-500"
                }`}
              >
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_auto]">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`inline-flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-[0.14em] ${dark ? "text-blue-400" : "text-blue-700"}`}>
                        <Sparkles size={12} /> Top Futures Signal Right Now
                      </span>
                      <SignalPill p={top} />
                      <UiStatusPill status={uiStatus(top)} labelText={STATUS_LABEL[top.status] ?? label(top.status)} />
                    </div>

                    <h2 className={`m-0 mt-1.5 flex items-center gap-2 text-2xl font-extrabold tracking-tight ${dark ? "text-white" : "text-slate-950"}`}>
                      {top.signal === "SELL" ? (
                        <ArrowDownRight size={24} className={dark ? "text-rose-400" : "text-rose-600"} />
                      ) : (
                        <ArrowUpRight size={24} className={dark ? "text-emerald-400" : "text-emerald-600"} />
                      )}
                      {top.instrument}
                      <span className={`text-sm font-bold tabular-nums ${dark ? "text-slate-400" : "text-slate-600"}`}>
                        {inr(top.referencePrice)}
                      </span>
                    </h2>

                    <p className={`m-0 mt-1 text-xs ${dark ? "text-slate-300" : "text-slate-600"}`}>
                      {top.strategyName ?? "—"} · {top.contract} · {label(top.profile)} · {top.expectedHoldingDuration}
                    </p>
                    {top.backtest?.passed && (
                      <p className={`m-0 mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold ${dark ? "text-emerald-400" : "text-emerald-700"}`}>
                        <ShieldCheck size={13} /> {top.backtest.detail}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2">
                    <div className={`rounded-xl border p-2.5 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-300/85 bg-[#f4f7fc]"}`}>
                      <span className={`text-[10px] font-bold uppercase ${dark ? "text-slate-400" : "text-slate-600"}`}>Entry Zone</span>
                      <strong className={`mt-0.5 block text-xs font-extrabold tabular-nums ${dark ? "text-blue-400" : "text-blue-700"}`}>
                        {top.entryRange.minimum === null ? "—" : `${inr(top.entryRange.minimum)}–${inr(top.entryRange.maximum)}`}
                      </strong>
                    </div>
                    <div className={`rounded-xl border p-2.5 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-300/85 bg-[#f4f7fc]"}`}>
                      <span className={`text-[10px] font-bold uppercase ${dark ? "text-slate-400" : "text-slate-600"}`}>Stop Loss</span>
                      <strong className={`mt-0.5 block text-xs font-extrabold tabular-nums ${dark ? "text-rose-400" : "text-rose-700"}`}>
                        {inr(top.stopLoss)}
                      </strong>
                    </div>
                    <div className={`rounded-xl border p-2.5 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-300/85 bg-[#f4f7fc]"}`}>
                      <span className={`text-[10px] font-bold uppercase ${dark ? "text-slate-400" : "text-slate-600"}`}>Profit at T1</span>
                      <strong className={`mt-0.5 block text-xs font-extrabold tabular-nums ${dark ? "text-emerald-400" : "text-emerald-700"}`}>
                        {top.scenarioPerLot ? `+${rupees(top.scenarioPerLot.netProfitAtTarget1)}` : "—"}
                      </strong>
                    </div>
                    <div className={`rounded-xl border p-2.5 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-300/85 bg-[#f4f7fc]"}`}>
                      <span className={`text-[10px] font-bold uppercase ${dark ? "text-slate-400" : "text-slate-600"}`}>Reward : Risk</span>
                      <strong className={`mt-0.5 block text-xs font-extrabold tabular-nums ${dark ? "text-white" : "text-slate-900"}`}>
                        {top.netRewardRisk !== null ? `1 : ${top.netRewardRisk.toFixed(2)}` : "—"}
                      </strong>
                    </div>
                  </div>

                  <div className="flex flex-col items-end justify-between gap-2">
                    <div className={`rounded-xl border px-3 py-1.5 text-right ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-300/85 bg-[#f4f7fc]"}`}>
                      <strong className={`text-xl font-extrabold tabular-nums ${dark ? "text-white" : "text-slate-950"}`}>
                        {scoreOf(top).toFixed(0)}
                      </strong>
                      <span className={`text-xs font-bold ${dark ? "text-blue-400" : "text-blue-700"}`}>/100</span>
                      <div className={`text-[10px] font-bold uppercase ${dark ? "text-slate-400" : "text-slate-600"}`}>{top.signal} score</div>
                    </div>
                    <div className="flex items-center gap-2">
                      {paperOn && ticketFromPrediction(top) && (
                        <button
                          type="button"
                          onClick={() => setTicket(ticketFromPrediction(top))}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition-colors ${
                            dark
                              ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                              : "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                          }`}
                        >
                          <ShoppingCart size={13} /> Trade
                        </button>
                      )}
                      <Link
                        to={detailPath(top)}
                        state={{ prediction: top }}
                        className="inline-flex items-center gap-1.5 rounded-xl border-0 bg-[#2962ff] px-4 py-2 text-xs font-extrabold text-white no-underline shadow-sm transition-colors hover:bg-blue-700"
                      >
                        Review setup <ArrowRight size={13} />
                      </Link>
                    </div>
                  </div>
                </div>
              </article>
            )}

            <MarketTrendNote items={items} profile={args.profile} dark={dark} />

            {data && !data.status.capitalSet && (
              <div
                role="status"
                className={`rounded-xl border px-4 py-2.5 text-xs ${
                  dark ? "border-amber-500/35 bg-amber-500/10 text-amber-200" : "border-amber-300 bg-amber-50 text-amber-900"
                }`}
              >
                Set your trading capital in{" "}
                <Link to="/preferences" className="font-extrabold text-[#2962ff] underline dark:text-blue-400">
                  Preferences
                </Link>{" "}
                so each signal shows how many lots fit your risk budget ({data.status.riskPerTradePct}% of capital per trade).
              </div>
            )}
            {data?.status.lastError && (
              <p
                role="alert"
                className={`m-0 rounded-xl border px-4 py-2.5 text-xs font-semibold ${
                  dark ? "border-rose-500/35 bg-rose-500/10 text-rose-300" : "border-rose-300 bg-rose-50 text-rose-800"
                }`}
              >
                Radar issue: {data.status.lastError}
              </p>
            )}

            {/* ── ALL CONTRACTS EXPLORER CARD (TABLE | CARDS + FILTERS) ── */}
            <section className={`overflow-hidden rounded-[20px] border ${cardSurface}`}>
              <div
                className={`flex flex-wrap items-center justify-between gap-3 border-0 border-b border-solid px-4 py-3.5 ${
                  dark ? "border-[#272c38] bg-[#141820]" : "border-slate-200 bg-[#f4f7fc]"
                }`}
              >
                <div className="flex flex-wrap items-center gap-3">
                  {/* Profile Tabs (Swing | Positional | Intraday) */}
                  <div
                    role="group"
                    aria-label="Profile"
                    className={`inline-flex rounded-xl border p-0.5 ${
                      dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-300 bg-slate-100"
                    }`}
                  >
                    {PROFILES.map((p) => {
                      const active = args.profile === p;
                      return (
                        <button
                          key={p}
                          type="button"
                          aria-pressed={active}
                          title={PROFILE_HELP[p]}
                          onClick={() => setFilter({ ...args, profile: p })}
                          className={`cursor-pointer rounded-lg border-0 px-3 py-1.5 text-xs font-extrabold transition-colors ${
                            active
                              ? "bg-[#2962ff] text-white shadow-sm"
                              : dark
                                ? "bg-transparent text-slate-400 hover:text-slate-200"
                                : "bg-transparent text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          {label(p)}
                        </button>
                      );
                    })}
                  </div>

                  <div className="min-w-0">
                    <strong className={`block text-sm font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
                      All contracts, best first
                    </strong>
                    <span className={`block text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>
                      One row per futures contract: what the Radar thinks and why. Only &quot;Ready to trade&quot; rows are suggestions — click any row for every check.
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Table | Cards Switcher */}
                  <div
                    role="group"
                    aria-label="Layout view"
                    className={`inline-flex items-center rounded-xl border p-0.5 ${
                      dark ? "border-[#363d4d] bg-[#12151c]" : "border-slate-300 bg-slate-100"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleDisplayMode("table")}
                      aria-pressed={displayMode === "table"}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-0 px-2.5 py-1 text-xs font-bold transition-colors ${
                        displayMode === "table"
                          ? dark
                            ? "bg-blue-500/20 text-blue-200"
                            : "bg-white text-blue-700 shadow-sm"
                          : dark
                            ? "bg-transparent text-slate-400 hover:text-slate-200"
                            : "bg-transparent text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Table2 size={13} /> Table
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleDisplayMode("cards")}
                      aria-pressed={displayMode === "cards"}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-0 px-2.5 py-1 text-xs font-bold transition-colors ${
                        displayMode === "cards"
                          ? dark
                            ? "bg-blue-500/20 text-blue-200"
                            : "bg-white text-blue-700 shadow-sm"
                          : dark
                            ? "bg-transparent text-slate-400 hover:text-slate-200"
                            : "bg-transparent text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <LayoutGrid size={13} /> Cards
                    </button>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold tabular-nums ${
                      dark ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300" : "border-emerald-300 bg-emerald-50 text-emerald-800"
                    }`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
                    {rows.length} of {items.length} shown
                  </span>
                </div>
              </div>

              {/* Filter Bar */}
              <div
                className={`flex flex-wrap items-center justify-between gap-2 border-0 border-b border-solid px-4 py-2.5 ${
                  dark ? "border-[#272c38]/80 bg-[#151922]" : "border-slate-200 bg-white"
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <select aria-label="Signal" className={selectCls} value={args.signal ?? ""} onChange={(e) => setFilter({ ...args, signal: (e.target.value || undefined) as FuturesSignal | undefined })}>
                    <option value="">All signals</option>
                    <option value="BUY">BUY</option>
                    <option value="SELL">SELL</option>
                    <option value="NO_TRADE">NO TRADE</option>
                  </select>

                  <select aria-label="Segment" className={selectCls} value={args.segment ?? ""} onChange={(e) => setFilter({ ...args, segment: (e.target.value || undefined) as FuturesRadarArgs["segment"] })}>
                    <option value="">Index + stock</option>
                    <option value="INDEX">Index</option>
                    <option value="STOCK">Stock</option>
                  </select>

                  <select aria-label="Status" className={selectCls} value={args.classStatus ?? ""} onChange={(e) => setFilter({ ...args, classStatus: (e.target.value || undefined) as ClassificationStatus | undefined })}>
                    <option value="">Any status</option>
                    {(Object.keys(CLASS_TEXT) as ClassificationStatus[]).map((k) => (
                      <option key={k} value={k}>
                        {CLASS_TEXT[k]}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    aria-expanded={moreFilters}
                    onClick={() => setMoreFilters(!moreFilters)}
                    className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition-colors ${
                      moreFilters
                        ? "border-[#2962ff] bg-[#2962ff]/10 text-[#2962ff] dark:text-blue-300"
                        : dark
                          ? "border-[#272c38] bg-[#12151c] text-slate-300 hover:border-[#363d4d]"
                          : "border-slate-300 bg-slate-50 text-slate-700 hover:border-slate-400"
                    }`}
                  >
                    <SlidersHorizontal size={13} aria-hidden />
                    {moreFilters ? "Fewer filters" : "More filters"}
                  </button>

                  {moreFilters && (
                    <>
                      <select aria-label="Direction" className={selectCls} value={args.direction ?? ""} onChange={(e) => setFilter({ ...args, direction: (e.target.value || undefined) as FuturesRadarArgs["direction"] })}>
                        <option value="">Any direction</option>
                        <option value="BUY">Leaning BUY</option>
                        <option value="SELL">Leaning SELL</option>
                      </select>
                      <select aria-label="Minimum T1 reward-to-risk" className={selectCls} value={args.minRewardRisk ?? ""} onChange={(e) => setFilter({ ...args, minRewardRisk: e.target.value ? Number(e.target.value) : undefined })}>
                        <option value="">Any T1 R:R</option>
                        <option value="1">T1 R:R 1+</option>
                        <option value="1.5">T1 R:R 1.5+</option>
                        <option value="2">T1 R:R 2+</option>
                      </select>
                      <select aria-label="Data" className={selectCls} value={args.dataStatus ?? ""} onChange={(e) => setFilter({ ...args, dataStatus: e.target.value || undefined })}>
                        <option value="">Any data</option>
                        <option value="LIVE">Live</option>
                        <option value="HISTORICAL_ONLY">Previous session</option>
                        <option value="STALE">Stale</option>
                        <option value="INSUFFICIENT_HISTORY">Insufficient history</option>
                      </select>
                      <select aria-label="Minimum score" className={selectCls} value={args.minScore ?? ""} onChange={(e) => setFilter({ ...args, minScore: e.target.value ? Number(e.target.value) : undefined })}>
                        <option value="">Any evidence</option>
                        <option value="50">Evidence 50+</option>
                        <option value="65">Evidence 65+</option>
                        <option value="80">Evidence 80+</option>
                      </select>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {noTrade > 0 && (
                    <button
                      type="button"
                      aria-pressed={!showNoTrade}
                      onClick={() => toggleNoTrade(!showNoTrade)}
                      className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition-colors ${
                        !showNoTrade
                          ? dark
                            ? "border-blue-500/45 bg-blue-500/15 text-blue-300"
                            : "border-blue-400 bg-blue-50 text-blue-700"
                          : dark
                            ? "border-[#363d4d] bg-[#12151c] text-slate-300 hover:border-blue-500/45"
                            : "border-slate-300 bg-slate-50 text-slate-700 hover:border-blue-300"
                      }`}
                    >
                      {showNoTrade ? <EyeOff size={13} /> : <Eye size={13} />}
                      {showNoTrade ? "Hide NO TRADE rows" : `Show NO TRADE rows (${noTrade})`}
                    </button>
                  )}

                  {data?.status.capitalSet && (
                    <button
                      type="button"
                      aria-pressed={affordableOnly}
                      onClick={() => setAffordableOnly(!affordableOnly)}
                      title="Only contracts where at least one lot fits your risk budget and margin"
                      className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition-colors ${
                        affordableOnly
                          ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : dark
                            ? "border-[#363d4d] bg-[#12151c] text-slate-300 hover:border-[#4b556b]"
                            : "border-slate-300 bg-slate-50 text-slate-700 hover:border-slate-400"
                      }`}
                    >
                      {affordableOnly ? `Showing what fits your capital (${items.filter(affordable).length})` : "Only what I can afford"}
                    </button>
                  )}
                </div>
              </div>

              {/* Body: Table OR Cards */}
              {displayMode === "table" ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1040px] border-collapse text-left text-xs" aria-label="All contracts">
                    <thead>
                      <tr
                        className={`border-0 border-b border-solid text-[10px] font-extrabold uppercase tracking-wider ${
                          dark ? "border-[#272c38] bg-[#141820] text-slate-400" : "border-slate-200 bg-slate-50 text-slate-500"
                        }`}
                      >
                        <th className="w-12 px-3 py-2.5 text-center">#</th>
                        <th className="px-3 py-2.5">Contract</th>
                        <th className="px-3 py-2.5">Status &amp; why</th>
                        <th className="px-3 py-2.5" title="BUY = profit if it rises, SELL = profit if it falls">Suggestion</th>
                        <th className="px-3 py-2.5" title="Entry range, stop-loss (exit if wrong) and profit targets">Plan</th>
                        <th className="px-3 py-2.5 text-right" title="What one lot makes at each target, or loses at the stop, after charges">
                          Profit / loss per lot
                        </th>
                        <th className="px-3 py-2.5" title="How strongly the charts point to buy vs sell, out of 100 - not a chance of winning">
                          Evidence
                        </th>
                        <th className="px-3 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {isLoading &&
                        Array.from({ length: 6 }, (_, i) => (
                          <tr key={`sk${i}`} className="border-0 border-b border-solid border-slate-100 dark:border-[#272c38]" aria-hidden>
                            <td colSpan={8} className="p-3">
                              <div className={`h-8 animate-pulse rounded-lg ${dark ? "bg-[#1e2430]" : "bg-slate-200"}`} />
                            </td>
                          </tr>
                        ))}
                      {!isLoading &&
                        pageRows.map((p, i) => (
                          <FuturesRow
                            key={p.predictionId}
                            p={p}
                            rank={(currentPage - 1) * PAGE_SIZE + i + 1}
                            paperOn={paperOn}
                            dark={dark}
                            onOpen={() => open(p)}
                            onTrade={setTicket}
                          />
                        ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className={`p-4 ${dark ? "bg-[#0f1115]" : "bg-[#eaeff7]/75"}`}>
                  {isLoading ? (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
                      {Array.from({ length: 6 }, (_, i) => (
                        <div
                          key={`skc${i}`}
                          className={`h-44 animate-pulse rounded-2xl border ${dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-200 bg-white"}`}
                        />
                      ))}
                    </div>
                  ) : (
                    pageRows.length > 0 && (
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
                        {pageRows.map((p, idx) => (
                          <FuturesSetupCard
                            key={p.predictionId}
                            p={p}
                            rank={(currentPage - 1) * PAGE_SIZE + idx + 1}
                            paperOn={paperOn}
                            dark={dark}
                            onOpen={() => open(p)}
                            onTrade={setTicket}
                          />
                        ))}
                      </div>
                    )
                  )}
                </div>
              )}

              {/* Empty States */}
              {data && data.status.lastRunAt && items.length === 0 && (
                <p className={`m-0 px-4 py-8 text-center text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}>
                  Nothing matches these filters.
                </p>
              )}
              {data && items.length > 0 && rows.length === 0 && (
                <div className={`px-4 py-8 text-center text-xs ${dark ? "text-slate-300" : "text-slate-700"}`}>
                  No BUY or SELL right now — every contract is NO TRADE.{" "}
                  <button
                    type="button"
                    onClick={() => toggleNoTrade(true)}
                    className="cursor-pointer border-0 bg-transparent font-extrabold text-[#2962ff] underline dark:text-blue-400"
                  >
                    Show them
                  </button>
                </div>
              )}

              {/* Pagination */}
              {rows.length > PAGE_SIZE && (
                <div
                  className={`flex flex-wrap items-center justify-between gap-3 border-0 border-t border-solid px-4 py-3 text-xs ${
                    dark ? "border-[#272c38] bg-[#141820] text-slate-400" : "border-slate-200 bg-[#f4f7fc] text-slate-600"
                  }`}
                >
                  <span>
                    Showing {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, rows.length)} of {rows.length}
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPage((n) => Math.max(1, n - 1))}
                      disabled={currentPage <= 1}
                      aria-label="Previous page"
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                        dark ? "border-[#363d4d] bg-[#171b24] text-slate-200 hover:border-blue-500/50" : "border-slate-300 bg-white text-slate-700 hover:border-blue-400"
                      }`}
                    >
                      <ChevronLeft size={13} /> Prev
                    </button>
                    <strong className={dark ? "text-white" : "text-slate-900"}>
                      Page {currentPage} of {totalPages}
                    </strong>
                    <button
                      type="button"
                      onClick={() => setPage((n) => Math.min(totalPages, n + 1))}
                      disabled={currentPage >= totalPages}
                      aria-label="Next page"
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                        dark ? "border-[#363d4d] bg-[#171b24] text-slate-200 hover:border-blue-500/50" : "border-slate-300 bg-white text-slate-700 hover:border-blue-400"
                      }`}
                    >
                      Next <ChevronRight size={13} />
                    </button>
                  </span>
                </div>
              )}
            </section>
          </>
        )}

        {ticket && <FuturesTradeDialog ticket={ticket} onClose={() => setTicket(null)} />}

        <p className={`m-0 mt-1 flex items-center gap-1.5 text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>
          <Target size={13} className="shrink-0" aria-hidden />
          Scores rank the evidence; they aren&apos;t win probabilities. Futures carry margin and can lose more than the stop in a gap. Paper trading uses virtual money. Not investment advice.
        </p>
      </div>
    </div>
  );
}
