import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useGetPinStatusQuery, useSetPinMutation } from "../../api/authApi";
import { useGetOnboardingStateQuery } from "../../api/onboardingApi";
import { pathFor } from "../../components/OnboardingRouteGuard";
import { SegmentedPinInput } from "../../components/SegmentedPinInput";
import { useAppTheme } from "../../features/theme/ThemeProvider";
import { OnboardingShell } from "./OnboardingShell";

function quickWeakPinHint(pin: string): string | null {
  if (pin.length !== 4) return null;
  if (/^(\d)\1{3}$/.test(pin)) return "Choose a PIN with varied digits instead of repeating the same digit.";
  if ("0123456789".includes(pin) || "9876543210".includes(pin)) {
    return "Avoid sequential digits such as 1234 or 4321.";
  }
  return null;
}

/** Onboarding step 2: create a 4-digit security PIN before selecting a plan or preferences. */
export function PinOnboardingPage() {
  const { dark } = useAppTheme();
  const navigate = useNavigate();
  const { data: onboarding, refetch: refetchOnboarding } = useGetOnboardingStateQuery();
  const { data: pinStatus, isLoading: statusLoading, isError: statusError, refetch: refetchPin } = useGetPinStatusQuery();
  const [setPin, setPinState] = useSetPinMutation();

  const [pin, setPinValue] = useState("");
  const [confirmPin, setConfirmPinValue] = useState("");
  const [showDigits, setShowDigits] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const pinLength = pinStatus?.pinLength ?? 4;
  const weakHint = quickWeakPinHint(pin);
  const hasMismatch = pin.length === pinLength && confirmPin.length === pinLength && pin !== confirmPin;
  const readyToSave = pin.length === pinLength && confirmPin.length === pinLength && !hasMismatch && !weakHint;
  const nextFallback = onboarding?.subscriptionRequired && !onboarding?.subscriptionActive ? "SUBSCRIPTION" : "SETTINGS";

  const advance = async () => {
    const refreshed = await refetchOnboarding();
    const step = refreshed.data?.onboardingStep;
    const targetStep = step && step !== "SECURITY_PIN" ? step : nextFallback;
    navigate(pathFor(targetStep), { replace: true, state: { onboardingStarted: true } });
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage("");

    if (pin.length !== pinLength) {
      setErrorMessage(`Enter a ${pinLength}-digit PIN to continue.`);
      return;
    }
    if (weakHint) {
      setErrorMessage(weakHint);
      return;
    }
    if (pin !== confirmPin) {
      setErrorMessage("Those PINs don't match. Please re-enter to confirm.");
      return;
    }

    try {
      await setPin({ pin }).unwrap();
      await advance();
    } catch (error) {
      const message = (error as { message?: string })?.message;
      setErrorMessage(message ?? "We couldn't save your PIN. Please try again.");
    }
  };

  const strong = dark ? "text-white" : "text-slate-950";
  const body = dark ? "text-slate-300" : "text-slate-600";
  const muted = dark ? "text-slate-400" : "text-slate-500";
  const nextStepLabel = onboarding?.subscriptionRequired ? "plan selection" : "workspace preferences";

  return (
    <OnboardingShell>
      <section
        className={`relative overflow-hidden rounded-2xl border ${
          dark
            ? "border-[#2b3140] bg-[#151922] shadow-[0_24px_60px_-28px_rgba(0,0,0,0.9)]"
            : "border-slate-200 bg-white shadow-[0_12px_36px_-14px_rgba(15,23,42,0.16)]"
        }`}
      >
        <div className="h-[3px] w-full bg-gradient-to-r from-[#2962ff] via-sky-400 to-emerald-400" aria-hidden />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-44"
          style={{
            background: dark
              ? "radial-gradient(65% 100% at 30% 0%, rgba(41,98,255,0.18), transparent 72%)"
              : "radial-gradient(65% 100% at 30% 0%, rgba(41,98,255,0.1), transparent 72%)",
          }}
        />

        <div className="relative grid grid-cols-1 md:grid-cols-12">
          {/* Left Security Briefing Pane */}
          <div
            className={`flex flex-col justify-between gap-6 border-b p-6 md:col-span-5 md:border-b-0 md:border-r sm:p-7 ${
              dark ? "border-[#242a37] bg-[#11151e]/85" : "border-slate-200/80 bg-slate-50/75"
            }`}
          >
            <div>
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#3b74ff] to-[#1e4fd8] text-white shadow-[0_10px_22px_-8px_rgba(41,98,255,0.7)]">
                  <ShieldCheck size={22} strokeWidth={2.2} aria-hidden />
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.14em] ${
                    dark
                      ? "border-blue-500/35 bg-blue-500/15 text-blue-300"
                      : "border-blue-200 bg-blue-50 text-blue-700"
                  }`}
                >
                  Account Security
                </span>
              </div>

              <h1 className={`m-0 mt-4 text-xl font-extrabold tracking-tight sm:text-2xl ${strong}`}>
                Set your sign-in PIN
              </h1>
              <p className={`m-0 mt-2 text-xs leading-relaxed sm:text-[13px] ${body}`}>
                Protect your TradeBuddy account with a {pinLength}-digit verification PIN before choosing your {nextStepLabel}.
              </p>
            </div>

            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {[
                {
                  icon: KeyRound,
                  title: "Two-step login protection",
                  desc: "Asked right after your password when signing in on any browser.",
                },
                {
                  icon: LockKeyhole,
                  title: "Automatic lock guard",
                  desc: "5 wrong attempts temporarily pause retries to keep your account safe.",
                },
                {
                  icon: Sparkles,
                  title: "Manage anytime",
                  desc: "Update your PIN later from Preferences or your top-right profile menu.",
                },
              ].map(({ icon: Icon, title, desc }) => (
                <li key={title} className="flex items-start gap-2.5">
                  <span
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                      dark
                        ? "border-[#272f40] bg-[#181d29] text-blue-400"
                        : "border-slate-200 bg-white text-blue-600 shadow-xs"
                    }`}
                  >
                    <Icon size={14} aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <strong className={`block text-xs font-bold ${strong}`}>{title}</strong>
                    <span className={`block text-[11px] leading-snug ${muted}`}>{desc}</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Right Form Surface */}
          <div className="p-6 md:col-span-7 sm:p-8">
            {statusLoading ? (
              <div className={`flex min-h-[260px] flex-col items-center justify-center gap-2.5 text-xs ${muted}`}>
                <Loader2 size={20} className="animate-spin text-blue-500" aria-hidden />
                Checking your account security…
              </div>
            ) : statusError ? (
              <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 text-center">
                <p role="alert" className={`m-0 text-xs font-semibold ${dark ? "text-rose-300" : "text-rose-700"}`}>
                  We couldn&apos;t load your security status right now.
                </p>
                <button
                  type="button"
                  onClick={() => void refetchPin()}
                  className="cursor-pointer rounded-xl border-0 bg-[#2962ff] px-4 py-2 text-xs font-extrabold text-white"
                >
                  Try again
                </button>
              </div>
            ) : pinStatus?.pinSet ? (
              <div className="flex min-h-[260px] flex-col justify-between gap-6">
                <div
                  className={`rounded-2xl border p-5 ${
                    dark ? "border-emerald-500/35 bg-emerald-500/10" : "border-emerald-200 bg-emerald-50/80"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-emerald-500" aria-hidden />
                    <div>
                      <h2 className={`m-0 text-sm font-extrabold ${dark ? "text-emerald-200" : "text-emerald-900"}`}>
                        Sign-in PIN is active
                      </h2>
                      <p className={`m-0 mt-1 text-xs leading-relaxed ${dark ? "text-emerald-200/80" : "text-emerald-800"}`}>
                        Your {pinLength}-digit security PIN is already configured. Continue to {nextStepLabel}.
                      </p>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void advance()}
                  className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-[#2962ff] px-6 text-sm font-extrabold text-white shadow-[0_10px_24px_-8px_rgba(41,98,255,0.6)] transition hover:bg-blue-700"
                >
                  Continue to {onboarding?.subscriptionRequired ? "choose plan" : "preferences"}
                  <ArrowRight size={16} aria-hidden />
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className={`m-0 text-sm font-extrabold ${strong}`}>Create your {pinLength}-digit PIN</h2>
                    <p className={`m-0 mt-0.5 text-[11.5px] ${muted}`}>
                      Enter 4 numeric digits twice to confirm.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowDigits((prev) => !prev)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                      dark
                        ? "border-[#2c3446] bg-[#10141d] text-blue-400 hover:border-blue-500/45"
                        : "border-slate-200 bg-slate-50 text-blue-700 hover:border-blue-300"
                    }`}
                  >
                    {showDigits ? <EyeOff size={13} aria-hidden /> : <Eye size={13} aria-hidden />}
                    {showDigits ? "Hide digits" : "Show digits"}
                  </button>
                </div>

                <SegmentedPinInput
                  id="onboarding-pin"
                  label="Create sign-in PIN"
                  length={pinLength}
                  value={pin}
                  onChange={(val) => {
                    setPinValue(val);
                    setErrorMessage("");
                  }}
                  dark={dark}
                  showDigits={showDigits}
                  invalid={Boolean(weakHint)}
                  autoFocus
                  disabled={setPinState.isLoading}
                  autoComplete="new-password"
                />

                <SegmentedPinInput
                  id="onboarding-pin-confirm"
                  label="Confirm sign-in PIN"
                  length={pinLength}
                  value={confirmPin}
                  onChange={(val) => {
                    setConfirmPinValue(val);
                    setErrorMessage("");
                  }}
                  dark={dark}
                  showDigits={showDigits}
                  invalid={hasMismatch}
                  disabled={setPinState.isLoading}
                  autoComplete="new-password"
                />

                <div className="min-h-[20px]">
                  {weakHint ? (
                    <p role="status" className={`m-0 text-xs font-semibold ${dark ? "text-amber-300" : "text-amber-700"}`}>
                      {weakHint}
                    </p>
                  ) : hasMismatch ? (
                    <p role="status" className={`m-0 text-xs font-semibold ${dark ? "text-rose-300" : "text-rose-700"}`}>
                      PINs do not match yet.
                    </p>
                  ) : readyToSave ? (
                    <p
                      role="status"
                      className={`m-0 inline-flex items-center gap-1.5 text-xs font-semibold ${
                        dark ? "text-emerald-300" : "text-emerald-700"
                      }`}
                    >
                      <CheckCircle2 size={14} aria-hidden />
                      PINs match — ready to continue
                    </p>
                  ) : (
                    <p className={`m-0 text-[11.5px] ${muted}`}>
                      Avoid repeated digits (1111) or sequences (1234).
                    </p>
                  )}
                </div>

                {errorMessage && (
                  <p
                    role="alert"
                    className={`m-0 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                      dark
                        ? "border-rose-500/35 bg-rose-500/15 text-rose-300"
                        : "border-rose-300 bg-rose-50 text-rose-800"
                    }`}
                  >
                    {errorMessage}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={setPinState.isLoading || !readyToSave}
                  className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-[#2962ff] px-6 text-sm font-extrabold text-white shadow-[0_10px_24px_-8px_rgba(41,98,255,0.6)] transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-55 disabled:shadow-none"
                >
                  {setPinState.isLoading ? (
                    <>
                      <Loader2 size={16} className="animate-spin" aria-hidden />
                      Saving security PIN…
                    </>
                  ) : (
                    <>
                      Save PIN &amp; continue
                      <ArrowRight size={16} aria-hidden />
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </OnboardingShell>
  );
}
