import { beforeAll, describe, expect, it } from 'vitest';
import type { PipelineUpdate } from '@core/types';
import * as errors from '@services/errors';
import type { MeasurementState } from '@state/measurementMachine';
import { setLanguage } from '@ui/i18n';
import { errorProblem, liveMessage, resultMessage, retryProblem } from '@ui/lib/messages';

const update = (over: Partial<PipelineUpdate> = {}): PipelineUpdate => ({
  finger: { present: false },
  fingerSec: 0,
  fps: 30,
  waveformTail: new Float32Array(0),
  ...over,
});
const live = { update: null, torch: 'on' as const, restarted: false };
beforeAll(() => setLanguage('en'));

const waiting: MeasurementState = { name: 'waitingFinger' };

describe('live hints (T7.10)', () => {
  it.each([
    ['too-dark', 'camera and the flash'],
    ['not-red', 'fully over the camera'],
    ['non-uniform', 'whole lens'],
    ['saturated', 'more gently'],
  ] as const)('%s', (reason, text) => {
    const finger = { present: false, reason };
    expect(liveMessage(waiting, { ...live, update: update({ finger }) })?.text).toContain(text);
  });

  it('mentions a lamp only if the flash does not work', () => {
    expect(liveMessage(waiting, live)?.text).not.toContain('lamp');
    expect(liveMessage(waiting, { ...live, torch: undefined })?.text).not.toContain('lamp');
    expect(liveMessage(waiting, { ...live, torch: 'unsupported' })?.text).toContain('lamp');
    expect(liveMessage(waiting, { ...live, torch: 'failed' })?.text).toContain('lamp');
  });

  it('explains why the progress went back to zero', () => {
    expect(liveMessage(waiting, { ...live, restarted: true })?.title).toContain('starting again');
  });

  it.each([
    [0.1, 'breathe normally'],
    [0.6, 'Hold still'],
  ])('with a motion penalty of %s while measuring', (motionPenalty, text) => {
    const quality = { sqi: 1, spectralRatio: 1, methodAgreement: 1, clipPenalty: 0, motionPenalty };
    const latest = { bpm: 72, bpmFft: 72, bpmPeaks: 72, quality, windowEndT: 0 };
    const context = { ...live, update: update({ latest }) };
    expect(liveMessage({ name: 'measuring' }, context)?.text).toContain(text);
  });

  it('says nothing outside a measurement', () => {
    expect(liveMessage({ name: 'idle' }, live)).toBeNull();
    expect(liveMessage({ name: 'retry', reason: 'low-quality' }, live)).toBeNull();
  });
});

describe('problems (T7.11, T7.12)', () => {
  const fallback = errorProblem('anything else', '');

  it.each(
    Object.values(errors).flatMap((E) =>
      typeof E === 'function' && E.prototype instanceof errors.AppError
        ? [new (E as new (m: string) => errors.AppError)('x')]
        : [],
    ),
  )('$code has its own text', (error) => {
    const problem = errorProblem(error.userMessageKey, '');
    expect(problem.title).toBeTruthy();
    expect(problem.title === fallback.title).toBe(error.userMessageKey === 'err.generic');
  });

  it('gives permission steps for the phone in use', () => {
    const iphone = errorProblem('err.permission', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7)');
    const android = errorProblem('err.permission', 'Mozilla/5.0 (Linux; Android 16)');
    expect(iphone.steps.join()).toContain('iPhone Settings');
    expect(android.steps.join()).not.toContain('iPhone');
  });

  it('says when a result was measured without the flash', () => {
    expect(resultMessage('medium', true).text).not.toContain('flash');
    expect(resultMessage('medium', false).text).toContain('without the flash');
    expect(resultMessage('low', false).text).toContain('weak');
  });

  it('gives different tips for a weak and a short signal', () => {
    expect(retryProblem('low-quality').title).not.toBe(retryProblem('insufficient-data').title);
  });
});
