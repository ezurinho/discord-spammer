# Changelog

## 1.1.3 — 2026-12-13

- Add **PACE**: real sends in the last 60 seconds as twelve bars, next to the planned peak minute. A local soft cap of 20 per minute turns the bars red; the panel says it is not a Discord limit.
- Add a pace row to CHECK, with the plan peak and the same local cap.
- Cut the built userscript from 88,531 to 78,289 bytes. The build minifies the CSS and drops indentation and blank lines; the source stays readable.
- Add tests for the pace window, the empty state, the soft cap and the planned peak. 38 tests pass.
- Update README, VERIFY, RESEARCH-R52 and the Chromium check.

## 1.1.2 — 2026-12-13

- Add **RUNWAY**: a real plan of the current queue with sends, breaks and total time.
- Add **HOLD**: pause at the next safe point when the tab is hidden. The switch is on by default and never auto-resumes.
- Make the CADENCE chart accessible and useful: low, last, peak, bar titles and a full text summary.
- Add keyboard control to the tabs: Left/Right Arrow, Home and End with a roving tab index.
- Add the safety mode to CHECK and a next-step line for the first problem.
- Update the browser checks, tests and VERIFY guide. 32 tests pass.

## 1.1.1 — 2026-12-13

- Test the GitHub release check through fetch and Tampermonkey paths.
- Correct the banner: one on-demand release check, no chat data.

## 1.1.0 — 2026-12-13

- Add **CHECK**: a read-only setup report for installed version, newer release, browser, channel, queue and last error with a cause.
- Add **CADENCE**: a flat chart of the last 12 real gaps between sends, with the average.
- Ask GitHub for the latest release from Tampermonkey, with a 4 second timeout and a clear failure cause.
- Cover the saved-data doctor, version comparison, error causes and cadence with 10 new tests.

## 1.0.1 — 2026-12-13

- Keep live mode off after reload and pin a run to the channel path.
- Hold the remaining gap while paused.

## 1.0.0 — 2026-12-13

- First release: queue, templates, dry run, themes, log, import and export.
