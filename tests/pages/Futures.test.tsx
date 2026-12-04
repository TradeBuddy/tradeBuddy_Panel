import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { AdminAuditEntryDto, EngineFlagDto, FuturesFeatureKey, FuturesMarketDataDto, FuturesPredictionDto, FuturesQuoteDto, FuturesRadarDto, FuturesStatusDto } from "../../src/api/futuresApi";

const KEYS: FuturesFeatureKey[] = [
  "FUTURES_ENABLED", "FUTURES_MARKET_DATA_ENABLED", "FUTURES_RADAR_ENABLED", "FUTURES_PREDICTION_ENABLED", "FUTURES_PAPER_TRADING_ENABLED",
  "FUTURES_BACKTEST_ENABLED", "FUTURES_ML_ENABLED", "FUTURES_HEDGING_ENABLED", "FUTURES_ROLLOVER_ENABLED", "FUTURES_LIVE_TRADING_ENABLED",
];
const flag = (key: FuturesFeatureKey, o: Partial<EngineFlagDto> = {}): EngineFlagDto => ({
  key, description: `${key} description`, envMaster: false, adminEnabled: false, locked: key === "FUTURES_LIVE_TRADING_ENABLED", effective: false, note: null, updatedBy: null, updatedAt: null, ...o,
});

let flags: EngineFlagDto[] = [];
let audit: AdminAuditEntryDto[] = [];
let status: FuturesStatusDto | undefined;
let statusError = false;
const setFlag = vi.fn();
let market: { data?: FuturesMarketDataDto; error?: unknown; isLoading: boolean } = { isLoading: false };
const marketArgs = vi.fn();
let radar: { data?: FuturesRadarDto; error?: unknown; isLoading: boolean } = { isLoading: false };
let rollover: { data?: unknown; isLoading: boolean } = { isLoading: false };
let predictions: { data?: unknown; isLoading: boolean } = { isLoading: false };
let paperAccount: { data?: unknown } = {};
let paperOrders: unknown[] = [];
let paperHistory: unknown[] = [];
const previewOrder = vi.fn();
const placeOrder = vi.fn();
const closePosition = vi.fn();
let backtestRuns: unknown[] = [];
let backtestRun: unknown = undefined;
const startBacktest = vi.fn();
const cancelBacktest = vi.fn();
const deleteBacktest = vi.fn();
const loadHistory = vi.fn();
let backtestHistory: unknown = undefined;
let researchData: unknown = undefined;
let watchesData: Array<{ id: string; instrument: string; profile: string; lastStatus: string | null; createdAt: string }> = [];
let notificationsData: { items: unknown[]; unread: number } = { items: [], unread: 0 };
const addWatch = vi.fn(() => ({ unwrap: () => Promise.resolve({}) }));
const removeWatch = vi.fn(() => ({ unwrap: () => Promise.resolve({}) }));
const markNotificationsRead = vi.fn(() => ({ unwrap: () => Promise.resolve({}) }));
const radarArgs = vi.fn();
let evidence: unknown = undefined;
let activeSignals: unknown = undefined;

vi.mock("../../src/api/futuresApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../src/api/futuresApi")>()),
  useGetEngineFlagsQuery: () => ({ data: flags, isLoading: false, isError: false }),
  useSetEngineFlagMutation: () => [setFlag, { isLoading: false }],
  useGetEngineAuditQuery: () => ({ data: audit, isError: false }),
  useGetEngineConfigKeysQuery: () => ({ data: [], isError: false }),
  useGetEngineConfigVersionsQuery: () => ({ data: [] }),
  useActivateEngineConfigVersionMutation: () => [vi.fn(), { isLoading: false }],
  useRollbackEngineConfigMutation: () => [vi.fn(), { isLoading: false }],
  useGetFuturesStatusQuery: () => ({ data: status, isLoading: false, isError: statusError }),
  useGetFuturesMarketDataQuery: (args: unknown) => {
    marketArgs(args);
    return market;
  },
  useGetFuturesRadarQuery: (args: unknown) => {
    radarArgs(args);
    return radar;
  },
  useGetFuturesEvidenceQuery: () => ({ data: evidence }),
  useGetFuturesSignalsQuery: (args: { lifecycle?: string }) => ({ data: args.lifecycle === "ACTIVE" ? activeSignals : undefined }),
  useGetFuturesRolloverQuery: () => rollover,
  useGetFuturesPredictionsQuery: () => predictions,
  useGetPaperAccountQuery: () => paperAccount,
  useGetPaperOrdersQuery: () => ({ data: paperOrders }),
  useGetPaperHistoryQuery: () => ({ data: paperHistory }),
  usePreviewPaperOrderMutation: () => [previewOrder, { isLoading: false }],
  usePlacePaperOrderMutation: () => [placeOrder, { isLoading: false }],
  useCancelPaperOrderMutation: () => [vi.fn(), { isLoading: false }],
  useClosePaperPositionMutation: () => [closePosition, { isLoading: false }],
  useRollPaperPositionMutation: () => [vi.fn(), { isLoading: false }],
  useResetPaperAccountMutation: () => [vi.fn(), { isLoading: false }],
  useGetFuturesAutoPilotQuery: () => ({ data: undefined, isError: false }),
  useSetFuturesAutoPilotMutation: () => [vi.fn(), { isLoading: false }],
  useGetFuturesBacktestsQuery: () => ({ data: backtestRuns }),
  useGetFuturesBacktestQuery: () => ({ data: backtestRun }),
  useStartFuturesBacktestMutation: () => [startBacktest, { isLoading: false }],
  useCancelFuturesBacktestMutation: () => [cancelBacktest, { isLoading: false }],
  useDeleteFuturesBacktestMutation: () => [deleteBacktest, { isLoading: false }],
  useGetFuturesBacktestHistoryQuery: () => ({ data: backtestHistory }),
  useLoadFuturesBacktestHistoryMutation: () => [loadHistory, { isLoading: false }],
  useGetFuturesResearchQuery: () => ({ data: researchData }),
  useGetFuturesWatchesQuery: () => ({ data: watchesData }),
  useAddFuturesWatchMutation: () => [addWatch, { isLoading: false }],
  useRemoveFuturesWatchMutation: () => [removeWatch, { isLoading: false }],
  useGetFuturesNotificationsQuery: () => ({ data: notificationsData }),
  useMarkFuturesNotificationsReadMutation: () => [markNotificationsRead, { isLoading: false }],
}));

// The watchlist star needs the app store; these pages are rendered on their own, so a stand-in is enough here.
vi.mock("../../src/components/WatchStar", () => ({
  WatchStar: ({ symbol }: { symbol: string }) => <button type="button" aria-label={`Add ${symbol} to watchlist`} />,
}));

const { AdminFuturesPage } = await import("../../src/pages/AdminFuturesPage");
const { FuturesOverviewPage } = await import("../../src/pages/FuturesOverviewPage");
const { FuturesMarketTable } = await import("../../src/features/futures/FuturesMarketTable");
const { FuturesRadarPage, sizeReason } = await import("../../src/pages/FuturesRadarPage");
const { RadarSegmentLayout } = await import("../../src/features/radar/RadarSegmentLayout");
const { FuturesRadarDetailPage } = await import("../../src/pages/FuturesRadarDetailPage");
const { FuturesPaperPage } = await import("../../src/pages/FuturesPaperPage");
const { FuturesPredictionsPage } = await import("../../src/pages/FuturesPredictionsPage");
const { FuturesRolloverPage } = await import("../../src/pages/FuturesRolloverPage");
const { FuturesBacktestPage } = await import("../../src/pages/FuturesBacktestPage");

const allOff = (): FuturesStatusDto => ({ enabled: false, features: Object.fromEntries(KEYS.map((k) => [k, false])) as FuturesStatusDto["features"] });

beforeEach(() => {
  vi.clearAllMocks();
  flags = KEYS.map((k) => flag(k));
  audit = [];
  status = allOff();
  statusError = false;
  market = { isLoading: false };
  radar = { isLoading: false };
  rollover = { isLoading: false };
  predictions = { isLoading: false };
  paperAccount = {};
  paperOrders = [];
  paperHistory = [];
  backtestRuns = [];
  backtestRun = undefined;
  backtestHistory = undefined;
  watchesData = [];
  notificationsData = { items: [], unread: 0 };
  researchData = undefined;
  setFlag.mockImplementation(() => ({ unwrap: () => Promise.resolve(flags[0]) }));
});

const rowFor = (label: string) => screen.getByText(label).closest("tr") as HTMLElement;

describe("Admin > Futures controls", () => {
  it("lists every switch with its server, admin and running state, and live trading locked", () => {
    render(<MemoryRouter><AdminFuturesPage /></MemoryRouter>);
    expect(screen.getAllByRole("row")).toHaveLength(KEYS.length + 1);
    const live = rowFor("Live trading");
    expect(within(live).getByText("Locked")).toBeInTheDocument();
    expect(within(live).queryByRole("button")).toBeNull();
    expect(within(rowFor("Market data")).getByRole("button", { name: "Turn on" })).toBeInTheDocument();
    expect(screen.getByText("Live trading locked off")).toBeInTheDocument();
  });

  it("says why an admin-enabled feature still isn't running", () => {
    flags = KEYS.map((k) => flag(k, k === "FUTURES_RADAR_ENABLED" ? { envMaster: true, adminEnabled: true } : k === "FUTURES_ML_ENABLED" ? { adminEnabled: true } : {}));
    render(<MemoryRouter><AdminFuturesPage /></MemoryRouter>);
    expect(within(rowFor("Futures Radar")).getByText(/Needs the Futures module/)).toBeInTheDocument();
    expect(within(rowFor("Machine-learning models")).getByText(/set FUTURES_ML_ENABLED=true in the server .env/)).toBeInTheDocument();
  });

  it("a change needs a reason, and sends the switch, the new value and the reason", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><AdminFuturesPage /></MemoryRouter>);
    await user.click(within(rowFor("Market data")).getByRole("button", { name: "Turn on" }));
    const dialog = screen.getByRole("dialog");
    const confirm = within(dialog).getByRole("button", { name: "Turn on" });
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByLabelText(/Reason/), "ok");
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByLabelText(/Reason/), " start collecting");
    await user.click(confirm);
    expect(setFlag).toHaveBeenCalledWith({ key: "FUTURES_MARKET_DATA_ENABLED", enabled: true, reason: "ok start collecting" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps the dialog open and shows the server's refusal", async () => {
    setFlag.mockImplementation(() => ({ unwrap: () => Promise.reject({ message: "FUTURES_X is locked off" }) }));
    const user = userEvent.setup();
    render(<MemoryRouter><AdminFuturesPage /></MemoryRouter>);
    await user.click(within(rowFor("Futures module")).getByRole("button", { name: "Turn on" }));
    await user.type(screen.getByLabelText(/Reason/), "module on");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Turn on" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("FUTURES_X is locked off");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("shows the audit trail with before/after and reason", () => {
    audit = [{ id: "a1", actorId: "admin1", action: "FLAG_CHANGED", entityType: "FEATURE_FLAG", entityId: "FUTURES_ENABLED", before: { enabled: false }, after: { enabled: true }, reason: "module on", createdAt: "2026-11-25T06:00:00.000Z" }];
    render(<MemoryRouter><AdminFuturesPage /></MemoryRouter>);
    const row = screen.getByText("module on").closest("tr") as HTMLElement;
    expect(within(row).getByText("off → on")).toBeInTheDocument();
    expect(within(row).getByText("admin1")).toBeInTheDocument();
  });
});

describe("Futures overview (trader app)", () => {
  const renderAt = () => render(
    <MemoryRouter initialEntries={["/futures"]}>
      <Routes>
        <Route path="/" element={<div>home page</div>} />
        <Route path="/futures" element={<FuturesOverviewPage />} />
      </Routes>
    </MemoryRouter>,
  );

  it("sends the user home while the module is off, or when the status can't be read", () => {
    renderAt();
    expect(screen.getByText("home page")).toBeInTheDocument();
    statusError = true;
    status = undefined;
    renderAt();
    expect(screen.getAllByText("home page").length).toBeGreaterThan(0);
  });

  it("when on, lists what's running and claims no opportunities it doesn't have", () => {
    status = { enabled: true, features: { ...allOff().features, FUTURES_ENABLED: true, FUTURES_MARKET_DATA_ENABLED: true } };
    renderAt();
    expect(screen.getByRole("heading", { level: 1, name: /Futures/ })).toBeInTheDocument();
    expect(screen.getByText("Market data").parentElement).toHaveTextContent("running");
    expect(screen.getByText("Futures Radar").parentElement).toHaveTextContent("coming soon");
    expect(screen.queryByText(/being set up/)).toBeNull();
  });

  it("explains that nothing is generated yet when no user-facing feature runs", () => {
    status = { enabled: true, features: { ...allOff().features, FUTURES_ENABLED: true } };
    renderAt();
    expect(screen.getByText(/No futures opportunities are generated yet/)).toBeInTheDocument();
  });
});

const quote = (o: Partial<FuturesQuoteDto> = {}): FuturesQuoteDto => ({
  instrumentKey: "NSE_FO|58875", tradingSymbol: "NIFTY FUT 29 DEC 26", underlying: "NIFTY", segment: "INDEX", contractMonth: "CURRENT", expiry: "2026-12-29",
  calendarDaysToExpiry: 33.2, lotSize: 65, tickSize: 0.1, ltp: 26002, prevClose: 25937, change: 65, changePct: 0.25, open: 25960, high: 26093, low: 25834.4,
  vwap: 25957.7, volume: 1697670, oi: 12191660, prevDayOi: 11800000, oiChange: 391660, oiChangePct: 3.32, bid: 26000, ask: 26004, spreadPct: 0.0154,
  spot: 25879.8, basis: 122.2, basisPct: 0.472, annualisedBasisPct: 5.2, basisPriceSource: "MID", fairValue: 26032.1, basisUnavailableReason: null,
  oiBuildup: "LONG_BUILDUP", intradayBuildup: { classification: "NEUTRAL", persistence: 1, confirmed: false },
  receivedAt: new Date().toISOString(), ageMs: 1000, fresh: true, ...o,
});
const marketData = (underlyings: FuturesMarketDataDto["underlyings"]): FuturesMarketDataDto => ({
  status: { marketOpen: true, polling: false, lastPollAt: new Date().toISOString(), lastSuccessAt: new Date().toISOString(), lastError: null, pausedUntil: null, contractsTracked: 108, quotesHeld: 107, pollIntervalSeconds: 15 },
  underlyings,
});

describe("Futures market table", () => {
  const nifty = { underlying: "NIFTY", segment: "INDEX" as const, spot: 25879.8, rolloverPct: 7.26, calendarSpread: 161, contracts: [
    quote(),
    quote({ instrumentKey: "NSE_FO|54749", contractMonth: "NEXT", expiry: "2027-01-25", ltp: 26163, basis: null, basisPct: null, annualisedBasisPct: null, basisPriceSource: null, basisUnavailableReason: "Spot price is 25s older than the futures quote", oiBuildup: "UNAVAILABLE", prevDayOi: null, oiChangePct: null }),
  ] };
  const reliance = { underlying: "RELIANCE", segment: "STOCK" as const, spot: 1380.5, rolloverPct: 27.94, calendarSpread: 8.9, contracts: [quote({ instrumentKey: "NSE_FO|59097", underlying: "RELIANCE", segment: "STOCK", ltp: 1390.8, oi: 142427500, oiBuildup: "SHORT_BUILDUP" })] };

  it("shows live contracts with basis, OI buildup and rollover, and '—' (with the reason) where the server has no value", () => {
    market = { data: marketData([nifty, reliance]), isLoading: false };
    render(<MemoryRouter><FuturesMarketTable /></MemoryRouter>);
    expect(screen.getByText(/107\/108 contracts/)).toBeInTheDocument();
    expect(screen.getByText("Long buildup")).toBeInTheDocument();
    expect(screen.getByText("Short buildup")).toBeInTheDocument();
    expect(screen.getByText("7.3%")).toBeInTheDocument();
    expect(screen.getByText("14.24 Cr")).toBeInTheDocument(); // RELIANCE OI 14,24,27,500
    const nextRow = screen.getByTitle("Spot price is 25s older than the futures quote");
    expect(nextRow).toHaveTextContent("—");
  });

  it("filters by search, and passes segment and contract filters to the API", async () => {
    market = { data: marketData([nifty, reliance]), isLoading: false };
    const user = userEvent.setup();
    render(<MemoryRouter><FuturesMarketTable /></MemoryRouter>);
    await user.type(screen.getByLabelText("Search underlying"), "reli");
    expect(screen.queryByText("NIFTY")).toBeNull();
    expect(screen.getByText("RELIANCE")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Index" }));
    expect(marketArgs).toHaveBeenLastCalledWith({ segment: "INDEX", contracts: ["CURRENT", "NEXT"] });
    await user.selectOptions(screen.getByLabelText("Contract month"), "NEXT");
    expect(marketArgs).toHaveBeenLastCalledWith({ segment: "INDEX", contracts: ["NEXT"] });
  });

  it("shows previous-day OI loading progress and why it's paused", () => {
    const data = marketData([nifty]);
    data.status.prevDay = { loaded: 40, total: 107, loading: false, startsAt: null, retryAt: "2026-11-26T06:33:00.000Z" };
    market = { data, isLoading: false };
    render(<MemoryRouter><FuturesMarketTable /></MemoryRouter>);
    expect(screen.getByText(/Previous-day OI .*40\/107 loaded - Upstox asked us to slow down/)).toBeInTheDocument();
  });

  it("asks the user to connect Upstox when live data needs their own connection", () => {
    market = { error: { code: "BROKER_NOT_CONNECTED", message: "Connect your Upstox account" }, isLoading: false };
    render(<MemoryRouter><FuturesMarketTable /></MemoryRouter>);
    expect(screen.getByRole("link", { name: "Go to Connection" })).toHaveAttribute("href", "/connection");
  });

  it("shows a data problem from the server instead of stale numbers silently", () => {
    market = { data: { ...marketData([]), status: { ...marketData([]).status, lastError: "No connected Upstox account on the server", quotesHeld: 0 } }, isLoading: false };
    render(<MemoryRouter><FuturesMarketTable /></MemoryRouter>);
    expect(screen.getByRole("alert")).toHaveTextContent("No connected Upstox account on the server");
  });

  it("the Futures page shows the market table only while market data is running", () => {
    market = { data: marketData([nifty]), isLoading: false };
    status = { enabled: true, features: { ...allOff().features, FUTURES_ENABLED: true, FUTURES_MARKET_DATA_ENABLED: true } };
    render(<MemoryRouter><FuturesOverviewPage /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "Futures market" })).toBeInTheDocument();
  });
});

const prediction = (o: Partial<FuturesPredictionDto> = {}): FuturesPredictionDto => ({
  predictionId: "HDFCBANK:SWING:1", instrument: "HDFCBANK", segment: "STOCK", contract: "HDFCBANK FUT 29 DEC 26", expiry: "2026-12-29",
  signal: "NO_TRADE", positionDirection: null, strategyId: null, strategyName: null, profile: "SWING", status: "WATCH", researchOnly: true,
  instrumentKey: "NSE_FO|59000", referencePrice: 1802.5, spotPrice: 1795, changePct: 0.84,
  marketView: { lean: "BULLISH", leanStrength: 34.4, expectedRange: { lower: 1771.2, upper: 1834.3, horizonDays: 5, annualVolatilityPct: 19.7, basis: "1 standard deviation over 5 trading days from 20-day realised volatility - a typical move if volatility holds, not a forecast" },
    enginePrediction: { direction: "UP", probabilityUp: 0.64, directionConfidence: 58, summary: "Trend and momentum point up", at: new Date().toISOString(), source: "Prediction engine (shared with the options Radar)" } }, entryRange: { minimum: null, maximum: null }, stopLoss: null, stopSource: null, targets: [], lotSize: 550,
  eligibleLots: null, personalBlock: null, plannedRisk: null, stressedLoss: null, netRewardRisk: null, scenarioPerLot: null,
  technicalScore: { buy: 65.7, sell: 31.3, buyMax: 75, sellMax: 75 }, marketRegime: { directional: "STRONG_BULLISH", volatility: "HIGH_VOLATILITY" },
  oiClassification: "UNAVAILABLE", supportingFactors: ["trend: primary 100"], contradictoryFactors: [], missingFactors: ["oiBuildup: daily UNAVAILABLE"],
  riskChecks: [{ check: "Fresh futures quote", passed: true, detail: "ok" }, { check: "Broker margin", passed: null, detail: "margin API not integrated yet - not checked" }],
  rejectionReasons: ["BUY: score 65.7 below 80", "SELL: no strategy's required conditions are met"],
  strategies: [{ id: "FUT-01", name: "Trend Following", side: "BUY", eligible: true, conditions: [{ name: "ADX >= 25", passed: true, required: true, detail: "ADX 31.0" }] }],
  expectedHoldingDuration: "2-10 sessions", predictionTimestamp: new Date().toISOString(), validUntil: new Date().toISOString(), modelVersion: "futures-rules-v1", ...o,
});
const radarData = (items: FuturesPredictionDto[], capitalSet = true): FuturesRadarDto => ({ status: { lastRunAt: new Date().toISOString(), lastError: null, evaluated: 108, evaluationSeconds: 60, capitalSet, riskPerTradePct: 0.25 }, items });
const radarOn = (): FuturesStatusDto => ({ enabled: true, features: { ...allOff().features, FUTURES_ENABLED: true, FUTURES_MARKET_DATA_ENABLED: true, FUTURES_RADAR_ENABLED: true } });

describe("Futures Radar page", () => {
  // These tests look at every row; the radar shows only READY / WATCH signals by default.
  beforeEach(() => { localStorage.setItem("futures.radar.showNoTrade", "true"); });
  const renderRadar = () => render(
    <MemoryRouter initialEntries={["/futures/radar"]}>
      <Routes>
        <Route path="/" element={<div>home page</div>} />
        <Route path="/futures" element={<div>futures page</div>} />
        <Route path="/futures/radar" element={<FuturesRadarPage />} />
        <Route path="/futures/radar/:profile/:instrument" element={<FuturesRadarDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );

  it("every row shows the current price and the prediction, even when it's NO TRADE", async () => {
    status = radarOn();
    radar = { data: radarData([prediction()]), isLoading: false };
    const user = userEvent.setup();
    renderRadar();
    const row = within(screen.getByRole("table", { name: "All contracts" }));
    expect(row.getByText("+0.84%")).toBeInTheDocument();
    expect(row.getByText("▲ Up")).toBeInTheDocument();
    expect(row.getByText("· 64% up")).toBeInTheDocument();
    expect(row.getByText("Bullish lean (+34)")).toBeInTheDocument();
    expect(row.getByText("5d range 1,771–1,834")).toBeInTheDocument();
    await user.click(screen.getByText("HDFCBANK"));
    // Opens the detail page, which keeps the lean and the range.
    expect(await screen.findByRole("heading", { level: 1, name: "HDFCBANK" })).toBeInTheDocument();
    expect(screen.getByText("Why NO TRADE")).toBeInTheDocument();
  });

  it("says which way the overall market is trending and that trades against it are blocked", () => {
    status = radarOn();
    const checks = [...prediction().riskChecks, { check: "Not against the market trend", passed: true, detail: "NIFTY daily trend down (close 25900, EMA21 25950, EMA50 26000)" }];
    radar = { data: radarData([prediction({ riskChecks: checks })]), isLoading: false };
    renderRadar();
    const note = screen.getByRole("note");
    expect(within(note).getByText("NIFTY trend: down")).toBeInTheDocument();
    expect(note).toHaveTextContent(/only SELL setups are allowed/);
    expect(note).toHaveTextContent(/against the overall market trend lost money/);
  });

  it("while the radar is off, says it's coming soon with the way back to Options (no redirect)", () => {
    status = { enabled: true, features: { ...allOff().features, FUTURES_ENABLED: true } };
    renderRadar();
    expect(screen.getByRole("heading", { name: "Futures Radar is coming soon" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to Options Radar" })).toHaveAttribute("href", "/radar");
    expect(screen.getByRole("link", { name: "Futures overview" })).toHaveAttribute("href", "/futures");
    status = allOff();
    renderRadar();
    expect(screen.getAllByRole("heading", { name: "Futures Radar is coming soon" }).length).toBeGreaterThan(0);
  });

  it("a NO TRADE row explains why when opened; no research-only banner", async () => {
    status = radarOn();
    radar = { data: radarData([prediction()]), isLoading: false };
    const user = userEvent.setup();
    renderRadar();
    expect(screen.queryByText(/Research only/)).toBeNull();
    expect(within(screen.getByRole("table", { name: "All contracts" })).getByText("NO TRADE")).toBeInTheDocument();
    await user.click(screen.getByText("HDFCBANK"));
    expect(await screen.findByText("BUY: score 65.7 below 80")).toBeInTheDocument();
    expect(screen.getByText(/margin API not integrated yet/)).toBeInTheDocument();
  });

  it("a READY BUY shows its plan, never a probability it doesn't have, and a paper-trade link", async () => {
    status = radarOn();
    radar = { data: radarData([prediction({ signal: "BUY", positionDirection: "LONG", strategyId: "FUT-01", strategyName: "Trend Following", entryRange: { minimum: 1802.3, maximum: 1802.7 }, stopLoss: 1785.1, stopSource: "STRUCTURE",
      targets: [{ level: 1819.9, multiple: 1, note: null }, { level: 1837.3, multiple: 2, note: "Beyond resistance at 1830.00" }, { level: 1854.7, multiple: 3, note: null }],
      plannedRisk: 9608, stressedLoss: 30120, netRewardRisk: 1.93, eligibleLots: 1, scenarioPerLot: { netProfitAtTarget1: 9480, netProfitAtTarget2: 18620, netLossAtStop: 9608 }, rejectionReasons: [], status: "READY", researchOnly: false })]), isLoading: false };
    const user = userEvent.setup();
    renderRadar();
    expect(within(screen.getByRole("table", { name: "All contracts" })).getByText("BUY")).toBeInTheDocument();
    expect(within(screen.getByRole("table", { name: "All contracts" })).getByText("Ready")).toBeInTheDocument();
    expect(screen.queryByText("research")).toBeNull();
    // The spotlight leads with the top signal and its plan, like the options Radar.
    expect(screen.getByText("Top futures signal right now")).toBeInTheDocument();
    expect(screen.getByText("BUY · Ready")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Review setup/ }).getAttribute("href")).toBe("/futures/radar/SWING/HDFCBANK");
    await user.click(within(screen.getByRole("table", { name: "All contracts" })).getByText("HDFCBANK"));
    const t2 = (await screen.findByText("Target 2 (2R)")).parentElement!;
    expect(t2).toHaveTextContent("1,837.30");
    expect(screen.queryByText(/%\s*win/i)).toBeNull();
    expect(screen.getByRole("link", { name: "Paper trade this" }).getAttribute("href")).toContain("/futures/paper?instrumentKey=NSE_FO%7C59000&side=BUY&stop=1785.1&target=1837.3");
  });

  it("the row's Trade action opens the trade popup filled from the signal and places a paper order; NO TRADE can't be traded", async () => {
    status = { ...radarOn(), features: { ...radarOn().features, FUTURES_PAPER_TRADING_ENABLED: true } };
    radar = { data: radarData([
      prediction({ predictionId: "SBIN:SWING:1", instrument: "SBIN", instrumentKey: "NSE_FO|1", contract: "SBIN FUT 29 DEC 26", signal: "SELL", status: "READY", stopLoss: 812.5, targets: [{ level: 800, multiple: 1, note: null }, { level: 790, multiple: 2, note: null }],
        entryRange: { minimum: 805, maximum: 806 }, scenarioPerLot: { netProfitAtTarget1: 7400, netProfitAtTarget2: 12900, netLossAtStop: 5100 }, rejectionReasons: [] }),
      prediction(),
    ]), isLoading: false };
    placeOrder.mockReturnValue({ unwrap: () => Promise.resolve({ order: { status: "FILLED", filledQty: 550, avgFillPrice: "805.40", rejectReason: null }, duplicate: false }) });
    const user = userEvent.setup();
    renderRadar();
    const table = within(screen.getByRole("table", { name: "All contracts" }));
    expect(table.getByRole("button", { name: "Trade unavailable for HDFCBANK - NO TRADE" })).toBeDisabled();
    expect(table.getByRole("button", { name: "Add SBIN to watchlist" })).toBeInTheDocument();
    // What it could make or lose per lot, from the server's scenario.
    expect(table.getByText("+₹7,400")).toBeInTheDocument();
    expect(table.getByText("−₹5,100 at stop")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Trade" })).toBeInTheDocument(); // the spotlight offers it too

    await user.click(table.getByRole("button", { name: "Trade SBIN (sell)" }));
    const dialog = within(screen.getByRole("dialog", { name: "Sell SBIN futures" }));
    expect(dialog.getByLabelText(/Stop-loss/)).toHaveValue(812.5);
    expect(dialog.getByLabelText("Target")).toHaveValue(790);
    await user.click(dialog.getByRole("button", { name: "Sell 1 lot (paper)" }));
    expect(placeOrder).toHaveBeenLastCalledWith(expect.objectContaining({ instrumentKey: "NSE_FO|1", side: "SELL", lots: 1, orderType: "MARKET", stopLoss: 812.5, target: 790, predictionId: "SBIN:SWING:1" }));
    expect(await dialog.findByText(/Filled: 550 @ 805.40/)).toBeInTheDocument();
    expect(dialog.getByRole("link", { name: "See it in Current Holdings" })).toHaveAttribute("href", "/holdings?segment=futures");
  });

  it("a signal this user can't take stays visible, marked blocked with the reason (like options)", () => {
    status = radarOn();
    radar = { data: radarData([prediction({ signal: "SELL", status: "READY", strategyName: "OI Buildup", personalBlock: "One lot's planned risk ₹9608 is above your 0.25% risk budget ₹2500", rejectionReasons: [] })]), isLoading: false };
    renderRadar();
    expect(within(screen.getByRole("table", { name: "All contracts" })).getByText("SELL")).toBeInTheDocument();
    expect(screen.getByTitle(/above your 0.25% risk budget/)).toHaveTextContent("Blocked for you");
  });

  it("says the answer in plain words first, and explains every status and column", async () => {
    localStorage.removeItem("futures.radar.guideOpen");
    status = radarOn();
    radar = { data: radarData([prediction()]), isLoading: false };
    const user = userEvent.setup();
    renderRadar();
    const answer = within(screen.getByRole("region", { name: "Today's answer" }));
    expect(answer.getByRole("heading", { name: "No trade right now" })).toBeInTheDocument();
    expect(answer.getByText(/Waiting is a valid choice/)).toBeInTheDocument();
    expect(screen.queryByText("No futures signal right now")).toBeNull(); // no empty spotlight when there's nothing to show
    // The guide is open on a first visit and explains each status in one line; closing it is remembered.
    const guide = screen.getByText("How to read this page").closest("details")!;
    expect(guide).toHaveAttribute("open");
    expect(within(guide).getByText(/the only status to act on/)).toBeInTheDocument();
    expect(within(guide).getByText(/not the chance of winning/)).toBeInTheDocument();
    await user.click(screen.getByText("How to read this page"));
    expect(localStorage.getItem("futures.radar.guideOpen")).toBe("false");
  });

  it("every contract shows expiry, lot, margin and key levels; with no setup, the leaning side's levels for reference; the answer says why", () => {
    localStorage.setItem("futures.radar.showNoTrade", "true");
    status = radarOn();
    radar = { data: radarData([
      prediction({ tradingDaysToExpiry: 20, marginEstimatePerLot: 229425,
        referenceLevels: { support: 1790.5, resistance: 1825, atr: 11.1, lean: { side: "BUY", entry: 1802.5, stopLoss: 1785.4, stopSource: "ATR", targets: [1819.6, 1836.7, 1853.8], netProfitAtTarget1: 9100, netProfitAtTarget2: 18300, netLossAtStop: 9700 } } }),
      prediction({ predictionId: "SBIN:SWING:1", instrument: "SBIN", instrumentKey: "NSE_FO|1", tradingDaysToExpiry: 3, referenceLevels: { support: 800, resistance: null, atr: 5, lean: null } }),
    ]), isLoading: false };
    renderRadar();
    const table = within(screen.getByRole("table", { name: "All contracts" }));
    expect(table.getByText("Expires 29 Dec 2026 · 20 sessions left")).toBeInTheDocument();
    expect(table.getByText("Margin ≈ ₹2.29 L / lot")).toBeInTheDocument();
    expect(table.getByText("Expiry close - roll to next month or exit")).toBeInTheDocument(); // SBIN, 3 sessions left
    expect(table.getByText("Reference only · if you buy")).toBeInTheDocument();
    expect(table.getByText("1,785.40")).toBeInTheDocument(); // the reference stop
    expect(table.getByText("−₹9,700 at stop")).toBeInTheDocument();
    expect(table.getAllByText("(reference)").length).toBe(1);
    expect(table.getByText("1,790.50")).toBeInTheDocument(); // support
    expect(table.getByText("No clear direction - no levels to plan around.")).toBeInTheDocument(); // SBIN: no lean
    // Why there's no trade, counted across contracts in plain words.
    const why = within(screen.getByRole("list", { name: "Why no trade" }));
    expect(why.getAllByRole("listitem").length).toBeGreaterThan(0);
    localStorage.removeItem("futures.radar.showNoTrade");
  });

  it("research setups (ready but unproven) are labelled paper-only and can be paper traded; the monitor list shows what each contract still needs", async () => {
    localStorage.setItem("futures.radar.showNoTrade", "true");
    status = { ...radarOn(), features: { ...radarOn().features, FUTURES_PAPER_TRADING_ENABLED: true } };
    const cls = (o: Record<string, unknown>) => ({ direction: "BUY", status: "WATCH", reasonCodes: ["INSUFFICIENT_VALIDATION"], reasons: [{ code: "INSUFFICIENT_VALIDATION", message: "INSUFFICIENT_TRADES: 12 trades" }], candidateStrategyId: "FUT-02", setupScore: 81, scoringPolicy: "v2-renormalize", ...o });
    radar = { data: radarData([
      prediction({ predictionId: "NIFTY:SWING:1", instrument: "NIFTY", instrumentKey: "NSE_FO|9", classification: cls({ research: true }), entryRange: { minimum: 25970, maximum: 26000 }, stopLoss: 25740, targets: [{ level: 26250, multiple: 1, note: null }, { level: 26500, multiple: 2, note: null }, { level: 26750, multiple: 3, note: null }] }),
      prediction({ predictionId: "SBIN:SWING:1", instrument: "SBIN", instrumentKey: "NSE_FO|1", classification: cls({ status: "WATCH", reasonCodes: ["SCORE_BELOW_READY"], reasons: [{ code: "SCORE_BELOW_READY", message: "BUY: score 70 below 75" }], setupScore: 70, readiness: undefined }),
        readiness: { passed: 9, total: 10, strategyId: "FUT-01", nextStep: "Waiting for: BUY score at least 75 (70.0 / 100)", items: [] } }),
      prediction({ predictionId: "TCS:SWING:1", instrument: "TCS", instrumentKey: "NSE_FO|2", classification: cls({ direction: "NEUTRAL", status: "NO_TRADE", reasonCodes: ["NEUTRAL_BIAS"], candidateStrategyId: null, setupScore: 40 }) }),
    ]), isLoading: false };
    renderRadar();
    const table = within(screen.getByRole("table", { name: "All contracts" }));
    expect(table.getByText("Research · paper only")).toBeInTheDocument();
    expect(table.getByText("Neutral")).toBeInTheDocument(); // TCS: no clear direction
    expect(table.getByRole("button", { name: "Paper trade NIFTY (buy)" })).toBeEnabled();
    expect(table.getByRole("button", { name: /Trade unavailable for SBIN/ })).toBeDisabled(); // almost ready, not research
    // Monitor list: strongest first, with what's missing - never the neutral one.
    const monitor = within(screen.getByRole("table", { name: "Top opportunities" }));
    const rows = monitor.getAllByRole("row").slice(1);
    expect(rows.map((r) => within(r).getAllByRole("cell")[1].textContent)).toEqual(["NIFTY25,987.00", "SBIN1,802.50"].map((x) => expect.stringContaining(x.replace(/[\d,.]+$/, "")) as unknown as string));
    expect(monitor.getByText("Proof in past testing (paper trade it meanwhile)")).toBeInTheDocument();
    expect(monitor.getByText("BUY score at least 75")).toBeInTheDocument();
    expect(monitor.queryByText("TCS")).toBeNull();
    expect(within(screen.getByRole("region", { name: "Today's answer" })).getByText(/ready but unproven \(paper only\)/)).toBeInTheDocument();
    localStorage.removeItem("futures.radar.showNoTrade");
  });

  it("alert me: a bell on each contract watches it; the panel lists what's watched and the latest alerts", async () => {
    status = radarOn();
    const cls = { direction: "BUY", status: "WATCH", reasonCodes: ["SCORE_BELOW_READY"], reasons: [{ code: "SCORE_BELOW_READY", message: "BUY: score 70 below 75" }], candidateStrategyId: "FUT-01", setupScore: 70, scoringPolicy: "v2" };
    radar = { data: radarData([prediction({ classification: cls })]), isLoading: false };
    const user = userEvent.setup();
    const { unmount } = renderRadar();
    const monitor = within(screen.getByRole("table", { name: "Top opportunities" }));
    await user.click(monitor.getByRole("button", { name: "Alert me about HDFCBANK" }));
    expect(addWatch).toHaveBeenCalledWith({ instrument: "HDFCBANK", profile: "SWING" });
    unmount();
    watchesData = [{ id: "w1", instrument: "HDFCBANK", profile: "SWING", lastStatus: "WATCH", createdAt: new Date().toISOString() }];
    notificationsData = { unread: 1, items: [{ id: "n1", instrument: "HDFCBANK", profile: "SWING", fromStatus: "EMERGING", toStatus: "WATCH", title: "HDFCBANK Swing: Almost ready", message: "HDFCBANK BUY is almost ready - still needs BUY score at least 75.", createdAt: new Date().toISOString(), readAt: null }] };
    renderRadar();
    const panel = within(screen.getByRole("region", { name: "Your alerts" }));
    expect(panel.getByText("HDFCBANK Swing: Almost ready")).toBeInTheDocument();
    await user.click(panel.getByRole("button", { name: "Stop alerts for HDFCBANK" }));
    expect(removeWatch).toHaveBeenCalledWith({ instrument: "HDFCBANK", profile: "SWING" });
    expect(within(screen.getByRole("table", { name: "Top opportunities" })).getByRole("button", { name: "Stop alerts for HDFCBANK" })).toHaveAttribute("aria-pressed", "true");
  });

  it("capital-aware: one lot above the risk budget is 0 lots with the reason; past testing shows measured hit rates", () => {
    localStorage.setItem("futures.radar.showNoTrade", "true");
    status = radarOn();
    const elig = (o: Record<string, unknown>) => ({ status: "BLOCKED", reasons: ["One lot risks ₹32,500"], capital: 1_000_000, riskBudget: 2500, riskPerLot: 32_500, riskLots: 0, marginPerLot: 230_000, marginIsEstimate: true, marginLots: 3, permittedLots: 0, notionalPerLot: 1_900_000, openPositions: 0, maxOpenPositions: 3, ...o });
    radar = { data: radarData([
      prediction({ signal: "BUY", status: "READY", eligibility: elig({}), backtest: { passed: true, verdict: "VALIDATED", detail: "VALIDATED: 140 trades", trades: 140, totalNet: 1, profitFactor: 1.4, winRate: 0.5, runId: "r", testedAt: null, period: null, t1HitRate: 52.1, stopBeforeT1Rate: 40.3, expectancyR: 0.18 } }),
      prediction({ predictionId: "SBIN:SWING:1", instrument: "SBIN", instrumentKey: "NSE_FO|1", eligibility: elig({ capital: null, riskBudget: null, riskLots: null }), backtest: { passed: false, verdict: "INSUFFICIENT_TRADES", detail: "INSUFFICIENT_TRADES: 0 trades", trades: 0, totalNet: 0, profitFactor: null, winRate: null, runId: "r", testedAt: null, period: null } }),
    ]), isLoading: false };
    renderRadar();
    const table = within(screen.getByRole("table", { name: "All contracts" }));
    expect(table.getByText(/one lot risks ₹32,500, above your ₹2,500 risk budget/)).toBeInTheDocument(); // never "1 lot permitted"
    expect(table.queryByText(/lots? permitted/)).toBeNull();
    expect(table.getByText(/Past testing \(140 trades\): reached T1 52% · stopped first 40%/)).toBeInTheDocument();
    expect(table.getByText("+0.18R")).toBeInTheDocument();
    expect(table.getByText("Past testing: none yet")).toBeInTheDocument();
    localStorage.removeItem("futures.radar.showNoTrade");
  });

  it("research setups being paper traded automatically are shown with an honest 'too early' until 30+ finish", () => {
    status = radarOn();
    radar = { data: radarData([prediction()]), isLoading: false };
    researchData = { total: 7, recent: [], byStrategy: [
      { profile: "SWING", strategyId: "FUT-02", side: "BUY", tracked: 3, open: 3, evaluated: 0, winRate: null, avgNetR: null, profitFactor: null, t1HitRate: null, sampleLabel: "Insufficient evidence" },
      { profile: "INTRADAY", strategyId: "FUT-02", side: "BUY", tracked: 40, open: 2, evaluated: 38, winRate: 47.4, avgNetR: 0.12, profitFactor: 1.2, t1HitRate: 50, sampleLabel: "Developing evidence" },
    ] };
    renderRadar();
    const panel = within(screen.getByRole("region", { name: "Research being tested" }));
    expect(panel.getByText("Too early - 0 of 30+ finished")).toBeInTheDocument();
    expect(panel.getByText("Developing evidence")).toBeInTheDocument();
    expect(panel.getByText("+0.12R")).toBeInTheDocument();
  });

  it("a READY signal is named in the answer, ready to open", () => {
    status = radarOn();
    radar = { data: radarData([prediction({ signal: "SELL", status: "READY", strategyName: "OI Buildup", rejectionReasons: [], entryRange: { minimum: 1800, maximum: 1802 }, stopLoss: 1815, targets: [{ level: 1790, multiple: 1, note: null }, { level: 1780, multiple: 2, note: null }] })]), isLoading: false };
    renderRadar();
    const answer = within(screen.getByRole("region", { name: "Today's answer" }));
    expect(answer.getByRole("heading", { name: "1 trade ready to consider" })).toBeInTheDocument();
    expect(answer.getByRole("button", { name: /SELL HDFCBANK/ })).toBeInTheDocument();
  });

  it("NO TRADE rows can be hidden; with no signal the spotlight says NO TRADE is the call", async () => {
    localStorage.removeItem("futures.radar.showNoTrade"); // default: signals only
    status = radarOn();
    radar = { data: radarData([prediction()]), isLoading: false };
    const user = userEvent.setup();
    renderRadar();
    expect(screen.getByText(/none passed all the rules - NO TRADE is the call/)).toBeInTheDocument();
    expect(within(screen.getByRole("table", { name: "All contracts" })).queryByText("HDFCBANK")).toBeNull();
    expect(screen.getByText(/every contract is NO TRADE/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show NO TRADE rows (1)" }));
    expect(within(screen.getByRole("table", { name: "All contracts" })).getByText("HDFCBANK")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Hide NO TRADE rows" }));
    expect(within(screen.getByRole("table", { name: "All contracts" })).queryByText("HDFCBANK")).toBeNull();
  });

  it("asks for trading capital when it isn't set, and passes filters to the API", async () => {
    status = radarOn();
    radar = { data: radarData([prediction()], false), isLoading: false };
    const user = userEvent.setup();
    renderRadar();
    expect(screen.getByText(/how many lots fit your risk budget/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Intraday" }));
    await user.selectOptions(screen.getByLabelText("Signal"), "BUY");
    // The page also asks for every style at once ({}) for the "best of" strip.
    expect(radarArgs).toHaveBeenCalledWith({ profile: "INTRADAY", signal: "BUY" });
    expect(radarArgs).toHaveBeenCalledWith({});
  });

  it("capital-aware: an unaffordable lot says how much capital it needs; 'Only what I can afford' keeps fitting contracts", async () => {
    status = radarOn();
    const elig = (o: Record<string, unknown>) => ({ status: "BLOCKED", reasons: [], capital: 1_000_000, riskBudget: 2_500, riskPerLot: 12_850, riskLots: 0, marginPerLot: 150_000, marginIsEstimate: true, marginLots: 3, permittedLots: 0, notionalPerLot: 750_000, openPositions: 0, maxOpenPositions: 3, ...o });
    const big = prediction({ predictionId: "BIG", instrument: "BIGCO", eligibility: elig({}) as never });
    const small = prediction({ predictionId: "SMALL", instrument: "SMALLCO", eligibility: elig({ status: "NOT_ASSESSED", riskPerLot: 2_000, riskLots: 1, permittedLots: 1 }) as never });
    radar = { data: radarData([big, small], true), isLoading: false };
    const user = userEvent.setup();
    renderRadar();
    expect(sizeReason(big)).toMatch(/needs about ₹51\.4 lakh capital at your risk %/);
    const table = () => within(screen.getByRole("table", { name: "All contracts" }));
    expect(table().getByText("BIGCO")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Only what I can afford" }));
    expect(table().queryByText("BIGCO")).toBeNull();
    expect(table().getByText("SMALLCO")).toBeInTheDocument();
  });

  it("detail page: evidence by category shows bull / bear per category and unavailable data as n/a, never scored", async () => {
    status = radarOn();
    const intelligence = { version: "intel-v4-research", kind: "STOCK" as const, bull: 62.9, bear: 14.3, coverage: 70, band: "Weak setup", note: "Research weights (V4), not validated.",
      components: [
        { key: "technical", label: "Technical evidence", max: 20, bull: 16, bear: 4, available: true, detail: "BUY score 80" },
        { key: "financials", label: "Company financial performance", max: 10, bull: null, bear: null, available: false, detail: "no data source connected yet - not scored" },
      ] };
    radar = { data: radarData([prediction({ intelligence })]), isLoading: false };
    render(<MemoryRouter initialEntries={["/futures/radar/SWING/HDFCBANK"]}><Routes><Route path="/futures/radar/:profile/:instrument" element={<FuturesRadarDetailPage />} /></Routes></MemoryRouter>);
    const panel = within(await screen.findByRole("region", { name: "Evidence by category" }));
    expect(panel.getByText("62.9")).toBeInTheDocument();
    expect(panel.getByText(/70 of 100 points we can measure/)).toBeInTheDocument();
    const missing = panel.getByText("Company financial performance").closest("tr")!;
    expect(within(missing).getAllByText("n/a")).toHaveLength(2);
  });

  it("honest answer: with nothing Ready it says 'Not proven yet', counts research as paper only, and says when capital doesn't fit", () => {
    status = radarOn();
    const elig = { status: "BLOCKED", reasons: [], capital: 1_000_000, riskBudget: 2_500, riskPerLot: 12_850, riskLots: 0, marginPerLot: 150_000, marginIsEstimate: true, marginLots: 3, permittedLots: 0, notionalPerLot: 750_000, openPositions: 0, maxOpenPositions: 3 };
    const research = prediction({ instrument: "BEL", eligibility: elig as never, classification: { direction: "BUY", status: "WATCH", research: true, setupScore: 80, candidateStrategyId: "FUT-09", reasonCodes: ["INSUFFICIENT_VALIDATION"], reasons: [{ code: "INSUFFICIENT_VALIDATION", message: "not validated" }], scoringPolicy: "v2" } as never });
    radar = { data: radarData([research], true), isLoading: false };
    renderRadar();
    const box = within(screen.getByRole("region", { name: "Will following this make money?" }));
    expect(box.getByText("Not proven yet.")).toBeInTheDocument();
    expect(box.getByText(/research setup \(paper only\)/)).toBeInTheDocument();
    expect(box.getByText(/of 30 paper trades finished/)).toBeInTheDocument();
    expect(box.getByText(/one lot would risk more than 0.25% of your capital/)).toBeInTheDocument();
  });

  it("honest answer: a Ready trade is 'possibly - but nothing is guaranteed', never a promise", () => {
    status = radarOn();
    const ready = prediction({ signal: "BUY" as never, status: "READY" as never, classification: { direction: "BUY", status: "READY", setupScore: 85, candidateStrategyId: "FUT-01", reasonCodes: ["VALIDATED"], reasons: [{ code: "VALIDATED", message: "validated" }], scoringPolicy: "v2" } as never });
    radar = { data: radarData([ready], false), isLoading: false };
    renderRadar();
    const box = within(screen.getByRole("region", { name: "Will following this make money?" }));
    expect(box.getByText("Possibly - but nothing is guaranteed.")).toBeInTheDocument();
    expect(box.getByText(/Set your trading capital/)).toBeInTheDocument();
  });

  it("expected-return ranking: NO TRADE, research kept apart from a recommendation, conservative values shown even when negative", () => {
    status = radarOn();
    const opp = (o: Record<string, unknown>) => ({
      side: "SELL", strategyId: "FUT-01", strategyName: "Trend Following", verdict: "PRELIMINARY", validated: false, failed: false, entry: 1000, stopLoss: 1020, target: 960, riskPerLot: 10_000,
      history: { trades: 117, winRate: 51.3, winRateLow: 42.3, avgWinR: 1.57, avgLossR: 1.21 }, targetHitRate: 41.9, avgNetWinPerLot: 15_680, avgNetLossPerLot: 12_070,
      expectedNetPerLot: 2_160, conservativeNetPerLot: -330, expectedR: 0.216, conservativeR: -0.033, expectedMovePts: 33.6, expectedAdversePts: 15.4, gapRiskPerLot: 7_500, gapBeyondStop: false, eventInWindow: null, confidence: "MODERATE", notes: [],
      instrument: "SBIN", profile: "SWING", contract: "SBINFUT", expiry: "2026-12-29", segment: "STOCK", role: "RESEARCH", recommendationPermitted: true, affordableLots: 0, marginPerLot: 100_000, returnOnMarginPct: -0.33, ...o,
    });
    const ranking = { decision: "NO_TRADE", validated: null, research: opp({}), monitor: [opp({}), opp({ instrument: "INFY", side: "BUY", strategyId: "FUT-11", role: "MONITOR", conservativeNetPerLot: -900, affordableLots: null })], considered: 40, withHistory: 12, note: "NO TRADE: no validated opportunity with a positive conservative edge." };
    radar = { data: { ...radarData([prediction()]), ranking } as never, isLoading: false };
    renderRadar();
    const panel = within(screen.getByRole("region", { name: "Opportunities by expected return" }));
    expect(panel.getByText("NO TRADE")).toBeInTheDocument();
    expect(panel.getByText(/None - no strategy has passed testing with a positive conservative edge/)).toBeInTheDocument();
    expect(panel.getByText(/Strongest research candidate \(paper only\)/)).toBeInTheDocument();
    const table = within(panel.getByRole("table", { name: "Top five to monitor" }));
    expect(table.getAllByText("−₹330")).toHaveLength(1);
    expect(table.getByText("set capital")).toBeInTheDocument();
    expect(table.getByText("0 lots")).toBeInTheDocument();
    expect(table.getByText("Research · paper")).toBeInTheDocument();
  });

  it("best-of strip: no validated opportunity is said plainly; the strongest candidates show their real status", () => {
    status = radarOn();
    const research = prediction({ instrument: "BEL", profile: "SWING", classification: { direction: "BUY", status: "WATCH", research: true, setupScore: 80, candidateStrategyId: "FUT-09", reasonCodes: ["INSUFFICIENT_VALIDATION"], reasons: [{ code: "INSUFFICIENT_VALIDATION", message: "not validated" }], scoringPolicy: "v2" } as never });
    radar = { data: radarData([research]), isLoading: false };
    renderRadar();
    const strip = within(screen.getByRole("region", { name: "Best candidates" }));
    expect(strip.getByText(/None right now - no strategy has passed testing yet/)).toBeInTheDocument();
    const bull = strip.getByRole("button", { name: "Best bullish: BEL" });
    expect(bull).toHaveTextContent("Research · paper only");
    expect(bull).toHaveTextContent("FUT-09");
    expect(strip.getByRole("button", { name: "Best Swing: BEL" })).toBeInTheDocument();
    expect(strip.getAllByText("Nothing forming")).toHaveLength(2); // bearish, positional
  });
});

describe("Futures Radar: classification (direction, status, reasons)", () => {
  // These tests look at every row; the radar shows only READY / WATCH signals by default.
  beforeEach(() => { localStorage.setItem("futures.radar.showNoTrade", "true"); });
  const renderRadar = () => render(<MemoryRouter initialEntries={["/futures/radar"]}><Routes><Route path="/futures/radar" element={<FuturesRadarPage />} /></Routes></MemoryRouter>);

  it("shows AVOID with its reason and the planned levels as not actionable", () => {
    status = radarOn();
    const avoid = prediction({
      entryRange: { minimum: 1800, maximum: 1805 }, stopLoss: 1760, targets: [{ level: 1850, multiple: 1, note: null }, { level: 1900, multiple: 2, note: null }, { level: 1950, multiple: 3, note: null }],
      classification: { direction: "BUY", status: "AVOID", reasonCodes: ["NEGATIVE_HISTORICAL_EXPECTANCY"], reasons: [{ code: "NEGATIVE_HISTORICAL_EXPECTANCY", message: "FAILED: 130 trades, −₹2,27,248" }], candidateStrategyId: "FUT-01", setupScore: 82, scoringPolicy: "v2-renormalize" },
    });
    const summary = { instrumentsScanned: 54, counts: { READY: 0, WATCH: 3, EMERGING: 5, AVOID: 1, NO_TRADE: 40, DATA_UNAVAILABLE: 5, BUY: 6, SELL: 3 }, validatedStrategies: 0, dataHealth: { status: "OK" as const, dataUnavailable: 5, lastError: null } };
    radar = { data: { ...radarData([avoid]), status: { ...radarData([]).status, ...summary } }, isLoading: false };
    renderRadar();
    const table = within(screen.getByRole("table", { name: "All contracts" }));
    expect(table.getByText("Avoid")).toBeInTheDocument();
    expect(table.getByText("This strategy lost money in past testing")).toBeInTheDocument(); // the reason in plain words
    expect(table.getByText("Leaning BUY · FUT-01")).toBeInTheDocument();
    expect(table.getByText("If it triggers · not a suggestion yet")).toBeInTheDocument();
  });
});

describe("Futures Radar: decision details (why / when / when not)", () => {
  beforeEach(() => { localStorage.setItem("futures.radar.showNoTrade", "true"); });
  const renderRadar = () => render(<MemoryRouter initialEntries={["/futures/radar"]}><Routes><Route path="/futures/radar" element={<FuturesRadarPage />} /></Routes></MemoryRouter>);

  it("a WATCH setup can't be traded; it shows R:R per target, what's needed for READY, risk and the market status", () => {
    status = { ...radarOn(), features: { ...radarOn().features, FUTURES_PAPER_TRADING_ENABLED: true } };
    const watch = prediction({
      instrument: "SENSEX", entryRange: { minimum: 83758.4, maximum: 83801.6 }, stopLoss: 84100.45, targets: [{ level: 83459.55, multiple: 1, note: null }, { level: 83139.1, multiple: 2, note: null }, { level: 82818.65, multiple: 3, note: null }],
      scenarioPerLot: { netProfitAtTarget1: 5921, netProfitAtTarget2: 12330, netProfitAtTarget3: 18740, netLossAtStop: 6897 }, rewardRiskByTarget: [0.86, 1.79, 2.72], netRewardRisk: 1.79,
      classification: { direction: "SELL", status: "WATCH", reasonCodes: ["SCORE_BELOW_READY"], reasons: [{ code: "SCORE_BELOW_READY", message: "SELL: score 70.0 below 75" }], candidateStrategyId: "FUT-02", setupScore: 70, scoringPolicy: "v2-renormalize" },
      readiness: { passed: 6, total: 8, strategyId: "FUT-02", nextStep: "Waiting for: SELL score at least 75 (70.0 / 100 (watch 65))", items: [
        { key: "data", label: "Market data fresh and complete", group: "DATA", passed: true, detail: "65 of 100 score points measurable" },
        { key: "cond:Short build-up", label: "Short build-up", group: "STRATEGY", passed: true, detail: "daily OI SHORT_BUILDUP" },
        { key: "score", label: "SELL score at least 75", group: "SCORE", passed: false, detail: "70.0 / 100 (watch 65)" },
      ] },
      riskLevel: { level: "MODERATE", reasons: ["stop 0.38% away", "spread 0.06%"] },
      timeframes: [{ role: "entry", timeframe: "15minute", direction: -1, strength: 65, adx: 24 }, { role: "confirmation", timeframe: "1hour", direction: -1, strength: 78, adx: 28 }, { role: "primary", timeframe: "4hour", direction: -1, strength: 82, adx: 31 }],
    });
    const market = { open: false, phase: "CLOSED", lastQuoteAt: new Date(Date.now() - 600_000).toISOString(), lastScanAt: new Date().toISOString(), quoteAgeSeconds: 600, nextSession: { at: null, label: "Mon, 30 Nov, 09:15 am IST", openNow: false } };
    radar = { data: { ...radarData([watch]), status: { ...radarData([]).status, market } }, isLoading: false };
    renderRadar();
    const table = within(screen.getByRole("table", { name: "All contracts" }));
    expect(table.getByRole("button", { name: "Trade unavailable for SENSEX - WATCH" })).toBeDisabled();
    expect(table.getByText("1:0.86")).toBeInTheDocument(); // T1 is ~1:0.86, not the T2 1:1.79
    expect(table.getByText("1:1.79")).toBeInTheDocument();
    expect(table.getByText("1:2.72")).toBeInTheDocument();
    expect(table.getByText(/6 of 8 checks passed · needs SELL score at least 75/)).toBeInTheDocument();
    expect(table.getByText("Almost ready")).toBeInTheDocument(); // WATCH, in plain words
    expect(table.getByText("Moderate risk")).toBeInTheDocument();
    expect(table.getByText(/↓ ↓ ↓/)).toBeInTheDocument();
    const bar = within(screen.getByRole("status", { name: "Market status" }));
    expect(bar.getByText("Market closed")).toBeInTheDocument();
    expect(bar.getByText(/Mon, 30 Nov, 09:15 am IST/)).toBeInTheDocument();
    expect(bar.getByText(/not actionable/)).toBeInTheDocument();
  });
});

describe("Futures Radar: market intelligence, active signals and eligibility", () => {
  beforeEach(() => { localStorage.setItem("futures.radar.showNoTrade", "true"); });
  afterEach(() => { activeSignals = undefined; });
  it("overview counts come from the backend (visible vs scanned); after the close data reads 'previous session', not stale; active signals are monitored", () => {
    status = radarOn();
    const p = prediction({ classification: { direction: "BUY", status: "WATCH", reasonCodes: ["MARKET_SESSION_CLOSED"], reasons: [{ code: "MARKET_SESSION_CLOSED", message: "Market is closed - a setup for the next session" }], candidateStrategyId: "FUT-01", setupScore: 80, scoringPolicy: "v2-renormalize" }, dataStatus: "HISTORICAL_ONLY", lastQuoteAt: new Date(Date.now() - 3_600_000).toISOString(), session: { status: "MARKET_CLOSED", label: "Market closed for the day", tradable: false }, basedOnPreviousSession: true, referencePrice: 1810 });
    const market = { open: false, phase: "CLOSED", lastQuoteAt: new Date(Date.now() - 3_600_000).toISOString(), lastScanAt: new Date().toISOString(), quoteAgeSeconds: 3600, nextSession: { at: null, label: "Mon, 30 Nov, 09:15 am IST", openNow: false } };
    const overview = { breadth: { bullish: 30, bearish: 18, neutral: 6 }, marketRegime: { basis: "NIFTY", directional: "WEAK_BULLISH", volatility: "NORMAL" }, strongestSectors: [{ sector: "IT", medianChangePercent: 1.2, direction: "UP", breadth: 0.8 }], weakestSectors: [{ sector: "METALS", medianChangePercent: -0.9, direction: "DOWN", breadth: 0.2 }], contractsAvailable: 161, contractsScanned: 54, analysed: 54, unavailable: 0, skipped: 0, failed: 0, scanDurationMs: 4200, activeSignals: 1, nextScanAt: new Date().toISOString() };
    radar = { data: { ...radarData([p]), status: { ...radarData([]).status, market, overview, counts: { READY: 0, WATCH: 2, EMERGING: 40, AVOID: 3, NO_TRADE: 9, DATA_UNAVAILABLE: 0, BUY: 20, SELL: 10, total: 54 } as never, visibleCounts: { READY: 0, WATCH: 0, EMERGING: 0, AVOID: 0, NO_TRADE: 1, DATA_UNAVAILABLE: 0, BUY: 0, SELL: 0, total: 1 } as never } }, isLoading: false };
    activeSignals = { total: 1, page: 1, pageSize: 50, items: [{ id: "a1", instrument: "HDFCBANK", profile: "SWING", strategyId: "FUT-01", direction: "BUY", lifecycle: "ACTIVE", entryPrice: 1800, entryMin: 1799, entryMax: 1801, lotSize: 550, lots: 1, totalRisk: 11000, stopLoss: 1780, t1Hit: true, t2Hit: false, t3Hit: false, mfeR: 1.2, maeR: 0.3, issuedAt: new Date().toISOString() }], summary: {}, scope: { note: "" } };
    render(<MemoryRouter initialEntries={["/futures/radar"]}><Routes><Route path="/futures/radar" element={<FuturesRadarPage />} /></Routes></MemoryRouter>);
    const mi = within(screen.getByRole("region", { name: "Market intelligence" }));
    expect(mi.getByText("54 scanned of 161")).toBeInTheDocument();
    expect(mi.getByText("1 of 1")).toBeInTheDocument(); // shown under the filters vs the filtered total
    expect(mi.getByText("30↑ 18↓ 6→")).toBeInTheDocument();
    expect(mi.getByText("IT +1.2%")).toBeInTheDocument();
    expect(mi.getByText(/\(previous session\)/)).toBeInTheDocument();
    expect(within(screen.getByRole("table", { name: "All contracts" })).queryByText("Stale")).toBeNull(); // the row: previous session, not stale
    expect(screen.getByText("Previous session data")).toBeInTheDocument();
    const act = within(screen.getByRole("region", { name: "Active signals" }));
    expect(act.getByText("HDFCBANK")).toBeInTheDocument();
    expect(act.getByText("+₹5,500 · 0.50R")).toBeInTheDocument(); // (1810 - 1800) x 550, / 11,000 risk
    activeSignals = undefined;
  });
});

describe("Futures opportunity detail: decision panels", () => {
  it("shows the readiness checklist, timeframe table, score breakdown (not a probability), futures context and stability", () => {
    status = radarOn();
    const p = prediction({
      readiness: { passed: 1, total: 2, strategyId: "FUT-01", nextStep: "Waiting for: BUY score at least 75 (68.0 / 100 (watch 65))", items: [{ key: "data", label: "Market data fresh and complete", group: "DATA", passed: true, detail: "ok" }, { key: "score", label: "BUY score at least 75", group: "SCORE", passed: false, detail: "68.0 / 100 (watch 65)" }] },
      timeframes: [{ role: "entry", timeframe: "1hour", direction: 1, strength: 72, adx: 26 }, { role: "confirmation", timeframe: "4hour", direction: 1, strength: 80, adx: 30 }, { role: "primary", timeframe: "day", direction: 0, strength: 45, adx: 18 }],
      scores: { buy: { total: 52, maxAchievable: 75, score: 69.3, factors: [{ factor: "trend", score: 85, weight: 20, contribution: 17, detail: "primary 70, confirmation 100" }, { factor: "oiBuildup", score: null, weight: 20, contribution: 0, detail: "daily UNAVAILABLE" }] }, sell: { total: 20, maxAchievable: 75, score: 26.7, factors: [] } },
      intel: { stopDistancePct: 1.2, atrPct: 0.9, spreadPct: 0.02, basis: 7.5, fairValueDeviationPct: 0.1, futuresChangePct: 0.8, oiChangePct: 3.1, relativeVolume: 1.6 },
      riskLevel: { level: "MODERATE", reasons: ["stop 1.20% away"] }, marginEstimatePerLot: 198275, tradingDaysToExpiry: 22,
      stability: { firstDetectedAt: new Date(Date.now() - 600_000).toISOString(), lastConfirmedAt: new Date().toISOString(), consecutiveScans: 10, previousScore: 66, scoreChange: 2, history: [{ status: "EMERGING", direction: "BUY", at: "" }, { status: "WATCH", direction: "BUY", at: "" }], held: null },
      strategyHistory: { evaluated: 9, winRate: 55.6, avgNetR: 0.42, profitFactor: 2.1, t1HitRate: 44.4, maxDrawdownR: 1.3, sampleLabel: "Insufficient sample" },
    });
    radar = { data: radarData([p]), isLoading: false };
    render(<MemoryRouter initialEntries={["/futures/radar/SWING/HDFCBANK"]}><Routes><Route path="/futures/radar/:profile/:instrument" element={<FuturesRadarDetailPage />} /></Routes></MemoryRouter>);
    const ready = within(screen.getByRole("region", { name: "Setup readiness" }));
    expect(ready.getByText(/Waiting for: BUY score at least 75/)).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Multi-timeframe trend" })).getByText(/2\/3 agree|0\/3 agree/)).toBeInTheDocument();
    const score = within(screen.getByRole("region", { name: "Score breakdown" }));
    expect(score.getByText(/not a probability of success/)).toBeInTheDocument();
    expect(score.getByText("not measurable")).toBeInTheDocument();
    const intel = within(screen.getByRole("region", { name: "Futures intelligence" }));
    expect(intel.getByText("₹1,98,275")).toBeInTheDocument();
    expect(intel.getByText(/Moderate/)).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Stability" })).getByText("10 scans in a row")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Strategy track record" })).getByText("55.6%")).toBeInTheDocument();
  });

  it("profitability per target and capital eligibility (margin estimated, never auto-approved)", () => {
    status = radarOn();
    const p = prediction({
      profitability: { referenceEntry: 1802.5, worstEntry: 1802.7, targets: [{ target: 1, level: 1819.9, grossProfit: 9570, charges: 180, netProfit: 9390, netRewardRisk: 0.98 }, { target: 2, level: 1837.3, grossProfit: 19140, charges: 190, netProfit: 18950, netRewardRisk: 1.97 }, { target: 3, level: 1854.7, grossProfit: 28710, charges: 200, netProfit: 28510, netRewardRisk: 2.96 }], grossLossAtStop: 9405, chargesAtStop: 180, netLossAtStop: 9585, netLossAtStopWorstEntry: 9695, riskPerUnit: 17.1, riskPerLot: 9405, slippageEstimate: 395, slippageBps: 2, note: "A stop-loss is not a guaranteed maximum loss." },
      eligibility: { status: "NOT_ASSESSED", reasons: ["1 lot fits your risk budget; margin ₹1,98,275 per lot is an estimate - confirm with your broker before trading"], capital: 5_000_000, riskBudget: 12500, riskPerLot: 9695, riskLots: 1, marginPerLot: 198275, marginIsEstimate: true, marginLots: 12, permittedLots: 1, notionalPerLot: 991375, openPositions: 0, maxOpenPositions: 3 },
    });
    radar = { data: radarData([p]), isLoading: false };
    render(<MemoryRouter initialEntries={["/futures/radar/SWING/HDFCBANK"]}><Routes><Route path="/futures/radar/:profile/:instrument" element={<FuturesRadarDetailPage />} /></Routes></MemoryRouter>);
    const prof = within(screen.getByRole("region", { name: "Profitability" }));
    expect(prof.getByText("1 : 0.98")).toBeInTheDocument();
    expect(prof.getByText("1 : 1.97")).toBeInTheDocument();
    expect(prof.getByText(/least favourable entry 1802.7/)).toBeInTheDocument();
    const cap = within(screen.getByRole("region", { name: "Capital and risk" }));
    expect(cap.getByText("Not fully assessed")).toBeInTheDocument();
    expect(cap.getByText(/is an estimate - confirm with your broker/)).toBeInTheDocument();
    expect(cap.getByText("Permitted lots").nextSibling).toHaveTextContent("1");
  });
});

describe("Futures Radar: backtest evidence gate", () => {
  // These tests look at every row; the radar shows only READY / WATCH signals by default.
  beforeEach(() => { localStorage.setItem("futures.radar.showNoTrade", "true"); });
  const gate = { enabled: true, minimumTrades: 20, minimumProfitFactor: 1.1, maximumAgeDays: 7, minimumProfitablePeriods: 3 };
  const renderRadar = () => render(
    <MemoryRouter initialEntries={["/futures/radar"]}>
      <Routes><Route path="/futures/radar" element={<FuturesRadarPage />} /></Routes>
    </MemoryRouter>,
  );
  const passed = { passed: true, detail: "Profitable in backtest: 47 trades, +₹40,968, profit factor 1.13, made money in 3 of 4 periods", trades: 47, totalNet: 40968, profitFactor: 1.13, winRate: 0.447, runId: "r1", testedAt: new Date().toISOString(), period: null, profitablePeriods: 3, periods: 4 };

  it("each signal shows its backtest record", async () => {
    status = radarOn();
    evidence = {
      gate,
      rows: [
        { ...passed, profile: "SWING", strategyId: "FUT-01", side: "BUY" },
        { passed: false, detail: "Lost money in backtest: 26 trades, −₹40,515, profit factor 0.67", trades: 26, totalNet: -40515, profitFactor: 0.67, winRate: 0.27, runId: "r1", testedAt: null, period: null, profile: "SWING", strategyId: "FUT-03", side: "BUY" },
        { passed: false, detail: "Lost money in backtest: 544 trades, −₹3,79,772, profit factor 0.67", trades: 544, totalNet: -379772, profitFactor: 0.67, winRate: 0.33, runId: "r1", testedAt: null, period: null, profile: "INTRADAY", strategyId: "FUT-06", side: "SELL" },
      ],
    };
    const buy = prediction({ signal: "BUY", positionDirection: "LONG", strategyId: "FUT-01", strategyName: "Trend Following", status: "READY", entryRange: { minimum: 1800, maximum: 1805 }, stopLoss: 1760, targets: [{ level: 1850, multiple: 1, note: null }, { level: 1900, multiple: 2, note: null }], backtest: passed });
    radar = { data: { ...radarData([buy]), status: { ...radarData([]).status, evidenceGate: gate } }, isLoading: false };
    const user = userEvent.setup();
    renderRadar();
    expect(within(screen.getByRole("table", { name: "All contracts" })).getByText("✓ Backtest +₹40,968 · 47 trades")).toBeInTheDocument();
    expect(screen.getByText(/Profitable in backtest: 47 trades/, { selector: ".fut-spot-bt" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Backtest filter" })).toBeNull(); // the radar stays simple - details live on each row
    void user;
    evidence = undefined;
  });

  it("a signal blocked by its backtest record says why", () => {
    status = radarOn();
    evidence = { gate, rows: [] };
    const blocked = prediction({ backtest: { ...passed, passed: false, detail: "Lost money in backtest: 547 trades, −₹75,007, profit factor 0.94" } });
    radar = { data: { ...radarData([blocked]), status: { ...radarData([]).status, evidenceGate: gate } }, isLoading: false };
    renderRadar();
    expect(within(screen.getByRole("table", { name: "All contracts" })).getByText("✕ Lost money in past testing")).toBeInTheDocument();
    evidence = undefined;
  });
});

describe("Radar: Options | Futures toggle", () => {
  const page = (segment: "OPTIONS" | "FUTURES", at: string) => render(
    <MemoryRouter initialEntries={[at]}><RadarSegmentLayout segment={segment}><div>page body</div></RadarSegmentLayout></MemoryRouter>,
  );

  it("with the Futures module off, the switch still shows (Futures says it's coming) and the Options Radar is unchanged", () => {
    status = allOff();
    page("OPTIONS", "/radar");
    expect(screen.getByText("page body")).toBeInTheDocument();
    const toggle = screen.getByRole("navigation", { name: "Market segment" });
    expect(within(toggle).getByRole("link", { name: /Options/ })).toHaveAttribute("aria-current", "page");
    expect(within(toggle).getByRole("link", { name: /Futures/ }).getAttribute("href")).toBe("/futures/radar");
    expect(screen.queryByRole("navigation", { name: "Futures pages" })).toBeNull();
  });

  it("with Futures on, Options is selected on the Radar and Futures leads to the Futures Radar", () => {
    status = allOn();
    page("OPTIONS", "/radar");
    const toggle = screen.getByRole("navigation", { name: "Market segment" });
    expect(within(toggle).getByRole("link", { name: /Options/ })).toHaveAttribute("aria-current", "page");
    expect(within(toggle).getByRole("link", { name: /Futures/ }).getAttribute("href")).toBe("/futures/radar");
    expect(screen.queryByRole("navigation", { name: "Futures pages" })).toBeNull();
    expect(screen.getByText("page body")).toBeInTheDocument();
  });

  it("on the Futures side the switch shows Futures selected and no extra page tabs (kept simple, like Options)", () => {
    status = allOn();
    page("FUTURES", "/futures/radar");
    expect(screen.queryByRole("navigation", { name: "Futures pages" })).toBeNull();
    expect(within(screen.getByRole("navigation", { name: "Market segment" })).getByRole("link", { name: /Futures/ })).toHaveAttribute("aria-current", "page");
  });
});

const allOn = (): FuturesStatusDto => ({ enabled: true, features: { ...allOff().features, FUTURES_ENABLED: true, FUTURES_MARKET_DATA_ENABLED: true, FUTURES_RADAR_ENABLED: true, FUTURES_PREDICTION_ENABLED: true, FUTURES_PAPER_TRADING_ENABLED: true, FUTURES_ROLLOVER_ENABLED: true } });

describe("Futures paper trading page", () => {
  const account = {
    account: { startingCapital: 5_000_000, cash: 4_999_905.96, unrealized: -65, equity: 4_999_840.96, blockedMargin: 203_213.4, available: 4_796_627.56, grossNotional: 1_693_445,
      marginUtilisationPct: 4.06, unpricedPositions: 0, chargesPaid: 94.04, todayPnl: -159.04, closedTrades: 0, realizedGross: 0, lastSettledDate: null, marginNote: "Margin is an estimate (12% index / 20% stock of notional) - no broker margin API yet." },
    positions: [{ id: "pos1", underlying: "NIFTY", tradingSymbol: "NIFTY FUT 29 DEC 26", instrumentKey: "NSE_FO|58875", segment: "INDEX", expiry: "2026-12-29", direction: "LONG", lots: 1, quantity: 65, lotSize: 65,
      avgEntryPrice: 26053, stopLoss: 26003, target: 26153, mark: 26052, ltp: 26052, openPnl: -65, settledPnl: 0, totalPnl: -65, charges: 94.04, blockedMargin: 203_213.4, openedAt: new Date().toISOString(), predictionId: null, tradingDaysToExpiry: 22 }],
  };

  it("shows the account, says margin is an estimate, and closes a position", async () => {
    status = allOn();
    paperAccount = { data: account };
    market = { data: marketData([{ underlying: "NIFTY", segment: "INDEX", spot: 25930, rolloverPct: 7.2, calendarSpread: 150, contracts: [quote({ ltp: 26052, bid: 26052, ask: 26053 })] }]), isLoading: false };
    closePosition.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    const user = userEvent.setup();
    render(<MemoryRouter><FuturesPaperPage /></MemoryRouter>);
    expect(screen.getAllByText(/Margin is an estimate/).length).toBeGreaterThan(0);
    expect(screen.getByText("NIFTY FUT 29 DEC 26 · 22d")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(closePosition).toHaveBeenCalledWith("pos1");
  });

  it("the order needs a stop-loss; preview lists every check; a rejection is shown with its reason", async () => {
    status = allOn();
    paperAccount = { data: { ...account, positions: [] } };
    market = { data: marketData([{ underlying: "NIFTY", segment: "INDEX", spot: 25930, rolloverPct: 7.2, calendarSpread: 150, contracts: [quote({ ltp: 26052, bid: 26052, ask: 26053 })] }]), isLoading: false };
    previewOrder.mockReturnValue({ unwrap: () => Promise.resolve({ allowed: false, checks: [{ check: "Risk per trade", passed: false, detail: "planned risk ₹3438 vs budget ₹2500" }], expectedFillPrice: 26053, quantity: 65, estimatedMargin: 203213.4, estimatedEntryCharges: 94.04, plannedRisk: 3438.08, marginIsEstimate: true }) });
    placeOrder.mockReturnValue({ unwrap: () => Promise.resolve({ order: { status: "REJECTED", rejectReason: "Risk per trade: planned risk ₹3438 vs budget ₹2500" }, duplicate: false }) });
    const user = userEvent.setup();
    render(<MemoryRouter><FuturesPaperPage /></MemoryRouter>);
    expect(screen.getByRole("button", { name: "Place paper BUY" })).toBeDisabled();
    await user.type(screen.getByLabelText(/Stop-loss/), "26003");
    await user.click(screen.getByRole("button", { name: "Preview" }));
    expect(await screen.findByLabelText("Order checks")).toHaveTextContent("Risk per trade — planned risk ₹3438 vs budget ₹2500");
    await user.click(screen.getByRole("button", { name: "Place paper BUY" }));
    expect(placeOrder).toHaveBeenCalledWith(expect.objectContaining({ instrumentKey: "NSE_FO|58875", side: "BUY", lots: 1, orderType: "MARKET", stopLoss: 26003 }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Rejected: Risk per trade");
  });
});

describe("Futures predictions and rollover pages", () => {
  it("predictions: empty state explains when rows appear; small samples are flagged", () => {
    status = allOn();
    const s = { issued: 3, evaluated: 2, target: 1, stop: 1, ambiguous: 0, timeout: 0, noData: 0, pending: 1, hitRate: 0.5, averageR: 0, sampleWarning: "Only 2 evaluated - too few to judge (needs 30+)" };
    predictions = { data: { summary: { overall: s, byStrategy: { "FUT-01": s } }, items: [] }, isLoading: false };
    render(<MemoryRouter><FuturesPredictionsPage /></MemoryRouter>);
    expect(screen.getAllByText(/too few to judge/).length).toBe(2);
    expect(screen.getByText(/NO TRADE results aren't recorded/)).toBeInTheDocument();
  });

  it("rollover: shows the stage, carry and settlement type, with reminders", () => {
    status = allOn();
    rollover = { data: { generatedAt: new Date().toISOString(), rows: [
      { underlying: "NIFTY", segment: "INDEX", settlement: "CASH", current: { tradingSymbol: "NIFTY DEC", expiry: "2026-12-29", ltp: 26052, oi: 12194065 }, next: { tradingSymbol: "NIFTY JAN", expiry: "2027-01-25", ltp: 26202, oi: 955955 },
        tradingDaysToExpiry: 22, stage: "NORMAL", policy: "Normal evaluation", rolloverPct: 7.2, rolloverChangeToday: 0.1, calendarSpread: 150.6, calendarSpreadPct: 0.578, annualisedCarryPct: 7.81, reminder: null },
      { underlying: "RELIANCE", segment: "STOCK", settlement: "PHYSICAL", current: null, next: null, tradingDaysToExpiry: 4, stage: "COMPARE_CONTRACTS", policy: "3-5 trading days left", rolloverPct: 27.9, rolloverChangeToday: null,
        calendarSpread: 8.8, calendarSpreadPct: 0.63, annualisedCarryPct: 8.5, reminder: "RELIANCE 2026-12-29: 3-5 trading days left. Stock futures are physically settled - hold to expiry means delivery." },
    ] }, isLoading: false };
    render(<MemoryRouter><FuturesRolloverPage /></MemoryRouter>);
    expect(screen.getByText("7.81%")).toBeInTheDocument();
    expect(screen.getByText("Compare Contracts")).toBeInTheDocument();
    expect(screen.getByText("Physical delivery")).toBeInTheDocument();
    expect(screen.getByText(/hold to expiry means delivery/)).toBeInTheDocument();
  });
});

describe("Futures backtest page", () => {
  const metrics = (o: Record<string, unknown> = {}) => ({ trades: 46, wins: 23, losses: 23, winRate: 0.5, averageWin: 9000, averageLoss: -4000, netExpectancy: 2948, expectancyR: 0.188, expectancyRInterval: [-0.123, 0.611],
    profitFactor: 1.53, totalNet: 135612.52, totalCharges: 9000, maxDrawdown: 60000, maxConsecutiveLosses: 4, sharpePerTrade: 0.1, sortinoPerTrade: 0.2, averageHoldingBars: 12, averageMfeR: 1.1, averageMaeR: 0.6, exitReasons: { STOP: 20, TARGET: 16 }, ...o });
  const T = Date.parse("2026-10-05T05:00:00Z");
  const t = (o: Record<string, unknown>) => ({ symbol: "NIFTY", strategyId: "FUT-01", side: "BUY", entryTime: T, entryPrice: 25000, exitTime: T + 7_200_000, exitPrice: 25200, exitReason: "TARGET", lotSize: 75, lots: 1, grossPnl: 15000, charges: 200, netPnl: 14800, rMultiple: 1.9, holdingBars: 2, mfeR: 2, maeR: 0.2, ...o });
  const doneRun = {
    id: "run1", status: "DONE", params: { profile: "SWING", from: "2025-11-27", to: "2026-11-27" }, error: null, createdAt: new Date().toISOString(), startedAt: null, finishedAt: new Date().toISOString(),
    results: {
      period: { from: "2025-11-27T03:45:00.000Z", to: "2026-11-26T09:45:00.000Z" }, symbolsTested: 54, symbolsRequested: 54, overall: metrics({ trades: 98, expectancyR: 0.04 }),
      byStrategy: [
        { strategyId: "FUT-01", name: "Trend Following", side: "BUY", metrics: metrics(), folds: [{ from: "", to: "", trades: 20, expectancyR: 0.3, totalNet: 1 }, { from: "", to: "", trades: 9, expectancyR: -0.2, totalNet: -1 }], verdict: "FAIL", reasons: ["90% interval -0.123 to 0.611R includes zero or below"], testable: true },
        { strategyId: "FUT-02", name: "OI Buildup", side: "BUY", metrics: metrics({ trades: 0, expectancyR: null, expectancyRInterval: null, profitFactor: null, totalNet: 0 }), folds: [], verdict: "INSUFFICIENT_DATA", reasons: ["0 trades"], testable: false },
      ],
      skippedEntries: { outsideEntryRange: 10, rewardRisk: 0, overnight: 0, tooLargeForCapital: 355 },
      assumptions: ["No historical OI: the OI Buildup strategy (FUT-02) and the OI factor can't be tested."],
      portfolio: { startingCapital: 500000, endingCapital: 635612.52, netPnl: 135612.52, returnPct: 27.12, cagrPct: 27.1, maxDrawdown: 60000, maxDrawdownPct: 9.8, calmar: 2.77, payoffRatio: 2.25, bestTrade: 30000, worstTrade: -9000, averageHoldingDays: 1.4, days: 365, tradesPerMonth: 8.1 },
      equity: [{ time: T - 86_400_000, equity: 500000, drawdown: 0, drawdownPct: 0, trades: 0 }, { time: T + 7_200_000, equity: 514800, drawdown: 0, drawdownPct: 0, trades: 1 }, { time: T + 86_400_000, equity: 509800, drawdown: 5000, drawdownPct: 0.97, trades: 2 }],
      monthly: [{ month: "2026-10", trades: 2, wins: 1, net: 9800, returnPct: 1.96 }, { month: "2026-11", trades: 1, wins: 0, net: -4000, returnPct: -0.8 }],
      bySymbol: [{ key: "NIFTY", trades: 2, winRate: 0.5, net: 9800, expectancyR: 0.4, profitFactor: 2.96, maxDrawdown: 5000 }, { key: "SBIN", trades: 1, winRate: 0, net: -4000, expectancyR: -1, profitFactor: 0, maxDrawdown: 4000 }],
      bySide: [{ key: "BUY", trades: 2, winRate: 0.5, net: 9800, expectancyR: 0.4, profitFactor: 2.96, maxDrawdown: 5000 }, { key: "SELL", trades: 1, winRate: 0, net: -4000, expectancyR: -1, profitFactor: 0, maxDrawdown: 4000 }],
      sizing: { capital: 500000, mode: "RISK_PERCENT", lots: 1, riskPercent: 1, riskBudget: 5000 },
      settings: { backtest: { slippageBps: 2, exitAtTarget: 2, assumedSpreadPercent: 0.03, folds: 4, minimumTrades: 30, minimumProfitFactor: 1.3 } },
      trades: [t({}), t({ entryTime: T + 3_600_000, exitTime: T + 86_400_000, netPnl: -5000, grossPnl: -4800, rMultiple: -1.05, exitReason: "STOP" }), t({ symbol: "SBIN", side: "SELL", strategyId: "FUT-05", exitTime: T + 40 * 86_400_000, netPnl: -4000, rMultiple: -1, exitReason: "STOP" })],
      sampleTrades: [],
    },
  };
  const backtestOn = () => ({ ...allOn(), features: { ...allOn().features, FUTURES_BACKTEST_ENABLED: true } });
  const doneSummary = { id: "run1", status: "DONE", params: { profile: "SWING", from: "2025-11-27", to: "2026-11-27" }, createdAt: new Date().toISOString(), finishedAt: null, error: null, progress: null, overall: { trades: 98, expectancyR: 0.04, totalNet: 135612.52 }, passed: 0 };

  it("shows each strategy's verdict with its reason, the assumptions, and that OI strategies need history", () => {
    status = backtestOn();
    backtestRuns = [doneSummary];
    backtestRun = doneRun;
    render(<MemoryRouter><FuturesBacktestPage /></MemoryRouter>);
    const verdicts = within(screen.getByRole("region", { name: "Strategy verdicts" }));
    expect(verdicts.getByTitle(/includes zero or below/)).toHaveTextContent("Fail");
    expect(verdicts.getByText("Too few trades")).toBeInTheDocument();
    expect(verdicts.getByText("needs OI history")).toBeInTheDocument();
    expect(verdicts.getByText("+0.19R")).toBeInTheDocument();
    expect(screen.getByText(/No historical OI/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "No strategy passed on this data" })).toBeInTheDocument();
  });

  it("shows the money: net and return on capital, CAGR, drawdown %, the equity curve, monthly returns, long vs short and by symbol", () => {
    status = backtestOn();
    backtestRuns = [doneSummary];
    backtestRun = doneRun;
    render(<MemoryRouter><FuturesBacktestPage /></MemoryRouter>);
    expect(screen.getByText("+27.12% on capital")).toBeInTheDocument();
    expect(screen.getByText("+27.1%")).toBeInTheDocument();
    expect(screen.getByText("9.80% from peak")).toBeInTheDocument();
    expect(screen.getByLabelText("Equity curve from ₹5,00,000 to ₹5,09,800")).toBeInTheDocument();
    const monthsGrid = within(screen.getByRole("table", { name: "Monthly returns" }));
    expect(monthsGrid.getByText("+2.0%")).toBeInTheDocument();
    expect(monthsGrid.getByText("-0.8%")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Long vs short" })).getByText("Short")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "By symbol" })).getByText("SBIN")).toBeInTheDocument();
    // Signals the sizing couldn't afford are counted, not hidden.
    expect(screen.getByText(/355 risked more than your per-trade budget in a single lot/)).toBeInTheDocument();
  });

  it("the trade log filters, sorts and pages every trade", async () => {
    status = backtestOn();
    backtestRuns = [doneSummary];
    backtestRun = doneRun;
    const user = userEvent.setup();
    render(<MemoryRouter><FuturesBacktestPage /></MemoryRouter>);
    const log = within(screen.getByRole("region", { name: "Trade log" }));
    expect(log.getByText("3 of 3 trades")).toBeInTheDocument();
    await user.selectOptions(log.getByLabelText("Filter by result"), "LOSS");
    expect(log.getByText("2 of 3 trades")).toBeInTheDocument();
    await user.selectOptions(log.getByLabelText("Filter by side"), "SELL");
    expect(log.getByText("1 of 3 trades")).toBeInTheDocument();
    expect(within(log.getByRole("table", { name: "Trades" })).getByText("SBIN")).toBeInTheDocument();
    await user.selectOptions(log.getByLabelText("Filter by side"), "");
    await user.selectOptions(log.getByLabelText("Filter by result"), "");
    await user.click(log.getByRole("button", { name: /Net P&L/ }));
    const firstRow = within(log.getByRole("table", { name: "Trades" })).getAllByRole("row")[1];
    expect(firstRow).toHaveTextContent("₹14,800"); // biggest net first
  });

  it("starts a run with the chosen settings, and refuses a second while one is running", async () => {
    status = backtestOn();
    startBacktest.mockReturnValue({ unwrap: () => Promise.resolve({ id: "run2" }) });
    const user = userEvent.setup();
    const { unmount } = render(<MemoryRouter><FuturesBacktestPage /></MemoryRouter>);
    await user.click(screen.getByRole("button", { name: /^Intraday/ }));
    await user.click(screen.getByLabelText("FUT-02"));
    await user.click(screen.getByRole("button", { name: "Run backtest" }));
    expect(startBacktest).toHaveBeenCalledWith({ profile: "INTRADAY", strategies: ["FUT-01", "FUT-03", "FUT-04", "FUT-05", "FUT-06"], capital: 500000, sizing: "FIXED_LOTS", lots: 1, slippageBps: 2, exitAtTarget: 2 });
    unmount();
    backtestRuns = [{ id: "run2", status: "RUNNING", params: { profile: "INTRADAY" }, createdAt: new Date().toISOString(), finishedAt: null, error: null, progress: { done: 10, total: 54 }, overall: null, passed: null }];
    render(<MemoryRouter><FuturesBacktestPage /></MemoryRouter>);
    expect(screen.getByRole("button", { name: "A backtest is running…" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Cancel this backtest" }));
    expect(cancelBacktest).toHaveBeenCalledWith("run2");
  });

  it("sends the period, symbols, risk sizing and execution settings; a finished run can be deleted", async () => {
    status = backtestOn();
    startBacktest.mockReturnValue({ unwrap: () => Promise.resolve({ id: "run3" }) });
    backtestRuns = [doneSummary];
    backtestRun = doneRun;
    const user = userEvent.setup();
    render(<MemoryRouter><FuturesBacktestPage /></MemoryRouter>);
    await user.click(screen.getByRole("button", { name: "1Y" }));
    await user.type(screen.getByLabelText("Symbols"), "nifty, reliance");
    await user.selectOptions(screen.getByLabelText("Position size"), "RISK_PERCENT");
    await user.clear(screen.getByLabelText("Risk per trade"));
    await user.type(screen.getByLabelText("Risk per trade"), "0.5");
    await user.selectOptions(screen.getByLabelText("Take profit at"), "1");
    await user.click(screen.getByRole("button", { name: "Run backtest" }));
    const body = startBacktest.mock.calls[0][0];
    expect(body).toMatchObject({ profile: "SWING", symbols: ["NIFTY", "RELIANCE"], sizing: "RISK_PERCENT", riskPercent: 0.5, exitAtTarget: 1 });
    expect(body.from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(body.lots).toBeUndefined();
    await user.click(screen.getByRole("button", { name: "Delete this run" }));
    expect(deleteBacktest).toHaveBeenCalledWith("run1");
  });

  it("shows how much history is stored, loads more on request, and explains a failed load", async () => {
    status = backtestOn();
    loadHistory.mockReturnValue({ unwrap: () => Promise.resolve({ running: true }) });
    backtestHistory = {
      symbols: 54,
      intervals: [
        { interval: "15minute", symbols: 54, first: "2026-11-06T03:45:00Z", allFrom: "2026-11-06T03:45:00Z", last: "2026-11-27T07:45:00Z", candles: 18000 },
        { interval: "1hour", symbols: 54, first: "2026-09-28T03:45:00Z", allFrom: "2026-09-28T03:45:00Z", last: "2026-11-27T07:45:00Z", candles: 15000 },
        { interval: "day", symbols: 54, first: "2025-10-22T18:30:00Z", allFrom: "2025-10-22T18:30:00Z", last: "2026-11-26T18:30:00Z", candles: 14000 },
        { interval: "week", symbols: 0, first: null, allFrom: null, last: null, candles: 0 },
      ],
      job: { running: false, years: 2, startedAt: null, finishedAt: "2026-11-27T08:00:00Z", done: 3, total: 216, current: null, candlesStored: 0, failedChunks: 12, error: "Upstox refused the history request - your Upstox session has probably expired. Reconnect Upstox and try again." },
    };
    const user = userEvent.setup();
    render(<MemoryRouter><FuturesBacktestPage /></MemoryRouter>);
    const panel = within(screen.getByRole("region", { name: "Price history" }));
    expect(panel.getByText("1.1 yr")).toBeInTheDocument();
    expect(panel.getByText("None stored")).toBeInTheDocument();
    expect(panel.getByRole("alert")).toHaveTextContent(/Reconnect Upstox/);
    // The builder says how much entry history the chosen style has - and that two months can't judge a strategy.
    expect(screen.getByText(/2.0 months of entry candles stored .* Too short to judge a strategy/)).toBeInTheDocument();
    await user.selectOptions(panel.getByLabelText("Years of history"), "3");
    await user.click(panel.getByRole("button", { name: /Load history/ }));
    expect(loadHistory).toHaveBeenCalledWith({ years: 3, source: "SPOT" });
    // Actual futures contracts + OI are a separate load (real futures prices, not the spot stand-in).
    await user.click(panel.getByRole("button", { name: /Load futures contracts \+ OI/ }));
    expect(loadHistory).toHaveBeenLastCalledWith({ years: 3, source: "FUTURES" });
  });
});

