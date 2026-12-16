// Development only: sends recordings to the dev server (T4.14). Guard every use with
// `import.meta.env.DEV`, so that production builds leave this module out.
import { ALGORITHM_VERSION } from '@core/config';
import type { FrameSample, SourceInfo } from '@core/types';

const ENDPOINT = '/__dev/recordings';

/** What the app itself made of the recording. */
export interface AppResult {
  end: 'result' | 'retry' | 'error' | 'cancelled';
  /** Retry reason or error code. */
  detail: string;
  bpm: number | null;
  confidence: string;
  sqi: number | null;
}

export interface Recording {
  samples: FrameSample[];
  source: SourceInfo;
  app: AppResult;
}

export interface RecordingLabels {
  refBpm: number | null;
  refDevice: string;
  condition: string;
  /** Number from the consent form, never a name. */
  person: number | null;
  /** Fitzpatrick scale, I to VI. */
  skinTone: string;
}

async function send(method: string, url: string, body: unknown): Promise<string> {
  const res = await fetch(url, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const reply = (await res.json()) as { id?: string; error?: string };
  if (!res.ok || !reply.id) throw new Error(reply.error ?? `HTTP ${res.status}`);
  return reply.id;
}

const saves = new WeakMap<Recording, Promise<string>>();

/**
 * Returns the id of the stored recording. Stores each recording once, also if the form that asks
 * for it is drawn again in another place. A failed try can be repeated.
 */
export function saveRecording(recording: Recording): Promise<string> {
  const known = saves.get(recording);
  if (known) return known;
  const { samples, source, app } = recording;
  const saving = send('POST', ENDPOINT, {
    samples,
    source,
    app,
    userAgent: navigator.userAgent,
    algorithmVersion: ALGORITHM_VERSION,
  });
  saves.set(recording, saving);
  saving.catch(() => saves.delete(recording));
  return saving;
}

export async function labelRecording(id: string, labels: RecordingLabels): Promise<void> {
  await send('PUT', `${ENDPOINT}/${id}`, labels);
}
