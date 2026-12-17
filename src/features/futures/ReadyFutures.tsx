import { useState } from "react";
import { Link } from "react-router-dom";
import { useGetFuturesRadarQuery, useGetFuturesStatusQuery, type FuturesProfile } from "../../api/futuresApi";
import { byBest, FuturesScannerCard, uiStatus } from "../../pages/FuturesRadarPage";
import { FuturesTradeDialog, type TradeTicketInput } from "./FuturesTradeDialog";

const STYLE: Record<FuturesProfile, string> = { INTRADAY: "Intraday", SWING: "Swing", POSITIONAL: "Positional" };
/** The server turns a Ready setup into Watch with one of these once new entries are over for the day. */
const TOO_LATE = new Set<string>(["INTRADAY_CUTOFF", "ENTRY_CUTOFF", "MARKET_SESSION_CLOSED"]);

/**
 * Trade Signals: the futures that are Ready now, in every trading style, as the same cards the Futures Radar shows.
 * Nothing is rendered when the Futures Radar is switched off. A style whose refresh failed shows no card: an old Ready
 * must not look current.
 */
export function ReadyFutures({ dark }: { dark: boolean }) {
  const { data: status } = useGetFuturesStatusQuery();
  const on = !!status?.enabled && !!status.features.FUTURES_RADAR_ENABLED;
  const options = { skip: !on, pollingInterval: 30_000, skipPollingIfUnfocused: true, refetchOnFocus: true };
  const styles = [
    useGetFuturesRadarQuery({ profile: "INTRADAY" }, options),
    useGetFuturesRadarQuery({ profile: "SWING" }, options),
    useGetFuturesRadarQuery({ profile: "POSITIONAL" }, options),
  ];
  const [ticket, setTicket] = useState<TradeTicketInput | null>(null);
  if (!on) return null;

  const items = styles.flatMap((q) => (q.error ? [] : q.data?.items ?? []));
  const ready = items.filter((p) => uiStatus(p) === "READY").sort(byBest);
  const failed = styles.some((q) => q.error);
  const loading = styles.some((q) => !q.error && !q.data);
  const tooLate = items.some((p) => p.classification?.reasonCodes.some((c) => TOO_LATE.has(c)));
  const soft = dark ? "text-slate-400" : "text-slate-500";
  const none = loading
    ? "Loading futures…"
    : tooLate
      ? "No futures are Ready now - some setups came too late for a new entry today."
      : "No futures are Ready right now.";

  return (
    <section aria-label="Ready futures" className={`mt-4 rounded-2xl border p-3 sm:p-4 ${dark ? "border-[#272c38] bg-[#141821]" : "border-slate-200 bg-white/80"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className={`m-0 text-sm font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>Ready futures</h3>
        <span className={`rounded-full px-2.5 py-0.5 text-[0.7rem] font-bold ${ready.length > 0 ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : dark ? "bg-slate-800 text-slate-400" : "bg-slate-100 text-slate-600"}`}>
          {ready.length} ready
        </span>
        <Link to="/futures/radar" className="ml-auto text-xs font-bold text-blue-600 no-underline dark:text-blue-400">All futures →</Link>
      </div>
      <p className={`m-0 mt-0.5 text-xs ${soft}`}>Money is per lot, after charges. Futures can lose more than the stop in a gap.</p>
      {failed && <p className="m-0 mt-2 text-xs font-semibold text-rose-700 dark:text-rose-300">Couldn&apos;t load {styles.every((q) => q.error) ? "futures" : "some futures"} - trying again.</p>}
      {ready.length > 0 ? (
        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
          {ready.map((p, i) => (
            <FuturesScannerCard key={`${p.profile}-${p.instrument}`} p={p} rank={i + 1} dark={dark} style={STYLE[p.profile]} paperOn={!!status.features.FUTURES_PAPER_TRADING_ENABLED} onLock={setTicket} />
          ))}
        </div>
      ) : (
        !styles.every((q) => q.error) && <p className={`m-0 mt-3 rounded-lg border border-dashed px-3 py-2.5 text-xs ${dark ? "border-[#2d3342]" : "border-slate-200"} ${soft}`}>{none}</p>
      )}
      {ticket && <FuturesTradeDialog ticket={ticket} onClose={() => setTicket(null)} />}
    </section>
  );
}
