/** "12s ago" / "4m ago" - how old a Radar computation is, so a stale card never looks live. */
export function ageLabel(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "unknown age";
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  return `${Math.round(minutes / 60)}h ago`;
}

/** Older than this and a live card is flagged as possibly stale. */
export const STALE_AFTER_MS = 30_000;

export function isStaleIso(iso: string | null | undefined, now = Date.now()): boolean {
  return !iso || now - new Date(iso).getTime() > STALE_AFTER_MS;
}
