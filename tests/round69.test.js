'use strict';

// Round 69: send window (quiet hours, with midnight wrap), nested spintax
// variations with a variation count, the themes panel, the manual update
// check and the CRLF-safe build check.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const shell = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui-shell.js'), 'utf8');
const ui = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.js'), 'utf8');
const build = fs.readFileSync(path.join(__dirname, '..', 'tools', 'build.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
const built = fs.readFileSync(path.join(__dirname, '..', 'discord-spammer.user.js'), 'utf8');

const at = (hour, minute) => new Date(2026, 11, 15, hour, minute, 0, 0).getTime();

test('a send window needs both times, differs, and an overnight window wraps', () => {
  assert.deepEqual(core.windowRange('9:00', '18:00'), { from: '09:00', to: '18:00' });
  assert.equal(core.windowRange('09:00', ''), null);
  assert.equal(core.windowRange('', '18:00'), null);
  assert.equal(core.windowRange('09:00', '09:00'), null);
  assert.equal(core.windowRange('bad', '18:00'), null);
  assert.equal(core.windowText('09:00', '18:00'), '09:00\u201318:00');
  assert.equal(core.windowText('09:00', ''), '');
  // Half a window and an equal pair are off, so they never hold a run.
  assert.equal(core.inSendWindow(at(20, 0), '09:00', ''), true);
  assert.equal(core.inSendWindow(at(20, 0), '09:00', '09:00'), true);
});

test('inSendWindow is inclusive at the open minute and exclusive at the close', () => {
  assert.equal(core.inSendWindow(at(8, 59), '09:00', '18:00'), false);
  assert.equal(core.inSendWindow(at(9, 0), '09:00', '18:00'), true);
  assert.equal(core.inSendWindow(at(12, 0), '09:00', '18:00'), true);
  assert.equal(core.inSendWindow(at(17, 59), '09:00', '18:00'), true);
  assert.equal(core.inSendWindow(at(18, 0), '09:00', '18:00'), false);
  // Overnight: 22:00 to 06:00 allows the night, not midday.
  assert.equal(core.inSendWindow(at(23, 0), '22:00', '06:00'), true);
  assert.equal(core.inSendWindow(at(3, 0), '22:00', '06:00'), true);
  assert.equal(core.inSendWindow(at(6, 0), '22:00', '06:00'), false);
  assert.equal(core.inSendWindow(at(12, 0), '22:00', '06:00'), false);
  assert.equal(core.inSendWindow(at(21, 59), '22:00', '06:00'), false);
});

test('nextWindowOpen finds the next opening, tomorrow when today already passed it', () => {
  const evening = core.nextWindowOpen(at(20, 0), '09:00', '18:00');
  assert.equal(evening, new Date(2026, 11, 16, 9, 0, 0, 0).getTime());
  const morning = core.nextWindowOpen(at(8, 0), '09:00', '18:00');
  assert.equal(morning, new Date(2026, 11, 15, 9, 0, 0, 0).getTime());
  // Already inside, no window or half a window: nothing to wait for.
  assert.equal(core.nextWindowOpen(at(10, 0), '09:00', '18:00'), 0);
  assert.equal(core.nextWindowOpen(at(3, 0), '22:00', '06:00'), 0);
  assert.equal(core.nextWindowOpen(at(20, 0), '09:00', ''), 0);
  // Overnight window closed at midday opens again the same evening.
  assert.equal(core.nextWindowOpen(at(12, 0), '22:00', '06:00'), new Date(2026, 11, 15, 22, 0, 0, 0).getTime());
});

test('the config stores both window times and defaults to all day', () => {
  assert.equal(core.DEFAULTS.windowFrom, '');
  assert.equal(core.DEFAULTS.windowTo, '');
  assert.equal(core.normalizeConfig({}).windowFrom, '');
  assert.equal(core.normalizeConfig({}).windowTo, '');
  const saved = core.normalizeConfig({ windowFrom: '9:00', windowTo: '18:00' });
  assert.equal(saved.windowFrom, '09:00');
  assert.equal(saved.windowTo, '18:00');
  assert.equal(core.normalizeConfig({ windowFrom: 'nope', windowTo: '25:00' }).windowFrom, '');
  assert.equal(core.normalizeConfig({ windowFrom: 'nope', windowTo: '25:00' }).windowTo, '');
});

test('spintax picks one choice, nests, and leaves tokens and json alone', () => {
  const zero = () => 0;
  const last = () => 0.999999;
  assert.equal(core.expandSpintax('{hi|hello}', zero), 'hi');
  assert.equal(core.expandSpintax('{hi|hello}', last), 'hello');
  assert.equal(core.expandSpintax('{hi|hello} {there|friend}', zero), 'hi there');
  assert.equal(core.expandSpintax('{a|{b|c}}', zero), 'a');
  assert.equal(core.expandSpintax('{a|{b|c}}', last), 'c');
  // A pick token, a plain token and json braces are not spintax.
  assert.equal(core.expandSpintax('{pick:red|blue}', zero), '{pick:red|blue}');
  assert.equal(core.expandSpintax('{n} {total}', zero), '{n} {total}');
  assert.equal(core.expandSpintax('{"a":1}', zero), '{"a":1}');
  // The full template fills spintax, tokens and pick in one pass.
  assert.equal(core.renderTemplate('{hi|hello} #{n} {pick:red|blue}', { index: 2 }, zero), 'hi #3 red');
  assert.equal(core.renderTemplate('{a|{n}}', { index: 4 }, last), '5');
  // Whitespace around a choice is trimmed.
  assert.equal(core.renderTemplate('{ one | two }', {}, zero), 'one');
  // Spintax runs before the mass mention strip.
  assert.equal(core.renderMessage('{@everyone|ping}', {}, zero), '@ everyone');
});

test('countVariants multiplies separate groups and adds nested ones', () => {
  assert.equal(core.countVariants('plain line'), 1);
  assert.equal(core.countVariants('{a|b}'), 2);
  assert.equal(core.countVariants('{a|b|c}'), 3);
  assert.equal(core.countVariants('{hi|hello} {there|friend}'), 4);
  assert.equal(core.countVariants('{a|{b|c}}'), 3);
  assert.equal(core.countVariants('{n} {total} {date}'), 1);
  assert.equal(core.countVariants('{pick:a|b|c}'), 3);
  assert.equal(core.countVariants('{x|y} {pick:a|b}'), 4);
  assert.equal(core.countVariants('unbalanced {a|b'), 1);
  assert.equal(core.countVariants(''), 1);
  // The cap keeps a wall of braces from overflowing the number.
  assert.equal(core.countVariants('{a|b}'.repeat(40)), core.VARIANT_CAP);
});

test('the queue board counts the variations of the whole queue', () => {
  assert.equal(core.queueBoard('plain').variations, 1);
  assert.equal(core.queueBoard('{a|b}\n{c|d|e}').variations, 5);
  // The board label stays the line and char count it always was.
  assert.equal(core.queueBoard('{a|b}\n{c|d|e}').label, '2 lines · 12 chars');
});

test('the panel wires the send window, spintax, themes and the update button', () => {
  assert.ok(shell.includes('id="windowFrom" type="time" step="60"'));
  assert.ok(shell.includes('id="windowTo" type="time" step="60"'));
  assert.ok(shell.includes('id="windowNote"'));
  assert.ok(shell.includes('<button data-token="{a|b}" type="button"'));
  assert.ok(shell.includes('data-act="checkUpdate" type="button">Check update</button>'));
  assert.ok(shell.includes('class="themes" role="group" aria-label="Themes"'));
  assert.equal((shell.match(/class="swatch"/g) || []).length, 3);
  assert.ok(shell.includes('.swatch .sw-rgb em {'));
  assert.ok(shell.includes('animation: ds-rgb-slide 2.4s linear infinite;'));
  assert.ok(shell.includes('@keyframes ds-rgb-slide'));
  assert.ok(shell.includes('.swatch, .swatch .sw-rgb em { transition: none; animation: none; }'));
  assert.ok(ui.includes('function paintWindowNote() {'));
  assert.ok(ui.includes('const holdWindow = async () => {'));
  assert.ok(ui.includes('window: \'WAITING\','));
  assert.ok(ui.includes('if (!(await holdWindow())) return;'));
  assert.ok(ui.includes('C.inSendWindow(nowMs(), cfg.windowFrom, cfg.windowTo)'));
  assert.ok(ui.includes('C.nextWindowOpen(nowMs(), cfg.windowFrom, cfg.windowTo)'));
  assert.ok(ui.includes("'Outside the send window (' + label + '). Next open in '"));
  assert.ok(ui.includes('windowFrom: field(\'windowFrom\').value,'));
  assert.ok(ui.includes('windowTo: field(\'windowTo\').value,'));
  assert.ok(ui.includes('button.dataset.theme === name'));
  assert.ok(ui.includes('function checkUpdate(manual) {'));
  assert.ok(ui.includes("setNotice('You are on the latest version (v' + VERSION + ').')"));
  assert.ok(ui.includes("shell.querySelector('[data-act=\"checkUpdate\"]')"));
  // The variation count rides the queue count line.
  assert.ok(ui.includes("' variations'"));
  // Every run-state guard knows the window hold, so a held run is not idle.
  assert.equal((ui.match(/state === 'window'/g) || []).length >= 12, true);
});

test('doctor exports updateText so the update bar can read the changelog note', () => {
  const doctor = require('../src/doctor.js');
  assert.equal(typeof doctor.updateText, 'function', 'updateText must be exported for checkUpdate');
  assert.equal(typeof doctor.readUpdate, 'function');
});

test('the build check normalises CRLF so a Windows checkout is not stale', () => {
  assert.ok(build.includes('.replace(/\\r\\n?/g, \'\\n\')'));
  assert.ok(build.includes('const normalEnds = (text) => text.replace(/\\r\\n?/g, \'\\n\');'));
  assert.ok(build.includes('const current = normalEnds(fs.readFileSync(target, \'utf8\'));'));
});

test('docs, package and built bundle agree on 1.13.0', () => {
  assert.equal(pkg.version, '1.13.0');
  assert.match(built, /\/\/ @version\s+1\.13\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.13.0';"));
  assert.ok(pkg.scripts['test:round69'] === 'node tools/round69-check.js');
  const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
  assert.ok(readme.includes('Send window'));
  assert.ok(readme.includes('Spintax'));
  const changelog = fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8');
  assert.match(changelog, /^## 1\.13\.0\b/m);
  const round = fs.readFileSync(path.join(__dirname, '..', 'docs', 'ROUND69.md'), 'utf8');
  assert.ok(round.includes('Send window'));
  const verify = fs.readFileSync(path.join(__dirname, '..', 'docs', 'VERIFY.md'), 'utf8');
  assert.ok(verify.includes('## 23. Send window'));
});
