/**
 * Reconnect delay for the app's websockets: 3s, 6s, 12s ... capped at 30s,
 * with jitter so many tabs don't reconnect in lockstep after a server restart.
 * A rejected handshake (e.g. an expired token -> HTTP 401) looks like any
 * other close to the browser, so backing off is what stops a hot retry loop.
 */
export function reconnectDelayMs(attempt: number): number {
  const base = Math.min(30_000, 3_000 * 2 ** Math.max(0, attempt));
  return Math.round(base * (0.8 + Math.random() * 0.4));
}
