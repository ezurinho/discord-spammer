# Round 131 - channel edit, role counts, permission checks and member lookup (1.73.0)

Date: 2026-12-23.

This round adds a CHANNEL EDIT fold, role member counts in ROLES, a PERMS
fold for the new permission endpoints and member lookup by ID in MEMBERS.

## Channel edit

- The API box has a `CHANNEL EDIT` fold in token mode with `CHANNEL NAME`,
  `TOPIC`, `SLOWMODE (S)`, an `age-restricted` switch, `load channel` and
  `save channel`.
- `load channel` sends `GET /channels/{id}` and fills the current values.
  The topic keeps all 1024 chars so a save does not cut it. A direct
  message says `Channel edit works in a server channel.`
- `save channel` sends `PATCH /channels/{id}` with only the changed
  fields: `name`, `topic`, `nsfw` and `rate_limit_per_user`. When nothing
  changed it says `Nothing changed.` and sends no request.
- The hint lists the changes, for example `renames to "news" · changes
  the topic · slowmode 10 s · marks NSFW`. The note says `Editing
  #<name>.` or `Saved #<name>.` The notice says `Channel loaded.` or
  `Channel updated.` The log says `#<channel> · updated channel #<name>
  (<id>)`.
- `api.getChannel` and `api.editChannel` hold the request side. Bad name,
  topic, slowmode and token stop before any request.

## Role member counts

- The ROLES fold has a `load counts` button. It sends `GET
  /guilds/{guild.id}/roles/member-counts` and adds `· N members` (or
  `· 1 member`) to each role row. The map does not include the @everyone
  role.
- The note says `N role counts loaded.` or `No role counts found.` The
  notice says `Loaded role counts.` and the log says `#<channel> · loaded
  role counts`.
- `api.guildRoleMemberCountsUrl` and `api.guildRoleMemberCounts` hold the
  request side.

## Permission checks

- The API box has a `PERMS` fold in token mode with `TARGET` (member or
  role), `SCOPE` (this channel or whole server), `USER OR ROLE ID`, a
  `skip implicit masking` switch and `check perms`.
- The fold uses the four new permission endpoints: `GET
  /guilds/{guild.id}/permissions/member/{user.id}`, `GET
  /guilds/{guild.id}/permissions/role/{role.id}`, `GET
  /channels/{channel.id}/permissions/member/{user.id}` and `GET
  /channels/{channel.id}/permissions/role/{role.id}`.
- Channel checks add `implicit=false` when the switch is on. Rows show
  readable names such as `View Channel` and `Send Messages` plus the raw
  bitfield in the head row. An administrator reply says `Administrator ·
  all permissions.` A zero bitfield says `No permissions.`
- The hint says `checks member <id> in this channel` or `checks role <id>
  in this server`. The note says `N permissions in this channel.` or `N
  permissions in the server.` The notice says `Found N permission(s).`
  and the log says `#<channel> · checked <target> <id> · N permissions`.
- `api.checkPermissions` and `api.permissionNames` hold the request and
  decode side. The flag table has 52 permissions from the Discord docs.

## Member lookup by ID

- The MEMBERS fold has a `find by id` block with `USER ID` and `find by
  id`. It sends `GET /guilds/{guild.id}/members/{user.id}` and shows the
  same member row with `copy` and `mention`.
- The note says `1 member loaded.` The notice says `Found @<name>.` and
  the log says `#<channel> · found member <id>`.
- `api.guildMemberUrl` and `api.guildMember` hold the request side.

## Tests and renders

- `tests/round131.test.js`: unit and source checks for every item above.
- `tools/round131-check.js`: offline Chromium check with mocked routes
  (channel load and save, role counts, permission checks for member and
  role in channel and server, member lookup, errors, reload and clear
  saved) and 5 renders.
- Renders: `docs/renders/panel-round131-1920x1080.png`,
  `panel-round131-1440x900.png`, `panel-round131-390x844.png`,
  `panel-round131-channel-1440x900.png`,
  `panel-round131-perms-1440x900.png`.
