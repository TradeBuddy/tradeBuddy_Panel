import { useCallback, useMemo } from "react";
import { useAppSelector } from "../../app/hooks";
import { useGetRadarSelectionQuery, useSaveRadarSelectionMutation } from "../../api/radarApi";
import type { RadarSelectionDto } from "../../api/types";

/** Until the saved selection loads (or if it can't): every stock. Stable, so effects keyed on it don't re-run. */
const DEFAULT_SELECTION: RadarSelectionDto = { mode: "ALL", instrumentKeys: [], symbols: [], updatedAt: null };

/**
 * The viewer's own radar stock selection (stored per user on the server, so it follows them across devices and
 * logins). `symbols` is null for ALL - every stock - and a set otherwise; an empty CUSTOM set shows nothing.
 * Only the selection is fetched - it already carries the symbols; the full tracked-stock list is loaded by the
 * Configurations picker alone.
 */
export function useRadarSelection() {
  const isAuthenticated = useAppSelector((state) => state.auth?.isAuthenticated);
  const { data: selection, isLoading, isError } = useGetRadarSelectionQuery(undefined, { skip: !isAuthenticated });
  const [save, saveState] = useSaveRadarSelectionMutation();

  const symbols = useMemo(() => (!selection || selection.mode === "ALL" ? null : new Set(selection.symbols)), [selection]);
  const inSelection = useCallback((symbol: string) => symbols === null || symbols.has(symbol), [symbols]);
  return {
    selection: selection ?? DEFAULT_SELECTION,
    symbols,
    inSelection,
    isLoading,
    isError,
    save: (next: Pick<RadarSelectionDto, "mode" | "instrumentKeys">) => save(next).unwrap(),
    saving: saveState.isLoading,
    saveError: saveState.isError,
  };
}
