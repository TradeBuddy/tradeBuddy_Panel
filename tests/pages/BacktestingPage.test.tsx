import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";

const useGetPerformanceMetricsQuery = vi.fn();
vi.mock("../../src/api/adminApi", () => ({
  useGetPerformanceMetricsQuery: (...args: unknown[]) => useGetPerformanceMetricsQuery(...args),
  useEvaluatePendingSnapshotsMutation: () => [vi.fn(), { isLoading: false }],
}));

import { BacktestingPage } from "../../src/pages/BacktestingPage";

const group = (category: string, overrides: Record<string, number | null> = {}) => ({
  category, totalSetups: 100, readySetups: 60, closedTrades: 0, wins: 0, losses: 0,
  winRatePercent: 0, avgRealizedPnl: 0, avgMfe: 0, avgMae: 0, profitFactor: null, ...overrides,
});

const overall = (overrides: Record<string, number | null> = {}) => ({
  totalSetupsGenerated: 300, readySetupsCount: 180, watchSetupsCount: 120, emergingSetupsCount: 0, pendingEvaluationCount: 300,
  closedTradesCount: 0, wins: 0, losses: 0, winRatePercent: 0, totalRealizedPnl: 0, avgRealizedPnl: 0,
  avgMaxFavourableExcursion: 0, avgMaxAdverseExcursion: 0, profitFactor: null, ...overrides,
});

const metrics = (o: ReturnType<typeof overall>, byStrategy: ReturnType<typeof group>[]) => ({
  overall: o, byStrategy, byRegime: [], byVixTier: [], byUnderlying: [], byExpiryDistance: [], computedAt: "2026-09-21T09:00:00.000Z",
});

const show = (data: ReturnType<typeof metrics>) => {
  useGetPerformanceMetricsQuery.mockReturnValue({ data, isLoading: false, error: undefined, refetch: vi.fn() });
  render(<BacktestingPage />);
};

const tile = (name: string) => within(screen.getByText(name).closest("article") as HTMLElement).getByText(/.+/, { selector: "strong" }).textContent;
const rowFor = (category: string) => screen.getByText(category).closest("tr") as HTMLElement;

beforeEach(() => vi.clearAllMocks());

describe("BacktestingPage - 'no data' is not shown as a result of zero", () => {
  it("shows a dash on the summary tiles while nothing has been evaluated", () => {
    show(metrics(overall(), []));

    expect(tile("Historical win rate")).toBe("—");
    expect(tile("Total model P&L")).toBe("—");
    expect(tile("Avg MFE / MAE")).toBe("—");
    // counts are real counts, zero or not
    expect(tile("Evaluated")).toBe("0");
    expect(tile("Total observations")).toBe("300");
  });

  it("shows the real figures on the tiles once observations are evaluated", () => {
    show(metrics(overall({ closedTradesCount: 50, wins: 8, losses: 42, winRatePercent: 16, totalRealizedPnl: -273638, avgMaxFavourableExcursion: 4158, avgMaxAdverseExcursion: 9400 }), []));

    expect(tile("Historical win rate")).toBe("16.0%");
    expect(tile("Total model P&L")).toContain("2,73,638");
    expect(tile("Avg MFE / MAE")).toContain("4,158");
    expect(tile("Avg MFE / MAE")).toContain("9,400");
  });

  it("shows dashes in a breakdown row with no evaluated observations, but keeps its counts", () => {
    show(metrics(overall({ closedTradesCount: 5 }), [group("IRON_CONDOR", { totalSetups: 7023, closedTrades: 0 })]));

    const cells = within(rowFor("Iron Condor")).getAllByRole("cell").map((c) => c.textContent);
    expect(cells).toEqual(["Iron Condor", "7023", "0", "—", "—", "—"]);
  });

  it("shows real figures - including genuine zeros - in a row that has evaluated observations", () => {
    show(metrics(overall({ closedTradesCount: 5 }), [group("LONG_CALL", { totalSetups: 25414, closedTrades: 4, winRatePercent: 0, avgRealizedPnl: -19536, avgMfe: 0, avgMae: 19536 })]));

    const cells = within(rowFor("Long Call")).getAllByRole("cell").map((c) => c.textContent);
    expect(cells[3]).toBe("0.0%"); // a real 0% win rate, over 4 evaluated
    expect(cells[4]).toContain("19,536");
    expect(cells[5]).toMatch(/₹0 \/ .*19,536/); // MFE genuinely 0: it never went in the money
  });
});
