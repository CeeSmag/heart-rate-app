# Contributing

## Start

Needs Node 22.19 or newer.

```bash
npm install
npm run dev
```

How to open the app on a phone is in the [README](../README.md#running-it).

## Rules

- **Layers:** `src/core` has no browser APIs, and each layer may only import certain others. ESLint checks this, the rules are in [docs/project/implementation-plan.md §3](../docs/project/implementation-plan.md).
- **Techniques from the book** go to `src/core/imageProcessing/`, one file each, named after the technique, with section and page at the top. Add them to `techniques.ts` and the README. Own methods go to `src/core/dsp/`.
- **Changes to the calculation** need a new `ALGORITHM_VERSION`, the same change in `research/reference_dsp.py`, new golden files (`research/export_golden.py`) and an accuracy that is not worse (`npm run accuracy`).
- **Texts** are in `src/ui/i18n/en.json` and `tr.json`, always both.
- **Recordings of people** are health data and never belong in the repository. `datasets/raw/` is ignored by Git. The public app must not send or store pictures or signals.

## Before a pull request

```bash
npm run ci
npm run test:e2e
```

- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/), for example `fix(ui): …`. A hook checks them.
- GitHub runs the same checks and Lighthouse. All must pass.
- Changes to camera, flash or screens should be tried on a real phone. The flash must turn off however a measurement ends.
