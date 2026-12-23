# Round 1.77.0 research

Date: 2026-12-23. Sources read before the design.

## Server settings

Source: Discord Developer Docs, Guild Resource (Get Guild, Modify Guild,
Get Guild Preview, Get Guild Vanity URL, Modify Guild Incident Actions)
(https://docs.discord.com/developers/resources/guild).

- `GET /guilds/{guild.id}?with_counts=true` returns the guild object with
  `approximate_member_count` and `approximate_presence_count`.
- `PATCH /guilds/{guild.id}` edits the guild. It needs `MANAGE_GUILD` and
  takes `X-Audit-Log-Reason`. Fields used here: `name` (2 to 100 chars),
  `description` (0 to 120 chars, null clears), `verification_level`
  (0 to 4), `default_message_notifications` (0 all, 1 mentions),
  `explicit_content_filter` (0 disabled, 1 members without roles, 2 all),
  `afk_channel_id`, `afk_timeout` (60, 300, 900, 1800 or 3600),
  `system_channel_id`, `rules_channel_id`, `public_updates_channel_id`,
  `safety_alerts_channel_id` and `premium_progress_bar_enabled`.
- `GET /guilds/{guild.id}/preview` returns the public preview: name,
  description, features, emoji and sticker lists, member and presence
  counts. The guild must be discoverable when the user is not in it.
- `GET /guilds/{guild.id}/vanity-url` returns a partial invite with
  `code` and `uses`. `code` is null when no vanity URL is set. Needs
  `MANAGE_GUILD`.
- `PUT /guilds/{guild.id}/incident-actions` takes
  `invites_disabled_until` and `dms_disabled_until` as ISO8601 times or
  null. Both can be at most 24 hours in the future. Needs `MANAGE_GUILD`.

## Widget

Source: Discord Developer Docs, Guild Resource, Guild Widget Settings,
Modify Guild Widget, Get Guild Widget, Get Guild Widget Image.

- `GET /guilds/{guild.id}/widget` returns `{ enabled, channel_id }`.
  Needs `MANAGE_GUILD`.
- `PATCH /guilds/{guild.id}/widget` takes `enabled` and `channel_id`
  (null means no invite channel).
- `GET /guilds/{guild.id}/widget.json` returns the public widget: name,
  `instant_invite`, `presence_count`, voice and stage channels and up to
  100 anonymized members. It returns 403 when the widget is off.
- `GET /guilds/{guild.id}/widget.png?style=...` returns a PNG with no
  auth. Styles: shield, banner1, banner2, banner3, banner4.

## Onboarding

Source: Discord Developer Docs, Guild Resource, Guild Onboarding Object,
Get Guild Onboarding, Modify Guild Onboarding.

- `GET /guilds/{guild.id}/onboarding` returns `enabled`, `mode`
  (0 default, 1 advanced), `default_channel_ids` and `prompts`.
- A prompt has `id`, `type` (0 multiple choice, 1 dropdown), `title`,
  `single_select`, `required`, `in_onboarding` and `options`. An option
  has `id`, `title`, `description`, `channel_ids`, `role_ids` and
  `emoji_id`, `emoji_name`, `emoji_animated`.
- `PUT /guilds/{guild.id}/onboarding` takes `prompts`,
  `default_channel_ids`, `enabled` and `mode`. Needs `MANAGE_GUILD`
  and `MANAGE_ROLES` and takes `X-Audit-Log-Reason`. When enabled, the
  guild needs at least 7 default channels and 5 of them must allow
  sending messages for @everyone.

## Integrations

Source: Discord Developer Docs, Guild Resource, Integration Object,
Get Guild Integrations, Delete Guild Integration.

- `GET /guilds/{guild.id}/integrations` returns up to 50 integrations.
  Needs `MANAGE_GUILD`.
- An integration has `id`, `name`, `type` (twitch, youtube, discord,
  guild_subscription), `enabled`, `syncing`, `role_id`,
  `expire_behavior`, `expire_grace_period`, `account` (`id`, `name`),
  `application` (`name`, `description`), `user`, `subscriber_count`
  and `scopes`.
- `DELETE /guilds/{guild.id}/integrations/{integration.id}` removes one
  and its webhooks. Needs `MANAGE_GUILD` and takes
  `X-Audit-Log-Reason`.

## Stage instances

Source: Discord Developer Docs, Stage Instance Resource
(https://docs.discord.com/developers/resources/stage-instance).

- `GET /stage-instances/{channel.id}` returns the stage instance for a
  stage channel.
- `POST /stage-instances` takes `channel_id`, `topic` (1 to 120 chars),
  `privacy_level` (1 public, 2 guild only, default 2),
  `send_start_notification` and `guild_scheduled_event_id`.
- `PATCH /stage-instances/{channel.id}` takes `topic` and
  `privacy_level`. `DELETE /stage-instances/{channel.id}` ends it.
- All need the user to be a stage moderator and take
  `X-Audit-Log-Reason`.

## Voice

Source: Discord Developer Docs, Guild Resource (Get Guild Voice Regions)
and Channel Resource (Set Voice Channel Status).

- `GET /guilds/{guild.id}/regions` returns voice region objects: `id`,
  `name`, `optimal`, `deprecated`, `custom`.
- `PUT /channels/{channel.id}/voice-status` takes `status` (up to 500
  chars, null clears). Needs `SET_VOICE_CHANNEL_STATUS` and
  `MANAGE_CHANNELS` when the user is not in the voice channel. Takes
  `X-Audit-Log-Reason`.

## Role edit

Source: Discord Developer Docs, Guild Resource, Modify Guild Role.

- `PATCH /guilds/{guild.id}/roles/{role.id}` takes `name` (max 100),
  `color` (integer), `hoist`, `mentionable` and `permissions` (bitwise
  string). Needs `MANAGE_ROLES` and takes `X-Audit-Log-Reason`.
- `GET /guilds/{guild.id}/roles/{role.id}` returns one role.

## Member edit

Source: Discord Developer Docs, Guild Resource, Modify Guild Member.

- `PATCH /guilds/{guild.id}/members/{user.id}` takes `nick` (null
  clears), `mute`, `deaf` and `channel_id` (null disconnects from
  voice). Needs the matching permissions and takes
  `X-Audit-Log-Reason`.
- `GET /guilds/{guild.id}/members/{user.id}` returns the member with
  `nick`, `mute`, `deaf`, `roles` and `communication_disabled_until`.

## Channel overwrites and move

Source: Discord Developer Docs, Channel Resource (Edit Channel
Permissions, Delete Channel Permission) and Guild Resource (Modify Guild
Channel Positions, Follow Announcement Channel).

- `PUT /channels/{channel.id}/permissions/{overwrite.id}` takes
  `allow`, `deny` (bitwise strings) and `type` (0 role, 1 member).
  Needs `MANAGE_ROLES` and takes `X-Audit-Log-Reason`.
- `DELETE /channels/{channel.id}/permissions/{overwrite.id}` removes the
  overwrite.
- `PATCH /guilds/{guild.id}/channels` takes a JSON array of entries with
  `id`, `position`, `parent_id` and `lock_permissions`. At most one
  entry may change `parent_id`. Needs `MANAGE_CHANNELS`.
- `POST /channels/{channel.id}/followers` takes `webhook_channel_id`
  and returns `{ channel_id, webhook_id }`. Needs `MANAGE_WEBHOOKS` in
  the target channel.
