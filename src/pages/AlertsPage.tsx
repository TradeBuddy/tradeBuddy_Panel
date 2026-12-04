import { useRadarSelection } from "../features/radar/useRadarSelection";
import { useEffect, useId, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  BellRing,
  CheckCheck,
  Clock,
  Compass,
  Filter,
  Radio,
  ShieldAlert,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  X,
  Zap,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { useGetRadarAlertsQuery } from "../api/radarApi";
import { useGetTradeAlertsQuery, useMarkAllTradeAlertsReadMutation } from "../api/tradeAlertsApi";
import { TradeAlertCard } from "../components/TradeAlertCard";
import { radarAlertsHydrated } from "../features/radar/radarSlice";
import type { AlertSeverity, RadarAlertDto } from "../api/types";
import type { NotificationPrefs } from "../features/settings/localSettingsSlice";

const label = (value: string) =>
  value
    .split("_")
    .map((word) => word[0] + word.slice(1).toLowerCase())
    .join(" ");

const TYPE_ICON: Record<RadarAlertDto["type"], typeof Bell> = {
  STATE_CHANGE: TrendingUp,
  SCORE_CHANGE: TrendingDown,
  VIX_ALERT: AlertTriangle,
  EVENT_ALERT: AlertTriangle,
  UNUSUAL_ACTIVITY: Bell,
  SAFE_MODE: AlertTriangle,
};

const STATUS_STYLE: Record<string, string> = {
  READY: "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300",
  WATCH: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300",
  EMERGING: "border-blue-400 bg-blue-50 text-blue-800 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-400",
  WEAKENING: "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300",
};

/** Which Settings > Notifications toggle governs a given live alert. */
function notificationKeyFor(alert: RadarAlertDto): keyof NotificationPrefs {
  if (alert.type === "STATE_CHANGE") return alert.newState === "READY" ? "readyOpportunity" : "statusChanged";
  if (alert.type === "SCORE_CHANGE") return "confidenceDropped";
  return "highEventRisk";
}

type SeverityFilter = "ALL" | "URGENT" | "WARNING" | "RESOLVED";

const SEVERITY_PRIORITY: Record<AlertSeverity, number> = {
  CRITICAL: 0,
  HIGH: 1,
  WARNING: 2,
  INFO: 3,
};

function radarCardAccent(alert: RadarAlertDto): string {
  if (alert.newState === "READY") return "border-l-[3px] border-l-emerald-500";
  if (alert.newState === "WEAKENING" || alert.type === "SAFE_MODE") return "border-l-[3px] border-l-rose-500";
  if (alert.type === "EVENT_ALERT" || alert.type === "VIX_ALERT" || alert.newState === "WATCH") {
    return "border-l-[3px] border-l-amber-500";
  }
  return "border-l-[3px] border-l-[#2962ff]";
}

/** Semicircle Alert Load Speedometer Gauge for Sticky Right Rail (matches Dashboard & Radar). */
function AlertSeverityGauge({
  urgentCount,
  warningCount,
  resolvedOrInfoCount,
  unreadCount,
}: {
  urgentCount: number;
  warningCount: number;
  resolvedOrInfoCount: number;
  unreadCount: number;
}) {
  const uid = useId().replace(/:/g, "");
  const total = Math.max(1, urgentCount + warningCount + resolvedOrInfoCount);
  const urgentShare = urgentCount / total;
  const angleDeg = Math.round((urgentShare - 0.5) * 136);
  const moodLabel =
    urgentCount > 0 ? "Action Needed" : warningCount > 0 ? "Watch Active" : "All Clear";
  const moodColor =
    urgentCount > 0
      ? "text-rose-600 dark:text-rose-400"
      : warningCount > 0
        ? "text-amber-600 dark:text-amber-400"
        : "text-emerald-600 dark:text-emerald-400";

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-300/80 bg-white p-4 shadow-sm dark:border-[#272c38]/90 dark:bg-[#171b24] dark:shadow-lg dark:shadow-black/25">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-blue-600 dark:text-blue-400">
          <Activity size={12} aria-hidden /> Alert Pressure
        </span>
        <span className="text-[10.5px] font-bold tabular-nums text-slate-500 dark:text-slate-400">
          {unreadCount} unread
        </span>
      </div>

      <div className="rounded-xl border border-slate-200/80 bg-slate-50/85 px-3 py-2.5 dark:border-[#272c38] dark:bg-[#12151c]">
        <svg viewBox="0 0 220 112" className="mx-auto block w-full max-w-[200px] overflow-visible" aria-hidden>
          <defs>
            <linearGradient id={`${uid}-alert`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10b981" />
              <stop offset="48%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#ef4444" />
            </linearGradient>
          </defs>
          <path d="M 28 94 A 82 82 0 0 1 192 94" fill="none" stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeWidth="11" strokeLinecap="round" />
          <path d="M 28 94 A 82 82 0 0 1 192 94" fill="none" stroke={`url(#${uid}-alert)`} strokeWidth="11" strokeLinecap="round" opacity="0.92" />
          <text x="26" y="108" fontSize="8.5" fontWeight="700" fill="#10b981" textAnchor="middle">
            Calm
          </text>
          <text x="110" y="9" fontSize="8.5" fontWeight="700" fill="#f59e0b" textAnchor="middle">
            Moderate
          </text>
          <text x="194" y="108" fontSize="8.5" fontWeight="700" fill="#ef4444" textAnchor="middle">
            Urgent
          </text>
          <g transform={`translate(110 94) rotate(${angleDeg})`}>
            <line x1="0" y1="0" x2="0" y2="-62" stroke="currentColor" className="text-slate-900 dark:text-slate-100" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="0" cy="-62" r="3" fill="#3b82f6" />
          </g>
          <circle cx="110" cy="94" r="6" className="fill-white stroke-slate-900 dark:fill-[#12151c] dark:stroke-slate-100" strokeWidth="2" />
        </svg>

        <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
          <strong className={`uppercase tracking-wider ${moodColor}`}>{moodLabel}</strong>
          <span className="font-semibold tabular-nums text-slate-600 dark:text-slate-300">{urgentCount} high / crit</span>
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-1.5 py-1.5 dark:border-rose-500/25 dark:bg-rose-500/10">
            <span className="block text-[9px] font-bold uppercase tracking-wider text-rose-500 dark:text-rose-400">Urgent</span>
            <strong className="text-xs font-extrabold tabular-nums text-slate-900 dark:text-white">{urgentCount}</strong>
          </div>
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-1.5 py-1.5 dark:border-amber-500/25 dark:bg-amber-500/10">
            <span className="block text-[9px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">Warning</span>
            <strong className="text-xs font-extrabold tabular-nums text-slate-900 dark:text-white">{warningCount}</strong>
          </div>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-1.5 py-1.5 dark:border-emerald-500/25 dark:bg-emerald-500/10">
            <span className="block text-[9px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Resolved</span>
            <strong className="text-xs font-extrabold tabular-nums text-slate-900 dark:text-white">{resolvedOrInfoCount}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Unified Pro Terminal Alerts Cockpit:
 * - Holdings & Watchlist Smart Position Alerts
 * - Market Radar Live Signals
 * - Sticky Alert Intelligence Rail
 */
export function AlertsPage() {
  const dispatch = useAppDispatch();
  const alerts = useAppSelector((state) => state.radar.alerts);
  const connected = useAppSelector((state) => state.radar.connected);
  const notifications = useAppSelector((state) => state.localSettings.notifications);

  const [unreadOnly, setUnreadOnly] = useState(true);
  const [importantOnly, setImportantOnly] = useState(true);
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>("ALL");
  const [feedTab, setFeedTab] = useState<"positions" | "radar" | "all">("all");
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);

  const jumpTo = (id: string) => {
    window.requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const { data: tradeData, isLoading: tradeLoading, isError: tradeError } = useGetTradeAlertsQuery({ unreadOnly, pageSize: 50 });
  const [markAll, markAllState] = useMarkAllTradeAlertsReadMutation();

  const { data: history } = useGetRadarAlertsQuery({ limit: 50 });
  useEffect(() => {
    if (history) {
      dispatch(radarAlertsHydrated(history));
    }
  }, [history, dispatch]);

  const { inSelection } = useRadarSelection();
  const yours = alerts.filter((alert) => alert.underlyingSymbol === "MARKET" || inSelection(alert.underlyingSymbol));
  const visibleAlerts = yours.filter((alert) => notifications[notificationKeyFor(alert)]);
  const mutedCount = yours.length - visibleAlerts.length;

  const allTradeAlerts = useMemo(() => tradeData?.items ?? [], [tradeData?.items]);
  const importantTradeAlerts = useMemo(
    () => (importantOnly ? allTradeAlerts.filter((alert) => alert.notify ?? alert.popup !== false) : allTradeAlerts),
    [allTradeAlerts, importantOnly]
  );
  const quiet = allTradeAlerts.length - allTradeAlerts.filter((alert) => alert.notify ?? alert.popup !== false).length;

  const filteredTradeAlerts = useMemo(() => {
    const bySymbol = selectedSymbol
      ? importantTradeAlerts.filter((a) => a.underlyingSymbol === selectedSymbol)
      : importantTradeAlerts;
    const bySeverity =
      severityFilter === "ALL"
        ? bySymbol
        : severityFilter === "URGENT"
          ? bySymbol.filter((a) => !a.resolvedAt && (a.severity === "CRITICAL" || a.severity === "HIGH"))
          : severityFilter === "WARNING"
            ? bySymbol.filter((a) => !a.resolvedAt && a.severity === "WARNING")
            : bySymbol.filter((a) => Boolean(a.resolvedAt) || a.severity === "INFO");

    return [...bySeverity].sort((a, b) => {
      const resolvedDelta = Number(Boolean(a.resolvedAt)) - Number(Boolean(b.resolvedAt));
      if (resolvedDelta !== 0) return resolvedDelta;
      const sevDelta = SEVERITY_PRIORITY[a.severity] - SEVERITY_PRIORITY[b.severity];
      if (sevDelta !== 0) return sevDelta;
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
  }, [importantTradeAlerts, severityFilter, selectedSymbol]);

  const urgentTradeAlerts = useMemo(
    () =>
      importantTradeAlerts
        .filter((a) => !a.resolvedAt && (a.severity === "CRITICAL" || a.severity === "HIGH"))
        .sort((a, b) => SEVERITY_PRIORITY[a.severity] - SEVERITY_PRIORITY[b.severity] || Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    [importantTradeAlerts]
  );

  const readyOrCriticalRadar = useMemo(
    () => visibleAlerts.filter((a) => a.newState === "READY" || a.type === "EVENT_ALERT" || a.type === "VIX_ALERT" || a.type === "SAFE_MODE"),
    [visibleAlerts]
  );

  const filteredRadarAlerts = useMemo(
    () => (selectedSymbol ? visibleAlerts.filter((a) => a.underlyingSymbol === selectedSymbol) : visibleAlerts),
    [visibleAlerts, selectedSymbol]
  );

  const stats = useMemo(() => {
    const isUrgent = (s: AlertSeverity, resolved: string | null) => !resolved && (s === "HIGH" || s === "CRITICAL");
    const urgentCount = importantTradeAlerts.filter((a) => isUrgent(a.severity, a.resolvedAt)).length;
    const warningCount = importantTradeAlerts.filter((a) => !a.resolvedAt && a.severity === "WARNING").length;
    const resolvedOrInfoCount = importantTradeAlerts.filter((a) => Boolean(a.resolvedAt) || a.severity === "INFO").length;
    const symbolMap = new Map<string, number>();
    for (const a of importantTradeAlerts) {
      symbolMap.set(a.underlyingSymbol, (symbolMap.get(a.underlyingSymbol) ?? 0) + 1);
    }
    const topSymbols = [...symbolMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    return { urgentCount, warningCount, resolvedOrInfoCount, topSymbols };
  }, [importantTradeAlerts]);

  const todayIst = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Kolkata",
  })
    .format(new Date())
    .toUpperCase();

  return (
    <div
      data-dashboard-themed="true"
      className="alerts-page min-h-[calc(100vh-40px)] flex flex-col justify-between bg-[#eaeff7] text-slate-900 transition-colors dark:bg-[#0f1115] dark:text-slate-100"
    >
      <div>
        {/* Zone 0: Full-Bleed Telemetry Status Ribbon */}
        <div className="border-b border-slate-200/90 bg-white px-4 py-2 text-[0.65rem] font-medium text-slate-500 sm:px-6 dark:border-[#272c38]/80 dark:bg-[#141820] dark:text-slate-400">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                <Radio size={11} className="animate-pulse" aria-hidden />
                Real-Time Position &amp; Radar Alert Stream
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
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.6rem] font-extrabold uppercase tracking-wider ${
                  connected
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-400/15 dark:text-emerald-300"
                    : "border-slate-200 bg-slate-100 text-slate-600 dark:border-[#363d4d] dark:bg-[#171b24] dark:text-slate-400"
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-emerald-400" : "bg-slate-400"}`} aria-hidden />
                {connected ? "Live" : "Offline"}
              </span>
            </div>
          </div>
        </div>

        {/* Main Workspace Container matching DashboardPage & RadarPage */}
        <div className="alerts-page-content page relative flex flex-col gap-5 pt-4 pb-10">
          {/* Ambient Top Radial Glow */}
          <div
            className="pointer-events-none absolute -inset-x-6 -top-4 h-[360px] bg-transparent"
            aria-hidden
          />

          {/* Zone 1: Command Header */}
          <header className="relative z-10 flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-blue-600 dark:text-blue-400">
                <BellRing size={12} aria-hidden />
                Risk &amp; Opportunity Monitor
              </div>
              <h1 className="m-0 mt-1 text-xl font-extrabold tracking-tight text-slate-950 sm:text-[1.75rem] dark:text-white">
                Alerts
              </h1>
              <p className="m-0 mt-1 text-xs leading-relaxed text-slate-600 sm:text-[0.82rem] dark:text-slate-400">
                Live status and score changes as Options Radar recalculates.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/trades"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 no-underline shadow-sm transition-colors hover:bg-slate-50 dark:border-[#272c38] dark:bg-[#171b24] dark:text-slate-200 dark:hover:border-[#363d4d]"
              >
                <Compass size={13} aria-hidden />
                Watchlist &amp; Positions
              </Link>
              <Link
                to="/preferences"
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 no-underline transition-colors hover:bg-blue-100 dark:border-blue-500/35 dark:bg-blue-500/10 dark:text-blue-400 dark:hover:bg-blue-500/20"
              >
                <SlidersHorizontal size={13} aria-hidden />
                Alert Thresholds
              </Link>
            </div>
          </header>

          {/* Zone 1A: First-Look Action Priority Spotlight Banner */}
          {(urgentTradeAlerts.length > 0 || readyOrCriticalRadar.length > 0) && (
            <section
              aria-label="First-look alert priority spotlight"
              className={`alerts-priority-spotlight relative z-10 overflow-hidden rounded-[20px] border p-4 shadow-sm ${
                urgentTradeAlerts.length > 0
                  ? "border-rose-300 border-l-[4px] border-l-rose-500 bg-rose-50/60 dark:border-[#272c38] dark:border-l-rose-500 dark:bg-[#171b24]"
                  : "border-emerald-300 border-l-[4px] border-l-emerald-500 bg-emerald-50/60 dark:border-[#272c38] dark:border-l-emerald-500 dark:bg-[#171b24]"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                        urgentTradeAlerts.length > 0
                          ? "border-rose-300 bg-rose-100 text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
                          : "border-emerald-300 bg-emerald-100 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300"
                      }`}
                    >
                      <Zap size={11} aria-hidden />
                      {urgentTradeAlerts.length > 0
                        ? `First Look · ${urgentTradeAlerts.length} Urgent Position Alert${urgentTradeAlerts.length === 1 ? "" : "s"}`
                        : `First Look · ${readyOrCriticalRadar.length} Priority Market Signal${readyOrCriticalRadar.length === 1 ? "" : "s"}`}
                    </span>
                    {readyOrCriticalRadar.length > 0 && urgentTradeAlerts.length > 0 && (
                      <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300">
                        {readyOrCriticalRadar.length} Ready / Macro Radar
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {urgentTradeAlerts.slice(0, 2).map((item) => (
                      <Link
                        key={item.id}
                        to={item.link}
                        className="group inline-flex min-w-0 max-w-full items-center gap-2 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs no-underline transition-colors hover:border-rose-400 dark:border-rose-500/30 dark:bg-[#12151c] dark:hover:border-rose-400/60"
                      >
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9.5px] font-extrabold uppercase ${
                            item.severity === "CRITICAL"
                              ? "bg-rose-500/20 text-rose-600 dark:text-rose-300"
                              : "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {item.severity}
                        </span>
                        <strong className="shrink-0 font-extrabold text-slate-900 dark:text-white">{item.underlyingSymbol}</strong>
                        <span className="truncate text-slate-600 dark:text-slate-300">{item.title}</span>
                        <ArrowRight size={12} className="shrink-0 text-blue-500 transition-transform group-hover:translate-x-0.5" />
                      </Link>
                    ))}
                    {urgentTradeAlerts.length === 0 &&
                      readyOrCriticalRadar.slice(0, 2).map((sig) => (
                        <button
                          key={sig.id}
                          type="button"
                          onClick={() => {
                            setFeedTab("radar");
                            jumpTo("radar-feed");
                          }}
                          className="inline-flex min-w-0 max-w-full cursor-pointer items-center gap-2 rounded-xl border border-emerald-200 bg-white px-3 py-1.5 text-xs transition-colors hover:border-emerald-400 dark:border-emerald-500/30 dark:bg-[#12151c]"
                        >
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-extrabold uppercase text-emerald-700 dark:text-emerald-300">
                            {sig.newState ?? label(sig.type)}
                          </span>
                          <strong className="shrink-0 font-extrabold text-slate-900 dark:text-white">{sig.underlyingSymbol}</strong>
                          <span className="truncate text-slate-600 dark:text-slate-300">{sig.message}</span>
                        </button>
                      ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {urgentTradeAlerts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setFeedTab("positions");
                        setSeverityFilter("URGENT");
                        jumpTo("positions-feed");
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#2962ff] px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-blue-700"
                    >
                      <ShieldAlert size={13} aria-hidden />
                      Focus Urgent ({urgentTradeAlerts.length})
                    </button>
                  )}
                  {readyOrCriticalRadar.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setFeedTab("radar");
                        jumpTo("radar-feed");
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-100 dark:hover:border-blue-500/50"
                    >
                      View Market Signals ({readyOrCriticalRadar.length})
                    </button>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Zone 1B: Interactive Clickable Alert KPI Strip (Click any card to filter & jump) */}
          <div className="relative z-10 grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                setFeedTab("positions");
                setSeverityFilter("ALL");
                jumpTo("positions-feed");
              }}
              className="group relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-[16px] border border-slate-300/80 border-l-[3px] border-l-[#2962ff] bg-white p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-blue-400 dark:border-[#272c38]/90 dark:border-l-[#2962ff] dark:bg-[#171b24] dark:hover:border-blue-500/60"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  <Bell size={12} className="text-blue-600 dark:text-blue-400" aria-hidden /> Position Unread
                </span>
                <span className="rounded-full border border-blue-300 bg-blue-50 px-2 py-0.5 text-[10px] font-bold tabular-nums text-blue-700 dark:border-blue-500/35 dark:bg-blue-500/10 dark:text-blue-400">
                  {unreadOnly ? "Unread scope" : "All history"}
                </span>
              </div>
              <strong className="mt-2.5 block text-2xl font-extrabold tracking-tight tabular-nums text-slate-900 dark:text-white">
                {tradeData?.unread ?? 0}
              </strong>
              <span className="mt-1 flex w-full items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                <span>{importantTradeAlerts.length} decisive · {quiet} routine</span>
                <span className="font-bold text-blue-700 opacity-0 transition-opacity group-hover:opacity-100 dark:text-blue-400">Open →</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setFeedTab("positions");
                setSeverityFilter("URGENT");
                jumpTo("positions-feed");
              }}
              className={`group relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-[16px] border border-l-[3px] border-l-rose-500 bg-white p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 dark:bg-[#171b24] ${
                stats.urgentCount > 0
                  ? "border-rose-300 hover:border-rose-400 dark:border-rose-500/40 dark:hover:border-rose-400/70"
                  : "border-slate-300/90 hover:border-slate-400 dark:border-[#272c38]/90"
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  <ShieldAlert size={12} className="text-rose-600 dark:text-rose-400" aria-hidden /> Action Needed
                </span>
                <span className="rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/10 dark:text-rose-300">
                  High / Critical
                </span>
              </div>
              <strong className="mt-2.5 block text-2xl font-extrabold tracking-tight tabular-nums text-rose-700 dark:text-rose-400">
                {stats.urgentCount}
              </strong>
              <span className="mt-1 flex w-full items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                <span>{stats.warningCount} warning alerts active</span>
                <span className="font-bold text-rose-700 opacity-0 transition-opacity group-hover:opacity-100 dark:text-rose-400">Filter urgent →</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setFeedTab("positions");
                setSeverityFilter("RESOLVED");
                jumpTo("positions-feed");
              }}
              className="group relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-[16px] border border-slate-300/90 border-l-[3px] border-l-emerald-500 bg-white p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-emerald-400 dark:border-[#272c38]/90 dark:border-l-emerald-500 dark:bg-[#171b24] dark:hover:border-emerald-500/60"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  <CheckCheck size={12} className="text-emerald-600 dark:text-emerald-400" aria-hidden /> Resolved / Cleared
                </span>
                <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/10 dark:text-emerald-300">
                  Info &amp; Closed
                </span>
              </div>
              <strong className="mt-2.5 block text-2xl font-extrabold tracking-tight tabular-nums text-emerald-700 dark:text-emerald-400">
                {stats.resolvedOrInfoCount}
              </strong>
              <span className="mt-1 flex w-full items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                <span>Cleared conditions in audit trail</span>
                <span className="font-bold text-emerald-700 opacity-0 transition-opacity group-hover:opacity-100 dark:text-emerald-400">View log →</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setFeedTab("radar");
                jumpTo("radar-feed");
              }}
              className="group relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-[16px] border border-slate-300/90 border-l-[3px] border-l-amber-500 bg-white p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-blue-400 dark:border-[#272c38]/90 dark:border-l-amber-500 dark:bg-[#171b24] dark:hover:border-blue-500/60"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  <TrendingUp size={12} className="text-blue-600 dark:text-blue-400" aria-hidden /> Market Radar Feed
                </span>
                <span className="rounded-full border border-blue-300 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-800 dark:border-blue-500/35 dark:bg-blue-500/10 dark:text-blue-300">
                  {readyOrCriticalRadar.length} Priority
                </span>
              </div>
              <strong className="mt-2.5 block text-2xl font-extrabold tracking-tight tabular-nums text-slate-900 dark:text-white">
                {visibleAlerts.length}
              </strong>
              <span className="mt-1 flex w-full items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                <span>{mutedCount > 0 ? `${mutedCount} muted in Settings` : "All selected signals visible"}</span>
                <span className="font-bold text-blue-700 opacity-0 transition-opacity group-hover:opacity-100 dark:text-blue-400">Inspect →</span>
              </span>
            </button>
          </div>

          {/* Zone 1C: Quick Jump Navigation Bar */}
          <div className="alerts-quick-jump relative z-10 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-300/90 bg-white px-3.5 py-2 text-[11px] shadow-sm dark:border-[#272c38] dark:bg-[#141820]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-600 dark:text-slate-400">
                Quick Jump:
              </span>
              <button
                type="button"
                onClick={() => {
                  setFeedTab("positions");
                  setSeverityFilter("URGENT");
                  jumpTo("positions-feed");
                }}
                className={`cursor-pointer rounded-lg border px-2.5 py-1 font-bold transition-colors ${
                  severityFilter === "URGENT"
                    ? "border-rose-400 bg-rose-100 text-rose-800 dark:border-rose-500/60 dark:bg-rose-500/25 dark:text-rose-200"
                    : "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25"
                }`}
              >
                Urgent Action ({stats.urgentCount})
              </button>
              <button
                type="button"
                onClick={() => {
                  setFeedTab("all");
                  setSeverityFilter("ALL");
                  jumpTo("positions-feed");
                }}
                className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-bold text-slate-700 hover:border-blue-400 dark:border-[#272c38] dark:bg-[#171b24] dark:text-slate-200 dark:hover:border-blue-500/50"
              >
                Holdings &amp; Watchlist ({importantTradeAlerts.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setFeedTab("radar");
                  jumpTo("radar-feed");
                }}
                className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-bold text-slate-700 hover:border-blue-400 dark:border-[#272c38] dark:bg-[#171b24] dark:text-slate-200 dark:hover:border-blue-500/50"
              >
                Market Radar ({visibleAlerts.length})
              </button>
              <button
                type="button"
                onClick={() => jumpTo("alert-intelligence-rail")}
                className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-bold text-slate-700 hover:border-blue-400 dark:border-[#272c38] dark:bg-[#171b24] dark:text-slate-200 dark:hover:border-blue-500/50 xl:hidden"
              >
                Pressure &amp; Symbols
              </button>
            </div>

            {(selectedSymbol || severityFilter !== "ALL") && (
              <div className="flex items-center gap-2">
                {selectedSymbol && (
                  <button
                    type="button"
                    onClick={() => setSelectedSymbol(null)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-blue-400/50 bg-blue-500/15 px-2.5 py-0.5 text-[10.5px] font-bold text-blue-600 dark:text-blue-300"
                  >
                    Symbol: {selectedSymbol} <X size={11} />
                  </button>
                )}
                {severityFilter !== "ALL" && (
                  <button
                    type="button"
                    onClick={() => setSeverityFilter("ALL")}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-[10.5px] font-bold text-slate-700 dark:border-[#363d4d] dark:bg-[#171b24] dark:text-slate-300"
                  >
                    Reset filters <X size={11} />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Zone 2: Feed Switcher Strip */}
          <div className="alerts-feed-filters relative z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-300/80 bg-white px-4 py-2.5 shadow-sm dark:border-[#272c38]/90 dark:bg-[#171b24]">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: `All Feeds (${importantTradeAlerts.length + visibleAlerts.length})` },
                  { id: "positions", label: `Holdings & Watchlist (${importantTradeAlerts.length})` },
                  { id: "radar", label: `Market Radar (${visibleAlerts.length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFeedTab(t.id)}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] font-bold transition-colors ${
                    feedTab === t.id
                      ? "border-blue-600 bg-blue-600 text-white dark:border-blue-400/70 dark:bg-blue-500/15 dark:text-blue-400"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["ALL", "All severities"],
                  ["URGENT", `Urgent (${stats.urgentCount})`],
                  ["WARNING", `Warning (${stats.warningCount})`],
                  ["RESOLVED", `Resolved (${stats.resolvedOrInfoCount})`],
                ] as const
              ).map(([code, lbl]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setSeverityFilter(code)}
                  className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    severityFilter === code
                      ? "border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-400/60 dark:bg-blue-500/20 dark:text-blue-300"
                      : "border-slate-200 bg-white text-slate-500 hover:text-slate-800 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {/* Zone 3: 2-Column Cockpit + 340px Sticky Alert Intelligence Rail */}
          <div className="relative z-10 grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
            {/* Left Alert Feeds */}
            <div className="flex min-w-0 flex-col gap-5">
              {/* Section 1: Holdings & Watchlist Smart Position Alerts */}
              {(feedTab === "all" || feedTab === "positions") && (
                <section
                  id="positions-feed"
                  aria-labelledby="locked-alerts-title"
                  className="scroll-mt-14 overflow-hidden rounded-[20px] border border-slate-300/80 bg-white shadow-sm dark:border-[#272c38]/90 dark:bg-[#171b24] dark:shadow-lg dark:shadow-black/25"
                >
                  <div className="h-[2px] w-full bg-gradient-to-r from-blue-500/70 via-amber-500/50 to-rose-500/60" aria-hidden />
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/85 bg-slate-50/80 px-5 py-3.5 dark:border-[#272c38]/90 dark:bg-[#141820]">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
                        <Filter size={14} aria-hidden />
                      </span>
                      <div>
                        <h2 id="locked-alerts-title" className="m-0 text-sm font-extrabold text-slate-900 dark:text-white">
                          Your holdings &amp; watchlist{" "}
                          {tradeData ? (
                            <span className="ml-1 text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                              · {tradeData.unread} unread
                            </span>
                          ) : null}
                        </h2>
                        <p className="m-0 text-[11px] text-slate-500 dark:text-slate-400">
                          Action alerts for entered trades and watched setups; dismissing never places or closes orders.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        aria-pressed={!importantOnly}
                        onClick={() => setImportantOnly((value) => !value)}
                        title="Routine watchlist reads (score dips, odds, premium lag) are kept quietly - shown here on request"
                        className={`cursor-pointer rounded-xl border px-3 py-1.5 text-[11.5px] font-semibold transition-colors ${
                          !importantOnly
                            ? "border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-400/60 dark:bg-blue-500/15 dark:text-blue-400"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-300 dark:hover:border-[#363d4d]"
                        }`}
                      >
                        {importantOnly ? `Show routine reads${quiet ? ` (${quiet})` : ""}` : "Important only"}
                      </button>

                      <button
                        type="button"
                        aria-pressed={unreadOnly}
                        onClick={() => setUnreadOnly((value) => !value)}
                        className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11.5px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-300 dark:hover:border-[#363d4d]"
                      >
                        {unreadOnly ? "Show all" : "Unread only"}
                      </button>

                      <button
                        type="button"
                        disabled={markAllState.isLoading || !tradeData?.unread}
                        onClick={() => void markAll()}
                        className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11.5px] font-bold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-blue-500/35 dark:bg-blue-500/10 dark:text-blue-400 dark:hover:bg-blue-500/20 dark:disabled:border-[#272c38] dark:disabled:bg-[#12151c] dark:disabled:text-slate-600"
                      >
                        Mark all read
                      </button>
                    </div>
                  </div>

                  <div className="p-4">
                    {tradeLoading && <p className="m-0 py-6 text-center text-xs text-slate-500 dark:text-slate-400">Loading…</p>}
                    {tradeError && (
                      <p className="m-0 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300" role="alert">
                        Could not load your trade alerts.
                      </p>
                    )}
                    {!tradeLoading && !tradeError && filteredTradeAlerts.length === 0 && (
                      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/75 px-4 py-8 text-center text-xs text-slate-500 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-400">
                        {severityFilter !== "ALL"
                          ? "No alerts match the selected severity filter."
                          : importantOnly && quiet > 0
                            ? `Nothing important right now - ${quiet} routine read${quiet === 1 ? "" : "s"} kept quietly.`
                            : unreadOnly
                              ? "No unread alerts for your holdings or watchlist."
                              : "No alerts yet. Star a setup on the Radar to have it monitored."}
                      </div>
                    )}
                    {filteredTradeAlerts.length > 0 && (
                      <div className="flex flex-col gap-3">
                        {filteredTradeAlerts.map((alert) => (
                          <TradeAlertCard
                            key={alert.id}
                            alert={alert}
                            prominent={!alert.resolvedAt && (alert.severity === "CRITICAL" || alert.severity === "HIGH")}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* Section 2: Market Radar Alerts Stream */}
              {(feedTab === "all" || feedTab === "radar") && (
                <section
                  id="radar-feed"
                  aria-label="Market radar alerts"
                  className="scroll-mt-14 overflow-hidden rounded-[20px] border border-slate-300/80 bg-white shadow-sm dark:border-[#272c38]/90 dark:bg-[#171b24] dark:shadow-lg dark:shadow-black/25"
                >
                  <div className="h-[2px] w-full bg-gradient-to-r from-[#2962ff] via-emerald-500/60 to-amber-500/60" aria-hidden />
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/85 bg-slate-50/80 px-5 py-3.5 dark:border-[#272c38]/90 dark:bg-[#141820]">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-400">
                        <Bell size={14} aria-hidden />
                      </span>
                      <div>
                        <h2 className="m-0 text-sm font-extrabold text-slate-900 dark:text-white">Market radar</h2>
                        <p className="m-0 text-[11px] text-slate-500 dark:text-slate-400">
                          Status changes, score shifts, and macro events across your selected stocks.
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-slate-600 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-300">
                      {filteredRadarAlerts.length} signal{filteredRadarAlerts.length === 1 ? "" : "s"}
                    </span>
                  </div>

                  <div className="p-4">
                    {mutedCount > 0 && (
                      <p className="m-0 mb-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-600 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-300">
                        {mutedCount} alert{mutedCount > 1 ? "s" : ""} muted by your{" "}
                        <Link to="/preferences" className="font-semibold text-blue-600 hover:underline dark:text-blue-400">
                          notification settings
                        </Link>
                        .
                      </p>
                    )}

                    {filteredRadarAlerts.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/75 px-4 py-8 text-center text-xs text-slate-500 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-400">
                        {selectedSymbol
                          ? `No Market Radar alerts for ${selectedSymbol}. Clear the symbol filter to see all signals.`
                          : "No alerts yet — they will appear here the moment an opportunity's status or score changes materially, and stay here even if you close this tab and come back later."}
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2.5">
                        {filteredRadarAlerts.map((alert) => {
                          const Icon = TYPE_ICON[alert.type] ?? Bell;
                          return (
                            <article
                              key={alert.id}
                              className={`flex items-start gap-3 rounded-xl border border-slate-200/90 bg-slate-50/75 p-3.5 transition-colors hover:border-slate-300 dark:border-[#272c38]/90 dark:bg-[#12151c] dark:hover:border-[#363d4d] ${radarCardAccent(alert)}`}
                            >
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 dark:border-[#272c38] dark:bg-[#171b24] dark:text-blue-400">
                                <Icon size={15} aria-hidden />
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  {alert.strategy ? (
                                    <Link
                                      to={`/opportunity/${alert.underlyingSymbol}/${alert.strategy}`}
                                      className="truncate text-sm font-bold text-slate-900 no-underline hover:text-blue-600 dark:text-white dark:hover:text-blue-400"
                                    >
                                      {alert.underlyingSymbol} {label(alert.strategy)}
                                    </Link>
                                  ) : (
                                    <strong className="truncate text-sm font-bold text-slate-900 dark:text-white">
                                      {alert.underlyingSymbol === "MARKET" ? "Market-wide" : alert.underlyingSymbol}
                                    </strong>
                                  )}
                                  <time className="shrink-0 text-[11px] font-medium tabular-nums text-slate-400 dark:text-slate-500">
                                    {new Date(alert.timestamp).toLocaleTimeString("en-IN", {
                                      hour: "2-digit",
                                      minute: "2-digit",
                                      second: "2-digit",
                                    })}
                                  </time>
                                </div>
                                <p className="m-0 mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{alert.message}</p>
                                {alert.previousState && alert.newState && (
                                  <div className="mt-2 flex items-center gap-1.5">
                                    <span
                                      className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                                        STATUS_STYLE[alert.previousState] ??
                                        "border-slate-200 bg-white text-slate-600 dark:border-[#363d4d] dark:bg-[#171b24] dark:text-slate-400"
                                      }`}
                                    >
                                      {alert.previousState}
                                    </span>
                                    <ArrowRight size={12} className="text-slate-400 dark:text-slate-500" aria-hidden />
                                    <span
                                      className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                                        STATUS_STYLE[alert.newState] ??
                                        "border-slate-200 bg-white text-slate-600 dark:border-[#363d4d] dark:bg-[#171b24] dark:text-slate-400"
                                      }`}
                                    >
                                      {alert.newState}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </section>
              )}
            </div>

            {/* Right Sticky Alert Intelligence Rail (Matches Dashboard & Radar) */}
            <aside
              id="alert-intelligence-rail"
              className="scroll-mt-14 flex min-w-0 flex-col gap-3.5 xl:sticky xl:top-12 xl:max-h-[calc(100vh-3.75rem)] xl:overflow-y-auto xl:pr-0.5 [scrollbar-width:thin]"
            >
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-blue-600 dark:text-blue-400">
                  Alert Intelligence
                </span>
                <span className="text-[11px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                  {importantTradeAlerts.length + visibleAlerts.length} total
                </span>
              </div>

              <AlertSeverityGauge
                urgentCount={stats.urgentCount}
                warningCount={stats.warningCount}
                resolvedOrInfoCount={stats.resolvedOrInfoCount}
                unreadCount={tradeData?.unread ?? 0}
              />

              {/* Top Alerted Symbols Breakdown (Clickable Filter) */}
              <div className="rounded-2xl border border-slate-300/80 bg-white p-4 shadow-sm dark:border-[#272c38]/90 dark:bg-[#171b24]">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                    Active Alert Symbols
                  </span>
                  {selectedSymbol ? (
                    <button
                      type="button"
                      onClick={() => setSelectedSymbol(null)}
                      className="cursor-pointer border-0 bg-transparent p-0 text-[11px] font-bold text-blue-500 hover:underline"
                    >
                      Show all ×
                    </button>
                  ) : (
                    <Link
                      to="/preferences"
                      className="text-[11px] font-semibold text-blue-600 no-underline hover:underline dark:text-blue-400"
                    >
                      Tune rules →
                    </Link>
                  )}
                </div>
                {stats.topSymbols.length > 0 ? (
                  <div className="flex flex-col gap-1.5 text-xs">
                    {stats.topSymbols.map(([sym, count]) => {
                      const active = selectedSymbol === sym;
                      return (
                        <button
                          key={sym}
                          type="button"
                          onClick={() => setSelectedSymbol((prev) => (prev === sym ? null : sym))}
                          className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-left transition-colors ${
                            active
                              ? "border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-400/60 dark:bg-blue-500/15 dark:text-blue-300"
                              : "border-slate-200/80 bg-slate-50/75 hover:border-blue-400/50 dark:border-[#272c38] dark:bg-[#12151c] dark:hover:border-blue-500/40"
                          }`}
                        >
                          <strong className="font-bold text-slate-800 dark:text-slate-100">{sym}</strong>
                          <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10.5px] font-bold tabular-nums text-slate-600 dark:border-[#363d4d] dark:bg-[#171b24] dark:text-blue-400">
                            {count} alert{count === 1 ? "" : "s"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="m-0 text-xs text-slate-500 dark:text-slate-400">No active position alerts in the current filter.</p>
                )}
              </div>

              <div className="rounded-2xl border border-slate-300/80 bg-white p-3.5 text-[11px] leading-relaxed text-slate-500 shadow-sm dark:border-[#272c38]/90 dark:bg-[#171b24] dark:text-slate-400">
                <strong className="block text-slate-800 dark:text-slate-200">Advisory &amp; Monitor Safety</strong>
                Dismissing, acknowledging, or snoozing alerts only manages notifications here - monitoring continues and no broker order is ever placed or closed automatically.
              </div>
            </aside>
          </div>
        </div>
      </div>

      {/* Zone 4: Terminal Footer */}
      <footer className="border-t border-slate-200 bg-white px-4 py-3 text-[11px] text-slate-500 sm:px-6 dark:border-[#272c38]/80 dark:bg-[#141820] dark:text-slate-400">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
          <span>Alerts mirror live radar recalculations &amp; locked-trade monitoring rules configured in Settings.</span>
          <span className="font-semibold uppercase tracking-wider">ALL TIMES IN IST · TELEMETRY ONLY</span>
        </div>
      </footer>
    </div>
  );
}
