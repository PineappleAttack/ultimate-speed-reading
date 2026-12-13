# AGENTS.md

Instructions for AI coding agents working in this repository. [CLAUDE.md](CLAUDE.md) carries the same rules; keep both in sync.

## Project

Ultimate Speed Reading is an offline-capable single-page app (Vue 3, Vite, Pinia, vue-router with hash routing, vue-i18n) for speed reading, eye and memory training, plus the Lesehelfer for reading your own text with aids. No backend and no tracking: all data stays in the browser. UI languages are German (default) and English.

## Setup and checks

```sh
npm install
npm run dev               # dev server
npm run ci                # lint, validate-content, tests, build (run before finishing)
npm run coverage          # coverage gate: 90% lines/functions/statements, 80% branches on src/core and src/engines
npm run e2e               # Playwright; first time: npx playwright install chromium
npx vitest run tests/unit/core.test.js   # single test file
```

## Where things are

- `src/core`, `src/engines`: pure, tested logic. `src/core/helper`: Lesehelfer import and reader model.
- `src/exercises/registry.js`: exercise definitions; views in `src/exercises/{reading,eye,memory}`.
- `src/stores`, `src/views`, `src/components`, `src/router`, `src/i18n`, `src/data/plans.js`.
- `public/content/{de,en}`: texts, word lists, sentences.
- `tests/unit`, `tests/component` (Vitest), `tests/e2e` (Playwright).

## Rules

- Plain JavaScript with ES modules; import from `src` with `@/`.
- Follow ESLint (2 spaces, single quotes, semicolons, trailing commas) and `.editorconfig`.
- Keep logic in `src/core` or `src/engines` and test it; keep components thin.
- Add every UI string to both `src/i18n/de.json` and `src/i18n/en.json`.
- Keep accessibility working (labels, focus, reduced motion, contrast theme).
- Do not add network requests, analytics, cookies or third-party services. User-imported texts never feed scores.
- New content must pass `npm run validate-content` and be self-written or public domain.
- Do not claim the eye comfort exercises (E15 to E19) improve eyesight.
- Do not skip or delete failing tests to get green. Fix the cause.
- Do not commit secrets, `node_modules`, `dist`, `coverage` or Playwright output.

## Git

Use a feature branch and a pull request into `main`; do not push to `main`. The repository uses the SHA-256 object format, so the CI checkout step is custom: leave it as is. CI runs lint, content validation, coverage, build and e2e.
