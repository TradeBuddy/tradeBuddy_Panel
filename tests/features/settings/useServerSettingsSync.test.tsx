import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import authReducer from "../../../src/features/auth/authSlice";
import localSettingsReducer from "../../../src/features/settings/localSettingsSlice";

const saved = { preferredMarkets: ["NIFTY", "BANKNIFTY", "FINNIFTY", "SENSEX"], minConfidence: 55, maxRisk: "CONSERVATIVE", notifications: { readyOpportunity: false, statusChanged: true, confidenceDropped: true, highEventRisk: false } };
vi.mock("../../../src/api/opportunityApi", () => ({ useGetPreferencesQuery: () => ({ data: saved }) }));
const { useServerSettingsSync } = await import("../../../src/features/settings/useServerSettingsSync");

function Probe() {
  useServerSettingsSync();
  return null;
}

describe("saved Configurations reach every browser", () => {
  it("replaces this browser's stale copy as soon as the account's preferences load - on any page", () => {
    const store = configureStore({ reducer: { auth: authReducer, localSettings: localSettingsReducer }, preloadedState: { auth: { isAuthenticated: true, user: null } as never } });
    render(<Provider store={store}><Probe /></Provider>);
    expect(store.getState().localSettings).toEqual({ preferredMarkets: ["NIFTY", "BANKNIFTY", "FINNIFTY", "SENSEX"], minConfidence: 55, maxRisk: "LOW", notifications: saved.notifications });
  });
});
