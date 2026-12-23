import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AdvancedStrategies, AutoTradeSignals } from "../../../src/features/radar/AutoTradeSignals";

const none = { trades: 0, winPct: null, net: 0, profitFactor: null };
const rec = { trades: 4, winPct: 50, net: 2400, profitFactor: 1.8 };
const research = { MIDDAY_MOMENTUM: { CE: { confidence: "MEDIUM", trades: 238, winPct: 48, profitFactor: 1.34, avgNetPerTrade: 235, basis: "1 year" }, PE: { confidence: "HIGH", trades: 320, winPct: 54, profitFactor: 1.72, avgNetPerTrade: 391, basis: "1 year, model prices" } } };
const contract = (over: object) => ({ label: "", strike: 25850, optionType: "PE", expiry: "2026-12-08", premium: 120.4, bid: 119.8, ask: 120.2, lotSize: 65, costPerLot: 7826, targetPremium: 180.6, stopPremium: null,
  quoteAt: null, instrumentKey: "NSE_FO|1", tradingName: "NIFTY 08 DEC 25850 PE", maxBuyPrice: 124.01, trailFrom: 144.48, ...over });
const now = Date.now();
const iso = (minsFromNow: number) => new Date(now + minsFromNow * 60_000).toISOString();
const state = { telegram: null as string | null, radarSignalAlerts: false, exitMinutesAgo: 5, dataOk: true, streak: 0, live: true, rowStillOk: false, event: false, conflict: false, expiryDay: false, error: null as null | number, heldCall: false, dip: false as boolean | "big", sameBet: false, capital: 0 };
const update = vi.fn();
const createLink = vi.fn();

// The card's watch / OI chain / lock-trade buttons need the app store and router; they have their own tests.
vi.mock("../../../src/components/WatchStar", () => ({ WatchStar: () => null }));
vi.mock("../../../src/components/OiChainButton", () => ({ OiChainButton: () => null }));
vi.mock("../../../src/components/LockTradeButton", () => ({ LockTradeButton: () => null }));

// Has its own tests (tests/pages/Futures.test.tsx); here only that the tab includes it.
vi.mock("../../../src/features/futures/ReadyFutures", () => ({ ReadyFutures: () => <div data-testid="ready-futures" /> }));

vi.mock("../../../src/api/opportunityApi", () => ({
  useGetPreferencesQuery: () => ({ data: state.capital ? { accountCapital: state.capital, maxRiskPerTradePercent: 1, riskLevel: "MODERATE", perTradeLossCaps: { CONSERVATIVE: 10000, MODERATE: 25000, AGGRESSIVE: 50000 } } : undefined }),
}));
vi.mock("../../../src/api/tradeAlertsApi", () => ({
  useGetTradeAlertPrefsQuery: () => ({ data: { prefs: { channels: { popup: true, browser: false, telegramChatId: state.telegram }, radarSignalAlerts: state.radarSignalAlerts } } }),
  useUpdateTradeAlertPrefsMutation: () => [update, { isLoading: false }],
  useCreateTelegramAlertLinkMutation: () => [createLink, { isLoading: false, data: undefined }],
}));
const refetch = vi.fn();
const scannerMock = { data: undefined as unknown };
const locksMock = { items: [] as unknown[] };
vi.mock("../../../src/api/tradesApi", () => ({
  LOCKED_LOOKUP_ARGS: { filter: "ALL", pageSize: 100 },
  useGetLockedTradesQuery: () => ({ data: { items: locksMock.items } }),
}));
vi.mock("../../../src/api/radarApi", () => ({
  useGetRadarTopOpportunitiesQuery: () => ({ data: scannerMock.data, isLoading: false, isError: false }),
  useGetAutoSignalsQuery: () => state.error ? { isLoading: false, isError: true, error: { status: state.error }, data: undefined, refetch } : ({
    isLoading: false, isError: false, refetch,
    data: {
      eventToday: state.event ? { name: "Reverse Repo Rate", at: "10:00" } : null,
      pastSignals: [{ id: "p1", tradeDate: "2026-12-01", shownAt: "2026-12-01T06:05:00Z", symbol: "NIFTY", experiment: "MIDDAY_MOMENTUM", optionType: "CE", contract: "NIFTY 08 DEC 25900 CE", verdict: "STRONG", entryPremium: 110, exitPremium: 165.5, exitAt: "2026-12-01T07:00:00Z", exitReason: "Target hit (+50%)", netPnl: 3500 }],
      asOf: "2026-12-03T06:20:00Z", minutesIst: "11:50", nextChance: "Watching every minute until 14:30 (indicator); next trend check at 12:20", nextCheck: { kind: "WATCHING", trendAt: "12:20" },
      dataStatus: state.dataOk ? { ok: true, staleSymbols: [], message: null } : { ok: false, staleSymbols: ["NIFTY"], message: "Prices for NIFTY are not updating. Don't buy now. If you hold a signal, keep your stop-loss order at your broker." },
      guide: { minCapital: 40000, worstFall: 27201, longestLosingRun: 12, worstSingleLoss: 5250, winShare: "about half" },
      record: { since: "2026-12-03", all: rec, last30Days: rec, today: rec, calls: { trades: 2, winPct: 50, net: 1800, profitFactor: 2 }, puts: { trades: 2, winPct: 50, net: 600, profitFactor: 1.4 },
        bySignal: {}, byVerdict: { STRONG: rec, OK: none, WEAK: none }, research, losingStreak: state.streak },
      todayReady: [
        { id: "r1", kind: "FUTURE", symbol: "INDIGO", label: "Intraday SELL", contract: "INDIGO DEC FUT", lotSize: 150, shownAt: iso(-30), ready: true, pnl: 1200, target: 4900, stop: 5050, link: "/futures/radar/INTRADAY/INDIGO" },
        { id: "r2", kind: "OPTION", symbol: "RELIANCE", label: "Buy Put", contract: "BUY 1500 PE", lotSize: 500, shownAt: iso(-90), ready: false, pnl: null, target: null, stop: null, link: "/opportunity/RELIANCE/LONG_PUT", result: null },
        { id: "r3", kind: "FUTURE", symbol: "MAXHEALTH", label: "Swing BUY", contract: "MAXHEALTH FUT 25 JAN 27", lotSize: 525, shownAt: iso(-100), ready: false, pnl: -8389, target: 1156.3, stop: 1127.5, link: "/futures/radar/SWING/MAXHEALTH", result: "STOP_LOSS_HIT" },
      ],
      todaySignals: [
        { id: "a", symbol: "NIFTY", experiment: "MIDDAY_MOMENTUM", optionType: "PE", contract: "NIFTY 08 DEC 25850 PE", lotSize: 65, shownAt: iso(-20), entryPremium: 120.4, targetPremium: 180.6, stopPremium: 104.1, indexStop: 25894.5,
          verdict: "STRONG", status: "OPEN", price: state.dip === "big" ? 106 : state.dip ? 118.5 : 121.2, priceAt: null, pnl: state.dip === "big" ? -1300 : state.dip ? -160 : 20, action: "HOLD", exitReason: null, exitAt: null, buyUntil: state.rowStillOk ? iso(5) : iso(-5), canStillBuy: state.rowStillOk, maxBuyPrice: 124.01 },
        { id: "b", symbol: "SENSEX", experiment: "INDICATOR", optionType: "CE", contract: "SENSEX 04 DEC 85000 CE", lotSize: 20, shownAt: iso(-60), entryPremium: 300, targetPremium: 450, stopPremium: 210, indexStop: null,
          verdict: "OK", status: "CLOSED", price: 452, priceAt: null, pnl: 2950, action: "EXITED", exitReason: "Target hit (+50%)", exitAt: iso(-state.exitMinutesAgo), buyUntil: iso(-55), canStillBuy: false, maxBuyPrice: 309 },
        ...(state.heldCall ? [{ id: "c", symbol: "SENSEX", experiment: "GAP_FADE", optionType: "CE", contract: "SENSEX 04 DEC 84900 CE", lotSize: 20, shownAt: "2026-12-03T04:05:00Z", entryPremium: 280, targetPremium: null, stopPremium: 240, indexStop: 84700,
          verdict: "STRONG", status: "OPEN", price: 300, priceAt: null, pnl: 350, action: "HOLD", exitReason: null, exitAt: null, buyUntil: iso(-120), canStillBuy: false, maxBuyPrice: 288.4 }] : []),
      ],
      signals: [
        ...(state.live ? [
          { symbol: "SENSEX", experiment: "INDICATOR", label: "Indicator mode", action: state.sameBet ? "BUY_PUT" : "BUY_CALL", reason: "Indicators bullish (0.62)", score: 0.62, spot: 85010, atmStrike: 85000, indexStop: null, plan: "", window: "09:45-14:30", rank: 2,
            contract: contract({ strike: 85000, optionType: "CE", premium: 310.5, lotSize: 20, costPerLot: 6210, targetPremium: 465.75, stopPremium: 217.35, tradingName: "SENSEX 04 DEC 85000 CE", maxBuyPrice: 319.82, trailFrom: null }),
            evidence: research.MIDDAY_MOMENTUM.CE, today: { verdict: state.conflict || state.sameBet ? "OK" : "WEAK", headline: "Weak today.", profitAtTarget: 3000, lossAtStop: 2900, rewardRisk: 1.1, stopOptionPrice: 217.35 } },
          { symbol: "NIFTY", experiment: "MIDDAY_MOMENTUM", label: "Midday momentum", action: "BUY_PUT", reason: "NIFTY -0.42% from its open", spot: 25840, atmStrike: 25850, indexStop: 25894.5, plan: "", window: "11:30-14:00", rank: 1, validUntil: "12:20",
            firstShown: { at: iso(-20), premium: 120.4 }, contract: contract({ todayIsExpiry: state.expiryDay }), evidence: research.MIDDAY_MOMENTUM.PE, movePercent: -0.42,
            today: { verdict: "STRONG", headline: "Good today.", profitAtTarget: 3700, lossAtStop: 1500, rewardRisk: 2.5, stopOptionPrice: 104.1 } },
        ] : []),
        { symbol: "SENSEX", experiment: "MIDDAY_MOMENTUM", label: "Midday momentum", action: "BLOCKED", reason: "blocked: prediction engine says UP - a put needs DOWN", spot: 85000, atmStrike: 85000, indexStop: 85200, plan: "plan", window: "11:30-14:00" },
      ],
    },
  }),
}));

beforeEach(() => {
  Object.assign(state, { telegram: null, radarSignalAlerts: false, exitMinutesAgo: 5, dataOk: true, streak: 0, live: true, rowStillOk: false, event: false, conflict: false, expiryDay: false, error: null, heldCall: false, dip: false, sameBet: false, capital: 0 });
  scannerMock.data = undefined;
  locksMock.items = [];
  window.localStorage.clear();
  update.mockReset();
  createLink.mockReset();
});
const view = () => render(<MemoryRouter><AutoTradeSignals dark={false} /></MemoryRouter>);
const status = () => screen.getByRole("status").textContent;

describe("What to buy now - status line, most urgent first", () => {
  it("prices not updating beats everything: red warning, no buy cards", () => {
    state.dataOk = false;
    view();
    expect(status()).toBe("Prices are not updating - don't buy now.");
    expect(screen.getByRole("alert").textContent).toMatch(/NIFTY are not updating\. Don't buy now/);
    expect(screen.queryByText("BEST NOW")).toBeNull();
  });
  it("then sell now, then buy now", () => {
    view();
    expect(status()).toBe("Sell now: SENSEX 04 DEC 85000 CE - Target hit (+50%) (+₹2,950, 1 lot).");
  });
  it("buy now from the live best card", () => {
    state.exitMinutesAgo = 60;
    view();
    expect(status()).toBe("Buy now: NIFTY 08 DEC 25850 PE - see the card below.");
  });
  it("a signal that flickered off but is still in its buy window still says buy, with the deadline", () => {
    Object.assign(state, { exitMinutesAgo: 60, live: false, rowStillOk: true });
    view();
    expect(status()).toMatch(/^Buy now: NIFTY 08 DEC 25850 PE \(shown \d\d:\d\d\) - until \d\d:\d\d, at ₹124.00 or less\.$/); // the ₹124.01 limit, rounded DOWN to a valid ₹0.05 tick
    expect(screen.getByText("STILL OK TO BUY")).toBeTruthy();
  });
  it("after the buy window: the top line is for everyone (nothing to buy); holders find their plan under 'Already bought'", () => {
    Object.assign(state, { exitMinutesAgo: 60, live: false, rowStillOk: false });
    view();
    // The top line never tells someone who didn't buy to "hold".
    expect(status()).toBe("Nothing to buy right now. Checking every minute until 14:30.");
    expect(screen.getByText("Already bought today's signal?")).toBeTruthy();
    expect(screen.getByText("KEEP HOLDING")).toBeTruthy();
    expect(screen.getByText(/Too late to buy this one now - this is only for people who already bought it\./)).toBeTruthy();
    expect(screen.getAllByText("per lot").length).toBeGreaterThan(0);
  });
});

describe("Already bought today's signal?", () => {
  it("lists stocks too - options and futures - with what they do now and a link to the plan", () => {
    view();
    expect(screen.getByText(/INDIGO · Intraday SELL/)).toBeTruthy();
    expect(screen.getByText("READY NOW")).toBeTruthy();
    expect(screen.getByText(/Target ₹4,900/)).toBeTruthy();
    expect(screen.getByText(/RELIANCE · Buy Put/)).toBeTruthy();
    expect(screen.getByText("Price not updating")).toBeTruthy();
    expect(screen.getByText(/Not Ready any more - don't buy it now/)).toBeTruthy();
    expect(screen.getAllByText("See the plan →").map((a) => a.getAttribute("href"))).toEqual(["/futures/radar/INTRADAY/INDIGO", "/opportunity/RELIANCE/LONG_PUT", "/futures/radar/SWING/MAXHEALTH"]);
    expect(screen.getByText(/MAXHEALTH · Swing BUY/)).toBeTruthy();
    expect(screen.getByText(/Stop-loss hit - this one is over\./)).toBeTruthy();
  });
});

describe("cards, money guidance and results", () => {
  it("simple card with plain sentences and rupees; weak is softened", () => {
    view();
    // The card is a price grid: what to buy, at what price, and when to sell.
    expect(screen.getAllByText("NIFTY 08 DEC 25850 PE").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Buy at").length).toBeGreaterThan(0);
    expect(screen.getAllByText("₹120.20").length).toBeGreaterThan(0);
    // One plain line: target, stop-loss, and the time exit - no "if it goes wrong", no "about" before an exact price.
    expect(screen.getAllByText(/Target ₹180\.60 · Stop-loss ₹104\.10 · Sell by 15:15 whatever the price\./).length).toBeGreaterThan(0);
    expect(screen.getByText("GOOD - BUY")).toBeTruthy();
    expect(screen.getByText("WEAKER TODAY")).toBeTruthy();
    expect(screen.queryByText("SKIP TODAY")).toBeNull();
    expect(screen.getByText(/After buying, place a GTT \/ OCO order at your broker: target ₹180.60, stop-loss ₹104.10\./)).toBeTruthy();
  });
  it("before you start: capital, half lose, 1 lot, GTT, 15:15 - and why only NIFTY / SENSEX", () => {
    view();
    expect(screen.getByText(/Keep at least ₹40,000 for this\. In a year of testing \(1 lot\), a bad run lost up to ₹27,201/)).toBeTruthy();
    expect(screen.getByText(/About half the trades lose - the winners are bigger\. In testing, up to 12 lost in a row\./)).toBeTruthy();
    expect(screen.getByText(/Never more than 1 lot per signal/)).toBeTruthy();
    expect(screen.getByText(/Why only NIFTY and SENSEX\?/)).toBeTruthy();
  });
  it("results say they are best case; a losing run gets a calm warning", () => {
    state.streak = 4;
    view();
    expect(screen.getByText(/Counted as if bought at the signal price and sold on time - your own results will usually be a little lower\./)).toBeTruthy();
    expect(screen.getByText(/The last 4 signals lost\. This happens - in testing up to 12 lost in a row\. Don't add lots to win it back\./)).toBeTruthy();
  });
  it("one answer up top: weaker signals and the rules / results / words sit in collapsed sections below", () => {
    state.streak = 4;
    view();
    const weaker = screen.getByText("WEAKER TODAY").closest("details");
    expect(weaker?.querySelector("summary")?.textContent).toBe("1 weaker signal - most people skip it");
    expect(screen.getByText("GOOD - BUY").closest("details")).toBeNull();
    const how = screen.getByText("How it works, rules and past results").closest("details");
    expect(how).toContainElement(screen.getByText(/Keep at least ₹40,000/));
    expect(how).toContainElement(screen.getByText("GTT / OCO"));
    // A losing run is never hidden inside the collapsed section.
    expect(how).not.toContainElement(screen.getByText(/The last 4 signals lost/));
  });
  it("explains the words", () => {
    view();
    expect(screen.getByText("GTT / OCO")).toBeTruthy();
    expect(screen.getByText(/whichever comes first sells, the other is cancelled/)).toBeTruthy();
  });
});

describe("alerts", () => {
  it("one-tap Telegram when available; simple steps when not", async () => {
    createLink.mockReturnValue({ unwrap: () => Promise.resolve({ available: false, url: null, expiresAt: null, botUsername: "TradeBuddyBot" }) });
    view();
    fireEvent.click(screen.getByText("Connect Telegram"));
    await waitFor(() => expect(screen.getByText(/In Telegram, open @TradeBuddyBot and tap Start\./)).toBeTruthy());
    expect(screen.getByText(/Open @userinfobot/)).toBeTruthy();
  });
  it("with a chat set, a toggle turns Telegram alerts on", () => {
    state.telegram = "12345";
    view();
    fireEvent.click(screen.getByText("Turn on Telegram alerts"));
    expect(update).toHaveBeenCalledWith({ radarSignalAlerts: true });
  });
});

describe("Research / advanced strategies", () => {
  it("is collapsed by default (kept mounted) and opens on a tap", () => {
    render(<AdvancedStrategies dark={false}><p>old list</p></AdvancedStrategies>);
    expect(screen.getByText("old list").parentElement?.className).toBe("hidden");
    fireEvent.click(screen.getByText("Research / advanced strategies"));
    expect(screen.getByText("old list").parentElement?.className).toBe("contents");
  });
});

describe("more user-side fixes", () => {
  it("opposite signals: the status says they disagree and the other card says don't buy both", () => {
    Object.assign(state, { exitMinutesAgo: 60, conflict: true });
    view();
    expect(status()).toBe("Signals disagree: NIFTY Put vs SENSEX Call. The market is undecided - safer to skip. If you trade, buy only BEST NOW, never both.");
    expect(screen.getByText("Opposite to BEST NOW - don't buy both.")).toBeTruthy();
  });
  it("expiry day: buy the contract shown, not today's expiring one", () => {
    state.expiryDay = true;
    view();
    expect(screen.getByText(/Today is NIFTY expiry day\. Buy the Tue 8 Dec contract shown - not today's expiring one/)).toBeTruthy();
  });
  it("big news day banner", () => {
    state.event = true;
    view();
    expect(screen.getByText(/Big news today: Reverse Repo Rate at 10:00\. Prices can jump\. The trend signal is off today/)).toBeTruthy();
  });
  it("an error shows a message and a retry instead of vanishing; an expired login says so", () => {
    state.error = 500;
    const a = view();
    expect(screen.getByRole("alert").textContent).toBe("Couldn't load the signals.");
    fireEvent.click(screen.getByText("Try again"));
    expect(refetch).toHaveBeenCalled();
    a.unmount();
    state.error = 401;
    view();
    expect(screen.getByRole("alert").textContent).toBe("Your login has expired - log in again to see signals.");    cleanup();
    state.error = 403;
    view();
    expect(screen.getByRole("alert").textContent).toMatch(/contact your admin/);
  });
  it("earlier days' signals with their result, the disclaimer, and plain reasons", () => {
    view();
    expect(screen.getByText(/Earlier signals and what happened \(1\)/)).toBeTruthy();
    expect(screen.getByText(/NIFTY 08 DEC 25900 CE: bought ₹110.00 → Target hit \(\+50%\) ₹165.50/)).toBeTruthy();
    expect(screen.getByText(/Information only - not investment advice/)).toBeTruthy();
    expect(screen.getByText(/NIFTY is -0.42% from today's open and still moving that way/)).toBeTruthy();
    expect(screen.getByText(/Results count ₹120.40 - the seller's price plus a small cost buffer/)).toBeTruthy();
    expect(screen.getByText(/about ₹20 an order/)).toBeTruthy();
  });
});

describe("order prices a broker will accept", () => {
  it("every price is a ₹0.05 tick, rounded to the safe side", async () => {
    const { tickPx, maxPx, stopPx } = await import("../../../src/features/radar/AutoTradeSignals");
    // Buy limit / sell target: down (never pay more, the target fills).
    expect(maxPx(124.01)).toBe("₹124.00");
    expect(maxPx(465.79)).toBe("₹465.75");
    expect(maxPx(309)).toBe("₹309.00");
    // Stop-loss on a bought option: up (exit a touch early, never late).
    expect(stopPx(533.01)).toBe("₹533.05");
    expect(stopPx(217.35)).toBe("₹217.35");
    // Not an order (now / bought at): nearest tick.
    expect(tickPx(627.02)).toBe("₹627.00");
    expect(tickPx(962.65)).toBe("₹962.65");
    expect(tickPx(1234.56)).toBe("₹1,234.55");
  });
});

describe("next check wording", () => {
  it("leads with the every-minute watch", () => {
    Object.assign(state, { exitMinutesAgo: 60, live: false, rowStillOk: false });
    view();
    expect(status()).toBe("Nothing to buy right now. Checking every minute until 14:30.");
  });
  it("is English only - no language switch", () => {
    view();
    expect(screen.queryByText("हिंदी")).toBeNull();
  });
});

describe("buying by hand without conflicts", () => {
  it("every buy card says how to buy without overpaying: LIMIT order at the most-to-pay, and until when", () => {
    view();
    expect(screen.getByText("Buy with a LIMIT order at ₹124.00 or less - not a market order. Buy by 12:20 only; if it hasn't filled by then, skip it.")).toBeTruthy();
    expect(screen.getAllByText("max ₹124.00").length).toBeGreaterThan(0);
  });
  it("a new signal opposite to one still open says: if you bought that one, don't buy this", () => {
    state.heldCall = true;
    view();
    expect(screen.getByText(/Opposite bet to SENSEX 04 DEC 84900 CE \(shown \d\d:\d\d\), which is still open\. If you bought that one, don't buy this\./)).toBeTruthy();
  });
  it("cards shown together are compared with BEST NOW, not warned about each other", () => {
    view();
    expect(screen.queryByText(/Opposite bet to|two at once doubles your risk/)).toBeNull();
  });
  it("a second signal in the same direction as BEST NOW says: same bet, buy only one", () => {
    state.sameBet = true;
    view();
    expect(screen.getByText("Same bet as BEST NOW (NIFTY and SENSEX move together) - buy only one of them.")).toBeTruthy();
  });
  it("a big drop is not called small: it says how far down and that the stop-loss decides", () => {
    state.dip = "big";
    view();
    expect(screen.queryByText(/A small minus right after buying is normal/)).toBeNull();
    expect(screen.getByText(/^Down 12% from the signal price, still above the stop-loss\./)).toBeTruthy();
  });
  it("a small minus right after buying is explained, so nobody sells in a panic", () => {
    state.dip = true;
    view();
    expect(screen.getByText(/A small minus right after buying is normal \(the buy\/sell price gap and charges\)\. Don't sell in a panic/)).toBeTruthy();
  });
  it("the rules say: one signal at a time", () => {
    view();
    expect(screen.getByText(/Hold one signal at a time\. The ₹40,000 above is for one at a time/)).toBeTruthy();
  });
});

describe("your own limit per trade (Preferences)", () => {
  it("a signal that can lose more than your limit is not BEST NOW: the card and the top line say skip", () => {
    Object.assign(state, { capital: 100000, exitMinutesAgo: 60 }); // 1% of ₹1,00,000 = ₹1,000 limit; the NIFTY card can lose ₹1,500
    view();
    expect(screen.getByText("Too big for you: this can lose about ₹1,500 at the stop-loss - more than your limit of ₹1,000 per trade (Preferences → Max risk per trade). Skip it.")).toBeTruthy();
    expect(status()).toBe("Skip: NIFTY 08 DEC 25850 PE can lose about ₹1,500 at the stop-loss - more than your ₹1,000 limit per trade.");
    expect(screen.queryByText("BEST NOW")).toBeNull();
  });
  it("within the limit nothing changes", () => {
    Object.assign(state, { capital: 500000, exitMinutesAgo: 60 }); // ₹5,000 limit
    view();
    expect(screen.queryByText(/Too big for you/)).toBeNull();
    expect(status()).toBe("Buy now: NIFTY 08 DEC 25850 PE - see the card below.");
  });
});

describe("Ready futures", () => {
  it("are part of the tab, also while the option signals can't load", () => {
    render(<MemoryRouter><AutoTradeSignals dark={false} /></MemoryRouter>);
    expect(screen.getByTestId("ready-futures")).toBeTruthy();
    cleanup();
    state.error = 500;
    render(<MemoryRouter><AutoTradeSignals dark={false} /></MemoryRouter>);
    expect(screen.getByTestId("ready-futures")).toBeTruthy();
    state.error = null;
  });
});

describe("Ready setups from Market Scanner", () => {
  const legs = [
    { action: "BUY", strike: 2220, optionType: "CE", instrumentKey: "L1", expiry: "2026-12-29", bid: 61.5, ask: 62, lotSize: 300 },
    { action: "SELL", strike: 2340, optionType: "CE", instrumentKey: "L2", expiry: "2026-12-29", bid: 25.9, ask: 26.3, lotSize: 300 },
  ];
  const bullCall = { underlyingSymbol: "HINDUNILVR", strategy: "BULL_CALL_SPREAD", strategyLabel: "Bull Call Spread", status: "READY", recommendationState: "QUALIFIED", confidenceScore: 95, maxProfit: 18000, maxLoss: 8000, riskRewardRatio: 2.25, probabilityOfProfit: 36, expiry: "2026-12-29T00:00:00Z", legs,
    expectedEdge: { expectedValue: 2600, costs: 470, netEdge: 2130, risk: 8000, edgePerRisk: 0.27, forecastVol: 0.2, horizon: "Next 7 days" } };
  const backspreadLegs = [
    { action: "SELL", strike: 2220, optionType: "CE", instrumentKey: "B1", expiry: "2026-12-29", bid: 61.5, ask: 62, lotSize: 300 },
    { action: "BUY", strike: 2260, optionType: "CE", instrumentKey: "B2", expiry: "2026-12-29", bid: 40, ask: 40.4, lotSize: 300 },
    { action: "BUY", strike: 2260, optionType: "CE", instrumentKey: "B2", expiry: "2026-12-29", bid: 40, ask: 40.4, lotSize: 300 },
  ];
  const backspread = { ...bullCall, strategy: "CALL_BACKSPREAD", strategyLabel: "Call Backspread (1:2)", maxProfit: null, maxLoss: 16169, riskRewardRatio: null, probabilityOfProfit: 19, legs: backspreadLegs };
  const holding = (over: object) => ({ id: "h1", underlyingSymbol: "HINDUNILVR", strategy: "BULL_CALL_SPREAD", legs, tradeState: "ENTERED", monitorStatus: "MONITORING", pnl: { value: -395, pnlNetExecutable: -544, kind: "ESTIMATED" }, ...over });

  it("a buy card shows only what's needed to decide: legs, can make / can lose / chance, and the expected starting dip", () => {
    const watchOnly = { ...bullCall, underlyingSymbol: "ADANIPORTS", status: "WATCH", recommendationState: "WATCH" };
    scannerMock.data = { topOpportunities: [bullCall, watchOnly] };
    view();
    expect(screen.getByText("Ready options")).toBeTruthy();
    expect(screen.getByText("1 to buy")).toBeTruthy();
    const card = screen.getByRole("article", { name: "HINDUNILVR Bull Call Spread" });
    // Leads with what it is expected to make after the spread and charges.
    expect(card.textContent).toContain("Expected profit, after all costs · next 7 days");
    expect(card.textContent).toContain("+₹2,130");
    expect(card.textContent).toContain("up to ₹18,000");
    expect(card.textContent).toContain("up to ₹8,000");
    expect(card.textContent).toContain("36%");
    // ((62-61.5) + (26.3-25.9)) x 300 = 270
    expect(card.textContent).toContain("Entry cost about ₹270: right after you buy, Holdings shows about −₹270 in grey. That is the bid/ask spread, not a loss");
    expect(screen.getByRole("link", { name: "View HINDUNILVR details" }).getAttribute("href")).toBe("/opportunity/HINDUNILVR/BULL_CALL_SPREAD");
    expect(screen.queryByText("ADANIPORTS")).toBeNull();
    // The explanation lives once, for the whole section.
    expect(screen.getAllByText("Why does it show a loss right after I buy?")).toHaveLength(1);
  });

  it("shows only setups expected to make money after costs - the rest are hidden, and counted", () => {
    const noEdge = { ...bullCall, underlyingSymbol: "TCS", expectedEdge: { ...bullCall.expectedEdge, netEdge: -150 } };
    const unknown = { ...bullCall, underlyingSymbol: "INFY", expectedEdge: null };
    scannerMock.data = { topOpportunities: [bullCall, noEdge, unknown] };
    view();
    expect(screen.getByText("1 to buy")).toBeTruthy();
    expect(screen.queryByText("TCS")).toBeNull();
    expect(screen.queryByText("INFY")).toBeNull();
    expect(screen.getByText("2 other Ready setups are hidden - not expected to make money after costs.")).toBeTruthy();
  });

  it("with nothing expected to make money after costs, it says so", () => {
    scannerMock.data = { topOpportunities: [{ ...bullCall, expectedEdge: { ...bullCall.expectedEdge, netEdge: -10 } }] };
    view();
    expect(screen.getByText("0 to buy")).toBeTruthy();
    expect(screen.getByText(/No setup is expected to make money after costs right now/)).toBeTruthy();
  });

  it("Chance is over the same hold as the expected profit when the radar sends it - labelled either way", () => {
    const withHold = { ...bullCall, holdingOutlook: { model: "SWING", label: "Next 7 days", holdMinutes: 0, expectedMove: null, probabilityOfProfit: 47.5, pnlAtMove: null, costToExit: 0 } };
    scannerMock.data = { topOpportunities: [withHold, { ...bullCall, underlyingSymbol: "TCS" }] };
    view();
    const held = screen.getByRole("article", { name: "HINDUNILVR Bull Call Spread" });
    expect(held.textContent).toContain("Chance · next 7 days");
    expect(held.textContent).toContain("48%");
    const toExpiry = screen.getByRole("article", { name: "TCS Bull Call Spread" });
    expect(toExpiry.textContent).toContain("Chance · to expiry");
    expect(toExpiry.textContent).toContain("36%");
  });

  it("identical legs are merged: a 1:2 backspread reads BUY 2× 2260 CE", () => {
    scannerMock.data = { topOpportunities: [backspread] };
    view();
    const card = screen.getByRole("article", { name: "HINDUNILVR Call Backspread (1:2)" });
    expect(screen.getByText("BUY 2× 2260 CE")).toBeTruthy();
    expect(screen.getByText("SELL 2220 CE")).toBeTruthy();
    expect(card.textContent).toContain("No cap");
  });

  it("a setup you already hold is one line under 'Already yours', not a second buy card", () => {
    scannerMock.data = { topOpportunities: [bullCall, backspread] };
    locksMock.items = [holding({})];
    view();
    expect(screen.queryByRole("article", { name: "HINDUNILVR Bull Call Spread" })).toBeNull();
    const row = screen.getByRole("link", { name: /HINDUNILVR · Bull Call Spread/ });
    expect(row.getAttribute("href")).toBe("/trades/h1");
    expect(row.textContent).toContain("If you close now −₹544");
    // No lock-time quotes to size the entry cost: shown as it is, not explained away.
    expect(row.textContent).not.toContain("entry cost");
    expect(screen.getByText("Already yours (1)")).toBeTruthy();
    // The other setup on the same stock is still offered, flagged as adding to the same bet.
    const other = screen.getByRole("article", { name: "HINDUNILVR Call Backspread (1:2)" });
    expect(other.textContent).toContain("You already hold a position on HINDUNILVR - this adds to the same bet.");
  });

  it("shows one setup per stock - the most expected profit per rupee at risk - and marks the best pick", () => {
    const riskier = { ...backspread, expectedEdge: { ...bullCall.expectedEdge, netEdge: 2500, risk: 16169, edgePerRisk: 0.155 } };
    const tcs = { ...bullCall, underlyingSymbol: "TCS", expectedEdge: { ...bullCall.expectedEdge, netEdge: 900, edgePerRisk: 0.11 } };
    scannerMock.data = { topOpportunities: [riskier, tcs, bullCall] };
    view();
    // The backspread expects more in rupees but risks twice as much: the spread is the better signal on HINDUNILVR.
    expect(screen.queryByRole("article", { name: "HINDUNILVR Call Backspread (1:2)" })).toBeNull();
    const best = screen.getByRole("article", { name: "HINDUNILVR Bull Call Spread" });
    expect(best.textContent).toContain("Best pick");
    expect(best.textContent).toContain("best of 2 on HINDUNILVR");
    const second = screen.getByRole("article", { name: "TCS Bull Call Spread" });
    expect(second.textContent).not.toContain("Best pick");
    expect(screen.getByText("2 to buy")).toBeTruthy();
  });

  it("a holding that has only paid its entry cost reads as the entry cost, not as a loss", () => {
    scannerMock.data = { topOpportunities: [bullCall] };
    // Spread at lock 270 + charges 40 = 310 to get in and out; closing now gives -₹280 - the market hasn't moved against it.
    locksMock.items = [holding({ lots: 1, exitedLots: 0, snapshot: { legs }, pnl: { value: -130, pnlNetExecutable: -280, kind: "ESTIMATED", costs: { entrySpread: null, exitSpread: 240, charges: 40, total: 280 } } })];
    view();
    const row = screen.getByRole("link", { name: /HINDUNILVR · Bull Call Spread/ });
    expect(row.textContent).toContain("If you close now −₹280 (entry cost, not a loss)");
  });

  it("when every Ready setup is already yours, it says there is nothing new to buy", () => {
    scannerMock.data = { topOpportunities: [bullCall] };
    locksMock.items = [holding({})];
    view();
    expect(screen.getByText("0 to buy")).toBeTruthy();
    expect(screen.getByText("Nothing new to buy - the profitable setups below are already yours.")).toBeTruthy();
  });
});

