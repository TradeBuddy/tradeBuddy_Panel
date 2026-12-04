import { useEffect, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Bell, CalendarClock, CheckCircle2, Crown, Download, Info, Receipt, RefreshCw } from "lucide-react";
import { Dialog } from "../components/Dialog";
import {
  useCancelSubscriptionMutation,
  useGetMyPaymentsQuery,
  useGetMySubscriptionQuery,
  useGetSubscriptionNoticesQuery,
  useLazyGetReceiptQuery,
  useMarkSubscriptionNoticesReadMutation,
} from "../api/subscriptionApi";
import { inrFromPaise, istDate, istDateTime } from "../api/subscriptionTypes";
import { PAYMENT_LABEL, PAYMENT_TONE, StatusPill, SUBSCRIPTION_LABEL, SUBSCRIPTION_TONE } from "../features/subscription/components";
import { downloadReceiptPdf } from "../features/subscription/receiptPdf";
import { useCheckout } from "../features/subscription/useCheckout";

function CancelOption({ checked, onChange, tone, title, children }: { checked: boolean; onChange: () => void; tone: "primary" | "danger"; title: string; children: ReactNode }) {
  const active = tone === "primary" ? "border-primary bg-primary-soft/60" : "border-loss bg-loss-soft/60";
  return (
    <label className={`m-0 flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${checked ? active : "border-border bg-surface hover:border-border-strong"}`}>
      <input type="radio" name="cancel-mode" checked={checked} onChange={onChange} className="mt-0.5 h-4 w-4 shrink-0 p-0" style={{ accentColor: tone === "primary" ? "#2563eb" : "#e0393e" }} />
      <span className="text-sm font-normal leading-relaxed text-ink-muted">
        <strong className="mb-1 block text-sm font-semibold text-ink">{title}</strong>
        {children}
      </span>
    </label>
  );
}

function CancelDialog({ endsAt, onClose }: { endsAt: string | null; onClose: () => void }) {
  const [cancel, state] = useCancelSubscriptionMutation();
  const [mode, setMode] = useState<"END_OF_PERIOD" | "IMMEDIATE">("END_OF_PERIOD");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setError(null);
    try {
      await cancel({ mode, reason: reason.trim() || null }).unwrap();
      onClose();
    } catch (e) {
      setError((e as { message?: string }).message ?? "Couldn't cancel");
    }
  };
  return (
    <Dialog title="Cancel subscription" subtitle="Choose when your premium access should stop." onClose={onClose} busy={state.isLoading} width={560} footer={
      <>
        <button type="button" className="sb-btn sb-btn-outline" onClick={onClose}>Keep my plan</button>
        <button type="button" className={`sb-btn ${mode === "IMMEDIATE" ? "sb-btn-danger-solid" : "sb-btn-primary"}`} disabled={state.isLoading} onClick={() => void submit()}>{mode === "IMMEDIATE" ? "Stop access now" : "Cancel at period end"}</button>
      </>
    }>
      <div className="flex flex-col gap-3 py-1">
        <CancelOption checked={mode === "END_OF_PERIOD"} onChange={() => setMode("END_OF_PERIOD")} tone="primary" title="At the end of the period (recommended)">
          You keep premium access until {istDate(endsAt)}. No renewal reminders; nothing is ever debited automatically.
        </CancelOption>
        <CancelOption checked={mode === "IMMEDIATE"} onChange={() => setMode("IMMEDIATE")} tone="danger" title="Immediately">
          Premium access stops right now, including any renewal already bought. Paid days are not refunded. Your settings, watchlist, positions and history are kept.
        </CancelOption>
        <label className="sb-field mt-2">Reason <span className="sb-hint -mt-1">Optional - helps us improve.</span>
          <textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} rows={3} className="sb-input" placeholder="What made you cancel?" />
        </label>
        {error && <p className="m-0 text-xs text-loss" role="alert">{error}</p>}
      </div>
    </Dialog>
  );
}

function Fact({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-surface px-4 py-3.5">
      <span className="block text-2xs font-bold uppercase tracking-wider text-ink-faint">{label}</span>
      <strong className="mt-1.5 block truncate text-base font-bold text-ink tabular-nums">{value}</strong>
      {sub && <span className="mt-0.5 block text-xs text-ink-muted">{sub}</span>}
    </div>
  );
}

/** The viewer's plan, renewals and billing - always reachable, before and after expiry. */
export function MySubscriptionPage() {
  const [params] = useSearchParams();
  const { data, isLoading, isError } = useGetMySubscriptionQuery();
  const { data: payments } = useGetMyPaymentsQuery();
  const { data: notices } = useGetSubscriptionNoticesQuery();
  const [markRead] = useMarkSubscriptionNoticesReadMutation();
  const [loadReceipt] = useLazyGetReceiptQuery();
  const checkout = useCheckout();
  const [cancelling, setCancelling] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);

  const unread = notices?.filter((notice) => !notice.readAt).length ?? 0;
  useEffect(() => {
    if (unread > 0) void markRead();
  }, [unread, markRead]);

  const receipt = async (paymentId: string) => {
    setReceiptError(null);
    try {
      await downloadReceiptPdf(await loadReceipt({ paymentId }).unwrap());
    } catch (error) {
      setReceiptError((error as { message?: string }).message ?? "Couldn't build the receipt");
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6" aria-busy="true" aria-label="Loading your subscription">
        <div className="sb-skeleton h-10 w-64" />
        <div className="sb-skeleton h-64 rounded-2xl" />
        <div className="sb-skeleton h-48 rounded-2xl" />
      </div>
    );
  }
  if (isError || !data) return <p className="mx-auto mt-10 max-w-md rounded-xl bg-loss-soft px-4 py-6 text-center text-sm text-loss" role="alert">We couldn't load your subscription. Refresh to try again.</p>;

  const { access } = data;
  const welcome = params.get("welcome");
  const period = data.current;
  const elapsed = period ? Math.min(100, Math.max(0, ((Date.now() - Date.parse(period.startAt)) / (Date.parse(period.endAt) - Date.parse(period.startAt))) * 100)) : null;
  const ending = access.active && access.daysLeft <= 7 && !data.upcoming.length;
  const hasNotices = Boolean(notices?.length);

  return (
    <div className="subscription-page mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 pb-16 pt-8 sm:px-6">
      <header className="subscription-page-header flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="m-0 text-2xl font-extrabold tracking-tight text-ink sm:text-[1.75rem]">My subscription</h1>
          <p className="m-0 mt-1.5 text-sm text-ink-muted">Your plan, renewals and billing history.</p>
        </div>
        <Link to="/pricing" className="sb-btn sb-btn-outline">{access.active ? "Renew or change plan" : "See plans"}</Link>
      </header>

      {welcome && access.active && (
        <div className="flex items-center gap-3 rounded-xl border border-profit/30 bg-profit-soft px-5 py-4 text-sm text-[#07865f]" role="status">
          <CheckCircle2 size={18} className="shrink-0" aria-hidden />
          <span><strong className="font-semibold">{welcome === "trial" ? "Your free trial is on." : "Thank you! Your subscription is active."}</strong> {welcome === "trial" ? "Every premium feature is unlocked." : "A receipt is available in your billing history."}</span>
        </div>
      )}
      {!data.enforced && (
        <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-alt px-5 py-3.5 text-sm text-ink-muted">
          <Info size={16} className="shrink-0 text-ink-faint" aria-hidden /> Premium features are currently open to everyone; your plan applies once subscriptions are switched on.
        </div>
      )}

      <section className="subscription-plan-card overflow-hidden rounded-2xl border border-border bg-surface shadow-sm" aria-label="Current plan">
        <div className="flex flex-col gap-6 p-6 sm:p-8">
          <div className="subscription-plan-summary flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${access.active ? "bg-primary text-white" : "bg-surface-alt text-ink-faint"}`}><Crown size={22} aria-hidden /></span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="m-0 text-xl font-bold text-ink">{access.planName ?? "No active plan"}</h2>
                  <StatusPill tone={SUBSCRIPTION_TONE[access.status] ?? "gray"} dot>{SUBSCRIPTION_LABEL[access.status]}</StatusPill>
                  {access.cancelAtPeriodEnd && <StatusPill tone="amber">Won't renew</StatusPill>}
                </div>
                <p className="m-0 mt-1.5 max-w-xl text-sm leading-relaxed text-ink-muted">
                  {access.active
                    ? `Premium access until ${istDate(access.endsAt)}.`
                    : access.status === "EXPIRED"
                      ? "Your premium access has ended. Renew to turn the Radar, strategy analysis and trade tracking back on - your settings, watchlist and history are all kept."
                      : data.trialAvailable
                        ? `Start your free ${data.trialDays}-day trial to try every premium feature.`
                        : "Choose a plan to unlock premium features."}
                </p>
              </div>
            </div>
            {access.active && (
              <div className="text-right">
                <strong className={`block text-[2.25rem] font-extrabold leading-none tracking-tight tabular-nums ${ending ? "text-amber-600" : "text-ink"}`}>{access.daysLeft}</strong>
                <span className="text-xs font-medium text-ink-muted">day{access.daysLeft === 1 ? "" : "s"} left</span>
              </div>
            )}
          </div>

          {access.active && elapsed !== null && period && (
            <div>
              <div className="h-2 overflow-hidden rounded-full bg-surface-sunken" role="progressbar" aria-label="Plan period used" aria-valuenow={Math.round(elapsed)} aria-valuemin={0} aria-valuemax={100}>
                <div className={`h-full rounded-full ${ending ? "bg-amber-500" : "bg-primary"}`} style={{ width: `${Math.max(elapsed, 2)}%` }} />
              </div>
              <div className="mt-2 flex justify-between text-xs text-ink-muted"><span>Started {istDate(period.startAt)}</span><span>Ends {istDate(period.endAt)}</span></div>
            </div>
          )}

          {access.active && (
            <div className="subscription-plan-metrics grid gap-3 sm:grid-cols-3">
              <Fact label="Access until" value={istDate(access.endsAt)} />
              <Fact label="Days left" value={access.daysLeft} sub={ending ? "Renew soon to avoid a gap" : undefined} />
              <Fact label="Renewal" value={access.cancelAtPeriodEnd ? "Cancelled" : "Manual"} sub={access.cancelAtPeriodEnd ? "Ends on the date above" : "No auto-debit"} />
            </div>
          )}

          {data.upcoming.length > 0 && (
            <div className="rounded-xl border border-primary/20 bg-primary-soft/50 px-5 py-4">
              <strong className="flex items-center gap-2 text-sm font-semibold text-ink"><CalendarClock size={16} className="text-primary" aria-hidden /> Already renewed</strong>
              <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0">
                {data.upcoming.map((next) => <li key={next.id} className="text-sm text-ink-muted"><span className="font-medium text-ink">{next.planName}</span> · {istDate(next.startAt)} → {istDate(next.endAt)}</li>)}
              </ul>
            </div>
          )}
        </div>

        <div className="subscription-plan-footer flex flex-wrap items-center justify-between gap-3 border-0 border-t border-solid border-border bg-surface-alt/60 px-6 py-4 sm:px-8">
          <p className="m-0 text-xs text-ink-muted">One-time payments · renew whenever you like, no days lost.</p>
          <div className="flex flex-wrap gap-2">
            {access.active && !access.cancelAtPeriodEnd && <button type="button" className="sb-btn sb-btn-ghost" onClick={() => setCancelling(true)}>Cancel subscription</button>}
            {!access.active && data.trialAvailable ? (
              <Link to="/pricing" className="sb-btn sb-btn-primary">Start free trial</Link>
            ) : (
              <Link to="/pricing" className={`sb-btn ${!access.active || ending ? "sb-btn-primary" : "sb-btn-outline"}`}>{access.active ? "Renew now" : "Renew subscription"}</Link>
            )}
          </div>
        </div>
      </section>

      <div className={`grid items-start gap-6 ${hasNotices ? "lg:grid-cols-[minmax(0,1fr)_320px]" : ""}`}>
        <section className="subscription-billing-panel sb-panel" aria-label="Billing history">
          <div className="sb-panel-head">
            <div><h2>Billing history</h2><p>Payments and downloadable GST receipts.</p></div>
          </div>
          {(receiptError || checkout.state.phase !== "idle") && (
            <div className="flex flex-col gap-1 border-0 border-b border-solid border-border px-6 py-3">
              {receiptError && <p className="m-0 text-xs text-loss" role="alert">{receiptError}</p>}
              {checkout.state.phase !== "idle" && <p className={`m-0 text-xs ${checkout.state.phase === "failed" ? "text-loss" : "text-ink-muted"}`} role="status">{checkout.state.message}</p>}
            </div>
          )}
          {!payments?.length ? (
            <div className="sb-empty"><span className="sb-empty-icon"><Receipt size={20} aria-hidden /></span><strong>No payments yet</strong><p>When you buy a plan, the payment and its receipt will appear here.</p></div>
          ) : (
            <div className="sb-table-wrap">
              <table className="sb-table min-w-[560px]">
                <thead><tr><th>Date</th><th>Plan</th><th className="num">Amount</th><th>Status</th><th className="num">Receipt</th></tr></thead>
                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment.id}>
                      <td className="whitespace-nowrap">{istDate(payment.paidAt ?? payment.createdAt)}</td>
                      <td><span className="font-medium">{payment.planName}</span>{payment.couponCode && <span className="sub">Coupon {payment.couponCode}</span>}</td>
                      <td className="num font-semibold">{inrFromPaise(payment.amountPaise)}</td>
                      <td><StatusPill tone={PAYMENT_TONE[payment.status] ?? "gray"}>{PAYMENT_LABEL[payment.status]}</StatusPill>{payment.failureReason && <span className="sub">{payment.failureReason}</span>}</td>
                      <td className="num">
                        {payment.status === "PAID" && payment.receiptNumber ? (
                          <button type="button" className="sb-btn sb-btn-ghost sb-btn-sm" onClick={() => void receipt(payment.id)}><Download size={14} aria-hidden /> {payment.receiptNumber}</button>
                        ) : payment.status !== "PAID" ? (
                          <button type="button" className="sb-btn sb-btn-outline sb-btn-sm" disabled={checkout.state.phase === "working"} onClick={() => void checkout.retry(payment.id)}><RefreshCw size={13} aria-hidden /> Retry</button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {hasNotices && (
          <section className="subscription-notices-panel sb-panel" aria-label="Subscription notices">
            <div className="sb-panel-head"><div><h2 className="flex items-center gap-2"><Bell size={16} className="text-ink-faint" aria-hidden /> Notices</h2></div></div>
            <ul className="m-0 flex list-none flex-col p-0">
              {notices!.slice(0, 8).map((notice) => (
                <li key={notice.id} className="border-0 border-b border-solid border-[#edf1f6] px-6 py-4 last:border-b-0">
                  <strong className="block text-sm font-semibold text-ink">{notice.title}</strong>
                  <p className="m-0 mt-1 text-xs leading-relaxed text-ink-muted">{notice.message}</p>
                  <span className="mt-1.5 block text-2xs text-ink-faint">{istDateTime(notice.createdAt)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {cancelling && <CancelDialog endsAt={access.endsAt} onClose={() => setCancelling(false)} />}
    </div>
  );
}
