# Round 141 research - 1.83.0

Date: 2026-12-23.

This round fills three gaps left after round 140: repeating server events,
message extras on recent and loaded messages, and member extras on member
cards and rows.

## Sources

- Guild scheduled events: https://docs.discord.com/developers/resources/guild-scheduled-event
  - The guild scheduled event object has `recurrence_rule`, a recurrence
    rule object or null.
  - Create Guild Scheduled Event and Modify Guild Scheduled Event both take
    `recurrence_rule?` (nullable on modify).
  - Recurrence rule object: `start`, `end`, `frequency`, `interval`,
    `by_weekday`, `by_n_weekday`, `by_month`, `by_month_day`, `by_year_day`
    and `count`.
  - `count`, `end` and `by_year_day` cannot be set by the client today.
  - Frequency values: YEARLY 0, MONTHLY 1, WEEKLY 2, DAILY 3.
  - Weekday values: MONDAY 0, TUESDAY 1, WEDNESDAY 2, THURSDAY 3, FRIDAY 4,
    SATURDAY 5, SUNDAY 6.
  - Month values: JANUARY 1 to DECEMBER 12.
  - `by_n_weekday` item: `n` 1 to 5 and `day` 0 to 6.
  - `by_weekday` is only valid for daily and weekly events. For daily the
    set must be a known set (Monday to Friday, Tuesday to Saturday, Sunday
    to Thursday, Friday and Saturday, Saturday and Sunday, Sunday and
    Monday). For weekly the array must have one day.
  - `by_n_weekday` is only valid for monthly events and has one item.
  - `by_month` and `by_month_day` are only valid for yearly events, both
    are needed and both have one item.
  - `interval` can only be other than 1 when the frequency is weekly, and
    then it can be 2 (every other week).
- Message object: https://docs.discord.com/developers/resources/message
  - `message_reference` has `type`: DEFAULT 0 for replies and FORWARD 1 for
    forwards.
  - `message_snapshots` holds the forwarded message content in
    `message_snapshots[0].message` (type, content, embeds, attachments,
    timestamp, edited_timestamp, flags, mentions, mention_roles, stickers,
    sticker_items and components).
  - `referenced_message` is the replied message with its author and content.
  - `sticker_items` holds the stickers with `id`, `name` and `format_type`.
  - `interaction_metadata` holds `type` and `name` for application commands.
  - `thread` is the thread started from the message.
  - `poll`, `pinned`, `edited_timestamp` and `webhook_id` are already on the
    message object.
- Guild member object: https://docs.discord.com/developers/resources/guild
  - `premium_since` is the ISO8601 time the member started boosting.
  - `pending` is true when the member has not passed membership screening.
- Change log: https://docs.discord.com/developers/change-log
  - December 17, 2026: Overflow Menus, Collapsibles, Color Pickers and
    Thumbnail Sizes. Overflow Menus and Collapsibles need the
    `IS_COMPONENTS_V2` message flag. Not in this round.
  - December 23, 2026: Collapsibles and Overflow Menus in Component Embeds.
    Not in this round.

## Notes

- The repo already had event list, create, edit, status, delete and users,
  but no recurrence rule. The new `api.recurrenceRuleFromJson`,
  `api.recurrenceRuleBody` and `api.recurrenceText` hold the parse, build
  and summary side. Create and edit send `recurrence_rule`; edit sends
  `null` to clear it.
- The panel shows the repeat as a simple list: none, every day, every
  weekday, every week, every 2 weeks, every month and every year. Weekly,
  biweekly and monthly use a weekday; monthly also uses the week of the
  month (first to fifth); yearly uses a month and a day of the month.
- Event rows show the repeat text, for example `every week on Wednesday`
  or `every month on the first Friday`.
- The repo already had recent messages, load message and load webhook
  message, but they only showed the text. `api.messageExtras` and
  `api.messageExtrasText` now read replies, forwards, stickers, embeds,
  files, polls, threads, pins, edits, webhooks and commands. Recent rows,
  the edit note and the webhook message note show the summary.
- Member search, member list and member lookup now read `premium_since` and
  `pending`. Rows show `boosting since <date>` and `pending`.
- Not in this round: components v2 messages, Slack and GitHub compatible
  webhooks, user connections and application role connections (OAuth only),
  entitlements and application commands (bot token only), Delete Guild
  (owner only and hard to undo).
