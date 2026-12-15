// States of a measurement and the allowed moves between them (T6.1, IMPLEMENTATION_PLAN.md §8).
// Pure: the side effects live in measurementController.ts.
import type { MeasurementOutcome, MeasurementResult } from '@core/types';
import type { AppError } from '@services/errors';

type RetryReason = Extract<MeasurementOutcome, { result: null }>['reason'];

export type MeasurementState =
  | { name: 'idle' }
  /** Opening the camera, possibly waiting for the user's permission. */
  | { name: 'requesting' }
  | { name: 'waitingFinger' }
  /** Finger on, letting the camera settle. */
  | { name: 'calibrating' }
  | { name: 'measuring' }
  /** Camera and torch are already off, the result is being computed. */
  | { name: 'finalizing' }
  | { name: 'result'; result: MeasurementResult }
  | { name: 'retry'; reason: RetryReason }
  | { name: 'error'; error: AppError }
  /** Cancelled, releasing the camera. */
  | { name: 'stopping' };

export type MeasurementEvent =
  | { type: 'START' }
  | { type: 'READY' }
  | { type: 'FINGER_ON' }
  | { type: 'FINGER_OFF' }
  | { type: 'CALIBRATED' }
  | { type: 'DONE' }
  | { type: 'OUTCOME'; outcome: MeasurementOutcome }
  | { type: 'FAIL'; error: AppError }
  | { type: 'CANCEL' }
  | { type: 'STOPPED' }
  | { type: 'CLOSE' };

/** Returns the same state object if the event means nothing in this state. */
export function transition(state: MeasurementState, event: MeasurementEvent): MeasurementState {
  switch (state.name) {
    case 'idle':
      return event.type === 'START' ? { name: 'requesting' } : state;

    case 'requesting':
      if (event.type === 'READY') return { name: 'waitingFinger' };
      return interrupted(event) ?? state;

    case 'waitingFinger':
      if (event.type === 'FINGER_ON') return { name: 'calibrating' };
      if (event.type === 'DONE') return { name: 'finalizing' };
      return interrupted(event) ?? state;

    case 'calibrating':
      if (event.type === 'CALIBRATED') return { name: 'measuring' };
      if (event.type === 'FINGER_OFF') return { name: 'waitingFinger' };
      if (event.type === 'DONE') return { name: 'finalizing' };
      return interrupted(event) ?? state;

    case 'measuring':
      if (event.type === 'FINGER_OFF') return { name: 'waitingFinger' };
      if (event.type === 'DONE') return { name: 'finalizing' };
      return interrupted(event) ?? state;

    case 'finalizing': // takes milliseconds, so a cancel would only throw away a finished result
      if (event.type === 'FAIL') return { name: 'error', error: event.error };
      if (event.type !== 'OUTCOME') return state;
      return event.outcome.result === null
        ? { name: 'retry', reason: event.outcome.reason }
        : { name: 'result', result: event.outcome.result };

    case 'result':
    case 'retry':
    case 'error':
      if (event.type === 'START') return { name: 'requesting' };
      return event.type === 'CLOSE' ? { name: 'idle' } : state;

    case 'stopping':
      return event.type === 'STOPPED' ? { name: 'idle' } : state;
  }
}

function interrupted(event: MeasurementEvent): MeasurementState | undefined {
  if (event.type === 'CANCEL') return { name: 'stopping' };
  if (event.type === 'FAIL') return { name: 'error', error: event.error };
  return undefined;
}
