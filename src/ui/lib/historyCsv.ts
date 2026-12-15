// CSV export of the saved results (T8.5).
import type { MeasurementRecord } from '@services/storage.service';

const COLUMNS: [string, (r: MeasurementRecord) => string | number][] = [
  ['time_utc', (r) => r.createdAt],
  ['bpm', (r) => r.bpm],
  ['confidence', (r) => r.confidence],
  ['signal_quality', (r) => r.sqiMean.toFixed(3)],
  ['duration_s', (r) => r.durationSec.toFixed(1)],
  ['frames_per_s', (r) => r.fpsMean.toFixed(1)],
  ['flash', (r) => r.device.torch],
  ['algorithm_version', (r) => r.algorithmVersion],
  ['browser', (r) => r.device.ua],
];

const quote = (value: string | number) =>
  /[",\n]/.test(String(value)) ? `"${String(value).replace(/"/g, '""')}"` : String(value);

/** Oldest first, as expected in a spreadsheet. */
export function historyCsv(newestFirst: readonly MeasurementRecord[]): string {
  const rows = newestFirst.map((r) => COLUMNS.map(([, read]) => quote(read(r))).join(','));
  return [COLUMNS.map(([name]) => name).join(','), ...rows.reverse()].join('\n') + '\n';
}
