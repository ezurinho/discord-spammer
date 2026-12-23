# Round 123 - server sticker picker, recent messages picker and delete message (1.65.0)

Date: 2026-12-23.

This round adds a server sticker picker, a recent messages picker and a
two-step delete for a picked message.

## Server sticker picker

- The STICKERS field now has a `load stickers` button and a note under it.
- `load stickers` reads the channel to find its server, then calls
  `GET /guilds/{guild.id}/stickers` with the saved token.
- The stickers show as chips under the field. Click a chip to add or remove
  its ID from the STICKERS field. Up to 3 stickers.
- The note says `Load the server stickers with a saved token.` at first,
  then `N stickers loaded · M picked`. The notice says `Loaded N
  sticker(s).`
- Without a token the note says `Add a token in token mode to load
  stickers.` A direct message channel says `This channel is not in a
  server.` An empty server says `This server has no stickers.`
- A fourth chip click says `Use up to 3 sticker IDs.` A chip click says
  `Sticker added.` or `Sticker removed.`
- `api.guildStickersUrl` and `api.guildStickers` hold the request side.
  The sticker list stays in memory only and `clear saved` clears it.

## Recent messages picker

- The API box has a `RECENT MESSAGES` fold in token mode.
- `load recent` calls `GET /channels/{channel.id}/messages?limit=10` and
  shows the last messages as rows: author, short text, message ID, time
  and three buttons: `edit`, `reply` and `delete`.
- The note says `Load the last messages with a saved token.` at first,
  then `N messages loaded.` or `No recent messages.` The notice says
  `Loaded N message(s).`
- `edit` fills the edit message ID and opens the `EDIT A MESSAGE` fold.
  The notice says `Edit target filled.`
- `reply` fills the reply field in TIMING. The notice says `Reply target
  filled in TIMING.`
- `delete` needs two presses inside 4 seconds. The first press changes the
  button to `sure?` and says `Press delete again to remove message <id>.`
  The second press sends `DELETE /channels/{channel.id}/messages/{id}`.
  On success the row leaves the list, the notice says `Deleted message
  <id>.` and the log says `deleted message <id>`. A message that is
  already gone says `Message was already gone.`
- The recent list stays in memory only. `clear saved` clears it and the
  note, and another load with no token says `Add a token in token mode to
  load recent messages.`
- `api.messagesUrl` and `api.listMessages` hold the request side. The
  list request supports `limit` 1 to 100 and one of `around`, `before`
  or `after`.

## Tests and renders

- `tests/round123.test.js`: unit and source checks for every item above.
- `tools/round123-check.js`: offline Chromium check with mocked routes
  (sticker load, toggle, cap and remove; recent load, edit target, reply
  target, two-step delete, empty list; reload and clear saved) and renders
  at 1920, 1440 and 390 px plus the sticker chips.
- Renders: `docs/renders/panel-round123-1920x1080.png`,
  `panel-round123-1440x900.png`, `panel-round123-390x844.png`,
  `panel-round123-stickers-1440x900.png`.
