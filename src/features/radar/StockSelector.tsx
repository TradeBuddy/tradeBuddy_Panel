import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ListChecks, Search, Settings2, X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useAppSelector } from "../../app/hooks";
import { useGetRadarUniverseQuery } from "../../api/radarApi";
import type { RadarSelectionDto, RadarUniverseItemDto } from "../../api/types";
import { useRadarSelection } from "./useRadarSelection";

export const RADAR_STOCKS_ANCHOR = "radar-stocks";
export const RADAR_STOCKS_PATH = `/preferences#${RADAR_STOCKS_ANCHOR}`;

type Mode = RadarSelectionDto["mode"];
type Tab = "ALL" | "PICKED" | "INDEX" | "STOCK";

/** A search box that only filters after typing pauses - the list can be a few hundred stocks. */
function useDebounced<T>(value: T, ms = 200): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

const sameKeys = (a: Set<string>, b: string[]) => a.size === b.length && b.every((key) => a.has(key));

/**
 * Configurations: which stocks the Radar shows. Two clear choices - every tracked stock (new ones join
 * automatically) or only the ones you pick - and, for the second, a searchable grid with tabs for picked / indices /
 * stocks. Nothing changes until "Save stock selection"; it's stored on your account, so it follows you everywhere.
 * The tracked-stock list is fetched only here (the Radar itself never needs it).
 */
export function RadarStocksSettings() {
  const isAuthenticated = useAppSelector((state) => state.auth?.isAuthenticated);
  const { selection, isLoading: selectionLoading, isError: selectionError, save, saving } = useRadarSelection();
  const { data: universe = [], isLoading: universeLoading, isError: universeError, refetch } = useGetRadarUniverseQuery(undefined, { skip: !isAuthenticated });
  const loading = selectionLoading || universeLoading;

  const [mode, setMode] = useState<Mode>(selection.mode);
  const [picked, setPicked] = useState<Set<string>>(() => new Set(selection.instrumentKeys));
  const [tab, setTab] = useState<Tab>("ALL");
  // What the Picked tab lists - taken when it opens, so unticking there doesn't make rows vanish mid-click.
  const [pickedView, setPickedView] = useState<Set<string>>(() => new Set());
  const openTab = (next: Tab) => {
    setTab(next);
    if (next === "PICKED") setPickedView(new Set(picked));
  };
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"idle" | "saved" | "failed">("idle");
  const needle = useDebounced(query.trim().toLowerCase());

  // Follow the saved selection whenever it (re)loads or another device changes it.
  useEffect(() => {
    setMode(selection.mode);
    setPicked(new Set(selection.instrumentKeys));
  }, [selection.mode, selection.instrumentKeys]);

  // Arriving from the Radar's "Change" link lands on this section.
  const { hash } = useLocation();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (hash === `#${RADAR_STOCKS_ANCHOR}`) ref.current?.scrollIntoView?.({ block: "start" });
  }, [hash]);

  const counts = useMemo(() => ({
    INDEX: universe.filter((item) => item.kind === "INDEX").length,
    STOCK: universe.filter((item) => item.kind === "STOCK").length,
  }), [universe]);
  // Picked ones the server no longer tracks still count as picked, so they're saved back untouched.
  const shown = useMemo(
    () =>
      universe.filter((item) =>
        (tab === "ALL" || (tab === "PICKED" ? pickedView.has(item.instrumentKey) : item.kind === tab)) &&
        (needle === "" || item.symbol.toLowerCase().includes(needle) || item.name.toLowerCase().includes(needle))
      ),
    [universe, tab, needle, pickedView]
  );

  const dirty = mode !== selection.mode || (mode === "CUSTOM" && !sameKeys(picked, selection.instrumentKeys));
  const emptyPick = mode === "CUSTOM" && picked.size === 0;
  const allShownPicked = shown.length > 0 && shown.every((item) => picked.has(item.instrumentKey));
  const edit = (apply: () => void) => {
    apply();
    setStatus("idle");
  };
  const toggle = (key: string) =>
    edit(() =>
      setPicked((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      })
    );
  const setShown = (on: boolean) =>
    edit(() =>
      setPicked((prev) => {
        const next = new Set(prev);
        for (const item of shown) {
          if (on) next.add(item.instrumentKey);
          else next.delete(item.instrumentKey);
        }
        return next;
      })
    );
  const discard = () => edit(() => {
    setMode(selection.mode);
    setPicked(new Set(selection.instrumentKeys));
  });
  const submit = () =>
    save(mode === "ALL" ? { mode: "ALL", instrumentKeys: [] } : { mode: "CUSTOM", instrumentKeys: [...picked] })
      .then(() => setStatus("saved"))
      .catch(() => setStatus("failed"));

  const tabs: Array<{ value: Tab; label: string; count: number }> = [
    { value: "ALL", label: "All", count: universe.length },
    { value: "PICKED", label: "Picked", count: picked.size },
    { value: "INDEX", label: "Indices", count: counts.INDEX },
    { value: "STOCK", label: "Stocks", count: counts.STOCK },
  ];

  return (
    <div ref={ref} id={RADAR_STOCKS_ANCHOR} className="flex flex-col gap-3.5">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Which stocks the Radar shows">
        <button
          type="button"
          role="radio"
          aria-checked={mode === "ALL"}
          disabled={loading}
          onClick={() => edit(() => setMode("ALL"))}
          className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-left transition-all ${
            mode === "ALL"
              ? "border-blue-500 bg-blue-50/80 shadow-sm dark:border-blue-400/70 dark:bg-blue-500/10"
              : "border-slate-200 bg-slate-50/70 hover:border-slate-300 dark:border-[#272c38] dark:bg-[#12151c] dark:hover:border-[#363d4d]"
          }`}
        >
          <span
            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
              mode === "ALL"
                ? "border-blue-600 bg-blue-600 text-white dark:border-blue-400 dark:bg-blue-400 dark:text-slate-950"
                : "border-slate-300 dark:border-slate-600"
            }`}
            aria-hidden
          >
            {mode === "ALL" && <Check size={10} />}
          </span>
          <span className="min-w-0">
            <strong className="block text-xs font-bold text-slate-900 dark:text-white">
              All tracked stocks{universe.length ? ` (${universe.length})` : ""}
            </strong>
            <small className="mt-0.5 block text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              Every stock and index the Radar scans. New ones join automatically.
            </small>
          </span>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={mode === "CUSTOM"}
          disabled={loading}
          onClick={() => edit(() => setMode("CUSTOM"))}
          className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-left transition-all ${
            mode === "CUSTOM"
              ? "border-blue-500 bg-blue-50/80 shadow-sm dark:border-blue-400/70 dark:bg-blue-500/10"
              : "border-slate-200 bg-slate-50/70 hover:border-slate-300 dark:border-[#272c38] dark:bg-[#12151c] dark:hover:border-[#363d4d]"
          }`}
        >
          <span
            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
              mode === "CUSTOM"
                ? "border-blue-600 bg-blue-600 text-white dark:border-blue-400 dark:bg-blue-400 dark:text-slate-950"
                : "border-slate-300 dark:border-slate-600"
            }`}
            aria-hidden
          >
            {mode === "CUSTOM" && <Check size={10} />}
          </span>
          <span className="min-w-0">
            <strong className="block text-xs font-bold text-slate-900 dark:text-white">
              Only stocks I pick{mode === "CUSTOM" ? ` (${picked.size})` : ""}
            </strong>
            <small className="mt-0.5 block text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              Current and past opportunities show just these.
            </small>
          </span>
        </button>
      </div>

      {universeError && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300" role="alert">
          Couldn't load the tracked stocks.{" "}
          <button type="button" className="cursor-pointer font-semibold underline" onClick={() => void refetch()}>
            Try again
          </button>
        </p>
      )}

      {mode === "CUSTOM" && !universeError && (
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200/90 bg-slate-50/75 p-3.5 dark:border-[#272c38]/90 dark:bg-[#12151c]">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <label className="relative flex min-w-[210px] flex-1 items-center">
              <Search size={13} className="pointer-events-none absolute left-3 text-slate-400 dark:text-slate-500" aria-hidden />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search symbol or company"
                aria-label="Search stocks"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-8 text-xs text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-blue-500 dark:border-[#272c38] dark:bg-[#171b24] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500/60"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2 cursor-pointer text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200"
                >
                  <X size={13} />
                </button>
              )}
            </label>

            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 dark:border-[#272c38] dark:bg-[#171b24]" role="tablist" aria-label="Show">
              {tabs.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.value}
                  onClick={() => openTab(item.value)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    tab === item.value
                      ? "bg-blue-600 text-white dark:bg-blue-500/20 dark:text-blue-400"
                      : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  {item.label} <small className="ml-0.5 text-[10px] opacity-75">{item.count}</small>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShown(true)}
                disabled={allShownPicked || shown.length === 0}
                className="cursor-pointer font-semibold text-blue-600 hover:underline disabled:cursor-not-allowed disabled:opacity-40 dark:text-blue-400"
              >
                Select {needle || tab !== "ALL" ? "shown" : "all"}
              </button>
              <button
                type="button"
                onClick={() => setShown(false)}
                disabled={!shown.some((item) => picked.has(item.instrumentKey))}
                className="cursor-pointer font-semibold text-slate-500 hover:text-slate-800 hover:underline disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-400 dark:hover:text-slate-200"
              >
                Clear {needle || tab !== "ALL" ? "shown" : "all"}
              </button>
            </div>
            <span className="tabular-nums text-slate-400 dark:text-slate-500">{picked.size} selected</span>
          </div>

          <ul
            className="m-0 grid max-h-[290px] list-none grid-cols-2 gap-1.5 overflow-y-auto p-0 pr-1 sm:grid-cols-3 lg:grid-cols-4 [scrollbar-width:thin]"
            aria-label="Stocks"
          >
            {loading &&
              Array.from({ length: 8 }, (_, i) => (
                <li
                  key={`sk${i}`}
                  className="h-12 animate-pulse rounded-lg border border-slate-200 bg-white dark:border-[#272c38] dark:bg-[#171b24]"
                  aria-hidden
                />
              ))}
            {!loading &&
              shown.map((item: RadarUniverseItemDto) => {
                const on = picked.has(item.instrumentKey);
                return (
                  <li key={item.instrumentKey}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(item.instrumentKey)}
                      title={item.name}
                      className={`flex w-full cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-all ${
                        on
                          ? "border-blue-500/70 bg-blue-50/90 dark:border-blue-400/60 dark:bg-blue-500/10"
                          : "border-slate-200 bg-white hover:border-slate-300 dark:border-[#272c38]/90 dark:bg-[#171b24] dark:hover:border-[#363d4d]"
                      }`}
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          on
                            ? "border-blue-600 bg-blue-600 text-white dark:border-blue-400 dark:bg-blue-400 dark:text-slate-950"
                            : "border-slate-300 dark:border-[#363d4d]"
                        }`}
                        aria-hidden
                      >
                        {on && <Check size={10} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <strong className="block truncate text-[11px] font-bold text-slate-900 dark:text-slate-100">{item.symbol}</strong>
                        <small className="block truncate text-[10px] text-slate-500 dark:text-slate-400">
                          {item.kind === "INDEX" ? "Index" : item.name}
                        </small>
                      </span>
                    </button>
                  </li>
                );
              })}
            {!loading && shown.length === 0 && (
              <li className="col-span-full py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {tab === "PICKED" && !needle ? "Nothing picked yet - tick stocks under All." : `No tracked stock matches "${query.trim()}".`}
              </li>
            )}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-3 dark:border-[#272c38]/80">
        <span className="text-xs" role="status">
          {status === "saved" && !dirty ? (
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">Stock selection saved - the Radar updates right away.</span>
          ) : status === "failed" ? (
            <span className="font-semibold text-rose-600 dark:text-rose-400">Couldn't save your stock selection - try again.</span>
          ) : selectionError ? (
            <span className="text-amber-600 dark:text-amber-400">Couldn't load your saved selection - showing all stocks.</span>
          ) : emptyPick ? (
            <span className="text-amber-600 dark:text-amber-400">Pick at least one stock, or choose All tracked stocks.</span>
          ) : dirty ? (
            <span className="text-slate-600 dark:text-slate-300">Unsaved changes.</span>
          ) : (
            <span className="text-slate-500 dark:text-slate-400">
              {selection.mode === "ALL"
                ? "Your Radar shows every tracked stock."
                : `Your Radar shows ${selection.instrumentKeys.length} picked stock${selection.instrumentKeys.length === 1 ? "" : "s"}.`}
            </span>
          )}
        </span>
        <span className="flex items-center gap-2">
          {dirty && (
            <button
              type="button"
              onClick={discard}
              disabled={saving}
              className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-300 dark:hover:border-slate-600"
            >
              Discard
            </button>
          )}
          <button
            type="button"
            onClick={submit}
            disabled={!dirty || emptyPick || saving || loading}
            className="cursor-pointer rounded-lg border border-blue-600 bg-blue-600 px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 dark:border-blue-500/45 dark:bg-blue-500/15 dark:text-blue-400 dark:hover:bg-blue-500/25 dark:disabled:border-[#272c38] dark:disabled:bg-[#12151c] dark:disabled:text-slate-600"
          >
            {saving ? "Saving…" : "Save stock selection"}
          </button>
        </span>
      </div>
    </div>
  );
}

/**
 * The Radar's one-line scope: what it's showing and a link to change it in Configurations. Uses the symbols the
 * selection already carries - no stock-list request.
 */
export function RadarScopeSummary({ selection, loading }: { selection: RadarSelectionDto; loading: boolean }) {
  const all = selection.mode === "ALL";
  const symbols = [...selection.symbols].sort();
  const preview = symbols.slice(0, 6);
  return (
    <section className="radar-scope" aria-label="Stocks on your Radar">
      <ListChecks size={14} aria-hidden />
      <span className="radar-scope-text">
        {loading ? "Loading your stock selection…"
          : all ? <><strong>All tracked stocks</strong></>
          : symbols.length === 0 ? <strong className="text-warn">No stocks selected</strong>
          : <><strong>{symbols.length} selected stock{symbols.length === 1 ? "" : "s"}</strong><span className="radar-scope-list">{preview.join(", ")}{symbols.length > preview.length ? ` +${symbols.length - preview.length} more` : ""}</span></>}
      </span>
      <Link to={RADAR_STOCKS_PATH} className="radar-scope-link">
        <Settings2 size={13} aria-hidden /> Change in Preferences
      </Link>
    </section>
  );
}
