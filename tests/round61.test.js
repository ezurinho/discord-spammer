'use strict';

// Round 61: the rgb skin cycles with the theme button and Export log writes a
// text file from the same lines Copy log uses. Neither touches the token.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const shell = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui-shell.js'), 'utf8');
const ui = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.js'), 'utf8');

test('the theme button cycles dark, rgb, light and names the next skin', () => {
  assert.ok(ui.includes('function nextTheme(name)'));
  assert.ok(ui.includes('theme(nextTheme(config.theme))'));
  assert.ok(ui.includes("night: 'rgb theme', rgb: 'light theme', paper: 'dark theme'"));
  assert.ok(ui.includes("css.registerProperty({ name: '--ds-hue', syntax: '<number>', inherits: true, initialValue: '160' })"));
});

test('the rgb skin drives accent, frame and title from one animated hue', () => {
  const rgb = shell.slice(shell.indexOf('.shell[data-theme="rgb"] {'));
  assert.ok(rgb.includes('--accent: hsl(var(--ds-hue, 160) 86% 62%);'));
  assert.ok(rgb.includes('animation: ds-in .18s cubic-bezier(.2,.8,.2,1) both, ds-rgb-hue 12s linear infinite;'));
  assert.ok(shell.includes('@keyframes ds-rgb-hue { from { --ds-hue: 0; } to { --ds-hue: 360; } }'));
  assert.ok(shell.includes('.shell[data-theme="rgb"] .name { color: hsl(var(--ds-hue, 160) 88% 74%); }'));
  assert.ok(shell.includes('@media (prefers-reduced-motion: reduce)'));
  assert.ok(shell.includes('.shell, .dot { animation: none !important; }'));
});

test('formatLog writes one time, kind and text line per entry', () => {
  const at = new Date(2026, 11, 15, 9, 4, 5);
  const text = core.formatLog([
    { kind: 'ok', text: 'Sent line 1.', at },
    { kind: 'info', text: 'Done.' },
    null,
  ]);
  const lines = text.split('\n');
  assert.equal(lines.length, 3);
  assert.match(lines[0], /^09:04:05 ok Sent line 1\.$/);
  assert.match(lines[1], /^ info Done\.$/);
  assert.match(lines[2], /^ info $/);
  assert.equal(core.formatLog(null), '');
  assert.equal(core.formatLog('junk'), '');
});

test('Export log is a button in the log tab and downloads a timestamped text file', () => {
  assert.ok(shell.includes('<button data-act="exportLog" type="button">Export log</button>'));
  assert.ok(ui.includes('function exportLog()'));
  assert.ok(ui.includes("new Blob([text], { type: 'text/plain;charset=utf-8' })"));
  assert.ok(ui.includes('const name = logFileName();'));
  assert.ok(ui.includes('link.download = name;'));
  assert.ok(ui.includes("'discord-spammer-log-' + d.getFullYear()"));
  assert.ok(ui.includes('function logFileName(now)'));
  assert.ok(ui.includes("setNotice('Nothing to export yet."));
  assert.ok(ui.includes("shell.querySelector('[data-act=\"exportLog\"]').addEventListener('click', exportLog)"));
  assert.ok(ui.includes("const text = C.formatLog(log) + '\\n';"));
});
