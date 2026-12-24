# Round 141 - event recurrence, message extras and member extras (1.83.0)

Date: 2026-12-23.

This round adds a repeat rule to server events, message extras on recent
and loaded messages, and member extras on member cards and rows.

## Event recurrence

- The `EVENTS` fold has a `recurrence` group in the create block and in the
  edit block: `REPEAT` (none, every day, every weekday, every week, every 2
  weeks, every month, every year), `WEEKDAY` (Monday to Sunday), `WEEK OF
  MONTH` (first to fifth), `MONTH` (1 to 12) and `DAY OF MONTH` (1 to 31).
- Create sends `recurrence_rule` with `start` set to the event start time:
  - every day: `frequency: 3`, `interval: 1`
  - every weekday: `frequency: 3`, `interval: 1`, `by_weekday: [0, 1, 2, 3, 4]`
  - every week: `frequency: 2`, `interval: 1`, `by_weekday: [weekday]`
  - every 2 weeks: `frequency: 2`, `interval: 2`, `by_weekday: [weekday]`
  - every month: `frequency: 1`, `interval: 1`, `by_n_weekday: [{ n, day }]`
  - every year: `frequency: 0`, `interval: 1`, `by_month: [month]`, `by_month_day: [day]`
- Edit fills the recurrence fields from the loaded event. Save sends
  `recurrence_rule` only when the repeat changed or the start time changed
  with a repeat. Choosing `none` sends `recurrence_rule: null` to clear it.
- Event rows show the repeat text, for example `every week on Wednesday`,
  `every 2 weeks on Monday`, `every month on the first Friday` or
  `every year on Dec 31`.
- `api.recurrenceRuleFromJson`, `api.recurrenceRuleBody` and
  `api.recurrenceText` hold the parse, build and summary side.

## Message extras

- `api.messageExtras` reads a message and returns reply, forward, stickers,
  embeds, files, poll, thread, pin, edit, webhook and command info.
  `api.messageExtrasText` joins them into one short line.
- Recent message rows show the extras after the ID and time, for example
  `reply to @ana · 1 file` or `forwarded · sticker wave`.
- `load message` fills the edit note with the extras. `load webhook
  message` uses the same summary for the note.
- `api.listMessages`, `api.getMessage` and `api.getWebhookMessage` return
  `extras` and `extrasText`.

## Member extras

- `api.guildMember`, `api.searchGuildMembers` and `api.listGuildMembers`
  now read `premium_since` as `premiumSince` and `pending`.
- Member rows show `boosting since <date>` when the member boosts and
  `pending` when membership screening is not done.

## Checks

- 1050 unit tests pass (`npm test` and `npm run check`), 0 fail. New
  `tests/round141.test.js` has 19 tests.
- New browser check `tools/round141-check.js` passes all sections A to G
  and 8 renders.
- Full Chromium suite re-run and pass: browser-check, discord-check,
  round108 to round141.
