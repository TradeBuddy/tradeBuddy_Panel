import type { RadarAlertDto } from "../../api/types";
import type { NotificationPrefs } from "../settings/localSettingsSlice";

/** Older than this, a radar alert is history being loaded, not news - no sound. */
export const RADAR_ALERT_FRESH_MS = 2 * 60_000;

/**
 * Whether a radar alert is worth the "notice" tone for this viewer. Radar alerts go to everyone for every stock, so only
 * the ones their Configurations ask for sound: a setup turning Ready on one of their stocks (Ready opportunity) and a
 * high-impact event (High event risk). Status shuffles and score drips stay silent - listed in Alerts, never rung.
 */
export function radarAlertWorthASound(alert: RadarAlertDto, prefs: NotificationPrefs, inSelection: (symbol: string) => boolean, now = Date.now()): boolean {
  const at = Date.parse(alert.timestamp);
  if (!Number.isFinite(at) || now - at > RADAR_ALERT_FRESH_MS) return false;
  if (alert.type === "STATE_CHANGE") return prefs.readyOpportunity && alert.newState === "READY" && inSelection(alert.underlyingSymbol);
  if (alert.type === "EVENT_ALERT") return prefs.highEventRisk;
  return false;
}
