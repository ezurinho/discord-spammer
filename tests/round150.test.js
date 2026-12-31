'use strict';

// Round 150: better repo agent. It proves the cooldown backoff, the recent
// window and trend, memory consistency and repair, the round note and CI
// workflow checks and actions, the CI cache, the CLI output and the real cycle.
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
    timestamp: '2026-12-29T20:00:00.000Z',
  };
}

function copyRepo() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-agent150-'));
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

function writeMemory(tmp, memory) {
  fs.mkdirSync(path.join(tmp, '.agent'), { recursive: true });
  fs.writeFileSync(path.join(tmp, '.agent', 'memory.json'), JSON.stringify(memory, null, 2) + '\n', 'utf8');
}

// --- Learning rules ---------------------------------------------------------

test('the new learning helpers are exported and old memory stays valid', () => {
  assert.equal(agent.MAX_COOLDOWN_MS, 7 * 24 * 60 * 60 * 1000);
  assert.equal(agent.RECENT_WINDOW, 10);
  assert.equal(agent.TREND_MARGIN, 0.05);
  assert.equal(agent.cooldownFor(2), 24 * 60 * 60 * 1000);
  assert.equal(agent.cooldownFor(3), 48 * 60 * 60 * 1000);
  assert.equal(agent.cooldownFor(4), 96 * 60 * 60 * 1000);
  assert.equal(agent.cooldownFor(5), 7 * 24 * 60 * 60 * 1000);
  assert.equal(agent.cooldownFor(9), 7 * 24 * 60 * 60 * 1000);
  const old = {
    version: 1,
    stats: { fix_docs_index: { wins: 1, losses: 1, tries: 2, last: '2026-12-29T20:00:00Z' } },
    blocked: [],
    history: [{ ts: '2026-12-29T20:00:00Z', kind: 'fix_docs_index', context: 'readme', score: 0.45, ok: true, detail: 'Done.' }],
  };
  assert.equal(agent.memoryValid(old).ok, true);
  assert.equal(agent.memoryConsistency(old).ok, true, 'a stat can be larger than the saved history');
  const summary = agent.summary(old);
  assert.equal(summary.max_cooldown_ms, 7 * 24 * 60 * 60 * 1000);
  assert.equal(summary.recent.window, 10);
  assert.equal(summary.recent.tries, 1);
  assert.equal(summary.recent.trend, 'flat');
  const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'check.yml'), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(agent.CI_WORKFLOW_YAML, workflow);
});

test('a failed retry doubles the cooldown up to 7 days', () => {
  const since = '2026-12-29T20:00:00Z';
  const memory = {
    version: 1,
    stats: { fix_docs_index: { wins: 0, losses: 3, tries: 3, last: since } },
    blocked: [{ kind: 'fix_docs_index', context: 'readme', failures: 3, since }],
    history: historyFor('fix_docs_index', 'readme', [false, false, false]),
  };
  assert.equal(agent.cooldownLeft(memory, 'fix_docs_index', 'readme', '2026-12-29T21:00:00Z'), 47 * 60 * 60 * 1000);
  assert.equal(agent.isBlocked(memory, 'fix_docs_index', 'readme', '2026-12-30T20:00:00Z'), true, '24 hours are not enough for a third failure');
  assert.equal(agent.isBlocked(memory, 'fix_docs_index', 'readme', '2026-12-31T20:00:00Z'), false, '48 hours end the cooldown');
  assert.deepEqual(agent.expiredBlocks(memory, '2026-12-30T21:00:00Z'), []);
  assert.equal(agent.expiredBlocks(memory, '2026-12-31T21:00:00Z').length, 1);
  const summary = agent.summary(memory);
  assert.equal(summary.blocked[0].cooldown_ms, 48 * 60 * 60 * 1000);
  assert.equal(summary.blocked[0].retry_at, '2026-12-31T20:00:00.000Z');

  const env = agent.memoryEnv(memory, {
    observation: makeObservation({ failing: ['docs_index'] }),
    act: () => ({ ok: false, changed: false, detail: 'still broken' }),
  });
  const blockedRun = agent.run_cycle({ env, now: '2026-12-30T21:00:00Z' });
  assert.equal(blockedRun.chosen.kind, 'save_observation', 'still blocked inside the 48 hour window');
  const retry = agent.run_cycle({ env, now: '2026-12-31T20:00:00Z' });
  assert.equal(retry.chosen.kind, 'fix_docs_index', 'the action gets one retry after 48 hours');
  assert.equal(retry.result.ok, false);
  const saved = env.memory;
  assert.equal(saved.blocked[0].failures, 4);
  assert.equal(saved.blocked[0].since, '2026-12-31T20:00:00Z');
  assert.equal(agent.cooldownLeft(saved, 'fix_docs_index', 'readme', '2026-12-31T21:00:00Z'), 95 * 60 * 60 * 1000);
  assert.equal(agent.summary(saved).blocked[0].retry_at, '2027-01-04T20:00:00.000Z');
});

test('the recent window and trend follow the newest outcomes', () => {
  const up = memoryWithHistory(historyFor('fix_docs_index', 'readme', [false, false, true, true]));
  const down = memoryWithHistory(historyFor('fix_docs_index', 'readme', [true, true, false, false]));
  const flat = memoryWithHistory(historyFor('fix_docs_index', 'readme', [true, false, true, false]));
  assert.equal(agent.recentStats(up).trend, 'up');
  assert.equal(agent.recentStats(down).trend, 'down');
  assert.equal(agent.recentStats(flat).trend, 'flat');
  const recent = agent.recentStats(down);
  assert.equal(recent.window, 10);
  assert.equal(recent.tries, 4);
  assert.equal(recent.wins, 2);
  assert.equal(recent.losses, 2);
  assert.equal(recent.hit_rate, 0.5);
  const many = [];
  for (let i = 0; i < 12; i += 1) {
    many.push({ ts: '2026-12-29T20:' + String(i).padStart(2, '0') + ':00Z', kind: 'fix_docs_index', context: 'readme', score: 0.5, ok: i >= 2, detail: 'x' });
  }
  const windowed = agent.recentStats(memoryWithHistory(many));
  assert.equal(windowed.tries, 10, 'only the newest 10 outcomes count');
  assert.equal(windowed.wins, 10);
  const summary = agent.summary(up);
  assert.equal(summary.recent.trend, 'up');
  assert.equal(summary.per_kind.fix_docs_index.trend, 'up');
  assert.equal(summary.per_kind.fix_docs_index.contexts.readme.trend, 'up');
  const empty = agent.summary(agent.makeMemory());
  assert.equal(empty.recent.tries, 0);
  assert.equal(empty.recent.trend, 'flat');
});

// --- New checks and actions on a repo copy ---------------------------------

test('memory_consistent finds stats that do not match the history and repair_memory fixes them', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const env = agent.nodeEnv({ root: tmp });
    const broken = {
      version: 1,
      stats: {
        fix_docs_index: { wins: 3, losses: 0, tries: 5, last: '2026-12-29T20:00:00Z' },
        ghost_kind: { wins: 0, losses: 1, tries: 1, last: '2026-12-29T20:00:00Z' },
      },
      blocked: [
        { kind: 'fix_docs_index', context: 'readme', failures: 2, since: '2026-12-29T20:00:00Z' },
        { kind: 'rebuild_bundle', context: 'bundle', failures: 2, since: '2026-12-29T20:00:00Z' },
      ],
      history: [
        { ts: '2026-12-29T20:00:00Z', kind: 'fix_docs_index', context: 'readme', score: 0.5, ok: true, detail: 'ok' },
        { ts: '2026-12-29T20:01:00Z', kind: 'fix_docs_index', context: 'readme', score: 0.5, ok: false, detail: 'no' },
        { ts: '2026-12-29T20:02:00Z', kind: 'new_kind', context: 'docs', score: 0.5, ok: true, detail: 'ok' },
      ],
    };
    writeMemory(tmp, broken);
    const before = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(before.checks.find((c) => c.name === 'memory_valid').ok, true, 'the schema is valid');
    const check = before.checks.find((c) => c.name === 'memory_consistent');
    assert.equal(check.ok, false);
    assert.ok(check.detail.includes('fix_docs_index: tries do not match wins + losses'), check.detail);
    const candidates = agent.decide(before, { memory: broken });
    const row = candidates.find((c) => c.kind === 'repair_memory');
    assert.ok(row, 'repair_memory is a candidate');
    assert.equal(row.base, 0.86);
    assert.equal(row.context, 'memory');
    const dry = agent.act(row, { env, dryRun: true, observation: before });
    assert.equal(dry.ok, true);
    assert.equal(dry.changed, true);
    assert.equal(dry.detail, 'Would repair .agent/memory.json.');
    assert.equal(JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'memory.json'), 'utf8')).stats.fix_docs_index.tries, 5, 'dry-run keeps memory');
    const done = agent.act(row, { env, observation: before });
    assert.equal(done.ok, true);
    assert.equal(done.changed, true);
    assert.equal(done.detail, 'Repaired .agent/memory.json.');
    const saved = JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'memory.json'), 'utf8'));
    assert.equal(agent.memoryValid(saved).ok, true);
    assert.equal(agent.memoryConsistency(saved).ok, true, agent.memoryConsistency(saved).detail);
    assert.equal(saved.stats.fix_docs_index.wins, 3);
    assert.equal(saved.stats.fix_docs_index.losses, 2);
    assert.equal(saved.stats.fix_docs_index.tries, 5);
    assert.equal(saved.stats.new_kind.wins, 1);
    assert.equal(saved.stats.new_kind.tries, 1);
    assert.equal(saved.stats.ghost_kind.losses, 1);
    assert.equal(saved.blocked.length, 1, 'a block with no failure streak is dropped');
    assert.equal(saved.blocked[0].kind, 'rebuild_bundle');
    assert.equal(agent.act(row, { env }).changed, false, 'a second repair changes nothing');
    const after = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(after.checks.find((c) => c.name === 'memory_consistent').ok, true);

    fs.writeFileSync(path.join(tmp, '.agent', 'memory.json'), '{broken', 'utf8');
    const brokenJson = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(brokenJson.checks.find((c) => c.name === 'memory_valid').ok, false);
    const repairRows = agent.decide(brokenJson, { memory: agent.makeMemory() }).filter((c) => c.kind === 'repair_memory');
    assert.equal(repairRows.length, 1, 'only one repair candidate is listed');
    assert.equal(repairRows[0].base, 0.9, 'the schema rule wins the dedupe');
    const fixed = agent.act(repairRows[0], { env, observation: brokenJson });
    assert.equal(fixed.ok, true);
    assert.equal(agent.memoryValid(JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'memory.json'), 'utf8'))).ok, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('round_note finds a missing or short round note and create_round_note writes it', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const env = agent.nodeEnv({ root: tmp });
    const note = path.join(tmp, 'docs', 'ROUND156.md');
    fs.unlinkSync(note);
    const before = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false, now: '2026-12-29T21:00:00Z' });
    const check = before.checks.find((c) => c.name === 'round_note');
    assert.equal(check.ok, false);
    assert.equal(check.detail, 'docs/ROUND156.md is missing.');
    assert.equal(before.checks.find((c) => c.name === 'docs_stale').ok, false, 'the README line now points at a missing file');
    const candidates = agent.decide(before, { memory: agent.makeMemory() });
    const row = candidates.find((c) => c.kind === 'create_round_note');
    assert.ok(row, 'the round note action is a candidate');
    assert.equal(row.base, 0.66);
    assert.equal(row.context, 'docs');
    assert.ok(candidates.indexOf(row) < candidates.findIndex((c) => c.kind === 'prune_docs_index'), 'creating the note beats pruning its README line');
    const dry = agent.act(row, { env, dryRun: true, observation: before });
    assert.equal(dry.ok, true);
    assert.equal(dry.changed, true);
    assert.equal(dry.detail, 'Would create docs/ROUND156.md.');
    assert.equal(fs.existsSync(note), false, 'dry-run writes nothing');
    const done = agent.act(row, { env, observation: before });
    assert.equal(done.ok, true);
    assert.equal(done.changed, true);
    assert.equal(done.detail, 'Created docs/ROUND156.md.');
    const text = fs.readFileSync(note, 'utf8');
    assert.ok(text.includes('# Round 156 - repo agent update (1.98.0)'));
    assert.ok(text.includes('Version: 1.98.0'));
    assert.ok(text.includes('Unit tests: 1200/1200 passed'));
    assert.ok(text.includes('Shared repo agent spec'));
    assert.equal(agent.act(row, { env }).changed, false, 'a second run changes nothing');
    const after = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(after.checks.find((c) => c.name === 'round_note').ok, true);
    assert.equal(after.checks.find((c) => c.name === 'docs_stale').ok, true, 'the README line points at a real file again');

    fs.writeFileSync(note, 'todo', 'utf8');
    const short = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(short.checks.find((c) => c.name === 'round_note').detail, 'docs/ROUND156.md is too short.');
    const rewritten = agent.act(row, { env, observation: short });
    assert.equal(rewritten.ok, true);
    assert.equal(rewritten.changed, true);
    assert.ok(fs.readFileSync(note, 'utf8').includes('Version: 1.98.0'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('ci_workflow finds a missing or wrong workflow and create_ci_workflow writes the real one', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const env = agent.nodeEnv({ root: tmp });
    const workflow = path.join(tmp, '.github', 'workflows', 'check.yml');
    fs.unlinkSync(workflow);
    const before = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    const check = before.checks.find((c) => c.name === 'ci_workflow');
    assert.equal(check.ok, false);
    assert.equal(check.detail, 'No workflow file.');
    const row = agent.decide(before, { memory: agent.makeMemory() }).find((c) => c.kind === 'create_ci_workflow');
    assert.ok(row, 'the workflow action is a candidate');
    assert.equal(row.base, 0.58);
    assert.equal(row.context, 'workflow');
    const dry = agent.act(row, { env, dryRun: true, observation: before });
    assert.equal(dry.ok, true);
    assert.equal(dry.changed, true);
    assert.equal(dry.detail, 'Would create .github/workflows/check.yml.');
    assert.equal(fs.existsSync(workflow), false, 'dry-run writes nothing');
    const done = agent.act(row, { env, observation: before });
    assert.equal(done.ok, true);
    assert.equal(done.changed, true);
    assert.equal(done.detail, 'Created .github/workflows/check.yml.');
    assert.equal(fs.readFileSync(workflow, 'utf8').replace(/\r\n/g, '\n'), agent.CI_WORKFLOW_YAML);
    assert.equal(agent.act(row, { env }).changed, false);
    const after = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(after.checks.find((c) => c.name === 'ci_workflow').ok, true);
    assert.equal(after.checks.find((c) => c.name === 'ci_workflow').detail, '.github/workflows/check.yml runs npm run check.');

    fs.writeFileSync(workflow, 'name: check\non: push\njobs:\n  check:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo hi\n', 'utf8');
    const wrong = env.observe({ tests: FAKE_TESTS, ci: false, runTests: false });
    assert.equal(wrong.checks.find((c) => c.name === 'ci_workflow').ok, false);
    assert.equal(wrong.checks.find((c) => c.name === 'ci_workflow').detail, '.github/workflows/check.yml does not run npm run check.');
    const fixed = agent.act(row, { env, observation: wrong });
    assert.equal(fixed.ok, true);
    assert.equal(fixed.changed, true);
    assert.equal(fs.readFileSync(workflow, 'utf8').replace(/\r\n/g, '\n'), agent.CI_WORKFLOW_YAML);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// --- Sharper rules and observation -----------------------------------------

test('the CI cache skips gh while the git head stays the same', () => {
  const git = { head: 'abc1234', branch: 'main', dirty: false };
  const saved = {
    ci: {
      workflow: true,
      workflowFiles: ['.github/workflows/check.yml'],
      status: 'success',
      conclusion: 'success',
      runId: 7,
      headSha: 'abc1234deadbeef',
      url: 'https://example.test/run/7',
      local_head: 'abc1234',
      detail: 'Last run: success at abc1234.',
    },
  };
  const cached = agent.cachedCi(saved, git);
  assert.ok(cached);
  assert.equal(cached.status, 'success');
  assert.equal(cached.detail, 'Last run: success at abc1234.');
  assert.equal(agent.cachedCi(saved, { head: 'other99' }), null, 'a new commit checks CI again');
  assert.equal(agent.cachedCi(saved, { head: '' }), null, 'no git head means no cache');
  assert.equal(agent.cachedCi({ ci: Object.assign({}, saved.ci, { status: 'unknown' }) }, git), null, 'an unknown status is retried');
  assert.equal(agent.cachedCi({ ci: Object.assign({}, saved.ci, { status: 'in_progress' }) }, git), null, 'a run in flight is checked again');
  assert.equal(agent.cachedCi({ ci: Object.assign({}, saved.ci, { workflow: false }) }, git), null);
  assert.equal(agent.cachedCi(null, git), null);
});

test('decide lists one candidate per id and keeps the higher base', () => {
  const obs = makeObservation({ failing: ['memory_valid', 'memory_consistent'] });
  const candidates = agent.decide(obs, { memory: agent.makeMemory() });
  const repairs = candidates.filter((c) => c.kind === 'repair_memory');
  assert.equal(repairs.length, 1);
  assert.equal(repairs[0].id, 'repair_memory:memory');
  assert.equal(repairs[0].base, 0.9, 'the schema rule wins over the consistency rule');
  const ids = candidates.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length, 'every candidate id is unique');
});

test('the real cycle repairs memory, creates the round note and the CI workflow in order', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    fs.unlinkSync(path.join(tmp, 'docs', 'ROUND156.md'));
    fs.unlinkSync(path.join(tmp, '.github', 'workflows', 'check.yml'));
    const memory = {
      version: 1,
      stats: { save_observation: { wins: 1, losses: 0, tries: 5, last: '2026-12-29T20:00:00Z' } },
      blocked: [],
      history: [],
    };
    writeMemory(tmp, memory);
    const env = agent.nodeEnv({ root: tmp });
    const first = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-29T21:00:00Z' });
    assert.equal(first.chosen.kind, 'repair_memory');
    assert.equal(first.result.ok, true);
    assert.equal(first.result.changed, true);
    assert.equal(first.report_line, 'agent: Repair the agent memory · hit rate 33% (2/6) · 0 blocked');
    const repaired = JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'memory.json'), 'utf8'));
    assert.equal(agent.memoryConsistency(repaired).ok, true);
    assert.equal(repaired.stats.save_observation.losses, 4);
    assert.equal(repaired.stats.repair_memory.wins, 1);

    const second = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-29T21:01:00Z' });
    assert.equal(second.chosen.kind, 'create_round_note');
    assert.equal(second.result.ok, true);
    assert.equal(second.result.changed, true);
    assert.equal(fs.existsSync(path.join(tmp, 'docs', 'ROUND156.md')), true);
    assert.equal(second.report_line, 'agent: Create the round note · hit rate 43% (3/7) · 0 blocked');

    const third = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-29T21:02:00Z' });
    assert.equal(third.chosen.kind, 'create_ci_workflow');
    assert.equal(third.result.ok, true);
    assert.equal(third.result.changed, true);
    assert.equal(fs.existsSync(path.join(tmp, '.github', 'workflows', 'check.yml')), true);
    assert.equal(third.report_line, 'agent: Create the CI workflow · hit rate 50% (4/8) · 0 blocked');

    const fourth = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-29T21:03:00Z' });
    assert.equal(fourth.chosen.kind, 'save_observation');
    assert.equal(fourth.result.ok, true);
    assert.equal(fourth.result.changed, true);
    assert.equal(fourth.report_line, 'agent: Save the latest observation snapshot · hit rate 56% (5/9) · 0 blocked');

    const fifth = agent.run_cycle({ env, tests: FAKE_TESTS, ci: false, now: '2026-12-29T21:04:00Z' });
    assert.equal(fifth.chosen.kind, 'save_observation');
    assert.equal(fifth.result.changed, false);
    assert.equal(fifth.report_line, 'agent: Save the latest observation snapshot · hit rate 60% (6/10) · 0 blocked');
    const saved = JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'memory.json'), 'utf8'));
    assert.equal(saved.history.length, 5);
    assert.deepEqual(saved.history.map((entry) => entry.kind), ['repair_memory', 'create_round_note', 'create_ci_workflow', 'save_observation', 'save_observation']);
    assert.equal(agent.memoryValid(saved).ok, true);
    assert.equal(agent.memoryConsistency(saved).ok, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// --- CLI, browser and repo health ------------------------------------------

test('the CLI status prints the recent trend and context confidence', () => {
  const tmp = copyRepo();
  try {
    makeHealthy(tmp, FAKE_TESTS.total);
    const memory = {
      version: 1,
      stats: { fix_docs_index: { wins: 2, losses: 1, tries: 3, last: '2026-12-29T20:02:00Z' } },
      blocked: [],
      history: historyFor('fix_docs_index', 'readme', [false, true, true]),
    };
    writeMemory(tmp, memory);
    const env = { ...process.env, DS_AGENT_ROOT: tmp, DS_AGENT_CI: '0' };
    const cli = path.join(tmp, 'tools', 'agent-cli.mjs');
    const text = spawnSync(process.execPath, [cli, 'status'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 90000 });
    assert.equal(text.status, 0, text.stderr);
    assert.ok(text.stdout.includes('recent 10: 67% (2/3) · trend up'), text.stdout);
    assert.ok(text.stdout.includes('fix_docs_index: 2 wins / 1 losses (60%) · confidence medium (43%)'), text.stdout);
    assert.ok(text.stdout.includes('context readme: 2 wins / 1 losses · recent 71% · streak 0 · confidence medium (43%) · trend up'), text.stdout);
    const json = spawnSync(process.execPath, [cli, 'status', '--json'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 90000 });
    assert.equal(json.status, 0, json.stderr);
    const status = JSON.parse(json.stdout);
    assert.equal(status.recent.trend, 'up');
    assert.equal(status.recent.tries, 3);
    assert.equal(status.max_cooldown_ms, 7 * 24 * 60 * 60 * 1000);
    assert.equal(status.per_kind.fix_docs_index.trend, 'up');
    assert.equal(status.per_kind.fix_docs_index.contexts.readme.confidence_label, 'medium');
    assert.equal(status.per_kind.fix_docs_index.contexts.readme.trend, 'up');

    fs.unlinkSync(path.join(tmp, 'docs', 'ROUND156.md'));
    const dry = spawnSync(process.execPath, [cli, 'run', '--dry-run', '--json'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 90000 });
    assert.equal(dry.status, 0, dry.stderr);
    const dryReport = JSON.parse(dry.stdout);
    assert.equal(dryReport.dry_run, true);
    assert.equal(dryReport.chosen.kind, 'create_round_note');
    assert.equal(dryReport.result, null);
    for (const name of ['round_note', 'memory_consistent', 'ci_workflow']) {
      assert.ok(dryReport.observation.checks.some((c) => c.name === name), name + ' is observed by the CLI');
    }
    assert.equal(dryReport.observation.checks.find((c) => c.name === 'round_note').ok, false);
    const run = spawnSync(process.execPath, [cli, 'run'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 120000 });
    assert.equal(run.status, 0, run.stderr);
    assert.ok(run.stdout.includes('agent: Create the round note · hit rate 75% (3/4) · 0 blocked'), run.stdout);
    assert.ok(fs.existsSync(path.join(tmp, 'docs', 'ROUND156.md')));

    fs.writeFileSync(path.join(tmp, 'tests-result.json'), JSON.stringify({ total: 1200, passed: 1200, failed: 0, skipped: 0, command: 'from-file' }), 'utf8');
    const reuse = spawnSync(process.execPath, [cli, 'run', '--tests-json', 'tests-result.json'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 120000 });
    assert.equal(reuse.status, 0, reuse.stderr);
    assert.ok(reuse.stdout.includes('agent: Save the latest observation snapshot · hit rate 80% (4/5) · 0 blocked'), reuse.stdout);
    const savedObservation = JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'observation.json'), 'utf8'));
    assert.equal(savedObservation.tests.command, 'from-file');
    assert.equal(savedObservation.tests.total, 1200);
    assert.equal(savedObservation.checks.find((c) => c.name === 'observation_current').ok, true);
    const missing = spawnSync(process.execPath, [cli, 'run', '--tests-json', 'missing.json'], { cwd: tmp, encoding: 'utf8', env, windowsHide: true, timeout: 90000 });
    assert.equal(missing.status, 1);
    assert.ok(missing.stderr.includes('could not read the tests file missing.json'), missing.stderr);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('the browser environment repairs inconsistent memory and keeps the shared line', () => {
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
  const report = agent.run_cycle({ env, version: '1.98.0', now: '2026-12-29T21:00:00Z' });
  assert.equal(report.observation.checks.find((c) => c.name === 'memory_consistent').ok, false);
  assert.equal(report.chosen.kind, 'repair_memory');
  assert.equal(report.result.ok, true);
  assert.equal(report.result.changed, true);
  assert.equal(report.report_line, 'agent: Repair the agent memory · hit rate 20% (1/5) · 0 blocked');
  const repaired = JSON.parse(storage.getItem('ds.agent.v1'));
  assert.equal(repaired.stats.save_observation.losses, 4);
  assert.equal(agent.memoryConsistency(repaired).ok, true);
  const status = agent.status({ env });
  assert.equal(status.recent.tries, 1);
  assert.equal(status.recent.trend, 'flat');
  assert.equal(status.per_kind.repair_memory.contexts.memory.tries, 1);
  const second = agent.run_cycle({ env, version: '1.98.0', now: '2026-12-29T21:01:00Z' });
  assert.equal(second.chosen.kind, 'save_observation');
  assert.equal(second.report_line, 'agent: Save the latest observation snapshot · hit rate 33% (2/6) · 0 blocked');
});

test('the docs, package, lockfile and built bundle agree on 1.98.0', () => {
  assert.equal(pkg.version, '1.98.0');
  assert.equal(lock.version, '1.98.0');
  assert.equal(lock.packages[''].version, '1.98.0');
  assert.match(built, /\/\/ @version\s+1\.98\.0\b/);
  assert.match(meta, /\/\/ @version\s+1\.98\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.98.0';"));
  assert.match(changelog, /^## 1\.98\.0 /m);
  for (const word of ['round_note', 'memory_consistent', 'create_round_note', 'create_ci_workflow', 'cooldown', 'recent']) {
    assert.ok(changelog.includes(word), 'the changelog mentions ' + word);
  }
  assert.ok(readme.includes('1.98.0'));
  for (const word of ['round_note', 'memory_consistent', 'create_round_note', 'create_ci_workflow']) {
    assert.ok(readme.includes(word), 'the README mentions ' + word);
  }
  assert.ok(readme.includes('docs/ROUND150.md'));
  assert.ok(readme.includes('docs/research/round-1.98.0.md'));
  assert.ok(verify.includes('## 104. '));
  assert.ok(verify.includes('(1.98.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND150.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.98.0.md')));
  assert.equal(pkg.scripts['test:round150'], 'node tools/round150-check.js');
  const pins = [
    'function cooldownFor(',
    'function recentFromEntries(',
    'function memoryConsistency(',
    'function repairMemoryData(',
    'function cachedCi(',
    'MAX_COOLDOWN_MS',
    'Create the round note',
    'Create the CI workflow',
  ];
  for (const pin of pins) assert.ok(built.includes(pin), pin + ' is in the built bundle');
});

test('the real repo passes every agent check including the new checks', () => {
  const env = agent.nodeEnv({ root });
  const count = Number((/npm test\s+#\s+(\d+) tests, no dependencies/.exec(readme) || [])[1] || 0);
  assert.ok(count > 1100, 'README.md shows the real test count');
  const obs = env.observe({ runTests: false, ci: false, tests: { total: count, passed: count, failed: 0, skipped: 0, command: agent.TEST_COMMAND } });
  assert.equal(obs.version, '1.98.0');
  assert.ok(Array.isArray(obs.checks) && obs.checks.length >= 19);
  const failed = obs.checks.filter((check) => !check.ok);
  assert.deepEqual(failed, [], 'all repo checks pass: ' + JSON.stringify(failed));
  for (const name of ['round_note', 'memory_consistent', 'ci_workflow']) {
    assert.ok(obs.checks.some((check) => check.name === name), name + ' is observed');
  }
  assert.match(obs.tests_signature, /^[0-9a-f]{64}$/);
  assert.equal(typeof obs.git, 'object');
  const observation = JSON.parse(fs.readFileSync(path.join(root, '.agent', 'observation.json'), 'utf8'));
  assert.equal(observation.version, '1.98.0');
  assert.equal(observation.tests_signature, obs.tests_signature);
  assert.equal(observation.checks.find((check) => check.name === 'observation_current').ok, true);
  for (const name of ['round_note', 'memory_consistent', 'ci_workflow']) {
    assert.equal(observation.checks.find((check) => check.name === name).ok, true);
  }
  const memory = JSON.parse(fs.readFileSync(path.join(root, '.agent', 'memory.json'), 'utf8'));
  assert.equal(agent.memoryValid(memory).ok, true);
  assert.equal(agent.memoryConsistency(memory).ok, true);
  assert.ok(memory.history.length >= 1);
  const status = agent.status({ env });
  assert.match(status.report_line, /^agent: .+ · hit rate \d+% \(\d+\/\d+\) · \d+ blocked$/);
  assert.equal(status.recent.window, 10);
  assert.ok(['up', 'down', 'flat'].includes(status.recent.trend));
  for (const kind of Object.keys(status.per_kind)) {
    assert.ok('contexts' in status.per_kind[kind]);
    assert.ok('trend' in status.per_kind[kind]);
    for (const ctx of Object.keys(status.per_kind[kind].contexts)) {
      assert.ok('confidence_label' in status.per_kind[kind].contexts[ctx]);
      assert.ok('trend' in status.per_kind[kind].contexts[ctx]);
    }
  }
});
