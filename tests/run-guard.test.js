'use strict';

// The run loop and the form share one page. These checks pin the wiring that
// keeps a mid-run edit from changing the active run, the strip that runs after
// a template is filled, and the bounds that keep the panel on a small screen.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const source = fs.readFileSync(path.join(__dirname, '..', 'discord-spammer.user.js'), 'utf8');

test('a run uses the snapshot, not the live form', () => {
  assert.match(source, /run\(token, frozen\);/);
  assert.match(source, /run\(token, frozen, target\);/);
  assert.match(source, /const cfg = frozen \|\| C\.snapshotConfig\(config\);/);
  assert.match(source, /while \(id === token && \(endless \|\| index < queue\.length\)/);
  assert.match(source, /options\.send\(text, cfg, runKey/);
  assert.ok(!source.includes('options.send(text, config, runKey'));
});

test('the snapshot freezes the fields and the messages', () => {
  const cfg = core.snapshotConfig({ messages: ['one'], dryRun: false });
  assert.equal(Object.isFrozen(cfg), true);
  assert.equal(Object.isFrozen(cfg.messages), true);
  assert.equal(cfg.dryRun, false);
  assert.throws(() => {
    cfg.dryRun = true;
  }, TypeError);
});

test('a mass mention is stripped after the template is filled', () => {
  // The queue is cleaned when it is built, but {pick:...} can put the ping in
  // the text later. renderMessage cleans the final string again.
  const text = core.renderMessage('{pick:@everyone|hi}', {}, () => 0);
  assert.equal(text, '@ everyone');
  assert.equal(core.renderMessage('hi', {}, () => 0), 'hi');
  assert.equal(core.massMentionCount('@everyone and @here'), 2);
});

test('the panel stays inside a small viewport', () => {
  // The build minifies the CSS, so the checks allow a missing space.
  assert.match(source, /width:\s*404px/);
  assert.match(source, /max-width:\s*calc\(100vw - 28px\)/);
  assert.match(source, /max-height:\s*calc\(100vh - 8px\)/);
  assert.match(source, /overflow-y:\s*auto/);
});
