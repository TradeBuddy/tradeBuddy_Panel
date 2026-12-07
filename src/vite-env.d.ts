/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL: string;
  readonly VITE_WS_URL: string;
  /** Optional - shown to users as "Contact admin" when live data is offline. */
  readonly VITE_ADMIN_CONTACT_EMAIL?: string;
  /** Optional - the legal entity that operates TradeBuddy, named in the Terms of Use and Privacy Policy. */
  readonly VITE_LEGAL_ENTITY_NAME?: string;
  /** Optional - privacy / grievance contact (falls back to VITE_ADMIN_CONTACT_EMAIL). */
  readonly VITE_LEGAL_CONTACT_EMAIL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
