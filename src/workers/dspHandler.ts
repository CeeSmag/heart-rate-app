// Message handling for the DSP worker (T5.4). Kept apart from the worker's global scope so that
// `dspClient` can also run it on the main thread where Workers are unavailable.
import { HrPipeline } from '@core/pipeline/hrPipeline';
import type { FromWorker, ToWorker } from './protocol';

export type Post = (message: FromWorker, transfer?: Transferable[]) => void;

export function createDspHandler(post: Post): (message: ToWorker) => void {
  let pipeline: HrPipeline | null = null;

  const handle = (message: ToWorker) => {
    if (message.type === 'init') {
      pipeline = new HrPipeline(message.config);
      return;
    }
    if (!pipeline) throw new Error(`"${message.type}" received before "init"`);
    if (message.type === 'samples') {
      for (const sample of message.batch) pipeline.push(sample);
      const update = pipeline.update();
      post({ type: 'update', update }, [update.waveformTail.buffer]);
    } else {
      post({ type: 'outcome', outcome: pipeline.finalize() });
    }
  };

  return (message) => {
    try {
      handle(message);
    } catch (e) {
      post({ type: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  };
}
