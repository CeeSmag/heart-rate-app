# Pilot Validation Protocol (T2.1)

> **Version:** 0.1 (Pilot — Phase 2 Data Collection)
> **Scope:** Educational / wellness algorithm prototyping and parameter tuning. Not a clinical trial.

## 1. Purpose

Collect a small, labelled pilot dataset (≥ 20 full measurements, about 24 s each) using the development recorder (`/?debug=1`) alongside a simultaneous reference heart-rate monitor so that the algorithm can be checked and tuned on real signals (T2.3, done together with P11).

## 2. Reference Device

- **Primary reference:** Fingertip pulse oximeter (e.g., standard SpO₂/PR meter) worn on the **contralateral** hand (index or middle finger).
- **Alternative reference:** Chest-strap ECG (e.g., Polar H10) paired via BLE.
- Record the stable reference BPM displayed during the second half of the measurement (or the average of readings taken at `t = 10 s, 15 s, 20 s`).

## 3. Recording Conditions

Target at least **20 sessions** (one full measurement each) spanning:

| Condition | Target Share | Description |
|---|---|---|
| `rest` | ~50% (≥ 10) | Seated quietly for ≥ 2 min prior; relaxed hand on table; gentle fingertip pressure covering both rear camera and torch |
| `post-exercise` | ~25% (≥ 5) | Immediately after 60 s of brisk walking, stairs, or jumping jacks (elevated HR 100–160 BPM) |
| `bad-motion` | ~15% (≥ 3) | Deliberate finger wobble / hand movement during recording (expected to be rejected by SQI) |
| `bad-pressure` | ~10% (≥ 2) | Pressing too firmly (blanching / sensor saturation) or partial lens coverage (expected to be rejected) |

Use at least **2 distinct smartphones** when available, and note approximate Fitzpatrick skin tone category (`I–VI`) to monitor signal modulation depth across skin tones.

## 4. Recording Procedure (Per Session)

1. On the development computer, run `npm run dev`. Its firewall must allow TCP port 5173 from the local network.
2. Place the reference pulse oximeter on the non-dominant hand and wait ~10 s for a steady reading.
3. On the test phone (same Wi-Fi), open `https://<lan-ip>:5173/?debug=1` (the normal app at `/` records as well) and accept the certificate warning.
4. Tap **Start camera**, then rest the dominant index fingertip gently over both the camera lens and the flash until **Finger** says `yes`.
5. Hold still and breathe normally (unless recording a deliberately bad session). The measurement ends by itself after 23 s of steady finger contact, or after 60 s in total. Cancelled and failed measurements are saved too.
6. Note the reference BPM on the pulse oximeter during the recording.
7. The recording is saved to `datasets/raw/` by itself. Enter the reference BPM and the situation, then tap **Save details**.

## 5. Informed Consent, Anonymisation & Ethics

- **Informed consent:** Every volunteer must be told that this is a non-medical educational project, that only aggregate ROI brightness values (`t, r, g, b, rStd, clipRatio`) are saved (no video or images), and that they may stop or request deletion at any time.
- **Anonymisation:** Never store names, emails, birthdates, or identifiable metadata in filenames or `datasets/index.csv`. Use sequential anonymous session IDs (`s01`, `s02`, …).
- **Local storage & Git exclusion:** `datasets/raw/` is listed in `.gitignore` so personal biometric recordings are never accidentally pushed to a public repository.
- **Safety:** Limit continuous flashlight use to ≤ 60 s per session to avoid heat discomfort; stop immediately if the lens feels warm.

## 6. Pilot Success Criteria (P2 Exit Gate)

- Mean Absolute Error (**MAE**) ≤ **5.0 BPM** on all `clean` (`rest` + `post-exercise`) sessions.
- Deliberately `bad` sessions return `null` (rejected) or `low` confidence.
