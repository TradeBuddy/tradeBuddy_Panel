import { describe, expect, it } from "vitest";
import { radarAlertWorthASound } from "../../../src/features/notifications/radarAlertSound";
import type { RadarAlertDto } from "../../../src/api/types";

const NOW = Date.parse("2026-11-20T05:00:00.000Z");
const prefs = { readyOpportunity: true, statusChanged: true, confidenceDropped: true, highEventRisk: true };
const alert = (o: Partial<RadarAlertDto> = {}): RadarAlertDto => ({ id: "a", type: "STATE_CHANGE", underlyingSymbol: "TCS", newState: "READY", message: "", timestamp: new Date(NOW - 5_000).toISOString(), ...o });
const all = () => true;

describe("which radar alerts ring", () => {
  it("a setup turning Ready on one of your stocks, while Ready opportunity is on", () => {
    expect(radarAlertWorthASound(alert(), prefs, all, NOW)).toBe(true);
    expect(radarAlertWorthASound(alert(), { ...prefs, readyOpportunity: false }, all, NOW)).toBe(false);
    expect(radarAlertWorthASound(alert(), prefs, (symbol) => symbol !== "TCS", NOW)).toBe(false);
    expect(radarAlertWorthASound(alert({ newState: "WATCH" }), prefs, all, NOW)).toBe(false);
  });

  it("a high-impact event while High event risk is on; never score drips, VIX or old history", () => {
    expect(radarAlertWorthASound(alert({ type: "EVENT_ALERT", underlyingSymbol: "MARKET" }), prefs, () => false, NOW)).toBe(true);
    expect(radarAlertWorthASound(alert({ type: "EVENT_ALERT" }), { ...prefs, highEventRisk: false }, all, NOW)).toBe(false);
    expect(radarAlertWorthASound(alert({ type: "SCORE_CHANGE" }), prefs, all, NOW)).toBe(false);
    expect(radarAlertWorthASound(alert({ type: "VIX_ALERT" }), prefs, all, NOW)).toBe(false);
    expect(radarAlertWorthASound(alert({ timestamp: new Date(NOW - 3 * 60_000).toISOString() }), prefs, all, NOW)).toBe(false);
  });
});
