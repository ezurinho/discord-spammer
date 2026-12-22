# Round 103 - panel layout pass

Date: 2026-12-22. Scope: make the panel easier to read and use without adding
new send rules. No new storage key, no new API call, no token read.

## What changed

- `src/ui-shell.js`:
  - Header: the subtitle is one line (`v1.45.0 · made by ezur`) and a thin
    `#barProgress` line under the header fills with the run progress.
  - Status card: the shell gets `data-state` (idle, running, paused, done,
    error) and the card border and state word follow it. The plan lines
    (`gapRange`, `dryRunLine`, `runMix`, `timeline`) sit in a `plan details`
    fold (`#planMore`); Advanced opens it, Simple keeps it closed. The live
    lines (`nextSend`, `storm`, `bucket`, `startLine`) stay outside the fold.
  - Setup hint: `#setupHint` in the status card names a missing token or
    channel in Simple mode and jumps to the field. Advanced keeps the full
    readiness strip.
  - Notice: `#notice` moved out of `.content` to the end of `.shell` and is
    sticky at the bottom, so feedback stays in view while you scroll.
  - Compose: MESSAGES comes first and SEND BY API sits below the queue. A
    `clear queue` button empties the composer in one click.
  - Timing: fields are grouped under `pace`, `typing & breaks`, `limits`,
    `schedule` and `switches`. Native time inputs get an explicit dark box
    (`color-scheme: dark`, card background, inverted picker icon).
  - Tabs: `#logBadge` counts failed log entries and `#checkBadge` counts
    doctor warnings.
  - Type and spacing: the smallest labels go from 8-9 px to 10 px, data lines
    to 11 px, body to 12.5-13 px. Queue row states are quiet tinted pills.
    All motion stays on transform and opacity and stops under reduce-motion.
- `src/ui.js`: sets `shell.dataset.state`, `shell.dataset.ready`, the header
  line scale, the setup hint text, the two tab badges, the plan fold state in
  `applyUiMode`, and the `clearQueue` handler.
- `tests/round103.test.js`, `tools/round103-check.js`, renders
  `docs/renders/panel-ui-*.png`, `docs/panel.png` and the main panel renders.

## Sources checked

| Source | What we took |
| --- | --- |
| Vercel Web Interface Guidelines (raw `command.md`) | Native time/select fields need explicit background and color for Windows dark mode; focus-visible rings; transform/opacity motion with reduce-motion; `aria-live` for notices; `scroll-padding` so a sticky notice does not cover the focused field; tabular numbers |
| NN/g, "Website Forms Usability: Top 10 Recommendations" and "Few Guesses, More Success: 4 Principles to Reduce Cognitive Load in Forms" | Group related fields with short headings; keep labels above fields; one topic per group |
| Chrome for Developers, "Creating Toast Notifications" and uipotion "Toast Notifications" | Put toasts at the bottom, in one place; keep them out of the live region; do not cover the focused control |
| 4Byte, "SaaS Dashboard Design Guide 2026" and Better Design, "Dashboard user interface design" | Summary before detail; one primary action per view; quiet tinted status pills instead of bright fills; color never works alone |
| Decidim / Supernova "Sticky action bar" | Considered a sticky Start/Pause/Stop bar. Skipped: it would cover the queue board and the tabs in the panel scroll, and the header progress line plus the shorter status card already keep the run state in view |

## Decisions

- The status card stays the first block: it answers "is anything wrong right
  now?" before the tabs.
- The plan lines fold in Simple mode because the preflight card already names
  the mode, send count and duration. Advanced keeps every line open.
- The setup hint replaces nothing: the readiness strip stays hidden in Simple
  mode as before, and the hint is one line that jumps to the field.
- The notice is sticky instead of a timed toast: every action message stays
  until the next action replaces it, so a slow reader never misses it.
- `clear queue` follows the same input path as `remove` and `dedupe`, so the
  board, next up, preview and budget repaint at once.

## Not verified

- No live Discord API call was made. The browser check uses `preview.html`
  and a mocked GitHub route.
- Old round checks `round62`, `round63`, `round65`, `round69`, `round71`,
  `round75`, `round76`, `round77` and `round91` already fail on the base
  commit (stale version or copy expectations from older rounds). They were
  not changed here.
