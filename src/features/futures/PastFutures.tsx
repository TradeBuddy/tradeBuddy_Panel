import { useState } from "react";
import { Link } from "react-router-dom";
import { History } from "lucide-react";
import { useGetFuturesSignalsQuery, type FuturesProfile, type SignalRowDto } from "../../api/futuresApi";

/**
 * Futures Radar > Past opportunities: every setup of this trading style that turned Ready and has ended - winners and
 * losers alike, newest first. Results follow the published levels on the contract's own prices, after estimated
 * charges; they are not trades anyone placed.
 */
const PAGE_SIZE = 25;
export const RESULT: Record<string, string> = {
  T1_HIT: "Target 1 hit", T2_HIT: "Target 2 hit", T3_HIT: "Target 3 hit", STOP_LOSS_HIT: "Stop-loss hit", TRAILING_STOP_HIT: "Trailing stop hit",
  TIMEOUT_PROFIT: "Time over, in profit", TIMEOUT_LOSS: "Time over, in loss", BREAKEVEN: "Closed near entry price", EXPIRED_UNTRIGGERED: "Entry price not reached",
  CONTRACT_EXPIRED: "Contract expired", INVALIDATED: "Cancelled before entry", AMBIGUOUS: "Unclear result", NO_DATA: "No price data",
};
const resultText = (r: SignalRowDto) => RESULT[r.outcome] ?? r.outcome.toLowerCase().replace(/_/g, " ");
const price = (v: number | null) => (v === null ? "—" : v.toLocaleString("en-IN", { maximumFractionDigits: 2 }));
const money = (v: number | null) => (v === null ? "—" : `${v < 0 ? "−" : "+"}₹${Math.round(Math.abs(v)).toLocaleString("en-IN")}`);
const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }) : "—";

export function PastFutures({ profile, dark }: { profile: FuturesProfile; dark: boolean }) {
  const [page, setPage] = useState(1);
  const { data, error } = useGetFuturesSignalsQuery({ ended: "true", profile, page, pageSize: PAGE_SIZE }, { pollingInterval: 60_000, skipPollingIfUnfocused: true });
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const soft = dark ? "text-slate-400" : "text-slate-600";
  const tone = (v: number | null) => (v === null || v === 0 ? soft : v > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400");
  const cell = "px-2.5 py-2.5 align-middle";
  const pager = `rounded-lg border px-3 py-1 text-xs font-bold disabled:opacity-40 ${dark ? "border-[#363d4d] bg-[#12151c] text-slate-200" : "border-slate-300 bg-white text-slate-700"}`;
  const s = data?.summary;

  return (
    <section aria-label="Past futures opportunities" className={`rounded-[20px] border p-3 sm:p-4 ${dark ? "border-[#272c38]/90 bg-[#171b24]" : "border-slate-300/80 bg-white shadow-sm"}`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <strong className={`inline-flex items-center gap-2 text-sm font-extrabold ${dark ? "text-slate-100" : "text-slate-900"}`}>
          <History size={15} aria-hidden /> Past opportunities
        </strong>
        {s && s.issued > 0 && (
          <span className={`text-xs font-semibold ${soft}`}>
            {s.issued} ended · {s.wins} in profit · {s.losses} in loss · total <b className={tone(s.netPnl)}>{money(s.netPnl)}</b>
          </span>
        )}
      </div>
      <p className={`m-0 mt-0.5 text-xs ${soft}`}>Setups that passed every live check and have ended, with how they ended. Worked out from contract prices after estimated charges - not real trades.</p>

      {error ? (
        <p className="m-0 mt-3 text-xs font-semibold text-rose-700 dark:text-rose-300">Couldn&apos;t load past futures - trying again.</p>
      ) : !data ? (
        <p className={`m-0 mt-3 text-xs ${soft}`}>Loading past futures…</p>
      ) : data.items.length === 0 ? (
        <p className={`m-0 mt-3 rounded-xl border border-dashed px-3 py-2.5 text-xs ${dark ? "border-[#2d3342]" : "border-slate-300"} ${soft}`}>No past opportunities in this trading style yet. A setup is listed here once it has been Ready and has ended.</p>
      ) : (
        <>
          <div className={`mt-3 overflow-x-auto rounded-2xl border ${dark ? "border-[#272c38]/90" : "border-slate-200"}`}>
            <table aria-label="Past futures opportunities" className="w-full min-w-[860px] border-collapse text-left text-xs">
              <thead>
                <tr className={`border-0 border-b border-solid text-[10px] font-extrabold uppercase tracking-wider ${dark ? "border-[#272c38] bg-[#141820] text-slate-400" : "border-slate-200 bg-slate-50 text-slate-500"}`}>
                  <th className={cell}>Ready at</th>
                  <th className={cell}>Contract</th>
                  <th className={cell}>Call</th>
                  <th className={`${cell} text-right`}>Entry</th>
                  <th className={`${cell} text-right`}>Stop-loss</th>
                  <th className={`${cell} text-right`}>Target</th>
                  <th className={`${cell} text-right`}>Exit</th>
                  <th className={cell}>Result</th>
                  <th className={`${cell} text-right`}>Profit / loss</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => (
                  <tr key={r.id} aria-label={`${r.instrument} past`} className={`border-0 border-b border-solid last:border-b-0 ${dark ? "border-[#272c38]" : "border-slate-100"}`}>
                    <td className={`${cell} whitespace-nowrap tabular-nums`}>{when(r.issuedAt)}</td>
                    <td className={cell}>
                      <Link to={`/futures/radar/${r.profile}/${encodeURIComponent(r.instrument)}`} className={`font-extrabold no-underline ${dark ? "text-white" : "text-slate-900"}`}>{r.instrument}</Link>
                      <span className={`block text-[0.65rem] ${soft}`}>{r.contract}</span>
                    </td>
                    <td className={`${cell} font-extrabold ${tone(r.direction === "BUY" ? 1 : -1)}`}>{r.direction}</td>
                    <td className={`${cell} text-right tabular-nums`}>{r.entryPrice !== null ? price(r.entryPrice) : `${price(r.entryMin)}–${price(r.entryMax)}`}</td>
                    <td className={`${cell} text-right tabular-nums`}>{price(r.stopLoss)}</td>
                    <td className={`${cell} text-right tabular-nums`}>{price(r.target1)}</td>
                    <td className={`${cell} text-right tabular-nums`}>
                      {price(r.exitPrice)}
                      {r.exitAt && <span className={`block text-[0.65rem] ${soft}`}>{when(r.exitAt)}</span>}
                    </td>
                    <td className={cell}>{resultText(r)}</td>
                    <td className={`${cell} text-right font-bold tabular-nums ${tone(r.netPnl)}`}>
                      {money(r.netPnl)}
                      {r.netPnl !== null && r.lots !== null && <span className={`block text-[0.65rem] font-medium ${soft}`}>{r.lots} lot{r.lots === 1 ? "" : "s"}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <div className="mt-3 flex items-center justify-end gap-2">
              <button type="button" className={pager} disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
              <span className={`text-xs tabular-nums ${soft}`}>Page {page} of {pages}</span>
              <button type="button" className={pager} disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
