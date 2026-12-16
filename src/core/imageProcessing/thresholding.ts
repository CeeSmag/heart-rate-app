// Thresholding: Gonzalez & Woods, section 10.3 "Thresholding", p. 743, on colour and evenness.
// The book decides for each pixel. Here one decision is made for the whole picture: is there a
// finger on the camera? (T4.2, IMPLEMENTATION_PLAN.md §5.1 step 2)
import { defaultConfig, type FingerConfig } from '../config';
import type { FingerStatus } from '../types';
import type { ChannelStatistics } from './channelStatistics';

export interface ThresholdRule {
  /** What is wrong with the picture if the rule is not met. */
  reason: NonNullable<FingerStatus['reason']>;
  value: number;
  threshold: number;
  passed: boolean;
}

/**
 * Every rule in the order it is checked. Colour comes before saturation, so a bright white scene
 * reads as "not red" and only an over-exposed finger reads as "saturated".
 */
export function thresholdRules(
  s: ChannelStatistics,
  cfg: FingerConfig = defaultConfig.finger,
): ThresholdRule[] {
  const atLeast = (reason: ThresholdRule['reason'], value: number, threshold: number) => ({
    reason,
    value,
    threshold,
    passed: value >= threshold,
  });
  const atMost = (reason: ThresholdRule['reason'], value: number, threshold: number) => ({
    reason,
    value,
    threshold,
    passed: value <= threshold,
  });
  return [
    atLeast('too-dark', s.r, cfg.minRed),
    atLeast('not-red', s.r / Math.max(s.g, 1), cfg.minRedGreenRatio),
    atMost('saturated', s.clipRatio, cfg.maxClipRatio),
    atMost('non-uniform', s.rStd, cfg.maxRedStd),
  ];
}

/** Is there a finger on a single picture? If not, the first rule that was not met says why. */
export function thresholdFinger(s: ChannelStatistics, cfg?: FingerConfig): FingerStatus {
  const failed = thresholdRules(s, cfg).find((rule) => !rule.passed);
  return failed ? { present: false, reason: failed.reason } : { present: true };
}
