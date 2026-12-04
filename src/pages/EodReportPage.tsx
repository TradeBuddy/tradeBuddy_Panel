import { useId, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  CalendarRange,
  CircleCheck,
  Clock,
  Download,
  FileDown,
  FileText,
  Gauge,
  Hourglass,
  Layers,
  Lightbulb,
  Radio,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useGetEodReportQuery } from "../api/tradesApi";
import type { EndOfDayReportDto, EodBreakdownDto, EodDayDto, EodReportQuery, EodTradeRowDto } from "../api/types";
import {
  PERIOD_PRESETS,
  holdText,
  istDateTime,
  istTime,
  istToday,
  legText,
  percent,
  periodLabel,
  presetRange,
  reportDate,
  type PeriodPreset,
} from "../features/eodReport/format";
import { ReportCalendar } from "../features/eodReport/ReportCalendar";
import { label, money, signedMoney } from "../features/lockedTrades/format";
import { useAppTheme } from "../features/theme/ThemeProvider";
import { traderProfileFor } from "../utils/traderProfiles";

type View =
  | { kind: "DAY"; date: string }
  | { kind: "PERIOD"; from: string; to: string; preset: PeriodPreset | "CUSTOM" | "MONTH" }
  | { kind: "ALL" };

const tone = (value: number | null | undefined, dark: boolean) => {
  if (value === null || value === undefined || value === 0) return dark ? "text-slate-400" : "text-slate-500";
  return value > 0 ? (dark ? "text-emerald-400" : "text-emerald-600") : dark ? "text-rose-400" : "text-rose-600";
};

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
      className={`eod-panel-card relative flex min-w-0 flex-col overflow-hidden rounded-[20px] border transition-colors ${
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

function PanelHeader({
  icon: Icon,
  iconTone,
  title,
  sub,
  rightSlot,
  dark,
}: {
  icon: LucideIcon;
  iconTone: string;
  title: string;
  sub: string;
  rightSlot?: ReactNode;
  dark: boolean;
}) {
  return (
    <div
      className={`eod-panel-header flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 ${
        dark ? "border-[#272c38] bg-[#141820]" : "border-slate-200/85 bg-slate-50/75"
      }`}
    >
      <div className="eod-panel-header-copy flex min-w-0 flex-1 items-center gap-2.5">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${iconTone}`} aria-hidden>
          <Icon size={15} />
        </span>
        <div className="min-w-0">
          <h2 className={`eod-panel-title m-0 text-sm font-extrabold leading-tight tracking-tight ${dark ? "text-slate-100" : "text-slate-900"}`}>{title}</h2>
          <p className={`m-0 mt-0.5 text-[11px] leading-snug ${dark ? "text-slate-400" : "text-slate-500"}`}>{sub}</p>
        </div>
      </div>
      {rightSlot && <div className="eod-panel-header-right shrink-0">{rightSlot}</div>}
    </div>
  );
}

function WinRateRing({ rate, dark }: { rate: number | null; dark: boolean }) {
  const safeRate = rate !== null ? Math.min(100, Math.max(0, Math.round(rate))) : 0;
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = rate !== null ? circumference * (1 - safeRate / 100) : circumference;

  return (
    <div className="relative flex h-[74px] w-[74px] shrink-0 items-center justify-center">
      <svg viewBox="0 0 80 80" className="h-[74px] w-[74px] -rotate-90" aria-hidden>
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          strokeWidth="6.5"
          stroke={rate !== null ? (dark ? "rgba(244, 63, 94, 0.32)" : "rgba(225, 29, 72, 0.2)") : dark ? "#1e293b" : "#e2e8f0"}
        />
        {rate !== null && (
          <circle
            cx="40"
            cy="40"
            r={radius}
            fill="none"
            strokeWidth="6.5"
            strokeLinecap="round"
            stroke={dark ? "#10b981" : "#059669"}
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className={`text-[0.95rem] font-extrabold leading-none tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>
          {rate === null ? "—" : `${safeRate}%`}
        </span>
        <span className={`mt-0.5 text-[8px] font-bold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-500"}`}>
          Win rate
        </span>
      </div>
    </div>
  );
}

const Th = ({ children, right = false }: { children: ReactNode; right?: boolean }) => (
  <th className={`whitespace-nowrap px-3.5 py-2.5 text-[0.6rem] font-extrabold uppercase tracking-wider ${right ? "text-right" : "text-left"}`}>
    {children}
  </th>
);

const Td = ({ children, right = false, className = "" }: { children: ReactNode; right?: boolean; className?: string }) => (
  <td className={`px-3.5 py-2.5 align-top text-xs ${right ? "text-right tabular-nums" : ""} ${className}`}>{children}</td>
);

/** Symbol + strategy (linking to the trade), its source and contracts with entry -> exit prices. */
function TradeCell({ row, dark }: { row: EodTradeRowDto; dark: boolean }) {
  return (
    <div className="min-w-[11rem]">
      <Link
        className={`group/link inline-flex items-center gap-1 font-bold no-underline transition-colors ${
          dark ? "text-slate-100 hover:text-blue-400" : "text-slate-900 hover:text-blue-700"
        }`}
        to={`/trades/${row.tradeId}`}
      >
        <span>
          {row.underlyingSymbol}{" "}
          <span className={`font-semibold ${dark ? "text-slate-400 group-hover/link:text-slate-300" : "text-slate-500 group-hover/link:text-slate-700"}`}>
            · {label(row.strategy)}
          </span>
        </span>
        <ArrowUpRight size={12} className="shrink-0 opacity-40 transition-opacity group-hover/link:opacity-100" aria-hidden />
      </Link>
      {row.source && row.lockKind === "LEG" && (
        <span
          className={`ml-1.5 inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
            dark ? "border-[#363d4d] bg-[#12151c] text-blue-400" : "border-blue-200 bg-blue-50 text-blue-700"
          }`}
        >
          {label(row.source)}
        </span>
      )}
      {row.legs && row.legs.length > 0 && (
        <span className={`mt-0.5 block font-mono text-[10.5px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
          {row.legs.map((leg) => legText(leg)).join(" · ")}
        </span>
      )}
      {row.entryReason && (
        <span className={`mt-0.5 block max-w-xs truncate text-[10px] ${dark ? "text-slate-500" : "text-slate-400"}`} title={row.entryReason}>
          Why: {row.entryReason}
        </span>
      )}
    </div>
  );
}

function ClosedTable({ rows, multiDay, dark }: { rows: EodTradeRowDto[]; multiDay: boolean; dark: boolean }) {
  return (
    <div className={`overflow-x-auto rounded-xl border ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200 bg-slate-50/50"}`}>
      <table className="w-full border-collapse text-left">
        <thead>
          <tr
            className={`border-b ${
              dark ? "border-[#272c38] bg-[#141820] text-slate-400" : "border-slate-200 bg-slate-100/80 text-slate-500"
            }`}
          >
            <Th>Trade</Th>
            <Th>In → out</Th>
            <Th right>Qty</Th>
            <Th right>Invested</Th>
            <Th right>Gross</Th>
            <Th right>Charges</Th>
            <Th right>Realized (net)</Th>
            <Th right>Return</Th>
            <Th>Exit</Th>
          </tr>
        </thead>
        <tbody className={`divide-y ${dark ? "divide-slate-800/80" : "divide-slate-200/80"}`}>
          {rows.map((row) => (
            <tr key={row.tradeId} className={dark ? "hover:bg-[#0e1526]" : "hover:bg-slate-100/60"}>
              <Td>
                <TradeCell row={row} dark={dark} />
              </Td>
              <Td className="whitespace-nowrap">
                <span className={dark ? "text-slate-200" : "text-slate-800"}>
                  {row.enteredAt
                    ? multiDay
                      ? (
                        <>
                          {istDateTime(row.enteredAt)}
                          <span className="block">→ {istDateTime(row.exitedAt)}</span>
                        </>
                      )
                      : `${istTime(row.enteredAt)} → ${istTime(row.exitedAt)}`
                    : "—"}
                </span>
                <span className={`mt-0.5 block text-[10.5px] ${dark ? "text-slate-400" : "text-slate-500"}`}>held {holdText(row.holdMinutes)}</span>
              </Td>
              <Td right>
                <span className={dark ? "text-slate-200" : "text-slate-800"}>{row.quantity ?? "—"}</span>
                {row.lots ? <span className={`mt-0.5 block text-[10.5px] ${dark ? "text-slate-400" : "text-slate-500"}`}>{row.lots} × {row.lotSize}</span> : null}
              </Td>
              <Td right>
                <span className={dark ? "text-slate-200" : "text-slate-800"}>{money(row.capitalUsed)}</span>
                {row.entryType ? <span className={`mt-0.5 block text-[10.5px] ${dark ? "text-slate-400" : "text-slate-500"}`}>{label(row.entryType)}</span> : null}
              </Td>
              <Td right className={tone(row.grossPnl, dark)}>
                {signedMoney(row.grossPnl)}
              </Td>
              <Td right className={dark ? "text-slate-400" : "text-slate-500"}>
                {money(row.charges)}
              </Td>
              <Td right className={`font-extrabold ${tone(row.realizedNet, dark)}`}>
                {row.realizedNet === null ? "—" : signedMoney(row.realizedNet)}
              </Td>
              <Td right>
                {row.returnPercent !== null && row.returnPercent !== undefined ? (
                  <span
                    className={`inline-flex rounded-full border px-2 py-0.5 text-[10.5px] font-extrabold tabular-nums ${
                      row.returnPercent >= 0
                        ? dark ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300" : "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : dark ? "border-rose-500/35 bg-rose-500/15 text-rose-300" : "border-rose-200 bg-rose-50 text-rose-700"
                    }`}
                  >
                    {percent(row.returnPercent)}
                  </span>
                ) : (
                  <span className={tone(row.returnPercent, dark)}>—</span>
                )}
              </Td>
              <Td className={`max-w-[14rem] text-[10.5px] ${dark ? "text-slate-400" : "text-slate-600"}`}>
                {row.exitReason ? label(row.exitReason) : "—"}
              </Td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OpenTable({ rows, dark }: { rows: EodTradeRowDto[]; dark: boolean }) {
  return (
    <div className={`overflow-x-auto rounded-xl border ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200 bg-slate-50/50"}`}>
      <table className="w-full border-collapse text-left">
        <thead>
          <tr
            className={`border-b ${
              dark ? "border-[#272c38] bg-[#141820] text-slate-400" : "border-slate-200 bg-slate-100/80 text-slate-500"
            }`}
          >
            <Th>Trade</Th>
            <Th>Bought</Th>
            <Th right>Invested</Th>
            <Th right>Max loss</Th>
            <Th right>Unrealized now</Th>
            <Th right>Return</Th>
          </tr>
        </thead>
        <tbody className={`divide-y ${dark ? "divide-slate-800/80" : "divide-slate-200/80"}`}>
          {rows.map((row) => (
            <tr key={row.tradeId} className={dark ? "hover:bg-[#0e1526]" : "hover:bg-slate-100/60"}>
              <Td>
                <TradeCell row={row} dark={dark} />
              </Td>
              <Td className="whitespace-nowrap">
                <span className={dark ? "text-slate-200" : "text-slate-800"}>{istDateTime(row.enteredAt)}</span>
                <span className={`mt-0.5 block text-[10.5px] ${dark ? "text-slate-400" : "text-slate-500"}`}>held {holdText(row.holdMinutes)}</span>
              </Td>
              <Td right>{money(row.capitalUsed)}</Td>
              <Td right className={dark ? "text-slate-400" : "text-slate-500"}>
                {money(row.maxLoss)}
              </Td>
              <Td right className={`font-extrabold ${tone(row.unrealizedPnl, dark)}`}>
                {row.unrealizedPnl === null ? "no live price" : signedMoney(row.unrealizedPnl)}
              </Td>
              <Td right className={`font-semibold ${tone(row.returnPercent, dark)}`}>
                {percent(row.returnPercent)}
              </Td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DailyTable({ days, onOpenDay, dark }: { days: EodDayDto[]; onOpenDay: (date: string) => void; dark: boolean }) {
  return (
    <div className={`overflow-x-auto rounded-xl border ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200 bg-slate-50/50"}`}>
      <table className="w-full border-collapse text-left" aria-label="Day by day">
        <thead>
          <tr
            className={`border-b ${
              dark ? "border-[#272c38] bg-[#141820] text-slate-400" : "border-slate-200 bg-slate-100/80 text-slate-500"
            }`}
          >
            <Th>Day</Th>
            <Th right>Closed</Th>
            <Th right>Won / lost</Th>
            <Th right>Bought</Th>
            <Th right>Gross</Th>
            <Th right>Charges</Th>
            <Th right>Net</Th>
          </tr>
        </thead>
        <tbody className={`divide-y ${dark ? "divide-slate-800/80" : "divide-slate-200/80"}`}>
          {days.map((day) => (
            <tr key={day.date} className={dark ? "hover:bg-[#0e1526]" : "hover:bg-slate-100/60"}>
              <Td>
                <button
                  type="button"
                  className={`cursor-pointer border-0 bg-transparent p-0 font-bold hover:underline ${dark ? "text-blue-400" : "text-blue-600"}`}
                  onClick={() => onOpenDay(day.date)}
                >
                  {reportDate(day.date)}
                </button>
              </Td>
              <Td right>{day.closedTrades}</Td>
              <Td right>
                <span className={dark ? "text-emerald-400" : "text-emerald-600"}>{day.wins}</span> /{" "}
                <span className={dark ? "text-rose-400" : "text-rose-600"}>{day.losses}</span>
              </Td>
              <Td right>{day.entries}</Td>
              <Td right className={tone(day.grossPnl, dark)}>
                {signedMoney(day.grossPnl)}
              </Td>
              <Td right className={dark ? "text-slate-400" : "text-slate-500"}>
                {money(day.charges)}
              </Td>
              <Td right className={`font-extrabold ${tone(day.netPnl, dark)}`}>
                {signedMoney(day.netPnl)}
              </Td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BreakdownGroup({
  title,
  rows,
  name,
  dark,
}: {
  title: string;
  rows: EodBreakdownDto[];
  name: (key: string) => string;
  dark: boolean;
}) {
  const maxAbs = Math.max(1, ...rows.map((r) => Math.abs(r.netPnl)));
  const tableLabel = `By ${title.toLowerCase()}`;
  return (
    <div className="flex flex-col gap-1.5">
      <span className={`text-[0.6rem] font-extrabold uppercase tracking-[0.14em] ${dark ? "text-slate-400" : "text-slate-500"}`}>
        {tableLabel}
      </span>
      {rows.length === 0 ? (
        <p className={`m-0 py-2 text-xs ${dark ? "text-slate-500" : "text-slate-400"}`}>No closed trades.</p>
      ) : (
        <div className={`overflow-hidden rounded-xl border ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200/85 bg-slate-50/75"}`}>
          <table className="w-full border-collapse text-left text-xs" aria-label={tableLabel}>
            <thead>
              <tr className={`border-b text-[0.56rem] font-extrabold uppercase tracking-wider ${dark ? "border-[#272c38] bg-[#141820] text-slate-400" : "border-slate-200 bg-slate-100/80 text-slate-500"}`}>
                <th className="px-3 py-2">{title}</th>
                <th className="px-2 py-2 text-right">Trades</th>
                <th className="px-2 py-2 text-right">Won</th>
                <th className="px-3 py-2 text-right">Net</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${dark ? "divide-slate-800/80" : "divide-slate-200/75"}`}>
              {rows.map((row) => {
                const pct = Math.max(6, Math.min(100, (Math.abs(row.netPnl) / maxAbs) * 100));
                return (
                  <tr key={row.key} className={dark ? "hover:bg-[#171b24]" : "hover:bg-white/75"}>
                    <td className="px-3 py-2">
                      <span className={`block truncate font-semibold ${dark ? "text-slate-100" : "text-slate-900"}`}>{name(row.key)}</span>
                      <svg viewBox="0 0 100 3" preserveAspectRatio="none" className="mt-1 block h-[3px] w-full overflow-hidden rounded-full" aria-hidden>
                        <rect x="0" y="0" width="100" height="3" rx="1.5" fill={dark ? "#1e293b" : "#e2e8f0"} />
                        <rect
                          x="0"
                          y="0"
                          width={pct}
                          height="3"
                          rx="1.5"
                          fill={row.netPnl >= 0 ? (dark ? "#10b981" : "#059669") : dark ? "#ef4444" : "#e11d48"}
                        />
                      </svg>
                    </td>
                    <td className={`px-2 py-2 text-right tabular-nums ${dark ? "text-slate-300" : "text-slate-700"}`}>{row.trades}</td>
                    <td className={`px-2 py-2 text-right tabular-nums ${dark ? "text-slate-300" : "text-slate-700"}`}>{row.wins}</td>
                    <td className={`px-3 py-2 text-right font-extrabold tabular-nums ${tone(row.netPnl, dark)}`}>{signedMoney(row.netPnl)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Zone 1B: 5-Column Pro KPI Telemetry Ribbon (Matches DashboardPage & RadarPage). */
function StatementKpiRibbon({ report, dark }: { report: EndOfDayReportDto; dark: boolean }) {
  const s = report.executiveSummary;
  const p = report.performance;
  const multiDay = (report.period?.days ?? 1) > 1;
  const decided = s.wins + s.losses;
  const greenDays = report.daily?.filter((d) => d.closedTrades > 0 && d.netPnl > 0).length ?? 0;
  const redDays = report.daily?.filter((d) => d.closedTrades > 0 && d.netPnl <= 0).length ?? 0;
  const riskPct = s.riskUtilizationPercent !== null ? Math.min(100, Math.max(0, Math.round(s.riskUtilizationPercent))) : null;

  const boxClass = `relative flex flex-col justify-between gap-2 overflow-hidden rounded-[14px] border px-3.5 py-3 transition-colors ${
    dark
      ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.8)] hover:border-[#363d4d]"
      : "border-slate-200/90 bg-white shadow-sm hover:border-slate-300"
  }`;

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5" aria-label="Statement KPI summary">
      <div className={boxClass}>
        <div className="flex items-center justify-between gap-2">
          <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ring-1 ${dark ? "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30" : "bg-emerald-50 text-emerald-600 ring-emerald-200"}`} aria-hidden>
            <Wallet size={12} />
          </span>
          <span className={`rounded-full border px-2 py-0.5 text-[0.56rem] font-extrabold uppercase tracking-wider ${dark ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300" : "border-emerald-200 bg-emerald-50 text-emerald-700"}`}>
            Net After Costs
          </span>
        </div>
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0">
            <span className={`block truncate text-[0.58rem] font-extrabold uppercase tracking-[0.11em] ${dark ? "text-slate-400" : "text-slate-500"}`}>
              {multiDay ? "Realized (period)" : "Realized today"}
            </span>
            <strong className={`mt-0.5 block text-xl font-extrabold leading-tight tracking-tight tabular-nums ${tone(s.realizedNetPnl, dark)}`}>
              {signedMoney(s.realizedNetPnl)}
            </strong>
            <span className={`mt-0.5 block truncate text-[0.62rem] ${dark ? "text-slate-400" : "text-slate-500"}`}>
              {s.closedTrades} closed{decided ? ` · ${s.wins} won, ${s.losses} lost` : ""} · after charges
            </span>
          </div>
          <KpiMiniCurve color={s.realizedNetPnl >= 0 ? "#10b981" : "#f43f5e"} variant={s.realizedNetPnl >= 0 ? "rise" : "dip"} />
        </div>
      </div>

      <div className={boxClass}>
        <div className="flex items-center justify-between gap-2">
          <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ring-1 ${dark ? "bg-amber-500/15 text-amber-300 ring-amber-500/30" : "bg-amber-50 text-amber-600 ring-amber-200"}`} aria-hidden>
            <Hourglass size={12} />
          </span>
          <span className={`rounded-full border px-2 py-0.5 text-[0.56rem] font-extrabold uppercase tracking-wider ${dark ? "border-amber-500/35 bg-amber-500/15 text-amber-300" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
            Mark-to-Live
          </span>
        </div>
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0">
            <span className={`block truncate text-[0.58rem] font-extrabold uppercase tracking-[0.11em] ${dark ? "text-slate-400" : "text-slate-500"}`}>
              Unrealized (open)
            </span>
            <strong className={`mt-0.5 block text-xl font-extrabold leading-tight tracking-tight tabular-nums ${tone(s.unrealizedPnl, dark)}`}>
              {s.unrealizedPnl === null ? "—" : signedMoney(s.unrealizedPnl)}
            </strong>
            <span className={`mt-0.5 block truncate text-[0.62rem] ${dark ? "text-slate-400" : "text-slate-500"}`}>
              {s.openPositions} open · not realized, kept apart
            </span>
          </div>
          <KpiMiniCurve color="#f59e0b" variant="wave" />
        </div>
      </div>

      <div className={boxClass}>
        <div className="flex items-center justify-between gap-2">
          <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ring-1 ${dark ? "bg-blue-500/15 text-blue-400 ring-blue-500/30" : "bg-sky-50 text-sky-600 ring-sky-200"}`} aria-hidden>
            <Scale size={12} />
          </span>
          <span className={`rounded-full border px-2 py-0.5 text-[0.56rem] font-extrabold uppercase tracking-wider ${dark ? "border-blue-500/35 bg-blue-500/15 text-blue-400" : "border-sky-200 bg-sky-50 text-sky-700"}`}>
            Capital Deployed
          </span>
        </div>
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0">
            <span className={`block truncate text-[0.58rem] font-extrabold uppercase tracking-[0.11em] ${dark ? "text-slate-400" : "text-slate-500"}`}>
              {multiDay ? "Invested (period)" : "Invested today"}
            </span>
            <strong className={`mt-0.5 block text-xl font-extrabold leading-tight tracking-tight tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>
              {p ? money(p.capitalUsed) : "—"}
            </strong>
            <span className={`mt-0.5 block truncate text-[0.62rem] ${dark ? "text-slate-400" : "text-slate-500"}`}>
              {p ? `${p.entries} trade${p.entries === 1 ? "" : "s"} bought · roc ${percent(p.returnOnCapitalPercent)}` : "—"}
            </span>
          </div>
          <KpiMiniCurve color="#2962ff" variant="pulse" />
        </div>
      </div>

      <div className={boxClass}>
        <div className="flex items-center justify-between gap-2">
          <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ring-1 ${dark ? "bg-blue-500/15 text-blue-300 ring-blue-500/30" : "bg-blue-50 text-blue-600 ring-blue-200"}`} aria-hidden>
            <Wallet size={12} />
          </span>
          <span className={`rounded-full border px-2 py-0.5 text-[0.56rem] font-extrabold uppercase tracking-wider ${dark ? "border-blue-500/35 bg-blue-500/15 text-blue-300" : "border-blue-200 bg-blue-50 text-blue-700"}`}>
            Pre-Fees
          </span>
        </div>
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0">
            <span className={`block truncate text-[0.58rem] font-extrabold uppercase tracking-[0.11em] ${dark ? "text-slate-400" : "text-slate-500"}`}>
              Gross before charges
            </span>
            <strong className={`mt-0.5 block text-xl font-extrabold leading-tight tracking-tight tabular-nums ${tone(p?.grossPnl, dark)}`}>
              {p ? signedMoney(p.grossPnl) : "—"}
            </strong>
            <span className={`mt-0.5 block truncate text-[0.62rem] ${dark ? "text-slate-400" : "text-slate-500"}`}>
              {p ? `${money(p.charges)} charges paid` : "—"}
            </span>
          </div>
          <KpiMiniCurve color="#818cf8" variant="rise" />
        </div>
      </div>

      <div className={boxClass}>
        <div className="flex items-center justify-between gap-2">
          <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ring-1 ${dark ? "bg-slate-800 text-slate-300 ring-slate-700" : "bg-slate-100 text-slate-600 ring-slate-200"}`} aria-hidden>
            <Gauge size={12} />
          </span>
          <span className={`rounded-full border px-2 py-0.5 text-[0.56rem] font-extrabold uppercase tracking-wider ${dark ? "border-[#363d4d] bg-slate-800 text-slate-300" : "border-slate-200 bg-slate-100 text-slate-600"}`}>
            {multiDay ? "Sessions" : "Risk Guard"}
          </span>
        </div>
        <div className="min-w-0">
          <span className={`block truncate text-[0.58rem] font-extrabold uppercase tracking-[0.11em] ${dark ? "text-slate-400" : "text-slate-500"}`}>
            {multiDay ? "Trading days" : "Daily loss limit used"}
          </span>
          <strong
            className={`mt-0.5 block text-xl font-extrabold leading-tight tracking-tight tabular-nums ${
              !multiDay && riskPct !== null && riskPct >= 80
                ? dark ? "text-rose-400" : "text-rose-600"
                : dark ? "text-slate-100" : "text-slate-900"
            }`}
          >
            {multiDay
              ? String(report.daily?.filter((d) => d.closedTrades > 0).length ?? 0)
              : riskPct === null
                ? "—"
                : `${riskPct}%`}
          </strong>
          <span className={`mt-0.5 block truncate text-[0.62rem] ${dark ? "text-slate-400" : "text-slate-500"}`}>
            {multiDay
              ? `${greenDays} green · ${redDays} red · over ${report.period!.days} calendar days`
              : s.remainingLossAllowance === null
                ? "No daily loss limit set"
                : `${money(s.remainingLossAllowance)} left today`}
          </span>
          {!multiDay && riskPct !== null && (
            <svg viewBox="0 0 100 4" preserveAspectRatio="none" className="mt-1.5 block h-1 w-full overflow-hidden rounded-full" aria-hidden>
              <rect x="0" y="0" width="100" height="4" rx="2" fill={dark ? "#1e293b" : "#e2e8f0"} />
              <rect x="0" y="0" width={riskPct} height="4" rx="2" fill={riskPct >= 80 ? "#ef4444" : riskPct >= 50 ? "#f59e0b" : "#2962ff"} />
            </svg>
          )}
        </div>
      </div>
    </div>
  );
}

/** ZONE 2 RIGHT STACK: Balanced Stack Beside Calendar (Statement Waterfall + Execution Edge + Health) — zero empty void! */
function CalendarCockpitSidebar({
  report,
  multiDay,
  dark,
}: {
  report: EndOfDayReportDto;
  multiDay: boolean;
  dark: boolean;
}) {
  const s = report.executiveSummary;
  const p = report.performance;
  const followRatio =
    s.recommendations > 0 ? Math.min(100, Math.max(0, Math.round((s.actedUpon / s.recommendations) * 100))) : 0;
  const gross = p?.grossPnl ?? 0;
  const charges = p?.charges ?? 0;
  const baseScale = Math.max(1, Math.abs(gross) + charges);
  const grossPct = Math.min(100, Math.max(8, Math.round((Math.abs(gross) / baseScale) * 100)));
  const chargePct = charges > 0 ? Math.min(100 - grossPct, Math.max(4, Math.round((charges / baseScale) * 100))) : 0;

  return (
    <div className="flex min-w-0 flex-col gap-3.5">
      {/* Card 1: Net Waterfall Summary */}
      <PanelCard dark={dark} accentClass="from-emerald-500 via-blue-500 to-blue-500">
        <PanelHeader
          icon={Sparkles}
          iconTone={dark ? "border-blue-500/30 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-600"}
          title={multiDay ? "Period Net Waterfall" : "Session Net Waterfall"}
          sub="Gross P&L, estimated charges & capital return"
          dark={dark}
        />
        <div className="flex flex-col gap-2.5 p-3.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <strong className={`text-2xl font-extrabold tracking-tight tabular-nums ${tone(s.realizedNetPnl, dark)}`}>
              {signedMoney(s.realizedNetPnl)}
            </strong>
            <span className={`text-[11px] font-semibold tabular-nums ${dark ? "text-slate-400" : "text-slate-500"}`}>
              ROC {p ? percent(p.returnOnCapitalPercent) : "—"}
            </span>
          </div>

          {p && (
            <div className={`rounded-xl border px-3 py-2 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200/80 bg-slate-50/75"}`}>
              <div className="mb-1 flex items-center justify-between text-[10px] font-bold tabular-nums">
                <span className={tone(p.grossPnl, dark)}>Gross {signedMoney(p.grossPnl)}</span>
                <span className={dark ? "text-slate-400" : "text-slate-500"}>Fees {money(p.charges)}</span>
              </div>
              <svg viewBox="0 0 100 5" preserveAspectRatio="none" className="block h-1.5 w-full overflow-hidden rounded-full" aria-hidden>
                <rect x="0" y="0" width="100" height="5" rx="2.5" fill={dark ? "#1e293b" : "#e2e8f0"} />
                <rect x="0" y="0" width={grossPct} height="5" fill={gross >= 0 ? "#10b981" : "#f43f5e"} />
                {chargePct > 0 && <rect x={grossPct} y="0" width={chargePct} height="5" fill="#f59e0b" />}
              </svg>
            </div>
          )}
        </div>
      </PanelCard>

      {/* Card 2: Execution Edge */}
      <PanelCard dark={dark} accentClass="from-blue-500 via-blue-500 to-emerald-500">
        <PanelHeader
          icon={BarChart3}
          iconTone={dark ? "border-blue-500/30 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-600"}
          title="Execution Edge"
          sub="Win rate, profit factor, best/worst & signal follow-through"
          dark={dark}
        />
        <div className="flex flex-col gap-2.5 p-3.5">
          {p ? (
            <>
              <div className={`flex items-center gap-3 rounded-xl border p-2.5 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200 bg-slate-50/75"}`}>
                <WinRateRing rate={p.winRatePercent} dark={dark} />
                <div className="grid min-w-0 flex-1 grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                  <div>
                    <span className={`block text-[9.5px] uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>Profit factor</span>
                    <strong className={`text-xs font-extrabold tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>
                      {p.profitFactor === null ? "—" : p.profitFactor.toFixed(2)}
                    </strong>
                  </div>
                  <div>
                    <span className={`block text-[9.5px] uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>Avg hold</span>
                    <strong className={`text-xs font-extrabold tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>
                      {holdText(p.averageHoldMinutes)}
                    </strong>
                  </div>
                  <div>
                    <span className={`block text-[9.5px] uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>Avg win</span>
                    <strong className={`tabular-nums ${tone(p.averageWin, dark)}`}>{signedMoney(p.averageWin)}</strong>
                  </div>
                  <div>
                    <span className={`block text-[9.5px] uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>Avg loss</span>
                    <strong className={`tabular-nums ${tone(p.averageLoss, dark)}`}>{signedMoney(p.averageLoss)}</strong>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className={`rounded-xl border px-2.5 py-2 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200 bg-slate-50/75"}`}>
                  <span className={`flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>
                    <Trophy size={10} aria-hidden /> Best / worst
                  </span>
                  <strong className={`mt-0.5 block text-xs font-extrabold tabular-nums ${tone(p.best?.netPnl, dark)}`}>
                    {p.best ? signedMoney(p.best.netPnl) : "—"}
                  </strong>
                  <span className={`block truncate text-[10px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                    {p.best
                      ? `${p.best.underlyingSymbol} best${p.worst ? ` · worst ${p.worst.underlyingSymbol}` : ""}`
                      : "No closed trades"}
                  </span>
                </div>

                <div className={`rounded-xl border px-2.5 py-2 ${dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200 bg-slate-50/75"}`}>
                  <span className={`flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>
                    <Lightbulb size={10} aria-hidden /> Signals
                  </span>
                  <strong className={`mt-0.5 block text-xs font-extrabold tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>
                    {s.actedUpon} / {s.recommendations}
                  </strong>
                  <svg viewBox="0 0 100 4" preserveAspectRatio="none" className="mt-1 block h-1 w-full overflow-hidden rounded-full" aria-hidden>
                    <rect x="0" y="0" width="100" height="4" rx="2" fill={dark ? "#1e293b" : "#e2e8f0"} />
                    <rect x="0" y="0" width={followRatio} height="4" rx="2" fill="#2962ff" />
                  </svg>
                </div>
              </div>
            </>
          ) : (
            <div className={`rounded-xl border border-dashed px-4 py-5 text-center text-xs ${dark ? "border-[#272c38] bg-[#12151c] text-slate-400" : "border-slate-200 bg-slate-50 text-slate-500"}`}>
              No closed-trade performance metrics for this period yet.
            </div>
          )}
        </div>
      </PanelCard>

      {/* Card 3: Health Audit */}
      <PanelCard dark={dark} accentClass="from-amber-500 via-orange-500 to-rose-500">
        <PanelHeader
          icon={ShieldCheck}
          iconTone={dark ? "border-amber-500/30 bg-amber-500/15 text-amber-400" : "border-amber-200 bg-amber-50 text-amber-600"}
          title="Health"
          sub="How far these numbers can be trusted."
          dark={dark}
        />
        <div className="p-3.5">
          <ul className={`m-0 flex list-none flex-col gap-2 p-0 text-[11.5px] ${dark ? "text-slate-200" : "text-slate-800"}`}>
            <li className="flex items-start gap-2">
              {report.health.brokerReconciled ? (
                <CircleCheck size={14} className={`mt-0.5 shrink-0 ${dark ? "text-emerald-400" : "text-emerald-600"}`} aria-hidden />
              ) : (
                <AlertTriangle size={14} className={`mt-0.5 shrink-0 ${dark ? "text-amber-400" : "text-amber-600"}`} aria-hidden />
              )}
              <span>{report.health.brokerReconciled ? "Reconciled with the broker" : "Not reconciled with the broker - internal records only"}</span>
            </li>
            {report.health.openUnavailable > 0 && (
              <li className="flex items-start gap-2">
                <AlertTriangle size={14} className={`mt-0.5 shrink-0 ${dark ? "text-amber-400" : "text-amber-600"}`} aria-hidden />
                <span>{report.health.openUnavailable} open position(s) had no live price</span>
              </li>
            )}
            {report.health.feedIssues.map((issue) => (
              <li key={issue} className="flex items-start gap-2">
                <AlertTriangle size={14} className={`mt-0.5 shrink-0 ${dark ? "text-amber-400" : "text-amber-600"}`} aria-hidden />
                <span>{issue}</span>
              </li>
            ))}
            <li className={`flex items-start gap-2 ${dark ? "text-slate-400" : "text-slate-500"}`}>
              <Lightbulb size={14} className="mt-0.5 shrink-0" aria-hidden />
              <span>
                {report.missedOpportunities} missed opportunit{report.missedOpportunities === 1 ? "y" : "ies"} recorded
              </span>
            </li>
          </ul>
        </div>
      </PanelCard>
    </div>
  );
}

/**
 * Trading reports: one day (picked on the calendar), any period, or everything since the first trade.
 */
export function EodReportPage() {
  const { dark } = useAppTheme();
  const today = istToday();
  const [view, setView] = useState<View>({ kind: "DAY", date: today });
  const [month, setMonth] = useState(today.slice(0, 7));
  const query: EodReportQuery | undefined =
    view.kind === "ALL" ? { all: true } : view.kind === "PERIOD" ? { from: view.from, to: view.to } : view.date === today ? undefined : { date: view.date };
  const { data, isLoading, isFetching, isError, refetch } = useGetEodReportQuery(query, { refetchOnMountOrArgChange: 60 });
  const [pdfState, setPdfState] = useState<"idle" | "busy" | "failed">("idle");

  const openDay = (date: string) => {
    setView({ kind: "DAY", date });
    setMonth(date.slice(0, 7));
  };
  const openPeriod = (from: string, to: string, preset: PeriodPreset | "CUSTOM" | "MONTH") => setView({ kind: "PERIOD", from, to, preset });

  const downloadMarkdown = () => {
    if (!data) return;
    const url = URL.createObjectURL(new Blob([data.markdown], { type: "text/markdown" }));
    const link = document.createElement("a");
    link.href = url;
    const p = data.report.period;
    link.download = p && p.from !== p.to ? `trading-report-${p.from}-to-${p.to}.md` : `end-of-day-report-${data.report.date}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const downloadPdf = async () => {
    if (!data) return;
    setPdfState("busy");
    try {
      const { downloadEodPdf } = await import("../features/eodReport/eodPdf");
      await downloadEodPdf(data.report);
      setPdfState("idle");
    } catch {
      setPdfState("failed");
    }
  };

  const report = data?.report;
  const multiDay = (report?.period?.days ?? 1) > 1;
  const span = multiDay ? "in this period" : "today";
  const profile = report ? traderProfileFor(report.account.traderType as never) : null;

  const titleSuffix = !report
    ? ""
    : report.period && report.period.from !== report.period.to
      ? ` · ${view.kind === "ALL" ? "All time, " : ""}${periodLabel(report.period.from, report.period.to)}`
      : ` · ${reportDate(report.date)}`;

  const dateInputClass = `h-8 rounded-xl border px-2.5 text-xs font-semibold outline-none ${
    dark
      ? "border-[#363d4d] bg-[#12151c] text-slate-200 [color-scheme:dark] focus:border-blue-500/50"
      : "border-slate-300/90 bg-white text-slate-800 focus:border-blue-400"
  }`;

  const chipClass = (active: boolean) =>
    `cursor-pointer rounded-full border px-3 py-1 text-[11px] font-bold transition-colors ${
      active
        ? dark
          ? "border-blue-500/45 bg-blue-500/15 text-blue-200"
          : "border-blue-600 bg-blue-600 text-white"
        : dark
          ? "border-[#272c38] bg-[#12151c] text-slate-400 hover:text-slate-200"
          : "border-slate-200 bg-white text-slate-600 hover:text-slate-900"
    }`;

  return (
    <div
      data-dashboard-themed="true"
      className={`eod-page min-h-[calc(100vh-40px)] pb-10 transition-colors duration-200 ${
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
              End-of-Day &amp; Period Statement
            </span>
          </div>

          <div className="flex items-center gap-2.5 font-bold uppercase tracking-[0.12em]">
            {report && (
              <span className="inline-flex items-center gap-1.5">
                <Clock size={11} className={dark ? "text-blue-400" : "text-blue-600"} aria-hidden />
                {report.period && report.period.from !== report.period.to
                  ? periodLabel(report.period.from, report.period.to)
                  : reportDate(report.date)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {report && (
              <>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[0.58rem] font-extrabold uppercase tracking-wider ${
                    dark ? "border-sky-500/35 bg-sky-500/15 text-sky-300" : "border-blue-200 bg-blue-50 text-blue-700"
                  }`}
                >
                  {label(report.executionMode)} mode
                </span>
                {report.provisional && (
                  <span
                    title="Not broker-confirmed - figures come from the app's own records."
                    className={`rounded-full border px-2 py-0.5 text-[0.58rem] font-extrabold uppercase tracking-wider ${
                      dark ? "border-amber-500/35 bg-amber-500/15 text-amber-300" : "border-amber-200 bg-amber-50 text-amber-700"
                    }`}
                  >
                    Provisional
                  </span>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      <div className="page eod-page-content relative flex flex-col gap-4 pt-3.5">
        <div
          className={`pointer-events-none absolute -inset-x-6 -top-4 h-[360px] ${
            dark
              ? "bg-transparent"
              : "bg-transparent"
          }`}
          aria-hidden
        />

        {/* ════════════════════════════════════════════════════════════════
            ZONE 1: COMMAND HEADER + PERIOD SELECTOR + 5-KPI TELEMETRY
        ════════════════════════════════════════════════════════════════ */}
        <header className="relative z-10 flex flex-col gap-3.5">
          <div className="eod-command-header flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <div className="flex flex-col gap-1">
              <h1 className={`m-0 text-2xl font-extrabold tracking-tight sm:text-[1.75rem] ${dark ? "text-white" : "text-slate-950"}`}>
                {view.kind === "DAY" ? "Day report" : "Trading report"}
                {titleSuffix}
              </h1>
              <p className={`m-0 max-w-3xl text-xs leading-relaxed ${dark ? "text-slate-400" : "text-slate-500"}`}>
                Every trade — when it was bought and sold, what was invested, gross, charges and net — for a day, any period or all time.
              </p>
              {report && (
                <p className={`m-0 text-[11px] font-semibold ${dark ? "text-slate-500" : "text-slate-500"}`}>
                  {profile?.title ?? "Trader type not set"} · risk {report.account.riskLevel ? label(report.account.riskLevel) : "not set"}
                  {report.account.accountCapital ? ` · capital ${money(report.account.accountCapital)}` : ""}
                </p>
              )}
            </div>

            <div className="eod-command-actions flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void refetch()}
                disabled={isFetching}
                className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition-colors disabled:opacity-50 ${
                  dark
                    ? "border-[#272c38] bg-[#171b24] text-slate-200 hover:border-[#363d4d]"
                    : "border-slate-300 bg-white text-slate-700 hover:border-slate-400"
                }`}
              >
                <RefreshCw size={13} aria-hidden className={isFetching ? "animate-spin" : ""} />
                {isFetching ? "Updating…" : "Refresh"}
              </button>
              <button
                type="button"
                onClick={() => void downloadPdf()}
                disabled={!data || pdfState === "busy"}
                className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition-colors disabled:opacity-50 ${
                  dark
                    ? "border-blue-500/40 bg-blue-500/15 text-blue-200 hover:bg-blue-500/25"
                    : "border-blue-600 bg-blue-600 text-white hover:bg-blue-700"
                }`}
              >
                <FileDown size={13} aria-hidden />
                {pdfState === "busy" ? "Preparing PDF…" : "Download PDF"}
              </button>
              <button
                type="button"
                onClick={downloadMarkdown}
                disabled={!data}
                className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors disabled:opacity-50 ${
                  dark
                    ? "border-[#272c38] bg-[#171b24] text-slate-200 hover:border-[#363d4d]"
                    : "border-slate-300 bg-white text-slate-700 hover:border-slate-400"
                }`}
              >
                <Download size={13} aria-hidden />
                .md
              </button>
            </div>
          </div>

          {/* Scope & Period Control Bar */}
          <div
            className={`eod-scope-bar flex flex-col gap-2.5 rounded-[16px] border px-3.5 py-2.5 ${
              dark
                ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.8)]"
                : "border-slate-300/80 bg-white shadow-sm"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className={`inline-flex rounded-xl border p-1 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-300/75 bg-slate-100"}`}
                  role="group"
                  aria-label="Report type"
                >
                  <button
                    type="button"
                    aria-pressed={view.kind === "DAY"}
                    onClick={() => openDay(view.kind === "DAY" ? view.date : today)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[9px] border-0 px-3 py-1.5 text-xs font-bold transition-colors ${
                      view.kind === "DAY"
                        ? dark
                          ? "bg-slate-800 text-blue-400 shadow-sm"
                          : "bg-white text-blue-800 shadow-sm"
                        : dark
                          ? "bg-transparent text-slate-400 hover:text-slate-100"
                          : "bg-transparent text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    <CalendarDays size={13} aria-hidden /> Day
                  </button>
                  <button
                    type="button"
                    aria-pressed={view.kind !== "DAY"}
                    onClick={() => view.kind === "DAY" && openPeriod(presetRange("THIS_MONTH", today).from, today, "THIS_MONTH")}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[9px] border-0 px-3 py-1.5 text-xs font-bold transition-colors ${
                      view.kind !== "DAY"
                        ? dark
                          ? "bg-slate-800 text-blue-400 shadow-sm"
                          : "bg-white text-blue-800 shadow-sm"
                        : dark
                          ? "bg-transparent text-slate-400 hover:text-slate-100"
                          : "bg-transparent text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    <CalendarRange size={13} aria-hidden /> Period / whole
                  </button>
                </span>

                {view.kind === "DAY" && (
                  <label className={`flex items-center gap-2 text-xs font-semibold ${dark ? "text-slate-400" : "text-slate-600"}`}>
                    Day
                    <input
                      type="date"
                      className={dateInputClass}
                      value={view.date}
                      max={today}
                      onChange={(event) => openDay(event.target.value || today)}
                      aria-label="Report day"
                    />
                  </label>
                )}
              </div>

              <Link
                to="/pnl"
                className={`inline-flex items-center gap-1 text-xs font-bold no-underline ${
                  dark ? "text-blue-400 hover:text-blue-400" : "text-blue-600 hover:text-blue-700"
                }`}
              >
                <FileText size={13} aria-hidden />
                Paper P&amp;L in detail
                <ArrowUpRight size={12} aria-hidden />
              </Link>
            </div>

            {view.kind !== "DAY" && (
              <div className={`flex flex-wrap items-center gap-2 border-t pt-2.5 ${dark ? "border-[#272c38]" : "border-slate-200"}`} role="group" aria-label="Period">
                {PERIOD_PRESETS.map((preset) => {
                  const range = presetRange(preset.id, today);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={chipClass(view.kind === "PERIOD" && view.preset === preset.id)}
                      aria-pressed={view.kind === "PERIOD" && view.preset === preset.id}
                      onClick={() => openPeriod(range.from, range.to, preset.id)}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                <button type="button" className={chipClass(view.kind === "ALL")} aria-pressed={view.kind === "ALL"} onClick={() => setView({ kind: "ALL" })}>
                  All time
                </button>
                <span className={`ml-auto flex flex-wrap items-center gap-2 text-xs font-semibold ${dark ? "text-slate-400" : "text-slate-600"}`}>
                  From
                  <input
                    type="date"
                    className={dateInputClass}
                    aria-label="From"
                    max={today}
                    value={view.kind === "PERIOD" ? view.from : (report?.period?.from ?? "")}
                    onChange={(event) =>
                      event.target.value &&
                      openPeriod(event.target.value, view.kind === "PERIOD" && view.to >= event.target.value ? view.to : today, "CUSTOM")
                    }
                  />
                  to
                  <input
                    type="date"
                    className={dateInputClass}
                    aria-label="To"
                    max={today}
                    value={view.kind === "PERIOD" ? view.to : today}
                    onChange={(event) =>
                      event.target.value &&
                      openPeriod(view.kind === "PERIOD" && view.from <= event.target.value ? view.from : event.target.value, event.target.value, "CUSTOM")
                    }
                  />
                </span>
              </div>
            )}
          </div>

          {report && <StatementKpiRibbon report={report} dark={dark} />}
        </header>

        {pdfState === "failed" && (
          <div
            role="alert"
            className={`relative z-10 rounded-xl border px-4 py-3 text-xs font-medium ${
              dark ? "border-rose-500/30 bg-rose-500/10 text-rose-300" : "border-rose-200 bg-rose-50 text-rose-700"
            }`}
          >
            Couldn't create the PDF - try again.
          </div>
        )}

        {isLoading && (
          <div className={`relative z-10 rounded-[20px] border p-6 text-center text-sm ${dark ? "border-[#272c38] bg-[#171b24] text-slate-400" : "border-slate-200 bg-white text-slate-500"}`}>
            Building the report…
          </div>
        )}
        {isError && !data && (
          <div
            role="alert"
            className={`relative z-10 flex items-center justify-between gap-3 rounded-[20px] border px-5 py-4 text-sm font-medium ${
              dark ? "border-rose-500/30 bg-rose-500/10 text-rose-300" : "border-rose-200 bg-rose-50 text-rose-700"
            }`}
          >
            <span>Couldn't build the report.</span>
            <button
              type="button"
              onClick={() => void refetch()}
              className={`cursor-pointer rounded-xl border px-3.5 py-1.5 text-xs font-semibold ${
                dark ? "border-[#363d4d] bg-[#12151c] text-slate-200 hover:bg-slate-800" : "border-slate-200 bg-white text-slate-800"
              }`}
            >
              Try again
            </button>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            ZONE 2: COCKPIT ROW — CALENDAR HEATMAP (LEFT) + ANALYTICS & HEALTH (RIGHT)
            Balanced height with zero blank void beside Calendar!
        ════════════════════════════════════════════════════════════════ */}
        <section
          aria-label="Statement Cockpit"
          className="eod-cockpit relative z-10 grid grid-cols-1 items-start gap-4 xl:grid-cols-12"
        >
          <div className="min-w-0 xl:col-span-8">
            <ReportCalendar
              month={month}
              today={today}
              selected={view.kind === "DAY" ? view.date : null}
              onMonthChange={setMonth}
              onSelectDay={openDay}
              onSelectRange={(from, to, kind) => openPeriod(from, to, kind === "MONTH" ? "MONTH" : "CUSTOM")}
            />
          </div>

          {report && (
            <div className="min-w-0 xl:col-span-4">
              <CalendarCockpitSidebar report={report} multiDay={multiDay} dark={dark} />
            </div>
          )}
        </section>

        {/* ════════════════════════════════════════════════════════════════
            ZONE 3: FULL-WIDTH STATEMENT LEDGERS, BREAKDOWN & OPEN POSITIONS
        ════════════════════════════════════════════════════════════════ */}
        {report && (
          <div className="relative z-10 flex flex-col gap-4">
            {multiDay && report.daily && report.daily.length > 0 && (
              <PanelCard dark={dark} accentClass="from-blue-500 via-sky-500 to-blue-500" ariaLabel="Day by day">
                <PanelHeader
                  icon={CalendarRange}
                  iconTone={dark ? "border-blue-500/30 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-600"}
                  title="Day by day"
                  sub="Realized results for each day with activity - open a day for its full report."
                  dark={dark}
                  rightSlot={
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                        dark ? "border-[#363d4d] bg-[#12151c] text-slate-300" : "border-slate-200 bg-white text-slate-600"
                      }`}
                    >
                      {report.daily.length} active days
                    </span>
                  }
                />
                <div className="p-3.5 sm:p-4">
                  <DailyTable days={report.daily} onOpenDay={openDay} dark={dark} />
                </div>
              </PanelCard>
            )}

            <PanelCard
              dark={dark}
              accentClass="from-emerald-500 via-teal-500 to-blue-500"
              ariaLabel={multiDay ? "Closed in this period" : "Closed today"}
            >
              <PanelHeader
                icon={Target}
                iconTone={dark ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-400" : "border-emerald-200 bg-emerald-50 text-emerald-600"}
                title={multiDay ? "Closed in this period" : "Closed today"}
                sub="Realized - after charges, as recorded. Invested = margin (credit) or premium paid (debit); return = net / invested. Times IST."
                dark={dark}
                rightSlot={
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                      dark ? "border-[#363d4d] bg-[#12151c] text-slate-300" : "border-slate-200 bg-white text-slate-600"
                    }`}
                  >
                    {report.ledger.length} trade{report.ledger.length === 1 ? "" : "s"}
                  </span>
                }
              />
              <div className="p-3.5 sm:p-4">
                {report.ledger.length === 0 ? (
                  <div className={`rounded-xl border border-dashed px-4 py-6 text-center text-xs ${dark ? "border-[#272c38] bg-[#12151c] text-slate-400" : "border-slate-300 bg-slate-50 text-slate-500"}`}>
                    No trades closed {span}.
                  </div>
                ) : (
                  <ClosedTable rows={report.ledger} multiDay={multiDay} dark={dark} />
                )}
              </div>
            </PanelCard>

            {report.performance && (report.performance.byStrategy.length > 0 || report.performance.bySymbol.length > 0) && (
              <PanelCard dark={dark} accentClass="from-blue-500 via-violet-500 to-purple-500" ariaLabel="Breakdown">
                <PanelHeader
                  icon={BarChart3}
                  iconTone={dark ? "border-blue-500/30 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-600"}
                  title="Breakdown"
                  sub="Closed trades grouped by strategy and by symbol."
                  dark={dark}
                />
                <div className="grid gap-4 p-3.5 sm:p-4 md:grid-cols-2">
                  <BreakdownGroup title="Strategy" rows={report.performance.byStrategy} name={label} dark={dark} />
                  <BreakdownGroup title="Symbol" rows={report.performance.bySymbol} name={(key) => key} dark={dark} />
                </div>
              </PanelCard>
            )}

            {report.openPositions.length === 0 ? (
              <section
                aria-label="Still open"
                className={`flex flex-wrap items-center justify-between gap-3 rounded-[16px] border px-4 py-3 ${
                  dark ? "border-[#272c38]/90 bg-[#171b24]" : "border-slate-300/80 bg-white shadow-sm"
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-xl border ${
                      dark ? "border-sky-500/30 bg-sky-500/15 text-sky-400" : "border-sky-200 bg-sky-50 text-sky-600"
                    }`}
                    aria-hidden
                  >
                    <Layers size={15} />
                  </span>
                  <div>
                    <h2 className={`m-0 text-sm font-extrabold ${dark ? "text-slate-100" : "text-slate-900"}`}>Still open</h2>
                    <p className={`m-0 text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                      {multiDay ? "As of now, marked at the live price - not realized until closed." : "Marked at the live price - not realized until closed."}
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                    dark ? "border-[#272c38] bg-[#12151c] text-slate-400" : "border-slate-200 bg-slate-50 text-slate-500"
                  }`}
                >
                  No open positions.
                </span>
              </section>
            ) : (
              <PanelCard dark={dark} accentClass="from-sky-500 via-blue-500 to-teal-500" ariaLabel="Still open">
                <PanelHeader
                  icon={Layers}
                  iconTone={dark ? "border-sky-500/30 bg-sky-500/15 text-sky-400" : "border-sky-200 bg-sky-50 text-sky-600"}
                  title="Still open"
                  sub={multiDay ? "As of now, marked at the live price - not realized until closed." : "Marked at the live price - not realized until closed."}
                  dark={dark}
                  rightSlot={
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                        dark ? "border-[#363d4d] bg-[#12151c] text-slate-300" : "border-slate-200 bg-white text-slate-600"
                      }`}
                    >
                      {report.openPositions.length} open
                    </span>
                  }
                />
                <div className="p-3.5 sm:p-4">
                  <OpenTable rows={report.openPositions} dark={dark} />
                </div>
              </PanelCard>
            )}

            {/* Full-Width Caveats Advisory Ribbon */}
            {report.caveats.length > 0 && (
              <aside
                aria-label="Caveats"
                className={`rounded-[16px] border px-5 py-3.5 text-xs leading-relaxed ${
                  dark ? "border-amber-500/25 bg-[#0e1017] text-amber-200/90" : "border-amber-300/80 bg-amber-50/90 text-amber-900"
                }`}
              >
                <strong className={`mb-1.5 flex items-center gap-1.5 text-xs font-bold ${dark ? "text-amber-300" : "text-amber-800"}`}>
                  <AlertTriangle size={14} aria-hidden /> Read before relying on these numbers
                </strong>
                <ul className="m-0 grid list-disc gap-x-8 gap-y-1 pl-4 md:grid-cols-2">
                  {report.caveats.map((caveat) => (
                    <li key={caveat}>{caveat}</li>
                  ))}
                </ul>
              </aside>
            )}
          </div>
        )}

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
          <div className="flex flex-wrap items-center gap-2.5">
            <ShieldAlert size={14} className={dark ? "shrink-0 text-blue-400" : "shrink-0 text-blue-600"} aria-hidden />
            <span>
              Paper P&amp;L in more detail:{" "}
              <Link to="/pnl" className={`font-bold no-underline hover:underline ${dark ? "text-blue-400" : "text-blue-600"}`}>
                P&amp;L
              </Link>
              .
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
