# Round 111 - delete sent messages, delete after send and clearer errors (1.53.0)

Date: 2026-12-23.

This round closes the last gap named in the README comparison: message
deletion. It also adds a delete-after timer, clearer Discord errors, a channel
filter and a forum archive time.

## What was missing

- The README said the panel gives up message deletion. A run could send
  messages but there was no way to remove them.
- A message that should not stay in the channel had to be deleted by hand.
- Common Discord errors such as an archived thread or an unknown message
  showed only the status code and the raw body.
- A server with many channels made the channel picker a long list.
- The forum thread box did not expose the archive time the API already
  supported.

## Delete sent messages

- `api.deleteMessageUrl(channelId, messageId, origin)` builds
  `DELETE /channels/{channel.id}/messages/{message.id}`.
- `api.deleteMessage` sends the token in the Authorization header with the
  same 15 s timeout as the other calls. A 204 or 200 reply is success. A 404
  with code `10008` (Unknown Message) counts as already gone. A 401, 403, 404,
  429 and other error are named.
- The run loop keeps every live send that returned a message ID in
  `runSentMessages`.
- The run receipt shows a `delete sent · N` button for a live run with saved
  message IDs. One click deletes them one by one with a 250 ms gap. A 429
  waits for `retry_after` and tries the same message again. A success logs
  `#general · deleted · text`; an already gone message logs
  `#general · already deleted · text`; a failure logs
  `#general · delete failed: ...` and stays in the list so the button reads
  `retry delete · M`.
- The notice reads `Deleted N sent messages.`, plus `M already gone.` or
  `M failed.` when they apply. The receipt note keeps the result.

## Delete after send

- TIMING has a `DELETE AFTER` field in seconds (0 = off, 1 to 3600), saved in
  the config as `deleteAfter`. The note under it says what will happen.
- After a live send, the panel schedules one delete after the delay. The run
  keeps its own pace; the delete runs in a small queue with a 429 wait.
- A delete failure logs a warning and the send still counts as sent. A
  successful delete removes the message from the receipt list.
- The preflight adds `deletes each message after Ns` when the field is on.
- The receipt text adds `Delete after: N s` when the field is on.
- The doctor safety row adds `Delete after send is on (N s).`

## Clear errors

- `api.friendlyError` maps common Discord codes to one short sentence:
  `10008` unknown message, `50001` missing access, `50006` empty message,
  `50007` cannot send to this user, `50013` missing permission, `50034`
  message over 2000 characters, `50083` archived thread, `160005` locked
  thread and `160014` cannot forward a message you cannot read.
- `api.classify` and `api.deleteMessage` use it. Unknown codes keep the real
  message from Discord, and `50035` keeps the field detail.

## Channel filter and forum archive time

- The server channel picker has a `filter channels` input. It matches every
  typed word against the channel name and type, keeps the current choice when
  it still matches, and shows `N of M channels` under the select. Picking a
  channel hides the picker and clears the filter.
- The forum thread box has an `ARCHIVE AFTER` select: server default, 1 hour,
  1 day, 3 days or 7 days. The value goes in the thread create body as
  `auto_archive_duration` only when it is one of the four allowed numbers.

## Tests and renders

- `tests/round111.test.js`: unit and source checks for every item above.
- `tools/round111-check.js`: offline Chromium check with mocked routes
  (delete sent, delete after send, delete failure and retry, archived thread
  error, channel filter, forum archive time) and renders at 1920, 1440 and
  390 px plus the receipt delete button, delete after field, channel filter
  and forum archive select.
- Renders: `docs/renders/panel-round111-1920x1080.png`,
  `panel-round111-1440x900.png`, `panel-round111-390x844.png`,
  `panel-round111-delete-1440x900.png`,
  `panel-round111-cleanup-1440x900.png`,
  `panel-round111-filter-1440x900.png`,
  `panel-round111-archive-1440x900.png`.
- Research: `docs/research/round-1.53.0.md`.
- Manual checks: `docs/VERIFY.md` section 65.
