import type { SubscriptionStatusDto } from "../../api/subscriptionTypes";
import { istDate } from "../../api/subscriptionTypes";

/**
 * What a signed-in trader without premium access sees. The free trial and paid plans end the same way on the server
 * (premium features answer 402, nothing is deleted); this only words it right - "your free trial has ended" is not
 * "renew your subscription".
 */
export type Lapse = { kind: "trial" | "plan"; endedAt: string | null };

/** Set when access ran out (trial or plan) while plans are enforced; null while active, never subscribed, or loading. */
export function lapseOf(data: SubscriptionStatusDto | null | undefined): Lapse | null {
  if (!data || !data.enforced || data.access.active || data.access.status !== "EXPIRED") return null;
  return { kind: data.access.endedFrom === "TRIAL" ? "trial" : "plan", endedAt: data.access.endedAt ?? null };
}

/** Premium pages are locked: plans are enforced and there's no trial or plan running (ended, or never started). */
export const premiumLocked = (data: SubscriptionStatusDto | null | undefined) => Boolean(data && data.enforced && !data.access.active);

export function lapseCopy(lapse: Lapse) {
  const on = lapse.endedAt ? ` on ${istDate(lapse.endedAt)}` : "";
  return lapse.kind === "trial"
    ? {
        badge: "Trial expired",
        title: "Your free trial has ended",
        line: `Your free trial ended${on}.`,
        body: "Choose a plan to switch the Radar, Market Watch, Option Chain, Insights and new trade tracking back on.",
        cta: "Choose a plan",
      }
    : {
        badge: "Plan expired",
        title: "Your subscription has ended",
        line: `Your premium access ended${on}.`,
        body: "Renew to switch the Radar, Market Watch, Option Chain, Insights and new trade tracking back on.",
        cta: "Renew now",
      };
}

/** Pages behind a plan (App.tsx wraps them in RequirePlan). Labels match the sidebar. */
export const PREMIUM_PAGES: ReadonlyArray<{ path: string; label: string }> = [
  { path: "/", label: "Dashboard" },
  { path: "/radar", label: "Radar" },
  { path: "/market", label: "Market Watch" },
  { path: "/option-chain", label: "Option Chain" },
  { path: "/insights", label: "Insights" },
  { path: "/opportunity/", label: "Opportunity analysis" },
  { path: "/instrument/", label: "Instrument analysis" },
];

/** The premium page a path belongs to, if any ("/" only matches the dashboard itself). */
export function premiumPageFor(pathname: string | null | undefined) {
  if (!pathname) return null;
  return PREMIUM_PAGES.find((page) => (page.path.endsWith("/") && page.path !== "/" ? pathname.startsWith(page.path) : pathname === page.path)) ?? null;
}

/** What stays open on a free account - everything the user already has, and managing it. */
export const FREE_PAGES: ReadonlyArray<{ to: string; label: string; detail: string }> = [
  { to: "/holdings", label: "Holdings", detail: "Track, manage and exit positions you already hold" },
  { to: "/trades", label: "Watchlist", detail: "Your saved setups and locked trades" },
  { to: "/alerts", label: "Alerts", detail: "Exit and risk alerts on open positions keep coming" },
  { to: "/pnl", label: "P&L", detail: "Realised and open profit and loss" },
  { to: "/eod-report", label: "Day Report", detail: "Past daily reports and the calendar" },
  { to: "/preferences", label: "Preferences", detail: "Your trading profile and settings" },
  { to: "/subscription", label: "Subscription", detail: "Plan history and invoices" },
  { to: "/guide", label: "Guide", detail: "How TradeBuddy works" },
];
