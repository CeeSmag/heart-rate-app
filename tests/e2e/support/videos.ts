// Generated camera pictures for the browser tests (T10.1). Chromium plays them in a loop as if
// they came from the camera. Nothing is recorded from a person.
import { closeSync, mkdirSync, openSync, writeSync } from 'node:fs';
import { join } from 'node:path';

export const VIDEO_DIR = join('node_modules', '.cache', 'e2e-videos');
export const REFERENCE_BPM = 72;

const WIDTH = 320;
const HEIGHT = 240;
const FPS = 30;

/** Brightness of a lit fingertip (about R 200, G 35, B 20) or of a dark room. */
const FINGER = { y: 84, u: 98, v: 204 };
const DARK = { y: 20, u: 128, v: 128 };

type Picture = { y: number; u: number; v: number };

/** Two heart beat harmonics. More blood means less light, so a beat is a dip. */
function pulse(t: number): number {
  const phase = (2 * Math.PI * REFERENCE_BPM * t) / 60;
  return -3 * Math.sin(phase) - Math.sin(2 * phase);
}

/** Repeatable noise between -1 and 1. */
function noise(i: number): number {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return 2 * (x - Math.floor(x)) - 1;
}

const VIDEOS = {
  /** Steady finger. 10 s hold 12 whole beats, so the loop has no jump. */
  finger: { seconds: 10, picture: (t) => ({ ...FINGER, y: FINGER.y + pulse(t) }) },
  /** The finger is lifted for 3 s, every 11 s. */
  lifted: {
    seconds: 11,
    picture: (t) => (t < 8 ? { ...FINGER, y: FINGER.y + pulse(t) } : DARK),
  },
  /** A finger without any pulse. */
  noPulse: { seconds: 30, picture: (t) => ({ ...FINGER, y: FINGER.y + 4 * noise(t * FPS) }) },
} satisfies Record<string, { seconds: number; picture: (t: number) => Picture }>;

export type VideoName = keyof typeof VIDEOS;
export const videoPath = (name: VideoName) => join(VIDEO_DIR, `${name}.y4m`);

export default function createVideos(): void {
  mkdirSync(VIDEO_DIR, { recursive: true });
  const chroma = (WIDTH * HEIGHT) / 4;
  const frame = Buffer.alloc(WIDTH * HEIGHT + 2 * chroma);
  for (const name of Object.keys(VIDEOS) as VideoName[]) {
    const { seconds, picture } = VIDEOS[name];
    const file = openSync(videoPath(name), 'w');
    writeSync(file, `YUV4MPEG2 W${WIDTH} H${HEIGHT} F${FPS}:1 Ip A1:1 C420\n`);
    for (let i = 0; i < seconds * FPS; i++) {
      const { y, u, v } = picture(i / FPS);
      frame.fill(Math.round(y), 0, WIDTH * HEIGHT);
      frame.fill(u, WIDTH * HEIGHT, WIDTH * HEIGHT + chroma);
      frame.fill(v, WIDTH * HEIGHT + chroma);
      writeSync(file, 'FRAME\n');
      writeSync(file, frame);
    }
    closeSync(file);
  }
}
