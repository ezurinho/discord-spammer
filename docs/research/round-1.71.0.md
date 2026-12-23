# Round 1.71.0 research

Date: 2026-12-23. Sources read before the design.

## Search Guild Members

Source: Discord Developer Docs, Guild Resource, Search Guild Members
(https://docs.discord.com/developers/resources/guild#search-guild-members).

- Route: `GET /guilds/{guild.id}/members/search`. Query params: `query`
  (matches the start of a username or nickname) and `limit` (1 to 100,
  default 1). The panel sends `limit=25`.
- The reply is an array of guild member objects. Each row has `user`
  (with `id`, `username`, `global_name`, `bot`), `nick` and `joined_at`.
- The panel shows the nick first, then the global name, then the username,
  then `user <id>`. Rows offer `copy` for the user ID and `mention` to
  insert `<@id>` into the message box at the cursor.
- The panel reads the target channel first when it does not know the
  server ID. A direct message says `Search works in a server channel.`

## Edit a thread

Source: Discord Developer Docs, Channel Resource, Modify Channel
(https://docs.discord.com/developers/resources/channel#modify-channel)
and Threads topic
(https://docs.discord.com/developers/topics/threads#editing-amp-deleting-threads).

- Route: `PATCH /channels/{channel.id}`. For a thread the body can hold
  `name` (1 to 100 chars), `locked` (boolean), `auto_archive_duration`
  (60, 1440, 4320 or 10080) and `rate_limit_per_user` (0 to 21600 s).
- Editing `name`, `archived` or `auto_archive_duration` needs
  `SEND_MESSAGES_IN_THREADS` and either `MANAGE_THREADS` or thread
  creator. Editing `locked` or `rate_limit_per_user` needs
  `MANAGE_THREADS`.
- The panel has `load thread` to read `GET /channels/{id}` and fill the
  current name, lock, archive time and slowmode. `save thread` sends only
  the fields that changed, so a rename does not touch the lock or
  slowmode. A channel without `thread_metadata` says `This channel is not
  a thread.`

## Thread members

Source: Discord Developer Docs, Channel Resource, Thread Member object,
List Thread Members, Add Thread Member, Remove Thread Member
(https://docs.discord.com/developers/resources/channel#thread-member-object,
https://docs.discord.com/developers/resources/channel#list-thread-members,
https://docs.discord.com/developers/resources/channel#add-thread-member,
https://docs.discord.com/developers/resources/channel#remove-thread-member).

- List: `GET /channels/{channel.id}/thread-members`. With
  `with_member=true` the reply is paginated and each row carries a
  `member` object with the user name. The panel sends
  `with_member=true&limit=100`.
- Add: `PUT /channels/{channel.id}/thread-members/{user.id}`. Needs the
  ability to send messages in the thread and the thread must not be
  archived. Returns 204.
- Remove: `DELETE /channels/{channel.id}/thread-members/{user.id}`. Needs
  `MANAGE_THREADS`, or the creator of a private thread. Returns 204.
- The panel lists rows with `@name`, `ID <id>` and the join date. `add
  member` takes a user ID of 15 to 22 digits. `remove` needs a second
  press inside 4 seconds, then removes the row.
- The list endpoint is restricted by the `GUILD_MEMBERS` privileged intent
  for bot applications. A 403 says `No permission to read thread members.`
