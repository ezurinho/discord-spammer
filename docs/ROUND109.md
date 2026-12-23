# Round 109 - target checks, account check, reply and TTS (1.51.0)

Date: 2026-12-23.

This round closes gaps found while reading the Discord docs again. The panel
now checks what a channel can take, shows which account the token belongs to,
and can send a reply or a TTS message. Legit also waits before Discord says
the bucket is empty.

## What was missing

- The panel only read the channel name. A forum, voice, category or stage
  channel ID looked fine and failed later with a 400 or 404.
- The token check only looked at the token shape. A wrong or expired token
  looked fine until the first send.
- Check channel only checked the first channel, not the extra rotation
  channels.
- A message could not be a reply and could not be a TTS message.
- The panel waited only after a 429. Discord sends `X-RateLimit-Remaining: 0`
  and `X-RateLimit-Reset-After` before the 429, so the next send can wait
  first.

## Target checks

- `api.channelTypeInfo(value)` names the type and marks the sendable types:
  0 text, 5 announcement, 10 announcement thread, 11 public thread,
  12 private thread.
- `api.channelBlock(info)` returns one short reason for each blocked type:
  direct messages, forum, media, voice, category, stage, directory and any
  other type. A missing type reads as text so old mocks still work.
- `api.channelInfo` returns `type`, `typeName`, `direct`, `sendable`, `nsfw`,
  `guildId`, `parentId`, `topic` and `slowmode`.
- Check channel checks every target in the rotation, blocks a bad type with
  the channel label, and names the type and NSFW flag in the ready line.
- Start blocks a run when the main channel or an extra channel cannot take
  messages. Readiness shows `blocked` for a blocked channel.
- The doctor adds the channel type, NSFW and blocked state to the Send
  channel row.

## Account check

- `api.currentUser(options)` calls `GET /users/@me` with the same 15 s
  timeout as the other calls. A 401 says `Token expired or invalid.`; a 429
  returns the wait time.
- The token row has a `Check token` button. The account line shows
  `Account @name · ID 123` (plus `· bot` for a bot token) or the error.
- The notice says `Token belongs to @name.` and the log says
  `Token account checked: @name.`
- The doctor adds a `Token account` row. The token never enters the result,
  the log, the notice or the doctor.

## Reply and TTS

- `core.messageId(value)` accepts a snowflake of 15 to 22 digits.
- `config.replyTo` and `config.tts` are saved with the config, both off by
  default. The fields sit in the Advanced group `reply & tts`.
- `api.buildRequest` adds `message_reference: { message_id, channel_id,
  fail_if_not_exists: false }` and `tts: true` only when asked.
- A reply needs one channel. Start blocks a reply with extra channels:
  `Reply to message needs one channel. Clear extra channels or the reply ID.`
- A bad reply ID is blocked: `Reply message ID must be 15 to 22 digits.`
- With `no pings` on and a reply, `allowed_mentions.replied_user` is false,
  so the reply does not ping the author.

## Rate bucket wait

- `core.bucketWaitMs(info, now)` reads the last reply for the send channel.
  When `remaining` is 0, it returns the time until the reset plus a 100 ms
  margin.
- In Legit mode, before a send, the run waits when the bucket is empty. It
  logs `bucket empty · wait Ns` and shows the notice `Rate bucket empty.
  Waiting Ns seconds before the next send.` Rage keeps its no-wait rule.
- A 429 wait already covers the reset, so the next try does not wait twice.

## Tests and renders

- `tests/round109.test.js`: unit and source checks for every item above.
- `tools/round109-check.js`: offline Chromium check with mocked routes
  (Check token 200 and 401, forum and voice blocks, thread and NSFW info,
  Check all rotation channels, reply and TTS POST body, no pings reply,
  reply with rotation block, bad reply ID block, bucket wait timing) and
  renders at 1920, 1440 and 390 px plus the account line and the reply & tts
  group.
- Renders: `docs/renders/panel-round109-1920x1080.png`,
  `panel-round109-1440x900.png`, `panel-round109-390x844.png`,
  `panel-round109-account-1440x900.png`,
  `panel-round109-reply-tts-1440x900.png`.
- Research: `docs/research/round-1.51.0.md`.
- Manual checks: `docs/VERIFY.md` section 63.
