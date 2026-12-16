# Round 69 — Send window, nested spintax, themes panel and update button

## Decision

The paid Discord auto-senders all sell two things this panel did not have: a
daily send window (post only between 09:00 and 18:00, local time) and message
variation so the same line does not leave twice in a row. One of them also
sells timezone windows, and the free selfbot schedulers adapt the delay to the
channel slowmode. The panel already reads the slowmode and matches it, so the
missing pieces were the window and the variation. Both are pure rules in
`src/core.js`; the panel only wires them.

Sources checked (2026-12-16):
- AutoSender — intervals, windows and spintax rotation — https://autosender.digital/
- AutoSender docs — message rotation and scheduling modes — https://autosender.digital/docs/index.html
- AutoMsg — send windows and timezone-aware active hours — https://automsg.store/
- Gioxaa Discord-SelfBot-MessageScheduler — dynamic delay from slowmode — https://github.com/Gioxaa/Discord-SelfBot-MessageScheduler
- Discord Rate Limits — https://docs.discord.com/developers/topics/rate-limits

## Change

- **Send window**: `core.windowRange(from, to)` needs both HH:MM values and
  they must differ, so one filled field is off and `22:00` to `06:00` wraps
  midnight. `core.inSendWindow(now, from, to)` is inclusive at the open minute
  and exclusive at the close; `core.nextWindowOpen(now, from, to)` returns the
  next opening (tomorrow when today already passed it, 0 when already inside or
  when the window is off); `core.windowText` formats `09:00–18:00`. TIMING has
  `send from` and `send until` (type=time) and a one-line note under them. The
  two values are normalised into the config (`windowFrom`, `windowTo`).
- **Window hold**: a run that reaches a closed window sets the state `WAITING`,
  keeps the NEXT IN countdown on the opening time, writes one log line and the
  notice `Outside the send window (09:00–18:00). Next open in 13h 00m.`, and
  resumes by itself when the window opens. Pause and Stop still work; the held
  time is added back to the run time cap, so a forced wait does not spend it.
  No extra API call, no new storage key, no token in it.
- **Nested spintax**: `renderTemplate` now expands `{a|b|c}` choices before the
  token step, innermost group first, so `{hi|hello} {there|friend}` and
  `{a|{b|c}}` both resolve and `{pick:...}`, `{n}` and json braces stay as they
  were. Depth is capped at 8. `core.countVariants(text)` says how many
  different texts a line can produce (nested groups add, separate groups
  multiply, `{pick:a|b|c}` counts 3, tokens count 1, capped at 100000) and
  `queueBoard` carries the total for the queue. The queue count line reads
  `3 in queue · 12 variations` when there is more than one. A `spintax` insert
  button drops `{a|b}` at the caret.
- **Themes panel**: TIMING now has a proper themes panel with three swatches
  (night, rgb, paper): the pressed swatch carries the accent border, the rgb
  swatch runs its own rainbow strip with a `transform: translateX` keyframe
  (`ds-rgb-slide`, 2.4 s linear) so the preview really cycles, and the hue
  cycle on the shell is unchanged. Transitions are 160 ms transform/background;
  `prefers-reduced-motion` stops the strip and the hover lift. The one
  `themeToggle` cycle button stays in the panel head, and the swatches keep the
  picked skin across reloads.
- **Update button**: CHECK has a `Check update` button. It runs the same
  `DOCTOR.readUpdate` pass, shows the update bar with the short changelog line
  of the offered version, or says `You are on the latest version (vX.Y.Z).` in
  the notice. The changelog read also fixes a real bug: `DOCTOR.updateText` was
  never exported, so `checkUpdate` threw a `TypeError` the moment the note was
  about to load and the bar stayed on the plain install line.
- **Build check on Windows**: `tools/build.js` normalises CRLF in the sources
  and in the built file before comparing, so a fresh checkout with
  `core.autocrlf` no longer fails `npm run check` as stale.
- **Version**: 1.12.0.

## Checks

- `tests/round69.test.js`: window helpers (boundaries, overnight, half set,
  equal), next opening, config defaults, spintax (pick, nest, tokens, json,
  mention strip), `countVariants`, `queueBoard().variations`, the panel
  contract for the window fields, themes panel, update button and the build
  CRLF normalisation, plus the 1.12.0 docs agreement.
- `tools/round69-check.js`: headless Chromium on the preview page with a fake
  page clock: a 09:00–18:00 window at 20:00 holds the run in WAITING with the
  countdown, the opening jump lets it finish, the window survives a reload; the
  spintax button and variation count; the rgb swatch really animates and the
  picked skin is kept; a reduce-motion context holds the strip and the hue
  still; the update button shows the notes or the latest line;
  the TIMING layout at 1920x1080, 1366x768 and 360x800 (inside the panel, no
  sideways scroll, no overlap).
- `npm run check`: build check, syntax check and all unit tests.
- `npm run test:round69`: browser check above.
