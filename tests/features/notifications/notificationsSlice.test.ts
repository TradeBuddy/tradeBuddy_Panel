import { beforeEach, describe, expect, it } from "vitest";
import reducer, { popupSeverityChanged, toastClosed, tradeAlertReceived, tradeAlertsSynced } from "../../../src/features/notifications/notificationsSlice";
import type { TradeAlertDto } from "../../../src/api/types";

const NOW = Date.parse("2026-10-12T05:00:00.000Z");

function alert(overrides: Partial<TradeAlertDto> = {}): TradeAlertDto {
  return {
    id: "t1:PROFIT_TARGET:1", tradeId: "t1", rule: "PROFIT_TARGET", severity: "WARNING", underlyingSymbol: "NIFTY", strategy: "BULL_CALL_SPREAD",
    title: "Profit target reached", message: "m", previousState: "MONITORING", newState: "PROFIT_TARGET_REACHED", reasons: [], values: {},
    strategyValue: 120, pnl: 4100, pnlKind: "SIMULATED", dataTimestamp: new Date(NOW).toISOString(), suggestedAction: "review",
    createdAt: new Date(NOW).toISOString(), deliveredAt: null, readAt: null, acknowledgedAt: null, dismissedAt: null, snoozedUntil: null, link: "/trades/t1",
    // Popups are for positions you bought.
    tradeState: "ENTERED", pnlKind: "ESTIMATED",
    ...overrides,
  };
}

const fresh = () => ({ toasts: [], seen: [], popupMinSeverity: "WARNING" as const, liveCount: 0 });

beforeEach(() => localStorage.clear());

describe("notificationsSlice", () => {
  it("pops an alert once, even if the websocket redelivers it", () => {
    let state = reducer(fresh(), tradeAlertReceived({ alert: alert(), now: NOW }));
    state = reducer(state, tradeAlertReceived({ alert: alert(), now: NOW }));
    expect(state.toasts).toHaveLength(1);
    // Closed popups don't come back on a redelivery either.
    state = reducer(state, toastClosed("t1:PROFIT_TARGET:1"));
    state = reducer(state, tradeAlertReceived({ alert: alert(), now: NOW }));
    expect(state.toasts).toHaveLength(0);
  });

  it("never pops an advisory alert, live or on reconnect - it stays in the list", () => {
    const advisory = alert({ id: "t1:ODDS_FALLEN:1", rule: "ODDS_FALLEN", severity: "HIGH", popup: false });
    let state = reducer(fresh(), tradeAlertReceived({ alert: advisory, now: NOW }));
    expect(state.toasts).toHaveLength(0);
    state = reducer(state, tradeAlertsSynced({ alerts: [advisory], now: NOW }));
    expect(state.toasts).toHaveLength(0);
    // An action alert from the same server still pops.
    state = reducer(state, tradeAlertReceived({ alert: alert({ popup: true }), now: NOW }));
    expect(state.toasts).toHaveLength(1);
  });

  it("a stale-data alert never pops up - paused prices ask nothing of the position", () => {
    const state = reducer(fresh(), tradeAlertReceived({ alert: alert({ id: "stale", rule: "DATA_STALE", severity: "HIGH" }), now: NOW }));
    expect(state.toasts).toHaveLength(0);
  });

  it("a watchlist setup's alert never pops up, however urgent - it is a notification in Alerts", () => {
    let state = reducer(fresh(), tradeAlertReceived({ alert: alert({ id: "idea", tradeState: "IDEA", severity: "CRITICAL", popup: false, notify: true }), now: NOW }));
    state = reducer(state, tradeAlertsSynced({ alerts: [alert({ id: "idea2", tradeState: "IDEA", severity: "HIGH" })], now: NOW }));
    expect(state.toasts).toHaveLength(0);
  });

  it("respects the minimum popup severity", () => {
    let state = reducer(fresh(), tradeAlertReceived({ alert: alert({ id: "a", severity: "INFO" }), now: NOW }));
    expect(state.toasts).toHaveLength(0);
    state = reducer(state, popupSeverityChanged("INFO"));
    state = reducer(state, tradeAlertReceived({ alert: alert({ id: "b", severity: "INFO" }), now: NOW }));
    expect(state.toasts.map((t) => t.id)).toEqual(["b"]);
  });

  it("orders popups by urgency", () => {
    let state = reducer(fresh(), tradeAlertReceived({ alert: alert({ id: "w" }), now: NOW }));
    state = reducer(state, tradeAlertReceived({ alert: alert({ id: "c", severity: "CRITICAL" }), now: NOW }));
    expect(state.toasts.map((t) => t.id)).toEqual(["c", "w"]);
  });

  it("reconnect sync shows recent urgent alerts that were missed, not old or minor ones", () => {
    const state = reducer(
      fresh(),
      tradeAlertsSynced({
        now: NOW,
        alerts: [
          alert({ id: "missed-high", severity: "HIGH", createdAt: new Date(NOW - 5 * 60_000).toISOString() }),
          alert({ id: "old-high", severity: "HIGH", createdAt: new Date(NOW - 3 * 3600_000).toISOString() }),
          alert({ id: "minor", severity: "WARNING" }),
          alert({ id: "handled", severity: "CRITICAL", acknowledgedAt: new Date(NOW).toISOString() }),
        ],
      })
    );
    expect(state.toasts.map((t) => t.id)).toEqual(["missed-high"]);
  });

  it("a snoozed alert comes back when its snooze ends", () => {
    const snoozed = alert({ id: "s", severity: "HIGH", snoozedUntil: new Date(NOW + 15 * 60_000).toISOString() });
    let state = reducer({ ...fresh(), seen: ["s"] }, tradeAlertsSynced({ alerts: [snoozed], now: NOW }));
    expect(state.toasts).toHaveLength(0);
    state = reducer(state, tradeAlertsSynced({ alerts: [snoozed], now: NOW + 16 * 60_000 }));
    expect(state.toasts.map((t) => t.id)).toEqual(["s"]);
  });

  it("remembers popped alerts across reloads", () => {
    reducer(fresh(), tradeAlertReceived({ alert: alert({ id: "persist-me" }), now: NOW }));
    expect(JSON.parse(localStorage.getItem("tradebuddy.poppedAlerts") ?? "[]")).toContain("persist-me");
  });
});

describe("actionable notification filtering", () => {
  it("keeps routine hold updates quiet but preserves urgent safety alerts", () => {
    let state = reducer(fresh(), tradeAlertReceived({ alert: alert({ recommendation: "HOLD" }), now: NOW }));
    expect(state.toasts).toHaveLength(0);
    state = reducer(state, tradeAlertReceived({ alert: alert({ id: "safety", severity: "HIGH", recommendation: "HOLD" }), now: NOW }));
    expect(state.toasts.map((t) => t.id)).toEqual(["safety"]);
  });
  it("never reopens a resolved alert and removes it when resolution arrives", () => {
    const resolved = alert({ severity: "HIGH", resolvedAt: new Date(NOW).toISOString() });
    expect(reducer(fresh(), tradeAlertReceived({ alert: resolved, now: NOW })).toasts).toHaveLength(0);
    let state = reducer(fresh(), tradeAlertReceived({ alert: alert(), now: NOW }));
    state = reducer(state, tradeAlertsSynced({ alerts: [resolved], now: NOW }));
    expect(state.toasts).toHaveLength(0);
  });
  it("shows each expired snooze once, and permits a new snooze cycle", () => {
    const snoozed = alert({ snoozedUntil: new Date(NOW - 1).toISOString() });
    let state = reducer(fresh(), tradeAlertsSynced({ alerts: [snoozed], now: NOW }));
    expect(state.toasts).toHaveLength(1);
    state = reducer(state, toastClosed(snoozed.id));
    state = reducer(state, tradeAlertsSynced({ alerts: [snoozed], now: NOW + 30000 }));
    expect(state.toasts).toHaveLength(0);
    const again = { ...snoozed, snoozedUntil: new Date(NOW + 60000).toISOString() };
    state = reducer(state, tradeAlertsSynced({ alerts: [again], now: NOW + 90000 }));
    expect(state.toasts).toHaveLength(1);
  });
});

describe("alert sound", () => {
  const kinds = (alerts: TradeAlertDto[]) => {
    let state = fresh() as ReturnType<typeof reducer>;
    const heard: string[] = [];
    for (const a of alerts) {
      const before = state.sound?.seq ?? 0;
      state = reducer(state, tradeAlertReceived({ alert: a, now: NOW }));
      if ((state.sound?.seq ?? 0) !== before) heard.push(state.sound!.kind);
    }
    return heard;
  };

  it("a popup is urgent; a new alert that only goes to Alerts (a watchlist setup) is a softer notice", () => {
    expect(kinds([alert(), alert({ id: "w1:TARGET:1", tradeState: "WATCHING" as never })])).toEqual(["urgent", "notice"]);
  });

  it("a redelivered alert never sounds twice", () => {
    expect(kinds([alert(), alert(), alert({ id: "w1:TARGET:1", tradeState: "WATCHING" as never }), alert({ id: "w1:TARGET:1", tradeState: "WATCHING" as never })])).toEqual(["urgent", "notice"]);
  });

  it("stays quiet for paused prices, minor advisory reads, info and handled alerts", () => {
    expect(
      kinds([
        alert({ id: "a", rule: "DATA_STALE", tradeState: "WATCHING" as never }),
        alert({ id: "b", popup: false, severity: "WARNING" }),
        alert({ id: "c", severity: "INFO", tradeState: "WATCHING" as never }),
        alert({ id: "d", acknowledgedAt: new Date(NOW).toISOString() }),
      ])
    ).toEqual([]);
    // An urgent advisory read is still worth hearing, even without a popup.
    expect(kinds([alert({ id: "e", popup: false, severity: "HIGH" })])).toEqual(["notice"]);
  });

  it("a popup brought back on reconnect or after a snooze is heard", () => {
    const state = reducer(fresh(), tradeAlertsSynced({ alerts: [alert({ severity: "HIGH" })], now: NOW }));
    expect(state.sound?.kind).toBe("urgent");
  });
});
