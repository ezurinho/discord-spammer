# Round 1.76.0 research

Date: 2026-12-23. Sources read before the design.

## Auto moderation

Source: Discord Developer Docs, Auto Moderation Resource
(https://docs.discord.com/developers/resources/auto-moderation).

- `GET /guilds/{guild.id}/auto-moderation/rules` lists the rules.
  `POST` on the same route creates one. `PATCH` and `DELETE` on
  `/guilds/{guild.id}/auto-moderation/rules/{rule.id}` change or remove
  one. All need `MANAGE_GUILD` and take `X-Audit-Log-Reason`.
- Trigger types: `KEYWORD` (1), `SPAM` (3), `KEYWORD_PRESET` (4),
  `MENTION_SPAM` (5) and `MEMBER_PROFILE` (6). Event types:
  `MESSAGE_SEND` (1) and `MEMBER_UPDATE` (2). Member profile rules
  use event type 2; the others use 1.
- Trigger metadata: `keyword_filter` (max 1000, 60 chars each),
  `regex_patterns` (max 10, 260 chars each), `allow_list` (max 100
  for keyword and profile, 1000 for presets), `presets` (1 profanity,
  2 sexual content, 3 slurs), `mention_total_limit` (1 to 50) and
  `mention_raid_protection_enabled`.
- Action types: `BLOCK_MESSAGE` (1) with `custom_message` (max 150),
  `SEND_ALERT_MESSAGE` (2) with `channel_id`, `TIMEOUT` (3) with
  `duration_seconds` (max 2419200) and `BLOCK_MEMBER_INTERACTION`
  (4). Timeout works only with keyword and mention spam rules.
- Rules also take `enabled`, `exempt_roles` (max 20) and
  `exempt_channels` (max 50).

## Channels

Source: Discord Developer Docs, Guild Resource, Create Guild Channel
(https://docs.discord.com/developers/resources/guild#create-guild-channel)
and Channel Resource, Delete Channel
(https://docs.discord.com/developers/resources/channel#delete-channel).

- `POST /guilds/{guild.id}/channels` creates a channel. It needs
  `MANAGE_CHANNELS` and takes `X-Audit-Log-Reason`.
- Channel types: text (0), voice (2), category (4), announcement (5),
  stage (13) and forum (15). `topic` works on text, announcement and
  forum. `rate_limit_per_user` is 0 to 21600. `nsfw` and slowmode do
  not work on categories. `user_limit` (0 to 99) works on voice and
  stage. `parent_id` is the category ID.
- `DELETE /channels/{channel.id}` removes a channel. It needs
  `MANAGE_CHANNELS` and takes `X-Audit-Log-Reason`.

## Soundboard

Source: Discord Developer Docs, Soundboard Resource
(https://docs.discord.com/developers/resources/soundboard).

- `GET /guilds/{guild.id}/soundboard-sounds` returns `{ items: [...] }`.
  `POST` on the same route creates one with `name` (2 to 32 chars),
  `sound` (an mp3 or ogg data URI, max 512 KB and 5.2 s), `volume`
  (0 to 1), `emoji_id` or `emoji_name`.
- `DELETE /guilds/{guild.id}/soundboard-sounds/{sound.id}` removes one.
  Both need `CREATE_GUILD_EXPRESSIONS` or `MANAGE_GUILD_EXPRESSIONS`
  and take `X-Audit-Log-Reason`.
- `GET /soundboard-default-sounds` lists the built-in sounds. Their
  `sound_id` is a small number such as `1`, not a snowflake.

## Welcome screen

Source: Discord Developer Docs, Guild Resource, Get and Modify Guild
Welcome Screen (https://docs.discord.com/developers/resources/guild).

- `GET /guilds/{guild.id}/welcome-screen` returns `description` and
  `welcome_channels`. It can return 204 when the screen was never set.
- `PATCH /guilds/{guild.id}/welcome-screen` takes `enabled`,
  `description` and `welcome_channels`. It needs `MANAGE_GUILD` and
  takes `X-Audit-Log-Reason`.
- The Discord API spec caps the description at 140 chars, each channel
  description at 50 chars and the channel list at 5. A channel has
  `channel_id`, `description`, `emoji_id` and `emoji_name`.
- The GET reply has no `enabled` field (discord-api-docs issue 2795),
  so the panel sends `enabled` only when the user flips the switch.
