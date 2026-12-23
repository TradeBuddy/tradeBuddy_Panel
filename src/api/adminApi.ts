import type { WatchlistItemDto } from "./types";
import { baseApi } from "./baseApi";
import type { StrategyType } from "./types";

export interface MetricGroupDto {
  category: string;
  totalSetups: number;
  readySetups: number;
  closedTrades: number;
  wins: number;
  losses: number;
  winRatePercent: number;
  avgRealizedPnl: number;
  avgMfe: number;
  avgMae: number;
  profitFactor: number | null;
}

export interface PerformanceMetricsDto {
  overall: {
    totalSetupsGenerated: number;
    readySetupsCount: number;
    watchSetupsCount: number;
    emergingSetupsCount: number;
    pendingEvaluationCount: number;
    closedTradesCount: number;
    wins: number;
    losses: number;
    winRatePercent: number;
    totalRealizedPnl: number;
    avgRealizedPnl: number;
    avgMaxFavourableExcursion: number;
    avgMaxAdverseExcursion: number;
    profitFactor: number | null;
  };
  byStrategy: MetricGroupDto[];
  byRegime: MetricGroupDto[];
  byVixTier: MetricGroupDto[];
  byUnderlying: MetricGroupDto[];
  byExpiryDistance: MetricGroupDto[];
  computedAt: string;
}

// Every field here is optional - unset means "use the deterministic engine's
// own built-in default" (see scoring.service.ts). Only fields an admin has
// actually overridden get sent/stored.
export interface ScoringWeightsConfig {
  regimeClarityTrendingBreakout?: number;
  regimeClarityRangeHighLowVol?: number;
  regimeClarityUncertain?: number;
  liquidityMaxSpreadPoints?: number;
  liquiditySpreadMultiplier?: number;
  liquidityActivityVolumeWeight?: number;
  liquidityActivityOiWeight?: number;
  ivPositioningHighIvMultiplier?: number;
  ivPositioningLowIvMultiplier?: number;
  vixAdjustmentBase?: number;
  vixAdjustmentSlope?: number;
  expirySweetSpotPoints?: number;
  expiryMediumPoints?: number;
  expiryLowPoints?: number;
  riskRewardMultiplier?: number;
  eventPenaltyLow?: number;
  eventPenaltyMedium?: number;
  eventPenaltyHigh?: number;
  riskLevelAlignmentMatch?: number;
  riskLevelAlignmentClose?: number;
  riskLevelAlignmentFar?: number;
  oiStructureMaxPoints?: number;
  oiStructureMultiplier?: number;
  oiStructureNeutralPoints?: number;
  trendStrengthMaxPoints?: number;
  trendStrengthMultiplier?: number;
  trendStrengthNeutralPoints?: number;
  supportResistanceMaxPoints?: number;
  supportResistanceMultiplier?: number;
  supportResistanceNeutralPoints?: number;
  multiTimeframeAlignmentPoints?: number;
  multiTimeframeAlignmentNeutralPoints?: number;
  historicalPerformanceMaxPoints?: number;
  historicalPerformanceMinSampleSize?: number;
  historicalPerformanceMultiplier?: number;
  greeksAlignmentMaxPoints?: number;
  greeksDeltaWeight?: number;
  greeksDeltaScale?: number;
  greeksNeutralDeltaBand?: number;
  greeksThetaCreditScale?: number;
  greeksThetaDebitScale?: number;
}

export interface StrategyConfigDto {
  id: string;
  name: string;
  enabledStrategies: StrategyType[];
  minConfidenceReady: number;
  minConfidenceWatch: number;
  minVolume: number;
  maxBidAskSpreadPercent: number;
  minLiquidityScore: number;
  wingOffset: number;
  strangleOffset: number;
  innerWing: number;
  outerWing: number;
  butterflyWing: number;
  vixLowThreshold: number;
  vixHighThreshold: number;
  expirySweetSpotMinDays: number;
  expirySweetSpotMaxDays: number;
  /** PRD §28's "risk/reward thresholds" - a hard gate on candidate opportunities. null = no gate. */
  minRiskRewardRatio: number | null;
  scoringWeights: ScoringWeightsConfig | null;
  updatedAt: string;
}

// ---- Admin live user-management panel (CCTV) --------------------------------
export interface AdminPositionLite {
  symbol: string;
  strategy: string;
  tradeState: string;
  monitorStatus: string;
  atRisk: number;
}
export interface AdminUserCard {
  id: string;
  name: string | null;
  email: string;
  role: string;
  traderType: string | null;
  riskLevel: string;
  createdAt: string;
  active: boolean;
  lastSeenAt: string | null;
  /** maxPositions null = unlimited. */
  autoPilot: { enabled: boolean; maxPositions: number | null; managed: number };
  realizedPnl: number;
  unrealizedPnl: number | null;
  wins: number;
  losses: number;
  openPositions: number;
  invested: number;
  watchlistCount: number;
  topPositions: AdminPositionLite[];
  /** Sum of every trade in profit (realized + open, after charges). Optional: older servers don't send it. */
  grossProfit?: number;
  /** Sum of every trade in loss (negative). */
  grossLoss?: number;
  winningTrades?: number;
  losingTrades?: number;
  /** This user's best trades in profit, best first. */
  topWinners?: AdminTradeResult[];
}
export interface AdminTradeResult {
  symbol: string;
  strategy: string;
  pnl: number;
  /** Still (partly) open - not all of the P&L is booked. */
  open: boolean;
}
export interface AdminUsersOverview {
  users: AdminUserCard[];
  summary: {
    totalUsers: number;
    activeNow: number;
    autoPilotOn: number;
    totalOpenPositions: number;
    totalInvested: number;
    totalRealizedPnl: number;
    totalUnrealizedPnl: number;
    grossProfit?: number;
    grossLoss?: number;
    winningTrades?: number;
    losingTrades?: number;
    profitableUsers?: number;
    topWinners?: Array<AdminTradeResult & { userId: string; userName: string }>;
  };
  /** Period view: only trades entered at or after this time (null = all time). */
  since?: string | null;
  /** What the period view leaves out - always shown, so earlier results are never hidden silently. */
  excluded?: { trades: number; realizedPnl: number; unrealizedPnl: number } | null;
  asOf: string;
}
export interface AdminUserDetail extends AdminUserCard {
  pnl: unknown;
  positions: unknown;
  watchlist: Array<{ symbol: string; strategy: string; addedAt: string }>;
  /** The watchlist as the user sees it (live radar status, changes, who added it) - older servers omit it. */
  watchlistLive?: WatchlistItemDto[] | null;
  settings?: { preferredMarkets: string[]; accountCapital: number | null; maxRiskPerTradePercent: number; minConfidence: number; maxRisk: string };
  autoPilotDetail?: {
    enabled: boolean;
    horizonDays: number;
    /** Options shown Ready today are bought, whatever past tests say - older servers omit it. */
    buysReadyToday?: boolean;
    proven: { INDEX: string[]; STOCK: string[] };
    symbols: string[] | null;
    managedIds: string[];
    today: { realized: number; lossLimit: number | null };
    blocked: Array<{ key: string; until: string }>;
    experiments: Array<{ tradeId: string; name: string; symbol: string; optionType: string; stop: number }>;
    autoWatched: number;
  };
}

export interface SignalCheckDto {
  check: "PROVEN_EDGE" | "RISK_REWARD" | "COVERS_COSTS" | "TREND" | "RADAR_AND_INDICATORS" | "CONCENTRATION";
  pass: boolean;
  detail: string;
}
export interface SignalBoardDto {
  asOf: string;
  radarData: string;
  marketTrend: "UP" | "DOWN" | "FLAT" | null;
  checksOn: { provenEdge: boolean; trend: boolean; radarAndIndicators: boolean };
  traderType: string | null;
  horizonDays: number;
  provenStrategies: { INDEX: string[]; STOCK: string[] } | null;
  provenByTraderType: Array<{ traderType: string; horizonDays: number; INDEX: string[]; STOCK: string[] }>;
  verdictsStored: boolean;
  backtestRun: {
    running: { scopes: string[]; startedAt: string } | null;
    last: { saved: number; scopes: string[]; finishedAt: string; error?: string } | null;
  };
  symbols: Array<{
    symbol: string;
    price: number | null;
    trendToday: "UP" | "DOWN" | "FLAT" | null;
    indicators: { score: number; detail: string; components: Array<{ name: string; value: number; score: number }> } | null;
    prediction: { direction: string; probabilityUp: number; directionConfidence: number } | null;
    setups: Array<{
      strategy: string;
      leans: string;
      radarStatus: string;
      recommendationState: string | null;
      confidenceScore: number;
      maxLoss: number | null;
      maxProfit: number | null;
      radarReady: boolean;
      checks: SignalCheckDto[];
      autoPilotWouldBuy: boolean;
    }>;
    verdict: string;
  }>;
}

export const adminApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getLiveUsers: builder.query<AdminUsersOverview, string | null | void>({
      query: (since) => (since ? `/admin/users/live?since=${encodeURIComponent(since)}` : "/admin/users/live"),
    }),
    getUserDetail: builder.query<AdminUserDetail, string>({
      query: (id) => `/admin/users/${id}`,
    }),
    runStrategyBacktest: builder.mutation<{ started: boolean }, { scopes?: Array<"INDEX" | "STOCK"> } | void>({
      query: (body) => ({ url: "/admin/strategy-verdicts/run", method: "POST", body: body ?? {} }),
    }),
    getSignalBoard: builder.query<SignalBoardDto, { symbols?: string; traderType?: string } | void>({
      query: (args) => {
        const params = new URLSearchParams();
        if (args?.symbols) params.set("symbols", args.symbols);
        if (args?.traderType) params.set("traderType", args.traderType);
        const qs = params.toString();
        return qs ? `/admin/signals?${qs}` : "/admin/signals";
      },
    }),
    getPerformanceMetrics: builder.query<PerformanceMetricsDto, void>({
      query: () => "/admin/analytics/performance",
      providesTags: ["Analytics"],
    }),
    evaluatePendingSnapshots: builder.mutation<{ evaluated: number }, number | void>({
      query: (limit = 20) => ({ url: `/admin/snapshots/evaluate-batch?limit=${limit}`, method: "POST" }),
      invalidatesTags: ["Analytics"],
    }),
    getStrategyConfig: builder.query<StrategyConfigDto, void>({
      query: () => "/admin/config",
      providesTags: ["AdminConfig"],
    }),
    updateStrategyConfig: builder.mutation<StrategyConfigDto, Partial<StrategyConfigDto>>({
      query: (body) => ({ url: "/admin/config", method: "PUT", body }),
      invalidatesTags: ["AdminConfig", "Opportunities"],
    }),
    resetStrategyConfig: builder.mutation<StrategyConfigDto, void>({
      query: () => ({ url: "/admin/config/reset", method: "POST" }),
      invalidatesTags: ["AdminConfig", "Opportunities"],
    }),
  }),
});

export const {
  useGetLiveUsersQuery,
  useGetUserDetailQuery,
  useGetSignalBoardQuery,
  useRunStrategyBacktestMutation,
  useGetPerformanceMetricsQuery,
  useEvaluatePendingSnapshotsMutation,
  useGetStrategyConfigQuery,
  useUpdateStrategyConfigMutation,
  useResetStrategyConfigMutation,
} = adminApi;
