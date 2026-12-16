// How a result came about, step by step, for the advanced page (T7.15, implementation-plan.md
// §10.6). Replays the samples through the real pipeline, so it cannot disagree with the result.
import { defaultConfig, type AppConfig } from '../config';
import { median } from '../imageProcessing/index';
import type { FrameSample, HrEstimate, MeasurementOutcome } from '../types';
import type { WindowTrace } from './analyzeWindow';
import { HrPipeline } from './hrPipeline';

export interface Explanation {
  /** Samples since the finger was put on. */
  samples: FrameSample[];
  /** Every analysed window in order, never empty. */
  windows: WindowTrace[];
  /** Index of the window that represents the measurement best. */
  typical: number;
  /** Number of windows with enough quality. */
  accepted: number;
  /** Median of the accepted windows, not rounded, or `null` if none was accepted. */
  median: number | null;
  outcome: MeasurementOutcome;
}

/** Returns `null` if no window could be analysed. */
export function explainMeasurement(
  all: readonly FrameSample[],
  cfg: AppConfig = defaultConfig,
): Explanation | null {
  const traces = new Map<HrEstimate, WindowTrace>();
  const pipeline = new HrPipeline(cfg, (trace) => traces.set(trace.estimate, trace));
  for (const s of all) pipeline.push(s);

  // Windows from before the finger was lifted are in `traces`, but no longer count.
  const windows = pipeline.windows.flatMap((estimate) => traces.get(estimate) ?? []);
  if (windows.length === 0) return null;

  const startedAt = pipeline.startedAt ?? Infinity;
  const isAccepted = ({ estimate }: WindowTrace) => estimate.quality.sqi >= cfg.quality.accept;
  const accepted = windows.filter(isAccepted);
  const middle = accepted.length > 0 ? median(accepted.map((w) => w.estimate.bpm)) : null;

  /** Lower is better. */
  const rank = (w: WindowTrace) =>
    middle !== null && isAccepted(w)
      ? Math.abs(w.estimate.bpm - middle)
      : 1000 - w.estimate.quality.sqi;
  const ranks = windows.map(rank);

  return {
    samples: all.filter((s) => s.t >= startedAt),
    windows,
    typical: ranks.indexOf(Math.min(...ranks)),
    accepted: accepted.length,
    median: middle,
    outcome: pipeline.finalize(),
  };
}
