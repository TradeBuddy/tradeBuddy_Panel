import { useEffect, useRef, useState } from "react";
import { getToken } from "../../api/baseApi";
import { withAuthToken } from "../../utils/socketUrl";
import { reconnectDelayMs } from "../../utils/reconnect";
import type { AdminUsersOverview } from "../../api/adminApi";

/**
 * Live feed for the admin "CCTV" user panel. Connects to /ws/admin (admin-only on the
 * backend) and receives a full board snapshot every few seconds. Keeps its state local -
 * this screen is self-contained, it doesn't need the global store.
 */
const ADMIN_WS_URL =
  (import.meta.env.VITE_ADMIN_WS_URL as string | undefined) ||
  ((import.meta.env.VITE_WS_URL as string | undefined)?.replace(/\/ws\/[^?]*/, "/ws/admin")) ||
  "ws://localhost:5000/ws/admin";

interface OverviewMessage {
  type: "users-overview";
  data: AdminUsersOverview;
}

/** `since` (ISO time) limits the board to trades entered from then on; null = all time. */
export function useAdminUsersSocket(since: string | null = null): { overview: AdminUsersOverview | null; connected: boolean } {
  const [overview, setOverview] = useState<AdminUsersOverview | null>(null);
  const [connected, setConnected] = useState(false);
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    let attempt = 0;

    const connect = () => {
      const token = getToken();
      if (!token) return;
      const url = since ? `${ADMIN_WS_URL}${ADMIN_WS_URL.includes("?") ? "&" : "?"}since=${encodeURIComponent(since)}` : ADMIN_WS_URL;
      const socket = new WebSocket(withAuthToken(url, token));
      socketRef.current = socket;

      socket.onopen = () => {
        attempt = 0;
        setConnected(true);
        try {
          socket.send(JSON.stringify({ action: "refresh" }));
        } catch {
          /* ignore */
        }
      };

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data as string) as OverviewMessage | { type: string };
          if (message.type === "users-overview") setOverview((message as OverviewMessage).data);
        } catch {
          /* ignore malformed frames */
        }
      };

      socket.onclose = () => {
        setConnected(false);
        if (socketRef.current === socket) socketRef.current = null;
        if (!cancelled) reconnectTimer.current = setTimeout(connect, reconnectDelayMs(attempt++));
      };

      socket.onerror = () => {
        try {
          socket.close();
        } catch {
          /* ignore */
        }
      };
    };

    setOverview(null); // a new period: don't show the previous period's board meanwhile
    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [since]);

  return { overview, connected };
}
