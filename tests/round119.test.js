'use strict';

// Round 119: attachment spoiler switch, sticker IDs and the markdown
// formatting toolbar.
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
const STICKER1 = '123456789012345678';
const STICKER2 = '223456789012345678';

function file(name, text, type) {
  return new File([text == null ? 'x' : text], name || 'note.txt', { type: type || 'text/plain' });
}

// --- Core: sticker IDs -----------------------------------------------------

test('normalizeConfig keeps sticker IDs', () => {
  assert.equal(core.normalizeConfig({}).stickerIds, '');
  assert.equal(core.normalizeConfig({ stickerIds: '  ' + STICKER1 + ', ' + STICKER2 + '  ' }).stickerIds, STICKER1 + ', ' + STICKER2);
});

test('parseStickerIds splits comma and space lists', () => {
  assert.deepEqual(core.parseStickerIds(STICKER1 + ',' + STICKER2), [STICKER1, STICKER2]);
  assert.deepEqual(core.parseStickerIds(STICKER1 + ' ' + STICKER2), [STICKER1, STICKER2]);
  assert.deepEqual(core.parseStickerIds(''), []);
  assert.deepEqual(core.parseStickerIds([STICKER1, ' ', STICKER2]), [STICKER1, STICKER2]);
});

test('stickerIdsFromConfig is inactive when empty', () => {
  assert.deepEqual(core.stickerIdsFromConfig({}), { active: false, valid: true, ids: [], error: '', count: 0 });
  assert.deepEqual(core.stickerIdsFromConfig({ stickerIds: ' , ' }), { active: false, valid: true, ids: [], error: '', count: 0 });
});

test('stickerIdsFromConfig builds clean IDs', () => {
  const out = core.stickerIdsFromConfig({ stickerIds: STICKER1 + ', ' + STICKER2 });
  assert.equal(out.active, true);
  assert.equal(out.valid, true);
  assert.equal(out.count, 2);
  assert.deepEqual(out.ids, [STICKER1, STICKER2]);
});

test('stickerIdsFromConfig rejects bad lists', () => {
  const cases = [
    [[STICKER1, STICKER2, '323456789012345678', '423456789012345678'].join(','), 'Use up to 3 sticker IDs.'],
    ['12345', 'Sticker IDs must be 15 to 22 digits.'],
    [STICKER1 + ', abc', 'Sticker IDs must be 15 to 22 digits.'],
  ];
  for (const [stickerIds, error] of cases) {
    const out = core.stickerIdsFromConfig({ stickerIds });
    assert.equal(out.active, true, stickerIds);
    assert.equal(out.valid, false, stickerIds);
    assert.equal(out.error, error, stickerIds);
  }
});

test('preflight notes spoilers and stickers', () => {
  const report = core.preflight({ messages: ['hi'], dryRun: false }, {
    attachments: 2,
    spoilers: 1,
    stickers: [STICKER1, STICKER2],
  });
  assert.equal(report.spoilers, 1);
  assert.equal(report.stickers, 2);
  assert.match(report.detail, /marks 1 file as spoiler/);
  assert.match(report.detail, /sends 2 stickers/);
});

test('preflight notes a sticker error', () => {
  const report = core.preflight({ messages: ['hi'], dryRun: false }, {
    stickers: [],
    stickersError: 'Sticker IDs must be 15 to 22 digits.',
  });
  assert.equal(report.stickers, 0);
  assert.equal(report.stickersError, 'Sticker IDs must be 15 to 22 digits.');
  assert.match(report.detail, /stickers: Sticker IDs must be 15 to 22 digits\./);
});

test('runReceipt adds the stickers line', () => {
  const receipt = core.runReceipt({
    sent: 1,
    failed: 0,
    startedAt: 1000,
    endedAt: 2000,
    outcome: 'done',
    dryRun: false,
    stickers: 2,
    channel: '#general',
    version: '1.79.0',
  });
  assert.equal(receipt.stickers, 2);
  assert.match(receipt.text, /Stickers: 2 stickers/);
});

// --- API: spoilers and stickers -------------------------------------------

test('uploadName adds the SPOILER_ prefix once', () => {
  assert.equal(api.uploadName(file('pic.png'), false), 'pic.png');
  assert.equal(api.uploadName(file('pic.png'), true), 'SPOILER_pic.png');
  assert.equal(api.uploadName(file('SPOILER_pic.png'), true), 'SPOILER_pic.png');
  assert.equal(api.uploadName(file('spoiler_pic.png'), true), 'spoiler_pic.png');
  assert.equal(api.uploadName({ name: '' }, true), 'SPOILER_file');
});

test('cleanStickerIds returns null or a clean list and rejects bad values', () => {
  assert.equal(api.cleanStickerIds(null), null);
  assert.equal(api.cleanStickerIds(''), null);
  assert.deepEqual(api.cleanStickerIds(STICKER1 + ',' + STICKER2), [STICKER1, STICKER2]);
  assert.deepEqual(api.cleanStickerIds([STICKER1, '', STICKER2]), [STICKER1, STICKER2]);
  assert.throws(() => api.cleanStickerIds([STICKER1, STICKER2, '323456789012345678', '423456789012345678']), { message: 'Use up to 3 sticker IDs.' });
  assert.throws(() => api.cleanStickerIds('abc'), { message: 'Sticker IDs must be 15 to 22 digits.' });
});

test('buildBody and buildRequest carry sticker_ids', () => {
  const body = api.buildBody('hello', { stickerIds: [STICKER1, STICKER2] }, CHANNEL);
  assert.deepEqual(body.sticker_ids, [STICKER1, STICKER2]);
  const request = api.buildRequest(CHANNEL, TOKEN, 'hello', { stickerIds: [STICKER1] });
  assert.deepEqual(JSON.parse(request.options.body).sticker_ids, [STICKER1]);
  const plain = api.buildBody('hello', {}, CHANNEL);
  assert.equal('sticker_ids' in plain, false);
});

test('buildUploadRequest prefixes spoiler files and keeps alt text', () => {
  const files = [file('pic.png', 'x', 'image/png'), file('note.txt', 'y')];
  const request = api.buildUploadRequest(CHANNEL, TOKEN, 'hi', {
    fileAlts: ['A small cat', ''],
    fileSpoilers: [true, false],
  }, files);
  const body = JSON.parse(request.options.body.get('payload_json'));
  assert.deepEqual(body.attachments, [
    { id: 0, filename: 'SPOILER_pic.png', description: 'A small cat', is_spoiler: true },
    { id: 1, filename: 'note.txt' },
  ]);
  assert.equal(request.options.body.get('files[0]').name, 'SPOILER_pic.png');
  assert.equal(request.options.body.get('files[1]').name, 'note.txt');
});

test('sendWebhook rejects stickers and prefixes spoiler files', async () => {
  const blocked = await api.sendWebhook({
    webhookUrl: WEBHOOK,
    content: 'hello',
    stickerIds: [STICKER1],
    fetchImpl: async () => { throw new Error('no request expected'); },
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.error, 'Stickers need token mode.');
  let seen = null;
  const sent = await api.sendWebhook({
    webhookUrl: WEBHOOK,
    content: 'hello',
    files: [file('pic.png', 'x', 'image/png')],
    fileAlts: ['A small cat'],
    fileSpoilers: [true],
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE }) };
    },
  });
  assert.equal(sent.ok, true);
  const body = JSON.parse(seen.options.body.get('payload_json'));
  assert.deepEqual(body.attachments, [{ id: 0, filename: 'SPOILER_pic.png', description: 'A small cat', is_spoiler: true }]);
  assert.equal(seen.options.body.get('files[0]').name, 'SPOILER_pic.png');
});

test('createForumThread carries sticker_ids and spoiler filenames', async () => {
  let body = null;
  const result = await api.createForumThread({
    channelId: CHANNEL,
    token: TOKEN,
    name: 'News',
    content: 'hello forum',
    stickerIds: [STICKER1],
    files: [file('pic.png', 'x', 'image/png')],
    fileSpoilers: [true],
    fetchImpl: async (url, options) => {
      body = JSON.parse(options.body.get('payload_json'));
      return { status: 200, headers: {}, json: async () => ({ id: THREAD, name: 'News', type: 11, guild_id: GUILD, parent_id: CHANNEL, message: { id: MESSAGE } }) };
    },
  });
  assert.equal(result.ok, true);
  assert.deepEqual(body.message.sticker_ids, [STICKER1]);
  assert.deepEqual(body.message.attachments, [{ id: 0, filename: 'SPOILER_pic.png', is_spoiler: true }]);
  assert.equal(body.message.content, 'hello forum');
});

// --- Panel wiring ----------------------------------------------------------

test('the shell ships the format toolbar, spoiler switch and sticker field', () => {
  for (const kind of ['bold', 'italic', 'code', 'spoiler', 'quote', 'link']) {
    assert.ok(shell.includes('data-format="' + kind + '"'), kind);
  }
  assert.ok(shell.includes('class="format-row"'));
  assert.ok(shell.includes('id="stickerIds"'));
  assert.ok(shell.includes('STICKERS'));
  assert.ok(shell.includes('.attach-spoiler'));
  assert.ok(shell.includes('.format-row'));
});

test('the panel wires the markdown formatting helpers', () => {
  assert.ok(ui.includes('function applyFormat(kind)'));
  assert.ok(ui.includes("const marker = kind === 'bold' ? '**' : kind === 'italic' ? '*' : kind === 'code' ? '`' : kind === 'spoiler' ? '||' : '';"));
  assert.ok(ui.includes("for (const formatButton of shell.querySelectorAll('.format-row [data-format]')) {"));
  assert.ok(ui.includes("formatButton.addEventListener('click', () => applyFormat(formatButton.dataset.format));"));
  assert.ok(ui.includes("if (type === 'keydown' && input.id === 'messages' && (event.ctrlKey || event.metaKey) && !event.altKey) {"));
  assert.ok(ui.includes("applyFormat(key === 'b' ? 'bold' : 'italic');"));
  assert.ok(ui.includes("area.dispatchEvent(new Event('input', { bubbles: true }));"));
});

test('the panel wires spoilers and stickers into form, preflight, start and send', () => {
  assert.ok(ui.includes('let attachmentSpoilers = [];'));
  assert.ok(ui.includes("spoilerLabel.className = 'attach-spoiler';"));
  assert.ok(ui.includes("spoiler.dataset.attachSpoiler = String(index);"));
  assert.ok(ui.includes("attachmentSpoilers = attachmentSpoilers.concat(incoming.map(() => false));"));
  assert.ok(ui.includes("attachmentSpoilers = attachmentSpoilers.filter((_, at) => at !== index);"));
  assert.ok(ui.includes("attachmentSpoilers = [];"));
  assert.ok(ui.includes("const spoilerCount = attachmentSpoilers.filter(Boolean).length;"));
  assert.ok(ui.includes("stickerIds: field('stickerIds') ? field('stickerIds').value : config.stickerIds,"));
  assert.ok(ui.includes("if (field('stickerIds')) field('stickerIds').value = config.stickerIds || '';"));
  assert.ok(ui.includes("const stickerCheck = C.stickerIdsFromConfig ? C.stickerIdsFromConfig(config) : { active: false, valid: true, ids: [], error: '', count: 0 };"));
  assert.ok(ui.includes("const stickerKey = stickerCheck.active ? (stickerCheck.valid ? 'stickers:' + stickerCheck.count : 'stickersbad:' + stickerCheck.error) : '';"));
  assert.ok(ui.includes("const spoilers = attachmentSpoilers.filter(Boolean).length;"));
  assert.ok(ui.includes("stickers: stickerCheck.ids,"));
  assert.ok(ui.includes("stickersError: stickerCheck.active && !stickerCheck.valid ? stickerCheck.error : '',"));
  assert.ok(ui.includes("if (webhook && stickerCheck.active) {"));
  assert.ok(ui.includes("setNotice('Stickers need token mode.', 'bad');"));
  assert.ok(ui.includes("fileSpoilers: attachmentSpoilers.slice(),"));
  assert.ok(ui.includes("stickers: stickerCheck.ids,"));
  assert.ok(ui.includes("const runStickers = runMeta && Array.isArray(runMeta.stickers) ? runMeta.stickers : [];"));
  assert.ok(ui.includes("const runFileSpoilers = runMeta && Array.isArray(runMeta.fileSpoilers) ? runMeta.fileSpoilers : [];"));
  assert.ok(ui.includes("stickerIds: runStickers.slice(),"));
  assert.ok(ui.includes("fileSpoilers: runFileSpoilers.slice(),"));
  assert.ok(ui.includes("stickers: meta.stickers ? meta.stickers.length : 0,"));
  assert.ok(ui.includes("stickerIds: stickerCheck.ids,"));
  assert.ok(ui.includes("fileSpoilers: attachmentSpoilers.slice(),"));
  assert.ok(boot.includes("stickerIds: Array.isArray(api.stickerIds) ? api.stickerIds : [],"));
  assert.ok(boot.includes("fileSpoilers: Array.isArray(api.fileSpoilers) ? api.fileSpoilers : [],"));
});

// --- Docs, package and built bundle --------------------------------------

test('docs, package and built bundle agree on 1.79.0', () => {
  assert.equal(pkg.version, '1.79.0');
  assert.match(built, /\/\/ @version\s+1.79.0\b/);
  assert.ok(ui.includes("const VERSION = '1.79.0';"));
  assert.match(meta, /\/\/ @version\s+1.79.0\b/);
  assert.match(changelog, /^## 1\.79\.0 /m);
  assert.match(readme, /1\.79\.0/);
  assert.ok(verify.includes('## 73. Attachment spoilers, sticker IDs and format bar (1.61.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND119.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.61.0.md')));
  assert.equal(pkg.scripts['test:round119'], 'node tools/round119-check.js');
});

test('the built bundle carries spoilers, stickers and the format bar', () => {
  for (const pin of [
    'stickerIds',
    'sticker_ids',
    'stickerIdsFromConfig',
    'cleanStickerIds',
    'uploadName',
    'SPOILER_',
    'fileSpoilers',
    'attach-spoiler',
    'applyFormat',
    'data-format="bold"',
    'data-format="link"',
    'id="stickerIds"',
    'Stickers need token mode.',
    'Use up to 3 sticker IDs.',
    'Sticker IDs must be 15 to 22 digits.',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
