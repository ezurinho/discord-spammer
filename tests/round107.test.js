'use strict';

// Round 107: safe retries, quiet send, clear errors and the empty config import.
// - A nonce with enforce_nonce makes a retry of the same line safe.
// - no pings (allowed_mentions parse []) and silent send (flags 4096).
// - 400/404 replies show the real Discord reason; a global 429 is named.
// - A line over 2000 chars after render is skipped before the request.
// - Importing a config with an empty queue works again.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const api = require('../src/api.js');
const core = require('../src/core.js');
const doctor = require('../src/doctor.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const boot = fs.readFileSync(path.join(root, 'src', 'boot.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');
const meta = fs.readFileSync(path.join(root, 'discord-spammer.meta.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const verify = fs.readFileSync(path.join(root, 'docs', 'VERIFY.md'), 'utf8');

const CHANNEL = '123456789012345678';
const TOKEN = 'test-token.payload.signature';

test('buildRequest adds nonce and enforce_nonce only when a nonce is given', () => {
  const plain = api.buildRequest(CHANNEL, TOKEN, 'hi');
  assert.deepEqual(JSON.parse(plain.options.body), { content: 'hi' });

  const safe = api.buildRequest(CHANNEL, TOKEN, 'hi', { nonce: 'dsabc-1' });
  assert.deepEqual(JSON.parse(safe.options.body), {
    content: 'hi',
    nonce: 'dsabc-1',
    enforce_nonce: true,
  });

  const long = api.buildRequest(CHANNEL, TOKEN, 'hi', { nonce: 'a'.repeat(40) });
  assert.equal(JSON.parse(long.options.body).nonce.length, 25);

  const junk = api.buildRequest(CHANNEL, TOKEN, 'hi', { nonce: 'ds 12/34!' });
  assert.equal(JSON.parse(junk.options.body).nonce, 'ds1234');

  const empty = api.buildRequest(CHANNEL, TOKEN, 'hi', { nonce: '   ' });
  assert.equal('nonce' in JSON.parse(empty.options.body), false);
  assert.equal('enforce_nonce' in JSON.parse(empty.options.body), false);
});

test('buildRequest adds allowed_mentions and flags only when quiet send is on', () => {
  const pings = api.buildRequest(CHANNEL, TOKEN, 'hi <@123>', { noPings: true });
  assert.deepEqual(JSON.parse(pings.options.body).allowed_mentions, { parse: [] });
  assert.equal('flags' in JSON.parse(pings.options.body), false);

  const silent = api.buildRequest(CHANNEL, TOKEN, 'hi', { silent: true });
  assert.equal(JSON.parse(silent.options.body).flags, 4096);
  assert.equal('allowed_mentions' in JSON.parse(silent.options.body), false);

  const both = api.buildRequest(CHANNEL, TOKEN, 'hi', { noPings: true, silent: true });
  const body = JSON.parse(both.options.body);
  assert.deepEqual(body.allowed_mentions, { parse: [] });
  assert.equal(body.flags, 4096);

  const off = api.buildRequest(CHANNEL, TOKEN, 'hi', { noPings: false, silent: false });
  assert.equal('allowed_mentions' in JSON.parse(off.options.body), false);
  assert.equal('flags' in JSON.parse(off.options.body), false);
});

test('send passes nonce, noPings and silent to the request body', async () => {
  let seen = null;
  const result = await api.send({
    channelId: CHANNEL,
    token: TOKEN,
    content: 'hello <@123>',
    nonce: 'dsrun-0',
    noPings: true,
    silent: true,
    fetchImpl: async (url, options) => {
      seen = JSON.parse(options.body);
      return { status: 200, json: async () => ({ id: 'm1' }) };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.nonce, 'dsrun-0');
  assert.equal(seen.enforce_nonce, true);
  assert.deepEqual(seen.allowed_mentions, { parse: [] });
  assert.equal(seen.flags, 4096);
  assert.ok(!JSON.stringify(seen).includes(TOKEN));

  let calls = 0;
  const dry = await api.send({
    channelId: CHANNEL,
    token: TOKEN,
    content: 'hello',
    nonce: 'dsrun-0',
    dryRun: true,
    fetchImpl: async () => {
      calls += 1;
      return { status: 200, json: async () => ({}) };
    },
  });
  assert.equal(calls, 0);
  assert.equal(dry.dry, true);
});

test('errorDetail reads the Discord message and the first field error', () => {
  const form = api.classify(400, {
    code: 50035,
    message: 'Invalid Form Body',
    errors: {
      content: {
        _errors: [{ code: 'BASE_TYPE_MAX_LENGTH', message: 'Must be 2000 or fewer in length.' }],
      },
    },
  });
  assert.equal(form.kind, 'other');
  assert.equal(form.error, 'Discord answered 400: Invalid Form Body: content: Must be 2000 or fewer in length.');

  const nested = api.classify(400, {
    code: 50035,
    message: 'Invalid Form Body',
    errors: {
      embeds: {
        0: {
          description: {
            _errors: [{ code: 'BASE_TYPE_MAX_LENGTH', message: 'Must be 4096 or fewer in length.' }],
          },
        },
      },
    },
  });
  assert.match(nested.error, /embeds\.0\.description: Must be 4096 or fewer in length\./);

  const rootError = api.classify(400, {
    code: 50035,
    message: 'Invalid Form Body',
    errors: { _errors: [{ code: 'APPLICATION_COMMAND_TOO_LARGE', message: 'Command exceeds maximum size (8000)' }] },
  });
  assert.match(rootError.error, /Command exceeds maximum size \(8000\)\./);

  const missing = api.classify(404, { message: 'Unknown Channel', code: 10003 });
  assert.equal(missing.error, 'Discord answered 404: Unknown Channel.');

  assert.equal(api.classify(400, null).error, 'Discord answered 400.');
  assert.equal(api.classify(400, { message: 'Bad' }).error, 'Discord answered 400: Bad.');
  assert.equal(api.errorDetail({ message: 'x'.repeat(500) }).length <= 240, true);
});

test('channelInfo names a missing channel and adds the detail on other errors', async () => {
  const missing = await api.channelInfo({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({ status: 404, json: async () => ({ message: 'Unknown Channel', code: 10003 }) }),
  });
  assert.equal(missing.ok, false);
  assert.equal(missing.status, 404);
  assert.equal(missing.error, 'Channel not found. Check the channel ID.');

  const bad = await api.channelInfo({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({ status: 400, json: async () => ({ message: 'Invalid Form Body' }) }),
  });
  assert.equal(bad.error, 'Discord answered 400: Invalid Form Body.');

  const expired = await api.channelInfo({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({ status: 401, json: async () => ({}) }),
  });
  assert.equal(expired.error, 'Token expired or invalid.');
});

test('classify marks a global 429 from the body or the headers', () => {
  const fromBody = api.classify(429, { retry_after: 2.5, global: true });
  assert.equal(fromBody.global, true);
  assert.equal(fromBody.retryAfter, 2.5);

  const fromFlag = api.classify(429, { retry_after: 1 }, { 'X-RateLimit-Global': 'true' });
  assert.equal(fromFlag.global, true);

  const fromScope = api.classify(429, { retry_after: 1 }, { 'X-RateLimit-Scope': 'global' });
  assert.equal(fromScope.global, true);

  const plain = api.classify(429, { retry_after: 1, global: false }, { 'X-RateLimit-Scope': 'user' });
  assert.equal(plain.global, false);
  assert.equal(api.classify(429, { retry_after: 1 }).global, false);
});

test('normalizeConfig keeps noPings and silent off by default and true when set', () => {
  const base = core.normalizeConfig({});
  assert.equal(base.noPings, false);
  assert.equal(base.silent, false);

  const on = core.normalizeConfig({ noPings: true, silent: true });
  assert.equal(on.noPings, true);
  assert.equal(on.silent, true);

  const junk = core.normalizeConfig({ noPings: 'yes', silent: 1 });
  assert.equal(junk.noPings, false);
  assert.equal(junk.silent, false);

  const snap = core.snapshotConfig({ messages: ['hi'], noPings: true, silent: true });
  assert.equal(snap.noPings, true);
  assert.equal(snap.silent, true);
});

test('sendNonce is short, stable and unique per queue index', () => {
  const a = core.sendNonce('abc123', 0);
  const b = core.sendNonce('abc123', 1);
  assert.equal(a, core.sendNonce('abc123', 0));
  assert.notEqual(a, b);
  assert.ok(a.length <= 25);
  assert.match(a, /^ds[A-Za-z0-9_-]+-[0-9a-z]+$/);
  assert.ok(core.sendNonce('x'.repeat(40), 9999).length <= 25);
  assert.equal(core.sendNonce('bad id!', 0), 'dsbadid-0');
  assert.equal(core.sendNonce('', 0), 'dsrun-0');
  assert.equal(core.sendNonce('abc', -5), 'dsabc-0');
});

test('rateLine names a global limit', () => {
  assert.equal(
    core.rateLine({ limit: 5, remaining: 0, resetAfter: 5, at: 1000, global: true }, 1000),
    'global limit · resets 5.0s',
  );
  assert.equal(
    core.rateLine({ limit: 5, remaining: 0, resetAfter: 5, at: 1000, global: true }, 7000),
    'global limit · ready',
  );
  assert.equal(
    core.rateLine({ limit: 5, remaining: 0, resetAfter: 5, at: 1000 }, 1000),
    'bucket empty · resets 5.0s',
  );
});

test('the run loop sends a nonce per line and reuses it on retry', () => {
  assert.ok(ui.includes("const runId = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);"));
  const sendAt = ui.indexOf('nonce: C.sendNonce(runId, index),');
  assert.ok(sendAt > 0, 'the send call carries the nonce');
  const retryAt = ui.indexOf('while (true) {', ui.indexOf('setLineState(item.text, \'sending\', slot);'));
  const doneAt = ui.indexOf('if (id !== token) return;', retryAt);
  assert.ok(retryAt > 0 && sendAt > retryAt && sendAt < doneAt, 'the nonce is built inside the retry loop');
  assert.ok(ui.indexOf('index += 1;', sendAt) > sendAt, 'the index moves only after the send');
  assert.ok(boot.includes('nonce: api.nonce,'));
  assert.ok(boot.includes('noPings: config.noPings === true,'));
  assert.ok(boot.includes('silent: config.silent === true,'));
});

test('the run loop skips a line over 2000 chars after render', () => {
  const at = ui.indexOf('if (text.length > C.LIMITS.maxLength) {');
  assert.ok(at > 0);
  const block = ui.slice(at, ui.indexOf('const guardKey = C.repeatKey', at));
  assert.ok(block.includes('failed += 1;'));
  assert.ok(block.includes('failedLines.push(item.text);'));
  assert.ok(block.includes("logEntry('err', sendLabel + ' · over 2000 chars after render · skipped');"));
  assert.ok(block.includes('index += 1;'));
  assert.ok(block.includes('turn += 1;'));
  assert.ok(block.includes('continue;'));
});

test('a global 429 is named in the log, notice and bucket line', () => {
  assert.ok(ui.includes("' · 429' + (globalLimit ? ' global' : '') + ' · wait '"));
  assert.ok(ui.includes("(globalLimit ? 'Discord global rate limit.' : 'Discord rate limit.')"));
  assert.ok(ui.includes('global: globalLimit,'));
  assert.ok(ui.includes("' · 429' + (result.global ? ' global' : '') + ' · rage retries at once'"));
});

test('only a retryable reply gets another try', () => {
  const start = ui.indexOf('if (!result || result.ok || result.rateLimited) break;');
  const end = ui.indexOf('attempt += 1;', start);
  assert.ok(start > 0 && end > start);
  const block = ui.slice(start, end);
  assert.ok(block.includes('if (!result.retryable) break;'));
  assert.ok(block.includes('if (attempt >= 2) break;'));
});

test('the quiet switches are in the panel and wired to the config', () => {
  assert.ok(shell.includes('id="noPings"'));
  assert.ok(shell.includes('<b>no pings</b>'));
  assert.ok(shell.includes('id="silent"'));
  assert.ok(shell.includes('<b>silent send</b>'));
  assert.ok(ui.includes("noPings: field('noPings').checked,"));
  assert.ok(ui.includes("silent: field('silent').checked,"));
  assert.ok(ui.includes("field('noPings').checked = config.noPings === true;"));
  assert.ok(ui.includes("field('silent').checked = config.silent === true;"));
  const report = doctor.buildReport({
    version: '1.49.0',
    config: { messages: ['hi'], dryRun: true, noPings: true, silent: true },
  });
  const mode = report.rows.find((row) => row.key === 'mode');
  assert.ok(mode.detail.includes('No pings is on.'));
  assert.ok(mode.detail.includes('Silent send is on.'));
});

test('importConfig accepts an empty queue and shows a notice', () => {
  const start = ui.indexOf('async function importConfig(file) {');
  const end = ui.indexOf('function logFileName(', start);
  assert.ok(start > 0 && end > start);
  const body = ui.slice(start, end);
  assert.ok(body.includes("if (!raw || !Array.isArray(raw.messages)) throw new Error('The file has no messages.');"));
  assert.equal(body.includes('raw.messages.length'), false, 'an empty messages list is allowed');
  assert.ok(body.includes("setNotice('Config imported from ' + file.name + '.');"));
  assert.ok(body.includes('paint();'));
});

test('the built bundle carries the round 107 changes', () => {
  for (const pin of [
    'function cleanNonce',
    'function errorDetail',
    'function isGlobalRateLimit',
    'function sendNonce',
    'nonce: C.sendNonce(runId, index),',
    'over 2000 chars after render',
    'global limit · resets',
    'id="noPings"',
    'id="silent"',
    'nonce: api.nonce',
    'noPings: config.noPings === true',
    'silent: config.silent === true',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});

test('docs, package and built bundle agree on 1.49.0', () => {
  assert.equal(pkg.version, '1.49.0');
  assert.match(built, /\/\/ @version\s+1\.49\.0\b/);
  assert.match(meta, /\/\/ @version\s+1\.49\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.49.0';"));
  assert.ok(readme.includes('Release 1.49.0 adds **safe retries**'));
  assert.match(changelog, /^## 1\.49\.0 - 2026-12-22$/m);
  assert.ok(verify.includes('## 61. Safe retries, quiet send and clear errors (1.49.0)'));
  assert.equal(pkg.scripts['test:round107'], 'node tools/round107-check.js');
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND107.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.49.0.md')));
});
