import { baseApi } from "./baseApi";
import type { BrokerConnectionDto, CentralSlotDto, LiveDataStatusDto, LoginUrlResponseDto, UpstoxAppStatusDto, UpstoxAutoLoginStatusDto } from "./types";

export const connectionApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getLoginUrl: builder.query<LoginUrlResponseDto, void>({
      query: () => "/connection/login-url",
    }),
    getConnectionStatus: builder.query<BrokerConnectionDto, void>({
      query: () => "/connection/status",
      providesTags: ["Connection"],
    }),
    getLiveDataStatus: builder.query<LiveDataStatusDto, void>({
      query: () => "/connection/live-status",
      providesTags: ["Connection"],
    }),
    // The three central Upstox accounts (admin only).
    getCentralAccounts: builder.query<CentralSlotDto[], void>({
      query: () => "/connection/central",
      providesTags: ["Connection"],
    }),
    getCentralLoginUrl: builder.query<LoginUrlResponseDto, number>({
      query: (slot) => `/connection/central/${slot}/login-url`,
    }),
    disconnectCentralAccount: builder.mutation<CentralSlotDto[], number>({
      query: (slot) => ({ url: `/connection/central/${slot}`, method: "DELETE" }),
      invalidatesTags: ["Connection"],
    }),
    saveCentralApp: builder.mutation<CentralSlotDto[], { slot: number; apiKey: string; apiSecret: string }>({
      query: ({ slot, ...body }) => ({ url: `/connection/central/${slot}/app`, method: "PUT", body }),
      invalidatesTags: ["Connection"],
    }),
    removeCentralApp: builder.mutation<CentralSlotDto[], number>({
      query: (slot) => ({ url: `/connection/central/${slot}/app`, method: "DELETE" }),
      invalidatesTags: ["Connection"],
    }),
    disconnect: builder.mutation<null, void>({
      query: () => ({ url: "/connection", method: "DELETE" }),
      invalidatesTags: ["Connection"],
    }),
    getUpstoxApp: builder.query<UpstoxAppStatusDto, void>({
      query: () => "/connection/upstox/app",
      providesTags: ["UpstoxApp"],
    }),
    saveUpstoxApp: builder.mutation<UpstoxAppStatusDto, { apiKey: string; apiSecret: string }>({
      query: (body) => ({ url: "/connection/upstox/app", method: "PUT", body }),
      invalidatesTags: ["UpstoxApp"],
    }),
    removeUpstoxApp: builder.mutation<UpstoxAppStatusDto, void>({
      query: () => ({ url: "/connection/upstox/app", method: "DELETE" }),
      invalidatesTags: ["UpstoxApp"],
    }),
    getUpstoxAutoLogin: builder.query<UpstoxAutoLoginStatusDto, void>({
      query: () => "/connection/upstox/auto-login",
      providesTags: ["AutoLogin"],
    }),
    saveUpstoxAutoLogin: builder.mutation<UpstoxAutoLoginStatusDto, { mobile: string; pin: string }>({
      query: (body) => ({ url: "/connection/upstox/auto-login", method: "PUT", body }),
      invalidatesTags: ["AutoLogin"],
    }),
    setUpstoxAutoLoginEnabled: builder.mutation<UpstoxAutoLoginStatusDto, { enabled: boolean }>({
      query: (body) => ({ url: "/connection/upstox/auto-login", method: "PATCH", body }),
      invalidatesTags: ["AutoLogin"],
    }),
    createUpstoxAutoLoginTelegramLink: builder.mutation<UpstoxAutoLoginStatusDto, void>({
      query: () => ({ url: "/connection/upstox/auto-login/telegram-link", method: "POST" }),
      invalidatesTags: ["AutoLogin"],
    }),
  }),
});

export const {
  useLazyGetLoginUrlQuery,
  useGetConnectionStatusQuery,
  useGetLiveDataStatusQuery,
  useGetCentralAccountsQuery,
  useLazyGetCentralLoginUrlQuery,
  useDisconnectCentralAccountMutation,
  useSaveCentralAppMutation,
  useRemoveCentralAppMutation,
  useDisconnectMutation,
  useGetUpstoxAppQuery,
  useSaveUpstoxAppMutation,
  useRemoveUpstoxAppMutation,
  useGetUpstoxAutoLoginQuery,
  useSaveUpstoxAutoLoginMutation,
  useSetUpstoxAutoLoginEnabledMutation,
  useCreateUpstoxAutoLoginTelegramLinkMutation,
} = connectionApi;
