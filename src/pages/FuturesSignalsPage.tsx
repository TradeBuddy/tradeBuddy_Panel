import { useMemo, useState } from "react";
import { Columns3, Download, History, RotateCcw } from "lucide-react";
import {
  downloadSignalExport, useGetFuturesSignalAnalyticsQuery, useGetFuturesSignalHealthQuery, useGetFuturesSignalQuery, useGetFuturesSignalsQuery,
  type SignalDetailDto, type SignalFiltersDto, type SignalGroupDto, type SignalRowDto, type SignalSummaryDto,
} from "../api/futuresApi";
import { Dialog } from "../components/Dialog";
import { FuturesGuard, titleCase } from "../features/futures/FuturesGuard";

/**
 * Futures signal history & performance. Every row is a HYPOTHETICAL evaluation of a published signal on its own
 * futures contract's candles (entry only when price traded in the entry zone; charges estimated) - not a paper or
 * real trade. Summaries always cover the full filtered set, with the sample size shown; nothing is a probability.
 */

const NA = "N/A";
const n2 = (v: number | null | undefined, d = 2) => (v === null || v === undefined ? NA : v.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d }));
const rs = (v: number | null | undefined) => (v === null || v === undefined ? NA : `${v < 0 ? "−" : ""}₹${Math.round(Math.abs(v)).toLocaleString("en-IN")}`);
const pc = (v: number | null | undefined) => (v === null || v === undefined ? NA : `${v}%`);
const rr = (v: number | null | undefined) => (v === null || v === undefined ? NA : `${v > 0 ? "+" : ""}${v.toFixed(2)}R`);
const tone = (v: number | null | undefined) => (v === null || v === undefined || v === 0 ? "text-ink-muted" : v > 0 ? "text-profit" : "text-loss");
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : NA);
const dur = (m: number | null) => (m === null ? NA : m < 60 ? `${m}m` : m < 1440 ? `${(m / 60).toFixed(1)}h` : `${(m / 1440).toFixed(1)}d`);
const OUTCOME_TONE: Record<string, string> = { T1_HIT: "text-profit", T2_HIT: "text-profit", T3_HIT: "text-profit", TIMEOUT_PROFIT: "text-profit", STOP_LOSS_HIT: "text-loss", TRAILING_STOP_HIT: "text-loss", TIMEOUT_LOSS: "text-loss", AMBIGUOUS: "text-warn", NO_DATA: "text-ink-faint", INVALIDATED: "text-ink-faint", EXPIRED_UNTRIGGERED: "text-ink-faint" };

type ColKey = keyof SignalRowDto;
const DEFAULT_COLS: ColKey[] = ["issuedAt", "instrument", "expiry", "profile", "direction", "strategyId", "suggestedEntry", "stopLoss", "target1", "target2", "target3", "confidence", "entryStatus", "highestTarget", "outcome", "exitPrice", "holdingMinutes", "grossR", "netR", "netPnl"];
const EXTRA_COLS: ColKey[] = ["id", "contract", "spotAtIssue", "futuresAtIssue", "entryAt", "entryPrice", "exitAt", "deadline", "lotSize", "lots", "riskPerUnit", "riskPerLot", "rrT1", "rrT2", "rrT3", "grossPnl", "charges", "slippageCost", "mfeR", "maeR", "mfePoints", "maePoints", "marketRegime", "reasonCode", "dataTimeframe", "lastEvaluatedAt"];
const COL_LABEL: Partial<Record<ColKey, string>> = {
  issuedAt: "Issued", instrument: "Instrument", expiry: "Expiry", profile: "Profile", direction: "Side", strategyId: "Strategy", suggestedEntry: "Entry", stopLoss: "Stop", target1: "T1", target2: "T2", target3: "T3",
  confidence: "Score", entryStatus: "Entry status", highestTarget: "Best target", outcome: "Outcome", exitPrice: "Exit", holdingMinutes: "Held", grossR: "Gross R", netR: "Net R", netPnl: "Est. net P&L",
  id: "Signal ID", contract: "Contract", spotAtIssue: "Spot at issue", futuresAtIssue: "Futures at issue", entryAt: "Entry time", entryPrice: "Entry fill", exitAt: "Exit time", deadline: "Deadline",
  lotSize: "Lot", lots: "Lots", riskPerUnit: "Risk/unit", riskPerLot: "Risk/lot", rrT1: "R:R T1", rrT2: "R:R T2", rrT3: "R:R T3", grossPnl: "Gross P&L", charges: "Charges", slippageCost: "Slippage",
  mfeR: "MFE R", maeR: "MAE R", mfePoints: "MFE pts", maePoints: "MAE pts", marketRegime: "Regime", reasonCode: "Data / reason", dataTimeframe: "Candles", lastEvaluatedAt: "Last evaluated",
};
const SORTABLE: Partial<Record<ColKey, string>> = { issuedAt: "issuedAt", instrument: "instrument", confidence: "confidence", netR: "netR", netPnl: "netPnl" };

function cellOf(r: SignalRowDto, c: ColKey) {
  const v = r[c];
  switch (c) {
    case "issuedAt": case "entryAt": case "exitAt": case "deadline": case "lastEvaluatedAt": return when(v as string | null);
    case "strategyId": return `${r.strategyId} v${r.strategyVersion}`;
    case "direction": return <span className={r.direction === "BUY" ? "font-bold text-profit" : "font-bold text-loss"}>{r.direction}</span>;
    case "suggestedEntry": return `${n2(r.entryMin)}–${n2(r.entryMax)}`;
    case "confidence": return v === null ? NA : Number(v).toFixed(0);
    case "entryStatus": return titleCase(String(v));
    case "highestTarget": return r.highestTarget ? `T${r.highestTarget}` : "—";
    case "outcome": return <span className={`font-semibold ${OUTCOME_TONE[r.outcome] ?? "text-ink"}`}>{titleCase(r.outcome)}</span>;
    case "holdingMinutes": return dur(r.holdingMinutes);
    case "grossR": case "netR": case "mfeR": case "maeR": return <span className={c === "maeR" ? "" : tone(v as number | null)}>{rr(v as number | null)}</span>;
    case "netPnl": case "grossPnl": case "charges": case "slippageCost": case "riskPerLot": return <span className={c === "netPnl" || c === "grossPnl" ? tone(v as number | null) : ""}>{rs(v as number | null)}</span>;
    case "reasonCode": return v ? titleCase(String(v)) : "OK";
    case "profile": case "marketRegime": return v ? titleCase(String(v)) : NA;
    default: return typeof v === "number" ? n2(v) : v === null || v === undefined ? NA : String(v);
  }
}

const load = <T,>(key: string, fallback: T): T => { try { const s = localStorage.getItem(key); return s ? (JSON.parse(s) as T) : fallback; } catch { return fallback; } };
const save = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* not persisted */ } };

function SummaryStrip({ s, note }: { s: SignalSummaryDto; note?: string }) {
  const items: Array<[string, string, string?]> = [
    ["Issued", String(s.issued)], ["Triggered", `${s.triggered} (${pc(s.entryTriggerRate)})`], ["Active", String(s.active)], ["Evaluated", String(s.evaluated)],
    ["Win rate", pc(s.winRate)], ["Profit factor", n2(s.profitFactor)], ["Avg net R", rr(s.avgNetR), tone(s.avgNetR)], ["Est. net P&L", rs(s.netPnl), tone(s.netPnl)],
    ["Untriggered / invalid", `${s.untriggered} / ${s.invalidated}`], ["No data / ambiguous", `${s.noData} / ${s.ambiguous}`], ["Data coverage", pc(s.dataCoverage)],
  ];
  return (
    <section className="mb-3" aria-label="Signal summary">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {items.map(([k, v, t]) => <div key={k} className="rounded-lg border border-border bg-surface px-3 py-2"><div className="text-2xs font-semibold uppercase tracking-wide text-ink-faint">{k}</div><div className={`text-sm font-bold tabular-nums ${t ?? "text-ink"}`}>{v}</div></div>)}
      </div>
      <p className="m-0 mt-1 text-2xs text-ink-faint">Sample: {s.sampleSize} evaluated · <strong>{s.sampleLabel}</strong> (descriptive only - not statistical proof). {note}</p>
    </section>
  );
}

function Filters({ f, set }: { f: SignalFiltersDto; set: (f: SignalFiltersDto) => void }) {
  const sel = (key: keyof SignalFiltersDto, label: string, options: string[]) => (
    <select aria-label={label} className="sb-input" value={(f[key] as string) ?? ""} onChange={(e) => set({ ...f, [key]: e.target.value || undefined })}>
      <option value="">{label}: all</option>
      {options.map((o) => <option key={o} value={o}>{titleCase(o)}</option>)}
    </select>
  );
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <input className="sb-input" aria-label="Search" placeholder="Search instrument / contract" value={f.q ?? ""} onChange={(e) => set({ ...f, q: e.target.value || undefined })} />
      <input className="sb-input" type="date" aria-label="From date" value={f.from ?? ""} onChange={(e) => set({ ...f, from: e.target.value || undefined })} />
      <input className="sb-input" type="date" aria-label="To date" value={f.to ?? ""} onChange={(e) => set({ ...f, to: e.target.value || undefined })} />
      {sel("profile", "Profile", ["INTRADAY", "SWING", "POSITIONAL"])}
      {sel("direction", "Side", ["BUY", "SELL"])}
      {sel("strategy", "Strategy", Array.from({ length: 16 }, (_, i) => `FUT-${String(i + 1).padStart(2, "0")}`))}
      {sel("entryStatus", "Entry", ["PENDING", "TRIGGERED", "NOT_TRIGGERED", "INVALID"])}
      {sel("outcome", "Outcome", ["PENDING_ENTRY", "ACTIVE", "T1_HIT", "T2_HIT", "T3_HIT", "STOP_LOSS_HIT", "TRAILING_STOP_HIT", "TIMEOUT_PROFIT", "TIMEOUT_LOSS", "BREAKEVEN", "EXPIRED_UNTRIGGERED", "CONTRACT_EXPIRED", "INVALIDATED", "AMBIGUOUS", "NO_DATA"])}
      {sel("dataQuality", "Data", ["OK", "ISSUE"])}
      <button type="button" className="sb-btn sb-btn-outline inline-flex items-center gap-1 text-2xs" onClick={() => set({})}><RotateCcw size={12} /> Reset</button>
    </div>
  );
}

/** Candles of the exact futures contract with the signal's levels and markers. */
function SignalChart({ d }: { d: SignalDetailDto }) {
  const bars = d.candles.bars;
  const s = d.signal;
  if (bars.length < 2) return <p className="text-xs text-ink-muted">No contract candles stored for this window yet.</p>;
  const W = 760, H = 240, P = 8;
  const levels = [s.stopLoss, s.target1, s.target2, s.target3, s.entryMin, s.entryMax, ...(s.exitPrice ? [s.exitPrice] : [])];
  const lo = Math.min(...bars.map((b) => b.low), ...levels), hi = Math.max(...bars.map((b) => b.high), ...levels);
  const y = (v: number) => P + ((hi - v) / (hi - lo || 1)) * (H - 2 * P);
  const step = (W - 2 * P) / bars.length;
  const x = (i: number) => P + i * step + step / 2;
  const idxAt = (iso: string | null) => (iso ? bars.findIndex((b) => b.time >= Date.parse(iso)) : -1);
  const marks: Array<[string | null, string, string]> = [[s.issuedAt, "Issued", "#64748b"], [s.entryAt, "Entry", "#2563eb"], [s.exitAt, "Exit", "#9333ea"]];
  const line = (v: number, color: string, label: string, dash = "") => <g key={label}><line x1={P} x2={W - P} y1={y(v)} y2={y(v)} stroke={color} strokeDasharray={dash} strokeWidth={1} /><text x={W - P - 2} y={y(v) - 2} textAnchor="end" fontSize="9" fill={color}>{label} {n2(v)}</text></g>;
  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-lg border border-border bg-surface" role="img" aria-label={`${s.contract} ${d.candles.timeframe} candles with entry, stop-loss and targets`}>
        {bars.map((b, i) => (
          <g key={b.time}>
            <line x1={x(i)} x2={x(i)} y1={y(b.high)} y2={y(b.low)} stroke={b.close >= b.open ? "#16a34a" : "#dc2626"} strokeWidth={0.8} />
            <rect x={x(i) - Math.max(0.6, step * 0.35)} width={Math.max(1.2, step * 0.7)} y={y(Math.max(b.open, b.close))} height={Math.max(0.8, Math.abs(y(b.open) - y(b.close)))} fill={b.close >= b.open ? "#16a34a" : "#dc2626"} />
          </g>
        ))}
        {line(s.stopLoss, "#dc2626", "SL", "4 3")}
        {line(s.entryMax, "#2563eb", "Entry", "2 2")}
        {line(s.target1, "#16a34a", "T1", "4 3")}
        {line(s.target2, "#16a34a", "T2", "4 3")}
        {line(s.target3, "#16a34a", "T3", "4 3")}
        {marks.map(([iso, label, color]) => { const i = idxAt(iso); return i >= 0 ? <g key={label}><line x1={x(i)} x2={x(i)} y1={P} y2={H - P} stroke={color} strokeWidth={1} strokeDasharray="2 3" /><text x={x(i) + 2} y={P + 9} fontSize="9" fill={color}>{label}</text></g> : null; })}
      </svg>
      <figcaption className="mt-1 text-2xs text-ink-faint">{s.contract} · {d.candles.timeframe} futures-contract candles ({d.candles.source}).</figcaption>
    </figure>
  );
}

function SignalDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const { data: d, isLoading } = useGetFuturesSignalQuery(id);
  const s = d?.signal;
  return (
    <Dialog title={s ? `${s.instrument} ${s.direction} · ${s.strategyId} v${s.strategyVersion}` : "Signal"} subtitle={s ? `${s.contract} · ${titleCase(s.profile)} · issued ${when(s.issuedAt)} · ${titleCase(s.lifecycle)}` : undefined} onClose={onClose} width={900}>
      {isLoading || !d || !s ? <p className="text-sm text-ink-muted">Loading…</p> : (
        <div className="space-y-4 text-sm">
          <p className="m-0 rounded-lg bg-warn-soft px-3 py-2 text-2xs text-warn">{d.labels.hypothetical}</p>
          <section aria-label="Trade levels" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[["Entry zone", `${n2(s.entryMin)}–${n2(s.entryMax)}`], ["Entry fill", s.entryPrice === null ? titleCase(s.entryStatus) : `${n2(s.entryPrice)} at ${when(s.entryAt)}`], ["Stop-loss", n2(s.stopLoss)], ["Exit", s.exitPrice === null ? NA : `${n2(s.exitPrice)} (${titleCase(s.exitReason ?? "")})`],
              ["T1", `${n2(s.target1)} ${s.t1Hit ? `✓ ${when(s.t1At)}` : ""}`], ["T2", `${n2(s.target2)} ${s.t2Hit ? `✓ ${when(s.t2At)}` : ""}`], ["T3", `${n2(s.target3)} ${s.t3Hit ? `✓ ${when(s.t3At)}` : ""}`], ["R:R T1 / T2 / T3", `${n2(s.rrT1)} / ${n2(s.rrT2)} / ${n2(s.rrT3)}`]].map(([k, v]) => (
              <div key={k} className="rounded-lg border border-border px-2 py-1.5"><div className="text-2xs text-ink-faint">{k}</div><div className="font-semibold">{v}</div></div>
            ))}
          </section>
          <SignalChart d={d} />
          <section aria-label="Performance" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[["Gross P&L", rs(s.grossPnl)], ["Charges (est.)", rs(s.charges)], ["Net P&L (est.)", rs(s.netPnl)], ["Gross / net R", `${rr(s.grossR)} / ${rr(s.netR)}`],
              ["MFE", `${n2(s.mfePoints)} pts · ${rr(s.mfeR)}`], ["MAE", `${n2(s.maePoints)} pts · ${rr(s.maeR)}`], ["Held", dur(s.holdingMinutes)], ["Risk / lot", rs(s.riskPerLot)]].map(([k, v]) => (
              <div key={k} className="rounded-lg border border-border px-2 py-1.5"><div className="text-2xs text-ink-faint">{k}</div><div className="font-semibold">{v}</div></div>
            ))}
          </section>
          <section aria-label="Timeline">
            <h3 className="m-0 mb-1 text-sm font-bold">Timeline</h3>
            <ol className="m-0 list-none space-y-1 p-0 text-xs">
              {d.events.map((e) => <li key={`${e.type}${e.at}`}><span className="text-ink-faint">{when(e.at)}</span> · <strong>{titleCase(e.type)}</strong>{e.price !== null ? ` @ ${n2(e.price)}` : ""}</li>)}
            </ol>
          </section>
          <section aria-label="Why it was issued">
            <h3 className="m-0 mb-1 text-sm font-bold">Why it was issued (conditions recorded at issue)</h3>
            {d.explanation.conditions.length === 0 ? <p className="m-0 text-xs text-ink-muted">No condition detail stored with this signal.</p> : (
              <ul className="m-0 list-none space-y-0.5 p-0 text-xs">{d.explanation.conditions.map((c) => <li key={c.name} className={c.passed === true ? "text-profit" : c.passed === false ? "text-loss" : "text-ink-muted"}>{c.passed === true ? "✓" : c.passed === false ? "✕" : "?"} {c.name} - {c.detail}{c.required ? "" : " (optional)"}</li>)}</ul>
            )}
            {d.explanation.score && (
              <table className="mt-2 w-full text-xs"><tbody>{d.explanation.score.factors.map((fx) => <tr key={fx.factor} className="border-t border-border"><td className="py-0.5 pr-2 font-semibold">{titleCase(fx.factor)}</td><td className="pr-2 tabular-nums">{fx.score === null ? "missing" : `${fx.score}/100 × ${fx.weight}`}</td><td className="text-ink-muted">{fx.detail}</td></tr>)}</tbody></table>
            )}
          </section>
          <p className="m-0 text-2xs text-ink-faint">Signal {s.id} · engine {s.engineVersion ?? NA} · exit policy {d.params.exitPolicy.kind} ({d.params.exitPolicy.version}) · slippage {d.params.execution.slippageBps} bps · {s.legacy ? "issued before v2 (entry rule derived from stored levels)" : `entry rule ${s.entryType}`}</p>
        </div>
      )}
    </Dialog>
  );
}

function HistoryTab() {
  const [filters, setFiltersState] = useState<SignalFiltersDto>(() => load("futures.signals.filters", {}));
  const [cols, setColsState] = useState<ColKey[]>(() => load("futures.signals.cols", DEFAULT_COLS));
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState("issuedAt");
  const [openId, setOpenId] = useState<string | null>(null);
  const [showCols, setShowCols] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const { data, isLoading, error } = useGetFuturesSignalsQuery({ ...filters, page, pageSize: 25, sort }, { pollingInterval: 60_000, skipPollingIfUnfocused: true });
  const setFilters = (f: SignalFiltersDto) => { setFiltersState(f); save("futures.signals.filters", f); setPage(1); };
  const toggleCol = (c: ColKey) => { const next = cols.includes(c) ? cols.filter((x) => x !== c) : [...cols, c]; setColsState(next); save("futures.signals.cols", next); };
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const exp = async (format: "csv" | "xlsx") => { setExportError(null); try { await downloadSignalExport(format, filters); } catch (e) { setExportError((e as Error).message); } };
  return (
    <>
      <Filters f={filters} set={setFilters} />
      {data && <SummaryStrip s={data.summary} note={data.scope.note} />}
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="text-2xs text-ink-muted">{data ? `${data.total} signal${data.total === 1 ? "" : "s"}` : ""}</span>
        <div className="relative ml-auto">
          <button type="button" className="sb-btn sb-btn-outline inline-flex items-center gap-1 text-2xs" aria-expanded={showCols} onClick={() => setShowCols(!showCols)}><Columns3 size={12} /> Columns</button>
          {showCols && (
            <div className="absolute right-0 z-20 mt-1 max-h-80 w-56 overflow-auto rounded-lg border border-border bg-surface p-2 shadow-lg" role="group" aria-label="Visible columns">
              {[...DEFAULT_COLS, ...EXTRA_COLS].map((c) => <label key={c} className="flex items-center gap-2 py-0.5 text-xs"><input type="checkbox" checked={cols.includes(c)} onChange={() => toggleCol(c)} />{COL_LABEL[c] ?? c}</label>)}
            </div>
          )}
        </div>
        <button type="button" className="sb-btn sb-btn-outline inline-flex items-center gap-1 text-2xs" onClick={() => exp("csv")}><Download size={12} /> CSV</button>
        <button type="button" className="sb-btn sb-btn-outline inline-flex items-center gap-1 text-2xs" onClick={() => exp("xlsx")}><Download size={12} /> Excel</button>
      </div>
      {exportError && <p className="text-xs text-loss" role="alert">{exportError}</p>}
      {error && <p className="card p-3 text-sm text-loss" role="alert">Couldn&apos;t load signals. {(error as { message?: string }).message ?? ""}</p>}
      <div className="card max-h-[70vh] overflow-auto p-0">
        <table className="w-full text-xs">
          <thead className="sticky top-0 z-10 bg-surface">
            <tr className="border-b border-border text-left text-2xs uppercase tracking-wide text-ink-faint">
              {cols.map((c) => {
                const key = SORTABLE[c];
                return <th key={c} className="whitespace-nowrap px-2 py-2">{key ? <button type="button" className="font-semibold uppercase hover:text-primary" onClick={() => setSort(sort === key ? `-${key}` : key)} aria-label={`Sort by ${COL_LABEL[c]}`}>{COL_LABEL[c]}{sort === key ? " ↓" : sort === `-${key}` ? " ↑" : ""}</button> : COL_LABEL[c] ?? c}</th>;
              })}
              <th className="px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {isLoading && <tr><td colSpan={cols.length + 1} className="p-4 text-center text-ink-muted">Loading…</td></tr>}
            {data?.items.map((r) => (
              <tr key={r.id} className="cursor-pointer border-b border-border last:border-0 hover:bg-surface-alt" onClick={() => setOpenId(r.id)}>
                {cols.map((c) => <td key={c} className="whitespace-nowrap px-2 py-1.5 tabular-nums">{cellOf(r, c)}</td>)}
                <td className="px-2 py-1.5"><button type="button" className="text-primary hover:underline" onClick={(e) => { e.stopPropagation(); setOpenId(r.id); }} aria-label={`View signal ${r.instrument} ${r.issuedAt}`}>View</button></td>
              </tr>
            ))}
            {data && data.items.length === 0 && <tr><td colSpan={cols.length + 1} className="p-4 text-center text-ink-muted">No signals match these filters.</td></tr>}
          </tbody>
        </table>
      </div>
      {data && pages > 1 && (
        <div className="mt-2 flex items-center justify-end gap-2 text-xs">
          <button type="button" className="sb-btn sb-btn-outline text-2xs" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</button>
          <span>Page {data.page} of {pages}</span>
          <button type="button" className="sb-btn sb-btn-outline text-2xs" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
      {openId && <SignalDrawer id={openId} onClose={() => setOpenId(null)} />}
    </>
  );
}

function GroupTable({ title, rows }: { title: string; rows: SignalGroupDto[] }) {
  return (
    <section className="card mb-3 overflow-x-auto p-0" aria-label={title}>
      <h3 className="m-0 px-3 pt-3 text-sm font-bold">{title}</h3>
      <table className="w-full text-xs">
        <thead><tr className="border-b border-border text-left text-2xs uppercase tracking-wide text-ink-faint">{["Group", "Signals", "Triggered", "Evaluated", "Pending", "Win rate", "T1 hit", "Stop rate", "Avg net R", "Total net R", "Profit factor", "Expectancy", "Max DD (R)", "Coverage", "Sample"].map((h) => <th key={h} className="whitespace-nowrap px-2 py-2">{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((g) => (
            <tr key={g.key} className="border-b border-border last:border-0">
              <td className="px-2 py-1.5 font-semibold">{g.key}</td><td className="px-2">{g.issued}</td><td className="px-2">{g.triggered}</td><td className="px-2">{g.evaluated}</td><td className="px-2">{g.pendingEntry + g.active}</td>
              <td className="px-2">{pc(g.winRate)}</td><td className="px-2">{pc(g.t1HitRate)}</td><td className="px-2">{pc(g.stopRate)}</td><td className={`px-2 ${tone(g.avgNetR)}`}>{rr(g.avgNetR)}</td><td className={`px-2 ${tone(g.totalNetR)}`}>{rr(g.totalNetR)}</td>
              <td className="px-2">{n2(g.profitFactor)}</td><td className={`px-2 ${tone(g.expectancy)}`}>{rs(g.expectancy)}</td><td className="px-2">{n2(g.maxDrawdownR)}</td><td className="px-2">{pc(g.dataCoverage)}</td><td className="px-2 text-ink-muted">{g.sampleSize} · {g.sampleLabel}</td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={15} className="p-3 text-center text-ink-muted">No signals.</td></tr>}
        </tbody>
      </table>
    </section>
  );
}

function Cards({ items }: { items: Array<[string, string]> }) {
  return <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{items.map(([k, v]) => <div key={k} className="rounded-lg border border-border bg-surface px-3 py-2"><div className="text-2xs font-semibold uppercase tracking-wide text-ink-faint">{k}</div><div className="text-sm font-bold tabular-nums">{v}</div></div>)}</div>;
}

function AnalyticsTabs({ tab, filters }: { tab: string; filters: SignalFiltersDto }) {
  const { data, isLoading } = useGetFuturesSignalAnalyticsQuery(filters);
  if (isLoading || !data) return <p className="text-sm text-ink-muted">Loading…</p>;
  if (tab === "strategy") return <><GroupTable title="By strategy and version" rows={data.strategyPerformance} /><GroupTable title="By trader profile" rows={data.byProfile} /></>;
  if (tab === "targets") {
    const t = data.targetAnalysis;
    return (
      <>
        <Cards items={[["Eligible (evaluated)", String(t.eligible)], ["T1 / T2 / T3 hit", `${pc(t.t1HitRate)} / ${pc(t.t2HitRate)} / ${pc(t.t3HitRate)}`], ["Stop before T1", pc(t.stopBeforeT1)], ["T1 then stop / T2 then stop", `${pc(t.t1ThenStop)} / ${pc(t.t2ThenStop)}`],
          ["Avg time to T1 / T2 / T3", `${dur(t.avgMinutesToT1)} / ${dur(t.avgMinutesToT2)} / ${dur(t.avgMinutesToT3)}`], ["Avg MFE", rr(t.avgMfeR)], ["Avg MAE", rr(t.avgMaeR)]]} />
        <section className="card overflow-x-auto p-0" aria-label="Targets by strategy and profile">
          <table className="w-full text-xs"><thead><tr className="border-b border-border text-left text-2xs uppercase text-ink-faint">{["Strategy · profile", "Eligible", "T1", "T2", "T3", "Stop"].map((h) => <th key={h} className="px-2 py-2">{h}</th>)}</tr></thead>
            <tbody>{t.byStrategy.map((r) => <tr key={r.key} className="border-b border-border"><td className="px-2 py-1.5 font-semibold">{r.key}</td><td className="px-2">{r.eligible}</td><td className="px-2">{pc(r.t1HitRate)}</td><td className="px-2">{pc(r.t2HitRate)}</td><td className="px-2">{pc(r.t3HitRate)}</td><td className="px-2">{pc(r.stopRate)}</td></tr>)}</tbody></table>
        </section>
      </>
    );
  }
  if (tab === "profit") {
    const p = data.profitability;
    const last = p.cumulativeR[p.cumulativeR.length - 1];
    return (
      <>
        <Cards items={[["Gross P&L (est.)", rs(p.grossPnl)], ["Charges (est.)", rs(p.charges)], ["Net P&L (est.)", rs(p.netPnl)], ["Profit factor", n2(p.profitFactor)], ["Expectancy / trade", rs(p.expectancy)], ["Avg profit / loss", `${rs(p.avgProfit)} / ${rs(p.avgLoss)}`], ["Cumulative net R", last ? rr(last.cumulativeNetR) : NA], ["Sample", `${p.sampleSize} · ${p.sampleLabel}`]]} />
        <p className="m-0 mb-2 text-2xs text-ink-faint">{p.note} {p.returnOnMarginNote}</p>
        <GroupTable title="Long vs short" rows={p.longVsShort} />
        <section className="card overflow-x-auto p-0" aria-label="Daily P&L"><h3 className="m-0 px-3 pt-3 text-sm font-bold">Daily (by exit date)</h3>
          <table className="w-full text-xs"><thead><tr className="border-b border-border text-left text-2xs uppercase text-ink-faint"><th className="px-2 py-2">Day</th><th className="px-2">Trades</th><th className="px-2">Net P&L (est.)</th><th className="px-2">Net R</th></tr></thead>
            <tbody>{p.daily.map((d) => <tr key={d.period} className="border-b border-border"><td className="px-2 py-1.5">{d.period}</td><td className="px-2">{d.trades}</td><td className={`px-2 ${tone(d.netPnl)}`}>{rs(d.netPnl)}</td><td className={`px-2 ${tone(d.netR)}`}>{rr(d.netR)}</td></tr>)}</tbody></table>
        </section>
      </>
    );
  }
  const q = data.signalQuality;
  return (
    <>
      <p className="m-0 mb-2 text-2xs text-ink-faint">{q.note}</p>
      <GroupTable title="By score range" rows={q.byConfidence} />
      <GroupTable title="By market regime" rows={q.byRegime} />
      <GroupTable title="By side" rows={q.byDirection} />
      <GroupTable title="By time of day (IST)" rows={q.byHour} />
      <GroupTable title="By weekday" rows={q.byWeekday} />
      <GroupTable title="By days to expiry" rows={q.byExpiryProximity} />
      <GroupTable title="By index / stock" rows={q.bySegment} />
      <GroupTable title="By instrument (top 30)" rows={q.byInstrument} />
    </>
  );
}

function HealthTab() {
  const { data: h } = useGetFuturesSignalHealthQuery(undefined, { pollingInterval: 60_000, skipPollingIfUnfocused: true });
  if (!h) return <p className="text-sm text-ink-muted">Loading…</p>;
  return (
    <>
      <Cards items={[["Signals", String(h.signals)], ["Data coverage", pc(h.dataCoverage)], ["No data", String(h.noData)], ["Ambiguous", String(h.ambiguous)], ["Pending retries", String(h.pendingRetries)], ["Missing candles", String(h.missingCandles)], ["Stale feed incidents", String(h.staleFeedIncidents)], ["Avg evaluation delay", dur(h.averageEvaluationDelayMinutes)],
        ["Duplicates prevented*", String(h.sinceRestart.duplicatesPrevented)], ["Outside session skipped*", String(h.sinceRestart.sessionSkipped)], ["Evaluation failures*", String(h.sinceRestart.evaluationFailures)], ["Last successful evaluation", when(h.lastSuccessfulEvaluation)]]} />
      <section className="card p-3" aria-label="Reason codes">
        <h3 className="m-0 mb-2 text-sm font-bold">Reason codes</h3>
        {h.reasonCodes.length === 0 ? <p className="m-0 text-xs text-ink-muted">None - every due signal has a clean evaluation.</p> : <ul className="m-0 list-none space-y-0.5 p-0 text-xs">{h.reasonCodes.map((r) => <li key={r.code}><strong>{titleCase(r.code)}</strong> · {r.count}</li>)}</ul>}
      </section>
      <p className="mt-2 text-2xs text-ink-faint">* since the server last started. {h.legacySignals} signals were issued before v2 - their entry rule is derived from the levels they stored.{h.sinceRestart.lastRunError ? ` Last job error: ${h.sinceRestart.lastRunError}` : ""}</p>
    </>
  );
}

const TABS = [["history", "Signal history"], ["strategy", "Strategy performance"], ["targets", "Target analysis"], ["profit", "Profitability"], ["quality", "Signal quality"], ["health", "Data & evaluation health"]] as const;

export function FuturesSignalsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("history");
  const filters = useMemo<SignalFiltersDto>(() => load("futures.signals.filters", {}), [tab]);
  return (
    <FuturesGuard feature="FUTURES_PREDICTION_ENABLED">
      <div className="page p-4 md:p-6">
        <header className="page-header">
          <div>
            <h1 className="flex items-center gap-2"><History size={22} className="text-primary" />Futures signals</h1>
            <p className="page-subtitle">Every signal the Futures Radar published, from issue to entry, targets, exit and evaluation - judged on its own futures contract's candles, after estimated charges.</p>
          </div>
        </header>
        <div className="mb-3 flex flex-wrap gap-1 border-b border-border" role="tablist" aria-label="Signal views">
          {TABS.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`-mb-px border-b-2 px-3 py-2 text-xs font-semibold ${tab === k ? "border-primary text-primary" : "border-transparent text-ink-muted hover:text-ink"}`}>{label}</button>)}
        </div>
        {tab === "history" ? <HistoryTab /> : tab === "health" ? <HealthTab /> : <><p className="m-0 mb-2 text-2xs text-ink-faint">Using the filters set on Signal history.</p><AnalyticsTabs tab={tab} filters={filters} /></>}
        <p className="mt-4 text-2xs text-ink-faint">Hypothetical evaluations of published signals - not paper or real trades. Win rates and averages from small samples prove nothing; the score is a ranking, not a probability.</p>
      </div>
    </FuturesGuard>
  );
}
