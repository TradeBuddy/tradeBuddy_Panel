import type { OiStateLabel, OptionChainRowDto } from "../api/types";

export interface OiLevel {
  strike: number;
  oi: number;
}

export interface OiChainSummary {
  totalCallOi: number;
  totalPutOi: number;
  /** Put OI / call OI across the listed strikes; null without call OI. */
  pcr: number | null;
  callOiChange: number;
  putOiChange: number;
  /** Strike at which option writers would pay out the least at expiry. */
  maxPain: number | null;
  /** Largest call OI - where writers are defending the upside. */
  resistance: OiLevel | null;
  /** Largest put OI - where writers are defending the downside. */
  support: OiLevel | null;
}

/**
 * Whole-chain OI read for one expiry: totals, PCR, max pain and the OI
 * walls. Computed from the chain itself, so it works for any expiry the
 * user picks, not just the nearest one.
 */
export function summarizeChain(rows: OptionChainRowDto[]): OiChainSummary {
  let totalCallOi = 0;
  let totalPutOi = 0;
  let callOiChange = 0;
  let putOiChange = 0;
  let resistance: OiLevel | null = null;
  let support: OiLevel | null = null;

  for (const row of rows) {
    const callOi = row.call?.oi ?? 0;
    const putOi = row.put?.oi ?? 0;
    totalCallOi += callOi;
    totalPutOi += putOi;
    callOiChange += row.call?.changeInOi ?? 0;
    putOiChange += row.put?.changeInOi ?? 0;
    if (callOi > 0 && (!resistance || callOi > resistance.oi)) resistance = { strike: row.strike, oi: callOi };
    if (putOi > 0 && (!support || putOi > support.oi)) support = { strike: row.strike, oi: putOi };
  }

  return {
    totalCallOi,
    totalPutOi,
    pcr: totalCallOi > 0 ? totalPutOi / totalCallOi : null,
    callOiChange,
    putOiChange,
    maxPain: maxPainStrike(rows),
    resistance,
    support,
  };
}

/** The listed strike minimising total intrinsic value owed to option holders at expiry. */
export function maxPainStrike(rows: OptionChainRowDto[]): number | null {
  if (!rows.some((row) => (row.call?.oi ?? 0) > 0 || (row.put?.oi ?? 0) > 0)) return null;
  let best: { strike: number; pain: number } | null = null;
  for (const candidate of rows) {
    let pain = 0;
    for (const row of rows) {
      pain += (row.call?.oi ?? 0) * Math.max(0, candidate.strike - row.strike);
      pain += (row.put?.oi ?? 0) * Math.max(0, row.strike - candidate.strike);
    }
    if (!best || pain < best.pain) best = { strike: candidate.strike, pain };
  }
  return best?.strike ?? null;
}

/** The index of the first strike above spot (the ATM marker goes before it). */
export function atmRowIndex(rows: OptionChainRowDto[], spot: number | null): number {
  if (spot === null) return -1;
  const index = rows.findIndex((row) => row.strike > spot);
  return index === -1 ? rows.length : index;
}

/** Rows within `each` strikes either side of spot - long index chains are unreadable in full. */
export function nearAtmRows(rows: OptionChainRowDto[], spot: number | null, each: number): OptionChainRowDto[] {
  const atm = atmRowIndex(rows, spot);
  if (atm < 0) return rows;
  return rows.slice(Math.max(0, atm - each), atm + each);
}

export const BUILDUP: Record<OiStateLabel, { short: string; label: string; tone: "bull" | "bear" | "neutral" }> = {
  LONG_BUILDUP: { short: "LB", label: "Long buildup - OI and premium rising (fresh buying)", tone: "bull" },
  SHORT_BUILDUP: { short: "SB", label: "Short buildup - OI rising, premium falling (fresh writing)", tone: "bear" },
  SHORT_COVERING: { short: "SC", label: "Short covering - OI falling, premium rising (writers exiting)", tone: "bull" },
  LONG_UNWINDING: { short: "LU", label: "Long unwinding - OI and premium falling (buyers exiting)", tone: "bear" },
  NEUTRAL_OI: { short: "—", label: "No meaningful OI change", tone: "neutral" },
  OI_CONFLICT: { short: "?", label: "OI signals conflict", tone: "neutral" },
  OI_ABNORMAL: { short: "!", label: "Abnormal OI move - check the data", tone: "neutral" },
  UNKNOWN: { short: "", label: "Not enough history yet", tone: "neutral" },
};

/** Compact Indian-style count: 1.2L, 3.4Cr. */
export function compactCount(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1e7) return `${sign}${(abs / 1e7).toFixed(2)}Cr`;
  if (abs >= 1e5) return `${sign}${(abs / 1e5).toFixed(2)}L`;
  if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(1)}K`;
  return `${sign}${Math.round(abs)}`;
}
