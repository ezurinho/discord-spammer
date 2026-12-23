# Round 1.64.0 research

Date: 2026-12-23. Sources read before the design.

## Pins manager

Source: Discord Developer Docs, Message Resource, Get Channel Pins
(https://docs.discord.com/developers/resources/message#get-channel-pins).

- Route: `GET /channels/{channel.id}/messages/pins`.
- It needs `VIEW_CHANNEL`. If the user is missing
  `READ_MESSAGE_HISTORY`, no pins are returned.
- Query params: `limit` 1 to 50 (default 50) and `before` as an ISO8601
  timestamp.
- Response: `items` (an array of message pin objects) and `has_more`.
  Each message pin has `pinned_at` and `message`.
- The old `GET /channels/{channel.id}/pins` route is deprecated.

Source: Discord Developer Docs, Message Resource, Pin Message and
Unpin Message
(https://docs.discord.com/developers/resources/message#pin-message,
https://docs.discord.com/developers/resources/message#unpin-message).

- Pin: `PUT /channels/{channel.id}/messages/pins/{message.id}`.
- Unpin: `DELETE /channels/{channel.id}/messages/pins/{message.id}`.
- Both need `PIN_MESSAGES`. Unpin returns 204 on success.
- The old `/channels/{channel.id}/pins/{message.id}` routes are
  deprecated.

## Webhook edit message

Source: Discord Developer Docs, Webhook Resource, Edit Webhook Message
(https://docs.discord.com/developers/resources/webhook#edit-webhook-message).

- Route: `PATCH /webhooks/{webhook.id}/{webhook.token}/messages/{message.id}`.
- It edits a message sent by the same webhook token and returns the
  message object on success.
- `content` is up to 2000 characters. `allowed_mentions` controls how
  mentions are parsed. Without it, Discord parses with default
  allowances.
- Query params: `thread_id` for a message in a thread and
  `with_components` for components. This round uses only `thread_id`.
- Errors: 401 for a bad webhook token, 403 for missing access, 404 for a
  missing webhook or message, and 429 for a rate limit.
- Auth is in the webhook URL path, not the Authorization header. The
  panel keeps the URL in local storage and never logs it.

Source: Discord Developer Docs, Webhook Resource, Execute Webhook
(https://docs.discord.com/developers/resources/webhook#execute-webhook).

- `wait=true` waits for the created message and returns it. The panel
  already sends `wait=true`, so webhook sends give the message ID used
  by delete and by the new edit tool.

## Use last sent

This is a local browser helper. The panel already keeps the message IDs
of the last run for the `delete sent` button. The new button reads the
same list and fills the edit message ID. No API call is needed.
