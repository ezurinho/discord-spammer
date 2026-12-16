# Round 66 — Run time cap and recent channels

## Decision

A `repeat 0` run could only be ended by hand, and the panel remembered one
channel ID while the user switches between a few test channels every day. Two
additions close those gaps. All rules live in `src/core.js`; the panel in
`src/ui.js` and `src/ui-shell.js` only wires them.

- **Run time cap**: `core.stopDeadline(startedAt, minutes)` and
  `core.stopReached(startedAt, minutes, now)`. `stopAfter` is a minute cap in
  TIMING (`run time cap`, 0 = off, 1 to 1440, default 0), stored with the rest
  of the config. The deadline is measured from the moment the run really
  starts, so a scheduled start or a start delay does not eat the cap. The run
  loop stops at the deadline with `Stopped after N min.`, a `STOPPED` state and
  a Stopped receipt. A gap longer than the time left is cut to the deadline,
  so a 3600 s delay cannot carry a run minutes past its cap. `repeat 0` runs
  now have a hard stop that does not depend on the 2000-send safety cap.
- **Recent channels**: `core.channelEntry(input)`, `core.pushChannel(list,
  entry, max)` and `core.channelLine(entry)`. The last five channel IDs that
  were checked or started are kept newest first in `ds.channels.v1` with the
  name Discord returned and the last time. The row of chips under CHANNEL ID
  shows `#name` (or `channel <ID>` when the name was never read); the current
  channel is pressed, a click fills the channel ID, moves the channel back to
  the top and marks it as checked when its name is known, and a refresh
  without a name keeps the old name. A bad saved row is dropped instead of breaking the row, and the list
  never holds the token. Channels can be switched only while the panel is idle,
  done, stopped or in error, so a run and a scheduled start keep their target.

## Files

- `src/core.js`: `LIMITS.stopAfterMax`, `DEFAULTS.stopAfter`, `stopAfter` in
  `normalizeConfig`, `stopDeadline`, `stopReached`, `CHANNELS_MAX`,
  `channelEntry`, `pushChannel`, `channelLine`.
- `src/ui-shell.js`: `#recentChannels` markup, the `run time cap` field, the
  chip styles and the reduce-motion rule.
- `src/ui.js`: `STORE_CHANNELS`, the run loop deadline and capped gap wait, the
  recent channel paint and click wiring, `rememberChannel` on a successful
  check and on start.
- `tests/round66.test.js`: the helpers, the panel contract and the version
  agreement. `tools/round66-check.js`: both features in headless Chromium.

## Checks

- `npm run check` covers the helpers and the markup contract.
- `npm run test:round66` proves both features in Chromium with a fake page
  clock: two checked channels become two chips (newest first, names from the
  route), a chip click fills the ID, the list survives a reload and stores no
  token; a dry run with `repeat 0` and `run time cap 1` sends twice as the fake
  clock moves and stops at the deadline with `Stopped after 1 min.` in the log.
