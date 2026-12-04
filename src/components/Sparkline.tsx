import { useId } from "react";

/**
 * Minimal inline-SVG sparkline for a live LTP series accumulated this
 * session. When `filled` is true with a `baseline`, draws a TradingView-style
 * dual red/green baseline chart (emerald above baseline, rose below baseline).
 */
export function Sparkline({
  data,
  baseline,
  width = 96,
  height = 28,
  filled = false,
  dark = false,
  className = "",
}: {
  data: number[];
  baseline?: number | null;
  width?: number;
  height?: number;
  filled?: boolean;
  dark?: boolean;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");

  if (data.length < 2) {
    const single = data[0];
    const hasBase = single != null && baseline != null;
    const isUp = hasBase ? single >= baseline! : true;
    const upColor = dark ? "#10b981" : "#059669";
    const downColor = dark ? "#ef4444" : "#e11d48";
    const dotColor = isUp ? upColor : downColor;
    const midY = height / 2;
    const dotY = hasBase
      ? single === baseline
        ? midY
        : isUp
          ? Math.max(6, midY - 8)
          : Math.min(height - 6, midY + 8)
      : midY;

    return (
      <svg
        className={`block w-full overflow-visible ${filled ? "" : `sparkline sparkline-empty`} ${className}`}
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        preserveAspectRatio="none"
        aria-hidden
      >
        <line
          x1={0}
          y1={midY}
          x2={width}
          y2={midY}
          stroke={dark ? "rgba(148, 163, 184, 0.32)" : "rgba(100, 116, 139, 0.35)"}
          strokeWidth="1"
          strokeDasharray="2 3"
        />
        {hasBase && filled && (
          <>
            <line
              x1={0}
              y1={midY}
              x2={width - 6}
              y2={dotY}
              stroke={dotColor}
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeOpacity="0.7"
            />
            <circle cx={width - 6} cy={dotY} r="3.5" fill={dotColor} fillOpacity="0.28" />
            <circle cx={width - 6} cy={dotY} r="2" fill={dotColor} />
          </>
        )}
      </svg>
    );
  }

  const domain = baseline != null ? [...data, baseline] : data;
  const min = Math.min(...domain);
  const max = Math.max(...domain);
  const span = max - min || 1;
  const padY = filled ? 4 : 0;
  const innerH = Math.max(1, height - padY * 2);
  const toX = (index: number) => (index / (data.length - 1)) * width;
  const toY = (value: number) => padY + innerH - ((value - min) / span) * innerH;
  const points = data.map((value, index) => `${toX(index)},${toY(value)}`).join(" ");

  const last = data[data.length - 1];
  const base = baseline ?? data[0];
  const isUp = last >= base;
  const upColor = dark ? "#10b981" : "#059669";
  const downColor = dark ? "#ef4444" : "#e11d48";
  const strokeColor = isUp ? upColor : downColor;
  const lastX = toX(data.length - 1);
  const lastY = toY(last);
  const baseY = baseline != null ? toY(baseline) : null;
  const areaPoints = `0,${height} ${points} ${width},${height}`;

  if (filled) {
    const splitY = baseY ?? height;
    const upAreaPoints = `0,${splitY} ${points} ${width},${splitY}`;
    const downAreaPoints = `0,${splitY} ${points} ${width},${splitY}`;

    return (
      <svg
        className={`block w-full overflow-visible ${className}`}
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        preserveAspectRatio="none"
        aria-hidden
      >
        <defs>
          <linearGradient id={`${uid}-up`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={upColor} stopOpacity={dark ? "0.38" : "0.24"} />
            <stop offset="100%" stopColor={upColor} stopOpacity="0.02" />
          </linearGradient>
          <linearGradient id={`${uid}-down`} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor={downColor} stopOpacity={dark ? "0.38" : "0.24"} />
            <stop offset="100%" stopColor={downColor} stopOpacity="0.02" />
          </linearGradient>
          <linearGradient id={`${uid}-single`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity={dark ? "0.34" : "0.22"} />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
          </linearGradient>
          {baseY !== null && (
            <>
              <clipPath id={`${uid}-above`}>
                <rect x="0" y="0" width={width} height={Math.max(0, splitY)} />
              </clipPath>
              <clipPath id={`${uid}-below`}>
                <rect x="0" y={splitY} width={width} height={Math.max(0, height - splitY)} />
              </clipPath>
            </>
          )}
        </defs>

        {baseY !== null ? (
          <>
            <polygon points={upAreaPoints} fill={`url(#${uid}-up)`} clipPath={`url(#${uid}-above)`} />
            <polygon points={downAreaPoints} fill={`url(#${uid}-down)`} clipPath={`url(#${uid}-below)`} />
            <line
              x1={0}
              y1={baseY}
              x2={width}
              y2={baseY}
              stroke={dark ? "rgba(148, 163, 184, 0.35)" : "rgba(100, 116, 139, 0.45)"}
              strokeWidth="1"
              strokeDasharray="2 3"
            />
            <polyline
              points={points}
              fill="none"
              stroke={upColor}
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              clipPath={`url(#${uid}-above)`}
            />
            <polyline
              points={points}
              fill="none"
              stroke={downColor}
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              clipPath={`url(#${uid}-below)`}
            />
          </>
        ) : (
          <>
            <polygon points={areaPoints} fill={`url(#${uid}-single)`} />
            <polyline
              points={points}
              fill="none"
              stroke={strokeColor}
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}

        <circle cx={lastX} cy={lastY} r="3.5" fill={strokeColor} fillOpacity="0.28" />
        <circle cx={lastX} cy={lastY} r="2" fill={strokeColor} />
      </svg>
    );
  }

  return (
    <svg
      className={`sparkline ${isUp ? "up" : "down"} ${className}`}
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      aria-hidden
    >
      {baseY !== null && <line className="sparkline-base" x1={0} y1={baseY} x2={width} y2={baseY} />}
      <polyline points={points} />
    </svg>
  );
}
