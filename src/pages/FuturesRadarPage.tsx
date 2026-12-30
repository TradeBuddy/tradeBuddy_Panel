import { useMemo, useState } from "react";
import { AiReviewNote } from "../components/AiReviewNote";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Eye, Gauge, History, Hourglass, LayoutGrid, Lock, ShieldCheck, Table2, TrendingUp, Zap } from "lucide-react";
import {
  useGetFuturesRadarQuery,
  useGetFuturesStatusQuery,
  type ClassificationStatus,
  type FuturesPredictionDto,
  type FuturesProfile,
} from "../api/futuresApi";
import { FuturesTradeDialog, type TradeTicketInput } from "../features/futures/FuturesTradeDialog";
import { PastFutures } from "../features/futures/PastFutures";
import { WatchStar } from "../components/WatchStar";
import { useAppTheme } from "../features/theme/ThemeProvider";

/**
 * Futures Radar - laid out like the Options Market Scanner: a grid of setup cards (best first) for the contracts with a
 * BUY / SELL call, then the no-trade contracts as one-line rows. Each card has three actions - Lock (paper trade it, so
 * it is monitored), Watchlist, Details. The deep analysis lives on each contract's detail page.
 */
const inr = (v: number | null | undefined, d = 2) =>
  v === null || v === undefined ? "—" : v.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });
const rupees = (v: number | null | undefined) =>
  v === null || v === undefined ? "—" : `₹${Math.round(Math.abs(v)).toLocaleString("en-IN")}`;

const label = (s: string) =>
  s
    .split("_")
    .map((w) => (w ? w[0] + w.slice(1).toLowerCase() : ""))
    .join(" ");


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

/**
 * The only statuses shown (owner decision 2026-12-15): Ready, Watch and Avoid. A setup that passed the live checks but
 * isn't confirmed is Watch; contracts with no setup (early, neutral, no trade, no data) are not listed at all.
 */
export type UiStatus = "READY" | "WATCH" | "AVOID";
const UI_TEXT: Record<UiStatus, string> = { READY: "Ready", WATCH: "Watch", AVOID: "Avoid" };
const UI_HELP: Record<UiStatus, string> = {
  READY: "Every live check passed.",
  WATCH: "Close to a trade, but something is still missing (shown underneath). Don't act yet.",
  AVOID: "A trade is possible, but it's a bad idea right now (reason underneath).",
};

/** Null = not shown. */
export function uiStatus(p: FuturesPredictionDto): UiStatus | null {
  const st = p.classification?.status ?? (p.signal !== "NO_TRADE" && p.status === "READY" ? "READY" : null);
  return st === "READY" || st === "WATCH" || st === "AVOID" ? st : null;
}

/** The engine's reason codes as one short plain sentence. */
const REASON_TEXT: Record<string, string> = {
  INSUFFICIENT_VALIDATION: "Strategy not proven in past testing yet",
  NEGATIVE_HISTORICAL_EXPECTANCY: "This strategy lost money in past testing",
  TODAY_NOT_IN_PROFIT: "Not in profit today",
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
  STRATEGY_NOT_PERMITTED: "This strategy is research only - not allowed to recommend",
  DATA_UNAVAILABLE: "Prices or history missing",
  AI_SAYS_WAIT: "AI check found a reason to wait",
  WORLD_NEWS: "Big world news just broke - waiting for prices to settle",
  AI_SAYS_AVOID: "AI check found a reason to avoid it",
};

/** Reasons that explain a row best, shown ahead of the first code. */
const FIRST_REASON = ["WORLD_NEWS", "AI_SAYS_AVOID", "AI_SAYS_WAIT", "PROFILE_PAUSED", "AGAINST_MARKET_TREND", "EVENT_IN_HOLDING_WINDOW", "VIX_RISING"];
const SKIP_REASON = new Set(["VALIDATED", "ALL_CHECKS_PASSED", "MARGIN_NOT_CHECKED", "EXPIRY_UNKNOWN", "RESEARCH_REPLAY_ONLY"]);

/** The first meaningful reason, in plain words (null when there's nothing to explain). */
export function plainReason(p: FuturesPredictionDto): string | null {
  const codes = p.classification?.reasonCodes ?? [];
  const code = FIRST_REASON.find((c) => codes.includes(c as never)) ?? codes.find((c) => !SKIP_REASON.has(c));
  return code ? REASON_TEXT[code] ?? label(code) : null;
}

/**
 * Every reason this contract isn't Ready, in plain words (deduplicated, most telling first). Empty for a Ready one.
 * Without a classification (older servers) a NO TRADE falls back to its rejection reasons.
 */
export function notReadyReasons(p: FuturesPredictionDto): string[] {
  if (uiStatus(p) === "READY") return [];
  const codes = p.classification?.reasonCodes ?? [];
  const ordered = [...FIRST_REASON.filter((c) => codes.includes(c as never)), ...codes.filter((c) => !FIRST_REASON.includes(c))];
  const out = ordered.filter((c) => !SKIP_REASON.has(c)).map((c) => REASON_TEXT[c] ?? label(c));
  if (!out.length && !p.classification) out.push(...(p.rejectionReasons ?? []).slice(0, 2));
  return [...new Set(out)];
}

const rankOf = (p: FuturesPredictionDto) =>
  p.classification ? CLASS_RANK[p.classification.status] : Number(p.signal === "NO_TRADE") * 4 + STATUS_RANK[p.status];

/** Listed as one line with the reason, never as a trade card. */
const isAvoid = (p: FuturesPredictionDto) => uiStatus(p) === "AVOID";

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
          ? "Watch - not confirmed yet"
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

/** A Ready setup above this user's limits: what stops it, in rupees. Null when it fits, or isn't Ready. */
export function readySizeNote(p: FuturesPredictionDto): string | null {
  const e = p.eligibility;
  if (uiStatus(p) !== "READY" || !e || (e.permittedLots ?? 0) > 0) return null;
  const need = e.capitalForOneLot ?? p.buyGate?.minimumCapital;
  if (!e.capital) return `Add your trading capital in Preferences to see your lots${need ? ` - one lot needs about ₹${formatLakh(need)}` : ""}.`;
  if (e.marginLots === 0 || e.riskLots === 0) {
    const loss = e.riskLots === 0 && e.riskPerLot ? `One lot can lose ₹${Math.round(e.riskPerLot).toLocaleString("en-IN")} (${((e.riskPerLot / e.capital) * 100).toFixed(1)}% of your capital), above your risk limit.` : "One lot needs more margin than your capital allows.";
    return `${loss}${need ? ` It fits from about ₹${formatLakh(need)}.` : ""}`;
  }
  return `Not for you right now: ${sizeReason(p)}.`;
}

/** Like a broker's order screen: the margin one lot needs, and how many lots the capital covers. */
export function marginLine(p: FuturesPredictionDto): string | null {
  const e = p.eligibility;
  if (!e?.marginPerLot) return null;
  const covers = e.capital ? Math.floor(e.capital / e.marginPerLot) : null;
  return `Margin for 1 lot: about ₹${e.marginPerLot.toLocaleString("en-IN")}${covers === null ? "" : covers < 1 ? " - more than your capital" : ` - your capital covers ${covers} lot${covers === 1 ? "" : "s"}`}`;
}

export const byBest = (a: FuturesPredictionDto, b: FuturesPredictionDto) =>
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


const PROFILES: FuturesProfile[] = ["SWING", "POSITIONAL", "INTRADAY"];
const PROFILE_HELP: Record<string, string> = {
  SWING: "Held for a few sessions",
  POSITIONAL: "Held for a few weeks",
  INTRADAY: "Opened and closed the same day",
};

/** Status pill colours - the Market Scanner's: green ready, amber forming, grey nothing. */
const PILL_CLS = (st: UiStatus | null, dark: boolean) =>
  st === "READY"
    ? dark ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300" : "border-emerald-200 bg-emerald-50 text-emerald-700"
    : st === "WATCH"
      ? dark ? "border-amber-500/45 bg-amber-500/15 text-amber-300" : "border-amber-200 bg-amber-50 text-amber-800"
      : st === "AVOID"
        ? dark ? "border-rose-500/45 bg-rose-500/15 text-rose-300" : "border-rose-200 bg-rose-50 text-rose-700"
        : dark ? "border-[#363d4d] bg-[#12151c] text-slate-300" : "border-slate-200 bg-slate-50 text-slate-600";

/** The scanner's action group: Lock, Watchlist, Details - nothing else. */
function CardActions({ p, dark, ticket, paperOn, onLock }: { p: FuturesPredictionDto; dark: boolean; ticket: TradeTicketInput | null; paperOn: boolean; onLock: (t: TradeTicketInput) => void }) {
  const lockable = paperOn && !!ticket;
  return (
    <div
      className={`inline-flex items-center gap-1 rounded-xl border px-1.5 py-1 [&_.row-action]:!m-0 [&_.row-action]:!opacity-100 [&_.row-action]:!border ${
        dark
          ? "border-[#272c38] bg-[#12151c] [&_.row-action]:!border-[#272c38] [&_.row-action]:!bg-[#1b202b] [&_.row-action]:!text-slate-300 [&_.row-action:hover:not(:disabled)]:!border-blue-400/60 [&_.row-action:hover:not(:disabled)]:!text-blue-400"
          : "border-slate-200/95 bg-slate-50/90 [&_.row-action]:!border-slate-200 [&_.row-action]:!bg-white [&_.row-action]:!text-slate-600 [&_.row-action:hover:not(:disabled)]:!border-blue-300 [&_.row-action:hover:not(:disabled)]:!text-blue-700"
      }`}
    >
      <button
        type="button"
        className="row-action disabled:cursor-not-allowed disabled:!opacity-40"
        disabled={!lockable}
        onClick={() => ticket && onLock(ticket)}
        aria-label={`Lock ${p.instrument} ${ticket?.side ?? ""}`.trim()}
        title={
          lockable
            ? "Lock it - opens a paper trade (virtual money) so the position is monitored"
            : !paperOn
              ? "Locking needs paper trading, which is switched off"
              : "Nothing to lock - no BUY or SELL plan for this contract yet"
        }
      >
        <Lock size={14} aria-hidden />
      </button>
      <WatchStar symbol={p.instrument} />
      <Link className="row-action" to={detailPath(p)} state={{ prediction: p }} aria-label={`View ${p.instrument} details`} title="Details">
        <ArrowUpRight size={14} aria-hidden />
      </Link>
    </div>
  );
}

/** One contract with a call, laid out like a Market Scanner setup card. `style` names the trading style where styles are mixed. */
export function FuturesScannerCard({ p, rank, dark, paperOn, onLock, style }: { p: FuturesPredictionDto; rank: number; dark: boolean; paperOn: boolean; onLock: (t: TradeTicketInput) => void; style?: string }) {
  const ticket = ticketFromPrediction(p);
  const side = ticket?.side ?? (p.signal === "SELL" ? "SELL" : "BUY");
  const st = uiStatus(p) ?? "WATCH";
  const blockers = notReadyReasons(p);
  const why = st === "READY" ? "Every live check passed." : null;
  const size = readySizeNote(p);
  const margin = marginLine(p);
  const money = p.scenarioPerLot;
  const t1 = p.targets[0]?.level ?? null;
  const bull = side === "BUY";
  return (
    <article
      aria-label={`${p.instrument} ${side}`}
      className={`group relative flex h-full flex-col overflow-hidden rounded-[16px] border border-l-[3.5px] transition-all hover:-translate-y-px ${st === "READY" ? "border-l-emerald-500" : "border-l-amber-400"} ${
        dark
          ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_12px_28px_-14px_rgba(0,0,0,0.9)] hover:border-[#363d4d]"
          : "border-slate-300/80 bg-white shadow-[0_1px_2px_rgba(9,14,26,0.04),0_12px_28px_-14px_rgba(15,23,42,0.1)] hover:border-blue-300/90"
      }`}
    >
      <div className={`h-[3px] w-full shrink-0 ${st === "READY" ? "bg-gradient-to-r from-emerald-500 via-teal-400 to-blue-500" : "bg-gradient-to-r from-amber-400 via-amber-300 to-transparent"}`} aria-hidden />
      <div className="flex flex-1 flex-col gap-2.5 p-3.5">
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={`inline-flex h-6 min-w-[26px] shrink-0 items-center justify-center rounded-[8px] px-1.5 text-[0.7rem] font-extrabold tabular-nums ${
                rank === 1
                  ? "bg-gradient-to-br from-emerald-500 to-blue-500 text-slate-950"
                  : dark ? "border border-[#363d4d] bg-[#1f2533] text-slate-300" : "bg-slate-100 text-slate-600"
              }`}
            >
              {rank}
            </span>
            <span className={`inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] border text-[0.72rem] font-extrabold ${dark ? "border-blue-500/35 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-700"}`}>
              {p.instrument.slice(0, 2)}
            </span>
            <div className="min-w-0">
              <Link
                to={detailPath(p)}
                state={{ prediction: p }}
                className={`text-[0.95rem] font-extrabold tracking-tight no-underline ${dark ? "text-white hover:text-blue-400" : "text-slate-900 hover:text-blue-700"}`}
              >
                {p.instrument}
              </Link>
              <div className={`text-[0.64rem] font-bold ${bull ? (dark ? "text-emerald-400" : "text-emerald-700") : dark ? "text-rose-400" : "text-rose-700"}`}>
                {bull ? "Bullish view · BUY" : "Bearish view · SELL"}{style ? ` · ${style}` : ""}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-2xs font-extrabold tracking-wide ${PILL_CLS(st, dark)}`} title={UI_HELP[st]}>
              <i className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
              {UI_TEXT[st]}
            </span>
            <CardActions p={p} dark={dark} ticket={ticket} paperOn={paperOn} onLock={onLock} />
          </div>
        </div>

        <div className={`flex flex-col gap-2.5 rounded-xl border p-3.5 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200/90 bg-slate-50/80"}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              to={detailPath(p)}
              state={{ prediction: p }}
              className={`text-sm font-extrabold no-underline ${dark ? "text-white hover:text-blue-400" : "text-slate-950 hover:text-blue-700"}`}
            >
              {p.strategyName ?? `Futures ${side}`}
            </Link>
            <span className={`text-xs font-semibold ${dark ? "text-slate-300" : "text-slate-600"}`}>
              {p.contract} · {p.expectedHoldingDuration}
            </span>
          </div>
          {why && <p className={`m-0 text-xs leading-relaxed ${dark ? "text-slate-300" : "text-slate-700"}`}>{why}</p>}
          {margin && <p className={`m-0 text-xs font-semibold tabular-nums ${dark ? "text-slate-300" : "text-slate-700"}`}>{margin}</p>}
          {size && <p className={`m-0 rounded-md px-2 py-1.5 text-xs font-semibold leading-relaxed ${dark ? "bg-amber-500/10 text-amber-200" : "bg-amber-50 text-amber-900"}`}>{size}</p>}
          <AiReviewNote review={p.aiReview} />
          {blockers.length > 0 && (
            <div aria-label="Why not Ready" className={`text-xs ${dark ? "text-slate-300" : "text-slate-700"}`}>
              <span className={`font-bold ${dark ? "text-amber-300" : "text-amber-800"}`}>Not Ready because:</span>
              <ul className="m-0 mt-0.5 list-disc pl-4">
                {blockers.map((b) => <li key={b}>{b}</li>)}
              </ul>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className={`rounded-lg border px-2.5 py-2 ${dark ? "border-rose-500/25 bg-rose-500/10" : "border-rose-200 bg-rose-50/70"}`}>
              <span className={`block text-xs font-semibold ${dark ? "text-slate-300" : "text-slate-600"}`}>Risk (loss at stop, per lot)</span>
              <strong className={`mt-0.5 block text-sm font-extrabold tabular-nums ${dark ? "text-rose-300" : "text-rose-700"}`}>{money ? `−${rupees(money.netLossAtStop)}` : "—"}</strong>
            </div>
            <div className={`rounded-lg border px-2.5 py-2 ${dark ? "border-emerald-500/25 bg-emerald-500/10" : "border-emerald-200 bg-emerald-50/70"}`}>
              <span className={`block text-xs font-semibold ${dark ? "text-slate-300" : "text-slate-600"}`}>Potential reward (at target)</span>
              <strong className={`mt-0.5 block text-sm font-extrabold tabular-nums ${dark ? "text-emerald-300" : "text-emerald-700"}`}>{money ? `+${rupees(money.netProfitAtTarget1)}` : "—"}</strong>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <Link
              to={detailPath(p)}
              state={{ prediction: p }}
              className="inline-flex items-center gap-1 rounded-xl bg-[#2962ff] px-3 py-1.5 text-xs font-extrabold text-white no-underline hover:bg-blue-700"
            >
              View setup <ArrowRight size={12} aria-hidden />
            </Link>
            <span className={`text-xs font-medium tabular-nums ${dark ? "text-slate-400" : "text-slate-600"}`}>
              Entry {p.entryRange.minimum === null ? "—" : `${inr(p.entryRange.minimum, 0)}–${inr(p.entryRange.maximum, 0)}`} · SL {inr(p.stopLoss, 0)} · T1 {inr(t1, 0)}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}

/** An Avoid contract: one line with the reason. */
function AvoidRow({ p, dark }: { p: FuturesPredictionDto; dark: boolean }) {
  const st: UiStatus = "AVOID";
  return (
    <div
      aria-label={`${p.instrument} ${UI_TEXT[st]}`}
      className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs ${dark ? "border-[#272c38]/90 bg-[#171b24] text-slate-200" : "border-slate-200 bg-white text-slate-800"}`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <Link to={detailPath(p)} state={{ prediction: p }} className={`shrink-0 font-extrabold no-underline ${dark ? "text-white hover:text-blue-400" : "text-slate-900 hover:text-blue-700"}`}>
          {p.instrument}
        </Link>
        <span className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[0.62rem] font-semibold ${PILL_CLS(st, dark)}`}>{UI_TEXT[st]}</span>
        <span className={`truncate text-[0.7rem] ${dark ? "text-slate-400" : "text-slate-500"}`} title={notReadyReasons(p).join(" · ")}>
          {notReadyReasons(p).join(" · ") || "Not a good trade right now."}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <WatchStar symbol={p.instrument} />
        <Link to={detailPath(p)} state={{ prediction: p }} className={`text-[0.68rem] font-bold no-underline ${dark ? "text-blue-400" : "text-blue-600"}`}>
          View →
        </Link>
      </div>
    </div>
  );
}

/** Why nothing (or little) is Ready: every blocking reason across the contracts, with how many it stops. */
function WhyNotReady({ items, ready, dark }: { items: FuturesPredictionDto[]; ready: number; dark: boolean }) {
  const [open, setOpen] = useState(ready === 0);
  const tally = new Map<string, number>();
  for (const p of items) for (const r of notReadyReasons(p)) tally.set(r, (tally.get(r) ?? 0) + 1);
  const rows = [...tally.entries()].sort((a, b) => b[1] - a[1]);
  if (!rows.length) return null;
  const notReady = items.filter((p) => uiStatus(p) !== "READY").length;
  return (
    <section aria-label="Why not Ready" className={`rounded-[16px] border px-4 py-3 ${dark ? "border-amber-500/30 bg-amber-500/10" : "border-amber-200 bg-amber-50/80"}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`flex w-full cursor-pointer items-center justify-between gap-2 border-0 bg-transparent p-0 text-left text-sm font-extrabold ${dark ? "text-amber-200" : "text-amber-900"}`}>
        <span>{ready === 0 ? "Why nothing is Ready" : "Why the others aren't Ready"} - {notReady} of {items.length} contracts</span>
        <span className="text-xs font-bold">{open ? "Hide" : "Show"}</span>
      </button>
      {open && (
        <ol className={`m-0 mt-2 grid list-decimal gap-x-6 gap-y-1 pl-5 text-xs sm:grid-cols-2 ${dark ? "text-amber-100" : "text-amber-950"}`}>
          {rows.map(([reason, count]) => (
            <li key={reason}>
              {reason} <strong className="tabular-nums">({count})</strong>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** The scanner's KPI tile: icon, label, badge, the number and one line under it. */
function KpiTile({ title, value, sub, badge, icon: Icon, tone, dark }: { title: string; value: number | string; sub: string; badge: string; icon: typeof TrendingUp; tone: "primary" | "profit" | "indigo" | "warn"; dark: boolean }) {
  const toneCls = {
    primary: dark ? "bg-blue-500/15 text-blue-400 ring-blue-500/30" : "bg-blue-50 text-blue-700 ring-blue-200/80",
    profit: dark ? "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30" : "bg-emerald-50 text-emerald-600 ring-emerald-200/80",
    indigo: dark ? "bg-blue-500/15 text-blue-300 ring-blue-500/30" : "bg-blue-50 text-blue-600 ring-blue-200/80",
    warn: dark ? "bg-amber-500/15 text-amber-300 ring-amber-500/30" : "bg-amber-50 text-amber-600 ring-amber-200/80",
  }[tone];
  return (
    <div className={`flex flex-col justify-between gap-2 rounded-[16px] border px-4 py-3.5 ${dark ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.8)]" : "border-slate-300/80 bg-white shadow-[0_4px_16px_-10px_rgba(15,23,42,0.12)]"}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-1 ${toneCls}`}>
            <Icon size={13} aria-hidden />
          </span>
          <span className={`truncate text-[0.62rem] font-extrabold uppercase tracking-[0.12em] ${dark ? "text-slate-400" : "text-slate-500"}`}>{title}</span>
        </div>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[0.58rem] font-bold ring-1 ${toneCls}`}>{badge}</span>
      </div>
      <div>
        <strong className={`block text-xl font-extrabold tracking-tight tabular-nums sm:text-[1.45rem] ${dark ? "text-white" : "text-slate-950"}`}>{value}</strong>
        <span className={`block text-[0.7rem] ${dark ? "text-slate-400" : "text-slate-500"}`}>{sub}</span>
      </div>
    </div>
  );
}

/** One contract as a table row - the same facts as its card, and the same three actions. */
function FuturesTableRow({ p, rank, dark, paperOn, onLock }: { p: FuturesPredictionDto; rank: number; dark: boolean; paperOn: boolean; onLock: (t: TradeTicketInput) => void }) {
  const ticket = ticketFromPrediction(p);
  const st = uiStatus(p) ?? "WATCH";
  const call = isAvoid(p) ? null : ticket?.side ?? (p.signal === "NO_TRADE" ? null : p.signal);
  const money = p.scenarioPerLot;
  const cell = "px-2.5 py-2.5 align-middle";
  return (
    <tr aria-label={`${p.instrument} row`} className={`border-0 border-b border-solid ${dark ? "border-[#272c38] hover:bg-[#1b202b]" : "border-slate-100 hover:bg-slate-50"}`}>
      <td className={`${cell} pl-3.5 tabular-nums ${dark ? "text-slate-400" : "text-slate-500"}`}>{rank}</td>
      <td className={cell}>
        <Link to={detailPath(p)} state={{ prediction: p }} className={`font-extrabold no-underline ${dark ? "text-white hover:text-blue-400" : "text-slate-900 hover:text-blue-700"}`}>
          {p.instrument}
        </Link>
        <span className={`block text-[0.65rem] ${dark ? "text-slate-400" : "text-slate-500"}`}>{p.contract}</span>
      </td>
      <td className={cell}>
        {call ? (
          <span className={`font-extrabold ${call === "BUY" ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>{call}</span>
        ) : (
          <span className={dark ? "text-slate-500" : "text-slate-400"}>—</span>
        )}
      </td>
      <td className={cell}>
        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[0.62rem] font-extrabold ${PILL_CLS(st, dark)}`} title={UI_HELP[st]}>
          {UI_TEXT[st]}
        </span>
      </td>
      <td className={`${cell} max-w-[260px] text-[0.7rem] ${dark ? "text-slate-300" : "text-slate-600"}`}>{notReadyReasons(p).join(" · ") || readySizeNote(p) || "—"}</td>
      <td className={`${cell} text-right tabular-nums`}>{call && p.entryRange.minimum !== null ? `${inr(p.entryRange.minimum, 0)}–${inr(p.entryRange.maximum, 0)}` : "—"}</td>
      <td className={`${cell} text-right tabular-nums text-rose-600 dark:text-rose-400`}>{call ? inr(p.stopLoss, 0) : "—"}</td>
      <td className={`${cell} text-right tabular-nums text-emerald-600 dark:text-emerald-400`}>{call ? inr(p.targets[0]?.level ?? null, 0) : "—"}</td>
      <td className={`${cell} text-right font-bold tabular-nums text-rose-600 dark:text-rose-400`}>{call && money ? `−${rupees(money.netLossAtStop)}` : "—"}</td>
      <td className={`${cell} text-right font-bold tabular-nums text-emerald-600 dark:text-emerald-400`}>{call && money ? `+${rupees(money.netProfitAtTarget1)}` : "—"}</td>
      <td className={`${cell} pr-3.5 text-right`}>
        <CardActions p={p} dark={dark} ticket={call ? ticket : null} paperOn={paperOn} onLock={onLock} />
      </td>
    </tr>
  );
}

const DISPLAY_KEY = "futures.radar.displayMode";
const readPref = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const savePref = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode - the choice just isn't remembered */
  }
};

export function FuturesRadarPage() {
  const { dark } = useAppTheme();
  const { data: status, isLoading: statusLoading } = useGetFuturesStatusQuery();
  const [profile, setProfile] = useState<FuturesProfile>("SWING");
  const radarOn = !!status?.features.FUTURES_RADAR_ENABLED;
  const { data, error, isLoading } = useGetFuturesRadarQuery({ profile }, { skip: !radarOn, pollingInterval: 30_000, skipPollingIfUnfocused: true });
  const [ticket, setTicket] = useState<TradeTicketInput | null>(null);
  const [view, setView] = useState<"CURRENT" | "PAST">("CURRENT");
  const [displayMode, setDisplayMode] = useState<"cards" | "table">(() => (readPref(DISPLAY_KEY) === "table" ? "table" : "cards"));
  const shown = useMemo(() => {
    const order: Record<UiStatus, number> = { READY: 0, WATCH: 1, AVOID: 2 };
    return (data?.items ?? []).filter((p) => uiStatus(p) !== null).sort((a, b) => order[uiStatus(a)!] - order[uiStatus(b)!] || byBest(a, b));
  }, [data]);
  const signals = shown.filter((p) => !isAvoid(p));
  const avoid = shown.filter(isAvoid);

  const pageCls = `min-h-full pb-10 ${dark ? "bg-[#0f1115] text-slate-100" : "bg-[#eaeff7] text-slate-900"}`;
  if (statusLoading) {
    return (
      <div className={`${pageCls} p-6`}>
        <p className={`text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}>Loading Futures Radar…</p>
      </div>
    );
  }
  if (!status?.enabled || !radarOn) return <FuturesRadarOff moduleOn={!!status?.enabled} dark={dark} />;

  const paperOn = !!status.features.FUTURES_PAPER_TRADING_ENABLED;
  const pastOn = !!status.features.FUTURES_PREDICTION_ENABLED;
  const past = pastOn && view === "PAST";
  const code = (error as { code?: string } | undefined)?.code;
  const soft = dark ? "text-slate-400" : "text-slate-600";
  const scanned = data?.status.overview?.contractsScanned ?? data?.items.length ?? 0;
  const ready = signals.filter((p) => uiStatus(p) === "READY").length;
  const tab = (active: boolean) =>
    `inline-flex items-center gap-2 rounded-[9px] border-0 px-3 py-1.5 text-xs font-bold cursor-pointer transition-all ${
      active ? (dark ? "bg-slate-800 text-blue-400 shadow-sm" : "bg-white text-blue-800 shadow-sm") : dark ? "bg-transparent text-slate-400 hover:text-slate-100" : "bg-transparent text-slate-500 hover:text-slate-900"
    }`;
  const modeBtn = (active: boolean) =>
    `inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-0 px-2.5 py-1 text-[11px] font-bold transition-colors ${
      active ? (dark ? "bg-blue-500/20 text-blue-200" : "bg-white text-blue-700 shadow-sm") : dark ? "bg-transparent text-slate-400 hover:text-slate-200" : "bg-transparent text-slate-600 hover:text-slate-900"
    }`;
  const setMode = (mode: "cards" | "table") => {
    setDisplayMode(mode);
    savePref(DISPLAY_KEY, mode);
  };

  return (
    <div data-dashboard-themed="true" className={pageCls}>
      <div className="page flex flex-col gap-4 pt-3.5">
        <div>
          <h1 className={`m-0 text-xl font-extrabold tracking-tight sm:text-[1.5rem] ${dark ? "text-white" : "text-slate-950"}`}>Futures Radar</h1>
          <p className={`m-0 mt-0.5 text-xs ${soft}`}>Index and stock futures with a BUY or SELL call, best first - {scanned} contracts scanned.</p>
        </div>

        {/* The scanner's KPI strip. */}
        {!error && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <KpiTile title="Ready" value={ready} sub="passed every entry check" badge="Live Scan" icon={ShieldCheck} tone="profit" dark={dark} />
            <KpiTile title="Watch" value={signals.length - ready} sub="something is still missing" badge="Wait" icon={Eye} tone="warn" dark={dark} />
            <KpiTile title="Avoid" value={avoid.length} sub="bad idea right now" badge="Stay out" icon={Hourglass} tone="indigo" dark={dark} />
            <KpiTile title="Contracts scanned" value={scanned} sub={`checked every ${data?.status.evaluationSeconds ?? 60}s`} badge="NSE F&O" icon={Gauge} tone="primary" dark={dark} />
          </div>
        )}

        {data && !error && !past && <WhyNotReady key={profile} items={shown} ready={ready} dark={dark} />}

        {/* The scanner's toolbar: trading style tabs, and current / past. */}
        <div className={`flex flex-wrap items-center justify-between gap-3 rounded-[16px] border px-3.5 py-2.5 ${dark ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.8)]" : "border-slate-300/80 bg-white shadow-sm"}`}>
          <div role="tablist" aria-label="Trading style" className={`inline-flex items-center gap-1 rounded-xl border p-1 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-300/75 bg-slate-100"}`}>
            {PROFILES.map((p) => (
              <button key={p} type="button" role="tab" aria-selected={profile === p} title={PROFILE_HELP[p]} onClick={() => setProfile(p)} className={tab(profile === p)}>
                {label(p)}
              </button>
            ))}
          </div>
          {pastOn && (
            <div role="tablist" aria-label="Current or past" className={`inline-flex items-center gap-1 rounded-xl border p-1 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-300/75 bg-slate-100"}`}>
              <button type="button" role="tab" aria-selected={!past} onClick={() => setView("CURRENT")} className={tab(!past)}>
                <Zap size={13} aria-hidden /> Current
              </button>
              <button type="button" role="tab" aria-selected={past} onClick={() => setView("PAST")} className={tab(past)}>
                <History size={13} aria-hidden /> Past opportunities
              </button>
            </div>
          )}
        </div>

        {past ? <PastFutures key={profile} profile={profile} dark={dark} /> : <section className={`overflow-visible rounded-[20px] border ${dark ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_20px_48px_-20px_rgba(0,0,0,0.85)]" : "border-slate-300/80 bg-white shadow-[0_1px_2px_rgba(9,14,26,0.04),0_12px_28px_-14px_rgba(15,23,42,0.1)]"}`}>
          {/* The scanner's results header: title, Cards | Table, how many shown. */}
          <div className={`flex flex-wrap items-center justify-between gap-3 rounded-t-[19px] border-0 border-b border-solid px-4 py-3 ${dark ? "border-[#272c38] bg-[#141820]" : "border-slate-200 bg-transparent"}`}>
            <div className="flex items-center gap-3">
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ring-1 ${dark ? "bg-blue-500/15 text-blue-400 ring-blue-500/30" : "bg-blue-50 text-blue-600 ring-blue-200/80"}`}>
                <Zap size={15} aria-hidden />
              </span>
              <div>
                <strong className={`block text-sm font-extrabold leading-snug ${dark ? "text-slate-100" : "text-slate-900"}`}>Futures opportunities</strong>
                <span className={`block text-2xs ${dark ? "text-slate-400" : "text-slate-500"}`}>Best calls first. Per-lot money is after charges. Model estimates - not promises.</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div role="group" aria-label="Opportunities layout view" className={`inline-flex items-center rounded-xl border p-0.5 ${dark ? "border-[#363d4d]/90 bg-[#12151c]" : "border-slate-200 bg-slate-100"}`}>
                <button type="button" aria-pressed={displayMode === "cards"} onClick={() => setMode("cards")} className={modeBtn(displayMode === "cards")}>
                  <LayoutGrid size={12} aria-hidden /> Cards
                </button>
                <button type="button" aria-pressed={displayMode === "table"} onClick={() => setMode("table")} className={modeBtn(displayMode === "table")}>
                  <Table2 size={12} aria-hidden /> Table
                </button>
              </div>
              <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold tabular-nums ${dark ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300" : "border-emerald-200 bg-emerald-50 text-emerald-700"}`}>
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
                {shown.length} shown
              </span>
            </div>
          </div>

          <div className={`flex flex-col gap-3 rounded-b-[19px] p-3 sm:p-4 ${dark ? "bg-[#0f1115]" : "bg-slate-100/70"}`}>
            {code === "BROKER_NOT_CONNECTED" ? (
              <p className="m-0 text-xs text-amber-700 dark:text-amber-300">Live futures data is offline right now - please contact your admin.</p>
            ) : error ? (
              <p className="m-0 text-xs text-rose-700 dark:text-rose-300">Couldn&apos;t load the Futures Radar. {(error as { message?: string }).message ?? ""}</p>
            ) : isLoading || !data ? (
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {Array.from({ length: 4 }, (_, i) => (
                  <div key={i} aria-hidden className={`h-36 animate-pulse rounded-2xl border ${dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-200 bg-white/80"}`} />
                ))}
              </div>
            ) : displayMode === "table" ? (
              shown.length === 0 ? (
                <p className={`m-0 text-xs ${soft}`}>No futures signal right now - watching all {scanned} contracts, checked every {data.status.evaluationSeconds}s.</p>
              ) : (
                <div className={`overflow-x-auto rounded-2xl border ${dark ? "border-[#272c38]/90 bg-[#171b24]" : "border-slate-200 bg-white"}`}>
                  <table aria-label="Futures opportunities" className="w-full min-w-[1120px] border-collapse text-left text-xs">
                    <thead>
                      <tr className={`border-0 border-b border-solid text-[10px] font-extrabold uppercase tracking-wider ${dark ? "border-[#272c38] bg-[#141820] text-slate-400" : "border-slate-200 bg-slate-50 text-slate-500"}`}>
                        <th className="py-2.5 pl-3.5 pr-2">#</th>
                        <th className="px-2.5 py-2.5">Contract</th>
                        <th className="px-2.5 py-2.5">Call</th>
                        <th className="px-2.5 py-2.5">Status</th>
                        <th className="px-2.5 py-2.5">Note</th>
                        <th className="px-2.5 py-2.5 text-right">Entry</th>
                        <th className="px-2.5 py-2.5 text-right">Stop-loss</th>
                        <th className="px-2.5 py-2.5 text-right">Target</th>
                        <th className="px-2.5 py-2.5 text-right">Risk / lot</th>
                        <th className="px-2.5 py-2.5 text-right">Reward / lot</th>
                        <th className="py-2.5 pl-2 pr-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map((p, i) => (
                        <FuturesTableRow key={p.predictionId} p={p} rank={i + 1} dark={dark} paperOn={paperOn} onLock={setTicket} />
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : (
              <>
                {signals.length === 0 ? (
                  <p className={`m-0 rounded-xl border border-dashed px-3 py-2.5 text-xs ${dark ? "border-[#2d3342]" : "border-slate-300"} ${soft}`}>
                    No futures signal right now - watching all {scanned} contracts, checked every {data.status.evaluationSeconds}s.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                    {signals.map((p, i) => (
                      <FuturesScannerCard key={p.predictionId} p={p} rank={i + 1} dark={dark} paperOn={paperOn} onLock={setTicket} />
                    ))}
                  </div>
                )}
                {avoid.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    {avoid.map((p) => (
                      <AvoidRow key={p.predictionId} p={p} dark={dark} />
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </section>}

        {ticket && <FuturesTradeDialog ticket={ticket} onClose={() => setTicket(null)} />}
        <p className={`m-0 text-[0.7rem] ${soft}`}>Futures can lose more than the stop in a gap. Paper trading uses virtual money. Not investment advice.</p>
      </div>
    </div>
  );
}
