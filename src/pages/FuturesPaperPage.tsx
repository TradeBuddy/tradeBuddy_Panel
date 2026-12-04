import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CircleCheck, CircleX, Wallet } from "lucide-react";
import {
  useCancelPaperOrderMutation, useClosePaperPositionMutation, useGetFuturesMarketDataQuery, useGetFuturesStatusQuery, useGetPaperAccountQuery,
  useGetPaperHistoryQuery, useGetPaperOrdersQuery, usePlacePaperOrderMutation, usePreviewPaperOrderMutation, useResetPaperAccountMutation,
  useRollPaperPositionMutation, type PaperOrderInput, type PaperPreviewDto,
} from "../api/futuresApi";
import { FuturesGuard, inr, pnlTone, rupees } from "../features/futures/FuturesGuard";
import { FuturesAutoPilot } from "../features/futures/FuturesAutoPilot";

/**
 * Futures paper trading - a virtual account separate from options paper trading. Orders fill against the live order
 * book (not the last price), stops and targets exit at the executable price, and positions are marked to market daily.
 */

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const errText = (e: unknown) => (e as { message?: string })?.message ?? "Request failed";

function Stat({ label, value, tone = "text-ink", hint }: { label: string; value: string; tone?: string; hint?: string }) {
  return <div className="rounded-lg border border-border p-3" title={hint}><div className="text-[11px] text-ink-muted">{label}</div><div className={`text-base font-bold ${tone}`}>{value}</div></div>;
}

function OrderTicket() {
  const [params] = useSearchParams();
  const { data: market } = useGetFuturesMarketDataQuery({ contracts: ["CURRENT", "NEXT"] }, { pollingInterval: 15_000, skipPollingIfUnfocused: true });
  const contracts = useMemo(() => (market?.underlyings ?? []).flatMap((u) => u.contracts), [market]);
  const [form, setForm] = useState({
    instrumentKey: params.get("instrumentKey") ?? "", side: (params.get("side") as "BUY" | "SELL") ?? "BUY", lots: 1, orderType: "MARKET" as "MARKET" | "LIMIT",
    limitPrice: "", stopLoss: params.get("stop") ?? "", target: params.get("target") ?? "",
  });
  const predictionId = params.get("predictionId");
  const [clientOrderId, setClientOrderId] = useState(newId);
  const [preview, setPreview] = useState<PaperPreviewDto | null>(null);
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const [runPreview, { isLoading: previewing }] = usePreviewPaperOrderMutation();
  const [place, { isLoading: placing }] = usePlacePaperOrderMutation();
  const quote = contracts.find((c) => c.instrumentKey === form.instrumentKey);

  useEffect(() => { setPreview(null); }, [form]);
  useEffect(() => { if (!form.instrumentKey && contracts.length) setForm((f) => ({ ...f, instrumentKey: contracts[0].instrumentKey })); }, [contracts, form.instrumentKey]);

  const input = (): PaperOrderInput => ({
    clientOrderId, instrumentKey: form.instrumentKey, side: form.side, lots: form.lots, orderType: form.orderType,
    limitPrice: form.orderType === "LIMIT" && form.limitPrice ? Number(form.limitPrice) : null,
    stopLoss: form.stopLoss ? Number(form.stopLoss) : null, target: form.target ? Number(form.target) : null, predictionId,
  });

  const doPreview = async () => {
    setMessage(null);
    try { setPreview(await runPreview({ ...input(), clientOrderId: `preview-${newId()}` }).unwrap()); } catch (e) { setMessage({ text: errText(e), tone: "error" }); }
  };
  const doPlace = async () => {
    setMessage(null);
    try {
      const { order } = await place(input()).unwrap();
      if (order.status === "REJECTED") setMessage({ text: `Rejected: ${order.rejectReason}`, tone: "error" });
      else setMessage({ text: order.status === "PENDING" ? "Limit order placed - it fills when the book reaches your price." : `${order.status === "PARTIALLY_FILLED" ? "Partly filled" : "Filled"}: ${order.filledQty} @ ${inr(Number(order.avgFillPrice))}${order.rejectReason ? ` (${order.rejectReason})` : ""}`, tone: "ok" });
      setClientOrderId(newId());
      setPreview(null);
    } catch (e) { setMessage({ text: errText(e), tone: "error" }); }
  };

  return (
    <section className="card p-4" aria-labelledby="ticket-title">
      <h2 id="ticket-title" className="m-0 text-base font-bold text-ink">New paper order</h2>
      {predictionId && <p className="m-0 mt-1 text-xs text-ink-muted">Pre-filled from a Futures Radar research candidate - check every field before placing.</p>}
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <label className="text-xs text-ink-muted">Contract
          <select className="sb-input mt-1" value={form.instrumentKey} onChange={(e) => setForm({ ...form, instrumentKey: e.target.value })}>
            {contracts.map((c) => <option key={c.instrumentKey} value={c.instrumentKey}>{c.underlying} · {c.contractMonth === "CURRENT" ? "Current" : "Next"} ({c.expiry})</option>)}
          </select>
        </label>
        <div className="text-xs text-ink-muted">Market
          <div className="mt-1 rounded-lg border border-border p-2 text-sm text-ink">{quote ? <>Bid {inr(quote.bid)} · Ask {inr(quote.ask)} · LTP {inr(quote.ltp)} · Lot {quote.lotSize}</> : "No quote"}</div>
        </div>
        <div className="text-xs text-ink-muted">Side
          <div className="mt-1 inline-flex overflow-hidden rounded-lg border border-border" role="group" aria-label="Side">
            {(["BUY", "SELL"] as const).map((s) => <button key={s} type="button" aria-pressed={form.side === s} onClick={() => setForm({ ...form, side: s })} className={`px-4 py-1.5 text-sm font-bold ${form.side === s ? (s === "BUY" ? "bg-profit text-white" : "bg-loss text-white") : "bg-surface text-ink-muted"}`}>{s}</button>)}
          </div>
        </div>
        <label className="text-xs text-ink-muted">Lots<input type="number" min={1} className="sb-input mt-1" value={form.lots} onChange={(e) => setForm({ ...form, lots: Math.max(1, Number(e.target.value) || 1) })} />{quote && <span className="text-[11px]">= {form.lots * quote.lotSize} units</span>}</label>
        <label className="text-xs text-ink-muted">Order type
          <select className="sb-input mt-1" value={form.orderType} onChange={(e) => setForm({ ...form, orderType: e.target.value as "MARKET" | "LIMIT" })}><option value="MARKET">Market (fills against the book)</option><option value="LIMIT">Limit</option></select>
        </label>
        {form.orderType === "LIMIT" && <label className="text-xs text-ink-muted">Limit price<input inputMode="decimal" className="sb-input mt-1" value={form.limitPrice} onChange={(e) => setForm({ ...form, limitPrice: e.target.value })} /></label>}
        <label className="text-xs text-ink-muted">Stop-loss (required)<input inputMode="decimal" className="sb-input mt-1" value={form.stopLoss} onChange={(e) => setForm({ ...form, stopLoss: e.target.value })} placeholder={form.side === "BUY" ? "below entry" : "above entry"} /></label>
        <label className="text-xs text-ink-muted">Target (optional)<input inputMode="decimal" className="sb-input mt-1" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} /></label>
      </div>
      <div className="mt-3 flex gap-2">
        <button type="button" className="btn-secondary" onClick={doPreview} disabled={!form.instrumentKey || previewing}>{previewing ? "Checking…" : "Preview"}</button>
        <button type="button" className="btn-primary" onClick={doPlace} disabled={!form.instrumentKey || !form.stopLoss || placing}>{placing ? "Placing…" : `Place paper ${form.side}`}</button>
      </div>
      {preview && (
        <div className="mt-3 rounded-lg border border-border p-3 text-xs" aria-label="Order checks">
          <div className="mb-1 text-sm">Fill ≈ <strong>{inr(preview.expectedFillPrice)}</strong> · margin ≈ <strong>{rupees(preview.estimatedMargin)}</strong> (estimate) · entry charges ≈ {rupees(preview.estimatedEntryCharges)} · planned risk {rupees(preview.plannedRisk)}</div>
          <ul className="m-0 list-none space-y-0.5 p-0">
            {preview.checks.map((c) => <li key={c.check} className="flex items-start gap-1.5">{c.passed ? <CircleCheck size={14} className="text-profit" /> : <CircleX size={14} className="text-loss" />}<span><strong>{c.check}</strong> — {c.detail}</span></li>)}
          </ul>
        </div>
      )}
      {message && <p role="alert" className={`m-0 mt-2 text-sm ${message.tone === "ok" ? "text-profit" : "text-loss"}`}>{message.text}</p>}
    </section>
  );
}

function PaperContent() {
  const { data, error } = useGetPaperAccountQuery(undefined, { pollingInterval: 10_000, skipPollingIfUnfocused: true });
  const { data: orders } = useGetPaperOrdersQuery(undefined, { pollingInterval: 15_000, skipPollingIfUnfocused: true });
  const { data: history } = useGetPaperHistoryQuery(undefined, { pollingInterval: 30_000, skipPollingIfUnfocused: true });
  const { data: status } = useGetFuturesStatusQuery();
  const [close] = useClosePaperPositionMutation();
  const [roll] = useRollPaperPositionMutation();
  const [cancel] = useCancelPaperOrderMutation();
  const [reset] = useResetPaperAccountMutation();
  const [capital, setCapital] = useState("1000000");
  const [notice, setNotice] = useState<string | null>(null);
  const act = async (fn: () => Promise<unknown>, ok: string) => { setNotice(null); try { await fn(); setNotice(ok); } catch (e) { setNotice(errText(e)); } };
  const a = data?.account;

  return (
    <div className="page p-4 md:p-6">
      <div className="page-header">
        <div>
          <h1 className="flex items-center gap-2"><Wallet size={22} className="text-primary" />Futures paper trading</h1>
          <p className="page-subtitle">A virtual futures account, separate from your options trades. Orders fill against the live order book; stops exit at the price actually available, which can be worse than the stop in a fast move.</p>
        </div>
      </div>
      {error && <section className="card mb-4 p-4 text-sm text-loss">Couldn't load the paper account. {errText(error)}</section>}
      {a && (
        <section className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-6">
          <Stat label="Equity" value={rupees(a.equity)} />
          <Stat label="Cash" value={rupees(a.cash)} />
          <Stat label="Open P&L" value={rupees(a.unrealized)} tone={pnlTone(a.unrealized)} />
          <Stat label="Today" value={rupees(a.todayPnl)} tone={pnlTone(a.todayPnl)} />
          <Stat label="Margin blocked" value={rupees(a.blockedMargin)} hint={a.marginNote} />
          <Stat label="Available" value={rupees(a.available)} />
        </section>
      )}
      {a && <p className="m-0 mb-3 text-[11px] text-ink-faint">{a.marginNote} Starting capital {rupees(a.startingCapital)} · charges paid {rupees(a.chargesPaid)} · {a.closedTrades} closed trades{a.lastSettledDate ? ` · last daily settlement ${a.lastSettledDate}` : ""}</p>}
      {notice && <p role="status" className="m-0 mb-3 text-sm text-ink">{notice}</p>}
      <FuturesAutoPilot />

      <div className="mb-4"><OrderTicket /></div>

      <section className="card mb-4 p-4">
        <h2 className="m-0 text-base font-bold text-ink">Open positions</h2>
        {data && data.positions.length === 0 && <p className="empty-state">No open positions.</p>}
        {data && data.positions.length > 0 && (
          <div className="mt-2 overflow-x-auto">
            <table className="data-table w-full text-sm">
              <thead><tr><th>Contract</th><th>Side</th><th className="text-right">Qty</th><th className="text-right">Entry</th><th className="text-right">Mark</th><th className="text-right">Stop / Target</th><th className="text-right">P&amp;L</th><th className="text-right">Margin</th><th aria-label="Actions" /></tr></thead>
              <tbody>
                {data.positions.map((p) => (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap"><span className="font-semibold text-ink">{p.underlying}</span><div className="text-[11px] text-ink-faint">{p.tradingSymbol} · {p.tradingDaysToExpiry}d</div></td>
                    <td className={p.direction === "LONG" ? "font-bold text-profit" : "font-bold text-loss"}>{p.direction}</td>
                    <td className="text-right">{p.quantity}<div className="text-[11px] text-ink-faint">{p.lots} lot</div></td>
                    <td className="text-right">{inr(p.avgEntryPrice)}</td>
                    <td className="text-right" title="Executable exit price: bid for a long, ask for a short">{inr(p.mark)}</td>
                    <td className="whitespace-nowrap text-right text-xs">{inr(p.stopLoss)} / {inr(p.target)}</td>
                    <td className={`text-right ${pnlTone(p.totalPnl)}`}>{rupees(p.totalPnl)}<div className="text-[11px] text-ink-faint">charges {rupees(p.charges)}</div></td>
                    <td className="text-right text-xs">{rupees(p.blockedMargin)}</td>
                    <td className="whitespace-nowrap text-right">
                      <button type="button" className="card-action" onClick={() => act(() => close(p.id).unwrap(), "Position closed")}>Close</button>
                      {status?.features.FUTURES_ROLLOVER_ENABLED && <button type="button" className="card-action ml-1" onClick={() => act(() => roll(p.id).unwrap(), "Rolled to next month")}>Roll</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card mb-4 p-4">
        <h2 className="m-0 text-base font-bold text-ink">Orders</h2>
        {orders && orders.length === 0 && <p className="empty-state">No orders yet.</p>}
        {orders && orders.length > 0 && (
          <div className="mt-2 overflow-x-auto">
            <table className="data-table w-full text-sm">
              <thead><tr><th>Time</th><th>Contract</th><th>Side</th><th>Type</th><th className="text-right">Qty</th><th>Status</th><th className="text-right">Fill</th><th>Note</th><th aria-label="Actions" /></tr></thead>
              <tbody>
                {orders.slice(0, 50).map((o) => (
                  <tr key={o.id}>
                    <td className="whitespace-nowrap text-xs">{new Date(o.createdAt).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}</td>
                    <td className="text-xs">{o.tradingSymbol}</td>
                    <td className={o.side === "BUY" ? "text-profit" : "text-loss"}>{o.side} <span className="text-[11px] text-ink-faint">{o.intent.toLowerCase()}</span></td>
                    <td className="text-xs">{o.orderType}</td>
                    <td className="text-right">{o.filledQty}/{o.quantity}</td>
                    <td className="text-xs">{o.status}</td>
                    <td className="text-right text-xs">{o.avgFillPrice ? inr(Number(o.avgFillPrice)) : "—"}</td>
                    <td className="max-w-[260px] text-[11px] text-ink-muted">{o.rejectReason ?? ""}</td>
                    <td>{o.status === "PENDING" && <button type="button" className="card-action" onClick={() => act(() => cancel(o.id).unwrap(), "Order cancelled")}>Cancel</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card mb-4 p-4">
        <h2 className="m-0 text-base font-bold text-ink">Closed trades</h2>
        {history && history.length === 0 && <p className="empty-state">No closed trades yet.</p>}
        {history && history.length > 0 && (
          <div className="mt-2 overflow-x-auto">
            <table className="data-table w-full text-sm">
              <thead><tr><th>Closed</th><th>Contract</th><th>Side</th><th className="text-right">Entry → Exit</th><th>Reason</th><th className="text-right">Gross</th><th className="text-right">Charges</th><th className="text-right">Net</th><th className="text-right">R</th></tr></thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="whitespace-nowrap text-xs">{h.closedAt ? new Date(h.closedAt).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" }) : "—"}</td>
                    <td className="text-xs">{h.tradingSymbol}</td>
                    <td className={h.direction === "LONG" ? "text-profit" : "text-loss"}>{h.direction}</td>
                    <td className="whitespace-nowrap text-right text-xs">{inr(h.entryPrice)} → {inr(h.exitPrice)}</td>
                    <td className="text-xs">{h.exitReason}</td>
                    <td className={`text-right ${pnlTone(h.grossPnl)}`}>{rupees(h.grossPnl)}</td>
                    <td className="text-right text-xs">{rupees(h.charges)}</td>
                    <td className={`text-right font-semibold ${pnlTone(h.netPnl)}`}>{rupees(h.netPnl)}</td>
                    <td className="text-right text-xs">{h.rMultiple === null ? "—" : h.rMultiple.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card p-4">
        <h2 className="m-0 text-base font-bold text-ink">Virtual capital</h2>
        <p className="m-0 mt-1 text-xs text-ink-muted">Resetting starts the account again with this capital. Only possible with no open positions; history is kept.</p>
        <div className="mt-2 flex gap-2">
          <input aria-label="Capital" inputMode="numeric" className="sb-input !w-48" value={capital} onChange={(e) => setCapital(e.target.value)} />
          <button type="button" className="btn-secondary" onClick={() => act(() => reset(Number(capital)).unwrap(), "Account reset")}>Reset account</button>
        </div>
      </section>
    </div>
  );
}

export function FuturesPaperPage() {
  return <FuturesGuard feature="FUTURES_PAPER_TRADING_ENABLED"><PaperContent /></FuturesGuard>;
}
