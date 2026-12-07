import { useId, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bell,
  Briefcase,
  CalendarDays,
  ChevronRight,
  Clock,
  Layers,
  LayoutGrid,
  List,
  LogOut,
  Radio,
  Search,
  ShieldCheck,
  ShoppingCart,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useGetFuturesStatusQuery } from "../api/futuresApi";
import { FuturesHoldings } from "../features/futures/FuturesHoldings";
import { useGetLockedTradesQuery, useGetPnlDashboardQuery } from "../api/tradesApi";
import type { LockedTradeDto } from "../api/types";
import { CloseTradeDialog } from "../components/TradeActionDialogs";
import {
  DISPLAY_META,
  PNL_KIND_LABEL,
  SEVERITY_PILL,
  dateTime,
  entryCost,
  onlyEntryCost,
  displayStatusOf,
  label,
  legText,
  lockTitle,
  money,
  percentChange,
  plainStatus,
  pnlBreakdown,
  price,
  recommendationMeta,
  rulesPnl,
  signedMoney,
  timeAgo,
  timeToExpiry,
} from "../features/lockedTrades/format";
import { holdingTotals, isHolding } from "../features/lockedTrades/holdings";
import { LockedTradeCard } from "./LockedTradesPage";

const HOLDINGS_ARGS = { filter: "OPEN_POSITIONS", sort: "urgency", pageSize: 100 } as const;

type FilterScope = "ALL" | "ATTENTION" | "HEALTHY" | "PROFIT";
type SortMode = "urgency" | "pnl_asc" | "pnl_desc" | "expiry";
type ViewMode = "bento" | "detailed";

const isActionNeeded = (t: LockedTradeDto) => {
  const action = t.current?.recommendation?.action ?? t.recommendation;
  return Boolean(t.pendingAlerts > 0 || (action && action !== "HOLD") || t.dataStale);
};

/** Compact Pro Terminal Bento Card matching DashboardPage & RadarPage cards. */
function HoldingBentoCard({ trade, onExit }: { trade: LockedTradeDto; onExit: (t: LockedTradeDto) => void }) {
  const snap = trade.snapshot;
  const current = trade.current;
  const meta = DISPLAY_META[displayStatusOf(trade)];
  const action = current?.recommendation?.action ?? trade.recommendation;
  const rec = ["CLOSED", "ARCHIVED", "EXPIRED", "PAUSED"].includes(trade.monitorStatus)
    ? null
    : recommendationMeta(action, trade.tradeState);

  const openLots = Math.max(1, trade.lots - trade.exitedLots);
  const stale = trade.dataStale || !current?.reliable;
  const rawEntry = current?.entryValuePerUnit ?? snap?.entry.entryPerUnit ?? null;
  const entryValue = rawEntry === null ? null : Math.abs(rawEntry);
  const rawNow = stale || current?.valuePerUnit === null || current?.valuePerUnit === undefined ? null : current.valuePerUnit;
  const valueNow = rawNow === null ? null : Math.abs(rawNow);
  const spotAtLock = snap?.spot ?? null;
  const spotNow = current?.spot ?? null;
  const spotMovePct = percentChange(spotAtLock, spotNow);
  const fitAtLock = snap?.baseScore ?? snap?.score ?? null;
  const fitNow = current?.radar?.score ?? null;
  const maxLossTotal = trade.maxLoss === null ? null : trade.maxLoss * openLots;
  const targetTotal = trade.effectiveRules?.targetPnl ?? (trade.exitPlan?.targetPnl !== undefined && trade.exitPlan?.targetPnl !== null ? trade.exitPlan.targetPnl * openLots : null);
  const stopTotal = trade.effectiveRules?.stopPnl ?? (trade.exitPlan?.stopPnl !== undefined && trade.exitPlan?.stopPnl !== null ? trade.exitPlan.stopPnl * openLots : null);

  // One P&L leads: what closing now would give (bid/ask, after charges) - the figure the stop, target and runway use.
  // The market move and the costs that turn it into that figure sit under it, so the numbers add up instead of competing.
  const pnlVal = rulesPnl(trade);
  const breakdown = pnlBreakdown(trade);
  // A new position's minus that is only its spread and charges - the market hasn't moved against it. Shown grey as
  // the entry cost, so buying a profitable setup doesn't read as "losing money" from the first second.
  const entryOnly = onlyEntryCost(trade, pnlVal);
  const startCost = entryCost(trade);
  const closeNowBasis = trade.pnl.pnlNetExecutable !== undefined && trade.pnl.pnlNetExecutable !== null;
  const kindLabel = trade.pnl.kind && PNL_KIND_LABEL[trade.pnl.kind] ? PNL_KIND_LABEL[trade.pnl.kind] : "Estimated P&L";
  const pnlLabel = `${closeNowBasis ? "If you close now" : kindLabel}${trade.pnl.atClose ? " · at last close" : ""}`;

  const expiryLeft = timeToExpiry(trade.nearestExpiry);
  const expirySoon = current && trade.nearestExpiry ? current.hoursToExpiry <= 48 : false;

  const tone = rec?.tone ?? meta.tone;
  const topAccent =
    tone === "bad"
      ? "bg-rose-500"
      : tone === "good"
        ? "bg-emerald-500"
        : tone === "warn"
          ? "bg-amber-500"
          : "bg-blue-500";

  // Where it stands against its own plan - a position is judged by its stop and target, not by being below ₹0.
  const planProgress = (() => {
    if (pnlVal === null) return null;
    if (entryOnly) return { text: "Just the entry cost so far - the market hasn't moved against you. It turns red only if it does.", tone: "text-slate-500 dark:text-slate-400" };
    if (pnlVal < 0 && stopTotal !== null && stopTotal < 0) {
      const pct = Math.round((pnlVal / stopTotal) * 100);
      return pct < 25
        ? { text: `${pct}% of the way to the stop-loss - an early, small move; the plan holds until the stop or target.`, tone: "text-slate-500 dark:text-slate-400" }
        : { text: `${pct}% of the way to the stop-loss.`, tone: pct >= 75 ? "text-rose-600 dark:text-rose-400" : "text-amber-700 dark:text-amber-400" };
    }
    if (pnlVal > 0 && targetTotal !== null && targetTotal > 0) {
      return { text: `${Math.round((pnlVal / targetTotal) * 100)}% of the way to the target.`, tone: "text-emerald-700 dark:text-emerald-400" };
    }
    return null;
  })();

  // The promise it was bought on, and how far into its holding period it is - so ten minutes in, a small minus is read
  // against "expected +₹X over N days", not against ₹0.
  const boughtEdge = snap?.expectedEdge && snap.expectedEdge.netEdge > 0 ? snap.expectedEdge.netEdge * openLots : null;
  const heldSince = trade.enteredAt ?? trade.lockedAt;
  const heldMs = heldSince ? Date.now() - new Date(heldSince).getTime() : null;
  const planEndMs = trade.exitPlan?.timeStopAt ? new Date(trade.exitPlan.timeStopAt).getTime() : null;
  const planEnd = planEndMs !== null && Number.isFinite(planEndMs)
    ? new Date(planEndMs).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })
    : null;
  const heldShare = heldMs !== null && planEndMs !== null && heldSince ? Math.max(0, Math.min(1, heldMs / (planEndMs - new Date(heldSince).getTime()))) : null;
  const heldFor = heldMs === null ? null : heldMs < 3_600_000 ? `${Math.max(1, Math.round(heldMs / 60_000))} min` : heldMs < 86_400_000 ? `${Math.round(heldMs / 3_600_000)} h` : `${Math.round(heldMs / 86_400_000)} days`;

  // Payoff runway progress from stopTotal -> targetTotal
  let markerPct: number | null = null;
  if (pnlVal !== null && stopTotal !== null && targetTotal !== null && targetTotal > stopTotal) {
    markerPct = Math.max(4, Math.min(96, ((pnlVal - stopTotal) / (targetTotal - stopTotal)) * 100));
  }

  return (
    <section
      aria-label={`${trade.underlyingSymbol} ${label(trade.strategy)}`}
      className="relative flex flex-col justify-between overflow-hidden rounded-[18px] border border-slate-300/80 bg-white shadow-sm transition-all hover:border-slate-400 dark:border-[#272c38]/90 dark:bg-[#171b24] dark:shadow-[0_14px_30px_-16px_rgba(0,0,0,0.85)] dark:hover:border-[#363d4d]"
    >
      <div className={`h-[3px] w-full shrink-0 ${topAccent}`} aria-hidden />

      <div className="flex flex-1 flex-col gap-3 p-4">
        {/* Card Header: Symbol Monogram, Title, Chips | MTM P&L */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-2.5">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-xs font-extrabold text-blue-700 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-400"
                aria-hidden
              >
                {trade.underlyingSymbol.slice(0, 2)}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <strong className="truncate text-sm font-extrabold text-slate-900 dark:text-white">{trade.underlyingSymbol}</strong>
                  <span className="truncate text-xs font-semibold text-slate-500 dark:text-slate-400">
                    · {lockTitle({ strategy: trade.strategy, lockKind: trade.lockKind, sourceStrategy: trade.sourceStrategy ?? null })}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${tone === "bad"
                        ? "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300"
                        : tone === "good"
                          ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300"
                          : tone === "warn"
                            ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300"
                            : "border-blue-400 bg-blue-50 text-blue-800 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-400"
                      }`}
                  >
                    {rec?.label ?? meta.label}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${expirySoon
                        ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300"
                        : "border-slate-200 bg-slate-50 text-slate-600 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-300"
                      }`}
                  >
                    <Clock size={9} aria-hidden />
                    {expiryLeft}
                  </span>
                  {trade.pendingAlerts > 0 && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${trade.pendingSeverity ? SEVERITY_PILL[trade.pendingSeverity] : "bg-slate-700 text-slate-200"
                        }`}
                    >
                      <Bell size={9} aria-hidden />
                      {trade.pendingAlerts}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="shrink-0 text-right">
            <span className="block text-[9.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">{pnlLabel}</span>
            <strong
              className={`mt-0.5 block text-lg font-extrabold tracking-tight tabular-nums ${pnlVal === null
                  ? "text-slate-400"
                  : entryOnly
                    ? "text-slate-500 dark:text-slate-300"
                    : pnlVal >= 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
            >
              {pnlVal === null ? "—" : signedMoney(pnlVal)}
            </strong>
            {closeNowBasis && (
              <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                {entryOnly ? `entry cost${startCost ? ` (~${money(startCost)})` : ""} · not a loss` : "after spread & charges"}
              </span>
            )}
          </div>
        </div>

        {/* Option Legs */}
        <div className="flex flex-wrap gap-1.5">
          {trade.legs.map((leg, idx) => (
            <span
              key={`${leg.instrumentKey}-${idx}`}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[10.5px] font-bold tabular-nums ${leg.action === "BUY"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                  : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                }`}
            >
              {legText(leg)}
            </span>
          ))}
        </div>

        {/* Concise Status Readout */}
        <div
          className={`rounded-xl border px-3 py-2 text-[11px] leading-snug ${tone === "bad"
              ? "border-rose-200 bg-rose-50/75 text-rose-900 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-100"
              : tone === "warn"
                ? "border-amber-200 bg-amber-50/75 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/25 dark:text-amber-100"
                : "border-slate-200/85 bg-slate-50/75 text-slate-700 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-300"
            }`}
        >
          {current?.reasons?.[0] ? plainStatus(current.reasons[0]) : rec ? `${rec.label} · tracking live stops & target.` : "Monitoring open position against fills."}
        </div>

        {breakdown && (
          <div
            aria-label="How the P&L adds up"
            className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] tabular-nums text-slate-500 dark:text-slate-400"
          >
            {breakdown.map((part, i) => (
              <span key={part.label} className="inline-flex items-center gap-1">
                {i > 0 && <span aria-hidden className="text-slate-300 dark:text-slate-600">{part.value < 0 ? "−" : "+"}</span>}
                <span>{part.label}</span>
                <strong className={`font-bold ${i === 0 ? (part.value >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400") : "text-slate-700 dark:text-slate-300"}`}>
                  {i === 0 ? signedMoney(part.value) : money(Math.abs(part.value))}
                </strong>
              </span>
            ))}
            <span aria-hidden className="text-slate-300 dark:text-slate-600">=</span>
            <strong className={`font-bold ${entryOnly ? "text-slate-600 dark:text-slate-300" : (pnlVal ?? 0) >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>{signedMoney(pnlVal)}</strong>
            {/* Most of the minus is spread and charges, not the market - say so, so it isn't read as the setup failing. */}
            {!entryOnly && (pnlVal ?? 0) < 0 && (breakdown[0].value - (pnlVal ?? 0)) >= Math.abs(breakdown[0].value) && (
              <span className="basis-full">Most of this is the cost of getting in and out (spread &amp; charges), not the market moving against you - every new spread starts below ₹0.</span>
            )}
          </div>
        )}

        {(boughtEdge !== null || planEnd) && (
          <div
            aria-label="The plan you bought"
            className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3 py-2 text-[11px] leading-snug text-emerald-950 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-100"
          >
            {boughtEdge !== null && (
              <span className="block">
                Bought for an expected <strong className="tabular-nums">+{money(boughtEdge)}</strong> after costs
                {trade.exitPlan?.holding?.label ? ` over ${trade.exitPlan.holding.label.toLowerCase()}` : planEnd ? ` by ${planEnd}` : ""} - an average, not every trade.
              </span>
            )}
            {heldFor && (
              <span className="block text-emerald-900/75 dark:text-emerald-200/75">
                Held {heldFor}
                {heldShare !== null && planEnd ? ` of a plan that runs to ${planEnd} (${Math.round(heldShare * 100)}%)` : ""}. Judge it at its target, its stop-loss
                {planEnd ? " or the plan's end" : ""} - not in the first minutes.
              </span>
            )}
          </div>
        )}

        {/* Compact Risk-to-Target Runway Bar */}
        {(stopTotal !== null || targetTotal !== null) && (
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
              <span>Risk {stopTotal !== null ? signedMoney(stopTotal) : "—"}</span>
              <span>Target {targetTotal !== null ? signedMoney(targetTotal) : "—"}</span>
            </div>
            <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-gradient-to-r from-rose-500/60 via-slate-600/40 to-emerald-500/60">
              {markerPct !== null && (
                <span
                  className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-slate-900 bg-white shadow"
                  style={{ left: `${markerPct}%` }}
                  aria-hidden
                />
              )}
            </div>
            {planProgress && (
              <span className={`text-[10.5px] font-semibold ${planProgress.tone}`}>{planProgress.text}</span>
            )}
          </div>
        )}

        {/* 2x2 Obsidian Telemetry Matrix */}
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-slate-200/85 bg-slate-50/75 px-3 py-2 dark:border-[#272c38]/90 dark:bg-[#12151c]">
            <span className="block text-[9.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Value / unit</span>
            <strong className="mt-0.5 block text-xs font-extrabold tabular-nums text-slate-900 dark:text-slate-100">
              {price(entryValue)} → {price(valueNow)}
            </strong>
          </div>

          <div className="rounded-xl border border-slate-200/85 bg-slate-50/75 px-3 py-2 dark:border-[#272c38]/90 dark:bg-[#12151c]">
            <span className="block text-[9.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Underlying</span>
            <strong className="mt-0.5 block truncate text-xs font-extrabold tabular-nums text-slate-900 dark:text-slate-100">
              {price(spotAtLock)} → {price(spotNow)}
              {spotMovePct !== null && (
                <span className={`ml-1 text-[10.5px] ${spotMovePct >= 0 ? "text-emerald-500" : "text-rose-500"}`}>
                  ({spotMovePct >= 0 ? "+" : ""}
                  {spotMovePct.toFixed(1)}%)
                </span>
              )}
            </strong>
          </div>

          <div className="rounded-xl border border-slate-200/85 bg-slate-50/75 px-3 py-2 dark:border-[#272c38]/90 dark:bg-[#12151c]">
            <span className="block text-[9.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Model fit</span>
            <strong className="mt-0.5 block text-xs font-extrabold tabular-nums text-slate-900 dark:text-slate-100">
              {fitAtLock ?? "—"} → {fitNow ?? "—"}
            </strong>
          </div>

          <div className="rounded-xl border border-slate-200/85 bg-slate-50/75 px-3 py-2 dark:border-[#272c38]/90 dark:bg-[#12151c]">
            <span className="block text-[9.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Max risk · Locked</span>
            <strong className="mt-0.5 block truncate text-xs font-extrabold tabular-nums text-slate-900 dark:text-slate-100">
              {money(maxLossTotal)} · {openLots}L
            </strong>
          </div>
        </div>
      </div>

      {/* Footer Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/85 bg-slate-50/85 px-4 py-2.5 text-[11px] dark:border-[#272c38]/90 dark:bg-[#141820]">
        <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
          <span
            className={`h-1.5 w-1.5 rounded-full ${trade.dataStale ? "bg-amber-400" : current?.marketOpen ? "bg-emerald-400" : "bg-slate-400"
              }`}
            aria-hidden
          />
          {dateTime(trade.lockedAt)} · {current && !current.marketOpen ? "Market closed" : timeAgo(trade.lastQuoteAt)}
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onExit(trade)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-700 transition-colors hover:bg-rose-500/25 dark:border-rose-500/45 dark:bg-rose-500/20 dark:text-rose-300"
          >
            <LogOut size={11} aria-hidden />
            Exit
          </button>
          <Link
            to={`/trades/${trade.id}`}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-blue-700 no-underline transition-colors hover:border-blue-300 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-blue-400 dark:hover:border-blue-400"
          >
            Details <ChevronRight size={11} aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}

/** Semicircle Holdings Risk Health Speedometer (matching Dashboard, Radar & Watchlist). */
function HoldingsHealthGauge({
  totalCount,
  attentionCount,
  profitableCount,
  brokerVerifiedCount,
}: {
  totalCount: number;
  attentionCount: number;
  profitableCount: number;
  brokerVerifiedCount: number;
}) {
  const uid = useId().replace(/:/g, "");
  const healthyCount = Math.max(0, totalCount - attentionCount);
  const healthRatio = totalCount > 0 ? healthyCount / totalCount : 1;
  const angleDeg = Math.round((healthRatio - 0.5) * 136);
  const verdict =
    totalCount === 0
      ? "Standby"
      : attentionCount === 0
        ? "All Healthy"
        : attentionCount === totalCount
          ? "Review Needed"
          : "Mixed Risk";
  const verdictColor =
    attentionCount === 0
      ? "text-emerald-600 dark:text-emerald-400"
      : attentionCount >= Math.ceil(totalCount / 2)
        ? "text-rose-600 dark:text-rose-400"
        : "text-amber-600 dark:text-amber-400";

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-300/80 bg-white p-4 shadow-sm dark:border-[#272c38]/90 dark:bg-[#171b24] dark:shadow-lg dark:shadow-black/25">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-blue-600 dark:text-blue-400">
          <ShieldCheck size={12} aria-hidden /> Position Health
        </span>
        <span className="text-[10.5px] font-bold tabular-nums text-slate-500 dark:text-slate-400">{totalCount} open</span>
      </div>

      <div className="rounded-xl border border-slate-200/80 bg-slate-50/85 px-3 py-2.5 dark:border-[#272c38] dark:bg-[#12151c]">
        <svg viewBox="0 0 220 112" className="mx-auto block w-full max-w-[205px] overflow-visible" aria-hidden>
          <defs>
            <linearGradient id={`${uid}-hold`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="48%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#10b981" />
            </linearGradient>
          </defs>
          <path d="M 28 94 A 82 82 0 0 1 192 94" fill="none" stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeWidth="11" strokeLinecap="round" />
          <path d="M 28 94 A 82 82 0 0 1 192 94" fill="none" stroke={`url(#${uid}-hold)`} strokeWidth="11" strokeLinecap="round" opacity="0.92" />
          <text x="26" y="108" fontSize="8.5" fontWeight="700" fill="#ef4444" textAnchor="middle">
            Risk
          </text>
          <text x="110" y="9" fontSize="8.5" fontWeight="700" fill="#f59e0b" textAnchor="middle">
            Watch
          </text>
          <text x="194" y="108" fontSize="8.5" fontWeight="700" fill="#10b981" textAnchor="middle">
            Clear
          </text>
          <g transform={`translate(110 94) rotate(${angleDeg})`}>
            <line x1="0" y1="0" x2="0" y2="-62" stroke="currentColor" className="text-slate-900 dark:text-slate-100" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="0" cy="-62" r="3" fill="#3b82f6" />
          </g>
          <circle cx="110" cy="94" r="6" className="fill-white stroke-slate-900 dark:fill-[#12151c] dark:stroke-slate-100" strokeWidth="2" />
        </svg>

        <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
          <strong className={`uppercase tracking-wider ${verdictColor}`}>{verdict}</strong>
          <span className="font-semibold tabular-nums text-slate-600 dark:text-slate-300">
            {brokerVerifiedCount}/{totalCount} broker-verified
          </span>
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-1.5 py-1.5 dark:border-emerald-500/25 dark:bg-emerald-500/10">
            <span className="block text-[9px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Healthy</span>
            <strong className="text-xs font-extrabold tabular-nums text-slate-900 dark:text-white">{healthyCount}</strong>
          </div>
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-1.5 py-1.5 dark:border-rose-500/25 dark:bg-rose-500/10">
            <span className="block text-[9px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">Attention</span>
            <strong className="text-xs font-extrabold tabular-nums text-slate-900 dark:text-white">{attentionCount}</strong>
          </div>
          <div className="rounded-lg border border-blue-200 bg-blue-50 px-1.5 py-1.5 dark:border-blue-500/25 dark:bg-blue-500/10">
            <span className="block text-[9px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">In Profit</span>
            <strong className="text-xs font-extrabold tabular-nums text-slate-900 dark:text-white">{profitableCount}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Positions you bought - from the Radar's Buy, or an idea you marked as
 * entered - monitored live against your own fills. Estimated money only:
 * locked ideas (simulated) never appear here.
 */
export function HoldingsPage() {
  const [searchParams] = useSearchParams();
  const { data: futuresStatus } = useGetFuturesStatusQuery();
  const futuresPaperOn = Boolean(futuresStatus?.enabled && futuresStatus.features.FUTURES_PAPER_TRADING_ENABLED);
  const tab = futuresPaperOn && searchParams.get("tab") === "futures" ? "futures" : "options";

  const { data, isLoading, isError } = useGetLockedTradesQuery(HOLDINGS_ARGS, { skipPollingIfUnfocused: true, pollingInterval: 15_000 });
  const { data: pnl } = useGetPnlDashboardQuery(undefined, { skipPollingIfUnfocused: true, pollingInterval: 30_000 });
  const [closing, setClosing] = useState<LockedTradeDto | null>(null);
  const [scope, setScope] = useState<FilterScope>("ALL");
  const [sortMode, setSortMode] = useState<SortMode>("urgency");
  const [viewMode, setViewMode] = useState<ViewMode>("bento");
  const [query, setQuery] = useState("");
  // Options | Futures toggle - shown only while futures paper trading is on; ?segment=futures opens Futures.
  const { data: futures } = useGetFuturesStatusQuery();
  const futuresOn = !!futures?.enabled && !!futures.features.FUTURES_PAPER_TRADING_ENABLED;
  const [params, setParams] = useSearchParams();
  const segment = futuresOn && params.get("segment") === "futures" ? "futures" : "options";
  const toggle = futuresOn && (
    <div className="relative z-10 inline-flex w-fit overflow-hidden rounded-full border border-slate-200 bg-white p-0.5 shadow-sm dark:border-slate-800 dark:bg-[#0b111d]" role="group" aria-label="Holdings segment">
      {(["options", "futures"] as const).map((s) => (
        <button key={s} type="button" aria-pressed={segment === s} onClick={() => setParams(s === "futures" ? { segment: "futures" } : {}, { replace: true })}
          className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${segment === s ? "bg-indigo-600 text-white dark:bg-cyan-500/20 dark:text-cyan-300" : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"}`}>
          {s === "options" ? "Options" : "Futures"}
        </button>
      ))}
    </div>
  );

  const holdings = useMemo(() => (data?.items ?? []).filter(isHolding), [data?.items]);
  const totals = holdingTotals(holdings);

  const attentionCount = useMemo(() => holdings.filter(isActionNeeded).length, [holdings]);
  const healthyCount = holdings.length - attentionCount;
  const winnersCount = useMemo(() => holdings.filter((t) => (rulesPnl(t) ?? 0) > 0).length, [holdings]);
  const verifiedCount = useMemo(() => holdings.filter((t) => t.verification === "BROKER_MATCHED").length, [holdings]);
  const totalOpenLots = useMemo(() => holdings.reduce((acc, t) => acc + Math.max(0, t.lots - t.exitedLots), 0), [holdings]);

  const visibleHoldings = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = holdings.filter((t) => {
      if (scope === "ATTENTION" && !isActionNeeded(t)) return false;
      if (scope === "HEALTHY" && isActionNeeded(t)) return false;
      if (scope === "PROFIT" && (rulesPnl(t) ?? 0) <= 0) return false;
      if (q && !t.underlyingSymbol.toLowerCase().includes(q) && !t.strategy.toLowerCase().includes(q)) return false;
      return true;
    });
    if (sortMode === "urgency") return filtered;
    const copy = [...filtered];
    if (sortMode === "pnl_asc") return copy.sort((a, b) => (rulesPnl(a) ?? 0) - (rulesPnl(b) ?? 0));
    if (sortMode === "pnl_desc") return copy.sort((a, b) => (rulesPnl(b) ?? 0) - (rulesPnl(a) ?? 0));
    return copy.sort((a, b) => (a.current?.hoursToExpiry ?? 9999) - (b.current?.hoursToExpiry ?? 9999));
  }, [holdings, scope, sortMode, query]);

  const todayIst = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Kolkata",
  })
    .format(new Date())
    .toUpperCase();

  if (segment === "futures") {
    return (
      <div data-dashboard-themed="true" className="holdings-page min-h-[calc(100vh-40px)] bg-[#f3f6fb] text-slate-900 transition-colors dark:bg-[#060911] dark:text-slate-100">
        <div className="holdings-page-content page relative flex flex-col gap-5 pt-4 pb-10">
          <header className="relative z-10 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="m-0 text-2xl font-bold">Current holdings</h1>
              <p className="m-0 mt-1 text-sm text-slate-500 dark:text-slate-400">Your futures positions and orders, tracked live against their stop-loss and target.</p>
            </div>
            <Link to="/futures/radar" className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-600 bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white no-underline transition-colors hover:bg-indigo-700 dark:border-cyan-400/60 dark:bg-cyan-500/15 dark:text-cyan-300 dark:hover:bg-cyan-500/25">
              <ShoppingCart size={13} aria-hidden /> Trade from the Futures Radar
            </Link>
          </header>
          {toggle}
          <FuturesHoldings />
        </div>
      </div>
    );
  }

  return (
    <div
      data-dashboard-themed="true"
      className="holdings-page min-h-[calc(100vh-40px)] flex flex-col justify-between bg-[#eaeff7] text-slate-900 transition-colors dark:bg-[#0f1115] dark:text-slate-100"
    >
      <div>
        {/* Zone 0: Full-Bleed Top Live Telemetry Ribbon */}
        <div className="border-b border-slate-200/90 bg-white px-4 py-2 text-[0.65rem] font-medium text-slate-500 sm:px-6 dark:border-[#272c38]/80 dark:bg-[#141820] dark:text-slate-400">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                <Radio size={11} className="animate-pulse" aria-hidden />
                Active Portfolio Positions · Live Exit &amp; Risk Monitor
              </span>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden>
                |
              </span>
              <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-[0.12em]">
                <Clock size={11} className="text-blue-600 dark:text-blue-400" aria-hidden />
                {todayIst}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {data?.monitor.lastPassAt && (
                <span className="hidden text-[10.5px] font-semibold sm:inline dark:text-slate-400">
                  Last pass {timeAgo(data.monitor.lastPassAt)}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[0.6rem] font-extrabold uppercase tracking-wider text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-400/15 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden />
                {totals.atClose ? "At Close" : "Live Fills"}
              </span>
            </div>
          </div>
        </div>

        {/* Main Workspace Container matching Dashboard & Radar */}
        <div className="holdings-page-content page relative flex flex-col gap-5 pt-4 pb-10">
          {/* Ambient Top Radial Glow */}
          <div
            className="pointer-events-none absolute -inset-x-6 -top-4 h-[360px] bg-transparent"
            aria-hidden
          />

          {/* Zone 1: Command Header */}
          <header className="relative z-10 flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-blue-600 dark:text-blue-400">
                <Briefcase size={12} aria-hidden />
                Position Management · Open Fills
              </div>
              <h1 className="m-0 mt-1 text-xl font-extrabold tracking-tight text-slate-950 sm:text-[1.75rem] dark:text-white">
                Current holdings
              </h1>
              <p className="m-0 mt-1 text-xs leading-relaxed text-slate-600 sm:text-[0.82rem] dark:text-slate-400">
                Live tracking of your open positions. Get instant alerts when a position hits its target, stop loss, or approaches expiry.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/pnl"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 no-underline shadow-sm transition-colors hover:bg-slate-50 dark:border-[#272c38] dark:bg-[#171b24] dark:text-slate-200 dark:hover:border-[#363d4d]"
              >
                <Wallet size={13} aria-hidden />
                P&amp;L Ledger
              </Link>
              <Link
                to="/eod-report"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 no-underline shadow-sm transition-colors hover:bg-slate-50 dark:border-[#272c38] dark:bg-[#171b24] dark:text-slate-200 dark:hover:border-[#363d4d]"
              >
                <CalendarDays size={13} aria-hidden />
                Day report
              </Link>
              <Link
                to="/radar"
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-600 bg-blue-600 px-3.5 py-2 text-xs font-bold text-white no-underline transition-colors hover:bg-blue-700 dark:border-blue-400/60 dark:bg-blue-500/15 dark:text-blue-400 dark:hover:bg-blue-500/25"
              >
                <ShoppingCart size={13} aria-hidden />
                Buy from the Radar
              </Link>
            </div>
          </header>
          {toggle}

          {tab === "futures" ? (
            <div className="relative z-10">
              <FuturesHoldings />
            </div>
          ) : (
            <>
              {/* Zone 1B: 4-Card KPI Telemetry Strip */}
              {totals.count > 0 && (
                <section className="holdings-summary relative z-10 grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4" aria-label="Holdings summary">
                  <div className="relative flex flex-col justify-between overflow-hidden rounded-[16px] border border-slate-300/80 bg-white p-4 shadow-sm dark:border-[#272c38]/90 dark:bg-[#171b24] dark:bg-transparent">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600 ring-1 ring-blue-200 dark:bg-blue-500/15 dark:text-blue-400 dark:ring-blue-500/30">
                          <Layers size={13} aria-hidden />
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Open positions</span>
                      </div>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${totals.attention
                            ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300"
                            : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300"
                          }`}
                      >
                        {totals.attention ? "Action Queue" : "Healthy"}
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-end justify-between gap-3">
                      <strong className={`text-2xl font-extrabold tracking-tight tabular-nums ${totals.attention ? "text-rose-600 dark:text-rose-400" : "text-slate-900 dark:text-white"}`}>
                        {String(totals.count)}
                      </strong>
                      <svg viewBox="0 0 56 22" className="h-5 w-14 shrink-0 overflow-visible" aria-hidden>
                        <path d="M0,15 L14,11 L28,13 L42,8 L56,6" fill="none" stroke="#2962ff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </div>
                    <span className="mt-2 block text-[11px] text-slate-500 dark:text-slate-400">
                      {totals.attention ? `${totals.attention} need${totals.attention === 1 ? "s" : ""} attention` : "nothing needs you now"}
                    </span>
                  </div>

                  <div className="relative flex flex-col justify-between overflow-hidden rounded-[16px] border border-slate-300/80 bg-white p-4 shadow-sm dark:border-[#272c38]/90 dark:bg-[#171b24] dark:bg-transparent">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30">
                          <Activity size={13} aria-hidden />
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {totals.atClose ? "P&L at last close (estimated)" : "P&L now (estimated)"}
                        </span>
                      </div>
                      <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-300">
                        {totals.atClose ? "Close Mark" : "Bid / Ask"}
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-end justify-between gap-3">
                      <strong
                        className={`text-2xl font-extrabold tracking-tight tabular-nums ${totals.pnl === null
                            ? "text-slate-400"
                            : totals.entryOnly
                              ? "text-slate-600 dark:text-slate-300"
                              : totals.pnl >= 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                          }`}
                      >
                        {totals.pnl === null ? "—" : signedMoney(totals.pnl)}
                      </strong>
                      <svg viewBox="0 0 56 22" className="h-5 w-14 shrink-0 overflow-visible" aria-hidden>
                        <path
                          d={totals.pnl !== null && totals.pnl >= 0 ? "M0,17 L14,13 L28,11 L42,6 L56,4" : "M0,6 L14,9 L28,13 L42,15 L56,18"}
                          fill="none"
                          stroke={totals.entryOnly ? "#94a3b8" : totals.pnl !== null && totals.pnl >= 0 ? "#10b981" : "#f43f5e"}
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                    <span className="mt-2 block text-[11px] text-slate-500 dark:text-slate-400">
                      {totals.unpriced
                        ? `${totals.unpriced} without fresh prices - not in the total`
                        : totals.atClose
                          ? "market closed - re-valued at the open"
                          : totals.entryOnly
                            ? "entry cost (spread & charges) - the market hasn't moved against you"
                            : "if closed now, after spread & charges"}
                    </span>
                  </div>

                  <div className="relative flex flex-col justify-between overflow-hidden rounded-[16px] border border-slate-300/80 bg-white p-4 shadow-sm dark:border-[#272c38]/90 dark:bg-[#171b24] dark:bg-transparent">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-50 text-amber-600 ring-1 ring-amber-200 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-500/30">
                          <Wallet size={13} aria-hidden />
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Premium paid / received
                        </span>
                      </div>
                      <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold tabular-nums text-blue-700 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-300">
                        {totalOpenLots} lot{totalOpenLots === 1 ? "" : "s"}
                      </span>
                    </div>
                    <strong className="mt-2.5 block text-xl font-extrabold tracking-tight tabular-nums text-slate-900 dark:text-white">
                      {money(totals.paid)} / {money(totals.received)}
                    </strong>
                    <span className="mt-2 block text-[11px] text-slate-500 dark:text-slate-400">on the lots still open</span>
                  </div>

                  <div className="relative flex flex-col justify-between overflow-hidden rounded-[16px] border border-slate-300/80 bg-white p-4 shadow-sm dark:border-[#272c38]/90 dark:bg-[#171b24] dark:bg-transparent">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30">
                          <TrendingUp size={13} aria-hidden />
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Realized so far
                        </span>
                      </div>
                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300">
                        Booked P&amp;L
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-end justify-between gap-3">
                      <strong
                        className={`text-2xl font-extrabold tracking-tight tabular-nums ${!pnl
                            ? "text-slate-400"
                            : pnl.realized.total >= 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                          }`}
                      >
                        {pnl ? signedMoney(pnl.realized.total) : "—"}
                      </strong>
                      <svg viewBox="0 0 56 22" className="h-5 w-14 shrink-0 overflow-visible" aria-hidden>
                        <path d="M0,14 L14,12 L28,15 L42,9 L56,6" fill="none" stroke="#10b981" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </div>
                    <span className="mt-2 block text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      {totals.maxLoss === null ? "max loss: one position is uncapped" : `max loss open ${money(totals.maxLoss)}`}
                    </span>
                  </div>
                </section>
              )}

              {data?.serverOutdated && (
                <p className="relative z-10 m-0 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-medium text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-300" role="alert">
                  The server is running an older backend - holdings can&apos;t be tracked until it is updated.
                </p>
              )}
              {isLoading && <p className="relative z-10 text-sm text-slate-500 dark:text-slate-400">Loading holdings…</p>}
              {isError && (
                <p className="relative z-10 text-sm font-medium text-rose-600 dark:text-rose-400" role="alert">
                  Could not load holdings. Retrying automatically.
                </p>
              )}

              {!isLoading && !isError && !data?.serverOutdated && holdings.length === 0 && (
                <div className="relative z-10 rounded-2xl border border-slate-300/80 bg-white p-10 text-center shadow-sm dark:border-[#272c38]/90 dark:bg-[#171b24]">
                  <Briefcase size={24} className="mx-auto text-slate-400 dark:text-slate-500" aria-hidden />
                  <p className="mt-2.5 text-sm font-bold text-slate-800 dark:text-slate-200">No holdings yet.</p>
                  <p className="mx-auto mt-1 max-w-lg text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    On the{" "}
                    <Link className="font-semibold text-blue-600 hover:underline dark:text-blue-400" to="/radar">
                      Radar
                    </Link>
                    , press the cart on a setup once you&apos;ve bought it in your broker - at the current price or the price you got. A locked idea can be marked as bought from its page.
                  </p>
                </div>
              )}

              {/* Zone 2 + 3: 2-Column Bento Cockpit + Sticky Holdings Intelligence Rail */}
              {holdings.length > 0 && (
                <div className="relative z-10 grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
                  {/* Left Primary Holdings Workbench */}
                  <div className="flex min-w-0 flex-col gap-4">
                    {/* Clean Filter, Sort & View Deck (Zero cropped dropdown!) */}
                    <div className="holdings-workbench flex flex-col gap-3 rounded-2xl border border-slate-300/80 bg-white p-3.5 shadow-sm dark:border-[#272c38]/90 dark:bg-[#171b24]">
                      <div className="holdings-filter-top flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(
                            [
                              { id: "ALL", label: `All open (${holdings.length})` },
                              { id: "ATTENTION", label: `Action needed (${attentionCount})` },
                              { id: "HEALTHY", label: `Healthy (${healthyCount})` },
                              { id: "PROFIT", label: `In profit (${winnersCount})` },
                            ] as const
                          ).map((pill) => (
                            <button
                              key={pill.id}
                              type="button"
                              onClick={() => setScope(pill.id)}
                              className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] font-bold transition-colors ${scope === pill.id
                                  ? "border-blue-600 bg-blue-600 text-white dark:border-blue-400/70 dark:bg-blue-500/15 dark:text-blue-400"
                                  : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-400 dark:hover:text-slate-200"
                                }`}
                            >
                              {pill.label}
                            </button>
                          ))}
                        </div>

                        <div className="holdings-filter-tools flex items-center gap-2">
                          <label className="relative flex items-center">
                            <Search size={12} className="pointer-events-none absolute left-2.5 text-slate-400 dark:text-slate-500" aria-hidden />
                            <input
                              type="search"
                              value={query}
                              onChange={(e) => setQuery(e.target.value)}
                              placeholder="Filter symbol…"
                              aria-label="Filter holdings by symbol"
                              className="h-8 w-36 rounded-lg border border-slate-200 bg-slate-50 pl-7 pr-2 text-xs leading-normal text-slate-900 outline-none focus:border-blue-500 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500/60"
                            />
                          </label>

                          <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-[#272c38] dark:bg-[#12151c]">
                            <button
                              type="button"
                              onClick={() => setViewMode("bento")}
                              aria-pressed={viewMode === "bento"}
                              title="Compact Bento cards"
                              className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold transition-colors ${viewMode === "bento"
                                  ? "bg-white text-blue-700 shadow-sm dark:bg-[#171b24] dark:text-blue-400"
                                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                                }`}
                            >
                              <LayoutGrid size={12} aria-hidden /> Bento
                            </button>
                            <button
                              type="button"
                              onClick={() => setViewMode("detailed")}
                              aria-pressed={viewMode === "detailed"}
                              title="Detailed monitor cards"
                              className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold transition-colors ${viewMode === "detailed"
                                  ? "bg-white text-blue-700 shadow-sm dark:bg-[#171b24] dark:text-blue-400"
                                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                                }`}
                            >
                              <List size={12} aria-hidden /> Detailed
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Clean Pill Sort Strip */}
                      <div className="holdings-sort-strip flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5 text-[11px] dark:border-[#272c38]/80">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="mr-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Sort by</span>
                          {(
                            [
                              ["urgency", "Urgency"],
                              ["pnl_asc", "Worst P&L"],
                              ["pnl_desc", "Best P&L"],
                              ["expiry", "Nearest expiry"],
                            ] as const
                          ).map(([mode, lbl]) => (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => setSortMode(mode)}
                              className={`cursor-pointer rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors ${sortMode === mode
                                  ? "border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-500/45 dark:bg-blue-500/15 dark:text-blue-400"
                                  : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                                }`}
                            >
                              {lbl}
                            </button>
                          ))}
                        </div>
                        <span className="tabular-nums text-slate-500 dark:text-slate-400">
                          Showing {visibleHoldings.length} of {holdings.length}
                        </span>
                      </div>
                    </div>

                    {/* Holdings Cards Grid / Detailed List */}
                    {visibleHoldings.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500 dark:border-[#272c38] dark:bg-[#171b24] dark:text-slate-400">
                        No open positions match your current filter.{" "}
                        <button
                          type="button"
                          onClick={() => {
                            setScope("ALL");
                            setQuery("");
                          }}
                          className="cursor-pointer font-semibold text-blue-600 underline dark:text-blue-400"
                        >
                          Reset filters
                        </button>
                      </div>
                    ) : viewMode === "detailed" ? (
                      <div className="flex flex-col gap-4">
                        {visibleHoldings.map((trade) => (
                          <LockedTradeCard
                            key={trade.id}
                            trade={trade}
                            actions={
                              <button type="button" className="card-action card-action-close" onClick={() => setClosing(trade)}>
                                <LogOut size={12} aria-hidden /> Exit
                              </button>
                            }
                          />
                        ))}
                      </div>
                    ) : (
                      <div className={`grid grid-cols-1 gap-4 ${visibleHoldings.length > 1 ? "md:grid-cols-2" : ""}`}>
                        {visibleHoldings.map((trade) => (
                          <HoldingBentoCard key={trade.id} trade={trade} onExit={setClosing} />
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Right Sticky Holdings Intelligence Rail */}
                  <aside className="flex min-w-0 flex-col gap-3.5 xl:sticky xl:top-12 xl:max-h-[calc(100vh-3.75rem)] xl:overflow-y-auto xl:pr-0.5 [scrollbar-width:thin]">
                    <div className="flex items-center justify-between gap-2 px-1">
                      <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-blue-600 dark:text-blue-400">
                        Holdings Intelligence
                      </span>
                      <span className="text-[11px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                        {totalOpenLots} active lot{totalOpenLots === 1 ? "" : "s"}
                      </span>
                    </div>

                    <HoldingsHealthGauge
                      totalCount={holdings.length}
                      attentionCount={attentionCount}
                      profitableCount={winnersCount}
                      brokerVerifiedCount={verifiedCount}
                    />

                    {/* Risk & Exposure Mix Card */}
                    <div className="rounded-2xl border border-slate-300/80 bg-white p-4 shadow-sm dark:border-[#272c38]/90 dark:bg-[#171b24]">
                      <div className="mb-2.5 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                          <AlertTriangle size={11} className="text-amber-700 dark:text-amber-400" aria-hidden /> Risk &amp; Margin Mix
                        </span>
                        <Link to="/portfolio" className="text-[11px] font-semibold text-blue-600 no-underline hover:underline dark:text-blue-400">
                          Broker sync →
                        </Link>
                      </div>

                      <dl className="m-0 flex flex-col gap-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/75 px-3 py-2 dark:border-[#272c38] dark:bg-[#12151c]">
                          <dt className="text-slate-500 dark:text-slate-400">Max open loss</dt>
                          <dd className="m-0 font-extrabold tabular-nums text-rose-600 dark:text-rose-400">
                            {totals.maxLoss === null ? "Uncapped" : money(totals.maxLoss)}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/75 px-3 py-2 dark:border-[#272c38] dark:bg-[#12151c]">
                          <dt className="text-slate-500 dark:text-slate-400">Debit / Credit</dt>
                          <dd className="m-0 font-bold tabular-nums text-slate-800 dark:text-slate-200">
                            {money(totals.paid)} / {money(totals.received)}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/75 px-3 py-2 dark:border-[#272c38] dark:bg-[#12151c]">
                          <dt className="text-slate-500 dark:text-slate-400">Monitor pass</dt>
                          <dd className="m-0 font-bold tabular-nums text-slate-800 dark:text-blue-400">
                            {data?.monitor.lastPassAt ? timeAgo(data.monitor.lastPassAt) : "Scheduled"}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </aside>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Zone 4: Terminal Footer */}
      <footer className="border-t border-slate-200 bg-white px-4 py-3 text-[11px] text-slate-500 sm:px-6 dark:border-[#272c38]/80 dark:bg-[#141820] dark:text-slate-400">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
          <span>
            Estimated = valued at bid/ask now against recorded fills, after charges where shown. Your broker&apos;s live positions are on{" "}
            <Link className="font-semibold text-blue-600 hover:underline dark:text-blue-400" to="/portfolio">
              Portfolio
            </Link>
            .
          </span>
          <span className="font-semibold uppercase tracking-wider">ALL TIMES IN IST · LIVE FILL MONITOR</span>
        </div>
      </footer>

      {closing && <CloseTradeDialog trade={closing} onClose={() => setClosing(null)} />}
    </div>
  );
}
