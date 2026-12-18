'use strict';

// Round 82: Simple / Advanced mode and the gap range line. gapRange() in
// core.js names the fastest and slowest gap the saved timing can produce;
// uiMode in the config keeps the mode across reloads and export/import.
// Local string math and UI state only: no token read, no API call.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');

test('uiMode defaults to simple and only advanced is kept', () => {
  assert.equal(core.normalizeConfig({}).uiMode, 'simple');
  assert.equal(core.normalizeConfig({ uiMode: 'advanced' }).uiMode, 'advanced');
  assert.equal(core.normalizeConfig({ uiMode: 'simple' }).uiMode, 'simple');
  assert.equal(core.normalizeConfig({ uiMode: 'wide' }).uiMode, 'simple');
  assert.equal(core.normalizeConfig({ uiMode: null }).uiMode, 'simple');
  assert.equal(core.DEFAULTS.uiMode, 'simple');
});

test('gapRange names the fastest and slowest gap with jitter, typing and break', () => {
  const base = core.gapRange({ paceMode: 'legit', legitDelay: 3, jitter: 0, typing: false, breakEvery: 0 });
  assert.equal(base.minMs, 3000);
  assert.equal(base.maxMs, 3000);
  assert.equal(base.text, 'gap 3s\u20133s');

  const full = core.gapRange({ paceMode: 'legit', legitDelay: 3, jitter: 20, typing: true, typeMin: 450, typeMax: 1300, breakEvery: 8, breakFor: 45 });
  assert.equal(full.minMs, 2850);
  assert.equal(full.maxMs, 4900);
  assert.equal(full.text, 'gap 2.9s\u20134.9s \u00b7 jitter \u00b120% \u00b7 typing 0.5s\u20131.3s \u00b7 break 45s every 8');

  const noTyping = core.gapRange({ paceMode: 'legit', legitDelay: 4, jitter: 50, typing: false, breakEvery: 0 });
  assert.equal(noTyping.minMs, 2000);
  assert.equal(noTyping.maxMs, 6000);
  assert.equal(noTyping.text, 'gap 2s\u20136s \u00b7 jitter \u00b150%');

  const rage = core.gapRange({ paceMode: 'rage', legitDelay: 3, jitter: 20, typing: true });
  assert.equal(rage.minMs, 0);
  assert.equal(rage.maxMs, 0);
  assert.equal(rage.text, 'gap none \u00b7 rage sends back to back');
});

test('gapRange never returns a gap below one second of delay', () => {
  const tight = core.gapRange({ paceMode: 'legit', legitDelay: 1, jitter: 50, typing: false, breakEvery: 0 });
  assert.equal(tight.minMs, 1000);
  assert.equal(tight.maxMs, 1500);
});

test('the panel ships the mode toggle, the gap line and the wiring', () => {
  assert.ok(shell.includes('data-act="uiMode"'));
  assert.ok(shell.includes('id="uiModeToggle"'));
  assert.ok(shell.includes('id="gapRange"'));
  assert.match(shell, /\.shell\[data-ui-mode="simple"\] \.cadence/);
  assert.match(shell, /\.shell\[data-ui-mode="simple"\] \.runway/);
  assert.match(shell, /ds-mode-in 180ms/);
  assert.match(shell, /prefers-reduced-motion: reduce\) \{ \.shell\[data-ui-mode="advanced"\] \.content \{ animation: none; \} \}/);
  assert.ok(ui.includes('function applyUiMode(mode)'));
  assert.ok(ui.includes('function toggleUiMode()'));
  assert.ok(ui.includes("shell.dataset.uiMode = value;"));
  assert.ok(ui.includes('C.gapRange(config).text'));
  assert.match(built, /@version\s+1\.25\.0/);
  assert.ok(built.includes('data-act="uiMode"'));
  assert.ok(built.includes('id="gapRange"'));
});

test('the update bar only opens for a newer release', () => {
  const start = ui.indexOf('async function checkUpdate(manual)');
  const end = ui.indexOf('function panelFieldFrom', start);
  const body = ui.slice(start, end);
  assert.ok(start > 0 && end > start);
  const shows = body.match(/updateBar\.hidden\s*=\s*false/g) || [];
  assert.equal(shows.length, 1, 'one place opens the update bar');
  const newerAt = body.indexOf('if (!result.newer)');
  const showAt = body.indexOf('updateBar.hidden = false');
  assert.ok(newerAt > 0 && showAt > newerAt, 'the bar opens only after the newer check');
  assert.equal(/updateBar\.hidden\s*=\s*false/.test(body.slice(0, newerAt)), false, 'nothing opens it before the check');
});

test('the mode toggle and the gap line never read the token', () => {
  for (const name of ['function applyUiMode(mode)', 'function toggleUiMode()']) {
    const start = ui.indexOf(name);
    const end = ui.indexOf('\n  }', start);
    const body = ui.slice(start, end);
    assert.ok(start > 0 && end > start, name + ' exists');
    assert.equal(/apiToken|apiState\.token|fetch\(|GM_xmlhttpRequest/.test(body), false, name + ' is local and token-free');
  }
  const gapStart = ui.indexOf('C.gapRange(config).text');
  const gapLine = ui.slice(gapStart - 120, gapStart + 80);
  assert.equal(/apiToken|apiState\.token|fetch\(/.test(gapLine), false, 'the gap line is local');
});
