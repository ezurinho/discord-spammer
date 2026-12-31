'use strict';

// Round 151: harder repo agent. It proves the security policy check and
// action, the hardened CI check, the sharper note and README checks, the
// dynamic explore threshold, the richer status and the one-command git read.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const agent = require('../src/agent.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');
const meta = fs.readFileSync(path.join(root, 'discord-spammer.meta.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const verify = fs.readFileSync(path.join(root, 'docs', 'VERIFY.md'), 'utf8');

const FAKE_TESTS = { total: 1200, passed: 1200, failed: 0, skipped: 0, command: 'node --test tests/*.test.js' };

function makeObservation(overrides) {
  const checks = [
    { name: 'version_sync', ok: true, detail: 'ok' },
    { name: 'bundle_current', ok: true, detail: 'ok' },
    { name: 'checksums', ok: true, detail: 'ok' },
    { name: 'docs_index', ok: true, detail: 'ok' },
    { name: 'docs_stale', ok: true, detail: 'ok' },
    { name: 'readme_agent', ok: true, detail: 'ok' },
    { name: 'readme_test_count', ok: true, detail: 'ok' },
    { name: 'package_scripts', ok: true, detail: 'ok' },
    { name: 'english', ok: true, detail: 'ok' },
    { name: 'docs_version', ok: true, detail: 'ok' },
    { name: 'research_note', ok: true, detail: 'ok' },
    { name: 'round_note', ok: true, detail: 'ok' },
    { name: 'security_policy', ok: true, detail: 'ok' },
    { name: 'observation_current', ok: true, detail: 'ok' },
    { name: 'agent_clean', ok: true, detail: 'ok' },
    { name: 'blocks_fresh', ok: true, detail: 'ok' },
    { name: 'memory_valid', ok: true, detail: 'ok' },
    { name: 'memory_consistent', ok: true, detail: 'ok' },
    { name: 'unit_tests', ok: true, detail: 'ok' },
    { name: 'ci_workflow', ok: true, detail: 'ok' },
  ];
  const failing = (overrides && overrides.failing) || [];
  for (const name of failing) {
    const row = checks.find((check) => check.name === name);
    if (row) { row.ok = false; row.detail = name + ' failed'; }
  }
  return {
    version: '1.98.0',
    tests: FAKE_TESTS,
    checks,
    ci: { workflow: true, workflowFiles: ['.github/workflows/check.yml'], status: 'unknown', detail: 'test' },
    git: { head: '', branch: '', dirty: false, ahead: 0, behind: 0, detail: 'No git checkout.' },
    errors: [],
    deps: { total: 0, missing: 0, outdated: 0, pinned: 0 },
    timestamp: '2026-12-30T05:00:00.000Z',
  };
}

function copyRepo() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-agent151-'));
  const copy = (rel) => {
    const from = path.join(root, rel);
    const to = path.join(tmp, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
  };
  for (const rel of [
    'package.json', 'package-lock.json', 'README.md', 'CHANGELOG.md', 'SECURITY.md', 'LICENSE', 'CONTRIBUTING.md', '.gitignore',
    'discord-spammer.user.js', 'discord-spammer.meta.js', 'SHA256SUMS.txt',
    'tools/build.js', 'tools/agent-cli.mjs', '.github/workflows/check.yml', '.github/dependabot.yml',
  ]) copy(rel);
  for (const name of fs.readdirSync(path.join(root, 'src'))) {
    if (name.endsWith('.js')) copy(path.join('src', name));
  }
  for (const name of fs.readdirSync(path.join(root, 'docs'))) {
    if (name.endsWith('.md')) copy(path.join('docs', name));
  }
  fs.mkdirSync(path.join(tmp, 'docs', 'research'), { recursive: true });
  for (const name of fs.readdirSync(path.join(root, 'docs', 'research'))) {
    if (name.endsWith('.md')) copy(path.join('docs', 'research', name));
  }
  return tmp;
}

function makeHealthy(tmp, total) {
  const env = agent.nodeEnv({ root: tmp });
  agent.act({ kind: 'fix_readme_agent_section', context: 'readme' }, { env });
  agent.act({ kind: 'fix_docs_index', context: 'readme' }, { env });
  const file = path.join(tmp, 'README.md');
  const text = fs.readFileSync(file, 'utf8').replace(/(npm test\s+#\s+)(\d+)( tests, no dependencies)/, (whole, pre, oldCount, post) => pre + total + post);
  fs.writeFileSync(file, text, 'utf8');
  return env;
}

function historyFor(kind, context, outcomes) {
  return outcomes.map((ok, i) => ({
    ts: '2026-12-30T' + String(10 + Math.floor(i / 60)).padStart(2, '0') + ':' + String(i % 60).padStart(2, '0') + ':00Z',
    kind,
    context,
    score: 0.5,
    ok,
    detail: ok ? 'ok' : 'failed',
  }));
}

function memoryWithHistory(entries) {
  const memory = agent.makeMemory();
  for (const entry of entries) memory.stats[entry.kind] = memory.stats[entry.kind] || { wins: 0, losses: 0, tries: 0, last: '' };
  memory.history = entries.slice(-agent.HISTORY_MAX);
  for (const entry of memory.history) {
    const stat = memory.stats[entry.kind];
    stat.tries += 1;
    if (entry.ok) stat.wins += 1;
    else stat.losses += 1;
    stat.last = entry.ts;
  }
  return memory;
}

function writeMemory(tmp, memory) {
  fs.mkdirSync(path.join(tmp, '.agent'), { recursive: true });
  fs.writeFileSync(path.join(tmp, '.agent', 'memory.json'), JSON.stringify(memory, null, 2) + '\n', 'utf8');
}

// --- Helpers, git read and exploration -------------------------------------

test('the new helpers are exported and old memory stays valid', () => {
  assert.equal(agent.EXPLORE_AFTER_FAILURE_TRIES, 3);
  for (const marker of agent.SECURITY_POLICY_MARKERS) {
    assert.ok(agent.SECURITY_POLICY_MD.includes(marker), 'the policy has ' + marker);
  }
  assert.deepEqual(agent.workflowIssues(agent.CI_WORKFLOW_YAML), []);
  const weak = 'name: check\non: push\njobs:\n  check:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: npm run check\n';
  const issues = agent.workflowIssues(weak);
  assert.ok(issues.includes('no read-only permissions'), issues.join(', '));
  assert.ok(issues.includes('actions are not pinned to commit SHAs'), issues.join(', '));
  assert.ok(issues.includes('checkout keeps credentials'), issues.join(', '));
  assert.deepEqual(agent.workflowIssues('name: check\non: push\npermissions:\n  contents: read\njobs:\n  check:\n    steps:\n      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1\n        with:\n          persist-credentials: false\n      - run: npm run check\n'), []);

  const parsed = agent.parseGitStatusV2('# branch.oid abcdef1234567890\n# branch.head main\n# branch.upstream origin/main\n# branch.ab +2 -1\n1 .M N... 100644 100644 100644 a b README.md\n? notes.txt\n');
  assert.equal(parsed.head, 'abcdef1');
  assert.equal(parsed.branch, 'main');
  assert.equal(parsed.ahead, 2);
  assert.equal(parsed.behind, 1);
  assert.equal(parsed.dirty, true);
  assert.equal(parsed.dirty_files, 2);
  const detached = agent.parseGitStatusV2('# branch.oid e4f850f41a0c57a273257b33bdd8bbef8a25dc03\n# branch.head (detached)\n');
  assert.equal(detached.head, 'e4f850f');
  assert.equal(detached.branch, 'HEAD');
  assert.equal(detached.dirty, false);
  assert.equal(detached.dirty_files, 0);
  const initial = agent.parseGitStatusV2('# branch.oid (initial)\n# branch.head main\n');
  assert.equal(initial.head, '');
  assert.equal(initial.branch, 'main');

  const old = {
    version: 1,
    stats: { fix_docs_index: { wins: 1, losses: 1, tries: 2, last: '2026-12-29T20:00:00Z' } },
    blocked: [],
    history: [{ ts: '2026-12-29T20:00:00Z', kind: 'fix_docs_index', context: 'readme', score: 0.45, ok: true, detail: 'Done.' }],
  };
  assert.equal(agent.memoryValid(old).ok, true);
  assert.equal(agent.memoryConsistency(old).ok, true);
  const summary = agent.summary(old);
  assert.equal(summary.per_kind.fix_docs_index.recent.tries, 1);
  assert.equal(summary.per_kind.fix_docs_index.contexts.readme.recent.wins, 1);

  const failing = memoryWithHistory(historyFor('fix_docs_index', 'readme', [true, true, false]));
  assert.equal(agent.exploreThreshold(failing, 'fix_docs_index'), 3, 'a recent failure explores after 3 tries');
  const steady = memoryWithHistory(historyFor('fix_docs_index', 'readme', [true, true, true, true]));
  assert.equal(agent.exploreThreshold(steady, 'fix_docs_index'), 5);
  const falling = memoryWithHistory(historyFor('fix_docs_index', 'readme', [true, true, true, true, false, true]));
  assert.equal(agent.recentStats(falling).trend, 'down');
  assert.equal(agent.exploreThreshold(falling, 'fix_docs_index'), 3, 'a falling trend explores after 3 tries');
});

// --- New check and action ---------------------------------------------------

test('security_policy finds a missing or weak policy and create_security_policy writes the real one', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const env = agent.nodeEnv({ root: tmp });
    const file = path.join(tmp, 'SECURITY.md');
    fs.unlinkSync(file);
    const before = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    const check = before.checks.find((c) => c.name === 'security_policy');
    assert.equal(check.ok, false);
    assert.equal(check.detail, 'SECURITY.md is missing.');
    const row = agent.decide(before, { memory: agent.makeMemory() }).find((c) => c.kind === 'create_security_policy');
    assert.ok(row, 'the security policy action is a candidate');
    assert.equal(row.base, 0.74);
    assert.equal(row.context, 'security');
    assert.equal(row.title, 'Create the security policy');
    const dry = agent.act(row, { env, dryRun: true, observation: before });
    assert.equal(dry.ok, true);
    assert.equal(dry.changed, true);
    assert.equal(dry.detail, 'Would create SECURITY.md.');
    assert.equal(fs.existsSync(file), false, 'dry-run writes nothing');
    const done = agent.act(row, { env, observation: before });
    assert.equal(done.ok, true);
    assert.equal(done.changed, true);
    assert.equal(done.detail, 'Created SECURITY.md.');
    assert.equal(fs.readFileSync(file, 'utf8'), agent.SECURITY_POLICY_MD);
    assert.equal(agent.act(row, { env }).changed, false);
    const after = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(after.checks.find((c) => c.name === 'security_policy').ok, true);
    assert.equal(after.checks.find((c) => c.name === 'security_policy').detail, 'SECURITY.md has the security policy.');

    fs.writeFileSync(file, 'todo', 'utf8');
    const short = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(short.checks.find((c) => c.name === 'security_policy').detail, 'SECURITY.md is too short.');
    const fixedShort = agent.act(row, { env, observation: short });
    assert.equal(fixedShort.detail, 'Updated SECURITY.md.');
    assert.equal(fs.readFileSync(file, 'utf8'), agent.SECURITY_POLICY_MD);

    fs.writeFileSync(file, '# Security Policy\n\n## Supported versions\n\nOnly the newest build is supported, and this text is long enough to count.\n', 'utf8');
    const weak = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    const weakCheck = weak.checks.find((c) => c.name === 'security_policy');
    assert.equal(weakCheck.ok, false);
    assert.ok(weakCheck.detail.includes('## Reporting a vulnerability'), weakCheck.detail);
    const fixedWeak = agent.act(row, { env, observation: weak });
    assert.equal(fixedWeak.ok, true);
    assert.equal(fixedWeak.changed, true);
    assert.equal(fs.readFileSync(file, 'utf8'), agent.SECURITY_POLICY_MD);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('ci_workflow rejects a workflow without pinned actions or read-only permissions', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const env = agent.nodeEnv({ root: tmp });
    const workflow = path.join(tmp, '.github', 'workflows', 'check.yml');
    fs.writeFileSync(workflow, 'name: check\non: push\njobs:\n  check:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n        with:\n          node-version: 22\n      - run: npm run check\n', 'utf8');
    const before = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    const check = before.checks.find((c) => c.name === 'ci_workflow');
    assert.equal(check.ok, false);
    assert.ok(check.detail.includes('is not hardened'), check.detail);
    assert.ok(check.detail.includes('no read-only permissions'), check.detail);
    assert.ok(check.detail.includes('actions are not pinned to commit SHAs'), check.detail);
    assert.ok(check.detail.includes('checkout keeps credentials'), check.detail);
    const row = agent.decide(before, { memory: agent.makeMemory() }).find((c) => c.kind === 'create_ci_workflow');
    assert.ok(row, 'the workflow action is a candidate');
    assert.equal(row.base, 0.58);
    const dry = agent.act(row, { env, dryRun: true, observation: before });
    assert.equal(dry.ok, true);
    assert.equal(dry.changed, true);
    assert.equal(dry.detail, 'Would create .github/workflows/check.yml.');
    const done = agent.act(row, { env, observation: before });
    assert.equal(done.ok, true);
    assert.equal(done.changed, true);
    assert.equal(done.detail, 'Created .github/workflows/check.yml.');
    assert.equal(fs.readFileSync(workflow, 'utf8').replace(/\r\n/g, '\n'), agent.CI_WORKFLOW_YAML);
    assert.equal(agent.act(row, { env }).changed, false);
    const after = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(after.checks.find((c) => c.name === 'ci_workflow').ok, true);
    assert.equal(after.checks.find((c) => c.name === 'ci_workflow').detail, '.github/workflows/check.yml runs npm run check.');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// --- Sharper checks and actions --------------------------------------------

test('fix_readme_agent_section repairs an incomplete Repo agent section', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const env = agent.nodeEnv({ root: tmp });
    const file = path.join(tmp, 'README.md');
    let text = fs.readFileSync(file, 'utf8');
    const start = text.indexOf('## Repo agent');
    const end = text.indexOf('\n## ', start + 3);
    assert.ok(start !== -1 && end > start);
    const incomplete = '## Repo agent\n\nRun node tools/agent-cli.mjs run to keep the repo healthy.\n';
    text = text.slice(0, start) + incomplete + text.slice(end);
    fs.writeFileSync(file, text, 'utf8');
    const before = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    const check = before.checks.find((c) => c.name === 'readme_agent');
    assert.equal(check.ok, false);
    assert.ok(check.detail.includes('--tests-json'), check.detail);
    const row = agent.decide(before, { memory: agent.makeMemory() }).find((c) => c.kind === 'fix_readme_agent_section');
    assert.ok(row, 'the README section action is a candidate');
    assert.equal(row.base, 0.68);
    const dry = agent.act(row, { env, dryRun: true, observation: before });
    assert.equal(dry.ok, true);
    assert.equal(dry.changed, true);
    assert.equal(dry.detail, 'Would update the Repo agent section in README.md.');
    const done = agent.act(row, { env, observation: before });
    assert.equal(done.ok, true);
    assert.equal(done.changed, true);
    assert.equal(done.detail, 'Updated the Repo agent section in README.md.');
    const fixed = fs.readFileSync(file, 'utf8');
    assert.ok(fixed.includes('## Repo agent'));
    assert.ok(fixed.includes('--tests-json'));
    assert.ok(fixed.includes('hit rate'));
    assert.ok(fixed.includes('## Development'), 'the next section stays in place');
    assert.equal(fixed.split('## Repo agent').length, 2, 'the section is not duplicated');
    assert.equal(agent.act(row, { env }).changed, false);
    const after = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(after.checks.find((c) => c.name === 'readme_agent').ok, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('research_note and round_note require real sections and the current version', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const env = agent.nodeEnv({ root: tmp });
    const research = path.join(tmp, 'docs', 'research', 'round-1.98.0.md');
    fs.writeFileSync(research, 'todo', 'utf8');
    let obs = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(obs.checks.find((c) => c.name === 'research_note').detail, 'docs/research/round-1.98.0.md is too short.');
    const researchRow = agent.decide(obs, { memory: agent.makeMemory() }).find((c) => c.kind === 'create_research_note');
    assert.equal(researchRow.base, 0.7);
    const updatedResearch = agent.act(researchRow, { env, observation: obs });
    assert.equal(updatedResearch.ok, true);
    assert.equal(updatedResearch.changed, true);
    assert.equal(updatedResearch.detail, 'Updated docs/research/round-1.98.0.md.');
    let text = fs.readFileSync(research, 'utf8');
    assert.ok(text.includes('## Sources'));
    assert.ok(text.includes('## Notes'));
    assert.ok(text.includes('1.98.0'));
    assert.equal(agent.act(researchRow, { env }).changed, false);

    fs.writeFileSync(research, '# Round 151 research - 1.98.0\n\n## Sources\n\n- A real source line that is long enough to pass.\n', 'utf8');
    obs = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(obs.checks.find((c) => c.name === 'research_note').detail, 'docs/research/round-1.98.0.md is missing ## Notes.');
    const fixedResearch = agent.act(researchRow, { env, observation: obs });
    assert.equal(fixedResearch.ok, true);
    assert.equal(fixedResearch.detail, 'Updated docs/research/round-1.98.0.md.');
    assert.ok(fs.readFileSync(research, 'utf8').includes('## Notes'));

    const roundFile = path.join(tmp, 'docs', 'ROUND156.md');
    fs.writeFileSync(roundFile, '# Round 156 - test\n\nThis note has enough words but it does not name the version yet.\n', 'utf8');
    obs = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(obs.checks.find((c) => c.name === 'round_note').detail, 'docs/ROUND156.md does not mention 1.98.0.');
    const roundRow = agent.decide(obs, { memory: agent.makeMemory() }).find((c) => c.kind === 'create_round_note');
    assert.equal(roundRow.base, 0.66);
    const dryRound = agent.act(roundRow, { env, dryRun: true, observation: obs });
    assert.equal(dryRound.detail, 'Would update docs/ROUND156.md.');
    const fixedRound = agent.act(roundRow, { env, observation: obs });
    assert.equal(fixedRound.ok, true);
    assert.equal(fixedRound.changed, true);
    assert.equal(fixedRound.detail, 'Updated docs/ROUND156.md.');
    assert.ok(fs.readFileSync(roundFile, 'utf8').includes('Version: 1.98.0'));
    assert.equal(agent.act(roundRow, { env }).changed, false);
    obs = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(obs.checks.find((c) => c.name === 'round_note').ok, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// --- Learning and rules -----------------------------------------------------

test('an untried action is explored after a recent failure with 3 tries', () => {
  const obs = makeObservation({ failing: ['version_sync', 'readme_agent'] });
  const memory = memoryWithHistory(historyFor('sync_versions', 'versions', [true, true, false]));
  const candidates = agent.decide(obs, { memory, now: '2026-12-30T11:00:00Z' });
  assert.equal(candidates[0].kind, 'sync_versions');
  assert.equal(agent.kindTries(memory, 'sync_versions'), 3);
  const env = agent.memoryEnv(memory, {
    observation: obs,
    act: (candidate) => ({ ok: true, changed: true, detail: 'did ' + candidate.kind }),
  });
  const explored = agent.run_cycle({ env, now: '2026-12-30T11:01:00Z' });
  assert.equal(explored.chosen.kind, 'fix_readme_agent_section');
  assert.equal(explored.chosen.explored, true);
  assert.equal(explored.chosen.explore_reason, 'untried_action');
  assert.equal(explored.explore_threshold, 3);

  const two = memoryWithHistory(historyFor('sync_versions', 'versions', [true, false]));
  const twoObs = makeObservation({ failing: ['version_sync'] });
  const twoEnv = agent.memoryEnv(two, { observation: twoObs });
  const normal = agent.run_cycle({ env: twoEnv, now: '2026-12-30T11:02:00Z' });
  assert.equal(normal.chosen.kind, 'sync_versions', 'two tries are not enough to explore');
  assert.equal(normal.explored, false);
  assert.equal(normal.explore_threshold, 3);

  const steady = memoryWithHistory(historyFor('sync_versions', 'versions', [true, true, true, true]));
  const steadyEnv = agent.memoryEnv(steady, { observation: obs });
  const calm = agent.run_cycle({ env: steadyEnv, now: '2026-12-30T11:03:00Z' });
  assert.equal(calm.chosen.kind, 'sync_versions', 'four clean tries keep the top action');
  assert.equal(calm.explored, false);
  assert.equal(calm.explore_threshold, 5);

  const falling = memoryWithHistory(historyFor('sync_versions', 'versions', [true, true, true, true, false, true]));
  const fallingEnv = agent.memoryEnv(falling, { observation: obs });
  const down = agent.run_cycle({ env: fallingEnv, now: '2026-12-30T11:04:00Z' });
  assert.equal(down.chosen.kind, 'fix_readme_agent_section', 'a falling trend explores after 3 tries');
  assert.equal(down.chosen.explored, true);
  assert.equal(down.chosen.explore_reason, 'untried_action');
  assert.equal(down.explore_threshold, 3);
});

test('status adds per-kind recent windows and the last error for blocked entries', () => {
  let memory = agent.makeMemory();
  const candidate = { kind: 'fix_docs_index', context: 'readme', score: 0.45 };
  memory = agent.applyLearn(memory, candidate, { ok: false, detail: 'disk full' }, '2026-12-29T20:00:00Z');
  memory = agent.applyLearn(memory, candidate, { ok: false, detail: 'disk full' }, '2026-12-29T20:01:00Z');
  const summary = agent.summary(memory);
  assert.equal(summary.blocked.length, 1);
  assert.equal(summary.blocked[0].last_detail, 'disk full');
  assert.equal(summary.blocked[0].last_failed_at, '2026-12-29T20:01:00Z');
  assert.equal(summary.per_kind.fix_docs_index.recent.tries, 2);
  assert.equal(summary.per_kind.fix_docs_index.recent.wins, 0);
  assert.equal(summary.per_kind.fix_docs_index.recent.trend, 'flat');
  assert.equal(summary.per_kind.fix_docs_index.contexts.readme.recent.tries, 2);
  assert.equal(agent.lastFailure(memory, 'fix_docs_index', 'readme').detail, 'disk full');
  assert.equal(agent.lastFailure(memory, 'fix_docs_index', 'other'), null);

  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    writeMemory(tmp, memory);
    const env = { ...process.env, DS_AGENT_ROOT: tmp, DS_AGENT_CI: '0' };
    const cli = path.join(tmp, 'tools', 'agent-cli.mjs');
    const text = spawnSync(process.execPath, [cli, 'status'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 90000 });
    assert.equal(text.status, 0, text.stderr);
    assert.ok(text.stdout.includes('blocked: fix_docs_index (readme)'), text.stdout);
    assert.ok(text.stdout.includes('last: disk full'), text.stdout);
    const json = spawnSync(process.execPath, [cli, 'status', '--json'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 90000 });
    assert.equal(json.status, 0, json.stderr);
    const status = JSON.parse(json.stdout);
    assert.equal(status.blocked[0].last_detail, 'disk full');
    assert.equal(status.per_kind.fix_docs_index.recent.tries, 2);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('the CLI dry run observes the security policy check and the git state', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const env = { ...process.env, DS_AGENT_ROOT: tmp, DS_AGENT_CI: '0' };
    const cli = path.join(tmp, 'tools', 'agent-cli.mjs');
    const dry = spawnSync(process.execPath, [cli, 'run', '--dry-run', '--json'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 90000 });
    assert.equal(dry.status, 0, dry.stderr);
    const report = JSON.parse(dry.stdout);
    assert.equal(report.dry_run, true);
    assert.ok(report.observation.checks.length >= 20);
    const security = report.observation.checks.find((c) => c.name === 'security_policy');
    assert.ok(security, 'security_policy is observed by the CLI');
    assert.equal(security.ok, true);
    assert.equal(security.detail, 'SECURITY.md has the security policy.');
    assert.equal(report.observation.git.detail, 'No git checkout.');
    assert.equal(report.observation.git.dirty_files, 0);
    assert.equal(report.chosen.kind, 'save_observation');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('the real cycle creates the security policy and saves the observation', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    fs.unlinkSync(path.join(tmp, 'SECURITY.md'));
    const env = agent.nodeEnv({ root: tmp });
    const first = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-30T12:00:00Z' });
    assert.equal(first.chosen.kind, 'create_security_policy');
    assert.equal(first.result.ok, true);
    assert.equal(first.result.changed, true);
    assert.equal(first.result.detail, 'Created SECURITY.md.');
    assert.equal(first.report_line, 'agent: Create the security policy · hit rate 100% (1/1) · 0 blocked');
    assert.equal(fs.readFileSync(path.join(tmp, 'SECURITY.md'), 'utf8'), agent.SECURITY_POLICY_MD);
    const second = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-30T12:01:00Z' });
    assert.equal(second.chosen.kind, 'save_observation');
    assert.equal(second.result.ok, true);
    assert.equal(second.result.changed, true);
    assert.equal(second.report_line, 'agent: Save the latest observation snapshot · hit rate 100% (2/2) · 0 blocked');
    const saved = JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'observation.json'), 'utf8'));
    assert.equal(saved.checks.find((c) => c.name === 'security_policy').ok, true);
    assert.equal(saved.checks.find((c) => c.name === 'observation_current').ok, true);
    const third = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-30T12:02:00Z' });
    assert.equal(third.chosen.kind, 'save_observation');
    assert.equal(third.result.changed, false, 'a clean snapshot stays the same');
    assert.equal(third.report_line, 'agent: Save the latest observation snapshot · hit rate 100% (3/3) · 0 blocked');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('the browser environment keeps the shared line and exposes the recent windows', () => {
  const store = new Map();
  const storage = {
    getItem(key) { return store.has(key) ? store.get(key) : null; },
    setItem(key, value) { store.set(key, String(value)); },
    removeItem(key) { store.delete(key); },
  };
  const doc = {
    querySelector(selector) {
      if (selector === '#discord-spammer-host .shell .sub') return { textContent: 'v1.98.0 · made by ezur' };
      if (selector === '#discord-spammer-host .shell') return { textContent: 'DISCORD SPAMMER v1.98.0 REPO AGENT run agent agent: ready' };
      return null;
    },
  };
  const env = agent.browserEnv({ version: '1.98.0', storage, document: doc });
  const broken = {
    version: 1,
    stats: { save_observation: { wins: 0, losses: 0, tries: 4, last: '2026-12-29T20:00:00Z' } },
    blocked: [],
    history: [],
  };
  storage.setItem('ds.agent.v1', JSON.stringify(broken));
  const report = agent.run_cycle({ env, version: '1.98.0', now: '2026-12-30T13:00:00Z' });
  assert.equal(report.chosen.kind, 'repair_memory');
  assert.equal(report.report_line, 'agent: Repair the agent memory · hit rate 20% (1/5) · 0 blocked');
  const status = agent.status({ env });
  assert.equal(status.recent.tries, 1);
  assert.equal(status.per_kind.repair_memory.recent.tries, 1);
  assert.equal(status.per_kind.repair_memory.contexts.memory.recent.wins, 1);
  const second = agent.run_cycle({ env, version: '1.98.0', now: '2026-12-30T13:01:00Z' });
  assert.equal(second.chosen.kind, 'save_observation');
  assert.equal(second.report_line, 'agent: Save the latest observation snapshot · hit rate 33% (2/6) · 0 blocked');
});

// --- Repo health ------------------------------------------------------------

test('the real repo git state and the new checks are observed', () => {
  const env = agent.nodeEnv({ root });
  const obs = env.observe({ runTests: false, ci: false, tests: FAKE_TESTS });
  assert.match(obs.git.head, /^[0-9a-f]{4,}$/);
  assert.equal(typeof obs.git.branch, 'string');
  assert.equal(typeof obs.git.dirty, 'boolean');
  assert.equal(typeof obs.git.dirty_files, 'number');
  assert.ok(obs.git.dirty_files >= 0);
  assert.ok(obs.git.detail.includes(' at '), obs.git.detail);
  assert.ok(obs.checks.length >= 20);
  const security = obs.checks.find((c) => c.name === 'security_policy');
  assert.ok(security && security.ok, 'the repo security policy passes');
  const noGit = env.observe({ git: false, runTests: false, ci: false, tests: FAKE_TESTS });
  assert.equal(noGit.git.detail, 'No git checkout.');
  assert.equal(noGit.git.head, '');
  assert.equal(noGit.git.dirty_files, 0);
});

test('the docs, package, lockfile and built bundle agree on 1.98.0', () => {
  assert.equal(pkg.version, '1.98.0');
  assert.equal(lock.version, '1.98.0');
  assert.equal(lock.packages[''].version, '1.98.0');
  assert.match(built, /\/\/ @version\s+1\.98\.0\b/);
  assert.match(meta, /\/\/ @version\s+1\.98\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.98.0';"));
  assert.match(changelog, /^## 1\.98\.0 /m);
  for (const word of ['security_policy', 'create_security_policy', 'exploreThreshold', 'workflowIssues', 'parseGitStatusV2', 'hardened']) {
    assert.ok(changelog.includes(word), 'the changelog mentions ' + word);
  }
  assert.ok(readme.includes('1.98.0'));
  for (const word of ['security_policy', 'create_security_policy', 'exploreThreshold', 'workflowIssues']) {
    assert.ok(readme.includes(word), 'the README mentions ' + word);
  }
  assert.ok(readme.includes('docs/ROUND151.md'));
  assert.ok(readme.includes('docs/research/round-1.98.0.md'));
  assert.ok(verify.includes('## 105. '));
  assert.ok(verify.includes('(1.98.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND151.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.98.0.md')));
  assert.equal(pkg.scripts['test:round151'], 'node tools/round151-check.js');
  const pins = [
    'function workflowIssues(',
    'function parseGitStatusV2(',
    'function exploreThreshold(',
    'SECURITY_POLICY_MD',
    'Create the security policy',
    'is not hardened',
  ];
  for (const pin of pins) assert.ok(built.includes(pin), pin + ' is in the built bundle');
});

test('the real repo passes every agent check including the new checks', () => {
  const env = agent.nodeEnv({ root });
  const count = Number((/npm test\s+#\s+(\d+) tests, no dependencies/.exec(readme) || [])[1] || 0);
  assert.ok(count > 1150, 'README.md shows the real test count');
  const obs = env.observe({ runTests: false, ci: false, tests: { total: count, passed: count, failed: 0, skipped: 0, command: agent.TEST_COMMAND } });
  assert.equal(obs.version, '1.98.0');
  assert.ok(Array.isArray(obs.checks) && obs.checks.length >= 20);
  const failed = obs.checks.filter((check) => !check.ok);
  assert.deepEqual(failed, [], 'all repo checks pass: ' + JSON.stringify(failed));
  for (const name of ['security_policy', 'round_note', 'memory_consistent', 'ci_workflow']) {
    assert.ok(obs.checks.some((check) => check.name === name), name + ' is observed');
  }
  assert.match(obs.tests_signature, /^[0-9a-f]{64}$/);
  const observation = JSON.parse(fs.readFileSync(path.join(root, '.agent', 'observation.json'), 'utf8'));
  assert.equal(observation.version, '1.98.0');
  assert.equal(observation.tests_signature, obs.tests_signature);
  assert.equal(observation.checks.find((check) => check.name === 'observation_current').ok, true);
  assert.equal(observation.checks.find((check) => check.name === 'security_policy').ok, true);
  const memory = JSON.parse(fs.readFileSync(path.join(root, '.agent', 'memory.json'), 'utf8'));
  assert.equal(agent.memoryValid(memory).ok, true);
  assert.equal(agent.memoryConsistency(memory).ok, true);
  assert.ok(memory.history.length >= 1);
  const status = agent.status({ env });
  assert.match(status.report_line, /^agent: .+ · hit rate \d+% \(\d+\/\d+\) · \d+ blocked$/);
  assert.equal(status.recent.window, 10);
  for (const kind of Object.keys(status.per_kind)) {
    assert.ok('recent' in status.per_kind[kind], kind + ' has a recent window');
    assert.ok('contexts' in status.per_kind[kind]);
    for (const ctx of Object.keys(status.per_kind[kind].contexts)) {
      assert.ok('recent' in status.per_kind[kind].contexts[ctx], kind + '/' + ctx + ' has a recent window');
    }
  }
  for (const item of status.blocked) {
    assert.equal(typeof item.last_detail, 'string');
    assert.equal(typeof item.last_failed_at, 'string');
  }
});
