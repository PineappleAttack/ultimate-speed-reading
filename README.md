# Ultimate Speed Reading

Ultimate Speed Reading combines speed reading drills, eye movement exercises, and memory training in one program. Read faster, understand more, and remember longer. Take a baseline test, follow a personalized plan, train with your own texts, and track your progress. Ideal for students, professionals, and book lovers.

Offline-capable single-page app (Vue 3, Vite, Pinia). No backend, no tracking, no cookies: all data stays in the browser. The UI is German in v1, English follows in v1.1.

## Status

MVP vertical slice (plan phases 0 to 3):

| Exercise | What it trains |
| --- | --- |
| R1 Normal reading test | Transfer WPM (main KPI), comprehension |
| R2 Word by word (RSVP) | Reading speed with an adaptive staircase |
| E1 Schulte table | Peripheral vision, eye control |
| M1 Digit span | Short-term memory, forward and backward |

Also in: onboarding, mini dashboard with Transfer WPM chart, settings (themes, reader typography), JSON export/import, 5 baseline texts and 11 training texts (5 self-written, 6 Goethe excerpts from Projekt Gutenberg-DE, public domain), PWA.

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

Cypress is installed for the E2E phase (`npm run e2e`), the binary download is skipped in CI for now (`CYPRESS_INSTALL_BINARY=0`).

## Layout

- `src/core`: scheduler, exercise state machine, text/LIX, WPM, scoring, staircase, storage
- `src/engines`: pure logic shared by exercises (RSVP schedule, grid, span)
- `src/exercises`: registry plus one view per exercise
- `public/content/de`: German texts, checked by `scripts/validate-content.mjs`
