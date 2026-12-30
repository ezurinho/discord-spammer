# Round 151 research - 1.93.0

Date: 2026-12-30.

Web search quota was exhausted this round, so the design uses the shared repo
agent spec and the repo code. No external pages were fetched.

## Sources

- Shared repo agent spec (`agent_spec.md`, 2026-12-29), section "Every round
  after the first": add a real new action or check, sharpen the rules, improve
  the learning, and make observation faster or more useful.
- Round 150 agent code (`src/agent.js`) and tests (`tests/round150.test.js`).
- The repo docs (`docs/ROUND150.md`, `docs/VERIFY.md`, `SECURITY.md`) and the
  real memory (`.agent/memory.json`).

## Notes

- The security policy check uses the four sections that the real SECURITY.md
  already has, so the repo passes and a missing or weak file gets a real
  policy back.
- The workflow hardening rules match the checked-in workflow: read-only
  permissions, 40 character action pins and no saved checkout credentials.
- The explore threshold stays 5 for clean history, so the old explore tests
  and the slow steady path do not change. A recent failure or a falling trend
  drops it to 3.
- Git state now comes from one `git status --porcelain=v2 --branch` command.
  That halves the git process count and adds `dirty_files` without changing
  the head, branch, ahead or behind fields.
