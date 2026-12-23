# Round 1.67.0 research

Date: 2026-12-23. Sources read before the design.

## Guild emojis

Source: Discord Developer Docs, Emoji Resource, List Guild Emojis
(https://docs.discord.com/developers/resources/emoji#list-guild-emojis)
and Message Formatting
(https://docs.discord.com/developers/reference#message-formatting).

- Route: `GET /guilds/{guild.id}/emojis`.
- It returns an array of emoji objects for the server. A custom emoji has
  `id`, `name`, `animated` and `available`.
- `available` can be false when the server lost boosts. An unavailable
  emoji cannot be used, so the picker skips it.
- In message text a custom emoji is `<:name:id>`. An animated emoji is
  `<a:name:id>`. The picker builds the markup for each chip.
- A channel read returns `guild_id` for a guild channel. The picker reads
  the channel first, like the sticker picker, so it never asks for a
  server ID.
- Clicking a chip inserts the markup at the text cursor in the message box.
  It does not send anything and does not change the queue rules.

## Get channel message

Source: Discord Developer Docs, Message Resource, Get Channel Message
(https://docs.discord.com/developers/resources/message#get-channel-message).

- Route: `GET /channels/{channel.id}/messages/{message.id}`.
- On a guild channel it needs `VIEW_CHANNEL` and
  `READ_MESSAGE_HISTORY`.
- It returns one message object with `id`, `content`, `author` and
  `timestamp`.
- The edit tool keeps the raw `content` so a load followed by edit does
  not change spaces or line breaks. An empty or blank message says it has
  no text to edit.
- A 404 with code 10008 means the message is gone. The panel shows the
  short text `Message not found. It may be deleted.`
- Webhook mode cannot read channel messages, so `load message` shows in
  token mode only.

## Start thread without message and leave thread

Source: Discord Developer Docs, Channel Resource, Start Thread without
Message and Leave Thread
(https://docs.discord.com/developers/resources/channel#start-thread-without-message).

- Start Thread without Message: `POST /channels/{channel.id}/threads` with
  `name` (1 to 100 characters), optional `auto_archive_duration` (60,
  1440, 4320 or 10080) and `type` (11 public thread, 12 private thread).
- The docs warn that `type` currently defaults to `PRIVATE_THREAD`. The
  panel sends `type: 11` in every request so the new thread is public.
- Forum and media channels use Start Thread in Forum or Media Channel, so
  the empty thread button is blocked there with a short note.
- Leave Thread: `DELETE /channels/{channel.id}/thread-members/@me`.
  Success is 204 with no body and the thread must not be archived. This
  mirrors Join Thread, which round 124 added.

## Other ideas checked

- Create Channel Invite and Get Channel Invites are real and simple, and
  Bulk Delete Messages needs `MANAGE_MESSAGES` and 2 to 100 IDs. They are
  useful later, but this round keeps the focus on composing and editing.
- Search Guild Messages is restricted by the `MESSAGE_CONTENT` privileged
  intent for apps, so it is not a good fit for a user-token panel.
