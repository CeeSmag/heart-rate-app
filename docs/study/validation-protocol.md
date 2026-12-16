# Validation Protocol (T2.1, T11.1)

> **Version:** 1.0, written before the first study recording. Changes after that are listed in §10.
> **Scope:** student and wellness project. Not a clinical trial, and the app is not a medical device.

## 1. Question

How well does the heart rate shown by the app agree with a reference device measured at the same time?

**Main goal:** mean absolute error (MAE) **at rest ≤ 5 BPM**. Everything else is reported, but is not a pass or fail criterion.

## 2. Stages

| Stage | Who | Purpose | May start |
|---|---|---|---|
| **A. Own recordings** | The developer only (person 1) | Try the procedure, find big mistakes | Now |
| **B. Study** | Volunteers, ≥ 20 if possible, skin types I to VI | Accuracy for other people, tuning, final test | After the approval of §3 |

Stage A says nothing about other people, and its recordings must not be presented as if it did.

## 3. Approval and Consent

- **Course or university project:** show this protocol and the [consent form](./consent-form.md) to the teacher or the ethics board, and wait for a yes **before recording anyone else** (T11.2).
- Every volunteer reads and signs the consent form first. Heart rate is health data.
- Volunteers are 18 or older. Nobody is persuaded, and everybody can stop at any time without a reason.

## 4. Reference Devices

| Device | Use for | Accuracy it claims | How to read it |
|---|---|---|---|
| Fingertip pulse oximeter | Rest and after exercise | About ±2 BPM or 2% | Average of the values at about 10, 15 and 20 s of the measurement |
| Upper arm blood pressure monitor (OMRON M2 Basic) | **Rest only** | ±5% (check "Technical data" in its manual) | The one **pulse** value it shows at the end |
| Chest strap | Rest and after exercise | Best of the three | As for the oximeter |

- The blood pressure monitor shows one value for the whole measurement. After exercise the heart rate falls quickly, so that value cannot be compared.
- With an error of up to 5% of its own, it can show that the app is roughly right. It cannot show differences of 1 or 2 BPM. Use an oximeter or chest strap for the study if possible.
- The reference is always on the **other** arm or hand than the one on the phone. A cuff stops the blood flow in its arm for a moment, which would destroy the signal of the app.
- Use the cuff only on people who are allowed to have their blood pressure taken on that arm, and follow the manual of the device.

## 5. Recordings per Person

| Situation | How many | Reference | Who |
|---|---|---|---|
| At rest, after sitting quietly for 5 min | 3, a few minutes apart | Any of §4 | Everybody |
| After exercise (1 min of brisk walking or stairs) | 3 | Oximeter or chest strap only | Only people who feel well and want to |
| Moving on purpose | 3 in total | Not needed | Person 1 |
| Pressing too hard on purpose | 2 in total | Not needed | Person 1 |

Use at least two different phones over the whole study if possible.

## 6. Before the First Person

1. Run `npm run dev` on the development computer. Its firewall must allow TCP port 5173 from the local network.
2. Open `https://<lan-ip>:5173` on the phone in the same Wi-Fi and accept the certificate warning. Recordings are only saved from this address, not from the public website.
3. Do one test measurement. "Recording saved" must appear below the result.

## 7. Steps of One Recording

1. The person sits with both arms resting on a table, about at heart level. No talking or moving during the measurement.
2. Put on the reference device (other hand or arm).
   - **Oximeter:** wait about 10 s until its value is steady.
   - **Blood pressure monitor:** put on the cuff, but do not start it yet.
3. Tap **Measure** in the app.
   - **Blood pressure monitor:** press its START button now.
4. Place the fingertip gently over the camera and flash. The app waits up to 30 s for it.
5. Wait for the result of the app and the value of the reference device.
6. **Write the reference value on paper exactly as shown.** Do not round it, and do not change it because the app shows something else. The blood pressure is not written down.
7. Fill in the form below the result: heart rate, device, situation, person number, skin type. Then tap **Save details**. Person number, skin type and device are filled in already for the next recording, so **check them when the person changes**.
8. If the reference device showed an error or no value, leave the heart rate empty. Wait a few minutes before the next recording with a cuff.

A measurement without a result is recorded as well. It counts as "no result", so do not delete it.

## 8. Data

- Saved per recording: brightness values (`t, r, g, b, rStd, clipRatio`), date and time, phone and browser, the result of the app, reference value, situation, person number and skin type. **Never** pictures, video, names, birth dates or the blood pressure.
- Recordings stay in `datasets/raw/` on the development computer, which Git ignores. Reports with results per person stay there too (`datasets/raw/report/`), because the repository is public.
- The list that connects names and person numbers exists only on the signed paper forms, kept apart from the computer.
- **Deletion:** if a person asks for it, delete all `.csv` and `.json` files with their person number in `datasets/raw/`, and run `npm run validation` again.
- `docs/study/validation-report.md` only contains results of groups, not of single people. Groups of fewer than 3 people are not shown separately, except the own recordings of stage A.

## 9. Analysis, Fixed in Advance

- `npm run validation` calculates everything (`research/validation.py`).
- **Compared value:** what the app showed on the screen at the time, not a later calculation.
- **Metrics:** MAE, RMSE, MAPE, Pearson r, bias and 95% limits of agreement (Bland–Altman, corrected for several recordings per person), share of measurements without a result, share of bad recordings that were caught. From 5 people on also a 95% interval of the MAE.
- **Left out:** only cancelled measurements and those without an app result stored, reference value, situation or person number. The report lists how many. **Never because of a large error.**
- **Tuning (T11.5):** people with **odd** numbers are for tuning, people with **even** numbers for the final test. All recordings of a person are on the same side. The even numbers are looked at once, after tuning. Person 1 therefore only counts for tuning.
- Without at least 5 people on each side the parameters are not tuned, because they would only fit those few people.

## 10. Changes

| Version | Date | Change |
|---|---|---|
| 0.1 | Phase 2 | Pilot version |
| 1.0 | 2026-12-15 | Stages, approval, blood pressure monitor, person number and skin type, analysis and split fixed in advance |
