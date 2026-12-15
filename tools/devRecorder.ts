// Development only: saves recordings sent by a phone on the same network to datasets/raw/
// (T4.13, IMPLEMENTATION_PLAN.md §9.1). Runs with `npm run dev`, never in a production build.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { measureTiming } from '../src/core/dsp/resample.ts';
import { formatSamplesCsv } from '../src/core/samplesCsv.ts';
import type { FrameSample } from '../src/core/types';
import type { AppResult } from '../src/services/devRecorder';

export const RECORDINGS_PATH = '/__dev/recordings';

const COLUMNS = ['t', 'r', 'g', 'b', 'rStd', 'clipRatio'] as const;
const CONDITIONS = ['', 'rest', 'post-exercise', 'bad-motion', 'bad-pressure'];
const REFERENCES = ['', 'oximeter', 'blood-pressure-monitor', 'chest-strap', 'watch', 'counted'];
const SKIN_TONES = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];
const ENDS = ['result', 'retry', 'error', 'cancelled'] as const;
const MAX_BODY_BYTES = 10_000_000;

class BadRequest extends Error {}

interface Labels {
  refBpm: number | null;
  refDevice: string;
  condition: string;
  person: number | null;
  skinTone: string;
}

interface Metadata extends Labels {
  id: string;
  userAgent: string;
  algorithmVersion: string;
  camera: string;
  torch: string;
  frame: string;
  fps: number;
  maxGapMs: number;
  durationSec: number;
  app: AppResult;
}

type Json = Record<string, unknown>;

const asObject = (v: unknown): Json => {
  if (typeof v !== 'object' || v === null || Array.isArray(v))
    throw new BadRequest('not an object');
  return v as Json;
};
const text = (v: unknown) => (typeof v === 'string' ? v.slice(0, 300) : '');

function parseSamples(v: unknown): FrameSample[] {
  if (!Array.isArray(v) || v.length < 2) throw new BadRequest('samples missing');
  return v.map((item) => {
    const s = asObject(item);
    if (!COLUMNS.every((c) => Number.isFinite(s[c]))) throw new BadRequest('invalid sample');
    return s as unknown as FrameSample;
  });
}

function parseLabels(v: Json): Labels {
  const refBpm = v.refBpm ?? null;
  if (refBpm !== null && !(typeof refBpm === 'number' && refBpm >= 30 && refBpm <= 240)) {
    throw new BadRequest('refBpm must be between 30 and 240');
  }
  const condition = text(v.condition);
  const refDevice = text(v.refDevice);
  if (!CONDITIONS.includes(condition)) throw new BadRequest('unknown condition');
  if (!REFERENCES.includes(refDevice)) throw new BadRequest('unknown refDevice');
  const person = v.person ?? null;
  if (person !== null && !(Number.isInteger(person) && Number(person) >= 1)) {
    throw new BadRequest('person must be a number from 1');
  }
  const skinTone = text(v.skinTone);
  if (!SKIN_TONES.includes(skinTone)) throw new BadRequest('unknown skinTone');
  return { refBpm, refDevice, condition, person: person as number | null, skinTone };
}

function parseAppResult(v: unknown): AppResult {
  const app = asObject(v);
  const number = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : null);
  const end = ENDS.find((e) => e === app.end);
  if (!end) throw new BadRequest('unknown app result');
  return {
    end,
    detail: text(app.detail),
    bpm: number(app.bpm),
    confidence: text(app.confidence),
    sqi: number(app.sqi),
  };
}

async function readJson(req: IncomingMessage): Promise<Json> {
  // JSON requests from other websites need CORS approval, which this server never gives.
  if (!req.headers['content-type']?.startsWith('application/json')) {
    throw new BadRequest('expected JSON');
  }
  const { origin } = req.headers;
  const host = req.headers.host ?? req.headers[':authority']; // HTTP/2, used by the https server
  if (origin && new URL(origin).host !== host) throw new BadRequest('wrong origin');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new BadRequest('recording too large');
    chunks.push(chunk);
  }
  try {
    return asObject(JSON.parse(Buffer.concat(chunks).toString('utf8')));
  } catch {
    throw new BadRequest('invalid JSON');
  }
}

async function writeMetadata(dir: string, meta: Metadata): Promise<void> {
  await writeFile(join(dir, `${meta.id}.json`), JSON.stringify(meta, null, 2) + '\n');

  // index.csv is rebuilt from the metadata files, so deleting a recording's files is enough.
  const names = (await readdir(dir)).filter((name) => name.endsWith('.json')).sort();
  const rows = await Promise.all(
    names.map(async (name) => {
      const m = JSON.parse(await readFile(join(dir, name), 'utf8')) as Metadata;
      const quality = m.condition && (m.condition.startsWith('bad-') ? 'bad' : 'clean');
      const device = `${/iPhone|iPad|Android/.exec(m.userAgent)?.[0] ?? 'desktop'} ${m.camera}`;
      const cells = [
        `raw/${m.id}.csv`,
        m.refBpm ?? '',
        device,
        m.condition,
        m.skinTone ?? '',
        quality,
        'real',
      ];
      return cells
        .map((c) =>
          String(c)
            .replace(/[",\s]+/g, ' ')
            .trim(),
        )
        .join(',');
    }),
  );
  const header = 'file,ref_bpm,device,condition,skin_tone,quality_label,source';
  await writeFile(join(dir, 'index.csv'), [header, ...rows].join('\n') + '\n');
}

async function create(dir: string, body: Json): Promise<Metadata> {
  const samples = parseSamples(body.samples);
  const source = asObject(body.source);
  const timing = measureTiming(Float64Array.from(samples, (s) => s.t));
  const meta: Metadata = {
    id: new Date().toISOString().replace(/[:.]/g, '-'),
    userAgent: text(body.userAgent),
    algorithmVersion: text(body.algorithmVersion),
    camera: text(source.deviceLabel),
    torch: text(source.torch),
    frame: `${Number(source.width)}x${Number(source.height)}`,
    ...timing,
    app: parseAppResult(body.app),
    ...parseLabels({}),
  };
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, `${meta.id}.csv`), formatSamplesCsv(samples));
  await writeMetadata(dir, meta);
  return meta;
}

async function label(dir: string, id: string, body: Json): Promise<Metadata> {
  const labels = parseLabels(body);
  if (!/^[\dTZ-]+$/.test(id)) throw new BadRequest('invalid id');
  const file = await readFile(join(dir, `${id}.json`), 'utf8').catch(() => {
    throw new BadRequest('unknown recording');
  });
  const meta = { ...(JSON.parse(file) as Metadata), ...labels };
  await writeMetadata(dir, meta);
  return meta;
}

/** `POST /` stores a recording, `PUT /<id>` adds the reference heart rate and condition. */
export function recordingHandler(dir: string, log: (message: string) => void = () => {}) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const reply = (status: number, body: Json) => {
      res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    };
    const id = (req.url ?? '/').split('?')[0]?.slice(1) ?? '';
    try {
      if (req.method === 'POST' && id === '') {
        const m = await create(dir, await readJson(req));
        const { end, detail, bpm, confidence } = m.app;
        const outcome = bpm === null ? `${end} ${detail}`.trim() : `${bpm} BPM, ${confidence}`;
        log(`saved ${m.id}: ${m.durationSec.toFixed(1)} s, ${m.fps.toFixed(1)} fps, ${outcome}`);
        reply(201, { id: m.id });
      } else if (req.method === 'PUT' && id !== '') {
        const m = await label(dir, id, await readJson(req));
        log(`labelled ${m.id}: ${m.refBpm ?? '-'} BPM ${m.refDevice}, ${m.condition || '-'}`);
        reply(200, { id: m.id });
      } else {
        reply(405, { error: 'method not allowed' });
      }
    } catch (e) {
      if (!(e instanceof BadRequest)) log(`failed: ${String(e)}`);
      reply(e instanceof BadRequest ? 400 : 500, { error: (e as Error).message });
    }
  };
}

export function devRecorder(dir: string): Plugin {
  return {
    name: 'dev-recorder',
    apply: 'serve',
    configureServer(server) {
      const handle = recordingHandler(dir, (message) =>
        server.config.logger.info(`[recorder] ${message}`, { timestamp: true }),
      );
      server.middlewares.use(RECORDINGS_PATH, (req, res) => void handle(req, res));
    },
  };
}
