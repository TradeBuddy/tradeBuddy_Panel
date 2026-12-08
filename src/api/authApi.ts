import { baseApi } from "./baseApi";
import type { AuthResponse } from "./types";

export interface PinChallenge { pinRequired: true; pinToken: string; pinLength: number; expiresAt: string; user: { name: string | null; email: string } }
export interface PinStatus { pinSet: boolean; pinSetAt: string | null; pinLength: number; lockedUntil: string | null }

export interface RegisterInput {
  email: string;
  password: string;
  name?: string;
  /** E.164 (+919876543210). The account is created only after the code sent to it on WhatsApp is entered. */
  phone: string;
}

/** What the code screen needs after registering (no account exists yet). */
export interface RegistrationChallenge {
  verificationId: string;
  /** Masked by the server, e.g. "+91 ******3210". */
  phone: string;
  channel: "whatsapp";
  /** "server-log": development server without WhatsApp settings - nothing was sent, the code is in the backend log. */
  delivery?: "whatsapp" | "server-log";
  codeLength: number;
  codeExpiresAt: string;
  /** Null when no more codes can be sent for this sign-up. */
  resendAvailableAt: string | null;
  resendsLeft: number;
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
    /** Step 1 of sign-up: sends a code to the mobile number on WhatsApp. */
    register: builder.mutation<RegistrationChallenge, RegisterInput>({
      query: (body) => ({ url: "/auth/register", method: "POST", body }),
    }),
    /** Step 2: the right code creates the account and signs in. */
    verifyRegistration: builder.mutation<AuthResponse, { verificationId: string; code: string }>({
      query: (body) => ({ url: "/auth/register/verify", method: "POST", body }),
    }),
    resendRegistrationCode: builder.mutation<RegistrationChallenge, { verificationId: string }>({
      query: (body) => ({ url: "/auth/register/resend", method: "POST", body }),
    }),
    login: builder.mutation<AuthResponse | PinChallenge, LoginInput>({
      query: (body) => ({ url: "/auth/login", method: "POST", body }),
    }),
    completePinLogin: builder.mutation<AuthResponse, { pinToken: string; pin: string }>({
      query: (body) => ({ url: "/auth/login/pin", method: "POST", body }),
    }),
    getPinStatus: builder.query<PinStatus, void>({
      query: () => "/auth/pin",
      providesTags: ["Pin"],
    }),
    setPin: builder.mutation<PinStatus, { pin: string; currentPin?: string }>({
      query: (body) => ({ url: "/auth/pin", method: "POST", body }),
      invalidatesTags: ["Pin", "Onboarding"],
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
  useVerifyRegistrationMutation,
  useResendRegistrationCodeMutation,
  useLoginMutation,
  useCompletePinLoginMutation,
  useGetPinStatusQuery,
  useSetPinMutation,
  useAcknowledgeRiskMutation,
  useChangePasswordMutation,
  useForgotPasswordMutation,
  useCheckResetLinkMutation,
  useResetPasswordMutation,
} = authApi;
