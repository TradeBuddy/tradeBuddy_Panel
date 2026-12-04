import { baseApi } from "./baseApi";
import type {
  ChatMessage,
  ChatOpportunityResponse,
  ExplainOpportunityResponse,
  OpportunityResponseDto,
  StrategyType,
  UserPreferences,
} from "./types";

export interface ExplainOpportunityInput {
  symbol: string;
  strategy: StrategyType;
  question?: string;
}

export interface ChatOpportunityInput {
  symbol: string;
  strategy?: StrategyType;
  message: string;
  history?: ChatMessage[];
}

export const opportunityApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getOpportunity: builder.query<OpportunityResponseDto, string>({
      query: (symbol) => `/opportunities/${encodeURIComponent(symbol)}`,
      providesTags: ["Opportunities"],
    }),
    getPreferences: builder.query<UserPreferences, void>({
      query: () => "/auth/preferences",
      providesTags: ["Preferences"],
    }),
    updatePreferences: builder.mutation<UserPreferences, UserPreferences>({
      query: (body) => ({ url: "/auth/preferences", method: "PATCH", body }),
      invalidatesTags: ["Preferences", "Opportunities"],
    }),
    // QuantPilot.AI explanation - re-evaluates the live opportunity on the
    // backend rather than trusting anything cached here, so it always
    // explains the current numbers on screen.
    explainOpportunity: builder.mutation<ExplainOpportunityResponse, ExplainOpportunityInput>({
      query: ({ symbol, strategy, question }) => ({
        url: `/opportunities/${encodeURIComponent(symbol)}/explain`,
        method: "POST",
        body: { strategy, question },
      }),
    }),
    // QuantPilot.AI conversational follow-up - stateless on the server, so
    // the caller resends prior turns as `history` on every call.
    chatAboutOpportunity: builder.mutation<ChatOpportunityResponse, ChatOpportunityInput>({
      query: (body) => ({ url: "/opportunities/chat", method: "POST", body }),
    }),
  }),
});

export const {
  useGetOpportunityQuery,
  useGetPreferencesQuery,
  useUpdatePreferencesMutation,
  useExplainOpportunityMutation,
  useChatAboutOpportunityMutation,
} = opportunityApi;
