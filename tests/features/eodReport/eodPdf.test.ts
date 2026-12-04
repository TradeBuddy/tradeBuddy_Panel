import { describe, expect, it } from "vitest";
import { buildEodPdf, pdfText } from "../../../src/features/eodReport/eodPdf";
import { holdText, rs } from "../../../src/features/eodReport/format";
import type { EndOfDayReportDto } from "../../../src/api/types";

describe("pdfText", () => {
  it("swaps glyphs the PDF fonts cannot draw for ASCII", () => {
    expect(pdfText("Auto-pilot: cut loss - stop hit (₹2,140 loss, stop ₹1,800) → out · now")).toBe("Auto-pilot: cut loss - stop hit (Rs 2,140 loss, stop Rs 1,800) -> out - now");
    expect(pdfText(null)).toBe("-");
  });
});

describe("format", () => {
  it("rupees for the PDF and hold times", () => {
    expect(rs(123456, true)).toBe("+Rs 1,23,456");
    expect(rs(-2140)).toBe("-Rs 2,140");
    expect(rs(null)).toBe("-");
    expect([holdText(45), holdText(125), holdText(1500)]).toEqual(["45m", "2h 05m", "1d 1h"]);
  });
});

describe("buildEodPdf", () => {
  it("builds a multi-section PDF from a report", async () => {
    const report: EndOfDayReportDto = {
      date: "2026-11-03",
      account: { userId: "u1", traderType: "OPTIONS_TRADER", riskLevel: "AGGRESSIVE", name: "nifty_agg" },
      executionMode: "PAPER",
      provisional: true,
      executiveSummary: { realizedNetPnl: -2140, closedTrades: 1, wins: 0, losses: 1, unrealizedPnl: null, openPositions: 0, recommendations: 0, actionable: 0, actedUpon: 1, riskUtilizationPercent: 3, remainingLossAllowance: 72000 },
      ledger: [{ tradeId: "t", underlyingSymbol: "SENSEX", strategy: "LONG_PUT", state: "CLOSED", realizedNet: -2140, unrealizedPnl: null, exitReason: "stop ₹1,800", legs: [{ action: "BUY", optionType: "PE", strike: 83500, expiry: "2026-11-06", entryPrice: 310, exitPrice: 280 }] }],
      openPositions: [],
      missedOpportunities: 0,
      health: { brokerReconciled: false, feedIssues: [], openUnavailable: 0 },
      caveats: ["PAPER mode"],
    };
    const doc = await buildEodPdf(report);
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
    expect(doc.output("arraybuffer").byteLength).toBeGreaterThan(5000);
  });
});

describe("period helpers", () => {
  it("presets end today; this week starts Monday; last month is the whole month", async () => {
    const { presetRange, monthGrid, periodLabel, compactMoney } = await import("../../../src/features/eodReport/format");
    expect(presetRange("THIS_WEEK", "2026-11-05")).toEqual({ from: "2026-11-02", to: "2026-11-05" });
    expect(presetRange("LAST_MONTH", "2026-03-10")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(presetRange("LAST_30", "2026-11-03")).toEqual({ from: "2026-10-05", to: "2026-11-03" });
    expect(presetRange("THIS_YEAR", "2026-11-03")).toEqual({ from: "2026-01-01", to: "2026-11-03" });
    const grid = monthGrid("2026-11"); // 1 Nov 2026 is a Sunday
    expect(grid.slice(0, 7)).toEqual([null, null, null, null, null, null, "2026-11-01"]);
    expect(grid).toHaveLength(36);
    expect(periodLabel("2026-11-01", "2026-11-03")).toBe("01 Nov – 03 Nov 2026");
    expect([compactMoney(7380), compactMoney(-2140), compactMoney(125000), compactMoney(0)]).toEqual(["+₹7.4k", "-₹2.1k", "+₹1.3L", "₹0"]);
  });

  it("a period PDF has the day-by-day table and a period file name", async () => {
    const report: EndOfDayReportDto = {
      date: "2026-11-03",
      period: { from: "2026-11-01", to: "2026-11-03", days: 3 },
      daily: [{ date: "2026-11-02", netPnl: 1000, grossPnl: 1050, charges: 50, closedTrades: 1, wins: 1, losses: 0, entries: 1 }],
      account: { userId: "u1", traderType: null, riskLevel: null },
      executionMode: "PAPER",
      provisional: true,
      executiveSummary: { realizedNetPnl: 1000, closedTrades: 1, wins: 1, losses: 0, unrealizedPnl: null, openPositions: 0, recommendations: 0, actionable: 0, actedUpon: 1, riskUtilizationPercent: null, remainingLossAllowance: null },
      ledger: [],
      openPositions: [],
      missedOpportunities: 0,
      health: { brokerReconciled: false, feedIssues: [], openUnavailable: 0 },
      caveats: [],
    };
    const doc = await buildEodPdf(report);
    const text = new TextDecoder("latin1").decode(doc.output("arraybuffer"));
    expect(text).toContain("Trading Report");
    expect(text).toContain("Day by day");
  });
});
