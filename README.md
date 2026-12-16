# Heart Rate App

An image processing project: a web app that measures heart rate using only the phone's rear camera and flashlight.

**Try it on your phone: https://heart-rate-app-flax.vercel.app**

<p>
<img src="./docs/screenshots/home.webp" width="240" alt="Home screen with a round Measure button">
<img src="./docs/screenshots/measuring.webp" width="240" alt="Measuring: 72 BPM over the camera picture, with the pulse wave below">
<img src="./docs/screenshots/result.webp" width="240" alt="Result: 72 BPM with high confidence">
</p>

Every technique is explained in the app with your own measurement:

<p>
<img src="./docs/screenshots/steps-picture.webp" width="240" alt="Region of interest, marked on a camera picture">
<img src="./docs/screenshots/steps-channels.webp" width="240" alt="The red, green and blue channels and the histogram">
<img src="./docs/screenshots/steps-filter.webp" width="240" alt="Butterworth filter on the spectrum, and the filtered signal">
</p>

*The screenshots show a generated finger video, not a person.*

You place a fingertip over the camera while the flash is on. With every heartbeat the amount of blood in the fingertip changes slightly, which changes how much light gets through it. This shows up as a small periodic change in the brightness of the red channel of the video frames. The app processes each frame, turns these changes into a signal and estimates the heart rate in beats per minute (BPM). This technique is called contact photoplethysmography (PPG).

Everything runs in the browser on the phone. No video or data is uploaded anywhere.

> **No machine learning is used.** The whole pipeline is built from classical image and signal processing methods (colour channel analysis, thresholding, smoothing, frequency domain filtering, Fourier transform), mainly following *Digital Image Processing* by Gonzalez & Woods.

> **Disclaimer:** Not a medical device. For educational purposes only.

## Method

The techniques are from the textbook R. C. Gonzalez & R. E. Woods, *Digital Image Processing*, 4th edition, global edition (Pearson, 2018). Sections and page numbers are from that edition. **The code is in [`src/core/imageProcessing/`](./src/core/imageProcessing/), in files named after the techniques.** In the app, *How it was calculated* shows every one of them with the user's own measurement.

On each video frame:

| # | Technique | What the app does with it | Section | Page | File |
| --- | --- | --- | --- | --- | --- |
| 1 | Image sensing and acquisition | Rear camera at low resolution (320×240, ~30 fps), flash on | 2.3 | 57 | [`CameraFrameSource.ts`](./src/services/frameSource/CameraFrameSource.ts) |
| 2 | Region of interest | The centre of the frame, half its width and height | 2.6 | 90 | [`regionOfInterest.ts`](./src/core/imageProcessing/regionOfInterest.ts) |
| 3 | Image interpolation (shrinking) | The region is resized to 64×64 pixels, by the browser | 2.4 | 77 | [`CameraFrameSource.ts`](./src/services/frameSource/CameraFrameSource.ts) |
| 4 | RGB color model | Red, green and blue are used separately | 6.2 | 407 | [`channelStatistics.ts`](./src/core/imageProcessing/channelStatistics.ts) |
| 5 | Histogram, mean and standard deviation | How bright and how even the red is, and the share of overexposed pixels (R ≥ 250) | 3.3 | 133, 150 | [`meanAndStandardDeviation.ts`](./src/core/imageProcessing/meanAndStandardDeviation.ts), [`channelStatistics.ts`](./src/core/imageProcessing/channelStatistics.ts) |
| 6 | Thresholding | Finger or no finger, from brightness, redness (R/G), overexposure and evenness | 10.3 | 743 | [`thresholding.ts`](./src/core/imageProcessing/thresholding.ts) |

The mean red values of all frames form a 1D signal. The same techniques work on it, in one dimension instead of two:

| # | Technique | What the app does with it | Section | Page | File |
| --- | --- | --- | --- | --- | --- |
| 7 | Linear interpolation | Frames do not arrive at a perfectly constant rate, so the signal is read at exactly 30 Hz | 2.4 | 77 | [`linearInterpolation.ts`](./src/core/imageProcessing/linearInterpolation.ts) |
| 8 | Image negative | Turns the signal upside down, so that heartbeats point up, and scales it by its mean | 3.2 | 122 | [`imageNegative.ts`](./src/core/imageProcessing/imageNegative.ts) |
| 9 | Box filter | Smooths the signal with a 1 s moving average | 3.5 | 165 | [`boxFilter.ts`](./src/core/imageProcessing/boxFilter.ts) |
| 10 | Unsharp mask | Signal minus smoothed signal, which removes slow drift | 3.6 | 182 | [`unsharpMask.ts`](./src/core/imageProcessing/unsharpMask.ts) |
| 11 | Mirror and zero padding | Prevents errors at the edges of the signal | 3.5, 4.6 | 171, 256 | [`padding.ts`](./src/core/imageProcessing/padding.ts) |
| 12 | Fast Fourier transform | Splits the signal into its frequencies | 4.11 | 303 | [`fastFourierTransform.ts`](./src/core/imageProcessing/fastFourierTransform.ts) |
| 13 | Butterworth filter | Highpass times lowpass keep 0.5–3.5 Hz (30–210 BPM) | 4.8, 4.9 | 278, 285 | [`butterworthFilter.ts`](./src/core/imageProcessing/butterworthFilter.ts) |
| 14 | Filtering in the frequency domain | Transform, multiply by the filter, transform back | 4.7 | 266 | [`frequencyDomainFilter.ts`](./src/core/imageProcessing/frequencyDomainFilter.ts) |
| 15 | Hann window | Reduces frequency leakage before the next transform | 4.6, 5.11 | 257, 382 | [`hannWindow.ts`](./src/core/imageProcessing/hannWindow.ts) |
| 16 | Power spectrum | Its strongest frequency is the heart rate | 4.6 | 249 | [`powerSpectrum.ts`](./src/core/imageProcessing/powerSpectrum.ts) |
| 17 | Median | The middle value of all 10 s windows is the result, so single wrong ones do not matter | 3.6, 5.3 | 174, 330 | [`median.ts`](./src/core/imageProcessing/median.ts) |

**Where the app differs from the book:** it thresholds whole pictures, not single pixels. Its band-pass is a highpass times a lowpass, where the book uses 1 minus a band-reject filter (section 4.10, page 297). It uses the unsharp mask itself, which the book adds back to the picture to sharpen it.

**Not from the book:** finding single heartbeats, the check for an echo at twice the heart rate, and the signal quality score that rejects bad readings. These are in [`src/core/dsp/`](./src/core/dsp/).

All the parameters (thresholds, cut-off frequencies, window lengths) are in one config file so they can be tuned and tested. More detail is in the [implementation plan](./docs/project/implementation-plan.md#5-algorithm-specification-v1).

## Project status

Version 1.0.0, see the [changelog](./CHANGELOG.md). What is left:

| Left | Why |
| --- | --- |
| Accuracy study with several people | Needs participants, and an approval if it is done for a course |
| Check on Android phones | Used on one real phone so far, an iPhone |
| Screen reader and axe check | Contrast, names, headings and Lighthouse (100) are checked |

Detailed tasks are in the [task list](./docs/project/tasks.md).

## Results

**The app has not been validated in a study of its own.** What is known so far:

| Test | Average error | Meaning |
| --- | --- | --- |
| Its calculation on public phone camera recordings, whole measurements of 19 people | 1.2 to 1.3 BPM | Good sign for the calculation, not a test of the app itself. [Details](./docs/algorithm/public-data-results.md) |
| The app against an upper arm blood pressure monitor, 3 measurements of 1 person at rest | 1.3 BPM | Works in principle, far too few for a conclusion |

The goal is an average error of 5 BPM or less at rest. How it would be tested properly is in the [validation protocol](./docs/study/validation-protocol.md).

**Known limits:**

- Parts of 10 seconds with a bad signal are not always rejected.
- Heart rates of 30 BPM and less are shown doubled.
- Hardly tested with dark skin, and not tested after exercise.

## Running it

Needs Node 22.19 or newer.

```bash
npm install
npm run dev
```

The dev server runs on `https://localhost:5173` with a self-signed certificate.

**Testing on a phone:** connect the phone to the same Wi-Fi and open `https://<your-pc-ip>:5173` (`npm run dev` prints the address next to *Network*). Accept the certificate warning. If it doesn't load, allow port 5173 in the firewall of the computer. Measurements made this way are saved on the computer, see [docs/privacy.md](./docs/privacy.md#development). HTTPS is required because browsers only allow camera access over a secure connection.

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
| `npm run ci` | the checks of the `quality` job on GitHub, except `npm audit`. GitHub also runs `test:e2e` and `lighthouse` |

## Folder layout

```
src/core        pure image + signal processing code, no browser APIs (lint enforces this)
src/services    camera, flash, storage
src/workers     web worker that runs the signal processing
src/state       measurement state machine
src/ui          pages and components (Preact)
public          icons
tests           unit, e2e, fixtures, accuracy
tools           development recorder, size check, server for the browser tests
research        Python reference implementation + notebooks
datasets        generated recordings for the tests, own ones stay out of Git
docs/project    engineering plan, implementation plan, tasks
docs/algorithm  formulas, optional techniques, results on public recordings
docs/study      how to test with people and on phones
docs/adr        architecture decision records
```

## Documents

- [Changelog](./CHANGELOG.md) & [how to contribute](./.github/CONTRIBUTING.md)
- [Engineering plan](./docs/project/engineering-plan.md): requirements and their status, architecture, testing, risks
- [Implementation plan](./docs/project/implementation-plan.md): technical decisions and the algorithm specification
- [Tasks](./docs/project/tasks.md): task breakdown and progress
- [Algorithm](./docs/algorithm/algorithm.md): DSP formulas, parameters, and Gonzalez & Woods references
- [Optional techniques](./docs/algorithm/optional-not-implemented.md): techniques from the book that were left out (Otsu's method, HSI color model)
- [Results on public recordings](./docs/algorithm/public-data-results.md): accuracy on public recordings
- [Study protocol](./docs/study/validation-protocol.md), [consent form](./docs/study/consent-form.md) & [tested phones](./docs/study/device-matrix.md): how to test the app with people and on phones
- [datasets/README.md](./datasets/README.md): the recordings and their format
- [Deployment](./docs/deployment.md) & `docs/adr/001–006`: Vercel deployment guide & Architecture Decision Records

## References

1. R. C. Gonzalez and R. E. Woods, *Digital Image Processing*, 4th ed. Pearson, 2018. (main reference for the project)
2. J. Allen, "Photoplethysmography and its application in clinical physiological measurement," *Physiological Measurement*, vol. 28, no. 3, 2007.
3. C. G. Scully et al., "Physiological parameter monitoring from optical recordings with a mobile phone," *IEEE Trans. Biomedical Engineering*, vol. 59, no. 2, 2012.

## Privacy

Pictures and results never leave the phone. See the [privacy page](./docs/privacy.md).

## License

MIT
