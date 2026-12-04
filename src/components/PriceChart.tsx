const VIEW_WIDTH = 600;

/**
 * Minimal inline-SVG area chart for a live LTP series - no charting library
 * needed for a single line + gradient fill + one dashed reference line.
 * Colored by whether the series has moved up or down relative to
 * `referenceValue` (previous close) when given, else relative to its own
 * first point.
 */
export function PriceChart({
  data,
  referenceValue,
  height = 220,
}: {
  data: number[];
  referenceValue?: number | null;
  height?: number;
}) {
  if (data.length < 2) {
    return (
      <div className="price-chart-empty" style={{ height }}>
        Collecting live ticks…
      </div>
    );
  }

  const domainValues = referenceValue != null ? [...data, referenceValue] : data;
  const min = Math.min(...domainValues);
  const max = Math.max(...domainValues);
  const span = max - min || 1;
  const pad = span * 0.1;
  const domainMin = min - pad;
  const domainMax = max + pad;
  const domainSpan = domainMax - domainMin || 1;

  const toX = (index: number) => (index / (data.length - 1)) * VIEW_WIDTH;
  const toY = (value: number) => height - ((value - domainMin) / domainSpan) * height;

  const linePoints = data.map((value, index) => `${toX(index)},${toY(value)}`).join(" ");
  const areaPoints = `0,${height} ${linePoints} ${VIEW_WIDTH},${height}`;

  const last = data[data.length - 1];
  const baseline = referenceValue ?? data[0];
  const isUp = last >= baseline;
  const lineColor = isUp ? "var(--primary)" : "var(--danger)";

  return (
    <svg
      className="price-chart"
      viewBox={`0 0 ${VIEW_WIDTH} ${height}`}
      preserveAspectRatio="none"
      width="100%"
      height={height}
    >
      <defs>
        <linearGradient id="price-chart-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: lineColor, stopOpacity: 0.22 }} />
          <stop offset="100%" style={{ stopColor: lineColor, stopOpacity: 0 }} />
        </linearGradient>
      </defs>

      {referenceValue != null && (
        <>
          <line
            x1={0}
            x2={VIEW_WIDTH}
            y1={toY(referenceValue)}
            y2={toY(referenceValue)}
            className="price-chart-reference"
          />
          <text x={4} y={toY(referenceValue) - 4} className="price-chart-reference-label">
            Prev close {referenceValue.toFixed(2)}
          </text>
        </>
      )}

      <polygon points={areaPoints} fill="url(#price-chart-fill)" />
      <polyline points={linePoints} fill="none" style={{ stroke: lineColor, strokeWidth: 2 }} />
    </svg>
  );
}
