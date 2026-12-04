import { useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { DEFAULT_FILTERS, LEAN_LABEL, SORT_LABEL, activeFilterCount, type Lean, type RadarFilters, type SortKey, type Verdict } from "./radarView";

const STORAGE_KEY = "radar.filters";

/** Remembered per viewer; storage can be unavailable (private mode) - then it just resets each visit. */
export function useRadarFilters(): [RadarFilters, (next: RadarFilters) => void] {
  const [filters, setFilters] = useState<RadarFilters>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? { ...DEFAULT_FILTERS, ...(JSON.parse(saved) as Partial<RadarFilters>) } : DEFAULT_FILTERS;
    } catch {
      return DEFAULT_FILTERS;
    }
  });
  const update = (next: RadarFilters) => {
    setFilters(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Not persisted - still applies for this visit.
    }
  };
  return [filters, update];
}

const VERDICTS: Array<[Verdict, string]> = [["WEAK", "All"], ["GOOD", "Good +"], ["BEST", "Best only"]];
const LEANS: Array<Lean | "ALL"> = ["ALL", "BULLISH", "BEARISH", "RANGE", "BIG_MOVE"];
const MAX_LOSS: Array<[number | null, string]> = [[null, "Any"], [10_000, "≤ ₹10k"], [25_000, "≤ ₹25k"], [50_000, "≤ ₹50k"]];
const CHANCE: Array<[number | null, string]> = [[null, "Any"], [50, "50%+"], [60, "60%+"], [70, "70%+"]];
const DAYS: Array<[number | null, string]> = [[null, "Any"], [7, "This week"], [14, "2 weeks"]];

function Segmented<T>({ label, options, value, onChange }: { label: string; options: Array<[T, string]>; value: T; onChange: (value: T) => void }) {
  return (
    <div className="flex flex-col gap-1" role="group" aria-label={label}>
      <span className="text-2xs font-semibold uppercase tracking-wide text-ink-faint">{label}</span>
      <div className="flex rounded-md border border-border bg-surface-alt p-0.5">
        {options.map(([option, text]) => (
          <button
            key={text}
            type="button"
            aria-pressed={option === value}
            onClick={() => onChange(option)}
            className={`whitespace-nowrap cursor-pointer rounded border-0 px-2 py-1 text-2xs font-semibold ${option === value ? "bg-surface text-primary shadow-sm" : "bg-transparent text-ink-muted hover:text-ink"}`}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

export function RadarFiltersBar({ filters, onChange, shown, total }: { filters: RadarFilters; onChange: (next: RadarFilters) => void; shown: number; total: number }) {
  const set = <K extends keyof RadarFilters>(key: K, value: RadarFilters[K]) => onChange({ ...filters, [key]: value });
  const active = activeFilterCount(filters);
  return (
    <section className="mb-3 rounded-lg border border-border bg-surface p-3 shadow-sm" aria-label="Radar filters">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink">
          <SlidersHorizontal size={14} /> Filters {active > 0 && <span className="rounded-full bg-primary-soft px-1.5 text-2xs text-primary">{active}</span>}
        </span>
        <span className="flex items-center gap-2 text-2xs text-ink-muted">
          Showing {shown} of {total} setups
          {active > 0 && (
            <button type="button" onClick={() => onChange({ ...DEFAULT_FILTERS, sort: filters.sort })} className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 font-semibold hover:text-primary">
              <X size={11} /> Clear
            </button>
          )}
        </span>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Segmented label="Verdict" options={VERDICTS} value={filters.minVerdict} onChange={(v) => set("minVerdict", v)} />
        <Segmented label="Market view" options={LEANS.map((lean) => [lean, lean === "ALL" ? "All" : LEAN_LABEL[lean]] as [Lean | "ALL", string])} value={filters.lean} onChange={(v) => set("lean", v)} />
        <Segmented label="Max loss per lot" options={MAX_LOSS} value={filters.maxLoss} onChange={(v) => set("maxLoss", v)} />
        <Segmented label="Chance of profit" options={CHANCE} value={filters.minChance} onChange={(v) => set("minChance", v)} />
        <Segmented label="Expiry" options={DAYS} value={filters.maxDays} onChange={(v) => set("maxDays", v)} />
        <label className="flex items-center gap-1.5 pb-1 text-2xs font-semibold text-ink-muted">
          <input type="checkbox" checked={filters.readyOnly} onChange={(e) => set("readyOnly", e.target.checked)} /> Ready only
        </label>
        <label className="flex items-center gap-1.5 pb-1 text-2xs font-semibold text-ink-muted" title="Hide setups that repeat a higher-ranked idea (same direction on the same market factor) - they win and lose together">
          <input type="checkbox" checked={filters.hideRepeats} onChange={(e) => set("hideRepeats", e.target.checked)} /> Hide repeats
        </label>
        <label className="ml-auto flex flex-col gap-1">
          <span className="text-2xs font-semibold uppercase tracking-wide text-ink-faint">Sort by</span>
          <select value={filters.sort} onChange={(e) => set("sort", e.target.value as SortKey)} className="rounded-md border border-border bg-surface px-2 py-1 text-2xs font-semibold text-ink" aria-label="Sort by">
            {(Object.keys(SORT_LABEL) as SortKey[]).map((key) => (
              <option key={key} value={key}>{SORT_LABEL[key]}</option>
            ))}
          </select>
        </label>
      </div>
    </section>
  );
}
