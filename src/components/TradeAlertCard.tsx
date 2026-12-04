import { RecommendationSteps } from "./RecommendationSteps";
import { InfoTip } from "./InfoTip";
import { adviceGuide } from "../features/guide/glossary";
import type { ReactNode } from "react";
import { AlertTriangle, BellRing, Check, Clock, ExternalLink, Info, Scale, ShieldAlert, X } from "lucide-react";
import { Link } from "react-router-dom";
import type { AlertSeverity, TradeAlertDto } from "../api/types";
import { useAcknowledgeTradeAlertMutation, useDismissTradeAlertMutation, useMarkTradeAlertReadMutation, useSnoozeTradeAlertMutation } from "../api/tradeAlertsApi";
import { TONE_CLASS, dateTime, label, lockTitle, percent, price, recommendationMeta, signedMoney } from "../features/lockedTrades/format";

const ICON: Record<AlertSeverity, typeof Info> = { INFO: Info, WARNING: BellRing, HIGH: AlertTriangle, CRITICAL: ShieldAlert };

const SEVERITY_CARD_ACCENT: Record<AlertSeverity, string> = {
  CRITICAL: "border-l-rose-500 bg-white dark:border-[#272c38]/90 dark:border-l-rose-500 dark:bg-[#171b24]",
  HIGH: "border-l-amber-500 bg-white dark:border-[#272c38]/90 dark:border-l-amber-500 dark:bg-[#171b24]",
  WARNING: "border-l-blue-500 bg-white dark:border-[#272c38]/90 dark:border-l-blue-500 dark:bg-[#171b24]",
  INFO: "border-l-slate-400 bg-white dark:border-[#272c38]/90 dark:border-l-slate-500 dark:bg-[#171b24]",
};

const SEVERITY_BADGE_STYLE: Record<AlertSeverity, string> = {
  CRITICAL: "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300",
  HIGH: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300",
  WARNING: "border-blue-400 bg-blue-50 text-blue-800 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-400",
  INFO: "border-slate-300 bg-slate-100 text-slate-700 dark:border-[#363d4d] dark:bg-slate-800/80 dark:text-slate-300",
};

const SEVERITY_ICON_BOX: Record<AlertSeverity, string> = {
  CRITICAL: "border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300",
  HIGH: "border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300",
  WARNING: "border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-400",
  INFO: "border-slate-200 bg-slate-100 text-slate-600 dark:border-[#363d4d] dark:bg-slate-800 dark:text-slate-300",
};

const pair = (alert: TradeAlertDto, key: string) => alert.values?.[key] ?? null;

function MetricPod({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex flex-col justify-between rounded-lg border border-slate-200/85 bg-slate-50/80 px-2.5 py-2 dark:border-[#272c38]/90 dark:bg-[#12151c]">
      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">{name}</span>
      <span className="mt-0.5 text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100">{children}</span>
    </div>
  );
}

/**
 * A locked-position alert: what the position is, how the model's view and
 * confidence moved, the recommendation, price, P&L and why - with the
 * actions to review, compare, or record an exit. Every action is a server
 * call or a link; dismissing never marks anything as sold.
 */
export function TradeAlertCard({
  alert,
  compact = false,
  prominent = false,
  onDone,
  className = "",
  onTradePage = false,
}: {
  alert: TradeAlertDto;
  compact?: boolean;
  prominent?: boolean;
  onDone?: () => void;
  className?: string;
  /** Already on this trade's page - no "Review position" link back to it. */
  onTradePage?: boolean;
}) {
  const advisory = alert.popup === false;
  const [ack, ackState] = useAcknowledgeTradeAlertMutation();
  const [dismiss, dismissState] = useDismissTradeAlertMutation();
  const [snooze, snoozeState] = useSnoozeTradeAlertMutation();
  const [markRead] = useMarkTradeAlertReadMutation();
  const busy = ackState.isLoading || dismissState.isLoading || snoozeState.isLoading;
  const failed = ackState.isError || dismissState.isError || snoozeState.isError;
  const Icon = ICON[alert.severity];
  const handled = alert.acknowledgedAt || alert.dismissedAt;
  const rec = recommendationMeta(alert.recommendation, alert.tradeState);
  const plain = adviceGuide(alert.recommendation, alert.tradeState);
  const view = pair(alert, "view");
  const confidence = pair(alert, "confidence");
  const spot = pair(alert, "spot");
  const entered = alert.tradeState === "ENTERED";

  const run = async (action: () => Promise<unknown>) => {
    try {
      await action();
      onDone?.();
    } catch {
      // The error state below tells the user it did not go through.
    }
  };
  const open = () => {
    void markRead(alert.id);
    onDone?.();
  };

  const resolvedStyle =
    "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300";

  return (
    <article
      className={`trade-alert-card overflow-hidden rounded-2xl border border-l-[3px] border-slate-200/90 p-3.5 shadow-sm transition-colors hover:border-slate-300 dark:hover:border-[#363d4d] ${
        SEVERITY_CARD_ACCENT[alert.severity]
      } ${prominent ? "ring-1 ring-amber-400/40" : ""} ${className}`}
      aria-label={`${alert.severity} alert: ${alert.title}`}
    >
      <div className="flex items-start gap-3">
        <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${SEVERITY_ICON_BOX[alert.severity]}`} aria-hidden>
          <Icon size={15} />
        </span>

        <div className="min-w-0 flex-1">
          {/* Header Row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                  alert.resolvedAt ? resolvedStyle : SEVERITY_BADGE_STYLE[alert.severity]
                }`}
              >
                {alert.resolvedAt
                  ? "Resolved"
                  : alert.severity === "CRITICAL" || alert.severity === "HIGH"
                    ? `${label(alert.severity)} - action needed`
                    : label(alert.severity)}
              </span>
              {alert.popup === false && !alert.resolvedAt && (
                <span
                  className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-300"
                  title="An advisory read - worth a look when you review the position, not an instruction to act"
                >
                  Advisory
                </span>
              )}
              {!compact && <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">Smart position alert</span>}
            </span>
            <time className="inline-flex items-center gap-1 text-[11px] font-medium tabular-nums text-slate-400 dark:text-slate-500" dateTime={alert.createdAt}>
              <Clock size={10} aria-hidden />
              {dateTime(alert.createdAt)}
            </time>
          </div>

          <strong className={`mt-1.5 block leading-snug text-slate-900 dark:text-white ${prominent ? "text-base font-extrabold" : "text-sm font-extrabold"}`}>
            {alert.title}
          </strong>
          <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
            Locked position:{" "}
            <strong className="font-bold text-slate-800 dark:text-slate-200">
              {alert.underlyingSymbol} · {lockTitle({ strategy: alert.strategy, lockKind: alert.lockKind })}
            </strong>
            {alert.tradeState ? ` · ${entered ? "entered" : alert.tradeState === "IDEA" ? "idea (not traded)" : "closed"}` : ""}
          </span>

          {/* Crisp Telemetry Metric Pods */}
          {!compact && (view || confidence || rec || spot || alert.pnl !== null) && (
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {view && (
                <MetricPod name="View">
                  {String(view.original ?? "—")} → {String(view.current ?? "—")}
                </MetricPod>
              )}
              {confidence && (confidence.original !== null || confidence.current !== null) && (
                <MetricPod name="Model confidence">
                  {percent(confidence.original as number | null)} → {percent(confidence.current as number | null)}
                </MetricPod>
              )}
              {rec && (
                <MetricPod name="Recommended">
                  <span className="inline-flex items-center gap-1">
                    <span className={`rounded-full border px-1.5 py-px text-[10.5px] font-bold ${TONE_CLASS[rec.tone]}`}>{rec.label}</span>
                    <InfoTip entry={adviceGuide(alert.recommendation, alert.tradeState)} />
                  </span>
                </MetricPod>
              )}
              {spot && spot.current !== null && <MetricPod name="Current price">{price(spot.current as number)}</MetricPod>}
              {alert.pnl !== null && alert.pnlKind && (
                <MetricPod name={alert.pnlKind === "SIMULATED" ? "Idea P&L at alert (bid/ask)" : "Estimated P&L at alert (bid/ask)"}>
                  <span className={alert.pnl >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}>
                    {signedMoney(alert.pnl)}
                  </span>
                </MetricPod>
              )}
              {alert.dataTimestamp && <MetricPod name="Data time">{dateTime(alert.dataTimestamp)}</MetricPod>}
            </div>
          )}

          {/* Narrative Reason & Suggested Action */}
          <div className="mt-2.5 flex flex-col gap-1.5">
            <p className={`m-0 text-xs leading-relaxed ${compact ? "text-slate-500 dark:text-slate-400" : "text-slate-700 dark:text-slate-200"}`}>
              {!compact && <span className="font-bold text-slate-900 dark:text-white">Reason: </span>}
              {alert.message}
            </p>
            {prominent && plain && (
              <p className="m-0 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-slate-800 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-slate-100">
                <strong>&quot;{plain.term}&quot; means: </strong>
                {plain.meaning}
              </p>
            )}
            {!compact && (
              <p
                className={`m-0 rounded-lg border px-3 py-2 text-xs leading-relaxed ${
                  advisory
                    ? "border-slate-200/80 bg-slate-50/75 text-slate-600 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-300"
                    : "border-blue-200/80 bg-blue-50/60 font-medium text-slate-800 dark:border-blue-500/25 dark:bg-[#12151c] dark:text-slate-100"
                }`}
              >
                <span className="font-semibold text-slate-500 dark:text-slate-400">{advisory ? "Worth checking: " : "What to do: "}</span>
                {alert.suggestedAction}
              </p>
            )}
            {!compact && !advisory && <RecommendationSteps action={alert.recommendation} tradeState={alert.tradeState} resolved={!!alert.resolvedAt} />}
            {alert.resolvedAt && (
              <p className="m-0 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                Condition cleared {dateTime(alert.resolvedAt)}.
              </p>
            )}
          </div>

          {/* Terminal Action Strip */}
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-2.5 dark:border-[#272c38]/80">
            {!onTradePage && (
              <Link
                to={alert.link}
                onClick={open}
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-600 bg-blue-600 px-3 py-1.5 text-xs font-bold text-white no-underline transition-colors hover:bg-blue-700 dark:border-blue-400/60 dark:bg-blue-500/15 dark:text-blue-400 dark:hover:bg-blue-500/25"
              >
                Review position
                <ExternalLink size={11} aria-hidden />
              </Link>
            )}
            {!compact && (
              <Link
                to={`${alert.link}?compare=1`}
                onClick={open}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-700 no-underline transition-colors hover:bg-slate-50 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-200 dark:hover:border-[#363d4d]"
              >
                <Scale size={11} aria-hidden />
                Compare alternatives
              </Link>
            )}
            {!compact && entered && !alert.resolvedAt && (
              <Link
                to={`${alert.link}?action=exit`}
                onClick={open}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11.5px] font-semibold text-rose-700 no-underline transition-colors hover:bg-rose-100 dark:border-rose-500/35 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20"
              >
                Mark as exited
              </Link>
            )}
            {!handled && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void run(() => ack(alert.id).unwrap())}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-300 dark:hover:border-[#363d4d] dark:hover:text-white"
                >
                  <Check size={11} aria-hidden />
                  Acknowledge
                </button>
                {!alert.resolvedAt && !advisory && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void run(() => snooze({ id: alert.id, minutes: 15 }).unwrap())}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-300 dark:hover:border-[#363d4d] dark:hover:text-white"
                  >
                    <Clock size={11} aria-hidden />
                    Snooze 15m
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void run(() => dismiss(alert.id).unwrap())}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-800 disabled:opacity-50 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-400 dark:hover:border-[#363d4d] dark:hover:text-slate-200"
                >
                  <X size={11} aria-hidden />
                  Dismiss
                </button>
              </>
            )}
            {handled && (
              <span className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-500 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-400">
                {alert.acknowledgedAt ? "Acknowledged" : "Dismissed"}
              </span>
            )}
            {failed && (
              <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400" role="status">
                Could not update - try again.
              </span>
            )}
          </div>
          {!compact && (
            <p className="m-0 mt-1.5 text-[10.5px] text-slate-400 dark:text-slate-500">
              Dismissing only closes this alert - monitoring continues and nothing is sold or bought.
            </p>
          )}
        </div>
      </div>
    </article>
  );
}
