import { describe, expect, it } from "vitest";
import reducer, {
  liveAccessChanged,
  socketConnected,
  socketDisconnected,
  ticksReceived,
} from "../../../src/features/market/marketSlice";
import type { MarketTickWire } from "../../../src/api/types";

const tick = { instrumentKey: "NSE_INDEX|Nifty 50", ltp: 24750 } as MarketTickWire;

describe("marketSlice - per-user live access", () => {
  it("starts with the access verdict unknown, not 'no'", () => {
    expect(reducer(undefined, { type: "@@init" }).entitled).toBeNull();
  });

  it("records what the server says about this user's access", () => {
    let state = reducer(undefined, liveAccessChanged(true));
    expect(state.entitled).toBe(true);

    state = reducer(state, liveAccessChanged(false));
    expect(state.entitled).toBe(false);
  });

  it("drops every held price the moment access is lost, so none linger behind the connect popup", () => {
    let state = reducer(undefined, ticksReceived([tick]));
    expect(Object.keys(state.ticksByInstrumentKey)).toHaveLength(1);

    state = reducer(state, liveAccessChanged(false));

    expect(state.ticksByInstrumentKey).toEqual({});
  });

  it("keeps prices when access is granted", () => {
    let state = reducer(undefined, ticksReceived([tick]));
    state = reducer(state, liveAccessChanged(true));
    expect(Object.keys(state.ticksByInstrumentKey)).toHaveLength(1);
  });

  it("forgets the previous verdict on a fresh socket - a new login must not inherit the last user's", () => {
    let state = reducer(undefined, liveAccessChanged(false));
    state = reducer(state, socketConnected());

    expect(state.connected).toBe(true);
    expect(state.entitled).toBeNull();
  });

  it("keeps the last verdict when the socket merely drops", () => {
    let state = reducer(undefined, liveAccessChanged(true));
    state = reducer(state, socketDisconnected());

    expect(state.connected).toBe(false);
    expect(state.entitled).toBe(true);
  });
});
