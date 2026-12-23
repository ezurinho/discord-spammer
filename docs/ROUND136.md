# Round 136 - emoji manager, sticker manager, guild templates and user tools (1.78.0)

Date: 2026-12-23.

This round adds an EMOJIS fold, a STICKERS fold, a TEMPLATES fold and a
USER fold in the API box. All of it is token mode only.

## Emojis

- The API box has an `EMOJIS` fold in token mode with `load emojis`,
  `create emoji`, `save emoji` and `delete emoji`.
- `load emojis` sends `GET /guilds/{guild.id}/emojis`. Rows show the name,
  animated or static, managed or custom, available or unavailable, the
  role count, the ID and the markup, with `copy`, `edit` and a two-step
  `delete`.
- `copy` copies the markup: `<:name:id>` or `<a:name:id>` when animated.
- `create emoji` takes `EMOJI NAME` (2 to 32 letters, numbers or `_`), an
  image file (PNG, JPG, GIF or WebP, max 256 KB, read as a data URI),
  optional role IDs and a reason, and sends `POST /guilds/{guild.id}/emojis`
  with `name`, `image` and `roles`.
- `edit` on a row fills the emoji ID, name and roles. `save emoji` sends
  `PATCH /guilds/{guild.id}/emojis/{emoji.id}` with the new name and roles
  (an empty roles field clears the roles when the emoji had roles).
- `delete emoji` needs a second press and sends
  `DELETE /guilds/{guild.id}/emojis/{emoji.id}`.
- Needs Manage Expressions.
- `api.guildEmojiUrl`, `api.emojiFromJson`, `api.emojiName`, `api.emojiRoles`,
  `api.emojiImage`, `api.listGuildEmojis`, `api.getGuildEmoji`,
  `api.createGuildEmoji`, `api.modifyGuildEmoji` and `api.deleteGuildEmoji`
  hold the request and decode side.

## Stickers

- The API box has a `STICKERS` fold in token mode with `load stickers`,
  `load packs`, `create sticker`, `save sticker`, `delete sticker`,
  `get sticker` and `get pack`.
- `load stickers` sends `GET /guilds/{guild.id}/stickers`. Rows show the
  name, format, type, available or unavailable, tags, ID and description,
  with `copy`, `edit` and a two-step `delete`.
- `create sticker` takes `STICKER NAME` (2 to 30 chars), `TAGS` (max 200),
  optional `DESCRIPTION` (empty or 2 to 100 chars), a file (PNG, APNG, GIF
  or Lottie JSON, max 512 KB) and a reason. It sends a `multipart/form-data`
  body to `POST /guilds/{guild.id}/stickers` with `name`, `description`,
  `tags` and `file`.
- `edit` on a row fills the sticker ID, name, tags and description.
  `save sticker` sends `PATCH /guilds/{guild.id}/stickers/{sticker.id}` with
  the new name, tags and description (an empty description clears it when
  the sticker had one).
- `delete sticker` needs a second press and sends
  `DELETE /guilds/{guild.id}/stickers/{sticker.id}`.
- `get sticker` reads `GET /stickers/{sticker.id}` and fills the edit form.
- `load packs` reads `GET /sticker-packs` and lists each pack with its
  sticker count, description, ID and cover, with `copy` and `get`.
  `get pack` reads `GET /sticker-packs/{pack.id}`.
- Needs Manage Expressions.
- `api.guildStickerUrl`, `api.stickerUrl`, `api.stickerPacksUrl`,
  `api.stickerPackUrl`, `api.stickerFromJson`, `api.stickerPackFromJson`,
  `api.stickerName`, `api.stickerDescription`, `api.stickerTags`,
  `api.stickerFileCheck`, `api.listGuildStickers`, `api.getGuildSticker`,
  `api.createGuildSticker`, `api.modifyGuildSticker`,
  `api.deleteGuildSticker`, `api.getSticker`, `api.listStickerPacks` and
  `api.getStickerPack` hold the request and decode side.

## Templates

- The API box has a `TEMPLATES` fold in token mode with `load templates`,
  `create template`, `save template`, `sync template`, `delete template`
  and `get template`.
- `load templates` sends `GET /guilds/{guild.id}/templates`. Rows show the
  name, code, uses, synced or needs sync, creator, link and description,
  with `copy code`, `copy link`, `edit`, `sync` and a two-step `delete`.
- `create template` takes `TEMPLATE NAME` (1 to 100 chars) and optional
  `DESCRIPTION` (max 120 chars), and sends `POST /guilds/{guild.id}/templates`.
- `edit` on a row fills the code, name and description. `save template`
  sends `PATCH /guilds/{guild.id}/templates/{code}` with the new name and
  description (an empty description clears it when the template had one).
- `sync template` sends `PUT /guilds/{guild.id}/templates/{code}`.
- `delete template` needs a second press and sends
  `DELETE /guilds/{guild.id}/templates/{code}`.
- `get template` reads `GET /guilds/templates/{code}` and fills the edit
  form.
- Needs Manage Server.
- `api.templateCode`, `api.guildTemplatesUrl`, `api.guildTemplateUrl`,
  `api.templateByCodeUrl`, `api.templateFromJson`, `api.templateName`,
  `api.templateDescription`, `api.listGuildTemplates`, `api.getGuildTemplate`,
  `api.createGuildTemplate`, `api.syncGuildTemplate`,
  `api.modifyGuildTemplate` and `api.deleteGuildTemplate` hold the request
  and decode side.

## User tools

- The API box has a `USER` fold in token mode with `my servers`,
  `create DM`, `send typing`, `get user`, `load my member` and
  `save my member`.
- `my servers` sends `GET /users/@me/guilds?with_counts=true`. Rows show
  the name, owner, member and online counts, features and ID, with `copy`
  and a two-step `leave` that sends `DELETE /users/@me/guilds/{guild.id}`.
- `create DM` takes a user ID and sends `POST /users/@me/channels` with
  `recipient_id`. The result row shows the DM channel ID with `copy` and
  `use`; `use` sets the DM channel as the target channel.
- `send typing` sends `POST /channels/{channel.id}/typing` for the channel
  ID field or the target channel.
- `get user` reads `GET /users/{user.id}` and shows the name, bot or user,
  ID, created date, avatar, banner and flags, with `copy`.
- `load my member` reads `GET /users/@me/guilds/{guild.id}/member` and
  fills the nick and bio. `save my member` sends
  `PATCH /guilds/{guild.id}/members/@me` with the nick, bio, avatar and
  banner (PNG, JPG or GIF files up to 10 MB, read as data URIs) and the
  reason in `X-Audit-Log-Reason`.
- `api.currentUserGuildsUrl`, `api.leaveGuildUrl`, `api.createDmUrl`,
  `api.typingUrl`, `api.userByIdUrl`, `api.currentUserGuildMemberUrl`,
  `api.currentMemberUrl`, `api.myGuildFromJson`, `api.userFromJson`,
  `api.myMemberFromJson`, `api.imageDataCheck`, `api.listMyGuilds`,
  `api.leaveGuild`, `api.createDm`, `api.sendTyping`, `api.getUser`,
  `api.getMyMember` and `api.modifyMyMember` hold the request and decode
  side.

## Checks

- 949 unit tests pass (`npm test` and `npm run check`), 0 fail. New
  `tests/round136.test.js` has 24 tests.
- New browser check `tools/round136-check.js` passes all sections A to G
  and 6 renders.
- Full Chromium suite re-run and pass: browser-check, discord-check,
  round108 to round136.
