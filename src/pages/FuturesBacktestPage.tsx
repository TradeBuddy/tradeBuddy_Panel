import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, ArrowDownUp, CheckCircle2, ChevronLeft, ChevronRight, CircleSlash, Database, Download, FlaskConical, History, Info, Loader2, Play, Square, Trash2, XCircle } from "lucide-react";
import {
  useCancelFuturesBacktestMutation, useDeleteFuturesBacktestMutation, useGetFuturesBacktestHistoryQuery, useGetFuturesBacktestQuery, useGetFuturesBacktestsQuery,
  useLoadFuturesBacktestHistoryMutation, useStartFuturesBacktestMutation,
  type BacktestGroupDto, type BacktestParamsDto, type BacktestRunDto, type BacktestRunSummaryDto, type BacktestSizing, type BacktestStrategyResultDto, type BacktestTradeDto,
  type FuturesProfile, type FuturesSegment, type HistoryCoverageDto,
} from "../api/futuresApi";
import { FuturesGuard, inr, pnlTone, rupees, titleCase } from "../features/futures/FuturesGuard";
import { EquityChart, MonthlyGrid } from "../features/futures/backtest/BacktestCharts";
import "../features/futures/backtest/backtest.css";

/**
 * Futures backtesting: runs the Futures Radar's own strategies over stored price history - entry at the next bar's
 * open, slippage, real charges, no look-ahead - and judges each strategy by what it would have earned after costs,
 * with a confidence interval and stability over time, not by win rate. Also loads the price history it needs.
 */

export const STRATEGIES: Array<{ id: string; name: string; note?: string }> = [
  { id: "FUT-01", name: "Trend Following" },
  { id: "FUT-02", name: "OI Buildup", note: "needs OI history" },
  { id: "FUT-03", name: "Trend Pullback" },
  { id: "FUT-04", name: "Resistance Breakout" },
  { id: "FUT-05", name: "Support Breakdown" },
  { id: "FUT-06", name: "VWAP Continuation", note: "intraday only" },
];
const STRATEGY_IDS = STRATEGIES.map((s) => s.id);
const STRATEGY_NAME = Object.fromEntries(STRATEGIES.map((s) => [s.id, s.name]));

const PROFILES: Array<{ id: FuturesProfile; label: string; frames: string; entry: "15minute" | "1hour" }> = [
  { id: "INTRADAY", label: "Intraday", frames: "15m entry · 1H · 4H", entry: "15minute" },
  { id: "SWING", label: "Swing", frames: "1H entry · 4H · daily", entry: "1hour" },
  { id: "POSITIONAL", label: "Positional", frames: "4H entry · daily · weekly", entry: "1hour" },
];
const PRESETS: Array<{ id: string; label: string; days: number | null }> = [
  { id: "ALL", label: "All history", days: null },
  { id: "2Y", label: "2Y", days: 730 },
  { id: "1Y", label: "1Y", days: 365 },
  { id: "6M", label: "6M", days: 182 },
  { id: "3M", label: "3M", days: 91 },
  { id: "1M", label: "1M", days: 30 },
];
const VERDICT: Record<BacktestStrategyResultDto["verdict"], { text: string; cls: string; icon: ReactNode }> = {
  PASS: { text: "Pass", cls: "pass", icon: <CheckCircle2 size={13} aria-hidden /> },
  FAIL: { text: "Fail", cls: "fail", icon: <XCircle size={13} aria-hidden /> },
  INSUFFICIENT_DATA: { text: "Too few trades", cls: "few", icon: <CircleSlash size={13} aria-hidden /> },
};
const EXIT_LABEL: Record<string, string> = { TARGET: "Target", STOP: "Stop-loss", AMBIGUOUS_STOP: "Stop (same bar as target)", TIME: "Time limit", SESSION_END: "Session close", END_OF_DATA: "End of data" };

const pct = (v: number | null | undefined, d = 0) => (v === null || v === undefined ? "—" : `${(v * 100).toFixed(d)}%`);
const signedPct = (v: number | null | undefined, d = 2) => (v === null || v === undefined ? "—" : `${v > 0 ? "+" : ""}${v.toFixed(d)}%`);
const r = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${v > 0 ? "+" : ""}${v.toFixed(2)}R`);
const num = (v: number | null | undefined, d = 2) => (v === null || v === undefined ? "—" : v.toFixed(d));
const dateOf = (iso: string | number | null | undefined) => (iso === null || iso === undefined ? "—" : new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }));
const dateTimeOf = (t: number) => new Date(t).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
const isoDay = (d: Date) => new Date(d.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
const months = (fromIso: string | null, toIso: string | null) => (fromIso && toIso ? Math.max(0, (Date.parse(toIso) - Date.parse(fromIso)) / (30.44 * 86_400_000)) : 0);
const errorText = (e: unknown, fallback: string) => (e as { message?: string })?.message ?? fallback;

// ---------------------------------------------------------------------------------------------------------------------
// Price history
// ---------------------------------------------------------------------------------------------------------------------

const INTERVAL_LABEL: Record<string, { label: string; use: string }> = {
  "15minute": { label: "15-minute", use: "Intraday entries" },
  "1hour": { label: "1-hour", use: "Swing entries · 4H bars" },
  day: { label: "Daily", use: "Swing trend · Positional" },
  week: { label: "Weekly", use: "Positional trend" },
};

function HistoryPanel({ coverage }: { coverage: HistoryCoverageDto | undefined }) {
  const [load, { isLoading }] = useLoadFuturesBacktestHistoryMutation();
  const [years, setYears] = useState(2);
  const [message, setMessage] = useState<string | null>(null);
  const job = coverage?.job;
  const maxMonths = Math.max(1, ...(coverage?.intervals ?? []).map((i) => months(i.allFrom, i.last)));

  const start = async (source: "SPOT" | "FUTURES" = "SPOT") => {
    setMessage(null);
    try {
      await load({ years, source }).unwrap();
    } catch (e) {
      setMessage(errorText(e, "Couldn't start loading history"));
    }
  };

  return (
    <section className="bt-card bt-history" aria-label="Price history">
      <header className="bt-card-head">
        <div>
          <h2><Database size={16} aria-hidden /> Price history</h2>
          <p>A backtest can only cover the candles stored here. Load more to test over years, not weeks.</p>
        </div>
        <div className="bt-history-load">
          <label className="bt-inline-field">
            <span>Load</span>
            <select value={years} onChange={(e) => setYears(Number(e.target.value))} aria-label="Years of history" disabled={job?.running}>
              <option value={1}>1 year</option><option value={2}>2 years</option><option value={3}>3 years</option>
            </select>
          </label>
          <button type="button" className="sb-btn sb-btn-outline sb-btn-sm" onClick={() => void start("SPOT")} disabled={isLoading || job?.running}>
            {job?.running ? <><Loader2 size={14} className="animate-spin" aria-hidden /> Loading…</> : <><History size={14} aria-hidden /> Load history</>}
          </button>
          <button type="button" className="sb-btn sb-btn-outline sb-btn-sm" onClick={() => void start("FUTURES")} disabled={isLoading || job?.running} title="Actual futures-contract candles with open interest for every listed contract (current, next, far month) - about 3 months each, from your own Upstox connection">
            <History size={14} aria-hidden /> Load futures contracts + OI
          </button>
        </div>
      </header>

      {job?.running && (
        <div className="bt-progress" role="status">
          <div className="bt-progress-bar"><i style={{ width: `${job.total ? (100 * job.done) / job.total : 0}%` }} /></div>
          <span>{job.done} of {job.total} steps · {job.current ?? "starting"} · {job.candlesStored.toLocaleString("en-IN")} candles saved. It continues if you leave this page.</span>
        </div>
      )}
      {!job?.running && job?.error && <p className="bt-alert" role="alert"><AlertTriangle size={14} aria-hidden /> {job.error}</p>}
      {!job?.running && !job?.error && job?.finishedAt && <p className="bt-ok" role="status"><CheckCircle2 size={14} aria-hidden /> History loaded {dateOf(job.finishedAt)}: {job.candlesStored.toLocaleString("en-IN")} candles saved{job.failedChunks ? `, ${job.failedChunks} requests failed (re-run to fill gaps)` : ""}.</p>}
      {message && <p className="bt-alert" role="alert"><AlertTriangle size={14} aria-hidden /> {message}</p>}

      <div className="bt-coverage">
        {(coverage?.intervals ?? []).map((i) => {
          const m = months(i.allFrom, i.last);
          return (
            <div key={i.interval} className="bt-coverage-row">
              <div className="bt-coverage-name"><strong>{INTERVAL_LABEL[i.interval]?.label ?? i.interval}</strong><small>{INTERVAL_LABEL[i.interval]?.use}</small></div>
              <div className="bt-coverage-bar" title={i.allFrom ? `All ${i.symbols} symbols from ${dateOf(i.allFrom)} to ${dateOf(i.last)}` : "No candles stored"}>
                <i style={{ width: `${Math.max(2, (100 * m) / maxMonths)}%` }} />
              </div>
              <div className="bt-coverage-span">{i.allFrom ? <>{dateOf(i.allFrom)} → {dateOf(i.last)} <em>{m >= 12 ? `${(m / 12).toFixed(1)} yr` : `${m.toFixed(1)} mo`}</em></> : "None stored"}</div>
            </div>
          );
        })}
        {!coverage && <p className="bt-empty">Checking stored history…</p>}
      </div>
      {coverage?.futures && (
        <div className="bt-coverage" aria-label="Futures-contract history">
          <p className="bt-empty">Actual futures contracts ({coverage.futures.contracts} listed). Backtests currently use the spot prices above as a stand-in; these real futures candles and their open interest are what OI and basis research needs. Expired contracts aren't available from this source.</p>
          {coverage.futures.intervals.map((i) => (
            <div key={i.interval} className="bt-coverage-row">
              <div className="bt-coverage-name"><strong>{INTERVAL_LABEL[i.interval]?.label ?? i.interval}</strong><small>{i.symbols} contracts · {i.withOpenInterest.toLocaleString("en-IN")} candles with OI</small></div>
              <div className="bt-coverage-span">{i.first ? <>{dateOf(i.first)} → {dateOf(i.last)} <em>{i.candles.toLocaleString("en-IN")} candles</em></> : "None stored"}</div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Run builder
// ---------------------------------------------------------------------------------------------------------------------

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="bt-field">
      <span className="bt-field-label">{label}</span>
      {children}
      {hint && <small className="bt-field-hint">{hint}</small>}
    </label>
  );
}

function RunBuilder({ coverage, running, onStarted }: { coverage: HistoryCoverageDto | undefined; running: boolean; onStarted: (id: string) => void }) {
  const [start, { isLoading: starting }] = useStartFuturesBacktestMutation();
  const [profile, setProfile] = useState<FuturesProfile>("SWING");
  const [preset, setPreset] = useState("ALL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [segment, setSegment] = useState<FuturesSegment | "">("");
  const [symbols, setSymbols] = useState("");
  const [strategies, setStrategies] = useState<string[]>(STRATEGY_IDS);
  const [capital, setCapital] = useState(500_000);
  const [sizing, setSizing] = useState<BacktestSizing>("FIXED_LOTS");
  const [lots, setLots] = useState(1);
  const [riskPercent, setRiskPercent] = useState(1);
  const [slippageBps, setSlippageBps] = useState(2);
  const [exitAtTarget, setExitAtTarget] = useState<1 | 2 | 3>(2);
  const [message, setMessage] = useState<string | null>(null);

  const entry = coverage?.intervals.find((i) => i.interval === PROFILES.find((p) => p.id === profile)!.entry);
  const available = entry?.allFrom ? months(entry.allFrom, entry.last) : 0;

  const pickPreset = (id: string) => {
    setPreset(id);
    const days = PRESETS.find((p) => p.id === id)?.days ?? null;
    if (days === null) {
      setFrom("");
      setTo("");
    } else {
      setFrom(isoDay(new Date(Date.now() - days * 86_400_000)));
      setTo(isoDay(new Date()));
    }
  };

  const run = async () => {
    setMessage(null);
    if (from && to && from > to) return setMessage("The start date is after the end date.");
    const list = symbols.split(/[\s,]+/).map((s) => s.trim().toUpperCase()).filter(Boolean);
    const body: BacktestParamsDto = {
      profile, strategies, capital, sizing, slippageBps, exitAtTarget,
      ...(sizing === "FIXED_LOTS" ? { lots } : { riskPercent }),
      ...(segment ? { segment } : {}),
      ...(list.length ? { symbols: list } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    };
    try {
      const created = await start(body).unwrap();
      onStarted(created.id);
    } catch (e) {
      setMessage(errorText(e, "Couldn't start the backtest"));
    }
  };

  return (
    <section className="bt-card bt-builder" aria-label="New backtest">
      <header className="bt-card-head"><div><h2><FlaskConical size={16} aria-hidden /> New backtest</h2><p>Same strategies, stops and targets as the live Futures Radar.</p></div></header>

      <div className="bt-step">
        <span className="bt-step-label">Trading style</span>
        <div className="bt-segmented" role="group" aria-label="Profile">
          {PROFILES.map((p) => (
            <button key={p.id} type="button" aria-pressed={profile === p.id} className={profile === p.id ? "active" : ""} onClick={() => setProfile(p.id)}>
              <strong>{p.label}</strong><small>{p.frames}</small>
            </button>
          ))}
        </div>
        <p className="bt-note">{entry?.allFrom ? `${available >= 12 ? `${(available / 12).toFixed(1)} years` : `${available.toFixed(1)} months`} of entry candles stored (from ${dateOf(entry.allFrom)}); the first weeks warm the indicators up.` : "No entry candles stored yet - load history above."}{available > 0 && available < 6 ? " Too short to judge a strategy - load more history." : ""}</p>
      </div>

      <div className="bt-step">
        <span className="bt-step-label">Period</span>
        <div className="bt-chips" role="group" aria-label="Period">
          {PRESETS.map((p) => <button key={p.id} type="button" aria-pressed={preset === p.id} className={preset === p.id ? "active" : ""} onClick={() => pickPreset(p.id)}>{p.label}</button>)}
        </div>
        <div className="bt-row">
          <Field label="From"><input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPreset("CUSTOM"); }} aria-label="From date" /></Field>
          <Field label="To"><input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPreset("CUSTOM"); }} aria-label="To date" /></Field>
        </div>
      </div>

      <div className="bt-step">
        <span className="bt-step-label">Instruments</span>
        <div className="bt-row">
          <Field label="Segment">
            <select value={segment} onChange={(e) => setSegment(e.target.value as FuturesSegment | "")} aria-label="Instruments">
              <option value="">Index + stock futures</option><option value="INDEX">Index futures</option><option value="STOCK">Stock futures</option>
            </select>
          </Field>
          <Field label="Only these symbols" hint="Optional, comma separated">
            <input value={symbols} onChange={(e) => setSymbols(e.target.value)} placeholder="e.g. NIFTY, RELIANCE" aria-label="Symbols" />
          </Field>
        </div>
      </div>

      <div className="bt-step">
        <span className="bt-step-label">Strategies</span>
        <div className="bt-strats">
          {STRATEGIES.map((s) => (
            <label key={s.id} className={`bt-strat${strategies.includes(s.id) ? " on" : ""}`}>
              <input type="checkbox" aria-label={s.id} checked={strategies.includes(s.id)} onChange={(e) => setStrategies(e.target.checked ? [...strategies, s.id] : strategies.filter((x) => x !== s.id))} />
              <span><strong>{s.id}</strong> {s.name}{s.note && <small> · {s.note}</small>}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="bt-step">
        <span className="bt-step-label">Money and execution</span>
        <div className="bt-row">
          <Field label="Starting capital (₹)"><input type="number" min={10_000} step={10_000} value={capital} onChange={(e) => setCapital(Number(e.target.value))} aria-label="Starting capital" /></Field>
          <Field label="Position size">
            <select value={sizing} onChange={(e) => setSizing(e.target.value as BacktestSizing)} aria-label="Position size">
              <option value="FIXED_LOTS">Fixed lots per trade</option><option value="RISK_PERCENT">Risk % of capital</option>
            </select>
          </Field>
          {sizing === "FIXED_LOTS"
            ? <Field label="Lots per trade"><input type="number" min={1} max={100} value={lots} onChange={(e) => setLots(Math.max(1, Number(e.target.value)))} aria-label="Lots per trade" /></Field>
            : <Field label="Risk per trade (%)" hint={`₹${Math.round((capital * riskPercent) / 100).toLocaleString("en-IN")} at the stop`}><input type="number" min={0.05} max={10} step={0.05} value={riskPercent} onChange={(e) => setRiskPercent(Number(e.target.value))} aria-label="Risk per trade" /></Field>}
        </div>
        <div className="bt-row">
          <Field label="Slippage (bps per fill)" hint="2 bps = 0.02%"><input type="number" min={0} max={100} value={slippageBps} onChange={(e) => setSlippageBps(Number(e.target.value))} aria-label="Slippage" /></Field>
          <Field label="Take profit at">
            <select value={exitAtTarget} onChange={(e) => setExitAtTarget(Number(e.target.value) as 1 | 2 | 3)} aria-label="Take profit at">
              <option value={1}>Target 1 (1R)</option><option value={2}>Target 2 (2R)</option><option value={3}>Target 3 (3R)</option>
            </select>
          </Field>
        </div>
      </div>

      {message && <p className="bt-alert" role="alert"><AlertTriangle size={14} aria-hidden /> {message}</p>}
      <button type="button" className="sb-btn sb-btn-primary bt-run" onClick={run} disabled={starting || running || strategies.length === 0}>
        {running ? "A backtest is running…" : starting ? "Starting…" : <><Play size={15} aria-hidden /> Run backtest</>}
      </button>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Runs
// ---------------------------------------------------------------------------------------------------------------------

const periodText = (p: BacktestParamsDto) => (p.from || p.to ? `${p.from ? dateOf(p.from) : "start"} – ${p.to ? dateOf(p.to) : "today"}` : "All history");

function RunsList({ runs, selected, onSelect }: { runs: BacktestRunSummaryDto[] | undefined; selected: string | null; onSelect: (id: string | null) => void }) {
  const [cancel] = useCancelFuturesBacktestMutation();
  const [remove] = useDeleteFuturesBacktestMutation();
  return (
    <section className="bt-card bt-runs" aria-label="Runs">
      <header className="bt-card-head"><div><h2><History size={16} aria-hidden /> Runs</h2><p>Newest first. Click one to see its results.</p></div></header>
      {runs && runs.length === 0 && <p className="bt-empty">No backtests yet - set one up and press Run.</p>}
      <ul className="bt-run-list">
        {(runs ?? []).map((x) => {
          const net = x.overall?.totalNet ?? null;
          return (
            <li key={x.id}>
              <button type="button" onClick={() => onSelect(x.id)} aria-pressed={selected === x.id} className={`bt-run-item${selected === x.id ? " active" : ""}`}>
                <span className="bt-run-top">
                  <strong>{titleCase(x.params.profile)}</strong>
                  <span className={`bt-status ${x.status.toLowerCase()}`}>{x.status === "DONE" ? "Done" : x.status === "RUNNING" ? "Running" : x.error === "Cancelled" ? "Cancelled" : titleCase(x.status)}</span>
                </span>
                <span className="bt-run-meta">{periodText(x.params)} · {new Date(x.createdAt).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}</span>
                {x.status === "DONE" && <span className="bt-run-meta">{x.overall?.trades ?? 0} trades · <span className={pnlTone(net)}>{rupees(net)}</span> · {x.passed ?? 0} passed</span>}
                {x.status === "RUNNING" && (
                  <span className="bt-progress-bar small"><i style={{ width: `${x.progress?.total ? (100 * x.progress.done) / x.progress.total : 5}%` }} /></span>
                )}
                {x.status === "FAILED" && x.error !== "Cancelled" && <span className="bt-run-meta text-loss">{x.error}</span>}
              </button>
              <span className="bt-run-actions">
                {x.status === "RUNNING"
                  ? <button type="button" className="bt-icon" aria-label="Cancel this backtest" title="Cancel" onClick={() => void cancel(x.id)}><Square size={13} /></button>
                  : <button type="button" className="bt-icon" aria-label="Delete this run" title="Delete" onClick={() => { void remove(x.id); if (selected === x.id) onSelect(null); }}><Trash2 size={13} /></button>}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------------------------------------------------

function Kpi({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string }) {
  return (
    <div className="bt-kpi">
      <span>{label}</span>
      <strong className={tone}>{value}</strong>
      {sub && <small>{sub}</small>}
    </div>
  );
}

function StrategyTable({ rows }: { rows: BacktestStrategyResultDto[] }) {
  return (
    <div className="bt-table-wrap">
      <table className="bt-table">
        <thead>
          <tr><th>Strategy</th><th>Verdict</th><th className="num">Trades</th><th className="num">Win rate</th><th className="num">Expectancy</th><th className="num">Profit factor</th><th className="num">Net</th><th className="num">Max DD</th><th className="num">Loss streak</th><th>Over time</th></tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const v = VERDICT[s.verdict];
            return (
              <tr key={`${s.strategyId}-${s.side}`}>
                <td className="nowrap">
                  <strong>{s.strategyId}</strong> {s.name} <span className={`bt-side ${s.side === "BUY" ? "buy" : "sell"}`}>{s.side}</span>
                  {!s.testable && <div className="bt-sub">needs OI history</div>}
                </td>
                <td>
                  <span className={`bt-verdict ${v.cls}`} title={s.reasons.join("; ")}>{v.icon}{v.text}</span>
                  {s.verdict === "FAIL" && <div className="bt-sub bt-reasons">{s.reasons[0]}</div>}
                </td>
                <td className="num">{s.metrics.trades}</td>
                <td className="num">{pct(s.metrics.winRate)}</td>
                <td className="num">
                  <span className={pnlTone(s.metrics.expectancyR)}>{r(s.metrics.expectancyR)}</span>
                  {s.metrics.expectancyRInterval && <div className="bt-sub nowrap" title="90% block-bootstrap interval of the expectancy">90%: {s.metrics.expectancyRInterval[0]} to {s.metrics.expectancyRInterval[1]}</div>}
                </td>
                <td className="num">{num(s.metrics.profitFactor)}</td>
                <td className={`num ${pnlTone(s.metrics.totalNet)}`}>{rupees(s.metrics.totalNet)}</td>
                <td className="num bt-dim">{rupees(s.metrics.maxDrawdown)}</td>
                <td className="num bt-dim">{s.metrics.maxConsecutiveLosses}</td>
                <td>
                  <span className="bt-folds" title={s.folds.map((f) => `${dateOf(f.from)}: ${f.trades} trades, ${f.expectancyR === null ? "—" : `${f.expectancyR}R`}`).join("\n")}>
                    {s.folds.map((f, k) => <i key={k} className={f.trades === 0 ? "none" : (f.expectancyR ?? 0) > 0 ? "pos" : "neg"} />)}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function GroupTable({ rows, label, limit }: { rows: BacktestGroupDto[]; label: string; limit?: number }) {
  const [all, setAll] = useState(false);
  const shown = limit && !all ? rows.slice(0, limit) : rows;
  return (
    <>
      <div className="bt-table-wrap">
        <table className="bt-table compact">
          <thead><tr><th>{label}</th><th className="num">Trades</th><th className="num">Win rate</th><th className="num">Expectancy</th><th className="num">Profit factor</th><th className="num">Net</th></tr></thead>
          <tbody>
            {shown.map((g) => (
              <tr key={g.key}>
                <td className="nowrap"><strong>{label === "Side" ? (g.key === "BUY" ? "Long" : "Short") : g.key}</strong></td>
                <td className="num">{g.trades}</td>
                <td className="num">{pct(g.winRate)}</td>
                <td className={`num ${pnlTone(g.expectancyR)}`}>{r(g.expectancyR)}</td>
                <td className="num">{num(g.profitFactor)}</td>
                <td className={`num ${pnlTone(g.net)}`}>{rupees(g.net)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {limit && rows.length > limit && <button type="button" className="bt-link" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${rows.length}`}</button>}
    </>
  );
}

type TradeSort = "exitTime" | "netPnl" | "rMultiple" | "symbol";
const PAGE = 25;

function toCsv(trades: BacktestTradeDto[]): string {
  const head = ["symbol", "strategy", "side", "lots", "lot_size", "entry_time", "entry_price", "exit_time", "exit_price", "exit_reason", "gross_pnl", "charges", "net_pnl", "r_multiple", "holding_bars", "mfe_r", "mae_r"];
  const iso = (t: number) => new Date(t).toISOString();
  const rows = trades.map((t) => [t.symbol, t.strategyId, t.side, t.lots ?? 1, t.lotSize, iso(t.entryTime), t.entryPrice, iso(t.exitTime), t.exitPrice, t.exitReason, t.grossPnl, t.charges, t.netPnl, t.rMultiple, t.holdingBars, t.mfeR, t.maeR]);
  return [head, ...rows].map((row) => row.join(",")).join("\n");
}

function TradeLog({ trades, truncated, runId }: { trades: BacktestTradeDto[]; truncated?: boolean; runId: string }) {
  const [strategy, setStrategy] = useState("");
  const [side, setSide] = useState("");
  const [result, setResult] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: TradeSort; dir: 1 | -1 }>({ key: "exitTime", dir: -1 });
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toUpperCase();
    const list = trades.filter((t) => (!strategy || t.strategyId === strategy) && (!side || t.side === side) && (!result || (result === "WIN" ? t.netPnl > 0 : t.netPnl <= 0)) && (!q || t.symbol.includes(q)));
    return [...list].sort((a, b) => {
      const av = a[sort.key];
      const bv = b[sort.key];
      return (typeof av === "string" ? av.localeCompare(bv as string) : (av as number) - (bv as number)) * sort.dir;
    });
  }, [trades, strategy, side, result, query, sort]);
  useEffect(() => setPage(1), [strategy, side, result, query, sort]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * PAGE, current * PAGE);
  const sortBy = (key: TradeSort) => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : -1 }));
  const th = (key: TradeSort, text: string, cls = "") => (
    <th className={cls} aria-sort={sort.key === key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button type="button" className="bt-sort" onClick={() => sortBy(key)}>{text}<ArrowDownUp size={11} aria-hidden /></button>
    </th>
  );
  const download = () => {
    const url = URL.createObjectURL(new Blob([toCsv(filtered)], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `futures-backtest-${runId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const strategiesIn = [...new Set(trades.map((t) => t.strategyId))].sort();

  return (
    <div className="bt-trades">
      <div className="bt-toolbar">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search symbol" aria-label="Search trades by symbol" />
        <select value={strategy} onChange={(e) => setStrategy(e.target.value)} aria-label="Filter by strategy">
          <option value="">All strategies</option>{strategiesIn.map((s) => <option key={s} value={s}>{s} {STRATEGY_NAME[s] ?? ""}</option>)}
        </select>
        <select value={side} onChange={(e) => setSide(e.target.value)} aria-label="Filter by side"><option value="">Long + short</option><option value="BUY">Long (BUY)</option><option value="SELL">Short (SELL)</option></select>
        <select value={result} onChange={(e) => setResult(e.target.value)} aria-label="Filter by result"><option value="">Wins + losses</option><option value="WIN">Winners</option><option value="LOSS">Losers</option></select>
        <span className="bt-toolbar-count">{filtered.length} of {trades.length} trades{truncated ? " (latest 5,000 kept)" : ""}</span>
        <button type="button" className="sb-btn sb-btn-outline sb-btn-sm" onClick={download} disabled={filtered.length === 0}><Download size={13} aria-hidden /> CSV</button>
      </div>
      <div className="bt-table-wrap">
        <table className="bt-table compact" aria-label="Trades">
          <thead>
            <tr>
              {th("symbol", "Symbol")}<th>Strategy</th><th>Side</th><th className="num">Lots</th><th>Entry</th><th>Exit</th><th>Exit reason</th>
              {th("netPnl", "Net P&L", "num")}{th("rMultiple", "R", "num")}<th className="num">Charges</th>{th("exitTime", "Closed", "num")}
            </tr>
          </thead>
          <tbody>
            {rows.map((t, k) => (
              <tr key={`${t.symbol}-${t.entryTime}-${t.strategyId}-${k}`}>
                <td><strong>{t.symbol}</strong></td>
                <td className="nowrap">{t.strategyId}</td>
                <td><span className={`bt-side ${t.side === "BUY" ? "buy" : "sell"}`}>{t.side === "BUY" ? "Long" : "Short"}</span></td>
                <td className="num">{t.lots ?? 1}</td>
                <td className="nowrap">{inr(t.entryPrice)} <span className="bt-dim">· {dateTimeOf(t.entryTime)}</span></td>
                <td className="nowrap">{inr(t.exitPrice)}</td>
                <td className="nowrap">{EXIT_LABEL[t.exitReason] ?? titleCase(t.exitReason)}</td>
                <td className={`num ${pnlTone(t.netPnl)}`}><strong>{rupees(t.netPnl)}</strong></td>
                <td className={`num ${pnlTone(t.rMultiple)}`}>{t.rMultiple.toFixed(2)}</td>
                <td className="num bt-dim">{rupees(t.charges)}</td>
                <td className="num nowrap bt-dim">{dateTimeOf(t.exitTime)}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={11} className="bt-empty">No trades match these filters.</td></tr>}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="bt-pager">
          <button type="button" onClick={() => setPage(current - 1)} disabled={current <= 1} aria-label="Previous page"><ChevronLeft size={13} /> Prev</button>
          <span>Page {current} of {pages}</span>
          <button type="button" onClick={() => setPage(current + 1)} disabled={current >= pages} aria-label="Next page">Next <ChevronRight size={13} /></button>
        </div>
      )}
    </div>
  );
}

function Panel({ title, sub, children, className = "" }: { title: string; sub?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`bt-card ${className}`} aria-label={title}>
      <header className="bt-card-head"><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div></header>
      {children}
    </section>
  );
}

function RunResults({ id }: { id: string }) {
  const { data: run } = useGetFuturesBacktestQuery(id, { pollingInterval: 4_000, skipPollingIfUnfocused: true });
  if (!run) return <section className="bt-card"><p className="bt-empty">Loading…</p></section>;
  const res = run.results;
  if (run.status === "RUNNING" || run.status === "QUEUED") {
    const p = res?.progress;
    return (
      <section className="bt-card bt-running" role="status">
        <Loader2 size={22} className="animate-spin" aria-hidden />
        <div><strong>Running…</strong><span>{p ? `${p.done} of ${p.total} symbols` : "Starting"}</span></div>
        <div className="bt-progress-bar"><i style={{ width: `${p?.total ? (100 * p.done) / p.total : 3}%` }} /></div>
      </section>
    );
  }
  if (run.status === "FAILED") return <section className="bt-card"><p className="bt-alert" role="alert"><AlertTriangle size={14} aria-hidden /> {run.error === "Cancelled" ? "This backtest was cancelled." : `Failed: ${run.error}`}</p></section>;
  if (!res?.overall || !res.byStrategy) return null;
  return <Results run={run} />;
}

function Results({ run }: { run: BacktestRunDto }) {
  const res = run.results!;
  const o = res.overall!;
  const pf = res.portfolio;
  const counts = { PASS: 0, FAIL: 0, INSUFFICIENT_DATA: 0 } as Record<BacktestStrategyResultDto["verdict"], number>;
  for (const s of res.byStrategy ?? []) counts[s.verdict] += 1;
  const capital = res.sizing?.capital ?? pf?.startingCapital ?? 500_000;
  const skipped = res.skippedEntries;
  const trades = res.trades ?? res.sampleTrades ?? [];
  const best = counts.PASS > 0 ? "pass" : counts.FAIL > 0 ? "fail" : "few";

  return (
    <div className="bt-results">
      <section className={`bt-card bt-verdict-banner ${best}`} aria-label="Summary">
        <div>
          <span className="bt-eyebrow">{titleCase(run.params.profile)} · {res.period ? `${dateOf(res.period.from)} – ${dateOf(res.period.to)}` : periodText(run.params)} · {res.symbolsTested}/{res.symbolsRequested} symbols</span>
          <h2>{counts.PASS > 0 ? `${counts.PASS} strateg${counts.PASS === 1 ? "y" : "ies"} passed` : counts.FAIL > 0 ? "No strategy passed on this data" : "Not enough trades to judge yet"}</h2>
          <p>
            {res.sizing ? (res.sizing.mode === "RISK_PERCENT" ? `Sized to risk ${res.sizing.riskPercent}% (₹${Math.round(res.sizing.riskBudget ?? 0).toLocaleString("en-IN")}) per trade` : `${res.sizing.lots} lot${res.sizing.lots === 1 ? "" : "s"} per trade`) : "1 lot per trade"}
            {" "}on ₹{capital.toLocaleString("en-IN")}{res.settings ? ` · ${res.settings.backtest.slippageBps} bps slippage · exits at target ${res.settings.backtest.exitAtTarget}` : ""}. All figures after charges.
          </p>
        </div>
        <div className="bt-verdict-counts">
          <span className="pass"><CheckCircle2 size={14} aria-hidden /> {counts.PASS} pass</span>
          <span className="fail"><XCircle size={14} aria-hidden /> {counts.FAIL} fail</span>
          <span className="few"><CircleSlash size={14} aria-hidden /> {counts.INSUFFICIENT_DATA} too few</span>
        </div>
      </section>

      <div className="bt-kpis">
        <Kpi label="Net P&L" value={rupees(pf?.netPnl ?? o.totalNet)} tone={pnlTone(pf?.netPnl ?? o.totalNet)} sub={pf ? `${signedPct(pf.returnPct)} on capital` : undefined} />
        <Kpi label="CAGR" value={pf?.cagrPct === null || pf?.cagrPct === undefined ? "—" : signedPct(pf.cagrPct, 1)} tone={pnlTone(pf?.cagrPct)} sub={pf && pf.cagrPct === null ? "needs 30+ days" : pf ? `over ${pf.days} days` : undefined} />
        <Kpi label="Max drawdown" value={rupees(-(pf?.maxDrawdown ?? o.maxDrawdown))} tone="text-loss" sub={pf ? `${pf.maxDrawdownPct.toFixed(2)}% from peak` : undefined} />
        <Kpi label="Profit factor" value={num(o.profitFactor)} tone={o.profitFactor !== null && o.profitFactor >= 1 ? "text-profit" : "text-loss"} sub={pf?.payoffRatio ? `avg win / loss ${pf.payoffRatio.toFixed(2)}x` : undefined} />
        <Kpi label="Win rate" value={pct(o.winRate, 1)} sub={`${o.wins} won · ${o.losses} lost`} />
        <Kpi label="Expectancy" value={r(o.expectancyR)} tone={pnlTone(o.expectancyR)} sub={o.expectancyRInterval ? `90%: ${o.expectancyRInterval[0]} to ${o.expectancyRInterval[1]}R` : `${rupees(o.netExpectancy)} per trade`} />
        <Kpi label="Trades" value={o.trades.toLocaleString("en-IN")} sub={pf?.tradesPerMonth ? `${pf.tradesPerMonth.toFixed(1)} a month` : undefined} />
        <Kpi label="Charges paid" value={rupees(o.totalCharges)} sub={pf?.averageHoldingDays !== null && pf?.averageHoldingDays !== undefined ? `avg hold ${pf.averageHoldingDays < 1 ? `${(pf.averageHoldingDays * 24).toFixed(1)} h` : `${pf.averageHoldingDays.toFixed(1)} d`}` : undefined} />
      </div>

      {res.equity && (
        <Panel title="Equity curve" sub={`From ₹${capital.toLocaleString("en-IN")} - each step is a trade closing. The band below is the drawdown from the running peak.`}>
          <EquityChart points={res.equity} capital={capital} />
        </Panel>
      )}

      <Panel title="Strategy verdicts" sub="Pass needs positive expectancy after costs, profit factor at least 1.3, the 90% interval above zero, positive in most periods, and 30+ trades. Hover a verdict for every reason.">
        <StrategyTable rows={res.byStrategy ?? []} />
      </Panel>

      {res.monthly && <Panel title="Monthly returns" sub="Net P&L as % of starting capital, by the month trades closed."><MonthlyGrid months={res.monthly} /></Panel>}

      <div className="bt-grid-2">
        {res.bySide && res.bySide.length > 0 && <Panel title="Long vs short"><GroupTable rows={res.bySide} label="Side" /></Panel>}
        <Panel title="How trades ended">
          <ul className="bt-exits">
            {Object.entries(o.exitReasons).sort((a, b) => b[1] - a[1]).map(([reason, count]) => (
              <li key={reason}>
                <span>{EXIT_LABEL[reason] ?? titleCase(reason)}</span>
                <span className="bt-exit-bar"><i className={reason === "TARGET" ? "pos" : reason.includes("STOP") ? "neg" : ""} style={{ width: `${(100 * count) / Math.max(1, o.trades)}%` }} /></span>
                <strong>{count}</strong>
              </li>
            ))}
            {Object.keys(o.exitReasons).length === 0 && <li className="bt-empty">No trades.</li>}
          </ul>
        </Panel>
      </div>

      {res.bySymbol && res.bySymbol.length > 0 && <Panel title="By symbol" sub="Best to worst by net P&L."><GroupTable rows={res.bySymbol} label="Symbol" limit={10} /></Panel>}

      <Panel title="Trade log" sub="Every simulated trade - filter, sort, and download as CSV.">
        <TradeLog trades={trades} truncated={res.tradesTruncated} runId={run.id} />
      </Panel>

      <Panel title="How to read this" className="bt-notes">
        {skipped && (
          <p className="bt-note"><Info size={13} aria-hidden /> Signals not taken: {skipped.outsideEntryRange} opened outside the entry range (no chasing), {skipped.rewardRisk} failed reward-to-risk, {skipped.overnight} would have carried an intraday trade overnight{skipped.tooLargeForCapital ? `, ${skipped.tooLargeForCapital} risked more than your per-trade budget in a single lot` : ""}.</p>
        )}
        {res.assumptions && (
          <details open>
            <summary>Assumptions (read before trusting the numbers)</summary>
            <ul>{res.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>
          </details>
        )}
      </Panel>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------

function BacktestContent() {
  const { data: runs } = useGetFuturesBacktestsQuery(undefined, { pollingInterval: 4_000, skipPollingIfUnfocused: true });
  const { data: coverage } = useGetFuturesBacktestHistoryQuery(undefined, { pollingInterval: 5_000, skipPollingIfUnfocused: true });
  const [selected, setSelected] = useState<string | null>(null);
  const running = !!runs?.some((x) => x.status === "RUNNING" || x.status === "QUEUED");

  useEffect(() => {
    if (!selected && runs?.length) setSelected(runs[0].id);
  }, [runs, selected]);

  return (
    <div className="page bt-page">
      <header className="bt-header">
        <span className="bt-eyebrow">Futures · Strategy lab</span>
        <h1>Backtest</h1>
        <p>Replays the Futures Radar&apos;s own strategies over real price history - entry at the next bar&apos;s open, slippage and real charges, no peeking ahead - and judges each by what it would have earned after costs, not by win rate.</p>
      </header>

      <HistoryPanel coverage={coverage} />

      <div className="bt-layout">
        <RunBuilder coverage={coverage} running={running} onStarted={setSelected} />
        <RunsList runs={runs} selected={selected} onSelect={setSelected} />
      </div>

      {selected && <RunResults id={selected} />}
      <p className="bt-disclaimer">Backtests show how rules behaved on past prices - not what they will do next. Futures use margin and can lose more than the stop in a gap. Not investment advice.</p>
    </div>
  );
}

export function FuturesBacktestPage() {
  return <FuturesGuard feature="FUTURES_BACKTEST_ENABLED"><BacktestContent /></FuturesGuard>;
}
