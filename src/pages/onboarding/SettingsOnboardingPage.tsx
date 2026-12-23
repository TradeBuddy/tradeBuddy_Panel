import {
  ArrowRight,
  Bell,
  CalendarRange,
  Check,
  Compass,
  Globe2,
  Hourglass,
  Landmark,
  Layers,
  Pencil,
  ShieldCheck,
  Sparkles,
  Sprout,
  Timer,
  TrendingUp,
  Wallet,
  Waves,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useGetOnboardingStrategiesQuery, useCompleteSettingsMutation } from "../../api/onboardingApi";
import { useGetPreferencesQuery, useUpdatePreferencesMutation } from "../../api/opportunityApi";
import { useGetRadarUniverseQuery } from "../../api/radarApi";
import { useRadarSelection } from "../../features/radar/useRadarSelection";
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
import { CapitalField, capitalInWords, validCapital } from "../../features/settings/CapitalField";
import { useAppTheme } from "../../features/theme/ThemeProvider";
import { OnboardingShell } from "./OnboardingShell";
import { StockPicker, type StockMode } from "./StockPicker";

const WIRE_MAX_RISK: Record<"LOW" | "MODERATE" | "HIGH", RiskLevel> = {
  LOW: "CONSERVATIVE",
  MODERATE: "MODERATE",
  HIGH: "AGGRESSIVE",
};

/** One icon per trading style, so the eight tiles can be told apart at a glance. */
const TRADER_ICONS: Record<TraderType, LucideIcon> = {
  LONG_TERM_INVESTOR: Sprout,
  SHORT_TERM_INVESTOR: CalendarRange,
  SWING_TRADER: Waves,
  INTRADAY_TRADER: Timer,
  SCALPER: Zap,
  OPTIONS_TRADER: Layers,
  CONSERVATIVE_INVESTOR: Landmark,
  POSITIONAL_TRADER: Hourglass,
};

const RISK_TONE: Record<RiskLevel, { light: string; dark: string; bar: string }> = {
  CONSERVATIVE: { light: "bg-emerald-50 text-emerald-700", dark: "bg-emerald-500/15 text-emerald-300", bar: "bg-emerald-500" },
  MODERATE: { light: "bg-blue-50 text-blue-700", dark: "bg-blue-500/15 text-blue-300", bar: "bg-blue-500" },
  AGGRESSIVE: { light: "bg-amber-50 text-amber-800", dark: "bg-amber-500/15 text-amber-300", bar: "bg-amber-500" },
};

/** How many of the three bars a risk level fills - a quick visual of "how much risk". */
const RISK_BARS: Record<RiskLevel, number> = { CONSERVATIVE: 1, MODERATE: 2, AGGRESSIVE: 3 };

const STEPS = ["Style", "Risk", "Capital", ...(STRATEGY_PREFERENCES_ENABLED ? ["Strategies"] : []), "Markets", "Alerts"];
const stepOf = (label: string) => STEPS.indexOf(label) + 1;

export function SettingsOnboardingPage() {
  const { dark } = useAppTheme();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const localSettings = useAppSelector((state) => state.localSettings);
  const { data: saved } = useGetPreferencesQuery();
  const { data: strategies, isLoading: loadingStrategies, isError: strategiesError } = useGetOnboardingStrategiesQuery(undefined, { skip: !STRATEGY_PREFERENCES_ENABLED });
  const [traderType, setTraderType] = useState<TraderType | null>(null);
  const [risk, setRisk] = useState<RiskLevel>("MODERATE");
  const [capital, setCapital] = useState<number | null>(null);
  const [selected, setSelected] = useState<StrategyType[]>([]);
  const [minConfidence, setMinConfidence] = useState(70);
  const [update, updateState] = useUpdatePreferencesMutation();
  const [complete, completeState] = useCompleteSettingsMutation();
  const [done, setDone] = useState(false);
  const [activeStep, setActiveStep] = useState(1);

  // "Stocks" market: every tracked stock, or only the ones picked here - saved as the radar stock selection.
  const stocksOn = localSettings.preferredMarkets.includes("STOCKS");
  const { selection, save: saveSelection, saving: selectionSaving } = useRadarSelection();
  const universeQuery = useGetRadarUniverseQuery(undefined, { skip: !stocksOn });
  const universe = useMemo(() => universeQuery.data ?? [], [universeQuery.data]);
  const stockList = useMemo(() => universe.filter((item) => item.kind === "STOCK"), [universe]);
  const [stockMode, setStockMode] = useState<StockMode>("ALL");
  const [pickedStocks, setPickedStocks] = useState<Set<string>>(() => new Set());
  const [selectionError, setSelectionError] = useState(false);

  useEffect(() => {
    setStockMode(selection.mode);
    setPickedStocks(new Set(selection.instrumentKeys));
  }, [selection.mode, selection.instrumentKeys]);

  // Indices are picked with the market chips; only stock keys count as picks here.
  const indexKeys = useMemo(() => new Set(universe.filter((item) => item.kind === "INDEX").map((item) => item.instrumentKey)), [universe]);
  const stockPicks = useMemo(() => new Set([...pickedStocks].filter((key) => !indexKeys.has(key))), [pickedStocks, indexKeys]);
  const needsStockPick = stocksOn && stockMode === "CUSTOM" && stockPicks.size === 0 && stockList.length > 0;

  const toggleStock = (key: string) =>
    setPickedStocks((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  useEffect(() => {
    if (!saved) return;
    setTraderType(saved.traderType ?? null);
    setRisk(saved.riskLevel);
    setCapital(saved.accountCapital ?? null);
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

  /**
   * A custom selection limits the radar to exactly the picked instruments, so it also carries the indices chosen
   * as markets (picking TCS mustn't hide NIFTY). Without "Stocks" - or with "All stocks" - it goes back to ALL.
   */
  const saveStockSelection = async () => {
    const custom = stocksOn && stockMode === "CUSTOM" && stockPicks.size > 0;
    if (!custom) {
      if (selection.mode !== "ALL") await saveSelection({ mode: "ALL", instrumentKeys: [] });
      return;
    }
    const indexMarkets = new Set<string>(localSettings.preferredMarkets.filter((market) => market !== "STOCKS"));
    const indices = universe.filter((item) => item.kind === "INDEX" && indexMarkets.has(item.symbol)).map((item) => item.instrumentKey);
    await saveSelection({ mode: "CUSTOM", instrumentKeys: [...stockPicks, ...indices] });
  };

  const submit = async () => {
    setSelectionError(false);
    try {
      await update({
        traderType,
        riskLevel: risk,
        accountCapital: capital,
        preferredStrategies: STRATEGY_PREFERENCES_ENABLED ? selected : [],
        preferredMarkets: localSettings.preferredMarkets,
        minConfidence,
        maxRisk: WIRE_MAX_RISK[localSettings.maxRisk],
        notifications: localSettings.notifications,
      }).unwrap();
      try {
        await saveStockSelection();
      } catch (error) {
        setSelectionError(true);
        throw error;
      }
      await complete().unwrap();
      setDone(true);
    } catch {
      /* rendered below */
    }
  };

  const strong = dark ? "text-white" : "text-slate-950";
  const body = dark ? "text-slate-300" : "text-slate-600";
  const muted = dark ? "text-slate-400" : "text-slate-500";
  const cardSurface = dark
    ? "border-[#272c38] bg-[#171b24] shadow-[0_14px_30px_-16px_rgba(0,0,0,0.85)]"
    : "border-slate-200 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)]";
  const option = (active: boolean) =>
    active
      ? dark
        ? "border-[#2962ff] bg-blue-500/10 ring-1 ring-[#2962ff]/40"
        : "border-[#2962ff] bg-blue-50/70 ring-1 ring-[#2962ff]/20"
      : dark
        ? "border-[#272c38] bg-[#12151c] hover:border-[#3a4357]"
        : "border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-white";

  if (done) {
    return (
      <OnboardingShell>
        <section className={`mx-auto max-w-[600px] overflow-hidden rounded-[22px] border text-center ${cardSurface}`}>
          <div className="h-[3px] w-full bg-gradient-to-r from-emerald-500 via-teal-400 to-blue-500" aria-hidden />
          <div className="p-8 sm:p-10">
            <span className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-md">
              <Check size={30} strokeWidth={2.75} aria-hidden />
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.14em] ${
                dark ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300" : "border-emerald-300 bg-emerald-50 text-emerald-800"
              }`}
            >
              <Sparkles size={12} aria-hidden /> Setup complete
            </span>
            <h1 className={`m-0 mt-3 text-2xl font-extrabold tracking-tight ${strong}`}>You&apos;re all set!</h1>
            <p className={`mx-auto mt-2.5 max-w-md text-sm leading-relaxed ${body}`}>
              Your research workspace is ready. Explore the radar, live market analytics and paper trading - all tuned to your preferences.
            </p>
            <button
              type="button"
              onClick={() => navigate("/welcome-back")}
              className="mt-6 inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-[#2962ff] px-6 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-blue-700"
            >
              Go to Dashboard <ArrowRight size={16} aria-hidden />
            </button>
          </div>
        </section>
      </OnboardingShell>
    );
  }

  const saving = updateState.isLoading || completeState.isLoading || selectionSaving;
  const stepCount = STEPS.length;
  const badCapital = capital !== null && !validCapital(capital);
  const profile = TRADER_PROFILES.find((item) => item.value === traderType) ?? null;
  const riskTitle = RISK_OPTIONS.find((item) => item.value === risk)?.title ?? risk;
  const maxRiskTitle = MAX_RISK_OPTIONS.find((item) => item.value === localSettings.maxRisk)?.title ?? localSettings.maxRisk;
  const marketsLabel = localSettings.preferredMarkets.length
    ? MARKETS.filter((m) => localSettings.preferredMarkets.includes(m.value))
        .map((m) => (m.value === "STOCKS" && stockMode === "CUSTOM" && stockPicks.size ? `Stocks (${stockPicks.size} picked)` : m.title))
        .join(", ")
    : "All markets";
  const alertsOn = NOTIFICATIONS.filter((n) => localSettings.notifications[n.value]).length;

  return (
    <OnboardingShell wide>
      <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-[#272c38] dark:bg-[#171b24]">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div><p className={`m-0 text-[11px] font-extrabold uppercase tracking-[.14em] ${dark ? "text-blue-300" : "text-blue-700"}`}>Your setup · Step {activeStep} of {stepCount}</p><p className={`m-0 mt-1 text-sm font-bold ${strong}`}>A few quick choices make your workspace yours.</p></div>
          <span className={`text-xs font-semibold ${muted}`}>{Math.round(activeStep / stepCount * 100)}%</span>
        </div>
        <div className={`h-1.5 overflow-hidden rounded-full ${dark ? "bg-[#252b38]" : "bg-slate-100"}`}><div className="h-full rounded-full bg-gradient-to-r from-[#2962ff] to-emerald-400 transition-all" style={{ width: `${activeStep / stepCount * 100}%` }} /></div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">{STEPS.map((label, index) => <button key={label} type="button" onClick={() => setActiveStep(index + 1)} className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition ${activeStep === index + 1 ? "border-[#2962ff] bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300" : dark ? "border-[#272c38] text-slate-400" : "border-slate-200 text-slate-500"}`}>{index + 1}. {label}</button>)}</div>
      </div>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-3.5">
          {/* Intro */}
          <header className={`overflow-hidden rounded-2xl border ${cardSurface}`}>
            <div className="h-[3px] w-full bg-gradient-to-r from-[#2962ff] via-blue-500 to-emerald-500" aria-hidden />
            <div className="px-5 py-4">
              <h1 className={`m-0 text-lg font-extrabold tracking-tight sm:text-xl ${strong}`}>Personalise your workspace</h1>
              <p className={`m-0 mt-1 text-[13px] leading-relaxed ${body}`}>
                Tell us how you like to study the market and we&apos;ll tune the radar, charts and alerts to match. Nothing here is final - you
                can change it any time in Preferences.
              </p>
            </div>
          </header>

          {/* 1. Trading style */}
          <Section n={1} icon={Compass} title="Your trading style" hint="Sets your default chart timeframe and how setups are scored for you." dark={dark} activeStep={activeStep}>
            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
              {TRADER_PROFILES.map((item) => {
                const active = traderType === item.value;
                const Icon = TRADER_ICONS[item.value] ?? TrendingUp;
                return (
                  <button
                    type="button"
                    key={item.value}
                    aria-pressed={active}
                    onClick={() => setTraderType(item.value)}
                    title={item.description}
                    className={`relative flex cursor-pointer flex-col gap-2 rounded-xl border border-solid p-3 text-left transition-all ${option(active)}`}
                  >
                    <span className="flex w-full items-center justify-between">
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                          active ? "bg-[#2962ff] text-white" : dark ? "bg-[#1f2532] text-slate-300" : "bg-white text-slate-600 shadow-sm"
                        }`}
                      >
                        <Icon size={16} aria-hidden />
                      </span>
                      {active && <SelectedTick />}
                    </span>
                    <span>
                      <strong className={`block text-[13px] font-extrabold leading-tight ${strong}`}>{item.title}</strong>
                      <span className={`mt-0.5 block text-[11px] font-semibold ${dark ? "text-blue-300" : "text-blue-700"}`}>{item.horizon}</span>
                    </span>
                    <span className={`line-clamp-2 text-[11.5px] leading-snug ${muted}`}>{item.description}</span>
                  </button>
                );
              })}
            </div>
          </Section>

          {/* 2. Risk profile */}
          <Section n={2} icon={ShieldCheck} title="Risk profile" hint="Your default risk posture for position sizing and setup scoring." dark={dark} activeStep={activeStep}>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {RISK_OPTIONS.map(({ value, title, description, icon: Icon }) => {
                const active = risk === value;
                const tone = RISK_TONE[value];
                return (
                  <button
                    type="button"
                    key={value}
                    aria-pressed={active}
                    onClick={() => setRisk(value)}
                    className={`flex cursor-pointer flex-col gap-2.5 rounded-xl border border-solid p-3.5 text-left transition-all ${option(active)}`}
                  >
                    <span className="flex w-full items-center justify-between">
                      <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${dark ? tone.dark : tone.light}`}>
                        <Icon size={16} aria-hidden />
                      </span>
                      {active ? <SelectedTick /> : <RiskMeter level={value} dark={dark} />}
                    </span>
                    <span>
                      <strong className={`block text-[13px] font-extrabold ${strong}`}>{title}</strong>
                      <span className={`mt-0.5 block text-[11.5px] leading-snug ${muted}`}>{description}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </Section>

          {/* 3. Trading capital */}
          <Section n={stepOf("Capital")} icon={Wallet} title="How much money do you trade with?" hint="So we can tell you how many lots fit your account. You can skip this and add it later." dark={dark} activeStep={activeStep}>
            <CapitalField value={capital} onChange={setCapital} dark={dark} />
          </Section>

          {/* Optional preferred strategies (feature-flagged) */}
          {STRATEGY_PREFERENCES_ENABLED && (
            <Section n={stepOf("Strategies")} icon={Layers} title="Preferred strategies" hint="Select any option strategies that interest you." dark={dark} activeStep={activeStep}>
              {loadingStrategies ? (
                <div className={`py-6 text-center text-xs ${muted}`}>Loading available strategies…</div>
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
                        className={`flex cursor-pointer items-start gap-2.5 rounded-xl border border-solid p-3 text-left transition-all ${option(isSelected)}`}
                      >
                        <CheckBox checked={isSelected} dark={dark} />
                        <span className="min-w-0">
                          <strong className={`block text-xs font-extrabold ${strong}`}>{item.title}</strong>
                          <small className={`mt-0.5 block text-[11px] leading-snug ${muted}`}>{item.description}</small>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </Section>
          )}

          {/* Markets & filters */}
          <Section
            n={stepOf("Markets")}
            icon={Globe2}
            title="Markets & filters"
            hint="What the radar scans, and which setups it keeps out of your way."
            dark={dark}
            activeStep={activeStep}
          >
            <div className="flex flex-wrap items-center gap-2">
              {MARKETS.map(({ value, title, description }) => {
                const isSelected = localSettings.preferredMarkets.includes(value);
                return (
                  <button
                    type="button"
                    key={value}
                    aria-pressed={isSelected}
                    onClick={() => toggleMarket(value)}
                    title={description}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-solid px-3.5 py-1.5 text-xs font-bold transition-all ${
                      isSelected
                        ? "border-[#2962ff] bg-[#2962ff] text-white shadow-sm"
                        : dark
                          ? "border-[#2b3140] bg-[#12151c] text-slate-300 hover:border-[#3a4357] hover:text-white"
                          : "border-slate-300 bg-white text-slate-700 hover:border-slate-400"
                    }`}
                  >
                    {isSelected && <Check size={12} strokeWidth={3} aria-hidden />}
                    {title}
                  </button>
                );
              })}
            </div>
            <p className={`m-0 mt-2 text-[11.5px] ${muted}`}>
              {localSettings.preferredMarkets.length ? "Only the selected markets are scanned." : "None selected - every market is scanned."}
            </p>
            {stocksOn && (
              <StockPicker
                dark={dark}
                mode={stockMode}
                onModeChange={setStockMode}
                picked={stockPicks}
                onToggle={toggleStock}
                onClear={() => setPickedStocks(new Set())}
                stocks={stockList}
                loading={universeQuery.isLoading}
                error={universeQuery.isError}
                onRetry={() => void universeQuery.refetch()}
              />
            )}

            <div className={`mt-4 grid grid-cols-1 gap-4 border-0 border-t border-solid pt-4 md:grid-cols-2 ${dark ? "border-[#242a36]" : "border-slate-100"}`}>
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className={`m-0 text-[13px] font-extrabold ${strong}`}>Minimum model fit</h3>
                    <p className={`m-0 mt-0.5 text-[11.5px] ${muted}`}>Hide setups scored below this floor.</p>
                  </div>
                  <strong
                    className={`rounded-lg px-2.5 py-1 text-sm font-extrabold tabular-nums ${dark ? "bg-blue-500/15 text-blue-300" : "bg-blue-50 text-blue-800"}`}
                  >
                    {minConfidence}%
                  </strong>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={minConfidence}
                  aria-label="Minimum confidence"
                  onChange={(e) => setMinConfidence(Number(e.target.value))}
                  className="mt-3 w-full cursor-pointer accent-[#2962ff]"
                />
                <div className={`mt-1 flex justify-between text-[10.5px] font-semibold ${muted}`}>
                  <span>Show more</span>
                  <span>Stricter</span>
                </div>
              </div>

              <div>
                <h3 className={`m-0 text-[13px] font-extrabold ${strong}`}>Maximum risk</h3>
                <p className={`m-0 mt-0.5 text-[11.5px] ${muted}`}>Filter out structures riskier than this tier.</p>
                <div
                  role="group"
                  aria-label="Maximum risk"
                  className={`mt-3 grid grid-cols-3 gap-1 rounded-xl border p-1 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-slate-100/80"}`}
                >
                  {MAX_RISK_OPTIONS.map(({ value, title }) => {
                    const active = localSettings.maxRisk === value;
                    return (
                      <button
                        type="button"
                        key={value}
                        aria-pressed={active}
                        onClick={() => dispatch(maxRiskChanged(value))}
                        className={`cursor-pointer rounded-lg border-0 px-3 py-1.5 text-xs font-extrabold transition ${
                          active
                            ? "bg-[#2962ff] text-white shadow-sm"
                            : dark
                              ? "bg-transparent text-slate-400 hover:text-white"
                              : "bg-transparent text-slate-600 hover:text-slate-950"
                        }`}
                      >
                        {title}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </Section>

          {/* Alerts */}
          <Section
            n={stepOf("Alerts")}
            icon={Bell}
            title="Alerts"
            hint="Choose which events raise an alert in your workspace."
            dark={dark}
            activeStep={activeStep}
          >
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {NOTIFICATIONS.map(({ value, title, description, icon: Icon }) => {
                const checked = localSettings.notifications[value];
                return (
                  <button
                    type="button"
                    key={value}
                    role="switch"
                    aria-checked={checked}
                    onClick={() => dispatch(notificationToggled(value))}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border border-solid p-3 text-left transition-all ${
                      dark ? "border-[#272c38] bg-[#12151c] hover:border-[#3a4357]" : "border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-white"
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        checked ? (dark ? "bg-blue-500/15 text-blue-300" : "bg-blue-50 text-blue-700") : dark ? "bg-[#1f2532] text-slate-500" : "bg-white text-slate-400 shadow-sm"
                      }`}
                    >
                      <Icon size={16} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <strong className={`block text-[13px] font-extrabold ${strong}`}>{title}</strong>
                      <small className={`block text-[11.5px] leading-snug ${muted}`}>{description}</small>
                    </span>
                    <Switch on={checked} dark={dark} />
                  </button>
                );
              })}
            </div>
          </Section>
        </div>

        {/* Summary + save - sticky beside the form on wide screens, after it on small ones */}
        <aside className="lg:sticky lg:top-4">
          <div className={`overflow-hidden rounded-2xl border ${cardSurface}`}>
            <div className="px-5 pb-4 pt-5">
              <h2 className={`m-0 text-[11px] font-bold uppercase tracking-[0.14em] ${muted}`}>Your setup</h2>
              <dl className="m-0 mt-3 flex flex-col gap-2.5">
                <SummaryRow label="Trading style" value={profile ? `${profile.title}` : "Not chosen yet"} pending={!profile} dark={dark} />
                <SummaryRow label="Risk profile" value={riskTitle} dark={dark} />
                <SummaryRow label="Capital" value={capital === null ? "Not added" : capitalInWords(capital)} pending={capital === null} dark={dark} />
                <SummaryRow label="Markets" value={marketsLabel} dark={dark} />
                <SummaryRow label="Model fit floor" value={`${minConfidence}%`} dark={dark} />
                <SummaryRow label="Maximum risk" value={maxRiskTitle} dark={dark} />
                <SummaryRow label="Alerts" value={`${alertsOn} of ${NOTIFICATIONS.length} on`} dark={dark} />
              </dl>
            </div>

            <div className={`border-0 border-t border-solid px-5 pb-5 pt-4 ${dark ? "border-[#242a36] bg-[#12151c]" : "border-slate-100 bg-slate-50/70"}`}>
              {(updateState.isError || completeState.isError || selectionError) && (
                <p
                  role="alert"
                  className={`m-0 mb-3 rounded-lg border px-3 py-2 text-xs font-semibold ${
                    dark ? "border-rose-500/35 bg-rose-500/15 text-rose-300" : "border-rose-300 bg-rose-50 text-rose-800"
                  }`}
                >
                  We couldn&apos;t save your preferences. Nothing was lost - please try again.
                </p>
              )}
              <button
                type="button"
                disabled={loadingStrategies || strategiesError || saving || badCapital || (needsStockPick && activeStep === stepOf("Markets"))}
                onClick={() => activeStep < stepCount ? setActiveStep(activeStep + 1) : submit()}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-[#2962ff] px-6 py-3 text-sm font-extrabold text-white shadow-[0_10px_24px_-8px_rgba(41,98,255,0.6)] transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none"
              >
                {saving ? "Saving…" : activeStep < stepCount ? "Continue" : "Save & finish setup"}
                <ArrowRight size={16} aria-hidden />
              </button>
              {activeStep > 1 && <button type="button" onClick={() => setActiveStep(activeStep - 1)} className={`mt-2 w-full rounded-xl border bg-transparent px-5 py-2.5 text-xs font-bold ${dark ? "border-[#303849] text-slate-300" : "border-slate-200 text-slate-600"}`}>Back</button>}
              {needsStockPick ? (
                <p className={`m-0 mt-2.5 text-center text-[11px] font-semibold ${dark ? "text-amber-300" : "text-amber-700"}`}>
                  Pick at least one stock, or choose &ldquo;All stocks&rdquo;.
                </p>
              ) : (
                <p className={`m-0 mt-2.5 flex items-center justify-center gap-1.5 text-[11px] ${muted}`}>
                  <Pencil size={11} className="shrink-0" aria-hidden /> Change these any time in Preferences.
                </p>
              )}
            </div>
          </div>
        </aside>
      </div>
    </OnboardingShell>
  );
}

function Section({ n, icon: Icon, title, hint, dark, children, activeStep }: { n: number; icon: LucideIcon; title: string; hint: string; dark: boolean; children: ReactNode; activeStep: number }) {
  return (
    <section
      aria-labelledby={`pref-section-${n}`}
      hidden={n !== activeStep}
      className={`rounded-2xl border p-4 sm:p-5 ${
        dark ? "border-[#272c38] bg-[#171b24] shadow-[0_14px_30px_-16px_rgba(0,0,0,0.85)]" : "border-slate-200 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)]"
      }`}
    >
      <div className="mb-3.5 flex items-start gap-3">
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
            dark ? "bg-blue-500/15 text-blue-300" : "bg-blue-50 text-blue-700"
          }`}
          aria-hidden
        >
          {n}
        </span>
        <div className="min-w-0">
          <h2 id={`pref-section-${n}`} className={`m-0 flex items-center gap-1.5 text-[15px] font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
            {title}
            <Icon size={14} className={dark ? "text-slate-500" : "text-slate-400"} aria-hidden />
          </h2>
          <p className={`m-0 mt-0.5 text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}>{hint}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function SelectedTick() {
  return (
    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2962ff] text-white">
      <Check size={12} strokeWidth={3} aria-hidden />
    </span>
  );
}

function RiskMeter({ level, dark }: { level: RiskLevel; dark: boolean }) {
  const filled = RISK_BARS[level];
  return (
    <span className="flex items-end gap-0.5" aria-hidden>
      {[1, 2, 3].map((bar) => (
        <span
          key={bar}
          className={`w-1.5 rounded-sm ${bar <= filled ? RISK_TONE[level].bar : dark ? "bg-[#2b3140]" : "bg-slate-200"}`}
          style={{ height: `${6 + bar * 3}px` }}
        />
      ))}
    </span>
  );
}

function CheckBox({ checked, dark }: { checked: boolean; dark: boolean }) {
  return (
    <span
      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
        checked ? "border-[#2962ff] bg-[#2962ff] text-white" : dark ? "border-slate-600 bg-[#171b24]" : "border-slate-400 bg-white"
      }`}
    >
      {checked && <Check size={11} strokeWidth={3} aria-hidden />}
    </span>
  );
}

function Switch({ on, dark }: { on: boolean; dark: boolean }) {
  return (
    <span
      aria-hidden
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${on ? "bg-[#2962ff]" : dark ? "bg-[#2b3140]" : "bg-slate-300"}`}
    >
      <span className={`absolute h-4 w-4 rounded-full bg-white shadow transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
    </span>
  );
}

function SummaryRow({ label, value, pending = false, dark }: { label: string; value: string; pending?: boolean; dark: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className={`shrink-0 text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}>{label}</dt>
      <dd
        className={`m-0 min-w-0 truncate text-right text-[13px] font-bold ${
          pending ? (dark ? "text-amber-300" : "text-amber-700") : dark ? "text-white" : "text-slate-950"
        }`}
        title={value}
      >
        {value}
      </dd>
    </div>
  );
}
