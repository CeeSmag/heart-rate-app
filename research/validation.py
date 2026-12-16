"""Agreement between the app and the reference device (T11.4, docs/study/validation-protocol.md).

Reads the recordings of the development recorder in datasets/raw/. "App" is the heart rate that
the person saw on the screen, not a later calculation.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

GOAL_MAE = 5.0  # BPM, at rest
CLEAN = ["rest", "post-exercise"]
BAD = ["bad-motion", "bad-pressure"]
MIN_PEOPLE_FOR_INTERVAL = 5


def load_sessions(raw: Path) -> pd.DataFrame:
    """One row per recording. `excluded` says why a recording cannot count, or is empty."""
    rows = []
    for file in sorted(raw.glob("*.json")):
        m = json.loads(file.read_text())
        app = m.get("app") or {}
        rows.append(
            {
                "id": m["id"],
                "person": m.get("person"),
                "skin_tone": m.get("skinTone") or "not given",
                "device": m.get("camera") or "unknown",
                "condition": m.get("condition") or "",
                "reference": m.get("refDevice") or "",
                "ref_bpm": m.get("refBpm"),
                "app_bpm": app.get("bpm"),
                "confidence": app.get("confidence") or "",
                "end": app.get("end") or "",
                "version": m.get("algorithmVersion") or "",
            }
        )
    columns = ["id", "person", "skin_tone", "device", "condition", "reference", "ref_bpm"]
    columns += ["app_bpm", "confidence", "end", "version"]
    df = pd.DataFrame(rows, columns=columns)
    for name in ("person", "ref_bpm", "app_bpm"):
        df[name] = pd.to_numeric(df[name])
    # The first reason that applies. Never the size of the error.
    df["excluded"] = np.select(
        [
            df["end"] == "",
            df["end"] == "cancelled",
            df["condition"] == "",
            df["person"].isna(),
            df["ref_bpm"].isna() & df["condition"].isin(CLEAN),
        ],
        ["no app result stored", "cancelled", "no situation", "no person", "no reference"],
        default="",
    )
    return df


def attempts(df: pd.DataFrame, conditions: list[str]) -> pd.DataFrame:
    """Recordings that count, with or without a result."""
    return df[(df["excluded"] == "") & df["condition"].isin(conditions)]


def limits_sd(diff: np.ndarray, person: np.ndarray) -> float:
    """Standard deviation of the differences for several measurements per person.

    Bland & Altman (2007), "Agreement between methods of measurement with multiple observations
    per individual", for a true value that varies. Plain SD if there is nothing to separate.
    """
    n = len(diff)
    if n < 2:
        return float("nan")
    groups = [diff[person == p] for p in np.unique(person)]
    k = len(groups)
    if k < 2 or k == n:
        return float(np.std(diff, ddof=1))
    within = sum(((g - g.mean()) ** 2).sum() for g in groups) / (n - k)
    between = sum(len(g) * (g.mean() - diff.mean()) ** 2 for g in groups) / (k - 1)
    size = (n**2 - sum(len(g) ** 2 for g in groups)) / ((k - 1) * n)
    return float(np.sqrt(within + max(0.0, (between - within) / size)))


def mae_interval(df: pd.DataFrame, repeats: int = 5000) -> tuple[float, float] | None:
    """95% interval of the MAE, drawing whole people because their errors are alike."""
    errors = [g.to_numpy() for _, g in (df["app_bpm"] - df["ref_bpm"]).abs().groupby(df["person"])]
    if len(errors) < MIN_PEOPLE_FOR_INTERVAL:
        return None
    rng = np.random.default_rng(0)
    draws = rng.integers(0, len(errors), (repeats, len(errors)))
    maes = [np.concatenate([errors[i] for i in draw]).mean() for draw in draws]
    low, high = np.percentile(maes, [2.5, 97.5])
    return float(low), float(high)


def agreement(tried: pd.DataFrame) -> dict[str, float]:
    """All metrics of the protocol for the recordings of `attempts`."""
    df = tried.dropna(subset=["app_bpm", "ref_bpm"])
    out: dict[str, float] = {
        "people": tried["person"].nunique(),
        "attempts": len(tried),
        "no result %": 100 * tried["app_bpm"].isna().mean() if len(tried) else np.nan,
    }
    ref, app = df["ref_bpm"].to_numpy(float), df["app_bpm"].to_numpy(float)
    diff = app - ref
    n = len(df)
    sd = limits_sd(diff, df["person"].to_numpy())
    bias = diff.mean() if n else np.nan
    varied = n > 2 and np.ptp(ref) > 0 and np.ptp(app) > 0
    return out | {
        "MAE": np.abs(diff).mean() if n else np.nan,
        "RMSE": np.sqrt((diff**2).mean()) if n else np.nan,
        "MAPE %": 100 * (np.abs(diff) / ref).mean() if n else np.nan,
        "worst": np.abs(diff).max() if n else np.nan,
        "bias": bias,
        "limit low": bias - 1.96 * sd,
        "limit high": bias + 1.96 * sd,
        "r": np.corrcoef(ref, app)[0, 1] if varied else np.nan,
    }


def breakdown(tried: pd.DataFrame, by: str) -> pd.DataFrame:
    table = pd.DataFrame({key: agreement(g) for key, g in tried.groupby(by)}).T.rename_axis(by)
    return table.astype({"people": int, "attempts": int})


def caught(tried: pd.DataFrame) -> pd.Series:
    """Deliberately bad recordings that gave no result or one with low confidence."""
    return tried["app_bpm"].isna() | (tried["confidence"] == "low")


def is_tuning(person: pd.Series) -> pd.Series:
    """Fixed before any recording was made: odd numbers for tuning, even ones for the final test."""
    return person % 2 == 1
