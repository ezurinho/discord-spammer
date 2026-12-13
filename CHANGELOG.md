# Changelog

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
