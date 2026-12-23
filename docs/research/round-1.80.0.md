# Round 138 research - 1.80.0

Date: 2026-12-23.

This round fills five gaps left after round 137: poll voters and ending a
poll, sending and editing soundboard sounds, voice states and all voice
regions, server invites with invite target users, and server webhooks.

## Sources

- Poll: https://docs.discord.com/developers/resources/poll
  - Get Answer Voters: `GET /channels/{channel.id}/polls/{message.id}/answers/{answer_id}`
    with `limit` (1 to 100, default 25) and `after` (a user ID). The reply
    has `users` and the poll answer object. `answer_id` is 1 to 10.
  - End Poll: `POST /channels/{channel.id}/polls/{message.id}/expire`
    closes the poll now and returns the message with the poll. Needs Send
    Messages.
  - Poll object: `question.text` (max 300), `answers` with `answer_id` and
    `poll_media` (`text` max 55, `emoji`), `expiry`, `allow_multiselect`,
    `layout_type` (1 default) and `results` (`is_finalized`,
    `answer_counts` with `id`, `count` and `me_voted`).
- Soundboard: https://docs.discord.com/developers/resources/soundboard
  - Send Soundboard Sound: `POST /channels/{channel.id}/send-soundboard-sound`
    with `sound_id` and optional `source_guild_id`. The user must be in the
    voice channel. Returns 204.
  - Get Guild Soundboard Sound: `GET /guilds/{guild.id}/soundboard-sounds/{sound.id}`.
  - Modify Guild Soundboard Sound: `PATCH /guilds/{guild.id}/soundboard-sounds/{sound.id}`
    with `name` (2 to 32), `volume` (0 to 1), `emoji_id` and `emoji_name`
    (null clears). Supports `X-Audit-Log-Reason`.
  - Sound object: `sound_id`, `name`, `volume`, `emoji_id`, `emoji_name`,
    `guild_id`, `available` and `user`.
- Voice: https://docs.discord.com/developers/resources/voice
  - List Voice Regions: `GET /voice/regions` returns every voice region
    for the account.
  - Get Voice State: `GET /guilds/{guild.id}/voice-states/@me` or
    `GET /guilds/{guild.id}/voice-states/{user.id}`.
  - Modify Voice State: `PATCH /guilds/{guild.id}/voice-states/@me` or
    `PATCH /guilds/{guild.id}/voice-states/{user.id}` with `suppress`
    (boolean), `channel_id` (move the user) and
    `request_to_speak_timestamp` (ISO time or null). Returns 204.
  - Voice state object: `guild_id`, `channel_id`, `user_id`, `member`,
    `session_id`, `deaf`, `mute`, `self_deaf`, `self_mute`, `self_stream`,
    `self_video`, `suppress` and `request_to_speak_timestamp`.
- Invite: https://docs.discord.com/developers/resources/invite
  - Get Guild Invites: `GET /guilds/{guild.id}/invites` returns every
    invite in the server with `inviter` and `channel`.
  - Get Invite Target Users: `GET /invites/{invite.code}/target-users`
    returns CSV text with a `user_id` header line.
  - Update Invite Target Users: `PUT /invites/{invite.code}/target-users/{user.id}`
    and `DELETE /invites/{invite.code}/target-users/{user.id}` return 204.
  - Bulk Add and Bulk Delete: `POST /invites/{invite.code}/target-users/bulk-add`
    and `POST /invites/{invite.code}/target-users/bulk-delete` with
    `user_ids` (up to 1000).
  - Get Invite Target Users Job Status: `GET /invites/{invite.code}/target-users/job-status`
    returns `status` (0 unspecified, 1 processing, 2 completed, 3 failed),
    `total_users`, `processed_users`, `created_at`, `completed_at` and
    `error_message`.
- Webhook: https://docs.discord.com/developers/resources/webhook
  - Get Guild Webhooks: `GET /guilds/{guild.id}/webhooks` returns every
    webhook in the server. Needs Manage Webhooks.

## Notes

- The repo already had poll creation in the message box (round 113) and
  channel invites (round 126), soundboard list, add, default and delete
  (round 134), guild voice regions and voice channel status (round 135),
  channel webhooks (round 128) and invite check (round 132). The new
  endpoints above were not covered.
- `POLL_ANSWER_MAX` was already the 55 character answer text limit, so the
  new answer ID limit uses `POLL_ANSWER_ID_MIN` and `POLL_ANSWER_ID_MAX`.
- `inviteFromJson` keeps its old shape so older tests stay the same; the
  server invite list adds `inviterId`, `inviterName` and `channelName` on
  its own rows.
- The target users reply is plain CSV text, so the API layer has a small
  `textRequest` helper next to `jsonRequest`.
- Application commands and application emojis need a bot token, user
  connections need an OAuth scope, group DM recipients do not fit the panel
  and entitlements are bot only, so they stay out.
