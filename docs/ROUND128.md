# Round 128 - message search, archived threads and channel webhooks (1.70.0)

Date: 2026-12-23.

This round adds a SEARCH fold, archive and unarchive for threads with an
archived list, and a WEBHOOKS fold to create, list, use and delete channel
webhooks.

## Message search

- The API box has a `SEARCH` fold in token mode with `SEARCH TEXT`,
  optional `AUTHOR ID`, `HAS` (anything, file, image, link, embed, poll,
  sticker), `SORT` (newest first, oldest first, relevance) and a
  `whole server` switch.
- The fold hint names the bad field or the ready search:
  `optional · find messages in this channel`, `author ID must be 15 to 22
  digits`, `search text is over 1024 chars`, `add search text` or
  `searches "<text>" in this channel` / `in the whole server` with the
  filter and sort when set.
- `search messages` sends `GET /guilds/{guild.id}/messages/search` with
  `content`, `limit=25`, `offset=0`, `channel_id` (left out when
  `whole server` is on), optional `author_id`, `has`, `sort_by` and
  `sort_order`. The panel reads the channel once when it needs the server
  ID. A direct message says `Search works in a server channel.`
- Rows show `@author · #channel`, the text, `ID <id> · time`, an `edit`
  button when the result is in the target channel and a `copy` button
  that copies the message ID. `edit` fills the edit message ID and opens
  the edit fold.
- The note says `N results · M total.` or `No messages found.` The
  notice says `Found N message(s).` and the log says `#<channel> ·
  searched "<text>" · N results`.
- `more results` sends `offset=25` and adds 25 each time. New rows join
  the list without duplicates. An empty page says `N results · no more
  results.` and `No more results.` Before any search it says `Search
  messages first.` A 202 indexing reply says `Search index is not ready.
  Try again in N s.`
- `api.guildSearchUrl` and `api.searchGuildMessages` hold the request
  side. Bad server, channel, author, filter, sort, offset and text stop
  before any request.

## Archived threads and archive/unarchive

- Active thread rows have an `archive` button. It sends `PATCH
  /channels/{id}` with `{ archived: true }`, removes the row and says
  `Archived thread #<name>.` The log says `#<channel> · archived thread
  #<name> (<id>)`.
- The THREADS fold has a `load archived` button. It sends `GET
  /channels/{id}/threads/archived/public?limit=25` and shows rows with
  `#name`, `ID <id> · archived <date>`, `N messages` (`· locked` when
  locked), `use` and `unarchive`. The note says `N archived threads
  loaded.` or `No archived threads.` The notice says `Loaded N archived
  thread(s).`
- `unarchive` sends `PATCH /channels/{id}` with `{ archived: false }`,
  removes the row and says `Unarchived thread #<name>.` The log says
  `#<channel> · unarchived thread #<name> (<id>)`.
- `api.archivedThreadsUrl`, `api.modifyChannelUrl`,
  `api.guildArchivedThreads` and `api.setThreadArchived` hold the
  request side.

## Channel webhooks

- The API box has a `WEBHOOKS` fold in token mode with `WEBHOOK NAME`,
  `create webhook` and `load webhooks`.
- `create webhook` sends `POST /channels/{id}/webhooks` with
  `{ name }`. The name is 1 to 80 chars and cannot contain `clyde` or
  `discord`. The notice says `Created webhook "<name>".` and the log
  says `#<channel> · created webhook <id> · <name>`.
- `load webhooks` sends `GET /channels/{id}/webhooks` and shows rows
  with the name, `ID <id> · type <n>` and `channel <id> · token ready ·
  use fills the webhook URL` or `no token in the reply`. The note says
  `N webhooks loaded.` or `No channel webhooks.`
- `use` fills the hidden `WEBHOOK URL` field, turns on webhook mode and
  says `Webhook "<name>" is the send webhook. Webhook mode is on.` The
  log says `Webhook "<name>" set as the send webhook.` The URL and token
  never show in the log, the notice or the receipt.
- `delete` needs a second press inside 4 seconds. The first press shows
  `sure?` and says `Press delete again to remove webhook "<name>".` The
  second sends `DELETE /webhooks/{id}`. The row leaves the list, the
  notice says `Deleted webhook "<name>".` and the log says `#<channel> ·
  deleted webhook <id> · <name>`. If the deleted webhook was the saved
  URL, the field clears and the notice adds `The saved webhook URL was
  cleared.` Code 10015 says `Webhook was already gone.`
- `api.channelWebhooksUrl`, `api.webhookUrl`, `api.listWebhooks`,
  `api.createWebhook` and `api.deleteWebhook` hold the request side.
- `clear saved` resets the search fields and rows, archived rows and
  webhook rows, fields and notes. Lists and fields stay in memory only.

## Tests and renders

- `tests/round128.test.js`: unit and source checks for every item above.
- `tools/round128-check.js`: offline Chromium check with mocked routes
  (search filters, whole server, copy, edit, more results, empty and
  indexing; archive, load archived, unarchive; create, list, use, delete,
  already gone, saved URL clear; reload and clear saved) and 5 renders.
- Renders: `docs/renders/panel-round128-1920x1080.png`,
  `panel-round128-1440x900.png`, `panel-round128-390x844.png`,
  `panel-round128-search-1440x900.png`,
  `panel-round128-webhooks-1440x900.png`.
