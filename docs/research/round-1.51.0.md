# Round 1.51.0 research

Date: 2026-12-23. Sources read before the design.

## Discord message create body

Source: Discord Developer Docs, Message Resource, Create Message
(https://docs.discord.com/developers/resources/message#create-message).

- `content` is up to 2000 characters.
- `tts` is a boolean: true sends the message as a text-to-speech message.
  The user needs the `SEND_TTS_MESSAGES` permission.
- `message_reference` makes the message a reply or a forward. The object has
  `type` (0 DEFAULT for a reply, 1 FORWARD), `message_id`, `channel_id`,
  `guild_id` and `fail_if_not_exists` (default true). A reply needs
  `message_id`; `channel_id` is optional when creating a reply but is always
  present in the response.
- `allowed_mentions` has `parse`, `roles`, `users` and `replied_user`.
  `replied_user` defaults to true for replies, so a reply pings the author of
  the replied message unless it is set to false.
- `flags` is a bitfield. Only `SUPPRESS_EMBEDS` (4), `SUPPRESS_NOTIFICATIONS`
  (4096), `IS_VOICE_MESSAGE` and `IS_COMPONENTS_V2` can be set on create.
  TTS is a body field, not a flag.

Decision: add an optional `replyTo` message ID and a `tts` switch, both off by
default. `buildRequest` adds `message_reference: { message_id, channel_id,
fail_if_not_exists: false }` and `tts: true` only when asked. A reply needs one
channel, so Start blocks a reply with extra channels. When `no pings` is on
with a reply, `allowed_mentions` also sets `replied_user: false`.

## Discord channel types

Source: Discord Developer Docs, Channel Resource, Channel Object and Channel
Types (https://docs.discord.com/developers/resources/channel#channel-object).

- 0 GUILD_TEXT, 1 DM, 2 GUILD_VOICE, 3 GROUP_DM, 4 GUILD_CATEGORY,
  5 GUILD_ANNOUNCEMENT, 10 ANNOUNCEMENT_THREAD, 11 PUBLIC_THREAD,
  12 PRIVATE_THREAD, 13 GUILD_STAGE_VOICE, 14 GUILD_DIRECTORY,
  15 GUILD_FORUM, 16 GUILD_MEDIA.
- A forum or media channel can only contain threads, so a message needs a
  thread ID, not the parent channel ID.
- The channel object also carries `guild_id`, `parent_id`, `topic`, `nsfw`
  and `rate_limit_per_user` (0 to 21600 seconds).

Decision: `api.channelTypeInfo` names the type and marks the sendable types
(0, 5, 10, 11, 12). `api.channelBlock` returns one short reason for each
blocked type. `channelInfo` returns `typeName`, `sendable`, `nsfw`, `guildId`,
`parentId` and `topic`. Check channel, Start, readiness and the doctor block
or name the channel type before a run. A missing type reads as text so old
mocks and partial replies keep working.

## Discord current user

Source: Discord Developer Docs, User Resource, Get Current User
(https://docs.discord.com/developers/resources/user#get-current-user).

- `GET /users/@me` returns the user object of the requester's account:
  `id`, `username`, `global_name`, `discriminator`, `bot` and more.
- A bad or expired token answers 401.

Decision: add `api.currentUser` with the same 15 s timeout and AbortController
as `channelInfo`. The panel gets a `Check token` button and an account line
(`Account @name · ID 123`). The doctor gets a `Token account` row. The token
stays in the Authorization header and never enters the result.

## Discord rate limits

Source: Discord Developer Docs, Rate Limits
(https://docs.discord.com/developers/topics/rate-limits).

- "Your app should parse response headers to prevent hitting the limit, and
  to respond accordingly in case you do."
- `X-RateLimit-Remaining` is the number of requests left in the bucket.
- `X-RateLimit-Reset-After` is the seconds until the bucket resets.
- `X-RateLimit-Scope` on a 429 can be `user`, `global` or `shared`.
- A common client rule: when `Remaining` reaches 0, hold the next request for
  that key until `Reset-After` passes.

Decision: add `core.bucketWaitMs(info, now)`. When the last reply for the
send channel said `remaining: 0`, Legit waits until the reset plus a 100 ms
margin before the next send and logs `bucket empty · wait Ns`. Rage keeps its
no-wait rule. A 429 wait already covers the reset, so the next try does not
wait twice.

## API version

Source: Discord Developer Docs, API Reference, API Versioning
(https://docs.discord.com/developers/reference#api-versioning).

- v10 and v9 are both listed as Available. v8 and older are deprecated.
- The panel stays on v9; the page host rule from 1.50.0 still applies.

## Timeouts

Source: MDN AbortController
(https://developer.mozilla.org/en-US/docs/Web/API/AbortController).

`currentUser` keeps the timer on until the body read finishes, like `send` and
`channelInfo`. A hung account check cannot leave the button stuck.
