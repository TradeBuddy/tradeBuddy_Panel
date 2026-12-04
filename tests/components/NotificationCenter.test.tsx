import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import notificationsReducer, { tradeAlertReceived } from "../../src/features/notifications/notificationsSlice";
import authReducer from "../../src/features/auth/authSlice";
import radarReducer, { radarAlertReceived, radarSummaryReceived } from "../../src/features/radar/radarSlice";
import localSettingsReducer from "../../src/features/settings/localSettingsSlice";
import type { RadarSummaryDto } from "../../src/api/types";
import type { TradeAlertDto } from "../../src/api/types";

const ack = vi.fn();
const snooze = vi.fn();
vi.mock("../../src/api/tradeAlertsApi", () => ({
  useGetTradeAlertsQuery: () => ({ data: { items: [], unread: 0, total: 0, page: 1, pageSize: 50 } }),
  useGetTradeAlertPrefsQuery: () => ({ data: undefined }),
  useAcknowledgeTradeAlertMutation: () => [ack, { isLoading: false, isError: false }] as const,
  useDismissTradeAlertMutation: () => [vi.fn(), { isLoading: false, isError: false }] as const,
  useSnoozeTradeAlertMutation: () => [snooze, { isLoading: false, isError: false }] as const,
  useMarkTradeAlertReadMutation: () => [vi.fn()] as const,
}));

const playAlertSound = vi.fn();
vi.mock("../../src/features/notifications/attention", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../src/features/notifications/attention")>()),
  playAlertSound: (...args: unknown[]) => playAlertSound(...args),
}));

import { NotificationCenter } from "../../src/components/NotificationCenter";

function alert(overrides: Partial<TradeAlertDto> = {}): TradeAlertDto {
  return {
    id: "t1:STOP_HIT:1", tradeId: "t1", rule: "STOP_HIT", severity: "HIGH", underlyingSymbol: "NIFTY", strategy: "BULL_CALL_SPREAD",
    title: "NIFTY Bull Call Spread: risk limit reached", message: "The simulated P&L is -₹2,625.", previousState: "MONITORING", newState: "REVIEW_REQUIRED",
    reasons: [], values: {}, strategyValue: 30, pnl: -2625, pnlKind: "SIMULATED", dataTimestamp: new Date().toISOString(), suggestedAction: "Review now.",
    createdAt: new Date().toISOString(), deliveredAt: null, readAt: null, acknowledgedAt: null, dismissedAt: null, snoozedUntil: null, link: "/trades/t1",
    // Popups are for positions you bought.
    tradeState: "ENTERED", pnlKind: "ESTIMATED",
    ...overrides,
  };
}

function renderShell(path: string) {
  const store = configureStore({ reducer: { notifications: notificationsReducer, auth: authReducer }, preloadedState: { auth: { isAuthenticated: true, user: null } as never } });
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <NotificationCenter />
        <Routes>
          <Route path="/preferences" element={<div><h1>Settings</h1><Link to="/radar">to radar</Link></div>} />
          <Route path="/radar" element={<h1>Radar</h1>} />
          <Route path="/trades/:id" element={<h1>Trade page</h1>} />
        </Routes>
      </MemoryRouter>
    </Provider>
  );
  return store;
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

describe("NotificationCenter - market closed", () => {
  it("shows no trade popup once the server says the market is closed, and drops the session's leftovers", () => {
    const store = configureStore({ reducer: { notifications: notificationsReducer, auth: authReducer, radar: radarReducer }, preloadedState: { auth: { isAuthenticated: true, user: null } as never } });
    render(<Provider store={store}><MemoryRouter><NotificationCenter /></MemoryRouter></Provider>);
    act(() => {
      store.dispatch(tradeAlertReceived({ alert: alert() }));
    });
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    act(() => {
      store.dispatch(radarSummaryReceived({ isMarketOpen: false, topOpportunities: [], lastRecalculated: new Date().toISOString() } as unknown as RadarSummaryDto));
    });
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(store.getState().notifications.toasts).toHaveLength(0);
  });
});

describe("NotificationCenter", () => {
  it("pops a live alert on whatever page the user is on, and it survives navigation", async () => {
    const store = renderShell("/preferences");
    act(() => {
      store.dispatch(tradeAlertReceived({ alert: alert() }));
    });
    expect(screen.getByRole("alertdialog")).toHaveTextContent("risk limit reached");
    expect(screen.getByText("Estimated P&L at alert (bid/ask)")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: "to radar" }));
    expect(screen.getByRole("heading", { name: "Radar" })).toBeInTheDocument();
    expect(screen.getByRole("alertdialog")).toHaveTextContent("risk limit reached");
  });

  it("Review position goes to the locked trade; Acknowledge is a server call", async () => {
    ack.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    const store = renderShell("/radar");
    act(() => {
      store.dispatch(tradeAlertReceived({ alert: alert() }));
    });
    expect(screen.getByRole("link", { name: "Review position" })).toHaveAttribute("href", "/trades/t1");
    await userEvent.click(screen.getByRole("button", { name: "Acknowledge" }));
    expect(ack).toHaveBeenCalledWith("t1:STOP_HIT:1");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("snooze asks the server for 15 minutes", async () => {
    snooze.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    const store = renderShell("/radar");
    act(() => {
      store.dispatch(tradeAlertReceived({ alert: alert() }));
    });
    await userEvent.click(screen.getByRole("button", { name: "Snooze 15m" }));
    expect(snooze).toHaveBeenCalledWith({ id: "t1:STOP_HIT:1", minutes: 15 });
  });

  it("closes the popup when navigating to review the position", async () => {
    const store = renderShell("/radar");
    act(() => { store.dispatch(tradeAlertReceived({ alert: alert() })); });
    await userEvent.click(screen.getByRole("link", { name: "Review position" }));
    expect(screen.getByRole("heading", { name: "Trade page" })).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("keeps keyboard focus inside the popup and restores it on close", async () => {
    const store = renderShell("/preferences");
    const opener = screen.getByRole("link", { name: "to radar" });
    opener.focus();
    act(() => { store.dispatch(tradeAlertReceived({ alert: alert() })); });
    expect(document.body.style.overflow).toBe("hidden");
    await userEvent.tab({ shift: true });
    expect(screen.getByRole("button", { name: "Dismiss" })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Close" })).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(opener).toHaveFocus();
    expect(document.body.style.overflow).toBe("");
  });

  it("does not pop the same alert twice", () => {
    const store = renderShell("/radar");
    act(() => {
      store.dispatch(tradeAlertReceived({ alert: alert() }));
      store.dispatch(tradeAlertReceived({ alert: alert() }));
    });
    expect(screen.getAllByRole("alertdialog")).toHaveLength(1);
  });

  it("a critical alert opens a dialog that must be answered; Esc keeps it unread", async () => {
    const store = renderShell("/radar");
    act(() => {
      store.dispatch(tradeAlertReceived({ alert: alert({ id: "t1:STOP_HIT:2", severity: "CRITICAL", title: "Risk limit reached on an entered position" }) }));
      store.dispatch(tradeAlertReceived({ alert: alert({ id: "t2:PROFIT_TARGET:1", severity: "WARNING", title: "Profit target reached" }) }));
    });
    const dialog = screen.getByRole("alertdialog", { name: "Critical trade alert" });
    expect(dialog).toHaveTextContent("Risk limit reached on an entered position");
    expect(dialog).toHaveTextContent("Critical - action needed");
    expect(screen.getByRole("button", { name: "Close" })).toHaveFocus();
    expect(screen.queryByText("Profit target reached")).not.toBeInTheDocument();
    expect(screen.getByText(/2 alerts to review/)).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Profit target reached");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe("");
    expect(ack).not.toHaveBeenCalled();
  });
});

describe("NotificationCenter - sound", () => {
  it("plays the urgent sound once for a popup, a notice for an Alerts-only alert, nothing for a redelivery", () => {
    const store = renderShell("/radar");
    expect(playAlertSound).not.toHaveBeenCalled();
    act(() => {
      store.dispatch(tradeAlertReceived({ alert: alert() }));
    });
    act(() => {
      store.dispatch(tradeAlertReceived({ alert: alert() }));
    });
    act(() => {
      store.dispatch(tradeAlertReceived({ alert: alert({ id: "w1:TARGET:1", severity: "WARNING", tradeState: "WATCHING" as never }) }));
    });
    expect(playAlertSound.mock.calls.map((call) => call[0])).toEqual(["urgent", "notice"]);
  });
});

describe("NotificationCenter - radar alert sound", () => {
  const radarAlert = (o: Record<string, unknown> = {}) => ({ id: `r${Math.random()}`, type: "STATE_CHANGE", underlyingSymbol: "TCS", strategy: "BULL_PUT_SPREAD", previousState: "WATCH", newState: "READY", message: "TCS is ready", timestamp: new Date().toISOString(), ...o }) as never;

  it("rings the notice tone for a setup turning Ready (on by default in Configurations), not for status shuffles or old history", () => {
    const store = configureStore({ reducer: { notifications: notificationsReducer, auth: authReducer, radar: radarReducer, localSettings: localSettingsReducer }, preloadedState: { auth: { isAuthenticated: true, user: null } as never } });
    render(<Provider store={store}><MemoryRouter><NotificationCenter /></MemoryRouter></Provider>);
    act(() => void store.dispatch(radarAlertReceived(radarAlert({ newState: "WATCH" }))));
    act(() => void store.dispatch(radarAlertReceived(radarAlert({ timestamp: new Date(Date.now() - 10 * 60_000).toISOString() }))));
    expect(playAlertSound).not.toHaveBeenCalled();
    act(() => void store.dispatch(radarAlertReceived(radarAlert())));
    expect(playAlertSound.mock.calls.map((call) => call[0])).toEqual(["notice"]);
  });
});
