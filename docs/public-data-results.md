# Results on Public Recordings (T11.9)

> **Date:** 2026-12-15 · **Algorithm:** 1.1.0, unchanged · **Repeat:** `npm run accuracy:public`
> **This is not the validation of the app.** It tests the calculation with the signals of other phones. Camera handling, finger detection, flash control and the iPhone are not tested, see [Limits](#limits).

## Summary

- In whole measurements of real people the heart rate is off by **1.2 to 1.3 BPM on average** (goal: ≤ 5).
- The app gave no result in 6 to 8% of them.
- **Bad signals are not rejected reliably enough** within a single part of 10 s.
- **Very slow heart rates are a problem:** generated signals of 40 BPM are shown as 80 BPM with high confidence.

## Data

| Dataset | Used | Reference | Cut into |
|---|---|---|---|
| Oximetry (Hoffman et al. 2022) | 6 people, both hands, flash on | Median of 4 medical pulse oximeters | 498 whole measurements of 24 s |
| Welltory (Neshitov et al. 2021) | 21 recordings of 13 people | Chest strap | 61 whole measurements of 24 s |
| BUT PPG 2.0.0 (Nemcova et al. 2024) | 30 people, only finger recordings | ECG | 1,926 single parts of 10 s |

Sources and licences are in [`datasets/README.md`](../datasets/README.md). The reference is the average over exactly the seconds that the app measures.

## Whole Measurements

| Dataset | MAE | 95% interval | Bias | 95% limits of agreement | Largest error | No result |
|---|---|---|---|---|---|---|
| Oximetry | **1.3 BPM** | 1.0 to 1.6 | −0.2 | −3.9 to +3.5 | 9.1 | 6% |
| Welltory | **1.2 BPM** | 0.9 to 1.5 | −0.3 | −3.7 to +3.0 | 4.4 | 8% |

The confidence shown by the app means something, but "low" is not worse than "high" here:

| Confidence | Measurements | MAE | Off by more than 5 BPM |
|---|---|---|---|
| High | 387 | 1.2 BPM | 2% |
| Medium | 84 | 1.9 BPM | 10% |
| Low | 53 | 1.1 BPM | 2% |

## Single Parts of 10 Seconds

A real measurement combines 11 such parts and needs at least 5 good ones, so these numbers are worse than what a user sees.

| Label of the experts | Parts | Rejected by the app | MAE of the rest |
|---|---|---|---|
| Good | 427 | 16% | 1.8 BPM |
| Bad | 647 | 65% | 12.6 BPM |
| Label unusable (see below) | 852 | 46% | 7.4 BPM |

A stricter quality limit would reject more bad parts, but also more good ones (only people with odd numbers, the ones for tuning):

| Limit | Wrong by more than 5 BPM | Good parts kept | Bad parts shown |
|---|---|---|---|
| **0.5 (now)** | 30% | 82% | 38% |
| 0.6 | 21% | 71% | 23% |
| 0.7 | 12% | 54% | 7% |
| 0.75 | 8% | 48% | 3% |

## Slow Heart Rates

Tested with generated signals, because the public data for tuning has nobody below 50 BPM:

| True heart rate | Shown, clean signal | Shown, noisy signal |
|---|---|---|
| 40 | **80, high confidence** | **82, medium confidence** |
| 44 | 44, medium | 44, low |
| 48 | 48, medium | 48, low |
| 52 to 200 | Correct, high | Correct, low up to 56, then high |

The filter starts at 42 BPM and removes most of a slower pulse. What remains is its echo at twice the rate. From 44 to 48 BPM the beats are counted twice, which lowers the quality. In the oximetry data the person with the slowest heart rate (about 48 BPM) got no result in 32% of the measurements.

## An Error in the BUT PPG Table

The heart rates in `quality-hr-ann.csv` do not fit to the recordings from person 142 on. They differ by more than 3 BPM from the ECG in 78% of the 852 finger recordings of these 8 people, and in none of the 1,074 others. The rows seem to be shifted. This was checked in two ways, without using results of the app: with the beat marks in the `.qrs` files, and with heart rates calculated from the raw ECG (all 1,878 recordings from person 132 on). Both agree with each other in more than 99%.

Therefore **all** recordings use the beat marks as reference, and the quality labels of these 8 people, which are in the same table, are not used.

## Limits

- The phones are not the ones of this project. The brightness of the oximetry recordings does not pass the finger check of the app, so that check was switched off for this test.
- `clipRatio` (overexposed pixels) was not recorded and is set to 0. Some Welltory recordings are nearly white and might be rejected by the real app.
- Cutting one long recording into many pieces gives many numbers, but not more people: 6 people are still 6 people. For Welltory it is not known which two recordings belong to the same person, so its interval is slightly too narrow.
- Nearly everybody sat still and had 50 to 100 BPM. There is nobody after exercise.
- Skin tone is only known for the 6 people of the oximetry data (5 light, 1 dark), which is far too few for a conclusion.
- The totals above include the people with even numbers, which are reserved for the final test. Nothing was tuned with them. The study of the errors only used people with odd numbers, except the person with the slow heart rate.
