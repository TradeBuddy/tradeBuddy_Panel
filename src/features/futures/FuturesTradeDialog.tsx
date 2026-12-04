import { useState } from "react";
import { Link } from "react-router-dom";
import { Dialog } from "../../components/Dialog";
import { usePlacePaperOrderMutation, usePreviewPaperOrderMutation, type PaperPreviewDto } from "../../api/futuresApi";

/**
 * The Futures "Trade" popup - opened from a Radar row's action button or a stock's page. Shows the plan (when there
 * is one) and places a PAPER order: virtual money, live order-book fill, stop-loss and target tracked in Current
 * Holdings → Futures. Live order execution is not available.
 */

export interface TradeTicketInput {
  instrument: string;
  instrumentKey: string;
  contract: string;
  side: "BUY" | "SELL";
  lotSize: number;
  price: number | null;
  stopLoss: number | null;
  target: number | null;
  predictionId?: string | null;
  /** Context shown above the form (status, strategy, plan). */
  status?: string | null;
  strategy?: string | null;
  entry?: string | null;
  targets?: number[];
  riskPerLot?: number | null;
  rewardRisk?: number | null;
  reason?: string | null;
  /** The size your capital and risk budget allow - 0 when one lot risks more than the budget (never a "minimum one lot"). */
  recommendedLots?: number | null;
  /** Why the recommended size is what it is (e.g. "One lot risks ₹32,500 - above your ₹2,500 budget"). */
  sizeNote?: string | null;
}

const inr = (v: number | null | undefined) => (v === null || v === undefined ? "—" : v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const rupees = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `₹${Math.round(Math.abs(v)).toLocaleString("en-IN")}`);
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const errText = (e: unknown) => (e as { message?: string })?.message ?? "Request failed";

export function FuturesTradeDialog({ ticket, onClose }: { ticket: TradeTicketInput; onClose: () => void }) {
  const [side, setSide] = useState<"BUY" | "SELL">(ticket.side);
  const [lots, setLots] = useState(1);
  const [stop, setStop] = useState(ticket.stopLoss !== null ? String(ticket.stopLoss) : "");
  const [target, setTarget] = useState(ticket.target !== null ? String(ticket.target) : "");
  const [clientOrderId, setClientOrderId] = useState(newId);
  const [preview, setPreview] = useState<PaperPreviewDto | null>(null);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [runPreview, { isLoading: previewing }] = usePreviewPaperOrderMutation();
  const [place, { isLoading: placing }] = usePlacePaperOrderMutation();
  const sideChanged = side !== ticket.side;

  const input = () => ({
    clientOrderId, instrumentKey: ticket.instrumentKey, side, lots, orderType: "MARKET" as const,
    stopLoss: stop ? Number(stop) : null, target: target ? Number(target) : null, predictionId: sideChanged ? null : ticket.predictionId ?? null,
  });
  const doPreview = async () => {
    setMessage(null);
    try { setPreview(await runPreview({ ...input(), clientOrderId: `preview-${newId()}` }).unwrap()); } catch (e) { setMessage({ text: errText(e), ok: false }); }
  };
  const doPlace = async () => {
    setMessage(null);
    try {
      const { order } = await place(input()).unwrap();
      if (order.status === "REJECTED") setMessage({ text: `Rejected: ${order.rejectReason}`, ok: false });
      else setMessage({ text: `${order.status === "PARTIALLY_FILLED" ? "Partly filled" : "Filled"}: ${order.filledQty} @ ${inr(Number(order.avgFillPrice))}`, ok: true });
      setClientOrderId(newId());
      setPreview(null);
    } catch (e) { setMessage({ text: errText(e), ok: false }); }
  };

  return (
    <Dialog
      title={`${side === "BUY" ? "Buy" : "Sell"} ${ticket.instrument} futures`}
      subtitle={`${ticket.contract} · lot ${ticket.lotSize}${ticket.price !== null ? ` · ${inr(ticket.price)}` : ""} · paper trade (virtual money)`}
      onClose={onClose}
      busy={placing}
      width={480}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <button type="button" className="sb-btn sb-btn-outline" onClick={doPreview} disabled={previewing || placing}>{previewing ? "Checking…" : "Check"}</button>
          <button type="button" className={`sb-btn ${side === "BUY" ? "sb-btn-primary" : "sb-btn-danger"}`} onClick={doPlace} disabled={placing || !stop}>{placing ? "Placing…" : `${side === "BUY" ? "Buy" : "Sell"} ${lots} lot${lots === 1 ? "" : "s"} (paper)`}</button>
        </div>
      }
    >
      {(ticket.status || ticket.entry) && (
        <div className="mb-3 rounded-lg border border-border bg-surface-alt p-3 text-sm">
          {ticket.status && <div className="mb-1 font-semibold text-ink">{ticket.status}{ticket.strategy ? ` · ${ticket.strategy}` : ""}</div>}
          {ticket.entry && (
            <dl className="m-0 grid grid-cols-3 gap-x-3 gap-y-1 text-xs">
              <div><dt className="text-ink-muted">Entry</dt><dd className="m-0 font-semibold">{ticket.entry}</dd></div>
              <div><dt className="text-ink-muted">Stop-loss</dt><dd className="m-0 font-semibold text-loss">{inr(ticket.stopLoss)}</dd></div>
              <div><dt className="text-ink-muted">Targets</dt><dd className="m-0 font-semibold text-profit">{(ticket.targets ?? []).slice(0, 3).map((t) => inr(t)).join(" / ") || "—"}</dd></div>
              <div><dt className="text-ink-muted">Risk / lot</dt><dd className="m-0 font-semibold">{rupees(ticket.riskPerLot)}</dd></div>
              <div><dt className="text-ink-muted">Reward : risk</dt><dd className="m-0 font-semibold">{ticket.rewardRisk ? `1 : ${ticket.rewardRisk.toFixed(2)}` : "—"}</dd></div>
            </dl>
          )}
          {ticket.reason && <p className="m-0 mt-2 text-xs text-ink-muted">{ticket.reason}</p>}
          {ticket.recommendedLots != null && (
            <p className={`m-0 mt-2 rounded-md px-2 py-1.5 text-xs font-semibold ${ticket.recommendedLots === 0 ? "bg-loss-soft text-loss" : "bg-profit-soft text-profit"}`} role="note">
              Recommended size: {ticket.recommendedLots} lot{ticket.recommendedLots === 1 ? "" : "s"}
              {ticket.recommendedLots === 0 ? (
                <>
                  {" — "}
                  {ticket.sizeNote ?? "exceeds your risk budget"}.{" "}
                  <Link to="/preferences" className="underline font-bold" onClick={onClose}>Set capital in Preferences</Link>{" "}
                  (paper trading uses virtual money).
                </>
              ) : ticket.sizeNote ? ` — ${ticket.sizeNote}` : ""}
            </p>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2 inline-flex overflow-hidden rounded-lg border border-border" role="group" aria-label="Side">
          {(["BUY", "SELL"] as const).map((s) => (
            <button key={s} type="button" aria-pressed={side === s} onClick={() => setSide(s)} className={`flex-1 px-4 py-2 text-sm font-bold ${side === s ? (s === "BUY" ? "bg-profit text-white" : "bg-loss text-white") : "bg-surface text-ink-muted"}`}>{s}</button>
          ))}
        </div>
        <label className="text-xs text-ink-muted">Lots
          <input className="sb-input mt-1" type="number" min={1} step={1} value={lots} onChange={(e) => setLots(Math.max(1, Math.floor(Number(e.target.value) || 1)))} />
        </label>
        <div className="text-xs text-ink-muted">Quantity
          <div className="mt-1 rounded-lg border border-border px-2 py-1.5 text-sm text-ink">{(lots * ticket.lotSize).toLocaleString("en-IN")}{ticket.price !== null ? ` · ${rupees(lots * ticket.lotSize * ticket.price)} value` : ""}</div>
        </div>
        <label className="text-xs text-ink-muted">Stop-loss (required)
          <input className="sb-input mt-1" type="number" step="0.05" value={stop} onChange={(e) => setStop(e.target.value)} />
        </label>
        <label className="text-xs text-ink-muted">Target
          <input className="sb-input mt-1" type="number" step="0.05" value={target} onChange={(e) => setTarget(e.target.value)} />
        </label>
      </div>
      {sideChanged && <p className="m-0 mt-2 text-xs text-warn">You switched the side away from the Radar's - this trade won't count toward the signal's record.</p>}

      {preview && (
        <ul className="m-0 mt-3 list-none space-y-1 p-0 text-xs" aria-label="Checks">
          <li className="font-semibold text-ink">Fill ≈ {inr(preview.expectedFillPrice)} · margin ≈ {rupees(preview.estimatedMargin)}{preview.marginIsEstimate ? " (estimate)" : ""} · planned risk {rupees(preview.plannedRisk)}</li>
          {preview.checks.map((c) => <li key={c.check} className={c.passed ? "text-profit" : "text-loss"}>{c.passed ? "✓" : "✕"} {c.check}: {c.detail}</li>)}
        </ul>
      )}
      {message && <p role="status" className={`m-0 mt-3 rounded-lg p-2 text-sm ${message.ok ? "bg-profit-soft text-profit" : "bg-loss-soft text-loss"}`}>{message.text}{message.ok && <> · <Link to="/holdings?segment=futures" className="font-semibold underline">See it in Current Holdings</Link></>}</p>}
      <p className="m-0 mt-3 text-2xs text-ink-faint">Paper trading only - no real order is sent to your broker. Futures can lose more than the stop in a gap.</p>
    </Dialog>
  );
}
