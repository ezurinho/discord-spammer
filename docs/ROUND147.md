# Round 147 - repo agent (1.89.0)

Date: 2026-12-29.

This round adds a small self-learning repo agent. It does not use an LLM and
it is not a chat bot. The same core runs in the Node CLI and in the panel.

## Loop

- OBSERVE: reads the version files, build state, checksums, README docs list,
  README truth (Repo agent section and test count), English copy, memory
  schema, unit tests and the last CI state (gh when available).
- DECIDE: turns failing checks into ranked candidates. Each candidate carries
  `{id, kind, context, title, reason, base, score, expected}` and
  `score = base * (0.25 + 0.75 * rate(kind))`.
- ACT: runs one safe, idempotent action and returns `{ok, changed, detail}`.
- LEARN: saves the outcome in `.agent/memory.json` with the 200-entry history
  cap. `rate(kind) = (wins + 1) / (wins + losses + 2)` starts at 0.5. Two
  failures in a row for the same kind and context block the action and
  `run_cycle` skips it; a success clears the block.

## Actions

- `sync_versions`: set `package-lock.json` and `src/ui.js` VERSION to the
  `package.json` version.
- `repair_memory`: normalize the memory file and cap the history at 200.
- `rebuild_bundle`: run `node tools/build.js` when the bundle is stale.
- `refresh_checksums`: rewrite `SHA256SUMS.txt` from the built files.
- `fix_docs_index`: add missing `docs/ROUND*.md` and
  `docs/research/round-*.md` entries to the README docs list, sorted.
- `fix_readme_agent_section`: add the Repo agent section to the README.
- `sync_readme_test_count`: update the README `npm test` count to the real
  unit test total.
- `save_observation`: save the latest observation in
  `.agent/observation.json` (the fallback action when all checks pass).

## Panel

- The CHECK tab has a REPO AGENT strip with a `run agent` button and one line:
  `agent: <last decision> · hit rate NN% (wins/tries) · N blocked`.
- The browser cycle checks the panel mount, browser storage, memory schema,
  version in the header and English panel text. It keeps its own memory in
  browser storage (`ds.agent.v1`) with the same schema.
- The paper (light) theme gives the strip a paper ticket look with a green
  pill button.

## CLI

- `node tools/agent-cli.mjs run [--dry-run] [--json]`
- `node tools/agent-cli.mjs status [--json]`
- `node tools/agent-cli.mjs reset-memory`

## Tests

- `tests/round147.test.js`: contract, Laplace rate, score change after
  successes, block after two failures, block cleared by a success, memory
  persistence, dry-run no writes, real cycle on a repo copy, every action,
  browser cycle and CLI commands.
- `tools/round147-check.js`: offline Chromium check with mocked routes and
  renders at 1920, 1440 and 390 px plus a paper light-mode render.
