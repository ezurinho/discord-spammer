# Round 148 research - 1.90.0

Date: 2026-12-29.

Web search quota was exhausted this round, so the design uses the shared repo
agent spec and the repo code. No external pages were fetched.

## Sources

- Shared repo agent spec (`agent_spec.md`, 2026-12-29), section "Every round
  after the first": context-aware rates, a failure streak that resets on
  success, a recency-weighted rate, exploring a lower-ranked action when the
  top one is blocked, a cooldown before retrying a blocked action, per-kind
  confidence in status, faster or more useful observation.
- Round 147 agent code (`src/agent.js`) and tests (`tests/round147.test.js`):
  the memory schema, Laplace rate, block-after-two rule, actions and CLI.

## Notes

- The memory schema stays compatible: context rates, streaks and cooldowns are
  derived from the existing history and blocked entries. No new required
  fields, so old memory files keep working.
- The recency rate is an exponential moving average with alpha 0.35. In a
  simulated run with five failures then five successes it reads 0.891 where
  the Laplace rate stays at 0.500.
- Blocked actions wait 24 hours before a retry. A failed retry refreshes the
  cooldown start, so a broken action does not spin.
- Observation reuses the saved test result only when the SHA-256 fingerprint
  of tests, source, tools, docs and package files matches the saved
  `tests_signature`.
