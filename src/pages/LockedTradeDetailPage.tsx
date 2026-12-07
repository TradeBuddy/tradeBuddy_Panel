import { LockedProfitSummary } from "../components/LockedProfitSummary";
import { RecommendationSteps } from "../components/RecommendationSteps";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  Activity, AlertTriangle, ArrowLeft, ArrowUpRight, Bell, BellOff, BellRing,
  CalendarClock, CheckCircle2, ClipboardCheck, Clock, EyeOff, GitCompareArrows,
  HandCoins, History as HistoryIcon, Layers, LineChart, Repeat, Save,
  ShieldAlert, ShieldCheck, ShoppingCart, Sparkles, TrendingUp,
} from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  useGetLockedTradeQuery,
  useGetTradeHistoryQuery,
  useLazyGetTradeComparisonQuery,
  usePauseTradeMutation,
  useReconcileTradeMutation,
  useRecordLegFillMutation,
  useResumeTradeMutation,
  useUpdateTradeRulesMutation,
} from "../api/tradesApi";
import type { LockedTradeDto, RecommendationDto, TradeComparisonDto } from "../api/types";

type TradeHistoryEventItem = NonNullable<ReturnType<typeof useGetTradeHistoryQuery>["data"]>["items"][number];
import { TradeAlertCard } from "../components/TradeAlertCard";
import { CloseTradeDialog, EnterTradeDialog, RollDialog, UnlockDialog } from "../components/TradeActionDialogs";
import { AutoPilotLevelsLine, PnlFigure, StatusChip } from "./LockedTradesPage";
import { InfoTip } from "../components/InfoTip";
import { adviceGuide } from "../features/guide/glossary";
import { useAppTheme } from "../features/theme/ThemeProvider";
import {
  STATE_LABEL,
  TONE_CLASS,
  apiError,
  dateTime,
  label,
  legText,
  lockTitle,
  money,
  onlyEntryCost,
  percent,
  price,
  ratio,
  recommendationMeta,
  signedMoney,
  timeAgo,
  timeToExpiry,
} from "../features/lockedTrades/format";

const FINAL = new Set(["EXPIRED", "CLOSED", "ARCHIVED"]);
const CHARGE_ROWS: Array<[string, string]> = [
  ["brokerage", "Brokerage"],
  ["stt", "STT"],
  ["exchange", "Exchange charges"],
  ["sebi", "SEBI fee"],
  ["gst", "GST"],
  ["stampDuty", "Stamp duty"],
];
const CLOSE_NOW = new Set(["EXIT", "BOOK_FULL", "PROTECT_PROFIT"]);

type AccentTone = "indigo" | "emerald" | "rose" | "amber" | "cyan";
const ACCENT_TOP: Record<AccentTone, string> = {
  indigo: "from-blue-500 via-violet-500 to-blue-500",
  emerald: "from-emerald-500 via-teal-400 to-blue-500",
  rose: "from-rose-500 via-orange-500 to-amber-500",
  amber: "from-amber-500 via-orange-400 to-blue-500",
  cyan: "from-blue-500 via-blue-500 to-emerald-500",
};

function Panel({
  title,
  icon: Icon,
  accent = "cyan",
  children,
  aside,
  dark,
  noPadding = false,
}: {
  title: string;
  icon?: typeof Activity;
  accent?: AccentTone;
  children: ReactNode;
  aside?: ReactNode;
  dark: boolean;
  noPadding?: boolean;
}) {
  return (
    <section
      className={`relative overflow-hidden rounded-[20px] border transition-colors ${
        dark
          ? "border-[#272c38] bg-[#0f1522] shadow-[0_14px_34px_-16px_rgba(0,0,0,0.8)]"
          : "border-slate-300/80 bg-white shadow-[0_1px_2px_rgba(9,14,26,0.04),0_12px_28px_-14px_rgba(15,23,42,0.1)]"
      }`}
    >
      <div className={`h-[2px] w-full bg-gradient-to-r ${ACCENT_TOP[accent]}`} aria-hidden />
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 ${
          dark ? "border-[#272c38] bg-[#0b101b]" : "border-slate-200/85 bg-slate-50/75"
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          {Icon && (
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ring-1 ${
                dark ? "bg-blue-500/15 text-blue-400 ring-blue-500/30" : "bg-blue-50 text-blue-600 ring-blue-200"
              }`}
            >
              <Icon size={13} aria-hidden />
            </span>
          )}
          <h2 className={`m-0 truncate text-[0.7rem] font-extrabold uppercase tracking-[0.12em] ${dark ? "text-slate-100" : "text-slate-800"}`}>
            {title}
          </h2>
        </div>
        {aside && <div className="shrink-0">{aside}</div>}
      </div>
      <div className={noPadding ? "" : "p-4"}>{children}</div>
    </section>
  );
}

function Field({ name, value, dark }: { name: string; value: ReactNode; dark: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-2.5 border-b py-1.5 text-2xs last:border-b-0 ${dark ? "border-[#272c38]/70" : "border-slate-100"}`}>
      <span className={dark ? "text-slate-400" : "text-slate-500"}>{name}</span>
      <span className={`text-right font-bold tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>{value}</span>
    </div>
  );
}

function MetricTile({
  label: lbl,
  value,
  tone = "neutral",
  dark,
}: {
  label: string;
  value: ReactNode;
  tone?: "profit" | "loss" | "warn" | "neutral";
  dark: boolean;
}) {
  const valClass =
    tone === "profit"
      ? "text-emerald-500"
      : tone === "loss"
        ? "text-rose-500"
        : tone === "warn"
          ? "text-amber-500"
          : dark
            ? "text-white"
            : "text-slate-900";
  return (
    <div
      className={`rounded-xl border px-3 py-2 ${
        dark ? "border-[#272c38] bg-[#090d16]" : "border-slate-200/90 bg-slate-50/75"
      }`}
    >
      <span className="block truncate text-[0.58rem] font-extrabold uppercase tracking-wider text-slate-400">{lbl}</span>
      <strong className={`mt-0.5 block truncate text-xs sm:text-sm font-extrabold tracking-tight tabular-nums ${valClass}`}>{value}</strong>
    </div>
  );
}

/* ── Real Dual-Color Red/Green P&L + Spot Trajectory Chart ──────────────── */
function PnlTrajectoryChart({
  events,
  trade,
  dark,
}: {
  events: TradeHistoryEventItem[];
  trade: LockedTradeDto;
  dark: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const [mode, setMode] = useState<"pnl" | "spot">("pnl");

  const pts = [...events]
    .reverse()
    .map((e) => ({ at: e.createdAt, pnl: e.pnl, spot: e.spot, kind: label(e.kind) }))
    .filter((p) => (mode === "pnl" ? p.pnl !== null && Number.isFinite(p.pnl) : p.spot !== null && Number.isFinite(p.spot)));

  const hasSpotPts = events.filter((e) => e.spot !== null).length >= 2;

  if (pts.length < 2) {
    return (
      <div
        className={`flex items-center justify-between rounded-xl border px-4 py-3 text-2xs ${
          dark ? "border-[#272c38] bg-[#090d16] text-slate-400" : "border-slate-200 bg-slate-50 text-slate-500"
        }`}
      >
        <span className="inline-flex items-center gap-2">
          <LineChart size={14} className={dark ? "text-blue-400" : "text-blue-500"} aria-hidden />
          Waiting for multiple samples to chart the excursion curve.
        </span>
        <span className="font-mono font-bold tabular-nums">{signedMoney(trade.realizedPnl ?? trade.pnl.value)}</span>
      </div>
    );
  }

  const seriesVals = pts.map((p) => (mode === "pnl" ? (p.pnl as number) : (p.spot as number)));
  const baselineVal = mode === "pnl" ? 0 : seriesVals[0];

  const W = 560;
  const H = 160;
  const padL = 56;
  const padR = 14;
  const padY = 16;
  const domain = [...seriesVals, baselineVal];
  const minVal = Math.min(...domain);
  const maxVal = Math.max(...domain);
  const span = maxVal - minVal || 1;
  const toX = (idx: number) => padL + (idx / (pts.length - 1)) * (W - padL - padR);
  const toY = (v: number) => padY + (H - padY * 2) - ((v - minVal) / span) * (H - padY * 2);

  const zeroY = toY(baselineVal);
  const coordStr = seriesVals.map((v, i) => `${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(" ");
  const baselinePoly = `${toX(0).toFixed(1)},${zeroY.toFixed(1)} ${coordStr} ${toX(pts.length - 1).toFixed(1)},${zeroY.toFixed(1)}`;
  const lastVal = seriesVals[seriesVals.length - 1];
  const lastPt = pts[pts.length - 1];
  const lastUp = lastVal >= baselineVal;
  const fmtVal = (v: number) => (mode === "pnl" ? signedMoney(v) : price(v));

  return (
    <div
      className={`rounded-2xl border p-3.5 ${
        dark ? "border-[#272c38] bg-[#090d16]" : "border-slate-200/90 bg-slate-50/75"
      }`}
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-[0.64rem]">
        <div className="flex items-center gap-2">
          <span className={`font-extrabold uppercase tracking-wider ${dark ? "text-slate-200" : "text-slate-700"}`}>
            {mode === "pnl" ? "P&L Trajectory" : "Spot Price Path"}
          </span>
          <span className={`rounded-full px-2 py-0.5 font-bold ${dark ? "bg-slate-800 text-slate-300" : "border border-slate-200 bg-white text-slate-600"}`}>
            {pts.length} samples
          </span>
          {hasSpotPts && (
            <div className={`inline-flex items-center rounded-lg border p-0.5 ${dark ? "border-[#272c38] bg-[#0f1522]" : "border-slate-200 bg-white"}`}>
              <button
                type="button"
                onClick={() => setMode("pnl")}
                className={`rounded-md px-2 py-0.5 text-[0.6rem] font-bold transition-colors cursor-pointer ${
                  mode === "pnl"
                    ? dark ? "bg-blue-500/20 text-blue-400" : "bg-blue-600 text-white"
                    : "bg-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                P&amp;L
              </button>
              <button
                type="button"
                onClick={() => setMode("spot")}
                className={`rounded-md px-2 py-0.5 text-[0.6rem] font-bold transition-colors cursor-pointer ${
                  mode === "spot"
                    ? dark ? "bg-blue-500/20 text-blue-400" : "bg-blue-600 text-white"
                    : "bg-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                Spot
              </button>
            </div>
          )}
        </div>
        <div className="flex items-center gap-3 font-bold tabular-nums">
          <span className="text-emerald-500">High {fmtVal(Math.max(...seriesVals))}</span>
          <span className="text-rose-500">Low {fmtVal(Math.min(...seriesVals))}</span>
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="block h-[160px] w-full overflow-visible" aria-label="P&L and spot trajectory chart">
        <defs>
          <linearGradient id={`${uid}-g`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity={dark ? "0.42" : "0.28"} />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
          </linearGradient>
          <linearGradient id={`${uid}-r`} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="#ef4444" stopOpacity={dark ? "0.42" : "0.28"} />
            <stop offset="100%" stopColor="#ef4444" stopOpacity="0.02" />
          </linearGradient>
          <clipPath id={`${uid}-above`}>
            <rect x="0" y="0" width={W} height={Math.max(0, zeroY)} />
          </clipPath>
          <clipPath id={`${uid}-below`}>
            <rect x="0" y={zeroY} width={W} height={Math.max(0, H - zeroY)} />
          </clipPath>
        </defs>

        {/* Grid lines + Y-axis labels */}
        <line x1={padL} y1={padY} x2={W - padR} y2={padY} stroke={dark ? "rgba(51,65,85,0.45)" : "rgba(203,213,225,0.65)"} strokeWidth="0.75" />
        <text x={padL - 6} y={padY + 3} textAnchor="end" fontSize="8.5" fontWeight="700" fill={dark ? "#64748b" : "#94a3b8"}>{fmtVal(maxVal)}</text>

        <line x1={padL} y1={H - padY} x2={W - padR} y2={H - padY} stroke={dark ? "rgba(51,65,85,0.45)" : "rgba(203,213,225,0.65)"} strokeWidth="0.75" />
        <text x={padL - 6} y={H - padY + 3} textAnchor="end" fontSize="8.5" fontWeight="700" fill={dark ? "#64748b" : "#94a3b8"}>{fmtVal(minVal)}</text>

        {/* Baseline reference */}
        <line x1={padL} y1={zeroY} x2={W - padR} y2={zeroY} stroke={dark ? "rgba(148,163,184,0.45)" : "rgba(100,116,139,0.5)"} strokeWidth="1" strokeDasharray="3 4" />
        <text x={padL - 6} y={zeroY + 3} textAnchor="end" fontSize="8.5" fontWeight="700" fill={dark ? "#94a3b8" : "#64748b"}>
          {mode === "pnl" ? "₹0" : fmtVal(baselineVal)}
        </text>

        {/* Dual-color green/red area fills */}
        <polygon points={baselinePoly} fill={`url(#${uid}-g)`} clipPath={`url(#${uid}-above)`} />
        <polygon points={baselinePoly} fill={`url(#${uid}-r)`} clipPath={`url(#${uid}-below)`} />

        {/* Dual-color stroke */}
        <polyline points={coordStr} fill="none" stroke="#10b981" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" clipPath={`url(#${uid}-above)`} />
        <polyline points={coordStr} fill="none" stroke="#ef4444" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" clipPath={`url(#${uid}-below)`} />

        {/* Vertical guide bars & data nodes */}
        {seriesVals.map((v, idx) => {
          const cx = toX(idx);
          const cy = toY(v);
          const up = v >= baselineVal;
          const isLast = idx === seriesVals.length - 1;
          const pt = pts[idx];
          return (
            <g key={`${pt.at}-${idx}`}>
              <title>{`${pt.kind}: ${fmtVal(v)}${mode === "pnl" && pt.spot != null ? ` · spot ${price(pt.spot)}` : ""} (${dateTime(pt.at)})`}</title>
              <line x1={cx} y1={zeroY} x2={cx} y2={cy} stroke={up ? "rgba(16,185,129,0.22)" : "rgba(239,68,68,0.22)"} strokeWidth="1.2" />
              {isLast && <circle cx={cx} cy={cy} r="6.5" fill={up ? "#10b981" : "#ef4444"} fillOpacity="0.25" />}
              <circle
                cx={cx}
                cy={cy}
                r={isLast ? 3.5 : 2.5}
                fill={up ? "#10b981" : "#ef4444"}
                stroke={dark ? "#090d16" : "#ffffff"}
                strokeWidth="1.2"
              />
            </g>
          );
        })}
      </svg>

      <div className={`mt-1.5 flex items-center justify-between pl-14 text-[0.62rem] font-semibold tabular-nums ${dark ? "text-slate-400" : "text-slate-500"}`}>
        <span>{dateTime(pts[0].at)}</span>
        <span className={lastUp ? "font-bold text-emerald-500" : "font-bold text-rose-500"}>
          Latest: {fmtVal(lastVal)}
        </span>
        <span>{dateTime(lastPt.at)}</span>
      </div>
    </div>
  );
}

/** Exit fills ledger + P&L trajectory chart. */
function PerformanceAndRealizedPanel({
  trade,
  events,
  dark,
}: {
  trade: LockedTradeDto;
  events: TradeHistoryEventItem[];
  dark: boolean;
}) {
  const remaining = trade.lots - trade.exitedLots;
  const hasExits = trade.exits.length > 0 || trade.tradeState === "EXITED";
  const isUp = trade.realizedPnl !== null && trade.realizedPnl >= 0;

  return (
    <Panel
      title={hasExits ? "P&L Trajectory & Realized Exits" : "P&L Trajectory"}
      icon={TrendingUp}
      accent={hasExits ? (isUp ? "emerald" : "rose") : "cyan"}
      dark={dark}
      aside={
        hasExits ? (
          <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[0.64rem] font-bold ${dark ? "border-[#363d4d] bg-slate-800/80 text-slate-200" : "border-slate-200 bg-white text-slate-700"}`}>
            <Clock size={10} className="text-blue-400" aria-hidden />
            {trade.tradeState === "EXITED" ? `Closed ${dateTime(trade.closedAt)}` : `${remaining} of ${trade.lots} lot(s) open`}
          </span>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-3.5">
        <PnlTrajectoryChart events={events} trade={trade} dark={dark} />

        {hasExits && (
          <div className="flex flex-col gap-2.5" aria-label="Realized">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-[0.62rem] font-extrabold uppercase tracking-wider text-slate-400">
                Exit Execution Ledger (after estimated charges)
              </span>
              <strong
                className={`text-lg font-extrabold tabular-nums ${
                  trade.realizedPnl === null ? "text-slate-400" : isUp ? "text-emerald-500" : "text-rose-500"
                }`}
              >
                {trade.realizedPnl === null ? "Not recorded" : signedMoney(trade.realizedPnl)}
              </strong>
            </div>

            {trade.exits.length > 0 ? (
              <ol className="m-0 flex list-none flex-col gap-2 pl-0">
                {trade.exits.map((exit, i) => (
                  <li
                    key={`${exit.at}-${i}`}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-l-[3px] px-3.5 py-2.5 ${
                      exit.net >= 0 ? "border-l-emerald-500" : "border-l-rose-500"
                    } ${dark ? "border-[#272c38] bg-[#090d16]" : "border-slate-200/90 bg-slate-50/75"}`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-2xs">
                        <span className={`inline-flex h-5 w-5 items-center justify-center rounded-md font-mono text-[0.6rem] font-extrabold ${dark ? "bg-slate-800 text-slate-300" : "bg-slate-200/75 text-slate-700"}`}>
                          0{i + 1}
                        </span>
                        <strong className={dark ? "text-white" : "text-slate-900"}>
                          {exit.lots} lot{exit.lots === 1 ? "" : "s"} closed
                        </strong>
                        <span className="text-slate-400">{dateTime(exit.at)}</span>
                      </div>
                      <p className={`mt-1 mb-0 font-mono text-2xs ${dark ? "text-slate-300" : "text-slate-700"}`}>
                        {exit.fills.map((fill) => `${legText(trade.legs[fill.index])} at ${price(fill.price)}${fill.source === "USER_REPORTED" ? " (yours)" : " (market)"}`).join(" · ")}
                      </p>
                      <span className="mt-0.5 block text-[0.63rem] text-slate-400">
                        Before charges {signedMoney(exit.gross)} · charges {money(exit.charges)}
                      </span>
                    </div>
                    <strong className={`text-sm font-extrabold tabular-nums ${exit.net >= 0 ? "text-emerald-500" : "text-rose-500"}`}>
                      {signedMoney(exit.net)}
                    </strong>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="m-0 text-2xs text-slate-400">Closed without exit prices, so the realized result is unknown.</p>
            )}

            {trade.missedProfitEstimate !== null && trade.missedProfitEstimate > 0 && (
              <div
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-2xs ${
                  dark ? "border-amber-500/35 bg-amber-500/10 text-amber-200" : "border-amber-200 bg-amber-50 text-amber-900"
                }`}
              >
                <AlertTriangle size={14} className="shrink-0 text-amber-500" aria-hidden />
                <span>
                  Best value seen while monitored was <strong>{signedMoney(trade.peakPnl)}</strong> — about <strong>{money(trade.missedProfitEstimate)}</strong> more than realized (estimate, not a loss).
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </Panel>
  );
}

function LegsTable({ trade, dark }: { trade: LockedTradeDto; dark: boolean }) {
  const now = trade.current?.legs ?? [];
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-2xs">
        <thead>
          <tr
            className={`border-b text-left text-[0.6rem] font-extrabold uppercase tracking-wider ${
              dark ? "border-[#272c38] bg-[#090d16] text-slate-400" : "border-slate-200 bg-slate-50 text-slate-500"
            }`}
          >
            <th className="px-3 py-2 rounded-tl-lg">Leg</th>
            <th className="px-3 py-2">Expiry</th>
            <th className="px-3 py-2 text-right">{trade.tradeState === "IDEA" ? "Lock price" : "Entry"}</th>
            <th className="px-3 py-2 text-right">Bid / Ask now</th>
            {trade.tradeState === "ENTERED" && <th className="px-3 py-2 text-right">Leg P&amp;L</th>}
            <th className="px-3 py-2 text-right">IV lock → now</th>
            <th className="px-3 py-2 text-right">Delta now</th>
            <th className="px-3 py-2 text-right rounded-tr-lg">Quote</th>
          </tr>
        </thead>
        <tbody className={`divide-y ${dark ? "divide-slate-800/80" : "divide-slate-200/80"}`}>
          {trade.legs.map((leg, index) => {
            const fill = trade.entryFills?.find((f) => f.index === index);
            const q = now[index];
            const stale = trade.current?.staleLegs.includes(index);
            const filled = trade.legged ? trade.legLots?.[index] : undefined;
            const buy = leg.action === "BUY";
            return (
              <tr key={`${leg.instrumentKey}-${index}`} className={`transition-colors ${dark ? "hover:bg-slate-800/35" : "hover:bg-slate-50/75"}`}>
                <td className="px-3 py-2.5">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[0.68rem] font-bold ${
                      buy
                        ? dark ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300" : "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : dark ? "border-rose-500/35 bg-rose-500/15 text-rose-300" : "border-rose-200 bg-rose-50 text-rose-800"
                    }`}
                  >
                    {legText(leg)}
                  </span>
                  {filled !== undefined && (
                    <span className={`mt-1 block text-[0.62rem] font-normal ${filled < trade.lots ? "text-rose-500" : "text-slate-400"}`}>
                      filled {filled} of {trade.lots} lots
                    </span>
                  )}
                </td>
                <td className={`px-3 py-2.5 font-mono tabular-nums ${dark ? "text-slate-300" : "text-slate-700"}`}>{leg.expiry.slice(0, 10)}</td>
                <td className={`px-3 py-2.5 text-right font-mono font-bold tabular-nums ${dark ? "text-white" : "text-slate-900"}`}>
                  {price(fill?.price ?? leg.entryPrice ?? leg.ltp)}
                  {fill?.source === "USER_REPORTED" ? " (you)" : ""}
                </td>
                <td className={`px-3 py-2.5 text-right font-mono tabular-nums ${dark ? "text-slate-300" : "text-slate-600"}`}>
                  {q ? `${price(q.bid)} / ${price(q.ask)}` : "—"}
                </td>
                {trade.tradeState === "ENTERED" && (
                  <td className={`px-3 py-2.5 text-right font-mono font-extrabold tabular-nums ${q?.pnl == null ? "text-slate-400" : q.pnl >= 0 ? "text-emerald-500" : "text-rose-500"}`}>
                    {q?.pnl == null ? "—" : signedMoney(q.pnl)}
                  </td>
                )}
                <td className={`px-3 py-2.5 text-right font-mono tabular-nums ${dark ? "text-slate-300" : "text-slate-600"}`}>
                  {leg.iv ? `${(leg.iv * 100).toFixed(1)}%` : "—"} → {q?.iv ? `${(q.iv * 100).toFixed(1)}%` : "—"}
                </td>
                <td className={`px-3 py-2.5 text-right font-mono tabular-nums ${dark ? "text-slate-300" : "text-slate-700"}`}>{q?.delta?.toFixed(2) ?? "—"}</td>
                <td className={`px-3 py-2.5 text-right ${stale ? "font-bold text-amber-500" : "text-slate-400"}`}>
                  {q?.capturedAt ? timeAgo(q.capturedAt) : "none"}
                  {stale ? " (stale)" : ""}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Recommendation panel when monitor recommendation exists. */
function RecommendationPanel({
  rec,
  trade,
  onClosePosition,
  dark,
}: {
  rec: RecommendationDto;
  trade: LockedTradeDto;
  onClosePosition: (lots?: number) => void;
  dark: boolean;
}) {
  const meta = recommendationMeta(rec.action, trade.tradeState) ?? { label: rec.headline, tone: "muted" as const };
  const plain = adviceGuide(rec.action, trade.tradeState);
  const lockPrediction = trade.snapshot?.prediction ?? null;
  const nowPrediction = trade.current?.prediction ?? null;

  return (
    <Panel
      title="Recommendation"
      icon={Sparkles}
      accent={meta.tone === "good" ? "emerald" : meta.tone === "bad" ? "rose" : meta.tone === "warn" ? "amber" : "indigo"}
      dark={dark}
      aside={
        <span className={`text-[0.64rem] font-semibold ${rec.freshnessSeconds !== null && rec.freshnessSeconds > 60 ? "text-amber-500" : "text-slate-400"}`}>
          Data {rec.dataAsOf ? `${dateTime(rec.dataAsOf)} (${rec.freshnessSeconds ?? "?"}s old)` : "time unknown"}
        </span>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full border px-3 py-1 text-xs font-extrabold ${TONE_CLASS[meta.tone]}`}>{meta.label}</span>
        <InfoTip entry={plain} />
        {CLOSE_NOW.has(rec.action) && trade.tradeState === "ENTERED" && (
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-rose-500 px-3.5 py-1.5 text-2xs font-bold text-white shadow-sm hover:brightness-110 cursor-pointer"
            onClick={() => onClosePosition()}
          >
            <HandCoins size={13} aria-hidden /> Record a broker close
          </button>
        )}
        {rec.action === "BOOK_PARTIAL" && rec.bookLots && trade.tradeState === "ENTERED" && (
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 px-3.5 py-1.5 text-2xs font-bold text-white shadow-sm hover:brightness-110 cursor-pointer"
            onClick={() => onClosePosition(rec.bookLots!)}
          >
            <HandCoins size={13} aria-hidden /> Record close of {rec.bookLots} lot{rec.bookLots === 1 ? "" : "s"}
          </button>
        )}
        <span className={`text-2xs ${dark ? "text-slate-300" : "text-slate-600"}`}>{rec.whyItMatters}</span>
      </div>

      {plain && (
        <div
          className={`mt-3 rounded-xl border px-3.5 py-2.5 text-2xs leading-relaxed ${
            dark ? "border-blue-500/30 bg-blue-500/10 text-slate-200" : "border-blue-200 bg-blue-50/70 text-slate-800"
          }`}
        >
          <strong>In plain words:</strong> {plain.meaning}
          {plain.action && (
            <>
              <br />
              <strong className={dark ? "text-blue-400" : "text-blue-700"}>What to do:</strong> {plain.action}
            </>
          )}
        </div>
      )}

      <div className="mt-3">
        <RecommendationSteps action={rec.action} tradeState={trade.tradeState} risk={rec.risk} />
      </div>

      <div className="mt-3.5 grid gap-3 lg:grid-cols-3">
        <div className={`rounded-xl border p-3.5 ${dark ? "border-[#272c38] bg-[#090d16]" : "border-slate-200/85 bg-slate-50/75"}`}>
          <span className="text-[0.6rem] font-extrabold uppercase tracking-wider text-slate-400">Direction estimate — lock vs now</span>
          <p className={`mt-1.5 mb-0 text-sm font-extrabold ${dark ? "text-white" : "text-slate-900"}`}>{rec.view.original} → {rec.view.current}</p>
          {(rec.confidence.original !== null || rec.confidence.current !== null) && (
            <p className={`mt-1 mb-0 text-2xs ${dark ? "text-slate-300" : "text-slate-600"}`}>
              Probability: {percent(rec.confidence.original)} → {percent(rec.confidence.current)}
            </p>
          )}
          {lockPrediction && <p className="mt-1.5 mb-0 text-[0.65rem] text-slate-400">At lock: {lockPrediction.summary} ({lockPrediction.directionConfidence}/100)</p>}
          {nowPrediction && <p className="mt-0.5 mb-0 text-[0.65rem] text-slate-400">Now: {nowPrediction.summary} ({nowPrediction.directionConfidence}/100, {timeAgo(nowPrediction.at)})</p>}
        </div>

        <div className={`rounded-xl border p-3.5 ${dark ? "border-[#272c38] bg-[#090d16]" : "border-slate-200/85 bg-slate-50/75"}`}>
          <span className="text-[0.6rem] font-extrabold uppercase tracking-wider text-slate-400">Risk &amp; reward from here</span>
          <dl className="mt-1.5 mb-0 grid grid-cols-2 gap-y-1 text-2xs">
            <dt className="text-slate-400">Close now (bid/ask)</dt>
            <dd className={`m-0 text-right font-bold tabular-nums ${dark ? "text-white" : "text-slate-900"}`}>{signedMoney(rec.risk.pnl)}</dd>
            {rec.risk.netPnl !== undefined && rec.risk.netPnl !== null && (
              <>
                <dt className="text-slate-400">After charges</dt>
                <dd className={`m-0 text-right font-bold tabular-nums ${dark ? "text-white" : "text-slate-900"}`}>{signedMoney(rec.risk.netPnl)}</dd>
              </>
            )}
            {rec.risk.chargesBreakdown && (
              <details className="col-span-2 text-slate-400">
                <summary className="cursor-pointer">Charges in &amp; out (est.) {money(rec.risk.chargesBreakdown.total ?? null)}</summary>
                <dl className="mt-1 grid grid-cols-2 gap-y-0.5 pl-2">
                  {CHARGE_ROWS.filter(([key]) => rec.risk.chargesBreakdown![key] !== undefined).map(([key, name]) => (
                    <div key={key} className="contents">
                      <dt>{name}</dt>
                      <dd className="m-0 text-right">{money(rec.risk.chargesBreakdown![key])}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            )}
            {rec.risk.targetProgressPercent !== undefined && rec.risk.targetProgressPercent !== null && rec.risk.targetProgressPercent >= 0 && (
              <>
                <dt className="text-slate-400">Net P&amp;L / Target 1</dt>
                <dd className={`m-0 text-right font-bold ${dark ? "text-white" : "text-slate-900"}`}>{rec.risk.targetProgressPercent}%</dd>
              </>
            )}
            {rec.risk.lossLimit != null && (
              <>
                <dt className="text-slate-400">{rec.risk.lossLimitSource === "PERSONAL" ? "Personal" : "Planned"} limit</dt>
                <dd className={`m-0 text-right font-bold ${dark ? "text-white" : "text-slate-900"}`}>{money(rec.risk.lossLimit)}</dd>
              </>
            )}
            {rec.risk.distanceToLossLimit != null && (
              <>
                <dt className="text-slate-400">Distance to limit</dt>
                <dd className="m-0 text-right font-bold text-amber-500">{money(rec.risk.distanceToLossLimit)}</dd>
              </>
            )}
            <dt className="text-slate-400">Remaining upside</dt>
            <dd className="m-0 text-right font-bold text-emerald-500">{money(rec.risk.remainingUpside)}</dd>
            <dt className="text-slate-400">Remaining downside</dt>
            <dd className="m-0 text-right font-bold text-rose-500">{money(rec.risk.remainingDownside)}</dd>
            <dt className="text-slate-400">Theoretical R:R</dt>
            <dd className={`m-0 text-right font-bold ${dark ? "text-white" : "text-slate-900"}`}>{ratio(rec.risk.rewardRisk)}</dd>
          </dl>
        </div>

        <div className={`rounded-xl border p-3.5 ${dark ? "border-[#272c38] bg-[#090d16]" : "border-slate-200/85 bg-slate-50/75"}`}>
          <span className="text-[0.6rem] font-extrabold uppercase tracking-wider text-slate-400">Plan invalidation conditions</span>
          <ul className={`mt-1.5 mb-0 list-disc pl-4 text-2xs space-y-1 ${dark ? "text-slate-300" : "text-slate-600"}`}>
            {rec.invalidatesIf.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </div>
      </div>

      {((rec.execution?.length ?? 0) > 0 || (rec.exceptions?.length ?? 0) > 0) && (
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          {(rec.execution?.length ?? 0) > 0 && (
            <div className={`rounded-xl border p-3 ${dark ? "border-[#272c38] bg-[#0b101b]" : "border-slate-200 bg-white"}`}>
              <span className="text-[0.6rem] font-extrabold uppercase tracking-wider text-slate-400">How to act on it</span>
              <ul className={`mt-1 mb-0 list-disc pl-4 text-2xs space-y-1 ${dark ? "text-slate-200" : "text-slate-800"}`}>
                {rec.execution!.map((line) => <li key={line}>{line}</li>)}
              </ul>
            </div>
          )}
          {(rec.exceptions?.length ?? 0) > 0 && (
            <div className={`rounded-xl border p-3 ${dark ? "border-[#272c38] bg-[#0b101b]" : "border-slate-200 bg-white"}`}>
              <span className="text-[0.6rem] font-extrabold uppercase tracking-wider text-slate-400">Conditions &amp; cautions</span>
              <ul className={`mt-1 mb-0 list-disc pl-4 text-2xs space-y-1 ${dark ? "text-slate-300" : "text-slate-600"}`}>
                {rec.exceptions!.map((line) => <li key={line}>{line}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <div className={`rounded-xl border p-3 ${dark ? "border-[#272c38] bg-[#0b101b]" : "border-slate-200 bg-slate-50/60"}`}>
          <span className="text-[0.6rem] font-extrabold uppercase tracking-wider text-slate-400">What changed</span>
          {rec.whatChanged.length ? (
            <ul className={`mt-1 mb-0 list-disc pl-4 text-2xs space-y-1 ${dark ? "text-slate-200" : "text-slate-800"}`}>
              {rec.whatChanged.map((line) => <li key={line}>{line}</li>)}
            </ul>
          ) : (
            <p className="mt-1 mb-0 text-2xs text-slate-400">Nothing material since the lock.</p>
          )}
        </div>
        <div className={`rounded-xl border p-3 ${dark ? "border-[#272c38] bg-[#0b101b]" : "border-slate-200 bg-slate-50/60"}`}>
          <span className="text-[0.6rem] font-extrabold uppercase tracking-wider text-slate-400">Supporting signals</span>
          <ul className={`mt-1 mb-0 list-disc pl-4 text-2xs space-y-1 ${dark ? "text-slate-300" : "text-slate-600"}`}>
            {rec.signals.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </div>
      </div>
    </Panel>
  );
}

function CrossAlternatives({ data, dark }: { data: TradeComparisonDto; dark: boolean }) {
  const rows = data.crossAlternatives ?? [];
  return (
    <div className="flex flex-col gap-2.5">
      <span className="text-[0.62rem] font-extrabold uppercase tracking-wider text-slate-400">Other setups that pass every check</span>
      {data.switching && (
        <p className={`m-0 text-2xs ${dark ? "text-slate-300" : "text-slate-600"}`}>
          Leaving your position now: {data.switching.tradeState === "ENTERED" ? `about ${money(data.switching.exitCostCurrent)} - ` : ""}{data.switching.note}
        </p>
      )}
      {rows.length === 0 ? (
        <p className="m-0 text-2xs text-slate-400">{data.alternativesNote ?? "No other setup currently qualifies."}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-2xs">
            <thead>
              <tr className={`border-b text-left text-[0.6rem] font-extrabold uppercase tracking-wider ${dark ? "border-[#272c38] bg-[#090d16] text-slate-400" : "border-slate-200 bg-slate-50 text-slate-500"}`}>
                <th className="px-2.5 py-2">Setup</th>
                <th className="px-2.5 py-2 text-right">Fit</th>
                <th className="px-2.5 py-2">Prediction</th>
                <th className="px-2.5 py-2 text-right">Loss / Profit</th>
                <th className="px-2.5 py-2 text-right">Risk vs yours</th>
                <th className="px-2.5 py-2 text-right">Edge after costs</th>
                <th className="px-2.5 py-2 text-right">Switch cost</th>
                <th className="px-2.5 py-2 text-right">Net switch edge</th>
                <th className="px-2.5 py-2 text-right">Spread</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${dark ? "divide-slate-800" : "divide-slate-200"}`}>
              {rows.map((row) => (
                <tr key={`${row.symbol}-${row.strategy}`} className="align-top">
                  <td className="px-2.5 py-2">
                    <Link className={`font-bold hover:underline ${dark ? "text-blue-400" : "text-blue-600"}`} to={row.link}>{row.symbol} · {row.label}</Link>
                    {row.expiry && <span className="block text-slate-400">exp {row.expiry.slice(0, 10)}</span>}
                    <ul className={`mt-0.5 list-disc pl-4 ${dark ? "text-slate-300" : "text-slate-600"}`}>{row.why.map((line) => <li key={line}>{line}</li>)}</ul>
                    <ul className="mt-0.5 list-disc pl-4 text-slate-400">{row.uncertainties.map((line) => <li key={line}>{line}</li>)}</ul>
                  </td>
                  <td className="px-2.5 py-2 text-right tabular-nums">{row.modelFit}{row.confidenceLevel ? ` · ${label(row.confidenceLevel)}` : ""}</td>
                  <td className="px-2.5 py-2">{row.prediction ? `${label(row.prediction.direction)} (${row.prediction.directionConfidence})` : "—"}</td>
                  <td className="px-2.5 py-2 text-right tabular-nums">{money(row.maxLoss)} / {money(row.maxProfit)}</td>
                  <td className={`px-2.5 py-2 text-right tabular-nums ${row.maxLossDelta != null && row.maxLossDelta > 0 ? "text-amber-500" : ""}`}>
                    {row.maxLossDelta == null ? "—" : `${row.maxLossDelta > 0 ? "+" : row.maxLossDelta < 0 ? "-" : ""}${money(Math.abs(row.maxLossDelta))}`}
                  </td>
                  <td className="px-2.5 py-2 text-right tabular-nums">{money(row.netEdge)}</td>
                  <td className="px-2.5 py-2 text-right tabular-nums">{money(row.switchCost)}</td>
                  <td className={`px-2.5 py-2 text-right font-bold tabular-nums ${row.edgeAfterSwitch !== null && row.edgeAfterSwitch <= 0 ? "text-rose-500" : dark ? "text-white" : "text-slate-900"}`}>
                    {money(row.edgeAfterSwitch)}
                  </td>
                  <td className="px-2.5 py-2 text-right tabular-nums">{row.worstSpreadPercent === null ? "—" : `${row.worstSpreadPercent}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(data.excludedAlternatives?.length ?? 0) > 0 && (
        <details className="text-2xs text-slate-400">
          <summary className="cursor-pointer">Not suggested ({data.excludedAlternatives!.length}) and why</summary>
          <ul className="mt-1 list-disc pl-4">{data.excludedAlternatives!.map((row) => <li key={`${row.symbol}-${row.label}-${row.reason}`}>{row.symbol} · {row.label}: {row.reason}</li>)}</ul>
        </details>
      )}
    </div>
  );
}

function Comparison({ data, dark }: { data: TradeComparisonDto; dark: boolean }) {
  const now = data.originalNow;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 lg:grid-cols-3">
        <div className={`rounded-xl border p-3.5 ${dark ? "border-[#272c38] bg-[#090d16]" : "border-slate-200 bg-slate-50/75"}`}>
          <span className="text-[0.6rem] font-extrabold uppercase tracking-wider text-slate-400">Original (as locked)</span>
          <strong className={`mt-1 block text-sm font-extrabold ${dark ? "text-white" : "text-slate-900"}`}>{label(data.original.strategy)}</strong>
          <p className={`mt-0.5 mb-2 font-mono text-2xs ${dark ? "text-slate-300" : "text-slate-600"}`}>{data.original.legs.map(legText).join(" · ")}</p>
          <Field dark={dark} name="Score / confidence" value={`${data.original.score === null ? "—" : Math.round(data.original.score)} · ${data.original.confidenceLevel ? label(data.original.confidenceLevel) : "—"}`} />
          <Field dark={dark} name="Max profit / loss" value={`${money(data.original.maxProfit)} / ${money(data.original.maxLoss)}`} />
          <Field dark={dark} name="Reward/risk" value={ratio(data.original.riskRewardRatio)} />
          <Field dark={dark} name="Locked" value={dateTime(data.original.lockedAt)} />
        </div>

        <div className={`rounded-xl border p-3.5 ${dark ? "border-[#272c38] bg-[#090d16]" : "border-slate-200 bg-slate-50/75"}`}>
          <span className="text-[0.6rem] font-extrabold uppercase tracking-wider text-slate-400">Same legs, now</span>
          <strong className={`mt-1 mb-2 block text-sm font-extrabold ${dark ? "text-white" : "text-slate-900"}`}>
            {now.stillOffered ? "Still offered by radar" : "Not offered by radar now"}
          </strong>
          {now.dataStale ? (
            <p className="text-2xs text-amber-500">Live prices are stale or incomplete.</p>
          ) : (
            <>
              <Field dark={dark} name={now.pnlKind === "ESTIMATED" ? "Estimated P&L" : "Simulated P&L"} value={signedMoney(now.pnl)} />
              <Field dark={dark} name="Value per unit" value={price(now.valuePerUnit === null ? null : Math.abs(now.valuePerUnit))} />
            </>
          )}
          {data.currentRiskLeft != null && <Field dark={dark} name="Remaining loss (open)" value={money(data.currentRiskLeft)} />}
          <Field dark={dark} name="Radar score" value={now.currentScoreSameStrategy === null ? "—" : Math.round(now.currentScoreSameStrategy)} />
          <Field dark={dark} name="Checked" value={dateTime(now.evaluatedAt)} />
          {now.reasons.slice(0, 3).map((reason) => (
            <p key={reason} className={`mt-1 mb-0 text-2xs ${dark ? "text-slate-300" : "text-slate-600"}`}>• {reason}</p>
          ))}
        </div>

        <div className={`rounded-xl border border-dashed p-3.5 ${dark ? "border-blue-500/40 bg-blue-950/20" : "border-blue-300 bg-blue-50/40"}`}>
          <span className="text-[0.6rem] font-extrabold uppercase tracking-wider text-slate-400">Updated alternative</span>
          {data.alternative ? (
            <>
              <strong className={`mt-1 block text-sm font-extrabold ${dark ? "text-blue-400" : "text-blue-700"}`}>{label(data.alternative.strategy)}</strong>
              <p className={`mt-0.5 mb-2 font-mono text-2xs ${dark ? "text-slate-300" : "text-slate-600"}`}>
                {data.alternative.legs.map(legText).join(" · ")}{data.alternative.expiry ? ` · exp ${data.alternative.expiry.slice(0, 10)}` : ""}
              </p>
              <Field dark={dark} name="Score / confidence" value={`${Math.round(data.alternative.score)} · ${data.alternative.confidenceLevel ? label(data.alternative.confidenceLevel) : "—"}`} />
              <Field dark={dark} name={data.alternative.kind === "CREDIT" ? "Credit per unit" : "Cost per unit"} value={price(data.alternative.entryPerUnit)} />
              <Field dark={dark} name="Max profit / loss" value={`${money(data.alternative.maxProfit)} / ${money(data.alternative.maxLoss)}`} />
              <Field dark={dark} name="Est. costs" value={money(data.alternative.estimatedCosts)} />
              {data.alternative.riskNote && (
                <p className={`mt-1.5 mb-0 text-2xs ${data.alternative.maxLossDelta != null && data.alternative.maxLossDelta > 0 ? "text-amber-500" : "text-slate-400"}`}>
                  {data.alternative.riskNote}
                </p>
              )}
              {data.alternative.entryTrigger && <p className="mt-1 mb-0 text-2xs text-slate-400">Entry trigger: {data.alternative.entryTrigger}</p>}
              <ul className={`mt-1.5 mb-0 list-disc pl-4 text-2xs ${dark ? "text-slate-300" : "text-slate-600"}`}>
                {data.alternative.whyDifferent.map((line) => <li key={line}>{line}</li>)}
              </ul>
            </>
          ) : (
            <p className="mt-2 mb-0 text-sm text-slate-400">{data.noAlternativeReason ?? "No suitable alternative currently available."}</p>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-2xs">
          <thead>
            <tr className={`border-b text-left text-[0.6rem] font-extrabold uppercase tracking-wider ${dark ? "border-[#272c38] bg-[#090d16] text-slate-400" : "border-slate-200 bg-slate-50 text-slate-500"}`}>
              <th className="px-3 py-2">Assumption</th>
              <th className="px-3 py-2">At lock</th>
              <th className="px-3 py-2">Now</th>
            </tr>
          </thead>
          <tbody className={`divide-y ${dark ? "divide-slate-800" : "divide-slate-200"}`}>
            {data.assumptions.map((row) => (
              <tr key={row.name} className={row.changed ? (dark ? "bg-amber-500/10" : "bg-amber-50/75") : ""}>
                <td className={`px-3 py-2 font-semibold ${dark ? "text-slate-200" : "text-slate-800"}`}>
                  {row.name}{row.changed ? " (changed)" : ""}
                </td>
                <td className="px-3 py-2 text-slate-400">{row.then === null ? "—" : String(row.then)}</td>
                <td className={`px-3 py-2 font-semibold ${dark ? "text-white" : "text-slate-900"}`}>{row.now === null ? "—" : String(row.now)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {(data.combinedExposure || data.expiryComparison) && (
        <div className="grid gap-3 lg:grid-cols-2">
          {data.combinedExposure && (
            <div className={`rounded-xl border p-3.5 ${dark ? "border-[#272c38] bg-[#090d16]" : "border-slate-200 bg-slate-50/75"}`}>
              <span className="text-[0.6rem] font-extrabold uppercase tracking-wider text-slate-400">
                {data.combinedExposure.underlyingSymbol} exposure with other positions
              </span>
              <Field dark={dark} name="Other open positions" value={data.combinedExposure.otherPositions} />
              <Field dark={dark} name="Delta exposure now" value={money(data.combinedExposure.nowDeltaNotional)} />
              {data.combinedExposure.afterSwitchDeltaNotional !== null && <Field dark={dark} name="After switching" value={money(data.combinedExposure.afterSwitchDeltaNotional)} />}
              <Field dark={dark} name="Your limit" value={money(data.combinedExposure.limit)} />
              <p className="mt-1.5 mb-0 text-2xs text-slate-400">{data.combinedExposure.note}</p>
            </div>
          )}
          {data.expiryComparison && (
            <div className={`rounded-xl border p-3.5 ${dark ? "border-[#272c38] bg-[#090d16]" : "border-slate-200 bg-slate-50/75"}`}>
              <span className="text-[0.6rem] font-extrabold uppercase tracking-wider text-slate-400">Expiry — yours vs alternative</span>
              <Field dark={dark} name="Yours" value={`${data.expiryComparison.current.expiry.slice(0, 10)}${data.expiryComparison.current.daysLeft === null ? "" : ` · ${data.expiryComparison.current.daysLeft}d`}${data.expiryComparison.current.thetaPerDay === null ? "" : ` · decay ${signedMoney(data.expiryComparison.current.thetaPerDay)}/day`}`} />
              {data.expiryComparison.alternative?.expiry && (
                <Field dark={dark} name="Alternative" value={`${data.expiryComparison.alternative.expiry.slice(0, 10)}${data.expiryComparison.alternative.daysLeft === null ? "" : ` · ${data.expiryComparison.alternative.daysLeft}d`}${data.expiryComparison.alternative.thetaPerDay === null ? "" : ` · decay ${signedMoney(data.expiryComparison.alternative.thetaPerDay)}/day`}`} />
              )}
              {[...data.expiryComparison.current.events.map((e) => `Before expiry: ${e}`), ...(data.expiryComparison.alternative?.events ?? []).map((e) => `Before alternative: ${e}`)].map((line) => (
                <p key={line} className="mt-1 mb-0 text-2xs text-slate-400">• {line}</p>
              ))}
              <p className="mt-1.5 mb-0 text-2xs text-slate-400">{data.expiryComparison.note}</p>
            </div>
          )}
        </div>
      )}

      <CrossAlternatives data={data} dark={dark} />
      <p className="m-0 text-2xs text-slate-400">{data.note}</p>
    </div>
  );
}

function RulesEditor({ trade, dark }: { trade: LockedTradeDto; dark: boolean }) {
  const [update, state] = useUpdateTradeRulesMutation();
  const rules = trade.effectiveRules;
  const [target, setTarget] = useState(String(Math.round(rules.targetPnl)));
  const [arm, setArm] = useState(String(Math.round(rules.protectArmPnl)));
  const [giveBack, setGiveBack] = useState(String(rules.giveBackPercent));
  const [lossAlert, setLossAlert] = useState(String(Math.round(Math.abs(rules.lossAlertPnl))));
  const [reminders, setReminders] = useState(rules.expiryReminderHours.join(", "));
  const [message, setMessage] = useState<string | null>(null);
  const save = async () => {
    setMessage(null);
    try {
      await update({
        id: trade.id,
        rules: {
          targetPnl: Number(target) || null,
          protectArmPnl: Number(arm) || null,
          giveBackPercent: Number(giveBack) || null,
          lossAlertPnl: Number(lossAlert) ? -Math.abs(Number(lossAlert)) : null,
          expiryReminderHours: reminders.split(",").map((value) => Number(value.trim())).filter((value) => value > 0),
        },
      }).unwrap();
      setMessage("Saved - applies from next pass.");
    } catch (error) {
      setMessage(apiError(error, "Could not save rules."));
    }
  };
  const input = (value: string, set: (v: string) => void, name: string) => (
    <label
      className={`flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-2xs ${
        dark ? "border-[#272c38] bg-[#090d16] text-slate-300" : "border-slate-200 bg-slate-50/75 text-slate-700"
      }`}
    >
      <span className="font-semibold">{name}</span>
      <input
        inputMode="decimal"
        value={value}
        onChange={(event) => set(event.target.value)}
        className={`w-24 rounded-lg border px-2 py-1 text-right font-mono text-xs font-bold outline-none ${
          dark ? "border-[#363d4d] bg-[#0f1522] text-white focus:border-blue-500" : "border-slate-300 bg-white text-slate-900 focus:border-blue-500"
        }`}
      />
    </label>
  );
  return (
    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
      {input(target, setTarget, "Profit target (₹)")}
      {input(arm, setArm, "Protect profit from (₹)")}
      {input(giveBack, setGiveBack, "Give back alert (%)")}
      {input(lossAlert, setLossAlert, "Warn at loss (₹)")}
      {input(reminders, setReminders, "Expiry reminders (hrs)")}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:brightness-110 disabled:opacity-50 cursor-pointer"
          disabled={state.isLoading}
          onClick={() => void save()}
        >
          <Save size={13} aria-hidden /> {state.isLoading ? "Saving…" : "Save rules"}
        </button>
        {message && <span className="text-2xs text-slate-400" role="status">{message}</span>}
      </div>
      <p className="m-0 text-2xs text-slate-400 sm:col-span-2 lg:col-span-3">
        Plan risk limit: <strong className={dark ? "text-slate-200" : "text-slate-700"}>{money(rules.stopPnl)}</strong>. Stale-data, invalidation &amp; risk-limit alerts always apply.
      </p>
    </div>
  );
}

function HistoryTimeline({ items, dark }: { items: TradeHistoryEventItem[]; dark: boolean }) {
  if (!items.length) return <p className="m-0 text-2xs text-slate-400">No history yet.</p>;
  return (
    <ol
      className={`relative m-0 flex list-none flex-col gap-2 pl-0 before:absolute before:left-[11px] before:top-3 before:bottom-3 before:w-px before:content-[''] ${
        dark ? "before:bg-slate-800" : "before:bg-slate-200"
      }`}
    >
      {items.map((event) => {
        const isExit = event.kind.includes("EXIT");
        const isGood = event.pnl !== null && event.pnl > 0;
        const isBad = event.pnl !== null && event.pnl < 0;
        return (
          <li
            key={event.id}
            className={`relative flex items-start gap-2.5 rounded-xl border px-3 py-2 text-2xs ${
              dark ? "border-[#272c38] bg-[#090d16]" : "border-slate-200/85 bg-slate-50/75"
            }`}
          >
            <span
              className={`relative z-10 mt-1 h-2.5 w-2.5 shrink-0 rounded-full ring-4 ${
                isGood
                  ? "bg-emerald-500 ring-emerald-500/15"
                  : isBad
                    ? "bg-rose-500 ring-rose-500/15"
                    : isExit
                      ? "bg-amber-500 ring-amber-500/15"
                      : "bg-blue-500 ring-blue-500/15"
              }`}
              aria-hidden
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <strong className={dark ? "text-white" : "text-slate-900"}>{label(event.kind)}</strong>
                <time className="text-[0.6rem] font-medium text-slate-400 tabular-nums">{dateTime(event.createdAt)}</time>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[0.64rem]">
                {event.fromStatus && event.toStatus && (
                  <span className={dark ? "text-slate-300" : "text-slate-600"}>
                    {label(event.fromStatus)} → {label(event.toStatus)}
                  </span>
                )}
                {event.pnl !== null && (
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono font-bold tabular-nums ${
                      event.pnl > 0
                        ? "bg-emerald-500/15 text-emerald-500"
                        : event.pnl < 0
                          ? "bg-rose-500/15 text-rose-500"
                          : "bg-slate-500/15 text-slate-400"
                    }`}
                  >
                    P&amp;L {signedMoney(event.pnl)}
                  </span>
                )}
                {event.spot !== null && (
                  <span className="font-mono text-slate-400 tabular-nums">spot {price(event.spot)}</span>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Partially filled legged position notice. */
function LeggedNotice({ trade, dark }: { trade: LockedTradeDto; dark: boolean }) {
  const [recordFill, state] = useRecordLegFillMutation();
  const open = trade.legs.map((leg, index) => ({ leg, index, filled: trade.legLots?.[index] ?? trade.lots })).filter((row) => row.filled < trade.lots);
  const [index, setIndex] = useState(open[0]?.index ?? 0);
  const [lots, setLots] = useState("");
  const [fillPrice, setFillPrice] = useState("");
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const row = open.find((r) => r.index === index) ?? open[0];
  if (!row) return null;
  const missing = trade.lots - row.filled;
  const lotsValue = Number(lots || missing);
  const priceValue = Number(fillPrice);
  const valid = Number.isInteger(lotsValue) && lotsValue >= 1 && lotsValue <= missing && Number.isFinite(priceValue) && priceValue > 0;
  const submit = async () => {
    setMessage(null);
    try {
      await recordFill({ id: trade.id, index: row.index, lots: lotsValue, price: priceValue }).unwrap();
      setLots("");
      setFillPrice("");
      setMessage({ text: "Fill recorded.", tone: "ok" });
    } catch (error) {
      setMessage({ text: apiError(error, "Could not record the fill."), tone: "error" });
    }
  };
  return (
    <section
      className={`rounded-[18px] border p-4 ${
        dark ? "border-rose-500/40 bg-rose-950/35 text-slate-100" : "border-rose-300 bg-rose-50 text-slate-900"
      }`}
      aria-label="Partly filled position"
    >
      <strong className="text-xs font-extrabold text-rose-500">Only part of this strategy is filled</strong>
      <p className={`mt-1 mb-0 text-2xs ${dark ? "text-slate-300" : "text-slate-700"}`}>
        {open.map((r) => `${legText(r.leg)}: ${r.filled} of ${trade.lots} lots`).join(" · ")}. Fill the rest in your broker, then record it here.
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-2.5 text-2xs">
        {open.length > 1 && (
          <label className="flex flex-col gap-1 text-slate-400">
            Leg
            <select
              value={row.index}
              onChange={(event) => setIndex(Number(event.target.value))}
              className={`rounded-lg border px-2.5 py-1.5 text-xs ${dark ? "border-[#363d4d] bg-[#090d16] text-white" : "border-slate-300 bg-white text-slate-900"}`}
            >
              {open.map((r) => <option key={r.index} value={r.index}>{legText(r.leg)}</option>)}
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1 text-slate-400">
          Lots filled now
          <input
            inputMode="numeric"
            aria-label="Lots filled now"
            placeholder={String(missing)}
            value={lots}
            onChange={(event) => setLots(event.target.value)}
            className={`w-20 rounded-lg border px-2.5 py-1.5 text-xs ${dark ? "border-[#363d4d] bg-[#090d16] text-white" : "border-slate-300 bg-white text-slate-900"}`}
          />
        </label>
        <label className="flex flex-col gap-1 text-slate-400">
          At price
          <input
            inputMode="decimal"
            aria-label="Fill price"
            placeholder="price"
            value={fillPrice}
            onChange={(event) => setFillPrice(event.target.value)}
            className={`w-24 rounded-lg border px-2.5 py-1.5 text-xs ${dark ? "border-[#363d4d] bg-[#090d16] text-white" : "border-slate-300 bg-white text-slate-900"}`}
          />
        </label>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-blue-600 px-3.5 py-2 text-2xs font-bold text-white shadow-sm disabled:opacity-45 cursor-pointer"
          disabled={!valid || state.isLoading}
          onClick={() => void submit()}
        >
          <ClipboardCheck size={13} aria-hidden /> {state.isLoading ? "Recording…" : "Record fill"}
        </button>
        {message && <span className={message.tone === "error" ? "text-rose-500" : "text-slate-400"} role="status">{message.text}</span>}
      </div>
    </section>
  );
}

export function LockedTradeDetailPage() {
  const { id = "" } = useParams();
  const { dark } = useAppTheme();
  const { data, isLoading, isError } = useGetLockedTradeQuery(id, { skipPollingIfUnfocused: true, pollingInterval: 15_000 });
  const { data: historyData } = useGetTradeHistoryQuery({ id }, { skip: !id });
  const [pause, pauseState] = usePauseTradeMutation();
  const [resume, resumeState] = useResumeTradeMutation();
  const [reconcile, reconcileState] = useReconcileTradeMutation();
  const [compare, compareState] = useLazyGetTradeComparisonQuery({ skipPollingIfUnfocused: true, pollingInterval: 15_000 });
  const [dialog, setDialog] = useState<"enter" | "close" | "unlock" | "roll" | null>(null);
  const [closeLots, setCloseLots] = useState<number | null>(null);
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const [params] = useSearchParams();
  const handledLink = useRef(false);
  const tradeState = data?.trade.tradeState;
  const comparisonPosition = compareState.data?.position;
  const comparisonMatchesPosition = (!compareState.data?.switching || compareState.data.switching.tradeState === tradeState)
    && (!comparisonPosition || (comparisonPosition.id === id && comparisonPosition.tradeState === tradeState && comparisonPosition.lots === data?.trade.lots && comparisonPosition.exitedLots === data?.trade.exitedLots));

  useEffect(() => {
    if (handledLink.current || !tradeState) return;
    handledLink.current = true;
    if (params.get("compare") === "1") void compare(id);
    if (params.get("action") === "exit" && tradeState === "ENTERED") setDialog("close");
  }, [params, tradeState, compare, id]);

  if (isLoading) {
    return (
      <div className="page p-6">
        <div className={`h-40 animate-pulse rounded-[22px] border ${dark ? "border-[#272c38] bg-[#0f1522]" : "border-slate-200 bg-white"}`} />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="page p-6">
        <Link className={`inline-flex items-center gap-1.5 text-sm font-bold no-underline ${dark ? "text-blue-400 hover:underline" : "text-blue-600 hover:underline"}`} to="/trades">
          <ArrowLeft size={14} /> Watchlist
        </Link>
        <p className={`mt-3 text-sm ${dark ? "text-slate-400" : "text-slate-600"}`}>This locked trade was not found.</p>
      </div>
    );
  }

  const { trade, alerts, missingControls = [] } = data;
  const snap = trade.snapshot;
  const current = trade.current;
  const final = FINAL.has(trade.monitorStatus);
  const historyEvents = historyData?.items ?? [];

  const run = async (action: () => Promise<unknown>, ok: string) => {
    setMessage(null);
    try {
      await action();
      setMessage({ text: ok, tone: "ok" });
    } catch (error) {
      setMessage({ text: apiError(error, "That did not go through."), tone: "error" });
    }
  };

  // Pure SVG Peak/Trough excursion gauge for right rail
  const hasPeakTrough = trade.peakPnl !== null && trade.troughPnl !== null && trade.peakPnl > trade.troughPnl;
  const curMarkerVal = trade.realizedPnl ?? trade.pnl.value;
  const peakZeroPct = hasPeakTrough ? Math.min(96, Math.max(4, ((0 - trade.troughPnl!) / (trade.peakPnl! - trade.troughPnl!)) * 100)) : 50;
  const peakCurPct = hasPeakTrough && curMarkerVal !== null
    ? Math.min(96, Math.max(4, ((curMarkerVal - trade.troughPnl!) / (trade.peakPnl! - trade.troughPnl!)) * 100))
    : null;

  const secondaryBtn = `inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-2xs font-bold transition-colors disabled:opacity-45 cursor-pointer ${
    dark
      ? "border-[#363d4d] bg-[#0b101b] text-slate-200 hover:border-blue-400/60 hover:text-blue-200"
      : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
  }`;

  const settingsChangedKeys = (trade.settingsChangedSinceLock ?? [])
    .map((entry) => entry.trim().split(/[\s:{]+/)[0])
    .filter(Boolean);

  return (
    <div data-dashboard-themed="true" className="page relative flex flex-col gap-5 pt-4 pb-12">
      {/* Ambient radial glow */}
      <div
        className={`pointer-events-none absolute -inset-x-6 -top-4 h-[380px] ${
          dark
            ? "bg-transparent"
            : "bg-transparent"
        }`}
        aria-hidden
      />

      {/* ════════════════════════════════════════════════════════════════
          ZONE 1: COMPACT COCKPIT COMMAND HEADER + ACTIONS BAR
      ════════════════════════════════════════════════════════════════ */}
      <header
        className={`relative z-10 overflow-hidden rounded-[22px] border ${
          dark
            ? "border-[#272c38] bg-transparent"
            : "border-slate-300/80 bg-transparent"
        }`}
      >
        <div className="h-[2.5px] w-full bg-gradient-to-r from-blue-500 via-blue-500 to-emerald-500" aria-hidden />

        <div className="relative z-10 flex flex-col gap-3.5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/trades"
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[0.65rem] font-bold no-underline transition-colors ${
                dark
                  ? "border-[#363d4d] bg-slate-800/80 text-blue-400 hover:border-blue-400/60"
                  : "border-slate-200 bg-white text-blue-700 hover:border-blue-300"
              }`}
            >
              <ArrowLeft size={12} aria-hidden /> Locked trades · Watchlist
            </Link>

            <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Trade actions">
              {trade.tradeState === "IDEA" && !final && (
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 px-3.5 py-1.5 text-2xs font-bold text-white shadow-sm hover:brightness-110 cursor-pointer"
                  onClick={() => setDialog("enter")}
                >
                  <ShoppingCart size={13} aria-hidden /> I placed this trade
                </button>
              )}
              {trade.tradeState === "ENTERED" && (
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-rose-500 px-3.5 py-1.5 text-2xs font-bold text-white shadow-sm hover:brightness-110 cursor-pointer"
                  onClick={() => setDialog("close")}
                >
                  <HandCoins size={13} aria-hidden /> Record a broker close
                </button>
              )}
              <button
                type="button"
                className={secondaryBtn}
                disabled={compareState.isFetching || final}
                onClick={() => {
                  void compare(trade.id);
                  document.getElementById("compare")?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                <GitCompareArrows size={13} aria-hidden /> Compare alternatives
              </button>
              {trade.tradeState === "ENTERED" && (
                <button
                  type="button"
                  className={secondaryBtn}
                  disabled={reconcileState.isLoading}
                  onClick={() => void run(() => reconcile(trade.id).unwrap(), "Checked against your broker positions.")}
                >
                  <ShieldCheck size={13} aria-hidden /> {reconcileState.isLoading ? "Checking broker…" : "Check broker"}
                </button>
              )}
              {!final && !trade.paused && (
                <button
                  type="button"
                  className={secondaryBtn}
                  disabled={pauseState.isLoading}
                  onClick={() => void run(() => pause(trade.id).unwrap(), "Monitoring paused.")}
                >
                  <BellOff size={13} aria-hidden /> Pause alerts
                </button>
              )}
              {!final && trade.paused && (
                <button
                  type="button"
                  className={secondaryBtn}
                  disabled={resumeState.isLoading}
                  onClick={() => void run(() => resume(trade.id).unwrap(), "Monitoring resumed.")}
                >
                  <BellRing size={13} aria-hidden /> Resume alerts
                </button>
              )}
              {trade.lockKind === "STRATEGY" && !final && (
                <button type="button" className={secondaryBtn} onClick={() => setDialog("roll")}>
                  <Repeat size={13} aria-hidden /> Roll / replace
                </button>
              )}
              {(trade.tradeState === "IDEA" || trade.monitorStatus === "EXPIRED" || trade.tradeState === "EXITED") && trade.monitorStatus !== "ARCHIVED" && (
                <button type="button" className={secondaryBtn} onClick={() => setDialog("unlock")}>
                  <EyeOff size={13} aria-hidden /> Stop monitoring
                </button>
              )}
              <Link
                className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-2xs font-bold no-underline transition-colors ${
                  dark
                    ? "border-blue-500/35 bg-blue-500/15 text-blue-200 hover:bg-blue-500/25"
                    : "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
                }`}
                to={`/opportunity/${trade.underlyingSymbol}/${trade.strategy}`}
              >
                Current opportunity <ArrowUpRight size={13} aria-hidden />
              </Link>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-start gap-3">
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border text-xs font-extrabold ${
                  dark ? "border-blue-500/35 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-700"
                }`}
                aria-hidden
              >
                {trade.underlyingSymbol.slice(0, 2)}
              </span>
              <div className="min-w-0">
                <h1 className={`m-0 text-xl font-extrabold tracking-tight sm:text-2xl ${dark ? "text-white" : "text-slate-950"}`}>
                  {trade.underlyingSymbol} <span className={`font-semibold ${dark ? "text-slate-400" : "text-slate-500"}`}>· {lockTitle(trade)}</span>
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <StatusChip trade={trade} detail />
                  <span className={`rounded-full border px-2.5 py-0.5 text-2xs font-semibold ${dark ? "border-[#363d4d] bg-slate-800/80 text-slate-300" : "border-slate-200 bg-slate-50 text-slate-700"}`}>
                    {STATE_LABEL[trade.tradeState]}
                  </span>
                  {trade.tradeState !== "IDEA" && (
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-2xs font-semibold ${
                        trade.verification === "BROKER_MATCHED"
                          ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-400"
                          : dark ? "border-[#363d4d] bg-slate-800/60 text-slate-400" : "border-slate-200 bg-slate-50 text-slate-500"
                      }`}
                    >
                      {trade.verification === "BROKER_MATCHED" ? "Broker-verified" : label(trade.verification)}
                    </span>
                  )}
                  <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-2xs font-semibold ${dark ? "border-[#363d4d] bg-slate-800/60 text-slate-300" : "border-slate-200 bg-slate-50 text-slate-600"}`}>
                    <CalendarClock size={11} className="text-blue-400" aria-hidden />
                    exp {trade.nearestExpiry} · {timeToExpiry(trade.nearestExpiry)}
                  </span>
                </div>
              </div>
            </div>

            {message && (
              <span className={`text-2xs font-semibold ${message.tone === "error" ? "text-rose-500" : "text-emerald-500"}`} role="status">
                {message.text}
              </span>
            )}
          </div>
        </div>
      </header>

      {dialog === "enter" && <EnterTradeDialog trade={trade} onClose={() => setDialog(null)} />}
      {dialog === "close" && <CloseTradeDialog trade={trade} initialLots={closeLots} onClose={() => { setDialog(null); setCloseLots(null); }} />}
      {dialog === "unlock" && <UnlockDialog trade={trade} onClose={() => setDialog(null)} />}
      {dialog === "roll" && <RollDialog trade={trade} onClose={() => setDialog(null)} />}

      {/* Banners (compact horizontal callouts) */}
      {trade.autoPilot && (
        <section
          className={`relative z-10 rounded-[16px] border px-4 py-2.5 text-xs ${
            dark ? "border-blue-500/35 bg-blue-950/25 text-slate-200" : "border-blue-200 bg-blue-50/75 text-slate-800"
          }`}
          aria-label="Auto-pilot exit rule"
        >
          <AutoPilotLevelsLine trade={trade} />
          <p className={`mt-1 mb-0 text-2xs ${dark ? "text-slate-300" : "text-slate-600"}`}>{trade.autoPilot.detail}</p>
        </section>
      )}

      {trade.legged && trade.tradeState === "ENTERED" && <LeggedNotice trade={trade} dark={dark} />}

      {!final && trade.tradeState === "ENTERED" && missingControls.length > 0 && (
        <section
          className={`relative z-10 rounded-[16px] border p-3.5 ${
            dark ? "border-amber-500/40 bg-amber-500/10 text-amber-100" : "border-amber-300 bg-amber-50 text-amber-950"
          }`}
          aria-label="Missing risk controls"
        >
          <strong className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-500">
            <ShieldAlert size={14} aria-hidden /> Risk controls missing for this trade
          </strong>
          <ul className="mt-1 mb-1 list-disc pl-4 text-2xs space-y-0.5">{missingControls.map((line) => <li key={line}>{line}</li>)}</ul>
          <Link className={`text-2xs font-bold hover:underline ${dark ? "text-blue-400" : "text-blue-700"}`} to="/preferences">Set them in preferences →</Link>
        </section>
      )}

      {(trade.rolledFrom || trade.rolledTo || (trade.settingsChangedSinceLock?.length ?? 0) > 0 || (trade.rulesetVersion && trade.currentRulesetVersion && trade.rulesetVersion !== trade.currentRulesetVersion)) && (
        <div
          className={`relative z-10 flex flex-col gap-1 rounded-[16px] border px-4 py-2.5 text-2xs ${
            dark ? "border-[#272c38] bg-[#0f1522] text-slate-300" : "border-slate-200 bg-slate-50 text-slate-600"
          }`}
        >
          {trade.rolledFrom && (
            <span>Rolled from <Link className={`font-bold hover:underline ${dark ? "text-blue-400" : "text-blue-600"}`} to={`/trades/${trade.rolledFrom}`}>an earlier trade</Link>.</span>
          )}
          {trade.rolledTo && (
            <span>Rolled to <Link className={`font-bold hover:underline ${dark ? "text-blue-400" : "text-blue-600"}`} to={`/trades/${trade.rolledTo}`}>a newer trade</Link>.</span>
          )}
          {(trade.settingsChangedSinceLock?.length ?? 0) > 0 && (
            <details className="text-[0.68rem]">
              <summary className="cursor-pointer font-semibold">
                Alert settings changed since lock ({settingsChangedKeys.join(", ") || `${trade.settingsChangedSinceLock!.length} change(s)`}) — monitor uses your current settings.
              </summary>
              <p className="mt-1 mb-0 break-all font-mono text-[0.62rem] text-slate-400">
                {trade.settingsChangedSinceLock!.join(" · ")}
              </p>
            </details>
          )}
          {trade.rulesetVersion && trade.currentRulesetVersion && trade.rulesetVersion !== trade.currentRulesetVersion && (
            <span title={`Rules ${trade.rulesetVersion} at lock, ${trade.currentRulesetVersion} now`}>
              Monitoring rules were updated since lock — legs, entry, target and risk limit remain unchanged.
            </span>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════
          ZONE 2: ASYMMETRIC COCKPIT WORKSPACE
          Left (Analytics, Trajectory, Legs, Snapshot, Compare, Rules)
          Right Sticky Rail (Live P&L Pod, Excursion Meter, Alerts, History)
      ════════════════════════════════════════════════════════════════ */}
      <div className="relative z-10 grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.58fr)_minmax(360px,1fr)]">

        {/* ── LEFT PRIMARY WORKSPACE ── */}
        <div className="flex min-w-0 flex-col gap-5">
          <PerformanceAndRealizedPanel trade={trade} events={historyEvents} dark={dark} />

          {current?.recommendation && (
            <RecommendationPanel
              rec={current.recommendation}
              trade={trade}
              dark={dark}
              onClosePosition={(lots) => {
                setCloseLots(lots ?? null);
                setDialog("close");
              }}
            />
          )}

          <Panel title="Legs · original vs now" icon={Layers} accent="indigo" dark={dark}>
            <LegsTable trade={trade} dark={dark} />
            {trade.tradeState === "ENTERED" && trade.verificationNote && (
              <p className="mt-2.5 mb-0 text-2xs text-slate-400">Broker check: {trade.verificationNote}</p>
            )}
          </Panel>

          {/* Compact Bento Snapshot vs Live Monitoring */}
          <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-2">
            <Panel
              title="Original recommendation"
              icon={CheckCircle2}
              accent="indigo"
              dark={dark}
              aside={<span className="text-[0.64rem] font-semibold text-slate-400">locked {dateTime(trade.lockedAt)}</span>}
            >
              {snap ? (
                <div className="flex flex-col gap-3">
                  <div className="grid grid-cols-2 gap-2">
                    <MetricTile dark={dark} label="Score · Fit" value={`${Math.round(snap.score)} · ${snap.confidenceLevel ? label(snap.confidenceLevel) : "—"}`} />
                    <MetricTile dark={dark} label="Spot at lock" value={price(snap.spot)} />
                    <MetricTile dark={dark} label="Mean IV" value={snap.ivMean ? `${(snap.ivMean * 100).toFixed(1)}%` : "—"} />
                    <MetricTile dark={dark} label="Max Loss" value={money(snap.maxLoss)} tone="loss" />
                  </div>

                  <div className="flex flex-col">
                    <Field dark={dark} name="Direction · market state" value={`${snap.direction ? label(snap.direction) : "—"} · ${snap.marketState ? label(snap.marketState) : "—"}`} />
                    <Field dark={dark} name="Regime" value={snap.regime ? `${label(snap.regime.sentiment)} / ${label(snap.regime.condition)}` : "—"} />
                    <Field dark={dark} name="Net Greeks (Δ / Θ / V)" value={snap.netGreeks ? `${snap.netGreeks.delta.toFixed(2)} / ${snap.netGreeks.theta.toFixed(2)} / ${snap.netGreeks.vega.toFixed(2)}` : "—"} />
                    <Field dark={dark} name="Expected edge" value={snap.expectedEdge ? `${money(snap.expectedEdge.netEdge)} (${(snap.expectedEdge.edgePerRisk * 100).toFixed(1)}%)` : "—"} />
                    <Field dark={dark} name="Max profit / loss" value={`${money(snap.maxProfit)} / ${money(snap.maxLoss)}`} />
                    <Field dark={dark} name="R:R · Breakeven" value={`${snap.riskRewardRatio ?? "—"} · ${snap.breakevens.map((b) => price(b)).join(", ") || "—"}`} />
                    <Field dark={dark} name="Margin / capital" value={`${money(snap.marginRequired)} / ${money(snap.capitalPerLot)}`} />
                    <Field dark={dark} name="Target / risk limit" value={`${money(trade.exitPlan.targetPnl)} / ${money(trade.exitPlan.stopPnl)} / lot`} />
                    <Field dark={dark} name="Event risk" value={snap.eventRisk ? `${snap.eventRisk.name} (${label(snap.eventRisk.riskLevel)})` : "none"} />
                    <Field dark={dark} name="Risk profile" value={label(snap.riskProfile)} />
                    <Field dark={dark} name="Data time" value={dateTime(snap.dataTimestamp)} />
                  </div>

                  {snap.entryTrigger && <p className={`m-0 text-2xs ${dark ? "text-slate-300" : "text-slate-600"}`}>Entry trigger: {snap.entryTrigger}</p>}
                  {snap.invalidationConditions.length > 0 && (
                    <p className={`m-0 text-2xs ${dark ? "text-slate-300" : "text-slate-600"}`}>Invalidates if: {snap.invalidationConditions.slice(0, 3).join("; ")}</p>
                  )}
                  {(snap.missing.length > 0 || snap.dataQuality.issues.length > 0) && (
                    <div className={`rounded-xl border px-3 py-2 text-[0.66rem] leading-relaxed ${dark ? "border-amber-500/35 bg-amber-500/10 text-amber-200" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
                      Data gaps at lock: {[...snap.missing, ...snap.dataQuality.issues].join("; ")}
                    </div>
                  )}
                </div>
              ) : (
                <p className="m-0 text-2xs text-slate-400">Tracked before snapshots were recorded — only legs and exit plan are available.</p>
              )}
            </Panel>

            <Panel
              title="Current monitoring"
              icon={Activity}
              accent="emerald"
              dark={dark}
              aside={<span className="text-[0.64rem] font-semibold text-slate-400">{current ? `checked ${timeAgo(current.evaluatedAt)}` : "waiting for check"}</span>}
            >
              <div className="flex flex-col gap-3">
                {/* Always show summary KPI tiles for Excursions & Outcome so panel is balanced even when closed */}
                <div className="grid grid-cols-2 gap-2">
                  <MetricTile dark={dark} label="Peak P&L seen" value={signedMoney(trade.peakPnl)} tone={(trade.peakPnl ?? 0) >= 0 ? "profit" : "loss"} />
                  <MetricTile dark={dark} label="Lowest P&L seen" value={signedMoney(trade.troughPnl)} tone={(trade.troughPnl ?? 0) >= 0 ? "profit" : "loss"} />
                  {trade.realizedPnl !== null && (
                    <MetricTile dark={dark} label="Realized net" value={signedMoney(trade.realizedPnl)} tone={trade.realizedPnl >= 0 ? "profit" : "loss"} />
                  )}
                  {trade.missedProfitEstimate !== null && (
                    <MetricTile dark={dark} label="Missed profit est." value={money(trade.missedProfitEstimate)} tone="warn" />
                  )}
                </div>

                {current ? (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <MetricTile dark={dark} label="Underlying now" value={price(current.spot)} />
                      <MetricTile
                        dark={dark}
                        label={trade.pnl.pnlNetExecutable !== undefined ? "Close net" : "Mid P&L"}
                        value={trade.pnl.pnlNetExecutable !== undefined ? signedMoney(trade.pnl.pnlNetExecutable) : signedMoney(current.pnlMid)}
                        tone={onlyEntryCost(trade, trade.pnl.pnlNetExecutable ?? current.pnlMid ?? null) ? "neutral" : (trade.pnl.pnlNetExecutable ?? current.pnlMid ?? 0) >= 0 ? ((trade.pnl.pnlNetExecutable ?? current.pnlMid) === null ? "neutral" : "profit") : "loss"}
                      />
                      <MetricTile dark={dark} label="IV change" value={current.ivChangePercent === null ? "—" : `${current.ivChangePercent > 0 ? "+" : ""}${current.ivChangePercent}%`} />
                      <MetricTile dark={dark} label="Net delta" value={current.netDelta ?? "—"} />
                    </div>

                    <ul className={`m-0 list-disc pl-4 text-2xs space-y-1 ${dark ? "text-slate-200" : "text-slate-800"}`}>
                      {current.reasons.map((reason) => <li key={reason}>{reason}</li>)}
                    </ul>

                    <div className="flex flex-col">
                      <Field dark={dark} name="Strategy value" value={trade.dataStale || current.valuePerUnit === null ? "—" : price(Math.abs(current.valuePerUnit))} />
                      {trade.pnl.pnlNetExecutable !== undefined && trade.pnl.costs && (
                        <Field
                          dark={dark}
                          name="Exit costs"
                          value={trade.pnl.costs.total === null ? "—" : `${money(trade.pnl.costs.total)} (${[trade.pnl.costs.entrySpread ? `entry ${money(trade.pnl.costs.entrySpread)}` : null, trade.pnl.costs.exitSpread !== null ? `exit ${money(trade.pnl.costs.exitSpread)}` : null, `charges ${money(trade.pnl.costs.charges)}`].filter(Boolean).join(" + ")})`}
                        />
                      )}
                      <Field dark={dark} name="Remaining R:R" value={current.remainingRiskReward ?? "—"} />
                      <Field dark={dark} name="Radar now" value={current.radar ? `${current.radar.score === null ? "not offering" : `score ${Math.round(current.radar.score)}`}${current.radar.live ? "" : " (not live)"}` : "no radar data"} />
                      <Field dark={dark} name="Last good data" value={timeAgo(trade.lastQuoteAt)} />
                    </div>
                  </>
                ) : (
                  <div className={`rounded-xl border px-3 py-2.5 text-2xs ${dark ? "border-[#272c38] bg-[#090d16] text-slate-300" : "border-slate-200 bg-slate-50 text-slate-600"}`}>
                    {final
                      ? "Position monitoring concluded — summary reflects final recorded excursions and fill outcome."
                      : "The monitor checks every few seconds during market hours."}
                  </div>
                )}

                <div className={`border-t pt-2 ${dark ? "border-[#272c38]" : "border-slate-200"}`}>
                  <Field dark={dark} name={trade.pnl.pnlNetExecutable !== undefined ? "Peak / lowest (pre-charges)" : "Peak / lowest"} value={`${signedMoney(trade.peakPnl)} / ${signedMoney(trade.troughPnl)}`} />
                  <Field dark={dark} name="Target reached" value={trade.targetReachedAt ? dateTime(trade.targetReachedAt) : "not yet"} />
                  {trade.realizedPnl !== null && <Field dark={dark} name="Realized (after charges)" value={signedMoney(trade.realizedPnl)} />}
                  {trade.missedProfitEstimate !== null && <Field dark={dark} name="Missed-profit est." value={money(trade.missedProfitEstimate)} />}
                  <Field dark={dark} name="Last good data" value={timeAgo(trade.lastQuoteAt)} />
                  {trade.expiryOutcome && (
                    <p className="mt-2 mb-0 text-2xs text-slate-400">
                      Expiry: {trade.expiryOutcome.resolved ? `estimated ${signedMoney(trade.expiryOutcome.pnlEstimate)} at spot ${price(trade.expiryOutcome.spotAtExpiry)}. ` : ""}{trade.expiryOutcome.note}
                    </p>
                  )}
                </div>
              </div>
            </Panel>
          </div>

          <div id="compare" />
          <Panel
            title="Original vs current market"
            icon={GitCompareArrows}
            accent="cyan"
            dark={dark}
            aside={
              <button type="button" className={secondaryBtn} disabled={compareState.isFetching} onClick={() => void compare(trade.id)}>
                {compareState.isFetching ? "Comparing…" : compareState.data ? "Refresh comparison" : "Compare now"}
              </button>
            }
          >
            {compareState.data && comparisonMatchesPosition ? (
              <Comparison data={compareState.data} dark={dark} />
            ) : compareState.data && !comparisonMatchesPosition ? (
              <p className="m-0 text-2xs text-slate-400">Position changed. Refresh the comparison to see updated data.</p>
            ) : compareState.isError ? (
              <p className="m-0 text-2xs text-rose-500">{apiError(compareState.error, "Could not compare right now.")}</p>
            ) : (
              <p className={`m-0 text-2xs ${dark ? "text-slate-300" : "text-slate-600"}`}>
                Re-evaluates the market for your profile and shows the original, the same legs now, and — if one independently passes every check — an alternative setup side by side.
              </p>
            )}
          </Panel>

          {!final && (
            <Panel title="Alert rules for this trade" icon={BellRing} accent="amber" dark={dark}>
              <RulesEditor key={JSON.stringify(trade.alertRules)} trade={trade} dark={dark} />
            </Panel>
          )}
        </div>

        {/* ── RIGHT STICKY INTELLIGENCE RAIL ── */}
        <aside className="flex min-w-0 flex-col gap-5 xl:sticky xl:top-4">
          {/* Pinned Performance & Excursion Summary Pod */}
          <Panel title="Position Performance" icon={TrendingUp} accent={trade.realizedPnl === null && onlyEntryCost(trade, trade.pnl.value) ? "indigo" : (trade.realizedPnl ?? trade.pnl.value ?? 0) >= 0 ? "emerald" : "rose"} dark={dark}>
            <div className="flex flex-col gap-3">
              <div className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 ${dark ? "border-[#272c38] bg-[#090d16]" : "border-slate-200 bg-slate-50/75"}`}>
                <div className="min-w-0">
                  <span className="block text-[0.58rem] font-extrabold uppercase tracking-wider text-slate-400">Size · Lots</span>
                  <strong className={`text-sm font-extrabold tabular-nums ${dark ? "text-white" : "text-slate-900"}`}>
                    {trade.lots} lot{trade.lots === 1 ? "" : "s"} ({trade.exitedLots} closed)
                  </strong>
                  <span className="mt-0.5 block text-[0.64rem] text-slate-400">Max loss {money(trade.maxLoss)}</span>
                </div>
                <PnlFigure trade={trade} size="lg" />
              </div>

              <div className={dark ? "[&>*]:rounded-xl [&>*]:border [&>*]:border-[#272c38] [&>*]:bg-[#090d16] [&>*]:p-3" : "[&>*]:rounded-xl [&>*]:border [&>*]:border-slate-200 [&>*]:bg-slate-50/75 [&>*]:p-3"}>
                <LockedProfitSummary trade={trade} />
              </div>

              {hasPeakTrough && (
                <div className={`rounded-xl border px-3.5 py-2.5 ${dark ? "border-[#272c38] bg-[#090d16]" : "border-slate-200 bg-slate-50/75"}`}>
                  <div className="mb-1.5 flex items-center justify-between text-[0.62rem] font-bold tabular-nums">
                    <span className="text-rose-500">Low {signedMoney(trade.troughPnl)}</span>
                    <span className="uppercase tracking-wider text-slate-400">Excursion · {curMarkerVal !== null ? `Final ${signedMoney(curMarkerVal)}` : "Live"}</span>
                    <span className="text-emerald-500">Peak {signedMoney(trade.peakPnl)}</span>
                  </div>
                  <svg viewBox="0 0 100 12" preserveAspectRatio="none" className="block h-3 w-full overflow-visible" aria-hidden>
                    <defs>
                      <linearGradient id={`pt-${trade.id}-${dark ? "d" : "l"}`} x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor={dark ? "#be123c" : "#fecdd3"} />
                        <stop offset={`${peakZeroPct}%`} stopColor={dark ? "#334155" : "#e2e8f0"} />
                        <stop offset="100%" stopColor={dark ? "#059669" : "#a7f3d0"} />
                      </linearGradient>
                    </defs>
                    <rect x="0" y="3.5" width="100" height="5" rx="2.5" fill={`url(#pt-${trade.id}-${dark ? "d" : "l"})`} />
                    <line x1={peakZeroPct} y1="1" x2={peakZeroPct} y2="11" stroke={dark ? "#94a3b8" : "#64748b"} strokeWidth="0.9" />
                    {peakCurPct !== null && (
                      <>
                        <circle cx={peakCurPct} cy="6" r="4.6" fill={curMarkerVal! >= 0 ? "#10b981" : "#ef4444"} fillOpacity="0.28" />
                        <circle cx={peakCurPct} cy="6" r="3" fill={curMarkerVal! >= 0 ? "#10b981" : "#ef4444"} stroke={dark ? "#090d16" : "#ffffff"} strokeWidth="1" />
                      </>
                    )}
                  </svg>
                </div>
              )}
            </div>
          </Panel>

          {/* Scrollable Alerts Rail */}
          <Panel
            title={`Alerts (${alerts.length})`}
            icon={Bell}
            accent={alerts.length ? "rose" : "cyan"}
            dark={dark}
            aside={
              alerts.length > 0 ? (
                <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[0.62rem] font-extrabold text-rose-400">
                  {alerts.filter((a) => !a.dismissedAt).length} active
                </span>
              ) : undefined
            }
          >
            {alerts.length === 0 ? (
              <p className="m-0 text-2xs text-slate-400">No alerts yet.</p>
            ) : (
              <div className="flex max-h-[360px] flex-col gap-2.5 overflow-y-auto pr-1">
                {alerts.map((alert) => <TradeAlertCard key={alert.id} alert={alert} compact onTradePage />)}
              </div>
            )}
          </Panel>

          {/* Audit Timeline */}
          <Panel title="History Timeline" icon={HistoryIcon} accent="indigo" dark={dark}>
            <div className="max-h-[340px] overflow-y-auto pr-1">
              <HistoryTimeline items={historyEvents} dark={dark} />
            </div>
          </Panel>
        </aside>

      </div>
    </div>
  );
}
