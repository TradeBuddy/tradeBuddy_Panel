import { baseApi } from "./baseApi";
import type {
  LockedTradeDto,
  LockedTradeFilter,
  LockedTradeListDto,
  LockedTradeSort,
  PnlDashboardDto,
  EndOfDayReportResponse,
  EodReportQuery,
  ReportCalendarDto,
  EntryPreviewDto,
  ExitPreviewDto,
  StrategyType,
  TradeAlertDto,
  TradeComparisonDto,
  TradeEventDto,
  TradeOutcomesDto,
  TradeRulesDto,
} from "./types";

export interface LockTradeInput {
  symbol: string;
  /** Required unless kind is STOCK. */
  strategy?: StrategyType;
  /** STRATEGY (default) = the whole setup, LEG = one option leg (legIndex), STOCK = the cash-equity setup. */
  kind?: "STRATEGY" | "LEG" | "STOCK";
  legIndex?: number;
  lots?: number;
  /** What the user saw - refused with ENTRY_MOVED if the entry has moved >25% (unless confirmEntryMoved); >5% is noted on the lock. */
  expectedEntryPerUnit?: number;
  /** The contracts shown - refused with SETUP_CHANGED if the engine now picks different ones (unless confirmChangedContracts). */
  expectedLegs?: LockLegIdentity[];
  /** true = "I already placed it" (lock + entered in one step). */
  entered?: boolean;
  /** With `entered`: the price you got on each leg - without them, the current market entry is recorded. */
  fills?: FillInput[];
  /** With `entered`: record it even though it needs more than the capital in the profile. */
  confirmOverCapital?: boolean;
  /** Lock the engine's current contracts even though they differ from the ones shown. */
  confirmChangedContracts?: boolean;
  /** Lock at the current entry even though it moved >25% since viewing. */
  confirmEntryMoved?: boolean;
}

export interface LockLegIdentity { action: "BUY" | "SELL"; optionType: "CE" | "PE" | "EQ"; strike: number; expiry: string }

/** `error.details` on a 409 from a lock: what changed, and which flag to resend with to accept it. */
export type LockConflictDetails =
  | { reason: "SETUP_CHANGED"; viewedLegs: LockLegIdentity[]; currentLegs: LockLegIdentity[]; currentEntryPerUnit: number; currentScore: number; retryWith: "confirmChangedContracts" }
  | { reason: "ENTRY_MOVED"; viewedEntryPerUnit: number; currentEntryPerUnit: number; movePercent: number; retryWith: "confirmEntryMoved" };

export function lockConflictOf(error: unknown): LockConflictDetails | null {
  const details = (error as { status?: number; details?: { reason?: string } } | undefined)?.details;
  return details?.reason === "SETUP_CHANGED" || details?.reason === "ENTRY_MOVED" ? (details as LockConflictDetails) : null;
}

/** @deprecated use LockTradeInput */
export type OpenTradeInput = LockTradeInput;

/** A price the user actually got, per leg (index = position in the trade's legs). */
export interface FillInput {
  index: number;
  price: number;
  /** Lots actually filled on this leg (entry only), when only part of the strategy filled. */
  lots?: number;
}

/** Recording an entry: your own fills, or without them LOCK = the lock-time prices, MARKET (default) = today's executable prices. */
export interface EnterTradeArgs {
  id: string;
  lots?: number;
  fills?: FillInput[];
  priceSource?: "LOCK" | "MARKET";
  /** Record it even though it needs more than the capital in the profile. */
  confirmOverCapital?: boolean;
}

/** One shared list for everything that only needs "what is locked" (lock buttons, notice bar, summary). */
export const LOCKED_LOOKUP_ARGS = { filter: "ALL", pageSize: 100 } as const;

export interface LockedTradeQuery {
  filter?: LockedTradeFilter;
  sort?: LockedTradeSort;
  page?: number;
  pageSize?: number;
}

/**
 * The list as the UI can safely use it. An older backend answers GET /trades
 * with a plain array of legacy rows (no snapshot, status or P&L fields) -
 * that must never crash the app, so it becomes an empty list flagged
 * `serverOutdated`, and any row missing the fields the UI reads is dropped.
 */
export function normalizeLockedTradeList(response: unknown, pageSize = 25): LockedTradeListDto {
  const empty: LockedTradeListDto = { items: [], total: 0, page: 1, pageSize, monitor: { lastPassAt: null, durationMs: null, intervalMs: 15_000 } };
  if (Array.isArray(response)) return { ...empty, serverOutdated: true };
  if (!response || typeof response !== "object" || !Array.isArray((response as { items?: unknown }).items)) return { ...empty, serverOutdated: true };
  const list = response as LockedTradeListDto;
  const items = list.items.filter((item) => item && Array.isArray(item.legs) && typeof item.monitorStatus === "string" && item.pnl && typeof item.pnl === "object");
  return { ...empty, ...list, items, monitor: list.monitor ?? empty.monitor };
}

export const tradesApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getLockedTrades: builder.query<LockedTradeListDto, LockedTradeQuery>({
      query: ({ filter = "ALL", sort = "latest", page = 1, pageSize = 25 }) => ({ url: "/trades", params: { filter, sort, page, pageSize } }),
      transformResponse: (response: unknown, _meta, arg) => normalizeLockedTradeList(response, arg.pageSize ?? 25),
      providesTags: ["Trades"],
    }),
    getLockedTrade: builder.query<{ trade: LockedTradeDto; alerts: TradeAlertDto[]; missingControls?: string[] }, string>({
      query: (id) => `/trades/${encodeURIComponent(id)}`,
      providesTags: ["Trades", "TradeAlerts"],
    }),
    getTradeHistory: builder.query<{ items: TradeEventDto[]; total: number; page: number; pageSize: number }, { id: string; page?: number }>({
      query: ({ id, page = 1 }) => ({ url: `/trades/${encodeURIComponent(id)}/history`, params: { page, pageSize: 50 } }),
      providesTags: ["Trades"],
    }),
    getTradeComparison: builder.query<TradeComparisonDto, string>({
      query: (id) => `/trades/${encodeURIComponent(id)}/compare`,
      providesTags: ["Trades"],
    }),
    getTradeOutcomes: builder.query<TradeOutcomesDto, void>({
      query: () => "/trades/outcomes",
      providesTags: ["Trades"],
    }),
    getPnlDashboard: builder.query<PnlDashboardDto, void>({
      query: () => "/trades/pnl",
      providesTags: ["Trades"],
    }),
    /** Today's report when omitted; else one day, a from..to period or everything (EodReportQuery). */
    getEodReport: builder.query<EndOfDayReportResponse, EodReportQuery | void>({
      query: (q) => {
        if (!q) return "/trades/eod-report";
        const params = new URLSearchParams("all" in q ? { all: "1" } : "date" in q ? { date: q.date } : { from: q.from, to: q.to });
        return `/trades/eod-report?${params.toString()}`;
      },
      providesTags: ["Trades"],
    }),
    /** Each day's realized P&L in a month (yyyy-mm, IST) and the month's totals. */
    getEodCalendar: builder.query<ReportCalendarDto, string>({
      query: (month) => `/trades/eod-report/calendar?month=${encodeURIComponent(month)}`,
      providesTags: ["Trades"],
    }),
    lockTrade: builder.mutation<LockedTradeDto, LockTradeInput>({
      query: (body) => ({ url: "/trades/lock", method: "POST", body }),
      invalidatesTags: ["Trades", "Opportunities"],
    }),
    /** Legacy one-step "I took this trade" (lock + entered). */
    openTrade: builder.mutation<LockedTradeDto, LockTradeInput>({
      query: (body) => ({ url: "/trades", method: "POST", body }),
      invalidatesTags: ["Trades", "Opportunities"],
    }),
    pauseTrade: builder.mutation<LockedTradeDto, string>({
      query: (id) => ({ url: `/trades/${encodeURIComponent(id)}/pause`, method: "POST" }),
      invalidatesTags: ["Trades"],
    }),
    resumeTrade: builder.mutation<LockedTradeDto, string>({
      query: (id) => ({ url: `/trades/${encodeURIComponent(id)}/resume`, method: "POST" }),
      invalidatesTags: ["Trades"],
    }),
    enterTrade: builder.mutation<LockedTradeDto, EnterTradeArgs>({
      query: ({ id, ...body }) => ({ url: `/trades/${encodeURIComponent(id)}/enter`, method: "POST", body }),
      invalidatesTags: ["Trades"],
    }),
    exitTrade: builder.mutation<LockedTradeDto, { id: string; lots?: number; fills?: FillInput[]; reason?: string }>({
      query: ({ id, ...body }) => ({ url: `/trades/${encodeURIComponent(id)}/exit`, method: "POST", body }),
      invalidatesTags: ["Trades"],
    }),
    /** Nothing is saved - the numbers the dialog shows before you confirm. */
    previewExit: builder.mutation<ExitPreviewDto, { id: string; lots?: number; fills?: FillInput[] }>({
      query: ({ id, ...body }) => ({ url: `/trades/${encodeURIComponent(id)}/exit/preview`, method: "POST", body }),
    }),
    previewEnter: builder.mutation<EntryPreviewDto, EnterTradeArgs>({
      query: ({ id, ...body }) => ({ url: `/trades/${encodeURIComponent(id)}/enter/preview`, method: "POST", body }),
    }),
    archiveTrade: builder.mutation<LockedTradeDto, string | { id: string; reason?: string }>({
      query: (arg) => (typeof arg === "string" ? { url: `/trades/${encodeURIComponent(arg)}/archive`, method: "POST" } : { url: `/trades/${encodeURIComponent(arg.id)}/archive`, method: "POST", body: { reason: arg.reason } }),
      invalidatesTags: ["Trades"],
    }),
    /** Roll / replace: lock the engine's current setup for the same strategy and close (or release) this one - linked. */
    rollTrade: builder.mutation<{ from: LockedTradeDto; to: LockedTradeDto }, { id: string; entered?: boolean; fills?: FillInput[]; reason?: string; confirmOverCapital?: boolean }>({
      query: ({ id, ...body }) => ({ url: `/trades/${encodeURIComponent(id)}/roll`, method: "POST", body }),
      invalidatesTags: ["Trades"],
    }),
    /** A legged position: record more lots filled on one leg. */
    recordLegFill: builder.mutation<LockedTradeDto, { id: string; index: number; lots: number; price: number }>({
      query: ({ id, index, ...body }) => ({ url: `/trades/${encodeURIComponent(id)}/legs/${index}/fill`, method: "POST", body }),
      invalidatesTags: ["Trades"],
    }),
    reconcileTrade: builder.mutation<LockedTradeDto, string>({
      query: (id) => ({ url: `/trades/${encodeURIComponent(id)}/reconcile`, method: "POST" }),
      invalidatesTags: ["Trades"],
    }),
    updateTradeRules: builder.mutation<LockedTradeDto, { id: string; rules: TradeRulesDto }>({
      query: ({ id, rules }) => ({ url: `/trades/${encodeURIComponent(id)}/rules`, method: "PATCH", body: rules }),
      invalidatesTags: ["Trades"],
    }),
  }),
});

export const {
  useGetLockedTradesQuery,
  useGetLockedTradeQuery,
  useGetTradeHistoryQuery,
  useLazyGetTradeComparisonQuery,
  useGetTradeOutcomesQuery,
  useGetPnlDashboardQuery,
  useGetEodReportQuery,
  useGetEodCalendarQuery,
  useLockTradeMutation,
  useOpenTradeMutation,
  usePauseTradeMutation,
  useResumeTradeMutation,
  useEnterTradeMutation,
  useExitTradeMutation,
  useArchiveTradeMutation,
  useRollTradeMutation,
  useRecordLegFillMutation,
  usePreviewExitMutation,
  usePreviewEnterMutation,
  useReconcileTradeMutation,
  useUpdateTradeRulesMutation,
} = tradesApi;
