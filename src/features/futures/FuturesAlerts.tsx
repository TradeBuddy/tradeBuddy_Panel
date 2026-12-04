import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bell, BellOff, BellRing, FlaskConical, X } from "lucide-react";
import {
  useGetFuturesResearchQuery,
  useAddFuturesWatchMutation,
  useGetFuturesNotificationsQuery,
  useGetFuturesStatusQuery,
  useGetFuturesWatchesQuery,
  useMarkFuturesNotificationsReadMutation,
  useRemoveFuturesWatchMutation,
  type FuturesNotificationDto,
  type FuturesProfile,
} from "../../api/futuresApi";
import { useAppSelector } from "../../app/hooks";
import { playAlertSound } from "../notifications/attention";

/**
 * Futures Radar "alert me": watch a contract + trading style; the server checks it after every radar cycle and writes a
 * notification when it moves up to Almost ready / Research / Ready. This file holds the bell toggle, the panel listing
 * the user's alerts, and the app-wide watcher that pops new ones on any page.
 */

const PROFILE_TEXT: Record<string, string> = { INTRADAY: "Intraday", SWING: "Swing", POSITIONAL: "Positional" };
const detailPath = (n: Pick<FuturesNotificationDto, "instrument" | "profile">) =>
  `/futures/radar/${n.profile}/${encodeURIComponent(n.instrument)}`;
const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};

/** The bell on a contract: on = you'll be told when it moves up to Almost ready / Research / Ready. */
export function AlertBell({
  instrument,
  profile,
  compact = false,
}: {
  instrument: string;
  profile: FuturesProfile;
  compact?: boolean;
}) {
  const { data: watches } = useGetFuturesWatchesQuery();
  const [add, { isLoading: adding }] = useAddFuturesWatchMutation();
  const [remove, { isLoading: removing }] = useRemoveFuturesWatchMutation();
  const [error, setError] = useState<string | null>(null);
  const on = !!watches?.some((w) => w.instrument === instrument && w.profile === profile);

  const toggle = async (e: MouseEvent) => {
    e.stopPropagation();
    setError(null);
    try {
      await (on ? remove({ instrument, profile }) : add({ instrument, profile })).unwrap();
    } catch (err) {
      setError((err as { message?: string })?.message ?? "Couldn't update the alert");
    }
  };

  const label = on ? `Stop alerts for ${instrument}` : `Alert me about ${instrument}`;
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={adding || removing}
      aria-pressed={on}
      aria-label={label}
      title={
        error ??
        (on
          ? `Alerts on - you'll be told when ${instrument} (${PROFILE_TEXT[profile]}) moves up to Almost ready, Research or Ready. Click to stop.`
          : `Alert me when ${instrument} (${PROFILE_TEXT[profile]}) moves up to Almost ready, Research or Ready`)
      }
      className={`inline-flex h-7 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border text-[11px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        compact ? "w-7 px-0" : "px-2.5"
      } ${
        on
          ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-500/45 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25"
          : "border-slate-300 bg-slate-50 text-slate-600 hover:border-blue-400 hover:text-blue-700 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-300 dark:hover:border-blue-500/50 dark:hover:text-blue-400"
      }`}
    >
      {on ? <BellRing size={13} aria-hidden /> : <Bell size={13} aria-hidden />}
      {!compact && <span>{on ? "Alert on" : "Alert me"}</span>}
    </button>
  );
}

/** The user's alerts on the Radar page: what's watched and the latest notifications. */
export function YourAlertsPanel() {
  const { data: watches } = useGetFuturesWatchesQuery();
  const { data: notes } = useGetFuturesNotificationsQuery(undefined, { pollingInterval: 60_000, skipPollingIfUnfocused: true });
  const [remove] = useRemoveFuturesWatchMutation();
  const [markRead] = useMarkFuturesNotificationsReadMutation();
  if (!watches?.length && !notes?.items.length) return null;

  return (
    <section
      aria-label="Your alerts"
      className="overflow-hidden rounded-[18px] border border-slate-300/85 bg-white shadow-sm dark:border-[#272c38] dark:bg-[#171b24]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-0 border-b border-solid border-slate-200 bg-[#f4f7fc] px-4 py-3 dark:border-[#272c38] dark:bg-[#141820]">
        <div className="min-w-0">
          <strong className="flex items-center gap-2 text-sm font-extrabold text-slate-950 dark:text-white">
            <BellRing size={15} className="text-amber-600 dark:text-amber-400" aria-hidden />
            Your alerts
          </strong>
          <span className="mt-0.5 block text-xs text-slate-600 dark:text-slate-400">
            You&apos;re told here and on any page when a watched contract moves up to Almost ready, Research or Ready.
          </span>
        </div>
        {!!notes?.unread && (
          <button
            type="button"
            onClick={() => void markRead({})}
            className="cursor-pointer rounded-lg border border-blue-300 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-300 dark:hover:bg-blue-500/25"
          >
            Mark all read ({notes.unread})
          </button>
        )}
      </div>

      <div className="flex flex-col gap-3 p-4">
        {!!watches?.length && (
          <div className="flex flex-wrap gap-2" aria-label="Watching">
            {watches.map((w) => (
              <span
                key={w.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-slate-50 py-1 pl-3 pr-1.5 text-xs font-bold text-slate-900 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-100"
              >
                <span>{w.instrument}</span>
                <small className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {PROFILE_TEXT[w.profile]}
                </small>
                <button
                  type="button"
                  aria-label={`Stop alerts for ${w.instrument}`}
                  onClick={() => void remove({ instrument: w.instrument, profile: w.profile })}
                  className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-slate-500 transition-colors hover:bg-rose-500/15 hover:text-rose-500 dark:text-slate-400"
                >
                  <X size={11} aria-hidden />
                </button>
              </span>
            ))}
          </div>
        )}

        {!!notes?.items.length && (
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {notes.items.slice(0, 5).map((n) => (
              <li
                key={n.id}
                className={`flex items-baseline justify-between gap-3 rounded-xl border px-3.5 py-2 text-xs ${
                  n.readAt
                    ? "border-slate-200 bg-slate-50/70 dark:border-[#272c38] dark:bg-[#12151c]"
                    : "border-blue-300 bg-blue-50/70 dark:border-blue-500/40 dark:bg-blue-500/10"
                }`}
              >
                <Link
                  to={detailPath(n)}
                  onClick={() => !n.readAt && void markRead({ ids: [n.id] })}
                  className="min-w-0 text-slate-900 no-underline hover:underline dark:text-slate-100"
                >
                  <b className="font-extrabold">{n.title}</b>{" "}
                  <span className="text-slate-600 dark:text-slate-300">{n.message}</span>
                </Link>
                <small className="shrink-0 text-[11px] text-slate-500 dark:text-slate-400">
                  {ago(n.createdAt)}
                </small>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/** App-wide: polls for new Futures alerts and pops each new one (with the soft notice tone) on whatever page is open. */
export function FuturesAlertWatcher() {
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const { data: status } = useGetFuturesStatusQuery(undefined, { skip: !isAuthenticated });
  const on = isAuthenticated && !!status?.features.FUTURES_RADAR_ENABLED;
  const { data } = useGetFuturesNotificationsQuery(undefined, { skip: !on, pollingInterval: 60_000 });
  const [markRead] = useMarkFuturesNotificationsReadMutation();
  const navigate = useNavigate();
  const seen = useRef<Set<string> | null>(null);
  const [popups, setPopups] = useState<FuturesNotificationDto[]>([]);

  useEffect(() => {
    if (!data) return;
    const unread = data.items.filter((n) => !n.readAt);
    // The first load only marks what's already there as seen - a reload never re-pops old alerts.
    if (seen.current === null) {
      seen.current = new Set(data.items.map((n) => n.id));
      return;
    }
    const fresh = unread.filter((n) => !seen.current!.has(n.id));
    for (const n of fresh) seen.current.add(n.id);
    if (fresh.length) {
      setPopups((p) => [...fresh, ...p].slice(0, 3));
      playAlertSound("notice");
    }
  }, [data]);

  if (!popups.length) return null;
  const close = (n: FuturesNotificationDto, read: boolean) => {
    setPopups((p) => p.filter((x) => x.id !== n.id));
    if (read) void markRead({ ids: [n.id] });
  };
  return (
    <div className="fixed bottom-5 right-5 z-[80] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2.5" role="region" aria-label="Futures alerts">
      {popups.map((n) => (
        <div
          key={n.id}
          role="alert"
          className={`relative flex gap-3 rounded-2xl border border-slate-200 border-l-4 bg-white py-3.5 pl-3.5 pr-8 text-slate-900 shadow-xl dark:border-[#272c38] dark:bg-[#171b24] dark:text-slate-100 ${
            n.toStatus.toLowerCase() === "ready"
              ? "border-l-emerald-500"
              : n.toStatus.toLowerCase() === "research"
                ? "border-l-violet-500"
                : "border-l-amber-500"
          }`}
        >
          <BellRing size={16} aria-hidden className="mt-0.5 shrink-0 text-[#2962ff]" />
          <div className="min-w-0">
            <strong className="block text-sm font-extrabold">{n.title}</strong>
            <p className="m-0 mb-2.5 mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{n.message}</p>
            <div className="flex gap-2">
              <button
                type="button"
                className="cursor-pointer rounded-lg border-0 bg-[#2962ff] px-3 py-1 text-xs font-extrabold text-white hover:bg-blue-700"
                onClick={() => {
                  close(n, true);
                  navigate(detailPath(n));
                }}
              >
                Open
              </button>
              <button
                type="button"
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-200"
                onClick={() => close(n, true)}
              >
                <BellOff size={12} aria-hidden /> Dismiss
              </button>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={() => close(n, false)}
            className="absolute right-2 top-2 grid h-6 w-6 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X size={14} aria-hidden />
          </button>
        </div>
      ))}
    </div>
  );
}

const STRATEGY_TEXT: Record<string, string> = {
  "FUT-01": "Trend Following",
  "FUT-02": "OI Buildup",
  "FUT-03": "Trend Pullback",
  "FUT-04": "Resistance Breakout",
  "FUT-05": "Support Breakdown",
  "FUT-06": "VWAP Continuation",
};

/**
 * Research setups are paper traded automatically (every live check passed, strategy not proven): how they're doing.
 * This forward record - nothing tuned on it - is what can later promote a strategy to real recommendations.
 */
export function ResearchTrackPanel() {
  const { data } = useGetFuturesResearchQuery(undefined, { pollingInterval: 5 * 60_000, skipPollingIfUnfocused: true });
  if (!data || data.total === 0) return null;

  return (
    <section
      aria-label="Research being tested"
      className="overflow-hidden rounded-[18px] border border-slate-300/85 border-l-4 border-l-violet-500 bg-white shadow-sm dark:border-[#272c38] dark:border-l-violet-500 dark:bg-[#171b24]"
    >
      <div className="border-0 border-b border-solid border-slate-200 bg-[#f4f7fc] px-4 py-3 dark:border-[#272c38] dark:bg-[#141820]">
        <strong className="flex items-center gap-2 text-sm font-extrabold text-slate-950 dark:text-white">
          <FlaskConical size={15} className="text-violet-500" aria-hidden />
          Research being tested automatically
        </strong>
        <span className="mt-0.5 block text-xs text-slate-600 dark:text-slate-400">
          Setups marked &quot;Research · paper only&quot; are paper traded on their own (virtual money) and followed to the end, to find out honestly whether their strategy works. Not suggestions.
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-left text-xs tabular-nums" aria-label="Research results">
          <thead>
            <tr className="border-0 border-b border-solid border-slate-200 bg-slate-50/70 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:border-[#272c38] dark:bg-[#141820]/70 dark:text-slate-400">
              <th className="px-4 py-2.5">Strategy</th>
              <th className="px-3 py-2.5">Style</th>
              <th className="px-3 py-2.5 text-right">Tracked</th>
              <th className="px-3 py-2.5 text-right">Still open</th>
              <th className="px-3 py-2.5 text-right">Finished</th>
              <th className="px-3 py-2.5 text-right">Won</th>
              <th className="px-3 py-2.5 text-right">Avg result</th>
              <th className="px-4 py-2.5">Evidence so far</th>
            </tr>
          </thead>
          <tbody>
            {data.byStrategy.map((s) => (
              <tr
                key={`${s.profile}-${s.strategyId}-${s.side}`}
                className="border-0 border-b border-solid border-slate-100 last:border-b-0 dark:border-[#272c38]/70"
              >
                <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-slate-100">
                  <strong className="font-extrabold">{s.strategyId}</strong> {STRATEGY_TEXT[s.strategyId] ?? ""}{" "}
                  <span className={s.side === "BUY" ? "font-extrabold text-emerald-600 dark:text-emerald-400" : "font-extrabold text-rose-600 dark:text-rose-400"}>
                    {s.side}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">{PROFILE_TEXT[s.profile] ?? s.profile}</td>
                <td className="px-3 py-2.5 text-right text-slate-800 dark:text-slate-200">{s.tracked}</td>
                <td className="px-3 py-2.5 text-right text-slate-800 dark:text-slate-200">{s.open}</td>
                <td className="px-3 py-2.5 text-right text-slate-800 dark:text-slate-200">{s.evaluated}</td>
                <td className="px-3 py-2.5 text-right font-bold text-slate-800 dark:text-slate-200">
                  {s.evaluated && s.winRate !== null ? `${Math.round(s.winRate)}%` : "—"}
                </td>
                <td
                  className={`px-3 py-2.5 text-right font-extrabold ${
                    s.avgNetR === null
                      ? "text-slate-400"
                      : s.avgNetR > 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {s.evaluated && s.avgNetR !== null ? `${s.avgNetR > 0 ? "+" : ""}${s.avgNetR.toFixed(2)}R` : "—"}
                </td>
                <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                  {s.evaluated < 30 ? `Too early - ${s.evaluated} of 30+ finished` : s.sampleLabel}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
