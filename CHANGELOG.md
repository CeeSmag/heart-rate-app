# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the versions follow [Semantic Versioning](https://semver.org/). The calculation has its own version, which is saved with every result.

## [1.0.0] - 2026-12-16

First release. Algorithm version 1.2.0.

### Added

- Heart rate from the rear camera and the flash in about 25 seconds, calculated on the phone. No account, and nothing is uploaded.
- Live view with the pulse wave, signal quality and hints, and a confidence for every result. Bad signals lead to tips instead of a number.
- *How it was calculated*: every image processing technique of the measurement with the user's own data, and with its section and page in *Digital Image Processing* by Gonzalez & Woods.
- Saved results with a trend, CSV export and deletion.
- Guide, About page, English and Turkish.
- Works offline and can be added to the home screen.
- Python reference of the calculation, tests that compare both, and an accuracy test on public recordings.

### Known limits

- Not a medical device, and not validated in a study of its own. See [Results](./README.md#results).
- Used on one real phone so far, an iPhone. Android phones were only simulated.
- Parts of 10 seconds with a bad signal are not always rejected.
- Heart rates of 30 BPM and less are shown doubled.
- Hardly tested with dark skin.

[1.0.0]: https://github.com/CeeSmag/heart-rate-app/releases/tag/v1.0.0
