# Round 1.52.0 research

Date: 2026-12-23. Sources read before the design.

## Forum and media threads

Source: Discord Developer Docs, Channel Resource, Start Thread in Forum or
Media Channel
(https://docs.discord.com/developers/resources/channel#start-thread-in-forum-or-media-channel).

- `POST /channels/{channel.id}/threads` creates a new thread in a forum or
  media channel and sends a message inside it. It returns a channel object
  with a nested `message` object.
- The created thread type is `PUBLIC_THREAD` (11).
- `name` is 1 to 100 characters.
- `auto_archive_duration` can be 60, 1440, 4320 or 10080 minutes.
- `message` is a forum thread message params object. It needs at least one of
  `content`, `embeds`, `sticker_ids`, `components` or `files[n]`. `content` is
  up to 2000 characters.
- `applied_tags` is an array of tag IDs for a `GUILD_FORUM` or `GUILD_MEDIA`
  channel.
- The current user needs `SEND_MESSAGES` in the forum or media channel.
- A forum or media channel can only contain threads, so a plain message to
  the parent channel ID fails.

Source: Discord Developer Docs, Channel Resource, Channel Object and Channel
Flags (https://docs.discord.com/developers/resources/channel#channel-object).

- `available_tags` is the set of tag objects for a `GUILD_FORUM` or
  `GUILD_MEDIA` channel. Each tag has `id`, `name`, `moderated`, `emoji_id`
  and `emoji_name`.
- Channel flag `REQUIRE_TAG` is `1 << 4` (16). When it is set, a new thread
  needs at least one tag in `applied_tags`.
- `default_auto_archive_duration` is the default archive time for new threads.

Decision: when Check channel finds a forum or media channel, show a small
`new forum thread` box. The first queue line becomes the starter message, the
thread name defaults to the first line (max 100 chars), and the tag select
shows `available_tags`. A forum with `REQUIRE_TAG` blocks until a tag is
picked. On success the new thread ID becomes the channel ID, the first line
leaves the queue (so it is not sent twice), and the panel checks the new
thread. The starter message is rendered with the same tokens and variables as
a normal send.

## Server channel list

Source: Discord Developer Docs, Guild Resource, Get Guild Channels
(https://docs.discord.com/developers/resources/guild#get-guild-channels).

- `GET /guilds/{guild.id}/channels` returns a list of guild channel objects.
- It does not include threads.
- Channels the user cannot view are omitted.

Decision: after Check channel reads a server channel, `guildId` is known. A
`List channels` button calls `GET /guilds/{guild.id}/channels`, keeps the
sendable types plus forum and media, sorts by `position` then name, and shows
a picker. Picking a channel fills the channel ID and runs Check channel. The
token stays in the Authorization header and never enters the result.

## Announcement publish

Source: Discord Developer Docs, Message Resource, Crosspost Message
(https://docs.discord.com/developers/resources/message#crosspost-message).

- `POST /channels/{channel.id}/messages/{message.id}/crosspost` publishes a
  message in an announcement channel to every server that follows it.
- It returns a message object.
- The current user needs `SEND_MESSAGES` for their own message.
- Error `40033` means the message has already been crossposted.
- Only `GUILD_ANNOUNCEMENT` channels (type 5) can be crossposted.

Source: Discord Developer Docs, Message Resource, Create Message
(https://docs.discord.com/developers/resources/message#create-message).

- A successful create message reply is a message object with `id`. The panel
  now keeps that `id` in the send result so it can crosspost the same message.

Decision: add a `publish announcement` switch in TIMING, off by default and
saved in the config. After a live send in an announcement channel, the panel
calls the crosspost endpoint with the message ID from the send reply. A
publish failure logs a warning and does not fail the send. A message that is
already published counts as done. Other channel types skip the call.

## Timeouts and errors

The new calls use the same 15 s AbortController timeout as `send`,
`channelInfo` and `currentUser`. A 401, 403, 404, 429 and 400 detail are named
with short messages. The token stays in the Authorization header and never
enters a result, the log, the notice or the doctor.
