import { useEffect, useRef } from "react";
import { getToken } from "../../api/baseApi";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import { withAuthToken } from "../../utils/socketUrl";
import { reconnectDelayMs } from "../../utils/reconnect";
import { socketDiag } from "../socketDiagnostics";
import { feedStatusReceived, liveAccessChanged, socketConnected, socketDisconnected, ticksReceived, type ServerFeedStatus } from "./marketSlice";
import type { MarketTickWire } from "../../api/types";

const WS_URL = import.meta.env.VITE_WS_URL || "ws://localhost:5000/ws/market-data";

interface MarketTicksMessage {
  type: "market-ticks";
  ticks: MarketTickWire[];
}

interface LiveAccessMessage {
  type: "live-access";
  entitled: boolean;
}

/** The server's read of its Upstox feed, every few seconds (entitled clients only). */
interface FeedStatusMessage {
  type: "feed-status";
  data: ServerFeedStatus;
}

/**
 * Opens exactly one websocket connection while logged in (call this once, at
 * the root) and feeds every incoming tick into marketSlice. Every component
 * just reads from that shared slice - no per-component connections, no REST
 * polling for live prices.
 *
 * The server only streams ticks to users with their own connected Upstox
 * account and says so with a `live-access` frame; see liveAccessChanged.
 */
export function useMarketSocket(): void {
  const dispatch = useAppDispatch();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isAuthenticated || !getToken()) {
      return;
    }

    let socket: WebSocket | null = null;
    let cancelled = false;
    let attempt = 0;

    const connect = () => {
      // Re-read on every attempt - a refreshed login must be picked up, and an expired one must stop the loop.
      const token = getToken();
      if (!token) return;
      const url = withAuthToken(WS_URL, token);
      socketDiag.connecting("market", url);
      socket = new WebSocket(url);

      socket.onopen = () => {
        attempt = 0;
        socketDiag.opened("market");
        dispatch(socketConnected());
      };

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data as string) as MarketTicksMessage | LiveAccessMessage | FeedStatusMessage;
          socketDiag.frame("market", message.type, message.type === "market-ticks" ? message.ticks.length : 0, message.type === "live-access" ? message.entitled : undefined);
          if (message.type === "market-ticks") {
            dispatch(ticksReceived(message.ticks));
          } else if (message.type === "live-access") {
            dispatch(liveAccessChanged(message.entitled));
          } else if (message.type === "feed-status" && message.data) {
            dispatch(feedStatusReceived(message.data));
          }
        } catch {
          // Ignore malformed frames.
        }
      };

      socket.onclose = (event) => {
        socketDiag.closed("market", event.code, event.reason);
        dispatch(socketDisconnected());
        if (!cancelled) {
          reconnectTimer.current = setTimeout(connect, reconnectDelayMs(attempt++));
        }
      };

      socket.onerror = () => {
        socket?.close();
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer.current) {
        clearTimeout(reconnectTimer.current);
      }
      socket?.close();
    };
  }, [dispatch, isAuthenticated]);
}
