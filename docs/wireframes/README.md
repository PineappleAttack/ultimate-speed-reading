# Wireframes (as built)

Low-fidelity wireframes of the main screens as implemented in the app (German UI, phases 0 to 11). They were skipped in plan phase 1b and are drawn here from the code, so they document what exists, not what was planned. Orange numbers refer to the notes below. Dashed boxes are exercise-specific content or conditional elements.

| Screen | File | Source |
| --- | --- | --- |
| Dashboard ("Fortschritt") | [01-dashboard.svg](01-dashboard.svg) | `src/views/DashboardView.vue` |
| Exercise frame: intro, running, pause | [02-exercise-frame.svg](02-exercise-frame.svg) | `ExerciseView.vue`, `components/exercise/*` |
| Session player | [03-session-player.svg](03-session-player.svg) | `src/views/SessionView.vue` |
| Results | [04-results.svg](04-results.svg) | `components/exercise/ExerciseResult.vue` |
| Settings | [05-settings.svg](05-settings.svg) | `src/views/SettingsView.vue` |

## Screen notes

1. **Dashboard.** (1) Daily-goal ring, (2) streak, (3) gain versus the baseline test, (4) one recommended exercise or the due weekly test, (5) link to statistics. The home page (`/`) repeats most of this, see gap 1.
2. **Exercise frame.** (1) Intro with instructions, level, duration and warnings, (2) title, clock, pause and abort, (3) progress bar, (4) exercise stimulus area, (5) pause overlay (also shown on tab switch). Flow: intro, countdown, run, quiz for reading, result. The frame hides the main navigation.
3. **Session player.** (1) Step progress, (2) 15 s break before each step except the first, (3) skip the break, skip the step or stop, (4) finish screen.
4. **Results.** (1) Score out of 100, (2) pass/fail and level change, (3) exercise-specific metrics, (4) repeat or continue (back to the session when in one).
5. **Settings.** (1) Display, with live preview, (2) training, (3) data export, import and wipe.

## Usability gaps

Found by reading the code against the app's own goals. Not checked on a device or with users.

1. **Home and dashboard overlap.** `/` ("Start") and `/dashboard` ("Fortschritt") show the same goal ring, gain and recommendation. The navigation has six items, so two near-duplicate pages add noise. Consider merging them or giving the dashboard a distinct job.
2. **Abort has no confirmation.** "Abbrechen" sits next to "Pause" in the run bar and ends the run immediately. A mis-tap on a 3 to 4 minute exercise, or on a plan step, loses the run. Ask first, or offer it only from the pause overlay.
3. **Abort and Pause are both ghost buttons of equal weight** with no visual hint which one is destructive.
4. **Aborted session steps are silently kept.** Aborting inside a session returns to the break screen with the same step. There is no message that nothing was saved.
5. **The session player has no way back to the plan or the navigation** (bare layout). Leaving means "Sitzung beenden", whose label does not say whether progress is kept. Resuming exists on the home page only.
6. **Session break is a 15 s timer with no explanation.** The first step has no break, the others do, and the screen does not say why. A short eye-rest cue would explain it.
7. **Results give little next-step guidance.** Only the first reading test suggests a plan. Other results end in "Nochmal" and "Weiter", and "Weiter" always goes home outside a session.
8. **Stimulus area has no on-screen keyboard or gesture cue** during runs, and the clock is `aria-hidden`, so screen-reader users get no time feedback.
9. **Settings is one long page** with three cards and no section anchors. The font sliders and preview are good, but the training and data sections sit far below the fold on a phone. The destructive wipe button is a ghost button directly under import.
10. **Settings validation message is hard-coded German** ("Die Datei ist kein gültiges JSON"), so it will not follow the v1.1 English switch.
11. **Header nav wraps on narrow screens.** Six links plus the streak wrap into several rows (`flex-wrap`), pushing content down on phones. A bottom tab bar or a menu would suit mobile better.

The plan document itself is not in the repository, so gaps are judged against general usability, not line by line against the plan.

## Status after the navigation update

Fixed: 1 (dashboard merged into home, `/dashboard` redirects), 2 and 3 (abort asks first, red danger button, from the bar and the pause overlay), 5 (session has a "Zurück zum Plan" link and says that finished steps stay saved), 7 (results link to all exercises outside a session), 10 (settings message is translated), 11 (five-item nav; bottom tab bar on phones, settings gear and logo top right).

UI review pass: 6 (break screen explains the eye rest), 8 (clock is a labelled timer for screen readers) and 9 (jump chips at the top of settings, destructive buttons use the danger style) are addressed. Left open: 4 (a skipped or aborted step still has no explicit "nothing saved" message). The wireframe SVGs still show the old header and dashboard.
