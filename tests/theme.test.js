'use strict';

// The panel starts dark and offers one light toggle. The system preference is
// only a starting point until the user picks a theme.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const shell = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui-shell.js'), 'utf8');
const ui = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.js'), 'utf8');

test('the panel starts in the dark theme', () => {
  assert.equal(core.DEFAULTS.theme, 'night');
  assert.deepEqual(core.THEMES, ['night', 'rgb', 'paper']);
  assert.equal(core.normalizeConfig({}).theme, 'night');
});

test('rgb is a stored skin and an old mint theme falls back to dark', () => {
  assert.equal(core.normalizeConfig({ theme: 'rgb' }).theme, 'rgb');
  assert.equal(core.normalizeConfig({ theme: 'paper' }).theme, 'paper');
  assert.equal(core.normalizeConfig({ theme: 'mint' }).theme, 'night');
  assert.equal(core.normalizeConfig({ theme: 'nonsense' }).theme, 'night');
});

test('a stored theme is kept and marked as the user choice', () => {
  const picked = core.normalizeConfig({ theme: 'paper', themePicked: true });
  assert.equal(picked.theme, 'paper');
  assert.equal(picked.themePicked, true);
  assert.equal(core.normalizeConfig({}).themePicked, false);
});

test('the shell paints dark before the script runs and has one toggle', () => {
  assert.match(shell, /\.shell\[data-theme="rgb"\]/);
  assert.match(shell, /data-theme="night"/);
  assert.match(shell, /id="themeToggle"/);
  assert.match(shell, /\.shell\[data-theme="night"\]/);
  assert.doesNotMatch(shell, /data-theme="mint"/);
  assert.equal((shell.match(/id="themeToggle"/g) || []).length, 1);
});

test('boot starts dark on every machine and the toggle saves a pick', () => {
  assert.match(ui, /config\.themePicked = true/);
  // Dark is the default even when the OS says light: no media query decides.
  assert.doesNotMatch(ui, /prefers-color-scheme: light/);
  assert.match(ui, /function themeBeforeChoice\(\) \{\s*return config\.theme;/);
  assert.match(ui, /applyTheme\(themeBeforeChoice\(\)\)/);
});

test('the receipt offers a rematch that starts the same queue', () => {
  assert.match(shell, /data-act="runAgain"/);
  assert.match(ui, /function runAgain\(\)/);
  assert.match(ui, /\[data-act="runAgain"\]/);
});

test('a pause during a wait holds the loop instead of ending it', () => {
  assert.match(ui, /async function holdUntilRunning\(id\)/);
  assert.match(ui, /while \(id === token && state === 'paused'\) await sleep\(150\)/);
  // The retry and the gap wait both go through the hold.
  assert.equal((ui.match(/await holdUntilRunning\(id\)/g) || []).length >= 3, true);
});

test('motion stays on transform and opacity and honours reduce-motion', () => {
  assert.match(shell, /transition: transform \.18s ease/);
  assert.match(shell, /transition: transform \.16s ease/);
  assert.doesNotMatch(shell, /transition: width/);
  assert.match(shell, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(ui, /scaleX\(/);
});
