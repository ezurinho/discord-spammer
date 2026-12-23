# Round 125 - server emoji picker, load message and thread extras (1.67.0)

Date: 2026-12-23.

This round adds a server emoji picker in COMPOSE, a `load message` button
in EDIT A MESSAGE, and two thread extras: start an empty public thread and
leave a joined thread.

## Server emoji picker

- COMPOSE has an `EMOJIS` fold in token mode. `load emojis` reads the
  channel to find its server, then calls `GET /guilds/{guild.id}/emojis`
  with the saved token.
- Each emoji shows as a chip with `:name:`. An unavailable emoji is
  skipped. Click a chip to insert `<:name:id>` or `<a:name:id>` into the
  message box at the cursor. The notice says `Emoji :<name>: added.`
- The fold hint says `optional · add a server emoji` at first, then
  `N emojis · click to add`. The note says `Load the server emojis with a
  saved token.`, then `N emojis loaded.` The notice says `Loaded N
  emoji(s).`
- Without a token the note says `Add a token in token mode to load
  emojis.` A direct message channel says `This channel is not in a
  server.` An empty server says `This server has no emojis.`
- `api.guildEmojisUrl` and `api.guildEmojis` hold the request side. The
  list stays in memory only and `clear saved` resets it.

## Load message in EDIT A MESSAGE

- EDIT A MESSAGE has a `load message` button in token mode. It calls
  `GET /channels/{channel.id}/messages/{message.id}` with the saved token
  and fills `NEW TEXT` with the raw message text.
- The hint updates to `edits message <id> · N chars`, the notice says
  `Loaded message <id> from @<author>.` and the log says `loaded message
  <id> from @<author>`.
- Bad input stops before any request with `Edit message ID must be 15 to
  22 digits.` or `Add a channel ID first.` A missing message says
  `Message not found. It may be deleted.` An empty message says `This
  message has no text.` The button hides in webhook mode, because
  webhooks cannot read channel messages.
- `api.getMessageUrl` and `api.getMessage` hold the request side.

## Thread extras

- With `MESSAGE ID` empty, type `THREAD NAME` and pick `ARCHIVE AFTER`.
  The fold hint says `starts an empty thread`. `start empty thread` sends
  `POST /channels/{channel.id}/threads` with `{ name, type: 11 }` and,
  when picked, `auto_archive_duration` (60, 1440, 4320 or 10080).
- On success the new thread becomes the target channel, the fields clear,
  the notice says `Started thread #<name>. It is the target channel.` and
  the log says `#<channel> · started thread <id> · <name>`.
- A forum or media channel says `Empty thread works in a text or
  announcement channel.` A missing name says `Add a thread name.`
- Joined rows in the active thread list now show a `leave` button beside
  the disabled `joined` label. `leave` sends `DELETE
  /channels/{id}/thread-members/@me`. On success the row turns back into
  `join`, the notice says `Left thread <id>.` and the log says `left
  thread #<name> (<id>)`.
- `api.startThread` and `api.leaveThread` hold the request side. The UI
  blocks target changes while a run is active and supports a private thread
  type 12 through the API.

## Small layout fix

- The thread row with three buttons could stretch the panel at 390 px.
  `.pin-list` gets `min-width: 0`, and `.embed-actions` and `.tag-row`
  wrap when the screen is narrow.

## Tests and renders

- `tests/round125.test.js`: unit and source checks for every item above.
- `tools/round125-check.js`: offline Chromium check with mocked routes
  (emoji load, skip unavailable, insert at cursor, empty list; load message,
  404, empty text, bad ID, webhook hide; start empty thread, name guard,
  leave thread; reload and clear saved) and 5 renders.
- Renders: `docs/renders/panel-round125-1920x1080.png`,
  `panel-round125-1440x900.png`, `panel-round125-390x844.png`,
  `panel-round125-threads-1440x900.png`,
  `panel-round125-edit-1440x900.png`.
