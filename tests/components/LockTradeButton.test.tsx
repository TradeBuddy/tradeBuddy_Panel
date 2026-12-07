import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { MemoryRouter, useLocation } from "react-router-dom";
import authReducer from "../../src/features/auth/authSlice";
import type { StrategyLegDto } from "../../src/api/types";

const { lookup, lockTrade } = vi.hoisted(() => ({ lookup: { data: undefined as unknown }, lockTrade: vi.fn() }));
vi.mock("../../src/api/tradesApi", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useGetLockedTradesQuery: () => ({ data: lookup.data }),
  useLockTradeMutation: () => [lockTrade, { isLoading: false }] as const,
  useOpenTradeMutation: () => [vi.fn(), { isLoading: false }] as const,
  useArchiveTradeMutation: () => [vi.fn(), { isLoading: false }] as const,
}));

import { LockTradeButton } from "../../src/components/LockTradeButton";
import { normalizeLockedTradeList } from "../../src/api/tradesApi";

const LEGS = [{ action: "BUY", optionType: "CE", strike: 25000, expiry: "2026-10-27" }] as StrategyLegDto[];

function renderButton() {
  const store = configureStore({ reducer: { auth: authReducer }, preloadedState: { auth: { isAuthenticated: true, user: null, riskAcknowledged: true } } as never });
  render(<Provider store={store}><MemoryRouter><LockTradeButton symbol="NIFTY" strategy="BULL_CALL_SPREAD" legs={LEGS} /></MemoryRouter></Provider>);
}

describe("LockTradeButton against an older backend", () => {
  it("a legacy array response becomes an empty list flagged as outdated, never a crash", () => {
    const legacy = [{ id: "t1", underlyingSymbol: "NIFTY", strategy: "BULL_CALL_SPREAD", status: "ACTIVE", legs: [] }];
    const normalized = normalizeLockedTradeList(legacy);
    expect(normalized.items).toEqual([]);
    expect(normalized.serverOutdated).toBe(true);
    expect(normalizeLockedTradeList({ items: [{ id: "bad" }], total: 1, page: 1, pageSize: 25 }).items).toEqual([]);
  });

  it("renders even when the lookup data has no items", () => {
    lookup.data = {};
    renderButton();
    expect(screen.getByRole("button", { name: /Lock trade/ })).toBeInTheDocument();
  });

  it("explains a missing endpoint instead of a raw error", async () => {
    lookup.data = undefined;
    lockTrade.mockReturnValue({ unwrap: () => Promise.reject({ status: 404, message: "Route not found", code: "NOT_FOUND" }) });
    renderButton();
    await userEvent.click(screen.getByRole("button", { name: /Lock trade/ }));
    expect(await screen.findByRole("status")).toHaveTextContent("backend needs to be updated");
  });

  it("locks a single leg and a stock setup with the right request", async () => {
    lookup.data = { items: [] };
    lockTrade.mockClear();
    lockTrade.mockReturnValue({ unwrap: () => Promise.resolve({ id: "x" }) });
    const store = configureStore({ reducer: { auth: authReducer }, preloadedState: { auth: { isAuthenticated: true, user: null, riskAcknowledged: true } } as never });
    const legs = [{ action: "BUY", optionType: "CE", strike: 25000, expiry: "2026-10-27" }, { action: "SELL", optionType: "CE", strike: 25200, expiry: "2026-10-27" }] as StrategyLegDto[];
    const view = render(<Provider store={store}><MemoryRouter><LockTradeButton symbol="NIFTY" strategy="BULL_CALL_SPREAD" legs={legs} kind="LEG" legIndex={1} /></MemoryRouter></Provider>);
    await userEvent.click(screen.getByRole("button", { name: /Lock this leg/ }));
    expect(lockTrade).not.toHaveBeenCalled(); // asks first
    await userEvent.click(screen.getByRole("button", { name: "Lock only this leg" }));
    expect(lockTrade).toHaveBeenLastCalledWith({ symbol: "NIFTY", strategy: "BULL_CALL_SPREAD", kind: "LEG", legIndex: 1, lots: 1, expectedLegs: legs });
    view.unmount();
    render(<Provider store={store}><MemoryRouter><LockTradeButton symbol="TCS" strategy="CASH_EQUITY_LONG" legs={[{ action: "BUY", optionType: "EQ", strike: 0, expiry: "" }]} kind="STOCK" /></MemoryRouter></Provider>);
    await userEvent.click(screen.getByRole("button", { name: /Lock stock setup/ }));
    expect(lockTrade).toHaveBeenLastCalledWith({ symbol: "TCS", kind: "STOCK" });
  });

  it("warns that one leg is a different, riskier trade and offers the whole strategy instead", async () => {
    lookup.data = { items: [] };
    lockTrade.mockClear();
    lockTrade.mockReturnValue({ unwrap: () => Promise.resolve({ id: "x" }) });
    const store = configureStore({ reducer: { auth: authReducer }, preloadedState: { auth: { isAuthenticated: true, user: null, riskAcknowledged: true } } as never });
    const legs = [{ action: "BUY", optionType: "CE", strike: 25000, expiry: "2026-10-27" }, { action: "SELL", optionType: "CE", strike: 25200, expiry: "2026-10-27" }] as StrategyLegDto[];
    const view = render(<Provider store={store}><MemoryRouter><LockTradeButton symbol="NIFTY" strategy="BULL_CALL_SPREAD" legs={legs} kind="LEG" legIndex={0} compact /></MemoryRouter></Provider>);
    await userEvent.click(screen.getByRole("button", { name: /Lock NIFTY/ }));
    const dialog = screen.getByRole("dialog", { name: "Lock only this leg?" });
    expect(dialog).toHaveTextContent("On its own this is a Long Call - a different trade from the Bull Call Spread");
    expect(dialog).toHaveTextContent("loses value every day");
    await userEvent.click(screen.getByRole("button", { name: "Lock the whole Bull Call Spread" }));
    expect(lockTrade).toHaveBeenLastCalledWith({ symbol: "NIFTY", strategy: "BULL_CALL_SPREAD", lots: 1, expectedEntryPerUnit: undefined, expectedLegs: legs });
    view.unmount();

    render(<Provider store={store}><MemoryRouter><LockTradeButton symbol="NIFTY" strategy="BULL_CALL_SPREAD" legs={legs} kind="LEG" legIndex={1} /></MemoryRouter></Provider>);
    await userEvent.click(screen.getByRole("button", { name: /Lock this leg/ }));
    expect(screen.getByRole("dialog", { name: "Lock only this leg?" })).toHaveTextContent("the loss has no upper limit");
  });

  it("recognises a locked leg as locked", () => {
    lookup.data = { items: [{ id: "leg1", underlyingSymbol: "NIFTY", strategy: "SHORT_CALL", monitorStatus: "MONITORING", tradeState: "IDEA", legs: [{ action: "SELL", optionType: "CE", strike: 25200, expiry: "2026-10-27" }] }] };
    const store = configureStore({ reducer: { auth: authReducer }, preloadedState: { auth: { isAuthenticated: true, user: null, riskAcknowledged: true } } as never });
    const legs = [{ action: "BUY", optionType: "CE", strike: 25000, expiry: "2026-10-27" }, { action: "SELL", optionType: "CE", strike: 25200, expiry: "2026-10-27" }] as StrategyLegDto[];
    render(<Provider store={store}><MemoryRouter><LockTradeButton symbol="NIFTY" strategy="BULL_CALL_SPREAD" legs={legs} kind="LEG" legIndex={1} compact /></MemoryRouter></Provider>);
    expect(screen.getByRole("link", { name: /is locked - open it/ })).toHaveAttribute("href", "/trades/leg1");
  });
});


function LocationProbe() { return <span aria-label="Current route">{useLocation().pathname}</span>; }

it("opens the saved position immediately, without waiting for the live radar or lock list", async () => {
  lookup.data = { items: [] };
  lockTrade.mockClear();
  lockTrade.mockReturnValue({ unwrap: () => Promise.resolve({ id: "saved-position" }) });
  const store = configureStore({ reducer: { auth: authReducer }, preloadedState: { auth: { isAuthenticated: true, user: null, riskAcknowledged: true } } as never });
  render(<Provider store={store}><MemoryRouter initialEntries={["/opportunity/NIFTY/BULL_CALL_SPREAD"]}><LocationProbe /><LockTradeButton symbol="NIFTY" strategy="BULL_CALL_SPREAD" legs={LEGS} compact /></MemoryRouter></Provider>);
  await userEvent.click(screen.getByRole("button", { name: "Lock NIFTY BULL_CALL_SPREAD" }));
  expect(screen.getByLabelText("Current route")).toHaveTextContent("/trades/saved-position");
  expect(lockTrade).toHaveBeenCalledWith(expect.objectContaining({ expectedLegs: LEGS }));
});

it("shows a changed-contract error for a compact radar lock without navigating", async () => {
  lookup.data = { items: [] };
  lockTrade.mockReturnValue({ unwrap: () => Promise.reject({ status: 409, data: { message: "Contracts changed (SETUP_CHANGED). Nothing was locked." } }) });
  const store = configureStore({ reducer: { auth: authReducer }, preloadedState: { auth: { isAuthenticated: true, user: null, riskAcknowledged: true } } as never });
  render(<Provider store={store}><MemoryRouter initialEntries={["/radar"]}><LocationProbe /><LockTradeButton symbol="NIFTY" strategy="BULL_CALL_SPREAD" legs={LEGS} compact /></MemoryRouter></Provider>);
  await userEvent.click(screen.getByRole("button", { name: "Lock NIFTY BULL_CALL_SPREAD" }));
  // Plain words - the internal code is dropped - in a popup under the icon, dismissed with OK.
  expect(await screen.findByRole("status")).toHaveTextContent("Contracts changed. Nothing was locked.");
  expect(screen.getByRole("status").textContent).not.toContain("SETUP_CHANGED");
  expect(screen.getByLabelText("Current route")).toHaveTextContent("/radar");
  await userEvent.click(screen.getByRole("button", { name: "OK" }));
  expect(screen.queryByRole("status")).toBeNull();
});

it("SETUP_CHANGED with details shows viewed vs current strikes, and one tap locks the new setup", async () => {
  lookup.data = { items: [] };
  lockTrade.mockReset();
  const currentLegs = [{ action: "BUY", optionType: "CE", strike: 25050, expiry: "2026-10-27" }];
  lockTrade
    .mockReturnValueOnce({ unwrap: () => Promise.reject({ status: 409, code: "CONFLICT", message: "The contracts changed (SETUP_CHANGED).", details: { reason: "SETUP_CHANGED", viewedLegs: LEGS, currentLegs, currentEntryPerUnit: 61.5, currentScore: 83.4, retryWith: "confirmChangedContracts" } }) })
    .mockReturnValueOnce({ unwrap: () => Promise.resolve({ id: "new-setup" }) });
  const store = configureStore({ reducer: { auth: authReducer }, preloadedState: { auth: { isAuthenticated: true, user: null, riskAcknowledged: true } } as never });
  render(<Provider store={store}><MemoryRouter initialEntries={["/radar"]}><LocationProbe /><LockTradeButton symbol="NIFTY" strategy="BULL_CALL_SPREAD" legs={LEGS} entryPerUnit={60} /></MemoryRouter></Provider>);
  await userEvent.click(screen.getByRole("button", { name: /Lock trade/ }));
  const dialog = await screen.findByRole("dialog", { name: "The strikes moved" });
  expect(dialog).toHaveTextContent("BUY 25,000 CE");
  expect(dialog).toHaveTextContent("BUY 25,050 CE");
  expect(dialog).toHaveTextContent("Entry ₹61.5 per unit · score 83");
  expect(screen.getByLabelText("Current route")).toHaveTextContent("/radar");
  await userEvent.click(screen.getByRole("button", { name: "Lock the new setup" }));
  expect(lockTrade).toHaveBeenLastCalledWith(expect.objectContaining({ expectedLegs: LEGS, expectedEntryPerUnit: 60, confirmChangedContracts: true }));
  expect(screen.getByLabelText("Current route")).toHaveTextContent("/trades/new-setup");
});

it("ENTRY_MOVED says how far it moved, and the retry confirms the move instead of hiding it", async () => {
  lookup.data = { items: [] };
  lockTrade.mockReset();
  lockTrade
    .mockReturnValueOnce({ unwrap: () => Promise.reject({ status: 409, code: "CONFLICT", message: "Entry moved significantly (ENTRY_MOVED)", details: { reason: "ENTRY_MOVED", viewedEntryPerUnit: 48, currentEntryPerUnit: 65, movePercent: 35.42, retryWith: "confirmEntryMoved" } }) })
    .mockReturnValueOnce({ unwrap: () => Promise.resolve({ id: "moved" }) });
  const store = configureStore({ reducer: { auth: authReducer }, preloadedState: { auth: { isAuthenticated: true, user: null, riskAcknowledged: true } } as never });
  render(<Provider store={store}><MemoryRouter><LockTradeButton symbol="NIFTY" strategy="BULL_CALL_SPREAD" legs={LEGS} entryPerUnit={48} /></MemoryRouter></Provider>);
  await userEvent.click(screen.getByRole("button", { name: /Lock trade/ }));
  expect(await screen.findByRole("status")).toHaveTextContent("The entry moved 35% since you viewed it: ₹48 → ₹65 per unit. Nothing was locked.");
  await userEvent.click(screen.getByRole("button", { name: "Lock at the current price" }));
  expect(lockTrade).toHaveBeenLastCalledWith(expect.objectContaining({ expectedEntryPerUnit: 48, confirmEntryMoved: true }));
});

it("a Low-grade setup asks before locking, with the numbers - 'Don't lock' locks nothing", async () => {
  lookup.data = { items: [] };
  lockTrade.mockReset();
  lockTrade.mockReturnValue({ unwrap: () => Promise.resolve({ id: "weak" }) });
  const store = configureStore({ reducer: { auth: authReducer }, preloadedState: { auth: { isAuthenticated: true, user: null, riskAcknowledged: true } } as never });
  render(<Provider store={store}><MemoryRouter><LockTradeButton symbol="DRREDDY" strategy="BULL_PUT_SPREAD" legs={LEGS} weakNote="You would risk ₹22,074 to make at most ₹2,926 per lot." compact /></MemoryRouter></Provider>);
  await userEvent.click(screen.getByRole("button", { name: "Lock DRREDDY BULL_PUT_SPREAD" }));
  const dialog = screen.getByRole("dialog", { name: "This is a Low-grade setup" });
  expect(dialog).toHaveTextContent("You would risk ₹22,074 to make at most ₹2,926 per lot.");
  await userEvent.click(screen.getByRole("button", { name: "Don't lock" }));
  expect(lockTrade).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "Lock DRREDDY BULL_PUT_SPREAD" }));
  await userEvent.click(screen.getByRole("button", { name: "Lock anyway" }));
  expect(lockTrade).toHaveBeenCalledTimes(1);
});
