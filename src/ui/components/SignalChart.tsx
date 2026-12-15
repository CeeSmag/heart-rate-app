// Line graph of one processing step (T7.16). Touching it shows the value at that point.
import { useState } from 'preact/hooks';

const WIDTH = 340;
const HEIGHT = 150;
const LEFT = 44;
const RIGHT = WIDTH - 8;
const TOP = 10;
const BOTTOM = HEIGHT - 24;

type Numbers = ArrayLike<number>;

interface Props {
  label: string;
  /** Name of the horizontal axis. */
  axis: string;
  x: Numbers;
  y: Numbers;
  formatY: (value: number) => string;
  formatX?: (value: number) => string;
  /** Fixed ends of the vertical axis. By default the smallest and largest value. */
  range?: [number, number];
  /** Marked stretch of the horizontal axis. */
  band?: [number, number];
  /** Second line on the same axes, drawn dashed. */
  curve?: Numbers;
  points?: { x: number; y: number; ring?: boolean; picked?: boolean }[];
  /** Dashed lines across the graph. */
  atX?: number;
  atY?: number;
  /** Without the line, only the points are drawn. */
  line?: boolean;
}

function ticks(from: number, to: number): number[] {
  const step = [1, 2, 5, 10, 20, 50, 100].find((s) => (to - from) / s <= 6) ?? 200;
  const first = Math.ceil(from / step - 1e-6) * step;
  return Array.from(
    { length: Math.floor((to - first) / step + 1e-6) + 1 },
    (_, i) => first + i * step,
  );
}

export function SignalChart(props: Props) {
  const {
    label,
    axis,
    x,
    y,
    formatY,
    formatX = String,
    band,
    curve,
    points = [],
    atX,
    atY,
  } = props;
  const [picked, setPicked] = useState<number | null>(null);

  const from = x[0] ?? 0;
  const to = x[x.length - 1] ?? 1;
  let [low, high] = props.range ?? [Infinity, -Infinity];
  if (!props.range) {
    for (let i = 0; i < y.length; i++) {
      low = Math.min(low, y[i] ?? low);
      high = Math.max(high, y[i] ?? high);
    }
  }
  const toX = (v: number) => LEFT + ((v - from) / (to - from || 1)) * (RIGHT - LEFT);
  const toY = (v: number) => BOTTOM - ((v - low) / (high - low || 1)) * (BOTTOM - TOP);
  const path = (values: Numbers) =>
    Array.from(values, (v, i) => `${toX(x[i] ?? 0).toFixed(1)},${toY(v).toFixed(1)}`).join(' ');

  const pick = (event: PointerEvent) => {
    const box = (event.currentTarget as SVGElement).getBoundingClientRect();
    const at =
      from +
      ((((event.clientX - box.left) / box.width) * WIDTH - LEFT) / (RIGHT - LEFT)) * (to - from);
    let nearest = 0;
    for (let i = 1; i < x.length; i++) {
      if (Math.abs((x[i] ?? 0) - at) < Math.abs((x[nearest] ?? 0) - at)) nearest = i;
    }
    setPicked(nearest);
  };
  const pickedX = picked === null ? undefined : x[picked];
  const pickedY = picked === null ? undefined : y[picked];

  return (
    <figure class="chart">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={label}
        onPointerDown={pick}
        onPointerMove={pick}
        onPointerLeave={() => setPicked(null)}
      >
        {band && (
          <rect
            class="chart-band"
            x={toX(band[0])}
            y={TOP}
            width={toX(band[1]) - toX(band[0])}
            height={BOTTOM - TOP}
          />
        )}
        {[low, high].map((v) => (
          <g key={v}>
            <line class="chart-grid" x1={LEFT} x2={RIGHT} y1={toY(v)} y2={toY(v)} />
            <text x={LEFT - 6} y={toY(v)} dy="0.35em" text-anchor="end">
              {formatY(v)}
            </text>
          </g>
        ))}
        {ticks(from, to).map((v) => (
          <text key={v} x={toX(v)} y={HEIGHT - 6} text-anchor="middle">
            {v}
          </text>
        ))}
        {atY !== undefined && (
          <line class="chart-mark" x1={LEFT} x2={RIGHT} y1={toY(atY)} y2={toY(atY)} />
        )}
        {props.line !== false && <polyline class="chart-line" points={path(y)} />}
        {curve && <polyline class="chart-mark" points={path(curve)} />}
        {atX !== undefined && (
          <line class="chart-mark" x1={toX(atX)} x2={toX(atX)} y1={TOP} y2={BOTTOM} />
        )}
        {points.map((p) => (
          <circle
            key={p.x}
            class={`chart-point ${p.ring ? 'ring' : ''} ${p.picked ? 'picked' : ''}`}
            cx={toX(p.x)}
            cy={toY(p.y)}
            r={p.picked ? 6 : 4.5}
          />
        ))}
        {pickedX !== undefined && pickedY !== undefined && (
          <g class="chart-cursor">
            <line x1={toX(pickedX)} x2={toX(pickedX)} y1={TOP} y2={BOTTOM} />
            <circle cx={toX(pickedX)} cy={toY(pickedY)} r="4" />
          </g>
        )}
      </svg>
      <figcaption>
        {pickedX !== undefined && pickedY !== undefined
          ? `${axis} ${formatX(pickedX)}: ${formatY(pickedY)}`
          : axis}
      </figcaption>
    </figure>
  );
}
