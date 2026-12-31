# Round 155 research - 1.97.0

Date: 2026-12-31.

The shared web search limit was reached before this round, so the design uses
the shared repo agent spec, the repo code and the real repo files. No external
pages were fetched.

## Sources

- Shared repo agent spec (`agent_spec.md`, 2026-12-29), section "Every round
  after the first".
- Round 154 agent code (`src/agent.js`) and tests (`tests/round154.test.js`).
- The repo files (`README.md`, `package.json`, `CONTRIBUTING.md`,
  `.gitignore`, `docs/VERIFY.md`, `LICENSE`) and the real memory
  (`.agent/memory.json`).

## Notes

- The README already has a real `## License` section with MIT and a link to
  `LICENSE`, so the new `readme_license` check passes on the repo and the
  action only repairs a missing or weak section.
- `package.json` now has `"engines": { "node": ">=22" }`. The check accepts any
  major version of 22 or newer, and `fix_package_engines` keeps every other
  key in the file.
- The low-confidence rule is an exploration step after the untried-action
  rule. It needs a well tried top action (5 or more tries), an unblocked
  candidate with 2 tries, a base of 0.6 or more and a score of at least
  60% of the top score. Blocked actions and `save_observation` stay out.
- The score formula and the existing healthy-action, blocked-top and
  untried-action rules are unchanged.
- The agent test runner now passes `--test-concurrency=2`. When other threads
  ran many test files at once, Windows sometimes failed to start a child
  process (`test failed`); starting two test files at a time cuts the load of
  the agent test run. The recorded command stays `node --test tests/*.test.js`.
