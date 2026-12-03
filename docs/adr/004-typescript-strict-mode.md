# ADR-004: TypeScript Strict Mode for Numeric and Pipeline Code

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

Signal processing code relies heavily on array indexing, typed arrays (`Float64Array`, `Float32Array`, `Int32Array`), units (Hz, ms, s, BPM), and discriminated union state transitions. Silent `undefined` reads from out-of-bounds array indexing or implicit `any` conversions are common sources of hard-to-diagnose `NaN` propagation in JavaScript DSP code.

## Decision

Write the entire application in **TypeScript 5+ / 6+** with strict compiler settings enabled:

- `"strict": true`
- `"noUncheckedIndexedAccess": true`
- `"noImplicitOverride": true`
- `"noFallthroughCasesInSwitch": true`
- `"verbatimModuleSyntax": true`

Enforce layer import boundaries via ESLint (`eslint.config.js`) so `src/core/` cannot import browser globals or UI/service layers.

## Consequences

- **Positive:** Eliminates whole classes of off-by-one `NaN` bugs and accidental DOM coupling in `src/core/`; makes refactoring and worker protocol changes safe.
- **Negative:** Slightly more explicit guards when indexing typed arrays (`arr[i] ?? 0`), which is a worthwhile trade-off for numeric reliability.
