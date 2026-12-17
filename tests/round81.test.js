'use strict';

// Round 81: copy plan button in the dry-run preview tools. planText() builds
// the plain-text copy of the preview: the shown lines of the first pass, the
// stats line and the run estimate. Local string building only.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');

const NOW = new Date(2026, 11, 17, 12, 0, 0).getTime();

function previewOf(texts) {
  return {
    items: texts.map((text, lineIndex) => ({ lineIndex, pass: 0, src: text, text, blank: !String(text).trim() })),
  };
}

test('planText lists each shown line once with the same numbering as the list', () => {
  const preview = previewOf(['hi ana', 'a #1', 'third line']);
  const r = core.planText(preview, '3 lines · 3 unique · avg 5 chars · longest 10', 'about 4s for 3 sends · ends about 12:04');
  const rows = r.split('\n');
  assert.equal(rows.length, 5);
  assert.equal(rows[0], '01  hi ana');
  assert.equal(rows[1], '02  a #1');
  assert.equal(rows[2], '03  third line');
  assert.equal(rows[3], '3 lines · 3 unique · avg 5 chars · longest 10');
  assert.equal(rows[4], 'about 4s for 3 sends · ends about 12:04');
});

test('planText keeps only the first pass of each line and marks empty lines', () => {
  const preview = {
    items: [
      { lineIndex: 0, pass: 0, text: 'one', blank: false },
      { lineIndex: 1, pass: 0, text: '   ', blank: true },
      { lineIndex: 0, pass: 1, text: 'one b', blank: false },
    ],
  };
  const rows = core.planText(preview, '', '').split('\n');
  assert.deepEqual(rows, ['01  one', '02  renders empty · skipped at send']);
});

test('planText folds a multi-line render into one copy row and caps at 50 rows', () => {
  const preview = previewOf(['first\nsecond']);
  assert.equal(core.planText(preview, '', ''), '01  first / second');
  const many = previewOf(Array.from({ length: 60 }, (_, i) => 'line ' + (i + 1)));
  const rows = core.planText(many, '', '').split('\n');
  assert.equal(rows.length, 50);
  assert.equal(rows[49], '50  line 50');
});

test('planText accepts the scheduleLine object, skips empty lines and returns nothing without rows', () => {
  const preview = previewOf(['a']);
  const sched = core.scheduleLine(['a'], { repeat: 1, legitDelay: 3, paceMode: 'legit', maxSends: 30 }, NOW);
  const rows = core.planText(preview, '', sched).split('\n');
  assert.equal(rows.length, 2);
  assert.equal(rows[1], sched.text);
  assert.equal(core.planText(preview, '', ''), '01  a');
  assert.equal(core.planText(null, 'stats', 'sched'), '');
  assert.equal(core.planText({ items: [] }, 'stats', 'sched'), '');
});

test('the panel ships the copy plan button and the wiring', () => {
  assert.ok(shell.includes('data-act="copyPlan"'));
  assert.ok(shell.includes('>copy plan</button>'));
  assert.ok(ui.includes('C.planText'));
  assert.match(ui, /button\.dataset\.act === 'copyPlan'/);
  assert.ok(ui.includes("setNotice('Plan copied.')"));
  assert.match(built, /@version\s+1\.24\.0/);
  assert.ok(built.includes('data-act="copyPlan"'));
});

test('copy plan never reads the token', () => {
  const start = ui.indexOf('async function copyPlan()');
  const end = ui.indexOf('function dismissReceipt', start);
  const body = ui.slice(start, end);
  assert.ok(start > 0 && end > start);
  assert.equal(/apiToken|apiState\.token|fetch\(|GM_xmlhttpRequest/.test(body), false, 'copyPlan is local and token-free');
});
