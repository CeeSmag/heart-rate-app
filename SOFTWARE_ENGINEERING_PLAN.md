# Heart Rate Web App: Software Engineering Plan

> **Project:** A web application that measures heart rate (BPM) with the phone's camera and flashlight, using **only classical image and signal processing** (no machine learning).
> **Technique:** Contact photoplethysmography (PPG). The user places a fingertip over the rear camera while the flashlight is on. Each heartbeat changes the blood volume in the fingertip, which changes how much light gets through. That shows up as a small periodic change in the red channel of each video frame.

---

## Table of Contents

1. [Project Vision & Scope](#1-project-vision--scope)
2. [Stakeholders & Users](#2-stakeholders--users)
3. [Requirements](#3-requirements)
4. [Feasibility & Technical Constraints](#4-feasibility--technical-constraints)
5. [System Architecture](#5-system-architecture)
6. [Signal Processing Pipeline (Core Algorithm)](#6-signal-processing-pipeline-core-algorithm)
7. [Technology Stack](#7-technology-stack)
8. [Project Structure](#8-project-structure)
9. [Development Methodology & Process](#9-development-methodology--process)
10. [Version Control & Branching Strategy](#10-version-control--branching-strategy)
11. [Coding Standards & Code Quality](#11-coding-standards--code-quality)
12. [Testing Strategy](#12-testing-strategy)
13. [Validation & Accuracy Evaluation](#13-validation--accuracy-evaluation)
14. [Performance Engineering](#14-performance-engineering)
15. [Security & Privacy](#15-security--privacy)
16. [Legal, Ethical & Regulatory Considerations](#16-legal-ethical--regulatory-considerations)
17. [UX / UI Design & Accessibility](#17-ux--ui-design--accessibility)
18. [CI/CD & DevOps](#18-cicd--devops)
19. [Deployment & Hosting](#19-deployment--hosting)
20. [Monitoring, Logging & Error Handling](#20-monitoring-logging--error-handling)
21. [Documentation](#21-documentation)
22. [Risk Management](#22-risk-management)
23. [Project Plan & Milestones](#23-project-plan--milestones)
24. [Definition of Done](#24-definition-of-done)
25. [Maintenance & Future Work](#25-maintenance--future-work)
26. [References](#26-references)

---

## 1. Project Vision & Scope

### 1.1 Vision Statement
A free web app that runs in the phone's browser, needs no install, and measures resting heart rate in about 30 seconds. It uses only the phone's camera and flashlight, and all processing happens on the device.

### 1.2 In Scope (MVP)
- Rear camera access and flashlight (torch) control from the browser.
- Detecting whether a finger is covering the camera.
- Extracting the PPG signal and estimating heart rate (BPM).
- A live waveform display and a signal-quality indicator.
- Showing the result with a confidence indicator.
- Local measurement history (stored on the device only).

### 1.3 Out of Scope (MVP)
- Machine learning or AI-based estimation (**explicitly excluded**).
- Face-based remote PPG (rPPG) via the front camera.
- HRV, SpO₂, blood pressure, arrhythmia detection (possible future work, see §25).
- User accounts, cloud sync, backend services.
- Medical diagnosis of any kind.

### 1.4 Success Criteria
| Metric | Target |
|---|---|
| Mean Absolute Error (MAE) vs. reference pulse oximeter | ≤ 5 BPM at rest |
| Measurement time | ≤ 30 s |
| Successful measurement rate (supported devices) | ≥ 85% of attempts |
| Time to first frame after tap | ≤ 2 s |
| Lighthouse score (Performance / Accessibility / Best Practices) | ≥ 90 |

---

## 2. Stakeholders & Users

| Stakeholder | Interest |
|---|---|
| End users | Quick, easy, trustworthy heart-rate reading |
| Developer(s) | Maintainable, testable codebase |
| Supervisor / client (if academic or commercial) | Accuracy evidence, documentation |
| Testers / study participants | Clear protocol, data privacy |

### 2.1 Personas
- **Casual user:** curious about their pulse after exercise and wants a one-tap experience.
- **Student / researcher:** wants to see the raw signal, the spectrum and the algorithm parameters (a "debug / expert mode").

### 2.2 User Stories (examples)
- *As a user, I want to tap "Start" and be told where to put my finger, so that I can measure without reading instructions.*
- *As a user, I want to see live feedback when my finger moves or presses too hard, so that I can fix it.*
- *As a user, I want to see how confident the app is in the result, so that I know whether to trust it.*
- *As a user, I want my video never to leave my phone, so that my privacy is protected.*
- *As a researcher, I want to export the raw signal as CSV, so that I can analyse it offline.*

---

## 3. Requirements

### 3.1 Functional Requirements (FR)
| ID | Requirement | Priority |
|---|---|---|
| FR-01 | The app shall request camera permission and open the **rear** camera. | Must |
| FR-02 | The app shall turn the flashlight on during measurement and off afterwards. | Must |
| FR-03 | The app shall detect whether a finger covers the lens (red-dominant, high-saturation frame). | Must |
| FR-04 | The app shall extract a per-frame intensity value from a Region of Interest (ROI). | Must |
| FR-05 | The app shall filter the signal and estimate heart rate in BPM. | Must |
| FR-06 | The app shall show a live PPG waveform. | Should |
| FR-07 | The app shall compute and show a Signal Quality Index (SQI). | Must |
| FR-08 | The app shall reject results below a quality threshold and ask the user to retry. | Must |
| FR-09 | The app shall store results locally with a timestamp. | Should |
| FR-10 | The app shall offer a debug mode showing the raw signal, the spectrum and frame rate. | Could |
| FR-11 | The app shall allow CSV export of raw and filtered signals. | Could |
| FR-12 | The app shall stop measurement automatically after N seconds, or when the finger is removed. | Must |

### 3.2 Non-Functional Requirements (NFR)
| Category | Requirement |
|---|---|
| **Accuracy** | MAE ≤ 5 BPM, within a 40–200 BPM range |
| **Performance** | Process ≥ 25 FPS without dropping frames on mid-range phones |
| **Privacy** | No video frames or biometric data leave the device |
| **Security** | Served over HTTPS only (required by `getUserMedia`) |
| **Compatibility** | Chrome for Android (primary), Samsung Internet, Edge; iOS Safari best-effort (see §4) |
| **Usability** | Usable by first-time users without reading instructions |
| **Accessibility** | WCAG 2.2 AA |
| **Offline** | Works offline after the first load (PWA) |
| **Battery / Thermal** | Limit flashlight time to about 30–60 s per measurement |
| **Maintainability** | Signal processing code is ≥ 90% unit-test covered and decoupled from the UI |
| **Portability** | No native code; standard Web APIs only |

### 3.3 Constraints
- **No ML:** only deterministic DSP and image processing (filters, FFT, peak detection, autocorrelation).
- Browser sandbox: limited control over exposure, white balance and focus.
- Must run entirely client-side.

---

## 4. Feasibility & Technical Constraints

> [!IMPORTANT]
> Do a **technical spike** (a short throw-away prototype) in week 1 to confirm torch control and frame-rate behaviour on your target phones **before** committing to the full design. This is the biggest project risk.

### 4.1 Key Browser APIs
| API | Purpose | Notes |
|---|---|---|
| `navigator.mediaDevices.getUserMedia()` | Camera stream | Requires HTTPS (or `localhost`) |
| `MediaStreamTrack.getCapabilities()` / `applyConstraints({ advanced: [{ torch: true }] })` | Flashlight | Works on Chrome for Android. **Support on iOS Safari is limited or inconsistent, so verify on real devices.** |
| `enumerateDevices()` | Choosing the right rear lens | Multi-lens phones: the torch is often tied to the main (wide) lens |
| `HTMLVideoElement.requestVideoFrameCallback()` | Per-frame callback with accurate timestamps | Better than `requestAnimationFrame` for frame timing |
| `Canvas 2D` / `OffscreenCanvas` | Reading pixel data | Downscale the ROI to reduce cost |
| `MediaStreamTrackProcessor` (WebCodecs / Insertable Streams) | Raw frame access in a Worker | Chromium only; optional optimisation |
| `Web Workers` | Running DSP off the main thread | Keeps the UI responsive |
| `Screen Wake Lock API` | Keeps the screen from sleeping during measurement | Progressive enhancement |
| `IndexedDB` / `localStorage` | Local history | |

### 4.2 Physical / Hardware Constraints
- **Variable frame rate:** browsers don't guarantee a constant FPS, so **record timestamps and resample** to a uniform rate.
- **Auto-exposure / auto-white-balance** can add drift and steps to the signal. Try `exposureMode`, `whiteBalanceMode` and `focusMode` constraints where supported, and filter out the rest.
- **Sensor saturation:** a strong flash through the finger can clip the red channel to 255. Watch for clipping.
- **Heat:** the flashlight and camera warm the lens and finger, so keep sessions short.
- **Finger pressure:** pressing too hard pushes blood out of the fingertip and weakens the pulse signal. Show the user guidance.

### 4.3 Device Compatibility Matrix (to fill during the spike)
| Device | OS | Browser | Torch | Achieved FPS | Signal OK | Notes |
|---|---|---|---|---|---|---|
| e.g. Pixel 7 | Android 14 | Chrome | ✅ / ❌ | | | |
| e.g. Galaxy A54 | Android 14 | Samsung Internet | | | | |
| e.g. iPhone 13 | iOS 17/18 | Safari | | | | |

---

## 5. System Architecture

### 5.1 Architectural Style
- **Client-only Single Page Application (SPA)**, installable as a **PWA**.
- **Layered / Clean Architecture:** the DSP core is pure, framework-agnostic and fully testable, and the UI depends on the core (never the other way round).
- **Pipeline (Pipes-and-Filters) pattern** for the signal processing chain.
- **State machine** for the measurement lifecycle.

### 5.2 High-Level Component Diagram
```mermaid
flowchart LR
    subgraph Browser["Browser (Phone)"]
        UI["UI Layer (Views, Components)"]
        SM["Measurement State Machine"]
        CAM["Camera Service (getUserMedia, Torch)"]
        FE["Frame Extractor (ROI to mean RGB)"]
        subgraph Worker["Web Worker"]
            DSP["DSP Pipeline (Resample, Filter, HR Estimation, SQI)"]
        end
        STORE["Storage Service (IndexedDB)"]
    end
    UI <--> SM
    SM --> CAM
    CAM --> FE
    FE -- "samples + timestamps" --> DSP
    DSP -- "BPM, SQI, waveform" --> SM
    SM --> STORE
```

### 5.3 Measurement State Machine
```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> RequestingPermission: Start tapped
    RequestingPermission --> Error: Permission denied
    RequestingPermission --> WaitingForFinger: Camera + torch ready
    WaitingForFinger --> Calibrating: Finger detected
    Calibrating --> Measuring: Signal stable (~3-5 s)
    Measuring --> WaitingForFinger: Finger removed / poor quality
    Measuring --> Result: Duration reached and SQI OK
    Measuring --> Retry: Duration reached and SQI low
    Result --> Idle: Done
    Retry --> WaitingForFinger: Try again
    Error --> Idle: Dismiss
```

### 5.4 Data Flow (Sequence)
```mermaid
sequenceDiagram
    participant U as User
    participant UI
    participant Cam as CameraService
    participant FE as FrameExtractor
    participant W as DSP Worker
    U->>UI: Tap Start
    UI->>Cam: start(rear, torch=on)
    loop every video frame
        Cam->>FE: frame + timestamp
        FE->>W: {t, meanR, meanG, meanB, clipRatio}
        W-->>UI: {waveform, sqi, fingerPresent}
    end
    W-->>UI: {bpm, confidence}
    UI->>Cam: stop() (torch off)
    UI-->>U: Show result
```

### 5.5 Key Design Decisions (record them as ADRs, see §21)
- ADR-001: Client-only with no backend (privacy, simplicity, cost).
- ADR-002: DSP runs in a Web Worker.
- ADR-003: Main HR estimator is frequency-domain (FFT/Welch), cross-checked against time-domain peak detection.
- ADR-004: TypeScript for type safety in numeric code.
- ADR-006: The image and signal processing methods follow Gonzalez & Woods, *Digital Image Processing* (the course textbook). In particular, band-pass filtering is done in the frequency domain (FFT → Butterworth transfer function → inverse FFT) as defined in the book's Ch. 4.

---

## 6. Signal Processing Pipeline (Core Algorithm)

> [!NOTE]
> Everything here is classical DSP with no trained models. Every parameter (filter cutoffs, window length, thresholds) must be **configurable** and **documented**, so it can be tuned and tested.
> The methods follow **Gonzalez & Woods, *Digital Image Processing*, 4th ed.** (the course textbook). The per-step chapter mapping is in the Implementation Plan §5.1.

```mermaid
flowchart TD
    A["1. Frame Acquisition (video frame + timestamp)"] --> B["2. ROI Selection (central region, downscaled)"]
    B --> C["3. Feature Extraction (mean Red per frame, clip ratio)"]
    C --> D["4. Finger Detection (R dominance, brightness, low variance)"]
    D --> E["5. Resampling (uniform rate, e.g. 30 Hz)"]
    E --> F["6. Detrending (remove baseline drift)"]
    F --> G["7. Band-pass Filter (0.5 - 3.5 Hz = 30 - 210 BPM)"]
    G --> H1["8a. Frequency Domain (FFT / Welch PSD peak)"]
    G --> H2["8b. Time Domain (peak detection, inter-beat intervals)"]
    H1 --> I["9. Fusion and Signal Quality Index"]
    H2 --> I
    I --> J["10. Smoothing / Outlier Rejection to Final BPM"]
```

### 6.1 Steps in Detail
| # | Step | Technique | Parameters to tune |
|---|---|---|---|
| 1 | Acquisition | `requestVideoFrameCallback` and `metadata.mediaTime` | Resolution (low is fine, e.g. 320×240) |
| 2 | ROI | Central square, downscaled to e.g. 64×64 | ROI size |
| 3 | Feature | Mean of the **red** channel (the strongest PPG signal under white flash through tissue); also track G/B and % of clipped pixels | Channel choice |
| 4 | Finger detection | Colour thresholding rules: `meanR > T1`, `meanR / meanG > T2`, low spatial std-dev (G&W Ch. 6, Ch. 10). Optional, not implemented: HSI colour model, Otsu threshold | T1, T2 thresholds |
| 5 | Resampling | Linear or cubic interpolation onto a uniform time grid (G&W Ch. 2) | Target Fs (e.g. 30 Hz) |
| 6 | Detrending | Moving-average (box filter) subtraction (G&W Ch. 3), or the smoothness-priors method | Window length |
| 7 | Band-pass | Butterworth filter in the **frequency domain**: FFT → multiply by H(f) → inverse FFT, with zero-padding (G&W Ch. 4). Zero phase by construction | 0.5–3.5 Hz, order n |
| 8a | Frequency HR | Hann window + FFT (zero-padded) or Welch PSD; dominant peak × 60 | Window 8–15 s, overlap |
| 8b | Time HR | Peak detection with minimum distance and prominence; median IBI | Min distance (≈ 0.3 s) |
| 9 | SQI | Spectral peak-to-total power ratio, perceptual SNR, agreement between 8a and 8b, clip ratio, motion | Thresholds |
| 10 | Output | Median of sliding-window estimates; reject jumps > X BPM | X |

### 6.2 Algorithm Engineering Practices
- Base every image/signal processing step on the course textbook (**Gonzalez & Woods**), and document the chapter and formula used for each step in `docs/algorithm.md`.
- Prototype the algorithm first in **Python (NumPy/SciPy) or a Jupyter notebook** using recorded signals, then port it to TypeScript. Keep the Python version as the **reference implementation** to compare outputs (golden tests).
- Keep every DSP function **pure** (input arrays → output arrays, with no side effects).
- Put all magic numbers in one `config.ts` that contains documented defaults.
- Version the algorithm (`algorithmVersion: "1.2.0"`) and store it with every result, so you can tell which version produced which number.

---

## 7. Technology Stack

| Concern | Recommended | Alternatives |
|---|---|---|
| Language | **TypeScript** (strict mode) | JavaScript |
| Build tool | **Vite** | Webpack, Parcel |
| UI framework | **React**, Svelte or Vue (keep it light), or vanilla TS | Preact, Lit |
| Charts (waveform) | Canvas 2D (custom, fastest) or uPlot | Chart.js |
| FFT | Small in-house radix-2 FFT, or `fft.js` | `kissfft` via WASM |
| Filters | In-house **frequency-domain Butterworth** (FFT-based, G&W Ch. 4) | IIR biquad + `filtfilt`, `fili` |
| Theory reference | **Gonzalez & Woods, *Digital Image Processing*** (course textbook) | – |
| Worker messaging | `Comlink` | Raw `postMessage` |
| Storage | IndexedDB via `idb` | localStorage |
| PWA | `vite-plugin-pwa` (Workbox) | Hand-written service worker |
| Unit testing | **Vitest** | Jest |
| E2E testing | **Playwright** (with fake camera streams) | Cypress |
| Lint / format | **ESLint** + **Prettier** | Biome |
| Algorithm prototyping | Python, NumPy, SciPy, Matplotlib, Jupyter | MATLAB / Octave |
| CI/CD | **GitHub Actions** | GitLab CI |
| Hosting | GitHub Pages, Netlify, Vercel, Cloudflare Pages (all HTTPS) | Firebase Hosting |

> [!TIP]
> To avoid bundling libraries you barely use, write the FFT and the frequency-domain filters yourself. They are short, easy to test, and a good learning exercise.

---

## 8. Project Structure

```text
heart-rate-app/
├── .github/
│   ├── workflows/            # CI/CD pipelines
│   ├── ISSUE_TEMPLATE/
│   └── PULL_REQUEST_TEMPLATE.md
├── docs/
│   ├── adr/                  # Architecture Decision Records
│   ├── algorithm.md          # Math & rationale of the DSP pipeline
│   ├── validation-protocol.md
│   └── device-matrix.md
├── research/                 # Python notebooks, reference implementation
│   ├── notebooks/
│   └── reference_dsp.py
├── datasets/                 # Recorded signals (CSV) + ground truth (git-lfs or external)
├── public/
│   ├── manifest.webmanifest
│   └── icons/
├── src/
│   ├── core/                 # PURE logic - no DOM, no browser APIs
│   │   ├── imageProcessing/     # techniques from the book, one file each
│   │   │   ├── regionOfInterest.ts
│   │   │   ├── channelStatistics.ts
│   │   │   ├── thresholding.ts
│   │   │   ├── linearInterpolation.ts
│   │   │   ├── imageNegative.ts
│   │   │   ├── boxFilter.ts
│   │   │   ├── unsharpMask.ts
│   │   │   ├── butterworthFilter.ts
│   │   │   ├── fastFourierTransform.ts
│   │   │   └── ...              # full table in the README
│   │   ├── dsp/                 # own methods, not from the book
│   │   │   ├── dominantFrequency.ts
│   │   │   ├── peaks.ts
│   │   │   └── quality.ts       # SQI
│   │   ├── config.ts
│   │   └── types.ts
│   ├── services/             # Browser API adapters
│   │   ├── camera.service.ts
│   │   ├── torch.service.ts
│   │   ├── frameSource.ts    # interface - real camera OR recorded file (for tests)
│   │   ├── storage.service.ts
│   │   └── wakeLock.service.ts
│   ├── workers/
│   │   └── dsp.worker.ts
│   ├── state/
│   │   └── measurementMachine.ts
│   ├── ui/
│   │   ├── components/
│   │   ├── pages/
│   │   └── styles/
│   └── main.ts
├── tests/
│   ├── unit/                 # mirrors src/core
│   ├── integration/
│   ├── e2e/
│   └── fixtures/             # synthetic & recorded signals, fake videos
├── .editorconfig
├── .eslintrc.cjs
├── .prettierrc
├── tsconfig.json
├── vite.config.ts
├── package.json
├── CHANGELOG.md
├── CONTRIBUTING.md
├── LICENSE
└── README.md
```

> [!IMPORTANT]
> The `FrameSource` interface is a key design choice for testability. The pipeline should accept frames from **either** the live camera **or** a pre-recorded video/CSV. This lets you test the whole system automatically without a phone.

---

## 9. Development Methodology & Process

### 9.1 Methodology
- **Agile / Scrum-lite** or **Kanban**, with 1–2 week iterations.
- Working on your own? Use a Kanban board (GitHub Projects, Trello or Jira) with columns: `Backlog → To Do → In Progress → Review → Done`.

### 9.2 Ceremonies (scale to team size)
| Activity | Frequency | Output |
|---|---|---|
| Sprint planning | Start of iteration | Sprint backlog |
| Stand-up / progress log | Daily (or async) | Blockers identified |
| Review / demo | End of iteration | Working increment on a real phone |
| Retrospective | End of iteration | Process improvements |

### 9.3 Backlog Management
- Epics → user stories → tasks.
- Every story has **acceptance criteria** (Given / When / Then).
- Estimate with story points or T-shirt sizes.
- Prioritise with **MoSCoW** (Must / Should / Could / Won't).

**Example acceptance criteria:**
```gherkin
Feature: Finger detection
  Scenario: Finger covers the camera
    Given the camera and torch are active
    When the mean red value > 150 and red/green ratio > 2.5 for 1 second
    Then the state changes to "Calibrating"
    And the UI shows "Hold still..."
```

---

## 10. Version Control & Branching Strategy

- **Git** hosted on GitHub or GitLab.
- **Branching:** GitHub Flow (`main` is always deployable, plus short-lived `feature/*`, `fix/*` and `docs/*` branches).
- **Commit messages:** [Conventional Commits](https://www.conventionalcommits.org/), e.g. `feat(dsp): add Butterworth band-pass filter`.
- **Pull requests:** required for `main`, with at least one review (or a self-review checklist when working alone) and CI passing.
- **Branch protection** on `main`.
- **Semantic Versioning** (`MAJOR.MINOR.PATCH`) with git tags and a `CHANGELOG.md`.
- **Large files** (recorded videos/datasets): use Git LFS or external storage. Never commit personal biometric recordings without consent.
- Use `.gitignore` for `node_modules`, `dist`, `.env` and raw recordings.

---

## 11. Coding Standards & Code Quality

| Practice | Tooling / Rule |
|---|---|
| Static typing | `tsconfig` → `"strict": true`, `noUncheckedIndexedAccess` |
| Linting | ESLint (recommended + TypeScript rules) |
| Formatting | Prettier, enforced on commit |
| Pre-commit hooks | Husky + lint-staged |
| Naming | Units in names: `sampleRateHz`, `windowSec`, `bpm` |
| Numeric safety | Use `Float32Array`/`Float64Array` for signals; guard against `NaN`/division by zero |
| Principles | SOLID, DRY, KISS, YAGNI, Separation of Concerns |
| Dependency direction | `ui → state → services → core`; `core` imports nothing from browser APIs |
| Comments | Explain *why* (and cite the formula/paper), not *what* |
| Code review checklist | Correctness, tests, readability, performance, privacy |
| Static analysis | SonarCloud / CodeQL (optional) |

---

## 12. Testing Strategy

### 12.1 Test Pyramid
```mermaid
flowchart TD
    E2E["E2E Tests (few) - Playwright with fake camera video"]
    INT["Integration Tests (some) - FrameSource to Worker to BPM using recorded data"]
    UNIT["Unit Tests (many) - pure DSP and vision functions"]
    MAN["Manual / Field Tests - real phones and real fingers"]
    UNIT --> INT --> E2E --> MAN
```

### 12.2 Unit Tests (core DSP) — target ≥ 90% coverage
| Function | Test idea |
|---|---|
| `fft` | Sine at known frequency → peak at the correct bin; compare against the NumPy output |
| `bandpass` | Frequencies inside the band pass through; 0.1 Hz and 10 Hz are attenuated by ≥ X dB |
| `resample` | Irregular timestamps → uniform output; known linear function preserved |
| `detrend` | Sine + linear ramp → ramp removed |
| `peaks` | Synthetic pulse train → correct count and positions |
| `heartRate` | Synthetic PPG at 60 / 90 / 150 BPM + noise → within ±2 BPM |
| `quality` | Clean signal → high SQI; white noise → low SQI |
| `fingerDetector` | Red frame → true; normal scene → false; black frame → false |

### 12.3 Synthetic Signal Generator (test fixture)
Build a utility that generates realistic PPG-like signals with controllable parameters:
- heart rate (constant or varying),
- baseline drift, respiratory modulation (0.2–0.3 Hz),
- Gaussian noise, motion spikes, clipping,
- irregular sampling intervals (jitter) and dropped frames.

### 12.4 Property-Based Testing
Use `fast-check`. For example: *for any HR in [45, 180] and SNR ≥ 10 dB, the estimate is within ±3 BPM.*

### 12.5 Golden / Regression Tests
- Run the Python reference implementation and the TS implementation on the same recorded datasets. Outputs must match within tolerance.
- Keep a **regression suite** of recorded sessions with known ground truth. CI fails if MAE gets worse than a threshold.

### 12.6 Integration Tests
- `RecordedFrameSource` (CSV or video) → worker → BPM.
- State machine transitions with mocked services.

### 12.7 E2E Tests
- Playwright with Chromium flags `--use-fake-device-for-media-stream --use-file-for-fake-video-capture=finger.y4m` to feed a recorded finger video as the camera.
- Test the permission-denied flow, the no-torch flow, and the finger-removed-mid-measurement flow.

### 12.8 Manual / Field Testing
- Test on the device matrix (§4.3).
- Exploratory testing: low battery, a hot phone, cold fingers, dark skin tones, nail polish, a moving user, bright ambient light.
- Usability testing with 5+ first-time users.

---

## 13. Validation & Accuracy Evaluation

> [!WARNING]
> Unit tests show the code does what you designed. Only **validation against a reference device** shows the app actually measures heart rate correctly. Treat validation as its own workstream.

### 13.1 Validation Protocol
1. **Reference device:** a clinical-grade or reputable fingertip pulse oximeter, or a chest-strap ECG (e.g. Polar H10), recorded at the same time.
2. **Participants:** as many as feasible (e.g. ≥ 20), with diverse **skin tones (Fitzpatrick I–VI)**, ages and sexes.
3. **Conditions:** rest (seated), after light exercise (elevated HR), different devices.
4. **Procedure:** 30 s simultaneous recording; log both values; repeat 3×.
5. **Ethics:** informed consent, anonymised data, and ethics board approval if it's an academic study.

### 13.2 Metrics
- **MAE** (Mean Absolute Error)
- **RMSE**
- **MAPE** (Mean Absolute Percentage Error)
- **Pearson correlation (r)**
- **Bland–Altman analysis** (bias and 95% limits of agreement), the standard for agreement between methods
- **Failure rate** (share of attempts with no valid result)

$$
\text{MAE} = \frac{1}{N}\sum_{i=1}^{N} \left| \text{BPM}_{\text{app},i} - \text{BPM}_{\text{ref},i} \right|
$$

### 13.3 Reporting
Write `docs/validation-report.md` with the dataset description, results per device and skin tone, plots, and known limitations.

---

## 14. Performance Engineering

| Concern | Practice |
|---|---|
| Frame reading cost | Request low resolution (e.g. 320×240); draw only the ROI onto a small canvas (e.g. 64×64); use `getImageData` with `willReadFrequently: true` |
| Main thread | Do DSP in a Web Worker; send transferable `Float32Array`s |
| Frame timing | `requestVideoFrameCallback` and `mediaTime`; log the actual FPS |
| Memory | Ring buffers (fixed-size circular arrays) instead of growing arrays |
| Rendering | Draw the waveform on canvas, throttled to about 30 FPS; avoid re-rendering the framework tree every frame |
| Battery / thermal | Auto-stop; torch off immediately on stop, on tab hide (`visibilitychange`), or on error |
| Bundle size | Code-splitting, tree-shaking, budget < 200 KB gzipped |
| Profiling | Chrome DevTools remote debugging (`chrome://inspect`) on a real Android device |

---

## 15. Security & Privacy

- **HTTPS everywhere.** It's required for the camera, and it protects integrity.
- **Privacy by design:** process all frames in memory on the device, and never record or upload video.
- **Data minimisation:** store only `{timestamp, bpm, sqi, algorithmVersion}` locally.
- Give users a **"Delete all data"** button.
- **Content Security Policy (CSP)** headers; no inline scripts; no third-party trackers.
- **Permissions Policy:** allow `camera` for self only.
- **Dependency security:** `npm audit`, Dependabot/Renovate, and a lockfile committed.
- **Threat model** (lightweight, using STRIDE): consider malicious dependencies (supply chain), XSS, and data leakage through analytics.
- A clear **privacy notice** in the app explaining what is and isn't collected.
- If you add analytics, use privacy-friendly, cookie-less tools, opt-in, and never include biometric values.

---

## 16. Legal, Ethical & Regulatory Considerations

> [!CAUTION]
> Heart-rate apps can count as **medical devices** if they claim diagnostic or medical purposes (FDA in the US, EU MDR in Europe, and local health authorities elsewhere). Keep the app positioned as **wellness / educational / informational** unless you are prepared to go through regulatory approval.

- Show a prominent **disclaimer**: *"Not a medical device. Not intended to diagnose, treat or prevent any condition. Consult a healthcare professional."*
- Don't claim detection of arrhythmias, AFib, etc.
- **Data protection laws:** GDPR / KVKK / CCPA, depending on where users are. Health data is a *special category* under GDPR, which is another reason to keep it local.
- **Fairness:** PPG accuracy can drop on darker skin tones. Test for this and document it (see §13).
- **Open-source licensing:** choose a project license (MIT / Apache-2.0) and check the licenses of your dependencies.
- **Study ethics:** informed consent forms for validation participants.

---

## 17. UX / UI Design & Accessibility

### 17.1 Design Process
1. User flows → 2. Low-fidelity wireframes → 3. High-fidelity mock-ups (Figma) → 4. Usability test → 5. Iterate.

### 17.2 Key Screens
- **Onboarding / instructions:** an animation showing a finger gently covering the camera **and** flash.
- **Permission explanation:** shown before the browser prompt, saying why the camera is needed.
- **Measurement:** live waveform, progress ring/countdown, quality indicator, real-time hints ("Press lighter", "Hold still", "Cover the flash too").
- **Result:** BPM, confidence, timestamp, "Measure again", disclaimer.
- **History:** list or chart of past readings.
- **Error states:** no camera, permission denied, torch unsupported (with a fallback hint to use bright ambient light), unsupported browser.

### 17.3 Accessibility (WCAG 2.2 AA)
- Sufficient colour contrast; don't rely on colour alone for the quality indicator.
- Screen-reader labels (`aria-live` region announcing the result).
- Large touch targets (≥ 44×44 px).
- Haptic feedback (`navigator.vibrate`) when measurement starts and ends, where supported.
- Support reduced-motion preferences.
- Internationalisation (i18n) ready: externalise strings (e.g. English / Turkish).

---

## 18. CI/CD & DevOps

```mermaid
flowchart LR
    A["Push / PR"] --> B["Install (npm ci)"]
    B --> C["Lint + Format Check"]
    C --> D["Type Check (tsc)"]
    D --> E["Unit + Integration Tests (coverage gate)"]
    E --> F["Accuracy Regression on Datasets (MAE gate)"]
    F --> G["Build"]
    G --> H["E2E (Playwright, fake camera)"]
    H --> I["Lighthouse CI (perf/a11y budgets)"]
    I --> J{"Branch?"}
    J -- "PR" --> K["Deploy Preview URL"]
    J -- "main" --> L["Deploy Production"]
```

- **Quality gates:** lint clean, 0 type errors, coverage ≥ threshold, accuracy MAE ≤ threshold, Lighthouse ≥ 90.
- **Preview deployments** for every PR (Vercel) so you can test on a real phone over HTTPS straight away.
- **Automated dependency updates** (Dependabot / Renovate).
- **Release automation:** tag → changelog → production deploy.

> [!TIP]
> For local development on a phone, you need HTTPS. Use `vite --host` with a self-signed cert (`@vitejs/plugin-basic-ssl`), or a tunnel such as `ngrok` / `cloudflared`. You can also use USB remote debugging with port forwarding to `localhost`, which counts as a secure origin.

---

## 19. Deployment & Hosting

- **Static hosting** (no server needed): GitHub Pages, Netlify, Vercel or Cloudflare Pages.
- HTTPS with automatic certificates.
- Configure security headers (CSP, Permissions-Policy, HSTS) in the hosting config.
- **PWA:** manifest, icons, service worker for offline use and installability.
- **Environments:** `development` (local), `preview` (per PR), `production`.
- **Rollback plan:** keep previous builds and redeploy one on regression.

---

## 20. Monitoring, Logging & Error Handling

- **Error handling strategy:** typed error classes (`CameraPermissionError`, `TorchUnsupportedError`, `LowSignalQualityError`) mapped to user-friendly messages.
- **Graceful degradation:** if the torch isn't supported, continue with on-screen guidance to use a bright light source, and lower the confidence.
- **Resource cleanup:** always stop tracks and turn off the torch in `finally` blocks and on `pagehide` / `visibilitychange`.
- **Client logging:** a structured logger with levels; verbose logs only in debug mode.
- **Crash reporting (optional):** e.g. Sentry with PII scrubbing, opt-in, and **never** biometric data.
- **Anonymous diagnostics (opt-in):** device model, browser, achieved FPS, torch support. These help grow the compatibility matrix.

---

## 21. Documentation

| Document | Purpose |
|---|---|
| `README.md` | What, why, how to run, demo link, screenshots |
| `CONTRIBUTING.md` | Setup, coding standards, PR process |
| `docs/requirements.md` (SRS) | Full requirements spec (§3) |
| `docs/architecture.md` | Diagrams, components, data flow (§5) |
| `docs/adr/NNN-title.md` | Architecture Decision Records (context → decision → consequences) |
| `docs/algorithm.md` | Math, parameters, references for the DSP |
| `docs/validation-protocol.md` and `validation-report.md` | Accuracy evidence (§13) |
| `docs/device-matrix.md` | Tested devices and results |
| `docs/user-guide.md` | How to measure correctly |
| `CHANGELOG.md` | Version history |
| In-code TSDoc | API docs for `core/` (optionally generated with TypeDoc) |
| `PRIVACY.md` | Privacy policy |

---

## 22. Risk Management

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| R1 | Torch API not supported on some browsers (notably iOS Safari) | High | High | Week-1 spike; graceful fallback; document supported platforms; consider a native wrapper (Capacitor) later |
| R2 | Variable / low frame rate degrades accuracy | Medium | High | Timestamp-based resampling; reject if FPS < 15 |
| R3 | Auto-exposure / white balance introduces artefacts | Medium | Medium | Lock via constraints where possible; detrending; calibration period |
| R4 | Motion artefacts | High | Medium | SQI, motion detection, user guidance, reject bad windows |
| R5 | Lower accuracy on darker skin tones | Medium | High | Diverse validation set; adaptive thresholds; transparent reporting |
| R6 | Device overheating / battery drain | Low | Medium | Short sessions; auto-stop |
| R7 | Regulatory misclassification | Low | High | Wellness positioning, disclaimer |
| R8 | Scope creep (HRV, SpO₂, …) | Medium | Medium | Strict MVP scope; backlog for future work |
| R9 | Hard to test without a phone | High | Medium | `FrameSource` abstraction; recorded datasets; fake camera in E2E |
| R10 | Sensor saturation (clipping) | Medium | Medium | Monitor clip ratio; prompt to adjust finger; choose the channel adaptively |

Review the risk register at every iteration.

---

## 23. Project Plan & Milestones

```mermaid
flowchart LR
    M0["M0: Inception (Week 1)"] --> M1["M1: Technical Spike (Week 1-2)"]
    M1 --> M2["M2: Algorithm Prototype in Python (Week 2-3)"]
    M2 --> M3["M3: Core DSP in TS + Tests (Week 3-5)"]
    M3 --> M4["M4: Camera Integration + MVP UI (Week 5-7)"]
    M4 --> M5["M5: Validation Study (Week 7-8)"]
    M5 --> M6["M6: Polish, PWA, A11y, Docs (Week 8-9)"]
    M6 --> M7["M7: Release v1.0 (Week 10)"]
```

| Milestone | Deliverables |
|---|---|
| **M0 Inception** | Vision, scope, requirements, repo setup, CI skeleton, board |
| **M1 Spike** | Throw-away page: camera + torch + mean-red plot on 3+ phones; device matrix; go/no-go decision |
| **M2 Prototype** | Recorded raw signals (CSV) with reference HR; Python notebook pipeline; chosen parameters |
| **M3 Core DSP** | TS implementations of resample/detrend/filter/FFT/peaks/SQI with ≥ 90% coverage; golden tests vs. Python |
| **M4 MVP** | End-to-end working app: state machine, worker, live waveform, result screen |
| **M5 Validation** | Validation study, Bland–Altman report, parameter tuning |
| **M6 Polish** | PWA/offline, accessibility audit, i18n, error states, documentation |
| **M7 Release** | v1.0.0 tag, production deploy, demo, final report/presentation |

---

## 24. Definition of Done

A user story or feature is **Done** when:
- [ ] Code is written in TypeScript strict mode and passes lint and format checks.
- [ ] Unit tests are written; coverage threshold is met.
- [ ] Integration/E2E tests are updated if behaviour changed.
- [ ] The accuracy regression suite passes (no MAE regression).
- [ ] It has been tested manually on at least one real Android phone (and iOS if relevant).
- [ ] The code has been reviewed and the PR merged into `main` with green CI.
- [ ] Documentation is updated (README / ADR / algorithm doc / changelog).
- [ ] No new accessibility violations (axe / Lighthouse).
- [ ] No privacy regressions (no new network calls carrying user data).

---

## 25. Maintenance & Future Work

**Maintenance**
- Monthly dependency updates and security audits.
- Re-test the device matrix when major browser/OS versions come out.
- Track issues and user feedback through GitHub Issues.

**Future features (all achievable without ML)**
- **HRV** metrics (RMSSD, SDNN) from inter-beat intervals. This needs higher FPS and accurate peak timing.
- **Respiratory rate** from baseline/amplitude modulation of the PPG.
- **SpO₂ estimation** (ratio-of-ratios using red/blue channels). It needs calibration and is **highly regulated**, so treat it as experimental only.
- **Face-based rPPG** (front camera, green channel, CHROM/POS algorithms, which are classical and non-ML).
- A native wrapper (Capacitor) for full torch/exposure control on iOS.
- Export to Apple Health / Google Health Connect (via the native wrapper).

---

## 26. References

- **Gonzalez, R. C., & Woods, R. E. (2018). *Digital Image Processing* (4th ed.). Pearson.** Main reference (course textbook). Relevant chapters: 2 (fundamentals, sampling, interpolation), 3 (intensity transformations, histograms, smoothing filters), 4 (frequency domain filtering, DFT/FFT, Butterworth filters), 5 (noise models), 6 (colour image processing), 10 (segmentation, thresholding, Otsu).
- Allen, J. (2007). *Photoplethysmography and its application in clinical physiological measurement.* Physiological Measurement, 28(3).
- Jonathan, E., & Leahy, M. (2010). *Investigating a smartphone imaging unit for photoplethysmography.* Physiological Measurement, 31(11).
- Scully, C. G., et al. (2012). *Physiological parameter monitoring from optical recordings with a mobile phone.* IEEE Trans. Biomed. Eng., 59(1).
- Tarvainen, M. P., et al. (2002). *An advanced detrending method with application to HRV analysis.* IEEE Trans. Biomed. Eng. (smoothness-priors detrending).
- Elgendi, M. (2016). *Optimal Signal Quality Index for Photoplethysmogram Signals.* Bioengineering, 3(4).
- Bland, J. M., & Altman, D. G. (1986). *Statistical methods for assessing agreement between two methods of clinical measurement.* The Lancet.
- de Haan, G., & Jeanne, V. (2013). *Robust pulse rate from chrominance-based rPPG* (CHROM). IEEE TBME.
- Wang, W., et al. (2017). *Algorithmic principles of remote PPG* (POS). IEEE TBME.
- MDN Web Docs: `MediaDevices.getUserMedia()`, `MediaStreamTrack.applyConstraints()`, `HTMLVideoElement.requestVideoFrameCallback()`, Web Workers, Screen Wake Lock API.
- W3C: *MediaStream Image Capture* (torch, exposureMode, whiteBalanceMode constraints).
- WCAG 2.2: https://www.w3.org/TR/WCAG22/
- Conventional Commits: https://www.conventionalcommits.org/
- Semantic Versioning: https://semver.org/

---

*Living document: update it as decisions are made (record them as ADRs) and as spike and validation results come in.*
