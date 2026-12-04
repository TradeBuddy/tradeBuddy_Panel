import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChartCandlestick, Layers } from "lucide-react";
import { useGetFuturesStatusQuery } from "../../api/futuresApi";
import { useAppTheme } from "../theme/ThemeProvider";

/**
 * The Options | Futures switch above the Radar (a compact Pro Terminal segment control).
 * Wraps both Options Radar and Futures pages while preserving zero-friction switching even when Futures is off.
 */

export type RadarSegment = "OPTIONS" | "FUTURES";


export function RadarSegmentLayout({ segment, children }: { segment: RadarSegment; children: ReactNode }) {
  const { data } = useGetFuturesStatusQuery();
  const { dark } = useAppTheme();
  const enabled = !!data?.enabled;
  const futuresHome = !enabled || data.features.FUTURES_RADAR_ENABLED ? "/futures/radar" : "/futures";

  return (
    <div
      className={`min-h-[calc(100vh-40px)] transition-colors duration-200 ${
        dark ? "bg-[#0f1115] text-slate-100" : "bg-[#f3f6fb] text-slate-900"
      }`}
    >
      {/* Unified Pro Terminal Market Segment Bar */}
      <div
        className={`segment-shell border-b px-4 py-2.5 ${
          dark ? "border-[#272c38]/90 bg-[#141820]" : "border-slate-200 bg-white"
        }`}
      >
        <div className="mx-auto flex max-w-[1560px] flex-wrap items-center justify-between gap-3">
          <nav
            className={`segment-nav inline-grid grid-cols-2 gap-1 rounded-xl border p-1 ${
              dark ? "border-[#272c38] bg-[#0f1115]" : "border-slate-200 bg-slate-100/85"
            }`}
            aria-label="Market segment"
          >
            <Link
              to="/radar"
              aria-current={segment === "OPTIONS" ? "page" : undefined}
              className={`segment-link group flex items-center gap-2.5 rounded-[9px] border px-3 py-1.5 no-underline transition-all ${
                segment === "OPTIONS"
                  ? dark
                    ? "active border-blue-500/50 bg-[#1d222e] text-white shadow-sm"
                    : "active border-blue-200 bg-white text-slate-900 shadow-sm"
                  : dark
                    ? "border-transparent bg-transparent text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                    : "border-transparent bg-transparent text-slate-500 hover:bg-white/60 hover:text-slate-800"
              }`}
            >
              <span
                className={`segment-link-icon flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs transition-colors ${
                  segment === "OPTIONS"
                    ? dark
                      ? "border-blue-500/40 bg-blue-500/20 text-blue-400"
                      : "border-blue-200 bg-blue-50 text-blue-600"
                    : dark
                      ? "border-[#272c38] bg-[#171b24] text-slate-400 group-hover:text-slate-200"
                      : "border-slate-200 bg-white text-slate-500"
                }`}
              >
                <Layers size={14} aria-hidden />
              </span>
              <span className="segment-link-copy flex min-w-0 flex-col leading-tight">
                <strong className="text-xs font-extrabold tracking-tight">Options</strong>
                <small className={`hidden truncate text-[0.6rem] font-medium sm:block ${dark ? "text-slate-400" : "text-slate-500"}`}>
                  NIFTY & SENSEX buy signals
                </small>
              </span>
            </Link>

            <Link
              to={futuresHome}
              aria-current={segment === "FUTURES" ? "page" : undefined}
              className={`segment-link group flex items-center gap-2.5 rounded-[9px] border px-3 py-1.5 no-underline transition-all ${
                segment === "FUTURES"
                  ? dark
                    ? "active border-emerald-500/50 bg-[#1d222e] text-white shadow-sm"
                    : "active border-emerald-200 bg-white text-slate-900 shadow-sm"
                  : dark
                    ? "border-transparent bg-transparent text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                    : "border-transparent bg-transparent text-slate-500 hover:bg-white/60 hover:text-slate-800"
              }`}
            >
              <span
                className={`segment-link-icon flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs transition-colors ${
                  segment === "FUTURES"
                    ? dark
                      ? "border-emerald-500/40 bg-emerald-500/20 text-emerald-300"
                      : "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : dark
                      ? "border-[#272c38] bg-[#171b24] text-emerald-400/80 group-hover:text-emerald-300"
                      : "border-slate-200 bg-white text-emerald-600"
                }`}
              >
                <ChartCandlestick size={14} aria-hidden />
              </span>
              <span className="segment-link-copy flex min-w-0 flex-col leading-tight">
                <strong className="inline-flex items-center gap-1.5 text-xs font-extrabold tracking-tight">
                  Futures
                  <span
                    className={`rounded-full border px-1.5 py-0.5 text-[0.52rem] font-extrabold uppercase tracking-wider ${
                      dark
                        ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
                        : "border-amber-200 bg-amber-50 text-amber-700"
                    }`}
                  >
                    Beta
                  </span>
                </strong>
                <small className={`hidden truncate text-[0.6rem] font-medium sm:block ${dark ? "text-slate-400" : "text-slate-500"}`}>
                  Buy / sell calls with targets
                </small>
              </span>
            </Link>
          </nav>

        </div>
      </div>

      {children}
    </div>
  );
}
