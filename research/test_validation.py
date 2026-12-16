"""Run: research/.venv/bin/python -m unittest discover research"""

import json
import tempfile
import unittest
from pathlib import Path

import numpy as np
import pandas as pd

import validation as v


def recording(i: int, person=1, ref=70, app=72, condition="rest", end="result", **more) -> dict:
    result = {"end": end, "detail": "", "bpm": app, "confidence": "high", "sqi": 0.9}
    meta = {"id": f"r{i:03}", "person": person, "skinTone": "III", "camera": "Cam"}
    meta |= {"condition": condition, "refDevice": "oximeter", "refBpm": ref, "app": result}
    return meta | {"algorithmVersion": "1.1.0"} | more


def load(*recordings: dict) -> pd.DataFrame:
    with tempfile.TemporaryDirectory() as folder:
        for m in recordings:
            (Path(folder) / f"{m['id']}.json").write_text(json.dumps(m))
        return v.load_sessions(Path(folder))


class Validation(unittest.TestCase):
    def test_metrics_by_hand(self):
        df = load(recording(1, ref=70, app=72), recording(2, ref=80, app=76), recording(3, ref=90, app=90))
        m = v.agreement(v.attempts(df, v.CLEAN))
        self.assertAlmostEqual(m["MAE"], 2)
        self.assertAlmostEqual(m["RMSE"], np.sqrt(20 / 3))
        self.assertAlmostEqual(m["bias"], -2 / 3)
        self.assertAlmostEqual(m["worst"], 4)
        sd = np.std([2, -4, 0], ddof=1)
        self.assertAlmostEqual(m["limit high"], -2 / 3 + 1.96 * sd)
        self.assertAlmostEqual(m["r"], np.corrcoef([70, 80, 90], [72, 76, 90])[0, 1])

    def test_a_missing_result_is_a_failure_not_an_error(self):
        df = load(recording(1), recording(2, app=None, end="retry"))
        m = v.agreement(v.attempts(df, v.CLEAN))
        self.assertEqual((m["attempts"], m["no result %"], m["MAE"]), (2, 50, 2))

    def test_says_why_a_recording_does_not_count(self):
        df = load(
            recording(1),
            recording(2, ref=None),
            recording(3, person=None),
            recording(4, condition=""),
            recording(5, app=None, end="cancelled"),
            recording(6, app=None) | {"app": None},
            recording(7, ref=None, condition="bad-motion"),
            recording(8, ref=70, app=170),
        )
        expected = ["", "no reference", "no person", "no situation", "cancelled", "no app result stored", "", ""]
        self.assertEqual(df["excluded"].tolist(), expected)
        self.assertEqual(len(v.attempts(df, v.CLEAN)), 2)  # the huge error stays in

    def test_old_recordings_and_an_empty_folder(self):
        old = {"id": "old", "refBpm": None, "refDevice": "", "condition": "rest"}
        self.assertEqual(load(old)["excluded"].tolist(), ["no app result stored"])
        self.assertTrue(np.isnan(v.agreement(v.attempts(load(), v.CLEAN))["MAE"]))

    def test_limits_for_repeated_measurements(self):
        rng = np.random.default_rng(1)
        person = np.repeat(np.arange(400), 3)
        diff = rng.normal(0, 3, 400)[person] + rng.normal(0, 4, 1200)
        self.assertAlmostEqual(v.limits_sd(diff, person), 5, delta=0.3)
        one = np.array([1.0, 2, 4])
        self.assertAlmostEqual(v.limits_sd(one, np.ones(3)), np.std(one, ddof=1))

    def test_interval_needs_enough_people(self):
        few = load(*[recording(i, person=i) for i in range(1, 5)])
        self.assertIsNone(v.mae_interval(few))
        many = load(*[recording(i, person=i, app=70 + i % 5) for i in range(1, 21)])
        low, high = v.mae_interval(many)
        self.assertTrue(low < 2 < high)

    def test_bad_recordings_and_split(self):
        bad = load(
            recording(1, app=None, end="retry", condition="bad-motion"),
            recording(2, condition="bad-motion"),
        )
        self.assertEqual(v.caught(v.attempts(bad, v.BAD)).tolist(), [True, False])
        self.assertEqual(v.is_tuning(pd.Series([1, 2, 3])).tolist(), [True, False, True])


if __name__ == "__main__":
    unittest.main()
