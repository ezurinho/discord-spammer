'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

test('a version tag needs digits and at most four parts', () => {
  assert.deepEqual(core.parseVersion('v1.2.3'), [1, 2, 3, 0]);
  assert.deepEqual(core.parseVersion('1.2'), [1, 2, 0, 0]);
  assert.equal(core.parseVersion('1.2.3-beta'), null);
  assert.equal(core.parseVersion('latest'), null);
  assert.equal(core.parseVersion(''), null);
  assert.equal(core.parseVersion(null), null);
});

test('a newer release compares every part, not the string', () => {
  assert.equal(core.isNewer('1.10.0', '1.9.9'), true);
  assert.equal(core.isNewer('1.9.9', '1.10.0'), false);
  assert.equal(core.isNewer('1.1.0', '1.1.0'), false);
  assert.equal(core.isNewer('1.1.0.1', '1.1.0'), true);
  assert.equal(core.isNewer('junk', '1.0.0'), false);
});

test('the published version is read from the script metadata', () => {
  const text = '// ==UserScript==\n// @name Discord Spammer\n// @version      1.2.0\n// ==/UserScript==';
  assert.equal(core.versionFromScript(text), '1.2.0');
  assert.equal(core.versionFromScript('// @version 1.2.0-beta'), null);
  assert.equal(core.versionFromScript('no metadata here'), null);
  assert.equal(core.versionFromScript(null), null);
});

test('the update cache expires and rejects a clock that went back', () => {
  const now = 10000000;
  assert.equal(core.freshUpdate({ checkedAt: now - 1000 }, now), true);
  assert.equal(core.freshUpdate({ checkedAt: now - core.UPDATE_TTL - 1 }, now), false);
  assert.equal(core.freshUpdate({ checkedAt: now + 5000 }, now), false);
  assert.equal(core.freshUpdate(null, now), false);
});

test('the update bar names the version and a short changelog', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'discord-spammer.user.js'), 'utf8');
  assert.match(source, /id="updateBar"/);
  assert.match(source, /id="updateVersion"/);
  assert.match(source, /id="updateNote"/);
  assert.match(source, /id="updateLink"/);
  assert.ok(source.includes(core.UPDATE_URL));
  assert.ok(source.includes(core.CHANGELOG_URL));
  assert.match(source, /changelogForVersion/);
  assert.ok(source.includes('raw.githubusercontent.com/ezurinho/discord-spammer/main/'));
  assert.ok(source.includes('GM.xmlHttpRequest'));
});

test('the update note reads the offered version, not the newest heading', () => {
  const text = [
    '# Changelog',
    '',
    '## 1.5.5 - 2026-12-15',
    '',
    '- Recent runs kept across reloads.',
    '- Clear button with a hover lift.',
    '- A third bullet that never shows.',
    '',
    '## 1.5.4 - 2026-12-14',
    '',
    '- **Old** entry with `markers`.',
    '',
  ].join('\n');
  assert.equal(core.changelogForVersion(text, '1.5.4'), 'Old entry with markers.');
  assert.equal(core.changelogForVersion(text, 'v1.5.5'),
    'Recent runs kept across reloads. · Clear button with a hover lift.');
  assert.equal(core.changelogForVersion(text, '9.9.9'), core.changelogFromText(text));
  assert.equal(core.changelogForVersion(text, ''), core.changelogFromText(text));
  assert.equal(core.changelogForVersion('', '1.5.5'), '');
});
