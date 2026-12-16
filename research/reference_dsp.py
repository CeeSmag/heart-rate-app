"""Reference Python DSP pipeline for contact smartphone PPG (Phase 2 — T2.5).

Follows IMPLEMENTATION_PLAN.md §5 and Gonzalez & Woods, Digital Image Processing (4th ed.).
Uses NumPy FFT-based frequency-domain Butterworth filtering (G&W Ch. 4) — NOT SciPy filtfilt —
so the TypeScript implementation in src/core/imageProcessing/ and src/core/dsp/ can match every intermediate stage within
tight numerical tolerances (golden tests).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Callable
import math
import numpy as np


ALGORITHM_VERSION = "1.2.0"


@dataclass(frozen=True)
class DspConfig:
    # Timing
    calibration_sec: float = 3.0
    measurement_sec: float = 20.0
    window_sec: float = 10.0
    hop_sec: float = 1.0
    buffer_sec: float = 30.0

    # Signal conditioning
    resample_hz: float = 30.0
    min_fps: float = 15.0
    max_gap_ms: float = 200.0
    detrend_sec: float = 1.0

    # Frequency-domain Butterworth bandpass (G&W Ch. 4)
    low_hz: float = 0.5
    high_hz: float = 3.5
    order: int = 2
    pad_sec: float = 1.0

    # Spectrum
    nfft: int = 2048
    harmonic_ratio: float = 1.0

    # Peak detection
    min_distance_sec: float = 0.28
    min_prominence_std: float = 0.3
    min_peaks: int = 4

    # Fusion & quality
    max_disagreement_bpm: float = 8.0
    w_spec: float = 0.5
    w_agree: float = 0.3
    w_motion: float = 0.2
    clip_free: float = 0.3
    sqi_accept: float = 0.5
    peak_band_hz: float = 0.15
    motion_ref: float = 0.02
    slow_bpm: float = 50.0
    slow_spectral_ratio: float = 0.75

    # Final aggregation
    min_accepted: int = 5
    high_sqi: float = 0.75
    high_iqr: float = 4.0
    medium_sqi: float = 0.6


DEFAULT_CONFIG = DspConfig()


def next_pow2(n: int) -> int:
    if n <= 1:
        return 1
    return 1 << (n - 1).bit_length()


def measure_timing(t_ms: np.ndarray) -> tuple[float, float, float]:
    """Return (fps, max_gap_ms, duration_sec) for monotonic timestamps in ms."""
    t = np.asarray(t_ms, dtype=np.float64)
    if t.size < 2:
        return 0.0, 0.0, 0.0
    diffs = np.diff(t)
    duration_sec = float(t[-1] - t[0]) / 1000.0
    if duration_sec <= 0.0:
        return 0.0, float(np.max(diffs)), 0.0
    fps = float(t.size - 1) / duration_sec
    max_gap_ms = float(np.max(diffs))
    return fps, max_gap_ms, duration_sec


def resample_uniform(
    t_ms: np.ndarray, x: np.ndarray, fs_hz: float
) -> tuple[np.ndarray, np.ndarray, float, float]:
    """Linearly interpolate (t_ms, x) onto a uniform grid at fs_hz (G&W Ch. 2)."""
    t = np.asarray(t_ms, dtype=np.float64)
    y = np.asarray(x, dtype=np.float64)
    if t.size < 2 or fs_hz <= 0:
        return np.array([], dtype=np.float64), np.array([], dtype=np.float64), 0.0, 0.0

    fps, max_gap_ms, _ = measure_timing(t)
    dt_ms = 1000.0 / fs_hz
    t0 = t[0]
    t_end = t[-1]
    count = int(math.floor((t_end - t0) / dt_ms)) + 1
    t_out = t0 + np.arange(count, dtype=np.float64) * dt_ms
    x_out = np.interp(t_out, t, y)
    return t_out, x_out, fps, max_gap_ms


def normalize_signal(r: np.ndarray) -> np.ndarray:
    """Invert and normalize: x = -(r - mean(r)) / mean(r) (G&W Ch. 3)."""
    arr = np.asarray(r, dtype=np.float64)
    if arr.size == 0:
        return np.array([], dtype=np.float64)
    mean_r = float(np.mean(arr))
    if abs(mean_r) < 1e-12:
        return np.zeros_like(arr)
    return -(arr - mean_r) / mean_r


def detrend_moving_average(x: np.ndarray, window_samples: int) -> np.ndarray:
    """Subtract a symmetric centered box moving average (G&W Ch. 3)."""
    arr = np.asarray(x, dtype=np.float64)
    n = arr.size
    if n == 0:
        return np.array([], dtype=np.float64)
    if window_samples <= 0:
        return arr.copy()
    half = window_samples // 2
    if half == 0:
        return np.zeros_like(arr)

    prefix = np.empty(n + 1, dtype=np.float64)
    prefix[0] = 0.0
    np.cumsum(arr, out=prefix[1:])

    out = np.empty(n, dtype=np.float64)
    for i in range(n):
        lo = 0 if i - half < 0 else i - half
        hi = n - 1 if i + half >= n else i + half
        avg = (prefix[hi + 1] - prefix[lo]) / float(hi - lo + 1)
        out[i] = arr[i] - avg
    return out


def detrend_gain(hz: float, window_samples: int, fs_hz: float) -> float:
    """Share of a sine of `hz` that is left after `detrend_moving_average`."""
    width = 2 * (window_samples // 2) + 1
    phase = math.pi * hz / fs_hz
    return 0.0 if phase == 0.0 else 1.0 - math.sin(width * phase) / (width * math.sin(phase))


def butterworth_lowpass_h(f: np.ndarray, high_hz: float, order: int) -> np.ndarray:
    """G&W Ch. 4 Butterworth lowpass transfer function: H_LP(f) = 1 / (1 + (|f|/f_H)^(2n))."""
    freq = np.abs(np.asarray(f, dtype=np.float64))
    return 1.0 / (1.0 + np.power(freq / high_hz, 2 * order))


def butterworth_highpass_h(f: np.ndarray, low_hz: float, order: int) -> np.ndarray:
    """G&W Ch. 4 Butterworth highpass transfer function: H_HP(f) = 1 / (1 + (f_L/|f|)^(2n)), H_HP(0) = 0."""
    freq = np.abs(np.asarray(f, dtype=np.float64))
    out = np.zeros_like(freq, dtype=np.float64)
    nonzero = freq > 0.0
    out[nonzero] = 1.0 / (1.0 + np.power(low_hz / freq[nonzero], 2 * order))
    return out


def butterworth_bandpass_h(
    f: np.ndarray, low_hz: float, high_hz: float, order: int
) -> np.ndarray:
    """G&W Ch. 4 Butterworth bandpass transfer function: H_BP(f) = H_HP(f) * H_LP(f)."""
    return butterworth_highpass_h(f, low_hz, order) * butterworth_lowpass_h(
        f, high_hz, order
    )


def apply_frequency_filter(
    x: np.ndarray,
    fs_hz: float,
    h_fn,
    pad_samples: int,
) -> np.ndarray:
    """Apply real symmetric frequency-domain filter via reflection pad -> zero pad -> FFT -> H -> IFFT -> crop."""
    arr = np.asarray(x, dtype=np.float64)
    n = arr.size
    if n == 0:
        return np.array([], dtype=np.float64)

    pad = min(max(0, int(pad_samples)), max(0, n - 1))
    if pad > 0:
        padded = np.pad(arr, pad_width=pad, mode="reflect")
    else:
        padded = arr.copy()

    padded_len = padded.size
    nfft = next_pow2(2 * padded_len)
    buf = np.zeros(nfft, dtype=np.float64)
    buf[:padded_len] = padded

    spectrum = np.fft.fft(buf)
    freqs = np.fft.fftfreq(nfft, d=1.0 / fs_hz)
    h = np.asarray(h_fn(freqs), dtype=np.float64)
    filtered_full = np.fft.ifft(spectrum * h).real
    return filtered_full[pad : pad + n].copy()


def hann_window(n: int) -> np.ndarray:
    """Symmetric Hann window matching np.hanning(n)."""
    if n <= 0:
        return np.array([], dtype=np.float64)
    if n == 1:
        return np.array([1.0], dtype=np.float64)
    idx = np.arange(n, dtype=np.float64)
    return 0.5 * (1.0 - np.cos((2.0 * np.pi * idx) / float(n - 1)))


def power_spectrum(
    x: np.ndarray, fs_hz: float, nfft: int
) -> tuple[np.ndarray, np.ndarray]:
    """Apply Hann window, zero-pad to nfft, return one-sided (f, |X|^2)."""
    arr = np.asarray(x, dtype=np.float64)
    if arr.size == 0:
        return np.array([], dtype=np.float64), np.array([], dtype=np.float64)
    w = hann_window(arr.size)
    windowed = arr * w
    buf = np.zeros(nfft, dtype=np.float64)
    copy_len = min(windowed.size, nfft)
    buf[:copy_len] = windowed[:copy_len]
    spec = np.fft.fft(buf)
    half = nfft // 2 + 1
    f = (np.arange(half, dtype=np.float64) * fs_hz) / float(nfft)
    p = (spec[:half].real ** 2) + (spec[:half].imag ** 2)
    return f, p


def _parabolic_interp(f: np.ndarray, p: np.ndarray, k: int) -> float:
    if k <= 0 or k >= p.size - 1:
        return float(f[k])
    alpha = float(p[k - 1])
    beta = float(p[k])
    gamma = float(p[k + 1])
    denom = alpha - 2.0 * beta + gamma
    if abs(denom) <= 1e-18:
        return float(f[k])
    delta = 0.5 * (alpha - gamma) / denom
    delta = max(-0.5, min(0.5, delta))
    df = float(f[1] - f[0])
    return float(f[k]) + delta * df


def dominant_frequency(
    f: np.ndarray,
    p: np.ndarray,
    min_hz: float,
    max_hz: float,
    harmonic_ratio: float = 0.5,
    gain: Callable[[float], float] = lambda hz: 1.0,
) -> tuple[float, float]:
    """Find dominant frequency in [min_hz, max_hz] with parabolic interpolation & sub-harmonic check.

    `gain` is the amplitude that the filters before left at a frequency. The check compares the
    powers from before the filters, because slow pulses lose most of theirs.
    """
    mask = (f >= min_hz) & (f <= max_hz)
    indices = np.flatnonzero(mask)
    if indices.size == 0:
        return 0.0, 0.0

    k_max = int(indices[int(np.argmax(p[indices]))])
    peak_power = float(p[k_max])
    if peak_power <= 0.0:
        return float(f[k_max]), 0.0

    hz = _parabolic_interp(f, p, k_max)

    # Sub-harmonic (2nd harmonic lock) guard
    half_target = hz / 2.0
    if half_target >= min_hz and f.size > 1:
        df = float(f[1] - f[0])
        k_half_center = int(round(half_target / df))
        lo = max(int(indices[0]), k_half_center - 1)
        hi = min(int(indices[-1]), k_half_center + 1)
        if lo <= hi:
            local_slice = p[lo : hi + 1]
            k_half = lo + int(np.argmax(local_slice))
            half_power = float(p[k_half])
            is_peak = half_power >= p[k_half - 1] and half_power >= p[k_half + 1]
            before = half_power * gain(hz) ** 2
            if is_peak and before >= harmonic_ratio * peak_power * gain(float(f[k_half])) ** 2:
                half_hz = _parabolic_interp(f, p, k_half)
                return half_hz, half_power

    return hz, peak_power


def find_peaks(
    x: np.ndarray, min_distance: int, min_prominence: float
) -> np.ndarray:
    """Detect local maxima with prominence filtering and greedy min-distance suppression."""
    arr = np.asarray(x, dtype=np.float64)
    n = arr.size
    if n < 3:
        return np.array([], dtype=np.int32)

    # Find local maxima (handling flat plateaus by taking midpoint)
    candidates: list[int] = []
    i = 1
    while i < n - 1:
        if arr[i] > arr[i - 1]:
            if arr[i] > arr[i + 1]:
                candidates.append(i)
                i += 1
            elif arr[i] == arr[i + 1]:
                start = i
                while i < n - 1 and arr[i] == arr[i + 1]:
                    i += 1
                if i < n - 1 and arr[i] > arr[i + 1]:
                    candidates.append((start + i) // 2)
                i += 1
            else:
                i += 1
        else:
            i += 1

    # Filter by topological prominence
    prominent: list[int] = []
    for idx in candidates:
        peak_val = float(arr[idx])
        left_min = peak_val
        j = idx - 1
        while j >= 0:
            v = float(arr[j])
            if v < left_min:
                left_min = v
            if v > peak_val:
                break
            j -= 1

        right_min = peak_val
        j = idx + 1
        while j < n:
            v = float(arr[j])
            if v < right_min:
                right_min = v
            if v > peak_val:
                break
            j += 1

        prom = peak_val - max(left_min, right_min)
        if prom >= min_prominence:
            prominent.append(idx)

    if not prominent:
        return np.array([], dtype=np.int32)

    # Greedy min_distance selection ordered by descending amplitude
    ordered = sorted(prominent, key=lambda idx: (-float(arr[idx]), idx))
    kept: list[int] = []
    min_dist = max(1, int(min_distance))
    for idx in ordered:
        if all(abs(idx - k) >= min_dist for k in kept):
            kept.append(idx)
    kept.sort()
    return np.asarray(kept, dtype=np.int32)


def refine_peaks(x: np.ndarray, peak_idx: np.ndarray) -> np.ndarray:
    """Refine integer peak indices to sub-sample positions with parabolic interpolation.

    At 30 Hz one sample is about 16 BPM at 170 BPM, so whole-sample intervals bias the HR.
    """
    arr = np.asarray(x, dtype=np.float64)
    pos = np.asarray(peak_idx, dtype=np.float64).copy()
    for i, k in enumerate(np.asarray(peak_idx, dtype=np.int32)):
        if k <= 0 or k >= arr.size - 1:
            continue
        alpha = float(arr[k - 1])
        beta = float(arr[k])
        gamma = float(arr[k + 1])
        denom = alpha - 2.0 * beta + gamma
        if abs(denom) <= 1e-18:
            continue
        delta = 0.5 * (alpha - gamma) / denom
        pos[i] += max(-0.5, min(0.5, delta))
    return pos


def hr_from_peaks(
    peak_pos: np.ndarray, fs_hz: float, min_peaks: int = 4
) -> float | None:
    """Compute BPM from median inter-beat interval of (sub-sample) peak positions."""
    pos = np.asarray(peak_pos, dtype=np.float64)
    if pos.size < min_peaks or fs_hz <= 0:
        return None
    ibis_sec = np.diff(pos) / fs_hz
    med_ibi = float(np.median(ibis_sec))
    if not math.isfinite(med_ibi) or med_ibi <= 0.0:
        return None
    return 60.0 / med_ibi


def compute_quality(
    f: np.ndarray,
    p: np.ndarray,
    dominant_hz: float,
    bpm_fft: float,
    bpm_peaks: float | None,
    raw_normalized: np.ndarray,
    mean_clip_ratio: float,
    cfg: DspConfig = DEFAULT_CONFIG,
) -> dict[str, float]:
    """Compute Signal Quality Index and its individual components (§5.2)."""
    in_band = (f >= cfg.low_hz) & (f <= cfg.high_hz)
    total_power = float(np.sum(p[in_band]))
    if total_power > 0.0 and dominant_hz > 0.0:
        near_fund = np.abs(f - dominant_hz) <= cfg.peak_band_hz
        harm2 = 2.0 * dominant_hz
        if harm2 <= cfg.high_hz:
            near_harm = np.abs(f - harm2) <= cfg.peak_band_hz
            signal_mask = in_band & (near_fund | near_harm)
        else:
            signal_mask = in_band & near_fund
        spectral_ratio = min(1.0, max(0.0, float(np.sum(p[signal_mask])) / total_power))
    else:
        spectral_ratio = 0.0

    if bpm_peaks is None:
        method_agreement = 0.0
    else:
        method_agreement = max(0.0, 1.0 - abs(bpm_fft - bpm_peaks) / 10.0)

    if raw_normalized.size >= 2:
        diff_std = float(np.std(np.diff(raw_normalized), ddof=0))
        motion_penalty = min(1.0, diff_std / cfg.motion_ref)
    else:
        motion_penalty = 1.0
    s_motion = 1.0 - motion_penalty

    clip_penalty = max(0.0, float(mean_clip_ratio) - cfg.clip_free)

    raw_sqi = (
        cfg.w_spec * spectral_ratio
        + cfg.w_agree * method_agreement
        + cfg.w_motion * s_motion
        - clip_penalty
    )
    sqi = min(1.0, max(0.0, raw_sqi))
    # Noise and breathing look like a slow pulse, so that one has to be very clear.
    if bpm_fft < cfg.slow_bpm and spectral_ratio < cfg.slow_spectral_ratio:
        sqi *= 0.5

    return {
        "sqi": sqi,
        "spectralRatio": spectral_ratio,
        "methodAgreement": method_agreement,
        "clipPenalty": clip_penalty,
        "motionPenalty": motion_penalty,
    }


def conditioning_gain(hz: float, cfg: DspConfig = DEFAULT_CONFIG) -> float:
    """Amplitude that detrending and band-pass leave at a frequency."""
    h = butterworth_bandpass_h(np.array([hz]), cfg.low_hz, cfg.high_hz, cfg.order)[0]
    return float(h) * detrend_gain(hz, int(round(cfg.detrend_sec * cfg.resample_hz)), cfg.resample_hz)


def analyze_window(
    t_ms: np.ndarray,
    r: np.ndarray,
    clip_ratio: np.ndarray,
    cfg: DspConfig = DEFAULT_CONFIG,
) -> dict[str, Any] | None:
    """Run full single-window DSP (§5.1 steps 5–13). Returns None if window aborted."""
    t_u, r_u, fps, max_gap_ms = resample_uniform(t_ms, r, cfg.resample_hz)
    if t_u.size < 16 or fps < cfg.min_fps or max_gap_ms > cfg.max_gap_ms:
        return None

    norm = normalize_signal(r_u)
    detrend_win = int(round(cfg.detrend_sec * cfg.resample_hz))
    detrended = detrend_moving_average(norm, detrend_win)

    pad_samples = int(round(cfg.pad_sec * cfg.resample_hz))
    filtered = apply_frequency_filter(
        detrended,
        cfg.resample_hz,
        lambda freq: butterworth_bandpass_h(freq, cfg.low_hz, cfg.high_hz, cfg.order),
        pad_samples,
    )

    f, p = power_spectrum(filtered, cfg.resample_hz, cfg.nfft)
    dom_hz, dom_power = dominant_frequency(
        f, p, cfg.low_hz, cfg.high_hz, cfg.harmonic_ratio, lambda hz: conditioning_gain(hz, cfg)
    )
    bpm_fft = 60.0 * dom_hz

    min_dist = int(round(cfg.min_distance_sec * cfg.resample_hz))
    min_prom = cfg.min_prominence_std * float(np.std(filtered, ddof=0))
    peaks = find_peaks(filtered, min_dist, min_prom)
    bpm_peaks = hr_from_peaks(refine_peaks(filtered, peaks), cfg.resample_hz, cfg.min_peaks)

    mean_clip = float(np.mean(clip_ratio)) if clip_ratio.size > 0 else 0.0
    quality = compute_quality(
        f=f,
        p=p,
        dominant_hz=dom_hz,
        bpm_fft=bpm_fft,
        bpm_peaks=bpm_peaks,
        raw_normalized=norm,
        mean_clip_ratio=mean_clip,
        cfg=cfg,
    )

    if bpm_peaks is None or abs(bpm_fft - bpm_peaks) > cfg.max_disagreement_bpm:
        bpm = bpm_fft
    else:
        bpm = 0.5 * (bpm_fft + bpm_peaks)

    return {
        "bpm": bpm,
        "bpmFft": bpm_fft,
        "bpmPeaks": bpm_peaks,
        "dominantHz": dom_hz,
        "dominantPower": dom_power,
        "quality": quality,
        "fps": fps,
        "maxGapMs": max_gap_ms,
        "windowEndT": float(t_ms[-1]),
        "intermediates": {
            "tUniform": t_u,
            "rUniform": r_u,
            "normalized": norm,
            "detrended": detrended,
            "filtered": filtered,
            "peaks": peaks,
        },
    }


def analyze_recording(
    t_ms: np.ndarray,
    r: np.ndarray,
    clip_ratio: np.ndarray,
    cfg: DspConfig = DEFAULT_CONFIG,
) -> dict[str, Any] | None:
    """Run sliding-window analysis over a full recording CSV (§5.1 steps 4–15)."""
    t = np.asarray(t_ms, dtype=np.float64)
    red = np.asarray(r, dtype=np.float64)
    clip = np.asarray(clip_ratio, dtype=np.float64)
    if t.size < 2:
        return None

    t0 = float(t[0])
    t_start = t0 + cfg.calibration_sec * 1000.0
    win_ms = cfg.window_sec * 1000.0
    hop_ms = cfg.hop_sec * 1000.0

    # Discard calibration period
    valid_mask = t >= t_start
    t_v = t[valid_mask]
    r_v = red[valid_mask]
    c_v = clip[valid_mask]
    if t_v.size < 2:
        return None

    estimates: list[dict[str, Any]] = []
    first_end = float(t_v[0]) + win_ms
    last_t = float(t_v[-1])
    win_end = first_end
    while win_end <= last_t + 1e-6:
        win_start = win_end - win_ms
        idx = (t_v >= win_start) & (t_v <= win_end)
        if np.count_nonzero(idx) >= 16:
            est = analyze_window(t_v[idx], r_v[idx], c_v[idx], cfg)
            if est is not None:
                estimates.append(est)
        win_end += hop_ms

    accepted = [e for e in estimates if e["quality"]["sqi"] >= cfg.sqi_accept]
    if len(accepted) < cfg.min_accepted:
        return None

    bpms = np.asarray([e["bpm"] for e in accepted], dtype=np.float64)
    sqis = np.asarray([e["quality"]["sqi"] for e in accepted], dtype=np.float64)
    final_bpm = float(round(float(np.median(bpms))))
    sqi_mean = float(np.mean(sqis))
    iqr_val = float(np.percentile(bpms, 75) - np.percentile(bpms, 25))

    if sqi_mean >= cfg.high_sqi and iqr_val <= cfg.high_iqr:
        confidence = "high"
    elif sqi_mean >= cfg.medium_sqi:
        confidence = "medium"
    else:
        confidence = "low"

    fps_mean, _, duration_sec = measure_timing(t)
    return {
        "bpm": final_bpm,
        "confidence": confidence,
        "sqiMean": sqi_mean,
        "iqr": iqr_val,
        "durationSec": duration_sec,
        "fpsMean": fps_mean,
        "acceptedCount": len(accepted),
        "totalWindows": len(estimates),
        "estimates": estimates,
        "algorithmVersion": ALGORITHM_VERSION,
    }
