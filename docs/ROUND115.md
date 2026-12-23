# Round 115 - rich embeds (1.57.0)

Date: 2026-12-23.

This round adds one rich embed card to each message. It works in token
mode, webhook mode and forum thread starters.

## Embed fold

- COMPOSE has an `EMBED` fold under `POLL`. The hint reads
  `optional · rich card with title and text` when it is off.
- Fields: `TITLE` (max 256 chars), `COLOR` (hex like `#63d69b`),
  `LINK` (http or https), `TEXT` (max 4096 chars), `AUTHOR` (max 256
  chars), `FOOTER` (max 2048 chars), `IMAGE` and `THUMBNAIL` (http(s)
  or `attachment://name`).
- Empty fields mean no embed. A color alone is not enough: the card
  needs a title, text, footer, author or image.
- The fold opens by itself when the saved config has an embed. The
  `clear embed` button empties every embed field and says
  `Embed cleared.`
- The hint reads `embed on · title · #hex` when the embed is valid, or
  the short error when it is not.

## Preview

- The fold shows a small card preview with a color bar, title, text
  (cut at 240 chars), author and footer line, and a thumbnail when the
  URL starts with http or https.
- The preview uses `textContent` only. It never uses `innerHTML`.

## Core

- `core.parseEmbedColor` reads `#rgb` and `#rrggbb` and returns the
  integer color and the short hex. A bad color says
  `Use a hex color like #63d69b.`
- `core.embedFromConfig` builds the embed object and checks the
  Discord limits: title 256, description 4096, footer 2048, author 256
  and 6000 chars in total. It also checks the link, the media links and
  `attachment://name` against the attached files.
- Config keys: `embedTitle`, `embedUrl`, `embedDescription`,
  `embedColor`, `embedFooter`, `embedImage`, `embedThumbnail` and
  `embedAuthor`. All default to empty.
- `core.preflight` adds `sends an embed` or `embed: <error>`.
- `core.runReceipt` adds `Embed: <title or 1>` to the receipt text and
  returns `embed` and `embedTitle`.

## API and send

- `api.cleanEmbed` checks the same limits on the request side and
  builds the embed object. `api.buildBody` adds `embeds: [embed]`.
- Token sends, multipart uploads, webhook JSON sends, webhook multipart
  sends and forum thread starters all carry the embed.
- `boot.send` passes `embed: api.embed || null` in token mode and
  webhook mode.
- A bad embed stops Start with a short notice before any request.

## Run and receipt

- The run freezes the embed at Start with the rest of the config.
- The receipt note adds `· embed`. The receipt text names the embed
  title.
- The preflight, start, run loop and forum thread starter all read the
  same `embedFromConfig` result.

## Tests and renders

- `tests/round115.test.js`: unit and source checks for every item above.
- `tools/round115-check.js`: offline Chromium check with mocked routes
  (embed fold, preview, bad color, bad link, missing attachment, token
  send with embed, webhook send with embed, forum starter with embed,
  clear embed) and renders at 1920, 1440 and 390 px plus the embed fold.
- Renders: `docs/renders/panel-round115-1920x1080.png`,
  `panel-round115-1440x900.png`, `panel-round115-390x844.png`,
  `panel-round115-embed-1440x900.png`.
