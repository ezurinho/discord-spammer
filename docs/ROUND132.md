# Round 132 - moderation, role management, invite upgrades and search filters (1.74.0)

Date: 2026-12-23.

This round adds a MODERATION fold, role create and delete plus member
roles in ROLES, role and target user options plus check invite in INVITE,
and four more search filters in SEARCH.

## Moderation

- The API box has a `MODERATION` fold in token mode with `USER ID`,
  `ACTION` (timeout, remove timeout, kick, ban, unban), `TIMEOUT
  MINUTES`, `DELETE MESSAGES (S)`, `REASON`, `run action` and `load
  bans`.
- Timeout sends `PATCH /guilds/{guild.id}/members/{user.id}` with
  `communication_disabled_until` set to the time plus the minutes.
  Remove timeout sends `null` for the same field.
- Kick sends `DELETE /guilds/{guild.id}/members/{user.id}`. Ban sends
  `PUT /guilds/{guild.id}/bans/{user.id}` with `delete_message_seconds`
  when it is over 0. Unban sends `DELETE /guilds/{guild.id}/bans/{user.id}`.
- Kick, ban and unban need a second press inside 4 seconds. The reason
  goes in the `X-Audit-Log-Reason` header, URL-encoded, max 512 chars.
- `load bans` reads `GET /guilds/{guild.id}/bans?limit=25` and shows
  rows with `@name`, `ID <id> · @username`, `reason: ...` or `no
  reason` and a two-step `unban` button.
- The hint shows the action before it runs, for example `timeout user
  <id> for 60 min` or `ban user <id> · delete 3600 s of messages`.
- `api.guildBansUrl`, `api.guildBanUrl`, `api.listGuildBans`,
  `api.banMember`, `api.unbanMember`, `api.kickMember` and
  `api.timeoutMember` hold the request side.

## Role management

- The ROLES fold has a `create role` block with `ROLE NAME`, `COLOR`,
  `hoist` and `mentionable`. It sends `POST /guilds/{guild.id}/roles`
  and adds the new role to the list.
- Each role row that is not `@everyone` or managed has a `delete`
  button. The first press turns it into `sure?`; the second sends
  `DELETE /guilds/{guild.id}/roles/{role.id}` and removes the row.
- A `member roles` block with `USER ID` and `ROLE ID` feeds `add
  role` (`PUT /guilds/{guild.id}/members/{user.id}/roles/{role.id}`)
  and `remove role` (`DELETE` on the same route).
- `api.guildRoleUrl`, `api.guildMemberRoleUrl`, `api.parseRoleColor`,
  `api.createGuildRole`, `api.deleteGuildRole`, `api.addMemberRole`
  and `api.removeMemberRole` hold the request side.

## Invite upgrades

- The INVITE fold has `ROLE IDS` and `TARGET USER IDS` fields. `create
  invite` adds `role_ids` (up to 100) and `target_user_ids` (up to
  1000) to the body when set.
- A `check invite` block takes a code or link and reads `GET
  /invites/{code}?with_counts=true`. It works without a token.
- The row shows the server, channel, inviter, member count, online
  count, expiry and roles, with a `copy` button.
- `api.inviteCodeFromInput`, `api.parseIdList`, `api.inviteInfoUrl`
  and `api.inviteInfo` hold the request side.

## Search filters

- The SEARCH fold adds a `MENTION @EVERYONE` select (any, mentions
  @everyone, no @everyone), an `include NSFW` switch, `LINK HOST` and
  `FILE NAME`.
- `search messages` adds `mention_everyone`, `include_nsfw`,
  `link_hostname` and `attachment_filename` to the query. `more
  results` reuses them.
- The hint adds `· @everyone`, `· no @everyone`, `· nsfw`, `· host
  <host>` and `· file <file>`.

## Tests and renders

- `tests/round132.test.js`: unit and source checks for every item above.
- `tools/round132-check.js`: offline Chromium check with mocked routes
  (moderation timeout, remove timeout, kick, ban, unban, ban list and
  unban row, role create, delete and member roles, invite options and
  check invite, search filters, errors, reload and clear saved) and 5
  renders.
- Renders: `docs/renders/panel-round132-1920x1080.png`,
  `panel-round132-1440x900.png`, `panel-round132-390x844.png`,
  `panel-round132-mod-1440x900.png`,
  `panel-round132-roles-1440x900.png`.
