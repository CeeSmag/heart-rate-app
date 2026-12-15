import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MeasurementResult, SourceInfo } from '@core/types';
import { loadMeasurements } from '@services/storage.service';
import { MeasurementHistory } from '@state/measurementHistory';

const INFO: SourceInfo = { width: 320, height: 240, torch: 'on' };
const result = (bpm: number): MeasurementResult => ({
  bpm,
  confidence: 'high',
  sqiMean: 0.9,
  durationSec: 23,
  fpsMean: 30,
  estimates: [],
  algorithmVersion: '1.1.0',
});
const bpms = (h: MeasurementHistory) => h.records.value.map((r) => r.bpm);

/** A browser that does not allow storage. */
const block = () =>
  vi.stubGlobal('indexedDB', {
    open: () => {
      throw new DOMException('blocked', 'SecurityError');
    },
  });

beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-15T10:00:00Z') });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('MeasurementHistory (T8.1, T8.2, T8.6)', () => {
  it('keeps results across a reload, newest first', async () => {
    const before = new MeasurementHistory();
    await before.add(result(70), INFO);
    vi.setSystemTime(new Date('2026-12-15T11:00:00Z'));
    await before.add(result(80), INFO);
    expect(bpms(before)).toEqual([80, 70]);

    const after = new MeasurementHistory();
    expect(after.records.value).toEqual([]);
    await after.load();
    expect(after.records.value).toEqual(before.records.value);
    expect(after.records.value[1]).toEqual({
      id: 1,
      createdAt: '2026-12-15T10:00:00.000Z',
      bpm: 70,
      confidence: 'high',
      sqiMean: 0.9,
      durationSec: 23,
      fpsMean: 30,
      algorithmVersion: '1.1.0',
      device: { ua: navigator.userAgent, torch: 'on' },
    });
  });

  it('does not lose or repeat a result that is added while loading', async () => {
    await new MeasurementHistory().add(result(70), INFO);
    const history = new MeasurementHistory();
    await Promise.all([history.load(), history.add(result(80), INFO)]);
    expect(bpms(history)).toEqual([80, 70]);
  });

  it('deletes everything for good', async () => {
    const history = new MeasurementHistory();
    await history.add(result(70), INFO);
    await history.deleteAll();
    expect(history.records.value).toEqual([]);
    expect(await loadMeasurements()).toEqual([]);
  });

  it('still shows results when storage is blocked, and says so', async () => {
    block();
    const history = new MeasurementHistory();
    await history.load();
    expect(history.problem.value).toBe('load');
    await history.add(result(70), INFO);
    await history.add(result(80), INFO);
    expect(history.problem.value).toBe('save');
    expect(bpms(history)).toEqual([80, 70]);
    expect(new Set(history.records.value.map((r) => r.id)).size).toBe(2);
  });

  it('keeps showing results that could not be deleted', async () => {
    const history = new MeasurementHistory();
    await history.add(result(70), INFO);
    block();
    await history.deleteAll();
    expect(history.problem.value).toBe('delete');
    expect(bpms(history)).toEqual([70]);
  });
});
