import { FUTURES_RISK_PER_TRADE_PCT, riskBudgets, validRiskPercent } from "../features/settings/riskBudget";
import { useEffect, useId, useState, type ReactNode } from "react";
import {
  Activity,
  ArrowRight,
  Bell,
  BookOpen,
  Check,
  ChevronDown,
  Clock,
  Compass,
  Gauge,
  LayoutGrid,
  Layers,
  Radio,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Target,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { TradeAlertSettings } from "../components/TradeAlertSettings";
import { SignInPinForm } from "../components/PinSettingsDialog";
import { useGetPinStatusQuery } from "../api/authApi";
import { localSettingsFrom } from "../features/settings/useServerSettingsSync";
import { RADAR_STOCKS_ANCHOR, RadarStocksSettings } from "../features/radar/StockSelector";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { useGetPreferencesQuery, useUpdatePreferencesMutation } from "../api/opportunityApi";
import { useGetTimeframeProfilesQuery } from "../api/radarApi";
import type { PreferredMarket, RiskLevel, StrategyType, TraderType } from "../api/types";
import { TRADER_PROFILES } from "../utils/traderProfiles";
import { timeframeFor } from "../utils/timeframes";
import { STRATEGIES as CHART_STRATEGIES } from "../utils/strategies";
import { MARKETS, NOTIFICATIONS, RISK_OPTIONS, STRATEGIES, STRATEGY_PREFERENCES_ENABLED } from "../features/settings/preferenceOptions";
import {
  maxRiskChanged,
  minConfidenceChanged,
  notificationToggled,
  preferredMarketsChanged,
  settingsLoaded,
  type NotificationPrefs,
} from "../features/settings/localSettingsSlice";
import { useAppTheme } from "../features/theme/ThemeProvider";

interface PreferenceSnapshot {
  traderType: TraderType | null;
  riskLevel: RiskLevel;
  strategies: StrategyType[];
  preferredMarkets: PreferredMarket[];
  minConfidence: number;
  maxRisk: "LOW" | "MODERATE" | "HIGH";
  accountCapital: string;
  maxRiskPerTradePercent: string;
  notifications: NotificationPrefs;
}

type ConfigTab = "profile" | "radar" | "alerts" | "security" | "all";

function SectionCard({
  id,
  icon: Icon,
  iconTone,
  eyebrow,
  title,
  description,
  dark,
  accentLine = false,
  rightSlot,
  children,
}: {
  id?: string;
  icon: LucideIcon;
  iconTone: string;
  eyebrow: string;
  title: string;
  description: string;
  dark: boolean;
  accentLine?: boolean;
  rightSlot?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className={`preferences-section-card scroll-mt-14 overflow-hidden rounded-[20px] border transition-colors ${
        dark ? "border-[#272c38]/90 bg-[#171b24] shadow-lg shadow-black/25" : "border-slate-300/80 bg-white shadow-sm"
      }`}
    >
      {accentLine && <div className="h-[2px] w-full bg-gradient-to-r from-blue-500/70 via-blue-500/45 to-emerald-500/60" aria-hidden />}
      <div
        className={`preferences-section-header flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5 ${
          dark ? "border-[#272c38]/90 bg-[#141820]" : "border-slate-200/85 bg-slate-50/80"
        }`}
      >
        <div className="preferences-section-header-copy flex min-w-0 items-start gap-3">
          <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${iconTone}`}>
            <Icon size={15} aria-hidden />
          </span>
          <div className="min-w-0">
            <span className={`block text-[10px] font-extrabold uppercase tracking-[0.14em] ${dark ? "text-slate-400" : "text-slate-500"}`}>
              {eyebrow}
            </span>
            <h2 className={`preferences-section-title m-0 mt-0.5 text-sm font-extrabold tracking-tight ${dark ? "text-white" : "text-slate-900"}`}>{title}</h2>
            <p className={`m-0 mt-0.5 text-[11.5px] leading-snug ${dark ? "text-slate-400" : "text-slate-500"}`}>{description}</p>
          </div>
        </div>
        {rightSlot}
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}

/** Semicircle Risk Posture & Readiness Speedometer (matches RadarPage & LockedTradesPage sticky rail). */
function RiskPostureGauge({
  riskLevel,
  maxRisk,
  minFit,
  riskBudget,
  dark,
}: {
  riskLevel: RiskLevel;
  maxRisk: "LOW" | "MODERATE" | "HIGH";
  minFit: number;
  riskBudget: number | null;
  dark: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const angleDeg = riskLevel === "CONSERVATIVE" ? -52 : riskLevel === "MODERATE" ? 0 : 52;
  const labelText = riskLevel === "CONSERVATIVE" ? "Conservative" : riskLevel === "MODERATE" ? "Moderate" : "Aggressive";
  const toneClass =
    riskLevel === "CONSERVATIVE"
      ? dark
        ? "text-emerald-400"
        : "text-emerald-700"
      : riskLevel === "MODERATE"
        ? dark
          ? "text-blue-400"
          : "text-blue-700"
        : dark
          ? "text-amber-400"
          : "text-amber-700";

  return (
    <div
      className={`overflow-hidden rounded-2xl border p-4 ${
        dark ? "border-[#272c38]/90 bg-[#171b24] shadow-lg shadow-black/25" : "border-slate-300/80 bg-white shadow-sm"
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className={`inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] ${dark ? "text-blue-400" : "text-blue-600"}`}>
          <Gauge size={12} aria-hidden /> Risk &amp; Filter Posture
        </span>
        <span className={`text-[10.5px] font-bold uppercase tracking-wider ${toneClass}`}>{labelText}</span>
      </div>

      <div className={`rounded-xl border px-3 py-2.5 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200/80 bg-slate-50/85"}`}>
        <svg viewBox="0 0 220 112" className="mx-auto block w-full max-w-[200px] overflow-visible" aria-hidden>
          <defs>
            <linearGradient id={`${uid}-risk`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10b981" />
              <stop offset="50%" stopColor="#2962ff" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>
          <path d="M 28 94 A 82 82 0 0 1 192 94" fill="none" stroke={dark ? "#1e293b" : "#e2e8f0"} strokeWidth="11" strokeLinecap="round" />
          <path d="M 28 94 A 82 82 0 0 1 192 94" fill="none" stroke={`url(#${uid}-risk)`} strokeWidth="11" strokeLinecap="round" opacity="0.92" />
          <text x="26" y="108" fontSize="8.5" fontWeight="700" fill={dark ? "#34d399" : "#059669"} textAnchor="middle">
            Guard
          </text>
          <text x="110" y="9" fontSize="8.5" fontWeight="700" fill={dark ? "#3b82f6" : "#0284c7"} textAnchor="middle">
            Balanced
          </text>
          <text x="194" y="108" fontSize="8.5" fontWeight="700" fill={dark ? "#fbbf24" : "#d97706"} textAnchor="middle">
            Active
          </text>
          <g transform={`translate(110 94) rotate(${angleDeg})`}>
            <line x1="0" y1="0" x2="0" y2="-62" stroke={dark ? "#f8fafc" : "#0f172a"} strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="0" cy="-62" r="3" fill={dark ? "#3b82f6" : "#4f46e5"} />
          </g>
          <circle cx="110" cy="94" r="6" fill={dark ? "#0f172a" : "#ffffff"} stroke={dark ? "#f8fafc" : "#0f172a"} strokeWidth="2" />
        </svg>

        <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
          <div className={`rounded-lg border px-1.5 py-1.5 ${dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-200 bg-white"}`}>
            <span className={`block text-[9px] font-bold uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>Max Risk</span>
            <strong className={`text-[11px] font-extrabold ${dark ? "text-slate-100" : "text-slate-900"}`}>
              {maxRisk === "LOW" ? "Low" : maxRisk === "HIGH" ? "High" : "Mod"}
            </strong>
          </div>
          <div className={`rounded-lg border px-1.5 py-1.5 ${dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-200 bg-white"}`}>
            <span className={`block text-[9px] font-bold uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>Min Fit</span>
            <strong className={`text-[11px] font-extrabold tabular-nums ${dark ? "text-blue-400" : "text-blue-700"}`}>{minFit}/100</strong>
          </div>
          <div className={`rounded-lg border px-1.5 py-1.5 ${dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-200 bg-white"}`}>
            <span className={`block text-[9px] font-bold uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>Budget</span>
            <strong className={`text-[11px] font-extrabold tabular-nums ${dark ? "text-emerald-300" : "text-emerald-700"}`}>
              {riskBudget !== null ? `₹${riskBudget.toLocaleString("en-IN")}` : "Default"}
            </strong>
          </div>
        </div>
      </div>
    </div>
  );
}

const RISK_ACCENT: Record<RiskLevel, { border: string; iconBox: string; tag: string }> = {
  CONSERVATIVE: {
    border: "border-emerald-400/80 bg-emerald-50/70 shadow-sm dark:border-emerald-400/70 dark:bg-emerald-500/10",
    iconBox: "border-emerald-300 bg-emerald-100 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300",
    tag: "Capital preservation",
  },
  MODERATE: {
    border: "border-blue-400/80 bg-blue-50/70 shadow-sm dark:border-blue-400/70 dark:bg-blue-500/10",
    iconBox: "border-blue-300 bg-blue-100 text-blue-800 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-400",
    tag: "Balanced risk",
  },
  AGGRESSIVE: {
    border: "border-amber-400/80 bg-amber-50/70 shadow-sm dark:border-amber-400/70 dark:bg-amber-500/10",
    iconBox: "border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300",
    tag: "Higher conviction",
  },
};

export function PreferencesPage() {
  const { dark } = useAppTheme();
  const { hash } = useLocation();
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  const localSettings = useAppSelector((state) => state.localSettings);
  const { data, isLoading, isError: preferencesFailedToLoad } = useGetPreferencesQuery();
  const { data: pinStatus } = useGetPinStatusQuery();
  const { data: timeframeProfiles } = useGetTimeframeProfilesQuery();
  const [updatePreferences, updateState] = useUpdatePreferencesMutation();

  const [activeTab, setActiveTab] = useState<ConfigTab>(() =>
    hash === `#${RADAR_STOCKS_ANCHOR}` ? "radar" : hash === "#security" || hash === "#pin" ? "security" : "profile"
  );
  const [traderType, setTraderType] = useState<TraderType | null>(null);
  const [riskLevel, setRiskLevel] = useState<RiskLevel>("MODERATE");
  const [strategies, setStrategies] = useState<StrategyType[]>([]);
  const [accountCapital, setAccountCapital] = useState<string>("");
  const [riskPercent, setRiskPercent] = useState<string>("1");
  const [initial, setInitial] = useState<PreferenceSnapshot>({
    traderType: null,
    riskLevel: "MODERATE",
    strategies: [],
    preferredMarkets: localSettings.preferredMarkets,
    minConfidence: localSettings.minConfidence,
    maxRisk: localSettings.maxRisk,
    accountCapital: "",
    maxRiskPerTradePercent: "1",
    notifications: localSettings.notifications,
  });
  const [saved, setSaved] = useState(false);

  // Switch automatically to the Radar tab if user navigates to #radar-stocks.
  useEffect(() => {
    if (hash === `#${RADAR_STOCKS_ANCHOR}`) {
      setActiveTab("radar");
    } else if (hash === "#security" || hash === "#pin") {
      setActiveTab("security");
    }
  }, [hash]);

  useEffect(() => {
    if (data) {
      const cap = data.accountCapital ? String(data.accountCapital) : "";
      setTraderType(data.traderType ?? null);
      setRiskLevel(data.riskLevel);
      setStrategies(STRATEGY_PREFERENCES_ENABLED ? data.preferredStrategies : []);
      setAccountCapital(cap);
      const pct = String(data.maxRiskPerTradePercent ?? 1);
      setRiskPercent(pct);
      const uiMaxRisk = localSettingsFrom(data).maxRisk;
      dispatch(settingsLoaded(localSettingsFrom(data)));
      setInitial({
        traderType: data.traderType ?? null,
        riskLevel: data.riskLevel,
        strategies: STRATEGY_PREFERENCES_ENABLED ? data.preferredStrategies : [],
        preferredMarkets: data.preferredMarkets,
        minConfidence: data.minConfidence,
        maxRisk: uiMaxRisk,
        accountCapital: cap,
        maxRiskPerTradePercent: pct,
        notifications: data.notifications,
      });
    }
  }, [data, dispatch]);

  const isDirty =
    traderType !== initial.traderType ||
    riskLevel !== initial.riskLevel ||
    [...strategies].sort().join() !== [...initial.strategies].sort().join() ||
    [...localSettings.preferredMarkets].sort().join() !== [...initial.preferredMarkets].sort().join() ||
    localSettings.minConfidence !== initial.minConfidence ||
    localSettings.maxRisk !== initial.maxRisk ||
    accountCapital.trim() !== initial.accountCapital ||
    riskPercent.trim() !== initial.maxRiskPerTradePercent ||
    JSON.stringify(localSettings.notifications) !== JSON.stringify(initial.notifications);

  const toggleStrategy = (strategy: StrategyType) => {
    setSaved(false);
    setStrategies((current) =>
      current.includes(strategy) ? current.filter((item) => item !== strategy) : [...current, strategy]
    );
  };

  const toggleMarket = (market: PreferredMarket) => {
    const next = localSettings.preferredMarkets.includes(market)
      ? localSettings.preferredMarkets.filter((m) => m !== market)
      : [...localSettings.preferredMarkets, market];
    dispatch(preferredMarketsChanged(next));
  };

  const parsedCapital = accountCapital.trim() === "" ? null : Number(accountCapital.replace(/,/g, ""));
  const validCapital = parsedCapital === null || (Number.isFinite(parsedCapital) && parsedCapital > 0);
  const parsedRiskPercent = Number(riskPercent);
  const riskPercentOk = validRiskPercent(parsedRiskPercent);
  // The same budgets the server sizes trades with - so this page never shows a number the Radar doesn't use.
  const budgets = riskBudgets(validCapital ? parsedCapital : null, parsedRiskPercent, riskLevel, data?.perTradeLossCaps);

  const save = async () => {
    if (!validCapital || !riskPercentOk) return;
    try {
      await updatePreferences({
        traderType,
        riskLevel,
        preferredStrategies: strategies,
        preferredMarkets: localSettings.preferredMarkets,
        minConfidence: localSettings.minConfidence,
        maxRisk: localSettings.maxRisk === "LOW" ? "CONSERVATIVE" : localSettings.maxRisk === "HIGH" ? "AGGRESSIVE" : "MODERATE",
        accountCapital: parsedCapital,
        maxRiskPerTradePercent: parsedRiskPercent,
        notifications: localSettings.notifications,
      }).unwrap();
      const savedCap = parsedCapital ? String(parsedCapital) : "";
      setAccountCapital(savedCap);
      setInitial({
        traderType,
        riskLevel,
        strategies,
        preferredMarkets: localSettings.preferredMarkets,
        minConfidence: localSettings.minConfidence,
        maxRisk: localSettings.maxRisk,
        accountCapital: savedCap,
        maxRiskPerTradePercent: riskPercent.trim(),
        notifications: localSettings.notifications,
      });
      setSaved(true);
    } catch {
      /* Error state is rendered below. */
    }
  };

  const todayIst = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Kolkata",
  })
    .format(new Date())
    .toUpperCase();

  const selectedProfile = TRADER_PROFILES.find((p) => p.value === traderType) ?? null;
  const selectedProfileFrames = timeframeProfiles?.find((item) => item.traderType === traderType);
  const enabledNotifCount = Object.values(localSettings.notifications).filter(Boolean).length;
  const riskBudget = budgets.options;

  const showProfile = activeTab === "profile" || activeTab === "all";
  const showRadar = activeTab === "radar" || activeTab === "all";
  const showAlerts = activeTab === "alerts" || activeTab === "all";
  const showSecurity = activeTab === "security" || activeTab === "all";

  return (
    <div
      data-dashboard-themed="true"
      className={`preferences-page min-h-[calc(100vh-40px)] flex flex-col justify-between transition-colors ${
        dark ? "bg-[#0f1115] text-slate-100" : "bg-[#eaeff7] text-slate-900"
      }`}
    >
      <div>
        {/* Zone 0: Full-Bleed Telemetry Status Bar */}
        <div
          className={`border-b px-4 py-2 text-[0.65rem] font-medium sm:px-6 ${
            dark ? "border-[#272c38]/80 bg-[#141820] text-slate-400" : "border-slate-200/90 bg-white text-slate-500"
          }`}
        >
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <span className={`inline-flex items-center gap-1.5 font-bold uppercase tracking-wider ${dark ? "text-blue-400" : "text-blue-600"}`}>
                <Radio size={11} className="animate-pulse" aria-hidden />
                System Configurations &amp; Trading Profile
              </span>
              <span className={dark ? "text-slate-700" : "text-slate-300"} aria-hidden>
                |
              </span>
              <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-[0.12em]">
                <Clock size={11} className={dark ? "text-blue-400" : "text-blue-600"} aria-hidden />
                {todayIst}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.6rem] font-extrabold uppercase tracking-wider ${
                  isDirty
                    ? dark
                      ? "border-amber-400/35 bg-amber-400/15 text-amber-300"
                      : "border-amber-200 bg-amber-50 text-amber-700"
                    : dark
                      ? "border-emerald-400/35 bg-emerald-400/15 text-emerald-300"
                      : "border-emerald-200 bg-emerald-50 text-emerald-700"
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${isDirty ? "bg-amber-400" : "bg-emerald-400"}`} aria-hidden />
                {isDirty ? "Unsaved edits" : "Profile synced"}
              </span>
            </div>
          </div>
        </div>

        {/* Main Workspace Container matching Dashboard & Radar */}
        <div className="page preferences-page-content relative flex flex-col gap-5 pt-4 pb-10">
          {/* Ambient Radial Glow */}
          <div
            className={`pointer-events-none absolute -inset-x-6 -top-4 h-[360px] ${
              dark
                ? "bg-transparent"
                : "bg-transparent"
            }`}
            aria-hidden
          />

          {/* Zone 1: Command Header */}
          <header className="preferences-command-header relative z-10 flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0 max-w-2xl">
              <div className={`inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] ${dark ? "text-blue-400" : "text-blue-600"}`}>
                <SlidersHorizontal size={12} aria-hidden />
                Configurations · Personalization
              </div>
              <h1 className={`m-0 mt-1 text-xl font-extrabold tracking-tight sm:text-[1.75rem] ${dark ? "text-white" : "text-slate-950"}`}>
                Settings
              </h1>
              <p className={`m-0 mt-1 text-xs leading-relaxed sm:text-[0.82rem] ${dark ? "text-slate-400" : "text-slate-600"}`}>
                Configure how TradeBuddy scans, sizes lots, filters risks, and alerts you across every device.
              </p>
            </div>

            <div className="preferences-command-actions flex flex-wrap items-center gap-2.5">
              <div
                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 ${
                  dark ? "border-[#272c38]/90 bg-[#171b24]" : "border-slate-200 bg-white shadow-sm"
                }`}
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-blue-600 text-xs font-extrabold text-white">
                  {(user?.name || user?.email || "T").charAt(0).toUpperCase()}
                </span>
                <div className="leading-tight">
                  <strong className={`block text-xs font-bold ${dark ? "text-slate-100" : "text-slate-900"}`}>
                    {user?.name || "Your profile"}
                  </strong>
                  <span className={`block text-[10.5px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                    {user?.email || "Personal workspace"}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab((prev) => (prev === "all" ? "profile" : "all"))}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                  activeTab === "all"
                    ? dark
                      ? "border-blue-500/45 bg-blue-500/15 text-blue-400"
                      : "border-blue-300 bg-blue-50 text-blue-700"
                    : dark
                      ? "border-[#272c38] bg-[#171b24] text-slate-300 hover:border-[#363d4d] hover:text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <LayoutGrid size={13} aria-hidden />
                {activeTab === "all" ? "Compact tabs" : "View all"}
              </button>

              <Link
                to="/radar"
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                  dark
                    ? "border-[#272c38] bg-[#171b24] text-slate-300 hover:border-[#363d4d] hover:text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Compass size={13} aria-hidden />
                Open Radar
              </Link>
            </div>
          </header>

          {/* Zone 1B: Radar-Style Tactile Workspace Mode Switcher (replaces tedious 5-screen scroll!) */}
          <div className="preferences-section-tabs relative z-10 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4" role="tablist" aria-label="Configuration sections">
            {[
              {
                key: "profile" as const,
                icon: Sparkles,
                title: "Trading Profile & Capital",
                subtitle: `${selectedProfile?.title ?? "Unset"} · ${RISK_OPTIONS.find((r) => r.value === riskLevel)?.title ?? riskLevel}`,
                detail: parsedCapital && validCapital ? `₹${parsedCapital.toLocaleString("en-IN")} capital` : "Default lot sizing",
                tone: "cyan",
              },
              {
                key: "radar" as const,
                icon: Target,
                title: "Radar Universe & Filters",
                subtitle: `${localSettings.preferredMarkets.length === 0 ? "All markets" : localSettings.preferredMarkets.join(", ")} · Fit ≥ ${localSettings.minConfidence}`,
                detail: `Max risk: ${localSettings.maxRisk === "LOW" ? "Low" : localSettings.maxRisk === "HIGH" ? "High" : "Moderate"}`,
                tone: "emerald",
              },
              {
                key: "alerts" as const,
                icon: Bell,
                title: "Notifications & Trade Alerts",
                subtitle: `${enabledNotifCount} of 4 opportunity alerts active`,
                detail: "Sound, Telegram, Webhook & thresholds",
                tone: "indigo",
              },
              {
                key: "security" as const,
                icon: ShieldCheck,
                title: "Security & Sign-in PIN",
                subtitle: pinStatus ? (pinStatus.pinSet ? "4-digit PIN active" : "Sign-in PIN not set") : "4-digit login PIN",
                detail: "Set or update your quick verification PIN",
                tone: "emerald",
              },
            ].map((item) => {
              const Icon = item.icon;
              const selected = activeTab === item.key;
              const activeBorder =
                item.tone === "cyan"
                  ? "border-blue-400 bg-blue-50 shadow-sm dark:border-blue-400/75 dark:bg-blue-500/15"
                  : item.tone === "emerald"
                    ? "border-emerald-400 bg-emerald-50 shadow-sm dark:border-emerald-400/75 dark:bg-emerald-500/15"
                    : "border-blue-400 bg-blue-50 shadow-sm dark:border-blue-400/75 dark:bg-blue-500/15";
              const iconTone =
                item.tone === "cyan"
                  ? "bg-blue-100 text-blue-700 ring-blue-300 dark:bg-blue-500/20 dark:text-blue-400 dark:ring-blue-400/35"
                  : item.tone === "emerald"
                    ? "bg-emerald-100 text-emerald-700 ring-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:ring-emerald-400/35"
                    : "bg-blue-100 text-blue-700 ring-blue-300 dark:bg-blue-500/20 dark:text-blue-300 dark:ring-blue-400/35";
              return (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(item.key)}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-all ${
                    selected
                      ? dark
                        ? activeBorder
                        : "border-blue-600 bg-blue-50/90 shadow-sm"
                      : dark
                        ? "border-[#272c38]/90 bg-[#171b24] hover:border-[#363d4d]"
                        : "border-slate-300/80 bg-white hover:border-slate-400"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ${
                        dark
                          ? iconTone
                          : selected
                            ? "bg-blue-600 text-white ring-blue-600"
                            : "bg-slate-100 text-slate-600 ring-slate-200"
                      }`}
                    >
                      <Icon size={17} aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <strong className={`block truncate text-sm font-extrabold ${dark ? "text-white" : "text-slate-900"}`}>{item.title}</strong>
                      <span className={`block truncate text-[11.5px] font-medium ${dark ? "text-slate-300" : "text-slate-600"}`}>
                        {item.subtitle}
                      </span>
                      <span className={`block truncate text-[10.5px] ${dark ? "text-slate-400" : "text-slate-500"}`}>{item.detail}</span>
                    </div>
                  </div>
                  <ArrowRight
                    size={15}
                    className={`shrink-0 transition-transform ${
                      selected
                        ? dark
                          ? "translate-x-0.5 text-blue-400"
                          : "translate-x-0.5 text-blue-600"
                        : dark
                          ? "text-slate-600"
                          : "text-slate-400"
                    }`}
                    aria-hidden
                  />
                </button>
              );
            })}
          </div>

          {preferencesFailedToLoad && (
            <div
              className={`relative z-10 rounded-xl border px-4 py-2.5 text-xs ${
                dark ? "border-amber-500/35 bg-amber-500/10 text-amber-300" : "border-amber-200 bg-amber-50 text-amber-800"
              }`}
            >
              Couldn't load your previously saved preferences — showing defaults below. Changing anything will still save normally.
            </div>
          )}

          {/* Zone 2: 2-Column Workspace + Compact 340px Sticky Intelligence Rail */}
          <div className="preferences-workspace relative z-10 grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
            {/* Left Primary Cockpit */}
            <div className="flex min-w-0 flex-col gap-5">
              {/* TAB 1: TRADING PROFILE & CAPITAL */}
              <div className={`preferences-profile-content ${showProfile ? "flex flex-col gap-5" : "hidden"}`}>
                <SectionCard
                  id="sec-profile"
                  icon={Sparkles}
                  iconTone={dark ? "border-blue-500/30 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-600"}
                  eyebrow="Trader type"
                  title="What kind of investor are you?"
                  description="Sets the timeframes your recommendation reads, your default chart interval, and Radar setup horizons."
                  dark={dark}
                  accentLine
                >
                  <div className="preferences-trader-grid grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    {TRADER_PROFILES.map((profile) => {
                      const selected = traderType === profile.value;
                      const frames = timeframeProfiles?.find((item) => item.traderType === profile.value);
                      const strategyLabel = CHART_STRATEGIES.find((s) => s.id === (frames?.entryStrategy ?? profile.strategy))?.label;
                      return (
                        <button
                          key={profile.value}
                          type="button"
                          disabled={isLoading}
                          aria-pressed={selected}
                          onClick={() => {
                            setTraderType(profile.value);
                            setSaved(false);
                          }}
                          className={`relative flex cursor-pointer flex-col overflow-hidden rounded-xl border p-3.5 text-left transition-all ${
                            selected
                              ? dark
                                ? "border-blue-400/75 bg-blue-500/10 shadow-sm"
                                : "border-blue-600 bg-blue-50/85 shadow-sm"
                              : dark
                                ? "border-[#272c38]/90 bg-[#12151c] hover:border-[#363d4d]"
                                : "border-slate-200 bg-slate-50/70 hover:border-slate-300"
                          }`}
                        >
                          {selected && <span className={`absolute inset-x-0 top-0 h-[2px] ${dark ? "bg-blue-400" : "bg-blue-600"}`} aria-hidden />}
                          <div className="mb-1.5 flex items-start justify-between gap-2">
                            <strong className={`text-sm font-bold leading-snug ${dark ? "text-white" : "text-slate-900"}`}>
                              {profile.title}
                            </strong>
                            {selected && (
                              <span
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                                  dark ? "bg-blue-400 text-slate-950" : "bg-blue-600 text-white"
                                }`}
                              >
                                <Check size={12} />
                              </span>
                            )}
                          </div>
                          <span className={`mb-1.5 inline-block text-[11px] font-bold ${dark ? "text-blue-400" : "text-blue-600"}`}>
                            {profile.horizon}
                          </span>
                          <span className={`flex-1 text-[11.5px] leading-relaxed ${dark ? "text-slate-400" : "text-slate-600"}`}>
                            {profile.description}
                          </span>
                          <span
                            className={`mt-2.5 rounded-lg border px-2 py-1 text-[10px] font-semibold ${
                              dark ? "border-[#272c38] bg-[#171b24] text-slate-300" : "border-slate-200 bg-white text-slate-500"
                            }`}
                          >
                            {frames
                              ? `Trend ${frames.labels.primary} · confirm ${frames.labels.confirmation} · entry ${frames.labels.entry} (${strategyLabel})`
                              : `Chart ${timeframeFor(profile.interval)?.label} · ${strategyLabel} signals`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </SectionCard>

                <SectionCard
                  id="sec-risk"
                  icon={ShieldCheck}
                  iconTone={dark ? "border-amber-500/30 bg-amber-500/15 text-amber-400" : "border-amber-200 bg-amber-50 text-amber-600"}
                  eyebrow="Risk profile"
                  title="What is your risk level?"
                  description="Choose the level that best reflects your trading style."
                  dark={dark}
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {RISK_OPTIONS.map(({ value, title, description, icon: Icon }) => {
                      const selected = riskLevel === value;
                      const themeTone = RISK_ACCENT[value];
                      return (
                        <button
                          key={value}
                          type="button"
                          disabled={isLoading}
                          aria-pressed={selected}
                          onClick={() => {
                            setRiskLevel(value);
                            setSaved(false);
                          }}
                          className={`relative flex cursor-pointer flex-col rounded-xl border p-3.5 text-left transition-all ${
                            selected
                              ? dark
                                ? themeTone.border
                                : "border-blue-600 bg-blue-50/85 shadow-sm"
                              : dark
                                ? "border-[#272c38]/90 bg-[#12151c] hover:border-[#363d4d]"
                                : "border-slate-200 bg-slate-50/70 hover:border-slate-300"
                          }`}
                        >
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <span
                              className={`flex h-7 w-7 items-center justify-center rounded-lg border ${
                                selected && dark
                                  ? themeTone.iconBox
                                  : dark
                                    ? "border-[#272c38] bg-[#171b24] text-slate-400"
                                    : "border-slate-200 bg-white text-slate-600"
                              }`}
                            >
                              <Icon size={15} aria-hidden />
                            </span>
                            {selected && (
                              <span
                                className={`flex h-5 w-5 items-center justify-center rounded-full ${
                                  dark ? "bg-slate-100 text-slate-950" : "bg-blue-600 text-white"
                                }`}
                              >
                                <Check size={12} />
                              </span>
                            )}
                          </div>
                          <strong className={`block text-sm font-bold ${dark ? "text-white" : "text-slate-900"}`}>{title}</strong>
                          <span className={`mt-1 text-[11.5px] leading-snug ${dark ? "text-slate-400" : "text-slate-600"}`}>{description}</span>
                        </button>
                      );
                    })}
                  </div>
                </SectionCard>

                <SectionCard
                  id="sec-capital"
                  icon={Wallet}
                  iconTone={dark ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-400" : "border-emerald-200 bg-emerald-50 text-emerald-600"}
                  eyebrow="Position sizing"
                  title="Trading capital (₹)"
                  description="Sizes every trade so one position can't lose more than your per-trade budget. Set your real capital - a higher figure only lets bigger trades through."
                  dark={dark}
                  rightSlot={
                    riskBudget !== null ? (
                      <span className={`rounded-full border px-3 py-1 text-xs font-extrabold tabular-nums ${dark ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300" : "border-emerald-200 bg-emerald-50 text-emerald-700"}`}>
                        ₹{riskBudget.toLocaleString("en-IN")} / trade
                      </span>
                    ) : undefined
                  }
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <div
                        className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 ${
                          dark ? "border-[#363d4d] bg-[#12151c]" : "border-slate-300 bg-white"
                        }`}
                      >
                        <span className={`text-sm font-bold ${dark ? "text-emerald-400" : "text-slate-500"}`}>₹</span>
                        <input
                          aria-label="Trading capital"
                          type="number"
                          min={1000}
                          step={10000}
                          placeholder="e.g. 500000"
                          value={accountCapital}
                          onChange={(e) => {
                            setAccountCapital(e.target.value);
                            setSaved(false);
                          }}
                          className={`w-40 border-0 bg-transparent text-sm font-bold tabular-nums outline-none ${
                            dark ? "text-white placeholder:text-slate-500" : "text-slate-900 placeholder:text-slate-400"
                          }`}
                        />
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: "₹5L", value: "500000" },
                          { label: "₹10L", value: "1000000" },
                          { label: "₹25L", value: "2500000" },
                          { label: "₹50L", value: "5000000" },
                          { label: "₹1 Cr", value: "10000000" },
                        ].map((preset) => (
                          <button
                            key={preset.value}
                            type="button"
                            onClick={() => {
                              setAccountCapital(preset.value);
                              setSaved(false);
                            }}
                            className={`cursor-pointer rounded-lg border px-3 py-2 text-xs font-bold transition-colors ${
                              accountCapital === preset.value
                                ? dark
                                  ? "border-blue-400/70 bg-blue-500/15 text-blue-400"
                                  : "border-blue-600 bg-blue-50 text-blue-700"
                                : dark
                                  ? "border-[#272c38] bg-[#12151c] text-slate-300 hover:border-[#363d4d]"
                                  : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300"
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                        {accountCapital && (
                          <button
                            type="button"
                            onClick={() => {
                              setAccountCapital("");
                              setSaved(false);
                            }}
                            className={`cursor-pointer rounded-lg border px-3 py-2 text-xs font-medium ${
                              dark ? "border-[#272c38] bg-[#12151c] text-slate-400 hover:text-slate-200" : "border-slate-200 text-slate-600"
                            }`}
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>

                    {!STRATEGY_PREFERENCES_ENABLED && (
                      <span className={`rounded-xl border px-3 py-1.5 text-[11px] font-medium ${dark ? "border-[#272c38] bg-[#12151c] text-slate-400" : "border-slate-200 bg-slate-50 text-slate-600"}`}>
                        All option strategies evaluated automatically
                      </span>
                    )}
                  </div>

                  {!validCapital && <p className="mt-2.5 text-xs font-medium text-rose-500">Enter a positive amount in ₹, or leave blank.</p>}

                  <div className={`mt-4 border-t pt-4 ${dark ? "border-[#272c38]" : "border-slate-200"}`}>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className={`text-xs font-bold ${dark ? "text-slate-200" : "text-slate-800"}`}>Max risk per trade</span>
                      <div className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 ${riskPercentOk ? (dark ? "border-[#363d4d] bg-[#12151c]" : "border-slate-300 bg-white") : "border-rose-400"}`}>
                        <input
                          aria-label="Max risk per trade (%)"
                          type="number"
                          min={0.1}
                          max={5}
                          step={0.1}
                          value={riskPercent}
                          onChange={(e) => {
                            setRiskPercent(e.target.value);
                            setSaved(false);
                          }}
                          className={`w-14 border-0 bg-transparent text-sm font-bold tabular-nums outline-none ${dark ? "text-white" : "text-slate-900"}`}
                        />
                        <span className={`text-sm font-bold ${dark ? "text-slate-400" : "text-slate-500"}`}>% of capital</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {["0.5", "1", "2", "3"].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => {
                              setRiskPercent(preset);
                              setSaved(false);
                            }}
                            className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                              Number(riskPercent) === Number(preset)
                                ? dark
                                  ? "border-blue-400/70 bg-blue-500/15 text-blue-400"
                                  : "border-blue-600 bg-blue-50 text-blue-700"
                                : dark
                                  ? "border-[#272c38] bg-[#12151c] text-slate-300 hover:border-[#363d4d]"
                                  : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300"
                            }`}
                          >
                            {preset}%
                          </button>
                        ))}
                      </div>
                    </div>
                    {!riskPercentOk && <p className="mt-2 text-xs font-medium text-rose-500">Enter between 0.1% and 5%.</p>}
                    <p className={`mt-1.5 text-[11px] ${dark ? "text-slate-500" : "text-slate-500"}`}>Most traders keep this between 0.5% and 2%. Higher means bigger positions - and bigger losses when a trade fails.</p>
                  </div>

                  <div
                    aria-label="Per-trade risk budget"
                    className={`mt-3 grid gap-2 rounded-xl border px-3.5 py-2.5 text-xs sm:grid-cols-2 ${
                      dark ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-100" : "border-emerald-200 bg-emerald-50 text-emerald-900"
                    }`}
                  >
                    <div>
                      <span className="block text-[10px] font-bold uppercase tracking-wider opacity-70">Options Radar · per trade</span>
                      <strong className="text-sm font-extrabold tabular-nums">{budgets.options !== null ? `₹${budgets.options.toLocaleString("en-IN")}` : "—"}</strong>
                      <span className="block opacity-80">
                        {parsedCapital && validCapital
                          ? budgets.cappedByLevel
                            ? `Capped at the ${RISK_OPTIONS.find((r) => r.value === riskLevel)?.title ?? riskLevel} limit (${parsedRiskPercent}% of capital would be ₹${Math.round((parsedCapital * parsedRiskPercent) / 100).toLocaleString("en-IN")})`
                            : `${riskPercentOk ? parsedRiskPercent : "—"}% of ₹${parsedCapital.toLocaleString("en-IN")}${budgets.levelCap !== null ? ` · limit ₹${budgets.levelCap.toLocaleString("en-IN")}` : ""}`
                          : budgets.levelCap !== null
                            ? `No capital set - your ${RISK_OPTIONS.find((r) => r.value === riskLevel)?.title ?? riskLevel} risk level's limit applies`
                            : "Set your capital to size trades"}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase tracking-wider opacity-70">Futures Radar · per trade</span>
                      <strong className="text-sm font-extrabold tabular-nums">{budgets.futures !== null ? `₹${budgets.futures.toLocaleString("en-IN")}` : "—"}</strong>
                      <span className="block opacity-80">{budgets.futures !== null ? `Fixed ${FUTURES_RISK_PER_TRADE_PCT}% of capital` : "Set your capital to size futures trades"}</span>
                    </div>
                  </div>
                </SectionCard>

                {STRATEGY_PREFERENCES_ENABLED && (
                  <SectionCard
                    icon={Layers}
                    iconTone={dark ? "border-blue-500/30 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-600"}
                    eyebrow="Strategies"
                    title="Which strategies do you want to monitor?"
                    description="Leave all unselected to consider every strategy."
                    dark={dark}
                  >
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {STRATEGIES.map(({ value, title, description }) => {
                        const selected = strategies.includes(value);
                        return (
                          <button
                            key={value}
                            type="button"
                            onClick={() => toggleStrategy(value)}
                            className={`flex cursor-pointer items-start gap-2 rounded-xl border p-2.5 text-left transition-colors ${
                              selected
                                ? dark
                                  ? "border-blue-400/70 bg-blue-500/10"
                                  : "border-blue-600 bg-blue-50"
                                : dark
                                  ? "border-[#272c38] bg-[#12151c] hover:border-[#363d4d]"
                                  : "border-slate-200 bg-slate-50/75"
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                selected
                                  ? dark
                                    ? "border-blue-400 bg-blue-400 text-slate-950"
                                    : "border-blue-600 bg-blue-600 text-white"
                                  : dark
                                    ? "border-slate-600"
                                    : "border-slate-300"
                              }`}
                            >
                              {selected && <Check size={10} />}
                            </span>
                            <span>
                              <strong className={`block text-xs ${dark ? "text-slate-100" : "text-slate-900"}`}>{title}</strong>
                              <span className={`text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>{description}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </SectionCard>
                )}
              </div>

              {/* TAB 2: RADAR UNIVERSE & FILTERS */}
              <div className={`preferences-radar-content ${showRadar ? "flex flex-col gap-5" : "hidden"}`}>
                <SectionCard
                  id="sec-radar-filters"
                  icon={Target}
                  iconTone={dark ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-400" : "border-emerald-200 bg-emerald-50 text-emerald-600"}
                  eyebrow="Opportunity filters"
                  title="Markets, model fit &amp; risk cap"
                  description="Filter which setups appear in your Radar scan."
                  dark={dark}
                  accentLine
                >
                  <div className="flex flex-col gap-4">
                    <div>
                      <span className={`block text-[11px] font-bold uppercase tracking-wider ${dark ? "text-slate-300" : "text-slate-700"}`}>
                        Preferred market
                      </span>
                      <p className={`m-0 mt-0.5 text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                        Underlyings TradeBuddy should scan for opportunities. Leave all unselected to include every market.
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {MARKETS.map(({ value, title }) => {
                          const selected = localSettings.preferredMarkets.includes(value);
                          return (
                            <button
                              key={value}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => toggleMarket(value)}
                              className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                                selected
                                  ? dark
                                    ? "border-blue-400/70 bg-blue-500/12 text-blue-400"
                                    : "border-blue-600 bg-blue-50 text-blue-700"
                                  : dark
                                    ? "border-[#272c38] bg-[#12151c] text-slate-300 hover:border-[#363d4d]"
                                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300"
                              }`}
                            >
                              <span
                                className={`flex h-4 w-4 items-center justify-center rounded border ${
                                  selected
                                    ? dark
                                      ? "border-blue-400 bg-blue-400 text-slate-950"
                                      : "border-blue-600 bg-blue-600 text-white"
                                    : dark
                                      ? "border-slate-600"
                                      : "border-slate-300"
                                }`}
                              >
                                {selected && <Check size={10} />}
                              </span>
                              {title}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 border-t border-slate-200/80 pt-4 dark:border-[#272c38]/80 sm:grid-cols-2">
                      <div className={`rounded-xl border p-3.5 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-slate-50/75"}`}>
                        <div className="flex items-center justify-between gap-2">
                          <strong className={`text-xs font-bold ${dark ? "text-slate-100" : "text-slate-900"}`}>Minimum model fit</strong>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-xs font-extrabold tabular-nums ${
                              dark ? "border-blue-500/35 bg-blue-500/10 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-700"
                            }`}
                          >
                            {localSettings.minConfidence}/100
                          </span>
                        </div>
                        <p className={`m-0 mt-1 text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                          Hide opportunities whose model-fit score (a ranking, not a probability) is below this.
                        </p>
                        <input
                          aria-label="Minimum model fit"
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={localSettings.minConfidence}
                          onChange={(e) => dispatch(minConfidenceChanged(Number(e.target.value)))}
                          className="mt-3 w-full accent-blue-400"
                        />
                      </div>

                      <div className={`rounded-xl border p-3.5 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-slate-50/75"}`}>
                        <strong className={`block text-xs font-bold ${dark ? "text-slate-100" : "text-slate-900"}`}>Maximum risk</strong>
                        <p className={`m-0 mt-1 text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                          Hide structures riskier than this.
                        </p>
                        <div className="mt-3 grid grid-cols-3 gap-2">
                          {(["LOW", "MODERATE", "HIGH"] as const).map((tier) => {
                            const on = localSettings.maxRisk === tier;
                            const tierStyle =
                              tier === "LOW"
                                ? "border-emerald-400/70 bg-emerald-500/15 text-emerald-300"
                                : tier === "MODERATE"
                                  ? "border-blue-400/70 bg-blue-500/15 text-blue-400"
                                  : "border-rose-400/70 bg-rose-500/15 text-rose-300";
                            return (
                              <button
                                key={tier}
                                type="button"
                                aria-pressed={on}
                                onClick={() => dispatch(maxRiskChanged(tier))}
                                className={`cursor-pointer rounded-lg border px-2 py-2 text-xs font-bold transition-colors ${
                                  on
                                    ? dark
                                      ? tierStyle
                                      : "border-blue-600 bg-blue-50 text-blue-700"
                                    : dark
                                      ? "border-[#272c38] bg-[#171b24] text-slate-400 hover:text-slate-200"
                                      : "border-slate-200 bg-white text-slate-600"
                                }`}
                              >
                                {tier === "LOW" ? "Low" : tier === "HIGH" ? "High" : "Moderate"}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                </SectionCard>

                <SectionCard
                  icon={Compass}
                  iconTone={dark ? "border-blue-500/30 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-600"}
                  eyebrow="Radar universe"
                  title="Stocks on your Radar"
                  description="Choose which stocks and indices your Radar shows - current and past opportunities alike. Saved to your account."
                  dark={dark}
                >
                  <RadarStocksSettings />
                </SectionCard>
              </div>

              {/* TAB 3: NOTIFICATIONS & LOCKED-TRADE ALERTS */}
              <div className={`preferences-alerts-content ${showAlerts ? "flex flex-col gap-5" : "hidden"}`}>
                <SectionCard
                  id="sec-notifications"
                  icon={Bell}
                  iconTone={dark ? "border-sky-500/30 bg-sky-500/15 text-sky-400" : "border-sky-200 bg-sky-50 text-sky-600"}
                  eyebrow="Opportunity alerts"
                  title="Notifications"
                  description="Choose what raises an alert."
                  dark={dark}
                  accentLine
                >
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {NOTIFICATIONS.map(({ value, title, description }) => {
                      const checked = localSettings.notifications[value];
                      return (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={checked}
                          onClick={() => dispatch(notificationToggled(value))}
                          className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-left transition-all ${
                            checked
                              ? dark
                                ? "border-blue-400/50 bg-blue-500/8"
                                : "border-blue-300 bg-blue-50/70"
                              : dark
                                ? "border-[#272c38] bg-[#12151c] hover:border-[#363d4d]"
                                : "border-slate-200 bg-slate-50/75"
                          }`}
                        >
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                              checked
                                ? dark
                                  ? "border-blue-400 bg-blue-400 text-slate-950"
                                  : "border-blue-600 bg-blue-600 text-white"
                                : dark
                                  ? "border-slate-600"
                                  : "border-slate-300"
                            }`}
                          >
                            {checked && <Check size={11} />}
                          </span>
                          <span>
                            <strong className={`block text-xs font-bold ${dark ? "text-slate-100" : "text-slate-900"}`}>{title}</strong>
                            <span className={`block text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>{description}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </SectionCard>

                <SectionCard
                  id="sec-alerts"
                  icon={SlidersHorizontal}
                  iconTone={dark ? "border-rose-500/30 bg-rose-500/15 text-rose-400" : "border-rose-200 bg-rose-50 text-rose-600"}
                  eyebrow="Locked trades"
                  title="Locked-trade alerts"
                  description="When monitored trades alert you. Defaults follow your risk profile."
                  dark={dark}
                >
                  <TradeAlertSettings />
                </SectionCard>
              </div>

              {/* TAB 4: SECURITY & SIGN-IN PIN */}
              <div className={`preferences-security-content ${showSecurity ? "flex flex-col gap-5" : "hidden"}`}>
                <SectionCard
                  id="sec-pin"
                  icon={ShieldCheck}
                  iconTone={dark ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-400" : "border-emerald-200 bg-emerald-50 text-emerald-600"}
                  eyebrow="Account security"
                  title="4-digit sign-in PIN"
                  description="Add a quick second-step PIN when signing in with your password on any device."
                  dark={dark}
                  accentLine
                >
                  <SignInPinForm dark={dark} />
                </SectionCard>
              </div>

              {/* Bottom Save Strip (Synced across preference tabs) */}
              {(showProfile || showRadar || showAlerts) && (
              <div
                className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-5 py-3.5 ${
                  dark ? "border-[#272c38]/90 bg-[#171b24]" : "border-slate-300/80 bg-white shadow-sm"
                }`}
              >
                <span className="text-xs">
                  {saved && (
                    <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-500">
                      <Check size={14} /> Preferences saved
                    </span>
                  )}
                  {updateState.isError && <p className="m-0 font-semibold text-rose-500">We couldn't save your preferences. Please try again.</p>}
                  {!saved && !updateState.isError && !isDirty && !updateState.isLoading && (
                    <span className={dark ? "text-slate-400" : "text-slate-500"}>
                      {isLoading ? "Loading your saved preferences…" : "Your preferences are up to date."}
                    </span>
                  )}
                  {isDirty && !updateState.isError && !saved && (
                    <span className={dark ? "text-amber-300" : "text-amber-700"}>You have unsaved preference changes.</span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={save}
                  disabled={updateState.isLoading || !isDirty || !validCapital}
                  title={!isDirty ? "Change a preference first" : undefined}
                  className={`cursor-pointer rounded-xl border px-5 py-2 text-xs font-extrabold transition-all disabled:cursor-not-allowed ${
                    isDirty && validCapital && !updateState.isLoading
                      ? dark
                        ? "border-blue-400 bg-blue-400 text-slate-950 shadow-sm hover:bg-blue-400"
                        : "border-blue-600 bg-blue-600 text-white hover:bg-blue-700"
                      : dark
                        ? "border-[#272c38] bg-[#12151c] text-slate-500"
                        : "border-slate-200 bg-slate-100 text-slate-400"
                  }`}
                >
                  {updateState.isLoading ? "Saving…" : "Save changes"}
                </button>
              </div>
              )}
            </div>

            {/* Right Sticky Profile Intelligence Rail (Matches Dashboard & Radar Right Rails) */}
            <aside className="preferences-intelligence-rail flex min-w-0 flex-col gap-3.5 xl:sticky xl:top-12 xl:max-h-[calc(100vh-3.75rem)] xl:overflow-y-auto xl:pr-0.5 [scrollbar-width:thin]">
              <div className="flex items-center justify-between gap-2 px-1">
                <span className={`text-[11px] font-bold uppercase tracking-[0.16em] ${dark ? "text-blue-400" : "text-blue-600"}`}>
                  Profile Intelligence
                </span>
                <span className={`text-[11px] font-semibold ${isDirty ? "text-amber-400" : dark ? "text-emerald-400" : "text-emerald-600"}`}>
                  {isDirty ? "Unsaved" : "Synced"}
                </span>
              </div>

              {/* Card 1: Speedometer Posture Gauge */}
              <RiskPostureGauge
                riskLevel={riskLevel}
                maxRisk={localSettings.maxRisk}
                minFit={localSettings.minConfidence}
                riskBudget={riskBudget}
                dark={dark}
              />

              {/* Card 2: Timeframe Pipeline & Save Box */}
              <div
                className={`overflow-hidden rounded-2xl border p-4 ${
                  dark ? "border-[#272c38]/90 bg-[#171b24] shadow-lg shadow-black/25" : "border-slate-300/80 bg-white shadow-sm"
                }`}
              >
                <span className={`inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] ${dark ? "text-emerald-400" : "text-emerald-600"}`}>
                  <Activity size={12} aria-hidden /> Active Profile Summary
                </span>

                <dl className="m-0 mt-2.5 flex flex-col gap-1.5 text-xs">
                  <div className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-slate-50"}`}>
                    <dt className={dark ? "text-slate-400" : "text-slate-500"}>Trader</dt>
                    <dd className={`m-0 font-bold ${dark ? "text-white" : "text-slate-900"}`}>{selectedProfile?.title ?? "Unset"}</dd>
                  </div>
                  <div className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-slate-50"}`}>
                    <dt className={dark ? "text-slate-400" : "text-slate-500"}>Timeframes</dt>
                    <dd className={`m-0 font-bold tabular-nums ${dark ? "text-blue-400" : "text-blue-700"}`}>
                      {selectedProfileFrames
                        ? `${selectedProfileFrames.labels.primary} → ${selectedProfileFrames.labels.confirmation} → ${selectedProfileFrames.labels.entry}`
                        : selectedProfile
                          ? timeframeFor(selectedProfile.interval)?.label ?? "—"
                          : "—"}
                    </dd>
                  </div>
                  <div className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-slate-50"}`}>
                    <dt className={dark ? "text-slate-400" : "text-slate-500"}>Markets</dt>
                    <dd className={`m-0 truncate font-bold ${dark ? "text-slate-200" : "text-slate-800"}`}>
                      {localSettings.preferredMarkets.length === 0 ? "All markets" : localSettings.preferredMarkets.join(", ")}
                    </dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={save}
                  disabled={updateState.isLoading || !isDirty || !validCapital}
                  className={`mt-3 w-full cursor-pointer rounded-xl border py-2 text-xs font-extrabold transition-all disabled:cursor-not-allowed ${
                    isDirty && validCapital && !updateState.isLoading
                      ? dark
                        ? "border-blue-400 bg-blue-400 text-slate-950 shadow-sm hover:bg-blue-400"
                        : "border-blue-600 bg-blue-600 text-white hover:bg-blue-700"
                      : dark
                        ? "border-[#272c38] bg-[#12151c] text-slate-500"
                        : "border-slate-200 bg-slate-100 text-slate-400"
                  }`}
                >
                  {updateState.isLoading ? "Saving…" : isDirty ? "Save changes" : "Preferences synced"}
                </button>
              </div>

              {/* Card 3: Compact Collapsible Guide (Hold / Exit / Drop) */}
              <details
                className={`group overflow-hidden rounded-2xl border ${
                  dark ? "border-[#272c38]/90 bg-[#171b24]" : "border-slate-300/80 bg-white shadow-sm"
                }`}
              >
                <summary
                  className={`flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-[11px] font-bold uppercase tracking-wider ${
                    dark ? "text-slate-300 hover:bg-[#141820]" : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <BookOpen size={12} className={dark ? "text-blue-400" : "text-blue-600"} aria-hidden />
                    Hold · Exit · Drop Guide
                  </span>
                  <ChevronDown size={13} className="text-slate-400 transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <div className="flex flex-col gap-1.5 border-t border-slate-200/80 p-3 text-[11px] dark:border-[#272c38]/80">
                  <div className={`rounded-lg border px-2.5 py-1.5 ${dark ? "border-emerald-500/20 bg-[#12151c]" : "border-emerald-200 bg-emerald-50/50"}`}>
                    <strong className="text-emerald-400">Hold · keep monitoring</strong>
                    <p className={`m-0 ${dark ? "text-slate-400" : "text-slate-600"}`}>Watch stop, target, and live alerts.</p>
                  </div>
                  <div className={`rounded-lg border px-2.5 py-1.5 ${dark ? "border-rose-500/20 bg-[#12151c]" : "border-rose-200 bg-rose-50/50"}`}>
                    <strong className="text-rose-400">Exit · close in broker</strong>
                    <p className={`m-0 ${dark ? "text-slate-400" : "text-slate-600"}`}>Act at your broker, then record close here.</p>
                  </div>
                  <div className={`rounded-lg border px-2.5 py-1.5 ${dark ? "border-amber-500/20 bg-[#12151c]" : "border-amber-200 bg-amber-50/50"}`}>
                    <strong className="text-amber-400">Drop · stop tracking idea</strong>
                    <p className={`m-0 ${dark ? "text-slate-400" : "text-slate-600"}`}>Archives untraded idea; no broker order.</p>
                  </div>
                </div>
              </details>
            </aside>
          </div>
        </div>
      </div>

      {/* Zone 4: Terminal Footer */}
      <footer
        className={`border-t px-4 py-3 text-[11px] sm:px-6 ${
          dark ? "border-[#272c38]/80 bg-[#141820] text-slate-400" : "border-slate-200 bg-white text-slate-500"
        }`}
      >
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
          <span>Preferences sync to your account across devices; sound &amp; browser permissions stay local to this device.</span>
          <span className="font-semibold uppercase tracking-wider">ACCOUNT &amp; MONITOR ENGINE</span>
        </div>
      </footer>
    </div>
  );
}
