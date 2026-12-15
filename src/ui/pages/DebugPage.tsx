// Live view of the frame source, finger status and heart rate for phone checks (T4.10). Open with `?debug=1`.
// With the dev server, every camera session is also recorded (T4.14). Plots and config overrides
// come with T7.13.
import { useEffect, useRef, useState } from 'preact/hooks';
import { defaultConfig } from '@core/config';
import type {
  FrameSample,
  FrameSource,
  MeasurementOutcome,
  PipelineUpdate,
  SourceInfo,
} from '@core/types';
import { DspClient } from '@services/dspClient';
import { AppError } from '@services/errors';
import { CameraFrameSource } from '@services/frameSource/CameraFrameSource';
import { SyntheticFrameSource } from '@services/frameSource/SyntheticFrameSource';
import { keepScreenOn } from '@services/wakeLock.service';
import type { Recording } from '@services/devRecorder';
import { RecordingForm } from '@ui/components/RecordingForm';

/** A recording ends by itself after this much steady finger contact. */
const RECORD_FINGER_SEC = 30;
const MIN_RECORD_SEC = 10;

interface Session {
  source: FrameSource;
  client: DspClient;
  info: SourceInfo | null;
  samples: FrameSample[];
  /** Releases the camera and the screen. The client stays open for the final result. */
  stop: () => void;
}

const describe = (outcome: MeasurementOutcome) =>
  outcome.result === null
    ? `none (${outcome.reason})`
    : `${outcome.result.bpm} BPM (${outcome.result.confidence} confidence)`;

export function DebugPage() {
  const video = useRef<HTMLVideoElement>(null);
  const active = useRef<Session | null>(null);
  const [info, setInfo] = useState<SourceInfo | null>(null);
  const [sample, setSample] = useState<FrameSample | null>(null);
  const [update, setUpdate] = useState<PipelineUpdate | null>(null);
  const [fingerSec, setFingerSec] = useState(0);
  const [result, setResult] = useState<string | null>(null);
  const [message, setMessage] = useState('Stopped');
  const [recording, setRecording] = useState<Recording | null>(null);

  function stop(reason = 'Stopped') {
    const session = active.current;
    session?.stop();
    active.current = null;
    if (import.meta.env.DEV && session?.info && session.source.kind === 'camera') {
      const { samples, info: source } = session;
      const seconds = ((samples.at(-1)?.t ?? 0) - (samples[0]?.t ?? 0)) / 1000;
      if (seconds >= MIN_RECORD_SEC) setRecording({ samples, source });
    }
    session?.client
      .finalize()
      .then((outcome) => setResult(describe(outcome)))
      .catch(() => {}) // the worker failed, which onError has already reported
      .finally(() => session.client.close());
    setInfo(null);
    setSample(null);
    setUpdate(null);
    setFingerSec(0);
    setMessage(reason);
  }

  async function start(source: FrameSource) {
    stop();
    setRecording(null);
    setResult(null);
    const letSleep = keepScreenOn();
    let fingerSince: number | null = null;
    const client = new DspClient({
      onUpdate: (next) => {
        if (active.current !== session) return;
        const now = session.samples.at(-1)?.t ?? 0;
        fingerSince = next.finger.present ? (fingerSince ?? now) : null;
        setFingerSec(fingerSince === null ? 0 : (now - fingerSince) / 1000);
        setUpdate(next);
      },
      onError: (e) => {
        if (active.current === session) stop(`${e.code}: ${e.message}`);
      },
    });
    const session: Session = {
      source,
      client,
      info: null,
      samples: [],
      stop: () => {
        void source.stop();
        void letSleep.then((release) => release());
      },
    };
    active.current = session;
    setMessage(`Starting ${source.kind}…`);

    try {
      const started = await source.start((next) => {
        if (active.current !== session) return;
        const { samples } = session;
        samples.push(next);
        client.push(next);
        setSample(next);

        if (!import.meta.env.DEV || source.kind !== 'camera') return;
        const heldSec = fingerSince === null ? 0 : (next.t - fingerSince) / 1000;
        const totalSec = (next.t - (samples[0]?.t ?? next.t)) / 1000;
        if (heldSec >= RECORD_FINGER_SEC) stop('Recording finished');
        else if (totalSec >= defaultConfig.ui.maxSessionSec) stop('Stopped: time limit');
      });
      if (active.current !== session) return;
      session.info = started;
      setInfo(started);
      setMessage(`Running: ${source.kind}`);
    } catch (e) {
      if (active.current !== session) return; // cancelled by the user
      stop(e instanceof AppError ? `${e.code}: ${e.message}` : String(e));
    }
  }

  async function lock() {
    const source = active.current?.source;
    if (!(source instanceof CameraFrameSource)) return;
    const locked = await source.lockSettings();
    setMessage(locked ? 'Camera settings locked' : 'This camera cannot lock its settings');
  }

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden' && active.current) stop('Stopped: page hidden');
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      active.current?.stop();
      active.current?.client.close();
      active.current = null;
    };
  }, []);

  const s = sample;
  const finger = update?.finger;
  const latest = update?.latest;
  const rows: [string, string | null | undefined][] = [
    ['Finger', finger && (finger.present ? 'yes' : `no (${finger.reason ?? 'waiting'})`)],
    ['Finger held', update && `${fingerSec.toFixed(0)} s`],
    ['Live heart rate', latest && `${latest.bpm.toFixed(0)} BPM`],
    ['Signal quality', latest && `${(latest.quality.sqi * 100).toFixed(0)}%`],
    ['Final result', result],
    ['FPS', update?.fps.toFixed(1)],
    ['Mean R / G / B', s && [s.r, s.g, s.b].map((v) => v.toFixed(1)).join(' / ')],
    ['R / G ratio', s && (s.r / Math.max(s.g, 1)).toFixed(2)],
    ['Red spread', s?.rStd.toFixed(1)],
    ['Clipped', s && `${(s.clipRatio * 100).toFixed(1)}%`],
    ['Torch', info?.torch],
    ['Frame', info && `${info.width}×${info.height}`],
    ['Camera', info?.deviceLabel],
  ];

  return (
    <main class="app">
      <h1>Debug</h1>
      <p role="status">{message}</p>
      <div class="debug-actions">
        <button
          type="button"
          onClick={() => void start(new CameraFrameSource(video.current ?? undefined))}
        >
          Start camera
        </button>
        <button
          type="button"
          onClick={() => void start(new SyntheticFrameSource({ hrBpm: 72, snrDb: 20 }))}
        >
          Start synthetic
        </button>
        <button type="button" disabled={!info?.deviceLabel} onClick={() => void lock()}>
          Lock exposure
        </button>
        <button type="button" onClick={() => stop()}>
          Stop
        </button>
      </div>
      {import.meta.env.DEV && recording && <RecordingForm recording={recording} />}
      <dl class="debug-values">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value ?? '–'}</dd>
          </div>
        ))}
      </dl>
      <video ref={video} class="debug-preview" muted playsInline />
    </main>
  );
}
