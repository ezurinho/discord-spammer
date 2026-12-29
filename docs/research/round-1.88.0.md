# Round 146 research - 1.88.0

Date: 2026-12-29.

This round fills the last gaps in the user and guild resources from the
Discord API docs and adds a small range token to the template renderer.
The docs pages were not fetched again this round: the endpoints below are
the same docs.discord.com pages used in rounds 136, 139 and 145.

## Sources

- User resource: https://docs.discord.com/developers/resources/user
  - Create Group DM: `POST /users/@me/channels` with `access_tokens` (an
    array of OAuth2 access tokens that have the `gdm.join` scope) and an
    optional `nicks` dictionary that maps a user ID to a nick. Returns a
    DM channel object (type 3).
  - Get Current User Connections: `GET /users/@me/connections` returns an
    array of connection objects: `id`, `name`, `type`, optional `revoked`,
    optional `integrations`, `verified`, `friend_sync`, `show_activity`,
    `two_way_link` and `visibility` (0 none, 1 everyone).
  - Get User Connection: `GET /users/@me/connections/{type}/{id}` returns
    one connection. Not in this round because the list already shows every
    connection.
- Guild resource: https://docs.discord.com/developers/resources/guild
  - Add Guild Member: `PUT /guilds/{guild.id}/members/{user.id}` with
    `access_token` (an OAuth2 access token with the `guilds.join` scope)
    and optional `nick`, `roles`, `mute` and `deaf`. Returns the member
    object (201) or 204.
  - Delete Guild: `DELETE /guilds/{guild.id}`. Only the server owner can
    delete a server. Returns 204 and cannot be undone.
- Group DM limits: a group DM holds up to 10 users. With you in the group,
  the create call takes up to 9 access tokens. A nick is 1 to 100 chars,
  the same limit as the add recipient tool from 1.87.0.
- Template tokens: the panel already fills `{random}` with 4 digits. A
  range form `{random:min-max}` picks a whole number from min to max, both
  ends included.

## Notes

- `api.createGroupDm` sends `access_tokens` and only adds `nicks` when the
  list is not empty. Tokens are trimmed, split on lines, spaces or commas,
  deduplicated and capped at 9. The panel clears the token field after a
  successful create and never saves, logs or shows a token.
- `api.cleanGroupDmNicks` reads one `USER ID: NICK` line per nick. A line
  with no colon, a bad user ID, an empty nick or a nick over 100 chars
  stops with a short message. Up to 9 nicks.
- `api.listUserConnections` maps each connection with `connectionFromJson`.
  The panel shows the type, name, ID and the true flags on one small line,
  plus a `copy` button for the connection ID.
- `api.addGuildMember` reuses the member URL from 1.31. It checks the
  access token, nick (max 32), role IDs (15 to 22 digits, up to 100,
  deduplicated through `parseIdList`) and sends `mute` and `deaf` only when
  the switch is on. The panel clears the access token field after a
  successful add.
- `api.deleteGuild` sends one DELETE to `/guilds/{id}`. The panel uses the
  same two-step press as leave server and delete channel: the first press
  arms the button for 4 seconds, the second press sends the request. On
  success the server info card hides. Only the server owner can do this.
- `core.renderTemplate` adds `{random:min-max}`. Both numbers take 1 to 9
  digits, `max` must be at least `min`, and the result includes both ends.
  A bad range falls back to the plain 4-digit `{random}` value, so old
  templates keep working.
- `paintDm` now names a group DM with its type and recipients, and `use`
  marks a group DM as type 3 instead of type 1.
- Not in this round: Get User Connection by type and id, Get Guild New
  Member Welcome, application commands, entitlements, SKU subscriptions,
  modal components and Color Picker.
