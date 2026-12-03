# Device Compatibility Matrix (T1.7)

This matrix records real-phone test results from the P1 technical spike (`/spike/`).

## How to Test a Device

1. Open `https://<lan-ip>:5173/spike/` (or a Netlify preview URL) on the phone over HTTPS.
2. Tap **Start Rear Camera** and grant camera permission.
3. Check the **Track Capabilities & Settings** JSON for `"torch": true`.
   - If the default rear lens does not support torch on a multi-lens phone, tap **Auto-Select Torch Lens** and note which lens label succeeded.
4. Toggle **Torch: On**, place a fingertip gently over both the rear camera and flash, and verify:
   - Live FPS stays ≥ 25 FPS (and whether `rVFC` or `rAF` is active).
   - Mean R is ≥ 100, R/G ratio ≥ 2.0, clip ratio < 60%.
   - Periodic pulse waveform is visible on the live mean-R plot.
5. Tap **Record 30 s CSV** and verify the CSV downloads cleanly (`t,r,g,b,rStd,clipRatio`).
6. Lock the screen / switch tabs and verify the flashlight turns off immediately.

## Physical Device Test Results

> [!NOTE]
> Physical smartphone tests require manual verification on real hardware. Fill in the rows below after running `/spike/` on at least 2 Android phones and 1 iPhone (if available).

| Device | OS | Browser | Torch Supported | Torch Lens Label | Timing Loop | Achieved FPS | Signal Visible | CSV Export | Status | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| *Android Phone 1 (TBD)* | Android 13+ | Chrome ≥ 120 | Pending | Pending | Pending | Pending | Pending | Pending | ⬜ Pending hardware test | Primary target |
| *Android Phone 2 (TBD)* | Android 13+ | Chrome / Samsung Internet | Pending | Pending | Pending | Pending | Pending | Pending | ⬜ Pending hardware test | Multi-lens check |
| *iPhone (TBD, optional)* | iOS 17/18 | Safari | Pending (expected ❌) | N/A | Pending | Pending | Pending (ambient light) | Pending | ⬜ Pending hardware test | Secondary target (no-torch fallback) |

## Known Browser API Baseline (Pre-Test Reference)

| Platform / Browser | `getUserMedia` (rear) | `torch` constraint | `requestVideoFrameCallback` | Expected Tier |
|---|---|---|---|---|
| Android Chrome ≥ 120 | ✅ Supported | ✅ Supported (main wide lens) | ✅ Supported | **Primary** |
| Android Edge / Samsung Internet | ✅ Supported | ✅ Supported (Chromium-based) | ✅ Supported | **Primary** |
| iOS Safari 17+ | ✅ Supported | ❌ Inconsistent / unsupported in WebKit | ✅ Supported (15.4+) | **Best-effort (ambient-light fallback)** |
| Desktop Chromium (test/debug) | ✅ Webcam / fake `.y4m` | ❌ Typically unsupported | ✅ Supported | **Dev / E2E testing** |
