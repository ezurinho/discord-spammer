# Round 105 - Queue edit tools and Discord look

Date: 2026-12-22. Scope: make the queue box easier to edit and make the
dry-run preview show Discord formatting. No new API call, no new storage key,
no token read, no change to sends, timing or the queue rules.

## What changed

- `src/core.js`:
  - `countMatches(text, find, options)` counts plain-text hits and lines.
  - `replaceMessages(text, find, replace, options)` replaces every hit across
    the queue rows, keeps fenced blocks whole, ignores case by default, and
    takes `{ caseSensitive: true }`. A result that breaks the queue rules
    (line over 2000 characters, more than 50 rows) is refused and the old
    text comes back with `error`.
  - `markdownBlocks(text)` turns one rendered line into blocks and runs:
    bold, italic, underline, strike, spoiler, inline code, code blocks with a
    language, quotes (`>` and `>>>`), headings (`#`, `##`, `###`), subtext
    (`-#`), bullet and numbered lists, masked links and plain URLs. It returns
    data only, never HTML.
  - `DEFAULTS.formatPreview` is `false`; `normalizeConfig` keeps it as a
    boolean.
- `src/ui-shell.js`:
  - Queue tools get `find & replace` and `undo` buttons. The replace row has
    `find`, `replace with`, `Aa` (match case), `replace all`, a live hit
    count and a close button.
  - Preview tools get a `discord look` toggle.
  - New CSS for the replace row and the markdown preview: bold, italic,
    underline, strike, hidden spoiler (shown on hover), inline code, code
    box, quote bar, headings, subtext, list bullet and link color.
- `src/ui.js`:
  - Undo stack for queue edits (`pushQueueUndo`, `undoQueue`, `paintUndo`).
    It covers remove, move, clear, dedupe, drop long, split long, import,
    replace all, load draft, load template, retry failed and the preview drop
    buttons. The button names the last action (`Undo clear queue`). Typing,
    pasting or inserting a token clears the list.
  - Find and replace row: live hit count, match case toggle, Enter runs
    replace all, Escape closes the row. The notice reads
    `Replaced 3 in 3 lines.` and undo reads `Undid replace all.`.
  - `paintMarkdown` builds span nodes with `textContent` for the Discord look.
    The toggle is saved in the config as `formatPreview`.
- `tests/round105.test.js`: core rules for replace, count and markdown, the
  config flag, the panel wiring, the token-free check and the version pins.
- `tools/round105-check.js`: real Chromium check on `preview.html` with mocked
  GitHub routes: replace, match case, Enter, undo for replace/clear/remove/
  move, typing clears undo, Escape closes the row, Discord look styles and
  saved state, renders at 1920, 1440 and 390 px.
- Research: `docs/research/round-1.47.0.md`.

## Verification

- `npm test` (all unit tests, including `tests/round105.test.js`).
- `npm run check` (build check for user.js, meta.js and SHA256SUMS.txt,
  syntax check, all unit tests).
- `node tools/round105-check.js` in headless Chromium with mocked routes
  (no real network).

## Not verified

- No live Discord or GitHub request was made.
- The Discord look is a close preview, not the real Discord client. Custom
  emoji, mentions and syntax colors are not drawn.
