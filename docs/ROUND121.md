# Round 121 - pin after send, edit message and is_spoiler metadata (1.63.0)

Date: 2026-12-23.

This round adds a pin step after each sent message, a one-shot edit
message tool and the modern `is_spoiler` flag in upload metadata.

## Pin after send

- TIMING has a `pin message` switch. Its small text says
  `Pin each sent message. Needs the Pin Messages permission.`
- The switch lives in the config as `pinMessage` and is a strict
  boolean. It is saved with the other settings.
- After a live token send, the panel calls
  `PUT /channels/{channel.id}/messages/pins/{message.id}` with the sent
  message ID. The old `/channels/{id}/pins/{id}` route is deprecated, so
  the panel does not use it.
- A pin needs the `PIN_MESSAGES` permission. `MANAGE_MESSAGES` alone is
  not enough any more.
- A pin failure only logs a warning: `#general · pin failed: <error>`.
  The send still counts as sent. The log says `pinned` on success.
- The preflight adds `pins each message`. The receipt adds
  `Pinned: N message(s)` and the note adds `· pinned N`.
- Webhook mode blocks the pin switch with `Pin needs token mode.`
  Forum starters do not pin the starter message.
- Discord pin errors 30003 and 50021 map to
  `This channel already has 50 pins.` and
  `Cannot pin a system message.`

## Edit message

- The API box has an `EDIT A MESSAGE` fold in token mode.
- `MESSAGE ID` takes 15 to 22 digits. `NEW TEXT` takes up to 2000
  characters.
- The fold hint says `optional · change one sent message`, then names
  the target and length like `edits message <id> · 8 chars`, or the
  first bad field.
- `edit message` sends `PATCH /channels/{channel.id}/messages/{id}`
  with `{ content }`. When `no pings` is on, the body also carries
  `allowed_mentions: { parse: [] }`.
- Bad input stops before any request:
  `Edit message ID must be 15 to 22 digits.`,
  `Add the new message text.`,
  `New message text is over 2000 characters.` and
  `Add a channel ID first.`
- On success the notice says `Edited message <id>.` and the log says
  `#general · edited message <id> · <text>`.
- The edit fields live in memory only. `clear api` empties them and
  reload does not bring them back.

## is_spoiler metadata

- A spoiler file now sends `is_spoiler: true` in the `attachments`
  array of the multipart `payload_json`. This is the current documented
  flag.
- The upload name still gets the `SPOILER_` prefix once, so old paths
  keep working too.
- `attachments` is present when a file has alt text or a spoiler flag.
  Alt text alone sends only `description`. A spoiler without alt text
  sends `filename` and `is_spoiler`.

## Tests and renders

- `tests/round121.test.js`: unit and source checks for every item above.
- `tools/round121-check.js`: offline Chromium check with mocked routes
  (spoiler upload metadata, pin after send, pin failure warning, webhook
  pin guard, edit tool with no pings and bad input guards, reload
  restore) and renders at 1920, 1440 and 390 px plus the pin switch.
- Renders: `docs/renders/panel-round121-1920x1080.png`,
  `panel-round121-1440x900.png`, `panel-round121-390x844.png`,
  `panel-round121-pin-1440x900.png`.
