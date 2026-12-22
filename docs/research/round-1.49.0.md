# Research - 1.49.0

Date: 2026-12-22. Sources read before the changes.

## Safe retries with a nonce

- Discord, Message Resource, Create Message: `nonce` is an integer or string
  up to 25 characters. `enforce_nonce` (boolean): "If true and nonce is
  present, it will be checked for uniqueness in the past few minutes. If
  another message was created by the same author with the same nonce, that
  message will be returned and no new message will be created."
  https://docs.discord.com/developers/resources/message
- Discord API docs PR #6647 (merged 2024-02-12), "Document new enforce_nonce
  param": the intent is "to allow for a safe retry for message sending". A
  message deleted after it was created is not recreated on purpose.
  https://github.com/discord/discord-api-docs/pull/6647
- The panel already retries network errors and 5xx replies twice. Without a
  nonce, a reply lost after Discord created the message makes the retry post
  a second copy. One nonce per queue item (run id + index) fixes that and
  stays the same across the retries of that item.

## Quiet send

- Discord, Message Resource, Allowed Mentions Object: `allowed_mentions`
  with `parse: []` means no mention type is parsed. The mention text still
  shows, but no notification fires. The default for regular messages is
  `["users", "roles", "everyone"]`.
  https://docs.discord.com/developers/resources/message
- Discord, Message Resource, Create Message: `flags` can set
  `SUPPRESS_NOTIFICATIONS`. The flag value is `1 << 12` = 4096: the message
  shows in the channel with no push notification.
  https://docs.discord.com/developers/resources/message
- The panel already defuses `@everyone` and `@here` in the text. `no pings`
  covers user and role mentions too. `silent send` covers push notifications.
  Both are off by default so an old config sends the same as before.

## Clear error reasons

- Discord, API Reference, Error Messages: form errors (code 50035) carry
  `message` plus an `errors` tree. Each bad field ends in
  `_errors: [{ code, message }]`, for example
  `content: { _errors: [{ code: "BASE_TYPE_MAX_LENGTH", message: "Must be
  2000 or fewer in length." }] }`.
  https://docs.discord.com/developers/reference
- The panel used to show only `Discord answered 400.`. `errorDetail` reads
  the first `_errors[0].message` with its field path and adds it to the
  error text. A 404 on Check channel says `Channel not found. Check the
  channel ID.`
- A 400 or 404 is a client error: the same body will fail again. The retry
  loop now retries only `retryable` results (5xx, 408, network), so a bad
  message fails at once with the reason instead of three tries.

## Global rate limit

- Discord, Rate Limits: a 429 can be per route or global. The body has
  `global: true`; the headers add `X-RateLimit-Global: true` and
  `X-RateLimit-Scope: global`. The wait is still `retry_after` / `Retry-After`.
  https://docs.discord.com/developers/topics/rate-limits
- `classify` now marks a 429 as `global` from the body or either header. The
  wait does not change; the log, notice and bucket line name the cause.

## Decisions

- Keep the nonce per queue item, not per attempt: a retry of the same line
  must reuse it, and the next line must get a new one.
- Keep both quiet switches off by default. A saved config from 1.48.0 sends
  the same body as before.
- Skip a line that renders over 2000 characters before the request. It
  counts as a failed line so `retry failed` brings it back.
- Allow an empty `messages` array in `importConfig`, because 1.48.0 can
  export an empty queue.
