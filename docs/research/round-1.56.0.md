# Round 1.56.0 research

Date: 2026-12-23. Sources read before the design.

## Webhooks

Source: Discord Developer Docs, Webhook Resource
(https://docs.discord.com/developers/resources/webhook).

- A webhook URL looks like
  `https://discord.com/api/webhooks/{webhook.id}/{webhook.token}`.
  The token is part of the URL path. There is no Authorization header.
- `GET /webhooks/{webhook.id}/{webhook.token}` returns the webhook object:
  `id`, `name`, `channel_id`, `guild_id` and `type`. It needs no user
  token. A bad token answers 401, a missing webhook answers 404.
- `POST /webhooks/{webhook.id}/{webhook.token}` executes the webhook. The
  query has `wait=true` to get the created message object with its `id`.
  A forum or media webhook needs `thread_id` in the query or
  `thread_name` in the body.
- The JSON body takes `content`, `username`, `avatar_url`, `tts`,
  `embeds`, `allowed_mentions`, `components`, `attachments`, `flags`,
  `thread_name`, `applied_tags` and `poll`. With files the body goes in
  `payload_json` and the files go in `files[n]` as multipart.
- The execute endpoint has no `nonce` or `enforce_nonce` field, so a
  retry after a timeout can post the same line twice. The panel keeps the
  normal retry rules and says this in the docs.
- `DELETE /webhooks/{webhook.id}/{webhook.token}/messages/{message.id}`
  deletes a message the webhook made. It returns 204. A 404 with code
  `10008` means the message is already gone. A forum thread message needs
  `thread_id` in the query.

Source: Discord Developer Docs, Execute Webhook
(https://docs.discord.com/developers/resources/webhook#execute-webhook).

- `username` overrides the webhook name for that message (up to 80
  characters). `avatar_url` overrides the avatar for that message.
- `flags` takes `SUPPRESS_EMBEDS` (4) and `SUPPRESS_NOTIFICATIONS` (4096).
- `allowed_mentions: { parse: [] }` turns off every ping.
- `poll` uses the same poll request object as a normal message.

## Why this feature

- A webhook sends without a user token. That is safer for a server that
  only needs one channel and a fixed name.
- The panel already had token mode. Webhook mode fits next to it as a
  `SEND WITH` switch in the API box.
- Delete sent and delete after already exist for token mode. The webhook
  delete endpoint lets the same buttons work in webhook mode.
- Reply, reactions and announcement publish need a user token. Webhook mode
  blocks them with a clear notice before Start.

## Design

- The webhook URL is a secret. It lives in the userscript storage
  (`ds.webhook.v1` via `GM_setValue`), with localStorage as fallback. It
  never goes in `ds.api.v1`, the config, the log, the receipt or the doctor.
- The API box has a two-button switch: `TOKEN` and `WEBHOOK`. The token
  fields and the webhook fields show one at a time.
- Webhook mode has a `Check webhook` button. It calls `GET` on the webhook
  and shows `Webhook "name" · channel 123 · ready`.
- Optional `USERNAME` and `AVATAR URL` fields override the webhook name and
  avatar for each message.
- Files, polls, no pings, silent send, no link previews and TTS work in
  webhook mode. Delete sent and delete after use the webhook delete endpoint.
- The run key is `webhook:{id}`, so a webhook change during a run stops the
  run before the next send.
