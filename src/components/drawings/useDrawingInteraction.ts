import { useEffect, useRef, useState, type RefObject } from "react";
import type { IChartApi, ISeriesApi, SeriesType } from "lightweight-charts";
import type { DrawingsOverlay } from "./DrawingsOverlay";
import { TOOL_POINTS, hitDistance, logicalToTime, timeToLogical, type Anchor, type Drawing, type DrawingTool, type Point } from "./geometry";

const HIT_PX = 6;
const HANDLE_PX = 8;
/** A press that moves further than this before release is a drag-to-draw, not a click. */
const DRAG_PX = 6;

type Bar = { open: number; high: number; low: number; close: number };

interface Options {
  chartRef: RefObject<IChartApi | null>;
  seriesRef: RefObject<ISeriesApi<SeriesType> | null>;
  containerRef: RefObject<HTMLDivElement | null>;
  overlayRef: RefObject<DrawingsOverlay | null>;
  /** Chart time of each bar on screen, ascending. */
  barTimes: number[];
  /** The bar at each of those times - what the magnet snaps to. */
  barValues: Bar[];
  drawings: Drawing[];
  activeTool: DrawingTool | null;
  magnet: boolean;
  enabled: boolean;
  onChange: (next: Drawing[]) => void;
  /** A drawing was placed - TradingView goes back to the cursor afterwards. */
  onPlaced: (drawing: Drawing) => void;
  newColor: string;
}

/**
 * TradingView's drawing interaction on the price pane: with a tool picked, click-click (or press-drag-release)
 * places it; with the cursor, a click selects a drawing, dragging a handle moves that anchor and dragging the
 * line moves the whole drawing; Delete removes the selected one, Escape cancels. The chart's own pan/zoom is paused
 * only while a drawing is being placed or dragged.
 */
export function useDrawingInteraction(options: Options) {
  const latest = useRef(options);
  latest.current = options;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  /** What's on screen but not committed yet: a drawing being placed or dragged. */
  const draftRef = useRef<Drawing | null>(null);
  const pendingRef = useRef<{ tool: DrawingTool; a: Anchor; down: Point; id: string } | null>(null);
  const dragRef = useRef<{ id: string; handle: number | null; start: Anchor; original: Drawing } | null>(null);

  const toPoint = (anchor: Anchor): Point | null => {
    const { chartRef, seriesRef, barTimes } = latest.current;
    const chart = chartRef.current;
    const series = seriesRef.current;
    const logical = timeToLogical(anchor.time, barTimes);
    if (!chart || !series || logical === null) return null;
    const x = chart.timeScale().logicalToCoordinate(logical as never);
    const y = series.priceToCoordinate(anchor.price);
    return x === null || y === null ? null : { x, y };
  };

  const toAnchor = (point: Point): Anchor | null => {
    const { chartRef, seriesRef, barTimes, barValues, magnet } = latest.current;
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series) return null;
    const logical = chart.timeScale().coordinateToLogical(point.x);
    const price = series.coordinateToPrice(point.y);
    if (logical === null || price === null) return null;
    const index = Math.round(logical);
    // Magnet: onto the nearest bar, at whichever of its open/high/low/close is closest to the pointer.
    if (magnet && index >= 0 && index < barTimes.length) {
      const bar = barValues[index];
      const nearest = [bar.open, bar.high, bar.low, bar.close].reduce((best, value) => (Math.abs(value - price) < Math.abs(best - price) ? value : best));
      return { time: barTimes[index], price: nearest };
    }
    const time = logicalToTime(logical, barTimes);
    return time === null ? null : { time, price };
  };

  const barsBetween = (a: Anchor, b: Anchor) => {
    const [la, lb] = [timeToLogical(a.time, latest.current.barTimes), timeToLogical(b.time, latest.current.barTimes)];
    return la === null || lb === null ? null : lb - la;
  };

  const render = () => {
    const { overlayRef, drawings } = latest.current;
    const draft = draftRef.current;
    const list = draft ? [...drawings.filter((drawing) => drawing.id !== draft.id), draft] : drawings;
    overlayRef.current?.setData(list, draft?.id ?? selectedRef.current, toPoint, barsBetween);
  };

  const setPanZoom = (on: boolean) => latest.current.chartRef.current?.applyOptions({ handleScroll: on, handleScale: on });

  /**
   * Pointer position relative to the price pane - null outside it (axes, indicator panes) unless `anywhere`: once
   * a drawing is being placed or dragged, the pointer may wander off the pane and still count, as on TradingView.
   */
  const panePoint = (event: PointerEvent, anywhere = false): Point | null => {
    const container = latest.current.containerRef.current;
    const chart = latest.current.chartRef.current;
    if (!container || !chart) return null;
    const rect = container.getBoundingClientRect();
    const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    const size = chart.paneSize(0);
    if (anywhere) return { x: Math.min(Math.max(point.x, 0), size.width), y: Math.min(Math.max(point.y, 0), size.height) };
    return point.x >= 0 && point.y >= 0 && point.x <= size.width && point.y <= size.height ? point : null;
  };

  /** The drawing under the pointer (the selected one's handles first), and which handle. */
  const hit = (point: Point): { drawing: Drawing; handle: number | null } | null => {
    const { drawings, chartRef } = latest.current;
    const width = chartRef.current?.paneSize(0).width ?? 0;
    const selected = drawings.find((drawing) => drawing.id === selectedRef.current);
    if (selected && selected.tool !== "horizontalLine") {
      const pts = selected.points.map(toPoint);
      const handle = pts.findIndex((p) => p !== null && Math.hypot(p.x - point.x, p.y - point.y) <= HANDLE_PX);
      if (handle !== -1) return { drawing: selected, handle };
    }
    let best: { drawing: Drawing; distance: number } | null = null;
    for (const drawing of [...drawings].reverse()) {
      const pts = drawing.points.map(toPoint);
      if (pts.some((p) => p === null)) continue;
      const distance = hitDistance(drawing.tool, pts as Point[], point, width);
      if (distance <= HIT_PX && (!best || distance < best.distance)) best = { drawing, distance };
    }
    return best && { drawing: best.drawing, handle: null };
  };

  const finishPlacing = (b: Anchor) => {
    const pending = pendingRef.current;
    if (!pending) return;
    const drawing: Drawing = { id: pending.id, tool: pending.tool, points: [pending.a, b], color: latest.current.newColor };
    pendingRef.current = null;
    draftRef.current = null;
    setPanZoom(true);
    latest.current.onChange([...latest.current.drawings, drawing]);
    setSelectedId(drawing.id);
    latest.current.onPlaced(drawing);
  };

  const onDown = (event: PointerEvent) => {
    const { enabled, activeTool, drawings } = latest.current;
    if (!enabled || event.button !== 0) return;
    const point = panePoint(event);
    if (!point) return;
    const anchor = toAnchor(point);
    if (!anchor) return;

    if (activeTool) {
      event.preventDefault();
      event.stopPropagation();
      if (pendingRef.current) {
        finishPlacing(anchor);
        return;
      }
      const id = `${activeTool}-${Date.now().toString(36)}`;
      if (TOOL_POINTS[activeTool] === 1) {
        const drawing: Drawing = { id, tool: activeTool, points: [anchor], color: latest.current.newColor, ...(activeTool === "text" ? { text: "" } : {}) };
        latest.current.onChange([...drawings, drawing]);
        setSelectedId(id);
        latest.current.onPlaced(drawing);
        return;
      }
      setPanZoom(false);
      pendingRef.current = { tool: activeTool, a: anchor, down: point, id };
      draftRef.current = { id, tool: activeTool, points: [anchor, anchor], color: latest.current.newColor };
      render();
      return;
    }

    const found = hit(point);
    if (!found) {
      if (selectedRef.current) setSelectedId(null);
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    setSelectedId(found.drawing.id);
    setPanZoom(false);
    dragRef.current = { id: found.drawing.id, handle: found.handle, start: anchor, original: found.drawing };
    latest.current.containerRef.current?.setPointerCapture?.(event.pointerId);
  };

  const onMove = (event: PointerEvent) => {
    const pending = pendingRef.current;
    const drag = dragRef.current;
    const point = panePoint(event, Boolean(pending || drag));
    if (pending && point) {
      const anchor = toAnchor(point);
      if (anchor) {
        draftRef.current = { id: pending.id, tool: pending.tool, points: [pending.a, anchor], color: latest.current.newColor };
        render();
      }
      return;
    }
    if (drag && point) {
      const anchor = toAnchor(point);
      if (!anchor) return;
      const { original } = drag;
      const points =
        drag.handle !== null
          ? original.points.map((p, i) => (i === drag.handle ? anchor : p))
          : original.points.map((p) => ({ time: p.time + anchor.time - drag.start.time, price: p.price + anchor.price - drag.start.price }));
      draftRef.current = { ...original, points };
      render();
      return;
    }
    if (!latest.current.activeTool && point && latest.current.enabled) latest.current.containerRef.current?.classList.toggle("over-drawing", hit(point) !== null);
  };

  const onUp = (event: PointerEvent) => {
    const pending = pendingRef.current;
    if (pending) {
      // Press-drag-release places it in one go; a plain click waits for the second click.
      const point = panePoint(event, true);
      if (point && Math.hypot(point.x - pending.down.x, point.y - pending.down.y) > DRAG_PX) {
        const anchor = toAnchor(point);
        if (anchor) finishPlacing(anchor);
      }
      return;
    }
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    setPanZoom(true);
    const moved = draftRef.current;
    draftRef.current = null;
    if (moved) latest.current.onChange(latest.current.drawings.map((drawing) => (drawing.id === moved.id ? moved : drawing)));
    else render();
  };

  const onKey = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest("input, textarea, select, [contenteditable='true'], .modal-card")) return;
    if (event.key === "Escape") {
      if (pendingRef.current) dropPending();
      else if (selectedRef.current) setSelectedId(null);
    }
    if ((event.key === "Delete" || event.key === "Backspace") && selectedRef.current) {
      event.preventDefault();
      latest.current.onChange(latest.current.drawings.filter((drawing) => drawing.id !== selectedRef.current));
      setSelectedId(null);
    }
  };
  const dropPending = () => {
    pendingRef.current = null;
    draftRef.current = null;
    setPanZoom(true);
    render();
  };

  // The listeners are attached once; each call goes to this render's handlers, which see the latest props.
  const handlers = useRef({ onDown, onMove, onUp, onKey, dropPending });
  handlers.current = { onDown, onMove, onUp, onKey, dropPending };

  const { containerRef } = options;
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const down = (event: PointerEvent) => handlers.current.onDown(event);
    const move = (event: PointerEvent) => handlers.current.onMove(event);
    const up = (event: PointerEvent) => handlers.current.onUp(event);
    const key = (event: KeyboardEvent) => handlers.current.onKey(event);
    // Capture phase throughout: the chart handles these events on its own canvases and may stop them there.
    container.addEventListener("pointerdown", down, { capture: true });
    window.addEventListener("pointermove", move, { capture: true });
    window.addEventListener("pointerup", up, { capture: true });
    window.addEventListener("keydown", key);
    return () => {
      container.removeEventListener("pointerdown", down, { capture: true });
      window.removeEventListener("pointermove", move, { capture: true });
      window.removeEventListener("pointerup", up, { capture: true });
      window.removeEventListener("keydown", key);
    };
  }, [containerRef]);

  // Switching tools (or turning drawing off) drops a half-placed drawing.
  useEffect(() => {
    if (pendingRef.current && pendingRef.current.tool !== options.activeTool) handlers.current.dropPending();
  }, [options.activeTool]);

  // Redraw whenever the drawings, the selection or the bars under them change.
  useEffect(render);

  const selected = options.drawings.find((drawing) => drawing.id === selectedId) ?? null;
  return { selected, select: setSelectedId };
}
