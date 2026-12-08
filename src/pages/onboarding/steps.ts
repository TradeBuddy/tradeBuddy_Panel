export interface OnboardingStepMeta {
  key: string;
  path: string;
  label: string;
}

const WELCOME: OnboardingStepMeta = { key: "welcome", path: "/onboarding/welcome", label: "Welcome" };
const SECURITY_PIN: OnboardingStepMeta = { key: "security-pin", path: "/onboarding/security-pin", label: "Security PIN" };
const PLAN: OnboardingStepMeta = { key: "plan", path: "/onboarding/subscription", label: "Choose plan" };
const SETTINGS: OnboardingStepMeta = { key: "settings", path: "/onboarding/settings", label: "Preferences" };

/** The steps without a plan step (subscriptions not enforced). */
export const ONBOARDING_STEPS: OnboardingStepMeta[] = [WELCOME, SECURITY_PIN, SETTINGS];

/** The steps this user goes through - "Choose plan" only while subscriptions are enforced. */
export function onboardingSteps(planStep: boolean): OnboardingStepMeta[] {
  // No Upstox step: live data comes from the central (admin) Upstox account.
  return planStep ? [WELCOME, SECURITY_PIN, PLAN, SETTINGS] : ONBOARDING_STEPS;
}

export function onboardingStepIndex(pathname: string, steps: OnboardingStepMeta[] = ONBOARDING_STEPS): number {
  const index = steps.findIndex((step) => step.path === pathname);
  return index === -1 ? 0 : index;
}
