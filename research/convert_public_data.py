"""Turn public phone camera recordings into the format of this project (T11.9).

Sources and licences: datasets/README.md. Reads datasets/public/<name>/data/ and writes
datasets/public/converted/. Long recordings are cut into pieces as long as one measurement of the
app, which do not overlap. The reference is the heart rate over exactly the seconds that the app
measures. Run: research/.venv/bin/python -I research/convert_public_data.py
"""

import re
import shutil
from pathlib import Path

import numpy as np
import pandas as pd

PUBLIC = Path(__file__).resolve().parents[1] / "datasets" / "public"
OUT = PUBLIC / "converted"
PIECE = 24.0  # s: 0.5 s until the finger is recognised, 3 s calibration, 20 s measurement
MEASURED = (3.5, 23.5)  # s within a piece
FPS = 30.0

rows: list[dict] = []


def save(name: str, t: np.ndarray, rgb: np.ndarray, **info) -> None:
    """`rStd` and `clipRatio` were not recorded and are set to 0."""
    df = pd.DataFrame({"t": t - t[0], "r": rgb[:, 0], "g": rgb[:, 1], "b": rgb[:, 2]})
    df["rStd"] = df["clipRatio"] = 0
    df.round(4).to_csv(OUT / f"{name}.csv", index=False)
    rows.append({"file": f"public/converted/{name}.csv"} | info)


def welltory() -> None:
    """Reference: chest strap. 21 recordings of 13 people, but not who made two of them."""
    for folder in sorted((PUBLIC / "welltory" / "data" / "data").iterdir()):
        ppg = pd.read_csv(folder / "PPG.csv")
        rr = np.array((folder / "RR.txt").read_text().split(), dtype=float)
        beat_end = np.cumsum(rr)
        t = ppg["time"].to_numpy(float)
        number = int(folder.name[-2:])
        for k in range(int(t[-1] / 1000 // PIECE)):
            start = k * PIECE * 1000
            part = (t >= start) & (t < start + PIECE * 1000)
            low, high = (start + 1000 * s for s in MEASURED)
            inside = (beat_end - rr >= low) & (beat_end <= high)
            ref = 60_000 / rr[inside].mean()
            save(f"welltory_{number:02}_{k}", t[part], ppg.loc[part, ["R", "G", "B"]].to_numpy(),
                 dataset="welltory", person=number, ref_bpm=ref, quality="", motion="rest")


def oximetry() -> None:
    """Reference: median of four medical pulse oximeters, once per second."""
    root = PUBLIC / "oximetry" / "data" / "data"
    for person in range(1, 7):
        gt = pd.read_csv(root / "gt" / f"10000{person}.csv", encoding="utf-8-sig")
        pulses = gt[["Pulse 1", "Pulse 2", "Pulse 4", "Pulse 5"]].astype(float).replace(0, np.nan)
        ref = pulses.median(axis=1).to_numpy()
        for hand in ("Left", "Right"):
            rgb = pd.read_csv(root / "ppg-csv" / hand / f"10000{person}.csv").to_numpy()
            # Both were started and stopped together, so the true frame rate is known.
            t = np.arange(len(rgb)) * 1000 * len(ref) / len(rgb)
            for k in range(int(len(ref) // PIECE)):
                start = k * PIECE
                part = (t >= start * 1000) & (t < (start + PIECE) * 1000)
                low, high = (int(round(start + s)) for s in MEASURED)
                save(f"oximetry_{person}{hand[0]}_{k:02}", t[part], rgb[part],
                     dataset="oximetry", person=person, ref_bpm=np.nanmean(ref[low:high]),
                     quality="", motion="rest")


def ecg_beats(file: Path) -> np.ndarray:
    """Beat times in samples (1000 per second) from a WFDB annotation file."""
    words = np.fromfile(file, "<u2").astype(int)
    time, beats, i = 0, [], 0
    while i < len(words) and words[i] != 0:
        code, value = words[i] >> 10, words[i] & 1023
        if code == 59:  # a long pause, in the next two words
            time += (words[i + 1] << 16) + words[i + 2]
            i += 3
        elif code == 63:  # text
            i += 1 + (value + 1) // 2
        else:
            if code < 50:
                time += value
                beats.append(time)
            i += 1
    return np.array(beats)


# In version 2.0.0 the table quality-hr-ann.csv does not fit to the recordings from this person on:
# its heart rate is more than 3 BPM off the ECG in 78% of the finger recordings, before that in
# none. The beats in the .qrs files agree with the ECG everywhere, so they are the reference.
TABLE_WRONG_FROM = 142


def butppg() -> None:
    """Reference: ECG. Pieces of 10 s. Only fingers, the ear was recorded without the flash."""
    root = PUBLIC / "butppg" / "data"
    read = lambda name: pd.read_csv(root / name, encoding="utf-8-sig", dtype={"Motion": str})
    info = read("quality-hr-ann.csv").merge(read("subject-info.csv"), on="ID")
    motions = {"0": "rest", "1": "pressing", "2": "finger moving", "3": "walking", "4": "coughing"}
    motions |= {"5": "laughing", "6": "light changing", "7": "talking", "2;3": "walking"}
    for _, row in info[info["Ear/finger"] == 1].iterrows():
        id_ = row["ID"]
        person = id_ // 1000
        beats = ecg_beats(root / f"{id_}" / f"{id_}.qrs")
        quality = "good" if row["Quality"] else "bad"
        if person >= TABLE_WRONG_FROM:
            quality = ""
        head = (root / f"{id_}" / f"{id_}_PPG.hea").read_text().splitlines()
        signals, _, length = (int(v) for v in head[0].split()[1:4])
        scale = [re.match(r"(-?[\d.eE+]+)\((-?\d+)\)", line.split()[2]) for line in head[1 : signals + 1]]
        gain, zero = (np.array([float(m[i]) for m in scale]) for i in (1, 2))
        raw = np.fromfile(root / f"{id_}" / f"{id_}_PPG.dat", "<i2").reshape(length, signals)
        x = (raw - zero) / gain
        if length == 1:  # the first 48 recordings are stored sideways, only red and upside down
            x = np.column_stack([-x[0], np.zeros(signals), np.zeros(signals)])
        save(f"butppg_{id_}", np.arange(len(x)) * 1000 / FPS, x, dataset="butppg",
             person=person, ref_bpm=60_000 / np.median(np.diff(beats)), quality=quality,
             motion=motions[row["Motion"]])


if __name__ == "__main__":
    shutil.rmtree(OUT, ignore_errors=True)
    OUT.mkdir()
    for convert in (welltory, oximetry, butppg):
        convert()
    index = pd.DataFrame(rows)
    index.to_csv(OUT / "index.csv", index=False)
    print(index.groupby("dataset").agg(pieces=("file", "size"), people=("person", "nunique"),
                                       lowest=("ref_bpm", "min"), highest=("ref_bpm", "max")))
