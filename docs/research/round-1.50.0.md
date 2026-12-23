# Round 1.50.0 research

Date: 2026-12-22. Sources read before the design.

## Discord message flags

Source: Discord Developer Docs, Message Resource, Message Flags table
(https://discord.com/developers/docs/resources/message).

- `SUPPRESS_EMBEDS = 1 << 2` (value 4): do not include any embeds when
  serializing this message. Links stay as text and no link preview card is
  added.
- `SUPPRESS_NOTIFICATIONS = 1 << 12` (value 4096): the message shows with no
  push or desktop notification.
- `flags` is a bitfield. With both switches on the value is `4096 | 4 = 4100`.
  With both off the field is left out, so the request body stays the same as
  before.

Decision: add a `no link previews` switch in TIMING, off by default, saved in
the config as `noEmbeds`. `api.buildRequest` builds one `flags` value from
both switches.

## Discord rate limits

Source: Discord Developer Docs, Rate Limits
(https://discord.com/developers/docs/topics/rate-limits).

- Rate limits are per top-level resource. The docs name channels
  (`channel_id`) as a top-level resource: a limit hit on `/channels/1234` does
  not block `/channels/9876`.
- Response headers: `X-RateLimit-Limit`, `X-RateLimit-Remaining`,
  `X-RateLimit-Reset-After`, `X-RateLimit-Bucket`, plus `X-RateLimit-Global`
  and `X-RateLimit-Scope` on 429 replies.
- On a 429, read `Retry-After` or the `retry_after` field.

Decision: keep one bucket per channel ID in the panel (`rateBuckets`). The
bucket meter shows the bucket of the channel the next send lands on, and a
429 marks that channel's bucket empty until the reset. The old single
`rateBucket` stays as the fallback for a channel with no reply yet.

## Retry-After date format

Source: RFC 9110, HTTP Semantics, section 10.2.3 Retry-After
(https://www.rfc-editor.org/rfc/rfc9110#section-10.2.3).

- `Retry-After = HTTP-date / delay-seconds`.
- delay-seconds is a non-negative decimal integer.
- An HTTP-date is a fixed GMT date. A date in the past means retry now.

Decision: `api.headerSeconds` reads a number first, then `Date.parse` for a
date and returns the seconds left (0 when the date passed or the value is
bad). `retryAfter` and `retryDelayMs` keep working on the seconds value.

## Tampermonkey storage and tabs

Sources: Tampermonkey documentation
(https://www.tampermonkey.net/documentation.php?locale=en&q=GM_openInTab,
https://www.tampermonkey.net/documentation.php?locale=en&q=GM_values) and the
DefinitelyTyped Tampermonkey types
(https://github.com/DefinitelyTyped/DefinitelyTyped/blob/master/types/tampermonkey/index.d.ts).

- `GM_getValue(key, defaultValue)` and `GM_setValue(key, value)` are
  synchronous in the classic API and store data in the userscript storage,
  separate from the page localStorage.
- `GM_deleteValue(key)` removes one key.
- `GM_openInTab(url, options)` opens a tab. `active: false` keeps it in the
  background (the default is not focused), `insert: true` puts it next to the
  current tab, `setParent: true` makes the browser re-focus the current tab
  when the new one closes.
- `@grant` must list each GM function the script calls.

Decision: the token lives in GM storage when available, with the old
localStorage path as fallback (preview and plain browsers). An old token in
page storage moves to GM storage on read. `ds.api.v1` keeps only `channelId`
and `extraChannels`. Install uses `GM_openInTab` with the background options
and keeps `window.open` as the fallback.

## Timeouts and body reads

Source: MDN AbortController
(https://developer.mozilla.org/en-US/docs/Web/API/AbortController).

A fetch resolves when the headers arrive. Reading the body is a second async
step, so a timer cleared right after `fetch` does not cover a body that
hangs. The timer must stay on until the body read finishes.

Decision: `api.send` keeps its AbortController timer until `readJson` ends and
returns a retryable network timeout when the timer fired. `api.channelInfo`
gets the same 15 s timeout and signal.

## API host

The header matches `discord.com`, `*.discord.com`, `ptb.discord.com` and
`canary.discord.com`. A request from ptb or canary to `discord.com/api/v9` is
cross-origin and sends the token to another host. Decision: `api.baseFor`
accepts `https://discord.com` and `https://<sub>.discord.com` and returns
`origin + '/api/v9'`; any other origin falls back to `https://discord.com/api/v9`.
`boot.send` passes `location.origin` and the panel passes `apiOrigin()`.
