import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import marketReducer, { liveAccessChanged } from "../../src/features/market/marketSlice";
import type { LiveDataStatusDto } from "../../src/api/types";

// Live data comes from the central (admin) Upstox account - the gate only reads
// GET /connection/live-status and the socket's live-access frames.
const useGetLiveDataStatusQuery = vi.fn();
const refetch = vi.fn();
vi.mock("../../src/api/connectionApi", () => ({
  useGetLiveDataStatusQuery: (...args: unknown[]) => useGetLiveDataStatusQuery(...args),
}));

import { LiveDataGate } from "../../src/components/LiveDataGate";

function status(live: boolean, central: Partial<LiveDataStatusDto["central"]> = {}): LiveDataStatusDto {
  return {
    live,
    source: live ? "CENTRAL" : null,
    central: { connected: live, expired: false, connectedAt: null, tokenExpiresAt: null, ...central },
  };
}

function renderGate() {
  const store = configureStore({ reducer: { market: marketReducer } });
  render(
    <Provider store={store}>
      <LiveDataGate>
        <div data-testid="page">Live page content</div>
      </LiveDataGate>
    </Provider>
  );
  return store;
}

const popup = () => screen.queryByRole("dialog");
// The page keeps rendering behind the popup; it's "locked" when inert + hidden from assistive tech.
const pageLocked = () => screen.getByTestId("page").parentElement?.hasAttribute("inert") === true;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("LiveDataGate", () => {
  it("shows the live page for a user with no Upstox of their own while the central account is connected", () => {
    useGetLiveDataStatusQuery.mockReturnValue({ data: status(true), isLoading: false, isError: false, refetch });
    renderGate();

    expect(popup()).toBeNull();
    expect(pageLocked()).toBe(false);
  });

  it("locks the page with a 'contact your admin' notice - and no connect button - while the central account is offline", () => {
    useGetLiveDataStatusQuery.mockReturnValue({ data: status(false), isLoading: false, isError: false, refetch });
    renderGate();

    expect(screen.getByTestId("page")).toBeTruthy();
    expect(pageLocked()).toBe(true);
    expect(screen.getByRole("heading", { name: "Live data is unavailable" })).toBeTruthy();
    expect(screen.getByText(/contact your admin/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /connect upstox/i })).toBeNull();
  });

  it("says live data is paused when the central account's token has expired", () => {
    useGetLiveDataStatusQuery.mockReturnValue({ data: status(false, { expired: true }), isLoading: false, isError: false, refetch });
    renderGate();

    expect(screen.getByRole("heading", { name: "Live data is paused" })).toBeTruthy();
  });

  it("doesn't flash the popup while the status is still loading", () => {
    useGetLiveDataStatusQuery.mockReturnValue({ data: undefined, isLoading: true, isError: false, refetch });
    renderGate();

    expect(popup()).toBeNull();
  });

  it("fails open on a request error - the backend still withholds live data, so nothing leaks", () => {
    useGetLiveDataStatusQuery.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch });
    renderGate();

    expect(popup()).toBeNull();
    expect(pageLocked()).toBe(false);
  });

  it("locks the moment the websocket reports access lost, and unlocks when it's granted again", () => {
    useGetLiveDataStatusQuery.mockReturnValue({ data: status(true), isLoading: false, isError: false, refetch });
    const store = renderGate();
    expect(popup()).toBeNull();

    act(() => {
      store.dispatch(liveAccessChanged(false));
    });
    expect(popup()).toBeTruthy();
    expect(pageLocked()).toBe(true);

    act(() => {
      store.dispatch(liveAccessChanged(true));
    });
    expect(popup()).toBeNull();
    expect(pageLocked()).toBe(false);
  });

  it("re-checks the status as soon as the socket reports a change, instead of waiting for the poll", () => {
    useGetLiveDataStatusQuery.mockReturnValue({ data: status(false), isLoading: false, isError: false, refetch });
    const store = renderGate();
    expect(refetch).not.toHaveBeenCalled(); // nothing from the socket yet

    act(() => {
      store.dispatch(liveAccessChanged(true));
    });

    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
