// Development only: turns a finished session into a recording for the dev server (T6.7).
// Guard every use with `import.meta.env.DEV`.
import type { AppResult, Recording } from '@services/devRecorder';
import type { FinishedSession } from './measurementController';
import type { MeasurementState } from './measurementMachine';

/** `null` for sessions that did not use the camera or ended before it delivered anything. */
export function toRecording(session: FinishedSession): Recording | null {
  const { source, info, samples, end } = session;
  if (source !== 'camera' || samples.length < 2) return null;
  return { samples, source: info, app: toAppResult(end) };
}

function toAppResult(end: MeasurementState): AppResult {
  const none = { bpm: null, confidence: '', sqi: null };
  switch (end.name) {
    case 'result': {
      const { bpm, confidence, sqiMean } = end.result;
      return { end: 'result', detail: '', bpm, confidence, sqi: sqiMean };
    }
    case 'retry':
      return { end: 'retry', detail: end.reason, ...none };
    case 'error':
      return { end: 'error', detail: end.error.code, ...none };
    default:
      return { end: 'cancelled', detail: '', ...none };
  }
}
