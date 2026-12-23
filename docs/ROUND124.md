# Round 124 - thread from message, active threads and join thread (1.66.0)

Date: 2026-12-23.

This round adds a thread tool box in token mode. It can start a thread on
a message, list the active server threads, set a thread as the target and
join a thread.

## Thread from message

- The API box has a `THREADS` fold in token mode. Fill `MESSAGE ID`
  (15 to 22 digits), `THREAD NAME` (1 to 100 chars) and pick `ARCHIVE
  AFTER` (server default, 1 hour, 1 day, 3 days or 7 days).
- `start thread` sends `POST /channels/{id}/messages/{messageId}/threads`
  with `{ name }` and, when picked, `auto_archive_duration`.
- On success the new thread becomes the target channel, the fields clear,
  the notice says `Started thread #<name>. It is the target channel.` and
  the log says `#<channel> · started thread <id> · <name>`.
- Bad input stops before any request: `Thread message ID must be 15 to 22
  digits.`, `Add a thread name.`, `Thread name must be 1 to 100
  characters.` A forum or media channel says `Thread from message works
  in a text or announcement channel.`
- The fold hint shows the first bad field (`message ID must be 15 to 22
  digits`, `add a thread name`, `thread name is over 100 characters`) or
  `starts a thread on message <id>`.
- `api.threadFromMessageUrl` and `api.startThreadFromMessage` hold the
  request side.

## Active threads and join

- `load threads` reads the target channel to find its server, then calls
  `GET /guilds/{guildId}/threads/active` with the saved token.
- Each thread shows as a row: `#name`, `ID <id> · in <parentId>`,
  `N messages` and `joined` when the member list already names it.
  Every row has a `use` button. Rows not joined yet also have `join`.
- `use` sets the thread as the target channel and says `Thread #<name>
  is the target.` The log says `Target set to thread #<name> (<id>).`
- `join` sends `PUT /channels/{id}/thread-members/@me`. On success the
  button turns into a disabled `joined` label, the notice says `Joined
  thread <id>.` and the log says `joined thread #<name> (<id>)`.
- The note says `Load the active threads with a saved token.` at first,
  then `N threads loaded.` or `No active threads.` The notice says
  `Loaded N threads.`
- Without a token the note says `Add a token in token mode to load
  threads.` A direct message channel says `This channel is not in a
  server.`
- Changing the target with a thread tool is blocked while a run is active:
  `Stop the run before changing the target.`
- `api.activeThreadsUrl`, `api.guildActiveThreads`, `api.joinThreadUrl`
  and `api.joinThread` hold the request side. The list stays in memory
  only; `clear saved` and a reload reset it.

## Tests and renders

- `tests/round124.test.js`: unit and source checks for every item above.
- `tools/round124-check.js`: offline Chromium check with mocked routes
  (thread start guards, POST body and target switch; active thread load,
  use, join and empty list; reload and clear saved) and renders at 1920,
  1440 and 390 px plus the thread form.
- Renders: `docs/renders/panel-round124-1920x1080.png`,
  `panel-round124-1440x900.png`, `panel-round124-390x844.png`,
  `panel-round124-thread-1440x900.png`.
