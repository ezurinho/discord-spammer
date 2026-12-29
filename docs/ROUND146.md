# Round 146 - create group DM, user connections, add member, delete server and random range (1.88.0)

Date: 2026-12-29.

This round fills the last gaps in the user and guild resources and adds a
range token to the template renderer.

## Create group DM

- The USER fold `group DM` block has a `create group DM` group with
  `ACCESS TOKENS` (one per line, 1 to 9, never saved) and optional `NICKS`
  (`USER ID: NICK` per line, up to 9, nick max 100 chars).
- `create group DM` sends `POST /users/@me/channels` with `access_tokens`
  and an optional `nicks` map. On success the new group DM shows in the
  DM row with `copy` and `use`, the token field clears and the notice says
  `Created group DM <id> with N recipients.`
- `src/api.js`: `GROUP_DM_TOKENS_MAX`, `GROUP_DM_NICKS_MAX`,
  `createGroupDmUrl`, `groupDmTokens`, `cleanGroupDmTokens`,
  `cleanGroupDmNicks` and `createGroupDm`.
- `src/ui.js`: `createGroupDm`, the `paintDm` group DM title and the
  `useDmChannel` type 3 target.

## User connections

- The USER fold has a `connections` group with `load connections`.
- It reads `GET /users/@me/connections` and lists each linked account:
  type, name, ID, verified, visible, friend sync, activity, two-way,
  revoked and the app count, with a `copy` button for the connection ID.
- `src/api.js`: `userConnectionsUrl`, `connectionFromJson` and
  `listUserConnections`.

## Add member

- The MEMBERS fold has an `add member` group with `USER ID`, `ACCESS TOKEN`
  (for add, never saved), `NICK` (optional, max 32 chars), `ROLE IDS`
  (optional, comma separated, up to 100), `mute`, `deaf` and `add member`.
- `add member` sends `PUT /guilds/{guild.id}/members/{user.id}` with
  `access_token` and the optional fields. On success the access token
  field clears and the notice says `Added user <id> to the server.` or
  `Added user <id> to the server with N roles.`
- `src/api.js`: `addGuildMember` and `GUILD_MEMBER_ROLES_MAX`.

## Delete server

- The SERVER fold has a `danger zone` group with `delete server`.
- The first press arms the button for 4 seconds and warns that the delete
  cannot be undone. The second press sends `DELETE /guilds/{guild.id}` and
  hides the server info card. Only the owner can delete a server.
- `src/api.js`: `deleteGuild`.
- `src/ui.js`: `disarmDeleteServer` and `deleteServer`.

## Random range token

- `{random:1-6}` picks a whole number from min to max, both ends included.
  Both numbers take 1 to 9 digits and `max` must be at least `min`.
- A bad range falls back to the plain 4-digit `{random}` value, so old
  templates keep working.
- The INSERT bar adds a `range` button that drops `{random:1-6}` at the
  caret.
- `src/core.js`: `randomRange` and the `{random:min-max}` step in
  `renderTemplate`.

## Tests

- `tests/round146.test.js` (11 checks): group DM tokens, nicks and
  request, connections parse and request, add member body and errors,
  delete server route and errors, random range tokens, panel wiring,
  built bundle and the docs.
- `tools/round146-check.js`: offline Chromium check with mocked routes and
  renders at 1920, 1440 and 390 px.
- 1113 unit tests pass (`npm test` and `npm run check`), 0 fail.
