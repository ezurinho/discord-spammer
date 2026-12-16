# Round 74 — Queue filter and long-line cleanup (1.17.0)

## Decision

A 50-line queue is a wall of rows, and finding one line to check or remove
meant scrolling the composer. The board also flagged lines over 1800
characters, but the only way to remove one was the small `×` on each row.
Both paid senders compared in Round 73 (AutoSender, DiscordSender) show a
searchable queue list; this round adds the same read-only filter to our board
and a one-click drop for the flagged long lines. No pacing, limit, window,
retry, token storage or API call changes.

## Change

- **Helpers** (`src/core.js`):
  - `filterQueue(items, query)` keeps the rows whose text holds every word of
    the query, in any case, and preserves the original order and line numbers.
    An empty or blank query returns a copy of every row. Bad input returns an
    empty list; the helper never touches the composer text.
  - `dropLongMessages(text, limit)` removes queue blocks longer than the limit
    (default `LIMITS.softLength`, 1800 characters). Fenced blocks count as one
    row, same as `messageBlocks`, `queueBoard` and `dedupeMessages`. With no
    block over the limit the original text is returned unchanged.
- **UI** (`src/ui.js`, `src/ui-shell.js`):
  - A `filter lines` search box sits under the `QUEUE BOARD` header. Typing
    repaints only the matching rows, keeps the original line numbers and
    delete buttons working, and adds `· N shown` to the board meta line. When
    nothing matches, the board names the query (`No lines match "zzz".`) while
    the composer and the queue count stay unchanged. Escape or the native
    search clear empties the filter. The search field is excluded from form
    commits, so typing never saves or rewrites the queue.
  - A `drop over 1800` button sits beside the filter and only shows when the
    board flags at least one long line. One click removes those lines and
    repaints the board through the same input event a paste uses; the notice
    reads `Removed N long line(s).` The queue repeats line still counts all
    board rows.
  - Flat dark-default styling uses the existing panel border, card and muted
    colors; the button transition is 140 ms on color, background and
    transform and is disabled under `prefers-reduced-motion: reduce`.
- **Text**: README, this note and `docs/VERIFY.md` section 28.

## Security and ToS

The filter and the long-line drop are local composer edits. They add no
Discord request, no storage key, no token read and no change to sends,
delays, caps, window, retries or slowmode. Dry run still makes no API call.

## Verification

- `tests/round74.test.js`: filter words/case/order/bad input, long-line block
  rules, fenced rows, unchanged raw text, UI markup and wiring, reduced
  motion, no storage/network in the drop path, version agreement.
- `tools/round74-check.js`: headless Chromium on `preview.html` drives the
  filter (one row, AND words, no-match line, composer intact, Escape clear),
  the `drop over 1800` button (visible only with a long line, removes one,
  hides again) and captures 1920x1080, 1366x768 and 360x800 renders with no
  sideways scroll or page errors.
- `npm run check`: build check, syntax check and the full unit suite.
- `tools/browser-check.js` and `tools/discord-check.js` still run on the
  local Chromium when Playwright is available.
