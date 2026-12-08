import type { ReactElement } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useGetOnboardingStateQuery } from "../api/onboardingApi";
import type { OnboardingStep } from "../api/types";

const paths: Record<OnboardingStep, string> = { WELCOME: "/onboarding/welcome", SECURITY_PIN: "/onboarding/security-pin", SUBSCRIPTION: "/onboarding/subscription", UPSTOX_CONNECTION: "/onboarding/settings", SETTINGS: "/onboarding/settings", COMPLETED: "/" };
// Falls back to the Upstox step for any step this build does not know, instead of navigating to undefined.
export const pathFor = (step: string): string => (paths as Record<string, string>)[step] ?? "/onboarding/settings";
export function OnboardingRouteGuard({ children, requireComplete = false }: { children: ReactElement; requireComplete?: boolean }) {
  const { pathname, state } = useLocation();
  const { data, isLoading, isError } = useGetOnboardingStateQuery();
  if (isLoading) return <div className="route-loading">Preparing your workspace…</div>;
  if (isError || !data) return children;
  // The start request is authoritative for the immediate post-agreement transition. A status refetch
  // already in flight can briefly return the pre-registration cache and otherwise bounce to the dashboard.
  if ((state as { onboardingStarted?: boolean } | null)?.onboardingStarted) return children;
  if (requireComplete && data.onboardingStatus !== "COMPLETED") return <Navigate to={pathFor(data.onboardingStep)} replace />;
  if (!requireComplete && data.onboardingStatus === "COMPLETED") return <Navigate to="/" replace />;
  if (!requireComplete && pathname !== pathFor(data.onboardingStep) && data.onboardingStep !== "WELCOME") return <Navigate to={pathFor(data.onboardingStep)} replace />;
  return children;
}
