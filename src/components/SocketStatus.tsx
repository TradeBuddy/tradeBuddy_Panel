import { useState } from "react";
import { useFeedHealth } from "../features/market/useFeedHealth";
import { useSocketDiagnostics, type SocketDiag } from "../features/socketDiagnostics";

const seconds = (ms: number | null) => (ms === null ? "since page load" : `for ${Math.round(ms / 1000)}s`);
const ago = (at: number | null) => (at === null ? "never" : `${Math.max(0, Math.round((Date.now() - at) / 1000))}s ago`);

/** Plain-language verdict: where exactly live data stops. */
export function diagnose(market: SocketDiag, radar: SocketDiag, sessionOpen: boolean): string {
  if (market.state !== "open" && market.lastClose) {
    return market.opens === 0
      ? `Can't open the market socket (close code ${market.lastClose.code}) - server unreachable, or the login was rejected. Log out and back in; check the server is up.`
      : `Market socket dropped (close code ${market.lastClose.code}) - reconnecting.`;
  }
  if (market.state !== "open") return "Market socket is still connecting.";
  if (market.entitled === false) return "Connected, but the server says live data is off - the central Upstox account (Admin dashboard) needs to be connected.";
  if (!sessionOpen) return "Market is closed - no ticks are expected.";
  if (market.ticksReceived === 0) return "Connected and entitled, but the server has sent no prices at all - its Upstox feed isn't streaming (server-side: restart it / check its Upstox feed logs).";
  if (market.lastTickAt && Date.now() - market.lastTickAt > 20_000) return "Prices were arriving but stopped - the server's Upstox feed stalled (server-side).";
  if (radar.state !== "open") return "Prices are live; the radar socket is reconnecting.";
  return "Everything is live.";
}

function Row({ label, diag }: { label: string; diag: SocketDiag }) {
  return (
    <div className="socket-diag-row">
      <strong>{label}</strong>
      <span>State: {diag.state} · opened {diag.opens}x · entitled: {diag.entitled === null ? "unknown" : String(diag.entitled)}</span>
      <span>Frames: {Object.entries(diag.frames).map(([type, count]) => `${type} ${count}`).join(" · ") || "none"}</span>
      <span>Last frame {ago(diag.lastFrameAt)}{label === "Market feed" ? ` · last tick ${ago(diag.lastTickAt)} · ${diag.ticksReceived} ticks` : ""}</span>
      {diag.lastClose && <span>Last close: code {diag.lastClose.code}{diag.lastClose.reason ? ` (${diag.lastClose.reason})` : ""} {ago(diag.lastClose.at)}</span>}
      <code>{diag.url ?? "not started"}</code>
    </div>
  );
}

/**
 * One honest pill for the whole live pipeline - "Live" only while ticks are
 * actually arriving. Click it for per-socket diagnostics and a verdict.
 */
export function SocketStatus({ placement = "down" }: { placement?: "up" | "down" }) {
  const health = useFeedHealth();
  const diag = useSocketDiagnostics();
  const [open, setOpen] = useState(false);
  const [tone, text, title] =
    health.kind === "live"
      ? ["live", "Live", "Ticks arriving from the market feed"]
      : health.kind === "stalled"
        ? ["down", `No ticks ${seconds(health.lastTickAgoMs)}`, "Sockets are connected and you have access, but no prices are arriving"]
        : health.kind === "closed"
          ? ["locked", "Market closed", "Outside NSE hours (09:15-15:30 IST, Mon-Fri)"]
          : health.kind === "locked"
            ? ["locked", "Live data offline", "The central Upstox account is offline - contact your admin"]
            : ["down", "Reconnecting…", "A live socket is down - retrying with backoff"];

  return (
    <span className="socket-status">
      <button type="button" className={`socket-pill ${tone}`} title={`${title} - click for details`} onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <i />
        <span role="status" aria-live="polite">{text}</span>
      </button>
      {open && (
        <div className={`socket-diag ${placement}`} role="dialog" aria-label="Live connection diagnostics">
          <p className="socket-diag-verdict">{diagnose(diag.market, diag.radar, health.kind !== "closed")}</p>
          <Row label="Market feed" diag={diag.market} />
          <Row label="Radar feed" diag={diag.radar} />
        </div>
      )}
    </span>
  );
}
