import { baseApi } from "./baseApi";
import type { AiReviewDto } from "./types";

/** OFF: setups aren't sent to the AI. SHOW: its verdict is only shown. DECIDE: it can also lower Ready to Watch / Avoid. */
export type AiMode = "OFF" | "SHOW" | "DECIDE";

export interface AiAdminDto {
  configured: boolean;
  /** ADMIN = saved here (encrypted); ENV = the server's .env file. */
  source: "ADMIN" | "ENV" | null;
  /** Last 4 characters - the key itself is never sent back. */
  keyHint: string | null;
  keyUnreadable: boolean;
  model: string;
  mode: AiMode;
  refreshMinutes: number;
  maxReviewsPerHour: number;
  updatedAt: string | null;
  reviewsLastHour: number;
  pausedUntil: string | null;
  lastError: { message: string; at: string } | null;
  recent: Array<{ id: string; market: string; underlying: string; strategy: string; side: string; ruleStatus: "READY" | "WATCH"; verdict: AiReviewDto["verdict"]; reason: string; applied: boolean; createdAt: string }>;
}
export interface AiSettingsInput { apiKey?: string; model?: string; mode?: AiMode; refreshMinutes?: number; maxReviewsPerHour?: number }

export const aiAdminApi = baseApi.injectEndpoints({
  endpoints: (builder) => {
    // Every change answers with the new view, so the page updates without another request.
    const store = async (_arg: unknown, { dispatch, queryFulfilled }: { dispatch: (action: never) => unknown; queryFulfilled: Promise<{ data: AiAdminDto }> }) => {
      const result = await queryFulfilled.catch(() => null);
      if (result) dispatch(aiAdminApi.util.upsertQueryData("getAiAdmin", undefined, result.data) as never);
    };
    return {
      getAiAdmin: builder.query<AiAdminDto, void>({ query: () => "/admin/ai" }),
      saveAiAdmin: builder.mutation<AiAdminDto, AiSettingsInput>({ query: (body) => ({ url: "/admin/ai", method: "PUT", body }), onQueryStarted: store }),
      removeAiKey: builder.mutation<AiAdminDto, void>({ query: () => ({ url: "/admin/ai/key", method: "DELETE" }), onQueryStarted: store }),
      testAi: builder.mutation<{ ok: boolean; ms: number }, void>({ query: () => ({ url: "/admin/ai/test", method: "POST" }) }),
    };
  },
});

export const { useGetAiAdminQuery, useSaveAiAdminMutation, useRemoveAiKeyMutation, useTestAiMutation } = aiAdminApi;
