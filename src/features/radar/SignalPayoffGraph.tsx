import { useId } from "react";
import { ArrowDownRight, ArrowUpRight, Activity } from "lucide-react";
import type { StrategyType } from "../../api/types";
import type { Lean } from "./radarView";

export interface SignalLegTag {
  action: "BUY" | "SELL";
  optionType: string;
  strike?: number;
}

interface SignalPayoffGraphProps {
  strategy: StrategyType;
  lean: Lean;
  legs: SignalLegTag[];
  maxProfit: number | null;
  maxLoss: number | null;
  netPremium?: number | null;
  chancePct?: number | null;
  breakevens?: number[] | null;
  statusTone?: "ready" | "watch" | "weak" | "neutral";
  dark: boolean;
  compact?: boolean;
}

function buildCurvePath(strategy: StrategyType, lean: Lean): {
  line: string;
  posFill: string;
  negFill: string;
  buyPt: [number, number] | null;
  sellPt: [number, number] | null;
} {
  // SVG viewBox is 0 0 220 56, zero line y=30
  if (strategy === "BULL_PUT_SPREAD") {
    return {
      line: "M4 48 L58 48 L112 20 L216 14",
      posFill: "M82 30 L112 20 L216 14 L216 30 Z",
      negFill: "M4 30 L4 48 L58 48 L82 30 Z",
      buyPt: [58, 48],
      sellPt: [112, 20],
    };
  }
  if (strategy === "BEAR_CALL_SPREAD") {
    return {
      line: "M4 14 L108 20 L162 48 L216 48",
      posFill: "M4 14 L108 20 L134 30 L4 30 Z",
      negFill: "M134 30 L162 48 L216 48 L216 30 Z",
      sellPt: [108, 20],
      buyPt: [162, 48],
    };
  }
  if (strategy === "BULL_CALL_SPREAD") {
    return {
      line: "M4 46 L78 46 L142 14 L216 14",
      posFill: "M110 30 L142 14 L216 14 L216 30 Z",
      negFill: "M4 30 L4 46 L78 46 L110 30 Z",
      buyPt: [78, 46],
      sellPt: [142, 14],
    };
  }
  if (strategy === "BEAR_PUT_SPREAD") {
    return {
      line: "M4 14 L78 14 L142 46 L216 46",
      posFill: "M4 14 L78 14 L110 30 L4 30 Z",
      negFill: "M110 30 L142 46 L216 46 L216 30 Z",
      sellPt: [78, 14],
      buyPt: [142, 46],
    };
  }
  if (lean === "BULLISH") {
    return {
      line: "M4 46 L94 46 L216 10",
      posFill: "M148 30 L216 10 L216 30 Z",
      negFill: "M4 30 L4 46 L94 46 L148 30 Z",
      buyPt: [94, 46],
      sellPt: null,
    };
  }
  if (lean === "BEARISH") {
    return {
      line: "M4 10 L126 46 L216 46",
      posFill: "M4 10 L72 30 L4 30 Z",
      negFill: "M72 30 L126 46 L216 46 L216 30 Z",
      buyPt: [126, 46],
      sellPt: null,
    };
  }
  if (lean === "BIG_MOVE") {
    return {
      line: "M4 12 L110 47 L216 12",
      posFill: "M4 12 L58 30 L4 30 Z M162 30 L216 12 L216 30 Z",
      negFill: "M58 30 L110 47 L162 30 Z",
      buyPt: [110, 47],
      sellPt: null,
    };
  }
  // Range-bound / Iron Condor / Iron Butterfly / Hedge
  return {
    line: "M4 46 L48 46 L76 16 L144 16 L172 46 L216 46",
    posFill: "M62 30 L76 16 L144 16 L158 30 Z",
    negFill: "M4 30 L4 46 L48 46 L62 30 Z M158 30 L172 46 L216 46 L216 30 Z",
    sellPt: [76, 16],
    buyPt: [172, 46],
  };
}

/**
 * Compact visual Payoff + Buy/Sell Signal graph rendered directly inside Radar
 * and Past Opportunity cards so signal bias, entry/hedge strikes, and profit/loss
 * zones are immediately readable at a glance.
 */
export function SignalPayoffGraph({
  strategy,
  lean,
  legs,
  maxProfit,
  maxLoss,
  chancePct,
  breakevens,
  statusTone = "neutral",
  dark,
  compact = false,
}: SignalPayoffGraphProps) {
  const uid = useId().replace(/:/g, "");
  const curve = buildCurvePath(strategy, lean);

  const buyCount = legs.filter((l) => l.action === "BUY").length;
  const sellCount = legs.filter((l) => l.action === "SELL").length;
  const primaryAction =
    buyCount > 0 && sellCount > 0
      ? lean === "BEARISH"
        ? "SELL SPREAD"
        : "BUY / HEDGE"
      : sellCount > 0
        ? "SELL SIGNAL"
        : "BUY SIGNAL";

  const isBull = lean === "BULLISH";
  const isBear = lean === "BEARISH";
  const strokeMain =
    statusTone === "weak"
      ? "#f43f5e"
      : isBear
        ? "#fb7185"
        : isBull
          ? "#10b981"
          : "#2962ff";

  const rewardPct =
    maxProfit !== null && maxLoss !== null && maxProfit + maxLoss > 0
      ? Math.min(92, Math.max(8, Math.round((maxProfit / (maxProfit + maxLoss)) * 100)))
      : chancePct ?? 55;

  return (
    <div
      className={`rounded-xl border p-2.5 ${
        dark ? "border-[#272c38]/90 bg-[#12151c]" : "border-slate-200/90 bg-slate-50/75"
      }`}
    >
      {/* Signal Header Bar inside Graph */}
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[0.58rem] font-extrabold uppercase tracking-wider ${
              sellCount > 0 && buyCount === 0
                ? dark
                  ? "border-rose-500/45 bg-rose-500/15 text-rose-300"
                  : "border-rose-200 bg-rose-50 text-rose-700"
                : isBear
                  ? dark
                    ? "border-rose-500/45 bg-rose-500/15 text-rose-300"
                    : "border-rose-200 bg-rose-50 text-rose-700"
                  : dark
                    ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-300"
                    : "border-emerald-200 bg-emerald-50 text-emerald-700"
            }`}
          >
            {isBear ? (
              <ArrowDownRight size={10} aria-hidden />
            ) : isBull ? (
              <ArrowUpRight size={10} aria-hidden />
            ) : (
              <Activity size={10} aria-hidden />
            )}
            {primaryAction}
          </span>

          {legs.slice(0, 2).map((leg, i) => (
            <span
              key={i}
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[0.58rem] font-bold ${
                leg.action === "BUY"
                  ? dark
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-emerald-100 text-emerald-800"
                  : dark
                    ? "bg-rose-500/20 text-rose-300"
                    : "bg-rose-100 text-rose-800"
              }`}
            >
              {leg.action} {leg.optionType === "EQ" ? "EQ" : `${leg.strike ?? ""} ${leg.optionType}`}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-2 text-[0.58rem] font-bold tabular-nums">
          {breakevens && breakevens.length > 0 && (
            <span className={dark ? "text-slate-400" : "text-slate-500"}>
              BE {breakevens.map((b) => Math.round(b)).join(" / ")}
            </span>
          )}
          {chancePct !== null && chancePct !== undefined && (
            <span className={dark ? "text-blue-400" : "text-blue-700"}>Win {Math.round(chancePct)}%</span>
          )}
        </div>
      </div>

      {/* SVG Payoff Trajectory Curve */}
      <div className="relative">
        <svg
          viewBox="0 0 220 56"
          className={`block w-full overflow-visible ${compact ? "h-10" : "h-12"}`}
          preserveAspectRatio="none"
          aria-hidden
        >
          <defs>
            <linearGradient id={`${uid}-pos`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.04" />
            </linearGradient>
            <linearGradient id={`${uid}-neg`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.38" />
            </linearGradient>
          </defs>

          {/* Zero P&L Reference Line */}
          <line
            x1="2"
            y1="30"
            x2="218"
            y2="30"
            stroke={dark ? "rgba(148,163,184,0.28)" : "rgba(100,116,139,0.35)"}
            strokeWidth="1"
            strokeDasharray="3 3"
          />

          {/* Shaded Profit & Loss Zones */}
          <path d={curve.posFill} fill={`url(#${uid}-pos)`} />
          <path d={curve.negFill} fill={`url(#${uid}-neg)`} />

          {/* Main Payoff Curve */}
          <path
            d={curve.line}
            fill="none"
            stroke={strokeMain}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Highlighted BUY Marker */}
          {curve.buyPt && (
            <g>
              <circle cx={curve.buyPt[0]} cy={curve.buyPt[1]} r="5" fill="#10b981" fillOpacity="0.25" />
              <circle cx={curve.buyPt[0]} cy={curve.buyPt[1]} r="3" fill="#10b981" stroke="#0f1115" strokeWidth="1" />
            </g>
          )}

          {/* Highlighted SELL Marker */}
          {curve.sellPt && (
            <g>
              <circle cx={curve.sellPt[0]} cy={curve.sellPt[1]} r="5" fill="#f43f5e" fillOpacity="0.25" />
              <circle cx={curve.sellPt[0]} cy={curve.sellPt[1]} r="3" fill="#f43f5e" stroke="#0f1115" strokeWidth="1" />
            </g>
          )}
        </svg>

        {/* Corner Zone Labels */}
        <div className="mt-1 flex items-center justify-between text-[0.55rem] font-bold">
          <span className="inline-flex items-center gap-1 text-emerald-400">
            <i className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Profit zone
          </span>
          <div className={`mx-2 h-1 flex-1 overflow-hidden rounded-full ${dark ? "bg-slate-800" : "bg-slate-200"}`}>
            <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-blue-400" style={{ width: `${rewardPct}%` }} />
          </div>
          <span className="inline-flex items-center gap-1 text-rose-400">
            <i className="h-1.5 w-1.5 rounded-full bg-rose-400" /> Risk cap
          </span>
        </div>
      </div>
    </div>
  );
}
