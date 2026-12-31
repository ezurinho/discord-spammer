'use strict';

// Round 157: time-aware repo agent. It proves the README install check and
// action, the medium-confidence exploration rule, the time-aware status, the
// CLI output, the real cycle and the new observation check.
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

const FAKE_TESTS = { total: 1260, passed: 1260, failed: 0, skipped: 0, command: 'node --test tests/*.test.js' };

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
    { name: 'readme_install', ok: true, detail: 'ok' },
    { name: 'package_engines', ok: true, detail: 'ok' },
    { name: 'package_metadata', ok: true, detail: 'ok' },
    { name: 'dependabot_config', ok: true, detail: 'ok' },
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
    version: '1.99.0',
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
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-agent157-'));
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

function removeInstall(text) {
  return text.replace(/\n## Install\n[\s\S]*?(?=\n## Updates\n)/, '');
}

// --- Helpers and new check -------------------------------------------------

test('the new helpers are exported and the README install rule is strict', () => {
  assert.ok(agent.README_INSTALL_MD.includes('## Install'));
  assert.ok(agent.README_INSTALL_MD.includes('Tampermonkey'));
  assert.ok(agent.README_INSTALL_MD.includes('discord-spammer.user.js'));
  assert.equal(agent.MEDIUM_TRY_AFTER_TRIES, 12);
  assert.equal(agent.MEDIUM_CONFIDENCE_MIN_TRIES, 3);
  assert.equal(agent.MEDIUM_CONFIDENCE_MAX_TRIES, 8);
  assert.equal(agent.MEDIUM_FAST_MIN, 0.75);
  assert.equal(agent.MEDIUM_SCORE_RATIO, 0.5);
  assert.equal(typeof agent.readmeInstallCheck, 'function');
  assert.equal(typeof agent.readmeInstallSection, 'function');
  assert.equal(agent.readmeInstallCheck(null).detail, 'README.md is missing: ## Install');
  assert.equal(agent.readmeInstallCheck('## Install\n\nStep 1\n').detail, 'README.md install section is missing: Tampermonkey, discord-spammer.user.js.');
  assert.equal(agent.readmeInstallCheck('## Install\n\nTampermonkey\n').detail, 'README.md install section is missing: discord-spammer.user.js.');
  assert.equal(agent.readmeInstallCheck(agent.README_INSTALL_MD).ok, true);
  assert.equal(agent.readmeInstallCheck(agent.README_INSTALL_MD).detail, 'README.md has the install steps.');
  assert.equal(agent.readmeInstallCheck(readme).ok, true);
  assert.equal(agent.readmeInstallCheck(readme).detail, 'README.md has the install steps.');
});

test('readme_install finds a missing or weak section and fix_readme_install repairs it', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const env = agent.nodeEnv({ root: tmp });
    const file = path.join(tmp, 'README.md');
    const full = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, removeInstall(full), 'utf8');
    const before = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    const check = before.checks.find((c) => c.name === 'readme_install');
    assert.equal(check.ok, false);
    assert.equal(check.detail, 'README.md is missing: ## Install');
    const row = agent.decide(before, { memory: agent.makeMemory() }).find((c) => c.kind === 'fix_readme_install');
    assert.ok(row, 'the README install action is a candidate');
    assert.equal(row.base, 0.65);
    assert.equal(row.context, 'readme');
    assert.equal(row.title, 'Fix the README install steps');
    const dry = agent.act(row, { env, dryRun: true, observation: before });
    assert.equal(dry.ok, true);
    assert.equal(dry.changed, true);
    assert.equal(dry.detail, 'Would add the README install steps.');
    assert.equal(fs.readFileSync(file, 'utf8').includes('\n## Install\n'), false, 'dry-run writes nothing');
    const done = agent.act(row, { env, observation: before });
    assert.equal(done.ok, true);
    assert.equal(done.changed, true);
    assert.equal(done.detail, 'Added the README install steps.');
    const text = fs.readFileSync(file, 'utf8');
    assert.ok(text.includes(agent.README_INSTALL_MD.replace(/\n$/, '')));
    assert.ok(text.indexOf('## Install') < text.indexOf('## Updates'));
    assert.ok(text.includes('## License'));
    assert.equal(agent.act(row, { env }).changed, false);
    assert.equal(agent.act(row, { env }).detail, 'README.md already has the install steps.');
    const after = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(after.checks.find((c) => c.name === 'readme_install').ok, true);
    assert.equal(after.checks.find((c) => c.name === 'readme_install').detail, 'README.md has the install steps.');

    fs.writeFileSync(file, full.replace(/\n## Install\n[\s\S]*?(?=\n## Updates\n)/, '\n## Install\n\nOld words.\n'), 'utf8');
    const weak = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(weak.checks.find((c) => c.name === 'readme_install').detail, 'README.md install section is missing: Tampermonkey, discord-spammer.user.js.');
    const dryFix = agent.act(row, { env, dryRun: true, observation: weak });
    assert.equal(dryFix.detail, 'Would fix the README install steps.');
    const fixed = agent.act(row, { env, observation: weak });
    assert.equal(fixed.ok, true);
    assert.equal(fixed.changed, true);
    assert.equal(fixed.detail, 'Fixed the README install steps.');
    assert.ok(fs.readFileSync(file, 'utf8').includes(agent.README_INSTALL_MD.replace(/\n$/, '')));

    fs.writeFileSync(file, '# X\n\nText.\n\n## License\n\nMIT\n', 'utf8');
    const licenseFix = agent.act(row, { env });
    assert.equal(licenseFix.ok, true);
    const withLicense = fs.readFileSync(file, 'utf8');
    assert.ok(withLicense.indexOf('## Install') < withLicense.indexOf('## License'));
    fs.writeFileSync(file, '# X\n\nText.\n', 'utf8');
    const appendFix = agent.act(row, { env });
    assert.equal(appendFix.ok, true);
    assert.ok(fs.readFileSync(file, 'utf8').includes('## Install'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// --- Rules and learning ----------------------------------------------------

test('the agent gives a medium-confidence action one try when the top action is well tried', () => {
  const obs = makeObservation({ failing: ['version_sync', 'docs_index'] });
  const memory = memoryWithHistory([
    ...historyFor('sync_versions', 'versions', [true, true, true, true, true, true, true, true, true, true, true, true], 0),
    ...historyFor('fix_docs_index', 'readme', [true, true, true], 20),
    ...historyFor('save_observation', 'observation', [true], 30),
  ]);
  const now = '2026-12-31T02:30:00Z';
  const candidates = agent.decide(obs, { memory, now });
  assert.equal(candidates[0].kind, 'sync_versions', 'the well tried action is still on top');
  const medium = candidates.find((candidate) => candidate.kind === 'fix_docs_index');
  assert.equal(agent.kindTries(memory, 'fix_docs_index'), 3);
  assert.ok(medium.fast_rate > 0.9, 'three wins keep the fast rate high: ' + medium.fast_rate);
  const env = agent.memoryEnv(memory, {
    observation: obs,
    act: (candidate) => ({ ok: true, changed: true, detail: 'did ' + candidate.kind }),
  });
  const report = agent.run_cycle({ env, now: '2026-12-31T02:31:00Z' });
  assert.equal(report.chosen.kind, 'fix_docs_index');
  assert.equal(report.chosen.explored, true);
  assert.equal(report.chosen.explore_reason, 'medium_confidence_action');
  assert.equal(report.explored, true);
  assert.equal(report.explore_reason, 'medium_confidence_action');
  assert.equal(report.result.ok, true);
});

test('the medium-confidence rule keeps the top action when the action is new, weak, failing, full or untried', () => {
  const now = '2026-12-31T02:32:00Z';
  function run(obs, entries) {
    const memory = memoryWithHistory(entries);
    const env = agent.memoryEnv(memory, {
      observation: obs,
      act: (candidate) => ({ ok: true, changed: true, detail: 'did ' + candidate.kind }),
    });
    return agent.run_cycle({ env, now });
  }
  const fresh = run(makeObservation({ failing: ['version_sync', 'docs_index'] }), [
    ...historyFor('sync_versions', 'versions', [true, true, true, true, true, true, true, true, true, true, true], 0),
    ...historyFor('fix_docs_index', 'readme', [true, true, true], 20),
    ...historyFor('save_observation', 'observation', [true], 30),
  ]);
  assert.equal(fresh.chosen.kind, 'sync_versions', 'eleven tries are not enough for the medium rule');
  assert.equal(fresh.explored, false);
  assert.equal(fresh.explore_reason, '');

  const weak = run(makeObservation({ failing: ['version_sync', 'package_scripts'] }), [
    ...historyFor('sync_versions', 'versions', [true, true, true, true, true, true, true, true, true, true, true, true], 0),
    ...historyFor('sync_package_scripts', 'package', [true, true, true], 20),
    ...historyFor('save_observation', 'observation', [true], 30),
  ]);
  assert.equal(weak.chosen.kind, 'sync_versions', 'sync_package_scripts has a base below 0.6');
  assert.equal(weak.explored, false);

  const lowFast = run(makeObservation({ failing: ['version_sync', 'docs_index'] }), [
    ...historyFor('sync_versions', 'versions', [true, true, true, true, true, true, true, true, true, true, true, true], 0),
    ...historyFor('fix_docs_index', 'readme', [false, false, true], 20),
    ...historyFor('save_observation', 'observation', [true], 30),
  ]);
  assert.equal(lowFast.chosen.kind, 'sync_versions', 'a low fast rate keeps the top action');
  assert.equal(lowFast.explored, false);

  const full = run(makeObservation({ failing: ['version_sync', 'docs_index'] }), [
    ...historyFor('sync_versions', 'versions', [true, true, true, true, true, true, true, true, true, true, true, true], 0),
    ...historyFor('fix_docs_index', 'readme', [true, true, true, true, true, true, true, true], 20),
    ...historyFor('save_observation', 'observation', [true], 40),
  ]);
  assert.equal(full.chosen.kind, 'sync_versions', 'eight tries leave the medium band');
  assert.equal(full.explored, false);

  const untried = run(makeObservation({ failing: ['version_sync', 'docs_index', 'package_scripts'] }), [
    ...historyFor('sync_versions', 'versions', [true, true, true, true, true, true, true, true, true, true, true, true], 0),
    ...historyFor('fix_docs_index', 'readme', [true, true, true], 20),
    ...historyFor('save_observation', 'observation', [true], 30),
  ]);
  assert.equal(untried.chosen.kind, 'sync_package_scripts', 'the untried rule runs before the medium rule');
  assert.equal(untried.chosen.explore_reason, 'untried_action');

  const single = run(makeObservation({ failing: ['version_sync', 'docs_index', 'readme_agent'] }), [
    ...historyFor('sync_versions', 'versions', [true, true, true, true, true, true, true, true, true, true, true, true], 0),
    ...historyFor('fix_docs_index', 'readme', [true, true, true], 20),
    ...historyFor('fix_readme_agent_section', 'readme', [true], 25),
    ...historyFor('save_observation', 'observation', [true], 30),
  ]);
  assert.equal(single.chosen.kind, 'fix_readme_agent_section', 'the single-try rule runs before the medium rule');
  assert.equal(single.chosen.explore_reason, 'single_try_action');
});

test('the medium-confidence rule skips a blocked action and wakes after the cooldown', () => {
  const obs = makeObservation({ failing: ['version_sync', 'docs_index'] });
  const now = '2026-12-31T03:00:00Z';
  const base = memoryWithHistory([
    ...historyFor('sync_versions', 'versions', [true, true, true, true, true, true, true, true, true, true, true, true], 0),
    ...historyFor('fix_docs_index', 'readme', [true, true, true], 20),
    ...historyFor('save_observation', 'observation', [true], 30),
  ]);
  const blocked = JSON.parse(JSON.stringify(base));
  blocked.blocked = [{ kind: 'fix_docs_index', context: 'readme', failures: 2, since: '2026-12-31T00:00:00Z' }];
  const blockedEnv = agent.memoryEnv(blocked, {
    observation: obs,
    act: (candidate) => ({ ok: true, changed: true, detail: 'did ' + candidate.kind }),
  });
  const skip = agent.run_cycle({ env: blockedEnv, now });
  assert.equal(skip.chosen.kind, 'sync_versions', 'a blocked medium action stays out');
  assert.equal(skip.explored, false);
  assert.ok(skip.skipped_blocked.includes('fix_docs_index:readme'));
  assert.equal(skip.candidates.find((candidate) => candidate.kind === 'fix_docs_index').blocked, true);

  const expired = JSON.parse(JSON.stringify(base));
  expired.blocked = [{ kind: 'fix_docs_index', context: 'readme', failures: 2, since: '2026-12-29T00:00:00Z' }];
  const expiredEnv = agent.memoryEnv(expired, {
    observation: obs,
    act: (candidate) => ({ ok: true, changed: true, detail: 'did ' + candidate.kind }),
  });
  const wake = agent.run_cycle({ env: expiredEnv, now });
  assert.equal(wake.chosen.kind, 'fix_docs_index', 'an expired block lets the medium rule run');
  assert.equal(wake.chosen.explore_reason, 'medium_confidence_action');
});

// --- Status, CLI and real cycle -------------------------------------------

test('time-aware status fades old rates and keeps the default numbers without a clock', () => {
  const memory = memoryWithHistory(historyFor('fix_docs_index', 'readme', [true, true, true, false, true]));
  const plain = agent.status({ memory });
  assert.equal(plain.time_aware, false);
  assert.equal(plain.medium_try_after_tries, 12);
  assert.equal(plain.medium_confidence_min_tries, 3);
  assert.equal(plain.medium_confidence_max_tries, 8);
  assert.equal(plain.medium_fast_min, 0.75);
  assert.equal(plain.medium_score_ratio, 0.5);
  assert.ok(Math.abs(plain.per_kind.fix_docs_index.fast_rate - 0.75488) < 1e-9);
  assert.ok(Math.abs(plain.per_kind.fix_docs_index.contexts.readme.fast_rate - 0.75488) < 1e-9);
  const oldWeighted = plain.per_kind.fix_docs_index.weighted_rate;
  const oldFast = plain.per_kind.fix_docs_index.fast_rate;
  const oldCtxWeighted = plain.per_kind.fix_docs_index.contexts.readme.weighted_rate;
  const oldCtxFast = plain.per_kind.fix_docs_index.contexts.readme.fast_rate;
  const oldCtx = agent.contextStats(memory, 'fix_docs_index');

  const later = '2027-02-01T00:00:00Z';
  const clocked = agent.status({ memory, now: later });
  assert.equal(clocked.time_aware, true);
  const newWeighted = clocked.per_kind.fix_docs_index.weighted_rate;
  const newFast = clocked.per_kind.fix_docs_index.fast_rate;
  const newCtxWeighted = clocked.per_kind.fix_docs_index.contexts.readme.weighted_rate;
  const newCtxFast = clocked.per_kind.fix_docs_index.contexts.readme.fast_rate;
  assert.notEqual(newWeighted, oldWeighted);
  assert.notEqual(newFast, oldFast);
  assert.notEqual(newCtxWeighted, oldCtxWeighted);
  assert.notEqual(newCtxFast, oldCtxFast);
  assert.ok(Math.abs(newWeighted - 0.5) < Math.abs(oldWeighted - 0.5), 'old results fade toward the prior');
  assert.ok(Math.abs(newFast - 0.5) < Math.abs(oldFast - 0.5), 'old fast results fade toward the prior');
  assert.ok(Math.abs(newCtxWeighted - 0.5) < Math.abs(oldCtxWeighted - 0.5));
  assert.ok(Math.abs(newCtxFast - 0.5) < Math.abs(oldCtxFast - 0.5));
  const newCtx = agent.contextStats(memory, 'fix_docs_index', later);
  assert.notEqual(newCtx.readme.weighted_rate, oldCtx.readme.weighted_rate);
  assert.notEqual(newCtx.readme.fast_rate, oldCtx.readme.fast_rate);
});

test('status and the CLI show the medium fields, the time-aware flag and the new check', () => {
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
    fs.writeFileSync(path.join(tmp, 'result.json'), JSON.stringify(FAKE_TESTS), 'utf8');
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
    assert.equal(status.time_aware, false);
    assert.equal(status.medium_try_after_tries, 12);
    assert.equal(status.medium_confidence_min_tries, 3);
    assert.equal(status.medium_confidence_max_tries, 8);
    assert.equal(status.medium_fast_min, 0.75);
    assert.equal(status.medium_score_ratio, 0.5);

    const dry = spawnSync(process.execPath, [cli, 'run', '--dry-run', '--json', '--tests-json', 'result.json'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 90000 });
    assert.equal(dry.status, 0, dry.stderr);
    const report = JSON.parse(dry.stdout);
    assert.ok(report.observation.checks.length >= 29);
    assert.ok(report.observation.checks.some((c) => c.name === 'readme_install' && c.ok));
    assert.equal(report.observation.checks_ok + report.observation.checks_failed, report.observation.checks.length);
    for (const row of report.candidates) assert.equal(typeof row.fast_rate, 'number');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('the real cycle repairs the README install steps and saves the observation', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const file = path.join(tmp, 'README.md');
    fs.writeFileSync(file, removeInstall(fs.readFileSync(file, 'utf8')), 'utf8');
    const env = agent.nodeEnv({ root: tmp });
    const first = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-31T03:00:00Z' });
    assert.equal(first.chosen.kind, 'fix_readme_install');
    assert.equal(first.result.ok, true);
    assert.equal(first.result.changed, true);
    assert.equal(first.result.detail, 'Added the README install steps.');
    assert.equal(first.report_line, 'agent: Fix the README install steps · hit rate 100% (1/1) · 0 blocked');
    const fixed = fs.readFileSync(file, 'utf8');
    assert.ok(fixed.includes(agent.README_INSTALL_MD.replace(/\n$/, '')));
    assert.ok(fixed.indexOf('## Install') < fixed.indexOf('## Updates'));
    const second = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-31T03:01:00Z' });
    assert.equal(second.chosen.kind, 'save_observation');
    assert.equal(second.result.ok, true);
    assert.equal(second.result.changed, true);
    assert.equal(second.report_line, 'agent: Save the latest observation snapshot · hit rate 100% (2/2) · 0 blocked');
    const saved = JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'observation.json'), 'utf8'));
    assert.equal(saved.checks.find((c) => c.name === 'readme_install').ok, true);
    assert.equal(saved.checks.find((c) => c.name === 'observation_current').ok, true);
    assert.equal(saved.checks_ok, saved.checks.length);
    assert.equal(saved.checks_failed, 0);
    const third = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-31T03:02:00Z' });
    assert.equal(third.chosen.kind, 'save_observation');
    assert.equal(third.result.changed, false, 'a clean snapshot stays the same');
    assert.equal(third.report_line, 'agent: Save the latest observation snapshot · hit rate 100% (3/3) · 0 blocked');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('the browser environment keeps the shared line and exposes time-aware status', () => {
  const store = new Map();
  const storage = {
    getItem(key) { return store.has(key) ? store.get(key) : null; },
    setItem(key, value) { store.set(key, String(value)); },
    removeItem(key) { store.delete(key); },
  };
  const doc = {
    querySelector(selector) {
      if (selector === '#discord-spammer-host .shell .sub') return { textContent: 'v1.99.0 · made by ezur' };
      if (selector === '#discord-spammer-host .shell') return { textContent: 'DISCORD SPAMMER v1.99.0 REPO AGENT run agent agent: ready' };
      return null;
    },
  };
  const env = agent.browserEnv({ version: '1.99.0', storage, document: doc });
  const broken = {
    version: 1,
    stats: { save_observation: { wins: 0, losses: 0, tries: 4, last: '2026-12-30T20:00:00Z' } },
    blocked: [],
    history: [],
  };
  storage.setItem('ds.agent.v1', JSON.stringify(broken));
  const report = agent.run_cycle({ env, version: '1.99.0', now: '2026-12-31T03:00:00Z' });
  assert.equal(report.chosen.kind, 'repair_memory');
  assert.equal(report.report_line, 'agent: Repair the agent memory · hit rate 20% (1/5) · 0 blocked');
  const status = agent.status({ env });
  assert.equal(status.time_aware, false);
  assert.equal(typeof status.per_kind.repair_memory.fast_rate, 'number');
  assert.equal(typeof status.per_kind.repair_memory.contexts.memory.fast_rate, 'number');
  assert.equal(status.per_kind.repair_memory.best_win_streak, 1);
  const clocked = agent.status({ env, now: '2027-02-01T00:00:00Z' });
  assert.equal(clocked.time_aware, true);
  assert.equal(typeof clocked.per_kind.repair_memory.fast_rate, 'number');
  const second = agent.run_cycle({ env, version: '1.99.0', now: '2026-12-31T03:01:00Z' });
  assert.equal(second.chosen.kind, 'save_observation');
  assert.equal(second.report_line, 'agent: Save the latest observation snapshot · hit rate 33% (2/6) · 0 blocked');
  const third = agent.run_cycle({ env, version: '1.99.0', now: '2026-12-31T03:02:00Z' });
  assert.equal(third.chosen.kind, 'save_observation');
  assert.equal(third.report_line, 'agent: Save the latest observation snapshot · hit rate 43% (3/7) · 0 blocked');
  const status3 = agent.status({ env });
  assert.equal(status3.per_kind.save_observation.best_win_streak, 2);
  assert.ok(status3.per_kind.save_observation.fast_rate > status3.per_kind.save_observation.weighted_rate);
  assert.match(status3.report_line, /^agent: .+ · hit rate \d+% \(\d+\/\d+\) · \d+ blocked$/);
});

// --- Repo health ------------------------------------------------------------

test('the real repo README install steps are observed', () => {
  const env = agent.nodeEnv({ root });
  const count = Number((/npm test\s+#\s+(\d+) tests, no dependencies/.exec(readme) || [])[1] || 0);
  const obs = env.observe({ runTests: false, ci: false, tests: { total: count, passed: count, failed: 0, skipped: 0, command: agent.TEST_COMMAND } });
  assert.ok(obs.checks.length >= 29);
  const install = obs.checks.find((c) => c.name === 'readme_install');
  assert.ok(install && install.ok, 'the README install steps pass');
  assert.equal(install.detail, 'README.md has the install steps.');
  assert.ok(readme.includes('## Install'));
  assert.ok(readme.includes('Tampermonkey'));
  assert.ok(readme.includes('discord-spammer.user.js'));
});

test('the docs, package, lockfile and built bundle agree on 1.99.0', () => {
  assert.equal(pkg.version, '1.99.0');
  assert.equal(pkg.license, 'MIT');
  assert.equal(pkg.private, true);
  assert.equal(lock.version, '1.99.0');
  assert.equal(lock.packages[''].version, '1.99.0');
  assert.match(built, /\/\/ @version\s+1\.99\.0\b/);
  assert.match(meta, /\/\/ @version\s+1\.99\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.99.0';"));
  assert.match(changelog, /^## 1\.99\.0 - \d{4}-\d{2}-\d{2}$/m);
  for (const word of ['readme_install', 'fix_readme_install', 'medium_confidence_action', 'time_aware']) {
    assert.ok(changelog.includes(word), 'the changelog mentions ' + word);
  }
  assert.ok(readme.includes('1.99.0'));
  for (const word of ['readme_install', 'fix_readme_install', 'medium_confidence_action', 'time_aware']) {
    assert.ok(readme.includes(word), 'the README mentions ' + word);
  }
  assert.ok(readme.includes('docs/ROUND157.md'));
  assert.ok(readme.includes('docs/research/round-1.99.0.md'));
  assert.ok(verify.includes('## 111. '));
  assert.ok(verify.includes('(1.99.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND157.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.99.0.md')));
  assert.ok(fs.existsSync(path.join(root, '.github', 'dependabot.yml')));
  assert.equal(pkg.scripts['test:round156'], 'node tools/round156-check.js');
  const pins = [
    'function readmeInstallCheck(',
    'function readmeInstallSection(',
    'README_INSTALL_MD',
    'Fix the README install steps',
    'medium_confidence_action',
    'medium_try_after_tries',
    'time_aware',
  ];
  for (const pin of pins) assert.ok(built.includes(pin), pin + ' is in the built bundle');
});

test('the real repo passes every agent check including the new check', () => {
  const env = agent.nodeEnv({ root });
  const count = Number((/npm test\s+#\s+(\d+) tests, no dependencies/.exec(readme) || [])[1] || 0);
  assert.ok(count > 1200, 'README.md shows the real test count');
  const obs = env.observe({ runTests: false, ci: false, tests: { total: count, passed: count, failed: 0, skipped: 0, command: agent.TEST_COMMAND } });
  assert.equal(obs.version, '1.99.0');
  assert.ok(Array.isArray(obs.checks) && obs.checks.length >= 29);
  const failed = obs.checks.filter((check) => !check.ok);
  assert.deepEqual(failed, [], 'all repo checks pass: ' + JSON.stringify(failed));
  for (const name of ['readme_install', 'readme_license', 'package_metadata', 'dependabot_config', 'package_engines', 'contributing_guide', 'gitignore', 'license_file', 'docs_index', 'changelog_entry', 'security_policy', 'ci_workflow']) {
    assert.ok(obs.checks.some((check) => check.name === name), name + ' is observed');
  }
  assert.match(obs.tests_signature, /^[0-9a-f]{64}$/);
  const observation = JSON.parse(fs.readFileSync(path.join(root, '.agent', 'observation.json'), 'utf8'));
  assert.equal(observation.version, '1.99.0');
  assert.equal(observation.tests_signature, obs.tests_signature);
  assert.equal(observation.checks.find((check) => check.name === 'observation_current').ok, true);
  assert.equal(observation.checks.find((check) => check.name === 'readme_install').ok, true);
  assert.equal(observation.checks_ok, observation.checks.filter((check) => check.ok).length);
  assert.equal(observation.checks_failed, observation.checks.filter((check) => !check.ok).length);
  assert.equal(observation.checks_ok + observation.checks_failed, observation.checks.length);
  const memory = JSON.parse(fs.readFileSync(path.join(root, '.agent', 'memory.json'), 'utf8'));
  assert.equal(agent.memoryValid(memory).ok, true);
  assert.equal(agent.memoryConsistency(memory).ok, true);
  assert.ok(memory.history.length >= 1);
  const status = agent.status({ env });
  assert.match(status.report_line, /^agent: .+ · hit rate \d+% \(\d+\/\d+\) · \d+ blocked$/);
  assert.equal(status.time_aware, false);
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
