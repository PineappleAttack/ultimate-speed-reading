# AGENTS.md

Instructions for AI coding agents (Claude Code, Codex and others) working in this repository. `CLAUDE.md` only imports this file, so edit rules here.

## What this is

Ultimate Speed Reading: an offline-capable single-page app (Vue 3, Vite, Pinia, vue-router with hash routing, vue-i18n) for speed reading, eye and memory training, plus the Lesehelfer (read your own text with aids). No backend, no tracking, no cookies. All data stays in the browser (IndexedDB / localStorage). UI languages: German (default) and English.

## Commands

```sh
npm install
npm run dev               # dev server
npm run lint              # ESLint (flat config)
npm run validate-content  # checks public/content/de and /en
npm test                  # Vitest unit + component tests
npm run coverage          # same, with the coverage gate (90% lines/functions/statements, 80% branches on src/core and src/engines)
npm run build
npm run ci                # lint, validate-content, tests, build
npm run e2e               # Playwright (first time: npx playwright install chromium)
```

Run a single test: `npx vitest run tests/unit/core.test.js` (add `-t "name"` to filter). Before finishing a change, run `npm run ci`.

## Layout

- `src/core`: pure logic and composables (scheduler, text/LIX, WPM, scoring, staircase, weekly plan, achievements, progress stats, storage, backup encryption). `src/core/helper` holds Lesehelfer import (PDF parsing runs in a Web Worker), the saved text library and reader model.
- `src/engines`: pure logic shared by several exercises.
- `src/exercises/registry.js`: one definition per exercise (id, category, levels, scoring). Views live in `src/exercises/{reading,eye,memory}`.
- `src/stores`, `src/views`, `src/components`, `src/router`, `src/i18n`, `src/data/plans.js`.
- `public/content/{de,en}`: texts, word lists, sentences.
- `tests/unit`, `tests/component`, `tests/e2e`.

## Conventions

- JavaScript (ES modules, no TypeScript; `jsconfig.json` has `checkJs`). Use the `@/` alias for `src/`.
- Style is enforced by ESLint: 2 spaces, single quotes, semicolons, trailing commas in multiline. LF line endings, final newline (`.editorconfig`).
- Put logic in `src/core` or `src/engines` as pure, tested functions and keep Vue components thin. New code there must keep the coverage gate green.
- Every user-visible string goes into both `src/i18n/de.json` and `src/i18n/en.json`; `tests/unit/i18n.test.js` checks they match. Never hard-code UI text.
- Accessibility is tested (`tests/unit/a11y.test.js`): keep labels, focus handling, reduced-motion and the contrast theme working.
- Imported backups are untrusted input: extend the validation in `src/core/storage.js` (and `backupCrypto.js`) with tests when the format changes. Settings are not exported.
- Service worker: pdf.js and OpenDyslexic are excluded from the precache and cached at runtime (`vite.config.js`). Keep new large optional assets out of the precache the same way.
- `npm run build:single` makes a single-file build (`vite.single.config.js`, stubs in `src/single`); keep it working when adding workers or PWA code.
- Privacy is a feature: do not add network calls, analytics, cookies or third-party requests. The CSP uses `connect-src 'self'`. User-imported texts must stay out of scores and, by default, out of the JSON backup.
- The registry currently holds 44 exercises (9 reading, 21 eye, 14 memory); update the counts in `README.md` when it changes. Adding an exercise: add its definition to `registry.js`, a view in the matching folder, i18n keys in both languages, and tests.
- Adding content: files are named `<id>.json`, listed in the language's `index.json`, and must pass `npm run validate-content` (word counts, question counts, LIX bands). Texts must be self-written or public domain, with `source` set.
- The eye comfort breaks (E15 to E19) make no claim to improve eyesight; keep wording that way.

## Git and CI

- Work on a feature branch and open a pull request into `main`; do not push to `main` directly.
- CI (`.github/workflows/ci.yml`) runs lint, content validation, coverage, build and e2e. `deploy.yml` publishes to GitHub Pages from `main`.
- The repository uses the SHA-256 git object format. The workflows check out with a custom step because `actions/checkout` assumes SHA-1; do not replace it.
- `docs/plan-lesehelfer.md` is the design record for the Lesehelfer; update it when behaviour changes.
- Do not skip or delete failing tests to get green; fix the cause. Do not commit secrets, `node_modules`, `dist`, `coverage` or Playwright output.
