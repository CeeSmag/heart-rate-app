# Heart Rate Web App: Software Engineering Plan

> **Project:** a web application that measures heart rate (BPM) with the phone's camera and flashlight, using **only classical image and signal processing** (no machine learning).
> **This document:** the *what and why*: goals, requirements and how far they are met, architecture, testing, risks. The *how* is in [docs/project/implementation-plan.md](./implementation-plan.md), open work in [docs/project/tasks.md](./tasks.md).
> **Status:** describes version 1.0.0. Last checked against the code on 2026-12-16.

## Table of Contents

1. [Goal and Scope](#1-goal-and-scope)
2. [Requirements](#2-requirements)
3. [Technical Constraints](#3-technical-constraints)
4. [Architecture](#4-architecture)
5. [Technology Stack](#5-technology-stack)
6. [Development Process](#6-development-process)
7. [Testing](#7-testing)
8. [Validation](#8-validation)
9. [Security, Privacy and Law](#9-security-privacy-and-law)
10. [Risks](#10-risks)
11. [Future Work](#11-future-work)
12. [References](#12-references)

---

## 1. Goal and Scope

A free web app that runs in the phone's browser, needs no installation, and measures the resting heart rate in about 25 seconds. Everything is processed on the phone.

**Technique:** contact photoplethysmography (PPG). A fingertip covers the rear camera while the flashlight is on. With each heartbeat the amount of blood in the fingertip changes, and so does the light that gets through. This shows up as a small periodic change in the red channel of the video.

**Who it is for:** anyone curious about their pulse, and students who want to see how each image processing technique works on their own measurement.

**Not part of the project:**

- Machine learning of any kind
- Measuring from the face with the front camera
- Heart rate variability, blood oxygen, blood pressure, finding heart rhythm problems
- User accounts, cloud sync, a backend
- Medical diagnosis

### Success criteria

| Criterion | Target | Status |
|---|---|---|
| Mean absolute error (MAE) at rest against a reference device | ≤ 5 BPM | **Open.** 1.2 to 1.3 BPM on public recordings, 1.3 BPM in 3 own measurements of one person. The study is not done (§8) |
| Measurement time | ≤ 30 s | Met: 23 s from the moment the finger is found |
| Measurements with a result | ≥ 85% | **Open.** 93 to 99% on public recordings, not yet known for the app itself |
| Lighthouse scores | ≥ 90 | Met: 100 in performance, accessibility, best practices and SEO |

---

## 2. Requirements

### 2.1 Functional

| ID | Requirement | Priority | Status |
|---|---|---|---|
| FR-01 | Ask for the camera and open the **rear** one | Must | Met |
| FR-02 | Flashlight on while measuring and off afterwards | Must | Met |
| FR-03 | Detect whether a finger covers the camera | Must | Met |
| FR-04 | Reduce each picture to values from a region of interest | Must | Met |
| FR-05 | Filter the signal and estimate the heart rate in BPM | Must | Met |
| FR-06 | Show the pulse wave live | Should | Met |
| FR-07 | Calculate a signal quality index and show it | Must | Met, as *good*, *fair* or *weak* signal |
| FR-08 | Show no result if the quality is too low, and help with the next try | Must | Met. Single parts of 10 s with a bad signal are not always caught |
| FR-09 | Save results on the phone with date and time | Should | Met |
| FR-10 | Debug mode with raw signal, spectrum and frame rate | Could | Met, `/?debug=1` |
| FR-11 | CSV export of the raw and the filtered signal | Could | Partly: the raw signal in debug mode, and the saved results. Not the filtered signal |
| FR-12 | Stop by itself | Must | Met: after 23 s with a finger, 30 s without one, or 60 s in total. If the finger is lifted, the measurement starts over |
| FR-13 | Show every technique from the textbook with the user's own data | Must | Met, page *How it was calculated* |

### 2.2 Quality

| Area | Requirement | Status |
|---|---|---|
| Accuracy | MAE ≤ 5 BPM between 40 and 200 BPM | Met with generated signals. Open for people, see §8 |
| Performance | At least 25 pictures per second | 30 on the tested iPhone. Not measured on a mid-range phone (T5.8) |
| Privacy | No pictures or health data leave the phone | Met |
| Security | HTTPS only, strict security headers | Met |
| Compatibility | Chrome on Android first, iPhones as well as possible | One iPhone tested. Android only simulated, see [device matrix](../study/device-matrix.md) |
| Usability | First-time users need no instructions | Not tested with people (T11.8) |
| Accessibility | WCAG 2.2 AA | Contrast, names, focus order, headings and touch targets checked. Screen reader and axe are open (T9.7, T9.8) |
| Offline | Works after the first visit | Met in Chromium. Installing it on a phone is not checked |
| Battery and heat | Flash on for at most 60 s | Met |
| Maintainability | Calculation ≥ 90% covered by tests and independent of the screens | Met: about 99% |

---

## 3. Technical Constraints

- **Flashlight:** controlled with the `torch` constraint of the camera. Chrome on Android has it. Browsers on iPhones have it depending on the iOS version, it works on iOS 18.7. Without it the app asks for a bright lamp and never claims high confidence.
- **Several rear cameras:** often only one of them can use the flash. The app looks for it.
- **Uneven frame rate:** browsers do not promise a constant rate. Every picture has a time, and the signal is interpolated to 30 Hz.
- **Clock on iPhones:** `mediaTime` stays 0 for cameras, so another clock is used there.
- **Automatic exposure and white balance** change the brightness. The first 3 s are skipped, and slow drift is filtered out.
- **Too much light** makes pixels reach 255, where the pulse is lost. The share of such pixels is part of the finger check and the quality index.
- **Pressing hard** pushes the blood out of the fingertip. The guide and the tips say so.

The main technical risk, flash and camera control in a browser, was tried first with a small test page. It was removed for version 1.0.0. The decision is in [ADR-005](../adr/005-go-no-go-and-supported-platforms.md).

---

## 4. Architecture

A static single page app without a backend, installable as a PWA. The calculation is pure TypeScript without browser functions, so it can be tested on its own. ESLint checks which layer may use which ([docs/project/implementation-plan.md §3](./implementation-plan.md#3-module-map--dependency-rules)).

```mermaid
flowchart LR
    subgraph Phone["Browser on the phone"]
        UI["Screens (ui)"]
        SM["State machine and controller (state)"]
        CAM["Camera and flash (services)"]
        FE["Each picture to average colours (core)"]
        subgraph Worker["Web Worker"]
            DSP["Heart rate calculation (core)"]
        end
        STORE["Saved results (IndexedDB)"]
    end
    UI <--> SM
    SM --> CAM
    CAM --> FE
    FE -- "values with time" --> DSP
    DSP -- "BPM, quality, pulse wave" --> SM
    SM -- "result" --> UI
    SM --> STORE
```

- **Order of the calculation:** README, [Method](../../README.md#method). Formulas: [docs/algorithm/algorithm.md](../algorithm/algorithm.md).
- **States of a measurement:** [docs/project/implementation-plan.md §8](./implementation-plan.md#8-measurement-state-machine).
- **Folders:** README, [Folder layout](../../README.md#folder-layout).
- **`FrameSource`:** the calculation gets its data from a camera, a recording or a signal generator. This makes it testable without a phone.
- **All parameters** are in `src/core/config.ts`. The calculation has its own version, which is saved with every result.

**Decisions and their reasons** are in `docs/adr/`:

| ADR | Decision |
|---|---|
| [001](../adr/001-client-only-architecture.md) | No backend, everything stays on the phone |
| [002](../adr/002-dsp-in-web-worker.md) | The calculation runs in a Web Worker |
| [003](../adr/003-dual-estimator-fft-and-peaks.md) | Heart rate from the spectrum, checked with single beats |
| [004](../adr/004-typescript-strict-mode.md) | TypeScript in strict mode |
| [005](../adr/005-go-no-go-and-supported-platforms.md) | A web app instead of a native app, supported phones |
| [006](../adr/006-textbook-basis-and-frequency-domain-filtering.md) | Methods from the textbook, filtering in the frequency domain |

---

## 5. Technology Stack

| Concern | Used |
|---|---|
| Language | TypeScript (strict) |
| Build | Vite |
| Screens | Preact with signals, plain CSS |
| Charts and pulse wave | Own SVG and canvas components |
| Image and signal processing | Own code, no library |
| Storage | IndexedDB with `idb`, preferences in `localStorage` |
| Offline | `vite-plugin-pwa` |
| Unit tests | Vitest, `fast-check` |
| Browser tests | Playwright with a simulated camera |
| Code quality | ESLint, Prettier, Husky, commitlint |
| Reference calculation | Python with NumPy, notebooks with Jupyter |
| Checks on GitHub | GitHub Actions, Dependabot |
| Hosting | Vercel |

The FFT and the filters are written by hand, because showing how they work is the purpose of the project.

---

## 6. Development Process

- **Order:** the riskiest parts first (camera and flash), then a Python prototype of the calculation, then the TypeScript version, then the app around it. The phases are in [docs/project/tasks.md](./tasks.md).
- **Branches:** `main` is always ready to be released. Pull requests need the three checks `quality`, `e2e` and `lighthouse`. The owner can also push directly, then the checks run afterwards.
- **Commits** follow [Conventional Commits](https://www.conventionalcommits.org/), checked by a hook.
- **Versions** follow [Semantic Versioning](https://semver.org/), with a tag and an entry in the [changelog](../../CHANGELOG.md).
- **Deployment:** Vercel publishes every push to `main` and gives every pull request a preview ([docs/deployment.md](../deployment.md)). An older version can be restored there.
- **Rules for changes** are in [.github/CONTRIBUTING.md](../../.github/CONTRIBUTING.md).

---

## 7. Testing

| Kind | What is tested |
|---|---|
| Unit tests | Every technique, the camera and flash code with simulated devices, all moves of the state machine, storage, texts in both languages |
| Comparison with Python | Every step gives the same numbers as `research/reference_dsp.py` |
| Random signals | For any heart rate from 45 to 180 BPM with moderate noise, the error is at most 3 BPM |
| Accuracy | 26 generated recordings. The test fails if the average error grows by more than 0.5 BPM |
| Public recordings | Run by hand, see §8 |
| Browser tests | A whole measurement with a generated finger video, also without a flash, without a finger, without a pulse, with the finger lifted, cancelled, refused, offline, in Turkish and with an upright camera picture. The flash must be off afterwards |
| Lighthouse and size | At least 90 in every category, at most 200 kB |
| By hand | On real phones, see [device matrix](../study/device-matrix.md) |

The screens have no unit tests, the browser tests cover them. All of this except the public recordings and the tests by hand runs on GitHub for every change.

---

## 8. Validation

Tests show that the code does what was designed. Only a comparison with a reference device shows that the app measures the heart rate correctly.

| Stage | State |
|---|---|
| Calculation on public phone camera recordings | Done, [results](../algorithm/public-data-results.md) |
| Own recordings of the developer | Started, 3 measurements |
| Study with other people | Not started. Needs participants, and an approval if it is for a course |

Who is measured, how, and how the results are calculated is fixed in advance in the [validation protocol](../study/validation-protocol.md), with a [consent form](../study/consent-form.md). The study would be reported in `docs/study/validation-report.md`, which does not exist yet.

---

## 9. Security, Privacy and Law

- **Privacy:** the pictures are processed in memory and never stored or sent. Only results are saved, on the phone, and can be deleted in the app. No analytics, no crash reports, no third-party code. Details are in [docs/privacy.md](../privacy.md).
- **Security headers:** only the app's own files may run, only the app may use the camera, no connections to other servers ([docs/deployment.md](../deployment.md)).
- **Dependencies:** `npm audit` runs on GitHub for every change, Dependabot suggests updates every month.
- **Not a medical device:** apps that claim to diagnose can fall under medical device law. This one is for education and says so on the home and result screens.
- **Health data** is specially protected by law (GDPR, KVKK), which is another reason to keep it on the phone.
- **Fairness:** PPG can be less accurate on darker skin. This is hardly tested so far and is named as a limit.

---

## 10. Risks

| # | Risk | What was done | Still open |
|---|---|---|---|
| R1 | The flash cannot be controlled in some browsers | Tried first. The app also measures without it, with lower confidence | Android phones |
| R2 | Low or uneven frame rate | Interpolation, nothing is calculated below 15 pictures per second | Mid-range phones |
| R3 | Automatic exposure changes the signal | 3 s to settle, slow drift filtered out | The exposure is not locked while measuring, only the debug page can do that |
| R4 | Movement | Quality index, hints, bad parts are left out | Not every bad part is caught |
| R5 | Lower accuracy on darker skin | Named as a limit | Needs a study |
| R6 | Heat and battery | Stops after 60 s at the latest | – |
| R7 | Seen as a medical device | Disclaimer, no medical claims | – |
| R8 | Testing without a phone | Generated videos and signals | – |
| R9 | Too much light | Finger check and quality index | – |
| R10 | Very slow heart rates | Fixed down to 40 BPM in version 1.2.0 of the calculation | 30 BPM and less are shown doubled |

---

## 11. Future Work

All of this is possible without machine learning:

- Better rejection of bad signals, and the study of §8
- Locking exposure and white balance once the finger is on, where the phone allows it. The code exists, but has to be compared on recordings first
- Two more techniques from the textbook: [docs/algorithm/optional-not-implemented.md](../algorithm/optional-not-implemented.md)
- Heart rate variability from the times between beats. It needs a higher frame rate and more exact beats
- Breathing rate from the slow changes of the signal
- Measuring from the face with the front camera
- A native app for full control over flash and exposure

Blood oxygen would need calibration and is strictly regulated, so it is not planned.

---

## 12. References

- **R. C. Gonzalez, R. E. Woods (2018). *Digital Image Processing*, 4th ed., global edition. Pearson.** Main reference. Sections and pages of each technique are in the [README](../../README.md#method).
- J. Allen (2007). *Photoplethysmography and its application in clinical physiological measurement.* Physiological Measurement, 28(3).
- E. Jonathan, M. Leahy (2010). *Investigating a smartphone imaging unit for photoplethysmography.* Physiological Measurement, 31(11).
- C. G. Scully et al. (2012). *Physiological parameter monitoring from optical recordings with a mobile phone.* IEEE Transactions on Biomedical Engineering, 59(2).
- M. Elgendi (2016). *Optimal Signal Quality Index for Photoplethysmogram Signals.* Bioengineering, 3(4).
- J. M. Bland, D. G. Altman (1986). *Statistical methods for assessing agreement between two methods of clinical measurement.* The Lancet.
- W3C, *MediaStream Image Capture* (flash, exposure and white balance). MDN, `getUserMedia()`, `requestVideoFrameCallback()`.
- WCAG 2.2: https://www.w3.org/TR/WCAG22/
