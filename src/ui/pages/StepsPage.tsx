// The user's signal after every processing step, up to the heart rate (T7.16,
// IMPLEMENTATION_PLAN.md §10.6). For advanced users, opened from a finished measurement.
import type { ComponentChildren } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import type { AppConfig } from '@core/config';
import { butterworthBandpassH, powerSpectrum } from '@core/dsp/index';
import { explainMeasurement, type Explanation } from '@core/pipeline/explain';
import type { FinishedSession } from '@state/measurementController';
import { SignalChart } from '@ui/components/SignalChart';
import { formatNumber, t, type TextKey } from '@ui/i18n';

/** End of the spectrum graphs. */
const MAX_HZ = 5;

interface Props {
  session: FinishedSession | null;
  config: AppConfig;
}

export function StepsPage({ session, config }: Props) {
  const data = useMemo(
    () => session && explainMeasurement(session.samples, config),
    [session, config],
  );
  return (
    <main class="screen" data-screen="steps">
      <nav>
        <a
          href="#/"
          onClick={(event) => {
            if (!data) return;
            event.preventDefault();
            history.back(); // to the result, if it is still open
          }}
        >
          {t(data ? 'problem.back' : 'nav.back')}
        </a>
      </nav>
      <h1>{t('steps.title')}</h1>
      {data ? <Steps data={data} config={config} /> : <p>{t('steps.empty')}</p>}
    </main>
  );
}

/** The part of a spectrum that is drawn, as a share of its highest value there. */
function drawnSpectrum(f: Float64Array, p: Float64Array) {
  const end = f.findIndex((hz) => hz > MAX_HZ);
  const highest = p.subarray(0, end).reduce((a, b) => Math.max(a, b), 0) || 1;
  return {
    hz: f.slice(0, end),
    bpm: f.slice(0, end).map((hz) => hz * 60),
    share: p.slice(0, end).map((v) => v / highest),
  };
}

const percent = (digits: number) => (v: number) => formatNumber(v, digits, 'percent');
const whole = (v: number) => formatNumber(v);
const oneDecimal = (v: number) => formatNumber(v, 1);

function Steps({ data, config }: { data: Explanation; config: AppConfig }) {
  const [index, setIndex] = useState(data.typical);
  const { samples, windows, outcome } = data;
  const start = samples[0]?.t ?? 0;
  const seconds = (ms: number) => (ms - start) / 1000;

  const camera = useMemo(
    () => ({ x: samples.map((s) => (s.t - start) / 1000), y: samples.map((s) => s.r) }),
    [samples, start],
  );
  const shown = useMemo(() => {
    const w = windows[index] ?? windows[0]!;
    const { lowHz, highHz, order } = config.bandpass;
    const { resampleHz } = config.signal;
    const before = powerSpectrum(w.detrended, resampleHz, config.spectrum.nfft);
    const unfiltered = drawnSpectrum(before.f, before.p);
    return {
      w,
      x: w.t.map((ms) => (ms - start) / 1000),
      unfiltered,
      curve: butterworthBandpassH(unfiltered.hz, lowHz, highHz, order),
      pulse: drawnSpectrum(w.f, w.p),
    };
  }, [windows, index, config, start]);

  const { w, x, unfiltered, curve, pulse } = shown;
  const { bpm, bpmFft, bpmPeaks, quality } = w.estimate;
  const strongest = pulse.bpm[pulse.share.indexOf(1)] ?? bpmFft;
  const agree =
    bpmPeaks !== null && Math.abs(bpmFft - bpmPeaks) <= config.fusion.maxDisagreementBpm;
  const estimates = windows.map(({ estimate: e }, i) => ({
    x: seconds(e.windowEndT),
    y: e.bpm,
    ring: e.quality.sqi < config.quality.accept,
    picked: i === index,
  }));
  const bpms = estimates.map((e) => e.y);
  // At least 10 BPM high, so that tiny differences do not look dramatic.
  const spare = Math.max(2, 5 - (Math.max(...bpms) - Math.min(...bpms)) / 2);

  const signal = { axis: t('steps.seconds'), x, formatX: oneDecimal };
  const spectrum = {
    axis: t('bpm'),
    formatX: whole,
    formatY: percent(0),
    range: [0, 1] as [number, number],
  };
  const firstSecond = Math.round(x[0] ?? 0);
  const lastSecond = Math.round(x.at(-1) ?? 0);

  return (
    <>
      <p>{t('steps.intro', { n: config.timing.windowSec })}</p>
      <ol class="stages">
        <Stage
          title="steps.camera.title"
          text={t('steps.camera.text', { n: config.timing.calibrationSec })}
        >
          <SignalChart
            {...signal}
            {...camera}
            label={t('steps.camera.title')}
            formatY={oneDecimal}
            band={[x[0] ?? 0, x.at(-1) ?? 0]}
          />
        </Stage>
        <li class="stage-picker">
          <label>
            {t('steps.part', {
              n: index + 1,
              total: windows.length,
              from: firstSecond,
              to: lastSecond,
            })}
            <input
              type="range"
              min={0}
              max={windows.length - 1}
              value={index}
              disabled={windows.length === 1}
              onInput={(e) => setIndex(Number(e.currentTarget.value))}
            />
          </label>
        </li>
        <Stage
          title="steps.resample.title"
          text={t('steps.resample.text', {
            fps: oneDecimal(w.fps),
            hz: config.signal.resampleHz,
          })}
        >
          <SignalChart
            {...signal}
            label={t('steps.resample.title')}
            y={w.resampled}
            formatY={oneDecimal}
          />
        </Stage>
        <Stage title="steps.normalize.title" text={t('steps.normalize.text')}>
          <SignalChart
            {...signal}
            label={t('steps.normalize.title')}
            y={w.normalized}
            formatY={percent(1)}
          />
        </Stage>
        <Stage
          title="steps.detrend.title"
          text={t('steps.detrend.text', { n: config.signal.detrendSec })}
        >
          <SignalChart
            {...signal}
            label={t('steps.detrend.title')}
            y={w.detrended}
            formatY={percent(1)}
          />
        </Stage>
        <Stage
          title="steps.filter.title"
          text={t('steps.filter.text', {
            low: whole(config.bandpass.lowHz * 60),
            high: whole(config.bandpass.highHz * 60),
          })}
        >
          <ul class="legend">
            <li class="legend-line">{t('steps.filter.signal')}</li>
            <li class="legend-dashed">{t('steps.filter.curve')}</li>
          </ul>
          <SignalChart
            {...spectrum}
            label={t('steps.filter.title')}
            x={unfiltered.bpm}
            y={unfiltered.share}
            curve={curve}
          />
        </Stage>
        <Stage title="steps.filtered.title" text={t('steps.filtered.text')}>
          <SignalChart
            {...signal}
            label={t('steps.filtered.title')}
            y={w.filtered}
            formatY={percent(1)}
          />
        </Stage>
        <Stage
          title="steps.spectrum.title"
          text={t(
            Math.abs(strongest - bpmFft) > 10 ? 'steps.spectrum.half' : 'steps.spectrum.text',
            {
              bpm: oneDecimal(bpmFft),
            },
          )}
        >
          <SignalChart
            {...spectrum}
            label={t('steps.spectrum.title')}
            x={pulse.bpm}
            y={pulse.share}
            atX={bpmFft}
          />
        </Stage>
        <Stage
          title="steps.beats.title"
          text={t(bpmPeaks === null ? 'steps.beats.few' : 'steps.beats.text', {
            n: w.beats.length,
            bpm: oneDecimal(bpmPeaks ?? 0),
          })}
        >
          <SignalChart
            {...signal}
            label={t('steps.beats.title')}
            y={w.filtered}
            formatY={percent(1)}
            points={Array.from(w.beats, (at) => ({
              x: (x[0] ?? 0) + at / config.signal.resampleHz,
              y: w.filtered[Math.round(at)] ?? 0,
            }))}
          />
        </Stage>
        <Stage
          title="steps.final.title"
          text={[
            t(agree ? 'steps.final.agree' : 'steps.final.differ', { bpm: oneDecimal(bpm) }),
            t('steps.final.quality', {
              sqi: percent(0)(quality.sqi),
              accept: percent(0)(config.quality.accept),
            }),
          ].join(' ')}
        >
          {windows.length > 1 && (
            <SignalChart
              {...signal}
              label={t('steps.final.title')}
              x={estimates.map((e) => e.x)}
              y={bpms}
              formatY={whole}
              range={[Math.min(...bpms) - spare, Math.max(...bpms) + spare]}
              points={estimates}
              atY={data.median ?? undefined}
              line={false}
            />
          )}
          <p class="stage-result">
            {outcome.result
              ? t('steps.final.result', { n: data.accepted, bpm: outcome.result.bpm })
              : t('steps.final.none', { min: config.result.minAccepted, n: data.accepted })}
          </p>
        </Stage>
      </ol>
    </>
  );
}

function Stage(props: { title: TextKey; text: string; children: ComponentChildren }) {
  return (
    <li class="stage">
      <h2>{t(props.title)}</h2>
      <p>{props.text}</p>
      {props.children}
    </li>
  );
}
