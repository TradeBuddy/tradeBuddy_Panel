import { CalendarDays, Clock, Compass, Radio, Sparkles, Wallet } from "lucide-react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { OutcomesTab } from "../features/lockedTrades/OutcomesTab";
import { useAppTheme } from "../features/theme/ThemeProvider";

export function InsightsPage() {
  const { dark } = useAppTheme();
  const [params] = useSearchParams();
  if (params.get("tab") === "pnl") return <Navigate to="/pnl" replace />;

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
      className={`insights-page min-h-[calc(100vh-40px)] flex flex-col justify-between transition-colors ${
        dark ? "bg-[#0f1115] text-slate-100" : "bg-[#eaeff7] text-slate-900"
      }`}
    >
      <div>
        {/* Zone 0: Full-bleed Top Telemetry Strip (matching DashboardPage & RadarPage) */}
        <div
          className={`border-b px-4 py-2 text-[0.65rem] font-medium sm:px-6 ${
            dark ? "border-[#272c38]/80 bg-[#141820] text-slate-400" : "border-slate-200/90 bg-white text-slate-500"
          }`}
        >
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <span className={`inline-flex items-center gap-1.5 font-bold uppercase tracking-wider ${dark ? "text-blue-400" : "text-blue-600"}`}>
                <Radio size={11} className="animate-pulse" aria-hidden />
                Behavioral Timing &amp; Capture Engine
              </span>
              <span className={dark ? "text-slate-700" : "text-slate-300"} aria-hidden>
                |
              </span>
              <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-[0.12em]">
                <Clock size={11} className={dark ? "text-blue-400" : "text-blue-600"} aria-hidden />
                {todayIst}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.6rem] font-extrabold uppercase tracking-wider ${
                  dark ? "border-emerald-400/35 bg-emerald-400/15 text-emerald-300" : "border-emerald-200 bg-emerald-50 text-emerald-700"
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden />
                All times in IST
              </span>
            </div>
          </div>
        </div>

        {/* Main Workspace Container matching Dashboard & Radar (.page) */}
        <div className="page insights-page-content relative flex flex-col gap-5 pt-4 pb-10">
          {/* Ambient Top Radial Glow */}
          <div
            className={`pointer-events-none absolute -inset-x-6 -top-4 h-[360px] ${
              dark
                ? "bg-transparent"
                : "bg-transparent"
            }`}
            aria-hidden
          />

          {/* Zone 1 Header */}
          <header className="insights-command-header relative z-10 flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0 max-w-3xl">
              <div
                className={`inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] ${
                  dark ? "text-blue-400" : "text-blue-600"
                }`}
              >
                <Sparkles size={12} aria-hidden />
                Edge &amp; Execution Telemetry
              </div>
              <h1 className={`m-0 mt-1 text-xl font-extrabold tracking-tight sm:text-[1.75rem] ${dark ? "text-white" : "text-slate-950"}`}>
                Insights
              </h1>
              <p className={`m-0 mt-1 text-xs leading-relaxed sm:text-[0.82rem] ${dark ? "text-slate-400" : "text-slate-600"}`}>
                How timing, entry windows, holding duration, and profit-target alerts shaped your realized results - kept apart from simulated watchlist ideas.
              </p>
            </div>

            <nav aria-label="Related performance pages" className="insights-related-nav flex flex-wrap items-center gap-2">
              <Link
                to="/radar"
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                  dark
                    ? "border-[#272c38] bg-[#171b24] text-slate-300 hover:border-[#363d4d] hover:text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Compass size={13} aria-hidden />
                Radar
              </Link>
              <Link
                to="/eod-report"
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                  dark
                    ? "border-[#272c38] bg-[#171b24] text-slate-300 hover:border-[#363d4d] hover:text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <CalendarDays size={13} aria-hidden />
                Day report
              </Link>
              <Link
                to="/pnl"
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                  dark
                    ? "border-blue-500/35 bg-blue-500/10 text-blue-400 hover:bg-blue-500/20"
                    : "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
                }`}
              >
                <Wallet size={13} aria-hidden />
                P&amp;L Ledger
              </Link>
            </nav>
          </header>

          {/* Core Behavioral & Timing Analytics */}
          <div className="relative z-10">
            <OutcomesTab />
          </div>
        </div>
      </div>

      {/* Zone 4: Terminal Footer */}
      <footer
        className={`border-t px-4 py-3 text-[11px] sm:px-6 ${
          dark ? "border-[#272c38]/80 bg-[#141820] text-slate-400" : "border-slate-200 bg-white text-slate-500"
        }`}
      >
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
          <span>
            Realized = closed positions after estimated charges. Watched setups are simulated - never part of portfolio P&amp;L.
          </span>
          <span className="font-semibold uppercase tracking-wider">ALL TIMES IN IST · TELEMETRY ONLY</span>
        </div>
      </footer>
    </div>
  );
}
