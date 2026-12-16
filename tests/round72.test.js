'use strict';

// Round 72: named drafts kept in the browser and the outcome breakdown over
// the saved runs. Both helpers read stored strings only: no token, no API.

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

test('historyStats counts saved runs and names each bucket', () => {
  const now = 1000;
  const rows = [
    { at: now, sent: 3, failed: 0, outcome: 'done', dryRun: true },
    { at: now - 1, sent: 2, failed: 1, outcome: 'error', dryRun: false },
    { at: now - 2, sent: 4, failed: 0, outcome: 'stopped', dryRun: false },
  ];
  const stats = core.historyStats(rows);
  assert.equal(stats.runs, 3);
  assert.equal(stats.sent, 9);
  assert.equal(stats.failed, 1);
  assert.equal(stats.done, 1);
  assert.equal(stats.stopped, 1);
  assert.equal(stats.error, 1);
  assert.equal(stats.dry, 1);
  assert.equal(stats.live, 2);
  assert.equal(stats.label, '3 runs · 9 sent · 1 failed · 1 done · 1 stopped · 1 error · 1 dry · 2 live');
  assert.equal(core.historyStats([]).label, 'no runs yet');
  assert.equal(core.historyStats(null).label, 'no runs yet');
  assert.equal(core.historyStats([{ bad: true }]).runs, 0);
});

test('drafts clean names, dedupe by case, keep line breaks and cap the list', () => {
  assert.equal(core.cleanDraftName('  My\tpromo\n '), 'My promo');
  assert.equal(core.cleanDraftName('x'.repeat(60)).length, 40);
  let list = core.saveDraft([], '  promo  ', 'one\r\ntwo', 50);
  assert.equal(list.length, 1);
  assert.equal(list[0].name, 'promo');
  assert.equal(list[0].text, 'one\ntwo');
  assert.equal(list[0].at, 50);
  assert.equal(core.draftSummary(list[0]), '2 lines · 7 chars');
  list = core.saveDraft(list, 'PROMO', 'new text', 60);
  assert.equal(list.length, 1);
  assert.equal(list[0].name, 'PROMO');
  assert.equal(list[0].text, 'new text');
  assert.deepEqual(core.removeDraft(list, ' promo '), []);
  // Bad input never throws and never leaves an empty draft behind.
  assert.deepEqual(core.saveDraft(list, '   ', 'text', 1), list);
  assert.deepEqual(core.saveDraft(list, 'name', '   ', 1), list);
  for (let i = 0; i < core.DRAFTS_MAX + 5; i += 1) {
    list = core.saveDraft(list, 'd' + i, 'line', i + 1);
  }
  assert.equal(list.length, core.DRAFTS_MAX);
  assert.equal(list[0].name, 'd' + (core.DRAFTS_MAX + 4));
  assert.equal(core.normalizeDrafts([{ name: 'a', text: 'x', at: 1 }, { name: 'A', text: 'y' }]).length, 1);
});

test('the panel ships the drafts box and the history summary', () => {
  assert.equal(pkg.version, '1.15.0');
  assert.match(ui, /const VERSION = '1\.15\.0'/);
  assert.match(ui, /ds\.drafts\.v1/);
  assert.match(shell, /id="draftName"/);
  assert.match(shell, /data-act="saveDraft"/);
  assert.match(shell, /id="draftList"/);
  assert.match(shell, /id="historySummary"/);
  assert.match(ui, /paintDrafts/);
  assert.match(ui, /C\.historyStats/);
  assert.match(shell, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.draft-save button/);
  assert.match(built, /@version\s+1\.15\.0/);
  assert.match(built, /Data and drafts|id="draftName"/);
});
