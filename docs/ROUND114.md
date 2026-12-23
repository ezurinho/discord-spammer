# Round 114 - webhook mode (1.56.0)

Date: 2026-12-23.

This round adds a webhook send mode. A webhook sends without a user token.

## Send mode switch

- The API box has a `SEND WITH` switch with two buttons: `TOKEN` and
  `WEBHOOK`. The box title changes to `SEND BY WEBHOOK` in webhook mode.
- Token mode keeps every field and button it had. Webhook mode hides the
  channel ID, extra channels, token, forum thread box and token buttons.
- The chosen mode is saved in `ds.api.v1` as `mode`. The webhook URL is
  never saved there.

## Webhook URL

- `api.parseWebhookUrl` reads a webhook URL from `discord.com`,
  `discordapp.com`, `ptb` or `canary`. It accepts an optional version in
  the path and an optional `thread_id` query.
- The URL is a secret. It lives in the userscript storage
  (`ds.webhook.v1` via `GM_setValue`), with localStorage as fallback.
  It never goes in `ds.api.v1`, the config, the log, the receipt or the
  doctor.
- `api.webhookBase`, `api.webhookExecuteUrl` and `api.webhookMessageUrl`
  build the request URLs. Execute adds `wait=true` so Discord returns the
  message ID. A forum webhook can carry `thread_id` in the pasted URL.
- `api.webhookRunKey` returns `webhook:{id}`. The run pins that key, so a
  webhook change during a run stops the run before the next send.

## Check webhook

- `api.webhookInfo` calls `GET /webhooks/{id}/{token}` with no auth header.
  It returns the webhook name, channel ID, guild ID and type.
- `Check webhook` shows `Webhook "name" · channel 123 · ready`. Bad token,
  missing access, missing webhook and rate limits each get a short line.
- The readiness steps read `webhook` and `ready` in webhook mode. The setup
  hint asks for a webhook URL.

## Send

- `api.sendWebhook` posts `content`, optional `username`, `avatar_url`,
  `tts`, `allowed_mentions`, `flags` and `poll`. With files it sends
  multipart with `payload_json` and `files[n]`. It never sends an
  Authorization header.
- `boot.send` routes webhook runs to `api.sendWebhook` and checks the
  webhook run key.
- `USERNAME` (max 80 chars) and `AVATAR URL` are optional overrides for
  each message.
- Files, polls, no pings, silent send, no link previews and TTS work in
  webhook mode.
- Reply, reactions and announcement publish need a user token. Start blocks
  them in webhook mode with a clear notice.
- The preflight adds `sends by webhook`. The receipt and log use the webhook
  label. The doctor shows `webhook saved`, `not used` for the token account
  and the webhook name in the send channel row.

## Delete sent and delete after

- `api.deleteWebhookMessage` calls
  `DELETE /webhooks/{id}/{token}/messages/{message.id}`. A 404 with code
  `10008` counts as already gone.
- The run keeps the webhook URL with each sent message, so `delete sent` and
  `delete after` work in webhook mode without a token.

## Limits

- The execute endpoint has no nonce or enforce_nonce field. A retry after a
  timeout can post the same line twice. The normal retry rules stay.

## Tests and renders

- `tests/round114.test.js`: unit and source checks for every item above.
- `tools/round114-check.js`: offline Chromium check with mocked routes
  (mode switch, bad URL, check webhook, JSON send with username and avatar,
  multipart send with files and poll, delete sent, delete after, token mode
  still works) and renders at 1920, 1440 and 390 px plus the webhook box.
- Renders: `docs/renders/panel-round114-1920x1080.png`,
  `panel-round114-1440x900.png`, `panel-round114-390x844.png`,
  `panel-round114-webhook-1440x900.png`.
- Research: `docs/research/round-1.56.0.md`.
- Manual checks: `docs/VERIFY.md` section 68.
