/**
 * One place for everything the Terms of Use and Privacy Policy depend on.
 *
 * Bump TERMS_VERSION (and LAST_UPDATED) whenever either document changes materially: the version is sent to the
 * server when a user starts onboarding and stored on their account (User.termsVersion / termsAcceptedAt).
 */
export const TERMS_VERSION = "2026-12-04";
export const LEGAL_LAST_UPDATED = "4 December 2026";

export const SERVICE_NAME = "TradeBuddy";

/** The legal entity that operates the service. Set VITE_LEGAL_ENTITY_NAME for production. */
export const OPERATOR_NAME = (import.meta.env.VITE_LEGAL_ENTITY_NAME as string | undefined)?.trim() || SERVICE_NAME;

/** Privacy and grievance contact. Falls back to the admin contact address. */
export const LEGAL_CONTACT_EMAIL =
  (import.meta.env.VITE_LEGAL_CONTACT_EMAIL as string | undefined)?.trim() ||
  (import.meta.env.VITE_ADMIN_CONTACT_EMAIL as string | undefined)?.trim() ||
  null;

export const TERMS_PATH = "/terms";
export const PRIVACY_PATH = "/privacy";

/** Public pages that must render without the app chrome, role redirects or blocking gates. */
export const isLegalPath = (pathname: string) => pathname === TERMS_PATH || pathname === PRIVACY_PATH;
