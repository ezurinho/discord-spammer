'use strict';

// Round 120: shared client theme, message forward tool and webhook tag picker.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');
const api = require('../src/api.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const boot = fs.readFileSync(path.join(root, 'src', 'boot.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');
const meta = fs.readFileSync(path.join(root, 'discord-spammer.meta.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const verify = fs.readFileSync(path.join(root, 'docs', 'VERIFY.md'), 'utf8');

const CHANNEL = '123456789012345678';
const FROM = '223456789012345678';
const GUILD = '111111111111111111';
const MESSAGE = '987654321098765432';
const TOKEN = 'test-token.payload.signature';
const WEBHOOK_ID = '123456789012345678';
const WEBHOOK_TOKEN = 'fake-token';
const WEBHOOK = 'https://discord.com/api/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN;

// --- Core: shared client theme --------------------------------------------

test('normalizeConfig keeps the theme fields', () => {
  const empty = core.normalizeConfig({});
  assert.equal(empty.themeColors, '');
  assert.equal(empty.themeAngle, '0');
  assert.equal(empty.themeMix, '58');
  assert.equal(empty.themeBase, '1');
  const full = core.normalizeConfig({
    themeColors: ' #5865F2, #7258F2 ',
    themeAngle: '90',
    themeMix: '40',
    themeBase: '2',
  });
  assert.equal(full.themeColors, '#5865F2, #7258F2');
  assert.equal(full.themeAngle, '90');
  assert.equal(full.themeMix, '40');
  assert.equal(full.themeBase, '2');
});

test('parseThemeColors accepts hex colors with or without a hash', () => {
  const out = core.parseThemeColors('#5865F2, 7258f2, #abc');
  assert.equal(out.ok, true);
  assert.deepEqual(out.colors, ['5865F2', '7258F2', 'AABBCC']);
  assert.equal(out.error, '');
  const bad = core.parseThemeColors('#5865F2, nope');
  assert.equal(bad.ok, false);
  assert.equal(bad.error, 'Theme color 2 must be a hex color.');
});

test('sharedThemeFromConfig is inactive when empty', () => {
  assert.deepEqual(core.sharedThemeFromConfig({}), { active: false, valid: true, theme: null, error: '', colors: [], count: 0 });
  assert.deepEqual(core.sharedThemeFromConfig({ themeColors: ' , ' }), { active: false, valid: true, theme: null, error: '', colors: [], count: 0 });
});

test('sharedThemeFromConfig builds a clean theme', () => {
  const out = core.sharedThemeFromConfig({
    themeColors: '#5865F2, #7258F2',
    themeAngle: '180',
    themeMix: '100',
    themeBase: '4',
  });
  assert.equal(out.active, true);
  assert.equal(out.valid, true);
  assert.equal(out.count, 2);
  assert.deepEqual(out.theme, {
    colors: ['5865F2', '7258F2'],
    gradient_angle: 180,
    base_mix: 100,
    base_theme: 4,
  });
});

test('sharedThemeFromConfig rejects bad theme values', () => {
  assert.equal(core.sharedThemeFromConfig({ themeColors: '#5865F2, #7258F2, #9858F2, #BE58F2, #E558F2, #123456' }).error, 'Use up to 5 theme colors.');
  assert.equal(core.sharedThemeFromConfig({ themeColors: '#zzz' }).error, 'Theme color 1 must be a hex color.');
  assert.equal(core.sharedThemeFromConfig({ themeColors: '#5865F2', themeAngle: '400' }).error, 'Theme angle must be 0 to 360.');
  assert.equal(core.sharedThemeFromConfig({ themeColors: '#5865F2', themeAngle: '1.5' }).error, 'Theme angle must be 0 to 360.');
  assert.equal(core.sharedThemeFromConfig({ themeColors: '#5865F2', themeMix: '101' }).error, 'Theme base mix must be 0 to 100.');
  assert.equal(core.sharedThemeFromConfig({ themeColors: '#5865F2', themeBase: '9' }).error, 'Theme base must be dark, light, darker or midnight.');
});

test('preflight names the shared theme', () => {
  const theme = core.sharedThemeFromConfig({ themeColors: '#5865F2, #7258F2' }).theme;
  const report = core.preflight({ messages: ['hi'] }, { theme });
  assert.ok(report.notes.includes('shares a theme with 2 colors'));
  assert.equal(report.theme, true);
  assert.equal(report.themeColors, 2);
  assert.equal(report.themeError, '');
  const bad = core.preflight({ messages: ['hi'] }, { themeError: 'Theme angle must be 0 to 360.' });
  assert.ok(bad.notes.includes('theme: Theme angle must be 0 to 360.'));
  assert.equal(bad.theme, false);
});

test('runReceipt names the shared theme', () => {
  const receipt = core.runReceipt({
    sent: 1,
    theme: true,
    themeColors: 2,
    channel: '#general',
    version: '1.68.0',
  });
  assert.equal(receipt.theme, true);
  assert.equal(receipt.themeColors, 2);
  assert.match(receipt.text, /Theme: 2 colors/);
  const one = core.runReceipt({ sent: 1, themeColors: 1, version: '1.68.0' });
  assert.match(one.text, /Theme: 1 color/);
});

// --- API: shared client theme ---------------------------------------------

test('cleanSharedTheme returns null or a clean theme and rejects bad values', () => {
  assert.equal(api.cleanSharedTheme(null), null);
  assert.deepEqual(api.cleanSharedTheme({ colors: ['#5865F2', '7258f2', '#abc'], gradient_angle: 0, base_mix: 58, base_theme: 1 }), {
    colors: ['5865F2', '7258F2', 'AABBCC'],
    gradient_angle: 0,
    base_mix: 58,
    base_theme: 1,
  });
  assert.throws(() => api.cleanSharedTheme({ colors: [], gradient_angle: 0, base_mix: 58 }), { message: 'Add at least one theme color.' });
  assert.throws(() => api.cleanSharedTheme({ colors: ['#5865F2', '#7258F2', '#9858F2', '#BE58F2', '#E558F2', '#123456'], gradient_angle: 0, base_mix: 58 }), { message: 'Use up to 5 theme colors.' });
  assert.throws(() => api.cleanSharedTheme({ colors: ['nope'], gradient_angle: 0, base_mix: 58 }), { message: 'Theme color 1 must be a hex color.' });
  assert.throws(() => api.cleanSharedTheme({ colors: ['#5865F2'], gradient_angle: 361, base_mix: 58 }), { message: 'Theme angle must be 0 to 360.' });
  assert.throws(() => api.cleanSharedTheme({ colors: ['#5865F2'], gradient_angle: 0, base_mix: 101 }), { message: 'Theme base mix must be 0 to 100.' });
  assert.throws(() => api.cleanSharedTheme({ colors: ['#5865F2'], gradient_angle: 0, base_mix: 58, base_theme: 5 }), { message: 'Theme base must be dark, light, darker or midnight.' });
});

test('buildBody and buildRequest carry shared_client_theme', () => {
  const theme = { colors: ['5865F2', '7258F2'], gradient_angle: 90, base_mix: 58, base_theme: 1 };
  const body = api.buildBody('hello', { theme }, CHANNEL);
  assert.deepEqual(body.shared_client_theme, theme);
  const request = api.buildRequest(CHANNEL, TOKEN, 'hello', { theme });
  assert.deepEqual(JSON.parse(request.options.body).shared_client_theme, theme);
  const plain = api.buildBody('hello', {}, CHANNEL);
  assert.equal('shared_client_theme' in plain, false);
});

test('sendWebhook blocks themes', async () => {
  const blocked = await api.sendWebhook({
    webhookUrl: WEBHOOK,
    content: 'hello',
    theme: { colors: ['5865F2'], gradient_angle: 0, base_mix: 58, base_theme: 1 },
    fetchImpl: async () => { throw new Error('no request expected'); },
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.error, 'Themes need token mode.');
});

test('createForumThread blocks themes', async () => {
  const blocked = await api.createForumThread({
    channelId: CHANNEL,
    token: TOKEN,
    name: 'News',
    content: 'hello forum',
    theme: { colors: ['5865F2'], gradient_angle: 0, base_mix: 58, base_theme: 1 },
    fetchImpl: async () => { throw new Error('no request expected'); },
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.error, 'Themes are not supported in forum starters.');
});

// --- API: message forward --------------------------------------------------

test('forwardBody builds a forward reference', () => {
  assert.deepEqual(api.forwardBody(MESSAGE, FROM), {
    message_reference: { type: 1, message_id: MESSAGE, channel_id: FROM },
  });
  assert.throws(() => api.forwardBody('abc', FROM), { message: 'Forward message ID must be 15 to 22 digits.' });
  assert.throws(() => api.forwardBody(MESSAGE, 'abc'), { message: 'From channel ID must be 15 to 22 digits.' });
});

test('forwardMessage sends only a message reference', async () => {
  let seen = null;
  const result = await api.forwardMessage({
    channelId: CHANNEL,
    token: TOKEN,
    messageId: MESSAGE,
    fromChannelId: FROM,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ id: '555555555555555555' }) };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.id, '555555555555555555');
  assert.equal(seen.url, 'https://discord.com/api/v9/channels/' + CHANNEL + '/messages');
  assert.equal(seen.options.method, 'POST');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(seen.options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(seen.options.body), {
    message_reference: { type: 1, message_id: MESSAGE, channel_id: FROM },
  });
});

test('forwardMessage uses the target channel when no from channel is set', async () => {
  let body = null;
  const result = await api.forwardMessage({
    channelId: CHANNEL,
    token: TOKEN,
    messageId: MESSAGE,
    fetchImpl: async (url, options) => {
      body = JSON.parse(options.body);
      return { status: 200, headers: {}, json: async () => ({ id: '555555555555555555' }) };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(body.message_reference.channel_id, CHANNEL);
});

test('forwardMessage rejects bad input and reports Discord errors', async () => {
  const noChannel = await api.forwardMessage({ channelId: 'abc', token: TOKEN, messageId: MESSAGE });
  assert.equal(noChannel.error, 'Channel ID is not valid.');
  const noToken = await api.forwardMessage({ channelId: CHANNEL, token: '', messageId: MESSAGE });
  assert.equal(noToken.error, 'Add a token.');
  const noMessage = await api.forwardMessage({ channelId: CHANNEL, token: TOKEN, messageId: 'abc' });
  assert.equal(noMessage.error, 'Forward message ID must be 15 to 22 digits.');
  const noFrom = await api.forwardMessage({ channelId: CHANNEL, token: TOKEN, messageId: MESSAGE, fromChannelId: 'abc' });
  assert.equal(noFrom.error, 'From channel ID must be 15 to 22 digits.');
  const denied = await api.forwardMessage({
    channelId: CHANNEL,
    token: TOKEN,
    messageId: MESSAGE,
    fetchImpl: async () => ({ status: 403, headers: {}, json: async () => ({ code: 50013, message: 'Missing Permissions' }) }),
  });
  assert.equal(denied.ok, false);
  assert.equal(denied.error, 'Missing permission in that channel.');
});

// --- API: forum tags for the webhook picker --------------------------------

test('channelInfo returns the forum tag list', async () => {
  const info = await api.channelInfo({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({
      status: 200,
      headers: {},
      json: async () => ({
        id: CHANNEL,
        name: 'news',
        type: 15,
        guild_id: GUILD,
        available_tags: [
          { id: '111111111111111111', name: 'News' },
          { id: '222222222222222222', name: 'Guide' },
        ],
      }),
    }),
  });
  assert.equal(info.ok, true);
  assert.equal(info.type, 15);
  assert.deepEqual(info.availableTags, [
    { id: '111111111111111111', name: 'News' },
    { id: '222222222222222222', name: 'Guide' },
  ]);
});

// --- Panel wiring ----------------------------------------------------------

test('the shell ships the theme fold, forward box and tag picker', () => {
  for (const pin of [
    'id="themeBox"',
    'id="themeHint"',
    'id="themeColors"',
    'id="themeAngle"',
    'id="themeMix"',
    'id="themeBase"',
    'id="themePreview"',
    'data-act="clearTheme"',
    'id="forwardBox"',
    'id="forwardHint"',
    'id="forwardMessage"',
    'id="forwardChannel"',
    'data-act="forwardMessage"',
    'data-act="loadWebhookTags"',
    'id="webhookTagChips"',
    'id="webhookTagNote"',
    '.theme-preview',
    '.tag-chip',
    '.forward-box',
  ]) {
    assert.ok(shell.includes(pin), pin + ' is in the shell');
  }
});

test('the panel wires the theme into form, preflight, start and send', () => {
  for (const pin of [
    'function paintTheme()',
    "refs.themeHint.textContent = 'optional · share a client theme';",
    "refs.themeHint.textContent = 'theme on · ' + check.count + (check.count === 1 ? ' color' : ' colors')",
    "preview.style.background = 'linear-gradient(' + theme.gradient_angle + 'deg, ' + theme.colors.map((color) => '#' + color).join(', ') + ')';",
    "themeColors: field('themeColors') ? field('themeColors').value : config.themeColors,",
    "themeAngle: field('themeAngle') ? field('themeAngle').value : config.themeAngle,",
    "themeMix: field('themeMix') ? field('themeMix').value : config.themeMix,",
    "themeBase: field('themeBase') ? field('themeBase').value : config.themeBase,",
    "if (field('themeColors')) field('themeColors').value = config.themeColors || '';",
    "if (refs.themeBox) refs.themeBox.open = Boolean(config.themeColors);",
    "const themeCheck = C.sharedThemeFromConfig ? C.sharedThemeFromConfig(config) : { active: false, valid: true, theme: null, error: '', colors: [], count: 0 };",
    "const themeKey = themeCheck.active ? (themeCheck.valid ? 'theme:' + themeCheck.count + ':' + themeCheck.theme.gradient_angle + ':' + themeCheck.theme.base_mix + ':' + themeCheck.theme.base_theme : 'themebad:' + themeCheck.error) : '';",
    'theme: themeCheck.theme,',
    "themeError: themeCheck.active && !themeCheck.valid ? themeCheck.error : '',",
    "const themeCheck = C.sharedThemeFromConfig ? C.sharedThemeFromConfig(frozen) : { active: false, valid: true, theme: null, error: '', colors: [], count: 0 };",
    "setNotice('Themes need token mode.', 'bad');",
    'theme: themeCheck.theme,',
    'themeColors: themeCheck.count,',
    'const runTheme = runMeta && runMeta.theme ? runMeta.theme : null;',
    'theme: runTheme,',
    'theme: Boolean(meta.theme),',
    'themeColors: meta.themeColors || 0,',
    "(receipt.theme ? ' · theme' : '')",
    "setNotice(themeCheck.valid ? 'Themes are not supported in forum starters.' : themeCheck.error, 'bad');",
    'function clearTheme()',
    "setNotice('Theme cleared.');",
  ]) {
    assert.ok(ui.includes(pin), pin + ' is in ui.js');
  }
  assert.ok(boot.includes('theme: api.theme || null,'));
});

test('the panel wires the forward tool and webhook tag picker', () => {
  for (const pin of [
    'function paintForwardHint()',
    "text = 'message ID must be 15 to 22 digits';",
    "text = 'from channel ID must be 15 to 22 digits';",
    "text = 'forwards message ' + messageRaw + (channelRaw ? ' from channel ' + channelRaw : ' from the target channel');",
    'async function forwardMessage()',
    "setNotice('Forward message ID must be 15 to 22 digits.', 'bad');",
    "setNotice('From channel ID must be 15 to 22 digits.', 'bad');",
    "setNotice('Add a channel ID first.', 'bad');",
    "setNotice('Forwarded message ' + messageRaw + '.');",
    "logEntry('ok', label + ' · forwarded message ' + messageRaw + (result.id ? ' · ' + result.id : ''));",
    'function paintWebhookTags()',
    'let webhookTagList = [];',
    'function toggleWebhookTag(id)',
    'async function loadWebhookTags()',
    "setNotice('Add a token in token mode to load tags.', 'bad');",
    "setNotice('This webhook is not in a forum or media channel.', 'bad');",
    "setNotice('This forum has no tags.', 'bad');",
    "setNotice('Loaded ' + tags.length + (tags.length === 1 ? ' tag.' : ' tags.'));",
    "if (input.id === 'forwardMessage' || input.id === 'forwardChannel') {",
    "if (input.id === 'apiWebhook') {",
    'webhookTagList = [];',
    "if (loadTagsButton) loadTagsButton.addEventListener('click', loadWebhookTags);",
    "if (forwardButton) forwardButton.addEventListener('click', forwardMessage);",
    "if (field('themeBase')) field('themeBase').addEventListener('change', commitForm);",
    "if (clearThemeButton) clearThemeButton.addEventListener('click', clearTheme);",
    "webhookTagChips: $('#webhookTagChips'),",
    "webhookTagNote: $('#webhookTagNote'),",
    "themeBox: $('#themeBox'),",
    "themeHint: $('#themeHint'),",
    "themePreview: $('#themePreview'),",
    "forwardBox: $('#forwardBox'),",
    "forwardHint: $('#forwardHint'),",
  ]) {
    assert.ok(ui.includes(pin), pin + ' is in ui.js');
  }
});

// --- Docs, package and built bundle --------------------------------------

test('docs, package and built bundle agree on 1.68.0', () => {
  assert.equal(pkg.version, '1.68.0');
  assert.match(built, /\/\/ @version\s+1.68.0\b/);
  assert.ok(ui.includes("const VERSION = '1.68.0';"));
  assert.match(meta, /\/\/ @version\s+1.68.0\b/);
  assert.match(changelog, /^## 1\.68\.0 /m);
  assert.match(readme, /1\.68\.0/);
  assert.ok(verify.includes('## 74. Shared client theme, message forward and webhook tag picker (1.62.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND120.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.62.0.md')));
  assert.equal(pkg.scripts['test:round120'], 'node tools/round120-check.js');
});

test('the built bundle carries themes, forwards and the tag picker', () => {
  for (const pin of [
    'shared_client_theme',
    'sharedThemeFromConfig',
    'cleanSharedTheme',
    'themeColors',
    'themeAngle',
    'themeMix',
    'themeBase',
    'Themes need token mode.',
    'Themes are not supported in forum starters.',
    'Use up to 5 theme colors.',
    ' must be a hex color.',
    'Theme angle must be 0 to 360.',
    'Theme base mix must be 0 to 100.',
    'forwardBody',
    'forwardMessage',
    'Forward message ID must be 15 to 22 digits.',
    'From channel ID must be 15 to 22 digits.',
    'message_reference',
    'loadWebhookTags',
    'webhookTagChips',
    'Add a token in token mode to load tags.',
    'This webhook is not in a forum or media channel.',
    'id="themeBox"',
    'id="forwardBox"',
    'data-act="loadWebhookTags"',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
