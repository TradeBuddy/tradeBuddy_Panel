import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import authReducer from "../../src/features/auth/authSlice";

const { lookup } = vi.hoisted(() => ({ lookup: { items: [] as unknown[] } }));
vi.mock("../../src/api/tradesApi", () => ({
  LOCKED_LOOKUP_ARGS: { filter: "ALL", pageSize: 100 },
  useGetLockedTradesQuery: () => ({ data: { items: lookup.items, total: lookup.items.length } }),
}));

import { AttentionBar } from "../../src/components/AttentionBar";

const trade = (id: string, symbol: string, monitorStatus: string, pendingSeverity: string | null = null, extra: Record<string, unknown> = {}) => ({ id, underlyingSymbol: symbol, strategy: "BEAR_PUT_SPREAD", monitorStatus, pendingSeverity, tradeState: "IDEA", dataStale: false, ...extra });

function renderAt(path: string) {
  const store = configureStore({ reducer: { auth: authReducer }, preloadedState: { auth: { isAuthenticated: true, user: null, riskAcknowledged: true } } as never });
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <AttentionBar />
        <Routes>
          <Route path="/radar" element={<Link to="/preferences">go to settings</Link>} />
          <Route path="/preferences" element={<h1>Settings</h1>} />
          <Route path="/trades" element={<h1>Trades</h1>} />
        </Routes>
      </MemoryRouter>
    </Provider>
  );
}

beforeEach(() => {
  localStorage.clear();
  lookup.items = [];
});

describe("AttentionBar", () => {
  it("is not shown when nothing needs the user", () => {
    lookup.items = [trade("t1", "NIFTY", "MONITORING"), trade("t2", "TCS", "IMPROVING")];
    renderAt("/radar");
    expect(screen.queryByRole("status", { name: "Locked trades needing attention" })).not.toBeInTheDocument();
  });

  it("lists what needs attention, most urgent first, on every page", async () => {
    lookup.items = [trade("t1", "NIFTY", "PROFIT_TARGET_REACHED"), trade("t2", "ADANIENT", "REVIEW_REQUIRED"), trade("t3", "TCS", "MONITORING", "HIGH")];
    renderAt("/radar");
    const bar = screen.getByRole("status", { name: "Locked trades needing attention" });
    expect(bar).toHaveTextContent("3 locked trades need your attention");
    const chips = screen.getAllByRole("link").filter((link) => link.getAttribute("href")?.startsWith("/trades/"));
    expect(chips.map((chip) => chip.getAttribute("href"))).toEqual(["/trades/t2", "/trades/t1", "/trades/t3"]);
    expect(chips[0]).toHaveTextContent("review now");
    await userEvent.click(screen.getByRole("link", { name: "go to settings" }));
    expect(screen.getByRole("heading", { name: "Settings" })).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Locked trades needing attention" })).toBeInTheDocument();
  });

  it("advisory reads and stale prices on an idea stay on the trade, not in the bar", () => {
    lookup.items = [trade("t1", "NIFTY", "WEAKENING"), trade("t2", "TCS", "EXPIRY_APPROACHING"), trade("t3", "INFY", "DATA_STALE", null, { dataStale: true }), trade("t4", "SBIN", "MONITORING", "WARNING")];
    renderAt("/radar");
    expect(screen.queryByRole("status", { name: "Locked trades needing attention" })).not.toBeInTheDocument();
  });

  it("stale prices on an entered position do need attention", () => {
    lookup.items = [trade("t1", "NIFTY", "DATA_STALE", null, { dataStale: true, tradeState: "ENTERED" })];
    renderAt("/radar");
    expect(screen.getByRole("status", { name: "Locked trades needing attention" })).toHaveTextContent("1 locked trade needs your attention");
  });

  it("dismiss hides it only until something changes", async () => {
    lookup.items = [trade("t1", "NIFTY", "PROFIT_TARGET_REACHED")];
    const view = renderAt("/radar");
    await userEvent.click(screen.getByRole("button", { name: "Hide until something changes" }));
    expect(screen.queryByRole("status", { name: "Locked trades needing attention" })).not.toBeInTheDocument();
    // Same situation on the next visit: still hidden.
    view.unmount();
    const again = renderAt("/radar");
    expect(screen.queryByRole("status", { name: "Locked trades needing attention" })).not.toBeInTheDocument();
    // A new problem brings it back.
    again.unmount();
    lookup.items = [trade("t1", "NIFTY", "PROFIT_TARGET_REACHED"), trade("t2", "TCS", "REVIEW_REQUIRED")];
    renderAt("/radar");
    expect(screen.getByRole("status", { name: "Locked trades needing attention" })).toHaveTextContent("2 locked trades");
  });
});
