import type {
  IChartApiBase,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  SeriesAttachedParameter,
  SeriesType,
  Time,
} from "lightweight-charts";

export interface SignalLabel {
  time: Time;
  side: "BUY" | "SELL";
  /** Price the label's pointer touches - the bar's low for a BUY, its high for a SELL. */
  anchor: number;
}

export interface FillPoint {
  time: Time;
  from: number;
  to: number;
  color: string;
}

type DrawTarget = Parameters<IPrimitivePaneRenderer["draw"]>[0];

const BUY_COLOR = "#26a69a";
const SELL_COLOR = "#ef5350";
const LABEL_HEIGHT = 20;
const POINTER = 6;
const GAP = 4;

/**
 * Draws a strategy's signals the way TradingView does - filled "Buy"
 * labels under the bar and "Sell" labels over it, each with a pointer to
 * the bar (Pine's `shape.labelup` / `shape.labeldown`) - plus the shaded
 * band between price and an indicator line (Pine's `fill()`), e.g.
 * Supertrend's green/red trend highlight.
 *
 * It's a series primitive, so it's painted inside the chart's own render
 * loop and stays glued to the candles through every pan, zoom and
 * price-scale drag.
 */
export class SignalOverlay implements ISeriesPrimitive<Time> {
  private chart: IChartApiBase<Time> | null = null;
  private series: ISeriesApi<SeriesType, Time> | null = null;
  private requestUpdate: (() => void) | null = null;
  private labels: SignalLabel[] = [];
  private bands: FillPoint[][] = [];
  private readonly views: IPrimitivePaneView[] = [
    { zOrder: () => "bottom", renderer: () => ({ draw: (target) => this.drawFills(target) }) },
    { zOrder: () => "top", renderer: () => ({ draw: (target) => this.drawLabels(target) }) },
  ];

  attached({ chart, series, requestUpdate }: SeriesAttachedParameter<Time>): void {
    this.chart = chart;
    this.series = series;
    this.requestUpdate = requestUpdate;
  }

  detached(): void {
    this.chart = null;
    this.series = null;
    this.requestUpdate = null;
  }

  /** `bands`: each one a separately shaded region (e.g. Supertrend's trend fill, HLC area's two halves). */
  setData(labels: SignalLabel[], bands: FillPoint[][]): void {
    this.labels = labels;
    this.bands = bands;
    this.requestUpdate?.();
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this.views;
  }

  private x(time: Time): number | null {
    return this.chart?.timeScale().timeToCoordinate(time) ?? null;
  }

  private y(price: number): number | null {
    return this.series?.priceToCoordinate(price) ?? null;
  }

  private drawFills(target: DrawTarget): void {
    target.useMediaCoordinateSpace(({ context: ctx }) => {
      for (const fills of this.bands) this.drawBand(ctx, fills);
    });
  }

  private drawBand(ctx: CanvasRenderingContext2D, fills: FillPoint[]): void {
    for (let i = 1; i < fills.length; i++) {
      const prev = fills[i - 1];
      const cur = fills[i];
      // A color change is a trend flip - leave a break there, like the line itself.
      if (prev.color !== cur.color) continue;
      const [x0, x1] = [this.x(prev.time), this.x(cur.time)];
      const [a0, a1, b0, b1] = [this.y(prev.from), this.y(cur.from), this.y(prev.to), this.y(cur.to)];
      if (x0 === null || x1 === null || a0 === null || a1 === null || b0 === null || b1 === null) continue;
      ctx.fillStyle = cur.color;
      ctx.beginPath();
      ctx.moveTo(x0, a0);
      ctx.lineTo(x1, a1);
      ctx.lineTo(x1, b1);
      ctx.lineTo(x0, b0);
      ctx.closePath();
      ctx.fill();
    }
  }

  private drawLabels(target: DrawTarget): void {
    target.useMediaCoordinateSpace(({ context: ctx }) => {
      ctx.font = "600 11px Inter, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (const label of this.labels) {
        const x = this.x(label.time);
        const anchorY = this.y(label.anchor);
        if (x === null || anchorY === null) continue;

        const isBuy = label.side === "BUY";
        const text = isBuy ? "Buy" : "Sell";
        const width = Math.ceil(ctx.measureText(text).width) + 14;
        const tipY = isBuy ? anchorY + GAP : anchorY - GAP;
        const boxTop = isBuy ? tipY + POINTER : tipY - POINTER - LABEL_HEIGHT;
        const baseY = isBuy ? boxTop : boxTop + LABEL_HEIGHT;

        ctx.fillStyle = isBuy ? BUY_COLOR : SELL_COLOR;
        ctx.beginPath();
        ctx.moveTo(x, tipY);
        ctx.lineTo(x + POINTER, baseY);
        ctx.lineTo(x - POINTER, baseY);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.roundRect(x - width / 2, boxTop, width, LABEL_HEIGHT, 3);
        ctx.fill();

        ctx.fillStyle = "#ffffff";
        ctx.fillText(text, x, boxTop + LABEL_HEIGHT / 2 + 0.5);
      }
    });
  }
}
