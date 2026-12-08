import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import type { BaseQueryFn } from "@reduxjs/toolkit/query/react";

const TOKEN_KEY = "tradebuddy_token";
const RISK_ACK_KEY = "tradebuddy_risk_ack";
const USER_KEY = "tradebuddy_user";

export const getToken = (): string | null => localStorage.getItem(TOKEN_KEY);
export const setToken = (token: string): void =>
  localStorage.setItem(TOKEN_KEY, token);
/** One-off message for the sign-in screen (sessionStorage; read once). */
export const AUTH_NOTICE_KEY = "tradebuddy_auth_notice";
export const takeAuthNotice = (): string | null => {
  const notice = sessionStorage.getItem(AUTH_NOTICE_KEY);
  if (notice) sessionStorage.removeItem(AUTH_NOTICE_KEY);
  return notice;
};

export const clearToken = (): void => {
  localStorage.removeItem(TOKEN_KEY);
  clearStoredUser();
};

export const getStoredUser = (): { id: string; email: string; name: string | null; role: string; hasAcknowledgedRisk: boolean } | null => {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const setStoredUser = (user: unknown): void => {
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // Ignore storage errors
  }
};

export const clearStoredUser = (): void => {
  try {
    localStorage.removeItem(USER_KEY);
  } catch {
    // Ignore storage errors
  }
};

export const getStoredEmail = (): string | null => {
  const user = getStoredUser();
  if (user?.email) return user.email;
  try {
    const token = getToken();
    if (token) {
      const parts = token.split(".");
      if (parts.length >= 2) {
        const payload = JSON.parse(atob(parts[1]));
        if (typeof payload?.email === "string") return payload.email;
        if (typeof payload?.user?.email === "string") return payload.user.email;
      }
    }
  } catch {
    // Ignore malformed token
  }
  return null;
};

// The full user object (including hasAcknowledgedRisk) only comes back from
// login/register - there's no "current user" endpoint to re-fetch it on a
// page refresh, so this one flag is mirrored to localStorage next to the
// token so the risk-disclaimer gate can survive a reload without
// re-showing itself to someone who already accepted it.
export const getRiskAcknowledged = (): boolean =>
  localStorage.getItem(RISK_ACK_KEY) === "1";
export const setRiskAcknowledged = (value: boolean): void => {
  if (value) {
    localStorage.setItem(RISK_ACK_KEY, "1");
  } else {
    localStorage.removeItem(RISK_ACK_KEY);
  }
};

interface ApiSuccessEnvelope<T> {
  success: true;
  message: string;
  data: T;
}

interface ApiErrorEnvelope {
  success: false;
  message: string;
  error: { code: string; details?: Record<string, unknown> };
}

export interface ApiErrorShape {
  status: number;
  message: string;
  code: string;
  /** Machine-readable context some refusals carry (e.g. what changed before a lock was refused). */
  details?: Record<string, unknown>;
}

const rawBaseQuery = fetchBaseQuery({
  baseUrl: import.meta.env.VITE_API_URL || "https://tradebuddy.techrabbit.io/backend/api/v1",
  prepareHeaders: (headers) => {
    const token = getToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
    return headers;
  },
});

let isRedirectingToLogin = false;

/** Fired on window when the server answers 402 SUBSCRIPTION_REQUIRED; detail: { message, feature, expired }. */
export const SUBSCRIPTION_REQUIRED_EVENT = "tradebuddy:subscription-required";

/**
 * Mirrors auth.middleware.ts on the backend: any 401 means the token is
 * missing/invalid/expired there, so there's nothing a retry can fix here -
 * clear it and send the user back to log in. Guarded so it only fires once
 * (in case several queries 401 at the same moment) and only when we
 * actually had a token (an anonymous request failing isn't a session
 * expiring, so it shouldn't force a redirect).
 */
function handleUnauthorized(): void {
  if (isRedirectingToLogin || !getToken()) {
    return;
  }

  isRedirectingToLogin = true;
  clearToken();
  window.location.href = "/login";
}

/**
 * Wraps fetchBaseQuery to unwrap the backend's {success, message, data}
 * envelope on success, and normalize {success, message, error:{code}} into
 * a flat ApiErrorShape on failure - so every endpoint below just declares
 * its ResultType, not the envelope.
 */
const baseQuery: BaseQueryFn<
  Parameters<typeof rawBaseQuery>[0],
  unknown,
  ApiErrorShape
> = async (args, api, extraOptions) => {
  const result = await rawBaseQuery(args, api, extraOptions);

  if (result.error) {
    const status =
      typeof result.error.status === "number" ? result.error.status : 0;

    const body = result.error.data as ApiErrorEnvelope | undefined;
    if (status === 401) {
      // A session ended by a password change says so on the sign-in screen, rather than just bouncing there.
      if (getToken() && body?.message && /password was changed/i.test(body.message)) sessionStorage.setItem(AUTH_NOTICE_KEY, body.message);
      handleUnauthorized();
    }

    // A premium feature without a subscription: one global prompt (SubscriptionPrompt) offers the trial / renewal.
    if (status === 402 && body?.error?.code === "SUBSCRIPTION_REQUIRED") {
      window.dispatchEvent(new CustomEvent(SUBSCRIPTION_REQUIRED_EVENT, { detail: { message: body.message, ...(body.error.details ?? {}) } }));
    }
    return {
      error: {
        status,
        message: body?.message ?? "Something went wrong.",
        code: body?.error?.code ?? "UNKNOWN_ERROR",
        ...(body?.error?.details ? { details: body.error.details } : {}),
      },
    };
  }

  const envelope = result.data as ApiSuccessEnvelope<unknown>;
  return { data: envelope.data };
};

export const baseApi = createApi({
  reducerPath: "api",
  baseQuery,
  tagTypes: [
    "Subscription",
    "SubscriptionAdmin",
    "RadarAlerts",
    "Trades",
    "Connection",
    "Portfolio",
    "Preferences",
    "Opportunities",
    "AdminConfig",
    "Analytics",
    "Onboarding",
    "TradeAlerts",
    "Watchlist",
    "AutoLogin",
    "UpstoxApp",
    "RadarSelection",
    "FuturesStatus",
    "FuturesWatch",
    "EngineAdmin",
    "FuturesPaper",
    "FuturesBacktest",
    "Pin",
  ],
  endpoints: () => ({}),
});
