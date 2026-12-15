// Plain line plot for the debug page (T7.13).
import { useEffect, useRef } from 'preact/hooks';

interface Props {
  label: string;
  y: Float64Array;
  /** Start the vertical axis at zero instead of the smallest value. */
  fromZero?: boolean;
  /** Vertical line at this share of the width, 0..1. */
  marker?: number | undefined;
}

export function Plot({ label, y, fromZero, marker }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx || y.length < 2) return;
    const width = (el.width = el.clientWidth * devicePixelRatio);
    const height = (el.height = el.clientHeight * devicePixelRatio);
    const min = fromZero ? 0 : y.reduce((a, b) => Math.min(a, b), Infinity);
    const max = y.reduce((a, b) => Math.max(a, b), -Infinity);
    const scale = (height - 4) / (max - min || 1);

    ctx.lineWidth = 1.5 * devicePixelRatio;
    ctx.strokeStyle = getComputedStyle(el).color;
    ctx.beginPath();
    y.forEach((v, i) => ctx.lineTo((i / (y.length - 1)) * width, height - 2 - (v - min) * scale));
    ctx.stroke();
    if (marker !== undefined) {
      ctx.setLineDash([4 * devicePixelRatio, 4 * devicePixelRatio]);
      ctx.beginPath();
      ctx.moveTo(marker * width, 0);
      ctx.lineTo(marker * width, height);
      ctx.stroke();
    }
  }, [y, fromZero, marker]);

  return (
    <figure class="debug-plot">
      <figcaption>{label}</figcaption>
      <canvas ref={canvas} />
    </figure>
  );
}
