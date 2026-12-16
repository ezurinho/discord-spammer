'use strict';

// Round 70: preflight (read-only plan before Start) and the recent-runs CSV.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const shell = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui-shell.js'), 'utf8');
const ui = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
const built = fs.readFileSync(path.join(__dirname, '..', 'discord-spammer.user.js'), 'utf8');
const at = (hour, minute) => new Date(2026, 11, 15, hour, minute, 0, 0).getTime();

test('historyCsv writes the header only for no rows and ISO rows newest first', () => {
  assert.equal(core.historyCsv([]), 'finished_at,outcome,sent,failed,mode\n');
  assert.equal(core.historyCsv([{}, { at: 0 }]), 'finished_at,outcome,sent,failed,mode\n');
  const rows = [
    { at: at(10, 5), outcome: 'done', sent: 3, failed: 0, dryRun: false },
    { at: at(9, 0), outcome: 'stopped', sent: 1, failed: 2, dryRun: true },
  ];
  const csv = core.historyCsv(rows);
  const lines = csv.trimEnd().split('\n');
  assert.equal(lines.length, 3);
  assert.equal(lines[0], 'finished_at,outcome,sent,failed,mode');
  assert.match(lines[1], /^2026-12-15T/);
  assert.match(lines[1], /,live$/);
  assert.match(lines[2], /,dry run$/);
  assert.ok(lines[1].includes(',done,3,0,'));
  assert.ok(lines[2].includes(',stopped,1,2,'));
  // Garbage rows are dropped rather than written as zero dates.
  const dirty = core.historyCsv([{ at: 'nope' }, ...rows]);
  assert.equal(dirty.split('\n').filter(Boolean).length, 3);
});

test('preflight is empty with no messages', () => {
  const report = core.preflight({ messages: [], dryRun: true });
  assert.equal(report.state, 'empty');
  assert.equal(report.label, 'no queue');
  assert.equal(report.sends, 0);
  assert.equal(report.ready, false);
  assert.match(report.detail, /Add one message/);
});

test('preflight sums planned sends and is all clear for a clean dry run', () => {
  const report = core.preflight({
    messages: ['hello', 'world'],
    repeat: 2,
    maxSends: 30,
    legitDelay: 1,
    typing: false,
    breakEvery: 0,
    dryRun: true,
  });
  assert.equal(report.state, 'ready');
  assert.equal(report.label, 'all clear');
  assert.equal(report.sends, 4);
  assert.equal(report.seconds, 3);
  assert.equal(report.noteCount, 0);
  assert.deepEqual(report.notes, []);
  assert.match(report.detail, /^Dry run · 4 sends · ~3s/);
  assert.match(report.detail, /all clear$/);
  const live = core.preflight({ messages: ['hello'], maxSends: 5, dryRun: false });
  assert.match(live.detail, /^Live send · 1 send/);
});

test('preflight notes repeats, long lines, mass mentions and the send cap', () => {
  const long = 'x'.repeat(1900);
  const report = core.preflight({
    messages: [long, long, '@everyone hi'],
    repeat: 20,
    maxSends: 5,
    dryRun: true,
  });
  assert.equal(report.state, 'check');
  assert.equal(report.sends, 5);
  assert.equal(report.duplicates, 1);
  assert.equal(report.long, 2);
  assert.equal(report.mentions, 1);
  assert.equal(report.trimmed, true);
  assert.ok(report.notes.includes('2 lines over 1800 chars'));
  assert.ok(report.notes.includes('1 repeated line'));
  assert.ok(report.notes.includes('1 mass mention will be neutralized'));
  assert.ok(report.notes.includes('run is capped at 5 sends'));
  assert.equal(report.label, '4 notes');
});

test('preflight checks the send window and opens the next time', () => {
  const evening = core.preflight({
    messages: ['hello'],
    windowFrom: '09:00',
    windowTo: '18:00',
  }, { now: at(20, 0) });
  assert.equal(evening.state, 'check');
  assert.equal(evening.inWindow, false);
  assert.equal(evening.nextOpen, new Date(2026, 11, 16, 9, 0, 0, 0).getTime());
  assert.ok(evening.notes.some((note) => /held outside the window until 09:00/.test(note)));
  assert.match(evening.detail, /outside window/);
  const morning = core.preflight({
    messages: ['hello'],
    windowFrom: '09:00',
    windowTo: '18:00',
  }, { now: at(10, 0) });
  assert.equal(morning.state, 'ready');
  assert.equal(morning.inWindow, true);
  assert.match(morning.detail, /inside window 09:00–18:00/);
});

test('preflight warns when slowmode is above the Legit delay, never in Rage', () => {
  const legit = core.preflight({
    messages: ['hello'],
    legitDelay: 3,
    paceMode: 'legit',
  }, { slowmode: 10 });
  assert.equal(legit.slowShort, true);
  assert.equal(legit.state, 'check');
  assert.ok(legit.notes.includes('slowmode 10s is above the 3s delay'));
  const enough = core.preflight({ messages: ['hello'], legitDelay: 10 }, { slowmode: 10 });
  assert.equal(enough.slowShort, false);
  const rage = core.preflight({
    messages: ['hello'],
    legitDelay: 3,
    paceMode: 'rage',
    maxSends: 5,
  }, { slowmode: 10 });
  assert.equal(rage.slowShort, false);
  assert.equal(rage.state, 'ready');
});

test('the panel markup carries the preflight card and the export csv button', () => {
  assert.ok(shell.includes('id="preflightCard"'));
  assert.ok(shell.includes('id="preflightState"'));
  assert.ok(shell.includes('id="preflightDetail"'));
  assert.ok(shell.includes('data-act="exportHistory" type="button">export csv</button>'));
  assert.ok(ui.includes('function paintPreflight() {'));
  assert.ok(ui.includes('function exportHistory() {'));
  assert.ok(ui.includes("link.download = 'discord-spammer-runs.csv';"));
  assert.ok(ui.includes("refs.preflightCard.dataset.state = report.state;"));
  assert.ok(ui.includes("const exportHistoryButton = shell.querySelector('[data-act=\"exportHistory\"]');"));
  assert.ok(ui.includes('paintPreflight();'));
  assert.ok(shell.includes('.preflight[data-state="ready"] .preflight-head b { color: var(--accent); }'));
  assert.ok(shell.includes('.preflight[data-state="check"] .preflight-head b { color: var(--warn); }'));
});

test('docs, package and built bundle agree on 1.13.0', () => {
  assert.equal(pkg.version, '1.13.0');
  assert.match(built, /\/\/ @version\s+1\.13\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.13.0';"));
  const changelog = fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8');
  assert.match(changelog, /^## 1\.13\.0\b/m);
  const verify = fs.readFileSync(path.join(__dirname, '..', 'docs', 'VERIFY.md'), 'utf8');
  assert.ok(verify.includes('## 24. Preflight and recent runs CSV (1.13.0)'));
});
