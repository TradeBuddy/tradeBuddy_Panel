import type { CSSProperties, ReactNode } from "react";
import { CalendarCheck, ChevronLeft, ChevronRight, TrendingDown, TrendingUp } from "lucide-react";
import { useGetEodCalendarQuery } from "../../api/tradesApi";
import type { EodDayDto } from "../../api/types";
import { money, signedMoney } from "../lockedTrades/format";
import { useAppTheme } from "../theme/ThemeProvider";
import { compactMoney, monthGrid, monthLabel, reportDate, shiftMonth } from "./format";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const PROFIT_RGB = "0, 179, 134";
const LOSS_RGB = "224, 57, 62";

/** Legacy helper preserved for external compatibility. */
export function heatStyle(net: number, maxAbs: number, accent = true): CSSProperties {
  if (net === 0 || maxAbs <= 0) return {};
  const strength = Math.sqrt(Math.min(1, Math.abs(net) / maxAbs));
  const rgb = net > 0 ? PROFIT_RGB : LOSS_RGB;
  const fill = { backgroundColor: `rgba(${rgb}, ${(0.08 + 0.3 * strength).toFixed(3)})` };
  return accent ? { ...fill, boxShadow: `inset 3px 0 0 rgb(${rgb})` } : fill;
}

/** Pure Tailwind heat classes by intensity tier (4 emerald tiers, 4 rose tiers, zero inline CSS). */
function heatCellClasses(net: number, maxAbs: number, dark: boolean): string {
  if (net === 0 || maxAbs <= 0) {
    return dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-slate-50/80";
  }
  const ratio = Math.min(1, Math.abs(net) / maxAbs);
  if (net > 0) {
    if (ratio >= 0.68) {
      return dark
        ? "border-emerald-500/45 border-l-[3px] border-l-emerald-400 bg-emerald-500/20"
        : "border-emerald-300 border-l-[3px] border-l-emerald-500 bg-emerald-100/90";
    }
    if (ratio >= 0.35) {
      return dark
        ? "border-emerald-500/35 border-l-[3px] border-l-emerald-400 bg-emerald-500/14"
        : "border-emerald-200 border-l-[3px] border-l-emerald-500 bg-emerald-50/95";
    }
    return dark
      ? "border-emerald-500/25 border-l-[3px] border-l-emerald-500 bg-emerald-500/10"
      : "border-emerald-200/80 border-l-[3px] border-l-emerald-400 bg-emerald-50/60";
  }
  if (ratio >= 0.68) {
    return dark
      ? "border-rose-500/45 border-l-[3px] border-l-rose-400 bg-rose-500/20"
      : "border-rose-300 border-l-[3px] border-l-rose-500 bg-rose-100/90";
  }
  if (ratio >= 0.35) {
    return dark
      ? "border-rose-500/35 border-l-[3px] border-l-rose-400 bg-rose-500/14"
      : "border-rose-200 border-l-[3px] border-l-rose-500 bg-rose-50/95";
  }
  return dark
    ? "border-rose-500/25 border-l-[3px] border-l-rose-500 bg-rose-500/10"
    : "border-rose-200/80 border-l-[3px] border-l-rose-400 bg-rose-50/60";
}

const shortDate = (date: string) =>
  new Date(`${date}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

const tone = (value: number, dark: boolean) => {
  if (value > 0) return dark ? "text-emerald-400" : "text-emerald-600";
  if (value < 0) return dark ? "text-rose-400" : "text-rose-600";
  return dark ? "text-slate-400" : "text-slate-500";
};

function Stat({ label, dark, children, sub }: { label: string; dark: boolean; children: ReactNode; sub?: ReactNode }) {
  return (
    <div
      className={`min-w-0 rounded-2xl border px-3.5 py-2.5 ${
        dark ? "border-[#272c38]/90 bg-[#090d16]" : "border-slate-200/90 bg-slate-50/75"
      }`}
    >
      <span className={`block text-[10px] font-bold uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>{label}</span>
      <span className="mt-0.5 block text-sm font-extrabold tabular-nums">{children}</span>
      {sub && <span className={`mt-0.5 block text-[10px] leading-snug ${dark ? "text-slate-400" : "text-slate-500"}`}>{sub}</span>}
    </div>
  );
}

/** Hover card: the day's full breakdown. */
function DayCard({ date, day, align, dark }: { date: string; day: EodDayDto; align: "left" | "center" | "right"; dark: boolean }) {
  const position = align === "left" ? "left-0" : align === "right" ? "right-0" : "left-1/2 -translate-x-1/2";
  return (
    <span
      role="presentation"
      className={`pointer-events-none absolute bottom-full z-30 mb-2 hidden w-52 rounded-xl border p-3 text-left text-[11px] shadow-xl group-hover:block ${position} ${
        dark ? "border-[#363d4d] bg-[#0b101b] text-slate-200 shadow-black/60" : "border-slate-200 bg-white text-slate-800 shadow-slate-900/10"
      }`}
    >
      <span className={`mb-1.5 block font-bold ${dark ? "text-slate-50" : "text-slate-900"}`}>{reportDate(date)}</span>
      <span className="flex justify-between py-0.5">
        <span className={dark ? "text-slate-400" : "text-slate-500"}>Net</span>
        <strong className={tone(day.netPnl, dark)}>{signedMoney(day.netPnl)}</strong>
      </span>
      <span className="flex justify-between py-0.5">
        <span className={dark ? "text-slate-400" : "text-slate-500"}>Gross</span>
        <span className={tone(day.grossPnl, dark)}>{signedMoney(day.grossPnl)}</span>
      </span>
      <span className="flex justify-between py-0.5">
        <span className={dark ? "text-slate-400" : "text-slate-500"}>Charges</span>
        <span>{money(day.charges)}</span>
      </span>
      <span
        className={`mt-1.5 flex justify-between border-t pt-1.5 ${
          dark ? "border-[#272c38] text-slate-300" : "border-slate-200 text-slate-700"
        }`}
      >
        <span className={dark ? "text-slate-400" : "text-slate-500"}>Closed</span>
        <span>
          {day.closedTrades} ({day.wins} won · {day.losses} lost)
        </span>
      </span>
      <span className="flex justify-between py-0.5">
        <span className={dark ? "text-slate-400" : "text-slate-500"}>Bought</span>
        <span>{day.entries}</span>
      </span>
      <span className={`mt-1 block text-[10px] ${dark ? "text-blue-400" : "text-blue-600"}`}>Click to open day report</span>
    </span>
  );
}

/**
 * Monthly P&L Heat-map Calendar (Monday-first) with hover drill-down and weekly totals.
 */
export function ReportCalendar({
  month,
  today,
  selected,
  onMonthChange,
  onSelectDay,
  onSelectRange,
}: {
  month: string;
  today: string;
  selected: string | null;
  onMonthChange: (month: string) => void;
  onSelectDay: (date: string) => void;
  onSelectRange: (from: string, to: string, kind: "WEEK" | "MONTH") => void;
}) {
  const { dark } = useAppTheme();
  const { data, isFetching, isError } = useGetEodCalendarQuery(month);
  const loading = isFetching && !data;
  const byDate = new Map((data?.days ?? []).map((day) => [day.date, day]));
  const t = data?.totals;
  const traded = (data?.days ?? []).filter((day) => day.closedTrades > 0);
  const maxAbs = Math.max(0, ...traded.map((day) => Math.abs(day.netPnl)));
  const best = traded.length ? traded.reduce((a, b) => (b.netPnl > a.netPnl ? b : a)) : null;
  const worst = traded.length ? traded.reduce((a, b) => (b.netPnl < a.netPnl ? b : a)) : null;
  const thisMonth = today.slice(0, 7);
  const cells = monthGrid(month);
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const lastDay = cells.filter(Boolean).pop()!;
  const greenShare = t && t.tradingDays ? Math.min(100, Math.max(0, (t.greenDays / t.tradingDays) * 100)) : 0;

  const navBtnClass = `inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border p-0 transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
    dark
      ? "border-[#272c38] bg-[#090d16] text-slate-300 hover:border-[#363d4d] hover:text-white"
      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
  }`;

  return (
    <section
      className={`relative flex min-w-0 flex-col overflow-hidden rounded-[20px] border transition-colors ${
        dark ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_20px_48px_-20px_rgba(0,0,0,0.85)]" : "border-slate-300/80 bg-white shadow-sm"
      }`}
      aria-label="Report calendar"
    >
      <div className="h-[2.5px] w-full bg-gradient-to-r from-blue-500 via-emerald-500 to-blue-500" aria-hidden />

      {/* Header */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3.5 ${
          dark ? "border-[#272c38] bg-[#141820]" : "border-slate-200/85 bg-slate-50/75"
        }`}
      >
        <div className="flex items-center gap-2.5">
          <span
            className={`flex h-8 w-8 items-center justify-center rounded-xl border ${
              dark ? "border-blue-500/30 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-600"
            }`}
            aria-hidden
          >
            <CalendarCheck size={15} />
          </span>
          <div>
            <h2 className={`m-0 text-sm font-bold tracking-tight ${dark ? "text-slate-100" : "text-slate-900"}`}>{monthLabel(month)}</h2>
            <p className={`m-0 text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
              Click any trading day or weekly total to inspect its statement
            </p>
          </div>
          {isFetching && data && <span className={`text-[11px] ${dark ? "text-slate-500" : "text-slate-400"}`}>updating…</span>}
        </div>
        <div className="flex items-center gap-1.5">
          {month !== thisMonth && (
            <button
              type="button"
              className={`h-8 cursor-pointer rounded-xl border px-3 text-[11px] font-semibold transition-colors ${
                dark ? "border-[#272c38] bg-[#090d16] text-slate-300 hover:text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
              onClick={() => {
                onMonthChange(thisMonth);
                onSelectDay(today);
              }}
            >
              Today
            </button>
          )}
          <button type="button" className={navBtnClass} onClick={() => onMonthChange(shiftMonth(month, -1))} aria-label="Previous month">
            <ChevronLeft size={15} aria-hidden />
          </button>
          <button
            type="button"
            className={navBtnClass}
            onClick={() => onMonthChange(shiftMonth(month, 1))}
            disabled={month >= thisMonth}
            aria-label="Next month"
          >
            <ChevronRight size={15} aria-hidden />
          </button>
        </div>
      </div>

      {/* Month KPI summary strip */}
      <div className="grid grid-cols-2 gap-2.5 p-4 pb-3 lg:grid-cols-4">
        <Stat label="Month P&L" dark={dark} sub={t ? `${money(t.charges)} charges · gross ${signedMoney(t.grossPnl)}` : undefined}>
          <span className={t ? tone(t.netPnl, dark) : dark ? "text-slate-500" : "text-slate-400"}>{t ? signedMoney(t.netPnl) : "—"}</span>
        </Stat>
        <Stat label="Winning days" dark={dark} sub={t ? `${t.closedTrades} trades closed · ${t.entries} bought` : undefined}>
          <span className={dark ? "text-slate-100" : "text-slate-900"}>{t ? `${t.greenDays} of ${t.tradingDays}` : "—"}</span>
          {t && t.tradingDays > 0 && (
            <svg viewBox="0 0 100 5" preserveAspectRatio="none" className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full" aria-hidden>
              <rect x="0" y="0" width="100" height="5" rx="2.5" fill={dark ? "rgba(244, 63, 94, 0.35)" : "rgba(225, 29, 72, 0.25)"} />
              {greenShare > 0 && <rect x="0" y="0" width={greenShare} height="5" rx="2.5" fill={dark ? "#10b981" : "#059669"} />}
            </svg>
          )}
        </Stat>
        <Stat label="Best day" dark={dark} sub={best ? shortDate(best.date) : undefined}>
          <span className={`inline-flex items-center gap-1 ${best && best.netPnl > 0 ? (dark ? "text-emerald-400" : "text-emerald-600") : dark ? "text-slate-400" : "text-slate-500"}`}>
            {best && best.netPnl > 0 && <TrendingUp size={13} aria-hidden />}
            {best ? signedMoney(best.netPnl) : "—"}
          </span>
        </Stat>
        <Stat label="Worst day" dark={dark} sub={worst ? shortDate(worst.date) : undefined}>
          <span className={`inline-flex items-center gap-1 ${worst && worst.netPnl < 0 ? (dark ? "text-rose-400" : "text-rose-600") : dark ? "text-slate-400" : "text-slate-500"}`}>
            {worst && worst.netPnl < 0 && <TrendingDown size={13} aria-hidden />}
            {worst ? signedMoney(worst.netPnl) : "—"}
          </span>
        </Stat>
      </div>

      {/* Calendar Heatmap Grid */}
      <div className="px-3 pb-3 sm:px-4">
        <div className="grid grid-cols-7 gap-1 sm:grid-cols-[repeat(7,minmax(0,1fr))_5.2rem] sm:gap-1.5">
          {WEEKDAYS.map((day, i) => (
            <span
              key={day}
              className={`pb-1 text-center text-[10px] font-bold uppercase tracking-wider ${
                i >= 5 ? (dark ? "text-slate-600" : "text-slate-400") : dark ? "text-slate-400" : "text-slate-500"
              }`}
            >
              {day}
            </span>
          ))}
          <span className={`hidden pb-1 text-center text-[10px] font-bold uppercase tracking-wider sm:block ${dark ? "text-slate-400" : "text-slate-500"}`}>
            Week
          </span>

          {weeks.map((week, w) => {
            const dates = week.filter((d): d is string => d !== null);
            const weekDays = dates.map((d) => byDate.get(d)).filter((d): d is EodDayDto => !!d);
            const weekNet = weekDays.reduce((sum, d) => sum + d.netPnl, 0);
            const weekClosed = weekDays.reduce((sum, d) => sum + d.closedTrades, 0);
            const weekFrom = dates[0]!;
            const weekTo = dates[dates.length - 1]! > today ? today : dates[dates.length - 1]!;
            return [
              ...week.map((date, i) => {
                if (!date) return <span key={`${w}-${i}`} aria-hidden />;
                const day = byDate.get(date);
                const future = date > today;
                const weekend = i >= 5;
                const isToday = date === today;
                const isSelected = date === selected;
                const closed = !!day && day.closedTrades > 0;
                const ariaLbl = `${date}${closed ? `: ${signedMoney(day.netPnl)}, ${day.closedTrades} closed` : ""}${day?.entries ? `, ${day.entries} bought` : ""}`;
                const baseSurface = closed
                  ? heatCellClasses(day.netPnl, maxAbs, dark)
                  : weekend
                    ? dark
                      ? "border-[#272c38]/60 bg-[#080b12]"
                      : "border-slate-200/70 bg-slate-100/70"
                    : dark
                      ? "border-[#272c38]/80 bg-[#090d16]"
                      : "border-slate-200/90 bg-slate-50/75";

                return (
                  <button
                    key={date}
                    type="button"
                    disabled={future}
                    onClick={() => onSelectDay(date)}
                    aria-pressed={isSelected}
                    aria-label={ariaLbl}
                    className={[
                      "group relative flex min-h-[3.4rem] cursor-pointer flex-col justify-between rounded-xl border p-1.5 text-left transition sm:min-h-[4.4rem] sm:p-2",
                      "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-400",
                      baseSurface,
                      isSelected ? (dark ? "ring-2 ring-blue-400/80 border-blue-400" : "ring-2 ring-blue-500/50 border-blue-500") : "",
                      future ? "cursor-not-allowed border-dashed opacity-35" : "hover:-translate-y-0.5 hover:shadow-md",
                      loading ? "animate-pulse" : "",
                    ].join(" ")}
                  >
                    <span className="flex items-center justify-between gap-1">
                      <span
                        className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold ${
                          isToday
                            ? dark
                              ? "bg-blue-400 text-slate-950"
                              : "bg-blue-600 text-white"
                            : weekend
                              ? dark
                                ? "text-slate-600"
                                : "text-slate-400"
                              : dark
                                ? "text-slate-400"
                                : "text-slate-600"
                        }`}
                      >
                        {Number(date.slice(8))}
                      </span>
                      {closed && (
                        <span className="hidden items-center gap-0.5 text-[9.5px] font-bold sm:inline-flex" aria-hidden>
                          {day.wins > 0 && <span className={dark ? "text-emerald-400" : "text-emerald-600"}>{day.wins}▲</span>}
                          {day.losses > 0 && <span className={dark ? "text-rose-400" : "text-rose-600"}>{day.losses}▼</span>}
                        </span>
                      )}
                    </span>

                    {closed ? (
                      <span className={`whitespace-nowrap text-[10px] font-extrabold leading-tight tracking-tight tabular-nums sm:text-xs ${tone(day.netPnl, dark)}`}>
                        {compactMoney(day.netPnl)}
                      </span>
                    ) : day?.entries ? (
                      <span className={`text-[9.5px] leading-tight ${dark ? "text-slate-400" : "text-slate-500"}`}>{day.entries} bought</span>
                    ) : (
                      <span aria-hidden />
                    )}

                    {closed && (
                      <span className={`hidden text-[9.5px] leading-tight sm:block ${dark ? "text-slate-400" : "text-slate-500"}`}>
                        {day.closedTrades} closed{day.entries ? ` · ${day.entries} in` : ""}
                      </span>
                    )}

                    {closed && <DayCard date={date} day={day} align={i <= 1 ? "left" : i >= 5 ? "right" : "center"} dark={dark} />}
                  </button>
                );
              }),
              <button
                key={`week-${w}`}
                type="button"
                disabled={weekFrom > today}
                onClick={() => onSelectRange(weekFrom, weekTo, "WEEK")}
                aria-label={`Week of ${weekFrom}: ${signedMoney(weekNet)}, ${weekClosed} closed - open the week's report`}
                className={`hidden cursor-pointer flex-col items-end justify-center rounded-xl border border-dashed px-2.5 text-right transition disabled:cursor-not-allowed disabled:opacity-35 sm:flex ${
                  dark
                    ? "border-[#272c38] bg-[#090d16] hover:border-blue-500/50 hover:bg-blue-500/10"
                    : "border-slate-200 bg-slate-50/75 hover:border-blue-400 hover:bg-blue-50/70"
                }`}
              >
                <span className={`text-xs font-extrabold tabular-nums ${weekClosed ? tone(weekNet, dark) : dark ? "text-slate-600" : "text-slate-400"}`}>
                  {weekClosed ? compactMoney(weekNet) : "—"}
                </span>
                <span className={`text-[9.5px] ${dark ? "text-slate-500" : "text-slate-500"}`}>{weekClosed ? `${weekClosed} closed` : "no trades"}</span>
              </button>,
            ];
          })}
        </div>
        {isError && (
          <p className={`m-0 mt-2 text-xs ${dark ? "text-rose-400" : "text-rose-600"}`}>Couldn't load this month - try another month or refresh.</p>
        )}
      </div>

      {/* Legend + Whole Month Action */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-t px-5 py-3 text-[11px] ${
          dark ? "border-[#272c38] bg-[#0b101b] text-slate-400" : "border-slate-200/85 bg-slate-50/75 text-slate-500"
        }`}
      >
        <span className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            Loss
            <span className="inline-flex overflow-hidden rounded-sm" aria-hidden>
              <span className="h-2.5 w-3 bg-rose-500/60" />
              <span className="h-2.5 w-3 bg-rose-500/35" />
              <span className="h-2.5 w-3 bg-rose-500/15" />
              <span className="h-2.5 w-3 bg-emerald-500/15" />
              <span className="h-2.5 w-3 bg-emerald-500/35" />
              <span className="h-2.5 w-3 bg-emerald-500/60" />
            </span>
            Profit
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className={`inline-block h-2.5 w-2.5 rounded-full ${dark ? "bg-blue-400" : "bg-blue-600"}`} aria-hidden />
            Today
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className={`inline-block h-2.5 w-2.5 rounded border-2 ${dark ? "border-blue-400" : "border-blue-500"}`} aria-hidden />
            Selected
          </span>
        </span>
        <button
          type="button"
          className={`h-8 cursor-pointer rounded-xl border px-3 text-[11px] font-bold transition-colors ${
            dark
              ? "border-blue-500/40 bg-blue-500/15 text-blue-400 hover:bg-blue-500/25"
              : "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
          }`}
          onClick={() => onSelectRange(`${month}-01`, lastDay > today ? today : lastDay, "MONTH")}
        >
          Whole month report
        </button>
      </div>
    </section>
  );
}
