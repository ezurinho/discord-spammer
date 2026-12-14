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
  assert.match(source, /cfg\.infinite \|\| \(index < queue\.length && sent < cfg\.maxSends\)/);
  // The loop moved to the shared scheduler; the panel must delegate to it and
  // pass the same gap function, not grow a second copy.
  assert.match(source, /DS_RUNNER\.run\(\{/);
  assert.match(source, /nextGap: C\.nextGap/);
  assert.match(source, /id="infinite"/);
  assert.match(source, /if \(cfg\.infinite && index >= queue\.length\) index = 0;/);
  assert.match(source, /options\.send\(text, cfg, runKey\)/);
  assert.ok(!source.includes('options.send(text, config, runKey)'));
});

test('start refuses a composer that already has text', () => {
  assert.match(source, /options\.composerEmpty && !options\.composerEmpty\(\)/);
  assert.match(source, /The message box has text\. Clear it first\./);
  assert.match(source, /composerEmpty,/);
});

test('a changed or empty channel stops the run before the next send', () => {
  assert.match(source, /sameChannel: \(\) => C\.sameChannel\(runKey, channelKey\)/);
  assert.match(source, /if \(!ctx\.sameChannel\(\)\) \{\r?\n\s*ctx\.stop\('Channel changed\. Run stopped\.'\);/);
  assert.match(source, /if \(!C\.sameChannel\(runKey, nextKey\)/);
});

test('the run tag follows the frozen config while it runs', () => {
  assert.match(source, /const shown = activeConfig && \(state === 'running'/);
  assert.match(source, /const cfg = activeConfig \|\| config;/);
});

test('the panel stays inside a small viewport', () => {
  // 386 px is the panel's width, but a narrow Discord window has to shrink
  // it: without the viewport bounds the right column and the log ran off.
  assert.match(source, /width: 386px;/);
  assert.match(source, /max-width: calc\(100vw - 28px\);/);
  assert.match(source, /max-height: calc\(100vh - 8px\);/);
  assert.match(source, /overflow-y: auto;/);
  assert.match(source, /window\.addEventListener\('resize', clampHost\)/);
  assert.match(source, /Math\.min\(window\.innerWidth - host\.offsetWidth - 4/);
});

test('the headers keep the last run of the channel', () => {
  assert.match(source, /id="lastRun"/);
  assert.match(source, /C\.runSummaryText\(runs\[channelKey\]/);
  assert.match(source, /function recordRun\(\)/);
  assert.match(source, /recordRun\(\);\s*token \+= 1;/);
});

test('the panel has no goal bar and its labels are lowercase', () => {
  assert.ok(!source.includes('id="progress"'), 'the goal bar is gone');
  assert.ok(!source.includes('class="track"'), 'no goal bar markup');
  assert.match(source, /<div class="name">discord spammer/);
  assert.match(source, /id="state">standby</);
  assert.match(source, / start<\/button>/);
  assert.ok(!source.includes('>STANDBY<'));
  assert.ok(!source.includes('DRY RUN'));
});
