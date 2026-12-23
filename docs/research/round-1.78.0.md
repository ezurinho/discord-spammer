# Round 136 research - 1.78.0

Date: 2026-12-23.

This round fills the last big gaps in the Discord API v9 surface for a user
token: server emoji manager, server sticker manager, guild templates and
user tools.

## Sources

- Emoji: https://docs.discord.com/developers/resources/emoji
  - List Guild Emojis: `GET /guilds/{guild.id}/emojis`
  - Get Guild Emoji: `GET /guilds/{guild.id}/emojis/{emoji.id}`
  - Create Guild Emoji: `POST /guilds/{guild.id}/emojis` with `name`,
    `image` (data URI, 128x128, max 256 KiB) and optional `roles`.
  - Modify Guild Emoji: `PATCH /guilds/{guild.id}/emojis/{emoji.id}` with
    optional `name` and `roles`.
  - Delete Guild Emoji: `DELETE /guilds/{guild.id}/emojis/{emoji.id}`.
  - Needs `CREATE_GUILD_EXPRESSIONS` or `MANAGE_GUILD_EXPRESSIONS`.
  - Emoji markup is `<:name:id>` or `<a:name:id>` when animated.
- Sticker: https://docs.discord.com/developers/resources/sticker
  - List Guild Stickers: `GET /guilds/{guild.id}/stickers`
  - Get Guild Sticker: `GET /guilds/{guild.id}/stickers/{sticker.id}`
  - Create Guild Sticker: `POST /guilds/{guild.id}/stickers` as
    `multipart/form-data` with `name` (2-30), `description` (empty or
    2-100), `tags` (max 200) and `file` (PNG, APNG, GIF or Lottie JSON,
    max 512 KiB).
  - Modify Guild Sticker: `PATCH /guilds/{guild.id}/stickers/{sticker.id}`
    with optional `name`, `description` and `tags`.
  - Delete Guild Sticker: `DELETE /guilds/{guild.id}/stickers/{sticker.id}`.
  - Get Sticker: `GET /stickers/{sticker.id}`.
  - List Sticker Packs: `GET /sticker-packs` returns `{ sticker_packs }`.
  - Get Sticker Pack: `GET /sticker-packs/{pack.id}`.
  - Sticker `format_type`: 1 png, 2 apng, 3 lottie, 4 gif. `type`: 1
    standard, 2 guild.
- Guild template: https://docs.discord.com/developers/resources/guild-template
  - Get Guild Template: `GET /guilds/templates/{template.code}`
  - Get Guild Templates: `GET /guilds/{guild.id}/templates`
  - Create Guild Template: `POST /guilds/{guild.id}/templates` with `name`
    (1-100) and optional `description` (0-120).
  - Sync Guild Template: `PUT /guilds/{guild.id}/templates/{template.code}`
  - Modify Guild Template: `PATCH /guilds/{guild.id}/templates/{template.code}`
    with optional `name` and `description`.
  - Delete Guild Template: `DELETE /guilds/{guild.id}/templates/{template.code}`
  - Needs `MANAGE_GUILD`. Template links are `https://discord.new/{code}`.
- User: https://docs.discord.com/developers/resources/user
  - Get Current User Guilds: `GET /users/@me/guilds?with_counts=true`
  - Leave Guild: `DELETE /users/@me/guilds/{guild.id}`
  - Create DM: `POST /users/@me/channels` with `recipient_id`
  - Get User: `GET /users/{user.id}`
  - Get Current User Guild Member: `GET /users/@me/guilds/{guild.id}/member`
  - Modify Current Member: `PATCH /guilds/{guild.id}/members/@me` with
    optional `nick`, `bio`, `avatar` and `banner` (data URIs).
- Channel: https://docs.discord.com/developers/resources/channel
  - Trigger Typing Indicator: `POST /channels/{channel.id}/typing`
- Reference: https://docs.discord.com/developers/reference
  - Image data is a data URI with JPG, GIF or PNG.
  - Uploading files: the file field name is shown in each endpoint table.
    For guild stickers it is `file`; other fields can be plain form fields.

## Notes

- The repo already had read-only emoji and sticker pickers (rounds 123 and
  125) but no create, edit or delete tools.
- Guild templates were not covered before.
- User tools (my servers, leave server, create DM, typing, user lookup and
  my member profile) were not covered before.
- Application emojis and application commands need a bot token, so they do
  not fit a user-token panel.
- The sticker create call uses `FormData` with `name`, `description`,
  `tags` and `file`. The browser sets the boundary, so no Content-Type
  header is sent.
- `lock_permissions` and the widget image fix from 1.77.0 stay as they are.
