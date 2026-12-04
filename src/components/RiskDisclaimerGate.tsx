import { useState } from "react";
import { Check, ShieldAlert } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { useAcknowledgeRiskMutation } from "../api/authApi";
import { riskDisclaimerAccepted } from "../features/auth/authSlice";
import { useAppTheme } from "../features/theme/ThemeProvider";

/**
 * PRD §33: a real, explicit user-decision gate before the app is usable -
 * not just footer copy. Recorded server-side (User.hasAcknowledgedRisk) so
 * it's an actual compliance artifact, not a dismissible tooltip.
 */
export function RiskDisclaimerGate() {
  const { dark } = useAppTheme();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const riskAcknowledged = useAppSelector((state) => state.auth.riskAcknowledged);
  const [acknowledgeRisk, { isLoading }] = useAcknowledgeRiskMutation();
  const [error, setError] = useState<string | null>(null);

  if (!isAuthenticated || riskAcknowledged) {
    return null;
  }

  const handleAccept = async () => {
    setError(null);
    try {
      await acknowledgeRisk().unwrap();
      dispatch(riskDisclaimerAccepted());
      if (!pathname.startsWith("/onboarding")) {
        navigate("/onboarding/welcome", { replace: true });
      }
    } catch {
      setError("Couldn't record your acknowledgment - please try again.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="risk-gate-title"
    >
      <div
        className={`w-full max-w-md overflow-hidden rounded-[22px] border shadow-2xl ${
          dark
            ? "border-[#363d4d] bg-[#171b24] text-slate-100"
            : "border-slate-300 bg-white text-slate-900"
        }`}
      >
        <div className="h-[3px] w-full bg-gradient-to-r from-amber-500 via-[#2962ff] to-blue-600" aria-hidden />
        <div className="p-6">
          <div className="mb-3 flex items-center gap-3">
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
                dark
                  ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
                  : "border-amber-300 bg-amber-50 text-amber-800"
              }`}
            >
              <ShieldAlert size={22} aria-hidden />
            </span>
            <div>
              <span
                className={`block text-[10.5px] font-extrabold uppercase tracking-[0.14em] ${
                  dark ? "text-amber-400" : "text-amber-700"
                }`}
              >
                Risk Disclosure
              </span>
              <h2 id="risk-gate-title" className={`m-0 text-lg font-extrabold tracking-tight ${dark ? "text-white" : "text-slate-950"}`}>
                Before you continue
              </h2>
            </div>
          </div>

          <p className={`m-0 text-sm leading-relaxed ${dark ? "text-slate-300" : "text-slate-700"}`}>
            TradeBuddy is an options <strong className={dark ? "text-white" : "text-slate-950"}>intelligence and decision-support tool</strong> — it is not investment advice, a recommendation to trade, or a guarantee of any outcome.
          </p>

          <ul
            className={`mt-4 flex list-none flex-col gap-2.5 rounded-xl border p-3.5 pl-3.5 text-xs leading-relaxed ${
              dark
                ? "border-[#272c38] bg-[#12151c] text-slate-300"
                : "border-slate-200 bg-[#f4f7fc] text-slate-700"
            }`}
          >
            <li className="flex items-start gap-2">
              <Check size={14} className={`mt-0.5 shrink-0 ${dark ? "text-blue-400" : "text-blue-700"}`} aria-hidden />
              <span>Every score, structure, and explanation reflects current market conditions and can change rapidly.</span>
            </li>
            <li className="flex items-start gap-2">
              <Check size={14} className={`mt-0.5 shrink-0 ${dark ? "text-blue-400" : "text-blue-700"}`} aria-hidden />
              <span>Options trading carries real risk of loss, including the maximum loss shown for any strategy.</span>
            </li>
            <li className="flex items-start gap-2">
              <Check size={14} className={`mt-0.5 shrink-0 ${dark ? "text-blue-400" : "text-blue-700"}`} aria-hidden />
              <span>All trading decisions — what to trade, when, and how much — are yours alone to make.</span>
            </li>
          </ul>

          {error && (
            <p
              role="alert"
              className={`mt-3 rounded-xl border px-3 py-2 text-xs font-semibold ${
                dark ? "border-rose-500/35 bg-rose-500/15 text-rose-300" : "border-rose-300 bg-rose-50 text-rose-800"
              }`}
            >
              {error}
            </p>
          )}

          <button
            type="button"
            className="mt-5 w-full cursor-pointer rounded-xl border-0 bg-[#2962ff] px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            onClick={handleAccept}
            disabled={isLoading}
          >
            {isLoading ? "Recording…" : "I understand - continue"}
          </button>
        </div>
      </div>
    </div>
  );
}
