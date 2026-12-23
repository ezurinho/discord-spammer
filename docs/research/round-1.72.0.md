# Round 1.72.0 research

Date: 2026-12-23. Sources read before the design.

## Get Guild Roles

Source: Discord Developer Docs, Guild Resource, Get Guild Roles
(https://docs.discord.com/developers/resources/guild#get-guild-roles).

- Route: `GET /guilds/{guild.id}/roles`. Returns an array of role objects.
- Each role has `id`, `name`, `color` (integer), `position`, `managed`,
  `mentionable` and `permissions`. The `@everyone` role has the same ID as
  the guild.
- The panel shows `@name`, `ID <id>`, the hex color when it is not zero,
  `managed`, `everyone` and the position. Rows offer `copy` for the role ID
  and `mention` to insert `<@&id>` into the message box at the cursor.
- A direct message says `Roles work in a server channel.`

## List Joined Private Archived Threads

Source: Discord Developer Docs, Channel Resource, List Joined Private
Archived Threads
(https://docs.discord.com/developers/resources/channel#list-joined-private-archived-threads).

- Route: `GET /channels/{channel.id}/users/@me/threads/archived/private`.
  Returns archived threads in the channel that are `PRIVATE_THREAD` and
  that the current user has joined. Needs `READ_MESSAGE_HISTORY`.
- Query params: `before` (snowflake, returns threads before this ID) and
  `limit`. The response has `threads`, `members` and `has_more`.
- The panel sends `limit=25` and shows rows with `#name`, `ID <id> ·
  archived <date>`, `N messages` (`· locked` when locked) and `· private`.
  Rows have `use` and `unarchive`. `unarchive` sends `PATCH
  /channels/{id}` with `{ archived: false }`, the same call as a public
  archived thread.

## Search Guild Messages filters

Source: Discord Developer Docs, Message Resource, Search Guild Messages
(https://docs.discord.com/developers/resources/message#search-guild-messages).

- The route already used by the panel is `GET
  /guilds/{guild.id}/messages/search`.
- Extra query params used this round: `pinned` (boolean), `mentions`
  (array of user snowflakes) and `mentions_role_id` (array of role
  snowflakes). The panel sends one value for each.
- The panel adds a `PINNED` select (any, pinned, not pinned), `MENTION
  USER ID` and `MENTION ROLE ID`. Bad IDs stop before any request. The
  hint adds `· pinned`, `· not pinned`, `· mentions <id>` and `· role
  <id>` when set. `more results` reuses the same filters.
