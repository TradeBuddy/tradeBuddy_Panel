import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { OptionsBacktestStats, OptionsSymbolBacktestDto, OptionsValidationDto, RealPriceBacktestDto, RealPriceGroupDto } from "../../src/api/optionsBacktestApi";

const stats = (o: Partial<OptionsBacktestStats> = {}): OptionsBacktestStats => ({
  decisions: 100, calls: 85, abstentions: 15, directionHitRate: 0.4471, expectedRangeHitRate: 0.63, trades: 85, winRate: 0.4, totalPnlPercent: -10.9192,
  avgPnlPercent: -0.1285, maxDrawdownPercent: 12.28, tailLossPercent: -0.6549, brierScore: 0.2632, lowSample: false, grossPnlPercent: -9.3822, costsPercent: 1.5363,
  expectancyPercent: -0.1285, avgWinPercent: 0.4172, avgLossPercent: -0.4922, profitFactor: 0.5651, sharpe: -1.7572, sortino: -2.2451, maxConsecutiveLosses: 11, avgHoldingDays: 5, tStat: -2.282, ...o,
});
// Real NIFTY result from the existing options backtest (local, 26 Nov 2026), trimmed.
const nifty: OptionsSymbolBacktestDto = {
  symbol: "NIFTY", bars: 270,
  windows: [{ trainFrom: "2025-12-09", trainTo: "2026-06-05", testFrom: "2026-06-08", testTo: "2026-07-06", chosenParams: {}, trainHitRate: 0.6143, validationHitRate: 0.4762 }],
  outOfSample: stats(), byStrategy: { LONG_CALL: stats({ trades: 12, expectancyPercent: -0.31 }) }, byRegime: { BULL_NORMAL_VOL: stats({ trades: 20 }) },
  calibration: [{ from: 0.5, to: 0.6, decisions: 40, predictedUp: 0.55, realizedUp: 0.45 }],
  baselines: [{ name: "ALWAYS_BULL_CALL_SPREAD", stats: stats({ expectancyPercent: -0.0662, profitFactor: 0.7985 }) }],
  overfitting: [], verdict: { verdict: "NO_EDGE", reasons: ["Expectancy after costs is -0.1285% per trade"] },
  assumptions: ["Prediction engine identical to live, fed only with bars up to each decision day (no look-ahead)."], warnings: [],
};
const validation: OptionsValidationDto = {
  symbols: [{ symbol: "NIFTY", bars: 270, verdict: "NO_EDGE", expectancyPercent: -0.1285, trades: 85, warnings: [] }],
  strategies: [
    { strategy: "LONG_CALL", pooled: stats({ trades: 67, expectancyPercent: -0.3079 }), symbolsTested: 3, symbolsPositive: 0, flags: [], verdict: "NO_EDGE", reasons: ["Expectancy after costs is -0.3079% per trade"] },
    { strategy: "IRON_CONDOR", pooled: stats({ trades: 9, lowSample: true, expectancyPercent: 0.05 }), symbolsTested: 3, symbolsPositive: 2, flags: [], verdict: "INCONCLUSIVE", reasons: ["too few trades"] },
  ],
  untested: ["SHORT_STRADDLE", "CALL_RATIO_SPREAD"],
  recommendations: ["Disable LONG_CALL in the strategy config: no out-of-sample edge after costs."],
  assumptions: ["Per window: parameters chosen on the first 75% of the training window."], inactiveSymbolsIncluded: [],
  pricingCheck: { samples: 0, overall: { samples: 0, medianAbsErrorPercent: null, meanBiasPercent: null, medianQuotedSpreadPercent: null } },
};

const zeroSkips = { UNCERTAIN: 0, NO_RANGE: 0, NO_CHAIN: 0, NO_EXPIRY: 0, NO_STRIKES: 0, NO_EXIT_QUOTE: 0, NO_BARS: 0, TOO_RECENT: 0 };
const group = (o: Partial<RealPriceGroupDto> = {}): RealPriceGroupDto => ({
  real: stats({ trades: 0, expectancyPercent: null, profitFactor: null, winRate: null }), modelled: stats({ trades: 0, expectancyPercent: null }),
  verdict: { verdict: "INCONCLUSIVE", reasons: ["Only 0 out-of-sample trades (need 30)"] }, modelError: { trades: 0, meanBiasPercent: null, meanAbsErrorPercent: null }, ...o,
});
// The actual local response today: no option prices recorded yet.
const realEmpty: RealPriceBacktestDto = {
  horizonDays: 5, coverage: { underlyingsWithQuotes: 0, recordedDays: 0, firstDay: null, lastDay: null, decisions: 0, trades: 0, skipped: zeroSkips },
  overall: group(), byStrategy: {}, assumptions: ["Trades are priced on REAL recorded closing quotes"], sampleTrades: [],
};
// Synthetic shape-only fixture for rendering - not a real result.
const realSome: RealPriceBacktestDto = {
  horizonDays: 5,
  coverage: { underlyingsWithQuotes: 2, recordedDays: 12, firstDay: "2026-11-05", lastDay: "2026-11-20", decisions: 14, trades: 9, skipped: { ...zeroSkips, UNCERTAIN: 3, NO_EXIT_QUOTE: 2 } },
  overall: group({ real: stats({ trades: 9, expectancyPercent: -0.21 }), modelled: stats({ trades: 9, expectancyPercent: -0.05 }), modelError: { trades: 9, meanBiasPercent: -0.16, meanAbsErrorPercent: 0.2 } }),
  byStrategy: { BULL_CALL_SPREAD: group({ real: stats({ trades: 5, expectancyPercent: -0.3 }) }) },
  assumptions: ["Trades are priced on REAL recorded closing quotes"],
  sampleTrades: [{
    symbol: "NIFTY", date: "2026-11-10", exitDate: "2026-11-17", strategy: "BULL_CALL_SPREAD", direction: "UP", spot: 24000, exitSpot: 24100, pnlPercent: -0.12, modelledPnlPercent: 0.03, netPerUnit: -28.8,
    legs: [{ action: "BUY", optionType: "CE", strike: 24000, expiry: "2026-11-25", entry: 150, exit: 140, exitSource: "QUOTE" }, { action: "SELL", optionType: "CE", strike: 24300, expiry: "2026-11-25", entry: 60, exit: 70, exitSource: "QUOTE" }],
  }],
};

const validate = vi.fn();
const runReal = vi.fn();
const buildCloses = vi.fn();
let buildState: { data?: unknown; isLoading: boolean; isError?: boolean } = { isLoading: false };
const runOne = vi.fn();
let validationState: { data?: OptionsValidationDto; isLoading: boolean; error?: unknown } = { isLoading: false };
let singleState: { data?: OptionsSymbolBacktestDto; isLoading: boolean; error?: unknown } = { isLoading: false };
let realState: { data?: RealPriceBacktestDto; isLoading: boolean; error?: unknown } = { isLoading: false };
vi.mock("../../src/api/optionsBacktestApi", () => ({
  useValidateOptionsStrategiesMutation: () => [validate, validationState],
  useRunOptionsBacktestMutation: () => [runOne, singleState],
  useRunRealPriceOptionsBacktestMutation: () => [runReal, realState],
  useBuildRealCloseQuotesMutation: () => [buildCloses, buildState],
}));
const { AdminOptionsBacktestPage } = await import("../../src/pages/AdminOptionsBacktestPage");

beforeEach(() => {
  vi.clearAllMocks();
  validationState = { isLoading: false };
  singleState = { isLoading: false };
  realState = { isLoading: false };
  buildState = { isLoading: false };
});

describe("Admin > Options backtest (view onto the existing engine)", () => {
  it("says plainly which modes use modelled premiums and which use recorded prices", () => {
    render(<MemoryRouter><AdminOptionsBacktestPage /></MemoryRouter>);
    expect(screen.getByRole("note")).toHaveTextContent(/use modelled option premiums/);
    expect(screen.getByRole("note")).toHaveTextContent(/prices the app actually recorded/);
  });

  it("real prices with nothing recorded: an honest empty state, no stats table", async () => {
    realState = { data: realEmpty, isLoading: false };
    const user = userEvent.setup();
    render(<MemoryRouter><AdminOptionsBacktestPage /></MemoryRouter>);
    await user.click(screen.getByRole("button", { name: "Real option prices" }));
    await user.click(screen.getByRole("button", { name: "Backtest on real prices" }));
    expect(runReal).toHaveBeenCalledWith({ horizonDays: 5 });
    expect(screen.getByText(/No real option prices are stored yet/)).toBeInTheDocument();
    expect(screen.getByText("npm run options:real-closes -- --backfill")).toBeInTheDocument();
    expect(screen.queryByText("All decisions")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Build closing prices now" }));
    expect(buildCloses).toHaveBeenCalled();
  });

  it("real prices: coverage, real vs modelled per strategy, model bias, skip reasons and leg prices", async () => {
    realState = { data: realSome, isLoading: false };
    const user = userEvent.setup();
    render(<MemoryRouter><AdminOptionsBacktestPage /></MemoryRouter>);
    await user.click(screen.getByRole("button", { name: "Real option prices" }));
    expect(screen.getByText(/2026-11-05 – 2026-11-20/)).toBeInTheDocument();
    const all = screen.getByText("All decisions").closest("tr")!;
    expect(within(all).getByText("-0.210%")).toBeInTheDocument();
    expect(within(all).getByText("-0.050%")).toBeInTheDocument();
    expect(within(all).getByTitle(/Real minus modelled/)).toHaveTextContent("-0.160%");
    expect(screen.getAllByText("Bull Call Spread").length).toBeGreaterThan(0);
    expect(screen.getByText(/3 engine uncertain \(no trade\) · 2 no quote on the exit day/)).toBeInTheDocument();
    expect(screen.getByText(/BUY 24000CE 150→140, SELL 24300CE 60→70/)).toBeInTheDocument();
  });

  it("real prices recorded but no trade possible yet: says why, and shows what a build stored", async () => {
    realState = { data: { ...realEmpty, coverage: { ...realEmpty.coverage, recordedDays: 1, firstDay: "2026-11-26", lastDay: "2026-11-26", underlyingsWithQuotes: 54, quoteSources: { optionHistory: 0, rebuilt: 2987 } } }, isLoading: false };
    buildState = { isLoading: false, data: { built: [{ day: "2026-11-26", source: "DB", quotes: 2987, underlyings: 54, fromSpotSnapshot: 2987, droppedNoSpot: 38 }], stats: { rows: 2987, days: 1, firstDay: "2026-11-26", lastDay: "2026-11-26" } } };
    const user = userEvent.setup();
    render(<MemoryRouter><AdminOptionsBacktestPage /></MemoryRouter>);
    await user.click(screen.getByRole("button", { name: "Real option prices" }));
    expect(screen.getByText(/each trade needs its entry day and an exit day 5 trading days later/)).toBeInTheDocument();
    expect(screen.getByText(/2987 rebuilt from the live feed/)).toBeInTheDocument();
    expect(screen.getByText(/Built 2026-11-26 \(2987 quotes, 54 underlyings\)/)).toBeInTheDocument();
  });

  it("validate all: a verdict per strategy with reasons, untested ones, recommendations never auto-applied, and the unchecked pricing model", async () => {
    validationState = { data: validation, isLoading: false };
    const user = userEvent.setup();
    render(<MemoryRouter><AdminOptionsBacktestPage /></MemoryRouter>);
    await user.click(screen.getByRole("button", { name: "Validate all strategies" }));
    expect(validate).toHaveBeenCalledWith({ horizonDays: 5 });
    const longCall = screen.getByText("Long Call").closest("tr")!;
    expect(within(longCall).getByTitle(/-0.3079% per trade/)).toHaveTextContent("No edge");
    expect(within(longCall).getByText("-0.308%")).toBeInTheDocument();
    expect(within(screen.getByText("Iron Condor").closest("tr")!).getByText("small sample")).toBeInTheDocument();
    expect(screen.getByText(/Not testable with this model: Short Straddle, Call Ratio Spread/)).toBeInTheDocument();
    expect(screen.getByText(/never applied automatically/)).toBeInTheDocument();
    expect(screen.getByText(/the modelled premiums are unchecked/)).toBeInTheDocument();
  });

  it("one symbol: the engine against simple baselines, the verdict and its reason", async () => {
    singleState = { data: nifty, isLoading: false };
    const user = userEvent.setup();
    render(<MemoryRouter><AdminOptionsBacktestPage /></MemoryRouter>);
    await user.click(screen.getByRole("button", { name: "One symbol" }));
    await user.clear(screen.getByLabelText("Symbol"));
    await user.type(screen.getByLabelText("Symbol"), "nifty");
    await user.click(screen.getByRole("button", { name: "Backtest NIFTY" }));
    expect(runOne).toHaveBeenCalledWith({ symbol: "NIFTY", horizonDays: 5 });
    expect(screen.getByText("No edge")).toBeInTheDocument();
    expect(screen.getByText("Expectancy after costs is -0.1285% per trade")).toBeInTheDocument();
    const engine = screen.getByText("The engine (out of sample)").closest("tr")!;
    expect(within(engine).getByText("0.57")).toBeInTheDocument();
    expect(screen.getByText("Baseline: Always Bull Call Spread")).toBeInTheDocument();
  });
});
