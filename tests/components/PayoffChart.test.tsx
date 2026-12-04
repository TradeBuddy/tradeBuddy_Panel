import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { PayoffChart } from "../../src/components/PayoffChart";
import type { PayoffDto } from "../../src/api/types";

function makePayoff(overrides: Partial<PayoffDto> = {}): PayoffDto {
  return {
    netPremium: 3250,
    maxLoss: 3250,
    maxProfit: 6750,
    breakevens: [24865],
    riskRewardRatio: 2.08,
    curvePoints: [
      { underlyingPrice: 24000, pnl: -3250 },
      { underlyingPrice: 24750, pnl: -3250 },
      { underlyingPrice: 25000, pnl: 6750 },
      { underlyingPrice: 25500, pnl: 6750 },
    ],
    ...overrides,
  };
}

describe("PayoffChart", () => {
  it("renders a numeric max loss for a defined-risk strategy", () => {
    render(<PayoffChart payoff={makePayoff()} spot={24750} />);

    expect(screen.getByText(/Max loss/)).toBeInTheDocument();
    expect(screen.queryByText("Unlimited")).not.toBeInTheDocument();
  });

  it("shows 'Unlimited' and the risk warning for an unlimited-risk strategy instead of crashing on a null maxLoss", () => {
    const payoff = makePayoff({
      maxLoss: null,
      maxProfit: 14500,
      riskRewardRatio: null,
      riskWarning: "Unlimited-risk strategy: a sharp move against this position has no maximum loss cap.",
      curvePoints: [
        { underlyingPrice: 22000, pnl: -50000 },
        { underlyingPrice: 24750, pnl: 14500 },
        { underlyingPrice: 27000, pnl: -60000 },
      ],
    });

    const { container } = render(<PayoffChart payoff={payoff} spot={24750} />);

    expect(container.textContent).toContain("Unlimited");
    expect(container.textContent).toContain("no maximum loss cap");
  });

  it("falls back to a synthetic curve without crashing when the backend sends no curvePoints and maxLoss is null", () => {
    const payoff = makePayoff({ maxLoss: null, curvePoints: undefined });

    expect(() => render(<PayoffChart payoff={payoff} spot={24750} />)).not.toThrow();
  });
});
