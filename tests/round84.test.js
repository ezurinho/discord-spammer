'use strict';

// Round 84: run mix. runMix() in core.js counts how many sends each message
// line gets in one run: sequence and shuffle fill every pass with every line,
// a short cap or a partial last pass names the extra send and the lines that
// never go out, and random mode names the per-send pick. Local math and UI
// wiring only: no token read, no API call.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');

test('runMix counts one send per line with the default repeat', () => {
  const r = core.runMix({});
  assert.equal(r.total, 3);
  assert.deepEqual(r.counts, [1, 1, 1]);
  assert.equal(r.text, 'mix \u00b7 3 sends \u00b7 3 lines \u00b7 1\u00d7 each');
});

test('runMix splits a partial last pass and names the never sent lines', () => {
  const r = core.runMix({ repeat: 0, maxSends: 20 });
  assert.equal(r.total, 20);
  assert.deepEqual(r.counts, [7, 7, 6]);
  assert.equal(r.text, 'mix \u00b7 20 sends \u00b7 3 lines \u00b7 7\u00d7 \u00b7 7\u00d7 \u00b7 6\u00d7');

  const short = core.runMix({ maxSends: 2 });
  assert.equal(short.total, 2);
  assert.deepEqual(short.counts, [1, 1, 0]);
  assert.equal(short.text, 'mix \u00b7 2 sends \u00b7 3 lines \u00b7 1\u00d7 \u00b7 1\u00d7 \u00b7 0\u00d7 \u00b7 1 line never sent');
});

test('runMix follows the repeat target and the shuffle order keeps the counts', () => {
  const twice = core.runMix({ repeat: 2 });
  assert.equal(twice.total, 6);
  assert.equal(twice.text, 'mix \u00b7 6 sends \u00b7 3 lines \u00b7 2\u00d7 each');

  const shuffle = core.runMix({ mode: 'shuffle', repeat: 0, maxSends: 20 });
  assert.equal(shuffle.text, 'mix \u00b7 20 sends \u00b7 3 lines \u00b7 7\u00d7 \u00b7 7\u00d7 \u00b7 6\u00d7');

  const single = core.runMix({ messages: ['only one'], repeat: 0, maxSends: 5 });
  assert.equal(single.text, 'mix \u00b7 5 sends \u00b7 1 line \u00b7 5\u00d7 each');
});

test('runMix in random mode names the per-send pick instead of counts', () => {
  const r = core.runMix({ mode: 'random' });
  assert.equal(r.total, 30);
  assert.deepEqual(r.counts, []);
  assert.equal(r.text, 'mix \u00b7 30 sends \u00b7 3 lines \u00b7 random pick each send');
});

test('the panel ships the run mix line and the wiring', () => {
  assert.ok(shell.includes('id="runMix"'));
  assert.match(shell, /\.run-mix \{ margin: 2px 0 0;/);
  assert.ok(ui.includes('C.runMix(config).text'));
  assert.ok(ui.includes("runMix: $('#runMix')"));
  assert.match(built, /@version\s+1\.31\.0/);
  assert.ok(built.includes('id="runMix"'));
});

test('the run mix line never reads the token', () => {
  const start = ui.indexOf('C.runMix(config).text');
  const line = ui.slice(start - 120, start + 80);
  assert.ok(start > 0);
  assert.equal(/apiToken|apiState\.token|fetch\(/.test(line), false, 'the mix line is local');
});
