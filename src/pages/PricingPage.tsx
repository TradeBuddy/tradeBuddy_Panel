import { useNavigate, useSearchParams } from "react-router-dom";
import { ChevronDown, Crown } from "lucide-react";
import { getToken } from "../api/baseApi";
import { useGetMySubscriptionQuery } from "../api/subscriptionApi";
import { lapseCopy, lapseOf } from "../features/subscription/expiry";
import { istDate } from "../api/subscriptionTypes";
import { PlanChooser } from "../features/subscription/components";

const FAQ = [
  ["Will I be charged automatically?", "No. Every plan is a one-time payment for a fixed period. Nothing renews or debits on its own - we remind you before your plan ends and you renew if you want to."],
  ["What happens if I renew early?", "The new period starts the moment your current one ends, so you never lose paid days."],
  ["I'm on the free trial - do I lose the days left if I buy now?", "No. A plan bought during the trial starts right away, and the trial time you haven't used is added to the end of it - buy a 30-day plan with 7 trial days left and you get 37 days."],
  ["What happens when my plan ends?", "Premium tools (the Radar, strategy analysis, option chain and new trade tracking) pause. Your settings, watchlist, history and open positions stay - you can still manage and exit anything you hold."],
  ["Can I cancel?", "Yes, any time from My Subscription - either at the end of your period (you keep access until then) or immediately."],
  ["How do I pay, and is it safe?", "Checkout is handled by Razorpay with UPI, cards and netbanking. Card and UPI details never reach TradeBuddy. An invoice is available for every payment."],
  ["Is this investment advice?", "No. A subscription unlocks software features. It doesn't change your risk limits, and automated trading stays off unless separately enabled."],
];

export function Faq() {
  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-6" aria-label="Frequently asked questions">
      <div className="text-center">
        <h2 className="m-0 text-xl font-bold tracking-tight text-ink">Frequently asked questions</h2>
        <p className="m-0 mt-2 text-sm text-ink-muted">Everything about billing, renewals and access.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {FAQ.map(([question, answer]) => (
          <details key={question} className="group rounded-2xl border border-border bg-surface px-5 py-4 shadow-sm transition-colors open:border-primary/30">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-ink [&::-webkit-details-marker]:hidden">
              {question}
              <ChevronDown size={16} className="shrink-0 text-ink-faint transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <p className="m-0 mt-3 text-sm leading-relaxed text-ink-muted">{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

/** Plans, the free trial, coupons and checkout. Open signed out (to browse) and after expiry (to renew). */
export function PricingPage() {
  const signedIn = Boolean(getToken());
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { data: mine } = useGetMySubscriptionQuery(undefined, { skip: !signedIn });
  const access = mine?.access;

  const subtitle = access?.active
    ? `You're on ${access.status === "TRIAL" ? "the free trial" : access.planName} until ${istDate(access.endsAt)}. ${access.status === "ACTIVE" ? "Renewing now adds a new period that starts when this one ends." : "A paid plan starts right away, and the days left on your trial are added to it."}`
    : lapseOf(mine)
      ? `${lapseCopy(lapseOf(mine)!).line} Choose a plan to switch the Radar and premium tools back on - your settings, positions and history are kept.`
      : access?.status === "EXPIRED"
      ? "Your premium access has ended. Renew to switch the Radar and premium tools back on - your settings and history are kept."
      : "Start free, then choose the plan that suits your trading. Simple pricing in INR, GST added at checkout.";

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-12 px-4 pb-16 pt-6 sm:px-6">
      <section className="relative overflow-hidden rounded-3xl bg-[#0b1f4d] px-6 py-12 text-center text-white sm:px-12 sm:py-16">
        <div className="pointer-events-none absolute inset-0 bg-transparent" aria-hidden />
        <div className="relative">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-2xs font-bold uppercase tracking-[.14em]"><Crown size={13} aria-hidden /> TradeBuddy Premium</span>
          <h1 className="mx-auto mb-0 mt-5 max-w-2xl text-3xl font-extrabold leading-tight tracking-tight sm:text-[2.6rem]">Trade with clarity, not guesswork</h1>
          <p className="mx-auto mb-0 mt-4 max-w-xl text-[0.95rem] leading-relaxed text-white/75">{subtitle}</p>
        </div>
      </section>

      <PlanChooser initialPlanId={params.get("plan")} onActivated={(kind) => navigate(`/subscription?welcome=${kind}`)} />

      <Faq />
    </div>
  );
}
