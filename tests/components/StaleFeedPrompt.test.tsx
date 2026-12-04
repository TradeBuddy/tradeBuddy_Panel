import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import marketReducer, { feedStatusReceived, liveAccessChanged, socketConnected, ticksReceived } from "../../src/features/market/marketSlice";
import radarReducer from "../../src/features/radar/radarSlice";
import { STALE_PROMPT_AFTER_MS, StaleFeedPrompt } from "../../src/components/StaleFeedPrompt";

// Friday 20 Nov 2026, 10:30 IST - the market is open.
const OPEN = new Date("2026-11-20T05:00:00.000Z");

function setup() {
  const store = configureStore({ reducer: { market: marketReducer, radar: radarReducer }, preloadedState: { radar: { ...radarReducer(undefined, { type: "init" }), connected: true } } });
  store.dispatch(socketConnected());
  store.dispatch(liveAccessChanged(true));
  const onReconnect = vi.fn();
  render(<Provider store={store}><StaleFeedPrompt onReconnect={onReconnect} reconnecting={false} reconnectFailed={false} /></Provider>);
  return { store, onReconnect };
}
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const prompt = () => screen.queryByRole("alertdialog", { name: "Live prices are stale" });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(OPEN);
  sessionStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe("stale prices - reconnect prompt", () => {
  it("asks to reconnect Upstox once the server's feed has been stale for a while, not on the first blip", () => {
    const { store, onReconnect } = setup();
    act(() => void store.dispatch(ticksReceived([{ instrumentKey: "NSE_INDEX|Nifty 50" } as never])));
    act(() => void store.dispatch(feedStatusReceived({ connected: true, lastTickAgoMs: 95_000, marketOpen: true, stale: true })));
    wait(10_000);
    expect(prompt()).toBeNull();
    wait(STALE_PROMPT_AFTER_MS);
    expect(prompt()).toBeInTheDocument();
    expect(screen.getByText("Upstox hasn't sent a fresh price for 2 min.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reconnect Upstox" }));
    expect(onReconnect).toHaveBeenCalled();
  });

  it("also when this browser stops getting prices; closes itself when prices flow again", () => {
    const { store } = setup();
    act(() => void store.dispatch(ticksReceived([{ instrumentKey: "a" } as never])));
    wait(25_000); // no tick since: stalled after 20s...
    wait(STALE_PROMPT_AFTER_MS + 5_000); // ...then the grace period
    expect(prompt()).toBeInTheDocument();
    act(() => void store.dispatch(ticksReceived([{ instrumentKey: "a" } as never])));
    expect(prompt()).toBeNull();
  });

  it("Not now hides it for five minutes", () => {
    const { store } = setup();
    act(() => void store.dispatch(feedStatusReceived({ connected: false, lastTickAgoMs: null, marketOpen: true, stale: true })));
    wait(STALE_PROMPT_AFTER_MS + 5_000);
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(prompt()).toBeNull();
    wait(60_000);
    expect(prompt()).toBeNull();
    wait(5 * 60_000);
    expect(prompt()).toBeInTheDocument();
  });

  it("never while the market is closed", () => {
    vi.setSystemTime(new Date("2026-11-21T05:00:00.000Z")); // Saturday
    const { store } = setup();
    act(() => void store.dispatch(feedStatusReceived({ connected: false, lastTickAgoMs: null, marketOpen: false, stale: true })));
    wait(STALE_PROMPT_AFTER_MS * 3);
    expect(prompt()).toBeNull();
  });
});
