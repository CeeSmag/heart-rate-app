// Deterministic synthetic contact-PPG signal generator for unit & property tests (T3.3).
import type { FrameSample } from '../types';

export interface MotionSpike {
  tSec: number;
  widthSec: number;
  amplitude: number;
}

export interface SyntheticPpgParams {
  /** Constant BPM or instantaneous BPM(tSec). */
  hrBpm: number | ((tSec: number) => number);
  durationSec?: number;
  fsHz?: number;
  dcLevel?: number;
  /** Peak-to-mean AC modulation ratio (default 0.015 = 1.5%). */
  acRatio?: number;
  /** Relative amplitude of 2nd harmonic / dicrotic notch (default 0.35). */
  harmonic2Ratio?: number;
  /** Respiratory modulation frequency in Hz (default 0.25). */
  respHz?: number;
  /** Respiratory amplitude relative to DC (default 0.008). */
  respRatio?: number;
  /** Linear baseline drift in intensity units per second (default 0). */
  driftPerSec?: number;
  /** Explicit additive Gaussian noise std-dev in intensity units (overrides snrDb if set). */
  noiseStd?: number;
  /** Target signal-to-noise ratio in dB relative to pulse RMS (ignored if noiseStd is set). */
  snrDb?: number;
  /** Optional Gaussian motion artefact spikes. */
  motionSpikes?: MotionSpike[];
  /** Uniform timestamp jitter half-range in milliseconds (default 0). */
  jitterMs?: number;
  /** Probability [0, 1) of dropping each non-initial frame (default 0). */
  dropRate?: number;
  /** Sensor clip ceiling (default 255). */
  clipCeiling?: number;
  /** Baseline clipRatio before saturation kicks in (default 0.02). */
  baseClipRatio?: number;
  /** Deterministic PRNG seed (default 12345). */
  seed?: number;
}

export interface SyntheticPpgResult {
  samples: FrameSample[];
  t: Float64Array;
  r: Float64Array;
  g: Float64Array;
  b: Float64Array;
  rStd: Float64Array;
  clipRatio: Float64Array;
}

/** Mulberry32 deterministic PRNG returning floats in [0, 1). */
function createPrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createNormalPrng(rand: () => number): () => number {
  let spare: number | null = null;
  return () => {
    if (spare !== null) {
      const val = spare;
      spare = null;
      return val;
    }
    let u = 0;
    while (u <= 1e-12) u = rand();
    const v = rand();
    const mag = Math.sqrt(-2 * Math.log(u));
    const angle = 2 * Math.PI * v;
    spare = mag * Math.sin(angle);
    return mag * Math.cos(angle);
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Generate a realistic synthetic contact-PPG recording (`FrameSample[]` + parallel typed arrays).
 * Models inverted red-channel absorption, 2nd harmonic, respiratory drift, linear drift,
 * Gaussian sensor noise (via `snrDb` or `noiseStd`), motion spikes, clipping, jitter, and drops.
 */
export function generateSyntheticPpg(params: SyntheticPpgParams): SyntheticPpgResult {
  const durationSec = params.durationSec ?? 12;
  const fsHz = params.fsHz ?? 30;
  const dcLevel = params.dcLevel ?? 185;
  const acRatio = params.acRatio ?? 0.015;
  const harmonic2Ratio = params.harmonic2Ratio ?? 0.35;
  const respHz = params.respHz ?? 0.25;
  const respRatio = params.respRatio ?? 0.008;
  const driftPerSec = params.driftPerSec ?? 0;
  const motionSpikes = params.motionSpikes ?? [];
  const jitterMs = params.jitterMs ?? 0;
  const dropRate = params.dropRate ?? 0;
  const clipCeiling = params.clipCeiling ?? 255;
  const baseClipRatio = params.baseClipRatio ?? 0.02;

  const rand = createPrng(params.seed ?? 12345);
  const randn = createNormalPrng(rand);

  const dtMs = 1000 / fsHz;
  const totalFrames = Math.max(2, Math.round(durationSec * fsHz));

  // Build monotonic timestamps with optional drops & jitter
  const times: number[] = [];
  for (let k = 0; k < totalFrames; k++) {
    if (k > 0 && dropRate > 0 && rand() < dropRate) continue;
    const jitter = k > 0 && jitterMs > 0 ? (rand() * 2 - 1) * jitterMs : 0;
    let tVal = Math.max(0, k * dtMs + jitter);
    const prev = times[times.length - 1];
    if (prev !== undefined && tVal <= prev + 0.5) {
      tVal = prev + 0.5;
    }
    times.push(tVal);
  }

  const n = times.length;
  const acAmp = dcLevel * acRatio;
  // Pulse RMS for sin + harmonic2Ratio * sin(2w) is acAmp * sqrt((1 + h2^2) / 2)
  const pulseRms = acAmp * Math.sqrt((1 + harmonic2Ratio * harmonic2Ratio) / 2);
  let sigmaNoise = 0;
  if (params.noiseStd !== undefined) {
    sigmaNoise = params.noiseStd;
  } else if (params.snrDb !== undefined) {
    sigmaNoise = pulseRms / Math.pow(10, params.snrDb / 20);
  }

  const tArr = new Float64Array(n);
  const rArr = new Float64Array(n);
  const gArr = new Float64Array(n);
  const bArr = new Float64Array(n);
  const rStdArr = new Float64Array(n);
  const clipArr = new Float64Array(n);
  const samples: FrameSample[] = new Array<FrameSample>(n);

  const phase0 = rand() * 2 * Math.PI;
  let phase = phase0;
  const hrFn = typeof params.hrBpm === 'function' ? params.hrBpm : () => params.hrBpm as number;

  for (let i = 0; i < n; i++) {
    const tMs = times[i] ?? 0;
    const tSec = tMs / 1000;
    if (i > 0) {
      const dtSec = (tMs - (times[i - 1] ?? 0)) / 1000;
      const instHz = hrFn(tSec) / 60;
      phase += 2 * Math.PI * instHz * dtSec;
    }

    const pulse = Math.sin(phase) + harmonic2Ratio * Math.sin(2 * phase + 0.6);
    const resp = respRatio * dcLevel * Math.sin(2 * Math.PI * respHz * tSec + 0.3);
    const drift = driftPerSec * tSec;
    const noise = sigmaNoise > 0 ? randn() * sigmaNoise : 0;

    let motion = 0;
    for (const spike of motionSpikes) {
      const z = (tSec - spike.tSec) / Math.max(1e-3, spike.widthSec);
      motion += spike.amplitude * Math.exp(-0.5 * z * z);
    }

    // Minus sign: more blood during systole absorbs more light -> lower red intensity
    const rawR = dcLevel - acAmp * pulse + resp + drift + noise + motion;
    const clippedR = clamp(rawR, 0, clipCeiling);
    const satExtra = clamp((rawR - (clipCeiling - 12)) / 15, 0, 1);
    const clipRatio = clamp(baseClipRatio + 0.7 * satExtra, 0, 1);
    const g = clamp(clippedR * 0.22, 0, 255);
    const b = clamp(clippedR * 0.12, 0, 255);
    const rStd = 8.5;

    tArr[i] = tMs;
    rArr[i] = clippedR;
    gArr[i] = g;
    bArr[i] = b;
    rStdArr[i] = rStd;
    clipArr[i] = clipRatio;

    samples[i] = {
      t: tMs,
      r: clippedR,
      g,
      b,
      rStd,
      clipRatio,
    };
  }

  return { samples, t: tArr, r: rArr, g: gArr, b: bArr, rStd: rStdArr, clipRatio: clipArr };
}
