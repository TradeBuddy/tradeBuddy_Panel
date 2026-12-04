import { useEffect, useMemo, useRef } from "react";
import { ArrowLeft, ExternalLink, ListTree, TrendingDown, TrendingUp, X } from "lucide-react";
import { Link } from "react-router-dom";
import { useGetAllMarketDataQuery } from "../api/marketApi";
import { useGetPeersQuery } from "../api/oiApi";
import { useAppSelector } from "../app/hooks";
import { useMergedTick } from "../features/market/useMergedTick";
import { computeChange } from "../utils/priceChange";
import { OptionChainPanel } from "./OptionChainPanel";

const GROUP_LABEL: Record<string, string> = { INDICES: "Other indices" };

/** A peer's live % change, from the same bulk market snapshot + websocket ticks the watchlist uses. */
function PeerChip({ symbol, onSelect }: { symbol: string; onSelect: (symbol: string) => void }) {
  const { data: market } = useGetAllMarketDataQuery();
  const snapshot = market?.find((item) => item.symbol === symbol);
  const liveTick = useAppSelector((state) => (snapshot ? state.market.ticksByInstrumentKey[snapshot.instrumentKey] : undefined));
  const ltp = liveTick?.ltp ?? snapshot?.ltp ?? null;
  const change = ltp !== null ? computeChange(ltp, snapshot?.prevClose ?? null) : null;

  return (
    <button
      type="button"
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200/90 bg-slate-50/90 px-3 py-1 text-[0.7rem] font-bold text-slate-800 transition-all hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800 dark:border-[#363d4d] dark:bg-[#171b24] dark:text-slate-100 dark:hover:border-blue-500/50 dark:hover:bg-[#1d2536] dark:hover:text-blue-300 cursor-pointer"
      onClick={() => onSelect(symbol)}
      aria-label={`Open ${symbol} OI chain`}
      title={`Open ${symbol} OI chain`}
    >
      <strong>{symbol}</strong>
      {change && (
        <span
          className={`tabular-nums font-bold ${
            change.changePct >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"
          }`}
        >
          {change.changePct >= 0 ? "+" : ""}
          {change.changePct.toFixed(2)}%
        </span>
      )}
    </button>
  );
}

/**
 * Centered OI chain command modal for any symbol: live price header, peer
 * chips to hop to related underlyings (with Back), and the 2-column split
 * OptionChainPanel - OI analytics sidebar beside the full-height strike
 * ladder - without leaving the page.
 */
export function OiChainDrawer({
  symbol,
  previous,
  onPeer,
  onBack,
  onClose,
}: {
  symbol: string;
  previous: string | null;
  onPeer: (symbol: string) => void;
  onBack: () => void;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const { data: market } = useGetAllMarketDataQuery();
  const snapshot = useMemo(() => market?.find((item) => item.symbol === symbol), [market, symbol]);
  const { merged, isLive } = useMergedTick(snapshot);
  const change = merged ? computeChange(merged.ltp, merged.prevClose) : null;
  const { data: peerGroup } = useGetPeersQuery(symbol);
  const peers = (peerGroup?.peers ?? []).filter((peer) => peer !== symbol && peer !== previous);

  // Escape closes; the page underneath doesn't scroll while the modal is open.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const isUp = change ? change.change >= 0 : true;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-2.5 backdrop-blur-md sm:p-5"
      onClick={onClose}
    >
      <aside
        className="relative flex h-[92vh] w-full max-w-[1180px] flex-col overflow-hidden rounded-[22px] border border-slate-200 bg-slate-50 dark:border-[#272c38] dark:bg-[#0b101b] shadow-[0_32px_80px_-20px_rgba(6,10,19,0.55)] sm:h-[88vh]"
        role="dialog"
        aria-modal="true"
        aria-label={`${symbol} OI chain`}
        onClick={(event) => event.stopPropagation()}
      >
        {/* Top luminous gradient hairline */}
        <div className="h-[3px] w-full shrink-0 bg-gradient-to-r from-indigo-500 via-blue-500 to-emerald-500" aria-hidden />

        {/* Adaptive Command Header */}
        <header className="relative shrink-0 border-b border-slate-200 bg-white px-4 py-3 text-slate-900 dark:border-[#272c38] dark:bg-[#101624] dark:text-slate-50 sm:px-6 sm:py-3.5">
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3.5">
              {previous && (
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-[0.68rem] font-bold text-slate-700 transition-colors hover:bg-slate-200 dark:border-white/15 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/20 cursor-pointer"
                  onClick={onBack}
                  aria-label={`Back to ${previous}`}
                >
                  <ArrowLeft size={13} /> {previous}
                </button>
              )}

              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200 dark:bg-blue-400/15 dark:text-blue-400 dark:ring-blue-400/30">
                  <ListTree size={17} />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="m-0 text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                      {symbol}
                    </h2>
                    {isLive && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[0.58rem] font-extrabold uppercase tracking-wider text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-400/15 dark:text-emerald-200"
                        title="Live"
                      >
                        <span className="relative flex h-1.5 w-1.5">
                          <i className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                          <i className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        </span>
                        Live
                      </span>
                    )}
                  </div>
                  <p className="m-0 text-[0.62rem] font-bold uppercase tracking-[0.14em] text-indigo-600 dark:text-blue-400/90">
                    Option Chain &amp; OI Analysis
                  </p>
                </div>
              </div>

              {merged && (
                <div className="flex flex-wrap items-center gap-2 border-l border-slate-200 pl-3.5 dark:border-white/15">
                  <strong className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums">
                    {merged.ltp.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </strong>
                  {change && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-2xs font-bold tabular-nums ${
                        isUp
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-200"
                          : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-rose-200"
                      }`}
                    >
                      {isUp ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                      {change.change >= 0 ? "+" : ""}
                      {change.change.toFixed(2)} ({change.changePct >= 0 ? "+" : ""}
                      {change.changePct.toFixed(2)}%)
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Link
                to={`/option-chain?symbol=${encodeURIComponent(symbol)}`}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 no-underline transition-all hover:bg-slate-100 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
                onClick={onClose}
              >
                <ExternalLink size={13} /> Full page
              </Link>
              <button
                type="button"
                ref={closeRef}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition-all hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:border-white/15 dark:bg-white/10 dark:text-slate-200 dark:hover:border-rose-400/40 dark:hover:bg-rose-500/20 dark:hover:text-white cursor-pointer"
                onClick={onClose}
                aria-label="Close OI chain"
              >
                <X size={17} />
              </button>
            </div>
          </div>
        </header>

        {/* Peers Ribbon */}
        {peers.length > 0 && (
          <div className="flex shrink-0 items-center gap-3 border-b border-slate-200 bg-slate-100/70 px-4 py-2 dark:border-[#272c38] dark:bg-[#121826] sm:px-6">
            <span className="shrink-0 text-[0.62rem] font-extrabold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-400">
              {peerGroup?.group ? GROUP_LABEL[peerGroup.group] ?? `${peerGroup.group} peers` : "Peers"}
            </span>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {peers.map((peer) => (
                <PeerChip key={peer} symbol={peer} onSelect={onPeer} />
              ))}
            </div>
          </div>
        )}

        {/* Split Modal Workspace */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3 sm:p-4 lg:overflow-hidden">
          <OptionChainPanel
            key={symbol}
            underlyingSymbol={symbol}
            underlyingPrice={merged?.ltp}
            underlyingChange={change}
            compact
          />
        </div>
      </aside>
    </div>
  );
}
