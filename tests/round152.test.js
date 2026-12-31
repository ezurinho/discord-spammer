'use strict';

// Round 152: calmer repo agent. It proves the changelog entry check and
// action, the research note version rule, the win streak and candidate
// fields, the CLI output, the real cycle, the browser line and the repo health.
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
    { name: 'changelog_entry', ok: true, detail: 'ok' },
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
    git: { head: '', branch: '', dirty: false, dirty_files: 0, ahead: 0, behind: 0, detail: 'No git checkout.' },
    errors: [],
    deps: { total: 0, missing: 0, outdated: 0, pinned: 0 },
    timestamp: '2026-12-30T08:00:00.000Z',
  };
}

function copyRepo() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-agent152-'));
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

function writeMemory(tmp, memory) {
  fs.mkdirSync(path.join(tmp, '.agent'), { recursive: true });
  fs.writeFileSync(path.join(tmp, '.agent', 'memory.json'), JSON.stringify(memory, null, 2) + '\n', 'utf8');
}

// --- Helpers and learning ---------------------------------------------------

test('the new helpers are exported and old memory stays valid', () => {
  assert.equal(agent.changelogEntryCheck('## 1.98.0 - 2026-12-30\n\n- Real note.\n', '1.98.0').ok, true);
  assert.equal(agent.changelogEntryCheck('# Changelog\n\n## 1.93.0 - 2026-12-30\n\n- Old.\n', '1.98.0').detail, 'CHANGELOG.md has no 1.98.0 entry.');
  assert.equal(agent.changelogEntryCheck('## 1.98.0\n\n- Real note.\n', '1.98.0').detail, 'CHANGELOG.md 1.98.0 entry needs a date.');
  assert.equal(agent.changelogEntryCheck('## 1.98.0 - 2026-12-30\n\nNo bullet.\n', '1.98.0').detail, 'CHANGELOG.md 1.98.0 entry has no bullet.');
  assert.equal(agent.changelogEntryCheck('## 1.98.0 - 2026-13-99\n\n- Real note.\n', '1.98.0').detail, 'CHANGELOG.md 1.98.0 entry needs a date.');
  assert.equal(agent.changelogEntryCheck('## 1.98.0 - 2026-12-30\n\n- Real note.\n', '').ok, false);

  const history = [
    { ts: '2026-12-30T10:00:00Z', kind: 'fix_docs_index', context: 'readme', score: 0.5, ok: true, detail: 'ok' },
    { ts: '2026-12-30T10:01:00Z', kind: 'fix_docs_index', context: 'readme', score: 0.5, ok: true, detail: 'ok' },
    { ts: '2026-12-30T10:02:00Z', kind: 'fix_docs_index', context: 'readme', score: 0.5, ok: false, detail: 'no' },
    { ts: '2026-12-30T10:03:00Z', kind: 'fix_docs_index', context: 'readme', score: 0.5, ok: true, detail: 'ok' },
    { ts: '2026-12-30T10:04:00Z', kind: 'fix_docs_index', context: 'readme', score: 0.5, ok: true, detail: 'ok' },
  ];
  const memory = { version: 1, stats: { fix_docs_index: { wins: 4, losses: 1, tries: 5, last: '2026-12-30T10:04:00Z' } }, blocked: [], history };
  assert.equal(agent.winStreak(memory, 'fix_docs_index'), 2);
  assert.equal(agent.winStreak(memory, 'fix_docs_index', 'readme'), 2);
  assert.equal(agent.winStreak(memory, 'fix_docs_index', 'other'), 0);
  const summary = agent.summary(memory);
  assert.equal(summary.per_kind.fix_docs_index.win_streak, 2);
  assert.equal(summary.per_kind.fix_docs_index.contexts.readme.win_streak, 2);
  assert.equal(agent.memoryValid(memory).ok, true);
  assert.equal(agent.memoryConsistency(memory).ok, true);

  const obs = makeObservation({ failing: ['docs_index', 'readme_agent'] });
  const candidates = agent.decide(obs, { memory });
  const row = candidates.find((c) => c.kind === 'fix_docs_index');
  assert.equal(row.win_streak, 2);
  assert.equal(row.confidence_label, 'medium');
  assert.ok(row.confidence > 0 && row.confidence < 1);
});

// --- New check and action ---------------------------------------------------

test('changelog_entry finds a missing or weak entry and create_changelog_entry writes it', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const env = agent.nodeEnv({ root: tmp });
    const file = path.join(tmp, 'CHANGELOG.md');
    const full = fs.readFileSync(file, 'utf8');
    const start = full.indexOf('## 1.98.0');
    const end = full.indexOf('\n## 1.93.0');
    assert.ok(start !== -1 && end > start);
    fs.writeFileSync(file, full.slice(0, start) + full.slice(end + 1), 'utf8');
    const before = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    const check = before.checks.find((c) => c.name === 'changelog_entry');
    assert.equal(check.ok, false);
    assert.equal(check.detail, 'CHANGELOG.md has no 1.98.0 entry.');
    assert.equal(before.checks.find((c) => c.name === 'docs_version').ok, false, 'the docs version check also sees it');
    const row = agent.decide(before, { memory: agent.makeMemory() }).find((c) => c.kind === 'create_changelog_entry');
    assert.ok(row, 'the changelog action is a candidate');
    assert.equal(row.base, 0.64);
    assert.equal(row.context, 'changelog');
    assert.equal(row.title, 'Create the changelog entry');
    const dry = agent.act(row, { env, dryRun: true, observation: before });
    assert.equal(dry.ok, true);
    assert.equal(dry.changed, true);
    assert.equal(dry.detail, 'Would add the 1.98.0 changelog entry.');
    assert.equal(fs.readFileSync(file, 'utf8'), full.slice(0, start) + full.slice(end + 1), 'dry-run writes nothing');
    const done = agent.act(row, { env, observation: before });
    assert.equal(done.ok, true);
    assert.equal(done.changed, true);
    assert.equal(done.detail, 'Added the 1.98.0 changelog entry.');
    const added = fs.readFileSync(file, 'utf8');
    assert.match(added, /^# Changelog\n\n## 1\.98\.0 - \d{4}-\d{2}-\d{2}\n\n- Version 1\.98\.0\./);
    assert.ok(added.includes('## 1.93.0 - 2026-12-30'), 'the older entries stay');
    assert.equal(agent.act(row, { env }).changed, false);
    const after = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(after.checks.find((c) => c.name === 'changelog_entry').ok, true);
    assert.equal(after.checks.find((c) => c.name === 'changelog_entry').detail, 'CHANGELOG.md has the 1.98.0 entry.');
    assert.equal(after.checks.find((c) => c.name === 'docs_version').ok, true);

    fs.writeFileSync(file, '# Changelog\n\n## 1.98.0\n\n- Version 1.98.0.\n\n## 1.93.0 - 2026-12-30\n\n- Old.\n', 'utf8');
    const noDate = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(noDate.checks.find((c) => c.name === 'changelog_entry').detail, 'CHANGELOG.md 1.98.0 entry needs a date.');
    const fixedDate = agent.act(row, { env, observation: noDate });
    assert.equal(fixedDate.ok, true);
    assert.equal(fixedDate.changed, true);
    assert.equal(fixedDate.detail, 'Fixed the 1.98.0 changelog entry.');
    assert.match(fs.readFileSync(file, 'utf8'), /^# Changelog\n\n## 1\.98\.0 - \d{4}-\d{2}-\d{2}\n\n- Version 1\.98\.0\./);

    fs.writeFileSync(file, '# Changelog\n\n## 1.98.0 - 2026-12-30\n\n## 1.93.0 - 2026-12-30\n\n- Old.\n', 'utf8');
    const noBullet = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(noBullet.checks.find((c) => c.name === 'changelog_entry').detail, 'CHANGELOG.md 1.98.0 entry has no bullet.');
    const fixedBullet = agent.act(row, { env, observation: noBullet });
    assert.equal(fixedBullet.ok, true);
    assert.equal(fixedBullet.changed, true);
    assert.equal(fixedBullet.detail, 'Fixed the 1.98.0 changelog entry.');
    assert.ok(fs.readFileSync(file, 'utf8').includes('- Version 1.98.0.'));
    assert.equal(agent.act(row, { env }).changed, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('changelog_entry treats a clean entry as done and handles a file with no versions', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const env = agent.nodeEnv({ root: tmp });
    const file = path.join(tmp, 'CHANGELOG.md');
    const row = { kind: 'create_changelog_entry', context: 'changelog' };
    const clean = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(clean.checks.find((c) => c.name === 'changelog_entry').ok, true);
    assert.equal(agent.act(row, { env }).changed, false);
    assert.equal(agent.act(row, { env }).detail, 'CHANGELOG.md already has the 1.98.0 entry.');

    fs.writeFileSync(file, '# Changelog\n', 'utf8');
    const empty = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(empty.checks.find((c) => c.name === 'changelog_entry').detail, 'CHANGELOG.md has no 1.98.0 entry.');
    const added = agent.act(row, { env, observation: empty });
    assert.equal(added.ok, true);
    assert.equal(added.changed, true);
    assert.equal(added.detail, 'Added the 1.98.0 changelog entry.');
    assert.match(fs.readFileSync(file, 'utf8'), /^# Changelog\n\n## 1\.98\.0 - \d{4}-\d{2}-\d{2}\n\n- Version 1\.98\.0\./);
    assert.equal(env.observe({ tests: FAKE_TESTS, ci: false, runTests: false }).checks.find((c) => c.name === 'changelog_entry').ok, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('research_note requires the current version', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const env = agent.nodeEnv({ root: tmp });
    const note = path.join(tmp, 'docs', 'research', 'round-1.98.0.md');
    fs.writeFileSync(note, '# Round 152 research\n\n## Sources\n\n- A real source line that is long enough to pass.\n\n## Notes\n\n- Notes that do not name the version at all.\n', 'utf8');
    const before = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    const check = before.checks.find((c) => c.name === 'research_note');
    assert.equal(check.ok, false);
    assert.equal(check.detail, 'docs/research/round-1.98.0.md does not mention 1.98.0.');
    const row = agent.decide(before, { memory: agent.makeMemory() }).find((c) => c.kind === 'create_research_note');
    assert.ok(row);
    const done = agent.act(row, { env, observation: before });
    assert.equal(done.ok, true);
    assert.equal(done.changed, true);
    assert.equal(done.detail, 'Updated docs/research/round-1.98.0.md.');
    const text = fs.readFileSync(note, 'utf8');
    assert.ok(text.includes('1.98.0'));
    assert.ok(text.includes('## Sources'));
    assert.ok(text.includes('## Notes'));
    assert.equal(agent.act(row, { env }).changed, false);
    assert.equal(env.observe({ tests: FAKE_TESTS, ci: false, runTests: false }).checks.find((c) => c.name === 'research_note').ok, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// --- Learning, CLI and real cycle -------------------------------------------

test('status and the CLI show the win streak for each kind and context', () => {
  let memory = agent.makeMemory();
  const candidate = { kind: 'fix_docs_index', context: 'readme', score: 0.45 };
  memory = agent.applyLearn(memory, candidate, { ok: true, detail: 'did it' }, '2026-12-30T09:00:00Z');
  memory = agent.applyLearn(memory, candidate, { ok: true, detail: 'did it' }, '2026-12-30T09:01:00Z');
  memory = agent.applyLearn(memory, candidate, { ok: false, detail: 'failed' }, '2026-12-30T09:02:00Z');
  memory = agent.applyLearn(memory, candidate, { ok: true, detail: 'did it' }, '2026-12-30T09:03:00Z');
  memory = agent.applyLearn(memory, candidate, { ok: true, detail: 'did it' }, '2026-12-30T09:04:00Z');
  const summary = agent.summary(memory);
  assert.equal(summary.per_kind.fix_docs_index.win_streak, 2);
  assert.equal(summary.per_kind.fix_docs_index.contexts.readme.win_streak, 2);

  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    writeMemory(tmp, memory);
    const env = { ...process.env, DS_AGENT_ROOT: tmp, DS_AGENT_CI: '0' };
    const cli = path.join(tmp, 'tools', 'agent-cli.mjs');
    const text = spawnSync(process.execPath, [cli, 'status'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 90000 });
    assert.equal(text.status, 0, text.stderr);
    assert.ok(text.stdout.includes('win streak 2'), text.stdout);
    const json = spawnSync(process.execPath, [cli, 'status', '--json'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 90000 });
    assert.equal(json.status, 0, json.stderr);
    const status = JSON.parse(json.stdout);
    assert.equal(status.per_kind.fix_docs_index.win_streak, 2);
    assert.equal(status.per_kind.fix_docs_index.contexts.readme.win_streak, 2);

    const dry = spawnSync(process.execPath, [cli, 'run', '--dry-run', '--json'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 90000 });
    assert.equal(dry.status, 0, dry.stderr);
    const report = JSON.parse(dry.stdout);
    const save = report.candidates.find((c) => c.kind === 'save_observation');
    assert.ok(save);
    assert.equal(typeof save.confidence, 'number');
    assert.equal(typeof save.confidence_label, 'string');
    assert.equal(typeof save.win_streak, 'number');
    assert.equal(report.observation.checks.length >= 21, true);
    assert.ok(report.observation.checks.some((c) => c.name === 'changelog_entry'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('the real cycle creates the changelog entry and saves the observation', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const file = path.join(tmp, 'CHANGELOG.md');
    const full = fs.readFileSync(file, 'utf8');
    const start = full.indexOf('## 1.98.0');
    const end = full.indexOf('\n## 1.93.0');
    fs.writeFileSync(file, full.slice(0, start) + full.slice(end + 1), 'utf8');
    const env = agent.nodeEnv({ root: tmp });
    const first = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-30T11:00:00Z' });
    assert.equal(first.chosen.kind, 'create_changelog_entry');
    assert.equal(first.result.ok, true);
    assert.equal(first.result.changed, true);
    assert.equal(first.result.detail, 'Added the 1.98.0 changelog entry.');
    assert.equal(first.report_line, 'agent: Create the changelog entry · hit rate 100% (1/1) · 0 blocked');
    assert.match(fs.readFileSync(file, 'utf8'), /^# Changelog\n\n## 1\.98\.0 - \d{4}-\d{2}-\d{2}\n\n- Version 1\.98\.0\./);
    const second = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-30T11:01:00Z' });
    assert.equal(second.chosen.kind, 'save_observation');
    assert.equal(second.result.ok, true);
    assert.equal(second.result.changed, true);
    assert.equal(second.report_line, 'agent: Save the latest observation snapshot · hit rate 100% (2/2) · 0 blocked');
    const saved = JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'observation.json'), 'utf8'));
    assert.equal(saved.checks.find((c) => c.name === 'changelog_entry').ok, true);
    assert.equal(saved.checks.find((c) => c.name === 'observation_current').ok, true);
    const third = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-30T11:02:00Z' });
    assert.equal(third.chosen.kind, 'save_observation');
    assert.equal(third.result.changed, false, 'a clean snapshot stays the same');
    assert.equal(third.report_line, 'agent: Save the latest observation snapshot · hit rate 100% (3/3) · 0 blocked');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('the browser environment keeps the shared line and exposes the win streaks', () => {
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
  const report = agent.run_cycle({ env, version: '1.98.0', now: '2026-12-30T12:00:00Z' });
  assert.equal(report.chosen.kind, 'repair_memory');
  assert.equal(report.report_line, 'agent: Repair the agent memory · hit rate 20% (1/5) · 0 blocked');
  const status = agent.status({ env });
  assert.equal(status.per_kind.repair_memory.win_streak, 1);
  assert.equal(status.per_kind.repair_memory.contexts.memory.win_streak, 1);
  const second = agent.run_cycle({ env, version: '1.98.0', now: '2026-12-30T12:01:00Z' });
  assert.equal(second.chosen.kind, 'save_observation');
  assert.equal(second.report_line, 'agent: Save the latest observation snapshot · hit rate 33% (2/6) · 0 blocked');
  const status2 = agent.status({ env });
  assert.equal(status2.per_kind.save_observation.win_streak, 1);
  assert.equal(status2.per_kind.save_observation.contexts.observation.win_streak, 1);
});

// --- Repo health ------------------------------------------------------------

test('the real repo git state and the new checks are observed', () => {
  const env = agent.nodeEnv({ root });
  const obs = env.observe({ runTests: false, ci: false, tests: FAKE_TESTS });
  assert.match(obs.git.head, /^[0-9a-f]{4,}$/);
  assert.equal(typeof obs.git.dirty_files, 'number');
  assert.ok(obs.git.dirty_files >= 0);
  assert.ok(obs.checks.length >= 21);
  const entry = obs.checks.find((c) => c.name === 'changelog_entry');
  assert.ok(entry && entry.ok, 'the repo changelog entry passes');
  assert.equal(entry.detail, 'CHANGELOG.md has the 1.98.0 entry.');
  const note = obs.checks.find((c) => c.name === 'research_note');
  assert.ok(note && note.ok, 'the repo research note names the version');
  const status = agent.status({ env });
  for (const kind of Object.keys(status.per_kind)) {
    assert.equal(typeof status.per_kind[kind].win_streak, 'number');
  }
});

test('the docs, package, lockfile and built bundle agree on 1.98.0', () => {
  assert.equal(pkg.version, '1.98.0');
  assert.equal(lock.version, '1.98.0');
  assert.equal(lock.packages[''].version, '1.98.0');
  assert.match(built, /\/\/ @version\s+1\.98\.0\b/);
  assert.match(meta, /\/\/ @version\s+1\.98\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.98.0';"));
  assert.match(changelog, /^## 1\.98\.0 - \d{4}-\d{2}-\d{2}$/m);
  for (const word of ['changelog_entry', 'create_changelog_entry', 'winStreak', 'win_streak', 'confidence_label']) {
    assert.ok(changelog.includes(word), 'the changelog mentions ' + word);
  }
  assert.ok(readme.includes('1.98.0'));
  for (const word of ['changelog_entry', 'create_changelog_entry', 'winStreak', 'win_streak']) {
    assert.ok(readme.includes(word), 'the README mentions ' + word);
  }
  assert.ok(readme.includes('docs/ROUND152.md'));
  assert.ok(readme.includes('docs/research/round-1.98.0.md'));
  assert.ok(verify.includes('## 106. '));
  assert.ok(verify.includes('(1.98.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND152.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.98.0.md')));
  assert.equal(pkg.scripts['test:round152'], 'node tools/round152-check.js');
  const pins = [
    'function changelogEntryCheck(',
    'function winStreak(',
    'Create the changelog entry',
    'changelog_entry',
    'win_streak',
  ];
  for (const pin of pins) assert.ok(built.includes(pin), pin + ' is in the built bundle');
});

test('the real repo passes every agent check including the new checks', () => {
  const env = agent.nodeEnv({ root });
  const count = Number((/npm test\s+#\s+(\d+) tests, no dependencies/.exec(readme) || [])[1] || 0);
  assert.ok(count > 1150, 'README.md shows the real test count');
  const obs = env.observe({ runTests: false, ci: false, tests: { total: count, passed: count, failed: 0, skipped: 0, command: agent.TEST_COMMAND } });
  assert.equal(obs.version, '1.98.0');
  assert.ok(Array.isArray(obs.checks) && obs.checks.length >= 21);
  const failed = obs.checks.filter((check) => !check.ok);
  assert.deepEqual(failed, [], 'all repo checks pass: ' + JSON.stringify(failed));
  for (const name of ['changelog_entry', 'research_note', 'round_note', 'memory_consistent', 'ci_workflow']) {
    assert.ok(obs.checks.some((check) => check.name === name), name + ' is observed');
  }
  assert.match(obs.tests_signature, /^[0-9a-f]{64}$/);
  const observation = JSON.parse(fs.readFileSync(path.join(root, '.agent', 'observation.json'), 'utf8'));
  assert.equal(observation.version, '1.98.0');
  assert.equal(observation.tests_signature, obs.tests_signature);
  assert.equal(observation.checks.find((check) => check.name === 'observation_current').ok, true);
  assert.equal(observation.checks.find((check) => check.name === 'changelog_entry').ok, true);
  const memory = JSON.parse(fs.readFileSync(path.join(root, '.agent', 'memory.json'), 'utf8'));
  assert.equal(agent.memoryValid(memory).ok, true);
  assert.equal(agent.memoryConsistency(memory).ok, true);
  assert.ok(memory.history.length >= 1);
  const status = agent.status({ env });
  assert.match(status.report_line, /^agent: .+ · hit rate \d+% \(\d+\/\d+\) · \d+ blocked$/);
  assert.equal(status.recent.window, 10);
  for (const kind of Object.keys(status.per_kind)) {
    assert.ok('win_streak' in status.per_kind[kind], kind + ' has a win streak');
    assert.ok('recent' in status.per_kind[kind], kind + ' has a recent window');
    for (const ctx of Object.keys(status.per_kind[kind].contexts)) {
      assert.ok('win_streak' in status.per_kind[kind].contexts[ctx], kind + '/' + ctx + ' has a win streak');
      assert.ok('recent' in status.per_kind[kind].contexts[ctx], kind + '/' + ctx + ' has a recent window');
    }
  }
  for (const item of status.blocked) {
    assert.equal(typeof item.last_detail, 'string');
    assert.equal(typeof item.last_failed_at, 'string');
  }
});
