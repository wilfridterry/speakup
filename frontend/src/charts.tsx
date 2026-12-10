import { useState } from "react";

/** Small, dependency-free SVG charts. One measure per chart (no dual axes, no legends needed),
 *  thin marks in the accent color, recessive axes, value on tap/hover. */

const W = 320;

type Fmt = (v: number) => string;
const plain: Fmt = (v) => String(Math.round(v * 10) / 10);

/** Weekly trend: a 2px line with markers; gaps where there is no data. */
export function TrendLine({
  values,
  labels,
  format = plain,
  min,
  max,
  target,
  targetLabel,
}: {
  values: (number | null)[];
  labels: string[];
  format?: Fmt;
  min?: number;
  max?: number;
  target?: number;
  targetLabel?: string;
}) {
  const [sel, setSel] = useState<number | null>(null);
  const H = 110;
  const pad = { l: 6, r: 6, t: 18, b: 18 };
  const nums = values.filter((v): v is number => v !== null);
  if (nums.length === 0) return <div className="chart-empty">Пока нет данных</div>;
  const lo = min ?? Math.min(...nums, target ?? Infinity) * 0.9;
  const hi = max ?? Math.max(...nums, target ?? -Infinity) * 1.05;
  const x = (i: number) => pad.l + (i * (W - pad.l - pad.r)) / Math.max(values.length - 1, 1);
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo || 1)) * (H - pad.t - pad.b);

  // split into segments at gaps
  const segs: string[] = [];
  let cur: string[] = [];
  values.forEach((v, i) => {
    if (v === null) {
      if (cur.length) segs.push(cur.join(" "));
      cur = [];
    } else cur.push(`${x(i)},${y(v)}`);
  });
  if (cur.length) segs.push(cur.join(" "));
  const lastI = values.map((v, i) => (v === null ? -1 : i)).reduce((a, b) => Math.max(a, b), -1);
  const shown = sel ?? lastI;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" onPointerLeave={() => setSel(null)}>
      {target !== undefined && (
        <>
          <line x1={pad.l} x2={W - pad.r} y1={y(target)} y2={y(target)} className="chart-target" />
          <text x={pad.l} y={y(target) - 4} className="chart-axis">
            {targetLabel ?? format(target)}
          </text>
        </>
      )}
      <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} className="chart-baseline" />
      {segs.map((pts, i) =>
        pts.includes(" ") ? <polyline key={i} points={pts} className="chart-line" /> : null,
      )}
      {values.map((v, i) =>
        v === null ? null : (
          <circle key={i} cx={x(i)} cy={y(v)} r={i === shown ? 5 : 3.5} className="chart-dot" />
        ),
      )}
      {shown >= 0 && values[shown] !== null && (
        <text
          x={Math.min(Math.max(x(shown), 20), W - 20)}
          y={y(values[shown] as number) - 9}
          textAnchor="middle"
          className="chart-value"
        >
          {format(values[shown] as number)}
        </text>
      )}
      <text x={pad.l} y={H - 4} className="chart-axis">
        {labels[0]}
      </text>
      <text x={W - pad.r} y={H - 4} textAnchor="end" className="chart-axis">
        {labels[labels.length - 1]}
      </text>
      {/* wide invisible hit targets */}
      {values.map((_, i) => (
        <rect
          key={i}
          x={x(i) - W / values.length / 2}
          y={0}
          width={W / values.length}
          height={H}
          fill="transparent"
          onPointerEnter={() => setSel(i)}
          onPointerDown={() => setSel(i)}
        >
          <title>
            {labels[i]}: {values[i] === null ? "нет данных" : format(values[i] as number)}
          </title>
        </rect>
      ))}
    </svg>
  );
}

/** Counts per period (forecast, weekly totals): thin bars anchored to the baseline. */
export function Bars({ values, labels, format = plain }: { values: number[]; labels: string[]; format?: Fmt }) {
  const [sel, setSel] = useState<number | null>(null);
  const H = 100;
  const pad = { t: 16, b: 18 };
  const hi = Math.max(...values, 1);
  const slot = W / values.length;
  const bw = Math.max(Math.min(slot - 4, 22), 3);
  const maxI = values.indexOf(Math.max(...values));
  const shown = sel ?? maxI;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" onPointerLeave={() => setSel(null)}>
      <line x1={0} x2={W} y1={H - pad.b} y2={H - pad.b} className="chart-baseline" />
      {values.map((v, i) => {
        const h = (v / hi) * (H - pad.t - pad.b);
        const x = i * slot + (slot - bw) / 2;
        return (
          <g key={i} onPointerEnter={() => setSel(i)} onPointerDown={() => setSel(i)}>
            <rect x={i * slot} y={0} width={slot} height={H} fill="transparent" />
            {v > 0 && (
              <path
                className={`chart-bar ${i === shown ? "sel" : ""}`}
                d={`M${x},${H - pad.b} v${-Math.max(h - 3, 0)} q0,-3 3,-3 h${bw - 6} q3,0 3,3 v${Math.max(h - 3, 0)} z`}
              />
            )}
            <title>
              {labels[i]}: {format(v)}
            </title>
          </g>
        );
      })}
      {values[shown] > 0 && (
        <text
          x={Math.min(Math.max(shown * slot + slot / 2, 14), W - 14)}
          y={H - pad.b - (values[shown] / hi) * (H - pad.t - pad.b) - 5}
          textAnchor="middle"
          className="chart-value"
        >
          {format(values[shown])}
        </text>
      )}
      <text x={0} y={H - 4} className="chart-axis">
        {labels[0]}
      </text>
      <text x={W} y={H - 4} textAnchor="end" className="chart-axis">
        {labels[labels.length - 1]}
      </text>
    </svg>
  );
}

/** Ranked horizontal bars with the value written at the end (HTML: wraps long labels nicely). */
export function RankBars({
  rows,
  max,
}: {
  rows: { label: string; value: number; text: string; note?: string }[];
  max?: number;
}) {
  const hi = max ?? Math.max(...rows.map((r) => r.value), 1);
  return (
    <div className="rank-bars">
      {rows.map((r) => (
        <div key={r.label} className="rank-row">
          <div className="rank-label">
            <span>{r.label}</span>
            <b>{r.text}</b>
          </div>
          <div className="rank-track">
            <i style={{ width: `${Math.max((r.value / hi) * 100, 2)}%` }} />
          </div>
          {r.note && <div className="muted small">{r.note}</div>}
        </div>
      ))}
    </div>
  );
}

/** Activity calendar: one column per week, Monday on top; darker = more done that day. */
export function Heatmap({ days }: { days: { date: string; n: number }[] }) {
  const [sel, setSel] = useState<{ date: string; n: number } | null>(null);
  if (!days.length) return null;
  const first = new Date(days[0].date);
  const offset = (first.getDay() + 6) % 7; // Monday = 0
  const cells = [...Array(offset).fill(null), ...days];
  const weeks = Math.ceil(cells.length / 7);
  const levels = [0, 1, 15, 40, 80];
  const level = (n: number) => levels.filter((l) => n >= l).length - 1;
  const C = 12,
    G = 3;
  return (
    <div>
      <svg viewBox={`0 0 ${weeks * (C + G)} ${7 * (C + G)}`} className="chart heatmap">
        {cells.map((d, i) =>
          d ? (
            <rect
              key={i}
              x={Math.floor(i / 7) * (C + G)}
              y={(i % 7) * (C + G)}
              width={C}
              height={C}
              rx={3}
              className={`hm l${level(d.n)}`}
              onPointerEnter={() => setSel(d)}
              onPointerDown={() => setSel(d)}
            >
              <title>
                {d.date}: {d.n}
              </title>
            </rect>
          ) : null,
        )}
      </svg>
      <div className="muted small">
        {sel
          ? `${new Date(sel.date).toLocaleDateString("ru-RU", { day: "numeric", month: "long" })}: ${sel.n} действий`
          : "Каждая клетка — день (сверху вниз пн → вс), чем насыщеннее цвет, тем больше занятий"}
      </div>
    </div>
  );
}
