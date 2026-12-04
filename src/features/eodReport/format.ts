import type { EodLegDto } from "../../api/types";

/** "12:13" in IST. */
export const istTime = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }) : "—";

/** "29 Oct 2026" from an IST yyyy-mm-dd. */
export const reportDate = (date: string) =>
  new Date(`${date}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** "29 Oct 2026, 16:05" in IST. */
export const istDateTime = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }) : "—";

/** Today's IST yyyy-mm-dd. */
export const istToday = (now = Date.now()) => new Date(now + 330 * 60_000).toISOString().slice(0, 10);

/** 45m · 2h 05m · 3d 4h. */
export function holdText(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return "—";
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
  return `${Math.floor(minutes / 1440)}d ${Math.floor((minutes % 1440) / 60)}h`;
}

export const percent = (value: number | null | undefined) => (value === null || value === undefined ? "—" : `${value > 0 ? "+" : ""}${value.toFixed(1)}%`);

/**
 * Rupees for the PDF: the standard PDF fonts have no ₹ glyph, so "Rs 1,23,456". Signed adds "+" to gains.
 */
export function rs(value: number | null | undefined, signed = false): string {
  if (value === null || value === undefined) return "-";
  const body = `Rs ${Math.round(Math.abs(value)).toLocaleString("en-IN")}`;
  if (value < 0) return `-${body}`;
  return signed && value > 0 ? `+${body}` : body;
}

const num = (value: number | null) => (value === null ? "—" : value.toLocaleString("en-IN", { maximumFractionDigits: 2 }));

/** "BUY 25600 CE @ 100 → 150" (→ only once exited). */
export function legText(leg: EodLegDto, arrow = "→"): string {
  const contract = leg.optionType === "EQ" ? "shares" : `${leg.strike ?? ""} ${leg.optionType}`;
  return `${leg.action} ${contract} @ ${num(leg.entryPrice)}${leg.exitPrice !== null ? ` ${arrow} ${num(leg.exitPrice)}` : ""}`;
}

/** "+₹7.4k", "-₹2.1k", "+₹1.2L" - fits a calendar cell. */
export function compactMoney(value: number): string {
  const abs = Math.abs(value);
  const sign = value > 0 ? "+" : value < 0 ? "-" : "";
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(1)}Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(1)}L`;
  if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(1)}k`;
  return `${sign}₹${Math.round(abs)}`;
}

/** yyyy-mm-dd arithmetic on calendar days (UTC-safe). */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "2026-11" shifted by n months. */
export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y!, m! - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

/** "November 2026". */
export const monthLabel = (month: string) => new Date(`${month}-15T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

/** The month's days laid out Monday-first: leading nulls, then yyyy-mm-dd for each day. */
export function monthGrid(month: string): Array<string | null> {
  const first = new Date(`${month}-01T00:00:00Z`);
  const lead = (first.getUTCDay() + 6) % 7; // Monday = 0
  const [y, m] = month.split("-").map(Number);
  const count = new Date(Date.UTC(y!, m!, 0)).getUTCDate();
  return [...Array<null>(lead).fill(null), ...Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
}

export type PeriodPreset = "THIS_WEEK" | "LAST_7" | "THIS_MONTH" | "LAST_MONTH" | "LAST_30" | "THIS_YEAR";

export const PERIOD_PRESETS: Array<{ id: PeriodPreset; label: string }> = [
  { id: "THIS_WEEK", label: "This week" },
  { id: "LAST_7", label: "Last 7 days" },
  { id: "THIS_MONTH", label: "This month" },
  { id: "LAST_MONTH", label: "Last month" },
  { id: "LAST_30", label: "Last 30 days" },
  { id: "THIS_YEAR", label: "This year" },
];

/** The from..to (inclusive, IST days) of a preset, ending today. */
export function presetRange(preset: PeriodPreset, today: string): { from: string; to: string } {
  const month = today.slice(0, 7);
  switch (preset) {
    case "THIS_WEEK":
      return { from: addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7)), to: today };
    case "LAST_7":
      return { from: addDays(today, -6), to: today };
    case "THIS_MONTH":
      return { from: `${month}-01`, to: today };
    case "LAST_MONTH": {
      const last = shiftMonth(month, -1);
      return { from: `${last}-01`, to: addDays(`${month}-01`, -1) };
    }
    case "LAST_30":
      return { from: addDays(today, -29), to: today };
    case "THIS_YEAR":
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
  }
}

/** "03 Nov 2026" or "01 Nov – 03 Nov 2026" for a period. */
export function periodLabel(from: string, to: string): string {
  if (from === to) return reportDate(from);
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  const short = (d: string) => new Date(`${d}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", timeZone: "Asia/Kolkata" });
  return `${sameYear ? short(from) : reportDate(from)} – ${reportDate(to)}`;
}
