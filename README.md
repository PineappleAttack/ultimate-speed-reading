# Ultimate Speed Reading

Ultimate Speed Reading combines speed reading drills, eye movement exercises, and memory training in one program. Read faster, understand more, and remember longer. Take a baseline test, follow a personalized plan, train with your own texts, and track your progress. Ideal for students, professionals, and book lovers.

Offline-capable single-page app (Vue 3, Vite, Pinia). No backend, no tracking, no cookies: all data stays in the browser. The UI is German in v1, English follows in v1.1.

## Status

Phases 0 to 10 of the plan are in: all 6 reading, 8 eye and 8 memory exercises (the "must" set plus the "should" exercises E7 zig-zag, E8 focus shift, M7 flash sentence, M8 story details), plus onboarding, dashboard (goal ring, streak, gain, recommendation), statistics with charts, training plans with a resumable session player and a weekly test, opt-in reminder, settings, JSON export/import with backup reminder and a PWA shell.

| Category | Exercises |
| --- | --- |
| Reading | R1 normal reading test (Transfer WPM), R2 RSVP, R3 chunks, R4 pacer, R5 column, R6 subvocalization breaker |
| Eyes | E1 Schulte table, E2 saccade jumps, E3 smooth pursuit, E4 lying eight, E5 peripheral flash, E6 word pyramid |
| Memory | M1 digit span, M2 word recall, M3 memory pairs, M4 N-back, M5 Simon sequence, M6 Corsi blocks |

Content: 5 baseline texts and 11 training texts (5 self-written, 6 Goethe excerpts from Projekt Gutenberg-DE, public domain), one word list set.

Still to do: operator details in the legal pages, more E2E coverage, real-device checks, Lighthouse, deploy (phase 11), and recalibration after user tests (phase 3b).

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

- `src/core`: scheduler, exercise state machine, text/LIX, WPM, scoring, staircase, storage
- `src/engines`: pure logic shared by exercises (RSVP schedule, grid, span)
- `src/exercises`: registry plus one view per exercise
- `public/content/de`: German texts, checked by `scripts/validate-content.mjs`
