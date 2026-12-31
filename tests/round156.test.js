'use strict';

// Round 156: smarter repo agent. It proves the package metadata and Dependabot
// config checks and actions, the fast rate, the single-try exploration rule,
// the CLI output, the real cycle and the new observation checks.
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
    { name: 'package_metadata', ok: true, detail: 'ok' },
    { name: 'observation_current', ok: true, detail: 'ok' },
    { name: 'agent_clean', ok: true, detail: 'ok' },
    { name: 'blocks_fresh', ok: true, detail: 'ok' },
    { name: 'memory_valid', ok: true, detail: 'ok' },
    { name: 'memory_consistent', ok: true, detail: 'ok' },
    { name: 'unit_tests', ok: true, detail: 'ok' },
    { name: 'ci_workflow', ok: true, detail: 'ok' },
    { name: 'dependabot_config', ok: true, detail: 'ok' },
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
    timestamp: '2026-12-31T02:30:00.000Z',
  };
}

function copyRepo() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-agent156-'));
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

test('the new helpers are exported and the package metadata and Dependabot rules are strict', () => {
  assert.ok(agent.DEPENDABOT_YAML.includes('version: 2'));
  assert.ok(agent.DEPENDABOT_YAML.includes('package-ecosystem: "npm"'));
  assert.ok(agent.DEPENDABOT_YAML.includes('interval: "weekly"'));
  assert.equal(agent.FAST_RECENCY_ALPHA, 0.6);
  assert.equal(agent.FAST_RECENT_WINDOW, 5);
  assert.equal(agent.SINGLE_TRY_AFTER_TRIES, 8);
  assert.equal(typeof agent.fastRate, 'function');
  assert.equal(agent.packageMetadataCheck(null).detail, 'package.json needs: MIT license, "private": true.');
  assert.equal(agent.packageMetadataCheck({ license: 'MIT' }).detail, 'package.json needs: "private": true.');
  assert.equal(agent.packageMetadataCheck({ private: true }).detail, 'package.json needs: MIT license.');
  assert.equal(agent.packageMetadataCheck({ license: 'MIT', private: true }).ok, true);
  assert.equal(agent.packageMetadataCheck({ license: 'MIT', private: true }).detail, 'package.json has the MIT license and is private.');
  assert.equal(agent.packageMetadataCheck(pkg).ok, true);
  assert.equal(pkg.license, 'MIT');
  assert.equal(pkg.private, true);
  assert.equal(agent.dependabotCheck(null).detail, '.github/dependabot.yml is missing.');
  assert.equal(agent.dependabotCheck('version: 2').detail, '.github/dependabot.yml is too short.');
  assert.equal(agent.dependabotCheck('version: 2\nupdates:\n  - package-ecosystem: "pip"\n    directory: "/"\n    schedule:\n      interval: "monthly"\n').detail, '.github/dependabot.yml is missing: npm ecosystem, weekly schedule.');
  assert.equal(agent.dependabotCheck(agent.DEPENDABOT_YAML).ok, true);
  assert.equal(agent.dependabotCheck(agent.DEPENDABOT_YAML).detail, '.github/dependabot.yml checks npm weekly.');
  const real = fs.readFileSync(path.join(root, '.github', 'dependabot.yml'), 'utf8');
  assert.equal(agent.dependabotCheck(real).ok, true);
});

test('package_metadata finds bad metadata and fix_package_metadata repairs it', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const env = agent.nodeEnv({ root: tmp });
    const data = JSON.parse(fs.readFileSync(path.join(tmp, 'package.json'), 'utf8'));
    data.license = 'Apache-2.0';
    delete data.private;
    writePackage(tmp, data);
    const before = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    const check = before.checks.find((c) => c.name === 'package_metadata');
    assert.equal(check.ok, false);
    assert.equal(check.detail, 'package.json needs: MIT license, "private": true.');
    const row = agent.decide(before, { memory: agent.makeMemory() }).find((c) => c.kind === 'fix_package_metadata');
    assert.ok(row, 'the package metadata action is a candidate');
    assert.equal(row.base, 0.62);
    assert.equal(row.context, 'package');
    assert.equal(row.title, 'Fix the package metadata');
    const dry = agent.act(row, { env, dryRun: true, observation: before });
    assert.equal(dry.ok, true);
    assert.equal(dry.changed, true);
    assert.equal(dry.detail, 'Would set the package metadata.');
    assert.equal(JSON.parse(fs.readFileSync(path.join(tmp, 'package.json'), 'utf8')).license, 'Apache-2.0', 'dry-run writes nothing');
    const done = agent.act(row, { env, observation: before });
    assert.equal(done.ok, true);
    assert.equal(done.changed, true);
    assert.equal(done.detail, 'Set the package metadata.');
    const updated = JSON.parse(fs.readFileSync(path.join(tmp, 'package.json'), 'utf8'));
    assert.equal(updated.license, 'MIT');
    assert.equal(updated.private, true);
    assert.equal(updated.version, '1.98.0');
    assert.equal(updated.engines.node, '>=22');
    assert.equal(updated.scripts.test, 'node --test tests/*.test.js');
    assert.equal(agent.act(row, { env }).changed, false);
    assert.equal(agent.act(row, { env }).detail, 'package.json already has the MIT license and is private.');
    const after = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(after.checks.find((c) => c.name === 'package_metadata').ok, true);
    assert.equal(after.checks.find((c) => c.name === 'package_metadata').detail, 'package.json has the MIT license and is private.');

    const weak = JSON.parse(fs.readFileSync(path.join(tmp, 'package.json'), 'utf8'));
    weak.license = 'MIT';
    weak.private = false;
    writePackage(tmp, weak);
    const partial = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(partial.checks.find((c) => c.name === 'package_metadata').detail, 'package.json needs: "private": true.');
    const fixed = agent.act(row, { env, observation: partial });
    assert.equal(fixed.ok, true);
    assert.equal(fixed.changed, true);
    assert.equal(fixed.detail, 'Set the package metadata.');
    assert.equal(JSON.parse(fs.readFileSync(path.join(tmp, 'package.json'), 'utf8')).private, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('dependabot_config finds a missing or weak config and create_dependabot_config writes it', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const env = agent.nodeEnv({ root: tmp });
    const file = path.join(tmp, '.github', 'dependabot.yml');
    fs.unlinkSync(file);
    const before = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    const check = before.checks.find((c) => c.name === 'dependabot_config');
    assert.equal(check.ok, false);
    assert.equal(check.detail, '.github/dependabot.yml is missing.');
    const row = agent.decide(before, { memory: agent.makeMemory() }).find((c) => c.kind === 'create_dependabot_config');
    assert.ok(row, 'the Dependabot action is a candidate');
    assert.equal(row.base, 0.57);
    assert.equal(row.context, 'dependabot');
    assert.equal(row.title, 'Create the Dependabot config');
    const dry = agent.act(row, { env, dryRun: true, observation: before });
    assert.equal(dry.ok, true);
    assert.equal(dry.changed, true);
    assert.equal(dry.detail, 'Would create .github/dependabot.yml.');
    assert.equal(fs.existsSync(file), false, 'dry-run writes nothing');
    const done = agent.act(row, { env, observation: before });
    assert.equal(done.ok, true);
    assert.equal(done.changed, true);
    assert.equal(done.detail, 'Created .github/dependabot.yml.');
    assert.equal(fs.readFileSync(file, 'utf8'), agent.DEPENDABOT_YAML);
    assert.equal(agent.act(row, { env }).changed, false);
    assert.equal(agent.act(row, { env }).detail, '.github/dependabot.yml already checks npm weekly.');
    const after = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(after.checks.find((c) => c.name === 'dependabot_config').ok, true);
    assert.equal(after.checks.find((c) => c.name === 'dependabot_config').detail, '.github/dependabot.yml checks npm weekly.');

    fs.writeFileSync(file, 'version: 2\nupdates:\n  - package-ecosystem: "pip"\n    directory: "/"\n    schedule:\n      interval: "monthly"\n', 'utf8');
    const weak = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(weak.checks.find((c) => c.name === 'dependabot_config').detail, '.github/dependabot.yml is missing: npm ecosystem, weekly schedule.');
    const dryFix = agent.act(row, { env, dryRun: true, observation: weak });
    assert.equal(dryFix.detail, 'Would update .github/dependabot.yml.');
    const fixed = agent.act(row, { env, observation: weak });
    assert.equal(fixed.ok, true);
    assert.equal(fixed.changed, true);
    assert.equal(fixed.detail, 'Updated .github/dependabot.yml.');
    assert.equal(fs.readFileSync(file, 'utf8'), agent.DEPENDABOT_YAML);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// --- Rules and learning -----------------------------------------------------

test('fastRate reacts faster than the learned rate and status shows it', () => {
  const recentWins = memoryWithHistory(historyFor('fix_docs_index', 'readme', [false, false, false, true, true]));
  const fast = agent.fastRate(recentWins, 'fix_docs_index', 'readme');
  const learned = agent.learnedRate(recentWins, 'fix_docs_index', 'readme');
  assert.ok(Math.abs(fast - 0.84512) < 1e-9, 'fast rate follows the newest outcomes: ' + fast);
  assert.ok(fast > learned, 'the fast rate reacts faster than the 7 day learned rate');
  const recentLoss = memoryWithHistory(historyFor('fix_docs_index', 'readme', [true, true, true, false, false]));
  const fastLoss = agent.fastRate(recentLoss, 'fix_docs_index', 'readme');
  const learnedLoss = agent.learnedRate(recentLoss, 'fix_docs_index', 'readme');
  assert.ok(Math.abs(fastLoss - 0.15488) < 1e-9, 'fast rate drops after recent losses: ' + fastLoss);
  assert.ok(fastLoss < learnedLoss, 'the fast rate drops below the slower learned rate');
  assert.equal(agent.fastRate(agent.makeMemory(), 'fix_docs_index', 'readme'), 0.5);

  const summary = agent.summary(recentWins);
  assert.equal(summary.fast_recency_alpha, 0.6);
  assert.equal(summary.fast_recent_window, 5);
  assert.equal(summary.single_try_after_tries, 8);
  assert.equal(summary.per_kind.fix_docs_index.fast_rate, fast);
  assert.equal(summary.per_kind.fix_docs_index.contexts.readme.fast_rate, fast);

  const obs = makeObservation({ failing: ['docs_index'] });
  const candidates = agent.decide(obs, { memory: recentWins });
  const row = candidates.find((candidate) => candidate.kind === 'fix_docs_index');
  assert.equal(row.fast_rate, fast);
  assert.equal(candidates.find((candidate) => candidate.kind === 'save_observation').fast_rate, 0.5);
});

test('the agent gives a single-try action one more try when the top action is well tried', () => {
  const obs = makeObservation({ failing: ['version_sync', 'readme_agent'] });
  const memory = memoryWithHistory([
    ...historyFor('sync_versions', 'versions', [true, true, true, true, true, true, true, true], 0),
    ...historyFor('fix_readme_agent_section', 'readme', [true], 20),
    ...historyFor('save_observation', 'observation', [true], 30),
  ]);
  const candidates = agent.decide(obs, { memory, now: '2026-12-31T02:30:00Z' });
  assert.equal(candidates[0].kind, 'sync_versions', 'the well tried action is still on top');
  const single = candidates.find((candidate) => candidate.kind === 'fix_readme_agent_section');
  assert.equal(agent.kindTries(memory, 'fix_readme_agent_section'), 1);
  assert.ok(single.fast_rate > 0.7, 'a past success keeps the fast rate high: ' + single.fast_rate);
  const env = agent.memoryEnv(memory, {
    observation: obs,
    act: (candidate) => ({ ok: true, changed: true, detail: 'did ' + candidate.kind }),
  });
  const report = agent.run_cycle({ env, now: '2026-12-31T02:31:00Z' });
  assert.equal(report.chosen.kind, 'fix_readme_agent_section');
  assert.equal(report.chosen.explored, true);
  assert.equal(report.chosen.explore_reason, 'single_try_action');
  assert.equal(report.explored, true);
  assert.equal(report.explore_reason, 'single_try_action');
  assert.equal(report.result.ok, true);
});

test('the single-try rule keeps the top action when the action is new, weak, failing or blocked', () => {
  const obs = makeObservation({ failing: ['version_sync', 'readme_agent'] });
  const fresh = memoryWithHistory([
    ...historyFor('sync_versions', 'versions', [true, true, true, true, true, true, true], 0),
    ...historyFor('fix_readme_agent_section', 'readme', [true], 20),
    ...historyFor('save_observation', 'observation', [true], 30),
  ]);
  const freshEnv = agent.memoryEnv(fresh, { observation: obs });
  const early = agent.run_cycle({ env: freshEnv, now: '2026-12-31T02:32:00Z' });
  assert.equal(early.chosen.kind, 'sync_versions', 'seven tries are not enough for the single-try rule');
  assert.equal(early.explored, false);
  assert.equal(early.explore_reason, '');

  const failed = memoryWithHistory([
    ...historyFor('sync_versions', 'versions', [true, true, true, true, true, true, true, true], 0),
    ...historyFor('fix_readme_agent_section', 'readme', [false], 20),
    ...historyFor('save_observation', 'observation', [true], 30),
  ]);
  const failedEnv = agent.memoryEnv(failed, { observation: obs });
  const keep = agent.run_cycle({ env: failedEnv, now: '2026-12-31T02:33:00Z' });
  assert.equal(keep.chosen.kind, 'sync_versions', 'a failed single try has a low fast rate');
  assert.equal(keep.explored, false);
  assert.equal(keep.explore_reason, '');

  const onlyTop = makeObservation({ failing: ['version_sync'] });
  const lowBase = memoryWithHistory([
    ...historyFor('sync_versions', 'versions', [true, true, true, true, true, true, true, true], 0),
    ...historyFor('save_observation', 'observation', [true], 30),
  ]);
  const lowEnv = agent.memoryEnv(lowBase, { observation: onlyTop });
  const calm = agent.run_cycle({ env: lowEnv, now: '2026-12-31T02:34:00Z' });
  assert.equal(calm.chosen.kind, 'sync_versions', 'save_observation has a low base');
  assert.equal(calm.explored, false);

  const blocked = memoryWithHistory([
    ...historyFor('sync_versions', 'versions', [true, true, true, true, true, true, true, true], 0),
    ...historyFor('fix_readme_agent_section', 'readme', [true], 20),
    ...historyFor('save_observation', 'observation', [true], 30),
  ]);
  blocked.blocked = [{ kind: 'fix_readme_agent_section', context: 'readme', failures: 2, since: '2026-12-31T00:00:00Z' }];
  const blockedEnv = agent.memoryEnv(blocked, { observation: obs });
  const skip = agent.run_cycle({ env: blockedEnv, now: '2026-12-31T02:35:00Z' });
  assert.equal(skip.chosen.kind, 'sync_versions', 'a blocked single-try action stays out');
  assert.equal(skip.explored, false);
  const blockedRow = skip.candidates.find((candidate) => candidate.kind === 'fix_readme_agent_section');
  assert.equal(blockedRow.blocked, true);
});

test('status and the CLI show the fast rate and the new checks', () => {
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
    assert.ok(text.stdout.includes('fix_docs_index: 4 wins / 1 losses (71%)'), text.stdout);
    assert.ok(text.stdout.includes('· fast 75%'), text.stdout);
    assert.ok(text.stdout.includes('context readme: 4 wins / 1 losses'), text.stdout);
    const json = spawnSync(process.execPath, [cli, 'status', '--json'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 90000 });
    assert.equal(json.status, 0, json.stderr);
    const status = JSON.parse(json.stdout);
    assert.ok(Math.abs(status.per_kind.fix_docs_index.fast_rate - 0.75488) < 1e-9);
    assert.ok(Math.abs(status.per_kind.fix_docs_index.contexts.readme.fast_rate - 0.75488) < 1e-9);
    assert.equal(status.fast_recency_alpha, 0.6);
    assert.equal(status.fast_recent_window, 5);
    assert.equal(status.single_try_after_tries, 8);

    const dry = spawnSync(process.execPath, [cli, 'run', '--dry-run', '--json'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 90000 });
    assert.equal(dry.status, 0, dry.stderr);
    const report = JSON.parse(dry.stdout);
    assert.ok(report.observation.checks.length >= 28);
    assert.ok(report.observation.checks.some((c) => c.name === 'package_metadata' && c.ok));
    assert.ok(report.observation.checks.some((c) => c.name === 'dependabot_config' && c.ok));
    assert.equal(report.observation.checks_ok + report.observation.checks_failed, report.observation.checks.length);
    for (const row of report.candidates) assert.equal(typeof row.fast_rate, 'number');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// --- Real cycle and browser -------------------------------------------------

test('the real cycle repairs the package metadata and Dependabot config and saves the observation', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const data = JSON.parse(fs.readFileSync(path.join(tmp, 'package.json'), 'utf8'));
    data.license = 'Apache-2.0';
    data.private = false;
    writePackage(tmp, data);
    fs.unlinkSync(path.join(tmp, '.github', 'dependabot.yml'));
    const env = agent.nodeEnv({ root: tmp });
    const first = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-31T03:00:00Z' });
    assert.equal(first.chosen.kind, 'fix_package_metadata');
    assert.equal(first.result.ok, true);
    assert.equal(first.result.changed, true);
    assert.equal(first.result.detail, 'Set the package metadata.');
    assert.equal(first.report_line, 'agent: Fix the package metadata · hit rate 100% (1/1) · 0 blocked');
    const pkgNow = JSON.parse(fs.readFileSync(path.join(tmp, 'package.json'), 'utf8'));
    assert.equal(pkgNow.license, 'MIT');
    assert.equal(pkgNow.private, true);
    const second = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-31T03:01:00Z' });
    assert.equal(second.chosen.kind, 'create_dependabot_config');
    assert.equal(second.result.ok, true);
    assert.equal(second.result.changed, true);
    assert.equal(second.result.detail, 'Created .github/dependabot.yml.');
    assert.equal(second.report_line, 'agent: Create the Dependabot config · hit rate 100% (2/2) · 0 blocked');
    assert.equal(fs.readFileSync(path.join(tmp, '.github', 'dependabot.yml'), 'utf8'), agent.DEPENDABOT_YAML);
    const third = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-31T03:02:00Z' });
    assert.equal(third.chosen.kind, 'save_observation');
    assert.equal(third.result.ok, true);
    assert.equal(third.result.changed, true);
    assert.equal(third.report_line, 'agent: Save the latest observation snapshot · hit rate 100% (3/3) · 0 blocked');
    const saved = JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'observation.json'), 'utf8'));
    assert.equal(saved.checks.find((c) => c.name === 'package_metadata').ok, true);
    assert.equal(saved.checks.find((c) => c.name === 'dependabot_config').ok, true);
    assert.equal(saved.checks.find((c) => c.name === 'observation_current').ok, true);
    assert.equal(saved.checks_ok, saved.checks.length);
    assert.equal(saved.checks_failed, 0);
    const fourth = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-31T03:03:00Z' });
    assert.equal(fourth.chosen.kind, 'save_observation');
    assert.equal(fourth.result.changed, false, 'a clean snapshot stays the same');
    assert.equal(fourth.report_line, 'agent: Save the latest observation snapshot · hit rate 100% (4/4) · 0 blocked');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('the browser environment keeps the shared line and exposes the fast rate', () => {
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
  assert.equal(typeof status.per_kind.repair_memory.fast_rate, 'number');
  assert.equal(typeof status.per_kind.repair_memory.contexts.memory.fast_rate, 'number');
  assert.equal(status.per_kind.repair_memory.best_win_streak, 1);
  const second = agent.run_cycle({ env, version: '1.98.0', now: '2026-12-31T03:01:00Z' });
  assert.equal(second.chosen.kind, 'save_observation');
  assert.equal(second.report_line, 'agent: Save the latest observation snapshot · hit rate 33% (2/6) · 0 blocked');
  const third = agent.run_cycle({ env, version: '1.98.0', now: '2026-12-31T03:02:00Z' });
  assert.equal(third.chosen.kind, 'save_observation');
  assert.equal(third.report_line, 'agent: Save the latest observation snapshot · hit rate 43% (3/7) · 0 blocked');
  const status3 = agent.status({ env });
  assert.equal(status3.per_kind.save_observation.best_win_streak, 2);
  assert.ok(status3.per_kind.save_observation.fast_rate > status3.per_kind.save_observation.weighted_rate);
});

// --- Repo health ------------------------------------------------------------

test('the real repo package metadata and Dependabot config are observed', () => {
  const env = agent.nodeEnv({ root });
  const count = Number((/npm test\s+#\s+(\d+) tests, no dependencies/.exec(readme) || [])[1] || 0);
  const obs = env.observe({ runTests: false, ci: false, tests: { total: count, passed: count, failed: 0, skipped: 0, command: agent.TEST_COMMAND } });
  assert.ok(obs.checks.length >= 28);
  const failed = obs.checks.filter((check) => !check.ok);
  assert.deepEqual(failed, [], 'all repo checks pass: ' + JSON.stringify(failed));
  assert.equal(obs.checks_ok, obs.checks.length);
  assert.equal(obs.checks_failed, 0);
  const metadata = obs.checks.find((c) => c.name === 'package_metadata');
  assert.ok(metadata && metadata.ok, 'the package metadata passes');
  assert.equal(metadata.detail, 'package.json has the MIT license and is private.');
  const dependabot = obs.checks.find((c) => c.name === 'dependabot_config');
  assert.ok(dependabot && dependabot.ok, 'the Dependabot config passes');
  assert.equal(dependabot.detail, '.github/dependabot.yml checks npm weekly.');
});

test('the docs, package, lockfile and built bundle agree on 1.98.0', () => {
  assert.equal(pkg.version, '1.98.0');
  assert.equal(pkg.license, 'MIT');
  assert.equal(pkg.private, true);
  assert.equal(lock.version, '1.98.0');
  assert.equal(lock.packages[''].version, '1.98.0');
  assert.match(built, /\/\/ @version\s+1\.98\.0\b/);
  assert.match(meta, /\/\/ @version\s+1\.98\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.98.0';"));
  assert.match(changelog, /^## 1\.98\.0 - \d{4}-\d{2}-\d{2}$/m);
  for (const word of ['package_metadata', 'fix_package_metadata', 'dependabot_config', 'create_dependabot_config', 'single_try_action', 'fast_rate']) {
    assert.ok(changelog.includes(word), 'the changelog mentions ' + word);
  }
  assert.ok(readme.includes('1.98.0'));
  for (const word of ['package_metadata', 'fix_package_metadata', 'dependabot_config', 'create_dependabot_config', 'single_try_action', 'fast_rate']) {
    assert.ok(readme.includes(word), 'the README mentions ' + word);
  }
  assert.ok(readme.includes('docs/ROUND156.md'));
  assert.ok(readme.includes('docs/research/round-1.98.0.md'));
  assert.ok(verify.includes('## 110. '));
  assert.ok(verify.includes('(1.98.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND156.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.98.0.md')));
  assert.ok(fs.existsSync(path.join(root, '.github', 'dependabot.yml')));
  assert.equal(pkg.scripts['test:round156'], 'node tools/round156-check.js');
  const pins = [
    'function packageMetadataCheck(',
    'function dependabotCheck(',
    'DEPENDABOT_YAML',
    'function fastRate(',
    'Fix the package metadata',
    'Create the Dependabot config',
    'single_try_action',
    'fast_rate',
  ];
  for (const pin of pins) assert.ok(built.includes(pin), pin + ' is in the built bundle');
});

test('the real repo passes every agent check including the new checks', () => {
  const env = agent.nodeEnv({ root });
  const count = Number((/npm test\s+#\s+(\d+) tests, no dependencies/.exec(readme) || [])[1] || 0);
  assert.ok(count > 1150, 'README.md shows the real test count');
  const obs = env.observe({ runTests: false, ci: false, tests: { total: count, passed: count, failed: 0, skipped: 0, command: agent.TEST_COMMAND } });
  assert.equal(obs.version, '1.98.0');
  assert.ok(Array.isArray(obs.checks) && obs.checks.length >= 28);
  const failed = obs.checks.filter((check) => !check.ok);
  assert.deepEqual(failed, [], 'all repo checks pass: ' + JSON.stringify(failed));
  for (const name of ['package_metadata', 'dependabot_config', 'readme_license', 'package_engines', 'contributing_guide', 'gitignore', 'license_file', 'docs_index', 'changelog_entry', 'security_policy', 'ci_workflow']) {
    assert.ok(obs.checks.some((check) => check.name === name), name + ' is observed');
  }
  assert.match(obs.tests_signature, /^[0-9a-f]{64}$/);
  const observation = JSON.parse(fs.readFileSync(path.join(root, '.agent', 'observation.json'), 'utf8'));
  assert.equal(observation.version, '1.98.0');
  assert.equal(observation.tests_signature, obs.tests_signature);
  assert.equal(observation.checks.find((check) => check.name === 'observation_current').ok, true);
  assert.equal(observation.checks.find((check) => check.name === 'package_metadata').ok, true);
  assert.equal(observation.checks.find((check) => check.name === 'dependabot_config').ok, true);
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
    assert.ok('fast_rate' in status.per_kind[kind], kind + ' has a fast rate');
    assert.ok('best_win_streak' in status.per_kind[kind], kind + ' has a best win streak');
    assert.ok('win_streak' in status.per_kind[kind], kind + ' has a win streak');
    for (const ctx of Object.keys(status.per_kind[kind].contexts)) {
      assert.ok('fast_rate' in status.per_kind[kind].contexts[ctx], kind + '/' + ctx + ' has a fast rate');
      assert.ok('best_win_streak' in status.per_kind[kind].contexts[ctx], kind + '/' + ctx + ' has a best win streak');
    }
  }
});
