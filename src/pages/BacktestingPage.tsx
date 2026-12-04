import { useMemo, useState, type ReactNode } from "react";
import {
  Activity,
  BarChart3,
  CheckCircle2,
  FlaskConical,
  Gauge,
  Layers,
  RefreshCw,
  Search,
  ShieldCheck,
  Target,
  TrendingDown,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useEvaluatePendingSnapshotsMutation, useGetPerformanceMetricsQuery, type MetricGroupDto } from "../api/adminApi";

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);

const label = (value: string) =>
  value
    .split("_")
    .map((word) => (word ? word[0] + word.slice(1).toLowerCase() : ""))
    .join(" ");

// Nothing evaluated yet means "no data", not a result of zero: show a dash instead.
const NO_DATA = "—";

type TileTone = "blue" | "emerald" | "amber" | "rose" | "violet";

function SummaryTile({
  name,
  value,
  sub,
  icon: Icon,
  tone = "blue",
  valueCls,
  barPct,
}: {
  name: string;
  value: ReactNode;
  sub?: string;
  icon: LucideIcon;
  tone?: TileTone;
  valueCls?: string;
  barPct?: number;
}) {
  const accentBar =
    tone === "emerald"
      ? "bg-emerald-500"
      : tone === "amber"
        ? "bg-amber-500"
        : tone === "rose"
          ? "bg-rose-500"
          : tone === "violet"
            ? "bg-violet-500"
            : "bg-[#2962ff]";

  const iconCls =
    tone === "emerald"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300"
      : tone === "amber"
        ? "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300"
        : tone === "rose"
          ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300"
          : tone === "violet"
            ? "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/35 dark:bg-violet-500/15 dark:text-violet-300"
            : "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-400";

  return (
    <article className="backtesting-metric-card flex flex-col justify-between overflow-hidden rounded-[18px] border border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)] transition-colors hover:border-blue-300 dark:border-[#272c38]/90 dark:bg-[#171b24] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.85)] dark:hover:border-[#363d4d]">
      <div className={`h-[3px] w-full shrink-0 ${accentBar}`} aria-hidden />
      <div className="flex flex-1 flex-col justify-between gap-2.5 p-4">
        <div className="flex items-center gap-2">
          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${iconCls}`}>
            <Icon size={14} aria-hidden />
          </span>
          <span className="truncate text-xs font-bold text-slate-600 dark:text-slate-300">{name}</span>
        </div>

        <div>
          <strong className={`block text-xl font-extrabold tracking-tight tabular-nums sm:text-[1.35rem] ${valueCls ?? "text-slate-950 dark:text-white"}`}>
            {value}
          </strong>
          {sub && <span className="mt-0.5 block text-[11px] font-medium text-slate-500 dark:text-slate-400">{sub}</span>}
          {barPct !== undefined && (
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#272c38]" aria-hidden>
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#2962ff] to-emerald-500"
                style={{ width: `${Math.min(100, Math.max(0, barPct))}%` }}
              />
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

function Breakdown({
  title,
  subtitle,
  rows,
  icon: Icon = BarChart3,
  searchable = false,
  scrollable = false,
}: {
  title: string;
  subtitle?: string;
  rows: MetricGroupDto[];
  icon?: LucideIcon;
  searchable?: boolean;
  scrollable?: boolean;
}) {
  const [search, setSearch] = useState("");
  const visibleRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!searchable || !q) return rows;
    return rows.filter((r) => label(r.category).toLowerCase().includes(q) || r.category.toLowerCase().includes(q));
  }, [rows, search, searchable]);

  return (
    <section className="backtesting-breakdown overflow-hidden rounded-[20px] border border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)] dark:border-[#272c38]/90 dark:bg-[#171b24] dark:shadow-[0_14px_34px_-16px_rgba(0,0,0,0.85)]">
      <div className="backtesting-breakdown-header flex flex-wrap items-center justify-between gap-3 border-0 border-b border-solid border-slate-200 bg-[#f4f7fc] px-5 py-3.5 dark:border-[#272c38] dark:bg-[#141820]">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-400">
            <Icon size={15} aria-hidden />
          </span>
          <div>
            <h2 className="m-0 text-sm font-extrabold text-slate-950 dark:text-white">{title}</h2>
            {subtitle && <p className="m-0 text-xs text-slate-600 dark:text-slate-400">{subtitle}</p>}
          </div>
        </div>

        <div className="backtesting-breakdown-tools flex items-center gap-2">
          {searchable && rows.length > 0 && (
            <div className="relative">
              <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter symbol…"
                aria-label={`Filter ${title}`}
                className="h-8 w-44 rounded-xl border border-slate-300 bg-white !pl-8 !pr-2.5 text-xs font-medium text-slate-900 outline-none placeholder:text-slate-500 focus:border-blue-500 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500/60"
              />
            </div>
          )}
          <span className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-slate-600 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-300">
            {visibleRows.length}
          </span>
        </div>
      </div>

      {visibleRows.length === 0 ? (
        <p className="m-0 px-5 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
          {rows.length === 0 ? "No evaluated observations yet." : "No matching categories."}
        </p>
      ) : (
        <div className={`backtesting-breakdown-scroll overflow-x-auto ${scrollable ? "max-h-[480px] overflow-y-auto" : ""}`}>
          <table className="w-full min-w-[540px] border-collapse text-left text-xs tabular-nums">
            <thead className={scrollable ? "sticky top-0 z-10" : ""}>
              <tr className="border-0 border-b border-solid border-slate-200 bg-slate-50 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:border-[#272c38] dark:bg-[#141820] dark:text-slate-400">
                <th className="px-5 py-3">Category</th>
                <th className="px-3 py-3 text-right">Setups</th>
                <th className="px-3 py-3 text-right">Closed</th>
                <th className="px-3 py-3 text-right">Win rate</th>
                <th className="px-3 py-3 text-right">Avg P&amp;L</th>
                <th className="px-5 py-3 text-right">Avg MFE / MAE</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => (
                <tr
                  key={row.category}
                  className="border-0 border-b border-solid border-slate-200/80 transition-colors last:border-b-0 hover:bg-slate-50 dark:border-[#272c38]/75 dark:hover:bg-[#1d222e]"
                >
                  <td className="px-5 py-2.5 font-bold text-slate-950 dark:text-white">
                    <strong>{label(row.category)}</strong>
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-slate-700 dark:text-slate-300">{row.totalSetups}</td>
                  <td className="px-3 py-2.5 text-right font-semibold text-slate-700 dark:text-slate-300">{row.closedTrades}</td>
                  {row.closedTrades === 0 ? (
                    <>
                      <td className="px-3 py-2.5 text-right text-slate-400 dark:text-slate-500">{NO_DATA}</td>
                      <td className="px-3 py-2.5 text-right text-slate-400 dark:text-slate-500">{NO_DATA}</td>
                      <td className="px-5 py-2.5 text-right text-slate-400 dark:text-slate-500">{NO_DATA}</td>
                    </>
                  ) : (
                    <>
                      <td
                        className={`px-3 py-2.5 text-right font-extrabold ${
                          row.winRatePercent >= 50 ? "text-emerald-600 dark:text-emerald-400" : "text-slate-800 dark:text-slate-200"
                        }`}
                      >
                        {row.winRatePercent.toFixed(1)}%
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-extrabold ${
                          row.avgRealizedPnl >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {money(row.avgRealizedPnl)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-2.5 text-right font-medium text-slate-600 dark:text-slate-300">
                        {money(row.avgMfe)} / {money(row.avgMae)}
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function BacktestingPage() {
  const { data, isLoading, error, refetch } = useGetPerformanceMetricsQuery();
  const [evaluate, evaluation] = useEvaluatePendingSnapshotsMutation();
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  const runEvaluation = async () => {
    try {
      const result = await evaluate(50).unwrap();
      setMessage({ text: `Evaluated ${result.evaluated} pending observations.`, ok: true });
      await refetch();
    } catch {
      setMessage({ text: "Evaluation failed. Check available candle history.", ok: false });
    }
  };

  if (isLoading) {
    return (
      <div data-dashboard-themed="true" className="min-h-full bg-[#eaeff7] p-6 dark:bg-[#0f1115]">
        <div className="mx-auto max-w-[1640px] space-y-4">
          <div className="h-14 w-72 animate-pulse rounded-2xl bg-white dark:bg-[#171b24]" />
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-[18px] bg-white dark:bg-[#171b24]" />
            ))}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Loading performance analytics…</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div data-dashboard-themed="true" className="min-h-full bg-[#eaeff7] p-6 dark:bg-[#0f1115]">
        <div className="mx-auto max-w-xl rounded-2xl border border-slate-300 bg-white p-8 text-center text-sm text-slate-700 shadow-sm dark:border-[#272c38] dark:bg-[#171b24] dark:text-slate-300">
          Performance analytics are available to administrators only.
        </div>
      </div>
    );
  }

  const o = data.overall;
  const evaluated = o.closedTradesCount > 0;

  return (
    <div
      data-dashboard-themed="true"
      className="backtesting-page min-h-full bg-[#eaeff7] pb-10 text-slate-900 transition-colors dark:bg-[#0f1115] dark:text-slate-100"
    >
      {/* ── TOP STATUS RIBBON ─────────────────────────────────────────────── */}
      <div className="border-0 border-b border-solid border-slate-300/90 bg-white px-4 py-2 text-xs text-slate-700 shadow-[0_1px_4px_rgba(15,23,42,0.04)] dark:border-[#272c38]/90 dark:bg-[#12151c] dark:text-slate-400 sm:px-6">
        <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2962ff]" aria-hidden />
              Rule-Engine Analytics · Expiry Evaluation
            </span>
            <span className="opacity-35">|</span>
            <span className="font-semibold tabular-nums">
              {o.closedTradesCount.toLocaleString("en-IN")} evaluated · {o.pendingEvaluationCount.toLocaleString("en-IN")} awaiting
            </span>
          </div>
          {data.computedAt && (
            <span className="rounded-full border border-slate-300 bg-slate-50 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 dark:border-[#272c38] dark:bg-[#171b24] dark:text-slate-300">
              Computed {new Date(data.computedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
            </span>
          )}
        </div>
      </div>

      <div className="page backtesting-content flex flex-col gap-5 pt-5">
        {/* ── HEADER ──────────────────────────────────────────────────────── */}
        <header className="backtesting-command flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-blue-700 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-400">
              <FlaskConical size={11} aria-hidden /> Strategy Verification
            </span>
            <h1 className="m-0 mt-1.5 text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white sm:text-[1.75rem]">
              Opportunity Performance
            </h1>
            <p className="m-0 mt-0.5 text-sm text-slate-600 dark:text-slate-300">
              Historical rule-engine observations and expiry-based evaluation — not live trading results.
            </p>
          </div>

          <button
            type="button"
            onClick={runEvaluation}
            disabled={evaluation.isLoading}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-[#2962ff] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw size={14} className={evaluation.isLoading ? "animate-spin" : ""} aria-hidden />
            {evaluation.isLoading ? "Evaluating…" : "Evaluate pending"}
          </button>
        </header>

        {message && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-2.5 text-xs font-bold ${
              message.ok
                ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300"
                : "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300"
            }`}
          >
            {message.text}
          </div>
        )}

        {/* ── KPI BENTO STRIP ─────────────────────────────────────────────── */}
        <section className="backtesting-metrics-grid grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6" aria-label="Overall metrics">
          <SummaryTile name="Total observations" value={o.totalSetupsGenerated} icon={Layers} tone="blue" />
          <SummaryTile name="Ready observations" value={o.readySetupsCount} icon={ShieldCheck} tone="emerald" />
          <SummaryTile
            name="Evaluated"
            value={o.closedTradesCount}
            sub={`${o.pendingEvaluationCount.toLocaleString("en-IN")} pending`}
            icon={CheckCircle2}
            tone="blue"
          />
          <SummaryTile
            name="Historical win rate"
            value={evaluated ? `${o.winRatePercent.toFixed(1)}%` : NO_DATA}
            sub={evaluated ? `${o.wins.toLocaleString("en-IN")}W · ${o.losses.toLocaleString("en-IN")}L` : undefined}
            icon={Target}
            tone={evaluated && o.winRatePercent >= 50 ? "emerald" : "amber"}
            barPct={evaluated ? o.winRatePercent : undefined}
          />
          <SummaryTile
            name="Total model P&L"
            value={evaluated ? money(o.totalRealizedPnl) : NO_DATA}
            sub={o.profitFactor !== null ? `Profit factor ${o.profitFactor.toFixed(2)}` : undefined}
            icon={o.totalRealizedPnl < 0 ? TrendingDown : Wallet}
            tone={!evaluated ? "blue" : o.totalRealizedPnl >= 0 ? "emerald" : "rose"}
            valueCls={
              !evaluated
                ? undefined
                : o.totalRealizedPnl >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
            }
          />
          <SummaryTile
            name="Avg MFE / MAE"
            value={evaluated ? `${money(o.avgMaxFavourableExcursion)} / ${money(o.avgMaxAdverseExcursion)}` : NO_DATA}
            sub="Excursion per closed setup"
            icon={Gauge}
            tone="violet"
          />
        </section>

        {/* ── BALANCED 2-COLUMN BREAKDOWN (ZERO EMPTY GAPS) ─────────────────── */}
        <div className="backtesting-breakdowns-grid grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <Breakdown
            title="By strategy"
            subtitle="Setup outcome distribution across strategy engines"
            rows={data.byStrategy}
            icon={Activity}
          />

          <div className="flex flex-col gap-5">
            <Breakdown title="By market regime" rows={data.byRegime} icon={TrendingUp} />
            <Breakdown title="By expiry distance" rows={data.byExpiryDistance} icon={Target} />
            <Breakdown title="By VIX environment" rows={data.byVixTier} icon={Gauge} />
          </div>
        </div>

        {/* ── FULL-WIDTH UNDERLYING TABLE WITH SEARCH & STICKY HEADER ───────── */}
        <Breakdown
          title="By underlying"
          subtitle="All tracked indices and stocks evaluated on expiry outcomes"
          rows={data.byUnderlying}
          icon={BarChart3}
          searchable
          scrollable
        />
      </div>
    </div>
  );
}
