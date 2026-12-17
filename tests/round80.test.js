'use strict';

// Round 80: run estimate line in the dry-run preview card. The composer
// lines, the repeat and the run limit go through the same runwayPlan() the
// runway card uses; nothing is invented and nothing leaves the page.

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

test('scheduleLine counts the sends from the repeat and times them', () => {
  const r = core.scheduleLine(['a', 'b'], { repeat: 1, legitDelay: 3, paceMode: 'legit', maxSends: 30 }, NOW);
  assert.equal(r.sends, 2);
  assert.match(r.text, /^about \d+s for 2 sends · ends about 12:0\d$/);
  assert.ok(r.totalSeconds > 0);
});

test('scheduleLine caps at the run limit and counts run-until-stop by it', () => {
  const capped = core.scheduleLine(['a', 'b'], { repeat: 50, legitDelay: 3, paceMode: 'legit', maxSends: 5 }, NOW);
  assert.equal(capped.sends, 5);
  const stop = core.scheduleLine(['a', 'b'], { repeat: 0, legitDelay: 3, paceMode: 'legit', maxSends: 4 }, NOW);
  assert.equal(stop.sends, 4);
  assert.match(stop.text, /^about \d+s for 4 sends/);
});

test('scheduleLine says nothing is planned with no lines', () => {
  assert.equal(core.scheduleLine([], { repeat: 1 }, NOW).text, 'No sends planned.');
  assert.equal(core.scheduleLine(null, null, NOW).sends, 0);
});

test('scheduleLine uses the ranch of runwayPlan: breaks and a single send', () => {
  const one = core.scheduleLine(['a'], { repeat: 1, legitDelay: 3, paceMode: 'legit', maxSends: 30 }, NOW);
  assert.match(one.text, /^about \d+s for 1 send · ends about/);
  const plan = core.runwayPlan({ repeat: 1, legitDelay: 3, paceMode: 'legit', maxSends: 30 }, 2, NOW);
  const line = core.scheduleLine(['a', 'b'], { repeat: 1, legitDelay: 3, paceMode: 'legit', maxSends: 30 }, NOW);
  assert.equal(line.totalSeconds, plan.totalSeconds);
});

test('the panel ships the estimate line and the paint wiring', () => {
  assert.ok(shell.includes('id="queueSched"'));
  assert.ok(shell.includes('.render-sched'));
  assert.ok(shell.includes('prefers-reduced-motion: reduce') && shell.includes('sched-in'));
  assert.match(ui, /queueSched: \$\(/);
  assert.ok(ui.includes('C.scheduleLine'));
  assert.match(built, /@version\s+1\.23\.0/);
  assert.ok(built.includes('id="queueSched"'));
});

test('the estimate never reads the token', () => {
  const start = ui.indexOf('function paintPreview()');
  const end = ui.indexOf('function dropByPreview', start);
  const body = ui.slice(start, end);
  assert.ok(start > 0 && end > start);
  assert.equal(/apiToken|apiState\.token|fetch\(|GM_xmlhttpRequest/.test(body), false, 'paintPreview is local and token-free');
});
