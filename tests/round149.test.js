'use strict';

// Round 149: sharper repo agent. It proves the streak penalty, the time-aware
// recency decay, the context stats, exploring an untried lower action when the
// top one is well tried, the new checks and actions (docs_stale, package_scripts,
// blocks_fresh), the shared read cache, the git signal, the CLI output and the
// real cycle.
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

const FAKE_TESTS = { total: 1113, passed: 1113, failed: 0, skipped: 0, command: 'node --test tests/*.test.js' };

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
    { name: 'observation_current', ok: true, detail: 'ok' },
    { name: 'agent_clean', ok: true, detail: 'ok' },
    { name: 'blocks_fresh', ok: true, detail: 'ok' },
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
    version: '1.99.0',
    tests: FAKE_TESTS,
    checks,
    ci: { workflow: true, workflowFiles: ['.github/workflows/check.yml'], status: 'unknown', detail: 'test' },
    git: { head: '', branch: '', dirty: false, ahead: 0, behind: 0, detail: 'No git checkout.' },
    errors: [],
    deps: { total: 0, missing: 0, outdated: 0, pinned: 0 },
    timestamp: '2026-12-29T20:00:00.000Z',
  };
}

function copyRepo() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-agent149-'));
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

function historyFor(kind, context, outcomes, day) {
  const stamp = day || '2026-12-29';
  return outcomes.map((ok, i) => ({
    ts: stamp + 'T' + String(20 + Math.floor(i / 60)).padStart(2, '0') + ':' + String(i % 60).padStart(2, '0') + ':00Z',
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

// --- Learning rules ---------------------------------------------------------

test('the new learning constants and helpers are exported and old memory stays valid', () => {
  assert.equal(agent.RECENCY_HALF_LIFE_MS, 7 * 24 * 60 * 60 * 1000);
  assert.equal(agent.STREAK_PENALTY, 0.2);
  assert.equal(agent.EXPLORE_AFTER_TRIES, 5);
  assert.equal(agent.REQUIRED_SCRIPTS.build, 'node tools/build.js');
  assert.equal(agent.REQUIRED_SCRIPTS.agent, 'node tools/agent-cli.mjs run');
  assert.equal(agent.REQUIRED_SCRIPTS['agent:status'], 'node tools/agent-cli.mjs status');
  assert.equal(agent.REQUIRED_SCRIPTS.test, 'node --test tests/*.test.js');
  assert.equal(agent.REQUIRED_SCRIPTS.check, 'node tools/build.js --check && node --check discord-spammer.user.js && node --test tests/*.test.js');
  const old = {
    version: 1,
    stats: { fix_docs_index: { wins: 1, losses: 1, tries: 2, last: '2026-12-29T20:00:00Z' } },
    blocked: [],
    history: [{ ts: '2026-12-29T20:00:00Z', kind: 'fix_docs_index', context: 'readme', score: 0.45, ok: true, detail: 'Done.' }],
  };
  assert.equal(agent.memoryValid(old).ok, true);
  assert.equal(agent.rate(old, 'fix_docs_index'), 0.5);
  assert.equal(agent.kindTries(old, 'fix_docs_index'), 2);
  assert.equal(agent.kindTries(old, 'other'), 0);
  assert.deepEqual(agent.expiredBlocks(old, '2026-12-29T21:00:00Z'), []);
  const summary = agent.summary(old);
  assert.equal(summary.recency_half_life_ms, 7 * 24 * 60 * 60 * 1000);
  assert.equal(summary.streak_penalty, 0.2);
  assert.equal(summary.explore_after_tries, 5);
  assert.equal(summary.per_kind.fix_docs_index.contexts.readme.tries, 1);
});

test('a failure streak lowers the candidate score', () => {
  const entries = historyFor('fix_docs_index', 'readme', [true, true, false, false]);
  const memory = memoryWithHistory(entries);
  const obs = makeObservation({ failing: ['docs_index'] });
  const candidates = agent.decide(obs, { memory });
  const row = candidates.find((candidate) => candidate.kind === 'fix_docs_index');
  assert.equal(row.streak, 2);
  assert.equal(row.score, row.base * (0.25 + 0.75 * row.learned_rate) / (1 + agent.STREAK_PENALTY * 2));
  const save = candidates.find((candidate) => candidate.kind === 'save_observation');
  assert.equal(save.streak, 0);
  assert.equal(save.score, save.base * (0.25 + 0.75 * 0.5));
  const clean = memoryWithHistory(historyFor('fix_docs_index', 'readme', [true, true, true, true]));
  const cleanRow = agent.decide(obs, { memory: clean }).find((candidate) => candidate.kind === 'fix_docs_index');
  assert.equal(cleanRow.streak, 0);
  assert.equal(cleanRow.score, cleanRow.base * (0.25 + 0.75 * cleanRow.learned_rate));
  assert.ok(cleanRow.score > row.score, 'a clean streak beats a failing streak');
});

test('old outcomes fade with the 7 day half-life when a clock is given', () => {
  const recent = memoryWithHistory(historyFor('fix_docs_index', 'readme', [true, true, true], '2026-12-29'));
  const old = memoryWithHistory(historyFor('fix_docs_index', 'readme', [true, true, true], '2026-12-01'));
  const now = '2026-12-29T21:00:00Z';
  const recentNoClock = agent.learnedRate(recent, 'fix_docs_index', 'readme');
  const oldNoClock = agent.learnedRate(old, 'fix_docs_index', 'readme');
  assert.equal(recentNoClock, oldNoClock, 'without a clock the timestamps do not matter');
  const recentNow = agent.learnedRate(recent, 'fix_docs_index', 'readme', now);
  const oldNow = agent.learnedRate(old, 'fix_docs_index', 'readme', now);
  assert.ok(recentNow > 0.85, 'recent wins stay high: ' + recentNow);
  assert.ok(recentNow < recentNoClock, 'even a one hour old win moves a little less');
  assert.ok(oldNow < recentNow, 'old wins count less than recent wins');
  assert.ok(oldNow < 0.6 && oldNow > 0.5, 'old wins fade back toward the prior: ' + oldNow);

  const obs = makeObservation({ failing: ['docs_index'] });
  const oldRow = agent.decide(obs, { memory: old, now }).find((candidate) => candidate.kind === 'fix_docs_index');
  const recentRow = agent.decide(obs, { memory: recent, now }).find((candidate) => candidate.kind === 'fix_docs_index');
  assert.equal(oldRow.learned_rate, oldNow);
  assert.equal(recentRow.learned_rate, recentNow);
  assert.ok(recentRow.score > oldRow.score, 'the score follows the decayed rate');
});

test('status shows per-context stats built from the history', () => {
  const entries = historyFor('fix_docs_index', 'readme', [true, true])
    .concat(historyFor('fix_docs_index', 'other', [false]));
  const memory = memoryWithHistory(entries);
  const summary = agent.summary(memory);
  const kind = summary.per_kind.fix_docs_index;
  assert.equal(kind.contexts.readme.wins, 2);
  assert.equal(kind.contexts.readme.losses, 0);
  assert.equal(kind.contexts.readme.tries, 2);
  assert.equal(kind.contexts.readme.rate, 0.75);
  assert.ok(Math.abs(kind.contexts.readme.weighted_rate - 0.78875) < 1e-9);
  assert.equal(kind.contexts.readme.streak, 0);
  assert.equal(kind.contexts.readme.confidence_label, 'low');
  assert.equal(kind.contexts.other.wins, 0);
  assert.equal(kind.contexts.other.losses, 1);
  assert.equal(kind.contexts.other.rate, 1 / 3);
  assert.equal(kind.contexts.other.weighted_rate, 0.325);
  assert.equal(kind.contexts.other.streak, 1);
  assert.equal(agent.contextStats(memory, 'fix_docs_index').readme.tries, 2);
});

test('an untried lower action is explored when the top action is well tried', () => {
  const entries = historyFor('fix_docs_index', 'readme', [true, true, true, true, true]);
  const memory = memoryWithHistory(entries);
  const obs = makeObservation({ failing: ['docs_index', 'readme_agent'] });
  const candidates = agent.decide(obs, { memory, now: '2026-12-29T21:00:00Z' });
  assert.equal(candidates[0].kind, 'fix_docs_index');
  assert.equal(candidates[1].kind, 'fix_readme_agent_section');
  assert.equal(agent.kindTries(memory, 'fix_docs_index'), 5);

  const env = agent.memoryEnv(memory, {
    observation: obs,
    act: (candidate) => ({ ok: true, changed: true, detail: 'did ' + candidate.kind }),
  });
  const first = agent.run_cycle({ env, now: '2026-12-29T21:01:00Z' });
  assert.equal(first.chosen.kind, 'fix_readme_agent_section');
  assert.equal(first.chosen.explored, true);
  assert.equal(first.chosen.explore_reason, 'untried_action');
  assert.equal(first.explored, true);
  assert.equal(first.explore_reason, 'untried_action');
  assert.equal(first.result.ok, true);

  const second = agent.run_cycle({ env, now: '2026-12-29T21:02:00Z' });
  assert.equal(second.chosen.kind, 'save_observation', 'the last untried action gets one try too');
  assert.equal(second.explore_reason, 'untried_action');

  const third = agent.run_cycle({ env, now: '2026-12-29T21:03:00Z' });
  assert.equal(third.chosen.kind, 'fix_docs_index', 'the well tried top action returns');
  assert.equal(third.chosen.explored, false);
  assert.equal(third.explored, false);

  const four = memoryWithHistory(historyFor('fix_docs_index', 'readme', [true, true, true, true]));
  const fourEnv = agent.memoryEnv(four, { observation: obs });
  const normal = agent.run_cycle({ env: fourEnv, now: '2026-12-29T21:04:00Z' });
  assert.equal(normal.chosen.kind, 'fix_docs_index', 'four tries are not enough to explore');
  assert.equal(normal.explored, false);
});

// --- New checks and actions on a repo copy ---------------------------------

test('docs_stale finds README docs entries without a file and prune_docs_index removes them', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const env = agent.nodeEnv({ root: tmp });
    const clean = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(clean.checks.find((c) => c.name === 'docs_stale').ok, true);
    assert.equal(clean.checks.find((c) => c.name === 'docs_stale').detail, 'No stale docs listed.');

    const file = path.join(tmp, 'README.md');
    fs.appendFileSync(file, '\n- `docs/ROUND999.md`: sources and decisions for a missing round.\n', 'utf8');
    const before = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    const check = before.checks.find((c) => c.name === 'docs_stale');
    assert.equal(check.ok, false);
    assert.equal(check.detail, '1 stale docs listed: docs/ROUND999.md');
    assert.equal(before.checks.find((c) => c.name === 'docs_index').ok, true, 'missing files are not part of docs_index');
    const row = agent.decide(before, { memory: agent.makeMemory() }).find((c) => c.kind === 'prune_docs_index');
    assert.ok(row, 'the prune action is a candidate');
    assert.equal(row.base, 0.6);
    assert.equal(row.context, 'readme');
    const dry = agent.act(row, { env, dryRun: true, observation: before });
    assert.equal(dry.ok, true);
    assert.equal(dry.changed, true);
    assert.equal(dry.detail, 'Would remove 1 stale docs from the README list.');
    assert.ok(fs.readFileSync(file, 'utf8').includes('docs/ROUND999.md'), 'dry-run keeps the README');
    const done = agent.act(row, { env, observation: before });
    assert.equal(done.ok, true);
    assert.equal(done.changed, true);
    assert.equal(done.detail, 'Removed 1 stale docs from the README list.');
    assert.equal(fs.readFileSync(file, 'utf8').includes('docs/ROUND999.md'), false);
    assert.equal(agent.act(row, { env }).changed, false);
    const after = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(after.checks.find((c) => c.name === 'docs_stale').ok, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('package_scripts finds missing or wrong npm scripts and sync_package_scripts fixes them', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const env = agent.nodeEnv({ root: tmp });
    const file = path.join(tmp, 'package.json');
    const pkgData = JSON.parse(fs.readFileSync(file, 'utf8'));
    delete pkgData.scripts['agent:status'];
    pkgData.scripts.test = 'node --test';
    fs.writeFileSync(file, JSON.stringify(pkgData, null, 2) + '\n', 'utf8');
    const before = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    const check = before.checks.find((c) => c.name === 'package_scripts');
    assert.equal(check.ok, false);
    assert.equal(check.detail, 'package.json scripts need: agent:status, test.');
    const row = agent.decide(before, { memory: agent.makeMemory() }).find((c) => c.kind === 'sync_package_scripts');
    assert.ok(row, 'the script sync is a candidate');
    assert.equal(row.base, 0.56);
    assert.equal(row.context, 'package');
    const dry = agent.act(row, { env, dryRun: true, observation: before });
    assert.equal(dry.ok, true);
    assert.equal(dry.changed, true);
    assert.equal(dry.detail, 'Would sync 2 npm script(s) in package.json.');
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).scripts['agent:status'], undefined, 'dry-run writes nothing');
    const done = agent.act(row, { env, observation: before });
    assert.equal(done.ok, true);
    assert.equal(done.changed, true);
    assert.equal(done.detail, 'Synced 2 npm script(s) in package.json.');
    const fixed = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(fixed.scripts['agent:status'], 'node tools/agent-cli.mjs status');
    assert.equal(fixed.scripts.test, 'node --test tests/*.test.js');
    assert.equal(fixed.scripts['test:round148'], 'node tools/round148-check.js', 'other scripts stay');
    assert.equal(agent.act(row, { env }).changed, false);
    const after = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(after.checks.find((c) => c.name === 'package_scripts').ok, true);

    fs.writeFileSync(file, '{broken', 'utf8');
    const bad = agent.act(row, { env });
    assert.equal(bad.ok, false);
    assert.equal(bad.detail, 'package.json is not valid JSON.');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('blocks_fresh finds expired blocks and prune_blocks removes them from memory', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const env = agent.nodeEnv({ root: tmp });
    const memory = {
      version: 1,
      stats: { fix_docs_index: { wins: 0, losses: 2, tries: 2, last: '2026-12-28T10:00:00Z' } },
      blocked: [
        { kind: 'fix_docs_index', context: 'readme', failures: 2, since: '2026-12-28T10:00:00Z' },
        { kind: 'rebuild_bundle', context: 'bundle', failures: 2, since: '2026-12-29T20:00:00Z' },
      ],
      history: historyFor('fix_docs_index', 'readme', [false, false], '2026-12-28'),
    };
    writeMemory(tmp, memory);
    const now = '2026-12-29T21:00:00Z';
    const before = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false, now });
    const check = before.checks.find((c) => c.name === 'blocks_fresh');
    assert.equal(check.ok, false);
    assert.equal(check.detail, '1 expired block(s) in memory.');
    assert.equal(agent.expiredBlocks(memory, now).length, 1);
    const row = agent.decide(before, { memory, now }).find((c) => c.kind === 'prune_blocks');
    assert.ok(row, 'the prune action is a candidate');
    assert.equal(row.base, 0.42);
    assert.equal(row.context, 'memory');
    const dry = agent.act(row, { env, dryRun: true, now, observation: before });
    assert.equal(dry.ok, true);
    assert.equal(dry.changed, true);
    assert.equal(dry.detail, 'Would remove 1 expired block(s) from memory.');
    assert.equal(JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'memory.json'), 'utf8')).blocked.length, 2, 'dry-run keeps memory');
    const done = agent.act(row, { env, now, observation: before });
    assert.equal(done.ok, true);
    assert.equal(done.changed, true);
    assert.equal(done.detail, 'Removed 1 expired block(s) from memory.');
    const saved = JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'memory.json'), 'utf8'));
    assert.equal(saved.blocked.length, 1);
    assert.equal(saved.blocked[0].kind, 'rebuild_bundle', 'an unexpired block stays');
    assert.equal(agent.memoryValid(saved).ok, true);
    assert.equal(agent.act(row, { env, now }).changed, false);
    const after = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false, now });
    assert.equal(after.checks.find((c) => c.name === 'blocks_fresh').ok, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('an expired block for a failing check is retried instead of pruned', () => {
  const memory = {
    version: 1,
    stats: { fix_docs_index: { wins: 0, losses: 2, tries: 2, last: '2026-12-28T10:00:00Z' } },
    blocked: [{ kind: 'fix_docs_index', context: 'readme', failures: 2, since: '2026-12-28T10:00:00Z' }],
    history: historyFor('fix_docs_index', 'readme', [false, false], '2026-12-28'),
  };
  const obs = makeObservation({ failing: ['docs_index', 'blocks_fresh'] });
  const now = '2026-12-29T21:00:00Z';
  const candidates = agent.decide(obs, { memory, now });
  assert.equal(candidates.some((c) => c.kind === 'prune_blocks'), false, 'no prune while the action is needed');
  assert.equal(candidates[0].kind, 'fix_docs_index');
  assert.equal(candidates[0].blocked, false, 'the cooldown is over, so the retry is allowed');
  const env = agent.memoryEnv(memory, {
    observation: obs,
    act: (candidate) => ({ ok: true, changed: true, detail: 'retried ' + candidate.kind }),
  });
  const report = agent.run_cycle({ env, now });
  assert.equal(report.chosen.kind, 'fix_docs_index');
  assert.equal(report.result.ok, true);
  assert.equal(report.memory.blocked.length, 0, 'the success clears the block');
});

// --- Observation: git signal and shared read cache -------------------------

test('observation includes the git state and reads files once per call', () => {
  const env = agent.nodeEnv({ root });
  const obs = env.observe({ runTests: false, ci: false, tests: { total: 10, passed: 10, failed: 0, skipped: 0, command: agent.TEST_COMMAND } });
  assert.equal(typeof obs.git, 'object');
  assert.match(obs.git.head, /^[0-9a-f]{4,}$/, 'the short head sha is read');
  assert.equal(typeof obs.git.branch, 'string');
  assert.equal(typeof obs.git.dirty, 'boolean');
  assert.ok(obs.git.detail.includes(' at '), obs.git.detail);
  const noGit = env.observe({ runTests: false, ci: false, git: false, tests: { total: 10, passed: 10, failed: 0, skipped: 0, command: agent.TEST_COMMAND } });
  assert.equal(noGit.git.detail, 'No git checkout.');
  assert.equal(noGit.git.head, '');

  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const copyEnv = agent.nodeEnv({ root: tmp });
    const clean = copyEnv.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(clean.git.detail, 'No git checkout.');
    assert.equal(clean.checks.find((c) => c.name === 'english').ok, true);
    const file = path.join(tmp, 'README.md');
    const original = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, original + '\n\nesto es una prueba\n', 'utf8');
    const spanish = copyEnv.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(spanish.checks.find((c) => c.name === 'english').ok, false, 'the read cache is per observation, never stale');
    assert.notEqual(spanish.tests_signature, clean.tests_signature, 'the fingerprint sees the change too');
    fs.writeFileSync(file, original, 'utf8');
    const restored = copyEnv.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(restored.checks.find((c) => c.name === 'english').ok, true);
    assert.equal(restored.tests_signature, clean.tests_signature);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('the real cycle fixes the new checks in order and keeps the memory', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    fs.unlinkSync(path.join(tmp, 'docs', 'ROUND146.md'));
    const pkgFile = path.join(tmp, 'package.json');
    const pkgData = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
    delete pkgData.scripts.build;
    fs.writeFileSync(pkgFile, JSON.stringify(pkgData, null, 2) + '\n', 'utf8');
    const memory = {
      version: 1,
      stats: { clean_temp_files: { wins: 0, losses: 2, tries: 2, last: '2026-12-27T10:00:00Z' } },
      blocked: [{ kind: 'clean_temp_files', context: 'agent', failures: 2, since: '2026-12-28T00:00:00Z' }],
      history: [],
    };
    writeMemory(tmp, memory);
    const env = agent.nodeEnv({ root: tmp });
    const first = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-29T21:00:00Z' });
    assert.equal(first.chosen.kind, 'prune_docs_index');
    assert.equal(first.result.ok, true);
    assert.equal(first.result.changed, true);
    assert.equal(fs.readFileSync(path.join(tmp, 'README.md'), 'utf8').includes('docs/ROUND146.md'), false);

    const second = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-29T21:01:00Z' });
    assert.equal(second.chosen.kind, 'sync_package_scripts');
    assert.equal(second.result.ok, true);
    assert.equal(second.result.changed, true);
    assert.equal(JSON.parse(fs.readFileSync(pkgFile, 'utf8')).scripts.build, 'node tools/build.js');

    const third = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-29T21:02:00Z' });
    assert.equal(third.chosen.kind, 'prune_blocks');
    assert.equal(third.result.ok, true);
    assert.equal(third.result.changed, true);
    assert.equal(third.report_line, 'agent: Prune expired agent blocks · hit rate 60% (3/5) · 0 blocked');
    const pruned = JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'memory.json'), 'utf8'));
    assert.equal(pruned.blocked.length, 0, 'the pruned block stays in memory after learn');
    assert.equal(pruned.history[pruned.history.length - 1].kind, 'prune_blocks');
    assert.equal(agent.memoryValid(pruned).ok, true);

    const fourth = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-29T21:03:00Z' });
    assert.equal(fourth.chosen.kind, 'save_observation');
    assert.equal(fourth.result.ok, true);
    assert.equal(fourth.result.changed, true);
    assert.equal(fourth.report_line, 'agent: Save the latest observation snapshot · hit rate 67% (4/6) · 0 blocked');

    const fifth = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-29T21:04:00Z' });
    assert.equal(fifth.chosen.kind, 'save_observation');
    assert.equal(fifth.result.changed, false);
    assert.equal(fifth.report_line, 'agent: Save the latest observation snapshot · hit rate 71% (5/7) · 0 blocked');
    const saved = JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'memory.json'), 'utf8'));
    assert.equal(saved.history.length, 5);
    assert.deepEqual(saved.history.map((entry) => entry.kind), ['prune_docs_index', 'sync_package_scripts', 'prune_blocks', 'save_observation', 'save_observation']);
    assert.equal(agent.memoryValid(saved).ok, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// --- Browser, CLI and repo health ------------------------------------------

test('the browser environment keeps the shared line and shows context stats', () => {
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
  const first = agent.run_cycle({ env, version: '1.99.0', now: '2026-12-29T21:00:00Z' });
  assert.equal(first.report_line, 'agent: Save the latest observation snapshot · hit rate 100% (1/1) · 0 blocked');
  const status = agent.status({ env });
  const kind = status.per_kind.save_observation;
  assert.equal(kind.contexts.observation.wins, 1);
  assert.equal(kind.contexts.observation.tries, 1);
  assert.equal(kind.contexts.observation.streak, 0);
  assert.equal(status.recency_half_life_ms, 7 * 24 * 60 * 60 * 1000);
  assert.equal(status.streak_penalty, 0.2);
  assert.equal(status.explore_after_tries, 5);
  const second = agent.run_cycle({ env, version: '1.99.0', now: '2026-12-29T21:01:00Z' });
  assert.equal(second.result.changed, false);
  assert.equal(second.report_line, 'agent: Save the latest observation snapshot · hit rate 100% (2/2) · 0 blocked');
});

test('the CLI status prints context stats and the CLI run picks the stale docs prune', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    fs.appendFileSync(path.join(tmp, 'README.md'), '\n- `docs/ROUND998.md`: sources and decisions for a missing round.\n', 'utf8');
    const memory = {
      version: 1,
      stats: { fix_docs_index: { wins: 1, losses: 1, tries: 2, last: '2026-12-29T20:00:00Z' } },
      blocked: [],
      history: historyFor('fix_docs_index', 'readme', [true, false]),
    };
    writeMemory(tmp, memory);
    const env = { ...process.env, DS_AGENT_ROOT: tmp, DS_AGENT_CI: '0' };
    const cli = path.join(tmp, 'tools', 'agent-cli.mjs');
    const text = spawnSync(process.execPath, [cli, 'status'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 90000 });
    assert.equal(text.status, 0, text.stderr);
    assert.ok(text.stdout.includes('fix_docs_index: 1 wins / 1 losses (50%) · confidence low (33%) · recent 44% · streak 1'));
    assert.ok(text.stdout.includes('context readme: 1 wins / 1 losses · recent 44% · streak 1'));
    const json = spawnSync(process.execPath, [cli, 'status', '--json'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 90000 });
    assert.equal(json.status, 0, json.stderr);
    const status = JSON.parse(json.stdout);
    assert.equal(status.per_kind.fix_docs_index.contexts.readme.tries, 2);
    assert.equal(status.per_kind.fix_docs_index.contexts.readme.streak, 1);
    assert.equal(status.recency_half_life_ms, 7 * 24 * 60 * 60 * 1000);
    const dry = spawnSync(process.execPath, [cli, 'run', '--dry-run', '--json'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 90000 });
    assert.equal(dry.status, 0, dry.stderr);
    const dryReport = JSON.parse(dry.stdout);
    assert.equal(dryReport.dry_run, true);
    assert.equal(dryReport.chosen.kind, 'prune_docs_index');
    assert.equal(dryReport.result, null);
    for (const name of ['docs_stale', 'package_scripts', 'blocks_fresh']) {
      assert.ok(dryReport.observation.checks.some((c) => c.name === name), name + ' is observed by the CLI');
    }
    assert.ok('git' in dryReport.observation);
    const run = spawnSync(process.execPath, [cli, 'run'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 120000 });
    assert.equal(run.status, 0, run.stderr);
    assert.ok(run.stdout.includes('agent: Prune stale README docs entries · hit rate 67% (2/3) · 0 blocked'), run.stdout);
    assert.equal(fs.readFileSync(path.join(tmp, 'README.md'), 'utf8').includes('docs/ROUND998.md'), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('the docs, package, lockfile and built bundle agree on 1.99.0', () => {
  assert.equal(pkg.version, '1.99.0');
  assert.equal(lock.version, '1.99.0');
  assert.equal(lock.packages[''].version, '1.99.0');
  assert.match(built, /\/\/ @version\s+1\.99\.0\b/);
  assert.match(meta, /\/\/ @version\s+1\.99\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.99.0';"));
  assert.match(changelog, /^## 1\.99\.0 /m);
  assert.ok(changelog.includes('prune_docs_index'));
  assert.ok(changelog.includes('sync_package_scripts'));
  assert.ok(changelog.includes('prune_blocks'));
  assert.ok(readme.includes('1.99.0'));
  assert.ok(readme.includes('prune_docs_index'));
  assert.ok(readme.includes('sync_package_scripts'));
  assert.ok(readme.includes('prune_blocks'));
  assert.ok(readme.includes('docs/ROUND149.md'));
  assert.ok(readme.includes('docs/research/round-1.99.0.md'));
  assert.ok(verify.includes('## 103. Sharper repo agent (1.91.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND149.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.99.0.md')));
  assert.equal(pkg.scripts['test:round149'], 'node tools/round149-check.js');
  const pins = [
    'function contextStats(',
    'function expiredBlocks(',
    'RECENCY_HALF_LIFE_MS',
    'STREAK_PENALTY',
    'EXPLORE_AFTER_TRIES',
    'Prune stale README docs entries',
    'Sync the npm scripts',
    'Prune expired agent blocks',
  ];
  for (const pin of pins) assert.ok(built.includes(pin), pin + ' is in the built bundle');
});

test('the real repo passes every agent check including the new checks', () => {
  const env = agent.nodeEnv({ root });
  const count = Number((/npm test\s+#\s+(\d+) tests, no dependencies/.exec(readme) || [])[1] || 0);
  assert.ok(count > 1100, 'README.md shows the real test count');
  const obs = env.observe({ runTests: false, ci: false, tests: { total: count, passed: count, failed: 0, skipped: 0, command: agent.TEST_COMMAND } });
  assert.equal(obs.version, '1.99.0');
  assert.ok(Array.isArray(obs.checks) && obs.checks.length >= 17);
  const failed = obs.checks.filter((check) => !check.ok);
  assert.deepEqual(failed, [], 'all repo checks pass: ' + JSON.stringify(failed));
  for (const name of ['docs_stale', 'package_scripts', 'blocks_fresh']) {
    assert.ok(obs.checks.some((check) => check.name === name), name + ' is observed');
  }
  assert.match(obs.tests_signature, /^[0-9a-f]{64}$/);
  assert.equal(typeof obs.git, 'object');
  assert.match(obs.git.head, /^[0-9a-f]{4,}$/);
  const observation = JSON.parse(fs.readFileSync(path.join(root, '.agent', 'observation.json'), 'utf8'));
  assert.equal(observation.version, '1.99.0');
  assert.equal(observation.tests_signature, obs.tests_signature);
  assert.equal(observation.checks.find((check) => check.name === 'observation_current').ok, true);
  for (const name of ['docs_stale', 'package_scripts', 'blocks_fresh']) {
    assert.equal(observation.checks.find((check) => check.name === name).ok, true);
  }
  const memory = JSON.parse(fs.readFileSync(path.join(root, '.agent', 'memory.json'), 'utf8'));
  assert.equal(agent.memoryValid(memory).ok, true);
  assert.ok(memory.history.length >= 1);
  const status = agent.status({ env });
  assert.match(status.report_line, /^agent: .+ · hit rate \d+% \(\d+\/\d+\) · \d+ blocked$/);
  for (const kind of Object.keys(status.per_kind)) {
    assert.ok('contexts' in status.per_kind[kind]);
  }
});
