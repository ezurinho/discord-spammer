'use strict';

// Round 64: Log filter (all/sent/failed/info) and per-line queue status.
// The pure filter lives in core.js; the panel markup and rules carry the rest.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const shell = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui-shell.js'), 'utf8');
const ui = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.js'), 'utf8');

test('filterLog buckets kinds and returns a copy for all', () => {
  const rows = [
    { kind: 'ok', text: 'alpha' },
    { kind: 'err', text: 'bravo' },
    { kind: 'warn', text: 'retry' },
    { kind: 'info', text: 'start' },
    null,
  ];
  assert.deepEqual(core.LOG_FILTERS, ['all', 'sent', 'failed', 'info']);
  const all = core.filterLog(rows, 'all');
  assert.equal(all.length, 5);
  assert.notEqual(all, rows, 'all returns a copy');
  assert.deepEqual(core.filterLog(rows, 'sent').map((r) => r.text), ['alpha']);
  assert.deepEqual(core.filterLog(rows, 'failed').map((r) => r.text), ['bravo', 'retry']);
  assert.deepEqual(core.filterLog(rows, 'info').map((r) => r.text), ['start']);
  assert.equal(core.filterLog(rows, 'junk').length, 5, 'unknown filter acts like all');
  assert.deepEqual(core.filterLog(null, 'sent'), []);
  assert.equal(core.logBucket('ok'), 'sent');
  assert.equal(core.logBucket('warn'), 'failed');
  assert.equal(core.logBucket('other'), 'info');
});

test('the Log tab has the filter chips and a live shown count', () => {
  assert.ok(shell.includes('<div class="log-filter" role="group" aria-label="Filter log entries">'));
  for (const name of ['all', 'sent', 'failed', 'info']) {
    assert.ok(shell.includes(`<button data-log="${name}" type="button" aria-pressed="`), name);
  }
  assert.ok(shell.includes('<b id="logShown">0 of 0</b>'));
  assert.ok(ui.includes("const STORE_LOG_FILTER = 'ds.logFilter.v1';"));
  assert.ok(ui.includes('const rows = C.filterLog(log, logFilter);'));
  assert.ok(ui.includes("refs.logShown.textContent = rows.length + ' of ' + log.length;"));
  assert.ok(ui.includes("empty.textContent = 'No entries for this filter.';"));
  assert.ok(ui.includes("button.addEventListener('click', () => setLogFilter(button.dataset.log));"));
  assert.ok(ui.includes('logShown: $(\'#logShown\'),'));
});

test('queue rows carry a line state badge with motion and reduce-motion off', () => {
  assert.ok(shell.includes('.queue-row { display: grid; grid-template-columns: 22px minmax(0, 1fr) auto 38px auto;'));
  assert.ok(shell.includes('.queue-state { font: 700 8px'));
  assert.ok(shell.includes('transition: opacity .14s ease, transform .14s ease;'));
  assert.ok(shell.includes('.queue-row[data-line-state="failed"] .queue-state { color: var(--bad); }'));
  assert.ok(shell.includes('.track i, .switch i, .switch i::after, .queue-state { transition: none; }'));
  assert.ok(ui.includes('let lineStates = new Map();'));
  assert.ok(ui.includes("li.dataset.lineState = stateText;"));
  assert.ok(ui.includes("setLineState(item.text, 'sending', slot);"));
  assert.ok(ui.includes("setLineState(item.text, result.dry ? 'dry' : 'sent', slot);"));
  assert.ok(ui.includes("setLineState(item.text, 'failed', slot);"));
  assert.ok(ui.includes("clearLineState('sending');"));
  assert.ok(ui.includes('lineStates = new Map();'));
});
