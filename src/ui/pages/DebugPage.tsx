// Live view of the frame source and finger status for phone checks (T4.10). Open with `?debug=1`.
// Plots, config overrides and recording come with T7.13.
import { useEffect, useRef, useState } from 'preact/hooks';
import { measureTiming } from '@core/dsp/index';
import type { FingerStatus, FrameSample, FrameSource, SourceInfo } from '@core/types';
import { FingerDetector } from '@core/vision/fingerDetector';
import { AppError } from '@services/errors';
import { CameraFrameSource } from '@services/frameSource/CameraFrameSource';
import { SyntheticFrameSource } from '@services/frameSource/SyntheticFrameSource';
import { keepScreenOn } from '@services/wakeLock.service';

const FPS_WINDOW = 60;

interface Live {
  sample: FrameSample;
  finger: FingerStatus;
  fps: number;
}

export function DebugPage() {
  const video = useRef<HTMLVideoElement>(null);
  const active = useRef<{ source: FrameSource; stop: () => void } | null>(null);
  const [info, setInfo] = useState<SourceInfo | null>(null);
  const [live, setLive] = useState<Live | null>(null);
  const [message, setMessage] = useState('Stopped');

  function stop(reason = 'Stopped') {
    active.current?.stop();
    active.current = null;
    setInfo(null);
    setLive(null);
    setMessage(reason);
  }

  async function start(source: FrameSource) {
    stop();
    const letSleep = keepScreenOn();
    const session = {
      source,
      stop: () => {
        void source.stop();
        void letSleep.then((release) => release());
      },
    };
    active.current = session;
    setMessage(`Starting ${source.kind}…`);

    const detector = new FingerDetector();
    const times: number[] = [];
    try {
      const started = await source.start((sample) => {
        if (active.current !== session) return;
        times.push(sample.t);
        if (times.length > FPS_WINDOW) times.shift();
        const { fps } = measureTiming(Float64Array.from(times));
        setLive({ sample, finger: detector.push(sample), fps });
      });
      if (active.current !== session) return;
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
      active.current = null;
    };
  }, []);

  const s = live?.sample;
  const rows: [string, string | null | undefined][] = [
    ['Finger', live && (live.finger.present ? 'yes' : `no (${live.finger.reason ?? 'waiting'})`)],
    ['FPS', live?.fps.toFixed(1)],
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
