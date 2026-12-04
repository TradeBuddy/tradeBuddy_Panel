import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { configureStore } from "@reduxjs/toolkit";
import marketReducer from "../../src/features/market/marketSlice";
import type { MarketSnapshotDto, OptionChainRowDto, OptionLegDto, PeerGroupDto } from "../../src/api/types";

const leg = (strike: number, type: "CE" | "PE", oi: number): OptionLegDto =>
  ({
    instrumentKey: `NSE_FO|${strike}${type}`, symbol: `X${strike}${type}`, ltp: 10, bid: 9.9, ask: 10.1, bidQty: 100, askQty: 100, volume: 500, oi, changeInOi: 10,
    iv: 0.15, delta: 0.5, gamma: 0.01, theta: -1, vega: 2, rho: 0.1, dayOpen: null, dayHigh: null, dayLow: null, dayClose: null, prevClose: 9, change: null, changePercent: null,
    timestamp: "2026-09-29T05:00:00.000Z",
  }) as OptionLegDto;
const rows: OptionChainRowDto[] = [23000, 23050, 23100, 23150, 23200].map((strike) => ({ strike, call: leg(strike, "CE", strike === 23200 ? 9000 : 1000), put: leg(strike, "PE", strike === 23000 ? 8000 : 1000) }));
const snapshot = (symbol: string, ltp: number, prevClose: number): MarketSnapshotDto =>
  ({ instrumentKey: `NSE|${symbol}`, symbol, ltp, prevClose, timestamp: "2026-09-29T05:00:00.000Z" }) as MarketSnapshotDto;
const PEERS: Record<string, PeerGroupDto> = {
  NIFTY: { symbol: "NIFTY", group: "INDICES", source: "INDICES", peers: ["BANKNIFTY", "FINNIFTY"] },
  BANKNIFTY: { symbol: "BANKNIFTY", group: "INDICES", source: "INDICES", peers: ["NIFTY", "FINNIFTY"] },
};

vi.mock("../../src/api/optionChainApi", () => ({
  useGetExpiriesQuery: () => ({ data: ["2026-10-06"] }),
  useGetOptionChainQuery: (params: { underlyingSymbol: string }) => ({ data: { underlyingSymbol: params.underlyingSymbol, expiry: "2026-10-06", underlyingPrice: null, rows }, isFetching: false, error: undefined }),
}));
vi.mock("../../src/api/oiApi", () => ({
  useGetPeersQuery: (symbol: string) => ({ data: PEERS[symbol] }),
  useGetOiAnalysisQuery: () => ({ data: undefined }),
}));
vi.mock("../../src/api/marketApi", () => ({
  useGetAllMarketDataQuery: () => ({ data: [snapshot("NIFTY", 23110, 23000), snapshot("BANKNIFTY", 50500, 51000), snapshot("FINNIFTY", 23900, 23800)] }),
}));

import { OiChainProvider } from "../../src/features/oiChain/OiChainProvider";
import { OiChainButton } from "../../src/components/OiChainButton";

function renderWithButton() {
  const store = configureStore({ reducer: { market: marketReducer } });
  render(
    <Provider store={store}>
      <MemoryRouter>
        <OiChainProvider>
          <OiChainButton symbol="NIFTY" variant="icon" />
          <OiChainButton symbol="INDIA VIX" variant="icon" />
        </OiChainProvider>
      </MemoryRouter>
    </Provider>
  );
}

describe("OI chain drawer", () => {
  beforeEach(() => {
    document.body.style.overflow = "";
  });

  it("opens from the icon with the live price, OI summary, walls and peers", async () => {
    renderWithButton();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    // INDIA VIX has no contracts - no icon for it.
    expect(screen.getAllByRole("button", { name: /OI chain/ })).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: "Open NIFTY OI chain" }));

    const dialog = screen.getByRole("dialog", { name: "NIFTY OI chain" });
    expect(within(dialog).getByText("23,110.00")).toBeInTheDocument(); // Indian digit grouping
    expect(within(dialog).getByText("PCR (OI)")).toBeInTheDocument();
    // Highest call OI 23200 = resistance, highest put OI 23000 = support.
    // Shown in the summary and again beside the chart - the label must sit next to the right strike.
    const shows = (name: string, strike: string) => within(dialog).getAllByText(name).some((el) => el.parentElement?.textContent?.includes(strike));
    expect(shows("OI resistance", "23200")).toBe(true);
    expect(shows("OI support", "23000")).toBe(true);
    expect(within(dialog).getByText("Other indices")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Open BANKNIFTY OI chain" })).toHaveTextContent("-0.98%");
    expect(document.body.style.overflow).toBe("hidden");
  });

  it("hops to a peer and back", async () => {
    renderWithButton();
    await userEvent.click(screen.getByRole("button", { name: "Open NIFTY OI chain" }));
    await userEvent.click(screen.getByRole("button", { name: "Open BANKNIFTY OI chain" }));

    const dialog = screen.getByRole("dialog", { name: "BANKNIFTY OI chain" });
    // The symbol we came from is the Back target, not a peer chip.
    expect(within(dialog).queryByRole("button", { name: "Open NIFTY OI chain" })).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Open FINNIFTY OI chain" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Back to NIFTY" }));
    expect(screen.getByRole("dialog", { name: "NIFTY OI chain" })).toBeInTheDocument();
  });

  it("closes on Escape and restores page scrolling", async () => {
    renderWithButton();
    await userEvent.click(screen.getByRole("button", { name: "Open NIFTY OI chain" }));
    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe("");
  });

  it("renders nothing outside the provider (pages rendered on their own keep working)", () => {
    const store = configureStore({ reducer: { market: marketReducer } });
    const { container } = render(
      <Provider store={store}>
        <OiChainButton symbol="NIFTY" />
      </Provider>
    );
    expect(container).toBeEmptyDOMElement();
  });
});
