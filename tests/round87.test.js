'use strict';

// Round 87: repeated lines named under the queue stats. Local text and UI
// wiring only: no token read, no Discord request, no change to sends.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');

test('duplicateReport names repeated lines with their counts, sorted and capped', () => {
  const rep = core.duplicateReport(['hello world', 'gg', 'hello world', 'gg', 'gg', 'unique', '', '  ']);
  assert.equal(rep.total, 3, 'two extra hello world plus two extra gg... one + two extras = 3');
  assert.deepEqual(rep.items.map((e) => [e.text, e.count]), [['gg', 3], ['hello world', 2]]);
  assert.equal(rep.more, 0);
  assert.equal(rep.text, 'repeats: 3\u00d7 "gg" \u00b7 2\u00d7 "hello world"');
});

test('duplicateReport collapses spaces like dedupe and is empty when clean', () => {
  const rep = core.duplicateReport(['Hello   World', 'Hello World', 'hello world', 'other']);
  assert.equal(rep.total, 1);
  assert.equal(rep.text, 'repeats: 2\u00d7 "Hello   World"');
  const clean = core.duplicateReport(['a', 'b', 'c']);
  assert.equal(clean.total, 0);
  assert.equal(clean.text, '');
  assert.equal(core.duplicateReport(null).total, 0);
  assert.equal(core.duplicateReport([]).text, '');
});

test('duplicateReport caps at four entries and reports the rest as +N more', () => {
  const lines = ['a', 'a', 'b', 'b', 'c', 'c', 'd', 'd', 'e', 'e', 'f', 'f'];
  const rep = core.duplicateReport(lines);
  assert.equal(rep.items.length, 4);
  assert.equal(rep.more, 2);
  assert.ok(rep.text.endsWith(' \u00b7 +2 more'));
  assert.equal(rep.total, 6);
});

test('the composer renders the repeat line under the queue stats', () => {
  assert.match(shell, /<p class="render-stats render-dup" id="queueDup" hidden><\/p>/);
  assert.match(ui, /refs\.queueDup\.textContent = rep\.total \? rep\.text : ''/);
  assert.match(ui, /refs\.queueDup\.hidden = !rep\.total/);
  assert.match(ui, /queueDup: \$\('#queueDup'\)/);
  assert.equal(typeof core.duplicateReport, 'function');
});
