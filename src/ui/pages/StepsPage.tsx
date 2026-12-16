// Every technique the measurement went through, with the user's own data (T7.16, T7.18,
// implementation-plan.md §10.6). For advanced users, opened from a finished measurement.
import { useMemo, useState } from 'preact/hooks';
import type { AppConfig } from '@core/config';
import {
  boxFilter,
  butterworthBandpassH,
  hannWindow,
  padForFilter,
  powerSpectrum,
} from '@core/imageProcessing/index';
import { explainMeasurement, type Explanation } from '@core/pipeline/explain';
import type { FinishedSession } from '@state/measurementController';
import { PictureStages } from '@ui/components/PictureStages';
import { SignalChart } from '@ui/components/SignalChart';
import { Stage } from '@ui/components/Stage';
import { formatNumber, t } from '@ui/i18n';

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
      {session && data ? (
        <div class="stage-groups">
          <p>{t('steps.intro')}</p>
          {session.picture && (
            <>
              <h2>{t('steps.picture.title')}</h2>
              <p>{t('steps.picture.text', { fps: whole(data.windows[0]?.fps ?? 0) })}</p>
              <PictureStages picture={session.picture} config={config} />
            </>
          )}
          <h2>{t('steps.signal.title')}</h2>
          <p>{t('steps.signal.text', { n: config.timing.windowSec })}</p>
          <SignalStages data={data} config={config} />
        </div>
      ) : (
        <p>{t('steps.empty')}</p>
      )}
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

function SignalStages({ data, config }: { data: Explanation; config: AppConfig }) {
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
    const { lowHz, highHz, order, padSec } = config.bandpass;
    const { resampleHz, detrendSec } = config.signal;
    const before = powerSpectrum(w.detrended, resampleHz, config.spectrum.nfft);
    const unfiltered = drawnSpectrum(before.f, before.p);
    const x = w.t.map((ms) => (ms - start) / 1000);
    const padded = padForFilter(w.detrended, padSec * resampleHz);
    const window = hannWindow(w.filtered.length);
    const highest = w.filtered.reduce((a, b) => Math.max(a, Math.abs(b)), 0);
    return {
      w,
      x,
      smoothed: boxFilter(w.normalized, Math.round(detrendSec * resampleHz)),
      padded,
      paddedX: padded.map((_, i) => (x[0] ?? 0) - padSec + i / resampleHz),
      faded: w.filtered.map((v, i) => v * (window[i] ?? 0)),
      window: window.map((v) => v * highest),
      highest,
      unfiltered,
      curve: butterworthBandpassH(unfiltered.hz, lowHz, highHz, order),
      pulse: drawnSpectrum(w.f, w.p),
    };
  }, [windows, index, config, start]);

  const { w, x, highest, unfiltered, curve, pulse } = shown;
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
      <ol class="stages">
        <Stage
          title="steps.camera.title"
          from={['meanAndStd']}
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
          from={['interpolation']}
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
        <Stage title="steps.normalize.title" from={['negative']} text={t('steps.normalize.text')}>
          <SignalChart
            {...signal}
            label={t('steps.normalize.title')}
            y={w.normalized}
            formatY={percent(1)}
          />
        </Stage>
        <Stage
          title="steps.box.title"
          from={['boxFilter']}
          text={t('steps.box.text', { n: config.signal.detrendSec })}
        >
          <ul class="legend">
            <li class="legend-line">{t('steps.filter.signal')}</li>
            <li class="legend-dashed">{t('steps.box.smooth')}</li>
          </ul>
          <SignalChart
            {...signal}
            label={t('steps.box.title')}
            y={w.normalized}
            curve={shown.smoothed}
            formatY={percent(1)}
          />
        </Stage>
        <Stage title="steps.detrend.title" from={['unsharpMask']} text={t('steps.detrend.text')}>
          <SignalChart
            {...signal}
            label={t('steps.detrend.title')}
            y={w.detrended}
            formatY={percent(1)}
          />
        </Stage>
        <Stage
          title="steps.padding.title"
          from={['padding']}
          text={t('steps.padding.text', { n: config.bandpass.padSec })}
        >
          <SignalChart
            {...signal}
            label={t('steps.padding.title')}
            x={shown.paddedX}
            y={shown.padded}
            formatY={percent(1)}
            band={[x[0] ?? 0, x.at(-1) ?? 0]}
          />
        </Stage>
        <Stage
          title="steps.filter.title"
          from={['fourier', 'butterworth']}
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
        <Stage
          title="steps.filtered.title"
          from={['frequencyDomainFilter']}
          text={t('steps.filtered.text')}
        >
          <SignalChart
            {...signal}
            label={t('steps.filtered.title')}
            y={w.filtered}
            formatY={percent(1)}
          />
        </Stage>
        <Stage title="steps.hann.title" from={['hannWindow']} text={t('steps.hann.text')}>
          <ul class="legend">
            <li class="legend-line">{t('steps.filter.signal')}</li>
            <li class="legend-dashed">{t('steps.hann.window')}</li>
          </ul>
          <SignalChart
            {...signal}
            label={t('steps.hann.title')}
            y={shown.faded}
            curve={shown.window}
            range={[-highest, highest]}
            formatY={percent(1)}
          />
        </Stage>
        <Stage
          title="steps.spectrum.title"
          from={['powerSpectrum']}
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
          from={['median']}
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
