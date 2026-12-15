// Finger-on-lens rules and debouncing (T4.2, IMPLEMENTATION_PLAN.md §5.1 step 2).
import { defaultConfig } from '../config';
import type { FingerStatus } from '../types';
import type { RoiStats } from './roi';

export type FingerConfig = {
  readonly [K in keyof typeof defaultConfig.finger]: number;
};

/**
 * Classify a single frame. Colour is checked before saturation, so a bright white scene reads as
 * "not red" and only an over-exposed finger reads as "saturated".
 */
export function detectFinger(s: RoiStats, cfg: FingerConfig = defaultConfig.finger): FingerStatus {
  if (s.r < cfg.minRed) return { present: false, reason: 'too-dark' };
  if (s.r / Math.max(s.g, 1) < cfg.minRedGreenRatio) return { present: false, reason: 'not-red' };
  if (s.clipRatio > cfg.maxClipRatio) return { present: false, reason: 'saturated' };
  if (s.rStd > cfg.maxRedStd) return { present: false, reason: 'non-uniform' };
  return { present: true };
}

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

  push(s: RoiStats): FingerStatus {
    const raw = detectFinger(s, this.cfg);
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
