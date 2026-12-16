import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { generateSyntheticPpg } from '@core/dsp/index';
import { parseSamplesCsv } from '@core/samplesCsv';
import { recordingHandler } from '../../../tools/devRecorder';

let dir: string;
let server: Server;
let base: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'recorder-'));
  const handle = recordingHandler(join(dir, 'raw'));
  server = createServer((req, res) => void handle(req, res));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(dir, { recursive: true });
});

const { samples } = generateSyntheticPpg({ hrBpm: 72, durationSec: 12 });
const recording = {
  samples: samples.map((s) => ({ ...s, t: s.t + 5000 })),
  source: { width: 240, height: 320, torch: 'on', deviceLabel: 'Back Camera, "wide"' },
  app: { end: 'result', detail: '', bpm: 72, confidence: 'high', sqi: 0.9 },
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)',
  algorithmVersion: '1.1.0',
};

async function send(method: string, path: string, body: unknown, headers = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as { id: string; error?: string } };
}
const read = (name: string) => readFile(join(dir, 'raw', name), 'utf8');

describe('development recorder (T4.13)', () => {
  it('stores a recording that can be replayed, then its labels', async () => {
    const { status, body } = await send('POST', '/', recording);
    expect(status).toBe(201);
    const saved = parseSamplesCsv(await read(`${body.id}.csv`));
    expect(saved).toHaveLength(samples.length);
    expect(saved[0]?.t).toBe(0);
    expect(saved[10]?.r).toBeCloseTo(samples[10]?.r ?? 0, 4);
    const meta = JSON.parse(await read(`${body.id}.json`)) as Record<string, unknown>;
    expect(meta).toMatchObject({ torch: 'on', frame: '240x320', refBpm: null });
    expect(meta.app).toEqual(recording.app);
    expect(meta.fps).toBeCloseTo(30, 3);

    const labels = {
      refBpm: 71,
      refDevice: 'blood-pressure-monitor',
      condition: 'rest',
      person: 3,
      skinTone: 'IV',
    };
    expect((await send('PUT', `/${body.id}`, labels)).status).toBe(200);
    expect(JSON.parse(await read(`${body.id}.json`))).toMatchObject(labels);
    expect(await read('index.csv')).toBe(
      'file,ref_bpm,device,condition,skin_tone,quality_label,source\n' +
        `raw/${body.id}.csv,71,iPhone Back Camera wide,rest,IV,clean,real\n`,
    );
  });

  it.each<[string, string, string, unknown, Record<string, string>]>([
    ['no samples', 'POST', '/', { ...recording, samples: [] }, {}],
    ['a broken sample', 'POST', '/', { ...recording, samples: [samples[0], { t: 'x' }] }, {}],
    ['an unknown app result', 'POST', '/', { ...recording, app: { end: 'x' } }, {}],
    ['broken JSON', 'POST', '/', '{', {}],
    ['another content type', 'POST', '/', recording, { 'content-type': 'text/plain' }],
    ['another website', 'POST', '/', recording, { origin: 'https://evil.example' }],
    ['an oversized body', 'POST', '/', JSON.stringify('x'.repeat(10_000_001)), {}],
    ['an unknown recording', 'PUT', '/2026-01-01T00-00-00-000Z', { refBpm: 70 }, {}],
    ['a path outside the folder', 'PUT', '/..%2F..%2Fpackage', { refBpm: 70 }, {}],
    ['an impossible heart rate', 'PUT', '/2026-01-01T00-00-00-000Z', { refBpm: 700 }, {}],
    ['an unknown condition', 'PUT', '/2026-01-01T00-00-00-000Z', { condition: 'x' }, {}],
    ['a name as person', 'PUT', '/2026-01-01T00-00-00-000Z', { person: 'Ada' }, {}],
    ['an unknown skin type', 'PUT', '/2026-01-01T00-00-00-000Z', { skinTone: 'x' }, {}],
  ])('rejects %s and writes nothing', async (_name, method, path, body, headers) => {
    expect((await send(method, path, body, headers)).status).toBe(400);
    expect(await readdir(dir)).toEqual([]);
  });

  it('does not list or serve recordings', async () => {
    expect((await fetch(base)).status).toBe(405);
  });
});
