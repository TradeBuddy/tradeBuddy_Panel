import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAppSelector } from "../app/hooks";
import { useTickHistory } from "../features/market/useTickHistory";
import { computeChange } from "../utils/priceChange";
import { Sparkline } from "./Sparkline";
import { OiChainButton } from "./OiChainButton";
import type { MarketSnapshotDto } from "../api/types";

function formatNumber(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  return value.toLocaleString("en-IN");
}

function compactVolume(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 2 }).format(value);
}

/**
 * Takes its base snapshot as a prop (from one bulk fetch, not a per-row
 * REST call) and layers the live websocket tick on top. This row is only
 * ever used for equities in the watchlist, which never have OI/IV/Greeks
 * (those are option-contract-only fields) - so this only renders the
 * fields that are actually meaningful for a stock, not dead placeholders.
 */
export function MarketWatchRow({
  snapshot: baseSnapshot,
  dark = false,
}: {
  snapshot: MarketSnapshotDto;
  dark?: boolean;
}) {
  const navigate = useNavigate();
  const liveTick = useAppSelector(
    (state) => state.market.ticksByInstrumentKey[baseSnapshot.instrumentKey]
  );
  const [flash, setFlash] = useState<"up" | "down" | null>(null);
  const prevLtp = useRef<number | null>(null);

  const snapshot: MarketSnapshotDto = liveTick
    ? { ...baseSnapshot, ...liveTick, symbol: baseSnapshot.symbol, timestamp: liveTick.capturedAt }
    : baseSnapshot;

  const { ltp } = snapshot;
  const history = useTickHistory(snapshot.instrumentKey, ltp);
  const change = computeChange(ltp, snapshot.prevClose);
  const isUp = (change?.change ?? 0) >= 0;

  const hasRange =
    snapshot.dayLow !== null &&
    snapshot.dayHigh !== null &&
    snapshot.dayHigh > snapshot.dayLow;
  const rangePct = hasRange
    ? Math.min(97, Math.max(3, ((ltp - snapshot.dayLow!) / (snapshot.dayHigh! - snapshot.dayLow!)) * 100))
    : null;

  const spread =
    snapshot.bid !== null && snapshot.ask !== null && snapshot.ask >= snapshot.bid
      ? snapshot.ask - snapshot.bid
      : null;

  useEffect(() => {
    if (prevLtp.current !== null && ltp !== prevLtp.current) {
      setFlash(ltp > prevLtp.current ? "up" : "down");
      const timer = setTimeout(() => setFlash(null), 600);
      prevLtp.current = ltp;
      return () => clearTimeout(timer);
    }
    prevLtp.current = ltp;
  }, [ltp]);

  const rowFlashBg =
    flash === "up"
      ? dark
        ? "bg-emerald-500/10"
        : "bg-emerald-50/70"
      : flash === "down"
        ? dark
          ? "bg-rose-500/10"
          : "bg-rose-50/70"
        : "";

  return (
    <tr
      onClick={() => navigate(`/instrument/${encodeURIComponent(snapshot.symbol)}`)}
      className={`group cursor-pointer border-b transition-colors ${rowFlashBg} ${
        dark
          ? "border-[#272c38]/70 hover:bg-[#1d222e]"
          : "border-slate-100 hover:bg-slate-50/90"
      }`}
    >
      {/* Symbol + Avatar */}
      <td className="py-2.5 pl-4 pr-2">
        <div className="flex items-center gap-2.5">
          <span
            className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-[10px] font-extrabold ${
              isUp
                ? dark
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-emerald-200 bg-emerald-50 text-emerald-700"
                : dark
                  ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                  : "border-rose-200 bg-rose-50 text-rose-700"
            }`}
          >
            {snapshot.symbol.slice(0, 2)}
            {Boolean(liveTick) && (
              <span
                className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-[#171b24]"
                title="Live tick"
              />
            )}
          </span>
          <div className="min-w-0">
            <div className={`truncate text-xs font-extrabold tracking-tight ${dark ? "text-slate-100 group-hover:text-blue-400" : "text-slate-900 group-hover:text-blue-700"}`}>
              {snapshot.symbol}
            </div>
            <div className={`text-[10px] font-medium tabular-nums ${dark ? "text-slate-500" : "text-slate-400"}`}>
              NSE F&amp;O{snapshot.prevClose != null ? ` · Prev ₹${snapshot.prevClose.toFixed(1)}` : ""}
            </div>
          </div>
        </div>
      </td>

      {/* LTP / Change */}
      <td className="px-2 py-2.5 text-right tabular-nums">
        <div
          className={`text-xs font-extrabold transition-colors ${
            flash === "up"
              ? "text-emerald-400"
              : flash === "down"
                ? "text-rose-400"
                : dark
                  ? "text-white"
                  : "text-slate-950"
          }`}
        >
          ₹{ltp.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </div>
        {change ? (
          <div className="mt-0.5 inline-flex items-center gap-1">
            <span
              className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                isUp
                  ? dark
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "bg-emerald-50 text-emerald-700"
                  : dark
                    ? "bg-rose-500/15 text-rose-300"
                    : "bg-rose-50 text-rose-700"
              }`}
            >
              {isUp ? "+" : ""}
              {change.changePct.toFixed(2)}%
            </span>
          </div>
        ) : (
          <span className={`text-[10px] ${dark ? "text-slate-500" : "text-slate-400"}`}>—</span>
        )}
      </td>

      {/* Intraday Trend + Day Range */}
      <td className="hidden px-3 py-2.5 md:table-cell">
        <div className="flex flex-col gap-1">
          <div className="h-[22px] w-[104px]">
            <Sparkline data={history} baseline={snapshot.prevClose} width={104} height={22} filled dark={dark} />
          </div>
          {rangePct !== null && (
            <div className="flex w-[104px] items-center gap-1.5">
              <span className={`text-[9px] tabular-nums ${dark ? "text-slate-500" : "text-slate-400"}`}>
                {snapshot.dayLow?.toFixed(0)}
              </span>
              <div className={`relative h-1 flex-1 overflow-hidden rounded-full ${dark ? "bg-slate-800" : "bg-slate-200"}`}>
                <div
                  className={`h-full rounded-full ${isUp ? "bg-emerald-400" : "bg-rose-400"}`}
                  style={{ width: `${rangePct}%` }}
                />
              </div>
              <span className={`text-[9px] tabular-nums ${dark ? "text-slate-500" : "text-slate-400"}`}>
                {snapshot.dayHigh?.toFixed(0)}
              </span>
            </div>
          )}
        </div>
      </td>

      {/* Bid / Ask */}
      <td className="hidden px-2 py-2.5 text-right tabular-nums lg:table-cell">
        <div className={`text-[11px] font-semibold ${dark ? "text-slate-200" : "text-slate-700"}`}>
          {snapshot.bid?.toFixed(2) ?? "—"} <span className="opacity-40">/</span> {snapshot.ask?.toFixed(2) ?? "—"}
        </div>
        <div className={`text-[10px] ${dark ? "text-slate-500" : "text-slate-400"}`}>
          {spread !== null ? `Spread ₹${spread.toFixed(2)}` : "Quote unavailable"}
        </div>
      </td>

      {/* Volume */}
      <td className="px-2 py-2.5 text-right tabular-nums">
        <div className={`text-[11px] font-bold ${dark ? "text-slate-200" : "text-slate-800"}`}>
          {compactVolume(snapshot.volume)}
        </div>
        <div className={`hidden text-[10px] sm:block ${dark ? "text-slate-500" : "text-slate-400"}`}>
          {formatNumber(snapshot.volume)}
        </div>
      </td>

      {/* Actions */}
      <td className="py-2.5 pl-2 pr-4 text-right">
        <span className="inline-flex items-center justify-end gap-1.5">
          <OiChainButton symbol={snapshot.symbol} variant="icon" />
          <span
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
              dark
                ? "border-[#272c38] bg-[#12151c] text-slate-400 group-hover:border-blue-500/40 group-hover:text-blue-400"
                : "border-slate-200 bg-slate-50 text-slate-500 group-hover:border-blue-300 group-hover:text-blue-700"
            }`}
            aria-label={`View ${snapshot.symbol}`}
          >
            <ArrowRight size={13} />
          </span>
        </span>
      </td>
    </tr>
  );
}
