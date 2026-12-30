# Round 152 - calmer repo agent (1.94.0)

Date: 2026-12-30.

This round closes a gap in the repo agent from rounds 147 to 151: a missing
or weak CHANGELOG entry now has a real check and a real action, the win
streak joins the learning summary, and the research note must name the
current version.

## New check and action

- `changelog_entry` checks that `CHANGELOG.md` has a heading for the current
  version with a real date and at least one bullet. The new action
  `create_changelog_entry` adds the missing entry at the top, fills a missing
  date and adds a real bullet when the entry is empty (base 0.64).

## Sharper checks and rules

- `research_note` now also requires the current version in the note, and
  `create_research_note` rewrites a note that does not name it.
- Candidates carry `confidence`, `confidence_label` and `win_streak`, and
  ties break by confidence and win streak before the action name.
- `winStreak(memory, kind, context)` counts the successes at the end of the
  history. `status()` adds `win_streak` for each kind and context, and the
  CLI prints it.

## Faster observation

- `observe` reads `package.json` and `package-lock.json` through the same
  per-cycle read cache as the other files, so each file is parsed once.

## Tests

- `tests/round152.test.js`: the changelog check and action, the research note
  version rule, the win streak and candidate fields, the CLI output, the real
  cycle, the browser line and the real repo checks.
- `tools/round152-check.js`: offline Chromium check for the panel strip and
  the new status fields.
