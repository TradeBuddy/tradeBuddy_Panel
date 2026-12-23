import { baseApi } from "./baseApi";

export interface AutoSignalDto {
  symbol: string;
  experiment: "MIDDAY_MOMENTUM" | "GAP_FADE" | "INDICATOR";
  label: string;
  action: "BUY_CALL" | "BUY_PUT" | "WAIT" | "BLOCKED";
  reason: string;
  spot: number | null;
  atmStrike: number | null;
  indexStop: number | null;
  plan: string;
  window: string;
  /** The exact contract to buy now (live BUY signals only; null when no fresh quote). */
  contract?: AutoSignalContractDto | null;
  /** Research record of this signal for this side (model prices). */
  evidence?: AutoSignalEvidenceDto;
  /** Today's view from the live premium: rupees for 1 lot at target / stop and a STRONG / OK / WEAK verdict. */
  today?: AutoSignalTodayDto;
  /** The index move from open / gap (%) or the indicator score - for the plain-language "why" in any language. */
  movePercent?: number;
  score?: number;
  /** Last IST time to buy (HH:MM); null = while shown. */
  validUntil?: string | null;
  /** When the Radar first showed this signal today, and the price then. */
  firstShown?: { at: string; premium: number };
  /** 1 = best live signal to buy now. */
  rank?: number;
}
export interface AutoSignalContractDto {
  label: string;
  strike: number;
  optionType: "CE" | "PE";
  expiry: string;
  premium: number;
  bid: number | null;
  ask: number | null;
  lotSize: number;
  costPerLot: number;
  targetPremium: number | null;
  stopPremium: number | null;
  quoteAt: string | null;
  instrumentKey: string;
  /** Broker-style name, e.g. "NIFTY 08 DEC 25850 PE". */
  tradingName: string;
  maxBuyPrice: number;
  trailFrom: number | null;
  /** Today is this index's own expiry day (the card warns not to buy today's expiring contract). */
  todayIsExpiry?: boolean;
}
export interface AutoSignalTodayDto { verdict: "STRONG" | "OK" | "WEAK"; headline: string; profitAtTarget: number | null; lossAtStop: number | null; rewardRisk: number | null; stopOptionPrice: number | null }
export interface AutoSignalEvidenceDto { confidence: "HIGH" | "MEDIUM"; trades: number; winPct: number; profitFactor: number; avgNetPerTrade: number; basis: string }
export interface AutoRecordDto { trades: number; winPct: number | null; net: number; profitFactor: number | null }
/** A signal the Radar showed today, followed with real option prices and its own exits (1 lot). */
export interface RadarTodaySignalDto {
  id: string;
  symbol: string;
  experiment: AutoSignalDto["experiment"];
  optionType: "CE" | "PE";
  contract: string;
  lotSize: number;
  shownAt: string;
  entryPremium: number;
  targetPremium: number | null;
  stopPremium: number | null;
  indexStop: number | null;
  verdict: "STRONG" | "OK" | "WEAK" | null;
  status: "OPEN" | "CLOSED";
  price: number | null;
  priceAt: string | null;
  pnl: number | null;
  action: "HOLD" | "EXITED";
  exitReason: string | null;
  exitAt: string | null;
  /** Until when this signal may still be bought (ISO); after it, "too late". */
  buyUntil: string;
  canStillBuy: boolean;
  maxBuyPrice: number;
}
export interface RadarSignalRecordDto {
  since: string | null;
  all: AutoRecordDto;
  last30Days: AutoRecordDto;
  today: AutoRecordDto;
  calls: AutoRecordDto;
  puts: AutoRecordDto;
  bySignal: Record<string, { calls: AutoRecordDto; puts: AutoRecordDto }>;
  byVerdict: Record<"STRONG" | "OK" | "WEAK", AutoRecordDto>;
  research: Record<string, Record<"CE" | "PE", AutoSignalEvidenceDto>>;
  /** Closed signals that lost in a row, newest first. */
  losingStreak: number;
}
export interface RadarPastSignalDto {
  id: string;
  tradeDate: string;
  shownAt: string;
  symbol: string;
  experiment: string;
  optionType: "CE" | "PE";
  contract: string;
  verdict: "STRONG" | "OK" | "WEAK" | null;
  entryPremium: number;
  exitPremium: number | null;
  exitAt: string | null;
  exitReason: string | null;
  netPnl: number | null;
}
export interface RadarDataStatusDto { ok: boolean; staleSymbols: string[]; message: string | null }
export interface RadarMoneyGuideDto { minCapital: number; worstFall: number; longestLosingRun: number; worstSingleLoss: number; winShare: string }
/** A setup (index or stock, options or futures) that turned Ready today. */
export interface TodayReadyDto {
  id: string; kind: "OPTION" | "FUTURE"; symbol: string; label: string; contract: string; lotSize: number; shownAt: string;
  /** Still Ready now. */
  ready: boolean;
  /** 1 lot taken when it was shown and closed now, after charges. Null = price not available. */
  pnl: number | null;
  target: number | null; stop: number | null; link: string | null;
  /** Futures: how it ended (outcome code), or ENTRY_PENDING while its entry price has not been reached. */
  result?: string | null;
}
export interface AutoSignalsDto {
  asOf: string;
  minutesIst: string;
  /** When the Radar next checks for a signal, in plain words. */
  nextChance: string;
  /** The same as data, so the panel can word it in any language. */
  nextCheck?: { kind: "CLOSED_TODAY"; day: string } | { kind: "BEFORE_OPEN" } | { kind: "GAP_NOW" } | { kind: "WATCHING"; trendAt: string | null } | { kind: "NEXT_DAY"; day: string };
  /** Whether the index prices are updating; when not, no signals and a warning. */
  dataStatus: RadarDataStatusDto;
  guide: RadarMoneyGuideDto;
  /** A big Indian news event during today's session (e.g. an RBI decision); the trend signal is off on such days. */
  eventToday: { name: string; at: string } | null;
  /** Signals from earlier days, newest first (up to 60). */
  pastSignals: RadarPastSignalDto[];
  signals: AutoSignalDto[];
  todaySignals: RadarTodaySignalDto[];
  /** Newest first; absent on older servers. */
  todayReady?: TodayReadyDto[];
  record: RadarSignalRecordDto;
}
import type { MultiTimeframeDto, PastCategory, RadarAlertDto, RadarSelectionDto, RadarSummaryDto, RadarUniverseItemDto, SignalHistoryDto, SignalOutcome, SignalState, TimeframeProfileDto } from "./types";

/** Past-opportunities query: the viewer's stocks (omitted = all), a category, a first-seen date range, sort and page. */
export interface PastOpportunitiesQuery {
  symbols?: string[];
  category?: PastCategory;
  from?: string;
  to?: string;
  days?: number;
  sort?: "NEWEST" | "OLDEST" | "SYMBOL";
  page: number;
  pageSize: 10 | 25 | 50 | 100;
  /** Search: a stock prefix or a strategy name. */
  q?: string;
  /** The Past tab's dropdowns: only these of the viewer's stocks, only this strategy. */
  only?: string[];
  strategy?: string;
  /** The viewer's Radar baseline (Configurations): model-fit floor, strategies within their risk, markets. */
  minFit?: number;
  strategies?: string[];
  markets?: string[];
}

/**
 * One call covering every tracked underlying (indices + all stocks) -
 * replaces RadarPage's old pattern of one useGetOpportunityQuery per
 * symbol (~50+ simultaneous requests, each polling independently).
 */
export const radarApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    /** The Auto-pilot's own live signals (same rules and exits) and its real closed-trade record. Read-only. */
    getAutoSignals: builder.query<AutoSignalsDto, void>({
      // baseApi already unwraps the {success, data} envelope - no transformResponse here (r.data was undefined).
      query: () => "/radar/auto-signals",
    }),
    getRadarTopOpportunities: builder.query<RadarSummaryDto, void>({
      query: () => "/radar/top-opportunities",
      // Personalized per user - refetch when their preferences (e.g. trader type) change.
      providesTags: ["Opportunities"],
    }),
    // PRD §30: persisted alert history, so AlertsPage has something to show
    // on load instead of only what arrives live over the websocket from
    // this point forward.
    getRadarAlerts: builder.query<RadarAlertDto[], { limit?: number } | void>({
      query: (args) => `/radar/alerts?limit=${args?.limit ?? 50}`,
      // The server lists the alerts for the viewer's Radar stocks - a new selection means a different list.
      providesTags: ["RadarAlerts"],
    }),
    // Signals of the last N days (with the ones that came and went) and their paper results - cached a minute on the server.
    getRadarHistory: builder.query<SignalHistoryDto, { days: number; state?: SignalState; outcome?: SignalOutcome; limit?: number }>({
      query: ({ days, state, outcome, limit = 100 }) => `/radar/history?${new URLSearchParams({ days: String(days), limit: String(limit), ...(state ? { state } : {}), ...(outcome ? { outcome } : {}) })}`,
    }),
    // Ended setups, filtered, sorted and paged on the server - history grows without bound, so it's never all sent.
    getPastOpportunities: builder.query<SignalHistoryDto, PastOpportunitiesQuery>({
      query: ({ symbols, category, from, to, days = 30, sort = "NEWEST", page, pageSize, minFit, strategies, markets, q, only, strategy }) => ({
        url: "/radar/history",
        params: {
          state: "ENDED",
          days,
          sort,
          page,
          pageSize,
          ...(symbols ? { symbols: symbols.join(",") } : {}),
          ...(category ? { category } : {}),
          ...(from ? { from } : {}),
          ...(to ? { to } : {}),
          ...(q ? { q } : {}),
          ...(only?.length ? { only: only.join(",") } : {}),
          ...(strategy ? { strategy } : {}),
          ...(minFit ? { minFit } : {}),
          ...(strategies ? { strategies: strategies.join(",") } : {}),
          ...(markets ? { markets: markets.join(",") } : {}),
        },
      }),
    }),
    // Every underlying the radar scans - the stock picker's list (cached on the server).
    getRadarUniverse: builder.query<RadarUniverseItemDto[], void>({
      query: () => "/radar/universe",
      keepUnusedDataFor: 600,
    }),
    // The viewer's own stock selection - per user, kept in the database.
    getRadarSelection: builder.query<RadarSelectionDto, void>({
      query: () => "/radar/selection",
      providesTags: ["RadarSelection"],
    }),
    saveRadarSelection: builder.mutation<RadarSelectionDto, Pick<RadarSelectionDto, "mode" | "instrumentKeys">>({
      query: (body) => ({ url: "/radar/selection", method: "PUT", body }),
      invalidatesTags: ["RadarAlerts"],
      // Show the new selection at once; roll back if the save fails.
      async onQueryStarted(body, { dispatch, queryFulfilled }) {
        const patch = dispatch(radarApi.util.updateQueryData("getRadarSelection", undefined, (draft) => Object.assign(draft, body)));
        try {
          const { data } = await queryFulfilled;
          dispatch(radarApi.util.updateQueryData("getRadarSelection", undefined, (draft) => Object.assign(draft, data)));
        } catch {
          patch.undo();
        }
      },
    }),
    // The viewer's trader-type read of one symbol (null: no trader type chosen). Tagged so a type change refetches.
    getTimeframes: builder.query<MultiTimeframeDto | null, string>({
      query: (symbol) => `/radar/timeframes/${encodeURIComponent(symbol)}`,
      providesTags: ["Opportunities"],
    }),
    // Server config that admins change rarely - kept half an hour instead of refetched on every visit.
    getTimeframeProfiles: builder.query<TimeframeProfileDto[], void>({
      query: () => "/radar/timeframes/profiles",
      keepUnusedDataFor: 1800,
    }),
  }),
});

export const {
  useGetAutoSignalsQuery,
  useGetRadarTopOpportunitiesQuery,
  useGetRadarAlertsQuery,
  useGetRadarHistoryQuery,
  useGetPastOpportunitiesQuery,
  useGetRadarUniverseQuery,
  useGetRadarSelectionQuery,
  useSaveRadarSelectionMutation,
  useGetTimeframesQuery,
  useGetTimeframeProfilesQuery,
} = radarApi;
