import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { BadgeCheck, CalendarCheck, Check, CreditCard, FileText, Gift, Loader2, Lock, RefreshCcw, ShieldCheck, Sparkles, Tag, X } from "lucide-react";
import { getToken } from "../../api/baseApi";
import { useGetMySubscriptionQuery, useGetPlansQuery, useGetQuoteMutation, useStartTrialMutation } from "../../api/subscriptionApi";
import { inrFromPaise, istDate, type PublicPlanDto, type QuoteDto } from "../../api/subscriptionTypes";
import { useCheckout } from "./useCheckout";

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

/** One paid plan on the pricing grid. `preview` renders it inert (used by the admin plan editor). */
export function PlanCard({ plan, selected = false, onSelect, preview = false }: { plan: PublicPlanDto; selected?: boolean; onSelect?: () => void; preview?: boolean }) {
  const featured = Boolean(plan.highlight);
  const perMonth = perMonthPaise(plan);
  return (
    <article
      aria-label={`${plan.name} plan`}
      className={`relative flex h-full flex-col rounded-2xl border p-6 transition-all duration-200 ${preview ? "" : "hover:-translate-y-0.5 hover:shadow-md"} ${
        selected
          ? "border-[#2962ff] bg-white ring-2 ring-[#2962ff]/25 shadow-[0_14px_34px_rgba(37,99,235,.14)] dark:border-[#2962ff] dark:bg-[#171b24]"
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
              : "border border-slate-300 bg-slate-50 text-slate-800 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-200 dark:hover:border-blue-500/50 dark:hover:bg-[#1b2230] dark:hover:text-blue-300"
          }`}
          onClick={onSelect}
          aria-pressed={selected}
          aria-label={`Choose ${plan.name}`}
        >
          {selected ? <><Check size={15} aria-hidden /> Selected</> : `Choose ${plan.name}`}
        </button>
      )}
    </article>
  );
}

function SummaryRow({ label, paise, tone, strong = false }: { label: ReactNode; paise: number; tone?: string; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 ${strong ? "text-sm font-semibold text-ink" : "text-sm text-ink-muted"}`}>
      <span className="min-w-0">{label}</span>
      <span className={`shrink-0 tabular-nums ${tone ?? ""}`}>{paise < 0 ? `− ${inrFromPaise(-paise)}` : inrFromPaise(paise)}</span>
    </div>
  );
}

export function OrderSummaryLines({ quote }: { quote: QuoteDto }) {
  const pct = (bps: number) => `${(bps / 100).toFixed(bps % 100 ? 2 : 0)}%`;
  return (
    <div className="flex flex-col gap-3" aria-label="Checkout summary">
      <SummaryRow label="Plan price" paise={quote.basePaise} />
      {quote.planDiscountPaise > 0 && <SummaryRow label="Plan discount" paise={-quote.planDiscountPaise} tone="text-profit" />}
      {quote.offer && <SummaryRow label={<>Offer · {quote.offer.name}</>} paise={-quote.offer.discountPaise} tone="text-profit" />}
      {quote.coupon && <SummaryRow label={<>Coupon · <span className="font-mono">{quote.coupon.code}</span></>} paise={-quote.coupon.discountPaise} tone="text-profit" />}
      <div className="border-0 border-t border-dashed border-border" />
      <SummaryRow label="Subtotal" paise={quote.taxablePaise} strong />
      <SummaryRow label={`${quote.taxLabel} (${pct(quote.taxBps)})`} paise={quote.taxPaise} />
      <div className="mt-1 flex items-center justify-between gap-4 rounded-xl bg-surface-alt px-4 py-3.5">
        <span className="text-sm font-bold text-ink">Total due today</span>
        <strong className="text-2xl font-extrabold tabular-nums tracking-tight text-ink">{inrFromPaise(quote.totalPaise)}</strong>
      </div>
      {quote.discountPaise > 0 && (
        <p className="m-0 flex items-center justify-center gap-1.5 text-xs font-semibold text-[#07865f]"><BadgeCheck size={14} aria-hidden /> You save {inrFromPaise(quote.discountPaise)} on this order</p>
      )}
      {quote.notes.map((note) => <p key={note} className="m-0 text-xs text-ink-muted">{note}</p>)}
    </div>
  );
}

/**
 * The order summary for one plan: coupon field (checked by the server as soon as it's applied), every discount, GST,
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
    setAppliedCoupon(code || null);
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
            <div>
              <label htmlFor="sb-coupon" className="mb-2 block text-xs font-semibold text-ink">Coupon code</label>
              {quote?.coupon ? (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-profit/30 bg-profit-soft px-3 py-2.5 text-sm" role="status">
                  <span className="flex min-w-0 items-center gap-2 text-[#07865f]"><BadgeCheck size={16} className="shrink-0" aria-hidden /> <span className="font-medium">{`${quote.coupon.code} applied - you save ${inrFromPaise(quote.coupon.discountPaise)}`}</span></span>
                  <button type="button" aria-label="Remove coupon" className="sb-icon-btn" onClick={() => { setAppliedCoupon(null); setCouponInput(""); }}><X size={15} /></button>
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

  const choose = (id: string) => {
    setPlanId(id);
    // On narrow screens the checkout sits below the grid - bring it into view.
    if (window.matchMedia?.("(max-width: 1023px)").matches) checkoutRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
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

      {trial && (data.trialAvailable || signedIn) && (
        <TrialBanner trial={trial} available={data.trialAvailable} busy={trialState.isLoading} signedIn={signedIn} onStart={() => void onTrial()} error={trialError} />
      )}

      {paid.length > 0 && (
        <section className="flex flex-col gap-6" aria-label="Plans">
          <StepHeading n={1} title="Choose your plan" hint="All plans unlock the same premium tools - longer plans cost less per month." />
          <div className="grid gap-6 pt-2" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 250px), 1fr))" }}>
            {paid.map((plan) => <PlanCard key={plan.id} plan={plan} selected={plan.id === selected?.id} onSelect={() => choose(plan.id)} />)}
          </div>
        </section>
      )}

      {selected && (
        <section ref={checkoutRef} className="flex scroll-mt-6 flex-col gap-6" aria-label="Review and pay">
          <StepHeading n={2} title="Review and pay" hint={renewal ? `Your new period starts ${istDate(mine?.access.endsAt)}, right after your current plan - no days lost.` : "Access starts the moment your payment is confirmed."} />
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
            <div className="flex flex-col gap-6 rounded-2xl border border-slate-300/90 bg-white p-6 shadow-sm dark:border-[#272c38] dark:bg-[#171b24]">
              <div className="flex items-start gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#2962ff] text-white shadow-sm"><CalendarCheck size={20} aria-hidden /></span>
                <div className="min-w-0">
                  <p className="m-0 text-2xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">You&apos;re getting</p>
                  <h3 className="m-0 mt-0.5 text-lg font-extrabold text-slate-950 dark:text-white">{selected.name} · {durationLabel(selected.durationDays)} of premium</h3>
                  <p className="m-0 mt-1 text-sm text-slate-600 dark:text-slate-400">{selected.features.length} premium tools, unlocked for {selected.durationDays} days.</p>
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
