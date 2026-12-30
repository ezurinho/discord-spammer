# Round 152 research - 1.94.0

Date: 2026-12-30.

Web search quota was exhausted this round, so the design uses the shared repo
agent spec and the repo code. No external pages were fetched.

## Sources

- Shared repo agent spec (`agent_spec.md`, 2026-12-29), section "Every round
  after the first".
- Round 151 agent code (`src/agent.js`) and tests (`tests/round151.test.js`).
- The repo docs (`docs/ROUND151.md`, `docs/VERIFY.md`, `CHANGELOG.md`) and the
  real memory (`.agent/memory.json`).

## Notes

- `docs_version` already checked that a CHANGELOG heading exists, but nothing
  repaired a missing entry and nothing checked the date or a bullet. The new
  check and action fill that gap with a small real entry from the observation.
- The research note check now matches the round note rule: the note must name
  the current version.
- The win streak is the mirror of the failure streak: a success grows it and a
  failure resets it. It is shown in status and used only as a tie-break, so
  the score formula stays the same.
- Observation reads package files through the per-cycle cache, so the
  fingerprint pass does not read them again.
