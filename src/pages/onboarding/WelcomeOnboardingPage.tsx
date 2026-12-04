import { ArrowRight, BarChart3, Clock, Radar, ShieldCheck, SlidersHorizontal, Sparkles } from "lucide-react";
import { pathFor } from "../../components/OnboardingRouteGuard";
import { useNavigate } from "react-router-dom";
import { useSkipOnboardingMutation, useStartOnboardingMutation } from "../../api/onboardingApi";
import { useAppTheme } from "../../features/theme/ThemeProvider";
import { OnboardingShell } from "./OnboardingShell";

const CAPABILITIES = [
  {
    icon: Radar,
    title: "Opportunity Radar",
    desc: "Ranked options and futures setups scored against live regime, liquidity, and volatility.",
    accent: "border-l-blue-500",
    iconToneLight: "bg-blue-50 text-blue-700 border-blue-200",
    iconToneDark: "bg-blue-500/15 text-blue-400 border-blue-500/30",
  },
  {
    icon: BarChart3,
    title: "Connected Market Data",
    desc: "Live Upstox pricing, option chain analytics, and monitored holdings synced in one cockpit.",
    accent: "border-l-emerald-500",
    iconToneLight: "bg-emerald-50 text-emerald-700 border-emerald-200",
    iconToneDark: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  },
  {
    icon: SlidersHorizontal,
    title: "Risk & Guardrails",
    desc: "Control max risk, confidence floors, preferred markets, and instant exit alert rules.",
    accent: "border-l-amber-500",
    iconToneLight: "bg-amber-50 text-amber-800 border-amber-200",
    iconToneDark: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  },
];

export function WelcomeOnboardingPage() {
  const { dark } = useAppTheme();
  const navigate = useNavigate();
  const [start, startState] = useStartOnboardingMutation();
  const [skip, skipState] = useSkipOnboardingMutation();
  const begin = async () => {
    try {
      const state = await start().unwrap();
      navigate(pathFor(state.onboardingStep));
    } catch {
      /* rendered */
    }
  };
  const skipNow = async () => {
    try {
      await skip().unwrap();
      navigate("/");
    } catch {
      /* rendered */
    }
  };
  const busy = startState.isLoading || skipState.isLoading;

  return (
    <OnboardingShell>
      <section
        className={`mx-auto max-w-[780px] overflow-hidden rounded-[22px] border transition-colors ${
          dark
            ? "border-[#272c38] bg-[#171b24] shadow-[0_20px_48px_-20px_rgba(0,0,0,0.85)]"
            : "border-slate-300/90 bg-white shadow-[0_4px_18px_-4px_rgba(15,23,42,0.1)]"
        }`}
      >
        <div className="h-[3px] w-full bg-gradient-to-r from-[#2962ff] via-emerald-500 to-blue-500" aria-hidden />

        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2.5 ${
            dark ? "border-[#272c38] bg-[#141820]" : "border-slate-200 bg-[#f4f7fc]"
          }`}
        >
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.14em] ${
              dark ? "text-blue-400" : "text-blue-700"
            }`}
          >
            <Sparkles size={13} aria-hidden /> Welcome Aboard
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
              dark
                ? "border-[#363d4d] bg-[#12151c] text-slate-300"
                : "border-slate-300 bg-white text-slate-700"
            }`}
          >
            <Clock size={11} aria-hidden /> Takes about 2 minutes
          </span>
        </div>

        <div className="p-5 sm:p-6">
          <div className="text-center">
            <div
              className={`mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border shadow-sm ${
                dark
                  ? "border-blue-500/35 bg-blue-500/15 text-blue-400"
                  : "border-blue-200 bg-blue-50 text-blue-700"
              }`}
            >
              <Sparkles size={22} aria-hidden />
            </div>

            <h1 className={`m-0 text-xl font-extrabold tracking-tight sm:text-[1.65rem] ${dark ? "text-white" : "text-slate-950"}`}>
              Welcome to TradeBuddy
            </h1>
            <p className={`mx-auto mt-1.5 max-w-lg text-sm leading-relaxed ${dark ? "text-slate-300" : "text-slate-600"}`}>
              Your options intelligence workspace is ready. Let&apos;s complete a few quick steps to connect market data and tailor setups to your trading profile.
            </p>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {CAPABILITIES.map(({ icon: Icon, title, desc, accent, iconToneLight, iconToneDark }) => (
              <article
                key={title}
                className={`flex flex-col gap-2 rounded-2xl border border-l-[3.5px] p-3.5 text-left transition-colors ${accent} ${
                  dark
                    ? "border-[#272c38] bg-[#12151c] hover:border-[#363d4d]"
                    : "border-slate-300/85 bg-[#f4f7fc] hover:border-slate-400"
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                    dark ? iconToneDark : iconToneLight
                  }`}
                >
                  <Icon size={17} aria-hidden />
                </span>
                <div className="min-w-0">
                  <strong className={`block text-sm font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
                    {title}
                  </strong>
                  <span className={`mt-1 block text-xs leading-relaxed ${dark ? "text-slate-400" : "text-slate-600"}`}>
                    {desc}
                  </span>
                </div>
              </article>
            ))}
          </div>

          {(startState.isError || skipState.isError) && (
            <p
              role="alert"
              className={`mt-4 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                dark ? "border-rose-500/35 bg-rose-500/15 text-rose-300" : "border-rose-300 bg-rose-50 text-rose-800"
              }`}
            >
              We couldn&apos;t update your setup. Please try again.
            </p>
          )}

          <div className="mt-5 flex flex-col items-center gap-2.5 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={begin}
              disabled={busy}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-[#2962ff] px-6 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:min-w-[200px]"
            >
              {startState.isLoading ? "Starting…" : "Get Started"}
              <ArrowRight size={16} aria-hidden />
            </button>
            <button
              type="button"
              onClick={skipNow}
              disabled={busy}
              className={`inline-flex w-full cursor-pointer items-center justify-center rounded-xl border px-5 py-2.5 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto ${
                dark
                  ? "border-[#363d4d] bg-[#12151c] text-slate-300 hover:border-slate-500 hover:text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50"
              }`}
            >
              Skip for now
            </button>
          </div>

          <p className={`m-0 mt-3.5 flex items-center justify-center gap-1.5 text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>
            <ShieldCheck size={13} className={dark ? "text-emerald-400" : "text-emerald-700"} aria-hidden />
            Decision support only — TradeBuddy never places orders automatically.
          </p>
        </div>
      </section>
    </OnboardingShell>
  );
}
