import { describe, expect, it } from 'vitest';
import type { MeasurementResult } from '@core/types';
import { WorkerError } from '@services/errors';
import {
  transition,
  type MeasurementEvent,
  type MeasurementState,
} from '@state/measurementMachine';

const error = new WorkerError('boom');
const result: MeasurementResult = {
  bpm: 72,
  confidence: 'high',
  sqiMean: 0.9,
  durationSec: 23,
  fpsMean: 30,
  estimates: [],
  algorithmVersion: 'test',
};

const states: Record<MeasurementState['name'], MeasurementState> = {
  idle: { name: 'idle' },
  requesting: { name: 'requesting' },
  waitingFinger: { name: 'waitingFinger' },
  calibrating: { name: 'calibrating' },
  measuring: { name: 'measuring' },
  finalizing: { name: 'finalizing' },
  result: { name: 'result', result },
  retry: { name: 'retry', reason: 'low-quality' },
  error: { name: 'error', error },
  stopping: { name: 'stopping' },
};

const events = {
  START: { type: 'START' },
  READY: { type: 'READY' },
  FINGER_ON: { type: 'FINGER_ON' },
  FINGER_OFF: { type: 'FINGER_OFF' },
  CALIBRATED: { type: 'CALIBRATED' },
  DONE: { type: 'DONE' },
  GOOD_OUTCOME: { type: 'OUTCOME', outcome: { result } },
  BAD_OUTCOME: { type: 'OUTCOME', outcome: { result: null, reason: 'low-quality' } },
  FAIL: { type: 'FAIL', error },
  CANCEL: { type: 'CANCEL' },
  STOPPED: { type: 'STOPPED' },
  CLOSE: { type: 'CLOSE' },
} satisfies Record<string, MeasurementEvent>;

type StateName = keyof typeof states;
type EventName = keyof typeof events;

/** Every allowed move. Anything not listed here must be ignored. */
const table: Record<StateName, Partial<Record<EventName, StateName>>> = {
  idle: { START: 'requesting' },
  requesting: { READY: 'waitingFinger', FAIL: 'error', CANCEL: 'stopping' },
  waitingFinger: {
    FINGER_ON: 'calibrating',
    DONE: 'finalizing',
    FAIL: 'error',
    CANCEL: 'stopping',
  },
  calibrating: {
    CALIBRATED: 'measuring',
    FINGER_OFF: 'waitingFinger',
    DONE: 'finalizing',
    FAIL: 'error',
    CANCEL: 'stopping',
  },
  measuring: {
    FINGER_OFF: 'waitingFinger',
    DONE: 'finalizing',
    FAIL: 'error',
    CANCEL: 'stopping',
  },
  finalizing: { GOOD_OUTCOME: 'result', BAD_OUTCOME: 'retry', FAIL: 'error' },
  result: { START: 'requesting', CLOSE: 'idle' },
  retry: { START: 'requesting', CLOSE: 'idle' },
  error: { START: 'requesting', CLOSE: 'idle' },
  stopping: { STOPPED: 'idle' },
};

const stateNames = Object.keys(states) as StateName[];
const eventNames = Object.keys(events) as EventName[];
const cases = stateNames.flatMap((from) =>
  eventNames.map((event) => [from, event, table[from][event]] as const),
);

describe('measurement state machine (T6.1, T6.2)', () => {
  it.each(cases.filter(([, , to]) => to))('%s + %s -> %s', (from, event, to) => {
    expect(transition(states[from], events[event])).toEqual(states[to as StateName]);
  });

  it.each(cases.filter(([, , to]) => !to))('%s ignores %s', (from, event) => {
    expect(transition(states[from], events[event])).toBe(states[from]);
  });
});
