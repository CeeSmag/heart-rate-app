// Live view of a measurement for phone checks and tuning (T4.10, T7.13). Open with `?debug=1`,
// optionally with config overrides such as `&timing.measurementSec=10`. With the dev server,
// every camera measurement is also recorded (T6.7).
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { AppConfig } from '@core/config';
import { powerSpectrum, resampleUniform } from '@core/dsp/index';
import { conditionSignal } from '@core/pipeline/analyzeWindow';
import { formatSamplesCsv } from '@core/samplesCsv';
import type { FrameSample, FrameSource } from '@core/types';
import type { Recording } from '@services/devRecorder';
import { CameraFrameSource } from '@services/frameSource/CameraFrameSource';
import { SyntheticFrameSource } from '@services/frameSource/SyntheticFrameSource';
import { toRecording } from '@state/devRecording';
import { MeasurementController, type FinishedSession } from '@state/measurementController';
import type { MeasurementState } from '@state/measurementMachine';
import { Plot } from '@ui/components/Plot';
import { RecordingForm } from '@ui/components/RecordingForm';
import { configFromUrl } from '@ui/lib/configFromUrl';
import '@ui/styles/debug.css';

/** End of the spectrum plot, 240 BPM. */
const MAX_HZ = 4;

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

/** Raw red, filtered red and its spectrum over the last analysis window. */
function analyze(samples: FrameSample[], cfg: AppConfig) {
  const { resampleHz } = cfg.signal;
  const { x } = resampleUniform(
    Float64Array.from(samples, (s) => s.t),
    Float64Array.from(samples, (s) => s.r),
    resampleHz,
  );
  if (x.length < 2 * resampleHz) return null;
  const { filtered } = conditionSignal(x, cfg);
  const { f, p } = powerSpectrum(filtered, resampleHz, cfg.spectrum.nfft);
  return {
    raw: x,
    filtered,
    spectrum: p.slice(
      0,
      f.findIndex((hz) => hz > MAX_HZ),
    ),
  };
}

function downloadCsv(samples: FrameSample[]) {
  const url = URL.createObjectURL(new Blob([formatSamplesCsv(samples)], { type: 'text/csv' }));
  const name = `heart-rate-${new Date().toISOString().replace(/[:.]/g, '-')}.csv`;
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DebugPage() {
  const [{ config, applied, ignored }] = useState(() => configFromUrl(location.search));
  const recent = useRef<FrameSample[]>([]);
  const [finished, setFinished] = useState<FinishedSession | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const source = useRef<FrameSource | null>(null);
  const [recording, setRecording] = useState<Recording | null>(null);
  const [lockMessage, setLockMessage] = useState('');
  const [controller] = useState(
    () =>
      new MeasurementController({
        config,
        onSessionEnd: (session) => {
          setFinished(session);
          if (!import.meta.env.DEV) return;
          const next = toRecording(session);
          // Say so if the app's own result was not made with the default config.
          if (next) next.app.detail = [next.app.detail, ...applied].filter(Boolean).join(' ');
          setRecording(next);
        },
      }),
  );
  useEffect(() => () => controller.dispose(), [controller]);

  function start(next: FrameSource) {
    source.current = next;
    setRecording(null);
    setFinished(null);
    setLockMessage('');
    recent.current = [];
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
  if (s && s !== recent.current.at(-1)) recent.current.push(s);
  const plots = useMemo(() => {
    const last = recent.current.at(-1)?.t ?? 0;
    const windowMs = config.timing.windowSec * 1000;
    recent.current = recent.current.filter((r) => r.t > last - windowMs);
    return update && analyze(recent.current, config);
  }, [update, config]);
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
    <main class="screen">
      <h1>Debug</h1>
      <p role="status">{describe(state)}</p>
      {applied.length > 0 && <p>Changed settings: {applied.join(', ')}</p>}
      {ignored.length > 0 && <p>Unknown settings, not used: {ignored.join(', ')}</p>}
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
        <button
          type="button"
          disabled={!finished?.samples.length}
          onClick={() => downloadCsv(finished?.samples ?? [])}
        >
          Save CSV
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
      {plots && (
        <>
          <Plot label={`Red, last ${config.timing.windowSec} s`} y={plots.raw} />
          <Plot label="Filtered" y={plots.filtered} />
          <Plot
            label={`Spectrum, 0 to ${MAX_HZ * 60} BPM`}
            y={plots.spectrum}
            fromZero
            marker={latest && latest.bpmFft / 60 / MAX_HZ}
          />
        </>
      )}
      <p>
        <a href="/">Open the app</a> <a href="/spike/">Open the camera test</a>
      </p>
      <video ref={video} class="debug-preview" muted playsInline />
    </main>
  );
}
