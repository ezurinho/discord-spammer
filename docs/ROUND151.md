# Round 151 - harder repo agent (1.93.0)

Date: 2026-12-30.

This round makes the repo agent from rounds 147 to 150 check more real repo
rules, repair broken notes instead of giving up, and learn faster after a
recent failure. It still uses rules and memory only, with no LLM and no chat.

## New check and action

- `security_policy` checks that `SECURITY.md` exists, is not empty, and has
  the supported versions, the private vulnerability reporting steps and the
  data the script touches. The new action `create_security_policy` writes the
  real policy when it is missing or weak (base 0.74).

## Sharper checks and actions

- `ci_workflow` now also checks that the workflow has read-only permissions,
  pins every action to a 40 character commit SHA and sets
  `persist-credentials: false`. `create_ci_workflow` replaces a workflow that
  is not hardened, not only one that is missing or has no `npm run check`.
- `fix_readme_agent_section` updates an incomplete `## Repo agent` section
  instead of returning "already exists". The check also requires
  `--tests-json`.
- `research_note` requires `## Sources` and `## Notes`, and
  `create_research_note` rewrites a short or broken note.
- `round_note` requires the note to mention the current version, and
  `create_round_note` rewrites a note that does not.

## Better learning and faster observation

- `exploreThreshold(memory, kind)` drops from 5 to 3 tries when the top action
  has a recent failure or a falling trend, so the agent tries an untried
  lower action sooner. Reports add `explore_threshold`.
- `status()` adds a `recent` window for each kind and context, and each
  blocked entry now shows `last_detail` and `last_failed_at`. The CLI prints
  the last error on the blocked line.
- `readGit` reads the whole git state in one `git status --porcelain=v2
  --branch` call (`parseGitStatusV2`) and adds `git.dirty_files`.

## Tests

- `tests/round151.test.js`: the new helpers, the security policy check and
  action, the hardened CI check, the README section repair, the note checks,
  the dynamic explore threshold, the richer status, the CLI dry run, the real
  cycle, the browser line, the git read and the real repo checks.
- `tools/round151-check.js`: offline Chromium check for the panel strip and
  the new status fields.
