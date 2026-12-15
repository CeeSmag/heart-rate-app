import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultConfig } from '@core/config';
import { generateSyntheticPpg } from '@core/dsp/index';
import type { PipelineUpdate } from '@core/types';
import { DspClient } from '@services/dspClient';
import { createDspHandler } from '@workers/dspHandler';
import type { FromWorker, ToWorker } from '@workers/protocol';

const { samples } = generateSyntheticPpg({ hrBpm: 72, durationSec: 24, snrDb: 20 });

/** Runs the real handler behind a Worker-like object, copying messages as a browser would. */
class FakeWorker {
  static instances: FakeWorker[] = [];
  received: ToWorker[] = [];
  terminated = false;
  onmessage: ((e: { data: FromWorker }) => void) | null = null;
  onerror: ((e: { message: string }) => void) | null = null;
  private readonly handle = createDspHandler((message, transfer) => {
    const data = structuredClone(message, { transfer });
    queueMicrotask(() => this.onmessage?.({ data }));
  });

  constructor() {
    FakeWorker.instances.push(this);
  }
  postMessage(message: ToWorker) {
    const copy = structuredClone(message);
    this.received.push(copy);
    this.handle(copy);
  }
  terminate() {
    this.terminated = true;
  }
}

function connect() {
  const updates: PipelineUpdate[] = [];
  const onError = vi.fn();
  const client = new DspClient({ onUpdate: (u) => updates.push(u), onError });
  return { client, updates, onError, worker: FakeWorker.instances.at(-1) as FakeWorker };
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeWorker.instances = [];
  vi.stubGlobal('Worker', FakeWorker);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('DspClient (T5.5)', () => {
  it.each([
    ['a worker', FakeWorker],
    ['no Worker support', undefined],
    [
      'a blocked worker',
      function Blocked() {
        throw new Error('blocked');
      },
    ],
  ])('measures the heart rate with %s', async (_name, worker) => {
    vi.stubGlobal('Worker', worker);
    const { client, updates, onError } = connect();
    for (const s of samples) client.push(s);
    expect(await client.finalize()).toMatchObject({ result: { bpm: 72, confidence: 'high' } });
    expect(updates.at(-1)?.latest?.bpm).toBeCloseTo(72, 0);
    expect(updates.at(-1)?.waveformTail.length).toBe(150);
    expect(onError).not.toHaveBeenCalled();
  });

  it('sends samples in batches every 100 ms', async () => {
    const { client, updates, worker } = connect();
    expect(worker.received).toEqual([{ type: 'init', config: defaultConfig }]);
    for (const s of samples.slice(0, 9)) {
      client.push(s);
      await vi.advanceTimersByTimeAsync(34);
    }
    const sizes = worker.received.flatMap((m) => (m.type === 'samples' ? [m.batch.length] : []));
    expect(sizes).toEqual([3, 3, 3]);
    expect(updates).toHaveLength(3);
  });

  it('sends nothing while idle', async () => {
    const { worker } = connect();
    await vi.advanceTimersByTimeAsync(1000);
    expect(worker.received).toHaveLength(1);
  });

  it('gives the same promise when finalized twice', () => {
    const { client, worker } = connect();
    expect(client.finalize()).toBe(client.finalize());
    expect(worker.received.filter((m) => m.type === 'finalize')).toHaveLength(1);
  });

  it('stops everything on close', async () => {
    const { client, updates, onError, worker } = connect();
    client.push(samples[0]!);
    const result = client.finalize();
    client.push(samples[1]!);
    client.close();
    client.close();
    await expect(result).rejects.toMatchObject({ code: 'E_WORKER' });
    await expect(client.finalize()).rejects.toMatchObject({ code: 'E_WORKER' });
    await vi.advanceTimersByTimeAsync(1000);
    expect(worker.terminated).toBe(true);
    expect(updates).toEqual([]);
    expect(onError).not.toHaveBeenCalled();
  });

  it('reports a crashed worker once and rejects the pending result', async () => {
    const { client, onError, worker } = connect();
    const result = client.finalize();
    worker.onerror?.({ message: '' });
    worker.onerror?.({ message: 'again' });
    await expect(result).rejects.toMatchObject({ code: 'E_WORKER' });
    expect(onError).toHaveBeenCalledOnce();
    expect(worker.terminated).toBe(true);
  });
});

describe('createDspHandler (T5.4)', () => {
  it('transfers the waveform instead of copying it', () => {
    const post = vi.fn();
    const handle = createDspHandler(post);
    handle({ type: 'init', config: defaultConfig });
    handle({ type: 'samples', batch: samples });
    const [message, transfer] = post.mock.calls[0] as [
      Extract<FromWorker, { type: 'update' }>,
      Transferable[],
    ];
    expect(transfer).toEqual([message.update.waveformTail.buffer]);
  });

  it('answers with an error instead of throwing', () => {
    const post = vi.fn();
    createDspHandler(post)({ type: 'finalize' });
    expect(post).toHaveBeenCalledWith({
      type: 'error',
      message: '"finalize" received before "init"',
    });
  });
});
