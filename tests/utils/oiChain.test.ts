import { describe, expect, it } from "vitest";
import { atmRowIndex, compactCount, maxPainStrike, nearAtmRows, summarizeChain } from "../../src/utils/oiChain";
import type { OptionChainRowDto, OptionLegDto } from "../../src/api/types";

const leg = (oi: number, changeInOi = 0): OptionLegDto =>
  ({ oi, changeInOi, ltp: 1, instrumentKey: "k", symbol: "s", timestamp: "2026-09-29T05:00:00.000Z" }) as OptionLegDto;
const row = (strike: number, callOi: number, putOi: number, callChange = 0, putChange = 0): OptionChainRowDto => ({ strike, call: leg(callOi, callChange), put: leg(putOi, putChange) });

describe("summarizeChain", () => {
  const rows = [row(100, 100, 900, 10, 50), row(110, 400, 600, 20, -30), row(120, 900, 200, -5, 5), row(130, 1200, 50, 40, 0)];

  it("totals OI and change in OI per side and computes PCR as put OI over call OI", () => {
    const summary = summarizeChain(rows);
    expect(summary.totalCallOi).toBe(2600);
    expect(summary.totalPutOi).toBe(1750);
    expect(summary.pcr).toBeCloseTo(1750 / 2600, 6);
    expect(summary.callOiChange).toBe(65);
    expect(summary.putOiChange).toBe(25);
  });

  it("finds the OI walls - highest call OI is resistance, highest put OI is support", () => {
    const summary = summarizeChain(rows);
    expect(summary.resistance).toEqual({ strike: 130, oi: 1200 });
    expect(summary.support).toEqual({ strike: 100, oi: 900 });
  });

  it("has no PCR, walls or max pain on an empty chain", () => {
    expect(summarizeChain([])).toMatchObject({ pcr: null, resistance: null, support: null, maxPain: null });
  });
});

describe("maxPainStrike", () => {
  it("is the strike where writers pay out the least at expiry", () => {
    // Pain at 110: calls 100 x 10 = 1000; puts 900... none below: puts at 120 (200 x 10) + 130 (50 x 20) = 3000 -> 4000.
    // It must beat every other listed strike.
    const rows = [row(100, 100, 900), row(110, 400, 600), row(120, 900, 200), row(130, 1200, 50)];
    const pain = (k: number) => rows.reduce((sum, r) => sum + (r.call?.oi ?? 0) * Math.max(0, k - r.strike) + (r.put?.oi ?? 0) * Math.max(0, r.strike - k), 0);
    const expected = rows.map((r) => r.strike).sort((a, b) => pain(a) - pain(b))[0];
    expect(maxPainStrike(rows)).toBe(expected);
  });

  it("is null when there's no OI at all", () => {
    expect(maxPainStrike([row(100, 0, 0), row(110, 0, 0)])).toBeNull();
  });
});

describe("near-ATM trimming", () => {
  const rows = Array.from({ length: 40 }, (_, i) => row(100 + i * 10, 1, 1));

  it("places the ATM marker before the first strike above spot", () => {
    expect(atmRowIndex(rows, 255)).toBe(16);
    expect(atmRowIndex(rows, 10_000)).toBe(40);
    expect(atmRowIndex(rows, null)).toBe(-1);
  });

  it("keeps `each` strikes either side of spot, and everything when spot is unknown", () => {
    const near = nearAtmRows(rows, 255, 5);
    expect(near.map((r) => r.strike)).toEqual([210, 220, 230, 240, 250, 260, 270, 280, 290, 300]);
    expect(nearAtmRows(rows, null, 5)).toHaveLength(40);
  });
});

describe("compactCount", () => {
  it("uses Indian units", () => {
    expect(compactCount(950)).toBe("950");
    expect(compactCount(12_500)).toBe("12.5K");
    expect(compactCount(1_234_567)).toBe("12.35L");
    expect(compactCount(-45_600_000)).toBe("-4.56Cr");
  });
});
