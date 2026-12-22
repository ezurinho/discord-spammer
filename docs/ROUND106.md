# Round 106 - Start delay, clear queue and preview cache

Date: 2026-12-22. Scope: fix real bugs found in the 10/10 pass and cut
needless repaints. No new API call, no new storage key, no token read, no
change to sends, timing or the queue rules.

## What changed

- `src/core.js`:
  - `normalizeConfig` keeps an explicit empty messages list (`[]`, `''`
    or blank rows) as empty. A missing list or a broken one (over 2000
    characters, more than 50 rows) still falls back to the demo messages.
    An active template still fills the queue.
- `src/ui.js`:
  - `commitForm` saves an empty composer as an empty list. A non-empty box
    with broken text keeps the last good queue in storage.
  - The start delay wait moves STARTING to RUNNING before the hold check, so
    a run with a start delay no longer stops on STARTING. Pause and Resume
    during the delay still work.
  - `saveDraftFromQueue` wraps `parseMessages` in a try/catch and shows the
    real error in the notice. The dead `count > 50` branch is gone.
  - `checkChannel` and `useRecentChannel` store the channel info in
    `targetInfo`, so `{channel}` shows the name right after Check channel.
  - `firstChannel` holds the first rotation channel and its label for the
    preview and Next up.
  - `previewKey` and `refreshPreview`: `paintPreview` keeps its last render
    when the inputs did not change; `refresh preview` clears the key and
    renders again (new spintax picks).
  - `paintPreflight` keeps its last render keyed on the config, messages,
    slowmode, channel count and the current minute.
  - `runViaApi` and `runKey` are set after the queue builds, so a failed
    start does not leave `runViaApi` true.
- `tests/round106.test.js`: core rules for the empty list and template,
  source pins for the fixes, the token-free preview check and the version
  pins.
- `tools/round106-check.js`: real Chromium check on `preview.html` with
  mocked routes: start delay (and pause during it), clear queue and remove
  the last row across a reload, save draft on a bad queue, `{channel}`
  after Check channel, preview and preflight cache, and renders at 1920,
  1440 and 390 px.
- Research: `docs/research/round-1.48.0.md`.

## Verification

- `npm test` (all unit tests, including `tests/round106.test.js`).
- `npm run check` (build check for user.js, meta.js and SHA256SUMS.txt,
  syntax check, all unit tests).
- `node tools/round106-check.js` in headless Chromium with mocked routes
  (no real network).

## Not verified

- No live Discord or GitHub request was made.
- The cache keys cover every field the preview and preflight read; a future
  field added to those cards must be added to the key too.
