# Round 107 - Safe retries, quiet send and clear errors

Date: 2026-12-22. Scope: stop duplicate posts on retry, add two quiet send
switches, show the real Discord error reason, name a global 429, skip a line
that grows past 2000 chars after render, and fix config import with an empty
queue. No new storage key, no token read, no change to the queue rules.

## What changed

- `src/api.js`:
  - `buildRequest(id, value, content, options)` takes `nonce`, `noPings` and
    `silent`. A nonce adds `nonce` and `enforce_nonce: true` to the body.
    `noPings` adds `allowed_mentions: { parse: [] }`. `silent` adds
    `flags: 4096` (`SUPPRESS_NOTIFICATIONS`). Without options the body is the
    same as before.
  - `cleanNonce` keeps `A-Z a-z 0-9 _ -` and cuts to 25 chars.
  - `send` passes the three options to `buildRequest`.
  - `errorDetail` reads `message` and the first `_errors[0].message` in the
    nested `errors` tree. `classify` puts it in the error text for 400 and
    other replies. `channelInfo` says `Channel not found. Check the channel
    ID.` on 404 and adds the detail on other errors.
  - `isGlobalRateLimit` reads `global: true` from the body, the
    `X-RateLimit-Global: true` header or `X-RateLimit-Scope: global`.
    `classify` puts `global` on every 429 result.
- `src/core.js`:
  - `DEFAULTS.noPings` and `DEFAULTS.silent` are `false`;
    `normalizeConfig` keeps only real `true` values.
  - `sendNonce(runId, index)` builds `ds<run>-<index>` (25 chars max).
  - `rateLine` prints `global limit · resets Ns` (or `global limit · ready`)
    when the bucket info has `global: true`.
- `src/ui.js`:
  - The run makes one id at start (`Date.now()` base 36 plus 4 random chars).
    Each send passes `nonce: C.sendNonce(runId, index)` in the send options.
    A retry of the same line uses the same index, so the nonce is the same.
  - A line that renders over 2000 characters is skipped before the request:
    it counts as failed, goes to `retry failed`, logs `over 2000 chars after
    render · skipped` and shows a notice.
  - A 429 with `global` logs `429 global · wait Ns` (or `429 global · rage
    retries at once`), shows `Discord global rate limit. Waiting Ns...` and
    sets the bucket line to `global limit`.
  - The retry loop only retries a `retryable` reply (5xx, 408, network). A
    400 or 404 fails at once with the real reason instead of three tries.
  - `importConfig` accepts an empty `messages` array and shows
    `Config imported from <file>.` in the notice.
  - `readForm` and `fillForm` carry the two new switches.
- `src/boot.js`: `send` passes `nonce`, `noPings` and `silent` to `API.send`.
- `src/ui-shell.js`: TIMING switches gain `no pings` and `silent send`.
- `src/doctor.js`: the Safety mode row names the quiet switches when they are
  on.
- `tests/round107.test.js`: API body tests, error detail tests, global 429
  tests, `sendNonce` and `rateLine` tests, source pins, bundle pins and the
  version pins.
- `tools/round107-check.js`: real Chromium check on `preview.html` with
  mocked routes: a 503 then 200 retry sends the same nonce and finishes with
  one sent line; the quiet switches change the POST body and stay after a
  reload; a 400 reply shows the real reason; a global 429 shows the global
  copy; a config with an empty queue imports; an over-long render is skipped
  with no POST; renders at 1920, 1440 and 390 px.
- Research: `docs/research/round-1.49.0.md`.

## Verification

- `npm test` (all unit tests, including `tests/round107.test.js`).
- `npm run check` (build check for user.js, meta.js and SHA256SUMS.txt,
  syntax check, all unit tests).
- `node tools/round107-check.js` in headless Chromium with mocked routes
  (no real network).

## Not verified

- No live Discord or GitHub request was made.
- Discord keeps a nonce for "a few minutes" (the docs do not give an exact
  time). A retry that lands after that window could still post twice.
- `enforce_nonce` is documented for the Create Message endpoint and works on
  API v9; a future API change could make it the default.
