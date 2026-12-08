import { useEffect, type ReactElement } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, CheckCircle2, Loader2, Lock } from "lucide-react";
import { isAdminSession } from "../features/auth/adminSession";
import { useGetMySubscriptionQuery } from "../api/subscriptionApi";
import { useGetOnboardingStateQuery } from "../api/onboardingApi";
import { PlanChooser } from "../features/subscription/components";
import { OnboardingShell } from "./onboarding/OnboardingShell";
import { pathFor } from "../components/OnboardingRouteGuard";
import { FREE_PAGES, lapseCopy, lapseOf, premiumPageFor, type Lapse } from "../features/subscription/expiry";
import type { SubscriptionStatusDto } from "../api/subscriptionTypes";

/**
 * The dashboard and premium pages need a free trial or a plan while subscriptions are enforced. Without one, the
 * user is sent to choose a plan. Settings, billing, existing positions, alerts and history stay reachable (they're
 * not wrapped in this), so nobody is ever stuck holding a position they can't manage.
 */
export function RequirePlan({ children, inline = false }: { children: ReactElement; inline?: boolean }): ReactElement {
  const { data, isLoading, isError, refetch } = useGetMySubscriptionQuery();
  const { pathname } = useLocation();
  if (isLoading) return <div className="route-loading">Checking your plan…</div>;
  if (isError || !data) return (
    <div className="mx-auto mt-10 max-w-md rounded-2xl border border-border bg-surface px-6 py-8 text-center shadow-sm">
      <h1 className="m-0 text-lg font-bold text-ink">We couldn't verify your subscription</h1>
      <p className="m-0 mt-2 text-sm text-ink-muted">Reconnect and try again before opening your workspace.</p>
      <button type="button" className="sb-btn sb-btn-primary mt-6" onClick={() => void refetch()}>Try again</button>
    </div>
  );
  if (!data.enforced || data.access.active || isAdminSession()) return children;
  // Inline (the Options Radar under the Options | Futures switch): pick a plan right here, so the switch - and the
  // Futures side, which has no plan gate - stays on screen instead of the whole page jumping to /choose-plan.
  if (inline) return <InlinePlanPrompt data={data} from={pathname} />;
  // Which page was locked travels along, so the plan page can name it.
  return <Navigate to="/choose-plan" replace state={{ from: pathname }} />;
}

function InlinePlanPrompt({ data, from }: { data: SubscriptionStatusDto; from: string }) {
  const navigate = useNavigate();
  const lapse = lapseOf(data);
  return (
    <div data-dashboard-themed="true" className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 sm:px-6">
      <Heading expired={data.access.status === "EXPIRED"} lapse={lapse} lockedPage={premiumPageFor(from)?.label} />
      <PlanChooser onActivated={(kind) => navigate(`/subscription?welcome=${kind}`, { replace: true })} />
      {lapse && <StillAvailable />}
    </div>
  );
}

function Heading({ expired, lapse = null, lockedPage, compact = false }: { expired: boolean; lapse?: Lapse | null; lockedPage?: string; compact?: boolean }) {
  if (lapse) return <LapsedHeading lapse={lapse} lockedPage={lockedPage} />;
  return (
    <header className={`${compact ? "mb-4" : "mb-8"} mx-auto max-w-2xl text-center`}>
      <span
        className={`inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.14em] ${
          expired
            ? "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300"
            : "border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-300"
        }`}
      >
        {expired ? "Renew to continue" : "Choose your plan"}
      </span>
      <h1 className={`mb-0 ${compact ? "mt-2 text-xl sm:text-2xl" : "mt-3.5 text-2xl sm:text-[2rem]"} font-extrabold tracking-tight text-slate-950 dark:text-white`}>
        {expired ? "Your subscription has ended" : "How would you like to start?"}
      </h1>
      <p className={`mx-auto mb-0 ${compact ? "mt-1.5" : "mt-2.5"} max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-300`}>
        {expired
          ? "Renew to switch the Radar and premium tools back on. Your settings, watchlist, positions and history are all kept."
          : "Try every premium feature free, or pick a plan now. One-time payments — nothing renews or debits automatically."}
      </p>
    </header>
  );
}

/** Onboarding step 2 (while subscriptions are enforced): a free trial or a plan before connecting Upstox. */
export function OnboardingPlanPage() {
  const navigate = useNavigate();
  const { data: mine } = useGetMySubscriptionQuery();
  const { refetch } = useGetOnboardingStateQuery();
  const next = async () => {
    const result = await refetch();
    navigate(pathFor(result.data?.onboardingStep ?? "UPSTOX_CONNECTION"), { replace: true, state: { onboardingStarted: true } });
  };
  // Already has a trial or plan (e.g. came back to this page): straight on to the next step.
  useEffect(() => {
    if (mine?.access.active) void next();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine?.access.active]);
  return (
    <OnboardingShell wide>
      <Heading expired={false} compact />
      <PlanChooser onActivated={() => void next()} />
    </OnboardingShell>
  );
}

/** The plan page's heading once the free trial (or a plan) has run out: what ended and when, and what was locked. */
function LapsedHeading({ lapse, lockedPage }: { lapse: Lapse; lockedPage?: string }) {
  const copy = lapseCopy(lapse);
  return (
    <header className="mx-auto mb-8 max-w-2xl text-center">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-solid border-rose-300 bg-rose-50 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.14em] text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300">
        <Lock size={11} aria-hidden /> {copy.badge}
      </span>
      <h1 className="mb-0 mt-3.5 text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white sm:text-[2rem]">{copy.title}</h1>
      <p className="mx-auto mb-0 mt-2.5 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        {copy.line} {lockedPage ? <><strong className="font-semibold text-slate-800 dark:text-slate-100">{lockedPage}</strong> is a premium feature. </> : null}
        {copy.body} Your settings, watchlist, positions and history are all kept.
      </p>
    </header>
  );
}

/** What a free account still has - shown under the plans once access has run out. */
function StillAvailable({ lapsed = true }: { lapsed?: boolean }) {
  return (
    <section
      aria-labelledby="still-available-title"
      className="mx-auto mt-10 max-w-4xl rounded-2xl border border-solid border-slate-200 bg-white p-5 shadow-sm dark:border-[#272c38] dark:bg-[#151922] sm:p-6"
    >
      <h2 id="still-available-title" className="m-0 flex items-center gap-2 text-sm font-extrabold text-slate-950 dark:text-white">
        <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400" aria-hidden /> Still available without a plan
      </h2>
      <p className="m-0 mt-1 text-xs text-slate-500 dark:text-slate-400">
        {lapsed ? "Nothing on your account was deleted. These keep working as before:" : "These are open on every account:"}
      </p>
      <ul className="m-0 mt-4 grid list-none gap-2 p-0 sm:grid-cols-2">
        {FREE_PAGES.map((page) => (
          <li key={page.to}>
            <Link
              to={page.to}
              className="group flex items-center justify-between gap-3 rounded-xl border border-solid border-slate-200 px-3.5 py-2.5 no-underline transition hover:border-[#2962ff]/50 hover:bg-blue-50/40 dark:border-[#272c38] dark:hover:border-blue-500/40 dark:hover:bg-blue-500/5"
            >
              <span className="min-w-0">
                <span className="block text-xs font-bold text-slate-900 dark:text-slate-100">{page.label}</span>
                <span className="block text-[11px] leading-snug text-slate-500 dark:text-slate-400">{page.detail}</span>
              </span>
              <ArrowRight size={14} className="shrink-0 text-slate-400 transition group-hover:text-[#2962ff]" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Where a signed-in user without a trial or plan lands - after skipping onboarding, or once a plan has ended. */
export function ChoosePlanPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { data, isLoading } = useGetMySubscriptionQuery();
  if (isLoading) return <div className="flex justify-center py-16"><Loader2 className="animate-spin text-slate-400" aria-hidden /></div>;
  if (data && (!data.enforced || data.access.active)) return <Navigate to="/" replace />;
  const lapse = lapseOf(data);
  const from = (location.state as { from?: string } | null)?.from;
  return (
    <div
      data-dashboard-themed="true"
      className="min-h-full bg-[#eaeff7] px-4 pb-16 pt-8 text-slate-900 dark:bg-[#0f1115] dark:text-slate-100 sm:px-6"
    >
      <div className="mx-auto w-full max-w-6xl">
        <Heading expired={data?.access.status === "EXPIRED"} lapse={lapse} lockedPage={premiumPageFor(from)?.label} />
        <PlanChooser onActivated={(kind) => navigate(`/subscription?welcome=${kind}`, { replace: true })} />
        <StillAvailable lapsed={Boolean(lapse)} />
      </div>
    </div>
  );
}
