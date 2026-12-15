// Scrolling pulse wave (T7.5). Samples arrive in batches about ten times per second; the line
// slides by one batch in between, so it moves evenly.
import { useEffect, useRef } from 'preact/hooks';

const FRAME_MS = 1000 / 30;
const LINE_WIDTH = 2.5;
/** Smallest signal shown at full height, so that noise does not look like a pulse. */
const MIN_AMPLITUDE = 0.002;

interface Props {
  samples: Float32Array;
  sampleHz: number;
  /** Length of the visible window. */
  seconds: number;
}

export function WaveformCanvas({ samples, sampleHz, seconds }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tail = useRef({ samples, at: 0, batchMs: 0 });

  useEffect(() => {
    const at = performance.now();
    tail.current = { samples, at, batchMs: Math.min(200, at - tail.current.at) };
  }, [samples]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const slide = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const span = sampleHz * seconds;
    let amplitude = MIN_AMPLITUDE;
    let drawnAt = 0;
    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw);
      if (now - drawnAt < FRAME_MS - 2) return;
      drawnAt = now;

      const width = Math.round(el.clientWidth * devicePixelRatio);
      const height = Math.round(el.clientHeight * devicePixelRatio);
      if (el.width !== width || el.height !== height) Object.assign(el, { width, height });
      ctx.clearRect(0, 0, width, height);

      const { samples: y, at, batchMs } = tail.current;
      if (y.length < 2) return;
      const peak = y.reduce((max, v) => Math.max(max, Math.abs(v)), MIN_AMPLITUDE);
      amplitude += 0.15 * (peak - amplitude);

      const behind = slide ? (Math.max(0, batchMs - (now - at)) / 1000) * sampleHz : 0;
      const lineWidth = LINE_WIDTH * devicePixelRatio;
      const half = height / 2 - lineWidth;
      ctx.beginPath();
      y.forEach((v, i) => {
        const x = width * (1 - (y.length - 1 - i - behind) / span);
        ctx.lineTo(x, height / 2 - half * Math.max(-1, Math.min(1, v / amplitude)));
      });
      ctx.lineWidth = lineWidth;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = getComputedStyle(el).color;
      ctx.stroke();
    });
    return () => cancelAnimationFrame(frame);
  }, [sampleHz, seconds]);

  return <canvas ref={canvas} class="waveform" aria-hidden="true" />;
}
