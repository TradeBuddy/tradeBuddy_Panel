import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import marketReducer, { liveAccessChanged } from "../../src/features/market/marketSlice";
import type { BrokerConnectionDto } from "../../src/api/types";

// The gate only cares about the status query's result and the login-url
// trigger, not real network calls.
const useGetConnectionStatusQuery = vi.fn();
const fetchLoginUrl = vi.fn();
const refetch = vi.fn();
vi.mock("../../src/api/connectionApi", () => ({
  useGetConnectionStatusQuery: (...args: unknown[]) => useGetConnectionStatusQuery(...args),
  useLazyGetLoginUrlQuery: () => [fetchLoginUrl, { isFetching: false, isError: false }],
}));

import { LiveDataGate } from "../../src/components/LiveDataGate";

function connection(overrides: Partial<BrokerConnectionDto> = {}): BrokerConnectionDto {
  return {
    id: "c1",
    broker: "UPSTOX",
    status: "CONNECTED",
    connectedAt: "2026-09-21T03:00:00.000Z",
    tokenExpiresAt: null,
    ...overrides,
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
  it("shows the live page normally, with no popup, for a connected user", () => {
    useGetConnectionStatusQuery.mockReturnValue({ data: connection(), error: undefined, isLoading: false, refetch });
    renderGate();

    expect(popup()).toBeNull();
    expect(pageLocked()).toBe(false);
  });

  it("keeps the page rendered but blurred/inert behind a Connect popup when the user never connected (404)", () => {
    useGetConnectionStatusQuery.mockReturnValue({ data: undefined, error: { status: 404 }, isLoading: false, refetch });
    renderGate();

    expect(screen.getByTestId("page")).toBeTruthy();
    expect(pageLocked()).toBe(true);
    expect(popup()).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Connect your Upstox account" })).toBeTruthy();
  });

  it("shows the popup again after the user has disconnected", () => {
    useGetConnectionStatusQuery.mockReturnValue({ data: connection({ status: "DISCONNECTED" }), error: undefined, isLoading: false, refetch });
    renderGate();

    expect(popup()).toBeTruthy();
    expect(pageLocked()).toBe(true);
  });

  it.each([
    ["status is EXPIRED", { status: "EXPIRED" as const }],
    ["the token expiry has passed", { tokenExpiresAt: "2020-01-01T00:00:00.000Z" }],
  ])("asks to reconnect (not connect) when %s", (_label, overrides) => {
    useGetConnectionStatusQuery.mockReturnValue({ data: connection(overrides), error: undefined, isLoading: false, refetch });
    renderGate();

    expect(screen.getByRole("heading", { name: "Reconnect your Upstox account" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reconnect Upstox" })).toBeTruthy();
  });

  it("doesn't flash the popup while the connection status is still loading", () => {
    useGetConnectionStatusQuery.mockReturnValue({ data: undefined, error: undefined, isLoading: true, refetch });
    renderGate();

    expect(popup()).toBeNull();
  });

  it("fails open on a non-404 error - the backend still withholds live data, so nothing leaks", () => {
    useGetConnectionStatusQuery.mockReturnValue({ data: undefined, error: { status: 500 }, isLoading: false, refetch });
    renderGate();

    expect(popup()).toBeNull();
    expect(pageLocked()).toBe(false);
  });

  it("locks the moment the websocket reports access lost, and unlocks when it's granted again", () => {
    useGetConnectionStatusQuery.mockReturnValue({ data: connection(), error: undefined, isLoading: false, refetch });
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

  it("re-checks the connection status as soon as the socket reports a change, instead of waiting for the poll", () => {
    useGetConnectionStatusQuery.mockReturnValue({ data: connection({ status: "EXPIRED" }), error: undefined, isLoading: false, refetch });
    const store = renderGate();
    expect(refetch).not.toHaveBeenCalled(); // nothing from the socket yet

    act(() => {
      store.dispatch(liveAccessChanged(true));
    });

    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("starts the Upstox login when Connect is clicked", async () => {
    useGetConnectionStatusQuery.mockReturnValue({ data: undefined, error: { status: 404 }, isLoading: false, refetch });
    fetchLoginUrl.mockResolvedValue({ data: undefined }); // no URL -> no redirect in jsdom
    renderGate();

    await userEvent.click(screen.getByRole("button", { name: "Connect Upstox" }));

    expect(fetchLoginUrl).toHaveBeenCalledTimes(1);
  });
});
