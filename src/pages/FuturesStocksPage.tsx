import { useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ChartCandlestick, ChartLine, Crosshair, Search, ShoppingCart } from "lucide-react";
import {
  useGetFuturesMarketDataQuery, useGetFuturesRadarQuery, useGetFuturesStatusQuery,
  type FuturesPredictionDto, type FuturesQuoteDto, type FuturesUnderlyingDto,
} from "../api/futuresApi";
import { uiStatus } from "./FuturesRadarPage";
import { inr, pnlTone, titleCase } from "../features/futures/FuturesGuard";
import { FuturesTradeDialog, type TradeTicketInput } from "../features/futures/FuturesTradeDialog";

/**
 * Futures (sidebar): every stock and index with futures - click one for all its contracts (current / next / far month)
 * with price, OI, basis, spread, lot size and expiry, its Radar read, and a Trade button (paper trading).
 */

const MONTH_LABEL: Record<FuturesQuoteDto["contractMonth"], string> = { CURRENT: "Current month", NEXT: "Next month", FAR: "Far month" };
const pct = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`);
const big = (v: number | null | undefined) => (v === null || v === undefined ? "—" : v >= 1e7 ? `${(v / 1e7).toFixed(2)} Cr` : v >= 1e5 ? `${(v / 1e5).toFixed(2)} L` : v.toLocaleString("en-IN"));
const buildupTone = (b: string) => (b === "LONG_BUILDUP" || b === "SHORT_COVERING" ? "text-profit" : b === "SHORT_BUILDUP" || b === "LONG_UNWINDING" ? "text-loss" : "text-ink-muted");

function useMarket() {
  return useGetFuturesMarketDataQuery({ contracts: ["CURRENT", "NEXT", "FAR"] }, { pollingInterval: 15_000, skipPollingIfUnfocused: true });
}

function ticketFor(q: FuturesQuoteDto, side: "BUY" | "SELL", p?: FuturesPredictionDto | null): TradeTicketInput {
  const planned = p && p.entryRange.minimum !== null;
  return {
    instrument: q.underlying, instrumentKey: q.instrumentKey, contract: q.tradingSymbol, side, lotSize: q.lotSize, price: q.ltp,
    stopLoss: planned ? p!.stopLoss : null, target: planned ? p!.targets[1]?.level ?? p!.targets[0]?.level ?? null : null,
    predictionId: p && p.signal !== "NO_TRADE" && q.contractMonth === "CURRENT" ? p.predictionId : null,
    status: p?.classification && uiStatus(p) ? `${titleCase(uiStatus(p)!)} · ${p.classification.direction === "NEUTRAL" ? "no direction" : p.classification.direction}` : null,
    strategy: p?.strategyName ?? p?.classification?.candidateStrategyId ?? null,
    entry: planned ? `${inr(p!.entryRange.minimum)}–${inr(p!.entryRange.maximum)}` : null,
    targets: planned ? p!.targets.map((t) => t.level) : [], riskPerLot: planned ? p!.plannedRisk : null, rewardRisk: planned ? p!.netRewardRisk : null,
    reason: p?.classification?.reasons[0]?.message ?? null,
  };
}

/** /futures - every underlying with futures. */
export function FuturesStocksPage() {
  const navigate = useNavigate();
  const { data: status, isLoading: statusLoading } = useGetFuturesStatusQuery();
  const { data, isLoading, error } = useMarket();
  const [q, setQ] = useState("");
  const [segment, setSegment] = useState<"ALL" | "INDEX" | "STOCK">("ALL");
  const rows = useMemo(() => (data?.underlyings ?? [])
    .filter((u) => (segment === "ALL" || u.segment === segment) && u.underlying.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => Number(b.segment === "INDEX") - Number(a.segment === "INDEX") || a.underlying.localeCompare(b.underlying)), [data, q, segment]);

  if (statusLoading) return <div className="page p-6"><p className="empty-state">Loading…</p></div>;
  if (!status?.enabled) return <Navigate to="/" replace />;
  return (
    <div className="page p-4 md:p-6">
      <header className="page-header">
        <div>
          <h1 className="flex items-center gap-2"><ChartCandlestick size={22} className="text-primary" />Futures</h1>
          <p className="page-subtitle">Every index and stock with futures. Click one to see all its contracts, price, open interest and expiry.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {status.features.FUTURES_PREDICTION_ENABLED && <Link to="/futures/signals" className="sb-btn sb-btn-outline inline-flex items-center gap-1.5 text-2xs no-underline">Signal history</Link>}
          {status.features.FUTURES_RADAR_ENABLED && <Link to="/futures/radar" className="btn-primary inline-flex items-center gap-1.5 text-2xs no-underline"><Crosshair size={13} /> Futures signals</Link>}
        </div>
      </header>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="relative">
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint" aria-hidden />
          <input className="sb-input pl-8" placeholder="Search stock or index" aria-label="Search futures" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className="inline-flex overflow-hidden rounded-lg border border-border" role="group" aria-label="Segment">
          {(["ALL", "INDEX", "STOCK"] as const).map((s) => (
            <button key={s} type="button" aria-pressed={segment === s} onClick={() => setSegment(s)} className={`px-3 py-1.5 text-xs font-semibold ${segment === s ? "bg-primary text-white" : "bg-surface text-ink-muted"}`}>{s === "ALL" ? "All" : s === "INDEX" ? "Index" : "Stocks"}</button>
          ))}
        </div>
        <span className="ml-auto text-2xs text-ink-faint">{rows.length} with futures{data?.status.marketOpen === false ? " · market closed - last prices" : ""}</span>
      </div>

      {error && <p className="card p-4 text-sm text-loss" role="alert">Couldn&apos;t load futures prices. {(error as { message?: string }).message ?? ""}</p>}
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-2xs uppercase tracking-wide text-ink-faint">
              <th className="px-3 py-2">Name</th><th className="px-3 py-2 text-right">Futures price</th><th className="px-3 py-2 text-right">Change</th>
              <th className="px-3 py-2 text-right">Open interest</th><th className="px-3 py-2 text-right">OI change</th><th className="px-3 py-2">Activity</th>
              <th className="px-3 py-2 text-right">Lot</th><th className="px-3 py-2">Expiry</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && <tr><td colSpan={8} className="px-3 py-6 text-center text-ink-muted">Loading…</td></tr>}
            {rows.map((u) => {
              const c = u.contracts.find((x) => x.contractMonth === "CURRENT") ?? u.contracts[0];
              if (!c) return null;
              return (
                <tr key={u.underlying} className="cursor-pointer border-b border-border last:border-0 hover:bg-surface-alt" onClick={() => navigate(`/futures/stock/${encodeURIComponent(u.underlying)}`)}>
                  <td className="px-3 py-2">
                    <Link to={`/futures/stock/${encodeURIComponent(u.underlying)}`} className="font-bold text-ink no-underline hover:text-primary" onClick={(e) => e.stopPropagation()}>{u.underlying}</Link>
                    <span className="ml-2 text-2xs text-ink-faint">{u.segment === "INDEX" ? "Index" : "Stock"} · {u.contracts.length} contracts</span>
                  </td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">{inr(c.ltp)}</td>
                  <td className={`px-3 py-2 text-right tabular-nums ${pnlTone(c.changePct)}`}>{pct(c.changePct)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{big(c.oi)}</td>
                  <td className={`px-3 py-2 text-right tabular-nums ${pnlTone(c.oiChangePct)}`}>{pct(c.oiChangePct)}</td>
                  <td className={`px-3 py-2 text-xs font-semibold ${buildupTone(c.oiBuildup)}`}>{c.oiBuildup === "UNAVAILABLE" ? "—" : titleCase(c.oiBuildup)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{c.lotSize.toLocaleString("en-IN")}</td>
                  <td className="px-3 py-2 text-xs">{c.expiry} <span className="text-ink-faint">({Math.max(0, Math.ceil(c.calendarDaysToExpiry))}d)</span></td>
                </tr>
              );
            })}
            {!isLoading && rows.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-center text-ink-muted">{data?.underlyings.length ? "Nothing matches the search." : "No futures prices yet - they appear once futures market data is running."}</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-2xs text-ink-faint">Futures use margin and can lose more than you put in. Prices refresh every 15 seconds.</p>
    </div>
  );
}

function SignalCard({ label, p, onTrade }: { label: string; p: FuturesPredictionDto | undefined; onTrade: (p: FuturesPredictionDto) => void }) {
  if (!p) return <div className="rounded-lg border border-border p-3 text-xs text-ink-muted"><div className="font-semibold text-ink">{label}</div>No read yet.</div>;
  const c = p.classification;
  const planned = p.entryRange.minimum !== null;
  return (
    <div className="rounded-lg border border-border p-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-ink">{label}</span>
        {uiStatus(p) && <span className={`radar-status ${uiStatus(p) === "READY" ? "ready" : uiStatus(p) === "WATCH" ? "watch" : "invalidated"}`}><i />{titleCase(uiStatus(p)!)}</span>}
      </div>
      <div className="mt-1 text-sm font-bold">{c && c.direction !== "NEUTRAL" ? (c.direction === "BUY" ? "Leaning BUY" : "Leaning SELL") : "No direction"}{p.strategyName || c?.candidateStrategyId ? <span className="font-normal text-ink-muted"> · {p.strategyName ?? c?.candidateStrategyId}</span> : null}</div>
      {planned && <div className="mt-1 text-ink-muted">Entry {inr(p.entryRange.minimum)}–{inr(p.entryRange.maximum)} · SL <span className="text-loss">{inr(p.stopLoss)}</span> · T1 <span className="text-profit">{inr(p.targets[0]?.level)}</span></div>}
      {c?.reasons[0] && <div className="mt-1 text-ink-faint">{c.reasons[0].message}</div>}
      {planned && c && c.direction !== "NEUTRAL" && <button type="button" className="sb-btn sb-btn-outline mt-2 text-2xs" onClick={() => onTrade(p)}>Trade this plan (paper)</button>}
    </div>
  );
}

/** /futures/stock/:underlying - all contracts of one stock / index, its Radar read and Trade. */
export function FuturesStockPage() {
  const { underlying = "" } = useParams();
  const symbol = decodeURIComponent(underlying);
  const { data: status } = useGetFuturesStatusQuery();
  const { data, isLoading } = useMarket();
  const radarOn = !!status?.features.FUTURES_RADAR_ENABLED;
  const swing = useGetFuturesRadarQuery({ profile: "SWING" }, { skip: !radarOn, pollingInterval: 60_000, skipPollingIfUnfocused: true });
  const intraday = useGetFuturesRadarQuery({ profile: "INTRADAY" }, { skip: !radarOn, pollingInterval: 60_000, skipPollingIfUnfocused: true });
  const [ticket, setTicket] = useState<TradeTicketInput | null>(null);
  const u: FuturesUnderlyingDto | undefined = data?.underlyings.find((x) => x.underlying === symbol);
  const current = u?.contracts.find((c) => c.contractMonth === "CURRENT") ?? u?.contracts[0];
  const swingRead = swing.data?.items.find((p) => p.instrument === symbol);
  const intradayRead = intraday.data?.items.find((p) => p.instrument === symbol);
  const paperOn = !!status?.features.FUTURES_PAPER_TRADING_ENABLED;

  const tradeFrom = (p: FuturesPredictionDto) => {
    if (!current) return;
    const side = p.classification?.direction === "SELL" ? "SELL" : p.signal === "SELL" ? "SELL" : "BUY";
    setTicket(ticketFor(current, side, p));
  };

  return (
    <div className="page p-4 md:p-6">
      <Link to="/futures" className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-primary no-underline"><ArrowLeft size={13} /> All futures</Link>
      <header className="page-header">
        <div>
          <h1 className="flex items-center gap-2">{symbol} <span className="text-base font-normal text-ink-muted">futures</span></h1>
          <p className="page-subtitle">
            {u ? <>Spot {inr(u.spot)}{current ? <> · futures {inr(current.ltp)} <span className={pnlTone(current.changePct)}>{pct(current.changePct)}</span></> : null}{u.rolloverPct !== null ? ` · rollover ${u.rolloverPct.toFixed(1)}%` : ""}</> : isLoading ? "Loading…" : "No futures data for this name."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/instrument/${encodeURIComponent(symbol)}`} className="sb-btn sb-btn-outline inline-flex items-center gap-1.5 text-2xs no-underline"><ChartLine size={13} /> Chart</Link>
          {paperOn && current && (
            <>
              <button type="button" className="sb-btn sb-btn-primary inline-flex items-center gap-1.5 text-2xs" onClick={() => setTicket(ticketFor(current, "BUY", swingRead))}><ShoppingCart size={13} /> Buy</button>
              <button type="button" className="sb-btn sb-btn-danger text-2xs" onClick={() => setTicket(ticketFor(current, "SELL", swingRead))}>Sell</button>
            </>
          )}
        </div>
      </header>

      {u && (
        <>
          <section className="card mb-4 overflow-x-auto p-0" aria-label="Contracts">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-2xs uppercase tracking-wide text-ink-faint">
                  <th className="px-3 py-2">Contract</th><th className="px-3 py-2 text-right">Price</th><th className="px-3 py-2 text-right">Change</th>
                  <th className="px-3 py-2 text-right">Bid / Ask</th><th className="px-3 py-2 text-right">Volume</th><th className="px-3 py-2 text-right">Open interest</th>
                  <th className="px-3 py-2 text-right">OI change</th><th className="px-3 py-2">Activity</th><th className="px-3 py-2 text-right">Basis</th>
                  <th className="px-3 py-2 text-right">Lot · value</th><th className="px-3 py-2">Expiry</th>{paperOn && <th className="px-3 py-2" />}
                </tr>
              </thead>
              <tbody>
                {u.contracts.map((c) => (
                  <tr key={c.instrumentKey} className="border-b border-border last:border-0">
                    <td className="px-3 py-2"><div className="font-semibold">{MONTH_LABEL[c.contractMonth]}</div><div className="text-2xs text-ink-faint">{c.tradingSymbol}</div></td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">{inr(c.ltp)}</td>
                    <td className={`px-3 py-2 text-right tabular-nums ${pnlTone(c.changePct)}`}>{pct(c.changePct)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{inr(c.bid)} / {inr(c.ask)}{c.spreadPct !== null && <div className="text-2xs text-ink-faint">spread {c.spreadPct.toFixed(3)}%</div>}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{big(c.volume)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{big(c.oi)}</td>
                    <td className={`px-3 py-2 text-right tabular-nums ${pnlTone(c.oiChangePct)}`}>{pct(c.oiChangePct)}</td>
                    <td className={`px-3 py-2 text-xs font-semibold ${buildupTone(c.oiBuildup)}`}>{c.oiBuildup === "UNAVAILABLE" ? "—" : titleCase(c.oiBuildup)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{inr(c.basis)}{c.basisPct !== null && <div className="text-2xs text-ink-faint">{c.basisPct.toFixed(2)}%</div>}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{c.lotSize.toLocaleString("en-IN")}<div className="text-2xs text-ink-faint">₹{big(c.ltp * c.lotSize)}</div></td>
                    <td className="px-3 py-2 text-xs">{c.expiry}<div className="text-2xs text-ink-faint">{Math.max(0, Math.ceil(c.calendarDaysToExpiry))} days left</div></td>
                    {paperOn && <td className="px-3 py-2"><button type="button" className="sb-btn sb-btn-outline text-2xs" aria-label={`Trade ${c.tradingSymbol}`} onClick={() => setTicket(ticketFor(c, "BUY", c.contractMonth === "CURRENT" ? swingRead : null))}>Trade</button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {radarOn && (
            <section className="card mb-4 p-4" aria-label="Radar read">
              <h2 className="m-0 mb-3 text-base font-bold text-ink">What the Radar says</h2>
              <div className="grid gap-3 md:grid-cols-2">
                <SignalCard label="Swing (a few days)" p={swingRead} onTrade={tradeFrom} />
                <SignalCard label="Intraday (same day)" p={intradayRead} onTrade={tradeFrom} />
              </div>
            </section>
          )}
        </>
      )}
      {ticket && <FuturesTradeDialog ticket={ticket} onClose={() => setTicket(null)} />}
    </div>
  );
}
