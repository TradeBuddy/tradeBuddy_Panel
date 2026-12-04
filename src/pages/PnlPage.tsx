import { useId, useMemo, useState, type ReactNode } from "react";
import {
  Activity,
  Archive,
  ArrowUpRight,
  BarChart3,
  CircleDot,
  Clock,
  FileText,
  HandCoins,
  History,
  Hourglass,
  Lightbulb,
  Lock,
  Radio,
  Repeat,
  Search,
  ShieldAlert,
  ShoppingCart,
  Target,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useGetPnlDashboardQuery } from "../api/tradesApi";
import type { LockKind } from "../api/types";
import { PNL_KIND_LABEL, STATE_LABEL, dateTime, label, lockTitle, money, signedMoney } from "../features/lockedTrades/format";
import { useAppTheme } from "../features/theme/ThemeProvider";

type TradeRef = {
  id: string;
  underlyingSymbol: string | null;
  strategy: string | null;
  lockKind?: LockKind | string;
  sourceStrategy?: string | null;
};

type RealizedFilter = "ALL" | "WINS" | "LOSSES";
type RealizedSort = "NEWEST" | "BEST" | "WORST";
type ChartMode = "CURVE" | "DAILY" | "BARS";
type HistoryFilter = "ALL" | "EXITS" | "ENTRIES";
type MissedFilter = "ALL" | "ZERO_KEPT" | "PARTIAL";

const toneText = (value: number | null | undefined, dark: boolean) => {
  if (value === null || value === undefined) return dark ? "text-slate-400" : "text-slate-500";
  if (value >= 0) return dark ? "text-emerald-400" : "text-emerald-600";
  return dark ? "text-rose-400" : "text-rose-600";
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
    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="h-3.5 w-1 shrink-0 rounded-full bg-[#2962ff]" aria-hidden />
        <h2
          className={`m-0 shrink-0 text-[0.68rem] font-extrabold uppercase tracking-[0.16em] ${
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
      {aside}
    </div>
  );
}

/* ── Compact KPI Mini Sparkline SVG (Matches DashboardPage & RadarPage) ─ */
function KpiMiniCurve({ color, variant }: { color: string; variant: "rise" | "wave" | "pulse" | "dip" }) {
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
    <svg viewBox="0 0 76 24" className="h-6 w-[76px] shrink-0 overflow-visible" aria-hidden>
      <defs>
        <linearGradient id={uid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${uid})`} />
      <path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PanelCard({
  children,
  accentClass,
  dark,
  ariaLabel,
  className = "",
}: {
  children: ReactNode;
  accentClass?: string;
  dark: boolean;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <section
      aria-label={ariaLabel}
      className={`pnl-panel-card relative flex flex-col overflow-hidden rounded-[20px] border transition-colors ${
        dark
          ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_20px_48px_-20px_rgba(0,0,0,0.85)]"
          : "border-slate-300/80 bg-white shadow-[0_1px_2px_rgba(9,14,26,0.04),0_12px_28px_-14px_rgba(15,23,42,0.1)]"
      } ${className}`}
    >
      {accentClass && <div className={`h-[2.5px] w-full shrink-0 bg-gradient-to-r ${accentClass}`} aria-hidden />}
      {children}
    </section>
  );
}

function TradeLink({ item, dark }: { item: TradeRef; dark: boolean }) {
  if (!item.underlyingSymbol || !item.strategy) {
    return <span className={dark ? "text-slate-500" : "text-slate-400"}>—</span>;
  }
  const subtitle = lockTitle({
    strategy: item.strategy,
    lockKind: item.lockKind as LockKind | undefined,
    sourceStrategy: item.sourceStrategy ?? null,
  });
  return (
    <Link
      className={`group/link inline-flex max-w-full items-center gap-1.5 font-semibold no-underline transition-colors ${
        dark ? "text-slate-100 hover:text-blue-400" : "text-slate-900 hover:text-blue-700"
      }`}
      to={`/trades/${item.id}`}
    >
      <span className="truncate">
        {item.underlyingSymbol}{" "}
        <span className={`font-medium ${dark ? "text-slate-400 group-hover/link:text-slate-300" : "text-slate-500 group-hover/link:text-slate-700"}`}>
          · {subtitle}
        </span>
      </span>
      <ArrowUpRight size={12} className="shrink-0 opacity-40 transition-opacity group-hover/link:opacity-100" aria-hidden />
    </Link>
  );
}

function KeptBar({ peak, final, dark }: { peak: number; final: number; dark: boolean }) {
  if (!(peak > 0)) return null;
  const kept = Math.min(100, Math.max(0, (final / peak) * 100));
  const rounded = Math.round(kept);
  return (
    <span
      className={`inline-flex items-center gap-2 text-[0.65rem] font-semibold tabular-nums ${
        dark ? "text-slate-400" : "text-slate-500"
      }`}
      title={`Kept ${rounded}% of the best value seen`}
    >
      <svg viewBox="0 0 100 6" className="h-1.5 w-16 overflow-hidden rounded-full" aria-hidden>
        <rect x="0" y="0" width="100" height="6" rx="3" fill={dark ? "rgba(245, 158, 11, 0.22)" : "rgba(245, 158, 11, 0.25)"} />
        {kept > 0 && <rect x="0" y="0" width={kept} height="6" rx="3" fill={dark ? "#10b981" : "#059669"} />}
      </svg>
      <span>{rounded}% kept</span>
    </span>
  );
}

function WinLossSplitBar({ wins, decided, dark }: { wins: number; decided: number; dark: boolean }) {
  if (!(decided > 0)) return null;
  const pct = Math.min(100, Math.max(0, (wins / decided) * 100));
  return (
    <svg viewBox="0 0 100 5" className="mt-2 h-1.5 w-full overflow-hidden rounded-full" aria-hidden>
      <rect x="0" y="0" width="100" height="5" rx="2.5" fill={dark ? "rgba(244, 63, 94, 0.35)" : "rgba(225, 29, 72, 0.22)"} />
      {pct > 0 && <rect x="0" y="0" width={pct} height="5" rx="2.5" fill={dark ? "#10b981" : "#059669"} />}
    </svg>
  );
}

function WinRateRing({ wins, losses, dark }: { wins: number; losses: number; dark: boolean }) {
  const total = wins + losses;
  const rate = total > 0 ? Math.round((wins / total) * 100) : 0;
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = total > 0 ? circumference * (1 - rate / 100) : circumference;

  return (
    <div className="relative flex h-[76px] w-[76px] shrink-0 items-center justify-center">
      <svg viewBox="0 0 84 84" className="h-[76px] w-[76px] -rotate-90" aria-hidden>
        <circle
          cx="42"
          cy="42"
          r={radius}
          fill="none"
          strokeWidth="7"
          stroke={total > 0 ? (dark ? "rgba(244, 63, 94, 0.32)" : "rgba(225, 29, 72, 0.2)") : dark ? "#1e293b" : "#e2e8f0"}
        />
        {total > 0 && (
          <circle
            cx="42"
            cy="42"
            r={radius}
            fill="none"
            strokeWidth="7"
            strokeLinecap="round"
            stroke={dark ? "#10b981" : "#059669"}
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className={`text-[0.95rem] font-extrabold leading-none tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>
          {total > 0 ? `${rate}%` : "—"}
        </span>
        <span className={`mt-0.5 text-[8px] font-bold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-500"}`}>
          Win rate
        </span>
      </div>
    </div>
  );
}

type CurvePoint = {
  id: string;
  symbol: string;
  strategy: string;
  pnl: number;
  cumulative: number;
  at: string | null;
};

type DailyBucket = {
  key: string;
  label: string;
  net: number;
  count: number;
  wins: number;
};

/** 3-mode Interactive Realized Chart: Cumulative Equity Curve, Daily Net Bars, Per-Trade Impulse Bars. */
function RealizedPerformanceChart({
  points,
  dailyBuckets,
  mode,
  dark,
}: {
  points: CurvePoint[];
  dailyBuckets: DailyBucket[];
  mode: ChartMode;
  dark: boolean;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 760;
  const height = 260;
  const padL = 62;
  const padR = 14;
  const padT = 22;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const { peakEquity, peakIdx, maxDrawdown, winningDays } = useMemo(() => {
    let peak = 0;
    let pIdx = -1;
    let maxDd = 0;
    points.forEach((p, i) => {
      if (p.cumulative > peak) {
        peak = p.cumulative;
        pIdx = i;
      }
      const dd = p.cumulative - peak;
      if (dd < maxDd) maxDd = dd;
    });
    const winDays = dailyBuckets.filter((d) => d.net > 0).length;
    return { peakEquity: peak, peakIdx: pIdx, maxDrawdown: maxDd, winningDays: winDays };
  }, [points, dailyBuckets]);

  const footerStrip = (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <div className={`rounded-xl border px-3 py-2 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200 bg-slate-50/75"}`}>
        <span className={`block text-[0.58rem] font-extrabold uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>Peak equity</span>
        <strong className={`mt-0.5 block text-xs font-extrabold tabular-nums ${toneText(peakEquity, dark)}`}>{signedMoney(peakEquity)}</strong>
      </div>
      <div className={`rounded-xl border px-3 py-2 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200 bg-slate-50/75"}`}>
        <span className={`block text-[0.58rem] font-extrabold uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>Max drawdown</span>
        <strong className={`mt-0.5 block text-xs font-extrabold tabular-nums ${maxDrawdown < 0 ? (dark ? "text-rose-400" : "text-rose-600") : dark ? "text-slate-200" : "text-slate-800"}`}>
          {maxDrawdown < 0 ? signedMoney(maxDrawdown) : "₹0"}
        </strong>
      </div>
      <div className={`rounded-xl border px-3 py-2 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200 bg-slate-50/75"}`}>
        <span className={`block text-[0.58rem] font-extrabold uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>Green sessions</span>
        <strong className={`mt-0.5 block text-xs font-extrabold tabular-nums ${dark ? "text-slate-200" : "text-slate-800"}`}>
          {winningDays}/{dailyBuckets.length} days
        </strong>
      </div>
      <div className={`rounded-xl border px-3 py-2 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200 bg-slate-50/75"}`}>
        <span className={`block text-[0.58rem] font-extrabold uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>Cumulative net</span>
        <strong className={`mt-0.5 block text-xs font-extrabold tabular-nums ${toneText(points[points.length - 1]?.cumulative ?? 0, dark)}`}>
          {signedMoney(points[points.length - 1]?.cumulative ?? 0)}
        </strong>
      </div>
    </div>
  );

  if (mode === "DAILY") {
    const activeDay = hoveredIdx !== null ? dailyBuckets[hoveredIdx] ?? null : dailyBuckets[dailyBuckets.length - 1] ?? null;
    const minNet = Math.min(0, ...dailyBuckets.map((d) => d.net));
    const maxNet = Math.max(0, ...dailyBuckets.map((d) => d.net));
    const span = Math.max(100, maxNet - minNet);
    const paddedMin = minNet - (minNet < 0 ? span * 0.08 : 0);
    const paddedMax = maxNet + (maxNet > 0 ? span * 0.1 : span * 0.05);
    const totalSpan = Math.max(100, paddedMax - paddedMin);
    const toY = (val: number) => padT + ((paddedMax - val) / totalSpan) * plotH;
    const zeroY = toY(0);
    const topY = toY(maxNet);
    const botY = toY(minNet);
    const slot = plotW / Math.max(1, dailyBuckets.length);
    const barW = Math.max(10, Math.min(38, slot * 0.62));
    const labelStep = Math.max(1, Math.ceil(dailyBuckets.length / 9));

    return (
      <div className="flex flex-col gap-3">
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs ${
            dark ? "border-[#272c38]/90 bg-[#12151c] text-slate-300" : "border-slate-200 bg-slate-50 text-slate-700"
          }`}
        >
          {activeDay ? (
            <>
              <span className="font-semibold">
                Session {activeDay.label}{" "}
                <span className={dark ? "text-slate-400" : "text-slate-500"}>
                  · {activeDay.count} exit{activeDay.count === 1 ? "" : "s"} ({activeDay.wins} up)
                </span>
              </span>
              <strong className={`tabular-nums ${toneText(activeDay.net, dark)}`}>Day net {signedMoney(activeDay.net)}</strong>
            </>
          ) : null}
        </div>
        <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full select-none" role="img" aria-label="Daily net realized P&L bars">
          <line x1={padL} y1={topY} x2={width - padR} y2={topY} stroke={dark ? "#1e293b" : "#f1f5f9"} strokeWidth="1" />
          <line x1={padL} y1={zeroY} x2={width - padR} y2={zeroY} stroke={dark ? "#334155" : "#cbd5e1"} strokeDasharray="4 4" strokeWidth="1.2" />
          {minNet < 0 && <line x1={padL} y1={botY} x2={width - padR} y2={botY} stroke={dark ? "#1e293b" : "#f1f5f9"} strokeWidth="1" />}
          <text x={padL - 8} y={topY + 4} textAnchor="end" fontSize="11" fill={dark ? "#64748b" : "#94a3b8"}>
            {signedMoney(Math.round(maxNet))}
          </text>
          <text x={padL - 8} y={zeroY + 4} textAnchor="end" fontSize="11" fill={dark ? "#94a3b8" : "#64748b"}>
            ₹0
          </text>
          {minNet < 0 && (
            <text x={padL - 8} y={botY + 4} textAnchor="end" fontSize="11" fill={dark ? "#64748b" : "#94a3b8"}>
              {signedMoney(Math.round(minNet))}
            </text>
          )}
          {dailyBuckets.map((day, idx) => {
            const cx = padL + idx * slot + slot / 2;
            const yVal = toY(day.net);
            const barH = Math.max(3, Math.abs(zeroY - yVal));
            const isWin = day.net >= 0;
            const y = isWin ? zeroY - barH : zeroY;
            const active = hoveredIdx === idx;
            const showLabel = idx === 0 || idx === dailyBuckets.length - 1 || idx % labelStep === 0;
            return (
              <g key={day.key} onMouseEnter={() => setHoveredIdx(idx)} onMouseLeave={() => setHoveredIdx(null)} className="cursor-pointer">
                <rect x={cx - slot / 2} y={padT} width={slot} height={plotH} fill="transparent" />
                <rect
                  x={cx - barW / 2}
                  y={y}
                  width={barW}
                  height={barH}
                  rx="4"
                  fill={isWin ? (active ? "#34d399" : "#10b981") : active ? "#fb7185" : "#ef4444"}
                  opacity={hoveredIdx === null || active ? 0.95 : 0.4}
                />
                {showLabel && (
                  <text
                    x={cx}
                    y={height - 8}
                    textAnchor="middle"
                    fontSize="10.5"
                    fill={active ? (dark ? "#e2e8f0" : "#0f172a") : dark ? "#64748b" : "#94a3b8"}
                  >
                    {day.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        {footerStrip}
      </div>
    );
  }

  if (mode === "BARS") {
    const activePoint = hoveredIdx !== null ? points[hoveredIdx] ?? null : points[points.length - 1] ?? null;
    const minPnl = Math.min(0, ...points.map((p) => p.pnl));
    const maxPnl = Math.max(0, ...points.map((p) => p.pnl));
    const span = Math.max(100, maxPnl - minPnl);
    const paddedMin = minPnl - (minPnl < 0 ? span * 0.08 : 0);
    const paddedMax = maxPnl + (maxPnl > 0 ? span * 0.1 : span * 0.05);
    const totalSpan = Math.max(100, paddedMax - paddedMin);
    const toY = (val: number) => padT + ((paddedMax - val) / totalSpan) * plotH;
    const zeroY = toY(0);
    const topY = toY(maxPnl);
    const botY = toY(minPnl);
    const barSlot = plotW / Math.max(1, points.length);
    const barW = Math.max(7, Math.min(28, barSlot * 0.66));

    return (
      <div className="flex flex-col gap-3">
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs ${
            dark ? "border-[#272c38]/90 bg-[#12151c] text-slate-300" : "border-slate-200 bg-slate-50 text-slate-700"
          }`}
        >
          {activePoint ? (
            <>
              <span className="font-semibold">
                {activePoint.symbol} <span className={dark ? "text-slate-400" : "text-slate-500"}>· {activePoint.strategy}</span>
              </span>
              <span className="flex items-center gap-3 tabular-nums">
                <span className={dark ? "text-slate-400" : "text-slate-500"}>{activePoint.at ? dateTime(activePoint.at) : "partial close"}</span>
                <strong className={toneText(activePoint.pnl, dark)}>{signedMoney(activePoint.pnl)}</strong>
              </span>
            </>
          ) : null}
        </div>
        <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full select-none" role="img" aria-label="Per-trade realized P&L bars">
          <line x1={padL} y1={topY} x2={width - padR} y2={topY} stroke={dark ? "#1e293b" : "#f1f5f9"} strokeWidth="1" />
          <line x1={padL} y1={zeroY} x2={width - padR} y2={zeroY} stroke={dark ? "#334155" : "#cbd5e1"} strokeDasharray="4 4" strokeWidth="1.2" />
          {minPnl < 0 && <line x1={padL} y1={botY} x2={width - padR} y2={botY} stroke={dark ? "#1e293b" : "#f1f5f9"} strokeWidth="1" />}
          <text x={padL - 8} y={topY + 4} textAnchor="end" fontSize="11" fill={dark ? "#64748b" : "#94a3b8"}>
            {signedMoney(Math.round(maxPnl))}
          </text>
          <text x={padL - 8} y={zeroY + 4} textAnchor="end" fontSize="11" fill={dark ? "#94a3b8" : "#64748b"}>
            ₹0
          </text>
          {minPnl < 0 && (
            <text x={padL - 8} y={botY + 4} textAnchor="end" fontSize="11" fill={dark ? "#64748b" : "#94a3b8"}>
              {signedMoney(Math.round(minPnl))}
            </text>
          )}
          {points.map((pt, idx) => {
            const cx = padL + idx * barSlot + barSlot / 2;
            const yVal = toY(pt.pnl);
            const barH = Math.max(3, Math.abs(zeroY - yVal));
            const isWin = pt.pnl >= 0;
            const y = isWin ? zeroY - barH : zeroY;
            const active = hoveredIdx === idx;
            return (
              <g key={pt.id} onMouseEnter={() => setHoveredIdx(idx)} onMouseLeave={() => setHoveredIdx(null)} className="cursor-pointer">
                <rect x={cx - barSlot / 2} y={padT} width={barSlot} height={plotH} fill="transparent" />
                <rect
                  x={cx - barW / 2}
                  y={y}
                  width={barW}
                  height={barH}
                  rx="3.5"
                  fill={isWin ? (active ? "#34d399" : "#10b981") : active ? "#fb7185" : "#ef4444"}
                  opacity={hoveredIdx === null || active ? 0.95 : 0.4}
                />
              </g>
            );
          })}
          <text x={padL} y={height - 8} fontSize="10.5" fill={dark ? "#64748b" : "#94a3b8"}>
            Trade #1 ({points[0]?.at ? dateTime(points[0].at) : "earliest"})
          </text>
          <text x={width - padR} y={height - 8} textAnchor="end" fontSize="10.5" fill={dark ? "#64748b" : "#94a3b8"}>
            Trade #{points.length} (latest)
          </text>
        </svg>
        {footerStrip}
      </div>
    );
  }

  const activePoint = hoveredIdx !== null ? points[hoveredIdx] ?? null : points[points.length - 1] ?? null;
  const series = [0, ...points.map((p) => p.cumulative)];
  const minVal = Math.min(0, ...series);
  const maxVal = Math.max(0, ...series);
  const span = Math.max(100, maxVal - minVal);
  const paddedMin = minVal - (minVal < 0 ? span * 0.08 : 0);
  const paddedMax = maxVal + span * 0.1;
  const totalSpan = paddedMax - paddedMin;

  const toX = (idx: number) => padL + (idx / Math.max(1, series.length - 1)) * plotW;
  const toY = (val: number) => padT + ((paddedMax - val) / totalSpan) * plotH;
  const zeroY = toY(0);
  const topY = toY(maxVal);
  const midVal = Math.round((maxVal + minVal) / 2);
  const midY = toY(midVal);
  const botY = toY(minVal);

  const coords = series.map((val, idx) => ({ x: toX(idx), y: toY(val), val }));
  const linePath = coords.map((c, idx) => `${idx === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${zeroY.toFixed(1)} L${coords[0].x.toFixed(1)},${zeroY.toFixed(1)} Z`;
  const lastCoord = coords[coords.length - 1];
  const peakCoord = peakIdx >= 0 ? coords[peakIdx + 1] : null;

  return (
    <div className="flex flex-col gap-3">
      <div
        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs ${
          dark ? "border-[#272c38]/90 bg-[#12151c] text-slate-300" : "border-slate-200 bg-slate-50 text-slate-700"
        }`}
      >
        {activePoint ? (
          <>
            <span className="font-semibold">
              {activePoint.symbol} <span className={dark ? "text-slate-400" : "text-slate-500"}>· {activePoint.strategy}</span>
            </span>
            <span className="flex flex-wrap items-center gap-3 tabular-nums">
              <span className={toneText(activePoint.pnl, dark)}>Trade {signedMoney(activePoint.pnl)}</span>
              <span>
                Cumulative <strong className={toneText(activePoint.cumulative, dark)}>{signedMoney(activePoint.cumulative)}</strong>
              </span>
            </span>
          </>
        ) : null}
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full select-none" role="img" aria-label="Cumulative realized equity curve">
        <defs>
          <clipPath id="pnl-above-zero-v3">
            <rect x={padL - 4} y={0} width={plotW + 8} height={Math.max(0, zeroY)} />
          </clipPath>
          <clipPath id="pnl-below-zero-v3">
            <rect x={padL - 4} y={zeroY} width={plotW + 8} height={Math.max(0, height - zeroY)} />
          </clipPath>
          <linearGradient id="pnl-grad-up-v3" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity={dark ? 0.36 : 0.28} />
            <stop offset="100%" stopColor="#10b981" stopOpacity={0.02} />
          </linearGradient>
          <linearGradient id="pnl-grad-down-v3" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ef4444" stopOpacity={0.02} />
            <stop offset="100%" stopColor="#ef4444" stopOpacity={dark ? 0.36 : 0.25} />
          </linearGradient>
        </defs>

        <line x1={padL} y1={topY} x2={width - padR} y2={topY} stroke={dark ? "#1e293b" : "#f1f5f9"} strokeWidth="1" />
        <line x1={padL} y1={midY} x2={width - padR} y2={midY} stroke={dark ? "#1e293b" : "#f1f5f9"} strokeWidth="1" />
        <line x1={padL} y1={zeroY} x2={width - padR} y2={zeroY} stroke={dark ? "#334155" : "#cbd5e1"} strokeDasharray="4 4" strokeWidth="1.2" />
        {minVal < 0 && <line x1={padL} y1={botY} x2={width - padR} y2={botY} stroke={dark ? "#1e293b" : "#f1f5f9"} strokeWidth="1" />}

        <text x={padL - 8} y={topY + 4} textAnchor="end" fontSize="11" fill={dark ? "#64748b" : "#94a3b8"}>
          {signedMoney(Math.round(maxVal))}
        </text>
        {Math.abs(midY - zeroY) > 20 && Math.abs(midY - topY) > 20 && (
          <text x={padL - 8} y={midY + 4} textAnchor="end" fontSize="11" fill={dark ? "#64748b" : "#94a3b8"}>
            {signedMoney(midVal)}
          </text>
        )}
        <text x={padL - 8} y={zeroY + 4} textAnchor="end" fontSize="11" fill={dark ? "#94a3b8" : "#64748b"}>
          ₹0
        </text>
        {minVal < 0 && (
          <text x={padL - 8} y={botY + 4} textAnchor="end" fontSize="11" fill={dark ? "#64748b" : "#94a3b8"}>
            {signedMoney(Math.round(minVal))}
          </text>
        )}

        <path d={areaPath} fill="url(#pnl-grad-up-v3)" clipPath="url(#pnl-above-zero-v3)" />
        <path d={areaPath} fill="url(#pnl-grad-down-v3)" clipPath="url(#pnl-below-zero-v3)" />

        <path d={linePath} fill="none" stroke="#10b981" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" clipPath="url(#pnl-above-zero-v3)" />
        <path d={linePath} fill="none" stroke="#ef4444" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" clipPath="url(#pnl-below-zero-v3)" />

        {peakCoord && peakEquity > 0 && (
          <g>
            <circle cx={peakCoord.x} cy={peakCoord.y} r="6" fill="none" stroke={dark ? "#34d399" : "#059669"} strokeWidth="1.5" opacity="0.55" />
            <text
              x={Math.min(width - padR - 4, Math.max(padL + 36, peakCoord.x))}
              y={Math.max(12, peakCoord.y - 10)}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill={dark ? "#34d399" : "#059669"}
            >
              Peak {signedMoney(Math.round(peakEquity))}
            </text>
          </g>
        )}

        {points.map((pt, idx) => {
          const c = coords[idx + 1];
          const active = hoveredIdx === idx;
          return (
            <g key={pt.id} onMouseEnter={() => setHoveredIdx(idx)} onMouseLeave={() => setHoveredIdx(null)} className="cursor-pointer">
              <circle cx={c.x} cy={c.y} r="12" fill="transparent" />
              <circle
                cx={c.x}
                cy={c.y}
                r={active ? "5" : "2.6"}
                fill={pt.cumulative >= 0 ? "#10b981" : "#ef4444"}
                stroke={dark ? "#171b24" : "#ffffff"}
                strokeWidth={active ? "2" : "1.2"}
                opacity={active || hoveredIdx === null ? 1 : 0.65}
              />
              {active && (
                <line x1={c.x} y1={padT} x2={c.x} y2={height - padB} stroke={dark ? "#475569" : "#94a3b8"} strokeDasharray="3 3" strokeWidth="1" />
              )}
            </g>
          );
        })}

        {hoveredIdx === null && (
          <circle
            cx={lastCoord.x}
            cy={lastCoord.y}
            r="5"
            fill={lastCoord.val >= 0 ? "#10b981" : "#ef4444"}
            stroke={dark ? "#171b24" : "#ffffff"}
            strokeWidth="2"
          />
        )}

        <text x={padL} y={height - 8} fontSize="10.5" fill={dark ? "#64748b" : "#94a3b8"}>
          {points[0]?.at ? dateTime(points[0].at) : "Start"}
        </text>
        <text x={width - padR} y={height - 8} textAnchor="end" fontSize="10.5" fill={dark ? "#64748b" : "#94a3b8"}>
          {points[points.length - 1]?.at ? dateTime(points[points.length - 1].at) : `${points.length} exits`}
        </text>
      </svg>

      {footerStrip}
    </div>
  );
}

const HISTORY_ICON: Record<string, { icon: LucideIcon; darkClass: string; lightClass: string }> = {
  LOCKED: { icon: Lock, darkClass: "bg-sky-500/15 text-sky-400 border-sky-500/30", lightClass: "bg-sky-50 text-sky-600 border-sky-200" },
  ENTERED: { icon: ShoppingCart, darkClass: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30", lightClass: "bg-emerald-50 text-emerald-600 border-emerald-200" },
  EXITED: { icon: HandCoins, darkClass: "bg-amber-500/15 text-amber-400 border-amber-500/30", lightClass: "bg-amber-50 text-amber-600 border-amber-200" },
  PARTIAL_EXIT: { icon: HandCoins, darkClass: "bg-amber-500/15 text-amber-400 border-amber-500/30", lightClass: "bg-amber-50 text-amber-600 border-amber-200" },
  ROLLED: { icon: Repeat, darkClass: "bg-blue-500/15 text-blue-400 border-blue-500/30", lightClass: "bg-blue-50 text-blue-600 border-blue-200" },
  ARCHIVED: { icon: Archive, darkClass: "bg-slate-800 text-slate-400 border-[#363d4d]", lightClass: "bg-slate-100 text-slate-600 border-slate-200" },
  EXPIRED: { icon: Hourglass, darkClass: "bg-rose-500/15 text-rose-400 border-rose-500/30", lightClass: "bg-rose-50 text-rose-600 border-rose-200" },
};

function PnlSectionHeader({
  icon: Icon,
  iconTone,
  title,
  subtitle,
  rightSlot,
  dark,
}: {
  icon: LucideIcon;
  iconTone: string;
  title: string;
  subtitle: string;
  rightSlot?: ReactNode;
  dark: boolean;
}) {
  return (
    <div
      className={`pnl-panel-header flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 ${
        dark ? "border-[#272c38] bg-[#141820]" : "border-slate-200/85 bg-slate-50/75"
      }`}
    >
      <div className="pnl-panel-header-copy flex min-w-0 flex-1 items-center gap-2.5">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${iconTone}`} aria-hidden>
          <Icon size={15} />
        </span>
        <div className="min-w-0">
          <h2 className={`pnl-panel-title m-0 text-sm font-extrabold leading-tight tracking-tight ${dark ? "text-slate-100" : "text-slate-900"}`}>{title}</h2>
          <p className={`m-0 mt-0.5 truncate text-[11px] leading-snug ${dark ? "text-slate-400" : "text-slate-500"}`}>{subtitle}</p>
        </div>
      </div>
      {rightSlot && <div className="pnl-panel-header-right shrink-0">{rightSlot}</div>}
    </div>
  );
}

/** Realized, current estimated, simulated, missed profit and history - never added together. */
function PnlSummary() {
  const { dark } = useAppTheme();
  const { data, isLoading, isError } = useGetPnlDashboardQuery(undefined, { skipPollingIfUnfocused: true, pollingInterval: 30_000 });

  const [chartMode, setChartMode] = useState<ChartMode>("CURVE");
  const [realizedFilter, setRealizedFilter] = useState<RealizedFilter>("ALL");
  const [realizedSort, setRealizedSort] = useState<RealizedSort>("NEWEST");
  const [searchQuery, setSearchQuery] = useState("");
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>("ALL");
  const [missedFilter, setMissedFilter] = useState<MissedFilter>("ALL");

  const realizedItems = data?.realized.items;

  const analytics = useMemo(() => {
    const items = realizedItems ?? [];
    const chronological = [...items].sort((a, b) => {
      const ta = a.closedAt ? new Date(a.closedAt).getTime() : 0;
      const tb = b.closedAt ? new Date(b.closedAt).getTime() : 0;
      return ta - tb;
    });

    let running = 0;
    const curvePoints: CurvePoint[] = chronological.map((item) => {
      running += item.realized;
      return {
        id: item.id,
        symbol: item.underlyingSymbol || "—",
        strategy: lockTitle({
          strategy: item.strategy,
          lockKind: item.lockKind,
          sourceStrategy: item.sourceStrategy,
        }),
        pnl: item.realized,
        cumulative: running,
        at: item.closedAt,
      };
    });

    const dayMap = new Map<string, DailyBucket>();
    const stratMap = new Map<string, { name: string; count: number; wins: number; net: number }>();

    let grossWins = 0;
    let grossLossesAbs = 0;
    let totalCharges = 0;
    let bestTrade: number | null = null;
    let worstTrade: number | null = null;
    let maxAbsTrade = 1;

    for (const item of chronological) {
      totalCharges += item.charges;
      if (item.realized > 0) grossWins += item.realized;
      if (item.realized < 0) grossLossesAbs += Math.abs(item.realized);
      if (bestTrade === null || item.realized > bestTrade) bestTrade = item.realized;
      if (worstTrade === null || item.realized < worstTrade) worstTrade = item.realized;
      if (Math.abs(item.realized) > maxAbsTrade) maxAbsTrade = Math.abs(item.realized);

      if (item.closedAt) {
        const dt = new Date(item.closedAt);
        if (!Number.isNaN(dt.getTime())) {
          const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
          const lbl = dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
          const cur = dayMap.get(key) ?? { key, label: lbl, net: 0, count: 0, wins: 0 };
          cur.net += item.realized;
          cur.count += 1;
          if (item.realized > 0) cur.wins += 1;
          dayMap.set(key, cur);
        }
      }

      const stratName = item.sourceStrategy ? label(item.sourceStrategy) : label(item.strategy);
      const sEntry = stratMap.get(stratName) ?? { name: stratName, count: 0, wins: 0, net: 0 };
      sEntry.count += 1;
      if (item.realized > 0) sEntry.wins += 1;
      sEntry.net += item.realized;
      stratMap.set(stratName, sEntry);
    }

    const dailyBuckets = [...dayMap.values()];
    const strategyBreakdown = [...stratMap.values()].sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
    const maxStratAbs = Math.max(1, ...strategyBreakdown.map((s) => Math.abs(s.net)));
    const profitFactor = grossLossesAbs > 0 ? grossWins / grossLossesAbs : null;
    const avgPnl = items.length > 0 ? Math.round(running / items.length) : null;

    return {
      curvePoints,
      dailyBuckets,
      strategyBreakdown,
      maxStratAbs,
      grossWins,
      grossLossesAbs,
      totalCharges,
      bestTrade,
      worstTrade,
      profitFactor,
      avgPnl,
      maxAbsTrade,
    };
  }, [realizedItems]);

  const filteredRealized = useMemo(() => {
    const items = realizedItems ?? [];
    const q = searchQuery.trim().toLowerCase();
    const list = items.filter((item) => {
      if (realizedFilter === "WINS" && item.realized <= 0) return false;
      if (realizedFilter === "LOSSES" && item.realized >= 0) return false;
      if (q) {
        const title = `${item.underlyingSymbol ?? ""} ${item.strategy ?? ""} ${item.sourceStrategy ?? ""}`.toLowerCase();
        if (!title.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (realizedSort === "BEST") return b.realized - a.realized;
      if (realizedSort === "WORST") return a.realized - b.realized;
      const ta = a.closedAt ? new Date(a.closedAt).getTime() : 0;
      const tb = b.closedAt ? new Date(b.closedAt).getTime() : 0;
      return tb - ta;
    });
  }, [realizedItems, realizedFilter, realizedSort, searchQuery]);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div
            key={`kpi-sk-${i}`}
            className={`h-28 animate-pulse rounded-[14px] border ${dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-200 bg-white"}`}
            aria-hidden
          />
        ))}
      </div>
    );
  }
  if (isError || !data) {
    return (
      <div
        role="alert"
        className={`rounded-[20px] border p-6 text-sm font-medium ${
          dark ? "border-rose-500/30 bg-rose-500/10 text-rose-300" : "border-rose-200 bg-rose-50 text-rose-700"
        }`}
      >
        Could not load the P&amp;L dashboard.
      </div>
    );
  }

  const { realized, openEstimated, ideasSimulated, missedProfit, history } = data;
  const decided = realized.wins + realized.losses;
  const winRate = decided ? Math.round((realized.wins / decided) * 100) : null;

  const filteredHistory = history.filter((ev) => {
    if (historyFilter === "EXITS") return ev.kind === "EXITED" || ev.kind === "PARTIAL_EXIT" || ev.kind === "EXPIRED";
    if (historyFilter === "ENTRIES") return ev.kind === "ENTERED" || ev.kind === "LOCKED" || ev.kind === "ROLLED";
    return true;
  });

  const missedClosedItems = missedProfit.items.filter((item) => {
    const keptPct = item.peakPnl > 0 && item.finalValue !== null ? Math.round(Math.min(100, Math.max(0, (item.finalValue / item.peakPnl) * 100))) : 0;
    if (missedFilter === "ZERO_KEPT") return keptPct === 0;
    if (missedFilter === "PARTIAL") return keptPct > 0;
    return true;
  });
  const zeroKeptCount = missedProfit.items.filter((i) => !(i.peakPnl > 0 && i.finalValue !== null && i.finalValue > 0)).length;

  const kpiCardClass = `relative flex flex-col justify-between gap-2 overflow-hidden rounded-[14px] border px-3.5 py-3 transition-colors ${
    dark
      ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.8)] hover:border-[#363d4d]"
      : "border-slate-200/90 bg-white shadow-sm hover:border-slate-300"
  }`;

  return (
    <div className="relative z-10 flex flex-col gap-4">
      {/* ════════════════════════════════════════════════════════════════
          ZONE 1B: 4 SEPARATE ACCOUNTING KPI TELEMETRY CARDS
      ════════════════════════════════════════════════════════════════ */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="P&L summary">
        <div className={kpiCardClass}>
          <div className="flex items-center justify-between gap-2">
            <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ring-1 ${dark ? "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30" : "bg-emerald-50 text-emerald-600 ring-emerald-200"}`} aria-hidden>
              <HandCoins size={13} />
            </span>
            {winRate !== null ? (
              <span
                className={`rounded-full border px-2 py-0.5 text-[0.58rem] font-extrabold uppercase tracking-wider tabular-nums ${
                  winRate >= 50
                    ? dark ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300" : "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : dark ? "border-rose-500/35 bg-rose-500/15 text-rose-300" : "border-rose-200 bg-rose-50 text-rose-700"
                }`}
              >
                {realized.wins}W · {realized.losses}L
              </span>
            ) : (
              <span className={`rounded-full border px-2 py-0.5 text-[0.58rem] font-extrabold uppercase tracking-wider ${dark ? "border-[#363d4d] bg-slate-800 text-slate-400" : "border-slate-200 bg-slate-100 text-slate-600"}`}>
                Settled
              </span>
            )}
          </div>
          <div className="flex items-end justify-between gap-2">
            <div className="min-w-0">
              <span className={`block truncate text-[0.6rem] font-extrabold uppercase tracking-[0.11em] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                Realized
              </span>
              <strong className={`mt-0.5 block text-[1.28rem] font-extrabold leading-tight tracking-tight tabular-nums ${toneText(realized.total, dark)}`}>
                {signedMoney(realized.total)}
              </strong>
              <span className={`mt-0.5 block truncate text-[0.62rem] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                {realized.closedCount} closed · {winRate === null ? "no wins or losses yet" : `${winRate}% up`}
              </span>
            </div>
            <KpiMiniCurve color={realized.total >= 0 ? "#10b981" : "#f43f5e"} variant={realized.total >= 0 ? "rise" : "dip"} />
          </div>
          <WinLossSplitBar wins={realized.wins} decided={decided} dark={dark} />
        </div>

        <div className={kpiCardClass}>
          <div className="flex items-center justify-between gap-2">
            <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ring-1 ${dark ? "bg-blue-500/15 text-blue-400 ring-blue-500/30" : "bg-sky-50 text-sky-600 ring-sky-200"}`} aria-hidden>
              <Activity size={13} />
            </span>
            <span className={`rounded-full border px-2 py-0.5 text-[0.58rem] font-extrabold uppercase tracking-wider ${dark ? "border-blue-500/35 bg-blue-500/15 text-blue-400" : "border-sky-200 bg-sky-50 text-sky-700"}`}>
              Mark-to-mid
            </span>
          </div>
          <div className="flex items-end justify-between gap-2">
            <div className="min-w-0">
              <span className={`block truncate text-[0.6rem] font-extrabold uppercase tracking-[0.11em] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                Open (estimated)
              </span>
              <strong className={`mt-0.5 block text-[1.28rem] font-extrabold leading-tight tracking-tight tabular-nums ${toneText(openEstimated.total, dark)}`}>
                {openEstimated.total === null ? "—" : signedMoney(openEstimated.total)}
              </strong>
              <span className={`mt-0.5 block truncate text-[0.62rem] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                {openEstimated.items.length} open{openEstimated.unavailable ? ` · ${openEstimated.unavailable} unpriced` : ""} · not realized
              </span>
            </div>
            <KpiMiniCurve color="#2962ff" variant="wave" />
          </div>
        </div>

        <div className={kpiCardClass}>
          <div className="flex items-center justify-between gap-2">
            <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ring-1 ${dark ? "bg-blue-500/15 text-blue-300 ring-blue-500/30" : "bg-blue-50 text-blue-600 ring-blue-200"}`} aria-hidden>
              <Lightbulb size={13} />
            </span>
            <span className={`rounded-full border px-2 py-0.5 text-[0.58rem] font-extrabold uppercase tracking-wider ${dark ? "border-blue-500/35 bg-blue-500/15 text-blue-300" : "border-blue-200 bg-blue-50 text-blue-700"}`}>
              Watchlist
            </span>
          </div>
          <div className="flex items-end justify-between gap-2">
            <div className="min-w-0">
              <span className={`block truncate text-[0.6rem] font-extrabold uppercase tracking-[0.11em] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                Ideas (simulated)
              </span>
              <strong className={`mt-0.5 block text-[1.28rem] font-extrabold leading-tight tracking-tight tabular-nums ${toneText(ideasSimulated.total, dark)}`}>
                {ideasSimulated.total === null ? "—" : signedMoney(ideasSimulated.total)}
              </strong>
              <span className={`mt-0.5 block truncate text-[0.62rem] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                {ideasSimulated.items.length} idea{ideasSimulated.items.length === 1 ? "" : "s"} · not part of your P&amp;L
              </span>
            </div>
            <KpiMiniCurve color="#818cf8" variant="pulse" />
          </div>
        </div>

        <div className={kpiCardClass}>
          <div className="flex items-center justify-between gap-2">
            <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ring-1 ${dark ? "bg-amber-500/15 text-amber-300 ring-amber-500/30" : "bg-amber-50 text-amber-600 ring-amber-200"}`} aria-hidden>
              <Target size={13} />
            </span>
            <span className={`rounded-full border px-2 py-0.5 text-[0.58rem] font-extrabold uppercase tracking-wider ${dark ? "border-amber-500/35 bg-amber-500/15 text-amber-300" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
              Peak delta
            </span>
          </div>
          <div className="flex items-end justify-between gap-2">
            <div className="min-w-0">
              <span className={`block truncate text-[0.6rem] font-extrabold uppercase tracking-[0.11em] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                Missed (estimate)
              </span>
              <strong className={`mt-0.5 block text-[1.28rem] font-extrabold leading-tight tracking-tight tabular-nums ${dark ? "text-amber-400" : "text-amber-600"}`}>
                {money(missedProfit.totalEstimate)}
              </strong>
              <span className={`mt-0.5 block truncate text-[0.62rem] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                best value seen but not kept
              </span>
            </div>
            <KpiMiniCurve color="#f59e0b" variant="dip" />
          </div>
        </div>
      </div>

      {/* ════════════════════════════════════════════════════════════════
          ZONE 2: PERFORMANCE COCKPIT (Equity Curve + Execution Breakdown)
      ════════════════════════════════════════════════════════════════ */}
      {analytics.curvePoints.length > 0 && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <PanelCard dark={dark} accentClass="from-emerald-500 via-blue-500 to-blue-500" className="xl:col-span-7">
            <PnlSectionHeader
              icon={TrendingUp}
              iconTone={dark ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-400" : "border-emerald-200 bg-emerald-50 text-emerald-600"}
              title="Realized Performance Curve"
              subtitle={`Across ${analytics.curvePoints.length} exits in ${analytics.dailyBuckets.length} session${analytics.dailyBuckets.length === 1 ? "" : "s"} (after est. charges)`}
              dark={dark}
              rightSlot={
                <div
                  className={`inline-flex rounded-xl border p-0.5 ${
                    dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-white"
                  }`}
                  role="tablist"
                  aria-label="Chart mode"
                >
                  {(
                    [
                      { id: "CURVE", label: "Equity curve" },
                      { id: "DAILY", label: "By day" },
                      { id: "BARS", label: "Per trade" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={chartMode === tab.id}
                      onClick={() => setChartMode(tab.id)}
                      className={`cursor-pointer rounded-lg border-0 px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                        chartMode === tab.id
                          ? dark
                            ? "bg-slate-800 text-blue-400 shadow-sm"
                            : "bg-slate-900 text-white"
                          : dark
                            ? "bg-transparent text-slate-400 hover:text-slate-200"
                            : "bg-transparent text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              }
            />
            <div className="p-4">
              <RealizedPerformanceChart points={analytics.curvePoints} dailyBuckets={analytics.dailyBuckets} mode={chartMode} dark={dark} />
            </div>
          </PanelCard>

          <PanelCard dark={dark} accentClass="from-blue-500 via-blue-500 to-violet-500" className="xl:col-span-5">
            <PnlSectionHeader
              icon={BarChart3}
              iconTone={dark ? "border-blue-500/30 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-600"}
              title="Execution & Strategy Breakdown"
              subtitle="Win rate, profit factor, charges, and strategy attribution"
              dark={dark}
            />
            <div className="flex flex-1 flex-col justify-between gap-3.5 p-4">
              <div
                className={`flex items-center gap-3.5 rounded-2xl border p-3 ${
                  dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200 bg-slate-50/75"
                }`}
              >
                <WinRateRing wins={realized.wins} losses={realized.losses} dark={dark} />
                <div className="grid min-w-0 flex-1 grid-cols-2 gap-x-3 gap-y-2 text-[11px]">
                  <div>
                    <span className={`block text-[10px] uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>Winners</span>
                    <strong className={`tabular-nums ${dark ? "text-emerald-400" : "text-emerald-600"}`}>
                      {realized.wins} · {signedMoney(analytics.grossWins)}
                    </strong>
                  </div>
                  <div>
                    <span className={`block text-[10px] uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>Losers</span>
                    <strong className={`tabular-nums ${dark ? "text-rose-400" : "text-rose-600"}`}>
                      {realized.losses} · {signedMoney(-analytics.grossLossesAbs)}
                    </strong>
                  </div>
                  <div>
                    <span className={`block text-[10px] uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>Profit factor</span>
                    <strong className={`tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>
                      {analytics.profitFactor !== null ? `${analytics.profitFactor.toFixed(2)}x` : "—"}
                    </strong>
                  </div>
                  <div>
                    <span className={`block text-[10px] uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>Avg / exit</span>
                    <strong className={`tabular-nums ${toneText(analytics.avgPnl, dark)}`}>
                      {analytics.avgPnl !== null ? signedMoney(analytics.avgPnl) : "—"}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Real Strategy Attribution */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-widest">
                  <span className={dark ? "text-slate-400" : "text-slate-500"}>Strategy attribution</span>
                  <span className={dark ? "text-slate-500" : "text-slate-400"}>Net realized</span>
                </div>
                <div className="flex flex-col gap-1.5">
                  {analytics.strategyBreakdown.slice(0, 4).map((strat) => {
                    const widthPct = Math.max(6, Math.min(100, (Math.abs(strat.net) / analytics.maxStratAbs) * 100));
                    const isUp = strat.net >= 0;
                    return (
                      <div
                        key={strat.name}
                        className={`rounded-xl border px-3 py-2 ${
                          dark ? "border-[#272c38]/80 bg-[#12151c]" : "border-slate-200/85 bg-slate-50/75"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className={`truncate font-semibold ${dark ? "text-slate-200" : "text-slate-800"}`}>
                            {strat.name}{" "}
                            <span className={`text-[10px] font-normal ${dark ? "text-slate-500" : "text-slate-400"}`}>
                              ({strat.wins}/{strat.count} wins)
                            </span>
                          </span>
                          <strong className={`shrink-0 tabular-nums ${toneText(strat.net, dark)}`}>{signedMoney(strat.net)}</strong>
                        </div>
                        <svg viewBox="0 0 100 4" className="mt-1.5 h-1 w-full overflow-hidden rounded-full" aria-hidden>
                          <rect x="0" y="0" width="100" height="4" rx="2" fill={dark ? "#1e293b" : "#e2e8f0"} />
                          <rect
                            x="0"
                            y="0"
                            width={widthPct}
                            height="4"
                            rx="2"
                            fill={isUp ? (dark ? "#10b981" : "#059669") : dark ? "#ef4444" : "#e11d48"}
                          />
                        </svg>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className={`rounded-xl border px-2.5 py-2 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200 bg-slate-50/75"}`}>
                  <span className={`block text-[0.58rem] font-extrabold uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>Best exit</span>
                  <strong className={`mt-0.5 block text-xs font-extrabold tabular-nums ${toneText(analytics.bestTrade, dark)}`}>
                    {analytics.bestTrade !== null ? signedMoney(analytics.bestTrade) : "—"}
                  </strong>
                </div>
                <div className={`rounded-xl border px-2.5 py-2 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200 bg-slate-50/75"}`}>
                  <span className={`block text-[0.58rem] font-extrabold uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>Worst exit</span>
                  <strong className={`mt-0.5 block text-xs font-extrabold tabular-nums ${toneText(analytics.worstTrade, dark)}`}>
                    {analytics.worstTrade !== null ? signedMoney(analytics.worstTrade) : "—"}
                  </strong>
                </div>
                <div className={`rounded-xl border px-2.5 py-2 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200 bg-slate-50/75"}`}>
                  <span className={`block text-[0.58rem] font-extrabold uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>Est. charges</span>
                  <strong className={`mt-0.5 block text-xs font-extrabold tabular-nums ${dark ? "text-slate-200" : "text-slate-800"}`}>
                    {money(analytics.totalCharges)}
                  </strong>
                </div>
              </div>
            </div>
          </PanelCard>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════
          ZONE 3: 2-COLUMN TERMINAL WORKSPACE (Matches RadarPage & DashboardPage)
          Left: Open + Ideas + Realized Ledger + Missed Profit Bento Grid
          Right: Sticky Trade History & Event Audit Feed
      ════════════════════════════════════════════════════════════════ */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* ── LEFT MAIN LEDGER COLUMN ── */}
        <div className="flex min-w-0 flex-col gap-4">
          {/* Twin Compact Trackers: Current Estimated + Ideas Simulated */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <PanelCard dark={dark} accentClass="from-sky-500 via-blue-500 to-teal-500" ariaLabel="Current estimated P&L">
              <PnlSectionHeader
                icon={Activity}
                iconTone={dark ? "border-sky-500/30 bg-sky-500/15 text-sky-400" : "border-sky-200 bg-sky-50 text-sky-600"}
                title="Current estimated P&L"
                subtitle={openEstimated.label}
                dark={dark}
                rightSlot={
                  <strong className={`text-base font-extrabold tabular-nums ${toneText(openEstimated.total, dark)}`}>
                    {openEstimated.total === null ? "—" : signedMoney(openEstimated.total)}
                  </strong>
                }
              />
              <div className="p-3.5">
                {openEstimated.items.length === 0 ? (
                  <div className={`rounded-xl border border-dashed px-3 py-2.5 text-center text-2xs ${dark ? "border-[#272c38] bg-[#12151c] text-slate-400" : "border-slate-200 bg-slate-50 text-slate-500"}`}>
                    No entered positions open.
                  </div>
                ) : (
                  <ul className="m-0 flex list-none flex-col gap-2 p-0">
                    {openEstimated.items.map((item) => (
                      <li
                        key={item.id}
                        className={`flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2 ${
                          dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200/85 bg-slate-50/75"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs">
                            <TradeLink item={item} dark={dark} />
                          </div>
                          <div className={`mt-0.5 truncate text-[10.5px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                            {item.kind ? PNL_KIND_LABEL[item.kind] : item.note} · peak {signedMoney(item.peakPnl)}
                          </div>
                        </div>
                        <strong className={`shrink-0 text-sm font-extrabold tabular-nums ${toneText(item.pnl, dark)}`}>
                          {item.pnl === null ? "n/a" : signedMoney(item.pnl)}
                        </strong>
                      </li>
                    ))}
                  </ul>
                )}
                {openEstimated.unavailable > 0 && (
                  <p
                    className={`mt-2 mb-0 rounded-lg border px-2.5 py-1.5 text-[10.5px] font-medium ${
                      dark ? "border-amber-500/30 bg-amber-500/10 text-amber-300" : "border-amber-200 bg-amber-50 text-amber-700"
                    }`}
                  >
                    {openEstimated.unavailable} position(s) without fresh prices - not in the total.
                  </p>
                )}
              </div>
            </PanelCard>

            <PanelCard dark={dark} accentClass="from-blue-500 via-violet-500 to-purple-500" ariaLabel="Ideas (simulated)">
              <PnlSectionHeader
                icon={Lightbulb}
                iconTone={dark ? "border-blue-500/30 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-600"}
                title="Ideas (simulated)"
                subtitle={ideasSimulated.label}
                dark={dark}
                rightSlot={
                  <strong className={`text-base font-extrabold tabular-nums ${toneText(ideasSimulated.total, dark)}`}>
                    {ideasSimulated.total === null ? "—" : signedMoney(ideasSimulated.total)}
                  </strong>
                }
              />
              <div className="p-3.5">
                {ideasSimulated.items.length === 0 ? (
                  <div className={`rounded-xl border border-dashed px-3 py-2.5 text-center text-2xs ${dark ? "border-[#272c38] bg-[#12151c] text-slate-400" : "border-slate-200 bg-slate-50 text-slate-500"}`}>
                    No active locked ideas.
                  </div>
                ) : (
                  <ul className="m-0 flex list-none flex-col gap-2 p-0">
                    {ideasSimulated.items.map((item) => (
                      <li
                        key={item.id}
                        className={`flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2 ${
                          dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200/85 bg-slate-50/75"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs">
                            <TradeLink item={item} dark={dark} />
                          </div>
                          <div className={`mt-0.5 truncate text-[10.5px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                            peak {signedMoney(item.peakPnl)} · simulated
                          </div>
                        </div>
                        <strong className={`shrink-0 text-sm font-extrabold tabular-nums ${toneText(item.pnl, dark)}`}>
                          {item.pnl === null ? "n/a" : signedMoney(item.pnl)}
                        </strong>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </PanelCard>
          </div>

          {/* Realized P&L Ledger (Bento Grid Cards with Fixed Select & Search) */}
          <PanelCard dark={dark} accentClass="from-emerald-500 via-teal-500 to-blue-500" ariaLabel="Realized P&L">
            <PnlSectionHeader
              icon={HandCoins}
              iconTone={dark ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-400" : "border-emerald-200 bg-emerald-50 text-emerald-600"}
              title="Realized P&L"
              subtitle={realized.label}
              dark={dark}
              rightSlot={
                <strong className={`text-lg font-extrabold tabular-nums ${toneText(realized.total, dark)}`}>
                  {signedMoney(realized.total)}
                </strong>
              }
            />

            <div
              className={`pnl-realized-filters flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 ${
                dark ? "border-[#272c38] bg-[#141820]" : "border-slate-200 bg-slate-50/80"
              }`}
            >
              <div className="pnl-realized-filter-pills flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRealizedFilter("ALL")}
                  className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    realizedFilter === "ALL"
                      ? dark
                        ? "border-blue-500/45 bg-blue-500/15 text-blue-200"
                        : "border-blue-600 bg-blue-600 text-white"
                      : dark
                        ? "border-[#272c38] bg-[#12151c] text-slate-400 hover:text-slate-200"
                        : "border-slate-200 bg-white text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {realized.closedCount} closed
                </button>
                <button
                  type="button"
                  onClick={() => setRealizedFilter("WINS")}
                  className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    realizedFilter === "WINS"
                      ? dark
                        ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-300"
                        : "border-emerald-600 bg-emerald-600 text-white"
                      : dark
                        ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/15"
                        : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                  }`}
                >
                  {realized.wins} up
                </button>
                <button
                  type="button"
                  onClick={() => setRealizedFilter("LOSSES")}
                  className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    realizedFilter === "LOSSES"
                      ? dark
                        ? "border-rose-500/50 bg-rose-500/20 text-rose-300"
                        : "border-rose-600 bg-rose-600 text-white"
                      : dark
                        ? "border-rose-500/25 bg-rose-500/10 text-rose-400 hover:bg-rose-500/15"
                        : "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                  }`}
                >
                  {realized.losses} down
                </button>
              </div>

              {realized.items.length > 0 && (
                <div className="pnl-realized-filter-tools flex flex-wrap items-center gap-2">
                  <label className="relative flex items-center">
                    <Search size={12} className={`pointer-events-none absolute left-2.5 ${dark ? "text-slate-500" : "text-slate-400"}`} aria-hidden />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter symbol…"
                      aria-label="Filter realized trades"
                      className={`h-8 w-32 sm:w-36 rounded-lg border pl-7 pr-2 text-xs outline-none transition-colors ${
                        dark
                          ? "border-[#363d4d]/90 bg-[#12151c] text-slate-200 placeholder:text-slate-500 focus:border-blue-500/50"
                          : "border-slate-300/90 bg-white text-slate-800 placeholder:text-slate-400 focus:border-blue-400"
                      }`}
                    />
                  </label>
                  <select
                    value={realizedSort}
                    onChange={(e) => setRealizedSort(e.target.value as RealizedSort)}
                    aria-label="Sort realized trades"
                    className={`h-8 cursor-pointer rounded-lg border px-2.5 text-xs font-semibold outline-none ${
                      dark
                        ? "border-[#363d4d]/90 bg-[#12151c] text-slate-200 [color-scheme:dark]"
                        : "border-slate-300/90 bg-white text-slate-800"
                    }`}
                  >
                    <option value="NEWEST" className={dark ? "bg-[#171b24] text-slate-100" : ""}>Newest first</option>
                    <option value="BEST" className={dark ? "bg-[#171b24] text-slate-100" : ""}>Highest profit</option>
                    <option value="WORST" className={dark ? "bg-[#171b24] text-slate-100" : ""}>Largest loss</option>
                  </select>
                </div>
              )}
            </div>

            <div className={`p-3.5 sm:p-4 ${dark ? "bg-[#0f1115]" : "bg-slate-100/70"}`}>
              {realized.items.length === 0 ? (
                <div className={`rounded-xl border border-dashed px-4 py-6 text-center text-xs ${dark ? "border-[#272c38] bg-[#171b24] text-slate-400" : "border-slate-300 bg-white text-slate-500"}`}>
                  No exits recorded yet.
                </div>
              ) : filteredRealized.length === 0 ? (
                <div className={`rounded-xl border border-dashed px-4 py-6 text-center text-xs ${dark ? "border-[#272c38] bg-[#171b24] text-slate-400" : "border-slate-300 bg-white text-slate-500"}`}>
                  No closed exits match your current filter.
                </div>
              ) : (
                <ul className="m-0 grid max-h-[26rem] list-none grid-cols-1 gap-2 overflow-y-auto p-0 pr-1 md:grid-cols-2 [scrollbar-width:thin]">
                  {filteredRealized.map((item) => {
                    const isWin = item.realized >= 0;
                    const barPct = Math.max(4, Math.min(100, (Math.abs(item.realized) / analytics.maxAbsTrade) * 100));
                    return (
                      <li
                        key={item.id}
                        className={`flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 transition-colors ${
                          dark
                            ? "border-[#272c38]/90 bg-[#171b24] hover:border-[#363d4d]"
                            : "border-slate-200/90 bg-white hover:border-blue-200"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-[10.5px] font-extrabold ${
                              isWin
                                ? dark
                                  ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                                  : "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : dark
                                  ? "border-rose-500/30 bg-rose-500/15 text-rose-300"
                                  : "border-rose-200 bg-rose-50 text-rose-700"
                            }`}
                            aria-hidden
                          >
                            {(item.underlyingSymbol ?? "—").slice(0, 2)}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-xs">
                              <TradeLink item={item} dark={dark} />
                            </div>
                            <div className={`mt-0.5 truncate text-[10.5px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                              {item.closed ? `closed ${dateTime(item.closedAt)}` : `${item.lotsClosed} of ${item.lots} lots`} · chg {money(item.charges)}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <strong className={`text-xs font-extrabold tabular-nums ${toneText(item.realized, dark)}`}>
                            {signedMoney(item.realized)}
                          </strong>
                          <svg viewBox="0 0 80 4" className="h-1 w-14 overflow-hidden rounded-full" aria-hidden>
                            <rect x="0" y="0" width="80" height="4" rx="2" fill={dark ? "#1e293b" : "#e2e8f0"} />
                            <rect
                              x="0"
                              y="0"
                              width={(barPct / 100) * 80}
                              height="4"
                              rx="2"
                              fill={isWin ? (dark ? "#10b981" : "#059669") : dark ? "#ef4444" : "#e11d48"}
                            />
                          </svg>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {realized.closedWithoutPrices.length > 0 && (
                <p className={`mt-2.5 mb-0 text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                  {realized.closedWithoutPrices.length} closed without exit prices - not counted.
                </p>
              )}
            </div>
          </PanelCard>

          {/* Missed Profit Audit — Modern 2-Column Bento Cards replacing clunky wide HTML table */}
          <PanelCard dark={dark} accentClass="from-amber-500 via-orange-500 to-rose-500" ariaLabel="Missed profit (estimate)">
            <PnlSectionHeader
              icon={Target}
              iconTone={dark ? "border-amber-500/30 bg-amber-500/15 text-amber-400" : "border-amber-200 bg-amber-50 text-amber-600"}
              title="Missed profit (estimate)"
              subtitle={missedProfit.label}
              dark={dark}
              rightSlot={
                <div className="flex flex-wrap items-center gap-2.5">
                  {missedProfit.items.length > 0 && (
                    <div
                      className={`inline-flex flex-wrap items-center gap-1 rounded-full border p-0.5 ${
                        dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-white"
                      }`}
                    >
                      {(
                        [
                          { id: "ALL", label: `All (${missedProfit.items.length + missedProfit.openGiveBack.length})` },
                          { id: "ZERO_KEPT", label: `0% kept (${zeroKeptCount})` },
                          { id: "PARTIAL", label: "Partial kept" },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setMissedFilter(f.id)}
                          className={`cursor-pointer rounded-full border-0 px-2.5 py-1 text-[10.5px] font-bold transition-colors ${
                            missedFilter === f.id
                              ? dark
                                ? "bg-amber-500/20 text-amber-300"
                                : "bg-slate-900 text-white"
                              : dark
                                ? "bg-transparent text-slate-400 hover:text-slate-200"
                                : "bg-transparent text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  )}
                  <strong className={`text-lg font-extrabold tabular-nums ${dark ? "text-amber-400" : "text-amber-600"}`}>
                    {money(missedProfit.totalEstimate)}
                  </strong>
                </div>
              }
            />

            <div className={`p-3.5 sm:p-4 ${dark ? "bg-[#0f1115]" : "bg-slate-100/70"}`}>
              {missedProfit.items.length === 0 && missedProfit.openGiveBack.length === 0 ? (
                <div className={`rounded-xl border border-dashed px-4 py-6 text-center text-xs ${dark ? "border-[#272c38] bg-[#171b24] text-slate-400" : "border-slate-300 bg-white text-slate-500"}`}>
                  Nothing missed so far.
                </div>
              ) : missedClosedItems.length === 0 && (missedFilter !== "ALL" || missedProfit.openGiveBack.length === 0) ? (
                <div className={`rounded-xl border border-dashed px-4 py-6 text-center text-xs ${dark ? "border-[#272c38] bg-[#171b24] text-slate-400" : "border-slate-300 bg-white text-slate-500"}`}>
                  No rows match this missed-profit filter.
                </div>
              ) : (
                <div className="pnl-missed-list grid max-h-[34rem] grid-cols-1 gap-2.5 overflow-y-auto pr-1 md:grid-cols-2 [scrollbar-width:thin]">
                  {missedClosedItems.map((item) => (
                    <article
                      key={item.id}
                      className={`flex flex-col justify-between gap-2.5 rounded-[14px] border p-3.5 transition-colors ${
                        dark
                          ? "border-[#272c38]/90 bg-[#171b24] hover:border-[#363d4d]"
                          : "border-slate-200/90 bg-white hover:border-amber-200"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-xs">
                            <TradeLink item={item} dark={dark} />
                          </div>
                          <span className={`mt-0.5 block text-[10.5px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                            {STATE_LABEL[item.tradeState]}
                            {item.firstTargetAlertAt ? ` · target alert ${dateTime(item.firstTargetAlertAt)}` : ""}
                          </span>
                        </div>
                        <span
                          className={`shrink-0 rounded-lg border px-2 py-0.5 text-xs font-extrabold tabular-nums ${
                            dark
                              ? "border-amber-500/30 bg-amber-500/12 text-amber-300"
                              : "border-amber-200 bg-amber-50 text-amber-700"
                          }`}
                          title="Not captured (estimate)"
                        >
                          {money(item.missedEstimate)}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                        <div className={`rounded-xl border px-2.5 py-1.5 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200/80 bg-slate-50/75"}`}>
                          <span className="block text-[0.54rem] font-extrabold uppercase tracking-wider text-slate-400">Best value seen</span>
                          <strong className={`mt-0.5 block text-xs font-extrabold tabular-nums ${dark ? "text-emerald-400" : "text-emerald-600"}`}>
                            {signedMoney(item.peakPnl)}
                          </strong>
                          <span className={`block truncate text-[0.58rem] ${dark ? "text-slate-500" : "text-slate-400"}`}>
                            {dateTime(item.peakAt)}
                          </span>
                        </div>

                        <div className={`rounded-xl border px-2.5 py-1.5 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200/80 bg-slate-50/75"}`}>
                          <span className="block text-[0.54rem] font-extrabold uppercase tracking-wider text-slate-400">Final</span>
                          <strong className={`mt-0.5 block text-xs font-extrabold tabular-nums ${toneText(item.finalValue, dark)}`}>
                            {signedMoney(item.finalValue)}
                          </strong>
                          <span className={`block truncate text-[0.58rem] ${dark ? "text-slate-500" : "text-slate-400"}`}>
                            {label(item.finalKind)}
                          </span>
                        </div>

                        <div className={`col-span-2 flex flex-col justify-center rounded-xl border px-2.5 py-1.5 sm:col-span-1 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200/80 bg-slate-50/75"}`}>
                          <span className="block text-[0.54rem] font-extrabold uppercase tracking-wider text-slate-400">Capture</span>
                          {item.finalValue !== null ? (
                            <div className="mt-1">
                              <KeptBar peak={item.peakPnl} final={item.finalValue} dark={dark} />
                            </div>
                          ) : (
                            <span className="mt-0.5 text-[0.65rem] text-slate-500">—</span>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}

                  {missedFilter === "ALL" &&
                    missedProfit.openGiveBack.map((item) => (
                      <article
                        key={`open-${item.id}`}
                        className={`flex flex-col justify-between gap-2.5 rounded-[14px] border p-3.5 transition-colors ${
                          dark
                            ? "border-[#272c38]/90 bg-[#171b24] hover:border-[#363d4d]"
                            : "border-slate-200/90 bg-white hover:border-sky-200"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate text-xs">
                              <TradeLink item={item} dark={dark} />
                            </div>
                            <span className={`mt-0.5 block text-[10.5px] font-semibold ${dark ? "text-sky-400" : "text-sky-600"}`}>
                              still open
                            </span>
                          </div>
                          <span
                            className={`shrink-0 rounded-lg border px-2 py-0.5 text-xs font-extrabold tabular-nums ${
                              dark
                                ? "border-amber-500/30 bg-amber-500/12 text-amber-300"
                                : "border-amber-200 bg-amber-50 text-amber-700"
                            }`}
                          >
                            {money(item.givenBackFromPeak)} given back
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                          <div className={`rounded-xl border px-2.5 py-1.5 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200/80 bg-slate-50/75"}`}>
                            <span className="block text-[0.54rem] font-extrabold uppercase tracking-wider text-slate-400">Best value seen</span>
                            <strong className={`mt-0.5 block text-xs font-extrabold tabular-nums ${dark ? "text-emerald-400" : "text-emerald-600"}`}>
                              {signedMoney(item.peakPnl)}
                            </strong>
                          </div>

                          <div className={`rounded-xl border px-2.5 py-1.5 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200/80 bg-slate-50/75"}`}>
                            <span className="block text-[0.54rem] font-extrabold uppercase tracking-wider text-slate-400">Current</span>
                            <strong className={`mt-0.5 block text-xs font-extrabold tabular-nums ${toneText(item.pnl, dark)}`}>
                              {signedMoney(item.pnl)}
                            </strong>
                            <span className={`block text-[0.58rem] ${dark ? "text-slate-500" : "text-slate-400"}`}>now</span>
                          </div>

                          <div className={`col-span-2 flex flex-col justify-center rounded-xl border px-2.5 py-1.5 sm:col-span-1 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200/80 bg-slate-50/75"}`}>
                            <span className="block text-[0.54rem] font-extrabold uppercase tracking-wider text-slate-400">Capture</span>
                            {item.pnl !== null ? (
                              <div className="mt-1">
                                <KeptBar peak={item.peakPnl} final={item.pnl} dark={dark} />
                              </div>
                            ) : (
                              <span className="mt-0.5 text-[0.65rem] text-slate-500">—</span>
                            )}
                          </div>
                        </div>
                      </article>
                    ))}
                </div>
              )}
            </div>
          </PanelCard>
        </div>

        {/* ── RIGHT STICKY RAIL: TRADE HISTORY & LEDGER AUDIT ── */}
        <aside className="flex min-w-0 flex-col gap-3 xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)]">
          <SectionHeader dark={dark}>Ledger Activity</SectionHeader>

          <PanelCard
            dark={dark}
            accentClass="from-slate-500 via-blue-500 to-sky-500"
            ariaLabel="Trade history"
            className="min-h-0 flex-1"
          >
            <PnlSectionHeader
              icon={History}
              iconTone={dark ? "border-blue-500/30 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-600"}
              title="Trade history"
              subtitle="Locks, entries, exits, archives & expiries"
              dark={dark}
              rightSlot={
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10.5px] font-bold tabular-nums ${
                    dark ? "border-[#363d4d] bg-[#12151c] text-slate-300" : "border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  {history.length}
                </span>
              }
            />

            <div className="flex min-h-0 flex-1 flex-col p-3.5">
              {history.length > 0 && (
                <div className="mb-2.5 flex shrink-0 flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "ALL", label: "All activity" },
                      { id: "EXITS", label: "Exits only" },
                      { id: "ENTRIES", label: "Entries & locks" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setHistoryFilter(tab.id)}
                      className={`cursor-pointer rounded-full border px-2.5 py-1 text-[10.5px] font-bold transition-colors ${
                        historyFilter === tab.id
                          ? dark
                            ? "border-blue-500/45 bg-blue-500/15 text-blue-200"
                            : "border-blue-600 bg-blue-600 text-white"
                          : dark
                            ? "border-[#272c38] bg-[#12151c] text-slate-400 hover:text-slate-200"
                            : "border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              )}

              {history.length === 0 ? (
                <div className={`rounded-xl border border-dashed px-4 py-6 text-center text-xs ${dark ? "border-[#272c38] bg-[#12151c] text-slate-400" : "border-slate-200 bg-slate-50 text-slate-500"}`}>
                  No history yet.
                </div>
              ) : filteredHistory.length === 0 ? (
                <div className={`rounded-xl border border-dashed px-4 py-6 text-center text-xs ${dark ? "border-[#272c38] bg-[#12151c] text-slate-400" : "border-slate-200 bg-slate-50 text-slate-500"}`}>
                  No events match this filter.
                </div>
              ) : (
                <ol className="m-0 flex min-h-0 max-h-[34rem] flex-1 list-none flex-col gap-2 overflow-y-auto p-0 pr-1 [scrollbar-width:thin]">
                  {filteredHistory.map((event) => {
                    const meta = HISTORY_ICON[event.kind] ?? {
                      icon: CircleDot,
                      darkClass: "bg-slate-800 text-slate-400 border-[#363d4d]",
                      lightClass: "bg-slate-100 text-slate-600 border-slate-200",
                    };
                    const Icon = meta.icon;
                    return (
                      <li
                        key={event.id}
                        className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-2 ${
                          dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200/85 bg-slate-50/75"
                        }`}
                      >
                        <div className="flex min-w-0 items-start gap-2">
                          <span
                            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                              dark ? meta.darkClass : meta.lightClass
                            }`}
                            aria-hidden
                          >
                            <Icon size={12} />
                          </span>
                          <div className="min-w-0 text-[11.5px]">
                            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                              <strong className={`font-bold ${dark ? "text-slate-100" : "text-slate-900"}`}>{label(event.kind)}</strong>
                              <TradeLink item={{ id: event.tradeId, underlyingSymbol: event.underlyingSymbol, strategy: event.strategy }} dark={dark} />
                            </div>
                            <time className={`mt-0.5 block text-[10px] ${dark ? "text-slate-400" : "text-slate-500"}`}>{dateTime(event.at)}</time>
                          </div>
                        </div>

                        {event.pnl !== null && event.pnl !== 0 && (
                          <strong
                            className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums ${
                              event.pnl >= 0
                                ? dark
                                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                                  : "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : dark
                                  ? "border-rose-500/30 bg-rose-500/10 text-rose-400"
                                  : "border-rose-200 bg-rose-50 text-rose-700"
                            }`}
                          >
                            {signedMoney(event.pnl)}
                          </strong>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </PanelCard>
        </aside>
      </div>
    </div>
  );
}

/** Realized, open, simulated and missed money in one place - never added together. */
export function PnlPage() {
  const { dark } = useAppTheme();
  const todayIst = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Kolkata",
  });

  return (
    <div
      data-dashboard-themed="true"
      className={`pnl-page min-h-[calc(100vh-40px)] pb-10 transition-colors duration-200 ${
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
            <Radio size={12} className={dark ? "text-blue-400" : "text-blue-600"} aria-hidden />
            <span className={`font-extrabold uppercase tracking-[0.14em] ${dark ? "text-blue-400" : "text-blue-700"}`}>
              Accounting &amp; Performance Ledger · Audit Desk
            </span>
          </div>

          <div className="flex items-center gap-3 font-bold uppercase tracking-[0.12em]">
            <span className="inline-flex items-center gap-1.5">
              <Clock size={11} className={dark ? "text-blue-400" : "text-blue-600"} aria-hidden />
              {todayIst}
            </span>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.6rem] font-bold ${
              dark
                ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                : "border-emerald-200 bg-emerald-50 text-emerald-700"
            }`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden />
            SEPARATE BUCKETS
          </span>
        </div>
      </div>

      <div className="page pnl-page-content relative flex flex-col gap-4 pt-3.5">
        <div
          className={`pointer-events-none absolute -inset-x-6 -top-4 h-[360px] ${
            dark
              ? "bg-transparent"
              : "bg-transparent"
          }`}
          aria-hidden
        />

        {/* ════════════════════════════════════════════════════════════════
            ZONE 1A: COMMAND HEADER (Matches DashboardPage & RadarPage)
        ════════════════════════════════════════════════════════════════ */}
        <header className="relative z-10 flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div className="flex flex-col gap-1">
            <h1 className={`m-0 text-2xl font-extrabold tracking-tight sm:text-[1.75rem] ${dark ? "text-white" : "text-slate-950"}`}>
              P&amp;L
            </h1>
            <p className={`m-0 max-w-3xl text-xs leading-relaxed ${dark ? "text-slate-400" : "text-slate-500"}`}>
              What your watched ideas and bought positions added up to. Realized, estimated, and simulated money are always shown apart and never added together.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              to="/eod-report"
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold no-underline transition-all ${
                dark
                  ? "border-[#272c38] bg-[#171b24] text-slate-200 hover:border-blue-400/60 hover:text-blue-400"
                  : "border-slate-300 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-700"
              }`}
            >
              <FileText size={13} aria-hidden />
              Day report
            </Link>
            <Link
              to="/insights"
              className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold no-underline transition-all ${
                dark
                  ? "border-blue-500/35 bg-blue-500/15 text-blue-200 hover:bg-blue-500/25"
                  : "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
              }`}
            >
              <Activity size={13} aria-hidden />
              Outcomes
            </Link>
          </div>
        </header>

        <PnlSummary />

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
            <ShieldAlert size={14} className={dark ? "shrink-0 text-blue-400" : "shrink-0 text-blue-600"} aria-hidden />
            <span>Accounting integrity: Realized exits, open mark-to-mid estimates, and simulated watchlist ideas are kept strictly separate.</span>
          </div>
          <span className="text-[0.6rem] font-bold uppercase tracking-[0.12em] tabular-nums">
            ALL TIMES IN IST
          </span>
        </footer>
      </div>
    </div>
  );
}
