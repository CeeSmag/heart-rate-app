"""Generate a deterministic synthetic pilot dataset (26 sessions x 30 s) for P2.

Produces realistic contact-PPG CSV recordings (`t,r,g,b,rStd,clipRatio`) spanning:
  - Rest sessions (54–86 BPM) across simulated devices and Fitzpatrick skin tones I–VI
  - Post-exercise sessions (105–158 BPM)
  - Deliberately bad sessions (heavy motion artefacts, severe clipping/saturation, low FPS)

Real human recordings captured with the development recorder (`npm run dev`) + a fingertip pulse oximeter should be placed in
`datasets/raw/` and indexed with `source=real` in `datasets/index.csv` once hardware testing is
performed.
"""

from __future__ import annotations

from pathlib import Path
import csv
import math
import numpy as np


ROOT = Path(__file__).resolve().parent.parent
SYN_DIR = ROOT / "datasets" / "synthetic"
INDEX_PATH = ROOT / "datasets" / "index.csv"


def synthesize_session(
    rng: np.random.Generator,
    ref_bpm: float,
    duration_sec: float = 30.0,
    nominal_fps: float = 30.0,
    dc_red: float = 185.0,
    ac_ratio: float = 0.014,
    harmonic2_ratio: float = 0.35,
    resp_hz: float = 0.24,
    resp_ratio: float = 0.008,
    drift_per_sec: float = 0.15,
    noise_ratio: float = 0.0025,
    jitter_ms: float = 3.0,
    drop_rate: float = 0.01,
    motion_spikes: int = 0,
    motion_amp: float = 18.0,
    base_clip_ratio: float = 0.04,
    r_std_base: float = 8.5,
) -> list[tuple[float, float, float, float, float, float]]:
    dt_ms = 1000.0 / nominal_fps
    n_nominal = int(round(duration_sec * nominal_fps))
    t_list: list[float] = []
    for k in range(n_nominal):
        if k > 0 and rng.random() < drop_rate:
            continue
        jitter = rng.uniform(-jitter_ms, jitter_ms) if k > 0 else 0.0
        t_val = max(0.0, k * dt_ms + jitter)
        if t_list and t_val <= t_list[-1] + 1.0:
            t_val = t_list[-1] + 1.0
        t_list.append(t_val)

    t = np.asarray(t_list, dtype=np.float64)
    t_sec = t / 1000.0
    hr_hz = ref_bpm / 60.0
    phase0 = float(rng.uniform(0.0, 2.0 * math.pi))

    # Blood volume pulse (inverted in transmitted red intensity)
    pulse = np.sin(2.0 * np.pi * hr_hz * t_sec + phase0) + harmonic2_ratio * np.sin(
        4.0 * np.pi * hr_hz * t_sec + 2.0 * phase0 + 0.6
    )
    resp = resp_ratio * dc_red * np.sin(2.0 * np.pi * resp_hz * t_sec + 0.4)
    drift = drift_per_sec * t_sec
    noise = rng.normal(0.0, noise_ratio * dc_red, size=t.size)

    # Note minus sign: systolic blood surge absorbs more light -> lower R
    r = dc_red - (ac_ratio * dc_red) * pulse + resp + drift + noise

    if motion_spikes > 0:
        for _ in range(motion_spikes):
            center = float(rng.uniform(3.0, duration_sec - 2.0))
            width = float(rng.uniform(0.15, 0.45))
            sign = float(rng.choice([-1.0, 1.0]))
            r += sign * motion_amp * np.exp(-0.5 * ((t_sec - center) / width) ** 2)
        # Add broadband jittery hand wobble for bad-motion sessions
        r += rng.normal(0.0, motion_amp * 0.28, size=t.size)

    r_clipped = np.clip(r, 0.0, 255.0)
    g = np.clip(r_clipped * rng.uniform(0.18, 0.28) + rng.normal(0.0, 0.3, size=t.size), 0.0, 255.0)
    b = np.clip(r_clipped * rng.uniform(0.08, 0.16) + rng.normal(0.0, 0.25, size=t.size), 0.0, 255.0)
    r_std = np.clip(r_std_base + rng.normal(0.0, 0.6, size=t.size), 1.0, 60.0)

    # Clip ratio increases if R approaches saturation
    sat_extra = np.clip((r - 242.0) / 15.0, 0.0, 1.0)
    clip_ratio = np.clip(base_clip_ratio + 0.7 * sat_extra + rng.normal(0.0, 0.005, size=t.size), 0.0, 1.0)

    return [
        (float(t[i]), float(r_clipped[i]), float(g[i]), float(b[i]), float(r_std[i]), float(clip_ratio[i]))
        for i in range(t.size)
    ]


def main() -> None:
    SYN_DIR.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(20261203)

    specs = [
        # 12 clean rest sessions across devices & skin tones
        ("syn_01_rest_56bpm.csv", 56, "synthetic-android-30fps", "rest", "I", "clean", dict(nominal_fps=30.0, dc_red=195.0, ac_ratio=0.016)),
        ("syn_02_rest_60bpm.csv", 60, "synthetic-android-30fps", "rest", "II", "clean", dict(nominal_fps=30.0, dc_red=190.0, ac_ratio=0.015)),
        ("syn_03_rest_64bpm.csv", 64, "synthetic-android-30fps", "rest", "III", "clean", dict(nominal_fps=29.5, dc_red=185.0, ac_ratio=0.014, jitter_ms=4.0)),
        ("syn_04_rest_68bpm.csv", 68, "synthetic-android-30fps", "rest", "III", "clean", dict(nominal_fps=30.0, dc_red=180.0, ac_ratio=0.013, drift_per_sec=0.3)),
        ("syn_05_rest_72bpm.csv", 72, "synthetic-android-30fps", "rest", "IV", "clean", dict(nominal_fps=30.0, dc_red=172.0, ac_ratio=0.012, harmonic2_ratio=0.42)),
        ("syn_06_rest_75bpm.csv", 75, "synthetic-android-24fps", "rest", "II", "clean", dict(nominal_fps=24.0, dc_red=188.0, ac_ratio=0.015, jitter_ms=5.0)),
        ("syn_07_rest_78bpm.csv", 78, "synthetic-android-30fps", "rest", "V", "clean", dict(nominal_fps=30.0, dc_red=152.0, ac_ratio=0.0095, noise_ratio=0.002)),
        ("syn_08_rest_82bpm.csv", 82, "synthetic-android-60fps", "rest", "III", "clean", dict(nominal_fps=60.0, dc_red=186.0, ac_ratio=0.014, jitter_ms=2.0)),
        ("syn_09_rest_85bpm.csv", 85, "synthetic-android-24fps", "rest", "IV", "clean", dict(nominal_fps=24.0, dc_red=170.0, ac_ratio=0.011, drop_rate=0.03)),
        ("syn_10_rest_66bpm.csv", 66, "synthetic-android-30fps", "rest", "VI", "clean", dict(nominal_fps=30.0, dc_red=138.0, ac_ratio=0.0085, noise_ratio=0.0018)),
        ("syn_11_rest_70bpm.csv", 70, "synthetic-android-30fps", "rest", "I", "clean", dict(nominal_fps=30.0, dc_red=205.0, ac_ratio=0.016, base_clip_ratio=0.12)),
        ("syn_12_rest_88bpm.csv", 88, "synthetic-android-30fps", "rest", "II", "clean", dict(nominal_fps=29.8, dc_red=184.0, ac_ratio=0.013, resp_ratio=0.015)),
        # 6 clean post-exercise sessions (elevated HR)
        ("syn_13_exercise_105bpm.csv", 105, "synthetic-android-30fps", "post-exercise", "II", "clean", dict(nominal_fps=30.0, dc_red=188.0, ac_ratio=0.015, drift_per_sec=-0.25)),
        ("syn_14_exercise_118bpm.csv", 118, "synthetic-android-30fps", "post-exercise", "III", "clean", dict(nominal_fps=30.0, dc_red=182.0, ac_ratio=0.014, jitter_ms=4.5)),
        ("syn_15_exercise_128bpm.csv", 128, "synthetic-android-24fps", "post-exercise", "IV", "clean", dict(nominal_fps=24.0, dc_red=175.0, ac_ratio=0.012, drop_rate=0.02)),
        ("syn_16_exercise_136bpm.csv", 136, "synthetic-android-30fps", "post-exercise", "I", "clean", dict(nominal_fps=30.0, dc_red=192.0, ac_ratio=0.015)),
        ("syn_17_exercise_148bpm.csv", 148, "synthetic-android-60fps", "post-exercise", "V", "clean", dict(nominal_fps=60.0, dc_red=158.0, ac_ratio=0.010, noise_ratio=0.0022)),
        ("syn_18_exercise_162bpm.csv", 162, "synthetic-android-30fps", "post-exercise", "III", "clean", dict(nominal_fps=30.0, dc_red=184.0, ac_ratio=0.013)),
        # 6 deliberately bad sessions (motion, saturation, low FPS)
        ("syn_19_bad_motion_72bpm.csv", 72, "synthetic-android-30fps", "bad-motion", "II", "bad", dict(nominal_fps=30.0, dc_red=180.0, ac_ratio=0.010, motion_spikes=14, motion_amp=22.0, noise_ratio=0.035)),
        ("syn_20_bad_motion_95bpm.csv", 95, "synthetic-android-30fps", "bad-motion", "III", "bad", dict(nominal_fps=30.0, dc_red=175.0, ac_ratio=0.008, motion_spikes=18, motion_amp=26.0, noise_ratio=0.04)),
        ("syn_21_bad_saturated_70bpm.csv", 70, "synthetic-android-30fps", "bad-saturated", "I", "bad", dict(nominal_fps=30.0, dc_red=252.0, ac_ratio=0.003, base_clip_ratio=0.88, noise_ratio=0.01)),
        ("syn_22_bad_pressure_76bpm.csv", 76, "synthetic-android-30fps", "bad-pressure", "IV", "bad", dict(nominal_fps=30.0, dc_red=246.0, ac_ratio=0.0015, base_clip_ratio=0.82, noise_ratio=0.015)),
        ("syn_23_bad_lowfps_68bpm.csv", 68, "synthetic-lowfps-10fps", "bad-lowfps", "III", "bad", dict(nominal_fps=10.0, dc_red=185.0, ac_ratio=0.014)),
        ("syn_24_bad_noise_80bpm.csv", 80, "synthetic-android-30fps", "bad-motion", "V", "bad", dict(nominal_fps=30.0, dc_red=160.0, ac_ratio=0.002, motion_spikes=12, motion_amp=18.0, noise_ratio=0.05)),
        # Slow heart rates with a strong echo (v1.2.0). Last, so that the ones above stay the same.
        ("syn_25_rest_40bpm.csv", 40, "synthetic-android-30fps", "rest", "III", "clean", dict(harmonic2_ratio=0.6)),
        ("syn_26_rest_47bpm.csv", 47, "synthetic-android-30fps", "rest", "II", "clean", dict(harmonic2_ratio=0.5)),
    ]

    index_rows: list[dict[str, object]] = []
    for filename, ref_bpm, device, condition, skin_tone, quality_label, kwargs in specs:
        rows = synthesize_session(rng, ref_bpm=ref_bpm, **kwargs)
        out_path = SYN_DIR / filename
        with out_path.open("w", newline="", encoding="utf-8") as f:
            writer = csv.writer(f, lineterminator="\n")
            writer.writerow(["t", "r", "g", "b", "rStd", "clipRatio"])
            for row in rows:
                writer.writerow(
                    [
                        f"{row[0]:.3f}",
                        f"{row[1]:.4f}",
                        f"{row[2]:.4f}",
                        f"{row[3]:.4f}",
                        f"{row[4]:.4f}",
                        f"{row[5]:.5f}",
                    ]
                )
        index_rows.append(
            {
                "file": f"synthetic/{filename}",
                "ref_bpm": ref_bpm,
                "device": device,
                "condition": condition,
                "skin_tone": skin_tone,
                "quality_label": quality_label,
                "source": "synthetic",
            }
        )

    with INDEX_PATH.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(
            f,
            fieldnames=["file", "ref_bpm", "device", "condition", "skin_tone", "quality_label", "source"],
            lineterminator="\n",
        )
        writer.writeheader()
        writer.writerows(index_rows)

    print(f"Generated {len(index_rows)} synthetic pilot sessions in {SYN_DIR}")
    print(f"Wrote index to {INDEX_PATH}")


if __name__ == "__main__":
    main()
