'use strict';

// Round 89: reading load of the queue. Pure text math: no token, no network.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');

test('queueReadTime is empty for an empty queue', () => {
  const out = core.queueReadTime([]);
  assert.equal(out.lines, 0);
  assert.equal(out.text, '');
  assert.equal(core.queueReadTime(null).lines, 0);
});

test('queueReadTime counts words, average and longest line', () => {
  const out = core.queueReadTime(['hello world', 'gg wp nice one', '   ']);
  assert.equal(out.lines, 2);
  assert.equal(out.words, 6);
  assert.equal(out.avgWords, 3);
  assert.equal(out.longest, 14);
  assert.equal(out.text, 'read ~1.6s \u00b7 3 words avg \u00b7 longest 14 chars');
});

test('queueReadTime gives at least a tenth of a second for one word', () => {
  const out = core.queueReadTime(['hi']);
  assert.equal(out.seconds, 0.3);
  assert.match(out.text, /^read ~0\.3s /);
});

test('queueReadTime ignores non-string entries', () => {
  const out = core.queueReadTime(['one two', null, 42, 'three']);
  assert.equal(out.lines, 2);
  assert.equal(out.words, 3);
});

test('the panel shell and ui carry the queueRead line', () => {
  assert.match(shell, /id="queueRead"/);
  assert.match(ui, /queueRead: \$\('#queueRead'\)/);
  assert.match(ui, /C\.queueReadTime/);
});
