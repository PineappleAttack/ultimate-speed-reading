# Ultimate Speed Reading

Ultimate Speed Reading combines speed reading drills, eye movement exercises, and memory training in one program. Read faster, understand more, and remember longer. Take a baseline test, follow a personalized plan, train with your own texts, and track your progress. Ideal for students, professionals, and book lovers.

Offline-capable single-page app (Vue 3, Vite, Pinia). No backend, no tracking, no cookies: all data stays in the browser. The UI is available in German and English (switch under Settings). English content: 6 baseline texts, 12 training texts, 6 stories, word lists and sentences. All are self-written; public-domain excerpts (the German pool has Goethe) are still to come for English.

## Status

Phases 0 to 11 of the plan are in: all 9 reading, 19 eye and 14 memory exercises (the "must" set plus the "should" exercises E7 zig-zag, E8 focus shift, E9 letter search, E10 steady gaze, E11 ring span, E12 clock jumps, E13 gap ring, E14 double task, the relaxation breaks E15 palming, E16 swinging, E17 shifting, E18 blinking and E19 near and far (comfort breaks, no claim to improve eyesight), M7 flash sentence, M8 story details, M9 calculate and remember, M10 names and numbers, M11 pattern grid, M12 box updating, M13 place memory, M14 order memory), plus onboarding, dashboard (goal ring, streak, gain, recommendation), statistics with charts, training plans with a resumable session player and a weekly test, opt-in reminder, settings, JSON export/import with backup reminder and a PWA shell.

| Category | Exercises |
| --- | --- |
| Reading | R1 normal reading test (Transfer WPM), R2 RSVP, R3 chunks, R4 pacer, R5 column, R6 subvocalization breaker, R7 wide groups, R8 no looking back, R9 two lines at once |
| Eyes | E1 Schulte table, E2 saccade jumps, E3 smooth pursuit, E4 lying eight, E5 peripheral flash, E6 word pyramid |
| Memory | M1 digit span, M2 word recall, M3 memory pairs, M4 N-back, M5 Simon sequence, M6 Corsi blocks |

Content: 5 baseline texts and 11 training texts (5 self-written, 6 Goethe excerpts from Projekt Gutenberg-DE, public domain), one word list set.

**Lesehelfer (release 1):** paste a text or load a `.txt`, `.pdf`, `.epub` or saved web page (`.html`) file and read it with aids: plain, one word at a time, word chunks, pacer bar, word highlight and column mode. The mode can be switched while reading and is remembered, as are speed and chunk size per mode. Texts and reading position stay in the browser (IndexedDB); they are left out of the JSON backup unless you opt in. Reading time does not count toward the daily goal or any score. E-books are unpacked in the browser (DRM-protected files are refused), with a chapter menu. PDFs (text only, no scans/OCR, max 2000 pages) and saved web pages are also read in the browser; the app never fetches URLs (CSP `connect-src 'self'`, no third-party proxy). Plan: [docs/plan-lesehelfer.md](docs/plan-lesehelfer.md).

Still to do: operator details in the legal pages, real-device checks, and recalibration after user tests (phase 3b).

## Develop

```sh
npm install
npm run dev            # dev server
npm run lint
npm run validate-content
npm test               # unit and component tests
npm run coverage       # core coverage gate (90%)
npm run build
npm run ci             # lint, validate-content, tests, build
```

End-to-end tests use Playwright (`npm run e2e`, specs in `tests/e2e`). The first time, run `npx playwright install chromium`.

## Layout

- `src/core/helper`: Lesehelfer text import and reader model (pure, tested)
- `src/core`: scheduler, exercise state machine, text/LIX, WPM, scoring, staircase, storage
- `src/engines`: pure logic shared by exercises (RSVP schedule, grid, span)
- `src/exercises`: registry plus one view per exercise
- `public/content/de`: German texts, checked by `scripts/validate-content.mjs`

## Deploying to GitHub Pages

The workflow `.github/workflows/deploy.yml` builds and publishes the app on every push to `main` and when a version tag is pushed.

1. In the repository go to Settings, Pages, and set "Source" to "GitHub Actions".
2. Merge to `main`, or tag a release and push the tag: `git tag v1.0.0 && git push origin v1.0.0`. Tag deploys need a rule for the tag pattern `v*` under Settings, Environments, github-pages, Deployment branches and tags.
3. The workflow lints, validates the content, runs the unit tests with coverage, builds, and deploys. The address is shown in the workflow run and under Settings, Pages.

The build uses relative paths and hash routing, so it works under `https://<user>.github.io/<repo>/` without further settings. Fill in the operator details in the Imprint and Privacy pages (`src/i18n/de.json`) before the first public release.

Lighthouse on a local production build (mobile profile): Performance 95 to 97, Accessibility 100, Best Practices 100, SEO 91.
