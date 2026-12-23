import type { ReactNode } from "react";
import { AiReviewNote } from "../components/AiReviewNote";
import { AlertTriangle, ArrowLeft, BrainCircuit, CalendarClock, CheckCircle2, Clock3, Compass, Gauge, Newspaper, PauseCircle, Radio, ShieldAlert, Sparkles, TrendingDown, TrendingUp, XCircle } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { useOpportunityDetail } from "../features/radar/useOpportunityDetail";
import type { ConfidenceLevel, OpportunityResponseDto, StrategyType } from "../api/types";
import { isWeakSetup, signalPill, weakReason } from "../utils/setupQuality";
import { EntryTicket } from "../components/EntryTicket";
import { LockTradeButton } from "../components/LockTradeButton";
import { BuyButton } from "../components/BuyButton";
import { HeldPositionNotice } from "../components/HeldPositionNotice";
import { GradeBreakdown } from "../components/GradeChip";
import { SocketStatus } from "../components/SocketStatus";
import { OiChainButton } from "../components/OiChainButton";
import { PayoffChart } from "../components/PayoffChart";
import { OpportunityAssistant } from "../components/OpportunityAssistant";
import { riskLabel, riskTierForStrategy } from "../utils/risk";
import { moveText } from "../utils/holdingOutlook";
import { edgeHoldText } from "../features/radar/radarView";

const label = (value: string) => value.split("_").map((word) => word[0] + word.slice(1).toLowerCase()).join(" ");
const money = (value: number | null) =>
  value === null ? "Unlimited" : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
const scoreLabels: Record<string, string> = {
  regimeClarity: "Market regime", liquidity: "Liquidity", ivPositioning: "IV positioning", vixAdjustment: "VIX environment",
  expirySweetSpot: "Time to expiry", riskRewardScore: "Risk / reward", eventRiskPenalty: "Event risk", riskLevelAdjustment: "Profile fit",
};

function Card({ title, eyebrow, icon, children, id, className = "" }: { title: string; eyebrow: string; icon?: ReactNode; children: ReactNode; id?: string; className?: string }) {
  return (
    <section id={id} className={`detail-card opportunity-card ${className}`}>
      <div className="detail-card-title">
        <div>
          <span className="text-2xs font-semibold uppercase tracking-wide text-ink-faint">{eyebrow}</span>
          <h2 className="text-sm font-bold text-ink">{title}</h2>
        </div>
        {icon}
      </div>
      {children}
    </section>
  );
}

function Bullets({ items, tone }: { items: string[]; tone: "good" | "bad" | "neutral" }) {
  if (items.length === 0) return <p className="text-2xs text-ink-faint">None</p>;
  const Icon = tone === "good" ? CheckCircle2 : tone === "bad" ? XCircle : AlertTriangle;
  const color = tone === "good" ? "text-profit" : tone === "bad" ? "text-loss" : "text-warn";
  return (
    <ul className="flex flex-col gap-1">
      {items.map((text) => (
        <li key={text} className="flex items-start gap-1.5 text-2xs text-ink-muted"><Icon size={13} className={`${color} shrink-0 mt-px`} /> {text}</li>
      ))}
    </ul>
  );
}

const zone = (z: { from: number | null; to: number | null }) =>
  z.from === null ? `below ₹${z.to?.toLocaleString("en-IN")}` : z.to === null ? `above ₹${z.from.toLocaleString("en-IN")}` : `₹${z.from.toLocaleString("en-IN")} – ₹${z.to.toLocaleString("en-IN")}`;
const time = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
/** §57: a 0-100 model agreement shown as a level, never as a percentage. */
const levelOf = (value: number): ConfidenceLevel => (value >= 60 ? "HIGH" : value >= 35 ? "MEDIUM" : "LOW");

const pct = (value: number | null | undefined) => (value === null || value === undefined ? "—" : `${Math.round(value)}`);

/** The engine's cash-equity setup for a stock with no option structure - lockable for monitoring, never an order. */
/** From 14:45 IST a new cash short has too little session left - it would have to be covered almost at once. */
function lateForShort(now = new Date()): boolean {
  const ist = new Date(now.getTime() + 5.5 * 3_600_000);
  return ist.getUTCHours() * 60 + ist.getUTCMinutes() >= 14 * 60 + 45;
}

function StockSetupCard({ symbol, setup }: { symbol: string; setup: NonNullable<OpportunityResponseDto["equitySetup"]> }) {
  const long = setup.strategy === "CASH_EQUITY_LONG";
  const inr = (value: number | null) => (value === null ? "—" : `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`);
  return (
    <section className="detail-card opportunity-card mt-3" aria-label="Stock setup">
      <span className="text-2xs font-semibold uppercase tracking-wide text-ink-faint">Stock setup (cash equity)</span>
      <h2 className="text-sm font-bold text-ink">{symbol} · {long ? "Long" : "Short"} · {label(setup.status)}</h2>
      <p className="text-2xs text-ink-muted mt-1">{setup.reason}</p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2 text-2xs">
        <span>Entry <strong className="block text-ink">{inr(setup.entryPrice)}</strong></span>
        <span>Stop <strong className="block text-loss">{inr(setup.stopLoss)}</strong></span>
        <span>Targets <strong className="block text-profit">{inr(setup.target1)}{setup.target2 ? ` / ${inr(setup.target2)}` : ""}</strong></span>
        <span>Reward/risk <strong className="block text-ink">{setup.riskReward?.toFixed(2) ?? "—"}</strong></span>
        <span>Shares (sized) <strong className="block text-ink">{setup.shares}</strong></span>
        <span>Risk per share <strong className="block text-ink">{inr(setup.riskPerShare)}</strong></span>
        <span>Capital <strong className="block text-ink">{inr(setup.capitalRequired)}</strong></span>
        <span>Max loss to stop <strong className="block text-ink">{inr(setup.maxLoss)}</strong></span>
        {setup.estimatedCharges != null && <span>Delivery charges (est.) <strong className="block text-ink">{inr(setup.estimatedCharges)}</strong></span>}
      </div>
      {long && setup.checks && setup.checks.length > 0 && (
        <ul className="mt-2 grid list-none gap-1 p-0 sm:grid-cols-3" aria-label="Swing checks">
          {setup.checks.map((check) => (
            <li key={check.rule} className="rounded-md border border-border bg-surface-alt px-2.5 py-1.5 text-2xs">
              <span className={`font-semibold ${check.ok === null ? "text-ink-faint" : check.ok ? "text-profit" : "text-warn"}`}>
                {check.ok === null ? "–" : check.ok ? "✓" : "!"} {check.rule}
              </span>
              <span className="block text-ink-muted">{check.detail}</span>
            </li>
          ))}
        </ul>
      )}
      {setup.entryTrigger && <p className="text-2xs text-ink-muted mt-2">Entry condition: {setup.entryTrigger}</p>}
      {setup.invalidation && <p className="text-2xs text-ink-muted">Invalidates if: {setup.invalidation}</p>}
      {setup.keyRisks.length > 0 && <p className="text-2xs text-ink-faint">Risks: {setup.keyRisks.join("; ")}</p>}
      {!long && (
        <p role="note" className="mt-2 rounded-md border border-warn/40 bg-warn-soft px-3 py-2 text-2xs text-warn">
          <strong>Intraday only.</strong> A short sale in the cash market must be bought back the same day - cover by 15:15 IST, or the broker squares it off around 15:20 with a charge. {lateForShort() ? "It is too late in today's session to open one." : "Only take it if the target can be reached today."}
        </p>
      )}
      {setup.entryPrice !== null && setup.stopLoss !== null && setup.shares > 0 && (
        <section className="mt-2 rounded-md border border-border bg-surface-alt p-3" aria-label="How to place it">
          <p className="text-2xs font-semibold uppercase tracking-wide text-ink-faint">How to place it in your broker app</p>
          <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-xs text-ink tabular-nums">
            <li><strong className={long ? "text-profit" : "text-loss"}>{long ? "BUY" : "SELL"}</strong> {setup.shares} {symbol} shares{long ? "" : " (intraday / MIS)"} - limit {inr(setup.entryPrice)}{setup.entryTrigger ? ", only once the entry condition is met" : ""}</li>
            <li>Place a stop-loss order to {long ? "SELL" : "BUY"} {setup.shares} at {inr(setup.stopLoss)} as soon as it fills - don't rely on watching it.</li>
            {setup.target1 !== null && <li>Book part at {inr(setup.target1)}{setup.target2 ? ` and the rest near ${inr(setup.target2)}` : ""} - the alerts will remind you.</li>}
          </ol>
        </section>
      )}
      <LockTradeButton symbol={symbol} strategy={setup.strategy} legs={[{ action: long ? "BUY" : "SELL", optionType: "EQ", strike: 0, expiry: "" }]} kind="STOCK" />
      <p className="text-2xs text-ink-faint mt-1">A gap through the stop can lose more than the stop distance. Locking only monitors it - no order is placed.</p>
    </section>
  );
}

function Row({ label: rowLabel, value, valueClass }: { label: string; value: ReactNode; valueClass?: string }) {
  return (
    <div className="opportunity-data-row">
      <span>{rowLabel}</span>
      <strong className={valueClass ?? ""}>{value}</strong>
    </div>
  );
}

export function OpportunityDetailPage() {
  const { symbol = "NIFTY", strategy = "" } = useParams();
  const { data, isLoading, isLive } = useOpportunityDetail(symbol);
  // "/best" (from a stock's radar row) = whatever is best for it right now; otherwise only ever the strategy that was
  // opened - silently showing a different one would misrepresent what the user picked.
  const wantsBest = strategy === "best";
  const item = wantsBest ? data?.opportunities[0] : data?.opportunities.find((opportunity) => opportunity.strategy === strategy as StrategyType);
  const [lastQualifiedAt, setLastQualifiedAt] = useState<string | null>(null);
  useEffect(() => {
    if (item) setLastQualifiedAt(data?.evaluatedAt ?? new Date().toISOString());
  }, [item, data?.evaluatedAt]);

  if (isLoading) return <div className="page p-6"><p className="text-sm text-ink-muted">Recalculating opportunity…</p></div>;
  if (!data) {
    return (
      <div className="page p-6">
        <Link className="text-sm text-primary hover:underline" to="/radar">← Opportunity Radar</Link>
        <p className="text-sm text-ink-muted mt-3">Couldn't load {symbol} right now - live data may be reconnecting. This page retries automatically.</p>
      </div>
    );
  }
  if (!item) {
    const rejection = wantsBest ? undefined : data.rejectedStrategies?.find((entry) => entry.strategy === strategy);
    const status = data.radarStatus ?? data.finalState ?? "NO_TRADE";
    return (
      <div className="page p-6">
        <Link className="text-sm text-primary hover:underline" to="/radar">← Opportunity Radar</Link>
        <section className="detail-card opportunity-card mt-3">
          <h1 className="text-sm font-bold text-ink">
            {wantsBest ? `${symbol} has no suitable strategy right now` : `${symbol} · ${strategy ? label(strategy) : "setup"} isn't qualifying right now`}
          </h1>
          <p className="text-2xs text-ink-faint mt-1">
            Radar status: {label(status)} · checked {time(data.evaluatedAt)}
            {lastQualifiedAt ? ` · last qualified ${time(lastQualifiedAt)}` : ""}
          </p>
          <p className="text-sm text-ink-muted mt-3">
            <strong className="text-ink">Why: </strong>
            {rejection?.reason ?? data.noOpportunityReason ?? "It didn't pass every check on the latest scan."}
            {rejection?.code === "USER_PREFERENCE" && (
              <>
                {" - "}
                <Link className="text-primary hover:underline" to="/preferences">change your preferred strategies in Settings</Link>
              </>
            )}
          </p>
          {data.prediction?.summary && <p className="text-2xs text-ink-muted mt-2"><strong className="text-ink">Market read: </strong>{data.prediction.summary}</p>}
          <HeldPositionNotice symbol={symbol} />
          {data.opportunities.length > 0 && (
            <div className="mt-3 text-2xs text-ink-muted">
              <strong className="text-ink">Qualifying now for {symbol}: </strong>
              {data.opportunities.map((opportunity, index) => (
                <span key={opportunity.strategy}>
                  {index > 0 ? ", " : ""}
                  <Link className="text-primary hover:underline" to={`/opportunity/${symbol}/${opportunity.strategy}`}>{label(opportunity.strategy)}</Link>
                </span>
              ))}
            </div>
          )}
          <p className="text-2xs text-ink-faint mt-3">This page stays live - if the setup qualifies again on a later scan it reappears here automatically.</p>
        </section>
        {data.equitySetup && data.equitySetup.entryPrice !== null && data.equitySetup.stopLoss !== null && !["NO_TRADE", "DATA_INVALID"].includes(data.equitySetup.status) && <StockSetupCard symbol={symbol} setup={data.equitySetup} />}
      </div>
    );
  }
  const { indicators } = data.regime;
  const weak = isWeakSetup(item);
  const weakNote = weak ? weakReason({ grade: item.grade, maxLoss: item.payoff.netMaxLoss ?? item.payoff.maxLoss, maxProfit: item.payoff.netMaxProfit ?? item.payoff.maxProfit }, (v) => money(v)) : undefined;
  const trackable = item.recommendationState === "QUALIFIED" || item.recommendationState === "WATCH";
  const pill = (state: string) => signalPill(state, weak, label);

  return (
    <div className="page opportunity-detail-page opportunity-modern-page">
      <Link className="detail-back" to="/radar">
        <ArrowLeft size={14} /> Opportunity Radar
      </Link>

      <header className="opportunity-hero">
        <div className="opportunity-hero-copy">
          <div className="opportunity-hero-meta">
            <span className={`opportunity-status ${item.status.toLowerCase()}`}>
              <i />
              {item.status}
            </span>
            <span className="opportunity-updated-at">
              <Clock3 size={12} /> Updated {new Date(data.regime.computedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
            </span>
            <SocketStatus />
            {isLive && (
              <span className="opportunity-live-badge">
                <Radio size={12} /> Live
              </span>
            )}
            <OiChainButton symbol={data.underlyingSymbol} />
          </div>
          <span className="opportunity-overline">QuantPilot opportunity</span>
          <h1>{data.underlyingSymbol}</h1>
          <h2>{label(item.strategy)}</h2>
          <p>{item.reason}</p>
        </div>
        <div className="opportunity-score-ring" title="Model-fit score ranks setups against each other - it is not a probability of profit.">
          <Sparkles size={17} />
          <div><strong>{item.score}</strong><span>/100</span></div>
          <small>Model fit (ranking only)</small>
          {item.recommendationState && <span className={`radar-status ${pill(item.recommendationState).className}`}><i />{pill(item.recommendationState).text}</span>}
        </div>
      </header>

      <section className="opportunity-metric-strip">
        {/* The same market reading the header and the explanation use - one page, one answer. */}
        <article><span className="metric-badge direction">{(data.marketState?.state ?? data.regime.sentiment).includes("BEAR") ? <TrendingDown size={17} /> : <TrendingUp size={17} />}</span><div><small>Market bias</small><strong title={`Today's sentiment: ${label(data.regime.sentiment)}`}>{label(data.marketState?.state ?? data.regime.sentiment)}</strong></div></article>
        <article><span className="metric-badge risk"><ShieldAlert size={17} /></span><div><small>Risk / reward</small><strong title={`${riskLabel(riskTierForStrategy(item.strategy))}-risk strategy type`}>{item.payoff.riskRewardRatio === null ? "—" : `1 : ${item.payoff.riskRewardRatio.toFixed(2)}`}{weak ? " · weak" : ""}</strong></div></article>
        <article><span className="metric-badge vix"><Gauge size={17} /></span><div><small>India VIX</small><strong>{indicators.indiaVix?.toFixed(2) ?? "—"}</strong></div></article>
        <article><span className="metric-badge spot"><TrendingUp size={17} /></span><div><small>Spot price</small><strong>₹{indicators.ltp.toLocaleString("en-IN")}</strong></div></article>
      </section>

      {item.eventRisk && (
        <div className={`opportunity-risk-alert ${item.eventRisk.riskLevel === "HIGH" ? "high" : "medium"}`}>
          <ShieldAlert size={18} className={item.eventRisk.riskLevel === "HIGH" ? "text-loss" : "text-warn"} />
          <div>
            <strong className="text-sm text-ink block">{item.eventRisk.riskLevel} event risk</strong>
            <span className="text-2xs text-ink-muted">{item.eventRisk.name} may cause option premiums and direction to change rapidly.</span>
          </div>
        </div>
      )}

      {data.signals?.paused.active && (
        <div className="opportunity-risk-alert medium">
          <PauseCircle size={18} className="text-warn" />
          <div>
            <strong className="text-sm text-ink block">Paused - revalidating</strong>
            <span className="text-2xs text-ink-muted">{data.signals.paused.event} - setups are held until the market settles and signals are re-checked.</span>
          </div>
        </div>
      )}

      <nav className="opportunity-section-nav" aria-label="Opportunity sections">
        <span className="opportunity-section-nav-label">Review setup</span>
        <a href="#opportunity-decision">Decision</a>
        <a href="#opportunity-evidence">Evidence</a>
        <a href="#opportunity-structure">Structure</a>
        <a href="#opportunity-payoff">Payoff</a>
        <a href="#opportunity-ai">AI explanation</a>
      </nav>

      <div className="opportunity-content-grid">
        <main id="opportunity-decision">
          <Card eyebrow={`${data.marketState ? `Market ${label(data.marketState.state)}` : "Recommendation"}${item.expiry ? ` · Expiry ${new Date(item.expiry).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}` : ""}`} title={`${label(item.strategy)} - ${pill(item.recommendationState ?? item.status).text}`} icon={<Compass size={18} className="text-primary" />}>
            <div className="grid gap-x-6 sm:grid-cols-2">
              <div>
                {item.exitPlan && <Row label={item.exitPlan.kind === "CREDIT" ? "Estimated credit" : "Estimated entry"} value={`₹${item.exitPlan.entryPerUnit} / unit`} />}
                <Row label="Maximum loss" value={money(item.payoff.netMaxLoss ?? item.payoff.maxLoss)} valueClass="!text-loss" />
                <Row label="Maximum profit" value={money(item.payoff.netMaxProfit ?? item.payoff.maxProfit)} valueClass="!text-profit" />
                <Row label="Breakeven" value={item.payoff.breakevens.map((value) => `₹${value.toLocaleString("en-IN")}`).join(" / ") || "—"} />
                <Row label="Risk / reward" value={item.payoff.riskRewardRatio ? `1 : ${item.payoff.riskRewardRatio.toFixed(2)}` : "Unlimited"} />
                {item.expectedEdge && (
                  <Row
                    label="Expected edge (model)"
                    value={`${money(item.expectedEdge.netEdge)} after costs · ${(item.expectedEdge.edgePerRisk * 100).toFixed(1)}% of risk · ${edgeHoldText(item.expectedEdge)}`}
                    valueClass={item.expectedEdge.netEdge >= 0 ? "!text-profit" : "!text-loss"}
                  />
                )}
                {item.payoff.profitZones && item.payoff.profitZones.length > 0 && <Row label="Profit zone" value={item.payoff.profitZones.map(zone).join(" · ")} valueClass="!text-profit" />}
                {item.payoff.lossZones && item.payoff.lossZones.length > 0 && <Row label="Loss zone" value={item.payoff.lossZones.map(zone).join(" · ")} valueClass="!text-loss" />}
                <Row label="Expected move to expiry" value={item.payoff.expectedMove ? `±${item.payoff.expectedMove.points} pts (${item.payoff.expectedMove.percent}%)` : "—"} />
                <Row label="IV" value={indicators.averageIv !== null ? `${(indicators.averageIv * 100).toFixed(1)}%` : "—"} />
              </div>
              <div>
                {item.exitPlan && <Row label="Suggested target" value={`₹${item.exitPlan.targetValuePerUnit} ${item.exitPlan.kind === "CREDIT" ? "buy-back" : "spread value"} (+${money(item.exitPlan.targetPnl)})`} valueClass="!text-profit" />}
                {item.exitPlan && <Row label="Risk limit" value={`₹${item.exitPlan.stopValuePerUnit} (${money(item.exitPlan.stopPnl)})`} valueClass="!text-loss" />}
                {item.exitPlan && <Row label="Time stop" value={`${time(item.exitPlan.timeStopAt)}${item.exitPlan.timeStopHard ? " · closes whatever the P&L" : ""}`} />}
                <Row label="Invalidation" value={item.invalidationLevels ? [item.invalidationLevels.below !== null ? `below ₹${item.invalidationLevels.below}` : null, item.invalidationLevels.above !== null ? `above ₹${item.invalidationLevels.above}` : null].filter(Boolean).join(" / ") || "—" : "—"} />
                <Row label="Delta / Theta" value={item.netGreeks ? `${item.netGreeks.delta.toFixed(1)} / ${item.netGreeks.theta.toFixed(1)}` : "—"} />
                <Row label="Event risk" value={item.eventRisk ? `${item.eventRisk.riskLevel} (${item.eventRisk.name})` : "LOW"} />
                <Row label="Liquidity" value={item.scoreBreakdown.liquidity > 0 ? "PASS" : "WEAK"} />
                <Row label="Valid until" value={time(item.validUntil)} />
              </div>
            </div>
            {item.confidenceLevels && (
              <div className="flex flex-wrap gap-2 mt-3">
                {(["direction", "volatility", "execution", "overall"] as const).map((key) => (
                  <span key={key} className={`level-chip ${item.confidenceLevels![key].toLowerCase()}`}>
                    {label(key.toUpperCase())} confidence: {label(item.confidenceLevels![key])}
                  </span>
                ))}
              </div>
            )}
            {item.exitPlan && (
              <div className="mt-3">
                <span className="text-2xs font-semibold text-ink block mb-1">Exit plan</span>
                <Bullets items={[item.exitPlan.timeStopRule, ...item.exitPlan.profitProtection]} tone="neutral" />
                <p className="text-2xs text-ink-faint mt-1">{item.exitPlan.note}</p>
              </div>
            )}
            {weakNote && <p role="note" className="mt-3 rounded-md border border-warn/40 bg-warn-soft px-3 py-2 text-2xs text-warn"><strong>Low-grade setup.</strong> {weakNote}</p>}
            <EntryTicket legs={item.legs} plan={item.exitPlan} />
            <LockTradeButton
              symbol={data.underlyingSymbol}
              strategy={item.strategy}
              legs={item.legs}
              entryPerUnit={item.exitPlan?.entryPerUnit}
              disabled={!trackable}
              weakNote={weakNote}
              extra={<BuyButton variant="button" symbol={data.underlyingSymbol} strategy={item.strategy} legs={item.legs} entryPerUnit={item.exitPlan?.entryPerUnit} maxLossPerLot={item.payoff.netMaxLoss ?? item.payoff.maxLoss} weakNote={weakNote} notReadyNote={item.recommendationState === "QUALIFIED" ? undefined : `The engine rates it ${label(item.recommendationState ?? "WATCH")}, not Ready - it hasn't passed every entry check.`} disabled={!trackable} />}
            />
          </Card>

          {item.stressTest && (
            <Card eyebrow={`Worst: ${item.stressTest.worstScenario}`} title="Stress test">
              <div className="grid gap-x-6 sm:grid-cols-2">
                {item.stressTest.scenarios.map((scenario) => (
                  <Row key={scenario.name} label={scenario.name} value={money(scenario.pnl)} valueClass={scenario.pnl < 0 ? "!text-loss" : "!text-profit"} />
                ))}
              </div>
            </Card>
          )}

          {data.marketState && (
            <Card id="opportunity-evidence" eyebrow={data.marketState.overlays.length ? `Overlays: ${data.marketState.overlays.map(label).join(", ")}` : "Market state"} title={`Regime: ${label(data.marketState.state)}`}>
              <Row label="Trend" value={data.marketState.trend?.trendScore !== null && data.marketState.trend ? `${data.marketState.trend.trendScore} (ADX ${data.marketState.trend.adx ?? "—"}, RSI ${data.marketState.trend.rsi14 ?? "—"}, swings ${data.marketState.trend.swing ?? "—"})` : "Insufficient history"} />
              <Row label="Volatility" value={`${data.marketState.volatility.level ? label(data.marketState.volatility.level) : "—"}${data.marketState.volatility.ivPercentile !== null ? ` · percentile ${data.marketState.volatility.ivPercentile}` : ""}${data.marketState.volatility.pricing ? ` · options ${label(data.marketState.volatility.pricing)}` : ""}`} />
              <Row label="Structure" value={`${label(data.marketState.structure.state)} - ${data.marketState.structure.detail}`} />
              <div className="mt-2"><Bullets items={data.marketState.reasons} tone="neutral" /></div>
            </Card>
          )}

          {(data.rejectedStrategies?.length ?? 0) > 0 && (
            <Card eyebrow="Hard gates" title="Rejected structures">
              <ul className="flex flex-col gap-1.5">
                {data.rejectedStrategies!.map((rejected) => (
                  <li key={`${rejected.strategy}-${rejected.code}`} className="text-2xs text-ink-muted">
                    <strong className="text-ink">{label(rejected.strategy)}</strong>{rejected.code && <span className="code-chip ml-1">{rejected.code}</span>} - {rejected.reason}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {data.advice && (
            <Card eyebrow={data.decision ? `Radar decision - ${label(data.decision.decision)}` : "Recommendation"} title={`${label(data.advice.action)}: ${data.advice.headline}`} icon={<Compass size={18} className="text-primary" />}>
              {data.decision && <p className="text-2xs text-ink-muted mb-2">{data.decision.reason}</p>}
              <div className="grid gap-3 sm:grid-cols-2">
                <div><span className="text-2xs font-semibold text-ink block mb-1">Why this</span><Bullets items={data.advice.whyThis} tone="good" /></div>
                <div><span className="text-2xs font-semibold text-ink block mb-1">Key risks</span><Bullets items={data.advice.keyRisks} tone="neutral" /></div>
                <div><span className="text-2xs font-semibold text-ink block mb-1">Invalidated if</span><Bullets items={data.advice.invalidation} tone="bad" /></div>
                <div>
                  <span className="text-2xs font-semibold text-ink block mb-1">Why not the others</span>
                  <Bullets items={data.advice.whyNotOthers.map((other) => `${label(other.strategy)}: ${other.reason}`)} tone="bad" />
                </div>
              </div>
              {data.prediction && (
                <p className="text-2xs text-ink-muted mt-3">
                  <strong className="text-ink">Prediction:</strong> {data.prediction.summary} (direction confidence {label(levelOf(data.prediction.directionConfidence))}, valid until {new Date(data.prediction.validUntil).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })})
                </p>
              )}
              <p className="text-2xs text-ink-faint mt-2">{data.advice.disclaimer}</p>
            </Card>
          )}

          {data.signals && (
            <Card eyebrow={`Conflict level - ${label(data.signals.conflictLevel)}`} title="Signal evidence">
              <div className="grid gap-3 sm:grid-cols-2">
                <div><span className="text-2xs font-semibold text-ink block mb-1">Confirmations</span><Bullets items={data.signals.confirmations} tone="good" /></div>
                <div><span className="text-2xs font-semibold text-ink block mb-1">Conflicts</span><Bullets items={data.signals.conflicts} tone="bad" /></div>
              </div>
              {data.signals.informational.length > 0 && (
                <div className="mt-2"><span className="text-2xs font-semibold text-ink block mb-1">Shown, not counted (unvalidated)</span><Bullets items={data.signals.informational} tone="neutral" /></div>
              )}
              <div className="mt-3">
                <Row label="Timeframes" value={data.signals.multiTimeframe.label} />
                <Row label="Move cause" value={data.signals.moveReason ?? "No fast move"} />
                <Row label="OI" value={`${data.signals.oi.dominantState ? label(data.signals.oi.dominantState) : "—"}${data.signals.oi.counts ? "" : " (not counted)"}`} />
                {data.signals.sector && (
                  <Row
                    label={data.signals.sector.source === "CORRELATION" ? "Correlated peers" : `Sector (${data.signals.sector.sector})`}
                    value={`${label(data.signals.sector.direction)} ${data.signals.sector.medianChangePercent > 0 ? "+" : ""}${data.signals.sector.medianChangePercent}% · breadth ${Math.round(data.signals.sector.breadth * 100)}%`}
                  />
                )}
              </div>
              <p className="text-2xs text-ink-faint mt-1">{data.signals.oi.note}</p>
              <div className="flex flex-wrap gap-2 mt-3">
                {Object.entries(data.signals.quality).map(([key, value]) => (
                  <span key={key} className="text-2xs border border-border rounded px-2 py-0.5 text-ink-muted">{label(key.replace(/([A-Z])/g, "_$1").toUpperCase())} {pct(value)}</span>
                ))}
              </div>
            </Card>
          )}

          {data.signals?.news && data.signals.news.length > 0 && (
            <Card eyebrow="Announcements" title="Recent news" icon={<Newspaper size={16} className="text-ink-faint" />}>
              <ul className="flex flex-col gap-1.5">
                {data.signals.news.map((news) => (
                  <li key={news.link} className="text-2xs text-ink-muted">
                    <a className="text-primary hover:underline" href={news.link} target="_blank" rel="noreferrer">{news.title}</a>
                    <span className="text-ink-faint"> · {new Date(news.seenAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card id="opportunity-structure" eyebrow="Selected structure" title="Strategy legs">
            <div className="flex flex-col gap-2">
              {item.legs.map((leg, index) => (
                <div key={leg.instrumentKey} className="flex items-center justify-between border border-border rounded-md px-3 py-2">
                  <div className="flex items-center gap-2.5">
                    <span className={`text-2xs font-bold w-6 h-6 rounded flex items-center justify-center ${leg.action === "BUY" ? "bg-profit-soft text-profit" : "bg-loss-soft text-loss"}`}>
                      {index + 1}
                    </span>
                    <div>
                      <div className="text-2xs font-semibold text-ink-muted">{leg.action}</div>
                      <strong className="text-sm text-ink">{data.underlyingSymbol} {leg.optionType === "EQ" ? "held shares" : `${leg.strike.toLocaleString("en-IN")} ${leg.optionType}`}</strong>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <strong className="text-sm text-ink block">₹{leg.ltp.toFixed(2)}</strong>
                      <span className="text-2xs text-ink-faint">OI {leg.oi?.toLocaleString("en-IN") ?? "—"}</span>
                    </div>
                    {leg.optionType !== "EQ" && item.legs.length > 1 && <LockTradeButton symbol={data.underlyingSymbol} strategy={item.strategy} legs={item.legs} kind="LEG" legIndex={index} compact />}
                  </div>
                </div>
              ))}
            </div>
            <div className="text-2xs text-ink-faint mt-2">
              Expiry {indicators.nearestExpiry ? new Date(indicators.nearestExpiry).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—"}
            </div>
          </Card>

          <Card id="opportunity-payoff" eyebrow="Risk visualization" title="Payoff at expiry">
            <PayoffChart payoff={item.payoff} spot={indicators.ltp} />
          </Card>

          <Card id="opportunity-ai" eyebrow="QuantPilot.AI" title="AI Explanation" icon={<BrainCircuit size={18} className="text-primary" />}>
            <AiReviewNote review={item.aiReview} />
            <OpportunityAssistant symbol={data.underlyingSymbol} strategy={item.strategy} reason={item.reason} />
            <div className="flex flex-col gap-1.5 mt-3">
              <span className="text-2xs font-semibold text-ink">{label(data.regime.sentiment)} directional structure</span>
              <div className="flex flex-col gap-1">
                <span className="flex items-center gap-1.5 text-2xs text-ink-muted"><CheckCircle2 size={13} className="text-profit shrink-0" /> Put/call ratio {indicators.putCallRatio?.toFixed(2) ?? "not available"}</span>
                <span className="flex items-center gap-1.5 text-2xs text-ink-muted"><CheckCircle2 size={13} className="text-profit shrink-0" /> Average IV {indicators.averageIv !== null ? `${(indicators.averageIv * 100).toFixed(1)}%` : "—"}</span>
                <span className="flex items-center gap-1.5 text-2xs text-ink-muted"><CheckCircle2 size={13} className="text-profit shrink-0" /> Liquidity quality scored by live bid/ask and volume</span>
              </div>
            </div>
          </Card>
        </main>

        <aside>
          <Card eyebrow="Defined outcome" title="Risk & reward">
            <Row label={item.payoff.netPremium > 0 ? "Net credit" : "Net debit"} value={money(Math.abs(item.payoff.netPremium))} />
            <Row label="Maximum loss" value={money(item.payoff.netMaxLoss ?? item.payoff.maxLoss)} valueClass="!text-loss" />
            <Row label="Maximum profit" value={money(item.payoff.netMaxProfit ?? item.payoff.maxProfit)} valueClass="!text-profit" />
            <Row label="Risk / reward" value={item.payoff.riskRewardRatio ? `1 : ${item.payoff.riskRewardRatio.toFixed(2)}` : "Unlimited"} />
            <Row label="Breakeven" value={item.payoff.breakevens.map((value) => `₹${value.toLocaleString("en-IN")}`).join(" / ")} />
            {item.payoff.marginRequired !== undefined && <Row label="Capital required (est.)" value={money(item.payoff.marginRequired)} />}
            {item.payoff.estimatedTransactionCost !== undefined && <Row label="Transaction cost (est.)" value={money(item.payoff.estimatedTransactionCost)} />}
          </Card>

          {item.holdingOutlook && (
            <Card eyebrow="Your trader type · after charges and the exit spread" title="Over your holding period">
              <Row label="Holding period" value={item.holdingOutlook.label} />
              <Row label="Expected move" value={moveText(item.holdingOutlook) ?? "—"} />
              <Row label="Chance of profit" value={item.holdingOutlook.probabilityOfProfit !== null ? `${Math.round(item.holdingOutlook.probabilityOfProfit)}%` : "—"} />
              {item.holdingOutlook.pnlAtMove && (
                <>
                  <Row label="If it moves 1σ up" value={money(item.holdingOutlook.pnlAtMove.up)} valueClass={item.holdingOutlook.pnlAtMove.up >= 0 ? "!text-profit" : "!text-loss"} />
                  <Row label="If it moves 1σ down" value={money(item.holdingOutlook.pnlAtMove.down)} valueClass={item.holdingOutlook.pnlAtMove.down >= 0 ? "!text-profit" : "!text-loss"} />
                </>
              )}
              <Row label="Cost to get out" value={money(item.holdingOutlook.costToExit)} />
              <p className="text-2xs text-ink-faint mt-1">A model estimate, not a forecast: the same position read over how long you hold, instead of to expiry.</p>
            </Card>
          )}

          {item.netGreeks && (
            <Card eyebrow="Sensitivity" title="Option Greeks">
              <Row label="Net delta" value={item.netGreeks.delta.toFixed(3)} />
              <Row label="Net gamma" value={item.netGreeks.gamma.toFixed(4)} />
              <Row label="Net theta" value={item.netGreeks.theta.toFixed(2)} />
              <Row label="Net vega" value={item.netGreeks.vega.toFixed(2)} />
              {item.probabilityOfProfit != null && <Row label="Probability of profit (to expiry)" value={`${item.probabilityOfProfit.toFixed(0)}%`} />}
            </Card>
          )}

          {item.grade && (
            <Card eyebrow="Direction · risk/reward · confidence · liquidity · expected profit" title="Opportunity grade">
              <GradeBreakdown grade={item.grade} />
            </Card>
          )}
          <Card eyebrow="Transparent scoring" title="Score breakdown">
            <div className="flex flex-col gap-2">
              {Object.entries(item.scoreBreakdown).map(([key, value]) => (
                <div key={key} className="flex items-center gap-2 text-2xs">
                  <span className="w-28 shrink-0 text-ink-muted">{scoreLabels[key] || label(key)}</span>
                  <div className="flex-1 h-1.5 rounded-full bg-surface-sunken overflow-hidden">
                    <div
                      className={`h-full rounded-full ${value < 0 ? "bg-loss" : "bg-primary"}`}
                      style={{ width: `${Math.min(Math.abs(value) / 25 * 100, 100)}%` }}
                    />
                  </div>
                  <strong className={`w-8 text-right ${value < 0 ? "text-loss" : "text-ink"}`}>{value > 0 ? "+" : ""}{value}</strong>
                </div>
              ))}
            </div>
          </Card>

          <Card eyebrow="Live environment" title="Market evidence" icon={<CalendarClock size={16} className="text-ink-faint" />}>
            <Row label="Market regime" value={label(data.regime.condition)} />
            <Row label="India VIX" value={indicators.indiaVix?.toFixed(2) ?? "—"} />
            <Row label="Underlying (LTP)" value={`₹${indicators.ltp.toLocaleString("en-IN")}`} />
            <Row label="Day range" value={indicators.dayRangePercent !== null ? `${indicators.dayRangePercent.toFixed(2)}%` : "—"} />
            <Row label="Option volume" value={indicators.totalOptionVolume?.toLocaleString("en-IN") ?? "—"} />
            <Row label="Option OI" value={indicators.totalOptionOi?.toLocaleString("en-IN") ?? "—"} />
            <Row label="Average IV" value={indicators.averageIv !== null ? `${(indicators.averageIv * 100).toFixed(1)}%` : "—"} />
          </Card>
        </aside>
      </div>
    </div>
  );
}
