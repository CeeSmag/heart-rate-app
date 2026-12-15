// Results over time, one dot per measurement (T8.3). The list below it has the same numbers.
import { useState } from 'preact/hooks';
import type { MeasurementRecord } from '@services/storage.service';
import { formatDateTime } from '@ui/lib/format';

const MAX_POINTS = 30;
const WIDTH = 340;
const HEIGHT = 120;
/** Space for the labels on the left and for half a dot everywhere else. */
const LEFT = 34;
const PAD = 10;

export function TrendChart({ records }: { records: readonly MeasurementRecord[] }) {
  const [picked, setPicked] = useState<number | null>(null);
  const shown = records.slice(0, MAX_POINTS).reverse();
  if (shown.length < 2) return null;

  const bpms = shown.map((r) => r.bpm);
  const low = Math.min(...bpms);
  const high = Math.max(...bpms);
  // At least 10 BPM high, so that small everyday differences do not look dramatic.
  const spare = Math.max(0, 10 - (high - low)) / 2;
  const y = (bpm: number) =>
    PAD + ((high + spare - bpm) / (high - low + 2 * spare)) * (HEIGHT - 2 * PAD);
  const x = (i: number) => LEFT + PAD + (i / (shown.length - 1)) * (WIDTH - LEFT - 2 * PAD);

  const pick = (event: PointerEvent) => {
    const box = (event.currentTarget as SVGElement).getBoundingClientRect();
    const at = ((event.clientX - box.left) / box.width) * WIDTH;
    const i = Math.round((at - x(0)) / (x(1) - x(0)));
    setPicked(shown[Math.min(shown.length - 1, Math.max(0, i))]?.id ?? null);
  };
  const point = shown.find((r) => r.id === picked) ?? shown.at(-1);

  return (
    <figure class="trend">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`Last ${shown.length} results, from ${low} to ${high} BPM`}
        onPointerDown={pick}
        onPointerMove={pick}
      >
        {[...new Set([high, low])].map((bpm) => (
          <g key={bpm}>
            <line x1={LEFT} x2={WIDTH} y1={y(bpm)} y2={y(bpm)} class="trend-grid" />
            <text x={LEFT - 6} y={y(bpm)} dy="0.35em" text-anchor="end">
              {bpm}
            </text>
          </g>
        ))}
        <polyline points={shown.map((r, i) => `${x(i)},${y(r.bpm)}`).join(' ')} />
        {shown.map((r, i) => (
          <circle
            key={r.id}
            cx={x(i)}
            cy={y(r.bpm)}
            r={r === point ? 6 : 4}
            class={r === point ? 'picked' : ''}
          />
        ))}
      </svg>
      {point && (
        <figcaption>
          {point.bpm} BPM, {formatDateTime(point.createdAt)}
        </figcaption>
      )}
    </figure>
  );
}
