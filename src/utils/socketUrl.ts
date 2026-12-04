/**
 * A socket URL given as a path ("/backend/ws/radar") belongs to the server the page came from - ws:// on http,
 * wss:// on https. That way the same setting works on localhost, any LAN address and the production domain.
 */
export function resolveSocketUrl(url: string): string {
  if (!url.startsWith("/") || typeof window === "undefined") return url;
  const scheme = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${scheme}//${window.location.host}${url}`;
}

/**
 * Browsers can't set headers on a websocket handshake, so the login JWT rides
 * along as `?token=` - the backend authenticates the upgrade with it and only
 * streams live data to users with their own connected Upstox account.
 */
export function withAuthToken(baseUrl: string, token: string): string {
  const url = resolveSocketUrl(baseUrl);
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}token=${encodeURIComponent(token)}`;
}
