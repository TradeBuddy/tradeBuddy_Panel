import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import marketReducer from "../../src/features/market/marketSlice";
import radarReducer from "../../src/features/radar/radarSlice";
import { SocketStatus } from "../../src/components/SocketStatus";
import { reconnectDelayMs } from "../../src/utils/reconnect";
import { afterEach, beforeEach, vi } from "vitest";

function renderWith(market: Record<string, unknown>, radar: Record<string, unknown>) {
  const store = configureStore({ reducer: { market: marketReducer, radar: radarReducer } });
  const state = store.getState();
  const preloaded = configureStore({
    reducer: { market: marketReducer, radar: radarReducer },
    preloadedState: { market: { ...state.market, ...market }, radar: { ...state.radar, ...radar } } as never,
  });
  return render(<Provider store={preloaded}><SocketStatus /></Provider>);
}

describe("SocketStatus", () => {
  // Friday 11:49 IST - market open.
  const OPEN = Date.UTC(2026, 8, 25, 6, 19);
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(OPEN);
  });
  afterEach(() => vi.useRealTimers());

  it("Live only while ticks keep arriving", () => {
    renderWith({ connected: true, entitled: true, lastTickAt: OPEN - 3_000 }, { connected: true });
    expect(screen.getByRole("status")).toHaveTextContent("Live");
  });

  it("connected + entitled + market open but no ticks -> stalled, never 'Live'", () => {
    renderWith({ connected: true, entitled: true, lastTickAt: OPEN - 60_000 }, { connected: true });
    expect(screen.getByRole("status")).toHaveTextContent("No ticks for 60s");
    renderWith({ connected: true, entitled: true, lastTickAt: null }, { connected: true });
    expect(screen.getAllByRole("status")[1]).toHaveTextContent("No ticks since page load");
  });

  it("outside market hours -> market closed", () => {
    vi.setSystemTime(Date.UTC(2026, 8, 26, 6, 19)); // Saturday
    renderWith({ connected: true, entitled: true, lastTickAt: null }, { connected: true });
    expect(screen.getByRole("status")).toHaveTextContent("Market closed");
  });

  it("connected but not entitled -> live data offline (contact admin)", () => {
    renderWith({ connected: true, entitled: false }, { connected: true });
    expect(screen.getByRole("status")).toHaveTextContent(/Live data offline/);
  });

  it("either socket down -> reconnecting", () => {
    renderWith({ connected: true, entitled: true }, { connected: false });
    expect(screen.getByRole("status")).toHaveTextContent(/Reconnecting/);
  });
});

describe("reconnect backoff", () => {
  it("grows 3s -> 30s with jitter, never a hot loop", () => {
    expect(reconnectDelayMs(0)).toBeGreaterThanOrEqual(2400);
    expect(reconnectDelayMs(0)).toBeLessThanOrEqual(3600);
    expect(reconnectDelayMs(2)).toBeGreaterThanOrEqual(9600);
    for (let i = 0; i < 20; i++) expect(reconnectDelayMs(10)).toBeLessThanOrEqual(36_000);
  });
});

describe("live diagnostics verdict", () => {
  const base = { url: "ws://x", state: "open" as const, opens: 1, frames: {}, lastFrameAt: Date.now(), lastTickAt: null, ticksReceived: 0, entitled: true, lastClose: null };
  it("names where live data stops", async () => {
    const { diagnose } = await import("../../src/components/SocketStatus");
    expect(diagnose({ ...base, state: "closed", opens: 0, lastClose: { code: 1006, reason: "", at: Date.now() } }, base, true)).toMatch(/Can't open the market socket/);
    expect(diagnose({ ...base, entitled: false }, base, true)).toMatch(/central Upstox account/);
    expect(diagnose(base, base, true)).toMatch(/server has sent no prices at all/);
    expect(diagnose({ ...base, ticksReceived: 50, lastTickAt: Date.now() - 60_000 }, base, true)).toMatch(/stalled/);
    expect(diagnose({ ...base, ticksReceived: 50, lastTickAt: Date.now() }, base, true)).toBe("Everything is live.");
    expect(diagnose(base, base, false)).toMatch(/Market is closed/);
  });
});
