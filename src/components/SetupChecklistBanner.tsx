import { CheckCircle2, Circle, ArrowRight, Sparkles, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useAppSelector } from "../app/hooks";
import { useGetConnectionStatusQuery } from "../api/connectionApi";
import { useGetPreferencesQuery } from "../api/opportunityApi";
import { useGetMySubscriptionQuery } from "../api/subscriptionApi";
import { useAppTheme } from "../features/theme/ThemeProvider";

const DISMISS_KEY = "tradebuddy.setupChecklistHidden";

/**
 * Unified 5-step onboarding & workspace readiness progress card.
 * Replaces fragmented modal interruptions with one scannable checklist.
 */
export function SetupChecklistBanner() {
  const { dark } = useAppTheme();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const riskAccepted = useAppSelector((s) => s.auth.riskAcknowledged);

  const { data: conn, error: connErr } = useGetConnectionStatusQuery(undefined, { skip: !isAuthenticated });
  const { data: prefs } = useGetPreferencesQuery(undefined, { skip: !isAuthenticated });
  const { data: sub } = useGetMySubscriptionQuery(undefined, { skip: !isAuthenticated });

  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });

  if (!isAuthenticated) return null;

  const tokenExpired = Boolean(conn?.tokenExpiresAt && new Date(conn.tokenExpiresAt) <= new Date());
  const upstoxConnected = Boolean(conn && conn.status === "CONNECTED" && !tokenExpired && !connErr);
  const prefsReady = Boolean(prefs && (prefs.preferredStrategies?.length || prefs.riskLevel));
  const planReady = Boolean(sub?.access?.active);

  const steps = [
    { key: "risk", num: 1, title: "Accept risk disclosure", done: riskAccepted, to: "/guide", cta: "Review guide" },
    { key: "upstox", num: 2, title: "Connect Upstox", done: upstoxConnected, to: "/connection", cta: tokenExpired ? "Reconnect" : "Connect" },
    { key: "prefs", num: 3, title: "Choose your trading preferences", done: prefsReady, to: "/preferences", cta: "Set preferences" },
    { key: "plan", num: 4, title: "Select a plan", done: planReady, to: "/subscription", cta: "Pick plan" },
    { key: "radar", num: 5, title: "Open Radar", done: riskAccepted && upstoxConnected && prefsReady && planReady, to: "/radar", cta: "Open Radar" },
  ];

  const completedCount = steps.filter((s) => s.done).length;
  const allComplete = completedCount === steps.length;
  if (allComplete || hidden) return null;

  const nextStep = steps.find((s) => !s.done) ?? steps[steps.length - 1];

  const dismiss = () => {
    setHidden(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore storage failures in restricted browsers.
    }
  };

  return (
    <section
      aria-label="Complete your setup"
      className={`rounded-2xl border border-l-[4px] border-l-[#2962ff] p-4 shadow-sm ${
        dark ? "border-[#272c38] bg-[#171b24] text-slate-100" : "border-slate-200 bg-white text-slate-900"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
              dark ? "border-blue-500/35 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-600"
            }`}
          >
            <Sparkles size={16} aria-hidden />
          </span>
          <div>
            <h2 className={`m-0 text-sm font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
              Complete your setup · {completedCount} of {steps.length} done
            </h2>
            <p className={`m-0 mt-0.5 text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>
              Finish these steps once so live signals, option chain, and holdings stay ready.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to={nextStep.to}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2962ff] px-3.5 py-2 text-xs font-extrabold text-white no-underline hover:bg-blue-700"
          >
            {nextStep.cta} <ArrowRight size={13} aria-hidden />
          </Link>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Hide setup checklist"
            className={`cursor-pointer rounded-lg border p-1.5 transition-colors ${
              dark ? "border-[#272c38] bg-[#12151c] text-slate-400 hover:text-white" : "border-slate-200 bg-slate-50 text-slate-500 hover:text-slate-900"
            }`}
          >
            <X size={14} aria-hidden />
          </button>
        </div>
      </div>

      <ol className="m-0 mt-3 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2 lg:grid-cols-5">
        {steps.map((step) => (
          <li key={step.key}>
            <Link
              to={step.to}
              className={`flex h-full items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold no-underline transition-colors ${
                step.done
                  ? dark
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : step.key === nextStep.key
                    ? dark
                      ? "border-blue-500/45 bg-blue-500/15 text-blue-200"
                      : "border-blue-300 bg-blue-50 text-blue-800"
                    : dark
                      ? "border-[#272c38] bg-[#12151c] text-slate-300 hover:border-[#363d4d]"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300"
              }`}
            >
              {step.done ? (
                <CheckCircle2 size={15} className="shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden />
              ) : (
                <Circle size={15} className="shrink-0 opacity-60" aria-hidden />
              )}
              <span className="min-w-0 truncate">
                {step.num}. {step.title}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
