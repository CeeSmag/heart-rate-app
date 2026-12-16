# Implementation Log: Phases 0 through 3

**Date:** 2026-12-03
**Scope:** Completed all implementable software, research, testing, and documentation tasks in `TASKS.md` from **Phase 0 (P0)** through **Phase 3 (P3)** inclusive.

> **History:** this page shows the state of 2026-12-03 and is not kept up to date, except for links to files that moved. The test page `/spike` was removed for version 1.0.0. What is left today is in [TASKS.md](../TASKS.md).

---

## Summary by Phase

### Phase 0 — Repo & Tooling
- **T0.1–T0.9:** Already completed in initial commit (`56b2022`). Verified `npm ci`, ESLint (including layer import boundaries), Prettier, TypeScript strict mode, Vitest coverage, and Vite build all pass.
- **T0.10 (Vercel hosting — repo side complete):**
  - Added [`vercel.json`](../vercel.json) (Vite preset, `npm run build` → `dist`) with `/spike` and SPA rewrite rules (migrated from Netlify on 2026-12-10).
  - Added [`docs/deployment.md`](./deployment.md) with step-by-step instructions to link `CeeSmag/heart-rate-app` to a Vercel project for automatic PR preview URLs and `main` production deploys.
  - *Remaining manual step:* Link the GitHub repo to a Vercel project (requires Vercel account sign-in).

---

### Phase 1 — Technical Spike (Go / No-Go)
- **T1.1–T1.6 (Camera + Torch + PPG Spike):**
  - Built `spike/index.html` and `spike/main.ts`, wired into [`vite.config.ts`](../vite.config.ts) (multi-page build producing `dist/spike/index.html`) and [`tsconfig.json`](../tsconfig.json), and linked from [`src/ui/App.tsx`](../src/ui/App.tsx).
  - Features implemented:
    - Rear camera capture via `getUserMedia` (`facingMode: 'environment'`, 320×240, 30 fps) with live `<video>` preview (**T1.1**).
    - Torch toggle via `applyConstraints({ advanced: [{ torch }] })` and live JSON dump of `getCapabilities()` + `getSettings()` (**T1.2**).
    - Multi-lens rear camera enumeration (`enumerateDevices()`), lens dropdown selector, and **Auto-Select Torch Lens** scanner (**T1.3**).
    - `requestVideoFrameCallback` loop (with `requestAnimationFrame` fallback and duplicate `mediaTime` skipping) computing centre-50% 64×64 ROI mean R/G/B, `rStd`, `clipRatio`, and live FPS (**T1.4**).
    - DPR-aware auto-scaled live mean-R waveform canvas (~10 s window) (**T1.5**).
    - **Record 30 s CSV** button exporting `t,r,g,b,rStd,clipRatio` (**T1.6**).
    - Guaranteed torch-off & track cleanup on Stop, `visibilitychange` (hidden), and `pagehide`.
- **T1.7 (Device Compatibility Matrix):**
  - Created [`docs/device-matrix.md`](./device-matrix.md) with device testing procedure, browser API reference table, and pending hardware rows.
  - *Remaining hardware step:* Run `/spike/` on ≥ 2 Android phones and 1 iPhone (if available) and record real measurements.
- **T1.8 (Architecture Decision Records):**
  - [`docs/adr/001-client-only-architecture.md`](./adr/001-client-only-architecture.md)
  - [`docs/adr/002-dsp-in-web-worker.md`](./adr/002-dsp-in-web-worker.md)
  - [`docs/adr/003-dual-estimator-fft-and-peaks.md`](./adr/003-dual-estimator-fft-and-peaks.md)
  - [`docs/adr/004-typescript-strict-mode.md`](./adr/004-typescript-strict-mode.md)
  - [`docs/adr/005-go-no-go-and-supported-platforms.md`](./adr/005-go-no-go-and-supported-platforms.md) *(Provisional pending T1.7 physical phone confirmation; locks Android Chrome ≥ 120 as primary and iOS Safari ambient-light fallback + optional v1.1 Capacitor wrapper)*
  - [`docs/adr/006-textbook-basis-and-frequency-domain-filtering.md`](./adr/006-textbook-basis-and-frequency-domain-filtering.md)

---

### Phase 2 — Data Collection & Python Reference
- **T2.1:** Wrote [`docs/validation-protocol.md`](./validation-protocol.md) covering reference device (fingertip pulse oximeter), recording conditions, procedure, informed consent, anonymisation, and pilot MAE gate.
- **T2.2:** Added [`research/requirements.txt`](../research/requirements.txt) and created `research/.venv` via `uv` with NumPy, SciPy, Pandas, Matplotlib, Jupyter, `nbconvert`, and `ipykernel`.
- **T2.3 (Pilot dataset):**
  - Wrote [`research/generate_synthetic_dataset.py`](../research/generate_synthetic_dataset.py) and generated **24 deterministic 30 s synthetic pilot sessions** in `datasets/synthetic/` + [`datasets/index.csv`](../datasets/index.csv) (12 rest, 6 post-exercise across simulated skin tones I–VI and 24/30/60 fps profiles, plus 6 deliberately bad motion/saturated/pressure/low-FPS sessions).
  - *Remaining hardware step:* Capture ≥ 20 real 30 s sessions on physical phones with a simultaneous pulse oximeter into `datasets/raw/` and index them with `source=real`.
- **T2.4:** Created and executed [`research/notebooks/01_explore.ipynb`](../research/notebooks/01_explore.ipynb) plotting raw red traces, frame-interval Δt histograms, and frequency spectra across clean vs. degraded sessions.
- **T2.5:** Implemented [`research/reference_dsp.py`](../research/reference_dsp.py) strictly following `IMPLEMENTATION_PLAN.md §5` and Gonzalez & Woods Ch. 2–5 (NumPy FFT-based frequency-domain Butterworth filter, zero phase by construction, parabolic FFT peak interpolation + 2nd-harmonic guard, topological prominence peak detector + median IBI, SQI, sliding-window median aggregation).
- **T2.6:** Created and executed [`research/notebooks/02_tune.ipynb`](../research/notebooks/02_tune.ipynb) across 81 grid-search configurations:
  - Baseline `v1.0.0` (`defaultConfig`): **Clean MAE = 0.28 BPM**, **RMSE = 0.53 BPM** (target ≤ 5.0 BPM), **18/18 clean sessions valid (high confidence)**, **6/6 bad sessions rejected (100%)**.
- **T2.7:** Locked parameters in [`src/core/config.ts`](../src/core/config.ts) (`ALGORITHM_VERSION = '1.0.0'`) and documented every formula, G&W chapter reference, and tuning rationale in [`docs/algorithm.md`](./algorithm.md).
- **T2.8:** Implemented [`research/export_golden.py`](../research/export_golden.py) and generated JSON fixtures under `tests/fixtures/golden/`:
  - [`fft_vectors.json`](../tests/fixtures/golden/fft_vectors.json)
  - [`butterworth_vectors.json`](../tests/fixtures/golden/butterworth_vectors.json)
  - [`pipeline_stages.json`](../tests/fixtures/golden/pipeline_stages.json)
- **T2.9:** Configured Git LFS rules in [`.gitattributes`](../.gitattributes) and added [`datasets/README.md`](../datasets/README.md) with schema, privacy, and anonymisation rules.

---

### Phase 3 — Core DSP Library (TypeScript, pure)
All 14 tasks (**T3.1–T3.14**) implemented cleanly inside `src/core/` with zero DOM/browser dependencies (enforced by ESLint):

| Task | Source File(s) | Test File |
|---|---|---|
| T3.1 | [`src/core/types.ts`](../src/core/types.ts), [`src/core/config.ts`](../src/core/config.ts) | Covered across all tests |
| T3.2 | [`src/core/dsp/ringBuffer.ts`](../src/core/dsp/ringBuffer.ts) | [`ringBuffer.test.ts`](../tests/unit/core/dsp/ringBuffer.test.ts) |
| T3.3 | [`src/core/dsp/syntheticPpg.ts`](../src/core/dsp/syntheticPpg.ts) | [`syntheticPpg.test.ts`](../tests/unit/core/dsp/syntheticPpg.test.ts) |
| T3.4 | [`src/core/imageProcessing/linearInterpolation.ts`](../src/core/imageProcessing/linearInterpolation.ts) | [`linearInterpolation.test.ts`](../tests/unit/core/imageProcessing/linearInterpolation.test.ts) |
| T3.5 | [`src/core/imageProcessing/imageNegative.ts`](../src/core/imageProcessing/imageNegative.ts), [`src/core/imageProcessing/unsharpMask.ts`](../src/core/imageProcessing/unsharpMask.ts) | [`negativeAndUnsharpMask.test.ts`](../tests/unit/core/imageProcessing/negativeAndUnsharpMask.test.ts) |
| T3.6 | [`src/core/imageProcessing/butterworthFilter.ts`](../src/core/imageProcessing/butterworthFilter.ts) | [`frequencyDomainFilter.test.ts`](../tests/unit/core/imageProcessing/frequencyDomainFilter.test.ts) |
| T3.7 | [`src/core/imageProcessing/frequencyDomainFilter.ts`](../src/core/imageProcessing/frequencyDomainFilter.ts) | [`frequencyDomainFilter.test.ts`](../tests/unit/core/imageProcessing/frequencyDomainFilter.test.ts) |
| T3.8 | [`src/core/imageProcessing/fastFourierTransform.ts`](../src/core/imageProcessing/fastFourierTransform.ts) | [`fastFourierTransform.test.ts`](../tests/unit/core/imageProcessing/fastFourierTransform.test.ts) |
| T3.9 | [`src/core/imageProcessing/powerSpectrum.ts`](../src/core/imageProcessing/powerSpectrum.ts) | [`powerSpectrum.test.ts`](../tests/unit/core/imageProcessing/powerSpectrum.test.ts) |
| T3.10 | [`src/core/dsp/peaks.ts`](../src/core/dsp/peaks.ts) | [`peaks.test.ts`](../tests/unit/core/dsp/peaks.test.ts) |
| T3.11 | [`src/core/dsp/quality.ts`](../src/core/dsp/quality.ts) | [`quality.test.ts`](../tests/unit/core/dsp/quality.test.ts) |
| T3.12 | [`src/core/imageProcessing/meanAndStandardDeviation.ts`](../src/core/imageProcessing/meanAndStandardDeviation.ts) | [`statistics.test.ts`](../tests/unit/core/imageProcessing/statistics.test.ts) |
| T3.13 | Barrel [`src/core/dsp/index.ts`](../src/core/dsp/index.ts) | [`golden.test.ts`](../tests/unit/core/dsp/golden.test.ts) |
| T3.14 | `fast-check` devDependency | [`property.test.ts`](../tests/unit/core/dsp/property.test.ts) |

---

## Verification Results

Ran `npm run ci` (`eslint` → `prettier --check` → `tsc --noEmit` → `vitest run --coverage` → `vite build`):

- **ESLint (`--max-warnings 0`):** 0 errors, 0 warnings
- **Prettier:** All matched files formatted cleanly
- **TypeScript (`tsc --noEmit`):** 0 errors
- **Vitest:** **12 test files / 49 tests passed**
  - FFT matches NumPy golden vectors within `< 1e-9` relative error; FFT → IFFT round-trips cleanly.
  - Butterworth `|H| = 0.5` at cut-offs, zero phase shift, stopband attenuation, reflection + zero-padding wraparound suppression verified.
  - Resampling reconstructs a sine wave from ±5 ms jittered timestamps with `< 1%` RMSE.
  - Golden tests match every Python `reference_dsp.py` intermediate stage within `< 1e-9` (signals/filter/spectrum/SQI) and `< 1e-6` BPM.
  - `fast-check` property tests pass across HR ∈ [45, 180] BPM and SNR ≥ 10 dB with error ≤ 3 BPM.
- **Code Coverage (`src/core/dsp`):** **99.01% statements · 99.25% lines · 100% functions** (target ≥ 90%).
- **Production Build:** `dist/index.html` (4.93 kB gzipped JS) and `dist/spike/index.html` (3.25 kB gzipped JS) built cleanly.

---

## Remaining Manual / Hardware Actions (Outside Automated Environment)

1. **T0.10:** Connect `CeeSmag/heart-rate-app` to a Vercel project following [`docs/deployment.md`](./deployment.md).
2. **T1.7:** Open `/spike/` on ≥ 2 real Android phones (and 1 iPhone if available) over HTTPS and fill in [`docs/device-matrix.md`](./device-matrix.md), then update ADR-005 from *Provisional* to *Accepted*.
3. **T2.3:** Record ≥ 20 real 30 s sessions with `/spike/` + a simultaneous fingertip pulse oximeter into `datasets/raw/` and re-run `01_explore.ipynb`, `02_tune.ipynb`, and `export_golden.py` to incorporate real hardware traces.
