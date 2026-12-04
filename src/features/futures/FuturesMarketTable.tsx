import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { useGetFuturesMarketDataQuery, type ContractMonth, type FuturesQuoteDto, type FuturesSegment, type FuturesUnderlyingDto, type OIClassification } from "../../api/futuresApi";

/**
 * Live futures market table (Futures -> Market data). Every number comes from the server; a value the server doesn't
 * have shows as "—" with the reason where there is one. Refreshes every 15 s.
 */

const REFRESH_MS = 15_000;

const inr = (v: number | null, digits = 2) => (v === null ? "—" : v.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits }));
const pct = (v: number | null, digits = 2) => (v === null ? "—" : `${v > 0 ? "+" : ""}${v.toFixed(digits)}%`);
/** Indian compact: 1.22 Cr, 9.55 L, 12.3K. */
function compact(v: number | null): string {
  if (v === null) return "—";
  const a = Math.abs(v);
  if (a >= 1e7) return `${(v / 1e7).toFixed(2)} Cr`;
  if (a >= 1e5) return `${(v / 1e5).toFixed(2)} L`;
  if (a >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return String(v);
}
const tone = (v: number | null) => (v === null || v === 0 ? "text-ink-muted" : v > 0 ? "text-profit" : "text-loss");
const ago = (iso: string | null) => {
  if (!iso) return "never";
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  return s < 60 ? `${s}s ago` : `${Math.round(s / 60)}m ago`;
};

const BUILDUP: Record<OIClassification, { label: string; cls: string }> = {
  LONG_BUILDUP: { label: "Long buildup", cls: "bg-profit-soft text-profit" },
  SHORT_COVERING: { label: "Short covering", cls: "bg-profit-soft text-profit" },
  SHORT_BUILDUP: { label: "Short buildup", cls: "bg-loss-soft text-loss" },
  LONG_UNWINDING: { label: "Long unwinding", cls: "bg-loss-soft text-loss" },
  ACCUMULATION_UNCERTAIN: { label: "OI up, price flat", cls: "bg-surface-sunken text-ink-muted" },
  POSITION_REDUCTION: { label: "OI down, price flat", cls: "bg-surface-sunken text-ink-muted" },
  NEUTRAL: { label: "Neutral", cls: "bg-surface-sunken text-ink-muted" },
  UNAVAILABLE: { label: "—", cls: "text-ink-faint" },
};

function BuildupChip({ q }: { q: FuturesQuoteDto }) {
  const b = BUILDUP[q.oiBuildup];
  const title = q.oiBuildup === "UNAVAILABLE"
    ? "Needs the previous day's OI - it loads a few minutes after the server starts"
    : "Today's price change vs previous close, and OI vs the previous day's OI. Describes positioning, not who bought or sold.";
  return <span title={title} className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${b.cls}`}>{b.label}</span>;
}

const MONTH_LABEL: Record<ContractMonth, string> = { CURRENT: "Current", NEXT: "Next", FAR: "Far" };
const CONTRACT_FILTERS: Array<{ label: string; value: ContractMonth[] }> = [
  { label: "Current + next", value: ["CURRENT", "NEXT"] },
  { label: "Current month", value: ["CURRENT"] },
  { label: "Next month", value: ["NEXT"] },
];

function Row({ u, q, first }: { u: FuturesUnderlyingDto; q: FuturesQuoteDto; first: boolean }) {
  return (
    <tr className={first ? "" : "text-[13px]"}>
      <td className="whitespace-nowrap">
        {first ? (
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-ink">{u.underlying}</span>
            <span className="rounded bg-surface-sunken px-1 text-[10px] font-semibold text-ink-muted">{u.segment}</span>
          </div>
        ) : null}
      </td>
      <td className="whitespace-nowrap">
        <div className="text-ink">{MONTH_LABEL[q.contractMonth]} <span className="text-ink-muted">· {new Date(`${q.expiry}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}</span></div>
        <div className="text-[11px] text-ink-faint">{Math.max(0, Math.floor(q.calendarDaysToExpiry))}d · lot {q.lotSize}</div>
      </td>
      <td className="whitespace-nowrap text-right">
        <div className="font-semibold text-ink">{inr(q.ltp)}</div>
        <div className={`text-[11px] ${tone(q.change)}`}>{q.change === null ? "—" : `${q.change > 0 ? "+" : ""}${inr(q.change)}`} ({pct(q.changePct)})</div>
      </td>
      <td className="whitespace-nowrap text-right">{first ? inr(u.spot) : ""}</td>
      <td className="whitespace-nowrap text-right" title={q.basisUnavailableReason ?? (q.basisPriceSource === "MID" ? "Futures bid/ask mid vs spot" : "Futures last trade vs spot")}>
        {q.basis === null ? <span className="text-ink-faint">—</span> : (
          <>
            <div className={tone(q.basis)}>{q.basis > 0 ? "+" : ""}{inr(q.basis)}</div>
            <div className="text-[11px] text-ink-muted">{pct(q.basisPct, 3)} · {pct(q.annualisedBasisPct, 1)} a.</div>
          </>
        )}
      </td>
      <td className="whitespace-nowrap text-right">
        <div className="text-ink">{compact(q.oi)}</div>
        <div className={`text-[11px] ${tone(q.oiChangePct)}`} title="vs previous day's OI">{pct(q.oiChangePct)}</div>
      </td>
      <td><BuildupChip q={q} /></td>
      <td className="whitespace-nowrap text-right">{compact(q.volume)}</td>
      <td className="whitespace-nowrap text-right" title="(ask - bid) / mid">{q.spreadPct === null ? "—" : `${q.spreadPct.toFixed(3)}%`}</td>
      <td className="whitespace-nowrap text-right">{first ? (u.rolloverPct === null ? "—" : `${u.rolloverPct.toFixed(1)}%`) : ""}</td>
      <td className={`whitespace-nowrap text-right text-[11px] ${q.fresh ? "text-ink-muted" : "text-warn"}`}>{q.fresh ? ago(q.receivedAt) : `stale · ${ago(q.receivedAt)}`}</td>
    </tr>
  );
}

export function FuturesMarketTable() {
  const [segment, setSegment] = useState<FuturesSegment | undefined>(undefined);
  const [contracts, setContracts] = useState<ContractMonth[]>(["CURRENT", "NEXT"]);
  const [search, setSearch] = useState("");
  const { data, error, isLoading } = useGetFuturesMarketDataQuery({ segment, contracts }, { pollingInterval: REFRESH_MS, skipPollingIfUnfocused: true });

  const rows = useMemo(() => {
    const term = search.trim().toUpperCase();
    return (data?.underlyings ?? []).filter((u) => !term || u.underlying.includes(term));
  }, [data, search]);

  const code = (error as { code?: string } | undefined)?.code;
  if (code === "BROKER_NOT_CONNECTED") {
    return <section className="card p-4 text-sm text-ink">Connect your Upstox account to see live futures prices. <Link to="/connection" className="font-semibold text-primary">Go to Connection</Link></section>;
  }
  if (error) return <section className="card p-4 text-sm text-loss">Couldn't load futures market data. {(error as { message?: string }).message ?? ""}</section>;

  const s = data?.status;
  return (
    <section className="card p-4" aria-labelledby="futures-market-title">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="futures-market-title" className="m-0 text-base font-bold text-ink">Futures market</h2>
        {s && (
          <span className="text-xs text-ink-muted">
            {s.marketOpen ? "Market open" : "Market closed - last prices"} · updated {ago(s.lastSuccessAt)} · {s.quotesHeld}/{s.contractsTracked} contracts
          </span>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="inline-flex overflow-hidden rounded-lg border border-border text-xs" role="group" aria-label="Segment">
            {([undefined, "INDEX", "STOCK"] as const).map((value) => (
              <button key={value ?? "ALL"} type="button" onClick={() => setSegment(value)} aria-pressed={segment === value}
                className={`px-2.5 py-1 font-semibold ${segment === value ? "bg-primary text-white" : "bg-surface text-ink-muted"}`}>
                {value === undefined ? "All" : value === "INDEX" ? "Index" : "Stock"}
              </button>
            ))}
          </div>
          <select aria-label="Contract month" className="sb-input !min-h-0 !w-auto !py-1 text-xs" value={contracts.join(",")} onChange={(e) => setContracts(e.target.value.split(",") as ContractMonth[])}>
            {CONTRACT_FILTERS.map((f) => <option key={f.label} value={f.value.join(",")}>{f.label}</option>)}
          </select>
          <label className="relative">
            <Search size={14} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input aria-label="Search underlying" className="sb-input !min-h-0 !w-40 !py-1 !pl-7 text-xs" placeholder="Search symbol" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
        </div>
      </div>

      {s?.prevDay && s.prevDay.total > 0 && s.prevDay.loaded < s.prevDay.total && (
        <p className="m-0 mt-2 text-xs text-ink-muted">
          Previous-day OI (for OI change and buildup): {s.prevDay.loaded}/{s.prevDay.total} loaded
          {s.prevDay.retryAt ? ` - Upstox asked us to slow down, resuming ${new Date(s.prevDay.retryAt).toLocaleTimeString("en-IN")}`
            : s.prevDay.startsAt ? ` - starts ${new Date(s.prevDay.startsAt).toLocaleTimeString("en-IN")}, after the options chart history has loaded`
            : s.prevDay.loading ? " - loading" : ""}
        </p>
      )}
      {s?.lastError && <p role="alert" className="m-0 mt-2 text-xs text-warn">Data issue: {s.lastError}{s.pausedUntil ? ` - retrying ${new Date(s.pausedUntil).toLocaleTimeString("en-IN")}` : ""}</p>}
      {isLoading && <p className="empty-state">Loading futures…</p>}
      {data && rows.length === 0 && <p className="empty-state">{data.underlyings.length === 0 ? "No futures quotes yet - the first fetch runs within a few seconds of the feature being switched on." : "No match."}</p>}

      {rows.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="data-table w-full text-sm">
            <thead>
              <tr>
                <th>Underlying</th><th>Contract</th><th className="text-right">Futures</th><th className="text-right">Spot</th>
                <th className="text-right">Basis</th><th className="text-right">OI</th><th>OI buildup</th><th className="text-right">Volume</th>
                <th className="text-right">Spread</th><th className="text-right">Rollover</th><th className="text-right">Updated</th>
              </tr>
            </thead>
            <tbody>
              {rows.flatMap((u) => u.contracts.map((q, i) => <Row key={q.instrumentKey} u={u} q={q} first={i === 0} />))}
            </tbody>
          </table>
        </div>
      )}
      <p className="m-0 mt-2 text-[11px] text-ink-faint">Basis uses the futures bid/ask mid against spot while the market is open. Rollover = next-month OI ÷ (current + next). OI buildup describes positioning change, not who bought or sold - it isn't a signal on its own.</p>
    </section>
  );
}
