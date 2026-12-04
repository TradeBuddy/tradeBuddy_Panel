import { useState } from "react";
import { Columns3 } from "lucide-react";

export interface PickableColumn {
  id: string;
  label: string;
  /** Always shown - the row means nothing without it. */
  fixed?: boolean;
}

/**
 * The columns the viewer hid in one table, remembered in this browser under `storageKey`. Unknown or fixed ids from an
 * older save are dropped; any storage failure just shows every column.
 */
export function useHiddenColumns(storageKey: string, columns: PickableColumn[]) {
  const [hidden, setHidden] = useState<Set<string>>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      return new Set(Array.isArray(saved) ? saved.filter((id): id is string => columns.some((column) => column.id === id && !column.fixed)) : []);
    } catch {
      return new Set();
    }
  });
  const persist = (next: Set<string>) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify([...next]));
    } catch {
      /* not remembered - still applies on this page */
    }
    return next;
  };
  const toggle = (id: string) =>
    setHidden((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return persist(next);
    });
  const showAll = () => setHidden(persist(new Set()));
  return { columns, hidden, toggle, showAll, shows: (id: string) => !hidden.has(id) };
}

/** "Columns" menu: tick the columns the table shows; fixed ones aren't listed. */
export function ColumnPicker({ columns, hidden, toggle, showAll }: ReturnType<typeof useHiddenColumns>) {
  return (
    <details className="past-columns">
      <summary>
        <Columns3 size={13} /> Columns{hidden.size ? <small>{columns.length - hidden.size}/{columns.length}</small> : null}
      </summary>
      <div className="past-columns-menu" role="group" aria-label="Columns to show">
        {columns.filter((column) => !column.fixed).map((column) => (
          <label key={column.id}>
            <input type="checkbox" checked={!hidden.has(column.id)} onChange={() => toggle(column.id)} />
            {column.label}
          </label>
        ))}
        {hidden.size > 0 && <button type="button" className="past-columns-reset" onClick={showAll}>Show all columns</button>}
      </div>
    </details>
  );
}
