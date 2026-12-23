# Round 119 - attachment spoilers, sticker IDs and format bar (1.61.0)

Date: 2026-12-23.

This round adds a spoiler switch to each file, sticker IDs and a small
markdown format bar above the message box.

## Attachment spoilers

- Each row in the `ATTACHMENTS` list has a `spoiler` checkbox.
- When it is on, the upload name gets the `SPOILER_` prefix once. The
  prefix works in API v9 and in token, webhook and forum sends.
- The attachment hint adds `N spoiler(s)`. The preflight adds
  `marks N file(s) as spoiler`.
- The spoiler list is frozen at Start with the files.

## Sticker IDs

- The `STICKERS` field sits under the attachments box. It takes up to 3
  sticker IDs, comma or space separated.
- `core.parseStickerIds` splits the list and `core.stickerIdsFromConfig`
  checks it:
  - `Use up to 3 sticker IDs.`
  - `Sticker IDs must be 15 to 22 digits.`
- `api.cleanStickerIds` checks the request side. Token sends and forum
  thread starters carry `sticker_ids`.
- Webhook mode blocks stickers with `Stickers need token mode.`
- The preflight adds `sends N sticker(s)` or `stickers: <error>`. The
  receipt adds `Stickers: N sticker(s)`.

## Markdown format bar

- A small toolbar sits above the message box with buttons for bold,
  italic, inline code, spoiler, quote and link.
- Each button wraps the selected text or drops a placeholder that stays
  selected. Quote prefixes each selected line with `> `. Link wraps the
  text as `[text](https://)` and selects the URL.
- Ctrl+B and Ctrl+I run bold and italic.
- The edit fires an input event so the queue board, the saved draft and
  the preflight update at once.

## Tests and renders

- `tests/round119.test.js`: unit and source checks for every item above.
- `tools/round119-check.js`: offline Chromium check with mocked routes
  (spoiler switch, sticker field, format buttons, bad sticker IDs, token
  send with spoiler and stickers, webhook sticker guard, reload restore)
  and renders at 1920, 1440 and 390 px plus the format bar and spoiler
  fold.
- Renders: `docs/renders/panel-round119-1920x1080.png`,
  `panel-round119-1440x900.png`, `panel-round119-390x844.png`,
  `panel-round119-format-1440x900.png`.
