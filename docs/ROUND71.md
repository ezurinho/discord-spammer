# Round 71 — Window-aware ETA and legit jitter (1.14.0)

## Decision

The runway and the ETA divided the queue by the delay and let it finish there:
with a daily send window the projection was optimistic, because a run that
reached the close stops (WAITING) until the next opening. The paid schedulers
this panel is compared with all schedule around quiet hours, and the free
selfbot schedulers randomise the gap inside a range so the cadence is not a
metronome. Two changes: one plan behind the runway, the ETA and the preflight
that applies the window and the exact per-message spacing, and an optional
legit jitter around the Legit delay.

Sources checked (2026-12-16):
- AutoSender — intervals, windows, timezone and message rotation — https://autosender.digital/
- AutoMsg — send windows and active hours — https://automsg.store/
- Gioxaa Discord-SelfBot-MessageScheduler — delay ranges and dynamic delay — https://github.com/Gioxaa/Discord-SelfBot-MessageScheduler
- czbag/ds-agent — random delays between requests — https://github.com/czbag/ds-agent
- Discord Rate Limits — https://docs.discord.com/developers/topics/rate-limits

## Change

- **One schedule**: `core.sendSchedule(config, count, now, options)` returns
  the planned send times from `now`: the first send at the start delay (unless
  `options.start === false`, and `options.delayMs` starts the first send that
  far from now for a gap already ticking), then each send after the legit
  delay plus the mean typing pause and the planned break. A send that would
  land outside the daily send window now holds until the next opening, so
  `totalSeconds`, `heldSeconds`, `finishAt` and the 0.1 s ticks are exact.
  `now` defaults to `Date.now()`; a window that is off changes nothing.
- **Runway and ETA use it**: `estimateSeconds(config, count, now, options)` is
  the same total. `runwayPlan(config, count, now)` names the hold in the label
  (`5 sends · ~23h 00m · hold 23h 00m`), the finish clock in the detail
  (`Ends ~tomorrow 09:00.`) and `±N%` when jitter is on. The status ETA
  subtracts the window and the gap already ticking toward the next send. The
  runway, the ETA and the preflight are re-planned when the minute moves, so
  the hold countdown follows the wall clock while idle.
- **Send window bug**: the window was checked at the top of the loop, before
  the gap, so a gap crossing the close let one send go out outside the window.
  The window is now checked again right after the gap, before the send.
- **Preflight**: the duration is window-aware and a run that starts inside the
  window but would cross the close adds the note `run holds 23h 00m outside the
  window`.
- **Legit jitter**: TIMING has `LEGIT JITTER` (0 to 50 %, default 0 = fixed).
  `core.nextGap` moves each gap inside ±jitter% of the Legit delay, never
  below the 1 s floor. The mode hint reads `10s delay ±20%`, the runway detail
  names it, and the plan/ETA keep the base delay (the mean), so the arithmetic
  still pins. No new storage key (it rides the saved config), no API call, no
  token.
- **Version**: 1.14.0.

## Checks

- `tests/round71.test.js`: exact spacing (start delay, typing pause per
  message, breaks), the window at the open minute and the close, the overnight
  wrap, Rage holding the whole burst, `estimateSeconds` === runway total
  across configs and clocks, the `{ start: false }` and `delayMs` options, the
  runway label/detail/finish clock, the preflight crossing note, jitter bounds,
  the 1 s floor and the mean in the plan, the panel contract and the 1.14.0
  docs agreement.
- `tools/round71-check.js`: headless Chromium on the preview page with a fake
  page clock: the runway and ETA include the 10:00 close hold, the plan drops
  the hold inside the window, the jitter field saves and shows in the hint and
  detail, a dry run that crosses the close holds before the second send and
  finishes once the window opens, and the TIMING layout at 1920x1080,
  1366x768 and 360x800 (no overlap, no sideways scroll).
- `npm run check`: build check, syntax check and all unit tests.
- `npm run test:round71`: browser check above.
