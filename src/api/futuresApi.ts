import { baseApi } from "./baseApi";

/**
 * Futures module API (backend src/modules/futures) and the engine admin API it is controlled by
 * (/admin/engine: feature flags, versioned configuration, audit log).
 */

export type FuturesFeatureKey =
  | "FUTURES_ENABLED"
  | "FUTURES_MARKET_DATA_ENABLED"
  | "FUTURES_RADAR_ENABLED"
  | "FUTURES_PREDICTION_ENABLED"
  | "FUTURES_PAPER_TRADING_ENABLED"
  | "FUTURES_BACKTEST_ENABLED"
  | "FUTURES_ML_ENABLED"
  | "FUTURES_HEDGING_ENABLED"
  | "FUTURES_ROLLOVER_ENABLED"
  | "FUTURES_LIVE_TRADING_ENABLED";

/** What a trader's app sees: effective on/off only. */
export interface FuturesStatusDto {
  enabled: boolean;
  features: Record<FuturesFeatureKey, boolean>;
}

export interface EngineFlagDto {
  key: FuturesFeatureKey;
  description: string;
  /** Server switch (env variable of the same name). */
  envMaster: boolean;
  /** Admin switch. */
  adminEnabled: boolean;
  /** Can't be turned on in this build. */
  locked: boolean;
  /** Both switches on, the module on, and not locked. */
  effective: boolean;
  note: string | null;
  updatedBy: string | null;
  updatedAt: string | null;
}

export interface AdminAuditEntryDto {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  before: unknown;
  after: unknown;
  reason: string | null;
  createdAt: string;
}

export interface EngineConfigKeyDto {
  key: string;
  description: string;
  activeVersion: number | null;
  activatedAt: string | null;
  activatedBy: string | null;
  defaults: unknown;
}

export interface EngineConfigVersionDto {
  id: string;
  key: string;
  version: number;
  payload: unknown;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  note: string | null;
  createdBy: string | null;
  createdAt: string;
  activatedAt: string | null;
  activatedBy: string | null;
}

export type ContractMonth = "CURRENT" | "NEXT" | "FAR";
export type FuturesSegment = "INDEX" | "STOCK";
export type OIClassification =
  | "LONG_BUILDUP" | "SHORT_BUILDUP" | "SHORT_COVERING" | "LONG_UNWINDING"
  | "ACCUMULATION_UNCERTAIN" | "POSITION_REDUCTION" | "NEUTRAL" | "UNAVAILABLE";

export interface FuturesQuoteDto {
  instrumentKey: string;
  tradingSymbol: string;
  underlying: string;
  segment: FuturesSegment;
  contractMonth: ContractMonth;
  expiry: string;
  calendarDaysToExpiry: number;
  lotSize: number;
  tickSize: number;
  ltp: number;
  prevClose: number | null;
  change: number | null;
  changePct: number | null;
  open: number | null;
  high: number | null;
  low: number | null;
  vwap: number | null;
  volume: number | null;
  oi: number | null;
  prevDayOi: number | null;
  oiChange: number | null;
  oiChangePct: number | null;
  bid: number | null;
  ask: number | null;
  spreadPct: number | null;
  spot: number | null;
  basis: number | null;
  basisPct: number | null;
  annualisedBasisPct: number | null;
  basisPriceSource: "MID" | "LTP" | null;
  fairValue: number | null;
  basisUnavailableReason: string | null;
  oiBuildup: OIClassification;
  intradayBuildup: { classification: OIClassification; persistence: number; confirmed: boolean };
  receivedAt: string;
  ageMs: number;
  fresh: boolean;
}

export interface FuturesUnderlyingDto {
  underlying: string;
  segment: FuturesSegment;
  spot: number | null;
  rolloverPct: number | null;
  calendarSpread: number | null;
  contracts: FuturesQuoteDto[];
}

export interface FuturesMarketDataDto {
  status: {
    marketOpen: boolean;
    polling: boolean;
    lastPollAt: string | null;
    lastSuccessAt: string | null;
    lastError: string | null;
    pausedUntil: string | null;
    contractsTracked: number;
    quotesHeld: number;
    pollIntervalSeconds: number;
    prevDay?: { loaded: number; total: number; loading: boolean; startsAt: string | null; retryAt: string | null };
  };
  underlyings: FuturesUnderlyingDto[];
}

export interface FuturesMarketDataArgs {
  segment?: FuturesSegment;
  contracts?: ContractMonth[];
}

export type FuturesSignal = "BUY" | "SELL" | "NO_TRADE";
export type FuturesProfile = "INTRADAY" | "SWING" | "POSITIONAL";

export interface StrategyConditionDto {
  name: string;
  passed: boolean | null;
  required: boolean;
  allowedWhenUnavailable?: boolean;
  detail: string;
}

export interface FuturesPredictionDto {
  predictionId: string;
  instrumentKey: string;
  instrument: string;
  segment: FuturesSegment;
  contract: string;
  expiry: string;
  signal: FuturesSignal;
  positionDirection: "LONG" | "SHORT" | null;
  strategyId: string | null;
  strategyName: string | null;
  profile: FuturesProfile;
  /** §17 rulebook statuses. Legacy servers may still return REJECTED; treat it as AVOID. */
  status: "READY" | "WATCH" | "EMERGING" | "RESEARCH" | "NEUTRAL" | "AVOID" | "NO_DATA" | "PAUSED" | "REJECTED";
  researchOnly: boolean;
  referencePrice: number | null;
  spotPrice: number | null;
  changePct: number | null;
  marketView: {
    lean: "BULLISH" | "BEARISH" | "NEUTRAL";
    leanStrength: number;
    expectedRange: { lower: number; upper: number; horizonDays: number; annualVolatilityPct: number; basis: string } | null;
    enginePrediction: { direction: string; probabilityUp: number; directionConfidence: number; summary: string; at: string; source: string } | null;
  };
  entryRange: { minimum: number | null; maximum: number | null };
  stopLoss: number | null;
  stopSource: "STRUCTURE" | "ATR" | null;
  targets: Array<{ level: number; multiple: number; note: string | null }>;
  lotSize: number;
  eligibleLots: number | null;
  /** The signal stands, but this user can't take it (and why) - like options' blocked list. */
  personalBlock: string | null;
  plannedRisk: number | null;
  stressedLoss: number | null;
  netRewardRisk: number | null;
  scenarioPerLot: { netProfitAtTarget1: number; netProfitAtTarget2: number; netProfitAtTarget3?: number; netLossAtStop: number } | null;
  /** Net reward-to-risk after charges at T1 / T2 / T3. */
  rewardRiskByTarget?: [number, number, number] | null;
  readiness?: { items: Array<{ key: string; label: string; group: string; passed: boolean | null; detail: string; state?: "PASSED" | "FAILED" | "PENDING" | "NOT_APPLICABLE" | "UNAVAILABLE"; mandatory?: boolean }>; passed: number; total: number; nextStep: string | null; strategyId: string | null; blockers?: string[]; pending?: string[] };
  session?: { status: string; label: string; tradable: boolean };
  dataStatus?: "LIVE" | "FRESH" | "STALE" | "INCOMPLETE" | "HISTORICAL_ONLY" | "FEED_DISCONNECTED" | "INSUFFICIENT_HISTORY" | "UNAVAILABLE";
  lastQuoteAt?: string | null;
  basedOnPreviousSession?: boolean;
  contractInfo?: { exchange: string; contractMonth: string; expiry: string; calendarDaysToExpiry: number | null; tradingSessionsToExpiry: number | null; futuresPrice: number; spotPrice: number | null; previousClose: number | null; changePct: number | null; lotSize: number; tickSize: number; notionalValue: number; volume: number | null; openInterest: number | null; oiChange: number | null; oiChangePct: number | null; bid: number | null; ask: number | null; spread: number | null; spreadPct: number | null; basis: number | null; basisPct: number | null; rolloverPct: number | null; quoteAt: string | null; tradingStatus: string; metadataValid: boolean; metadataIssue: string | null };
  expectancy?: { BUY: SideExpectancyDto | null; SELL: SideExpectancyDto | null };
  news?: { title: string; link: string; source: string; publishedAt: string } | null;
  /** V4 evidence by category - a research view, never a gate. Unavailable categories score nothing. */
  intelligence?: { version: string; kind: "STOCK" | "INDEX"; bull: number | null; bear: number | null; coverage: number; band: string; note: string; components: Array<{ key: string; label: string; max: number; bull: number | null; bear: number | null; available: boolean; detail: string }> };
  /** Reference levels for every contract; `lean` = the plan a trade in the leaning direction would use when there's no setup. Never a signal. */
  referenceLevels?: {
    support: number | null; resistance: number | null; atr: number | null;
    lean: null | { side: "BUY" | "SELL"; entry: number; stopLoss: number; stopSource: "STRUCTURE" | "ATR"; targets: number[]; netProfitAtTarget1: number; netProfitAtTarget2: number; netLossAtStop: number };
  } | null;
  profitability?: { referenceEntry: number; worstEntry: number; targets: Array<{ target: number; level: number; grossProfit: number; charges: number; netProfit: number; netRewardRisk: number }>; grossLossAtStop: number; chargesAtStop: number; netLossAtStop: number; netLossAtStopWorstEntry: number; riskPerUnit: number; riskPerLot: number; slippageEstimate: number; slippageBps: number; note: string } | null;
  rank?: { group: number; score: number; factors: string[] };
  /** What this user can take: minimumCapital is the capital at which one lot fits their risk per trade. */
  buyGate?: { allowed: boolean; reasons: Array<{ code: string; message: string }>; minimumCapital: number | null } | null;
  eligibility?: { capitalForOneLot?: number | null; status: "ELIGIBLE" | "BLOCKED" | "NOT_ASSESSED"; reasons: string[]; capital: number | null; riskBudget: number | null; riskPerLot: number | null; riskLots: number | null; marginPerLot: number | null; marginIsEstimate: boolean; marginLots: number | null; permittedLots: number | null; notionalPerLot: number | null; openPositions: number | null; maxOpenPositions: number | null };
  timeframes?: Array<{ role: "entry" | "confirmation" | "primary"; timeframe: string; direction: 1 | -1 | 0; strength: number | null; adx: number | null }>;
  riskLevel?: { level: "LOW" | "MODERATE" | "HIGH"; reasons: string[] };
  intel?: { stopDistancePct: number | null; atrPct: number | null; spreadPct: number | null; basis: number | null; fairValueDeviationPct: number | null; futuresChangePct: number | null; oiChangePct: number | null; relativeVolume: number | null };
  stability?: { firstDetectedAt: string; lastConfirmedAt: string; consecutiveScans: number; previousScore: number | null; scoreChange: number | null; history: Array<{ status: string; direction: string; at: string }>; held: string | null };
  activeSignal?: { id: string; signal: string; strategyId: string; lifecycle: string; entryStatus: string; entryPrice: number | null; issuedAt: string } | null;
  strategyHistory?: { evaluated: number; winRate: number | null; avgNetR: number | null; profitFactor: number | null; t1HitRate: number | null; maxDrawdownR: number; sampleLabel: string } | null;
  marginEstimatePerLot?: number | null;
  tradingDaysToExpiry?: number | null;
  scores?: { buy: ScoreBreakdownDto; sell: ScoreBreakdownDto };
  technicalScore: { buy: number; sell: number; buyMax: number; sellMax: number };
  marketRegime: { directional: string; volatility: string };
  oiClassification: OIClassification;
  supportingFactors: string[];
  contradictoryFactors: string[];
  missingFactors: string[];
  riskChecks: Array<{ check: string; passed: boolean | null; detail: string }>;
  rejectionReasons: string[];
  strategies: Array<{ id: string; name: string; side: "BUY" | "SELL"; eligible: boolean; conditions: StrategyConditionDto[] }>;
  expectedHoldingDuration: string;
  predictionTimestamp: string;
  validUntil: string;
  modelVersion: string;
  /** The chosen strategy + side's record in the latest backtest (the evidence gate); null/absent when the gate is off. */
  backtest?: BacktestEvidenceDto | null;
  /** Spec §9 classification: direction and status separately, with reason codes. Absent on older servers. */
  classification?: ClassificationDto;
  aiReview?: import("./types").AiReviewDto;
}

export interface ScoreBreakdownDto { total: number; maxAchievable: number; score?: number; factors: Array<{ factor: string; score: number | null; weight: number; contribution: number; detail: string }> }
export interface RadarMarketDto { open: boolean; phase: string; lastQuoteAt: string | null; lastScanAt: string | null; quoteAgeSeconds: number | null; nextSession: { at: string | null; label: string; openNow: boolean } }

export type ClassificationStatus = "READY" | "WATCH" | "EMERGING" | "AVOID" | "NO_TRADE" | "DATA_UNAVAILABLE";
export interface ClassificationDto {
  direction: "BUY" | "SELL" | "NEUTRAL";
  status: ClassificationStatus;
  reasonCodes: string[];
  reasons: Array<{ code: string; message: string }>;
  candidateStrategyId: string | null;
  setupScore: number;
  scoringPolicy: string;
  /** Every live check passed but the strategy isn't validated yet: paper trading only, never a signal. */
  research?: boolean;
}

export interface BacktestEvidenceDto {
  passed: boolean;
  detail: string;
  trades: number;
  totalNet: number | null;
  profitFactor: number | null;
  winRate: number | null;
  runId: string | null;
  testedAt: string | null;
  period: { from: string; to: string } | null;
  /** Backtest periods that made money, out of how many. */
  profitablePeriods?: number | null;
  periods?: number | null;
  verdict?: string | null;
  reliabilityScore?: number | null;
  /** Past testing: % reaching Target 1, % stopped before Target 1, average net R per trade. */
  t1HitRate?: number | null;
  stopBeforeT1Rate?: number | null;
  expectancyR?: number | null;
}

export interface EvidenceGateDto { enabled: boolean; minimumTrades: number; minimumProfitFactor: number; maximumAgeDays: number; minimumProfitablePeriods?: number; source?: "REPLAY_VALIDATION" | "BACKTEST" }

export interface RadarOverviewDto {
  breadth: { bullish: number; bearish: number; neutral: number };
  marketRegime: { basis: string; directional: string; volatility: string } | null;
  strongestSectors: Array<{ sector: string; medianChangePercent: number; direction: string; breadth: number }>;
  weakestSectors: Array<{ sector: string; medianChangePercent: number; direction: string; breadth: number }>;
  contractsAvailable: number | null; contractsScanned: number | null; analysed: number | null; unavailable: number; skipped: number | null; failed: number | null;
  scanDurationMs: number | null; activeSignals: number; nextScanAt: string | null;
}
export interface RadarSummaryDto {
  market?: RadarMarketDto;
  overview?: RadarOverviewDto;
  visibleCounts?: Record<ClassificationStatus | "BUY" | "SELL" | "total", number>;
  instrumentsScanned: number;
  counts: Record<ClassificationStatus | "BUY" | "SELL", number>;
  validatedStrategies: number;
  dataHealth: { status: "OK" | "DEGRADED" | "STALE" | "NO_DATA"; dataUnavailable: number; lastError: string | null };
}

export interface FuturesEvidenceDto {
  gate: EvidenceGateDto;
  rows: Array<BacktestEvidenceDto & { profile: FuturesProfile; strategyId: string; side: "BUY" | "SELL" }>;
}

/** Expected-return view of one side of one contract (research estimate from historical outcomes - not a promise). */
export interface SideExpectancyDto {
  side: "BUY" | "SELL"; strategyId: string; strategyName: string; verdict: string | null; validated: boolean; failed: boolean;
  entry: number; stopLoss: number; target: number; riskPerLot: number;
  history: { trades: number; winRate: number; winRateLow: number; avgWinR: number; avgLossR: number } | null;
  targetHitRate: number | null; avgNetWinPerLot: number | null; avgNetLossPerLot: number | null; expectedNetPerLot: number | null; conservativeNetPerLot: number | null;
  expectedR: number | null; conservativeR: number | null; expectedMovePts: number | null; expectedAdversePts: number | null;
  gapRiskPerLot: number | null; gapBeyondStop: boolean; eventInWindow: string | null; confidence: "NONE" | "INSUFFICIENT" | "LOW" | "MODERATE"; notes: string[];
}
export interface RankedOpportunityDto extends SideExpectancyDto {
  instrument: string; profile: FuturesProfile; contract: string; expiry: string; segment: "INDEX" | "STOCK";
  role: "VALIDATED" | "RESEARCH" | "MONITOR"; recommendationPermitted: boolean; affordableLots: number | null; marginPerLot: number | null; returnOnMarginPct: number | null;
}
export interface OpportunityRankingDto {
  decision: "TRADE" | "NO_TRADE"; validated: RankedOpportunityDto | null; research: RankedOpportunityDto | null; monitor: RankedOpportunityDto[]; considered: number; withHistory: number; note: string;
}
export interface FuturesRadarDto {
  status: { lastRunAt: string | null; lastError: string | null; evaluated: number; evaluationSeconds: number; capitalSet: boolean; riskPerTradePct: number; evidenceGate?: EvidenceGateDto } & Partial<RadarSummaryDto>;
  items: FuturesPredictionDto[];
  /** Cross-contract expected-return ranking (newer servers). */
  ranking?: OpportunityRankingDto;
}

export interface FuturesRadarArgs {
  regime?: string;
  dataStatus?: string;
  sector?: string;
  minRewardRisk?: number;
  maxRiskPerLot?: number;
  maxMarginPerLot?: number;
  /** One status, or several joined by commas ("READY,WATCH,AVOID"). */
  classStatus?: ClassificationStatus | `${ClassificationStatus},${string}`;
  direction?: "BUY" | "SELL" | "NEUTRAL";
  profile?: FuturesProfile;
  segment?: FuturesSegment;
  signal?: FuturesSignal;
  status?: string;
  minScore?: number;
}

export interface RolloverRowDto {
  underlying: string;
  segment: FuturesSegment;
  settlement: "CASH" | "PHYSICAL";
  current: { tradingSymbol: string; expiry: string; ltp: number; oi: number | null } | null;
  next: { tradingSymbol: string; expiry: string; ltp: number; oi: number | null } | null;
  tradingDaysToExpiry: number | null;
  stage: "NORMAL" | "MONITOR_ROLLOVER" | "COMPARE_CONTRACTS" | "RESTRICT_OVERNIGHT" | "EXPIRY_DAY" | "EXPIRED" | null;
  policy: string | null;
  rolloverPct: number | null;
  rolloverChangeToday: number | null;
  calendarSpread: number | null;
  calendarSpreadPct: number | null;
  annualisedCarryPct: number | null;
  reminder: string | null;
}

export type OutcomeResult = "TARGET" | "STOP" | "AMBIGUOUS" | "TIMEOUT" | "NO_DATA";
export interface PredictionSummaryDto {
  issued: number; evaluated: number; target: number; stop: number; ambiguous: number; timeout: number; noData: number; pending: number;
  hitRate: number | null; averageR: number | null; sampleWarning: string | null;
}
export interface PredictionHistoryItemDto {
  id: string; underlying: string; profile: FuturesProfile; signal: "BUY" | "SELL"; strategyId: string; strategyVersion: number; modelVersion: string;
  tradingSymbol: string; predictedAt: string; horizonEndsAt: string; referencePrice: number; stopLoss: number; targets: number[];
  buyScore: number; sellScore: number;
  outcome: { result: OutcomeResult; realizedR: number | null; maxTargetReached: number; mfeR: number | null; maeR: number | null; firstHitAt: string | null; evaluatedAt: string } | null;
}
export interface FuturesPredictionsDto {
  summary: { overall: PredictionSummaryDto; byStrategy: Record<string, PredictionSummaryDto> };
  items: PredictionHistoryItemDto[];
}

export interface PaperAccountDto {
  account: {
    startingCapital: number; cash: number; unrealized: number; equity: number; blockedMargin: number; available: number; grossNotional: number;
    marginUtilisationPct: number; unpricedPositions: number; chargesPaid: number; todayPnl: number; closedTrades: number; realizedGross: number;
    lastSettledDate: string | null; marginNote: string;
  };
  positions: Array<{
    id: string; underlying: string; tradingSymbol: string; instrumentKey: string; segment: FuturesSegment; expiry: string; direction: "LONG" | "SHORT";
    lots: number; quantity: number; lotSize: number; avgEntryPrice: number; stopLoss: number; target: number | null; mark: number | null; ltp: number | null;
    openPnl: number | null; settledPnl: number; totalPnl: number | null; charges: number; blockedMargin: number; openedAt: string; predictionId: string | null;
    tradingDaysToExpiry: number;
  }>;
}
export interface PaperOrderInput {
  clientOrderId: string; instrumentKey: string; side: "BUY" | "SELL"; lots: number; orderType: "MARKET" | "LIMIT";
  limitPrice?: number | null; stopLoss: number | null; target?: number | null; predictionId?: string | null;
}
export interface PaperOrderDto {
  id: string; clientOrderId: string; tradingSymbol: string; side: "BUY" | "SELL"; intent: string; orderType: string; lots: number; quantity: number;
  limitPrice: string | null; stopLoss: string | null; target: string | null; status: string; filledQty: number; avgFillPrice: string | null; charges: string;
  rejectReason: string | null; createdAt: string;
}
export interface PaperPreviewDto {
  allowed: boolean; checks: Array<{ check: string; passed: boolean; detail: string }>; expectedFillPrice: number | null; quantity: number;
  estimatedMargin: number; estimatedEntryCharges: number; plannedRisk: number | null; marginIsEstimate: boolean;
}
export interface PaperHistoryItemDto {
  id: string; underlying: string; tradingSymbol: string; direction: "LONG" | "SHORT"; lots: number; quantity: number; entryPrice: number; exitPrice: number;
  exitReason: string | null; stopLoss: number; target: number | null; grossPnl: number; charges: number; netPnl: number; rMultiple: number | null;
  mfe: number; mae: number; openedAt: string; closedAt: string | null; predictionId: string | null;
}

/** Paper auto-pilot: trades Futures Radar signals in the futures paper account only - never a broker order. */
export interface FuturesAutoPilotDto {
  enabled: boolean; includeResearch: boolean; paperOnly: true; capital: number | null; riskPerTradePct: number;
  trades: Array<{
    orderId: string; at: string; symbol: string; side: "BUY" | "SELL"; lots: number; status: string; rejectReason: string | null;
    fillPrice: number | null; stopLoss: number | null; target: number | null; research: boolean; profile: string | null;
    position: { status: string; exitReason: string | null; realizedPnl: number | null } | null;
  }>;
  waiting: Array<{ signalId: string; at: string; reason: string }>;
}

export interface BacktestMetricsDto {
  trades: number; wins: number; losses: number; winRate: number | null; averageWin: number | null; averageLoss: number | null;
  netExpectancy: number | null; expectancyR: number | null; expectancyRInterval: [number, number] | null; profitFactor: number | null;
  totalNet: number; totalCharges: number; maxDrawdown: number; maxConsecutiveLosses: number; sharpePerTrade: number | null;
  sortinoPerTrade: number | null; averageHoldingBars: number | null; averageMfeR: number | null; averageMaeR: number | null; exitReasons: Record<string, number>;
}
export interface BacktestStrategyResultDto {
  strategyId: string; name: string; side: "BUY" | "SELL"; metrics: BacktestMetricsDto;
  folds: Array<{ from: string; to: string; trades: number; expectancyR: number | null; totalNet: number }>;
  verdict: "PASS" | "FAIL" | "INSUFFICIENT_DATA"; reasons: string[]; testable: boolean;
}
export type BacktestSizing = "FIXED_LOTS" | "RISK_PERCENT";
export interface BacktestParamsDto {
  profile: FuturesProfile; strategies?: string[]; segment?: FuturesSegment; symbols?: string[];
  /** IST dates "YYYY-MM-DD". */
  from?: string; to?: string;
  capital?: number; sizing?: BacktestSizing; lots?: number; riskPercent?: number; slippageBps?: number; exitAtTarget?: 1 | 2 | 3;
}
export interface BacktestTradeDto {
  symbol: string; strategyId: string; side: "BUY" | "SELL"; entryTime: number; entryPrice: number; exitTime: number; exitPrice: number;
  exitReason: "TARGET" | "STOP" | "AMBIGUOUS_STOP" | "TIME" | "SESSION_END" | "END_OF_DATA"; lotSize: number; lots?: number;
  grossPnl: number; charges: number; netPnl: number; rMultiple: number; holdingBars: number; mfeR: number; maeR: number;
}
export interface BacktestPortfolioDto {
  startingCapital: number; endingCapital: number; netPnl: number; returnPct: number; cagrPct: number | null; maxDrawdown: number; maxDrawdownPct: number;
  calmar: number | null; payoffRatio: number | null; bestTrade: number | null; worstTrade: number | null; averageHoldingDays: number | null; days: number; tradesPerMonth: number | null;
}
export interface BacktestEquityPointDto { time: number; equity: number; drawdown: number; drawdownPct: number; trades: number }
export interface BacktestMonthDto { month: string; trades: number; wins: number; net: number; returnPct: number }
export interface BacktestGroupDto { key: string; trades: number; winRate: number | null; net: number; expectancyR: number | null; profitFactor: number | null; maxDrawdown: number }
export interface BacktestRunDto {
  id: string; status: "QUEUED" | "RUNNING" | "DONE" | "FAILED"; params: BacktestParamsDto;
  error: string | null; createdAt: string; startedAt: string | null; finishedAt: string | null;
  results: null | {
    progress?: { done: number; total: number };
    period?: { from: string; to: string }; symbolsTested?: number; symbolsRequested?: number;
    overall?: BacktestMetricsDto; byStrategy?: BacktestStrategyResultDto[];
    skippedEntries?: { outsideEntryRange: number; rewardRisk: number; overnight: number; tooLargeForCapital?: number };
    assumptions?: string[];
    sampleTrades?: BacktestTradeDto[];
    trades?: BacktestTradeDto[];
    tradesTruncated?: boolean;
    portfolio?: BacktestPortfolioDto;
    equity?: BacktestEquityPointDto[];
    monthly?: BacktestMonthDto[];
    bySymbol?: BacktestGroupDto[];
    bySide?: BacktestGroupDto[];
    sizing?: { capital: number; mode: BacktestSizing; lots: number; riskPercent: number | null; riskBudget: number | null };
    window?: { from: string | null; to: string | null } | null;
    coverage?: Array<{ symbol: string; barsTested: number; from: string | null; to: string | null; trades: number }>;
    settings?: { backtest: { slippageBps: number; exitAtTarget: number; assumedSpreadPercent: number; folds: number; minimumTrades: number; minimumProfitFactor: number }; configVersions?: { radar: number; backtest: number } };
  };
}
export interface HistoryJobDto { running: boolean; years: number | null; startedAt: string | null; finishedAt: string | null; done: number; total: number; current: string | null; candlesStored: number; failedChunks: number; error: string | null }
export type StrategyLifecycleState = "RESEARCH" | "BACKTESTING" | "HISTORICAL_PASSED" | "PAPER_TESTING" | "VALIDATED" | "ACTIVE" | "SUSPENDED" | "FAILED";
/** One strategy version x style x side (GET /futures/lifecycle, admin only). */
export interface StrategyLifecycleRowDto {
  profile: "INTRADAY" | "SWING" | "POSITIONAL";
  strategyId: string;
  strategyName: string;
  strategyVersion: number;
  side: "BUY" | "SELL";
  enabled: boolean;
  state: StrategyLifecycleState;
  reason: string;
  paperEligible: boolean;
  recommendable: boolean;
  validationStatus: string | null;
  validatedAt: string | null;
  validationAgeDays: number | null;
  validationStale: boolean;
  historicalTrades: number;
  forward: { completed: number; required: number };
  promotion: { toState: string; actor: string; at: string } | null;
}
export interface StrategyLifecyclesDto { rows: StrategyLifecycleRowDto[]; counts: Partial<Record<StrategyLifecycleState, number>>; requireApproval: boolean }

export interface HistoryCoverageDto {
  intervals: Array<{ interval: "15minute" | "1hour" | "day" | "week"; symbols: number; first: string | null; allFrom: string | null; last: string | null; candles: number }>;
  symbols: number;
  /** Actual futures-contract candles (real futures price + OI), unlike the spot proxy above. Older servers omit it. */
  futures?: { contracts: number; intervals: Array<{ interval: string; symbols: number; first: string | null; allFrom: string | null; last: string | null; candles: number; withOpenInterest: number }> };
  job: HistoryJobDto;
}

export interface BacktestRunSummaryDto {
  id: string; status: BacktestRunDto["status"]; params: BacktestRunDto["params"]; createdAt: string; finishedAt: string | null; error: string | null;
  progress: { done: number; total: number } | null; overall: { trades: number; expectancyR: number | null; totalNet: number } | null; passed: number | null;
}


// --- signal lifecycle v2 -------------------------------------------------------------------------------------------
export interface SignalFiltersDto {
  from?: string; to?: string; q?: string; profile?: string; strategy?: string; direction?: string; regime?: string; entryStatus?: string;
  outcome?: string; lifecycle?: string; highestTarget?: number; minConfidence?: number; maxConfidence?: number; minNetR?: number; maxNetR?: number; dataQuality?: "OK" | "ISSUE";
  /** Only signals whose result is final. */
  ended?: "true";
}
export interface SignalRowDto {
  id: string; issuedAt: string; instrument: string; contract: string; instrumentKey: string; expiry: string; contractMonth: string | null; profile: string; direction: "BUY" | "SELL";
  strategyId: string; strategyVersion: number; modelVersion: string; entryMin: number; entryMax: number; suggestedEntry: number; stopLoss: number; target1: number; target2: number; target3: number;
  confidence: number | null; spotAtIssue: number | null; futuresAtIssue: number | null; lotSize: number; lots: number | null; marketRegime: string | null; validUntil: string | null; deadline: string;
  entryType: string; exitPolicy: unknown; legacy: boolean; lifecycle: string; entryStatus: string; outcome: string; isFinal: boolean; reasonCode: string | null;
  entryAt: string | null; entryPrice: number | null; entrySlippage: number | null; t1Hit: boolean; t1At: string | null; t2Hit: boolean; t2At: string | null; t3Hit: boolean; t3At: string | null;
  highestTarget: number; exitAt: string | null; exitPrice: number | null; exitReason: string | null; holdingMinutes: number | null;
  riskPerUnit: number | null; riskPerLot: number | null; totalRisk: number | null; rrT1: number | null; rrT2: number | null; rrT3: number | null;
  grossPnl: number | null; charges: number | null; slippageCost: number | null; netPnl: number | null; grossR: number | null; netR: number | null;
  mfePoints: number | null; maePoints: number | null; mfePct: number | null; maePct: number | null; mfeR: number | null; maeR: number | null; mfeAt: string | null; maeAt: string | null;
  maxUnrealisedProfit: number | null; maxUnrealisedLoss: number | null; dataSource: string | null; dataTimeframe: string | null; barsUsed: number; engineVersion: string | null;
  retryCount: number; lastError: string | null; lastEvaluatedAt: string | null; lastSuccessAt: string | null; evaluationDelayMinutes: number | null;
}
export interface SignalSummaryDto {
  issued: number; triggered: number; pendingEntry: number; active: number; evaluated: number; untriggered: number; invalidated: number; ambiguous: number; noData: number;
  wins: number; losses: number; breakeven: number; winRate: number | null; entryTriggerRate: number | null; t1HitRate: number | null; t2HitRate: number | null; t3HitRate: number | null; stopRate: number | null;
  profitFactor: number | null; expectancy: number | null; avgGrossR: number | null; avgNetR: number | null; totalNetR: number; grossPnl: number; charges: number; netPnl: number;
  avgProfit: number | null; avgLoss: number | null; avgHoldingMinutes: number | null; maxDrawdownR: number; maxConsecutiveLosses: number; dataCoverage: number | null; dueForEvaluation: number;
  sampleSize: number; sampleLabel: string;
}
export interface SignalListDto { total: number; page: number; pageSize: number; items: SignalRowDto[]; summary: SignalSummaryDto; scope: { note: string } }
export interface SignalDetailDto {
  signal: SignalRowDto;
  params: { issuedAt: string; validUntil: string; deadline: string; expiryAt: string | null; exitPolicy: { kind: string; version: string }; execution: { slippageBps: number; version: string } };
  events: Array<{ type: string; at: string; price: number | null; detail: unknown }>;
  exits: Array<{ leg: string; at: number; price: number; lots: number; reason: string }>;
  explanation: { conditions: Array<{ name: string; passed: boolean | null; required: boolean; detail: string }>; score: { total: number; maxAchievable: number; score?: number; factors: Array<{ factor: string; score: number | null; weight: number; contribution: number; detail: string }> } | null; riskChecks: Array<{ check: string; passed: boolean | null; detail: string }>; supporting: string[]; contradictory: string[]; missing: string[] };
  candles: { timeframe: string; source: string; bars: Array<{ time: number; open: number; high: number; low: number; close: number; volume: number | null }> };
  labels: { hypothetical: string };
}
export type SignalGroupDto = SignalSummaryDto & { key: string };
export interface SignalAnalyticsDto {
  summary: SignalSummaryDto;
  strategyPerformance: SignalGroupDto[];
  byProfile: SignalGroupDto[];
  targetAnalysis: { eligible: number; t1HitRate: number | null; t2HitRate: number | null; t3HitRate: number | null; stopBeforeT1: number | null; t1ThenStop: number | null; t2ThenStop: number | null; avgMinutesToT1: number | null; avgMinutesToT2: number | null; avgMinutesToT3: number | null; avgMfeR: number | null; avgMaeR: number | null; byStrategy: Array<{ key: string; eligible: number; t1HitRate: number | null; t2HitRate: number | null; t3HitRate: number | null; stopRate: number | null }> };
  profitability: { grossPnl: number; charges: number; netPnl: number; avgProfit: number | null; avgLoss: number | null; profitFactor: number | null; expectancy: number | null; sampleSize: number; sampleLabel: string; cumulativeR: Array<{ at: string; cumulativeNetR: number; drawdownR: number }>; daily: Array<{ period: string; trades: number; netPnl: number; netR: number }>; monthly: Array<{ period: string; trades: number; netPnl: number; netR: number }>; longVsShort: SignalGroupDto[]; returnOnMargin: null; returnOnMarginNote: string; note: string };
  signalQuality: { byConfidence: SignalGroupDto[]; byRegime: SignalGroupDto[]; byStrategy: SignalGroupDto[]; byProfile: SignalGroupDto[]; byInstrument: SignalGroupDto[]; bySegment: SignalGroupDto[]; byHour: SignalGroupDto[]; byWeekday: SignalGroupDto[]; byExpiryProximity: SignalGroupDto[]; byDirection: SignalGroupDto[]; note: string };
}
export interface SignalHealthDto {
  signals: number; noData: number; ambiguous: number; pendingRetries: number; legacySignals: number; reasonCodes: Array<{ code: string; count: number }>; dataCoverage: number | null;
  averageEvaluationDelayMinutes: number | null; lastSuccessfulEvaluation: string | null; missingCandles: number; staleFeedIncidents: number;
  sinceRestart: { duplicatesPrevented: number; sessionSkipped: number; cooldownSkipped: number; evaluationFailures: number; lastRunAt: string | null; lastRunError: string | null };
}
const qs = (o: object) => { const p = new URLSearchParams(); for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== "" && v !== null) p.set(k, String(v)); const s = p.toString(); return s ? `?${s}` : ""; };

export interface ResearchSummaryDto {
  total: number;
  byStrategy: Array<{ profile: FuturesProfile; strategyId: string; side: "BUY" | "SELL"; tracked: number; open: number; evaluated: number; winRate: number | null; avgNetR: number | null; profitFactor: number | null; t1HitRate: number | null; sampleLabel: string }>;
  recent: Array<{ id: string; instrument: string; profile: FuturesProfile; strategyId: string; side: "BUY" | "SELL"; issuedAt: string; lifecycle: string; outcome: string | null; netR: number | null; netPnl: number | null }>;
}
export interface FuturesWatchDto { id: string; instrument: string; profile: FuturesProfile; lastStatus: string | null; createdAt: string }
export interface FuturesNotificationDto { id: string; instrument: string; profile: FuturesProfile; fromStatus: string | null; toStatus: string; title: string; message: string; createdAt: string; readAt: string | null }

export const futuresApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getFuturesResearch: builder.query<ResearchSummaryDto, void>({ query: () => "/futures/signals/research" }),
    getFuturesWatches: builder.query<FuturesWatchDto[], void>({ query: () => "/futures/watches", providesTags: ["FuturesWatch"] }),
    addFuturesWatch: builder.mutation<FuturesWatchDto, { instrument: string; profile: FuturesProfile }>({ query: (body) => ({ url: "/futures/watches", method: "POST", body }), invalidatesTags: ["FuturesWatch"] }),
    removeFuturesWatch: builder.mutation<unknown, { instrument: string; profile: FuturesProfile }>({ query: ({ instrument, profile }) => ({ url: `/futures/watches/${profile}/${encodeURIComponent(instrument)}`, method: "DELETE" }), invalidatesTags: ["FuturesWatch"] }),
    getFuturesNotifications: builder.query<{ items: FuturesNotificationDto[]; unread: number }, void>({ query: () => "/futures/notifications", providesTags: ["FuturesWatch"] }),
    markFuturesNotificationsRead: builder.mutation<unknown, { ids?: string[] }>({ query: (body) => ({ url: "/futures/notifications/read", method: "POST", body }), invalidatesTags: ["FuturesWatch"] }),
    getFuturesStatus: builder.query<FuturesStatusDto, void>({
      query: () => "/futures/status",
      providesTags: ["FuturesStatus"],
    }),
    getFuturesMarketData: builder.query<FuturesMarketDataDto, FuturesMarketDataArgs>({
      query: ({ segment, contracts }) => {
        const params = new URLSearchParams();
        if (segment) params.set("segment", segment);
        if (contracts?.length) params.set("contracts", contracts.join(","));
        const qs = params.toString();
        return `/futures/market-data${qs ? `?${qs}` : ""}`;
      },
    }),
    getFuturesRadar: builder.query<FuturesRadarDto, FuturesRadarArgs>({
      query: (args) => {
        const params = new URLSearchParams();
        for (const [k, v] of Object.entries(args)) if (v !== undefined && v !== "") params.set(k, String(v));
        const qs = params.toString();
        return `/futures/radar${qs ? `?${qs}` : ""}`;
      },
    }),
    getFuturesEvidence: builder.query<FuturesEvidenceDto, void>({ query: () => "/futures/evidence", providesTags: ["FuturesBacktest"] }),
    refreshFuturesEvidence: builder.mutation<{ started: boolean }, void>({ query: () => ({ url: "/futures/evidence/refresh", method: "POST" }), invalidatesTags: ["FuturesBacktest"] }),
    getFuturesLifecycle: builder.query<StrategyLifecyclesDto, void>({ query: () => "/futures/lifecycle", providesTags: ["FuturesBacktest"] }),
    promoteFuturesStrategy: builder.mutation<StrategyLifecycleRowDto, { profile: string; strategyId: string; side: "BUY" | "SELL"; toState: "ACTIVE" | "SUSPENDED"; reason: string }>({
      query: (body) => ({ url: "/futures/lifecycle/promote", method: "POST", body }),
      invalidatesTags: ["FuturesBacktest"],
    }),
    getFuturesSignals: builder.query<SignalListDto, SignalFiltersDto & { page?: number; pageSize?: number; sort?: string }>({ query: (args) => `/futures/signals${qs(args)}` }),
    getFuturesSignal: builder.query<SignalDetailDto, string>({ query: (id) => `/futures/signals/${encodeURIComponent(id)}` }),
    getFuturesSignalAnalytics: builder.query<SignalAnalyticsDto, SignalFiltersDto>({ query: (args) => `/futures/signals/analytics${qs(args)}` }),
    getFuturesSignalHealth: builder.query<SignalHealthDto, void>({ query: () => "/futures/signals/health" }),
    getFuturesRollover: builder.query<{ generatedAt: string; rows: RolloverRowDto[] }, void>({ query: () => "/futures/rollover" }),
    getFuturesPredictions: builder.query<FuturesPredictionsDto, { profile?: string; strategy?: string; result?: string } | void>({
      query: (args) => {
        const params = new URLSearchParams();
        for (const [k, v] of Object.entries(args ?? {})) if (v) params.set(k, String(v));
        const qs = params.toString();
        return `/futures/predictions${qs ? `?${qs}` : ""}`;
      },
    }),
    getPaperAccount: builder.query<PaperAccountDto, void>({ query: () => "/futures/paper/account", providesTags: ["FuturesPaper"] }),
    getPaperOrders: builder.query<PaperOrderDto[], void>({ query: () => "/futures/paper/orders", providesTags: ["FuturesPaper"] }),
    getPaperHistory: builder.query<PaperHistoryItemDto[], void>({ query: () => "/futures/paper/history", providesTags: ["FuturesPaper"] }),
    previewPaperOrder: builder.mutation<PaperPreviewDto, PaperOrderInput>({ query: (body) => ({ url: "/futures/paper/orders/preview", method: "POST", body }) }),
    placePaperOrder: builder.mutation<{ order: PaperOrderDto; duplicate: boolean }, PaperOrderInput>({
      query: (body) => ({ url: "/futures/paper/orders", method: "POST", body }), invalidatesTags: ["FuturesPaper"],
    }),
    cancelPaperOrder: builder.mutation<unknown, string>({ query: (id) => ({ url: `/futures/paper/orders/${id}/cancel`, method: "POST" }), invalidatesTags: ["FuturesPaper"] }),
    closePaperPosition: builder.mutation<unknown, string>({ query: (id) => ({ url: `/futures/paper/positions/${id}/close`, method: "POST" }), invalidatesTags: ["FuturesPaper"] }),
    rollPaperPosition: builder.mutation<unknown, string>({ query: (id) => ({ url: `/futures/paper/positions/${id}/roll`, method: "POST" }), invalidatesTags: ["FuturesPaper"] }),
    getFuturesAutoPilot: builder.query<FuturesAutoPilotDto, void>({ query: () => "/futures/paper/auto-pilot", providesTags: ["FuturesPaper"] }),
    setFuturesAutoPilot: builder.mutation<FuturesAutoPilotDto, { enabled?: boolean; includeResearch?: boolean }>({
      query: (body) => ({ url: "/futures/paper/auto-pilot", method: "PUT", body }), invalidatesTags: ["FuturesPaper"],
    }),
    resetPaperAccount: builder.mutation<PaperAccountDto, number>({ query: (capital) => ({ url: "/futures/paper/account/reset", method: "POST", body: { capital } }), invalidatesTags: ["FuturesPaper"] }),
    getFuturesBacktests: builder.query<BacktestRunSummaryDto[], void>({ query: () => "/futures/backtests", providesTags: ["FuturesBacktest"] }),
    getFuturesBacktest: builder.query<BacktestRunDto, string>({ query: (id) => `/futures/backtests/${id}`, providesTags: ["FuturesBacktest"] }),
    startFuturesBacktest: builder.mutation<BacktestRunDto, BacktestParamsDto>({
      query: (body) => ({ url: "/futures/backtests", method: "POST", body }), invalidatesTags: ["FuturesBacktest"],
    }),
    cancelFuturesBacktest: builder.mutation<unknown, string>({ query: (id) => ({ url: `/futures/backtests/${id}/cancel`, method: "POST" }), invalidatesTags: ["FuturesBacktest"] }),
    deleteFuturesBacktest: builder.mutation<unknown, string>({ query: (id) => ({ url: `/futures/backtests/${id}`, method: "DELETE" }), invalidatesTags: ["FuturesBacktest"] }),
    getFuturesBacktestHistory: builder.query<HistoryCoverageDto, void>({ query: () => "/futures/backtests/history", providesTags: ["FuturesBacktest"] }),
    loadFuturesBacktestHistory: builder.mutation<HistoryJobDto, { years: number; source?: "SPOT" | "FUTURES" }>({ query: (body) => ({ url: "/futures/backtests/history", method: "POST", body }), invalidatesTags: ["FuturesBacktest"] }),
    getEngineFlags: builder.query<EngineFlagDto[], void>({
      query: () => "/admin/engine/flags",
      providesTags: ["EngineAdmin"],
    }),
    setEngineFlag: builder.mutation<EngineFlagDto, { key: FuturesFeatureKey; enabled: boolean; reason: string }>({
      query: ({ key, ...body }) => ({ url: `/admin/engine/flags/${key}`, method: "PUT", body }),
      invalidatesTags: ["EngineAdmin", "FuturesStatus"],
    }),
    getEngineAudit: builder.query<AdminAuditEntryDto[], { limit?: number } | void>({
      query: (args) => `/admin/engine/audit?limit=${args?.limit ?? 50}`,
      providesTags: ["EngineAdmin"],
    }),
    getEngineConfigKeys: builder.query<EngineConfigKeyDto[], void>({
      query: () => "/admin/engine/config",
      providesTags: ["EngineAdmin"],
    }),
    getEngineConfigVersions: builder.query<EngineConfigVersionDto[], string>({
      query: (key) => `/admin/engine/config/${encodeURIComponent(key)}/versions`,
      providesTags: ["EngineAdmin"],
    }),
    activateEngineConfigVersion: builder.mutation<unknown, { key: string; version: number; reason: string }>({
      query: ({ key, version, reason }) => ({ url: `/admin/engine/config/${encodeURIComponent(key)}/versions/${version}/activate`, method: "POST", body: { reason } }),
      invalidatesTags: ["EngineAdmin"],
    }),
    rollbackEngineConfig: builder.mutation<unknown, { key: string; reason: string }>({
      query: ({ key, reason }) => ({ url: `/admin/engine/config/${encodeURIComponent(key)}/rollback`, method: "POST", body: { reason } }),
      invalidatesTags: ["EngineAdmin"],
    }),
  }),
});

export const {
  useGetFuturesResearchQuery,
  useGetFuturesWatchesQuery,
  useAddFuturesWatchMutation,
  useRemoveFuturesWatchMutation,
  useGetFuturesNotificationsQuery,
  useMarkFuturesNotificationsReadMutation,
  useGetFuturesStatusQuery,
  useGetFuturesMarketDataQuery,
  useGetFuturesRadarQuery,
  useGetFuturesEvidenceQuery,
  useRefreshFuturesEvidenceMutation,
  useGetFuturesLifecycleQuery,
  usePromoteFuturesStrategyMutation,
  useGetFuturesRolloverQuery,
  useGetFuturesSignalsQuery,
  useGetFuturesSignalQuery,
  useGetFuturesSignalAnalyticsQuery,
  useGetFuturesSignalHealthQuery,
  useGetFuturesPredictionsQuery,
  useGetPaperAccountQuery,
  useGetPaperOrdersQuery,
  useGetPaperHistoryQuery,
  usePreviewPaperOrderMutation,
  usePlacePaperOrderMutation,
  useCancelPaperOrderMutation,
  useClosePaperPositionMutation,
  useRollPaperPositionMutation,
  useResetPaperAccountMutation,
  useGetFuturesAutoPilotQuery,
  useSetFuturesAutoPilotMutation,
  useGetFuturesBacktestsQuery,
  useGetFuturesBacktestQuery,
  useStartFuturesBacktestMutation,
  useCancelFuturesBacktestMutation,
  useDeleteFuturesBacktestMutation,
  useGetFuturesBacktestHistoryQuery,
  useLoadFuturesBacktestHistoryMutation,
  useGetEngineFlagsQuery,
  useSetEngineFlagMutation,
  useGetEngineAuditQuery,
  useGetEngineConfigKeysQuery,
  useGetEngineConfigVersionsQuery,
  useActivateEngineConfigVersionMutation,
  useRollbackEngineConfigMutation,
} = futuresApi;

/** Plain-language names for the flags. */
export const FUTURES_FEATURE_LABELS: Record<FuturesFeatureKey, string> = {
  FUTURES_ENABLED: "Futures module",
  FUTURES_MARKET_DATA_ENABLED: "Market data",
  FUTURES_RADAR_ENABLED: "Futures Radar",
  FUTURES_PREDICTION_ENABLED: "Predictions",
  FUTURES_PAPER_TRADING_ENABLED: "Paper trading",
  FUTURES_BACKTEST_ENABLED: "Backtesting",
  FUTURES_ML_ENABLED: "Machine-learning models",
  FUTURES_HEDGING_ENABLED: "Hedged strategies",
  FUTURES_ROLLOVER_ENABLED: "Rollover",
  FUTURES_LIVE_TRADING_ENABLED: "Live trading",
};

/** Filtered signal export (CSV / Excel) - fetched with the session token, then saved. */
export async function downloadSignalExport(format: "csv" | "xlsx", filters: SignalFiltersDto): Promise<void> {
  const base = import.meta.env.VITE_API_URL || "https://tradebuddy.techrabbit.io/backend/api/v1";
  const token = localStorage.getItem("tradebuddy_token");
  const res = await fetch(`${base}/futures/signals/export.${format}${qs(filters)}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) throw new Error(`Export failed (${res.status})`);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = `futures-signals-${new Date().toISOString().slice(0, 10)}.${format}`;
  a.click();
  URL.revokeObjectURL(url);
}
