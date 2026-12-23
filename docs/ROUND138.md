# Round 138 - polls, soundboard send and edit, voice states, invite targets and server webhooks (1.80.0)

Date: 2026-12-23.

This round adds a POLLS fold, send and edit blocks in SOUNDBOARD, voice
states and all regions in VOICE, server invites and invite target users in
INVITE, and server webhooks in WEBHOOKS. All of it is token mode only.

## Polls

- The API box has a `POLLS` fold in token mode with `load voters` and
  `end poll`.
- `load voters` sends
  `GET /channels/{channel.id}/polls/{message.id}/answers/{answer_id}` with
  `limit` (1 to 100, default 25) and optional `after`. Rows show the name,
  the ID and `bot` when it is a bot, with `copy` for the user ID.
- `end poll` needs a second press inside 4 seconds and sends
  `POST /channels/{channel.id}/polls/{message.id}/expire`. The result card
  shows the question, `message <id> · ended` or `open`, the expiry, multi
  pick when set, and each answer with its vote count and `my vote`.
- `api.POLL_ANSWER_ID_MIN`, `api.POLL_ANSWER_ID_MAX`,
  `api.POLL_VOTERS_LIMIT_MAX`, `api.pollAnswerFromJson`, `api.pollFromJson`,
  `api.pollAnswersUrl`, `api.pollExpireUrl`, `api.getPollVoters` and
  `api.endPoll` hold the check and request side.

## Soundboard send and edit

- The `SOUNDBOARD` fold has a `send sound` block with `VOICE CHANNEL ID`
  (empty means the target channel), `SOUND ID` and optional
  `SOURCE SERVER ID`. `send sound` sends
  `POST /channels/{channel.id}/send-soundboard-sound` with `sound_id` and
  `source_guild_id` when set.
- The `edit sound` block has `SOUND ID`, `NEW NAME` (2 to 32 chars),
  `NEW VOLUME` (0 to 1), `NEW EMOJI` (an emoji or ID, `none` clears) and
  `REASON` (max 512 chars). `load sound` reads
  `GET /guilds/{guild.id}/soundboard-sounds/{sound.id}` and fills the
  fields. `save sound` sends only the changed fields to
  `PATCH /guilds/{guild.id}/soundboard-sounds/{sound.id}` with the reason
  in `X-Audit-Log-Reason`.
- `api.sendSoundboardSoundUrl`, `api.sendSoundboardSound`,
  `api.getGuildSoundboardSound` and `api.modifyGuildSoundboardSound` hold
  the check and request side.

## Voice states and all regions

- The `VOICE` fold has an `all regions` button that reads
  `GET /voice/regions` and lists every region for the account.
- The `voice state` block has `USER ID` (empty means you),
  `MOVE TO CHANNEL ID`, `load state`, `suppress`, `unsuppress`,
  `request to speak` and `clear request`.
- `load state` reads `GET /guilds/{guild.id}/voice-states/@me` or
  `/{user.id}` and shows the channel, `suppressed`, `wants to speak` and
  the mute, deaf, camera and stream flags, with `copy` for the user ID.
- The change buttons send `PATCH` with `suppress`, `channel_id` and
  `request_to_speak_timestamp` (an ISO time or `null`).
- `api.voiceRegionsUrl`, `api.listVoiceRegions`, `api.guildVoiceStateUrl`,
  `api.voiceStateFromJson`, `api.getVoiceState` and `api.modifyVoiceState`
  hold the check and request side.

## Server invites and invite target users

- The `INVITE` fold has a `server invites` block. `load server invites`
  reads `GET /guilds/{guild.id}/invites` and rows show the link, the age
  and uses, the inviter and the channel name, with `copy` and a two-step
  `revoke` that sends `DELETE /invites/{invite.code}`.
- The `invite target users` block has `INVITE CODE OR LINK`, `USER ID`,
  `BULK USER IDS` (max 1000), `load targets`, `add user`, `remove user`,
  `bulk add`, `bulk remove` and `job status`.
- `load targets` reads the CSV text from
  `GET /invites/{invite.code}/target-users`. `add user` and `remove user`
  send `PUT` and `DELETE` to
  `/invites/{invite.code}/target-users/{user.id}`. `bulk add` and
  `bulk remove` send `POST` to `/bulk-add` and `/bulk-delete` with
  `user_ids`. `job status` reads
  `GET /invites/{invite.code}/target-users/job-status` and shows the
  status, processed and total users and any error.
- `api.guildInvitesUrl`, `api.listGuildInvites`, `api.inviteTargetUsersUrl`,
  `api.inviteTargetBulkUrl`, `api.inviteTargetJobUrl`,
  `api.parseTargetUsersCsv`, `api.textRequest`, `api.getInviteTargetUsers`,
  `api.addInviteTargetUser`, `api.removeInviteTargetUser`,
  `api.bulkInviteTargetUsers`, `api.getInviteTargetJob` and
  `api.VOICE_STATE_JOB_NAMES` hold the check and request side.

## Server webhooks

- The `WEBHOOKS` fold has a `server webhooks` block. `load server webhooks`
  reads `GET /guilds/{guild.id}/webhooks` and rows show the name, ID, type,
  channel and `token ready` or `no token in the reply`, with `use` and
  `copy`. `use` fills the webhook URL and turns on webhook mode.
- `api.guildWebhooksUrl` and `api.listGuildWebhooks` hold the request side.

## Checks

- 996 unit tests pass (`npm test` and `npm run check`), 0 fail. New
  `tests/round138.test.js` has 31 tests.
- New browser check `tools/round138-check.js` passes all sections A to G
  and 6 renders.
- Full Chromium suite re-run and pass: browser-check, discord-check,
  round108 to round138.
