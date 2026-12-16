# Datasets (`datasets/`)

Recordings used to develop the calculation and to test its accuracy.

## Directory Layout

- `datasets/raw/` — **Git-ignored** raw CSV recordings (`t,r,g,b,rStd,clipRatio`) captured by the development recorder. Kept out of Git by default for participant privacy. Each recording has a `.json` file with its details, and `raw/index.csv` lists them in the same format as `index.csv`. It is rebuilt from the `.json` files at every save, so to remove a recording, delete its `.csv` and `.json`, and edit details in the `.json`, not in `raw/index.csv`.
- `datasets/synthetic/` — 26 generated recordings, 20 clean and 6 bad on purpose. The accuracy test (`npm run accuracy`), the notebooks of P2 and the comparison with Python use them.
- `datasets/index.csv` — Index of the committed recordings, mapping each CSV file to its reference heart rate and session metadata.

## Public Recordings (`datasets/public/`)

Recordings of other research groups, used to test the calculation (`docs/algorithm/public-data-results.md`). **Git-ignored**, because they are big and have their own licences. To repeat the test, unpack each download so that its files are in the folder of the table, then run `npm run accuracy:public`.

| Folder | Source | Licence | Cite |
|---|---|---|---|
| `public/butppg/data/` | <https://physionet.org/content/butppg/2.0.0/> (87 MB) | CC BY 4.0 | Nemcova A. et al. (2024), *Brno University of Technology Smartphone PPG Database (BUT PPG)*, version 2.0.0, PhysioNet, doi:10.13026/tn53-8153 |
| `public/oximetry/data/` | <https://github.com/ubicomplab/oximetry-phone-cam-data> | MIT | Hoffman J. S. et al. (2022), *Smartphone camera oximetry in an induced hypoxemia study*, npj Digital Medicine 5:146 |
| `public/welltory/data/` | <https://github.com/Welltory/welltory-ppg-dataset> | CC0 | Neshitov A. et al. (2021), *Wavelet Analysis and Self-Similarity of Photoplethysmography Signals for HRV Estimation and Quality Assessment*, Sensors 21:6798 |

## CSV Schemas

### Recording CSV (`*.csv`)

| Column | Type | Units / Range | Description |
|---|---|---|---|
| `t` | float | ms | Time of the picture, always rising. Only differences matter, because the clock depends on the browser |
| `r` | float | 0–255 | Mean red intensity over centre 50% ROI (64×64) |
| `g` | float | 0–255 | Mean green intensity over ROI |
| `b` | float | 0–255 | Mean blue intensity over ROI |
| `rStd` | float | 0–128 | Spatial standard deviation of red channel over ROI |
| `clipRatio` | float | 0–1 | Fraction of ROI pixels with `R >= 250` |

### Index CSV (`datasets/index.csv`)

| Column | Description |
|---|---|
| `file` | Relative path from `datasets/`, e.g. `synthetic/syn_01_rest_56bpm.csv` |
| `ref_bpm` | Heart rate of the reference device at the same time, empty if there was none. For generated recordings the true one |
| `device` | Name of the camera, which often contains the phone, e.g. `iPhone Back Triple Camera`, or e.g. `synthetic-android-30fps` |
| `condition` | `rest`, `post-exercise`, `bad-motion`, `bad-pressure`, `bad-saturated`, `bad-lowfps` |
| `skin_tone` | Fitzpatrick scale `I`–`VI` |
| `quality_label` | `clean` or `bad` |
| `source` | `real` (a person) or `synthetic` (generated) |

## Consent, Privacy & Anonymisation

1. **Never commit recordings of people.** The repository is public, and `datasets/raw/` is ignored in `.gitignore`.
2. **Use person numbers only** (1, 2, …). Do not include participant names, dates of birth, or device serial numbers.
3. **Only 1D ROI aggregates** (`t,r,g,b,rStd,clipRatio`) are stored — never video frames or images of fingers.
4. Participants can have their recordings deleted, see the [validation protocol](../docs/study/validation-protocol.md).

## Generated Recordings

This writes the 26 generated recordings and `index.csv` again, always with the same values:

```bash
research/.venv/bin/python research/generate_synthetic_dataset.py
```
