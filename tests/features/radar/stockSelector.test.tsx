import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { MemoryRouter } from "react-router-dom";
import authReducer from "../../../src/features/auth/authSlice";
import type { RadarSelectionDto, RadarUniverseItemDto } from "../../../src/api/types";

const { state, save } = vi.hoisted(() => {
  const state = {
    selection: { mode: "ALL", instrumentKeys: [], symbols: [], updatedAt: null } as RadarSelectionDto,
    universe: [] as RadarUniverseItemDto[],
    saveFails: false,
  };
  // Like the real optimistic update: a successful save becomes the saved selection.
  const save = vi.fn((next: Pick<RadarSelectionDto, "mode" | "instrumentKeys">) => ({
    unwrap: () => {
      if (state.saveFails) return Promise.reject(new Error("nope"));
      state.selection = { ...state.selection, ...next };
      return Promise.resolve(state.selection);
    },
  }));
  return { state, save };
});
vi.mock("../../../src/api/radarApi", () => ({
  // Auto-trade signals panel (Radar page): not under test here - render nothing.
  useGetAutoSignalsQuery: () => ({ data: undefined, isLoading: false, isError: true }),
  useGetRadarSelectionQuery: () => ({ data: state.selection, isLoading: false, isError: false }),
  useGetRadarUniverseQuery: () => ({ data: state.universe, isLoading: false, isError: false, refetch: vi.fn() }),
  useSaveRadarSelectionMutation: () => [save, { isLoading: false, isError: false }] as const,
}));

import { RadarScopeSummary, RadarStocksSettings } from "../../../src/features/radar/StockSelector";

const universe: RadarUniverseItemDto[] = [
  { instrumentKey: "k-nifty", symbol: "NIFTY", name: "Nifty 50", kind: "INDEX" },
  { instrumentKey: "k-rel", symbol: "RELIANCE", name: "Reliance Industries", kind: "STOCK" },
  { instrumentKey: "k-tcs", symbol: "TCS", name: "Tata Consultancy Services", kind: "STOCK" },
  { instrumentKey: "k-infy", symbol: "INFY", name: "Infosys", kind: "STOCK" },
];
const custom = (keys: string[], symbols: string[] = []): RadarSelectionDto => ({ mode: "CUSTOM", instrumentKeys: keys, symbols, updatedAt: "2026-11-19T10:00:00.000Z" });

function renderSettings() {
  const store = configureStore({ reducer: { auth: authReducer }, preloadedState: { auth: { isAuthenticated: true, user: null, token: "t" } as never } });
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <RadarStocksSettings />
      </MemoryRouter>
    </Provider>
  );
}
const tiles = () => within(screen.getByRole("list", { name: "Stocks" })).queryAllByRole("button").map((tile) => tile.querySelector("strong")!.textContent);
const saveButton = () => screen.getByRole("button", { name: "Save stock selection" });

beforeEach(() => {
  state.selection = { mode: "ALL", instrumentKeys: [], symbols: [], updatedAt: null };
  state.universe = universe;
  state.saveFails = false;
  save.mockClear();
});

describe("Configurations - stocks on your Radar", () => {
  it("defaults to all tracked stocks, with no picker and nothing to save", () => {
    renderSettings();
    expect(screen.getByRole("radio", { name: /All tracked stocks \(4\)/ })).toHaveAttribute("aria-checked", "true");
    expect(screen.queryByRole("list", { name: "Stocks" })).not.toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
    expect(screen.getByText("Your Radar shows every tracked stock.")).toBeInTheDocument();
  });

  it("picking stocks: search, tick, and save only on Save", async () => {
    renderSettings();
    await userEvent.click(screen.getByRole("radio", { name: /Only stocks I pick/ }));
    expect(tiles()).toEqual(["NIFTY", "RELIANCE", "TCS", "INFY"]);
    // Nothing picked yet - can't save an empty Radar.
    expect(screen.getByText("Pick at least one stock, or choose All tracked stocks.")).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();

    await userEvent.type(screen.getByRole("textbox", { name: "Search stocks" }), "infos");
    await new Promise((resolve) => setTimeout(resolve, 250)); // debounced
    expect(tiles()).toEqual(["INFY"]);
    await userEvent.click(screen.getByRole("button", { name: /INFY/ }));
    await userEvent.clear(screen.getByRole("textbox", { name: "Search stocks" }));
    await new Promise((resolve) => setTimeout(resolve, 250));
    await userEvent.click(screen.getByRole("button", { name: /TCS/ }));
    expect(save).not.toHaveBeenCalled();

    await userEvent.click(saveButton());
    expect(save).toHaveBeenCalledWith({ mode: "CUSTOM", instrumentKeys: ["k-infy", "k-tcs"] });
    expect(await screen.findByText(/Stock selection saved/)).toBeInTheDocument();
  });

  it("tabs narrow the grid; Select shown picks just those", async () => {
    renderSettings();
    await userEvent.click(screen.getByRole("radio", { name: /Only stocks I pick/ }));
    await userEvent.click(screen.getByRole("tab", { name: /Indices/ }));
    expect(tiles()).toEqual(["NIFTY"]);
    await userEvent.click(screen.getByRole("button", { name: "Select shown" }));
    await userEvent.click(screen.getByRole("tab", { name: /Picked/ }));
    expect(tiles()).toEqual(["NIFTY"]);
    // Unticking on the Picked tab keeps the row there until you leave the tab.
    await userEvent.click(screen.getByRole("button", { name: /NIFTY/ }));
    expect(tiles()).toEqual(["NIFTY"]);
    expect(screen.getByRole("button", { name: /NIFTY/ })).toHaveAttribute("aria-pressed", "false");
  });

  it("starts from the saved picks; Discard puts them back; switching to All saves ALL", async () => {
    state.selection = custom(["k-rel"], ["RELIANCE"]);
    renderSettings();
    expect(screen.getByRole("button", { name: /RELIANCE/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Your Radar shows 1 picked stock.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /TCS/ }));
    await userEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.getByRole("button", { name: /TCS/ })).toHaveAttribute("aria-pressed", "false");
    expect(saveButton()).toBeDisabled();

    await userEvent.click(screen.getByRole("radio", { name: /All tracked stocks/ }));
    await userEvent.click(saveButton());
    expect(save).toHaveBeenCalledWith({ mode: "ALL", instrumentKeys: [] });
  });

  it("a failed save says so", async () => {
    state.saveFails = true;
    renderSettings();
    await userEvent.click(screen.getByRole("radio", { name: /Only stocks I pick/ }));
    await userEvent.click(screen.getByRole("button", { name: /RELIANCE/ }));
    await userEvent.click(saveButton());
    expect(await screen.findByText(/Couldn't save your stock selection/)).toBeInTheDocument();
  });
});

describe("Radar scope summary", () => {
  const renderSummary = (selection: RadarSelectionDto) => render(<MemoryRouter><RadarScopeSummary selection={selection} loading={false} /></MemoryRouter>);

  it("all stocks, with a link to Configurations", () => {
    renderSummary({ mode: "ALL", instrumentKeys: [], symbols: [], updatedAt: null });
    expect(screen.getByText("All tracked stocks")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Change in Configurations/ })).toHaveAttribute("href", "/preferences#radar-stocks");
  });

  it("names the first few picked stocks and counts the rest", () => {
    const symbols = ["TCS", "INFY", "RELIANCE", "SBIN", "ITC", "LT", "HDFCBANK", "AXISBANK"];
    renderSummary(custom(symbols.map((s) => `k-${s}`), symbols));
    expect(screen.getByText("8 selected stocks")).toBeInTheDocument();
    expect(screen.getByText("AXISBANK, HDFCBANK, INFY, ITC, LT, RELIANCE +2 more")).toBeInTheDocument();
  });
});
