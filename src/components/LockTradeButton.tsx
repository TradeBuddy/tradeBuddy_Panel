import { useState, type ReactNode } from "react";
import { Lock, LockOpen, ShoppingCart, Star } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useAppSelector } from "../app/hooks";
import { LOCKED_LOOKUP_ARGS, lockConflictOf, useArchiveTradeMutation, useGetLockedTradesQuery, useLockTradeMutation, useOpenTradeMutation, type LockConflictDetails, type LockLegIdentity } from "../api/tradesApi";
import type { StrategyLegDto, StrategyType } from "../api/types";
import { apiError, label, legText, price, structureKey } from "../features/lockedTrades/format";
import { Dialog } from "./Dialog";

const FINAL = new Set(["EXPIRED", "CLOSED", "ARCHIVED"]);
type LockOpts = { entered?: boolean; whole?: boolean; confirmChangedContracts?: boolean; confirmEntryMoved?: boolean };
const SINGLE_LEG: Record<string, string> = { "BUY:CE": "LONG_CALL", "BUY:PE": "LONG_PUT", "SELL:CE": "SHORT_CALL", "SELL:PE": "SHORT_PUT" };

/** The strategy name and legs the server stores for this kind of lock - so "already locked" is recognised. */
function lockIdentity(kind: "STRATEGY" | "LEG" | "STOCK", strategy: string, legs: Array<Pick<StrategyLegDto, "action" | "optionType" | "strike" | "expiry">>, legIndex?: number) {
  if (kind === "LEG" && legIndex !== undefined && legs[legIndex]) {
    const leg = legs[legIndex];
    return { strategy: SINGLE_LEG[`${leg.action}:${leg.optionType}`] ?? strategy, legs: [leg] };
  }
  return { strategy, legs };
}

/**
 * One leg on its own is a different trade from the strategy it came from -
 * said plainly before it is locked, with the whole strategy one click away.
 */
function LegWarningDialog({ symbol, strategy, leg, busy, onLockLeg, onLockStrategy, onClose }: {
  symbol: string;
  strategy: string;
  leg: Pick<StrategyLegDto, "action" | "optionType" | "strike">;
  busy: boolean;
  onLockLeg: () => void;
  onLockStrategy: () => void;
  onClose: () => void;
}) {
  const single = label(SINGLE_LEG[`${leg.action}:${leg.optionType}`] ?? "single leg");
  const bought = leg.action === "BUY";
  return (
    <Dialog
      title="Lock only this leg?"
      subtitle={`${symbol} · ${legText(leg)} from the ${label(strategy)}`}
      onClose={onClose}
      busy={busy}
      width={480}
      footer={
        <>
          <button type="button" className="btn-secondary text-2xs" disabled={busy} onClick={onLockLeg}>Lock only this leg</button>
          <button type="button" className="btn-primary px-4 py-1.5 text-xs" disabled={busy} onClick={onLockStrategy}>Lock the whole {label(strategy)}</button>
        </>
      }
    >
      <p className="mb-2 text-xs text-ink">
        On its own this is a <strong>{single}</strong> - a different trade from the {label(strategy)} that was recommended, with different risk.
      </p>
      <ul className="list-disc pl-4 text-2xs text-ink-muted">
        {bought ? (
          <>
            <li>No sold leg pays for part of the time decay - it loses value every day the price doesn't move your way.</li>
            <li>You can lose the whole premium you pay.</li>
            <li>It is monitored with your single-leg stop and target, and a time stop halfway to expiry.</li>
          </>
        ) : (
          <>
            <li>No bought leg caps the risk - a sharp move against you can lose far more than the premium you receive{leg.optionType === "CE" ? " (the loss has no upper limit)" : ""}.</li>
            <li>It needs much more margin than the {label(strategy)}.</li>
            <li>It is monitored with your single-leg stop and target, and closed the day before expiry.</li>
          </>
        )}
      </ul>
    </Dialog>
  );
}

/** A Low-grade setup: passed the checks, but the numbers are poor - said plainly before it is locked. */
function WeakSetupDialog({ symbol, strategy, note, busy, onConfirm, onClose }: { symbol: string; strategy: string; note: string; busy: boolean; onConfirm: () => void; onClose: () => void }) {
  return (
    <Dialog
      title="This is a Low-grade setup"
      subtitle={`${symbol} · ${label(strategy)}`}
      onClose={onClose}
      busy={busy}
      width={480}
      footer={
        <>
          <button type="button" className="btn-secondary text-2xs" disabled={busy} onClick={onClose}>Don't lock</button>
          <button type="button" className="btn-primary px-4 py-1.5 text-xs" disabled={busy} onClick={onConfirm}>Lock anyway</button>
        </>
      }
    >
      <p className="mb-2 text-xs text-ink">{note}</p>
      <p className="text-2xs text-ink-muted">"Ready" means it passed the radar's safety checks - not that it is a good bet. Most of the time a setup like this is better skipped.</p>
    </Dialog>
  );
}

/**
 * The engine re-picked the strikes between viewing and clicking. Shown side by side so the user locks
 * the new contracts knowingly (one tap) - nothing is locked until they confirm.
 */
function SetupChangedDialog({ symbol, strategy, conflict, busy, onConfirm, onClose }: {
  symbol: string;
  strategy: string;
  conflict: Extract<LockConflictDetails, { reason: "SETUP_CHANGED" }>;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const list = (legs: LockLegIdentity[]) => (
    <ul className="list-none space-y-0.5 pl-0 text-xs tabular-nums">
      {legs.map((leg, i) => <li key={i} className="whitespace-nowrap">{legText(leg)} <span className="text-ink-faint">{new Date(`${leg.expiry.slice(0, 10)}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span></li>)}
    </ul>
  );
  return (
    <Dialog
      title="The strikes moved"
      subtitle={`${symbol} · ${label(strategy)}`}
      onClose={onClose}
      busy={busy}
      width={480}
      footer={
        <>
          <button type="button" className="btn-secondary text-2xs" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="button" className="btn-primary px-4 py-1.5 text-xs" disabled={busy} onClick={onConfirm}>{busy ? "Locking…" : "Lock the new setup"}</button>
        </>
      }
    >
      <p className="mb-3 text-xs text-ink">The market moved while you were looking, and the engine now picks different contracts. Nothing was locked.</p>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <p className="mb-1 text-2xs font-semibold uppercase tracking-wide text-ink-faint">You viewed</p>
          {list(conflict.viewedLegs)}
        </div>
        <div>
          <p className="mb-1 text-2xs font-semibold uppercase tracking-wide text-ink-faint">Now</p>
          {list(conflict.currentLegs)}
          <p className="mt-1 text-2xs text-ink-muted">Entry ₹{price(conflict.currentEntryPerUnit)} per unit · score {Math.round(conflict.currentScore)}</p>
        </div>
      </div>
    </Dialog>
  );
}

/** The server's refusal without its internal code: "...no longer valid (EXPECTED_EDGE_BELOW_COSTS): x" -> "...no longer valid: x". */
export const plainError = (text: string) => text.replace(/\s*\([A-Z][A-Z0-9_]{3,}\)/g, "");

/**
 * Lock / Unlock for one exact recommendation. Locking asks the server to
 * re-evaluate and freeze the CURRENT setup; the button only shows "Locked"
 * once the server's list contains it. Unlock is offered for ideas only - an
 * entered position is closed from its own page, never silently.
 */
export function LockTradeButton({
  symbol,
  strategy,
  legs,
  entryPerUnit,
  disabled = false,
  compact = false,
  allowEntered = false,
  kind = "STRATEGY",
  legIndex,
  weakNote,
  icon = "lock",
  extra,
}: {
  symbol: string;
  /** The strategy (STRATEGY / LEG), or the stock setup's CASH_EQUITY_LONG / SHORT (STOCK). */
  strategy: StrategyType | string;
  legs: Array<Pick<StrategyLegDto, "action" | "optionType" | "strike" | "expiry">>;
  entryPerUnit?: number;
  disabled?: boolean;
  compact?: boolean;
  allowEntered?: boolean;
  /** STRATEGY = the whole setup, LEG = legs[legIndex] alone, STOCK = the cash-equity setup. */
  kind?: "STRATEGY" | "LEG" | "STOCK";
  legIndex?: number;
  /** Set for a Low-grade setup: why it is weak - locking asks first. */
  weakNote?: string;
  /** Compact only: "watch" shows it as the watchlist star - locking a setup is how it is watched. */
  icon?: "lock" | "watch";
  /** Full size only: shown beside Lock / Unlock (e.g. Buy) until the setup is held. */
  extra?: ReactNode;
}) {
  const navigate = useNavigate();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const { data } = useGetLockedTradesQuery(LOCKED_LOOKUP_ARGS, { skip: !isAuthenticated });
  const [lockTrade, lockState] = useLockTradeMutation();
  const [openTrade, openState] = useOpenTradeMutation();
  const [archiveTrade, archiveState] = useArchiveTradeMutation();
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const [conflict, setConflict] = useState<{ details: LockConflictDetails; retry: LockOpts } | null>(null);
  const [confirmLeg, setConfirmLeg] = useState(false);
  const [confirmWeak, setConfirmWeak] = useState(false);

  const identity = lockIdentity(kind, strategy, legs, legIndex);
  const key = structureKey(symbol, identity.strategy, identity.legs);
  const locked = (data?.items ?? []).find((trade) => !FINAL.has(trade.monitorStatus) && structureKey(trade.underlyingSymbol, trade.strategy, trade.legs ?? []) === key);
  const busy = lockState.isLoading || openState.isLoading || archiveState.isLoading;

  /** `whole` locks the strategy a leg button belongs to instead of the leg; the confirm flags accept what a refusal reported. */
  const lock = async (opts: LockOpts = {}) => {
    setMessage(null);
    const as = opts.whole ? "STRATEGY" : kind;
    try {
      const input =
        as === "STOCK"
          ? { symbol, kind: as }
          : as === "LEG"
            ? { symbol, strategy: strategy as StrategyType, kind: as, legIndex, lots: 1 }
            : { symbol, strategy: strategy as StrategyType, lots: 1, expectedEntryPerUnit: opts.whole ? undefined : entryPerUnit };
      const request = as === "STOCK" ? input : {
        ...input,
        expectedLegs: legs.map(({ action, optionType, strike, expiry }) => ({ action, optionType, strike, expiry })),
        ...(opts.confirmChangedContracts ? { confirmChangedContracts: true } : {}),
        ...(opts.confirmEntryMoved ? { confirmEntryMoved: true } : {}),
      };
      const saved = await (opts.entered && as === "STRATEGY" ? openTrade(request) : lockTrade(request)).unwrap();
      setConflict(null);
      setConfirmLeg(false);
      setMessage({ tone: "ok", text: opts.entered ? "Recorded as entered - the position is now monitored." : opts.whole ? `Locked the whole ${label(strategy)} - it is now monitored.` : "Locked - the original setup is now monitored." });
      // The live opportunity may disappear on the next tick. Follow the saved position instead -
      // except from a watch star, which fills in place so the radar can keep being scanned.
      if (!(compact && icon === "watch")) navigate(`/trades/${encodeURIComponent(saved.id)}`);
    } catch (error) {
      const status = (error as { status?: number } | undefined)?.status;
      const details = lockConflictOf(error);
      setConfirmLeg(false);
      if (details) {
        // Retry with what was already confirmed plus the flag this refusal asks for.
        setConflict({ details, retry: { ...opts, [details.retryWith]: true } });
        setMessage(details.reason === "ENTRY_MOVED"
          ? { tone: "error", text: `The entry moved ${Math.round(details.movePercent)}% since you viewed it: ₹${price(details.viewedEntryPerUnit)} → ₹${price(details.currentEntryPerUnit)} per unit. Nothing was locked.` }
          : null);
        return;
      }
      setConflict(null);
      setMessage({ tone: "error", text: status === 404 ? "Locking isn't available on the server yet - the backend needs to be updated." : apiError(error, "Could not lock - the setup may have changed.") });
    }
  };

  const unlock = async () => {
    if (!locked) return;
    setMessage(null);
    try {
      await archiveTrade(locked.id).unwrap();
      setMessage({ tone: "ok", text: "Unlocked - kept in your history." });
    } catch (error) {
      setMessage({ tone: "error", text: apiError(error, "Could not unlock.") });
    }
  };

  const legWarning = confirmLeg && legIndex !== undefined && legs[legIndex] && (
    <LegWarningDialog symbol={symbol} strategy={strategy} leg={legs[legIndex]} busy={busy} onLockLeg={() => void lock()} onLockStrategy={() => void lock({ whole: true })} onClose={() => setConfirmLeg(false)} />
  );
  const setupChanged = conflict?.details.reason === "SETUP_CHANGED" && (
    <SetupChangedDialog symbol={symbol} strategy={strategy} conflict={conflict.details} busy={busy} onConfirm={() => void lock(conflict.retry)} onClose={() => setConflict(null)} />
  );
  const entryMoved = conflict?.details.reason === "ENTRY_MOVED" ? conflict : null;
  const proceed = () => (kind === "LEG" ? setConfirmLeg(true) : void lock());
  const startLock = () => (weakNote ? setConfirmWeak(true) : proceed());
  const weakWarning = confirmWeak && weakNote && (
    <WeakSetupDialog symbol={symbol} strategy={strategy} note={weakNote} busy={busy} onConfirm={() => { setConfirmWeak(false); proceed(); }} onClose={() => setConfirmWeak(false)} />
  );

  if (compact) {
    const watch = icon === "watch";
    return locked ? (
      <Link
        to={`/trades/${locked.id}`}
        className={`row-action ${watch ? "text-warn" : "text-primary"}`}
        aria-label={watch ? `${symbol} ${strategy} is on your watchlist - open it` : `${symbol} ${strategy} is locked - open it`}
        title={watch ? "Watching - locked and monitored. Open it" : "Locked - open the monitored trade"}
      >
        {watch ? <Star size={15} fill="currentColor" /> : <Lock size={15} />}
      </Link>
    ) : (
      <span className="relative inline-flex">
        <button
          type="button"
          className="row-action"
          aria-label={watch ? `Watch ${symbol} ${strategy}` : `Lock ${symbol} ${strategy}`}
          title={message?.tone === "error" ? plainError(message.text) : watch ? "Add to watchlist - lock this setup and monitor it" : "Lock this setup and monitor it"}
          disabled={disabled || busy}
          onClick={startLock}
        >
          {watch ? <Star size={15} /> : <LockOpen size={15} />}
        </button>
        {/* A compact button sits in a row of icons: the refusal floats under it instead of widening the row. */}
        {(message?.tone === "error" || entryMoved) && (
          <span className="absolute right-0 top-full z-30 mt-1.5 flex w-72 max-w-[80vw] flex-col gap-1.5 rounded-lg border border-rose-200 bg-white p-2.5 text-left text-2xs leading-snug text-slate-700 shadow-lg dark:border-rose-500/30 dark:bg-[#171b24] dark:text-slate-200">
            {message?.tone === "error" && <span role="status" className="text-loss">{plainError(message.text)}</span>}
            <span className="flex flex-wrap items-center gap-1.5">
              {entryMoved && (
                <button type="button" className="btn-secondary text-2xs" disabled={busy} onClick={() => void lock(entryMoved.retry)}>
                  Lock at the current price
                </button>
              )}
              <button type="button" className="btn-secondary text-2xs" onClick={() => { setMessage(null); setConflict(null); }}>
                OK
              </button>
            </span>
          </span>
        )}
        {legWarning}
        {setupChanged}
        {weakWarning}
      </span>
    );
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {locked ? (
        <>
          <Link to={`/trades/${locked.id}`} className="btn-primary text-2xs px-3 py-1.5 rounded inline-flex items-center gap-1.5 no-underline">
            <Lock size={13} /> {locked.tradeState === "ENTERED" ? "Entered - view monitoring" : "Locked - view monitoring"}
          </Link>
          {locked.tradeState === "IDEA" && (
            <button type="button" className="btn-secondary text-2xs" disabled={busy} onClick={() => void unlock()}>
              <LockOpen size={13} /> Unlock
            </button>
          )}
          {locked.tradeState === "IDEA" && extra}
        </>
      ) : (
        <>
          <button type="button" className="btn-primary text-2xs px-3 py-1.5 rounded inline-flex items-center gap-1.5" disabled={disabled || busy} onClick={startLock}>
            <Lock size={13} /> {lockState.isLoading ? "Checking current prices…" : kind === "LEG" ? "Lock this leg" : kind === "STOCK" ? "Lock stock setup" : "Lock trade"}
          </button>
          {extra}
          {allowEntered && kind === "STRATEGY" && (
            <button type="button" className="btn-secondary text-2xs" disabled={disabled || busy} onClick={() => void lock({ entered: true })}>
              <ShoppingCart size={13} aria-hidden /> {openState.isLoading ? "Checking current prices…" : "I already placed it"}
            </button>
          )}
          {entryMoved && (
            <button type="button" className="btn-secondary text-2xs" disabled={busy} onClick={() => void lock(entryMoved.retry)}>
              Lock at the current price
            </button>
          )}
        </>
      )}
      {message && (
        <span className={`text-2xs ${message.tone === "error" ? "text-loss" : "text-ink-muted"}`} role="status">
          {message.tone === "error" ? plainError(message.text) : message.text}
        </span>
      )}
      <p className="w-full text-2xs text-ink-faint">Locking saves an idea to monitor - no order is placed. Its P&amp;L starts near ₹0 at mid prices; what closing at bid/ask after charges would give is shown alongside.</p>
      {legWarning}
      {setupChanged}
      {weakWarning}
    </div>
  );
}
