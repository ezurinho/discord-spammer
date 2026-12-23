# Round 1.66.0 research

Date: 2026-12-23. Sources read before the design.

## Start thread from message

Source: Discord Developer Docs, Message Resource, Start Thread from Message
(https://docs.discord.com/developers/resources/message#start-thread-from-message).

- Route: `POST /channels/{channel.id}/messages/{message.id}/threads`.
- Body: `name` (1 to 100 characters) and optional
  `auto_archive_duration` (60, 1440, 4320 or 10080 minutes).
- It needs `SEND_MESSAGES` in the channel and works in a guild text or
  announcement channel. It does not work in a forum or media channel; those
  use Start Thread without Message.
- Discord returns a channel object for the new thread. A thread started on
  a message uses the same ID as that message. The panel shows the new
  thread as the target channel right away.
- The panel asks for the name and archive time and sends only the fields
  the user filled. An empty archive choice is left out so Discord uses the
  server default.

## Active guild threads

Source: Discord Developer Docs, Thread Resource, List Active Guild Threads
(https://docs.discord.com/developers/resources/thread#list-active-guild-threads).

- Route: `GET /guilds/{guild.id}/threads/active`.
- It returns an object with `threads` and `members`. `threads` holds the
  active threads of the server. `members` holds the thread member objects
  for the current user, so a member row means the user already joined that
  thread.
- A thread object carries `id`, `name`, `parent_id`, `type`,
  `message_count`, `member_count` and `thread_metadata` with
  `archived`, `locked` and `auto_archive_duration`.
- The panel reads the target channel first to find `guild_id`. It never
  asks the user for a server ID. A direct message channel says it is not
  in a server.

## Join thread

Source: Discord Developer Docs, Thread Resource, Join Thread
(https://docs.discord.com/developers/resources/thread#join-thread).

- Route: `PUT /channels/{channel.id}/thread-members/@me`.
- It adds the current user to a thread. Success is 204 with no body.
- The panel shows a `join` button on rows that are not joined yet. After a
  204 the button turns into a disabled `joined` label.
- `use` sets the thread as the target channel without any request, so
  sends can go to the thread.

## Guards

- The thread fields and list stay in memory only. `clear saved` and a page
  reload reset them, like the pins and sticker pickers.
- Changing the target from a thread tool is blocked while a run is active,
  with `Stop the run before changing the target.`
- Bad message IDs, an empty name and a name over 100 characters stop before
  any request. The fold hint names the first bad field.
- Thread from message is blocked in forum and media channels with a short
  note.
