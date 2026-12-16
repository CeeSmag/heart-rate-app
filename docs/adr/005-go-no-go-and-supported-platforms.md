# ADR-005: Go / No-Go & Supported Platforms

- **Status:** Accepted on 2026-12-16 for version 1.0.0, with one iPhone tested and Android still open (see *Update*)
- **Date:** 2026-12-03

## Context

The highest technical risk of a browser-based contact PPG heart-rate app is hardware access via Web APIs: specifically rear-camera selection on multi-lens smartphones, flashlight (`torch`) control through `MediaStreamTrack.applyConstraints`, and reliable per-frame timestamps via `requestVideoFrameCallback`.

Chromium-based browsers on Android (Chrome ≥ 120, Samsung Internet, Edge) expose the W3C Image Capture `torch` capability on the main wide rear camera, whereas iOS Safari / WebKit has historically lacked reliable `torch` constraint support in browser contexts.

## Decision

1. **Go (Provisional):** Proceed with the pure-web PWA implementation targeting **Chromium-based browsers on Android** as the primary platform. Final sign-off is gated on completing the physical phone matrix in `docs/study/device-matrix.md` (≥ 2 Android devices + 1 iOS device if available).
2. **Multi-lens strategy:** Open the default rear camera (`facingMode: 'environment'`); if `getCapabilities().torch` is falsy, enumerate rear `videoinput` devices and switch to the first rear lens reporting `torch: true`.
3. **iOS Safari strategy:** Support as **best-effort with graceful degradation** — detect `torch === 'unsupported'`, continue measurement with a clear on-screen prompt ("Flash not available. Measure near a bright lamp."), and cap confidence accordingly. A lightweight native wrapper (e.g., Capacitor) for full iOS AVFoundation torch/exposure control is deferred to the v1.1 backlog.
4. **Frame timing strategy:** Use `HTMLVideoElement.requestVideoFrameCallback` (`mediaTime * 1000`) when available, falling back to `requestAnimationFrame` + `performance.now()`, and always resample onto a uniform 30 Hz grid.

## Consequences

- **Positive:** Clear platform expectations; no native build pipeline needed for v1.0; safe degradation on unsupported devices.
- **Negative:** Users on iOS Safari need strong external ambient light for reliable readings until an optional native wrapper is added post-v1.0.
- **Follow-up:** Test two Android phones and add them to `docs/study/device-matrix.md`.

## Update (2026-12-16)

- The flash works on iOS 18.7 (tested in Firefox, which uses WebKit like every browser there). The ambient-light fallback is only needed where the browser has no `torch`.
- `mediaTime` stays 0 for camera streams in WebKit, so frames are timed by the first clock that advances.
- The planned check on three phones was not done before version 1.0.0. The release notes name this limit.
