'use strict';

// Round 103: panel UI pass. The header shows run progress as a thin line.
// The status card changes with the run state and puts the plan lines in a
// "plan details" fold. A setup hint shows in Simple mode while the token or
// channel is missing. The notice stays at the bottom of the panel. The timing
// tab groups its fields and time inputs get a dark box. The LOG and CHECK
// tabs show count badges. Source checks plus the built bundle.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');

test('the header carries a progress hairline and a one-line subtitle', () => {
  assert.ok(shell.includes('<i class="bar-progress" id="barProgress" aria-hidden="true"></i>'));
  assert.ok(shell.includes('.bar-progress {'));
  assert.ok(shell.includes('transform: scaleX(0); transform-origin: left center;'));
  assert.ok(shell.includes('.shell[data-state="paused"] .bar-progress { background: var(--warn); }'));
  assert.ok(shell.includes('.shell[data-state="error"] .bar-progress { background: var(--bad); }'));
  assert.ok(shell.includes('<div class="sub">v${version} · <span class="by">made by ezur</span></div>'));
  assert.equal(shell.includes('queue · repeat · log'), false, 'the subtitle no longer lists feature words');
  assert.ok(ui.includes("if (refs.barProgress) refs.barProgress.style.transform = 'scaleX(' + (percent / 100) + ')';"));
  assert.ok(ui.includes('barProgress: $(\'#barProgress\'),'));
});

test('the status card sets the run state on the shell and styles each state', () => {
  assert.ok(ui.includes('shell.dataset.state = state;'));
  assert.ok(shell.includes('.shell[data-state="running"] .status-card,'));
  assert.ok(shell.includes('.shell[data-state="paused"] .status-card { border-color: color-mix(in srgb, var(--warn) 55%, var(--line)); }'));
  assert.ok(shell.includes('.shell[data-state="error"] .status-card { border-color: color-mix(in srgb, var(--bad) 55%, var(--line)); }'));
  assert.ok(shell.includes('.shell[data-state="done"] .status-card { border-color: color-mix(in srgb, var(--accent) 38%, var(--line)); }'));
  assert.ok(shell.includes('.shell[data-state="running"] .state,'));
  assert.ok(shell.includes('.shell[data-state="paused"] .state { color: var(--warn); }'));
});

test('plan lines fold behind a plan details disclosure that opens in Advanced', () => {
  assert.ok(shell.includes('<details class="plan-more" id="planMore">'));
  assert.ok(shell.includes('<summary><span>plan details</span></summary>'));
  const start = shell.indexOf('id="planMore"');
  const end = shell.indexOf('</details>', start);
  const block = shell.slice(start, end);
  for (const id of ['gapRange', 'dryRunLine', 'runMix', 'timeline']) {
    assert.ok(block.includes('id="' + id + '"'), id + ' sits inside the disclosure');
  }
  assert.ok(shell.includes('<p class="run-mix storm" id="storm" hidden></p>'), 'the storm line stays outside the disclosure');
  assert.ok(shell.includes('id="nextSend" hidden'));
  assert.ok(shell.includes('id="bucket" hidden'));
  assert.ok(shell.includes('id="startLine" hidden'));
  assert.ok(ui.includes("if (refs.planMore) refs.planMore.open = value === 'advanced';"));
  assert.ok(ui.includes("planMore: $('#planMore'),"));
  assert.ok(shell.includes('.plan-more summary::-webkit-details-marker { display: none; }'));
  assert.ok(shell.includes('.plan-more[open] summary::before { transform: rotate(90deg); }'));
});

test('a setup hint in the status card names what is missing in Simple mode', () => {
  assert.ok(shell.includes('<button class="setup-hint" id="setupHint" type="button" hidden></button>'));
  assert.ok(shell.includes('.setup-hint {'));
  assert.ok(shell.includes('.setup-hint[hidden] { display: none; }'));
  assert.ok(shell.includes('.shell[data-ui-mode="advanced"] .setup-hint { display: none; }'));
  assert.ok(shell.includes('.shell[data-ui-mode="simple"] .readiness { display: none; }'), 'Simple still hides the readiness strip');
  assert.ok(ui.includes("const queueOk = board.count > 0 && !board.error;"));
  assert.ok(ui.includes("shell.dataset.ready = tokenOk && channelOk && queueOk ? 'all' : 'partial';"));
  assert.ok(ui.includes("refs.setupHint.textContent = 'setup: add a ' + need.join(' and a ') + ' in Compose';"));
  assert.ok(ui.includes("setupHint: $('#setupHint'),"));
  assert.ok(ui.includes('refs.setupHint.addEventListener(\'click\', () => {'));
  assert.ok(shell.includes('.ready-step em::before {'));
});

test('the notice floats above the scroll and stays out of the content column', () => {
  const noticeAt = shell.indexOf('<div class="notice" id="notice"');
  const footerAt = shell.indexOf('</footer>');
  assert.ok(noticeAt > footerAt, 'the notice sits after the content column');
  assert.ok(shell.includes('position: sticky; bottom: 10px; z-index: 6;'));
  assert.ok(shell.includes('@keyframes ds-toast-in'));
  assert.ok(shell.includes('.shell[data-minimized="true"] .notice { display: none; }'));
  assert.ok(shell.includes('scroll-padding-bottom: 72px;'));
  assert.ok(shell.includes('.notice { animation: none; }'), 'reduce-motion stops the toast entrance');
});

test('the timing tab groups its fields under lowercase headings', () => {
  for (const label of ['pace', 'typing &amp; breaks', 'limits', 'schedule', 'switches']) {
    assert.ok(shell.includes('<div class="group-head"><span>' + label + '</span></div>'), label + ' group head');
  }
  assert.ok(shell.includes('.field-group:first-child .group-head { padding-top: 0; border-top: 0; }'));
  assert.ok(shell.includes('.group-head::after { content: ""; flex: 1; height: 1px; background: var(--line); opacity: .6; }'));
  assert.ok(shell.includes('<label class="field" for="startAt">start at <span>HH:MM · empty = now</span><input id="startAt" type="time" step="60"></label>'));
  assert.ok(shell.includes('<label class="field" for="stopAfter">run time cap <span>minutes · 0 = off</span><input id="stopAfter" type="number" min="0" max="1440" step="1"></label>'));
});

test('native time inputs get an explicit dark surface', () => {
  assert.ok(shell.includes('input[type="time"] {'));
  assert.ok(shell.includes('color-scheme: dark; background-color: var(--card); color: var(--ink);'));
  assert.ok(shell.includes('.shell[data-theme="paper"] input[type="time"] { color-scheme: light; }'));
  assert.ok(shell.includes('input[type="time"]::-webkit-calendar-picker-indicator { opacity: .7; cursor: pointer; }'));
  assert.ok(shell.includes('filter: invert(.82);'));
});

test('the compose tab leads with the composer and keeps the API box below it', () => {
  const messagesAt = shell.indexOf('for="messages"');
  const apiAt = shell.indexOf('id="apiBox"');
  assert.ok(messagesAt > 0 && apiAt > messagesAt, 'messages come before the API box');
  assert.ok(shell.includes('<button data-act="clearQueue" type="button">clear queue</button>'));
  assert.ok(ui.includes('function clearQueue() {'));
  assert.ok(ui.includes("const clearQueueButton = shell.querySelector('[data-act=\"clearQueue\"]');"));
  assert.ok(ui.includes("clearQueueButton.addEventListener('click', clearQueue);"));
  assert.ok(ui.includes("setNotice('Queue cleared.');"));
  assert.ok(ui.includes("setNotice('Queue is already empty.');"));
});

test('the log and check tabs carry count badges', () => {
  assert.ok(shell.includes('id="tab-log">LOG<span class="tab-badge" id="logBadge" hidden></span></button>'));
  assert.ok(shell.includes('id="tab-check">CHECK<span class="tab-badge" id="checkBadge" hidden></span></button>'));
  assert.ok(shell.includes('.tab-badge {'));
  assert.ok(shell.includes('.tab-badge[hidden] { display: none; }'));
  assert.ok(ui.includes("logBadge: $('#logBadge'),"));
  assert.ok(ui.includes("checkBadge: $('#checkBadge'),"));
  assert.ok(ui.includes("const issues = log.filter((item) => item.kind === 'err' || item.kind === 'warn').length;"));
  assert.ok(ui.includes('const issues = Number(report.warnings) || 0;'));
});

test('the queue row states read as quiet tinted pills', () => {
  assert.ok(shell.includes('.queue-row[data-line-state="sent"] .queue-state {'));
  assert.ok(shell.includes('background: color-mix(in srgb, var(--accent) 14%, transparent);'));
  assert.ok(shell.includes('.queue-row[data-line-state="failed"] .queue-state {'));
  assert.ok(shell.includes('background: color-mix(in srgb, var(--bad) 14%, transparent);'));
  assert.ok(shell.includes('.queue-row[data-line-state="sending"] .queue-state,'));
  assert.ok(shell.includes('.queue-row:hover { background: var(--soft); }'));
  assert.ok(shell.includes('.queue-row { padding: 5px 11px; align-items: center; transition: background .12s ease; }'));
});

test('the built userscript carries the same pass', () => {
  for (const pin of ['id="barProgress"', 'id="planMore"', 'id="logBadge"', 'id="checkBadge"', 'data-act="clearQueue"', 'input[type="time"]', 'ds-toast-in']) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
