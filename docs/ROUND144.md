# Round 144 - channel info extras (1.86.0)

Date: 2026-12-29.

This round adds a channel info card under the channel line after Check channel.

## Channel info extras

- `Check channel` reads the extra fields from `GET /channels/{id}` and shows
  a card under the channel line: position, last message, last pin time,
  total messages sent, overwrites, channel flags with names, voice bitrate,
  user limit, region, video quality, thread slowmode, forum sort, forum
  layout, default reaction, tags, applied tags, thread member and message
  counts, group DM recipients, owner, icon, managed and app.
- The last message row has `edit`, `reply` and `copy` buttons. `edit` fills
  the edit message ID and opens the edit fold; `reply` fills the reply ID in
  TIMING; `copy` copies the last message ID.
- The notice adds a short summary of the extras.
- `src/api.js`: `channelFlagNames`, `channelInfoExtrasFromJson` and
  `channelInfoExtrasText`; `channelInfo` returns the new fields.
- `src/ui-shell.js`: the card markup. `src/ui.js`: the card, the last
  message actions and the notice.

## Tests

- `tests/round144.test.js` (6 checks): the flag names, the extras parse and
  text, the channel info fields, the card wiring and the docs.
- `tools/round144-check.js`: offline Chromium check with mocked routes and
  renders at 1920, 1440 and 390 px.
- 1087 unit tests pass (`npm test` and `npm run check`), 0 fail.
