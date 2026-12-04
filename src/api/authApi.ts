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

export interface ChangePasswordResponse {
  message?: string;
}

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
    changePassword: builder.mutation<ChangePasswordResponse | void, ChangePasswordInput>({
      query: (body) => ({ url: "/auth/change-password", method: "POST", body }),
    }),
  }),
});

export const {
  useRegisterMutation,
  useLoginMutation,
  useAcknowledgeRiskMutation,
  useChangePasswordMutation,
} = authApi;
