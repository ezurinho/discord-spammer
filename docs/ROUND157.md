# Round 157 - time-aware repo agent (1.99.0)

Date: 2026-12-31.

This round adds a real README install check and action, a medium-confidence
exploration rule and a time-aware status view.

## New check and action

- `readme_install` checks that `README.md` has a `## Install` section with
  real steps for Tampermonkey and `discord-spammer.user.js`. The new action
  `fix_readme_install` adds or repairs the section (base 0.65).
- The section is inserted before `## Updates` (or `## License`) and keeps the
  rest of the README. A second run changes nothing.

## Sharper rules and learning

- After 12 tries on the top action, the agent gives an unblocked
  medium-confidence action one try when it has 3 to 7 tries, a base of 0.6
  or more, a fast rate of 0.75 or more and a score of at least 50% of the top
  score. It reports `explore_reason: 'medium_confidence_action'`. Untried,
  low-confidence, single-try, healthier and blocked rules still run first.
- `status` takes an optional `now` clock. When it is given, the learned rate,
  fast rate and context rates fade with the same 7 day half-life as the
  decision score, and `time_aware` is true. Without a clock the old numbers
  stay the same.
- Checks are now 29 in total.

## Tests

- `tests/round157.test.js`: the README install check and action, the
  medium-confidence rule and its guards, the time-aware status, the CLI
  output, the real cycle, the browser line and the real repo checks.
- The panel line and renders are unchanged from round 156; no new browser
  check runs in this round.
