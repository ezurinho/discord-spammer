# Round 147 research - 1.89.0

Date: 2026-12-29.

Web search quota was exhausted this round, so the design uses the shared repo
agent spec and the ezur-bot research agent pattern already in the workspace.
No external pages were fetched.

## Sources

- Shared repo agent spec (`agent_spec.md`, 2026-12-29): the entry points
  (`observe`, `decide`, `act`, `learn`, `run_cycle`, `status`), the candidate
  shape, the memory schema, the Laplace rate formula, the blocked-after-two
  rule and the one-line report format.
- ezur-bot research agent (`server/agent.py`): the same OBSERVE, DECIDE, ACT,
  LEARN loop with a saved outcome per decision and a hit rate.

## Notes

- The agent uses only rules and the saved memory. No LLM and no network call
  except the optional `gh run list` read for the last CI state.
- Every action is grounded in a real check this repo already runs or a real
  file it owns: `tools/build.js --check`, `SHA256SUMS.txt`, `package.json`,
  `package-lock.json`, `src/ui.js`, the README docs list, the README test
  count, `docs/VERIFY.md`, the docs index and the unit test runner.
- The English check uses a short list of Spanish function words plus accented
  Spanish letters on README, CHANGELOG, SECURITY, docs markdown, workflow
  files and source files. The agent module itself is skipped because it holds
  the word list.
- Learning is a Laplace-smoothed rate per action kind: `(wins + 1) /
  (wins + losses + 2)`. Two failures of the same kind and context block the
  action; a later success clears the block. History keeps the newest 200
  entries.
- The browser panel cannot read repo files, so its cycle checks the panel
  itself (mount, storage, memory schema, header version, English panel text)
  and stores its memory in `localStorage` under `ds.agent.v1` with the same
  schema. The Node CLI keeps the repo memory in `.agent/memory.json`.
