import { useState } from "react";
import {
  ArrowRight,
  BookOpenCheck,
  Check,
  ChartCandlestick,
  FlaskConical,
  GraduationCap,
  Layers,
  Lock,
  Radar,
  Sparkles,
  TrendingUp,
  Unplug,
  X,
  type LucideIcon,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { pathFor } from "../../components/OnboardingRouteGuard";
import { useStartOnboardingMutation } from "../../api/onboardingApi";
import { PRIVACY_PATH, TERMS_PATH, TERMS_VERSION } from "../../features/legal/legal";
import { useAppTheme } from "../../features/theme/ThemeProvider";
import { OnboardingShell } from "./OnboardingShell";

type Tone = "blue" | "emerald" | "violet" | "amber" | "sky" | "rose";

/** What's inside - framed as research and learning, never as advice. One line each, so the page fits a screen. */
const CAPABILITIES: { icon: LucideIcon; title: string; desc: string; tone: Tone }[] = [
  { icon: ChartCandlestick, title: "Live market data", desc: "Prices, indices and breadth", tone: "blue" },
  { icon: Radar, title: "Options & futures radar", desc: "Scored setups, with reasons", tone: "emerald" },
  { icon: Layers, title: "Option chain & OI", desc: "Greeks, OI build-up, PCR", tone: "sky" },
  { icon: FlaskConical, title: "Backtesting", desc: "Test ideas on past data", tone: "amber" },
  { icon: GraduationCap, title: "Paper trading", desc: "Practise with no real money", tone: "violet" },
  { icon: Sparkles, title: "Plain-language notes", desc: "What a setup means and why", tone: "rose" },
];

const TRUST: { icon: LucideIcon; label: string }[] = [
  { icon: Unplug, label: "No broker account needed" },
  { icon: GraduationCap, label: "Paper trading only" },
  { icon: Lock, label: "Your data is never sold" },
];

const IS = ["A research workspace for Indian equity, F&O", "A place to learn and practise risk-free", "Transparent: every score shows its data"];

const IS_NOT = ["Investment advice, tips or a SEBI-registered advisory service", "A broker: it never places orders or holds your money", "A promise of returns. Markets carry real risk."];

const TONES: Record<Tone, { light: string; dark: string }> = {
  blue: { light: "bg-blue-50 text-blue-700", dark: "bg-blue-500/10 text-blue-300" },
  emerald: { light: "bg-emerald-50 text-emerald-700", dark: "bg-emerald-500/10 text-emerald-300" },
  violet: { light: "bg-violet-50 text-violet-700", dark: "bg-violet-500/10 text-violet-300" },
  amber: { light: "bg-amber-50 text-amber-700", dark: "bg-amber-500/10 text-amber-300" },
  sky: { light: "bg-sky-50 text-sky-700", dark: "bg-sky-500/10 text-sky-300" },
  rose: { light: "bg-rose-50 text-rose-700", dark: "bg-rose-500/10 text-rose-300" },
};

export function WelcomeOnboardingPage() {
  const { dark } = useAppTheme();
  const navigate = useNavigate();
  const [start, startState] = useStartOnboardingMutation();
  const [accepted, setAccepted] = useState(false);

  const begin = async () => {
    if (!accepted) return;
    try {
      const state = await start({ termsVersion: TERMS_VERSION }).unwrap();
      navigate(pathFor(state.onboardingStep), { replace: true, state: { onboardingStarted: true } });
    } catch {
      /* rendered below */
    }
  };

  const strong = dark ? "text-white" : "text-slate-950";
  const body = dark ? "text-slate-300" : "text-slate-600";
  const muted = dark ? "text-slate-400" : "text-slate-500";
  const link = `font-semibold underline underline-offset-2 ${dark ? "text-blue-300 hover:text-blue-200" : "text-blue-700 hover:text-blue-800"}`;

  return (
    <OnboardingShell>
      <section
        className={`relative overflow-hidden rounded-2xl border ${
          dark ? "border-[#2b3140] bg-[#151922] shadow-[0_24px_60px_-28px_rgba(0,0,0,0.9)]" : "border-slate-200 bg-white shadow-[0_8px_30px_-12px_rgba(15,23,42,0.15)]"
        }`}
      >
        {/* Soft brand glow behind the hero */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-56"
          style={{
            background: dark
              ? "radial-gradient(60% 100% at 50% 0%, rgba(41,98,255,0.22), transparent 70%)"
              : "radial-gradient(60% 100% at 50% 0%, rgba(41,98,255,0.12), transparent 70%)",
          }}
        />

        {/* Hero */}
        <div className="relative px-6 pb-5 pt-7 text-center sm:px-10">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#3b74ff] to-[#1e4fd8] text-white shadow-[0_10px_24px_-8px_rgba(41,98,255,0.7)]">
            <TrendingUp size={24} strokeWidth={2.4} aria-hidden />
          </span>
          <span
            className={`mt-4 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10.5px] font-bold uppercase tracking-[0.14em] ${
              dark ? "border-blue-500/25 bg-blue-500/10 text-blue-200" : "border-blue-200 bg-blue-50 text-blue-700"
            }`}
          >
            <BookOpenCheck size={12} aria-hidden /> Education &amp; research platform
          </span>
          <h1 className={`m-0 mt-2.5 text-2xl font-extrabold tracking-tight sm:text-[1.8rem] ${strong}`}>Welcome to TradeBuddy</h1>
          <p className={`mx-auto mt-1.5 max-w-[540px] text-sm leading-relaxed ${body}`}>
            Understand Indian equity, futures and options markets with live data, transparent analytics and risk-free practice. Setup takes
            about two minutes.
          </p>
          <ul className="m-0 mt-4 flex list-none flex-wrap items-center justify-center gap-2 p-0">
            {TRUST.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold ${
                  dark ? "border-[#2b3140] bg-[#12151c] text-slate-300" : "border-slate-200 bg-white text-slate-600"
                }`}
              >
                <Icon size={12} className={dark ? "text-emerald-400" : "text-emerald-600"} aria-hidden />
                {label}
              </li>
            ))}
          </ul>
        </div>

        {/* What's inside */}
        <ul className="relative m-0 grid list-none grid-cols-2 gap-2 px-6 py-0 sm:grid-cols-3 sm:px-8">
          {CAPABILITIES.map(({ icon: Icon, title, desc, tone }) => (
            <li
              key={title}
              className={`flex flex-col items-start gap-2 rounded-xl border px-3 py-2.5 transition-colors sm:flex-row sm:items-center sm:gap-2.5 ${
                dark ? "border-[#242a36] bg-[#12151c] hover:border-[#36405a]" : "border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-white"
              }`}
            >
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${dark ? TONES[tone].dark : TONES[tone].light}`}>
                <Icon size={16} aria-hidden />
              </span>
              <span className="min-w-0">
                <span className={`block text-[13px] font-bold leading-snug sm:truncate ${strong}`}>{title}</span>
                <span className={`block text-[11.5px] leading-snug sm:truncate ${muted}`}>{desc}</span>
              </span>
            </li>
          ))}
        </ul>

        {/* Is / isn't */}
        <div className="grid grid-cols-1 gap-2 px-6 pt-3 sm:grid-cols-2 sm:px-8">
          <FactList title="TradeBuddy is" items={IS} good dark={dark} />
          <FactList title="TradeBuddy is not" items={IS_NOT} good={false} dark={dark} />
        </div>

        {/* Agreement + action */}
        <div className="px-6 pb-6 pt-4 sm:px-8">
          <label
            className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-[13px] font-normal leading-snug transition-colors ${body} ${
              accepted
                ? dark
                  ? "border-blue-500/50 bg-blue-500/10"
                  : "border-blue-300 bg-blue-50/70"
                : dark
                  ? "border-[#2b3140] bg-[#12151c] hover:border-[#36405a]"
                  : "border-slate-200 bg-slate-50/70 hover:border-slate-300"
            }`}
          >
            <input
              type="checkbox"
              checked={accepted}
              onChange={(event) => setAccepted(event.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-[#2962ff]"
            />
            <span>
              I have read and agree to the{" "}
              <a href={TERMS_PATH} target="_blank" rel="noreferrer" className={link}>
                Terms of Use
              </a>{" "}
              and{" "}
              <a href={PRIVACY_PATH} target="_blank" rel="noreferrer" className={link}>
                Privacy Policy
              </a>
              , and I understand TradeBuddy is for education and research only.
            </span>
          </label>

          {startState.isError && (
            <p
              role="alert"
              className={`m-0 mt-3 rounded-lg border px-3.5 py-2.5 text-xs font-semibold ${
                dark ? "border-rose-500/35 bg-rose-500/15 text-rose-300" : "border-rose-300 bg-rose-50 text-rose-800"
              }`}
            >
              We couldn&apos;t start your setup. Please try again.
            </p>
          )}

          <div className="mt-4 flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={begin}
              disabled={!accepted || startState.isLoading}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-[#2962ff] px-6 py-3 text-sm font-bold text-white shadow-[0_10px_24px_-8px_rgba(41,98,255,0.6)] transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none sm:w-auto sm:min-w-[280px]"
            >
              {startState.isLoading ? "Starting…" : "Get started"}
              <ArrowRight size={16} aria-hidden />
            </button>
            <p className={`m-0 text-center text-[11px] ${muted}`}>
              {accepted ? "Not investment advice. TradeBuddy never places real trades." : "Tick the box above to continue."}
            </p>
          </div>
        </div>
      </section>
    </OnboardingShell>
  );
}

function FactList({ title, items, good, dark }: { title: string; items: string[]; good: boolean; dark: boolean }) {
  const Icon = good ? Check : X;
  const card = good
    ? dark
      ? "border-emerald-500/20 bg-emerald-500/[0.04]"
      : "border-emerald-200/80 bg-emerald-50/40"
    : dark
      ? "border-rose-500/20 bg-rose-500/[0.04]"
      : "border-rose-200/80 bg-rose-50/40";
  const iconTone = good ? (dark ? "bg-emerald-500/15 text-emerald-300" : "bg-emerald-100 text-emerald-700") : dark ? "bg-rose-500/15 text-rose-300" : "bg-rose-100 text-rose-700";
  const titleTone = good ? (dark ? "text-emerald-300" : "text-emerald-800") : dark ? "text-rose-300" : "text-rose-800";
  return (
    <div className={`rounded-xl border p-3.5 ${card}`}>
      <h2 className={`m-0 text-[12px] font-bold uppercase tracking-[0.1em] ${titleTone}`}>{title}</h2>
      <ul className="m-0 mt-2 flex list-none flex-col gap-1.5 p-0">
        {items.map((item) => (
          <li key={item} className={`flex items-start gap-2 text-[12.5px] leading-snug ${dark ? "text-slate-300" : "text-slate-600"}`}>
            <span className={`mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${iconTone}`}>
              <Icon size={11} strokeWidth={3} aria-hidden />
            </span>
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
