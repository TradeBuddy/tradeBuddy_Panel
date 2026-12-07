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
    /** Starting setup records the Terms of Use / Privacy Policy version the user accepted. */
    startOnboarding: builder.mutation<OnboardingStateDto, { termsVersion: string }>({
      query: (body) => ({ url: "/onboarding/start", method: "POST", body }),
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
