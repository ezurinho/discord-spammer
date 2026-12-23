'use strict';

// Round 89: Alt+Shift+P pause/resume shortcut, its tooltips and version sync.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');

test('Alt+Shift+P calls pause in the keydown handler', () => {
  const at = ui.indexOf("event.code === 'KeyP'");
  assert.ok(at > 0);
  const around = ui.slice(at - 260, at + 160);
  assert.match(around, /event\.altKey && event\.shiftKey/);
  assert.match(around, /event\.preventDefault\(\)/);
  assert.match(around, /\bpause\(\);/);
});

test('the Pause button and footer badge name the shortcut', () => {
  assert.match(shell, /data-act="pause"[^>]*title="Pause or resume \(Alt\+Shift\+P\)"/);
  assert.match(shell, /Alt\+Shift\+P pause or resume/);
});

test('version 1.73.0 is shipped in the header and build', () => {
  assert.equal(pkg.version, '1.73.0');
  assert.ok(built.includes('@version      1.73.0'));
  assert.ok(readme.includes('Alt+Shift+P'));
});
