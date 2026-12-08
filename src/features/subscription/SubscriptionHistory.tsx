import { useState, type ReactNode } from "react";
import { Download, Gift, History, Loader2, RefreshCw, ShieldCheck, ShoppingBag } from "lucide-react";
import { inrFromPaise, istDate, type PaymentDto, type PeriodDto } from "../../api/subscriptionTypes";
import { PAYMENT_LABEL, PAYMENT_TONE, StatusPill, type PillTone } from "./components";

const DAY = 86_400_000;
/** Rows shown before "Show all". */
export const HISTORY_PREVIEW_ROWS = 8;

type Source = PeriodDto["source"];
type Dates = { status: PeriodDto["status"]; startAt: string; endAt: string; cancelledAt: string | null };

export interface HistoryRow {
  key: string;
  planName: string;
  source: Source;
  /** When it happened: paid (or attempted) for purchases, started for trials and grants. Rows are newest first. */
  at: string;
  amountPaise: number | null;
  couponCode: string | null;
  payment: PaymentDto | null;
  period: Dates | null;
}

/**
 * One list of everything the user has had: every payment attempt (with the dates of the plan a paid one bought) plus
 * the free trial and any admin grants, which have no payment.
 */
export function buildHistoryRows(payments: readonly PaymentDto[], periods: readonly PeriodDto[]): HistoryRow[] {
  const rows: HistoryRow[] = payments.map((payment) => ({
    key: payment.id,
    planName: payment.planName,
    source: "PURCHASE",
    at: payment.paidAt ?? payment.createdAt,
    amountPaise: payment.amountPaise,
    couponCode: payment.couponCode,
    payment,
    period: payment.period ?? null,
  }));
  for (const period of periods) {
    if (period.source === "PURCHASE" || period.status === "PENDING_PAYMENT") continue;
    rows.push({ key: period.id, planName: period.planName, source: period.source, at: period.startAt, amountPaise: null, couponCode: null, payment: null, period });
  }
  return rows.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/** Where a plan period stands today. */
export function validityOf(period: Dates, now = Date.now()): { label: string; tone: PillTone; note: string | null } {
  const start = Date.parse(period.startAt);
  const end = Date.parse(period.endAt);
  const days = (ms: number) => Math.max(1, Math.ceil(ms / DAY));
  if (period.status === "CANCELLED") return { label: "Cancelled", tone: "red", note: period.cancelledAt ? `Stopped ${istDate(period.cancelledAt)}` : null };
  if (period.status === "EXPIRED" || end <= now) return { label: "Expired", tone: "gray", note: null };
  if (start > now) {
    const n = days(start - now);
    return { label: "Upcoming", tone: "blue", note: `Starts in ${n} day${n === 1 ? "" : "s"}` };
  }
  const n = days(end - now);
  return { label: "Active", tone: "green", note: `${n} day${n === 1 ? "" : "s"} left` };
}

const SOURCE_META: Record<Source, { label: string; icon: typeof Gift }> = {
  PURCHASE: { label: "Purchase", icon: ShoppingBag },
  TRIAL: { label: "Free trial", icon: Gift },
  ADMIN_GRANT: { label: "Complimentary access", icon: ShieldCheck },
};

export interface SubscriptionHistoryProps {
  payments: readonly PaymentDto[];
  periods: readonly PeriodDto[];
  /** Builds and saves a paid payment's invoice PDF. */
  onDownload: (paymentId: string) => Promise<void>;
  onRetry: (paymentId: string) => void;
  retryBusy?: boolean;
  /** Messages shown above the table (an invoice error, checkout progress). */
  notice?: ReactNode;
  now?: number;
}

/** Every plan the user has had: payment, activation and expiry dates, where it stands today, and its invoice. */
export function SubscriptionHistory({ payments, periods, onDownload, onRetry, retryBusy = false, notice, now = Date.now() }: SubscriptionHistoryProps) {
  const rows = buildHistoryRows(payments, periods);
  const [showAll, setShowAll] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const visible = showAll ? rows : rows.slice(0, HISTORY_PREVIEW_ROWS);
  const paid = payments.filter((p) => p.status === "PAID");
  const totalPaid = paid.reduce((sum, p) => sum + p.amountPaise, 0);

  const download = async (paymentId: string) => {
    setDownloading(paymentId);
    try {
      await onDownload(paymentId);
    } finally {
      setDownloading(null);
    }
  };

  return (
    <section className="subscription-billing-panel sb-panel" aria-labelledby="subscription-history-title">
      <div className="sb-panel-head">
        <div>
          <h2 id="subscription-history-title">Subscription history</h2>
          <p>Every plan you've had, its payment, when it ran, and its invoice.</p>
        </div>
        {paid.length > 0 && (
          <dl className="m-0 flex shrink-0 gap-5 sm:text-right" aria-label="Purchase summary">
            <div>
              <dt className="text-2xs font-bold uppercase tracking-wider text-ink-faint">Purchases</dt>
              <dd className="m-0 mt-0.5 text-sm font-bold tabular-nums text-ink">{paid.length}</dd>
            </div>
            <div>
              <dt className="text-2xs font-bold uppercase tracking-wider text-ink-faint">Total paid</dt>
              <dd className="m-0 mt-0.5 text-sm font-bold tabular-nums text-ink">{inrFromPaise(totalPaid)}</dd>
            </div>
          </dl>
        )}
      </div>

      {notice && <div className="flex flex-col gap-1 border-0 border-b border-solid border-border px-6 py-3">{notice}</div>}

      {rows.length === 0 ? (
        <div className="sb-empty">
          <span className="sb-empty-icon"><History size={20} aria-hidden /></span>
          <strong>No subscriptions yet</strong>
          <p>When you start a trial or buy a plan, it will appear here with its dates and invoice.</p>
        </div>
      ) : (
        <>
          <div className="sb-table-wrap">
            <table className="sb-table subscription-history-table min-w-[780px]">
              <thead>
                <tr>
                  <th scope="col">Plan</th>
                  <th scope="col">Payment</th>
                  <th scope="col">Activated</th>
                  <th scope="col">Expires</th>
                  <th scope="col">Validity</th>
                  <th scope="col" className="num">Invoice</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => {
                  const { label: sourceLabel, icon: SourceIcon } = SOURCE_META[row.source];
                  const validity = row.period ? validityOf(row.period, now) : null;
                  const payment = row.payment;
                  return (
                    <tr key={row.key}>
                      <td>
                        <div className="flex items-start gap-2.5">
                          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-alt text-ink-faint" aria-hidden>
                            <SourceIcon size={14} />
                          </span>
                          <div className="min-w-0">
                            <span className="block font-semibold">{row.planName}</span>
                            <span className="sub">
                              {sourceLabel}
                              {row.couponCode && <> · Coupon {row.couponCode}</>}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td data-label="Payment">
                        {payment ? (
                          <>
                            <span className="flex flex-wrap items-center gap-2">
                              <strong className="font-semibold tabular-nums">{inrFromPaise(payment.amountPaise)}</strong>
                              <StatusPill tone={PAYMENT_TONE[payment.status] ?? "gray"}>{PAYMENT_LABEL[payment.status] ?? payment.status}</StatusPill>
                            </span>
                            <span className="sub">
                              {payment.status === "PAID" ? `Paid ${istDate(payment.paidAt)}` : `Attempted ${istDate(payment.createdAt)}`}
                              {payment.failureReason && <> · {payment.failureReason}</>}
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="flex items-center gap-2">
                              <strong className="font-semibold tabular-nums">{inrFromPaise(0)}</strong>
                              <StatusPill tone="gray">{row.source === "TRIAL" ? "Free" : "No charge"}</StatusPill>
                            </span>
                            <span className="sub">No payment needed</span>
                          </>
                        )}
                      </td>
                      <td data-label="Activated" className="whitespace-nowrap">{row.period ? istDate(row.period.startAt) : <span className="muted">Not activated</span>}</td>
                      <td data-label="Expires" className="whitespace-nowrap">{row.period ? istDate(row.period.endAt) : <span className="muted">—</span>}</td>
                      <td data-label="Validity">
                        {validity ? (
                          <>
                            <StatusPill tone={validity.tone} dot>{validity.label}</StatusPill>
                            {validity.note && <span className="sub">{validity.note}</span>}
                          </>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td className="num" data-empty={payment ? undefined : "true"}>
                        {payment?.status === "PAID" && payment.receiptNumber ? (
                          <button
                            type="button"
                            className="sb-btn sb-btn-outline sb-btn-sm"
                            disabled={downloading !== null}
                            aria-label={`Download invoice ${payment.receiptNumber}`}
                            onClick={() => void download(payment.id)}
                          >
                            {downloading === payment.id ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <Download size={13} aria-hidden />}
                            {downloading === payment.id ? "Preparing…" : "Invoice"}
                          </button>
                        ) : payment && payment.status !== "PAID" ? (
                          <button type="button" className="sb-btn sb-btn-outline sb-btn-sm" disabled={retryBusy} onClick={() => onRetry(payment.id)}>
                            <RefreshCw size={13} aria-hidden /> Retry payment
                          </button>
                        ) : (
                          <span className="muted" title="No payment, so no invoice">—</span>
                        )}
                        {payment?.receiptNumber && <span className="sub">{payment.receiptNumber}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {rows.length > HISTORY_PREVIEW_ROWS && (
            <div className="flex justify-center border-0 border-t border-solid border-border px-6 py-3">
              <button type="button" className="sb-btn sb-btn-ghost sb-btn-sm" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}>
                {showAll ? "Show fewer" : `Show all ${rows.length}`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
