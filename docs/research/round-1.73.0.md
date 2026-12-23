# Round 1.73.0 research

Date: 2026-12-23. Sources read before the design.

## Modify Channel and Get Channel

Source: Discord Developer Docs, Channel Resource, Get Channel and Modify
Channel
(https://docs.discord.com/developers/resources/channel#modify-channel).

- `GET /channels/{channel.id}` returns the channel object with `name`,
  `topic`, `nsfw`, `rate_limit_per_user`, `parent_id`, `flags` and
  `guild_id`.
- `PATCH /channels/{channel.id}` edits a guild channel and needs
  `MANAGE_CHANNELS`. Fields used this round: `name` (1 to 100 chars),
  `topic` (0 to 1024 chars; 0 to 4096 for forum and media), `nsfw`
  (boolean) and `rate_limit_per_user` (0 to 21600 seconds).
- The panel loads the full channel first, keeps the full topic and sends
  only the changed fields. A direct message channel is blocked with
  `Channel edit works in a server channel.`

## Get Guild Role Member Counts

Source: Discord Developer Docs, Guild Resource, Get Guild Role Member
Counts
(https://docs.discord.com/developers/resources/guild#get-guild-role-member-counts).

- Route: `GET /guilds/{guild.id}/roles/member-counts`.
- Returns a map of role ID to the number of members with the role. It
  does not include the @everyone role.
- The panel adds `load counts` to the ROLES fold and shows `· N members`
  on each role row.

## New permission endpoints

Source: Discord Developer Docs, Change Log, October 30, 2026, New
Endpoints for getting member and role permissions for guilds and channels
(https://docs.discord.com/developers/change-log) and the Guild and Channel
resources.

- `GET /guilds/{guild.id}/permissions/member/{user.id}` returns the
  member's computed guild permissions with @everyone.
- `GET /guilds/{guild.id}/permissions/role/{role.id}` returns the role
  permissions with @everyone.
- `GET /channels/{channel.id}/permissions/member/{user.id}` returns the
  member's channel permissions with overwrites.
- `GET /channels/{channel.id}/permissions/role/{role.id}` returns the
  role channel permissions with overwrites.
- Channel routes apply implicit permission masking by default. Set
  `implicit=false` to skip it. The reply is `{ "permissions": "<bitfield
  string>" }`.
- The panel decodes the bitfield with the permission flags from the
  Permissions topic
  (https://docs.discord.com/developers/topics/permissions). The table has
  52 flags from bit 0 to bit 52, including `PIN_MESSAGES` (bit 51) and
  `BYPASS_SLOWMODE` (bit 52).

## Get Guild Member

Source: Discord Developer Docs, Guild Resource, Get Guild Member
(https://docs.discord.com/developers/resources/guild#get-guild-member).

- Route: `GET /guilds/{guild.id}/members/{user.id}`.
- Returns one guild member object with `user`, `nick` and `joined_at`.
- The panel adds a `find by id` block to the MEMBERS fold and reuses the
  member row with `copy` and `mention`.
