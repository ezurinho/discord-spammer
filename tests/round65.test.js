'use strict';

// Round 65: queue row remove, queue file import/export, scheduled start
// (HH:MM local), duplicate-safe resend for 60 s, and the docs/UI contract.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const shell = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui-shell.js'), 'utf8');
const ui = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
const built = fs.readFileSync(path.join(__dirname, '..', 'discord-spammer.user.js'), 'utf8');

test('startAt normalizes HH:MM and rejects bad times', () => {
  assert.equal(core.normalizeStartAt('9:05'), '09:05');
  assert.equal(core.normalizeStartAt('23:59'), '23:59');
  assert.equal(core.normalizeStartAt('00:00'), '00:00');
  assert.equal(core.normalizeStartAt('24:00'), '');
  assert.equal(core.normalizeStartAt('12:60'), '');
  assert.equal(core.normalizeStartAt('noon'), '');
  assert.equal(core.normalizeStartAt(''), '');
  assert.equal(core.normalizeStartAt(null), '');
  assert.equal(core.normalizeConfig({}).startAt, '');
  assert.equal(core.normalizeConfig({ startAt: '7:30' }).startAt, '07:30');
  assert.equal(core.normalizeConfig({ startAt: '99:99' }).startAt, '');
});

test('nextStartMs is later today or tomorrow and 0 when empty', () => {
  const base = new Date(2026, 11, 15, 10, 0, 0).getTime();
  const today = new Date(2026, 11, 15, 10, 30, 0).getTime();
  const tomorrow = new Date(2026, 11, 16, 9, 0, 0).getTime();
  assert.equal(core.nextStartMs(base, '10:30'), today);
  assert.equal(core.nextStartMs(base, '09:00'), tomorrow);
  // The exact minute counts as past: the next target is tomorrow.
  assert.equal(core.nextStartMs(base, '10:00'), new Date(2026, 11, 16, 10, 0, 0).getTime());
  assert.equal(core.nextStartMs(base, ''), 0);
  assert.equal(core.nextStartMs(base, 'bad'), 0);
  assert.ok(core.nextStartMs(base, '23:59') > base);
});

test('formatCountdown reads mm:ss under an hour and h mm above', () => {
  assert.equal(core.formatCountdown(45000), '00:45');
  assert.equal(core.formatCountdown(60000), '01:00');
  assert.equal(core.formatCountdown(120000), '02:00');
  assert.equal(core.formatCountdown(3660000), '1h 01m');
  assert.equal(core.formatCountdown(0), '00:00');
  assert.equal(core.formatCountdown(-500), '00:00');
  assert.equal(core.formatCountdown(300, () => 0), '00:01');
});

test('removeMessage drops one row and keeps a fenced block whole', () => {
  assert.equal(core.removeMessage('alpha\nbravo\ncharlie', 1), 'alpha\ncharlie');
  assert.equal(core.removeMessage('alpha\nbravo\ncharlie', 0), 'bravo\ncharlie');
  assert.equal(core.removeMessage('alpha\nbravo', 1), 'alpha');
  assert.equal(core.removeMessage('only', 0), '');
  assert.equal(core.removeMessage('alpha\nbravo', 5), 'alpha\nbravo');
  assert.equal(core.removeMessage('alpha\nbravo', -1), 'alpha\nbravo');
  const withBlock = 'one\n```\nline a\nline b\n```\ntwo';
  assert.deepEqual(core.parseMessages(core.removeMessage(withBlock, 1)), ['one', 'two']);
  assert.deepEqual(core.parseMessages(core.removeMessage(withBlock, 0)), ['```\nline a\nline b\n```', 'two']);
  assert.equal(core.removeMessage(null, 0), '');
});

test('parseQueueFile reads txt lines and fenced blocks with BOM and CRLF', () => {
  assert.deepEqual(core.parseQueueFile('q.txt', '\uFEFFalpha\r\n\r\nbravo\r\n'), ['alpha', 'bravo']);
  const fenced = '```\nline a\nline b\n```\nlast';
  assert.deepEqual(core.parseQueueFile('Q.TXT', fenced), ['```\nline a\nline b\n```', 'last']);
  assert.throws(() => core.parseQueueFile('q.txt', '   '), /at least one/);
  assert.throws(() => core.parseQueueFile('q.json', '[]'), /\.txt or \.csv/);
  assert.throws(() => core.parseQueueFile('q.csv', Array.from({ length: 51 }, (_, i) => 'm' + i).join('\n')), /50 messages or fewer/);
  assert.throws(() => core.parseQueueFile('q.txt', 'x'.repeat(2001)), /longer than 2000/);
});

test('parseQueueFile reads the first CSV column with RFC-4180 quoting', () => {
  const csv = '\uFEFFmessage,other\r\n"hello, world",1\r\n"say ""hi""",2\r\n"two\nlines",3\r\n\r\nplain,4\r\n';
  assert.deepEqual(core.parseQueueFile('queue.csv', csv), ['hello, world', 'say "hi"', 'two\nlines', 'plain']);
  // No header: the first row is a message.
  assert.deepEqual(core.parseQueueFile('queue.csv', '"alpha"\r\n"beta"\r\n'), ['alpha', 'beta']);
  // A header is only skipped when the first cell names the message column.
  assert.deepEqual(core.parseQueueFile('queue.csv', 'message\r\nalpha\r\n'), ['alpha']);
  assert.throws(() => core.parseQueueFile('queue.csv', ''), /at least one/);
});

test('formatQueueFile writes txt and csv that parseQueueFile reads back', () => {
  const messages = ['alpha', 'hello, "world"', 'two\nlines'];
  const csv = core.formatQueueFile(messages, 'csv');
  assert.equal(csv, '"alpha"\r\n"hello, ""world"""\r\n"two\nlines"\r\n');
  assert.deepEqual(core.parseQueueFile('q.csv', csv), messages);
  const txt = core.formatQueueFile(messages, 'txt');
  assert.equal(txt, 'alpha\nhello, "world"\n```\ntwo\nlines\n```\n');
  // A multi-line message lives in the composer as a fenced code block, so a
  // txt round trip returns that fenced form; a CSV cell stays raw and the
  // panel wraps it in a fence on import.
  assert.deepEqual(core.parseQueueFile('q.txt', txt), ['alpha', 'hello, "world"', '```\ntwo\nlines\n```']);
  assert.deepEqual(core.parseQueueFile('q.csv', core.formatQueueFile(['```\ntwo\nlines\n```'], 'csv')), ['```\ntwo\nlines\n```']);
  assert.equal(core.formatQueueFile([], 'csv'), '');
  assert.equal(core.formatQueueFile([], 'txt'), '');
  assert.equal(core.formatQueueFile(['```\nfenced\n```'], 'txt'), '```\nfenced\n```\n');
});

test('repeat guard keys by channel and text and expires after 60 s', () => {
  const now = 1000000;
  const key = core.repeatKey('123', 'hello');
  assert.equal(key, '123|hello');
  assert.equal(core.repeatKey('456', 'hello') === key, false);
  assert.equal(core.isRecentRepeat({}, key, now), false);
  assert.equal(core.isRecentRepeat(null, key, now), false);
  const saved = core.rememberRepeat({}, key, now);
  assert.deepEqual(saved, { [key]: now });
  assert.equal(core.isRecentRepeat(saved, key, now + 59999), true);
  assert.equal(core.isRecentRepeat(saved, key, now + 60000), false);
  // Old entries are pruned when a new one is written; the map stays small.
  const next = core.rememberRepeat(saved, '123|other', now + 60000);
  assert.deepEqual(next, { '123|other': now + 60000 });
  assert.equal(core.normalizeConfig({}).skipRepeats, true);
  assert.equal(core.normalizeConfig({ skipRepeats: false }).skipRepeats, false);
  assert.equal(core.DEFAULTS.startAt, '');
  assert.equal(core.DEFAULTS.skipRepeats, true);
  assert.equal(core.REPEAT_WINDOW_MS, 60000);
});

test('panel markup carries row remove, queue tools, start at, and skip repeats', () => {
  assert.ok(shell.includes('data-act="importQueue" type="button">import queue</button>'));
  assert.ok(shell.includes('data-act="exportQueue" type="button">export queue</button>'));
  assert.ok(shell.includes('<input id="queueFile" type="file" accept=".txt,.csv,text/plain,text/csv" hidden>'));
  assert.ok(shell.includes('<label class="field" for="startAt">start at <span>HH:MM · empty = now</span><input id="startAt" type="time" step="60"></label>'));
  assert.ok(shell.includes('<label class="switch"><input id="skipRepeats" type="checkbox"><i></i><span><b>skip repeats for 60 s</b>'));
  assert.ok(shell.includes('.queue-row[data-line-state="skipped repeat"] .queue-state { color: var(--warn); }'));
  assert.ok(shell.includes('.queue-del {'));
  assert.ok(shell.includes('transition: color .14s ease, background .14s ease, transform .14s ease;'));
  assert.ok(shell.includes('@media (prefers-reduced-motion: reduce) { .queue-del, .queue-tools button, .queue-filter button { transition: none; } }'));
  assert.ok(ui.includes("const VERSION = '1.33.0';"));
  assert.ok(ui.includes("const STORE_REPEATS = 'ds.repeats.v1';"));
  assert.ok(ui.includes("refs.stop.addEventListener('click', () => stop(state === 'scheduled' ? 'Start cancelled.' : 'Stopped by you.'));"));
  assert.ok(ui.includes("refs.stop.textContent = scheduled ? 'Cancel start' : 'Stop';"));
  assert.ok(ui.includes("scheduled: 'SCHEDULED',"));
  assert.ok(ui.includes("if (state === 'scheduled' && scheduledAt) return 'starts in ' + C.formatCountdown(scheduledAt - nowMs());"));
  assert.ok(ui.includes("run(token, C.snapshotConfig(config), target);"));
  assert.ok(ui.includes("logEntry('info', sendLabel + ' · skipped repeat · ' + text);"));
  assert.ok(ui.includes("setLineState(item.text, 'skipped repeat', slot);"));
  assert.ok(ui.includes('if (!result.dry) {'));
  assert.ok(ui.includes('repeatLog = C.rememberRepeat(repeatLog, guardKey, nowMs(), C.REPEAT_WINDOW_MS);'));
  assert.ok(ui.includes('function removeQueueRow(at) {'));
  assert.ok(ui.includes('function exportQueue() {'));
  assert.ok(ui.includes('async function importQueueFile(file) {'));
  assert.ok(ui.includes('if (button) removeQueueRow(Number(button.dataset.remove));'));
  assert.ok(ui.includes("refs.queueBoard.addEventListener('click'"));
});

test('docs, package and built bundle agree on 1.33.0', () => {
  assert.equal(pkg.version, '1.33.0');
  assert.match(built, /\/\/ @version\s+1.33.0\b/);
  assert.ok(ui.includes("const VERSION = '1.33.0';"));
  const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
  assert.ok(readme.includes('three themes: night, rgb, light'));
  assert.ok(!readme.includes('three themes: paper, night, mint'));
  assert.ok(readme.includes('one click puts only those lines back in the composer'));
  const changelog = fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8');
  assert.match(changelog, /^## 1\.8\.0\b/m);
});
