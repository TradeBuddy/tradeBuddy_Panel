import { baseApi } from "./baseApi";
import type { TradeAlertDto, TradeAlertListDto, TradeAlertPrefsDto, TradeAlertPrefsResponse } from "./types";

export const tradeAlertsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getTradeAlerts: builder.query<TradeAlertListDto, { unreadOnly?: boolean; page?: number; pageSize?: number }>({
      query: ({ unreadOnly = false, page = 1, pageSize = 50 }) => ({ url: "/trade-alerts", params: { unreadOnly: String(unreadOnly), page, pageSize } }),
      providesTags: ["TradeAlerts"],
    }),
    markTradeAlertRead: builder.mutation<TradeAlertDto, string>({
      query: (id) => ({ url: `/trade-alerts/${encodeURIComponent(id)}/read`, method: "POST" }),
      invalidatesTags: ["TradeAlerts"],
    }),
    acknowledgeTradeAlert: builder.mutation<TradeAlertDto, string>({
      query: (id) => ({ url: `/trade-alerts/${encodeURIComponent(id)}/ack`, method: "POST" }),
      invalidatesTags: ["TradeAlerts", "Trades"],
    }),
    dismissTradeAlert: builder.mutation<TradeAlertDto, string>({
      query: (id) => ({ url: `/trade-alerts/${encodeURIComponent(id)}/dismiss`, method: "POST" }),
      invalidatesTags: ["TradeAlerts", "Trades"],
    }),
    snoozeTradeAlert: builder.mutation<TradeAlertDto, { id: string; minutes: number }>({
      query: ({ id, minutes }) => ({ url: `/trade-alerts/${encodeURIComponent(id)}/snooze`, method: "POST", body: { minutes } }),
      invalidatesTags: ["TradeAlerts"],
    }),
    markAllTradeAlertsRead: builder.mutation<{ updated: number }, void>({
      query: () => ({ url: "/trade-alerts/read-all", method: "POST" }),
      invalidatesTags: ["TradeAlerts"],
    }),
    getTradeAlertPrefs: builder.query<TradeAlertPrefsResponse, void>({
      query: () => "/trade-alerts/preferences",
      providesTags: ["Preferences"],
    }),
    updateTradeAlertPrefs: builder.mutation<TradeAlertPrefsResponse, Partial<TradeAlertPrefsDto> | { reset: true }>({
      query: (body) => ({ url: "/trade-alerts/preferences", method: "PUT", body }),
      invalidatesTags: ["Preferences"],
    }),
    /** A one-tap t.me link that connects this account's Telegram for alerts (unavailable without the bot's message loop). */
    createTelegramAlertLink: builder.mutation<{ available: boolean; url: string | null; expiresAt: string | null; botUsername: string | null }, void>({
      query: () => ({ url: "/trade-alerts/telegram-link", method: "POST" }),
      // baseApi already unwraps the {success, data} envelope - the result is the link itself.
      invalidatesTags: ["Preferences"],
    }),
    /** Sends a test message to the configured Telegram / webhook channels. */
    testTradeAlertChannels: builder.mutation<{ results: Array<{ alertId: string; channel: "TELEGRAM" | "WEBHOOK"; status: "SENT" | "FAILED"; attempts: number; error: string | null; delayMs: number }>; note: string }, void>({
      query: () => ({ url: "/trade-alerts/channels/test", method: "POST" }),
    }),
  }),
});

export const {
  useGetTradeAlertsQuery,
  useMarkTradeAlertReadMutation,
  useAcknowledgeTradeAlertMutation,
  useDismissTradeAlertMutation,
  useSnoozeTradeAlertMutation,
  useMarkAllTradeAlertsReadMutation,
  useGetTradeAlertPrefsQuery,
  useUpdateTradeAlertPrefsMutation,
  useTestTradeAlertChannelsMutation,
  useCreateTelegramAlertLinkMutation,
} = tradeAlertsApi;
