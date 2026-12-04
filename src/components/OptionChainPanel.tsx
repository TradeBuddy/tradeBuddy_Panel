import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from "react";
import { useGetExpiriesQuery, useGetOptionChainQuery } from "../api/optionChainApi";
import { useGetOiAnalysisQuery } from "../api/oiApi";
import { useMergedTick } from "../features/market/useMergedTick";
import { computeChange, computeOiChangePct } from "../utils/priceChange";
import { atmRowIndex, BUILDUP, compactCount, nearAtmRows, summarizeChain, type OiChainSummary } from "../utils/oiChain";
import type { OiAnalysisDto, OiContractStateDto, OptionLegDto } from "../api/types";
import { InfoTip } from "./InfoTip";
import { guide } from "../features/guide/glossary";
import { useAppTheme } from "../features/theme/ThemeProvider";

interface SelectedLeg {
  leg: OptionLegDto;
  strike: number;
  optionType: "CE" | "PE";
}

/** Strikes shown either side of spot in the near-ATM view. */
const NEAR_ATM_STRIKES = 12;

function fmt(value: number | null | undefined, digits = 2): string {
  return value === null || value === undefined ? "-" : value.toFixed(digits);
}

function ChangeBadge({ pct, compact }: { pct: number | null; compact?: boolean }) {
  if (pct === null || !Number.isFinite(pct)) return null;
  if (compact) {
    return (
      <div className={`mt-0.5 text-[0.62rem] font-bold tabular-nums ${pct >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>
        {pct >= 0 ? "+" : ""}
        {pct.toFixed(2)}%
      </div>
    );
  }
  return (
    <div className={pct >= 0 ? "oc-change value-positive" : "oc-change value-negative"}>
      {pct >= 0 ? "+" : ""}
      {pct.toFixed(2)}%
    </div>
  );
}

/** Every field a single option contract carries - the "show all values" detail view. */
function OptionLegDetailModal({ selection, buildup, onClose }: { selection: SelectedLeg; buildup: OiContractStateDto | undefined; onClose: () => void }) {
  const { leg, strike, optionType } = selection;
  const { merged } = useMergedTick(leg);
  const m = merged ?? leg;

  const rows: Array<[string, string]> = [
    ["Symbol", m.symbol],
    ["Strike", `${strike} ${optionType}`],
    ["LTP", fmt(m.ltp)],
    ["Bid", fmt(m.bid)],
    ["Ask", fmt(m.ask)],
    ["Bid Qty", m.bidQty?.toLocaleString("en-IN") ?? "-"],
    ["Ask Qty", m.askQty?.toLocaleString("en-IN") ?? "-"],
    ["Volume", m.volume?.toLocaleString("en-IN") ?? "-"],
    ["Open Interest", m.oi?.toLocaleString("en-IN") ?? "-"],
    ["Change in OI", m.changeInOi?.toLocaleString("en-IN") ?? "-"],
    ["OI buildup", buildup ? BUILDUP[buildup.state].label : "-"],
    ["IV", fmt(m.iv, 4)],
    ["Delta", fmt(m.delta, 4)],
    ["Gamma", fmt(m.gamma, 4)],
    ["Theta", fmt(m.theta, 4)],
    ["Vega", fmt(m.vega, 4)],
    ["Rho", fmt(m.rho, 4)],
    ["Day Open", fmt(m.dayOpen)],
    ["Day High", fmt(m.dayHigh)],
    ["Day Low", fmt(m.dayLow)],
    ["Prev. Close", fmt(m.prevClose)],
    ["Last Updated", new Date(m.timestamp).toLocaleTimeString()],
  ];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card !rounded-[20px] !border !border-slate-300/80 dark:!border-[#363d4d] dark:!bg-[#171b24] !shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header !bg-[linear-gradient(145deg,#060a13_0%,#0b1325_55%,#111c38_100%)] !text-white !px-5 !py-3.5">
          <h3 className="!text-white !m-0 flex items-center gap-2 text-sm font-extrabold">
            {m.symbol}
            {merged !== leg && <span className="watch-live-dot" title="Live" />}
          </h3>
          <button type="button" className="modal-close !text-slate-300 hover:!text-white" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="modal-grid">
          {rows.map(([label, value]) => (
            <div className="modal-grid-row" key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function BuildupTag({ state }: { state: OiContractStateDto | undefined }) {
  if (!state) return null;
  const meta = BUILDUP[state.state];
  if (!meta.short || meta.tone === "neutral") return null;
  return (
    <span className={`oc-buildup ${meta.tone}`} title={meta.label}>
      {meta.short}
    </span>
  );
}

function OiCell({
  leg,
  strike,
  optionType,
  itm,
  buildup,
  maxOi,
  onSelect,
  compact,
}: {
  leg: OptionLegDto | null;
  strike: number;
  optionType: "CE" | "PE";
  itm: boolean;
  buildup: OiContractStateDto | undefined;
  maxOi: number;
  onSelect: (selection: SelectedLeg) => void;
  compact?: boolean;
}) {
  if (!leg || leg.oi === null) {
    return (
      <td
        className={
          compact
            ? `px-3 py-2 text-center text-xs text-slate-300 dark:text-slate-600 ${itm ? (optionType === "CE" ? "bg-amber-50/45 dark:bg-amber-500/10" : "bg-blue-50/45 dark:bg-blue-500/10") : ""}`
            : `option-leg-empty${itm ? " itm" : ""}`
        }
      >
        -
      </td>
    );
  }

  const pct = computeOiChangePct(leg.oi, leg.changeInOi);
  const depthPct = maxOi > 0 ? Math.min(100, Math.round((leg.oi / maxOi) * 100)) : 0;

  if (compact) {
    return (
      <td
        role="button"
        tabIndex={0}
        aria-label={`${strike} ${optionType} OI ${compactCount(leg.oi)}`}
        className={`relative cursor-pointer px-3 py-2 transition-colors hover:bg-slate-100/75 dark:hover:bg-slate-800/75 ${
          optionType === "CE" ? "text-right" : "text-left"
        } ${itm ? (optionType === "CE" ? "bg-amber-50/45 dark:bg-amber-500/10" : "bg-blue-50/45 dark:bg-blue-500/10") : ""}`}
        onClick={() => onSelect({ leg, strike, optionType })}
        onKeyDown={(e: KeyboardEvent<HTMLTableCellElement>) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelect({ leg, strike, optionType });
          }
        }}
        title="Click or press Enter for contract details"
      >
        {/* Proportional OI depth bar (pure SVG, zero inline CSS) */}
        <svg viewBox="0 0 100 3" preserveAspectRatio="none" className="mb-1 block h-[3px] w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden>
          {optionType === "CE" ? (
            <rect x={100 - depthPct} y="0" width={depthPct} height="3" rx="1.5" className="fill-amber-400/80" />
          ) : (
            <rect x="0" y="0" width={depthPct} height="3" rx="1.5" className="fill-blue-500/80" />
          )}
        </svg>
        <div className={`inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-slate-100 tabular-nums ${optionType === "CE" ? "justify-end" : "justify-start"}`}>
          {optionType === "PE" && <BuildupTag state={buildup} />}
          <span>{compactCount(leg.oi)}</span>
          {optionType === "CE" && <BuildupTag state={buildup} />}
        </div>
        <ChangeBadge pct={pct} compact />
      </td>
    );
  }

  return (
    <td
      role="button"
      tabIndex={0}
      aria-label={`${strike} ${optionType} OI ${compactCount(leg.oi)}`}
      className={`oc-cell${itm ? " itm" : ""}`}
      onClick={() => onSelect({ leg, strike, optionType })}
      onKeyDown={(e: KeyboardEvent<HTMLTableCellElement>) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect({ leg, strike, optionType });
        }
      }}
      title="Click or press Enter for contract details"
    >
      <div className="oc-value">
        {optionType === "PE" && <BuildupTag state={buildup} />}
        {compactCount(leg.oi)}
        {optionType === "CE" && <BuildupTag state={buildup} />}
      </div>
      <ChangeBadge pct={pct} />
    </td>
  );
}

function LtpCell({
  leg,
  strike,
  optionType,
  itm,
  onSelect,
  compact,
}: {
  leg: OptionLegDto | null;
  strike: number;
  optionType: "CE" | "PE";
  itm: boolean;
  onSelect: (selection: SelectedLeg) => void;
  compact?: boolean;
}) {
  const { merged, isLive } = useMergedTick(leg);

  if (!leg || !merged) {
    return (
      <td
        className={
          compact
            ? `px-3 py-2 text-center text-xs text-slate-300 dark:text-slate-600 ${itm ? (optionType === "CE" ? "bg-amber-50/45 dark:bg-amber-500/10" : "bg-blue-50/45 dark:bg-blue-500/10") : ""}`
            : `option-leg-empty${itm ? " itm" : ""}`
        }
      >
        -
      </td>
    );
  }

  const priceChange = computeChange(merged.ltp, merged.prevClose);

  if (compact) {
    return (
      <td
        role="button"
        tabIndex={0}
        aria-label={`${strike} ${optionType} price ₹${merged.ltp.toFixed(2)}`}
        className={`cursor-pointer px-3 py-2 transition-colors hover:bg-slate-100/75 dark:hover:bg-slate-800/75 ${
          optionType === "CE" ? "text-right" : "text-left"
        } ${itm ? (optionType === "CE" ? "bg-amber-50/45 dark:bg-amber-500/10" : "bg-blue-50/45 dark:bg-blue-500/10") : ""}`}
        onClick={() => onSelect({ leg: merged, strike, optionType })}
        onKeyDown={(e: KeyboardEvent<HTMLTableCellElement>) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelect({ leg: merged, strike, optionType });
          }
        }}
        title="Click or press Enter for contract details"
      >
        <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-blue-700 dark:text-blue-400 tabular-nums">
          {isLive && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" title="Live" />}
          <span>₹{merged.ltp.toFixed(2)}</span>
        </div>
        <ChangeBadge pct={priceChange?.changePct ?? null} compact />
      </td>
    );
  }

  return (
    <td
      role="button"
      tabIndex={0}
      aria-label={`${strike} ${optionType} price ₹${merged.ltp.toFixed(2)}`}
      className={`${isLive ? "option-leg live" : "option-leg"}${itm ? " itm" : ""}`}
      onClick={() => onSelect({ leg: merged, strike, optionType })}
      onKeyDown={(e: KeyboardEvent<HTMLTableCellElement>) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect({ leg: merged, strike, optionType });
        }
      }}
      title="Click or press Enter for contract details"
    >
      <div className="oc-value">₹{merged.ltp.toFixed(2)}</div>
      <ChangeBadge pct={priceChange?.changePct ?? null} />
    </td>
  );
}

function StrikeCell({
  strike,
  callOi,
  putOi,
  maxOi,
  summary,
  compact,
}: {
  strike: number;
  callOi: number;
  putOi: number;
  maxOi: number;
  summary: OiChainSummary;
  compact?: boolean;
}) {
  const callPct = maxOi > 0 ? Math.min(100, (callOi / maxOi) * 100) : 0;
  const putPct = maxOi > 0 ? Math.min(100, (putOi / maxOi) * 100) : 0;
  const tags = [
    summary.resistance?.strike === strike && { key: "R", title: "Highest call OI - OI resistance", tone: "call" },
    summary.support?.strike === strike && { key: "S", title: "Highest put OI - OI support", tone: "put" },
    summary.maxPain === strike && { key: "MP", title: "Max pain - least payout to option buyers at expiry", tone: "pain" },
  ].filter((tag): tag is { key: string; title: string; tone: string } => Boolean(tag));

  return (
    <td className={compact ? "border-x border-slate-200/90 bg-slate-50/90 px-2.5 py-2 text-center dark:border-[#272c38] dark:bg-[#0b101b]" : "strike-cell"}>
      {/* Pure SVG mirror OI bars (zero inline CSS) */}
      <svg viewBox="0 0 100 6" className="mx-auto mb-1 block h-1.5 w-[76px]" aria-hidden>
        <rect x={48 - callPct * 0.48} y="1" width={Math.max(callOi > 0 ? 3 : 0, callPct * 0.48)} height="4" rx="2" className="fill-amber-500" />
        <rect x="49.5" y="0" width="1" height="6" className="fill-slate-300 dark:fill-slate-700" />
        <rect x="52" y="1" width={Math.max(putOi > 0 ? 3 : 0, putPct * 0.48)} height="4" rx="2" className="fill-blue-600" />
      </svg>
      <div className={compact ? "text-xs font-extrabold text-slate-900 dark:text-slate-100 tabular-nums" : "strike-value"}>{strike}</div>
      {tags.length > 0 && (
        <div className="mt-0.5 flex items-center justify-center gap-1">
          {tags.map((tag) => (
            <span key={tag.key} className={`strike-tag ${tag.tone}`} title={tag.title}>
              {tag.key}
            </span>
          ))}
        </div>
      )}
    </td>
  );
}

function AtmMarkerRow({
  underlyingPrice,
  change,
  rowRef,
  compact,
}: {
  underlyingPrice: number;
  change: ReturnType<typeof computeChange>;
  rowRef?: Ref<HTMLTableRowElement>;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <tr ref={rowRef} className="bg-[linear-gradient(90deg,#090f1e_0%,#111c38_50%,#090f1e_100%)]">
        <td colSpan={5} className="px-3 py-1.5 text-center">
          <div className="flex items-center justify-center gap-3">
            <span className="h-px flex-1 bg-gradient-to-r from-transparent via-blue-400/55 to-blue-400/75" aria-hidden />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/40 bg-blue-500/20 px-3 py-0.5 text-[0.68rem] font-extrabold text-white tabular-nums shadow-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-400" aria-hidden />
              Spot {underlyingPrice.toFixed(2)}
              {change && (
                <span className={change.change >= 0 ? "text-emerald-300" : "text-rose-300"}>
                  · {change.change >= 0 ? "+" : ""}
                  {change.change.toFixed(2)} ({change.changePct >= 0 ? "+" : ""}
                  {change.changePct.toFixed(2)}%)
                </span>
              )}
            </span>
            <span className="h-px flex-1 bg-gradient-to-l from-transparent via-blue-400/55 to-blue-400/75" aria-hidden />
          </div>
        </td>
      </tr>
    );
  }
  return (
    <tr className="atm-marker-row" ref={rowRef}>
      <td colSpan={5}>
        <span className="atm-pill">
          Spot {underlyingPrice.toFixed(2)}
          {change && (
            <>
              {" "}
              · {change.change >= 0 ? "+" : ""}
              {change.change.toFixed(2)} ({change.changePct >= 0 ? "+" : ""}
              {change.changePct.toFixed(2)}%)
            </>
          )}
        </span>
      </td>
    </tr>
  );
}

const MIGRATION_TEXT: Record<string, string> = {
  RESISTANCE_MIGRATION_UP: "Call OI wall moving up",
  RESISTANCE_MIGRATION_DOWN: "Call OI wall moving down",
  SUPPORT_MIGRATION_UP: "Put OI wall moving up",
  SUPPORT_MIGRATION_DOWN: "Put OI wall moving down",
};

/** Whole-chain OI read: PCR, max pain, OI walls, change in OI and the live buildup. */
function OiSummaryStrip({
  summary,
  spot,
  analysis,
  compact,
  stacked,
}: {
  summary: OiChainSummary;
  spot: number | null;
  analysis: OiAnalysisDto | null;
  compact?: boolean;
  stacked?: boolean;
}) {
  const pcrTone = summary.pcr === null ? "" : summary.pcr >= 1.2 ? "put-heavy" : summary.pcr <= 0.8 ? "call-heavy" : "";
  const pcrNote = summary.pcr === null ? "" : summary.pcr >= 1.2 ? "Put-heavy" : summary.pcr <= 0.8 ? "Call-heavy" : "Balanced";
  const distance = (strike: number | null | undefined) =>
    strike === null || strike === undefined || spot === null || spot <= 0 ? null : ((strike - spot) / spot) * 100;
  const pctText = (value: number | null) => (value === null ? "" : `${value >= 0 ? "+" : ""}${value.toFixed(1)}% from spot`);
  const dominant = analysis?.dominantState ? BUILDUP[analysis.dominantState as keyof typeof BUILDUP] : null;
  const migration = analysis?.migration[0];

  if (compact) {
    const totalOi = summary.totalCallOi + summary.totalPutOi;
    const callShare = totalOi > 0 ? Math.round((summary.totalCallOi / totalOi) * 100) : 50;
    const pcrBar =
      summary.pcr === null
        ? "bg-slate-400"
        : summary.pcr >= 1.2
          ? "bg-gradient-to-b from-blue-500 to-blue-500"
          : summary.pcr <= 0.8
            ? "bg-gradient-to-b from-rose-500 to-amber-500"
            : "bg-gradient-to-b from-emerald-500 to-teal-500";
    const pcrWash =
      summary.pcr === null
        ? ""
        : summary.pcr >= 1.2
          ? "bg-transparent"
          : summary.pcr <= 0.8
            ? "bg-transparent"
            : "bg-transparent";
    const buildupBar =
      dominant?.tone === "bull"
        ? "bg-gradient-to-b from-emerald-500 to-teal-500"
        : dominant?.tone === "bear"
          ? "bg-gradient-to-b from-rose-500 to-orange-500"
          : "bg-slate-300 dark:bg-slate-600";

    return (
      <div className={stacked ? "grid grid-cols-2 gap-2 sm:grid-cols-4" : "grid grid-cols-2 gap-2.5"}>
        {/* Featured Full-Width PCR + Total OI Balance Card */}
        <div className="col-span-full relative overflow-hidden rounded-2xl border border-slate-300/80 bg-white px-4 py-3 pl-4.5 shadow-sm dark:border-[#272c38] dark:bg-[#171b24]">
          <span className={`absolute inset-y-0 left-0 w-[3.5px] ${pcrBar}`} aria-hidden />
          <div className={`pointer-events-none absolute inset-0 ${pcrWash}`} aria-hidden />
          <div className="relative z-10">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 dark:text-slate-400">
                PCR (OI) <InfoTip entry={guide("radar", "PCR")} />
              </span>
              {pcrNote && (
                <span className="rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-800 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-200">
                  {pcrNote}
                </span>
              )}
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <strong className="text-xl font-extrabold tracking-tight text-slate-950 tabular-nums leading-none dark:text-white">
                {summary.pcr === null ? "-" : summary.pcr.toFixed(2)}
              </strong>
              <span className="text-xs font-semibold text-slate-600 tabular-nums dark:text-slate-400">
                C {compactCount(summary.totalCallOi)} · P {compactCount(summary.totalPutOi)}
              </span>
            </div>
            {totalOi > 0 && (
              <svg viewBox="0 0 100 5" preserveAspectRatio="none" className="mt-2 block h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800" aria-hidden>
                <rect x="0" y="0" width={callShare} height="5" className="fill-amber-500" />
                <rect x={callShare} y="0" width={100 - callShare} height="5" className="fill-blue-600" />
              </svg>
            )}
          </div>
        </div>

        {/* Max Pain */}
        <div className="relative overflow-hidden rounded-2xl border border-slate-300/80 bg-white px-3.5 py-2.5 pl-4 shadow-sm dark:border-[#272c38] dark:bg-[#171b24]">
          <span className="absolute inset-y-0 left-0 w-[3.5px] bg-gradient-to-b from-blue-500 to-violet-500" aria-hidden />
          <div className="pointer-events-none absolute inset-0 bg-transparent" aria-hidden />
          <div className="relative z-10">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 dark:text-slate-400">
              Max pain <InfoTip entry={guide("radar", "MAX_PAIN")} />
            </span>
            <strong className="mt-0.5 block text-base font-extrabold tracking-tight text-slate-950 tabular-nums dark:text-white">
              {summary.maxPain ?? "-"}
            </strong>
            <small className="mt-0.5 block text-xs font-medium text-slate-600 dark:text-slate-400">{pctText(distance(summary.maxPain))}</small>
          </div>
        </div>

        {/* Live Buildup */}
        <div className="relative overflow-hidden rounded-2xl border border-slate-300/80 bg-white px-3.5 py-2.5 pl-4 shadow-sm dark:border-[#272c38] dark:bg-[#171b24]">
          <span className={`absolute inset-y-0 left-0 w-[3.5px] ${buildupBar}`} aria-hidden />
          <div className="relative z-10">
            <span className="block text-xs font-bold text-slate-600 dark:text-slate-400">Live buildup</span>
            <strong className="mt-0.5 block truncate text-xs font-extrabold text-slate-950 dark:text-white">
              {dominant ? dominant.label.split(" - ")[0] : "Not available"}
            </strong>
            <small className="mt-1 block truncate text-xs font-medium text-slate-600 dark:text-slate-400">
              {migration ? MIGRATION_TEXT[migration.label] ?? migration.label : analysis ? "No wall migration" : "Needs the live feed"}
            </small>
          </div>
        </div>

        {/* OI Resistance */}
        <div className="relative overflow-hidden rounded-2xl border border-slate-300/80 bg-white px-3.5 py-2.5 pl-4 shadow-sm dark:border-[#272c38] dark:bg-[#171b24]">
          <span className="absolute inset-y-0 left-0 w-[3.5px] bg-gradient-to-b from-amber-500 to-rose-500" aria-hidden />
          <div className="pointer-events-none absolute inset-0 bg-transparent" aria-hidden />
          <div className="relative z-10">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 dark:text-slate-400">
              OI resistance <InfoTip entry={guide("radar", "OI_RESISTANCE")} />
            </span>
            <strong className="mt-0.5 block text-base font-extrabold tracking-tight text-slate-950 tabular-nums dark:text-white">
              {summary.resistance?.strike ?? "-"}
            </strong>
            <small className="mt-0.5 block text-xs font-medium leading-snug text-slate-600 dark:text-slate-400">
              {summary.resistance ? `${compactCount(summary.resistance.oi)} call OI · ${pctText(distance(summary.resistance.strike))}` : ""}
            </small>
          </div>
        </div>

        {/* OI Support */}
        <div className="relative overflow-hidden rounded-2xl border border-slate-300/80 bg-white px-3.5 py-2.5 pl-4 shadow-sm dark:border-[#272c38] dark:bg-[#171b24]">
          <span className="absolute inset-y-0 left-0 w-[3.5px] bg-gradient-to-b from-blue-500 to-blue-600" aria-hidden />
          <div className="pointer-events-none absolute inset-0 bg-transparent" aria-hidden />
          <div className="relative z-10">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 dark:text-slate-400">
              OI support <InfoTip entry={guide("radar", "OI_SUPPORT")} />
            </span>
            <strong className="mt-0.5 block text-base font-extrabold tracking-tight text-slate-950 tabular-nums dark:text-white">
              {summary.support?.strike ?? "-"}
            </strong>
            <small className="mt-0.5 block text-xs font-medium leading-snug text-slate-600 dark:text-slate-400">
              {summary.support ? `${compactCount(summary.support.oi)} put OI · ${pctText(distance(summary.support.strike))}` : ""}
            </small>
          </div>
        </div>

        {/* Full-Width Change in OI */}
        <div className="col-span-full relative overflow-hidden rounded-2xl border border-slate-300/80 bg-white px-4 py-2.5 pl-4.5 shadow-sm dark:border-[#272c38] dark:bg-[#171b24]">
          <span className="absolute inset-y-0 left-0 w-[3.5px] bg-gradient-to-b from-amber-400 via-blue-500 to-blue-500" aria-hidden />
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="block text-xs font-bold text-slate-600 dark:text-slate-400">Change in OI</span>
              <small className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Total OI C {compactCount(summary.totalCallOi)} · P {compactCount(summary.totalPutOi)}
              </small>
            </div>
            <strong className="flex flex-wrap gap-1.5 text-xs font-extrabold tabular-nums">
              <em className="rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 not-italic text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300">
                C {summary.callOiChange >= 0 ? "+" : ""}{compactCount(summary.callOiChange)}
              </em>
              <em className="rounded-md border border-blue-300 bg-blue-50 px-2 py-0.5 not-italic text-blue-800 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-300">
                P {summary.putOiChange >= 0 ? "+" : ""}{compactCount(summary.putOiChange)}
              </em>
            </strong>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="oi-summary">
      <div className={`oi-tile ${pcrTone}`}>
        <span>PCR (OI)</span>
        <strong>{summary.pcr === null ? "-" : summary.pcr.toFixed(2)}</strong>
        <small>{pcrNote}</small>
      </div>
      <div className="oi-tile">
        <span>Max pain</span>
        <strong>{summary.maxPain ?? "-"}</strong>
        <small>{pctText(distance(summary.maxPain))}</small>
      </div>
      <div className="oi-tile call">
        <span>OI resistance</span>
        <strong>{summary.resistance?.strike ?? "-"}</strong>
        <small>{summary.resistance ? `${compactCount(summary.resistance.oi)} call OI · ${pctText(distance(summary.resistance.strike))}` : ""}</small>
      </div>
      <div className="oi-tile put">
        <span>OI support</span>
        <strong>{summary.support?.strike ?? "-"}</strong>
        <small>{summary.support ? `${compactCount(summary.support.oi)} put OI · ${pctText(distance(summary.support.strike))}` : ""}</small>
      </div>
      <div className="oi-tile">
        <span>Change in OI</span>
        <strong className="oi-change-pair">
          <em className="call">C {summary.callOiChange >= 0 ? "+" : ""}{compactCount(summary.callOiChange)}</em>
          <em className="put">P {summary.putOiChange >= 0 ? "+" : ""}{compactCount(summary.putOiChange)}</em>
        </strong>
        <small>Total OI C {compactCount(summary.totalCallOi)} · P {compactCount(summary.totalPutOi)}</small>
      </div>
      <div className={`oi-tile ${dominant ? dominant.tone : ""}`}>
        <span>Live buildup</span>
        <strong>{dominant ? dominant.label.split(" - ")[0] : "Not available"}</strong>
        <small>{migration ? MIGRATION_TEXT[migration.label] ?? migration.label : analysis ? "No wall migration" : "Needs the live feed"}</small>
      </div>
    </div>
  );
}

/**
 * Live option chain for one underlying - expiry picker, an OI summary (PCR,
 * max pain, OI walls, change in OI, live buildup) and the Call OI / Call LTP
 * / Strike / Put LTP / Put OI table with ITM shading, OI-wall markers,
 * buildup tags and a spot marker row. The table scrolls on its own and
 * opens centred on spot. The underlying is fixed via prop, so this embeds
 * standalone (instrument page, OI chain drawer) or under a picker
 * (OptionChainPage).
 */
export function OptionChainPanel({
  underlyingSymbol,
  leadingControl,
  underlyingPrice,
  underlyingChange,
  compact = false,
  stacked = false,
}: {
  underlyingSymbol: string;
  /** Optional extra control (e.g. an underlying picker) rendered in the same row as the expiry select. */
  leadingControl?: ReactNode;
  /**
   * Fallback spot price for the ATM marker row, from the caller's own
   * live snapshot - the option-chain response's own `underlyingPrice`
   * field currently always comes back null from the backend, for every
   * underlying and expiry.
   */
  underlyingPrice?: number | null;
  /** Change/%change of the underlying itself, for the spot-price marker row. */
  underlyingChange?: ReturnType<typeof computeChange>;
  /** Split 2-column cockpit layout for the centered modal. */
  compact?: boolean;
  /** Stack compact OI summary above the strike ladder when rendered in a narrow split pane. */
  stacked?: boolean;
}) {
  const { dark } = useAppTheme();
  const [expiry, setExpiry] = useState("");
  const [pollingInterval, setPollingInterval] = useState(0);
  const [selectedLeg, setSelectedLeg] = useState<SelectedLeg | null>(null);
  const [showAll, setShowAll] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const atmRowRef = useRef<HTMLTableRowElement>(null);

  // Real, currently-listed expiries for this underlying - not every
  // calendar date is a valid expiry (e.g. BANKNIFTY/FINNIFTY are
  // monthly-only, NIFTY is weekly), so the dropdown only offers real ones.
  const { data: expiries } = useGetExpiriesQuery(underlyingSymbol);

  useEffect(() => {
    setExpiry(expiries?.[0] ?? "");
  }, [expiries]);

  const { data, isFetching, error } = useGetOptionChainQuery(
    { underlyingSymbol, expiry },
    { skip: !expiry, pollingInterval, skipPollingIfUnfocused: true }
  );

  // The radar's live OI read - per-contract buildup for the nearest expiry.
  // Informational: a failure (no live access, cold symbol) just hides the tags.
  const { data: regime } = useGetOiAnalysisQuery(underlyingSymbol, { skipPollingIfUnfocused: true, pollingInterval: 30_000 });
  const analysis = regime?.oiAnalysis ?? null;
  // The analysis covers the nearest expiry only - other expiries' contracts are different instruments.
  const analysisMatches = Boolean(analysis && regime?.indicators.nearestExpiry && regime.indicators.nearestExpiry.slice(0, 10) === expiry.slice(0, 10));
  const buildupFor = useMemo(() => {
    const map = new Map<string, OiContractStateDto>();
    if (analysis && analysisMatches) {
      for (const contract of analysis.contracts) map.set(`${contract.strike}:${contract.optionType}`, contract);
    }
    return (strike: number, optionType: "CE" | "PE") => map.get(`${strike}:${optionType}`);
  }, [analysis, analysisMatches]);

  // A brand-new underlying+expiry subscribes the live feed on first
  // request and has no tick yet - poll briefly until real data shows up,
  // then stop.
  useEffect(() => {
    if (!expiry) {
      setPollingInterval(0);
    } else if (data && data.rows.length > 0) {
      setPollingInterval(0);
    } else {
      setPollingInterval(4000);
    }
  }, [expiry, underlyingSymbol, data]);

  const spotPrice = data?.underlyingPrice ?? underlyingPrice ?? null;
  const rows = useMemo(() => (data ? (showAll ? data.rows : nearAtmRows(data.rows, spotPrice, NEAR_ATM_STRIKES)) : []), [data, showAll, spotPrice]);
  const summary = useMemo(() => summarizeChain(data?.rows ?? []), [data]);
  const maxOi = useMemo(() => rows.reduce((max, row) => Math.max(max, row.call?.oi ?? 0, row.put?.oi ?? 0), 0), [rows]);
  const atmIndex = useMemo(() => atmRowIndex(rows, spotPrice), [rows, spotPrice]);
  const canTrim = (data?.rows.length ?? 0) > NEAR_ATM_STRIKES * 2;

  // Open centred on spot - scrolls the table's own container, never the page.
  const hasRows = rows.length > 0;
  useEffect(() => {
    const container = scrollRef.current;
    const marker = atmRowRef.current;
    if (!container || !marker) return;
    container.scrollTop = Math.max(0, marker.offsetTop - container.clientHeight / 2);
  }, [underlyingSymbol, expiry, showAll, hasRows]);

  if (compact) {
    return (
      <div className={`instrument-option-chain oc-panel compact grid min-h-0 flex-1 grid-cols-1 gap-3.5 ${stacked ? "" : "lg:grid-cols-[345px_minmax(0,1fr)]"}`}>
        {/* LEFT / TOP RAIL: Controls + OI Intelligence Cards + Legend */}
        <div className={`flex min-h-0 flex-col gap-3 ${stacked ? "" : "justify-between lg:overflow-y-auto lg:pr-1"}`}>
          <div className="flex flex-col gap-3">
            {/* Controls Pod */}
            <div
              className={`flex ${stacked ? "flex-wrap items-center justify-between" : "flex-col"} gap-2.5 rounded-2xl border p-3 shadow-sm ${
                dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-300/80 bg-white"
              }`}
            >
              <div className={`flex items-center justify-between gap-2 ${stacked ? "min-w-[190px] flex-1" : ""}`}>
                <span className="text-[0.62rem] font-extrabold uppercase tracking-[0.14em] text-slate-600 dark:text-slate-400">
                  Expiry
                </span>
                <select
                  value={expiry}
                  onChange={(e) => setExpiry(e.target.value)}
                  disabled={!expiries?.length}
                  aria-label="Expiry"
                  className={`flex-1 rounded-xl border px-2.5 py-1.5 text-xs font-extrabold outline-none focus:border-blue-400 ${
                    dark ? "border-[#363d4d] bg-[#1b2230] text-slate-100" : "border-slate-300/90 bg-slate-50 text-slate-900"
                  }`}
                >
                  {!expiries?.length && <option value="">No expiries listed</option>}
                  {expiries?.map((date) => (
                    <option key={date} value={date}>
                      {date}
                    </option>
                  ))}
                </select>
              </div>
              {canTrim && (
                <div
                  className={`grid grid-cols-2 gap-1 rounded-xl border p-1 ${stacked ? "min-w-[180px]" : ""} ${
                    dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-300/80 bg-slate-100"
                  }`}
                  role="group"
                  aria-label="Strikes shown"
                >
                  <button
                    type="button"
                    aria-pressed={!showAll}
                    className={`rounded-lg border-0 px-2.5 py-1.5 text-xs font-extrabold cursor-pointer transition-all ${
                      !showAll
                        ? "bg-[#2962ff] text-white shadow-sm"
                        : dark
                          ? "bg-transparent text-slate-400 hover:bg-[#171b24] hover:text-slate-100"
                          : "bg-transparent text-slate-600 hover:bg-white/70 hover:text-slate-900"
                    }`}
                    onClick={() => setShowAll(false)}
                  >
                    Near ATM
                  </button>
                  <button
                    type="button"
                    aria-pressed={showAll}
                    className={`rounded-lg border-0 px-2.5 py-1.5 text-xs font-extrabold cursor-pointer transition-all ${
                      showAll
                        ? "bg-[#2962ff] text-white shadow-sm"
                        : dark
                          ? "bg-transparent text-slate-400 hover:bg-[#171b24] hover:text-slate-100"
                          : "bg-transparent text-slate-600 hover:bg-white/70 hover:text-slate-900"
                    }`}
                    onClick={() => setShowAll(true)}
                  >
                    All strikes
                  </button>
                </div>
              )}
            </div>

            {data && data.rows.length > 0 && (
              <OiSummaryStrip
                summary={summary}
                spot={spotPrice}
                analysis={analysisMatches ? analysis : null}
                compact
                stacked={stacked}
              />
            )}
          </div>

          {data && data.rows.length > 0 && (
            <p
              className={`m-0 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-2xl border px-3.5 py-2.5 text-[0.64rem] shadow-sm ${
                dark ? "border-[#272c38] bg-[#171b24] text-slate-400" : "border-slate-300/80 bg-white text-slate-600"
              }`}
            >
              <span className="inline-flex items-center gap-1"><span className="strike-tag call">R</span> OI resistance</span>
              <span className="inline-flex items-center gap-1"><span className="strike-tag put">S</span> OI support</span>
              <span className="inline-flex items-center gap-1"><span className="strike-tag pain">MP</span> max pain</span>
              <span className="inline-flex items-center gap-1"><span className="oc-buildup bull">LB</span>/<span className="oc-buildup bull">SC</span> buyers in control</span>
              <span className="inline-flex items-center gap-1"><span className="oc-buildup bear">SB</span>/<span className="oc-buildup bear">LU</span> sellers in control · shaded = in the money</span>
            </p>
          )}
        </div>

        {/* RIGHT / BOTTOM PANE: Full-Height Scrollable Strike Matrix */}
        <div className="flex min-h-0 flex-col">
          {!expiry && <p className="empty-state">No option contracts available for {underlyingSymbol}.</p>}
          {isFetching && !data && <p className="empty-state">Loading option chain…</p>}
          {error && <p className="form-error">Failed to load option chain.</p>}

          {data && (
              <div
              className={`instrument-option-chain-table flex-1 overflow-auto rounded-[18px] border shadow-sm ${
                stacked ? "max-h-[460px]" : "min-h-0"
              } ${dark ? "border-[#272c38] bg-[#141820]" : "border-slate-300/80 bg-white shadow-[0_1px_2px_rgba(9,14,26,0.04),0_12px_28px_-14px_rgba(15,23,42,0.1)]"}`}
              ref={scrollRef}
            >
              {data.rows.length === 0 ? (
                <p className="empty-state">Subscribing to live data for this expiry - it usually appears within a few seconds…</p>
              ) : (
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 z-20 bg-white shadow-[0_1px_0_rgba(203,213,225,0.9)] dark:bg-[#0b101b] dark:shadow-[0_1px_0_rgba(30,41,59,0.9)]">
                    <tr className="border-b border-slate-200 text-[0.6rem] font-extrabold uppercase tracking-[0.16em] dark:border-[#272c38]">
                      <th colSpan={2} className="bg-amber-50/85 py-1.5 text-center text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                        Calls (CE)
                      </th>
                      <th className="border-x border-slate-200/90 bg-slate-100 py-1.5 text-center text-slate-600 dark:border-[#272c38] dark:bg-[#0b101b] dark:text-slate-300">
                        Strike
                      </th>
                      <th colSpan={2} className="bg-blue-50/85 py-1.5 text-center text-blue-800 dark:bg-blue-500/15 dark:text-blue-400">
                        Puts (PE)
                      </th>
                    </tr>
                    <tr className="[&_th]:border-b [&_th]:border-slate-200 [&_th]:bg-slate-50/95 [&_th]:px-3 [&_th]:py-2 [&_th]:text-[0.62rem] [&_th]:font-extrabold [&_th]:uppercase [&_th]:tracking-wider [&_th]:text-slate-500 dark:[&_th]:border-[#272c38] dark:[&_th]:bg-[#0d1320] dark:[&_th]:text-slate-400">
                      <th className="text-right">Call OI</th>
                      <th className="text-right">Call LTP</th>
                      <th className="border-x border-slate-200/90 text-center dark:border-[#272c38]">Strike</th>
                      <th className="text-left">Put LTP</th>
                      <th className="text-left">Put OI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {rows.map((row, index) => {
                      const callItm = spotPrice !== null && row.strike < spotPrice;
                      const putItm = spotPrice !== null && row.strike > spotPrice;
                      return (
                        <Fragment key={row.strike}>
                          {index === atmIndex && spotPrice !== null && (
                            <AtmMarkerRow
                              underlyingPrice={spotPrice}
                              change={underlyingChange ?? null}
                              rowRef={atmRowRef}
                              compact
                            />
                          )}
                          <tr className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/45">
                            <OiCell leg={row.call} strike={row.strike} optionType="CE" itm={callItm} buildup={buildupFor(row.strike, "CE")} maxOi={maxOi} onSelect={setSelectedLeg} compact />
                            <LtpCell leg={row.call} strike={row.strike} optionType="CE" itm={callItm} onSelect={setSelectedLeg} compact />
                            <StrikeCell strike={row.strike} callOi={row.call?.oi ?? 0} putOi={row.put?.oi ?? 0} maxOi={maxOi} summary={summary} compact />
                            <LtpCell leg={row.put} strike={row.strike} optionType="PE" itm={putItm} onSelect={setSelectedLeg} compact />
                            <OiCell leg={row.put} strike={row.strike} optionType="PE" itm={putItm} buildup={buildupFor(row.strike, "PE")} maxOi={maxOi} onSelect={setSelectedLeg} compact />
                          </tr>
                        </Fragment>
                      );
                    })}
                    {atmIndex === rows.length && spotPrice !== null && (
                      <AtmMarkerRow
                        underlyingPrice={spotPrice}
                        change={underlyingChange ?? null}
                        rowRef={atmRowRef}
                        compact
                      />
                    )}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>

        {selectedLeg && (
          <OptionLegDetailModal selection={selectedLeg} buildup={buildupFor(selectedLeg.strike, selectedLeg.optionType)} onClose={() => setSelectedLeg(null)} />
        )}
      </div>
    );
  }

  return (
    <div className="oc-panel">
      <div className="oc-controls-bar">
        {leadingControl}
        {leadingControl && <span className="oc-sep">·</span>}
        <select value={expiry} onChange={(e) => setExpiry(e.target.value)} disabled={!expiries?.length} aria-label="Expiry">
          {!expiries?.length && <option value="">No expiries listed</option>}
          {expiries?.map((date) => (
            <option key={date} value={date}>
              {date}
            </option>
          ))}
        </select>
        {canTrim && (
          <div className="oc-view-toggle" role="group" aria-label="Strikes shown">
            <button type="button" className={!showAll ? "active" : ""} onClick={() => setShowAll(false)}>
              Near ATM
            </button>
            <button type="button" className={showAll ? "active" : ""} onClick={() => setShowAll(true)}>
              All strikes
            </button>
          </div>
        )}
      </div>

      {!expiry && <p className="empty-state">No option contracts available for {underlyingSymbol}.</p>}
      {isFetching && !data && <p className="empty-state">Loading option chain…</p>}
      {error && <p className="form-error">Failed to load option chain.</p>}

      {data && data.rows.length > 0 && <OiSummaryStrip summary={summary} spot={spotPrice} analysis={analysisMatches ? analysis : null} />}

      {data && (
        <>
          <div className="table-card oc-scroll" ref={scrollRef}>
            <table className="data-table option-chain-table">
              <thead>
                <tr>
                  <th>Call OI</th>
                  <th>Call LTP</th>
                  <th>Strike</th>
                  <th>Put LTP</th>
                  <th>Put OI</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => {
                  const callItm = spotPrice !== null && row.strike < spotPrice;
                  const putItm = spotPrice !== null && row.strike > spotPrice;
                  return (
                    <Fragment key={row.strike}>
                      {index === atmIndex && spotPrice !== null && (
                        <AtmMarkerRow underlyingPrice={spotPrice} change={underlyingChange ?? null} rowRef={atmRowRef} />
                      )}
                      <tr>
                        <OiCell leg={row.call} strike={row.strike} optionType="CE" itm={callItm} buildup={buildupFor(row.strike, "CE")} maxOi={maxOi} onSelect={setSelectedLeg} />
                        <LtpCell leg={row.call} strike={row.strike} optionType="CE" itm={callItm} onSelect={setSelectedLeg} />
                        <StrikeCell strike={row.strike} callOi={row.call?.oi ?? 0} putOi={row.put?.oi ?? 0} maxOi={maxOi} summary={summary} />
                        <LtpCell leg={row.put} strike={row.strike} optionType="PE" itm={putItm} onSelect={setSelectedLeg} />
                        <OiCell leg={row.put} strike={row.strike} optionType="PE" itm={putItm} buildup={buildupFor(row.strike, "PE")} maxOi={maxOi} onSelect={setSelectedLeg} />
                      </tr>
                    </Fragment>
                  );
                })}
                {atmIndex === rows.length && spotPrice !== null && (
                  <AtmMarkerRow underlyingPrice={spotPrice} change={underlyingChange ?? null} rowRef={atmRowRef} />
                )}
              </tbody>
            </table>
          </div>
          {data.rows.length === 0 ? (
            <p className="empty-state">Subscribing to live data for this expiry - it usually appears within a few seconds…</p>
          ) : (
            <p className="oc-legend">
              <span className="strike-tag call">R</span> OI resistance <span className="strike-tag put">S</span> OI support <span className="strike-tag pain">MP</span> max pain
              <span className="oc-buildup bull">LB</span>/<span className="oc-buildup bull">SC</span> buyers in control
              <span className="oc-buildup bear">SB</span>/<span className="oc-buildup bear">LU</span> sellers in control · shaded = in the money
            </p>
          )}
        </>
      )}

      {selectedLeg && (
        <OptionLegDetailModal selection={selectedLeg} buildup={buildupFor(selectedLeg.strike, selectedLeg.optionType)} onClose={() => setSelectedLeg(null)} />
      )}
    </div>
  );
}
