import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  BarChart2,
  Camera,
  Clock,
  Columns2,
  Compass,
  Layers,
  LayoutPanelLeft,
  Magnet,
  Maximize2,
  Minimize2,
  Monitor,
  Pause,
  Play,
  Rewind,
  RotateCcw,
  StepBack,
  StepForward,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { useGetCandlesQuery } from "../api/candleApi";
import { useGetMarketDataQuery } from "../api/marketApi";
import { useGetPreferencesQuery } from "../api/opportunityApi";
import type { MarketSnapshotDto } from "../api/types";
import { CandlestickChart, type ChartHandle, type ChartStudy, type StudyAction } from "../components/CandlestickChart";
import { Dialog } from "../components/Dialog";
import { IndicatorPicker, StudySettings } from "../components/IndicatorDialogs";
import { OiChainButton } from "../components/OiChainButton";
import { OptionChainPanel } from "../components/OptionChainPanel";
import { PriceChart } from "../components/PriceChart";
import { StrategySuggestion } from "../components/StrategySuggestion";
import { TraderRecommendation } from "../components/TraderRecommendation";
import { DrawingToolbar, TOOL_SHORTCUTS } from "../components/drawings/DrawingToolbar";
import type { Drawing, DrawingTool } from "../components/drawings/geometry";
import { useChartLayout } from "../features/chart/useChartLayout";
import { useDrawings } from "../features/chart/useDrawings";
import { useMergedTick } from "../features/market/useMergedTick";
import { useTickHistory } from "../features/market/useTickHistory";
import { useAppTheme } from "../features/theme/ThemeProvider";
import { withLiveBar } from "../utils/candles";
import { CHART_TYPES, CHART_TYPE_GROUPS, isTimeBased, type ChartType } from "../utils/chartTypes";
import { indicatorFor, studyTitle } from "../utils/indicators";
import { computeChange } from "../utils/priceChange";
import { STRATEGIES, STRATEGY_GROUPS, type StrategyId } from "../utils/strategies";
import { DEFAULT_TIMEFRAME, TIMEFRAMES, timeframeFor } from "../utils/timeframes";
import { traderProfileFor } from "../utils/traderProfiles";

const CHART_TYPE_STORAGE_KEY = "tradebuddy.chartType";

function loadChartType(): ChartType {
  try {
    const saved = localStorage.getItem(CHART_TYPE_STORAGE_KEY);
    return CHART_TYPES.includes(saved as ChartType) ? (saved as ChartType) : "candles";
  } catch {
    return "candles";
  }
}

function saveChartType(type: ChartType): void {
  try {
    localStorage.setItem(CHART_TYPE_STORAGE_KEY, type);
  } catch {
    /* Private mode / blocked storage */
  }
}

function fmt2(value: number): string {
  return value.toFixed(2);
}

function fmt4(value: number): string {
  return value.toFixed(4);
}

function fmtInt(value: number): string {
  return value.toLocaleString("en-IN");
}

const STAT_FIELDS: Array<{
  key: keyof MarketSnapshotDto;
  label: string;
  format: (value: number) => string;
}> = [
  { key: "dayOpen", label: "Open", format: fmt2 },
  { key: "dayHigh", label: "High", format: fmt2 },
  { key: "dayLow", label: "Low", format: fmt2 },
  { key: "prevClose", label: "Prev. Close", format: fmt2 },
  { key: "bid", label: "Bid", format: fmt2 },
  { key: "bidQty", label: "Bid Qty", format: fmtInt },
  { key: "ask", label: "Ask", format: fmt2 },
  { key: "askQty", label: "Ask Qty", format: fmtInt },
  { key: "volume", label: "Volume", format: fmtInt },
  { key: "underlyingPrice", label: "Underlying Price", format: fmt2 },
  { key: "oi", label: "Open Interest", format: fmtInt },
  { key: "changeInOi", label: "Change in OI", format: fmtInt },
  { key: "iv", label: "IV", format: fmt4 },
  { key: "delta", label: "Delta", format: fmt4 },
  { key: "gamma", label: "Gamma", format: fmt4 },
  { key: "theta", label: "Theta", format: fmt4 },
  { key: "vega", label: "Vega", format: fmt4 },
  { key: "rho", label: "Rho", format: fmt4 },
];

type DeskMode = "COPILOT_SPLIT" | "CHAIN_SPLIT" | "WIDE_CHART";
type InspectorTab = "SETUP" | "STATS";

/** Proportional edge-to-edge SVG intraday range bar. */
function DayRangeGauge({
  low,
  high,
  ltp,
  prevClose,
  dark,
}: {
  low: number;
  high: number;
  ltp: number;
  prevClose: number | null;
  dark: boolean;
}) {
  if (!(high > low)) return null;
  const span = high - low;
  const ltpPct = Math.min(98, Math.max(2, ((ltp - low) / span) * 100));
  const prevPct = prevClose !== null && prevClose >= low && prevClose <= high ? ((prevClose - low) / span) * 100 : null;
  const isUp = prevClose !== null ? ltp >= prevClose : true;

  return (
    <div
      className={`rounded-2xl border p-3.5 ${
        dark ? "border-[#272c38]/90 bg-[#090d16]" : "border-slate-200/90 bg-slate-50/75"
      }`}
    >
      <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
        <span className={dark ? "text-slate-400" : "text-slate-500"}>Intraday Range</span>
        <span className={dark ? "text-slate-300" : "text-slate-700"}>{Math.round(ltpPct)}% of day band</span>
      </div>
      <svg viewBox="0 0 320 20" className="block h-auto w-full" aria-hidden>
        <rect x="0" y="8" width="320" height="4" rx="2" fill={dark ? "#1e293b" : "#e2e8f0"} />
        <rect
          x="0"
          y="8"
          width={(ltpPct / 100) * 320}
          height="4"
          rx="2"
          fill={isUp ? (dark ? "#10b981" : "#059669") : dark ? "#ef4444" : "#e11d48"}
        />
        {prevPct !== null && (
          <line
            x1={(prevPct / 100) * 320}
            y1="3"
            x2={(prevPct / 100) * 320}
            y2="17"
            stroke={dark ? "#94a3b8" : "#64748b"}
            strokeWidth="1.6"
            strokeDasharray="2 2"
          />
        )}
        <circle
          cx={(ltpPct / 100) * 320}
          cy="10"
          r="5"
          fill={isUp ? "#10b981" : "#ef4444"}
          stroke={dark ? "#090d16" : "#ffffff"}
          strokeWidth="2"
        />
      </svg>
      <div className="mt-1 flex items-center justify-between text-[11px] font-semibold tabular-nums">
        <span className={dark ? "text-rose-400" : "text-rose-600"}>L {fmt2(low)}</span>
        <span className={dark ? "text-slate-200" : "text-slate-800"}>Spot {fmt2(ltp)}</span>
        <span className={dark ? "text-emerald-400" : "text-emerald-600"}>H {fmt2(high)}</span>
      </div>
    </div>
  );
}

export function InstrumentDetailPage() {
  const { dark } = useAppTheme();
  const { symbol = "" } = useParams<{ symbol: string }>();
  const { data: snapshot, isLoading, error } = useGetMarketDataQuery(symbol);
  const { merged, isLive } = useMergedTick(snapshot);

  const history = useTickHistory(merged?.instrumentKey, merged?.ltp);

  const { data: preferences } = useGetPreferencesQuery();
  const profile = traderProfileFor(preferences?.traderType);
  const [chosenInterval, setChosenInterval] = useState<string | null>(null);
  const timeframe = timeframeFor(chosenInterval) ?? timeframeFor(profile?.interval) ?? DEFAULT_TIMEFRAME;
  const [candlePollingInterval, setCandlePollingInterval] = useState(0);
  const { currentData: candles } = useGetCandlesQuery(
    { instrumentKey: merged?.instrumentKey ?? "", interval: timeframe.interval, days: timeframe.days },
    { skip: !merged, skipPollingIfUnfocused: true, pollingInterval: candlePollingInterval }
  );

  useEffect(() => {
    if (!merged) {
      setCandlePollingInterval(0);
    } else if (candles && candles.length >= 2) {
      setCandlePollingInterval(20000);
    } else {
      setCandlePollingInterval(5000);
    }
  }, [merged, candles, timeframe]);

  const hasCandles = (candles?.length ?? 0) >= 2;

  const [strategyId, setStrategyId] = useState<StrategyId | "none">("none");
  const [chartType, setChartType] = useState<ChartType>(loadChartType);
  const [deskMode, setDeskMode] = useState<DeskMode>("COPILOT_SPLIT");
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("SETUP");
  const ltp = merged?.ltp;
  const live = useMemo(() => withLiveBar(candles ?? [], ltp, timeframe.intervalMs), [candles, ltp, timeframe.intervalMs]);

  const [replay, setReplay] = useState<{ phase: "select" } | { phase: "run"; index: number; playing: boolean; speed: 1 | 3 | 10 } | null>(null);
  const totalBars = candles?.length ?? 0;
  const shown = useMemo(() => (replay?.phase === "run" ? (candles ?? []).slice(0, replay.index + 1) : live.candles), [replay, candles, live.candles]);
  useEffect(() => setReplay(null), [symbol, timeframe.interval]);
  useEffect(() => {
    if (replay?.phase !== "run" || !replay.playing) return;
    const timer = setInterval(
      () => setReplay((r) => (r?.phase !== "run" ? r : r.index >= totalBars - 1 ? { ...r, playing: false } : { ...r, index: r.index + 1 })),
      1000 / replay.speed
    );
    return () => clearInterval(timer);
  }, [replay, totalBars]);
  const stepReplay = (delta: number) =>
    setReplay((r) => (r?.phase === "run" ? { ...r, playing: false, index: Math.min(totalBars - 1, Math.max(1, r.index + delta)) } : r));

  const strategy = STRATEGIES.find((s) => s.id === strategyId) ?? null;
  const strategyResult = useMemo(() => strategy?.run(shown) ?? null, [strategy, shown]);
  const lastSyncedCandle = candles?.[candles.length - 1];

  const { layout, addStudy, updateStudy, removeStudy, setPriceScale, setMagnet } = useChartLayout();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [settingsFor, setSettingsFor] = useState<string | null>(null);
  const [strategyHidden, setStrategyHidden] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const chartRef = useRef<ChartHandle>(null);
  const hasVolume = (candles ?? []).some((candle) => (candle.volume ?? 0) > 0);
  const studies = useMemo<ChartStudy[]>(
    () =>
      layout.studies.flatMap((config): ChartStudy[] => {
        const definition = indicatorFor(config.id);
        if (!definition) return [];
        if (definition.needsVolume && !hasVolume) {
          return [{ key: config.uid, title: studyTitle(config), overlay: true, lines: [], levels: [], hidden: config.hidden, note: `needs traded volume - ${symbol} has none` }];
        }
        const output = definition.compute(shown, config.params, config.color);
        return [{ key: config.uid, title: studyTitle(config), overlay: definition.overlay, lines: output.lines, levels: definition.levels ?? [], fill: output.fill && { from: output.fill.from, to: output.fill.to, colors: output.fill.color }, hidden: config.hidden }];
      }),
    [layout.studies, shown, hasVolume, symbol]
  );

  const onStudyAction = (key: string, action: StudyAction) => {
    if (key.startsWith("strategy")) {
      if (action === "toggle") setStrategyHidden((hidden) => !hidden);
      if (action === "remove") setStrategyId("none");
      return;
    }
    const config = layout.studies.find((study) => study.uid === key);
    if (!config) return;
    if (action === "toggle") updateStudy(key, { hidden: !config.hidden });
    if (action === "settings") setSettingsFor(key);
    if (action === "remove") removeStudy(key);
  };

  const saveScreenshot = () => {
    const canvas = chartRef.current?.screenshot();
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `${symbol}_${timeframe.label}_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (fullscreen) setFullscreen(false);
    else {
      setFullscreen(true);
      void document.documentElement.requestFullscreen?.().catch(() => undefined);
    }
  };
  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (event: KeyboardEvent) =>
      event.key === "Escape" && !document.fullscreenElement && !document.querySelector(".modal-backdrop") && setFullscreen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  const [viewportHeight, setViewportHeight] = useState(() => window.innerHeight);
  useEffect(() => {
    const onResize = () => setViewportHeight(window.innerHeight);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const paneCount = studies.filter((study) => !study.overlay).length + (strategyResult?.lines.some((line) => line.pane === 1) ? 1 : 0);
  const baseChartH = deskMode === "WIDE_CHART" ? 560 : 540;
  const chartHeight = fullscreen ? Math.max(320, viewportHeight - 150 - paneCount * 140) : baseChartH;
  const settingsStudy = layout.studies.find((study) => study.uid === settingsFor) ?? null;

  const { drawings, setDrawings } = useDrawings(symbol);
  const [activeTool, setActiveTool] = useState<DrawingTool | null>(null);
  const [keepTool, setKeepTool] = useState(false);
  const [drawingsHidden, setDrawingsHidden] = useState(false);
  const [textFor, setTextFor] = useState<Drawing | null>(null);
  const [textDraft, setTextDraft] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const canDraw = isTimeBased(chartType);
  const editText = (drawing: Drawing) => {
    setTextFor(drawing);
    setTextDraft(drawing.text ?? "");
  };
  const saveText = () => {
    if (!textFor) return;
    const words = textDraft.trim();
    setDrawings(words ? drawings.map((drawing) => (drawing.id === textFor.id ? { ...drawing, text: words } : drawing)) : drawings.filter((drawing) => drawing.id !== textFor.id));
    setTextFor(null);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey) return;
      if ((event.target as HTMLElement | null)?.closest("input, textarea, select, .modal-card")) return;
      const letter = event.code.startsWith("Key") ? event.code.slice(3).toLowerCase() : "";
      if (letter === "r") {
        event.preventDefault();
        chartRef.current?.resetView();
      } else if (TOOL_SHORTCUTS[letter] && canDraw && !drawingsHidden) {
        event.preventDefault();
        setActiveTool(TOOL_SHORTCUTS[letter]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canDraw, drawingsHidden]);

  const change = merged ? computeChange(merged.ltp, merged.prevClose) : null;
  const isPositive = change === null ? true : change.change >= 0;
  const statRows = merged
    ? STAT_FIELDS.map(({ key, label, format }) => {
        const value = merged[key];
        return typeof value === "number" ? { label, value: format(value) } : null;
      }).filter((row): row is { label: string; value: string } => row !== null)
    : [];

  const leftColClass = deskMode === "WIDE_CHART" ? "xl:col-span-12" : deskMode === "CHAIN_SPLIT" ? "xl:col-span-6" : "xl:col-span-8";
  const rightColClass = deskMode === "CHAIN_SPLIT" ? "xl:col-span-6" : "xl:col-span-4";

  return (
    <div
      data-dashboard-themed="true"
      className={`page instrument-detail-page instrument-detail-responsive relative flex flex-col gap-4 px-4 pt-4 pb-12 transition-colors md:px-6 ${
        dark ? "bg-[#0f1115] text-slate-100" : "bg-[#eaeff7] text-slate-900"
      }`}
    >
      {/* Subtle Ambient Terminal Glow */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 h-72 opacity-50 ${
          dark
            ? "bg-transparent"
            : "bg-transparent"
        }`}
        aria-hidden
      />

      {/* Top Terminal Quote Ribbon + Desk Mode Switcher */}
      <header
        className={`instrument-detail-header relative flex flex-wrap items-center justify-between gap-4 overflow-hidden rounded-2xl border px-4 py-3.5 md:px-5 ${
          dark ? "border-[#272c38]/90 bg-[#0b101b] shadow-lg shadow-black/25" : "border-slate-200/90 bg-white shadow-sm"
        }`}
      >
        <div className="min-w-0">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <Link
              to="/market"
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold no-underline transition-colors ${
                dark
                  ? "border-[#363d4d] bg-[#0f1522] text-slate-300 hover:border-slate-600 hover:text-white"
                  : "border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900"
              }`}
            >
              <ArrowLeft size={10} aria-hidden />
              Market Watch
            </Link>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest ${
                isLive
                  ? dark
                    ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-400"
                    : "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : dark
                    ? "border-[#363d4d] bg-slate-800/70 text-slate-400"
                    : "border-slate-200 bg-slate-100 text-slate-600"
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${isLive ? "animate-pulse bg-emerald-400" : "bg-slate-400"}`} aria-hidden />
              {isLive ? "Live Feed" : "Market Snapshot"}
            </span>
            {merged && (
              <span className={`inline-flex items-center gap-1 text-[10.5px] ${dark ? "text-slate-500" : "text-slate-400"}`}>
                <Clock size={10} aria-hidden /> Updated {new Date(merged.timestamp).toLocaleTimeString()}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
            <h1 className={`m-0 text-xl font-extrabold tracking-tight md:text-2xl ${dark ? "text-slate-50" : "text-slate-900"}`}>
              {symbol}
            </h1>
            {merged && (
              <div className="flex flex-wrap items-baseline gap-2">
                <strong className={`text-xl font-extrabold tracking-tight tabular-nums md:text-2xl ${dark ? "text-white" : "text-slate-950"}`}>
                  {fmt2(merged.ltp)}
                </strong>
                {change !== null && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                      isPositive
                        ? dark
                          ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-400"
                          : "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : dark
                          ? "border-rose-500/35 bg-rose-500/15 text-rose-400"
                          : "border-rose-200 bg-rose-50 text-rose-700"
                    }`}
                  >
                    {isPositive ? <TrendingUp size={11} aria-hidden /> : <TrendingDown size={11} aria-hidden />}
                    {change.change >= 0 ? "+" : ""}
                    {fmt2(change.change)} ({change.changePct >= 0 ? "+" : ""}
                    {fmt2(change.changePct)}%)
                  </span>
                )}
              </div>
            )}
            <span className={`hidden text-[11px] sm:inline ${dark ? "text-slate-500" : "text-slate-400"}`}>
              · Live price, key stats and option chain.
            </span>
          </div>
        </div>

        {/* Right Controls: OHLC Strip + Bid/Ask + Workspace Mode Switcher + OI Chain */}
        <div className="flex flex-wrap items-center gap-2.5">
          {merged && (
            <div
              className={`hidden items-center gap-3.5 rounded-xl border px-3 py-1.5 text-[11px] tabular-nums lg:inline-flex ${
                dark ? "border-[#272c38] bg-[#090d16]" : "border-slate-200 bg-slate-50"
              }`}
            >
              {typeof merged.dayOpen === "number" && (
                <div>
                  <span className={`block text-[9px] font-bold uppercase ${dark ? "text-slate-500" : "text-slate-400"}`}>Open</span>
                  <strong className={dark ? "text-slate-200" : "text-slate-800"}>{fmt2(merged.dayOpen)}</strong>
                </div>
              )}
              {typeof merged.dayHigh === "number" && (
                <div>
                  <span className={`block text-[9px] font-bold uppercase ${dark ? "text-slate-500" : "text-slate-400"}`}>High</span>
                  <strong className={dark ? "text-emerald-400" : "text-emerald-600"}>{fmt2(merged.dayHigh)}</strong>
                </div>
              )}
              {typeof merged.dayLow === "number" && (
                <div>
                  <span className={`block text-[9px] font-bold uppercase ${dark ? "text-slate-500" : "text-slate-400"}`}>Low</span>
                  <strong className={dark ? "text-rose-400" : "text-rose-600"}>{fmt2(merged.dayLow)}</strong>
                </div>
              )}
              {typeof merged.prevClose === "number" && (
                <div>
                  <span className={`block text-[9px] font-bold uppercase ${dark ? "text-slate-500" : "text-slate-400"}`}>Prev. Close</span>
                  <strong className={dark ? "text-slate-200" : "text-slate-800"}>{fmt2(merged.prevClose)}</strong>
                </div>
              )}
            </div>
          )}

          {merged && (merged.bid !== null || merged.ask !== null) && (
            <div className="flex items-center gap-1.5">
              {merged.bid !== null && (
                <div
                  className={`rounded-xl border px-2.5 py-1 text-[11px] tabular-nums ${
                    dark ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-emerald-200 bg-emerald-50 text-emerald-800"
                  }`}
                >
                  <span className="mr-1 text-[9.5px] font-bold uppercase opacity-75">Bid</span>
                  <strong>{fmt2(merged.bid)}</strong>
                  {merged.bidQty !== null && <span className="ml-1 opacity-75">× {fmtInt(merged.bidQty)}</span>}
                </div>
              )}
              {merged.ask !== null && (
                <div
                  className={`rounded-xl border px-2.5 py-1 text-[11px] tabular-nums ${
                    dark ? "border-rose-500/30 bg-rose-500/10 text-rose-300" : "border-rose-200 bg-rose-50 text-rose-800"
                  }`}
                >
                  <span className="mr-1 text-[9.5px] font-bold uppercase opacity-75">Ask</span>
                  <strong>{fmt2(merged.ask)}</strong>
                  {merged.askQty !== null && <span className="ml-1 opacity-75">× {fmtInt(merged.askQty)}</span>}
                </div>
              )}
            </div>
          )}

          {/* Terminal Mode Switcher */}
          <div
            className={`hidden items-center gap-0.5 rounded-xl border p-0.5 sm:inline-flex ${
              dark ? "border-[#272c38] bg-[#090d16]" : "border-slate-200 bg-slate-50"
            }`}
            role="group"
            aria-label="Workspace layout"
          >
            <button
              type="button"
              onClick={() => setDeskMode("COPILOT_SPLIT")}
              title="Chart + Setup Intelligence Split"
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-0 px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                deskMode === "COPILOT_SPLIT"
                  ? dark
                    ? "bg-blue-500/20 text-blue-400"
                    : "bg-slate-900 text-white"
                  : dark
                    ? "bg-transparent text-slate-400 hover:text-slate-200"
                    : "bg-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <LayoutPanelLeft size={12} aria-hidden />
              Copilot split
            </button>
            <button
              type="button"
              onClick={() => setDeskMode("CHAIN_SPLIT")}
              title="Chart + Live Option Chain Side-by-Side"
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-0 px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                deskMode === "CHAIN_SPLIT"
                  ? dark
                    ? "bg-blue-500/20 text-blue-400"
                    : "bg-slate-900 text-white"
                  : dark
                    ? "bg-transparent text-slate-400 hover:text-slate-200"
                    : "bg-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <Columns2 size={12} aria-hidden />
              Chart + Chain
            </button>
            <button
              type="button"
              onClick={() => setDeskMode("WIDE_CHART")}
              title="Wide Superchart View"
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-0 px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                deskMode === "WIDE_CHART"
                  ? dark
                    ? "bg-blue-500/20 text-blue-400"
                    : "bg-slate-900 text-white"
                  : dark
                    ? "bg-transparent text-slate-400 hover:text-slate-200"
                    : "bg-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <Monitor size={12} aria-hidden />
              Wide chart
            </button>
          </div>

          <OiChainButton symbol={symbol} />
        </div>
      </header>

      {isLoading && (
        <div className={`rounded-2xl border p-8 text-center text-sm ${dark ? "border-[#272c38] bg-[#0f1522] text-slate-400" : "border-slate-200 bg-white text-slate-500"}`}>
          Loading instrument market data…
        </div>
      )}
      {error && (
        <div
          role="alert"
          className={`rounded-2xl border p-5 text-sm font-medium ${
            dark ? "border-rose-500/30 bg-rose-500/10 text-rose-300" : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          No data available for {symbol}.
        </div>
      )}

      {/* Main Split-Screen Precision Desk */}
      {merged && (
        <div className="instrument-chart-workspace grid grid-cols-1 items-stretch gap-4 xl:grid-cols-12">
          {/* Left Chart Canvas Pane */}
          <div className={fullscreen ? "" : leftColClass}>
            <div
              className={`chart-card${fullscreen ? " maximized" : ""} ${
                fullscreen
                  ? ""
                  : `flex h-full flex-col overflow-hidden !rounded-2xl border !p-0 transition-colors ${
                      dark ? "!border-[#272c38]/90 !bg-[#0d1320] shadow-xl shadow-black/30" : "!border-slate-200/90 !bg-white shadow-sm"
                    }`
              }`}
            >
              {/* Single-Line Precision Toolbar */}
              <div
                className={`instrument-chart-toolbar chart-toolbar !mb-0 !gap-1.5 !overflow-x-auto !border-b !px-2.5 !py-2 xl:!flex-nowrap [&_.timeframe-tabs_button]:!px-2 [&_.timeframe-tabs_button]:!py-1 [&_.timeframe-tabs_button]:!text-[11px] ${
                  dark ? "!border-[#272c38] !bg-[#0b101b]" : "!border-slate-200/85 !bg-slate-50/80"
                }`}
              >
                <div className="timeframe-tabs !shrink-0">
                  {TIMEFRAMES.map((tf) => (
                    <button
                      key={tf.interval}
                      type="button"
                      className={tf.interval === timeframe.interval ? "active" : ""}
                      onClick={() => setChosenInterval(tf.interval)}
                    >
                      {tf.label}
                    </button>
                  ))}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <label className="strategy-picker chart-type-picker">
                    <span className="hidden 2xl:inline">Chart</span>
                    <select
                      value={chartType}
                      onChange={(event) => {
                        const next = event.target.value as ChartType;
                        setChartType(next);
                        saveChartType(next);
                      }}
                      aria-label="Chart type"
                      className="max-w-[6.2rem]"
                    >
                      {CHART_TYPE_GROUPS.map((group) => (
                        <optgroup key={group.label} label={group.label}>
                          {group.types.map((type) => (
                            <option key={type.value} value={type.value}>
                              {type.label}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                  <button type="button" className="chart-tool labelled" onClick={() => setPickerOpen(true)} title="Indicators">
                    <Activity size={13} />
                    <span>Indicators{layout.studies.length ? ` (${layout.studies.length})` : ""}</span>
                  </button>
                  <label className="strategy-picker">
                    <span className="hidden 2xl:inline">Strategy</span>
                    <select
                      value={strategyId}
                      onChange={(event) => setStrategyId(event.target.value as StrategyId | "none")}
                      aria-label="Buy/sell strategy"
                      className="max-w-[7.2rem]"
                    >
                      <option value="none">Strategy: None</option>
                      {STRATEGY_GROUPS.map((group) => (
                        <optgroup key={group} label={group}>
                          {STRATEGIES.filter((s) => s.group === group).map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.label}
                              {s.params ? ` (${s.params})` : ""}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="chart-tools !shrink-0" role="toolbar" aria-label="Chart tools">
                  <button
                    type="button"
                    className={`chart-tool${layout.priceScale === "log" ? " active" : ""}`}
                    onClick={() => setPriceScale(layout.priceScale === "log" ? "normal" : "log")}
                    aria-pressed={layout.priceScale === "log"}
                    title="Logarithmic scale"
                  >
                    log
                  </button>
                  <button
                    type="button"
                    className={`chart-tool${layout.priceScale === "percent" ? " active" : ""}`}
                    onClick={() => setPriceScale(layout.priceScale === "percent" ? "normal" : "percent")}
                    aria-pressed={layout.priceScale === "percent"}
                    title="Percent scale"
                  >
                    %
                  </button>
                  <button
                    type="button"
                    className={`chart-tool${layout.magnet ? " active" : ""}`}
                    onClick={() => setMagnet(!layout.magnet)}
                    aria-pressed={layout.magnet}
                    title="Magnet - crosshair snaps to open/high/low/close"
                  >
                    <Magnet size={14} />
                  </button>
                  <button type="button" className="chart-tool" onClick={() => chartRef.current?.resetView()} title="Reset chart view">
                    <RotateCcw size={14} />
                  </button>
                  <button
                    type="button"
                    className={`chart-tool labelled${replay ? " active" : ""}`}
                    onClick={() => {
                      setReplay(replay ? null : { phase: "select" });
                      setActiveTool(null);
                    }}
                    disabled={!hasCandles || !canDraw}
                    aria-pressed={Boolean(replay)}
                    title={canDraw ? "Bar replay" : "Bar replay - time-based chart types only"}
                  >
                    <Rewind size={14} />
                    <span>Replay</span>
                  </button>
                  <button type="button" className="chart-tool" onClick={saveScreenshot} disabled={!hasCandles} title="Save chart image">
                    <Camera size={14} />
                  </button>
                  <button
                    type="button"
                    className={`chart-tool${fullscreen ? " active" : ""}`}
                    onClick={toggleFullscreen}
                    aria-pressed={fullscreen}
                    title={fullscreen ? "Exit fullscreen" : "Fullscreen"}
                  >
                    {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                  </button>
                </div>
              </div>

              {pickerOpen && <IndicatorPicker studies={layout.studies} hasVolume={hasVolume} onAdd={addStudy} onClose={() => setPickerOpen(false)} />}
              {settingsStudy && (
                <StudySettings study={settingsStudy} onSave={(patch) => updateStudy(settingsStudy.uid, patch)} onClose={() => setSettingsFor(null)} />
              )}
              {textFor && (
                <Dialog
                  title="Text"
                  onClose={() => (textFor.text ? setTextFor(null) : saveText())}
                  width={380}
                  footer={
                    <>
                      <button type="button" className="btn-secondary text-2xs" onClick={() => (textFor.text ? setTextFor(null) : saveText())}>
                        Cancel
                      </button>
                      <button type="button" className="btn-primary px-4 py-1.5 text-xs" onClick={saveText}>
                        Ok
                      </button>
                    </>
                  }
                >
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      saveText();
                    }}
                  >
                    <input
                      className="w-full"
                      value={textDraft}
                      maxLength={200}
                      onChange={(event) => setTextDraft(event.target.value)}
                      placeholder="Note on the chart"
                      aria-label="Text"
                    />
                  </form>
                </Dialog>
              )}
              {confirmClear && (
                <Dialog
                  title="Remove all drawings?"
                  subtitle={`${drawings.length} drawing${drawings.length === 1 ? "" : "s"} on ${symbol}, on every timeframe.`}
                  role="alertdialog"
                  onClose={() => setConfirmClear(false)}
                  width={380}
                  footer={
                    <>
                      <button type="button" className="btn-secondary text-2xs" onClick={() => setConfirmClear(false)}>
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="btn-primary px-4 py-1.5 text-xs"
                        onClick={() => {
                          setDrawings([]);
                          setConfirmClear(false);
                        }}
                      >
                        Remove
                      </button>
                    </>
                  }
                >
                  <p className="m-0 text-xs text-ink-muted">This can't be undone.</p>
                </Dialog>
              )}

              {replay && (
                <div className="replay-bar !m-0 !rounded-none !border-x-0 !border-t-0" role="toolbar" aria-label="Bar replay">
                  {replay.phase === "select" ? (
                    <span>Click the bar to start the replay from.</span>
                  ) : (
                    <>
                      <span className="replay-at">
                        Replay ·{" "}
                        {new Date(shown[shown.length - 1]?.timestamp ?? Date.now()).toLocaleString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          ...(timeframe.intervalMs < DEFAULT_TIMEFRAME.intervalMs ? { hour: "2-digit", minute: "2-digit" } : {}),
                        })}
                        {" · "}bar {replay.index + 1} of {totalBars}
                      </span>
                      <button type="button" className="chart-tool" onClick={() => stepReplay(-1)} aria-label="Back one bar" title="Back one bar">
                        <StepBack size={15} />
                      </button>
                      <button
                        type="button"
                        className="chart-tool"
                        onClick={() => setReplay({ ...replay, playing: !replay.playing && replay.index < totalBars - 1 })}
                        aria-label={replay.playing ? "Pause" : "Play"}
                        title={replay.playing ? "Pause" : "Play"}
                      >
                        {replay.playing ? <Pause size={15} /> : <Play size={15} />}
                      </button>
                      <button type="button" className="chart-tool" onClick={() => stepReplay(1)} aria-label="Forward one bar" title="Forward one bar">
                        <StepForward size={15} />
                      </button>
                      <span className="replay-speeds" role="radiogroup" aria-label="Replay speed">
                        {([1, 3, 10] as const).map((speed) => (
                          <button
                            key={speed}
                            type="button"
                            role="radio"
                            aria-checked={replay.speed === speed}
                            className={`chart-tool${replay.speed === speed ? " active" : ""}`}
                            onClick={() => setReplay({ ...replay, speed })}
                          >
                            {speed}x
                          </button>
                        ))}
                      </span>
                    </>
                  )}
                  <button type="button" className="chart-tool labelled" onClick={() => setReplay(null)}>
                    Exit replay
                  </button>
                </div>
              )}

              {hasCandles ? (
                <>
                  <div className="chart-body flex-1 px-2 pt-2">
                    <DrawingToolbar
                      activeTool={canDraw && !drawingsHidden ? activeTool : null}
                      onTool={setActiveTool}
                      keepTool={keepTool}
                      onKeepTool={setKeepTool}
                      hidden={drawingsHidden}
                      onHidden={(hidden) => {
                        setDrawingsHidden(hidden);
                        if (hidden) setActiveTool(null);
                      }}
                      count={drawings.length}
                      onRemoveAll={() => setConfirmClear(true)}
                      disabled={!canDraw}
                    />
                    <CandlestickChart
                      drawings={drawingsHidden ? [] : drawings}
                      activeTool={drawingsHidden ? null : activeTool}
                      onDrawingsChange={drawingsHidden ? undefined : setDrawings}
                      onDrawingPlaced={() => !keepTool && setActiveTool(null)}
                      onEditText={editText}
                      onBarClick={
                        replay?.phase === "select"
                          ? (index) => {
                              setReplay({ phase: "run", index: Math.max(1, index), playing: false, speed: 1 });
                              setTimeout(() => chartRef.current?.resetView(), 50);
                            }
                          : undefined
                      }
                      ref={chartRef}
                      height={chartHeight}
                      studies={studies}
                      onStudyAction={onStudyAction}
                      strategyTitle={strategy ? `${strategy.label}${strategy.params ? ` ${strategy.params}` : ""}` : undefined}
                      strategyHidden={strategyHidden}
                      priceScale={layout.priceScale}
                      magnet={layout.magnet}
                      candles={shown}
                      viewKey={`${merged.instrumentKey}:${timeframe.interval}`}
                      referenceValue={replay ? null : merged.prevClose}
                      showTime={timeframe.intervalMs < DEFAULT_TIMEFRAME.intervalMs}
                      strategy={strategyResult}
                      quote={replay ? null : { ltp: merged.ltp, bid: merged.bid, ask: merged.ask, isLive, asOf: merged.timestamp }}
                      chartType={chartType}
                    />
                  </div>
                  {(strategy || studies.length > 0 || drawings.length > 0) && !isTimeBased(chartType) && (
                    <div
                      className={`flex items-center gap-2 border-t px-4 py-2 text-[11px] ${
                        dark ? "border-amber-500/20 bg-amber-500/5 text-amber-300/90" : "border-amber-200 bg-amber-50 text-amber-800"
                      }`}
                    >
                      <AlertCircle size={13} className="shrink-0" aria-hidden />
                      <span>
                        Indicators, drawings and Buy/Sell labels are drawn on time-based charts only - Renko, Line break and Kagi boxes don't line up with candles.
                      </span>
                    </div>
                  )}
                  {!replay && live.isFeedStale && lastSyncedCandle && (
                    <div
                      className={`flex items-center gap-2 border-t px-4 py-2 text-[11px] ${
                        dark ? "border-amber-500/20 bg-amber-500/5 text-amber-300/90" : "border-amber-200 bg-amber-50 text-amber-800"
                      }`}
                    >
                      <Clock size={12} className="shrink-0" aria-hidden />
                      <span>
                        Candle data last synced at {new Date(lastSyncedCandle.timestamp).toLocaleTimeString()} - showing live price on an extra bar until it catches up.
                      </span>
                    </div>
                  )}
                </>
              ) : (
                <div className="p-4">
                  <PriceChart data={history} referenceValue={merged.prevClose} />
                  <p className={`mt-2 text-center text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}>
                    Showing live ticks from this session only - syncing {timeframe.label} candles for this instrument…
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Right Split Inspector Pane: Quant Copilot OR Compact Live Option Chain */}
          {deskMode === "COPILOT_SPLIT" && (
            <aside
              className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border xl:h-full ${rightColClass} ${
                dark ? "border-[#272c38]/90 bg-[#0d1320] shadow-lg shadow-black/25" : "border-slate-200/90 bg-white shadow-sm"
              }`}
              aria-label="Quant copilot and key stats"
            >
              <div
                className={`flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 ${
                  dark ? "border-[#272c38] bg-[#0b101b]" : "border-slate-200/85 bg-slate-50/75"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-lg border ${
                      dark ? "border-blue-500/30 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-600"
                    }`}
                    aria-hidden
                  >
                    {inspectorTab === "SETUP" ? <Compass size={14} /> : <BarChart2 size={14} />}
                  </span>
                  <span className={`text-xs font-bold tracking-tight ${dark ? "text-slate-100" : "text-slate-900"}`}>
                    {inspectorTab === "SETUP" ? "Setup Intelligence" : "Key stats"}
                  </span>
                </div>

                <div
                  className={`inline-flex rounded-xl border p-0.5 ${
                    dark ? "border-[#272c38] bg-[#090d16]" : "border-slate-200 bg-white"
                  }`}
                  role="tablist"
                  aria-label="Inspector view"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={inspectorTab === "SETUP"}
                    onClick={() => setInspectorTab("SETUP")}
                    className={`cursor-pointer rounded-lg border-0 px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      inspectorTab === "SETUP"
                        ? dark
                          ? "bg-blue-500/20 text-blue-400"
                          : "bg-slate-900 text-white"
                        : dark
                          ? "bg-transparent text-slate-400 hover:text-slate-200"
                          : "bg-transparent text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Setup read
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={inspectorTab === "STATS"}
                    onClick={() => setInspectorTab("STATS")}
                    className={`cursor-pointer rounded-lg border-0 px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      inspectorTab === "STATS"
                        ? dark
                          ? "bg-blue-500/20 text-blue-400"
                          : "bg-slate-900 text-white"
                        : dark
                          ? "bg-transparent text-slate-400 hover:text-slate-200"
                          : "bg-transparent text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Key stats{statRows.length ? ` (${statRows.length})` : ""}
                  </button>
                </div>
              </div>

              <div className="relative min-h-[30rem] flex-1 xl:min-h-0">
                <div className="overflow-y-auto p-3.5 xl:absolute xl:inset-0">
                  {inspectorTab === "SETUP" ? (
                    <div className="flex flex-col gap-3">
                      {typeof merged.dayLow === "number" && typeof merged.dayHigh === "number" && (
                        <DayRangeGauge low={merged.dayLow} high={merged.dayHigh} ltp={merged.ltp} prevClose={merged.prevClose} dark={dark} />
                      )}
                      {!profile && strategy && strategyResult && (
                        <StrategySuggestion definition={strategy} result={strategyResult} candles={shown} timeframeLabel={timeframe.label} />
                      )}
                      {profile ? (
                        <TraderRecommendation symbol={symbol} />
                      ) : (
                        preferences && (
                          <div
                            className={`rounded-xl border px-3.5 py-4 text-xs ${
                              dark ? "border-[#272c38] bg-[#090d16] text-slate-300" : "border-slate-200 bg-slate-50 text-slate-700"
                            }`}
                          >
                            <Link to="/preferences" className={`font-semibold ${dark ? "text-blue-400" : "text-blue-600"}`}>
                              Set your trader type
                            </Link>{" "}
                            to get a recommendation on the timeframes that fit how you trade.
                          </div>
                        )
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {typeof merged.dayLow === "number" && typeof merged.dayHigh === "number" && (
                        <DayRangeGauge low={merged.dayLow} high={merged.dayHigh} ltp={merged.ltp} prevClose={merged.prevClose} dark={dark} />
                      )}
                      {statRows.length > 0 ? (
                        <div className="grid grid-cols-2 gap-2.5">
                          {statRows.map((row) => (
                            <div
                              key={row.label}
                              className={`rounded-xl border px-3.5 py-2.5 ${
                                dark ? "border-[#272c38]/85 bg-[#090d16]" : "border-slate-200/85 bg-slate-50/75"
                              }`}
                            >
                              <span className={`block text-[10px] font-bold uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>
                                {row.label}
                              </span>
                              <strong className={`mt-1 block text-sm font-extrabold tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>
                                {row.value}
                              </strong>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className={`text-center text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}>No key stats available.</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </aside>
          )}

          {deskMode === "CHAIN_SPLIT" && (
            <aside
              className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border xl:h-full ${rightColClass} ${
                dark ? "border-[#272c38]/90 bg-[#0d1320] shadow-lg shadow-black/25" : "border-slate-200/90 bg-white shadow-sm"
              }`}
              aria-label="Live option chain ladder"
            >
              <div
                className={`flex shrink-0 items-center justify-between gap-2 border-b px-4 py-2.5 ${
                  dark ? "border-[#272c38] bg-[#0b101b]" : "border-slate-200/85 bg-slate-50/75"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-lg border ${
                      dark ? "border-blue-500/30 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-600"
                    }`}
                    aria-hidden
                  >
                    <Layers size={14} />
                  </span>
                  <span className={`text-xs font-bold tracking-tight ${dark ? "text-slate-100" : "text-slate-900"}`}>Live Option Chain</span>
                </div>
                <span className={`text-[10.5px] font-medium ${dark ? "text-slate-400" : "text-slate-500"}`}>Click leg for details</span>
              </div>
              <div className="relative min-h-[30rem] flex-1 xl:min-h-0">
                <div className="overflow-y-auto p-3 xl:absolute xl:inset-0">
                  <OptionChainPanel underlyingSymbol={symbol} underlyingPrice={merged?.ltp} underlyingChange={change} compact stacked />
                </div>
              </div>
            </aside>
          )}
        </div>
      )}

      {/* Lower Analytical Section (Wide Mode or Chain-Split Companion: Setup Intelligence + Key Stats) */}
      {merged && deskMode !== "COPILOT_SPLIT" && (
        <div className="instrument-detail-analysis grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
          <section
            className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border xl:col-span-7 ${
              dark ? "border-[#272c38]/90 bg-[#0d1320] shadow-lg shadow-black/25" : "border-slate-200/90 bg-white shadow-sm"
            }`}
            aria-label="Timeframe intelligence"
          >
            <div
              className={`flex items-center gap-2.5 border-b px-5 py-3 ${
                dark ? "border-[#272c38] bg-[#0b101b]" : "border-slate-200/85 bg-slate-50/75"
              }`}
            >
              <Compass size={15} className={dark ? "text-blue-400" : "text-blue-600"} aria-hidden />
              <h2 className={`m-0 text-sm font-bold ${dark ? "text-slate-100" : "text-slate-900"}`}>Setup Intelligence</h2>
            </div>
            <div className="p-4 sm:p-5">
              {!profile && strategy && strategyResult && (
                <div className="mb-3">
                  <StrategySuggestion definition={strategy} result={strategyResult} candles={shown} timeframeLabel={timeframe.label} />
                </div>
              )}
              {profile ? (
                <TraderRecommendation symbol={symbol} />
              ) : (
                preferences && (
                  <p className="strategy-suggestion neutral">
                    <span>
                      <Link to="/preferences">Set your trader type</Link> to get a recommendation on the timeframes that fit how you trade.
                    </span>
                  </p>
                )
              )}
            </div>
          </section>

          {statRows.length > 0 && (
            <section
              className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border xl:col-span-5 ${
                dark ? "border-[#272c38]/90 bg-[#0d1320] shadow-lg shadow-black/25" : "border-slate-200/90 bg-white shadow-sm"
              }`}
              aria-label="Key stats"
            >
              <div
                className={`flex items-center gap-2.5 border-b px-5 py-3 ${
                  dark ? "border-[#272c38] bg-[#0b101b]" : "border-slate-200/85 bg-slate-50/75"
                }`}
              >
                <BarChart2 size={15} className={dark ? "text-emerald-400" : "text-emerald-600"} aria-hidden />
                <h2 className={`m-0 text-sm font-bold ${dark ? "text-slate-100" : "text-slate-900"}`}>Key stats</h2>
              </div>
              <div className="flex flex-col gap-3 p-4 sm:p-5">
                {typeof merged.dayLow === "number" && typeof merged.dayHigh === "number" && (
                  <DayRangeGauge low={merged.dayLow} high={merged.dayHigh} ltp={merged.ltp} prevClose={merged.prevClose} dark={dark} />
                )}
                <div className="grid grid-cols-2 gap-2.5">
                  {statRows.map((row) => (
                    <div
                      key={row.label}
                      className={`rounded-xl border px-3.5 py-2.5 ${
                        dark ? "border-[#272c38]/85 bg-[#090d16]" : "border-slate-200/85 bg-slate-50/75"
                      }`}
                    >
                      <span className={`block text-[10px] font-bold uppercase tracking-wider ${dark ? "text-slate-500" : "text-slate-400"}`}>
                        {row.label}
                      </span>
                      <strong className={`mt-1 block text-sm font-extrabold tabular-nums ${dark ? "text-slate-100" : "text-slate-900"}`}>
                        {row.value}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Full Option Chain Terminal (shown cleanly below in Copilot Split and Wide Chart modes) */}
      {deskMode !== "CHAIN_SPLIT" && (
        <section
          className={`instrument-detail-option-chain flex min-w-0 flex-col overflow-hidden rounded-2xl border ${
            dark ? "border-[#272c38]/90 bg-[#0d1320] shadow-lg shadow-black/25" : "border-slate-200/90 bg-white shadow-sm"
          }`}
          aria-label="Option Chain"
        >
          <div
            className={`flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5 ${
              dark ? "border-[#272c38] bg-[#0b101b]" : "border-slate-200/85 bg-slate-50/75"
            }`}
          >
            <div className="flex items-center gap-3">
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-xl border ${
                  dark ? "border-blue-500/30 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-600"
                }`}
                aria-hidden
              >
                <Layers size={15} />
              </span>
              <div>
                <h2 className={`m-0 text-sm font-bold tracking-tight ${dark ? "text-slate-100" : "text-slate-900"}`}>Option Chain</h2>
                <p className={`m-0 mt-0.5 text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                  Live Open Interest walls, PCR, Max Pain, and strike ladder for {symbol}
                </p>
              </div>
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <OptionChainPanel underlyingSymbol={symbol} underlyingPrice={merged?.ltp} underlyingChange={change} />
          </div>
        </section>
      )}
    </div>
  );
}
