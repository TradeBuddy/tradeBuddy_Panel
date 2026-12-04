import type { FuturesPredictionDto, RadarMarketDto, RadarOverviewDto, RadarSummaryDto, SignalRowDto } from "../../api/futuresApi";

/**
 * The "why / when / when not" panels for a Futures opportunity - all built from what the engine returned for this
 * scan (its strategy's own conditions, its score factors, its timeframe reads). Nothing here is a probability.
 */

const NA = "—";
const titleCase = (s: string) => s.split("_").map((w) => (w ? w[0] + w.slice(1).toLowerCase() : w)).join(" ");
const ago = (iso: string | null | undefined, now = Date.now()) => {
  if (!iso) return NA;
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)}m ago` : s < 86_400 ? `${(s / 3600).toFixed(1)}h ago` : `${(s / 86_400).toFixed(1)}d ago`;
};
const TF: Record<string, string> = { "15minute": "15 min", "1hour": "1 hour", "4hour": "4 hours", day: "1 day", week: "1 week" };
const ROLE: Record<string, string> = { entry: "Entry", confirmation: "Confirmation", primary: "Higher timeframe" };

export function Mark({ passed }: { passed: boolean | null }) {
  return <span aria-hidden className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${passed === true ? "bg-profit-soft text-profit" : passed === false ? "bg-loss-soft text-loss" : "bg-surface-sunken text-ink-faint"}`}>{passed === true ? "✓" : passed === false ? "✕" : "?"}</span>;
}

/** Status bar: is the market open, how fresh are prices, when was the last scan, when is the next session. */
export function MarketStatusBar({ m }: { m: RadarMarketDto }) {
  const stale = m.open && m.quoteAgeSeconds !== null && m.quoteAgeSeconds > 120;
  return (
    <div role="status" aria-label="Market status" className={`mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border px-3 py-2 text-xs ${stale ? "border-loss/40 bg-loss-soft" : "border-border bg-surface"}`}>
      <span className="inline-flex items-center gap-1.5 font-bold"><i className={`inline-block h-2 w-2 rounded-full ${m.open ? "bg-profit" : "bg-ink-faint"}`} />{m.open ? `Market open${m.phase !== "REGULAR" ? ` · ${titleCase(m.phase)}` : ""}` : "Market closed"}</span>
      <span className="text-ink-muted">Prices: {m.lastQuoteAt ? ago(m.lastQuoteAt) : "no quotes yet"}{stale ? " - stale, trading disabled" : ""}</span>
      <span className="text-ink-muted">Last scan: {ago(m.lastScanAt)}</span>
      {!m.open && <span className="text-ink-muted">Next session: <strong className="text-ink">{m.nextSession.label}</strong></span>}
      {!m.open && <span className="text-ink-faint">Setups shown now are for the next session - not actionable.</span>}
    </div>
  );
}

/** "What needs to happen before READY": every condition and gate, ticked or crossed, with the next step first. */
export function ReadinessPanel({ p, compact = false }: { p: FuturesPredictionDto; compact?: boolean }) {
  const r = p.readiness;
  if (!r) return null;
  const items = compact ? r.items.filter((i) => i.passed !== true).slice(0, 4) : r.items;
  return (
    <section className={compact ? "" : "card p-4"} aria-label="Setup readiness">
      {!compact && <h2 className="m-0 mb-1 text-sm font-bold text-ink">Setup readiness · {r.passed}/{r.total} passed{r.strategyId ? ` · ${r.strategyId}` : ""}</h2>}
      {r.nextStep && <p className={`m-0 mb-2 text-xs font-semibold ${r.nextStep.startsWith("Avoid") ? "text-loss" : "text-warn"}`}>{r.nextStep}</p>}
      {!r.nextStep && !compact && <p className="m-0 mb-2 text-xs font-semibold text-profit">Every condition and check passed - eligible for review (not a guarantee of profit).</p>}
      {!compact && !!r.blockers?.length && <p className="m-0 mb-1 text-xs text-loss"><strong>Mandatory blockers ({r.blockers.length}):</strong> {r.blockers.join(" · ")}</p>}
      {!compact && !!r.pending?.length && <p className="m-0 mb-2 text-xs text-warn"><strong>Pending confirmations ({r.pending.length}):</strong> {r.pending.join(" · ")}</p>}
      <ul className="m-0 list-none space-y-1 p-0 text-xs">
        {items.map((i) => (
          <li key={i.key} className="flex items-start gap-2">
            <Mark passed={i.state === "NOT_APPLICABLE" ? null : i.passed} />
            <span className="min-w-0 break-words"><span className="font-semibold text-ink">{i.label}</span><span className="text-ink-muted"> - {i.detail}</span>{i.state && i.state !== "PASSED" && <span className="ml-1 text-2xs font-semibold uppercase text-ink-faint">{i.state.replace(/_/g, " ").toLowerCase()}{i.mandatory && i.state === "FAILED" ? " · blocker" : ""}</span>}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function TimeframePanel({ p }: { p: FuturesPredictionDto }) {
  if (!p.timeframes?.length) return null;
  const aligned = p.timeframes.filter((t) => t.direction !== 0 && t.direction === p.timeframes![p.timeframes!.length - 1].direction).length;
  return (
    <section className="card p-4" aria-label="Multi-timeframe trend">
      <h2 className="m-0 mb-2 text-sm font-bold text-ink">Multi-timeframe trend · {aligned}/{p.timeframes.length} agree with the higher timeframe</h2>
      <table className="w-full text-xs">
        <thead><tr className="text-left text-2xs uppercase tracking-wide text-ink-faint"><th className="py-1">Timeframe</th><th>Role</th><th>Trend</th><th className="text-right">Strength</th><th className="text-right">ADX</th></tr></thead>
        <tbody>
          {p.timeframes.map((t) => (
            <tr key={t.role} className="border-t border-border">
              <td className="py-1 font-semibold">{TF[t.timeframe] ?? t.timeframe}</td><td className="text-ink-muted">{ROLE[t.role]}</td>
              <td className={t.direction === 1 ? "text-profit" : t.direction === -1 ? "text-loss" : "text-ink-muted"}>{t.direction === 1 ? "↑ Bullish" : t.direction === -1 ? "↓ Bearish" : "→ Neutral"}</td>
              <td className="text-right tabular-nums">{t.strength ?? NA}</td><td className="text-right tabular-nums">{t.adx ?? NA}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="m-0 mt-1 text-2xs text-ink-faint">Strength = the trend sub-score (EMA alignment, slope, DMI, ADX, structure) for the leaning side, 0-100.</p>
    </section>
  );
}

export function ScoreBreakdownPanel({ p }: { p: FuturesPredictionDto }) {
  const side = p.classification?.direction === "SELL" ? "sell" : p.classification?.direction === "BUY" ? "buy" : p.technicalScore.sell > p.technicalScore.buy ? "sell" : "buy";
  const s = p.scores?.[side];
  if (!s) return null;
  return (
    <section className="card p-4" aria-label="Score breakdown">
      <h2 className="m-0 mb-1 text-sm font-bold text-ink">{side.toUpperCase()} score breakdown · {(s.score ?? s.total).toFixed(0)}/100</h2>
      <p className="m-0 mb-2 text-2xs text-ink-faint">Points awarded out of each factor&apos;s weight; missing inputs don&apos;t count (score = awarded ÷ {s.maxAchievable} measurable points). A ranking of the setup - not a probability of success. Mandatory risk checks are separate and can never be overridden by the score.</p>
      <ul className="m-0 list-none space-y-1.5 p-0 text-xs">
        {s.factors.map((f) => (
          <li key={f.factor}>
            <div className="flex justify-between gap-2"><span className="font-semibold">{titleCase(f.factor.replace(/([A-Z])/g, "_$1"))}</span><span className="tabular-nums">{f.score === null ? "not measurable" : `${f.contribution.toFixed(1)} / ${f.weight}`}</span></div>
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-sunken"><div className={`h-full ${f.score === null ? "" : "bg-primary"}`} style={{ width: `${f.score === null ? 0 : (f.contribution / Math.max(1, f.weight)) * 100}%` }} /></div>
            <div className="text-2xs text-ink-faint">{f.detail}</div>
          </li>
        ))}
      </ul>
    </section>
  );
}

const rupees = (v: number | null | undefined) => (v === null || v === undefined ? NA : `₹${Math.round(v).toLocaleString("en-IN")}`);
const pct = (v: number | null | undefined, d = 2) => (v === null || v === undefined ? NA : `${v >= 0 ? "+" : ""}${v.toFixed(d)}%`);

export function IntelPanel({ p }: { p: FuturesPredictionDto }) {
  const i = p.intel;
  const rows: Array<[string, string]> = [
    ["Market regime", `${titleCase(p.marketRegime.directional)} · ${titleCase(p.marketRegime.volatility)} volatility`],
    ["Risk level", p.riskLevel ? `${titleCase(p.riskLevel.level)}${p.riskLevel.reasons.length ? ` (${p.riskLevel.reasons.join("; ")})` : ""}` : NA],
    ["Stop distance / ATR", i ? `${i.stopDistancePct ?? NA}% · ATR ${i.atrPct ?? NA}% of price` : NA],
    ["Open interest", `${titleCase(p.oiClassification)}${i?.oiChangePct !== null && i?.oiChangePct !== undefined ? ` · ${pct(i.oiChangePct)} OI today` : ""}`],
    ["Futures basis", i?.basis !== null && i?.basis !== undefined ? `${i.basis.toFixed(2)} points${i.fairValueDeviationPct !== null ? ` · ${pct(i.fairValueDeviationPct)} vs fair value` : ""}` : NA],
    ["Liquidity (bid/ask spread)", i?.spreadPct !== null && i?.spreadPct !== undefined ? `${i.spreadPct.toFixed(3)}%` : NA],
    ["Relative volume", i?.relativeVolume !== null && i?.relativeVolume !== undefined ? `${i.relativeVolume.toFixed(2)}×` : "n/a (index)"],
    ["Expiry", `${p.expiry}${p.contractInfo?.calendarDaysToExpiry != null ? ` · ${Math.floor(p.contractInfo.calendarDaysToExpiry)} calendar days` : ""}${p.tradingDaysToExpiry != null ? ` · ${p.tradingDaysToExpiry} trading sessions` : ""}`],
    ["Notional per lot", p.contractInfo ? rupees(p.contractInfo.notionalValue) : NA],
    ["Bid / ask", p.contractInfo?.bid != null && p.contractInfo.ask != null ? `${p.contractInfo.bid} / ${p.contractInfo.ask} (spread ${p.contractInfo.spread})` : NA],
    ["Basis % of spot", p.contractInfo?.basisPct != null ? pct(p.contractInfo.basisPct) : NA],
    ["Volume / open interest", p.contractInfo ? `${p.contractInfo.volume?.toLocaleString("en-IN") ?? NA} / ${p.contractInfo.openInterest?.toLocaleString("en-IN") ?? NA}` : NA],
    ["Rollover", p.contractInfo?.rolloverPct != null ? `${p.contractInfo.rolloverPct.toFixed(1)}%` : NA],
    ["Data", `${p.dataStatus ? titleCase(p.dataStatus) : NA}${p.lastQuoteAt ? ` · quote ${ago(p.lastQuoteAt)}` : ""}${p.basedOnPreviousSession ? " · previous session" : ""}`],
    ["Margin per lot (estimate)", rupees(p.marginEstimatePerLot)],
    ["Stress loss per lot", rupees(p.stressedLoss)],
    ["Signal valid until", new Date(p.validUntil).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })],
    ["Invalidation", p.stopLoss !== null ? `a close beyond the stop ${p.stopLoss.toLocaleString("en-IN")} - or any failed check below` : NA],
  ];
  return (
    <section className="card p-4" aria-label="Futures intelligence">
      <h2 className="m-0 mb-2 text-sm font-bold text-ink">Futures context</h2>
      <dl className="m-0 grid grid-cols-1 gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
        {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-2 border-b border-border py-1"><dt className="text-ink-muted">{k}</dt><dd className="m-0 text-right font-semibold">{v}</dd></div>)}
      </dl>
      <p className="m-0 mt-1 text-2xs text-ink-faint">OI readings (long build-up, short covering…) are conventional interpretations, not proof of positioning. Margin is an estimate - no broker margin API yet.</p>
    </section>
  );
}

export function StrategyHistoryPanel({ p }: { p: FuturesPredictionDto }) {
  const h = p.strategyHistory;
  const sid = p.strategyId ?? p.classification?.candidateStrategyId;
  return (
    <section className="card p-4" aria-label="Strategy track record">
      <h2 className="m-0 mb-2 text-sm font-bold text-ink">{sid ?? "Strategy"} · {p.profile.toLowerCase()} track record (live signals)</h2>
      {!h || h.evaluated === 0 ? <p className="m-0 text-xs text-ink-muted">No evaluated signals for this strategy and profile yet.</p> : (
        <div className="grid grid-cols-3 gap-2 text-xs">
          {[["Evaluated", String(h.evaluated)], ["Win rate", h.winRate === null ? NA : `${h.winRate}%`], ["Avg net R", h.avgNetR === null ? NA : `${h.avgNetR > 0 ? "+" : ""}${h.avgNetR.toFixed(2)}R`], ["Profit factor", h.profitFactor === null ? NA : h.profitFactor.toFixed(2)], ["T1 hit rate", h.t1HitRate === null ? NA : `${h.t1HitRate}%`], ["Max drawdown", `−${h.maxDrawdownR.toFixed(2)}R`]].map(([k, v]) => (
            <div key={k} className="rounded-lg bg-surface-alt px-2 py-1.5"><div className="text-2xs text-ink-faint">{k}</div><div className="font-semibold">{v}</div></div>
          ))}
        </div>
      )}
      {h && h.evaluated > 0 && <p className="m-0 mt-1 text-2xs text-ink-faint">{h.sampleLabel} - hypothetical evaluations of published signals; past results don&apos;t promise future ones. A higher score isn&apos;t better unless the history shows it.</p>}
    </section>
  );
}

export function StabilityPanel({ p }: { p: FuturesPredictionDto }) {
  const s = p.stability;
  if (!s) return null;
  return (
    <section className="card p-4" aria-label="Stability">
      <h2 className="m-0 mb-2 text-sm font-bold text-ink">Stability</h2>
      <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        {[["First detected", ago(s.firstDetectedAt)], ["Confirmed", `${s.consecutiveScans} scan${s.consecutiveScans === 1 ? "" : "s"} in a row`], ["Score change", s.scoreChange === null ? NA : `${s.scoreChange > 0 ? "+" : ""}${s.scoreChange}`], ["Last confirmed", ago(s.lastConfirmedAt)]].map(([k, v]) => (
          <div key={k} className="rounded-lg bg-surface-alt px-2 py-1.5"><div className="text-2xs text-ink-faint">{k}</div><div className="font-semibold">{v}</div></div>
        ))}
      </div>
      {s.held && <p className="m-0 mt-2 text-xs text-warn">{s.held}</p>}
      {s.history.length > 1 && <p className="m-0 mt-2 text-2xs text-ink-muted">Status history: {s.history.map((h) => `${titleCase(h.status)} ${h.direction !== "NEUTRAL" ? h.direction : ""}`.trim()).join(" → ")}</p>}
      {p.activeSignal && <p className="m-0 mt-2 text-xs font-semibold text-primary">Active signal: {p.activeSignal.signal} {p.activeSignal.strategyId} · {titleCase(p.activeSignal.lifecycle)}{p.activeSignal.entryPrice ? ` at ${p.activeSignal.entryPrice}` : ""}</p>}
    </section>
  );
}

const DATA_TONE: Record<string, string> = { LIVE: "text-profit", FRESH: "text-profit", HISTORICAL_ONLY: "text-ink-muted", STALE: "text-loss", FEED_DISCONNECTED: "text-loss", INCOMPLETE: "text-warn", INSUFFICIENT_HISTORY: "text-warn", UNAVAILABLE: "text-loss" };
export const dataLabel = (d?: string) => (d === "HISTORICAL_ONLY" ? "Previous session data" : d ? titleCase(d) : NA);
export const dataTone = (d?: string) => DATA_TONE[d ?? ""] ?? "text-ink-muted";

/** Time left today (IST): to the 15:30 close and to the entry cutoffs (Intraday 15:00, Swing 14:00). */
export function sessionClockText(now = Date.now()): string {
  const ist = new Date(now + 5.5 * 3_600_000);
  const minutes = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const left = (until: number) => { const m = until - minutes; return m <= 0 ? null : m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };
  const close = left(15 * 60 + 30);
  if (!close) return "Session over";
  const intraday = left(15 * 60);
  const swing = left(14 * 60);
  return [`Closes in ${close}`, intraday ? `intraday entries ${intraday} more` : "no new intraday entries", swing ? `swing entries ${swing} more` : "no new swing entries"].join(" · ");
}

function SessionClock() {
  return <span className="text-ink-muted" title="New intraday entries stop at 15:00 IST and new swing entries at 14:00 IST, so a trade has room before the close">{sessionClockText()}</span>;
}

/** Spec §4: compact market intelligence above the radar - every number from the backend's current cycle. */
export function MarketIntelligence({ m, o, s, visible }: { m: RadarMarketDto; o?: RadarOverviewDto; s: Partial<RadarSummaryDto> & { counts?: Record<string, number> }; visible: number }) {
  const stale = m.open && m.quoteAgeSeconds !== null && m.quoteAgeSeconds > 120;
  const vc = s.visibleCounts;
  const cell = (k: string, v: string, tone = "text-ink") => <div key={k} className="min-w-[7rem]"><div className="text-2xs font-semibold uppercase tracking-wide text-ink-faint">{k}</div><div className={`text-xs font-bold ${tone}`}>{v}</div></div>;
  return (
    <section aria-label="Market intelligence" className={`mb-3 rounded-lg border px-3 py-2 ${stale ? "border-loss/40 bg-loss-soft" : "border-border bg-surface"}`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs" role="status" aria-label="Market status">
        <span className="inline-flex items-center gap-1.5 font-bold"><i className={`inline-block h-2 w-2 rounded-full ${m.open ? "bg-profit" : "bg-ink-faint"}`} />{m.open ? `Market open${m.phase !== "REGULAR" ? ` · ${titleCase(m.phase)}` : ""}` : "Market closed"}</span>
        {m.open && <SessionClock />}
        <span className="text-ink-muted" title={`Futures quotes are polled from the broker${stale ? " - delayed" : ""}`}>Prices updated: {m.lastQuoteAt ? ago(m.lastQuoteAt) : "no quotes yet"}{stale ? " - stale, trading disabled" : !m.open ? " (previous session)" : ""}</span>
        <span className="text-ink-muted">Last check of all contracts: {ago(m.lastScanAt)}{o?.nextScanAt ? ` · next ${new Date(o.nextScanAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}` : ""}{o?.scanDurationMs != null ? ` · took ${(o.scanDurationMs / 1000).toFixed(1)}s` : ""}</span>
        {!m.open && <span className="text-ink-muted">Next session: <strong className="text-ink">{m.nextSession.label}</strong></span>}
        {!m.open && <span className="text-ink-faint">Setups shown now are for the next session - not actionable.</span>}
      </div>
      {o && (
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 border-t border-border pt-2">
          {cell("Contracts checked", `${o.contractsScanned ?? NA} scanned of ${o.contractsAvailable ?? NA}`)}
          {cell("Analysed", `${o.analysed ?? NA}${o.unavailable ? ` · ${o.unavailable} unavailable` : ""}${o.failed ? ` · ${o.failed} failed` : ""}`)}
          {cell("Ready / almost ready", `${s.counts?.READY ?? 0} / ${s.counts?.WATCH ?? 0}`, (s.counts?.READY ?? 0) > 0 ? "text-profit" : "text-ink")}
          {cell("Early signs / avoid", `${s.counts?.EMERGING ?? 0} / ${s.counts?.AVOID ?? 0}`)}
          {cell("Shown with your filters", `${visible} of ${vc?.total ?? s.counts?.total ?? NA}`)}
          {cell("Earlier calls tracked", String(o.activeSignals))}
          {cell("Rising / falling / flat", `${o.breadth.bullish}↑ ${o.breadth.bearish}↓ ${o.breadth.neutral}→`)}
          {o.marketRegime && cell(`Market (${o.marketRegime.basis})`, `${titleCase(o.marketRegime.directional)} · ${titleCase(o.marketRegime.volatility)}`)}
          {o.strongestSectors.length > 0 && cell("Strongest sectors", o.strongestSectors.map((x) => `${x.sector} ${x.medianChangePercent >= 0 ? "+" : ""}${x.medianChangePercent}%`).join(", "), "text-profit")}
          {o.weakestSectors.length > 0 && cell("Weakest sectors", o.weakestSectors.map((x) => `${x.sector} ${x.medianChangePercent >= 0 ? "+" : ""}${x.medianChangePercent}%`).join(", "), "text-loss")}
        </div>
      )}
    </section>
  );
}

/** Spec §27: live signals monitored on their own - independent of today's radar score. */
const price = (v: number | string | null | undefined) => (v === null || v === undefined || v === "" ? NA : Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

/** Plain names for a tracked signal's lifecycle. */
const LIFECYCLE_TEXT: Record<string, string> = { PENDING_ENTRY: "Waiting for entry price", ACTIVE: "Entered - running", T1_HIT: "Target 1 reached", T2_HIT: "Target 2 reached" };

export function ActiveSignals({ rows, priceOf }: { rows: SignalRowDto[]; priceOf: (instrument: string) => number | null }) {
  if (!rows.length) return null;
  return (
    <section className="radar-results-card mb-3 overflow-x-auto" aria-label="Active signals">
      <div className="radar-results-title">
        <div>
          <strong>Earlier suggestions we&apos;re still tracking</strong>
          <span>
            Past calls followed until they finish, to show honestly how they turned out - <b>not new advice</b>. &quot;Profit / loss now&quot; is
            what one lot would show today had you taken it (paper result, after the entry price was hit).
          </span>
        </div>
      </div>
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-border text-left text-2xs uppercase tracking-wide text-ink-faint">
            {[
              ["Contract", null], ["Call", null], ["Stage", null], ["Entered at", null], ["Price now", null],
              ["Profit / loss now", "Per lot at today's price; R = multiples of the planned risk (1R = the loss if the stop is hit)"],
              ["Stop-loss", "Exit here if wrong - caps the loss"], ["Targets", "✓ = reached"],
              ["Best / worst so far", "Furthest it went in your favour / against you, in R"], ["Suggested", null],
            ].map(([h, tip]) => <th key={h} className="whitespace-nowrap px-2 py-2" title={tip ?? undefined}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const now = priceOf(r.instrument);
            const d = r.direction === "BUY" ? 1 : -1;
            const open = r.entryPrice !== null && now !== null ? d * (now - r.entryPrice) * r.lotSize * (r.lots ?? 1) : null;
            const openR = open !== null && r.totalRisk ? open / r.totalRisk : null;
            return (
              <tr key={r.id} className="border-b border-border last:border-0">
                <td className="px-2 py-1.5 font-bold">{r.instrument}<div className="text-2xs font-normal text-ink-faint">{titleCase(r.profile)} · {r.strategyId}</div></td>
                <td className={`px-2 font-bold ${r.direction === "BUY" ? "text-profit" : "text-loss"}`}>{r.direction}</td>
                <td className="px-2">{LIFECYCLE_TEXT[r.lifecycle] ?? titleCase(r.lifecycle)}</td>
                <td className="px-2 tabular-nums">{r.entryPrice !== null ? price(r.entryPrice) : `${price(r.entryMin)}–${price(r.entryMax)}`}</td>
                <td className="px-2 tabular-nums">{now !== null ? price(now) : NA}</td>
                <td className={`px-2 tabular-nums ${open === null ? "" : open >= 0 ? "text-profit" : "text-loss"}`}>{open === null ? NA : `${open >= 0 ? "+" : "−"}₹${Math.abs(Math.round(open)).toLocaleString("en-IN")} · ${openR!.toFixed(2)}R`}</td>
                <td className="px-2 tabular-nums">{price(r.stopLoss)}</td>
                <td className="px-2 tabular-nums">{[r.t1Hit, r.t2Hit, r.t3Hit].map((h, i) => `${h ? "✓" : ""}T${i + 1}`).join(" ")}</td>
                <td className="px-2 tabular-nums">{r.mfeR != null ? `+${r.mfeR.toFixed(2)}R / −${(r.maeR ?? 0).toFixed(2)}R` : NA}</td>
                <td className="px-2">{ago(r.issuedAt)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

export function ProfitabilityPanel({ p }: { p: FuturesPredictionDto }) {
  const pr = p.profitability;
  if (!pr) return <section className="card p-4" aria-label="Profitability"><h2 className="m-0 mb-1 text-sm font-bold text-ink">Profitability</h2><p className="m-0 text-xs text-ink-muted">No trade plan could be built: {p.readiness?.items.find((i) => i.key === "rr")?.detail ?? "no candidate strategy"}.</p></section>;
  return (
    <section className="card p-4" aria-label="Profitability">
      <h2 className="m-0 mb-2 text-sm font-bold text-ink">Profit / loss per lot (after estimated charges)</h2>
      <table className="w-full text-xs">
        <thead><tr className="text-left text-2xs uppercase tracking-wide text-ink-faint"><th className="py-1">Target</th><th className="text-right">Price</th><th className="text-right">Gross</th><th className="text-right">Charges</th><th className="text-right">Net</th><th className="text-right">Net R:R</th></tr></thead>
        <tbody>
          {pr.targets.map((t) => <tr key={t.target} className="border-t border-border"><td className="py-1 font-semibold">T{t.target}</td><td className="text-right tabular-nums">{t.level}</td><td className="text-right tabular-nums">{rupees(t.grossProfit)}</td><td className="text-right tabular-nums">{rupees(t.charges)}</td><td className="text-right font-semibold tabular-nums text-profit">{rupees(t.netProfit)}</td><td className={`text-right font-semibold tabular-nums ${t.netRewardRisk < 1 ? "text-loss" : ""}`}>1 : {t.netRewardRisk.toFixed(2)}</td></tr>)}
          <tr className="border-t border-border"><td className="py-1 font-semibold">Stop</td><td className="text-right tabular-nums">{p.stopLoss}</td><td className="text-right tabular-nums">−{rupees(pr.grossLossAtStop)}</td><td className="text-right tabular-nums">{rupees(pr.chargesAtStop)}</td><td className="text-right font-semibold tabular-nums text-loss">−{rupees(pr.netLossAtStop)}</td><td /></tr>
        </tbody>
      </table>
      <p className="m-0 mt-2 text-xs text-ink-muted">Reference entry {pr.referenceEntry} (zone midpoint) · at the least favourable entry {pr.worstEntry} the loss at stop is −{rupees(pr.netLossAtStopWorstEntry)} · risk {pr.riskPerUnit} per unit, {rupees(pr.riskPerLot)} per lot · slippage estimate {rupees(pr.slippageEstimate)} ({pr.slippageBps} bps a side, shown separately).</p>
      <p className="m-0 mt-1 text-2xs text-ink-faint">{pr.note}</p>
    </section>
  );
}

export function CapitalPanel({ p }: { p: FuturesPredictionDto }) {
  const e = p.eligibility;
  if (!e) return null;
  const tone = e.status === "ELIGIBLE" ? "text-profit" : e.status === "BLOCKED" ? "text-loss" : "text-warn";
  return (
    <section className="card p-4" aria-label="Capital and risk">
      <h2 className="m-0 mb-1 text-sm font-bold text-ink">Capital and risk · <span className={tone}>{e.status === "NOT_ASSESSED" ? "Not fully assessed" : titleCase(e.status)}</span></h2>
      <ul className="m-0 mb-2 list-disc pl-4 text-xs text-ink-muted">{e.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
      <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        {[["Your capital", rupees(e.capital)], ["Risk budget / trade", rupees(e.riskBudget)], ["Risk per lot (worst entry)", rupees(e.riskPerLot)], ["Risk-based lots", e.riskLots ?? NA], [`Margin per lot${e.marginIsEstimate ? " (est.)" : ""}`, rupees(e.marginPerLot)], ["Margin-based lots", e.marginLots ?? NA], ["Permitted lots", e.permittedLots ?? NA], ["Open positions", e.maxOpenPositions !== null ? `${e.openPositions ?? 0} / ${e.maxOpenPositions}` : NA]].map(([k, v]) => (
          <div key={String(k)} className="rounded-lg bg-surface-alt px-2 py-1.5"><div className="text-2xs text-ink-faint">{k}</div><div className="font-semibold">{String(v)}</div></div>
        ))}
      </div>
      <p className="m-0 mt-1 text-2xs text-ink-faint">Permitted lots = the smallest of risk-based lots, margin-based lots and the per-trade lot limit. Margin is an estimate (no broker margin API) - setup quality and your eligibility are judged separately.</p>
    </section>
  );
}
