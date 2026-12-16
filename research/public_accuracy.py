"""Error of the app's calculation on public recordings (T11.9, docs/algorithm/public-data-results.md).

Run `npm run accuracy:public`, after downloading the data as described in datasets/README.md.
"""

from pathlib import Path

import pandas as pd

import validation as v

RESULTS = Path(__file__).resolve().parents[1] / "datasets" / "public" / "results.csv"
COLUMNS = ["people", "attempts", "no result %", "MAE", "RMSE", "bias", "limit low", "limit high", "worst"]


def main() -> None:
    pd.options.display.float_format = "{:.1f}".format
    pd.options.display.width = 160
    pd.options.display.max_columns = None
    df = pd.read_csv(RESULTS).fillna({"quality": "label unusable", "confidence": ""})
    df["error"] = (df["app_bpm"] - df["ref_bpm"]).abs()

    whole = df[df["dataset"] != "butppg"]
    print("Whole measurements\n", v.breakdown(whole, "dataset")[COLUMNS])
    for name, group in whole.dropna(subset=["app_bpm"]).groupby("dataset"):
        low, high = v.mae_interval(group)
        print(f"  {name}: 95% interval of the MAE {low:.1f} to {high:.1f} BPM")
    print("\nBy confidence shown\n", v.breakdown(whole[whole["confidence"] != ""], "confidence")[COLUMNS])

    parts = df[df["dataset"] == "butppg"]
    print("\nSingle parts of 10 s, by quality label of the experts\n", v.breakdown(parts, "quality")[COLUMNS])

    tuning = parts[v.is_tuning(parts["person"])]
    rows = {}
    for limit in (0.5, 0.6, 0.7, 0.75):
        shown = tuning[tuning["sqi"] >= limit]
        share = lambda label: 100 * (tuning.loc[tuning["quality"] == label, "sqi"] >= limit).mean()
        wrong = 100 * (shown["error"] > 5).mean()
        rows[limit] = {"shown": len(shown), "wrong by >5 BPM %": wrong, "good kept %": share("good"), "bad shown %": share("bad")}
    table = pd.DataFrame(rows).T.rename_axis("quality limit")
    print("\nOther limits for the signal quality, only people with odd numbers\n", table)


if __name__ == "__main__":
    main()
