import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import type { LockedTradeDto, TradeComparisonDto } from "../../src/api/types";

const { enter, previewEnter, compare, roll, recordFill, archive, comparison, current, mutation } = vi.hoisted(() => ({
  enter: vi.fn(),
  previewEnter: vi.fn(),
  compare: vi.fn(),
  roll: vi.fn(),
  recordFill: vi.fn(),
  archive: vi.fn(),
  comparison: { data: undefined as TradeComparisonDto | undefined },
  current: { detail: undefined as unknown as { trade: LockedTradeDto; alerts: []; missingControls?: string[] } },
  mutation: (fn = vi.fn()) => () => [fn, { isLoading: false }] as const,
}));
vi.mock("../../src/api/tradesApi", () => ({
  useGetLockedTradeQuery: () => ({ data: current.detail, isLoading: false, isError: false }),
  useGetTradeHistoryQuery: () => ({ data: { items: [] } }),
  useLazyGetTradeComparisonQuery: () => [compare, { data: comparison.data, isFetching: false, isError: false }] as const,
  usePauseTradeMutation: mutation(),
  useResumeTradeMutation: mutation(),
  useEnterTradeMutation: () => [enter, { isLoading: false }] as const,
  usePreviewEnterMutation: () => [previewEnter] as const,
  usePreviewExitMutation: mutation(),
  useExitTradeMutation: mutation(),
  useArchiveTradeMutation: () => [archive, { isLoading: false }] as const,
  useRollTradeMutation: () => [roll, { isLoading: false }] as const,
  useRecordLegFillMutation: () => [recordFill, { isLoading: false }] as const,
  useReconcileTradeMutation: mutation(),
  useUpdateTradeRulesMutation: mutation(),
}));
vi.mock("../../src/api/tradeAlertsApi", () => ({
  useAcknowledgeTradeAlertMutation: mutation(),
  useDismissTradeAlertMutation: mutation(),
  useSnoozeTradeAlertMutation: mutation(),
  useMarkTradeAlertReadMutation: mutation(),
}));

import { LockedTradeDetailPage } from "../../src/pages/LockedTradeDetailPage";

const LEGS = [
  { action: "BUY", optionType: "CE", strike: 25000, expiry: "2026-10-27", instrumentKey: "a", symbol: "a", ltp: 140, bid: 139, ask: 141, volume: 1, oi: 1, lotSize: 75, entryPrice: 141, iv: 0.14 },
  { action: "SELL", optionType: "CE", strike: 25200, expiry: "2026-10-27", instrumentKey: "b", symbol: "b", ltp: 75, bid: 74, ask: 76, volume: 1, oi: 1, lotSize: 75, entryPrice: 74, iv: 0.13 },
] as LockedTradeDto["legs"];

function trade(): LockedTradeDto {
  return {
    id: "t1", underlyingSymbol: "NIFTY", strategy: "BULL_CALL_SPREAD", expiry: "2026-10-27", nearestExpiry: "2026-10-27", lots: 1, exitedLots: 0, lotSize: 75, legs: LEGS,
    entryNetPerUnit: -67, maxLoss: 5000, maxProfit: 10000, exitPlan: { kind: "DEBIT", entryPerUnit: 67, targetPnl: 4000, stopPnl: -2400 } as never, invalidationLevels: null,
    tradeState: "IDEA", monitorStatus: "WEAKENING", status: "ACTIVE", paused: false,
    snapshot: { lockedAt: "", dataTimestamp: null, opportunityKey: "NIFTY:BULL_CALL_SPREAD@3", spot: 24950, legs: LEGS, entry: { kind: "DEBIT", entryPerUnit: 67, netPremium: -5025 }, score: 82, status: "READY", radarStatus: "READY", confidenceLevel: "HIGH", direction: "UP", marketState: "BULL", regime: { condition: "TRENDING", sentiment: "BULLISH" }, ivMean: 0.135, netGreeks: null, expectedEdge: null, riskRewardRatio: 2, maxProfit: 10000, maxLoss: 5000, breakevens: [25067], marginRequired: 5000, capitalPerLot: 5000, entryTrigger: null, invalidationLevels: null, invalidationConditions: [], eventRisk: null, riskProfile: "MODERATE", lots: 1, dataQuality: { safeMode: null, score: null, issues: [] }, missing: ["net Greeks"] },
    current: null,
    pnl: { value: null, kind: null, asOf: null, note: "Not available - live prices are stale or incomplete." },
    realizedPnl: null, chargesEstimate: 60, peakPnl: 0, peakAt: null, troughPnl: null, troughAt: null, targetReachedAt: null,
    verification: "UNVERIFIED", verifiedAt: null, verificationNote: null, enteredAt: null, entryFills: null, exits: [], outcome: null, expiryOutcome: null, missedProfitEstimate: null,
    alertRules: null, effectiveRules: { targetPnl: 4000, stopPnl: -2400, protectArmPnl: 2000, giveBackPercent: 40, lossAlertPnl: -1800, expiryReminderHours: [48, 24, 4, 1] },
    dataStale: false, lastQuoteAt: null, lockedAt: "2026-10-12T05:00:00.000Z", closedAt: null, closeReason: null, updatedAt: "2026-10-12T05:00:00.000Z", pendingAlerts: 0, pendingSeverity: null,
  };
}

const COMPARE_BASE: TradeComparisonDto = {
  original: { lockedAt: "2026-10-12T05:00:00.000Z", dataTimestamp: null, strategy: "BULL_CALL_SPREAD", legs: LEGS, entryValuePerUnit: 67, maxProfit: 10000, maxLoss: 5000, riskRewardRatio: 2, score: 82, confidenceLevel: "HIGH", expectedEdge: null },
  originalNow: { evaluatedAt: "2026-10-12T06:00:00.000Z", valuePerUnit: 50, pnl: -1275, pnlKind: "SIMULATED", dataStale: false, monitorStatus: "WEAKENING", stillOffered: false, currentScoreSameStrategy: 60, reasons: ["Radar score 82 -> 60"] },
  assumptions: [{ name: "Market state", then: "BULL", now: "RANGE", changed: true }],
  alternative: null,
  noAlternativeReason: "No suitable alternative currently available.",
  note: "A newer setup is not guaranteed to be better. Your locked strategy is never changed.",
};

function Where() {
  return <span data-testid="where">{useLocation().pathname}</span>;
}
const renderPage = (path = "/trades/t1") => render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/trades/:id" element={<LockedTradeDetailPage />} /></Routes><Where /></MemoryRouter>);

beforeEach(() => {
  vi.clearAllMocks();
  current.detail = { trade: trade(), alerts: [] };
  comparison.data = undefined;
});

describe("LockedTradeDetailPage", () => {
  it("shows the frozen original and records what was missing at lock", () => {
    renderPage();
    expect(screen.getByText("Original recommendation (historical)")).toBeInTheDocument();
    expect(screen.getAllByText("BUY 25,000 CE").length).toBeGreaterThan(0);
    expect(screen.getByText(/Data gaps at lock: net Greeks/)).toBeInTheDocument();
    expect(screen.getByText("Not available")).toBeInTheDocument();
  });

  it("says plainly when no alternative qualifies", () => {
    comparison.data = COMPARE_BASE;
    renderPage();
    expect(screen.getByText("No suitable alternative currently available.")).toBeInTheDocument();
    expect(screen.getByText("Market state (changed)")).toBeInTheDocument();
    expect(screen.getByText(/not guaranteed to be better/)).toBeInTheDocument();
  });

  it("shows a validated alternative separately from the untouched original", () => {
    comparison.data = {
      ...COMPARE_BASE,
      noAlternativeReason: null,
      alternative: { strategy: "IRON_CONDOR", legs: LEGS, expiry: "2026-10-27", kind: "CREDIT", entryPerUnit: 40, maxProfit: 3000, maxLoss: 4500, riskRewardRatio: 0.67, estimatedCosts: 120, score: 78, status: "READY", radarStatus: "READY", confidenceLevel: "MEDIUM", expectedEdge: null, entryTrigger: null, reason: "", invalidationConditions: [], whyDifferent: ["Different structure: iron condor instead of bull call spread"] },
    };
    renderPage();
    expect(screen.getByText("Updated alternative (separate)")).toBeInTheDocument();
    expect(screen.getByText("Iron Condor")).toBeInTheDocument();
    expect(screen.getByText(/Different structure: iron condor/)).toBeInTheDocument();
    expect(screen.getByText("Original (as locked)")).toBeInTheDocument();
  });

  const openEnterPopup = async () => {
    enter.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    previewEnter.mockImplementation(({ fills, priceSource }) => ({ unwrap: () => Promise.resolve({ lots: 1, fills: fills ?? [], netPerUnit: -69, netTotal: -5175, chargesEstimate: 60, maxLoss: 5000, pricesSource: fills ? "YOURS" : priceSource === "LOCK" ? "LOCK" : "MARKET" }) }));
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "I placed this trade" }));
    const dialog = screen.getByRole("dialog", { name: "I placed this trade" });
    return { dialog, record: within(dialog).getByRole("button", { name: "Record entry" }) };
  };

  it("marking as entered defaults to the lock-time prices and shows when it was locked", async () => {
    const { dialog, record } = await openEnterPopup();
    expect(record).toBeDisabled();
    expect(within(dialog).getByRole("radio", { name: /At the lock price/ })).toBeChecked();
    expect(dialog).toHaveTextContent(/BUY 25,000 CE at .*141.*SELL 25,200 CE at .*74/);

    await userEvent.click(within(dialog).getByLabelText("Yes, I placed it"));
    expect(await within(dialog).findByText("₹5,175", {}, { timeout: 2000 })).toBeInTheDocument();
    expect(previewEnter).toHaveBeenLastCalledWith({ id: "t1", lots: 1, priceSource: "LOCK" });
    await waitFor(() => expect(record).toBeEnabled());
    await userEvent.click(record);
    expect(enter).toHaveBeenCalledWith({ id: "t1", lots: 1, priceSource: "LOCK" });
  });

  it("marking as entered at a different price needs an explicit confirmation and a price for every leg", async () => {
    const { dialog, record } = await openEnterPopup();
    expect(enter).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByLabelText("Yes, I placed it"));
    await userEvent.click(within(dialog).getByRole("radio", { name: /At a different price/ }));
    await userEvent.clear(within(dialog).getByLabelText("Price for BUY 25,000 CE"));
    expect(record).toBeDisabled();
    await userEvent.type(within(dialog).getByLabelText("Price for BUY 25,000 CE"), "142");
    await userEvent.clear(within(dialog).getByLabelText("Price for SELL 25,200 CE"));
    await userEvent.type(within(dialog).getByLabelText("Price for SELL 25,200 CE"), "73");
    expect(await within(dialog).findByText("₹5,175", {}, { timeout: 2000 })).toBeInTheDocument();
    await waitFor(() => expect(record).toBeEnabled());

    await userEvent.click(record);
    expect(enter).toHaveBeenCalledWith({ id: "t1", lots: 1, fills: [{ index: 0, price: 142 }, { index: 1, price: 73 }] });
    expect(await screen.findByRole("dialog", { name: "Entry recorded" })).toBeInTheDocument();
  });

  it("asks the server for the comparison only when requested", async () => {
    renderPage();
    expect(compare).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Compare now" }));
    expect(compare).toHaveBeenCalledWith("t1");
  });

  it("shows the recommendation with prediction before/after, risk from here, what changed and what would change it", () => {
    const t = trade();
    current.detail = {
      trade: {
        ...t,
        snapshot: { ...t.snapshot!, prediction: { direction: "UP", probabilityUp: 0.7, directionConfidence: 65, summary: "Bullish trend" } },
        current: {
          evaluatedAt: "2026-10-12T05:00:00.000Z", marketOpen: true, monitorStatus: "INVALID", reasons: ["Prediction turned bearish"], pnl: -600, pnlMid: -500, pnlKind: "SIMULATED", reliable: true, valuePerUnit: 59, entryValuePerUnit: 67,
          spot: 24800, ivChangePercent: 3, netDelta: 20, remainingRiskReward: 2.2, hoursToExpiry: 200, oldestQuoteAt: "2026-10-12T05:00:00.000Z", missingLegs: [], staleLegs: [], legs: [], radar: null,
          prediction: { direction: "DOWN", probabilityUp: 0.3, directionConfidence: 60, summary: "Bearish turn", at: "2026-10-12T05:00:00.000Z" },
          recommendation: {
            action: "INVALIDATED", headline: "Thesis invalidated", whatChanged: ["Prediction turned bearish (60/100 confidence) - against this bullish position"], whyItMatters: "The reason for this position is no longer supported.",
            signals: ["Prediction: Bearish - 60/100 confidence"], risk: { pnl: -600, remainingUpside: 9500, remainingDownside: 4300, rewardRisk: 2.21 },
            invalidatesIf: ["Spot below 24700"], view: { original: "Bullish", current: "Bearish" }, confidence: { original: 70, current: 30 }, dataAsOf: "2026-10-12T05:00:00.000Z", freshnessSeconds: 4,
          },
        },
      },
      alerts: [],
    };
    renderPage();
    const panel = screen.getByRole("region", { name: "Recommendation" });
    expect(panel).toHaveTextContent("Invalidated - don't enter"); // an idea, not a position: nothing to exit
    expect(panel).toHaveTextContent("Bullish → Bearish");
    expect(panel).toHaveTextContent("70% → 30%");
    expect(panel).toHaveTextContent("At lock: Bullish trend");
    expect(panel).toHaveTextContent("Remaining theoretical loss");
    expect(panel).toHaveTextContent("Spot below 24700");
    expect(panel).toHaveTextContent("Prediction turned bearish");
    expect(panel).toHaveTextContent("Model estimates, not certainties");
  });

  it("an Exit recommendation on an entered position offers closing it right there", async () => {
    const t = trade();
    current.detail = {
      trade: {
        ...t,
        tradeState: "ENTERED",
        current: {
          evaluatedAt: "2026-10-12T08:25:00.000Z", marketOpen: true, monitorStatus: "REVIEW_REQUIRED", reasons: ["Time stop passed"], pnl: -3363, pnlMid: -3300, pnlKind: "ESTIMATED", reliable: true, valuePerUnit: 79, entryValuePerUnit: 89.5,
          spot: 22380, ivChangePercent: null, netDelta: null, remainingRiskReward: null, hoursToExpiry: 25, oldestQuoteAt: "2026-10-12T08:25:00.000Z", missingLegs: [], staleLegs: [], legs: [], radar: null, prediction: null,
          recommendation: {
            action: "EXIT", headline: "Exit - the plan says close", whatChanged: ["Time stop passed"], whyItMatters: "A rule of the plan you locked says close now.", signals: [], risk: { pnl: -3363, remainingUpside: null, remainingDownside: null, rewardRisk: null },
            invalidatesIf: [], view: { original: "Bullish", current: "No fresh prediction" }, confidence: { original: null, current: null }, dataAsOf: "2026-10-12T08:25:00.000Z", freshnessSeconds: 3,
          },
        },
      },
      alerts: [],
    };
    renderPage();
    const panel = screen.getByRole("region", { name: "Recommendation" });
    expect(panel).toHaveTextContent("Exit - the plan says close");
    await userEvent.click(within(panel).getByRole("button", { name: "Record a broker close" }));
    expect(screen.getByRole("dialog", { name: "Record a broker close" })).toBeInTheDocument();
  });

  it("Book partial profit offers booking the suggested lots, and shows the net P&L and target progress", async () => {
    const t = trade();
    current.detail = {
      trade: {
        ...t,
        lots: 2,
        tradeState: "ENTERED",
        current: {
          evaluatedAt: "2026-10-12T08:25:00.000Z", marketOpen: true, monitorStatus: "PROFIT_TARGET_REACHED", reasons: ["Target 1 reached"], pnl: 4200, pnlMid: 4250, pnlKind: "ESTIMATED", reliable: true, valuePerUnit: 95, entryValuePerUnit: 67,
          spot: 25100, ivChangePercent: null, netDelta: null, remainingRiskReward: null, hoursToExpiry: 200, oldestQuoteAt: "2026-10-12T08:25:00.000Z", missingLegs: [], staleLegs: [], legs: [], radar: null, prediction: null,
          recommendation: {
            action: "BOOK_PARTIAL", headline: "Book partial profit", whatChanged: ["Target 1 reached"], whyItMatters: "Target 1 is reached.", signals: [],
            risk: { pnl: 4200, remainingUpside: null, remainingDownside: null, rewardRisk: null, netPnl: 4080, targetProgressPercent: 102, chargesBreakdown: { brokerage: 80, stt: 18, exchange: 9, sebi: 0, gst: 16, stampDuty: 1, total: 124 } }, bookLots: 1,
            execution: ["Close 1 of 2 lots on every leg alike, so what stays open is still the same Bull Call Spread."], exceptions: ["With strong momentum you may keep more lots open - but they must still trail."],
            invalidatesIf: [], view: { original: "Bullish", current: "Bullish" }, confidence: { original: null, current: null }, dataAsOf: "2026-10-12T08:25:00.000Z", freshnessSeconds: 3,
          },
        },
      },
      alerts: [],
    };
    renderPage();
    const panel = screen.getByRole("region", { name: "Recommendation" });
    expect(panel).toHaveTextContent("Book partial profit");
    expect(panel).toHaveTextContent("After charges");
    expect(panel).toHaveTextContent("102%");
    expect(panel).toHaveTextContent("Charges in and out (est.) ₹124");
    expect(panel).toHaveTextContent(/STT\s*₹18/);
    expect(panel).toHaveTextContent("How to act on it");
    expect(panel).toHaveTextContent("Close 1 of 2 lots on every leg alike");
    expect(panel).toHaveTextContent("Conditions and cautions");
    await userEvent.click(within(panel).getByRole("button", { name: "Record close of 1 lot" }));
    const dialog = screen.getByRole("dialog", { name: "Record a broker close" });
    expect(within(dialog).getByRole("radio", { name: /Yes - part of it/ })).toBeChecked();
    expect(within(dialog).getByLabelText("Lots closed (number)")).toHaveValue("1");
  });

  it("a Compare alternatives link runs the comparison straight away", () => {
    renderPage("/trades/t1?compare=1");
    expect(compare).toHaveBeenCalledWith("t1");
  });

  it("a Mark as exited link opens the close popup for an entered position only", () => {
    current.detail = { trade: { ...trade(), tradeState: "ENTERED" }, alerts: [] };
    const view = renderPage("/trades/t1?action=exit");
    expect(screen.getByRole("dialog", { name: "Record a broker close" })).toBeInTheDocument();
    view.unmount();
    current.detail = { trade: trade(), alerts: [] };
    renderPage("/trades/t1?action=exit");
    expect(screen.queryByRole("dialog", { name: "Record a broker close" })).not.toBeInTheDocument();
  });

  it("lists other underlyings with switching cost and edge after switching, and says why others were left out", () => {
    current.detail.trade.tradeState = "ENTERED";
    comparison.data = {
      ...COMPARE_BASE,
      switching: { exitCostCurrent: 120, tradeState: "ENTERED", note: "Estimated charges plus half the bid/ask spread to close your legs now." },
      crossAlternatives: [
        { symbol: "TCS", strategy: "BULL_CALL_SPREAD", label: "Bull Call Spread", lean: "UP", modelFit: 88, confidenceLevel: "HIGH", prediction: { direction: "UP", directionConfidence: 70 }, maxLoss: 5000, maxProfit: 9000, riskRewardRatio: 1.8, edgePerRisk: 0.3, netEdge: 1500, roundTripCosts: 90, entrySpreadCost: 175, switchCost: 295, edgeAfterSwitch: 1205, worstSpreadPercent: 3.2, expiry: "2026-10-27", why: ["Model fit 88 vs 70 for your position"], uncertainties: ["Different underlying (TCS) - a different market and event risk."], link: "/opportunity/TCS/BULL_CALL_SPREAD" },
      ],
      excludedAlternatives: [{ symbol: "INFY", label: "Bull Call Spread", reason: "wide bid/ask spread (67%)" }],
    };
    renderPage();
    expect(screen.getByRole("link", { name: "TCS · Bull Call Spread" })).toHaveAttribute("href", "/opportunity/TCS/BULL_CALL_SPREAD");
    expect(screen.getByText("₹295")).toBeInTheDocument();
    expect(screen.getByText("₹1,205")).toBeInTheDocument();
    expect(screen.getByText(/Different underlying \(TCS\)/)).toBeInTheDocument();
    expect(screen.getByText(/INFY · Bull Call Spread: wide bid\/ask spread/)).toBeInTheDocument();
    expect(screen.getByText(/Leaving your position now: about ₹120/)).toBeInTheDocument();
  });
});

describe("QA workbook fixes - partial fills, capital, roll, controls, comparison", () => {
  const entered = (o: Partial<LockedTradeDto> = {}): LockedTradeDto => ({ ...trade(), lockKind: "STRATEGY", tradeState: "ENTERED", ...o });
  const evaluation = (legs: NonNullable<LockedTradeDto["current"]>["legs"]): NonNullable<LockedTradeDto["current"]> => ({
    evaluatedAt: "2026-10-13T05:30:00.000Z", marketOpen: true, monitorStatus: "MONITORING", reasons: [], pnl: 300, pnlMid: 320, pnlKind: "ESTIMATED", reliable: true, valuePerUnit: 71, entryValuePerUnit: 67,
    spot: 25010, ivChangePercent: null, netDelta: null, remainingRiskReward: null, hoursToExpiry: 200, oldestQuoteAt: "2026-10-13T05:30:00.000Z", missingLegs: [], staleLegs: [], legs, radar: null, prediction: null, recommendation: null,
  } as NonNullable<LockedTradeDto["current"]>);

  /** Opens the entry popup with "Yes, I placed it" ticked; `extra` adds fields to every preview the server returns. */
  const openEnter = async (extra: (args: { fills?: Array<{ index: number; price: number; lots?: number }> }) => object) => {
    enter.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    previewEnter.mockImplementation((args) => ({ unwrap: () => Promise.resolve({ lots: 1, fills: args.fills ?? [], netPerUnit: -69, netTotal: -5175, chargesEstimate: 60, maxLoss: 5000, pricesSource: args.fills ? "YOURS" : args.priceSource === "LOCK" ? "LOCK" : "MARKET", ...extra(args) }) }));
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "I placed this trade" }));
    const dialog = screen.getByRole("dialog", { name: "I placed this trade" });
    await userEvent.click(within(dialog).getByLabelText("Yes, I placed it"));
    return { dialog, record: within(dialog).getByRole("button", { name: "Record entry" }) };
  };

  it("L-09 only part of the strategy filled: per-leg lots go to the server and the popup says the risk is not capped", async () => {
    const { dialog, record } = await openEnter(({ fills }) => {
      const legLots = fills?.map((f) => f.lots ?? 1);
      return { legLots: legLots ?? null, legged: !!legLots?.some((n) => n < 1), maxLoss: legLots?.some((n) => n < 1) ? null : 5000 };
    });
    await userEvent.click(within(dialog).getByRole("radio", { name: /At a different price/ }));
    await userEvent.click(within(dialog).getByLabelText(/Only part of it filled/));
    await userEvent.clear(within(dialog).getByLabelText("Lots filled for SELL 25,200 CE"));
    await userEvent.type(within(dialog).getByLabelText("Lots filled for SELL 25,200 CE"), "0");
    expect(await within(dialog).findByText(/Only part of the strategy is filled \(BUY 25,000 CE: 1 of 1, SELL 25,200 CE: 0 of 1\)/, {}, { timeout: 2000 })).toBeInTheDocument();
    expect(dialog).toHaveTextContent("not capped while legged");
    await waitFor(() => expect(record).toBeEnabled());
    await userEvent.click(record);
    expect(enter).toHaveBeenCalledWith({ id: "t1", lots: 1, fills: [{ index: 0, price: 141, lots: 1 }, { index: 1, price: 74, lots: 0 }] });
  });

  it("G-12 more than the capital in the profile: it is recorded only after an explicit 'I really placed it'", async () => {
    const note = "Needs about ₹60,000 - more than the ₹50,000 capital in your profile.";
    const { dialog, record } = await openEnter(() => ({ capital: { required: 60000, capital: 50000, overCapital: true, riskPercent: 10, maxRiskPercent: 2, overRiskLimit: true, note } }));
    expect(await within(dialog).findByText(note, {}, { timeout: 2000 })).toBeInTheDocument();
    expect(record).toBeDisabled();
    await userEvent.click(within(dialog).getByLabelText("I really placed it - record it anyway"));
    await waitFor(() => expect(record).toBeEnabled());
    await userEvent.click(record);
    expect(enter).toHaveBeenCalledWith({ id: "t1", lots: 1, priceSource: "LOCK", confirmOverCapital: true });
  });

  it("L-12 roll / replace: locks the current setup, closes this one, and opens the new trade", async () => {
    current.detail = { trade: entered(), alerts: [] };
    roll.mockReturnValue({ unwrap: () => Promise.resolve({ from: { id: "t1" }, to: { id: "t2" } }) });
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Roll / replace" }));
    const dialog = screen.getByRole("dialog", { name: "Roll / replace this trade?" });
    expect(dialog).toHaveTextContent("Records this position as closed at current market prices.");
    expect(dialog).toHaveTextContent("TradeBuddy never places orders");
    await userEvent.click(within(dialog).getByLabelText(/I have already placed the new trade/));
    await userEvent.click(within(dialog).getByRole("button", { name: "Roll to the current setup" }));
    expect(roll).toHaveBeenCalledWith({ id: "t1", entered: true });
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/trades/t2"));
  });

  it("L-09 a legged position: a banner, filled lots per leg, and recording the rest of a leg", async () => {
    current.detail = { trade: entered({ legged: true, legLots: [1, 0] }), alerts: [] };
    recordFill.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    renderPage();
    const banner = screen.getByRole("region", { name: "Partly filled position" });
    expect(banner).toHaveTextContent("SELL 25,200 CE: 0 of 1 lots");
    expect(screen.getByText("filled 0 of 1 lots")).toBeInTheDocument();
    await userEvent.type(within(banner).getByLabelText("Fill price"), "73");
    await userEvent.click(within(banner).getByRole("button", { name: "Record fill" }));
    expect(recordFill).toHaveBeenCalledWith({ id: "t1", index: 1, lots: 1, price: 73 });
    expect(await within(banner).findByText("Fill recorded.")).toBeInTheDocument();
  });

  it("R-10 / R-11 missing risk controls, the roll lineage and rule or settings changes are shown on the trade", () => {
    current.detail = {
      trade: entered({ rolledFrom: "t0", rulesetVersion: "2026.10.01-1", currentRulesetVersion: "2026.10.13-2", settingsChangedSinceLock: ["Profit give-back % 35 -> 25"] }),
      alerts: [],
      missingControls: ["No capital set in your profile - position sizes can't be checked against it."],
    };
    renderPage();
    const controls = screen.getByRole("region", { name: "Missing risk controls" });
    expect(controls).toHaveTextContent("No capital set in your profile");
    expect(within(controls).getByRole("link", { name: "Set them in your preferences" })).toHaveAttribute("href", "/preferences");
    expect(screen.getByRole("link", { name: "an earlier trade" })).toHaveAttribute("href", "/trades/t0");
    expect(screen.getByText(/Your alert settings changed since this was locked: Profit give-back % 35 -> 25/)).toBeInTheDocument();
    // Plain words for the user; the rule versions stay available on hover.
    expect(screen.getByText("Monitoring rules were updated since you locked this - your legs, entry, target and risk limit are unchanged.")).toHaveAttribute("title", "Rules 2026.10.01-1 at lock, 2026.10.13-2 now");
  });

  it("S-06 an entered position shows the P&L of each leg", () => {
    const quote = { bid: 150, ask: 151, ltp: 150, iv: 0.14, delta: 0.5, capturedAt: "2026-10-13T05:30:00.000Z" };
    current.detail = { trade: entered({ current: evaluation([{ ...quote, pnl: 675 }, { ...quote, bid: 80, ask: 81, pnl: -525 }]) }), alerts: [] };
    renderPage();
    expect(screen.getByRole("columnheader", { name: "Leg P&L" })).toBeInTheDocument();
    expect(screen.getByText("+₹675")).toBeInTheDocument();
    expect(screen.getByText("-₹525")).toBeInTheDocument();
  });

  it("S-09 / S-11 the comparison shows what you can still lose, risk vs yours, combined exposure and both expiries", () => {
    comparison.data = {
      ...COMPARE_BASE,
      noAlternativeReason: null,
      currentRiskLeft: 3600,
      alternative: { strategy: "IRON_CONDOR", legs: LEGS, expiry: "2026-11-03", kind: "CREDIT", entryPerUnit: 40, maxProfit: 3000, maxLoss: 4500, riskRewardRatio: 0.67, estimatedCosts: 120, score: 78, status: "READY", radarStatus: "READY", confidenceLevel: "MEDIUM", expectedEdge: null, entryTrigger: null, reason: "", invalidationConditions: [], whyDifferent: [], maxLossDelta: 900, riskNote: "Can lose ₹900 more than your position can still lose." },
      combinedExposure: { underlyingSymbol: "NIFTY", otherPositions: 1, nowDeltaNotional: 800000, afterSwitchDeltaNotional: 1300000, limit: 1000000, note: "Switching would take NIFTY delta exposure over your limit." },
      expiryComparison: { current: { expiry: "2026-10-27", daysLeft: 14, thetaPerDay: -310, events: [] }, alternative: { expiry: "2026-11-03", daysLeft: 21, thetaPerDay: 180, events: ["RBI policy (2026-10-30)"] }, note: "The alternative runs a week longer and holds through RBI policy." },
      crossAlternatives: [
        { symbol: "TCS", strategy: "BULL_CALL_SPREAD", label: "Bull Call Spread", lean: "UP", modelFit: 88, confidenceLevel: "HIGH", prediction: null, maxLoss: 3000, maxProfit: 9000, riskRewardRatio: 3, edgePerRisk: 0.3, netEdge: 1500, roundTripCosts: 90, entrySpreadCost: 175, switchCost: 295, edgeAfterSwitch: 1205, worstSpreadPercent: 3.2, maxLossDelta: -600, expiry: "2026-10-27", why: [], uncertainties: [], link: "/opportunity/TCS/BULL_CALL_SPREAD" },
      ],
    };
    renderPage();
    expect(screen.getByText("Remaining theoretical loss (open lots)").parentElement).toHaveTextContent("₹3,600");
    expect(screen.getByText("Can lose ₹900 more than your position can still lose.")).toBeInTheDocument();
    expect(screen.getByText("NIFTY exposure with your other positions").parentElement).toHaveTextContent("Switching would take NIFTY delta exposure over your limit.");
    const expiries = screen.getByText("Expiry - yours vs the alternative").parentElement!;
    expect(expiries).toHaveTextContent("2026-10-27 · 14d");
    expect(expiries).toHaveTextContent("Before the alternative's expiry: RBI policy (2026-10-30)");
    expect(screen.getByRole("columnheader", { name: "Risk vs yours" })).toBeInTheDocument();
    expect(screen.getByText("-₹600")).toBeInTheDocument();
  });

  it("L-06 releasing a lock records why", async () => {
    archive.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Stop monitoring" }));
    const dialog = screen.getByRole("dialog", { name: "Stop monitoring this trade?" });
    await userEvent.click(within(dialog).getByLabelText("Locked by mistake / testing"));
    await userEvent.click(within(dialog).getByRole("button", { name: "Stop monitoring" }));
    expect(archive).toHaveBeenCalledWith({ id: "t1", reason: "Locked by mistake / testing" });
  });
});


describe("comparison state consistency", () => {
  it("hides an idea comparison when the position has since been entered", () => {
    current.detail.trade.tradeState = "ENTERED";
    comparison.data = { ...COMPARE_BASE, switching: { tradeState: "IDEA", exitCostCurrent: 0, note: "Idea only - nothing to exit." } };
    renderPage();
    expect(screen.queryByText(/Idea only - nothing to exit/)).not.toBeInTheDocument();
    expect(screen.getByText(/Position changed/)).toBeInTheDocument();
  });
  it("hides a comparison for the old quantity after a partial exit", () => {
    current.detail.trade.tradeState = "ENTERED";
    current.detail.trade.lots = 2;
    current.detail.trade.exitedLots = 1;
    comparison.data = { ...COMPARE_BASE, position: { id: "t1", tradeState: "ENTERED", lots: 2, exitedLots: 0 } };
    renderPage();
    expect(screen.getByText(/Position changed/)).toBeInTheDocument();
  });
});
