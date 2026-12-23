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
let radarByProfile: Record<string, { data?: FuturesRadarDto; error?: unknown; isLoading: boolean }> | null = null;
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
let pastSignals: unknown = undefined;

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
    return radarByProfile?.[(args as { profile: string }).profile] ?? radar;
  },
  useGetFuturesEvidenceQuery: () => ({ data: evidence }),
  useGetFuturesSignalsQuery: (args: { lifecycle?: string }) => ({ data: args.lifecycle === "ACTIVE" ? activeSignals : (args as { ended?: string }).ended ? pastSignals : undefined }),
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
const { ReadyFutures } = await import("../../src/features/futures/ReadyFutures");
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

  it("tells the user to contact the admin when live data is offline", () => {
    market = { error: { code: "BROKER_NOT_CONNECTED", message: "Connect your Upstox account" }, isLoading: false };
    render(<MemoryRouter><FuturesMarketTable /></MemoryRouter>);
    expect(screen.getByText(/contact your admin/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Go to Connection" })).toBeNull();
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

describe("Futures Radar page (laid out like the Options Market Scanner)", () => {
  beforeEach(() => { localStorage.removeItem("futures.radar.displayMode"); localStorage.removeItem("futures.radar.showNoTrade"); });
  const renderRadar = () => render(
    <MemoryRouter initialEntries={["/futures/radar"]}>
      <Routes>
        <Route path="/futures/radar" element={<FuturesRadarPage />} />
        <Route path="/futures/radar/:profile/:instrument" element={<div>detail page</div>} />
      </Routes>
    </MemoryRouter>,
  );
  const paperOn = (): FuturesStatusDto => ({ ...radarOn(), features: { ...radarOn().features, FUTURES_PAPER_TRADING_ENABLED: true } });
  const sbin = (o: Partial<FuturesPredictionDto> = {}) => prediction({
    predictionId: "SBIN:SWING:1", instrument: "SBIN", instrumentKey: "NSE_FO|1", contract: "SBIN FUT 29 DEC 26", signal: "SELL", status: "READY", stopLoss: 812,
    targets: [{ level: 800, multiple: 1, note: null }, { level: 790, multiple: 2, note: null }], entryRange: { minimum: 805, maximum: 806 },
    scenarioPerLot: { netProfitAtTarget1: 7400, netProfitAtTarget2: 12900, netLossAtStop: 5100 }, rejectionReasons: [], ...o,
  });

  it("a contract with a call is a scanner card - view, status, risk / reward, plan - with three actions: lock, watchlist, details", () => {
    status = paperOn();
    radar = { data: radarData([sbin(), prediction({ signal: "NO_TRADE", classification: { direction: "NEUTRAL", status: "NO_TRADE", reasonCodes: ["NEUTRAL_BIAS"], reasons: [] } as never })]), isLoading: false };
    renderRadar();
    expect(screen.getByRole("heading", { name: "Futures Radar" })).toBeInTheDocument();
    // Above the cards, like the scanner: the KPI strip, the toolbar and the results header.
    expect(screen.getByText("passed every entry check")).toBeInTheDocument();
    expect(screen.getByText("Futures opportunities")).toBeInTheDocument();
    expect(screen.getByText("1 shown")).toBeInTheDocument();
    const card = within(screen.getByRole("article", { name: "SBIN SELL" }));
    expect(card.getByText("Bearish view · SELL")).toBeInTheDocument();
    expect(card.getByText("Ready")).toBeInTheDocument();
    expect(card.getByText("Entry 805–806 · SL 812 · T1 800")).toBeInTheDocument();
    expect(card.getByText("+₹7,400")).toBeInTheDocument();
    expect(card.getByText("−₹5,100")).toBeInTheDocument();
    expect(card.getByRole("link", { name: /View setup/ })).toHaveAttribute("href", "/futures/radar/SWING/SBIN");
    // Exactly the three actions.
    expect(card.getByRole("button", { name: "Lock SBIN SELL" })).toBeEnabled();
    expect(card.getByRole("button", { name: "Add SBIN to watchlist" })).toBeInTheDocument();
    expect(card.getByRole("link", { name: "View SBIN details" })).toHaveAttribute("href", "/futures/radar/SWING/SBIN");
    // Only Ready, Watch and Avoid are listed: a contract with no setup isn't on the page at all.
    expect(screen.queryByText("HDFCBANK")).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByText(/Why you mostly see NO TRADE/)).toBeNull();
    expect(screen.queryByRole("button", { name: /no trade/i })).toBeNull();
  });

  it("Cards | Table: the table has the same facts and the same three actions per row, and the choice is remembered", async () => {
    status = paperOn();
    radar = { data: radarData([sbin(), prediction()]), isLoading: false };
    const user = userEvent.setup();
    const view = renderRadar();
    await user.click(screen.getByRole("button", { name: "Table" }));
    const table = within(screen.getByRole("table", { name: "Futures opportunities" }));
    const row = within(table.getByLabelText("SBIN row"));
    expect(row.getByText("SELL")).toBeInTheDocument();
    expect(row.getByText("Ready")).toBeInTheDocument();
    expect(row.getByText("805–806")).toBeInTheDocument();
    expect(row.getByText("−₹5,100")).toBeInTheDocument();
    expect(row.getByText("+₹7,400")).toBeInTheDocument();
    expect(row.getByRole("button", { name: "Lock SBIN SELL" })).toBeEnabled();
    expect(row.getByRole("button", { name: "Add SBIN to watchlist" })).toBeInTheDocument();
    expect(row.getByRole("link", { name: "View SBIN details" })).toBeInTheDocument();
    expect(table.queryByLabelText("HDFCBANK row")).toBeNull(); // no setup = not listed
    view.unmount();
    renderRadar();
    expect(screen.getByRole("table", { name: "Futures opportunities" })).toBeInTheDocument();
  });

  it("Lock opens the paper-trade ticket filled from the signal and places the paper order", async () => {
    status = paperOn();
    radar = { data: radarData([sbin()]), isLoading: false };
    placeOrder.mockReturnValue({ unwrap: () => Promise.resolve({ order: { status: "FILLED", filledQty: 550, avgFillPrice: "805.40", rejectReason: null }, duplicate: false }) });
    const user = userEvent.setup();
    renderRadar();
    await user.click(screen.getByRole("button", { name: "Lock SBIN SELL" }));
    const dialog = within(screen.getByRole("dialog", { name: "Sell SBIN futures" }));
    expect(dialog.getByLabelText(/Stop-loss/)).toHaveValue(812);
    expect(dialog.getByLabelText("Target")).toHaveValue(790);
    await user.click(dialog.getByRole("button", { name: "Sell 1 lot (paper)" }));
    expect(placeOrder).toHaveBeenLastCalledWith(expect.objectContaining({ instrumentKey: "NSE_FO|1", side: "SELL", lots: 1, stopLoss: 812, target: 790, predictionId: "SBIN:SWING:1" }));
  });

  it("a Watch call says what it is waiting for; with paper trading off, Lock is disabled", () => {
    status = radarOn();
    const watch = sbin({ status: "WATCH", classification: { direction: "SELL", status: "WATCH", reasonCodes: ["SCORE_BELOW_READY"], reasons: [{ code: "SCORE_BELOW_READY", message: "SELL: score 70.0 below 75" }] } as never });
    radar = { data: radarData([watch]), isLoading: false };
    renderRadar();
    const card = within(screen.getByRole("article", { name: "SBIN SELL" }));
    expect(card.getByText("Watch")).toBeInTheDocument();
    expect(card.getByText("Signs not strong enough yet")).toBeInTheDocument();
    expect(card.getByRole("button", { name: "Lock SBIN SELL" })).toBeDisabled();
  });

  it("lists why nothing is Ready - every blocking reason with how many contracts it stops - and each contract's own reasons", () => {
    status = paperOn();
    const cls = (status: string, codes: string[], research = false) => ({ direction: "BUY", status, reasonCodes: codes, reasons: [], candidateStrategyId: "FUT-10", setupScore: 70, scoringPolicy: "v", research }) as never;
    radar = { data: radarData([
      sbin({ predictionId: "A", instrument: "SBIN", status: "WATCH", classification: cls("WATCH", ["INSUFFICIENT_VALIDATION"], true) }),
      sbin({ predictionId: "B", instrument: "TCS", status: "WATCH", classification: cls("WATCH", ["INSUFFICIENT_VALIDATION", "SCORE_BELOW_READY"]) }),
      prediction({ predictionId: "C", instrument: "INFY", classification: cls("NO_TRADE", ["NEUTRAL_BIAS"]) }),
    ]), isLoading: false };
    renderRadar();
    const why = within(screen.getByRole("region", { name: "Why not Ready" }));
    expect(why.getByText(/Why nothing is Ready - 2 of 2 contracts/)).toBeInTheDocument();
    const items = why.getAllByRole("listitem").map((li) => li.textContent);
    expect(items).toEqual(["Strategy not proven in past testing yet (2)", "Signs not strong enough yet (1)"]);
    const card = within(screen.getByRole("article", { name: "TCS SELL" }));
    expect(card.getByText("Not Ready because:")).toBeInTheDocument();
    expect(card.getByText("Strategy not proven in past testing yet")).toBeInTheDocument();
    expect(card.getByText("Signs not strong enough yet")).toBeInTheDocument();
  });

  it("with no call anywhere it says so plainly; the trading style switch asks the server for that style", async () => {
    status = radarOn();
    radar = { data: radarData([prediction()]), isLoading: false };
    const user = userEvent.setup();
    renderRadar();
    expect(screen.getByText(/No futures signal right now - watching all 1 contracts, checked every 60s/)).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Positional" }));
    expect(radarArgs).toHaveBeenLastCalledWith({ profile: "POSITIONAL" });
  });

  it("a Ready setup too big for the account stays Ready, names the capital needed and never shows the today-only line", () => {
    status = paperOn();
    const classification = { direction: "SELL", status: "READY", reasonCodes: ["TODAY_IN_PROFIT"], reasons: [{ code: "TODAY_IN_PROFIT", message: "Today: up ₹500 per lot. Based on today's result only" }] } as never;
    radar = { data: radarData([sbin({ classification, buyGate: { allowed: false, reasons: [{ code: "INSUFFICIENT_CAPITAL", message: "x" }], minimumCapital: 1_800_000 }, eligibility: { capital: null, permittedLots: 0, reasons: [] } as never })]), isLoading: false };
    renderRadar();
    const card = within(screen.getByRole("article", { name: "SBIN SELL" }));
    expect(card.getByText("Ready")).toBeInTheDocument();
    expect(card.getByText(/Add your trading capital in Preferences.*one lot needs about ₹18\.0 lakh/)).toBeInTheDocument();
    expect(screen.queryByText(/Based on today/)).toBeNull();
  });

  it("shows the margin one lot needs and how many lots the capital covers; above the risk limit it says the loss", () => {
    status = paperOn();
    const e = { capital: 500_000, riskBudget: 5_000, riskPerLot: 12_850, riskLots: 0, marginPerLot: 150_000, marginLots: 1, permittedLots: 0, capitalForOneLot: 1_285_000, reasons: [] } as never;
    radar = { data: radarData([sbin({ eligibility: e })]), isLoading: false };
    renderRadar();
    const card = within(screen.getByRole("article", { name: "SBIN SELL" }));
    expect(card.getByText("Margin for 1 lot: about ₹1,50,000 - your capital covers 3 lots")).toBeInTheDocument();
    expect(card.getByText("One lot can lose ₹12,850 (2.6% of your capital), above your risk limit. It fits from about ₹12.8 lakh.")).toBeInTheDocument();
    expect(card.getByRole("button", { name: "Lock SBIN SELL" })).toBeEnabled();
  });

  it("Past opportunities lists ended setups, winners and losers, for the chosen style", async () => {
    status = { ...paperOn(), features: { ...paperOn().features, FUTURES_PREDICTION_ENABLED: true } };
    radar = { data: radarData([sbin()]), isLoading: false };
    const row = (o: object) => ({ id: "1", issuedAt: "2026-12-17T08:15:00Z", instrument: "LT", contract: "LT FUT", profile: "SWING", direction: "BUY", entryPrice: 100, entryMin: 99, entryMax: 101, stopLoss: 95, target1: 105, exitPrice: 110, exitAt: null, outcome: "T2_HIT", netPnl: 25000, lots: 1, ...o });
    pastSignals = { total: 2, page: 1, pageSize: 25, items: [row({}), row({ id: "2", instrument: "TCS", outcome: "STOP_LOSS_HIT", netPnl: -16411 })], summary: { issued: 2, wins: 1, losses: 1, netPnl: 8589 } };
    renderRadar();
    await userEvent.setup().click(screen.getByRole("tab", { name: "Past opportunities" }));
    expect(screen.getByText("Target 2 hit")).toBeInTheDocument();
    expect(screen.getByText("−₹16,411")).toBeInTheDocument();
    expect(screen.getByText(/2 ended · 1 in profit · 1 in loss/)).toBeInTheDocument();
    expect(screen.queryByRole("article", { name: "SBIN SELL" })).toBeNull();
    pastSignals = undefined;
  });

  it("while the radar is off, says it's coming soon with the way back to Options", () => {
    status = { ...allOff(), enabled: true, features: { ...allOff().features, FUTURES_ENABLED: true } };
    renderRadar();
    expect(screen.getByText("Futures Radar is coming soon")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to Options Radar" })).toHaveAttribute("href", "/radar");
  });

  it("sizeReason: an unaffordable lot says how much capital it needs", () => {
    const big = prediction({ eligibility: { status: "BLOCKED", reasons: [], capital: 1_000_000, riskBudget: 2_500, riskPerLot: 12_850, riskLots: 0, marginPerLot: 150_000, marginIsEstimate: true, marginLots: 3, permittedLots: 0, notionalPerLot: 750_000, openPositions: 0, maxOpenPositions: 3 } as never });
    expect(sizeReason(big)).toMatch(/needs about ₹51\.4 lakh capital at your risk %/);
  });
});

describe("Ready futures in Trade Signals", () => {
  const cls = (st: string, codes: string[] = []) => ({ direction: "BUY", status: st, reasonCodes: codes, reasons: [] }) as never;
  const buy = (o: Partial<FuturesPredictionDto>) => prediction({ signal: "BUY", status: "READY", entryRange: { minimum: 100, maximum: 101 }, stopLoss: 98, classification: cls("READY"), ...o });
  const show = () => render(<MemoryRouter><ReadyFutures dark={false} /></MemoryRouter>);
  afterEach(() => { radarByProfile = null; });

  it("lists only Ready futures, from every trading style, each naming its style", () => {
    status = radarOn();
    radarArgs.mockClear();
    radar = { data: radarData([
      buy({ predictionId: "1", instrument: "LT", profile: "INTRADAY" }), buy({ predictionId: "2", instrument: "CIPLA", profile: "INTRADAY", status: "WATCH", classification: cls("WATCH") }),
      buy({ predictionId: "3", instrument: "LT", profile: "SWING" }), buy({ predictionId: "4", instrument: "TCS", profile: "SWING", classification: cls("AVOID") }),
    ]), isLoading: false };
    show();
    // One request for every style, only the statuses the box reads - not the whole radar once per style.
    expect(radarArgs.mock.calls.map(([args]) => args)).toEqual(expect.arrayContaining([{ classStatus: "READY,WATCH,AVOID" }]));
    expect(radarArgs.mock.calls.some(([args]) => (args as { profile?: string }).profile)).toBe(false);
    expect(screen.getByText("2 ready")).toBeInTheDocument();
    expect(screen.getAllByRole("article", { name: "LT BUY" })).toHaveLength(2);
    expect(screen.getByText("Bullish view · BUY · Intraday")).toBeInTheDocument();
    expect(screen.getByText("Bullish view · BUY · Swing")).toBeInTheDocument();
    expect(screen.queryByText("CIPLA")).toBeNull();
    expect(screen.queryByText("TCS")).toBeNull();
  });

  it("says so when nothing is Ready, and when it is too late for new entries today", () => {
    status = radarOn();
    radar = { data: radarData([]), isLoading: false };
    const view = show();
    expect(screen.getByText("No futures are Ready right now.")).toBeInTheDocument();
    view.unmount();
    radar = { data: radarData([buy({ signal: "NO_TRADE", status: "WATCH", classification: cls("WATCH", ["INTRADAY_CUTOFF"]) })]), isLoading: false };
    show();
    expect(screen.getByText(/came too late for a new entry today/)).toBeInTheDocument();
  });

  it("a failed refresh never leaves an old Ready on screen; nothing shows while the radar is off", () => {
    status = radarOn();
    radar = { data: radarData([buy({ instrument: "LT" })]), error: { message: "down" }, isLoading: false };
    const view = show();
    expect(screen.getByText(/Couldn.t load futures/)).toBeInTheDocument();
    expect(screen.queryByRole("article")).toBeNull();
    view.unmount();
    status = allOff();
    expect(show().container).toBeEmptyDOMElement();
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

