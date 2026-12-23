# Round 118 - attachment alt text and link buttons (1.60.0)

Date: 2026-12-23.

This round adds alt text to each attached file and link buttons under
the message.

## Attachment alt text

- Each row in the `ATTACHMENTS` list has an `alt text` input under the
  file name (max 1024 chars). Files stay in memory only.
- `api.checkFileAlts` checks the length and names the file:
  `Alt text for pic.png is over 1024 characters.`
- `api.attachmentMeta` adds `attachments: [{ id, filename, description }]`
  to `payload_json` only when at least one file has alt text.
- Token multipart sends, webhook multipart sends and forum thread
  starters carry the `attachments` array.
- The preflight adds `N alt text(s)`.

## Link buttons

- The `BUTTONS` fold sits under `EMBED`. Each row has a label (max 80
  chars) and an `http(s)` URL (max 512 chars), with `add button`,
  `clear buttons` and a `×` remove button. The list stops at 5.
- `core.normalizeLinkButtons` keeps up to 6 rows and one char past each
  limit so the check can still name the error.
- `core.linkButtonsFromConfig` checks the rows:
  - `Use up to 5 buttons.`
  - `Button 1 needs a label.`
  - `Button 1 needs a URL.`
  - `Button 1 label is over 80 characters.`
  - `Button 1 URL is over 512 characters.`
  - `Button 1 URL must start with http:// or https://.`
- `api.cleanComponents` builds one action row of style 5 link buttons.
- Token sends, webhook sends, multipart `payload_json` and forum thread
  starters carry the components. Webhook sends add `with_components=true`
  to the query string.
- The fold hint reads `buttons on · N button(s)` or the error. A small
  chip preview shows the button labels.
- The preflight adds `adds N link button(s)` or `buttons: <error>`.
  The receipt adds `Buttons: N link button(s)`.

## Tests and renders

- `tests/round118.test.js`: unit and source checks for every item above.
- `tools/round118-check.js`: offline Chromium check with mocked routes
  (alt text on a file, link button rows, preview chips, bad rows, token
  send with alt text and buttons, webhook send with `with_components`,
  clear buttons, reload restore) and renders at 1920, 1440 and 390 px
  plus the buttons fold.
- Renders: `docs/renders/panel-round118-1920x1080.png`,
  `panel-round118-1440x900.png`, `panel-round118-390x844.png`,
  `panel-round118-buttons-1440x900.png`.
