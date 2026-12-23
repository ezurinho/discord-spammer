'use strict';

// Round 125: server emoji picker, load message for edit and thread extras.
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
const THREAD = '823456789012345678';
const EMOJI = '111111111111111101';
const EMOJI2 = '111111111111111102';
const TOKEN = 'test-token.payload.signature';

// --- API: guild emojis ------------------------------------------------------

test('guildEmojisUrl uses the guild emojis endpoint', () => {
  assert.equal(api.guildEmojisUrl(GUILD), 'https://discord.com/api/v9/guilds/' + GUILD + '/emojis');
  assert.throws(() => api.guildEmojisUrl('abc'), { message: 'Guild ID is not valid.' });
});

test('guildEmojis sends a GET and builds emoji markup', async () => {
  let seen = null;
  const result = await api.guildEmojis({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => [
          { id: EMOJI, name: 'party', animated: false, available: true },
          { id: EMOJI2, name: 'dance', animated: true },
          { id: '111111111111111103', name: 'gone', available: false },
          { id: 'bad', name: 'skip' },
          { id: '111111111111111104', name: '' },
        ],
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.count, 2);
  assert.equal(seen.url, 'https://discord.com/api/v9/guilds/' + GUILD + '/emojis');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.deepEqual(result.emojis, [
    { id: EMOJI, name: 'party', animated: false, markup: '<:party:' + EMOJI + '>' },
    { id: EMOJI2, name: 'dance', animated: true, markup: '<a:dance:' + EMOJI2 + '>' },
  ]);
});

test('guildEmojis keeps an empty list safe and maps errors', async () => {
  const empty = await api.guildEmojis({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: async () => ({ status: 200, headers: {}, json: async () => ({}) }),
  });
  assert.equal(empty.ok, true);
  assert.deepEqual(empty.emojis, []);
  assert.equal(empty.count, 0);
  const noGuild = await api.guildEmojis({ guildId: 'abc', token: TOKEN });
  assert.equal(noGuild.error, 'Guild ID is not valid.');
  const noToken = await api.guildEmojis({ guildId: GUILD, token: '' });
  assert.equal(noToken.error, 'Add a token.');
  const expired = await api.guildEmojis({
    guildId: GUILD, token: TOKEN,
    fetchImpl: async () => ({ status: 401, headers: {}, json: async () => ({}) }),
  });
  assert.equal(expired.error, 'Token expired or invalid.');
  const denied = await api.guildEmojis({
    guildId: GUILD, token: TOKEN,
    fetchImpl: async () => ({ status: 403, headers: {}, json: async () => ({}) }),
  });
  assert.equal(denied.error, 'No permission to read that server.');
  const missing = await api.guildEmojis({
    guildId: GUILD, token: TOKEN,
    fetchImpl: async () => ({ status: 404, headers: {}, json: async () => ({}) }),
  });
  assert.equal(missing.error, 'Server not found.');
  const limited = await api.guildEmojis({
    guildId: GUILD, token: TOKEN,
    fetchImpl: async () => ({ status: 429, headers: {}, json: async () => ({ retry_after: 3 }) }),
  });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 3);
  const other = await api.guildEmojis({
    guildId: GUILD, token: TOKEN,
    fetchImpl: async () => ({ status: 500, headers: {}, json: async () => ({ message: 'boom' }) }),
  });
  assert.equal(other.ok, false);
  assert.match(other.error, /Discord answered 500/);
});

// --- API: get message -------------------------------------------------------

test('getMessageUrl uses the message endpoint', () => {
  assert.equal(api.getMessageUrl(CHANNEL, MESSAGE), 'https://discord.com/api/v9/channels/' + CHANNEL + '/messages/' + MESSAGE);
  assert.throws(() => api.getMessageUrl('abc', MESSAGE), { message: 'Channel ID is not valid.' });
  assert.throws(() => api.getMessageUrl(CHANNEL, 'abc'), { message: 'Message ID is not valid.' });
});

test('getMessage sends a GET and keeps the raw text', async () => {
  let seen = null;
  const result = await api.getMessage({
    channelId: CHANNEL,
    messageId: MESSAGE,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => ({
          id: MESSAGE,
          content: '  old text\nline two  ',
          author: { username: 'bob', global_name: 'Bob' },
          timestamp: '2026-12-23T06:00:00.000Z',
        }),
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, 'https://discord.com/api/v9/channels/' + CHANNEL + '/messages/' + MESSAGE);
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(result.id, MESSAGE);
  assert.equal(result.channelId, CHANNEL);
  assert.equal(result.author, 'Bob');
  assert.equal(result.content, '  old text\nline two  ');
  assert.equal(result.timestamp, '2026-12-23T06:00:00.000Z');
  const fallback = await api.getMessage({
    channelId: CHANNEL,
    messageId: MESSAGE,
    token: TOKEN,
    fetchImpl: async () => ({ status: 200, headers: {}, json: async () => ({ author: { username: 'bob' }, content: 'hi' }) }),
  });
  assert.equal(fallback.ok, true);
  assert.equal(fallback.author, 'bob');
  assert.equal(fallback.id, MESSAGE);
});

test('getMessage guards bad input and maps errors', async () => {
  const noChannel = await api.getMessage({ channelId: 'abc', messageId: MESSAGE, token: TOKEN });
  assert.equal(noChannel.error, 'Channel ID is not valid.');
  const noMessage = await api.getMessage({ channelId: CHANNEL, messageId: 'abc', token: TOKEN });
  assert.equal(noMessage.error, 'Message ID is not valid.');
  const noToken = await api.getMessage({ channelId: CHANNEL, messageId: MESSAGE, token: '' });
  assert.equal(noToken.error, 'Add a token.');
  const expired = await api.getMessage({
    channelId: CHANNEL, messageId: MESSAGE, token: TOKEN,
    fetchImpl: async () => ({ status: 401, headers: {}, json: async () => ({}) }),
  });
  assert.equal(expired.error, 'Token expired or invalid.');
  const denied = await api.getMessage({
    channelId: CHANNEL, messageId: MESSAGE, token: TOKEN,
    fetchImpl: async () => ({ status: 403, headers: {}, json: async () => ({ code: 50001, message: 'Missing Access' }) }),
  });
  assert.equal(denied.error, 'Missing access to that channel.');
  const gone = await api.getMessage({
    channelId: CHANNEL, messageId: MESSAGE, token: TOKEN,
    fetchImpl: async () => ({ status: 404, headers: {}, json: async () => ({ code: 10008, message: 'Unknown Message' }) }),
  });
  assert.equal(gone.error, 'Message not found. It may be deleted.');
  const noChannelFound = await api.getMessage({
    channelId: CHANNEL, messageId: MESSAGE, token: TOKEN,
    fetchImpl: async () => ({ status: 404, headers: {}, json: async () => ({ code: 10003, message: 'Unknown Channel' }) }),
  });
  assert.equal(noChannelFound.error, 'Channel not found. Check the channel ID.');
  const plainMissing = await api.getMessage({
    channelId: CHANNEL, messageId: MESSAGE, token: TOKEN,
    fetchImpl: async () => ({ status: 404, headers: {}, json: async () => ({}) }),
  });
  assert.equal(plainMissing.error, 'Message not found. Check the message ID.');
  const limited = await api.getMessage({
    channelId: CHANNEL, messageId: MESSAGE, token: TOKEN,
    fetchImpl: async () => ({ status: 429, headers: {}, json: async () => ({ retry_after: 2 }) }),
  });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 2);
  const other = await api.getMessage({
    channelId: CHANNEL, messageId: MESSAGE, token: TOKEN,
    fetchImpl: async () => ({ status: 500, headers: {}, json: async () => ({ message: 'boom' }) }),
  });
  assert.equal(other.ok, false);
  assert.match(other.error, /Discord answered 500/);
});

// --- API: start empty thread and leave thread -------------------------------

test('startThread sends a POST with type 11 and an optional archive time', async () => {
  let seen = null;
  const result = await api.startThread({
    channelId: CHANNEL,
    name: '  Lobby  ',
    autoArchiveDuration: 60,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 201,
        headers: {},
        json: async () => ({ id: THREAD, name: 'Lobby', type: 11, guild_id: GUILD }),
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, 'https://discord.com/api/v9/channels/' + CHANNEL + '/threads');
  assert.equal(seen.options.method, 'POST');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(seen.options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(seen.options.body), { name: 'Lobby', type: 11, auto_archive_duration: 60 });
  assert.equal(result.id, THREAD);
  assert.equal(result.name, 'Lobby');
  assert.equal(result.type, 11);
  assert.equal(result.thread.id, THREAD);
  assert.equal(result.thread.typeName, 'public thread');
  assert.equal(result.thread.guildId, GUILD);
  let body = null;
  const privateThread = await api.startThread({
    channelId: CHANNEL,
    name: 'Club',
    type: 12,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      body = JSON.parse(options.body);
      return { status: 200, headers: {}, json: async () => ({ id: THREAD, name: 'Club', type: 12 }) };
    },
  });
  assert.equal(privateThread.ok, true);
  assert.deepEqual(body, { name: 'Club', type: 12 });
  assert.equal(privateThread.thread.typeName, 'private thread');
});

test('startThread guards bad input and maps errors', async () => {
  const noChannel = await api.startThread({ channelId: 'abc', name: 'Lobby', token: TOKEN });
  assert.equal(noChannel.error, 'Channel ID is not valid.');
  const noName = await api.startThread({ channelId: CHANNEL, name: '  ', token: TOKEN });
  assert.equal(noName.error, 'Add a thread name.');
  const longName = await api.startThread({ channelId: CHANNEL, name: 'x'.repeat(101), token: TOKEN });
  assert.equal(longName.error, 'Thread name must be 1 to 100 characters.');
  const badType = await api.startThread({ channelId: CHANNEL, name: 'Lobby', type: 10, token: TOKEN });
  assert.equal(badType.error, 'Thread type must be 11 or 12.');
  const badArchive = await api.startThread({ channelId: CHANNEL, name: 'Lobby', autoArchiveDuration: 30, token: TOKEN });
  assert.equal(badArchive.error, 'Thread archive time must be 60, 1440, 4320 or 10080.');
  const noToken = await api.startThread({ channelId: CHANNEL, name: 'Lobby', token: '' });
  assert.equal(noToken.error, 'Add a token.');
  const expired = await api.startThread({
    channelId: CHANNEL, name: 'Lobby', token: TOKEN,
    fetchImpl: async () => ({ status: 401, headers: {}, json: async () => ({ message: '401: Unauthorized' }) }),
  });
  assert.equal(expired.error, 'Token expired or invalid.');
  const denied = await api.startThread({
    channelId: CHANNEL, name: 'Lobby', token: TOKEN,
    fetchImpl: async () => ({ status: 403, headers: {}, json: async () => ({ code: 50013, message: 'Missing Permissions' }) }),
  });
  assert.equal(denied.error, 'Missing permission in that channel.');
  const limited = await api.startThread({
    channelId: CHANNEL, name: 'Lobby', token: TOKEN,
    fetchImpl: async () => ({ status: 429, headers: {}, json: async () => ({ retry_after: 2 }) }),
  });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 2);
  const noId = await api.startThread({
    channelId: CHANNEL, name: 'Lobby', token: TOKEN,
    fetchImpl: async () => ({ status: 200, headers: {}, json: async () => ({ name: 'Lobby' }) }),
  });
  assert.equal(noId.ok, false);
  assert.equal(noId.error, 'Discord did not return the new thread ID.');
});

test('leaveThread sends a DELETE to the thread members @me route', async () => {
  let seen = null;
  const result = await api.leaveThread({
    channelId: THREAD,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 204, headers: {}, json: async () => null };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, 'https://discord.com/api/v9/channels/' + THREAD + '/thread-members/@me');
  assert.equal(seen.options.method, 'DELETE');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  const noChannel = await api.leaveThread({ channelId: 'abc', token: TOKEN });
  assert.equal(noChannel.error, 'Channel ID is not valid.');
  const noToken = await api.leaveThread({ channelId: THREAD, token: '' });
  assert.equal(noToken.error, 'Add a token.');
  const expired = await api.leaveThread({
    channelId: THREAD, token: TOKEN,
    fetchImpl: async () => ({ status: 401, headers: {}, json: async () => ({}) }),
  });
  assert.equal(expired.error, 'Token expired or invalid.');
  const limited = await api.leaveThread({
    channelId: THREAD, token: TOKEN,
    fetchImpl: async () => ({ status: 429, headers: {}, json: async () => ({ retry_after: 4 }) }),
  });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 4);
});

// --- Panel wiring -----------------------------------------------------------

test('the shell ships the emoji fold, load message and empty thread buttons', () => {
  for (const pin of [
    'id="emojiBox"',
    'EMOJIS',
    'optional · add a server emoji',
    'id="emojiHint"',
    'data-act="loadEmojis"',
    'id="emojiNote"',
    'Load the server emojis with a saved token.',
    'id="emojiChips"',
    'Click a chip to add its emoji to the message box at the cursor. Token mode only.',
    'data-act="loadEditMessage"',
    '>load message</button>',
    'data-act="startEmptyThread"',
    '>start empty thread</button>',
    'start empty thread makes a public thread; use sets a thread as the target channel; join adds you to it; leave removes you.',
  ]) {
    assert.ok(shell.includes(pin), pin + ' is in the shell');
  }
});

test('the panel wires the emoji picker, load message and thread extras', () => {
  for (const pin of [
    'let emojiList = [];',
    'function paintEmojis()',
    'function insertEmoji(emoji)',
    'async function loadEmojis()',
    'async function loadEditMessage()',
    'async function leaveThread(row, button)',
    'async function startEmptyThread()',
    "hint = 'starts an empty thread';",
    "button.dataset.emojiId = emoji.id;",
    "button.textContent = ':' + emoji.name + ':';",
    "button.title = 'Insert ' + emoji.markup;",
    "setNotice('Emoji :' + emoji.name + ': added.');",
    "if (refs.emojiNote) refs.emojiNote.textContent = 'Add a token in token mode to load emojis.';",
    "if (refs.emojiNote) refs.emojiNote.textContent = 'Add a channel ID first.';",
    "if (refs.emojiNote) refs.emojiNote.textContent = 'This channel is not in a server.';",
    "if (refs.emojiNote) refs.emojiNote.textContent = 'This server has no emojis.';",
    "setNotice('Loaded ' + emojiList.length + (emojiList.length === 1 ? ' emoji.' : ' emojis.'));",
    "setNotice('Edit message ID must be 15 to 22 digits.', 'bad');",
    "setNotice('This message has no text.', 'bad');",
    "logEntry('ok', 'loaded message ' + idRaw + ' from ' + who);",
    "setNotice('Loaded message ' + idRaw + ' from ' + who + '.');",
    "button.textContent = 'load message';",
    "setNotice('Empty thread works in a text or announcement channel.', 'bad');",
    "setNotice('Started thread #' + threadName + '. It is the target channel.');",
    "button.textContent = 'start empty thread';",
    "leaveButton.dataset.act = 'leaveThread';",
    "leaveButton.textContent = 'leave';",
    "button.textContent = 'Leaving...';",
    "setNotice('Left thread ' + row.id + '.');",
    "logEntry('ok', 'left thread #' + (row.name || row.id) + ' (' + row.id + ')');",
    "logEntry('err', 'Leave thread failed: ' + (result.error || 'unknown error'));",
    "emojiList = [];",
    "paintEmojis();",
    "if (refs.emojiNote) refs.emojiNote.textContent = 'Load the server emojis with a saved token.';",
    "emojiHint: $('#emojiHint'),",
    "emojiNote: $('#emojiNote'),",
    "emojiChips: $('#emojiChips'),",
    "const loadEmojisButton = shell.querySelector('[data-act=\"loadEmojis\"]');",
    "const loadEditMessageButton = shell.querySelector('[data-act=\"loadEditMessage\"]');",
    "const startEmptyThreadButton = shell.querySelector('[data-act=\"startEmptyThread\"]');",
  ]) {
    assert.ok(ui.includes(pin), pin + ' is in ui.js');
  }
});

// --- Docs, package and built bundle --------------------------------------

test('docs, package and built bundle agree on 1.67.0', () => {
  assert.equal(pkg.version, '1.67.0');
  assert.match(built, /\/\/ @version\s+1.67.0\b/);
  assert.ok(ui.includes("const VERSION = '1.67.0';"));
  assert.match(meta, /\/\/ @version\s+1.67.0\b/);
  assert.match(changelog, /^## 1\.67\.0 /m);
  assert.match(readme, /1\.67\.0/);
  assert.ok(verify.includes('## 79. Server emoji picker, load message and thread extras (1.67.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND125.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.67.0.md')));
  assert.equal(pkg.scripts['test:round125'], 'node tools/round125-check.js');
});

test('the built bundle carries the emoji picker, load message and thread extras', () => {
  for (const pin of [
    'guildEmojisUrl',
    'guildEmojis',
    'getMessageUrl',
    'getMessage',
    'startThread',
    'leaveThread',
    'id="emojiBox"',
    'id="emojiHint"',
    'id="emojiNote"',
    'id="emojiChips"',
    'data-act="loadEmojis"',
    'data-act="loadEditMessage"',
    'data-act="startEmptyThread"',
    "leaveButton.dataset.act = 'leaveThread'",
    'Load the server emojis with a saved token.',
    'Emoji :',
    'This server has no emojis.',
    'This message has no text.',
    'starts an empty thread',
    'Empty thread works in a text or announcement channel.',
    'Left thread ',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
