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
  assert.deepEqual(core.THEMES, ['night', 'paper']);
  assert.equal(core.normalizeConfig({}).theme, 'night');
});

test('an old light or mint theme falls back to dark', () => {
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
  assert.match(shell, /data-theme="night"/);
  assert.match(shell, /id="themeToggle"/);
  assert.match(shell, /\.shell\[data-theme="night"\]/);
  assert.doesNotMatch(shell, /data-theme="mint"/);
  assert.equal((shell.match(/id="themeToggle"/g) || []).length, 1);
});

test('the theme toggle saves the choice and boot keeps an unpicked system theme', () => {
  assert.match(ui, /config\.themePicked = true/);
  assert.match(ui, /prefers-color-scheme: light/);
  assert.match(ui, /applyTheme\(themeBeforeChoice\(\)\)/);
});

test('motion stays on transform and opacity and honours reduce-motion', () => {
  assert.match(shell, /transition: transform \.18s ease/);
  assert.match(shell, /transition: transform \.16s ease/);
  assert.doesNotMatch(shell, /transition: width/);
  assert.match(shell, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(ui, /scaleX\(/);
});
