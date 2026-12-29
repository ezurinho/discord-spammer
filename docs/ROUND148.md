# Round 148 - smarter repo agent learning (1.90.0)

Date: 2026-12-29.

This round makes the repo agent from round 147 learn faster and do more real
work. It still uses rules and memory only, with no LLM and no chat.

## New checks and actions

- `research_note`: checks that `docs/research/round-<version>.md` exists and is
  not empty. The new action `create_research_note` writes a real note from the
  observation when it is missing (version, date, test result, passing checks
  and sources).
- `observation_current`: checks that `.agent/observation.json` matches the
  current version and the current file fingerprint.
- `agent_clean`: checks that no `.agent/*.tmp-*` files were left behind. The
  new action `clean_temp_files` removes them (safe and idempotent).

## Better learning

- Context-aware rates: `learnedRate(memory, kind, context)` blends the
  recency-weighted rate for the action kind with the rate for its context.
- Recency-weighted rate: an exponential moving average (`RECENCY_ALPHA =
  0.35`) over the saved history reacts faster than the plain Laplace rate.
  The plain rate `(wins + 1) / (wins + losses + 2)` is still saved and shown.
- Failure streak: `streak(memory, kind, context)` counts failures in a row and
  resets to zero after a success. A block refreshes its `since` time when a
  retry fails again.
- Cooldown: a blocked action is skipped for 24 hours (`BLOCKED_COOLDOWN_MS`).
  After the cooldown it gets one more try; a success clears the block and a
  failure starts a new cooldown.
- Explore: when the top-ranked action is blocked, `run_cycle` picks the next
  available action, marks it `explored: true` and lists the skipped blocked
  ids in `skipped_blocked`.
- Confidence: `status()` shows per-kind `confidence` (0 to 1, from tries) and
  a `confidence_label` (`none`, `low`, `medium`, `high`), plus `weighted_rate`
  and `streak`. The CLI prints them.
- Faster observation: repeated observations reuse the saved test result when
  the test fingerprint (`tests_signature`, a SHA-256 over the source, tests,
  docs and package files) did not change. `freshTests: true` forces a run.

## Tests

- `tests/round148.test.js`: context-aware rates, recency weighting, failure
  streaks, cooldown, exploring a lower action, confidence in status, the new
  checks and actions, observation cache and the real cycle.
- `tools/round148-check.js`: offline Chromium check for the panel strip,
  status confidence and renders at 1920, 1440 and 390 px.
