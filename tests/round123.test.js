'use strict';

// Round 123: server sticker picker, recent messages picker and delete message.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const api = require('../src/api.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');
const meta = fs.readFileSync(path.join(root, 'discord-spammer.meta.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const verify = fs.readFileSync(path.join(root, 'docs', 'VERIFY.md'), 'utf8');

const CHANNEL = '123456789012345678';
const GUILD = '111111111111111111';
const MESSAGE = '723456789012345678';
const MESSAGE2 = '823456789012345678';
const STICKER = '923456789012345678';
const TOKEN = 'test-token.payload.signature';

// --- API: recent messages ---------------------------------------------------

test('messagesUrl uses the channel messages endpoint', () => {
  assert.equal(api.messagesUrl(CHANNEL), 'https://discord.com/api/v9/channels/' + CHANNEL + '/messages');
  assert.throws(() => api.messagesUrl('abc'), { message: 'Channel ID is not valid.' });
});

test('listMessages sends a GET, parses rows and keeps the query', async () => {
  let seen = null;
  const result = await api.listMessages({
    channelId: CHANNEL,
    token: TOKEN,
    limit: 10,
    before: MESSAGE2,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => [
          {
            id: MESSAGE,
            content: '  hello   recent   world  ',
            author: { username: 'ezur', global_name: 'Ezur' },
            timestamp: '2026-12-23T07:00:00.000Z',
          },
          { id: 'bad', content: 'skip' },
          { id: MESSAGE2, content: '', author: { username: 'bob' }, timestamp: '2026-12-22T06:00:00.000Z' },
        ],
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.count, 2);
  assert.equal(seen.url, 'https://discord.com/api/v9/channels/' + CHANNEL + '/messages?limit=10&before=' + MESSAGE2);
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.deepEqual(result.messages, [
    { id: MESSAGE, author: 'Ezur', content: 'hello recent world', timestamp: '2026-12-23T07:00:00.000Z', extras: { reply: false, replyAuthor: '', replyText: '', forwarded: false, snapshotText: '', stickers: [], embeds: 0, attachments: 0, poll: false, thread: null, pinned: false, edited: false, webhook: false, interaction: null, voice: false, card: false, silent: false, components: 0, spoilerFiles: 0, animatedFiles: 0, scan: [] }, extrasText: '' },
    { id: MESSAGE2, author: 'bob', content: '', timestamp: '2026-12-22T06:00:00.000Z', extras: { reply: false, replyAuthor: '', replyText: '', forwarded: false, snapshotText: '', stickers: [], embeds: 0, attachments: 0, poll: false, thread: null, pinned: false, edited: false, webhook: false, interaction: null, voice: false, card: false, silent: false, components: 0, spoilerFiles: 0, animatedFiles: 0, scan: [] }, extrasText: '' },
  ]);
});

test('listMessages keeps an empty list safe and maps errors', async () => {
  const empty = await api.listMessages({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({ status: 200, headers: {}, json: async () => ({}) }),
  });
  assert.equal(empty.ok, true);
  assert.deepEqual(empty.messages, []);
  assert.equal(empty.count, 0);
  const noChannel = await api.listMessages({ channelId: 'abc', token: TOKEN });
  assert.equal(noChannel.error, 'Channel ID is not valid.');
  const badBefore = await api.listMessages({ channelId: CHANNEL, token: TOKEN, before: 'abc' });
  assert.equal(badBefore.error, 'Message ID is not valid.');
  const noToken = await api.listMessages({ channelId: CHANNEL, token: '' });
  assert.equal(noToken.error, 'Add a token.');
  const expired = await api.listMessages({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({ status: 401, headers: {}, json: async () => ({ message: '401: Unauthorized' }) }),
  });
  assert.equal(expired.error, 'Token expired or invalid.');
  const denied = await api.listMessages({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({ status: 403, headers: {}, json: async () => ({ code: 50013, message: 'Missing Permissions' }) }),
  });
  assert.equal(denied.error, 'No permission in that channel.');
  const missing = await api.listMessages({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({ status: 404, headers: {}, json: async () => ({ code: 10003, message: 'Unknown Channel' }) }),
  });
  assert.equal(missing.error, 'Channel not found. Check the channel ID.');
  const limited = await api.listMessages({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({ status: 429, headers: {}, json: async () => ({ retry_after: 2 }) }),
  });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 2);
});

// --- API: guild stickers ----------------------------------------------------

test('guildStickersUrl uses the guild stickers endpoint', () => {
  assert.equal(api.guildStickersUrl(GUILD), 'https://discord.com/api/v9/guilds/' + GUILD + '/stickers');
  assert.throws(() => api.guildStickersUrl('abc'), { message: 'Guild ID is not valid.' });
});

test('guildStickers sends a GET and parses sticker rows', async () => {
  let seen = null;
  const result = await api.guildStickers({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => [
          { id: STICKER, name: 'Party', description: 'Fun', tags: 'party', format_type: 1 },
          { id: 'bad', name: 'Skip' },
        ],
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.count, 1);
  assert.equal(seen.url, 'https://discord.com/api/v9/guilds/' + GUILD + '/stickers');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.deepEqual(result.stickers, [
    { id: STICKER, name: 'Party', description: 'Fun', tags: 'party' },
  ]);
});

test('guildStickers keeps an empty list safe and maps errors', async () => {
  const empty = await api.guildStickers({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: async () => ({ status: 200, headers: {}, json: async () => ({}) }),
  });
  assert.equal(empty.ok, true);
  assert.deepEqual(empty.stickers, []);
  const noGuild = await api.guildStickers({ guildId: 'abc', token: TOKEN });
  assert.equal(noGuild.error, 'Guild ID is not valid.');
  const noToken = await api.guildStickers({ guildId: GUILD, token: '' });
  assert.equal(noToken.error, 'Add a token.');
  const expired = await api.guildStickers({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: async () => ({ status: 401, headers: {}, json: async () => ({}) }),
  });
  assert.equal(expired.error, 'Token expired or invalid.');
  const denied = await api.guildStickers({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: async () => ({ status: 403, headers: {}, json: async () => ({}) }),
  });
  assert.equal(denied.error, 'No permission to read that server.');
  const missing = await api.guildStickers({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: async () => ({ status: 404, headers: {}, json: async () => ({}) }),
  });
  assert.equal(missing.error, 'Server not found.');
  const limited = await api.guildStickers({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: async () => ({ status: 429, headers: {}, json: async () => ({ retry_after: 3 }) }),
  });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 3);
});

// --- Panel wiring -----------------------------------------------------------

test('the shell ships the sticker chips and recent messages fold', () => {
  for (const pin of [
    'id="stickerChips"',
    'id="stickerNote"',
    'data-act="loadStickers"',
    'Load the server stickers with a saved token.',
    'id="recentBox"',
    'id="recentHint"',
    'id="recentList"',
    'id="recentNote"',
    'data-act="loadRecent"',
    'RECENT MESSAGES',
    'optional · pick a message ID',
    'Load the last messages with a saved token.',
    '.recent-actions',
  ]) {
    assert.ok(shell.includes(pin), pin + ' is in the shell');
  }
});

test('the panel wires the sticker picker and recent messages picker', () => {
  for (const pin of [
    'let stickerList = [];',
    'function paintStickers()',
    'function toggleSticker(id)',
    'async function loadStickers()',
    "button.dataset.stickerId = sticker.id;",
    "setNotice(at >= 0 ? 'Sticker removed.' : 'Sticker added.');",
    "setNotice('Use up to 3 sticker IDs.', 'bad');",
    "setNotice('Loaded ' + stickerList.length + (stickerList.length === 1 ? ' sticker.' : ' stickers.'));",
    "refs.stickerNote.textContent = 'Add a token in token mode to load stickers.';",
    "refs.stickerNote.textContent = 'This channel is not in a server.';",
    "refs.stickerNote.textContent = 'This server has no stickers.';",
    'let recentMessages = [];',
    'let recentLoaded = false;',
    'function paintRecent()',
    'function recentEdit(id)',
    'function recentReply(id)',
    'function armRecentDelete(id, button)',
    'async function deleteRecent(id, button)',
    'async function loadRecent()',
    "setNotice('Edit target filled.');",
    "setNotice('Reply target filled in TIMING.');",
    "setNotice('Press delete again to remove message ' + id + '.');",
    "setNotice(result.already ? 'Message was already gone.' : 'Deleted message ' + id + '.');",
    "logEntry('ok', label + ' · deleted message ' + id);",
    "refs.recentNote.textContent = 'Add a token in token mode to load recent messages.';",
    "setNotice('Loaded ' + recentMessages.length + (recentMessages.length === 1 ? ' message.' : ' messages.'));",
    "setNotice('No recent messages.');",
    "refs.recentNote.textContent = 'Load the last messages with a saved token.';",
    "stickerChips: $('#stickerChips'),",
    "stickerNote: $('#stickerNote'),",
    "recentBox: $('#recentBox'),",
    "recentList: $('#recentList'),",
    "recentNote: $('#recentNote'),",
    'const loadStickersButton = shell.querySelector(',
    'const loadRecentButton = shell.querySelector(',
    'data-act="recentDelete"',
    "item.className = 'pin-row recent-row';",
  ]) {
    assert.ok(ui.includes(pin), pin + ' is in ui.js');
  }
});

// --- Docs, package and built bundle --------------------------------------

test('docs, package and built bundle agree on 1.84.0', () => {
  assert.equal(pkg.version, '1.84.0');
  assert.match(built, /\/\/ @version\s+1.84.0\b/);
  assert.ok(ui.includes("const VERSION = '1.84.0';"));
  assert.match(meta, /\/\/ @version\s+1.84.0\b/);
  assert.match(changelog, /^## 1\.84\.0 /m);
  assert.match(readme, /1\.84\.0/);
  assert.ok(verify.includes('## 77. Server sticker picker, recent messages picker and delete message (1.65.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND123.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.65.0.md')));
  assert.equal(pkg.scripts['test:round123'], 'node tools/round123-check.js');
});

test('the built bundle carries the sticker picker, recent messages and delete', () => {
  for (const pin of [
    'messagesUrl',
    'listMessages',
    'guildStickersUrl',
    'guildStickers',
    'id="stickerChips"',
    'id="stickerNote"',
    'data-act="loadStickers"',
    'id="recentBox"',
    'id="recentList"',
    'data-act="loadRecent"',
    'recentEdit',
    'recentReply',
    'recentDelete',
    'Use up to 3 sticker IDs.',
    'This server has no stickers.',
    'Press delete again to remove message ',
    'Deleted message ',
    'Message was already gone.',
    'No recent messages.',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
