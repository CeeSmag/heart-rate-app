// Messages between the main thread and the DSP worker (T5.3, IMPLEMENTATION_PLAN.md §7).
import type { AppConfig } from '@core/config';
import type { FrameSample, MeasurementOutcome, PipelineUpdate } from '@core/types';

export type ToWorker =
  /** Must come first, once. A worker serves a single measurement. */
  | { type: 'init'; config: AppConfig }
  | { type: 'samples'; batch: FrameSample[] }
  | { type: 'finalize' };

export type FromWorker =
  /** Answers every `samples` message. The waveform buffer is transferred, not copied. */
  | { type: 'update'; update: PipelineUpdate }
  /** Answers `finalize`. */
  | { type: 'outcome'; outcome: MeasurementOutcome }
  | { type: 'error'; message: string };
