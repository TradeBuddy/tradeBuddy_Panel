import { useState, type ReactNode } from "react";
import {
  AlertTriangle,
  BarChart3,
  ChevronDown,
  Database,
  FlaskConical,
  Info,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
  Target,
} from "lucide-react";
import {
  useBuildRealCloseQuotesMutation,
  useRunOptionsBacktestMutation,
  useRunRealPriceOptionsBacktestMutation,
  useValidateOptionsStrategiesMutation,
  type EdgeVerdict,
  type OptionsBacktestStats,
  type OptionsSymbolBacktestDto,
  type OptionsValidationDto,
  type RealPriceBacktestDto,
  type RealPriceGroupDto,
} from "../api/optionsBacktestApi";

/**
 * Admin > Options backtest: a view onto the existing options walk-forward backtest (nothing in the options engine
 * changes). P&L is % of the underlying's price per trade after costs, on MODELLED premiums (no historical option chains).
 */

const VERDICT_STYLE: Record<EdgeVerdict, string> = {
  EDGE: "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300",
  NO_EDGE: "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300",
  INCONCLUSIVE: "border-slate-300 bg-slate-100 text-slate-700 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-300",
};
const VERDICT_LABEL: Record<EdgeVerdict, string> = { EDGE: "Edge", NO_EDGE: "No edge", INCONCLUSIVE: "Inconclusive" };
const label = (s: string) =>
  s
    .split("_")
    .map((w) => (w ? w[0] + w.slice(1).toLowerCase() : ""))
    .join(" ");
const pct = (v: number | null | undefined, d = 3) => (v === null || v === undefined ? "—" : `${v > 0 ? "+" : ""}${v.toFixed(d)}%`);
const rate = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${(v * 100).toFixed(0)}%`);
const num = (v: number | null | undefined, d = 2) => (v === null || v === undefined ? "—" : v.toFixed(d));
const tone = (v: number | null | undefined) =>
  v === null || v === undefined || v === 0
    ? "text-slate-500 dark:text-slate-400"
    : v > 0
      ? "text-emerald-600 dark:text-emerald-400"
      : "text-rose-600 dark:text-rose-400";
const errText = (e: unknown) => (e as { message?: string })?.message ?? "Request failed";

function Verdict({ v, title }: { v: EdgeVerdict; title?: string }) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${VERDICT_STYLE[v]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {VERDICT_LABEL[v]}
    </span>
  );
}

function MetricPill({ labelText, value }: { labelText: string; value: ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-[#f4f7fc] px-3.5 py-2.5 dark:border-[#272c38] dark:bg-[#12151c]">
      <span className="block text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        {labelText}
      </span>
      <strong className="mt-0.5 block text-sm font-extrabold tabular-nums text-slate-950 dark:text-white">{value}</strong>
    </div>
  );
}

function StatsRow({ name, s, extra }: { name: string; s: OptionsBacktestStats; extra?: ReactNode }) {
  return (
    <tr className="border-0 border-b border-solid border-slate-200/80 transition-colors last:border-b-0 hover:bg-slate-50 dark:border-[#272c38]/75 dark:hover:bg-[#1d222e]">
      <td className="whitespace-nowrap px-4 py-2.5 font-bold text-slate-950 dark:text-white">{name}</td>
      {extra}
      <td className="px-3 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300">{s.trades}</td>
      <td className="px-3 py-2.5 text-right tabular-nums font-semibold text-slate-800 dark:text-slate-200">{rate(s.winRate)}</td>
      <td className={`px-3 py-2.5 text-right font-extrabold tabular-nums ${tone(s.expectancyPercent)}`}>{pct(s.expectancyPercent)}</td>
      <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-slate-700 dark:text-slate-300">{num(s.profitFactor)}</td>
      <td className="px-3 py-2.5 text-right tabular-nums text-slate-600 dark:text-slate-300">{pct(-Math.abs(s.maxDrawdownPercent), 2)}</td>
      <td className="px-3 py-2.5 text-right tabular-nums text-slate-600 dark:text-slate-300">{s.maxConsecutiveLosses}</td>
      <td className="px-3 py-2.5 text-right tabular-nums text-slate-600 dark:text-slate-300">{num(s.tStat)}</td>
      <td className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
        {s.lowSample ? "small sample" : ""}
      </td>
    </tr>
  );
}

const STATS_HEAD = (
  <>
    <th className="px-3 py-2.5 text-right">Trades</th>
    <th className="px-3 py-2.5 text-right">Win</th>
    <th className="px-3 py-2.5 text-right">Expectancy / trade</th>
    <th className="px-3 py-2.5 text-right">Profit factor</th>
    <th className="px-3 py-2.5 text-right">Max DD</th>
    <th className="px-3 py-2.5 text-right">Loss streak</th>
    <th className="px-3 py-2.5 text-right">t-stat</th>
    <th className="px-4 py-2.5" />
  </>
);

function AccordionCard({
  title,
  defaultOpen = false,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  return (
    <details
      open={defaultOpen}
      className="group overflow-hidden rounded-2xl border border-slate-300/90 bg-white dark:border-[#272c38] dark:bg-[#171b24]"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 bg-[#f4f7fc] px-4 py-3 text-xs font-extrabold text-slate-900 transition-colors hover:bg-slate-100 dark:bg-[#141820] dark:text-white dark:hover:bg-[#1a202c] [&::-webkit-details-marker]:hidden">
        <span>{title}</span>
        <ChevronDown size={14} className="text-slate-400 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="border-0 border-t border-solid border-slate-200 dark:border-[#272c38]">{children}</div>
    </details>
  );
}

function Assumptions({ items, warnings }: { items: string[]; warnings?: string[] }) {
  return (
    <AccordionCard title="Assumptions (read before trusting the numbers)" defaultOpen>
      <div className="p-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
        <ul className="m-0 list-disc space-y-1 pl-5">
          {items.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
        {warnings && warnings.length > 0 && (
          <ul className="m-0 mt-2.5 list-disc space-y-1 pl-5 font-semibold text-amber-700 dark:text-amber-300">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        )}
      </div>
    </AccordionCard>
  );
}

function ValidationResults({ data }: { data: OptionsValidationDto }) {
  const pc = data.pricingCheck?.overall;
  return (
    <div className="mt-5 flex flex-col gap-4">
      <div className="overflow-hidden rounded-2xl border border-slate-300/90 bg-white dark:border-[#272c38] dark:bg-[#171b24]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-0 border-b border-solid border-slate-200 bg-[#f4f7fc] text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:border-[#272c38] dark:bg-[#141820] dark:text-slate-400">
                <th className="px-4 py-3">Strategy</th>
                <th className="px-3 py-3">Verdict</th>
                <th className="px-3 py-3 text-right">Symbols +</th>
                {STATS_HEAD}
              </tr>
            </thead>
            <tbody>
              {data.strategies.map((s) => (
                <StatsRow
                  key={s.strategy}
                  name={label(s.strategy)}
                  s={s.pooled}
                  extra={
                    <>
                      <td className="px-3 py-2.5">
                        <Verdict v={s.verdict} title={s.reasons.join("; ")} />
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                        {s.symbolsPositive}/{s.symbolsTested}
                      </td>
                    </>
                  }
                />
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {data.untested.length > 0 && (
        <p className="m-0 text-xs text-slate-600 dark:text-slate-400">
          Not testable with this model: {data.untested.map(label).join(", ")}.
        </p>
      )}

      {data.recommendations.length > 0 && (
        <section className="rounded-2xl border border-slate-300/90 border-l-[4px] border-l-[#2962ff] bg-[#f4f7fc] p-4 text-xs dark:border-[#272c38] dark:border-l-[#2962ff] dark:bg-[#12151c]">
          <strong className="font-extrabold text-slate-950 dark:text-white">Recommendations</strong>{" "}
          <span className="text-slate-500 dark:text-slate-400">
            (never applied automatically — change the strategy config yourself if you agree)
          </span>
          <ul className="m-0 mt-2 list-disc space-y-1 pl-5 text-slate-700 dark:text-slate-300">
            {data.recommendations.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </section>
      )}

      <p className="m-0 rounded-xl border border-slate-200 bg-[#f4f7fc] px-3.5 py-2.5 text-xs text-slate-600 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-300">
        Model vs real option prices:{" "}
        {pc && pc.samples > 0
          ? `${pc.samples} recorded quotes · median error ${pct(pc.medianAbsErrorPercent, 1)} · bias ${pct(pc.meanBiasPercent, 1)}`
          : "no recorded option prices to compare yet - the modelled premiums are unchecked"}
        .
      </p>

      <AccordionCard title={`By symbol (${data.symbols.length})`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-0 border-b border-solid border-slate-200 bg-slate-50 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:border-[#272c38] dark:bg-[#141820] dark:text-slate-400">
                <th className="px-4 py-2.5">Symbol</th>
                <th className="px-3 py-2.5">Verdict</th>
                <th className="px-3 py-2.5 text-right">Daily bars</th>
                <th className="px-3 py-2.5 text-right">Trades</th>
                <th className="px-4 py-2.5 text-right">Expectancy</th>
              </tr>
            </thead>
            <tbody>
              {data.symbols.map((s) => (
                <tr
                  key={s.symbol}
                  className="border-0 border-b border-solid border-slate-200/80 last:border-b-0 dark:border-[#272c38]/75"
                >
                  <td className="px-4 py-2 font-bold text-slate-950 dark:text-white">{s.symbol}</td>
                  <td className="px-3 py-2">
                    <Verdict v={s.verdict} />
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-slate-600 dark:text-slate-300">{s.bars}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-slate-600 dark:text-slate-300">{s.trades}</td>
                  <td className={`px-4 py-2 text-right font-extrabold tabular-nums ${tone(s.expectancyPercent)}`}>
                    {pct(s.expectancyPercent)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </AccordionCard>

      <Assumptions items={data.assumptions} />
    </div>
  );
}

function SymbolResults({ data }: { data: OptionsSymbolBacktestDto }) {
  const o = data.outOfSample;
  return (
    <div className="mt-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <strong className="text-lg font-extrabold text-slate-950 dark:text-white">{data.symbol}</strong>
        <Verdict v={data.verdict.verdict} />
        <span className="text-xs text-slate-600 dark:text-slate-300">{data.verdict.reasons.join("; ")}</span>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        <MetricPill labelText="Daily bars" value={data.bars} />
        <MetricPill labelText="Walk-forward windows" value={data.windows.length} />
        <MetricPill labelText="Decisions" value={`${o.decisions} (${o.calls} calls)`} />
        <MetricPill labelText="Direction hit" value={rate(o.directionHitRate)} />
        <MetricPill labelText="Expected range hit" value={rate(o.expectedRangeHitRate)} />
        <MetricPill labelText="Brier score" value={num(o.brierScore, 3)} />
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-300/90 bg-white dark:border-[#272c38] dark:bg-[#171b24]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-0 border-b border-solid border-slate-200 bg-[#f4f7fc] text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:border-[#272c38] dark:bg-[#141820] dark:text-slate-400">
                <th className="px-4 py-3">Compared with</th>
                {STATS_HEAD}
              </tr>
            </thead>
            <tbody>
              <StatsRow name="The engine (out of sample)" s={o} />
              {data.baselines.map((b) => (
                <StatsRow key={b.name} name={`Baseline: ${label(b.name)}`} s={b.stats} />
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <AccordionCard title="By strategy" defaultOpen>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-0 border-b border-solid border-slate-200 bg-slate-50 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:border-[#272c38] dark:bg-[#141820] dark:text-slate-400">
                <th className="px-4 py-2.5">Strategy</th>
                {STATS_HEAD}
              </tr>
            </thead>
            <tbody>
              {Object.entries(data.byStrategy).map(([k, s]) => (
                <StatsRow key={k} name={label(k)} s={s} />
              ))}
            </tbody>
          </table>
        </div>
      </AccordionCard>

      <AccordionCard title="By market regime">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-0 border-b border-solid border-slate-200 bg-slate-50 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:border-[#272c38] dark:bg-[#141820] dark:text-slate-400">
                <th className="px-4 py-2.5">Regime</th>
                {STATS_HEAD}
              </tr>
            </thead>
            <tbody>
              {Object.entries(data.byRegime).map(([k, s]) => (
                <StatsRow key={k} name={label(k)} s={s} />
              ))}
            </tbody>
          </table>
        </div>
      </AccordionCard>

      <AccordionCard title='Calibration (predicted vs actual "up")'>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[460px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-0 border-b border-solid border-slate-200 bg-slate-50 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:border-[#272c38] dark:bg-[#141820] dark:text-slate-400">
                <th className="px-4 py-2.5">Predicted up</th>
                <th className="px-3 py-2.5 text-right">Decisions</th>
                <th className="px-3 py-2.5 text-right">Avg predicted</th>
                <th className="px-4 py-2.5 text-right">Actually up</th>
              </tr>
            </thead>
            <tbody>
              {data.calibration.map((c) => (
                <tr key={c.from} className="border-0 border-b border-solid border-slate-200/80 last:border-b-0 dark:border-[#272c38]/75">
                  <td className="px-4 py-2 font-semibold text-slate-900 dark:text-slate-100">
                    {rate(c.from)}–{rate(c.to)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-slate-700 dark:text-slate-300">{c.decisions}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-slate-700 dark:text-slate-300">{rate(c.predictedUp)}</td>
                  <td className="px-4 py-2 text-right font-bold tabular-nums text-slate-900 dark:text-white">{rate(c.realizedUp)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </AccordionCard>

      <AccordionCard title="Walk-forward windows">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-0 border-b border-solid border-slate-200 bg-slate-50 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:border-[#272c38] dark:bg-[#141820] dark:text-slate-400">
                <th className="px-4 py-2.5">Trained on</th>
                <th className="px-3 py-2.5">Tested on</th>
                <th className="px-3 py-2.5 text-right">Train hit</th>
                <th className="px-4 py-2.5 text-right">Validation hit</th>
              </tr>
            </thead>
            <tbody>
              {data.windows.map((w) => (
                <tr key={w.testFrom} className="border-0 border-b border-solid border-slate-200/80 last:border-b-0 dark:border-[#272c38]/75">
                  <td className="px-4 py-2 text-slate-700 dark:text-slate-300">
                    {w.trainFrom} → {w.trainTo}
                  </td>
                  <td className="px-3 py-2 text-slate-700 dark:text-slate-300">
                    {w.testFrom} → {w.testTo}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-slate-700 dark:text-slate-300">{rate(w.trainHitRate)}</td>
                  <td className="px-4 py-2 text-right font-bold tabular-nums text-slate-900 dark:text-white">{rate(w.validationHitRate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </AccordionCard>

      {data.overfitting.length > 0 && (
        <p className="m-0 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300">
          Overfitting flags: {data.overfitting.join("; ")}
        </p>
      )}
      <Assumptions items={data.assumptions} warnings={data.warnings} />
    </div>
  );
}

const SKIP_LABEL: Record<string, string> = {
  UNCERTAIN: "engine uncertain (no trade)",
  NO_RANGE: "no expected range",
  NO_CHAIN: "no usable quotes that day",
  NO_EXPIRY: "no expiry lasting to the exit day",
  NO_STRIKES: "recorded strikes couldn't form the structure",
  NO_EXIT_QUOTE: "no quote on the exit day",
  NO_BARS: "not enough daily history",
  TOO_RECENT: "exit day not reached yet",
};

function RealRow({ name, g }: { name: string; g: RealPriceGroupDto }) {
  return (
    <tr className="border-0 border-b border-solid border-slate-200/80 transition-colors last:border-b-0 hover:bg-slate-50 dark:border-[#272c38]/75 dark:hover:bg-[#1d222e]">
      <td className="whitespace-nowrap px-4 py-2.5 font-bold text-slate-950 dark:text-white">{name}</td>
      <td className="px-3 py-2.5">
        <Verdict v={g.verdict.verdict} title={g.verdict.reasons.join("; ")} />
      </td>
      <td className="px-3 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300">{g.real.trades}</td>
      <td className="px-3 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300">{rate(g.real.winRate)}</td>
      <td className={`px-3 py-2.5 text-right font-extrabold tabular-nums ${tone(g.real.expectancyPercent)}`}>
        {pct(g.real.expectancyPercent)}
      </td>
      <td className={`px-3 py-2.5 text-right font-semibold tabular-nums ${tone(g.modelled.expectancyPercent)}`}>
        {pct(g.modelled.expectancyPercent)}
      </td>
      <td className="px-3 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300">{num(g.real.profitFactor)}</td>
      <td
        className={`px-3 py-2.5 text-right tabular-nums ${tone(g.modelError.meanBiasPercent)}`}
        title="Real minus modelled P&L per trade, % of spot"
      >
        {pct(g.modelError.meanBiasPercent)}
      </td>
      <td className="px-4 py-2.5 text-right tabular-nums text-slate-600 dark:text-slate-300">
        {pct(g.modelError.meanAbsErrorPercent)}
      </td>
    </tr>
  );
}

function BuildCloses() {
  const [build, state] = useBuildRealCloseQuotesMutation();
  const d = state.data;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
      <button
        type="button"
        disabled={state.isLoading}
        onClick={() => void build()}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 transition-colors hover:border-blue-400 hover:text-blue-700 disabled:opacity-60 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-200 dark:hover:border-blue-500/50"
      >
        <RefreshCw size={12} className={state.isLoading ? "animate-spin" : ""} aria-hidden />
        {state.isLoading ? "Building…" : "Build closing prices now"}
      </button>
      {d && (
        <span className="text-slate-600 dark:text-slate-300">
          {d.built.length ? `Built ${d.built.map((b) => `${b.day} (${b.quotes} quotes, ${b.underlyings} underlyings)`).join(", ")}. ` : "Nothing new to build. "}
          Stored: {d.stats.days} day{d.stats.days === 1 ? "" : "s"}
          {d.stats.firstDay ? ` (${d.stats.firstDay} – ${d.stats.lastDay})` : ""}.
        </span>
      )}
      {state.isError && <span className="font-semibold text-rose-600 dark:text-rose-400">Build failed.</span>}
    </div>
  );
}

function RealResults({ data }: { data: RealPriceBacktestDto }) {
  const c = data.coverage;
  const skips = Object.entries(c.skipped).filter(([, n]) => n > 0);
  return (
    <div className="mt-5 flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <MetricPill labelText="Recorded trading days" value={c.recordedDays} />
        <MetricPill labelText="Underlyings w/ quotes" value={c.underlyingsWithQuotes} />
        <MetricPill labelText="Decisions" value={c.decisions} />
        <MetricPill labelText="Trades evaluated" value={`${c.trades} (${data.horizonDays}d)`} />
      </div>

      {c.recordedDays === 0 ? (
        <div className="rounded-2xl border border-slate-300/90 bg-[#f4f7fc] p-4 text-xs leading-relaxed text-slate-600 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-300">
          No real option prices are stored yet. Every trading day at 15:50 IST the app saves each near-the-money contract&apos;s closing bid/ask, so history builds up session by session. To build earlier days from archived minute snapshots, run on the server:{" "}
          <code className="rounded bg-white px-1.5 py-0.5 text-slate-900 dark:bg-[#171b24] dark:text-slate-100">
            npm run options:real-closes -- --backfill
          </code>
          .
          <BuildCloses />
        </div>
      ) : (
        <>
          <div className="overflow-hidden rounded-2xl border border-slate-300/90 bg-white dark:border-[#272c38] dark:bg-[#171b24]">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-0 border-b border-solid border-slate-200 bg-[#f4f7fc] text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:border-[#272c38] dark:bg-[#141820] dark:text-slate-400">
                    <th className="px-4 py-3">Strategy</th>
                    <th className="px-3 py-3">Verdict (real)</th>
                    <th className="px-3 py-3 text-right">Trades</th>
                    <th className="px-3 py-3 text-right">Win</th>
                    <th className="px-3 py-3 text-right">Real / trade</th>
                    <th className="px-3 py-3 text-right">Model said</th>
                    <th className="px-3 py-3 text-right">Profit factor</th>
                    <th className="px-3 py-3 text-right">Model bias</th>
                    <th className="px-4 py-3 text-right">Model error</th>
                  </tr>
                </thead>
                <tbody>
                  <RealRow name="All decisions" g={data.overall} />
                  {Object.entries(data.byStrategy).map(([k, g]) => (
                    <RealRow key={k} name={label(k)} g={g} />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="m-0 text-xs text-slate-500 dark:text-slate-400">
            Same decisions, priced two ways: real closing bid/ask vs the modelled backtest&apos;s Black-Scholes. Bias = real minus model (negative = the model was too optimistic).
          </p>
        </>
      )}

      {c.recordedDays > 0 && c.trades === 0 && (
        <p className="m-0 text-xs text-slate-600 dark:text-slate-300">
          No trades yet: each trade needs its entry day and an exit day {data.horizonDays} trading days later, both recorded. Results start once enough sessions are stored.
        </p>
      )}
      {c.recordedDays > 0 && <BuildCloses />}
      {c.quoteSources && c.recordedDays > 0 && (
        <p className="m-0 text-xs text-slate-500 dark:text-slate-400">
          Quotes: {c.quoteSources.rebuilt} rebuilt from the live feed&apos;s minute snapshots (underlying price from its own snapshot), {c.quoteSources.optionHistory} from existing option history.
        </p>
      )}
      {skips.length > 0 && (
        <p className="m-0 text-xs text-slate-600 dark:text-slate-400">
          Skipped: {skips.map(([k, n]) => `${n} ${SKIP_LABEL[k] ?? k}`).join(" · ")}.
        </p>
      )}
      {data.sampleTrades.length > 0 && (
        <AccordionCard title={`Latest trades with real leg prices (${Math.min(30, data.sampleTrades.length)})`}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-0 border-b border-solid border-slate-200 bg-slate-50 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:border-[#272c38] dark:bg-[#141820] dark:text-slate-400">
                  <th className="px-4 py-2.5">Symbol</th>
                  <th className="px-3 py-2.5">Entry → exit</th>
                  <th className="px-3 py-2.5">Strategy</th>
                  <th className="px-3 py-2.5">Legs (entry → exit)</th>
                  <th className="px-3 py-2.5 text-right">Real</th>
                  <th className="px-4 py-2.5 text-right">Model</th>
                </tr>
              </thead>
              <tbody>
                {data.sampleTrades.slice(0, 30).map((t, i) => (
                  <tr key={i} className="border-0 border-b border-solid border-slate-200/80 last:border-b-0 dark:border-[#272c38]/75">
                    <td className="px-4 py-2 font-bold text-slate-950 dark:text-white">{t.symbol}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-600 dark:text-slate-300">
                      {t.date} → {t.exitDate}
                    </td>
                    <td className="px-3 py-2 text-slate-800 dark:text-slate-200">{label(t.strategy)}</td>
                    <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                      {t.legs
                        .map((l) => `${l.action} ${l.strike}${l.optionType} ${l.entry}→${l.exit}${l.exitSource === "INTRINSIC" ? " (expiry)" : ""}`)
                        .join(", ")}
                    </td>
                    <td className={`px-3 py-2 text-right font-bold tabular-nums ${tone(t.pnlPercent)}`}>{pct(t.pnlPercent)}</td>
                    <td className="px-4 py-2 text-right tabular-nums text-slate-600 dark:text-slate-300">{pct(t.modelledPnlPercent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </AccordionCard>
      )}
      <Assumptions items={data.assumptions} />
    </div>
  );
}

const MODE_GUIDE = [
  {
    key: "ALL" as const,
    icon: Layers,
    title: "All strategies",
    desc: "Tests every strategy across all tracked indices & stocks to surface pooled expectancy, win rates, and edge verdicts.",
  },
  {
    key: "SYMBOL" as const,
    icon: BarChart3,
    title: "One symbol",
    desc: "Inspects walk-forward windows, probability calibration, market regimes, and baseline benchmarks for a single underlying.",
  },
  {
    key: "REAL" as const,
    icon: Database,
    title: "Real option prices",
    desc: "Re-runs the same decisions on stored 15:50 IST option chain closing bid/ask quotes to measure real vs Black-Scholes bias.",
  },
];

export function AdminOptionsBacktestPage() {
  const [mode, setMode] = useState<"ALL" | "SYMBOL" | "REAL">("ALL");
  const [symbol, setSymbol] = useState("NIFTY");
  const [horizon, setHorizon] = useState(5);
  const [validate, validation] = useValidateOptionsStrategiesMutation();
  const [runOne, single] = useRunOptionsBacktestMutation();
  const [runReal, real] = useRunRealPriceOptionsBacktestMutation();
  const busy = validation.isLoading || single.isLoading || real.isLoading;
  const error = mode === "ALL" ? validation.error : mode === "SYMBOL" ? single.error : real.error;

  const hasResult =
    (mode === "ALL" && Boolean(validation.data)) ||
    (mode === "SYMBOL" && Boolean(single.data)) ||
    (mode === "REAL" && Boolean(real.data));

  return (
    <div
      data-dashboard-themed="true"
      className="admin-options-backtest-page min-h-full bg-[#eaeff7] pb-10 text-slate-900 transition-colors dark:bg-[#0f1115] dark:text-slate-100"
    >
      {/* ── TOP STATUS RIBBON ─────────────────────────────────────────────── */}
      <div className="border-0 border-b border-solid border-slate-300/90 bg-white px-4 py-2 text-xs text-slate-700 shadow-[0_1px_4px_rgba(15,23,42,0.04)] dark:border-[#272c38]/90 dark:bg-[#12151c] dark:text-slate-400 sm:px-6">
        <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2962ff]" aria-hidden />
              Options Walk-Forward Engine · Read-Only Verification
            </span>
            <span className="opacity-35">|</span>
            <span className="font-semibold">
              Mode: {mode === "ALL" ? "All strategies" : mode === "SYMBOL" ? `Symbol (${symbol})` : "Real option prices"} · {horizon}d hold
            </span>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300">
            <ShieldCheck size={12} aria-hidden /> Engine untouched
          </span>
        </div>
      </div>

      <div className="page admin-options-backtest-content flex flex-col gap-5 pt-5">
        {/* ── COMMAND HERO HEADER ─────────────────────────────────────────── */}
        <header>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-blue-700 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-400">
            <FlaskConical size={11} aria-hidden /> Strategy Validation
          </span>
          <h1 className="m-0 mt-1.5 text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white sm:text-[1.75rem]">
            Options backtest
          </h1>
          <p className="m-0 mt-1 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Walk-forward test of the options prediction engine and strategies on daily history — each window tuned on the past and tested on the following unseen period. P&amp;L is % of the underlying&apos;s price per trade, after costs.
          </p>
        </header>

        {/* ── METHODOLOGY NOTE ────────────────────────────────────────────── */}
        <div
          role="note"
          className="flex items-start gap-3.5 rounded-2xl border border-slate-300/90 border-l-[4px] border-l-amber-500 bg-white px-4 py-3.5 text-xs leading-relaxed text-slate-700 shadow-sm dark:border-[#272c38] dark:border-l-amber-500 dark:bg-[#171b24] dark:text-slate-300"
        >
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300">
            <Info size={16} aria-hidden />
          </span>
          <p className="m-0">
            &quot;All strategies&quot; and &quot;One symbol&quot; use <strong className="font-extrabold text-slate-950 dark:text-white">modelled</strong> option premiums (Black-Scholes at realised volatility), so they&apos;re estimates. &quot;Real option prices&quot; re-runs the same decisions on the prices the app actually recorded — only as far back as recording goes.
          </p>
        </div>

        {/* ── BACKTEST WORKBENCH CARD ─────────────────────────────────────── */}
        <section className="admin-options-config overflow-hidden rounded-[20px] border border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)] dark:border-[#272c38]/90 dark:bg-[#171b24] dark:shadow-[0_14px_34px_-16px_rgba(0,0,0,0.85)]">
          <div className="admin-options-config-header flex flex-wrap items-center justify-between gap-3 border-0 border-b border-solid border-slate-200 bg-[#f4f7fc] px-5 py-3.5 dark:border-[#272c38] dark:bg-[#141820]">
            <div>
              <h2 className="m-0 text-sm font-extrabold text-slate-950 dark:text-white">Run configuration</h2>
              <p className="m-0 mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                Choose evaluation scope and holding horizon to execute a walk-forward validation run.
              </p>
            </div>
            <span className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-600 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-300">
              {mode === "REAL" ? "Recorded bid/ask" : "Black-Scholes estimate"}
            </span>
          </div>

          <div className="admin-options-config-body p-5">
            <div className="admin-options-run-controls flex flex-wrap items-end gap-3.5">
              {/* Segmented Mode Tabs */}
              <div>
                <span className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Backtest mode
                </span>
                <div
                  className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-300 bg-slate-100 p-1 dark:border-[#272c38] dark:bg-[#12151c]"
                  role="group"
                  aria-label="Mode"
                >
                  {(
                    [
                      ["ALL", "All strategies"],
                      ["SYMBOL", "One symbol"],
                      ["REAL", "Real option prices"],
                    ] as const
                  ).map(([value, text]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={mode === value}
                      onClick={() => setMode(value)}
                      className={`cursor-pointer rounded-lg border-0 px-3.5 py-1.5 text-xs font-extrabold transition-colors ${
                        mode === value
                          ? "bg-[#2962ff] text-white shadow-sm"
                          : "bg-transparent text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100"
                      }`}
                    >
                      {text}
                    </button>
                  ))}
                </div>
              </div>

              {mode === "SYMBOL" && (
                <label className="flex flex-col gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Symbol
                  <input
                    aria-label="Symbol"
                    value={symbol}
                    onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                    className="h-9 w-36 rounded-xl border border-slate-300 bg-[#f4f7fc] !px-3 text-xs font-bold text-slate-900 outline-none focus:border-blue-500 focus:bg-white dark:border-[#272c38] dark:bg-[#12151c] dark:text-white dark:focus:border-blue-500/60"
                  />
                </label>
              )}

              <label className="flex flex-col gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Holding days
                <input
                  aria-label="Holding days"
                  type="number"
                  min={1}
                  max={30}
                  value={horizon}
                  onChange={(e) => setHorizon(Math.min(30, Math.max(1, Number(e.target.value) || 5)))}
                  className="h-9 w-24 rounded-xl border border-slate-300 bg-[#f4f7fc] !px-3 text-xs font-bold tabular-nums text-slate-900 outline-none focus:border-blue-500 focus:bg-white dark:border-[#272c38] dark:bg-[#12151c] dark:text-white dark:focus:border-blue-500/60"
                />
              </label>

              <button
                type="button"
                disabled={busy || (mode === "SYMBOL" && !symbol.trim())}
                onClick={() =>
                  mode === "ALL"
                    ? void validate({ horizonDays: horizon })
                    : mode === "SYMBOL"
                      ? void runOne({ symbol: symbol.trim(), horizonDays: horizon })
                      : void runReal({ horizonDays: horizon })
                }
                className="inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-[#2962ff] px-5 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-55"
              >
                {busy ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Play size={13} aria-hidden />}
                {busy
                  ? "Running…"
                  : mode === "ALL"
                    ? "Validate all strategies"
                    : mode === "SYMBOL"
                      ? `Backtest ${symbol || "symbol"}`
                      : "Backtest on real prices"}
              </button>
            </div>

            {busy && (
              <div className="mt-5 flex items-center gap-3 rounded-2xl border border-blue-200 bg-blue-50/70 px-4 py-4 text-xs font-semibold text-blue-800 dark:border-blue-500/35 dark:bg-blue-500/10 dark:text-blue-200">
                <Loader2 size={16} className="shrink-0 animate-spin text-[#2962ff]" aria-hidden />
                <span>
                  Running the walk-forward test{mode === "ALL" ? " on every tracked underlying - this can take a minute" : ""}…
                </span>
              </div>
            )}

            {error ? (
              <div
                role="alert"
                className="mt-5 flex items-center gap-2.5 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300"
              >
                <AlertTriangle size={15} className="shrink-0" aria-hidden />
                <span>{errText(error)}</span>
              </div>
            ) : null}

            {mode === "ALL" && validation.data && !busy && <ValidationResults data={validation.data} />}
            {mode === "SYMBOL" && single.data && !busy && <SymbolResults data={single.data} />}
            {mode === "REAL" && real.data && !busy && <RealResults data={real.data} />}

            {!hasResult && !busy && (
              <div className="admin-options-strategy-grid mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
                {MODE_GUIDE.map(({ key, icon: Icon, title, desc }) => {
                  const selected = mode === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setMode(key)}
                      className={`flex cursor-pointer flex-col items-start gap-2 rounded-2xl border p-4 text-left transition-all ${
                        selected
                          ? "border-[#2962ff] bg-blue-50/75 ring-1 ring-[#2962ff]/25 dark:border-[#2962ff] dark:bg-blue-500/10"
                          : "border-slate-200 bg-[#f4f7fc] hover:border-slate-300 dark:border-[#272c38] dark:bg-[#12151c] dark:hover:border-[#363d4d]"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span
                          className={`flex h-8 w-8 items-center justify-center rounded-xl border ${
                            selected
                              ? "border-blue-300 bg-white text-blue-700 dark:border-blue-500/40 dark:bg-blue-500/20 dark:text-blue-300"
                              : "border-slate-200 bg-white text-slate-600 dark:border-[#272c38] dark:bg-[#171b24] dark:text-slate-400"
                          }`}
                        >
                          <Icon size={15} aria-hidden />
                        </span>
                        {selected && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#2962ff] px-2 py-0.5 text-[10px] font-extrabold text-white">
                            <Target size={10} aria-hidden /> Selected
                          </span>
                        )}
                      </div>
                      <strong className="text-xs font-extrabold text-slate-950 dark:text-white">{title}</strong>
                      <span className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">{desc}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
