import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { MemoryRouter } from "react-router-dom";
import authReducer from "../../src/features/auth/authSlice";
import radarReducer, { radarAlertReceived } from "../../src/features/radar/radarSlice";
import localSettingsReducer from "../../src/features/settings/localSettingsSlice";

const selection = { mode: "CUSTOM", instrumentKeys: ["k-tcs"], symbols: ["TCS"], updatedAt: "2026-11-20T05:00:00.000Z" };
vi.mock("../../src/api/radarApi", () => ({
  // Auto-trade signals panel (Radar page): not under test here - render nothing.
  useGetAutoSignalsQuery: () => ({ data: undefined, isLoading: false, isError: true }),
  useGetRadarAlertsQuery: () => ({ data: undefined }),
  useGetRadarSelectionQuery: () => ({ data: selection, isLoading: false, isError: false }),
  useSaveRadarSelectionMutation: () => [vi.fn(), { isLoading: false, isError: false }] as const,
}));
vi.mock("../../src/api/tradeAlertsApi", () => ({
  useGetTradeAlertsQuery: () => ({ data: { items: [], total: 0 }, isLoading: false, isError: false }),
  useMarkAllTradeAlertsReadMutation: () => [vi.fn(), { isLoading: false }] as const,
}));
const { AlertsPage } = await import("../../src/pages/AlertsPage");

const alert = (id: string, underlyingSymbol: string, type = "STATE_CHANGE") =>
  ({ id, type, underlyingSymbol, strategy: "BULL_PUT_SPREAD", previousState: "WATCH", newState: "READY", message: `${underlyingSymbol} alert`, timestamp: new Date().toISOString() }) as never;

describe("Alerts page - market radar alerts", () => {
  it("lists alerts for your stocks and market-wide ones - not those of stocks you've since deselected", () => {
    const store = configureStore({ reducer: { auth: authReducer, radar: radarReducer, localSettings: localSettingsReducer }, preloadedState: { auth: { isAuthenticated: true, user: null } as never } });
    for (const item of [alert("a1", "TCS"), alert("a2", "INFY"), alert("a3", "MARKET", "EVENT_ALERT")]) store.dispatch(radarAlertReceived(item));
    render(<Provider store={store}><MemoryRouter><AlertsPage /></MemoryRouter></Provider>);
    // The list itself: your stocks and market-wide alerts, not a stock you've deselected.
    const feed = within(screen.getByRole("region", { name: "Market radar alerts" }));
    expect(feed.getByText("TCS alert")).toBeInTheDocument();
    expect(feed.getByText("MARKET alert")).toBeInTheDocument();
    expect(screen.queryByText("INFY alert")).not.toBeInTheDocument();
    // A Ready alert is also highlighted once at the top as a shortcut to the list (on purpose - not a duplicate row).
    expect(screen.getAllByText("TCS alert")).toHaveLength(2);
  });
});
