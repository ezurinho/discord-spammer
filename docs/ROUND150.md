# Round 150 - better repo agent (1.92.0)

Date: 2026-12-30.

This round makes the repo agent from rounds 147 to 149 learn faster and fix
two more real repo problems. It still uses rules and memory only, with no LLM
and no chat.

## New checks and actions

- `round_note`: checks that `docs/ROUND<N>.md` exists for the current version
  (the round comes from the docs that mention the version, or the highest
  round plus one) and is not empty. The new action `create_round_note` writes
  a real note from the observation when it is missing or too short. When the
  README still lists the missing note, creating it (base 0.66) beats pruning
  its README line (base 0.6).
- `memory_consistent`: checks that the saved stats agree with the history:
  `tries` equals `wins + losses`, every kind in the history has stats, the
  stats are not lower than the saved history, and a block matches the trailing
  failures when the history is complete. `repair_memory` now rebuilds the
  stats from the history and drops blocks that the history does not support.
- `ci_workflow` is sharper: it now checks that a workflow runs
  `npm run check`, not only that a file exists. The new action
  `create_ci_workflow` writes the real `.github/workflows/check.yml` when the
  workflow is missing or does not run the full check.

## Sharper rules and faster observation

- `decide` lists one candidate per id and keeps the higher base when two
  checks map to the same action (for example `memory_valid` and
  `memory_consistent` both lead to `repair_memory`).
- The round lookup shares the per-observation read cache, so the docs scan
  does not read the round notes again.
- A saved CI result is reused while the local git head is the same and the
  run is finished (`cachedCi`). The `gh` timeout drops from 5 to 2.5 seconds.
  The saved observation adds `ci.local_head`.

## Better learning

- Cooldown backoff: a blocked action waits 24 hours after the second failure,
  then 48, 96 and so on, capped at 7 days (`cooldownFor`, `MAX_COOLDOWN_MS`).
  A failed retry refreshes the wait with the next step and a success clears
  the block.
- Recent window: `status()` adds `recent` (the last 10 outcomes with wins,
  losses, hit rate and a `trend` of `up`, `down` or `flat`), plus `trend` for
  each kind and context. Blocked entries show `cooldown_ms`.
- The CLI prints the recent line, the confidence and trend for each kind and
  context, and the cooldown in hours. `run --tests-json <file>` feeds a saved
  test result (from CI or a light local run) so observation does not run the
  suite again.

## Tests

- `tests/round150.test.js`: cooldown backoff, recent window and trend, memory
  consistency and repair, round note and CI workflow checks and actions, the
  CI cache, candidate dedupe, the real cycle, the CLI output, the browser
  repair and the real repo checks.
- `tools/round150-check.js`: offline Chromium check for the panel strip and
  the new status fields.
