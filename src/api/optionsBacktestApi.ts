import { baseApi } from "./baseApi";

/**
 * The options walk-forward backtest that already exists on the backend (admin endpoints /admin/backtest and
 * /admin/backtest/validate). Read-only: running it changes nothing in the options engine.
 * P&L figures are % of the underlying's price per trade, after costs, on MODELLED option premiums.
 */

export interface OptionsBacktestStats {
  decisions: number; calls: number; abstentions: number; directionHitRate: number | null; expectedRangeHitRate: number | null;
  trades: number; winRate: number | null; totalPnlPercent: number; avgPnlPercent: number | null; maxDrawdownPercent: number;
  tailLossPercent: number | null; brierScore: number | null; lowSample: boolean; grossPnlPercent: number; costsPercent: number;
  expectancyPercent: number | null; avgWinPercent: number | null; avgLossPercent: number | null; profitFactor: number | null;
  sharpe: number | null; sortino: number | null; maxConsecutiveLosses: number; avgHoldingDays: number | null; tStat: number | null;
}
export type EdgeVerdict = "EDGE" | "NO_EDGE" | "INCONCLUSIVE";

export interface OptionsSymbolBacktestDto {
  symbol: string;
  bars: number;
  windows: Array<{ trainFrom: string; trainTo: string; testFrom: string; testTo: string; chosenParams: Record<string, number>; trainHitRate: number | null; validationHitRate: number | null; testHitRate?: number | null }>;
  outOfSample: OptionsBacktestStats;
  byStrategy: Record<string, OptionsBacktestStats>;
  byRegime: Record<string, OptionsBacktestStats>;
  calibration: Array<{ from: number; to: number; decisions: number; predictedUp: number | null; realizedUp: number | null }>;
  baselines: Array<{ name: string; stats: OptionsBacktestStats }>;
  overfitting: string[];
  verdict: { verdict: EdgeVerdict; reasons: string[] };
  assumptions: string[];
  warnings: string[];
}

export interface OptionsValidationDto {
  symbols: Array<{ symbol: string; bars: number; verdict: EdgeVerdict; expectancyPercent: number | null; trades: number; warnings: string[] }>;
  strategies: Array<{ strategy: string; pooled: OptionsBacktestStats; symbolsTested: number; symbolsPositive: number; flags: string[]; verdict: EdgeVerdict; reasons: string[] }>;
  untested: string[];
  recommendations: string[];
  assumptions: string[];
  inactiveSymbolsIncluded: string[];
  pricingCheck: { samples: number; overall: { samples: number; medianAbsErrorPercent: number | null; meanBiasPercent: number | null; medianQuotedSpreadPercent: number | null } };
}

export interface RealPriceGroupDto {
  real: OptionsBacktestStats;
  modelled: OptionsBacktestStats;
  verdict: { verdict: EdgeVerdict; reasons: string[] };
  modelError: { trades: number; meanBiasPercent: number | null; meanAbsErrorPercent: number | null };
}
export interface RealPriceBacktestDto {
  horizonDays: number;
  coverage: { underlyingsWithQuotes: number; recordedDays: number; firstDay: string | null; lastDay: string | null; decisions: number; trades: number; skipped: Record<string, number>; quoteSources?: { optionHistory: number; rebuilt: number } };
  overall: RealPriceGroupDto;
  byStrategy: Record<string, RealPriceGroupDto>;
  assumptions: string[];
  sampleTrades: Array<{
    symbol: string; date: string; exitDate: string; strategy: string; direction: string; spot: number; exitSpot: number; pnlPercent: number; modelledPnlPercent: number | null;
    netPerUnit: number; legs: Array<{ action: "BUY" | "SELL"; optionType: "CE" | "PE"; strike: number; expiry: string; entry: number; exit: number; exitSource: "QUOTE" | "INTRINSIC" }>;
  }>;
}

export interface RealCloseBuildDto {
  built: Array<{ day: string; source: "DB" | "ARCHIVE"; quotes: number; underlyings: number; fromSpotSnapshot: number; droppedNoSpot: number }>;
  stats: { rows: number; days: number; firstDay: string | null; lastDay: string | null };
}

export const optionsBacktestApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    runOptionsBacktest: builder.mutation<OptionsSymbolBacktestDto, { symbol: string; horizonDays?: number }>({
      query: (body) => ({ url: "/admin/backtest", method: "POST", body }),
    }),
    runRealPriceOptionsBacktest: builder.mutation<RealPriceBacktestDto, { symbols?: string[]; horizonDays?: number }>({
      query: (body) => ({ url: "/admin/options-backtest/real", method: "POST", body }),
    }),
    buildRealCloseQuotes: builder.mutation<RealCloseBuildDto, void>({
      query: () => ({ url: "/admin/options-backtest/real/build", method: "POST" }),
    }),
    validateOptionsStrategies: builder.mutation<OptionsValidationDto, { symbols?: string[]; horizonDays?: number }>({
      query: (body) => ({ url: "/admin/backtest/validate", method: "POST", body }),
    }),
  }),
});

export const { useRunOptionsBacktestMutation, useValidateOptionsStrategiesMutation, useRunRealPriceOptionsBacktestMutation, useBuildRealCloseQuotesMutation } = optionsBacktestApi;
