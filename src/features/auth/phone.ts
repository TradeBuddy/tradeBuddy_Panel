/** Mobile numbers at sign-up: a country code picked from a list plus the local number, sent to the server as E.164. */

export interface DialCode {
  dial: string;
  country: string;
  /** ISO code shown in the picker. */
  iso: string;
}

/** India first (the default); then where most of our users abroad are. */
export const DIAL_CODES: readonly DialCode[] = [
  { dial: "+91", country: "India", iso: "IN" },
  { dial: "+971", country: "United Arab Emirates", iso: "AE" },
  { dial: "+1", country: "United States / Canada", iso: "US" },
  { dial: "+44", country: "United Kingdom", iso: "GB" },
  { dial: "+65", country: "Singapore", iso: "SG" },
  { dial: "+61", country: "Australia", iso: "AU" },
  { dial: "+966", country: "Saudi Arabia", iso: "SA" },
  { dial: "+974", country: "Qatar", iso: "QA" },
  { dial: "+965", country: "Kuwait", iso: "KW" },
  { dial: "+968", country: "Oman", iso: "OM" },
  { dial: "+973", country: "Bahrain", iso: "BH" },
  { dial: "+977", country: "Nepal", iso: "NP" },
  { dial: "+49", country: "Germany", iso: "DE" },
];

export const DEFAULT_DIAL = "+91";

/**
 * The local digits as the user meant them: separators dropped, and a pasted country code or a leading trunk 0
 * ("098765 43210") removed.
 */
export function localDigits(dial: string, typed: string): string {
  let digits = typed.replace(/[^\d+]/g, "");
  const dialDigits = dial.slice(1);
  if (digits.startsWith("+")) digits = digits.slice(1).startsWith(dialDigits) ? digits.slice(1 + dialDigits.length) : digits;
  else if (digits.startsWith("00" + dialDigits)) digits = digits.slice(2 + dialDigits.length);
  else if (dial === "+91" && digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (dial === "+91" && digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}

/** Null when fine, else what to fix (the server applies the same rules). */
export function phoneProblem(dial: string, typed: string): string | null {
  if (!typed.trim()) return "Enter your mobile number";
  const digits = localDigits(dial, typed);
  if (digits.startsWith("+")) return "Pick the country code from the list and type the rest of the number";
  if (!/^\d+$/.test(digits)) return "Use digits only";
  if (dial === "+91") return /^[6-9]\d{9}$/.test(digits) ? null : "Enter a valid 10-digit Indian mobile number";
  const total = dial.length - 1 + digits.length;
  return digits.length >= 6 && total >= 8 && total <= 15 ? null : "Enter a valid mobile number";
}

export const toE164 = (dial: string, typed: string) => `${dial}${localDigits(dial, typed)}`;

/** For showing back to the user: "+91 98765 43210". */
export function formatPhone(dial: string, typed: string): string {
  const digits = localDigits(dial, typed);
  if (dial === "+91" && digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  return `${dial} ${digits}`;
}
