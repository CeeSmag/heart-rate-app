// What the app does with each camera picture, shown on one picture of the measurement (T7.18).
import type { AppConfig } from '@core/config';
import {
  CHANNELS,
  channelStatistics,
  histogram,
  thresholdRules,
  type Channel,
  type ThresholdRule,
} from '@core/imageProcessing/index';
import type { CameraPicture } from '@core/types';
import { formatNumber, t } from '@ui/i18n';
import { PixelImage } from './PixelImage';
import { SignalChart } from './SignalChart';
import { Stage } from './Stage';

const INTENSITIES = Array.from({ length: 256 }, (_, i) => i);
const MEANS = { red: 'r', green: 'g', blue: 'b' } as const;

const percent = (v: number) => formatNumber(v, 0, 'percent');
const oneDecimal = (v: number) => formatNumber(v, 1);

export function PictureStages({ picture, config }: { picture: CameraPicture; config: AppConfig }) {
  const { full, region, shrunk } = picture;
  const { clipLevel } = config.roi;
  const stats = channelStatistics(shrunk.pixels, shrunk.width, shrunk.height, clipLevel);

  return (
    <ol class="stages">
      <Stage
        title="steps.region.title"
        from={['acquisition', 'regionOfInterest']}
        text={t('steps.region.text', { w: full.width, h: full.height })}
      >
        <PixelImage label={t('steps.region.title')} picture={full} region={region} />
      </Stage>
      <Stage
        title="steps.shrink.title"
        from={['shrinking']}
        text={t('steps.shrink.text', { w: region.w, h: region.h, size: shrunk.width })}
      >
        <PixelImage label={t('steps.shrink.title')} picture={shrunk} />
      </Stage>
      <Stage title="steps.channels.title" from={['rgb']} text={t('steps.channels.text')}>
        <div class="channels">
          {(Object.keys(CHANNELS) as Channel[]).map((channel) => {
            const name = t(`steps.channels.${channel}`, { n: oneDecimal(stats[MEANS[channel]]) });
            return (
              <figure key={channel}>
                <PixelImage label={name} picture={shrunk} channel={channel} />
                <figcaption>{name}</figcaption>
              </figure>
            );
          })}
        </div>
      </Stage>
      <Stage
        title="steps.histogram.title"
        from={['histogram', 'meanAndStd']}
        text={t('steps.histogram.text', {
          mean: oneDecimal(stats.r),
          std: oneDecimal(stats.rStd),
          clip: percent(stats.clipRatio),
        })}
      >
        <SignalChart
          label={t('steps.histogram.title')}
          axis={t('steps.histogram.axis')}
          x={INTENSITIES}
          y={histogram(shrunk, 'red')}
          formatY={percent}
          atX={stats.r}
        />
      </Stage>
      <Stage title="steps.threshold.title" from={['thresholding']} text={t('steps.threshold.text')}>
        <ul class="rules">
          {thresholdRules(stats, config.finger).map((rule) => (
            <Rule key={rule.reason} {...rule} />
          ))}
        </ul>
      </Stage>
    </ol>
  );
}

function Rule({ reason, value, threshold, passed }: ThresholdRule) {
  const format = reason === 'saturated' ? percent : oneDecimal;
  const isMinimum = reason === 'too-dark' || reason === 'not-red';
  return (
    <li>
      <span>{t(`steps.threshold.${reason}`)}</span>
      <strong>{format(value)}</strong>
      <span>
        {t(isMinimum ? 'steps.threshold.min' : 'steps.threshold.max', { n: format(threshold) })}
      </span>
      <span class={passed ? 'met' : 'unmet'}>
        {t(passed ? 'steps.threshold.met' : 'steps.threshold.unmet')}
      </span>
    </li>
  );
}
