import { useMemo, useState, type MouseEvent } from "react";
import type { BacktestEquityPointDto, BacktestMonthDto } from "../../../api/futuresApi";

/**
 * Backtest charts drawn as plain SVG - follows the app theme through CSS variables, scales to its container, and needs
 * no canvas (so it also renders in tests). The equity curve steps at each trade's exit, the same way the server
 * computes it; the drawdown band below shows how far equity sat under its running peak.
 */

const W = 1000;
const EQ_H = 240;
const DD_H = 90;
const PAD = { left: 8, right: 8, top: 14, bottom: 6 };

const money = (v: number) => `${v < 0 ? "-" : ""}₹${Math.abs(Math.round(v)).toLocaleString("en-IN")}`;
const day = (t: number) => new Date(t).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "2-digit", timeZone: "Asia/Kolkata" });

export function EquityChart({ points, capital }: { points: BacktestEquityPointDto[]; capital: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const geo = useMemo(() => {
    if (points.length < 2) return null;
    const t0 = points[0].time;
    const t1 = points[points.length - 1].time;
    const span = Math.max(1, t1 - t0);
    const lo = Math.min(capital, ...points.map((p) => p.equity));
    const hi = Math.max(capital, ...points.map((p) => p.equity));
    const pad = Math.max(1, (hi - lo) * 0.08);
    const yMin = lo - pad;
    const yMax = hi + pad;
    const ddMax = Math.max(0.0001, ...points.map((p) => p.drawdownPct));
    const x = (t: number) => PAD.left + ((t - t0) / span) * (W - PAD.left - PAD.right);
    const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin)) * (EQ_H - PAD.top - PAD.bottom);
    const yd = (pct: number) => 4 + (pct / ddMax) * (DD_H - 10);
    // Steps: equity holds until the next exit, then jumps.
    let line = `M ${x(points[0].time)} ${y(points[0].equity)}`;
    let dd = `M ${x(points[0].time)} 4`;
    for (let i = 1; i < points.length; i++) {
      line += ` H ${x(points[i].time)} V ${y(points[i].equity)}`;
      dd += ` H ${x(points[i].time)} V ${yd(points[i].drawdownPct)}`;
    }
    const end = x(points[points.length - 1].time);
    const area = `${line} V ${EQ_H} H ${x(points[0].time)} Z`;
    const ddArea = `${dd} V 4 H ${x(points[0].time)} Z`;
    const ticks = [yMin + (yMax - yMin) * 0.15, (yMin + yMax) / 2, yMax - (yMax - yMin) * 0.15];
    return { x, y, line, area, dd, ddArea, end, ticks, ddMax, baseY: y(capital), t0, t1 };
  }, [points, capital]);

  if (!geo) return <p className="bt-empty">No trades in this run - nothing to chart.</p>;
  const last = points[points.length - 1];
  const up = last.equity >= capital;
  const hovered = hover === null ? null : points[hover];

  const onMove = (event: MouseEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const fx = ((event.clientX - box.left) / box.width) * W;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(geo.x(points[i].time) - fx) < Math.abs(geo.x(points[best].time) - fx)) best = i;
    setHover(best);
  };

  return (
    <figure className={`bt-equity ${up ? "is-up" : "is-down"}`} aria-label={`Equity curve from ${money(capital)} to ${money(last.equity)}`}>
      <div className="bt-equity-tip" aria-live="polite">
        {hovered ? (
          <>
            <span>{day(hovered.time)}</span>
            <strong>{money(hovered.equity)}</strong>
            <em className={hovered.equity >= capital ? "up" : "down"}>{hovered.equity >= capital ? "+" : ""}{(((hovered.equity - capital) / capital) * 100).toFixed(2)}%</em>
            <span>Drawdown {hovered.drawdownPct.toFixed(2)}%</span>
            <span>{hovered.trades} trades</span>
          </>
        ) : (
          <span>Hover the chart for the equity on any date</span>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${EQ_H + DD_H + 18}`} preserveAspectRatio="none" onMouseMove={onMove} onMouseLeave={() => setHover(null)} role="img">
        <defs>
          <linearGradient id="bt-eq-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" className="bt-eq-stop-a" />
            <stop offset="100%" className="bt-eq-stop-b" />
          </linearGradient>
        </defs>
        {geo.ticks.map((v) => (
          <g key={v}>
            <line x1={0} x2={W} y1={geo.y(v)} y2={geo.y(v)} className="bt-grid" />
            <text x={W - 6} y={geo.y(v) - 4} className="bt-axis" textAnchor="end">{money(v)}</text>
          </g>
        ))}
        <line x1={0} x2={W} y1={geo.baseY} y2={geo.baseY} className="bt-base" />
        <path d={geo.area} fill="url(#bt-eq-fill)" />
        <path d={geo.line} className="bt-eq-line" />
        <g transform={`translate(0 ${EQ_H + 14})`}>
          <text x={6} y={-3} className="bt-axis">Drawdown (max {geo.ddMax.toFixed(1)}%)</text>
          <path d={geo.ddArea} className="bt-dd-area" />
          <path d={geo.dd} className="bt-dd-line" />
        </g>
        {hovered && (
          <g>
            <line x1={geo.x(hovered.time)} x2={geo.x(hovered.time)} y1={0} y2={EQ_H + DD_H + 18} className="bt-cross" />
            <circle cx={geo.x(hovered.time)} cy={geo.y(hovered.equity)} r={4.5} className="bt-dot" />
          </g>
        )}
      </svg>
      <figcaption>
        <span>{day(geo.t0)}</span>
        <span>{day(geo.t1)}</span>
      </figcaption>
    </figure>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Year rows x month columns, each cell the month's net as % of starting capital, coloured by size. */
export function MonthlyGrid({ months }: { months: BacktestMonthDto[] }) {
  if (!months.length) return <p className="bt-empty">No closed trades yet.</p>;
  const byKey = new Map(months.map((m) => [m.month, m]));
  const years = [...new Set(months.map((m) => m.month.slice(0, 4)))].sort();
  const scale = Math.max(0.5, ...months.map((m) => Math.abs(m.returnPct)));
  return (
    <div className="bt-months" role="table" aria-label="Monthly returns">
      <div className="bt-months-row head" role="row">
        <span role="columnheader">Year</span>
        {MONTHS.map((m) => <span key={m} role="columnheader">{m}</span>)}
        <span role="columnheader">Total</span>
      </div>
      {years.map((year) => {
        const total = months.filter((m) => m.month.startsWith(year)).reduce((s, m) => s + m.returnPct, 0);
        return (
          <div key={year} className="bt-months-row" role="row">
            <span role="rowheader" className="bt-year">{year}</span>
            {MONTHS.map((_, i) => {
              const m = byKey.get(`${year}-${String(i + 1).padStart(2, "0")}`);
              if (!m) return <span key={i} role="cell" className="bt-cell none">·</span>;
              const strength = Math.min(1, Math.abs(m.returnPct) / scale);
              return (
                <span
                  key={i}
                  role="cell"
                  className={`bt-cell ${m.returnPct >= 0 ? "pos" : "neg"}`}
                  style={{ ["--s" as string]: (0.15 + strength * 0.75).toFixed(2) }}
                  title={`${MONTHS[i]} ${year}: ${money(m.net)} · ${m.trades} trades, ${m.wins} won`}
                >
                  {m.returnPct > 0 ? "+" : ""}{m.returnPct.toFixed(1)}%
                </span>
              );
            })}
            <span role="cell" className={`bt-cell total ${total >= 0 ? "pos" : "neg"}`}>{total > 0 ? "+" : ""}{total.toFixed(1)}%</span>
          </div>
        );
      })}
    </div>
  );
}
