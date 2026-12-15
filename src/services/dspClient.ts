// Typed access to the DSP worker, so nothing else deals with postMessage (T5.5).
import { defaultConfig, type AppConfig } from '@core/config';
import type { FrameSample, MeasurementOutcome, PipelineUpdate } from '@core/types';
import { createDspHandler } from '@workers/dspHandler';
import type { FromWorker, ToWorker } from '@workers/protocol';
import { WorkerError } from './errors';

const BATCH_MS = 100;

export interface DspClientOptions {
  onUpdate: (update: PipelineUpdate) => void;
  /** The client is unusable after this. Create a new one to try again. */
  onError: (error: WorkerError) => void;
  config?: AppConfig;
}

interface Connection {
  post: (message: ToWorker) => void;
  close: () => void;
}

interface PendingOutcome {
  promise: Promise<MeasurementOutcome>;
  resolve: (outcome: MeasurementOutcome) => void;
  reject: (error: WorkerError) => void;
}

function createPendingOutcome(): PendingOutcome {
  const pending = {} as PendingOutcome;
  pending.promise = new Promise((resolve, reject) => Object.assign(pending, { resolve, reject }));
  return pending;
}

/** Processes the samples of one measurement. Create a new client for the next one. */
export class DspClient {
  private readonly connection: Connection;
  private batch: FrameSample[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private pending: PendingOutcome | null = null;
  private closed = false;

  constructor(private readonly options: DspClientOptions) {
    const receive = (message: FromWorker) => this.receive(message);
    this.connection = connectWorker(receive) ?? connectInline(receive);
    this.connection.post({ type: 'init', config: options.config ?? defaultConfig });
  }

  push(sample: FrameSample): void {
    if (this.closed) return;
    this.batch.push(sample);
    this.timer ??= setTimeout(() => this.flush(), BATCH_MS);
  }

  /** Result over everything pushed so far. Rejects if the worker fails or the client is closed. */
  finalize(): Promise<MeasurementOutcome> {
    if (this.closed) return Promise.reject(new WorkerError('The DSP client is closed.'));
    if (!this.pending) {
      this.pending = createPendingOutcome();
      this.flush();
      this.connection.post({ type: 'finalize' });
    }
    return this.pending.promise;
  }

  /** Stop the worker. Safe to call more than once. */
  close(): void {
    this.shutDown(new WorkerError('The DSP client was closed.'));
  }

  private flush(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    if (this.batch.length === 0) return;
    const { batch } = this;
    this.batch = [];
    this.connection.post({ type: 'samples', batch });
  }

  private receive(message: FromWorker): void {
    if (this.closed) return;
    if (message.type === 'update') {
      this.options.onUpdate(message.update);
    } else if (message.type === 'outcome') {
      this.pending?.resolve(message.outcome);
      this.pending = null;
    } else {
      const error = new WorkerError(message.message);
      this.shutDown(error);
      this.options.onError(error);
    }
  }

  private shutDown(reason: WorkerError): void {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.timer);
    this.batch = [];
    this.connection.close();
    this.pending?.reject(reason);
    this.pending = null;
  }
}

function connectWorker(receive: (message: FromWorker) => void): Connection | null {
  if (typeof Worker === 'undefined') return null;
  try {
    const worker = new Worker(new URL('../workers/dsp.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (event: MessageEvent<FromWorker>) => receive(event.data);
    worker.onerror = (event) =>
      receive({ type: 'error', message: event.message || 'The DSP worker failed to load.' });
    return { post: (message) => worker.postMessage(message), close: () => worker.terminate() };
  } catch {
    return null; // e.g. blocked by a content security policy
  }
}

/** Same processing on the main thread. Answers arrive asynchronously, like those of a worker. */
function connectInline(receive: (message: FromWorker) => void): Connection {
  const handle = createDspHandler((message) => queueMicrotask(() => receive(message)));
  return { post: handle, close: () => {} };
}
