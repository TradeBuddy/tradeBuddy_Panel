import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  LayoutGrid,
  SlidersHorizontal,
  Table2,
} from "lucide-react";
import { Link } from "react-router-dom";
import { ColumnPicker, useHiddenColumns } from "./ColumnPicker";
import { SignalPayoffGraph } from "./SignalPayoffGraph";
import {
  useGetPastOpportunitiesQuery,
  type PastOpportunitiesQuery,
} from "../../api/radarApi";
import type {
  PastCategory,
  PastLegDto,
  SignalHistoryItemDto,
} from "../../api/types";
import {
  LEAN_LABEL,
  daysLeft,
  inr,
  istDate,
  istTime,
  leanOf,
  premiumText,
  rewardRatio,
  theoreticalMax,
} from "./radarView";
import { RADAR_STOCKS_PATH } from "./StockSelector";
import { useAppSelector } from "../../app/hooks";
import { useAppTheme } from "../theme/ThemeProvider";
import { strategiesUpToRisk } from "../../utils/risk";
import type { LocalSettingsState } from "../settings/localSettingsSlice";

export const PAST_CATEGORY_LABEL: Record<PastCategory, string> = {
  COMPLETED: "Completed",
  EXPIRED: "Expired",
  INVALIDATED: "Invalidated",
  REPLACED: "Replaced",
  NO_LONGER_SUITABLE: "No longer suitable",
};

const CATEGORY_HELP: Record<PastCategory, string> = {
  COMPLETED: "Ran to expiry and its paper result is settled",
  EXPIRED: "Reached expiry - paper result not settled yet",
  INVALIDATED: "The price broke its invalidation level",
  REPLACED: "New strikes replaced it (a new version of the setup)",
  NO_LONGER_SUITABLE: "Stopped qualifying - market, data or risk changed",
};

const CATEGORY_TOP_BAR: Record<PastCategory | "DEFAULT", string> = {
  COMPLETED: "bg-gradient-to-r from-emerald-500 via-blue-400 to-blue-500",
  REPLACED: "bg-gradient-to-r from-blue-400 via-sky-500 to-blue-500",
  INVALIDATED: "bg-gradient-to-r from-rose-500 via-amber-400 to-transparent",
  EXPIRED: "bg-gradient-to-r from-amber-400 via-orange-400 to-transparent",
  NO_LONGER_SUITABLE:
    "bg-gradient-to-r from-amber-500/80 via-slate-500 to-transparent",
  DEFAULT: "bg-gradient-to-r from-slate-500 to-transparent",
};

const CATEGORY_BADGE_DARK: Record<PastCategory | "DEFAULT", string> = {
  COMPLETED: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
  REPLACED: "border-blue-500/35 bg-blue-500/15 text-blue-400",
  INVALIDATED: "border-rose-500/35 bg-rose-500/15 text-rose-300",
  EXPIRED: "border-amber-500/35 bg-amber-500/15 text-amber-300",
  NO_LONGER_SUITABLE: "border-amber-500/30 bg-amber-500/12 text-amber-200",
  DEFAULT: "border-[#363d4d] bg-slate-800/80 text-slate-300",
};

const CATEGORY_BADGE_LIGHT: Record<PastCategory | "DEFAULT", string> = {
  COMPLETED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  REPLACED: "border-blue-200 bg-blue-50 text-blue-800",
  INVALIDATED: "border-rose-200 bg-rose-50 text-rose-700",
  EXPIRED: "border-amber-200 bg-amber-50 text-amber-800",
  NO_LONGER_SUITABLE: "border-amber-200 bg-amber-50/90 text-amber-800",
  DEFAULT: "border-slate-200 bg-slate-100 text-slate-700",
};

const CATEGORIES = Object.keys(PAST_CATEGORY_LABEL) as PastCategory[];
const PAGE_SIZES = [10, 25, 50, 100] as const;
const label = (value: string) =>
  value
    .split("_")
    .map((word) => word[0] + word.slice(1).toLowerCase())
    .join(" ");
const when = (iso: string) => `${istDate(iso)}, ${istTime(iso)}`;
const todayIst = () =>
  new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const daysAgoIst = (days: number) =>
  new Date(Date.now() + 330 * 60_000 - days * 86_400_000)
    .toISOString()
    .slice(0, 10);
const DEFAULT_PAGE_SIZE: PastOpportunitiesQuery["pageSize"] = 25;

/**
 * What the Past tab asks for when it opens - today's date (IST), newest first, page 1. Anything showing a past count
 * (the Radar's overview card) uses exactly this, so it shares the tab's cached request instead of adding one.
 */
export function defaultPastQuery(
  symbols: string[] | null,
  settings: RadarBaseline,
): PastOpportunitiesQuery {
  return {
    symbols: symbols ?? undefined,
    ...pastBaseline(settings, symbols),
    from: todayIst(),
    to: todayIst(),
    sort: "NEWEST",
    page: 1,
    pageSize: DEFAULT_PAGE_SIZE,
  };
}

type RadarBaseline = Pick<
  LocalSettingsState,
  "minConfidence" | "maxRisk" | "preferredMarkets"
>;
const ALL_MARKETS = 5;

/**
 * The same baseline the Current table applies (Configurations: minimum model fit, maximum risk, preferred markets), as
 * request filters - so Past counts only what this viewer's Radar would have shown, not every setup the scan saw.
 */
export function pastBaseline(
  settings: RadarBaseline,
  symbols: string[] | null,
): Pick<PastOpportunitiesQuery, "minFit" | "strategies" | "markets"> {
  // Stocks the viewer picked always count - preferred markets only narrow "All tracked stocks" (same as the Current table).
  const markets =
    symbols === null &&
    settings.preferredMarkets.length > 0 &&
    settings.preferredMarkets.length < ALL_MARKETS
      ? [...settings.preferredMarkets].sort()
      : undefined;
  return {
    ...(settings.minConfidence > 0 ? { minFit: settings.minConfidence } : {}),
    ...(strategiesUpToRisk(settings.maxRisk)
      ? { strategies: strategiesUpToRisk(settings.maxRisk)! }
      : {}),
    ...(markets ? { markets } : {}),
  };
}

interface PastColumnMeta {
  id: string;
  label: string;
  fixed?: boolean;
}

const PAST_COLUMNS: PastColumnMeta[] = [
  { id: "stock", label: "Stock", fixed: true },
  { id: "strategy", label: "Strategy" },
  { id: "verdict", label: "Model fit at detection" },
  { id: "reward", label: "Risk → reward" },
  { id: "maxLoss", label: "Max loss / lot" },
  { id: "expected", label: "Expected profit / lot" },
  { id: "chance", label: "Chance" },
  { id: "expiry", label: "Expiry" },
  { id: "detected", label: "First / last detected" },
  { id: "status", label: "Status" },
  { id: "outcome", label: "Outcome" },
  { id: "reason", label: "Why it ended" },
  { id: "details", label: "Details", fixed: true },
];
const COLUMNS_KEY = "tradebuddy.radar.past.hiddenColumns";

const legSummary = (leg: PastLegDto) =>
  `${leg.action === "SELL" ? "Sell" : "Buy"} ${
    leg.optionType === "EQ" ? "shares" : `${leg.strike} ${leg.optionType}`
  }${leg.price !== null ? ` @ ${leg.price.toFixed(2)}` : ""}`;

function OutcomePill({
  item,
  dark,
}: {
  item: SignalHistoryItemDto;
  dark: boolean;
}): ReactNode {
  if (item.outcome === "PENDING" || item.pnl === null) {
    return (
      <span
        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[0.62rem] font-semibold ${
          dark
            ? "border-[#272c38] bg-[#12151c] text-slate-400"
            : "border-slate-200 bg-slate-100 text-slate-600"
        }`}
        title="Not settled yet - results settle at the setup's expiry"
      >
        Not settled
      </span>
    );
  }
  const positive = item.pnl > 0;
  const negative = item.pnl < 0;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[0.64rem] font-bold tabular-nums ${
        positive
          ? dark
            ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
            : "border-emerald-200 bg-emerald-50 text-emerald-700"
          : negative
            ? dark
              ? "border-rose-500/30 bg-rose-500/15 text-rose-300"
              : "border-rose-200 bg-rose-50 text-rose-700"
            : dark
              ? "border-[#363d4d] bg-slate-800 text-slate-200"
              : "border-slate-200 bg-slate-100 text-slate-700"
      }`}
      title="Paper result: 1 lot held to expiry, before charges - not a live trade"
    >
      <span>
        {positive ? "+" : ""}
        {inr(item.pnl)}
      </span>
      <span className="opacity-75">· {label(item.outcome)} paper</span>
    </span>
  );
}

function PastFitBadge({ modelFit, dark }: { modelFit: number; dark: boolean }) {
  const strong = modelFit >= 75;
  const good = modelFit >= 55 && modelFit < 75;
  const cls = strong
    ? dark
      ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
      : "border-emerald-300 bg-emerald-100 text-emerald-800"
    : good
      ? dark
        ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
        : "border-emerald-200 bg-emerald-50 text-emerald-700"
      : dark
        ? "border-rose-500/45 bg-rose-500/15 text-rose-300"
        : "border-rose-200 bg-rose-50 text-rose-700";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.58rem] font-extrabold ${cls}`}
    >
      <i className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {strong ? "Strong Fit" : good ? "Good Fit" : "Weak Fit"} ·{" "}
      {Math.round(modelFit)}
    </span>
  );
}

function PastHistoryCard({
  item,
  shows,
  dark,
}: {
  item: SignalHistoryItemDto;
  shows: (id: string) => boolean;
  dark: boolean;
}) {
  const lean = leanOf(item.strategy);
  const ratio = rewardRatio(item);
  const expiryDays = daysLeft(item.expiry, Date.parse(item.firstSeenAt));
  const detail = `/opportunity/${item.symbol}/${item.strategy}`;
  const catKey: PastCategory | "DEFAULT" = item.category ?? "DEFAULT";
  const badgeTone = dark
    ? CATEGORY_BADGE_DARK[catKey]
    : CATEGORY_BADGE_LIGHT[catKey];
  const tileBase = dark
    ? "rounded-xl border border-[#272c38]/90 bg-[#12151c] px-2.5 py-2"
    : "rounded-xl border border-slate-200/90 bg-slate-50/80 px-2.5 py-2";

  const showPods =
    shows("verdict") ||
    shows("reward") ||
    shows("maxLoss") ||
    shows("expected") ||
    shows("chance") ||
    shows("expiry");

  return (
    <article
      className={`group relative flex h-full flex-col justify-between overflow-hidden rounded-[16px] border transition-all hover:-translate-y-px ${
        dark
          ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_12px_28px_-14px_rgba(0,0,0,0.9)] hover:border-[#363d4d]"
          : "border-slate-300/80 bg-white shadow-[0_1px_2px_rgba(9,14,26,0.04),0_12px_28px_-14px_rgba(15,23,42,0.1)] hover:border-blue-300/90"
      }`}
    >
      <div
        className={`h-[3px] w-full shrink-0 ${CATEGORY_TOP_BAR[catKey]}`}
        aria-hidden
      />

      <div className="flex flex-1 flex-col justify-between gap-2.5 p-3.5">
        {/* Top Header: Identity + Category Status + Details Link */}
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={`inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] border text-[0.72rem] font-extrabold ${
                dark
                  ? "border-blue-500/35 bg-blue-500/15 text-blue-400"
                  : "border-blue-200 bg-blue-50 text-blue-700"
              }`}
            >
              {item.symbol.slice(0, 2)}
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
                  {item.symbol}
                </Link>
                {item.version > 1 && (
                  <span
                    className={`rounded-md border px-1.5 py-0.5 text-[0.58rem] font-bold tabular-nums ${
                      dark
                        ? "border-[#363d4d] bg-slate-800/80 text-slate-300"
                        : "border-slate-200 bg-slate-100 text-slate-600"
                    }`}
                  >
                    v{item.version}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[0.63rem]">
                <span
                  className={`font-bold ${
                    lean === "BULLISH"
                      ? "text-emerald-400"
                      : lean === "BEARISH"
                        ? "text-rose-400"
                        : dark
                          ? "text-slate-400"
                          : "text-slate-500"
                  }`}
                >
                  {LEAN_LABEL[lean]} view
                </span>
                {item.spotAtDetection ? (
                  <span
                    className={`tabular-nums ${dark ? "text-slate-400" : "text-slate-500"}`}
                    title="The underlying's price when the setup was detected"
                  >
                    · Spot {item.spotAtDetection.toLocaleString("en-IN")}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PastFitBadge modelFit={item.modelFit} dark={dark} />
            {shows("status") && (
              <div className="flex flex-col items-end gap-0.5">
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[0.62rem] font-bold ${badgeTone}`}
                  title={
                    item.category ? CATEGORY_HELP[item.category] : undefined
                  }
                >
                  <i
                    className="h-1.5 w-1.5 rounded-full bg-current"
                    aria-hidden
                  />
                  {item.category ? PAST_CATEGORY_LABEL[item.category] : "Ended"}
                </span>
                {item.endedAt && (
                  <span
                    className={`text-[0.58rem] tabular-nums ${dark ? "text-slate-400" : "text-slate-500"}`}
                  >
                    {when(item.endedAt)}
                  </span>
                )}
              </div>
            )}

            <Link
              className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border transition-colors ${
                dark
                  ? "border-[#272c38] bg-[#12151c] text-slate-300 hover:border-blue-400/60 hover:text-blue-400"
                  : "border-slate-200 bg-slate-50 text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
              }`}
              to={detail}
              aria-label={`View ${item.symbol} ${item.strategyLabel} details`}
              title="Details - the setup as the radar reads it now"
            >
              <ArrowUpRight size={15} />
            </Link>
          </div>
        </div>

        {/* Visual Payoff & Buy/Sell Signal Graph */}
        <SignalPayoffGraph
          strategy={item.strategy}
          lean={lean}
          legs={(item.legs ?? []).map((leg) => ({
            action: leg.action,
            optionType: leg.optionType,
            strike: leg.strike ?? undefined,
          }))}
          maxProfit={item.maxProfit}
          maxLoss={item.maxLoss}
          netPremium={item.netPremium}
          chancePct={item.probabilityOfProfit}
          breakevens={item.breakevens}
          statusTone={
            catKey === "COMPLETED"
              ? "ready"
              : catKey === "INVALIDATED"
                ? "weak"
                : "watch"
          }
          dark={dark}
          compact
        />

        {/* Strategy & Detected Legs Sub-bar */}
        {shows("strategy") && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
              dark
                ? "border-[#272c38]/90 bg-[#12151c]"
                : "border-slate-200/90 bg-slate-50/75"
            }`}
          >
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <strong
                className={`text-[0.8rem] font-extrabold ${dark ? "text-slate-100" : "text-slate-900"}`}
              >
                {item.strategyLabel}
              </strong>
              {item.legs && item.legs.length > 0 && (
                <span
                  className="inline-flex flex-wrap items-center gap-1"
                  title="Legs and per-unit prices when detected"
                >
                  {item.legs.map((leg, i) => (
                    <span
                      key={i}
                      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[0.62rem] font-semibold ${
                        dark
                          ? "border-[#272c38] bg-[#171b24] text-slate-200"
                          : "border-slate-200 bg-white text-slate-800"
                      }`}
                    >
                      <span
                        className={`rounded px-1 text-[0.52rem] font-extrabold ${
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
                        {legSummary(leg).replace(/^(Buy|Sell)\s+/, "")}
                      </span>
                    </span>
                  ))}
                </span>
              )}
            </div>
            <span
              className={`text-[0.63rem] font-medium tabular-nums ${dark ? "text-slate-400" : "text-slate-500"}`}
            >
              {premiumText(item.netPremium)} per lot
            </span>
          </div>
        )}

        {/* 3x2 Detection Snapshot Bento Pods */}
        {showPods && (
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {shows("verdict") && (
              <div className={tileBase}>
                <span className="block text-[0.54rem] font-extrabold uppercase tracking-wider text-slate-400">
                  Model fit at detection
                </span>
                <strong
                  className={`mt-0.5 block text-[0.84rem] font-extrabold tabular-nums ${dark ? "text-blue-400" : "text-blue-700"}`}
                  title="How well the strategy suited the market then - a ranking, not a probability"
                >
                  Fit {Math.round(item.modelFit)}
                </strong>
                {item.market ? (
                  <span
                    className={`block truncate text-[0.58rem] ${dark ? "text-slate-400" : "text-slate-500"}`}
                    title="The market read when detected"
                  >
                    {label(item.market.condition)}
                    {item.market.sentiment
                      ? ` · ${label(item.market.sentiment)}`
                      : ""}
                  </span>
                ) : item.eventName ? (
                  <span className="block truncate text-[0.58rem] text-amber-400">
                    {item.eventName}
                  </span>
                ) : null}
                {item.market && item.eventName && (
                  <span
                    className="block truncate text-[0.56rem] font-medium text-amber-400"
                    title={item.eventName}
                  >
                    Event: {item.eventName}
                  </span>
                )}
              </div>
            )}

            {shows("reward") && (
              <div className={tileBase}>
                <span className="block text-[0.54rem] font-extrabold uppercase tracking-wider text-slate-400">
                  Risk → reward
                </span>
                <strong
                  className={`mt-0.5 block text-[0.84rem] font-extrabold tabular-nums ${dark ? "text-white" : "text-slate-900"}`}
                >
                  {ratio ?? "—"}
                </strong>
                <span
                  className={`block truncate text-[0.58rem] ${dark ? "text-slate-400" : "text-slate-500"}`}
                >
                  max{" "}
                  {theoreticalMax(item)
                    ? "large if moves far"
                    : inr(item.maxProfit)}
                  {item.breakevens && item.breakevens.length > 0
                    ? ` · BE ${item.breakevens.map((b) => Math.round(b)).join("/")}`
                    : ""}
                </span>
              </div>
            )}

            {shows("maxLoss") && (
              <div
                className={`rounded-xl border px-2.5 py-2 ${
                  dark
                    ? "border-rose-500/25 bg-rose-500/[0.06]"
                    : "border-rose-200/80 bg-rose-50/70"
                }`}
              >
                <span className="block text-[0.54rem] font-extrabold uppercase tracking-wider text-slate-400">
                  Max loss / lot
                </span>
                <strong
                  className={`mt-0.5 block text-[0.84rem] font-extrabold tabular-nums ${dark ? "text-rose-300" : "text-rose-700"}`}
                >
                  {inr(item.maxLoss)}
                </strong>
                <span
                  className={`block truncate text-[0.58rem] ${dark ? "text-slate-400" : "text-slate-500"}`}
                >
                  after estimated costs
                </span>
              </div>
            )}

            {shows("expected") && (
              <div
                className={`rounded-xl border px-2.5 py-2 ${
                  item.expectedNetEdge !== null &&
                  item.expectedNetEdge !== undefined &&
                  item.expectedNetEdge > 0
                    ? dark
                      ? "border-emerald-500/25 bg-emerald-500/[0.06]"
                      : "border-emerald-200/80 bg-emerald-50/70"
                    : tileBase
                }`}
                title="The model's expected P&L after costs per lot when detected - an expectation, not a result"
              >
                <span className="block text-[0.54rem] font-extrabold uppercase tracking-wider text-slate-400">
                  Expected profit / lot
                </span>
                {item.expectedNetEdge !== null &&
                item.expectedNetEdge !== undefined ? (
                  <>
                    <strong
                      className={`mt-0.5 block text-[0.84rem] font-extrabold tabular-nums ${
                        item.expectedNetEdge > 0
                          ? dark
                            ? "text-emerald-300"
                            : "text-emerald-700"
                          : dark
                            ? "text-rose-300"
                            : "text-rose-700"
                      }`}
                    >
                      {item.expectedNetEdge > 0 ? "+" : ""}
                      {inr(item.expectedNetEdge)}
                    </strong>
                    <span
                      className={`block truncate text-[0.58rem] ${dark ? "text-slate-400" : "text-slate-500"}`}
                    >
                      model estimate
                    </span>
                  </>
                ) : (
                  <span
                    className={`mt-0.5 block text-[0.72rem] font-semibold ${dark ? "text-slate-500" : "text-slate-400"}`}
                    title="Recorded only for setups detected after this was added"
                  >
                    not recorded
                  </span>
                )}
              </div>
            )}

            {shows("chance") && (
              <div className={tileBase}>
                <span className="block text-[0.54rem] font-extrabold uppercase tracking-wider text-slate-400">
                  Chance
                </span>
                {item.probabilityOfProfit !== null ? (
                  <>
                    <strong
                      className={`mt-0.5 block text-[0.84rem] font-extrabold tabular-nums ${dark ? "text-white" : "text-slate-900"}`}
                    >
                      {Math.round(item.probabilityOfProfit)}%
                    </strong>
                    <span
                      className={`block truncate text-[0.58rem] ${dark ? "text-slate-400" : "text-slate-500"}`}
                    >
                      chance of profit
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
                <span className="block text-[0.54rem] font-extrabold uppercase tracking-wider text-slate-400">
                  Expiry
                </span>
                <strong
                  className={`mt-0.5 block text-[0.84rem] font-extrabold tabular-nums ${dark ? "text-white" : "text-slate-900"}`}
                >
                  {istDate(`${item.expiry}T10:00:00.000Z`)}
                </strong>
                {expiryDays !== null && (
                  <span
                    className={`block truncate text-[0.58rem] ${dark ? "text-slate-400" : "text-slate-500"}`}
                  >
                    {expiryDays === 0
                      ? "expiry day"
                      : `${expiryDays} day${expiryDays === 1 ? "" : "s"}`}{" "}
                    at detection
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer: Outcome + Detected Window + End Reason */}
      {(shows("outcome") || shows("detected") || shows("reason")) && (
        <div
          className={`flex flex-col gap-1.5 border-t px-3.5 py-2.5 text-[0.63rem] ${
            dark
              ? "border-[#272c38]/90 bg-[#141820]"
              : "border-slate-200/80 bg-slate-50/85"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            {shows("outcome") ? (
              <div className="flex items-center gap-1.5">
                <span
                  className={`text-[0.58rem] font-bold uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}
                >
                  Outcome:
                </span>
                <OutcomePill item={item} dark={dark} />
              </div>
            ) : (
              <span />
            )}

            {shows("detected") && (
              <span
                className={`tabular-nums ${dark ? "text-slate-400" : "text-slate-500"}`}
              >
                {when(item.firstSeenAt)} → {when(item.lastSeenAt)}
              </span>
            )}
          </div>

          {shows("reason") && item.endReason && (
            <p
              className={`m-0 line-clamp-2 text-[0.65rem] leading-snug ${dark ? "text-slate-300" : "text-slate-600"}`}
              title={item.endReason}
            >
              {item.endReason}
            </p>
          )}
        </div>
      )}
    </article>
  );
}

/**
 * "Stocks" dropdown: tick one or several of your stocks, each with how many setups ended in the range; type to filter
 * when the list is long. Empty = all your stocks.
 */
function StockFilter({
  options,
  picked,
  onChange,
  dark,
}: {
  options: Array<{ symbol: string; count: number }>;
  picked: string[];
  onChange: (next: string[]) => void;
  dark: boolean;
}) {
  const [filter, setFilter] = useState("");
  const needle = filter.trim().toUpperCase();
  const shown = needle
    ? options.filter((option) => option.symbol.includes(needle))
    : options;
  const toggle = (symbol: string) =>
    onChange(
      picked.includes(symbol)
        ? picked.filter((item) => item !== symbol)
        : [...picked, symbol],
    );
  const summary =
    picked.length === 0
      ? "All stocks"
      : picked.length <= 2
        ? picked.join(", ")
        : `${picked.length} stocks`;

  return (
    <div className="flex flex-col gap-1">
      <span
        className={`text-[0.58rem] font-extrabold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-500"}`}
      >
        Stocks
      </span>
      <details className="relative">
        <summary
          className={`flex cursor-pointer list-none items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors [&::-webkit-details-marker]:hidden ${
            picked.length
              ? dark
                ? "border-blue-500/45 bg-blue-500/15 text-blue-200"
                : "border-blue-300 bg-blue-50 text-blue-800"
              : dark
                ? "border-[#363d4d]/90 bg-[#12151c] text-slate-200 hover:border-slate-600"
                : "border-slate-300/90 bg-white text-slate-700 hover:border-slate-400"
          }`}
          aria-label={`Stocks: ${summary}`}
        >
          <span className="truncate">{summary}</span>
          <ChevronDown size={13} aria-hidden />
        </summary>
        <div
          className={`absolute left-0 top-[calc(100%+6px)] z-40 w-56 rounded-xl border p-2 shadow-xl ${
            dark
              ? "border-[#363d4d] bg-[#171b24] text-slate-200"
              : "border-slate-200 bg-white text-slate-800"
          }`}
          role="group"
          aria-label="Stocks to show"
        >
          {options.length > 8 && (
            <input
              className={`mb-2 w-full rounded-lg border px-2 py-1 text-xs outline-none ${
                dark
                  ? "border-[#363d4d] bg-[#12151c] text-slate-100 placeholder:text-slate-500 focus:border-blue-500"
                  : "border-slate-200 bg-slate-50 text-slate-900 focus:border-blue-400"
              }`}
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Type a stock…"
              aria-label="Find a stock"
            />
          )}
          <ul className="m-0 max-h-52 list-none space-y-0.5 overflow-y-auto p-0">
            {shown.map((option) => (
              <li key={option.symbol}>
                <label
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs ${
                    dark ? "hover:bg-slate-800/80" : "hover:bg-slate-100"
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      checked={picked.includes(option.symbol)}
                      onChange={() => toggle(option.symbol)}
                      className="accent-blue-500"
                    />
                    <span className="truncate font-semibold">
                      {option.symbol}
                    </span>
                  </span>
                  <small
                    className={`font-bold tabular-nums ${dark ? "text-slate-400" : "text-slate-500"}`}
                  >
                    {option.count}
                  </small>
                </label>
              </li>
            ))}
            {shown.length === 0 && (
              <li
                className={`px-2 py-2 text-center text-2xs ${dark ? "text-slate-400" : "text-slate-500"}`}
              >
                {options.length
                  ? "No stock matches."
                  : "No past setups in this range."}
              </li>
            )}
          </ul>
          {picked.length > 0 && (
            <button
              type="button"
              className={`mt-2 w-full rounded-lg border px-2 py-1 text-2xs font-bold ${
                dark
                  ? "border-[#363d4d] bg-slate-800/80 text-blue-400 hover:bg-slate-800"
                  : "border-slate-200 bg-slate-50 text-blue-700 hover:bg-slate-100"
              }`}
              onClick={() => onChange([])}
            >
              Show all stocks
            </button>
          )}
        </div>
      </details>
    </div>
  );
}

/**
 * Setups that have left the radar, for the viewer's selected stocks - filtered, sorted and paged on the server (history
 * grows without bound, so it's never all sent). Each keeps what the radar expected when it was detected, separate from
 * the paper result once settled.
 */
export function PastOpportunities({ symbols }: { symbols: string[] | null }) {
  const { dark } = useAppTheme();
  const settings = useAppSelector((state) => state.localSettings);
  const [category, setCategory] = useState<PastCategory | null>(null);
  const [from, setFrom] = useState(todayIst);
  const [to, setTo] = useState(todayIst);
  const [picked, setPicked] = useState<string[]>([]);
  const [strategy, setStrategy] = useState("");
  const [sort, setSort] =
    useState<NonNullable<PastOpportunitiesQuery["sort"]>>("NEWEST");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] =
    useState<PastOpportunitiesQuery["pageSize"]>(DEFAULT_PAGE_SIZE);
  const [displayMode, setDisplayMode] = useState<"cards" | "table">(() => {
    try {
      return localStorage.getItem("tradebuddy.radar.past.displayMode") ===
        "table"
        ? "table"
        : "cards";
    } catch {
      return "cards";
    }
  });
  const toggleDisplayMode = (mode: "cards" | "table") => {
    setDisplayMode(mode);
    try {
      localStorage.setItem("tradebuddy.radar.past.displayMode", mode);
    } catch {
      /* Ignore storage errors */
    }
  };

  const rangeOk = from !== "" && to !== "" && from <= to;
  const nothingSelected = symbols !== null && symbols.length === 0;

  const { data, currentData, isFetching, isError, refetch } =
    useGetPastOpportunitiesQuery(
      {
        symbols: symbols ?? undefined,
        ...pastBaseline(settings, symbols),
        ...(picked.length ? { only: picked } : {}),
        ...(strategy ? { strategy } : {}),
        category: category ?? undefined,
        from,
        to,
        sort,
        page,
        pageSize,
      },
      { skip: !rangeOk || nothingSelected },
    );

  const stockOptions = useMemo(() => {
    const counts = data?.symbolCounts ?? {};
    const names = new Set([
      ...Object.keys(counts),
      ...picked,
      ...(symbols ?? []),
    ]);
    return [...names]
      .map((symbol) => ({ symbol, count: counts[symbol] ?? 0 }))
      .sort((a, b) => b.count - a.count || a.symbol.localeCompare(b.symbol));
  }, [data?.symbolCounts, picked, symbols]);

  const strategyOptions = useMemo(() => {
    const counts = data?.strategyCounts ?? {};
    const names = new Set([
      ...Object.keys(counts),
      ...(strategy ? [strategy] : []),
    ]);
    return [...names]
      .map((value) => ({ value, count: counts[value] ?? 0 }))
      .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
  }, [data?.strategyCounts, strategy]);

  const shown = currentData ?? (isFetching ? undefined : data);
  const total = data?.total ?? data?.signals.length ?? 0;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const columnState = useHiddenColumns(COLUMNS_KEY, PAST_COLUMNS);
  const shows = (id: string) => !columnState.hidden.has(id);
  const feedRef = useRef<HTMLDivElement>(null);

  const reset = (apply: () => void) => {
    apply();
    setPage(1);
  };

  useEffect(() => {
    if (feedRef.current) feedRef.current.scrollTop = 0;
  }, [page, pageSize, category, from, to, sort, picked, strategy]);

  useEffect(() => {
    if (data && page > pages) setPage(pages);
  }, [data, page, pages]);

  const allHistoryCount = data?.categoryCounts
    ? Object.values(data.categoryCounts).reduce((a, b) => a + b, 0)
    : null;

  const selectCls = `rounded-lg border px-2.5 py-1.5 text-xs font-semibold outline-none transition-colors ${
    dark
      ? "border-[#363d4d]/90 bg-[#12151c] text-slate-200 hover:border-slate-600 focus:border-blue-500 [color-scheme:dark]"
      : "border-slate-300/90 bg-white text-slate-800 hover:border-slate-400 focus:border-blue-400"
  }`;

  return (
    <section
      className={`overflow-visible rounded-[20px] border ${
        dark
          ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_20px_48px_-20px_rgba(0,0,0,0.85)]"
          : "border-slate-300/80 bg-white shadow-[0_1px_2px_rgba(9,14,26,0.04),0_12px_28px_-14px_rgba(15,23,42,0.1)]"
      }`}
      aria-label="Past opportunities"
    >
      {/* Header Bar */}
      <div
        className={`past-results-header flex flex-wrap items-center justify-between gap-3 rounded-t-[19px] border-b px-4 py-3 ${
          dark
            ? "border-[#272c38] bg-[#141820]"
            : "border-slate-200 bg-transparent"
        }`}
      >
        <div className="flex items-center gap-3">
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ring-1 ${
              dark
                ? "bg-amber-500/15 text-amber-300 ring-amber-500/30"
                : "bg-blue-50 text-blue-600 ring-blue-200/80"
            }`}
          >
            <Clock size={15} aria-hidden />
          </span>
          <div>
            <strong
              className={`block text-sm font-extrabold leading-snug ${dark ? "text-slate-100" : "text-slate-900"}`}
            >
              Past opportunities
            </strong>
            <span
              className={`block text-2xs ${dark ? "text-slate-400" : "text-slate-500"}`}
            >
              Setups that left the radar — detection metrics alongside settled
              paper outcomes when available.
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Cards / Table View Toggle */}
          <div
            role="group"
            aria-label="Past opportunities layout view"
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
                ? "!border-blue-500/35 !bg-blue-500/15 !text-blue-400"
                : "!border-blue-200 !bg-blue-50 !text-blue-700"
            }`}
          >
            <i />
            {total} recorded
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

      {/* Category Filter Strip + Date / Stock Controls */}
      <div
        className={`past-filter-strip flex flex-col gap-3 border-b px-4 py-3 ${
          dark
            ? "border-[#272c38] bg-[#141820]"
            : "border-slate-200 bg-slate-50/90"
        }`}
      >
        {/* Category Tabs */}
        <div
          className="past-category-tabs flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="History filter"
        >
          <button
            type="button"
            aria-pressed={category === null}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
              category === null
                ? dark
                  ? "active border-blue-500/45 bg-blue-500/15 text-blue-200 shadow-sm"
                  : "active border-blue-300 bg-blue-50 text-blue-800 shadow-sm"
                : dark
                  ? "border-[#272c38] bg-[#12151c] text-slate-300 hover:border-[#363d4d]"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
            }`}
            onClick={() => reset(() => setCategory(null))}
          >
            <span>All history</span>
            {allHistoryCount !== null && (
              <small
                className={`rounded-full px-1.5 py-0.5 text-[0.62rem] font-extrabold tabular-nums ${
                  dark
                    ? "bg-slate-800 text-blue-400"
                    : "bg-slate-100 text-slate-700"
                }`}
              >
                {allHistoryCount}
              </small>
            )}
          </button>

          {CATEGORIES.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={category === value}
              title={CATEGORY_HELP[value]}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                category === value
                  ? dark
                    ? "active border-blue-500/45 bg-blue-500/15 text-blue-200 shadow-sm"
                    : "active border-blue-300 bg-blue-50 text-blue-800 shadow-sm"
                  : dark
                    ? "border-[#272c38] bg-[#12151c] text-slate-300 hover:border-[#363d4d]"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
              }`}
              onClick={() => reset(() => setCategory(value))}
            >
              <span>{PAST_CATEGORY_LABEL[value]}</span>
              {data?.categoryCounts && (
                <small
                  className={`rounded-full px-1.5 py-0.5 text-[0.62rem] font-extrabold tabular-nums ${
                    dark
                      ? "bg-slate-800 text-slate-300"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {data.categoryCounts[value]}
                </small>
              )}
            </button>
          ))}
        </div>

        {/* Filter & Date Range Bar */}
        <div className="past-filter-controls flex flex-wrap items-end gap-2.5">
          <span
            className={`mb-1.5 hidden items-center gap-1 text-[0.6rem] font-extrabold uppercase tracking-wider sm:inline-flex ${
              dark ? "text-slate-500" : "text-slate-400"
            }`}
          >
            <SlidersHorizontal size={11} aria-hidden /> Filters
          </span>

          <StockFilter
            options={stockOptions}
            picked={picked}
            onChange={(next) => reset(() => setPicked(next))}
            dark={dark}
          />

          <label className="flex flex-col gap-1">
            <span
              className={`text-[0.58rem] font-extrabold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-500"}`}
            >
              Strategy
            </span>
            <select
              value={strategy}
              onChange={(event) => reset(() => setStrategy(event.target.value))}
              aria-label="Filter by strategy"
              className={`${selectCls} ${
                strategy
                  ? dark
                    ? "!border-blue-500/45 !bg-blue-500/15 !text-blue-200"
                    : "!border-blue-300 !bg-blue-50 !text-blue-800"
                  : ""
              }`}
            >
              <option value="">All strategies</option>
              {strategyOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {label(option.value)} ({option.count})
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-col gap-1">
            <span
              className={`text-[0.58rem] font-extrabold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-500"}`}
            >
              Range
            </span>
            <div
              className={`inline-flex overflow-hidden rounded-lg border p-0.5 ${
                dark
                  ? "border-[#272c38] bg-[#12151c]"
                  : "border-slate-300/90 bg-white"
              }`}
              role="group"
              aria-label="Date presets"
            >
              {[
                {
                  label: "Today",
                  fromVal: todayIst(),
                  toVal: todayIst(),
                  title: "Today's past opportunities",
                },
                {
                  label: "7D",
                  fromVal: daysAgoIst(6),
                  toVal: todayIst(),
                  title: "Last 7 days",
                },
                {
                  label: "30D",
                  fromVal: daysAgoIst(29),
                  toVal: todayIst(),
                  title: "Last 30 days",
                },
              ].map((preset) => {
                const active = from === preset.fromVal && to === preset.toVal;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    title={preset.title}
                    className={`rounded-md px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? dark
                          ? "active bg-blue-500/20 text-blue-400"
                          : "active bg-blue-600 text-white"
                        : dark
                          ? "text-slate-400 hover:text-slate-200"
                          : "text-slate-600 hover:bg-slate-100"
                    }`}
                    onClick={() =>
                      reset(() => {
                        setFrom(preset.fromVal);
                        setTo(preset.toVal);
                      })
                    }
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex flex-col gap-1">
            <span
              className={`inline-flex items-center gap-1 text-[0.58rem] font-extrabold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-500"}`}
            >
              <Calendar size={10} aria-hidden /> First seen from
            </span>
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(event) => reset(() => setFrom(event.target.value))}
              className={selectCls}
            />
          </label>

          <label className="flex flex-col gap-1">
            <span
              className={`text-[0.58rem] font-extrabold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-500"}`}
            >
              To
            </span>
            <input
              type="date"
              value={to}
              min={from || undefined}
              max={todayIst()}
              onChange={(event) => reset(() => setTo(event.target.value))}
              className={selectCls}
            />
          </label>

          <label className="flex flex-col gap-1">
            <span
              className={`text-[0.58rem] font-extrabold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-500"}`}
            >
              Sort
            </span>
            <select
              value={sort}
              onChange={(event) =>
                reset(() => setSort(event.target.value as typeof sort))
              }
              className={selectCls}
            >
              <option value="NEWEST">Newest first</option>
              <option value="OLDEST">Oldest first</option>
              <option value="SYMBOL">Stock A–Z</option>
            </select>
          </label>
        </div>
      </div>

      {!rangeOk && (
        <p
          className="m-0 border-b border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-400"
          role="alert"
        >
          Pick a start date on or before the end date.
        </p>
      )}
      {data?.partialFrom && (
        <p
          className={`m-0 border-b px-4 py-2 text-xs ${
            dark
              ? "border-amber-500/30 bg-amber-500/10 text-amber-200"
              : "border-amber-200 bg-amber-50 text-amber-800"
          }`}
          role="status"
        >
          Showing setups first seen from {when(data.partialFrom)} on - there are
          too many in this range to load at once. Pick a shorter date range to
          see earlier ones.
        </p>
      )}

      {/* Past History Bento Feed */}
      <div
        ref={feedRef}
        className={`flex flex-col gap-3 p-3 sm:p-4 ${dark ? "bg-[#0f1115]" : "bg-slate-100/70"}`}
        aria-busy={isFetching}
      >
        {!shown && isFetching && (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {Array.from({ length: 4 }, (_, i) => (
              <div
                key={`sk${i}`}
                className={`h-44 animate-pulse rounded-2xl border ${
                  dark
                    ? "border-[#272c38] bg-[#171b24]"
                    : "border-slate-200 bg-white/80"
                }`}
                aria-hidden
              />
            ))}
          </div>
        )}

        {shown && shown.signals.length > 0 && displayMode === "cards" && (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {shown.signals.map((item) => (
              <PastHistoryCard
                key={item.id}
                item={item}
                shows={shows}
                dark={dark}
              />
            ))}
          </div>
        )}

        {shown && shown.signals.length > 0 && displayMode === "table" && (
          <div
            className={`overflow-x-auto rounded-2xl border ${
              dark
                ? "border-[#272c38]/90 bg-[#171b24]"
                : "border-slate-200 bg-white"
            }`}
          >
            <table className="w-full min-w-[960px] border-collapse text-left text-xs">
              <thead
                className={`border-b text-[10px] font-extrabold uppercase tracking-wider ${
                  dark
                    ? "border-[#272c38] bg-[#141820] text-slate-400"
                    : "border-slate-200 bg-slate-50 text-slate-500"
                }`}
              >
                <tr>
                  <th className="py-2.5 pl-3.5 pr-2">Stock &amp; View</th>
                  {shows("strategy") && (
                    <th className="px-2.5 py-2.5">
                      Strategy &amp; Buy/Sell Legs
                    </th>
                  )}
                  {shows("verdict") && (
                    <th className="px-2.5 py-2.5">Fit at Detection</th>
                  )}
                  {shows("reward") && (
                    <th className="px-2.5 py-2.5 text-right">R : R</th>
                  )}
                  {shows("maxLoss") && (
                    <th className="px-2.5 py-2.5 text-right">Max Loss</th>
                  )}
                  {shows("expected") && (
                    <th className="px-2.5 py-2.5 text-right">Exp. Profit</th>
                  )}
                  {shows("chance") && (
                    <th className="px-2.5 py-2.5 text-right">Chance</th>
                  )}
                  {shows("expiry") && <th className="px-2.5 py-2.5">Expiry</th>}
                  {shows("detected") && (
                    <th className="px-2.5 py-2.5">Detected</th>
                  )}
                  {shows("status") && <th className="px-2.5 py-2.5">Status</th>}
                  {shows("outcome") && (
                    <th className="px-2.5 py-2.5">Paper Outcome</th>
                  )}
                  <th className="py-2.5 pl-2 pr-3.5 text-right">Details</th>
                </tr>
              </thead>
              <tbody>
                {shown.signals.map((item) => {
                  const lean = leanOf(item.strategy);
                  const ratio = rewardRatio(item);
                  const detail = `/opportunity/${item.symbol}/${item.strategy}`;
                  const catKey: PastCategory | "DEFAULT" =
                    item.category ?? "DEFAULT";
                  const badgeTone = dark
                    ? CATEGORY_BADGE_DARK[catKey]
                    : CATEGORY_BADGE_LIGHT[catKey];
                  return (
                    <tr
                      key={`${item.id}_row`}
                      className={`border-b transition-colors ${
                        dark
                          ? "border-[#272c38]/70 hover:bg-[#1d222e]"
                          : "border-slate-100 hover:bg-slate-50/90"
                      }`}
                    >
                      <td className="py-2.5 pl-3.5 pr-2">
                        <Link
                          to={detail}
                          className={`block text-xs font-extrabold no-underline ${
                            dark
                              ? "text-white hover:text-blue-400"
                              : "text-slate-900 hover:text-blue-700"
                          }`}
                        >
                          {item.symbol}
                        </Link>
                        <span
                          className={`text-[10px] font-bold ${
                            lean === "BULLISH"
                              ? "text-emerald-400"
                              : lean === "BEARISH"
                                ? "text-rose-400"
                                : "text-slate-400"
                          }`}
                        >
                          {LEAN_LABEL[lean]}
                        </span>
                      </td>
                      {shows("strategy") && (
                        <td className="px-2.5 py-2.5">
                          <div
                            className={`font-bold ${dark ? "text-slate-100" : "text-slate-900"}`}
                          >
                            {item.strategyLabel}
                          </div>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {(item.legs ?? []).slice(0, 2).map((leg, i) => (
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
                                  : `${leg.strike ?? ""} ${leg.optionType}`}
                              </span>
                            ))}
                          </div>
                        </td>
                      )}
                      {shows("verdict") && (
                        <td className="px-2.5 py-2.5">
                          <PastFitBadge modelFit={item.modelFit} dark={dark} />
                        </td>
                      )}
                      {shows("reward") && (
                        <td
                          className={`px-2.5 py-2.5 text-right font-bold tabular-nums ${dark ? "text-slate-200" : "text-slate-800"}`}
                        >
                          {ratio ?? "Open"}
                        </td>
                      )}
                      {shows("maxLoss") && (
                        <td className="px-2.5 py-2.5 text-right font-extrabold tabular-nums text-rose-400">
                          {inr(item.maxLoss)}
                        </td>
                      )}
                      {shows("expected") && (
                        <td className="px-2.5 py-2.5 text-right tabular-nums">
                          {item.expectedNetEdge !== null &&
                          item.expectedNetEdge !== undefined ? (
                            <strong
                              className={
                                item.expectedNetEdge > 0
                                  ? "text-emerald-400"
                                  : "text-rose-400"
                              }
                            >
                              {item.expectedNetEdge > 0 ? "+" : ""}
                              {inr(item.expectedNetEdge)}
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
                          {item.probabilityOfProfit !== null
                            ? `${Math.round(item.probabilityOfProfit)}%`
                            : "—"}
                        </td>
                      )}
                      {shows("expiry") && (
                        <td
                          className={`px-2.5 py-2.5 tabular-nums ${dark ? "text-slate-300" : "text-slate-700"}`}
                        >
                          {istDate(`${item.expiry}T10:00:00.000Z`)}
                        </td>
                      )}
                      {shows("detected") && (
                        <td
                          className={`px-2.5 py-2.5 text-[11px] tabular-nums ${dark ? "text-slate-400" : "text-slate-600"}`}
                        >
                          {when(item.firstSeenAt)}
                        </td>
                      )}
                      {shows("status") && (
                        <td className="px-2.5 py-2.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${badgeTone}`}
                          >
                            <i
                              className="h-1.5 w-1.5 rounded-full bg-current"
                              aria-hidden
                            />
                            {item.category
                              ? PAST_CATEGORY_LABEL[item.category]
                              : "Ended"}
                          </span>
                        </td>
                      )}
                      {shows("outcome") && (
                        <td className="px-2.5 py-2.5">
                          <OutcomePill item={item} dark={dark} />
                        </td>
                      )}
                      <td className="py-2.5 pl-2 pr-3.5 text-right">
                        <Link
                          to={detail}
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
                            dark
                              ? "border-[#272c38] bg-[#12151c] text-slate-300 hover:border-blue-400/60 hover:text-blue-400"
                              : "border-slate-200 bg-slate-50 text-slate-600 hover:border-blue-300 hover:text-blue-700"
                          }`}
                          aria-label={`View ${item.symbol} details`}
                        >
                          <ArrowUpRight size={14} />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {nothingSelected && (
          <div
            className={`rounded-xl border border-dashed px-4 py-5 text-center text-2xs ${
              dark
                ? "border-[#272c38] bg-[#171b24] text-slate-400"
                : "border-slate-300 bg-white text-slate-500"
            }`}
          >
            No stocks selected -{" "}
            <Link
              className={`font-semibold hover:underline ${dark ? "text-blue-400" : "text-blue-600"}`}
              to={RADAR_STOCKS_PATH}
            >
              pick some in Configurations
            </Link>{" "}
            to see their history.
          </div>
        )}

        {isError && (
          <div
            className={`rounded-xl border border-dashed px-4 py-5 text-center text-2xs ${
              dark
                ? "border-rose-500/30 bg-rose-950/20 text-rose-300"
                : "border-rose-200 bg-rose-50 text-rose-700"
            }`}
            role="alert"
          >
            Couldn't load past opportunities.{" "}
            <button
              type="button"
              className="font-bold underline"
              onClick={() => void refetch()}
            >
              Try again
            </button>
          </div>
        )}

        {shown &&
          shown.signals.length === 0 &&
          total === 0 &&
          !nothingSelected &&
          !isError && (
            <div
              className={`rounded-xl border border-dashed px-4 py-5 text-center text-2xs ${
                dark
                  ? "border-[#272c38] bg-[#171b24] text-slate-400"
                  : "border-slate-300 bg-white text-slate-500"
              }`}
            >
              No{" "}
              {category ? PAST_CATEGORY_LABEL[category].toLowerCase() : "past"}{" "}
              opportunities
              {picked.length ? (
                <> for {picked.join(", ")}</>
              ) : (
                " for your stocks"
              )}
              {strategy ? <> using {label(strategy)}</> : null} between{" "}
              {istDate(`${from}T10:00:00.000Z`)} and{" "}
              {istDate(`${to}T10:00:00.000Z`)}.
            </div>
          )}
      </div>

      {/* Pagination Footer */}
      {data && total > 0 && (
        <div
          className={`radar-pager rounded-b-[19px] !border-t !px-4 !py-3 ${
            dark
              ? "!border-[#272c38] !bg-[#141820]"
              : "!border-slate-200 !bg-slate-50/90"
          }`}
        >
          <span>
            Showing {(page - 1) * pageSize + 1}–
            {Math.min(page * pageSize, total)} of {total}
          </span>
          <span className="radar-pager-controls">
            <label>
              Rows
              <select
                value={pageSize}
                onChange={(event) =>
                  reset(() =>
                    setPageSize(
                      Number(
                        event.target.value,
                      ) as PastOpportunitiesQuery["pageSize"],
                    ),
                  )
                }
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
              disabled={page <= 1}
              aria-label="Previous page"
            >
              <ChevronLeft size={13} /> Prev
            </button>
            <strong>
              Page {page} of {pages}
            </strong>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(pages, p + 1))}
              disabled={page >= pages}
              aria-label="Next page"
            >
              Next <ChevronRight size={13} />
            </button>
          </span>
        </div>
      )}
    </section>
  );
}
