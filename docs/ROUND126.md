# Round 126 - bulk delete recent messages and channel invites (1.68.0)

Date: 2026-12-23.

This round adds a checkbox pick list and bulk delete to RECENT MESSAGES,
and a new INVITE fold to create, copy, list and revoke channel invites.

## Bulk delete recent messages

- Each row in RECENT MESSAGES now has a checkbox. Pick rows and press
  `delete picked`. The row under the list says `Pick 2 or more messages.`
  or `N messages picked`.
- With fewer than 2 picks the notice says `Pick at least 2 messages to
  delete.` and no request goes out.
- The first press changes the button to `sure?` and says `Press delete
  picked again to remove N messages.` A second press inside 4 seconds
  sends `POST /channels/{channel.id}/messages/bulk-delete` with
  `{ messages: [...] }`. Changing a pick or waiting 4 seconds disarms it.
- On success the picked rows leave the list and the note updates, the
  notice says `Deleted N messages.` and the log says `#<channel> ·
  deleted N messages`.
- A failed call says `Discord answered 400: ...` (for example when a
  message is older than 14 days) and keeps the rows and picks.
- `api.bulkDeleteUrl` and `api.bulkDelete` hold the request side.
  `bulkDelete` drops duplicates, accepts 2 to 100 IDs and guards bad IDs.

## Channel invites

- The API box has an `INVITE` fold in token mode. It has `MAX AGE`
  (1 hour, 1 day, 7 days, never), `MAX USES` (0 to 100, 0 = no limit)
  and `temporary` and `unique` switches.
- `create invite` sends `POST /channels/{channel.id}/invites` with
  `{ max_age, max_uses, temporary, unique }`. On success the result row
  shows `discord.gg/<code>`, the age and uses line and a `copy` button.
  The notice says `Created invite <code>.` and the log says
  `#<channel> · created invite <code>`.
- `copy` puts `https://discord.gg/<code>` on the clipboard and says
  `Invite link copied.`
- `load invites` calls `GET /channels/{channel.id}/invites` and shows
  rows with the link, the age, the uses and `copy` and `revoke`
  buttons. The note says `Load the channel invites with a saved token.`,
  then `N invites loaded.` or `No channel invites.` The notice says
  `Loaded N invite(s).` Without a token the note says `Add a token in
  token mode to load invites.`
- `revoke` needs two presses inside 4 seconds. The first press changes
  the button to `sure?` and says `Press revoke again to delete invite
  <code>.` The second press sends `DELETE /invites/{code}`. On success
  the row leaves the list, the notice says `Revoked invite <code>.` and
  the log says `#<channel> · revoked invite <code>`. A 404 with code
  10006 says `Invite was already gone.`
- `clear saved` resets both tools, the invite option fields and the
  notes. Lists, results and picks stay in memory only.
- `api.channelInvitesUrl`, `api.inviteUrl`, `api.createInvite`,
  `api.listInvites` and `api.deleteInvite` hold the request side.

## Tests and renders

- `tests/round126.test.js`: unit and source checks for every item above.
- `tools/round126-check.js`: offline Chromium check with mocked routes
  (pick guard, arm and disarm, 400 error, bulk delete; invite create,
  copy, bad max uses, list, create into list, copy row, revoke, already
  gone, empty list; reload and clear saved) and 5 renders.
- Renders: `docs/renders/panel-round126-1920x1080.png`,
  `panel-round126-1440x900.png`, `panel-round126-390x844.png`,
  `panel-round126-recent-1440x900.png`,
  `panel-round126-invites-1440x900.png`.
