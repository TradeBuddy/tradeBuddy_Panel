import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { TradeAlertDto } from "../../src/api/types";

const { dismiss, snooze } = vi.hoisted(() => ({ dismiss: vi.fn(), snooze: vi.fn() }));
vi.mock("../../src/api/tradeAlertsApi", () => ({
  useAcknowledgeTradeAlertMutation: () => [vi.fn(), { isLoading: false, isError: false }] as const,
  useDismissTradeAlertMutation: () => [dismiss, { isLoading: false, isError: false }] as const,
  useSnoozeTradeAlertMutation: () => [snooze, { isLoading: false, isError: false }] as const,
  useMarkTradeAlertReadMutation: () => [vi.fn()] as const,
}));

import { TradeAlertCard } from "../../src/components/TradeAlertCard";

function alert(overrides: Partial<TradeAlertDto> = {}): TradeAlertDto {
  return {
    id: "t1:PREDICTION_WEAKENED:1", tradeId: "t1", rule: "PREDICTION_WEAKENED", severity: "WARNING", underlyingSymbol: "NIFTY", strategy: "BULL_CALL_SPREAD",
    title: "NIFTY Bull Call Spread: bullish view weakening", message: "The model's read moved from bullish to sideways.", previousState: "MONITORING", newState: "WEAKENING",
    reasons: [], values: { view: { original: "Bullish", current: "Weakening bullish" }, confidence: { original: 70, current: 52 }, spot: { original: 24950, current: 24890 } },
    strategyValue: 60, pnl: -375, pnlKind: "ESTIMATED", dataTimestamp: "2026-10-12T05:00:00.000Z", suggestedAction: "Review whether to keep the position.",
    createdAt: "2026-10-12T05:00:00.000Z", deliveredAt: null, readAt: null, acknowledgedAt: null, dismissedAt: null, snoozedUntil: null,
    recommendation: "REVIEW_EXIT", resolvedAt: null, tradeState: "ENTERED", lockKind: "STRATEGY", link: "/trades/t1",
    ...overrides,
  };
}

const renderCard = (a: TradeAlertDto) => render(<MemoryRouter><TradeAlertCard alert={a} /></MemoryRouter>);

beforeEach(() => vi.clearAllMocks());

describe("TradeAlertCard - smart position alert", () => {
  it("shows the position, view change, confidence change, recommendation, price, P&L and reason", () => {
    renderCard(alert());
    expect(screen.getByText("Smart position alert")).toBeInTheDocument();
    expect(screen.getByText("NIFTY · Bull Call Spread")).toBeInTheDocument();
    expect(screen.getByText("Bullish → Weakening bullish")).toBeInTheDocument();
    expect(screen.getByText("70% → 52%")).toBeInTheDocument();
    expect(screen.getByText("Review exit")).toBeInTheDocument();
    expect(screen.getByText("24,890")).toBeInTheDocument();
    expect(screen.getByText("Estimated P&L at alert (bid/ask)")).toBeInTheDocument();
    expect(screen.getByText("-₹375")).toBeInTheDocument();
    expect(screen.getByText(/moved from bullish to sideways/)).toBeInTheDocument();
    expect(screen.getByText(/nothing is sold or bought/)).toBeInTheDocument();
  });

  it("offers review, compare and mark-as-exited for an entered position", () => {
    renderCard(alert());
    expect(screen.getByRole("link", { name: "Review position" })).toHaveAttribute("href", "/trades/t1");
    expect(screen.getByRole("link", { name: "Compare alternatives" })).toHaveAttribute("href", "/trades/t1?compare=1");
    expect(screen.getByRole("link", { name: "Mark as exited" })).toHaveAttribute("href", "/trades/t1?action=exit");
  });

  it("never offers mark-as-exited for an idea that was not traded", () => {
    renderCard(alert({ tradeState: "IDEA", pnlKind: "SIMULATED" }));
    expect(screen.queryByRole("link", { name: "Mark as exited" })).not.toBeInTheDocument();
    expect(screen.getByText("Idea P&L at alert (bid/ask)")).toBeInTheDocument();
  });

  it("dismiss and snooze are server calls; dismissing does not exit anything", async () => {
    dismiss.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    snooze.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    renderCard(alert());
    await userEvent.click(screen.getByRole("button", { name: "Snooze 15m" }));
    expect(snooze).toHaveBeenCalledWith({ id: "t1:PREDICTION_WEAKENED:1", minutes: 15 });
    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(dismiss).toHaveBeenCalledWith("t1:PREDICTION_WEAKENED:1");
  });

  it("an older alert without view data still renders", () => {
    renderCard(alert({ values: {}, recommendation: null, tradeState: null }));
    expect(screen.queryByText("Model confidence")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Review position" })).toBeInTheDocument();
  });
});


it("does not present a resolved warning as an action to exit", () => {
  renderCard(alert({ severity: "HIGH", resolvedAt: "2026-10-12T05:10:00.000Z" }));
  expect(screen.getByText("Resolved")).toBeInTheDocument();
  expect(screen.queryByText(/High - action needed/)).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Mark as exited" })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Review position" })).toBeInTheDocument();
});

it("an advisory alert is tagged, has no step-by-step plan and no snooze", () => {
  renderCard(alert({ rule: "ODDS_FALLEN", popup: false, recommendation: "HOLD", tradeState: "IDEA" }));
  expect(screen.getByText("Advisory")).toBeInTheDocument();
  expect(screen.queryByText(/what to do next/i)).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Snooze 15m" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Acknowledge" })).toBeInTheDocument();
});

it("a cleared alert can't be snoozed, and on the trade's own page there is no link back to it", () => {
  render(<MemoryRouter><TradeAlertCard alert={alert({ resolvedAt: "2026-10-12T05:10:00.000Z" })} compact onTradePage /></MemoryRouter>);
  expect(screen.queryByRole("button", { name: "Snooze 15m" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Review position" })).not.toBeInTheDocument();
});
