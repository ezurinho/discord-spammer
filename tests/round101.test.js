'use strict';

// Round 101: queue reorder. `moveMessage(text, index, delta)` in core.js swaps
// one parsed queue row with its neighbour up (-1) or down (+1), keeping fenced
// code blocks whole. The board renders arrows only where a move is possible and
// focus follows the moved row. Also guards the fixed Rage copy in the fineprint
// and README against the real limitsFor('rage') behaviour.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');

test('moveMessage swaps a row up and down', () => {
  const text = 'alpha\nbravo\ncharlie';
  assert.equal(core.moveMessage(text, 0, 1), 'bravo\nalpha\ncharlie');
  assert.equal(core.moveMessage(text, 2, -1), 'alpha\ncharlie\nbravo');
  assert.equal(core.moveMessage(text, 1, 1), 'alpha\ncharlie\nbravo');
  assert.equal(core.moveMessage(text, 1, -1), 'bravo\nalpha\ncharlie');
});

test('moveMessage leaves the text alone at the edges and on junk', () => {
  const text = 'alpha\nbravo';
  assert.equal(core.moveMessage(text, 0, -1), text, 'first row cannot go up');
  assert.equal(core.moveMessage(text, 1, 1), text, 'last row cannot go down');
  for (const bad of [-1, 2, 99, null, undefined, NaN, 'nope']) {
    assert.equal(core.moveMessage(text, bad, 1), text, 'bad index: ' + String(bad));
  }
  for (const bad of [0, 2, -2, null, undefined, NaN, 'nope']) {
    assert.equal(core.moveMessage(text, 0, bad), text, 'bad step: ' + String(bad));
  }
  assert.equal(core.moveMessage(null, 0, 1), '');
  assert.equal(core.moveMessage('', 0, 1), '');
});

test('moveMessage keeps fenced blocks whole and trims like the board', () => {
  const text = 'one\n```\nblock a\nblock b\n```\ntwo';
  assert.equal(core.moveMessage(text, 0, 1), '```\nblock a\nblock b\n```\none\ntwo');
  assert.equal(core.moveMessage(text, 2, -1), 'one\ntwo\n```\nblock a\nblock b\n```');
  const movedUp = core.queueBoard(core.moveMessage(text, 1, -1));
  assert.equal(movedUp.items.length, 3, 'three rows after the move');
  assert.match(movedUp.items[0].text, /^```/, 'fenced block lands first');
  assert.equal(movedUp.items[1].text, 'one');
  assert.equal(movedUp.items[2].text, 'two');
});

test('the board renders move arrows only where a move is possible', () => {
  assert.ok(ui.includes("up.dataset.move = String(item.index - 1);"), 'up arrow carries the row index');
  assert.ok(ui.includes("up.dataset.step = '-1';"), 'up arrow step');
  assert.ok(ui.includes("down.dataset.step = '1';"), 'down arrow step');
  assert.ok(ui.includes('if (item.index > 1) {'), 'no up arrow on the first row');
  assert.ok(ui.includes('if (item.index < board.count) {'), 'no down arrow on the last row');
  assert.ok(ui.includes("actions.className = 'queue-actions';"), 'arrows and remove share a cell');
  assert.ok(ui.includes('li.append(num, text, badge, lens, actions);'), 'row keeps five cells');
  assert.ok(shell.includes('grid-template-columns: 22px minmax(0, 1fr) auto 38px auto;'), 'grid leaves room for the arrows');
  assert.ok(shell.includes('.queue-move:focus-visible'), 'arrows have a focus ring');
  assert.ok(shell.includes('prefers-reduced-motion: reduce) { .queue-move, .queue-del { transition: none; } }'), 'no motion under reduced motion');
});

test('moveQueueRow rebuilds the queue, logs the move and keeps focus on the row', () => {
  assert.ok(ui.includes('const next = C.moveMessage(before, at, step);'), 'uses core.moveMessage');
  assert.ok(ui.includes("area.dispatchEvent(new Event('input', { bubbles: true }));"), 'repaints through the input path');
  assert.ok(ui.includes("setNotice('Line ' + (to + 1) + ' moved ' + (step < 0 ? 'up' : 'down') + '.');"), 'notice names the new row');
  assert.ok(ui.includes("const moved = refs.queueBoard.querySelector('[data-move=\"' + to + '\"][data-step=\"' + step + '\"]')"), 'focus follows the moved arrow');
  assert.ok(ui.includes("|| refs.queueBoard.querySelector('[data-remove=\"' + to + '\"]');"), 'falls back to the remove button');
  assert.ok(ui.includes("const mover = event.target.closest('[data-move]');"), 'click handler finds the arrows');
  assert.ok(ui.includes('moveQueueRow(Number(mover.dataset.move), Number(mover.dataset.step));'), 'click handler calls moveQueueRow');
});

test('Rage copy matches limitsFor(rage): no rate-limit wait, no failed-send stop, no cap', () => {
  const limits = core.limitsFor('rage');
  assert.equal(limits.rateLimited, false);
  assert.equal(limits.repeatGuard, false);
  assert.equal(limits.failStop, false);
  assert.equal(limits.unlimited, true);
  const fineprint = shell.match(/<p class="fineprint">([^<]*)<\/p>/);
  assert.ok(fineprint, 'fineprint exists');
  assert.doesNotMatch(fineprint[1], /still stops on a 429|after 3 failures/, 'fineprint no longer claims Rage stops');
  assert.match(fineprint[1], /Rage sends back to back with no gap, no repeat guard, no rate-limit wait, no failed-send stop and no run cap; Stop always ends it\./);
  assert.doesNotMatch(readme, /still waits on a `429`/, 'README no longer says Rage waits on a 429');
  assert.doesNotMatch(readme, /Rage\*\* raises the run cap from 200 to 500/, 'README no longer says Rage has a 500 cap');
  assert.match(readme, /Rage has no gap, no repeat guard, no rate-limit wait, no failed-send stop and no run cap/);
});

test('docs, package and built bundle agree on 1.47.0', () => {
  assert.equal(pkg.version, '1.47.0');
  assert.match(built, /\/\/ @version\s+1\.47\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.47.0';"));
  assert.match(changelog, /^## 1\.47\.0 /m);
  assert.match(readme, /Release 1\.47\.0 adds \*\*find & replace\*\*/);
  assert.ok(built.includes('function moveMessage(text, index, delta)'));
  assert.ok(built.includes('queue-move'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.45.0.md')));
});
