# Research - 1.48.0

Date: 2026-12-22. Sources read before the fixes and the cache.

## Empty state and saved form data

- MDN, `Window.localStorage`: the storage keeps strings across reloads and
  throws when storage is blocked. The panel already wraps every read and
  write in try/catch, so the fix is in the data rules, not in storage.
  https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage
- MDN, `HTMLFormElement.reset()`: a reset restores default values, not the
  last saved state. That is why the panel keeps its own config and must
  save an empty queue as a real value instead of treating it as "missing".
  https://developer.mozilla.org/en-US/docs/Web/API/HTMLFormElement/reset

## Run state and waits

- The run loop uses a worker clock and a wait list. A wait resolves with the
  run token; the loop then checks the state before it sends. A wait that
  ends while the state is still STARTING must move the state to RUNNING
  first, or the hold check returns and the loop exits. The fix keeps the
  same token check and Pause/Resume behavior.

## Rendering cost

- web.dev, "How large DOM sizes affect interactivity": a larger DOM makes
  every later update more expensive, and updates should touch only what
  changed. The preview list and the preflight card were rebuilt on every
  paint (every send in a run). A keyed cache skips the rebuild when the
  inputs did not change.
  https://web.dev/articles/dom-size-and-interactivity
- web.dev, "Optimize long tasks": keep main-thread work short and do not
  repeat work that produces the same result. The preview key covers the
  composer text, variables, first channel, timing fields, dry-run flag and
  the Discord look flag; the preflight key covers the config fields it
  reads, the slowmode, the channel count and the current minute.
  https://web.dev/articles/optimize-long-tasks
- The `refresh preview` button still forces a render, because spintax picks
  are random and the user may want a new sample.

## Accessibility and safety notes

- WAI-ARIA APG, Tabs Pattern: the panel tabs already use `tablist`, `tab`,
  `tabpanel`, `aria-selected` and arrow keys. No change was needed.
  https://www.w3.org/WAI/ARIA/apg/patterns/tabs/
- MDN, `aria-live`: the notice and the run announce line already use
  `role="status"` and `aria-live="polite"`. No change was needed.
  https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-live
- OWASP HTML5 Security Cheat Sheet: keep secrets out of logs and exports and
  validate imported data. The new code adds no token read, no storage key
  and no network call; the preview cache stays token-free.
  https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html

## Decisions

- Keep an explicit empty messages list empty in `normalizeConfig`; keep the
  demo fallback for a missing or broken list. This fixes clear-and-reload
  without changing first-run behavior.
- Keep the last good queue in storage while the composer has broken text,
  so a typo does not wipe the saved queue.
- Cache the preview and preflight cards by their inputs; force a fresh
  preview from the refresh button.
- Store the checked channel in `targetInfo` so the `{channel}` token shows
  the name before the first run.
