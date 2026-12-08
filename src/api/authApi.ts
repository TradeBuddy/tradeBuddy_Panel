import { baseApi } from "./baseApi";
import type { AuthResponse } from "./types";

export interface RegisterInput {
  email: string;
  password: string;
  name?: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

interface AcknowledgeRiskResponse {
  hasAcknowledgedRisk: boolean;
  riskAcknowledgedAt: string;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

/** A fresh session token: changing the password signs out every other session, this one included, so it is re-issued. */
export type ChangePasswordResponse = AuthResponse;

export type ResetLinkCheck = { valid: true; email: string } | { valid: false };

export const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    register: builder.mutation<AuthResponse, RegisterInput>({
      query: (body) => ({ url: "/auth/register", method: "POST", body }),
    }),
    login: builder.mutation<AuthResponse, LoginInput>({
      query: (body) => ({ url: "/auth/login", method: "POST", body }),
    }),
    acknowledgeRisk: builder.mutation<AcknowledgeRiskResponse, void>({
      query: () => ({ url: "/auth/acknowledge-risk", method: "POST" }),
    }),
    changePassword: builder.mutation<ChangePasswordResponse, ChangePasswordInput>({
      query: (body) => ({ url: "/auth/change-password", method: "POST", body }),
    }),
    /** Always answers the same, whether or not the email has an account. */
    forgotPassword: builder.mutation<null, { email: string }>({
      query: (body) => ({ url: "/auth/forgot-password", method: "POST", body }),
    }),
    checkResetLink: builder.mutation<ResetLinkCheck, { token: string }>({
      query: (body) => ({ url: "/auth/reset-password/check", method: "POST", body }),
    }),
    resetPassword: builder.mutation<null, { token: string; password: string }>({
      query: (body) => ({ url: "/auth/reset-password", method: "POST", body }),
    }),
  }),
});

export const {
  useRegisterMutation,
  useLoginMutation,
  useAcknowledgeRiskMutation,
  useChangePasswordMutation,
  useForgotPasswordMutation,
  useCheckResetLinkMutation,
  useResetPasswordMutation,
} = authApi;
