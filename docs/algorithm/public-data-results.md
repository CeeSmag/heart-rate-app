# Results on Public Recordings (T11.9)

> **Date:** 2026-12-15 · **Algorithm:** 1.2.0, compared with 1.1.0 · **Repeat:** `npm run accuracy:public`
> **This is not the validation of the app.** It tests the calculation with the signals of other phones. Camera handling, finger detection, flash control and the iPhone are not tested, see [Limits](#limits).

## Summary

- In whole measurements of real people the heart rate is off by **1.2 to 1.3 BPM on average** (goal: ≤ 5).
- The app gave no result in 1 to 7% of them.
- **Slow heart rates were a problem and are fixed in version 1.2.0:** 40 BPM was shown as 80 BPM with high confidence.
- **Bad signals are still not rejected reliably enough** within a single part of 10 s.

## Data

| Dataset | Used | Reference | Cut into |
|---|---|---|---|
| Oximetry (Hoffman et al. 2022) | 6 people, both hands, flash on | Median of 4 medical pulse oximeters | 498 whole measurements of 24 s |
| Welltory (Neshitov et al. 2021) | 21 recordings of 13 people | Chest strap | 61 whole measurements of 24 s |
| BUT PPG 2.0.0 (Nemcova et al. 2024) | 30 people, only finger recordings | ECG | 1,926 single parts of 10 s |

Sources and licences are in [`datasets/README.md`](../../datasets/README.md). The reference is the average over exactly the seconds that the app measures.

## Whole Measurements

| Dataset | MAE | 95% interval | Bias | 95% limits of agreement | Largest error | No result | No result in 1.1.0 |
|---|---|---|---|---|---|---|---|
| Oximetry | **1.3 BPM** | 1.0 to 1.6 | −0.3 | −4.2 to +3.6 | 10.1 | 1% | 6% |
| Welltory | **1.2 BPM** | 0.9 to 1.6 | −0.4 | −3.7 to +2.8 | 4.3 | 7% | 8% |

Rounded, the MAE of both was the same in version 1.1.0. The confidence shown by the app is meaningful:

| Confidence | Measurements | MAE | Off by more than 5 BPM |
|---|---|---|---|
| High | 447 | 1.1 BPM | 2% |
| Medium | 88 | 2.0 BPM | 10% |
| Low | 13 | 3.4 BPM | 3 of 13 |

## Single Parts of 10 Seconds

A real measurement combines 11 such parts and needs at least 5 good ones, so these numbers are worse than what a user sees.

| Label of the experts | Parts | Rejected, 1.1.0 | Rejected, 1.2.0 | MAE of the rest, 1.1.0 | MAE of the rest, 1.2.0 |
|---|---|---|---|---|---|
| Good | 427 | 16% | 19% | 1.8 BPM | 2.1 BPM |
| Bad | 647 | 65% | 69% | 12.6 BPM | 12.7 BPM |
| Label unusable (see below) | 852 | 46% | 53% | 7.4 BPM | 7.0 BPM |

A stricter quality limit would reject more bad parts, but also more good ones (only people with odd numbers, the ones for tuning):

| Limit | Wrong by more than 5 BPM | Good parts kept | Bad parts shown |
|---|---|---|---|
| **0.5 (now)** | 29% | 78% | 34% |
| 0.6 | 19% | 68% | 18% |
| 0.7 | 8% | 55% | 5% |
| 0.75 | 6% | 44% | 2% |

## Slow Heart Rates

Tested with generated signals, because the public data for tuning has nobody below 50 BPM:

| True heart rate | 1.1.0, clean signal | 1.2.0, clean | 1.1.0, noisy | 1.2.0, noisy |
|---|---|---|---|---|
| 40 | **80, high** | 40, medium | **82, medium** | 40, low |
| 44 | 44, medium | 44, high | 44, low | 44, low |
| 48 | 48, medium | 48, high | 48, low | 48, medium |
| 52 to 200 | Correct, high | Correct, high | Correct, low to high | Correct, medium to high |

The old filter started at 42 BPM and removed most of a slower pulse. What remained was its echo at twice the rate. What was changed is explained in [algorithm.md](./algorithm.md#4-slow-heart-rates-v120).

**Final test:** the person with the slowest heart rate in the oximetry data (about 48 BPM) has an even number, so nothing was tuned with them. Measurements without a result went down from 32% to 7%, with an MAE of 1.3 BPM. For the other people with even numbers the MAE of whole measurements changed by less than 0.1 BPM.

**Limit:** heart rates of 30 BPM and less are still shown doubled, also with high confidence.

## An Error in the BUT PPG Table

The heart rates in `quality-hr-ann.csv` do not fit to the recordings from person 142 on. They differ by more than 3 BPM from the ECG in 78% of the 852 finger recordings of these 8 people, and in none of the 1,074 others. The rows seem to be shifted. This was checked in two ways, without using results of the app: with the beat marks in the `.qrs` files, and with heart rates calculated from the raw ECG (all 1,878 recordings from person 132 on). Both agree with each other in more than 99%.

Therefore **all** recordings use the beat marks as reference, and the quality labels of these 8 people, which are in the same table, are not used.

## Limits

- The phones are not the ones of this project. The brightness of the oximetry recordings does not pass the finger check of the app, so that check was switched off for this test.
- `clipRatio` (overexposed pixels) was not recorded and is set to 0. Some Welltory recordings are nearly white and might be rejected by the real app.
- Cutting one long recording into many pieces gives many numbers, but not more people: 6 people are still 6 people. For Welltory it is not known which two recordings belong to the same person, so its interval is slightly too narrow.
- Nearly everybody sat still and had 50 to 100 BPM. There is nobody after exercise.
- Skin tone is only known for the 6 people of the oximetry data (5 light, 1 dark), which is far too few for a conclusion.
- The totals above include the people with even numbers, which are reserved for the final test. Nothing was tuned with them. The study of the errors only used people with odd numbers. That the person with the slowest heart rate often got no result was already visible in the totals of 1.1.0, so this one was not a complete surprise. The people with even numbers have now been looked at once for a changed algorithm, which makes them a little less independent for the next change.
