import { Link } from "react-router-dom";
import { Crown } from "lucide-react";
import { useGetMySubscriptionQuery } from "../api/subscriptionApi";
import { istDate } from "../api/subscriptionTypes";
import { lapseCopy, lapseOf } from "../features/subscription/expiry";

/** The dashboard's subscription line: plan, expiry and days left - with a renew prompt as the end nears or after it. */
export function SubscriptionStatusCard() {
  const { data } = useGetMySubscriptionQuery();
  if (!data) return null;
  const { access } = data;
  const ending = access.active && access.daysLeft <= 7 && !data.upcoming.length;
  const tone = !access.active ? "border-loss/30 bg-loss-soft/70" : ending ? "border-amber-300 bg-amber-50" : "border-border bg-surface";
  const iconTone = !access.active ? "bg-loss/10 text-loss" : ending ? "bg-amber-100 text-amber-700" : "bg-primary-soft text-primary";

  let text: string;
  if (access.active) {
    text = `${access.status === "TRIAL" ? "Free trial" : access.planName} · until ${istDate(access.endsAt)} · ${access.daysLeft} day${access.daysLeft === 1 ? "" : "s"} left${access.cancelAtPeriodEnd ? " · cancelled, won't renew" : ""}`;
  } else if (lapseOf(data)) {
    const copy = lapseCopy(lapseOf(data)!);
    text = `${copy.line} Premium features are locked - your data is kept.`;
  } else if (access.status === "EXPIRED") {
    text = "Your premium access has ended - renew to switch the Radar and premium tools back on. Your data is kept.";
  } else {
    text = data.trialAvailable ? `Try every premium feature free for ${data.trialDays} days.` : "Choose a plan to unlock premium features.";
  }
  const lapse = lapseOf(data);
  const action = !access.active ? (lapse ? lapseCopy(lapse).cta : access.status === "EXPIRED" ? "Renew" : data.trialAvailable ? "Start free trial" : "See plans") : ending ? "Renew" : "Manage";

  return (
    <section className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border px-5 py-4 shadow-sm ${tone}`} aria-label="Your subscription">
      <span className="flex min-w-0 items-center gap-3 text-sm">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${iconTone}`}><Crown size={17} aria-hidden /></span>
        <span className="min-w-0 leading-snug text-ink-muted"><strong className="mr-1.5 font-semibold text-ink">Subscription</strong>{text}</span>
      </span>
      <Link to={access.active && !ending ? "/subscription" : "/pricing"} className={`sb-btn sb-btn-sm ${access.active && !ending ? "sb-btn-outline" : "sb-btn-primary"}`}>{action}</Link>
    </section>
  );
}
