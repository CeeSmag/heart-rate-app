# Heart Rate Web App: Task Breakdown

> **Companion documents:** [docs/project/engineering-plan.md](./engineering-plan.md) · [docs/project/implementation-plan.md](./implementation-plan.md)
> **How to read:** each task has an **ID**, an **estimate** (hours), its **dependencies**, and often a **Done when** criterion. Comments in the code refer to these IDs.
> **Done tasks are kept as they were planned.** Some files got other names later, see T7.19 and [Implementation Plan §4 and §10.2](./implementation-plan.md).

**Legend:** `P` = priority (**M**ust / **S**hould / **C**ould) · `Est` = hours · `Deps` = must be finished first

---

## What Is Left

| Task | Needs |
|---|---|
| T1.7, T4.10, T12.6 Check on Android phones | Two Android phones |
| T5.8 Performance on a mid-range phone | A mid-range phone |
| T9.7 axe check, T9.8 screen reader | axe DevTools, a phone with TalkBack |
| T11.2 Approval | Only if this is for a course |
| T2.3, T11.3 to T11.7 Study, tuning, report | Participants and the approval |
| T11.8 Usability test | 5 first-time users |
| T12.7 Retrospective and plan for 1.1 | – |
| T4.11, T4.12 HSI and Otsu | Optional, left out on purpose |

---

## Progress Overview

| Phase | Name | Tasks | Est. (h) | Status |
|---|---|---|---|---|
| P0 | Repo & Tooling | 10 | 8.5 | ✅ Done |
| P1 | Technical Spike | 8 | 11 | 🟨 Done on one iPhone (T1.7: two Android phones left) |
| P2 | Data & Python Reference | 9 | 18 | 🟨 Ref DSP, notebooks & synthetic pilot done (T2.3 real recordings moved to P11) |
| P3 | Core DSP (TypeScript) | 14 | 29 | ✅ Complete (99% DSP coverage, golden & property tests green) |
| P4 | Vision & Frame Sources | 14 | 25 | 🟨 Done on one iPhone (left: T4.10 on two more phones, optional T4.11–T4.12) |
| P5 | Pipeline & Worker | 8 | 17 | 🟨 Code done (T5.8 performance check on a phone left) |
| P6 | State Machine & Controller | 7 | 13 | ✅ Done |
| P7 | User Interface | 19 | 38.5 | ✅ Done |
| P8 | Storage, History, Export | 6 | 9 | ✅ Done |
| P9 | PWA, Security, A11y, i18n | 10 | 15 | 🟨 Built (left: axe run of T9.7, screen reader check T9.8) |
| P10 | Test Automation & Perf | 8 | 16 | ✅ Done |
| P11 | Validation & Tuning | 9 | 25 | 🟨 Started (study prepared, calculation tested on public recordings, study left) |
| P12 | Release | 7 | 7 | 🟨 1.0.0 released (left: T12.6 on real phones, T12.7) |
| | **Total** | **129** | **232** | |

> **Textbook basis:** the processing methods follow Gonzalez & Woods, *Digital Image Processing*, 4th ed. (G&W). See Implementation Plan §5.1 for the chapter of each step.

---

## P0: Repo & Tooling

- [x] **T0.1** Create the Git repo, `.gitignore`, `.editorconfig`, `LICENSE` (MIT), and a minimal `README.md` · P:M · Est:0.5 · Deps:–
  - *Done when:* the repo is pushed to GitHub with branch protection on `main`.
- [x] **T0.2** Scaffold Vite + TypeScript + Preact (`npm create vite@latest -- --template preact-ts`) · P:M · Est:0.5 · Deps:T0.1
  - *Done when:* `npm run dev` serves the app.
- [x] **T0.3** Turn on TS strict mode (`strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`) and path aliases (`@core`, `@services`, …) · P:M · Est:0.5 · Deps:T0.2
- [x] **T0.4** Set up ESLint (typescript-eslint) and Prettier, plus import-boundary rules from Implementation Plan §3 · P:M · Est:1.5 · Deps:T0.3
  - *Done when:* importing `document` inside `src/core` fails lint.
- [x] **T0.5** Add Husky + lint-staged pre-commit hook (lint + format) and commitlint (Conventional Commits) · P:S · Est:0.5 · Deps:T0.4
- [x] **T0.6** Set up Vitest with coverage (v8) and a sample test · P:M · Est:0.5 · Deps:T0.3
- [x] **T0.7** Create the folder skeleton (`src/core/{dsp,vision,pipeline}`, `services`, `workers`, `state`, `ui`, `tests/{unit,integration,e2e,fixtures,accuracy}`, `docs/adr`, `research`) · P:M · Est:0.5 · Deps:T0.2
- [x] **T0.8** Add local HTTPS for phone testing (`@vitejs/plugin-basic-ssl`, `vite --host`) · P:M · Est:0.5 · Deps:T0.2
  - *Done when:* the dev server opens on a phone on the same Wi-Fi via `https://<lan-ip>:5173`.
- [x] **T0.9** Add a GitHub Actions `ci.yml` (install → lint → typecheck → test → build) · P:M · Est:1.5 · Deps:T0.4, T0.6
- [x] **T0.10** Connect Vercel: preview deploy per PR, production deploy from `main` · P:M · Est:2 · Deps:T0.9
  - *Done when:* a PR comment shows a preview URL that works on a phone.
  - *Done:* live at https://heart-rate-app-flax.vercel.app, pull requests get a preview.

---

## P1: Technical Spike (Go / No-Go)

> Throw-away code under `/spike` (deleted for version 1.0.0, T12.1). Speed matters more than code quality here.

- [x] **T1.1** Spike page: open the rear camera with `getUserMedia` and show the video · P:M · Est:1 · Deps:T0.8
- [x] **T1.2** Torch toggle via `applyConstraints({advanced:[{torch}]})`; show `getCapabilities()` JSON on screen · P:M · Est:1.5 · Deps:T1.1
- [x] **T1.3** On multi-lens phones, enumerate back cameras and find the one with torch capability · P:M · Est:2 · Deps:T1.2
- [x] **T1.4** Frame loop with `requestVideoFrameCallback`; compute mean R/G/B over the centre ROI; show live FPS · P:M · Est:1.5 · Deps:T1.1
- [x] **T1.5** Live mean-R line plot (simple canvas) · P:M · Est:1 · Deps:T1.4
- [x] **T1.6** "Record 30 s" button that downloads a CSV (`t,r,g,b,rStd,clipRatio`) · P:M · Est:1 · Deps:T1.4
- [ ] **T1.7** Test on at least 3 phones (≥ 2 Android, 1 iPhone if available); fill in `docs/study/device-matrix.md` (torch, FPS, signal visible?) · P:M · Est:2 · Deps:T1.2–T1.6
  - *Progress:* one iPhone works. Two Android phones are left, the checklist is in `docs/study/device-matrix.md`.
- [x] **T1.8** Write **ADR-005: Go/No-Go & supported platforms** (and ADR-001…004 and ADR-006 "Textbook basis & frequency-domain filtering" from the engineering plan) · P:M · Est:1 · Deps:T1.7
  - *Done when:* the decision is recorded, and the iOS strategy is decided (fallback or native wrapper later). *(ADR-005 accepted for 1.0.0 with one iPhone tested.)*

---

## P2: Data Collection & Python Reference

- [x] **T2.1** Write `docs/study/validation-protocol.md` (a short pilot version: consent, procedure, reference device) · P:M · Est:1.5 · Deps:T1.8
- [x] **T2.2** Set up the Python environment: `research/requirements.txt`, venv, Jupyter · P:M · Est:0.5 · Deps:T0.7
- [ ] **T2.3** Record ≥ 20 full measurements with the development recorder (T4.14) while logging reference HR (pulse oximeter) at the same time; store them as `datasets/raw/*.csv` plus `datasets/raw/index.csv` (file, ref_bpm, device, condition, skin_tone) · P:M · Est:4 · Deps:T2.1, T4.14
  - *When:* together with P11, before T11.5. The recordings are used to improve the algorithm once the app is complete. T6.7 saves every measurement until then.
  - *Include:* rest and post-exercise; at least 2 devices; deliberately bad sessions (motion, pressure) labelled as such.
  - *Progress:* 3 recordings of the developer with a blood pressure monitor. Until there are more, 26 generated ones (`datasets/synthetic/`) and public ones (T11.9) are used.
- [x] **T2.4** `notebooks/01_explore.ipynb`: plot raw signals, FPS jitter and spectra; note any artefacts · P:M · Est:2 · Deps:T2.3
- [x] **T2.5** `reference_dsp.py`: resample → normalise → detrend → frequency-domain Butterworth (NumPy FFT → H(f) → IFFT, G&W Ch. 4) → FFT + peaks → SQI → final BPM (spec in Implementation Plan §5) · P:M · Est:4 · Deps:T2.2
- [x] **T2.6** `notebooks/02_tune.ipynb`: grid search over window length, band edges, detrend window and SQI threshold; report MAE · P:M · Est:3 · Deps:T2.4, T2.5
  - *Done when:* MAE ≤ 5 BPM on clean sessions. *(Pilot result: clean MAE = 0.28 BPM, RMSE = 0.53 BPM, 18/18 clean valid, 6/6 bad rejected.)*
- [x] **T2.7** Copy the tuned parameters into `src/core/config.ts`; record the rationale in `docs/algorithm/algorithm.md`, with the G&W chapter and formula for each step · P:M · Est:1 · Deps:T2.6
- [x] **T2.8** `export_golden.py`: export input/intermediate/output vectors as JSON to `tests/fixtures/golden/` · P:M · Est:1.5 · Deps:T2.5
- [x] **T2.9** Track datasets with Git LFS (or external storage plus a download script); add `datasets/README.md` with consent/anonymisation notes · P:S · Est:0.5 · Deps:T2.3

---

## P3: Core DSP Library (TypeScript, pure)

> Every task includes its unit tests. Coverage target: ≥ 90% for `src/core/dsp` (since T7.19 also `src/core/imageProcessing`). *(Achieved: 99.01% statements, 99.25% lines, 100% functions.)*

- [x] **T3.1** `types.ts` and `config.ts` exactly as specified in Implementation Plan §4 and §6 · P:M · Est:1 · Deps:T0.7
- [x] **T3.2** `ringBuffer.ts`: fixed-capacity typed-array circular buffer (`push`, `toArray(lastN)`, `clear`) · P:M · Est:1.5 · Deps:T3.1
- [x] **T3.3** `syntheticPpg.ts`: test signal generator (HR, drift, respiration, noise, motion spikes, clipping, timestamp jitter, dropped frames) · P:M · Est:3 · Deps:T3.1
- [x] **T3.4** `resample.ts`: linear interpolation onto a uniform grid, plus FPS and max-gap measurement · P:M · Est:2 · Deps:T3.1
  - *Done when:* jittered timestamps (±5 ms) reconstruct a sine with RMSE < 1%.
- [x] **T3.5** `normalize.ts` and `detrend.ts` (centered moving-average subtraction) · P:M · Est:1.5 · Deps:T3.1
- [x] **T3.6** `butterworth.ts`: frequency-domain Butterworth transfer functions `H_LP`, `H_HP` and band-pass `H_BP = H_HP · H_LP` (G&W Ch. 4) · P:M · Est:1.5 · Deps:T3.1
- [x] **T3.7** `freqFilter.ts`: apply a filter in the frequency domain: reflection padding, zero-padding to `nfft`, FFT, multiply by H, inverse FFT, crop · P:M · Est:2.5 · Deps:T3.6, T3.8
  - *Done when:* `|H| = 0.5` at the cut-offs and ≈ 1 in the passband; a sine inside the band comes out with zero phase shift; no wraparound artefacts at the window edges.
- [x] **T3.8** `fft.ts`: iterative radix-2 FFT with zero-padding, plus the inverse FFT · P:M · Est:3.5 · Deps:T3.1
  - *Done when:* it matches NumPy golden vectors within 1e-9 relative error, and FFT → IFFT returns the input.
- [x] **T3.9** `spectrum.ts`: Hann window, power spectrum, `dominantFrequency` with parabolic interpolation and the harmonic check · P:M · Est:2.5 · Deps:T3.8
- [x] **T3.10** `peaks.ts`: `findPeaks` (min distance and prominence) and `hrFromPeaks` (median IBI) · P:M · Est:3 · Deps:T3.1
- [x] **T3.11** `quality.ts`: SQI terms (spectral ratio, agreement, motion, clip penalty) and their combination · P:M · Est:2.5 · Deps:T3.9, T3.10
- [x] **T3.12** `stats.ts`: median, IQR, mean, std helpers · P:M · Est:1 · Deps:T3.1
- [x] **T3.13** Golden tests: run each TS stage against `tests/fixtures/golden/*.json` · P:M · Est:2 · Deps:T2.8, T3.4–T3.11
- [x] **T3.14** Property-based tests with `fast-check`: for any HR ∈ [45,180] and SNR ≥ 10 dB, the error is ≤ 3 BPM · P:S · Est:1.5 · Deps:T3.3, T3.11

---

## P4: Vision & Frame Sources

- [x] **T4.1** `vision/roi.ts`: `reduceRoi(pixels, w, h)` returns mean RGB, rStd and clipRatio in a single pass · P:M · Est:1.5 · Deps:T3.1
- [x] **T4.2** `vision/fingerDetector.ts`: rules plus `reason`, and a debouncer (N consecutive frames) · P:M · Est:2 · Deps:T4.1
  - *Done when:* a truth-table test covers red / dark / normal scene / saturated / non-uniform.
- [x] **T4.3** `services/errors.ts`: `AppError` hierarchy and `mapMediaError()` (Implementation Plan §12) · P:M · Est:1 · Deps:T3.1
- [x] **T4.4** `services/camera.service.ts`: secure-context check, `getUserMedia`, torch-capable back-camera selection, optional exposure/WB lock, idempotent `stop()` · P:M · Est:3 · Deps:T1.8, T4.3
  - *Note:* the lock is only used on the debug page, not in normal measurements.
- [x] **T4.5** `services/torch.service.ts`: `setTorch(track, on)` returns `'on'|'off'|'unsupported'|'failed'` · P:M · Est:1 · Deps:T4.4
- [x] **T4.6** `services/frameSource/CameraFrameSource.ts`: `requestVideoFrameCallback` loop with rAF fallback, 64×64 canvas (`willReadFrequently`), duplicate-frame skipping · P:M · Est:3 · Deps:T4.1, T4.4, T4.5
- [x] **T4.7** `services/frameSource/RecordedFrameSource.ts`: CSV replay (real-time or fast mode) · P:M · Est:2 · Deps:T3.1
- [x] **T4.8** `services/frameSource/SyntheticFrameSource.ts`: wraps `syntheticPpg` · P:S · Est:1 · Deps:T3.3
- [x] **T4.9** `services/wakeLock.service.ts`: Screen Wake Lock with silent fallback · P:S · Est:0.5 · Deps:–
- [ ] **T4.10** Manual check on 3 phones: the debug page shows live samples and the finger status flips correctly · P:M · Est:3 · Deps:T4.6
  - *How:* open `/?debug=1` on the phone, tap **Start camera**, then cover and uncover the lens.
  - *Progress:* on an iPhone the camera and torch work. Only the first frame was read, because WebKit leaves `mediaTime` at 0 for camera streams; fixed and confirmed on the phone. Two more phones are left.
- [ ] **T4.11** *(optional, not implemented)* HSI finger detection: convert the ROI mean colour to HSI and threshold hue/saturation/intensity (G&W Ch. 6); compare with the R/G rule on the dataset · P:C · Est:1.5 · Deps:T4.2, T2.3
  - *Not implemented:* left out on purpose, see [docs/algorithm/optional-not-implemented.md](../algorithm/optional-not-implemented.md).
- [ ] **T4.12** *(optional, not implemented)* Otsu threshold on the ROI red-channel histogram as a finger-coverage measure (G&W Ch. 10); compare with the fixed `minRed` rule · P:C · Est:1.5 · Deps:T4.1, T2.3
  - *Not implemented:* left out on purpose, see [docs/algorithm/optional-not-implemented.md](../algorithm/optional-not-implemented.md).
- [x] **T4.13** Development recorder, server side: a Vite plugin that runs only with `npm run dev` and saves each recording sent by a phone on the same Wi-Fi to `datasets/raw/` (signal CSV + metadata) (Implementation Plan §9.1) · P:M · Est:2 · Deps:T4.7
  - *Done when:* invalid or oversized requests are rejected, and the production build contains no recorder code.
- [x] **T4.14** Development recorder, phone side: the debug page saves **every** camera session of 10 s or more by itself when it stops, then offers optional fields for the oximeter reading and the condition · P:M · Est:2 · Deps:T4.10, T4.13
  - *Done when:* a session on a real phone shows up in `datasets/raw/` without tapping "save"; `datasets/README.md` and `docs/study/validation-protocol.md` describe the new procedure.
  - *Progress:* confirmed on an iPhone on 2026-12-15 (32 s at 30 fps).

---

## P5: Pipeline & Web Worker

- [x] **T5.1** `core/pipeline/hrPipeline.ts`: `push(sample)`, buffering, finger gating, calibration skip, a 10 s window every 1 s hop, per-window estimate (Implementation Plan §5 steps 3–13) · P:M · Est:4 · Deps:P3, T4.2
- [x] **T5.2** `HrPipeline.finalize()`: acceptance filter, median, confidence classification (steps 14–15) · P:M · Est:1.5 · Deps:T5.1
- [x] **T5.3** `workers/protocol.ts`: `ToWorker` / `FromWorker` discriminated unions · P:M · Est:0.5 · Deps:T3.1
- [x] **T5.4** `workers/dsp.worker.ts`: message handling, transferable waveform, error reporting · P:M · Est:2 · Deps:T5.1, T5.3
- [x] **T5.5** `services/dspClient.ts`: typed wrapper with sample batching (100 ms), event callbacks, and an inline fallback if there is no Worker · P:M · Est:2.5 · Deps:T5.4
- [x] **T5.6** Integration test: `RecordedFrameSource` → `HrPipeline` across `datasets/` prints MAE per file and overall · P:M · Est:2.5 · Deps:T4.7, T5.2
  - *Real recordings:* also run on `datasets/raw/index.csv` when it exists, reported separately from the synthetic set. CI skips it, because raw recordings are not in Git.
  - *Done when:* overall MAE ≤ 5 BPM on clean sessions, and bad sessions return `null` or `low` confidence.
- [x] **T5.7** Robustness tests: 20% dropped frames, an FPS drop to 12 (window aborted), finger lost mid-window (buffer reset) · P:M · Est:2 · Deps:T5.1
- [ ] **T5.8** Performance check: in a DevTools profile on a mid-range phone, no main-thread task over 16 ms during measurement · P:S · Est:2 · Deps:T5.5, T4.6
  - *Progress:* on a desktop, processing costs 0.1 ms per batch on average and 1.2 ms at worst.

---

## P6: State Machine & Controller

- [x] **T6.1** `state/measurementMachine.ts`: states, events and a pure `transition()` (Implementation Plan §8) · P:M · Est:2 · Deps:T3.1
- [x] **T6.2** Exhaustive unit tests of the transition table, including invalid events (ignored) · P:M · Est:2 · Deps:T6.1
- [x] **T6.3** `state/measurementController.ts`: runs entry actions (camera, torch, worker, wake lock), timers (calibration, measurement, finger timeout, max session), and exposes signals for the UI · P:M · Est:4 · Deps:T6.1, T4.6, T5.5, T4.9
- [x] **T6.4** Global guards: `visibilitychange` and `pagehide` trigger cleanup (`beforeunload` dropped, see Implementation Plan §8) · P:M · Est:1 · Deps:T6.3
- [x] **T6.5** Controller tests with mocked services: **torch off and tracks stopped** on success, cancel, error and tab hide · P:M · Est:2 · Deps:T6.3, T6.4
- [x] **T6.6** Measurement progress pauses/resets correctly when the finger is removed · P:M · Est:1 · Deps:T6.3
- [x] **T6.7** Connect the development recorder to the controller, so with `npm run dev` **every real measurement** is saved, including failed and cancelled ones, together with the app's BPM, confidence, SQI and `algorithmVersion` · P:M · Est:1 · Deps:T4.13, T6.3

---

## P7: User Interface

- [x] **T7.1** Design tokens and base CSS (dark theme, mobile-first, reduced-motion) · P:M · Est:2 · Deps:T0.2
- [x] **T7.2** Low-fi wireframes for all pages (paper or Figma); quick review · P:S · Est:2 · Deps:–
  - *Note:* done as a review of the real screens at four phone sizes instead of drawings.
- [x] **T7.3** Hash router and app shell (header, footer disclaimer) · P:M · Est:1.5 · Deps:T0.2
- [x] **T7.4** Base components: `Button`, `StatusBanner` (aria-live), `ErrorView`, `Disclaimer` · P:M · Est:2 · Deps:T7.1
- [x] **T7.5** `WaveformCanvas`: ring-buffered, throttled to ~30 FPS, DPR-aware · P:M · Est:2.5 · Deps:T7.1
- [x] **T7.6** `ProgressRing`, `QualityMeter` (colour + text), `ConfidenceBadge` · P:M · Est:2 · Deps:T7.1
- [x] **T7.7** `OnboardingPage`: 3-step guide (finger over **camera and flash**, gentle pressure, hold still); shown on first launch · P:M · Est:2 · Deps:T7.4
- [x] **T7.8** Home screen: last result, Measure button (the history link comes with T8.3) · P:M · Est:1.5 · Deps:T7.3
- [x] **T7.9** `MeasurePage`: wires the controller signals to banner, waveform, ring, quality and live BPM; Cancel button · P:M · Est:3 · Deps:T6.3, T7.5, T7.6
- [x] **T7.10** Live hints mapping (Implementation Plan §10.3) · P:M · Est:1 · Deps:T7.9
- [x] **T7.11** Result screen and retry view with tips · P:M · Est:1.5 · Deps:T7.6
- [x] **T7.12** Error views for every `AppError` code, with recovery actions (e.g. how to re-enable camera permission) · P:M · Est:2 · Deps:T4.3, T7.4
- [x] **T7.13** `DebugPage` (`?debug=1`): raw/filtered plots, spectrum, FPS, config overrides via URL, CSV recorder · P:S · Est:3 · Deps:T7.5, T5.5
- [x] **T7.14** Haptic feedback on start/end (`navigator.vibrate`) when supported · P:C · Est:0.5 · Deps:T7.9
- [x] **T7.15** `core/pipeline/explain.ts`: the signal after every processing step of each window, from the same code that calculates the result (Implementation Plan §10.6) · P:M · Est:2 · Deps:T5.2
- [x] **T7.16** `StepsPage` (`#/steps`) for advanced users: the steps in order with a graph and a short explanation each, up to the final heart rate; opened from the result, from a failed measurement and from home · P:M · Est:3 · Deps:T7.15, T7.11, T9.4
- [x] **T7.17** Keep the signal of the latest measurement in memory only, and say so in `docs/privacy.md` · P:M · Est:1 · Deps:T7.16, T9.6
  - *When:* T7.15 to T7.17 were added after P9 and are done before P10, so that the browser tests cover the page.
- [x] **T7.18** Show every technique from the textbook on the step-by-step page, with section and page: region of interest, shrinking, RGB channels, histogram and thresholding on a camera picture, then box filter, padding and Hann window on the signal · P:M · Est:4 · Deps:T7.16
- [x] **T7.19** Name the code after the techniques: `core/imageProcessing/` has one file per technique of the book, `core/dsp/` only our own methods. The old file names in P3 and P4 are from before this · P:M · Est:2 · Deps:T7.18
- [x] **T7.x Milestone:** a **full measurement works on a real phone without dev tools** (internal demo) ✅

---

## P8: Storage, History & Export

- [x] **T8.1** `services/storage.service.ts` with `idb`: `measurements` store, `byDate` index, migrations (preferences are in `localStorage`, see Implementation Plan §11) · P:M · Est:2 · Deps:T0.2
- [x] **T8.2** Save the result at the end of a successful measurement (including `algorithmVersion` and device info) · P:M · Est:1 · Deps:T8.1, T6.3
- [x] **T8.3** `HistoryPage`: list, sparkline and empty state · P:S · Est:2 · Deps:T8.1, T7.3
- [x] **T8.4** "Delete all data" with a confirmation dialog · P:M · Est:1 · Deps:T8.1
- [x] **T8.5** CSV export of history (and of raw debug recordings) · P:C · Est:1.5 · Deps:T8.1
- [x] **T8.6** Storage tests using `fake-indexeddb` · P:M · Est:1.5 · Deps:T8.1

---

## P9: PWA, Security, Accessibility, i18n

- [x] **T9.1** `vite-plugin-pwa`: manifest, icons (192/512/maskable), offline precache · P:S · Est:2 · Deps:T7.3
  - *Done when:* the app installs to the home screen and loads offline.
  - *Progress:* a full measurement works offline in Chromium. Installing on a phone is still to be checked.
- [x] **T9.2** Security headers in `vercel.json`: CSP (no inline, `self` only), `Permissions-Policy: camera=(self)`, HSTS, `Referrer-Policy`, `X-Content-Type-Options` · P:M · Est:1.5 · Deps:T0.10
- [x] **T9.3** Enable Dependabot/Renovate and run `npm audit` in CI · P:M · Est:0.5 · Deps:T0.9
- [x] **T9.4** i18n helper and `en.json` / `tr.json`; extract all strings · P:S · Est:2.5 · Deps:P7
- [x] **T9.5** `AboutPage`: how it works, privacy statement, version and algorithm version, medical disclaimer · P:M · Est:1.5 · Deps:T7.3
- [x] **T9.6** Write `docs/privacy.md` (no data leaves the device; local storage only; how to delete it) · P:M · Est:1 · Deps:–
- [ ] **T9.7** Accessibility audit with axe DevTools and Lighthouse; fix contrast, labels, focus order and touch targets · P:M · Est:2.5 · Deps:P7
  - *Progress:* contrast, names of controls, focus order, headings and touch targets checked with Chromium on every screen in both languages, nothing open. Lighthouse gives 100 for accessibility on home, about, results and guide (T10.6). axe DevTools itself was not run.
- [ ] **T9.8** Screen-reader pass (TalkBack): the result is announced and every control is labelled · P:S · Est:1 · Deps:T9.7
- [x] **T9.9** Graceful degradation when the torch is unsupported (hint plus lower confidence) · P:M · Est:1.5 · Deps:T6.3, T7.10
- [x] **T9.10** Unsupported-browser detection page (no `getUserMedia` / insecure context) · P:M · Est:1 · Deps:T4.3

---

## P10: Test Automation & Performance

- [x] **T10.1** Create video fixtures: generate `.y4m` clips (320×240, 30 fps) of a lit finger pulsing at a known HR, plus a clip where the finger is removed · P:M · Est:2 · Deps:–
  - *Note:* `tests/e2e/support/videos.ts` generates them before each run, because the files are too big for Git. A third clip shows a finger without a pulse.
- [x] **T10.2** Playwright setup with fake-camera Chromium flags · P:M · Est:2 · Deps:T0.2
- [x] **T10.3** E2E happy path: a measurement shows a BPM within ±5 of the fixture's reference · P:M · Est:2.5 · Deps:T10.1, T10.2, P7
- [x] **T10.4** E2E unhappy paths: permission denied, finger removed, cancel, no torch · P:M · Est:2.5 · Deps:T10.3
- [x] **T10.5** Accuracy regression job (`npm run accuracy`): dataset MAE ≤ baseline + 0.5 BPM, otherwise CI fails · P:M · Est:2 · Deps:T5.6
- [x] **T10.6** Lighthouse CI with budgets (≥ 90 in every category) · P:S · Est:1.5 · Deps:T0.10
- [x] **T10.7** Bundle size budget (< 200 KB gzipped) enforced in CI (`tools/checkSize.ts`) · P:S · Est:1 · Deps:T0.9
- [x] **T10.8** Wire all of the above into the CI pipeline as required checks on `main` · P:M · Est:2.5 · Deps:T10.3–T10.7
  - *Note:* pull requests need `quality`, `e2e` and `lighthouse`, on a branch that is up to date with `main`. Direct pushes by the owner bypass this.

---

## P11: Validation Study & Tuning

- [x] **T11.1** Finalise `docs/study/validation-protocol.md`: participants (≥ 20, Fitzpatrick I–VI), conditions, consent form, data handling · P:M · Est:2 · Deps:T2.1
  - *Note:* with `docs/study/consent-form.md` in English and Turkish, still to be checked by the teacher or ethics board (T11.2). Own recordings of the developer may start before that.
- [ ] **T11.2** Get ethics approval if this is an academic project · P:M · Est:2 · Deps:T11.1
- [ ] **T11.3** Run the study: 3 × 30 s per participant per condition, recording app and reference values (app from `npm run dev`, which saves every measurement) · P:M · Est:8 · Deps:T11.2, P9
- [ ] **T11.4** `notebooks/03_bland_altman.ipynb`: MAE, RMSE, MAPE, Pearson r, Bland–Altman plot, failure rate, breakdown per device and skin tone · P:M · Est:3 · Deps:T11.3
  - *Progress:* ready, run it with `npm run validation`. Used with the 3 recordings of the developer. Left: the study.
- [ ] **T11.5** Tune parameters on a **training split** and evaluate on a held-out **test split** (to avoid overfitting) · P:M · Est:3 · Deps:T11.4
- [ ] **T11.6** Update `config.ts`, bump `ALGORITHM_VERSION`, refresh the golden fixtures and regression baseline · P:M · Est:1.5 · Deps:T11.5
  - *Progress:* done for v1.2.0 (slow heart rates). To be repeated if T11.5 changes more.
- [ ] **T11.7** Write `docs/study/validation-report.md`: dataset, results, plots, limitations, fairness findings · P:M · Est:2 · Deps:T11.5
- [x] **T11.9** Test the calculation on public phone camera recordings with a reference heart rate (`npm run accuracy:public`, `docs/algorithm/public-data-results.md`) · P:S · Est:3 · Deps:T5.6
  - *Found and fixed in v1.2.0:* heart rates around 40 BPM were shown doubled with high confidence, and 44 to 48 BPM often gave no result.
  - *Found, for T11.5:* single parts with a bad signal are not rejected reliably enough.
- [ ] **T11.8** Usability test with ≥ 5 first-time users; log issues and fix the top 3 · P:S · Est:0.5+ · Deps:P7

---

## P12: Release v1.0.0

- [x] **T12.1** Delete or archive the `/spike` code; remove dead code and TODOs · P:M · Est:0.5 · Deps:P11
  - *Note:* the release does not wait for the rest of P11 (decided on 2026-12-16). Its limits are in the README and the changelog.
- [x] **T12.2** Final docs pass: README (demo link, screenshots, how to run), CONTRIBUTING, architecture, algorithm, ADRs · P:M · Est:2 · Deps:P11
- [x] **T12.3** `CHANGELOG.md` for 1.0.0 (Keep a Changelog format) · P:M · Est:0.5 · Deps:T12.2
- [x] **T12.4** Release checklist: DoD for all Must tasks, CI green, Lighthouse ≥ 90, device matrix updated, disclaimer visible, no development recorder code in the production build · P:M · Est:1 · Deps:T12.1–T12.3
  - *Progress:* checked on 2026-12-16: all tests pass, Lighthouse 100 in performance, accessibility, best practices and SEO, disclaimer on the home and result screens, no recorder code in the build. The GitHub checks of the release commit passed. Two Android phones stay open (T1.7), named as a limit of the release.
- [x] **T12.5** Tag `v1.0.0` and deploy to production · P:M · Est:0.5 · Deps:T12.4
- [ ] **T12.6** Smoke test production on 2+ real phones · P:M · Est:1 · Deps:T12.5
- [ ] **T12.7** Retrospective and v1.1 backlog (HRV, respiratory rate, iOS native wrapper, …) · P:S · Est:1.5 · Deps:T12.6

---

## Critical Path

```mermaid
flowchart LR
    T0["P0 Tooling"] --> T1["P1 Spike (Go/No-Go)"]
    T1 --> T2["P2 Data + Python Ref"]
    T2 --> T3["P3 Core DSP"]
    T3 --> T5["P5 Pipeline + Worker"]
    T1 --> T4["P4 Camera + Vision"]
    T4 --> T5
    T5 --> T6["P6 State Machine"]
    T6 --> T7["P7 UI (MVP demo)"]
    T7 --> T9["P9 Hardening"]
    T9 --> T11["P11 Validation"]
    T11 --> T12["P12 Release"]
```

**Can run in parallel:** P3 ‖ P4 · P8 ‖ P9 · P10 alongside P7–P9.

---

## Definition of Done (applies to every task)

- [ ] Code is in TS strict mode, lint/format clean, no `any` without a justification comment
- [ ] Tests written or updated; coverage threshold met
- [ ] Accuracy regression passes (no MAE regression)
- [ ] Manually verified on a real phone (if it touches camera, torch or UI)
- [ ] PR reviewed (or self-review checklist) and CI green
- [ ] Docs, ADRs or changelog updated where relevant
- [ ] Torch always turns off on every exit path (if camera code was touched)
