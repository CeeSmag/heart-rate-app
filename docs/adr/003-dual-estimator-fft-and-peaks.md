# ADR-003: Dual Heart Rate Estimator (FFT Primary + Time-Domain Peak Cross-Check)

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

Contact smartphone PPG signals suffer from motion artefacts, baseline drift, respiratory modulation, and pronounced dicrotic notches or strong 2nd harmonics. Relying solely on time-domain peak detection is fragile under noise or double-peaked beats, whereas relying solely on an FFT peak can occasionally lock onto the 2nd harmonic or fail to flag an aperiodic noisy window.

## Decision

Use a **frequency-domain estimator (Hann-windowed, zero-padded 2048-point FFT power spectrum with parabolic peak interpolation and 2nd-harmonic sub-harmonic check)** as the primary BPM estimator, and cross-check it against a **time-domain peak detector (`findPeaks` + median inter-beat interval)**.

- Compute agreement between the two methods as a key component of the Signal Quality Index (`S_agree`, weight 0.30).
- When the two estimates agree within 8 BPM, fuse them via their average; otherwise fall back to `bpmFft` and penalize SQI accordingly.
- Aggregate accepted sliding-window estimates (`SQI ≥ 0.5`, at least 5 windows) with the **median** for outlier rejection.

## Consequences

- **Positive:** Robust against isolated artefacts and dicrotic notches; strong self-check via method agreement improves bad-session rejection.
- **Negative:** Slightly higher per-window computation than a single estimator, though still well under 2 ms in a Web Worker.
