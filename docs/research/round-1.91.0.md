# Round 149 research - 1.91.0

Date: 2026-12-29.

Web search quota was exhausted this round, so the design uses the shared repo
agent spec and the repo code. No external pages were fetched.

## Sources

- Shared repo agent spec (`agent_spec.md`, 2026-12-29), section "Every round
  after the first": add a real new action or check, sharpen the rules, improve
  the learning, and make observation faster or more useful.
- Round 148 agent code (`src/agent.js`) and tests (`tests/round148.test.js`):
  context-aware and recency-weighted rates, streak, 24 hour cooldown, explore
  on a blocked top action, confidence and the observation test cache.

## Notes

- The memory schema stays compatible. Context stats, time decay, the streak
  penalty and expired blocks are derived from the existing stats, history and
  blocked list. No new required fields, so old memory files keep working.
- The recency half-life is 7 days. In a simulated run with three wins from 28
  days ago, `learnedRate` with a clock reads about 0.53 while the same wins
  from today read about 0.85.
- The streak penalty is 0.2, so two failures in a row lower a candidate score
  by a factor of 1 / 1.4. A failed action that is still needed after the
  cooldown still outranks the idle observation snapshot and gets its retry.
- Exploration of an untried lower action starts after 5 tries of the top kind.
  The top action keeps its score and the explored action is marked in the
  report, so a surprise failure can be seen in the history.
- Observation reads each tracked file once per cycle for the fingerprint, the
  English check and the research note check. The git state is read with one
  hidden `git status --porcelain=v1 --branch` call and one `git rev-parse`.
