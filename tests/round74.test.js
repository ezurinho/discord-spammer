'use strict';

// Round 74: queue board filter and quick drop of long lines. Both helpers
// read the pasted queue only: no token, no API call, no storage key.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');

test('filterQueue keeps rows that hold every word, in any case, in order', () => {
  const rows = [
    { index: 1, text: 'Hello world' },
    { index: 2, text: 'hello there' },
    { index: 3, text: 'bye now' },
  ];
  const all = core.filterQueue(rows, '');
  assert.deepEqual(all.map((row) => row.index), [1, 2, 3]);
  assert.notEqual(all, rows, 'empty query returns a copy');
  assert.deepEqual(core.filterQueue(rows, '   ').map((row) => row.index), [1, 2, 3]);
  assert.deepEqual(core.filterQueue(rows, 'HELLO').map((row) => row.index), [1, 2]);
  assert.deepEqual(core.filterQueue(rows, 'hello world').map((row) => row.index), [1]);
  assert.deepEqual(core.filterQueue(rows, '  bye   NOW ').map((row) => row.index), [3]);
  assert.deepEqual(core.filterQueue(rows, 'nope'), []);
  assert.deepEqual(core.filterQueue(null, 'x'), []);
  assert.deepEqual(core.filterQueue([{ index: 1 }, null, { index: 2, text: 'ok' }], 'ok').map((row) => row.index), [2]);
});

test('dropLongMessages removes only blocks over the limit and keeps fenced rows whole', () => {
  const short = 'short line';
  const long = 'x'.repeat(1801);
  const raw = [short, long, 'end'].join('\n');
  const result = core.dropLongMessages(raw);
  assert.equal(result.removed, 1);
  assert.equal(result.count, 2);
  assert.equal(result.limit, core.LIMITS.softLength);
  assert.equal(result.text, short + '\nend');
  const clean = core.dropLongMessages(short + '\nend');
  assert.equal(clean.removed, 0);
  assert.equal(clean.text, short + '\nend');
  // Custom limit and boundary: a block equal to the limit stays.
  assert.equal(core.dropLongMessages('abcd\nef', 4).text, 'abcd\nef');
  assert.equal(core.dropLongMessages('x'.repeat(5), 4).removed, 1);
  // A fenced block counts as one row.
  const fenced = '```js\n' + 'y'.repeat(40) + '\n```';
  const mix = core.dropLongMessages(fenced + '\nkeep', 20);
  assert.equal(mix.removed, 1);
  assert.equal(mix.text, 'keep');
  // Invalid limits fall back to the default, and empty input is safe.
  assert.equal(core.dropLongMessages(long, 0).removed, 1);
  assert.equal(core.dropLongMessages(long, 'bad').removed, 1);
  assert.equal(core.dropLongMessages(null).removed, 0);
});

test('queue board wires the filter, the long-line button and reduced motion', () => {
  assert.ok(shell.includes('id="queueSearch"'));
  assert.ok(shell.includes('aria-label="Filter queue lines"'));
  assert.ok(shell.includes('<button data-act="dropLong" type="button" hidden>drop over 1800</button>'));
  assert.ok(shell.includes('.queue-filter {'));
  assert.ok(shell.includes('@media (prefers-reduced-motion: reduce) { .queue-del, .queue-tools button, .queue-filter button { transition: none; } }'));
  assert.ok(ui.includes('function dropLongQueue() {'));
  assert.ok(ui.includes('const result = C.dropLongMessages(area.value, C.LIMITS ? C.LIMITS.softLength : 1800);'));
  assert.ok(ui.includes("const visible = C.filterQueue ? C.filterQueue(board.items, query) : board.items;"));
  assert.ok(ui.includes("refs.queueSearch.addEventListener('input', paintBoard);"));
  assert.ok(ui.includes("refs.queueLong.hidden = !board.warnings;"));
  assert.ok(ui.includes("input.id === 'queueSearch'") && ui.includes("continue;"));
  assert.ok(ui.includes("setNotice('Removed ' + result.removed + ' long line'"));
  // No new storage key or network call is added by either feature.
  assert.equal(ui.includes("STORE_QUEUE_FILTER"), false);
  const start = ui.indexOf('function dropLongQueue()');
  const end = ui.indexOf('function exportQueue()', start);
  assert.ok(start > 0 && end > start);
  const bodyText = ui.slice(start, end);
  assert.equal(/fetch\(|localStorage|API\./.test(bodyText), false);
});

test('docs, package and built bundle agree on 1.18.0', () => {
  assert.equal(pkg.version, '1.18.0');
  assert.match(built, /\/\/ @version\s+1\.18\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.18.0';"));
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  assert.ok(readme.includes('Queue filter'));
  assert.ok(readme.includes('drop over 1800'));
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  assert.match(changelog, /^## 1\.18\.0\b/m);
  const verify = fs.readFileSync(path.join(root, 'docs', 'VERIFY.md'), 'utf8');
  assert.ok(verify.includes('## 28. Queue filter and long-line cleanup (1.17.0)'));
});
