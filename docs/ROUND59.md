# Round 59 — Recent runs

## Decision

The run receipt showed only the last run and a reload erased it. The panel now keeps the last five runs in `localStorage` under `ds.history.v1`.

- `core.historyEntry`, `core.pushHistory` and `core.historyLine` hold the rule. Bad rows are dropped, the list is capped at five and newest is first.
- One row is the receipt without the free text: sent, failed, outcome, mode and finish time in UTC (`14:02`).
- The token is never passed to the entry and never saved.
- The **Recent runs** card sits under the receipt. Its **Clear** button empties the list. The card hides when the list is empty.
- Rows use monospaced tabular numbers; an error run uses the warning colour. The button lifts on hover, presses on click and stops moving with reduce-motion.

## Checks

- `tests/core.test.js`: cap and order, bad rows, null entry, one-line text, no token.
- `npm run check`: 107 tests pass.
- Version 1.5.5 in `package.json`, the panel header and the bundle.
