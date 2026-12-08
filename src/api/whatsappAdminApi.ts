import { baseApi } from "./baseApi";

export type WhatsAppWebState = "DISABLED" | "STARTING" | "QR" | "AUTHENTICATING" | "READY" | "DISCONNECTED" | "FAILED";

/** The WhatsApp account that sends sign-up codes (whatsapp-web.js on the server). */
export interface WhatsAppStatusDto {
  enabled: boolean;
  state: WhatsAppWebState;
  account: { number: string | null; name: string | null } | null;
  /** PNG of the QR code to scan, while waiting for one. */
  qrDataUrl: string | null;
  error: string | null;
  since: string;
}

export const whatsappAdminApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getWhatsAppStatus: builder.query<WhatsAppStatusDto, void>({
      query: () => "/admin/whatsapp",
    }),
    restartWhatsApp: builder.mutation<WhatsAppStatusDto, void>({
      query: () => ({ url: "/admin/whatsapp/restart", method: "POST" }),
    }),
    relinkWhatsApp: builder.mutation<WhatsAppStatusDto, void>({
      query: () => ({ url: "/admin/whatsapp/relink", method: "POST" }),
    }),
  }),
});

export const { useGetWhatsAppStatusQuery, useRestartWhatsAppMutation, useRelinkWhatsAppMutation } = whatsappAdminApi;
