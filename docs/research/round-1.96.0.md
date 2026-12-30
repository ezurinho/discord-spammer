# Round 154 research - 1.96.0

Date: 2026-12-30.

The shared web search limit was reached before this round, so the design uses
the shared repo agent spec, the repo code and the real repo files. No external
pages were fetched.

## Sources

- Shared repo agent spec (`agent_spec.md`, 2026-12-29), section "Every round
  after the first".
- Round 153 agent code (`src/agent.js`) and tests (`tests/round153.test.js`).
- The repo files (`CONTRIBUTING.md` is new, `.gitignore`, `README.md`,
  `docs/VERIFY.md`, `LICENSE`) and the real memory (`.agent/memory.json`).

## Notes

- `CONTRIBUTING.md` is a real file in the repo now, and `create_contributing`
  writes the same text, so the check passes on the real repo and a missing or
  weak guide gets the real one back.
- `.gitignore` already ignored `node_modules/`; this round adds the agent temp
  pattern `.agent/*.tmp-*` and `*.log`. `fix_gitignore` only appends the lines
  that are missing, so a second run changes nothing.
- The healthier action rule now also checks the recent trend for the top
  action kind. The round 151 falling-trend test keeps its untried exploration
  because the untried action has a lower learned rate, and a new round 154
  test covers the case where the other action has a better learned rate.
- `best_win_streak` is now a candidate field and the last tie-break before the
  action name. It does not change the score formula.
