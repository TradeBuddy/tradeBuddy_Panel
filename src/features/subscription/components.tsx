import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { BadgeCheck, CalendarCheck, Check, CreditCard, FileText, Gift, Loader2, Lock, RefreshCcw, ShieldCheck, Sparkles, Tag, X } from "lucide-react";
import { getToken } from "../../api/baseApi";
import { useGetMySubscriptionQuery, useGetPlansQuery, useGetQuoteMutation, useStartTrialMutation } from "../../api/subscriptionApi";
import { inrFromPaise, istDate, type PeriodDto, type PublicPlanDto, type QuoteDto } from "../../api/subscriptionTypes";
import { useCheckout } from "./useCheckout";
import { CheckoutOffers } from "./CheckoutOffers";

/** Shared subscription UI: status pills, trust badges, plan cards and the checkout panel - one look everywhere. */

const PILL_TONES = {
  green: "bg-emerald-50 text-emerald-800 ring-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/35",
  blue: "bg-blue-50 text-blue-800 ring-blue-300 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-500/35",
  red: "bg-rose-50 text-rose-800 ring-rose-300 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/35",
  amber: "bg-amber-50 text-amber-800 ring-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/35",
  gray: "bg-slate-100 text-slate-700 ring-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600",
} as const;
export type PillTone = keyof typeof PILL_TONES;

export function StatusPill({ tone, children, dot = false }: { tone: PillTone; children: ReactNode; dot?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-2xs font-bold ring-1 ring-inset ${PILL_TONES[tone]}`}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  );
}

export const SUBSCRIPTION_TONE: Record<string, PillTone> = { TRIAL: "blue", ACTIVE: "green", EXPIRED: "red", CANCELLED: "red", PENDING_PAYMENT: "amber", NONE: "gray" };
export const SUBSCRIPTION_LABEL: Record<string, string> = { TRIAL: "Free trial", ACTIVE: "Active", EXPIRED: "Expired", CANCELLED: "Cancelled", PENDING_PAYMENT: "Payment pending", NONE: "No plan" };
export const PAYMENT_TONE: Record<string, PillTone> = { PAID: "green", FAILED: "red", CREATED: "amber" };
export const PAYMENT_LABEL: Record<string, string> = { PAID: "Paid", FAILED: "Failed", CREATED: "Not completed" };
export const SOURCE_LABEL: Record<string, string> = { TRIAL: "Free trial", PURCHASE: "Purchase", ADMIN_GRANT: "Admin grant" };

const ASSURANCES = [
  { icon: ShieldCheck, title: "Secure checkout", text: "Payments are processed by Razorpay." },
  { icon: CreditCard, title: "UPI, cards & netbanking", text: "Card and UPI details never reach TradeBuddy." },
  { icon: RefreshCcw, title: "No auto-debit", text: "Every plan is a one-time payment. Renew when you choose." },
  { icon: FileText, title: "GST invoice", text: "A downloadable receipt for every payment." },
];

/** A single line of assurances (compact) or a stacked list with descriptions. */
export function TrustBadges({ layout = "inline" }: { layout?: "inline" | "stacked" }) {
  if (layout === "stacked") {
    return (
      <ul className="m-0 flex list-none flex-col gap-4 p-0" aria-label="Payment assurances">
        {ASSURANCES.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary"><Icon size={17} aria-hidden /></span>
            <span className="min-w-0">
              <strong className="block text-sm font-semibold text-ink">{title}</strong>
              <span className="text-xs leading-relaxed text-ink-muted">{text}</span>
            </span>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className="m-0 flex list-none flex-wrap items-center justify-center gap-x-6 gap-y-2 p-0 text-xs font-medium text-ink-muted" aria-label="Payment assurances">
      {ASSURANCES.map(({ icon: Icon, title }) => (
        <li key={title} className="inline-flex items-center gap-1.5"><Icon size={15} className="text-primary" aria-hidden /> {title}</li>
      ))}
    </ul>
  );
}

export const durationLabel = (days: number) =>
  days % 365 === 0 ? `${days / 365} year${days === 365 ? "" : "s"}` : days % 30 === 0 ? `${days / 30} month${days === 30 ? "" : "s"}` : `${days} days`;
/** Effective monthly price for plans longer than a month - the number people compare plans by. */
export const perMonthPaise = (plan: Pick<PublicPlanDto, "durationDays" | "subtotalPaise">) => (plan.durationDays >= 60 ? Math.round((plan.subtotalPaise * 30) / plan.durationDays) : null);

/** Whole days until `endAt`, rounded up - the same count the server gives ("1 day left" until it ends). */
export const daysUntil = (endAt: string, now = Date.now()) => Math.max(0, Math.ceil((Date.parse(endAt) - now) / 86_400_000));
export const validityLabel = (days: number) => (days <= 0 ? "Ends today" : `${days} day${days === 1 ? "" : "s"} left`);
/** "7 days" / "3 days 19 hours" / "5 hours" - whole hours, rounded down (as the server words a trial carry-over). */
export const durationInWords = (ms: number) => {
  const hours = Math.floor(ms / 3_600_000), days = Math.floor(hours / 24), rest = hours % 24;
  const part = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;
  if (days && rest) return `${part(days, "day")} ${part(rest, "hour")}`;
  if (days) return part(days, "day");
  return hours ? part(hours, "hour") : "less than an hour";
};

/** The plan a user is on now: its own period (not any renewal already booked after it). */
export interface CurrentPlanInfo {
  startAt: string;
  endAt: string;
  daysLeft: number;
  cancelAtPeriodEnd: boolean;
  /** A renewal already bought for this plan, starting when the current period ends. */
  booked?: Pick<PeriodDto, "startAt" | "endAt"> | null;
}

/** Last week of a plan with nothing booked after it - shown in amber. */
const endingSoon = (current: CurrentPlanInfo) => current.daysLeft <= 7 && !current.booked;

/** How far through its period the current plan is: activation date, a progress bar, expiry date and days left. */
export function ValidityBar({ current, showRemaining = true }: { current: CurrentPlanInfo; showRemaining?: boolean }) {
  const start = Date.parse(current.startAt), end = Date.parse(current.endAt);
  const usedPct = end > start ? Math.min(100, Math.max(0, ((Date.now() - start) / (end - start)) * 100)) : 100;
  const ending = endingSoon(current);
  return (
    <div className="min-w-0" aria-label="Your current plan">
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <span className="text-slate-500 dark:text-slate-400">Activated <strong className="font-semibold text-slate-900 tabular-nums dark:text-slate-100">{istDate(current.startAt)}</strong></span>
        {showRemaining && <strong className={`whitespace-nowrap font-extrabold tabular-nums ${ending ? "text-amber-700 dark:text-amber-300" : "text-emerald-700 dark:text-emerald-300"}`}>{validityLabel(current.daysLeft)}</strong>}
      </div>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10"
        role="progressbar"
        aria-label="Plan validity used"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(usedPct)}
      >
        <div className={`h-full rounded-full ${ending ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${usedPct}%` }} />
      </div>
      <div className="mt-2 text-right text-xs text-slate-500 dark:text-slate-400">Expires <strong className="font-semibold text-slate-900 tabular-nums dark:text-slate-100">{istDate(current.endAt)}</strong></div>
    </div>
  );
}

/**
 * The summary at the top of the pricing page for a user with a plan: what they're on, how long it has left and one
 * click to renew it - so they can see their subscription before looking at what to buy.
 */
export function CurrentPlanBanner({ name, isTrial = false, offered = true, current, onRenew }: { name: string; isTrial?: boolean; offered?: boolean; current: CurrentPlanInfo; onRenew?: () => void }) {
  const ending = endingSoon(current);
  const pill = isTrial
    ? <StatusPill tone="blue" dot>Free trial</StatusPill>
    : current.cancelAtPeriodEnd
      ? <StatusPill tone="amber" dot>Cancelled</StatusPill>
      : ending
        ? <StatusPill tone="amber" dot>Ends soon</StatusPill>
        : <StatusPill tone="green" dot>Active</StatusPill>;
  const note = isTrial
    ? "Buy a plan now and it starts right away - the days left on your trial are added on top, so none are lost."
    : current.booked
      ? "Your next period is already paid for - nothing to do."
      : !offered
        ? "This plan isn't offered any more. A plan you choose below starts when it ends."
        : current.cancelAtPeriodEnd
          ? "Cancelled - access continues until it expires, then stops."
          : `Renewing adds a new period from ${istDate(current.endAt)}, so you lose no days.`;
  return (
    <section
      aria-label={`${name}${isTrial ? "" : " plan"} (your current plan)`}
      aria-current="true"
      className="overflow-hidden rounded-2xl border border-solid border-emerald-200 bg-white shadow-sm dark:border-emerald-500/30 dark:bg-[#171b24]"
    >
      <div className={`h-1 ${ending ? "bg-amber-500" : "bg-emerald-500"}`} aria-hidden />
      <div className="grid gap-6 p-5 sm:p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_auto] md:items-center">
        <div className="flex items-start gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
            {isTrial ? <Gift size={20} aria-hidden /> : <BadgeCheck size={20} aria-hidden />}
          </span>
          <div className="min-w-0">
            <p className="m-0 text-2xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">Current plan</p>
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              <h2 className="m-0 text-lg font-extrabold text-slate-950 dark:text-white">{name}</h2>
              {pill}
            </div>
            <p className="m-0 mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{note}</p>
          </div>
        </div>

        <ValidityBar current={current} showRemaining={false} />

        <div className="flex items-center justify-between gap-5 md:flex-col md:items-end md:justify-center">
          <p className="m-0 text-right leading-none" aria-label={validityLabel(current.daysLeft)}>
            {current.daysLeft > 0 ? (
              <>
                <strong className={`text-[2rem] font-extrabold tracking-tight tabular-nums ${ending ? "text-amber-600 dark:text-amber-300" : "text-slate-950 dark:text-white"}`}>{current.daysLeft}</strong>
                <span className="ml-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">day{current.daysLeft === 1 ? "" : "s"} left</span>
              </>
            ) : (
              <strong className="text-base font-extrabold text-amber-600 dark:text-amber-300">Ends today</strong>
            )}
          </p>
          {onRenew ? (
            <button
              type="button"
              onClick={onRenew}
              className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl border-0 bg-emerald-600 px-4 py-2 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700"
            >
              <RefreshCcw size={14} aria-hidden /> Renew {name}
            </button>
          ) : (
            <Link to="/subscription" className="inline-flex items-center justify-center whitespace-nowrap rounded-xl border border-solid border-slate-300 px-4 py-2 text-sm font-bold text-slate-800 no-underline transition hover:bg-slate-50 dark:border-[#363d4d] dark:text-slate-200 dark:hover:bg-[#1b2230]">
              Manage subscription
            </Link>
          )}
        </div>
      </div>
      {current.booked && (
        <p className="m-0 flex items-center gap-2 border-0 border-t border-solid border-emerald-100 bg-emerald-50/60 px-5 py-2.5 text-xs font-semibold text-emerald-900 sm:px-6 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200">
          <CalendarCheck size={14} aria-hidden /> Renewal already booked: {istDate(current.booked.startAt)} → {istDate(current.booked.endAt)}
        </p>
      )}
    </section>
  );
}

/**
 * One paid plan on the pricing grid. `preview` renders it inert (used by the admin plan editor). `current` marks the plan
 * the user is on now - a green "Current plan" label and its dates - kept distinct from the blue "selected" outline, so
 * the plan they have and the one they're about to buy never look alike.
 */
export function PlanCard({ plan, selected = false, onSelect, preview = false, current = null }: { plan: PublicPlanDto; selected?: boolean; onSelect?: () => void; preview?: boolean; current?: CurrentPlanInfo | null }) {
  const featured = Boolean(plan.highlight);
  const perMonth = perMonthPaise(plan);
  const isCurrent = Boolean(current);
  return (
    <article
      aria-label={`${plan.name} plan${isCurrent ? " (your current plan)" : ""}`}
      aria-current={isCurrent ? "true" : undefined}
      className={`relative flex h-full flex-col rounded-2xl border p-6 transition-all duration-200 ${preview ? "" : "hover:-translate-y-0.5 hover:shadow-md"} ${
        selected
          ? "border-[#2962ff] bg-white ring-2 ring-[#2962ff]/25 shadow-[0_14px_34px_rgba(37,99,235,.14)] dark:border-[#2962ff] dark:bg-[#171b24]"
          : isCurrent
            ? "border-emerald-500 bg-gradient-to-b from-emerald-50 to-white to-40% ring-2 ring-emerald-500/20 shadow-[0_10px_28px_rgba(16,185,129,.12)] dark:border-emerald-500/70 dark:from-emerald-500/10 dark:to-[#171b24]"
            : featured
            ? "border-blue-300 bg-white shadow-sm dark:border-blue-500/40 dark:bg-[#171b24]"
            : "border-slate-300/90 bg-white shadow-sm dark:border-[#272c38] dark:bg-[#171b24]"
      }`}
    >
      {featured && (
        <span className="absolute -top-3 left-6 inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#2962ff] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm">
          <Sparkles size={11} aria-hidden /> {plan.highlight}
        </span>
      )}
      {isCurrent && (
        <span className="absolute -top-3 right-6 inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-emerald-600 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm">
          <BadgeCheck size={11} aria-hidden /> Current plan
        </span>
      )}

      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="m-0 text-base font-extrabold text-slate-950 dark:text-white">{plan.name}</h3>
          <p className="m-0 mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{plan.description || `${durationLabel(plan.durationDays)} of full premium access`}</p>
        </div>
        {!preview && (
          <span
            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
              selected
                ? "border-[#2962ff] bg-[#2962ff] text-white"
                : "border-slate-300 bg-white dark:border-slate-600 dark:bg-[#12151c]"
            }`}
            aria-hidden
          >
            {selected && <Check size={12} strokeWidth={3} />}
          </span>
        )}
      </header>

      <div className="mt-6">
        <div className="flex h-5 items-center gap-2 text-xs">
          {plan.planDiscountPaise > 0 && (
            <>
              <s className="text-slate-500 dark:text-slate-400" aria-label={`Original price ${inrFromPaise(plan.basePaise)}`}>{inrFromPaise(plan.basePaise)}</s>
              <StatusPill tone="green">{plan.discountPercent}% off</StatusPill>
            </>
          )}
        </div>
        <div className="mt-1 flex items-baseline gap-1.5">
          <strong className="text-[2rem] font-extrabold leading-none tracking-tight text-slate-950 tabular-nums dark:text-white">{inrFromPaise(plan.subtotalPaise)}</strong>
          <span className="text-sm text-slate-600 dark:text-slate-400">/ {durationLabel(plan.durationDays)}</span>
        </div>
        <p className="m-0 mt-2 text-xs text-slate-600 dark:text-slate-400">{perMonth ? <><strong className="font-semibold text-slate-900 dark:text-slate-100">{inrFromPaise(perMonth)}</strong> per month · </> : null}billed once, + GST</p>
      </div>

      {current && (
        <div className="mt-5 rounded-xl border border-solid border-emerald-200 bg-white/80 px-3.5 py-3 dark:border-emerald-500/25 dark:bg-[#12151c]/60">
          <ValidityBar current={current} />
        </div>
      )}

      <ul className="m-0 mt-6 flex flex-1 list-none flex-col gap-3 border-0 border-t border-solid border-slate-200 p-0 pt-6 text-sm text-slate-800 dark:border-[#272c38] dark:text-slate-200">
        {plan.features.map((feature) => (
          <li key={feature} className="flex items-start gap-2.5 leading-snug">
            <span className="mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"><Check size={12} strokeWidth={3} aria-hidden /></span>
            {feature}
          </li>
        ))}
      </ul>

      {!preview && (
        <button
          type="button"
          className={`mt-6 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-extrabold transition ${
            selected
              ? "border-0 bg-[#2962ff] text-white shadow-sm hover:bg-blue-700"
              : isCurrent
                ? "border border-emerald-500 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/60 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
                : "border border-slate-300 bg-slate-50 text-slate-800 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-200 dark:hover:border-blue-500/50 dark:hover:bg-[#1b2230] dark:hover:text-blue-300"
          }`}
          onClick={onSelect}
          aria-pressed={selected}
          aria-label={isCurrent ? `Renew ${plan.name}` : `Choose ${plan.name}`}
        >
          {selected ? <><Check size={15} aria-hidden /> {isCurrent ? "Selected for renewal" : "Selected"}</> : isCurrent ? <><RefreshCcw size={14} aria-hidden /> Renew {plan.name}</> : `Choose ${plan.name}`}
        </button>
      )}
    </article>
  );
}

function SummaryRow({ label, paise, value, tone, strong = false }: { label: ReactNode; paise?: number; value?: ReactNode; tone?: string; strong?: boolean }) {
  const amount = value ?? (paise === undefined ? null : paise < 0 ? `− ${inrFromPaise(-paise)}` : inrFromPaise(paise));
  return (
    <div className={`flex items-baseline justify-between gap-4 ${strong ? "text-sm font-semibold text-ink" : "text-sm text-ink-muted"}`}>
      <span className="min-w-0">{label}</span>
      <span className={`shrink-0 tabular-nums ${tone ?? ""}`}>{amount}</span>
    </div>
  );
}

const percentOf = (part: number, whole: number) => (whole > 0 ? Math.round((part * 100) / whole) : 0);

/**
 * The price breakdown at checkout, all from the server's quote: original price, each discount, the price GST is
 * charged on, GST, total savings and the final amount to pay.
 */
export function OrderSummaryLines({ quote }: { quote: QuoteDto }) {
  const pct = (bps: number) => `${(bps / 100).toFixed(bps % 100 ? 2 : 0)}%`;
  // What the discounts took off the original price (the same as quote.discountPaise unless discounts exceed the price).
  const savingsPaise = quote.basePaise - quote.taxablePaise;
  const none = <span className="text-ink-faint">None</span>;
  return (
    <div className="flex flex-col gap-3" aria-label="Checkout summary">
      <SummaryRow label="Original price" paise={quote.basePaise} />
      <SummaryRow
        label={<>Plan discount{quote.planDiscountPaise > 0 && <span className="ml-1.5 text-2xs font-bold text-profit">{percentOf(quote.planDiscountPaise, quote.basePaise)}% off</span>}</>}
        paise={quote.planDiscountPaise > 0 ? -quote.planDiscountPaise : undefined}
        value={quote.planDiscountPaise > 0 ? undefined : none}
        tone="text-profit"
      />
      {quote.offer && quote.offer.discountPaise > 0 && <SummaryRow label={<>Offer · {quote.offer.name}</>} paise={-quote.offer.discountPaise} tone="text-profit" />}
      <SummaryRow
        label={
          <>
            Additional coupon discount
            {quote.coupon && <span className="ml-1.5 rounded border border-solid border-border px-1.5 py-px font-mono text-2xs text-ink">{quote.coupon.code}</span>}
          </>
        }
        paise={quote.coupon ? -quote.coupon.discountPaise : undefined}
        value={quote.coupon ? undefined : <span className="text-ink-faint">Not applied</span>}
        tone="text-profit"
      />
      <div className="border-0 border-t border-dashed border-border" />
      <SummaryRow label="Price after discounts" paise={quote.taxablePaise} strong />
      <SummaryRow label={`${quote.taxLabel} (${pct(quote.taxBps)})`} value={`+ ${inrFromPaise(quote.taxPaise)}`} />
      <div className="border-0 border-t border-dashed border-border" />
      <div
        className={`flex items-center justify-between gap-4 rounded-xl px-4 py-2.5 ${savingsPaise > 0 ? "bg-profit-soft text-[#07865f] dark:text-emerald-300" : "bg-surface-alt text-ink-muted"}`}
        aria-label="Total savings"
      >
        <span className="flex min-w-0 items-start gap-1.5">
          <BadgeCheck size={15} className="mt-0.5 shrink-0" aria-hidden />
          <span>
            <span className="block text-sm font-semibold">Total savings</span>
            {savingsPaise > 0 && <span className="block text-2xs font-semibold opacity-80">{percentOf(savingsPaise, quote.basePaise)}% off the original price</span>}
          </span>
        </span>
        <strong className="shrink-0 text-sm font-bold tabular-nums">{inrFromPaise(savingsPaise)}</strong>
      </div>
      <div className="flex items-center justify-between gap-4 rounded-xl bg-surface-alt px-4 py-3.5" aria-label="Final payable amount">
        <span>
          <span className="block text-sm font-bold text-ink">Final payable amount</span>
          <span className="block text-2xs text-ink-muted">Including {quote.taxLabel} · one-time payment</span>
        </span>
        <strong className="text-2xl font-extrabold tabular-nums tracking-tight text-ink">{inrFromPaise(quote.totalPaise)}</strong>
      </div>
      {quote.notes.map((note) => <p key={note} className="m-0 text-xs text-ink-muted">{note}</p>)}
    </div>
  );
}

/**
 * The order summary for one plan: the offers to pick from, a coupon field (both checked by the server as soon as a
 * coupon is applied), every discount, GST,
 * the total - and the pay button. `onPaid` runs once the payment is verified.
 */
export function CheckoutPanel({ plan, onPaid }: { plan: PublicPlanDto; onPaid: () => void }) {
  const signedIn = Boolean(getToken());
  const [getQuote, quoteState] = useGetQuoteMutation();
  const checkout = useCheckout();
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [quote, setQuote] = useState<QuoteDto | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  /** The applied coupon came from the offers dropdown, which then shows it - the code field steps aside. */
  const [pickedFromList, setPickedFromList] = useState(false);

  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    getQuote({ planId: plan.id, couponCode: appliedCoupon })
      .unwrap()
      // A refused coupon's message stays up (the re-price without it mustn't wipe it); applying a new code clears it.
      .then((q) => live && setQuote(q))
      .catch((error: { message?: string }) => {
        if (!live || !appliedCoupon) return;
        setCouponError(error.message ?? "That coupon can't be used");
        setAppliedCoupon(null);
      });
    return () => {
      live = false;
    };
  }, [signedIn, plan.id, appliedCoupon, getQuote]);

  const apply = () => {
    const code = couponInput.trim().toUpperCase();
    setCouponError(null);
    setPickedFromList(false);
    setAppliedCoupon(code || null);
  };
  /** Picked from the offers dropdown (null = removed): applied like a typed code, so the server checks it the same way. */
  const pick = (code: string | null) => {
    setCouponError(null);
    setCouponInput("");
    setPickedFromList(code !== null);
    setAppliedCoupon(code);
  };
  const pay = async () => {
    if (await checkout.pay(plan.id, appliedCoupon)) onPaid();
  };
  const busy = checkout.state.phase === "working";

  return (
    <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-300/90 bg-white shadow-md dark:border-[#272c38] dark:bg-[#171b24]" aria-label="Checkout">
      <header className="flex items-center justify-between gap-3 border-0 border-b border-solid border-slate-200 bg-[#f4f7fc] px-6 py-4 dark:border-[#272c38] dark:bg-[#141820]">
        <div>
          <h3 className="m-0 text-base font-extrabold text-slate-950 dark:text-white">Order summary</h3>
          <p className="m-0 mt-0.5 text-xs text-slate-600 dark:text-slate-400">{plan.name} · {durationLabel(plan.durationDays)}</p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-2.5 py-1 text-2xs font-bold text-slate-700 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-300"><Lock size={11} aria-hidden /> Secure</span>
      </header>

      <div className="flex flex-col gap-6 px-6 py-6">
        {!signedIn ? (
          <div className="rounded-xl bg-surface-alt px-4 py-5 text-center">
            <p className="m-0 text-sm text-ink-muted">Sign in to apply a coupon and complete your purchase.</p>
            <Link to="/login" className="sb-btn sb-btn-primary mt-4 w-full">Sign in to continue</Link>
          </div>
        ) : (
          <>
            <CheckoutOffers planId={plan.id} appliedCode={appliedCoupon} onSelect={pick} disabled={quoteState.isLoading || busy} />

            {!(pickedFromList && quote?.coupon) && (
            <div>
              <label htmlFor="sb-coupon" className="mb-2 block text-xs font-semibold text-ink">Coupon code</label>
              {quote?.coupon ? (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-profit/30 bg-profit-soft px-3 py-2.5 text-sm" role="status">
                  <span className="flex min-w-0 items-center gap-2 text-[#07865f]"><BadgeCheck size={16} className="shrink-0" aria-hidden /> <span className="font-medium">{`${quote.coupon.code} applied - you save ${inrFromPaise(quote.coupon.discountPaise)}`}</span></span>
                  <button type="button" aria-label="Remove coupon" className="sb-icon-btn" onClick={() => { setAppliedCoupon(null); setCouponInput(""); setPickedFromList(false); }}><X size={15} /></button>
                </div>
              ) : (
                <>
                  <div className={`sb-coupon ${couponError ? "has-error" : ""}`}>
                    <Tag size={15} className="shrink-0 text-ink-faint" aria-hidden />
                    <input
                      id="sb-coupon"
                      value={couponInput}
                      onChange={(event) => setCouponInput(event.target.value)}
                      onKeyDown={(event) => event.key === "Enter" && apply()}
                      placeholder="e.g. WELCOME10"
                      aria-label="Coupon code"
                      aria-invalid={Boolean(couponError)}
                      maxLength={40}
                    />
                    <button type="button" onClick={apply} disabled={quoteState.isLoading || !couponInput.trim()}>Apply</button>
                  </div>
                  {couponError && <p className="m-0 mt-2 text-xs text-loss" role="alert">{couponError}</p>}
                </>
              )}
            </div>
            )}

            {quote ? (
              <OrderSummaryLines quote={quote} />
            ) : (
              <div className="flex flex-col gap-3" aria-busy="true" aria-label="Calculating your price">
                {[70, 55, 62, 48].map((w) => <div key={w} className="sb-skeleton h-4" style={{ width: `${w}%` }} />)}
                <div className="sb-skeleton h-14 w-full rounded-xl" />
              </div>
            )}

            <div className="flex flex-col gap-3">
              <button type="button" className="sb-btn sb-btn-primary sb-btn-lg w-full" disabled={!quote || busy} onClick={() => void pay()}>
                {busy ? <><Loader2 size={16} className="animate-spin" aria-hidden /> Processing…</> : <><Lock size={15} aria-hidden /> {quote ? `Pay ${inrFromPaise(quote.totalPaise)}` : "Pay"}</>}
              </button>
              {checkout.state.phase !== "idle" && (
                <p className={`m-0 text-center text-xs ${checkout.state.phase === "failed" ? "text-loss" : checkout.state.phase === "done" ? "text-[#07865f]" : "text-ink-muted"}`} role="status">
                  {checkout.state.message}{" "}
                  {(checkout.state.phase === "failed" || checkout.state.phase === "cancelled") && checkout.state.paymentId && (
                    <button type="button" className="sb-link" onClick={() => void checkout.retry((checkout.state as { paymentId: string }).paymentId)}>Retry payment</button>
                  )}
                </p>
              )}
              <p className="m-0 text-center text-2xs leading-relaxed text-ink-faint">By paying you agree to the terms of service. One-time payment - nothing renews or debits automatically.</p>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function StepHeading({ n, title, hint }: { n: number; title: string; hint?: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#2962ff] text-xs font-extrabold text-white shadow-sm">{n}</span>
      <div>
        <h2 className="m-0 text-base font-extrabold text-slate-950 dark:text-white">{title}</h2>
        {hint && <p className="m-0 text-xs text-slate-600 dark:text-slate-400">{hint}</p>}
      </div>
    </div>
  );
}

function TrialBanner({ trial, available, busy, signedIn, onStart, error }: { trial: PublicPlanDto; available: boolean; busy: boolean; signedIn: boolean; onStart: () => void; error: string | null }) {
  return (
    <section
      className="flex flex-col gap-4 rounded-2xl border border-slate-300/90 border-l-[4px] border-l-[#2962ff] bg-white px-6 py-5 shadow-sm dark:border-[#272c38] dark:border-l-[#2962ff] dark:bg-[#171b24] sm:flex-row sm:items-center sm:justify-between"
      aria-label="Free trial"
    >
      <div className="flex items-start gap-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-700 shadow-sm dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-400">
          <Gift size={20} aria-hidden />
        </span>
        <div>
          <h2 className="m-0 text-base font-extrabold text-slate-950 dark:text-white">
            {available ? `Try everything free for ${trial.durationDays} days` : "You've used your free trial"}
          </h2>
          <p className="m-0 mt-1 text-sm text-slate-600 dark:text-slate-300">
            {available ? "Full premium access, no card needed. Once per account — pick a plan any time after." : "Choose a plan below to keep every premium feature switched on."}
          </p>
          {error && <p className="m-0 mt-2 text-xs font-semibold text-rose-700 dark:text-rose-400" role="alert">{error}</p>}
        </div>
      </div>
      {available && (signedIn ? (
        <button
          type="button"
          className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-[#2962ff] px-5 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={busy}
          onClick={onStart}
        >
          {busy ? <><Loader2 size={15} className="animate-spin" aria-hidden /> Starting…</> : "Start free trial"}
        </button>
      ) : (
        <Link to="/login" className="inline-flex shrink-0 items-center justify-center rounded-xl bg-[#2962ff] px-5 py-2.5 text-sm font-extrabold text-white no-underline shadow-sm hover:bg-blue-700">
          Sign in to start
        </Link>
      ))}
    </section>
  );
}

/**
 * The free-trial banner, plan cards and checkout - the pricing page and the onboarding "Choose your plan" step both
 * use this. `onActivated` runs once a trial starts or a payment is verified.
 */
export function PlanChooser({ onActivated, initialPlanId = null }: { onActivated: (kind: "trial" | "paid") => void; initialPlanId?: string | null }) {
  const signedIn = Boolean(getToken());
  const { data, isLoading, isError } = useGetPlansQuery();
  const { data: mine } = useGetMySubscriptionQuery(undefined, { skip: !signedIn });
  const [startTrial, trialState] = useStartTrialMutation();
  const [planId, setPlanId] = useState<string | null>(initialPlanId);
  const [trialError, setTrialError] = useState<string | null>(null);
  const checkoutRef = useRef<HTMLDivElement>(null);

  const trial = data?.plans.find((plan) => plan.isTrial) ?? null;
  const paid = data?.plans.filter((plan) => !plan.isTrial) ?? [];
  // Nothing picked yet: the featured plan is preselected, so the price is visible at a glance.
  const selected = paid.find((plan) => plan.id === planId) ?? paid.find((plan) => plan.highlight) ?? paid[0] ?? null;
  const renewal = mine?.access.active && mine.access.status === "ACTIVE";
  // The plan the user is on now (trial or paid) and its own dates; a renewal already bought for it is shown with it.
  const period = mine?.access.active && mine.current && (mine.current.status === "ACTIVE" || mine.current.status === "TRIAL") ? mine.current : null;
  const currentInfo: CurrentPlanInfo | null = period
    ? {
        startAt: period.startAt, endAt: period.endAt, daysLeft: daysUntil(period.endAt), cancelAtPeriodEnd: mine?.access.cancelAtPeriodEnd ?? false,
        booked: mine?.upcoming.find((next) => next.planId === period.planId) ?? null,
      }
    : null;
  const currentIsTrial = period?.status === "TRIAL";
  // Buying during the trial keeps its unused time: the server adds it to the end of the paid period.
  const trialCarryMs = currentIsTrial && period ? Math.max(0, Date.parse(period.endAt) - Date.now()) : 0;
  const currentInGrid = Boolean(period && !currentIsTrial && paid.some((plan) => plan.id === period.planId));

  const choose = (id: string) => {
    setPlanId(id);
    // On narrow screens the checkout sits below the grid - bring it into view.
    if (window.matchMedia?.("(max-width: 1023px)").matches) checkoutRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  };
  // Renew from the summary: pick the current plan and go straight to checkout.
  const renew = (id: string) => {
    setPlanId(id);
    requestAnimationFrame(() => checkoutRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" }));
  };
  const onTrial = async () => {
    setTrialError(null);
    try {
      await startTrial().unwrap();
      onActivated("trial");
    } catch (error) {
      setTrialError((error as { message?: string }).message ?? "Couldn't start the trial");
    }
  };

  if (isLoading) {
    return (
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading plans">
        {[0, 1, 2].map((i) => <div key={i} className="sb-skeleton h-[420px] rounded-2xl" />)}
      </div>
    );
  }
  if (isError || !data) return <p className="rounded-xl bg-loss-soft px-4 py-6 text-center text-sm text-loss" role="alert">We couldn't load the plans. Refresh to try again.</p>;

  return (
    <div className="flex flex-col gap-10">
      {data.offers.length > 0 && (
        <div className="flex flex-wrap justify-center gap-2" aria-label="Current offers">
          {data.offers.map((offer) => (
            <span key={offer.id} className="inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-4 py-1.5 text-xs font-semibold text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300">
              <Sparkles size={13} aria-hidden /> {offer.name}{offer.description ? ` - ${offer.description}` : ""} <span className="font-normal text-amber-700 dark:text-amber-200/80">· ends {istDate(offer.endsAt)}</span>
            </span>
          ))}
        </div>
      )}

      {period && currentInfo && (
        <CurrentPlanBanner
          name={currentIsTrial ? "Free trial" : period.planName}
          isTrial={currentIsTrial}
          offered={currentInGrid}
          current={currentInfo}
          onRenew={currentInGrid && !currentInfo.booked ? () => renew(period.planId) : undefined}
        />
      )}

      {trial && !currentInfo && (data.trialAvailable || signedIn) && (
        <TrialBanner trial={trial} available={data.trialAvailable} busy={trialState.isLoading} signedIn={signedIn} onStart={() => void onTrial()} error={trialError} />
      )}

      {paid.length > 0 && (
        <section className="flex flex-col gap-6" aria-label="Plans">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <StepHeading n={1} title={currentInGrid ? "Renew or change your plan" : "Choose your plan"} hint="All plans unlock the same premium tools - longer plans cost less per month." />
            {currentInGrid && (
              <ul className="m-0 flex list-none items-center gap-4 p-0 text-xs font-semibold text-slate-600 dark:text-slate-400" aria-label="Legend">
                <li className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" aria-hidden /> Your plan now</li>
                <li className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#2962ff]" aria-hidden /> Selected to buy</li>
              </ul>
            )}
          </div>
          <div className="grid gap-6 pt-2" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 250px), 1fr))" }}>
            {paid.map((plan) => <PlanCard key={plan.id} plan={plan} selected={plan.id === selected?.id} onSelect={() => choose(plan.id)} current={currentInGrid && plan.id === period?.planId ? currentInfo : null} />)}
          </div>
        </section>
      )}

      {selected && (
        <section ref={checkoutRef} className="flex scroll-mt-6 flex-col gap-6" aria-label="Review and pay">
          <StepHeading
            n={2}
            title="Review and pay"
            hint={renewal ? `Your new period starts ${istDate(mine?.access.endsAt)}, right after your current plan - no days lost.` : trialCarryMs > 0 ? "Access starts the moment your payment is confirmed - with your remaining trial days added on top." : "Access starts the moment your payment is confirmed."}
          />
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
            <div className="flex flex-col gap-6 rounded-2xl border border-slate-300/90 bg-white p-6 shadow-sm dark:border-[#272c38] dark:bg-[#171b24]">
              <div className="flex items-start gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#2962ff] text-white shadow-sm"><CalendarCheck size={20} aria-hidden /></span>
                <div className="min-w-0">
                  <p className="m-0 text-2xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                    {renewal && currentInGrid ? (selected.id === period?.planId ? "Renewing your current plan" : `Your next plan, after ${period?.planName}`) : "You're getting"}
                  </p>
                  <h3 className="m-0 mt-0.5 text-lg font-extrabold text-slate-950 dark:text-white">{selected.name} · {durationLabel(selected.durationDays)} of premium</h3>
                  <p className="m-0 mt-1 text-sm text-slate-600 dark:text-slate-400">{selected.features.length} premium tools, unlocked for {selected.durationDays} days.</p>
                  {trialCarryMs > 0 && period && (
                    <p className="m-0 mt-3 flex items-start gap-2 rounded-xl border border-solid border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200" aria-label="Trial days carried over">
                      <Gift size={16} className="mt-0.5 shrink-0" aria-hidden />
                      <span>
                        <strong className="font-bold">+ {durationInWords(trialCarryMs)} from your free trial.</strong> {selected.durationDays} days + the trial time left - valid until{" "}
                        <strong className="font-bold">{istDate(new Date(Date.parse(period.endAt) + selected.durationDays * 86_400_000).toISOString())}</strong>.
                      </span>
                    </p>
                  )}
                </div>
              </div>
              <div className="border-0 border-t border-solid border-slate-200 dark:border-[#272c38]" />
              <TrustBadges layout="stacked" />
            </div>
            <CheckoutPanel key={selected.id} plan={selected} onPaid={() => onActivated("paid")} />
          </div>
        </section>
      )}
    </div>
  );
}
