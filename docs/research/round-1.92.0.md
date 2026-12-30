# Round 150 research - 1.92.0

Date: 2026-12-30.

Web search quota was exhausted this round, so the design uses the shared repo
agent spec and the repo code. No external pages were fetched.

## Sources

- Shared repo agent spec (`agent_spec.md`, 2026-12-29), section "Every round
  after the first": add a real new action or check, sharpen the rules, improve
  the learning, and make observation faster or more useful.
- Round 149 agent code (`src/agent.js`) and tests (`tests/round149.test.js`):
  streak penalty, time decay, context stats, untried exploration, expired
  blocks, the read cache and the git signal.
- The repo docs (`docs/ROUND149.md`, `docs/VERIFY.md`) and the real memory
  (`.agent/memory.json`).

## Notes

- The memory schema stays compatible. The recent window, the trend and the
  cooldown backoff are derived from the existing stats, history and blocked
  list. No new required fields, so old memory files keep working.
- Cooldown backoff: 24 hours for 2 failures, 48 for 3, 96 for 4, capped at
  7 days from 5 failures. A failed retry after the wait pushes the failures
  count up by one and doubles the wait again.
- The recent window looks at the last 10 outcomes. The trend compares the
  newer half with the older half of the window and moves when the difference
  is over 5 points.
- `memory_consistent` ignores `last` time order on purpose: a stat can be
  older than the newest history entry in old memory files and that is not a
  real fault. It checks the counts, missing kinds and blocks instead.
- The CI cache only keeps a finished run for the same local git head. An
  unknown or in-flight run is checked again on the next cycle.
- Observation cost drops: the round lookup shares the per-observation read
  cache, the gh timeout is 2.5 seconds and a finished CI result for the same
  head skips the gh call.
- `--tests-json` lets a light local run or CI pass a real test result to the
  agent, so observation never needs to start the full suite on a busy PC.
