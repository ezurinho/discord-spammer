# Round 75 — Preflight quick fixes and paused ETA (1.18.0)

## Decision

The preflight card names what is wrong with a queue (repeated lines, lines
over 1800 characters, a slowmode above the Legit delay), but the reader still
had to find the matching button elsewhere in the panel. Safe senders reviewed
this round split validation from sending and offer a single review step before
a run starts; pause/resume keeps pending work and reports what is left.

Sources checked:

- Esposter scheduled messages — queue claims and slowmode checked before a
  message is sent: https://esposter.com/docs/esbabbler/scheduled-messages
- DurisWeb Discord delivery notes — pause/resume stops sends, keeps pending
  work and continues under the current delay:
  https://github.com/LuminariMUD/DurisWeb/blob/master/docs/discord-delivery.md
- Chat SDK concurrency docs — bounded queue and explicit queue behavior:
  https://chat-sdk.dev/docs/concurrency
- Dyno slowmode docs — Discord slowmode is a channel-level wait:
  https://docs.dyno.gg/en/modules/slowmode

Nothing here bypasses slowmode, rate limits or Discord rules. A slowmode fix
only raises the local Legit delay; 429 waits still apply.

## Change

- **Core** (`src/core.js`): `preflightFixes(config, report, data)` returns the
  one-click fixes that can change something right now: `dedupe` when the
  report counts repeated lines, `long` when it counts lines over 1800 chars,
  and `slowmode` when slowmode is above the Legit delay and `slowmodeMatch`
  has a target (never in Rage, never when already matching). Labels are flat
  lowercase: `drop duplicates · N`, `drop long · N`, `match slowmode · Ns`.
- **Preflight card** (`src/ui.js`, `src/ui-shell.js`): the card paints the
  fixes as flat buttons under its detail line and hides the row when there is
  nothing to fix. `drop duplicates` runs the existing dedupe, `drop long`
  runs the existing long-line drop, and `match slowmode` raises the Legit
  delay through the existing slowmode check; each edit repaints the board,
  preflight and budget through the normal input/config path.
- **Paused ETA**: pausing a run now shows `paused · N left · ~X to finish` in
  the ETA chip, using the saved queue/config and the same schedule estimate as
  the runway. It never sends while paused and adds no stored field.
- **Style**: flat buttons use the panel border/card colors with a 140 ms
  color/background/transform transition, disabled under
  `prefers-reduced-motion: reduce`.
- **Docs**: README, this note and `docs/VERIFY.md` section 29.

## Security and ToS

The fixes are local composer/config edits plus a read-only ETA string. There
is no new Discord request, no new storage key, no token read, and no change to
sends, delays, caps, send window, retries, rotation or slowmode. Dry run still
makes no API call.

## Verification

- `tests/round75.test.js`: fix selection for duplicates, long lines, slowmode
  and Rage, labels/seconds, clean/null inputs, markup, wiring, reduced motion
  and version agreement.
- `tools/round75-check.js`: headless Chromium on `preview.html` clicks both
  queue fixes in preflight, checks the paused ETA text on a paused dry run,
  and captures 1920x1080, 1366x768 and 390x844 renders with no sideways scroll.
- `npm run check`: build check, syntax check and the full unit suite.
