# Round 137 - profile editor, channel settings and fold filter (1.79.0)

Date: 2026-12-23.

This round adds a PROFILE fold, more channel settings in the CHANNEL EDIT
fold and a filter row above the folds in the API box. All of it is token mode
only.

## Profile

- The API box has a `PROFILE` fold in token mode with `load profile` and
  `save profile`.
- `load profile` sends `GET /users/@me`. The card shows the name, the ID,
  the created date, the avatar hash, the banner hash and the flags, with
  `copy` for the ID. The username field fills from the reply.
- `save profile` sends `PATCH /users/@me` with the new username, avatar or
  banner. The avatar and banner are PNG, JPG or GIF files up to 10 MB, read
  as data URIs.
- A username change needs a second press inside 5 seconds. The note says
  `Press save profile again to change the username to <name>.`
- Usernames are 2 to 32 characters, cannot contain `@`, `#`, `:`, ```` ``` ````
  or `discord`, and cannot be `everyone` or `here`.
- `api.USERNAME_MIN`, `api.USERNAME_MAX`, `api.usernameValue`,
  `api.usernameCheck`, `api.getCurrentUser` and `api.modifyCurrentUser` hold
  the check and request side.

## Channel settings

- The `CHANNEL EDIT` fold now also edits the voice, stage, thread and forum
  settings: `BITRATE` (8000 to 384000), `USER LIMIT` (0 to 10000),
  `VOICE REGION` (empty means automatic), `AUTO ARCHIVE` (1 hour, 1 day,
  3 days or 7 days), `THREAD SLOWMODE` (0 to 21600 seconds), `FORUM SORT`
  (latest activity or creation date), `FORUM LAYOUT` (not set, list or
  gallery), `DEFAULT REACTION` (an emoji or `name:id`), `FORUM TAGS` (one
  per line as `name | emoji`, max 20) and `REASON` (max 512 chars, sent in
  `X-Audit-Log-Reason`).
- `load channel` fills the new fields from `GET /channels/{channel.id}`.
  `save channel` sends only the changed fields to
  `PATCH /channels/{channel.id}`. An empty region sends `rtc_region: null`;
  an empty reaction sends `default_reaction_emoji: null`; an empty tags box
  sends `available_tags: []`. Existing tags keep their ID and moderated flag
  when the name matches.
- The fold hint lists the pending changes as you type.
- `api.CHANNEL_BITRATE_MIN`, `api.CHANNEL_BITRATE_MAX`,
  `api.CHANNEL_USER_LIMIT_MAX`, `api.CHANNEL_ARCHIVE_VALUES`,
  `api.CHANNEL_REASON_MAX`, `api.FORUM_TAG_MAX`, `api.FORUM_TAG_NAME_MAX`,
  `api.reactionEmoji`, `api.forumTags`, `api.channelTagFromJson`,
  `api.channelReactionFromJson`, `api.channelExtrasFromJson` and
  `api.channelExtrasFallback` hold the check and decode side.

## Fold filter

- A filter row sits above the folds in the API box with a text input, a
  `clear` button and a count note.
- Typing words hides the folds that do not match the summary text or the
  fold ID. Every word must match. The note shows `N tools`, `X of N tools`
  or `no tools match`.
- When exactly one fold matches, it opens on its own.
- `Escape` in the input or the `clear` button shows every fold again.
- The filter row hides in webhook mode with the other token-only tools.

## Checks

- 965 unit tests pass (`npm test` and `npm run check`), 0 fail. New
  `tests/round137.test.js` has 16 tests.
- New browser check `tools/round137-check.js` passes all sections A to F
  and 6 renders.
- Full Chromium suite re-run and pass: browser-check, discord-check,
  round108 to round137.
