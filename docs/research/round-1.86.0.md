# Round 144 research - 1.86.0

Date: 2026-12-29.

This round adds a channel info card under the channel line. It shows the
extra fields from the channel object that the channel check already reads.

## Sources

- Channels resource: https://docs.discord.com/developers/resources/channel
  - Channel object fields: `position`, `last_message_id`,
    `last_pin_timestamp`, `total_message_sent`, `message_count`,
    `member_count`, `owner_id`, `icon`, `bitrate`, `user_limit`,
    `rtc_region`, `video_quality_mode`, `permission_overwrites`,
    `recipients`, `managed`, `application_id`, `applied_tags`,
    `default_auto_archive_duration`, `default_thread_rate_limit_per_user`,
    `default_sort_order`, `default_forum_layout`, `default_reaction_emoji`
    and `available_tags`.
  - Video quality modes: 1 auto, 2 720p.
  - Channel flags: `PINNED` 2, `REQUIRE_TAG` 16,
    `HIDE_MEDIA_DOWNLOAD_OPTIONS` 32768, `CHANNEL_OBFUSCATED` 131072 and
    `IS_SPOILER_CHANNEL` 2097152.
  - Sort order types: 0 latest activity, 1 creation date.
  - Forum layout types: 0 not set, 1 list view, 2 gallery view.
- Round 142 research left channel extras out: `last_pin_timestamp` and
  `total_message_sent` were named as the next gap.

## Notes

- `channelInfoExtrasFromJson(json)` in `src/api.js` reads the new fields and
  keeps the old `availableTags` shape in `channelInfo` so old tests and
  mocks keep working.
- `channelFlagNames(flags)` turns the channel flag bits into short names.
- `channelInfoExtrasText(info)` builds one short line for the notice.
- `channelInfo` returns the new fields. The channel check card in
  `src/ui.js` shows them in rows: head, activity, last message with `edit`,
  `reply` and `copy`, structure, voice, forum, thread, group DM and topic.
- The last message actions reuse `recentEdit` and `recentReply`, so the
  edit fold and the reply field fill the same way as a recent message row.
- No new storage key, no new request and no token read. The card hides in
  webhook mode and when the channel check fails.
