# Heart Rate App

An image processing project: a web app that measures heart rate using only the phone's rear camera and flashlight.

You place a fingertip over the camera while the flash is on. With every heartbeat the amount of blood in the fingertip changes slightly, which changes how much light gets through it. This shows up as a small periodic change in the brightness of the red channel of the video frames. The app processes each frame, turns these changes into a signal and estimates the heart rate in beats per minute (BPM). This technique is called contact photoplethysmography (PPG).

Everything runs in the browser on the phone. No video or data is uploaded anywhere.

> **No machine learning is used.** The whole pipeline is built from classical image and signal processing methods (colour channel analysis, thresholding, smoothing, frequency domain filtering, Fourier transform), mainly following *Digital Image Processing* by Gonzalez & Woods.

> **Disclaimer:** Not a medical device. For educational purposes only.

## Method

Each video frame goes through the following steps:

| # | Step | What happens | Book topic |
| --- | --- | --- | --- |
| 1 | Frame capture | Rear camera at low resolution (320×240, ~30 fps), flash on | Image sensing and acquisition |
| 2 | ROI | The centre 50% of the frame is cropped and downscaled to 64×64 | Sampling, interpolation |
| 3 | Feature extraction | Mean of the R, G and B channels, standard deviation of R, ratio of saturated pixels (R ≥ 250) | Colour images, statistical descriptors, histograms |
| 4 | Finger detection | Rule-based thresholds on brightness, redness (R/G ratio) and uniformity | Thresholding / colour segmentation |

The per-frame mean red values over time form a 1D signal, which is then processed:

| # | Step | What happens | Book topic |
| --- | --- | --- | --- |
| 5 | Resampling | Frames don't arrive at a perfectly constant rate, so the signal is interpolated onto a uniform 30 Hz grid | Interpolation |
| 6 | Normalisation & detrending | Subtract the mean, then remove slow drift with a moving-average (box) filter | Smoothing filters |
| 7 | Band-pass filter | Butterworth band-pass, 0.7–3.5 Hz (42–210 BPM) | Frequency domain filtering |
| 8 | Heart rate | Dominant frequency from the FFT, cross-checked with peak detection in the time domain | Discrete Fourier transform / FFT |
| 9 | Signal quality | A quality score (spectral peak strength, agreement of the two estimates, motion, clipping). Bad readings are rejected and the user is asked to try again | Noise models |

All the parameters (thresholds, cut-off frequencies, window lengths) are in one config file so they can be tuned and tested. More detail is in [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md#5-algorithm-specification-v1).

## Project status

| Phase | Description | Status |
| --- | --- | --- |
| P0 | Repo, tooling, CI | 🟨 Repo ready (Vercel project link left) |
| P1 | Camera + flash test on real phones | 🟨 Spike & ADRs done (physical phone tests left) |
| P2 | Record data, Python reference version | 🟨 Python DSP, notebooks & synthetic pilot done (real recordings left) |
| P3 | Signal processing library (TypeScript) | ✅ Done (99% DSP coverage, golden & property tests passing) |
| P4 | Frame processing, finger detection | 🟨 Done on iPhone (two more phones left) |
| P5 | Full pipeline in a Web Worker | 🟨 Code done (phone performance check left) |
| P6 | Measurement state machine | ✅ Done |
| P7 | User interface | 🟨 Built (phone check left) |
| P8 | Saved results, history, export | ✅ Done |
| P9 | Offline use, security, languages, accessibility | 🟨 Built (phone checks left) |
| P10 | Test automation | ✅ Done |
| P11 | Accuracy validation | 🟨 Started (tested on public recordings, own recordings left) |
| P12 | Release v1.0 | ⬜ |

Detailed tasks are in [TASKS.md](./TASKS.md).

## Results

**The app itself has not been validated yet.** Its calculation was tested on public phone camera recordings: in whole measurements of 19 people it was off by 1.2 to 1.3 BPM on average, see [docs/public-data-results.md](./docs/public-data-results.md).

Next, the app will be compared against a fingertip pulse oximeter, measured at the same time. Planned metrics:

- Mean absolute error (MAE), target ≤ 5 BPM at rest
- RMSE and correlation with the reference
- Bland–Altman plot (agreement between the two methods)
- Failure rate (how often no valid result is produced)

## Running it

Needs Node 22.19 or newer.

```bash
npm install
npm run dev
```

The dev server runs on `https://localhost:5173` with a self-signed certificate.

**Testing on a phone:** connect the phone to the same Wi-Fi and open `https://<your-pc-ip>:5173` (find the IP with `ipconfig`). Accept the certificate warning. If it doesn't load, allow Node.js through the Windows firewall. HTTPS is required because browsers only allow camera access over a secure connection.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | dev server (https, reachable on the local network) |
| `npm run build` | typecheck + production build |
| `npm run lint` | eslint, including the layer import rules |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | vitest with coverage |
| `npm run test:e2e` | browser tests of a fresh build with a fake camera (uses `/usr/bin/chromium`, otherwise run `npx playwright install chromium` once) |
| `npm run accuracy` | error in BPM for every recording |
| `npm run accuracy:public` | error on public recordings, which have to be downloaded first ([datasets/README.md](./datasets/README.md)) |
| `npm run size` | download size of the last build, limit 200 kB |
| `npm run lighthouse` | Lighthouse scores of the last build, limit 90 |
| `npm run validation` | accuracy report of the recordings in `datasets/raw/`, needs the Python packages of `research/requirements.txt` in `research/.venv` |
| `npm run ci` | everything the `quality` job of CI runs. CI also runs `test:e2e` and `lighthouse` |

## Folder layout

```
src/core       pure image + signal processing code, no browser APIs (lint enforces this)
src/services   camera, flash, storage
src/workers    web worker that runs the signal processing
src/state      measurement state machine
src/ui         pages and components (Preact)
tests/         unit, integration, e2e, fixtures, accuracy
docs/adr       architecture decision records
research/      Python reference implementation + notebooks
```

## Documents

- [SOFTWARE_ENGINEERING_PLAN.md](./SOFTWARE_ENGINEERING_PLAN.md): requirements, architecture, testing and validation plan
- [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md): technical decisions and the algorithm specification
- [TASKS.md](./TASKS.md): task breakdown and progress
- [docs/progress-p0-p3.md](./docs/progress-p0-p3.md): detailed record of Phase 0–3 work, verification results, and remaining manual/hardware steps
- [docs/algorithm.md](./docs/algorithm.md): DSP formulas, parameters, and Gonzalez & Woods references
- [docs/validation-protocol.md](./docs/validation-protocol.md) & [docs/device-matrix.md](./docs/device-matrix.md): pilot data collection & device testing
- [docs/deployment.md](./docs/deployment.md) & `docs/adr/001–006`: Vercel deployment guide & Architecture Decision Records

## References

1. R. C. Gonzalez and R. E. Woods, *Digital Image Processing*, 4th ed. Pearson, 2018. (main reference for the project)
2. J. Allen, "Photoplethysmography and its application in clinical physiological measurement," *Physiological Measurement*, vol. 28, no. 3, 2007.
3. C. G. Scully et al., "Physiological parameter monitoring from optical recordings with a mobile phone," *IEEE Trans. Biomedical Engineering*, vol. 59, no. 1, 2012.

## Privacy

Pictures and results never leave the phone. See [PRIVACY.md](PRIVACY.md).

## License

MIT
