import { useId, useMemo, useState, type ReactNode } from "react";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Award,
  BellRing,
  Clock,
  Eye,
  Filter,
  Hourglass,
  Layers,
  Lightbulb,
  PieChart,
  Search,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useGetTradeOutcomesQuery } from "../../api/tradesApi";
import type { OutcomeGroupStatsDto, OutcomeVerdict, TradeOutcomeItemDto, TradeOutcomesDto } from "../../api/types";
import { useAppTheme } from "../theme/ThemeProvider";
import { dateTime, label, lockTitle, money, signedMoney } from "./format";

/** 45 -> "45m", 190 -> "3h 10m", 3000 -> "2d 2h". */
export function duration(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return "—";
  if (minutes < 60) return `${Math.round(minutes)}m`;
  if (minutes < 24 * 60) {
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    return m ? `${h}h ${m}m` : `${h}h`;
  }
  const d = Math.floor(minutes / (24 * 60));
  const h = Math.round((minutes % (24 * 60)) / 60);
  return h ? `${d}d ${h}h` : `${d}d`;
}

const FINAL_KIND: Record<string, string> = {
  REALIZED: "realized",
  EXPIRY_ESTIMATE: "at expiry (est.)",
  SIMULATED_LATEST: "simulated",
  ESTIMATED_LATEST: "estimated",
  UNKNOWN: "no exit prices",
};

const pnlTone = (value: number | null | undefined, dark: boolean) => {
  if (value === null || value === undefined || value === 0) return dark ? "text-slate-400" : "text-slate-500";
  return value > 0 ? (dark ? "text-emerald-400" : "text-emerald-600") : dark ? "text-rose-400" : "text-rose-600";
};

function verdictBadgeClass(code: OutcomeVerdict, dark: boolean): string {
  switch (code) {
    case "NEAR_PEAK":
    case "PROFIT":
      return dark
        ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-300"
        : "border-emerald-200 bg-emerald-50 text-emerald-700";
    case "GAVE_BACK":
    case "WAS_UP":
      return dark
        ? "border-amber-500/35 bg-amber-500/12 text-amber-300"
        : "border-amber-200 bg-amber-50 text-amber-800";
    case "LOSS":
      return dark
        ? "border-rose-500/35 bg-rose-500/12 text-rose-300"
        : "border-rose-200 bg-rose-50 text-rose-700";
    case "OPEN":
      return dark
        ? "border-blue-500/35 bg-blue-500/12 text-blue-400"
        : "border-blue-200 bg-blue-50 text-blue-700";
    default:
      return dark ? "border-[#363d4d] bg-slate-800/70 text-slate-300" : "border-slate-200 bg-slate-100 text-slate-600";
  }
}

function verdictHex(code: OutcomeVerdict): string {
  switch (code) {
    case "NEAR_PEAK":
      return "#10b981";
    case "PROFIT":
      return "#2962ff";
    case "GAVE_BACK":
    case "WAS_UP":
      return "#f59e0b";
    case "LOSS":
      return "#ef4444";
    case "OPEN":
      return "#6366f1";
    default:
      return "#64748b";
  }
}

function SectionHead({
  icon: Icon,
  iconTone,
  title,
  hint,
  rightSlot,
  dark,
}: {
  icon: LucideIcon;
  iconTone: string;
  title: string;
  hint?: string;
  rightSlot?: ReactNode;
  dark: boolean;
}) {
  return (
    <div
      className={`outcomes-section-head flex flex-wrap items-center justify-between gap-2.5 border-b px-4 py-3 ${
        dark ? "border-[#272c38]/90 bg-[#141820]" : "border-slate-200/85 bg-slate-50/75"
      }`}
    >
      <div className="outcomes-section-head-copy flex min-w-0 flex-1 items-center gap-2.5">
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${iconTone}`} aria-hidden>
          <Icon size={14} />
        </span>
        <div className="min-w-0">
          <h3 className={`outcomes-section-title m-0 text-xs font-bold tracking-tight ${dark ? "text-slate-100" : "text-slate-900"}`}>{title}</h3>
          {hint && <p className={`m-0 mt-0.5 text-[10.5px] leading-snug ${dark ? "text-slate-400" : "text-slate-500"}`}>{hint}</p>}
        </div>
      </div>
      {rightSlot && <div className="outcomes-section-head-right shrink-0">{rightSlot}</div>}
    </div>
  );
}

/** Pure-SVG centered zero-line diverging bar. */
function AvgBar({ value, scale, dark }: { value: number | null; scale: number; dark: boolean }) {
  const halfWidth = value === null || scale <= 0 ? 0 : Math.min(48, (Math.abs(value) / scale) * 48);
  const isWin = value !== null && value >= 0;
  return (
    <svg viewBox="0 0 100 10" preserveAspectRatio="none" className="block h-2 w-full overflow-hidden rounded-full" aria-hidden>
      <rect x="0" y="2" width="100" height="6" rx="3" fill={dark ? "#1e293b" : "#e2e8f0"} />
      <rect x="49.5" y="0" width="1" height="10" fill={dark ? "#475569" : "#94a3b8"} />
      {halfWidth > 0 && (
        <rect
          x={isWin ? 50 : 50 - halfWidth}
          y="2"
          width={halfWidth}
          height="6"
          rx="2"
          fill={isWin ? (dark ? "#10b981" : "#059669") : dark ? "#ef4444" : "#e11d48"}
        />
      )}
    </svg>
  );
}

function CaptureMeter({ percent, dark }: { percent: number | null; dark: boolean }) {
  const pct = percent === null ? 0 : Math.min(100, Math.max(0, percent));
  const fillColor = pct >= 80 ? (dark ? "#10b981" : "#059669") : pct >= 40 ? "#f59e0b" : dark ? "#ef4444" : "#e11d48";
  return (
    <svg viewBox="0 0 100 6" preserveAspectRatio="none" className="mt-1 block h-1.5 w-20 overflow-hidden rounded-full" aria-hidden>
      <rect x="0" y="0" width="100" height="6" rx="3" fill={dark ? "#1e293b" : "#e2e8f0"} />
      {pct > 0 && <rect x="0" y="0" width={pct} height="6" rx="3" fill={fillColor} />}
    </svg>
  );
}

/** Pure-SVG segmented donut chart showing exact distribution of trade verdicts. */
function OutcomeDonut({
  verdicts,
  dark,
}: {
  verdicts: Array<{ code: OutcomeVerdict; label: string; count: number }>;
  dark: boolean;
}) {
  const total = verdicts.reduce((acc, v) => acc + v.count, 0);
  const radius = 34;
  const circumference = 2 * Math.PI * radius;

  let cumulative = 0;
  const segments = verdicts.map((v) => {
    const fraction = total > 0 ? v.count / total : 0;
    const len = fraction * circumference;
    const angle = total > 0 ? (cumulative / total) * 360 - 90 : -90;
    cumulative += v.count;
    return { ...v, len, angle };
  });

  return (
    <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
      <svg viewBox="0 0 88 88" className="h-20 w-20" aria-hidden>
        <circle cx="44" cy="44" r={radius} fill="none" stroke={dark ? "#1e293b" : "#e2e8f0"} strokeWidth="8.5" />
        {segments.map(
          (seg) =>
            seg.len > 0 && (
              <circle
                key={seg.code}
                cx="44"
                cy="44"
                r={radius}
                fill="none"
                stroke={verdictHex(seg.code)}
                strokeWidth="8.5"
                strokeDasharray={`${Math.max(1, seg.len - 1.5)} ${circumference}`}
                transform={`rotate(${seg.angle} 44 44)`}
              />
            )
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <strong className={`text-base font-extrabold leading-none tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>{total}</strong>
        <span className={`mt-0.5 text-[8px] font-bold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-500"}`}>Trades</span>
      </div>
    </div>
  );
}

/** Interactive SVG Peak-Seen vs Final Realized Capture Chart built from real closed trades. */
function PeakVsFinalChart({ items, dark }: { items: TradeOutcomeItemDto[]; dark: boolean }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const closed = useMemo(
    () =>
      items
        .filter((it) => it.tradeState !== "IDEA" && !it.open && it.final.value !== null)
        .slice(0, 14)
        .reverse(),
    [items]
  );

  if (closed.length === 0) return null;

  const width = 520;
  const height = 165;
  const padL = 52;
  const padR = 12;
  const padT = 16;
  const padB = 22;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxPos = Math.max(200, ...closed.map((c) => Math.max(c.peakPnl, c.final.value ?? 0, 0)));
  const minNeg = Math.min(0, ...closed.map((c) => c.final.value ?? 0));
  const span = Math.max(200, maxPos - minNeg);
  const toY = (v: number) => padT + ((maxPos - v) / span) * plotH;
  const zeroY = toY(0);
  const slot = plotW / Math.max(1, closed.length);
  const barW = Math.max(6, Math.min(18, slot * 0.56));
  const activeItem = hoveredIdx !== null ? closed[hoveredIdx] ?? null : closed[closed.length - 1] ?? null;

  return (
    <div className="flex flex-col gap-2">
      <div
        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-[11px] ${
          dark ? "border-[#272c38] bg-[#12151c] text-slate-300" : "border-slate-200 bg-slate-50 text-slate-700"
        }`}
      >
        {activeItem ? (
          <>
            <span className="truncate font-semibold">
              {activeItem.underlyingSymbol} · {lockTitle({ strategy: activeItem.strategy, lockKind: activeItem.lockKind, sourceStrategy: activeItem.sourceStrategy ?? null })}
            </span>
            <span className="flex shrink-0 items-center gap-3 tabular-nums">
              <span className={dark ? "text-amber-300" : "text-amber-700"}>Peak {signedMoney(activeItem.peakPnl)}</span>
              <strong className={pnlTone(activeItem.final.value, dark)}>Final {signedMoney(activeItem.final.value)}</strong>
            </span>
          </>
        ) : null}
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full select-none" role="img" aria-label="Peak seen vs final realized comparison">
        <line x1={padL} y1={toY(maxPos)} x2={width - padR} y2={toY(maxPos)} stroke={dark ? "#1e293b" : "#f1f5f9"} strokeWidth="1" />
        <line x1={padL} y1={zeroY} x2={width - padR} y2={zeroY} stroke={dark ? "#334155" : "#cbd5e1"} strokeDasharray="4 4" strokeWidth="1.2" />
        {minNeg < 0 && <line x1={padL} y1={toY(minNeg)} x2={width - padR} y2={toY(minNeg)} stroke={dark ? "#1e293b" : "#f1f5f9"} strokeWidth="1" />}

        <text x={padL - 7} y={toY(maxPos) + 4} textAnchor="end" fontSize="9.5" fill={dark ? "#64748b" : "#94a3b8"}>
          {signedMoney(Math.round(maxPos))}
        </text>
        <text x={padL - 7} y={zeroY + 3.5} textAnchor="end" fontSize="9.5" fill={dark ? "#94a3b8" : "#64748b"}>
          ₹0
        </text>
        {minNeg < 0 && (
          <text x={padL - 7} y={toY(minNeg) + 3} textAnchor="end" fontSize="9.5" fill={dark ? "#64748b" : "#94a3b8"}>
            {signedMoney(Math.round(minNeg))}
          </text>
        )}

        {closed.map((c, idx) => {
          const cx = padL + idx * slot + slot / 2;
          const peakH = c.peakPnl > 0 ? Math.max(2, zeroY - toY(c.peakPnl)) : 0;
          const finVal = c.final.value ?? 0;
          const finH = Math.max(2, Math.abs(zeroY - toY(finVal)));
          const finY = finVal >= 0 ? zeroY - finH : zeroY;
          const active = hoveredIdx === idx;
          return (
            <g key={c.id} onMouseEnter={() => setHoveredIdx(idx)} onMouseLeave={() => setHoveredIdx(null)} className="cursor-pointer">
              <rect x={cx - slot / 2} y={padT} width={slot} height={plotH} fill="transparent" />
              {peakH > 0 && (
                <rect
                  x={cx - barW / 2}
                  y={zeroY - peakH}
                  width={barW}
                  height={peakH}
                  rx="2.5"
                  fill={dark ? "rgba(245, 158, 11, 0.24)" : "rgba(245, 158, 11, 0.28)"}
                  stroke={active ? "#f59e0b" : "none"}
                  strokeWidth="1"
                />
              )}
              <rect
                x={cx - barW * 0.34}
                y={finY}
                width={barW * 0.68}
                height={finH}
                rx="2"
                fill={finVal >= 0 ? (active ? "#34d399" : "#10b981") : active ? "#fb7185" : "#ef4444"}
              />
            </g>
          );
        })}

        <text x={padL} y={height - 5} fontSize="9.5" fill={dark ? "#64748b" : "#94a3b8"}>
          Amber halo = Best value seen · Solid bar = Final result (last {closed.length} exits)
        </text>
      </svg>
    </div>
  );
}

/** Visual Card List for Entry Windows & Holding Duration (cleanly eliminates empty table voids). */
function GroupVisualList({
  rows,
  dark,
}: {
  rows: Array<{ key: string; label: string; stats: OutcomeGroupStatsDto; extra?: string }>;
  dark: boolean;
}) {
  const scale = Math.max(0, ...rows.map((row) => Math.abs(row.stats.avg ?? 0)));
  if (rows.length === 0) {
    return (
      <div className={`rounded-xl border px-3.5 py-4 text-center text-xs ${dark ? "border-[#272c38] bg-[#12151c] text-slate-400" : "border-slate-200 bg-slate-50 text-slate-500"}`}>
        No closed positions yet.
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {rows.map(({ key, label: name, stats, extra }) => (
        <div
          key={key}
          title={`${name}: ${stats.count} closed, ${stats.wins} won, ${signedMoney(stats.total)} in total${extra ? ` · ${extra}` : ""}`}
          className={`rounded-xl border px-3 py-2.5 transition-colors ${
            dark ? "border-[#272c38]/85 bg-[#12151c] hover:border-[#363d4d]" : "border-slate-200/85 bg-slate-50/75 hover:border-slate-300"
          }`}
        >
          <div className="flex items-start justify-between gap-2 text-xs">
            <div className="min-w-0">
              <strong className={`block truncate font-semibold ${dark ? "text-slate-100" : "text-slate-900"}`}>{name}</strong>
              <span className={`block text-[10.5px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                {stats.count} trade{stats.count === 1 ? "" : "s"} · {stats.winRate === null ? "—" : `${stats.winRate}% won`}
                {extra ? ` · ${extra}` : ""}
              </span>
            </div>
            <strong className={`shrink-0 text-xs font-extrabold tabular-nums ${pnlTone(stats.avg, dark)}`}>
              {stats.avg === null ? "—" : signedMoney(stats.avg)}
            </strong>
          </div>
          <div className="mt-2">
            <AvgBar value={stats.avg} scale={scale} dark={dark} />
          </div>
        </div>
      ))}
    </div>
  );
}

function StrategyWinRing({ rate, dark }: { rate: number | null; dark: boolean }) {
  const safe = rate !== null ? Math.min(100, Math.max(0, Math.round(rate))) : 0;
  const r = 18;
  const c = 2 * Math.PI * r;
  const offset = rate !== null ? c * (1 - safe / 100) : c;
  return (
    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center">
      <svg viewBox="0 0 44 44" className="h-12 w-12 -rotate-90" aria-hidden>
        <circle cx="22" cy="22" r={r} fill="none" stroke={dark ? "#1e293b" : "#e2e8f0"} strokeWidth="4.5" />
        {rate !== null && (
          <circle
            cx="22"
            cy="22"
            r={r}
            fill="none"
            stroke={safe >= 50 ? "#10b981" : safe > 0 ? "#f59e0b" : "#ef4444"}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
          />
        )}
      </svg>
      <span className={`absolute text-[10px] font-extrabold tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>
        {rate === null ? "—" : `${safe}%`}
      </span>
    </div>
  );
}

type Show = "ALL" | "POSITIONS" | "IDEAS";
const SHOW: Array<[Show, string]> = [
  ["ALL", "All"],
  ["POSITIONS", "Bought positions"],
  ["IDEAS", "Watched setups"],
];

function TimelineRow({ item, dark }: { item: TradeOutcomeItemDto; dark: boolean }) {
  const t = item.timing;
  const verdict = item.verdict;
  const bought = item.tradeState !== "IDEA";

  return (
    <tr className={`align-top transition-colors ${dark ? "hover:bg-[#131b2c]/70" : "hover:bg-slate-100/60"}`}>
      <td className="px-3.5 py-3">
        <Link
          className={`group/link inline-flex items-center gap-1 font-semibold no-underline ${
            dark ? "text-slate-100 hover:text-blue-400" : "text-slate-900 hover:text-blue-600"
          }`}
          to={`/trades/${item.id}`}
        >
          <span>
            {item.underlyingSymbol}{" "}
            <span className={`font-medium ${dark ? "text-slate-400 group-hover/link:text-slate-300" : "text-slate-500"}`}>
              · {lockTitle({ strategy: item.strategy, lockKind: item.lockKind, sourceStrategy: item.sourceStrategy ?? null })}
            </span>
          </span>
          <ArrowUpRight size={11} className="shrink-0 opacity-40 transition-opacity group-hover/link:opacity-100" aria-hidden />
        </Link>
        <span className={`mt-0.5 block text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
          {bought ? `Bought${item.lots ? ` · ${item.lots} lot${item.lots === 1 ? "" : "s"}` : ""}` : "Watched setup"}
        </span>
      </td>
      <td className={`whitespace-nowrap px-3 py-3 text-[11px] ${dark ? "text-slate-200" : "text-slate-800"}`}>
        {t ? dateTime(t.startedAt) : dateTime(item.lockedAt)}
        <span className={`mt-0.5 block ${dark ? "text-slate-400" : "text-slate-500"}`}>
          {t?.endedAt ? `→ ${dateTime(t.endedAt)}` : item.open ? "still running" : item.closedAt ? `→ ${dateTime(item.closedAt)}` : ""}
        </span>
      </td>
      <td className={`whitespace-nowrap px-3 py-3 font-semibold tabular-nums ${dark ? "text-slate-200" : "text-slate-800"}`}>
        {t ? duration(t.heldMinutes) : "—"}
        {item.open && <span className={`block text-[10.5px] font-normal ${dark ? "text-blue-400" : "text-blue-600"}`}>so far</span>}
      </td>
      <td className="whitespace-nowrap px-3 py-3 tabular-nums">
        <span className={`font-bold ${pnlTone(item.peakPnl, dark)}`}>{signedMoney(item.peakPnl)}</span>
        {t?.toPeakMinutes !== null && t?.toPeakMinutes !== undefined && (
          <span className={`mt-0.5 block text-[10.5px] ${dark ? "text-slate-400" : "text-slate-500"}`}>after {duration(t.toPeakMinutes)}</span>
        )}
      </td>
      <td className="whitespace-nowrap px-3 py-3 text-[11px]">
        {item.targetReachedAt ? (
          <span className={`font-semibold ${dark ? "text-emerald-400" : "text-emerald-600"}`}>
            Hit{t?.toTargetMinutes !== null && t?.toTargetMinutes !== undefined ? ` after ${duration(t.toTargetMinutes)}` : ""}
          </span>
        ) : (
          <span className={dark ? "text-slate-500" : "text-slate-400"}>Not reached</span>
        )}
        {t?.alertToExitMinutes !== null && t?.alertToExitMinutes !== undefined && (
          <span className={`mt-0.5 block text-[10.5px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
            closed {duration(t.alertToExitMinutes)} after the alert
          </span>
        )}
      </td>
      <td className="whitespace-nowrap px-3 py-3 tabular-nums">
        <strong className={`font-extrabold ${pnlTone(item.final.value, dark)}`}>{item.final.value === null ? "—" : signedMoney(item.final.value)}</strong>
        <span className={`mt-0.5 block text-[10.5px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
          {FINAL_KIND[item.final.kind] ?? label(item.final.kind)}
        </span>
      </td>
      <td className="px-3 py-3">
        {item.capturePercent !== null && item.capturePercent !== undefined ? (
          <div
            title={`Kept ${item.capturePercent}% of the best value (${signedMoney(item.peakPnl)})${t?.afterPeakMinutes ? `, closed ${duration(t.afterPeakMinutes)} after the peak` : ""}`}
          >
            <span className={`text-xs font-bold tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>{item.capturePercent}%</span>
            <CaptureMeter percent={item.capturePercent} dark={dark} />
          </div>
        ) : (
          <span className={dark ? "text-slate-500" : "text-slate-400"}>—</span>
        )}
      </td>
      <td className="px-3.5 py-3">
        {verdict ? (
          <span className={`inline-block whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${verdictBadgeClass(verdict.code, dark)}`}>
            {verdict.label}
          </span>
        ) : item.outcome ? (
          <span className={dark ? "text-slate-300" : "text-slate-700"}>{label(item.outcome)}</span>
        ) : (
          "—"
        )}
      </td>
    </tr>
  );
}

function Timeline({ items, dark }: { items: TradeOutcomeItemDto[]; dark: boolean }) {
  const [show, setShow] = useState<Show>("ALL");
  const [verdictFilter, setVerdictFilter] = useState<string>("ALL");
  const [finishedOnly, setFinishedOnly] = useState(false);
  const [search, setSearch] = useState("");

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (show !== "ALL" && (show === "IDEAS") !== (item.tradeState === "IDEA")) return false;
      if (finishedOnly && item.open) return false;
      if (verdictFilter !== "ALL") {
        const c = item.verdict?.code;
        if (verdictFilter === "WIN" && c !== "NEAR_PEAK" && c !== "PROFIT") return false;
        if (verdictFilter === "GAVE_BACK" && c !== "GAVE_BACK" && c !== "WAS_UP") return false;
        if (verdictFilter === "LOSS" && c !== "LOSS") return false;
      }
      if (q) {
        const text = `${item.underlyingSymbol ?? ""} ${item.strategy ?? ""} ${item.sourceStrategy ?? ""} ${item.verdict?.label ?? ""}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [items, show, verdictFilter, finishedOnly, search]);

  return (
    <section
      className={`outcomes-timeline flex min-w-0 flex-col overflow-hidden rounded-2xl border ${
        dark ? "border-[#272c38]/90 bg-[#171b24] shadow-lg shadow-black/25" : "border-slate-200/90 bg-white shadow-sm"
      }`}
      aria-label="Trade by trade"
    >
      <SectionHead
        icon={Filter}
        iconTone={dark ? "border-blue-500/30 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-600"}
        title="Trade by trade"
        hint="When each one started, when it was at its best, whether it hit its target, and how much of the best value was kept when it ended."
        dark={dark}
        rightSlot={
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
              dark ? "border-[#363d4d] bg-[#12151c] text-slate-300" : "border-slate-200 bg-white text-slate-600"
            }`}
          >
            {rows.length} of {items.length}
          </span>
        }
      />

      <div className="p-4 sm:p-5">
        <div className="outcomes-timeline-controls mb-3.5 flex flex-wrap items-center justify-between gap-2.5" role="group" aria-label="Which trades">
          <div className="outcomes-timeline-pills flex flex-wrap items-center gap-1.5">
            {SHOW.map(([value, text]) => (
              <button
                key={value}
                type="button"
                aria-pressed={show === value}
                onClick={() => setShow(value)}
                className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] font-bold transition-colors ${
                  show === value
                    ? dark
                      ? "border-blue-500/45 bg-blue-500/15 text-blue-400"
                      : "border-slate-900 bg-slate-900 text-white"
                    : dark
                      ? "border-[#272c38] bg-[#12151c] text-slate-400 hover:text-slate-200"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900"
                }`}
              >
                {text}
              </button>
            ))}

            <span className={`mx-1 h-4 w-px ${dark ? "bg-slate-800" : "bg-slate-200"}`} aria-hidden />

            {(
              [
                ["ALL", "All outcomes"],
                ["WIN", "Near best / Profit"],
                ["GAVE_BACK", "Profit → Loss"],
                ["LOSS", "Loss"],
              ] as const
            ).map(([code, lbl]) => (
              <button
                key={code}
                type="button"
                onClick={() => setVerdictFilter(code)}
                className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  verdictFilter === code
                    ? dark
                      ? "border-blue-500/45 bg-blue-500/20 text-blue-300"
                      : "border-blue-600 bg-blue-600 text-white"
                    : dark
                      ? "border-[#272c38] bg-[#12151c] text-slate-400 hover:text-slate-200"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="outcomes-timeline-tools flex flex-wrap items-center gap-3">
            <label className="relative flex items-center">
              <Search size={12} className={`pointer-events-none absolute left-2.5 ${dark ? "text-slate-500" : "text-slate-400"}`} aria-hidden />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter trade or verdict…"
                aria-label="Filter trades"
                className={`h-8 w-44 rounded-lg border pl-7 pr-2 text-xs outline-none transition-colors ${
                  dark
                    ? "border-[#272c38] bg-[#12151c] text-slate-200 placeholder:text-slate-500 focus:border-blue-500/50"
                    : "border-slate-200 bg-slate-50 text-slate-800 placeholder:text-slate-400 focus:border-blue-500"
                }`}
              />
            </label>
            <label className={`flex cursor-pointer items-center gap-1.5 text-xs font-medium ${dark ? "text-slate-300" : "text-slate-700"}`}>
              <input type="checkbox" checked={finishedOnly} onChange={(event) => setFinishedOnly(event.target.checked)} />
              Finished only
            </label>
          </div>
        </div>

        {rows.length === 0 ? (
          <div className={`rounded-xl border px-4 py-6 text-center text-xs ${dark ? "border-[#272c38] bg-[#12151c] text-slate-400" : "border-slate-200 bg-slate-50 text-slate-500"}`}>
            Nothing here yet.
          </div>
        ) : (
          <div className={`overflow-x-auto rounded-xl border ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-slate-50/50"}`}>
            <table className="outcomes-timeline-table w-full border-collapse text-left text-xs">
              <thead>
                <tr
                  className={`border-b text-[10px] font-bold uppercase tracking-wider ${
                    dark ? "border-[#272c38] bg-[#141820] text-slate-400" : "border-slate-200 bg-slate-100/80 text-slate-500"
                  }`}
                >
                  <th className="px-3.5 py-2.5">Trade</th>
                  <th className="px-3 py-2.5">Started → ended</th>
                  <th className="px-3 py-2.5">Held</th>
                  <th className="px-3 py-2.5">Best value</th>
                  <th className="px-3 py-2.5">Target</th>
                  <th className="px-3 py-2.5">Final</th>
                  <th className="px-3 py-2.5">Kept of best</th>
                  <th className="px-3.5 py-2.5">How it ended</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${dark ? "divide-slate-800/80" : "divide-slate-200/80"}`}>
                {rows.map((item) => (
                  <TimelineRow key={item.id} item={item} dark={dark} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

/** Fallback summary for servers without timing analytics. */
function LegacySummary({ data, dark }: { data: TradeOutcomesDto; dark: boolean }) {
  return (
    <div
      className={`grid divide-y overflow-hidden rounded-2xl border md:grid-cols-3 md:divide-x md:divide-y-0 ${
        dark ? "divide-slate-800 border-[#272c38]/90 bg-[#0d1320]" : "divide-slate-200 border-slate-200/90 bg-white shadow-sm"
      }`}
    >
      <div className="p-4">
        <span className={`block text-[10px] font-bold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-500"}`}>Tracked ideas</span>
        <strong className={`mt-2 block text-2xl font-extrabold tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>
          {data.trackedIdeas.count}
        </strong>
        <span className={`text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>{data.trackedIdeas.reachedTarget} reached target</span>
      </div>
      <div className="p-4">
        <span className={`block text-[10px] font-bold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-500"}`}>Closed positions</span>
        <strong className={`mt-2 block text-2xl font-extrabold tabular-nums ${pnlTone(data.actualTrades.realizedTotal, dark)}`}>
          {signedMoney(data.actualTrades.realizedTotal)}
        </strong>
        <span className={`text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
          {data.actualTrades.wins} up · {data.actualTrades.losses} down
        </span>
      </div>
      <div className="p-4">
        <span className={`block text-[10px] font-bold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-500"}`}>After profit-target alerts</span>
        <strong className={`mt-2 block text-2xl font-extrabold tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>
          {data.alertEffectiveness.targetAlerts}
        </strong>
        <span className={`text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
          avg at alert {signedMoney(data.alertEffectiveness.avgPnlAtTargetAlert)} → final {signedMoney(data.alertEffectiveness.avgFinalAfterTargetAlert)}
        </span>
      </div>
    </div>
  );
}

/** Semicircle Execution Consistency Speedometer (matching RadarPage & LockedTradesPage). */
function ExecutionConsistencyGauge({
  winRate,
  nearPeakCount,
  profitCount,
  slippedOrLossCount,
  dark,
}: {
  winRate: number | null;
  nearPeakCount: number;
  profitCount: number;
  slippedOrLossCount: number;
  dark: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const rate = winRate !== null ? Math.min(100, Math.max(0, winRate)) : 50;
  const angleDeg = Math.round(((rate - 50) / 50) * 68);
  const verdictLabel =
    winRate === null
      ? "Calibrating"
      : rate >= 60
        ? "Strong Edge"
        : rate >= 45
          ? "Balanced"
          : "Leakage";
  const verdictColor =
    winRate === null
      ? "text-slate-400"
      : rate >= 60
        ? "text-emerald-400"
        : rate >= 45
          ? "text-amber-400"
          : "text-rose-400";

  return (
    <div
      className={`overflow-hidden rounded-2xl border p-4 ${
        dark ? "border-[#272c38]/90 bg-[#171b24] shadow-lg shadow-black/25" : "border-slate-200/90 bg-white shadow-sm"
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className={`inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] ${dark ? "text-blue-400" : "text-blue-600"}`}>
          <Activity size={12} aria-hidden /> Win &amp; Follow-Through
        </span>
        <span className={`text-[10.5px] font-bold tabular-nums ${dark ? "text-slate-400" : "text-slate-500"}`}>
          {winRate !== null ? `${Math.round(winRate)}% win` : "Pending"}
        </span>
      </div>

      <div className={`rounded-xl border px-3 py-2.5 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200/80 bg-slate-50/85"}`}>
        <svg viewBox="0 0 220 112" className="mx-auto block w-full max-w-[205px] overflow-visible" aria-hidden>
          <defs>
            <linearGradient id={`${uid}-gauge`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="35%" stopColor="#f59e0b" />
              <stop offset="65%" stopColor="#22c55e" />
              <stop offset="100%" stopColor="#10b981" />
            </linearGradient>
          </defs>
          <path d="M 28 94 A 82 82 0 0 1 192 94" fill="none" stroke={dark ? "#1e293b" : "#e2e8f0"} strokeWidth="11" strokeLinecap="round" />
          <path d="M 28 94 A 82 82 0 0 1 192 94" fill="none" stroke={`url(#${uid}-gauge)`} strokeWidth="11" strokeLinecap="round" opacity="0.92" />
          <text x="24" y="108" fontSize="8.5" fontWeight="700" fill={dark ? "#fb7185" : "#e11d48"} textAnchor="middle">
            0%
          </text>
          <text x="110" y="9" fontSize="8.5" fontWeight="700" fill={dark ? "#94a3b8" : "#64748b"} textAnchor="middle">
            50%
          </text>
          <text x="196" y="108" fontSize="8.5" fontWeight="700" fill={dark ? "#34d399" : "#059669"} textAnchor="middle">
            100%
          </text>
          <g transform={`translate(110 94) rotate(${angleDeg})`}>
            <line x1="0" y1="0" x2="0" y2="-62" stroke={dark ? "#f8fafc" : "#0f172a"} strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="0" cy="-62" r="3" fill={dark ? "#3b82f6" : "#4f46e5"} />
          </g>
          <circle cx="110" cy="94" r="6" fill={dark ? "#0f172a" : "#ffffff"} stroke={dark ? "#f8fafc" : "#0f172a"} strokeWidth="2" />
        </svg>

        <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
          <strong className={`uppercase tracking-wider ${verdictColor}`}>{verdictLabel}</strong>
          <span className={`font-semibold tabular-nums ${dark ? "text-slate-300" : "text-slate-600"}`}>
            {nearPeakCount + profitCount} winning exits
          </span>
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
          <div className={`rounded-lg border px-1.5 py-1.5 ${dark ? "border-emerald-500/25 bg-emerald-500/10" : "border-emerald-200 bg-emerald-50"}`}>
            <span className="block text-[9px] font-bold uppercase tracking-wider text-emerald-400">Near Best</span>
            <strong className={`text-xs font-extrabold tabular-nums ${dark ? "text-white" : "text-slate-900"}`}>{nearPeakCount}</strong>
          </div>
          <div className={`rounded-lg border px-1.5 py-1.5 ${dark ? "border-blue-500/25 bg-blue-500/10" : "border-blue-200 bg-blue-50"}`}>
            <span className="block text-[9px] font-bold uppercase tracking-wider text-blue-400">Profit</span>
            <strong className={`text-xs font-extrabold tabular-nums ${dark ? "text-white" : "text-slate-900"}`}>{profitCount}</strong>
          </div>
          <div className={`rounded-lg border px-1.5 py-1.5 ${dark ? "border-rose-500/25 bg-rose-500/10" : "border-rose-200 bg-rose-50"}`}>
            <span className="block text-[9px] font-bold uppercase tracking-wider text-rose-400">Slipped/Loss</span>
            <strong className={`text-xs font-extrabold tabular-nums ${dark ? "text-white" : "text-slate-900"}`}>{slippedOrLossCount}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Behavioral Edge Workbench: Dashboard & Radar aligned Cockpit + EdgeStrip + Hero Spotlight + Compact 350px Intelligence Rail + Full-Width Capture Ledger.
 */
export function OutcomesTab() {
  const { dark } = useAppTheme();
  const { data, isLoading, isError } = useGetTradeOutcomesQuery(undefined, { skipPollingIfUnfocused: true, pollingInterval: 60_000 });

  if (isLoading) {
    return (
      <div className={`rounded-2xl border p-8 text-center text-sm ${dark ? "border-[#272c38]/90 bg-[#171b24] text-slate-400" : "border-slate-200 bg-white text-slate-500"}`}>
        Loading outcomes…
      </div>
    );
  }
  if (isError || !data) {
    return (
      <div
        role="alert"
        className={`rounded-2xl border p-6 text-sm font-medium ${
          dark ? "border-rose-500/30 bg-rose-500/10 text-rose-300" : "border-rose-200 bg-rose-50 text-rose-700"
        }`}
      >
        Could not load outcomes.
      </div>
    );
  }
  if (data.items.length === 0) {
    return (
      <div className={`rounded-2xl border p-10 text-center ${dark ? "border-[#272c38]/90 bg-[#171b24]" : "border-slate-200 bg-white shadow-sm"}`}>
        <Target size={24} className={`mx-auto ${dark ? "text-slate-500" : "text-slate-400"}`} aria-hidden />
        <p className={`mt-2.5 text-sm font-semibold ${dark ? "text-slate-200" : "text-slate-800"}`}>No outcomes yet.</p>
        <p className={`mt-1 text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}>
          Watch or buy a setup from the{" "}
          <Link className={`font-semibold ${dark ? "text-blue-400" : "text-blue-600"}`} to="/radar">
            Radar
          </Link>{" "}
          - its timing and result are recorded here as it plays out.
        </p>
      </div>
    );
  }

  const r = data.record;
  const ideas = data.ideaRecord;
  const fa = data.alertEffectiveness;

  const sessionRows = (data.bySession ?? [])
    .filter((row) => row.positions.count > 0 || row.ideas.count > 0)
    .map((row) => ({
      key: row.key,
      label: row.label,
      stats: row.positions,
      extra: row.ideas.count ? `${row.ideas.reachedTarget} of ${row.ideas.count} watched hit target` : undefined,
    }));

  const holdRows = (data.byHold ?? []).map((row) => ({ key: row.key, label: row.label, stats: row }));
  const stratMaxAbs = Math.max(1, ...(data.byStrategy ?? []).map((s) => Math.abs(s.positions.count ? s.positions.total : 0)));

  const closedPositions = data.items.filter((it) => it.tradeState !== "IDEA" && !it.open && it.final.value !== null);
  const realizedValues = closedPositions.slice(0, 12).reverse().map((it) => it.final.value ?? 0);
  const captureValues = closedPositions
    .filter((it) => it.capturePercent !== null && it.capturePercent !== undefined)
    .slice(0, 12)
    .reverse()
    .map((it) => it.capturePercent ?? 0);

  const buildSparkPath = (vals: number[], fallback: number[]): string => {
    const src = vals.length >= 2 ? vals : fallback;
    const min = Math.min(...src);
    const max = Math.max(...src);
    const span = max - min || 1;
    return src
      .map((v, i) => {
        const x = (i / Math.max(1, src.length - 1)) * 56;
        const y = 19 - ((v - min) / span) * 15;
        return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  };

  const realizedPath = buildSparkPath(realizedValues, [2, 4, 3, 6, 5, 8]);
  const capturePath = buildSparkPath(captureValues, [45, 58, 52, 68, 64, 74]);
  const winRatioPct = r && r.count > 0 ? Math.min(100, Math.max(0, (r.wins / r.count) * 100)) : 0;
  const capturePctRounded = r?.avgCapturePercent !== null && r?.avgCapturePercent !== undefined ? Math.round(r.avgCapturePercent) : null;

  const bestSession = (data.bySession ?? [])
    .filter((s) => s.positions.count > 0 && s.positions.avg !== null)
    .sort((a, b) => (b.positions.avg ?? -Infinity) - (a.positions.avg ?? -Infinity))[0];
  const bestHold = (data.byHold ?? [])
    .filter((h) => h.count > 0 && h.avg !== null)
    .sort((a, b) => (b.avg ?? -Infinity) - (a.avg ?? -Infinity))[0];
  const topStrategy = (data.byStrategy ?? [])
    .filter((s) => s.positions.count > 0)
    .sort((a, b) => b.positions.total - a.positions.total)[0];

  const verdictMap = new Map((data.verdicts ?? []).map((v) => [v.code, v.count]));
  const nearPeakCount = verdictMap.get("NEAR_PEAK") ?? 0;
  const profitCount = verdictMap.get("PROFIT") ?? 0;
  const slippedOrLossCount = (verdictMap.get("GAVE_BACK") ?? 0) + (verdictMap.get("WAS_UP") ?? 0) + (verdictMap.get("LOSS") ?? 0);

  return (
    <div className="flex flex-col gap-5">
      {data.sampleNote && (
        <div
          role="note"
          className={`flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-xs ${
            dark ? "border-blue-500/25 bg-[#141820] text-slate-300" : "border-blue-200 bg-blue-50/70 text-slate-700"
          }`}
        >
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" aria-hidden />
          <span>{data.sampleNote}</span>
        </div>
      )}

      {/* Zone 1B: 4-Card KPI Telemetry Strip (DashboardPage KpiTelemetryCard styling) */}
      {r ? (
        <section aria-label="Your record" className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          {/* KPI 1: Realized */}
          <div
            className={`group relative flex flex-col justify-between overflow-hidden rounded-[16px] border p-4 transition-colors ${
              dark
                ? "border-[#272c38]/90 bg-[#171b24] bg-transparent hover:border-[#363d4d]"
                : "border-slate-300/80 bg-white shadow-sm hover:border-slate-400"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${dark ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30" : "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200"}`}>
                  <TrendingUp size={13} aria-hidden />
                </span>
                <span className={`text-[10px] font-bold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-500"}`}>
                  Realized
                </span>
              </div>
              {r.winRate !== null && (
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider tabular-nums ${
                    r.winRate >= 50
                      ? dark
                        ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                        : "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : dark
                        ? "border-rose-500/35 bg-rose-500/10 text-rose-300"
                        : "border-rose-200 bg-rose-50 text-rose-700"
                  }`}
                >
                  {r.winRate}% win
                </span>
              )}
            </div>
            <div className="mt-3 flex items-end justify-between gap-3">
              <strong className={`text-2xl font-extrabold tracking-tight tabular-nums ${pnlTone(r.total, dark)}`}>
                {signedMoney(r.total)}
              </strong>
              <svg viewBox="0 0 56 22" className="h-5 w-14 shrink-0 overflow-visible" aria-hidden>
                <path
                  d={realizedPath}
                  fill="none"
                  stroke={r.total >= 0 ? "#10b981" : "#f43f5e"}
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div className="mt-2.5 flex flex-col gap-1.5">
              <span className={`block text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                {r.count} closed · {r.wins} won{r.winRate !== null ? ` (${r.winRate}%)` : ""}
              </span>
              <div className={`h-1 w-full overflow-hidden rounded-full ${dark ? "bg-slate-800" : "bg-slate-200"}`}>
                <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${winRatioPct}%` }} />
              </div>
            </div>
          </div>

          {/* KPI 2: Avg win / avg loss */}
          <div
            className={`group relative flex flex-col justify-between overflow-hidden rounded-[16px] border p-4 transition-colors ${
              dark
                ? "border-[#272c38]/90 bg-[#171b24] bg-transparent hover:border-[#363d4d]"
                : "border-slate-300/80 bg-white shadow-sm hover:border-slate-400"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${dark ? "bg-blue-500/15 text-blue-300 ring-1 ring-blue-500/30" : "bg-blue-50 text-blue-600 ring-1 ring-blue-200"}`}>
                  <Award size={13} aria-hidden />
                </span>
                <span className={`text-[10px] font-bold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-500"}`}>
                  Avg win / avg loss
                </span>
              </div>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider tabular-nums ${
                  dark ? "border-blue-500/35 bg-blue-500/10 text-blue-300" : "border-blue-200 bg-blue-50 text-blue-700"
                }`}
              >
                {r.profitFactor !== null ? `PF ${r.profitFactor}x` : "Payoff"}
              </span>
            </div>
            <div className="mt-3 flex items-end justify-between gap-3">
              <strong className={`text-xl font-extrabold tracking-tight tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>
                {r.avgWin === null ? "—" : signedMoney(r.avgWin)} / {r.avgLoss === null ? "—" : signedMoney(r.avgLoss)}
              </strong>
              <svg viewBox="0 0 56 22" className="h-5 w-14 shrink-0 overflow-visible" aria-hidden>
                <path d="M0,16 L14,13 L28,15 L42,8 L56,5" fill="none" stroke="#818cf8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="mt-2.5 flex flex-col gap-1.5">
              <span className={`block text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                {r.profitFactor !== null ? `profit factor ${r.profitFactor} (won ÷ lost)` : r.count ? "no losing trade yet" : "no closed trades yet"}
              </span>
              <div className={`h-1 w-full overflow-hidden rounded-full ${dark ? "bg-slate-800" : "bg-slate-200"}`}>
                <div
                  className="h-full rounded-full bg-blue-500"
                  style={{ width: r.profitFactor !== null ? `${Math.min(100, r.profitFactor * 35)}%` : "40%" }}
                />
              </div>
            </div>
          </div>

          {/* KPI 3: Average hold */}
          <div
            className={`group relative flex flex-col justify-between overflow-hidden rounded-[16px] border p-4 transition-colors ${
              dark
                ? "border-[#272c38]/90 bg-[#171b24] bg-transparent hover:border-[#363d4d]"
                : "border-slate-300/80 bg-white shadow-sm hover:border-slate-400"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${dark ? "bg-blue-500/15 text-blue-400 ring-1 ring-blue-500/30" : "bg-sky-50 text-sky-600 ring-1 ring-sky-200"}`}>
                  <Clock size={13} aria-hidden />
                </span>
                <span className={`text-[10px] font-bold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-500"}`}>
                  Average hold
                </span>
              </div>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                  dark ? "border-blue-500/35 bg-blue-500/10 text-blue-400" : "border-sky-200 bg-sky-50 text-sky-700"
                }`}
              >
                Duration
              </span>
            </div>
            <div className="mt-3 flex items-end justify-between gap-3">
              <strong className={`text-2xl font-extrabold tracking-tight tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>
                {duration(r.avgHeldMinutes)}
              </strong>
              <svg viewBox="0 0 56 22" className="h-5 w-14 shrink-0 overflow-visible" aria-hidden>
                <path d="M0,15 L14,10 L28,12 L42,7 L56,11" fill="none" stroke="#3b82f6" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="mt-2.5 flex flex-col gap-1.5">
              <span className={`block text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                {r.avgToPeakMinutes !== null ? `best value came after ${duration(r.avgToPeakMinutes)} on average` : "entry to close"}
              </span>
              <div className={`h-1 w-full overflow-hidden rounded-full ${dark ? "bg-slate-800" : "bg-slate-200"}`}>
                <div className="h-full w-3/5 rounded-full bg-blue-500" />
              </div>
            </div>
          </div>

          {/* KPI 4: Kept of the best value */}
          <div
            className={`group relative flex flex-col justify-between overflow-hidden rounded-[16px] border p-4 transition-colors ${
              dark
                ? "border-[#272c38]/90 bg-[#171b24] bg-transparent hover:border-[#363d4d]"
                : "border-slate-300/80 bg-white shadow-sm hover:border-slate-400"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${dark ? "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30" : "bg-amber-50 text-amber-600 ring-1 ring-amber-200"}`}>
                  <Timer size={13} aria-hidden />
                </span>
                <span className={`text-[10px] font-bold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-500"}`}>
                  Kept of the best value
                </span>
              </div>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                  dark ? "border-amber-500/35 bg-amber-500/10 text-amber-300" : "border-amber-200 bg-amber-50 text-amber-700"
                }`}
              >
                Capture
              </span>
            </div>
            <div className="mt-3 flex items-end justify-between gap-3">
              <strong
                className={`text-2xl font-extrabold tracking-tight tabular-nums ${
                  capturePctRounded === null
                    ? dark
                      ? "text-slate-400"
                      : "text-slate-500"
                    : capturePctRounded >= 70
                      ? dark
                        ? "text-emerald-400"
                        : "text-emerald-600"
                      : capturePctRounded >= 40
                        ? dark
                          ? "text-amber-400"
                          : "text-amber-600"
                        : dark
                          ? "text-rose-400"
                          : "text-rose-600"
                }`}
              >
                {capturePctRounded === null ? "—" : `${capturePctRounded}%`}
              </strong>
              <svg viewBox="0 0 56 22" className="h-5 w-14 shrink-0 overflow-visible" aria-hidden>
                <path d={capturePath} fill="none" stroke="#f59e0b" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="mt-2.5 flex flex-col gap-1.5">
              <span className={`block text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                {r.avgAlertToExitMinutes !== null
                  ? `closed ${duration(r.avgAlertToExitMinutes)} after a target alert, on average`
                  : r.avgAfterPeakMinutes !== null
                    ? `closed ${duration(r.avgAfterPeakMinutes)} after the peak, on average`
                    : "on winning trades"}
              </span>
              <div className={`h-1 w-full overflow-hidden rounded-full ${dark ? "bg-slate-800" : "bg-slate-200"}`}>
                <div
                  className={`h-full rounded-full ${
                    capturePctRounded !== null && capturePctRounded >= 70
                      ? "bg-emerald-500"
                      : capturePctRounded !== null && capturePctRounded >= 40
                        ? "bg-amber-500"
                        : "bg-rose-500"
                  }`}
                  style={{ width: `${Math.min(100, Math.max(4, capturePctRounded ?? 0))}%` }}
                />
              </div>
            </div>
          </div>
        </section>
      ) : (
        <LegacySummary data={data} dark={dark} />
      )}

      {/* Zone 2: Behavioral Edge Strip (matches RadarPage MarketStrip horizontal telemetry bar) */}
      <div
        className={`grid grid-cols-2 divide-y overflow-hidden rounded-[18px] border sm:grid-cols-3 lg:grid-cols-5 lg:divide-x lg:divide-y-0 ${
          dark ? "divide-slate-800/80 border-[#272c38]/90 bg-[#171b24]" : "divide-slate-200 border-slate-300/80 bg-white shadow-sm"
        }`}
      >
        <div className="px-4 py-3">
          <span className={`block text-[9.5px] font-extrabold uppercase tracking-[0.14em] ${dark ? "text-slate-500" : "text-slate-400"}`}>
            Best Entry Window
          </span>
          <strong className={`mt-1 block truncate text-xs font-extrabold ${dark ? "text-slate-100" : "text-slate-900"}`}>
            {bestSession ? bestSession.label : "Pending sample"}
          </strong>
          <span className={`text-[11px] font-semibold tabular-nums ${bestSession ? pnlTone(bestSession.positions.avg, dark) : dark ? "text-slate-400" : "text-slate-500"}`}>
            {bestSession ? `${signedMoney(bestSession.positions.avg)} avg · ${bestSession.positions.winRate ?? 0}% win` : "Needs closed trades"}
          </span>
        </div>

        <div className="px-4 py-3">
          <span className={`block text-[9.5px] font-extrabold uppercase tracking-[0.14em] ${dark ? "text-slate-500" : "text-slate-400"}`}>
            Optimal Hold
          </span>
          <strong className={`mt-1 block truncate text-xs font-extrabold ${dark ? "text-slate-100" : "text-slate-900"}`}>
            {bestHold ? bestHold.label : "Pending sample"}
          </strong>
          <span className={`text-[11px] font-semibold tabular-nums ${bestHold ? pnlTone(bestHold.avg, dark) : dark ? "text-slate-400" : "text-slate-500"}`}>
            {bestHold ? `${signedMoney(bestHold.avg)} avg · ${bestHold.winRate ?? 0}% win` : "Needs closed trades"}
          </span>
        </div>

        <div className="px-4 py-3">
          <span className={`block text-[9.5px] font-extrabold uppercase tracking-[0.14em] ${dark ? "text-slate-500" : "text-slate-400"}`}>
            Top Strategy
          </span>
          <strong className={`mt-1 block truncate text-xs font-extrabold ${dark ? "text-slate-100" : "text-slate-900"}`}>
            {topStrategy ? label(topStrategy.strategy) : "—"}
          </strong>
          <span className={`text-[11px] font-semibold tabular-nums ${topStrategy ? pnlTone(topStrategy.positions.total, dark) : dark ? "text-slate-400" : "text-slate-500"}`}>
            {topStrategy ? `${signedMoney(topStrategy.positions.total)} · ${topStrategy.positions.count} closed` : "No closed strategy"}
          </span>
        </div>

        <div className="px-4 py-3">
          <span className={`block text-[9.5px] font-extrabold uppercase tracking-[0.14em] ${dark ? "text-slate-500" : "text-slate-400"}`}>
            Target Alerts
          </span>
          <strong className={`mt-1 block truncate text-xs font-extrabold tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>
            {fa.targetAlerts} triggered
          </strong>
          <span className={`text-[11px] tabular-nums ${dark ? "text-amber-300" : "text-amber-700"}`}>
            {fa.avgPnlAtTargetAlert !== null && fa.avgFinalAfterTargetAlert !== null
              ? `${signedMoney(fa.avgPnlAtTargetAlert)} → ${signedMoney(fa.avgFinalAfterTargetAlert)}`
              : "No post-alert exits"}
          </span>
        </div>

        <div className="col-span-2 px-4 py-3 sm:col-span-1">
          <span className={`block text-[9.5px] font-extrabold uppercase tracking-[0.14em] ${dark ? "text-slate-500" : "text-slate-400"}`}>
            Watched Setups
          </span>
          <strong className={`mt-1 block truncate text-xs font-extrabold tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>
            {ideas ? `${ideas.count} simulated` : "0 tracked"}
          </strong>
          <span className={`text-[11px] tabular-nums ${dark ? "text-blue-300" : "text-blue-600"}`}>
            {ideas && ideas.count > 0 ? `${ideas.reachedTarget} hit target${ideas.targetRate !== null ? ` (${ideas.targetRate}%)` : ""}` : "All positions live"}
          </span>
        </div>
      </div>

      {/* Zone 3: 2-Column Cockpit + Compact 350px Sticky Behavioral Intelligence Rail (matching RadarPage layout rhythm) */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_350px]">
        {/* Left Primary Workbench */}
        <div className="flex min-w-0 flex-col gap-5">
          {/* Panel A: Hero Behavioral Spotlight Cockpit (Matches DashboardPage Zone 3 Today's Best Setup) */}
          <section
            className={`flex min-w-0 flex-col overflow-hidden rounded-[20px] border ${
              dark ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_20px_48px_-20px_rgba(0,0,0,0.85)]" : "border-slate-300/80 bg-white shadow-sm"
            }`}
            aria-label="Outcome verdicts and target follow-through"
          >
            <div className="h-[3px] w-full bg-gradient-to-r from-emerald-500 via-blue-500 to-blue-500" aria-hidden />

            {/* Dark Command Top Bar */}
            <div
              className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 ${
                dark ? "border-b border-[#272c38] bg-[#141820] text-slate-50" : "border-b border-slate-200 bg-slate-900 text-slate-50"
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/35">
                  <Sparkles size={15} aria-hidden />
                </span>
                <div>
                  <span className="block text-[0.7rem] font-extrabold uppercase tracking-[0.14em] text-blue-400">
                    Behavioral Edge Spotlight
                  </span>
                  <span className="block text-[11px] text-slate-300/80">
                    Peak unrealized value seen while open vs final realized result &amp; verdict distribution
                  </span>
                </div>
              </div>
              <span className="rounded-full border border-[#363d4d] bg-[#171b24] px-3 py-1 text-[11px] font-bold tabular-nums text-slate-200">
                {closedPositions.length} closed exits
              </span>
            </div>

            {/* Inner 7 / 5 Hero Split */}
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Left 7/12: Peak vs Final Capture Chart */}
              <div className="flex min-w-0 flex-col justify-between gap-3 p-4 lg:col-span-7">
                {closedPositions.length > 0 ? (
                  <PeakVsFinalChart items={data.items} dark={dark} />
                ) : (
                  <div
                    className={`flex min-h-[190px] items-center justify-center rounded-xl border p-6 text-center text-xs ${
                      dark ? "border-[#272c38] bg-[#12151c] text-slate-400" : "border-slate-200 bg-slate-50 text-slate-500"
                    }`}
                  >
                    Peak vs Final comparison bars populate once your first bought position closes.
                  </div>
                )}

                {r && (
                  <div className="grid grid-cols-3 gap-2">
                    <div className={`rounded-xl border px-3 py-2 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200 bg-slate-50"}`}>
                      <span className={`block text-[9.5px] font-bold uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>
                        Avg Peak In
                      </span>
                      <strong className={`text-xs font-extrabold tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>
                        {duration(r.avgToPeakMinutes)}
                      </strong>
                    </div>
                    <div className={`rounded-xl border px-3 py-2 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200 bg-slate-50"}`}>
                      <span className={`block text-[9.5px] font-bold uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>
                        Post-Peak Exit
                      </span>
                      <strong className={`text-xs font-extrabold tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>
                        {duration(r.avgAfterPeakMinutes)}
                      </strong>
                    </div>
                    <div className={`rounded-xl border px-3 py-2 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200 bg-slate-50"}`}>
                      <span className={`block text-[9.5px] font-bold uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>
                        Alert Exit Delay
                      </span>
                      <strong className={`text-xs font-extrabold tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>
                        {duration(r.avgAlertToExitMinutes)}
                      </strong>
                    </div>
                  </div>
                )}
              </div>

              {/* Right 5/12: How They Ended Donut + Profit-Target Alert Slippage */}
              <div
                className={`flex min-w-0 flex-col justify-between gap-3.5 border-t p-4 lg:col-span-5 lg:border-l lg:border-t-0 ${
                  dark ? "border-[#272c38]/90 bg-[#141820]/50" : "border-slate-200 bg-slate-50/40"
                }`}
              >
                <div>
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <span className={`inline-flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-[0.12em] ${dark ? "text-amber-400" : "text-amber-600"}`}>
                      <PieChart size={12} aria-hidden /> How they ended
                    </span>
                    <span className={`text-[10.5px] font-medium ${dark ? "text-slate-400" : "text-slate-500"}`}>
                      Verdict mix
                    </span>
                  </div>

                  {data.verdicts && data.verdicts.length > 0 && (
                    <div className="flex flex-col gap-3">
                      <div
                        className={`flex items-center justify-center rounded-xl border p-2.5 ${
                          dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200 bg-white"
                        }`}
                      >
                        <OutcomeDonut verdicts={data.verdicts} dark={dark} />
                      </div>
                      <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-xs">
                        {data.verdicts.map((row) => (
                          <li key={row.code} className="flex items-center justify-between gap-2">
                            <span className={`inline-block truncate rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${verdictBadgeClass(row.code, dark)}`}>
                              {row.label}
                            </span>
                            <strong className={`shrink-0 text-xs font-extrabold tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>
                              {row.count}
                            </strong>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Profit-Target Alert Telemetry Pod */}
                <div
                  className={`rounded-xl border p-3.5 ${
                    dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-500">
                      <BellRing size={11} aria-hidden /> After a profit-target alert
                    </span>
                    <span className={`text-[10.5px] font-semibold tabular-nums ${dark ? "text-slate-400" : "text-slate-500"}`}>
                      {fa.targetAlerts} trade{fa.targetAlerts === 1 ? "" : "s"} got one.
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
                    <span className={dark ? "text-slate-400" : "text-slate-500"}>
                      at alert <strong className={pnlTone(fa.avgPnlAtTargetAlert, dark)}>{signedMoney(fa.avgPnlAtTargetAlert)}</strong>
                    </span>
                    <ArrowRight size={12} className={dark ? "text-slate-500" : "text-slate-400"} aria-hidden />
                    <span className={dark ? "text-slate-400" : "text-slate-500"}>
                      final <strong className={pnlTone(fa.avgFinalAfterTargetAlert, dark)}>{signedMoney(fa.avgFinalAfterTargetAlert)}</strong>
                    </span>
                  </div>
                  {fa.avgPnlAtTargetAlert !== null && fa.avgFinalAfterTargetAlert !== null && fa.avgFinalAfterTargetAlert < fa.avgPnlAtTargetAlert && (
                    <p className={`m-0 mt-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${dark ? "border-amber-500/25 bg-amber-500/10 text-amber-300" : "border-amber-200 bg-amber-50 text-amber-700"}`}>
                      On average {money(fa.avgPnlAtTargetAlert - fa.avgFinalAfterTargetAlert)} slipped away after the alert.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Panel B: Entry Window (IST) & Holding Duration Split */}
          {(data.bySession || data.byHold) && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {data.bySession && (
                <section
                  className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border ${
                    dark ? "border-[#272c38]/90 bg-[#171b24] shadow-lg shadow-black/25" : "border-slate-300/80 bg-white shadow-sm"
                  }`}
                  aria-label="By entry time (IST)"
                >
                  <SectionHead
                    icon={Clock}
                    iconTone={dark ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-400" : "border-emerald-200 bg-emerald-50 text-emerald-600"}
                    title="By entry time (IST)"
                    hint="Closed positions grouped by when you bought them."
                    dark={dark}
                  />
                  <div className="p-4">
                    <GroupVisualList rows={sessionRows} dark={dark} />
                  </div>
                </section>
              )}

              {data.byHold && (
                <section
                  className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border ${
                    dark ? "border-[#272c38]/90 bg-[#171b24] shadow-lg shadow-black/25" : "border-slate-300/80 bg-white shadow-sm"
                  }`}
                  aria-label="By holding time"
                >
                  <SectionHead
                    icon={Hourglass}
                    iconTone={dark ? "border-sky-500/30 bg-sky-500/15 text-sky-400" : "border-sky-200 bg-sky-50 text-sky-600"}
                    title="By holding time"
                    hint="Closed positions grouped by how long they were held."
                    dark={dark}
                  />
                  <div className="p-4">
                    <GroupVisualList rows={holdRows} dark={dark} />
                  </div>
                </section>
              )}
            </div>
          )}

          {/* Panel C: By Strategy 3-Column Bento Row */}
          {data.byStrategy && data.byStrategy.length > 0 && (
            <section
              className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border ${
                dark ? "border-[#272c38]/90 bg-[#171b24] shadow-lg shadow-black/25" : "border-slate-300/80 bg-white shadow-sm"
              }`}
              aria-label="By strategy"
            >
              <SectionHead
                icon={Layers}
                iconTone={dark ? "border-blue-500/30 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-600"}
                title="By strategy"
                hint="Realized results of bought positions, and how often watched setups hit their target."
                dark={dark}
                rightSlot={
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                      dark ? "border-[#363d4d] bg-[#12151c] text-slate-300" : "border-slate-200 bg-white text-slate-600"
                    }`}
                  >
                    {data.byStrategy.length} strategies
                  </span>
                }
              />
              <div className="grid grid-cols-1 gap-3.5 p-4 md:grid-cols-2 xl:grid-cols-3">
                {data.byStrategy.map((row) => {
                  const val = row.positions.count ? row.positions.total : 0;
                  const barPct = Math.max(5, Math.min(100, (Math.abs(val) / stratMaxAbs) * 100));
                  return (
                    <div
                      key={row.strategy}
                      className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3.5 transition-colors ${
                        dark ? "border-[#272c38]/85 bg-[#12151c] hover:border-[#363d4d]" : "border-slate-200/85 bg-slate-50/75"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <StrategyWinRing rate={row.positions.winRate} dark={dark} />
                          <div className="min-w-0">
                            <strong className={`block truncate text-sm font-bold ${dark ? "text-slate-100" : "text-slate-900"}`}>
                              {label(row.strategy)}
                            </strong>
                            <span className={`block text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                              {row.positions.count} closed · Watched → {row.ideas.count ? `${row.ideas.reachedTarget} of ${row.ideas.count}` : "—"}
                            </span>
                          </div>
                        </div>
                        <strong className={`shrink-0 text-base font-extrabold tabular-nums ${pnlTone(row.positions.count ? row.positions.total : null, dark)}`}>
                          {row.positions.count ? signedMoney(row.positions.total) : "—"}
                        </strong>
                      </div>

                      <svg viewBox="0 0 100 4" preserveAspectRatio="none" className="block h-1 w-full overflow-hidden rounded-full" aria-hidden>
                        <rect x="0" y="0" width="100" height="4" rx="2" fill={dark ? "#1e293b" : "#e2e8f0"} />
                        <rect
                          x="0"
                          y="0"
                          width={barPct}
                          height="4"
                          rx="2"
                          fill={val >= 0 ? (dark ? "#10b981" : "#059669") : dark ? "#ef4444" : "#e11d48"}
                        />
                      </svg>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Right Sticky Behavioral Intelligence Rail (Compact 350px, clears fixed top alert bar cleanly) */}
        <aside className="flex min-w-0 flex-col gap-3.5 xl:sticky xl:top-12 xl:max-h-[calc(100vh-3.75rem)] xl:overflow-y-auto xl:pr-0.5 [scrollbar-width:thin]">
          <div className="flex items-center justify-between gap-2 px-1">
            <span className={`text-[11px] font-bold uppercase tracking-[0.16em] ${dark ? "text-blue-400" : "text-blue-600"}`}>
              Behavioral Intelligence
            </span>
            <span className={`text-[11px] font-semibold tabular-nums ${dark ? "text-slate-400" : "text-slate-500"}`}>
              {data.items.length} tracked
            </span>
          </div>

          {/* Rail Card 1: Semicircle Execution Consistency Gauge (matches Radar & Watchlist) */}
          <ExecutionConsistencyGauge
            winRate={r?.winRate ?? null}
            nearPeakCount={nearPeakCount}
            profitCount={profitCount}
            slippedOrLossCount={slippedOrLossCount}
            dark={dark}
          />

          {/* Rail Card 2: What the timing says */}
          <section
            className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border ${
              dark ? "border-[#272c38]/90 bg-[#171b24] shadow-lg shadow-black/25" : "border-slate-300/80 bg-white shadow-sm"
            }`}
            aria-label="What the timing says"
          >
            <SectionHead
              icon={Lightbulb}
              iconTone={dark ? "border-blue-500/30 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-600"}
              title="What the timing says"
              hint="Read from your recorded trades."
              dark={dark}
            />
            <div className="p-3.5">
              {data.insights && data.insights.length > 0 ? (
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {data.insights.map((line, i) => (
                    <li
                      key={line}
                      className={`flex items-start gap-2.5 rounded-xl border px-3 py-2 text-[11.5px] leading-relaxed ${
                        dark ? "border-[#272c38]/90 bg-[#12151c] text-slate-200" : "border-slate-200/90 bg-slate-50/75 text-slate-800"
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded text-[9.5px] font-extrabold tabular-nums ${
                          dark ? "bg-blue-500/15 text-blue-400" : "bg-blue-100 text-blue-700"
                        }`}
                        aria-hidden
                      >
                        0{i + 1}
                      </span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={`m-0 text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}>
                  Timing insights appear automatically once enough closed trades accumulate.
                </p>
              )}
            </div>
          </section>

          {/* Rail Card 3: Watched Setups (Simulated) Compact Scorecard */}
          {ideas && (
            <div
              className={`rounded-2xl border p-3.5 ${
                dark ? "border-[#272c38]/90 bg-[#171b24] shadow-lg shadow-black/25" : "border-slate-300/80 bg-white shadow-sm"
              }`}
            >
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <span className={`inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider ${dark ? "text-blue-400" : "text-blue-600"}`}>
                  <Eye size={11} aria-hidden /> Watched setups (simulated)
                </span>
                <span className={`text-[10.5px] font-semibold tabular-nums ${dark ? "text-slate-400" : "text-slate-500"}`}>
                  {ideas.targetRate !== null ? `${ideas.targetRate}% hit` : `${ideas.count} tracked`}
                </span>
              </div>
              <dl className="m-0 grid grid-cols-2 gap-2 text-[11px]">
                <div className={`rounded-lg border px-2.5 py-1.5 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-slate-50"}`}>
                  <dt className={dark ? "text-slate-500" : "text-slate-400"}>Watched</dt>
                  <dd className={`m-0 font-bold tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>{ideas.count}</dd>
                </div>
                <div className={`rounded-lg border px-2.5 py-1.5 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-slate-50"}`}>
                  <dt className={dark ? "text-slate-500" : "text-slate-400"}>Hit target</dt>
                  <dd className={`m-0 font-bold tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>
                    {ideas.reachedTarget}
                    {ideas.targetRate !== null ? ` (${ideas.targetRate}%)` : ""}
                  </dd>
                </div>
                <div className={`rounded-lg border px-2.5 py-1.5 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-slate-50"}`}>
                  <dt className={dark ? "text-slate-500" : "text-slate-400"}>To target</dt>
                  <dd className={`m-0 font-bold tabular-nums ${dark ? "text-slate-200" : "text-slate-800"}`}>{duration(ideas.avgToTargetMinutes)}</dd>
                </div>
                <div className={`rounded-lg border px-2.5 py-1.5 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-slate-50"}`}>
                  <dt className={dark ? "text-slate-500" : "text-slate-400"}>To best</dt>
                  <dd className={`m-0 font-bold tabular-nums ${dark ? "text-slate-200" : "text-slate-800"}`}>{duration(ideas.avgToPeakMinutes)}</dd>
                </div>
              </dl>
            </div>
          )}
        </aside>
      </div>

      {/* Zone 4: Full-Width Trade-by-Trade Capture Ledger (Zero cramped horizontal squeeze!) */}
      <Timeline items={data.items} dark={dark} />

      <p className={`m-0 text-xs leading-relaxed ${dark ? "text-slate-400" : "text-slate-500"}`}>
        Realized = closed positions you recorded, after estimated charges. Watched setups are simulated - never part of your P&amp;L. &quot;Kept of best&quot; = the final result as a share of the best value seen while it was open. Times are from the monitor&apos;s records (checked every few seconds).
      </p>
    </div>
  );
}
