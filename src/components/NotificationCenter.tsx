import { useEffect, useRef } from "react";
import { Dialog } from "./Dialog";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { useGetTradeAlertPrefsQuery, useGetTradeAlertsQuery } from "../api/tradeAlertsApi";
import { popupSeverityChanged, toastClosed, toastsCleared, tradeAlertsSynced, SEVERITY_RANK } from "../features/notifications/notificationsSlice";
import { TradeAlertCard } from "./TradeAlertCard";
import { playAlertSound, unlockAlertSoundOnInteraction, useTitleFlash } from "../features/notifications/attention";
import { radarAlertWorthASound } from "../features/notifications/radarAlertSound";
import { radarApi } from "../api/radarApi";
import { baseApi } from "../api/baseApi";
import type { RootState } from "../app/store";

/** The viewer's stock selection if it's already cached (the Radar loads it) - read, never fetched from here. */
const selectCachedSelection = radarApi.endpoints.getRadarSelection.select();
const cachedSelection = (state: RootState) => (baseApi.reducerPath in state ? selectCachedSelection(state).data : undefined);

/** Unread locked-trade alerts - shared cache for the popups and the sidebar badge. */
export const UNREAD_ALERTS_ARGS = { unreadOnly: true, pageSize: 50 } as const;
// Live alerts come over the radar socket (which also refreshes this list); the poll is only a backstop.
const ALERTS_BACKSTOP_MS = 2 * 60_000;



/**
 * App-wide popups for locked-trade alerts - mounted once next to the
 * sidebar, so they show on every page. Live alerts arrive over the radar
 * websocket (useRadarSocket); this component also syncs persisted unread
 * alerts on load/reconnect and brings snoozed ones back when their snooze
 * ends. Alerts are presented one at a time in a centered dialog and remain
 * visible until the user closes them or chooses an action.
 */
export function NotificationCenter() {
  const dispatch = useAppDispatch();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const toasts = useAppSelector((state) => state.notifications.toasts);
  // The server's own word (from the live radar feed) - no browser-clock guessing.
  const marketClosed = useAppSelector((state) => state.radar?.summary?.isMarketOpen === false);
  const { data } = useGetTradeAlertsQuery(UNREAD_ALERTS_ARGS, { skip: !isAuthenticated, skipPollingIfUnfocused: true, pollingInterval: ALERTS_BACKSTOP_MS });
  const { data: prefs } = useGetTradeAlertPrefsQuery(undefined, { skip: !isAuthenticated });
  const desktopShown = useRef(new Set<string>());
  const sound = useAppSelector((state) => state.notifications.sound);
  const heard = useRef(sound?.seq ?? 0);

  // Browsers mute audio until the first click or key press - unlock it then, so later alerts can be heard.
  useEffect(() => unlockAlertSoundOnInteraction(), []);

  // A new alert: a sound (stronger for a popup that needs action). Each one plays once.
  useEffect(() => {
    if (!sound || sound.seq === heard.current) return;
    heard.current = sound.seq;
    if (isAuthenticated) playAlertSound(sound.kind);
  }, [sound, isAuthenticated]);

  // A radar alert the viewer asked for in Configurations (a setup turning Ready on their stocks, a high-impact event):
  // the soft notice tone. Alerts already listed when this mounted (loaded history) never ring.
  const latestRadarAlert = useAppSelector((state) => state.radar?.alerts?.[0]);
  const notificationPrefs = useAppSelector((state) => state.localSettings?.notifications);
  const selection = useAppSelector(cachedSelection);
  const heardRadar = useRef(latestRadarAlert?.id ?? null);
  useEffect(() => {
    if (!latestRadarAlert || latestRadarAlert.id === heardRadar.current) return;
    heardRadar.current = latestRadarAlert.id;
    if (!isAuthenticated || !notificationPrefs) return;
    const picked = selection && selection.mode === "CUSTOM" ? new Set(selection.symbols) : null;
    if (radarAlertWorthASound(latestRadarAlert, notificationPrefs, (symbol) => !picked || picked.has(symbol))) playAlertSound("notice");
  }, [latestRadarAlert, notificationPrefs, selection, isAuthenticated]);

  useEffect(() => {
    if (prefs) dispatch(popupSeverityChanged(prefs.prefs.popupMinSeverity));
  }, [prefs, dispatch]);

  useEffect(() => {
    // An older backend has no alert list - nothing to sync, never a crash.
    const alerts = Array.isArray(data?.items) ? data.items : null;
    if (!alerts) return;
    dispatch(tradeAlertsSynced({ alerts }));
    // Snoozes end between fetches too.
    const timer = setInterval(() => dispatch(tradeAlertsSynced({ alerts })), 30_000);
    return () => clearInterval(timer);
  }, [data, dispatch]);

  // Urgent alerts while the tab is in the background: a browser notification,
  // only if the user chose that channel and granted permission. Nothing is sent outside the browser.
  const browserChannel = prefs?.prefs.channels?.browser ?? false;
  useEffect(() => {
    if (!browserChannel || typeof Notification === "undefined" || Notification.permission !== "granted" || !document.hidden) return;
    for (const toast of toasts) {
      if (SEVERITY_RANK[toast.severity] < SEVERITY_RANK.HIGH || desktopShown.current.has(toast.id)) continue;
      desktopShown.current.add(toast.id);
      try {
        new Notification(toast.title, { body: toast.message, tag: toast.id });
      } catch {
        // Some browsers only allow notifications from a service worker.
      }
    }
  }, [toasts, browserChannel]);

  // A popup waiting while the tab is in the background: the tab title flashes until it's seen.
  const waiting = isAuthenticated && !marketClosed && toasts.length > 0 ? `${toasts.length > 1 ? `${toasts.length} trade alerts` : "Trade alert"} - TradeBuddy` : null;
  useTitleFlash(waiting);

  // Market closed: no trade popups. What the session raised stays in Alerts.
  useEffect(() => {
    if (marketClosed && toasts.length > 0) dispatch(toastsCleared());
  }, [marketClosed, toasts.length, dispatch]);

  if (!isAuthenticated || marketClosed || toasts.length === 0) return null;

  // Show one alert at a time, highest severity first. Keep it visible until reviewed.
  const active = [...toasts].sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity])[0];
  const close = () => dispatch(toastClosed(active.id));
  return (
    <Dialog key={active.id} title={active.severity === "CRITICAL" ? "Critical trade alert" : "Trade alert"}
      subtitle={`${toasts.length > 1 ? `${toasts.length} alerts to review · ` : ""}Review the change, then choose your next step.`}
      role="alertdialog" width={720} onClose={close}
      footer={<span className="text-xs text-ink-muted">Closing this popup keeps the alert in Alerts. No order is placed.</span>}>
      <TradeAlertCard alert={active} prominent onDone={close} />
    </Dialog>
  );
}
