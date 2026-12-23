export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string | null;
  role: "USER" | "ADMIN";
  hasAcknowledgedRisk: boolean;
}

export type OnboardingStatus = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";
export type OnboardingStep = "WELCOME" | "SECURITY_PIN" | "SUBSCRIPTION" | "UPSTOX_CONNECTION" | "SETTINGS" | "COMPLETED";

export interface OnboardingStateDto {
  onboardingStatus: OnboardingStatus;
  onboardingStep: OnboardingStep;
  pinSet?: boolean;
  upstoxConnectionStatus: BrokerConnectionStatus | "NOT_CONNECTED";
  /** The central Upstox account is connected - live data without connecting your own. */
  centralLiveData?: boolean;
  settingsCompleted: boolean;
  connectedAccount?: string | null;
  /** Subscriptions are enforced: a free trial or a plan is needed before the dashboard. */
  subscriptionRequired?: boolean;
  /** A trial or plan is active (or none is needed). */
  subscriptionActive?: boolean;
}

export interface StrategyConfigDto {
  value: StrategyType;
  title: string;
  description: string;
}

export interface AuthResponse {
  token: string;
  user: AuthenticatedUser;
}

export type InstrumentType = "INDEX" | "EQUITY" | "FUTURE" | "OPTION";
export type OptionType = "CE" | "PE";

export interface InstrumentDto {
  id: string;
  instrumentKey: string;
  symbol: string;
  name: string;
  exchange: string;
  instrumentType: InstrumentType;
  underlyingSymbol: string | null;
  expiry: string | null;
  strike: number | null;
  optionType: OptionType | null;
  lotSize: number;
  tickSize: number;
}

export interface MarketSnapshotDto {
  instrumentKey: string;
  symbol: string;
  ltp: number;
  bid: number | null;
  ask: number | null;
  bidQty: number | null;
  askQty: number | null;
  volume: number | null;
  oi: number | null;
  changeInOi: number | null;
  iv: number | null;
  delta: number | null;
  gamma: number | null;
  theta: number | null;
  vega: number | null;
  rho: number | null;
  underlyingPrice: number | null;
  dayOpen: number | null;
  dayHigh: number | null;
  dayLow: number | null;
  dayClose: number | null;
  /** Previous trading day's closing price - the baseline for change/changePercent, distinct from dayClose (today's live/forming close). */
  prevClose: number | null;
  change: number | null;
  changePercent: number | null;
  timestamp: string;
}

export type OptionLegDto = Omit<MarketSnapshotDto, "underlyingPrice">;

export interface OptionChainRowDto {
  strike: number;
  call: OptionLegDto | null;
  put: OptionLegDto | null;
}

export interface OptionChainResponseDto {
  underlyingSymbol: string;
  expiry: string;
  underlyingPrice: number | null;
  rows: OptionChainRowDto[];
}

/** Related symbols for hopping between option chains (GET /instruments/:symbol/peers). */
export interface PeerGroupDto {
  symbol: string;
  group: string | null;
  source: "CORRELATION" | "STATIC" | "INDICES" | null;
  peers: string[];
}

/** Per-contract OI buildup read from the option's own premium, OI and volume (backend oiState.service). */
export type OiStateLabel = "LONG_BUILDUP" | "SHORT_BUILDUP" | "SHORT_COVERING" | "LONG_UNWINDING" | "NEUTRAL_OI" | "OI_CONFLICT" | "OI_ABNORMAL" | "UNKNOWN";

export interface OiContractStateDto {
  instrumentKey: string;
  strike: number;
  optionType: "CE" | "PE";
  state: OiStateLabel;
  oiChange: number;
  premiumChangePct: number;
  confidence: number;
  evidence: string[];
}

export interface OiMigrationDto {
  side: "CE" | "PE";
  label: "RESISTANCE_MIGRATION_UP" | "RESISTANCE_MIGRATION_DOWN" | "SUPPORT_MIGRATION_UP" | "SUPPORT_MIGRATION_DOWN";
  fromCentre: number;
  toCentre: number;
  evidence: string;
}

/** The live OI read the radar uses - nearest expiry, a window of strikes around ATM. */
export interface OiAnalysisDto {
  asOf: string;
  strikeWindow: { from: number; to: number; strikesEachSide: number } | null;
  contracts: OiContractStateDto[];
  dominantState: string | null;
  migration: OiMigrationDto[];
  directionalRead: { score: number; confidence: number; detail: string } | null;
  expiryDay: boolean;
  conflicts: string[];
}

/** GET /market-regime/:symbol - only the fields the OI views read. */
export interface MarketRegimeOiDto {
  underlyingSymbol: string;
  indicators: { ltp: number; putCallRatio: number | null; nearestExpiry: string | null };
  oiAnalysis?: OiAnalysisDto | null;
}

export interface PositionDto {
  symbol: string;
  instrumentKey: string;
  side: "LONG" | "SHORT";
  quantity: number;
  avgPrice: number;
  ltp: number | null;
  pnl: number | null;
  product: string;
}

export interface HoldingDto {
  symbol: string;
  instrumentKey: string;
  quantity: number;
  avgPrice: number;
  ltp: number;
  pnl: number;
  currentValue: number;
}

export interface OrderDto {
  orderId: string;
  symbol: string;
  instrumentKey: string;
  side: "BUY" | "SELL";
  orderType: string;
  quantity: number;
  price: number;
  status: string;
  placedAt: string;
}

export interface FundsDto {
  availableMargin: number;
  usedMargin: number;
  totalMargin: number;
}

export interface CandleDto {
  timestamp: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  openInterest: number | null;
}

export type BrokerConnectionStatus = "CONNECTED" | "DISCONNECTED" | "EXPIRED";

export interface BrokerConnectionDto {
  id: string;
  broker: string;
  status: BrokerConnectionStatus;
  connectedAt: string;
  tokenExpiresAt: string | null;
}

/** GET /connection/live-status - live market data comes from the central (admin) Upstox account. */
export interface LiveDataStatusDto {
  /** This user gets live market data right now. */
  live: boolean;
  /** CENTRAL = the admin's shared account, OWN = the user's own connection, null = none. */
  source: "CENTRAL" | "OWN" | null;
  central: {
    connected: boolean;
    /** Still on file but its token has expired - the admin must reconnect. */
    expired: boolean;
    /** Which central account (1-3) is supplying live data, null while none works. */
    slot: number | null;
    connectedAt: string | null;
    tokenExpiresAt: string | null;
  };
}

/** GET /connection/central - one of the three central Upstox accounts (failover 1 → 2 → 3). Admin only. */
export interface CentralSlotDto {
  slot: 1 | 2 | 3;
  status: "CONNECTED" | "EXPIRED" | "DISCONNECTED" | "NOT_SET_UP";
  /** Token on file and not past its expiry. */
  usable: boolean;
  /** The live feed is running on this account right now. */
  active: boolean;
  /** Skipped by the feed until then, after it kept failing on this account. */
  coolingDownUntil: string | null;
  connectedAt: string | null;
  tokenExpiresAt: string | null;
  /** Masked Upstox client code. */
  upstoxAccount: string | null;
  /** This account's own Upstox API app key, null = the server's app. */
  apiKey: string | null;
  lastFailureAt: string | null;
  lastFailureReason: string | null;
}

/** Morning Upstox login over Telegram - GET/PUT /connection/upstox/auto-login. */
export interface UpstoxAutoLoginStatusDto {
  configured: boolean;
  enabled: boolean;
  mobileLast4: string | null;
  telegramLinked: boolean;
  /** t.me deep link - present while the chat isn't linked yet. */
  telegramLink: string | null;
  /** Same link as a code: send `/start <code>` to the bot if the link doesn't open. */
  telegramLinkCode: string | null;
  telegramBot: string | null;
  lastAttemptAt: string | null;
  /** CONNECTED | OTP_TIMEOUT | OTP_REJECTED | PIN_REJECTED | FAILED */
  lastResult: string | null;
  lastError: string | null;
  /** False when the server has the feature switched off - the setup card is then hidden. */
  serverEnabled: boolean;
  loginAtIst: string;
}

export interface LoginUrlResponseDto {
  loginUrl: string;
}

/** The user's own Upstox API app - GET/PUT/DELETE /connection/upstox/app. Never carries the secret. */
export interface UpstoxAppStatusDto {
  /** False = logins use the server's shared app, which Upstox only lets its owner use. */
  configured: boolean;
  apiKey: string | null;
  updatedAt: string | null;
  /** Enter exactly this as the app's Redirect URL on Upstox. */
  redirectUri: string;
  /** Optional Notifier webhook URL for the app. */
  webhookUrl: string | null;
}

export type RiskLevel = "CONSERVATIVE" | "MODERATE" | "AGGRESSIVE";
export type StrategyType = "LONG_CALL" | "LONG_PUT" | "BULL_CALL_SPREAD" | "BEAR_PUT_SPREAD" | "BULL_PUT_SPREAD" | "BEAR_CALL_SPREAD" | "LONG_STRADDLE" | "LONG_STRANGLE" | "SHORT_STRADDLE" | "SHORT_STRANGLE" | "IRON_CONDOR" | "IRON_BUTTERFLY" | "BUTTERFLY" | "CALENDAR_SPREAD"
  | "PUT_BUTTERFLY" | "DIAGONAL_SPREAD" | "CALL_RATIO_SPREAD" | "PUT_RATIO_SPREAD" | "CALL_BACKSPREAD" | "PUT_BACKSPREAD" | "COVERED_CALL" | "PROTECTIVE_PUT" | "COLLAR";

export type PreferredMarket = "NIFTY" | "BANKNIFTY" | "FINNIFTY" | "SENSEX" | "STOCKS";
/** How the user trades/invests - drives the chart timeframe, buy/sell recommendation and radar rules (see utils/traderProfiles). */
export type TraderType =
  | "LONG_TERM_INVESTOR"
  | "SHORT_TERM_INVESTOR"
  | "SWING_TRADER"
  | "INTRADAY_TRADER"
  | "SCALPER"
  | "OPTIONS_TRADER"
  | "CONSERVATIVE_INVESTOR"
  | "POSITIONAL_TRADER";
export interface NotificationPreferences {
  readyOpportunity: boolean;
  statusChanged: boolean;
  confidenceDropped: boolean;
  highEventRisk: boolean;
}
export interface UserPreferences {
  riskLevel: RiskLevel;
  /** Null = not chosen yet. Optional on writes so a save that doesn't touch it leaves it as is. */
  traderType?: TraderType | null;
  preferredStrategies: StrategyType[];
  preferredMarkets: PreferredMarket[];
  minConfidence: number;
  maxRisk: RiskLevel;
  accountCapital?: number | null;
  /** Options Radar: the most one trade may risk, as % of accountCapital (0.1-5; server default 1). */
  maxRiskPerTradePercent?: number;
  /** Read-only from the server: the per-trade loss cap for each risk level (the budget never exceeds it). */
  perTradeLossCaps?: Record<RiskLevel, number>;
  notifications: NotificationPreferences;
}
export interface ChatMessage { role: "user" | "assistant"; content: string }
/** A retrieved source the AI answer cites inline as [D], [H1], [K2]... - live data, similar past setups, or a playbook section. */
export interface AiSourceDto { id: string; kind: "LIVE_DATA" | "HISTORY" | "PLAYBOOK"; title: string }
export interface ExplainOpportunityResponse { explanation: string; sources?: AiSourceDto[] }
export interface ChatOpportunityResponse { reply: string; sources?: AiSourceDto[] }
/** optionType "EQ" = shares the user already holds (covered call / protective put / collar) - existingPosition is true and strike is unused. */
export interface StrategyLegDto { action: "BUY" | "SELL"; optionType: OptionType | "EQ"; existingPosition?: boolean; entryPrice?: number; strike: number; expiry: string; instrumentKey: string; symbol: string; ltp: number; bid: number | null; ask: number | null; volume: number | null; oi: number | null; lotSize: number; iv?: number | null; delta?: number | null; quoteTimestamp?: string }
export interface NetGreeksDto { delta: number; gamma: number; theta: number; vega: number }
export interface PayoffCurvePointDto { underlyingPrice: number; pnl: number }
export interface PayoffDto {
  netPremium: number;
  /** null = theoretically unlimited (unlimited-risk strategies like SHORT_STRADDLE/SHORT_STRANGLE) - see riskWarning. */
  maxLoss: number | null;
  maxProfit: number | null;
  breakevens: number[];
  riskRewardRatio: number | null;
  netGreeks?: NetGreeksDto;
  probabilityOfProfit?: number | null;
  curvePoints?: PayoffCurvePointDto[];
  marginRequired?: number;
  estimatedTransactionCost?: number;
  /** Present only when maxLoss is null - an explicit compliance warning for unlimited-risk structures. */
  riskWarning?: string;
}
export interface ScoreBreakdownDto { regimeClarity: number; liquidity: number; ivPositioning: number; vixAdjustment: number; expirySweetSpot: number; riskRewardScore: number; eventRiskPenalty: number; riskLevelAdjustment: number }
/** The AI's second opinion on a setup (server aiSignalReview.service.ts). READY = no objection. */
export interface AiReviewDto {
  verdict: "READY" | "WATCH" | "AVOID";
  reason: string;
  reviewedAt: string;
  /** It may lower the setup's status; otherwise it is only shown. */
  applied: boolean;
}

export interface ScoredOpportunityDto {
  strategy: StrategyType;
  legs: StrategyLegDto[];
  reason: string;
  payoff: PayoffDto & {
    expectedMove?: { points: number; percent: number; lowerBound: number; upperBound: number } | null;
    netMaxProfit?: number | null;
    netMaxLoss?: number | null;
    profitZones?: PriceZoneDto[];
    lossZones?: PriceZoneDto[];
  };
  /** Model-fit score for ranking only - never a probability (§57). */
  score: number;
  scoreBreakdown: ScoreBreakdownDto;
  eventRisk: { name: string; riskLevel: "LOW" | "MEDIUM" | "HIGH" } | null;
  status: "EMERGING" | "WATCH" | "READY";
  netGreeks?: NetGreeksDto;
  probabilityOfProfit?: number | null;
  expiry?: string;
  recommendationState?: RecommendationState;
  confidenceLevels?: ConfidenceLevelsDto;
  /** High / Medium / Low from direction, risk/reward, confidence, liquidity and expected profit. */
  grade?: OpportunityGradeDto;
  exitPlan?: ExitPlanDto;
  stressTest?: StressTestDto;
  expectedEdge?: ExpectedEdgeDto | null;
  validUntil?: string;
  invalidationLevels?: { below: number | null; above: number | null };
  invalidationConditions?: string[];
  heldBack?: string[];
  aiReview?: AiReviewDto;
  /** Personalized: this setup over your holding period. */
  holdingOutlook?: HoldingOutlookDto | null;
}

/**
 * Expected move and chance of profit over the viewer's holding period (server holdingOutlook.ts): a scalp's ten
 * minutes, an intraday trade until the close, a swing trade's days, or to expiry - after round-trip charges and the
 * exit spread. `probabilityOfProfit` on the setup itself stays the to-expiry figure, before costs.
 */
export interface HoldingOutlookDto {
  model: "INTRADAY" | "SWING" | "EXPIRY";
  /** "Next 10 min", "Until the close (1h 25m)", "Next 7 days", "To expiry (4 Nov)". */
  label: string;
  holdMinutes: number;
  expectedMove: { points: number; percent: number; lowerBound: number; upperBound: number } | null;
  probabilityOfProfit: number | null;
  /** Per-lot P&L at the end of the hold with the underlying 1 sigma up / down, after costs. */
  pnlAtMove: { up: number; down: number } | null;
  costToExit: number;
}

/** Underlying range at expiry; null bound = open-ended (§§42-43). */
export interface PriceZoneDto { from: number | null; to: number | null }
/** §56 ranking key: expected P&L after costs under the fat-tailed forecast, per unit of risk. */
export interface ExpectedEdgeDto {
  expectedValue: number;
  costs: number;
  netEdge: number;
  risk: number;
  edgePerRisk: number;
  forecastVol: number;
  /** The hold it's measured over ("Next 7 days") when you close before expiry; null/absent = held to expiry. */
  horizon?: string | null;
}

/** Rulebook §57 - model agreement, never a probability. */
export type ConfidenceLevel = "HIGH" | "MEDIUM" | "LOW";
export interface ConfidenceLevelsDto { direction: ConfidenceLevel; volatility: ConfidenceLevel; execution: ConfidenceLevel; overall: ConfidenceLevel }
/** Rulebook §65. */
export type RecommendationState = "NO_TRADE" | "WATCH" | "WAIT_CONFIRMATION" | "QUALIFIED" | "ACTIVE" | "STRENGTHENING" | "WEAKENING" | "INVALIDATED" | "EXIT" | "EXPIRED" | "RECALCULATE";
export interface ExitPlanDto {
  kind: "DEBIT" | "CREDIT";
  entryPerUnit: number;
  targetPnl: number;
  targetValuePerUnit: number;
  targetUnderlying: number | null;
  stopPnl: number;
  stopValuePerUnit: number;
  timeStopAt: string;
  timeStopRule: string;
  /** Closed at the time stop whatever the P&L - a scalp's minutes, an intraday square-off. */
  timeStopHard?: boolean;
  /** The holding period the plan's targets and stop are sized to, when it ends before expiry. */
  holding?: { model: HoldingOutlookDto["model"]; label: string } | null;
  profitProtection: string[];
  maxProfit: number | null;
  maxLoss: number | null;
  note: string;
}
export interface StressTestDto { scenarios: Array<{ name: string; spotMovePercent: number; ivShiftPercent: number; pnl: number }>; worstPnl: number; worstScenario: string }
export interface MarketStateDto {
  state: string;
  overlays: string[];
  trendState: string | null;
  trend: { trendScore: number | null; adx: number | null; rsi14: number | null; sma50: number | null; sma200: number | null; swing: string | null; components: Array<{ name: string; score: number }> } | null;
  volatility: { iv: number | null; rv: number | null; ivRvRatio: number | null; ivRank: number | null; ivPercentile: number | null; rankSource: string | null; level: string | null; pricing: string | null; impliedMovePercent: number | null; expansionEvidence: string[] };
  structure: { state: string; detail: string; support: number | null; resistance: number | null };
  reasons: string[];
  blocked: { code: string; reason: string } | null;
}
export interface TrackedTradeDto {
  id: string;
  underlyingSymbol: string;
  strategy: StrategyType;
  expiry: string;
  lots: number;
  lotSize: number;
  entryNetPerUnit: number;
  maxLoss: number | null;
  maxProfit: number | null;
  exitPlan: ExitPlanDto;
  status: "ACTIVE" | "STRENGTHENING" | "WEAKENING" | "EXIT" | "INVALIDATED" | "EXPIRED" | "CLOSED";
  lastPnl: number | null;
  peakPnl: number;
  lastEvaluation: { status: string; pnl: number | null; reasons: string[]; evaluatedAt: string } | null;
  openedAt: string;
  closedAt: string | null;
  closeReason: string | null;
}
export type PredictedDirection = "UP" | "DOWN" | "NEUTRAL" | "UNCERTAIN";
export interface PredictedRangeDto { horizon: "EXPIRY" | "SESSION_CLOSE"; horizonDays: number; center: number; lowerBound: number; upperBound: number; percent: number; source: "IV" | "RV" | "ATR" }
export interface PredictionDto {
  direction: PredictedDirection;
  probabilityUp: number;
  directionConfidence: number;
  magnitudeConfidence: number;
  timingConfidence: number;
  agreement: number;
  coverage: number;
  evidence: Array<{ group: string; score: number; weight: number; detail: string }>;
  expectedRange: PredictedRangeDto | null;
  intradayRange: PredictedRangeDto | null;
  invalidationLevels: { below: number | null; above: number | null };
  summary: string;
  generatedAt: string;
  validUntil: string;
}
export interface AdviceDto {
  action: "TRADE" | "WATCH" | "NO_TRADE";
  headline: string;
  strategy: StrategyType | null;
  whyThis: string[];
  whyNotOthers: Array<{ strategy: StrategyType; reason: string }>;
  keyRisks: string[];
  invalidation: string[];
  validUntil: string | null;
  disclaimer: string;
}
export type SafeModeLevel = "NORMAL" | "CAUTION" | "SAFE";
export interface SafeModePolicy { level: SafeModeLevel; source: "AUTO" | "MANUAL"; readyScoreBoost: number; allowUnlimitedRisk: boolean; allowReady: boolean; reasons: string[]; since: string }
export interface NewsItemDto { title: string; link: string; publishedAt: string | null; source: string; symbols: string[]; seenAt: string }
export interface SignalAssessmentDto {
  direction: PredictedDirection | null;
  confirmations: string[];
  conflicts: string[];
  informational: string[];
  conflictLevel: "LOW" | "MODERATE" | "HIGH";
  multiTimeframe: { short: string | null; larger: string | null; label: string };
  sector: { sector: string; source?: "CORRELATION" | "STATIC"; peers?: string[]; membersLive: number; medianChangePercent: number; breadth: number; direction: "UP" | "DOWN" | "FLAT" } | null;
  quality: Record<"data" | "direction" | "oi" | "momentum" | "volume" | "volatility" | "marketConfirmation" | "sectorConfirmation", number | null>;
  oi: { dominantState: string | null; read: number | null; migration: string[]; counts: boolean; note: string };
  paused: { active: boolean; event: string | null };
  moveReason: string | null;
  news?: NewsItemDto[];
}
export interface OpportunityResponseDto { equitySetup?: EquitySetupDto | null; radarStatus?: "READY" | "WAIT_FOR_TRIGGER" | "WATCHLIST" | "NO_TRADE" | "DATA_INVALID" | "RESTRICTED_STRATEGY"; marketState?: MarketStateDto | null; finalState?: RecommendationState; noTradeCodes?: string[]; signals?: SignalAssessmentDto | null; decision?: { decision: RadarDecision; reason: string }; prediction?: PredictionDto | null; advice?: AdviceDto; safeMode?: SafeModeLevel; evaluatedAt?: string; rejectedStrategies?: Array<{ strategy: StrategyType; reason: string; code?: string; category?: string }>; underlyingSymbol: string; regime: { sentiment: "BULLISH" | "BEARISH" | "NEUTRAL"; condition: string; computedAt: string; indicators: { ltp: number; dayOpen: number | null; dayHigh: number | null; dayLow: number | null; priceChangePercent: number | null; dayRangePercent: number | null; putCallRatio: number | null; averageIv: number | null; indiaVix: number | null; totalOptionVolume: number | null; totalOptionOi: number | null; nearestExpiry: string | null } }; opportunities: ScoredOpportunityDto[]; noOpportunityReason: string | null }

/** STALE = from a frozen/disconnected snapshot - informational only, never actionable. */
export type OpportunityLifecycleStatus = "EMERGING" | "WATCH" | "READY" | "WEAKENING" | "DECAYING" | "PAUSED" | "INVALIDATED" | "EXPIRED" | "STALE";
export type RadarDecision =
  | "STRONG_SETUP" | "CONFIRMED_SETUP" | "CANDIDATE" | "WATCH" | "WEAKENING" | "DECAYING" | "REVALIDATING" | "NO_TRADE"
  | "HIGH_RISK" | "POOR_LIQUIDITY" | "INSUFFICIENT_DATA" | "INVALIDATED" | "EXPIRED" | "UNAVAILABLE_CONTRACT" | "UNCERTAIN";

export type MarketEventCategory =
  | "RBI_POLICY"
  | "UNION_BUDGET"
  | "INFLATION_DATA"
  | "GDP"
  | "IIP"
  | "ELECTIONS"
  | "GOVERNMENT_ANNOUNCEMENT"
  | "SEBI_ANNOUNCEMENT"
  | "EXCHANGE_OPERATIONAL"
  | "CORPORATE_RESULTS"
  | "US_FED"
  | "US_CPI"
  | "US_EMPLOYMENT"
  | "CRUDE_OIL"
  | "GEOPOLITICAL"
  | "CENTRAL_BANK_OTHER"
  | "OTHER";

export interface MarketEventDto {
  id: string;
  name: string;
  category: MarketEventCategory;
  startDate: string;
  endDate: string;
  riskLevel: "LOW" | "MEDIUM" | "HIGH";
  marketsAffected: string[];
  description: string | null;
}

/** One ranked, scored setup from GET /radar/top-opportunities - the single call that replaces per-symbol polling on the Radar page. */
/** The entry trigger on the viewer's entry timeframe (backend timeframeSignal.service.ts). */
export interface TimeframeSignalDto {
  interval: TimeframeId;
  /** "5m", "1h", "1D". */
  intervalLabel: string;
  strategy: "supertrend" | "maCross" | "rsi" | "macd";
  strategyLabel: string;
  /** Null = no signal yet on these candles. */
  side: "BUY" | "SELL" | null;
  since: string | null;
  price: number | null;
  barsAgo: number | null;
  reason: string | null;
  /** The live, still-forming bar points the other way - a flip that only counts once that bar closes. */
  forming: "BUY" | "SELL" | null;
  /** Stored candles are behind the market - shown, not acted on. */
  lagging: boolean;
  fit: "AGREES" | "AGAINST" | "NEUTRAL" | "UNKNOWN";
}

export type TimeframeId = "1minute" | "3minute" | "5minute" | "15minute" | "30minute" | "1hour" | "4hour" | "day" | "week" | "month";
export type TimeframeRole = "primary" | "confirmation" | "entry";
export type TimeframeVerdict = "BUY" | "WATCH" | "AVOID";
export type TimeframeDataStatus = "OK" | "DEGRADED" | "STALE" | "GAPS" | "INSUFFICIENT" | "MISSING" | "UNAVAILABLE";

/** One timeframe read on its closed candles (backend timeframeAnalysis.ts). */
export interface TimeframeAnalysisDto {
  role: TimeframeRole;
  timeframe: TimeframeId;
  /** "4h", "1D". */
  label: string;
  /** Start of the last completed bar, and when it closed. */
  lastClosedAt: string | null;
  lastClosedEndsAt: string | null;
  closedBars: number;
  lastClose: number | null;
  trend: "UP" | "DOWN" | "SIDEWAYS" | null;
  strength: "STRONG" | "MODERATE" | "WEAK" | null;
  trendScore: number | null;
  adx: number | null;
  momentum: "RISING" | "FADING" | "MIXED" | null;
  structure: "BREAKOUT_UP" | "BREAKDOWN" | "FAILED_BREAKOUT_UP" | "FAILED_BREAKDOWN" | "PULLBACK_UP" | "PULLBACK_DOWN" | "TRENDING" | "RANGE" | null;
  support: number | null;
  resistance: number | null;
  volatility: "LOW" | "NORMAL" | "HIGH" | null;
  atrPercent: number | null;
  volume: "UNUSUAL" | "NORMAL" | null;
  signal: {
    strategy: TimeframeSignalDto["strategy"];
    strategyLabel: string;
    side: "BUY" | "SELL" | null;
    since: string | null;
    price: number | null;
    /** Distinct closed bars it has held. */
    heldBars: number | null;
    reason: string | null;
    forming: "BUY" | "SELL" | null;
  } | null;
  quality: { status: TimeframeDataStatus; usable: boolean; issues: string[]; ageMinutes: number | null; developing: boolean };
  reasons: string[];
}

export interface TimeframeDecisionDto {
  want: "UP" | "DOWN";
  verdict: TimeframeVerdict;
  gate: "DATA" | "INVALIDATED" | "PRIMARY_TREND" | "NO_TREND" | "CONFIRMATION" | "ENTRY" | "ENGINE" | null;
  /** TEMPORARY: timing / confirmation pending. BIAS: the horizon's trend is the other way. HARD: data or invalidation. */
  restriction: "TEMPORARY" | "BIAS" | "HARD" | null;
  bias: "BULLISH" | "BEARISH" | "NEUTRAL" | "UNKNOWN";
  alignment: "ALIGNED" | "PARTIAL" | "CONFLICT" | "UNKNOWN";
  /** 0-100 timeframe agreement - a ranking, not a probability. */
  score: number;
  summary: string;
  supporting: string[];
  conflicting: string[];
  confirmWhen: string[];
  invalidateWhen: string[];
  provisional: boolean;
}

/** GET /radar/timeframes/:symbol - the viewer's trader-type read of one symbol. */
export interface MultiTimeframeDto {
  traderType: TraderType;
  traderLabel: string;
  horizon: string;
  profile: { primary: TimeframeId; confirmation: TimeframeId; entry: TimeframeId; entryStrategy: TimeframeSignalDto["strategy"]; entryConfirmBars: number; confirmationConflict: "BLOCK" | "REDUCE" };
  timeframes: TimeframeAnalysisDto[];
  /** Judged for buying the underlying. */
  decision: TimeframeDecisionDto;
  asOf: string;
  profileProblem: string | null;
}

/** Per radar row: the viewer's timeframes, compact, and the decision for this setup's direction (null: no direction). */
export interface SetupTimeframeDto {
  traderType: TraderType;
  horizon: string;
  timeframes: Array<{ role: TimeframeRole; label: string; trend: TimeframeAnalysisDto["trend"]; strength: TimeframeAnalysisDto["strength"]; status: TimeframeDataStatus; lastClosedAt: string | null }>;
  decision: TimeframeDecisionDto | null;
}

/** GET /radar/timeframes/profiles - each trader type's timeframes as configured. */
export interface TimeframeProfileDto {
  traderType: TraderType;
  label: string;
  primary: TimeframeId;
  confirmation: TimeframeId;
  entry: TimeframeId;
  horizon: string;
  entryStrategy: TimeframeSignalDto["strategy"];
  entryConfirmBars: number;
  labels: Record<TimeframeRole, string>;
}

export interface RankedOpportunityDto {
  rank: number;
  underlyingSymbol: string;
  strategy: StrategyType;
  strategyLabel: string;
  status: OpportunityLifecycleStatus;
  confidenceScore: number;
  riskClass: "CONSERVATIVE" | "MODERATE" | "AGGRESSIVE";
  spotPrice: number;
  netPremium: number;
  /** null = theoretically unlimited - see riskWarning. */
  maxLoss: number | null;
  maxProfit: number | null;
  riskRewardRatio: number | null;
  breakevens: number[];
  legs: StrategyLegDto[];
  /** null = the position's Greeks couldn't be determined (never shown as a fake zero). */
  netGreeks: NetGreeksDto | null;
  probabilityOfProfit: number | null;
  reason: string;
  /** Increments whenever the strikes/expiry are re-selected for this setup. */
  predictionVersion?: number;
  /** Approximate capital a broker blocks for one lot. */
  marginRequired?: number | null;
  /** When this version (these strikes) first appeared on the radar. */
  signalSince?: string;
  /** When it entered its current status (e.g. how long it has been READY). */
  statusSince?: string;
  /** Feed timestamp of the underlying price this was computed from. */
  dataTimestamp?: string | null;
  invalidationConditions?: string[];
  prediction?: Pick<PredictionDto, "direction" | "probabilityUp" | "directionConfidence" | "expectedRange" | "summary" | "validUntil"> | null;
  decay?: { travelledFraction: number; spotAtVersion: number; expectedMoveAtVersion: number | null } | null;
  heldBack?: string[];
  aiReview?: AiReviewDto;
  /** Fits this trade type's tested rule (server strategyPlaybook.ts): label, when to exit, and the past-test detail. */
  bestFit?: { id: string; label: string; exit: string; detail: string } | null;
  decision?: RadarDecision;
  recommendationState?: RecommendationState;
  confidenceLevels?: ConfidenceLevelsDto;
  /** High / Medium / Low from direction, risk/reward, confidence, liquidity and expected profit. */
  grade?: OpportunityGradeDto;
  expiry?: string;
  exitPlan?: ExitPlanDto;
  validUntil?: string;
  expectedEdge?: ExpectedEdgeDto | null;
  /** Same-thesis group (§52); only the leader is an independent idea. */
  cluster?: { key: string; size: number; leader: boolean };
  /** The setup this stock's row shows - held steady by the server so the row doesn't swap strategies on every tick. */
  symbolLead?: boolean;
  /** A short-term trade against the daily trend - offered to same-day trader types only. */
  shortTermOnly?: boolean;
  /** Your trader type's buy/sell signal on its own candles, and how this setup fits it - AGAINST is held at Watch. */
  timeframeSignal?: TimeframeSignalDto;
  /** Personalized: the viewer's timeframes and BUY / WATCH / AVOID for this setup - anything but BUY holds a Ready setup at Watch. */
  multiTimeframe?: SetupTimeframeDto;
  /** Personalized: this setup over your holding period - `probabilityOfProfit` above stays the to-expiry figure. */
  holdingOutlook?: HoldingOutlookDto | null;
  /** Present only for unlimited-risk structures (SHORT_STRADDLE/SHORT_STRANGLE). */
  riskWarning?: string;
  marketEvidence: {
    regimeCondition: string;
    regimeSentiment: string;
    indiaVix: number | null;
    putCallRatio: number | null;
    averageIv: number | null;
    eventRisk: { name: string; riskLevel: "LOW" | "MEDIUM" | "HIGH" } | null;
  };
  scoreBreakdown: ScoreBreakdownDto;
  lastRecalculated: string;
}

export interface IndiaVixDetailsDto {
  current: number;
  dayOpen: number | null;
  dayHigh: number | null;
  dayLow: number | null;
  change: number | null;
  changePercent: number | null;
  trend: "RISING" | "FALLING" | "STABLE";
  regime: "HIGH_VOLATILITY" | "MODERATE_VOLATILITY" | "LOW_VOLATILITY" | "VOLATILITY_EXPANSION" | "VOLATILITY_COMPRESSION";
  isSpike: boolean;
  commentary: string;
}

/** One call covering every tracked underlying - GET /radar/top-opportunities. */
export interface RadarSummaryDto {
  /** NSE session check (Mon-Fri 09:15-15:30 IST, holidays not accounted for). */
  isMarketOpen: boolean;
  /** LIVE = fresh this scan; STALE = feed/data not live (or this client lost its connection); MARKET_CLOSED = frozen last-session snapshot. */
  dataStatus?: "LIVE" | "STALE" | "MARKET_CLOSED";
  marketMode: { sentiment: string; condition: string; description: string };
  indiaVix: IndiaVixDetailsDto | null;
  majorEventRisk: { active: boolean; name: string | null; riskLevel: string | null; warning: string | null };
  optionsEnvironment: "HIGH_VOLATILITY" | "MODERATE_VOLATILITY" | "LOW_VOLATILITY" | "VOLATILITY_EXPANSION" | "VOLATILITY_COMPRESSION";
  trackedUnderlyingsCount: number;
  totalOpportunitiesFound: number;
  topOpportunities: RankedOpportunityDto[];
  /** Up to three diversified actionable setups (one per directional lean / underlying). */
  bestAdvice?: RankedOpportunityDto[];
  safeMode?: SafeModePolicy;
  /** Shared setups this account can't take (margin, exposure, loss limit, capital) - hidden from the list, with the reason. */
  blockedForYou?: Array<{ underlyingSymbol: string; strategy: StrategyType; strategyLabel: string; reason: string }>;
  symbolDecisions?: Array<{ underlyingSymbol: string; decision: RadarDecision; reason: string; evaluatedAt: string; marketState?: string | null; finalState?: RecommendationState; noTradeCodes?: string[]; noTradeReason?: string }>;
  lastTrigger?: { trigger: string; symbols: string[]; at: string };
  recentlyInvalidated?: Array<{ underlyingSymbol: string; strategy: StrategyType; previousState: OpportunityLifecycleStatus; newState: OpportunityLifecycleStatus; reason: string; at: string }>;
  lastRecalculated: string;
}

/** Wire shape broadcast over the Options Radar websocket (/ws/radar) and returned by GET /radar/alerts (persisted history). */
export interface RadarAlertDto {
  id: string;
  type: "STATE_CHANGE" | "SCORE_CHANGE" | "VIX_ALERT" | "EVENT_ALERT" | "UNUSUAL_ACTIVITY" | "SAFE_MODE";
  /** "MARKET" for market-wide VIX_ALERT/EVENT_ALERT. */
  underlyingSymbol: string;
  /** Absent for VIX_ALERT/EVENT_ALERT. */
  strategy?: StrategyType;
  previousState?: OpportunityLifecycleStatus;
  newState?: OpportunityLifecycleStatus;
  confidenceScore?: number;
  scoreShift?: number;
  message: string;
  timestamp: string;
}

/** Wire shape broadcast over the market-data websocket. */
export interface MarketTickWire {
  instrumentKey: string;
  ltp: number;
  bid: number | null;
  ask: number | null;
  bidQty: number | null;
  askQty: number | null;
  volume: number | null;
  oi: number | null;
  changeInOi: number | null;
  iv: number | null;
  delta: number | null;
  gamma: number | null;
  theta: number | null;
  vega: number | null;
  rho: number | null;
  underlyingPrice: number | null;
  capturedAt: string;
}

// ---------------------------------------------------------------------------
// Locked trades, trade alerts, watchlist (backend: trackedTrade.service.ts)
// ---------------------------------------------------------------------------
export type TradeState = "IDEA" | "ENTERED" | "EXITED";
export type MonitorStatus = "MONITORING" | "IMPROVING" | "PROFIT_TARGET_REACHED" | "WEAKENING" | "REVIEW_REQUIRED" | "INVALID" | "EXPIRY_APPROACHING" | "DATA_STALE" | "PAUSED" | "EXPIRED" | "CLOSED" | "ARCHIVED";
export type AlertSeverity = "INFO" | "WARNING" | "HIGH" | "CRITICAL";
export type PnlKind = "SIMULATED" | "ESTIMATED" | "VERIFIED_UNREALIZED" | "REALIZED";
export interface FillDto { index: number; price: number; source: "MARKET_AT_CONFIRMATION" | "USER_REPORTED" | "LOCK_REFERENCE"; lots?: number }
export interface LockSnapshotDto {
  lockedAt: string;
  dataTimestamp: string | null;
  opportunityKey: string;
  spot: number | null;
  legs: StrategyLegDto[];
  entry: { kind: "DEBIT" | "CREDIT" | null; entryPerUnit: number | null; netPremium: number };
  score: number;
  status: string;
  radarStatus: string | null;
  confidenceLevel: ConfidenceLevel | null;
  direction: string | null;
  marketState: string | null;
  regime: { condition: string; sentiment: string } | null;
  ivMean: number | null;
  netGreeks: NetGreeksDto | null;
  expectedEdge: { netEdge: number; edgePerRisk: number } | null;
  riskRewardRatio: number | null;
  maxProfit: number | null;
  maxLoss: number | null;
  breakevens: number[];
  marginRequired: number | null;
  capitalPerLot: number | null;
  entryTrigger: string | null;
  invalidationLevels: { below: number | null; above: number | null } | null;
  invalidationConditions: string[];
  eventRisk: { name: string; riskLevel: string } | null;
  riskProfile: string;
  lots: number;
  dataQuality: { safeMode: string | null; score: number | null; issues: string[] };
  missing: string[];
  prediction?: { direction: string; probabilityUp: number; directionConfidence: number; summary: string } | null;
  levels?: { support: number | null; resistance: number | null } | null;
  baseScore?: number;
  lockKind?: LockKind;
  sourceStrategy?: string | null;
  grade?: OpportunityGradeDto | null;
}
export interface StoredEvaluationDto {
  evaluatedAt: string;
  marketOpen: boolean;
  monitorStatus: MonitorStatus;
  reasons: string[];
  pnl: number | null;
  pnlMid: number | null;
  pnlKind: "SIMULATED" | "ESTIMATED" | null;
  reliable: boolean;
  valuePerUnit: number | null;
  entryValuePerUnit: number;
  spot: number | null;
  ivChangePercent: number | null;
  netDelta: number | null;
  remainingRiskReward: number | null;
  hoursToExpiry: number;
  oldestQuoteAt: string | null;
  missingLegs: number[];
  staleLegs: number[];
  legs: Array<{ bid: number | null; ask: number | null; ltp: number | null; iv: number | null; delta: number | null; capturedAt: string | null; pnl?: number | null }>;
  radar: { live: boolean; score: number | null; alternative: string | null } | null;
  rulesetVersion?: string;
  recommendation?: RecommendationDto | null;
  prediction?: { direction: string; probabilityUp: number; directionConfidence: number; summary: string; at: string } | null;
}
export type RecommendationAction = "HOLD" | "EXIT" | "BOOK_FULL" | "PROTECT_PROFIT" | "BOOK_PARTIAL" | "REVIEW_EXIT" | "COMPARE_ALTERNATIVES" | "RISK_WARNING" | "EXPIRY_WARNING" | "INVALIDATED" | "NO_DATA";
export type LockKind = "STRATEGY" | "LEG" | "STOCK";
export interface RecommendationDto {
  action: RecommendationAction;
  headline: string;
  whatChanged: string[];
  whyItMatters: string;
  signals: string[];
  risk: {
    pnl: number | null;
    remainingUpside: number | null;
    remainingDownside: number | null;
    rewardRisk: number | null;
    /** After the estimated round-trip charges of the open lots - what the profit rules use. */
    netPnl?: number | null;
    lossLimit?: number | null;
    lossLimitSource?: "PLAN" | "PERSONAL" | null;
    lossLimitUsedPercent?: number | null;
    distanceToLossLimit?: number | null;
    charges?: number | null;
    peakNetPnl?: number | null;
    targetProgressPercent?: number | null;
    target?: number | null;
    target2?: number | null;
    /** Charges by component for the open lots (brokerage, stt, exchange, sebi, gst, stampDuty, total). */
    chargesBreakdown?: Record<string, number> | null;
  };
  /** BOOK_PARTIAL: how many of the open lots to close. */
  bookLots?: number | null;
  /** How to act on it: order type, which legs first, liquidity and settlement cautions. */
  execution?: string[];
  /** When it is reasonable not to follow it - or that there is no exception. */
  exceptions?: string[];
  invalidatesIf: string[];
  view: { original: string; current: string };
  confidence: { original: number | null; current: number | null };
  dataAsOf: string | null;
  freshnessSeconds: number | null;
}
export interface ExitRecordDto { lots: number; at: string; fills: FillDto[]; gross: number; charges: number; net: number; reason: string | null }
/** What closing would record - computed by the server exactly like the real exit. */
export interface ExitPreviewDto { record: ExitRecordDto; remainingLots: number; closesPosition: boolean; realizedTotalAfter: number; missedProfitEstimate: number | null; peakPnl: number; entries: number[]; pricesSource: "MARKET" | "YOURS" }
/** What entering would record. netPerUnit / netTotal: + credit received, - debit paid. */
/** Position size against the capital in the profile (null when no capital is set). */
export interface CapitalCheckDto { required: number | null; capital: number; overCapital: boolean; riskPercent: number | null; maxRiskPercent: number; overRiskLimit: boolean; note: string }
export interface EntryPreviewDto { lots: number; fills: FillDto[]; netPerUnit: number; netTotal: number; chargesEstimate: number; maxLoss: number | null; pricesSource: "MARKET" | "YOURS" | "LOCK"; legLots?: number[] | null; legged?: boolean; capital?: CapitalCheckDto | null }
export interface ExpiryOutcomeDto { resolved: boolean; spotAtExpiry: number | null; valuePerUnit: number | null; pnlEstimate: number | null; basis: string | null; note: string }
export interface TradeRulesDto { targetPnl?: number | null; protectArmPnl?: number | null; giveBackPercent?: number | null; lossAlertPnl?: number | null; expiryReminderHours?: number[] | null }
export type DisplayStatus = "ACTIVE" | "TARGET_REACHED" | "REVIEW_REQUIRED" | "CLOSED";
/** Costs between the headline P&L and what closing now would net (INR, all >= 0). */
export interface PnlCostsDto { entrySpread: number | null; exitSpread: number | null; charges: number; total: number | null }
export interface PnlDto {
  /** Headline: an idea at mid vs mid at lock (≈ 0 when locked); an entered position at executable bid/ask vs its fills. */
  value: number | null;
  /** Mark-to-market at mid/LTP - indicative. */
  pnlMid?: number | null;
  /** Closing everything now at bid/ask, after round-trip charges - what the exit rules use. */
  pnlNetExecutable?: number | null;
  costs?: PnlCostsDto | null;
  kind: PnlKind | null;
  asOf: string | null;
  note: string;
  /** true = the market is closed and this is the last session's value, not a live one (older servers omit it). */
  atClose?: boolean;
}
/** Auto-pilot's own exit levels on a position it manages (server autoPilot.service). Null/absent: not auto-pilot's. */
export interface AutoPilotLevelsDto {
  rule: "PLAN" | "GAP_FADE" | "MIDDAY_MOMENTUM" | "INDICATOR";
  /** ₹ net P&L (after charges, lots still open) at which it books the profit. Null: no fixed target (gap fade). */
  targetNetPnl: number | null;
  /** ₹ net P&L (negative) at which it cuts the loss - includes the spread and charges paid to enter. Null for experiments. */
  stopNetPnl: number | null;
  /** Experiments: the underlying level that stops it out. */
  indexStop: number | null;
  /** Experiments: the time it's closed by, "15:15". */
  timeExit: string | null;
  /** The whole rule in one sentence. */
  detail: string;
}

export interface LockedTradeDto {
  id: string;
  /** Auto-pilot's own exit levels while it manages this open position - used instead of the plan's target/stop. */
  autoPilot?: AutoPilotLevelsDto | null;
  underlyingSymbol: string;
  strategy: StrategyType;
  expiry: string;
  nearestExpiry: string;
  lots: number;
  exitedLots: number;
  lotSize: number;
  legs: StrategyLegDto[];
  entryNetPerUnit: number;
  maxLoss: number | null;
  maxProfit: number | null;
  exitPlan: ExitPlanDto;
  invalidationLevels: { below: number | null; above: number | null } | null;
  tradeState: TradeState;
  monitorStatus: MonitorStatus;
  /** The card badge (older servers omit it - fall back with displayStatusOf). */
  displayStatus?: DisplayStatus;
  status: string;
  paused: boolean;
  snapshot: LockSnapshotDto | null;
  current: StoredEvaluationDto | null;
  pnl: PnlDto;
  realizedPnl: number | null;
  chargesEstimate: number | null;
  peakPnl: number;
  peakAt: string | null;
  troughPnl: number | null;
  troughAt: string | null;
  targetReachedAt: string | null;
  verification: "UNVERIFIED" | "BROKER_MATCHED" | "BROKER_MISMATCH" | string;
  verifiedAt: string | null;
  verificationNote: string | null;
  enteredAt: string | null;
  entryFills: FillDto[] | null;
  exits: ExitRecordDto[];
  outcome: string | null;
  expiryOutcome: ExpiryOutcomeDto | null;
  missedProfitEstimate: number | null;
  alertRules: TradeRulesDto | null;
  effectiveRules: { targetPnl: number; stopPnl: number; protectArmPnl: number; giveBackPercent: number; lossAlertPnl: number; expiryReminderHours: number[] };
  dataStale: boolean;
  lastQuoteAt: string | null;
  lockedAt: string;
  closedAt: string | null;
  closeReason: string | null;
  updatedAt: string;
  pendingAlerts: number;
  pendingSeverity: AlertSeverity | null;
  lockKind: LockKind;
  sourceStrategy: string | null;
  recommendation: RecommendationAction | string;
  /** Lots filled per leg when only part of the strategy filled; null = complete. */
  legLots?: number[] | null;
  legged?: boolean;
  rulesetVersion?: string | null;
  currentRulesetVersion?: string;
  settingsChangedSinceLock?: string[];
  rolledFrom?: string | null;
  rolledTo?: string | null;
}
export type LockedTradeFilter = "ALL" | "WATCHING" | "ACTIVE" | "HIGH" | "MEDIUM" | "LOW" | "PROFIT_TARGET" | "WEAKENING" | "INVALID" | "EXPIRY" | "STALE" | "PAUSED" | "OPEN_POSITIONS" | "CLOSED";
export type LockedTradeSort = "latest" | "pnl" | "risk" | "expiry" | "confidence" | "urgency";
export interface LockedTradeListDto {
  items: LockedTradeDto[];
  total: number;
  page: number;
  pageSize: number;
  monitor: { lastPassAt: string | null; durationMs: number | null; intervalMs: number };
  /** true = the API answered in the pre-locked-trades format (backend not deployed / migrated yet). */
  serverOutdated?: boolean;
}
export interface TradeAlertDto {
  id: string;
  tradeId: string;
  rule: string;
  severity: AlertSeverity;
  underlyingSymbol: string;
  strategy: string;
  title: string;
  message: string;
  previousState: string | null;
  newState: string | null;
  reasons: string[];
  values: Record<string, { original: number | string | null; current: number | string | null }>;
  strategyValue: number | null;
  pnl: number | null;
  pnlKind: "SIMULATED" | "ESTIMATED" | null;
  dataTimestamp: string | null;
  suggestedAction: string;
  createdAt: string;
  deliveredAt: string | null;
  readAt: string | null;
  acknowledgedAt: string | null;
  dismissedAt: string | null;
  snoozedUntil: string | null;
  recommendation: RecommendationAction | null;
  resolvedAt: string | null;
  tradeState: TradeState | null;
  lockKind: LockKind | null;
  link: string;
  /** false = an advisory read: list it and show it on the timeline, don't pop it up (older servers omit it). */
  popup?: boolean;
  /** Counts as a notification: a bought position's action alerts, a watchlist setup's important ones (older servers omit it). */
  notify?: boolean;
}
export interface TradeAlertListDto { items: TradeAlertDto[]; total: number; page: number; pageSize: number; unread: number }
export interface TradeAlertPrefsDto {
  autoPilotEnabled?: boolean;
  /** Options Radar "What to buy now" BUY / SELL messages on Telegram / webhook. */
  radarSignalAlerts?: boolean;
  autoPilotMaxPositions?: number;
  popupMinSeverity: AlertSeverity;
  cooldownMinutes: number;
  scoreDropPoints: number;
  protectArmFraction: number;
  giveBackPercent: number;
  adverseMovePercent: number;
  ivChangePercent: number;
  maxSpreadPercent: number;
  staleAfterSeconds: number;
  bigMovePercent: number;
  sensitivity: "LOW" | "MEDIUM" | "HIGH";
  confidenceDropPoints: number;
  maxAcceptableLoss: number | null;
  minRemainingRewardRisk: number;
  includeAlternatives: boolean;
  predictionPersistSeconds: number;
  channels: { popup: boolean; browser: boolean; telegramChatId?: string | null; webhookUrl?: string | null; externalMinSeverity?: AlertSeverity };
  legTargetPercent: number;
  legStopPercent: number;
  legStopPercentSold?: number;
  protectConfirmMinutes?: number;
  dailyLossLimit?: number | null;
  dailyProfitGoal?: number | null;
  trailPercentDebit?: number;
  trailPercentCredit?: number;
  dayTrailPercent?: number;
  expiryReminderHours: number[];
}
export interface TradeAlertPrefsResponse { prefs: TradeAlertPrefsDto; defaults: TradeAlertPrefsDto; riskLevel: RiskLevel; overrides: Partial<TradeAlertPrefsDto> }
export interface TradeEventDto { id: string; kind: string; fromStatus: string | null; toStatus: string | null; pnl: number | null; strategyValue: number | null; spot: number | null; data: unknown; createdAt: string }
export interface TradeComparisonDto {
  position?: { id: string; tradeState: TradeState; lots: number; exitedLots: number };
  original: { lockedAt: string; dataTimestamp: string | null; strategy: StrategyType; legs: StrategyLegDto[]; entryValuePerUnit: number; maxProfit: number | null; maxLoss: number | null; riskRewardRatio: number | null; score: number | null; confidenceLevel: ConfidenceLevel | null; expectedEdge: { netEdge: number; edgePerRisk: number } | null };
  originalNow: { evaluatedAt: string; valuePerUnit: number | null; pnl: number | null; pnlKind: "SIMULATED" | "ESTIMATED" | null; dataStale: boolean; monitorStatus: MonitorStatus; stillOffered: boolean; currentScoreSameStrategy: number | null; reasons: string[] };
  assumptions: Array<{ name: string; then: string | number | null; now: string | number | null; changed: boolean }>;
  alternative: null | {
    strategy: StrategyType;
    legs: StrategyLegDto[];
    expiry: string | null;
    kind: "DEBIT" | "CREDIT" | null;
    entryPerUnit: number | null;
    maxProfit: number | null;
    maxLoss: number | null;
    riskRewardRatio: number | null;
    estimatedCosts: number | null;
    score: number;
    status: string;
    radarStatus: string | null;
    confidenceLevel: ConfidenceLevel | null;
    expectedEdge: { netEdge: number; edgePerRisk: number } | null;
    entryTrigger: string | null;
    reason: string;
    invalidationConditions: string[];
    whyDifferent: string[];
    maxLossDelta?: number | null;
    riskNote?: string | null;
  };
  noAlternativeReason: string | null;
  /** What the current position can still lose (max loss of the open lots, less what is already lost). */
  currentRiskLeft?: number | null;
  combinedExposure?: { underlyingSymbol: string; otherPositions: number; nowDeltaNotional: number | null; afterSwitchDeltaNotional: number | null; limit: number; note: string };
  expiryComparison?: {
    current: { expiry: string; daysLeft: number | null; thetaPerDay: number | null; events: string[] };
    alternative: { expiry: string | null; daysLeft: number | null; thetaPerDay: number | null; events: string[] } | null;
    note: string;
  };
  note: string;
  crossAlternatives?: CrossAlternativeDto[];
  excludedAlternatives?: Array<{ symbol: string; label: string; reason: string }>;
  alternativesNote?: string | null;
  switching?: { exitCostCurrent: number; tradeState: TradeState; note: string };
}
export interface CrossAlternativeDto {
  symbol: string;
  strategy: StrategyType;
  label: string;
  lean: string;
  modelFit: number;
  confidenceLevel: ConfidenceLevel | null;
  prediction: { direction: string; directionConfidence: number } | null;
  maxLoss: number | null;
  maxProfit: number | null;
  riskRewardRatio: number | null;
  edgePerRisk: number | null;
  netEdge: number | null;
  roundTripCosts: number | null;
  entrySpreadCost: number;
  switchCost: number;
  edgeAfterSwitch: number | null;
  worstSpreadPercent: number | null;
  /** Its max loss minus what your position can still lose (+ = more risk). */
  maxLossDelta?: number | null;
  expiry: string | null;
  why: string[];
  uncertainties: string[];
  link: string;
}
export interface EquitySetupDto {
  strategy: "CASH_EQUITY_LONG" | "CASH_EQUITY_SHORT";
  status: string;
  reason: string;
  entryTrigger: string | null;
  entryPrice: number | null;
  stopLoss: number | null;
  target1: number | null;
  target2: number | null;
  riskPerShare: number | null;
  riskReward: number | null;
  shares: number;
  capitalRequired: number | null;
  maxLoss: number | null;
  invalidation: string | null;
  keyRisks: string[];
  /** 63-day return minus Nifty's, in percentage points (swing rules). */
  relativeStrength?: number | null;
  /** Estimated delivery round-trip charges for the sized position, in ₹. */
  estimatedCharges?: number | null;
  /** Swing-rule checks: market filter, uptrend structure, strength vs Nifty. ok null = unknown. */
  checks?: EquitySetupCheckDto[];
  /** Set when the latest session was a gap & go (gap 3%+ on 2.5x volume that held). */
  gapAndGo?: { gapPercent: number; volumeMultiple: number; dayLow: number } | null;
}
export interface EquitySetupCheckDto {
  rule: string;
  ok: boolean | null;
  detail: string;
}
export type OutcomeSession = "OPEN" | "MORNING" | "MIDDAY" | "CLOSE" | "OFF";
export type OutcomeVerdict = "OPEN" | "NEAR_PEAK" | "PROFIT" | "GAVE_BACK" | "WAS_UP" | "LOSS" | "NO_FINAL";
export interface OutcomeGroupStatsDto { count: number; wins: number; winRate: number | null; total: number; avg: number | null }
export interface OutcomeTimingDto {
  /** Entry for a position, lock for a watched setup. */
  startedAt: string;
  endedAt: string | null;
  heldMinutes: number;
  toPeakMinutes: number | null;
  toTargetMinutes: number | null;
  /** How long after the best value it was closed. */
  afterPeakMinutes: number | null;
  /** First profit-target alert -> close. */
  alertToExitMinutes: number | null;
  session: OutcomeSession;
}
export interface TradeOutcomeItemDto {
  id: string; underlyingSymbol: string; strategy: string; lockKind?: LockKind; sourceStrategy?: string | null; tradeState: TradeState; monitorStatus: MonitorStatus; lots?: number;
  lockedAt: string; enteredAt?: string | null; closedAt: string | null; outcome: string | null; peakPnl: number; peakAt: string | null; troughPnl: number | null; troughAt: string | null; targetReachedAt: string | null;
  firstTargetAlert: { at: string; pnl: number | null; deliveredAt: string | null } | null; final: { value: number | null; kind: string }; missedProfitEstimate: number | null;
  /** Older servers omit the timing fields. */
  timing?: OutcomeTimingDto; capturePercent?: number | null; verdict?: { code: OutcomeVerdict; label: string }; open?: boolean;
}
export interface TradeOutcomesDto {
  items: TradeOutcomeItemDto[];
  record?: OutcomeGroupStatsDto & { avgWin: number | null; avgLoss: number | null; profitFactor: number | null; best: number | null; worst: number | null; avgHeldMinutes: number | null; avgToPeakMinutes: number | null; avgCapturePercent: number | null; avgAfterPeakMinutes: number | null; avgAlertToExitMinutes: number | null };
  ideaRecord?: { count: number; finished: number; reachedTarget: number; targetRate: number | null; avgToTargetMinutes: number | null; avgToPeakMinutes: number | null; winRate: number | null; avgFinal: number | null };
  bySession?: Array<{ key: OutcomeSession; label: string; positions: OutcomeGroupStatsDto; ideas: { count: number; reachedTarget: number } }>;
  byHold?: Array<OutcomeGroupStatsDto & { key: string; label: string }>;
  byStrategy?: Array<{ strategy: string; positions: OutcomeGroupStatsDto; ideas: { count: number; reachedTarget: number } }>;
  verdicts?: Array<{ code: OutcomeVerdict; label: string; count: number }>;
  insights?: string[];
  sampleNote?: string | null;
  trackedIdeas: { label: string; count: number; reachedTarget: number; avgPeakSimulated: number | null; avgMissedProfitEstimate: number | null };
  actualTrades: { label: string; count: number; realizedTotal: number; wins: number; losses: number };
  alertEffectiveness: { label: string; targetAlerts: number; avgPnlAtTargetAlert: number | null; avgFinalAfterTargetAlert: number | null };
}
export interface WatchViewDto {
  at: string;
  spot: number | null;
  setup: { strategy: string; label: string; status: string; score: number; grade: string | null } | null;
  prediction: { direction: string; directionConfidence: number } | null;
}
export interface WatchlistItemDto {
  id: string;
  underlyingSymbol: string;
  strategy: StrategyType | null;
  createdAt: string;
  /** legs / entryPerUnit / maxLoss: the live setup, so it can be bought from the watchlist (older servers omit them). */
  radar: { strategy: StrategyType; strategyLabel: string; status: string; score: number; lastRecalculated: string; grade?: string | null; legs?: StrategyLegDto[]; entryPerUnit?: number | null; maxLoss?: number | null } | null;
  note: string | null;
  dataStatus: string | null;
  then?: WatchViewDto | null;
  now?: WatchViewDto;
  changes?: string[];
  newSetup?: boolean;
  /** AUTO_PILOT: auto-pilot added it and buys it when it turns READY (and takes it off again); USER: the user's own. */
  addedBy?: "AUTO_PILOT" | "USER";
  autoPilotReason?: string | null;
}
export interface OpportunityGradeDto {
  level: ConfidenceLevel;
  points: number;
  factors: Array<{ key: string; name: string; level: ConfidenceLevel; detail: string }>;
  cap: string | null;
  summary: string;
}
interface TradeRef { id: string; underlyingSymbol: string; strategy: string; lockKind: LockKind; sourceStrategy: string | null }
export interface PnlDashboardDto {
  realized: { label: string; total: number; closedCount: number; wins: number; losses: number; items: Array<TradeRef & { closed: boolean; closedAt: string | null; realized: number; charges: number; lotsClosed: number; lots: number; exits: ExitRecordDto[] }>; closedWithoutPrices: Array<TradeRef & { closedAt: string | null }> };
  openEstimated: { label: string; total: number | null; unavailable: number; items: Array<TradeRef & { pnl: number | null; kind: PnlKind | null; asOf: string | null; note: string; peakPnl: number; givenBackFromPeak: number | null; verification: string }> };
  ideasSimulated: { label: string; total: number | null; items: Array<TradeRef & { pnl: number | null; asOf: string | null; peakPnl: number }> };
  missedProfit: {
    label: string;
    totalEstimate: number;
    items: Array<TradeRef & { tradeState: TradeState; peakPnl: number; peakAt: string | null; targetReachedAt: string | null; firstTargetAlertAt: string | null; finalValue: number | null; finalKind: string; missedEstimate: number | null }>;
    openGiveBack: Array<{ id: string; underlyingSymbol: string; strategy: string; peakPnl: number; pnl: number | null; givenBackFromPeak: number | null }>;
  };
  history: Array<{ id: string; at: string; kind: string; tradeId: string; underlyingSymbol: string | null; strategy: string | null; pnl: number | null }>;
}

/** GET /radar/history - every signal of the window, including the ones that came and went, with paper results. */
export type SignalState = "LIVE" | "ENDED";
export type SignalOutcome = "WIN" | "LOSS" | "FLAT" | "PENDING";
export interface SignalHistoryItemDto {
  id: string;
  symbol: string;
  strategy: StrategyType;
  strategyLabel: string;
  version: number;
  status: string;
  modelFit: number;
  firstSeenAt: string;
  lastSeenAt: string;
  liveMinutes: number;
  state: SignalState;
  endedAt: string | null;
  endReason: string | null;
  expiry: string;
  netPremium: number;
  maxLoss: number | null;
  maxProfit: number | null;
  probabilityOfProfit: number | null;
  outcome: SignalOutcome;
  /** Paper result: 1 lot held to expiry, before charges. */
  pnl: number | null;
  bestPnl: number | null;
  worstPnl: number | null;
  /** Why it ended (server signalHistory.pastCategory); null while live. Absent on older servers. */
  category?: PastCategory | null;
  /** The model's expected P&L after costs per lot when detected - an expectation, never a result. Null when not recorded. */
  expectedNetEdge?: number | null;
  /** The setup as detected - on the Past tab's pages (newer servers): legs with their prices, breakevens, reward ratio, spot, market read. */
  legs?: PastLegDto[];
  breakevens?: number[];
  riskRewardRatio?: number | null;
  spotAtDetection?: number | null;
  market?: { condition: string; sentiment: string } | null;
  eventName?: string | null;
}
export interface PastLegDto {
  action: "BUY" | "SELL";
  optionType: string;
  strike: number;
  expiry: string;
  /** Per-unit price when detected. */
  price: number | null;
  lotSize: number | null;
}
/** Why an ended setup left the radar. */
export type PastCategory = "COMPLETED" | "EXPIRED" | "INVALIDATED" | "REPLACED" | "NO_LONGER_SUITABLE";
export interface TrackRecordDto {
  settled: number;
  wins: number;
  losses: number;
  flat: number;
  winRatePercent: number | null;
  totalPnl: number;
  avgPnl: number | null;
  bestPnl: number | null;
  worstPnl: number | null;
  profitFactor: number | null;
  byStrategy: Array<{ strategy: StrategyType; strategyLabel: string; settled: number; winRatePercent: number | null; totalPnl: number; avgPnl: number | null }>;
  /** Settled directional setups split by how they fit each trader timeframe's signal when they appeared. */
  /** Settled directional setups split by how they fit each entry trigger when they appeared. */
  byTimeframe?: Array<{ key: string; label: string; traderTypes: string[]; agrees: FitStatsDto; against: FitStatsDto }>;
  /** Settled directional setups split by what each trader type's timeframes said when they appeared. */
  byProfile?: Array<{ traderType: TraderType; label: string; buy: FitStatsDto; watch: FitStatsDto; avoid: FitStatsDto }>;
  basis: string;
}
export interface FitStatsDto {
  settled: number;
  winRatePercent: number | null;
  totalPnl: number;
  avgPnl: number | null;
}
export interface SignalHistoryDto {
  window: { from: string; to: string; days: number };
  totalSignals: number;
  signals: SignalHistoryItemDto[];
  /** Null on the Past tab's paged reads (newer servers count and page those in the database). */
  trackRecord: TrackRecordDto | null;
  /** Past tab pages (newer servers): ended setups per stock and per strategy, for its dropdowns. */
  symbolCounts?: Record<string, number>;
  strategyCounts?: Record<string, number>;
  /** Setups matching every filter, before paging (newer servers). */
  total?: number;
  page?: number | null;
  pageSize?: number | null;
  /** Ended setups per category within the stock and date filters. */
  categoryCounts?: Record<PastCategory, number>;
  /** Set when the server's read hit its row cap: only setups first seen from this instant on are included. */
  partialFrom?: string | null;
}

/** One underlying the radar scans - a row in the stock picker. */
export interface RadarUniverseItemDto {
  instrumentKey: string;
  symbol: string;
  name: string;
  kind: "INDEX" | "STOCK";
}

/** The viewer's own radar stock selection (server RadarStockSelection). CUSTOM with no keys shows nothing. */
export interface RadarSelectionDto {
  mode: "ALL" | "CUSTOM";
  instrumentKeys: string[];
  symbols: string[];
  updatedAt: string | null;
}

export interface EodLegDto {
  action: string;
  optionType: string;
  strike: number | null;
  expiry: string | null;
  /** Per-unit price at entry / at the day's last exit (null while open). */
  entryPrice: number | null;
  exitPrice: number | null;
}

/** One trade in the end-of-day report (server endOfDayReport.ts). Realized and unrealized are never both set. */
export interface EodTradeRowDto {
  tradeId: string;
  underlyingSymbol: string;
  strategy: string;
  state: "OPEN" | "CLOSED";
  realizedNet: number | null;
  unrealizedPnl: number | null;
  exitReason: string | null;
  lockKind?: string;
  source?: string | null;
  expiry?: string | null;
  enteredAt?: string | null;
  exitedAt?: string | null;
  holdMinutes?: number | null;
  lots?: number;
  lotSize?: number;
  quantity?: number;
  entryType?: "DEBIT" | "CREDIT" | null;
  /** Premium paid (DEBIT) or received (CREDIT), all lots. */
  premium?: number | null;
  /** Capital the trade tied up (margin at lock, else premium paid / max loss). */
  capitalUsed?: number | null;
  maxLoss?: number | null;
  maxProfit?: number | null;
  grossPnl?: number | null;
  charges?: number | null;
  /** Net P&L as % of capital used. */
  returnPercent?: number | null;
  peakPnl?: number | null;
  troughPnl?: number | null;
  spotAtEntry?: number | null;
  entryReason?: string | null;
  score?: number | null;
  confidence?: string | null;
  legs?: EodLegDto[];
}

export interface EodBreakdownDto {
  key: string;
  trades: number;
  wins: number;
  netPnl: number;
}

export interface EodPerformanceDto {
  entries: number;
  capitalUsed: number;
  grossPnl: number;
  charges: number;
  netPnl: number;
  returnOnCapitalPercent: number | null;
  winRatePercent: number | null;
  averageWin: number | null;
  averageLoss: number | null;
  profitFactor: number | null;
  averageHoldMinutes: number | null;
  best: { underlyingSymbol: string; strategy: string; netPnl: number } | null;
  worst: { underlyingSymbol: string; strategy: string; netPnl: number } | null;
  byStrategy: EodBreakdownDto[];
  bySymbol: EodBreakdownDto[];
}

/**
 * The end-of-day report the scheduled job sends to Telegram, built on demand. Realized P&L (closed trades) is
 * never mixed with unrealized (open positions); a paper or un-reconciled run is always `provisional`.
 */
/** One IST day's realized results - a calendar cell and a period report's day-by-day line. */
export interface EodDayDto {
  date: string;
  netPnl: number;
  grossPnl: number;
  charges: number;
  closedTrades: number;
  wins: number;
  losses: number;
  /** Trades bought that day. */
  entries: number;
}

export interface ReportCalendarDto {
  /** yyyy-mm (IST). */
  month: string;
  days: EodDayDto[];
  totals: { netPnl: number; grossPnl: number; charges: number; closedTrades: number; wins: number; losses: number; entries: number; tradingDays: number; greenDays: number; redDays: number };
}

/** Which report: one day (default today), a from..to period, or everything. */
export type EodReportQuery = { date: string } | { from: string; to: string } | { all: true };

export interface EndOfDayReportDto {
  /** The report's day - for a period, its last day. */
  date: string;
  /** Days covered, inclusive (from = to for one day). Absent from older servers. */
  period?: { from: string; to: string; days: number };
  daily?: EodDayDto[];
  generatedAt?: string;
  account: { userId: string; traderType: string | null; riskLevel: string | null; name?: string | null; email?: string | null; accountCapital?: number | null; autoPilot?: boolean };
  executionMode: "BACKTEST" | "PAPER" | "LIVE";
  provisional: boolean;
  executiveSummary: {
    realizedNetPnl: number;
    closedTrades: number;
    wins: number;
    losses: number;
    unrealizedPnl: number | null;
    openPositions: number;
    recommendations: number;
    actionable: number;
    actedUpon: number;
    riskUtilizationPercent: number | null;
    remainingLossAllowance: number | null;
  };
  ledger: EodTradeRowDto[];
  openPositions: EodTradeRowDto[];
  /** Absent from servers older than the detailed report. */
  performance?: EodPerformanceDto;
  missedOpportunities: number;
  health: { brokerReconciled: boolean; feedIssues: string[]; openUnavailable: number };
  caveats: string[];
}

export interface EndOfDayReportResponse {
  report: EndOfDayReportDto;
  /** The same report as ready-to-send Markdown. */
  markdown: string;
}

