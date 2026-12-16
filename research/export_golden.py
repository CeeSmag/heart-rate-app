"""Export golden input/intermediate/output test vectors from reference_dsp.py (T2.8).

Writes JSON fixtures to tests/fixtures/golden/ so TypeScript unit & golden tests (T3.8, T3.13)
can verify numerical parity against NumPy and the Python reference implementation.
"""

from __future__ import annotations

from pathlib import Path
import json
import numpy as np
import pandas as pd

from reference_dsp import (
    ALGORITHM_VERSION,
    DEFAULT_CONFIG,
    analyze_window,
    apply_frequency_filter,
    butterworth_bandpass_h,
    butterworth_highpass_h,
    butterworth_lowpass_h,
    conditioning_gain,
    dominant_frequency,
    power_spectrum,
)


ROOT = Path(__file__).resolve().parent.parent
DATASETS_DIR = ROOT / "datasets"
GOLDEN_DIR = ROOT / "tests" / "fixtures" / "golden"


def export_fft_vectors() -> None:
    rng = np.random.default_rng(42)
    cases = []

    # Case 1: small exact power-of-2 signal
    x1 = np.array([1.0, -0.5, 0.25, 0.75, -1.25, 0.5, 0.1, -0.3], dtype=np.float64)
    c1 = np.fft.fft(x1, n=8)
    cases.append(
        {
            "name": "small_8",
            "x": x1.tolist(),
            "nfft": 8,
            "re": c1.real.tolist(),
            "im": c1.imag.tolist(),
        }
    )

    # Case 2: multi-sine zero-padded to 256
    t2 = np.arange(120, dtype=np.float64) / 30.0
    x2 = 0.8 * np.sin(2.0 * np.pi * 1.2 * t2 + 0.3) + 0.3 * np.cos(2.0 * np.pi * 2.4 * t2)
    c2 = np.fft.fft(x2, n=256)
    cases.append(
        {
            "name": "multisine_120_to_256",
            "x": x2.tolist(),
            "nfft": 256,
            "re": c2.real.tolist(),
            "im": c2.imag.tolist(),
        }
    )

    # Case 3: random vector zero-padded to 512
    x3 = rng.normal(0.0, 1.0, size=300)
    c3 = np.fft.fft(x3, n=512)
    cases.append(
        {
            "name": "gaussian_300_to_512",
            "x": x3.tolist(),
            "nfft": 512,
            "re": c3.real.tolist(),
            "im": c3.imag.tolist(),
        }
    )

    out = {"algorithmVersion": ALGORITHM_VERSION, "cases": cases}
    (GOLDEN_DIR / "fft_vectors.json").write_text(json.dumps(out, indent=2) + "\n", encoding="utf-8")


def export_butterworth_vectors() -> None:
    freqs = np.array(
        [-5.0, -3.5, -1.2, -0.7, -0.1, 0.0, 0.1, 0.7, 1.2, 2.0, 3.5, 5.0, 10.0],
        dtype=np.float64,
    )
    low_hz = DEFAULT_CONFIG.low_hz
    high_hz = DEFAULT_CONFIG.high_hz
    order = DEFAULT_CONFIG.order

    out = {
        "algorithmVersion": ALGORITHM_VERSION,
        "lowHz": low_hz,
        "highHz": high_hz,
        "order": order,
        "freqs": freqs.tolist(),
        "hLp": butterworth_lowpass_h(freqs, high_hz, order).tolist(),
        "hHp": butterworth_highpass_h(freqs, low_hz, order).tolist(),
        "hBp": butterworth_bandpass_h(freqs, low_hz, high_hz, order).tolist(),
    }

    # Pure passband sine zero-phase check
    fs = 30.0
    t = np.arange(300, dtype=np.float64) / fs
    sine = np.sin(2.0 * np.pi * 1.2 * t)
    filtered_sine = apply_frequency_filter(
        sine,
        fs,
        lambda f: butterworth_bandpass_h(f, low_hz, high_hz, order),
        pad_samples=30,
    )
    out["sineTest"] = {
        "fsHz": fs,
        "freqHz": 1.2,
        "padSamples": 30,
        "input": sine.tolist(),
        "output": filtered_sine.tolist(),
    }

    (GOLDEN_DIR / "butterworth_vectors.json").write_text(
        json.dumps(out, indent=2) + "\n", encoding="utf-8"
    )


def export_pipeline_stages() -> None:
    index_df = pd.read_csv(DATASETS_DIR / "index.csv")
    selected_files = [
        "synthetic/syn_03_rest_64bpm.csv",
        "synthetic/syn_05_rest_72bpm.csv",
        "synthetic/syn_16_exercise_136bpm.csv",
        "synthetic/syn_19_bad_motion_72bpm.csv",
        "synthetic/syn_21_bad_saturated_70bpm.csv",
        "synthetic/syn_25_rest_40bpm.csv",
    ]

    windows = []
    for rel_file in selected_files:
        row = index_df.loc[index_df["file"] == rel_file].iloc[0]
        df = pd.read_csv(DATASETS_DIR / rel_file)
        # Take a 10 s window from t = 5 s to t = 15 s (post-calibration)
        sub = df[(df["t"] >= 5000.0) & (df["t"] <= 15000.0)]
        t_ms = sub["t"].to_numpy(dtype=np.float64)
        r = sub["r"].to_numpy(dtype=np.float64)
        clip = sub["clipRatio"].to_numpy(dtype=np.float64)

        res = analyze_window(t_ms, r, clip, DEFAULT_CONFIG)
        assert res is not None, f"Window unexpectedly aborted for {rel_file}"
        inter = res["intermediates"]
        f_spec, p_spec = power_spectrum(
            inter["filtered"], DEFAULT_CONFIG.resample_hz, DEFAULT_CONFIG.nfft
        )
        dom_hz, dom_pow = dominant_frequency(
            f_spec, p_spec, DEFAULT_CONFIG.low_hz, DEFAULT_CONFIG.high_hz, DEFAULT_CONFIG.harmonic_ratio,
            conditioning_gain,
        )

        # Keep bins up to 5 Hz for compact fixture size while preserving full band
        keep = f_spec <= 5.0

        windows.append(
            {
                "name": Path(rel_file).stem,
                "file": rel_file,
                "refBpm": float(row["ref_bpm"]),
                "qualityLabel": str(row["quality_label"]),
                "input": {
                    "t": t_ms.tolist(),
                    "r": r.tolist(),
                    "clipRatio": clip.tolist(),
                },
                "expected": {
                    "fps": res["fps"],
                    "maxGapMs": res["maxGapMs"],
                    "tUniform": inter["tUniform"].tolist(),
                    "rUniform": inter["rUniform"].tolist(),
                    "normalized": inter["normalized"].tolist(),
                    "detrended": inter["detrended"].tolist(),
                    "filtered": inter["filtered"].tolist(),
                    "spectrumF": f_spec[keep].tolist(),
                    "spectrumP": p_spec[keep].tolist(),
                    "dominantHz": dom_hz,
                    "dominantPower": dom_pow,
                    "bpmFft": res["bpmFft"],
                    "peaks": inter["peaks"].tolist(),
                    "bpmPeaks": res["bpmPeaks"],
                    "quality": res["quality"],
                    "bpm": res["bpm"],
                },
            }
        )

    out = {
        "algorithmVersion": ALGORITHM_VERSION,
        "config": {
            "resampleHz": DEFAULT_CONFIG.resample_hz,
            "detrendSec": DEFAULT_CONFIG.detrend_sec,
            "lowHz": DEFAULT_CONFIG.low_hz,
            "highHz": DEFAULT_CONFIG.high_hz,
            "order": DEFAULT_CONFIG.order,
            "padSec": DEFAULT_CONFIG.pad_sec,
            "nfft": DEFAULT_CONFIG.nfft,
            "harmonicRatio": DEFAULT_CONFIG.harmonic_ratio,
            "minDistanceSec": DEFAULT_CONFIG.min_distance_sec,
            "minProminenceStd": DEFAULT_CONFIG.min_prominence_std,
            "minPeaks": DEFAULT_CONFIG.min_peaks,
            "maxDisagreementBpm": DEFAULT_CONFIG.max_disagreement_bpm,
        },
        "windows": windows,
    }
    (GOLDEN_DIR / "pipeline_stages.json").write_text(
        json.dumps(out, indent=2) + "\n", encoding="utf-8"
    )


def main() -> None:
    GOLDEN_DIR.mkdir(parents=True, exist_ok=True)
    export_fft_vectors()
    export_butterworth_vectors()
    export_pipeline_stages()
    print(f"Exported golden vectors to {GOLDEN_DIR}")


if __name__ == "__main__":
    main()
