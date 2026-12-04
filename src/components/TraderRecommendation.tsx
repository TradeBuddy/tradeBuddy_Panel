import { CheckCircle2, Clock, Sparkles, XCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { useGetTimeframesQuery } from "../api/radarApi";
import type { TimeframeAnalysisDto } from "../api/types";
import { useAppTheme } from "../features/theme/ThemeProvider";
import {
  ROLE_LABEL,
  VERDICT_LABEL,
  candleTime,
  dataStatusText,
  entryText,
  restrictionText,
  structureText,
  trendText,
  unusedTimeframeNote,
} from "../utils/timeframeRecommendation";

const fmt = (value: number) => value.toLocaleString("en-IN", { maximumFractionDigits: 2 });

function TimeframeRow({ tf, dark }: { tf: TimeframeAnalysisDto; dark: boolean }) {
  const read = tf.role === "entry" ? entryText(tf) : trendText({ ...tf, status: tf.quality.status });
  const structure = tf.quality.usable ? structureText(tf.structure) : null;
  const levels =
    tf.quality.usable && (tf.support !== null || tf.resistance !== null)
      ? `S ${tf.support !== null ? fmt(tf.support) : "—"} / R ${tf.resistance !== null ? fmt(tf.resistance) : "—"}`
      : null;

  const trendTone =
    tf.trend === "UP"
      ? dark
        ? "text-emerald-400"
        : "text-emerald-600"
      : tf.trend === "DOWN"
        ? dark
          ? "text-rose-400"
          : "text-rose-600"
        : dark
          ? "text-slate-100"
          : "text-slate-900";

  return (
    <li
      className={`rounded-xl border p-3 transition-colors ${
        !tf.quality.usable ? "border-dashed opacity-75" : ""
      } ${dark ? "border-[#272c38]/90 bg-[#090d16]" : "border-slate-200/90 bg-slate-50/75"}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
            dark ? "border-[#363d4d] bg-[#0f1522] text-slate-300" : "border-slate-200 bg-white text-slate-600"
          }`}
        >
          {ROLE_LABEL[tf.role]} · <strong className={dark ? "text-blue-400" : "text-blue-600"}>{tf.label}</strong>
        </span>
        <span className={`text-xs font-extrabold ${trendTone}`}>{read}</span>
      </div>

      {(structure || levels || tf.volatility === "HIGH") && (
        <div className={`mt-1.5 text-[11px] font-medium ${dark ? "text-slate-300" : "text-slate-700"}`}>
          {[structure, levels, tf.volatility === "HIGH" ? "volatile" : null].filter(Boolean).join(" · ")}
        </div>
      )}

      <div
        className={`mt-1 flex items-center gap-1 text-[10.5px] ${dark ? "text-slate-500" : "text-slate-400"}`}
        title={tf.quality.issues.join("\n") || undefined}
      >
        <Clock size={10} aria-hidden />
        <span>
          Last closed {candleTime(tf.timeframe, tf.lastClosedAt)} · {dataStatusText(tf.quality.status)}
        </span>
      </div>
    </li>
  );
}

function RuleList({
  title,
  items,
  kind,
  dark,
}: {
  title: string;
  items: string[];
  kind: "confirm" | "invalidate" | "support" | "conflict";
  dark: boolean;
}) {
  if (!items.length) return null;
  const isPositive = kind === "confirm" || kind === "support";
  return (
    <div
      className={`rounded-xl border px-3 py-2.5 ${
        isPositive
          ? dark
            ? "border-emerald-500/20 bg-emerald-500/5"
            : "border-emerald-200/80 bg-emerald-50/50"
          : dark
            ? "border-rose-500/20 bg-rose-500/5"
            : "border-rose-200/80 bg-rose-50/50"
      }`}
    >
      <span
        className={`mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider ${
          isPositive ? (dark ? "text-emerald-400" : "text-emerald-700") : dark ? "text-rose-400" : "text-rose-700"
        }`}
      >
        {isPositive ? <CheckCircle2 size={11} aria-hidden /> : <XCircle size={11} aria-hidden />}
        {title}
      </span>
      <ul className={`m-0 flex flex-col gap-1 pl-4 text-[11px] leading-snug ${dark ? "text-slate-300" : "text-slate-700"}`}>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Multi-timeframe trader recommendation formatted cleanly for both full-width and docked sidebars.
 */
export function TraderRecommendation({ symbol }: { symbol: string }) {
  const { dark } = useAppTheme();
  const { data, isLoading, isError } = useGetTimeframesQuery(symbol, { skipPollingIfUnfocused: true, pollingInterval: 30_000, skip: !symbol });

  if (isLoading) {
    return (
      <div className={`rounded-xl border px-3.5 py-4 text-xs ${dark ? "border-[#272c38] bg-[#090d16] text-slate-400" : "border-slate-200 bg-slate-50 text-slate-500"}`}>
        Reading your timeframes…
      </div>
    );
  }
  if (isError) {
    return (
      <div className={`rounded-xl border px-3.5 py-4 text-xs ${dark ? "border-[#272c38] bg-[#090d16] text-slate-400" : "border-slate-200 bg-slate-50 text-slate-500"}`}>
        Timeframe recommendation unavailable right now.
      </div>
    );
  }
  if (data === null) {
    return (
      <div className={`rounded-xl border px-3.5 py-4 text-xs ${dark ? "border-[#272c38] bg-[#090d16] text-slate-300" : "border-slate-200 bg-slate-50 text-slate-700"}`}>
        <Link to="/preferences" className={`font-semibold ${dark ? "text-blue-400" : "text-blue-600"}`}>
          Set your trader type
        </Link>{" "}
        to get a recommendation on the timeframes that fit how you trade.
      </div>
    );
  }
  if (!data) return null;

  const { decision } = data;
  const tone = decision.verdict === "BUY" ? "buy" : decision.verdict === "AVOID" ? "sell" : "watch";
  const biasWord = { BULLISH: "Bullish", BEARISH: "Bearish", NEUTRAL: "No clear trend", UNKNOWN: "Unknown" }[decision.bias];
  const alignmentWord = { ALIGNED: "all three agree", PARTIAL: "partly aligned", CONFLICT: "timeframes conflict", UNKNOWN: "alignment unknown" }[
    decision.alignment
  ];
  const restriction = restrictionText(decision);
  const unused = unusedTimeframeNote(data);
  const scorePct = Math.min(100, Math.max(0, decision.score));

  const badgeTone =
    tone === "buy"
      ? dark
        ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
        : "border-emerald-300 bg-emerald-50 text-emerald-700"
      : tone === "sell"
        ? dark
          ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
          : "border-rose-300 bg-rose-50 text-rose-700"
        : dark
          ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
          : "border-amber-300 bg-amber-50 text-amber-700";

  return (
    <div className="flex flex-col gap-3">
      {/* Verdict Header Card */}
      <div
        className={`rounded-2xl border p-3.5 ${
          dark ? "border-[#272c38]/90 bg-[#090d16]" : "border-slate-200/90 bg-slate-50/75"
        }`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <span className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider ${dark ? "text-blue-400" : "text-blue-600"}`}>
              <Sparkles size={10} aria-hidden />
              For you · {data.traderLabel} · {data.horizon}
            </span>
            <strong className={`mt-1 block text-sm font-extrabold leading-snug ${dark ? "text-slate-50" : "text-slate-900"}`}>
              {decision.summary}
            </strong>
          </div>
          <span className={`shrink-0 rounded-lg border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider ${badgeTone}`}>
            {VERDICT_LABEL[decision.verdict]}
          </span>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px]">
          <span className={dark ? "text-slate-400" : "text-slate-500"}>
            Horizon bias: <strong className={dark ? "text-slate-200" : "text-slate-800"}>{biasWord}</strong> · {alignmentWord}
          </span>
          <span
            className={`shrink-0 font-bold tabular-nums ${dark ? "text-slate-200" : "text-slate-800"}`}
            title="How well the three timeframes agree, weighted by role. A ranking between setups - not a chance of profit."
          >
            {decision.score}/100
          </span>
        </div>

        <svg viewBox="0 0 100 4" preserveAspectRatio="none" className="mt-1.5 block h-1 w-full overflow-hidden rounded-full" aria-hidden>
          <rect x="0" y="0" width="100" height="4" rx="2" fill={dark ? "#1e293b" : "#e2e8f0"} />
          <rect
            x="0"
            y="0"
            width={scorePct}
            height="4"
            rx="2"
            fill={tone === "buy" ? "#10b981" : tone === "sell" ? "#ef4444" : "#f59e0b"}
          />
        </svg>

        {restriction && <p className={`m-0 mt-2 text-[11px] font-medium ${dark ? "text-slate-300" : "text-slate-700"}`}>{restriction}</p>}
        {decision.provisional && (
          <p className={`m-0 mt-1.5 text-[10.5px] font-medium ${dark ? "text-amber-300/90" : "text-amber-700"}`}>
            Part of this rests on a candle still forming - it can change before that candle closes.
          </p>
        )}
      </div>

      {/* Multi-timeframe Stack */}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {data.timeframes.map((tf) => (
          <TimeframeRow key={tf.role} tf={tf} dark={dark} />
        ))}
      </ul>

      {unused && <p className={`m-0 text-[10.5px] ${dark ? "text-slate-500" : "text-slate-400"}`}>{unused}</p>}

      {/* Supporting / Conflicting / Confirm / Invalidate Rules */}
      <div className="flex flex-col gap-2">
        <RuleList title="Supporting" items={decision.supporting} kind="support" dark={dark} />
        <RuleList title="Against" items={decision.conflicting} kind="conflict" dark={dark} />
        {decision.verdict !== "BUY" && <RuleList title="What would confirm it" items={decision.confirmWhen} kind="confirm" dark={dark} />}
        <RuleList title="What would invalidate it" items={decision.invalidateWhen} kind="invalidate" dark={dark} />
      </div>

      <p className={`m-0 text-[10px] leading-relaxed ${dark ? "text-slate-500" : "text-slate-400"}`}>
        Read {candleTime("1minute", data.asOf)} from closed candles only. Judged for buying {symbol}; options setups on Radar are judged in their own direction. Not investment advice.
      </p>
    </div>
  );
}
