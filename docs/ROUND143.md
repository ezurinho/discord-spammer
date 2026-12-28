# Round 143 - reverse queue (1.85.0)

Date: 2026-12-28.

This round adds a `reverse queue` button to the queue tools.

## Reverse queue

- The queue tools add a `reverse queue` button next to `dedupe queue`.
- One click flips the order of the composer lines. Fenced blocks stay whole
  and move as one row, like the board and `dedupe queue`.
- The board, next up and budget repaint through the same input event a paste
  uses, and `undo` puts the old order back.
- One line or repeated lines say `Need at least two different lines to
  reverse.` and the box does not change.
- `src/core.js`: `reverseMessages(text)` returns `{ text, count, reversed }`.
- `src/ui-shell.js`: the button. `src/ui.js`: the handler and the listener.

## Tests

- `tests/round143.test.js` (6 checks): the order flip, fenced blocks, short
  and repeated queues, the button and handler wiring, the button order and
  the docs.
- `tools/round143-check.js`: offline Chromium check with mocked routes and
  renders at 1920, 1440 and 390 px.
- 1081 unit tests pass (`npm test` and `npm run check`), 0 fail.
