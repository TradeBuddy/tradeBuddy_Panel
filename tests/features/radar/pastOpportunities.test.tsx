import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import localSettingsReducer, { type LocalSettingsState } from "../../../src/features/settings/localSettingsSlice";
import type { SignalHistoryDto, SignalHistoryItemDto } from "../../../src/api/types";

const useGetPastOpportunitiesQuery = vi.fn();
vi.mock("../../../src/api/radarApi", () => ({
  // Auto-trade signals panel (Radar page): not under test here - render nothing.
  useGetAutoSignalsQuery: () => ({ data: undefined, isLoading: false, isError: true }),
  useGetPastOpportunitiesQuery: (...args: unknown[]) => useGetPastOpportunitiesQuery(...args),
}));
const { PastOpportunities } = await import("../../../src/features/radar/PastOpportunities");

const item = (o: Partial<SignalHistoryItemDto> = {}): SignalHistoryItemDto => ({
  id: "s1", symbol: "RELIANCE", strategy: "BULL_CALL_SPREAD", strategyLabel: "Bull Call Spread", version: 1, status: "READY", modelFit: 84,
  firstSeenAt: "2026-11-12T05:00:00.000Z", lastSeenAt: "2026-11-12T08:00:00.000Z", liveMinutes: 180, state: "ENDED", endedAt: "2026-11-12T08:00:00.000Z",
  endReason: "Strikes re-selected - version 1 superseded by 2", expiry: "2026-11-24", netPremium: -4500, maxLoss: 4500, maxProfit: 5500, probabilityOfProfit: 48,
  outcome: "PENDING", pnl: null, bestPnl: null, worstPnl: null, category: "REPLACED", expectedNetEdge: 1250, ...o,
});
const history = (signals: SignalHistoryItemDto[], total = signals.length): SignalHistoryDto => ({
  window: { from: "", to: "", days: 30 }, totalSignals: total, signals, trackRecord: {} as never, total, page: 1, pageSize: 25,
  categoryCounts: { COMPLETED: 3, EXPIRED: 0, INVALIDATED: 2, REPLACED: 1, NO_LONGER_SUITABLE: 4 },
});
const OPEN_SETTINGS: LocalSettingsState = { preferredMarkets: [], minConfidence: 0, maxRisk: "HIGH", notifications: { readyOpportunity: true, statusChanged: true, confidenceDropped: true, highEventRisk: true } };
let settings = OPEN_SETTINGS;
const page = (symbols: string[] | null) => (
  <Provider store={configureStore({ reducer: { localSettings: localSettingsReducer }, preloadedState: { localSettings: settings } })}>
    <MemoryRouter><PastOpportunities symbols={symbols} /></MemoryRouter>
  </Provider>
);
const show = (symbols: string[] | null) => render(page(symbols));
const lastQuery = () => useGetPastOpportunitiesQuery.mock.calls.at(-1)![0];

beforeEach(() => {
  localStorage.clear();
  settings = OPEN_SETTINGS;
  useGetPastOpportunitiesQuery.mockReset().mockReturnValue({ data: history([item(), item({ id: "s2", symbol: "TCS", category: "COMPLETED", outcome: "WIN", pnl: 2100, expectedNetEdge: null, endReason: "Reached expiry" })]), isFetching: false, isError: false, refetch: vi.fn() });
});

describe("past opportunities", () => {
  it("shows each setup as the Current table did when it was detected - legs with CE/PE strikes and prices, reward, max loss, chance", () => {
    useGetPastOpportunitiesQuery.mockReturnValue({
      data: history([item({
        symbol: "ITC", strategyLabel: "Bull Call Spread", netPremium: -1840, maxLoss: 741, maxProfit: 3572, probabilityOfProfit: 55, expectedNetEdge: 1399,
        legs: [{ action: "BUY", optionType: "CE", strike: 297.5, expiry: "2026-11-24", price: 4.25, lotSize: 1600 }, { action: "SELL", optionType: "CE", strike: 300, expiry: "2026-11-24", price: 3.1, lotSize: 1600 }],
        breakevens: [298.6], spotAtDetection: 296.4, market: { condition: "TRENDING_UP", sentiment: "BULLISH" },
      })]),
      isFetching: false, isError: false, refetch: vi.fn(),
    });
    show(null);
    const headers = screen.getAllByRole("columnheader").map((th) => th.textContent);
    expect(headers).toEqual(expect.arrayContaining(["Stock", "Strategy", "Model fit at detection", "Risk → reward", "Max loss / lot", "Expected profit / lot", "Chance", "Expiry", "Status", "Outcome", "Why it ended"]));
    const row = screen.getAllByRole("row")[1];
    expect(within(row).getByText("Buy 297.5 CE @ 4.25 · Sell 300 CE @ 3.10")).toBeInTheDocument();
    expect(within(row).getByText("You pay ₹1,840 per lot")).toBeInTheDocument();
    expect(within(row).getByText("1 : 4.82")).toBeInTheDocument();
    expect(within(row).getByText("Breakeven 299")).toBeInTheDocument();
    expect(within(row).getByText("55%")).toBeInTheDocument();
    expect(within(row).getByText("Bullish view")).toBeInTheDocument();
    expect(within(row).getByText("Market Trending Up · Bullish")).toBeInTheDocument();
  });

  it("Strategy dropdown: each strategy with its count; picking one narrows the list from page 1", async () => {
    useGetPastOpportunitiesQuery.mockReturnValue({ data: { ...history([item()], 60), strategyCounts: { BULL_PUT_SPREAD: 40, LONG_CALL: 20 } }, isFetching: false, isError: false, refetch: vi.fn() });
    show(null);
    await userEvent.click(screen.getByRole("button", { name: "Next page" }));
    const select = screen.getByRole("combobox", { name: "Filter by strategy" });
    expect(within(select).getAllByRole("option").map((option) => option.textContent)).toEqual(["All strategies", "Bull Put Spread (40)", "Long Call (20)"]);
    await userEvent.selectOptions(select, "LONG_CALL");
    expect(lastQuery()).toMatchObject({ strategy: "LONG_CALL", page: 1 });
  });

  it("counts only what this viewer's Radar would show - their minimum model fit, maximum risk and markets", () => {
    show(null);
    // Nothing restricted: no baseline filters at all.
    expect(lastQuery()).not.toHaveProperty("minFit");
    expect(lastQuery()).not.toHaveProperty("strategies");
    expect(lastQuery()).not.toHaveProperty("markets");

    settings = { ...OPEN_SETTINGS, minConfidence: 60, maxRisk: "LOW", preferredMarkets: ["STOCKS", "NIFTY"] };
    show(null);
    expect(lastQuery()).toMatchObject({ minFit: 60, markets: ["NIFTY", "STOCKS"] });
    expect(lastQuery().strategies).toContain("BULL_PUT_SPREAD");
    expect(lastQuery().strategies).not.toContain("LONG_CALL");
  });

  it("stocks you picked always count - preferred markets only narrow All tracked stocks", () => {
    settings = { ...OPEN_SETTINGS, preferredMarkets: ["STOCKS", "NIFTY"] };
    show(["NIFTY", "BANKNIFTY", "SENSEX"]);
    expect(lastQuery()).toMatchObject({ symbols: ["NIFTY", "BANKNIFTY", "SENSEX"] });
    expect(lastQuery()).not.toHaveProperty("markets");
  });

  it("asks the server for the viewer's stocks, ended setups, a date range and a page", () => {
    show(["RELIANCE", "TCS"]);
    expect(lastQuery()).toMatchObject({ symbols: ["RELIANCE", "TCS"], page: 1, pageSize: 25, sort: "NEWEST" });
    expect(lastQuery().from <= lastQuery().to).toBe(true);
  });

  it("all stocks sends no stock list; an empty selection asks for nothing", () => {
    show(null);
    expect(lastQuery().symbols).toBeUndefined();
    useGetPastOpportunitiesQuery.mockClear();
    show([]);
    expect(useGetPastOpportunitiesQuery.mock.calls.at(-1)![1]).toMatchObject({ skip: true });
    expect(screen.getByText(/No stocks selected/)).toBeInTheDocument();
  });

  it("the category chips carry counts and filter on the server, back to page 1", async () => {
    show(null);
    expect(screen.getByRole("button", { name: "All history 10" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "Replaced 1" }));
    expect(lastQuery()).toMatchObject({ category: "REPLACED", page: 1 });
  });

  it("the expected profit at detection is never shown as a result", () => {
    show(null);
    const [reliance, tcs] = screen.getAllByRole("row").slice(1);
    expect(within(reliance).getByText("+₹1,250")).toBeInTheDocument();
    expect(within(reliance).getByText("model estimate")).toBeInTheDocument();
    expect(within(reliance).getByText("Not settled")).toBeInTheDocument();
    expect(within(reliance).getByText("Replaced")).toBeInTheDocument();
    expect(within(tcs).getByText("not recorded")).toBeInTheDocument();
    expect(within(tcs).getByText("+₹2,100")).toBeInTheDocument();
    expect(within(tcs).getByText("Win · paper")).toBeInTheDocument();
    expect(within(reliance).getByRole("link", { name: "View RELIANCE Bull Call Spread details" })).toHaveAttribute("href", "/opportunity/RELIANCE/BULL_CALL_SPREAD");
  });

  it("pages on the server", async () => {
    useGetPastOpportunitiesQuery.mockReturnValue({ data: history([item()], 60), isFetching: false, isError: false, refetch: vi.fn() });
    show(null);
    expect(screen.getByText("Page 1 of 3")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(lastQuery()).toMatchObject({ page: 2 });
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Rows per page" }), "100");
    expect(lastQuery()).toMatchObject({ page: 1, pageSize: 100 });
  });

  it("while the next page loads it never shows the previous page's rows under the new page number", () => {
    useGetPastOpportunitiesQuery.mockReturnValue({ data: history([item()], 60), currentData: undefined, isFetching: true, isError: false, refetch: vi.fn() });
    show(null);
    expect(screen.queryByText("RELIANCE")).toBeNull();
    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
  });

  it("goes back to the last page that exists when there are fewer results", async () => {
    useGetPastOpportunitiesQuery.mockReturnValue({ data: history([item()], 60), isFetching: false, isError: false, refetch: vi.fn() });
    const view = show(null);
    await userEvent.click(screen.getByRole("button", { name: "Next page" }));
    await userEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(lastQuery()).toMatchObject({ page: 3 });
    useGetPastOpportunitiesQuery.mockReturnValue({ data: history([item()], 30), isFetching: false, isError: false, refetch: vi.fn() });
    view.rerender(page(null));
    expect(lastQuery()).toMatchObject({ page: 2 });
  });

  it("columns can be hidden and shown again, and the choice is remembered", async () => {
    const view = show(null);
    expect(screen.getByRole("columnheader", { name: "Model fit at detection" })).toBeInTheDocument();
    await userEvent.click(screen.getByText("Columns"));
    await userEvent.click(screen.getByRole("checkbox", { name: "Model fit at detection" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Expected profit / lot" }));
    expect(screen.queryByRole("columnheader", { name: "Model fit at detection" })).toBeNull();
    expect(screen.queryByText("model estimate")).toBeNull();
    // Stock and Details always stay.
    expect(screen.queryByRole("checkbox", { name: "Stock" })).toBeNull();
    expect(screen.getByRole("columnheader", { name: "Stock" })).toBeInTheDocument();

    view.unmount();
    show(null);
    expect(screen.queryByRole("columnheader", { name: "Model fit at detection" })).toBeNull();
    await userEvent.click(screen.getByText("Columns"));
    await userEvent.click(screen.getByRole("checkbox", { name: "Model fit at detection" }));
    expect(screen.getByRole("columnheader", { name: "Model fit at detection" })).toBeInTheDocument();
  });

  it("says when the range has more setups than the server loaded", () => {
    useGetPastOpportunitiesQuery.mockReturnValue({ data: { ...history([item()]), partialFrom: "2026-11-01T04:00:00.000Z" }, isFetching: false, isError: false, refetch: vi.fn() });
    show(null);
    expect(screen.getByRole("status")).toHaveTextContent(/Pick a shorter date range/);
  });

  it("Stocks dropdown: your stocks with their counts, several at once - the counts stay for every stock", async () => {
    useGetPastOpportunitiesQuery.mockReturnValue({ data: { ...history([item()]), symbolCounts: { TCS: 9, RELIANCE: 4 } }, isFetching: false, isError: false, refetch: vi.fn() });
    show(["RELIANCE", "TCS", "INFY"]);
    await userEvent.click(screen.getByLabelText("Stocks: All stocks"));
    const menu = within(screen.getByRole("group", { name: "Stocks to show" }));
    // Most setups first; a chosen stock with none still listed.
    expect(menu.getAllByRole("checkbox").map((box) => box.closest("label")!.textContent)).toEqual(["TCS9", "RELIANCE4", "INFY0"]);
    await userEvent.click(menu.getByRole("checkbox", { name: /TCS/ }));
    await userEvent.click(menu.getByRole("checkbox", { name: /INFY/ }));
    // Your stocks stay the scope (so every option keeps its count); the picks narrow the rows.
    expect(lastQuery()).toMatchObject({ symbols: ["RELIANCE", "TCS", "INFY"], only: ["TCS", "INFY"], page: 1 });
    expect(screen.getByLabelText("Stocks: TCS, INFY")).toBeInTheDocument();
    await userEvent.click(menu.getByRole("button", { name: "Show all stocks" }));
    expect(lastQuery()).not.toHaveProperty("only");
  });

  it("supports date preset buttons to quickly switch between Today, 7D, and 30D", async () => {
    show(null);
    const btn7D = screen.getByRole("button", { name: "7D" });
    await userEvent.click(btn7D);
    expect(lastQuery().from < lastQuery().to).toBe(true);

    const btnToday = screen.getByRole("button", { name: "Today" });
    await userEvent.click(btnToday);
    expect(lastQuery().from).toEqual(lastQuery().to);
  });
});
