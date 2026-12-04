import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Cpu,
  Layers,
  Loader2,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import {
  useGetStrategyConfigQuery,
  useResetStrategyConfigMutation,
  useUpdateStrategyConfigMutation,
  type ScoringWeightsConfig,
  type StrategyConfigDto,
} from "../api/adminApi";
import type { StrategyType } from "../api/types";

const STRATEGIES: StrategyType[] = [
  "LONG_CALL",
  "LONG_PUT",
  "BULL_CALL_SPREAD",
  "BEAR_PUT_SPREAD",
  "BULL_PUT_SPREAD",
  "BEAR_CALL_SPREAD",
  "LONG_STRADDLE",
  "LONG_STRANGLE",
  "IRON_CONDOR",
  "BUTTERFLY",
  "CALENDAR_SPREAD",
];

// PRD §8 footnote: unlimited-risk structures - opt-in only, and flagged
// distinctly here so an admin can't enable one without noticing what it is.
const UNLIMITED_RISK_STRATEGIES: StrategyType[] = ["SHORT_STRADDLE", "SHORT_STRANGLE", "IRON_BUTTERFLY"];

const label = (value: string) =>
  value
    .split("_")
    .map((word) => word[0] + word.slice(1).toLowerCase())
    .join(" ");

type ConfigTab = "strategies" | "thresholds" | "weights";

type NumericConfigKey =
  | "minConfidenceReady"
  | "minConfidenceWatch"
  | "minVolume"
  | "maxBidAskSpreadPercent"
  | "minLiquidityScore"
  | "vixLowThreshold"
  | "vixHighThreshold"
  | "expirySweetSpotMinDays"
  | "expirySweetSpotMaxDays"
  | "wingOffset"
  | "strangleOffset"
  | "innerWing"
  | "outerWing"
  | "butterflyWing";

interface NumericFieldMeta {
  key: NumericConfigKey;
  title: string;
  step: number;
  help: string;
}

const THRESHOLD_SECTIONS: Array<{
  title: string;
  subtitle: string;
  fields: NumericFieldMeta[];
  includeMinRiskReward?: boolean;
}> = [
  {
    title: "Confidence & expiry gates",
    subtitle: "Minimum grading bars and days-to-expiry target window.",
    fields: [
      {
        key: "minConfidenceReady",
        title: "Ready score",
        step: 1,
        help: "Minimum 0-100 confidence required for READY status. Raising it makes READY opportunities rarer and stricter.",
      },
      {
        key: "minConfidenceWatch",
        title: "Watch score",
        step: 1,
        help: "Minimum 0-100 confidence required for WATCH status. Scores below this remain emerging or are filtered out.",
      },
      {
        key: "expirySweetSpotMinDays",
        title: "Expiry minimum days",
        step: 1,
        help: "First day-to-expiry that earns the full expiry score. Helps avoid very rapid near-expiry decay.",
      },
      {
        key: "expirySweetSpotMaxDays",
        title: "Expiry maximum days",
        step: 1,
        help: "Last day-to-expiry that earns the full expiry score. Helps avoid contracts that are too distant.",
      },
    ],
  },
  {
    title: "Liquidity & volatility regime",
    subtitle: "Minimum contract activity, execution cost, and India VIX bands.",
    fields: [
      {
        key: "minVolume",
        title: "Minimum volume",
        step: 1,
        help: "Rejects option contracts trading fewer units than this. Raising it improves liquidity quality but reduces available candidates.",
      },
      {
        key: "maxBidAskSpreadPercent",
        title: "Maximum bid/ask spread %",
        step: 0.1,
        help: "Rejects contracts whose spread is wider than this percentage of price. Lower values demand cheaper execution.",
      },
      {
        key: "minLiquidityScore",
        title: "Minimum liquidity score",
        step: 0.1,
        help: "Rejects candidates below the combined spread, volume, and open-interest score. Raising it makes liquidity filtering stricter.",
      },
      {
        key: "vixLowThreshold",
        title: "Low VIX threshold",
        step: 0.1,
        help: "India VIX at or below this is classified as low volatility and influences which strategy shape is selected.",
      },
      {
        key: "vixHighThreshold",
        title: "High VIX threshold",
        step: 0.1,
        help: "India VIX at or above this is classified as high volatility; values between the two thresholds are normal volatility.",
      },
    ],
  },
  {
    title: "Strike geometry & payoff floor",
    subtitle: "Strike-step offsets per structure and minimum defined-risk reward gate.",
    fields: [
      {
        key: "wingOffset",
        title: "Spread wing offset",
        step: 1,
        help: "Number of strike steps from ATM used to place the second leg of directional vertical spreads.",
      },
      {
        key: "strangleOffset",
        title: "Strangle offset",
        step: 1,
        help: "Number of strike steps away from ATM used for strangle legs. Raising it creates a wider, farther-OTM structure.",
      },
      {
        key: "innerWing",
        title: "Condor inner wing",
        step: 1,
        help: "Strike-step distance from ATM to each Iron Condor short leg. Raising it widens the profitable center range.",
      },
      {
        key: "outerWing",
        title: "Condor outer wing",
        step: 1,
        help: "Strike-step distance from ATM to each protective Iron Condor long leg. Must remain outside the inner wing.",
      },
      {
        key: "butterflyWing",
        title: "Butterfly wing",
        step: 1,
        help: "Strike-step distance between the butterfly body and its protective wings. Raising it widens payoff and maximum risk.",
      },
    ],
    includeMinRiskReward: true,
  },
];

interface WeightField {
  key: keyof ScoringWeightsConfig;
  label: string;
  defaultValue: number;
  step: number;
}

interface WeightGroup {
  title: string;
  description: string;
  fields: WeightField[];
}

// Mirrors scoring.service.ts's scoreOpportunity exactly - every default
// value here is the literal fallback the engine uses when a field is left
// blank, so the placeholder text always tells the truth about what's
// currently running.
const WEIGHT_GROUPS: WeightGroup[] = [
  {
    title: "Market regime clarity",
    description: "How much a clean vs. uncertain regime read is worth.",
    fields: [
      { key: "regimeClarityTrendingBreakout", label: "Trending / Breakout points", defaultValue: 20, step: 1 },
      { key: "regimeClarityRangeHighLowVol", label: "Other readable regimes", defaultValue: 14, step: 1 },
      { key: "regimeClarityUncertain", label: "Uncertain regime points", defaultValue: 0, step: 1 },
    ],
  },
  {
    title: "Liquidity",
    description: "Per-leg spread quality and trading activity, averaged across all legs.",
    fields: [
      { key: "liquidityMaxSpreadPoints", label: "Max points for a tight spread", defaultValue: 10, step: 1 },
      { key: "liquiditySpreadMultiplier", label: "Spread penalty multiplier", defaultValue: 100, step: 5 },
      { key: "liquidityActivityVolumeWeight", label: "Volume weight", defaultValue: 1.5, step: 0.1 },
      { key: "liquidityActivityOiWeight", label: "Open interest weight", defaultValue: 1.0, step: 0.1 },
    ],
  },
  {
    title: "IV positioning",
    description: "Whether current implied volatility suits this specific strategy shape.",
    fields: [
      { key: "ivPositioningHighIvMultiplier", label: "High-IV strategies (Condor/Butterfly) multiplier", defaultValue: 60, step: 1 },
      { key: "ivPositioningLowIvMultiplier", label: "Low-IV / debit strategies multiplier", defaultValue: 35, step: 1 },
    ],
  },
  {
    title: "India VIX",
    description: "How much a calmer-than-baseline VIX helps the score.",
    fields: [
      { key: "vixAdjustmentBase", label: "Baseline VIX level", defaultValue: 14, step: 0.5 },
      { key: "vixAdjustmentSlope", label: "Points lost per VIX point above baseline", defaultValue: 0.5, step: 0.1 },
    ],
  },
  {
    title: "Expiry timing",
    description: "Points awarded by how close days-to-expiry sits to the configured sweet spot.",
    fields: [
      { key: "expirySweetSpotPoints", label: "Inside sweet spot", defaultValue: 10, step: 1 },
      { key: "expiryMediumPoints", label: "Outside sweet spot but reasonable (2-60 days)", defaultValue: 6, step: 1 },
      { key: "expiryLowPoints", label: "Too near or too far", defaultValue: 2, step: 1 },
    ],
  },
  {
    title: "Risk/reward score",
    description: "Points scale directly with the candidate's own risk/reward ratio.",
    fields: [{ key: "riskRewardMultiplier", label: "Points per unit of ratio", defaultValue: 5, step: 0.5 }],
  },
  {
    title: "Event risk penalty",
    description: "Deducted when a scheduled market event overlaps the option's life. Always negative or zero.",
    fields: [
      { key: "eventPenaltyLow", label: "Low-importance event", defaultValue: -2, step: 1 },
      { key: "eventPenaltyMedium", label: "Medium-importance event", defaultValue: -7, step: 1 },
      { key: "eventPenaltyHigh", label: "High-importance event", defaultValue: -15, step: 1 },
    ],
  },
  {
    title: "User risk-level match",
    description: "How much a user's risk setting matching (or clashing with) the strategy's risk class moves the score.",
    fields: [
      { key: "riskLevelAlignmentMatch", label: "Exact match", defaultValue: 10, step: 1 },
      { key: "riskLevelAlignmentClose", label: "One tier apart", defaultValue: 0, step: 1 },
      { key: "riskLevelAlignmentFar", label: "Two tiers apart", defaultValue: -10, step: 1 },
    ],
  },
  {
    title: "OI structure",
    description: "Whether put/call open-interest positioning actually confirms the direction call.",
    fields: [
      { key: "oiStructureMaxPoints", label: "Max points", defaultValue: 10, step: 1 },
      { key: "oiStructureMultiplier", label: "Confirmation multiplier", defaultValue: 20, step: 1 },
      { key: "oiStructureNeutralPoints", label: "Neutral / no-data points", defaultValue: 3, step: 1 },
    ],
  },
  {
    title: "Trend strength",
    description: "Whether the underlying's real multi-week price trend agrees with the direction call.",
    fields: [
      { key: "trendStrengthMaxPoints", label: "Max points", defaultValue: 10, step: 1 },
      { key: "trendStrengthMultiplier", label: "Alignment multiplier", defaultValue: 8, step: 1 },
      { key: "trendStrengthNeutralPoints", label: "Neutral / no-data points", defaultValue: 3, step: 1 },
    ],
  },
  {
    title: "Support / resistance room",
    description: "Distance from the nearest known swing high/low before the trade thesis is at risk.",
    fields: [
      { key: "supportResistanceMaxPoints", label: "Max points", defaultValue: 10, step: 1 },
      { key: "supportResistanceMultiplier", label: "Distance multiplier", defaultValue: 4, step: 1 },
      { key: "supportResistanceNeutralPoints", label: "Neutral / no-data points", defaultValue: 5, step: 1 },
    ],
  },
  {
    title: "Multi-timeframe alignment",
    description: "Whether short-term and medium-term price trends agree with each other (and the direction call).",
    fields: [
      { key: "multiTimeframeAlignmentPoints", label: "Max points", defaultValue: 8, step: 1 },
      { key: "multiTimeframeAlignmentNeutralPoints", label: "Neutral / no-data points", defaultValue: 3, step: 1 },
    ],
  },
  {
    title: "Historical performance",
    description: "A bounded nudge from this exact strategy+regime combination's own past win rate. Zero until enough closed trades exist.",
    fields: [
      { key: "historicalPerformanceMaxPoints", label: "Max points (either direction)", defaultValue: 8, step: 1 },
      { key: "historicalPerformanceMinSampleSize", label: "Minimum closed trades required", defaultValue: 8, step: 1 },
      { key: "historicalPerformanceMultiplier", label: "Points per % away from 50% win rate", defaultValue: 0.3, step: 0.05 },
    ],
  },
  {
    title: "Greeks alignment",
    description: "Net Delta pointing the right way, and Theta working sensibly for the trade's purpose.",
    fields: [
      { key: "greeksAlignmentMaxPoints", label: "Max points", defaultValue: 10, step: 1 },
      { key: "greeksDeltaWeight", label: "Delta's share of this factor (0-1)", defaultValue: 0.6, step: 0.05 },
      { key: "greeksDeltaScale", label: "Delta scale (directional trades)", defaultValue: 20, step: 1 },
      { key: "greeksNeutralDeltaBand", label: "Delta scale (neutral trades)", defaultValue: 20, step: 1 },
      { key: "greeksThetaCreditScale", label: "Theta scale (credit trades, Rs/day)", defaultValue: 50, step: 5 },
      { key: "greeksThetaDebitScale", label: "Theta scale (debit trades, Rs/day)", defaultValue: 200, step: 10 },
    ],
  },
];

const WEIGHT_HELP: Record<keyof ScoringWeightsConfig, string> = {
  regimeClarityTrendingBreakout: "Points added when the engine detects a clear trend or breakout. Raising it favors directional opportunities.",
  regimeClarityRangeHighLowVol: "Points added for readable range-bound or volatility regimes. Raising it favors strategies suited to those regimes.",
  regimeClarityUncertain: "Points awarded when the regime is uncertain. Keep low so unclear markets do not look artificially strong.",
  liquidityMaxSpreadPoints: "Maximum points awarded for a tight bid/ask spread. Raising it increases liquidity's influence on total confidence.",
  liquiditySpreadMultiplier: "Controls how quickly spread points fall as the bid/ask spread widens. Raising it penalizes wide spreads faster.",
  liquidityActivityVolumeWeight: "Multiplier applied to log-scaled contract volume. Raising it rewards actively traded contracts more strongly.",
  liquidityActivityOiWeight: "Multiplier applied to log-scaled open interest. Raising it rewards contracts with more established positions.",
  ivPositioningHighIvMultiplier: "Converts implied volatility into points for premium-selling shapes such as Condors and Butterflies. Raising it rewards high IV faster.",
  ivPositioningLowIvMultiplier: "Controls the penalty debit strategies receive as implied volatility rises. Raising it makes expensive options lose points faster.",
  vixAdjustmentBase: "VIX level above which confidence starts losing points. Raising it makes the engine tolerate a higher VIX before applying a penalty.",
  vixAdjustmentSlope: "Points lost for each VIX point above the baseline. Raising it makes high-volatility conditions reduce confidence faster.",
  expirySweetSpotPoints: "Points awarded when days-to-expiry is inside the configured minimum and maximum range.",
  expiryMediumPoints: "Points awarded outside the sweet spot but within 2-60 days to expiry.",
  expiryLowPoints: "Points awarded when expiry is extremely near or far. Keep below the medium and sweet-spot values.",
  riskRewardMultiplier: "Risk/reward ratio is multiplied by this value, capped at 15 points. Raising it gives payoff quality more influence.",
  eventPenaltyLow: "Points deducted when a low-risk event overlaps the trade. Use zero or a negative value.",
  eventPenaltyMedium: "Points deducted for an overlapping medium-risk event. A more negative value makes event filtering more cautious.",
  eventPenaltyHigh: "Points deducted for an overlapping high-risk event such as a major policy announcement. More negative means stricter caution.",
  riskLevelAlignmentMatch: "Adjustment when the strategy risk class exactly matches the user's risk preference.",
  riskLevelAlignmentClose: "Adjustment when strategy and user risk levels are one tier apart.",
  riskLevelAlignmentFar: "Adjustment when strategy and user risk levels are two tiers apart. Usually negative to discourage a poor fit.",
  oiStructureMaxPoints: "Maximum confidence contribution from put/call open-interest confirmation.",
  oiStructureMultiplier: "Converts distance of the put/call ratio from neutral into confirmation points. Raising it reaches the maximum faster.",
  oiStructureNeutralPoints: "Fallback points when OI data is unavailable or the market direction is neutral.",
  trendStrengthMaxPoints: "Maximum contribution when the multi-week price trend supports the opportunity direction.",
  trendStrengthMultiplier: "Converts medium-term percentage movement into trend points. Raising it rewards aligned trends faster.",
  trendStrengthNeutralPoints: "Fallback points when trend history is unavailable; also represents a neutral trend contribution.",
  supportResistanceMaxPoints: "Maximum contribution when price has ample room before reaching a nearby swing high or low.",
  supportResistanceMultiplier: "Multiplies percentage distance to the nearest level. Raising it reaches the maximum score with less room.",
  supportResistanceNeutralPoints: "Fallback contribution when support/resistance history is unavailable.",
  multiTimeframeAlignmentPoints: "Maximum points when short- and medium-term trends both agree with the opportunity direction.",
  multiTimeframeAlignmentNeutralPoints: "Fallback points when either timeframe is unavailable; conflicting timeframes receive less.",
  historicalPerformanceMaxPoints: "Caps both the positive and negative adjustment learned from past results for the same strategy and regime.",
  historicalPerformanceMinSampleSize: "Closed trades required before historical win rate affects live confidence. Raising it demands stronger evidence.",
  historicalPerformanceMultiplier: "Points added or removed per win-rate percentage point away from 50%, subject to the maximum cap.",
  greeksAlignmentMaxPoints: "Maximum contribution when net Delta and Theta behave correctly for the proposed strategy.",
  greeksDeltaWeight: "Share of the Greeks score assigned to Delta; the remainder goes to Theta. For example, 0.6 means 60% Delta.",
  greeksDeltaScale: "Directional net Delta that earns full Delta credit. Raising it demands stronger directional exposure.",
  greeksNeutralDeltaBand: "Absolute net Delta range used for neutral strategies. Lower values demand a position closer to delta-neutral.",
  greeksThetaCreditScale: "Positive rupees/day Theta needed for full credit-trade Theta points. Raising it demands stronger time-decay income.",
  greeksThetaDebitScale: "Negative rupees/day Theta used to grade debit-trade decay. Raising it tolerates more time-decay cost.",
};

const TOTAL_WEIGHT_FIELDS = WEIGHT_GROUPS.reduce((sum, group) => sum + group.fields.length, 0);
const TOOLTIP_WIDTH = 272;
const TOOLTIP_GAP = 6;

const INPUT_CLASS =
  "h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold tabular-nums text-slate-900 outline-none transition placeholder:font-normal placeholder:text-slate-400 focus:border-[#2962ff] focus:ring-2 focus:ring-[#2962ff]/20 dark:border-[#2e3545] dark:bg-[#0f131a] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-[#5b8dff]";

function isFieldModified(weights: ScoringWeightsConfig | null | undefined, field: WeightField): boolean {
  const val = weights?.[field.key];
  return typeof val === "number" && !Number.isNaN(val) && val !== field.defaultValue;
}

function HelpLabel({ label: text, help, htmlFor }: { label: string; help: string; htmlFor?: string }) {
  const id = useId();
  const btnRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = btnRef.current?.getBoundingClientRect();
      if (!rect) return;
      const left = Math.max(8, Math.min(window.innerWidth - TOOLTIP_WIDTH - 8, rect.left + rect.width / 2 - TOOLTIP_WIDTH / 2));
      const top = Math.min(window.innerHeight - 120, rect.bottom + TOOLTIP_GAP);
      setPos({ top, left });
    };
    place();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setPinned(false);
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if (pinned && !btnRef.current?.contains(e.target as Node)) {
        setOpen(false);
        setPinned(false);
      }
    };
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onMouseDown);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onMouseDown);
    };
  }, [open, pinned]);

  return (
    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
      <label htmlFor={htmlFor}>{text}</label>
      <button
        ref={btnRef}
        type="button"
        aria-label={`${text}: ${help}`}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => !pinned && setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => !pinned && setOpen(false)}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setPinned((prev) => {
            const next = !prev;
            setOpen(next);
            return next;
          });
        }}
        className="inline-flex shrink-0 cursor-help items-center border-0 bg-transparent p-0 text-slate-400 transition-colors hover:text-[#2962ff] focus-visible:text-[#2962ff] dark:text-slate-500 dark:hover:text-[#5b8dff]"
      >
        <CircleHelp size={13} aria-hidden="true" />
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            id={id}
            role="tooltip"
            style={{ top: pos.top, left: pos.left, width: TOOLTIP_WIDTH }}
            className="fixed z-50 rounded-xl border border-slate-300/90 bg-white p-3 text-xs leading-relaxed text-slate-700 shadow-xl dark:border-[#363d4d] dark:bg-[#1b202b] dark:text-slate-200"
          >
            <div className="mb-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-900 dark:text-white">{text}</div>
            <p className="m-0">{help}</p>
          </div>,
          document.body,
        )}
    </div>
  );
}

function cleanWeights(weights: ScoringWeightsConfig | null | undefined): Record<string, number> {
  if (!weights) return {};
  const entries = Object.entries(weights).filter(([, value]) => typeof value === "number" && !Number.isNaN(value));
  entries.sort(([a], [b]) => a.localeCompare(b));
  return Object.fromEntries(entries) as Record<string, number>;
}

function configSnapshot(cfg: StrategyConfigDto): string {
  return JSON.stringify({
    enabledStrategies: [...cfg.enabledStrategies].sort(),
    minConfidenceReady: cfg.minConfidenceReady,
    minConfidenceWatch: cfg.minConfidenceWatch,
    minVolume: cfg.minVolume,
    maxBidAskSpreadPercent: cfg.maxBidAskSpreadPercent,
    minLiquidityScore: cfg.minLiquidityScore,
    wingOffset: cfg.wingOffset,
    strangleOffset: cfg.strangleOffset,
    innerWing: cfg.innerWing,
    outerWing: cfg.outerWing,
    butterflyWing: cfg.butterflyWing,
    vixLowThreshold: cfg.vixLowThreshold,
    vixHighThreshold: cfg.vixHighThreshold,
    expirySweetSpotMinDays: cfg.expirySweetSpotMinDays,
    expirySweetSpotMaxDays: cfg.expirySweetSpotMaxDays,
    minRiskRewardRatio: cfg.minRiskRewardRatio ?? null,
    scoringWeights: cleanWeights(cfg.scoringWeights),
  });
}

function formatUpdated(iso: string | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function AdminConfigPage() {
  const { data, isLoading, error } = useGetStrategyConfigQuery();
  const [update, updating] = useUpdateStrategyConfigMutation();
  const [reset, resetting] = useResetStrategyConfigMutation();
  const [form, setForm] = useState<StrategyConfigDto | null>(null);
  const [tab, setTab] = useState<ConfigTab>("strategies");
  const [selectedWeightGroup, setSelectedWeightGroup] = useState<string>(WEIGHT_GROUPS[0].title);
  const [weightQuery, setWeightQuery] = useState("");
  const [modifiedOnly, setModifiedOnly] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: "ok" | "err" } | null>(null);

  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  const isDirty = useMemo(() => {
    if (!data || !form) return false;
    return configSnapshot(data) !== configSnapshot(form);
  }, [data, form]);

  const modifiedCount = useMemo(() => {
    return WEIGHT_GROUPS.reduce(
      (acc, group) => acc + group.fields.filter((field) => isFieldModified(form?.scoringWeights, field)).length,
      0,
    );
  }, [form?.scoringWeights]);

  const filteredWeightGroups = useMemo(() => {
    const q = weightQuery.trim().toLowerCase();
    return WEIGHT_GROUPS.filter((group) => {
      if (modifiedOnly && !group.fields.some((f) => isFieldModified(form?.scoringWeights, f))) {
        return false;
      }
      if (!q) return true;
      return (
        group.title.toLowerCase().includes(q) ||
        group.description.toLowerCase().includes(q) ||
        group.fields.some((f) => f.label.toLowerCase().includes(q))
      );
    });
  }, [weightQuery, modifiedOnly, form?.scoringWeights]);

  const activeWeightGroup = useMemo(() => {
    return (
      filteredWeightGroups.find((g) => g.title === selectedWeightGroup) ??
      filteredWeightGroups[0] ??
      WEIGHT_GROUPS[0]
    );
  }, [filteredWeightGroups, selectedWeightGroup]);

  if (isLoading) {
    return (
      <div data-dashboard-themed="true" className="min-h-full bg-[#eaeff7] p-6 dark:bg-[#0f1115]">
        <div className="mx-auto flex max-w-md items-center justify-center gap-3 rounded-2xl border border-slate-300/90 bg-white p-8 text-sm font-semibold text-slate-600 shadow-sm dark:border-[#272c38] dark:bg-[#171b24] dark:text-slate-300">
          <Loader2 size={18} className="animate-spin text-[#2962ff]" />
          Loading strategy configuration…
        </div>
      </div>
    );
  }

  if (error || !form) {
    return (
      <div data-dashboard-themed="true" className="min-h-full bg-[#eaeff7] p-6 dark:bg-[#0f1115]">
        <div className="mx-auto max-w-lg rounded-2xl border border-rose-300 bg-rose-50 p-6 text-center text-sm font-semibold text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200">
          Strategy configuration is available to administrators only.
        </div>
      </div>
    );
  }

  const toggle = (strategy: StrategyType) =>
    setForm({
      ...form,
      enabledStrategies: form.enabledStrategies.includes(strategy)
        ? form.enabledStrategies.filter((s) => s !== strategy)
        : [...form.enabledStrategies, strategy],
    });

  const setWeight = (key: keyof ScoringWeightsConfig, raw: string) => {
    const next = { ...(form.scoringWeights ?? {}) };
    if (raw === "") {
      delete next[key];
    } else {
      const parsed = Number(raw);
      if (!Number.isNaN(parsed)) next[key] = parsed;
    }
    setForm({ ...form, scoringWeights: next });
  };

  const clearWeightGroup = (group: WeightGroup) => {
    const next = { ...(form.scoringWeights ?? {}) };
    for (const field of group.fields) delete next[field.key];
    setForm({ ...form, scoringWeights: next });
  };

  const setMinRiskReward = (raw: string) => setForm({ ...form, minRiskRewardRatio: raw === "" ? null : Number(raw) });

  const save = async () => {
    try {
      const saved = await update(form).unwrap();
      setForm(saved);
      setNotice({ text: "Configuration saved.", tone: "ok" });
    } catch {
      setNotice({ text: "Could not save configuration.", tone: "err" });
    }
  };

  const restore = async () => {
    try {
      const saved = await reset().unwrap();
      setForm(saved);
      setNotice({ text: "Default configuration restored.", tone: "ok" });
    } catch {
      setNotice({ text: "Could not restore defaults.", tone: "err" });
    }
  };

  const enabledDefinedCount = STRATEGIES.filter((s) => form.enabledStrategies.includes(s)).length;
  const enabledUnlimitedCount = UNLIMITED_RISK_STRATEGIES.filter((s) => form.enabledStrategies.includes(s)).length;
  const busy = updating.isLoading || resetting.isLoading;

  const activeGroupIdx = filteredWeightGroups.findIndex((g) => g.title === activeWeightGroup.title);
  const prevGroup = activeGroupIdx > 0 ? filteredWeightGroups[activeGroupIdx - 1] : null;
  const nextGroup = activeGroupIdx >= 0 && activeGroupIdx < filteredWeightGroups.length - 1 ? filteredWeightGroups[activeGroupIdx + 1] : null;
  const activeGroupModifiedCount = activeWeightGroup.fields.filter((f) => isFieldModified(form.scoringWeights, f)).length;

  return (
    <div
      data-dashboard-themed="true"
      className="admin-config-page min-h-full bg-[#eaeff7] pb-10 text-slate-900 transition-colors dark:bg-[#0f1115] dark:text-slate-100"
    >
      {/* ── TOP STATUS RIBBON ─────────────────────────────────────────────── */}
      <div className="border-0 border-b border-solid border-slate-300/90 bg-white px-4 py-2 text-xs text-slate-700 shadow-[0_1px_4px_rgba(15,23,42,0.04)] dark:border-[#272c38]/90 dark:bg-[#12151c] dark:text-slate-400 sm:px-6">
        <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em]">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
              Deterministic Radar Engine
            </span>
            <span className="opacity-35">|</span>
            <span className="font-semibold">
              {form.enabledStrategies.length} strategies · Ready ≥ {form.minConfidenceReady} · Watch ≥ {form.minConfidenceWatch}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {isDirty ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden /> Unsaved changes
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300">
                <Check size={12} aria-hidden /> Config synced
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="page admin-config-content flex flex-col gap-5 pt-5">
        {/* ── COMMAND HERO HEADER ─────────────────────────────────────────── */}
        <header className="admin-config-command flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-blue-700 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-400">
              <Cpu size={11} aria-hidden /> Engine Governance
            </span>
            <h1 className="m-0 mt-1.5 text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white sm:text-[1.75rem]">
              Radar Configuration
            </h1>
            <p className="m-0 mt-1 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Administrator controls for deterministic strategy generation, filtering, and confidence scoring.
            </p>
          </div>

          <div className="admin-config-actions flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={restore}
              disabled={busy}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#363d4d] dark:bg-[#171b24] dark:text-slate-200 dark:hover:bg-[#1e2431]"
            >
              {resetting.isLoading ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />}
              Restore defaults
            </button>
            <button
              type="button"
              onClick={save}
              disabled={busy || form.enabledStrategies.length === 0}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border-0 bg-[#2962ff] px-4 text-xs font-extrabold text-white shadow-[0_6px_18px_-4px_rgba(41,98,255,0.55)] transition hover:bg-[#1e53e5] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {updating.isLoading ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              Save configuration
            </button>
          </div>
        </header>

        {/* ── NOTICE BANNER ───────────────────────────────────────────────── */}
        {notice && (
          <div
            role="status"
            className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-xs font-semibold ${
              notice.tone === "ok"
                ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-200"
                : "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200"
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              aria-label="Dismiss message"
              onClick={() => setNotice(null)}
              className="inline-flex cursor-pointer items-center rounded-md border-0 bg-transparent p-1 text-current opacity-70 hover:opacity-100"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* ── INTERACTIVE KPI SUMMARY STRIP ───────────────────────────────── */}
        <section className="admin-config-metrics grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <button
            type="button"
            onClick={() => setTab("strategies")}
            className={`cursor-pointer rounded-2xl border border-t-[3px] bg-white p-4 text-left shadow-sm transition hover:border-[#2962ff]/60 dark:bg-[#171b24] ${
              tab === "strategies"
                ? "border-[#2962ff] ring-2 ring-[#2962ff]/15"
                : "border-slate-300/90 border-t-[#2962ff] dark:border-[#272c38] dark:border-t-[#2962ff]"
            }`}
          >
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">Defined-Risk Structures</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-extrabold tabular-nums text-slate-950 dark:text-white">
                {enabledDefinedCount} <span className="text-sm font-semibold text-slate-400">/ {STRATEGIES.length}</span>
              </span>
              <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-[#2962ff] dark:bg-blue-500/15 dark:text-blue-400">
                Enabled
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTab("strategies")}
            className={`cursor-pointer rounded-2xl border border-t-[3px] bg-white p-4 text-left shadow-sm transition hover:border-amber-500/60 dark:bg-[#171b24] ${
              tab === "strategies" && enabledUnlimitedCount > 0
                ? "border-amber-500 ring-2 ring-amber-500/15"
                : enabledUnlimitedCount > 0
                  ? "border-slate-300/90 border-t-amber-500 dark:border-[#272c38] dark:border-t-amber-500"
                  : "border-slate-300/90 border-t-emerald-500 dark:border-[#272c38] dark:border-t-emerald-500"
            }`}
          >
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">Unlimited-Risk Opt-In</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-extrabold tabular-nums text-slate-950 dark:text-white">
                {enabledUnlimitedCount} <span className="text-sm font-semibold text-slate-400">/ {UNLIMITED_RISK_STRATEGIES.length}</span>
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  enabledUnlimitedCount > 0
                    ? "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                    : "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                }`}
              >
                {enabledUnlimitedCount > 0 ? "Opted in" : "Disabled"}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTab("thresholds")}
            className={`cursor-pointer rounded-2xl border border-t-[3px] bg-white p-4 text-left shadow-sm transition hover:border-indigo-500/60 dark:bg-[#171b24] ${
              tab === "thresholds"
                ? "border-indigo-500 ring-2 ring-indigo-500/15"
                : "border-slate-300/90 border-t-indigo-500 dark:border-[#272c38] dark:border-t-indigo-500"
            }`}
          >
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">Confidence Gates</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-extrabold tabular-nums text-slate-950 dark:text-white">
                {form.minConfidenceReady} <span className="text-sm font-semibold text-slate-400">/ {form.minConfidenceWatch}</span>
              </span>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Ready / Watch</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTab("weights")}
            className={`cursor-pointer rounded-2xl border border-t-[3px] bg-white p-4 text-left shadow-sm transition hover:border-cyan-500/60 dark:bg-[#171b24] ${
              tab === "weights"
                ? "border-cyan-500 ring-2 ring-cyan-500/15"
                : "border-slate-300/90 border-t-cyan-500 dark:border-[#272c38] dark:border-t-cyan-500"
            }`}
          >
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">Scoring Weights</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-extrabold tabular-nums text-slate-950 dark:text-white">
                {modifiedCount} <span className="text-sm font-semibold text-slate-400">/ {TOTAL_WEIGHT_FIELDS}</span>
              </span>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {modifiedCount === 0 ? "Engine defaults" : "Modified weights"}
              </span>
            </div>
          </button>
        </section>

        {/* ── SEGMENTED WORKSPACE TABS ────────────────────────────────────── */}
        <div
          role="tablist"
          aria-label="Radar configuration sections"
          className="admin-config-tabs inline-flex w-full flex-wrap items-center gap-1 self-start rounded-2xl border border-slate-300/90 bg-white p-1.5 shadow-sm dark:border-[#272c38] dark:bg-[#141820] sm:w-auto"
        >
          {(
            [
              ["strategies", "Enabled strategies", `${form.enabledStrategies.length}`, Layers],
              ["thresholds", "Thresholds & strike rules", "15", Target],
              ["weights", "Confidence score weights", modifiedCount > 0 ? `${modifiedCount} custom` : "14 factors", SlidersHorizontal],
            ] as const
          ).map(([key, title, pill, Icon]) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(key)}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border-0 px-3.5 py-2 text-xs font-bold transition ${
                  active
                    ? "bg-[#2962ff] text-white shadow-[0_4px_14px_-4px_rgba(41,98,255,0.6)]"
                    : "bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-[#1c212c] dark:hover:text-white"
                }`}
              >
                <Icon size={14} aria-hidden />
                <span>{title}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                    active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600 dark:bg-[#1b202b] dark:text-slate-300"
                  }`}
                >
                  {pill}
                </span>
              </button>
            );
          })}
        </div>

        {/* ── TAB 1: ENABLED STRATEGIES ───────────────────────────────────── */}
        {tab === "strategies" && (
          <section className="overflow-hidden rounded-[20px] border border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)] dark:border-[#272c38]/90 dark:bg-[#171b24] dark:shadow-[0_14px_34px_-16px_rgba(0,0,0,0.85)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-0 border-b border-solid border-slate-200 bg-[#f4f7fc] px-5 py-3.5 dark:border-[#272c38] dark:bg-[#141820]">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-[#2962ff] dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-400">
                  <Layers size={16} aria-hidden />
                </span>
                <div>
                  <h2 className="m-0 text-sm font-extrabold text-slate-950 dark:text-white">Enabled strategies</h2>
                  <p className="m-0 mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                    Toggle which deterministic option strategy templates the scanner is allowed to propose.
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-700 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-300">
                {form.enabledStrategies.length} total selected
              </span>
            </div>

            <div className="space-y-5 p-5">
              {form.enabledStrategies.length === 0 && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300">
                  <ShieldAlert size={15} /> Enable at least one strategy before saving the configuration.
                </div>
              )}

              <div>
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Defined-risk &amp; debit strategies
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {enabledDefinedCount} / {STRATEGIES.length} active
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
                  {STRATEGIES.map((strategy) => {
                    const active = form.enabledStrategies.includes(strategy);
                    return (
                      <button
                        type="button"
                        key={strategy}
                        aria-pressed={active}
                        onClick={() => toggle(strategy)}
                        className={`flex cursor-pointer items-center justify-between gap-2.5 rounded-xl border border-solid px-3.5 py-2.5 text-left transition ${
                          active
                            ? "border-[#2962ff] bg-blue-50/80 text-slate-950 shadow-sm dark:border-[#2962ff] dark:bg-[#2962ff]/15 dark:text-white"
                            : "border-slate-300/90 bg-slate-50/60 text-slate-600 hover:border-slate-400 hover:bg-white dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-400 dark:hover:border-[#3b4356] dark:hover:text-slate-200"
                        }`}
                      >
                        <span className="text-xs font-bold">{label(strategy)}</span>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-solid transition ${
                            active
                              ? "border-[#2962ff] bg-[#2962ff] text-white"
                              : "border-slate-300 bg-white text-transparent dark:border-[#363d4d] dark:bg-[#171b24]"
                          }`}
                          aria-hidden
                        >
                          <Check size={12} strokeWidth={3} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-amber-300/90 bg-amber-50/70 p-4 dark:border-amber-500/35 dark:bg-amber-500/[0.06]">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-300">
                    <AlertTriangle size={15} className="shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>Unlimited-risk structures — enabling these requires deliberate opt-in</span>
                  </div>
                  <span className="rounded-full border border-amber-300 bg-white/80 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-800 dark:border-amber-500/40 dark:bg-[#171b24] dark:text-amber-300">
                    Manual opt-in
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {UNLIMITED_RISK_STRATEGIES.map((strategy) => {
                    const active = form.enabledStrategies.includes(strategy);
                    return (
                      <button
                        type="button"
                        key={strategy}
                        aria-pressed={active}
                        onClick={() => toggle(strategy)}
                        className={`flex cursor-pointer items-center justify-between gap-2.5 rounded-xl border border-solid px-3.5 py-2.5 text-left transition ${
                          active
                            ? "border-amber-500 bg-amber-100/90 text-amber-950 shadow-sm dark:border-amber-500 dark:bg-amber-500/20 dark:text-amber-100"
                            : "border-amber-200/90 bg-white/85 text-slate-700 hover:border-amber-400 dark:border-amber-500/25 dark:bg-[#12151c] dark:text-slate-300 dark:hover:border-amber-500/50"
                        }`}
                      >
                        <div>
                          <div className="text-xs font-bold">{label(strategy)}</div>
                          <div className="text-[10.5px] font-medium text-amber-700/80 dark:text-amber-300/75">Naked / uncovered exposure</div>
                        </div>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-solid transition ${
                            active
                              ? "border-amber-500 bg-amber-500 text-white"
                              : "border-amber-300 bg-white text-transparent dark:border-amber-500/40 dark:bg-[#171b24]"
                          }`}
                          aria-hidden
                        >
                          <Check size={12} strokeWidth={3} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ── TAB 2: THRESHOLDS & STRIKE RULES (SIDE-BY-SIDE 3 COLUMNS) ───── */}
        {tab === "thresholds" && (
          <section className="overflow-hidden rounded-[20px] border border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)] dark:border-[#272c38]/90 dark:bg-[#171b24] dark:shadow-[0_14px_34px_-16px_rgba(0,0,0,0.85)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-0 border-b border-solid border-slate-200 bg-[#f4f7fc] px-5 py-3.5 dark:border-[#272c38] dark:bg-[#141820]">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-600 dark:border-indigo-500/35 dark:bg-indigo-500/15 dark:text-indigo-400">
                  <Target size={16} aria-hidden />
                </span>
                <div>
                  <h2 className="m-0 text-sm font-extrabold text-slate-950 dark:text-white">Thresholds and strike rules</h2>
                  <p className="m-0 mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                    Hard filtering boundaries, VIX classifications, expiry sweet spots, and strike placement offsets.
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-700 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-300">
                15 parameters
              </span>
            </div>

            <div className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                {THRESHOLD_SECTIONS.map((group) => (
                  <div
                    key={group.title}
                    className="flex flex-col rounded-2xl border border-slate-200 bg-[#f8fafd] p-4 dark:border-[#272c38] dark:bg-[#12151c]"
                  >
                    <div className="mb-3.5 border-0 border-b border-solid border-slate-200/80 pb-3 dark:border-[#272c38]">
                      <h3 className="m-0 text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-white">{group.title}</h3>
                      <p className="m-0 mt-0.5 text-[11.5px] leading-snug text-slate-500 dark:text-slate-400">{group.subtitle}</p>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                      {group.fields.map(({ key, title, step, help }) => (
                        <div key={key}>
                          <HelpLabel label={title} help={help} htmlFor={`cfg-${key}`} />
                          <input
                            id={`cfg-${key}`}
                            className={INPUT_CLASS}
                            type="number"
                            step={step}
                            value={Number(form[key])}
                            onChange={(e) => setForm({ ...form, [key]: Number(e.target.value) })}
                          />
                        </div>
                      ))}

                      {group.includeMinRiskReward && (
                        <div className="sm:col-span-2 lg:col-span-1 xl:col-span-2">
                          <HelpLabel
                            label="Minimum risk/reward ratio"
                            help="Hard-rejects defined-risk candidates below this payoff ratio. Raising it demands more potential reward per unit of risk; blank disables the gate."
                            htmlFor="cfg-minRiskRewardRatio"
                          />
                          <input
                            id="cfg-minRiskRewardRatio"
                            className={INPUT_CLASS}
                            type="number"
                            step={0.1}
                            min={0}
                            placeholder="No gate - any ratio allowed"
                            value={form.minRiskRewardRatio ?? ""}
                            onChange={(e) => setMinRiskReward(e.target.value)}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <p className="m-0 rounded-xl border border-slate-200 bg-[#f4f7fc] px-3.5 py-2.5 text-xs text-slate-600 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-300">
                Leave the ratio field blank to disable this gate — candidates with an unlimited-risk shape (no defined ratio) are never excluded by it either way.
              </p>
            </div>
          </section>
        )}

        {/* ── TAB 3: CONFIDENCE SCORE WEIGHTS (COMPACT MASTER-DETAIL WORKBENCH) */}
        {tab === "weights" && (
          <section className="overflow-hidden rounded-[20px] border border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)] dark:border-[#272c38]/90 dark:bg-[#171b24] dark:shadow-[0_14px_34px_-16px_rgba(0,0,0,0.85)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-0 border-b border-solid border-slate-200 bg-[#f4f7fc] px-5 py-3.5 dark:border-[#272c38] dark:bg-[#141820]">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-200 bg-cyan-50 text-cyan-700 dark:border-cyan-500/35 dark:bg-cyan-500/15 dark:text-cyan-400">
                  <SlidersHorizontal size={16} aria-hidden />
                </span>
                <div>
                  <h2 className="m-0 text-sm font-extrabold text-slate-950 dark:text-white">Confidence score weights</h2>
                  <p className="m-0 mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                    Leave any field blank or at engine default; select a scoring factor on the left to tune its multipliers and caps.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={weightQuery}
                    onChange={(e) => setWeightQuery(e.target.value)}
                    placeholder="Filter scoring factor..."
                    className="h-8 w-48 rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-900 outline-none focus:border-[#2962ff] dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-100"
                  />
                </div>
                <button
                  type="button"
                  aria-pressed={modifiedOnly}
                  onClick={() => setModifiedOnly((v) => !v)}
                  className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-solid px-3 text-xs font-bold transition ${
                    modifiedOnly
                      ? "border-[#2962ff] bg-[#2962ff] text-white"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-300"
                  }`}
                >
                  <Sparkles size={12} /> Modified ({modifiedCount})
                </button>
              </div>
            </div>

            {filteredWeightGroups.length === 0 ? (
              <div className="p-8 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
                No scoring weight groups match your current filter.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)]">
                {/* Left Factor Selector List */}
                <aside className="max-h-[470px] overflow-y-auto border-0 border-b border-solid border-slate-200 bg-[#f8fafd] p-2.5 dark:border-[#272c38] dark:bg-[#12151c] lg:border-b-0 lg:border-r">
                  <div className="flex flex-col gap-1">
                    {filteredWeightGroups.map((group) => {
                      const modCount = group.fields.filter((f) => isFieldModified(form.scoringWeights, f)).length;
                      const active = group.title === activeWeightGroup.title;
                      return (
                        <button
                          key={group.title}
                          type="button"
                          onClick={() => setSelectedWeightGroup(group.title)}
                          className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-solid px-3 py-2 text-left transition ${
                            active
                              ? "border-[#2962ff] bg-blue-50/90 text-slate-950 shadow-sm dark:border-[#2962ff] dark:bg-[#2962ff]/15 dark:text-white"
                              : "border-transparent bg-transparent text-slate-700 hover:bg-white dark:text-slate-300 dark:hover:bg-[#171b24]"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold">{group.title}</div>
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400">{group.fields.length} parameters</div>
                          </div>
                          {modCount > 0 ? (
                            <span className="shrink-0 rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-extrabold text-[#2962ff] dark:bg-blue-500/25 dark:text-blue-300">
                              {modCount} custom
                            </span>
                          ) : (
                            <ChevronRight
                              size={14}
                              className={`shrink-0 ${active ? "text-[#2962ff] dark:text-blue-400" : "text-slate-400 dark:text-slate-500"}`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </aside>

                {/* Right Focused Factor Editor */}
                <div className="flex flex-col justify-between p-5">
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-3 border-0 border-b border-solid border-slate-200 pb-4 dark:border-[#272c38]">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="m-0 text-base font-extrabold text-slate-950 dark:text-white">{activeWeightGroup.title}</h3>
                          {activeGroupModifiedCount > 0 ? (
                            <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-extrabold text-[#2962ff] dark:bg-blue-500/20 dark:text-blue-300">
                              {activeGroupModifiedCount} modified
                            </span>
                          ) : (
                            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-bold text-slate-500 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-400">
                              All defaults
                            </span>
                          )}
                        </div>
                        <p className="m-0 mt-1 text-xs text-slate-600 dark:text-slate-400">{activeWeightGroup.description}</p>
                      </div>

                      {activeGroupModifiedCount > 0 && (
                        <button
                          type="button"
                          onClick={() => clearWeightGroup(activeWeightGroup)}
                          className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:text-rose-600 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-300 dark:hover:text-rose-400"
                        >
                          Reset factor
                        </button>
                      )}
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {activeWeightGroup.fields.map((field) => {
                        const currentVal = form.scoringWeights?.[field.key];
                        const modified = isFieldModified(form.scoringWeights, field);
                        return (
                          <div
                            key={String(field.key)}
                            className={`rounded-2xl border p-3.5 transition ${
                              modified
                                ? "border-[#2962ff]/50 bg-blue-50/40 dark:border-[#2962ff]/45 dark:bg-[#121928]"
                                : "border-slate-200 bg-[#f8fafd] dark:border-[#272c38] dark:bg-[#12151c]"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <HelpLabel label={field.label} help={WEIGHT_HELP[field.key]} htmlFor={`cfg-w-${String(field.key)}`} />
                              {modified && (
                                <button
                                  type="button"
                                  onClick={() => setWeight(field.key, "")}
                                  className="shrink-0 cursor-pointer rounded-md border-0 bg-blue-100 px-1.5 py-0.5 text-[10px] font-extrabold text-[#2962ff] hover:bg-blue-200 dark:bg-blue-500/25 dark:text-blue-300"
                                >
                                  Reset ({field.defaultValue})
                                </button>
                              )}
                            </div>
                            <input
                              id={`cfg-w-${String(field.key)}`}
                              className={INPUT_CLASS}
                              type="number"
                              step={field.step}
                              placeholder={`Default: ${field.defaultValue}`}
                              value={currentVal ?? ""}
                              onChange={(e) => setWeight(field.key, e.target.value)}
                            />
                            <p className="m-0 mt-2 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                              {WEIGHT_HELP[field.key]} Default: <strong className="text-slate-700 dark:text-slate-200">{field.defaultValue}</strong>
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Quick Factor Stepper */}
                  <div className="mt-5 flex items-center justify-between border-0 border-t border-solid border-slate-200 pt-3.5 text-xs dark:border-[#272c38]">
                    <span className="font-semibold text-slate-500 dark:text-slate-400">
                      Factor {activeGroupIdx + 1} of {filteredWeightGroups.length}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={!prevGroup}
                        onClick={() => prevGroup && setSelectedWeightGroup(prevGroup.title)}
                        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-solid border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-200"
                      >
                        <ChevronLeft size={13} /> Previous
                      </button>
                      <button
                        type="button"
                        disabled={!nextGroup}
                        onClick={() => nextGroup && setSelectedWeightGroup(nextGroup.title)}
                        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-solid border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-200"
                      >
                        Next <ChevronRight size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* ── BOTTOM ACTION FOOTER ────────────────────────────────────────── */}
        <footer className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-slate-300/90 bg-white px-5 py-3.5 shadow-sm dark:border-[#272c38] dark:bg-[#171b24]">
          <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
            <span className="font-semibold text-slate-800 dark:text-slate-200">Last saved: {formatUpdated(form.updatedAt)}</span>
            {notice && (
              <>
                <span className="opacity-40">·</span>
                <span className={notice.tone === "ok" ? "font-bold text-emerald-600 dark:text-emerald-400" : "font-bold text-rose-600 dark:text-rose-400"}>
                  {notice.text}
                </span>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={restore}
              disabled={busy}
              className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-200 dark:hover:bg-[#1e2431]"
            >
              {resetting.isLoading ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />}
              Restore defaults
            </button>
            <button
              type="button"
              onClick={save}
              disabled={busy || form.enabledStrategies.length === 0}
              className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border-0 bg-[#2962ff] px-5 text-xs font-extrabold text-white shadow-[0_6px_18px_-4px_rgba(41,98,255,0.55)] transition hover:bg-[#1e53e5] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {updating.isLoading ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              Save configuration
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
