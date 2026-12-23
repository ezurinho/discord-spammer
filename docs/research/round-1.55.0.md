# Round 1.55.0 research

Date: 2026-12-23. Sources read before the design.

## Polls

Source: Discord Developer Docs, Poll Resource
(https://docs.discord.com/developers/resources/poll).

- A poll has a question and 2 to 10 answers. The question text is up to 300
  characters and each answer text is up to 55 characters.
- The create request has `question`, `answers`, `duration` (hours, up to 32
  days, default 24), `allow_multiselect` (default false) and `layout_type`
  (1 = DEFAULT).
- Each answer is a poll media object: `{ "poll_media": { "text": "..." } }`.
  An answer can also carry an emoji, but text is enough for this panel.
- A poll message cannot be edited. Apps cannot vote on polls.

Source: Discord Developer Docs, Message Resource, Create Message
(https://docs.discord.com/developers/resources/message#create-message).

- `poll` is a poll request object in the message body. At least one of
  `content`, `embeds`, `sticker_ids`, `components`, `files[n]`, `poll`
  or `shared_client_theme` is required.
- With files, the same body goes in `payload_json` in a multipart request.

Source: Discord Developer Docs, Channel Resource, Start Thread in Forum or
Media Channel
(https://docs.discord.com/developers/resources/channel#start-thread-in-forum-or-media-channel).

- The forum thread message params object lists `content`, `embeds`,
  `allowed_mentions`, `components`, `sticker_ids`, `attachments` and
  `flags`. It has no `poll` field. So a forum thread starter cannot carry a
  poll.

Decision: add a `POLL` fold in COMPOSE. It has a question, answers (one per
line), an open time in hours (1 to 768) and a multi pick switch. Empty fields
mean no poll. A filled poll must be valid before Start. The poll goes in the
JSON body and in `payload_json` when files are selected. A forum thread
starter blocks while a poll is on and says so.

## Reactions

Source: Discord Developer Docs, Message Resource, Create Reaction
(https://docs.discord.com/developers/resources/message#create-reaction).

- `PUT /channels/{channel.id}/messages/{message.id}/reactions/{emoji}/@me`
  adds a reaction for the current user.
- The emoji must be URL encoded. A custom emoji uses the `name:id` form.
- A 204 empty response is a success. The endpoint needs
  `READ_MESSAGE_HISTORY`, and `ADD_REACTIONS` when nobody else has reacted
  with that emoji yet.
- A bad emoji returns code `10014: Unknown Emoji`.

Decision: add a `REACT WITH` field in the Advanced `reply, tts & react`
group. It is empty by default. After a live send, the panel adds that reaction
to the sent message. A reaction failure logs a warning and the send still
counts. The emoji is URL encoded in the path and the token stays in the
header.

## Attachment UX

Source: Discord Developer Docs, Reference, Uploading Files
(https://docs.discord.com/developers/reference#uploading-files).

- Files use `multipart/form-data` with `files[n]` and `payload_json`.
- The panel already sends files. This round adds drag and drop on the panel,
  paste an image from the clipboard, small image thumbnails and short file
  kind badges. Object URLs are revoked when the list repaints so the page does
  not hold old images.

## Why these features

- Polls are a common Discord message type and the panel could not send one.
- A reaction after send is useful for giveaways, role menus and announcements.
- Drag and drop and paste make attachments much faster to add.
