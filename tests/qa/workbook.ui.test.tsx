import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { LockedTradeDto, TradeAlertDto } from "../../src/api/types";

/**
 * QA workbook (TradeBuddy_Lock_Alert_Test_Case_Document.pdf) - UI cases, named by workbook ID.
 * `it.fails` = a documented gap (asserts the workbook's expectation; fails until built).
 * Backend cases: tradeBuddyBackend tests/qa and tests/services; results in docs/QA_WORKBOOK_RESULTS.md.
 */

vi.mock("../../src/api/tradeAlertsApi", () => ({
  useAcknowledgeTradeAlertMutation: () => [vi.fn(), { isLoading: false, isError: false }] as const,
  useDismissTradeAlertMutation: () => [vi.fn(), { isLoading: false, isError: false }] as const,
  useSnoozeTradeAlertMutation: () => [vi.fn(), { isLoading: false, isError: false }] as const,
  useMarkTradeAlertReadMutation: () => [vi.fn()] as const,
}));
vi.mock("../../src/api/tradesApi", () => ({ useArchiveTradeMutation: () => [vi.fn(), { isLoading: false }] as const }));

import { TradeAlertCard } from "../../src/components/TradeAlertCard";
import { UnlockDialog } from "../../src/components/TradeActionDialogs";
import { attentionRank, recommendationMeta, timeToExpiry } from "../../src/features/lockedTrades/format";

const alert = (o: Partial<TradeAlertDto> = {}): TradeAlertDto => ({
  id: "t1:STOP_HIT:1", tradeId: "t1", rule: "STOP_HIT", severity: "CRITICAL", underlyingSymbol: "NIFTY", strategy: "BULL_CALL_SPREAD",
  title: "NIFTY Bull Call Spread: risk limit reached", message: "The estimated P&L is -₹2,625, at or beyond the plan's risk limit of -₹2,400.", previousState: "MONITORING", newState: "REVIEW_REQUIRED",
  reasons: [], values: {}, strategyValue: 30, pnl: -2625, pnlKind: "ESTIMATED", dataTimestamp: "2026-10-13T05:30:00.000Z", suggestedAction: "The plan says exit here - review the position now.",
  createdAt: "2026-10-13T05:30:05.000Z", deliveredAt: null, readAt: null, acknowledgedAt: null, dismissedAt: null, snoozedUntil: null,
  recommendation: "EXIT", resolvedAt: null, tradeState: "ENTERED", lockKind: "STRATEGY", link: "/trades/t1", ...o,
});

describe("12. Notifications (UI)", () => {
  it("N-08 deep link: an alert opens its own position (review, compare, exit)", () => {
    render(<MemoryRouter><TradeAlertCard alert={alert()} /></MemoryRouter>);
    expect(screen.getByRole("link", { name: "Review position" })).toHaveAttribute("href", "/trades/t1");
    expect(screen.getByRole("link", { name: "Mark as exited" })).toHaveAttribute("href", "/trades/t1?action=exit");
  });
  it("N-01 / N-02 the alert shows severity, reason and the exit recommendation - never a completed order", () => {
    const view = render(<MemoryRouter><TradeAlertCard alert={alert()} /></MemoryRouter>);
    expect(view.container).toHaveTextContent("risk limit reached");
    expect(view.container).toHaveTextContent("Exit - the plan says close");
    expect(view.container.textContent).not.toMatch(/\b(order (placed|executed)|sold for you)\b/i);
  });
  it("N-09 / R-09 many alerts at once: ordered by urgency and risk, not by profit", () => {
    const trades = [
      { id: "profit", monitorStatus: "PROFIT_TARGET_REACHED", pendingSeverity: "WARNING" },
      { id: "critical", monitorStatus: "REVIEW_REQUIRED", pendingSeverity: "CRITICAL" },
      { id: "quiet", monitorStatus: "MONITORING", pendingSeverity: null },
      { id: "stale", monitorStatus: "DATA_STALE", pendingSeverity: null },
    ] as Array<Pick<LockedTradeDto, "monitorStatus" | "pendingSeverity"> & { id: string }>;
    expect([...trades].sort((a, b) => attentionRank(a) - attentionRank(b)).map((t) => t.id)[0]).toBe("critical");
    expect([...trades].sort((a, b) => attentionRank(a) - attentionRank(b)).map((t) => t.id).at(-1)).toBe("quiet");
  });
});

describe("Recommendations and lifecycle (UI)", () => {
  it("P-02 / P-13 every recommendation has a labelled meaning (booking stages are distinct)", () => {
    expect(["HOLD", "EXIT", "BOOK_FULL", "PROTECT_PROFIT", "BOOK_PARTIAL", "REVIEW_EXIT", "RISK_WARNING", "EXPIRY_WARNING", "INVALIDATED", "NO_DATA"].map((a) => recommendationMeta(a)?.label)).toEqual([
      "Hold / monitor", "Exit - the plan says close", "Book full profit", "Protect profit", "Book partial profit", "Review exit", "Risk warning", "Expiry warning", "Thesis invalidated", "No fresh data",
    ]);
  });
  it("A-10 / L-06 releasing a lock says only monitoring stops and history is kept", () => {
    const trade = { id: "t1", underlyingSymbol: "NIFTY", strategy: "BULL_CALL_SPREAD", lockKind: "STRATEGY" } as LockedTradeDto;
    const view = render(<MemoryRouter><UnlockDialog trade={trade} onClose={() => undefined} /></MemoryRouter>);
    expect(view.baseElement).toHaveTextContent("Alerts for it stop.");
    expect(view.baseElement).toHaveTextContent("Its history, alerts and outcome stay in Locked Trades");
  });
  it("E-01 the exact expiry and the time remaining are shown", () => {
    expect(timeToExpiry("2026-10-27", Date.parse("2026-10-13T05:30:00.000Z"))).toMatch(/14d/);
    expect(timeToExpiry("2026-10-12", Date.parse("2026-10-13T05:30:00.000Z"))).toBe("expired");
  });
});
