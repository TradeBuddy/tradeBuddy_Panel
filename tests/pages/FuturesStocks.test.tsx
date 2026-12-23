import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { FuturesMarketDataDto, FuturesQuoteDto } from "../../src/api/futuresApi";

const placeOrder = vi.fn();
const closePosition = vi.fn();
const cancelOrder = vi.fn();

const quote = (o: Partial<FuturesQuoteDto>): FuturesQuoteDto => ({
  instrumentKey: "NSE_FO|1", tradingSymbol: "RELIANCE FUT 29 DEC 26", underlying: "RELIANCE", segment: "STOCK", contractMonth: "CURRENT", expiry: "2026-12-29", calendarDaysToExpiry: 31.2,
  lotSize: 500, tickSize: 0.1, ltp: 1405, prevClose: 1390, change: 15, changePct: 1.08, open: 1392, high: 1410, low: 1388, vwap: 1401, volume: 2_500_000, oi: 12_000_000, prevDayOi: 11_500_000,
  oiChange: 500_000, oiChangePct: 4.35, bid: 1404.9, ask: 1405.1, spreadPct: 0.014, spot: 1400, basis: 5, basisPct: 0.36, annualisedBasisPct: 4.2, basisPriceSource: "MID", fairValue: 1406,
  basisUnavailableReason: null, oiBuildup: "LONG_BUILDUP", intradayBuildup: { classification: "LONG_BUILDUP", persistence: 3, confirmed: true }, receivedAt: new Date().toISOString(), ageMs: 1000, fresh: true, ...o,
});
const market: FuturesMarketDataDto = {
  status: { marketOpen: true, polling: true, lastPollAt: null, lastSuccessAt: null, lastError: null, pausedUntil: null, contractsTracked: 4, quotesHeld: 4, pollIntervalSeconds: 15 },
  underlyings: [
    { underlying: "RELIANCE", segment: "STOCK", spot: 1400, rolloverPct: 12.5, calendarSpread: 8, contracts: [quote({}), quote({ instrumentKey: "NSE_FO|2", tradingSymbol: "RELIANCE FUT 26 JAN 27", contractMonth: "NEXT", expiry: "2027-01-26", calendarDaysToExpiry: 59, ltp: 1413, oi: 900_000 })] },
    { underlying: "NIFTY", segment: "INDEX", spot: 25800, rolloverPct: null, calendarSpread: null, contracts: [quote({ instrumentKey: "NSE_FO|9", tradingSymbol: "NIFTY FUT 29 DEC 26", underlying: "NIFTY", segment: "INDEX", ltp: 25850, lotSize: 65, oiBuildup: "SHORT_BUILDUP", changePct: -0.4 })] },
  ],
};
const account = {
  account: { startingCapital: 500000, cash: 499000, unrealized: 2500, equity: 501500, blockedMargin: 140000, available: 361500, grossNotional: 702500, marginUtilisationPct: 28, unpricedPositions: 0, chargesPaid: 90, todayPnl: 2500, closedTrades: 3, realizedGross: 4000, lastSettledDate: null, marginNote: "" },
  positions: [{ id: "p1", underlying: "RELIANCE", tradingSymbol: "RELIANCE FUT 29 DEC 26", instrumentKey: "NSE_FO|1", segment: "STOCK" as const, expiry: "2026-12-29", direction: "LONG" as const, lots: 1, quantity: 500, lotSize: 500,
    avgEntryPrice: 1400, stopLoss: 1380, target: 1440, mark: 1405, ltp: 1405, openPnl: 2500, settledPnl: 0, totalPnl: 2500, charges: 90, blockedMargin: 140000, openedAt: new Date().toISOString(), predictionId: null, tradingDaysToExpiry: 22 }],
};

vi.mock("../../src/api/futuresApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../src/api/futuresApi")>()),
  useGetFuturesStatusQuery: () => ({ data: { enabled: true, features: { FUTURES_ENABLED: true, FUTURES_MARKET_DATA_ENABLED: true, FUTURES_RADAR_ENABLED: false, FUTURES_PREDICTION_ENABLED: false, FUTURES_PAPER_TRADING_ENABLED: true, FUTURES_ROLLOVER_ENABLED: false, FUTURES_BACKTEST_ENABLED: false } }, isLoading: false }),
  useGetFuturesMarketDataQuery: () => ({ data: market, isLoading: false }),
  useGetFuturesRadarQuery: () => ({ data: undefined, isLoading: false }),
  usePreviewPaperOrderMutation: () => [vi.fn(), { isLoading: false }],
  usePlacePaperOrderMutation: () => [placeOrder, { isLoading: false }],
  useGetFuturesAutoPilotQuery: () => ({ data: { enabled: true, includeResearch: false, paperOnly: true, capital: 1000000, riskPerTradePct: 2, trades: [], waiting: [] }, isError: false }),
  useSetFuturesAutoPilotMutation: () => [vi.fn(), { isLoading: false }],
  useGetPaperAccountQuery: () => ({ data: account, isLoading: false, isError: false }),
  useGetPaperOrdersQuery: () => ({ data: [{ id: "o1", clientOrderId: "c1", tradingSymbol: "NIFTY FUT 29 DEC 26", side: "SELL", intent: "OPEN", orderType: "LIMIT", lots: 1, quantity: 65, limitPrice: "25900", stopLoss: "26000", target: null, status: "PENDING", filledQty: 0, avgFillPrice: null, charges: "0", rejectReason: null, createdAt: new Date().toISOString() }] }),
  useGetPaperHistoryQuery: () => ({ data: [{ id: "h1", underlying: "SBIN", tradingSymbol: "SBIN FUT 29 DEC 26", direction: "SHORT", lots: 1, quantity: 750, entryPrice: 810, exitPrice: 800, exitReason: "TARGET", stopLoss: 815, target: 800, grossPnl: 7500, charges: 120, netPnl: 7380, rMultiple: 1.9, mfe: 10, mae: 2, openedAt: new Date().toISOString(), closedAt: new Date().toISOString(), predictionId: null }] }),
  useClosePaperPositionMutation: () => [closePosition, { isLoading: false }],
  useCancelPaperOrderMutation: () => [cancelOrder, { isLoading: false }],
}));

const { FuturesStockPage, FuturesStocksPage } = await import("../../src/pages/FuturesStocksPage");
const { FuturesHoldings } = await import("../../src/features/futures/FuturesHoldings");

const app = (at: string) => render(
  <MemoryRouter initialEntries={[at]}>
    <Routes>
      <Route path="/futures" element={<FuturesStocksPage />} />
      <Route path="/futures/stock/:underlying" element={<FuturesStockPage />} />
    </Routes>
  </MemoryRouter>,
);

describe("Futures (sidebar): every stock, then its contracts", () => {
  it("lists every name with futures - index first - and searches", async () => {
    const user = userEvent.setup();
    app("/futures");
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows.map((r) => within(r).getAllByRole("cell")[0].textContent)).toEqual([expect.stringContaining("NIFTY"), expect.stringContaining("RELIANCE")]);
    expect(within(rows[1]).getByText("Long Buildup")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Search futures"), "reli");
    expect(screen.getAllByRole("row")).toHaveLength(2);
  });

  it("a stock opens its page: every contract with price, OI, basis, lot and expiry, and Trade opens the popup", async () => {
    const user = userEvent.setup();
    app("/futures");
    await user.click(screen.getByRole("link", { name: "RELIANCE" }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("RELIANCE");
    const contracts = within(screen.getByRole("region", { name: "Contracts" }));
    expect(contracts.getByText("Current month")).toBeInTheDocument();
    expect(contracts.getByText("Next month")).toBeInTheDocument();
    expect(contracts.getByText("RELIANCE FUT 26 JAN 27")).toBeInTheDocument();
    expect(contracts.getByText("1,413.00")).toBeInTheDocument();
    await user.click(contracts.getByRole("button", { name: "Trade RELIANCE FUT 29 DEC 26" }));
    const dialog = within(screen.getByRole("dialog", { name: "Buy RELIANCE futures" }));
    expect(dialog.getByText(/paper trade \(virtual money\)/)).toBeInTheDocument();
    // A stop-loss is required before anything can be placed.
    expect(dialog.getByRole("button", { name: "Buy 1 lot (paper)" })).toBeDisabled();
    await user.type(dialog.getByLabelText(/Stop-loss/), "1380");
    placeOrder.mockReturnValue({ unwrap: () => Promise.resolve({ order: { status: "FILLED", filledQty: 500, avgFillPrice: "1405.10", rejectReason: null } }) });
    await user.click(dialog.getByRole("button", { name: "Buy 1 lot (paper)" }));
    expect(placeOrder).toHaveBeenLastCalledWith(expect.objectContaining({ instrumentKey: "NSE_FO|1", side: "BUY", lots: 1, stopLoss: 1380 }));
  });
});

describe("Current Holdings → Futures", () => {
  it("shows the account, open positions with Exit, pending orders with Cancel, and closed trades", async () => {
    closePosition.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    const user = userEvent.setup();
    render(<MemoryRouter><FuturesHoldings /></MemoryRouter>);
    expect(screen.getByRole("switch", { name: "Futures auto-pilot" })).toBeChecked();
    expect(within(screen.getByLabelText("Futures holdings summary")).getByText("Open positions").nextSibling).toHaveTextContent("1");
    const open = within(screen.getByRole("region", { name: "Open futures positions" }));
    expect(open.getByText("RELIANCE")).toBeInTheDocument();
    expect(open.getByText("BUY")).toBeInTheDocument();
    await user.click(open.getByRole("button", { name: "Exit RELIANCE FUT 29 DEC 26" }));
    expect(closePosition).toHaveBeenCalledWith("p1");
    await user.click(within(screen.getByRole("region", { name: "Pending futures orders" })).getByRole("button", { name: "Cancel" }));
    expect(cancelOrder).toHaveBeenCalledWith("o1");
    expect(within(screen.getByRole("region", { name: "Closed futures trades" })).getByText("TARGET")).toBeInTheDocument();
  });
});
