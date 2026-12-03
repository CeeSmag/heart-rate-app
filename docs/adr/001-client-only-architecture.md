# ADR-001: Client-Only Architecture (No Backend)

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

The application processes live fingertip video from a smartphone camera to estimate heart rate (BPM) and stores measurement history. Biometric and health-related readings are sensitive personal data (special category under GDPR / KVKK). Operating a backend server would add hosting cost, network latency, authentication complexity, and regulatory/privacy risk.

## Decision

Build the application as a **100% client-side Single Page Application (SPA) / Progressive Web App (PWA)** hosted on static HTTPS storage (Netlify). All video frame reduction, signal processing (DSP), and measurement history storage (`IndexedDB`) execute exclusively on the user's device. Zero video frames, signals, or biometric results are transmitted over the network.

## Consequences

- **Positive:** Privacy by design; zero server operating cost; works offline once installed; minimal latency; simplified threat model.
- **Negative:** No cross-device history sync; cannot collect telemetry or raw signals automatically without explicit user export (CSV in debug mode).
