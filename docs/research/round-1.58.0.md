# Round 1.58.0 research

Date: 2026-12-23. Sources read before the design.

## Embed fields and time

Source: Discord Developer Docs, Message Resource, Embed Structure,
Embed Field Structure and Embed Limits
(https://docs.discord.com/developers/resources/message).

- An embed takes a `fields` array of up to 25 field objects. Each field
  has a `name`, a `value` and an optional `inline` boolean.
- Limits: field name 256 chars, field value 1024 chars. The combined sum
  of title, description, field names, field values, footer text and
  author name across all embeds in one message must not exceed 6000
  chars.
- Leading and trailing whitespace is trimmed. A bad embed gets a 400
  Bad Request reply.
- An embed takes an optional `timestamp` as an ISO8601 string. Discord
  shows it beside the footer in each reader's local time. A timestamp
  alone is not a valid embed: the card still needs a title, text, footer,
  author, image or field.
- Field values take the same markdown as a message. Field names stay
  plain text.

Source: Discord Developer Docs, Webhook Resource, Execute Webhook
(https://docs.discord.com/developers/resources/webhook#execute-webhook).

- If the webhook channel is a forum or media channel, the request must
  carry either `thread_id` in the query string or `thread_name` in the
  JSON/form body. `thread_id` sends in that thread. `thread_name`
  creates a new thread with that name.
- `applied_tags` is an array of tag IDs (snowflakes) for the new thread.
  It only applies when `thread_name` creates the post, and only in
  forum and media channels.
- Tags use the tag ID, not the visible name. Tag IDs come from the
  forum channel's `available_tags` list.
- A forum post can carry up to 5 tags. Discord answers 400 with code
  50035 when the list is longer.

Source: Discord API docs pull request 5559 and channel docs
(https://github.com/discord/discord-api-docs/pull/5559).

- `available_tags` limit is 20. `applied_tags` limit is 5.

## Why this feature

- Round 1.57.0 added one embed card with title, text, color, author,
  footer, image and thumbnail. The next common embed shape is key/value
  rows: status, price, time, links and short lists. Fields are the
  missing part of a rich embed.
- A send time is a small switch and makes news and alert cards show the
  real time in each reader's time zone.
- A webhook in a forum or media channel could not start a new post
  without a `thread_id` in the URL. `thread_name` and `applied_tags`
  make the webhook mode work in forums too.

## Design

- The `EMBED` fold gets a `FIELDS` list under the image row. Each row
  has a name, a value, an `inline` switch and a `×` remove button.
  `add field` adds a row up to 25. Empty rows drop on save.
- The fold gets an `add time` switch. When it is on, the embed gets the
  run start time as an ISO8601 timestamp.
- `core.normalizeEmbedFields` keeps up to 26 rows and one char past
  each limit so the check can still name the error.
- `core.embedFromConfig` checks the field count, each name and value,
  the 6000 char total and the time. `api.cleanEmbed` checks the same
  rules on the request side.
- The preview shows up to 3 field lines and `+N more`, and the footer
  line adds `time on` when the switch is on.
- The webhook box gets `THREAD NAME` and `TAG IDS` fields. A thread
  name starts a new forum post. Tag IDs are comma or space separated and
  need a thread name. A webhook URL with `thread_id` cannot also use a
  thread name.
- The run freezes the thread name and tags at Start with the webhook
  URL. The preflight adds `starts a forum post: <name>` and
  `applies N tag(s)`.

## Not in this round

- Embed footer icon, author URL and author icon are documented but not
  in the panel yet.
- Webhook tag IDs are typed by hand. The panel does not read the forum
  tag list because a webhook GET does not return the channel tags.
- Message components and buttons are not in this round.
