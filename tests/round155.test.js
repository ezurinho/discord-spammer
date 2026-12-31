'use strict';

// Round 155: wiser repo agent. It proves the README license and Node engine
// checks and actions, the low-confidence exploration rule, the CLI output,
// the real cycle and the new observation checks.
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
    { name: 'license_file', ok: true, detail: 'ok' },
    { name: 'contributing_guide', ok: true, detail: 'ok' },
    { name: 'gitignore', ok: true, detail: 'ok' },
    { name: 'readme_license', ok: true, detail: 'ok' },
    { name: 'package_engines', ok: true, detail: 'ok' },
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
    checks_ok: checks.filter((c) => c.ok).length,
    checks_failed: checks.filter((c) => !c.ok).length,
    ci: { workflow: true, workflowFiles: ['.github/workflows/check.yml'], status: 'unknown', detail: 'test' },
    git: { head: '', branch: '', dirty: false, dirty_files: 0, ahead: 0, behind: 0, detail: 'No git checkout.' },
    errors: [],
    deps: { total: 0, missing: 0, outdated: 0, pinned: 0 },
    timestamp: '2026-12-31T00:30:00.000Z',
  };
}

function copyRepo() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-agent155-'));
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

function stripLicenseSection(tmp) {
  const file = path.join(tmp, 'README.md');
  const text = fs.readFileSync(file, 'utf8');
  const at = text.search(/^## License\s*$/m);
  fs.writeFileSync(file, at === -1 ? text : text.slice(0, at).replace(/\s+$/, '') + '\n', 'utf8');
}

function writePackage(tmp, data) {
  fs.writeFileSync(path.join(tmp, 'package.json'), JSON.stringify(data, null, 2) + '\n', 'utf8');
}

function historyFor(kind, context, outcomes, baseMinute) {
  const start = baseMinute || 0;
  return outcomes.map((ok, i) => ({
    ts: '2026-12-31T00:' + String(start + i).padStart(2, '0') + ':00Z',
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

// --- Helpers and new checks -------------------------------------------------

test('the new helpers are exported and the README license and Node engine rules are strict', () => {
  assert.ok(agent.README_LICENSE_MD.includes('## License'));
  assert.ok(agent.README_LICENSE_MD.includes('MIT'));
  assert.ok(agent.README_LICENSE_MD.includes('[LICENSE](LICENSE)'));
  assert.equal(agent.readmeLicenseCheck(null).detail, 'README.md is missing: ## License');
  assert.equal(agent.readmeLicenseCheck('# App\n\nNo license here.\n').detail, 'README.md is missing: ## License');
  assert.equal(agent.readmeLicenseCheck('# App\n\n## License\n\nSee the repo.\n').detail, 'README.md license section is missing: MIT, LICENSE.');
  assert.equal(agent.readmeLicenseCheck(readme).ok, true);
  assert.equal(agent.readmeLicenseCheck(readme).detail, 'README.md has the MIT license section.');
  assert.equal(agent.packageEnginesCheck({}).detail, 'package.json has no engines.node.');
  assert.equal(agent.packageEnginesCheck({ engines: { node: '>=18' } }).detail, 'package.json engines.node must be 22 or newer.');
  assert.equal(agent.packageEnginesCheck({ engines: { node: '>=22' } }).ok, true);
  assert.equal(agent.packageEnginesCheck({ engines: { node: '^22.1.0' } }).ok, true);
  assert.equal(agent.packageEnginesCheck(pkg).ok, true);
  assert.equal(pkg.engines.node, '>=22');
  assert.equal(agent.TEST_CONCURRENCY, 2);
});

test('readme_license finds a missing or weak section and fix_readme_license repairs it', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    stripLicenseSection(tmp);
    const env = agent.nodeEnv({ root: tmp });
    const before = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    const check = before.checks.find((c) => c.name === 'readme_license');
    assert.equal(check.ok, false);
    assert.equal(check.detail, 'README.md is missing: ## License');
    const row = agent.decide(before, { memory: agent.makeMemory() }).find((c) => c.kind === 'fix_readme_license');
    assert.ok(row, 'the README license action is a candidate');
    assert.equal(row.base, 0.66);
    assert.equal(row.context, 'license');
    assert.equal(row.title, 'Fix the README license section');
    const dry = agent.act(row, { env, dryRun: true, observation: before });
    assert.equal(dry.ok, true);
    assert.equal(dry.changed, true);
    assert.equal(dry.detail, 'Would add the README license section.');
    assert.equal(/^## License\s*$/m.test(fs.readFileSync(path.join(tmp, 'README.md'), 'utf8')), false, 'dry-run writes nothing');
    const done = agent.act(row, { env, observation: before });
    assert.equal(done.ok, true);
    assert.equal(done.changed, true);
    assert.equal(done.detail, 'Added the README license section.');
    const text = fs.readFileSync(path.join(tmp, 'README.md'), 'utf8');
    assert.ok(text.endsWith(agent.README_LICENSE_MD), 'the README ends with the real license section');
    assert.equal(agent.act(row, { env }).changed, false);
    assert.equal(agent.act(row, { env }).detail, 'README.md already has the MIT license section.');
    const after = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(after.checks.find((c) => c.name === 'readme_license').ok, true);
    assert.equal(after.checks.find((c) => c.name === 'readme_license').detail, 'README.md has the MIT license section.');

    const file = path.join(tmp, 'README.md');
    const full = fs.readFileSync(file, 'utf8');
    const at = full.search(/^## License\s*$/m);
    fs.writeFileSync(file, full.slice(0, at) + '## License\n\nSee the repo.\n', 'utf8');
    const weak = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(weak.checks.find((c) => c.name === 'readme_license').detail, 'README.md license section is missing: MIT, LICENSE.');
    const dryFix = agent.act(row, { env, dryRun: true, observation: weak });
    assert.equal(dryFix.detail, 'Would fix the README license section.');
    const fixed = agent.act(row, { env, observation: weak });
    assert.equal(fixed.ok, true);
    assert.equal(fixed.changed, true);
    assert.equal(fixed.detail, 'Fixed the README license section.');
    const repaired = fs.readFileSync(file, 'utf8');
    assert.ok(repaired.includes('MIT. See [LICENSE](LICENSE).'));
    assert.equal(agent.act(row, { env }).changed, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('package_engines finds a missing or old engine and fix_package_engines sets Node 22', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const env = agent.nodeEnv({ root: tmp });
    const data = JSON.parse(fs.readFileSync(path.join(tmp, 'package.json'), 'utf8'));
    delete data.engines;
    writePackage(tmp, data);
    const before = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    const check = before.checks.find((c) => c.name === 'package_engines');
    assert.equal(check.ok, false);
    assert.equal(check.detail, 'package.json has no engines.node.');
    const row = agent.decide(before, { memory: agent.makeMemory() }).find((c) => c.kind === 'fix_package_engines');
    assert.ok(row, 'the engine action is a candidate');
    assert.equal(row.base, 0.6);
    assert.equal(row.context, 'package');
    assert.equal(row.title, 'Set the Node engine in package.json');
    const dry = agent.act(row, { env, dryRun: true, observation: before });
    assert.equal(dry.ok, true);
    assert.equal(dry.changed, true);
    assert.equal(dry.detail, 'Would set engines.node to >=22.');
    assert.equal(JSON.parse(fs.readFileSync(path.join(tmp, 'package.json'), 'utf8')).engines, undefined, 'dry-run writes nothing');
    const done = agent.act(row, { env, observation: before });
    assert.equal(done.ok, true);
    assert.equal(done.changed, true);
    assert.equal(done.detail, 'Set engines.node to >=22.');
    const updated = JSON.parse(fs.readFileSync(path.join(tmp, 'package.json'), 'utf8'));
    assert.equal(updated.engines.node, '>=22');
    assert.equal(updated.version, '1.98.0');
    assert.equal(updated.scripts.test, 'node --test tests/*.test.js');
    assert.equal(agent.act(row, { env }).changed, false);
    assert.equal(agent.act(row, { env }).detail, 'package.json already asks for Node 22 or newer.');
    const after = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(after.checks.find((c) => c.name === 'package_engines').ok, true);
    assert.equal(after.checks.find((c) => c.name === 'package_engines').detail, 'package.json asks for Node 22 or newer.');

    const old = JSON.parse(fs.readFileSync(path.join(tmp, 'package.json'), 'utf8'));
    old.engines = { node: '>=18' };
    writePackage(tmp, old);
    const weak = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(weak.checks.find((c) => c.name === 'package_engines').detail, 'package.json engines.node must be 22 or newer.');
    const fixed = agent.act(row, { env, observation: weak });
    assert.equal(fixed.ok, true);
    assert.equal(fixed.changed, true);
    assert.equal(fixed.detail, 'Set engines.node to >=22.');
    assert.equal(JSON.parse(fs.readFileSync(path.join(tmp, 'package.json'), 'utf8')).engines.node, '>=22');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// --- Rules and learning -----------------------------------------------------

test('the agent tries a low-confidence action when the top action is well tried', () => {
  const obs = makeObservation({ failing: ['version_sync', 'readme_agent'] });
  const memory = memoryWithHistory([
    ...historyFor('sync_versions', 'versions', [true, true, true, true, true, true, true, true], 0),
    ...historyFor('fix_readme_agent_section', 'readme', [true, true], 20),
    ...historyFor('save_observation', 'observation', [true], 30),
  ]);
  const candidates = agent.decide(obs, { memory, now: '2026-12-31T01:00:00Z' });
  assert.equal(candidates[0].kind, 'sync_versions', 'the well tried action is still on top');
  const low = candidates.find((candidate) => candidate.kind === 'fix_readme_agent_section');
  assert.equal(low.confidence_label, 'low');
  const env = agent.memoryEnv(memory, {
    observation: obs,
    act: (candidate) => ({ ok: true, changed: true, detail: 'did ' + candidate.kind }),
  });
  const report = agent.run_cycle({ env, now: '2026-12-31T01:01:00Z' });
  assert.equal(report.chosen.kind, 'fix_readme_agent_section');
  assert.equal(report.chosen.explored, true);
  assert.equal(report.chosen.explore_reason, 'low_confidence_action');
  assert.equal(report.explored, true);
  assert.equal(report.explore_reason, 'low_confidence_action');
  assert.equal(report.result.ok, true);
});

test('the low-confidence rule keeps the top action when the top is new or the score is too low', () => {
  const obs = makeObservation({ failing: ['version_sync', 'readme_agent'] });
  const fresh = memoryWithHistory([
    ...historyFor('sync_versions', 'versions', [true, true, true, true], 0),
    ...historyFor('fix_readme_agent_section', 'readme', [true, true], 20),
    ...historyFor('save_observation', 'observation', [true], 30),
  ]);
  const freshEnv = agent.memoryEnv(fresh, { observation: obs });
  const early = agent.run_cycle({ env: freshEnv, now: '2026-12-31T01:02:00Z' });
  assert.equal(early.chosen.kind, 'sync_versions', 'four tries are not enough for the low-confidence rule');
  assert.equal(early.explored, false);
  assert.equal(early.explore_reason, '');

  const far = memoryWithHistory([
    ...historyFor('sync_versions', 'versions', [true, true, true, true, true, true, true, true], 0),
    ...historyFor('fix_readme_agent_section', 'readme', [true, false], 20),
    ...historyFor('save_observation', 'observation', [true], 30),
  ]);
  const farEnv = agent.memoryEnv(far, { observation: obs });
  const keep = agent.run_cycle({ env: farEnv, now: '2026-12-31T01:03:00Z' });
  assert.equal(keep.chosen.kind, 'sync_versions', 'two tries with a low score are too far below the top');
  assert.equal(keep.explored, false);
  assert.equal(keep.explore_reason, '');
});

test('the low-confidence rule skips a blocked action', () => {
  const obs = makeObservation({ failing: ['version_sync', 'readme_agent'] });
  const memory = memoryWithHistory([
    ...historyFor('sync_versions', 'versions', [true, true, true, true, true, true, true, true], 0),
    ...historyFor('fix_readme_agent_section', 'readme', [true, true], 20),
    ...historyFor('save_observation', 'observation', [true], 30),
  ]);
  memory.blocked = [{ kind: 'fix_readme_agent_section', context: 'readme', failures: 2, since: '2026-12-31T00:00:00Z' }];
  const env = agent.memoryEnv(memory, { observation: obs });
  const report = agent.run_cycle({ env, now: '2026-12-31T01:04:00Z' });
  assert.equal(report.chosen.kind, 'sync_versions');
  assert.equal(report.chosen.explored, false);
  assert.equal(report.explore_reason, '');
  const blockedRow = report.candidates.find((candidate) => candidate.kind === 'fix_readme_agent_section');
  assert.equal(blockedRow.blocked, true);
});

test('status and the CLI show the new checks and the best win streak', () => {
  let memory = agent.makeMemory();
  const candidate = { kind: 'fix_docs_index', context: 'readme', score: 0.45 };
  memory = agent.applyLearn(memory, candidate, { ok: true, detail: 'did it' }, '2026-12-31T00:00:00Z');
  memory = agent.applyLearn(memory, candidate, { ok: true, detail: 'did it' }, '2026-12-31T00:01:00Z');
  memory = agent.applyLearn(memory, candidate, { ok: true, detail: 'did it' }, '2026-12-31T00:02:00Z');
  memory = agent.applyLearn(memory, candidate, { ok: false, detail: 'failed' }, '2026-12-31T00:03:00Z');
  memory = agent.applyLearn(memory, candidate, { ok: true, detail: 'did it' }, '2026-12-31T00:04:00Z');
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    writeMemory(tmp, memory);
    const env = { ...process.env, DS_AGENT_ROOT: tmp, DS_AGENT_CI: '0' };
    const cli = path.join(tmp, 'tools', 'agent-cli.mjs');
    const text = spawnSync(process.execPath, [cli, 'status'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 90000 });
    assert.equal(text.status, 0, text.stderr);
    assert.ok(text.stdout.includes('best win streak 3'), text.stdout);
    const json = spawnSync(process.execPath, [cli, 'status', '--json'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 90000 });
    assert.equal(json.status, 0, json.stderr);
    const status = JSON.parse(json.stdout);
    assert.equal(status.per_kind.fix_docs_index.best_win_streak, 3);

    const dry = spawnSync(process.execPath, [cli, 'run', '--dry-run', '--json'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 90000 });
    assert.equal(dry.status, 0, dry.stderr);
    const report = JSON.parse(dry.stdout);
    assert.ok(report.observation.checks.length >= 26);
    assert.ok(report.observation.checks.some((c) => c.name === 'readme_license' && c.ok));
    assert.ok(report.observation.checks.some((c) => c.name === 'package_engines' && c.ok));
    assert.equal(report.observation.checks_ok + report.observation.checks_failed, report.observation.checks.length);
    for (const row of report.candidates) assert.equal(typeof row.best_win_streak, 'number');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// --- Real cycle and browser -------------------------------------------------

test('the real cycle repairs the README license and Node engine and saves the observation', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    stripLicenseSection(tmp);
    const data = JSON.parse(fs.readFileSync(path.join(tmp, 'package.json'), 'utf8'));
    delete data.engines;
    writePackage(tmp, data);
    const env = agent.nodeEnv({ root: tmp });
    const first = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-31T02:00:00Z' });
    assert.equal(first.chosen.kind, 'fix_readme_license');
    assert.equal(first.result.ok, true);
    assert.equal(first.result.changed, true);
    assert.equal(first.result.detail, 'Added the README license section.');
    assert.equal(first.report_line, 'agent: Fix the README license section · hit rate 100% (1/1) · 0 blocked');
    assert.ok(fs.readFileSync(path.join(tmp, 'README.md'), 'utf8').endsWith(agent.README_LICENSE_MD));
    const second = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-31T02:01:00Z' });
    assert.equal(second.chosen.kind, 'fix_package_engines');
    assert.equal(second.result.ok, true);
    assert.equal(second.result.changed, true);
    assert.equal(second.result.detail, 'Set engines.node to >=22.');
    assert.equal(second.report_line, 'agent: Set the Node engine in package.json · hit rate 100% (2/2) · 0 blocked');
    assert.equal(JSON.parse(fs.readFileSync(path.join(tmp, 'package.json'), 'utf8')).engines.node, '>=22');
    const third = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-31T02:02:00Z' });
    assert.equal(third.chosen.kind, 'save_observation');
    assert.equal(third.result.ok, true);
    assert.equal(third.result.changed, true);
    assert.equal(third.report_line, 'agent: Save the latest observation snapshot · hit rate 100% (3/3) · 0 blocked');
    const saved = JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'observation.json'), 'utf8'));
    assert.equal(saved.checks.find((c) => c.name === 'readme_license').ok, true);
    assert.equal(saved.checks.find((c) => c.name === 'package_engines').ok, true);
    assert.equal(saved.checks.find((c) => c.name === 'observation_current').ok, true);
    assert.equal(saved.checks_ok, saved.checks.length);
    assert.equal(saved.checks_failed, 0);
    const fourth = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-31T02:03:00Z' });
    assert.equal(fourth.chosen.kind, 'save_observation');
    assert.equal(fourth.result.changed, false, 'a clean snapshot stays the same');
    assert.equal(fourth.report_line, 'agent: Save the latest observation snapshot · hit rate 100% (4/4) · 0 blocked');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('the browser environment keeps the shared line and exposes the best win streak', () => {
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
    stats: { save_observation: { wins: 0, losses: 0, tries: 4, last: '2026-12-30T20:00:00Z' } },
    blocked: [],
    history: [],
  };
  storage.setItem('ds.agent.v1', JSON.stringify(broken));
  const report = agent.run_cycle({ env, version: '1.98.0', now: '2026-12-31T03:00:00Z' });
  assert.equal(report.chosen.kind, 'repair_memory');
  assert.equal(report.report_line, 'agent: Repair the agent memory · hit rate 20% (1/5) · 0 blocked');
  const status = agent.status({ env });
  assert.equal(status.per_kind.repair_memory.best_win_streak, 1);
  const second = agent.run_cycle({ env, version: '1.98.0', now: '2026-12-31T03:01:00Z' });
  assert.equal(second.chosen.kind, 'save_observation');
  assert.equal(second.report_line, 'agent: Save the latest observation snapshot · hit rate 33% (2/6) · 0 blocked');
  const third = agent.run_cycle({ env, version: '1.98.0', now: '2026-12-31T03:02:00Z' });
  assert.equal(third.chosen.kind, 'save_observation');
  assert.equal(third.report_line, 'agent: Save the latest observation snapshot · hit rate 43% (3/7) · 0 blocked');
  const status3 = agent.status({ env });
  assert.equal(status3.per_kind.save_observation.best_win_streak, 2);
});

// --- Repo health ------------------------------------------------------------

test('the real repo README license, Node engine and check counts are observed', () => {
  const env = agent.nodeEnv({ root });
  const count = Number((/npm test\s+#\s+(\d+) tests, no dependencies/.exec(readme) || [])[1] || 0);
  const obs = env.observe({ runTests: false, ci: false, tests: { total: count, passed: count, failed: 0, skipped: 0, command: agent.TEST_COMMAND } });
  assert.ok(obs.checks.length >= 26);
  const failed = obs.checks.filter((check) => !check.ok);
  assert.deepEqual(failed, [], 'all repo checks pass: ' + JSON.stringify(failed));
  assert.equal(obs.checks_ok, obs.checks.length);
  assert.equal(obs.checks_failed, 0);
  const license = obs.checks.find((c) => c.name === 'readme_license');
  assert.ok(license && license.ok, 'the README license section passes');
  assert.equal(license.detail, 'README.md has the MIT license section.');
  const engines = obs.checks.find((c) => c.name === 'package_engines');
  assert.ok(engines && engines.ok, 'the Node engine passes');
  assert.equal(engines.detail, 'package.json asks for Node 22 or newer.');
});

test('the docs, package, lockfile and built bundle agree on 1.98.0', () => {
  assert.equal(pkg.version, '1.98.0');
  assert.equal(pkg.engines.node, '>=22');
  assert.equal(lock.version, '1.98.0');
  assert.equal(lock.packages[''].version, '1.98.0');
  assert.match(built, /\/\/ @version\s+1\.98\.0\b/);
  assert.match(meta, /\/\/ @version\s+1\.98\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.98.0';"));
  assert.match(changelog, /^## 1\.98\.0 - \d{4}-\d{2}-\d{2}$/m);
  for (const word of ['readme_license', 'fix_readme_license', 'package_engines', 'fix_package_engines', 'low_confidence_action', 'best_win_streak']) {
    assert.ok(changelog.includes(word), 'the changelog mentions ' + word);
  }
  assert.ok(readme.includes('1.98.0'));
  for (const word of ['readme_license', 'fix_readme_license', 'package_engines', 'fix_package_engines', 'low_confidence_action']) {
    assert.ok(readme.includes(word), 'the README mentions ' + word);
  }
  assert.ok(readme.includes('docs/ROUND155.md'));
  assert.ok(readme.includes('docs/research/round-1.98.0.md'));
  assert.ok(verify.includes('## 109. '));
  assert.ok(verify.includes('(1.98.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND155.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.98.0.md')));
  assert.equal(pkg.scripts['test:round155'], 'node tools/round155-check.js');
  const pins = [
    'function readmeLicenseCheck(',
    'function packageEnginesCheck(',
    'README_LICENSE_MD',
    'Fix the README license section',
    'Set the Node engine in package.json',
    'low_confidence_action',
    'best_win_streak',
    '--test-concurrency=',
  ];
  for (const pin of pins) assert.ok(built.includes(pin), pin + ' is in the built bundle');
});

test('the real repo passes every agent check including the new checks', () => {
  const env = agent.nodeEnv({ root });
  const count = Number((/npm test\s+#\s+(\d+) tests, no dependencies/.exec(readme) || [])[1] || 0);
  assert.ok(count > 1150, 'README.md shows the real test count');
  const obs = env.observe({ runTests: false, ci: false, tests: { total: count, passed: count, failed: 0, skipped: 0, command: agent.TEST_COMMAND } });
  assert.equal(obs.version, '1.98.0');
  assert.ok(Array.isArray(obs.checks) && obs.checks.length >= 26);
  const failed = obs.checks.filter((check) => !check.ok);
  assert.deepEqual(failed, [], 'all repo checks pass: ' + JSON.stringify(failed));
  for (const name of ['readme_license', 'package_engines', 'contributing_guide', 'gitignore', 'license_file', 'docs_index', 'changelog_entry', 'security_policy', 'ci_workflow']) {
    assert.ok(obs.checks.some((check) => check.name === name), name + ' is observed');
  }
  assert.match(obs.tests_signature, /^[0-9a-f]{64}$/);
  const observation = JSON.parse(fs.readFileSync(path.join(root, '.agent', 'observation.json'), 'utf8'));
  assert.equal(observation.version, '1.98.0');
  assert.equal(observation.tests_signature, obs.tests_signature);
  assert.equal(observation.checks.find((check) => check.name === 'observation_current').ok, true);
  assert.equal(observation.checks.find((check) => check.name === 'readme_license').ok, true);
  assert.equal(observation.checks.find((check) => check.name === 'package_engines').ok, true);
  assert.equal(observation.checks_ok, observation.checks.filter((check) => check.ok).length);
  assert.equal(observation.checks_failed, observation.checks.filter((check) => !check.ok).length);
  assert.equal(observation.checks_ok + observation.checks_failed, observation.checks.length);
  const memory = JSON.parse(fs.readFileSync(path.join(root, '.agent', 'memory.json'), 'utf8'));
  assert.equal(agent.memoryValid(memory).ok, true);
  assert.equal(agent.memoryConsistency(memory).ok, true);
  assert.ok(memory.history.length >= 1);
  const status = agent.status({ env });
  assert.match(status.report_line, /^agent: .+ · hit rate \d+% \(\d+\/\d+\) · \d+ blocked$/);
  assert.equal(status.recent.window, 10);
  for (const kind of Object.keys(status.per_kind)) {
    assert.ok('best_win_streak' in status.per_kind[kind], kind + ' has a best win streak');
    assert.ok('win_streak' in status.per_kind[kind], kind + ' has a win streak');
    for (const ctx of Object.keys(status.per_kind[kind].contexts)) {
      assert.ok('best_win_streak' in status.per_kind[kind].contexts[ctx], kind + '/' + ctx + ' has a best win streak');
    }
  }
});
