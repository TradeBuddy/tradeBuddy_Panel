export interface OnboardingStepMeta {
  key: string;
  path: string;
  label: string;
}

const WELCOME: OnboardingStepMeta = { key: "welcome", path: "/onboarding/welcome", label: "Welcome" };
const PLAN: OnboardingStepMeta = { key: "plan", path: "/onboarding/subscription", label: "Choose plan" };
const UPSTOX: OnboardingStepMeta = { key: "upstox", path: "/onboarding/upstox", label: "Connect Upstox" };
const SETTINGS: OnboardingStepMeta = { key: "settings", path: "/onboarding/settings", label: "Preferences" };

/** The steps without a plan step (subscriptions not enforced). */
export const ONBOARDING_STEPS: OnboardingStepMeta[] = [WELCOME, UPSTOX, SETTINGS];

/** The steps this user goes through - "Choose plan" only while subscriptions are enforced. */
export function onboardingSteps(planStep: boolean): OnboardingStepMeta[] {
  return planStep ? [WELCOME, PLAN, UPSTOX, SETTINGS] : ONBOARDING_STEPS;
}

export function onboardingStepIndex(pathname: string, steps: OnboardingStepMeta[] = ONBOARDING_STEPS): number {
  const index = steps.findIndex((step) => step.path === pathname);
  return index === -1 ? 0 : index;
}
