# Round 1.53.0 research

Date: 2026-12-23. Sources read before the design.

## Delete a message

Source: Discord Developer Docs, Message Resource, Delete Message
(https://docs.discord.com/developers/resources/message#delete-message).

- `DELETE /channels/{channel.id}/messages/{message.id}` deletes one message.
- It returns a 204 empty response on success.
- In a guild channel, deleting a message that was not sent by the current user
  needs the `MANAGE_MESSAGES` permission. Deleting your own message needs no
  extra permission.
- It fires a Message Delete Gateway event.

Source: Discord Developer Docs, Message Resource, Bulk Delete Messages
(https://docs.discord.com/developers/resources/message#bulk-delete-messages).

- `POST /channels/{channel.id}/messages/bulk-delete` deletes 2 to 100 messages
  in one request.
- It works only on guild channels and needs `MANAGE_MESSAGES`.
- It will not delete messages older than 2 weeks. It fails with a 400 if any
  message is older or if the list has duplicate IDs.

Decision: use the single delete endpoint for the messages this panel sent.
It works for own messages without `MANAGE_MESSAGES`, has no 14-day limit and
no 2-message minimum. A 404 with code `10008` (Unknown Message) means the
message is already gone, so the panel counts it as done. A 429 waits for
`retry_after` and tries the same message again.

## Delete after send

Source: kyan0045/Spammer README
(https://github.com/kyan0045/Spammer).

- The selfbot has `Delete` (true/false) and `DeleteSpeed` (milliseconds before
  deleting a sent message, max 600000).
- It backs off when Discord rate limits a channel.

Source: fanesz/Discord-Spam-Bot README
(https://github.com/fanesz/Discord-Spam-Bot).

- It has `!!undo` for the last sent message and `!!undoall` for every message
  sent since the bot started.

Decision: add a TIMING field `delete after` in seconds (0 = off, 1 to 3600).
After a live send, the panel keeps the message ID and schedules one delete
after the delay. A delete failure logs a warning and the send still counts as
sent. The receipt also gets a `delete sent · N` button that deletes the
messages of the last live run one by one, with a small gap and a 429 wait.
The button stays for failed messages so the person can retry.

## Clear errors for common Discord codes

Source: Discord Developer Docs, Opcodes and Status Codes
(https://docs.discord.com/developers/topics/opcodes-and-status-codes).

- `10008` Unknown message.
- `50001` Missing access.
- `50006` Cannot send an empty message.
- `50007` Cannot send messages to this user.
- `50013` Missing permissions.
- `50034` Cannot send a message over 2000 characters.
- `50083` Tried to perform an operation on an archived thread.
- `160005` Thread is locked.
- `160014` You cannot forward a message whose content you cannot read.

Decision: map these codes to one short sentence in `api.friendlyError` and use
it in `api.classify` and `api.deleteMessage`. Unknown codes keep the real
message from Discord, and `50035` (Invalid Form Body) keeps the field detail.

## Forum archive time

Source: Discord Developer Docs, Channel Resource, Start Thread in Forum or
Media Channel
(https://docs.discord.com/developers/resources/channel#start-thread-in-forum-or-media-channel).

- `auto_archive_duration` can be 60, 1440, 4320 or 10080 minutes.
- The API helper already accepted it, but the panel had no field for it.

Decision: add an `ARCHIVE AFTER` select in the forum thread box with the
server default, 1 hour, 1 day, 3 days and 7 days. The value goes in the thread
create body only when it is one of the four allowed numbers.

## Channel picker filter

Source: Discord Developer Docs, Guild Resource, Get Guild Channels
(https://docs.discord.com/developers/resources/guild#get-guild-channels).

- `GET /guilds/{guild.id}/channels` returns every channel the user can view.
- A large server can return many channels, so a long select is hard to use.

Decision: add a `filter channels` input above the picker. It matches every
typed word against the channel name and type, keeps the current choice when it
still matches, and shows `N of M channels` under the select. The filter is not
saved and makes no API call.

## Timeouts and errors

The new delete call uses the same 15 s AbortController timeout as the other
calls. The token stays in the Authorization header and never enters a result,
the log, the notice or the doctor.
