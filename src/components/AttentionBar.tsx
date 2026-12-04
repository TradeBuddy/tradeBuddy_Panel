import { useState } from "react";
import { AlertTriangle, ArrowRight, CheckCircle2, X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useAppSelector } from "../app/hooks";
import { LOCKED_LOOKUP_ARGS, useGetLockedTradesQuery } from "../api/tradesApi";
import { ATTENTION_ACTION, STATUS_META, attentionRank, label, needsAttention } from "../features/lockedTrades/format";

const DISMISSED_KEY = "tradebuddy.attentionDismissed";
const MAX_CHIPS = 3;

const BAR_TONE = {
  bad: "border-loss/40 bg-loss-soft text-loss dark:bg-rose-950/80 dark:text-rose-200 dark:border-rose-500/40",
  warn: "border-warn/50 bg-warn-soft text-ink dark:bg-amber-950/75 dark:text-amber-100 dark:border-amber-500/40",
  good: "border-profit/40 bg-profit-soft text-ink dark:bg-emerald-950/75 dark:text-emerald-100 dark:border-emerald-500/40",
} as const;

function readDismissed(): string | null {
  try {
    return localStorage.getItem(DISMISSED_KEY);
  } catch {
    return null;
  }
}

/**
 * A notice bar on every screen while any locked trade needs the user -
 * review required, invalid, target reached, stale data, expiry close,
 * weakening, or an unacknowledged urgent alert. Dismissing hides it only
 * until the set of trades or their states changes, so a new problem always
 * shows again.
 */
export function AttentionBar() {
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const { pathname } = useLocation();
  const hidden = !isAuthenticated || pathname === "/login" || pathname.startsWith("/onboarding");
  // A slow backstop only: trade alerts arrive over the socket and refresh this at once, and the pages that show
  // trades poll the same cached query faster (RTK uses the shortest interval among subscribers).
  const { data } = useGetLockedTradesQuery(LOCKED_LOOKUP_ARGS, { skip: hidden, skipPollingIfUnfocused: true, pollingInterval: 60_000 });
  const [dismissed, setDismissed] = useState<string | null>(readDismissed);

  const items = (data?.items ?? []).filter(needsAttention).sort((a, b) => attentionRank(a) - attentionRank(b));
  const signature = items.map((trade) => `${trade.id}:${trade.monitorStatus}:${trade.pendingSeverity ?? ""}`).join("|");
  if (hidden || items.length === 0 || dismissed === signature) return null;

  const tones = items.map((trade) => STATUS_META[trade.monitorStatus]?.tone);
  const tone = items.some((trade) => trade.pendingSeverity === "CRITICAL") || tones.includes("bad") ? "bad" : tones.every((t) => t === "good") ? "good" : "warn";
  const Icon = tone === "good" ? CheckCircle2 : AlertTriangle;
  const dismiss = () => {
    setDismissed(signature);
    try {
      localStorage.setItem(DISMISSED_KEY, signature);
    } catch {
      // Storage blocked - it just stays dismissed for this visit.
    }
  };

  return (
    <div className={`sticky top-0 z-40 border-b px-4 py-2 md:px-6 ${BAR_TONE[tone]}`} role="status" aria-label="Locked trades needing attention">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="flex items-center gap-1.5 text-xs font-bold">
          <Icon size={15} aria-hidden />
          {items.length === 1 ? "1 locked trade needs your attention" : `${items.length} locked trades need your attention`}
        </span>
        <span className="flex flex-wrap items-center gap-1.5">
          {items.slice(0, MAX_CHIPS).map((trade) => (
            <Link
              key={trade.id}
              to={`/trades/${trade.id}`}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-surface/90 px-2 py-0.5 text-2xs font-semibold text-ink no-underline hover:bg-surface"
            >
              <strong>{trade.underlyingSymbol}</strong> {label(trade.strategy)} · {ATTENTION_ACTION[trade.monitorStatus] ?? `${label(trade.pendingSeverity ?? "")} alert`}
            </Link>
          ))}
          {items.length > MAX_CHIPS && <span className="text-2xs font-semibold">+{items.length - MAX_CHIPS} more</span>}
        </span>
        <span className="ml-auto flex items-center gap-2">
          {pathname !== "/trades" && (
            <Link to="/trades" className="inline-flex items-center gap-1 text-2xs font-bold text-primary no-underline hover:underline">
              Review all <ArrowRight size={12} aria-hidden />
            </Link>
          )}
          <button type="button" className="cursor-pointer border-0 bg-transparent rounded p-0.5 text-ink-muted hover:text-ink" aria-label="Hide until something changes" title="Hide until something changes" onClick={dismiss}>
            <X size={14} />
          </button>
        </span>
      </div>
    </div>
  );
}
