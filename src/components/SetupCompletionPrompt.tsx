import { ArrowRight, CheckCircle2, Link2, Settings2, Sparkles, X } from "lucide-react";
import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useGetOnboardingStateQuery } from "../api/onboardingApi";
import { pathFor } from "./OnboardingRouteGuard";

const stepCopy: Record<string, { title: string; description: string; icon: typeof Link2 }> = {
  WELCOME: { title: "Start your setup", description: "A few quick steps will personalize TradeBuddy for your account.", icon: Sparkles },
  SUBSCRIPTION: { title: "Choose your plan", description: "Select a plan to unlock your workspace and continue setup.", icon: CheckCircle2 },
  UPSTOX_CONNECTION: { title: "Connect your Upstox account", description: "Connect Upstox to unlock live prices, option chains, and portfolio data.", icon: Link2 },
  SETTINGS: { title: "Finish your preferences", description: "Choose your trading preferences so your radar recommendations fit you.", icon: Settings2 },
};

export function SetupCompletionPrompt() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useState(false);
  const { data, isLoading, isError } = useGetOnboardingStateQuery(undefined, { skip: pathname !== "/" });

  if (pathname !== "/" || dismissed || isLoading || isError || !data || data.onboardingStatus === "COMPLETED") return null;

  const copy = stepCopy[data.onboardingStep] ?? stepCopy.UPSTOX_CONNECTION;
  const Icon = copy.icon;

  return (
    <div className="setup-completion-overlay" role="presentation">
      <section className="setup-completion-dialog" role="dialog" aria-modal="true" aria-labelledby="setup-completion-title">
        <button type="button" className="setup-completion-close" onClick={() => setDismissed(true)} aria-label="Close setup reminder"><X size={16} aria-hidden /></button>
        <div className="setup-completion-icon"><Icon size={22} aria-hidden /></div>
        <p className="setup-completion-eyebrow">ACCOUNT SETUP</p>
        <h2 id="setup-completion-title">Complete your setup</h2>
        <p className="setup-completion-step">{copy.title}</p>
        <p className="setup-completion-description">{copy.description}</p>
        <div className="setup-completion-actions">
          <button type="button" className="btn-primary" onClick={() => navigate(pathFor(data.onboardingStep))}>Complete setup <ArrowRight size={15} aria-hidden /></button>
          <button type="button" className="btn-secondary" onClick={() => setDismissed(true)}>Maybe later</button>
        </div>
      </section>
    </div>
  );
}
