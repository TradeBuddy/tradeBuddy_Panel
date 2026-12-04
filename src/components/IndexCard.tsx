import { ArrowUpRight, TrendingDown, TrendingUp } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useMergedTick } from "../features/market/useMergedTick";
import { useTickHistory } from "../features/market/useTickHistory";
import { computeChange } from "../utils/priceChange";
import { Sparkline } from "./Sparkline";
import type { MarketSnapshotDto } from "../api/types";

/**
 * Dense index/indicator card: takes its base snapshot as a prop (fetched
 * once, in bulk) and layers the live websocket tick on top. Supports light
 * and dark terminal themes plus optional selection for dashboard chart focus.
 */
export function IndexCard({
  symbol,
  snapshot,
  isLoading,
  variant = "default",
  theme = "light",
  selected = false,
  compact = false,
  onSelect,
}: {
  symbol: string;
  snapshot: MarketSnapshotDto | undefined;
  isLoading: boolean;
  variant?: "default" | "terminal";
  theme?: "dark" | "light";
  selected?: boolean;
  compact?: boolean;
  onSelect?: () => void;
}) {
  const navigate = useNavigate();
  const { merged, isLive } = useMergedTick(snapshot);
  const history = useTickHistory(merged?.instrumentKey, merged?.ltp);
  const dark = theme === "dark";

  if (variant === "terminal") {
    if (isLoading && !snapshot) {
      return (
        <div
          className={`relative overflow-hidden rounded-[18px] border p-4 transition-colors ${
            dark
              ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_8px_24px_-12px_rgba(0,0,0,0.65)]"
              : "border-slate-300/80 bg-white shadow-[0_1px_2px_rgba(9,14,26,0.04),0_12px_28px_-14px_rgba(15,23,42,0.1)]"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-extrabold tracking-wide ${dark ? "text-slate-100" : "text-slate-900"}`}>{symbol}</span>
            <span
              className={`rounded-full border px-2 py-0.5 text-[0.58rem] font-bold ${
                dark
                  ? "border-[#363d4d] bg-slate-800/80 text-slate-300"
                  : "border-blue-200/80 bg-blue-50 text-blue-700"
              }`}
            >
              NSE
            </span>
          </div>
          <div className={`mt-4 h-7 w-28 animate-pulse rounded-lg ${dark ? "bg-slate-800" : "bg-slate-100"}`} />
          <div className={`mt-3 h-10 w-full animate-pulse rounded-xl ${dark ? "bg-slate-800/70" : "bg-slate-50"}`} />
        </div>
      );
    }

    if (!merged) {
      return (
        <div
          className={`relative overflow-hidden rounded-[18px] border p-4 transition-colors ${
            dark
              ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_8px_24px_-12px_rgba(0,0,0,0.65)]"
              : "border-slate-300/80 bg-white shadow-[0_1px_2px_rgba(9,14,26,0.04),0_12px_28px_-14px_rgba(15,23,42,0.1)]"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-extrabold tracking-wide ${dark ? "text-slate-100" : "text-slate-900"}`}>{symbol}</span>
            <span
              className={`rounded-full border px-2 py-0.5 text-[0.58rem] font-bold ${
                dark
                  ? "border-[#363d4d] bg-slate-800/80 text-slate-300"
                  : "border-blue-200/80 bg-blue-50 text-blue-700"
              }`}
            >
              NSE
            </span>
          </div>
          <p className={`m-0 mt-4 text-xs font-semibold ${dark ? "text-slate-500" : "text-slate-400"}`}>No data yet</p>
        </div>
      );
    }

    const change = computeChange(merged.ltp, merged.prevClose);
    const isUp = change ? change.change >= 0 : true;
    const isFlat = change ? change.change === 0 : true;
    const hasRange = merged.dayLow !== null && merged.dayHigh !== null && merged.dayHigh > merged.dayLow;
    const rangePct = hasRange
      ? Math.min(97, Math.max(3, ((merged.ltp - merged.dayLow!) / (merged.dayHigh! - merged.dayLow!)) * 100))
      : null;

    const leftBar = isFlat
      ? "border-l-[3px] border-l-blue-500"
      : isUp
        ? "border-l-[3px] border-l-emerald-500"
        : "border-l-[3px] border-l-rose-500";
    const cornerWash = isFlat
      ? dark
        ? "bg-transparent"
        : "bg-transparent"
      : isUp
        ? dark
          ? "bg-transparent"
          : "bg-transparent"
        : dark
          ? "bg-transparent"
          : "bg-transparent";

    const handleActivate = () => {
      if (onSelect) onSelect();
      else navigate(`/instrument/${encodeURIComponent(merged.symbol)}`);
    };

    const rangeGradId = `rng-${merged.symbol.replace(/\s+/g, "")}-${dark ? "d" : "l"}`;

    if (compact) {
      return (
        <div
          role="button"
          tabIndex={0}
          onClick={handleActivate}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              handleActivate();
            }
          }}
          className={`group relative flex cursor-pointer flex-col gap-2 overflow-hidden rounded-[14px] border ${leftBar} px-3.5 py-2.5 transition-all duration-150 hover:-translate-y-px ${
            dark
              ? selected
                ? "border-blue-400/75 bg-[#10192b] ring-1 ring-blue-400/35 shadow-[0_10px_24px_-14px_rgba(41,98,255,0.45)]"
                : "border-[#272c38]/90 bg-[#171b24] shadow-[0_6px_18px_-12px_rgba(0,0,0,0.75)] hover:border-slate-600"
              : selected
                ? "border-blue-400 bg-white ring-1 ring-blue-300 shadow-sm"
                : "border-slate-300/80 bg-white shadow-sm hover:border-blue-300"
          }`}
        >
          <div className={`pointer-events-none absolute inset-0 ${cornerWash}`} aria-hidden />

          {/* Row 1: Symbol + NSE + Live + Detail link */}
          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className={`truncate text-[0.72rem] font-extrabold tracking-wide ${dark ? "text-slate-100" : "text-slate-900"}`}>
                {merged.symbol}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 text-[0.52rem] font-bold tracking-wider ${
                  dark ? "bg-slate-800/90 text-slate-400" : "bg-blue-50 text-blue-700"
                }`}
              >
                NSE
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {isLive && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[0.5rem] font-extrabold uppercase tracking-wider ${
                    dark
                      ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                      : "border-emerald-200 bg-emerald-50 text-emerald-700"
                  }`}
                >
                  <i className={`h-1.5 w-1.5 rounded-full ${dark ? "bg-emerald-400" : "bg-emerald-500"}`} />
                  Live
                </span>
              )}
              {onSelect && (
                <button
                  type="button"
                  title={`Open ${merged.symbol} full chart`}
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate(`/instrument/${encodeURIComponent(merged.symbol)}`);
                  }}
                  className={`inline-flex h-5 w-5 items-center justify-center rounded border transition-colors ${
                    dark
                      ? "border-[#363d4d] bg-slate-800/80 text-slate-300 hover:border-blue-400/60 hover:text-blue-400"
                      : "border-slate-200 bg-slate-50 text-slate-500 hover:border-blue-300 hover:text-blue-700"
                  }`}
                >
                  <ArrowUpRight size={10} aria-hidden />
                </button>
              )}
            </div>
          </div>

          {/* Row 2: Price & Change on Left | Compact Sparkline on Right */}
          <div className="relative z-10 flex items-center justify-between gap-2.5">
            <div className="min-w-0">
              <strong className={`block text-[1.08rem] font-extrabold leading-tight tracking-tight tabular-nums ${dark ? "text-white" : "text-slate-950"}`}>
                {merged.ltp.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </strong>
              {change && (
                <span
                  className={`mt-0.5 inline-flex items-center gap-1 text-[0.62rem] font-bold tabular-nums ${
                    isUp ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  {isUp ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                  {change.change >= 0 ? "+" : ""}
                  {change.change.toFixed(2)} ({change.changePct >= 0 ? "+" : ""}
                  {change.changePct.toFixed(2)}%)
                </span>
              )}
            </div>

            <div
              className={`w-[108px] shrink-0 rounded-lg border px-1.5 py-1 ${
                dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200/80 bg-slate-50/85"
              }`}
            >
              <Sparkline
                data={history}
                baseline={merged.prevClose}
                width={96}
                height={26}
                filled
                dark={dark}
              />
            </div>
          </div>

          {/* Row 3: Slim Day Range Bar */}
          {hasRange && rangePct !== null && (
            <div className={`relative z-10 flex items-center gap-1.5 text-[0.56rem] font-semibold tabular-nums ${dark ? "text-slate-400" : "text-slate-500"}`}>
              <span>{merged.dayLow!.toLocaleString("en-IN")}</span>
              <svg viewBox="0 0 100 8" className="h-2 flex-1 overflow-visible" aria-hidden>
                <defs>
                  <linearGradient id={`${rangeGradId}-c`} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor={dark ? "rgba(239,68,68,0.65)" : "rgba(244,63,94,0.35)"} />
                    <stop offset="50%" stopColor={dark ? "rgba(71,85,105,0.9)" : "rgba(203,213,225,0.85)"} />
                    <stop offset="100%" stopColor={dark ? "rgba(16,185,129,0.7)" : "rgba(16,185,129,0.4)"} />
                  </linearGradient>
                </defs>
                <rect x="0" y="2.8" width="100" height="2.4" rx="1.2" fill={`url(#${rangeGradId}-c)`} />
                <circle cx={rangePct} cy="4" r="2.2" fill={dark ? "#f8fafc" : "#0f172a"} stroke={dark ? "#12151c" : "#ffffff"} strokeWidth="1" />
              </svg>
              <span>{merged.dayHigh!.toLocaleString("en-IN")}</span>
            </div>
          )}
        </div>
      );
    }

    return (
      <div
        role="button"
        tabIndex={0}
        onClick={handleActivate}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleActivate();
          }
        }}
        className={`group relative flex cursor-pointer flex-col justify-between gap-2.5 overflow-hidden rounded-[18px] border ${leftBar} p-4 transition-all duration-200 hover:-translate-y-0.5 ${
          dark
            ? selected
              ? "border-blue-400/70 bg-[#121929] ring-1 ring-blue-400/40 shadow-[0_12px_30px_-14px_rgba(41,98,255,0.4)]"
              : "border-[#272c38]/90 bg-[#171b24] shadow-[0_8px_24px_-12px_rgba(0,0,0,0.65)] hover:border-slate-600"
            : selected
              ? "border-blue-400 bg-white ring-1 ring-blue-300 shadow-[0_12px_28px_-14px_rgba(37,99,235,0.28)]"
              : "border-slate-300/80 bg-white shadow-[0_1px_2px_rgba(9,14,26,0.04),0_12px_28px_-14px_rgba(15,23,42,0.1)] hover:border-blue-300/90 hover:shadow-[0_4px_12px_rgba(9,14,26,0.05),0_20px_38px_-14px_rgba(37,99,235,0.16)]"
        }`}
      >
        {/* Subtle tonal corner wash */}
        <div className={`pointer-events-none absolute inset-0 ${cornerWash}`} aria-hidden />

        {/* Header: Symbol + NSE + Live + Quick detail link */}
        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className={`truncate text-[0.74rem] font-extrabold tracking-wide ${dark ? "text-slate-100" : "text-slate-900"}`}>
              {merged.symbol}
            </span>
            <span
              className={`rounded-full border px-1.5 py-0.5 text-[0.55rem] font-bold tracking-wider ${
                dark
                  ? "border-[#363d4d] bg-slate-800/80 text-slate-300"
                  : "border-blue-200/75 bg-blue-50/90 text-blue-700"
              }`}
            >
              NSE
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {isLive && (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.55rem] font-extrabold uppercase tracking-wider ${
                  dark
                    ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                    : "border-emerald-200 bg-emerald-50 text-emerald-700"
                }`}
                title="Live"
              >
                <span className="relative flex h-1.5 w-1.5">
                  <i className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${dark ? "bg-emerald-400" : "bg-emerald-500"}`} />
                  <i className={`relative inline-flex h-1.5 w-1.5 rounded-full ${dark ? "bg-emerald-400" : "bg-emerald-500"}`} />
                </span>
                Live
              </span>
            )}
            {onSelect && (
              <button
                type="button"
                title={`Open ${merged.symbol} full chart`}
                onClick={(e) => {
                  e.stopPropagation();
                  navigate(`/instrument/${encodeURIComponent(merged.symbol)}`);
                }}
                className={`inline-flex h-5 w-5 items-center justify-center rounded-md border transition-colors ${
                  dark
                    ? "border-[#363d4d] bg-slate-800/80 text-slate-300 hover:border-blue-400/60 hover:text-blue-400"
                    : "border-slate-200 bg-slate-50 text-slate-500 hover:border-blue-300 hover:text-blue-700"
                }`}
              >
                <ArrowUpRight size={11} aria-hidden />
              </button>
            )}
          </div>
        </div>

        {/* Price + Delta Badge */}
        <div className="relative z-10 flex flex-col gap-1.5">
          <strong className={`text-[1.38rem] font-extrabold leading-none tracking-tight tabular-nums ${dark ? "text-white" : "text-slate-950"}`}>
            {merged.ltp.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </strong>
          {change && (
            <span
              className={`inline-flex w-fit items-center gap-1 rounded-full border px-2 py-0.5 text-[0.65rem] font-bold tabular-nums ${
                isUp
                  ? dark
                    ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                    : "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : dark
                    ? "border-rose-500/35 bg-rose-500/15 text-rose-300"
                    : "border-rose-200 bg-rose-50 text-rose-700"
              }`}
            >
              {isUp ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
              {change.change >= 0 ? "+" : ""}
              {change.change.toFixed(2)} ({change.changePct >= 0 ? "+" : ""}
              {change.changePct.toFixed(2)}%)
            </span>
          )}
        </div>

        {/* Recessed Chart Well */}
        <div
          className={`relative z-10 rounded-xl border px-2.5 py-1.5 ${
            dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200/80 bg-slate-50/85"
          }`}
        >
          <Sparkline
            data={history}
            baseline={merged.prevClose}
            width={180}
            height={36}
            filled
            dark={dark}
          />
        </div>

        {/* Day Range Gauge */}
        {hasRange && rangePct !== null && (
          <div className={`relative z-10 flex items-center gap-2 text-[0.6rem] font-semibold tabular-nums ${dark ? "text-slate-400" : "text-slate-500"}`}>
            <span>{merged.dayLow!.toLocaleString("en-IN")}</span>
            <svg viewBox="0 0 100 10" className="h-2.5 flex-1 overflow-visible" aria-hidden>
              <defs>
                <linearGradient id={rangeGradId} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor={dark ? "rgba(239,68,68,0.65)" : "rgba(244,63,94,0.35)"} />
                  <stop offset="50%" stopColor={dark ? "rgba(71,85,105,0.9)" : "rgba(203,213,225,0.85)"} />
                  <stop offset="100%" stopColor={dark ? "rgba(16,185,129,0.7)" : "rgba(16,185,129,0.4)"} />
                </linearGradient>
              </defs>
              <rect x="0" y="3.5" width="100" height="3" rx="1.5" fill={`url(#${rangeGradId})`} />
              <circle cx={rangePct} cy="5" r="4" fill={dark ? "#3b82f6" : "#4f46e5"} fillOpacity="0.22" />
              <circle cx={rangePct} cy="5" r="2.5" fill={dark ? "#f8fafc" : "#0f172a"} stroke={dark ? "#090d16" : "#ffffff"} strokeWidth="1.2" />
            </svg>
            <span>{merged.dayHigh!.toLocaleString("en-IN")}</span>
          </div>
        )}
      </div>
    );
  }

  if (isLoading && !snapshot) {
    return <div className="index-card"><span className="index-card-symbol">{symbol}</span><div className="index-card-ltp">Loading…</div></div>;
  }

  if (!merged) {
    return <div className="index-card"><span className="index-card-symbol">{symbol}</span><div className="index-card-ltp index-card-empty">No data yet</div></div>;
  }

  const change = computeChange(merged.ltp, merged.prevClose);
  const hasRange = merged.dayLow !== null && merged.dayHigh !== null && merged.dayHigh > merged.dayLow;
  const rangePct = hasRange ? Math.min(100, Math.max(0, ((merged.ltp - merged.dayLow!) / (merged.dayHigh! - merged.dayLow!)) * 100)) : null;
  const trendClass = change ? (change.change > 0 ? "trend-up" : change.change < 0 ? "trend-down" : "") : "";

  return (
    <div
      className={`index-card clickable-row ${trendClass}`}
      onClick={() => navigate(`/instrument/${encodeURIComponent(merged.symbol)}`)}
    >
      <div className="index-card-head">
        <span className="index-card-symbol">{merged.symbol}</span>
        {isLive && <span className="live-dot" title="Live" />}
      </div>
      <div className="index-card-ltp">
        {merged.ltp.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
      </div>
      {change && (
        <div className={`index-card-change ${change.change >= 0 ? "up" : "down"}`}>
          {change.change >= 0 ? "+" : ""}{change.change.toFixed(2)} ({change.changePct >= 0 ? "+" : ""}{change.changePct.toFixed(2)}%)
        </div>
      )}
      <div className="index-card-spark">
        <Sparkline data={history} baseline={merged.prevClose} />
      </div>
      {hasRange && rangePct !== null && (
        <div className="index-range" title={`Day range: ${merged.dayLow} – ${merged.dayHigh}`}>
          <span className="index-range-bound">{merged.dayLow}</span>
          <svg viewBox="0 0 100 8" className="index-range-bar flex-1 h-2 overflow-visible" aria-hidden>
            <rect x="0" y="2.5" width="100" height="3" rx="1.5" className="fill-slate-200" />
            <circle cx={rangePct} cy="4" r="3" className="fill-primary" />
          </svg>
          <span className="index-range-bound">{merged.dayHigh}</span>
        </div>
      )}
    </div>
  );
}
