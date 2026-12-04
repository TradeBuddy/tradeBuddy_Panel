import { useEffect, type ReactElement } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Loader2, LogOut } from "lucide-react";
import { isAdminSession } from "../features/auth/adminSession";
import { useGetMySubscriptionQuery } from "../api/subscriptionApi";
import { useGetOnboardingStateQuery } from "../api/onboardingApi";
import { PlanChooser } from "../features/subscription/components";
import { OnboardingShell } from "./onboarding/OnboardingShell";
import { pathFor } from "../components/OnboardingRouteGuard";

/**
 * The dashboard and premium pages need a free trial or a plan while subscriptions are enforced. Without one, the
 * user is sent to choose a plan. Settings, billing, existing positions, alerts and history stay reachable (they're
 * not wrapped in this), so nobody is ever stuck holding a position they can't manage.
 */
export function RequirePlan({ children, inline = false }: { children: ReactElement; inline?: boolean }): ReactElement {
  const { data, isLoading, isError, refetch } = useGetMySubscriptionQuery();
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
  if (inline) return <InlinePlanPrompt expired={data.access.status === "EXPIRED"} />;
  return <Navigate to="/choose-plan" replace />;
}

function InlinePlanPrompt({ expired }: { expired: boolean }) {
  const navigate = useNavigate();
  return (
    <div data-dashboard-themed="true" className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 sm:px-6">
      <Heading expired={expired} />
      <PlanChooser onActivated={(kind) => navigate(`/subscription?welcome=${kind}`, { replace: true })} />
    </div>
  );
}

function Heading({ expired, compact = false }: { expired: boolean; compact?: boolean }) {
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
    navigate(pathFor(result.data?.onboardingStep ?? "UPSTOX_CONNECTION"), { replace: true });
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

/** Where a signed-in user without a trial or plan lands - after skipping onboarding, or once a plan has ended. */
export function ChoosePlanPage() {
  const navigate = useNavigate();
  const { data, isLoading } = useGetMySubscriptionQuery();
  if (isLoading) return <div className="flex justify-center py-16"><Loader2 className="animate-spin text-slate-400" aria-hidden /></div>;
  if (data && (!data.enforced || data.access.active)) return <Navigate to="/" replace />;
  return (
    <div
      data-dashboard-themed="true"
      className="min-h-full bg-[#eaeff7] px-4 pb-16 pt-8 text-slate-900 dark:bg-[#0f1115] dark:text-slate-100 sm:px-6"
    >
      <div className="mx-auto w-full max-w-6xl">
        <Heading expired={data?.access.status === "EXPIRED"} />
        <PlanChooser onActivated={(kind) => navigate(`/subscription?welcome=${kind}`, { replace: true })} />
        <p className="mb-0 mt-10 flex items-center justify-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
          <LogOut size={12} aria-hidden /> You can still open Settings, My Subscription and any position you hold from the sidebar.
        </p>
      </div>
    </div>
  );
}
