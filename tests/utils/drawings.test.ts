import { describe, expect, it } from "vitest";
import { distanceToLine, extendToEdge, fibPrices, hitDistance, logicalToTime, measureText, parseDrawings, timeToLogical } from "../../src/components/drawings/geometry";

const DAY = 86_400;
// Weekdays only - a weekend gap mustn't change the bar spacing used past the last bar.
const times = [0, 1, 2, 3, 4, 7, 8, 9, 10, 11].map((d) => 1_700_000_000 + d * DAY);

describe("drawing anchors", () => {
  it("map an exact bar, a time between bars, and times past either end - and back", () => {
    expect(timeToLogical(times[3], times)).toBe(3);
    expect(timeToLogical(times[4] + 1.5 * DAY, times)).toBeCloseTo(4.5);
    expect(timeToLogical(times[9] + 2 * DAY, times)).toBeCloseTo(11);
    expect(timeToLogical(times[0] - DAY, times)).toBeCloseTo(-1);
    for (const logical of [-2, 0, 2.25, 4.5, 9, 12.5]) expect(timeToLogical(logicalToTime(logical, times)!, times)).toBeCloseTo(logical);
  });

  it("no bars, nothing to anchor to", () => {
    expect(timeToLogical(1, [])).toBeNull();
    expect(logicalToTime(1, [])).toBeNull();
  });
});

describe("hit testing", () => {
  const a = { x: 0, y: 0 };
  const b = { x: 100, y: 0 };
  it("a segment stops at its ends; a ray and an extended line run on", () => {
    expect(distanceToLine({ x: 50, y: 4 }, a, b)).toBeCloseTo(4);
    expect(distanceToLine({ x: 150, y: 0 }, a, b)).toBeCloseTo(50);
    expect(distanceToLine({ x: 150, y: 0 }, a, b, false, true)).toBeCloseTo(0);
    expect(hitDistance("trendLine", [a, b], { x: 150, y: 0 }, 400)).toBeGreaterThan(6);
    expect(hitDistance("ray", [a, b], { x: 150, y: 0 }, 400)).toBe(0);
    expect(hitDistance("extendedLine", [a, b], { x: -50, y: 0 }, 400)).toBe(0);
  });

  it("horizontal and vertical lines, boxes", () => {
    expect(hitDistance("horizontalLine", [{ x: 10, y: 80 }], { x: 300, y: 83 }, 400)).toBe(3);
    expect(hitDistance("horizontalRay", [{ x: 200, y: 80 }], { x: 100, y: 80 }, 400)).toBe(Infinity);
    expect(hitDistance("verticalLine", [{ x: 50, y: 0 }], { x: 52, y: 300 }, 400)).toBe(2);
    expect(hitDistance("rectangle", [{ x: 10, y: 10 }, { x: 110, y: 60 }], { x: 60, y: 35 }, 400)).toBe(3);
    expect(hitDistance("rectangle", [{ x: 10, y: 10 }, { x: 110, y: 60 }], { x: 300, y: 35 }, 400)).toBe(Infinity);
  });

  it("a ray is drawn to where it leaves the pane", () => {
    expect(extendToEdge({ x: 0, y: 100 }, { x: 50, y: 50 }, 400, 300)).toEqual({ x: 100, y: 0 });
    expect(extendToEdge({ x: 0, y: 0 }, { x: 10, y: 0 }, 400, 300)).toEqual({ x: 400, y: 0 });
  });
});

describe("Fibonacci and measure", () => {
  it("levels run from the end (0) back to the start (1), TradingView's way", () => {
    const levels = fibPrices({ time: 0, price: 100 }, { time: 1, price: 200 });
    expect(levels.find((l) => l.level === 0)?.price).toBe(200);
    expect(levels.find((l) => l.level === 1)?.price).toBe(100);
    expect(levels.find((l) => l.level === 0.618)?.price).toBeCloseTo(138.2);
  });

  it("measure says the move, its percent and the bars", () => {
    expect(measureText({ time: 0, price: 2800 }, { time: 1, price: 2854.51 }, 13.6)).toBe("+54.51 (+1.95%) · 14 bars");
    expect(measureText({ time: 0, price: 200 }, { time: 1, price: 190 }, null)).toBe("-10.00 (-5.00%)");
  });
});

describe("saved drawings", () => {
  it("keeps valid ones and drops anything malformed", () => {
    const raw = JSON.stringify([
      { id: "a", tool: "trendLine", points: [{ time: 1, price: 2 }, { time: 3, price: 4 }], color: "#000" },
      { id: "b", tool: "trendLine", points: [{ time: 1, price: 2 }] },
      { id: "c", tool: "laser", points: [{ time: 1, price: 2 }] },
      { id: "d", tool: "horizontalLine", points: [{ time: "x", price: 2 }] },
      { id: "e", tool: "text", points: [{ time: 1, price: 2 }], text: "note" },
    ]);
    expect(parseDrawings(raw).map((d) => d.id)).toEqual(["a", "e"]);
    expect(parseDrawings("{bad")).toEqual([]);
  });
});
