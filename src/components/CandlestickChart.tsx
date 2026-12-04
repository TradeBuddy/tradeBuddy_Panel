import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Eye, EyeOff, Pencil, Settings2, Trash2, X } from "lucide-react";
import {
  AreaSeries,
  BarSeries,
  BaselineSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  LineType,
  PriceScaleMode,
  createChart,
  type AutoscaleInfo,
  type IChartApi,
  type ISeriesApi,
  type SeriesType,
  type UTCTimestamp,
} from "lightweight-charts";
import type { CandlestickPoint } from "../utils/candles";
import type { IndicatorLine, StrategyResult } from "../utils/strategies";
import { isTimeBased, toDisplayBars, type ChartBar, type ChartType } from "../utils/chartTypes";
import { SignalOverlay, type FillPoint, type SignalLabel } from "./signalOverlay";
import { DrawingsOverlay } from "./drawings/DrawingsOverlay";
import { TOOL_LABEL, type Drawing, type DrawingTool } from "./drawings/geometry";
import { useDrawingInteraction } from "./drawings/useDrawingInteraction";
import { STUDY_PALETTE } from "../utils/indicators";

export type { CandlestickPoint } from "../utils/candles";

const UP = "#26a69a";
const DOWN = "#ef5350";
const LINE_BLUE = "#2962ff";
const UP_VOLUME = "rgba(38, 166, 154, 0.35)";
const DOWN_VOLUME = "rgba(239, 83, 80, 0.35)";
const UP_FILL = "rgba(38, 166, 154, 0.18)";
const DOWN_FILL = "rgba(239, 83, 80, 0.18)";
const OSCILLATOR_PANE_HEIGHT = 140;
/**
 * Bar slots in view when a new instrument/timeframe loads. TradingView
 * keeps a fixed bar width rather than fitting everything - with only a
 * handful of bars, they sit at normal width on the right instead of being
 * stretched into a few giant candles.
 */
const INITIAL_VISIBLE_BARS = 100;

/**
 * lightweight-charts renders every timestamp as UTC - shift by the
 * viewer's own offset so the time axis reads in local (IST) market time.
 */
function toChartTime(timestamp: string): UTCTimestamp {
  const date = new Date(timestamp);
  return (Math.floor(date.getTime() / 1000) - date.getTimezoneOffset() * 60) as UTCTimestamp;
}

function fmtPrice(value: number): string {
  return value.toFixed(2);
}

/**
 * A line point's color. lightweight-charts paints the segment leaving a
 * point in that point's color, so the point just before a color change
 * goes transparent - that breaks the line instead of drawing a jump
 * between, say, Supertrend's upper and lower bands.
 */
function segmentColor(line: IndicatorLine, index: number): string {
  const color = line.pointColors?.[index] ?? line.color;
  const next = line.pointColors?.[index + 1];
  return next !== undefined && next !== color ? "transparent" : color;
}

/**
 * One study on the chart: an added indicator, or the picked strategy's lines. Overlay studies draw over the
 * price; every other one gets a pane of its own below it, in order.
 */
export interface ChartStudy {
  key: string;
  /** Legend title with its inputs, e.g. "BB 20 2". */
  title: string;
  overlay: boolean;
  lines: IndicatorLine[];
  levels: number[];
  /** Shaded band between two values on the price pane - one color, or one per bar. */
  fill?: { from: Array<number | null>; to: Array<number | null>; colors: string | string[] };
  hidden?: boolean;
  /** Why it can't be drawn here (e.g. no traded volume on an index) - shown in its legend row instead of values. */
  note?: string;
}

export type StudyAction = "toggle" | "settings" | "remove";
export type PriceScaleView = "normal" | "log" | "percent";

/** What the toolbar can ask of the chart. */
export interface ChartHandle {
  /** The chart as a PNG-ready canvas (every pane, axes included). */
  screenshot: () => HTMLCanvasElement | null;
  /** Back to the latest bars with the price scale on auto - TradingView's "Reset chart view". */
  resetView: () => void;
}

const SCALE_MODE: Record<PriceScaleView, PriceScaleMode> = { normal: PriceScaleMode.Normal, log: PriceScaleMode.Logarithmic, percent: PriceScaleMode.Percentage };

/** The picked strategy as studies: its lines over the price, and its oscillator (RSI, MACD) in a pane. */
function strategyStudies(strategy: StrategyResult | null, title: string, hidden: boolean): ChartStudy[] {
  if (!strategy) return [];
  const over = strategy.lines.filter((line) => line.pane === 0);
  const pane = strategy.lines.filter((line) => line.pane === 1);
  const studies: ChartStudy[] = [];
  // A strategy with nothing to plot (BarUpDn, InSide Bar...) still gets its legend row - to hide or remove its markers.
  if (over.length || strategy.fill || !pane.length) studies.push({ key: "strategy", title, overlay: true, lines: over, levels: [], fill: strategy.fill, hidden });
  if (pane.length) studies.push({ key: "strategy-pane", title, overlay: false, lines: pane, levels: strategy.levels, hidden });
  return studies;
}

function fmtQuote(value: number): string {
  return value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * TradingView's SELL / spread / BUY boxes: SELL is the price you'd get
 * selling now (best bid), BUY what you'd pay buying (best ask). They're
 * prices, not a recommendation. When no live tick is flowing they're
 * flagged as a saved price with its time, so a stale number is never
 * mistaken for the live one TradingView is showing.
 */
function QuoteBoxes({
  ltp,
  bid,
  ask,
  isLive,
  asOf,
}: {
  ltp: number;
  bid: number | null;
  ask: number | null;
  isLive: boolean;
  asOf: string;
}) {
  const sell = bid ?? ltp;
  const buy = ask ?? ltp;
  return (
    <div className={isLive ? "tv-quote" : "tv-quote stale"}>
      <div className="tv-quote-box sell">
        <strong>{fmtQuote(sell)}</strong>
        <span>SELL</span>
      </div>
      <span className="tv-quote-spread">{fmtPrice(Math.max(buy - sell, 0))}</span>
      <div className="tv-quote-box buy">
        <strong>{fmtQuote(buy)}</strong>
        <span>BUY</span>
      </div>
      {!isLive && (
        <span className="tv-quote-stale">Not live · last price at {new Date(asOf).toLocaleTimeString("en-IN")}</span>
      )}
    </div>
  );
}

function cssToken(name: string, fallback: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

/** Creates the series that draws `type` (plus HLC area's high/low lines) - TradingView's look for each. */
function createMainSeries(chart: IChartApi, type: ChartType): { main: ISeriesApi<SeriesType>; aux: ISeriesApi<"Line">[] } {
  const candleColors = { upColor: UP, downColor: DOWN, borderUpColor: UP, borderDownColor: DOWN, wickUpColor: UP, wickDownColor: DOWN };
  const quietLine = { lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false } as const;
  switch (type) {
    case "bars":
      return { main: chart.addSeries(BarSeries, { upColor: UP, downColor: DOWN, thinBars: false }), aux: [] };
    case "hollowCandles":
      return { main: chart.addSeries(CandlestickSeries, { ...candleColors, borderVisible: true }), aux: [] };
    case "highLow":
      return { main: chart.addSeries(CandlestickSeries, { upColor: LINE_BLUE, downColor: LINE_BLUE, borderVisible: false, wickVisible: false }), aux: [] };
    case "line":
      return { main: chart.addSeries(LineSeries, { color: LINE_BLUE, lineWidth: 2 }), aux: [] };
    case "lineMarkers":
      return { main: chart.addSeries(LineSeries, { color: LINE_BLUE, lineWidth: 2, pointMarkersVisible: true, pointMarkersRadius: 3 }), aux: [] };
    case "stepLine":
      return { main: chart.addSeries(LineSeries, { color: LINE_BLUE, lineWidth: 2, lineType: LineType.WithSteps }), aux: [] };
    case "kagi":
      return { main: chart.addSeries(LineSeries, { color: UP, lineWidth: 2, lineType: LineType.WithSteps }), aux: [] };
    case "area":
      return {
        main: chart.addSeries(AreaSeries, { lineColor: LINE_BLUE, topColor: "rgba(41, 98, 255, 0.28)", bottomColor: "rgba(41, 98, 255, 0.02)", lineWidth: 2 }),
        aux: [],
      };
    case "hlcArea":
      return {
        main: chart.addSeries(LineSeries, { color: "#787b86", lineWidth: 2 }),
        aux: [chart.addSeries(LineSeries, { ...quietLine, color: UP }), chart.addSeries(LineSeries, { ...quietLine, color: DOWN })],
      };
    case "baseline":
      return {
        main: chart.addSeries(BaselineSeries, {
          topLineColor: UP,
          topFillColor1: "rgba(38, 166, 154, 0.28)",
          topFillColor2: "rgba(38, 166, 154, 0.05)",
          bottomLineColor: DOWN,
          bottomFillColor1: "rgba(239, 83, 80, 0.05)",
          bottomFillColor2: "rgba(239, 83, 80, 0.28)",
          lineWidth: 2,
        }),
        aux: [],
      };
    case "columns":
      return { main: chart.addSeries(HistogramSeries, { color: UP }), aux: [] };
    default:
      // candles, Heikin Ashi, Renko, Line break
      return { main: chart.addSeries(CandlestickSeries, { ...candleColors, borderVisible: false }), aux: [] };
  }
}

interface CandlestickChartProps {
  candles: CandlestickPoint[];
  /** Changes whenever a different instrument/timeframe is loaded - resets the zoom to the latest bars. */
  viewKey: string;
  referenceValue?: number | null;
  height?: number;
  /** Whether the time axis shows a time-of-day - off for daily bars. */
  showTime?: boolean;
  strategy?: StrategyResult | null;
  /**
   * Best bid/ask for TradingView's SELL/BUY price boxes - indices have
   * neither, so both fall back to the LTP. `isLive` is false when no live
   * tick has arrived and the price is the backend's last saved snapshot.
   */
  quote?: { ltp: number; bid: number | null; ask: number | null; isLive: boolean; asOf: string } | null;
  chartType?: ChartType;
  /** Legend title for the strategy's lines. */
  strategyTitle?: string;
  /** Strategy lines and Buy/Sell labels hidden (its legend row stays, to show it again). */
  strategyHidden?: boolean;
  /** Added indicators - drawn on time-based chart types only, like the strategy. */
  studies?: ChartStudy[];
  /** The hide / settings / remove buttons on a study's legend row. */
  onStudyAction?: (key: string, action: StudyAction) => void;
  priceScale?: PriceScaleView;
  /** Crosshair snaps to the bar's OHLC - TradingView's magnet mode (drawings snap too). */
  magnet?: boolean;
  /** Line tools on the price pane - time-based chart types only. */
  drawings?: Drawing[];
  /** The drawing tool picked, or null for the cursor. */
  activeTool?: DrawingTool | null;
  onDrawingsChange?: (next: Drawing[]) => void;
  /** A drawing was just placed (the toolbar goes back to the cursor). */
  onDrawingPlaced?: (drawing: Drawing) => void;
  /** Asks for a text drawing's words - on placing one, or its edit button. */
  onEditText?: (drawing: Drawing) => void;
  /** A click on a bar, with its index in `candles` (time-based chart types) - bar replay picks its start this way. */
  onBarClick?: (index: number) => void;
}

/**
 * TradingView-style price chart, drawn with TradingView's own open-source
 * lightweight-charts library: drag to pan, scroll/pinch to zoom, price and
 * time axes, a volume histogram along the bottom and an OHLC legend that
 * follows the crosshair. `chartType` picks how price is drawn - TradingView's
 * menu of bars, candles, lines, areas, columns, Heikin Ashi, Renko, Line
 * break and Kagi.
 *
 * `candles` should already have the live tick folded into the last bar
 * (see withLiveBar) so the chart and any strategy run over it agree on
 * what that bar looks like. When `strategy` is given its indicator lines
 * are drawn over the price (or in an oscillator pane below, for RSI/MACD)
 * and its buy/sell signals become labels on the bars they fired on - on
 * time-based chart types only, since Renko/Line break/Kagi boxes don't
 * line up with candles. `studies` (added indicators) draw the same way:
 * overlays on the price, each of the others in its own pane below, every
 * one with a legend row to hide it, open its settings or remove it.
 */
export const CandlestickChart = forwardRef<ChartHandle, CandlestickChartProps>(function CandlestickChart({
  candles,
  viewKey,
  referenceValue,
  height = 420,
  showTime = true,
  strategy,
  strategyTitle = "Strategy",
  strategyHidden = false,
  studies = [],
  onStudyAction,
  priceScale = "normal",
  magnet = false,
  drawings = [],
  activeTool = null,
  onDrawingsChange,
  onDrawingPlaced,
  onEditText,
  onBarClick,
  quote,
  chartType = "candles",
}, ref) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<ISeriesApi<SeriesType> | null>(null);
  const auxSeriesRef = useRef<ISeriesApi<"Line">[]>([]);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const overlayRef = useRef<SignalOverlay | null>(null);
  const drawingsOverlayRef = useRef<DrawingsOverlay | null>(null);
  const indicatorSeriesRef = useRef(new Map<string, ISeriesApi<"Line"> | ISeriesApi<"Histogram">>());
  const handleRef = useRef<ChartHandle>({ screenshot: () => null, resetView: () => undefined });
  const onBarClickRef = useRef(onBarClick);
  onBarClickRef.current = onBarClick;
  useImperativeHandle(ref, () => handleRef.current, []);
  const timeIndexRef = useRef(new Map<number, number>());
  const fittedViewKeyRef = useRef<string | null>(null);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const legendRef = useRef<HTMLDivElement>(null);
  const hasBars = candles.length > 0;
  const [legendHeight, setLegendHeight] = useState(0);
  // TradingView's arrow under the legend: fold the indicator rows away to see the chart.
  const [legendCollapsed, setLegendCollapsed] = useState(false);

  const timeBased = isTimeBased(chartType);
  // Time-based types keep one bar per candle (index for index), so strategy
  // overlays indexed by candle still line up; the price-based ones don't.
  const activeStrategy = timeBased ? strategy ?? null : null;
  const latestStrategyRef = useRef(activeStrategy);
  latestStrategyRef.current = activeStrategy;
  const bars: ChartBar[] = useMemo(() => toDisplayBars(candles, chartType), [candles, chartType]);

  // The chart needs strictly ascending times, so drop any bar whose time
  // doesn't move forward (e.g. a live bar landing on the last bucket).
  const { times, kept } = useMemo(() => {
    const allTimes = bars.map((c) => toChartTime(c.timestamp));
    const keptIndices: number[] = [];
    let last = -Infinity;
    allTimes.forEach((time, index) => {
      if (time > last) {
        keptIndices.push(index);
        last = time;
      }
    });
    return { times: allTimes, kept: keptIndices };
  }, [bars]);
  timeIndexRef.current = new Map(kept.map((index) => [times[index], index]));

  // Indices (NIFTY, BANKNIFTY...) trade no volume of their own - every bar
  // comes back as 0, so skip the volume pane rather than draw a flat strip.
  const hasVolume = timeBased && candles.some((c) => (c.volume ?? 0) > 0);
  // Strategy lines and added indicators alike; indicators, like the strategy, only on time-based chart types.
  const allStudies = useMemo(
    () => [...strategyStudies(activeStrategy, strategyTitle, strategyHidden), ...(timeBased ? studies : [])],
    [activeStrategy, strategyTitle, strategyHidden, timeBased, studies]
  );
  const paneStudies = allStudies.filter((study) => !study.overlay && study.lines.length > 0);
  // Series are rebuilt only when the set of studies or their shape changes - not on every tick or input tweak
  // that keeps the same lines, so a pane isn't torn down under the cursor.
  const layoutKey = allStudies
    .map((study) => `${study.key}:${study.overlay ? 0 : 1}:${study.lines.map((line) => `${line.key}.${line.kind}.${line.style ?? ""}`).join(",")}#${study.levels.join(",")}`)
    .join("|");
  const latestStudiesRef = useRef(allStudies);
  latestStudiesRef.current = allStudies;
  const keptRef = useRef(kept);
  keptRef.current = kept;
  const [paneHeights, setPaneHeights] = useState<number[]>([]);

  const barTimes = useMemo(() => kept.map((index) => times[index] as number), [kept, times]);
  const barValues = useMemo(() => kept.map((index) => bars[index]), [kept, bars]);
  const canDraw = timeBased && Boolean(onDrawingsChange);
  const { selected, select } = useDrawingInteraction({
    chartRef,
    seriesRef: mainSeriesRef,
    containerRef,
    overlayRef: drawingsOverlayRef,
    barTimes,
    barValues,
    drawings: canDraw ? drawings : [],
    activeTool: canDraw ? activeTool : null,
    magnet,
    enabled: canDraw,
    onChange: (next) => onDrawingsChange?.(next),
    onPlaced: (drawing) => {
      onDrawingPlaced?.(drawing);
      if (drawing.tool === "text") onEditText?.(drawing);
    },
    newColor: STUDY_PALETTE[0],
  });
  const updateSelected = (patch: Partial<Drawing>) => selected && onDrawingsChange?.(drawings.map((drawing) => (drawing.id === selected.id ? { ...drawing, ...patch } : drawing)));

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const border = cssToken("--border", "#dce5f0");
    const appFont = cssToken("--app-font", '"Montserrat", Arial, Helvetica, sans-serif');

    const chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: cssToken("--surface", "#ffffff") },
        textColor: cssToken("--text-muted", "#61728a"),
        fontFamily: appFont,
        panes: { separatorColor: border },
      },
      grid: {
        vertLines: { color: "rgba(139, 155, 176, 0.12)" },
        horzLines: { color: "rgba(139, 155, 176, 0.12)" },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: border },
      timeScale: { borderColor: border, rightOffset: 6, secondsVisible: false },
      localization: { locale: "en-IN" },
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "",
      lastValueVisible: false,
      priceLineVisible: false,
    });
    volumeSeries.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });

    chart.subscribeCrosshairMove((param) => {
      setHoverIndex(param.time === undefined ? null : timeIndexRef.current.get(param.time as number) ?? null);
    });
    chart.subscribeClick((param) => {
      const index = param.time === undefined ? undefined : timeIndexRef.current.get(param.time as number);
      if (index !== undefined) onBarClickRef.current?.(index);
    });

    chartRef.current = chart;
    volumeSeriesRef.current = volumeSeries;

    const syncChartTheme = () => {
      const nextBorder = cssToken("--border", "#dce5f0");
      chart.applyOptions({
        layout: {
          background: { type: ColorType.Solid, color: cssToken("--surface", "#ffffff") },
          textColor: cssToken("--text-muted", "#61728a"),
          panes: { separatorColor: nextBorder },
        },
        rightPriceScale: { borderColor: nextBorder },
        timeScale: { borderColor: nextBorder },
      });
    };
    const mo = new MutationObserver(syncChartTheme);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    return () => {
      mo.disconnect();
      chart.remove();
      chartRef.current = null;
      mainSeriesRef.current = null;
      auxSeriesRef.current = [];
      volumeSeriesRef.current = null;
      overlayRef.current = null;
      indicatorSeriesRef.current = new Map();
      fittedViewKeyRef.current = null;
    };
  }, []);

  // The price series itself is rebuilt only when the chart type changes;
  // every effect below that writes to it depends on chartType so it re-runs
  // against the new series.
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const { main, aux } = createMainSeries(chart, chartType);
    const overlay = new SignalOverlay();
    const drawingsOverlay = new DrawingsOverlay();
    main.attachPrimitive(overlay);
    main.attachPrimitive(drawingsOverlay);
    mainSeriesRef.current = main;
    auxSeriesRef.current = aux;
    overlayRef.current = overlay;
    drawingsOverlayRef.current = drawingsOverlay;
    return () => {
      const liveChart = chartRef.current;
      if (!liveChart) return;
      [main, ...aux].forEach((series) => liveChart.removeSeries(series));
      mainSeriesRef.current = null;
      auxSeriesRef.current = [];
      overlayRef.current = null;
      drawingsOverlayRef.current = null;
    };
  }, [chartType]);

  useEffect(() => {
    chartRef.current?.applyOptions({ timeScale: { timeVisible: showTime } });
  }, [showTime]);

  useEffect(() => {
    const series = mainSeriesRef.current;
    if (referenceValue == null || !series) return;
    const line = series.createPriceLine({
      price: referenceValue,
      color: cssToken("--text-faint", "#8b9bb0"),
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: "Prev close",
    });
    return () => {
      if (mainSeriesRef.current === series) series.removePriceLine(line);
    };
  }, [referenceValue, chartType]);

  useEffect(() => {
    const chart = chartRef.current;
    const series = mainSeriesRef.current;
    if (!chart || !series || !volumeSeriesRef.current) return;

    const prevClose = (index: number) => (index > 0 ? bars[index - 1].close : bars[index].open);
    const ohlc = (index: number) => {
      const { open, high, low, close } = bars[index];
      return { time: times[index], open, high, low, close };
    };
    const closes = kept.map((index) => ({ time: times[index], value: bars[index].close }));

    switch (chartType) {
      case "bars":
        (series as ISeriesApi<"Bar">).setData(kept.map(ohlc));
        break;
      case "hollowCandles":
        // TradingView: hollow when close > open, colored by close vs the previous close.
        (series as ISeriesApi<"Candlestick">).setData(
          kept.map((index) => {
            const tone = bars[index].close >= prevClose(index) ? UP : DOWN;
            return { ...ohlc(index), color: bars[index].close > bars[index].open ? "rgba(0, 0, 0, 0)" : tone, borderColor: tone, wickColor: tone };
          })
        );
        break;
      case "highLow":
        (series as ISeriesApi<"Candlestick">).setData(
          kept.map((index) => ({ time: times[index], open: bars[index].high, high: bars[index].high, low: bars[index].low, close: bars[index].low }))
        );
        break;
      case "line":
      case "lineMarkers":
      case "stepLine":
      case "hlcArea":
        (series as ISeriesApi<"Line">).setData(closes);
        break;
      case "kagi":
        // The segment leaving a point takes its color, and that segment
        // holds the next column - so color it by where that column ends.
        (series as ISeriesApi<"Line">).setData(
          kept.map((index) => ({
            time: times[index],
            value: bars[index].close,
            color: (bars[index + 1] ?? bars[index]).trend === "yin" ? DOWN : UP,
          }))
        );
        break;
      case "area":
        (series as ISeriesApi<"Area">).setData(closes);
        break;
      case "baseline": {
        const values = closes.map((c) => c.value);
        const base = referenceValue ?? (Math.min(...values) + Math.max(...values)) / 2;
        series.applyOptions({ baseValue: { type: "price", price: base } });
        (series as ISeriesApi<"Baseline">).setData(closes);
        break;
      }
      case "columns": {
        // Columns rise from just under the lowest close, not from 0 - otherwise the price axis would span 0-22,000.
        const values = closes.map((c) => c.value);
        const min = Math.min(...values);
        series.applyOptions({ base: min - (Math.max(...values) - min) * 0.05 });
        (series as ISeriesApi<"Histogram">).setData(
          kept.map((index) => ({ time: times[index], value: bars[index].close, color: bars[index].close >= prevClose(index) ? UP : DOWN }))
        );
        break;
      }
      default:
        (series as ISeriesApi<"Candlestick">).setData(kept.map(ohlc));
    }

    const [highLine, lowLine] = auxSeriesRef.current;
    highLine?.setData(kept.map((index) => ({ time: times[index], value: bars[index].high })));
    lowLine?.setData(kept.map((index) => ({ time: times[index], value: bars[index].low })));

    volumeSeriesRef.current.setData(
      hasVolume
        ? kept.map((index) => {
            const candle = candles[index];
            return candle.volume === undefined
              ? { time: times[index] }
              : { time: times[index], value: candle.volume, color: candle.close >= candle.open ? UP_VOLUME : DOWN_VOLUME };
          })
        : []
    );

    // Only reset the zoom when a different instrument/timeframe loads, when
    // older history lands in front of what was there (a first-time
    // backfill), or when switching to/from a price-based type (a different
    // x-axis) - never on a live tick or poll, or it would yank the view
    // away from wherever the user has scrolled to.
    const fitKey = `${viewKey}|${timeBased ? "time" : chartType}|${bars[kept[0]]?.timestamp}`;
    if (fittedViewKeyRef.current !== fitKey && kept.length > 0) {
      // A price-based chart can be just a handful of boxes/columns - spread
      // those across the width instead of leaving 100 empty slots.
      if (!timeBased && kept.length < INITIAL_VISIBLE_BARS) {
        chart.timeScale().fitContent();
      } else {
        chart.timeScale().setVisibleLogicalRange({ from: kept.length - INITIAL_VISIBLE_BARS, to: kept.length + 5 });
      }
      fittedViewKeyRef.current = fitKey;
    }
  }, [bars, candles, kept, times, viewKey, hasVolume, chartType, timeBased, referenceValue]);

  useEffect(() => {
    chartRef.current?.applyOptions({ crosshair: { mode: magnet ? CrosshairMode.Magnet : CrosshairMode.Normal } });
  }, [magnet]);

  useEffect(() => {
    chartRef.current?.priceScale("right").applyOptions({ mode: SCALE_MODE[priceScale] });
  }, [priceScale, chartType]);

  handleRef.current = {
    screenshot: () => chartRef.current?.takeScreenshot() ?? null,
    resetView: () => {
      const chart = chartRef.current;
      const count = keptRef.current.length;
      if (!chart || count === 0) return;
      chart.timeScale().setVisibleLogicalRange({ from: count - INITIAL_VISIBLE_BARS, to: count + 5 });
      chart.priceScale("right").applyOptions({ autoScale: true });
    },
  };

  /** Each pane's height, for placing its legend at its top - re-read after a layout change or a resize. */
  const measurePanes = () => {
    const chart = chartRef.current;
    if (!chart) return;
    const heights = chart.panes().map((pane) => pane.getHeight());
    setPaneHeights((prev) => (prev.length === heights.length && prev.every((value, i) => value === heights[i]) ? prev : heights));
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() => requestAnimationFrame(measurePanes));
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const legend = legendRef.current;
    if (!legend) return;
    const observer = new ResizeObserver(() => setLegendHeight(Math.ceil(legend.getBoundingClientRect().height)));
    observer.observe(legend);
    return () => observer.disconnect();
  }, [hasBars]);

  // Keep the bars (and the lines over them) below the legend instead of under its text: the price scale's top
  // margin is the legend's height, plus room for a Sell label above the highest bar.
  const hasLabels = Boolean(activeStrategy?.signals.length) && !strategyHidden;
  const mainPaneHeight = paneHeights[0] ?? 0;
  useEffect(() => {
    const series = mainSeriesRef.current;
    if (!series) return;
    const reserved = legendHeight + 8 + (hasLabels ? 30 : 0);
    const top = mainPaneHeight > 0 ? Math.min(0.45, Math.max(0.08, reserved / mainPaneHeight)) : 0.1;
    series.priceScale().applyOptions({ scaleMargins: { top, bottom: hasVolume ? 0.25 : 0.08 } });
  }, [legendHeight, mainPaneHeight, hasLabels, hasVolume, chartType]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const created = new Map<string, ISeriesApi<"Line"> | ISeriesApi<"Histogram">>();
    const current = latestStudiesRef.current;
    const ownPanes = current.filter((study) => !study.overlay && study.lines.length > 0);
    for (const study of current) {
      const pane = study.overlay ? 0 : ownPanes.indexOf(study) + 1;
      let first: ISeriesApi<"Line"> | ISeriesApi<"Histogram"> | null = null;
      for (const line of study.lines) {
        const common = { priceLineVisible: false, lastValueVisible: pane > 0, title: "" };
        const series =
          line.kind === "histogram"
            ? chart.addSeries(HistogramSeries, { ...common, color: line.color }, pane)
            : chart.addSeries(
                LineSeries,
                line.style === "dots"
                  ? { ...common, color: line.color, lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 1.5, crosshairMarkerVisible: false }
                  : { ...common, color: line.color, lineWidth: line.lineWidth ?? (pane > 0 ? 1 : 2), crosshairMarkerVisible: false },
                pane
              );
        created.set(`${study.key}/${line.key}`, series);
        first ??= series;
      }
      // Headroom at the top of an oscillator pane for its legend row.
      if (first && pane > 0) first.priceScale().applyOptions({ scaleMargins: { top: 0.2, bottom: 0.08 } });
      for (const level of study.levels) {
        first?.createPriceLine({ price: level, color: cssToken("--text-faint", "#8b9bb0"), lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: "" });
      }
      // The pane's scale always spans its guide levels (RSI's 70/30), as TradingView's does - not just the data.
      if (first && study.levels.length) {
        const [low, high] = [Math.min(...study.levels), Math.max(...study.levels)];
        first.applyOptions({
          autoscaleInfoProvider: (original: () => AutoscaleInfo | null) => {
            const info = original();
            return info?.priceRange ? { ...info, priceRange: { minValue: Math.min(info.priceRange.minValue, low), maxValue: Math.max(info.priceRange.maxValue, high) } } : info;
          },
        });
      }
    }
    indicatorSeriesRef.current = created;
    return () => {
      const liveChart = chartRef.current;
      if (!liveChart) return;
      created.forEach((series) => liveChart.removeSeries(series));
      indicatorSeriesRef.current = new Map();
    };
  }, [layoutKey]);

  // Pane sizes on their own: a height change (fullscreen) must not rebuild the series and drop their data.
  useEffect(() => {
    const panes = chartRef.current?.panes() ?? [];
    panes[0]?.setStretchFactor(height);
    for (let i = 1; i < panes.length; i++) panes[i].setStretchFactor(OSCILLATOR_PANE_HEIGHT);
    requestAnimationFrame(measurePanes);
  }, [layoutKey, height]);

  useEffect(() => {
    for (const study of allStudies) {
      for (const line of study.lines) {
        const series = indicatorSeriesRef.current.get(`${study.key}/${line.key}`);
        if (!series) continue;
        series.applyOptions({ visible: !study.hidden });
        series.setData(
          kept.map((index) => {
            const value = line.values[index];
            if (value == null) return { time: times[index] };
            return line.kind === "histogram"
              ? { time: times[index], value, color: line.pointColors?.[index] ?? (value >= 0 ? line.color : line.negativeColor ?? line.color) }
              : { time: times[index], value, color: segmentColor(line, index) };
          })
        );
      }
    }

    const keptSet = new Set(kept);
    const labels: SignalLabel[] = (strategyHidden ? [] : activeStrategy?.signals ?? [])
      .filter((signal) => keptSet.has(signal.index))
      .map((signal) => ({
        time: times[signal.index],
        side: signal.side,
        anchor: signal.side === "BUY" ? bars[signal.index].low : bars[signal.index].high,
      }));
    const bands: FillPoint[][] = [];
    for (const study of allStudies) {
      const fill = study.fill;
      if (!fill || !study.overlay || study.hidden) continue;
      bands.push(
        kept.flatMap((index) => {
          const [from, to] = [fill.from[index], fill.to[index]];
          const color = typeof fill.colors === "string" ? fill.colors : fill.colors[index];
          return from == null || to == null || !color ? [] : [{ time: times[index], from, to, color }];
        })
      );
    }
    if (chartType === "hlcArea") {
      // TradingView's HLC area: shaded high->close above the close line, close->low below it.
      bands.push(kept.map((index) => ({ time: times[index], from: bars[index].high, to: bars[index].close, color: UP_FILL })));
      bands.push(kept.map((index) => ({ time: times[index], from: bars[index].close, to: bars[index].low, color: DOWN_FILL })));
    }
    overlayRef.current?.setData(labels, bands);
  }, [activeStrategy, strategyHidden, allStudies, bars, kept, times, layoutKey, chartType]);

  const legendIndex = hoverIndex ?? kept[kept.length - 1] ?? null;
  const legendBar = legendIndex !== null ? bars[legendIndex] : null;
  const prevClose = legendIndex !== null && legendIndex > 0 ? bars[legendIndex - 1].close : null;
  const legendChange = legendBar && prevClose !== null ? legendBar.close - prevClose : null;
  const legendIsUp = legendBar ? legendBar.close >= legendBar.open : true;
  const legendVolume = timeBased && legendIndex !== null ? candles[legendIndex]?.volume : undefined;

  /** A study's legend row: its title, each line's value on the hovered bar, and TradingView's eye / gear / x. */
  const studyRow = (study: ChartStudy) => (
    <div key={study.key} className={`tv-legend-row tv-study-row${study.hidden ? " hidden" : ""}`}>
      <span className="tv-study-title">{study.title}</span>
      {study.note && <span className="tv-study-note">{study.note}</span>}
      {legendIndex !== null &&
        !study.hidden &&
        study.lines.map((line) => {
          const value = line.values[legendIndex];
          return value == null ? null : (
            <strong key={line.key} style={{ color: line.pointColors?.[legendIndex] ?? line.color }}>
              {fmtPrice(value)}
            </strong>
          );
        })}
      {onStudyAction && (
        <span className="tv-study-actions">
          <button type="button" onClick={() => onStudyAction(study.key, "toggle")} aria-label={study.hidden ? `Show ${study.title}` : `Hide ${study.title}`} title={study.hidden ? "Show" : "Hide"}>
            {study.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
          </button>
          {!study.key.startsWith("strategy") && !study.note && (
            <button type="button" onClick={() => onStudyAction(study.key, "settings")} aria-label={`${study.title} settings`} title="Settings">
              <Settings2 size={13} />
            </button>
          )}
          <button type="button" onClick={() => onStudyAction(study.key, "remove")} aria-label={`Remove ${study.title}`} title="Remove">
            <X size={13} />
          </button>
        </span>
      )}
    </div>
  );
  const overlayStudies = allStudies.filter((study) => study.overlay || study.lines.length === 0);
  const paneTop = (pane: number) => paneHeights.slice(0, pane).reduce((total, value) => total + value + 1, 0);

  return (
    <div className={`tv-chart${canDraw && activeTool ? " drawing-mode" : ""}`} style={{ height: height + paneStudies.length * OSCILLATOR_PANE_HEIGHT }}>
      <div ref={containerRef} className="tv-chart-canvas" />
      {selected && canDraw && (
        <div className="drawing-toolbar" role="toolbar" aria-label={`${TOOL_LABEL[selected.tool]} options`}>
          <span>{TOOL_LABEL[selected.tool]}</span>
          {selected.tool !== "fibRetracement" && selected.tool !== "measure" &&
            STUDY_PALETTE.slice(0, 6).map((color) => (
              <button key={color} type="button" className={`drawing-swatch${selected.color === color ? " active" : ""}`} style={{ background: color }} onClick={() => updateSelected({ color })} aria-label={`Color ${color}`} aria-pressed={selected.color === color} />
            ))}
          {selected.tool === "text" && (
            <button type="button" onClick={() => onEditText?.(selected)} aria-label="Edit text" title="Edit text">
              <Pencil size={14} />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onDrawingsChange?.(drawings.filter((drawing) => drawing.id !== selected.id));
              select(null);
            }}
            aria-label="Delete drawing"
            title="Delete (Del)"
          >
            <Trash2 size={14} />
          </button>
        </div>
      )}
      {legendBar && (
        <div ref={legendRef} className={`tv-legend ${legendIsUp ? "up" : "down"}`}>
          <div className="tv-legend-row">
            {chartType === "kagi" ? (
              <>
                <span>Price</span>
                <strong>{fmtPrice(legendBar.close)}</strong>
              </>
            ) : (
              <>
                <span>O</span>
                <strong>{fmtPrice(legendBar.open)}</strong>
                <span>H</span>
                <strong>{fmtPrice(legendBar.high)}</strong>
                <span>L</span>
                <strong>{fmtPrice(legendBar.low)}</strong>
                <span>C</span>
                <strong>{fmtPrice(legendBar.close)}</strong>
              </>
            )}
            {legendChange !== null && prevClose !== null && prevClose !== 0 && (
              <strong>
                {legendChange >= 0 ? "+" : ""}
                {fmtPrice(legendChange)} ({legendChange >= 0 ? "+" : ""}
                {((legendChange / prevClose) * 100).toFixed(2)}%)
              </strong>
            )}
          </div>
          {quote && <QuoteBoxes {...quote} />}
          {hasVolume && legendVolume !== undefined && (
            <div className="tv-legend-row muted">
              <span>Vol</span>
              <strong>{legendVolume.toLocaleString("en-IN")}</strong>
            </div>
          )}
          {!legendCollapsed && overlayStudies.map(studyRow)}
          {overlayStudies.length > 0 && (
            <button
              type="button"
              className="tv-legend-toggle"
              onClick={() => setLegendCollapsed((collapsed) => !collapsed)}
              aria-expanded={!legendCollapsed}
              title={legendCollapsed ? "Show indicator legend" : "Hide indicator legend"}
            >
              {legendCollapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
              {legendCollapsed && <span>{overlayStudies.length} indicator{overlayStudies.length === 1 ? "" : "s"}</span>}
            </button>
          )}
        </div>
      )}
      {paneStudies.map((study, i) =>
        paneHeights.length > i + 1 ? (
          <div key={study.key} className="tv-legend tv-pane-legend" style={{ top: paneTop(i + 1) + 4 }}>
            {studyRow(study)}
          </div>
        ) : null
      )}
    </div>
  );
});
