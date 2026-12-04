import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LockedProfitSummary } from "../../src/components/LockedProfitSummary";
import type { LockedTradeDto } from "../../src/api/types";

const trade = (overrides: Partial<LockedTradeDto> = {}) => ({ maxProfit: 10000, maxLoss: 5000, lots: 3, snapshot: { expectedEdge: { netEdge: 350, edgePerRisk: 0.07 } }, ...overrides }) as LockedTradeDto;

describe("LockedProfitSummary", () => {
  it("keeps both radar estimates visible with their per-lot basis", () => {
    render(<LockedProfitSummary trade={trade()} />);
    expect(screen.getByText("₹10,000")).toBeInTheDocument();
    expect(screen.getByText("₹5,000")).toBeInTheDocument();
    expect(screen.getByText("+₹350")).toBeInTheDocument();
    expect(screen.getByText("Potential max profit / lot")).toBeInTheDocument();
    expect(screen.queryByText("₹30,000")).not.toBeInTheDocument();
    expect(screen.getByText(/Locking an idea does not earn this profit/)).toBeInTheDocument();
  });
  it("preserves zero and negative estimates", () => {
    render(<LockedProfitSummary trade={trade({ maxProfit: 0, snapshot: { expectedEdge: { netEdge: -50, edgePerRisk: -0.01 } } as never })} />);
    expect(screen.getByText("₹0")).toBeInTheDocument();
    expect(screen.getByText("-₹50")).toBeInTheDocument();
  });
  it("does not invent profits for old locks or unbounded payoffs", () => {
    render(<LockedProfitSummary trade={trade({ maxProfit: null, maxLoss: null, snapshot: null })} />);
    expect(screen.getByText("Open-ended / unavailable")).toBeInTheDocument();
    expect(screen.getByText("Unbounded / unavailable")).toBeInTheDocument();
    expect(screen.getByText("Not recorded")).toBeInTheDocument();
  });
});
