// Web Worker entry point: keeps the signal processing off the main thread (ADR-002).
import { createDspHandler } from './dspHandler';
import type { ToWorker } from './protocol';

const scope = self as unknown as DedicatedWorkerGlobalScope;
const handle = createDspHandler((message, transfer = []) => scope.postMessage(message, transfer));
scope.onmessage = (event: MessageEvent<ToWorker>) => handle(event.data);
