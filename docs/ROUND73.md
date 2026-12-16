# Round 73 — Channel rotation (1.16.0)

## Decision

The panel sent one queue to one channel ID. Every paid scheduler the panel is
compared with rotates the target channel list (a message stays while the
channels rotate, then the next message goes), and the README has long named
multiple channels as the thing this panel gave up. This round adds channel
rotation: one optional `EXTRA CHANNELS` field, one list of IDs, each send moves
to the next channel and wraps. No new API call for a dry run, no new storage
key, no token in the field.

Sources checked (2026-12-16):
- AutoSender — message rotation over multiple channels — https://autosender.lol/
- AutoSender blog — how message rotation works — https://autosender.lol/blog/how-message-rotation-works-on-autosender-lol
- DiscordSender — campaigns and scheduling — https://discordsender.lol/
- AutoSender docs — rotation and schedule modes — https://autosender.digital/docs/index.html

## Change

- **Helpers** (`src/core.js`):
  - `parseChannelList(text)` splits on any non-digit run, keeps valid 15 to
    22 digit IDs, drops duplicates and caps at `LIMITS.maxTargets` (10).
  - `targetList(primary, extras)` puts the primary channel first and folds the
    extras in, so a channel already in the list is never repeated.
  - `targetAt(list, turn)` walks the list and wraps both ways; a bad or empty
    list returns an empty string.
  - `rotationText(count)` returns `N channels` when there is more than one.
  - `cleanPaste('channels', text)` keeps separators and turns words into
    spaces so two pasted IDs never merge.
  - `preflight(config, { channels })` adds `sends rotate over N channels` as a
    note when the rotation has more than one channel.
- **UI** (`src/ui.js`, `src/ui-shell.js`): `EXTRA CHANNELS` sits under the
  channel ID, above TOKEN (optional, comma, space, semicolon or newline
  separated). The field is saved with the channel ID in `ds.api.v1` as
  `extraChannels` (never written to a config export) and survives a reload.
  The checked line reads `#general · rotates over 3 channels · channel ready`.
- **Run** (`run()`): the rotation list is frozen when Start is pressed, so a
  mid-run edit cannot retarget a send. Each attempt takes
  `targetAt(rotation, turn)`, increments the turn, logs against that channel
  (`#name` or `channel <id>`), keyed the 60 s repeat guard per channel and
  passes the ID to `options.send`. Retries, 429 waits and failures all stay on
  the channel of that attempt. Live runs read every extra channel once before
  the first send (`GET /channels/{id}`, the same request `Check channel`
  makes): a `401`, `403`, `404` or a direct message stops the run before a
  single message goes out, naming the channel; an extra slowmode above the
  Legit delay writes the same one-line warning as the primary. A slowmode
  answer on an extra keeps the existing 429 handling.
- **Text**: run start line, log rows, receipt (`#general + 2 more`), doctor
  `Send channel` row (`3 channels`, detail `Each send rotates to the next of
  the 3 channels.`) and the preflight note all name the rotation. A single
  channel ID behaves exactly as before.

## Limits kept

- Rotation changes no pacing, cap, send window, retry, fail limit, pause or
  stop. One send is one turn; the runway, ETA, budget and preflight counts are
  unchanged (they count sends, as before).
- A live run with N extra channels costs N extra channel reads before the
  first send. Dry run makes no API call.
- The slowmode read at start is the primary channel's, as before; extras only
  warn in the log.
- IDs past 10 are ignored; an extra ID with less than 15 digits is dropped.

## Verification

- Unit: `tests/round73.test.js` (list parse, dedupe, cap, rotation wrap, paste
  cleaning, preflight note, doctor row, panel contract, version agreement).
- Browser: `tools/round73-check.js` headless Chromium — a dry run over three
  channels, log rotated per send, saved `ds.api.v1.extraChannels`, preflight
  note, no token in the page text, layout at 1920x1080, 1366x768 and 360x800
  with screenshots in `docs/renders/panel-rotate-*.png`.
