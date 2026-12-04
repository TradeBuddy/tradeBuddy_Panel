import type { ReactNode } from "react";
import { ArrowRight, Briefcase, Star, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { useAppSelector } from "../app/hooks";
import { LOCKED_LOOKUP_ARGS, useGetLockedTradesQuery } from "../api/tradesApi";
import { useGetWatchlistQuery } from "../api/watchlistApi";
import type { LockedTradeDto } from "../api/types";
import { DISPLAY_META, TONE_CLASS, displayStatusOf, lockTitle, money, needsAttention, recommendationMeta, signedMoney } from "../features/lockedTrades/format";
import { holdingTotals, ideaTotals, isHolding, isLockedIdea } from "../features/lockedTrades/holdings";

const ROWS = 4;

/** What needs you first, then the most recently changed. */
const byAttention = (a: LockedTradeDto, b: LockedTradeDto) => Number(needsAttention(b)) - Number(needsAttention(a)) || b.updatedAt.localeCompare(a.updatedAt);

function TradeRow({ trade }: { trade: LockedTradeDto }) {
  const value = trade.pnl.value;
  const rec = (trade.tradeState === "IDEA" ? recommendationMeta(trade.current?.recommendation?.action ?? trade.recommendation, trade.tradeState) : null) ?? DISPLAY_META[displayStatusOf(trade)];
  return (
    <li>
      <Link to={`/trades/${trade.id}`} className="flex items-center justify-between gap-3 rounded-md px-2 py-1.5 no-underline hover:bg-surface-alt">
        <span className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-2xs font-bold text-primary" aria-hidden>{trade.underlyingSymbol.slice(0, 2)}</span>
          <span className="min-w-0">
            <strong className="block truncate text-xs text-ink">{trade.underlyingSymbol}</strong>
            <span className="block truncate text-2xs text-ink-muted">{lockTitle(trade)}</span>
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className={`hidden whitespace-nowrap rounded-full border px-2 py-0.5 text-2xs font-bold sm:inline ${TONE_CLASS[rec.tone]}`}>{rec.label}</span>
          <strong className={`w-20 text-right text-xs tabular-nums ${value === null ? "text-ink-faint" : value >= 0 ? "text-profit" : "text-loss"}`}>{value === null ? "n/a" : signedMoney(value)}</strong>
        </span>
      </Link>
    </li>
  );
}

function OverviewCard({ title, icon: Icon, accent, to, linkLabel, headline, headlineTone, sub, stats, trades, empty }: {
  title: string;
  icon: LucideIcon;
  accent: string;
  to: string;
  linkLabel: string;
  headline: string;
  headlineTone: string;
  sub: string;
  stats: Array<[string, ReactNode]>;
  trades: LockedTradeDto[];
  empty: ReactNode;
}) {
  return (
    <section className={`flex flex-col rounded-lg border border-border border-t-4 ${accent} bg-surface shadow-sm transition-shadow hover:shadow-md`} aria-label={title}>
      <div className="flex items-center justify-between gap-2 border-b border-border bg-surface-alt px-4 py-2">
        <span className="inline-flex items-center gap-1.5 text-2xs font-bold uppercase tracking-wider text-ink"><Icon size={13} aria-hidden /> {title}</span>
        <Link to={to} className="inline-flex items-center gap-1 text-2xs font-semibold text-primary no-underline hover:underline">{linkLabel} <ArrowRight size={12} aria-hidden /></Link>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <strong className={`block text-2xl font-bold tabular-nums ${headlineTone}`}>{headline}</strong>
            <span className="text-2xs text-ink-muted">{sub}</span>
          </div>
          <dl className="flex gap-4">
            {stats.map(([name, value]) => (
              <div key={name} className="text-right">
                <dt className="text-2xs text-ink-faint">{name}</dt>
                <dd className="m-0 text-sm font-bold tabular-nums text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        {trades.length > 0 ? (
          <ul className="mt-3 flex list-none flex-col gap-0.5 border-t border-border pl-0 pt-2">
            {trades.slice(0, ROWS).map((trade) => <TradeRow key={trade.id} trade={trade} />)}
            {trades.length > ROWS && <li className="px-2 pt-1 text-2xs text-ink-faint">+{trades.length - ROWS} more</li>}
          </ul>
        ) : (
          <p className="mt-3 border-t border-border pt-3 text-2xs text-ink-muted">{empty}</p>
        )}
      </div>
    </section>
  );
}

/** The dashboard's "your money" row: open holdings (estimated) beside the watchlist (locked setups and followed stocks). */
export function PositionsOverview() {
  const isAuthenticated = useAppSelector((state) => state.auth?.isAuthenticated);
  const { data } = useGetLockedTradesQuery(LOCKED_LOOKUP_ARGS, { skip: !isAuthenticated, skipPollingIfUnfocused: true, pollingInterval: 15_000 });
  const { data: watchlist } = useGetWatchlistQuery(undefined, { skip: !isAuthenticated });
  if (!data || data.serverOutdated) return null;

  const items = data.items;
  const holdings = items.filter(isHolding).sort(byAttention);
  const ideas = items.filter(isLockedIdea).sort(byAttention);
  const held = holdingTotals(items);
  const locked = ideaTotals(items);
  const watching = watchlist?.length ?? 0;

  return (
    <div className="mb-4 grid gap-3 lg:grid-cols-2">
      <OverviewCard
        title="Current holdings"
        icon={Briefcase}
        accent="border-t-profit"
        to="/holdings"
        linkLabel="All holdings"
        headline={held.pnl === null ? (held.count ? "—" : "₹0") : signedMoney(held.pnl)}
        headlineTone={held.pnl === null ? "text-ink-muted" : held.pnl >= 0 ? "text-profit" : "text-loss"}
        sub={held.count ? `${held.atClose ? "P&L at last close" : "P&L now"} (estimated)${held.unpriced ? ` · ${held.unpriced} without fresh prices` : ""}` : "nothing held"}
        stats={[["Open", held.count], ["Max loss", held.maxLoss === null ? "Uncapped" : money(held.maxLoss)], ["Attention", <span key="a" className={held.attention ? "text-loss" : ""}>{held.attention}</span>]]}
        trades={holdings}
        empty={<>No holdings yet. After you buy in your broker, press the cart on the <Link className="text-primary hover:underline" to="/radar">Radar</Link> to record it here.</>}
      />
      <OverviewCard
        title="Watchlist"
        icon={Star}
        accent="border-t-warn"
        to="/trades"
        linkLabel="Open watchlist"
        headline={`${locked.count + watching} watching`}
        headlineTone="text-ink"
        sub={locked.simulated === null ? "setups you haven't bought - simulated, not portfolio P&L" : `setups ${signedMoney(locked.simulated)} simulated - not portfolio P&L`}
        stats={[["Setups", locked.count], ["Stocks", watching], ["Attention", <span key="a" className={locked.attention ? "text-loss" : ""}>{locked.attention}</span>]]}
        trades={ideas}
        empty={<>Nothing on your watchlist. Press the star on any <Link className="text-primary hover:underline" to="/radar">Radar</Link> row to add it.</>}
      />
    </div>
  );
}
