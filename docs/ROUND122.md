# Round 122 - pins manager, webhook edit and use last sent (1.64.0)

Date: 2026-12-23.

This round adds a pins manager, webhook edit in the message edit tool and a
use last sent helper.

## Pins manager

- The API box has a `PINS` fold in token mode.
- `MESSAGE ID` takes 15 to 22 digits. The hint says
  `optional · pin or unpin a message`, then
  `message <id> ready to pin or unpin` or the first bad field.
- `pin message` and `unpin message` call the current pin route
  `PUT` or `DELETE /channels/{channel.id}/messages/pins/{message.id}`.
  The old `/pins` routes are deprecated and not used.
- `load pins` reads `GET /channels/{channel.id}/messages/pins` and shows
  each pin as a row with the author, a short text, the message ID, the
  pinned date and an `unpin` button.
- The note says `Load the pins with a saved token.` at first, then
  `N pins loaded.` or `No pins in this channel.` The notice says
  `Loaded N pin(s).` or `No pins in this channel.`
- On success the notice says `Pinned message <id>.` or
  `Unpinned message <id>.` and the log says `pinned message <id>` or
  `unpinned message <id>`. Removing a pin from a loaded list removes its
  row.
- Bad input stops before any request:
  `Pin message ID must be 15 to 22 digits.` and
  `Unpin message ID must be 15 to 22 digits.`
- The pin message ID stays in memory only. `clear saved` clears it, the
  list and the note.
- `api.pinsUrl`, `api.listPins` and `api.unpinMessage` hold the request
  side. A pin needs the `PIN_MESSAGES` permission. A channel can hold 50
  pins.

## Webhook edit message

- The `EDIT A MESSAGE` fold now works in token mode and webhook mode.
- In webhook mode the fold shows a `THREAD ID` field for a webhook
  message in a thread. In token mode that field stays hidden.
- The fold hint says `edits webhook message <id> · N chars` in webhook
  mode and `edits message <id> · N chars` in token mode.
- `edit message` calls `PATCH /webhooks/{webhook.id}/{webhook.token}/messages/{message.id}`
  in webhook mode. The webhook URL stays in this browser and is never
  logged or put in the receipt. A thread message adds `thread_id` to the
  query; a webhook URL that already has `thread_id` works too.
- `no pings` adds `allowed_mentions: { parse: [] }` in both modes.
- Bad input stops before any request:
  `Add a webhook URL first.`, `Webhook URL is not valid.` and
  `Thread ID must be 15 to 22 digits.`
- Webhook edit errors map to short text:
  `Webhook token is invalid.`, `Missing access to that webhook.`,
  `Webhook message not found.` and `Message not found. It may be deleted.`
- `api.editWebhookMessage` holds the request side.

## Use last sent

- The edit fold has a `use last sent` button. It fills `MESSAGE ID` from
  the last sent message in the current mode. It makes no API call.
- Before any send the notice says `Send a message first.` After a send
  it says `Last sent message ID filled.`
- The filled ID stays in memory only, like the other edit fields.

## Tests and renders

- `tests/round122.test.js`: unit and source checks for every item above.
- `tools/round122-check.js`: offline Chromium check with mocked routes
  (last sent fill, pin by ID, load pins, unpin a row and by ID, bad pin
  IDs, webhook edit with thread ID and no pings, bad input guards, reload
  and clear saved) and renders at 1920, 1440 and 390 px plus the webhook
  edit fold.
- Renders: `docs/renders/panel-round122-1920x1080.png`,
  `panel-round122-1440x900.png`, `panel-round122-390x844.png`,
  `panel-round122-webhook-1440x900.png`.
