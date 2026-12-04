export interface PriceChange {
  change: number;
  changePct: number;
}

/** Change and % change vs. previous close - null when there's nothing to compare against. */
export function computeChange(ltp: number, prevClose: number | null | undefined): PriceChange | null {
  if (!prevClose) return null;
  const change = ltp - prevClose;
  return { change, changePct: (change / prevClose) * 100 };
}

/** % change in open interest, derived from the current OI and its absolute change. */
export function computeOiChangePct(
  oi: number | null | undefined,
  changeInOi: number | null | undefined
): number | null {
  if (oi == null || changeInOi == null) return null;
  const prevOi = oi - changeInOi;
  if (prevOi <= 0) return null;
  return (changeInOi / prevOi) * 100;
}
