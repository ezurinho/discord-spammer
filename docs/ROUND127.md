# Round 127 - reaction tools, older messages and pick all (1.69.0)

Date: 2026-12-23.

This round adds a REACTIONS fold for the whole reaction API, a way to load
older pages in RECENT MESSAGES and a pick all button for bulk delete.

## Reactions fold

- The API box has a `REACTIONS` fold in token mode. It has `MESSAGE ID`,
  `EMOJI` (one emoji or `name:id`), six quick emoji chips and four
  buttons: `add reaction`, `remove mine`, `clear emoji` and `clear all`.
- The fold hint names the bad field or the ready target:
  `optional · add or clear reactions`, `message ID must be 15 to 22
  digits`, `add a message ID`, `message <id> · add an emoji` or
  `message <id> · <emoji>`.
- A quick chip fills `EMOJI`, lights up and says `Emoji <emoji> filled.`
- `add reaction` sends `PUT /channels/{id}/messages/{message}/reactions/{emoji}/@me`
  and says `Reaction <emoji> added.` The log says `#<channel> · added
  reaction <emoji> to message <id>`.
- `remove mine` sends `DELETE` on the `@me` route and says `Reaction
  <emoji> removed.` The log says `#<channel> · removed reaction <emoji>
  from message <id>`.
- `clear emoji` and `clear all` remove reactions from other people, so
  they need a second press inside 4 seconds. The first press changes the
  button to `sure?` and names the target in the notice. The second press
  sends `DELETE .../reactions/{emoji}` or `DELETE .../reactions`. The
  notices say `Cleared <emoji> reactions on message <id>.` and `Cleared
  all reactions on message <id>.`
- `load users` sends `GET .../reactions/{emoji}?limit=25`. Rows show
  `@name` (with `· bot` for bots) and `ID <id>`. The note says `N users
  reacted with <emoji>.` or `No users reacted with <emoji>.` and the
  notice says `Loaded N user(s).`
- Each user row has a `remove` button. It needs two presses inside 4
  seconds, then sends `DELETE .../reactions/{emoji}/{user}`. The row
  leaves the list, the notice says `Removed <emoji> reaction of user
  <id>.` and the log names the user.
- Bad input stops before any request: `Reaction message ID must be 15 to
  22 digits.`, `Add an emoji.`, `Add a token.` or `Add a channel ID
  first.`
- `api.reactionsUrl`, `api.reactionEmojiUrl`, `api.reactionUsersUrl`,
  `api.userReactionUrl`, `api.removeReaction`, `api.clearReactionEmoji`,
  `api.clearReactions`, `api.removeUserReaction` and
  `api.listReactionUsers` hold the request side.

## Older messages and pick all

- RECENT MESSAGES has a `load older` button. It sends `GET
  /channels/{id}/messages?limit=10&before=<oldest id>` and appends the
  older rows without duplicates. The note says `N messages loaded ·
  older added.` and the notice says `Added N older message(s).` An
  empty page says `N messages loaded · no older messages.` and `No
  older messages.` Before any load it says `Load recent messages
  first.`
- The bulk row has a `pick all` button. It ticks every row up to 100
  and turns into `unpick all`. The notice says `Picked N messages.` or
  `Picked messages cleared.`
- `clear saved` resets the reaction fields, quick chips, hint, list,
  note and both arm states. Lists and fields stay in memory only.

## Tests and renders

- `tests/round127.test.js`: unit and source checks for every item above.
- `tools/round127-check.js`: offline Chromium check with mocked routes
  (reaction add, remove, clear emoji, clear all, list users, remove user,
  guards; load older, no older page, pick all, unpick all; reload and
  clear saved) and 5 renders.
- Renders: `docs/renders/panel-round127-1920x1080.png`,
  `panel-round127-1440x900.png`, `panel-round127-390x844.png`,
  `panel-round127-reactions-1440x900.png`,
  `panel-round127-older-1440x900.png`.
