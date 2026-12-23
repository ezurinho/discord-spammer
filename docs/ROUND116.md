# Round 116 - embed fields, time and webhook forum posts (1.58.0)

Date: 2026-12-23.

This round adds key/value rows and a send time to the embed card, and
lets a webhook start a new forum or media post.

## Embed fields

- The `EMBED` fold has a `FIELDS` list under the image row. Each row
  has a name (max 256 chars), a value (max 1024 chars), an `inline`
  switch and a `×` remove button.
- `add field` adds a row. The list stops at 25 rows and the button
  disables at 25. The hint reads `N of 25 fields`.
- Empty rows drop on save. A row with a name but no value, or a value
  but no name, stops Start with a short notice.
- The preview shows up to 3 field lines (`name: value`) and `+N more`.
- `core.normalizeEmbedFields` keeps up to 26 rows and one char past
  each limit so the check can still name the error.
- `core.embedFromConfig` checks the field count, each name and value,
  and the 6000 char total. `api.cleanEmbed` checks the same rules on the
  request side.
- The embed can be fields only. The empty-embed error now reads
  `Add an embed title, description, footer, author, image or field.`

## Embed time

- The `EMBED` fold has an `add time` switch. When it is on, the embed
  gets the run start time as an ISO8601 timestamp.
- The preview footer line adds `time on` and the fold hint adds `· time`.
- `api.cleanEmbed` checks the timestamp shape and rejects a bad value
  with `Embed timestamp is not valid.`

## Webhook forum posts

- The webhook box has `THREAD NAME` (max 100 chars) and `TAG IDS`
  (comma or space separated, up to 5) fields under `AVATAR URL`.
- `api.sendWebhook` adds `thread_name` and `applied_tags` to the JSON
  body and to `payload_json` in a multipart send.
- Start blocks a bad setup before any request:
  - `Use a thread ID in the URL or a thread name, not both.`
  - `Tag IDs need a thread name.`
  - `Use up to 5 tag IDs.`
  - `Tag IDs must be 15 to 22 digits.`
- The thread name and tags live in the webhook store with the URL and
  are frozen at Start. The preflight adds `starts a forum post: <name>`
  and `applies N tag(s)`.

## Tests and renders

- `tests/round116.test.js`: unit and source checks for every item above.
- `tools/round116-check.js`: offline Chromium check with mocked routes
  (embed field rows, add and remove, inline, preview, bad field, time
  switch, token send with fields and time, webhook forum post with tags,
  bad tag guards, clear embed, reload restore) and renders at 1920, 1440
  and 390 px plus the embed fields fold.
- Renders: `docs/renders/panel-round116-1920x1080.png`,
  `panel-round116-1440x900.png`, `panel-round116-390x844.png`,
  `panel-round116-fields-1440x900.png`.
