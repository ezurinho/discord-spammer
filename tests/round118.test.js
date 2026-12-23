'use strict';

// Round 118: attachment alt text and link buttons. Each file can carry a
// short alt text, and the message can carry up to 5 link buttons.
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
const GUILD = '111111111111111111';
const THREAD = '333333333333333333';
const MESSAGE = '987654321098765432';
const TOKEN = 'test-token.payload.signature';
const WEBHOOK_ID = '123456789012345678';
const WEBHOOK_TOKEN = 'fake-token';
const WEBHOOK = 'https://discord.com/api/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN;
const BUTTONS = [
  { label: 'Open site', url: 'https://example.com' },
  { label: 'News', url: 'https://example.com/news' },
];

function file(name, text, type) {
  return new File([text == null ? 'x' : text], name || 'note.txt', { type: type || 'text/plain' });
}

// --- Core: link buttons ----------------------------------------------------

test('normalizeConfig keeps link buttons and drops empty rows', () => {
  assert.deepEqual(core.normalizeConfig({}).linkButtons, []);
  const cfg = core.normalizeConfig({
    linkButtons: [
      { label: ' Open site ', url: ' https://example.com ' },
      { label: '', url: '' },
      { label: 'News', url: 'https://example.com/news' },
    ],
  });
  assert.deepEqual(cfg.linkButtons, BUTTONS);
});

test('normalizeLinkButtons caps the list and keeps one char past each limit', () => {
  const many = Array.from({ length: 8 }, (_, i) => ({ label: 'b' + i, url: 'https://example.com/' + i }));
  assert.equal(core.normalizeLinkButtons(many).length, 6);
  const long = core.normalizeLinkButtons([{ label: 'a'.repeat(100), url: 'https://example.com/' + 'b'.repeat(600) }]);
  assert.equal(long[0].label.length, 81);
  assert.equal(long[0].url.length, 513);
});

test('linkButtonsFromConfig is inactive when there are no buttons', () => {
  assert.deepEqual(core.linkButtonsFromConfig({}), { active: false, valid: true, buttons: [], error: '', count: 0 });
  assert.deepEqual(core.linkButtonsFromConfig({ linkButtons: [{ label: '', url: '' }] }), { active: false, valid: true, buttons: [], error: '', count: 0 });
});

test('linkButtonsFromConfig builds clean buttons', () => {
  const out = core.linkButtonsFromConfig({ linkButtons: BUTTONS });
  assert.equal(out.active, true);
  assert.equal(out.valid, true);
  assert.equal(out.count, 2);
  assert.deepEqual(out.buttons, BUTTONS);
});

test('linkButtonsFromConfig rejects bad rows', () => {
  const cases = [
    [Array.from({ length: 6 }, (_, i) => ({ label: 'b' + i, url: 'https://example.com/' + i })), 'Use up to 5 buttons.'],
    [[{ label: '', url: 'https://example.com' }], 'Button 1 needs a label.'],
    [[{ label: 'Open', url: '' }], 'Button 1 needs a URL.'],
    [[{ label: 'a'.repeat(81), url: 'https://example.com' }], 'Button 1 label is over 80 characters.'],
    [[{ label: 'Open', url: 'https://example.com/' + 'b'.repeat(500) }], 'Button 1 URL is over 512 characters.'],
    [[{ label: 'Open', url: 'ftp://example.com' }], 'Button 1 URL must start with http:// or https://.'],
    [[{ label: 'Open', url: 'https://example.com' }, { label: 'Bad', url: 'not a url' }], 'Button 2 URL must start with http:// or https://.'],
  ];
  for (const [linkButtons, error] of cases) {
    const out = core.linkButtonsFromConfig({ linkButtons });
    assert.equal(out.active, true, JSON.stringify(linkButtons));
    assert.equal(out.valid, false, JSON.stringify(linkButtons));
    assert.equal(out.error, error, JSON.stringify(linkButtons));
  }
});

test('preflight notes alt texts and link buttons', () => {
  const report = core.preflight({ messages: ['hi'], dryRun: false }, {
    attachments: 2,
    alts: 1,
    buttons: BUTTONS,
  });
  assert.equal(report.alts, 1);
  assert.equal(report.buttons, 2);
  assert.match(report.detail, /sends 2 attachments/);
  assert.match(report.detail, /1 alt text/);
  assert.match(report.detail, /adds 2 link buttons/);
});

test('preflight notes a button error', () => {
  const report = core.preflight({ messages: ['hi'], dryRun: false }, {
    buttons: [],
    buttonsError: 'Button 1 needs a URL.',
  });
  assert.equal(report.buttons, 0);
  assert.equal(report.buttonsError, 'Button 1 needs a URL.');
  assert.match(report.detail, /buttons: Button 1 needs a URL\./);
});

test('runReceipt adds the buttons line', () => {
  const receipt = core.runReceipt({
    sent: 1,
    failed: 0,
    startedAt: 1000,
    endedAt: 2000,
    outcome: 'done',
    dryRun: false,
    buttons: 2,
    channel: '#general',
    version: '1.75.0',
  });
  assert.equal(receipt.buttons, 2);
  assert.match(receipt.text, /Buttons: 2 link buttons/);
});

// --- API: alt text and components -----------------------------------------

test('checkFileAlts accepts short text and rejects over 1024 chars', () => {
  const files = [file('pic.png', 'x', 'image/png')];
  assert.deepEqual(api.checkFileAlts(files, ['A small cat']), { ok: true, error: '' });
  assert.deepEqual(api.checkFileAlts(files, ['']), { ok: true, error: '' });
  const bad = api.checkFileAlts(files, ['a'.repeat(1025)]);
  assert.equal(bad.ok, false);
  assert.equal(bad.error, 'Alt text for pic.png is over 1024 characters.');
});

test('buildUploadRequest adds attachments metadata when alt text is set', () => {
  const files = [file('pic.png', 'x', 'image/png'), file('note.txt', 'y')];
  const request = api.buildUploadRequest(CHANNEL, TOKEN, 'hi', { fileAlts: ['A small cat', ''] }, files);
  const body = JSON.parse(request.options.body.get('payload_json'));
  assert.deepEqual(body.attachments, [
    { id: 0, filename: 'pic.png', description: 'A small cat' },
    { id: 1, filename: 'note.txt' },
  ]);
  assert.equal(request.options.body.get('files[0]').name, 'pic.png');
  assert.equal(request.options.body.get('files[1]').name, 'note.txt');
});

test('buildUploadRequest leaves attachments out when no alt text is set', () => {
  const files = [file('pic.png', 'x', 'image/png')];
  const request = api.buildUploadRequest(CHANNEL, TOKEN, 'hi', {}, files);
  const body = JSON.parse(request.options.body.get('payload_json'));
  assert.equal('attachments' in body, false);
});

test('buildUploadRequest rejects over-long alt text', () => {
  const files = [file('pic.png', 'x', 'image/png')];
  assert.throws(
    () => api.buildUploadRequest(CHANNEL, TOKEN, 'hi', { fileAlts: ['a'.repeat(1025)] }, files),
    /Alt text for pic\.png is over 1024 characters\./
  );
});

test('cleanComponents builds one action row of link buttons', () => {
  assert.deepEqual(api.cleanComponents(BUTTONS), [{
    type: 1,
    components: [
      { type: 2, style: 5, label: 'Open site', url: 'https://example.com' },
      { type: 2, style: 5, label: 'News', url: 'https://example.com/news' },
    ],
  }]);
  assert.equal(api.cleanComponents([]), null);
  assert.equal(api.cleanComponents([{ label: '', url: '' }]), null);
});

test('cleanComponents rejects bad rows', () => {
  const cases = [
    ['nope', 'Components are not valid.'],
    [Array.from({ length: 6 }, (_, i) => ({ label: 'b' + i, url: 'https://example.com/' + i })), 'Use up to 5 buttons.'],
    [[{ label: '', url: 'https://example.com' }], 'Button 1 needs a label.'],
    [[{ label: 'Open', url: '' }], 'Button 1 needs a URL.'],
    [[{ label: 'a'.repeat(81), url: 'https://example.com' }], 'Button 1 label is over 80 characters.'],
    [[{ label: 'Open', url: 'https://example.com/' + 'b'.repeat(500) }], 'Button 1 URL is over 512 characters.'],
    [[{ label: 'Open', url: 'ftp://example.com' }], 'Button 1 URL must start with http:// or https://.'],
  ];
  for (const [input, error] of cases) {
    assert.throws(() => api.cleanComponents(input), { message: error }, JSON.stringify(input));
  }
});

test('buildBody and buildRequest carry components', () => {
  const body = api.buildBody('hello', { components: BUTTONS }, CHANNEL);
  assert.equal(body.components.length, 1);
  assert.equal(body.components[0].components[0].style, 5);
  const request = api.buildRequest(CHANNEL, TOKEN, 'hello', { components: BUTTONS });
  assert.deepEqual(JSON.parse(request.options.body).components, body.components);
  const plain = api.buildBody('hello', {}, CHANNEL);
  assert.equal('components' in plain, false);
});

test('sendWebhook adds with_components and carries components and alt text', async () => {
  let seen = null;
  const result = await api.sendWebhook({
    webhookUrl: WEBHOOK,
    content: 'hello',
    components: BUTTONS,
    files: [file('pic.png', 'x', 'image/png')],
    fileAlts: ['A small cat'],
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE }) };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, 'https://discord.com/api/v9/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN + '?wait=true&with_components=true');
  const body = JSON.parse(seen.options.body.get('payload_json'));
  assert.equal(body.components[0].components[0].label, 'Open site');
  assert.deepEqual(body.attachments, [{ id: 0, filename: 'pic.png', description: 'A small cat' }]);
});

test('webhookExecuteUrl adds with_components only when asked', () => {
  assert.equal(api.webhookExecuteUrl(WEBHOOK), 'https://discord.com/api/v9/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN + '?wait=true');
  assert.equal(api.webhookExecuteUrl(WEBHOOK, { withComponents: true }), 'https://discord.com/api/v9/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN + '?wait=true&with_components=true');
  assert.equal(api.webhookExecuteUrl(WEBHOOK, { threadId: MESSAGE, withComponents: true }), 'https://discord.com/api/v9/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN + '?wait=true&thread_id=' + MESSAGE + '&with_components=true');
});

test('createForumThread carries components and attachments metadata', async () => {
  let body = null;
  const result = await api.createForumThread({
    channelId: CHANNEL,
    token: TOKEN,
    name: 'News',
    content: 'hello forum',
    components: BUTTONS,
    files: [file('pic.png', 'x', 'image/png')],
    fileAlts: ['A small cat'],
    fetchImpl: async (url, options) => {
      body = JSON.parse(options.body.get('payload_json'));
      return { status: 200, headers: {}, json: async () => ({ id: THREAD, name: 'News', type: 11, guild_id: GUILD, parent_id: CHANNEL, message: { id: MESSAGE } }) };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(body.message.components[0].components[0].url, 'https://example.com');
  assert.deepEqual(body.message.attachments, [{ id: 0, filename: 'pic.png', description: 'A small cat' }]);
});

// --- Panel wiring ----------------------------------------------------------

test('the shell ships the buttons fold and alt input styles', () => {
  for (const id of ['buttonsBox', 'buttonsHint', 'buttonsCount', 'buttonsList', 'buttonsPreview']) {
    assert.ok(shell.includes('id="' + id + '"'), id);
  }
  assert.ok(shell.includes('data-act="addButton"'));
  assert.ok(shell.includes('data-act="clearButtons"'));
  assert.ok(shell.includes('.attach-alt'));
  assert.ok(shell.includes('.attach-main'));
  assert.ok(shell.includes('.buttons-preview'));
  assert.ok(shell.includes('.button-row'));
});

test('the panel reads, fills, paints and clears link buttons', () => {
  assert.ok(ui.includes('function paintLinkButtons(buttons)'));
  assert.ok(ui.includes('function readLinkButtons()'));
  assert.ok(ui.includes('function addLinkButton()'));
  assert.ok(ui.includes('function removeLinkButton(index)'));
  assert.ok(ui.includes('function clearLinkButtons()'));
  assert.ok(ui.includes('function paintLinkButtonsHint()'));
  assert.ok(ui.includes("linkButtons: readLinkButtons(),"));
  assert.ok(ui.includes("paintLinkButtons(config.linkButtons || []);"));
  assert.ok(ui.includes("if (refs.buttonsBox) refs.buttonsBox.open = Boolean(config.linkButtons && config.linkButtons.length);"));
  assert.ok(ui.includes("refs.buttonsHint.textContent = 'buttons on · ' + check.count + (check.count === 1 ? ' button' : ' buttons');"));
  assert.ok(ui.includes("refs.buttonsCount.textContent = rows.length + ' of 5 buttons'"));
  assert.ok(ui.includes("if (addButton) addButton.disabled = rows.length >= 5;"));
  assert.ok(ui.includes("if (addButtonButton) addButtonButton.addEventListener('click', addLinkButton);"));
  assert.ok(ui.includes("if (clearButtonsButton) clearButtonsButton.addEventListener('click', clearLinkButtons);"));
  assert.ok(ui.includes("buttonsBox: $('#buttonsBox'),"));
  assert.ok(ui.includes("buttonsHint: $('#buttonsHint'),"));
  assert.ok(ui.includes("buttonsCount: $('#buttonsCount'),"));
  assert.ok(ui.includes("buttonsList: $('#buttonsList'),"));
  assert.ok(ui.includes("buttonsPreview: $('#buttonsPreview'),"));
});

test('the panel wires alt text and buttons into preflight, start and send', () => {
  assert.ok(ui.includes('let attachmentAlts = [];'));
  assert.ok(ui.includes("alt.className = 'attach-alt';"));
  assert.ok(ui.includes("alt.dataset.attachAlt = String(index);"));
  assert.ok(ui.includes("attachmentAlts = attachmentAlts.concat(incoming.map(() => ''));"));
  assert.ok(ui.includes("attachmentAlts = attachmentAlts.filter((_, at) => at !== index);"));
  assert.ok(ui.includes("attachmentAlts = [];"));
  assert.ok(ui.includes("const altCheck = API.checkFileAlts ? API.checkFileAlts(attachmentFiles, attachmentAlts) : { ok: true, error: '' };"));
  assert.ok(ui.includes("const buttonsCheck = C.linkButtonsFromConfig ? C.linkButtonsFromConfig(frozen) : { active: false, valid: true, buttons: [], error: '', count: 0 };"));
  assert.ok(ui.includes("const buttonsKey = buttonsCheck.active ? (buttonsCheck.valid ? 'buttons:' + buttonsCheck.count : 'buttonsbad:' + buttonsCheck.error) : '';"));
  assert.ok(ui.includes("const alts = attachmentAlts.filter((text) => String(text == null ? '' : text).trim()).length;"));
  assert.ok(ui.includes("buttons: buttonsCheck.buttons,"));
  assert.ok(ui.includes("buttonsError: buttonsCheck.active && !buttonsCheck.valid ? buttonsCheck.error : '',"));
  assert.ok(ui.includes("fileAlts: attachmentAlts.slice(),"));
  assert.ok(ui.includes("buttons: buttonsCheck.buttons,"));
  assert.ok(ui.includes("const runButtons = runMeta && Array.isArray(runMeta.buttons) ? runMeta.buttons : [];"));
  assert.ok(ui.includes("const runFileAlts = runMeta && Array.isArray(runMeta.fileAlts) ? runMeta.fileAlts : [];"));
  assert.ok(ui.includes("components: runButtons.slice(),"));
  assert.ok(ui.includes("fileAlts: runFileAlts.slice(),"));
  assert.ok(ui.includes("buttons: meta.buttons ? meta.buttons.length : 0,"));
  assert.ok(ui.includes("components: buttonsCheck.buttons,"));
  assert.ok(ui.includes("fileAlts: attachmentAlts.slice(),"));
  assert.ok(boot.includes("components: Array.isArray(api.components) ? api.components : [],"));
  assert.ok(boot.includes("fileAlts: Array.isArray(api.fileAlts) ? api.fileAlts : [],"));
});

// --- Docs, package and built bundle --------------------------------------

test('docs, package and built bundle agree on 1.75.0', () => {
  assert.equal(pkg.version, '1.75.0');
  assert.match(built, /\/\/ @version\s+1.75.0\b/);
  assert.ok(ui.includes("const VERSION = '1.75.0';"));
  assert.match(meta, /\/\/ @version\s+1.75.0\b/);
  assert.match(changelog, /^## 1\.75\.0 /m);
  assert.match(readme, /1\.75\.0/);
  assert.ok(verify.includes('## 72. Attachment alt text and link buttons (1.60.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND118.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.60.0.md')));
  assert.equal(pkg.scripts['test:round118'], 'node tools/round118-check.js');
});

test('the built bundle carries alt text and link buttons', () => {
  for (const pin of [
    'linkButtons',
    'linkButtonsFromConfig',
    'normalizeLinkButtons',
    'checkFileAlts',
    'cleanComponents',
    'ATTACHMENT_ALT_MAX',
    'id="buttonsBox"',
    'id="buttonsList"',
    'id="buttonsPreview"',
    'data-act="addButton"',
    'data-act="clearButtons"',
    'attach-alt',
    "Button ' + n + ' needs a label.",
    "Button ' + n + ' needs a URL.",
    "Button ' + n + ' URL must start with http:// or https://.",
    'Use up to 5 buttons.',
    'Alt text for ',
    'with_components=true',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
