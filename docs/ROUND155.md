# Round 155 - wiser repo agent (1.97.0)

Date: 2026-12-31.

This round adds two real repo checks and actions, makes the agent explore a
low-confidence action when the top action is well tried, and keeps the new
rules covered by tests.

## New checks and actions

- `readme_license` checks that the README has a `## License` section that
  names MIT and links `LICENSE`. The new action `fix_readme_license` adds the
  real section when it is missing or weak (base 0.66).
- `package_engines` checks that `package.json` asks for Node 22 or newer in
  `engines.node`. The new action `fix_package_engines` sets `engines.node` to
  `>=22` and keeps the rest of the file (base 0.6).

## Sharper rules and learning

- When the top action was already tried 5 or more times and another unblocked
  action with a base of 0.6 or more has 2 tries (low confidence) and
  a score of at least 60% of the top score, the agent gives that action one
  try and reports `explore_reason: 'low_confidence_action'`. Untried actions
  still use the `untried_action` rule first, and blocked actions never get
  this try.
- Checks are now 26 in total, the real repo adds `engines.node` to
  `package.json`, and `runTests` runs `node --test` with
  `--test-concurrency=2` to start at most two test files at once and keep CPU
  use lower.

## Tests

- `tests/round155.test.js`: the README license check and action, the Node
  engine check and action, the low-confidence exploration rule, the CLI
  output, the real cycle, the browser line and the real repo checks.
- `tools/round155-check.js`: offline Chromium check for the panel strip and
  the new status fields.
