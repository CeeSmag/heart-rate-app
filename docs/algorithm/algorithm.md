# Heart Rate DSP Algorithm Specification & Mathematical Rationale (v1.2.0)

> **Textbook basis:** R. C. Gonzalez & R. E. Woods, *Digital Image Processing*, 4th ed. (Pearson, 2018), cited as **G&W**.
> **Algorithm version:** `1.2.0` (matches `ALGORITHM_VERSION` in `src/core/config.ts` and `research/reference_dsp.py`).
> **Files:** techniques from the book are in `src/core/imageProcessing/`, one file each, with section and page. Our own methods are in `src/core/dsp/`. The [README](../../README.md#method) has the full table.
> **No machine learning:** every stage is deterministic classical image and signal processing.

---

## 1. End-to-End Signal Flow

```text
Video Frame (320×240, ~30 fps)
  └─▶ 1. Centre 50% ROI → 64×64 mean (R, G, B), std(R), clipRatio
        └─▶ 2. Finger Gate (debounced 15 frames)
              └─▶ 3. Ring Buffer (30 s, discard first 3 s calibration)
                    └─▶ 4. Sliding Window (10 s length, 1 s hop)
                          └─▶ 5. Linear Resampling → 30 Hz uniform grid
                                └─▶ 6. Sign Inversion & DC Normalization
                                      └─▶ 7. Centered Box Moving-Average Detrend (1.0 s)
                                            └─▶ 8. Frequency-Domain Butterworth BP (0.5–3.5 Hz, n = 2)
                                                  ├─▶ 9–10. Hann + 2048-pt FFT + Parabolic Interp + 2nd-Harmonic Guard
                                                  └─▶ 11. Time-Domain Peak Detection + Median IBI
                                                        └─▶ 12–13. Signal Quality Index (SQI) & Dual Fusion
                                                              └─▶ 14–15. Median Aggregation & Confidence
```

---

## 2. Step-by-Step Mathematical Definitions & G&W References

### Step 1 — ROI Reduction & Feature Extraction
- **G&W reference:** Ch. 2 (spatial sampling & interpolation, mean/std descriptors), Ch. 3 (histogram / clipping), Ch. 6 (RGB colour channels).
- **Method:** Crop the centre 50% of each video frame, downscale to $64 \times 64$ ($N = 4096$ pixels), and compute in one pass:
  $$\bar{R} = \frac{1}{N}\sum_{p=1}^N R_p, \quad \sigma_R = \sqrt{\frac{1}{N}\sum_{p=1}^N R_p^2 - \bar{R}^2}, \quad c_{\text{clip}} = \frac{1}{N}\sum_{p=1}^N \mathbf{1}[R_p \ge 250]$$
  along with $\bar{G}$ and $\bar{B}$.

### Step 2 — Finger Presence Gate
- **G&W reference:** Ch. 6 (RGB colour segmentation), Ch. 10 (thresholding).
- **Rule:**
  $$\text{present} \iff (\bar{R} \ge 100) \land \left(\frac{\bar{R}}{\max(\bar{G}, 1)} \ge 2.0\right) \land (\sigma_R \le 30) \land (c_{\text{clip}} \le 0.6)$$
  State transitions require **15 consecutive frames** (~0.5 s at 30 fps) to agree.

### Step 3–4 — Buffering, Calibration & Windowing
- Store `(t, r)` in fixed-capacity `RingBuffer` instances (30 s × 60 fps = 1800 samples).
- Discard the first `calibrationSec = 3 s` after finger contact to allow camera auto-exposure/auto-white-balance to settle.
- Every `hopSec = 1 s`, extract the most recent `windowSec = 10 s` window.

### Step 5 — Uniform Linear Resampling (`linearInterpolation.ts`)
- **G&W reference:** Ch. 2 (linear interpolation), Ch. 4 (sampling & aliasing).
- **Formulas:**
  $$\text{FPS} = \frac{N - 1}{(t_{N-1} - t_0)/1000}, \quad \Delta t_{\max} = \max_{1 \le i < N}(t_i - t_{i-1})$$
  Abort the window if $\text{FPS} < 15\text{ Hz}$ or $\Delta t_{\max} > 200\text{ ms}$.
  Otherwise interpolate linearly onto $t_k = t_0 + k \cdot \frac{1000}{f_s}$ with $f_s = 30\text{ Hz}$:
  $$x_{\text{out}}(t_k) = x_j + \frac{t_k - t_j}{t_{j+1} - t_j}(x_{j+1} - x_j), \quad t_j \le t_k \le t_{j+1}$$

### Step 6 — Sign Inversion & DC Normalization (`imageNegative.ts`)
- **G&W reference:** Ch. 3 (intensity transformations: image negative & scaling).
- **Formula:**
  $$x_{\text{norm}}[i] = -\frac{r[i] - \bar{r}}{\bar{r}}$$
  More arterial blood during systole absorbs more light (reducing transmitted red intensity); negating makes systolic peaks point upward and normalizing by $\bar{r}$ yields dimensionless AC/DC modulation independent of flashlight brightness.

### Step 7 — Moving-Average Detrending (`boxFilter.ts`, `unsharpMask.ts`)
- **G&W reference:** Ch. 3 (smoothing spatial filters, 1D box averaging kernel).
- **Formula:** With $h = \lfloor W / 2 \rfloor$ ($W = 30$ samples = 1.0 s at 30 Hz):
  $$x_{\text{det}}[i] = x_{\text{norm}}[i] - \frac{1}{\text{hi}(i) - \text{lo}(i) + 1}\sum_{m=\text{lo}(i)}^{\text{hi}(i)} x_{\text{norm}}[m]$$
  where $\text{lo}(i) = \max(0, i - h)$ and $\text{hi}(i) = \min(N - 1, i + h)$. Computed in $O(N)$ using prefix sums. Removes slow DC drift and respiratory baseline wander (~0.2–0.3 Hz).

### Step 8 — Frequency-Domain Butterworth Band-Pass Filter (`butterworthFilter.ts`, `padding.ts`, `frequencyDomainFilter.ts`)
- **G&W reference:** Ch. 4 (DFT, zero-padding to eliminate circular convolution wraparound, Butterworth lowpass and highpass transfer functions). Multiplying the two is our choice: the book builds a band-pass as 1 minus a band-reject filter (section 4.10).
- **Transfer functions** ($f_L = 0.5\text{ Hz} = 30\text{ BPM}$, $f_H = 3.5\text{ Hz} = 210\text{ BPM}$, order $n = 2$):
  $$H_{\text{LP}}(f) = \frac{1}{1 + \left(|f| / f_H\right)^{2n}}, \qquad H_{\text{HP}}(f) = \begin{cases} 0 & f = 0 \\ \dfrac{1}{1 + \left(f_L / |f|\right)^{2n}} & f \neq 0 \end{cases}$$
  $$H_{\text{BP}}(f) = H_{\text{HP}}(f) \cdot H_{\text{LP}}(f)$$
- **Application:**
  1. Mirror-reflect `padSec = 1 s` (30 samples) at both ends to suppress boundary transients.
  2. Zero-pad to `nfft = nextPow2(2 * L)` to eliminate circular wraparound error (G&W Ch. 4).
  3. Multiply $X(f) \cdot H_{\text{BP}}(f)$, take inverse FFT, and crop back to length $N$.
- **Properties:** Because $H_{\text{BP}}(f)$ is real and even, phase shift is **identically zero** across all frequencies. By the G&W convention, $H_{\text{LP}}(f_H) = H_{\text{HP}}(f_L) = 0.5$.

### Steps 9–10 — Power Spectrum, Parabolic Interpolation & Harmonic Check (`fastFourierTransform.ts`, `hannWindow.ts`, `powerSpectrum.ts`, `dominantFrequency.ts`)
- **G&W reference:** Ch. 4 (FFT, power spectrum, spectral leakage windowing). The parabolic interpolation and the harmonic check are our own methods.
- Multiply the filtered 10 s window by a symmetric **Hann window**:
  $$w[i] = \frac{1}{2}\left(1 - \cos\left(\frac{2\pi i}{N - 1}\right)\right)$$
- Zero-pad to `nfft = 2048` ($\Delta f = 30 / 2048 \approx 0.01465\text{ Hz} \approx 0.88\text{ BPM}$).
- Compute one-sided power spectrum $P[k] = \text{Re}(X[k])^2 + \text{Im}(X[k])^2$.
- Locate peak bin $k_{\max}$ within $[f_L, f_H]$ and refine via **parabolic interpolation**:
  $$\delta = \frac{1}{2}\cdot\frac{P[k_{\max}-1] - P[k_{\max}+1]}{P[k_{\max}-1] - 2P[k_{\max}] + P[k_{\max}+1]}, \quad f_{\text{peak}} = f[k_{\max}] + \delta\,\Delta f$$
- **2nd-harmonic guard:** A slow pulse has a strong echo at twice its rate, and steps 7 and 8 weaken the pulse much more than the echo. The guard therefore compares the powers from before these steps. With the known gain
  $$G(f) = H_{\text{BP}}(f) \cdot \left(1 - \frac{\sin(\pi f M / f_s)}{M \sin(\pi f / f_s)}\right), \quad M = 2h + 1$$
  (band-pass times moving-average detrending), the sub-harmonic is selected if $f_{\text{peak}}/2 \ge f_L$, there is a local maximum $k_{1/2}$ within one bin of it, and
  $$\frac{P[k_{1/2}]}{G(f[k_{1/2}])^2} \ge \frac{P[k_{\max}]}{G(f_{\text{peak}})^2}.$$
- $\text{BPM}_{\text{FFT}} = 60 \cdot f_{\text{peak}}$.

### Step 11 — Time-Domain Peak Detection (`peaks.ts`)
- **G&W reference:** only the median (Ch. 3/5), applied to inter-beat intervals. Finding the beats is our own method.
- Detect local maxima with:
  - minimum topological prominence $\ge 0.3 \cdot \sigma(x_{\text{filt}})$,
  - minimum separation $\ge \text{round}(0.28 \cdot f_s) = 8$ samples ($\approx 214\text{ BPM}$ max).
- Refine each peak to a sub-sample position with the same parabolic interpolation as step 9 (`refinePeaks`). At $f_s = 30$ Hz, one sample is about 16 BPM at 170 BPM, so v1.0.0's whole-sample intervals put the fused estimate up to ~4 BPM off at high HR.
- If at least `minPeaks = 4` peaks are found:
  $$\text{BPM}_{\text{peaks}} = \frac{60}{\text{median}(\Delta t_{\text{IBI}})}$$
  otherwise `null`.

### Steps 12–13 — Signal Quality Index & Estimate Fusion (`quality.ts`)
- **G&W reference:** none, this is our own method.
- **SQI formula:**
  $$\text{SQI} = \text{clamp}_{[0,1]}\!\Big(0.5\,S_{\text{spec}} + 0.3\,S_{\text{agree}} + 0.2\,(1 - M_{\text{pen}}) - P_{\text{clip}}\Big)$$
  where:
  - $S_{\text{spec}} = \dfrac{\sum_{|f - f_0| \le 0.15 \lor |f - 2f_0| \le 0.15} P(f)}{\sum_{f \in [0.5, 3.5]} P(f)}$ (2nd harmonic included only when $2f_0 \le 3.5\text{ Hz}$),
  - $S_{\text{agree}} = \max\!\left(0,\, 1 - \dfrac{|\text{BPM}_{\text{FFT}} - \text{BPM}_{\text{peaks}}|}{10}\right)$ (`0` if $\text{BPM}_{\text{peaks}}$ is `null`),
  - $M_{\text{pen}} = \min\!\left(1,\, \dfrac{\sigma(\Delta x_{\text{norm}})}{0.02}\right)$ (`motionPenalty`; triggers "Hold still" hint when $> 0.5$),
  - $P_{\text{clip}} = \max(0,\, \overline{c_{\text{clip}}} - 0.3)$.
- **Slow heart rates:** noise and breathing look like a slow pulse. Below 50 BPM the SQI is halved, which always rejects the window, unless $S_{\text{spec}} \ge 0.75$.
- **Window fusion:**
  $$\text{BPM}_{\text{win}} = \begin{cases} \frac{1}{2}(\text{BPM}_{\text{FFT}} + \text{BPM}_{\text{peaks}}) & \text{if } \text{BPM}_{\text{peaks}} \neq \text{null} \text{ and } |\text{BPM}_{\text{FFT}} - \text{BPM}_{\text{peaks}}| \le 8 \\ \text{BPM}_{\text{FFT}} & \text{otherwise} \end{cases}$$

### Steps 14–15 — Final Aggregation & Confidence
- Retain windows with $\text{SQI} \ge 0.5$.
- If fewer than `minAccepted = 5` windows pass, return `null` (prompt user to retry).
- Final reading: $\text{BPM}_{\text{final}} = \text{round}(\text{median}(\text{accepted}))$.
- Confidence tier:
  - `high`: $\overline{\text{SQI}} \ge 0.75$ and $\text{IQR}(\text{accepted}) \le 4\text{ BPM}$
  - `medium`: $\overline{\text{SQI}} \ge 0.60$
  - `low`: otherwise

---

## 3. Pilot Tuning Rationale (T2.6)

Grid search in [`research/notebooks/02_tune.ipynb`](../../research/notebooks/02_tune.ipynb) evaluated 81 combinations across `windowSec ∈ {8, 10, 12}`, `(lowHz, highHz) ∈ {(0.65, 3.5), (0.7, 3.5), (0.7, 3.8)}`, `detrendSec ∈ {0.8, 1.0, 1.5}`, and `sqi.accept ∈ {0.45, 0.50, 0.55}` on the 24-session synthetic pilot dataset (18 clean rest/post-exercise + 6 bad motion/saturated/low-FPS):

| Metric | Baseline `v1.0.0` (`defaultConfig`) | `v1.1.0` (sub-sample peaks) | Gate |
|---|---|---|---|
| Clean MAE | **0.28 BPM** | **0.00 BPM** | ≤ 5.0 BPM |
| Clean RMSE | **0.53 BPM** | **0.00 BPM** | — |
| Valid clean sessions | **18 / 18 (100%)** | **18 / 18 (100%)** | ≥ 85% |
| Bad sessions rejected | **6 / 6 (100%)** | **6 / 6 (100%)** | Rejected or `low` |

These results are for the 24 sessions of that time. With v1.2.0 and the two slow sessions added since, the MAE is still 0.00 BPM, with 20 of 20 clean sessions valid and 6 of 6 bad ones rejected. Errors are computed on the final BPM, which is rounded to a whole number, against synthetic recordings with whole-number reference rates. The grid search itself was run on v1.0.0.

For v1.1.0, keeping `windowSec = 10`, `bandpass = [0.7, 3.5] Hz`, `order = 2`, `detrendSec = 1.0`, and `sqi.accept = 0.5` balances spectral resolution (~0.1 Hz main-lobe width), physiological range (42–210 BPM), and responsiveness on a 20 s measurement. All parameters live in [`src/core/config.ts`](../../src/core/config.ts). Checking them with recordings of people is part of the open study (T11.5).

## 4. Slow Heart Rates (v1.2.0)

Up to v1.1.0 a heart rate of 40 BPM was shown as 80 BPM with high confidence. 40 BPM is below the old limit of the filter (42 BPM), so the pulse was removed and its echo remained. Three changes fix this:

| Change | v1.1.0 | v1.2.0 | Why |
|---|---|---|---|
| Lower limit of the band-pass | 0.7 Hz (42 BPM) | 0.5 Hz (30 BPM) | Slow pulses are inside the band |
| 2nd-harmonic guard | Half the power, after the filters | Equal power, corrected for the filters | Recognises the pulse behind a strong echo |
| Rates below 50 BPM | As all others | Only with $S_{\text{spec}} \ge 0.75$ | The wider band lets in more slow noise |

They were chosen with generated signals and the people with odd numbers in the public data, and checked with the others: see [public-data-results.md](./public-data-results.md). A longer detrending window (1.5 or 2 s) also helped slow rates, but made noisy recordings clearly worse. A lower limit alone left strong echoes wrong.

**Limit:** heart rates of 30 BPM and less are still shown doubled.
