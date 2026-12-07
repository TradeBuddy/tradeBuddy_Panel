import { useState, type ReactNode } from "react";
import { Ban, BookOpenCheck, ChartNoAxesCombined, Scale, ShieldCheck, type LucideIcon } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { useAcknowledgeRiskMutation } from "../api/authApi";
import { riskDisclaimerAccepted } from "../features/auth/authSlice";
import { isLegalPath, PRIVACY_PATH, TERMS_PATH } from "../features/legal/legal";
import { useAppTheme } from "../features/theme/ThemeProvider";

/**
 * PRD §33: a real, explicit user-decision gate before the app is usable -
 * not just footer copy. Recorded server-side (User.hasAcknowledgedRisk) so
 * it's an actual compliance artifact, not a dismissible tooltip.
 *
 * Positioning: TradeBuddy is an education and research platform. It gives no
 * investment advice and never places real trades - order tickets and
 * autopilot are paper (simulated) only.
 */
export function RiskDisclaimerGate() {
  const { dark } = useAppTheme();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const riskAcknowledged = useAppSelector((state) => state.auth.riskAcknowledged);
  const [acknowledgeRisk, { isLoading }] = useAcknowledgeRiskMutation();
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The Terms of Use and Privacy Policy stay readable (they're linked from this gate).
  if (!isAuthenticated || riskAcknowledged || isLegalPath(pathname)) {
    return null;
  }

  const handleAccept = async () => {
    if (!agreed) return;
    setError(null);
    try {
      await acknowledgeRisk().unwrap();
      dispatch(riskDisclaimerAccepted());
      if (!pathname.startsWith("/onboarding")) {
        navigate("/onboarding/welcome", { replace: true });
      }
    } catch {
      setError("We couldn't record your acknowledgement. Please try again.");
    }
  };

  const strong = dark ? "text-white" : "text-slate-950";
  const body = dark ? "text-slate-300" : "text-slate-700";
  const muted = dark ? "text-slate-400" : "text-slate-500";

  return (
    <div
      // Fully opaque: nothing of the app behind may show through before the disclosure is accepted.
      className={`fixed inset-0 z-[1000] flex items-center justify-center overflow-y-auto p-4 ${dark ? "bg-[#0b0e14]" : "bg-slate-100"}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="risk-gate-title"
      aria-describedby="risk-gate-summary"
    >
      <div
        className={`my-auto w-full max-w-[560px] overflow-hidden rounded-2xl border shadow-2xl ${
          dark ? "border-[#2b3140] bg-[#151922] text-slate-100" : "border-slate-200 bg-white text-slate-900"
        }`}
      >
        {/* Header */}
        <div className={`flex items-start gap-3.5 border-0 border-b border-solid px-6 pb-5 pt-6 ${dark ? "border-[#242a36]" : "border-slate-100"}`}>
          <span
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
              dark ? "border-blue-500/30 bg-blue-500/10 text-blue-300" : "border-blue-200 bg-blue-50 text-blue-700"
            }`}
          >
            <ShieldCheck size={22} aria-hidden />
          </span>
          <div className="min-w-0">
            <span className={`block text-[10.5px] font-bold uppercase tracking-[0.16em] ${muted}`}>Important disclosure</span>
            <h2 id="risk-gate-title" className={`m-0 mt-0.5 text-[1.2rem] font-extrabold tracking-tight ${strong}`}>
              Education &amp; research platform
            </h2>
            <p id="risk-gate-summary" className={`m-0 mt-1.5 text-sm leading-relaxed ${body}`}>
              TradeBuddy provides market data, analytics and research to help you <strong className={strong}>learn how markets work</strong>.
              Please read the following before you continue.
            </p>
          </div>
        </div>

        {/* Terms */}
        <div className="flex flex-col gap-1 px-6 py-4">
          <Term icon={BookOpenCheck} title="For education and research only" dark={dark}>
            Scores, setups, signals, backtests and explanations are analytical illustrations for learning. They are not investment advice, a
            recommendation, or an offer or solicitation to buy or sell any security.
          </Term>
          <Term icon={Ban} title="We never place trades for you" dark={dark}>
            TradeBuddy does not execute orders, manage money or handle your funds. Any order, position or autopilot result you see in the app is
            simulated (paper) only.
          </Term>
          <Term icon={ChartNoAxesCombined} title="Markets carry substantial risk" dark={dark}>
            Trading equities, futures and options can result in losses, including the loss of your entire capital. Past performance and backtested
            results do not guarantee future returns.
          </Term>
          <Term icon={Scale} title="Every decision is yours" dark={dark}>
            Do your own research, and consult a SEBI-registered investment adviser before making any investment decision.
          </Term>
        </div>

        {/* Agreement */}
        <div className={`border-0 border-t border-solid px-6 pb-6 pt-4 ${dark ? "border-[#242a36] bg-[#12151c]" : "border-slate-100 bg-slate-50/70"}`}>
          <label className={`flex cursor-pointer items-start gap-2.5 text-[13px] font-normal leading-snug ${body}`}>
            <input
              type="checkbox"
              checked={agreed}
              onChange={(event) => setAgreed(event.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-[#2962ff]"
            />
            <span>
              I have read and understood this disclosure. I accept that TradeBuddy is for education and research only, that it does not provide
              investment advice, and that I am solely responsible for my own trading decisions.
            </span>
          </label>

          {error && (
            <p
              role="alert"
              className={`m-0 mt-3 rounded-lg border px-3 py-2 text-xs font-semibold ${
                dark ? "border-rose-500/35 bg-rose-500/15 text-rose-300" : "border-rose-300 bg-rose-50 text-rose-800"
              }`}
            >
              {error}
            </p>
          )}

          <button
            type="button"
            className="mt-4 w-full cursor-pointer rounded-xl border-0 bg-[#2962ff] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            onClick={handleAccept}
            disabled={!agreed || isLoading}
          >
            {isLoading ? "Saving…" : "Agree and continue"}
          </button>
          <p className={`m-0 mt-2.5 text-center text-[11px] ${muted}`}>
            Your acceptance is recorded with the date and time on your account. Read our{" "}
            <a href={TERMS_PATH} target="_blank" rel="noreferrer" className={dark ? "text-blue-300" : "text-blue-700"}>
              Terms of Use
            </a>{" "}
            and{" "}
            <a href={PRIVACY_PATH} target="_blank" rel="noreferrer" className={dark ? "text-blue-300" : "text-blue-700"}>
              Privacy Policy
            </a>
            .
          </p>
        </div>
      </div>
    </div>
  );
}

function Term({ icon: Icon, title, children, dark }: { icon: LucideIcon; title: string; children: ReactNode; dark: boolean }) {
  return (
    <div className="flex gap-3 py-2">
      <span
        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
          dark ? "bg-[#1f2532] text-slate-300" : "bg-slate-100 text-slate-600"
        }`}
      >
        <Icon size={15} aria-hidden />
      </span>
      <div className="min-w-0">
        <h3 className={`m-0 text-[13.5px] font-bold ${dark ? "text-white" : "text-slate-950"}`}>{title}</h3>
        <p className={`m-0 mt-0.5 text-[12.5px] leading-relaxed ${dark ? "text-slate-400" : "text-slate-600"}`}>{children}</p>
      </div>
    </div>
  );
}
