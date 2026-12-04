import { describe, expect, it } from "vitest";
import { INDICATORS, STUDY_PALETTE, defaultParams, parabolicSar, sanitizeParams, sessionVwap, stdev, studyTitle, wma, indicatorFor } from "../../src/utils/indicators";
import { sma } from "../../src/utils/strategies";
import { nextColor, parseLayout, MAX_STUDIES } from "../../src/features/chart/useChartLayout";
import type { CandlestickPoint } from "../../src/utils/candles";

/** Rises for `up` bars, then falls for `down` - with a day per bar and steady volume. */
function bars(up: number, down: number, start = 100): CandlestickPoint[] {
  const closes: number[] = [];
  for (let i = 0; i < up; i++) closes.push(start + i);
  for (let i = 0; i < down; i++) closes.push(start + up - i * 1.5);
  return closes.map((close, i) => ({ timestamp: new Date(Date.UTC(2026, 0, 1) + i * 86_400_000).toISOString(), open: close - 0.3, high: close + 0.5, low: close - 0.5, close, volume: 1000 }));
}
const last = (values: Array<number | null>) => values[values.length - 1] as number;
const run = (id: string, candles: CandlestickPoint[], params: Record<string, number> = {}) => {
  const definition = indicatorFor(id)!;
  return definition.compute(candles, { ...defaultParams(definition), ...params }, STUDY_PALETTE[0]);
};

describe("Pine helpers", () => {
  it("WMA weights the newest value most", () => {
    expect(wma([1, 2, 3], 3)[2]).toBeCloseTo((1 + 4 + 9) / 6);
    expect(wma([1, 2, 3], 3)[1]).toBeNull();
  });

  it("stdev is the population deviation, as ta.stdev", () => {
    expect(stdev([2, 4, 4, 4, 5, 5, 7, 9], 8)[7]).toBeCloseTo(2);
  });

  it("session VWAP restarts each IST day", () => {
    const day = (iso: string, price: number, volume: number) => ({ timestamp: iso, open: price, high: price, low: price, close: price, volume });
    const values = sessionVwap([day("2026-01-05T04:00:00Z", 100, 10), day("2026-01-05T05:00:00Z", 110, 30), day("2026-01-06T04:00:00Z", 90, 5)]);
    expect(values[1]).toBeCloseTo(107.5);
    expect(values[2]).toBe(90);
  });

  it("Parabolic SAR sits under price in a rise, flips above it after the turn", () => {
    const candles = bars(40, 25);
    const sar = parabolicSar(candles, 0.02, 0.02, 0.2);
    expect(sar[30]!).toBeLessThan(candles[30].low);
    expect(last(sar)).toBeGreaterThan(candles[candles.length - 1].high);
  });
});

describe("indicators", () => {
  it("every indicator computes on real-looking candles without throwing, one value per bar", () => {
    const candles = bars(120, 60);
    for (const definition of INDICATORS) {
      const output = definition.compute(candles, defaultParams(definition), STUDY_PALETTE[0]);
      expect(output.lines.length, definition.id).toBeGreaterThan(0);
      for (const line of output.lines) {
        expect(line.values, `${definition.id}.${line.key}`).toHaveLength(candles.length);
        expect(line.pane).toBe(definition.overlay ? 0 : 1);
        expect(line.values.some((value) => value !== null && Number.isFinite(value)), `${definition.id}.${line.key}`).toBe(true);
      }
    }
  });

  it("Bollinger: basis is the SMA, bands 2 deviations either side, shaded between", () => {
    const candles = bars(60, 0);
    const { lines, fill } = run("bb", candles);
    const [basis, upper, lower] = lines;
    expect(last(basis.values)).toBeCloseTo(last(sma(candles.map((c) => c.close), 20)));
    expect(last(upper.values) - last(basis.values)).toBeCloseTo(last(basis.values) - last(lower.values));
    expect(fill?.from).toBe(upper.values);
  });

  it("oscillators stay in their ranges", () => {
    const candles = bars(80, 50);
    const inRange = (id: string, min: number, max: number) => run(id, candles).lines[0].values.filter((v): v is number => v !== null).every((v) => v >= min - 1e-9 && v <= max + 1e-9);
    expect(inRange("rsi", 0, 100)).toBe(true);
    expect(inRange("stoch", 0, 100)).toBe(true);
    expect(inRange("willr", -100, 0)).toBe(true);
    expect(inRange("mfi", 0, 100)).toBe(true);
  });

  it("read the trend the right way", () => {
    const rising = bars(80, 0);
    expect(last(run("rsi", rising).lines[0].values)).toBeGreaterThan(70);
    const dmi = run("dmi", rising).lines;
    expect(last(dmi[1].values)).toBeGreaterThan(last(dmi[2].values));
    const falling = bars(40, 60);
    expect(last(run("roc", falling).lines[0].values)).toBeLessThan(0);
    expect(last(run("macd", falling).lines[1].values)).toBeLessThan(0);
  });

  it("MACD histogram is MACD minus signal", () => {
    const [hist, macd, signal] = run("macd", bars(60, 20)).lines;
    expect(last(hist.values)).toBeCloseTo(last(macd.values) - last(signal.values));
  });

  it("volume indicators are empty without volume (indices)", () => {
    const candles = bars(40, 0).map((c) => ({ ...c, volume: 0 }));
    expect(run("vwap", candles).lines[0].values.every((v) => v === null)).toBe(true);
  });

  it("titles carry the inputs, as TradingView's legend", () => {
    expect(studyTitle({ id: "bb", params: { length: 20, mult: 2 } })).toBe("BB 20 2");
    expect(studyTitle({ id: "vwap", params: {} })).toBe("VWAP");
  });

  it("inputs are clamped into range", () => {
    expect(sanitizeParams(indicatorFor("rsi")!, { length: -5 })).toEqual({ length: 1 });
    expect(sanitizeParams(indicatorFor("bb")!, { length: "abc", mult: 99 })).toEqual({ length: 20, mult: 10 });
  });
});

describe("saved chart layout", () => {
  it("drops unknown indicators, clamps inputs, defaults bad values", () => {
    const layout = parseLayout(JSON.stringify({ studies: [{ uid: "a", id: "rsi", params: { length: 9999 }, color: "#000" }, { uid: "b", id: "nope" }], priceScale: "weird", magnet: true }));
    expect(layout.studies).toEqual([{ uid: "a", id: "rsi", params: { length: 500 }, color: "#000", hidden: false }]);
    expect(layout).toMatchObject({ priceScale: "normal", magnet: true });
    expect(parseLayout("not json").studies).toEqual([]);
    expect(parseLayout(null).priceScale).toBe("normal");
  });

  it("keeps at most the indicator limit, and gives each new study an unused color", () => {
    const many = Array.from({ length: 15 }, (_, i) => ({ uid: `s${i}`, id: "ema", params: { length: 9 } }));
    expect(parseLayout(JSON.stringify({ studies: many })).studies).toHaveLength(MAX_STUDIES);
    expect(nextColor([{ uid: "a", id: "ema", params: {}, color: STUDY_PALETTE[0] }])).toBe(STUDY_PALETTE[1]);
  });
});
