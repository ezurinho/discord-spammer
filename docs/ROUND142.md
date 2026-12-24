# Round 142 - card messages, message flags, attachment editing and server info (1.84.0)

Date: 2026-12-23.

This round adds components v2 card messages, more message flags and scan
extras, attachment editing on edit message, member flags and server info
extras.

## Card messages

- COMPOSE has a `CARD` fold under `EMBED` with `send as a card`, `ACCENT`
  (hex like `#63d69b`), `IMAGE` (`http(s)` or `attachment://name`),
  `spoiler card`, a live preview and `clear card`.
- A card sends one container (type 17) with a text display (type 10), an
  optional divider (type 14) and image gallery (type 12), one file
  component (type 13) per attached file and the link buttons from
  `BUTTONS` (action row type 1 with link buttons type 2 style 5).
- The message carries the `IS_COMPONENTS_V2` flag (32768) and no `content`.
  Cards work in token mode, webhook mode (with `with_components=true`) and
  forum thread starters.
- A card cannot share a message with an embed, a poll, stickers or a theme.
  Start blocks each with a clear notice.
- `api.cleanCard` and `api.cardComponents` check and build the request side;
  `core.cardFromConfig` checks the form side. The preflight adds `sends a
  card` or `card: <error>`, and the receipt adds `Card: yes` or
  `Card: spoiler`.

## Message flags and scan extras

- `api.messageExtras` now reads the voice message flag (8192), the card
  flag (32768), the silent flag (4096), the components count, spoiler files
  (flag 8), animated files (flag 32) and the content scan flags explicit
  (16), gore (64) and self-harm (128) from files and embeds.
- `api.messageExtrasText` adds `voice message`, `card`, `silent`,
  `N spoiler file(s)` and `flagged explicit, gore, self-harm`.
- Recent message rows, `load message` and `load webhook message` show the
  new text.

## Attachment editing

- `load message` and `load webhook message` return the files of the message.
- `EDIT A MESSAGE` shows a `FILES` list with each file name, a `spoiler`
  switch and an `alt text` input (max 1024 chars).
- `edit message` and `edit webhook message` send
  `attachments: [{ id, description, is_spoiler }]` and allow an empty text
  when files are loaded.
- Changing the message ID or pressing `use last sent` clears the loaded
  files.
- `api.attachmentList` and `api.cleanEditAttachments` hold the read and
  check side.

## Member flags and server info extras

- `api.memberFlagNames` reads the four member flags: `rejoined` (1),
  `onboarding done` (2), `bypasses verification` (4) and `onboarding
  started` (8). Member rows show them on the joined line after the join
  date.
- `api.getGuild` reads `preferred_locale`, `mfa_level`, `nsfw_level`,
  `system_channel_flags`, `max_members`, `max_presences`,
  `max_video_channel_users` and `max_stage_video_channel_users`.
- The server info card adds a row with `locale`, `mfa`, `nsfw`, `max N
  members`, `video`, `stage video` and `system flags` when they are set.

## Checks

- 1075 unit tests pass (`npm test` and `npm run check`), 0 fail. New
  `tests/round142.test.js` has 25 tests.
- New browser check `tools/round142-check.js` passes all sections A to I
  and 8 renders.
- Full Chromium suite re-run and pass: browser-check, discord-check,
  round108 to round142.
