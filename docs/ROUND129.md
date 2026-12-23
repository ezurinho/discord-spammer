# Round 129 - server member search, thread edit and thread members (1.71.0)

Date: 2026-12-23.

This round adds a MEMBERS fold, an edit thread block in THREADS and a
thread members block in THREADS.

## Server member search

- The API box has a `MEMBERS` fold in token mode with `MEMBER NAME` and
  `search members`.
- The fold hint names the bad field or the ready search:
  `optional · find a user ID by name`, `name is over 100 characters` or
  `searches "<name>" in this server`.
- `search members` sends `GET /guilds/{guild.id}/members/search?query=...
  &limit=25`. The panel reads the target channel once when it needs the
  server ID. A direct message says `Search works in a server channel.`
- Rows show `@name`, `ID <id>` (with `· @username` when it differs and
  `· bot` for bots) and `joined <date>`. Each row has `copy` and
  `mention`. `copy` copies the user ID and says `User ID copied.`
  `mention` inserts `<@id>` into the message box at the cursor and says
  `Mention @<name> added.`
- The note says `N members loaded.` or `No members found.` The notice
  says `Found N member(s).` and the log says `#<channel> · searched
  members "<name>" · N results`.
- `api.guildMembersSearchUrl` and `api.searchGuildMembers` hold the
  request side. Bad server, token, name and limit stop before any request.

## Edit a thread

- The THREADS fold has an `edit thread` block with `THREAD NAME`,
  `ARCHIVE AFTER` (keep current, 1 hour, 1 day, 3 days, 7 days),
  `SLOWMODE (S)` (0 to 21600), a `locked` switch, `load thread` and
  `save thread`.
- `load thread` sends `GET /channels/{id}` and fills the current name,
  lock, archive time and slowmode. A channel without thread metadata says
  `This channel is not a thread.` The note says `Editing #<name>.` and
  the notice says `Thread loaded.`
- The edit hint names the pending changes: `renames to "<name>"`,
  `locks the thread`, `unlocks the thread`, `archive after <time>`,
  `slowmode N s` or `no changes yet`.
- `save thread` sends `PATCH /channels/{id}` with only the changed
  fields. With no changes it says `Nothing changed.` and sends nothing.
  The note says `Saved #<name>.`, the notice says `Thread updated.` and
  the log says `#<channel> · updated thread #<name> (<id>)`.
- `api.editThread` holds the request side. Bad channel, token, name,
  lock, archive time and slowmode stop before any request. `channelInfo`
  now returns a `thread` object with `archived`, `locked`, `autoArchive`
  and `archiveTimestamp`, or `null` for a normal channel.

## Thread members

- The THREADS fold has a `thread members` block with `USER ID` (15 to 22
  digits), `load members` and `add member`.
- `load members` sends `GET /channels/{id}/thread-members?with_member=true
  &limit=100` and shows rows with `@name`, `ID <id>` (with `· @username`
  and `· bot` when present) and `joined <date>`. The note says
  `N members loaded.` or `No thread members.` The notice says `Loaded N
  thread member(s).`
- `add member` sends `PUT /channels/{id}/thread-members/{user}`. The
  notice says `Added user <id> to the thread.` and the log says
  `#<channel> · added thread member <id>`. When the list is loaded, the
  new row joins the list.
- Each row has a `remove` button. The first press shows `sure?` and says
  `Press remove again to remove @<name> from the thread.` The second
  press inside 4 seconds sends `DELETE /channels/{id}/thread-members/
  {user}`. The row leaves the list, the notice says `Removed @<name> from
  the thread.` and the log says `#<channel> · removed thread member
  @<name> (<id>)`.
- `api.threadMembersUrl`, `api.threadMemberUrl`, `api.listThreadMembers`,
  `api.addThreadMember` and `api.removeThreadMember` hold the request
  side. A non-thread target says `Use a thread ID in the channel field
  first.`
- `clear saved` resets the member search, thread edit and thread member
  fields, rows and notes. Lists and fields stay in memory only.

## Tests and renders

- `tests/round129.test.js`: unit and source checks for every item above.
- `tools/round129-check.js`: offline Chromium check with mocked routes
  (member search, copy, mention, empty, errors; load thread, edit name,
  lock, archive and slowmode, no changes, non-thread; load members, add,
  remove with second press, empty; reload and clear saved) and 5 renders.
- Renders: `docs/renders/panel-round129-1920x1080.png`,
  `panel-round129-1440x900.png`, `panel-round129-390x844.png`,
  `panel-round129-members-1440x900.png`,
  `panel-round129-thread-1440x900.png`.
