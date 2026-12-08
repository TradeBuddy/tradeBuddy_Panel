import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAppSelector } from "../app/hooks";
import { Dialog } from "./Dialog";
import { SUBSCRIPTION_REQUIRED_EVENT } from "../api/baseApi";
import { isLegalPath } from "../features/legal/legal";

/**
 * One app-wide prompt for a premium feature without a subscription - raised by any API answering 402
 * SUBSCRIPTION_REQUIRED (baseApi). Says "renew" after an expiry and "start your trial / pick a plan" otherwise.
 * Shown at most once per page visit, so several premium requests failing together don't stack dialogs.
 */
export function SubscriptionPrompt() {
  const [prompt, setPrompt] = useState<{ message: string; expired: boolean; trialEnded: boolean } | null>(null);
  const [dismissedOn, setDismissedOn] = useState<string | null>(null);
  const { pathname } = useLocation();
  const riskAcknowledged = useAppSelector((state) => state.auth.riskAcknowledged);

  useEffect(() => {
    const onRequired = (event: Event) => {
      const detail = (event as CustomEvent<{ message?: string; expired?: boolean; trialEnded?: boolean }>).detail ?? {};
      setPrompt((current) => current ?? { message: detail.message ?? "This feature needs an active subscription.", expired: Boolean(detail.expired), trialEnded: Boolean(detail.trialEnded) });
    };
    window.addEventListener(SUBSCRIPTION_REQUIRED_EVENT, onRequired);
    return () => window.removeEventListener(SUBSCRIPTION_REQUIRED_EVENT, onRequired);
  }, []);

  // Wait for risk acknowledgment first so popups never stack on first launch.
  const billingPage = ["/pricing", "/subscription", "/choose-plan", "/onboarding"].some((prefix) => pathname.startsWith(prefix));
  if (!prompt || !riskAcknowledged || billingPage || isLegalPath(pathname) || dismissedOn === pathname) return null;
  const close = () => {
    setDismissedOn(pathname);
    setPrompt(null);
  };
  return (
    <Dialog title={prompt.trialEnded ? "Your free trial has ended" : prompt.expired ? "Your subscription has ended" : "Unlock premium features"} onClose={close} footer={
      <>
        <button type="button" className="sb-btn sb-btn-ghost" onClick={close}>Not now</button>
        <Link to="/pricing" className="sb-btn sb-btn-primary" onClick={() => setPrompt(null)}>{prompt.trialEnded ? "Choose a plan" : prompt.expired ? "Renew now" : "See plans & free trial"}</Link>
      </>
    }>
      <p className="m-0 text-sm leading-relaxed text-ink">{prompt.message}</p>
      <p className="m-0 mt-3 rounded-lg bg-surface-alt px-3 py-2.5 text-xs leading-relaxed text-ink-muted">Your settings, watchlist, open positions and history are kept - you can still manage and exit any position you hold.</p>
    </Dialog>
  );
}
