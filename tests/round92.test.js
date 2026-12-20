'use strict';

// Round 92: rage is truly endless (no 2000-send safety cap) and the run
// monitor shows a live storm meter (sends per second over 5 s plus the
// busiest 1 s bucket).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');

test('stormRate counts sends in the window, the busiest second and the text', () => {
  assert.deepEqual(core.stormRate([], 10000).text, '');
  assert.equal(core.stormRate(null, 10000).count, 0);
  // Five sends inside one second: 5 per second, peak 5.
  const burst = core.stormRate([1000, 1100, 1200, 1300, 1400], 1500);
  assert.equal(burst.count, 5);
  assert.equal(burst.perSec, 5);
  assert.equal(burst.peak, 5);
  assert.equal(burst.text, 'storm 5.0 msg/s · peak 5/s · 5 in 5s');
  // Old sends fall out of the 5 s window.
  const stale = core.stormRate([1000, 2000, 9000], 10000, { windowMs: 5000 });
  assert.equal(stale.count, 1);
  assert.equal(stale.peak, 1);
  // Per-second average uses the time the sends span, not the whole window.
  const spread = core.stormRate([0, 1000, 2000, 3000, 4000], 4000);
  assert.equal(spread.count, 5);
  assert.equal(spread.perSec, 1.3);
  assert.equal(spread.peak, 1);
  // A custom window changes the label and the cut.
  const long = core.stormRate([100, 600, 1600, 2600, 9600], 10000, { windowMs: 10000 });
  assert.equal(long.count, 5);
  assert.equal(long.peak, 2);
  assert.match(long.text, /in 10s$/);
});

test('rage endless has no safety cap left in the send loop', () => {
  assert.ok(ui.includes('const sendCap = limits.unlimited && endless ? Number.POSITIVE_INFINITY : (endless ? C.LIMITS.infiniteCap : cfg.maxSends);'));
  assert.ok(ui.includes('while (id === token && (endless || index < queue.length) && sent < sendCap) {'));
  assert.ok(ui.includes("if (endless && !limits.unlimited && sent >= C.LIMITS.infiniteCap) stop('Safety cap reached (' + C.LIMITS.infiniteCap + ' sends).');"));
  assert.equal(core.limitsFor('rage').unlimited, true);
  assert.equal(core.limitsFor('legit').unlimited, false);
});

test('the storm line is in the shell, painted by the ui and kept per run', () => {
  assert.ok(shell.includes('<p class="run-mix storm" id="storm" hidden></p>'));
  assert.ok(ui.includes("storm: $('#storm'),"));
  assert.ok(ui.includes('function paintStorm()'));
  assert.ok(ui.includes('if (st.peak > stormPeak) stormPeak = st.peak;'));
  assert.ok(ui.includes('stormPeak = 0;'));
  assert.ok(ui.includes('paintStorm();'));
  assert.ok(ui.includes('function saveCadence()'));
  assert.ok(ui.includes('if (!cadenceTimer)'));
});

test('the real send-loop check drives rage past 2100 sends and reads the storm line', () => {
  const check = fs.readFileSync(path.join(root, 'tools', 'round92-check.js'), 'utf8');
  assert.ok(check.includes('t.posts.length < 2100'));
  assert.ok(check.includes("text('#storm')"));
  assert.ok(check.includes('storm \\d+\\.\\d msg\\/s · peak \\d+\\/s'));
  assert.ok(check.includes('Skipped repeats inside 60 s'));
});
