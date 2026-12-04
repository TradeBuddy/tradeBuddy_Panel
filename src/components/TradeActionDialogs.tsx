import { useEffect, useMemo, useRef, useState } from "react";
import { Check, CheckCircle2, EyeOff, LogOut, Minus, Plus, Repeat, ShoppingCart, Wallet } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useArchiveTradeMutation, useEnterTradeMutation, useExitTradeMutation, usePreviewEnterMutation, usePreviewExitMutation, useRollTradeMutation, type FillInput } from "../api/tradesApi";
import type { EntryPreviewDto, ExitPreviewDto, LockedTradeDto } from "../api/types";
import { apiError, dateTime, legText, lockTitle, money, price, signedMoney } from "../features/lockedTrades/format";
import { Choice, Dialog, Question } from "./Dialog";

type PriceMode = "MARKET" | "YOURS";
const PREVIEW_DELAY_MS = 350;

export function LotStepper({ value, max, onChange, label: name }: { value: number; max: number; onChange: (value: number) => void; label: string }) {
  const set = (next: number) => onChange(Math.max(1, Math.min(max, next)));
  return (
    <div className="inline-flex items-center gap-1" role="group" aria-label={name}>
      <button type="button" className="btn-secondary px-2 py-1" aria-label="One lot fewer" disabled={value <= 1} onClick={() => set(value - 1)}><Minus size={12} /></button>
      <input aria-label={`${name} (number)`} inputMode="numeric" value={value} onChange={(event) => set(Number(event.target.value) || 1)} className="w-14 rounded border border-border px-2 py-1 text-center text-xs" />
      <button type="button" className="btn-secondary px-2 py-1" aria-label="One lot more" disabled={value >= max} onClick={() => set(value + 1)}><Plus size={12} /></button>
      <span className="text-2xs text-ink-muted">of {max}</span>
    </div>
  );
}

/** The executable market price per leg from the last check: what closing (or opening) would trade at. */
function marketPrices(trade: LockedTradeDto, side: "OPEN" | "CLOSE"): Array<number | null> {
  return trade.legs.map((leg, i) => {
    const q = trade.current?.legs[i];
    const buying = (side === "OPEN") === (leg.action === "BUY");
    return (buying ? q?.ask : q?.bid) ?? null;
  });
}

export function PriceInputs({ legs, values, onChange }: { legs: Array<Pick<LockedTradeDto["legs"][number], "action" | "optionType" | "strike" | "instrumentKey">>; values: string[]; onChange: (values: string[]) => void }) {
  return (
    <div className="mt-1 grid gap-1.5 sm:grid-cols-2">
      {legs.map((leg, index) => (
        <label key={`${leg.instrumentKey}-${index}`} className="flex items-center justify-between gap-2 rounded-md border border-border px-2 py-1.5 text-2xs text-ink-muted">
          {legText(leg)}
          <input inputMode="decimal" placeholder="price" aria-label={`Price for ${legText(leg)}`} value={values[index] ?? ""} onChange={(event) => onChange(values.map((v, i) => (i === index ? event.target.value : v)))} className="w-24 rounded border border-border px-2 py-1 text-right text-xs" />
        </label>
      ))}
    </div>
  );
}

/** Parsed per-leg prices, or null while any is missing/invalid. */
export function parseFills(values: string[]): FillInput[] | null {
  const fills = values.map((value, index) => ({ index, price: Number(value) }));
  return fills.every((fill) => Number.isFinite(fill.price) && fill.price > 0) ? fills : null;
}

/** Re-asks the server whenever the answers change (debounced) - the dialog shows exactly what would be recorded. */
function usePreview<T>(run: () => Promise<T> | null, deps: unknown[]) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: false });
  const seq = useRef(0);
  useEffect(() => {
    const promise = () => run();
    const ticket = ++seq.current;
    const timer = setTimeout(() => {
      const pending = promise();
      if (!pending) {
        setState({ data: null, error: null, loading: false });
        return;
      }
      setState((s) => ({ ...s, loading: true }));
      pending.then(
        (data) => ticket === seq.current && setState({ data, error: null, loading: false }),
        (error) => ticket === seq.current && setState({ data: null, error: apiError(error, "Could not work this out right now."), loading: false })
      );
    }, PREVIEW_DELAY_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

export function Row({ name, value, strong = false, tone = "" }: { name: string; value: string; strong?: boolean; tone?: string }) {
  return (
    <div className="flex justify-between gap-2 text-2xs">
      <span className="text-ink-muted">{name}</span>
      <span className={`tabular-nums ${strong ? "font-bold" : "font-semibold"} ${tone || "text-ink"}`}>{value}</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Close position
// ---------------------------------------------------------------------------

/**
 * "Did you close it, how much, at what prices?" - with a live, server-computed
 * preview of what will be realized. Nothing is recorded until the final
 * button, and nothing is ever sold or bought by TradeBuddy.
 */
export function CloseTradeDialog({ trade, onClose, initialLots }: { trade: LockedTradeDto; onClose: () => void; initialLots?: number | null }) {
  const remaining = trade.lots - trade.exitedLots;
  const expired = trade.monitorStatus === "EXPIRED";
  const partial = initialLots !== null && initialLots !== undefined && initialLots > 0 && initialLots < remaining;
  const [scope, setScope] = useState<"ALL" | "PART">(partial ? "PART" : "ALL");
  const [lots, setLots] = useState(partial ? initialLots : remaining);
  const [mode, setMode] = useState<PriceMode>(expired ? "YOURS" : "MARKET");
  const market = useMemo(() => marketPrices(trade, "CLOSE"), [trade]);
  const [prices, setPrices] = useState<string[]>(market.map((value) => (value === null ? "" : String(value))));
  const [previewExit] = usePreviewExitMutation();
  const [exitTrade, exitState] = useExitTradeMutation();
  const [done, setDone] = useState<{ net: number; total: number; closed: boolean } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const closingLots = scope === "ALL" ? remaining : Math.min(lots, remaining);
  const fills = mode === "YOURS" ? parseFills(prices) : undefined;
  const preview = usePreview<ExitPreviewDto>(() => (mode === "YOURS" && !fills ? null : previewExit({ id: trade.id, lots: closingLots, fills: fills ?? undefined }).unwrap()), [closingLots, mode, JSON.stringify(fills)]);
  const p = preview.data;

  const confirm = async () => {
    setSubmitError(null);
    try {
      const result = await exitTrade({ id: trade.id, lots: closingLots, fills: fills ?? undefined }).unwrap();
      const last = result.exits[result.exits.length - 1];
      setDone({ net: last?.net ?? 0, total: result.realizedPnl ?? 0, closed: result.tradeState === "EXITED" });
    } catch (error) {
      setSubmitError(apiError(error, "Could not record the close."));
    }
  };

  if (done) {
    return (
      <Dialog title="Close recorded" onClose={onClose} footer={<><Link to="/pnl" className="btn-secondary text-2xs"><Wallet size={13} aria-hidden /> View P&L</Link><button type="button" className="btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-xs" onClick={onClose}><Check size={14} aria-hidden /> Done</button></>}>
        <div className="flex flex-col items-center py-3 text-center">
          <CheckCircle2 size={32} className="text-profit" aria-hidden />
          <p className="mt-2 text-sm text-ink">You realized</p>
          <strong className={`text-2xl tabular-nums ${done.net >= 0 ? "text-profit" : "text-loss"}`}>{signedMoney(done.net)}</strong>
          <p className="mt-1 text-2xs text-ink-muted">{done.closed ? `Position closed. Total realized on this trade: ${signedMoney(done.total)}.` : `${remaining - closingLots} lot(s) still open and monitored.`}</p>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog
      title="Record a broker close"
      subtitle={`${trade.underlyingSymbol} · ${lockTitle(trade)}`}
      onClose={onClose}
      busy={exitState.isLoading}
      footer={
        <>
          <button type="button" className="btn-secondary text-2xs" onClick={onClose} disabled={exitState.isLoading}>Cancel</button>
          <button type="button" className="inline-flex items-center gap-1.5 rounded-md bg-loss px-4 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-loss/90 border border-loss disabled:opacity-50" disabled={!p || preview.loading || exitState.isLoading} onClick={() => void confirm()}>
            <LogOut size={14} aria-hidden /> {exitState.isLoading ? "Exiting…" : p ? `Exit position · realize ${signedMoney(p.record.net)}` : "Exit position"}
          </button>
        </>
      }
    >
      <p className="mb-3 rounded-md bg-surface-alt px-3 py-2 text-2xs text-ink-muted">TradeBuddy never places orders. This records an exit you made in your broker.</p>

      <Question n={1} title="Did you close this position in your broker?">
        <Choice name="scope" value="ALL" checked={scope === "ALL"} onChange={() => setScope("ALL")} title={`Yes - all ${remaining} lot${remaining === 1 ? "" : "s"}`} />
        <Choice
          name="scope"
          value="PART"
          checked={scope === "PART"}
          disabled={remaining <= 1}
          onChange={() => setScope("PART")}
          title="Yes - part of it"
          detail={scope === "PART" ? <span className="mt-1 block"><LotStepper value={Math.min(lots, remaining)} max={remaining} onChange={setLots} label="Lots closed" /></span> : remaining <= 1 ? "Only one lot is open." : "Choose how many lots."}
        />
      </Question>

      <Question n={2} title="At what prices?" hint={expired ? "The contracts have expired - enter the settlement prices from your broker." : undefined}>
        <Choice
          name="prices"
          value="MARKET"
          checked={mode === "MARKET"}
          disabled={expired}
          onChange={() => setMode("MARKET")}
          title="Current market prices"
          detail={mode === "MARKET" && p ? p.record.fills.map((fill) => `${legText(trade.legs[fill.index])} at ${price(fill.price)}`).join(" · ") : "Sell at the bid, buy back at the ask - what you could close at now."}
        />
        <Choice name="prices" value="YOURS" checked={mode === "YOURS"} onChange={() => setMode("YOURS")} title="The prices I got" detail="Enter the price of each leg from your broker." />
        {mode === "YOURS" && <PriceInputs legs={trade.legs} values={prices} onChange={setPrices} />}
      </Question>

      <section className="rounded-lg border border-border bg-surface-alt p-3" aria-label="What will be recorded" aria-live="polite">
        {preview.loading && !p && <p className="text-2xs text-ink-muted">Working it out…</p>}
        {preview.error && <p className="text-2xs text-loss">{preview.error}{/PRICES_STALE/.test(preview.error) ? " Choose \"The prices I got\" instead." : ""}</p>}
        {mode === "YOURS" && !fills && !preview.loading && <p className="text-2xs text-ink-muted">Enter a price for every leg to see the result.</p>}
        {p && (
          <>
            <span className="text-2xs font-semibold uppercase tracking-wide text-ink-faint">You will realize</span>
            <strong className={`block text-2xl tabular-nums ${p.record.net >= 0 ? "text-profit" : "text-loss"}`}>{signedMoney(p.record.net)}</strong>
            <div className="mt-1 flex flex-col gap-0.5">
              <Row name="Before charges" value={signedMoney(p.record.gross)} />
              <Row name="Estimated charges" value={`-${money(p.record.charges)}`} />
              <Row name="Lots closed" value={`${p.record.lots}${p.remainingLots ? ` · ${p.remainingLots} stay open` : " · position fully closed"}`} />
              {trade.exitedLots > 0 && <Row name="Total realized on this trade" value={signedMoney(p.realizedTotalAfter)} strong />}
              {p.closesPosition && p.peakPnl > 0 && <Row name="Best value seen while monitored" value={signedMoney(p.peakPnl)} />}
              {p.missedProfitEstimate !== null && p.missedProfitEstimate > 0 && <Row name="Not captured vs that best value (estimate)" value={money(p.missedProfitEstimate)} tone="text-warn" />}
            </div>
            {preview.loading && <p className="mt-1 text-2xs text-ink-faint">Updating…</p>}
          </>
        )}
      </section>
      {submitError && <p className="mt-2 text-2xs text-loss" role="alert">{submitError}</p>}
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// I placed this trade
// ---------------------------------------------------------------------------

export function EnterTradeDialog({ trade, onClose }: { trade: LockedTradeDto; onClose: () => void }) {
  const [placed, setPlaced] = useState(false);
  const [lots, setLots] = useState(trade.lots);
  // Most entries are placed right at the lock, so its prices are the default; otherwise the user types theirs.
  const [mode, setMode] = useState<"LOCK" | "YOURS">("LOCK");
  const lockPrices = useMemo(() => trade.legs.map((leg) => leg.entryPrice ?? leg.ltp), [trade]);
  const [prices, setPrices] = useState<string[]>(lockPrices.map(String));
  const [previewEnter] = usePreviewEnterMutation();
  const [enterTrade, enterState] = useEnterTradeMutation();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  // Only part of the strategy filled: each leg's filled lots (empty = all of them), never assumed complete.
  const [partial, setPartial] = useState(false);
  const [legFilled, setLegFilled] = useState<string[]>(trade.legs.map(() => ""));
  const [overCapitalOk, setOverCapitalOk] = useState(false);

  const priced = mode === "YOURS" ? parseFills(prices) : null;
  const filledLots = (value: string) => (value.trim() === "" ? lots : Math.max(0, Math.min(lots, Math.round(Number(value) || 0))));
  const fills = priced && partial ? priced.map((fill) => ({ ...fill, lots: filledLots(legFilled[fill.index] ?? "") })) : priced;
  const priceSource = mode === "LOCK" ? ("LOCK" as const) : undefined;
  const preview = usePreview<EntryPreviewDto>(() => (mode === "YOURS" && !fills ? null : previewEnter({ id: trade.id, lots, fills: fills ?? undefined, priceSource }).unwrap()), [lots, mode, JSON.stringify(fills)]);
  const p = preview.data;
  const credit = p ? p.netTotal > 0 : false;
  // Only record what the preview priced: right after switching options, or against a server that ignores priceSource, it would differ.
  const previewMatches = p !== null && p.pricesSource === (mode === "LOCK" ? "LOCK" : "YOURS");
  const needsCapitalOk = !!p?.capital?.overCapital && !overCapitalOk;

  const confirm = async () => {
    setSubmitError(null);
    try {
      await enterTrade({ id: trade.id, lots, fills: fills ?? undefined, priceSource, confirmOverCapital: overCapitalOk || undefined }).unwrap();
      setDone(true);
    } catch (error) {
      setSubmitError(apiError(error, "Could not record the entry."));
    }
  };

  if (done) {
    return (
      <Dialog title="Entry recorded" onClose={onClose} footer={<button type="button" className="btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-xs" onClick={onClose}><Check size={14} aria-hidden /> Done</button>}>
        <div className="flex flex-col items-center py-3 text-center">
          <CheckCircle2 size={32} className="text-profit" aria-hidden />
          <p className="mt-2 text-sm text-ink">Your position is now monitored as a real trade.</p>
          <p className="text-2xs text-ink-muted">Its P&L is estimated from the prices you recorded. Use "Check with broker" to verify it.</p>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog
      title="I placed this trade"
      subtitle={`${trade.underlyingSymbol} · ${lockTitle(trade)}`}
      onClose={onClose}
      busy={enterState.isLoading}
      footer={
        <>
          <button type="button" className="btn-secondary text-2xs" onClick={onClose} disabled={enterState.isLoading}>Cancel</button>
          <button type="button" className="btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-xs" disabled={!placed || !previewMatches || preview.loading || needsCapitalOk || enterState.isLoading} onClick={() => void confirm()}>
            <ShoppingCart size={14} aria-hidden /> {enterState.isLoading ? "Recording…" : "Record entry"}
          </button>
        </>
      }
    >
      <p className="mb-3 rounded-md bg-surface-alt px-3 py-2 text-2xs text-ink-muted">TradeBuddy never places orders. Record this only if you actually placed it in your broker - the locked original stays unchanged.</p>

      <Question n={1} title="Did you place this trade in your broker?">
        <label className={`flex cursor-pointer items-center gap-2.5 rounded-md border p-2.5 text-xs ${placed ? "border-primary bg-primary-soft" : "border-border"}`}>
          <input type="checkbox" checked={placed} onChange={(event) => setPlaced(event.target.checked)} />
          <strong className="text-ink">Yes, I placed it</strong>
        </label>
      </Question>

      <Question n={2} title="How many lots?">
        <LotStepper value={lots} max={500} onChange={setLots} label="Lots entered" />
      </Question>

      <Question n={3} title="At what prices?">
        <Choice
          name="entry-prices"
          value="LOCK"
          checked={mode === "LOCK"}
          onChange={() => setMode("LOCK")}
          title={`At the lock price - ${dateTime(trade.lockedAt)}`}
          detail={trade.legs.map((leg, index) => `${legText(leg)} at ${price(lockPrices[index])}`).join(" · ")}
        />
        <Choice name="entry-prices" value="YOURS" checked={mode === "YOURS"} onChange={() => setMode("YOURS")} title="At a different price" detail="Enter the price of each leg you got in your broker." />
        {mode === "YOURS" && <PriceInputs legs={trade.legs} values={prices} onChange={setPrices} />}
        {mode === "YOURS" && trade.legs.length > 1 && (
          <label className="mt-2 flex cursor-pointer items-center gap-2 text-2xs text-ink">
            <input type="checkbox" checked={partial} onChange={(event) => setPartial(event.target.checked)} />
            Only part of it filled (a leg missing, or fewer lots on a leg)
          </label>
        )}
        {mode === "YOURS" && partial && (
          <div className="mt-1 grid gap-1.5 sm:grid-cols-2">
            {trade.legs.map((leg, index) => (
              <label key={`${leg.instrumentKey}-filled-${index}`} className="flex items-center justify-between gap-2 rounded-md border border-border px-2 py-1.5 text-2xs text-ink-muted">
                {legText(leg)} - lots filled
                <input inputMode="numeric" aria-label={`Lots filled for ${legText(leg)}`} placeholder={String(lots)} value={legFilled[index] ?? ""} onChange={(event) => setLegFilled(legFilled.map((v, i) => (i === index ? event.target.value : v)))} className="w-16 rounded border border-border px-2 py-1 text-right text-xs" />
              </label>
            ))}
          </div>
        )}
      </Question>

      <section className="rounded-lg border border-border bg-surface-alt p-3" aria-label="What will be recorded" aria-live="polite">
        {preview.loading && !p && <p className="text-2xs text-ink-muted">Working it out…</p>}
        {preview.error && <p className="text-2xs text-loss">{preview.error}</p>}
        {mode === "YOURS" && !fills && !preview.loading && <p className="text-2xs text-ink-muted">Enter a price for every leg to see the cost.</p>}
        {p && (
          <>
            <span className="text-2xs font-semibold uppercase tracking-wide text-ink-faint">{credit ? "You receive" : "You pay"}</span>
            <strong className="block text-2xl tabular-nums text-ink">{money(Math.abs(p.netTotal))}</strong>
            <div className="mt-1 flex flex-col gap-0.5">
              <Row name={credit ? "Credit per unit" : "Debit per unit"} value={price(Math.abs(p.netPerUnit))} />
              <Row name="Estimated charges (in and out)" value={money(p.chargesEstimate)} />
              <Row name="Maximum loss for these lots" value={p.maxLoss === null ? (p.legged ? "not capped while legged" : "unlimited") : money(p.maxLoss)} tone={p.maxLoss === null ? "text-loss" : ""} />
            </div>
            {p.legged && p.legLots && (
              <p className="mt-2 rounded-md bg-loss-soft px-2 py-1.5 text-2xs text-loss" role="alert">
                Only part of the strategy is filled ({p.legLots.map((filled, i) => `${legText(trade.legs[i])}: ${filled} of ${lots}`).join(", ")}). Until every leg is filled the risk is not capped the way the plan assumes. Record the rest later on the trade page.
              </p>
            )}
            {p.capital && <p className={`mt-2 text-2xs ${p.capital.overCapital || p.capital.overRiskLimit ? "text-warn" : "text-ink-muted"}`}>{p.capital.note}</p>}
            {p.capital?.overCapital && (
              <label className="mt-1 flex cursor-pointer items-center gap-2 text-2xs text-ink">
                <input type="checkbox" checked={overCapitalOk} onChange={(event) => setOverCapitalOk(event.target.checked)} />
                I really placed it - record it anyway
              </label>
            )}
          </>
        )}
      </section>
      {submitError && <p className="mt-2 text-2xs text-loss" role="alert">{submitError}</p>}
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Unlock
// ---------------------------------------------------------------------------

const RELEASE_REASONS = ["Changed my mind", "The setup is no longer valid", "Locked by mistake / testing", "Other"];

export function UnlockDialog({ trade, onClose }: { trade: LockedTradeDto; onClose: () => void }) {
  const [archive, state] = useArchiveTradeMutation();
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState(RELEASE_REASONS[0]);
  const confirm = async () => {
    setError(null);
    try {
      await archive({ id: trade.id, reason }).unwrap();
      onClose();
    } catch (err) {
      setError(apiError(err, "Could not stop monitoring."));
    }
  };
  return (
    <Dialog
      title="Stop monitoring this trade?"
      subtitle={`${trade.underlyingSymbol} · ${lockTitle(trade)}`}
      onClose={onClose}
      busy={state.isLoading}
      width={440}
      footer={
        <>
          <button type="button" className="btn-secondary text-2xs" onClick={onClose} disabled={state.isLoading}>Keep monitoring</button>
          <button type="button" className="btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-xs" onClick={() => void confirm()} disabled={state.isLoading}><EyeOff size={14} aria-hidden /> {state.isLoading ? "Stopping…" : "Stop monitoring"}</button>
        </>
      }
    >
      <ul className="list-disc pl-4 text-2xs text-ink-muted">
        <li>Alerts for it stop.</li>
        <li>Its history, alerts and outcome stay in Locked Trades → Closed / archived.</li>
        <li>You can lock the same setup again later from the Radar.</li>
      </ul>
      <fieldset className="mt-3 border-0 p-0">
        <legend className="text-2xs font-semibold text-ink">Why are you stopping it?</legend>
        {RELEASE_REASONS.map((item) => (
          <label key={item} className="mt-1 flex cursor-pointer items-center gap-2 text-2xs text-ink">
            <input type="radio" name="release-reason" checked={reason === item} onChange={() => setReason(item)} />
            {item}
          </label>
        ))}
      </fieldset>
      {error && <p className="mt-2 text-2xs text-loss" role="alert">{error}</p>}
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Roll / replace
// ---------------------------------------------------------------------------

/**
 * Locks the engine's current setup for the same strategy and closes (or releases) this one - both stay linked.
 * The new lock happens first, so if the engine has nothing new the old trade is left untouched.
 */
export function RollDialog({ trade, onClose }: { trade: LockedTradeDto; onClose: () => void }) {
  const [roll, state] = useRollTradeMutation();
  const navigate = useNavigate();
  const [placedNew, setPlacedNew] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const entered = trade.tradeState === "ENTERED";
  const confirm = async () => {
    setError(null);
    try {
      const { to } = await roll({ id: trade.id, entered: entered && placedNew ? true : undefined }).unwrap();
      onClose();
      navigate(`/trades/${to.id}`);
    } catch (err) {
      setError(apiError(err, "Could not roll this trade."));
    }
  };
  return (
    <Dialog
      title="Roll / replace this trade?"
      subtitle={`${trade.underlyingSymbol} · ${lockTitle(trade)}`}
      onClose={onClose}
      busy={state.isLoading}
      width={480}
      footer={
        <>
          <button type="button" className="btn-secondary text-2xs" onClick={onClose} disabled={state.isLoading}>Cancel</button>
          <button type="button" className="btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-xs" onClick={() => void confirm()} disabled={state.isLoading}><Repeat size={14} aria-hidden /> {state.isLoading ? "Rolling…" : "Roll to the current setup"}</button>
        </>
      }
    >
      <ul className="list-disc pl-4 text-2xs text-ink-muted">
        <li>Locks the setup the engine offers now for {trade.underlyingSymbol} ({lockTitle(trade)}) - usually new strikes or a later expiry.</li>
        <li>{entered ? "Records this position as closed at current market prices." : "Stops monitoring this idea."} Both trades stay linked in their history.</li>
        <li>If the engine's setup is still this same contract, nothing changes.</li>
      </ul>
      {entered && (
        <label className="mt-3 flex cursor-pointer items-center gap-2 text-2xs text-ink">
          <input type="checkbox" checked={placedNew} onChange={(event) => setPlacedNew(event.target.checked)} />
          I have already placed the new trade in my broker (record it as entered)
        </label>
      )}
      <p className="mt-2 text-2xs text-ink-faint">TradeBuddy never places orders - close the old legs and open the new ones in your broker.</p>
      {error && <p className="mt-2 text-2xs text-loss" role="alert">{error}</p>}
    </Dialog>
  );
}
