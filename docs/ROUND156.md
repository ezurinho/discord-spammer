# Round 156 - smarter repo agent (1.98.0)

Date: 2026-12-31.

This round adds two real repo checks and actions, a faster recency rate, a
single-try exploration rule and tests for the new behavior.

## New checks and actions

- `package_metadata` checks that `package.json` has the MIT license and
  `"private": true`. The new action `fix_package_metadata` sets both and
  keeps every other key (base 0.62).
- `dependabot_config` checks that `.github/dependabot.yml` asks Dependabot
  for weekly npm updates in the repo root. The new action
  `create_dependabot_config` writes the real config when it is missing or
  weak (base 0.57).

## Sharper rules and learning

- `fastRate` adds a faster recency-weighted rate (`fast_rate`) with alpha 0.6
  over the newest 5 outcomes. It is shown for each kind and context in
  `status` and the CLI, and each candidate carries `fast_rate`.
- After 8 tries on the top action, the agent gives an unblocked one-try
  action one more try when it has a base of 0.55 or more, a past success
  (`fast_rate` of 0.5 or more) and a score of at least 50% of the top score.
  It reports `explore_reason: 'single_try_action'`. Untried, low-confidence,
  healthier and blocked rules still run first.
- Checks are now 28 in total, and the English check also scans
  `.github/dependabot.yml`.

## Tests

- `tests/round156.test.js`: the package metadata check and action, the
  Dependabot config check and action, the fast rate, the single-try rule,
  the CLI output, the real cycle, the browser line and the real repo checks.
- `tools/round156-check.js`: offline Chromium check for the panel strip, the
  fast rate status and the renders.
