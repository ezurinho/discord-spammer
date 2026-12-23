# Round 139 research - 1.81.0

Date: 2026-12-23.

This round fills five gaps left after round 138: role extras (gradient
colors, icon, emoji and positions), editing a scheduled event, editing an
auto mod rule, editing a webhook, and listing your own DM channels.

## Sources

- Guild roles: https://docs.discord.com/developers/resources/guild
  - Role object: `id`, `name`, `color` (deprecated), `colors` (role colors
    object), `hoist`, `icon` (role icon hash), `unicode_emoji`, `position`,
    `permissions`, `managed`, `mentionable` and `tags`.
  - Role colors object: `primary_color`, `secondary_color` (gradient) and
    `tertiary_color` (holographic). Other fields can only be set when the
    guild has the `ENHANCED_ROLE_COLORS` feature. When sending
    `tertiary_color` the API enforces the holographic style with
    `primary_color = 11127295`, `secondary_color = 16759788` and
    `tertiary_color = 16761760`.
  - Create Guild Role: `POST /guilds/{guild.id}/roles` with `name`,
    `permissions`, `color`, `colors`, `hoist`, `icon` (image data, needs
    `ROLE_ICONS`), `unicode_emoji` (needs `ROLE_ICONS`) and `mentionable`.
    Supports `X-Audit-Log-Reason`.
  - Modify Guild Role Positions: `PATCH /guilds/{guild.id}/roles` takes a
    JSON array of `{ id, position }` and returns every role in the guild.
    Supports `X-Audit-Log-Reason`.
  - Modify Guild Role: `PATCH /guilds/{guild.id}/roles/{role.id}` with the
    same fields; all parameters are optional and nullable.
  - Role icon size: 256 KB, PNG, JPG or GIF (Discord Custom Role Icons FAQ).
- Scheduled events: https://docs.discord.com/developers/resources/guild-scheduled-event
  - Get Guild Scheduled Event: `GET /guilds/{guild.id}/scheduled-events/{event.id}`
    with `with_user_count=true`.
  - Modify Guild Scheduled Event: `PATCH /guilds/{guild.id}/scheduled-events/{event.id}`
    with `channel_id`, `entity_metadata`, `name`, `privacy_level`,
    `scheduled_start_time`, `scheduled_end_time`, `description`,
    `entity_type`, `status`, `image` and `recurrence_rule`. Supports
    `X-Audit-Log-Reason`. When updating `entity_type` to `EXTERNAL`,
    `channel_id` must be `null`, `entity_metadata` with `location` must be
    provided and `scheduled_end_time` must be provided.
  - Event object: `image` is the cover image hash. Cover image limit is
    8 MB (community sources; the docs only say image data).
- Auto mod: https://docs.discord.com/developers/resources/auto-moderation
  - Get Auto Moderation Rule: `GET /guilds/{guild.id}/auto-moderation/rules/{rule.id}`.
  - Modify Auto Moderation Rule: `PATCH /guilds/{guild.id}/auto-moderation/rules/{rule.id}`
    with `name`, `event_type`, `trigger_metadata`, `actions`, `enabled`,
    `exempt_roles` and `exempt_channels`. The trigger type stays the same.
    Supports `X-Audit-Log-Reason`.
- Webhooks: https://docs.discord.com/developers/resources/webhook
  - Get Webhook: `GET /webhooks/{webhook.id}` with the bot token.
  - Modify Webhook: `PATCH /webhooks/{webhook.id}` with `name`, `avatar`
    (image data, max 10 MB) and `channel_id`. Supports
    `X-Audit-Log-Reason`.
- User: https://docs.discord.com/developers/resources/user
  - Get Current User Guilds and DMs: `GET /users/@me/channels` returns the
    DM and group DM channels of the user with `id`, `type`, `recipients`,
    `name` (group DM) and `last_message_id`.

## Notes

- The repo already had role list, create, delete, edit and member roles
  (rounds 130, 132 and 135), event list, create, status and delete (round
  133), auto mod list, create, toggle and delete (round 134), channel and
  server webhooks (rounds 128 and 138) and create DM (round 136). The new
  endpoints above were not covered.
- `roleFromJson` is now shared by list, get, create, modify and positions,
  so every role row has the same shape: `id`, `name`, `color`, `colors`,
  `hoist`, `icon`, `unicodeEmoji`, `mentionable`, `permissions`, `position`,
  `managed` and `everyone`.
- A single color still sends only `color` so old requests stay the same.
  A gradient sends `color` plus `colors`; a 3 color gradient must be the
  holographic values. Clearing a gradient sends `color: 0` and a default
  `colors` object.
- `icon` and `unicode_emoji` are mutually exclusive, so the API rejects
  both in one call and clears the other field when one is set.
- `modifyGuildRolePositions` sends the array body the docs ask for, not an
  object wrapper.
- `modifyGuildScheduledEvent` sets `channel_id: null` when the new type is
  external, and the panel sends `end` and `location` when the type changes.
- The panel edit blocks send only changed fields and say `Nothing changed.`
  when there is nothing to save.
- Create Guild was removed for apps in July 2025, group DM needs OAuth,
  connections need OAuth, application commands and emojis need a bot token,
  entitlements are bot only, and `recurrence_rule`, list guild members,
  get guild ban and get thread member stay out this round.
