'use strict';

// Round 143: reverse queue.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');
const meta = fs.readFileSync(path.join(root, 'discord-spammer.meta.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const verify = fs.readFileSync(path.join(root, 'docs', 'VERIFY.md'), 'utf8');

test('reverseMessages flips the queue order', () => {
  const result = core.reverseMessages('alpha\nbravo\ncharlie');
  assert.deepEqual(result, { text: 'charlie\nbravo\nalpha', count: 3, reversed: true });
  assert.equal(core.reverseMessages('charlie\nbravo\nalpha').text, 'alpha\nbravo\ncharlie');
});

test('reverseMessages keeps fenced blocks whole', () => {
  const text = 'a\n```\ncode\nline\n```\nb';
  const result = core.reverseMessages(text);
  assert.equal(result.text, 'b\n```\ncode\nline\n```\na');
  assert.equal(result.count, 3);
  assert.equal(result.reversed, true);
});

test('reverseMessages leaves short and repeated queues alone', () => {
  assert.deepEqual(core.reverseMessages('one'), { text: 'one', count: 1, reversed: false });
  assert.deepEqual(core.reverseMessages(''), { text: '', count: 0, reversed: false });
  assert.deepEqual(core.reverseMessages(null), { text: '', count: 0, reversed: false });
  assert.deepEqual(core.reverseMessages('same\nsame'), { text: 'same\nsame', count: 2, reversed: false });
});

test('the queue tools carry the reverse queue button and handler', () => {
  assert.ok(shell.includes('<button data-act="reverseQueue" type="button">reverse queue</button>'));
  assert.ok(ui.includes('function reverseQueue() {'));
  assert.ok(ui.includes('const result = C.reverseMessages(area.value);'));
  assert.ok(ui.includes("pushQueueUndo('reverse queue');"));
  assert.ok(ui.includes("setNotice('Reversed ' + result.count + ' line'"));
  assert.ok(ui.includes("const reverseQueueButton = shell.querySelector('[data-act=\"reverseQueue\"]');"));
  assert.ok(ui.includes("if (reverseQueueButton) reverseQueueButton.addEventListener('click', reverseQueue);"));
  assert.ok(built.includes('function reverseMessages(text) {'));
  assert.ok(built.includes('function reverseQueue() {'));
  assert.ok(built.includes('data-act="reverseQueue"'));
});

test('reverse queue sits after dedupe queue in the queue tools', () => {
  const dedupe = shell.indexOf('data-act="dedupeQueue"');
  const reverse = shell.indexOf('data-act="reverseQueue"');
  const toggle = shell.indexOf('data-act="toggleReplace"');
  assert.ok(dedupe > 0 && reverse > dedupe && toggle > reverse);
});

test('the docs describe the reverse queue round in simple English', () => {
  assert.equal(pkg.version, '1.90.0');
  assert.match(built, /\/\/ @version\s+1\.90\.0\b/);
  assert.match(meta, /\/\/ @version\s+1\.90\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.90.0';"));
  assert.match(changelog, /^## 1\.90\.0 /m);
  assert.ok(changelog.includes('reverse queue'));
  assert.ok(readme.includes('1.90.0'));
  assert.ok(readme.includes('reverse queue'));
  assert.ok(verify.includes('## 97. Reverse queue (1.85.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND143.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.90.0.md')));
  assert.equal(pkg.scripts['test:round143'], 'node tools/round143-check.js');
});
