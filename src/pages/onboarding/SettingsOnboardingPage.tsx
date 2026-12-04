import { ArrowRight, Bell, Check, Compass, Globe2, ShieldCheck, SlidersHorizontal, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useGetOnboardingStrategiesQuery, useCompleteSettingsMutation } from "../../api/onboardingApi";
import { useGetPreferencesQuery, useUpdatePreferencesMutation } from "../../api/opportunityApi";
import type { RiskLevel, StrategyType, TraderType } from "../../api/types";
import { TRADER_PROFILES } from "../../utils/traderProfiles";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import {
  maxRiskChanged,
  notificationToggled,
  preferredMarketsChanged,
  settingsLoaded,
} from "../../features/settings/localSettingsSlice";
import { MARKETS, MAX_RISK_OPTIONS, NOTIFICATIONS, RISK_OPTIONS, STRATEGY_PREFERENCES_ENABLED } from "../../features/settings/preferenceOptions";
import { useAppTheme } from "../../features/theme/ThemeProvider";
import { OnboardingShell } from "./OnboardingShell";

const WIRE_MAX_RISK: Record<"LOW" | "MODERATE" | "HIGH", RiskLevel> = {
  LOW: "CONSERVATIVE",
  MODERATE: "MODERATE",
  HIGH: "AGGRESSIVE",
};

const RISK_STYLE: Record<RiskLevel, { accent: string; lightIcon: string; darkIcon: string }> = {
  CONSERVATIVE: {
    accent: "border-l-emerald-500",
    lightIcon: "border-emerald-200 bg-emerald-50 text-emerald-700",
    darkIcon: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
  },
  MODERATE: {
    accent: "border-l-blue-500",
    lightIcon: "border-blue-200 bg-blue-50 text-blue-700",
    darkIcon: "border-blue-500/35 bg-blue-500/15 text-blue-400",
  },
  AGGRESSIVE: {
    accent: "border-l-amber-500",
    lightIcon: "border-amber-200 bg-amber-50 text-amber-800",
    darkIcon: "border-amber-500/35 bg-amber-500/15 text-amber-300",
  },
};

export function SettingsOnboardingPage() {
  const { dark } = useAppTheme();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const localSettings = useAppSelector((state) => state.localSettings);
  const { data: saved } = useGetPreferencesQuery();
  const { data: strategies, isLoading: loadingStrategies, isError: strategiesError } = useGetOnboardingStrategiesQuery(undefined, { skip: !STRATEGY_PREFERENCES_ENABLED });
  const [traderType, setTraderType] = useState<TraderType | null>(null);
  const [risk, setRisk] = useState<RiskLevel>("MODERATE");
  const [selected, setSelected] = useState<StrategyType[]>([]);
  const [minConfidence, setMinConfidence] = useState(70);
  const [update, updateState] = useUpdatePreferencesMutation();
  const [complete, completeState] = useCompleteSettingsMutation();
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!saved) return;
    setTraderType(saved.traderType ?? null);
    setRisk(saved.riskLevel);
    setSelected(STRATEGY_PREFERENCES_ENABLED ? saved.preferredStrategies : []);
    setMinConfidence(saved.minConfidence);
    const uiMaxRisk = saved.maxRisk === "CONSERVATIVE" ? "LOW" : saved.maxRisk === "AGGRESSIVE" ? "HIGH" : "MODERATE";
    dispatch(settingsLoaded({
      preferredMarkets: saved.preferredMarkets,
      minConfidence: saved.minConfidence,
      maxRisk: uiMaxRisk,
      notifications: saved.notifications,
    }));
  }, [saved, dispatch]);

  const toggleStrategy = (value: StrategyType) =>
    setSelected((items) => (items.includes(value) ? items.filter((item) => item !== value) : [...items, value]));

  const toggleMarket = (market: (typeof MARKETS)[number]["value"]) => {
    const next = localSettings.preferredMarkets.includes(market)
      ? localSettings.preferredMarkets.filter((m) => m !== market)
      : [...localSettings.preferredMarkets, market];
    dispatch(preferredMarketsChanged(next));
  };

  const submit = async () => {
    try {
      await update({
        traderType,
        riskLevel: risk,
        preferredStrategies: STRATEGY_PREFERENCES_ENABLED ? selected : [],
        preferredMarkets: localSettings.preferredMarkets,
        minConfidence,
        maxRisk: WIRE_MAX_RISK[localSettings.maxRisk],
        notifications: localSettings.notifications,
      }).unwrap();
      await complete().unwrap();
      setDone(true);
    } catch {
      /* rendered below */
    }
  };

  const cardSurface = dark
    ? "border-[#272c38] bg-[#171b24] shadow-[0_14px_30px_-16px_rgba(0,0,0,0.85)]"
    : "border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)]";

  if (done) {
    return (
      <OnboardingShell>
        <section
          className={`mx-auto max-w-[600px] overflow-hidden rounded-[22px] border text-center ${cardSurface}`}
        >
          <div className="h-[3px] w-full bg-gradient-to-r from-emerald-500 via-teal-400 to-blue-500" aria-hidden />
          <div className="p-8 sm:p-10">
            <span className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-md">
              <Check size={30} strokeWidth={2.75} aria-hidden />
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.14em] ${
                dark
                  ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                  : "border-emerald-300 bg-emerald-50 text-emerald-800"
              }`}
            >
              <Sparkles size={12} aria-hidden /> Setup Complete
            </span>
            <h1 className={`m-0 mt-3 text-2xl font-extrabold tracking-tight ${dark ? "text-white" : "text-slate-950"}`}>
              You&apos;re all set!
            </h1>
            <p className={`mx-auto mt-2.5 max-w-md text-sm leading-relaxed ${dark ? "text-slate-300" : "text-slate-600"}`}>
              Your TradeBuddy workspace is ready. Explore Opportunity Radar, live market analytics, and personalized risk guardrails.
            </p>
            <button
              type="button"
              onClick={() => navigate("/")}
              className="mt-6 inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-[#2962ff] px-6 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-blue-700"
            >
              Go to Dashboard <ArrowRight size={16} aria-hidden />
            </button>
          </div>
        </section>
      </OnboardingShell>
    );
  }

  return (
    <OnboardingShell wide>
      <div className="flex flex-col gap-3.5">
        {/* Compact Command Intro Strip */}
        <section className={`overflow-hidden rounded-2xl border ${cardSurface}`}>
          <div className="h-[3px] w-full bg-gradient-to-r from-[#2962ff] via-blue-500 to-emerald-500" aria-hidden />
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
            <div>
              <h1 className={`m-0 text-lg font-extrabold tracking-tight sm:text-xl ${dark ? "text-white" : "text-slate-950"}`}>
                Set your trading preferences
              </h1>
              <p className={`m-0 mt-0.5 text-xs leading-relaxed ${dark ? "text-slate-300" : "text-slate-600"}`}>
                Surface setups matching your style and risk budget. You can change any of this later in Preferences.
              </p>
            </div>
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.12em] ${
                dark
                  ? "border-blue-500/35 bg-blue-500/15 text-blue-400"
                  : "border-blue-300 bg-blue-50 text-blue-800"
              }`}
            >
              <SlidersHorizontal size={12} aria-hidden /> Personalize Radar
            </span>
          </div>
        </section>

        {/* Section 1: Investor / Trading Style */}
        <section className={`rounded-2xl border p-4 sm:p-5 ${cardSurface}`}>
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className={`m-0 flex items-center gap-2 text-sm font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
                <Compass size={16} className={dark ? "text-blue-400" : "text-blue-700"} aria-hidden />
                What kind of trader are you?
              </h2>
              <p className={`m-0 mt-0.5 text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>
                Sets your default chart timeframe and entry/trend recommendation profile.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {TRADER_PROFILES.map((profile) => {
              const active = traderType === profile.value;
              return (
                <button
                  type="button"
                  key={profile.value}
                  aria-pressed={active}
                  onClick={() => setTraderType(profile.value)}
                  className={`relative flex cursor-pointer flex-col gap-1.5 rounded-2xl border p-4 text-left transition-all ${
                    active
                      ? dark
                        ? "border-[#2962ff] bg-blue-500/15 ring-1 ring-[#2962ff]/40"
                        : "border-[#2962ff] bg-blue-50 ring-1 ring-[#2962ff]/25"
                      : dark
                        ? "border-[#272c38] bg-[#12151c] hover:border-[#363d4d]"
                        : "border-slate-300/85 bg-[#f4f7fc] hover:border-slate-400"
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <strong className={`text-sm font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
                      {profile.title}
                    </strong>
                    {active && (
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2962ff] text-white">
                        <Check size={12} strokeWidth={3} aria-hidden />
                      </span>
                    )}
                  </div>
                  <span
                    className={`inline-flex w-fit rounded-md border px-2 py-0.5 text-[11px] font-bold not-italic ${
                      dark
                        ? "border-blue-500/30 bg-blue-500/10 text-blue-300"
                        : "border-blue-200 bg-white text-blue-700"
                    }`}
                  >
                    {profile.horizon}
                  </span>
                  <span className={`text-xs leading-relaxed ${dark ? "text-slate-300" : "text-slate-600"}`}>
                    {profile.description}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Section 2: Risk Profile */}
        <section className={`rounded-2xl border p-5 sm:p-6 ${cardSurface}`}>
          <div className="mb-3.5">
            <h2 className={`m-0 flex items-center gap-2 text-sm font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
              <ShieldCheck size={16} className={dark ? "text-emerald-400" : "text-emerald-700"} aria-hidden />
              Risk profile
            </h2>
            <p className={`m-0 mt-0.5 text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>
              Choose one default risk posture for sizing and setup scoring.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {RISK_OPTIONS.map(({ value, title, description, icon: Icon }) => {
              const active = risk === value;
              const rs = RISK_STYLE[value];
              return (
                <button
                  type="button"
                  key={value}
                  aria-pressed={active}
                  onClick={() => setRisk(value)}
                  className={`relative flex cursor-pointer flex-col gap-2 rounded-2xl border border-l-[3.5px] p-4 text-left transition-all ${rs.accent} ${
                    active
                      ? dark
                        ? "border-[#2962ff] bg-blue-500/15 ring-1 ring-[#2962ff]/40"
                        : "border-[#2962ff] bg-blue-50 ring-1 ring-[#2962ff]/25"
                      : dark
                        ? "border-[#272c38] bg-[#12151c] hover:border-[#363d4d]"
                        : "border-slate-300/85 bg-[#f4f7fc] hover:border-slate-400"
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                        dark ? rs.darkIcon : rs.lightIcon
                      }`}
                    >
                      <Icon size={17} aria-hidden />
                    </span>
                    {active && (
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2962ff] text-white">
                        <Check size={12} strokeWidth={3} aria-hidden />
                      </span>
                    )}
                  </div>
                  <div>
                    <strong className={`block text-sm font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
                      {title}
                    </strong>
                    <span className={`mt-1 block text-xs leading-relaxed ${dark ? "text-slate-300" : "text-slate-600"}`}>
                      {description}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Optional Preferred Strategies */}
        {STRATEGY_PREFERENCES_ENABLED && (
          <section className={`rounded-2xl border p-5 sm:p-6 ${cardSurface}`}>
            <div className="mb-3.5">
              <h2 className={`m-0 text-sm font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>Preferred strategies</h2>
              <p className={`m-0 mt-0.5 text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>Select any option strategies that interest you.</p>
            </div>
            {loadingStrategies ? (
              <div className={`py-6 text-center text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>Loading available strategies…</div>
            ) : strategiesError ? (
              <div className={`rounded-xl border p-3 text-xs font-semibold ${dark ? "border-rose-500/35 bg-rose-500/15 text-rose-300" : "border-rose-300 bg-rose-50 text-rose-800"}`}>
                We couldn&apos;t load the enabled strategies. Please try again.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {strategies?.map((item) => {
                  const isSelected = selected.includes(item.value);
                  return (
                    <button
                      type="button"
                      key={item.value}
                      aria-pressed={isSelected}
                      onClick={() => toggleStrategy(item.value)}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-left transition-all ${
                        isSelected
                          ? dark
                            ? "border-[#2962ff] bg-blue-500/15"
                            : "border-[#2962ff] bg-blue-50"
                          : dark
                            ? "border-[#272c38] bg-[#12151c] hover:border-[#363d4d]"
                            : "border-slate-300/85 bg-[#f4f7fc] hover:border-slate-400"
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          isSelected
                            ? "border-[#2962ff] bg-[#2962ff] text-white"
                            : dark
                              ? "border-slate-600 bg-[#171b24]"
                              : "border-slate-400 bg-white"
                        }`}
                      >
                        {isSelected && <Check size={11} strokeWidth={3} aria-hidden />}
                      </span>
                      <span className="min-w-0">
                        <strong className={`block text-xs font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>{item.title}</strong>
                        <small className={`mt-0.5 block text-[11px] leading-snug ${dark ? "text-slate-400" : "text-slate-600"}`}>{item.description}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Section 3: Markets + Signal Confidence & Max Risk */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section className={`rounded-2xl border p-5 sm:p-6 ${cardSurface}`}>
            <div className="mb-3.5">
              <h2 className={`m-0 flex items-center gap-2 text-sm font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
                <Globe2 size={16} className={dark ? "text-blue-400" : "text-blue-700"} aria-hidden />
                Preferred markets
              </h2>
              <p className={`m-0 mt-0.5 text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>
                Leave all unselected to scan every market automatically.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {MARKETS.map(({ value, title, description }) => {
                const isSelected = localSettings.preferredMarkets.includes(value);
                return (
                  <button
                    type="button"
                    key={value}
                    aria-pressed={isSelected}
                    onClick={() => toggleMarket(value)}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-left transition-all ${
                      isSelected
                        ? dark
                          ? "border-[#2962ff] bg-blue-500/15"
                          : "border-[#2962ff] bg-blue-50"
                        : dark
                          ? "border-[#272c38] bg-[#12151c] hover:border-[#363d4d]"
                          : "border-slate-300/85 bg-[#f4f7fc] hover:border-slate-400"
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        isSelected
                          ? "border-[#2962ff] bg-[#2962ff] text-white"
                          : dark
                            ? "border-slate-600 bg-[#171b24]"
                            : "border-slate-400 bg-white"
                      }`}
                    >
                      {isSelected && <Check size={11} strokeWidth={3} aria-hidden />}
                    </span>
                    <span className="min-w-0">
                      <strong className={`block text-xs font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>{title}</strong>
                      <small className={`block text-[11px] ${dark ? "text-slate-400" : "text-slate-600"}`}>{description}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className={`flex flex-col justify-between gap-5 rounded-2xl border p-5 sm:p-6 ${cardSurface}`}>
            <div>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className={`m-0 text-sm font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>Minimum model fit</h2>
                  <p className={`m-0 mt-0.5 text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>Hide setups scored below this floor.</p>
                </div>
                <strong
                  className={`rounded-xl border px-3 py-1 text-sm font-extrabold tabular-nums ${
                    dark ? "border-blue-500/35 bg-blue-500/15 text-blue-300" : "border-blue-300 bg-blue-50 text-blue-800"
                  }`}
                >
                  {minConfidence}%
                </strong>
              </div>
              <div className="mt-3">
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={minConfidence}
                  aria-label="Minimum confidence"
                  onChange={(e) => setMinConfidence(Number(e.target.value))}
                  className="w-full cursor-pointer accent-[#2962ff]"
                />
              </div>
            </div>

            <div>
              <h2 className={`m-0 text-sm font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>Maximum risk</h2>
              <p className={`m-0 mt-0.5 text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>Filter out structures riskier than this tier.</p>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {MAX_RISK_OPTIONS.map(({ value, title }) => {
                  const active = localSettings.maxRisk === value;
                  return (
                    <button
                      type="button"
                      key={value}
                      aria-pressed={active}
                      onClick={() => dispatch(maxRiskChanged(value))}
                      className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                        active
                          ? "border-[#2962ff] bg-[#2962ff] text-white shadow-sm"
                          : dark
                            ? "border-[#272c38] bg-[#12151c] text-slate-300 hover:border-[#363d4d] hover:text-white"
                            : "border-slate-300 bg-[#f4f7fc] text-slate-700 hover:border-slate-400 hover:text-slate-950"
                      }`}
                    >
                      {title}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </div>

        {/* Section 4: Notifications */}
        <section className={`rounded-2xl border p-5 sm:p-6 ${cardSurface}`}>
          <div className="mb-3.5">
            <h2 className={`m-0 flex items-center gap-2 text-sm font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
              <Bell size={16} className={dark ? "text-amber-400" : "text-amber-700"} aria-hidden />
              Notifications
            </h2>
            <p className={`m-0 mt-0.5 text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>
              Choose which real-time events raise an alert in your workspace.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {NOTIFICATIONS.map(({ value, title, description, icon: Icon }) => {
              const checked = localSettings.notifications[value];
              return (
                <button
                  type="button"
                  key={value}
                  aria-pressed={checked}
                  onClick={() => dispatch(notificationToggled(value))}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 text-left transition-all ${
                    checked
                      ? dark
                        ? "border-[#2962ff] bg-blue-500/15"
                        : "border-[#2962ff] bg-blue-50"
                      : dark
                        ? "border-[#272c38] bg-[#12151c] hover:border-[#363d4d]"
                        : "border-slate-300/85 bg-[#f4f7fc] hover:border-slate-400"
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                      checked
                        ? dark
                          ? "border-blue-500/35 bg-blue-500/20 text-blue-300"
                          : "border-blue-200 bg-white text-blue-700"
                        : dark
                          ? "border-[#272c38] bg-[#171b24] text-slate-400"
                          : "border-slate-300 bg-white text-slate-500"
                    }`}
                  >
                    <Icon size={16} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className={`block text-xs font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>{title}</strong>
                    <small className={`block text-[11px] leading-snug ${dark ? "text-slate-400" : "text-slate-600"}`}>{description}</small>
                  </span>
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                      checked
                        ? "border-[#2962ff] bg-[#2962ff] text-white"
                        : dark
                          ? "border-slate-600 bg-[#171b24]"
                          : "border-slate-400 bg-white"
                    }`}
                  >
                    {checked && <Check size={12} strokeWidth={3} aria-hidden />}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {(updateState.isError || completeState.isError) && (
          <p
            role="alert"
            className={`m-0 rounded-xl border px-4 py-3 text-xs font-semibold ${
              dark ? "border-rose-500/35 bg-rose-500/15 text-rose-300" : "border-rose-300 bg-rose-50 text-rose-800"
            }`}
          >
            We couldn&apos;t save your preferences. Nothing was lost—please try again.
          </p>
        )}

        <div className="flex justify-center pt-1">
          <button
            type="button"
            disabled={loadingStrategies || strategiesError || updateState.isLoading || completeState.isLoading}
            onClick={submit}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-[#2962ff] px-8 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:min-w-[240px]"
          >
            {updateState.isLoading || completeState.isLoading ? "Saving…" : "Save & Continue"}
            <ArrowRight size={16} aria-hidden />
          </button>
        </div>
      </div>
    </OnboardingShell>
  );
}
