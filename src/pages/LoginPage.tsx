import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ChevronDown, Loader2, ShieldCheck, TrendingUp } from "lucide-react";
import { useLoginMutation, useRegisterMutation, useCompletePinLoginMutation, type RegistrationChallenge } from "../api/authApi";
import { PasswordInput } from "../components/PasswordInput";
import { PasswordStrength } from "../components/PasswordStrength";
import { SegmentedPinInput } from "../components/SegmentedPinInput";
import { useAppDispatch } from "../app/hooks";
import { credentialsReceived } from "../features/auth/authSlice";
import { takeAuthNotice, type ApiErrorShape } from "../api/baseApi";
import { useAppTheme } from "../features/theme/ThemeProvider";
import { PRIVACY_PATH, TERMS_PATH } from "../features/legal/legal";
import dashboardPreviewImg from "../assets/images/img.webp";
import { DEFAULT_DIAL, DIAL_CODES, formatPhone, phoneProblem, toE164 } from "../features/auth/phone";
import { RegisterVerifyStep } from "../features/auth/RegisterVerifyStep";
import type { AuthResponse } from "../api/types";

const SLIDES = [
  {
    key: "workspace",
    title: "See the market clearly. Understand it deeply.",
    subtitle:
      "Live market data, transparent analytics and watchlists in one focused research workspace. No broker account needed.",
  },
  {
    key: "execution",
    title: "Learn by research, not by risk.",
    subtitle:
      "Study market breadth, option chains and scored setups, then practise with paper trades before you ever risk real money.",
  },
] as const;

export function LoginPage() {
  const { dark } = useAppTheme();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [dial, setDial] = useState(DEFAULT_DIAL);
  const [mobile, setMobile] = useState("");
  /** Shown once the user has tried to submit (or left the field), not while they are still typing. */
  const [mobileTouched, setMobileTouched] = useState(false);
  /** Set once the WhatsApp code is on its way: the form gives way to the code screen. */
  const [challenge, setChallenge] = useState<RegistrationChallenge | null>(null);
  const [pin, setPin] = useState("");
  const [pinToken, setPinToken] = useState<string | null>(null);
  const [slide, setSlide] = useState<0 | 1>(0);
  const location = useLocation();
  // After a password reset (router state), or when a session was ended by a password change (set on the 401).
  const [notice] = useState<string | null>(() => (location.state as { notice?: string } | null)?.notice ?? takeAuthNotice());

  const [login, loginState] = useLoginMutation();
  const [register, registerState] = useRegisterMutation();
  const [completePinLogin, pinLoginState] = useCompletePinLoginMutation();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  const isLoading = loginState.isLoading || registerState.isLoading || pinLoginState.isLoading;
  const error = (pinLoginState.error ?? loginState.error ?? registerState.error) as
    | ApiErrorShape
    | undefined;

  const mobileError = mode === "register" ? phoneProblem(dial, mobile) : null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();

    if (pinToken) {
      const result = await completePinLogin({ pinToken, pin });
      if ("data" in result && result.data) {
        dispatch(credentialsReceived(result.data));
        navigate("/welcome-back");
      }
      return;
    }

    if (mode === "login") {
      const result = await login({ email, password });
      if ("data" in result && result.data) {
        if ("pinRequired" in result.data) {
          setPinToken(result.data.pinToken);
          return;
        }
        dispatch(credentialsReceived(result.data));
        navigate("/welcome-back");
      }
      return;
    }

    setMobileTouched(true);
    if (mobileError) return;
    // Step 1 of sign-up: no account yet - the server sends a 6-digit code to the number on WhatsApp.
    const result = await register({ email, password, name: name.trim() || undefined, phone: toE164(dial, mobile) });
    if ("data" in result && result.data) setChallenge(result.data);
  };

  /** Step 2 done: the right code created the account and signed in. */
  const onVerified = (session: AuthResponse) => {
    dispatch(credentialsReceived(session));
    navigate("/onboarding/welcome");
  };

  const backToDetails = () => {
    setChallenge(null);
    registerState.reset();
  };

  const activeSlide = SLIDES[slide];

  return (
    <div
      data-dashboard-themed="true"
      className="flex min-h-[100dvh] w-full items-center justify-center bg-[#eaeff7] p-3 text-slate-900 transition-colors dark:bg-[#0b0e14] dark:text-slate-100 sm:p-5 lg:p-6"
    >
      {/* ── MAIN FRAMED SPLIT SHOWCASE CARD ───────────────────────────────── */}
      <div className="grid w-full max-w-[1400px] grid-cols-1 overflow-hidden rounded-[28px] border border-slate-200/90 bg-white p-2.5 shadow-[0_24px_70px_-18px_rgba(15,23,42,0.18)] dark:border-[#272c38] dark:bg-[#151922] dark:shadow-[0_32px_90px_-20px_rgba(0,0,0,0.92)] sm:p-3.5 lg:min-h-[min(88vh,740px)] lg:grid-cols-[1.18fr_1fr] lg:gap-4">
        {/* ── LEFT COBALT SHOWCASE PANEL ──────────────────────────────────── */}
        <section
          aria-label="TradeBuddy workspace preview"
          className="relative hidden flex-col justify-between overflow-hidden rounded-[22px] bg-gradient-to-br from-[#2962ff] via-[#2254e6] to-[#163eb8] p-6 text-white lg:flex xl:p-8"
        >
          {/* Subtle Ambient Highlights */}
          <div
            className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-white/10 blur-3xl"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute -bottom-24 -left-20 h-80 w-80 rounded-full bg-sky-300/15 blur-3xl"
            aria-hidden
          />

          {/* Showcase Header */}
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white ring-1 ring-white/25 backdrop-blur-sm"
                aria-hidden="true"
              >
                <TrendingUp size={18} />
              </span>
              <div>
                <span className="block text-base font-extrabold leading-none tracking-tight text-white">
                  TradeBuddy
                </span>
                <span className="mt-1 inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-blue-100/90">
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                    aria-hidden
                  />
                  Markets live
                </span>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-white ring-1 ring-white/25 backdrop-blur-sm">
              <span
                className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                aria-hidden
              />
              Markets live
            </span>
          </div>

          {/* Center Product Screenshot Frame */}
          <div className="relative z-10 my-auto py-5">
            <div className="overflow-hidden rounded-2xl border border-white/25 bg-[#0d111a] shadow-[0_28px_68px_-14px_rgba(7,18,62,0.65)]">
              <img
                src={dashboardPreviewImg}
                alt="TradeBuddy live trading dashboard showing Position Tracker, Live Market Chart, and Market Dashboard"
                className="block h-auto w-full select-none object-cover"
              />
            </div>
          </div>

          {/* Bottom Headline + Pagination */}
          <div className="relative z-10 text-center">
            <h2 className="m-0 text-xl font-extrabold tracking-tight text-white xl:text-[1.35rem]">
              {activeSlide.title}
            </h2>
            <p className="mx-auto mb-0 mt-1.5 max-w-lg text-xs leading-relaxed text-blue-100/90">
              {activeSlide.subtitle}
            </p>
            <div className="mt-4 flex items-center justify-center gap-1.5">
              {SLIDES.map((s, idx) => (
                <button
                  key={s.key}
                  type="button"
                  aria-label={`Slide ${idx + 1}`}
                  onClick={() => setSlide(idx as 0 | 1)}
                  className={`h-1.5 cursor-pointer rounded-full border-0 transition-all ${
                    slide === idx
                      ? "w-7 bg-white"
                      : "w-2 bg-white/40 hover:bg-white/70"
                  }`}
                />
              ))}
            </div>
          </div>
        </section>

        {/* ── RIGHT AUTH FORM PANEL ───────────────────────────────────────── */}
        <section className="flex flex-col justify-between px-4 py-6 sm:px-8 sm:py-8 lg:px-12 lg:py-10">
          {/* Mobile Brand Header */}
          <div className="mb-4 flex items-center justify-between lg:hidden">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#2962ff] text-white shadow-sm">
                <TrendingUp size={16} />
              </span>
              <span className="text-sm font-extrabold tracking-tight text-slate-950 dark:text-white">
                TradeBuddy
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-bold text-slate-600 dark:border-[#2e3545] dark:bg-[#10131a] dark:text-slate-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Markets live
            </span>
          </div>

          {challenge ? (
            <RegisterVerifyStep
              challenge={challenge}
              phoneDisplay={formatPhone(dial, mobile)}
              onVerified={onVerified}
              onChangeNumber={backToDetails}
            />
          ) : (
          /* Centered Form Column */
          <form
            onSubmit={handleSubmit}
            className="mx-auto my-auto flex w-full max-w-[400px] flex-col"
          >
            <div className="text-center">
              <p className="m-0 text-xs font-extrabold uppercase tracking-[0.14em] text-[#2962ff] dark:text-blue-400">
                {mode === "login" ? "Welcome back" : "Get started"}
              </p>
              <h1 className="m-0 mt-2 text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white sm:text-[1.75rem]">
                {mode === "login"
                  ? "Good to see you again."
                  : "Create your workspace."}
              </h1>
              <p className="m-0 mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {mode === "login"
                  ? "Sign in to pick up where you left off."
                  : "Start tracking the markets that matter to you."}
              </p>

              {/* Centered Segmented Switcher */}
              <div
                data-dashboard-themed="true"
                className="mx-auto mt-6 inline-flex items-center rounded-xl border border-slate-200/90 bg-slate-100 p-1 dark:border-[#2a3142] dark:bg-[#0e1118]"
                role="tablist"
                aria-label="Authentication mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "login"}
                  onClick={() => setMode("login")}
                  className={`cursor-pointer rounded-lg border-0 px-6 py-2 text-xs font-bold transition ${
                    mode === "login"
                      ? "bg-white text-slate-950 shadow-sm dark:bg-[#222938] dark:text-white"
                      : "bg-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  Log in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "register"}
                  onClick={() => setMode("register")}
                  className={`cursor-pointer rounded-lg border-0 px-6 py-2 text-xs font-bold transition ${
                    mode === "register"
                      ? "bg-white text-slate-950 shadow-sm dark:bg-[#222938] dark:text-white"
                      : "bg-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  Register
                </button>
              </div>
            </div>

            <div className="mt-7 flex flex-col gap-4">
              {!pinToken && mode === "register" && (
                <label className="block">
                  <span className="mb-1.5 flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                    <span>Your name</span>
                    <small className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                      Optional
                    </small>
                  </span>
                  <input
                    type="text"
                    placeholder="Alex Morgan"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="h-11 w-full rounded-xl border border-slate-300/90 bg-slate-50/70 px-3.5 text-xs font-medium text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-[#2962ff] focus:bg-white focus:ring-4 focus:ring-[#2962ff]/10 dark:border-[#2c3446] dark:bg-[#0e1118] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#5b8dff] dark:focus:bg-[#0b0e14]"
                  />
                </label>
              )}

              {!pinToken && <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-slate-800 dark:text-slate-200">
                  <span className="text-[#2962ff] dark:text-blue-400">*</span>{" "}
                  Email address
                </span>
                <input
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="h-11 w-full rounded-xl border border-slate-300/90 bg-slate-50/70 px-3.5 text-xs font-medium text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-[#2962ff] focus:bg-white focus:ring-4 focus:ring-[#2962ff]/10 dark:border-[#2c3446] dark:bg-[#0e1118] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#5b8dff] dark:focus:bg-[#0b0e14]"
                />
              </label>}

              {!pinToken && mode === "register" && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label htmlFor="register-mobile" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      <span className="text-[#2962ff] dark:text-blue-400">*</span>{" "}
                      Mobile number
                    </label>
                    <small className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                      Verified on WhatsApp
                    </small>
                  </div>
                  <div
                    className={`flex h-11 w-full items-stretch overflow-hidden rounded-xl border border-solid bg-slate-50/70 transition focus-within:bg-white focus-within:ring-4 dark:bg-[#0e1118] dark:focus-within:bg-[#0b0e14] ${
                      mobileTouched && mobileError
                        ? "border-rose-400 focus-within:ring-rose-500/15 dark:border-rose-500/60"
                        : "border-slate-300/90 focus-within:border-[#2962ff] focus-within:ring-[#2962ff]/10 dark:border-[#2c3446] dark:focus-within:border-[#5b8dff]"
                    }`}
                  >
                    <div className="relative flex shrink-0 items-center gap-1 border-0 border-r border-solid border-slate-300/90 pl-3.5 pr-2.5 text-xs font-bold text-slate-800 dark:border-[#2c3446] dark:text-slate-200">
                      <span aria-hidden>{dial}</span>
                      <ChevronDown size={13} className="text-slate-400" aria-hidden />
                      <select
                        aria-label="Country code"
                        value={dial}
                        onChange={(e) => setDial(e.target.value)}
                        className="absolute inset-0 cursor-pointer opacity-0"
                      >
                        {DIAL_CODES.map((c) => (
                          <option key={c.dial + c.iso} value={c.dial}>
                            {c.country} ({c.dial})
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      id="register-mobile"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel-national"
                      placeholder={dial === "+91" ? "98765 43210" : "Mobile number"}
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      onBlur={() => mobile.trim() && setMobileTouched(true)}
                      required
                      aria-invalid={(mobileTouched && Boolean(mobileError)) || undefined}
                      aria-describedby="register-mobile-hint"
                      className="min-w-0 flex-1 border-0 bg-transparent px-3 text-xs font-medium text-slate-950 outline-none placeholder:text-slate-400 dark:text-white dark:placeholder:text-slate-500"
                    />
                  </div>
                  <p
                    id="register-mobile-hint"
                    className={`m-0 mt-1.5 text-[11px] font-medium leading-snug ${
                      mobileTouched && mobileError ? "text-rose-600 dark:text-rose-300" : "text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    {mobileTouched && mobileError
                      ? mobileError
                      : "We'll send a 6-digit code to this number on WhatsApp to confirm it's yours."}
                  </p>
                </div>
              )}

              {!pinToken && <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="login-password" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    <span className="text-[#2962ff] dark:text-blue-400">*</span>{" "}
                    Password
                  </label>
                  {mode === "register" ? (
                    <small className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                      8 characters minimum
                    </small>
                  ) : (
                    <Link
                      to="/forgot-password"
                      state={{ email: email.trim() }}
                      className="text-[11px] font-bold text-[#2962ff] no-underline hover:underline dark:text-blue-400"
                    >
                      Forgot password?
                    </Link>
                  )}
                </div>
                <PasswordInput
                  id="login-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={mode === "register" ? 8 : undefined}
                  autoComplete={mode === "register" ? "new-password" : "current-password"}
                  aria-describedby={mode === "register" ? "register-password-strength" : undefined}
                  className="h-11 w-full rounded-xl border border-slate-300/90 bg-slate-50/70 pl-3.5 pr-10 text-xs font-medium text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-[#2962ff] focus:bg-white focus:ring-4 focus:ring-[#2962ff]/10 dark:border-[#2c3446] dark:bg-[#0e1118] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#5b8dff] dark:focus:bg-[#0b0e14]"
                />
                {mode === "register" && (
                  <PasswordStrength id="register-password-strength" password={password} userInputs={[name, email]} />
                )}
              </div>}

              {pinToken && (
                <SegmentedPinInput
                  id="login-pin"
                  label="Enter your 4-digit sign-in PIN"
                  value={pin}
                  onChange={setPin}
                  dark={dark}
                  autoFocus
                  autoComplete="one-time-code"
                />
              )}

              {notice && !error && (
                <div
                  role="status"
                  className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs font-semibold text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-200"
                >
                  {notice}
                </div>
              )}

              {pinToken && <button type="button" onClick={() => { setPinToken(null); setPin(""); }} className="mx-auto border-0 bg-transparent text-xs font-semibold text-[#2962ff]">Back to password</button>}
              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200"
                >
                  {error.message}
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading || (Boolean(pinToken) && pin.length !== 4)}
                className="mt-1 inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full border-0 bg-[#2962ff] px-5 text-xs font-extrabold text-white shadow-[0_10px_24px_-6px_rgba(41,98,255,0.58)] transition hover:bg-[#1e53e5] disabled:cursor-not-allowed disabled:opacity-55"
              >
                {isLoading && (
                  <Loader2 size={15} className="animate-spin" aria-hidden />
                )}
                {isLoading
                  ? "Please wait…"
                  : pinToken ? "Verify PIN" : mode === "login" ? "Log in" : "Continue"}
              </button>
            </div>
          </form>
          )}

          {/* Subtle Bottom Note */}
          <div className="mx-auto mt-6 flex w-full max-w-[420px] flex-col items-center gap-2 border-0 border-t border-solid border-slate-200/80 pt-4 text-center dark:border-[#272c38]">
            <p className="m-0 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              By continuing, you agree to our{" "}
              <Link to={TERMS_PATH} className="font-semibold text-[#2962ff] dark:text-blue-400">
                Terms of Use
              </Link>{" "}
              and{" "}
              <Link to={PRIVACY_PATH} className="font-semibold text-[#2962ff] dark:text-blue-400">
                Privacy Policy
              </Link>
              .
            </p>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <ShieldCheck
                size={13}
                className="text-[#2962ff] dark:text-blue-400"
                aria-hidden
              />
              For education and research only - not investment advice.
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
