# Round 140 - ban lookup, list members, thread member lookup, webhook message lookup, get emoji and guild tag (1.82.0)

Date: 2026-12-23.

This round adds a ban lookup in MODERATION, a member list with a limit and
an after ID in MEMBERS, a thread member lookup in THREADS, a webhook
message lookup in EDIT A MESSAGE, a get emoji button in EMOJIS and the
guild tag on user cards. All of it is token mode only except the webhook
message lookup, which works in webhook mode.

## Ban lookup

- The `MODERATION` fold has a `load ban` button. It reads
  `GET /guilds/{guild.id}/bans/{user.id}` with the `USER ID` field and
  shows a card with the name, the ID, the reason and a `copy` button.
- A user who is not banned says `This user is not banned.` and the card
  hides. A missing permission says `No permission to read bans.`
- `api.getGuildBan` holds the request side.

## List members

- The `MEMBERS` fold has a `list members` group with `LIMIT` (1 to 1000,
  default 25) and `AFTER USER ID` (optional, 15 to 22 digits). The button
  reads `GET /guilds/{guild.id}/members?limit=N&after=ID`.
- Rows show the name, the ID, `bot` when it is a bot, the roles count and
  the join date, with `copy` and `mention`. The fold hint names the page
  size and the after ID.
- Bots need the `GUILD_MEMBERS` intent; user tokens work without it.
- `api.guildMembersUrl` and `api.listGuildMembers` hold the request side.

## Thread member lookup

- The `THREADS` fold has a `load member` button next to `load members`
  and `add member`. It reads
  `GET /channels/{channel.id}/thread-members/{user.id}?with_member=true`
  and shows one row with the name, the ID, the join date, the flags and
  the roles count.
- A user who is not in the thread says `That user is not in this thread.`
- `api.getThreadMember` holds the request side.

## Webhook message lookup

- The `EDIT A MESSAGE` fold has a `load webhook message` button in webhook
  mode. It reads
  `GET /webhooks/{webhook.id}/{webhook.token}/messages/{message.id}` with
  an optional `thread_id` and fills `NEW TEXT` with the message text.
- The note names the author, the embeds and the files. A message with no
  text says `Webhook message <id> has no text.`
- `api.getWebhookMessage` holds the request side. No auth header is sent.

## Get emoji

- The `EMOJIS` fold has a `get emoji` button next to `save emoji` and
  `delete emoji`. It reads `GET /guilds/{guild.id}/emojis/{emoji.id}`,
  fills the edit fields and adds the emoji to the list.
- `api.getGuildEmoji` was already in the API layer; the panel now uses it.

## Guild tag on user cards

- `api.userFromJson` now reads `primary_guild` as `primaryGuild` with the
  guild ID, the tag, the badge and the enabled flag.
- The user card and the profile card show `tag <tag>` when the user has a
  guild tag.

## Checks

- 1031 unit tests pass (`npm test` and `npm run check`), 0 fail. New
  `tests/round140.test.js` has 16 tests.
- New browser check `tools/round140-check.js` passes all sections A to H
  and 8 renders.
- Full Chromium suite re-run and pass: browser-check, discord-check,
  round108 to round140.
