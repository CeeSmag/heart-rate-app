// Saved measurements in IndexedDB (T8.1, IMPLEMENTATION_PLAN.md §11). Only results are stored,
// never pictures or the raw signal.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { MeasurementResult, SourceInfo } from '@core/types';

const DB_NAME = 'hr-app';
/** Raise this together with a new step in `upgrade`. Never change an existing step. */
const DB_VERSION = 1;

export interface MeasurementRecord extends Pick<
  MeasurementResult,
  'bpm' | 'confidence' | 'sqiMean' | 'durationSec' | 'fpsMean' | 'algorithmVersion'
> {
  id: number;
  /** ISO time, UTC. */
  createdAt: string;
  device: { ua: string; torch: SourceInfo['torch'] };
}

interface Schema extends DBSchema {
  measurements: { key: number; value: MeasurementRecord; indexes: { byDate: string } };
}

/** The connection is closed after each use, so no tab can block an upgrade or a deletion. */
async function withDb<T>(use: (db: IDBPDatabase<Schema>) => Promise<T>): Promise<T> {
  const db = await openDB<Schema>(DB_NAME, DB_VERSION, {
    upgrade(database, oldVersion) {
      if (oldVersion < 1) {
        const store = database.createObjectStore('measurements', {
          keyPath: 'id',
          autoIncrement: true,
        });
        store.createIndex('byDate', 'createdAt');
      }
    },
  });
  try {
    return await use(db);
  } finally {
    db.close();
  }
}

/** Returns the id of the stored record. */
export function saveMeasurement(record: Omit<MeasurementRecord, 'id'>): Promise<number> {
  return withDb((db) => db.add('measurements', record as MeasurementRecord));
}

/** Newest first. */
export function loadMeasurements(): Promise<MeasurementRecord[]> {
  return withDb(async (db) => (await db.getAllFromIndex('measurements', 'byDate')).reverse());
}

export function deleteMeasurements(): Promise<void> {
  return withDb((db) => db.clear('measurements'));
}
