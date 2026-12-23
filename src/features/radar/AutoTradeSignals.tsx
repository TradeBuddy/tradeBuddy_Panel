import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { RESULT as FUTURES_RESULT } from "../futures/PastFutures";
import { ArrowUpRight } from "lucide-react";
import { useGetAutoSignalsQuery, useGetRadarTopOpportunitiesQuery, type AutoRecordDto, type AutoSignalDto, type AutoSignalsDto, type RadarPastSignalDto, type RadarSignalRecordDto, type RadarTodaySignalDto, type TodayReadyDto } from "../../api/radarApi";
import type { RadarSummaryDto, RankedOpportunityDto } from "../../api/types";
import { WatchStar } from "../../components/WatchStar";
import { OiChainButton } from "../../components/OiChainButton";
import { LockTradeButton } from "../../components/LockTradeButton";
import { useGetPreferencesQuery } from "../../api/opportunityApi";
import { riskBudgets } from "../settings/riskBudget";
import { isWeakSetup, weakReason } from "../../utils/setupQuality";
import { LOCKED_LOOKUP_ARGS, useGetLockedTradesQuery } from "../../api/tradesApi";
import type { LockedTradeDto } from "../../api/types";
import { onlyEntryCost, rulesPnl, startingSpreadCost, structureKey } from "../lockedTrades/format";
export { startingSpreadCost };
import { isHolding } from "../lockedTrades/holdings";
import { ReadyFutures } from "../futures/ReadyFutures";
import { useCreateTelegramAlertLinkMutation, useGetTradeAlertPrefsQuery, useUpdateTradeAlertPrefsMutation } from "../../api/tradeAlertsApi";

/**
 * Options Radar "What to buy now", for people who buy on their own broker. One status line
 * (prices down / sell now / buy now / hold / nothing - next check), "Before you start" money guidance, one simple card
 * per signal, today's signals as still-OK-to-buy / hold / too late / sell now, the Radar's own results (labelled as
 * best case), alerts (browser, one-tap Telegram), a word glossary, and the older strategy list below as research.
 */
const inr = (v: number) => `${v < 0 ? "-" : ""}₹${Math.abs(Math.round(v)).toLocaleString("en-IN")}`;
/**
 * Option prices move in ₹0.05 steps (NSE/BSE tick size) - a broker rejects a limit or stop like ₹533.01. Every order
 * price shown is a valid tick so it can be typed straight into Groww, Zerodha or any broker, rounded to the safe side:
 * a buy limit and a sell target round DOWN (never pay more; the target fills), a stop-loss on a bought option rounds UP
 * (exits a touch early, never late). Prices that aren't orders (now, bought at) round to the nearest tick.
 */
const TICK = 0.05;
const fmt = (v: number) => `₹${v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const toTick = (v: number, round: (x: number) => number) => fmt(Math.round(round(v / TICK) * TICK * 100) / 100);
export const tickPx = (v: number) => toTick(v, Math.round);
/** Buy limit / "pay at most", and sell targets. */
export const maxPx = (v: number) => toTick(v, (x) => Math.floor(x + 1e-9));
/** Stop-loss for a bought option. */
export const stopPx = (v: number) => toTick(v, (x) => Math.ceil(x - 1e-9));
const px = tickPx;
const signed = (v: number) => `${v > 0 ? "+" : ""}${inr(v)}`;
const isBuy = (s: AutoSignalDto) => s.action === "BUY_CALL" || s.action === "BUY_PUT";
const timeIst = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }) : "-");
const RECENT_EXIT_MS = 15 * 60_000;
const notificationsSupported = () => typeof window !== "undefined" && "Notification" in window;
const dayWords = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(",", "");

const store = {
  get(key: string): string | null { try { return window.localStorage.getItem(key); } catch { return null; } },
  set(key: string, value: string) { try { window.localStorage.setItem(key, value); } catch { /* private mode */ } },
};

/** Every user-facing phrase of the panel. */
const TEXT = {
  en: {
    title: "What to buy now",
    intro: "You buy and sell on your own broker (Groww, Zerodha, Upstox…) - TradeBuddy never places orders.",
    whyOnly: "Why only NIFTY and SENSEX? These signals made money in testing only on these two. BANKNIFTY lost money in the test we ran, and stocks aren't covered yet.",
    loading: "Loading signals…",
    beforeTitle: "Before you start",
    before: (g: AutoSignalsDto["guide"]) => [
      `Keep at least ${inr(g.minCapital)} for this. In a year of testing (1 lot), a bad run lost up to ${inr(g.worstFall)} before it recovered.`,
      `About half the trades lose - the winners are bigger. In testing, up to ${g.longestLosingRun} lost in a row.`,
      "Never more than 1 lot per signal, and never add lots to win back a loss.",
      `Hold one signal at a time. The ${inr(g.minCapital)} above is for one at a time - two open together means double the risk.`,
      "Right after buying, place your target and stop-loss at your broker (a GTT / OCO order), so you don't have to keep watching.",
      "Same-day trades only: sell by 15:15.",
      "Figures assume a discount broker (about ₹20 an order). With a full-service broker your profit will be a little lower.",
      "Alerts can be up to about half a minute late - the GTT / OCO order at your broker is what really protects you.",
    ],
    dataDown: "Prices are not updating - don't buy now.",
    loadError: "Couldn't load the signals.", loginExpired: "Your login has expired - log in again to see signals.", retry: "Try again",
    needBroker: "Live signals are unavailable right now - live market data is offline. Please contact your admin.",
    conflict: (a: string, b: string) => `Signals disagree: ${a} vs ${b}. The market is undecided - safer to skip. If you trade, buy only BEST NOW, never both.`,
    opposite: "Opposite to BEST NOW - don't buy both.",
    expiryDay: (sym: string, exp: string) => `Today is ${sym} expiry day. Buy the ${exp} contract shown - not today's expiring one, which can lose most of its value within hours.`,
    eventBanner: (name: string, at: string) => `Big news today: ${name} at ${at}. Prices can jump. The trend signal is off today; the other signals also lost money on such days in testing - skip or keep it small.`,
    disclaimer: "Information only - not investment advice. You decide and place every order yourself, and options can lose most of what you pay.",
    phoneAlerts: "On this phone, use Telegram for alerts.",
    pastTitle: "Earlier signals and what happened",
    pastLine: (time: string, c: string, entry: string, why: string, exit: string) => `${time} ${c}: bought ${entry} → ${why} ${exit}`,
    whyMomentum: (sym: string, pct: string) => `${sym} is ${pct} from today's open and still moving that way; the prediction engine agrees.`,
    whyGap: (sym: string, pct: string) => `${sym} opened ${pct} vs yesterday; this bets the gap reverses.`,
    whyIndicator: (up: boolean, score: string) => `Chart indicators point ${up ? "up" : "down"} (score ${score}).`,
    todayLine: (v: "STRONG" | "OK" | "WEAK", rr: number | null) => v === "STRONG" ? `Good today${rr ? `: the possible profit is ${rr}x the possible loss` : ""}.` : v === "WEAK" ? "" : `Fair today${rr ? `: the possible profit is ${rr}x the possible loss` : ""}.`,
    bufferNote: (p: string) => `Results count ${p} - the seller's price plus a small cost buffer.`,
    sellNow: (c: string, why: string, pnl: string) => `Sell now: ${c} - ${why}${pnl}.`,
    buyNow: (c: string) => `Buy now: ${c} - see the card below.`,
    buyFromRow: (c: string, at: string, until: string, max: string) => `Buy now: ${c} (shown ${at}) - until ${until}, at ${max} or less.`,
    hold: (c: string, sell: string) => `If you bought ${c}: hold. ${sell}`,
    weakNow: (next: string) => `The signals now are weaker - better to skip. ${next}.`,
    nothing: (next: string) => `Nothing to buy right now. ${next}.`,
    good: "GOOD - BUY", fair: "FAIR - only if no BEST NOW", weak: "WEAKER TODAY",
    weakLine: "Weaker today: the possible loss is about as big as the possible profit. Better to skip.",
    call: (s: string) => `Call - gains if ${s} rises`, put: (s: string) => `Put - gains if ${s} falls`,
    names: { MIDDAY_MOMENTUM: "Trend signal", GAP_FADE: "Opening-gap reversal", INDICATOR: "Indicator signal" } as Record<string, string>,
    buy: (name: string, p: string) => `Buy ${name} at about ${p}.`,
    lossAt: (p: string) => p, lossWhen: (s: string, lvl: number) => `when ${s} reaches ${lvl}`,
    sell: (t: string, loss: string) => `Target ${t} · Stop-loss ${loss} · Sell by 15:15 whatever the price.`,
    sellNoTarget: (loss: string) => `Stop-loss ${loss} · Exit: sell at 15:15 whatever the price.`,
    money: (lot: number, cost: string) => `1 lot (${lot}) costs ${cost}`, canMake: "you can make about", orLose: "or lose about", lose: "lose about",
    noQuote: (s: string, side: string, k: number | null) => `Signal on ${s} (${side} near ${k ?? "-"}) - the live option price is not available yet; wait for it before buying.`,
    details: "Order details & why",
    limit: (p: string, max: string, by: string | null) => `Limit order ${p}; do not pay more than ${max}.${by ? ` Buy by ${by} only.` : ""}`,
    first: (at: string, p: string, max: string) => `First shown at ${at} for ${p} - skip it if the price is now above ${max}.`,
    gtt: (t: string | null, sl: string | null) => `After buying, place a GTT / OCO order at your broker${t ? `: target ${t}` : ""}${sl ? `${t ? "," : ":"} stop-loss ${sl}` : ""}.`,
    slNote: (s: string, lvl: number) => `The stop-loss price is worked out from ${s} ${lvl}, so it can differ a little.`,
    trail: (p: string) => `Once it reaches ${p}, sell when less than 70% of its best profit is left.`,
    why: "Why", testing: "In testing (simulated prices)",
    todayTitleOpen: "Already bought today's signal?", todayTitleDone: "Today's signals",
    stillOk: "STILL OK TO BUY", holdBadge: "KEEP HOLDING", sellBadge: "SELL NOW", done: "CLOSED",
    boughtAt: (p: string, at: string) => `Signal price ${p} at ${at}`,
    lotQty: (lot: number) => `1 lot = ${lot} qty`, perLot: "per lot",
    stillOkText: (until: string, max: string) => `Still OK to buy until ${until}, at ${max} or less.`,
    tooLate: "Too late to buy this one now - this is only for people who already bought it.",
    smallDip: "A small minus right after buying is normal (the buy/sell price gap and charges). Don't sell in a panic - your stop-loss order decides.",
    dipBig: (pct: number) => `Down ${pct}% from the signal price, still above the stop-loss. The plan: sell only at the target, the stop-loss or 15:15.`,
    sameBet: "Same bet as BEST NOW (NIFTY and SENSEX move together) - buy only one of them.",
    overLimit: (loss: string, limit: string) => `Too big for you: this can lose about ${loss} at the stop-loss - more than your limit of ${limit} per trade (Preferences → Max risk per trade). Skip it.`,
    overLimitStatus: (c: string, loss: string, limit: string) => `Skip: ${c} can lose about ${loss} at the stop-loss - more than your ${limit} limit per trade.`,
    heldOpposite: (contract: string, at: string) => `Opposite bet to ${contract} (shown ${at}), which is still open. If you bought that one, don't buy this.`,
    heldSame: (contract: string, at: string) => `${contract} (shown ${at}) is still open. If you hold it, skip this - two at once doubles your risk.`,
    noGood: "No GOOD signal right now - the ones below are only FAIR.",
    howToBuy: (max: string, by: string | null) => `Buy with a LIMIT order at ${max} or less - not a market order.${by ? ` Buy by ${by} only; if it hasn't filled by then, skip it.` : ""}`,
    grid: { max: (m: string) => `max ${m}`, buy: "Buy at", target: "Target", stop: "Stop-loss", exit: "Sell by", hold: "Hold to 15:15", cost: "Cost (1 lot)", profit: "Profit at target", loss: "Loss at stop-loss", exp: "Expiry" },
    otherFair: (n: number) => `Other fair signals (${n})`,
    whyHold: "Why hold?",
    sold: (why: string, p: string, at: string) => `Sold: ${why} at ${p} (${at})`,
    holdNoTarget: "Holding to 15:15 is the tested rule for this signal. In a year of testing, locking in profit early cut the total by about half - the big days pay for the others, so a gain like this can still shrink before 15:15.",
    now: "now",
    resultsTitle: (since: string | null) => `Track record${since ? ` since ${since}` : ""}`,
    resultsNote: "Counted as if bought at the signal price and sold on time - your own results will usually be a little lower.",
    calls: "Calls", puts: "Puts", last30: "Last 30 days",
    noResults: "no results yet",
    results: (n: number, won: number, net: string) => `${n} signal${n > 1 ? "s" : ""}, ${won} won, ${net}`,
    resultsStart: "Starts when the first signal closes (signals close by 15:15).",
    streak: (n: number, max: number) => `The last ${n} signals lost. This happens - in testing up to ${max} lost in a row. Don't add lots to win it back.`,
    whyNothing: (_n: number, at: string) => `Why no new signal right now? (updated ${at} IST)`,
    exitReason: (r: string | null) => r ?? "Exit",
    nextLine: (n: NonNullable<AutoSignalsDto["nextCheck"]>) =>
      n.kind === "CLOSED_TODAY" ? `The market is closed today - next check ${n.day} 09:30`
        : n.kind === "BEFORE_OPEN" ? "Checks start at 09:30 and run every minute until 14:30"
          : n.kind === "GAP_NOW" || n.kind === "WATCHING" ? "Checking every minute until 14:30"
              : `Next check: ${n.day} 09:30`,
    alertBrowserOn: "🔔 Browser alerts on", alertBrowserOff: "🔔 Turn on browser alerts",
    alertNudge: "Signals last only a few minutes - turn on alerts so you don't miss one.",
    tgOn: "Telegram alerts on", tgTurnOn: "Turn on Telegram alerts", tgConnect: "Connect Telegram", tgOpen: "Open Telegram and tap Start",
    tgManual: (bot: string | null) => [`In Telegram, open ${bot ? `@${bot}` : "the TradeBuddy bot"} and tap Start.`, "Open @userinfobot and tap Start - it replies with your id number.", "Paste that number in Preferences → Alerts → Telegram chat id, then come back and turn on Telegram alerts."],
    howTitle: "How it works, rules and past results",
    weakerTitle: (n: number) => `${n} weaker signal${n === 1 ? "" : "s"} - most people skip ${n === 1 ? "it" : "these"}`,
    glossTitle: "What do these words mean?",
    gloss: [
      ["Call (CE)", "an option that gains when the index goes up."], ["Put (PE)", "an option that gains when the index goes down."],
      ["Premium", "the price of one option unit; you pay premium × lot size."], ["Lot", "the fixed number of units bought together - set by the exchange; each card shows it."],
      ["Target", "the price where you sell for profit."], ["Stop-loss", "the price where you sell to stop a bigger loss."],
      ["Expiry", "the date the option ends; these signals pick the next weekly expiry."], ["GTT / OCO", "one order at your broker with both target and stop-loss - whichever comes first sells, the other is cancelled."],
    ] as Array<[string, string]>,
  },
};
type T = (typeof TEXT)["en"];

function results(t: T, r: AutoRecordDto | undefined): string {
  if (!r || r.trades === 0) return t.noResults;
  return t.results(r.trades, Math.round(((r.winPct ?? 0) * r.trades) / 100), signed(r.net));
}

/** The sell plan in one sentence. */
function sellSentence(t: T, target: number | null, stop: number | null, indexStop: number | null, symbol: string): string {
  const loss = stop !== null ? t.lossAt(stopPx(stop)) : indexStop !== null ? t.lossWhen(symbol, indexStop) : t.lossAt("-");
  return target !== null ? t.sell(maxPx(target), loss) : t.sellNoTarget(loss);
}

/** The plain-language "why" for a live signal (falls back to the server's reason). */
function whyText(t: T, s: AutoSignalDto): string {
  const pct = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;
  if (s.experiment === "MIDDAY_MOMENTUM" && s.movePercent != null) return t.whyMomentum(s.symbol, pct(s.movePercent));
  if (s.experiment === "GAP_FADE" && s.movePercent != null) return t.whyGap(s.symbol, pct(s.movePercent));
  if (s.experiment === "INDICATOR" && s.score != null) return t.whyIndicator(s.score > 0, s.score.toFixed(2));
  return s.reason;
}

function VerdictBadge({ t, verdict }: { t: T; verdict: "STRONG" | "OK" | "WEAK" | null | undefined }) {
  const v = verdict ?? "OK";
  const cls = v === "STRONG" ? "bg-emerald-600 text-white" : v === "WEAK" ? "bg-amber-500 text-white" : "bg-sky-600 text-white";
  return <span className={`rounded px-2 py-0.5 text-[0.7rem] font-extrabold ${cls}`}>{v === "STRONG" ? t.good : v === "WEAK" ? t.weak : t.fair}</span>;
}

function SignalCard({ t, s, dark, best, opposite = false, held = null, overLimit = null }: { t: T; s: AutoSignalDto; dark: boolean; best: boolean; opposite?: boolean; held?: string | null; overLimit?: string | null }) {
  const c = s.contract, today = s.today;
  const weak = today?.verdict === "WEAK";
  const strong = dark ? "text-slate-100" : "text-slate-900";
  const soft = dark ? "text-slate-400" : "text-slate-500";
  const optionType = c?.optionType ?? (s.action === "BUY_CALL" ? "CE" : "PE");
  const tone = weak ? (dark ? "border-amber-500/40 bg-amber-500/5" : "border-amber-300 bg-amber-50/60")
    : best ? (dark ? "border-emerald-500/50 bg-emerald-500/10" : "border-emerald-400 bg-emerald-50") : dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-200 bg-white";
  const stop = c?.stopPremium ?? today?.stopOptionPrice ?? null;
  const optionBadgeTone = optionType === "CE"
    ? (dark ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30" : "bg-emerald-50 text-emerald-700 border-emerald-200")
    : (dark ? "bg-rose-500/20 text-rose-300 border-rose-500/30" : "bg-rose-50 text-rose-700 border-rose-200");
  const strategyName = s.label || t.names[s.experiment];
  return (
    <div className={`rounded-xl border p-3 text-sm ${tone} ${best ? "ring-2 ring-emerald-500/50" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {best && <span className="rounded bg-emerald-700 px-2 py-0.5 text-[0.7rem] font-extrabold text-white">BEST NOW</span>}
          <VerdictBadge t={t} verdict={today?.verdict} />
          <span className={`rounded border px-1.5 py-0.5 text-[0.68rem] font-extrabold ${optionBadgeTone}`}>{optionType}</span>
          <span className={`rounded px-1.5 py-0.5 text-[0.68rem] font-semibold ${dark ? "bg-slate-800 text-slate-300" : "bg-slate-100 text-slate-700"}`}>{strategyName}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <WatchStar symbol={s.symbol} />
          <OiChainButton symbol={s.symbol} variant="icon" />
        </div>
      </div>
      {c ? (
        <>
          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex flex-wrap items-baseline gap-2">
              <p className={`m-0 text-base font-extrabold tracking-tight ${strong}`}>{c.tradingName}</p>
              <span className={`rounded px-1.5 py-0.5 text-[0.7rem] font-semibold ${dark ? "bg-indigo-500/15 text-indigo-300" : "bg-indigo-50 text-indigo-700"}`}>
                {t.grid.exp} {dayWords(c.expiry)}
              </span>
            </div>
            <span className={`text-xs font-semibold ${soft}`}>{t.lotQty(c.lotSize)}</span>
          </div>
          <div className={`mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4 rounded-xl border p-2.5 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200/90 bg-white/90"}`}>
            <div>
              <span className={`block text-[0.65rem] font-bold uppercase tracking-wide ${soft}`}>{t.grid.buy}</span>
              <strong className={`text-sm font-extrabold tabular-nums ${strong}`}>{px(c.ask ?? c.premium)}</strong>
              <span className={`block text-[0.65rem] font-semibold ${soft}`}>{t.grid.max(maxPx(c.maxBuyPrice))}</span>
            </div>
            <div>
              <span className={`block text-[0.65rem] font-bold uppercase tracking-wide ${soft}`}>{t.grid.target}</span>
              <strong className="text-sm font-extrabold tabular-nums text-emerald-600">{c.targetPremium != null ? maxPx(c.targetPremium) : t.grid.hold}</strong>
            </div>
            <div>
              <span className={`block text-[0.65rem] font-bold uppercase tracking-wide ${soft}`}>{t.grid.stop}</span>
              <strong className="text-sm font-extrabold tabular-nums text-rose-600">{stop !== null ? stopPx(stop) : s.indexStop !== null ? `${s.symbol} ${s.indexStop}` : "-"}</strong>
            </div>
            <div>
              <span className={`block text-[0.65rem] font-bold uppercase tracking-wide ${soft}`}>{t.grid.exit}</span>
              <strong className={`text-sm font-extrabold tabular-nums ${strong}`}>15:15</strong>
            </div>
          </div>
          {/* How to buy without overpaying: a limit order at the most-to-pay price, and a time after which to skip it. */}
          <p className={`m-0 mt-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${dark ? "bg-sky-500/10 text-sky-200" : "bg-sky-50 text-sky-900"}`}>{t.howToBuy(maxPx(c.maxBuyPrice), s.validUntil ?? null)}</p>
          <div className={`mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs ${dark ? "text-slate-300" : "text-slate-700"}`}>
            <span>{t.grid.cost}: <strong className={strong}>{inr(c.costPerLot)}</strong></span>
            {today?.profitAtTarget != null && <span>{t.grid.profit}: <strong className="text-emerald-600">+{inr(today.profitAtTarget)}</strong></span>}
            {today?.lossAtStop != null && <span>{t.grid.loss}: <strong className="text-rose-600">-{inr(today.lossAtStop)}</strong></span>}
          </div>
          <div className="mt-1">
            <LockTradeButton
              symbol={s.symbol}
              strategy={s.action === "BUY_CALL" ? "LONG_CALL" : "LONG_PUT"}
              legs={[{ action: "BUY", optionType: c.optionType, strike: c.strike, expiry: c.expiry }]}
              entryPerUnit={c.ask ?? c.premium}
              allowEntered
              weakNote={weak ? t.weakLine : undefined}
            />
          </div>
          {weak && <p className="m-0 mt-1.5 text-xs font-semibold text-amber-600">{t.weakLine}</p>}
          {opposite && <p className="m-0 mt-1.5 text-xs font-semibold text-amber-600">{t.opposite}</p>}
          {overLimit && <p className="m-0 mt-1.5 rounded-lg bg-rose-500/10 px-2 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300">{overLimit}</p>}
          {held && <p className="m-0 mt-1.5 text-xs font-semibold text-amber-600">{held}</p>}
          {c.todayIsExpiry && <p className="m-0 mt-1.5 text-xs font-semibold text-amber-600">{t.expiryDay(s.symbol, dayWords(c.expiry))}</p>}
          <details className="mt-2">
            <summary className={`cursor-pointer py-1.5 text-xs font-semibold ${soft}`}>{t.details}</summary>
            <ul className={`m-0 mt-1.5 list-disc pl-4 text-xs ${dark ? "text-slate-300" : "text-slate-700"}`}>
              <li>{t.limit(px(c.premium), maxPx(c.maxBuyPrice), s.validUntil ?? null)}</li>
              {s.firstShown && <li>{t.first(timeIst(s.firstShown.at), px(s.firstShown.premium), px(s.firstShown.premium * 1.03))}</li>}
              <li>{t.gtt(c.targetPremium != null ? maxPx(c.targetPremium) : null, stop != null ? stopPx(stop) : null)}</li>
              {stop !== null && s.indexStop !== null && c.stopPremium === null && <li>{t.slNote(s.symbol, s.indexStop)}</li>}
              {c.trailFrom != null && <li>{t.trail(px(c.trailFrom))}</li>}
              <li>{t.why}: {whyText(t, s)}</li>
              {today && t.todayLine(today.verdict, today.rewardRisk) && <li>{t.todayLine(today.verdict, today.rewardRisk)}</li>}
              {c.ask != null && c.ask !== c.premium && <li>{t.bufferNote(px(c.premium))}</li>}
              {s.evidence && <li>{t.testing}{t === TEXT.en ? ` (${s.evidence.basis})` : ""}: {s.evidence.trades} trades, {s.evidence.winPct}% won, {signed(s.evidence.avgNetPerTrade)} / trade / lot.</li>}
            </ul>
          </details>
        </>
      ) : (
        <p className={`m-0 mt-2 ${strong}`}>{t.noQuote(s.symbol, optionType, s.atmStrike)}</p>
      )}
    </div>
  );
}

/** One of today's signals, for people who bought it. */
function TodayRow({ t, r, dark }: { t: T; r: RadarTodaySignalDto; dark: boolean }) {
  const soft = dark ? "text-slate-400" : "text-slate-500";
  const strong = dark ? "text-slate-100" : "text-slate-900";
  const sellNow = r.status === "CLOSED" && r.exitAt !== null && Date.now() - Date.parse(r.exitAt) < RECENT_EXIT_MS;
  const okToBuy = r.status === "OPEN" && r.canStillBuy;
  const badge = okToBuy ? [t.stillOk, "bg-emerald-600"] : r.status === "OPEN" ? [t.holdBadge, "bg-sky-600"] : sellNow ? [t.sellBadge, "bg-amber-500"] : [t.done, "bg-slate-500"];
  const box = sellNow
    ? dark ? "border-amber-500/50 bg-amber-500/10" : "border-amber-300 bg-amber-50"
    : okToBuy ? (dark ? "border-emerald-500/40 bg-emerald-500/10" : "border-emerald-300 bg-emerald-50")
      : dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-200 bg-white";
  const whyHold = r.status === "OPEN" && r.targetPremium === null && r.pnl != null && r.pnl > 0;
  const dipPct = r.status === "OPEN" && r.price != null && r.entryPremium > 0 ? Math.round((1 - r.price / r.entryPremium) * 100) : 0;
  const stopHit = r.stopPremium != null && r.price != null && r.price <= r.stopPremium;
  return (
    <div className={`rounded-xl border px-3 py-2.5 text-xs ${box}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`flex flex-wrap items-center gap-1.5 text-sm font-bold ${strong}`}>
          <span className={`rounded px-1.5 py-0.5 text-[0.62rem] font-extrabold text-white ${badge[1]}`}>{badge[0]}</span>
          {r.contract}
          <span className={`text-xs font-normal ${soft}`}>· {t.lotQty(r.lotSize)}</span>
        </span>
        {r.pnl != null && (
          <span className={`text-sm font-extrabold tabular-nums ${r.pnl >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
            {signed(r.pnl)} <span className={`text-[0.65rem] font-semibold ${soft}`}>{t.perLot}</span>
          </span>
        )}
      </div>
      {r.status === "OPEN" ? (
        <>
          <p className={`m-0 mt-1 ${dark ? "text-slate-300" : "text-slate-700"}`}>
            {t.boughtAt(px(r.entryPremium), timeIst(r.shownAt))} → {t.now} <b>{r.price != null ? px(r.price) : "-"}</b>
          </p>
          <p className={`m-0 mt-1 font-semibold ${strong}`}>{sellSentence(t, r.targetPremium, r.stopPremium, r.indexStop, r.symbol)}</p>
          <p className={`m-0 mt-1 ${okToBuy ? "font-semibold text-emerald-700 dark:text-emerald-400" : soft}`}>
            {okToBuy ? t.stillOkText(timeIst(r.buyUntil), maxPx(r.maxBuyPrice)) : t.tooLate}
          </p>
          {dipPct > 0 && !stopHit && <p className={`m-0 mt-1 ${soft}`}>{dipPct <= 3 ? t.smallDip : t.dipBig(dipPct)}</p>}
          {whyHold && (
            <details className="mt-1">
              <summary className={`cursor-pointer py-1.5 font-semibold ${soft}`}>{t.whyHold}</summary>
              <p className={`m-0 mt-1 ${soft}`}>{t.holdNoTarget}</p>
            </details>
          )}
        </>
      ) : (
        <p className={`m-0 mt-1 ${dark ? "text-slate-300" : "text-slate-700"}`}>
          {t.boughtAt(px(r.entryPremium), timeIst(r.shownAt))} · {t.sold(t.exitReason(r.exitReason), r.price != null ? px(r.price) : "-", timeIst(r.exitAt))}
        </p>
      )}
    </div>
  );
}

/** One setup that was Ready today - stocks and indices, options and futures. */
function ReadyRow({ r, dark }: { r: TodayReadyDto; dark: boolean }) {
  const waiting = r.result === "ENTRY_PENDING";
  const ended = !!r.result && !waiting;
  const soft = dark ? "text-slate-400" : "text-slate-500";
  return (
    <div className={`rounded-xl border px-3 py-2.5 text-xs ${dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-200 bg-white"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`flex flex-wrap items-center gap-1.5 text-sm font-bold ${dark ? "text-slate-100" : "text-slate-900"}`}>
          <span className={`rounded px-1.5 py-0.5 text-[0.62rem] font-extrabold text-white ${r.ready ? "bg-emerald-600" : "bg-slate-500"}`}>{r.ready ? "READY NOW" : ended ? "ENDED" : "EARLIER TODAY"}</span>
          {r.symbol} · {r.label}
          <span className={`text-xs font-normal ${soft}`}>· {r.kind === "FUTURE" ? "Futures" : "Options"}</span>
        </span>
        {r.pnl === null ? <span className={soft}>{waiting ? "Entry price not reached yet" : ended ? "" : "Price not updating"}</span> : (
          <span className={`text-sm font-extrabold tabular-nums ${r.pnl >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
            {signed(r.pnl)} <span className={`text-[0.65rem] font-semibold ${soft}`}>per lot</span>
          </span>
        )}
      </div>
      <p className={`m-0 mt-1 ${dark ? "text-slate-300" : "text-slate-700"}`}>{r.contract} · shown at {timeIst(r.shownAt)}{r.target !== null && ` · Target ${px(r.target)}`}{r.stop !== null && ` · Stop-loss ${px(r.stop)}`}</p>
      <p className={`m-0 mt-1 ${soft}`}>
        {ended ? `${FUTURES_RESULT[r.result!] ?? "Closed"} - this one is over.` : r.ready ? "Still Ready." : "Not Ready any more - don't buy it now. This is only for people who already bought it."}
        {r.link && <> <Link to={r.link} className="font-bold text-blue-600 no-underline dark:text-blue-400">See the plan →</Link></>}
      </p>
    </div>
  );
}

function TodayList({ t, rows, ready, dark, liveKeys }: { t: T; rows: RadarTodaySignalDto[]; ready: TodayReadyDto[]; dark: boolean; liveKeys?: Set<string> }) {
  const visible = rows.filter((r) => !(r.status === "OPEN" && r.canStillBuy && liveKeys?.has(`${r.symbol}|${r.experiment}|${r.optionType}`)));
  if (!visible.length && !ready.length) return null;
  const soft = dark ? "text-slate-400" : "text-slate-500";
  // Rows are for people who already bought - the heading says so, so a "Keep holding" never reads as an instruction to buy.
  const anyOpen = ready.length > 0 || visible.some((r) => r.status === "OPEN");
  return (
    <div className="mt-4">
      <p className={`m-0 text-xs font-extrabold uppercase tracking-wide ${soft}`}>{anyOpen ? t.todayTitleOpen : t.todayTitleDone}</p>
      <div className="mt-1.5 grid gap-2">
        {visible.map((r) => <TodayRow key={r.id} t={t} r={r} dark={dark} />)}
        {ready.map((r) => <ReadyRow key={r.id} r={r} dark={dark} />)}
      </div>
    </div>
  );
}

function ResultsBlock({ t, r, dark }: { t: T; r: RadarSignalRecordDto; dark: boolean }) {
  const soft = dark ? "text-slate-400" : "text-slate-500";
  return (
    <div className={`mt-3 text-xs ${soft}`}>
      <p className={`m-0 font-semibold ${dark ? "text-slate-200" : "text-slate-800"}`}>{t.resultsTitle(r.since)}</p>
      <p className="m-0 mt-0.5">
        {r.all.trades > 0 ? <>{t.calls} {results(t, r.calls)} · {t.puts} {results(t, r.puts)} · {t.last30} {results(t, r.last30Days)}</> : t.resultsStart}
      </p>
      {r.all.trades > 0 && <p className="m-0 mt-0.5 opacity-80">{t.resultsNote}</p>}
    </div>
  );
}

function PastList({ t, rows, dark }: { t: T; rows: RadarPastSignalDto[]; dark: boolean }) {
  if (!rows.length) return null;
  const days = [...new Set(rows.map((r) => r.tradeDate))];
  return (
    <details className="mt-2">
      <summary className={`cursor-pointer text-xs font-semibold ${dark ? "text-slate-400" : "text-slate-600"}`}>{t.pastTitle} ({rows.length})</summary>
      <div className={`mt-1.5 grid gap-1.5 text-xs ${dark ? "text-slate-300" : "text-slate-700"}`}>
        {days.map((day) => (
          <div key={day}>
            <p className="m-0 font-bold">{dayWords(day)}</p>
            <ul className="m-0 list-none p-0">
              {rows.filter((r) => r.tradeDate === day).map((r) => (
                <li key={r.id} className="flex flex-wrap justify-between gap-x-2">
                  <span>{t.pastLine(timeIst(r.shownAt), r.contract, px(r.entryPremium), t.exitReason(r.exitReason), r.exitPremium != null ? px(r.exitPremium) : "-")}</span>
                  {r.netPnl != null && <b className={r.netPnl >= 0 ? "text-emerald-600" : "text-rose-600"}>{signed(r.netPnl)}</b>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </details>
  );
}

function useSignalNotifications(t: T, rows: RadarTodaySignalDto[] | undefined, enabled: boolean) {
  const seen = useRef<Map<string, string> | null>(null);
  useEffect(() => {
    if (!rows) return;
    const before = seen.current;
    seen.current = new Map(rows.map((r) => [r.id, r.status]));
    if (!before || !enabled || typeof Notification === "undefined" || Notification.permission !== "granted") return;
    for (const r of rows) {
      if (r.verdict === "WEAK") continue;
      try {
        if (!before.has(r.id) && r.status === "OPEN") new Notification(`BUY ${r.contract}`, { body: `${px(r.entryPremium)} · ${sellSentence(t, r.targetPremium, r.stopPremium, r.indexStop, r.symbol)}`, tag: `buy-${r.id}` });
        else if (before.get(r.id) === "OPEN" && r.status === "CLOSED") new Notification(`SELL ${r.contract}`, { body: `${t.exitReason(r.exitReason)} · ${r.price != null ? px(r.price) : "-"}${r.pnl != null ? ` (${signed(r.pnl)})` : ""}`, tag: `sell-${r.id}` });
      } catch { /* notifications unsupported */ }
    }
  }, [t, rows, enabled]);
}

function AlertControls({ t, dark, browserOn, setBrowserOn }: { t: T; dark: boolean; browserOn: boolean; setBrowserOn: (on: boolean) => void }) {
  const { data: prefs } = useGetTradeAlertPrefsQuery();
  const [update, { isLoading }] = useUpdateTradeAlertPrefsMutation();
  const [createLink, linkState] = useCreateTelegramAlertLinkMutation();
  const [manual, setManual] = useState<string | null | false>(false);
  const telegramSet = !!prefs?.prefs.channels.telegramChatId;
  const telegramOn = !!prefs?.prefs.radarSignalAlerts;
  const btn = `min-h-[40px] rounded-lg border px-3 py-1 text-xs font-semibold sm:min-h-0 ${dark ? "border-[#2d3342] bg-[#171b24] text-slate-200" : "border-slate-300 bg-white text-slate-700"}`;
  const toggleBrowser = async () => {
    if (browserOn) return setBrowserOn(false);
    if (typeof Notification === "undefined") return;
    const permission = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
    setBrowserOn(permission === "granted");
  };
  // Telegram is the only alert on phones without browser notifications - signals last only minutes.
  const connect = async () => {
    const r = await createLink().unwrap().catch(() => null);
    if (r?.available && r.url) window.open(r.url, "_blank", "noopener");
    else setManual(r?.botUsername ?? null);
  };
  return (
    <div className="flex flex-col items-start gap-1.5 lg:items-end">
      <div className="flex flex-wrap items-center gap-1.5">
        {notificationsSupported()
          ? <button type="button" className={btn} onClick={() => void toggleBrowser()} aria-pressed={browserOn}>{browserOn ? t.alertBrowserOn : t.alertBrowserOff}</button>
          : <span className={`text-[0.7rem] ${dark ? "text-slate-400" : "text-slate-600"}`}>{t.phoneAlerts}</span>}
        {telegramSet
          ? <button type="button" className={btn} disabled={isLoading} aria-pressed={telegramOn} onClick={() => void update({ radarSignalAlerts: !telegramOn })}>{telegramOn ? t.tgOn : t.tgTurnOn}</button>
          : <button type="button" className={btn} disabled={linkState.isLoading} onClick={() => void connect()}>{linkState.data?.available ? t.tgOpen : t.tgConnect}</button>}
      </div>
      {manual !== false && !telegramSet && (
        <ol className={`m-0 max-w-xs pl-4 text-[0.7rem] ${dark ? "text-slate-400" : "text-slate-600"}`}>{t.tgManual(manual).map((step) => <li key={step}>{step}</li>)}</ol>
      )}
    </div>
  );
}

/** "Ready 12 min" from when the setup entered its current status. */
const readyFor = (since?: string) => {
  if (!since) return null;
  const mins = Math.floor((Date.now() - new Date(since).getTime()) / 60_000);
  if (!Number.isFinite(mins) || mins < 1) return "Ready just now";
  return mins < 60 ? `Ready ${mins} min` : `Ready ${Math.floor(mins / 60)}h ${mins % 60}m`;
};

/**
 * The chance of profit that goes with the plan: over the holding period (the same span as the expected profit) when
 * the radar sends one, else the to-expiry figure - labelled either way, so two time frames are never mixed silently.
 */
export function setupChance(o: Pick<RankedOpportunityDto, "probabilityOfProfit" | "holdingOutlook">): { label: string; value: number | null } {
  const hold = o.holdingOutlook;
  if (hold && hold.probabilityOfProfit !== null) return { label: `Chance · ${hold.label.toLowerCase()}`, value: hold.probabilityOfProfit };
  return { label: "Chance · to expiry", value: o.probabilityOfProfit };
}

/** Identical legs once, with a count: a 1:2 backspread reads "BUY 2× 2260 CE", not the same chip twice. */
export function mergedLegs(legs: RankedOpportunityDto["legs"]) {
  const out: Array<{ action: string; strike: number; optionType: string; count: number }> = [];
  for (const leg of legs) {
    const same = out.find((m) => m.action === leg.action && m.strike === leg.strike && m.optionType === leg.optionType);
    if (same) same.count += 1;
    else out.push({ action: leg.action, strike: leg.strike, optionType: leg.optionType, count: 1 });
  }
  return out;
}

/** A Ready setup to buy: the legs, three numbers, the one thing to expect after buying, and the Radar's own actions. */
function ReadySetupCard({ o, dark, otherOnStock, best = false, alternatives = 0 }: { o: RankedOpportunityDto; dark: boolean; otherOnStock: number; best?: boolean; alternatives?: number }) {
  const soft = dark ? "text-slate-400" : "text-slate-500";
  const strong = dark ? "text-white" : "text-slate-950";
  const weak = isWeakSetup(o);
  const weakNote = weak ? weakReason(o, inr) : undefined;
  const detail = `/opportunity/${encodeURIComponent(o.underlyingSymbol)}/${encodeURIComponent(o.strategy)}`;
  const exp = o.expiry ? new Date(o.expiry).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }) : null;
  const since = readyFor(o.statusSince);
  const spreadCost = startingSpreadCost(o.legs);
  const edge = o.expectedEdge && o.expectedEdge.netEdge > 0 ? o.expectedEdge : null;
  // The chance over the same hold the expected profit is measured on; the to-expiry figure only when there's no hold.
  const chance = setupChance(o);
  const stat = (label: string, value: ReactNode, tone = strong) => (
    <div className="min-w-0">
      <span className={`block text-[0.62rem] font-bold uppercase tracking-wide ${soft}`}>{label}</span>
      <strong className={`block truncate text-[0.95rem] font-extrabold tabular-nums ${tone}`}>{value}</strong>
    </div>
  );
  return (
    <article
      aria-label={`${o.underlyingSymbol} ${o.strategyLabel}`}
      className={`flex flex-col rounded-xl border border-l-4 p-3 transition-shadow hover:shadow-md ${dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-200 bg-white"} ${weak ? "border-l-amber-400" : "border-l-emerald-500"}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link to={detail} className={`text-base font-extrabold tracking-tight no-underline hover:underline ${strong}`}>{o.underlyingSymbol}</Link>
            {best && <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[0.65rem] font-bold text-emerald-700 dark:text-emerald-300">Best pick</span>}
            {weak && <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[0.65rem] font-bold text-amber-700 dark:text-amber-300" title={weakNote}>Low grade</span>}
          </div>
          {o.bestFit && (
            <p className={`m-0 mt-0.5 text-[0.65rem] font-bold ${dark ? "text-emerald-300" : "text-emerald-700"}`} title={o.bestFit.detail}>
              {o.bestFit.label} · {o.bestFit.exit}
            </p>
          )}
          <p className={`m-0 mt-0.5 text-xs font-semibold ${dark ? "text-slate-300" : "text-slate-700"}`}>
            {o.strategyLabel}
            {exp && <span className={`font-medium ${soft}`}> · Exp {exp}</span>}
          </p>
        </div>
        {/* Same actions as a Radar row. */}
        <div
          className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-1 py-1 [&_.row-action]:!m-0 [&_.row-action]:!opacity-100 [&_.row-action]:!border ${
            dark
              ? "border-[#272c38] bg-[#12151c] [&_.row-action]:!border-[#272c38] [&_.row-action]:!bg-[#1b202b] [&_.row-action]:!text-slate-300 [&_.row-action:hover:not(:disabled)]:!border-blue-400/60 [&_.row-action:hover:not(:disabled)]:!text-blue-400"
              : "border-slate-200/95 bg-slate-50/90 [&_.row-action]:!border-slate-200 [&_.row-action]:!bg-white [&_.row-action]:!text-slate-600 [&_.row-action:hover:not(:disabled)]:!border-blue-300 [&_.row-action:hover:not(:disabled)]:!text-blue-700"
          }`}
        >
          <LockTradeButton symbol={o.underlyingSymbol} strategy={o.strategy} legs={o.legs} entryPerUnit={o.exitPlan?.entryPerUnit} weakNote={weakNote} compact />
          <WatchStar symbol={o.underlyingSymbol} opp={o} weakNote={weakNote} />
          <OiChainButton symbol={o.underlyingSymbol} variant="icon" />
          <Link className="row-action" to={detail} aria-label={`View ${o.underlyingSymbol} details`} title="Details">
            <ArrowUpRight size={14} />
          </Link>
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1">
        {mergedLegs(o.legs).map((leg) => (
          <span
            key={`${leg.action}-${leg.strike}-${leg.optionType}`}
            className={`rounded-md border px-1.5 py-0.5 text-[0.68rem] font-bold tabular-nums ${
              leg.action === "BUY"
                ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300"
            }`}
          >
            {leg.action} {leg.count > 1 ? `${leg.count}× ` : ""}{leg.strike} {leg.optionType}
          </span>
        ))}
      </div>

      {edge && (
        <div className={`mt-2.5 rounded-lg border px-2.5 py-2 ${dark ? "border-emerald-500/30 bg-emerald-500/10" : "border-emerald-200 bg-emerald-50"}`}>
          <span className={`block text-[0.62rem] font-bold uppercase tracking-wide ${dark ? "text-emerald-300" : "text-emerald-800"}`}>
            Expected profit, after all costs{edge.horizon ? ` · ${edge.horizon.toLowerCase()}` : ""}
          </span>
          <strong className="block text-lg font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">+{inr(edge.netEdge)}</strong>
          <span className={`block text-[0.65rem] ${dark ? "text-emerald-200/80" : "text-emerald-900/70"}`}>Per lot, model estimate - the average result, not every trade.</span>
        </div>
      )}

      <div className={`mt-2 grid grid-cols-3 gap-x-3 rounded-lg border p-2.5 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-100 bg-slate-50/80"}`}>
        {stat("Can make", o.maxProfit != null ? `up to ${inr(o.maxProfit)}` : "No cap", "text-emerald-600 dark:text-emerald-400")}
        {stat("Can lose", o.maxLoss != null ? `up to ${inr(o.maxLoss)}` : "No cap", "text-rose-600 dark:text-rose-400")}
        {stat(chance.label, chance.value !== null ? `${Math.round(chance.value)}%` : "-")}
      </div>

      {spreadCost !== null && spreadCost > 0 && (
        <p className={`m-0 mt-2 rounded-md px-2 py-1.5 text-[0.72rem] ${dark ? "bg-slate-800/60 text-slate-300" : "bg-slate-100 text-slate-600"}`}>
          <strong className={strong}>Entry cost about {inr(spreadCost)}</strong>: right after you buy, Holdings shows about −{inr(spreadCost)} in grey. That is the bid/ask spread, not a loss - and it is already taken out of the +profit above.
        </p>
      )}
      {otherOnStock > 0 && (
        <p className="m-0 mt-1.5 text-[0.72rem] font-semibold text-amber-700 dark:text-amber-400">
          You already hold {otherOnStock === 1 ? "a position" : `${otherOnStock} positions`} on {o.underlyingSymbol} - this adds to the same bet.
        </p>
      )}

      <div className={`mt-2 flex items-center justify-between gap-2 border-t pt-2 text-[0.7rem] ${dark ? "border-[#272c38]" : "border-slate-100"} ${soft}`}>
        <span>
          {since ?? "Passed every entry check"}
          {alternatives > 0 && ` · best of ${alternatives + 1} on ${o.underlyingSymbol}`}
        </span>
        <Link to={detail} className="font-bold text-blue-600 no-underline hover:underline dark:text-blue-400">View setup →</Link>
      </div>
    </article>
  );
}

/** A Ready setup you already hold: one line and a link to it - not a second buy card. */
function HeldSetupRow({ o, trade, dark }: { o: RankedOpportunityDto; trade: LockedTradeDto; dark: boolean }) {
  const pnl = rulesPnl(trade);
  const entryOnly = onlyEntryCost(trade, pnl);
  return (
    <Link
      to={`/trades/${trade.id}`}
      className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border px-3 py-2 text-xs no-underline ${dark ? "border-[#272c38] bg-[#171b24] text-slate-200 hover:border-blue-400/50" : "border-slate-200 bg-white text-slate-700 hover:border-blue-300"}`}
    >
      <span className="min-w-0">
        <strong className={dark ? "text-white" : "text-slate-950"}>{o.underlyingSymbol}</strong> · {o.strategyLabel}
      </span>
      <span className="tabular-nums">
        {pnl !== null && (
          <>
            If you close now{" "}
            <strong className={entryOnly ? "text-slate-500 dark:text-slate-400" : pnl >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}>{pnl >= 0 ? "+" : "−"}{inr(Math.abs(pnl))}</strong>
            {entryOnly && " (entry cost, not a loss)"}
            {" · "}
          </>
        )}
        <span className="font-bold text-blue-600 dark:text-blue-400">Open →</span>
      </span>
    </Link>
  );
}

function ReadyScannerSetups({ dark, scannerSummary }: { dark: boolean; scannerSummary?: RadarSummaryDto }) {
  const { data: restSummary } = useGetRadarTopOpportunitiesQuery(undefined, { skip: !!scannerSummary });
  const data = scannerSummary ?? restSummary;
  // Your open positions: a Ready setup you already hold is listed as yours, not offered again.
  const { data: locks } = useGetLockedTradesQuery(LOCKED_LOOKUP_ARGS);
  const holdings = (locks?.items ?? []).filter(isHolding);

  if (!data) return null;
  const readySetups: RankedOpportunityDto[] = (data.topOpportunities ?? [])
    .filter((o) => {
      // Same rule as the Radar's "Ready" pill: lifecycle READY and the engine's confirmed state (QUALIFIED).
      // recommendationState is never "READY" - a confirmed setup comes through as QUALIFIED.
      if (o.status !== "READY" || (o.recommendationState ?? "QUALIFIED") !== "QUALIFIED") return false;
      if (o.maxProfit !== null && o.maxProfit <= 0) return false;
      return true;
    })
    .sort((a, b) => {
      const edgeDiff = (b.expectedEdge?.netEdge ?? 0) - (a.expectedEdge?.netEdge ?? 0);
      if (edgeDiff !== 0) return edgeDiff;
      const rrDiff = (b.riskRewardRatio ?? 0) - (a.riskRewardRatio ?? 0);
      if (rrDiff !== 0) return rrDiff;
      return b.confidenceScore - a.confidenceScore;
    });

  // Only setups the model expects to make money AFTER the spread and charges - the starting dip is already paid for in it.
  const profitable = readySetups.filter((o) => (o.expectedEdge?.netEdge ?? 0) > 0);
  const noEdge = readySetups.length - profitable.length;

  const heldOf = (o: RankedOpportunityDto) => {
    const key = structureKey(o.underlyingSymbol, o.strategy, o.legs);
    return holdings.find((t) => structureKey(t.underlyingSymbol, t.strategy, t.legs ?? []) === key) ?? null;
  };
  const held = profitable.flatMap((o) => {
    const trade = heldOf(o);
    return trade ? [{ o, trade }] : [];
  });
  // The best signal per stock, not every variant: two setups on one stock are the same bet twice. "Best" = the most
  // expected profit per rupee at risk, then the better chance - so a slightly bigger edge never wins by risking far more.
  const perRisk = (o: RankedOpportunityDto) => o.expectedEdge?.edgePerRisk ?? (o.maxLoss ? (o.expectedEdge?.netEdge ?? 0) / o.maxLoss : 0);
  const better = (a: RankedOpportunityDto, b: RankedOpportunityDto) => perRisk(b) - perRisk(a) || (setupChance(b).value ?? 0) - (setupChance(a).value ?? 0);
  const candidates = profitable.filter((o) => !heldOf(o)).sort(better);
  const alternativesOf = new Map<string, number>();
  const toBuy = candidates.filter((o) => {
    const seenBefore = alternativesOf.has(o.underlyingSymbol);
    alternativesOf.set(o.underlyingSymbol, seenBefore ? alternativesOf.get(o.underlyingSymbol)! + 1 : 0);
    return !seenBefore;
  });
  const soft = dark ? "text-slate-400" : "text-slate-500";
  const scanned = data.trackedUnderlyingsCount ?? data.topOpportunities.length;

  return (
    <section aria-label="Ready setups" className={`mt-4 rounded-2xl border p-3 sm:p-4 ${dark ? "border-[#272c38] bg-[#141821]" : "border-slate-200 bg-white/80"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className={`m-0 text-sm font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>Ready options</h3>
        <span className={`rounded-full px-2.5 py-0.5 text-[0.7rem] font-bold ${toBuy.length > 0 ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : dark ? "bg-slate-800 text-slate-400" : "bg-slate-100 text-slate-600"}`}>
          {toBuy.length} to buy
        </span>
        <span className={`text-[0.7rem] font-semibold ${soft}`}>of {scanned} stocks &amp; indices scanned</span>
      </div>
      <p className={`m-0 mt-0.5 text-xs ${soft}`}>
        Only setups expected to make money <strong>after</strong> the spread and charges. Expected profit is the model&apos;s estimate - not a promise.
      </p>

      {toBuy.length === 0 ? (
        <p className={`m-0 mt-3 rounded-lg border border-dashed px-3 py-2.5 text-xs ${dark ? "border-[#2d3342]" : "border-slate-200"} ${soft}`}>
          {held.length > 0
            ? "Nothing new to buy - the profitable setups below are already yours."
            : `No setup is expected to make money after costs right now - watching all ${scanned} scanned stocks & indices live.`}
        </p>
      ) : (
        <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {toBuy.map((o, i) => (
            <ReadySetupCard
              key={`${o.underlyingSymbol}-${o.strategy}`}
              o={o}
              dark={dark}
              best={i === 0 && toBuy.length > 1}
              alternatives={alternativesOf.get(o.underlyingSymbol) ?? 0}
              otherOnStock={holdings.filter((t) => t.underlyingSymbol === o.underlyingSymbol).length}
            />
          ))}
        </div>
      )}

      {held.length > 0 && (
        <div className="mt-3">
          <p className={`m-0 mb-1.5 text-[0.68rem] font-bold uppercase tracking-wide ${soft}`}>Already yours ({held.length})</p>
          <div className="flex flex-col gap-1.5">
            {held.map(({ o, trade }) => <HeldSetupRow key={trade.id} o={o} trade={trade} dark={dark} />)}
          </div>
        </div>
      )}

      {noEdge > 0 && (
        <p className={`m-0 mt-2.5 text-[0.7rem] ${soft}`}>
          {noEdge} other Ready setup{noEdge === 1 ? " is" : "s are"} hidden - not expected to make money after costs.
        </p>
      )}

      {/* Said once for the section, not on every card. */}
      {profitable.length > 0 && (
        <details className={`mt-3 text-xs ${soft}`}>
          <summary className="cursor-pointer font-semibold">Why does it show a loss right after I buy?</summary>
          <ul className="m-0 mt-1.5 list-disc space-y-1 pl-4">
            <li>Every new trade starts a little below ₹0: you pay the bid/ask spread and charges to get in and out. Holdings shows that starting minus in grey as the &quot;entry cost&quot;; it only turns red once the market itself moves against you. The cost is already taken out of the expected profit on each card.</li>
            <li>Only the best setup per stock is shown - the most expected profit for the money at risk. Two setups on one stock would be the same bet twice.</li>
            <li>&quot;Chance&quot; is the model&apos;s estimate over the period shown next to it. Below 50% means most single trades lose - these are built so the wins are bigger than the losses. Judge them over many trades, not one.</li>
            <li>After you buy, follow it in Holdings: the plan exits at its target or its stop-loss, not on the first small move.</li>
          </ul>
        </details>
      )}
    </section>
  );
}

export function AutoTradeSignals({ dark, scannerSummary }: { dark: boolean; scannerSummary?: RadarSummaryDto }) {
  const t: T = TEXT.en;
  const [browserOn, setBrowserOnState] = useState(() => store.get("radar-signal-browser-alerts") === "1" && typeof Notification !== "undefined" && Notification.permission === "granted");
  const setBrowserOn = (on: boolean) => { setBrowserOnState(on); store.set("radar-signal-browser-alerts", on ? "1" : "0"); };
  const [fast, setFast] = useState(false);
  const { data: alertPrefs } = useGetTradeAlertPrefsQuery();
  const { data: prefs } = useGetPreferencesQuery();
  const telegramAlertsOn = !!alertPrefs?.prefs.channels.telegramChatId && !!alertPrefs?.prefs.radarSignalAlerts;
  const { data, isLoading, isError, error, refetch } = useGetAutoSignalsQuery(undefined, { pollingInterval: fast ? 20_000 : 60_000, skipPollingIfUnfocused: !browserOn });
  useSignalNotifications(t, data?.todaySignals, browserOn);
  // Follow open signals closely (exit messages), otherwise refresh once a minute.
  useEffect(() => { setFast((data?.todaySignals ?? []).some((r) => r.status === "OPEN")); }, [data]);
  const panel = dark ? "border-[#272c38] bg-[#12151d]" : "border-slate-200 bg-slate-50";
  if (isError && !data) {
    const code = (error as { status?: number } | undefined)?.status;
    const expired = code === 401, noBroker = code === 403;
    return (
      <section className={`relative z-10 rounded-2xl border p-3 sm:p-4 ${panel}`} aria-label="What to buy now">
        <h2 className={`m-0 text-lg font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>{t.title}</h2>
        <p className="m-0 mt-2 rounded-xl border border-rose-400 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700" role="alert">{expired ? t.loginExpired : noBroker ? t.needBroker : t.loadError}</p>
        {!expired && !noBroker && <button type="button" onClick={() => void refetch()} className={`mt-2 rounded-lg border px-2.5 py-1 text-xs font-semibold ${dark ? "border-[#2d3342] text-slate-200" : "border-slate-300 bg-white text-slate-700"}`}>{t.retry}</button>}
        <ReadyScannerSetups dark={dark} scannerSummary={scannerSummary} />
        <ReadyFutures dark={dark} />
      </section>
    );
  }
  const dataOk = data?.dataStatus?.ok !== false;
  const live = dataOk ? (data?.signals ?? []).filter(isBuy).sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99)) : [];
  const waiting = (data?.signals ?? []).filter((s) => !isBuy(s));
  // The user's own limit per trade (Preferences: capital x max risk %, capped by risk level) - a signal that can lose
  // more than that at its stop-loss is never "BEST NOW" for them.
  const limit = prefs ? riskBudgets(prefs.accountCapital ?? null, prefs.maxRiskPerTradePercent ?? 1, prefs.riskLevel, prefs.perTradeLossCaps).options : null;
  const tooBig = (loss: number | null | undefined) => limit !== null && loss != null && loss > limit;
  const rowLoss = (r: RadarTodaySignalDto) => (r.stopPremium != null ? Math.round((r.entryPremium - r.stopPremium) * r.lotSize) : null);
  const best = live.find((s) => s.today?.verdict !== "WEAK" && !tooBig(s.today?.lossAtStop));
  const bigOne = !best ? live.find((s) => s.today?.verdict !== "WEAK" && tooBig(s.today?.lossAtStop)) : undefined;
  const dirOf = (s: AutoSignalDto) => (s.action === "BUY_CALL" ? "CE" : "PE");
  const strongOnes = live.filter((s) => s.today?.verdict !== "WEAK");
  const opposed = best ? strongOnes.find((s) => dirOf(s) !== dirOf(best)) : undefined;
  const label = (s: AutoSignalDto) => `${s.symbol} ${dirOf(s) === "CE" ? t.call(s.symbol).split(" - ")[0] : t.put(s.symbol).split(" - ")[0]}`;
  const rows = data?.todaySignals ?? [];
  const sellNow = rows.find((r) => r.status === "CLOSED" && r.verdict !== "WEAK" && r.exitAt !== null && Date.now() - Date.parse(r.exitAt) < RECENT_EXIT_MS);
  const stillOk = rows.find((r) => r.status === "OPEN" && r.canStillBuy && r.verdict !== "WEAK" && !tooBig(rowLoss(r)));
  const next = !data ? "" : data.nextCheck ? t.nextLine(data.nextCheck) : data.nextChance;
  const status = !data ? null
    : !dataOk ? { tone: "red", text: t.dataDown }
      : sellNow ? { tone: "amber", text: t.sellNow(sellNow.contract, t.exitReason(sellNow.exitReason), sellNow.pnl != null ? ` (${signed(sellNow.pnl)}, 1 lot)` : "") }
        : best && opposed ? { tone: "amber", text: t.conflict(label(best), label(opposed)) }
        : best ? { tone: "green", text: t.buyNow(best.contract?.tradingName ?? `${best.symbol} ${best.atmStrike}`) }
          : stillOk ? { tone: "green", text: t.buyFromRow(stillOk.contract, timeIst(stillOk.shownAt), timeIst(stillOk.buyUntil), maxPx(stillOk.maxBuyPrice)) }
            : bigOne && limit !== null ? { tone: "amber", text: t.overLimitStatus(bigOne.contract?.tradingName ?? bigOne.symbol, inr(bigOne.today?.lossAtStop ?? 0), inr(limit)) }
            : live.length ? { tone: "amber", text: t.weakNow(next) }
                : { tone: "slate", text: t.nothing(next) };
  const statusCls = { red: "bg-rose-600 text-white", amber: "bg-amber-500 text-white", green: "bg-emerald-600 text-white", blue: "bg-sky-600 text-white", slate: dark ? "bg-slate-700 text-slate-100" : "bg-slate-200 text-slate-800" } as const;
  const soft = dark ? "text-slate-400" : "text-slate-600";
  const weakCards = live.filter((s) => s.today?.verdict === "WEAK");
  // A signal still open that this card could clash with (someone holding it should not stack or hedge it).
  const liveKey = (x: { symbol: string; experiment: string }, o: string) => `${x.symbol}|${x.experiment}|${o}`;
  const liveNow = new Set(live.map((x) => liveKey(x, dirOf(x))));
  // Signals already open from earlier (not the cards shown now - those are compared with BEST NOW instead).
  const heldFor = (s: AutoSignalDto) => {
    const others = rows.filter((r) => r.status === "OPEN" && r.verdict !== "WEAK" && !liveNow.has(liveKey(r, r.optionType)));
    const opp = others.find((r) => r.optionType !== dirOf(s));
    if (opp) return t.heldOpposite(opp.contract, timeIst(opp.shownAt));
    return others[0] ? t.heldSame(others[0].contract, timeIst(others[0].shownAt)) : null;
  };
  const card = (s: AutoSignalDto) => <SignalCard key={`${s.symbol}-${s.experiment}`} t={t} s={s} dark={dark} best={s === best} opposite={!!best && s !== best && dirOf(s) !== dirOf(best)} held={!!best && s !== best && dirOf(s) === dirOf(best) && s.today?.verdict !== "WEAK" ? t.sameBet : heldFor(s)} overLimit={limit !== null && tooBig(s.today?.lossAtStop) ? t.overLimit(inr(s.today?.lossAtStop ?? 0), inr(limit)) : null} />;
  const subhead = `m-0 mt-3 text-xs font-extrabold uppercase tracking-wide ${dark ? "text-slate-300" : "text-slate-700"}`;
  return (
    <section className={`relative z-10 rounded-2xl border p-3 sm:p-4 ${panel}`} aria-label="What to buy now">
      {/* 1. What this is + alerts */}
      <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h2 className={`m-0 text-lg font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>{t.title}</h2>
          <p className={`m-0 mt-0.5 max-w-3xl text-xs ${soft}`}>{t.intro}</p>
        </div>
        <div className="flex flex-col items-start gap-1 lg:items-end">
          <AlertControls t={t} dark={dark} browserOn={browserOn} setBrowserOn={setBrowserOn} />
          {!browserOn && !telegramAlertsOn && <p className={`m-0 max-w-xs text-[0.7rem] font-semibold lg:text-right ${dark ? "text-amber-300" : "text-amber-700"}`}>{t.alertNudge}</p>}
        </div>
      </div>
      {isLoading && <p className="m-0 mt-3 text-xs opacity-70">{t.loading}</p>}
      {/* 2. Warnings - only when they apply */}
      {!dataOk && data?.dataStatus.message && <p className="m-0 mt-3 rounded-xl border border-rose-400 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700" role="alert">{data.dataStatus.message}</p>}
      {data?.eventToday && <p className="m-0 mt-3 rounded-xl border border-amber-400 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">{t.eventBanner(data.eventToday.name, data.eventToday.at)}</p>}
      {/* 3. The answer: one line, then the exact order to place */}
      {status && <p className={`m-0 mt-3 rounded-xl px-4 py-3 text-base font-extrabold ${statusCls[status.tone as keyof typeof statusCls]}`} role="status">{status.text}</p>}
      {data && (
        <>
          {(() => {
            const bestTier = strongOnes.filter((s) => s.today?.verdict === "STRONG");
            const fairTier = strongOnes.filter((s) => s.today?.verdict !== "STRONG");
            const primaryCards = bestTier.length > 0 ? bestTier : fairTier;
            const secondaryFair = bestTier.length > 0 ? fairTier : [];
            return (
              <>
                {bestTier.length === 0 && fairTier.length > 0 && (
                  <p className={`m-0 mt-2 text-xs font-semibold ${soft}`}>
                    {t.noGood}
                  </p>
                )}
                {primaryCards.length > 0 && (
                  <div className={`mt-2 grid gap-2 ${primaryCards.length > 1 ? "md:grid-cols-2" : ""}`}>
                    {primaryCards.map(card)}
                  </div>
                )}
                {secondaryFair.length > 0 && (
                  <details className="mt-2">
                    <summary className={`cursor-pointer py-1.5 text-xs font-semibold ${soft}`}>
                      {t.otherFair(secondaryFair.length)}
                    </summary>
                    <div className="mt-1.5 grid gap-2 md:grid-cols-2">{secondaryFair.map(card)}</div>
                  </details>
                )}
              </>
            );
          })()}
          {weakCards.length > 0 && (
            <details className="mt-2">
              <summary className={`cursor-pointer py-1.5 text-xs font-semibold ${soft}`}>{t.weakerTitle(weakCards.length)}</summary>
              <div className="mt-1.5 grid gap-2 md:grid-cols-2">{weakCards.map(card)}</div>
            </details>
          )}
          {data.record && data.record.losingStreak >= 3 && <p className="m-0 mt-2 rounded-lg bg-amber-500/15 px-2.5 py-1.5 text-xs font-semibold text-amber-700">{t.streak(data.record.losingStreak, data.guide?.longestLosingRun ?? 12)}</p>}
          <ReadyScannerSetups dark={dark} scannerSummary={scannerSummary} />
          <ReadyFutures dark={dark} />
          {/* 4. Only for people who already bought today */}
          <TodayList t={t} rows={rows} ready={data.todayReady ?? []} dark={dark} liveKeys={new Set(strongOnes.map((s) => `${s.symbol}|${s.experiment}|${s.action === "BUY_CALL" ? "CE" : "PE"}`))} />
          {data.record && data.record.all.trades > 0 && (
            <div className={`mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border px-3 py-2 text-xs ${dark ? "border-[#272c38] bg-[#171b24] text-slate-300" : "border-slate-200 bg-white text-slate-700"}`}>
              <span className="font-bold">Live Track Record:</span>
              {data.record.today.trades > 0 && (
                <span>Today: <strong>{results(t, data.record.today)}</strong></span>
              )}
              <span>All: <strong>{results(t, data.record.all)}</strong></span>
            </div>
          )}
          {/* 5. Everything else, in one place */}
          <details
            className={`mt-4 rounded-xl border px-3 py-2 text-xs ${dark ? "border-[#272c38] text-slate-300" : "border-slate-200 bg-white text-slate-700"}`}
          >
            <summary className={`cursor-pointer py-1.5 text-sm font-bold ${dark ? "text-slate-100" : "text-slate-900"}`}>{t.howTitle}</summary>
            {data.guide && (
              <>
                <p className={subhead}>{t.beforeTitle}</p>
                <ul className="m-0 mt-1 list-disc pl-4">{t.before(data.guide).map((line) => <li key={line}>{line}</li>)}</ul>
                <p className={`m-0 mt-1.5 ${soft}`}>{t.whyOnly}</p>
              </>
            )}
            {waiting.length > 0 && (
              <>
                <p className={subhead}>{t.whyNothing(waiting.length, data.minutesIst)}</p>
                <ul className={`m-0 mt-1 list-disc pl-4 ${soft}`}>
                  {waiting.map((s) => <li key={`${s.symbol}-${s.experiment}`}><b>{s.symbol} · {t.names[s.experiment]}:</b> {s.reason}</li>)}
                </ul>
              </>
            )}
            {data.record && <ResultsBlock t={t} r={data.record} dark={dark} />}
            <PastList t={t} rows={data.pastSignals ?? []} dark={dark} />
            <p className={subhead}>{t.glossTitle}</p>
            <dl className="m-0 mt-1 grid gap-x-3 gap-y-0.5 sm:grid-cols-[auto_1fr]">
              {t.gloss.map(([word, meaning]) => <div key={word} className="contents"><dt className="font-bold">{word}</dt><dd className="m-0">{meaning}</dd></div>)}
            </dl>
          </details>
          <p className={`m-0 mt-2 text-[0.68rem] ${soft}`}>{t.disclaimer}</p>
        </>
      )}
    </section>
  );
}

/** The older Radar strategy list, kept for experienced users as research - collapsed by default, kept mounted. */
export function AdvancedStrategies({ dark, children }: { dark: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(() => store.get("radar-advanced-open") === "1");
  const toggle = () => { setOpen(!open); store.set("radar-advanced-open", open ? "0" : "1"); };
  return (
    <>
      <div className={`relative z-10 rounded-2xl border px-4 py-3 ${dark ? "border-[#272c38] bg-[#12151d]" : "border-slate-200 bg-white"}`}>
        <button type="button" onClick={toggle} aria-expanded={open} className={`flex w-full items-center justify-between gap-2 text-left text-sm font-bold ${dark ? "text-slate-200" : "text-slate-800"}`}>
          <span>Research / advanced strategies</span>
          <span className="text-xs font-semibold opacity-70">{open ? "Hide" : "Show"}</span>
        </button>
        <p className={`m-0 mt-1 text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}>
          Model ideas (spreads and other strategies) for experienced traders. These are not the "What to buy now" signals - in our check of 26 Nov - 2 Dec 2026 they lost money when bought by hand.
        </p>
      </div>
      <div className={open ? "contents" : "hidden"}>{children}</div>
    </>
  );
}
