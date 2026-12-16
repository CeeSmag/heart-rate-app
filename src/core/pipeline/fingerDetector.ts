// Finger status over time, without flicker (T4.2, implementation-plan.md §5.1 step 2).
import { defaultConfig, type FingerConfig } from '../config';
import { type ChannelStatistics, thresholdFinger } from '../imageProcessing/index';
import type { FingerStatus } from '../types';

/**
 * Debounced finger status. Presence flips after `debounceFrames` consecutive frames agree on it,
 * even if their reasons differ (a lifting finger passes through several). While absent, the
 * reason changes only once it has been stable for just as long, so hints do not flicker.
 */
export class FingerDetector {
  private status: FingerStatus = { present: false };
  private last: FingerStatus | null = null;
  private presenceRun = 0;
  private statusRun = 0;

  constructor(private readonly cfg: FingerConfig = defaultConfig.finger) {}

  push(s: ChannelStatistics): FingerStatus {
    const raw = thresholdFinger(s, this.cfg);
    const samePresence = raw.present === this.last?.present;
    this.presenceRun = samePresence ? this.presenceRun + 1 : 1;
    this.statusRun = samePresence && raw.reason === this.last?.reason ? this.statusRun + 1 : 1;
    this.last = raw;

    const run = raw.present === this.status.present ? this.statusRun : this.presenceRun;
    if (run >= this.cfg.debounceFrames) this.status = raw;
    return this.status;
  }

  reset(): void {
    this.status = { present: false };
    this.last = null;
    this.presenceRun = 0;
    this.statusRun = 0;
  }
}
