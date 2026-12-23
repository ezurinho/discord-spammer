# Round 1.65.0 research

Date: 2026-12-23. Sources read before the design.

## Recent messages

Source: Discord Developer Docs, Message Resource, Get Channel Messages
(https://docs.discord.com/developers/resources/message#get-channel-messages).

- Route: `GET /channels/{channel.id}/messages`.
- It returns an array of message objects from newest to oldest.
- For a guild channel it needs `VIEW_CHANNEL`. If the user is missing
  `READ_MESSAGE_HISTORY`, no messages are returned.
- Query params: `around`, `before`, `after` and `limit` 1 to 100
  (default 50). `around`, `before` and `after` are mutually exclusive.
- The panel asks for `limit=10`, newest first, and keeps author, short
  text, ID and time for each row. The full `listMessages` helper accepts
  one of `around`, `before` or `after` too.

## Delete message

Source: Discord Developer Docs, Message Resource, Delete Message
(https://docs.discord.com/developers/resources/message#delete-message).

- Route: `DELETE /channels/{channel.id}/messages/{message.id}`.
- On a guild channel, deleting a message that the current user did not
  send needs `MANAGE_MESSAGES`. A user can always delete their own
  message.
- Success is 204 with no body. Error 10008 means the message is gone. The
  panel already treats 10008 as success.
- The recent row uses a second press inside 4 seconds before it sends the
  delete. One click alone never deletes.

## Server stickers

Source: Discord Developer Docs, Sticker Resource, List Guild Stickers
(https://docs.discord.com/developers/resources/sticker#list-guild-stickers).

- Route: `GET /guilds/{guild.id}/stickers`.
- It returns an array of sticker objects for the guild.
- A sticker has `id`, `name`, `description`, `tags` and `format_type`.
  The panel shows `name` on the chip and puts `id` in the STICKERS field.
- A channel read returns `guild_id` for a guild channel. The panel reads
  the channel first, then reads the sticker list after it, so it never asks
  the user for a server ID.
- Token sends and forum thread starters already accept `sticker_ids` with
  up to 3 IDs (round 119). Webhook mode blocks stickers. This round only
  adds a picker for the same field, so the send payload does not change.
