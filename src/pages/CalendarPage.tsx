import { useId, useMemo, useState, type ReactNode } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  Filter,
  Globe2,
  Landmark,
  Layers,
  LayoutGrid,
  Radio,
  Search,
  ShieldAlert,
  Table2,
  TrendingUp,
  X,
  Zap,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useGetUpcomingMarketEventsQuery } from "../api/marketEventApi";
import type { MarketEventCategory, MarketEventDto } from "../api/types";
import { useAppTheme } from "../features/theme/ThemeProvider";

/* ── Constants & Formatters ─────────────────────────────────────────── */
const CATEGORY_LABELS: Record<MarketEventCategory, string> = {
  RBI_POLICY: "RBI Policy",
  UNION_BUDGET: "Union Budget",
  INFLATION_DATA: "Inflation Data",
  GDP: "GDP",
  IIP: "IIP",
  ELECTIONS: "Elections",
  GOVERNMENT_ANNOUNCEMENT: "Govt Announcement",
  SEBI_ANNOUNCEMENT: "SEBI Update",
  EXCHANGE_OPERATIONAL: "Exchange Ops",
  CORPORATE_RESULTS: "Corporate Results",
  US_FED: "US Federal Reserve",
  US_CPI: "US CPI",
  US_EMPLOYMENT: "US Employment",
  CRUDE_OIL: "Crude Oil",
  GEOPOLITICAL: "Geopolitical",
  CENTRAL_BANK_OTHER: "Central Bank",
  OTHER: "Macro Release",
};

type RiskFilter = "ALL" | "HIGH" | "MEDIUM" | "LOW";
type ViewMode = "timeline" | "table";
type HorizonDays = 7 | 14 | 30 | 60;

const RISK_PRIORITY: Record<MarketEventDto["riskLevel"], number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };

const label = (value: string) =>
  value
    .split("_")
    .map((w) => (w ? w[0] + w.slice(1).toLowerCase() : ""))
    .join(" ");

function dateKeyIst(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
}

function relativeDayLabel(dateKey: string): string {
  const todayKey = dateKeyIst(new Date().toISOString());
  const todayMs = Date.parse(`${todayKey}T00:00:00Z`);
  const targetMs = Date.parse(`${dateKey}T00:00:00Z`);
  if (Number.isNaN(todayMs) || Number.isNaN(targetMs)) return dateKey;
  const diffDays = Math.round((targetMs - todayMs) / 86_400_000);
  if (diffDays <= 0) return "Today";
  if (diffDays === 1) return "Tomorrow";
  if (diffDays <= 7) return `In ${diffDays} days`;
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", weekday: "short", timeZone: "UTC" }).format(
    new Date(`${dateKey}T00:00:00Z`),
  );
}

function formatDateHeading(dateKey: string): string {
  const d = new Date(`${dateKey}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateKey;
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}

function formatDateRange(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const opts: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short", timeZone: "Asia/Kolkata" };
  const s = start.toLocaleDateString("en-IN", opts);
  const e = end.toLocaleDateString("en-IN", opts);
  return s === e ? s : `${s} – ${e}`;
}

function dayParts(iso: string): { day: string; month: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { day: "--", month: "---" };
  return {
    day: new Intl.DateTimeFormat("en-IN", { day: "2-digit", timeZone: "Asia/Kolkata" }).format(d),
    month: new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "Asia/Kolkata" }).format(d).toUpperCase(),
  };
}

interface ParsedEventMeta {
  sourceName: string | null;
  sourceUrl: string | null;
  measuredImpact: string | null;
  multiplier: string | null;
  cleanNotes: string | null;
}

/** Extracts source & measured historical NIFTY move stats from auto-imported calendar descriptions. */
function parseEventDescription(raw: string | null): ParsedEventMeta {
  if (!raw) return { sourceName: null, sourceUrl: null, measuredImpact: null, multiplier: null, cleanNotes: null };
  let text = raw.replace(/^Automatically imported from the public economic calendar\.\s*/i, "").trim();

  let sourceName: string | null = null;
  let sourceUrl: string | null = null;
  const sourceMatch = text.match(/Source:\s*([^(.]+?)(?:\s*\((https?:\/\/[^)]+)\))?\.\s*/i);
  if (sourceMatch) {
    sourceName = sourceMatch[1].trim();
    sourceUrl = sourceMatch[2]?.trim() ?? null;
    text = text.replace(sourceMatch[0], "").trim();
  }

  let measuredImpact: string | null = null;
  let multiplier: string | null = null;
  const impactMatch = text.match(/Measured impact:\s*([^·]+?)(?:\s*·\s*(?:HIGH|MEDIUM|LOW))?\.?$/i);
  if (impactMatch) {
    measuredImpact = impactMatch[1].trim();
    const multMatch = measuredImpact.match(/\(([\d.]+x)(?:,[^)]*)?\)/i);
    multiplier = multMatch ? multMatch[1] : null;
    text = text.replace(impactMatch[0], "").trim();
  }

  return {
    sourceName,
    sourceUrl,
    measuredImpact,
    multiplier,
    cleanNotes: text.length > 0 ? text : null,
  };
}

function categoryIcon(cat: MarketEventCategory) {
  if (cat === "RBI_POLICY" || cat === "CENTRAL_BANK_OTHER" || cat === "US_FED") return Landmark;
  if (cat === "US_CPI" || cat === "US_EMPLOYMENT" || cat === "GEOPOLITICAL" || cat === "CRUDE_OIL") return Globe2;
  if (cat === "CORPORATE_RESULTS") return TrendingUp;
  return CalendarClock;
}

/* ── Signature Dashboard Zone Header ────────────────────────────────── */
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
    <div className="calendar-section-header mb-2.5 flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="h-3.5 w-1 shrink-0 rounded-full bg-[#2962ff]" aria-hidden />
        <h2 className={`m-0 shrink-0 text-[0.68rem] font-extrabold uppercase tracking-[0.16em] ${dark ? "text-slate-300" : "text-slate-600"}`}>
          {children}
        </h2>
        <span
          className={`hidden h-px flex-1 sm:block ${
            dark ? "bg-gradient-to-r from-[#272c38] to-transparent" : "bg-gradient-to-r from-slate-200 to-transparent"
          }`}
          aria-hidden
        />
      </div>
      {aside && <div className="shrink-0">{aside}</div>}
    </div>
  );
}

/* ── Semicircle Event Risk Pressure Gauge (Sticky Rail) ─────────────── */
function EventRiskGauge({
  highCount,
  medCount,
  lowCount,
  dark,
}: {
  highCount: number;
  medCount: number;
  lowCount: number;
  dark: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const total = Math.max(1, highCount + medCount + lowCount);
  const weightedRisk = (highCount * 1 + medCount * 0.45) / total;
  const angleDeg = Math.round((Math.min(1, weightedRisk * 1.4) - 0.5) * 136);
  const moodLabel = highCount > 0 ? "Elevated Catalyst Risk" : medCount > 0 ? "Moderate Watch" : "Quiet Macro Tape";
  const moodColor = highCount > 0 ? (dark ? "text-rose-400" : "text-rose-700") : medCount > 0 ? (dark ? "text-amber-400" : "text-amber-700") : dark ? "text-emerald-400" : "text-emerald-700";

  return (
    <div
      className={`overflow-hidden rounded-2xl border p-4 shadow-sm ${
        dark ? "border-[#272c38]/90 bg-[#171b24]" : "border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)]"
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className={`inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] ${dark ? "text-blue-400" : "text-blue-700"}`}>
          <Activity size={12} aria-hidden /> Macro Event Pressure
        </span>
        <span className={`text-[10.5px] font-bold tabular-nums ${dark ? "text-slate-400" : "text-slate-600"}`}>
          {highCount + medCount + lowCount} events
        </span>
      </div>

      <div className={`rounded-xl border px-3 py-2.5 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-300/85 bg-[#f4f7fc]"}`}>
        <svg viewBox="0 0 220 112" className="mx-auto block w-full max-w-[200px] overflow-visible" aria-hidden>
          <defs>
            <linearGradient id={`${uid}-evt`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10b981" />
              <stop offset="50%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#ef4444" />
            </linearGradient>
          </defs>
          <path
            d="M 28 94 A 82 82 0 0 1 192 94"
            fill="none"
            stroke="currentColor"
            className={dark ? "text-slate-800" : "text-slate-200"}
            strokeWidth="11"
            strokeLinecap="round"
          />
          <path d="M 28 94 A 82 82 0 0 1 192 94" fill="none" stroke={`url(#${uid}-evt)`} strokeWidth="11" strokeLinecap="round" opacity="0.92" />
          <text x="26" y="108" fontSize="8.5" fontWeight="700" fill="#10b981" textAnchor="middle">
            Calm
          </text>
          <text x="110" y="9" fontSize="8.5" fontWeight="700" fill="#f59e0b" textAnchor="middle">
            Watch
          </text>
          <text x="194" y="108" fontSize="8.5" fontWeight="700" fill="#ef4444" textAnchor="middle">
            Volatile
          </text>
          <g transform={`translate(110 94) rotate(${angleDeg})`}>
            <line x1="0" y1="0" x2="0" y2="-62" stroke="currentColor" className={dark ? "text-slate-100" : "text-slate-900"} strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="0" cy="-62" r="3" fill="#2962ff" />
          </g>
          <circle cx="110" cy="94" r="6" className={dark ? "fill-[#12151c] stroke-slate-100" : "fill-white stroke-slate-900"} strokeWidth="2" />
        </svg>

        <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
          <strong className={`uppercase tracking-wider ${moodColor}`}>{moodLabel}</strong>
          <span className={`font-semibold tabular-nums ${dark ? "text-slate-400" : "text-slate-600"}`}>{highCount} high-risk</span>
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center tabular-nums">
          <div className={`rounded-lg border px-1.5 py-1.5 ${dark ? "border-rose-500/25 bg-rose-500/10" : "border-rose-300 bg-rose-50"}`}>
            <span className={`block text-[9px] font-bold uppercase tracking-wider ${dark ? "text-rose-400" : "text-rose-700"}`}>High</span>
            <strong className={`text-xs font-extrabold ${dark ? "text-white" : "text-slate-900"}`}>{highCount}</strong>
          </div>
          <div className={`rounded-lg border px-1.5 py-1.5 ${dark ? "border-amber-500/25 bg-amber-500/10" : "border-amber-200 bg-amber-50"}`}>
            <span className="block text-[9px] font-bold uppercase tracking-wider text-amber-400">Medium</span>
            <strong className={`text-xs font-extrabold ${dark ? "text-white" : "text-slate-900"}`}>{medCount}</strong>
          </div>
          <div className={`rounded-lg border px-1.5 py-1.5 ${dark ? "border-blue-500/25 bg-blue-500/10" : "border-blue-200 bg-blue-50"}`}>
            <span className="block text-[9px] font-bold uppercase tracking-wider text-blue-400">Low</span>
            <strong className={`text-xs font-extrabold ${dark ? "text-white" : "text-slate-900"}`}>{lowCount}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Main Calendar Page ─────────────────────────────────────────────── */
export function CalendarPage() {
  const { dark } = useAppTheme();
  const [days, setDays] = useState<HorizonDays>(30);
  const [riskFilter, setRiskFilter] = useState<RiskFilter>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [marketFilter, setMarketFilter] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("timeline");

  const { data: events, isLoading, error } = useGetUpcomingMarketEventsQuery({ days });

  const todayIst = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Kolkata",
  })
    .format(new Date())
    .toUpperCase();

  const summary = useMemo(() => {
    const list = events ?? [];
    const todayKey = dateKeyIst(new Date().toISOString());
    const highCount = list.filter((e) => e.riskLevel === "HIGH").length;
    const medCount = list.filter((e) => e.riskLevel === "MEDIUM").length;
    const lowCount = list.filter((e) => e.riskLevel === "LOW").length;
    const todayEvents = list.filter((e) => dateKeyIst(e.startDate) <= todayKey && dateKeyIst(e.endDate) >= todayKey);

    const prioritySpotlight = [...list]
      .sort((a, b) => RISK_PRIORITY[a.riskLevel] - RISK_PRIORITY[b.riskLevel] || Date.parse(a.startDate) - Date.parse(b.startDate))
      .slice(0, 3);

    const categoryCounts = new Map<string, number>();
    const marketCounts = new Map<string, number>();
    for (const ev of list) {
      categoryCounts.set(ev.category, (categoryCounts.get(ev.category) ?? 0) + 1);
      for (const m of ev.marketsAffected) {
        marketCounts.set(m, (marketCounts.get(m) ?? 0) + 1);
      }
    }

    const categories = [...categoryCounts.entries()].sort((a, b) => b[1] - a[1]);
    const markets = [...marketCounts.entries()].sort((a, b) => b[1] - a[1]);

    return {
      total: list.length,
      highCount,
      medCount,
      lowCount,
      todayCount: todayEvents.length,
      prioritySpotlight,
      categories,
      markets,
    };
  }, [events]);

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (events ?? [])
      .filter((e) => {
        if (riskFilter !== "ALL" && e.riskLevel !== riskFilter) return false;
        if (categoryFilter !== "ALL" && e.category !== categoryFilter) return false;
        if (marketFilter && !e.marketsAffected.includes(marketFilter)) return false;
        if (q) {
          const hay = `${e.name} ${CATEGORY_LABELS[e.category] ?? e.category} ${e.marketsAffected.join(" ")} ${e.description ?? ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => Date.parse(a.startDate) - Date.parse(b.startDate) || RISK_PRIORITY[a.riskLevel] - RISK_PRIORITY[b.riskLevel]);
  }, [events, riskFilter, categoryFilter, marketFilter, search]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, MarketEventDto[]>();
    for (const ev of filteredEvents) {
      const k = dateKeyIst(ev.startDate);
      const arr = map.get(k) ?? [];
      arr.push(ev);
      map.set(k, arr);
    }
    return [...map.entries()];
  }, [filteredEvents]);

  const jumpTo = (id: string) => {
    window.requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const cardSurface = dark
    ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_14px_30px_-16px_rgba(0,0,0,0.85)]"
    : "border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)]";

  return (
    <div
      data-dashboard-themed="true"
      className={`calendar-page min-h-[calc(100vh-40px)] flex flex-col justify-between transition-colors ${
        dark ? "bg-[#0f1115] text-slate-100" : "bg-[#eaeff7] text-slate-900"
      }`}
    >
      <div>
        {/* ── ZONE 0: FULL-BLEED TELEMETRY STATUS RIBBON ───────────────── */}
        <div
          className={`border-b px-4 py-2 text-[0.68rem] font-medium sm:px-6 ${
            dark ? "border-[#272c38]/80 bg-[#141820] text-slate-400" : "border-slate-300/90 bg-white text-slate-700 shadow-[0_1px_4px_rgba(15,23,42,0.04)]"
          }`}
        >
          <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <span className={`inline-flex items-center gap-1.5 font-bold uppercase tracking-wider ${dark ? "text-blue-400" : "text-blue-700"}`}>
                <Radio size={11} className="animate-pulse" aria-hidden />
                Macro &amp; Volatility Event Feed
              </span>
              <span className="opacity-35" aria-hidden>|</span>
              <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-[0.12em]">
                <Clock size={11} className={dark ? "text-blue-400" : "text-blue-700"} aria-hidden />
                {todayIst}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {summary.highCount > 0 ? (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.6rem] font-extrabold uppercase tracking-wider ${
                    dark ? "border-rose-500/40 bg-rose-500/15 text-rose-300" : "border-rose-200 bg-rose-50 text-rose-700"
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-400" aria-hidden />
                  {summary.highCount} High-Impact Upcoming
                </span>
              ) : (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.6rem] font-extrabold uppercase tracking-wider ${
                    dark ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300" : "border-emerald-200 bg-emerald-50 text-emerald-700"
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden />
                  Low Event Risk
                </span>
              )}
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[0.6rem] font-bold uppercase tracking-wider ${
                  dark ? "border-[#363d4d] bg-[#12151c] text-slate-300" : "border-slate-200 bg-slate-50 text-slate-600"
                }`}
              >
                Horizon {days}D
              </span>
            </div>
          </div>
        </div>

        <div className="calendar-page-content page flex flex-col gap-5 pt-4 pb-10">
          {/* ── ZONE 1: COMMAND HEADER & HORIZON SWITCHER ──────────────── */}
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0 max-w-2xl">
              <div className={`inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] ${dark ? "text-blue-400" : "text-blue-700"}`}>
                <Calendar size={12} aria-hidden />
                Catalyst &amp; Option Premium Schedule
              </div>
              <h1 className={`m-0 mt-1 text-xl font-extrabold tracking-tight sm:text-[1.75rem] ${dark ? "text-white" : "text-slate-950"}`}>
                Market Event Calendar
              </h1>
              <p className={`m-0 mt-1 text-xs leading-relaxed sm:text-[0.82rem] ${dark ? "text-slate-400" : "text-slate-600"}`}>
                Scheduled Indian and global macro releases with measured NIFTY historical volatility multipliers.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                className={`inline-flex items-center rounded-xl border p-0.5 ${
                  dark ? "border-[#272c38] bg-[#141820]" : "border-slate-200 bg-white shadow-sm"
                }`}
                role="group"
                aria-label="Calendar lookahead horizon"
              >
                {([7, 14, 30, 60] as const).map((d) => {
                  const active = days === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDays(d)}
                      className={`cursor-pointer rounded-lg border-0 px-3 py-1.5 text-xs font-extrabold transition-colors ${
                        active
                          ? "bg-[#2962ff] text-white"
                          : dark
                            ? "bg-transparent text-slate-400 hover:bg-[#171b24] hover:text-slate-100"
                            : "bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                      }`}
                    >
                      {d}D
                    </button>
                  );
                })}
              </div>

              <Link
                to="/radar"
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold no-underline transition-colors ${
                  dark
                    ? "border-[#272c38] bg-[#171b24] text-slate-200 hover:border-blue-500/50"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 shadow-sm"
                }`}
              >
                Options &amp; Futures Radar <ArrowRight size={12} aria-hidden />
              </Link>
            </div>
          </header>

          {/* ── ZONE 1A: FIRST-LOOK CATALYST SPOTLIGHT BANNER ────────────── */}
          {summary.prioritySpotlight.length > 0 && (
            <section
              aria-label="Key upcoming market catalysts"
              className={`overflow-hidden rounded-[20px] border border-l-[4px] p-4 ${
                summary.highCount > 0
                  ? dark
                    ? "border-[#272c38] border-l-rose-500 bg-[#171b24]"
                    : "border-rose-200 border-l-rose-500 bg-rose-50/60"
                  : dark
                    ? "border-[#272c38] border-l-amber-500 bg-[#171b24]"
                    : "border-amber-200 border-l-amber-500 bg-amber-50/60"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                        summary.highCount > 0
                          ? dark
                            ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                            : "border-rose-300 bg-rose-100 text-rose-800"
                          : dark
                            ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                            : "border-amber-300 bg-amber-100 text-amber-800"
                      }`}
                    >
                      <Zap size={11} aria-hidden />
                      {summary.highCount > 0 ? "Key Volatility Watch" : "Next Scheduled Catalysts"}
                    </span>
                    {summary.todayCount > 0 && (
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${
                          dark ? "border-blue-500/40 bg-blue-500/15 text-blue-300" : "border-blue-200 bg-blue-50 text-blue-700"
                        }`}
                      >
                        {summary.todayCount} Happening Today
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 grid grid-cols-1 gap-2 md:grid-cols-3">
                    {summary.prioritySpotlight.map((ev) => {
                      const parsed = parseEventDescription(ev.description);
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => jumpTo(`event-date-${dateKeyIst(ev.startDate)}`)}
                          className={`flex cursor-pointer flex-col justify-between rounded-xl border p-2.5 text-left transition-colors ${
                            dark
                              ? "border-[#272c38] bg-[#12151c] hover:border-blue-500/50"
                              : "border-slate-200 bg-white hover:border-blue-300"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[9.5px] font-extrabold uppercase ${
                                ev.riskLevel === "HIGH"
                                  ? dark
                                    ? "bg-rose-500/20 text-rose-400"
                                    : "bg-rose-100 text-rose-800"
                                  : ev.riskLevel === "MEDIUM"
                                    ? dark
                                      ? "bg-amber-500/20 text-amber-400"
                                      : "bg-amber-100 text-amber-800"
                                    : dark
                                      ? "bg-blue-500/20 text-blue-400"
                                      : "bg-blue-100 text-blue-800"
                              }`}
                            >
                              {ev.riskLevel}
                            </span>
                            <span className={`text-[10.5px] font-bold tabular-nums ${dark ? "text-slate-400" : "text-slate-600"}`}>
                              {formatDateRange(ev.startDate, ev.endDate)}
                            </span>
                          </div>
                          <strong className={`mt-1.5 line-clamp-1 text-xs font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
                            {ev.name}
                          </strong>
                          <span className={`mt-0.5 line-clamp-1 text-[10.5px] ${dark ? "text-slate-400" : "text-slate-600"}`}>
                            {parsed.multiplier ? `Historical NIFTY impact: ${parsed.multiplier}` : CATEGORY_LABELS[ev.category] ?? label(ev.category)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* ── ZONE 1B: 4-CARD INTERACTIVE KPI TELEMETRY STRIP ──────────── */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
            <button
              type="button"
              onClick={() => setRiskFilter("ALL")}
              className={`group flex cursor-pointer flex-col justify-between rounded-[16px] border border-l-[3px] border-l-[#2962ff] p-4 text-left transition-all hover:-translate-y-0.5 ${cardSurface} ${
                riskFilter === "ALL" ? "ring-1 ring-[#2962ff]/40" : ""
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-600"}`}>
                  <CalendarClock size={12} className={dark ? "text-blue-400" : "text-blue-700"} aria-hidden /> Scheduled ({days}D)
                </span>
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold tabular-nums ${dark ? "border-blue-500/35 bg-blue-500/10 text-blue-400" : "border-blue-300 bg-blue-50 text-blue-800"}`}>
                  {summary.todayCount} today
                </span>
              </div>
              <strong className={`mt-2.5 block text-2xl font-extrabold tracking-tight tabular-nums ${dark ? "text-white" : "text-slate-950"}`}>
                {summary.total}
              </strong>
              <span className={`mt-1 block text-[11px] ${dark ? "text-slate-400" : "text-slate-600"}`}>
                {groupedByDate.length} active release date{groupedByDate.length === 1 ? "" : "s"} shown
              </span>
            </button>

            <button
              type="button"
              onClick={() => setRiskFilter((r) => (r === "HIGH" ? "ALL" : "HIGH"))}
              className={`group flex cursor-pointer flex-col justify-between rounded-[16px] border border-l-[3px] border-l-rose-500 p-4 text-left transition-all hover:-translate-y-0.5 ${cardSurface} ${
                riskFilter === "HIGH" ? "ring-1 ring-rose-500/50" : ""
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-600"}`}>
                  <ShieldAlert size={12} className={dark ? "text-rose-400" : "text-rose-700"} aria-hidden /> High Risk
                </span>
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${dark ? "border-rose-500/35 bg-rose-500/10 text-rose-300" : "border-rose-300 bg-rose-50 text-rose-800"}`}>
                  IV Spike Watch
                </span>
              </div>
              <strong className={`mt-2.5 block text-2xl font-extrabold tracking-tight tabular-nums ${dark ? "text-rose-400" : "text-rose-700"}`}>
                {summary.highCount}
              </strong>
              <span className={`mt-1 flex w-full items-center justify-between text-[11px] ${dark ? "text-slate-400" : "text-slate-600"}`}>
                <span>Major policy &amp; macro releases</span>
                <span className={`font-bold opacity-0 transition-opacity group-hover:opacity-100 ${dark ? "text-rose-400" : "text-rose-700"}`}>Filter →</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setRiskFilter((r) => (r === "MEDIUM" ? "ALL" : "MEDIUM"))}
              className={`group flex cursor-pointer flex-col justify-between rounded-[16px] border border-l-[3px] border-l-amber-500 p-4 text-left transition-all hover:-translate-y-0.5 ${cardSurface} ${
                riskFilter === "MEDIUM" ? "ring-1 ring-amber-500/50" : ""
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-600"}`}>
                  <AlertTriangle size={12} className={dark ? "text-amber-400" : "text-amber-700"} aria-hidden /> Medium Impact
                </span>
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${dark ? "border-amber-500/35 bg-amber-500/10 text-amber-300" : "border-amber-300 bg-amber-50 text-amber-800"}`}>
                  Watchlist
                </span>
              </div>
              <strong className={`mt-2.5 block text-2xl font-extrabold tracking-tight tabular-nums ${dark ? "text-amber-400" : "text-amber-700"}`}>
                {summary.medCount}
              </strong>
              <span className={`mt-1 flex w-full items-center justify-between text-[11px] ${dark ? "text-slate-400" : "text-slate-600"}`}>
                <span>Sectoral &amp; trade balance data</span>
                <span className={`font-bold opacity-0 transition-opacity group-hover:opacity-100 ${dark ? "text-amber-400" : "text-amber-700"}`}>Filter →</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setRiskFilter((r) => (r === "LOW" ? "ALL" : "LOW"))}
              className={`group flex cursor-pointer flex-col justify-between rounded-[16px] border border-l-[3px] border-l-emerald-500 p-4 text-left transition-all hover:-translate-y-0.5 ${cardSurface} ${
                riskFilter === "LOW" ? "ring-1 ring-emerald-500/50" : ""
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-600"}`}>
                  <CheckCircle2 size={12} className={dark ? "text-emerald-400" : "text-emerald-700"} aria-hidden /> Low / Routine
                </span>
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${dark ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300" : "border-emerald-300 bg-emerald-50 text-emerald-800"}`}>
                  Baseline
                </span>
              </div>
              <strong className={`mt-2.5 block text-2xl font-extrabold tracking-tight tabular-nums ${dark ? "text-emerald-400" : "text-emerald-700"}`}>
                {summary.lowCount}
              </strong>
              <span className={`mt-1 flex w-full items-center justify-between text-[11px] ${dark ? "text-slate-400" : "text-slate-600"}`}>
                <span>Normal-range statistical releases</span>
                <span className={`font-bold opacity-0 transition-opacity group-hover:opacity-100 ${dark ? "text-emerald-400" : "text-emerald-700"}`}>Filter →</span>
              </span>
            </button>
          </div>

          {/* ── ZONE 2: SEARCH, FILTERS & VIEW SWITCHER STRIP ────────────── */}
          <div
            className={`calendar-controls flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 ${
              dark ? "border-[#272c38]/90 bg-[#171b24]" : "border-slate-300/80 bg-white shadow-sm"
            }`}
          >
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative min-w-[210px] flex-1 sm:max-w-[290px]">
                <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search event, RBI, NIFTY, MOSPI…"
                  aria-label="Search market events"
                  className={`w-full rounded-xl border py-1.5 pr-3 pl-8 text-xs outline-none transition-colors ${
                    dark
                      ? "border-[#272c38] bg-[#12151c] text-slate-100 placeholder:text-slate-500 focus:border-blue-500"
                      : "border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:border-blue-500"
                  }`}
                />
              </div>

              {/* Risk Level Pills */}
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    ["ALL", "All"],
                    ["HIGH", "High"],
                    ["MEDIUM", "Medium"],
                    ["LOW", "Low"],
                  ] as const
                ).map(([code, txt]) => {
                  const active = riskFilter === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setRiskFilter(code)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                        active
                          ? "border-blue-500 bg-blue-500/15 text-blue-400"
                          : dark
                            ? "border-[#272c38] bg-[#12151c] text-slate-400 hover:text-slate-200"
                            : "border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {txt}
                    </button>
                  );
                })}
              </div>

              {/* Category Select */}
              <div className="flex items-center gap-1.5">
                <Filter size={12} className="text-slate-400" aria-hidden />
                <select
                  aria-label="Filter by event category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className={`rounded-xl border !py-1 px-2.5 text-[11px] font-bold outline-none ${
                    dark ? "border-[#272c38] bg-[#12151c] text-slate-200" : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  <option value="ALL">All Categories</option>
                  {summary.categories.map(([cat, cnt]) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_LABELS[cat as MarketEventCategory] ?? label(cat)} ({cnt})
                    </option>
                  ))}
                </select>
              </div>

              {(riskFilter !== "ALL" || categoryFilter !== "ALL" || marketFilter || search) && (
                <button
                  type="button"
                  onClick={() => {
                    setRiskFilter("ALL");
                    setCategoryFilter("ALL");
                    setMarketFilter(null);
                    setSearch("");
                  }}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[10.5px] font-bold ${
                    dark ? "border-[#363d4d] bg-[#12151c] text-slate-300" : "border-slate-200 bg-slate-100 text-slate-700"
                  }`}
                >
                  Reset <X size={11} />
                </button>
              )}
            </div>

            {/* View Mode Toggle: Timeline vs Table */}
            <div
              className={`inline-flex items-center rounded-xl border p-0.5 ${
                dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-slate-50"
              }`}
            >
              <button
                type="button"
                onClick={() => setViewMode("timeline")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-0 px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  viewMode === "timeline"
                    ? "bg-[#2962ff] text-white"
                    : dark
                      ? "bg-transparent text-slate-400 hover:text-slate-200"
                      : "bg-transparent text-slate-600 hover:text-slate-900"
                }`}
              >
                <LayoutGrid size={12} aria-hidden /> Timeline
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-0 px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  viewMode === "table"
                    ? "bg-[#2962ff] text-white"
                    : dark
                      ? "bg-transparent text-slate-400 hover:text-slate-200"
                      : "bg-transparent text-slate-600 hover:text-slate-900"
                }`}
              >
                <Table2 size={12} aria-hidden /> Table
              </button>
            </div>
          </div>

          {/* ── ZONE 3: 2-COLUMN COCKPIT (EVENT STREAM + 340PX RAIL) ────── */}
          <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
            {/* Left Feed Area */}
            <div className="min-w-0">
              <SectionHeader
                dark={dark}
                aside={
                  <span className={`text-[11px] font-bold tabular-nums ${dark ? "text-slate-400" : "text-slate-600"}`}>
                    Showing {filteredEvents.length} of {summary.total} events
                  </span>
                }
              >
                Scheduled Release Feed
              </SectionHeader>

              {isLoading && (
                <div className={`rounded-[20px] border p-8 text-center text-xs ${dark ? "text-slate-400" : "text-slate-600"} ${cardSurface}`}>
                  Loading scheduled macro &amp; market events…
                </div>
              )}

              {error && (
                <div className={`rounded-[20px] border p-6 text-center text-xs font-semibold ${dark ? "border-rose-500/35 bg-rose-500/10 text-rose-300" : "border-rose-300 bg-rose-50 text-rose-800"}`}>
                  Couldn&apos;t load the event calendar right now.
                </div>
              )}

              {!isLoading && !error && filteredEvents.length === 0 && (
                <div className={`rounded-[20px] border border-dashed p-10 text-center text-xs ${dark ? "text-slate-400" : "text-slate-600"} ${cardSurface}`}>
                  {summary.total === 0
                    ? `No synchronized or administrator-entered events are scheduled in the next ${days} days.`
                    : "No market events match your active filters. Try clearing filters or expanding the day horizon."}
                </div>
              )}

              {!isLoading && !error && filteredEvents.length > 0 && viewMode === "timeline" && (
                <div className="flex flex-col gap-5">
                  {groupedByDate.map(([dateKey, dayEvents]) => {
                    const rel = relativeDayLabel(dateKey);
                    const hasHigh = dayEvents.some((e) => e.riskLevel === "HIGH");
                    return (
                      <section key={dateKey} id={`event-date-${dateKey}`} className="scroll-mt-14">
                        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-lg border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                                rel === "Today"
                                  ? dark
                                    ? "border-blue-500/45 bg-blue-500/15 text-blue-400"
                                    : "border-blue-300 bg-blue-50 text-blue-800"
                                  : dark
                                    ? "border-[#272c38] bg-[#141820] text-slate-300"
                                    : "border-slate-300 bg-white text-slate-800"
                              }`}
                            >
                              {rel}
                            </span>
                            <h3 className={`m-0 text-xs font-extrabold ${dark ? "text-slate-200" : "text-slate-800"}`}>
                              {formatDateHeading(dateKey)}
                            </h3>
                          </div>
                          <span className={`text-[10.5px] font-bold tabular-nums ${hasHigh ? (dark ? "text-rose-400" : "text-rose-700") : dark ? "text-slate-400" : "text-slate-600"}`}>
                            {dayEvents.length} release{dayEvents.length === 1 ? "" : "s"}
                          </span>
                        </div>

                        <div className="flex flex-col gap-3">
                          {dayEvents.map((event) => {
                            const parsed = parseEventDescription(event.description);
                            const parts = dayParts(event.startDate);
                            const CatIcon = categoryIcon(event.category);
                            const stripe =
                              event.riskLevel === "HIGH"
                                ? "border-l-[4px] border-l-rose-500"
                                : event.riskLevel === "MEDIUM"
                                  ? "border-l-[4px] border-l-amber-500"
                                  : "border-l-[4px] border-l-[#2962ff]";

                            return (
                              <article
                                key={event.id}
                                className={`overflow-hidden rounded-[18px] border p-4 transition-colors ${stripe} ${cardSurface} hover:border-blue-500/40`}
                              >
                                <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                                  {/* Left Date Block */}
                                  <div
                                    className={`flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl border text-center ${
                                      dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-slate-50"
                                    }`}
                                  >
                                    <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-blue-400">{parts.month}</span>
                                    <strong className={`text-lg leading-tight font-extrabold tabular-nums ${dark ? "text-white" : "text-slate-950"}`}>
                                      {parts.day}
                                    </strong>
                                  </div>

                                  {/* Main Content */}
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <CatIcon size={14} className="shrink-0 text-blue-400" aria-hidden />
                                          <h4 className={`m-0 text-sm font-extrabold tracking-tight ${dark ? "text-white" : "text-slate-950"}`}>
                                            {event.name}
                                          </h4>
                                        </div>
                                        <div className={`mt-1 flex flex-wrap items-center gap-2 text-[11px] ${dark ? "text-slate-400" : "text-slate-600"}`}>
                                          <span className={`font-semibold ${dark ? "text-slate-300" : "text-slate-800"}`}>{formatDateRange(event.startDate, event.endDate)}</span>
                                          <span>·</span>
                                          <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${dark ? "border-[#272c38] bg-[#12151c] text-slate-300" : "border-slate-300 bg-[#f4f7fc] text-slate-800"}`}>
                                            {CATEGORY_LABELS[event.category] ?? label(event.category)}
                                          </span>
                                          {parsed.sourceName && (
                                            <>
                                              <span>·</span>
                                              {parsed.sourceUrl ? (
                                                <a
                                                  href={parsed.sourceUrl}
                                                  target="_blank"
                                                  rel="noreferrer"
                                                  className={`inline-flex items-center gap-1 font-semibold no-underline hover:underline ${dark ? "text-blue-400" : "text-blue-700"}`}
                                                >
                                                  {parsed.sourceName} <ExternalLink size={10} />
                                                </a>
                                              ) : (
                                                <span>{parsed.sourceName}</span>
                                              )}
                                            </>
                                          )}
                                        </div>
                                      </div>

                                      <div className="flex shrink-0 items-center gap-1.5">
                                        {parsed.multiplier && (
                                          <span
                                            className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold tabular-nums ${
                                              dark ? "border-blue-500/35 bg-blue-500/15 text-blue-300" : "border-blue-200 bg-blue-50 text-blue-700"
                                            }`}
                                          >
                                            {parsed.multiplier} move
                                          </span>
                                        )}
                                        <span
                                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                                            event.riskLevel === "HIGH"
                                              ? dark
                                                ? "border-rose-500/45 bg-rose-500/15 text-rose-300"
                                                : "border-rose-200 bg-rose-50 text-rose-700"
                                              : event.riskLevel === "MEDIUM"
                                                ? dark
                                                  ? "border-amber-500/45 bg-amber-500/15 text-amber-300"
                                                  : "border-amber-200 bg-amber-50 text-amber-800"
                                                : dark
                                                  ? "border-[#363d4d] bg-[#12151c] text-slate-300"
                                                  : "border-slate-200 bg-slate-100 text-slate-600"
                                          }`}
                                        >
                                          {event.riskLevel} RISK
                                        </span>
                                      </div>
                                    </div>

                                    {/* Measured Historical Impact Pod */}
                                    {parsed.measuredImpact && (
                                      <div
                                        className={`mt-2.5 flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 text-[11px] ${
                                          dark ? "border-[#272c38] bg-[#12151c] text-slate-300" : "border-slate-200 bg-slate-50 text-slate-700"
                                        }`}
                                      >
                                        <Activity size={12} className={`shrink-0 ${dark ? "text-blue-400" : "text-blue-700"}`} aria-hidden />
                                        <span className={`font-bold ${dark ? "text-blue-400" : "text-blue-700"}`}>Historical Impact:</span>
                                        <span>{parsed.measuredImpact}</span>
                                      </div>
                                    )}

                                    {parsed.cleanNotes && (
                                      <p className={`m-0 mt-2 text-xs leading-relaxed ${dark ? "text-slate-400" : "text-slate-600"}`}>
                                        {parsed.cleanNotes}
                                      </p>
                                    )}

                                    {/* Affected Market Chips */}
                                    {event.marketsAffected.length > 0 && (
                                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                                        {event.marketsAffected.map((m) => (
                                          <button
                                            key={m}
                                            type="button"
                                            onClick={() => setMarketFilter((cur) => (cur === m ? null : m))}
                                            className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10px] font-bold transition-colors ${
                                              marketFilter === m
                                                ? "border-blue-500 bg-blue-500/20 text-blue-300"
                                                : dark
                                                  ? "border-[#272c38] bg-[#12151c] text-slate-300 hover:border-blue-500/40"
                                                  : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300"
                                            }`}
                                          >
                                            {m}
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </div>
              )}

              {!isLoading && !error && filteredEvents.length > 0 && viewMode === "table" && (
                <div className={`calendar-table-card overflow-hidden rounded-[20px] border ${cardSurface}`}>
                  <div className="calendar-table-wrap overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr
                          className={`border-b text-left text-[10px] font-extrabold uppercase tracking-wider text-slate-400 ${
                            dark ? "border-[#272c38] bg-[#141820]" : "border-slate-200 bg-slate-50"
                          }`}
                        >
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Event</th>
                          <th className="px-4 py-3">Category</th>
                          <th className="px-4 py-3">Markets</th>
                          <th className="px-4 py-3">Measured Impact</th>
                          <th className="px-4 py-3 text-right">Risk</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredEvents.map((ev) => {
                          const parsed = parseEventDescription(ev.description);
                          return (
                            <tr
                              key={ev.id}
                              className={`border-b transition-colors last:border-0 ${
                                dark ? "border-[#272c38]/70 hover:bg-[#12151c]" : "border-slate-100 hover:bg-slate-50"
                              }`}
                            >
                              <td className="whitespace-nowrap px-4 py-3 font-bold tabular-nums">
                                {formatDateRange(ev.startDate, ev.endDate)}
                              </td>
                              <td className="px-4 py-3">
                                <strong className={`block font-extrabold ${dark ? "text-white" : "text-slate-900"}`}>{ev.name}</strong>
                                {parsed.sourceName && <span className={`text-[10.5px] ${dark ? "text-slate-400" : "text-slate-600"}`}>{parsed.sourceName}</span>}
                              </td>
                              <td className={`whitespace-nowrap px-4 py-3 ${dark ? "text-slate-400" : "text-slate-600"}`}>
                                {CATEGORY_LABELS[ev.category] ?? label(ev.category)}
                              </td>
                              <td className={`px-4 py-3 text-[11px] ${dark ? "text-slate-300" : "text-slate-700"}`}>
                                {ev.marketsAffected.slice(0, 3).join(", ")}
                                {ev.marketsAffected.length > 3 ? ` +${ev.marketsAffected.length - 3}` : ""}
                              </td>
                              <td className={`px-4 py-3 text-[11px] ${dark ? "text-slate-400" : "text-slate-600"}`}>
                                {parsed.multiplier ? (
                                  <span className={`font-bold tabular-nums ${dark ? "text-blue-400" : "text-blue-700"}`}>{parsed.multiplier} avg move</span>
                                ) : (
                                  "—"
                                )}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-right">
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                                    ev.riskLevel === "HIGH"
                                      ? dark
                                        ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                                        : "border-rose-200 bg-rose-50 text-rose-700"
                                      : ev.riskLevel === "MEDIUM"
                                        ? dark
                                          ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                                          : "border-amber-200 bg-amber-50 text-amber-800"
                                        : dark
                                          ? "border-[#363d4d] bg-[#12151c] text-slate-300"
                                          : "border-slate-200 bg-slate-100 text-slate-600"
                                  }`}
                                >
                                  {ev.riskLevel}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Right Sticky Event Intelligence Rail */}
            <aside className="flex min-w-0 flex-col gap-3.5 xl:sticky xl:top-12 xl:max-h-[calc(100vh-3.75rem)] xl:overflow-y-auto xl:pr-0.5 [scrollbar-width:thin]">
              <div className="flex items-center justify-between gap-2 px-1">
                <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] ${dark ? "text-blue-400" : "text-blue-700"}`}>
                  <Layers size={12} aria-hidden /> Calendar Intelligence
                </span>
                <span className={`text-[11px] font-semibold tabular-nums ${dark ? "text-slate-400" : "text-slate-600"}`}>
                  {days}d window
                </span>
              </div>

              <EventRiskGauge
                highCount={summary.highCount}
                medCount={summary.medCount}
                lowCount={summary.lowCount}
                dark={dark}
              />

              {/* Affected Markets Interactive Filter */}
              <div className={`rounded-2xl border p-4 ${cardSurface}`}>
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <span className={`text-[10px] font-extrabold uppercase tracking-[0.14em] ${dark ? "text-slate-400" : "text-slate-600"}`}>
                    Affected Indices &amp; Scope
                  </span>
                  {marketFilter && (
                    <button
                      type="button"
                      onClick={() => setMarketFilter(null)}
                      className={`cursor-pointer border-0 bg-transparent p-0 text-[11px] font-bold hover:underline ${dark ? "text-blue-400" : "text-blue-700"}`}
                    >
                      Clear ×
                    </button>
                  )}
                </div>

                {summary.markets.length > 0 ? (
                  <div className="flex flex-col gap-1.5 text-xs">
                    {summary.markets.slice(0, 6).map(([mkt, cnt]) => {
                      const active = marketFilter === mkt;
                      return (
                        <button
                          key={mkt}
                          type="button"
                          onClick={() => setMarketFilter((cur) => (cur === mkt ? null : mkt))}
                          className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-left transition-colors ${
                            active
                              ? dark
                                ? "border-blue-500 bg-blue-500/15 text-blue-300"
                                : "border-blue-500 bg-blue-50 text-blue-800"
                              : dark
                                ? "border-[#272c38] bg-[#12151c] text-slate-200 hover:border-blue-500/40"
                                : "border-slate-300 bg-[#f4f7fc] text-slate-800 hover:border-blue-400"
                          }`}
                        >
                          <strong className="font-bold">{mkt}</strong>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10.5px] font-bold tabular-nums ${
                              dark ? "border-[#363d4d] bg-[#171b24] text-blue-400" : "border-slate-300 bg-white text-blue-700"
                            }`}
                          >
                            {cnt} event{cnt === 1 ? "" : "s"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className={`m-0 text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>No affected markets reported yet.</p>
                )}
              </div>

              {/* Event Risk Trading Guidance Note */}
              <div className={`rounded-2xl border p-4 text-[11px] leading-relaxed ${cardSurface} ${dark ? "text-slate-400" : "text-slate-600"}`}>
                <strong className={`mb-1 block text-xs ${dark ? "text-slate-100" : "text-slate-900"}`}>
                  How TradeBuddy Uses Event Risk
                </strong>
                High-impact policy, CPI, and budget releases can expand implied volatility and widen intraday gaps. Radar readiness checks automatically flag active macro event windows before position sizing.
              </div>
            </aside>
          </div>
        </div>
      </div>

      {/* ── ZONE 4: TERMINAL FOOTER ──────────────────────────────────────── */}
      <footer
        className={`border-t px-4 py-3 text-[11px] sm:px-6 ${
          dark ? "border-[#272c38]/80 bg-[#141820] text-slate-400" : "border-slate-200 bg-white text-slate-500"
        }`}
      >
        <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-2">
          <span>Historical volatility multipliers compare event-day absolute NIFTY move against baseline sessions.</span>
          <span className="font-semibold uppercase tracking-wider">ALL DATES IN IST · MACRO FEED</span>
        </div>
      </footer>
    </div>
  );
}
