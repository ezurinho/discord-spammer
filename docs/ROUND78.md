# Round 78 — Dry-run preview (1.21.0)

## Decision

The panel renders templates at send time: built-in tokens, spintax, custom
variables and per-send channel tokens all change the text after the queue is
pasted. Until now the only visible render was NEXT UP (one line, first send),
so a line that fills in to whitespace, or a template with a few variables that
grows past Discord's 2000-character limit, only showed up in the log during a
run. This round adds a local `DRY-RUN PREVIEW` card under the queue board that
shows every line as it will go out and lets the reader drop the bad ones in one
click. It needs no API call, storage key or token read.

Sources checked (2026-12-16/17):

- Message schedulers and template senders that ship a preview step —
  AutoSender docs (templates, preview, audit log) — https://autosender.digital/
  and https://autosender.digital/docs/index.html
- Discord message-scheduling tools and Vencord AutoMessageSender saved
  sequences — https://github.com/Ar7340/Discord-Auto-Messages-Vencord
- Discord's documented 2000-character message limit — used as the `long`
  threshold, the same constant `core.LIMITS.maxLength` already applies on the
  board. https://discord.com/developers/docs/resources/message

## Change

- **Core** (`src/core.js`):
  - `renderPreview(messages, context, options)` renders the queue with the
    same `renderTemplate` + mass-mention strip a send uses: pass 1 is the
    first pass, `passes: N` checks every pass up to the cap, the first channel
    of the rotation fills `{channel}` / `{channelid}` like NEXT UP. Each item
    carries `{ lineIndex, pass, src, text, blank }`. `blank` is true when the
    rendered text is whitespace only. The loop stops at `RENDER_PREVIEW_CAP`
    (400 renders) or `RENDER_PREVIEW_TIMEOUT_MS` (750 ms) and reports
    `truncated` plus `N of M sends checked`.
  - `rendersEmpty(text, context)` applies the same rule the run loop uses.
  - `previewFixes(preview)` returns `drop empty · N` / `drop over 2000 · N`
    only for lines that can change something right now.
- **UI** (`src/ui.js`, `src/ui-shell.js`):
  - COMPOSE shows the `DRY-RUN PREVIEW` card (`#previewBox`) right under the
    queue board: one row per line with its rendered text and length, red
    `renders empty · skipped at send` for a blank render, amber for a render
    over 2000 characters. Rows enter with a 140 ms opacity/translate, off under
    `prefers-reduced-motion`.
  - The tool row has `refresh preview` and the two fix buttons, which stay
    hidden while nothing needs them. One click edits MESSAGES through the
    normal input event, so the board, queue count, preflight, budget and the
    preview repaint and the notice reads `Removed N empty line(s).` or
    `Removed N rendered long line(s).`
  - `paintPreview()` runs from `paint()`, `paintTokenAndApi()` and the API
    name paint, so a channel name read by Check channel also fills `{channel}`.

## Limits kept

- No new Discord request, storage key, token read or change to sends, delays,
  caps, window, retries, rotation, repeat guard or slowmode. Dry run still
  makes no API call.
- The preview reads the composer and the saved channel field only; the
  `computePreview` body is checked for `apiToken` / `fetch(` by the unit test.
- With no channel ID the channel tokens stay literal, same as NEXT UP. With
  several channels the preview uses the first one, as NEXT UP does; the run
  still fills each send's own channel.
- A raw line under 2000 characters, such as `{pick:a|b}`, can still grow past
  the limit once a choice fills in and is flagged by the preview. Value caps
  are 200 characters, so it takes at least four copies of one variable to
  pass 2000.
- A slow machine stays responsive: the loop is bounded by count and time.

## Verification

- Unit: `tests/round78.test.js` (12 tests) covers tokens and
  variables matching the send, spintax resolution, one-channel rule, empty and long detection,
  the cap and time budget, junk input, pass order, `previewFixes`, the panel
  contract and the docs agreement.
- Browser: `tools/round78-check.js` headless Chromium — preview rows with a
  variable, spintax and channel token, an empty and a long render flagged and
  dropped with the notice, reload keeps the composer, RGB animation and reduced
  motion, and layout at 1920x1080, 1440x900 and 390x844 with screenshots in
  `docs/renders/panel-round78-*.png`.
