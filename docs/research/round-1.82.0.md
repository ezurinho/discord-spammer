# Round 140 research - 1.82.0

Date: 2026-12-23.

This round fills six gaps left after round 139: reading one ban by user ID,
listing server members with a page limit, reading one thread member,
reading one webhook message, reading one emoji by ID, and showing the guild
tag on user cards.

## Sources

- Guild bans: https://docs.discord.com/developers/resources/guild
  - Get Guild Ban: `GET /guilds/{guild.id}/bans/{user.id}` returns a ban
    object with `reason` and `user`, or a 404 when the user is not banned.
    Needs `BAN_MEMBERS` or `VIEW_AUDIT_LOG`.
- Guild members: https://docs.discord.com/developers/resources/guild
  - List Guild Members: `GET /guilds/{guild.id}/members` with `limit`
    (1 to 1000, default 1) and `after` (the highest user ID of the last
    page). Returns guild member objects. The docs warn that bots need the
    `GUILD_MEMBERS` privileged intent; user tokens work without it.
  - Guild member object: `user`, `nick`, `roles`, `joined_at`, `premium_since`,
    `deaf`, `mute`, `flags`, `pending`, `communication_disabled_until`.
- Thread members: https://docs.discord.com/developers/resources/channel
  - Get Thread Member: `GET /channels/{channel.id}/thread-members/{user.id}`
    with `with_member=true` returns a thread member object with
    `join_timestamp`, `flags` and the `member` object. A 404 means the user
    is not in the thread.
- Webhooks: https://docs.discord.com/developers/resources/webhook
  - Get Webhook Message: `GET /webhooks/{webhook.id}/{webhook.token}/messages/{message.id}`
    with optional `thread_id` returns the message object. No auth header is
    sent; the token is in the URL.
- Emojis: https://docs.discord.com/developers/resources/emoji
  - Get Guild Emoji: `GET /guilds/{guild.id}/emojis/{emoji.id}` returns one
    emoji object. The API helper was already in `src/api.js` from round 136
    but the panel had no button for it.
- User guild tags: https://docs.discord.com/developers/resources/user
  - User object `primary_guild`: `identity_guild_id`, `identity_enabled`,
    `tag` (1 to 4 characters) and `badge`. Added in the July 2025 changelog
    "Gradient Roles and Guild Tags".
- Change log: https://docs.discord.com/developers/change-log
  - September 3, 2026: default file upload limit is now 20 MiB. The code
    already uses 20 MiB per file and 25 MiB in total.
  - August 27, 2026: `PRUNE_REQUIRES_ADMIN` guild feature makes prune need
    `ADMINISTRATOR` on some servers. The prune help stays short; a 403
    shows the Discord reason.
  - August 12, 2026: channel obfuscation. `GET /guilds/{guild.id}/channels`
    omits channels the user cannot view, so the channel picker already
    shows only channels the user can see.
  - October 30, 2026: new member and role permission endpoints. Already
    covered in the `PERMS` fold.
  - March 19, 2026: Search Guild Messages. Already covered by the `SEARCH`
    fold with the `whole server` switch.
  - January 13, 2026 and September 18, 2026: invite target users and invite
    `role_ids`. Already covered in the `INVITE` fold.

## Notes

- The repo already had ban list, ban, unban, bulk ban, prune, member search,
  member lookup, member edit, thread member list, add and remove, webhook
  edit and delete, emoji list, create, edit and delete, user lookup and
  profile edit. The new endpoints above were not covered.
- `getGuildBan` uses the existing `guildBanUrl` builder and the shared
  `jsonRequest` helper. A 404 says `This user is not banned.`
- `listGuildMembers` adds a `roles` count to each row so the member list
  shows how many roles a member has. The search rows stay the same shape.
- `getThreadMember` sends `with_member=true` so the row can show the nick,
  username, flags and roles count.
- `getWebhookMessage` sends no `Authorization` header. The webhook token is
  in the URL. The panel fills `NEW TEXT` and shows the author, embeds and
  files in the note.
- `getEmoji` fills the edit fields and adds the emoji to the list, so the
  user can edit or delete it right after.
- `userFromJson` now reads `primary_guild` as `primaryGuild`. The user card
  and the profile card show `tag <tag>` when it is set.
- Not in this round: user connections and application role connections
  (OAuth only), entitlements and application commands (bot token only),
  Slack and GitHub compatible webhooks, and Delete Guild (owner only and
  hard to undo).
