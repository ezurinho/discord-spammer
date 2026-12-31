'use strict';

// Round 148: smarter repo agent learning. It proves the context-aware and
// recency-weighted rates, the failure streak, the 24 hour cooldown, exploring
// the next action when the top one is blocked, per-kind confidence in status,
// the new checks and actions, the observation test cache and the real cycle.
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
    { name: 'readme_agent', ok: true, detail: 'ok' },
    { name: 'readme_test_count', ok: true, detail: 'ok' },
    { name: 'english', ok: true, detail: 'ok' },
    { name: 'docs_version', ok: true, detail: 'ok' },
    { name: 'research_note', ok: true, detail: 'ok' },
    { name: 'observation_current', ok: true, detail: 'ok' },
    { name: 'agent_clean', ok: true, detail: 'ok' },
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
    errors: [],
    deps: { total: 0, missing: 0, outdated: 0, pinned: 0 },
    timestamp: '2026-12-29T20:00:00.000Z',
  };
}

function copyRepo() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-agent148-'));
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
    ts: '2026-12-29T' + String(20 + Math.floor(i / 60)).padStart(2, '0') + ':' + String(i % 60).padStart(2, '0') + ':00Z',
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

// --- Learning rules ---------------------------------------------------------

test('the memory schema stays compatible and the plain Laplace rate is unchanged', () => {
  assert.deepEqual(agent.makeMemory(), { version: 1, stats: {}, blocked: [], history: [] });
  const old = {
    version: 1,
    stats: { fix_docs_index: { wins: 1, losses: 1, tries: 2, last: '2026-12-29T20:00:00Z' } },
    blocked: [{ kind: 'rebuild_bundle', context: 'bundle', failures: 2, since: '2026-12-29T20:00:00Z' }],
    history: [{ ts: '2026-12-29T20:00:00Z', kind: 'fix_docs_index', context: 'readme', score: 0.45, ok: true, detail: 'Done.' }],
  };
  assert.equal(agent.memoryValid(old).ok, true);
  assert.equal(agent.rate(old, 'fix_docs_index'), 0.5);
  assert.equal(agent.learnedRate(old, 'fix_docs_index', 'readme') > 0.5, true, 'recency rate uses the history');
  assert.equal(agent.rate(agent.makeMemory(), 'any_kind'), 0.5);
  assert.equal(agent.learnedRate(agent.makeMemory(), 'any_kind'), 0.5);
  assert.equal(agent.BLOCKED_COOLDOWN_MS, 24 * 60 * 60 * 1000);
  assert.equal(agent.RECENCY_ALPHA, 0.35);
});

test('the recency-weighted rate reacts faster than the Laplace rate', () => {
  const failingThenWinning = memoryWithHistory(historyFor('fix_docs_index', 'readme', [false, false, false, false, false, true, true, true, true, true]));
  assert.equal(agent.rate(failingThenWinning, 'fix_docs_index'), 0.5, 'the Laplace rate stays at 0.5');
  const recentWin = agent.learnedRate(failingThenWinning, 'fix_docs_index', 'readme');
  assert.ok(recentWin > 0.85, 'recent wins pull the rate up fast: ' + recentWin);
  const winningThenFailing = memoryWithHistory(historyFor('fix_docs_index', 'readme', [true, true, true, true, true, false, false, false, false, false]));
  assert.equal(agent.rate(winningThenFailing, 'fix_docs_index'), 0.5);
  const recentLoss = agent.learnedRate(winningThenFailing, 'fix_docs_index', 'readme');
  assert.ok(recentLoss < 0.15, 'recent losses pull the rate down fast: ' + recentLoss);
});

test('the learned rate is context aware and feeds the candidate score', () => {
  const entries = historyFor('fix_docs_index', 'readme', [true, true, true])
    .concat(historyFor('fix_docs_index', 'other', [false, false, false]));
  const memory = memoryWithHistory(entries);
  const good = agent.learnedRate(memory, 'fix_docs_index', 'readme');
  const bad = agent.learnedRate(memory, 'fix_docs_index', 'other');
  const kindOnly = agent.learnedRate(memory, 'fix_docs_index');
  assert.ok(good > kindOnly, 'the winning context beats the kind average');
  assert.ok(bad < kindOnly, 'the failing context ranks below the kind average');
  const obs = makeObservation({ failing: ['docs_index'] });
  const candidates = agent.decide(obs, { memory });
  const row = candidates.find((c) => c.kind === 'fix_docs_index');
  assert.equal(row.context, 'readme');
  assert.equal(row.learned_rate, good);
  assert.equal(row.score, row.base * (0.25 + 0.75 * good));
  assert.equal(row.blocked, false);
  assert.equal(row.cooldown_left_ms, 0);
});

test('the failure streak counts up and resets to zero after a success', () => {
  const candidate = { kind: 'fix_docs_index', context: 'readme', score: 0.45 };
  let memory = agent.makeMemory();
  memory = agent.applyLearn(memory, candidate, { ok: false, detail: 'no write' }, '2026-12-29T20:00:00Z');
  assert.equal(agent.streak(memory, 'fix_docs_index', 'readme'), 1);
  assert.equal(agent.isBlocked(memory, 'fix_docs_index', 'readme'), false);
  memory = agent.applyLearn(memory, candidate, { ok: false, detail: 'no write' }, '2026-12-29T20:01:00Z');
  assert.equal(agent.streak(memory, 'fix_docs_index', 'readme'), 2);
  assert.equal(agent.isBlocked(memory, 'fix_docs_index', 'readme'), true);
  memory = agent.applyLearn(memory, candidate, { ok: true, detail: 'fixed' }, '2026-12-29T20:02:00Z');
  assert.equal(agent.streak(memory, 'fix_docs_index', 'readme'), 0, 'a success resets the streak');
  assert.equal(agent.isBlocked(memory, 'fix_docs_index', 'readme'), false);
  memory = agent.applyLearn(memory, candidate, { ok: false, detail: 'no write' }, '2026-12-29T20:03:00Z');
  assert.equal(agent.streak(memory, 'fix_docs_index', 'readme'), 1, 'one failure after a success does not block');
  assert.equal(agent.isBlocked(memory, 'fix_docs_index', 'readme'), false);
  assert.equal(agent.summary(memory).per_kind.fix_docs_index.streak, 1);

  const other = { kind: 'fix_docs_index', context: 'other', score: 0.45 };
  const mixed = agent.applyLearn(memory, other, { ok: false, detail: 'no write' }, '2026-12-29T20:04:00Z');
  assert.equal(agent.streak(mixed, 'fix_docs_index', 'readme'), 1);
  assert.equal(agent.streak(mixed, 'fix_docs_index', 'other'), 1);
  assert.equal(agent.streak(mixed, 'fix_docs_index'), 2);
});

test('blocked actions cool down for 24 hours and a failed retry refreshes the cooldown', () => {
  const blockedAt = '2026-12-29T20:00:00Z';
  const memory = {
    version: 1,
    stats: { fix_docs_index: { wins: 0, losses: 2, tries: 2, last: blockedAt } },
    blocked: [{ kind: 'fix_docs_index', context: 'readme', failures: 2, since: blockedAt }],
    history: historyFor('fix_docs_index', 'readme', [false, false]),
  };
  assert.equal(agent.isBlocked(memory, 'fix_docs_index', 'readme'), true, 'no clock keeps the old rule');
  assert.equal(agent.isBlocked(memory, 'fix_docs_index', 'readme', '2026-12-29T21:00:00Z'), true);
  assert.equal(agent.cooldownLeft(memory, 'fix_docs_index', 'readme', '2026-12-29T21:00:00Z'), 23 * 60 * 60 * 1000);
  assert.equal(agent.isBlocked(memory, 'fix_docs_index', 'readme', '2026-12-30T20:00:00Z'), false, 'the cooldown is over');
  assert.equal(agent.cooldownLeft(memory, 'fix_docs_index', 'readme', '2026-12-30T20:00:00Z'), 0);
  const summary = agent.summary(memory);
  assert.equal(summary.blocked[0].retry_at, '2026-12-30T20:00:00.000Z');
  assert.equal(summary.cooldown_ms, 24 * 60 * 60 * 1000);

  let calls = 0;
  const env = agent.memoryEnv(memory, {
    observation: makeObservation({ failing: ['docs_index'] }),
    act: (candidate) => {
      if (candidate.kind === 'fix_docs_index') calls += 1;
      return { ok: false, changed: false, detail: 'still broken' };
    },
  });
  const during = agent.run_cycle({ env, now: '2026-12-29T22:00:00Z' });
  assert.equal(during.chosen.kind, 'save_observation', 'the blocked action is skipped during the cooldown');
  assert.equal(during.skipped_blocked.includes('fix_docs_index:readme'), true);
  assert.equal(calls, 0);

  const retry = agent.run_cycle({ env, now: '2026-12-30T20:00:00Z' });
  assert.equal(retry.chosen.kind, 'fix_docs_index', 'the action gets one retry after the cooldown');
  assert.equal(retry.result.ok, false);
  assert.equal(calls, 1);
  const saved = env.memory;
  assert.equal(saved.blocked.length, 1);
  assert.equal(saved.blocked[0].since, '2026-12-30T20:00:00Z', 'the failed retry refreshes the cooldown');
  assert.equal(agent.isBlocked(saved, 'fix_docs_index', 'readme', '2026-12-30T21:00:00Z'), true);
});

test('a success on the cooldown retry clears the block', () => {
  const memory = {
    version: 1,
    stats: { fix_docs_index: { wins: 0, losses: 2, tries: 2, last: '2026-12-29T20:00:00Z' } },
    blocked: [{ kind: 'fix_docs_index', context: 'readme', failures: 2, since: '2026-12-29T20:00:00Z' }],
    history: historyFor('fix_docs_index', 'readme', [false, false]),
  };
  const env = agent.memoryEnv(memory, {
    observation: makeObservation({ failing: ['docs_index'] }),
    act: () => ({ ok: true, changed: true, detail: 'fixed' }),
  });
  const report = agent.run_cycle({ env, now: '2026-12-30T20:00:00Z' });
  assert.equal(report.chosen.kind, 'fix_docs_index');
  assert.equal(report.memory.blocked.length, 0);
  assert.equal(env.memory.blocked.length, 0);
  assert.equal(agent.streak(env.memory, 'fix_docs_index', 'readme'), 0);
});

test('run_cycle explores the next action when the top one is blocked', () => {
  const memory = {
    version: 1,
    stats: {},
    blocked: [{ kind: 'fix_docs_index', context: 'readme', failures: 2, since: '2026-12-29T20:00:00Z' }],
    history: [],
  };
  const obs = makeObservation({ failing: ['docs_index', 'readme_agent'] });
  const candidates = agent.decide(obs, { memory, now: '2026-12-29T22:00:00Z' });
  assert.equal(candidates[0].kind, 'fix_docs_index');
  assert.equal(candidates[0].blocked, true);
  assert.ok(candidates[0].cooldown_left_ms > 0);
  assert.equal(candidates[1].kind, 'fix_readme_agent_section');
  assert.equal(candidates[1].blocked, false);

  const env = agent.memoryEnv(memory, {
    observation: obs,
    act: (candidate) => ({ ok: true, changed: true, detail: 'did ' + candidate.kind }),
  });
  const dry = agent.run_cycle({ env, dryRun: true, now: '2026-12-29T22:00:00Z' });
  assert.equal(dry.chosen.kind, 'fix_readme_agent_section');
  assert.equal(dry.chosen.explored, true);
  assert.equal(dry.explored, true);
  assert.deepEqual(dry.skipped_blocked, ['fix_docs_index:readme']);
  assert.equal(env.saved, 0);

  const report = agent.run_cycle({ env, now: '2026-12-29T22:01:00Z' });
  assert.equal(report.chosen.kind, 'fix_readme_agent_section');
  assert.equal(report.explored, true);
  assert.deepEqual(report.skipped_blocked, ['fix_docs_index:readme']);
  assert.equal(report.result.ok, true);
  assert.equal(report.report_line, 'agent: Add the Repo agent section to the README · hit rate 100% (1/1) · 1 blocked');

  const normalEnv = agent.memoryEnv(null, { observation: obs });
  const normal = agent.run_cycle({ env: normalEnv, now: '2026-12-29T22:02:00Z' });
  assert.equal(normal.chosen.kind, 'fix_docs_index');
  assert.equal(normal.explored, false);
  assert.deepEqual(normal.skipped_blocked, []);
});

test('status shows per-kind confidence, weighted rate and streak', () => {
  const one = memoryWithHistory(historyFor('fix_docs_index', 'readme', [true]));
  const low = agent.summary(one).per_kind.fix_docs_index;
  assert.equal(low.confidence_label, 'low');
  assert.equal(low.confidence, 0.2);
  assert.equal(low.streak, 0);
  assert.equal(low.weighted_rate, 0.675);
  const four = memoryWithHistory(historyFor('fix_docs_index', 'readme', [true, true, true, true]));
  const medium = agent.summary(four).per_kind.fix_docs_index;
  assert.equal(medium.confidence_label, 'medium');
  assert.equal(medium.confidence, 0.5);
  const eight = memoryWithHistory(historyFor('fix_docs_index', 'readme', [true, true, true, true, true, true, true, false]));
  const high = agent.summary(eight).per_kind.fix_docs_index;
  assert.equal(high.confidence_label, 'high');
  assert.equal(high.confidence, 8 / 12);
  assert.equal(high.streak, 1);
  assert.equal(high.wins, 7);
  assert.equal(high.losses, 1);
});

// --- New checks and actions on a repo copy ---------------------------------

test('clean_temp_files removes only leftover .agent temp files', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const env = agent.nodeEnv({ root: tmp });
    fs.mkdirSync(path.join(tmp, '.agent'), { recursive: true });
    const temp = path.join(tmp, '.agent', 'memory.json.tmp-123-456');
    const keep = path.join(tmp, '.agent', 'memory.json');
    fs.writeFileSync(temp, 'half written', 'utf8');
    fs.writeFileSync(keep, JSON.stringify(agent.makeMemory()), 'utf8');
    const before = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    const check = before.checks.find((c) => c.name === 'agent_clean');
    assert.equal(check.ok, false);
    assert.equal(check.detail, '1 temp file(s) left in .agent.');
    const candidates = agent.decide(before, { memory: agent.makeMemory() });
    const row = candidates.find((c) => c.kind === 'clean_temp_files');
    assert.ok(row, 'the clean action is a candidate');
    assert.equal(row.base, 0.5);
    const dry = agent.act(row, { env, dryRun: true, observation: before });
    assert.equal(dry.ok, true);
    assert.equal(dry.changed, true);
    assert.equal(fs.existsSync(temp), true, 'dry-run keeps the temp file');
    const done = agent.act(row, { env, observation: before });
    assert.equal(done.ok, true);
    assert.equal(done.changed, true);
    assert.equal(done.detail, 'Removed 1 temp file(s) from .agent.');
    assert.equal(fs.existsSync(temp), false);
    assert.equal(fs.existsSync(keep), true, 'real memory is kept');
    const again = agent.act(row, { env });
    assert.equal(again.ok, true);
    assert.equal(again.changed, false);
    const after = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(after.checks.find((c) => c.name === 'agent_clean').ok, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('create_research_note writes a real note from the observation when it is missing', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const note = path.join(tmp, 'docs', 'research', 'round-1.99.0.md');
    fs.unlinkSync(note);
    const env = agent.nodeEnv({ root: tmp });
    const before = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    const check = before.checks.find((c) => c.name === 'research_note');
    assert.equal(check.ok, false);
    assert.equal(check.detail, 'docs/research/round-1.99.0.md is missing.');
    assert.equal(before.checks.find((c) => c.name === 'docs_version').ok, false);
    const candidates = agent.decide(before, { memory: agent.makeMemory() });
    const row = candidates.find((c) => c.kind === 'create_research_note');
    assert.ok(row, 'the research note action is a candidate');
    assert.equal(row.base, 0.7);
    const dry = agent.act(row, { env, dryRun: true, observation: before });
    assert.equal(dry.ok, true);
    assert.equal(dry.changed, true);
    assert.equal(fs.existsSync(note), false, 'dry-run writes nothing');
    const done = agent.act(row, { env, observation: before });
    assert.equal(done.ok, true);
    assert.equal(done.changed, true);
    assert.equal(done.detail, 'Created docs/research/round-1.99.0.md.');
    const text = fs.readFileSync(note, 'utf8');
    assert.ok(text.includes('# Round 157 research - 1.99.0'));
    assert.ok(text.includes('Version: 1.99.0'));
    assert.ok(text.includes('Unit tests: 1113/1113 passed'));
    assert.ok(text.includes('Checks passing:'));
    assert.ok(text.includes('Shared repo agent spec'));
    assert.equal(agent.act(row, { env }).changed, false);
    const after = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(after.checks.find((c) => c.name === 'research_note').ok, true);
    assert.equal(after.checks.find((c) => c.name === 'docs_version').ok, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('observation_current checks the version and the file fingerprint', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const env = agent.nodeEnv({ root: tmp });
    const missing = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(missing.checks.find((c) => c.name === 'observation_current').ok, false);
    assert.equal(missing.checks.find((c) => c.name === 'observation_current').detail, 'No saved observation yet.');
    assert.match(missing.tests_signature, /^[0-9a-f]{64}$/);
    const candidates = agent.decide(missing, { memory: agent.makeMemory() });
    const row = candidates.find((c) => c.kind === 'save_observation');
    assert.equal(row.reason, 'No saved observation yet.');

    const first = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-29T20:30:00Z' });
    assert.equal(first.chosen.kind, 'save_observation');
    assert.equal(first.result.changed, true);
    const saved = JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'observation.json'), 'utf8'));
    assert.equal(saved.tests_signature, missing.tests_signature);
    assert.equal(saved.checks.find((c) => c.name === 'observation_current').ok, true, 'the saved snapshot is current after saving');

    const current = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(current.checks.find((c) => c.name === 'observation_current').ok, true);
    const again = agent.act({ kind: 'save_observation', context: 'observation' }, { env, observation: current });
    assert.equal(again.changed, false, 'saving twice changes nothing');

    fs.appendFileSync(path.join(tmp, 'README.md'), '\n', 'utf8');
    const stale = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(stale.checks.find((c) => c.name === 'observation_current').ok, false);
    assert.equal(stale.checks.find((c) => c.name === 'observation_current').detail, 'Saved observation is older than the current files.');
    assert.notEqual(stale.tests_signature, missing.tests_signature);

    const old = JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'observation.json'), 'utf8'));
    old.version = '0.0.1';
    old.tests_signature = stale.tests_signature;
    fs.writeFileSync(path.join(tmp, '.agent', 'observation.json'), JSON.stringify(old, null, 2), 'utf8');
    const wrongVersion = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(wrongVersion.checks.find((c) => c.name === 'observation_current').detail, 'Saved observation is for 0.0.1.');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('observation reuses the saved test result when the file fingerprint matches', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const env = agent.nodeEnv({ root: tmp });
    const fingerprint = env.testsFingerprint();
    assert.match(fingerprint, /^[0-9a-f]{64}$/);
    const saved = {
      version: '1.99.0',
      tests: { total: 42, passed: 42, failed: 0, skipped: 0, command: agent.TEST_COMMAND },
      checks: [],
      ci: { status: 'unknown' },
      errors: [],
      deps: { total: 0, missing: 0, outdated: 0, pinned: 0 },
      timestamp: '2026-12-29T20:00:00.000Z',
      tests_signature: fingerprint,
    };
    fs.mkdirSync(path.join(tmp, '.agent'), { recursive: true });
    fs.writeFileSync(path.join(tmp, '.agent', 'observation.json'), JSON.stringify(saved, null, 2), 'utf8');
    const cached = env.observe({ runTests: true, ci: false });
    assert.equal(cached.tests.total, 42, 'the saved test result is reused');
    assert.equal(cached.tests.passed, 42);
    assert.equal(cached.checks.find((c) => c.name === 'observation_current').ok, true);
    const offline = env.observe({ runTests: false, ci: false });
    assert.equal(offline.tests.total, 42);
    fs.appendFileSync(path.join(tmp, 'README.md'), '\n', 'utf8');
    const changedFingerprint = env.testsFingerprint();
    assert.notEqual(changedFingerprint, fingerprint, 'a changed file changes the fingerprint');
    const failedSaved = Object.assign({}, saved, {
      tests: { total: 42, passed: 41, failed: 1, skipped: 0, command: agent.TEST_COMMAND },
      tests_signature: changedFingerprint,
    });
    fs.writeFileSync(path.join(tmp, '.agent', 'observation.json'), JSON.stringify(failedSaved, null, 2), 'utf8');
    const script = "const a = require(process.env.DS_TEST_ROOT + '/src/agent.js');"
      + "const env = a.nodeEnv({ root: process.env.DS_TEST_ROOT });"
      + "const o = env.observe({ runTests: true, ci: false });"
      + "console.log(JSON.stringify({ total: o.tests.total, failed: o.tests.failed }));";
    const rerun = spawnSync(process.execPath, ['-e', script], {
      cwd: tmp,
      encoding: 'utf8',
      windowsHide: true,
      timeout: 30000,
      env: { ...process.env, NODE_TEST_CONTEXT: '', DS_AGENT_CI: '0', DS_TEST_ROOT: tmp },
    });
    assert.equal(rerun.status, 0, rerun.stderr);
    const rerunOut = JSON.parse(rerun.stdout.trim().split('\n').pop());
    assert.equal(rerunOut.total, 0, 'a failed saved result is never reused');
    assert.equal(rerunOut.failed, 1, 'the copy has no test files, so the runner reports it honestly');
    const fresh = env.observe({ runTests: true, freshTests: true, ci: false });
    assert.equal(fresh.tests.total, 0, 'freshTests bypasses the cache and runs the real runner');
    assert.equal(fresh.tests.failed, 1, 'the copy has no test files, so the runner reports it honestly');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('the real cycle works with the new checks and actions in order', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    fs.unlinkSync(path.join(tmp, 'docs', 'research', 'round-1.99.0.md'));
    fs.mkdirSync(path.join(tmp, '.agent'), { recursive: true });
    fs.writeFileSync(path.join(tmp, '.agent', 'memory.json.tmp-1'), 'leftover', 'utf8');
    const env = agent.nodeEnv({ root: tmp });
    const first = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-29T20:40:00Z' });
    assert.equal(first.chosen.kind, 'create_research_note');
    assert.equal(first.result.ok, true);
    assert.equal(first.result.changed, true);
    const second = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-29T20:41:00Z' });
    assert.equal(second.chosen.kind, 'clean_temp_files');
    assert.equal(second.result.ok, true);
    assert.equal(second.result.changed, true);
    const third = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-29T20:42:00Z' });
    assert.equal(third.chosen.kind, 'save_observation');
    assert.equal(third.result.ok, true);
    assert.equal(third.result.changed, true);
    assert.match(third.report_line, /^agent: Save the latest observation snapshot · hit rate 100% \(3\/3\) · 0 blocked$/);
    const fourth = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-29T20:43:00Z' });
    assert.equal(fourth.chosen.kind, 'save_observation');
    assert.equal(fourth.result.ok, true);
    assert.equal(fourth.result.changed, false, 'the observation snapshot is idempotent');
    assert.equal(fourth.report_line, 'agent: Save the latest observation snapshot · hit rate 100% (4/4) · 0 blocked');
    const saved = JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'memory.json'), 'utf8'));
    assert.equal(saved.history.length, 4);
    assert.equal(agent.memoryValid(saved).ok, true);
    const status = agent.status({ env });
    assert.equal(status.per_kind.create_research_note.confidence_label, 'low');
    assert.equal(status.per_kind.save_observation.streak, 0);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// --- Browser, CLI and repo health ------------------------------------------

test('the browser environment shows confidence and keeps the shared line', () => {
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
  const report = agent.run_cycle({ env, version: '1.99.0', now: '2026-12-29T21:00:00Z' });
  assert.equal(report.report_line, 'agent: Save the latest observation snapshot · hit rate 100% (1/1) · 0 blocked');
  const status = agent.status({ env });
  assert.equal(status.per_kind.save_observation.confidence_label, 'low');
  assert.equal(status.per_kind.save_observation.confidence, 0.2);
  assert.ok(status.per_kind.save_observation.weighted_rate > 0.5);
  assert.equal(status.per_kind.save_observation.streak, 0);
  assert.equal(status.cooldown_ms, 24 * 60 * 60 * 1000);
});

test('the CLI status prints confidence, recent rate, streak and the retry time', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const memory = {
      version: 1,
      stats: { fix_docs_index: { wins: 1, losses: 1, tries: 2, last: '2026-12-29T20:00:00Z' } },
      blocked: [{ kind: 'rebuild_bundle', context: 'bundle', failures: 2, since: '2026-12-29T20:00:00Z' }],
      history: historyFor('fix_docs_index', 'readme', [true, false]),
    };
    fs.mkdirSync(path.join(tmp, '.agent'), { recursive: true });
    fs.writeFileSync(path.join(tmp, '.agent', 'memory.json'), JSON.stringify(memory, null, 2), 'utf8');
    const env = { ...process.env, DS_AGENT_ROOT: tmp, DS_AGENT_CI: '0' };
    const cli = path.join(tmp, 'tools', 'agent-cli.mjs');
    const text = spawnSync(process.execPath, [cli, 'status'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 30000 });
    assert.equal(text.status, 0, text.stderr);
    assert.ok(text.stdout.includes('agent: Fix the README docs list · hit rate 50% (1/2) · 1 blocked'));
    assert.ok(text.stdout.includes('fix_docs_index: 1 wins / 1 losses (50%) · confidence low (33%) · recent 44% · streak 1'));
    assert.ok(text.stdout.includes('blocked: rebuild_bundle (bundle) after 2 failures since 2026-12-29T20:00:00Z · retry after 2026-12-30T20:00:00.000Z'));
    const json = spawnSync(process.execPath, [cli, 'status', '--json'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 30000 });
    assert.equal(json.status, 0, json.stderr);
    const status = JSON.parse(json.stdout);
    assert.equal(status.per_kind.fix_docs_index.confidence_label, 'low');
    assert.equal(status.per_kind.fix_docs_index.streak, 1);
    assert.equal(typeof status.per_kind.fix_docs_index.weighted_rate, 'number');
    assert.equal(status.blocked[0].retry_at, '2026-12-30T20:00:00.000Z');
    assert.equal(status.cooldown_ms, 24 * 60 * 60 * 1000);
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
  assert.ok(changelog.includes('learnedRate'));
  assert.ok(changelog.includes('create_research_note'));
  assert.ok(changelog.includes('clean_temp_files'));
  assert.ok(readme.includes('1.99.0'));
  assert.ok(readme.includes('create_research_note'));
  assert.ok(readme.includes('clean_temp_files'));
  assert.ok(readme.includes('confidence'));
  assert.ok(readme.includes('docs/ROUND148.md'));
  assert.ok(readme.includes('docs/research/round-1.99.0.md'));
  assert.ok(verify.includes('## 102. Smarter repo agent learning (1.90.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND148.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.99.0.md')));
  assert.equal(pkg.scripts['test:round148'], 'node tools/round148-check.js');
  const pins = [
    'function learnedRate(',
    'function streak(',
    'function confidence(',
    'BLOCKED_COOLDOWN_MS',
    'tests_signature',
    'Create the round research note',
    'Clean leftover agent temp files',
  ];
  for (const pin of pins) assert.ok(built.includes(pin), pin + ' is in the built bundle');
});

test('the real repo passes every agent check including the new checks', () => {
  const env = agent.nodeEnv({ root });
  const count = Number((/npm test\s+#\s+(\d+) tests, no dependencies/.exec(readme) || [])[1] || 0);
  assert.ok(count > 1100, 'README.md shows the real test count');
  const obs = env.observe({ runTests: false, ci: false, tests: { total: count, passed: count, failed: 0, skipped: 0, command: agent.TEST_COMMAND } });
  assert.equal(obs.version, '1.99.0');
  assert.ok(Array.isArray(obs.checks) && obs.checks.length >= 14);
  const failed = obs.checks.filter((check) => !check.ok);
  assert.deepEqual(failed, [], 'all repo checks pass: ' + JSON.stringify(failed));
  for (const name of ['research_note', 'observation_current', 'agent_clean']) {
    assert.ok(obs.checks.some((check) => check.name === name), name + ' is observed');
  }
  assert.match(obs.tests_signature, /^[0-9a-f]{64}$/);
  const observation = JSON.parse(fs.readFileSync(path.join(root, '.agent', 'observation.json'), 'utf8'));
  assert.equal(observation.version, '1.99.0');
  assert.equal(observation.tests_signature, obs.tests_signature);
  assert.equal(observation.checks.find((check) => check.name === 'observation_current').ok, true);
  assert.equal(observation.checks.find((check) => check.name === 'research_note').ok, true);
  assert.equal(observation.checks.find((check) => check.name === 'agent_clean').ok, true);
  const memory = JSON.parse(fs.readFileSync(path.join(root, '.agent', 'memory.json'), 'utf8'));
  assert.equal(agent.memoryValid(memory).ok, true);
  assert.ok(memory.history.length >= 1);
  const status = agent.status({ env });
  assert.match(status.report_line, /^agent: .+ · hit rate \d+% \(\d+\/\d+\) · \d+ blocked$/);
  for (const kind of Object.keys(status.per_kind)) {
    assert.ok('confidence' in status.per_kind[kind]);
    assert.ok('confidence_label' in status.per_kind[kind]);
    assert.ok('weighted_rate' in status.per_kind[kind]);
    assert.ok('streak' in status.per_kind[kind]);
  }
});
