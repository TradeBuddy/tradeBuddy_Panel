import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, Lock, X } from "lucide-react";
import { useAppSelector } from "../app/hooks";
import { useGetMySubscriptionQuery } from "../api/subscriptionApi";
import { lapseCopy, lapseOf } from "../features/subscription/expiry";

const DISMISS_KEY = "tradebuddy.planLapsedBannerHidden";

/** Billing and plan pages already say all of this. */
const QUIET_PREFIXES = ["/pricing", "/subscription", "/choose-plan", "/onboarding", "/login", "/forgot-password", "/reset-password"];

/**
 * A slim bar on every page once the free trial (or a plan) has run out: what happened, that the account's data is
 * kept, and the way to a plan. Hidden for the rest of the browser session when closed - it comes back on the next
 * visit until a plan is active again.
 */
export function PlanLapsedBanner() {
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const { pathname } = useLocation();
  const { data } = useGetMySubscriptionQuery(undefined, { skip: !isAuthenticated });
  const lapse = lapseOf(data);
  const signature = lapse ? `${lapse.kind}:${lapse.endedAt ?? ""}` : "";
  const [hiddenFor, setHiddenFor] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(DISMISS_KEY);
    } catch {
      return null;
    }
  });

  if (!lapse || hiddenFor === signature || QUIET_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return null;
  const copy = lapseCopy(lapse);

  const hide = () => {
    setHiddenFor(signature);
    try {
      sessionStorage.setItem(DISMISS_KEY, signature);
    } catch {
      // storage blocked - hidden until reload
    }
  };

  return (
    <div
      role="status"
      aria-label={copy.badge}
      className="border-0 border-b border-solid border-rose-200 bg-rose-50 px-4 py-2 text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-100 md:px-6"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-solid border-rose-300 bg-white px-2 py-0.5 text-2xs font-extrabold uppercase tracking-wide text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200">
          <Lock size={11} aria-hidden /> {copy.badge}
        </span>
        <span className="min-w-0 flex-1 text-xs leading-snug">
          <strong className="font-bold">{copy.line}</strong> Premium features are locked. Your watchlist, positions, alerts and
          history are kept, and you can still manage and exit anything you hold.
        </span>
        <span className="ml-auto flex items-center gap-2">
          <Link
            to="/pricing"
            className="inline-flex items-center gap-1 rounded-full bg-[#2962ff] px-3 py-1 text-2xs font-extrabold text-white no-underline shadow-sm hover:bg-[#1e53e5]"
          >
            {copy.cta} <ArrowRight size={12} aria-hidden />
          </Link>
          <button
            type="button"
            onClick={hide}
            aria-label="Hide for now"
            title="Hide for now"
            className="cursor-pointer rounded border-0 bg-transparent p-0.5 text-rose-700/70 hover:text-rose-900 dark:text-rose-200/70 dark:hover:text-white"
          >
            <X size={14} aria-hidden />
          </button>
        </span>
      </div>
    </div>
  );
}
