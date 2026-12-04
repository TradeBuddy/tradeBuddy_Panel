import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore, type Middleware, type UnknownAction } from "@reduxjs/toolkit";
import { baseApi } from "../../../src/api/baseApi";
import authReducer from "../../../src/features/auth/authSlice";
import marketReducer from "../../../src/features/market/marketSlice";
import radarReducer from "../../../src/features/radar/radarSlice";
import notificationsReducer from "../../../src/features/notifications/notificationsSlice";
import { useRadarSocket } from "../../../src/features/radar/useRadarSocket";

class FakeSocket {
  static instances: FakeSocket[] = [];
  static OPEN = 1;
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: ((event: { code: number; reason: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public url: string) {
    FakeSocket.instances.push(this);
  }
  send = vi.fn();
  close = vi.fn(() => {
    this.readyState = 3;
    this.onclose?.({ code: 1000, reason: "" });
  });
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  receive(payload: unknown) {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }
}

const actions: string[] = [];
const recorder: Middleware = () => (next) => (action) => {
  actions.push((action as UnknownAction).type);
  return next(action);
};

function Harness() {
  useRadarSocket();
  return null;
}

function setup() {
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer, auth: authReducer, market: marketReducer, radar: radarReducer, notifications: notificationsReducer },
    preloadedState: { auth: { isAuthenticated: true, user: null, riskAcknowledged: true } } as never,
    middleware: (getDefault) => getDefault().concat(baseApi.middleware, recorder),
  });
  render(<Provider store={store}><Harness /></Provider>);
  return store;
}

const ALERT = {
  id: "t1:STOP_HIT:1", tradeId: "t1", rule: "STOP_HIT", severity: "HIGH", underlyingSymbol: "NIFTY", strategy: "BULL_CALL_SPREAD", title: "risk limit reached", message: "m",
  previousState: "MONITORING", newState: "REVIEW_REQUIRED", reasons: [], values: {}, strategyValue: null, pnl: null, pnlKind: null, dataTimestamp: null, suggestedAction: "review",
  createdAt: new Date().toISOString(), deliveredAt: null, readAt: null, acknowledgedAt: null, dismissedAt: null, snoozedUntil: null, link: "/trades/t1", tradeState: "ENTERED",
};

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("tradebuddy_token", "token");
  FakeSocket.instances = [];
  actions.length = 0;
  vi.stubGlobal("WebSocket", FakeSocket);
});
afterEach(() => vi.unstubAllGlobals());

describe("useRadarSocket - locked-trade alerts", () => {
  it("a trade-alert frame becomes a popup and refreshes the trade lists", () => {
    const store = setup();
    const socket = FakeSocket.instances[0];
    act(() => socket.open());
    actions.length = 0;
    act(() => socket.receive({ type: "trade-alert", data: ALERT }));
    expect(store.getState().notifications.toasts.map((t) => t.id)).toEqual(["t1:STOP_HIT:1"]);
    expect(actions).toContain(`${baseApi.reducerPath}/invalidateTags`);
  });

  it("every (re)connect re-syncs persisted alerts missed while offline", () => {
    setup();
    act(() => FakeSocket.instances[0].open());
    expect(actions).toContain(`${baseApi.reducerPath}/invalidateTags`);
  });
});
