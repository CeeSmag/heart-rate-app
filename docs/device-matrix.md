# Device Compatibility Matrix (T1.7)

Results on real phones. Version 1.0.0 was released with one iPhone tested. Two Android phones are still open.

## How to Test a Device

1. Open https://heart-rate-app-flax.vercel.app and make a measurement. The flash must turn on, and off again when the result appears, with Cancel and when the phone is locked.
2. The camera picture must fit into the circle, and *How it was calculated* must show it.
3. For the technical values open `/?debug=1`, tap **Start camera** and note the camera, the flash, the frames per second (at least 25) and whether a pulse is visible.
4. Add a row below.

## Results

| Device | OS | Browser | Torch Supported | Torch Lens Label | Timing Loop | Achieved FPS | Signal Visible | CSV Export | Status | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| *Android Phone 1 (TBD)* | Android 13+ | Chrome ≥ 120 | Pending | Pending | Pending | Pending | Pending | Pending | ⬜ Pending hardware test | Primary target |
| *Android Phone 2 (TBD)* | Android 13+ | Chrome / Samsung Internet | Pending | Pending | Pending | Pending | Pending | Pending | ⬜ Pending hardware test | Multi-lens check |
| iPhone with triple camera | iOS 18.7 | Firefox 162 (WebKit) | ✅ Yes | Back Triple Camera | rVFC | 30.0 | ✅ Yes (80 BPM, SQI 0.91) | Saved by the development recorder | ✅ Works | 2026-12-15 and 16, tested with `/?debug=1` and the app itself. Picture fits the circle, flash turns off with the result. `mediaTime` stays 0 for camera streams, so frames are timed by `captureTime` |

## Known Browser API Baseline (Pre-Test Reference)

| Platform / Browser | `getUserMedia` (rear) | `torch` constraint | `requestVideoFrameCallback` | Expected Tier |
|---|---|---|---|---|
| Android Chrome ≥ 120 | ✅ Supported | ✅ Supported (main wide lens) | ✅ Supported | **Primary** |
| Android Edge / Samsung Internet | ✅ Supported | ✅ Supported (Chromium-based) | ✅ Supported | **Primary** |
| iOS Safari 17+ | ✅ Supported | Depends on the version. Works on iOS 18.7 (see above), otherwise the app measures without the flash and says so | ✅ Supported (15.4+) | **Best-effort (ambient-light fallback)** |
| Desktop Chromium (test/debug) | ✅ Webcam / fake `.y4m` | ❌ Typically unsupported | ✅ Supported | **Dev / E2E testing** |
