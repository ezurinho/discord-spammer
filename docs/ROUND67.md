# Round 67 — Slowmode check and dedupe queue

## Decision

Two small gaps that cost real sends. A channel with slowmode answers `429` for
every line that goes out faster than the slowmode, and the panel only learned
that from the `retry_after` after the fact. And the queue board warned about a
repeated line but left the fix to the user, row by row. Both additions are
rules in `src/core.js` and `src/api.js`; the panel only wires them.

- **Slowmode check**: `api.slowmode(value)` reads Discord's
  `rate_limit_per_user` from the channel object as whole seconds, clamped to
  the 6-hour cap (`21600`) and floored at 0. `api.channelInfo` returns it on
  every check. `core.slowmodeSeconds` applies the same clamp for saved or
  synthetic channels and `core.slowmodeWarning(slowmode, config)` returns an
  empty string unless the pace is Legit and `legitDelay` is shorter than the
  slowmode, in which case it says `Slowmode is N s; legit delay is N s.`
  Rage waits on `retry_after`, so it never warns. The checked line under the
  fields reads `#general · slowmode 5 s · channel ready`; the check notice
  says `Slowmode 5 s.` or the warning; a live run that starts with a shorter
  delay writes the warning to the log; **Check my setup** shows the slowmode
  on the Send channel row and marks it `warn` when the Legit delay is below
  it. A channel without slowmode keeps the old text and state.
- **Dedupe queue**: `core.dedupeMessages(text)` rebuilds the composer from
  `messageBlocks`, drops every block after its first copy and reports
  `{ text, removed, count }`. Fenced blocks stay whole and count as one row,
  exactly what `duplicateLines` sees on the queue board. With no repeats the
  text is returned unchanged. The `dedupe queue` button in the queue tools
  applies it, repaints the board, next up, repeats and budget through the
  same input event a paste fires, and says `Removed N duplicate line(s).` or
  `Every line is different.`

## Files

- `src/core.js`: `LIMITS.slowmodeMax`, `dedupeMessages`, `slowmodeSeconds`,
  `slowmodeWarning`.
- `src/api.js`: `SLOWMODE_MAX`, `slowmode`, `slowmode` on the `channelInfo`
  result.
- `src/doctor.js`: the Send channel row names the slowmode and warns when the
  Legit delay is below it.
- `src/ui-shell.js`: the `dedupe queue` button in the queue tools.
- `src/ui.js`: the slowmode suffix in the channel line, the check notice and
  live-start log warning, the doctor input field, `dedupeQueue` and its
  wiring. Version 1.10.0.
- `tests/round67.test.js`: the helpers, the API read, the doctor row and the
  panel contract. `tools/round67-check.js`: both features in headless
  Chromium.

## Checks

- `npm run check` covers the helpers, the API read, the doctor row, the
  markup contract and the version agreement.
- `npm run test:round67` proves both features in Chromium: a channel route
  with `rate_limit_per_user: 10` paints `#general · slowmode 10 s · channel
  ready` and the short-delay warning; `dedupe queue` turns three lines with a
  repeat into two and leaves a clean queue untouched.
