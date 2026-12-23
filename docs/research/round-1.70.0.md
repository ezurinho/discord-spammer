# Round 1.70.0 research

Date: 2026-12-23. Sources read before the design.

## Search Guild Messages

Source: Discord Developer Docs, Message Resource, Search Guild Messages
(https://docs.discord.com/developers/resources/message#search-guild-messages).

- Route: `GET /guilds/{guild.id}/messages/search`. Needs
  `READ_MESSAGE_HISTORY`.
- Query params used by the panel: `content` (max 1024 chars), `limit`
  (1 to 25, default 25), `offset` (max 9975), `channel_id`, `author_id`,
  `has` (file, image, link, embed, poll, sticker), `sort_by`
  (timestamp or relevance) and `sort_order` (asc or desc).
- The response has `total_results`, a nested `messages` array (array of
  arrays of message objects) and an optional `threads` array with the
  threads that hold the returned messages.
- A 202 reply with code 110000 means the index is not ready. It carries
  `retry_after`; the panel says `Search index is not ready. Try again in
  N s.` and uses at least 1 second.
- The docs warn that search can return fewer rows than the limit and that
  `total_results` can be a little off while messages change. The panel
  drops duplicate IDs, appends new rows and uses `offset + 25` for the
  next page.
- The panel keeps the search in the target channel by sending
  `channel_id`. The `whole server` switch leaves it out. Rows from the
  target channel get an `edit` button that fills the edit message ID;
  every row gets a `copy` button for the message ID.

## Archived threads and archive/unarchive

Source: Discord Developer Docs, Channel Resource
(https://docs.discord.com/developers/resources/channel#list-public-archived-threads,
https://docs.discord.com/developers/resources/channel#modify-channel).

- List Public Archived Threads:
  `GET /channels/{channel.id}/threads/archived/public`. Needs
  `READ_MESSAGE_HISTORY`. Query params: `before` (ISO8601 timestamp)
  and `limit`. The response has `threads`, `members` and `has_more`.
  Threads are ordered by `archive_timestamp`, newest first.
- Modify Channel: `PATCH /channels/{channel.id}`. For a thread the body
  can hold `archived` (boolean), `locked`, `auto_archive_duration`,
  `name` and more. Setting `archived` to `false` needs
  `SEND_MESSAGES_IN_THREADS` when the thread is not locked; other cases
  need `MANAGE_THREADS`.
- The panel adds an `archive` button to active thread rows and a
  `load archived` button with an `unarchive` button on each archived
  row. Both send `PATCH /channels/{id}` with `{ archived: true }` or
  `{ archived: false }`.

## Channel webhooks

Source: Discord Developer Docs, Webhook Resource
(https://docs.discord.com/developers/resources/webhook#create-webhook,
https://docs.discord.com/developers/resources/webhook#get-channel-webhooks,
https://docs.discord.com/developers/resources/webhook#delete-webhook).

- Create Webhook: `POST /channels/{channel.id}/webhooks` with
  `{ name }`. Needs `MANAGE_WEBHOOKS`. The name is 1 to 80 chars and
  cannot contain `clyde` or `discord` (case-insensitive). Returns a
  webhook object with a token for incoming webhooks.
- Get Channel Webhooks: `GET /channels/{channel.id}/webhooks`. Needs
  `MANAGE_WEBHOOKS`. Returns an array of webhook objects. The token is
  only present for incoming webhooks when the caller can manage them.
- Delete Webhook: `DELETE /webhooks/{webhook.id}`. Needs
  `MANAGE_WEBHOOKS`. Success is 204. Code 10015 means unknown webhook,
  which the panel treats as already gone.
- The panel builds the webhook URL from the id and token with the current
  API base, fills the hidden `WEBHOOK URL` field on `use`, and turns on
  webhook mode. The URL and token never go to the log, the notice or the
  receipt. Deleting the webhook that is saved in the panel clears the
  saved URL.
