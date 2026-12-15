// Live view of a measurement for phone checks (T4.10). Open with `?debug=1`. With the dev server,
// every camera measurement is also recorded (T6.7). Plots and config overrides come with T7.13.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { FrameSource } from '@core/types';
import type { Recording } from '@services/devRecorder';
import { CameraFrameSource } from '@services/frameSource/CameraFrameSource';
import { SyntheticFrameSource } from '@services/frameSource/SyntheticFrameSource';
import { toRecording } from '@state/devRecording';
import { MeasurementController } from '@state/measurementController';
import type { MeasurementState } from '@state/measurementMachine';
import { RecordingForm } from '@ui/components/RecordingForm';

function describe(state: MeasurementState): string {
  switch (state.name) {
    case 'idle':
      return 'Stopped';
    case 'requesting':
      return 'Opening the camera…';
    case 'waitingFinger':
      return 'Cover the camera and the flash with your finger';
    case 'calibrating':
      return 'Finger found, hold still…';
    case 'measuring':
      return 'Measuring, keep holding still';
    case 'finalizing':
      return 'Calculating…';
    case 'stopping':
      return 'Stopping…';
    case 'result':
      return `Result: ${state.result.bpm} BPM (${state.result.confidence} confidence)`;
    case 'retry':
      return `No result (${state.reason}), please try again`;
    case 'error':
      return `${state.error.code}: ${state.error.message}`;
  }
}

export function DebugPage() {
  const video = useRef<HTMLVideoElement>(null);
  const source = useRef<FrameSource | null>(null);
  const [recording, setRecording] = useState<Recording | null>(null);
  const [lockMessage, setLockMessage] = useState('');
  const [controller] = useState(
    () =>
      new MeasurementController(
        import.meta.env.DEV ? { onSessionEnd: (s) => setRecording(toRecording(s)) } : {},
      ),
  );
  useEffect(() => () => controller.dispose(), [controller]);

  function start(next: FrameSource) {
    source.current = next;
    setRecording(null);
    setLockMessage('');
    controller.start(next);
  }

  async function lock() {
    if (!(source.current instanceof CameraFrameSource)) return;
    const locked = await source.current.lockSettings();
    setLockMessage(locked ? 'Camera settings locked' : 'This camera cannot lock its settings');
  }

  const state = controller.state.value;
  const running = !['idle', 'result', 'retry', 'error'].includes(state.name);
  const info = controller.info.value;
  const s = controller.sample.value;
  const update = controller.update.value;
  const finger = update?.finger;
  const latest = update?.latest;
  const rows: [string, string | null | undefined][] = [
    ['Progress', running ? `${(controller.progress.value * 100).toFixed(0)}%` : null],
    ['Finger', finger && (finger.present ? 'yes' : `no (${finger.reason ?? 'waiting'})`)],
    ['Finger held', update && `${update.fingerSec.toFixed(0)} s`],
    ['Live heart rate', latest && `${latest.bpm.toFixed(0)} BPM`],
    ['Signal quality', latest && `${(latest.quality.sqi * 100).toFixed(0)}%`],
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
      <p role="status">{describe(state)}</p>
      {lockMessage && <p>{lockMessage}</p>}
      <div class="debug-actions">
        <button
          type="button"
          disabled={running}
          onClick={() => start(new CameraFrameSource(video.current ?? undefined))}
        >
          Start camera
        </button>
        <button
          type="button"
          disabled={running}
          onClick={() => start(new SyntheticFrameSource({ hrBpm: 72, snrDb: 20 }))}
        >
          Start synthetic
        </button>
        <button type="button" disabled={!info?.deviceLabel} onClick={() => void lock()}>
          Lock exposure
        </button>
        <button type="button" disabled={!running} onClick={controller.cancel}>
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
