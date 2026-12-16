# Round 68 — Match slowmode

## Decision

Round 67 named the channel slowmode and warned when the Legit delay was shorter,
but the fix was still manual: open TIMING, read the number, type it, check again.
Discord's rate-limit guide says to read the limits from responses and wait them
out, and its developer support notes that 429s count toward the 10,000 invalid
requests per 10 minutes limit. A checked channel already carries
`rate_limit_per_user`, so the panel can offer the honest delay in one click.
This lowers 429 risk; it does not send faster and does not bypass any limit.

Sources checked (2026-12-16):
- Discord Rate Limits — https://docs.discord.com/developers/topics/rate-limits
- Discord Slowmode FAQ — https://support.discord.com/hc/en-us/articles/360016150952-Slowmode-FAQ
- Discord developer support, rate limited bots — https://support-dev.discord.com/hc/en-us/articles/6223003921559-My-Bot-is-Being-Rate-Limited
- Discord Message Resource (2000 character content cap) — https://docs.discord.com/developers/resources/message

## Change

- **Core**: `slowmodeMatch(slowmode, config)` returns `slowmodeSeconds(slowmode)`
  capped at `LIMITS.maxLegitDelay` (3600) when the pace is Legit and the current
  delay is shorter. It returns 0 for Rage, no slowmode, a delay already at or
  above the slowmode, or a delay already at the cap. No DOM, no network.
- **Shell**: a `.slowmode-match` strip under LEGIT DELAY with the warning text
  and one `match slowmode` button. It is hidden by default, uses the card
  surface and border token, lowercase label, 28 px button, a 160 ms
  background/transform transition and a reduce-motion rule.
- **UI**: `paintSlowmodeMatch()` reads the checked channel and the live config
  and shows or hides the strip; it runs on paint, field edits and channel
  changes. `matchSlowmode()` sets `config.legitDelay`, writes the saved config,
  repaints and writes the notice. Above the cap it says 429 waits still apply.
  Nothing else changes: no new API request, no new storage, no token.
- **Version**: 1.11.0.

## Checks

- `tests/round68.test.js`: helper cases (short delay, slow enough, Rage, zero,
  invalid, 6 h cap) and the panel contract.
- `tools/round68-check.js`: headless Chromium with a stubbed channel route:
  10 s slowmode shows the strip, click sets 10 s, saves and hides it; reload
  keeps 10 s; 7200 s slowmode caps at 3600 s and explains the remaining 429s.
- `npm run check`: build check, syntax check and all unit tests.
- `npm run test:round68`: browser check above.
