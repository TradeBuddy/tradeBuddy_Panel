import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { RecommendationSteps } from "../../src/components/RecommendationSteps";

describe("recommendation next steps", () => {
  it("distinguishes dropping an idea from exiting a position", () => {
    render(<RecommendationSteps action="EXIT" tradeState="IDEA" />);
    expect(screen.getByRole("heading")).toHaveTextContent("Drop this idea");
    expect(screen.getByText(/record the entry first/)).toBeInTheDocument();
    expect(screen.queryByText(/close the remaining position/)).not.toBeInTheDocument();
  });
  it("explains broker execution before recording an exit", () => {
    render(<RecommendationSteps action="EXIT" tradeState="ENTERED" />);
    const steps = screen.getAllByRole("listitem");
    expect(steps[1]).toHaveTextContent("close the remaining position in your broker");
    expect(steps[2]).toHaveTextContent("actual fill prices");
  });
  it("does not imply hold means adding to a position", () => {
    render(<RecommendationSteps action="HOLD" tradeState="ENTERED" />);
    expect(screen.getByText(/Hold does not mean add more/)).toBeInTheDocument();
  });
  it("does not repeat an exit instruction after an alert clears", () => {
    render(<RecommendationSteps action="EXIT" tradeState="ENTERED" resolved />);
    expect(screen.getByRole("heading")).toHaveTextContent("This alert has cleared");
    expect(screen.queryByText(/close the remaining position/)).not.toBeInTheDocument();
  });
  it("asks for fresh prices when data is missing", () => {
    render(<RecommendationSteps action="NO_DATA" tradeState="ENTERED" />);
    expect(screen.getByRole("heading")).toHaveTextContent("Check live data first");
  });
});


it("shows the risk-limit distance without confusing it with theoretical loss", () => {
  render(<RecommendationSteps action="RISK_WARNING" tradeState="ENTERED" risk={{ pnl: -4334, remainingUpside: 49277, remainingDownside: 5973, rewardRisk: 8.25, lossLimit: 5095, distanceToLossLimit: 761 }} />);
  expect(screen.getByText(/₹761 remains to your ₹5,095 loss limit/)).toBeInTheDocument();
  expect(screen.queryByText(/₹5,973 remains/)).not.toBeInTheDocument();
});
