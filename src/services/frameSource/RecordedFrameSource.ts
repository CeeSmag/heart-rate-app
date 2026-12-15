// Replays recorded samples as if they came from the camera (T4.7).
import { defaultConfig } from '@core/config';
import { measureTiming } from '@core/dsp/index';
import type { FrameSample, FrameSource, SourceInfo } from '@core/types';

const COLUMNS = ['t', 'r', 'g', 'b', 'rStd', 'clipRatio'] as const;

/** Parse the CSV written by the spike recorder and used in `datasets/`. */
export function parseSamplesCsv(csv: string): FrameSample[] {
  const [header = '', ...lines] = csv.trim().split(/\r?\n/);
  const names = header.split(',').map((name) => name.trim());
  const missing = COLUMNS.filter((c) => !names.includes(c));
  if (missing.length > 0) throw new Error(`CSV is missing column(s): ${missing.join(', ')}`);

  return lines.map((line, i) => {
    const cells = line.split(',');
    const read = (column: (typeof COLUMNS)[number]) => {
      const cell = cells[names.indexOf(column)]?.trim();
      const value = cell ? Number(cell) : NaN;
      if (!Number.isFinite(value)) throw new Error(`CSV line ${i + 2}: "${column}" is no number`);
      return value;
    };
    return {
      t: read('t'),
      r: read('r'),
      g: read('g'),
      b: read('b'),
      rStd: read('rStd'),
      clipRatio: read('clipRatio'),
    };
  });
}

/**
 * - `realtime`: samples arrive at their recorded pace after `start()` resolves.
 * - `fast`: every sample is delivered before `start()` resolves.
 */
export type ReplayMode = 'realtime' | 'fast';

export class RecordedFrameSource implements FrameSource {
  readonly kind: FrameSource['kind'] = 'recorded';
  private session = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly samples: readonly FrameSample[],
    private readonly mode: ReplayMode = 'realtime',
  ) {}

  async start(onSample: (s: FrameSample) => void): Promise<SourceInfo> {
    void this.stop();
    const { samples } = this;
    const session = this.session;

    if (this.mode === 'fast') {
      for (const s of samples) {
        if (session !== this.session) break;
        onSample(s);
      }
    } else {
      const startedAt = performance.now();
      const t0 = samples[0]?.t ?? 0;
      let i = 0;
      const deliverDue = () => {
        const now = t0 + performance.now() - startedAt;
        while (session === this.session) {
          const s = samples[i];
          if (!s) return;
          if (s.t > now) {
            this.timer = setTimeout(deliverDue, s.t - now);
            return;
          }
          i++;
          onSample(s);
        }
      };
      this.timer = setTimeout(deliverDue, 0);
    }

    return {
      width: defaultConfig.roi.size,
      height: defaultConfig.roi.size,
      torch: 'unsupported',
      nominalFps: measureTiming(Float64Array.from(samples, (s) => s.t)).fps,
    };
  }

  async stop(): Promise<void> {
    this.session++;
    clearTimeout(this.timer);
  }
}
