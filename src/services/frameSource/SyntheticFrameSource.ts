// Generated PPG signal for demos and tests (T4.8).
import { defaultConfig } from '@core/config';
import { generateSyntheticPpg, type SyntheticPpgParams } from '@core/dsp/index';
import { RecordedFrameSource, type ReplayMode } from './RecordedFrameSource';

export class SyntheticFrameSource extends RecordedFrameSource {
  override readonly kind = 'synthetic';

  constructor(params: SyntheticPpgParams, mode?: ReplayMode) {
    const { samples } = generateSyntheticPpg({
      durationSec: defaultConfig.ui.maxSessionSec,
      ...params,
    });
    super(samples, mode);
  }
}
