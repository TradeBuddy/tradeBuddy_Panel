import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { MemoryRouter } from "react-router-dom";
import authReducer from "../../src/features/auth/authSlice";

const { lookup } = vi.hoisted(() => ({ lookup: { data: undefined as unknown } }));
vi.mock("../../src/api/tradesApi", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useGetLockedTradesQuery: () => ({ data: lookup.data }),
}));

import { HeldPositionNotice } from "../../src/components/HeldPositionNotice";

const trade = (overrides: object) => ({ id: "t1", underlyingSymbol: "BAJAJ-AUTO", strategy: "BEAR_PUT_SPREAD", lockKind: "STRATEGY", tradeState: "ENTERED", monitorStatus: "REVIEW_REQUIRED", paused: false, recommendation: "EXIT", current: null, ...overrides });

function renderNotice(symbol: string) {
  const store = configureStore({ reducer: { auth: authReducer }, preloadedState: { auth: { isAuthenticated: true, user: null, riskAcknowledged: true } } as never });
  return render(<Provider store={store}><MemoryRouter><HeldPositionNotice symbol={symbol} /></MemoryRouter></Provider>);
}

describe("HeldPositionNotice", () => {
  it("next to 'no suitable strategy', points at the position already held and what its plan says", () => {
    lookup.data = { items: [trade({}), trade({ id: "old", monitorStatus: "CLOSED" }), trade({ id: "n1", underlyingSymbol: "NIFTY" })] };
    renderNotice("BAJAJ-AUTO");
    const note = screen.getByRole("note", { name: "Your BAJAJ-AUTO positions" });
    expect(note).toHaveTextContent("You already have a trade on BAJAJ-AUTO");
    expect(note).toHaveTextContent("is about opening a new trade");
    expect(screen.getByRole("link", { name: "Bear Put Spread" })).toHaveAttribute("href", "/trades/t1");
    expect(note).toHaveTextContent("Exit - the plan says close");
    expect(screen.queryByRole("link", { name: /old/ })).not.toBeInTheDocument();
  });

  it("shows nothing when nothing is held on that underlying", () => {
    lookup.data = { items: [trade({ underlyingSymbol: "NIFTY" })] };
    const { container } = renderNotice("BAJAJ-AUTO");
    expect(container).toBeEmptyDOMElement();
  });
});
