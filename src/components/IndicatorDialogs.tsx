import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Dialog } from "./Dialog";
import { INDICATORS, STUDY_PALETTE, defaultParams, indicatorFor, sanitizeParams, type IndicatorGroup, type IndicatorId, type StudyConfig } from "../utils/indicators";
import { MAX_STUDIES } from "../features/chart/useChartLayout";

const GROUP_ORDER: IndicatorGroup[] = ["Moving averages", "Bands & channels", "Trend", "Momentum", "Volatility", "Volume"];

/**
 * TradingView's "Indicators" dialog: search, grouped list, click to add. It stays open so several can be added
 * in one go; each click adds another instance (two EMAs of different lengths is normal).
 */
export function IndicatorPicker({ studies, hasVolume, onAdd, onClose }: { studies: StudyConfig[]; hasVolume: boolean; onAdd: (id: IndicatorId) => void; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const groups = useMemo(
    () =>
      GROUP_ORDER.map((group) => ({
        group,
        items: INDICATORS.filter((item) => item.group === group && (needle === "" || `${item.label} ${item.short}`.toLowerCase().includes(needle))),
      })).filter((entry) => entry.items.length > 0),
    [needle]
  );
  const full = studies.length >= MAX_STUDIES;
  const count = (id: IndicatorId) => studies.filter((study) => study.id === id).length;

  return (
    <Dialog title="Indicators" subtitle={full ? `Limit reached - ${MAX_STUDIES} indicators per chart. Remove one to add another.` : `${studies.length} of ${MAX_STUDIES} on the chart`} onClose={onClose} width={460}>
      <label className="indicator-search">
        <Search size={15} />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" aria-label="Search indicators" />
      </label>
      <div className="indicator-list">
        {groups.map(({ group, items }) => (
          <section key={group}>
            <h4>{group}</h4>
            {items.map((item) => (
              <button key={item.id} type="button" className="indicator-item" onClick={() => onAdd(item.id)} disabled={full}>
                <span>{item.label}</span>
                <small>
                  {item.needsVolume && !hasVolume ? "needs volume - empty on indices" : item.overlay ? "on price" : "own pane"}
                  {count(item.id) > 0 ? ` · ${count(item.id)} added` : ""}
                </small>
              </button>
            ))}
          </section>
        ))}
        {groups.length === 0 && <p className="empty-state">No indicator matches "{query}".</p>}
      </div>
    </Dialog>
  );
}

/** A study's Inputs (and color, for single-line overlays), as TradingView's settings dialog. */
export function StudySettings({ study, onSave, onClose }: { study: StudyConfig; onSave: (patch: Pick<StudyConfig, "params" | "color">) => void; onClose: () => void }) {
  const definition = indicatorFor(study.id)!;
  const [params, setParams] = useState<Record<string, string>>(() => Object.fromEntries(definition.params.map((param) => [param.key, String(study.params[param.key] ?? param.default)])));
  const [color, setColor] = useState(study.color);
  const apply = () => {
    onSave({ params: sanitizeParams(definition, params), color });
    onClose();
  };

  return (
    <Dialog
      title={definition.label}
      onClose={onClose}
      width={380}
      footer={
        <>
          <button type="button" className="btn-secondary text-2xs" onClick={() => setParams(Object.fromEntries(Object.entries(defaultParams(definition)).map(([key, value]) => [key, String(value)])))}>
            Defaults
          </button>
          <button type="button" className="btn-secondary text-2xs" onClick={onClose}>Cancel</button>
          <button type="button" className="btn-primary px-4 py-1.5 text-xs" onClick={apply}>Ok</button>
        </>
      }
    >
      <form className="study-settings" onSubmit={(event) => { event.preventDefault(); apply(); }}>
        {definition.params.length === 0 && !definition.colorable && <p className="empty-state">This indicator has no inputs.</p>}
        {definition.params.map((param) => (
          <label key={param.key}>
            <span>{param.label}</span>
            <input type="number" min={param.min} max={param.max} step={param.step} value={params[param.key]} onChange={(event) => setParams((prev) => ({ ...prev, [param.key]: event.target.value }))} />
          </label>
        ))}
        {definition.colorable && (
          <div className="study-colors" role="radiogroup" aria-label="Line color">
            <span>Color</span>
            {STUDY_PALETTE.map((swatch) => (
              <button key={swatch} type="button" role="radio" aria-checked={color === swatch} aria-label={swatch} className={color === swatch ? "active" : ""} style={{ background: swatch }} onClick={() => setColor(swatch)} />
            ))}
          </div>
        )}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
