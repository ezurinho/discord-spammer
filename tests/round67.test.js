'use strict';

// Round 67: channel slowmode awareness (the check line names it, Legit warns
// when its delay is shorter) and dedupe queue (one click drops repeated rows),
// plus the panel contract.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');
const api = require('../src/api.js');
const doctor = require('../src/doctor.js');

const shell = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui-shell.js'), 'utf8');
const ui = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
const built = fs.readFileSync(path.join(__dirname, '..', 'discord-spammer.user.js'), 'utf8');
const CHANNEL = '123456789012345678';
const TOKEN = 'test-token.payload.signature';

test('dedupeMessages drops repeated rows and keeps the first copy', () => {
  const result = core.dedupeMessages('alpha\nbravo\nalpha\ncharlie\nbravo');
  assert.equal(result.removed, 2);
  assert.equal(result.count, 3);
  assert.equal(result.text, 'alpha\nbravo\ncharlie');
  // No repeats returns the composer text untouched.
  const clean = 'one\ntwo\nthree';
  assert.equal(core.dedupeMessages(clean).removed, 0);
  assert.equal(core.dedupeMessages(clean).text, clean);
  // Surrounding blank lines do not become rows or duplicates.
  const blank = core.dedupeMessages('  one  \n\none\n');
  assert.equal(blank.removed, 1);
  assert.equal(blank.text, 'one');
  // An empty queue has nothing to remove.
  assert.deepEqual(core.dedupeMessages(''), { text: '', removed: 0, count: 0 });
  assert.deepEqual(core.dedupeMessages(null), { text: '', removed: 0, count: 0 });
});

test('dedupeMessages keeps a fenced block whole and counts it like the board', () => {
  const text = [
    'hello',
    '```',
    'line one',
    'line two',
    '```',
    '```',
    'line one',
    'line two',
    '```',
    'hello',
  ].join('\n');
  const result = core.dedupeMessages(text);
  assert.equal(result.removed, 2);
  assert.equal(result.count, 2);
  assert.equal(result.text, 'hello\n```\nline one\nline two\n```');
  // The count matches the duplicate warning on the same text.
  const board = core.queueBoard(text);
  assert.equal(core.duplicateLines(board.items.map((item) => item.text)).count, result.removed);
});

test('slowmodeSeconds reads a Discord value and clamps it', () => {
  assert.equal(core.LIMITS.slowmodeMax, 21600);
  assert.equal(core.slowmodeSeconds(0), 0);
  assert.equal(core.slowmodeSeconds(5), 5);
  assert.equal(core.slowmodeSeconds('30'), 30);
  assert.equal(core.slowmodeSeconds(5.6), 6);
  assert.equal(core.slowmodeSeconds(-10), 0);
  assert.equal(core.slowmodeSeconds('abc'), 0);
  assert.equal(core.slowmodeSeconds(null), 0);
  assert.equal(core.slowmodeSeconds(999999), 21600);
});

test('slowmodeWarning is empty when the timing already waits long enough', () => {
  assert.equal(core.slowmodeWarning(0, { legitDelay: 3 }), '');
  assert.equal(core.slowmodeWarning(5, { legitDelay: 5 }), '');
  assert.equal(core.slowmodeWarning(5, { legitDelay: 12 }), '');
  assert.equal(core.slowmodeWarning(5, { legitDelay: 3, paceMode: 'rage' }), '');
  assert.equal(core.slowmodeWarning(5, {}), 'Slowmode is 5 s; legit delay is 1 s.');
  assert.equal(core.slowmodeWarning(10, { legitDelay: 3, paceMode: 'legit' }),
    'Slowmode is 10 s; legit delay is 3 s.');
  assert.equal(core.slowmodeWarning('bad', { legitDelay: 3 }), '');
});

test('api reads rate_limit_per_user as slowmode and clamps it', async () => {
  assert.equal(api.slowmode(10), 10);
  assert.equal(api.slowmode('15'), 15);
  assert.equal(api.slowmode(-1), 0);
  assert.equal(api.slowmode(''), 0);
  assert.equal(api.slowmode(999999), 21600);

  const info = await api.channelInfo({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({
      status: 200,
      json: async () => ({ id: CHANNEL, name: 'general', type: 0, rate_limit_per_user: 10 }),
    }),
  });
  assert.equal(info.ok, true);
  assert.equal(info.slowmode, 10);

  const plain = await api.channelInfo({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({ status: 200, json: async () => ({ id: CHANNEL, name: 'general', type: 0 }) }),
  });
  assert.equal(plain.slowmode, 0);
});

test('the doctor names slowmode and warns when the legit delay is shorter', () => {
  const base = {
    version: '1.10.0',
    latest: { tag: 'v1.10.0' },
    browser: { ua: 'Chrome/130' },
    mount: 'light',
    storage: { ok: true },
    presets: { count: 36, maxWidth: 40 },
    update: { url: 'https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js' },
    channel: { label: '#general', direct: false },
    queue: { count: 1, totalChars: 5, warnings: 0 },
    api: { channelId: CHANNEL, hasToken: true, name: 'general', direct: false, slowmode: 10 },
  };
  const short = doctor.buildReport({
    ...base,
    config: { messages: ['hello'], maxSends: 30, dryRun: true, paceMode: 'legit', legitDelay: 3 },
  });
  const row = short.rows.find((item) => item.key === 'channel');
  assert.equal(row.state, 'warn');
  assert.match(row.detail, /Slowmode 10 s/);
  assert.match(row.detail, /Legit delay is 3 s/);

  const fine = doctor.buildReport({
    ...base,
    config: { messages: ['hello'], maxSends: 30, dryRun: true, paceMode: 'legit', legitDelay: 12 },
  });
  const okRow = fine.rows.find((item) => item.key === 'channel');
  assert.equal(okRow.state, 'ok');
  assert.match(okRow.detail, /Slowmode 10 s/);
  assert.ok(!okRow.detail.includes('Legit delay'));

  // Rage waits on retry_after, so it never carries the legit delay warning.
  const rage = doctor.buildReport({
    ...base,
    config: { messages: ['hello'], maxSends: 30, dryRun: true, paceMode: 'rage', legitDelay: 3 },
  });
  assert.equal(rage.rows.find((item) => item.key === 'channel').state, 'ok');
});

test('the panel wires slowmode and dedupe queue', () => {
  assert.ok(shell.includes('<button data-act="dedupeQueue" type="button">dedupe queue</button>'));
  assert.ok(ui.includes('function dedupeQueue() {'));
  assert.ok(ui.includes('const result = C.dedupeMessages(area.value);'));
  assert.ok(ui.includes("setNotice('Removed ' + result.removed + ' duplicate line'"));
  assert.ok(ui.includes("setNotice('Every line is different.');"));
  assert.ok(ui.includes("shell.querySelector('[data-act=\"dedupeQueue\"]')"));
  assert.ok(ui.includes("node.textContent = '#' + apiChannel.name + (slow ? ' · slowmode ' + slow + ' s' : '') + kind + nsfw + ' · channel ready'"));
  assert.ok(ui.includes('C.slowmodeWarning(info.slowmode, frozen)'));
  assert.ok(ui.includes('slowmode: apiChannel && apiChannel.slowmode ? apiChannel.slowmode : 0,'));
  assert.ok(ui.includes("if (slowWarn) logEntry('warn', API.target({ channelId: info.id, name: info.name }) + ' · ' + slowWarn);"));
});

test('docs, package and built bundle agree on 1.81.0', () => {
  assert.equal(pkg.version, '1.81.0');
  assert.match(built, /\/\/ @version\s+1.81.0\b/);
  assert.ok(ui.includes("const VERSION = '1.81.0';"));
  const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
  assert.ok(readme.includes('Slowmode'));
  assert.ok(readme.includes('Dedupe queue'));
  const changelog = fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8');
  assert.match(changelog, /^## 1\.10\.0\b/m);
});
