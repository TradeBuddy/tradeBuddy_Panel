import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Filter, X } from "lucide-react";
import type { Range, SortColumn, SortState } from "./columnFilters";

export interface ListOption<T extends string> {
  value: T;
  label: string;
  /** Rows with this value in the current table (before this column's own filter). */
  count: number;
}

type FilterSpec =
  | { kind: "list"; options: Array<ListOption<string>>; selected: string[]; onChange: (next: string[]) => void; searchable?: boolean }
  | { kind: "range"; value: Range; onChange: (next: Range) => void; unit?: string; step?: number; hint?: string };

/**
 * A table header: its label (click to sort, where the column sorts) and a filter icon that opens a compact dropdown -
 * a searchable checklist or a min / max range - with "Reset this column". The icon stays visible, filled when a
 * filter is on. Closes on Escape or a click outside.
 */
export function ColumnHeader({ title, sortColumn, sort, onSort, filter, active, onReset, className = "", extra }: {
  title: string;
  sortColumn?: SortColumn;
  sort: SortState;
  onSort: (next: SortState) => void;
  filter?: FilterSpec;
  active?: boolean;
  onReset?: () => void;
  className?: string;
  /** Extra controls inside the dropdown (e.g. market view under Strategy). */
  extra?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLTableCellElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => !ref.current?.contains(event.target as Node) && setOpen(false);
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const sorted = sortColumn && sort.column === sortColumn;
  const SortIcon = !sorted ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  const nextSort = (): SortState => (sorted ? (sort.dir === "desc" ? { column: sortColumn, dir: "asc" } : { column: "best", dir: "desc" }) : { column: sortColumn!, dir: sortColumn === "stock" || sortColumn === "strategy" || sortColumn === "expiry" ? "asc" : "desc" });

  return (
    <th ref={ref} className={`radar-th ${className}`} aria-sort={sorted ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      <span className="radar-th-inner">
        {sortColumn ? (
          <button type="button" className={`radar-th-sort${sorted ? " sorted" : ""}`} onClick={() => onSort(nextSort())} title={sorted ? (sort.dir === "desc" ? "Sorted high to low - click for low to high" : "Sorted low to high - click to go back to Best first") : `Sort by ${title}`}>
            {title}
            <SortIcon size={11} aria-hidden />
          </button>
        ) : (
          <span>{title}</span>
        )}
        {filter && (
          <button type="button" className={`radar-th-filter${active ? " active" : ""}`} onClick={() => setOpen((value) => !value)} aria-label={`Filter ${title}${active ? " (on)" : ""}`} aria-expanded={open} aria-haspopup="dialog">
            <Filter size={11} fill={active ? "currentColor" : "none"} />
          </button>
        )}
      </span>
      {open && filter && (
        <div className="radar-filter-pop" role="dialog" aria-label={`Filter ${title}`}>
          {filter.kind === "list" ? <ListFilter spec={filter} /> : <RangeFilter spec={filter} />}
          {extra}
          <div className="radar-filter-pop-foot">
            <button type="button" onClick={() => onReset?.()} disabled={!active}>Reset this column</button>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close filter"><X size={12} /> Close</button>
          </div>
        </div>
      )}
    </th>
  );
}

function ListFilter({ spec }: { spec: Extract<FilterSpec, { kind: "list" }> }) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const options = spec.options.filter((option) => needle === "" || option.label.toLowerCase().includes(needle) || option.value.toLowerCase().includes(needle));
  const toggle = (value: string) => spec.onChange(spec.selected.includes(value) ? spec.selected.filter((item) => item !== value) : [...spec.selected, value]);
  return (
    <>
      {spec.searchable && <input className="radar-filter-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" aria-label="Search options" autoFocus />}
      <ul className="radar-filter-list">
        {options.map((option) => (
          <li key={option.value}>
            <label>
              <input type="checkbox" checked={spec.selected.includes(option.value)} onChange={() => toggle(option.value)} />
              <span>{option.label}</span>
              <small>{option.count}</small>
            </label>
          </li>
        ))}
        {options.length === 0 && <li className="radar-filter-empty">Nothing to choose here.</li>}
      </ul>
    </>
  );
}

function RangeFilter({ spec }: { spec: Extract<FilterSpec, { kind: "range" }> }) {
  const parse = (text: string) => (text.trim() === "" || !Number.isFinite(Number(text)) ? null : Number(text));
  return (
    <div className="radar-filter-range">
      <label>
        <span>Min{spec.unit ? ` (${spec.unit})` : ""}</span>
        <input type="number" step={spec.step ?? 1} defaultValue={spec.value.min ?? ""} onChange={(event) => spec.onChange({ ...spec.value, min: parse(event.target.value) })} />
      </label>
      <label>
        <span>Max{spec.unit ? ` (${spec.unit})` : ""}</span>
        <input type="number" step={spec.step ?? 1} defaultValue={spec.value.max ?? ""} onChange={(event) => spec.onChange({ ...spec.value, max: parse(event.target.value) })} />
      </label>
      <p>{spec.hint ?? "Rows without this value are hidden while a range is set."}</p>
    </div>
  );
}
