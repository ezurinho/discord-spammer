'use strict';

// Round 115: rich embeds. One embed card rides with each message in token
// mode and webhook mode. The card has a title, link, text, color, author,
// footer, image and thumbnail. The limits match the Discord embed limits.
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

const WEBHOOK_ID = '123456789012345678';
const WEBHOOK_TOKEN = 'fake-token';
const WEBHOOK = 'https://discord.com/api/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN;
const CHANNEL = '111111111111111111';
const TOKEN = 'aaa.bbb.ccc';
const MESSAGE = '987654321098765432';

// --- Core: color, config and embed builder ---------------------------------

test('parseEmbedColor reads hex colors and rejects bad ones', () => {
  assert.deepEqual(core.parseEmbedColor('#63d69b'), { ok: true, color: 0x63d69b, hex: '#63d69b' });
  assert.deepEqual(core.parseEmbedColor('63D69B'), { ok: true, color: 0x63d69b, hex: '#63d69b' });
  assert.deepEqual(core.parseEmbedColor('#fff'), { ok: true, color: 0xffffff, hex: '#ffffff' });
  assert.deepEqual(core.parseEmbedColor(''), { ok: true, color: null, hex: '' });
  assert.deepEqual(core.parseEmbedColor('   '), { ok: true, color: null, hex: '' });
  for (const bad of ['#12', '#12345', '#1234567', 'zzzzzz', 'green', '#gggggg']) {
    const out = core.parseEmbedColor(bad);
    assert.equal(out.ok, false, bad);
    assert.equal(out.error, 'Use a hex color like #63d69b.');
  }
});

test('normalizeConfig keeps the embed fields and defaults them to empty', () => {
  const base = core.normalizeConfig({});
  for (const key of ['embedTitle', 'embedUrl', 'embedDescription', 'embedColor', 'embedFooter', 'embedImage', 'embedThumbnail', 'embedAuthor']) {
    assert.equal(base[key], '', key);
  }
  const cfg = core.normalizeConfig({
    embedTitle: '  Hello  ',
    embedUrl: ' https://example.com ',
    embedDescription: 'Line one\r\nLine two  \r\n',
    embedColor: '#63d69b',
    embedFooter: '  foot  ',
    embedImage: 'https://example.com/a.png',
    embedThumbnail: 'https://example.com/t.png',
    embedAuthor: '  me  ',
  });
  assert.equal(cfg.embedTitle, 'Hello');
  assert.equal(cfg.embedUrl, 'https://example.com');
  assert.equal(cfg.embedDescription, 'Line one\nLine two');
  assert.equal(cfg.embedColor, '#63d69b');
  assert.equal(cfg.embedFooter, 'foot');
  assert.equal(cfg.embedImage, 'https://example.com/a.png');
  assert.equal(cfg.embedThumbnail, 'https://example.com/t.png');
  assert.equal(cfg.embedAuthor, 'me');
});

test('normalizeConfig keeps one char past each limit so the error still shows', () => {
  const cfg = core.normalizeConfig({
    embedTitle: 'a'.repeat(300),
    embedDescription: 'b'.repeat(5000),
    embedFooter: 'c'.repeat(3000),
    embedAuthor: 'd'.repeat(300),
  });
  assert.equal(cfg.embedTitle.length, 257);
  assert.equal(cfg.embedDescription.length, 4097);
  assert.equal(cfg.embedFooter.length, 2049);
  assert.equal(cfg.embedAuthor.length, 257);
  assert.equal(core.embedFromConfig(cfg).error, 'The embed title is over 256 characters.');
});

test('embedFromConfig returns no embed when every field is empty', () => {
  const out = core.embedFromConfig({});
  assert.equal(out.active, false);
  assert.equal(out.valid, true);
  assert.equal(out.embed, null);
  assert.equal(out.error, '');
  assert.equal(out.title, '');
  assert.equal(out.color, '');
});

test('embedFromConfig builds the full embed object', () => {
  const out = core.embedFromConfig({
    embedTitle: 'News',
    embedUrl: 'https://example.com/news',
    embedDescription: 'First line\nSecond line',
    embedColor: '#63d69b',
    embedFooter: 'footer text',
    embedImage: 'https://example.com/image.png',
    embedThumbnail: 'https://example.com/thumb.png',
    embedAuthor: 'ezur',
  });
  assert.equal(out.active, true);
  assert.equal(out.valid, true);
  assert.equal(out.error, '');
  assert.equal(out.title, 'News');
  assert.equal(out.color, '#63d69b');
  assert.deepEqual(out.embed, {
    title: 'News',
    url: 'https://example.com/news',
    description: 'First line\nSecond line',
    color: 0x63d69b,
    footer: { text: 'footer text' },
    image: { url: 'https://example.com/image.png' },
    thumbnail: { url: 'https://example.com/thumb.png' },
    author: { name: 'ezur' },
  });
});

test('embedFromConfig needs at least one visible part', () => {
  const out = core.embedFromConfig({ embedColor: '#63d69b' });
  assert.equal(out.active, true);
  assert.equal(out.valid, false);
  assert.equal(out.embed, null);
  assert.equal(out.error, 'Add an embed title, description, footer, author, image or field.');
});

test('embedFromConfig checks the Discord text limits', () => {
  const cases = [
    [{ embedTitle: 'a'.repeat(257) }, 'The embed title is over 256 characters.'],
    [{ embedDescription: 'a'.repeat(4097) }, 'The embed description is over 4096 characters.'],
    [{ embedFooter: 'a'.repeat(2049) }, 'The embed footer is over 2048 characters.'],
    [{ embedAuthor: 'a'.repeat(257) }, 'The embed author is over 256 characters.'],
    [{ embedTitle: 'a'.repeat(256), embedDescription: 'b'.repeat(4096), embedFooter: 'c'.repeat(1649) }, 'The embed text is over 6000 characters.'],
  ];
  for (const [input, error] of cases) {
    const out = core.embedFromConfig(input);
    assert.equal(out.active, true);
    assert.equal(out.valid, false);
    assert.equal(out.error, error);
  }
  assert.equal(core.embedFromConfig({ embedTitle: 'a'.repeat(256) }).valid, true);
  assert.equal(core.embedFromConfig({ embedDescription: 'a'.repeat(4096) }).valid, true);
  assert.equal(core.embedFromConfig({ embedFooter: 'a'.repeat(2048) }).valid, true);
  assert.equal(core.embedFromConfig({ embedAuthor: 'a'.repeat(256) }).valid, true);
});

test('embedFromConfig checks the link, media links and attached files', () => {
  assert.equal(core.embedFromConfig({ embedTitle: 'Hi', embedUrl: 'ftp://example.com' }).error, 'Embed URL must start with http:// or https://.');
  assert.equal(core.embedFromConfig({ embedTitle: 'Hi', embedImage: 'ftp://example.com/a.png' }).error, 'Embed image must start with http://, https:// or attachment://.');
  assert.equal(core.embedFromConfig({ embedTitle: 'Hi', embedThumbnail: 'ftp://example.com/a.png' }).error, 'Embed thumbnail must start with http://, https:// or attachment://.');
  assert.equal(core.embedFromConfig({ embedTitle: 'Hi', embedImage: 'attachment://' }).error, 'Embed image needs a file name after attachment://.');
  assert.equal(core.embedFromConfig({ embedTitle: 'Hi', embedImage: 'attachment://pic.png' }, { files: ['pic.png'] }).valid, true);
  assert.equal(core.embedFromConfig({ embedTitle: 'Hi', embedImage: 'attachment://pic.png' }, { files: ['other.png'] }).error, 'Embed image needs an attached file named pic.png.');
  assert.equal(core.embedFromConfig({ embedTitle: 'Hi', embedThumbnail: 'attachment://thumb.png' }, { files: ['thumb.png'] }).valid, true);
  assert.equal(core.embedFromConfig({ embedTitle: 'Hi', embedThumbnail: 'attachment://thumb.png' }, { files: [] }).error, 'Embed thumbnail needs an attached file named thumb.png.');
});

test('embedFromConfig reports a bad color', () => {
  const out = core.embedFromConfig({ embedTitle: 'Hi', embedColor: '#12345' });
  assert.equal(out.valid, false);
  assert.equal(out.error, 'Use a hex color like #63d69b.');
});

// --- Core: preflight and receipt -------------------------------------------

test('preflight names the embed or its error', () => {
  const base = { messages: ['hello'], dryRun: true };
  const ok = core.preflight({ ...base, embedTitle: 'News' }, { embed: { title: 'News' } });
  assert.equal(ok.embed, true);
  assert.equal(ok.embedTitle, 'News');
  assert.ok(ok.notes.includes('sends an embed'));
  const bad = core.preflight({ ...base, embedTitle: 'News' }, { embedError: 'The embed title is over 256 characters.' });
  assert.equal(bad.embed, false);
  assert.equal(bad.embedError, 'The embed title is over 256 characters.');
  assert.ok(bad.notes.includes('embed: The embed title is over 256 characters.'));
  const plain = core.preflight(base, {});
  assert.equal(plain.embed, false);
  assert.equal(plain.notes.includes('sends an embed'), false);
});

test('runReceipt adds the embed line and keeps the token out', () => {
  const receipt = core.runReceipt({
    sent: 1,
    failed: 0,
    startedAt: 1000,
    endedAt: 3000,
    dryRun: false,
    embed: true,
    embedTitle: 'News',
    channel: '#general',
    version: '1.77.0',
  });
  assert.equal(receipt.embed, true);
  assert.equal(receipt.embedTitle, 'News');
  assert.ok(receipt.text.includes('Embed: News'));
  assert.equal(receipt.text.includes('Token: not included'), true);
  const plain = core.runReceipt({ sent: 1, failed: 0, startedAt: 1000, endedAt: 3000 });
  assert.equal(plain.embed, false);
  assert.equal(plain.text.includes('Embed:'), false);
});

// --- API: cleanEmbed and request bodies ------------------------------------

test('cleanEmbed builds the embed and checks every limit', () => {
  assert.equal(api.cleanEmbed(null), null);
  assert.equal(api.cleanEmbed(undefined), null);
  assert.deepEqual(api.cleanEmbed({ title: ' Hi ', description: 'a\r\nb  \r\n', color: 0x63d69b }), {
    title: 'Hi',
    description: 'a\nb',
    color: 0x63d69b,
  });
  assert.deepEqual(api.cleanEmbed({ footer: { text: 'foot' }, author: { name: 'me' }, image: { url: 'https://example.com/a.png' }, thumbnail: { url: 'attachment://t.png' } }), {
    footer: { text: 'foot' },
    image: { url: 'https://example.com/a.png' },
    thumbnail: { url: 'attachment://t.png' },
    author: { name: 'me' },
  });
  assert.equal(api.EMBED_TITLE_MAX, 256);
  assert.equal(api.EMBED_DESCRIPTION_MAX, 4096);
  assert.equal(api.EMBED_FOOTER_MAX, 2048);
  assert.equal(api.EMBED_AUTHOR_MAX, 256);
  assert.equal(api.EMBED_TOTAL_MAX, 6000);
});

test('cleanEmbed rejects bad shapes, empty embeds and over-limit text', () => {
  const cases = [
    ['bad', 'Embed is not valid.'],
    [[], 'Embed is not valid.'],
    [{}, 'Add an embed title, description, footer, author, image or field.'],
    [{ color: 1 }, 'Add an embed title, description, footer, author, image or field.'],
    [{ title: 'a'.repeat(257) }, 'The embed title is over 256 characters.'],
    [{ description: 'a'.repeat(4097) }, 'The embed description is over 4096 characters.'],
    [{ footer: { text: 'a'.repeat(2049) } }, 'The embed footer is over 2048 characters.'],
    [{ author: { name: 'a'.repeat(257) } }, 'The embed author is over 256 characters.'],
    [{ title: 'a'.repeat(256), description: 'b'.repeat(4096), footer: { text: 'c'.repeat(1649) } }, 'The embed text is over 6000 characters.'],
    [{ title: 'Hi', url: 'ftp://example.com' }, 'Embed URL must start with http:// or https://.'],
    [{ title: 'Hi', image: { url: 'ftp://example.com/a.png' } }, 'Embed image must start with http://, https:// or attachment://.'],
    [{ title: 'Hi', thumbnail: { url: 'ftp://example.com/a.png' } }, 'Embed thumbnail must start with http://, https:// or attachment://.'],
    [{ title: 'Hi', color: -1 }, 'Embed color is not valid.'],
    [{ title: 'Hi', color: 0x1000000 }, 'Embed color is not valid.'],
    [{ title: 'Hi', color: 1.5 }, 'Embed color is not valid.'],
    [{ title: 'Hi', color: 'green' }, 'Embed color is not valid.'],
  ];
  for (const [input, error] of cases) {
    assert.throws(() => api.cleanEmbed(input), { message: error }, JSON.stringify(input));
  }
  assert.equal(api.cleanEmbed({ title: 'Hi', color: 0 }).color, 0);
  assert.equal(api.cleanEmbed({ title: 'Hi', color: 0xffffff }).color, 0xffffff);
});

test('buildBody and buildRequest add embeds to the JSON body', () => {
  const body = api.buildBody('hello', { embed: { title: 'News', description: 'text', color: 0x63d69b } }, CHANNEL);
  assert.deepEqual(body.embeds, [{ title: 'News', description: 'text', color: 0x63d69b }]);
  const request = api.buildRequest(CHANNEL, TOKEN, 'hello', { embed: { title: 'News' } });
  assert.deepEqual(JSON.parse(request.options.body).embeds, [{ title: 'News' }]);
  assert.equal(request.url.includes(TOKEN), false);
  const plain = api.buildBody('hello', {}, CHANNEL);
  assert.equal(plain.embeds, undefined);
});

test('buildUploadRequest puts the embed in payload_json', () => {
  const file = new File(['hello'], 'note.txt', { type: 'text/plain' });
  const request = api.buildUploadRequest(CHANNEL, TOKEN, 'hello', { embed: { title: 'News' } }, [file]);
  const payload = JSON.parse(request.options.body.get('payload_json'));
  assert.deepEqual(payload.embeds, [{ title: 'News' }]);
  assert.equal(request.options.headers['Content-Type'], undefined);
  assert.equal(request.options.body.get('files[0]').name, 'note.txt');
});

test('api.send posts the embed and reports a bad embed before any call', async () => {
  let seen = null;
  const result = await api.send({
    channelId: CHANNEL,
    token: TOKEN,
    content: 'hello',
    embed: { title: 'News', description: 'text' },
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE }) };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.id, MESSAGE);
  assert.deepEqual(JSON.parse(seen.options.body).embeds, [{ title: 'News', description: 'text' }]);
  let called = false;
  const bad = await api.send({
    channelId: CHANNEL,
    token: TOKEN,
    content: 'hello',
    embed: { title: 'a'.repeat(257) },
    fetchImpl: async () => { called = true; return { status: 200, headers: {}, json: async () => ({}) }; },
  });
  assert.equal(bad.ok, false);
  assert.equal(bad.error, 'The embed title is over 256 characters.');
  assert.equal(called, false);
});

test('sendWebhook posts the embed in JSON and in multipart', async () => {
  let seen = null;
  const result = await api.sendWebhook({
    webhookUrl: WEBHOOK,
    content: 'hello',
    embed: { title: 'News', description: 'text', color: 0x63d69b },
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE }) };
    },
  });
  assert.equal(result.ok, true);
  assert.deepEqual(JSON.parse(seen.options.body).embeds, [{ title: 'News', description: 'text', color: 0x63d69b }]);
  assert.equal(seen.options.headers.Authorization, undefined);
  let formSeen = null;
  const file = new File(['hello'], 'note.txt', { type: 'text/plain' });
  await api.sendWebhook({
    webhookUrl: WEBHOOK,
    content: 'hello',
    embed: { title: 'News' },
    files: [file],
    fetchImpl: async (url, options) => {
      formSeen = options.body;
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE }) };
    },
  });
  assert.equal(formSeen instanceof FormData, true);
  assert.deepEqual(JSON.parse(formSeen.get('payload_json')).embeds, [{ title: 'News' }]);
});

test('createForumThread adds the embed to the starter message', async () => {
  let body = null;
  const result = await api.createForumThread({
    channelId: CHANNEL,
    token: TOKEN,
    name: 'My thread',
    content: 'hello forum',
    embed: { title: 'News', description: 'text' },
    fetchImpl: async (url, options) => {
      body = JSON.parse(options.body);
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE, name: 'My thread', type: 11 }) };
    },
  });
  assert.equal(result.ok, true);
  assert.deepEqual(body.message.embeds, [{ title: 'News', description: 'text' }]);
  let called = false;
  const bad = await api.createForumThread({
    channelId: CHANNEL,
    token: TOKEN,
    name: 'My thread',
    content: 'hello forum',
    embed: { title: 'a'.repeat(257) },
    fetchImpl: async () => { called = true; return { status: 200, headers: {}, json: async () => ({}) }; },
  });
  assert.equal(bad.ok, false);
  assert.equal(bad.error, 'The embed title is over 256 characters.');
  assert.equal(called, false);
});

// --- Panel wiring ----------------------------------------------------------

test('the shell ships the embed fold and its fields', () => {
  for (const id of ['embedBox', 'embedHint', 'embedTitle', 'embedUrl', 'embedDescription', 'embedColor', 'embedFooter', 'embedImage', 'embedThumbnail', 'embedAuthor', 'embedPreview', 'embedPreviewTitle', 'embedPreviewDesc', 'embedPreviewFooter', 'embedColorBar', 'embedPreviewThumb']) {
    assert.ok(shell.includes('id="' + id + '"'), id);
  }
  assert.ok(shell.includes('data-act="clearEmbed"'));
  assert.ok(shell.includes('optional · rich card with title and text'));
  assert.ok(shell.includes('.embed-box'));
  assert.ok(shell.includes('.embed-preview'));
});

test('the panel reads, fills, paints and clears the embed fields', () => {
  assert.ok(ui.includes('function paintEmbed() {'));
  assert.ok(ui.includes('function clearEmbed() {'));
  assert.ok(ui.includes("refs.embedHint.textContent = 'optional · rich card with title and text';"));
  assert.ok(ui.includes("setNotice('Embed cleared.');"));
  assert.ok(ui.includes("embedTitle: field('embedTitle') ? field('embedTitle').value : config.embedTitle,"));
  assert.ok(ui.includes("embedDescription: field('embedDescription') ? field('embedDescription').value : config.embedDescription,"));
  assert.ok(ui.includes("embedColor: field('embedColor') ? field('embedColor').value : config.embedColor,"));
  assert.ok(ui.includes("if (field('embedTitle')) field('embedTitle').value = config.embedTitle || '';"));
  assert.ok(ui.includes("if (refs.embedBox) refs.embedBox.open = Boolean(config.embedTitle || config.embedUrl || config.embedDescription || config.embedColor || config.embedFooter || config.embedImage || config.embedThumbnail || config.embedAuthor || config.embedAuthorUrl || config.embedAuthorIcon || config.embedFooterIcon || (config.embedFields && config.embedFields.length) || config.embedTimestamp);"));
  assert.ok(ui.includes(`const clearEmbedButton = shell.querySelector('[data-act="clearEmbed"]');`));
  assert.ok(ui.includes(`if (clearEmbedButton) clearEmbedButton.addEventListener('click', clearEmbed);`));
});

test('the panel paints the embed preview with text only', () => {
  const paint = ui.slice(ui.indexOf('function paintEmbed() {'), ui.indexOf('function clearEmbed() {'));
  assert.ok(paint.includes(`refs.embedPreviewTitle.textContent = embed.title || '';`));
  assert.ok(paint.includes(`refs.embedPreviewDesc.textContent = desc.length > 240 ? desc.slice(0, 240) + '…' : desc;`));
  assert.ok(paint.includes(`refs.embedPreviewFooter.textContent = parts.join(' · ');`));
  assert.ok(paint.includes('refs.embedColorBar.style.background = embed.color != null'));
  assert.ok(paint.includes('embed.thumbnail.url'));
  assert.ok(paint.includes('/i.test(embed.thumbnail.url)'));
  assert.equal(paint.includes('innerHTML'), false, 'the preview never uses innerHTML');
});

test('the preflight, start, run loop and receipt carry the embed', () => {
  const preflight = ui.slice(ui.indexOf('function paintPreflight() {'), ui.indexOf('function paintTokenAndApi() {'));
  assert.ok(preflight.includes('const embedCheck = C.embedFromConfig ? C.embedFromConfig(config, { files })'));
  assert.ok(preflight.includes('embed: embedCheck.embed,'));
  assert.ok(preflight.includes(`embedError: embedCheck.active && !embedCheck.valid ? embedCheck.error : '',`));
  const start = ui.slice(ui.indexOf('async function startRun() {'), ui.indexOf('function wait(ms, id)'));
  assert.ok(start.includes(`const embedCheck = C.embedFromConfig ? C.embedFromConfig(frozen, { files: attachmentFiles.map((file) => (file && file.name ? file.name : '')) })`));
  assert.ok(start.includes("setNotice(embedCheck.error, 'bad');"));
  assert.ok(start.includes('embed: embedCheck.embed,'));
  assert.ok(start.includes('embedTitle: embedCheck.title,'));
  assert.ok(start.includes('embedColor: embedCheck.color,'));
  assert.ok(ui.includes('const runEmbed = runMeta && runMeta.embed ? runMeta.embed : null;'));
  assert.ok(ui.includes('embed: runEmbed,'));
  assert.ok(ui.includes('embed: Boolean(meta.embed),'));
  assert.ok(ui.includes(`embedTitle: meta.embedTitle || '',`));
  assert.ok(ui.includes("+ (receipt.embed ? ' · embed' : '')"));
  const thread = ui.slice(ui.indexOf('async function createThread() {'), ui.indexOf('function toggleToken() {'));
  assert.ok(thread.includes(`const embedCheck = C.embedFromConfig ? C.embedFromConfig(candidate, { files: attachmentFiles.map((file) => (file && file.name ? file.name : '')) })`));
  assert.ok(thread.includes('embed: embedCheck.embed,'));
});

test('boot.send passes the embed in token mode and webhook mode', () => {
  const send = boot.slice(boot.indexOf('function send(text, config, expectedKey, api) {'), boot.indexOf('function errorText(error)'));
  assert.equal((send.match(/embed: api\.embed \|\| null,/g) || []).length, 2);
});

// --- Docs, package and built bundle --------------------------------------

test('docs, package and built bundle agree on 1.77.0', () => {
  assert.equal(pkg.version, '1.77.0');
  assert.match(built, /\/\/ @version\s+1.77.0\b/);
  assert.ok(ui.includes("const VERSION = '1.77.0';"));
  assert.match(meta, /\/\/ @version\s+1.77.0\b/);
  assert.match(changelog, /^## 1\.77\.0 /m);
  assert.match(readme, /1\.77\.0/);
  assert.ok(verify.includes('## 69. Rich embeds (1.57.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND115.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.57.0.md')));
  assert.equal(pkg.scripts['test:round115'], 'node tools/round115-check.js');
});

test('the built bundle carries rich embeds', () => {
  for (const pin of [
    'function parseEmbedColor(value)',
    'function embedFromConfig(raw, options)',
    'function cleanEmbed(value)',
    'const EMBED_TITLE_MAX = 256;',
    'const EMBED_TOTAL_MAX = 6000;',
    'function paintEmbed()',
    'function clearEmbed()',
    'data-act="clearEmbed"',
    'id="embedBox"',
    'sends an embed',
    'embed: api.embed || null',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
