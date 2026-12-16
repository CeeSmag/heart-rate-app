// Runs a measurement: camera, torch, worker, wake lock and timers around the state machine
// (T6.3, IMPLEMENTATION_PLAN.md §8). The UI reads the signals and calls start/cancel/close.
import { computed, signal } from '@preact/signals';
import { defaultConfig, type AppConfig } from '@core/config';
import type {
  CameraPicture,
  FrameSample,
  FrameSource,
  MeasurementOutcome,
  MeasurementResult,
  PipelineUpdate,
  SourceInfo,
} from '@core/types';
import { DspClient, type DspClientOptions } from '@services/dspClient';
import {
  CameraInUseError,
  FingerTimeoutError,
  LowFrameRateError,
  mapMediaError,
  WorkerError,
} from '@services/errors';
import { CameraFrameSource } from '@services/frameSource/CameraFrameSource';
import { keepScreenOn } from '@services/wakeLock.service';
import { transition, type MeasurementEvent, type MeasurementState } from './measurementMachine';

/** No frames for this long means the camera was taken away, e.g. by a call or another app. */
const FRAME_STALL_MS = 3000;
const FINALIZE_TIMEOUT_MS = 5000;

/** What is left of a measurement once it has ended, however it ended. */
export interface FinishedSession {
  source: FrameSource['kind'];
  info: SourceInfo;
  /** Brightness values, kept in memory only and never stored (§10.6). */
  samples: FrameSample[];
  /** One picture from the start of the measurement, for the step-by-step page. Memory only too. */
  picture: CameraPicture | null;
  /** At least one window could be analysed, so there is something to explain. */
  analyzed: boolean;
  /** `result`, `retry`, `error`, or `idle` if it was cancelled. */
  end: MeasurementState;
}

export interface ControllerOptions {
  config?: AppConfig;
  createClient?: (options: DspClientOptions) => Pick<DspClient, 'push' | 'finalize' | 'close'>;
  keepScreenOn?: typeof keepScreenOn;
  onResult?: (result: MeasurementResult, info: SourceInfo) => void;
  /** Development only, see devRecording.ts. */
  onSessionEnd?: (session: FinishedSession) => void;
}

interface Session {
  source: FrameSource;
  client: ReturnType<NonNullable<ControllerOptions['createClient']>>;
  letSleep: Promise<() => Promise<void>>;
  info: SourceInfo | null;
  samples: FrameSample[];
  picture: CameraPicture | null;
}

type Timer = ReturnType<typeof setTimeout>;

export class MeasurementController {
  private readonly _state = signal<MeasurementState>({ name: 'idle' });
  private readonly _update = signal<PipelineUpdate | null>(null);
  private readonly _sample = signal<FrameSample | null>(null);
  private readonly _info = signal<SourceInfo | null>(null);

  private readonly _finished = signal<FinishedSession | null>(null);
  readonly config: AppConfig;

  readonly state = computed(() => this._state.value);
  /** Finger, live heart rate and waveform, about ten times per second while the camera is on. */
  readonly update = computed(() => this._update.value);
  readonly sample = computed(() => this._sample.value);
  readonly info = computed(() => this._info.value);
  /** The latest measurement, until the next one starts. */
  readonly finished = computed(() => this._finished.value);
  /** Share of the measuring time that is done, 0..1. Back to 0 when the finger is lifted. */
  readonly progress = computed(() => {
    const { calibrationSec, measurementSec } = this.config.timing;
    const measured = (this._update.value?.fingerSec ?? 0) - calibrationSec;
    return Math.min(1, Math.max(0, measured / measurementSec));
  });

  private session: Session | null = null;
  /** Resolves once the camera of the previous session is free again. */
  private released: Promise<unknown> = Promise.resolve();
  private stateTimer: Timer | undefined;
  private sessionTimer: Timer | undefined;
  private stallTimer: Timer | undefined;

  constructor(private readonly options: ControllerOptions = {}) {
    this.config = options.config ?? defaultConfig;
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('pagehide', this.cancel);
  }

  /** Ignored while a measurement is running. */
  start(source: FrameSource = new CameraFrameSource()): void {
    if (this.send({ type: 'START' })) void this.open(source);
  }

  readonly cancel = (): void => {
    this.send({ type: 'CANCEL' });
  };

  /** Leave the result, retry or error screen. */
  close(): void {
    this.send({ type: 'CLOSE' });
  }

  /** Release everything. The controller cannot be used afterwards. */
  dispose(): void {
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('pagehide', this.cancel);
    this.cancel();
  }

  private readonly onVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden') this.cancel();
  };

  private async open(source: FrameSource): Promise<void> {
    const ifCurrent =
      <T>(fn: (value: T) => void) =>
      (value: T) => {
        if (this.session === session) fn(value);
      };
    const createClient = this.options.createClient ?? ((options) => new DspClient(options));
    const session: Session = {
      source,
      client: createClient({
        config: this.config,
        onUpdate: ifCurrent((update) => this.onUpdate(update)),
        onError: ifCurrent((error) => this.send({ type: 'FAIL', error })),
      }),
      letSleep: (this.options.keepScreenOn ?? keepScreenOn)(),
      info: null,
      samples: [],
      picture: null,
    };
    this.session = session;
    this._finished.value = null;

    try {
      await this.released;
      if (this.session !== session) return;
      const info = await source.start(ifCurrent((sample) => this.onSample(session, sample)));
      if (this.session !== session || this._state.value.name !== 'requesting') return;
      session.info = info;
      this._info.value = info;
      const { maxSessionSec } = this.config.ui;
      this.sessionTimer = setTimeout(() => this.send({ type: 'DONE' }), maxSessionSec * 1000);
      this.watchForStall();
      this.send({ type: 'READY' });
    } catch (e) {
      if (this.session === session) this.send({ type: 'FAIL', error: mapMediaError(e) });
    }
  }

  private onSample(session: Session, sample: FrameSample): void {
    const { name } = this._state.value;
    if (name === 'finalizing' || name === 'stopping') return; // a late frame, the camera is closing
    this._sample.value = sample;
    session.samples.push(sample);
    session.client.push(sample);
    this.watchForStall();
  }

  private onUpdate(update: PipelineUpdate): void {
    this._update.value = update;
    if (!update.finger.present) {
      this.send({ type: 'FINGER_OFF' });
      return;
    }
    const { calibrationSec, measurementSec } = this.config.timing;
    this.send({ type: 'FINGER_ON' });
    if (update.fingerSec >= calibrationSec) this.send({ type: 'CALIBRATED' });
    if (update.fingerSec >= calibrationSec + measurementSec) this.send({ type: 'DONE' });
  }

  private watchForStall(): void {
    clearTimeout(this.stallTimer);
    this.stallTimer = setTimeout(() => {
      const error = new CameraInUseError('The camera stopped sending frames.');
      this.send({ type: 'FAIL', error });
    }, FRAME_STALL_MS);
  }

  /** Returns false if the event was ignored. */
  private send(event: MeasurementEvent): boolean {
    const next = transition(this._state.value, event);
    if (next === this._state.value) return false;
    clearTimeout(this.stateTimer);
    this._state.value = next;
    this.enter(next);
    return true;
  }

  private enter(state: MeasurementState): void {
    switch (state.name) {
      case 'waitingFinger':
        this.stateTimer = setTimeout(() => {
          this.send({ type: 'FAIL', error: new FingerTimeoutError('No finger on the camera.') });
        }, this.config.ui.fingerTimeoutSec * 1000);
        break;
      case 'finalizing':
        this.releaseCamera();
        this.finalize();
        break;
      case 'stopping':
        this.releaseCamera();
        void this.released.then(() => this.send({ type: 'STOPPED' }));
        break;
      case 'result':
      case 'retry':
      case 'error':
        if (state.name === 'result' && this.session?.info) {
          this.options.onResult?.(state.result, this.session.info);
        }
        this.releaseCamera();
        this.endSession(state);
        break;
      case 'idle':
        this.endSession(state);
        break;
      case 'requesting': // see open()
      case 'calibrating':
        break;
      case 'measuring':
        if (this.session) this.session.picture = takePicture(this.session.source);
        break;
    }
  }

  private finalize(): void {
    const { session } = this;
    if (!session) return;
    this.stateTimer = setTimeout(() => {
      this.send({ type: 'FAIL', error: new WorkerError('The result took too long.') });
    }, FINALIZE_TIMEOUT_MS);

    session.client.finalize().then(
      (outcome) => {
        if (this.session !== session) return;
        const fps = this._update.value?.fps ?? 0;
        if (outcome.result === null && fps < this.config.signal.minFps) {
          const error = new LowFrameRateError(`Only ${fps.toFixed(0)} frames per second.`);
          this.send({ type: 'FAIL', error });
        } else {
          this.send({ type: 'OUTCOME', outcome: limitConfidence(outcome, session) });
        }
      },
      (e: unknown) => {
        if (this.session !== session) return;
        this.send({ type: 'FAIL', error: new WorkerError(String(e), { cause: e }) });
      },
    );
  }

  /** Torch off, camera and screen free. Safe in every state, also while the camera is opening. */
  private releaseCamera(): void {
    clearTimeout(this.sessionTimer);
    clearTimeout(this.stallTimer);
    const { session } = this;
    if (!session) return;
    this.released = Promise.allSettled([
      session.source.stop(),
      session.letSleep.then((letSleep) => letSleep()),
    ]);
  }

  private endSession(end: MeasurementState): void {
    const { session } = this;
    if (!session) return;
    this.session = null;
    session.client.close();
    const analyzed = this._update.value?.latest !== undefined;
    this._update.value = null;
    this._sample.value = null;
    this._info.value = null;
    const { source, info, samples, picture } = session;
    if (!info) return;
    this._finished.value = { source: source.kind, info, samples, picture, analyzed, end };
    this.options.onSessionEnd?.(this._finished.value);
  }
}

/** The picture only explains the measurement, so a problem with it must not end the measurement. */
function takePicture(source: FrameSource): CameraPicture | null {
  try {
    return source.takePicture?.() ?? null;
  } catch {
    return null;
  }
}

/** Without the flash the light is weaker and less even, so never claim high confidence (T9.9). */
function limitConfidence(outcome: MeasurementOutcome, { source, info }: Session) {
  const noFlash = source.kind === 'camera' && info?.torch !== 'on';
  if (!noFlash || outcome.result?.confidence !== 'high') return outcome;
  return { result: { ...outcome.result, confidence: 'medium' as const } };
}
