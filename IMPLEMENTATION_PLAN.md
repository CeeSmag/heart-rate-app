# Heart Rate Web App: Implementation Plan

> **Companion documents:** [SOFTWARE_ENGINEERING_PLAN.md](./SOFTWARE_ENGINEERING_PLAN.md) (the *what and why*) · [TASKS.md](./TASKS.md) (the *checklist*)
> **This document:** the *how*. It sets the technical decisions, module contracts, algorithm parameters and the order of implementation.
> **Version:** 1.1 · **Status:** Draft · **Last updated:** 2026-11-12
> **Textbook basis:** the image and signal processing methods follow R. C. Gonzalez & R. E. Woods, *Digital Image Processing*, 4th ed. (Pearson, 2018), cited below as **G&W**. Each algorithm step in §5.1 names the chapter it comes from.

---

## Table of Contents

1. [Goals of This Plan](#1-goals-of-this-plan)
2. [Locked Technical Decisions](#2-locked-technical-decisions)
3. [Module Map & Dependency Rules](#3-module-map--dependency-rules)
4. [Core Data Types & Interfaces](#4-core-data-types--interfaces)
5. [Algorithm Specification (v1)](#5-algorithm-specification-v1)
6. [Configuration (Single Source of Truth)](#6-configuration-single-source-of-truth)
7. [Worker Message Protocol](#7-worker-message-protocol)
8. [Measurement State Machine](#8-measurement-state-machine)
9. [Camera & Torch Service Details](#9-camera--torch-service-details)
10. [UI Implementation](#10-ui-implementation)
11. [Storage Schema](#11-storage-schema)
12. [Error Model](#12-error-model)
13. [Implementation Phases](#13-implementation-phases)
14. [Testing Implementation per Phase](#14-testing-implementation-per-phase)
15. [Tooling & Scripts](#15-tooling--scripts)
16. [Timeline](#16-timeline)
17. [Open Questions](#17-open-questions)

---

## 1. Goals of This Plan

- Turn the engineering plan into **concrete, buildable steps**.
- Fix the **interfaces between modules** early, so modules can be built and tested in isolation (and in parallel).
- Give a **v1 algorithm spec** with exact default parameters that can be tuned later from data.
- Order the work so the **riskiest parts come first**: the torch/camera spike, then the algorithm on real data.

---

## 2. Locked Technical Decisions

| Area | Decision | Rationale |
|---|---|---|
| Language | TypeScript 5.x, `strict: true` | Type safety for numeric code |
| Build | Vite | Fast dev server; easy HTTPS; PWA plugin |
| UI | **Preact** + `@preact/signals` | React-style API, about 4 KB; signals avoid re-rendering on every frame |
| Waveform chart | Custom Canvas 2D renderer | Fastest; no dependency |
| DSP | **In-house** (FFT, frequency-domain Butterworth, resampling, peaks) | Small, testable, no black boxes |
| Textbook basis | **Gonzalez & Woods, *Digital Image Processing*, 4th ed.** | Course textbook; every processing step is traceable to a chapter (ADR-006) |
| Filtering method | **Frequency-domain filtering** (FFT → multiply by H(f) → inverse FFT), G&W Ch. 4 | Taken directly from the book; zero phase by construction; reuses the FFT already needed for HR |
| Worker RPC | `postMessage` with a typed protocol (§7) | Explicit, no magic; Comlink optional later |
| Storage | IndexedDB via `idb` | Async; structured records |
| PWA | `vite-plugin-pwa` | Offline and installable |
| Unit / integration tests | Vitest (+ `fast-check` for property tests) | Vite-native |
| E2E | Playwright (Chromium, fake camera from `.y4m`) | Can feed a recorded finger video |
| Lint / format | ESLint (typescript-eslint) + Prettier, Husky + lint-staged | Consistent code |
| Reference algorithm | Python 3.11, NumPy, SciPy, Jupyter in `/research` | Ground truth for golden tests |
| CI/CD | GitHub Actions + Vercel Git integration (preview per PR, prod on `main`) | Free HTTPS; preview URLs for phone testing |
| Primary target | Chrome for Android ≥ 120 | Torch supported |
| Secondary target | iOS Safari (best-effort, no-torch fallback) | Limited torch API support |

> [!NOTE]
> If the team prefers React, Svelte or vanilla TS, only the `src/ui/` layer changes. Everything under `src/core/`, `src/services/`, `src/workers/` and `src/state/` is framework-agnostic by design.

---

## 3. Module Map & Dependency Rules

```mermaid
flowchart TD
    subgraph UI["src/ui (Preact)"]
        Pages["pages/*"]
        Comps["components/*"]
    end
    subgraph State["src/state"]
        Machine["measurementMachine.ts"]
        Controller["measurementController.ts"]
    end
    subgraph Services["src/services"]
        Camera["camera.service.ts"]
        Torch["torch.service.ts"]
        FrameSrc["frameSource/* (Camera, Recorded, Synthetic)"]
        Storage["storage.service.ts"]
        WakeLock["wakeLock.service.ts"]
        DspClient["dspClient.ts (worker proxy)"]
    end
    subgraph Worker["src/workers"]
        DspWorker["dsp.worker.ts"]
    end
    subgraph Core["src/core (pure)"]
        Book["imageProcessing/* (techniques from the book)"]
        DSP["dsp/* (own methods)"]
        Pipeline["pipeline/hrPipeline.ts"]
        Config["config.ts"]
        Types["types.ts"]
    end

    Pages --> Comps
    Pages --> Controller
    Controller --> Machine
    Controller --> FrameSrc
    Controller --> DspClient
    Controller --> Storage
    Controller --> WakeLock
    FrameSrc --> Camera
    FrameSrc --> Torch
    FrameSrc --> Book
    DspClient --> DspWorker
    DspWorker --> Pipeline
    Pipeline --> DSP
    Pipeline --> Book
    DSP --> Config
    Book --> Config
    DSP --> Book
```

**Dependency rules (enforced with `eslint-plugin-boundaries` or `import/no-restricted-paths`):**
1. `core/` imports **only** from `core/`. It must not use `window`, `document`, `navigator` or DOM types.
2. `workers/` imports from `core/` only.
3. `services/` may import `core/`, but never `ui/` or `state/`.
4. `state/` may import `services/` and `core/`, but never `ui/`.
5. `ui/` may import anything except `workers/` directly.

---

## 4. Core Data Types & Interfaces

```ts
// src/core/types.ts

/** One reduced video frame. Produced on the main thread, consumed by the worker. */
export interface FrameSample {
  /** Presentation time in milliseconds (monotonic, from requestVideoFrameCallback mediaTime). */
  t: number;
  /** Mean channel intensities over the ROI, 0..255. */
  r: number;
  g: number;
  b: number;
  /** Spatial std-dev of the red channel over the ROI (finger coverage uniformity). */
  rStd: number;
  /** Fraction of ROI pixels with R >= 250 (saturation), 0..1. */
  clipRatio: number;
}

export interface FingerStatus {
  present: boolean;
  reason?: 'too-dark' | 'not-red' | 'non-uniform' | 'saturated';
}

export interface QualityReport {
  /** Combined signal-quality index, 0..1. */
  sqi: number;
  spectralRatio: number;   // 0..1
  methodAgreement: number; // 0..1 (FFT vs. peak HR)
  clipPenalty: number;     // 0..1
  motionPenalty: number;   // 0..1
}

export interface HrEstimate {
  bpm: number;
  bpmFft: number;
  bpmPeaks: number | null;
  quality: QualityReport;
  /** End time (ms) of the analysis window this estimate belongs to. */
  windowEndT: number;
}

export interface MeasurementResult {
  bpm: number;
  confidence: 'high' | 'medium' | 'low';
  sqiMean: number;
  durationSec: number;
  fpsMean: number;
  estimates: HrEstimate[];
  algorithmVersion: string;
}

/** Abstraction that lets the pipeline run from a camera, a recording or a generator. */
export interface FrameSource {
  readonly kind: 'camera' | 'recorded' | 'synthetic';
  start(onSample: (s: FrameSample) => void): Promise<SourceInfo>;
  stop(): Promise<void>;
}

export interface SourceInfo {
  width: number;
  height: number;
  torch: 'on' | 'unsupported' | 'failed';
  nominalFps?: number;
  deviceLabel?: string;
}
```

**Key pure function signatures (`src/core/imageProcessing/`, one file per technique of the book, and `src/core/dsp/`):**

```ts
interpolateLinearly(t: Float64Array, x: Float64Array, fsHz: number): { t: Float64Array; x: Float64Array };
unsharpMask(x: Float64Array, windowSamples: number): Float64Array;
butterworthBandpassH(f: Float64Array, lowHz: number, highHz: number, order: number): Float64Array; // G&W Ch. 4
filterInFrequencyDomain(x: Float64Array, fsHz: number, H: (f: Float64Array) => Float64Array, padSamples: number): Float64Array;
hannWindow(n: number): Float64Array;
fftReal(x: Float64Array, nfft: number): { re: Float64Array; im: Float64Array };
ifft(re: Float64Array, im: Float64Array): { re: Float64Array; im: Float64Array };
powerSpectrum(x: Float64Array, fsHz: number, nfft: number): { f: Float64Array; p: Float64Array };
dominantFrequency(f: Float64Array, p: Float64Array, minHz: number, maxHz: number): { hz: number; power: number };
findPeaks(x: Float64Array, opts: { minDistance: number; minProminence: number }): Int32Array;
refinePeaks(x: Float64Array, peakIdx: Int32Array): Float64Array;
hrFromPeaks(peakPos: Float64Array, fsHz: number): number | null;
computeQuality(input: QualityInput): QualityReport;
```

**On each picture (`src/core/imageProcessing/`):**

```ts
channelStatistics(pixels: Uint8ClampedArray, width: number, height: number): Omit<FrameSample, 't'>;
thresholdFinger(s: FrameSample, cfg: FingerConfig): FingerStatus;
```

**Pipeline (`src/core/pipeline/hrPipeline.ts`):** a stateful but DOM-free class.

```ts
class HrPipeline {
  constructor(cfg: AppConfig);
  push(sample: FrameSample): PipelineUpdate;   // called per frame
  finalize(): MeasurementResult | null;          // called at end
  reset(): void;
}
interface PipelineUpdate {
  finger: FingerStatus;
  fps: number;
  waveformTail: Float32Array;   // last ~5 s of filtered signal for display
  latest?: HrEstimate;          // emitted once per hop (1 s)
}
```

---

## 5. Algorithm Specification (v1)

`ALGORITHM_VERSION = "1.2.0"`

```mermaid
flowchart LR
    A["FrameSample stream"] --> B["Finger gate (debounced)"]
    B --> C["Ring buffer (raw r, t), 30 s"]
    C --> D["Every 1 s: take last 10 s window"]
    D --> E["Resample to 30 Hz"]
    E --> F["Invert + normalize (x - mean) / mean"]
    F --> G["Detrend (moving avg 1.0 s)"]
    G --> H["Butterworth BP 0.5-3.5 Hz, order 2, frequency domain (FFT, H(f), IFFT)"]
    H --> I1["Hann + FFT (nfft 2048) + parabolic peak interp."]
    H --> I2["findPeaks (min dist 0.28 s) then median IBI"]
    I1 --> J["SQI"]
    I2 --> J
    J --> K["Accept if SQI >= 0.5"]
    K --> L["Final: median of accepted estimates"]
```

### 5.1 Steps

| # | Step | Specification | G&W reference |
|---|---|---|---|
| 1 | **ROI reduction** (main thread) | Draw the center 50% of the video frame onto a 64×64 `OffscreenCanvas` / canvas. Compute mean R, G, B, std of R, and the share of pixels with R ≥ 250. | Ch. 2 (sampling, interpolation, mean/std as statistical descriptors); Ch. 3 (histogram, for the clip ratio); Ch. 6 (RGB channels) |
| 2 | **Finger gate** | `present = r ≥ 100 && r / max(g,1) ≥ 2.0 && rStd ≤ 30 && clipRatio ≤ 0.6`. The status changes only after **15 consecutive** frames agree (≈ 0.5 s debounce). Optional variants: HSI colour model and Otsu threshold (§5.3). | Ch. 6 (colour segmentation); Ch. 10 (thresholding) |
| 3 | **Buffering** | Fixed-capacity ring buffer (30 s × 60 fps = 1800 samples) of `(t, r)`. Clear it when the finger is lost. | – |
| 4 | **Windowing** | Window = 10 s, hop = 1 s. Start estimating once ≥ 10 s of finger-present data exists. The first 3 s after the finger is detected are the **calibration** period (discarded). | – |
| 5 | **Resampling** | Linear interpolation onto a uniform 30 Hz grid. Measure the real FPS as `(N-1)/(t_last - t_first)`. **Abort the window if FPS < 15** or any gap > 200 ms. | Ch. 2 (interpolation); Ch. 4 (sampling, aliasing) |
| 6 | **Normalisation** | `x = -(r - mean(r)) / mean(r)`. The sign inversion makes systolic peaks point up, because more blood means less transmitted light. | Ch. 3 (intensity transformations: negative, scaling) |
| 7 | **Detrending** | Subtract a centered moving average (1.0 s = 30 samples), i.e. a 1D box (averaging) smoothing filter. | Ch. 3 (smoothing spatial filters, box kernel) |
| 8 | **Band-pass** | Frequency-domain Butterworth band-pass of order n = 2: reflection-pad the window by 1 s on each side, zero-pad to `nfft` (avoids wraparound error), FFT, multiply by `H(f) = H_HP(f) · H_LP(f)` with `H_LP(f) = 1 / (1 + (|f| / f_H)^(2n))` and `H_HP(f) = 1 / (1 + (f_L / |f|)^(2n))` (`H_HP(0) = 0`), `f_L = 0.5 Hz`, `f_H = 3.5 Hz`, inverse FFT, crop the padding. H is real and symmetric, so the filter has **zero phase** by construction (no forward-backward pass needed). | Ch. 4 (DFT, zero-padding/wraparound, Butterworth lowpass/highpass, bandpass = product of HP and LP) |
| 9 | **Frequency estimate** | Apply a Hann window, zero-pad to `nfft = 2048` (resolution ≈ 0.88 BPM at 30 Hz), find the max of `|X|²` within 0.5–3.5 Hz, refine with parabolic interpolation. `bpmFft = 60 · f_peak`. | Ch. 4 (FFT, power spectrum, windowing) |
| 10 | **Harmonic check** | If there is a peak at `f_peak/2` (when within band) that was at least as strong before steps 7 and 8, use `f_peak/2`. The known gain of both steps is divided out, because they weaken slow pulses most. This guards against locking onto the 2nd harmonic. | Ch. 4 (spectrum interpretation) |
| 11 | **Time-domain estimate** | `findPeaks` with min distance 0.28 s (≈ 214 BPM max) and min prominence = 0.3 · std(x), then refine each peak to a sub-sample position (parabolic interpolation). `bpmPeaks = 60 / median(IBI)`; return null if fewer than 4 peaks. | Outside the book (1D signal processing); median is the order-statistic idea from Ch. 3/5 |
| 12 | **SQI** | See §5.2. | Ch. 5 (noise models, periodic noise) |
| 13 | **Window estimate** | `bpm = bpmFft` if `bpmPeaks` is null or differs by > 8 BPM; otherwise `bpm = 0.5·(bpmFft + bpmPeaks)`. | – |
| 14 | **Final result** | Keep estimates with SQI ≥ 0.5. If at least 5 are accepted: `bpm = round(median(accepted))`. Otherwise there is no result and the user is asked to retry. | Ch. 3/5 (median filtering for outlier rejection) |
| 15 | **Confidence** | `high` if mean SQI ≥ 0.75 and the IQR of accepted estimates ≤ 4 BPM; `medium` if mean SQI ≥ 0.6; otherwise `low`. | – |

> [!NOTE]
> **Why frequency-domain filtering (ADR-006):** G&W Ch. 4 defines the Butterworth filter directly by its transfer function H. Applying it as FFT → multiply → IFFT keeps the implementation identical to the book, gives zero phase shift without `filtfilt`, and reuses the FFT module. Unlike the analogue/IIR Butterworth, `|H| = 0.5` (not −3 dB) at the cut-off frequency, as in the book's definition. The cost is that it only works on finite windows, which is fine because the pipeline already processes 10 s windows.

### 5.2 Signal Quality Index

$$
\text{SQI} = 0.5 \cdot S_{spec} + 0.3 \cdot S_{agree} + 0.2 \cdot S_{motion} - P_{clip}
$$

Clamp the result to [0, 1].

| Term | Definition |
|---|---|
| \(S_{spec}\) | Power within ±0.15 Hz of the peak **plus** ±0.15 Hz of its 2nd harmonic, divided by the total power in 0.5–3.5 Hz (the in-band harmonic is included only if it falls below 3.5 Hz). |
| \(S_{agree}\) | `max(0, 1 - |bpmFft - bpmPeaks| / 10)`; 0 if `bpmPeaks` is null. |
| \(S_{motion}\) | `1 - min(1, std(diff(rawNormalized)) / 0.02)`. Large frame-to-frame jumps indicate motion or pressure changes. |
| \(P_{clip}\) | `max(0, meanClipRatio - 0.3)`. |

Below 50 BPM the SQI is halved, and with that rejected, unless \(S_{spec}\) is at least 0.75. Noise and breathing look like a slow pulse.

### 5.3 Optional Variants from the Textbook (Could, Not Implemented)

These extra experiments would apply more course material. **They are not implemented**, see [docs/optional-not-implemented.md](./docs/optional-not-implemented.md). If they are built, they are compared against the default rules in step 2 and only adopted if they are at least as accurate.

| Variant | Description | G&W reference |
|---|---|---|
| **HSI finger detection** | Convert the mean ROI colour to HSI; finger present if hue is in the red range, saturation is high and intensity is above a threshold. Less sensitive to overall brightness than the R/G ratio. | Ch. 6 (HSI colour model, colour segmentation) |
| **Otsu threshold** | Compute the red-channel histogram of the ROI and find the Otsu threshold; use the share of pixels above it as a coverage measure instead of the fixed `minRed`. | Ch. 10 (optimum global thresholding, Otsu's method) |

> [!IMPORTANT]
> All thresholds and weights above are **initial guesses**. Phase 2 (the Python prototype on recorded data) and Phase 11 (validation) will tune them. Any change bumps `ALGORITHM_VERSION`.

---

## 6. Configuration (Single Source of Truth)

```ts
// src/core/config.ts
export const ALGORITHM_VERSION = '1.2.0';

export const defaultConfig = {
  camera: { width: 320, height: 240, frameRate: 30, facingMode: 'environment' as const },
  roi: { fraction: 0.5, size: 64, clipLevel: 250 },
  finger: { minRed: 100, minRedGreenRatio: 2.0, maxRedStd: 30, maxClipRatio: 0.6, debounceFrames: 15 },
  timing: { calibrationSec: 3, measurementSec: 20, windowSec: 10, hopSec: 1, bufferSec: 30 },
  signal: { resampleHz: 30, minFps: 15, maxGapMs: 200, detrendSec: 1.0 },
  bandpass: { lowHz: 0.5, highHz: 3.5, order: 2, padSec: 1 }, // frequency-domain Butterworth (G&W Ch. 4)
  spectrum: { nfft: 2048, harmonicRatio: 1 },
  peaks: { minDistanceSec: 0.28, minProminenceStd: 0.3, minPeaks: 4 },
  fusion: { maxDisagreementBpm: 8 },
  quality: { wSpec: 0.5, wAgree: 0.3, wMotion: 0.2, clipFree: 0.3, accept: 0.5, peakBandHz: 0.15, motionRef: 0.02, slowBpm: 50, slowSpectralRatio: 0.75 },
  result: { minAccepted: 5, highSqi: 0.75, highIqr: 4, mediumSqi: 0.6 },
  ui: { waveformSec: 5, fingerTimeoutSec: 30, maxSessionSec: 60 },
} as const;

export type AppConfig = typeof defaultConfig;
```

In debug mode, the config can be overridden with URL params (e.g. `?debug=1&windowSec=8`) for field tuning.

---

## 7. Worker Message Protocol

```ts
// src/workers/protocol.ts
export type ToWorker =
  | { type: 'init'; config: AppConfig }
  | { type: 'samples'; batch: FrameSample[] }      // batched every ~100 ms to reduce overhead
  | { type: 'finalize' };

export type FromWorker =
  | { type: 'update'; update: PipelineUpdate }     // finger, fps, latest estimate and waveform (transferred)
  | { type: 'outcome'; outcome: MeasurementOutcome } // a result, or 'low-quality' | 'insufficient-data'
  | { type: 'error'; message: string };
```

- **One worker per measurement:** there is no reset message. A new measurement creates a new `DspClient`, so no late answer can leak into it.
- **Batching:** the main thread collects samples and posts them every 100 ms (about 3 frames).
- **Transferables:** the `waveform` Float32Array buffer is transferred, not copied.
- `dspClient.ts` wraps the worker in a typed, promise- and event-based API, so the controller never touches `postMessage` directly.
- **Fallback:** if Workers are unavailable, `dspClient` runs the same message handler (`workers/dspHandler.ts`) on the main thread. This works because the pipeline is pure TS.

---

## 8. Measurement State Machine

A hand-written finite state machine (FSM) with no library: a pure `transition(state, event) → state` function plus a controller that performs the side effects.

| State | What happens on entry | Events → Next state |
|---|---|---|
| `idle` | – | `START` → `requesting` |
| `requesting` | open camera, torch on, wake lock, start worker | `READY` → `waitingFinger` |
| `waitingFinger` | show "Cover camera **and** flash", 30 s limit (`fingerTimeoutSec`) | `FINGER_ON` → `calibrating`; `DONE` → `finalizing` |
| `calibrating` | 3 s of finger contact | `CALIBRATED` → `measuring`; `FINGER_OFF` → `waitingFinger`; `DONE` → `finalizing` |
| `measuring` | progress ring (20 s of finger contact), live HR | `DONE` → `finalizing`; `FINGER_OFF` → `waitingFinger` (progress back to 0) |
| `finalizing` | camera and torch off, compute the result (5 s limit) | `OUTCOME` → `result` or `retry` |
| `result` | show and save the result | `START` → `requesting`; `CLOSE` → `idle` |
| `retry` | show tips | `START` → `requesting`; `CLOSE` → `idle` |
| `error` | camera and torch off, show the mapped message | `START` → `requesting`; `CLOSE` → `idle` |
| `stopping` | camera, torch and wake lock off | `STOPPED` → `idle` |

`CANCEL` → `stopping` from `requesting` to `measuring`. `FAIL(err)` → `error` from `requesting` to `finalizing`. Every other event is ignored.

**Time is measured in frames:** calibration and progress use `PipelineUpdate.fingerSec`, the finger contact in frame time, not a wall clock. Progress therefore cannot run ahead of the data if the camera stutters.

**Pipeline and finger:** `HrPipeline` skips the calibration period and starts over by itself when the finger is lifted. The controller only follows the finger status and must not reset the pipeline when the finger appears: that would also reset the finger detector and send the state machine back to `waitingFinger`.

**Without the flash** a result never gets more than medium confidence, and the result screen says why (T9.9).

**Global guards:** `visibilitychange: hidden` → `CANCEL`; `pagehide` → stop everything right away; a session longer than `maxSessionSec` → `DONE`; no frame for 3 s → `FAIL` (`E_IN_USE`). `beforeunload` is not used: the user can still choose to stay on the page, and `pagehide` covers every real exit.

---

## 9. Camera & Torch Service Details

```ts
// Pseudocode for camera.service.ts
async function openRearCamera(cfg): Promise<{ stream; track; info }> {
  assertSecureContext();                                   // throws InsecureContextError
  let stream = await getUserMedia({ video: {
    facingMode: { ideal: 'environment' },
    width: { ideal: cfg.width }, height: { ideal: cfg.height },
    frameRate: { ideal: cfg.frameRate } }, audio: false });

  // Multi-lens phones: after permission, labels are available. If the chosen
  // track has no torch capability, try other 'back' cameras until one does.
  stream = await preferTorchCapableBackCamera(stream);

  const track = stream.getVideoTracks()[0];
  return { stream, track, info: describe(track) };
}
```

```ts
// torch.service.ts
async function setTorch(track, on: boolean): Promise<'on' | 'off' | 'unsupported' | 'failed'> {
  const caps = track.getCapabilities?.() as any;
  if (!caps?.torch) return 'unsupported';
  try { await track.applyConstraints({ advanced: [{ torch: on } as any] }); return on ? 'on' : 'off'; }
  catch { return 'failed'; }
}
```

**Locking exposure:** `lockCameraSettings(track)` sets `exposureMode`/`whiteBalanceMode`/`focusMode` to `'manual'` where supported. It is not part of opening the camera: before the finger covers the lens it would freeze the wrong exposure. The controller (P6) calls `CameraFrameSource.lockSettings()` once the finger is detected.

**Frame loop (`CameraFrameSource`):**
- Use `video.requestVideoFrameCallback((now, meta) => …)` with `meta.mediaTime * 1000` as `t`; fall back to `requestAnimationFrame` + `performance.now()`.
- iPhones (WebKit) leave `mediaTime` at 0 for camera streams, so use `meta.captureTime` there, or `now` if that is missing too. One clock is picked per session.
- WebKit may also stop delivering frames when the `<video>` is hidden or off-screen. Keep it visible on the measure page until this is checked on an iPhone.
- Draw onto the 64×64 canvas with `ctx.drawImage(video, sx, sy, sw, sh, 0, 0, 64, 64)`, then `getImageData`, then `channelStatistics`.
- The canvas context is created with `{ willReadFrequently: true }`.
- Ignore frames whose time has not advanced (duplicates).

**Cleanup contract:** `stop()` turns the torch off, calls `track.stop()` on all tracks, clears `video.srcObject`, and cancels the frame callback. It is **idempotent** and is always called in `finally`.

**Other FrameSources:**
- `RecordedFrameSource`: replays a CSV (`t,r,g,b,rStd,clipRatio`) in real time or as fast as possible. Used for integration tests and debug replay.
- `SyntheticFrameSource`: generates a PPG from `syntheticPpg(params)`. Used for demos and tests.

### 9.1 Development Data Collection

**Goal:** during development, every use of the app on a test phone leaves a recording that can be used to improve the algorithm.

**How:** the phone opens the app from the development server (`npm run dev`) over Wi-Fi. When a session ends, the app sends it to that server, which writes it to `datasets/raw/` on the development computer. There is no cloud service, and the deployed app still uploads nothing (ADR-001).

```mermaid
flowchart LR
    Phone["Phone: measure page or debug page"] -->|"Wi-Fi, dev server only"| Vite["Vite plugin"]
    Vite --> Raw["datasets/raw/ (Git-ignored)"]
    Raw --> Test["T5.6: MAE on real recordings"]
    Test --> Tune["Fix or tune, bump ALGORITHM_VERSION"]
    Tune --> Phone
```

**Saved per session:** the `FrameSample` CSV (`t,r,g,b,rStd,clipRatio`), browser and camera label, torch state, FPS, date, `algorithmVersion`, and, if entered, the reference heart rate and its device, the condition, a person number and the skin type. Also how the session ended, with the app's own BPM, confidence and SQI. Never video, images or names.

**When it is built:**

| Step | Time | Why then |
|---|---|---|
| Recorder on the debug page (T4.13, T4.14) | After the phone check (T4.10), before P5 | Needs only a working camera. The raw signal is what matters: every later algorithm version can be run on old recordings, so starting early loses nothing |
| ≥ 20 sessions with an oximeter (T2.3) | With P11, before tuning (T11.5) | The recordings are for improving the algorithm, which is done once the app is complete |
| Record every measurement (T6.7) | With the controller, before the UI | Normal use while building P7–P10 then adds data without extra work |
| Confirm it is absent from the release (T12.4) | P12 | The public app keeps its promise that nothing is uploaded |

**Rules:**
- Only recordings with an oximeter reading can measure accuracy. The others help with finger detection, noise and rejecting bad signals.
- Real recordings are indexed in `datasets/raw/index.csv` (same columns as `datasets/index.csv`). The committed index must not point to files that exist on one computer only.
- Keep some sessions aside as a test set that is never used for tuning, as in T11.5.
- Anyone else who uses the test phone must agree first (`docs/validation-protocol.md` §3).
- The development computer's firewall must allow TCP port 5173 from the local network.

Collecting data from the released app is a separate decision. It would need opt-in consent, a backend and a change to ADR-001 (see Q6).

---

## 10. UI Implementation

### 10.1 Routes / Pages (hash router, no library)
| Route | Page | Contents |
|---|---|---|
| `#/` | `MeasurePage` | Everything from start to result, see below |
| `#/onboarding` | `OnboardingPage` | 3-step illustrated guide (shown on first launch) |
| `#/steps` | `StepsPage` | How the latest result was calculated, step by step, see §10.6 |
| `#/history` | `HistoryPage` | Chart of the last 30 results, list, CSV export, delete all |
| `#/about` | `AboutPage` | How it works, privacy, version, disclaimer |
| `/?debug=1` | `DebugPage` | Raw/filtered plots, spectrum, FPS, CSV download, config overrides such as `&timing.measurementSec=10` |

**`MeasurePage` follows the measurement state, not the address.** There is no result page to reload into without a result, and the camera view stays in place between screens:

| Screen | States (§8) | Contents |
|---|---|---|
| Home | `idle`, `stopping` | Disc as the "Measure" button, last result, link to the guide, disclaimer |
| Live | `requesting` to `finalizing` | Hint, disc with the camera view and live BPM, progress ring, `WaveformCanvas`, signal level, time left, Cancel |
| Result | `result` | Disc with the BPM, confidence, Measure again, Done, disclaimer |
| Problem | `retry`, `error` | What went wrong, what to do, Try again or Reload, Back |

A measurement gets its own history entry with the same address, so the phone's back button cancels it instead of leaving the app. The address itself must not change during a measurement: in an app opened from the home screen, WebKit then asks for the camera again.

### 10.2 Components
`LightDisc` (camera view, progress ring and the number inside), `WaveformCanvas`, `SignalLevel` (bars **and** a word, for signal quality and confidence), `Disclaimer`, `Plot` (debug page). `ui/lib/messages.ts` picks the hints and help for each situation.

### 10.3 Live Hints Mapping
| Condition | Hint |
|---|---|
| `finger.reason = 'too-dark'` | "Cover both the camera **and** the flash with your fingertip." |
| `finger.reason = 'not-red'` | "Place your fingertip fully over the camera." |
| `finger.reason = 'non-uniform'` | "Cover the whole lens." |
| `finger.reason = 'saturated'` | "Press a little more gently." |
| `motionPenalty > 0.5` | "Hold still." |
| `torch` is not `on` | "Cover the camera with your fingertip and hold it close to a bright lamp." |

### 10.4 Styling
Plain CSS with custom properties (design tokens), mobile-first, dark theme (it also reduces glare), and support for `prefers-reduced-motion`. The idea is light through a fingertip: a warm grey ground and one clay-coloured disc, which turns into the camera view while measuring. Colours stay muted everywhere, and the camera view is shown with less saturation. Everything else stays quiet. The system font is used (rounded on iPhones), so nothing has to be downloaded. **Offline and updates:** the service worker keeps the whole app except `/spike` on the phone. A new version is downloaded in the background and applied only on the home screen while nothing is being measured, because applying it reloads the page (`ui/lib/appUpdate.ts`).

Every button must fit without scrolling at 393 × 640, the space an iPhone browser leaves between its bars.

### 10.5 i18n
`src/ui/i18n/{en,tr}.json` plus a tiny `t(key)` helper. The first browser language the app has is used, English otherwise, and the About page can change it. Tests check that both files have the same keys and placeholders. The debug page and the development recorder are in English only.

### 10.6 Step-by-Step Page

Shows every technique of §5.1 in the order the app runs them, with the user's own data and the section and page of the textbook.

**On each camera picture**, shown on one picture from the start of the measurement:

| # | Stage | Shown |
|---|---|---|
| 1 | Region of interest | Whole camera picture with the region outlined |
| 2 | Shrinking by interpolation | The 64×64 pixels |
| 3 | RGB colour channels | Each channel as a grey picture with its mean |
| 4 | Histogram, mean, standard deviation | Histogram of red with the mean marked |
| 5 | Thresholding | The four rules of the finger check with value, threshold and outcome |

**On the red values over time:**

| # | Stage (§5.1) | Graph |
|---|---|---|
| 6 | Mean of each picture (1–4) | Mean red of every picture since the finger was found, with the shown window marked |
| 7 | Linear interpolation (5) | Window at an even 30 Hz |
| 8 | Image negative and scaling (6) | Change around the mean in percent, inverted |
| 9 | Box filter (7) | The same with the smoothed signal on top |
| 10 | Unsharp mask (7) | Without slow drift |
| 11 | Mirror and zero padding (8) | Padded signal with the original part marked |
| 12 | Butterworth filter (8) | Spectrum before filtering with the transfer function H(f) on top, both 0–100% |
| 13 | Filtered signal (8) | Pulse wave after the inverse FFT |
| 14 | Hann window (9) | Pulse wave times the window, with the window on top |
| 15 | Power spectrum (9–10) | Spectrum of the pulse wave with the chosen frequency |
| 16 | Heart rate from the beats (11) | Pulse wave with the detected beats, marked as our own method |
| 17 | Median (12–14) | Estimate of every window, rejected ones hollow, and the median |

- **Sections and pages** come from `core/imageProcessing/techniques.ts`. A test compares them with the headers of the files and with the README.
- **The picture** is taken by `FrameSource.takePicture()` when measuring starts. It stays in memory like the samples and is never stored, sent or part of a development recording. Sources without a camera have none, and the page then starts with the signal.
- **Same code as the result:** `explainMeasurement()` replays the samples through `HrPipeline`, which hands out the intermediate signals of each window. A test checks that the replay gives the same estimates as the measurement.
- **Window:** stages 7–16 show the accepted window closest to the median, or the one with the best quality if there is no result. A slider switches to the others.
- **Latest measurement only:** the samples and the picture stay in memory until the next measurement or until the app is closed. They are never stored (§11), so there is no such page for older results.
- **Failed measurements** have the page too, as soon as one window could be analysed.

---

## 11. Storage Schema

IndexedDB database `hr-app`, version 1.

| Store | Key | Value |
|---|---|---|
| `measurements` | `id` (auto-increment), index `byDate` | `{ id, createdAt: ISOString, bpm, confidence, sqiMean, durationSec, fpsMean, algorithmVersion, device: { ua, torch } }` |

- **Settings are not in IndexedDB.** The few preferences (guide seen, language) are in `localStorage`, because they are needed before the first paint and IndexedDB can only be read asynchronously.
- Never store frames or the raw signal. A raw CSV only exists if the user saves one on the debug page.
- `deleteMeasurements()` clears all results. The preferences stay, as they say nothing about the user's health.
- `state/measurementHistory.ts` holds the results for the UI. If storage is blocked or full, results stay visible until the app is closed and the screen says that they are not saved.
- Measurements on the debug page are not added to the history, because their settings can be changed.
- Migrations are the `upgrade` steps in `storage.service.ts`, keyed by DB version.

---

## 12. Error Model

```ts
abstract class AppError extends Error { abstract code: string; abstract userMessageKey: string; recoverable = true; }
class InsecureContextError    extends AppError { code = 'E_INSECURE';     userMessageKey = 'err.insecure'; }
class CameraUnavailableError  extends AppError { code = 'E_NO_CAMERA';    userMessageKey = 'err.noCamera'; }
class PermissionDeniedError   extends AppError { code = 'E_PERMISSION';   userMessageKey = 'err.permission'; }
class UnsupportedBrowserError extends AppError { code = 'E_UNSUPPORTED';  userMessageKey = 'err.unsupported'; }
class CameraInUseError        extends AppError { code = 'E_IN_USE';       userMessageKey = 'err.inUse'; }
class LowFrameRateError       extends AppError { code = 'E_LOW_FPS';      userMessageKey = 'err.lowFps'; }
class FingerTimeoutError      extends AppError { code = 'E_NO_FINGER';    userMessageKey = 'err.noFinger'; }
class WorkerError             extends AppError { code = 'E_WORKER';       userMessageKey = 'err.generic'; }
```

`mapMediaError(e: DOMException): AppError` maps `NotAllowedError` → Permission, `NotFoundError`/`OverconstrainedError` → Unavailable, and `NotReadableError` → InUse.

---

## 13. Implementation Phases

```mermaid
flowchart LR
    P0["P0 Repo and Tooling"] --> P1["P1 Spike"]
    P1 --> P2["P2 Data and Python Reference"]
    P0 --> P3["P3 Core DSP (TS)"]
    P2 --> P3
    P0 --> P4["P4 Vision and FrameSources"]
    P1 --> P4
    P3 --> P5["P5 Pipeline and Worker"]
    P4 --> P5
    P5 --> P6["P6 State Machine and Controller"]
    P6 --> P7["P7 UI"]
    P7 --> P8["P8 Storage, History, Export"]
    P7 --> P9["P9 PWA, Security, A11y, i18n"]
    P5 --> P10["P10 E2E, Regression, Perf"]
    P8 --> P11["P11 Validation and Tuning"]
    P9 --> P11
    P10 --> P11
    P11 --> P12["P12 Release v1.0"]
```

| Phase | Objective | Key outputs | Exit criteria |
|---|---|---|---|
| **P0 Repo & tooling** | Working skeleton with quality gates | Vite + TS + Preact, ESLint/Prettier, Vitest, Husky, CI, Vercel previews | `npm run ci` green; preview URL opens on a phone over HTTPS |
| **P1 Spike** | Prove camera + torch + signal on real phones | `/spike` page: torch toggle, live mean-R plot, FPS readout, CSV download | Device matrix filled for ≥ 3 phones; **go/no-go** recorded in ADR-005 |
| **P2 Data & reference** | Real data and a reference algorithm | ≥ 20 recorded CSVs with reference HR; `reference_dsp.py`; tuning notebook | Python MAE ≤ 5 BPM on the recorded set; parameters copied into `config.ts` |
| **P3 Core DSP** | Pure TS DSP library | `resample`, `detrend`, `fft` (+ inverse), `butterworth` (frequency domain), `freqFilter`, `spectrum`, `peaks`, `quality`, `syntheticPpg` | ≥ 90% coverage; golden tests match Python within tolerance |
| **P4 Vision & sources** | Frames in, `FrameSample` out | `channelStatistics`, `thresholdFinger`, `CameraFrameSource`, `RecordedFrameSource`, `SyntheticFrameSource`, camera/torch services, development recorder | Debug page shows live samples; finger detection works on 3 phones; phone sessions are saved to `datasets/raw/` during development |
| **P5 Pipeline & worker** | End-to-end estimate from any source | `HrPipeline`, `dsp.worker.ts`, `protocol.ts`, `dspClient.ts` | Integration test: recorded CSVs → MAE ≤ 5 BPM; main thread never blocks > 16 ms |
| **P6 State & controller** | Lifecycle orchestration | `measurementMachine.ts` (pure), `measurementController.ts`, every measurement recorded during development | All transitions unit-tested; cleanup verified (torch off) on every exit path |
| **P7 UI** | Usable MVP | Pages, components, hints, error views | Full measurement on a real phone with no dev tools |
| **P8 Storage** | Persistence | `storage.service.ts`, history page, CSV export, delete-all | Records survive reload; delete-all verified |
| **P9 Hardening** | Production qualities | PWA, CSP headers, a11y fixes, i18n (en/tr), disclaimer, privacy page | Lighthouse ≥ 90 on all categories; axe reports 0 serious issues |
| **P10 Automation** | Automated confidence | Playwright E2E with fake video, accuracy-regression job, Lighthouse CI, bundle budget | All run in CI and gate merges |
| **P11 Validation** | Prove accuracy | Study per protocol, Bland–Altman, tuned parameters, `validation-report.md` | MAE ≤ 5 BPM at rest; per-skin-tone results reported |
| **P12 Release** | Ship v1.0.0 | Tag, changelog, prod deploy, README with demo, final docs | DoD satisfied; release checklist done |

---

## 14. Testing Implementation per Phase

| Phase | Tests added |
|---|---|
| P3 | Unit: FFT vs. known sines and NumPy vectors; FFT → IFFT round trip; filter frequency response (`|H| = 0.5` at the cut-offs, ≈ 1 in the passband, zero phase on a sine); resample with jittered timestamps; detrend removes ramps; peaks on pulse trains; property tests with `fast-check` (HR ∈ [45,180], SNR ≥ 10 dB → error ≤ 3 BPM) |
| P3 | Golden: `tests/fixtures/golden/*.json` produced by `research/export_golden.py` (the Python reference uses the same NumPy FFT-based filter, not SciPy `filtfilt`); TS output must match within `1e-6` (filters) or ±0.5 BPM (HR) |
| P4 | Unit: `channelStatistics` on synthetic pixel arrays; `thresholdFinger` truth table (red / dark / normal scene / saturated) |
| P5 | Integration: `RecordedFrameSource` → `HrPipeline` over the whole dataset; report MAE; dropped-frame and FPS-drop robustness |
| P6 | Unit: transition table exhaustively; controller with mocked services; **cleanup assertions** (torch off, tracks stopped) on cancel/error/visibility hidden |
| P7 | Component tests (`@testing-library/preact`) for hints, badges, error views |
| P10 | E2E (Playwright + `--use-fake-device-for-media-stream --use-file-for-fake-video-capture`, clips generated by `tests/e2e/support/videos.ts`) on the production build with the headers of `vercel.json`: happy path shows a result within ±5 of 72; permission denied; finger removed; no finger; no pulse; cancel; no flash; offline. Flash off and camera released after each |
| P10 | `npm run accuracy` → fails CI if dataset MAE goes above `tests/accuracy/baseline.json` + 0.5 BPM. Only synthetic recordings until P11 |

---

## 15. Tooling & Scripts

```jsonc
// package.json (scripts)
{
  "dev": "vite --host",                 // HTTPS via @vitejs/plugin-basic-ssl for phone testing on LAN
  "build": "tsc --noEmit && vite build",
  "preview": "vite preview --host",
  "lint": "eslint . --max-warnings 0",
  "format": "prettier --write .",
  "typecheck": "tsc --noEmit",
  "test": "vitest run --coverage",
  "test:watch": "vitest",
  "test:e2e": "playwright test",         // builds first, except in CI
  "accuracy": "vitest run tests/accuracy --reporter=verbose",
  "size": "node tools/checkSize.ts",    // < 200 kB gzipped, after a build
  "lighthouse": "lhci autorun",         // >= 90 in every category, after a build
  "ci": "npm run lint && npm run format:check && npm run typecheck && npm run test && npm run build && npm run size"
}
```

**GitHub Actions jobs:** `quality` (audit, lint, typecheck, all Vitest tests including accuracy, build, size limit) → `e2e` and `lighthouse` in parallel, on the build of `quality`. Vercel deploys on its own (preview for PRs, production for `main`).

**Python (`/research`):** `requirements.txt` (`numpy`, `scipy`, `pandas`, `matplotlib`, `jupyter`), `reference_dsp.py`, `export_golden.py`, `notebooks/01_explore.ipynb`, `notebooks/02_tune.ipynb`, `notebooks/03_bland_altman.ipynb`.

**Video fixtures:** generated before each run, nothing recorded from a person. To try a phone clip by hand, convert it with `ffmpeg -i in.mp4 -vf scale=320:240 -r 30 -pix_fmt yuv420p out.y4m`.

---

## 16. Timeline

Assumes one developer working part-time (about 15–20 h/week). Halve it for full-time or a two-person team.

| Week | Phases | Milestone |
|---|---|---|
| 1 | P0, P1 | Skeleton deployed; spike on phones; go/no-go |
| 2 | P2 | Data recorded; Python reference working |
| 3–4 | P3, P4 (parallel) | DSP library + vision/sources tested |
| 5 | P4 recorder (T4.13–T4.14), P5 | End-to-end estimate from recordings and live camera |
| 6 | P6, P7 | MVP usable on a phone (**internal demo**) |
| 7 | P8, P9, then T7.15–T7.17 | History, PWA, a11y, i18n, step-by-step page |
| 8 | P10 | CI fully gated (E2E, accuracy, Lighthouse) |
| 9 | T2.3, P11 | Real recordings, validation study and tuning |
| 10 | P12 | **v1.0.0 release** |

---

## 17. Open Questions

| # | Question | Needed by | Default if unanswered |
|---|---|---|---|
| Q1 | Academic project or commercial product? (affects validation rigour and licensing) | P0 | Academic, MIT license |
| Q2 | Is iOS support a hard requirement? | P1 (spike result) | Best-effort, no-torch fallback |
| Q3 | Which reference device is available for validation? | P2 | Fingertip pulse oximeter |
| Q4 | UI languages? | P9 | English + Turkish |
| Q5 | Measurement duration preference (20 s vs. 30 s)? | P7 | 20 s, configurable |
| Q6 | Collect anything from the **released** app (opt-in diagnostics or signals)? Development-only collection is covered by §9.1 | P9 | Off |
