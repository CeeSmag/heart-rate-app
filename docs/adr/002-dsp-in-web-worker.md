# ADR-002: Run DSP Pipeline in a Web Worker

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

Each measurement runs a 10 s sliding window every 1 s involving resampling, detrending, frequency-domain Butterworth filtering (FFT + IFFT), Hann-windowed 2048-point FFT power spectrum estimation, peak detection, and Signal Quality Index calculation. Running these numerical passes on the main UI thread alongside 30 FPS camera frame capture and live canvas rendering risks frame drops (> 16 ms tasks) on mid-range smartphones.

## Decision

Execute `HrPipeline` inside a dedicated **Web Worker** (`src/workers/dsp.worker.ts`) communicating via a typed `postMessage` protocol (`src/workers/protocol.ts`). Batch `FrameSample` objects on the main thread (~100 ms intervals) and transfer waveform `Float32Array` buffers back with zero-copy Transferables. Provide an inline fallback in `dspClient.ts` if Web Workers are unavailable.

## Consequences

- **Positive:** Main thread stays free for camera frame extraction and smooth UI/waveform rendering; strict separation enforces that `src/core/` remains DOM-free.
- **Negative:** Small serialization/messaging layer (`protocol.ts`, `dspClient.ts`) to maintain and test.
