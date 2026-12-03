# Pilot Validation Protocol (T2.1)

> **Version:** 0.1 (Pilot — Phase 2 Data Collection)
> **Scope:** Educational / wellness algorithm prototyping and parameter tuning. Not a clinical trial.

## 1. Purpose

Collect a small, labelled pilot dataset (≥ 20 recordings of 30 s each) using the P1 spike recorder (`/spike/`) alongside a simultaneous reference heart-rate monitor so that the Python reference DSP pipeline (`research/reference_dsp.py`) can be tuned and verified before porting to TypeScript.

## 2. Reference Device

- **Primary reference:** Fingertip pulse oximeter (e.g., standard SpO₂/PR meter) worn on the **contralateral** hand (index or middle finger).
- **Alternative reference:** Chest-strap ECG (e.g., Polar H10) paired via BLE.
- Record the stable reference BPM displayed during the middle 15–20 s of the 30 s recording (or average of readings taken at `t = 10 s, 20 s, 30 s`).

## 3. Recording Conditions

Target at least **20 sessions** (30 s each) spanning:

| Condition | Target Share | Description |
|---|---|---|
| `rest` | ~50% (≥ 10) | Seated quietly for ≥ 2 min prior; relaxed hand on table; gentle fingertip pressure covering both rear camera and torch |
| `post-exercise` | ~25% (≥ 5) | Immediately after 60 s of brisk walking, stairs, or jumping jacks (elevated HR 100–160 BPM) |
| `bad-motion` | ~15% (≥ 3) | Deliberate finger wobble / hand movement during recording (expected to be rejected by SQI) |
| `bad-pressure` | ~10% (≥ 2) | Pressing too firmly (blanching / sensor saturation) or partial lens coverage (expected to be rejected) |

Use at least **2 distinct smartphones** when available, and note approximate Fitzpatrick skin tone category (`I–VI`) to monitor signal modulation depth across skin tones.

## 4. Recording Procedure (Per Session)

1. Place the reference pulse oximeter on the non-dominant hand and wait ~10 s for a steady reading.
2. Open `/spike/` on the test phone over HTTPS, start the rear camera, select the torch-capable lens, and turn the torch **On**.
3. Rest the dominant index fingertip gently over both camera lens and flash until the live mean-R plot shows a visible pulse and `clipRatio < 0.6`.
4. Tap **Record 30 s CSV**. Hold still and breathe normally for 30 s (unless recording a deliberately bad session).
5. Note the reference BPM on the pulse oximeter during the recording.
6. When the CSV downloads (`ppg_spike_<timestamp>.csv`), save it into `datasets/raw/` with an anonymised filename (e.g., `s01_rest_dev1.csv`) and append a row to `datasets/index.csv`:
   ```csv
   file,ref_bpm,device,condition,skin_tone,quality_label,source
   s01_rest_dev1.csv,72,pixel7-chrome,rest,III,clean,real
   ```

## 5. Informed Consent, Anonymisation & Ethics

- **Informed consent:** Every volunteer must be told that this is a non-medical educational project, that only aggregate ROI brightness values (`t, r, g, b, rStd, clipRatio`) are saved (no video or images), and that they may stop or request deletion at any time.
- **Anonymisation:** Never store names, emails, birthdates, or identifiable metadata in filenames or `datasets/index.csv`. Use sequential anonymous session IDs (`s01`, `s02`, …).
- **Local storage & Git exclusion:** `datasets/raw/` is listed in `.gitignore` so personal biometric recordings are never accidentally pushed to a public repository.
- **Safety:** Limit continuous flashlight use to ≤ 60 s per session to avoid heat discomfort; stop immediately if the lens feels warm.

## 6. Pilot Success Criteria (P2 Exit Gate)

- Mean Absolute Error (**MAE**) ≤ **5.0 BPM** on all `clean` (`rest` + `post-exercise`) sessions.
- Deliberately `bad` sessions return `null` (rejected) or `low` confidence.
