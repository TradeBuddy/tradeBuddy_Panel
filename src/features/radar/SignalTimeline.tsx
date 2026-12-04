import { useMemo, useState } from "react";
import { ArrowUpRight, CheckCheck, ChevronDown, ChevronUp, CircleCheck, CircleSlash, Clock3, Eraser, History, Percent, Radio, Repeat, ShieldAlert, Sparkles, Target, TrendingUp, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import type { RankedOpportunityDto } from "../../api/types";
import { BuyButton } from "../../components/BuyButton";
import { InfoTip } from "../../components/InfoTip";
import { WatchStar } from "../../components/WatchStar";
import { guide } from "../guide/glossary";
import { structureKey } from "../lockedTrades/format";
import { inr } from "./radarView";
import { matchesSettings, timelineAllSeen, timelineEntrySeen, timelineGoneCleared, type TimelineEntry } from "./signalTimelineSlice";

type Show = "ALL" | "LIVE" | "GONE";
const SHOW: Array<[Show, string]> = [["ALL", "All"], ["LIVE", "Live now"], ["GONE", "Gone"]];

const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
const span = (fromIso: string, to: number) => {
  const minutes = Math.max(0, Math.round((to - Date.parse(fromIso)) / 60_000));
  return minutes < 1 ? "under a minute" : minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
};

/** Unseen Best / Ready signals inside the viewer's settings - the sidebar badge and the panel header share it. */
export function useUnseenSignals(): number {
  const entries = useAppSelector((state) => state.signalTimeline?.entries ?? []);
  const settings = useAppSelector((state) => state.localSettings);
  return entries.filter((entry) => !entry.seen && matchesSettings(entry, settings)).length;
}

function Metric({ icon: Icon, name, value, tone = "text-ink" }: { icon: LucideIcon; name: string; value: string; tone?: string }) {
  return (
    <span className="signal-metric">
      <Icon size={11} className="shrink-0 text-ink-faint" aria-hidden />
      <span className="text-ink-faint">{name}</span>
      <strong className={`tabular-nums ${tone}`}>{value}</strong>
    </span>
  );
}

function TimelineRow({ entry, live, now }: { entry: TimelineEntry; live: RankedOpportunityDto | undefined; now: number }) {
  const dispatch = useAppDispatch();
  const seen = () => !entry.seen && dispatch(timelineEntrySeen(entry.key));
  const age = span(entry.firstSeenAt, now);
  return (
    <li className={`signal-row ${entry.live ? "is-live" : "is-gone"} ${entry.seen ? "" : "is-new"}`} onMouseEnter={seen} onFocus={seen}>
      <span className="signal-when">
        <time className="block text-xs font-bold tabular-nums text-ink" dateTime={entry.firstSeenAt}>{clock(entry.firstSeenAt)}</time>
        <span className="block text-2xs text-ink-faint">{age === "under a minute" ? "just now" : `${age} ago`}</span>
      </span>
      <span className="signal-rail" aria-hidden><i className="signal-dot" /></span>
      <div className="signal-body">
        <div className="flex flex-wrap items-center gap-1.5">
          <Link to={`/opportunity/${entry.symbol}/${entry.strategy}`} className="text-sm font-bold text-ink no-underline hover:text-primary" onClick={seen}>
            {entry.symbol} <span className="font-semibold text-ink-muted">· {entry.strategyLabel}</span>
          </Link>
          {!entry.seen && <span className="rounded-full bg-primary px-1.5 text-2xs font-bold text-white">New</span>}
          {entry.bestAt && <span className="inline-flex items-center gap-0.5 rounded-full border border-profit/30 bg-profit-soft px-2 py-px text-2xs font-bold text-profit" title={`Best since ${clock(entry.bestAt)}`}><Sparkles size={10} aria-hidden /> Best</span>}
          {entry.readyAt && <span className="inline-flex items-center gap-0.5 rounded-full border border-profit/30 bg-profit-soft px-2 py-px text-2xs font-bold text-profit" title={`Ready since ${clock(entry.readyAt)}`}><CircleCheck size={10} aria-hidden /> Ready</span>}
          {entry.returns > 0 && <span className="inline-flex items-center gap-0.5 text-2xs text-ink-faint" title="Came back after dropping off"><Repeat size={10} aria-hidden /> back {entry.returns}×</span>}
        </div>
        <span className="mt-0.5 block font-mono text-2xs text-ink-muted">{entry.legs}</span>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <Metric icon={ShieldAlert} name="Risk" value={inr(entry.maxLoss)} tone="text-loss" />
          <Metric icon={Target} name="Potential" value={entry.openEnded ? "large if it moves far" : inr(entry.maxProfit)} tone="text-profit" />
          {entry.chance !== null && <Metric icon={Percent} name="Chance" value={`${Math.round(entry.chance)}%`} />}
          {entry.edge !== null && <Metric icon={TrendingUp} name="Expected" value={`${entry.edge >= 0 ? "+" : ""}${inr(entry.edge)} after costs`} tone={entry.edge >= 0 ? "text-profit" : "text-loss"} />}
        </div>
        {!entry.live && entry.endReason && (
          <span className="mt-1.5 flex items-start gap-1 text-2xs text-ink-muted"><CircleSlash size={11} className="mt-px shrink-0 text-ink-faint" aria-hidden /> {entry.endReason}</span>
        )}
      </div>
      <div className="signal-side">
        {entry.live ? (
          <span className="signal-status signal-status-live"><i className="signal-pulse" aria-hidden /> Live · for {age}</span>
        ) : (
          <span className="signal-status signal-status-gone"><Clock3 size={11} aria-hidden /> Gone {entry.endedAt ? `at ${clock(entry.endedAt)}` : ""} · lasted {span(entry.firstSeenAt, entry.endedAt ? Date.parse(entry.endedAt) : now)}</span>
        )}
        <span className="timeline-actions flex items-center justify-end gap-0.5 text-2xs">
          {live ? (
            <>
              <WatchStar symbol={entry.symbol} opp={live} />
              <BuyButton symbol={entry.symbol} strategy={entry.strategy} legs={live.legs} entryPerUnit={live.exitPlan?.entryPerUnit} maxLossPerLot={live.maxLoss} />
            </>
          ) : (
            <Link to={`/opportunity/${entry.symbol}/best`} className="card-action card-action-link no-underline" onClick={seen}>See {entry.symbol} now <ArrowUpRight size={12} aria-hidden /></Link>
          )}
        </span>
      </div>
    </li>
  );
}

/**
 * Today's Best and Ready signals, newest first - live ones with Watch and Buy, gone ones with when and why they went.
 * New ones stay highlighted (and counted on the sidebar) until you've looked at them.
 */
export function SignalTimeline({ opportunities }: { opportunities: RankedOpportunityDto[] }) {
  const dispatch = useAppDispatch();
  const entries = useAppSelector((state) => state.signalTimeline?.entries ?? []);
  const settings = useAppSelector((state) => state.localSettings);
  const unseen = useUnseenSignals();
  const [show, setShow] = useState<Show>("ALL");
  const [open, setOpen] = useState(true);
  const now = Date.now();
  const mine = useMemo(() => entries.filter((entry) => matchesSettings(entry, settings)), [entries, settings]);
  const rows = mine.filter((entry) => show === "ALL" || (show === "LIVE") === entry.live);
  const liveCount = mine.filter((entry) => entry.live).length;
  const byKey = useMemo(() => new Map(opportunities.map((opp) => [structureKey(opp.underlyingSymbol, opp.strategy, opp.legs), opp])), [opportunities]);

  return (
    <section className="signal-timeline mb-3 rounded-lg border border-border bg-surface shadow-sm" aria-label="Signal timeline">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
        <button type="button" className="inline-flex items-center gap-2.5 border-0 bg-transparent p-0 text-left" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary" aria-hidden><History size={16} /></span>
          <span>
            <span className="flex items-center gap-1.5 text-sm font-bold text-ink">
              Signal timeline
              {unseen > 0 && <span className="rounded-full bg-primary px-1.5 text-2xs font-bold text-white">{unseen} new</span>}
              {open ? <ChevronUp size={14} className="text-ink-faint" aria-hidden /> : <ChevronDown size={14} className="text-ink-faint" aria-hidden />}
            </span>
            <span className="mt-0.5 flex items-center gap-2 text-2xs font-semibold">
              <span className="text-ink-faint">Today</span>
              <span className="inline-flex items-center gap-1 text-profit"><i className={liveCount > 0 ? "signal-pulse" : "inline-block h-1.5 w-1.5 rounded-full bg-ink-faint"} aria-hidden />{liveCount} live</span>
              <span className="text-ink-muted">{mine.length - liveCount} gone</span>
            </span>
          </span>
        </button>
        <span className="flex flex-wrap items-center gap-2">
          <InfoTip entry={guide("alerts", "TIMELINE")} />
          {open && (
            <span className="flex rounded-md border border-border bg-surface-alt p-0.5" role="group" aria-label="Which signals">
              {SHOW.map(([value, text]) => (
                <button key={value} type="button" aria-pressed={show === value} onClick={() => setShow(value)} className={`cursor-pointer rounded border-0 px-2 py-1 text-2xs font-semibold ${show === value ? "bg-surface text-primary shadow-sm" : "bg-transparent text-ink-muted"}`}>{text}</button>
              ))}
            </span>
          )}
          {unseen > 0 && <button type="button" className="btn-secondary text-2xs" onClick={() => dispatch(timelineAllSeen())}><CheckCheck size={13} aria-hidden /> Mark all seen</button>}
          {open && mine.length > liveCount && <button type="button" className="btn-secondary text-2xs" onClick={() => dispatch(timelineGoneCleared())}><Eraser size={13} aria-hidden /> Clear gone</button>}
        </span>
      </div>
      {open && (
        mine.length === 0 || rows.length === 0 ? (
          <div className="flex items-center gap-2.5 border-t border-border px-3 py-3 text-2xs text-ink-muted">
            <Radio size={16} className="shrink-0 text-ink-faint" aria-hidden />
            <p className="m-0">
              {mine.length === 0
                ? "Nothing has turned Best or Ready today yet. When one does it is kept here - even if it disappears from the radar a minute later."
                : show === "LIVE" ? "None of today's signals is live right now." : "None has gone yet."}
            </p>
          </div>
        ) : (
          <ol className="signal-list m-0 max-h-[24rem] list-none overflow-y-auto border-t border-border p-0">
            {rows.map((entry) => <TimelineRow key={entry.key} entry={entry} live={entry.live ? byKey.get(entry.key) : undefined} now={now} />)}
          </ol>
        )
      )}
    </section>
  );
}
