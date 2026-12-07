import { useEffect, useMemo, useState } from "react";
import { Check, Search, X } from "lucide-react";
import type { RadarUniverseItemDto } from "../../api/types";

export type StockMode = "ALL" | "CUSTOM";

/** How many matches the list shows at once - the universe can be a few hundred stocks. */
const LIST_LIMIT = 36;

interface StockPickerProps {
  dark: boolean;
  mode: StockMode;
  onModeChange: (mode: StockMode) => void;
  /** Picked stock instrument keys (indices are chosen with the market chips, not here). */
  picked: Set<string>;
  onToggle: (instrumentKey: string) => void;
  onClear: () => void;
  /** Tracked stocks (kind STOCK only). */
  stocks: RadarUniverseItemDto[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
}

function useDebounced<T>(value: T, ms = 150): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

/**
 * Onboarding: when "Stocks" is one of the markets, choose every tracked stock or only specific ones (TCS, INFY…).
 * Saved with the rest of the preferences as the user's radar stock selection - the same one Preferences edits.
 */
export function StockPicker({ dark, mode, onModeChange, picked, onToggle, onClear, stocks, loading, error, onRetry }: StockPickerProps) {
  const [query, setQuery] = useState("");
  const needle = useDebounced(query.trim().toLowerCase());
  const unavailable = !loading && !error && stocks.length === 0;

  const matches = useMemo(
    () => (needle ? stocks.filter((item) => item.symbol.toLowerCase().includes(needle) || item.name.toLowerCase().includes(needle)) : stocks),
    [stocks, needle]
  );
  const shown = matches.slice(0, LIST_LIMIT);
  const pickedItems = useMemo(() => stocks.filter((item) => picked.has(item.instrumentKey)), [stocks, picked]);

  const muted = dark ? "text-slate-400" : "text-slate-500";
  const strong = dark ? "text-white" : "text-slate-950";

  const choice = (value: StockMode, title: string, desc: string, disabled = false) => {
    const active = mode === value;
    return (
      <button
        type="button"
        role="radio"
        aria-checked={active}
        disabled={disabled}
        onClick={() => onModeChange(value)}
        className={`flex cursor-pointer items-start gap-2.5 rounded-xl border border-solid p-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
          active
            ? dark
              ? "border-[#2962ff] bg-blue-500/10 ring-1 ring-[#2962ff]/40"
              : "border-[#2962ff] bg-blue-50/70 ring-1 ring-[#2962ff]/20"
            : dark
              ? "border-[#272c38] bg-[#171b24] hover:border-[#3a4357]"
              : "border-slate-200 bg-white hover:border-slate-300"
        }`}
      >
        <span
          aria-hidden
          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-solid ${
            active ? "border-[#2962ff] bg-[#2962ff] text-white" : dark ? "border-slate-600" : "border-slate-300"
          }`}
        >
          {active && <Check size={10} strokeWidth={3} />}
        </span>
        <span className="min-w-0">
          <strong className={`block text-[13px] font-extrabold ${strong}`}>{title}</strong>
          <small className={`mt-0.5 block text-[11.5px] leading-snug ${muted}`}>{desc}</small>
        </span>
      </button>
    );
  };

  return (
    <div className={`mt-3 rounded-xl border border-solid p-3 ${dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-slate-50/70"}`}>
      <div role="radiogroup" aria-label="Which stocks to scan" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {choice("ALL", `All stocks${stocks.length ? ` (${stocks.length})` : ""}`, "Every tracked stock. New ones join automatically.")}
        {choice(
          "CUSTOM",
          `Choose stocks${mode === "CUSTOM" && picked.size ? ` (${picked.size})` : ""}`,
          unavailable ? "Available once the stock list has loaded." : "Only the stocks you pick, e.g. TCS or Reliance.",
          unavailable
        )}
      </div>

      {error && (
        <p role="alert" className={`m-0 mt-3 text-xs font-semibold ${dark ? "text-rose-300" : "text-rose-700"}`}>
          Couldn&apos;t load the stock list.{" "}
          <button type="button" onClick={onRetry} className="cursor-pointer border-0 bg-transparent p-0 font-bold underline text-inherit">
            Try again
          </button>
        </p>
      )}

      {unavailable && (
        <p className={`m-0 mt-3 text-[11.5px] ${muted}`}>
          The stock list isn&apos;t available yet. Keep &ldquo;All stocks&rdquo; for now - you can pick specific stocks later in Preferences.
        </p>
      )}

      {mode === "CUSTOM" && !unavailable && !error && (
        <div className="mt-3 flex flex-col gap-2.5">
          {/* Picked */}
          <div className="flex flex-wrap items-center gap-1.5" aria-label="Picked stocks">
            {pickedItems.length === 0 ? (
              <span className={`text-[11.5px] font-semibold ${dark ? "text-amber-300" : "text-amber-700"}`}>Pick at least one stock below.</span>
            ) : (
              <>
                {pickedItems.map((item) => (
                  <button
                    key={item.instrumentKey}
                    type="button"
                    onClick={() => onToggle(item.instrumentKey)}
                    aria-label={`Remove ${item.symbol}`}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border-0 bg-[#2962ff] py-1 pl-2.5 pr-1.5 text-[11.5px] font-bold text-white"
                  >
                    {item.symbol}
                    <X size={12} aria-hidden />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={onClear}
                  className={`cursor-pointer border-0 bg-transparent px-1 text-[11.5px] font-semibold underline ${muted}`}
                >
                  Clear
                </button>
              </>
            )}
          </div>

          {/* Search */}
          <label className="relative block">
            <Search size={14} className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 ${muted}`} aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={`Search ${stocks.length || ""} stocks - e.g. TCS, Infosys`}
              aria-label="Search stocks"
              className={`h-9 w-full rounded-lg border border-solid pl-8 pr-3 text-xs outline-none transition focus:border-[#2962ff] focus:ring-2 focus:ring-[#2962ff]/20 ${
                dark ? "border-[#2b3140] bg-[#0f1218] text-white placeholder:text-slate-500" : "border-slate-300 bg-white text-slate-950 placeholder:text-slate-400"
              }`}
            />
          </label>

          {/* Results */}
          {loading ? (
            <p className={`m-0 py-3 text-center text-xs ${muted}`}>Loading stocks…</p>
          ) : shown.length === 0 ? (
            <p className={`m-0 py-3 text-center text-xs ${muted}`}>No stock matches &ldquo;{query}&rdquo;.</p>
          ) : (
            <ul className="m-0 grid max-h-[208px] list-none grid-cols-2 gap-1.5 overflow-y-auto p-0 sm:grid-cols-3 md:grid-cols-4">
              {shown.map((item) => {
                const on = picked.has(item.instrumentKey);
                return (
                  <li key={item.instrumentKey}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => onToggle(item.instrumentKey)}
                      title={item.name}
                      className={`flex w-full cursor-pointer items-center gap-2 rounded-lg border border-solid px-2.5 py-1.5 text-left transition ${
                        on
                          ? dark
                            ? "border-[#2962ff] bg-blue-500/10"
                            : "border-[#2962ff] bg-blue-50"
                          : dark
                            ? "border-[#272c38] bg-[#171b24] hover:border-[#3a4357]"
                            : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <span
                        aria-hidden
                        className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border border-solid ${
                          on ? "border-[#2962ff] bg-[#2962ff] text-white" : dark ? "border-slate-600" : "border-slate-300"
                        }`}
                      >
                        {on && <Check size={9} strokeWidth={3.5} />}
                      </span>
                      <span className="min-w-0">
                        <span className={`block truncate text-xs font-bold ${strong}`}>{item.symbol}</span>
                        <span className={`block truncate text-[10.5px] ${muted}`}>{item.name}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {matches.length > shown.length && (
            <p className={`m-0 text-[11px] ${muted}`}>
              Showing {shown.length} of {matches.length} - type to narrow it down.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
