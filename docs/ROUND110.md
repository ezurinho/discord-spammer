# Round 110 - server channels, forum threads and announcement publish (1.52.0)

Date: 2026-12-23.

This round closes three gaps left after 1.51.0. A forum channel is no longer a
dead end, the panel can list the channels of a server, and an announcement
channel can publish each sent message.

## What was missing

- A forum or media channel was blocked with "Use a thread ID in the forum."
  The panel gave no way to make that thread.
- The panel asked for a channel ID from memory. It could read one channel but
  could not list the other channels in the same server.
- An announcement channel could take a message, but the message was never
  crossposted to the servers that follow the channel.

## Server channel list

- `api.guildChannelsUrl(guildId, origin)` builds
  `GET /guilds/{guild.id}/channels`.
- `api.guildChannels` reads the list with the same 15 s timeout as the other
  calls. It maps `id`, `name`, `type`, `typeName`, `sendable`, `nsfw`,
  `position`, `parentId` and `slowmode`, drops entries with no ID, and sorts
  by `position` then name.
- The API box has a `List channels` button. It needs a checked server channel
  so `guildId` is known. It keeps sendable channels plus forum and media, and
  shows a picker under the channel ID field.
- Picking a channel fills the channel ID and runs Check channel. The notice
  says `Channel list loaded: N channels. Pick one.` and the log says
  `Channel list loaded: N channels.`
- A 401, 403, 404, 429 and other error are named. The token stays in the
  header and never enters the result.

## Forum and media thread starter

- `api.threadsUrl(channelId, origin)` builds
  `POST /channels/{channel.id}/threads`.
- `api.createForumThread` sends `{ name, message: { content } }`, optional
  `applied_tags` (up to 5) and optional `auto_archive_duration` (60, 1440,
  4320 or 10080). It returns the new thread info and the starter `messageId`.
- `api.channelInfo` now returns `flags` and `availableTags` from the channel
  object.
- When Check channel finds a forum or media channel, the panel shows a
  `new forum thread` box. The first queue line is rendered with the normal
  tokens and variables and becomes the starter message. The thread name
  defaults to the first line (max 100 chars).
- A forum with the `REQUIRE_TAG` flag (16) shows a tag select and blocks until
  a tag is picked: `This forum needs a tag. Pick one.`
- An empty queue blocks: `Add a message first. The first line starts the
  thread.` A line over 2000 chars after render blocks with a short reason.
- On success the new thread ID becomes the channel ID, the first line leaves
  the queue (so it is not sent twice), the queue edit can be undone, and the
  panel checks the new thread. The notice says `Thread created: #name. First
  line sent as starter.` and the log says `Thread created in #forum: #name
  (ID).`
- Enter in the thread name field creates the thread.

## Announcement publish

- `api.crosspostUrl(channelId, messageId, origin)` builds
  `POST /channels/{channel.id}/messages/{message.id}/crosspost`.
- `api.crosspostMessage` posts with the token in the header and the same 15 s
  timeout. A 400 with code `40033` (already crossposted) counts as done.
- `api.classify` now keeps the message `id` from a successful send reply.
- TIMING has a `publish announcement` switch, off by default and saved in the
  config as `crosspost`.
- After a live send in an announcement channel (type 5), the run calls
  crosspost with the message ID. A success logs `#news · published · text`.
  A failure logs `#news · publish failed: ...` and the send still counts as
  sent. Other channel types skip the call.
- The doctor safety row adds `Publish announcement is on.` when the switch is
  on.

## Tests and renders

- `tests/round110.test.js`: unit and source checks for every item above.
- `tools/round110-check.js`: offline Chromium check with mocked routes
  (channel list and picker, forum tag guard, thread starter, media thread box,
  announcement publish, non-announcement skip, publish failure warning) and
  renders at 1920, 1440 and 390 px plus the channel picker, forum thread box
  and publish switch.
- Renders: `docs/renders/panel-round110-1920x1080.png`,
  `panel-round110-1440x900.png`, `panel-round110-390x844.png`,
  `panel-round110-channels-1440x900.png`,
  `panel-round110-thread-1440x900.png`,
  `panel-round110-publish-1440x900.png`.
- Research: `docs/research/round-1.52.0.md`.
- Manual checks: `docs/VERIFY.md` section 64.
