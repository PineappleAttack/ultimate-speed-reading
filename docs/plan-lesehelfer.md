# Plan: "Lesehelfer" (reading helper mode)

Status: release 1 (phases 12 to 15, 17, 18) and release 2 (`.epub`, phase 16) are implemented. Continues the phase numbering of the original plan (phases 0 to 11 are done).

## 1. Goal and what changes

Today the app trains with its own curated texts (`public/content/de`). The Lesehelfer is a second mode: the user brings **their own text** (paste, `.txt`, `.epub`) and reads it with speed-reading aids. It is a reading tool, not an exercise: no quiz, no level staircase, no score.

**Change to the original plan:** "upload own texts" was a v1 non-goal. This plan lifts it for the Lesehelfer only. Training exercises (R1 to R6, plans, weekly test, Transfer WPM) keep using curated content, because their scoring depends on a known LIX and validated questions. User texts never feed the KPIs. README and About text ("train with your own texts") already promise this, so the docs get aligned.

## 2. Aids to offer

All aids reuse existing engines; speed and style are adjustable live (reuse `liveSpeed.js` and `SpeedControl.vue`, 100 to 1200 WPM, step 25).

| Aid | Built on | Notes |
| --- | --- | --- |
| RSVP (one word) | `RsvpEngine.buildRsvpSchedule`, `RsvpReading.vue` | Punctuation pauses are already in the engine. Optional ORP highlight (new, small). |
| Chunking (2 to 4 words) | same, `chunkSize` | Chunks follow sentence and clause ends (already handled by `chunk`). |
| Pacer / guide | `PacerReading.vue` | Moves a bar line by line over the formatted text. Variant: highlight 1 to 3 words instead of a line. |
| Column mode | R5 (`params.column`) | Narrow centred column to cut eye travel. |
| Plain reader | `TimedReader.vue` | No aid, only reading settings and progress. Doubles as the baseline for the speed gain. |

**Mode selection:** the reader has a mode switcher (segmented control, keys `1` to `6`), so the user can change the mode at any time without losing the position (position is a word index, shared by all modes). The last mode and its options (speed, chunk size, highlight width) are remembered in settings, per mode for speed and chunk size, plus a global default mode. The library can also remember the last mode per text.

Modes offered (first release):

1. **Plain** (no aid, normal scrolling text).
2. **One word at a time** (RSVP, optional ORP highlight).
3. **Chunks** (2 to 4 words, chosen by the user).
4. **Pacer bar** (line by line, bar over the full text).
5. **Word highlight** (1 to 3 words are highlighted in the running text, the rest stays visible; softer than the bar).
6. **Column mode** (narrow column, can be combined with pacer or highlight).

Later ideas, not in the first release: bionic-style bold word beginnings, fade of already-read lines, two-line RSVP ("previous and next word" faintly visible), metronome tick.

Common controls: play/pause, speed, chunk size, rewind by sentence or paragraph, jump via a progress bar and chapter list (epub), "ramp up" (start 20 percent slower, reach the target in about 30 s).
Not in scope: subvocalization breaker (R6, needs audio and a task), anything flashing.

## 3. Input handling

New pure module `src/core/import/` (no DOM, fully unit-testable). Output is always one document: `{ id, title, lang, chapters: [{ title, text }], wordCount, source }`.

- **Paste:** textarea, normalise line breaks, collapse hyphenation at line ends (`-\n` followed by lowercase), keep blank lines as paragraphs. Title defaults to the first words.
- **.txt:** read as `ArrayBuffer`, detect BOM (UTF-8, UTF-16 LE/BE), try strict UTF-8 via `TextDecoder('utf-8', { fatal: true })`, fall back to `windows-1252` (typical for old German files). Show a "wrong characters?" switch to retry with another encoding.
- **.epub (second release, not in v1):** it is a zip of XHTML. Parse client-side: unzip (small dependency such as `fflate`, lazy-loaded so the main bundle does not grow), read `META-INF/container.xml`, then the OPF (metadata, manifest, spine), then each spine item with `DOMParser`. Take text from `p, h1-h6, li, blockquote`, skip `script, style, nav`, and use the nav/NCX for chapter titles. Never insert epub HTML into the page (text only), so no XSS. Refuse DRM-protected files (`encryption.xml` with non-font entries) with a clear message. Images, footnote layout and tables are dropped.
- **Limits:** file size 20 MB, unzipped epub 100 MB (zip-bomb guard), text 2 million characters (about 350k words) per document. Parse in a Web Worker for files over about 1 MB so the UI stays responsive, with a progress indicator. Errors are German and specific ("Datei ist kein gültiges EPUB", "DRM-geschützt").
- **Language:** guess `de` or `en` from stopwords (used for `lang` attribute and hyphenation). Can be changed by the user.
- **Not now:** PDF (layout extraction is unreliable), URLs (needs network, breaks "offline and private"), `.docx`.

## 4. Privacy

- Everything is processed and stored in the browser. No upload, no server, no analytics, no network request carries text. A unit/e2e test asserts that importing causes no fetch.
- Texts are copyrighted material owned by the user; the app only keeps a local copy. The Privacy page gets a paragraph (what is stored, how to delete it).
- Texts are **excluded from the JSON export by default** (size, and users may not want books in a backup file). Export offers an opt-in "include my texts". Import validates and size-checks them like results.
- "Delete all texts" button in Settings; "Delete all data" also clears them.
- Storage can be evicted (Safari): reuse `requestPersistence()` and show the existing backup reminder wording.

## 5. Storage

IndexedDB, same database `speedr`, **`DB_VERSION` 2** (new migration block `oldVersion < 2` in `db.js`):

- `texts` store: `{ id, title, lang, source, addedAt, wordCount, chapters }`, index on `addedAt`. Large bodies live here, never in localStorage.
- `readingProgress` store: `{ textId, chapter, wordIndex, wpm, mode, updatedAt, wordsRead, msRead }`. Written throttled (about every 5 s and on pause or leave). Position is stored as a word index, which is stable across font and window changes.
- Settings (localStorage, `settings.js`): add `helperMode` (last used mode: `plain|rsvp|chunks|pacer|highlight|column`), `helperWpm`, `helperChunk`, `helperRamp`, `helperBreakMin`; speed and chunk size are stored per mode (for example `helperWpm: { rsvp: 300, chunks: 350, pacer: 300 }`) and merged over defaults like all other settings. Reader font, size, theme, line height and column width are reused as they are.
- `createResultStore` gets `addText`, `listTexts`, `getText`, `deleteText`, `getProgress`, `saveProgress`, with the same in-memory fallback when IndexedDB is blocked (then the UI says "texts are lost when you close the tab").
- Quota: warn above about 50 MB total, show size per text in the library, handle `QuotaExceededError` with a clear message.
- Reading sessions from the Lesehelfer are saved as lightweight **helper sessions** (words, minutes, avg WPM), separate from `results`, so Transfer WPM and the radar chart stay clean. They do **not** count toward the daily goal, streak or any KPI (decided).

## 6. UI and navigation

- New nav entry "Lesehelfer" next to Training in `AppHeader.vue`; routes `/helper` (library plus import), `/helper/read/:id` (`bare: true`, like `exercise`), lazy-loaded so the training bundle does not grow. The onboarding guard lets it through only after onboarding, like other views.
- **Library view:** drop zone and file button, paste area, list of texts (title, words, last position as percent, "continue"), delete, rename. Empty state explains the privacy promise in one line.
- **Reader view:** text area, bottom bar with mode picker, speed, chunk size, play/pause, progress and chapter menu; `Esc` or a visible button leaves. Space toggles play (existing `useKeyboard`), arrows change speed (existing behaviour in R2 to R5), `[` and `]` jump sentences.
- Reuse `ExerciseShell`/`CountdownOverlay` only if it fits; likely a slimmer `ReaderShell` is cleaner, since there is no intro, result or quiz.
- Optional end-of-chapter "recall prompt" (free thought, not scored) instead of a quiz.
- **i18n:** all strings in `de.json` and `en.json` under `helper.*`; the i18n test keeps both files in sync. The text's own language is separate from the UI language.
- **PWA/offline:** no new runtime caching needed; the epub worker and `fflate` are part of the precache via the existing `globPatterns`. Single-file build: the worker is inlined or the import falls back to the main thread; check `vite.single.config.js`.

## 7. Accessibility and health limits

- Text stays real DOM text in the pacer/column modes, with `lang` set, so screen readers and zoom work. RSVP and chunks are a visual aid: provide a "plain reader" alternative and an `aria-live="off"` display (live reading of single words would be unusable), plus the full text via a "show text" toggle.
- Honour `prefers-reduced-motion` and the in-app motion setting (`useReducedMotion`): the pacer jumps instead of animating, no smooth scroll.
- RSVP is **not** flashing in the photosensitivity sense at normal rates (word changes, no luminance flash), but fast changes can still bother some people. Keep the existing opt-in: above 600 WPM in RSVP or chunk mode requires `photosensitivityAccepted`, and the transition is a hard cut without fade or contrast flicker.
- Health: break reminder after `helperBreakMin` (default 20 min, 20-20-20 style hint, opt-out), `useWakeLock` while playing, never autoplay on open, fixed minimum contrast through the existing themes, large controls (44 px), full keyboard operation.
- Honest framing: speed-reading aids can raise speed but comprehension drops at high WPM. The reader shows a short note once ("Ab etwa 400 bis 500 WPM sinkt das Verständnis meist") and defaults to a conservative speed (start at the user's last Transfer WPM, else 250).

## 8. Tests

- **Unit (Vitest):** paste normalisation and de-hyphenation; encoding detection (UTF-8, UTF-8 BOM, UTF-16, windows-1252 with umlauts); epub parser on small fixture files (valid, multi-chapter, DRM, broken zip, zip bomb, empty); size and character limits; word-index to chapter mapping; schedule for a long text (no per-word allocation spikes, chunked build); progress save/restore; DB migration 1 to 2 keeps results.
- **Component:** library list, import error states, reader controls (speed, rewind, resume at saved position).
- **a11y tests:** extend `a11y.test.js` for the new views (labels, focus management on route change, reduced motion).
- **E2E (Playwright):** paste, read, leave, resume; load a `.txt` and a fixture `.epub`; reload offline; delete all texts; assert no network request during import.
- Coverage gate (90 percent for `src/core`) applies to the new import code.
- Fixtures: small public-domain epub (for example a Projekt Gutenberg title), generated broken variants.

## 9. Phases (rough order)

| Phase | Content | Size |
| --- | --- | --- |
| 12 | **Foundations:** `texts` and `readingProgress` stores (DB v2), store API with memory fallback, settings keys, i18n skeleton, route and nav entry | S |
| 13 | **Paste and .txt import**, library view, plain reader with progress and resume | M |
| 14 | **Mode framework and RSVP and chunk mode**: reader shell with mode switcher and remembered mode in settings; RSVP and chunks in the Lesehelfer (extract the player from `RsvpReading.vue` into a shared component without quiz), live speed, rewind, ramp-up | M |
| 15 | **Pacer, word highlight and column mode** (extract from `PacerReading.vue`), reduced motion, a11y pass | M |
| 16 | **.epub import, second release** (lazy `fflate`, worker, chapters, DRM and size guards) | M to L |
| 17 | **Privacy and data:** export opt-in, delete-all, privacy page text, quota messages, break reminders, speed note | S |
| 18 | **Polish and release checks:** e2e suite, Lighthouse, real-device checks (iOS Safari, Android Chrome), single-file build check, README update | S to M |

Release 1 is phases 12 to 15, 17 and 18 (paste and `.txt`, all modes). Release 2 is phase 16 (`.epub`) plus its tests and privacy text. Phase 17 and 18 are written so they can be re-run for release 2.

## 10. Risks

- **Epub variety:** many broken or odd files. Mitigate with a tolerant parser, fixtures from several tools, and a clear fallback message.
- **Performance and memory:** books of 100k+ words. Build schedules lazily in windows, not for the whole text; keep one chapter rendered at a time.
- **Storage eviction or quota** on mobile (Safari). Persistence request, size display, export option.
- **Timing accuracy** of RSVP on slow devices: reuse the scheduler's jitter stats; fall back to a coarser schedule when jitter is high.
- **Bundle and offline size:** keep epub code lazy; the zip library adds roughly 10 to 30 KB.
- **Copyright perception:** only local use; no sharing or cloud, stated on the privacy page.
- **Scope creep** into a full e-reader (highlights, search, sync). Explicitly out of scope.

## 10b. Implementation notes (release 1)

Where the build differs from the plan above:

- **Storage:** `texts` holds metadata only and a separate `textBodies` store holds the chapters, so the library list never loads whole books. `DB_VERSION` is 2 and the migration keeps all results (tested).
- **Pages:** the reader renders one page of about 400 words at a time and keeps the position as a word index, so a book of 100k words stays fast in every mode.
- **Column mode** is the pacer bar in a narrow column. **Word highlight** was added as a softer alternative to the bar.
- **Photosensitivity opt-in:** one word and chunk modes are capped at 600 WPM until the existing opt-in in settings is on.
- **Defaults taken for the open questions:** no speed-gain comparison and no comprehension check, German and English texts both work, 50 million characters as a warning (no hard limit), texts are not in the backup unless chosen, later-idea modes stay out.
- **Epub (release 2):** `fflate` is loaded lazily when a book is picked. A first pass reads only the zip's file list and refuses books that unpack to more than 100 MB; only the needed files are inflated afterwards. Parsing runs on the main thread and yields between chapters (a Web Worker has no `DOMParser`), with a progress percentage. Text is taken from `p`, headings, lists and similar blocks; scripts, styles, images, footnote asides and navigation are dropped, and no epub markup reaches the page. Chapter titles come from the EPUB 3 nav or the EPUB 2 NCX, then the first heading, then the number. Every chapter starts on a new page and the reader has a chapter menu. Files with `rights.xml` or encryption other than font obfuscation are refused as DRM.
- **Pause on hidden tab:** playback stops when the tab is hidden.
- **Library (release 3):** the list shows source type (pasted, text file, EPUB, PDF, HTML), word count, dates added and last read, and a progress bar. It is sorted by last read, with a "continue where you stopped" card for the latest unfinished text and a title filter from six texts on. The library holds at most 500 texts (the same limit as backup import); beyond that adding fails with a message. The position (word index) is saved per text as before. Logic lives in `src/core/helper/library.js`. Texts remain out of the JSON backup unless chosen, and imported backups pass the existing validation and limits.
- **PDF in a worker:** PDF text extraction runs in a same-origin module Web Worker (`src/core/helper/pdfWorker.js`, started by `pdfClient.js`) so large files do not freeze the page. The page shows progress and a cancel button (cancel terminates the worker). If no worker can start (single-file build, worker file not loadable) it falls back to the main thread. The CSP is unchanged (`worker-src 'self'` was already present).

## 11. Decisions and open questions

Settled:

- Reading time in the Lesehelfer does **not** count toward the daily goal or streak (was question 1).
- `.epub` import moves to the **second release**; release 1 is paste and `.txt` (was question 5).
- Reading modes are user-selectable in the reader, switchable at any time and remembered in settings (new requirement, section 2).

Still open:

1. Show a speed gain such as "plain reading vs aided reading"? It would need an optional comprehension check, which this plan leaves out.
2. German only for ORP and hyphenation rules, or also English texts from day one? (Proposal: both are read fine, hyphenation handling stays language-neutral.)
3. Text storage cap per user (50 MB warning only, or a hard limit)?
4. Include texts in the JSON backup by default for users who have only a few short texts?
5. Which of the "later ideas" modes (bionic, fade, two-line RSVP, metronome) are worth a follow-up?

## Encrypted backup (device to device)

The JSON backup can be encrypted with a passphrase (`src/core/backupCrypto.js`): PBKDF2-SHA-256 (600,000 iterations, random salt) derives an AES-256-GCM key, and the envelope header, salt and IV are bound as authenticated data. Own texts still go in only when the opt-in is on, so they are encrypted along with the rest. There is no server and no recovery: a lost passphrase means the file cannot be opened. Import decrypts first, then runs the same `validateImport` checks and size limits as a plain file. The preview shows new and already present results, and the user chooses merge (default) or replace. Replace swaps results and seen markers; own texts are always merged.

## Backup validation

`validateImport` (`src/core/storage.js`) checks an imported file strictly before anything is written: the top level must be a plain object with `schemaVersion` 1; results need a non-empty id (200 characters at most), a known exercise id from the registry, a timestamp between 1970 and 2100, and, when present, numeric `level`, `progressScore` and `durationMs` within fixed ranges and boolean `passed` and `repeated`. `raw` and `params` must be plain JSON with limited depth, node count and string length and without `__proto__`, `constructor` or `prototype` keys. The `seen` map and the texts are bounded too (entries, chapters, characters). Unknown top-level keys and unknown result fields are ignored, and `sanitizeResult` stores only the known fields. Errors come back as i18n keys (`settings.importError.*`), so the view translates them.

Settings are no longer part of the export. They are device-specific (notifications, sound, vibration), and import never restored them. Older backups that still have a `settings` key import normally; the key is ignored.
