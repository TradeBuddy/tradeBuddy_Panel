import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { SignalDetailDto, SignalListDto, SignalRowDto, SignalSummaryDto } from "../../src/api/futuresApi";

/** Deterministic fixtures - not production data. */
const listArgs = vi.fn();
const summary = (o: Partial<SignalSummaryDto> = {}): SignalSummaryDto => ({
  issued: 31, triggered: 21, pendingEntry: 0, active: 5, evaluated: 16, untriggered: 1, invalidated: 9, ambiguous: 0, noData: 0, wins: 9, losses: 7, breakeven: 0,
  winRate: 56.3, entryTriggerRate: 67.7, t1HitRate: 37.5, t2HitRate: 18.8, t3HitRate: 0, stopRate: 0, profitFactor: 4.25, expectancy: 3819, avgGrossR: 0.506, avgNetR: 0.464,
  totalNetR: 7.419, grossPnl: 64777, charges: 3670, netPnl: 61106, avgProfit: 8881, avgLoss: -2688, avgHoldingMinutes: 139, maxDrawdownR: 2.1, maxConsecutiveLosses: 3,
  dataCoverage: 100, dueForEvaluation: 26, sampleSize: 16, sampleLabel: "Insufficient sample", ...o,
});
const row = (o: Partial<SignalRowDto> = {}): SignalRowDto => ({
  id: "sig1", issuedAt: "2026-11-27T07:19:00.000Z", instrument: "SHRIRAMFIN", contract: "SHRIRAMFIN FUT 29 DEC 26", instrumentKey: "NSE_FO|1", expiry: "2026-12-29", contractMonth: "CURRENT",
  profile: "INTRADAY", direction: "SELL", strategyId: "FUT-02", strategyVersion: 1, modelVersion: "futures-rules-v1", entryMin: 947, entryMax: 948, suggestedEntry: 947.5, stopLoss: 952,
  target1: 942, target2: 937, target3: 932, confidence: 81, spotAtIssue: 945, futuresAtIssue: 947.6, lotSize: 825, lots: 1, marketRegime: "STRONG_BEARISH", validUntil: null,
  deadline: "2026-11-27T10:00:00.000Z", entryType: "LIMIT_ZONE", exitPolicy: null, legacy: false, lifecycle: "EVALUATED", entryStatus: "TRIGGERED", outcome: "T2_HIT", isFinal: true,
  reasonCode: null, entryAt: "2026-11-27T07:20:00.000Z", entryPrice: 947.26, entrySlippage: -0.19, t1Hit: true, t1At: "2026-11-27T07:40:00.000Z", t2Hit: true, t2At: "2026-11-27T08:10:00.000Z",
  t3Hit: false, t3At: null, highestTarget: 2, exitAt: "2026-11-27T08:10:00.000Z", exitPrice: 937.19, exitReason: "TARGET", holdingMinutes: 50, riskPerUnit: 4.74, riskPerLot: 3910,
  totalRisk: 3910, rrT1: 1.1, rrT2: 2.1, rrT3: 3.2, grossPnl: 8307, charges: 290, slippageCost: 330, netPnl: 17217.48, grossR: 2.55, netR: 2.488, mfePoints: 10.4, maePoints: 1.2,
  mfePct: 1.1, maePct: 0.13, mfeR: 2.2, maeR: 0.25, mfeAt: null, maeAt: null, maxUnrealisedProfit: 8580, maxUnrealisedLoss: 990, dataSource: "FUTURES_CONTRACT_CANDLES",
  dataTimeframe: "1minute", barsUsed: 144, engineVersion: "futures-signal-eval-v2", retryCount: 0, lastError: null, lastEvaluatedAt: null, lastSuccessAt: null, evaluationDelayMinutes: null, ...o,
});
const list: SignalListDto = { total: 2, page: 1, pageSize: 25, items: [row(), row({ id: "sig2", instrument: "TRENT", direction: "BUY", outcome: "NO_DATA", lifecycle: "NO_DATA", netR: null, netPnl: null, grossR: null, reasonCode: "HISTORICAL_CANDLES_MISSING", highestTarget: 0 })], summary: summary(), scope: { note: "Summary covers every signal matching these filters (all pages)." } };
const detail: SignalDetailDto = {
  signal: row(), params: { issuedAt: "2026-11-27T07:19:00.000Z", validUntil: "2026-11-27T07:49:00.000Z", deadline: "2026-11-27T10:00:00.000Z", expiryAt: null, exitPolicy: { kind: "FULL_T2", version: "exit-v1" }, execution: { slippageBps: 2, version: "exec-v1" } },
  events: [{ type: "ISSUED", at: "2026-11-27T07:19:00.000Z", price: 947.6, detail: null }, { type: "ENTRY_TRIGGERED", at: "2026-11-27T07:20:00.000Z", price: 947.26, detail: null }, { type: "T1_HIT", at: "2026-11-27T07:40:00.000Z", price: 942, detail: null }],
  exits: [], explanation: { conditions: [{ name: "Short build-up", passed: true, required: true, detail: "daily OI SHORT_BUILDUP" }, { name: "RSI below 45", passed: false, required: false, detail: "RSI 47" }], score: null, riskChecks: [], supporting: [], contradictory: [], missing: [] },
  candles: { timeframe: "1minute", source: "FUTURES_CONTRACT_CANDLES", bars: [0, 1, 2, 3].map((k) => ({ time: Date.parse("2026-11-27T07:19:00.000Z") + k * 60_000, open: 947 - k, high: 948 - k, low: 946 - k, close: 946.5 - k, volume: 10 })) },
  labels: { hypothetical: "Hypothetical evaluation of the published signal (not a paper or real trade)." },
};

vi.mock("../../src/api/futuresApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../src/api/futuresApi")>()),
  useGetFuturesStatusQuery: () => ({ data: { enabled: true, features: { FUTURES_ENABLED: true, FUTURES_PREDICTION_ENABLED: true } }, isLoading: false }),
  useGetFuturesSignalsQuery: (args: unknown) => { listArgs(args); return { data: list, isLoading: false }; },
  useGetFuturesSignalQuery: () => ({ data: detail, isLoading: false }),
  useGetFuturesSignalAnalyticsQuery: () => ({ data: { summary: summary(), strategyPerformance: [{ key: "FUT-02 v1", ...summary({ issued: 16, evaluated: 9, profitFactor: null }) }], byProfile: [], targetAnalysis: { eligible: 16, t1HitRate: 37.5, t2HitRate: 18.8, t3HitRate: 0, stopBeforeT1: null, t1ThenStop: null, t2ThenStop: null, avgMinutesToT1: 25, avgMinutesToT2: null, avgMinutesToT3: null, avgMfeR: 1.2, avgMaeR: 0.4, byStrategy: [] }, profitability: {} as never, signalQuality: {} as never }, isLoading: false }),
  useGetFuturesSignalHealthQuery: () => ({ data: undefined }),
}));

const { FuturesSignalsPage } = await import("../../src/pages/FuturesSignalsPage");
beforeEach(() => { localStorage.clear(); listArgs.mockClear(); });
const page = () => render(<MemoryRouter><FuturesSignalsPage /></MemoryRouter>);

describe("Futures signal history", () => {
  it("the summary covers the filtered set (all pages) with sample size; missing values read N/A, not 0", () => {
    page();
    const s = within(screen.getByRole("region", { name: "Signal summary" }));
    expect(s.getByText("Issued").nextSibling).toHaveTextContent("31");
    expect(s.getByText("Win rate").nextSibling).toHaveTextContent("56.3%");
    expect(s.getByText(/Insufficient sample/)).toBeInTheDocument();
    expect(s.getByText(/every signal matching these filters/)).toBeInTheDocument();
    const rows = screen.getAllByRole("row");
    expect(within(rows[1]).getByText("T2 Hit")).toBeInTheDocument();
    expect(within(rows[2]).getAllByText("N/A").length).toBeGreaterThan(0); // no-data row: no R, no P&L
  });

  it("filters go to the server (and back to page 1); columns can be added", async () => {
    const user = userEvent.setup();
    page();
    await user.selectOptions(screen.getByLabelText("Profile"), "SWING");
    expect(listArgs).toHaveBeenLastCalledWith(expect.objectContaining({ profile: "SWING", page: 1, pageSize: 25 }));
    await user.click(screen.getByRole("button", { name: "Columns" }));
    await user.click(within(screen.getByRole("group", { name: "Visible columns" })).getByLabelText("Charges"));
    expect(screen.getByRole("columnheader", { name: "Charges" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Sort by Net R" }));
    expect(listArgs).toHaveBeenLastCalledWith(expect.objectContaining({ sort: "netR" }));
  });

  it("a row opens the details: levels, chart, timeline and only the conditions recorded at issue", async () => {
    const user = userEvent.setup();
    page();
    await user.click(screen.getAllByRole("button", { name: /View signal SHRIRAMFIN/ })[0]);
    const d = within(screen.getByRole("dialog"));
    expect(d.getByText(/Hypothetical evaluation/)).toBeInTheDocument();
    expect(d.getByRole("img", { name: /SHRIRAMFIN FUT 29 DEC 26 1minute candles/ })).toBeInTheDocument();
    const timeline = within(d.getByRole("region", { name: "Timeline" }));
    expect(timeline.getByText("Entry Triggered")).toBeInTheDocument();
    expect(timeline.getByText("T1 Hit")).toBeInTheDocument();
    expect(d.getByText(/Short build-up/)).toBeInTheDocument();
    expect(d.getByText(/RSI below 45 - RSI 47 \(optional\)/)).toBeInTheDocument();
  });

  it("strategy performance compares strategy versions with sample size; an undefined profit factor is N/A", async () => {
    const user = userEvent.setup();
    page();
    await user.click(screen.getByRole("tab", { name: "Strategy performance" }));
    const t = within(screen.getByRole("region", { name: "By strategy and version" }));
    expect(t.getByText("FUT-02 v1")).toBeInTheDocument();
    expect(t.getAllByText("N/A").length).toBeGreaterThan(0);
  });
});
