import { useCallback, useState } from "react";
import type { PriceScaleView } from "../../components/CandlestickChart";
import { INDICATORS, STUDY_PALETTE, defaultParams, indicatorFor, sanitizeParams, type IndicatorId, type StudyConfig } from "../../utils/indicators";

/**
 * The viewer's chart setup - added indicators with their inputs, price-scale mode and magnet - kept in this
 * browser like TradingView's saved layout, so the chart opens the way it was left on every symbol.
 */
export interface ChartLayout {
  studies: StudyConfig[];
  priceScale: PriceScaleView;
  magnet: boolean;
}

const STORAGE_KEY = "tradebuddy.chartLayout";
/** TradingView's free-plan ceiling on indicators per chart - also keeps a pile of panes from crushing the price pane. */
export const MAX_STUDIES = 10;
const EMPTY: ChartLayout = { studies: [], priceScale: "normal", magnet: false };

/** A saved layout read back defensively: unknown indicators dropped, inputs clamped, bad values defaulted. */
export function parseLayout(raw: string | null): ChartLayout {
  if (!raw) return EMPTY;
  try {
    const data = JSON.parse(raw) as Partial<ChartLayout>;
    const studies = (Array.isArray(data.studies) ? data.studies : []).flatMap((study): StudyConfig[] => {
      const definition = study && typeof study === "object" ? indicatorFor(String(study.id)) : undefined;
      if (!definition) return [];
      return [{ uid: String(study.uid || `${definition.id}-${Math.random().toString(36).slice(2, 8)}`), id: definition.id, params: sanitizeParams(definition, study.params ?? {}), color: typeof study.color === "string" ? study.color : STUDY_PALETTE[0], hidden: study.hidden === true }];
    });
    return {
      studies: studies.slice(0, MAX_STUDIES),
      priceScale: data.priceScale === "log" || data.priceScale === "percent" ? data.priceScale : "normal",
      magnet: data.magnet === true,
    };
  } catch {
    return EMPTY;
  }
}

function load(): ChartLayout {
  try {
    return parseLayout(localStorage.getItem(STORAGE_KEY));
  } catch {
    return EMPTY;
  }
}

function save(layout: ChartLayout): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
  } catch {
    /* Private mode / blocked storage - the layout just isn't remembered. */
  }
}

/** The next palette color not already worn by a study, so two EMAs never share one. */
export function nextColor(studies: StudyConfig[]): string {
  return STUDY_PALETTE.find((color) => !studies.some((study) => study.color === color)) ?? STUDY_PALETTE[studies.length % STUDY_PALETTE.length];
}

export function useChartLayout() {
  const [layout, setLayout] = useState<ChartLayout>(load);
  const update = useCallback((next: (prev: ChartLayout) => ChartLayout) => {
    setLayout((prev) => {
      const value = next(prev);
      save(value);
      return value;
    });
  }, []);

  return {
    layout,
    addStudy: (id: IndicatorId) =>
      update((prev) => {
        const definition = INDICATORS.find((item) => item.id === id);
        if (!definition || prev.studies.length >= MAX_STUDIES) return prev;
        const study: StudyConfig = { uid: `${id}-${Date.now().toString(36)}`, id, params: defaultParams(definition), color: nextColor(prev.studies) };
        return { ...prev, studies: [...prev.studies, study] };
      }),
    updateStudy: (uid: string, patch: Partial<Pick<StudyConfig, "params" | "color" | "hidden">>) =>
      update((prev) => ({ ...prev, studies: prev.studies.map((study) => (study.uid === uid ? { ...study, ...patch } : study)) })),
    removeStudy: (uid: string) => update((prev) => ({ ...prev, studies: prev.studies.filter((study) => study.uid !== uid) })),
    clearStudies: () => update((prev) => ({ ...prev, studies: [] })),
    setPriceScale: (priceScale: PriceScaleView) => update((prev) => ({ ...prev, priceScale })),
    setMagnet: (magnet: boolean) => update((prev) => ({ ...prev, magnet })),
  };
}
