// Streaming heart rate pipeline: FrameSamples in, live estimates and a final result out
// (T5.1-T5.2, IMPLEMENTATION_PLAN.md §5.1). Create a new one for each measurement.
import { ALGORITHM_VERSION, defaultConfig, type AppConfig } from '../config';
import { interpolateLinearly, iqr, mean, median } from '../imageProcessing/index';
import { measureTiming, RingBuffer } from '../dsp/index';
import { FingerDetector } from './fingerDetector';
import type { FrameSample, HrEstimate, MeasurementOutcome, PipelineUpdate } from '../types';
import { analyzeWindow, conditionSignal, type WindowTrace } from './analyzeWindow';

const MAX_FPS = 60;
const FPS_WINDOW = 60;
/** Extra signal filtered in front of the displayed waveform, to keep edge effects out of view. */
const WAVEFORM_LEAD_SEC = 1;

export class HrPipeline {
  private readonly detector: FingerDetector;
  private readonly frameTimes = new RingBuffer(FPS_WINDOW);
  private readonly t: RingBuffer;
  private readonly r: RingBuffer;
  private readonly clipRatio: RingBuffer;

  private finger: PipelineUpdate['finger'] = { present: false };
  private fingerSince: number | null = null;
  private frames = 0;
  private nextWindowEnd = 0;
  private estimates: HrEstimate[] = [];

  constructor(
    private readonly cfg: AppConfig = defaultConfig,
    private readonly onWindow: (trace: WindowTrace) => void = () => {},
  ) {
    const capacity = cfg.timing.bufferSec * MAX_FPS;
    this.detector = new FingerDetector(cfg.finger);
    this.t = new RingBuffer(capacity);
    this.r = new RingBuffer(capacity);
    this.clipRatio = new RingBuffer(capacity);
  }

  push(s: FrameSample): void {
    if (s.t <= (this.frameTimes.latest() ?? -Infinity)) return;
    this.frameTimes.push(s.t);

    this.finger = this.detector.push(s);
    if (!this.finger.present) {
      if (this.fingerSince !== null) this.clear();
      return;
    }

    const { calibrationSec, windowSec, hopSec } = this.cfg.timing;
    if (this.fingerSince === null) {
      this.fingerSince = s.t;
      this.nextWindowEnd = s.t + (calibrationSec + windowSec) * 1000;
    }
    this.frames++;
    this.t.push(s.t);
    this.r.push(s.r);
    this.clipRatio.push(s.clipRatio);

    while (s.t >= this.nextWindowEnd) {
      const trace = this.analyze(this.nextWindowEnd);
      if (trace) {
        this.estimates.push(trace.estimate);
        this.onWindow(trace);
      }
      this.nextWindowEnd += hopSec * 1000;
    }
  }

  /** Estimates since the finger was last put on, accepted or not. */
  get windows(): readonly HrEstimate[] {
    return this.estimates;
  }

  /** Time of the first frame with the finger on, or `null` while there is no finger. */
  get startedAt(): number | null {
    return this.fingerSince;
  }

  /** Current state for the UI. The waveform is sampled at `signal.resampleHz`. */
  update(): PipelineUpdate {
    return {
      finger: this.finger,
      fingerSec: this.fingerSec(),
      fps: measureTiming(this.frameTimes.toArray()).fps,
      waveformTail: this.waveformTail(),
      latest: this.estimates.at(-1),
    };
  }

  /** Combine the accepted estimates (steps 14-15). */
  finalize(): MeasurementOutcome {
    const { minAccepted, highSqi, highIqr, mediumSqi } = this.cfg.result;
    const accepted = this.estimates.filter((e) => e.quality.sqi >= this.cfg.quality.accept);
    if (accepted.length < minAccepted) {
      const enoughWindows = this.estimates.length >= minAccepted;
      return { result: null, reason: enoughWindows ? 'low-quality' : 'insufficient-data' };
    }

    const bpms = accepted.map((e) => e.bpm);
    const sqiMean = mean(accepted.map((e) => e.quality.sqi));
    const steady = sqiMean >= highSqi && iqr(bpms) <= highIqr;
    const durationSec = this.fingerSec();
    return {
      result: {
        bpm: Math.round(median(bpms)),
        confidence: steady ? 'high' : sqiMean >= mediumSqi ? 'medium' : 'low',
        sqiMean,
        durationSec,
        fpsMean: (this.frames - 1) / durationSec,
        estimates: this.estimates,
        algorithmVersion: ALGORITHM_VERSION,
      },
    };
  }

  private fingerSec(): number {
    return this.fingerSince === null ? 0 : ((this.t.latest() ?? 0) - this.fingerSince) / 1000;
  }

  /** The finger was lifted: what follows is a new measurement. */
  private clear(): void {
    this.fingerSince = null;
    this.frames = 0;
    this.estimates = [];
    this.t.clear();
    this.r.clear();
    this.clipRatio.clear();
  }

  private analyze(endT: number): WindowTrace | null {
    const t = this.t.toArray();
    const from = t.findIndex((v) => v >= endT - this.cfg.timing.windowSec * 1000);
    const after = t.findIndex((v) => v > endT);
    const to = after === -1 ? t.length : after;
    if (from === -1 || from >= to) return null;
    return analyzeWindow(
      t.slice(from, to),
      this.r.toArray().slice(from, to),
      this.clipRatio.toArray().slice(from, to),
      this.cfg,
    );
  }

  private waveformTail(): Float32Array {
    const { waveformSec } = this.cfg.ui;
    const { resampleHz } = this.cfg.signal;
    const t = this.t.toArray();
    const start = (t.at(-1) ?? 0) - (waveformSec + WAVEFORM_LEAD_SEC) * 1000;
    const from = Math.max(
      0,
      t.findIndex((v) => v >= start),
    );
    const { x } = interpolateLinearly(t.slice(from), this.r.toArray().slice(from), resampleHz);
    if (x.length < resampleHz) return new Float32Array(0);
    return Float32Array.from(
      conditionSignal(x, this.cfg).filtered.slice(-waveformSec * resampleHz),
    );
  }
}
