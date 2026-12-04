import { useEffect, useRef } from "react";
import { baseApi, getToken } from "../../api/baseApi";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import { withAuthToken } from "../../utils/socketUrl";
import { reconnectDelayMs } from "../../utils/reconnect";
import { liveAccessChanged } from "../market/marketSlice";
import { socketDiag } from "../socketDiagnostics";
import {
  radarAlertReceived,
  radarOpportunityDetailReceived,
  radarSocketConnected,
  radarSocketDisconnected,
  radarSummaryReceived,
} from "./radarSlice";
import type { OpportunityResponseDto, RadarAlertDto, RadarSummaryDto, TradeAlertDto } from "../../api/types";
import { tradeAlertReceived } from "../notifications/notificationsSlice";

const RADAR_WS_URL = import.meta.env.VITE_RADAR_WS_URL || "ws://localhost:5000/ws/radar";

interface RadarAlertMessage {
  type: "radar-alert";
  data: RadarAlertDto;
}

interface RadarSummaryMessage {
  type: "radar-summary";
  data: RadarSummaryDto;
}

interface OpportunityDetailMessage {
  type: "opportunity-detail";
  data: OpportunityResponseDto;
}

/** A locked-trade alert for THIS user only (the server never broadcasts these). */
interface TradeAlertMessage {
  type: "trade-alert";
  data: TradeAlertDto;
}

interface LiveAccessMessage {
  type: "live-access";
  entitled: boolean;
}

function sendWatchSymbol(socket: WebSocket | null, symbol: string | null): void {
  if (socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ action: "watch-symbol", symbol }));
  }
}

/**
 * Opens the Options Radar push channel for the lifetime of the app - the
 * same one-connection-at-the-root pattern as useMarketSocket. Feeds three
 * things into radarSlice: alert toasts (STATE_CHANGE/SCORE_CHANGE), the full
 * ranked-opportunity summary (max loss/profit, greeks, everything - pushed on
 * connect and again on every background scan, ~3s while the market's open),
 * and - only while OpportunityDetailPage has set one via radarSymbolWatched -
 * a personalized live detail for that one symbol (risk level can change which
 * strikes get picked, not just the score, so this can't reuse the summary).
 */
export function useRadarSocket(): void {
  const dispatch = useAppDispatch();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const watchedSymbol = useAppSelector((state) => state.radar.watchedSymbol);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  // Mirrors `watchedSymbol` for the onopen handler below, which is defined
  // once inside a connection closure that outlives any single render and so
  // can't just read the hook's own `watchedSymbol` argument without going stale.
  const watchedSymbolRef = useRef(watchedSymbol);
  watchedSymbolRef.current = watchedSymbol;

  useEffect(() => {
    // The backend only accepts authenticated sockets and only pushes radar
    // output to users with their own connected Upstox account.
    if (!isAuthenticated || !getToken()) {
      return;
    }

    let cancelled = false;
    let attempt = 0;

    const connect = () => {
      // Re-read on every attempt - a refreshed login must be picked up, and an expired one must stop the loop.
      const token = getToken();
      if (!token) return;
      const url = withAuthToken(RADAR_WS_URL, token);
      socketDiag.connecting("radar", url);
      const socket = new WebSocket(url);
      socketRef.current = socket;

      socket.onopen = () => {
        attempt = 0;
        socketDiag.opened("radar");
        dispatch(radarSocketConnected());
        // Catch up on locked-trade alerts persisted while this tab was offline.
        dispatch(baseApi.util.invalidateTags(["TradeAlerts", "Trades"]));
        // A reconnect must not silently drop whatever symbol was being
        // watched - re-announce it.
        sendWatchSymbol(socket, watchedSymbolRef.current);
      };

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data as string) as RadarAlertMessage | RadarSummaryMessage | OpportunityDetailMessage | LiveAccessMessage | TradeAlertMessage;
          socketDiag.frame("radar", message.type, 0, message.type === "live-access" ? message.entitled : undefined);
          if (message.type === "live-access") {
            // Same signal as the market socket - keeps LiveDataGate right even if that socket is down.
            dispatch(liveAccessChanged(message.entitled));
          } else if (message.type === "radar-alert") {
            dispatch(radarAlertReceived(message.data));
          } else if (message.type === "radar-summary") {
            dispatch(radarSummaryReceived(message.data));
          } else if (message.type === "opportunity-detail") {
            dispatch(radarOpportunityDetailReceived(message.data));
          } else if (message.type === "trade-alert") {
            dispatch(tradeAlertReceived({ alert: message.data }));
            dispatch(baseApi.util.invalidateTags(["TradeAlerts", "Trades"]));
          }
        } catch {
          // Ignore malformed frames.
        }
      };

      socket.onclose = (event) => {
        socketDiag.closed("radar", event.code, event.reason);
        dispatch(radarSocketDisconnected());
        if (socketRef.current === socket) {
          socketRef.current = null;
        }
        if (!cancelled) {
          reconnectTimer.current = setTimeout(connect, reconnectDelayMs(attempt++));
        }
      };

      socket.onerror = () => {
        socket.close();
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer.current) {
        clearTimeout(reconnectTimer.current);
      }
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [dispatch, isAuthenticated]);

  // Tells the already-open socket whenever OpportunityDetailPage changes
  // (or clears) which symbol it wants live updates for.
  useEffect(() => {
    sendWatchSymbol(socketRef.current, watchedSymbol);
  }, [watchedSymbol]);
}
