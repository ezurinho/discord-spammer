# Round 149 - sharper repo agent (1.91.0)

Date: 2026-12-29.

This round makes the repo agent from rounds 147 and 148 sharper and more
useful. It still uses rules and memory only, with no LLM and no chat.

## New checks and actions

- `docs_stale`: checks that every docs list line in `README.md` points to a
  real file. The new action `prune_docs_index` removes lines for files that no
  longer exist (safe and idempotent).
- `package_scripts`: checks that `package.json` has the core npm scripts
  (`build`, `agent`, `agent:status`, `test`, `check`) with the right command.
  The new action `sync_package_scripts` adds missing scripts and fixes wrong
  ones while keeping every other script.
- `blocks_fresh`: checks that `.agent/memory.json` has no blocked entries whose
  24 hour cooldown is already over. The new action `prune_blocks` removes those
  expired blocks. When an expired block matches a failing check, the agent
  retries the action instead of pruning the block.

## Sharper rules

- Streak penalty: the score is
  `base * (0.25 + 0.75 * learnedRate) / (1 + 0.2 * streak)`, so an action that
  keeps failing drops faster than the rate alone.
- Explore untried work: when the top available action was already tried 5 or
  more times, the agent tries an untried lower-ranked action once and marks the
  cycle `explored: true` with `explore_reason: 'untried_action'`. Blocked-top
  exploration keeps `explore_reason: 'blocked_top'`.
- The agent reloads memory after an action before it saves the result, so an
  action that edits memory (`prune_blocks`) keeps its change.

## Better learning

- Time-aware recency: `learnedRate(memory, kind, context, now)` fades older
  outcomes with a 7 day half-life (`RECENCY_HALF_LIFE_MS`). `decide` passes the
  clock, so stale history moves back toward the 0.5 prior. Calls without a
  clock keep the old values.
- Per-context stats: `status()` adds `contexts` for each action kind with
  wins, losses, tries, plain rate, weighted rate, confidence and streak. The
  CLI prints one context line under each kind.
- `status()` also shows `recency_half_life_ms`, `streak_penalty` and
  `explore_after_tries`.

## Faster and more useful observation

- One read cache per observation: the file fingerprint, the English check, the
  research note check and the file checks share the same reads, so each file
  is read once per cycle. The cache is never kept between cycles.
- New `git` signal in the observation: head, branch, dirty, ahead and behind,
  read with one hidden `git status` call. It is skipped when there is no
  `.git` or with `git: false`.

## Tests

- `tests/round149.test.js`: streak penalty, time decay, context stats,
  untried-action exploration, the three new checks and actions, the memory
  reload after prune, the git signal, the per-call read cache, the CLI output
  and the real cycle.
- `tools/round149-check.js`: offline Chromium check for the panel strip,
  status context stats and renders at 1920, 1440 and 390 px.
