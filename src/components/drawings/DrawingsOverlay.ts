import type { IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesPrimitive, SeriesAttachedParameter, Time } from "lightweight-charts";
import { extendToEdge, fibPrices, measureText, type Anchor, type Drawing, type Point } from "./geometry";

type DrawTarget = Parameters<IPrimitivePaneRenderer["draw"]>[0];

/** Where an anchor sits on screen - supplied by the chart, which knows the bars (and how to place a future time). */
export type AnchorToPoint = (anchor: Anchor) => Point | null;

const HANDLE_RADIUS = 5;

function withAlpha(hex: string, alpha: number): string {
  const value = hex.replace("#", "");
  if (value.length !== 6) return hex;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Paints the chart's drawings (and the one being placed) inside the chart's own render loop, so they stay glued to
 * the bars through every pan, zoom and price-scale change - like the signal labels.
 */
export class DrawingsOverlay implements ISeriesPrimitive<Time> {
  private requestUpdate: (() => void) | null = null;
  private drawings: Drawing[] = [];
  private selectedId: string | null = null;
  private toPoint: AnchorToPoint = () => null;
  /** Bars between two anchors, for the measure tool's label. */
  private barsBetween: (a: Anchor, b: Anchor) => number | null = () => null;
  private readonly views: IPrimitivePaneView[] = [{ zOrder: () => "top", renderer: () => ({ draw: (target) => this.draw(target) }) }];

  attached({ requestUpdate }: SeriesAttachedParameter<Time>): void {
    this.requestUpdate = requestUpdate;
  }

  detached(): void {
    this.requestUpdate = null;
  }

  setData(drawings: Drawing[], selectedId: string | null, toPoint: AnchorToPoint, barsBetween: (a: Anchor, b: Anchor) => number | null): void {
    this.drawings = drawings;
    this.selectedId = selectedId;
    this.toPoint = toPoint;
    this.barsBetween = barsBetween;
    this.requestUpdate?.();
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this.views;
  }

  private draw(target: DrawTarget): void {
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      for (const drawing of this.drawings) {
        const pts = drawing.points.map(this.toPoint);
        if (pts.some((point) => point === null)) continue;
        this.drawOne(ctx, drawing, pts as Point[], mediaSize.width, mediaSize.height);
        if (drawing.id === this.selectedId) this.drawHandles(ctx, drawing, pts as Point[], mediaSize.width);
      }
    });
  }

  private drawOne(ctx: CanvasRenderingContext2D, drawing: Drawing, pts: Point[], width: number, height: number): void {
    const [a, b] = pts;
    const color = drawing.color;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    ctx.setLineDash([]);
    ctx.font = "500 11px Inter, -apple-system, sans-serif";
    ctx.textBaseline = "middle";
    const segment = (from: Point, to: Point) => {
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    };
    const priceTag = (y: number, price: number) => {
      const text = price.toFixed(2);
      const w = ctx.measureText(text).width + 10;
      ctx.fillStyle = color;
      ctx.fillRect(width - w - 2, y - 9, w, 18);
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "left";
      ctx.fillText(text, width - w + 3, y + 0.5);
    };

    switch (drawing.tool) {
      case "trendLine":
        segment(a, b);
        break;
      case "ray":
        segment(a, extendToEdge(a, b, width, height));
        break;
      case "extendedLine":
        segment(extendToEdge(b, a, width, height), extendToEdge(a, b, width, height));
        break;
      case "horizontalLine":
        segment({ x: 0, y: a.y }, { x: width, y: a.y });
        priceTag(a.y, drawing.points[0].price);
        break;
      case "horizontalRay":
        segment(a, { x: width, y: a.y });
        priceTag(a.y, drawing.points[0].price);
        break;
      case "verticalLine":
        segment({ x: a.x, y: 0 }, { x: a.x, y: height });
        break;
      case "rectangle":
        ctx.fillStyle = withAlpha(color, 0.12);
        ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
        ctx.lineWidth = 1;
        ctx.strokeRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
        break;
      case "fibRetracement": {
        const [left, right] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
        const levels = fibPrices(drawing.points[0], drawing.points[1]);
        const ys = levels.map((level) => this.toPoint({ time: drawing.points[0].time, price: level.price })?.y ?? null);
        ctx.lineWidth = 1;
        levels.forEach((level, i) => {
          const y = ys[i];
          if (y === null) return;
          const next = ys[i + 1];
          if (next != null) {
            ctx.fillStyle = withAlpha(level.color, 0.1);
            ctx.fillRect(left, Math.min(y, next), right - left, Math.abs(next - y));
          }
          ctx.strokeStyle = level.color;
          segment({ x: left, y }, { x: right, y });
          ctx.fillStyle = level.color;
          ctx.textAlign = "right";
          ctx.fillText(`${level.level} (${level.price.toFixed(2)})`, left - 4, y);
        });
        ctx.strokeStyle = withAlpha("#787b86", 0.6);
        ctx.setLineDash([4, 4]);
        segment(a, b);
        break;
      }
      case "measure": {
        const up = drawing.points[1].price >= drawing.points[0].price;
        const tone = up ? "#2962ff" : "#f23645";
        ctx.fillStyle = withAlpha(tone, 0.14);
        ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
        ctx.strokeStyle = tone;
        ctx.lineWidth = 1;
        segment({ x: (a.x + b.x) / 2, y: a.y }, { x: (a.x + b.x) / 2, y: b.y });
        segment({ x: a.x, y: (a.y + b.y) / 2 }, { x: b.x, y: (a.y + b.y) / 2 });
        const text = measureText(drawing.points[0], drawing.points[1], this.barsBetween(drawing.points[0], drawing.points[1]));
        const w = ctx.measureText(text).width + 14;
        const boxY = up ? Math.min(a.y, b.y) - 26 : Math.max(a.y, b.y) + 6;
        ctx.fillStyle = tone;
        ctx.beginPath();
        ctx.roundRect((a.x + b.x) / 2 - w / 2, boxY, w, 20, 3);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "center";
        ctx.fillText(text, (a.x + b.x) / 2, boxY + 10.5);
        break;
      }
      case "text":
        ctx.font = "600 13px Inter, -apple-system, sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
        ctx.fillText(drawing.text || "Text", a.x, a.y);
        break;
    }
  }

  private drawHandles(ctx: CanvasRenderingContext2D, drawing: Drawing, pts: Point[], width: number): void {
    // A horizontal line's single anchor sits under the price tag; show its handle mid-pane instead.
    const handles = drawing.tool === "horizontalLine" ? [{ x: width / 2, y: pts[0].y }] : pts;
    ctx.setLineDash([]);
    ctx.lineWidth = 2;
    for (const point of handles) {
      ctx.beginPath();
      ctx.arc(point.x, point.y, HANDLE_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = drawing.color;
      ctx.stroke();
    }
  }
}
