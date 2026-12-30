# Round 153 research - 1.95.0

Date: 2026-12-30.

Web search quota was exhausted this round, so the design uses the shared repo
agent spec and the repo code. No external pages were fetched.

## Sources

- Shared repo agent spec (`agent_spec.md`, 2026-12-29), section "Every round
  after the first".
- Round 152 agent code (`src/agent.js`) and tests (`tests/round152.test.js`).
- The repo docs (`docs/ROUND152.md`, `docs/VERIFY.md`, `LICENSE`) and the real
  memory (`.agent/memory.json`).

## Notes

- The license check uses the three markers that the real MIT LICENSE already
  has, and the action writes the same text, so the repo passes and a missing
  or weak file gets the real license back.
- The docs description rule catches empty lines that the old path check let
  through. `buildDocsIndex` now replaces an empty line instead of keeping it.
- The healthier action rule only swaps to an unblocked candidate with a base
  of 0.6 or more and a higher learned rate, so it never falls back to
  `save_observation` just because that action has a good history.
- The best win streak is read-only history data: it shows in status and the
  CLI but does not change the score formula.
