import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  Briefcase,
  CalendarClock,
  CreditCard,
  Crown,
  FlaskConical,
  Hourglass,
  RefreshCw,
  Settings2,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useGetLiveUsersQuery, useGetPerformanceMetricsQuery } from "../api/adminApi";
import { useGetSubscriptionOverviewQuery } from "../api/subscriptionApi";
import { inrFromPaise, istDateTime } from "../api/subscriptionTypes";
import { useAppSelector } from "../app/hooks";
import { StatusPill, SUBSCRIPTION_LABEL, SUBSCRIPTION_TONE } from "../features/subscription/components";
import { useAppTheme } from "../features/theme/ThemeProvider";
import { CentralUpstoxCard } from "../features/admin/CentralUpstoxCard";
import { WhatsAppLinkCard } from "../features/admin/WhatsAppLinkCard";

const inr = (rupees: number) => `${rupees < 0 ? "−" : ""}₹${Math.abs(Math.round(rupees)).toLocaleString("en-IN")}`;

type CardTone = "blue" | "emerald" | "amber" | "rose" | "violet";

function AdminKpiCard({
  label,
  value,
  sub,
  badge,
  icon: Icon,
  tone = "blue",
  loading = false,
  dark,
  footerBar,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  badge?: string;
  icon: LucideIcon;
  tone?: CardTone;
  loading?: boolean;
  dark: boolean;
  footerBar?: ReactNode;
}) {
  const iconTone = dark
    ? tone === "emerald"
      ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
      : tone === "amber"
        ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
        : tone === "rose"
          ? "border-rose-500/35 bg-rose-500/15 text-rose-300"
          : tone === "violet"
            ? "border-violet-500/35 bg-violet-500/15 text-violet-300"
            : "border-blue-500/35 bg-blue-500/15 text-blue-400"
    : tone === "emerald"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : tone === "amber"
        ? "border-amber-200 bg-amber-50 text-amber-700"
        : tone === "rose"
          ? "border-rose-200 bg-rose-50 text-rose-700"
          : tone === "violet"
            ? "border-violet-200 bg-violet-50 text-violet-700"
            : "border-blue-200 bg-blue-50 text-blue-700";

  const accentBar =
    tone === "emerald"
      ? "bg-emerald-500"
      : tone === "amber"
        ? "bg-amber-500"
        : tone === "rose"
          ? "bg-rose-500"
          : tone === "violet"
            ? "bg-violet-500"
            : "bg-[#2962ff]";

  return (
    <article
      className={`admin-metric-card relative flex flex-col justify-between overflow-hidden rounded-[18px] border transition-colors ${
        dark
          ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.85)] hover:border-[#363d4d]"
          : "border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)] hover:border-blue-300"
      }`}
    >
      <div className={`h-[3px] w-full ${accentBar}`} aria-hidden />
      <div className="flex flex-1 flex-col justify-between gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${iconTone}`}>
              <Icon size={15} aria-hidden />
            </span>
            <span className={`truncate text-xs font-bold ${dark ? "text-slate-300" : "text-slate-600"}`}>
              {label}
            </span>
          </div>
          {badge && (
            <span
              className={`shrink-0 rounded-full border px-2 py-0.5 text-[10.5px] font-extrabold ${
                dark ? "border-[#272c38] bg-[#12151c] text-slate-300" : "border-slate-200 bg-slate-50 text-slate-600"
              }`}
            >
              {badge}
            </span>
          )}
        </div>

        <div>
          {loading ? (
            <div className={`h-8 w-24 animate-pulse rounded-lg ${dark ? "bg-[#222836]" : "bg-slate-200"}`} />
          ) : (
            <strong
              className={`block text-2xl font-extrabold tracking-tight tabular-nums ${
                dark ? "text-white" : "text-slate-950"
              }`}
            >
              {value}
            </strong>
          )}
          {sub && !loading && (
            <span className={`mt-1 block text-xs leading-snug ${dark ? "text-slate-400" : "text-slate-600"}`}>
              {sub}
            </span>
          )}
          {footerBar && !loading && <div className="mt-2.5">{footerBar}</div>}
        </div>
      </div>
    </article>
  );
}

const SECTIONS: Array<{
  to: string;
  icon: LucideIcon;
  title: string;
  text: string;
  tone: CardTone;
}> = [
  {
    to: "/admin/users",
    icon: Users,
    title: "Live users",
    text: "Who's online, open positions, auto-pilot state, and real-time P&L.",
    tone: "blue",
  },
  {
    to: "/admin/signals",
    icon: Activity,
    title: "Signals",
    text: "Live signal board across option symbols, strategies, and trader types.",
    tone: "emerald",
  },
  {
    to: "/backtesting",
    icon: FlaskConical,
    title: "Performance",
    text: "Setup outcomes, hit rates, profit factor, and execution metrics.",
    tone: "violet",
  },
  {
    to: "/admin/subscriptions",
    icon: CreditCard,
    title: "Subscriptions",
    text: "Plans, promotional coupons, active subscribers, and Razorpay billing.",
    tone: "amber",
  },
  {
    to: "/admin/config",
    icon: Settings2,
    title: "Admin config",
    text: "Strategy scoring weights, confidence thresholds, and risk defaults.",
    tone: "blue",
  },
  {
    to: "/admin/options-backtest",
    icon: Target,
    title: "Options backtest",
    text: "Validate historical option strategy rules and forward expectancy.",
    tone: "emerald",
  },
];

function tileIconCls(tone: CardTone, dark: boolean): string {
  if (dark) {
    if (tone === "emerald") return "border-emerald-500/35 bg-emerald-500/15 text-emerald-300";
    if (tone === "amber") return "border-amber-500/35 bg-amber-500/15 text-amber-300";
    if (tone === "violet") return "border-violet-500/35 bg-violet-500/15 text-violet-300";
    return "border-blue-500/35 bg-blue-500/15 text-blue-400";
  }
  if (tone === "emerald") return "border-emerald-200 bg-emerald-50 text-emerald-700";
  if (tone === "amber") return "border-amber-200 bg-amber-50 text-amber-700";
  if (tone === "violet") return "border-violet-200 bg-violet-50 text-violet-700";
  return "border-blue-200 bg-blue-50 text-blue-700";
}

/** The admin account's executive command center: platform telemetry, operational spotlight, and quick navigation. */
export function AdminDashboardPage() {
  const { dark } = useAppTheme();
  const user = useAppSelector((state) => state.auth.user);
  const live = useGetLiveUsersQuery(undefined, { pollingInterval: 30_000 });
  const subs = useGetSubscriptionOverviewQuery();
  const perf = useGetPerformanceMetricsQuery();

  const summary = live.data?.summary;
  const overall = perf.data?.overall;
  const pnl = summary ? summary.totalRealizedPnl + summary.totalUnrealizedPnl : 0;
  const upcoming = subs.data?.upcomingExpirations ?? [];
  const refreshing = live.isFetching || subs.isFetching || perf.isFetching;

  const autoPilotPct =
    summary && summary.totalUsers > 0 ? Math.round((summary.autoPilotOn / summary.totalUsers) * 100) : 0;

  const cardSurface = dark
    ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_14px_34px_-16px_rgba(0,0,0,0.85)]"
    : "border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)]";

  const refreshAll = () => {
    void live.refetch();
    void subs.refetch();
    void perf.refetch();
  };

  return (
    <div
      data-dashboard-themed="true"
      className={`admin-dashboard-page min-h-full pb-10 transition-colors ${dark ? "bg-[#0f1115] text-slate-100" : "bg-[#eaeff7] text-slate-900"}`}
    >
      {/* ── EXECUTIVE TOP PULSE RIBBON ──────────────────────────────────── */}
      <div
        className={`border-0 border-b border-solid px-4 py-2 text-xs sm:px-6 ${
          dark
            ? "border-[#272c38]/90 bg-[#12151c] text-slate-400"
            : "border-slate-300/90 bg-white text-slate-700 shadow-[0_1px_4px_rgba(15,23,42,0.04)]"
        }`}
      >
        <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em]">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden />
              Admin Operations · Live Platform Telemetry
            </span>
            {summary && (
              <>
                <span className="opacity-35">|</span>
                <span className="font-semibold tabular-nums">
                  {summary.activeNow} active now · {summary.totalOpenPositions} open positions
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                dark ? "border-[#272c38] bg-[#171b24] text-slate-300" : "border-slate-300 bg-slate-50 text-slate-700"
              }`}
            >
              Updated {live.data ? istDateTime(live.data.asOf) : "…"}
            </span>
            <button
              type="button"
              onClick={refreshAll}
              disabled={refreshing}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition-colors disabled:opacity-60 ${
                dark
                  ? "border-[#363d4d] bg-[#171b24] text-slate-200 hover:border-blue-500/50 hover:text-blue-400"
                  : "border-slate-300 bg-white text-slate-700 hover:border-blue-400 hover:text-blue-700"
              }`}
            >
              <RefreshCw size={11} className={refreshing ? "animate-spin" : ""} aria-hidden />
              Refresh
            </button>
          </div>
        </div>
      </div>

      <div className="page admin-dashboard-content flex flex-col gap-6 pt-5">
        {/* ── COMMAND HERO ────────────────────────────────────────────── */}
        <header className="admin-dashboard-command flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.14em] ${
                dark ? "border-blue-500/35 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-700"
              }`}
            >
              <Sparkles size={11} aria-hidden /> Administration
            </span>
            <h1 className={`m-0 mt-2 text-2xl font-extrabold tracking-tight sm:text-[1.85rem] ${dark ? "text-white" : "text-slate-950"}`}>
              Welcome back{user?.name ? `, ${user.name}` : ""}
            </h1>
            <p className={`m-0 mt-1 text-sm ${dark ? "text-slate-300" : "text-slate-600"}`}>
              Platform health, live trader activity, subscription revenue, and strategy engine metrics at a glance.
            </p>
          </div>

          <div className="admin-dashboard-actions flex flex-wrap items-center gap-2.5">
            <Link
              to="/admin/users"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2962ff] px-4 py-2.5 text-xs font-extrabold text-white no-underline shadow-sm transition-colors hover:bg-blue-700"
            >
              View Live Users <ArrowRight size={14} aria-hidden />
            </Link>
            <Link
              to="/admin/subscriptions"
              className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-xs font-bold no-underline transition-colors ${
                dark
                  ? "border-[#363d4d] bg-[#171b24] text-slate-200 hover:border-blue-500/50 hover:text-white"
                  : "border-slate-300 bg-white text-slate-800 hover:border-blue-400 hover:text-blue-700"
              }`}
            >
              Manage Subscriptions
            </Link>
          </div>
        </header>

        {/* ── CENTRAL UPSTOX ACCOUNT - live data for every user ─────────── */}
        <CentralUpstoxCard dark={dark} surfaceClass={cardSurface} />
        <WhatsAppLinkCard dark={dark} surfaceClass={cardSurface} />

        {/* ── RECOMMENDED ATTENTION SPOTLIGHT ─────────────────────────── */}
        <section
          aria-label="Platform priority summary"
          className={`admin-focus-card flex flex-col justify-between gap-4 rounded-[20px] border border-l-[4px] border-l-[#2962ff] p-5 lg:flex-row lg:items-center ${cardSurface}`}
        >
          <div className="flex items-start gap-3.5">
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border ${
                upcoming.length > 0
                  ? dark
                    ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
                    : "border-amber-300 bg-amber-50 text-amber-700"
                  : dark
                    ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                    : "border-emerald-300 bg-emerald-50 text-emerald-700"
              }`}
            >
              {upcoming.length > 0 ? <CalendarClock size={20} aria-hidden /> : <Activity size={20} aria-hidden />}
            </span>
            <div>
              <span className={`text-[11px] font-extrabold uppercase tracking-[0.12em] ${dark ? "text-blue-400" : "text-blue-700"}`}>
                Operational Focus
              </span>
              <h2 className={`m-0 mt-0.5 text-base font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
                {upcoming.length > 0
                  ? `${upcoming.length} subscriber${upcoming.length === 1 ? "" : "s"} expiring within 7 days`
                  : "All platform systems nominal — zero expirations this week"}
              </h2>
              <p className={`m-0 mt-1 text-xs leading-relaxed ${dark ? "text-slate-300" : "text-slate-600"}`}>
                {summary
                  ? `${summary.activeNow} user${summary.activeNow === 1 ? "" : "s"} active now · ${summary.autoPilotOn} using auto-pilot (${autoPilotPct}%) · ${subs.data?.activeSubscribers ?? 0} paid subscribers & ${subs.data?.trialUsers ?? 0} on trial.`
                  : "Streaming live user telemetry and billing summary…"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {overall && (
              <div
                className={`rounded-xl border px-3.5 py-2 text-xs ${
                  dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-[#f4f7fc]"
                }`}
              >
                <span className={`block text-[10.5px] font-extrabold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-500"}`}>
                  Profit Factor
                </span>
                <strong className={`text-sm font-extrabold tabular-nums ${dark ? "text-white" : "text-slate-950"}`}>
                  {overall.profitFactor !== null ? overall.profitFactor.toFixed(2) : "—"}
                </strong>
              </div>
            )}

            <Link
              to={upcoming.length > 0 ? "/admin/subscriptions/overview" : "/admin/signals"}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2962ff] px-4 py-2.5 text-xs font-extrabold text-white no-underline shadow-sm transition-colors hover:bg-blue-700"
            >
              {upcoming.length > 0 ? "Review Expiring" : "Open Signal Board"} <ArrowRight size={14} aria-hidden />
            </Link>
          </div>
        </section>

        {/* ── SECTION 1: USERS & TRADING ──────────────────────────────── */}
        <section className="admin-metric-section flex flex-col gap-3" aria-label="Users">
          <div className="admin-section-heading flex items-center gap-2">
            <span className="h-3.5 w-1 shrink-0 rounded-full bg-[#2962ff]" aria-hidden />
            <h2 className={`m-0 text-xs font-extrabold uppercase tracking-[0.12em] ${dark ? "text-slate-300" : "text-slate-600"}`}>
              Users &amp; live trading
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <AdminKpiCard
              label="Registered users"
              value={summary?.totalUsers ?? "—"}
              sub={summary ? `${summary.activeNow} currently active` : "Total trader accounts"}
              badge="Accounts"
              icon={Users}
              tone="blue"
              loading={live.isLoading}
              dark={dark}
            />
            <AdminKpiCard
              label="Active now"
              value={summary?.activeNow ?? "—"}
              sub="Seen in the last few minutes"
              badge="Online"
              icon={Activity}
              tone="emerald"
              loading={live.isLoading}
              dark={dark}
            />
            <AdminKpiCard
              label="Auto-pilot on"
              value={summary?.autoPilotOn ?? "—"}
              sub={summary ? `${autoPilotPct}% of registered traders` : undefined}
              badge="Automation"
              icon={Zap}
              tone="blue"
              loading={live.isLoading}
              dark={dark}
            />
            <AdminKpiCard
              label="Open positions"
              value={summary?.totalOpenPositions ?? "—"}
              sub={summary ? `${inr(summary.totalInvested)} total invested` : undefined}
              badge="Live"
              icon={Briefcase}
              tone="amber"
              loading={live.isLoading}
              dark={dark}
            />
            <AdminKpiCard
              label="Users' total P&L"
              value={summary ? inr(pnl) : "—"}
              sub={summary ? `${inr(summary.totalRealizedPnl)} realised · ${inr(summary.totalUnrealizedPnl)} open` : undefined}
              badge={pnl < 0 ? "Drawdown" : "Net"}
              icon={pnl < 0 ? TrendingDown : Wallet}
              tone={pnl < 0 ? "rose" : "emerald"}
              loading={live.isLoading}
              dark={dark}
            />
          </div>
        </section>

        {/* ── SECTION 2: SUBSCRIPTIONS & SIGNALS ──────────────────────── */}
        <section className="admin-metric-section flex flex-col gap-3" aria-label="Business">
          <div className="admin-section-heading flex items-center gap-2">
            <span className="h-3.5 w-1 shrink-0 rounded-full bg-emerald-500" aria-hidden />
            <h2 className={`m-0 text-xs font-extrabold uppercase tracking-[0.12em] ${dark ? "text-slate-300" : "text-slate-600"}`}>
              Subscriptions &amp; signal performance
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <AdminKpiCard
              label="Active subscribers"
              value={subs.data?.activeSubscribers ?? "—"}
              sub="Paid premium plans active"
              badge="Paid"
              icon={Crown}
              tone="emerald"
              loading={subs.isLoading}
              dark={dark}
            />
            <AdminKpiCard
              label="On free trial"
              value={subs.data?.trialUsers ?? "—"}
              sub="7-day trial evaluation"
              badge="Trial"
              icon={Sparkles}
              tone="blue"
              loading={subs.isLoading}
              dark={dark}
            />
            <AdminKpiCard
              label="Revenue · 30 days"
              value={subs.data ? inrFromPaise(subs.data.revenue.last30DaysPaise) : "—"}
              sub={subs.data ? `${subs.data.revenue.payments30d} completed payments` : undefined}
              badge="INR"
              icon={CreditCard}
              tone="emerald"
              loading={subs.isLoading}
              dark={dark}
            />
            <AdminKpiCard
              label="Signal win rate"
              value={overall ? `${overall.winRatePercent.toFixed(1)}%` : "—"}
              sub={
                overall
                  ? `${overall.wins.toLocaleString("en-IN")}W · ${overall.losses.toLocaleString("en-IN")}L (${overall.closedTradesCount.toLocaleString("en-IN")} closed)`
                  : undefined
              }
              badge="Accuracy"
              icon={TrendingUp}
              tone="blue"
              loading={perf.isLoading}
              dark={dark}
              footerBar={
                overall && overall.closedTradesCount > 0 ? (
                  <div className={`h-1.5 w-full overflow-hidden rounded-full ${dark ? "bg-[#272c38]" : "bg-slate-200"}`} aria-hidden>
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#2962ff] to-emerald-500"
                      style={{ width: `${Math.min(100, Math.max(0, overall.winRatePercent))}%` }}
                    />
                  </div>
                ) : undefined
              }
            />
            <AdminKpiCard
              label="Awaiting evaluation"
              value={overall ? overall.pendingEvaluationCount.toLocaleString("en-IN") : "—"}
              sub={overall ? `${overall.totalSetupsGenerated.toLocaleString("en-IN")} setups generated` : undefined}
              badge="Queue"
              icon={Hourglass}
              tone="amber"
              loading={perf.isLoading}
              dark={dark}
            />
          </div>
        </section>

        {/* ── WORKSPACE SPLIT: ADMIN AREAS + EXPIRING SUBSCRIBERS ─────── */}
        <div className="admin-lower-workspace grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          {/* Left: Admin Areas (Symmetric 3x2 Command Grid) */}
          <section className={`admin-areas-card overflow-hidden rounded-[20px] border ${cardSurface}`} aria-label="Admin areas">
            <div
              className={`border-0 border-b border-solid px-5 py-4 ${
                dark ? "border-[#272c38] bg-[#141820]" : "border-slate-200 bg-[#f4f7fc]"
              }`}
            >
              <h2 className={`m-0 text-base font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>Admin areas</h2>
              <p className={`m-0 mt-0.5 text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>
                Jump directly into any platform management workspace.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
              {SECTIONS.map(({ to, icon: Icon, title, text, tone }) => (
                <Link
                  key={to}
                  to={to}
                  className={`group flex items-start gap-3.5 rounded-2xl border p-4 no-underline transition-all ${
                    dark
                      ? "border-[#272c38] bg-[#12151c] hover:border-blue-500/50 hover:bg-[#181d28]"
                      : "border-slate-300/85 bg-[#f4f7fc] hover:border-blue-400 hover:bg-white hover:shadow-sm"
                  }`}
                >
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${tileIconCls(tone, dark)}`}>
                    <Icon size={18} aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <strong className={`flex items-center gap-1.5 text-sm font-extrabold ${dark ? "text-white group-hover:text-blue-400" : "text-slate-950 group-hover:text-blue-700"}`}>
                      {title}
                      <ArrowRight size={14} className="opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:opacity-100" aria-hidden />
                    </strong>
                    <span className={`mt-1 block text-xs leading-relaxed ${dark ? "text-slate-400" : "text-slate-600"}`}>
                      {text}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>

          {/* Right: Expiring This Week */}
          <section className={`admin-expiring-card overflow-hidden rounded-[20px] border ${cardSurface}`} aria-label="Expiring soon">
            <div
              className={`flex flex-wrap items-center justify-between gap-3 border-0 border-b border-solid px-5 py-4 ${
                dark ? "border-[#272c38] bg-[#141820]" : "border-slate-200 bg-[#f4f7fc]"
              }`}
            >
              <div>
                <h2 className={`m-0 text-base font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>Expiring this week</h2>
                <p className={`m-0 mt-0.5 text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>
                  Subscribers whose access ends in the next seven days.
                </p>
              </div>
              <Link
                to="/admin/subscriptions/overview"
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold no-underline transition-colors ${
                  dark
                    ? "border-[#363d4d] bg-[#171b24] text-slate-200 hover:border-blue-500/50 hover:text-blue-300"
                    : "border-slate-300 bg-white text-slate-700 hover:border-blue-400 hover:text-blue-700"
                }`}
              >
                View all <ArrowRight size={12} aria-hidden />
              </Link>
            </div>

            {subs.isLoading ? (
              <div className="flex flex-col gap-3 p-5">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className={`h-10 animate-pulse rounded-xl ${dark ? "bg-[#12151c]" : "bg-slate-100"}`} />
                ))}
              </div>
            ) : !upcoming.length ? (
              <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
                <span
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl border ${
                    dark ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300" : "border-emerald-200 bg-emerald-50 text-emerald-700"
                  }`}
                >
                  <CalendarClock size={22} aria-hidden />
                </span>
                <strong className={`mt-1 text-sm font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
                  Nothing expiring this week
                </strong>
                <p className={`m-0 max-w-xs text-xs leading-relaxed ${dark ? "text-slate-400" : "text-slate-600"}`}>
                  No active or trial subscriptions end in the next seven days.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[500px] border-collapse text-left text-xs">
                  <thead>
                    <tr
                      className={`border-0 border-b border-solid text-[10.5px] font-extrabold uppercase tracking-wider ${
                        dark ? "border-[#272c38] bg-[#141820]/70 text-slate-400" : "border-slate-200 bg-slate-50 text-slate-500"
                      }`}
                    >
                      <th className="px-5 py-3">User</th>
                      <th className="px-3 py-3">Plan</th>
                      <th className="px-5 py-3 text-right">Ends</th>
                    </tr>
                  </thead>
                  <tbody>
                    {upcoming.slice(0, 6).map((row) => (
                      <tr
                        key={`${row.userId}-${row.endAt}`}
                        className={`border-0 border-b border-solid transition-colors last:border-b-0 ${
                          dark ? "border-[#272c38]/70 hover:bg-[#1d222e]" : "border-slate-200/80 hover:bg-slate-50"
                        }`}
                      >
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-[11px] font-extrabold uppercase ${
                                dark
                                  ? "border-blue-500/35 bg-blue-500/15 text-blue-300"
                                  : "border-blue-200 bg-blue-50 text-blue-700"
                              }`}
                            >
                              {row.email.charAt(0)}
                            </span>
                            <span className={`font-bold ${dark ? "text-slate-100" : "text-slate-900"}`}>{row.email}</span>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`font-semibold ${dark ? "text-slate-200" : "text-slate-800"}`}>{row.planName}</span>
                            <StatusPill tone={SUBSCRIPTION_TONE[row.status] ?? "gray"}>
                              {SUBSCRIPTION_LABEL[row.status] ?? row.status}
                            </StatusPill>
                          </div>
                        </td>
                        <td className={`whitespace-nowrap px-5 py-3 text-right font-semibold tabular-nums ${dark ? "text-slate-300" : "text-slate-600"}`}>
                          {istDateTime(row.endAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
