# Round 130 - server roles, private archived threads and search filters (1.72.0)

Date: 2026-12-23.

This round adds a ROLES fold, private archived threads in THREADS and
three new search filters in SEARCH.

## Server roles

- The API box has a `ROLES` fold in token mode with `load roles`.
- `load roles` sends `GET /guilds/{guild.id}/roles`. The panel reads the
  target channel once when it needs the server ID. A direct message says
  `Roles work in a server channel.`
- Rows show `@name`, `ID <id>` (with `· color #rrggbb` when the color is
  not zero, `· managed`, `· everyone`) and `position N` (`· mentionable`
  when set). Each row has `copy` and `mention`. `copy` copies the role ID
  and says `Role ID copied.` `mention` inserts `<@&id>` into the message
  box at the cursor and says `Role @<name> added.`
- The fold hint says `optional · list server roles` or `N roles · copy or
  mention`. The note says `N roles loaded.` or `No roles found.` The
  notice says `Loaded N role(s).` and the log says `#<channel> · loaded N
  roles`.
- `api.guildRolesUrl` and `api.guildRoles` hold the request side. Bad
  server and token stop before any request.

## Private archived threads

- The THREADS fold has a `load private archived` button. It sends `GET
  /channels/{id}/users/@me/threads/archived/private?limit=25` and shows
  rows with `#name`, `ID <id> · archived <date>`, `N messages` (`· locked`
  when locked) and `· private`. Rows have `use` and `unarchive`.
- The note says `N private archived threads loaded.` or `No private
  archived threads.` The notice says `Loaded N private archived
  thread(s).`
- `unarchive` sends `PATCH /channels/{id}` with `{ archived: false }` and
  removes the row from the private list. The notice says `Unarchived
  thread #<name>.` and the log says `#<channel> · unarchived thread
  #<name> (<id>)`.
- `api.privateArchivedThreadsUrl` and `api.guildPrivateArchivedThreads`
  hold the request side. Bad channel, token and before ID stop before any
  request.

## Search filters

- The SEARCH fold has a `PINNED` select (any, pinned, not pinned),
  `MENTION USER ID` and `MENTION ROLE ID`.
- `search messages` adds `pinned=true|false`, `mentions=<user>` and
  `mentions_role_id=<role>` to the query when set. `more results` reuses
  the same filters.
- The hint adds `· pinned`, `· not pinned`, `· mentions <id>` and `· role
  <id>`. Bad IDs say `Mention ID must be 15 to 22 digits.` or `Role ID
  must be 15 to 22 digits.` A bad pinned value says `Pinned filter is not
  valid.`
- `api.searchGuildMessages` holds the request side. Bad pinned, mention
  and role IDs stop before any request.

## Tests and renders

- `tests/round130.test.js`: unit and source checks for every item above.
- `tools/round130-check.js`: offline Chromium check with mocked routes
  (roles list, copy, mention, empty, errors; private archived list, use,
  unarchive, empty; search pinned, mention user, mention role, more
  results, bad IDs; reload and clear saved) and 5 renders.
- Renders: `docs/renders/panel-round130-1920x1080.png`,
  `panel-round130-1440x900.png`, `panel-round130-390x844.png`,
  `panel-round130-roles-1440x900.png`,
  `panel-round130-search-1440x900.png`.
