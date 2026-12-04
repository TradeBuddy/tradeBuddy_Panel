import { useMemo, useState } from "react";
import { ArrowUpRight, Briefcase, CheckCircle2, ShoppingCart } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useAppSelector } from "../app/hooks";
import { LOCKED_LOOKUP_ARGS, lockConflictOf, useEnterTradeMutation, useGetLockedTradesQuery, useLockTradeMutation, type LockConflictDetails } from "../api/tradesApi";
import type { LockedTradeDto, StrategyLegDto, StrategyType } from "../api/types";
import { apiError, label, legText, money, price, structureKey } from "../features/lockedTrades/format";
import { isLive } from "../features/lockedTrades/holdings";
import { Choice, Dialog, Question } from "./Dialog";
import { LotStepper, PriceInputs, Row, parseFills } from "./TradeActionDialogs";

type BuyLeg = Pick<StrategyLegDto, "action" | "optionType" | "strike" | "expiry" | "instrumentKey" | "ltp" | "entryPrice" | "lotSize">;
type Accept = Partial<Record<LockConflictDetails["retryWith"], boolean>>;

/** The price each leg opens at now - the engine's executable entry, the last traded price without one. */
export const currentPrices = (legs: BuyLeg[]) => legs.map((leg) => leg.entryPrice ?? leg.ltp);

/** Signed per unit: + credit received, - debit paid. */
const netPerUnit = (legs: BuyLeg[], prices: number[]) => legs.reduce((sum, leg, i) => sum + (leg.action === "SELL" ? prices[i] : -prices[i]), 0);

/**
 * "I bought it - at the current price or at mine?" Records a holding: a new
 * setup is locked and entered in one step; an idea already locked is marked
 * entered. TradeBuddy never places the order - you do, in your broker.
 */
export function BuyDialog({ symbol, strategy, legs, entryPerUnit, maxLossPerLot, weakNote, notReadyNote, idea, onClose }: {
  symbol: string;
  strategy: StrategyType;
  legs: BuyLeg[];
  entryPerUnit?: number;
  maxLossPerLot?: number | null;
  weakNote?: string;
  /** Why this isn't a confirmed entry right now (not Ready, latest check says don't enter) - buying then needs a confirmation. */
  notReadyNote?: string;
  /** The locked idea for this exact setup, when there is one - buying enters it instead of locking again. */
  idea?: LockedTradeDto;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  // A locked idea's last check has live bid/ask - what entering it at the market records.
  const market = useMemo(() => (idea ? legs.map((leg, i) => (leg.action === "BUY" ? idea.current?.legs[i]?.ask : idea.current?.legs[i]?.bid) ?? leg.entryPrice ?? leg.ltp) : currentPrices(legs)), [idea, legs]);
  const [lots, setLots] = useState(1);
  const [mode, setMode] = useState<"MARKET" | "YOURS">("MARKET");
  const [prices, setPrices] = useState<string[]>(market.map(String));
  const [lockTrade, lockState] = useLockTradeMutation();
  const [enterTrade, enterState] = useEnterTradeMutation();
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<LockConflictDetails | null>(null);
  const [overCapital, setOverCapital] = useState(false);
  const [overCapitalOk, setOverCapitalOk] = useState(false);
  const [doneId, setDoneId] = useState<string | null>(null);
  const [cautionOk, setCautionOk] = useState(false);
  const cautioned = !!(notReadyNote || weakNote);
  const busy = lockState.isLoading || enterState.isLoading;

  const fills = mode === "YOURS" ? parseFills(prices) : null;
  const used = mode === "YOURS" ? fills?.map((fill) => fill.price) ?? null : market;
  const lotSize = legs[0]?.lotSize ?? 1;
  const total = used ? netPerUnit(legs, used) * lotSize * lots : null;
  const credit = total !== null && total > 0;
  const ready = (mode === "MARKET" || !!fills) && (!overCapital || overCapitalOk) && (!cautioned || cautionOk);

  const submit = async (accept: Accept = {}) => {
    setError(null);
    const confirmOverCapital = overCapitalOk || undefined;
    try {
      const saved = idea
        ? await enterTrade({ id: idea.id, lots, fills: fills ?? undefined, priceSource: fills ? undefined : "MARKET", confirmOverCapital }).unwrap()
        : await lockTrade({
            symbol,
            strategy,
            lots,
            entered: true,
            fills: fills ?? undefined,
            expectedEntryPerUnit: entryPerUnit,
            expectedLegs: legs.map(({ action, optionType, strike, expiry }) => ({ action, optionType, strike, expiry })),
            confirmOverCapital,
            ...accept,
          }).unwrap();
      setConflict(null);
      setDoneId(saved.id);
    } catch (err) {
      const details = lockConflictOf(err);
      if (details) {
        setConflict(details);
        return;
      }
      const text = apiError(err, "Could not record the buy.");
      if (/OVER_CAPITAL/.test(text)) setOverCapital(true);
      setError(text);
    }
  };

  if (doneId) {
    return (
      <Dialog
        title="Added to your holdings"
        subtitle={`${symbol} · ${label(strategy)}`}
        onClose={onClose}
        footer={
          <>
            <Link to={`/trades/${encodeURIComponent(doneId)}`} className="btn-secondary text-2xs"><ArrowUpRight size={13} aria-hidden /> Open position</Link>
            <button type="button" className="btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-xs" onClick={() => navigate("/holdings")}><Briefcase size={14} aria-hidden /> View holdings</button>
          </>
        }
      >
        <div className="flex flex-col items-center py-3 text-center">
          <CheckCircle2 size={32} className="text-profit" aria-hidden />
          <p className="mt-2 text-sm text-ink">{lots} lot{lots === 1 ? "" : "s"} recorded {mode === "MARKET" ? "at the current price" : "at your prices"}.</p>
          <p className="text-2xs text-ink-muted">It is now monitored as a real position - you'll be alerted at its target, risk limit and expiry.</p>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog
      title={`Buy ${symbol}`}
      subtitle={`${label(strategy)} · ${legs.map(legText).join(" · ")}`}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <button type="button" className="btn-secondary text-2xs" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-xs" disabled={!ready || busy} onClick={() => void submit()}>
            <ShoppingCart size={14} aria-hidden /> {busy ? "Recording…" : "Add to holdings"}
          </button>
        </>
      }
    >
      <p className="mb-3 rounded-md bg-surface-alt px-3 py-2 text-2xs text-ink-muted">TradeBuddy never places orders. Place it in your broker, then record it here so it is tracked as a holding.</p>
      {cautioned && (
        <div className="mb-3 rounded-md border border-warn/40 bg-warn-soft px-3 py-2 text-2xs text-warn" role="note">
          {notReadyNote && <p className="m-0"><strong>Not a confirmed entry.</strong> {notReadyNote}</p>}
          {weakNote && <p className="m-0 mt-1"><strong>Low-grade setup.</strong> {weakNote}</p>}
          <label className="mt-2 flex cursor-pointer items-start gap-2 text-ink">
            <input type="checkbox" checked={cautionOk} onChange={(event) => setCautionOk(event.target.checked)} className="mt-0.5" />
            I understand - I placed it anyway, record it.
          </label>
        </div>
      )}

      <Question n={1} title="How many lots?" hint={`1 lot = ${lotSize} units`}>
        <LotStepper value={lots} max={500} onChange={setLots} label="Lots bought" />
      </Question>

      <Question n={2} title="At what price?">
        <Choice
          name="buy-prices"
          value="MARKET"
          checked={mode === "MARKET"}
          onChange={() => setMode("MARKET")}
          title="At the current price"
          detail={legs.map((leg, index) => `${legText(leg)} at ${price(market[index])}`).join(" · ")}
        />
        <Choice name="buy-prices" value="YOURS" checked={mode === "YOURS"} onChange={() => setMode("YOURS")} title="At a different price" detail="Enter the price you got on each leg in your broker." />
        {mode === "YOURS" && <PriceInputs legs={legs} values={prices} onChange={setPrices} />}
      </Question>

      <section className="rounded-lg border border-border bg-surface-alt p-3" aria-label="What will be recorded" aria-live="polite">
        {total === null ? (
          <p className="text-2xs text-ink-muted">Enter a price for every leg to see the cost.</p>
        ) : (
          <>
            <span className="text-2xs font-semibold uppercase tracking-wide text-ink-faint">{credit ? "You receive" : "You pay"} (about)</span>
            <strong className="block text-2xl tabular-nums text-ink">{money(Math.abs(total))}</strong>
            <div className="mt-1 flex flex-col gap-0.5">
              <Row name={credit ? "Credit per unit" : "Debit per unit"} value={price(Math.abs(total / (lotSize * lots)))} />
              {maxLossPerLot !== undefined && <Row name="Maximum loss for these lots" value={maxLossPerLot === null ? "unlimited" : money(maxLossPerLot * lots)} tone={maxLossPerLot === null ? "text-loss" : ""} />}
            </div>
            {mode === "MARKET" && <p className="mt-1 text-2xs text-ink-faint">The live price when you confirm is what gets recorded - it can differ slightly from this.</p>}
          </>
        )}
      </section>

      {conflict && (
        <div className="mt-3 rounded-md border border-warn/40 bg-warn-soft px-3 py-2 text-2xs text-warn" role="alert">
          {conflict.reason === "ENTRY_MOVED"
            ? `The entry moved ${Math.round(conflict.movePercent)}% since you viewed it: ₹${price(conflict.viewedEntryPerUnit)} → ₹${price(conflict.currentEntryPerUnit)} per unit.`
            : `The strikes changed: now ${conflict.currentLegs.map(legText).join(" · ")}.`}{" "}
          Nothing was recorded.
          <button type="button" className="btn-secondary ml-2 text-2xs" disabled={busy} onClick={() => void submit({ [conflict.retryWith]: true })}>Buy the current setup</button>
        </div>
      )}
      {overCapital && (
        <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-md border border-loss/30 bg-loss-soft p-2.5 text-2xs text-loss">
          <input type="checkbox" checked={overCapitalOk} onChange={(event) => setOverCapitalOk(event.target.checked)} className="mt-0.5" />
          This needs more than the capital in your profile. Record it anyway - I really placed it.
        </label>
      )}
      {error && !overCapital && <p className="mt-2 text-2xs text-loss" role="alert">{error}</p>}
    </Dialog>
  );
}

/**
 * Buy for one exact radar setup. Once it is a holding, the icon turns into a
 * link to the position instead - the same setup is never bought twice by accident.
 */
export function BuyButton({ symbol, strategy, legs, entryPerUnit, maxLossPerLot, weakNote, notReadyNote, disabled = false, disabledReason, variant = "icon" }: {
  symbol: string;
  strategy: StrategyType;
  legs: BuyLeg[];
  entryPerUnit?: number;
  maxLossPerLot?: number | null;
  weakNote?: string;
  notReadyNote?: string;
  disabled?: boolean;
  /** Why it's disabled (market closed, stale prices) - its tooltip and accessible name say so. */
  disabledReason?: string;
  variant?: "icon" | "button";
}) {
  const isAuthenticated = useAppSelector((state) => state.auth?.isAuthenticated);
  const { data } = useGetLockedTradesQuery(LOCKED_LOOKUP_ARGS, { skip: !isAuthenticated });
  const [open, setOpen] = useState(false);
  const key = structureKey(symbol, strategy, legs);
  const match = (data?.items ?? []).find((trade) => isLive(trade) && trade.tradeState !== "EXITED" && structureKey(trade.underlyingSymbol, trade.strategy, trade.legs ?? []) === key);
  const dialog = open && (
    <BuyDialog symbol={symbol} strategy={strategy} legs={legs} entryPerUnit={entryPerUnit} maxLossPerLot={maxLossPerLot} weakNote={weakNote} notReadyNote={notReadyNote} idea={match?.tradeState === "IDEA" ? match : undefined} onClose={() => setOpen(false)} />
  );

  if (match?.tradeState === "ENTERED") {
    return variant === "icon" ? (
      <Link to={`/trades/${match.id}`} className="row-action text-profit" aria-label={`${symbol} ${strategy} is in your holdings - open it`} title="In your holdings - open the position">
        <ShoppingCart size={15} fill="currentColor" />
      </Link>
    ) : (
      <Link to={`/trades/${match.id}`} className="btn-secondary inline-flex items-center gap-1.5 text-2xs no-underline"><ShoppingCart size={13} /> In your holdings</Link>
    );
  }

  return (
    <>
      {variant === "icon" ? (
        <button type="button" className={`row-action ${notReadyNote || disabled ? "" : "text-profit"}`} aria-label={disabled && disabledReason ? `Buy ${symbol} ${strategy} - unavailable: ${disabledReason}` : `Buy ${symbol} ${strategy}`} title={disabled && disabledReason ? disabledReason : notReadyNote ? `Not Ready yet - ${notReadyNote}` : "Buy - review and confirm before anything is recorded"} disabled={disabled || legs.length === 0} onClick={() => setOpen(true)}>
          <ShoppingCart size={15} />
        </button>
      ) : (
        <button type="button" className="btn-secondary inline-flex items-center gap-1.5 text-2xs" title="Bought it in your broker? Record it at the current price or yours" disabled={disabled || legs.length === 0} onClick={() => setOpen(true)}>
          <ShoppingCart size={13} /> Buy
        </button>
      )}
      {dialog}
    </>
  );
}

/** A plain "Buy" link-button for a card (no lookup - the caller knows what it is), opening the same dialog. */
export function BuyAction(props: Omit<Parameters<typeof BuyDialog>[0], "onClose">) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="card-action card-action-buy" disabled={props.legs.length === 0} onClick={() => setOpen(true)} aria-label={`Buy ${props.symbol} ${props.strategy}`}>
        <ShoppingCart size={12} aria-hidden /> Buy
      </button>
      {open && <BuyDialog {...props} onClose={() => setOpen(false)} />}
    </>
  );
}
