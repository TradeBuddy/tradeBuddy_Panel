import { afterEach, describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { EndOfDayReportDto } from "../../src/api/types";

const useGetEodReportQuery = vi.fn();
const useGetEodCalendarQuery = vi.fn();
vi.mock("../../src/api/tradesApi", () => ({
  useGetEodReportQuery: (...args: unknown[]) => useGetEodReportQuery(...args),
  useGetEodCalendarQuery: (...args: unknown[]) => useGetEodCalendarQuery(...args),
}));
const downloadEodPdf = vi.fn(async () => undefined);
vi.mock("../../src/features/eodReport/eodPdf", () => ({ downloadEodPdf: (...args: unknown[]) => downloadEodPdf(...(args as [])) }));

import { EodReportPage } from "../../src/pages/EodReportPage";

function report(overrides: Partial<EndOfDayReportDto> = {}): EndOfDayReportDto {
  return {
    date: "2026-10-29",
    account: { userId: "u1", traderType: "SWING_TRADER", riskLevel: "MODERATE" },
    executionMode: "PAPER",
    provisional: true,
    executiveSummary: { realizedNetPnl: 1840.5, closedTrades: 2, wins: 1, losses: 1, unrealizedPnl: -620, openPositions: 1, recommendations: 14, actionable: 5, actedUpon: 2, riskUtilizationPercent: 0, remainingLossAllowance: 25000 },
    ledger: [
      { tradeId: "t1", underlyingSymbol: "NIFTY", strategy: "BULL_CALL_SPREAD", state: "CLOSED", realizedNet: 2400, unrealizedPnl: null, exitReason: "TARGET_REACHED" },
      { tradeId: "t2", underlyingSymbol: "RELIANCE", strategy: "BEAR_PUT_SPREAD", state: "CLOSED", realizedNet: -559.5, unrealizedPnl: null, exitReason: "STOP_LOSS" },
    ],
    openPositions: [{ tradeId: "t3", underlyingSymbol: "TCS", strategy: "IRON_CONDOR", state: "OPEN", realizedNet: null, unrealizedPnl: -620, exitReason: null }],
    missedOpportunities: 3,
    health: { brokerReconciled: false, feedIssues: [], openUnavailable: 0 },
    caveats: ["PAPER mode - no real broker orders were placed; figures are tracked/simulated, not broker-confirmed.", "Unrealized P&L on open positions is not realized profit and is reported separately."],
    ...overrides,
  };
}

const show = (data: unknown, extra: Record<string, unknown> = {}) => {
  useGetEodReportQuery.mockReturnValue({ data, isLoading: false, isFetching: false, isError: false, refetch: vi.fn(), ...extra });
  return render(<MemoryRouter><EodReportPage /></MemoryRouter>);
};

const calendar = {
  month: "2026-10",
  days: [
    { date: "2026-10-28", netPnl: 7380, grossPnl: 7500, charges: 120, closedTrades: 2, wins: 2, losses: 0, entries: 3 },
    { date: "2026-10-29", netPnl: -2140, grossPnl: -2020, charges: 120, closedTrades: 1, wins: 0, losses: 1, entries: 1 },
  ],
  totals: { netPnl: 5240, grossPnl: 5480, charges: 240, closedTrades: 3, wins: 2, losses: 1, entries: 4, tradingDays: 2, greenDays: 1, redDays: 1 },
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-29T10:00:00Z")); // 15:30 IST, 29 Oct
  useGetEodReportQuery.mockReset();
  useGetEodCalendarQuery.mockReset();
  useGetEodCalendarQuery.mockReturnValue({ data: calendar, isFetching: false, isError: false });
});
afterEach(() => vi.useRealTimers());

describe("EodReportPage", () => {
  it("shows realized and unrealized apart, with the day, mode and provisional flag", () => {
    show({ report: report(), markdown: "# report" });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Day report · 29 Oct 2026");
    expect(screen.getByText("Paper mode")).toBeInTheDocument();
    expect(screen.getByText("Provisional")).toBeInTheDocument();
    expect(screen.getByText("Swing Trader · risk Moderate", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("Realized today").closest("div")).toHaveTextContent("+₹1,841");
    expect(screen.getByText("Unrealized (open)").closest("div")).toHaveTextContent("-₹620");
    // Never summed into one figure.
    expect(screen.queryByText(/₹1,221/)).not.toBeInTheDocument();
  });

  it("lists closed trades with what they realized and open ones with what they'd realize now", () => {
    show({ report: report(), markdown: "" });
    const closed = within(screen.getByRole("region", { name: "Closed today" }));
    expect(closed.getByRole("link", { name: /NIFTY · Bull Call Spread/ })).toHaveAttribute("href", "/trades/t1");
    expect(closed.getByText("+₹2,400")).toBeInTheDocument();
    expect(closed.getByText("Target Reached")).toBeInTheDocument();
    const open = within(screen.getByRole("region", { name: "Still open" }));
    expect(open.getByText("TCS", { exact: false })).toBeInTheDocument();
    expect(open.getByText("Unrealized now")).toBeInTheDocument();
  });

  it("always shows the caveats and how far the numbers can be trusted", () => {
    show({ report: report(), markdown: "" });
    expect(within(screen.getByRole("complementary", { name: "Caveats" })).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("Not reconciled with the broker - internal records only")).toBeInTheDocument();
    expect(screen.getByText("3 missed opportunities recorded")).toBeInTheDocument();
  });

  it("an empty day says so instead of drawing empty tables", () => {
    show({ report: report({ ledger: [], openPositions: [], executiveSummary: { ...report().executiveSummary, closedTrades: 0, wins: 0, losses: 0, realizedNetPnl: 0, unrealizedPnl: null, openPositions: 0, remainingLossAllowance: null, riskUtilizationPercent: null } }), markdown: "" });
    expect(screen.getByText("No trades closed today.")).toBeInTheDocument();
    expect(screen.getByText("No open positions.")).toBeInTheDocument();
    expect(screen.getByText("No daily loss limit set")).toBeInTheDocument();
  });

  it("a failed build offers a retry", async () => {
    const refetch = vi.fn();
    show(undefined, { isError: true, refetch });
    await userEvent.click(within(screen.getByRole("alert")).getByRole("button", { name: "Try again" }));
    expect(refetch).toHaveBeenCalled();
  });

  it("downloads the Markdown the job sends", async () => {
    const createObjectURL = vi.fn(() => "blob:report");
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    show({ report: report(), markdown: "# End-of-day report" });
    await userEvent.click(screen.getByRole("button", { name: /\.md/ }));
    expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
    expect(click).toHaveBeenCalled();
    click.mockRestore();
  });

  it("shows when each trade was bought and sold, what was invested, gross, charges, net, return and its contracts", () => {
    const detailed = report({
      ledger: [
        {
          tradeId: "t1", underlyingSymbol: "NIFTY", strategy: "LONG_CALL", state: "CLOSED", realizedNet: 7380, unrealizedPnl: null, exitReason: "Auto-pilot: book profit",
          lockKind: "LEG", source: "MIDDAY_MOMENTUM", enteredAt: "2026-10-29T06:43:00Z", exitedAt: "2026-10-29T08:13:00Z", holdMinutes: 90, lots: 2, lotSize: 75, quantity: 150,
          entryType: "DEBIT", capitalUsed: 15000, grossPnl: 7500, charges: 120, returnPercent: 49.2, entryReason: "Index 0.4% above its open",
          legs: [{ action: "BUY", optionType: "CE", strike: 25600, expiry: "2026-11-04", entryPrice: 100, exitPrice: 150 }],
        },
      ],
      performance: { entries: 1, capitalUsed: 15000, grossPnl: 7500, charges: 120, netPnl: 7380, returnOnCapitalPercent: 49.2, winRatePercent: 100, averageWin: 7380, averageLoss: null, profitFactor: null, averageHoldMinutes: 90, best: { underlyingSymbol: "NIFTY", strategy: "LONG_CALL", netPnl: 7380 }, worst: null, byStrategy: [{ key: "LONG_CALL", trades: 1, wins: 1, netPnl: 7380 }], bySymbol: [{ key: "NIFTY", trades: 1, wins: 1, netPnl: 7380 }] },
    });
    show({ report: detailed, markdown: "" });
    const row = within(screen.getByRole("region", { name: "Closed today" })).getByRole("link", { name: /NIFTY · Long Call/ }).closest("tr")!;
    expect(row).toHaveTextContent("12:13 → 13:43");
    expect(row).toHaveTextContent("held 1h 30m");
    expect(row).toHaveTextContent("2 × 75");
    expect(row).toHaveTextContent("₹15,000");
    expect(row).toHaveTextContent("+₹7,500");
    expect(row).toHaveTextContent("₹120");
    expect(row).toHaveTextContent("+₹7,380");
    expect(row).toHaveTextContent("+49.2%");
    expect(row).toHaveTextContent("BUY 25600 CE @ 100 → 150");
    expect(row).toHaveTextContent("Midday Momentum");
    expect(screen.getByText("Invested today").closest("div")).toHaveTextContent("₹15,000");
    expect(screen.getByRole("table", { name: "By strategy" })).toHaveTextContent("Long Call");
  });

  it("downloads the report as a PDF", async () => {
    const data = { report: report(), markdown: "" };
    show(data);
    await userEvent.click(screen.getByRole("button", { name: /Download PDF/ }));
    expect(downloadEodPdf).toHaveBeenCalledWith(data.report);
  });

  it("asks for a past day's report when a date is picked", () => {
    show({ report: report(), markdown: "" });
    fireEvent.change(screen.getByLabelText("Report day"), { target: { value: "2026-10-28" } });
    expect(useGetEodReportQuery).toHaveBeenLastCalledWith({ date: "2026-10-28" }, expect.anything());
  });

  it("shows each day's P&L on the calendar and opens a day's report on click", async () => {
    const user = userEvent.setup({ advanceTimers: () => undefined });
    show({ report: report(), markdown: "" });
    const cal = within(screen.getByRole("region", { name: "Report calendar" }));
    expect(cal.getByText("October 2026")).toBeInTheDocument();
    const good = cal.getByRole("button", { name: /^2026-10-28: \+₹7,380, 2 closed, 3 bought/ });
    expect(good).toHaveTextContent("+₹7.4k");
    // Heat map: green for profit, red for loss - the bigger day at full strength.
    expect(good.style.backgroundColor).toBe("rgba(0, 179, 134, 0.38)");
    expect(cal.getByRole("button", { name: /^2026-10-29: -₹2,140/ }).style.backgroundColor).toMatch(/^rgba\(224, 57, 62, 0\.2/);
    expect(cal.getByRole("button", { name: "2026-10-30" })).toBeDisabled(); // the future
    expect(cal.getByText("Month P&L").parentElement).toHaveTextContent("+₹5,240");
    expect(cal.getByText("Winning days").parentElement).toHaveTextContent("1 of 2");
    expect(cal.getByText("Best day").parentElement).toHaveTextContent("+₹7,380");
    expect(cal.getByText("Worst day").parentElement).toHaveTextContent("-₹2,140");
    expect(cal.getByRole("button", { name: "Next month" })).toBeDisabled();
    await user.click(good);
    expect(useGetEodReportQuery).toHaveBeenLastCalledWith({ date: "2026-10-28" }, expect.anything());
    // Today's report is the default request (no params).
    await user.click(cal.getByRole("button", { name: /^2026-10-29/ }));
    expect(useGetEodReportQuery).toHaveBeenLastCalledWith(undefined, expect.anything());
  });

  it("moves between months and opens a whole month's report", async () => {
    const user = userEvent.setup({ advanceTimers: () => undefined });
    show({ report: report(), markdown: "" });
    await user.click(screen.getByRole("button", { name: "Previous month" }));
    expect(useGetEodCalendarQuery).toHaveBeenLastCalledWith("2026-09");
    await user.click(screen.getByRole("button", { name: "Whole month report" }));
    expect(useGetEodReportQuery).toHaveBeenLastCalledWith({ from: "2026-09-01", to: "2026-09-30" }, expect.anything());
  });

  it("builds a period or the whole history from the presets and custom dates", async () => {
    const user = userEvent.setup({ advanceTimers: () => undefined });
    show({ report: report(), markdown: "" });
    await user.click(screen.getByRole("button", { name: /Period \/ whole/ }));
    expect(useGetEodReportQuery).toHaveBeenLastCalledWith({ from: "2026-10-01", to: "2026-10-29" }, expect.anything());
    await user.click(screen.getByRole("button", { name: "Last 7 days" }));
    expect(useGetEodReportQuery).toHaveBeenLastCalledWith({ from: "2026-10-23", to: "2026-10-29" }, expect.anything());
    await user.click(screen.getByRole("button", { name: "This week" }));
    expect(useGetEodReportQuery).toHaveBeenLastCalledWith({ from: "2026-10-26", to: "2026-10-29" }, expect.anything()); // Monday
    await user.click(screen.getByRole("button", { name: "All time" }));
    expect(useGetEodReportQuery).toHaveBeenLastCalledWith({ all: true }, expect.anything());
    await user.click(screen.getByRole("button", { name: "Last month" }));
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-09-15" } });
    expect(useGetEodReportQuery).toHaveBeenLastCalledWith({ from: "2026-09-15", to: "2026-09-30" }, expect.anything());
  });

  it("a period report shows its span, the day-by-day table and opens a day from it", async () => {
    const user = userEvent.setup({ advanceTimers: () => undefined });
    const period = report({ date: "2026-10-29", period: { from: "2026-10-01", to: "2026-10-29", days: 29 }, daily: calendar.days });
    show({ report: period, markdown: "" });
    await user.click(screen.getByRole("button", { name: /Period \/ whole/ }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Trading report · 01 Oct – 29 Oct 2026");
    const table = screen.getByRole("table", { name: "Day by day" });
    expect(table).toHaveTextContent("+₹7,380");
    expect(screen.getByRole("region", { name: "Closed in this period" })).toBeInTheDocument();
    expect(screen.getByText("Trading days").closest("div")).toHaveTextContent("1 green · 1 red");
    await user.click(within(table).getByRole("button", { name: "28 Oct 2026" }));
    expect(useGetEodReportQuery).toHaveBeenLastCalledWith({ date: "2026-10-28" }, expect.anything());
  });

  it("opens a week's report from the weekly total, and jumps back to today", async () => {
    const user = userEvent.setup({ advanceTimers: () => undefined });
    show({ report: report(), markdown: "" });
    const week = screen.getByRole("button", { name: /^Week of 2026-10-26: \+₹5,240, 3 closed/ });
    expect(week).toHaveTextContent("+₹5.2k");
    await user.click(week);
    // Mon 26 Oct to today (29 Oct) - never into the future.
    expect(useGetEodReportQuery).toHaveBeenLastCalledWith({ from: "2026-10-26", to: "2026-10-29" }, expect.anything());
    await user.click(screen.getByRole("button", { name: "Previous month" }));
    await user.click(screen.getByRole("button", { name: "Today" }));
    expect(useGetEodCalendarQuery).toHaveBeenLastCalledWith("2026-10");
    expect(useGetEodReportQuery).toHaveBeenLastCalledWith(undefined, expect.anything());
  });
});
