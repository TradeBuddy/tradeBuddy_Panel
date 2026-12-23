import { Link, useParams } from "react-router-dom";
import { useGetUserDetailQuery } from "../api/adminApi";
import { useGetSubscriptionUserQuery } from "../api/subscriptionApi";
import { inrFromPaise, istDate, istDateTime } from "../api/subscriptionTypes";
import type { WatchlistItemDto } from "../api/types";
import type { AutoPilotLevelsDto } from "../api/types";
import { autoPilotLevelsText } from "../features/lockedTrades/autoPilotLevels";

const PROFIT = "#04966f";
const LOSS = "var(--danger)";
const MUTED = "var(--text-muted)";
const inr = (v: number | null | undefined): string => {
  if (v === null || v === undefined) return "—";
  return `${v < 0 ? "-" : ""}₹${Math.round(Math.abs(v)).toLocaleString("en-IN")}`;
};
const pnlColor = (v: number | null | undefined): string => (v === null || v === undefined ? MUTED : v > 0 ? PROFIT : v < 0 ? LOSS : MUTED);
const words = (s: string | null | undefined): string => (s ? s.toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : "—");
const when = (iso: string | null | undefined): string =>
  iso ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";
function span(fromIso: string | null | undefined, toIso: string | null | undefined): string {
  if (!fromIso) return "—";
  const ms = (toIso ? Date.parse(toIso) : Date.now()) - Date.parse(fromIso);
  if (!(ms >= 0)) return "—";
  const m = Math.round(ms / 60_000);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

// The backend hands the full P&L dashboard + locked-trade list as-is; narrow to just what this page reads.
interface PosRow {
  id?: string;
  underlyingSymbol?: string;
  strategy?: string;
  strategyLabel?: string;
  tradeState?: string;
  monitorStatus?: string;
  recommendation?: string;
  lots?: number;
  exitedLots?: number;
  enteredAt?: string | null;
  lockedAt?: string | null;
  closedAt?: string | null;
  closeReason?: string | null;
  expiry?: string | null;
  peakPnl?: number | null;
  troughPnl?: number | null;
  sourceStrategy?: string | null;
  dataStale?: boolean;
  pnl?: { value?: number | null };
  effectiveRules?: { targetPnl?: number; stopPnl?: number };
  /** Auto-pilot's own exit levels while it manages the position - what it actually books and cuts at. */
  autoPilot?: AutoPilotLevelsDto | null;
}
interface ExitRow { at?: string; net?: number; charges?: number; lots?: number; reason?: string }
interface RealizedItem { id?: string; underlyingSymbol?: string; strategy?: string; sourceStrategy?: string | null; enteredAt?: string | null; closedAt?: string | null; realized?: number; charges?: number; exits?: ExitRow[] }
interface PnlDash { realized?: { items?: RealizedItem[]; closedCount?: number } }

type Tone = "good" | "bad" | "muted";
/** A readable family for an exit reason, so the summary groups like with like. */
function reasonFamily(reason: string | undefined): { label: string; tone: Tone } {
  const r = (reason ?? "").toLowerCase();
  if (r.includes("gap-fade")) return { label: "Gap-fade experiment", tone: "muted" };
  if (r.includes("book profit") || r.includes("target")) return { label: "Target reached", tone: "good" };
  if (r.includes("protect profit")) return { label: "Profit protected", tone: "good" };
  if (r.includes("stop hit")) return { label: "Stop loss", tone: "bad" };
  if (r.includes("cut loss")) return { label: "Cut on a warning", tone: "bad" };
  if (r.includes("plan said")) return { label: "Plan exit", tone: "muted" };
  if (r.includes("expir")) return { label: "Expiry", tone: "muted" };
  if (!r) return { label: "Manual / unknown", tone: "muted" };
  return { label: "Other", tone: "muted" };
}
const toneColor: Record<Tone, string> = { good: PROFIT, bad: LOSS, muted: MUTED };

export function AdminUserDetailPage(): JSX.Element {
  const { id = "" } = useParams();
  const { data: user, isLoading, isError } = useGetUserDetailQuery(id, { refetchOnMountOrArgChange: true, skipPollingIfUnfocused: true, pollingInterval: 30_000 });
  const { data: subscription, isError: subscriptionError } = useGetSubscriptionUserQuery(id, { skip: !id });

  const wrap = (children: React.ReactNode) => (
    <div style={{ padding: "20px 24px", maxWidth: 1300, margin: "0 auto" }}>
      <Link to="/admin/users" className="btn-secondary" style={{ textDecoration: "none", display: "inline-block" }}>&larr; Back to board</Link>
      <div style={{ marginTop: 16 }}>{children}</div>
    </div>
  );

  if (isLoading) return wrap(<div className="empty-state">Loading user…</div>);
  if (isError || !user) return wrap(<div className="empty-state" style={{ color: "var(--danger)" }}>Could not load this user.</div>);

  const pnl = user.pnl as PnlDash | null;
  const realizedItems = pnl?.realized?.items ?? [];
  const positions = ((user.positions as { items?: PosRow[] } | null)?.items ?? []) as PosRow[];
  const openPositions = positions.filter((t) => t.tradeState === "ENTERED" && !t.closedAt);
  const ap = user.autoPilotDetail;
  const managed = new Set(ap?.managedIds ?? []);
  const experiments = new Map((ap?.experiments ?? []).map((e) => [e.tradeId, e]));
  const totalPnl = user.realizedPnl + (user.unrealizedPnl ?? 0);
  const winRate = user.wins + user.losses > 0 ? Math.round((user.wins / (user.wins + user.losses)) * 100) : null;
  const seen = user.active ? "Active now" : user.lastSeenAt ? `Active ${new Date(user.lastSeenAt).toLocaleString()}` : `Joined ${new Date(user.createdAt).toLocaleDateString()}`;

  // Every exit (partial ones too), newest first; a trade closed without exit records falls back to its close reason.
  const closeReasonById = new Map(positions.filter((p) => p.id && p.closeReason).map((p) => [p.id!, p.closeReason!]));
  const exits = realizedItems
    .flatMap((item) => (item.exits?.length ? item.exits : [{ at: item.closedAt ?? undefined, net: item.realized, charges: item.charges }]).map((exit: ExitRow) => ({ item, exit })))
    .sort((a, b) => Date.parse(b.exit.at ?? "") - Date.parse(a.exit.at ?? ""));
  const families = new Map<string, { label: string; tone: Tone; count: number; wins: number; net: number }>();
  for (const { item, exit } of exits) {
    const family = reasonFamily(exit.reason ?? closeReasonById.get(item.id ?? ""));
    const row = families.get(family.label) ?? { ...family, count: 0, wins: 0, net: 0 };
    row.count += 1;
    row.wins += (exit.net ?? 0) > 0 ? 1 : 0;
    row.net += exit.net ?? 0;
    families.set(family.label, row);
  }

  const watch: WatchlistItemDto[] = user.watchlistLive ?? [];

  return wrap(
    <>
      {/* identity + settings */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span style={{ width: 11, height: 11, borderRadius: "50%", background: user.active ? "#16a34a" : "var(--text-faint)", boxShadow: user.active ? "0 0 0 3px rgba(22,163,74,0.18)" : "none" }} />
        <h1 style={{ margin: 0, fontSize: 24, color: "var(--text)" }}>{user.name || user.email}</h1>
        {user.role === "ADMIN" && <span style={{ fontSize: 11, color: "var(--warning)", background: "var(--warning-soft)", borderRadius: 5, padding: "2px 7px", fontWeight: 600 }}>ADMIN</span>}
      </div>
      <div style={{ color: MUTED, fontSize: 13, marginTop: 5 }}>
        {user.email} · {user.traderType ? words(user.traderType) : "no type"} · {words(user.riskLevel)} · joined {new Date(user.createdAt).toLocaleDateString()} · {seen}
      </div>
      {user.settings && (
        <div style={{ color: MUTED, fontSize: 12, marginTop: 4 }}>
          Markets: {user.settings.preferredMarkets.length ? user.settings.preferredMarkets.join(", ") : "all"} · Capital: {user.settings.accountCapital ? inr(user.settings.accountCapital) : "not set"} · Risk per trade: {user.settings.maxRiskPerTradePercent}% · Min confidence: {user.settings.minConfidence} · Max risk: {words(user.settings.maxRisk)}
        </div>
      )}

      <Section title="Subscription access">
        {subscriptionError ? <div className="empty-state" style={{ color: "var(--danger)" }}>Subscription details are unavailable right now.</div> : !subscription ? <div className="empty-state">Loading subscription details…</div> : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}>
            <Fact label="Access status" value={subscription.access.status} color={subscription.access.active ? PROFIT : MUTED} sub={subscription.access.active ? "Access is currently enabled" : "No active paid or trial access"} />
            <Fact label="Current plan" value={subscription.access.planName ?? "No plan"} sub={subscription.access.planCode ?? undefined} />
            <Fact label="Access ends" value={subscription.access.endsAt ? istDate(subscription.access.endsAt) : "—"} sub={subscription.access.active ? `${subscription.access.daysLeft} day${subscription.access.daysLeft === 1 ? "" : "s"} remaining` : undefined} />
            <Fact label="Cancellation" value={subscription.access.cancelAtPeriodEnd ? "At period end" : "Not scheduled"} />
          </div>
        )}
        {subscription && <div style={{ marginTop: 10, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <span style={{ color: MUTED, fontSize: 12 }}>{subscription.periods.length} subscription period{subscription.periods.length === 1 ? "" : "s"} · {subscription.payments.length} payment{subscription.payments.length === 1 ? "" : "s"}</span>
          <Link to="/admin/subscriptions/users" className="btn-secondary" style={{ textDecoration: "none" }}>Manage subscription</Link>
        </div>}
        {subscription && subscription.periods.length > 0 && <div style={{ overflowX: "auto", marginTop: 12 }}><table className="data-table" style={{ width: "100%" }}><thead><tr><th>Plan</th><th>Status</th><th>Source</th><th>Period</th><th style={{ textAlign: "right" }}>Amount</th></tr></thead><tbody>{subscription.periods.map((period) => <tr key={period.id}><td>{period.planName}</td><td>{period.status}</td><td>{period.source}</td><td>{istDateTime(period.startAt)} – {istDate(period.endAt)}</td><td style={{ textAlign: "right" }}>{inrFromPaise(period.amountPaise)}</td></tr>)}</tbody></table></div>}
      </Section>

      {/* highlighted P&L hero */}
      <div className="card" style={{ marginTop: 16, padding: "16px 20px", display: "flex", gap: 28, flexWrap: "wrap", alignItems: "center", background: totalPnl >= 0 ? "rgba(4,150,111,0.06)" : "var(--danger-soft)", borderLeft: `4px solid ${totalPnl >= 0 ? PROFIT : LOSS}` }}>
        <div>
          <div style={{ fontSize: 12, color: MUTED, fontWeight: 500 }}>Total P&amp;L</div>
          <div style={{ fontSize: 34, fontWeight: 800, color: pnlColor(totalPnl), lineHeight: 1.1 }}>{inr(totalPnl)}</div>
        </div>
        <HeroItem label="Realized" value={inr(user.realizedPnl)} color={pnlColor(user.realizedPnl)} />
        <HeroItem label="Unrealized" value={inr(user.unrealizedPnl)} color={pnlColor(user.unrealizedPnl)} />
        <HeroItem label="Invested / at-risk" value={inr(user.invested)} />
        <HeroItem label="Win rate" value={winRate === null ? "—" : `${winRate}%`} sub={`${user.wins}W / ${user.losses}L`} />
        <HeroItem label="Auto-pilot" value={user.autoPilot.enabled ? `on · ${user.autoPilot.managed}/${user.autoPilot.maxPositions ?? "∞"}` : "off"} color={user.autoPilot.enabled ? PROFIT : MUTED} />
      </div>

      {/* auto-pilot */}
      {ap && (
        <Section title="Auto-pilot right now">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 14 }}>
            <Fact label="Status" value={ap.enabled ? "On" : "Off"} color={ap.enabled ? PROFIT : MUTED} sub={ap.symbols ? `Only ${ap.symbols.join(", ")}` : "Markets from the user's preferences"} />
            <Fact label="Judged on a hold of" value={`${ap.horizonDays} day${ap.horizonDays === 1 ? "" : "s"}`} sub={ap.buysReadyToday ? "Buys what shows Ready today" : `Proven - indices: ${ap.proven.INDEX.map(words).join(", ") || "nothing"} · stocks: ${ap.proven.STOCK.map(words).join(", ") || "nothing"}`} />
            <Fact
              label="Today (auto-pilot, realized)"
              value={inr(ap.today.realized)}
              color={pnlColor(ap.today.realized)}
              sub={ap.today.lossLimit === null ? "No daily loss limit" : `Buying pauses at a ${inr(ap.today.lossLimit)} loss for the day (incl. open)`}
            />
            <Fact label="Auto-watched" value={String(ap.autoWatched)} sub={`${user.autoPilot.managed} position${user.autoPilot.managed === 1 ? "" : "s"} managed · ${ap.experiments.length} experiment${ap.experiments.length === 1 ? "" : "s"} open`} />
          </div>
          {ap.blocked.length > 0 && (
            <div style={{ marginTop: 12, fontSize: 12 }}>
              <strong style={{ color: "var(--text)" }}>Won't re-buy yet:</strong>{" "}
              {ap.blocked.map((b) => (
                <span key={b.key} style={{ display: "inline-block", margin: "3px 6px 0 0", padding: "2px 8px", borderRadius: 999, border: "1px solid var(--border)", color: MUTED }}>
                  {b.key.replace("|", " · ").replace(/_/g, " ")} until {when(b.until)}
                </span>
              ))}
            </div>
          )}
        </Section>
      )}

      {/* open positions */}
      <Section title={`Open positions (${openPositions.length})`}>
        {openPositions.length === 0 ? (
          <div className="empty-state">No open positions.</div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="data-table" style={{ width: "100%" }}>
              <thead>
                <tr>
                  <th>Symbol</th><th>Strategy</th><th>Entered</th><th>Held</th><th style={{ textAlign: "right" }}>Lots</th>
                  <th style={{ textAlign: "right" }}>P&amp;L now</th><th style={{ textAlign: "right" }}>Best / worst</th><th style={{ textAlign: "right" }}>Target / stop</th>
                  <th>Monitor</th><th>Advice</th><th>Expiry</th>
                </tr>
              </thead>
              <tbody>
                {openPositions.map((t, i) => {
                  const experiment = t.id ? experiments.get(t.id) : undefined;
                  return (
                    <tr key={t.id ?? i}>
                      <td style={{ fontWeight: 600 }}>{t.underlyingSymbol}</td>
                      <td>
                        {t.strategyLabel ?? words(t.strategy)}
                        {t.id && managed.has(t.id) && <Badge color={PROFIT}>Auto-pilot</Badge>}
                        {(experiment || t.sourceStrategy === "GAP_FADE") && <Badge color="var(--warning)">{experiment ? `${experiment.name} · stop ${experiment.stop}` : "GAP_FADE"}</Badge>}
                        {t.dataStale && <Badge color={LOSS}>stale price</Badge>}
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>{when(t.enteredAt ?? t.lockedAt)}</td>
                      <td>{span(t.enteredAt ?? t.lockedAt, null)}</td>
                      <td style={{ textAlign: "right" }}>{(t.lots ?? 0) - (t.exitedLots ?? 0)}</td>
                      <td style={{ textAlign: "right", fontWeight: 600, color: pnlColor(t.pnl?.value) }}>{inr(t.pnl?.value)}</td>
                      <td style={{ textAlign: "right", fontSize: 12 }}><span style={{ color: PROFIT }}>{inr(t.peakPnl)}</span> / <span style={{ color: LOSS }}>{inr(t.troughPnl)}</span></td>
                      <td style={{ textAlign: "right", fontSize: 12 }} title={t.autoPilot?.detail ?? "The radar plan's target and risk limit"}>
                        {t.autoPilot ? (
                          <>
                            {(() => {
                              const levels = autoPilotLevelsText(t.autoPilot, t.underlyingSymbol);
                              return `${levels.target} / ${levels.stop}${levels.when ? ` · ${levels.when}` : ""}`;
                            })()}
                            <div style={{ fontSize: 10, color: "var(--text-faint)" }}>auto-pilot</div>
                          </>
                        ) : (
                          <>
                            {inr(t.effectiveRules?.targetPnl)} / {inr(t.effectiveRules?.stopPnl)}
                            <div style={{ fontSize: 10, color: "var(--text-faint)" }}>plan</div>
                          </>
                        )}
                      </td>
                      <td>{words(t.monitorStatus)}</td>
                      <td>{words(t.recommendation)}</td>
                      <td>{t.expiry ? new Date(t.expiry).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {/* watchlist */}
      <Section title={`Watchlist (${watch.length || user.watchlist.length})`}>
        {watch.length === 0 && user.watchlist.length === 0 ? (
          <div className="empty-state">Empty watchlist.</div>
        ) : watch.length === 0 ? (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {user.watchlist.map((w, i) => (
              <span key={i} title={w.strategy} style={{ fontSize: 12, background: "var(--primary-soft)", color: "var(--primary-dark)", borderRadius: 5, padding: "3px 9px", fontWeight: 600 }}>{w.symbol}</span>
            ))}
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="data-table" style={{ width: "100%" }}>
              <thead>
                <tr><th>Symbol</th><th>Following</th><th>Added by</th><th>Added</th><th>Live radar now</th><th>Since added</th><th>Why / note</th></tr>
              </thead>
              <tbody>
                {watch.map((w) => (
                  <tr key={w.id}>
                    <td style={{ fontWeight: 600 }}>{w.underlyingSymbol}</td>
                    <td>{w.strategy ? words(w.strategy) : "Whole underlying"}</td>
                    <td>{w.addedBy === "AUTO_PILOT" ? <Badge color={PROFIT}>Auto-pilot</Badge> : <Badge color={MUTED}>User</Badge>}</td>
                    <td style={{ whiteSpace: "nowrap" }}>{when(w.createdAt)}</td>
                    <td>
                      {w.radar ? (
                        <>
                          <strong>{w.radar.strategyLabel}</strong> · {words(w.radar.status)} · fit {Math.round(w.radar.score)}
                          {w.radar.grade ? ` · ${words(w.radar.grade)}` : ""}
                        </>
                      ) : (
                        <span style={{ color: MUTED }}>No qualifying setup</span>
                      )}
                    </td>
                    <td style={{ fontSize: 12, color: MUTED }}>{(w.changes ?? []).join(" · ") || "—"}</td>
                    <td style={{ fontSize: 12, color: MUTED, maxWidth: 380 }}>{w.autoPilotReason ?? w.note ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {/* exit reasons summary */}
      {families.size > 0 && (
        <Section title="How trades were exited">
          <table className="data-table" style={{ width: "100%" }}>
            <thead><tr><th>Exit type</th><th style={{ textAlign: "right" }}>Exits</th><th style={{ textAlign: "right" }}>Winners</th><th style={{ textAlign: "right" }}>Net P&amp;L</th><th style={{ textAlign: "right" }}>Avg per exit</th></tr></thead>
            <tbody>
              {[...families.values()].sort((a, b) => a.net - b.net).map((f) => (
                <tr key={f.label}>
                  <td style={{ fontWeight: 600, color: toneColor[f.tone] }}>{f.label}</td>
                  <td style={{ textAlign: "right" }}>{f.count}</td>
                  <td style={{ textAlign: "right" }}>{f.wins}</td>
                  <td style={{ textAlign: "right", fontWeight: 600, color: pnlColor(f.net) }}>{inr(f.net)}</td>
                  <td style={{ textAlign: "right", color: pnlColor(f.net) }}>{inr(f.net / f.count)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      {/* exited trades */}
      {exits.length > 0 && (
        <Section title={`Exited trades (${exits.length} exit${exits.length === 1 ? "" : "s"})`}>
          <div style={{ overflowX: "auto" }}>
            <table className="data-table" style={{ width: "100%" }}>
              <thead>
                <tr><th>Symbol</th><th>Strategy</th><th>Entered</th><th>Exited</th><th>Held</th><th style={{ textAlign: "right" }}>Lots</th><th style={{ textAlign: "right" }}>Net P&amp;L</th><th style={{ textAlign: "right" }}>Charges</th><th>Exit reason</th></tr>
              </thead>
              <tbody>
                {exits.map(({ item, exit }, i) => {
                  const reason = exit.reason ?? closeReasonById.get(item.id ?? "");
                  const family = reasonFamily(reason);
                  return (
                    <tr key={`${item.id ?? i}-${exit.at ?? i}`}>
                      <td style={{ fontWeight: 600 }}>{item.underlyingSymbol}</td>
                      <td>
                        {words(item.strategy)}
                        {item.sourceStrategy && <Badge color="var(--warning)">{item.sourceStrategy}</Badge>}
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>{when(item.enteredAt)}</td>
                      <td style={{ whiteSpace: "nowrap" }}>{when(exit.at)}</td>
                      <td>{span(item.enteredAt, exit.at)}</td>
                      <td style={{ textAlign: "right" }}>{exit.lots ?? "—"}</td>
                      <td style={{ textAlign: "right", fontWeight: 600, color: pnlColor(exit.net) }}>{inr(exit.net)}</td>
                      <td style={{ textAlign: "right", color: MUTED }}>{inr(exit.charges)}</td>
                      <td style={{ fontSize: 12 }}>
                        <span style={{ fontWeight: 700, color: toneColor[family.tone] }}>{family.label}</span>
                        <div style={{ color: MUTED }}>{reason ?? "—"}</div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Section>
      )}
    </>,
  );
}

function HeroItem({ label, value, color, sub }: { label: string; value: string; color?: string; sub?: string }): JSX.Element {
  return (
    <div>
      <div style={{ fontSize: 12, color: MUTED }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 700, color: color || "var(--text)" }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: "var(--text-faint)" }}>{sub}</div>}
    </div>
  );
}
function Fact({ label, value, color, sub }: { label: string; value: string; color?: string; sub?: string }): JSX.Element {
  return (
    <div style={{ border: "1px solid var(--border)", borderRadius: "var(--radius-sm)", padding: "10px 12px" }}>
      <div style={{ fontSize: 12, color: MUTED }}>{label}</div>
      <div style={{ fontSize: 17, fontWeight: 700, color: color || "var(--text)" }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 2 }}>{sub}</div>}
    </div>
  );
}
function Badge({ color, children }: { color: string; children: React.ReactNode }): JSX.Element {
  return <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, color, border: `1px solid ${color}`, borderRadius: 999, padding: "1px 6px", whiteSpace: "nowrap" }}>{children}</span>;
}
function Section({ title, children }: { title: string; children: React.ReactNode }): JSX.Element {
  return (
    <div style={{ marginTop: 22 }}>
      <h2 style={{ fontSize: 15, margin: "0 0 10px", color: "var(--text)" }}>{title}</h2>
      <div className="card" style={{ padding: 14 }}>{children}</div>
    </div>
  );
}
