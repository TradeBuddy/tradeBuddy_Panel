import { baseApi } from "./baseApi";
import type { OnboardingStateDto, StrategyConfigDto } from "./types";

export const onboardingApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getOnboardingState: builder.query<OnboardingStateDto, void>({
      query: () => "/onboarding/status",
      providesTags: ["Onboarding"],
    }),
    getOnboardingStrategies: builder.query<StrategyConfigDto[], void>({
      query: () => "/onboarding/strategies",
    }),
    startOnboarding: builder.mutation<OnboardingStateDto, void>({
      query: () => ({ url: "/onboarding/start", method: "POST" }),
      invalidatesTags: ["Onboarding"],
    }),
    skipOnboarding: builder.mutation<OnboardingStateDto, void>({
      query: () => ({ url: "/onboarding/skip", method: "POST" }),
      invalidatesTags: ["Onboarding"],
    }),
    completeSettings: builder.mutation<OnboardingStateDto, void>({
      query: () => ({ url: "/onboarding/settings/complete", method: "POST" }),
      invalidatesTags: ["Onboarding"],
    }),
  }),
});

export const {
  useGetOnboardingStateQuery,
  useGetOnboardingStrategiesQuery,
  useStartOnboardingMutation,
  useSkipOnboardingMutation,
  useCompleteSettingsMutation,
} = onboardingApi;
