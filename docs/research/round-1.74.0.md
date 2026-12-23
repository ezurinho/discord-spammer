# Round 1.74.0 research

Date: 2026-12-23. Sources read before the design.

## Guild bans and moderation

Source: Discord Developer Docs, Guild Resource, Get Guild Bans, Create
Guild Ban, Remove Guild Ban and Remove Guild Member
(https://docs.discord.com/developers/resources/guild#get-guild-bans).

- `GET /guilds/{guild.id}/bans` returns a list of ban objects with
  `reason` and `user`. The query takes `limit` (1 to 1000, default
  50). The panel asks for 25 and shows the user name, ID and reason.
- `PUT /guilds/{guild.id}/bans/{user.id}` creates a ban. The body takes
  `delete_message_seconds` (0 to 604800, default 0). Needs
  `BAN_MEMBERS`.
- `DELETE /guilds/{guild.id}/bans/{user.id}` removes a ban. Needs
  `BAN_MEMBERS`.
- `DELETE /guilds/{guild.id}/members/{user.id}` kicks a member. Needs
  `KICK_MEMBERS`.
- `PATCH /guilds/{guild.id}/members/{user.id}` with
  `communication_disabled_until` sets or clears a timeout. The time is
  an ISO8601 string, up to 28 days (40320 minutes), or `null` to clear.
  Needs `MODERATE_MEMBERS`.
- All four write routes take `X-Audit-Log-Reason` (URL-encoded, max 512
  chars). The panel sends the reason only when it is set.

## Guild roles and member roles

Source: Discord Developer Docs, Guild Resource, Create Guild Role, Delete
Guild Role, Add Guild Member Role and Remove Guild Member Role
(https://docs.discord.com/developers/resources/guild#create-guild-role).

- `POST /guilds/{guild.id}/roles` creates a role with `name` (1 to 100
  chars), `color` (0 to 16777215), `hoist` and `mentionable`. Needs
  `MANAGE_ROLES`.
- `DELETE /guilds/{guild.id}/roles/{role.id}` deletes a role. The
  `@everyone` role and managed roles cannot be deleted, so the panel
  hides the button for them.
- `PUT /guilds/{guild.id}/members/{user.id}/roles/{role.id}` adds a
  role to a member and `DELETE` on the same route removes it. Needs
  `MANAGE_ROLES`.
- The panel reads the color as `#rrggbb` or a number and turns it into
  the integer Discord expects.

## Invite options and Get Invite

Source: Discord Developer Docs, Invite Resource, Get Invite and Create
Channel Invite
(https://docs.discord.com/developers/resources/invite#get-invite).

- `POST /channels/{channel.id}/invites` takes `role_ids` (up to 100
  role IDs given on join) and `target_user_ids` (up to 1000 user IDs
  that can accept the invite).
- `GET /invites/{invite.code}?with_counts=true` returns the invite with
  `guild`, `channel`, `inviter`, `approximate_member_count`,
  `approximate_presence_count`, `expires_at` and `roles`. It works
  without a token.
- The panel accepts a bare code or a `discord.gg` or `discord.com/invite`
  link and shows the counts and roles in one row.

## Search Guild Messages filters

Source: Discord Developer Docs, Guild Resource, Search Guild Messages
(https://docs.discord.com/developers/resources/guild#search-guild-messages).

- The search query takes `mention_everyone` (true or false),
  `include_nsfw` (true to include age-restricted channels),
  `link_hostname` (max 256 chars) and `attachment_filename` (max 1024
  chars).
- The panel adds the four fields to the SEARCH fold, sends them only
  when set and keeps them on `more results`.
