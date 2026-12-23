# Round 137 research - 1.79.0

Date: 2026-12-23.

This round fills three gaps: the account profile behind the token, the rest of
the channel settings, and a way to find a tool in the API box.

## Sources

- User: https://docs.discord.com/developers/resources/user
  - Get Current User: `GET /users/@me` returns the user object of the
    requester's account.
  - Modify Current User: `PATCH /users/@me` with optional `username`,
    `avatar` and `banner`. `avatar` and `banner` take image data (a data URI
    with JPG, GIF or PNG) or `null`.
  - Usernames and nicknames: usernames are 2 to 32 characters, are trimmed
    and have extra spaces removed, cannot contain `@`, `#`, `:`, ```` ``` ````
    or `discord`, and cannot be `everyone` or `here`.
  - The user object has `id`, `username`, `global_name`, `discriminator`,
    `avatar`, `banner`, `accent_color` and `public_flags`.
- Channel: https://docs.discord.com/developers/resources/channel
  - Modify Channel: `PATCH /channels/{channel.id}` also takes `bitrate`
    (min 8000, max 384000 for voice and 64000 for stage), `user_limit`
    (0 to 99 for voice and 0 to 10000 for stage, 0 means no limit),
    `rtc_region` (a voice region id, `null` for automatic),
    `default_auto_archive_duration` (60, 1440, 4320 or 10080 minutes),
    `default_thread_rate_limit_per_user` (0 to 21600 seconds),
    `default_sort_order` (0 latest activity, 1 creation date),
    `default_forum_layout` (0 not set, 1 list view, 2 gallery view),
    `default_reaction_emoji` (`{ emoji_id, emoji_name }`, exactly one set)
    and `available_tags` (forum tag objects, limited to 20).
  - Forum tag object: `name` (0 to 20 characters), `moderated`, `emoji_id`
    and `emoji_name`. At most one of `emoji_id` and `emoji_name` is set.
    When updating a forum or media channel, tag objects only require `name`.
  - The endpoint supports the `X-Audit-Log-Reason` header.
- Reference: https://docs.discord.com/developers/reference
  - Image data is a data URI with JPG, GIF or PNG.

## Notes

- The repo already had a read-only account check (round 109) and a channel
  edit for name, topic, slowmode and nsfw (round 131). The profile editor and
  the voice, stage, thread and forum channel settings were not covered.
- `PATCH /users/@me` does not take `global_name`, so the profile editor only
  sends `username`, `avatar` and `banner`.
- A username change can hit the name rules and the 2 to 32 character limit,
  so the panel checks them first and asks for a second press before sending.
- The API box has 31 folds now. The new filter row hides the folds that do
  not match the typed words and shows how many tools match. It uses its own
  class so the token and webhook mode switch keeps working.
- Application commands and application emojis need a bot token, so they do
  not fit a user-token panel.
