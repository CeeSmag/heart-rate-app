// Saved results as signals for the UI (T8.2). Storage can be blocked or full. Results are then
// still shown until the app is closed, and `problem` says what did not work.
import { computed, signal } from '@preact/signals';
import type { MeasurementResult, SourceInfo } from '@core/types';
import {
  deleteMeasurements,
  loadMeasurements,
  saveMeasurement,
  type MeasurementRecord,
} from '@services/storage.service';

export class MeasurementHistory {
  private readonly _records = signal<MeasurementRecord[]>([]);
  private readonly _problem = signal<'load' | 'save' | 'delete' | null>(null);
  private unsaved = 0;

  /** Newest first. */
  readonly records = computed(() => this._records.value);
  readonly problem = computed(() => this._problem.value);

  async load(): Promise<void> {
    try {
      const stored = await loadMeasurements();
      const known = new Set(stored.map((r) => r.id));
      this._records.value = [...this._records.value.filter((r) => !known.has(r.id)), ...stored];
    } catch {
      this._problem.value = 'load';
    }
  }

  async add(result: MeasurementResult, info: SourceInfo): Promise<void> {
    const { bpm, confidence, sqiMean, durationSec, fpsMean, algorithmVersion } = result;
    const record = {
      createdAt: new Date().toISOString(),
      bpm,
      confidence,
      sqiMean,
      durationSec,
      fpsMean,
      algorithmVersion,
      device: { ua: navigator.userAgent, torch: info.torch },
    };
    let id: number;
    try {
      id = await saveMeasurement(record);
      this._problem.value = null;
    } catch {
      id = --this.unsaved; // negative, so it never meets a stored id
      this._problem.value = 'save';
    }
    this._records.value = [{ id, ...record }, ...this._records.value];
  }

  async deleteAll(): Promise<void> {
    try {
      await deleteMeasurements();
      this._records.value = [];
      this._problem.value = null;
    } catch {
      this._problem.value = 'delete';
    }
  }
}
