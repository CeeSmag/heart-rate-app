# ADR-006: Textbook Basis (Gonzalez & Woods) & Frequency-Domain Filtering

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

This project is an educational classical image and signal processing project using **no machine learning**. Standard PPG pipelines often use IIR biquad / `scipy.signal.butter` + `filtfilt` time-domain filters. However, the course textbook — R. C. Gonzalez & R. E. Woods, *Digital Image Processing*, 4th ed. (Pearson, 2018) — defines Butterworth filters directly in the frequency domain via their transfer function $H(u)$ (Chapter 4).

## Decision

Trace every image and signal processing step directly to **Gonzalez & Woods (4th ed.)** and implement the band-pass filter in the **frequency domain** (G&W Ch. 4):

- **Lowpass Butterworth (order $n$):**
  $$H_{\text{LP}}(f) = \frac{1}{1 + (|f| / f_H)^{2n}}$$
- **Highpass Butterworth (order $n$):**
  $$H_{\text{HP}}(f) = \begin{cases} 0 & f = 0 \\ \dfrac{1}{1 + (f_L / |f|)^{2n}} & f \neq 0 \end{cases}$$
- **Band-pass transfer function:**
  $$H_{\text{BP}}(f) = H_{\text{HP}}(f) \cdot H_{\text{LP}}(f)$$
- **Application:** Reflection-pad the window by 1 s on each side, zero-pad to a power-of-two `nfft` (eliminating circular convolution wraparound error per G&W Ch. 4), compute forward FFT, multiply spectrum by real symmetric $H_{\text{BP}}(f)$, compute inverse FFT, and crop back to the original window length.

Both the Python reference implementation (`research/reference_dsp.py`) and the TypeScript library (`src/core/imageProcessing/`) implement this exact FFT-based transfer function (not SciPy `filtfilt`).

## Consequences

- **Positive:** Exact traceability to G&W Ch. 4; **zero phase distortion** by construction because $H_{\text{BP}}(f)$ is real and even; reuses the in-house radix-2 FFT module already required for HR spectral estimation; identical math in Python and TypeScript enables tight (`< 1e-6`) golden-vector parity.
- **Note on cut-off magnitude:** Under the G&W definition, $|H_{\text{LP}}(f_H)| = 0.5$ (not $1/\sqrt{2} \approx -3\text{ dB}$ as in analog/SciPy IIR definitions), which is explicitly verified in unit tests.
- **Note on the band-pass (added 2026-12-16):** the product of highpass and lowpass is our choice. The book builds a band-pass as 1 minus a band-reject filter (section 4.10, p. 297). Finding beats, the harmonic check and the quality index are not from the book either.
- **Negative:** Frequency-domain filtering operates on finite windows rather than sample-by-sample streaming, which is completely acceptable because the pipeline analyzes 10 s sliding windows every 1 s.
