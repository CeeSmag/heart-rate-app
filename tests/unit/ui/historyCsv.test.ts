import { describe, expect, it } from 'vitest';
import type { MeasurementRecord } from '@services/storage.service';
import { historyCsv } from '@ui/lib/historyCsv';

const record = (id: number, ua: string): MeasurementRecord => ({
  id,
  createdAt: `2026-12-1${id}T10:00:00.000Z`,
  bpm: 70 + id,
  confidence: 'high',
  sqiMean: 0.91234,
  durationSec: 23.04,
  fpsMean: 29.98,
  algorithmVersion: '1.1.0',
  device: { ua, torch: 'on' },
});

describe('historyCsv (T8.5)', () => {
  it('writes the oldest result first and quotes the browser name', () => {
    const csv = historyCsv([record(2, 'plain'), record(1, 'Mozilla/5.0 (KHTML, like "Gecko")')]);
    expect(csv.split('\n')).toEqual([
      'time_utc,bpm,confidence,signal_quality,duration_s,frames_per_s,flash,algorithm_version,browser',
      '2026-12-11T10:00:00.000Z,71,high,0.912,23.0,30.0,on,1.1.0,"Mozilla/5.0 (KHTML, like ""Gecko"")"',
      '2026-12-12T10:00:00.000Z,72,high,0.912,23.0,30.0,on,1.1.0,plain',
      '',
    ]);
  });
});
