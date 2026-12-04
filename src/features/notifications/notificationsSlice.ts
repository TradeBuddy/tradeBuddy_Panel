import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { AlertSeverity, TradeAlertDto } from "../../api/types";

/**
 * Locked-trade popups. The server is the source of truth (persisted alerts,
 * read/ack state); this slice only decides what pops up right now. Alerts
 * are de-duplicated by their stable id, so a websocket redelivery or the
 * reconnect sync never shows the same alert twice.
 */

const SEEN_KEY = "tradebuddy.poppedAlerts";
const MAX_SEEN = 300;
const MAX_TOASTS = 4;

function loadSeen(): string[] {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    return raw ? (JSON.parse(raw) as string[]).slice(-MAX_SEEN) : [];
  } catch {
    return [];
  }
}

function saveSeen(ids: string[]): void {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(ids.slice(-MAX_SEEN)));
  } catch {
    // Storage blocked (private mode) - popups still work for this session.
  }
}

export const SEVERITY_RANK: Record<AlertSeverity, number> = { INFO: 0, WARNING: 1, HIGH: 2, CRITICAL: 3 };

interface NotificationsState {
  toasts: TradeAlertDto[];
  /** Alert ids already popped (persisted) - an alert pops at most once unless snoozed. */
  seen: string[];
  /** Minimum severity that pops up (from the user's alert preferences). */
  popupMinSeverity: AlertSeverity;
  /** Bumped by every live alert, so the bell and lists know to refetch. */
  liveCount: number;
  /** The latest alert that should be heard - `seq` changes each time; NotificationCenter plays it. */
  sound?: { seq: number; kind: "urgent" | "notice" } | null;
  /** Alert ids already sounded this session - a redelivery never sounds twice. */
  sounded?: string[];
}

const initialState: NotificationsState = { toasts: [], seen: loadSeen(), popupMinSeverity: "WARNING", liveCount: 0, sound: null, sounded: [] };

/**
 * A new alert the user gets notified about (the Alerts badge), so it's worth a sound even when it doesn't pop up.
 * Quiet: alerts already handled, paused-price notices, and advisory reads below HIGH (odds fell, score dipped...).
 */
function shouldNotice(alert: TradeAlertDto, now: number): boolean {
  if (alert.readAt || alert.resolvedAt || alert.acknowledgedAt || alert.dismissedAt) return false;
  if (alert.rule === "DATA_STALE") return false;
  if (alert.snoozedUntil && new Date(alert.snoozedUntil).getTime() > now) return false;
  if (alert.popup === false && SEVERITY_RANK[alert.severity] < SEVERITY_RANK.HIGH) return false;
  return SEVERITY_RANK[alert.severity] >= SEVERITY_RANK.WARNING;
}

function ring(state: NotificationsState, kind: "urgent" | "notice", ids: string[]): void {
  state.sounded = [...(state.sounded ?? []), ...ids].slice(-MAX_SEEN);
  state.sound = { seq: (state.sound?.seq ?? 0) + 1, kind };
}

function shouldPop(state: NotificationsState, alert: TradeAlertDto, now: number): boolean {
  if (alert.resolvedAt || alert.acknowledgedAt || alert.dismissedAt) return false;
  // Paused prices ask nothing of the position - shown in Alerts, never popped (older servers still flag them).
  if (alert.rule === "DATA_STALE") return false;
  // Popups are for positions you bought. A watchlist setup's alert is a notification (badge, Alerts page), never a popup.
  if (alert.tradeState !== "ENTERED") return false;
  // The server marks advisory reads (odds fell, score dipped, premium lagging...): listed and on the timeline, never popped.
  if (alert.popup === false) return false;
  // Routine hold/watch updates stay in Alerts; urgent safety warnings still interrupt.
  if (["HOLD", "WATCH"].includes(alert.recommendation ?? "") && SEVERITY_RANK[alert.severity] < SEVERITY_RANK.HIGH) return false;
  if (alert.snoozedUntil && new Date(alert.snoozedUntil).getTime() > now) return false;
  if (state.toasts.some((toast) => toast.id === alert.id)) return false;
  return SEVERITY_RANK[alert.severity] >= SEVERITY_RANK[state.popupMinSeverity];
}

function push(state: NotificationsState, alert: TradeAlertDto): void {
  state.toasts = [alert, ...state.toasts].sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]).slice(0, MAX_TOASTS);
  if (!state.seen.includes(alert.id)) {
    state.seen = [...state.seen, alert.id].slice(-MAX_SEEN);
    saveSeen(state.seen);
  }
  if (alert.snoozedUntil) {
    const key = `${alert.id}:snooze:${alert.snoozedUntil}`;
    if (!state.seen.includes(key)) {
      state.seen = [...state.seen, key].slice(-MAX_SEEN);
      saveSeen(state.seen);
    }
  }
}

const notificationsSlice = createSlice({
  name: "notifications",
  initialState,
  reducers: {
    /** A live push over the websocket. */
    tradeAlertReceived: (state, action: PayloadAction<{ alert: TradeAlertDto; now?: number }>) => {
      state.liveCount++;
      const { alert } = action.payload;
      const now = action.payload.now ?? Date.now();
      if (state.seen.includes(alert.id)) return;
      const firstTime = !(state.sounded ?? []).includes(alert.id);
      if (shouldPop(state, alert, now)) {
        push(state, alert);
        if (firstTime) ring(state, "urgent", [alert.id]);
      } else if (firstTime && shouldNotice(alert, now)) ring(state, "notice", [alert.id]);
    },
    /**
     * Unread alerts fetched from the server (on load / reconnect). Recent
     * urgent ones that never popped are shown; snoozed ones come back once
     * their snooze ends. Older or minor ones only count in the bell.
     */
    tradeAlertsSynced: (state, action: PayloadAction<{ alerts: TradeAlertDto[]; now?: number }>) => {
      const now = action.payload.now ?? Date.now();
      const updates = new Map(action.payload.alerts.map((alert) => [alert.id, alert]));
      const pending = state.toasts.filter((toast) => {
        const latest = updates.get(toast.id);
        return !latest || (!latest.resolvedAt && !latest.acknowledgedAt && !latest.dismissedAt && !(latest.snoozedUntil && Date.parse(latest.snoozedUntil) > now));
      });
      if (pending.length !== state.toasts.length) state.toasts = pending;
      const popped: string[] = [];
      for (const alert of action.payload.alerts) {
        if (alert.readAt) continue;
        const snoozeOver = !!alert.snoozedUntil && new Date(alert.snoozedUntil).getTime() <= now && !state.seen.includes(`${alert.id}:snooze:${alert.snoozedUntil}`);
        const recentUrgent = !state.seen.includes(alert.id) && SEVERITY_RANK[alert.severity] >= SEVERITY_RANK.HIGH && now - new Date(alert.createdAt).getTime() < 30 * 60_000;
        if ((snoozeOver || recentUrgent) && shouldPop(state, alert, now)) {
          push(state, alert);
          popped.push(alert.id);
        }
      }
      // A popup brought back (snooze over) or caught up on reconnect is heard like a live one.
      if (popped.length) ring(state, "urgent", popped);
    },
    /** The market closed: popups from the session are dropped (they stay in Alerts) so none bursts out at the next open. */
    toastsCleared: (state) => {
      state.toasts = [];
    },
    toastClosed: (state, action: PayloadAction<string>) => {
      state.toasts = state.toasts.filter((toast) => toast.id !== action.payload);
    },
    popupSeverityChanged: (state, action: PayloadAction<AlertSeverity>) => {
      state.popupMinSeverity = action.payload;
    },
  },
});

export const { tradeAlertReceived, tradeAlertsSynced, toastClosed, toastsCleared, popupSeverityChanged } = notificationsSlice.actions;
export default notificationsSlice.reducer;
