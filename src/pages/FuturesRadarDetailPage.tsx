import { Link, Navigate, useLocation, useParams } from "react-router-dom";
import { AiReviewNote } from "../components/AiReviewNote";
import {
  ArrowLeft,
  Ban,
  CircleCheck,
  CircleDashed,
  CircleX,
  Radar,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  useGetFuturesRadarQuery,
  useGetFuturesStatusQuery,
  type FuturesPredictionDto,
  type FuturesProfile,
  type FuturesSignal,
} from "../api/futuresApi";
import { uiStatus } from "./FuturesRadarPage";
import {
  CapitalPanel,
  IntelPanel,
  ProfitabilityPanel,
  ReadinessPanel,
  ScoreBreakdownPanel,
  StabilityPanel,
  StrategyHistoryPanel,
  TimeframePanel,
  dataLabel,
  dataTone,
} from "../features/futures/FuturesDecisionPanels";
import { useAppTheme } from "../features/theme/ThemeProvider";

/* ── Formatters & Constants ─────────────────────────────────────────── */
const NA = "—";

const inr = (v: number | null | undefined, d = 2) =>
  v === null || v === undefined ? NA : v.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });

const rupees = (v: number | null | undefined) =>
  v === null || v === undefined ? NA : `₹${Math.round(Math.abs(v)).toLocaleString("en-IN")}`;

const label = (s: string) =>
  s
    .split("_")
    .map((w) => (w ? w[0] + w.slice(1).toLowerCase() : ""))
    .join(" ");

/* ── Theme Badge Styles ─────────────────────────────────────────────── */
function signalBadgeCls(signal: FuturesSignal, dark: boolean): string {
  if (signal === "BUY") {
    return dark ? "border border-emerald-500/45 bg-emerald-500/15 text-emerald-300" : "border border-emerald-200 bg-emerald-50 text-emerald-700";
  }
  if (signal === "SELL") {
    return dark ? "border border-rose-500/45 bg-rose-500/15 text-rose-300" : "border border-rose-200 bg-rose-50 text-rose-700";
  }
  return dark ? "border border-[#363d4d] bg-[#12151c] text-slate-300" : "border border-slate-200 bg-slate-100 text-slate-600";
}

function statusBadgeCls(status: string, dark: boolean): string {
  if (status === "READY") {
    return dark ? "border border-emerald-500/50 bg-emerald-500/15 text-emerald-300" : "border border-emerald-200 bg-emerald-50 text-emerald-700";
  }
  if (status === "WATCH") {
    return dark ? "border border-amber-500/45 bg-amber-500/15 text-amber-300" : "border border-amber-200 bg-amber-50 text-amber-800";
  }
  if (status === "REJECTED" || status === "AVOID") {
    return dark ? "border border-rose-500/45 bg-rose-500/15 text-rose-300" : "border border-rose-200 bg-rose-50 text-rose-700";
  }
  return dark ? "border border-[#363d4d] bg-[#12151c] text-slate-300" : "border border-slate-200 bg-slate-100 text-slate-600";
}

function dirToneCls(direction: string): string {
  if (direction === "BULLISH" || direction === "BUY" || direction === "UP") return "text-profit";
  if (direction === "BEARISH" || direction === "SELL" || direction === "DOWN") return "text-loss";
  return "text-ink-muted";
}

function Mark({ passed }: { passed: boolean | null }) {
  if (passed === true) return <CircleCheck size={15} className="mt-0.5 shrink-0 text-profit" aria-label="passed" />;
  if (passed === false) return <CircleX size={15} className="mt-0.5 shrink-0 text-loss" aria-label="failed" />;
  return <CircleDashed size={15} className="mt-0.5 shrink-0 text-ink-faint" aria-label="no data" />;
}

export function FuturesRadarDetailPage() {
  const { dark } = useAppTheme();
  const { profile: rawProfile, instrument: rawInstrument } = useParams<{ profile: string; instrument: string }>();
  const location = useLocation();
  const statePrediction = (location.state as { prediction?: FuturesPredictionDto } | null)?.prediction;

  const profile: FuturesProfile = rawProfile === "INTRADAY" || rawProfile === "POSITIONAL" ? rawProfile : "SWING";
  const instrument = decodeURIComponent(rawInstrument ?? "").toUpperCase();

  const { data: status, isLoading: statusLoading } = useGetFuturesStatusQuery();
  const radarOn = !!status?.features.FUTURES_RADAR_ENABLED;
  const { data, isLoading } = useGetFuturesRadarQuery(
    { profile },
    { skip: !radarOn, pollingInterval: 30_000, skipPollingIfUnfocused: true },
  );

  if (statusLoading) {
    return (
      <div className="page p-6">
        <p className={`text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}>Loading contract details…</p>
      </div>
    );
  }
  if (!status?.enabled) return <Navigate to="/" replace />;
  if (!radarOn) return <Navigate to="/futures" replace />;

  const p = data?.items.find((item) => item.instrument.toUpperCase() === instrument && item.profile === profile) ?? statePrediction;

  if (!p && isLoading) {
    return (
      <div className="page p-6">
        <p className={`text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}>Loading {instrument} evaluation…</p>
      </div>
    );
  }

  if (!p) {
    return (
      <div className="page p-6">
        <Link to="/futures/radar" className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-400 no-underline hover:underline">
          <ArrowLeft size={14} /> Back to Futures Radar
        </Link>
        <section className={`mt-4 rounded-2xl border p-6 text-xs ${dark ? "border-[#272c38] bg-[#171b24] text-slate-300" : "border-slate-200 bg-white text-slate-600"}`}>
          No active {label(profile)} radar evaluation found for <strong>{instrument || "this instrument"}</strong>.
        </section>
      </div>
    );
  }

  const traded = p.signal !== "NO_TRADE";
  const buyPct = Math.min(100, Math.max(0, (p.technicalScore.buy / Math.max(1, p.technicalScore.buyMax)) * 100));
  const sellPct = Math.min(100, Math.max(0, (p.technicalScore.sell / Math.max(1, p.technicalScore.sellMax)) * 100));
  const passedChecks = p.riskChecks.filter((c) => c.passed === true).length;

  return (
    <div className="page p-4 md:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link to="/futures/radar" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
          <ArrowLeft size={16} /> Back to Futures Radar
        </Link>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-surface-sunken px-2.5 py-0.5 text-xs font-semibold text-ink-muted">{label(p.profile)}</span>
          {traded && (
            <Link
              className="card-action inline-flex"
              to={`/futures/paper?${new URLSearchParams({
                instrumentKey: p.instrumentKey,
                side: p.signal,
                stop: String(p.stopLoss ?? ""),
                target: String(p.targets[1]?.level ?? ""),
                predictionId: p.predictionId,
              }).toString()}`}
            >
              Paper trade this
            </Link>
          )}
        </div>
      </div>

      {/* Hero Summary Card */}
      <section className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <Radar size={20} className="text-primary" />
              <h1 className="m-0 text-xl font-bold text-ink">{p.instrument}</h1>
              <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${signalBadgeCls(p.signal, dark)}`}>
                {p.signal === "NO_TRADE" ? "NO TRADE" : p.signal}
              </span>
              {/* Only Ready, Watch and Avoid are shown as a status. */}
              {uiStatus(p) && (
                <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadgeCls(uiStatus(p)!, dark)}`}>
                  {label(uiStatus(p)!)}
                </span>
              )}
              {p.personalBlock && (
                <span className="inline-flex items-center gap-1 rounded-full bg-loss-soft px-2.5 py-0.5 text-xs font-semibold text-loss">
                  <Ban size={12} /> {p.personalBlock}
                </span>
              )}
            </div>
            <p className="m-0 mt-1 text-xs text-ink-muted">
              {p.contract} · Spot {inr(p.spotPrice)} · Expiry {p.expiry}{p.tradingDaysToExpiry != null ? ` (${p.tradingDaysToExpiry} trading sessions)` : ""}
            </p>
            <p className="m-0 mt-1 flex flex-wrap gap-2 text-xs">
              {p.session && <span className="rounded-full bg-surface-sunken px-2 py-0.5 font-semibold">{p.session.label}</span>}
              {p.dataStatus && <span className={`rounded-full bg-surface-sunken px-2 py-0.5 font-semibold ${dataTone(p.dataStatus)}`}>{dataLabel(p.dataStatus)}{p.lastQuoteAt ? ` · quote ${new Date(p.lastQuoteAt).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}` : ""}</span>}
              {p.classification && <span className="rounded-full bg-surface-sunken px-2 py-0.5 font-semibold">Bias: {p.classification.direction === "NEUTRAL" ? "neutral" : `${p.classification.direction === "BUY" ? "bullish" : "bearish"} (${p.classification.setupScore.toFixed(0)}/100)`} · Action: {p.signal === "NO_TRADE" ? "NO TRADE" : p.signal}</span>}
              {p.eligibility && <span className="rounded-full bg-surface-sunken px-2 py-0.5 font-semibold">Execution: {p.eligibility.status.replace(/_/g, " ").toLowerCase()}</span>}
            </p>
          </div>

          <div className="text-right">
            <div className="text-2xl font-bold text-ink">{inr(p.referencePrice)}</div>
            <div className={`text-sm font-semibold ${p.changePct === null ? "text-ink-faint" : p.changePct >= 0 ? "text-profit" : "text-loss"}`}>
              {p.changePct === null ? "—" : `${p.changePct >= 0 ? "+" : ""}${p.changePct.toFixed(2)}%`}
            </div>
          </div>
        </div>

        {/* Key Metrics Strip */}
        <div className="mt-5 grid gap-3 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg bg-surface-alt p-3">
            <div className="text-[11px] font-medium uppercase tracking-wide text-ink-faint">Buy / Sell Score</div>
            <div className="mt-1 flex items-baseline gap-1.5 text-base font-bold">
              <span className="text-profit">{p.technicalScore.buy.toFixed(0)}</span>
              <span className="text-ink-faint">/</span>
              <span className="text-loss">{p.technicalScore.sell.toFixed(0)}</span>
              <span className="ml-auto text-xs font-normal text-ink-faint">max {p.technicalScore.buyMax}</span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <div className="h-1.5 overflow-hidden rounded-full bg-surface-sunken">
                <div className="h-full bg-profit" style={{ width: `${buyPct}%` }} />
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-surface-sunken">
                <div className="h-full bg-loss" style={{ width: `${sellPct}%` }} />
              </div>
            </div>
          </div>

          <div className="rounded-lg bg-surface-alt p-3">
            <div className="text-[11px] font-medium uppercase tracking-wide text-ink-faint">Market Regime</div>
            <div className="mt-1 text-sm font-semibold text-ink">{label(p.marketRegime.directional)}</div>
            <div className="mt-0.5 text-xs text-ink-muted">
              Lean: <span className={`font-semibold ${dirToneCls(p.marketView.lean)}`}>{label(p.marketView.lean)}</span> ({p.marketView.leanStrength > 0 ? "+" : ""}{p.marketView.leanStrength.toFixed(0)})
            </div>
          </div>

          <div className="rounded-lg bg-surface-alt p-3">
            <div className="text-[11px] font-medium uppercase tracking-wide text-ink-faint">Open Interest</div>
            <div className="mt-1 text-sm font-semibold text-ink">
              {p.oiClassification === "UNAVAILABLE" ? "Unavailable" : label(p.oiClassification)}
            </div>
            <div className="mt-0.5 text-xs text-ink-muted">Strategy: {p.strategyName ?? "None qualified"}</div>
          </div>

          <div className="rounded-lg bg-surface-alt p-3">
            <div className="text-[11px] font-medium uppercase tracking-wide text-ink-faint">Risk &amp; Data Checks</div>
            <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-ink">
              <ShieldCheck size={15} className="text-primary" />
              {passedChecks} / {p.riskChecks.length} passed
            </div>
            <div className="mt-0.5 text-xs text-ink-muted">
              {p.marketView.expectedRange ? `${p.marketView.expectedRange.horizonDays}d range ${inr(p.marketView.expectedRange.lower, 0)}–${inr(p.marketView.expectedRange.upper, 0)}` : "Range unavailable"}
            </div>
          </div>
        </div>
      </section>

      {/* Why / when / when not: readiness, timeframes, score, futures context, track record, stability */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <ReadinessPanel p={p} />
        <ProfitabilityPanel p={p} />
        <CapitalPanel p={p} />
        <TimeframePanel p={p} />
        <ScoreBreakdownPanel p={p} />
        <IntelPanel p={p} />
        <StrategyHistoryPanel p={p} />
        <StabilityPanel p={p} />
      </div>

      {/* Main 2-Column Content */}
      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        {/* Left Column: Plan / Why NO TRADE, Checks, Prediction, Evidence */}
        <div className="min-w-0 space-y-4 lg:col-span-5">
          {traded ? (
            <section className="card p-4">
              <h2 className="m-0 mb-2 flex items-center gap-2 text-sm font-bold text-ink">
                {p.positionDirection === "LONG" ? <TrendingUp size={16} className="text-profit" /> : <TrendingDown size={16} className="text-loss" />}
                Trade Plan · {p.positionDirection} ({p.strategyName})
              </h2>
              <div className="space-y-1.5 text-xs text-ink">
                <div className="flex justify-between gap-2"><span className="text-ink-muted">Holding period</span><span className="font-medium">{p.expectedHoldingDuration}</span></div>
                <div className="flex justify-between gap-2"><span className="text-ink-muted">Entry range</span><span className="font-semibold">{inr(p.entryRange.minimum)} – {inr(p.entryRange.maximum)}</span></div>
                <div className="flex justify-between gap-2"><span className="text-ink-muted">Stop-loss ({p.stopSource === "STRUCTURE" ? "structure" : "ATR"})</span><span className="font-semibold text-loss">{inr(p.stopLoss)}</span></div>
                {p.targets.map((t) => (
                  <div key={t.multiple} className="flex justify-between gap-2">
                    <span className="text-ink-muted">Target {t.multiple} ({t.multiple}R)</span>
                    <span className="font-semibold text-profit">{inr(t.level)}</span>
                  </div>
                ))}
                <div className="mt-2 border-t border-border pt-2 text-ink-muted">
                  Per lot ({p.lotSize}): risk <strong className="text-ink">{rupees(p.plannedRisk)}</strong> · stress loss <strong className="text-ink">{rupees(p.stressedLoss)}</strong> · net T1 <strong className="text-profit">{rupees(p.scenarioPerLot?.netProfitAtTarget1)}</strong> · T2 <strong className="text-profit">{rupees(p.scenarioPerLot?.netProfitAtTarget2)}</strong> · T3 <strong className="text-profit">{rupees(p.scenarioPerLot?.netProfitAtTarget3)}</strong>
                  {p.rewardRiskByTarget && <div className="mt-1">Reward : risk after charges - T1 <strong className="text-ink">1 : {p.rewardRiskByTarget[0].toFixed(2)}</strong> · T2 <strong className="text-ink">1 : {p.rewardRiskByTarget[1].toFixed(2)}</strong> · T3 <strong className="text-ink">1 : {p.rewardRiskByTarget[2].toFixed(2)}</strong></div>}
                </div>
              </div>
            </section>
          ) : (
            <section className="card p-4">
              <h2 className="m-0 mb-2 text-sm font-bold text-ink">Why NO TRADE</h2>
              <ul className="m-0 list-disc space-y-1 pl-4 text-xs text-ink-muted break-words">
                {p.rejectionReasons.map((r) => <li key={r}>{r}</li>)}
              </ul>
            </section>
          )}

          {p.aiReview && <section className="card p-4"><AiReviewNote review={p.aiReview} /></section>}

          {p.intelligence && (
            <section className="card p-4" aria-label="Evidence by category">
              <h2 className="m-0 mb-1 text-sm font-bold text-ink">Evidence by category</h2>
              <p className="m-0 mb-2.5 text-xs text-ink-muted">
                Bullish <b className="text-profit">{p.intelligence.bull ?? "—"}</b> · Bearish <b className="text-loss">{p.intelligence.bear ?? "—"}</b> out of 100, from {p.intelligence.coverage} of 100 points we can measure today · {p.intelligence.band}
              </p>
              <table className="w-full text-xs">
                <thead><tr className="text-left text-ink-muted"><th className="py-1 font-semibold">Category</th><th className="py-1 text-right font-semibold">Bull</th><th className="py-1 text-right font-semibold">Bear</th><th className="py-1 text-right font-semibold">Max</th></tr></thead>
                <tbody>
                  {p.intelligence.components.map((c) => (
                    <tr key={c.key} className={c.available ? "" : "text-ink-faint"} title={c.detail}>
                      <td className="py-1"><span className="font-semibold">{c.label}</span><span className="block text-[11px] text-ink-muted">{c.detail}</span></td>
                      <td className="py-1 text-right">{c.available ? c.bull : "n/a"}</td>
                      <td className="py-1 text-right">{c.available ? c.bear : "n/a"}</td>
                      <td className="py-1 text-right">{c.max}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="m-0 mt-2 text-[11px] text-ink-muted">{p.intelligence.note}</p>
            </section>
          )}

          <section className="card p-4">
            <h2 className="m-0 mb-2.5 text-sm font-bold text-ink">Risk &amp; Data Checks</h2>
            <ul className="m-0 list-none space-y-2 p-0 text-xs">
              {p.riskChecks.map((c) => (
                <li key={c.check} className="flex items-start gap-2">
                  <Mark passed={c.passed} />
                  <div className="min-w-0 break-words">
                    <span className="font-semibold text-ink">{c.check}</span>
                    <span className="text-ink-muted"> — {c.detail}</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="card p-4">
            <h2 className="m-0 mb-2.5 text-sm font-bold text-ink">Prediction &amp; Expected Range</h2>
            <div className="space-y-2 text-xs text-ink-muted break-words">
              <div>
                {p.marketView.enginePrediction ? (
                  <>
                    <strong className="text-ink">{p.marketView.enginePrediction.source}:</strong>{" "}
                    <strong className={dirToneCls(p.marketView.enginePrediction.direction)}>
                      {label(p.marketView.enginePrediction.direction)}
                    </strong>{" "}
                    ({(p.marketView.enginePrediction.probabilityUp * 100).toFixed(0)}% up, confidence {p.marketView.enginePrediction.directionConfidence.toFixed(0)}) — {p.marketView.enginePrediction.summary}
                  </>
                ) : (
                  "Prediction engine: no recent read for this underlying."
                )}
              </div>
              <div>
                <strong className="text-ink">Futures lean:</strong>{" "}
                <strong className={dirToneCls(p.marketView.lean)}>{label(p.marketView.lean)}</strong>{" "}
                (BUY {p.technicalScore.buy.toFixed(0)} vs SELL {p.technicalScore.sell.toFixed(0)})
              </div>
              {p.marketView.expectedRange && (
                <div>
                  <strong className="text-ink">Expected range:</strong>{" "}
                  {inr(p.marketView.expectedRange.lower)} – {inr(p.marketView.expectedRange.upper)} ({p.marketView.expectedRange.basis}; volatility {p.marketView.expectedRange.annualVolatilityPct}%/yr)
                </div>
              )}
            </div>
          </section>

          {(p.supportingFactors.length > 0 || p.contradictoryFactors.length > 0 || p.missingFactors.length > 0) && (
            <section className="card p-4">
              <h2 className="m-0 mb-2 text-sm font-bold text-ink">Evidence</h2>
              <div className="space-y-1 text-xs break-words">
                {p.supportingFactors.map((f) => <div key={f} className="text-profit">+ {f}</div>)}
                {p.contradictoryFactors.map((f) => <div key={f} className="text-loss">− {f}</div>)}
                {p.missingFactors.map((f) => <div key={f} className="text-ink-faint">∅ {f}</div>)}
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Strategies */}
        <div className="min-w-0 lg:col-span-7">
          <section className="card p-4">
            <h2 className="m-0 mb-3 text-sm font-bold text-ink">Strategy Checklist</h2>
            <div className="space-y-2.5">
              {p.strategies.map((s) => {
                const failedCount = s.conditions.filter((c) => c.required && c.passed === false).length;
                return (
                  <details
                    key={`${s.id}-${s.side}`}
                    className={`rounded-lg border p-3 text-xs ${s.eligible ? "border-profit/40 bg-profit-soft/20" : "border-border bg-surface-alt"}`}
                    open={s.eligible || failedCount <= 2}
                  >
                    <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 font-medium">
                      <span className={s.eligible ? "font-bold text-ink" : "font-semibold text-ink"}>
                        {s.id} {s.name} · <span className={s.side === "BUY" ? "text-profit" : "text-loss"}>{s.side}</span>
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${s.eligible ? "bg-profit-soft text-profit" : "bg-surface-sunken text-ink-muted"}`}>
                        {s.eligible ? "All conditions met" : `${failedCount} required not met`}
                      </span>
                    </summary>
                    <ul className="m-0 mt-2.5 list-none space-y-1.5 border-t border-border/60 p-0 pt-2.5">
                      {s.conditions.map((c) => (
                        <li key={c.name} className="flex items-start gap-2">
                          <Mark passed={c.passed} />
                          <div className="min-w-0 break-words">
                            <span className="font-medium text-ink">{c.name}</span>
                            {!c.required && <span className="ml-1 rounded bg-surface-sunken px-1 py-0.5 text-[10px] text-ink-faint">preferred</span>}
                            <span className="text-ink-muted"> — {c.detail}</span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </details>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      <p className="mt-4 text-[11px] text-ink-faint">
        Scores rank the evidence; they aren&apos;t win probabilities. Futures carry margin and can lose more than the stop in a gap. Not investment advice.
      </p>
    </div>
  );
}
