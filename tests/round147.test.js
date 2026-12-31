'use strict';

// Round 147: repo agent. It proves the shared contract, the learning rules,
// the blocked rule, memory persistence, dry-run, every action, the browser
// environment, the CLI commands and the docs and bundle pins.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const agent = require('../src/agent.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');
const meta = fs.readFileSync(path.join(root, 'discord-spammer.meta.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const verify = fs.readFileSync(path.join(root, 'docs', 'VERIFY.md'), 'utf8');

const FAKE_TESTS = { total: 1113, passed: 1113, failed: 0, skipped: 0, command: 'node --test tests/*.test.js' };

function makeObservation(overrides) {
  const checks = [
    { name: 'version_sync', ok: true, detail: 'ok' },
    { name: 'bundle_current', ok: true, detail: 'ok' },
    { name: 'checksums', ok: true, detail: 'ok' },
    { name: 'docs_index', ok: true, detail: 'ok' },
    { name: 'readme_agent', ok: true, detail: 'ok' },
    { name: 'readme_test_count', ok: true, detail: 'ok' },
    { name: 'english', ok: true, detail: 'ok' },
    { name: 'docs_version', ok: true, detail: 'ok' },
    { name: 'memory_valid', ok: true, detail: 'ok' },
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
    errors: [],
    deps: { total: 0, missing: 0, outdated: 0, pinned: 0 },
    timestamp: '2026-12-29T20:00:00.000Z',
  };
}

function copyRepo() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-agent-'));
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

function setLockVersion(tmp, version) {
  const file = path.join(tmp, 'package-lock.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  data.version = version;
  if (data.packages && data.packages['']) data.packages[''].version = version;
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

// --- Contract and pure helpers ---------------------------------------------

test('the agent exposes the shared contract and pure helpers', () => {
  for (const name of ['observe', 'decide', 'act', 'learn', 'run_cycle', 'status']) {
    assert.equal(typeof agent[name], 'function', name + ' is a function');
  }
  assert.equal(agent.MEMORY_VERSION, 1);
  assert.equal(agent.HISTORY_MAX, 200);
  assert.equal(agent.BLOCKED_AFTER, 2);
  assert.equal(agent.MEMORY_FILE, '.agent/memory.json');
  assert.equal(agent.OBSERVATION_FILE, '.agent/observation.json');
  assert.deepEqual(agent.makeMemory(), { version: 1, stats: {}, blocked: [], history: [] });
  assert.equal(agent.rate(agent.makeMemory(), 'any_kind'), 0.5);
  assert.equal(agent.hitRate(agent.makeMemory()), 0);
  assert.equal(agent.reportLine('nothing to do', agent.makeMemory()), 'agent: nothing to do · hit rate 0% (0/0) · 0 blocked');
  const memory = {
    version: 1,
    stats: { fix_docs_index: { wins: 1, losses: 1, tries: 2, last: '2026-12-29T20:00:00Z' } },
    blocked: [{ kind: 'rebuild_bundle', context: 'bundle', failures: 2, since: '2026-12-29T20:00:00Z' }],
    history: [{ ts: '2026-12-29T20:00:00Z', kind: 'fix_docs_index', context: 'readme', score: 0.45, ok: true, detail: 'Done.' }],
  };
  assert.equal(agent.reportLine('Fix the README docs list', memory), 'agent: Fix the README docs list · hit rate 50% (1/2) · 1 blocked');
  assert.equal(agent.hitRate(memory), 0.5);
  assert.equal(agent.isBlocked(memory, 'rebuild_bundle', 'bundle'), true);
  assert.equal(agent.isBlocked(memory, 'rebuild_bundle', 'other'), false);
  const summary = agent.summary(memory);
  assert.equal(summary.hit_rate, 0.5);
  assert.equal(summary.per_kind.fix_docs_index.rate, 0.5);
  assert.equal(summary.blocked.length, 1);
  assert.equal(summary.last.kind, 'fix_docs_index');
  assert.equal(summary.report_line, 'agent: Fix the README docs list · hit rate 50% (1/2) · 1 blocked');
});

test('decide emits ranked candidates with base scores at the 0.5 prior', () => {
  const obs = makeObservation({ failing: ['docs_index', 'readme_agent'] });
  const candidates = agent.decide(obs, { memory: agent.makeMemory() });
  assert.deepEqual(candidates.map((c) => c.kind), ['fix_docs_index', 'fix_readme_agent_section', 'save_observation']);
  for (const candidate of candidates) {
    for (const key of ['id', 'kind', 'context', 'title', 'reason', 'base', 'score', 'expected']) {
      assert.ok(key in candidate, key + ' is in the candidate');
    }
    assert.equal(candidate.score, candidate.base * (0.25 + 0.75 * 0.5));
  }
  assert.equal(candidates[0].context, 'readme');
  assert.equal(candidates[0].base, 0.72);
  assert.equal(candidates[2].kind, 'save_observation');
  assert.equal(candidates[2].base, 0.3);
  assert.ok(candidates[0].score > candidates[1].score);
});

test('successes raise the rate, the score and can change the chosen action', () => {
  const env = agent.memoryEnv(null);
  const obs = makeObservation({ failing: ['docs_index', 'readme_agent'] });
  const before = agent.decide(obs, { memory: agent.makeMemory() });
  assert.equal(before[0].kind, 'fix_docs_index');
  const startScore = before[1].score;
  let memory = agent.makeMemory();
  const candidate = before[1];
  for (let i = 0; i < 5; i += 1) {
    const out = agent.learn(candidate, { ok: true, detail: 'Added the section.' }, { env, memory, now: '2026-12-29T20:0' + i + ':00Z' });
    memory = env.loadMemory();
    assert.equal(out.persisted, true);
  }
  assert.equal(agent.rate(memory, 'fix_readme_agent_section'), 6 / 7);
  const after = agent.decide(obs, { memory });
  assert.equal(after[0].kind, 'fix_readme_agent_section');
  assert.ok(after[0].score > startScore, 'the learned action score rose');
  assert.ok(after[0].score > after[1].score, 'the learned action now wins');
  assert.equal(after[1].kind, 'fix_docs_index');
});

test('two failures of the same kind and context block the action and run_cycle skips it', () => {
  let calls = 0;
  const env = agent.memoryEnv(null, {
    observation: makeObservation({ failing: ['docs_index'] }),
    act: (candidate) => {
      if (candidate.kind === 'fix_docs_index') calls += 1;
      return { ok: false, changed: false, detail: 'disk full' };
    },
  });
  const first = agent.run_cycle({ env, now: '2026-12-29T20:01:00Z' });
  assert.equal(first.chosen.kind, 'fix_docs_index');
  assert.equal(first.result.ok, false);
  assert.equal(first.memory.blocked.length, 0);
  const second = agent.run_cycle({ env, now: '2026-12-29T20:02:00Z' });
  assert.equal(second.chosen.kind, 'fix_docs_index');
  assert.equal(second.memory.blocked.length, 1);
  assert.equal(second.memory.blocked[0].kind, 'fix_docs_index');
  assert.equal(second.memory.blocked[0].context, 'readme');
  assert.equal(second.memory.blocked[0].failures, 2);
  assert.equal(second.report_line, 'agent: Fix the README docs list · hit rate 0% (0/2) · 1 blocked');
  const third = agent.run_cycle({ env, now: '2026-12-29T20:03:00Z' });
  assert.notEqual(third.chosen.kind, 'fix_docs_index', 'the blocked action is left alone');
  assert.equal(third.chosen.kind, 'save_observation');
  assert.ok(third.candidates.some((c) => c.kind === 'fix_docs_index'), 'the blocked action is still listed');
  assert.equal(calls, 2, 'the blocked action did not run a third time');
  assert.equal(third.memory.blocked.length, 1);
});

test('a success clears a block and history keeps the newest 200 entries', () => {
  const env = agent.memoryEnv(null);
  let memory = agent.makeMemory();
  const candidate = { kind: 'fix_docs_index', context: 'readme', score: 0.45 };
  for (let i = 0; i < 2; i += 1) {
    agent.learn(candidate, { ok: false, detail: 'no write' }, { env, memory, persist: true });
    memory = env.loadMemory();
  }
  assert.equal(agent.isBlocked(memory, 'fix_docs_index', 'readme'), true);
  const cleared = agent.learn(candidate, { ok: true, detail: 'Fixed.' }, { env, memory, persist: true });
  memory = env.loadMemory();
  assert.equal(cleared.blocked.length, 0);
  assert.equal(agent.isBlocked(memory, 'fix_docs_index', 'readme'), false);
  for (let i = 0; i < 205; i += 1) {
    memory = agent.applyLearn(memory, candidate, { ok: true, detail: 'n' + i }, '2026-12-29T20:10:' + String(i % 60).padStart(2, '0') + 'Z');
  }
  assert.equal(memory.history.length, 200);
  assert.equal(agent.memoryValid(memory).ok, true);
  assert.equal(memory.history[0].detail, 'n5');
  assert.equal(memory.history[199].detail, 'n204');
});

test('dry-run does not write files and does not change memory', () => {
  const env = agent.memoryEnv(null, {
    observation: makeObservation({ failing: ['docs_index'] }),
    act: () => { throw new Error('dry run must not act'); },
  });
  const before = env.memory;
  const report = agent.run_cycle({ env, dryRun: true, now: '2026-12-29T20:20:00Z' });
  assert.equal(report.dry_run, true);
  assert.equal(report.result, null);
  assert.equal(report.chosen.kind, 'fix_docs_index');
  assert.equal(report.memory.tries, 0);
  assert.equal(report.report_line, 'agent: Fix the README docs list · hit rate 0% (0/0) · 0 blocked');
  assert.equal(env.saved, 0);
  assert.deepEqual(env.memory, before);

  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    setLockVersion(tmp, '1.0.0');
    const file = path.join(tmp, 'package-lock.json');
    const lockBefore = fs.readFileSync(file, 'utf8');
    const node = agent.nodeEnv({ root: tmp });
    const dry = agent.run_cycle({ env: node, dryRun: true, tests: FAKE_TESTS, now: '2026-12-29T20:21:00Z' });
    assert.equal(dry.chosen.kind, 'sync_versions');
    assert.equal(dry.result, null);
    assert.equal(fs.readFileSync(file, 'utf8'), lockBefore);
    assert.equal(fs.existsSync(path.join(tmp, '.agent')), false, 'dry-run wrote nothing');
    const actDry = agent.act(dry.chosen, { env: node, dryRun: true, observation: dry.observation });
    assert.equal(actDry.ok, true);
    assert.equal(actDry.changed, true);
    assert.equal(fs.readFileSync(file, 'utf8'), lockBefore, 'act dry-run wrote nothing');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// --- Real cycle and actions on a repo copy ---------------------------------

test('real run cycle works on the repo checks and writes .agent/memory.json', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    setLockVersion(tmp, '1.0.0');
    const env = agent.nodeEnv({ root: tmp });
    const first = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-29T20:30:00Z' });
    assert.equal(first.chosen.kind, 'sync_versions');
    assert.equal(first.result.ok, true);
    assert.equal(first.result.changed, true);
    assert.equal(first.report_line, 'agent: Sync the version files · hit rate 100% (1/1) · 0 blocked');
    const lockAfter = JSON.parse(fs.readFileSync(path.join(tmp, 'package-lock.json'), 'utf8'));
    assert.equal(lockAfter.version, pkg.version);
    assert.equal(lockAfter.packages[''].version, pkg.version);
    const memoryFile = path.join(tmp, '.agent', 'memory.json');
    assert.ok(fs.existsSync(memoryFile), '.agent/memory.json was written');
    const saved = JSON.parse(fs.readFileSync(memoryFile, 'utf8'));
    assert.equal(agent.memoryValid(saved).ok, true);
    assert.equal(saved.stats.sync_versions.wins, 1);
    assert.equal(saved.stats.sync_versions.tries, 1);
    assert.equal(saved.history.length, 1);
    assert.equal(saved.history[0].kind, 'sync_versions');
    assert.equal(saved.history[0].ok, true);

    const second = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-29T20:31:00Z' });
    assert.equal(second.chosen.kind, 'save_observation');
    assert.equal(second.result.ok, true);
    assert.equal(second.result.changed, true);
    assert.equal(second.report_line, 'agent: Save the latest observation snapshot · hit rate 100% (2/2) · 0 blocked');
    const observationFile = path.join(tmp, '.agent', 'observation.json');
    assert.ok(fs.existsSync(observationFile));
    const observation = JSON.parse(fs.readFileSync(observationFile, 'utf8'));
    assert.equal(observation.version, pkg.version);
    assert.ok(Array.isArray(observation.checks));
    assert.equal(observation.checks.find((c) => c.name === 'bundle_current').ok, true);
    assert.equal(observation.checks.find((c) => c.name === 'checksums').ok, true);
    assert.equal(observation.checks.find((c) => c.name === 'docs_index').ok, true);
    assert.equal(observation.checks.find((c) => c.name === 'english').ok, true);

    const third = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-29T20:32:00Z' });
    assert.equal(third.chosen.kind, 'save_observation');
    assert.equal(third.result.ok, true);
    assert.equal(third.result.changed, false, 'the observation snapshot is idempotent');
    assert.equal(third.report_line, 'agent: Save the latest observation snapshot · hit rate 100% (3/3) · 0 blocked');
    const status = agent.status({ env });
    assert.equal(status.hit_rate, 1);
    assert.equal(status.per_kind.save_observation.wins, 2);
    assert.equal(status.last.kind, 'save_observation');
    assert.equal(status.report_line, 'agent: Save the latest observation snapshot · hit rate 100% (3/3) · 0 blocked');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('sync_versions fixes package-lock.json and src/ui.js', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    setLockVersion(tmp, '1.0.0');
    const uiFile = path.join(tmp, 'src', 'ui.js');
    fs.writeFileSync(uiFile, fs.readFileSync(uiFile, 'utf8').replace("const VERSION = '1.98.0';", "const VERSION = '1.0.0';") + '\n// round 147 temp change\n', 'utf8');
    const env = agent.nodeEnv({ root: tmp });
    const before = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(before.checks.find((c) => c.name === 'version_sync').ok, false);
    const result = agent.act({ kind: 'sync_versions', context: 'versions' }, { env });
    assert.deepEqual(result, { ok: true, changed: true, detail: 'Synced src/ui.js and package-lock.json to ' + pkg.version + '.' });
    const after = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(after.checks.find((c) => c.name === 'version_sync').ok, true);
    assert.equal(after.checks.find((c) => c.name === 'bundle_current').ok, false, 'the old bundle is stale after ui.js changed');
    const again = agent.act({ kind: 'sync_versions', context: 'versions' }, { env });
    assert.equal(again.ok, true);
    assert.equal(again.changed, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('rebuild_bundle and refresh_checksums fix a stale build and bad sums', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const env = agent.nodeEnv({ root: tmp });
    const uiFile = path.join(tmp, 'src', 'ui.js');
    fs.appendFileSync(uiFile, '\n// round 147 temp change\n', 'utf8');
    const stale = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(stale.checks.find((c) => c.name === 'bundle_current').ok, false);
    const rebuilt = agent.act({ kind: 'rebuild_bundle', context: 'bundle' }, { env });
    assert.equal(rebuilt.ok, true);
    assert.equal(rebuilt.changed, true);
    const fresh = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(fresh.checks.find((c) => c.name === 'bundle_current').ok, true);
    assert.equal(fresh.checks.find((c) => c.name === 'checksums').ok, true);
    const rebuiltAgain = agent.act({ kind: 'rebuild_bundle', context: 'bundle' }, { env });
    assert.equal(rebuiltAgain.ok, true);
    assert.equal(rebuiltAgain.changed, false);
    fs.writeFileSync(path.join(tmp, 'SHA256SUMS.txt'), 'bad  discord-spammer.user.js\n', 'utf8');
    const bad = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(bad.checks.find((c) => c.name === 'checksums').ok, false);
    const refreshed = agent.act({ kind: 'refresh_checksums', context: 'checksums' }, { env });
    assert.equal(refreshed.ok, true);
    assert.equal(refreshed.changed, true);
    const fixed = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(fixed.checks.find((c) => c.name === 'checksums').ok, true);
    const refreshedAgain = agent.act({ kind: 'refresh_checksums', context: 'checksums' }, { env });
    assert.equal(refreshedAgain.ok, true);
    assert.equal(refreshedAgain.changed, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('fix_docs_index adds missing round and research docs in order', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const file = path.join(tmp, 'README.md');
    const full = fs.readFileSync(file, 'utf8');
    const cut = full.split('\n').filter((line) => !line.startsWith('- `docs/ROUND146.md`:') && !line.startsWith('- `docs/research/round-1.98.0.md`:')).join('\n');
    fs.writeFileSync(file, cut, 'utf8');
    const env = agent.nodeEnv({ root: tmp });
    const before = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    const check = before.checks.find((c) => c.name === 'docs_index');
    assert.equal(check.ok, false);
    assert.ok(check.detail.includes('docs/ROUND146.md'));
    const result = agent.act({ kind: 'fix_docs_index', context: 'readme' }, { env });
    assert.equal(result.ok, true);
    assert.equal(result.changed, true);
    assert.equal(result.detail, 'Added 2 docs to the README list.');
    const fixed = fs.readFileSync(file, 'utf8');
    assert.ok(fixed.includes('- `docs/ROUND146.md`: sources and decisions for create group DM, user connections, add member, delete server and random range.'));
    assert.ok(fixed.includes('- `docs/research/round-1.98.0.md`: sources and notes behind 1.98.0.'));
    const lines = fixed.split('\n');
    assert.ok(lines.indexOf('- `docs/ROUND145.md`: sources and decisions for card collapsibles, overflow menus, thumbnails, group DM recipients and shuffle queue.') < lines.indexOf('- `docs/ROUND146.md`: sources and decisions for create group DM, user connections, add member, delete server and random range.'));
    assert.ok(lines.indexOf('- `docs/ROUND146.md`: sources and decisions for create group DM, user connections, add member, delete server and random range.') < lines.indexOf('- `docs/ROUND147.md`: sources and decisions for the repo agent.'));
    const again = agent.act({ kind: 'fix_docs_index', context: 'readme' }, { env });
    assert.equal(again.ok, true);
    assert.equal(again.changed, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('fix_readme_agent_section and sync_readme_test_count update the README', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const file = path.join(tmp, 'README.md');
    let text = fs.readFileSync(file, 'utf8');
    const start = text.indexOf('## Repo agent');
    const end = text.indexOf('## Development');
    assert.ok(start !== -1 && end > start);
    text = text.slice(0, start) + text.slice(end);
    text = text.replace(/(npm test\s+#\s+)(\d+)( tests, no dependencies)/, (whole, pre, oldCount, post) => pre + '1' + post);
    fs.writeFileSync(file, text, 'utf8');
    const env = agent.nodeEnv({ root: tmp });
    const obs = env.observe({ tests: { total: 1234, passed: 1234, failed: 0, skipped: 0, command: 'node --test tests/*.test.js' }, ci: false, runTests: false });
    assert.equal(obs.checks.find((c) => c.name === 'readme_agent').ok, false);
    assert.equal(obs.checks.find((c) => c.name === 'readme_test_count').ok, false);
    const added = agent.act({ kind: 'fix_readme_agent_section', context: 'readme' }, { env });
    assert.equal(added.ok, true);
    assert.equal(added.changed, true);
    const section = fs.readFileSync(file, 'utf8');
    assert.ok(section.includes('## Repo agent'));
    assert.ok(section.includes('node tools/agent-cli.mjs run'));
    assert.ok(section.includes('.agent/memory.json'));
    assert.ok(section.includes('hit rate'));
    assert.equal(agent.act({ kind: 'fix_readme_agent_section', context: 'readme' }, { env }).changed, false);
    const synced = agent.act({ kind: 'sync_readme_test_count', context: 'readme' }, { env, observation: obs });
    assert.equal(synced.ok, true);
    assert.equal(synced.changed, true);
    assert.equal(synced.detail, 'Updated the README test count to 1234.');
    assert.match(fs.readFileSync(file, 'utf8'), /npm test\s+#\s+1234 tests, no dependencies/);
    const obs2 = env.observe({ tests: { total: 1234, passed: 1234, failed: 0, skipped: 0, command: 'node --test tests/*.test.js' }, ci: false, runTests: false });
    assert.equal(obs2.checks.find((c) => c.name === 'readme_agent').ok, true);
    assert.equal(obs2.checks.find((c) => c.name === 'readme_test_count').ok, true);
    const again = agent.act({ kind: 'sync_readme_test_count', context: 'readme' }, { env, observation: obs2 });
    assert.equal(again.ok, true);
    assert.equal(again.changed, false);
    const noResult = agent.act({ kind: 'sync_readme_test_count', context: 'readme' }, { env, observation: { tests: { total: 0 } } });
    assert.equal(noResult.ok, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('repair_memory normalizes bad memory and the English check catches Spanish copy', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const env = agent.nodeEnv({ root: tmp });
    fs.mkdirSync(path.join(tmp, '.agent'), { recursive: true });
    const history = Array.from({ length: 250 }, (_, i) => ({ ts: '2026-12-29T20:00:00Z', kind: 'save_observation', context: 'observation', score: 0.2, ok: true, detail: 'n' + i }));
    fs.writeFileSync(path.join(tmp, '.agent', 'memory.json'), JSON.stringify({ version: 1, stats: {}, blocked: [], history }), 'utf8');
    const bad = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(bad.checks.find((c) => c.name === 'memory_valid').ok, false);
    const repaired = agent.act({ kind: 'repair_memory', context: 'memory' }, { env });
    assert.equal(repaired.ok, true);
    assert.equal(repaired.changed, true);
    const saved = JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'memory.json'), 'utf8'));
    assert.equal(saved.history.length, 200);
    assert.equal(agent.memoryValid(saved).ok, true);
    assert.equal(agent.act({ kind: 'repair_memory', context: 'memory' }, { env }).changed, false);
    fs.writeFileSync(path.join(tmp, '.agent', 'memory.json'), '{broken', 'utf8');
    const broken = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(broken.checks.find((c) => c.name === 'memory_valid').ok, false);
    assert.equal(agent.act({ kind: 'repair_memory', context: 'memory' }, { env }).ok, true);
    assert.equal(agent.memoryValid(JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'memory.json'), 'utf8'))).ok, true);

    const readmeFile = path.join(tmp, 'README.md');
    const original = fs.readFileSync(readmeFile, 'utf8');
    fs.writeFileSync(readmeFile, original + '\n\nesto es una prueba\n', 'utf8');
    const spanish = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    const english = spanish.checks.find((c) => c.name === 'english');
    assert.equal(english.ok, false);
    assert.ok(english.detail.includes('README.md'));
    fs.writeFileSync(readmeFile, original, 'utf8');
    const clean = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(clean.checks.find((c) => c.name === 'english').ok, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('memory persists across runs and status reads it back', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const envA = agent.nodeEnv({ root: tmp });
    const candidate = { kind: 'fix_docs_index', context: 'readme', score: 0.45 };
    agent.learn(candidate, { ok: true, detail: 'Added docs.' }, { env: envA, memory: agent.makeMemory(), now: '2026-12-29T20:40:00Z' });
    const envB = agent.nodeEnv({ root: tmp });
    const status = agent.status({ env: envB });
    assert.equal(status.per_kind.fix_docs_index.wins, 1);
    assert.equal(status.per_kind.fix_docs_index.tries, 1);
    assert.equal(status.last.kind, 'fix_docs_index');
    assert.equal(status.last.ok, true);
    assert.equal(status.hit_rate, 1);
    assert.equal(status.report_line, 'agent: Fix the README docs list · hit rate 100% (1/1) · 0 blocked');
    assert.deepEqual(fs.readdirSync(path.join(tmp, '.agent')).filter((name) => name.includes('.tmp-')), [], 'no temp files left');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// --- Browser environment ----------------------------------------------------

function fakeBrowser() {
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
  return { storage, doc };
}

test('the browser environment runs the same loop with localStorage memory', () => {
  const fake = fakeBrowser();
  const env = agent.browserEnv({ version: '1.98.0', storage: fake.storage, document: fake.doc });
  const first = agent.run_cycle({ env, version: '1.98.0', now: '2026-12-29T20:50:00Z' });
  assert.equal(first.observation.version, '1.98.0');
  assert.equal(first.chosen.kind, 'save_observation');
  assert.equal(first.result.ok, true);
  assert.equal(first.report_line, 'agent: Save the latest observation snapshot · hit rate 100% (1/1) · 0 blocked');
  assert.ok(fake.storage.getItem('ds.agent.v1'));
  assert.ok(fake.storage.getItem('ds.agent.obs.v1'));
  assert.equal(agent.memoryValid(JSON.parse(fake.storage.getItem('ds.agent.v1'))).ok, true);
  const status = agent.status({ env });
  assert.equal(status.last.kind, 'save_observation');
  assert.equal(status.hit_rate, 1);
  const second = agent.run_cycle({ env, version: '1.98.0', now: '2026-12-29T20:51:00Z' });
  assert.equal(second.result.changed, false, 'the browser observation is idempotent');
  assert.equal(second.report_line, 'agent: Save the latest observation snapshot · hit rate 100% (2/2) · 0 blocked');

  fake.storage.setItem('ds.agent.v1', '{broken');
  const repair = agent.run_cycle({ env, version: '1.98.0', now: '2026-12-29T20:52:00Z' });
  assert.equal(repair.chosen.kind, 'repair_memory');
  assert.equal(repair.result.ok, true);
  assert.equal(repair.report_line, 'agent: Repair the agent memory · hit rate 100% (1/1) · 0 blocked');
  assert.equal(agent.memoryValid(JSON.parse(fake.storage.getItem('ds.agent.v1'))).ok, true);
  const after = agent.run_cycle({ env, version: '1.98.0', now: '2026-12-29T20:53:00Z' });
  assert.equal(after.chosen.kind, 'save_observation');
  assert.equal(after.report_line, 'agent: Save the latest observation snapshot · hit rate 100% (2/2) · 0 blocked');

  const savedMemory = fake.storage.getItem('ds.agent.v1');
  const dry = agent.run_cycle({ env, version: '1.98.0', dryRun: true });
  assert.equal(dry.result, null);
  assert.equal(fake.storage.getItem('ds.agent.v1'), savedMemory);
});

// --- CLI --------------------------------------------------------------------

test('the CLI runs one cycle, shows status and resets memory on a repo copy', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    setLockVersion(tmp, '1.0.0');
    const env = { ...process.env, DS_AGENT_ROOT: tmp, DS_AGENT_CI: '0' };
    const cli = path.join(tmp, 'tools', 'agent-cli.mjs');
    const run = spawnSync(process.execPath, [cli, 'run', '--json'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 60000 });
    assert.equal(run.status, 0, run.stderr);
    const report = JSON.parse(run.stdout);
    assert.equal(report.chosen.kind, 'sync_versions');
    assert.equal(report.result.ok, true);
    assert.equal(report.report_line, 'agent: Sync the version files · hit rate 100% (1/1) · 0 blocked');
    assert.ok(fs.existsSync(path.join(tmp, '.agent', 'memory.json')));
    const statusRun = spawnSync(process.execPath, [cli, 'status', '--json'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 30000 });
    assert.equal(statusRun.status, 0, statusRun.stderr);
    const status = JSON.parse(statusRun.stdout);
    assert.equal(status.hit_rate, 1);
    assert.equal(status.per_kind.sync_versions.wins, 1);
    assert.equal(status.report_line, 'agent: Sync the version files · hit rate 100% (1/1) · 0 blocked');
    const textStatus = spawnSync(process.execPath, [cli, 'status'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 30000 });
    assert.equal(textStatus.status, 0, textStatus.stderr);
    assert.ok(textStatus.stdout.includes('agent: Sync the version files · hit rate 100% (1/1) · 0 blocked'));
    assert.ok(textStatus.stdout.includes('sync_versions: 1 wins / 0 losses (67%)'));
    assert.ok(textStatus.stdout.includes('blocked: none'));
    const dry = spawnSync(process.execPath, [cli, 'run', '--dry-run', '--json'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 30000 });
    assert.equal(dry.status, 0, dry.stderr);
    const dryReport = JSON.parse(dry.stdout);
    assert.equal(dryReport.dry_run, true);
    assert.equal(dryReport.result, null);
    assert.equal(dryReport.chosen.kind, 'save_observation');
    const reset = spawnSync(process.execPath, [cli, 'reset-memory'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 30000 });
    assert.equal(reset.status, 0, reset.stderr);
    assert.ok(reset.stdout.includes('archived memory to .agent/memory.archive-'));
    const archives = fs.readdirSync(path.join(tmp, '.agent')).filter((name) => /^memory\.archive-.*\.json$/.test(name));
    assert.equal(archives.length, 1);
    const fresh = JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'memory.json'), 'utf8'));
    assert.deepEqual(fresh, agent.makeMemory());
    const resetAgain = spawnSync(process.execPath, [cli, 'reset-memory'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 30000 });
    assert.equal(resetAgain.status, 0, resetAgain.stderr);
    assert.equal(fs.readdirSync(path.join(tmp, '.agent')).filter((name) => /^memory\.archive-.*\.json$/.test(name)).length, 2);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('the real CLI status and dry-run report the shared line', () => {
  const statusRun = spawnSync(process.execPath, [path.join(root, 'tools', 'agent-cli.mjs'), 'status', '--json'], { cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30000 });
  assert.equal(statusRun.status, 0, statusRun.stderr);
  const status = JSON.parse(statusRun.stdout);
  assert.match(status.report_line, /^agent: .+ · hit rate \d+% \(\d+\/\d+\) · \d+ blocked$/);
  assert.ok('hit_rate' in status);
  assert.ok('per_kind' in status);
  assert.ok(Array.isArray(status.blocked));
  const dry = spawnSync(process.execPath, [path.join(root, 'tools', 'agent-cli.mjs'), 'run', '--dry-run', '--json'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 60000,
    env: { ...process.env, DS_AGENT_CI: '0' },
  });
  assert.equal(dry.status, 0, dry.stderr);
  const report = JSON.parse(dry.stdout);
  assert.equal(report.dry_run, true);
  assert.equal(report.result, null);
  assert.match(report.report_line, /^agent: .+ · hit rate \d+% \(\d+\/\d+\) · \d+ blocked$/);
  assert.ok(report.candidates.length >= 1);
  assert.equal(typeof report.observation.version, 'string');
});

// --- Repo health, docs, bundle and panel wiring ----------------------------

test('the real repo passes every agent check', () => {
  const env = agent.nodeEnv({ root });
  const count = Number((/npm test\s+#\s+(\d+) tests, no dependencies/.exec(readme) || [])[1] || 0);
  assert.ok(count > 1000, 'README.md shows the real test count');
  const obs = env.observe({ runTests: false, ci: false, tests: { total: count, passed: count, failed: 0, skipped: 0, command: agent.TEST_COMMAND } });
  assert.equal(obs.version, '1.98.0');
  assert.ok(Array.isArray(obs.checks) && obs.checks.length >= 11);
  const failed = obs.checks.filter((check) => !check.ok);
  assert.deepEqual(failed, [], 'all repo checks pass: ' + JSON.stringify(failed));
  for (const name of ['version_sync', 'bundle_current', 'checksums', 'docs_index', 'readme_agent', 'readme_test_count', 'english', 'docs_version', 'memory_valid', 'unit_tests', 'ci_workflow']) {
    assert.ok(obs.checks.some((check) => check.name === name), name + ' is observed');
  }
  assert.equal(obs.ci.workflow, true);
  assert.ok(obs.ci.workflowFiles.includes('.github/workflows/check.yml'));
  assert.equal(typeof obs.deps.missing, 'number');
  assert.ok(Array.isArray(obs.errors));
  assert.match(obs.timestamp, /^\d{4}-\d{2}-\d{2}T/);
});

test('the repo memory and observation files keep the schema', () => {
  const memory = JSON.parse(fs.readFileSync(path.join(root, '.agent', 'memory.json'), 'utf8'));
  assert.equal(agent.memoryValid(memory).ok, true);
  assert.ok(memory.history.length >= 1);
  assert.ok(memory.history.some((entry) => entry.ok === true));
  assert.ok(Object.keys(memory.stats).length >= 1);
  const observation = JSON.parse(fs.readFileSync(path.join(root, '.agent', 'observation.json'), 'utf8'));
  assert.equal(observation.version, '1.98.0');
  assert.ok(Array.isArray(observation.checks));
  assert.equal(typeof observation.tests.total, 'number');
  assert.equal(typeof observation.tests.passed, 'number');
  assert.equal(typeof observation.tests.failed, 'number');
  assert.equal(typeof observation.tests.skipped, 'number');
  assert.equal(typeof observation.tests.command, 'string');
  assert.equal(typeof observation.ci, 'object');
  assert.ok(Array.isArray(observation.errors));
  assert.equal(typeof observation.deps, 'object');
  assert.match(observation.timestamp, /^\d{4}-\d{2}-\d{2}T/);
});

test('the docs, package, lockfile and built bundle agree on 1.98.0', () => {
  assert.equal(pkg.version, '1.98.0');
  assert.equal(lock.version, '1.98.0');
  assert.equal(lock.packages[''].version, '1.98.0');
  assert.match(built, /\/\/ @version\s+1\.98\.0\b/);
  assert.match(meta, /\/\/ @version\s+1\.98\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.98.0';"));
  assert.match(changelog, /^## 1\.98\.0 /m);
  assert.ok(changelog.includes('Repo agent'));
  assert.ok(changelog.includes('.agent/memory.json'));
  assert.ok(readme.includes('1.98.0'));
  assert.ok(readme.includes('## Repo agent'));
  assert.ok(readme.includes('node tools/agent-cli.mjs run'));
  assert.ok(readme.includes('node tools/agent-cli.mjs run --dry-run'));
  assert.ok(readme.includes('node tools/agent-cli.mjs status'));
  assert.ok(readme.includes('node tools/agent-cli.mjs reset-memory'));
  assert.ok(readme.includes('.agent/memory.json'));
  assert.ok(readme.includes('agent: <last decision> · hit rate NN% (wins/tries) · N blocked'));
  assert.ok(readme.includes('`agent: Fix the README docs list · hit rate 75% (3/4) · 0 blocked`'));
  assert.ok(readme.includes('docs/ROUND147.md'));
  assert.ok(readme.includes('docs/research/round-1.98.0.md'));
  assert.ok(verify.includes('## 101. Repo agent (1.89.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND147.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.98.0.md')));
  assert.equal(pkg.scripts['test:round147'], 'node tools/round147-check.js');
  assert.equal(pkg.scripts.agent, 'node tools/agent-cli.mjs run');
  assert.equal(pkg.scripts['agent:status'], 'node tools/agent-cli.mjs status');
  assert.ok(fs.existsSync(path.join(root, 'tools', 'agent-cli.mjs')));
  const checks = [
    'root.DS_AGENT = api',
    'function observe(',
    'function decide(',
    'function act(',
    'function learn(',
    'function run_cycle(',
    'function status(',
    'function reportLine(',
    'function browserEnv(',
    'function nodeEnv(',
    'function memoryEnv(',
    'Save the latest observation snapshot',
    'Fix the README docs list',
    'Sync the version files',
    'Repair the agent memory',
    'Rebuild the userscript bundle',
    'Refresh the SHA-256 checksums',
    'Add the Repo agent section to the README',
    'Sync the README test count',
  ];
  for (const pin of checks) assert.ok(built.includes(pin), pin + ' is in the built bundle');
});

test('the panel wires the agent strip and the paper theme style', () => {
  const pins = [
    "const AGENT = globalThis.DS_AGENT;",
    'function paintAgent(',
    'function runAgent(',
    'function startAgent(',
    'AGENT.run_cycle({ version: VERSION })',
    "shell.querySelector('[data-act=\"agent\"]')",
    'startAgent();',
  ];
  for (const pin of pins) assert.ok(ui.includes(pin), pin + ' is in src/ui.js');
  const shellPins = [
    'class="agent-strip" id="agentStrip"',
    'id="agentLine"',
    'data-act="agent" id="agentRun"',
    'REPO AGENT',
    '.shell[data-theme="paper"] .agent-strip',
    '.shell[data-theme="paper"] .agent-head button',
    'agent: waiting for the first run · hit rate 0% (0/0) · 0 blocked',
  ];
  for (const pin of shellPins) assert.ok(shell.includes(pin), pin + ' is in src/ui-shell.js');
  const builtPins = ['class="agent-strip" id="agentStrip"', 'id="agentLine"', 'data-act="agent"', 'REPO AGENT', 'DS_AGENT'];
  for (const pin of builtPins) assert.ok(built.includes(pin), pin + ' is in the built bundle');
});
