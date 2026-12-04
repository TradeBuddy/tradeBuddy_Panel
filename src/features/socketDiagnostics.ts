import { useSyncExternalStore } from "react";

/**
 * Live socket diagnostics - deliberately outside Redux (it changes on every
 * frame and only the diagnostics panel reads it). Records, per socket: the
 * URL (token removed), state, frames by type, last frame / tick time, and
 * the last close code - enough to see from the UI exactly where live data stops.
 */
export type SocketName = "market" | "radar";

export interface SocketDiag {
  url: string | null;
  state: "idle" | "connecting" | "open" | "closed";
  opens: number;
  frames: Record<string, number>;
  lastFrameAt: number | null;
  lastTickAt: number | null;
  ticksReceived: number;
  entitled: boolean | null;
  lastClose: { code: number; reason: string; at: number } | null;
}

const empty = (): SocketDiag => ({ url: null, state: "idle", opens: 0, frames: {}, lastFrameAt: null, lastTickAt: null, ticksReceived: 0, entitled: null, lastClose: null });
let snapshot: Record<SocketName, SocketDiag> = { market: empty(), radar: empty() };
const listeners = new Set<() => void>();
let scheduled = false;

function update(name: SocketName, patch: (current: SocketDiag) => Partial<SocketDiag>): void {
  snapshot = { ...snapshot, [name]: { ...snapshot[name], ...patch(snapshot[name]) } };
  // Coalesce bursts of frames into one render.
  if (!scheduled) {
    scheduled = true;
    setTimeout(() => {
      scheduled = false;
      listeners.forEach((listener) => listener());
    }, 250);
  }
}

const redact = (url: string) => url.replace(/([?&]token=)[^&]+/, "$1…");

export const socketDiag = {
  connecting: (name: SocketName, url: string) => update(name, () => ({ url: redact(url), state: "connecting" })),
  opened: (name: SocketName) => update(name, (c) => ({ state: "open", opens: c.opens + 1 })),
  frame: (name: SocketName, type: string, ticks = 0, entitled?: boolean) =>
    update(name, (c) => ({
      frames: { ...c.frames, [type]: (c.frames[type] ?? 0) + 1 },
      lastFrameAt: Date.now(),
      ...(ticks > 0 ? { lastTickAt: Date.now(), ticksReceived: c.ticksReceived + ticks } : {}),
      ...(entitled !== undefined ? { entitled } : {}),
    })),
  closed: (name: SocketName, code: number, reason: string) => update(name, () => ({ state: "closed", lastClose: { code, reason, at: Date.now() } })),
};

export function useSocketDiagnostics(): Record<SocketName, SocketDiag> {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => snapshot
  );
}
