'use strict';

// The run loop and the form share one page. These checks pin the wiring that
// keeps a mid-run edit from changing the active run, and the start guard that
// refuses a composer with a draft in it.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'discord-spammer.user.js'), 'utf8');

test('a run uses the snapshot, not the live form', () => {
  assert.match(source, /const snapshot = C\.snapshotConfig\(config\);/);
  assert.match(source, /run\(token, snapshot\)/);
  assert.match(source, /sent < cfg\.maxSends/);
  assert.match(source, /C\.nextGap\(cfg, index\)/);
  assert.match(source, /options\.send\(text, cfg, runKey\)/);
  assert.ok(!source.includes('options.send(text, config, runKey)'));
});

test('start refuses a composer that already has text', () => {
  assert.match(source, /options\.composerEmpty && !options\.composerEmpty\(\)/);
  assert.match(source, /The message box has text\. Clear it first\./);
  assert.match(source, /composerEmpty,/);
});
