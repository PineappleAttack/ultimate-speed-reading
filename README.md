# Ultimate Speed Reading

Ultimate Speed Reading combines speed reading drills, eye movement exercises, and memory training in one program. Read faster, understand more, and remember longer. Take a baseline test, follow a personalized plan, train with your own texts, and track your progress. Ideal for students, professionals, and book lovers.

Offline-capable single-page app (Vue 3, Vite, Pinia). No backend, no tracking, no cookies: all data stays in the browser. The UI is available in German and English (switch under Settings).

## Features

- **44 exercises** in three categories (see the table below), each with adaptive levels, instructions and a result screen.
- **Baseline test and training plans:** onboarding with a reading baseline (Transfer WPM, Escape or Skip leaves the intro), personalised plans, a resumable session player and a weekly test.
- **Adaptive weekly plan:** the next seven days build on the chosen plan and shift towards your weakest or most neglected area, with the reason shown for each choice. Eye work stays under the daily limit and rest days are built in.
- **Exercise catalog:** search, filter and pin favourite exercises (stars) to the top of their category.
- **Dashboard, statistics and achievements:** goal ring, streak, gain since baseline, recommendation, and charts for activity, score history, Transfer WPM, comprehension and category balance. Achievements are derived from stored results, so a restored backup brings them back.
- **Lesehelfer (reading helper):** read your own text with aids. Paste text or load a `.txt`, `.pdf`, `.epub` or saved web page (`.html`) file, then read it plain, one word at a time, in chunks, with a pacer bar, word highlight or column mode. The mode can be switched while reading and is remembered, as are speed and chunk size per mode. Imported texts go into a saved text library (with reading position) in the browser (IndexedDB) and are left out of the JSON backup unless you opt in. Reading time does not count toward the daily goal or any score. E-books are unpacked in the browser (DRM-protected files are refused) with a chapter menu. PDFs are text only (no scans/OCR, max 2000 pages) and are read in a Web Worker, with progress and a cancel button. The app never fetches URLs (CSP `connect-src 'self'`). Plan: [docs/plan-lesehelfer.md](docs/plan-lesehelfer.md).
- **Settings and data:** German and English UI; themes (auto, light, dark, sepia, high contrast); reader fonts including the dyslexia-friendly OpenDyslexic; opt-in daily reminder (in-app, optionally a browser notification); optional sound and vibration cues in the eye comfort breaks; JSON backup export/import with backup reminder, optionally encrypted with a passphrase (AES-256-GCM, PBKDF2; a lost passphrase cannot be recovered). Settings are not part of the backup. Imports are size- and shape-checked. Installable PWA that works offline.

| Category | Exercises |
| --- | --- |
| Reading (9) | R1 normal reading test (Transfer WPM), R2 RSVP, R3 chunks, R4 pacer, R5 column, R6 subvocalization breaker, R7 wide groups, R8 no looking back, R9 two lines at once |
| Eyes (21) | E1 Schulte table, E2 saccade jumps, E3 smooth pursuit, E4 lying eight, E5 peripheral flash, E6 word pyramid, E7 zig-zag, E8 focus shift, E9 letter search, E10 steady gaze, E11 ring span, E12 clock jumps, E13 gap ring, E14 double task, E15 palming, E16 swinging, E17 shifting, E18 blinking, E19 near and far, E20 line return sprint, E21 jump targets (E15 to E19 are comfort breaks, no claim to improve eyesight) |
| Memory (14) | M1 digit span, M2 word recall, M3 memory pairs, M4 N-back, M5 Simon sequence, M6 Corsi blocks, M7 flash sentence, M8 story details, M9 calculate and remember, M10 names and numbers, M11 pattern grid, M12 box updating, M13 place memory, M14 order memory |

**Content** (all self-written unless noted): German has 12 baseline texts, 35 training texts (including Goethe excerpts from Projekt Gutenberg-DE, public domain) and 10 stories. English has 6 baseline texts, 17 training texts and 6 stories. Both languages have word lists and sentences.

**Still to do:** operator details in the legal pages, real-device checks, and recalibration after user tests.

## Develop

```sh
npm install
npm run dev            # dev server
npm run lint
npm run validate-content
npm test               # unit and component tests
npm run coverage       # coverage gate on src/core and src/engines (90% lines/functions/statements, 80% branches)
npm run build
npm run build:single   # single-file build into dist-single/
npm run ci             # lint, validate-content, tests, build
```

End-to-end tests use Playwright (`npm run e2e`, specs in `tests/e2e`). The first time, run `npx playwright install chromium`.

## Layout

- `src/core`: scheduler, text/LIX, WPM, scoring, staircase, weekly plan, achievements, progress stats, storage (IndexedDB), backup encryption, composables
- `src/core/helper`: Lesehelfer text import (txt, pdf in a worker, epub, html), saved text library and reader model (pure, tested)
- `src/engines`: pure logic shared by exercises (RSVP schedule, grid, span, recall, ...)
- `src/exercises`: `registry.js` (one definition per exercise) plus one Vue view per exercise in `reading/`, `eye/`, `memory/`
- `src/stores`: Pinia stores (settings, progress, session, helper)
- `src/views`, `src/components` (charts, common, exercise, helper, layout), `src/router`: pages (hash routing) and UI
- `src/i18n`: `de.json` and `en.json`
- `src/data/plans.js`: training plans
- `public/content/{de,en}`: texts, word lists and sentences, checked by `scripts/validate-content.mjs`
- `tests/unit`, `tests/component` (Vitest), `tests/e2e` (Playwright)
- `src/single`: stubs for the single-file build
- `docs`: Lesehelfer plan, wireframes, logo

See [AGENTS.md](AGENTS.md) for contributor and coding-agent guidance (`CLAUDE.md` imports it).

## Privacy and security

- No backend, analytics, cookies or third-party requests. The Content-Security-Policy in `index.html` sets `connect-src 'self'`, `object-src 'none'` and `form-action 'none'`; fonts are bundled.
- Your own texts stay out of scores and, by default, out of the backup.
- Backups and imports are validated (version, types, size limits) before anything is stored.

## Offline and caching

The service worker (vite-plugin-pwa) precaches the app shell and content. pdf.js (about 1.7 MB) and the OpenDyslexic font (about 115 kB) are left out of the precache and cached on first use, so installing stays small and PDF import and the font still work offline afterwards.

## Deploying to GitHub Pages

The workflow `.github/workflows/deploy.yml` builds and publishes the app on every push to `main` and when a version tag is pushed.

1. In the repository go to Settings, Pages, and set "Source" to "GitHub Actions".
2. Merge to `main`, or tag a release and push the tag: `git tag v1.0.0 && git push origin v1.0.0`. Tag deploys need a rule for the tag pattern `v*` under Settings, Environments, github-pages, Deployment branches and tags.
3. The workflow lints, validates the content, runs the unit tests with coverage, builds, and deploys. The address is shown in the workflow run and under Settings, Pages.

The build uses relative paths and hash routing, so it works under `https://<user>.github.io/<repo>/` without further settings. Fill in the operator details in the Imprint and Privacy pages (`src/i18n/de.json`) before the first public release.

Lighthouse on a local production build (mobile profile): Performance 95 to 97, Accessibility 100, Best Practices 100, SEO 91.
