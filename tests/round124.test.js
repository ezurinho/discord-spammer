'use strict';

// Round 124: thread from message, active server threads and join thread.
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
const TOKEN = 'test-token.payload.signature';

// --- API: thread from message ----------------------------------------------

test('threadFromMessageUrl uses the message threads endpoint', () => {
  assert.equal(
    api.threadFromMessageUrl(CHANNEL, MESSAGE),
    'https://discord.com/api/v9/channels/' + CHANNEL + '/messages/' + MESSAGE + '/threads'
  );
  assert.throws(() => api.threadFromMessageUrl('abc', MESSAGE), { message: 'Channel ID is not valid.' });
  assert.throws(() => api.threadFromMessageUrl(CHANNEL, 'abc'), { message: 'Message ID is not valid.' });
});

test('startThreadFromMessage sends a POST JSON and images the new thread', async () => {
  let seen = null;
  const result = await api.startThreadFromMessage({
    channelId: CHANNEL,
    messageId: MESSAGE,
    name: '  Guide Talk  ',
    autoArchiveDuration: 1440,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 201,
        headers: {},
        json: async () => ({ id: MESSAGE, name: 'Guide Talk', type: 11, guild_id: GUILD }),
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, 'https://discord.com/api/v9/channels/' + CHANNEL + '/messages/' + MESSAGE + '/threads');
  assert.equal(seen.options.method, 'POST');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(seen.options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(seen.options.body), { name: 'Guide Talk', auto_archive_duration: 1440 });
  assert.equal(result.id, MESSAGE);
  assert.equal(result.name, 'Guide Talk');
  assert.equal(result.type, 11);
  assert.equal(result.thread.id, MESSAGE);
  assert.equal(result.thread.typeName, 'public thread');
  assert.equal(result.thread.guildId, GUILD);
});

test('startThreadFromMessage leaves the archive time out by default and keeps a minimal reply safe', async () => {
  let body = null;
  const result = await api.startThreadFromMessage({
    channelId: CHANNEL,
    messageId: MESSAGE,
    name: 'News',
    token: TOKEN,
    fetchImpl: async (url, options) => {
      body = JSON.parse(options.body);
      return { status: 200, headers: {}, json: async () => ({}) };
    },
  });
  assert.equal(result.ok, true);
  assert.deepEqual(body, { name: 'News' });
  assert.equal(result.id, MESSAGE);
  assert.equal(result.name, 'News');
  assert.equal(result.thread.id, MESSAGE);
});

test('startThreadFromMessage guards bad input and maps errors', async () => {
  const noChannel = await api.startThreadFromMessage({ channelId: 'abc', messageId: MESSAGE, name: 'Guide', token: TOKEN });
  assert.equal(noChannel.error, 'Channel ID is not valid.');
  const noMessage = await api.startThreadFromMessage({ channelId: CHANNEL, messageId: 'abc', name: 'Guide', token: TOKEN });
  assert.equal(noMessage.error, 'Message ID is not valid.');
  const noName = await api.startThreadFromMessage({ channelId: CHANNEL, messageId: MESSAGE, name: '   ', token: TOKEN });
  assert.equal(noName.error, 'Add a thread name.');
  const longName = await api.startThreadFromMessage({ channelId: CHANNEL, messageId: MESSAGE, name: 'x'.repeat(101), token: TOKEN });
  assert.equal(longName.error, 'Thread name must be 1 to 100 characters.');
  const badArchive = await api.startThreadFromMessage({
    channelId: CHANNEL, messageId: MESSAGE, name: 'Guide', token: TOKEN, autoArchiveDuration: 30,
  });
  assert.equal(badArchive.error, 'Thread archive time must be 60, 1440, 4320 or 10080.');
  const noToken = await api.startThreadFromMessage({ channelId: CHANNEL, messageId: MESSAGE, name: 'Guide', token: '' });
  assert.equal(noToken.error, 'Add a token.');
  const expired = await api.startThreadFromMessage({
    channelId: CHANNEL, messageId: MESSAGE, name: 'Guide', token: TOKEN,
    fetchImpl: async () => ({ status: 401, headers: {}, json: async () => ({ message: '401: Unauthorized' }) }),
  });
  assert.equal(expired.error, 'Token expired or invalid.');
  const denied = await api.startThreadFromMessage({
    channelId: CHANNEL, messageId: MESSAGE, name: 'Guide', token: TOKEN,
    fetchImpl: async () => ({ status: 403, headers: {}, json: async () => ({ code: 50013, message: 'Missing Permissions' }) }),
  });
  assert.equal(denied.error, 'Missing permission in that channel.');
  const limited = await api.startThreadFromMessage({
    channelId: CHANNEL, messageId: MESSAGE, name: 'Guide', token: TOKEN,
    fetchImpl: async () => ({ status: 429, headers: {}, json: async () => ({ retry_after: 2 }) }),
  });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 2);
});

// --- API: active server threads and join -----------------------------------

test('activeThreadsUrl uses the active guild threads endpoint', () => {
  assert.equal(api.activeThreadsUrl(GUILD), 'https://discord.com/api/v9/guilds/' + GUILD + '/threads/active');
  assert.throws(() => api.activeThreadsUrl('abc'), { message: 'Guild ID is not valid.' });
});

test('guildActiveThreads sends a GET and parses rows with joined flags', async () => {
  let seen = null;
  const result = await api.guildActiveThreads({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => ({
          threads: [
            {
              id: MESSAGE,
              name: 'Guide',
              parent_id: CHANNEL,
              type: 11,
              message_count: 3,
              member_count: 2,
              thread_metadata: { archived: false, locked: false, auto_archive_duration: 1440 },
            },
            {
              id: THREAD,
              name: 'News',
              parent_id: CHANNEL,
              type: 11,
              message_count: 1,
              member_count: 1,
              thread_metadata: { archived: false, locked: true, auto_archive_duration: 4320 },
            },
            { id: 'bad', name: 'Skip' },
          ],
          members: [{ thread_id: MESSAGE }],
        }),
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.count, 2);
  assert.equal(seen.url, 'https://discord.com/api/v9/guilds/' + GUILD + '/threads/active');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.deepEqual(result.threads, [
    {
      id: MESSAGE, name: 'Guide', parentId: CHANNEL, guildId: GUILD, type: 11,
      messageCount: 3, memberCount: 2, archived: false, locked: false, autoArchive: 1440, joined: true,
    },
    {
      id: THREAD, name: 'News', parentId: CHANNEL, guildId: GUILD, type: 11,
      messageCount: 1, memberCount: 1, archived: false, locked: true, autoArchive: 4320, joined: false,
    },
  ]);
});

test('guildActiveThreads keeps an empty list safe and maps errors', async () => {
  const empty = await api.guildActiveThreads({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: async () => ({ status: 200, headers: {}, json: async () => ({}) }),
  });
  assert.equal(empty.ok, true);
  assert.deepEqual(empty.threads, []);
  assert.equal(empty.count, 0);
  const noGuild = await api.guildActiveThreads({ guildId: 'abc', token: TOKEN });
  assert.equal(noGuild.error, 'Guild ID is not valid.');
  const noToken = await api.guildActiveThreads({ guildId: GUILD, token: '' });
  assert.equal(noToken.error, 'Add a token.');
  const expired = await api.guildActiveThreads({
    guildId: GUILD, token: TOKEN,
    fetchImpl: async () => ({ status: 401, headers: {}, json: async () => ({}) }),
  });
  assert.equal(expired.error, 'Token expired or invalid.');
  const denied = await api.guildActiveThreads({
    guildId: GUILD, token: TOKEN,
    fetchImpl: async () => ({ status: 403, headers: {}, json: async () => ({}) }),
  });
  assert.equal(denied.error, 'No permission to read that server.');
  const missing = await api.guildActiveThreads({
    guildId: GUILD, token: TOKEN,
    fetchImpl: async () => ({ status: 404, headers: {}, json: async () => ({}) }),
  });
  assert.equal(missing.error, 'Server not found.');
  const limited = await api.guildActiveThreads({
    guildId: GUILD, token: TOKEN,
    fetchImpl: async () => ({ status: 429, headers: {}, json: async () => ({ retry_after: 3 }) }),
  });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 3);
  const other = await api.guildActiveThreads({
    guildId: GUILD, token: TOKEN,
    fetchImpl: async () => ({ status: 500, headers: {}, json: async () => ({ message: 'boom' }) }),
  });
  assert.equal(other.ok, false);
  assert.match(other.error, /Discord answered 500/);
});

test('joinThreadUrl uses the thread members @me endpoint', () => {
  assert.equal(api.joinThreadUrl(THREAD), 'https://discord.com/api/v9/channels/' + THREAD + '/thread-members/@me');
  assert.throws(() => api.joinThreadUrl('abc'), { message: 'Channel ID is not valid.' });
});

test('joinThread sends a PUT with the token and treats 204 as ok', async () => {
  let seen = null;
  const result = await api.joinThread({
    channelId: THREAD,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 204, headers: {}, json: async () => null };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, 'https://discord.com/api/v9/channels/' + THREAD + '/thread-members/@me');
  assert.equal(seen.options.method, 'PUT');
  assert.equal(seen.options.headers.Authorization, TOKEN);
});

test('joinThread guards bad input and maps errors', async () => {
  const noChannel = await api.joinThread({ channelId: 'abc', token: TOKEN });
  assert.equal(noChannel.error, 'Channel ID is not valid.');
  const noToken = await api.joinThread({ channelId: THREAD, token: '' });
  assert.equal(noToken.error, 'Add a token.');
  const expired = await api.joinThread({
    channelId: THREAD, token: TOKEN,
    fetchImpl: async () => ({ status: 401, headers: {}, json: async () => ({}) }),
  });
  assert.equal(expired.error, 'Token expired or invalid.');
  const missing = await api.joinThread({
    channelId: THREAD, token: TOKEN,
    fetchImpl: async () => ({ status: 404, headers: {}, json: async () => ({ code: 10003, message: 'Unknown Channel' }) }),
  });
  assert.equal(missing.ok, false);
  const limited = await api.joinThread({
    channelId: THREAD, token: TOKEN,
    fetchImpl: async () => ({ status: 429, headers: {}, json: async () => ({ retry_after: 4 }) }),
  });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 4);
});

// --- Panel wiring -----------------------------------------------------------

test('the shell ships the threads fold and its fields', () => {
  for (const pin of [
    'id="threadToolBox"',
    'id="threadToolHint"',
    'optional · start or pick a thread',
    'id="threadFromMessage"',
    'id="threadFromName"',
    'id="threadFromArchive"',
    'data-act="startThreadFromMessage"',
    'data-act="loadThreads"',
    'id="threadListNote"',
    'Load the active threads with a saved token.',
    'id="threadList"',
    'THREADS',
    'start thread',
    'load threads',
    '.pin-row button:disabled',
    'Starts a thread on a message, or lists the active server threads.',
  ]) {
    assert.ok(shell.includes(pin), pin + ' is in the shell');
  }
});

test('the panel wires thread from message, active threads and join', () => {
  for (const pin of [
    'let threadList = [];',
    'function paintThreadToolHint()',
    'function paintThreads()',
    'function useThread(row)',
    'async function joinThread(row, button)',
    'async function loadThreads()',
    'async function startThreadFromMessage()',
    "hint = 'message ID must be 15 to 22 digits';",
    "hint = 'add a thread name';",
    "hint = 'thread name is over 100 characters';",
    "hint = 'starts a thread on message ' + messageRaw;",
    "item.className = 'pin-row thread-row';",
    "meta.textContent = 'ID ' + row.id + (row.parentId ? ' · in ' + row.parentId : '');",
    "small.textContent = (row.messageCount || 0) + (row.messageCount === 1 ? ' message' : ' messages') + (row.joined ? ' · joined' : '');",
    "useButton.textContent = 'use';",
    "joinButton.textContent = row.joined ? 'joined' : 'join';",
    "setNotice('Stop the run before changing the target.', 'bad');",
    "setNotice('Thread #' + name + ' is the target.');",
    "logEntry('ok', 'Target set to thread #' + name + ' (' + row.id + ').');",
    "button.textContent = 'Joining...';",
    "setNotice('Joined thread ' + row.id + '.');",
    "logEntry('ok', 'joined thread #' + (row.name || row.id) + ' (' + row.id + ')');",
    "logEntry('err', 'Join thread failed: ' + (result.error || 'unknown error'));",
    "if (refs.threadListNote) refs.threadListNote.textContent = 'Add a token in token mode to load threads.';",
    "if (refs.threadListNote) refs.threadListNote.textContent = 'Add a channel ID first.';",
    "if (refs.threadListNote) refs.threadListNote.textContent = 'This channel is not in a server.';",
    "if (refs.threadListNote) refs.threadListNote.textContent = 'No active threads.';",
    "if (refs.threadListNote) refs.threadListNote.textContent = threadList.length + (threadList.length === 1 ? ' thread loaded.' : ' threads loaded.');",
    "setNotice('Loaded ' + threadList.length + (threadList.length === 1 ? ' thread.' : ' threads.'));",
    "setNotice('Thread from message works in a text or announcement channel.', 'bad');",
    "setNotice('Thread message ID must be 15 to 22 digits.', 'bad');",
    "setNotice('Add a thread name.', 'bad');",
    "setNotice('Thread name must be 1 to 100 characters.', 'bad');",
    "button.textContent = 'Starting...';",
    "setNotice('Started thread #' + threadName + '. It is the target channel.');",
    "logEntry('ok', startLabel + ' · started thread ' + thread.id + ' · ' + threadName);",
    "threadToolBox: $('#threadToolBox'),",
    "threadToolHint: $('#threadToolHint'),",
    "threadList: $('#threadList'),",
    "threadListNote: $('#threadListNote'),",
    "const loadThreadsButton = shell.querySelector(",
    "data-act=\"startThreadFromMessage\"",
    "data-act=\"loadThreads\"",
  ]) {
    assert.ok(ui.includes(pin), pin + ' is in ui.js');
  }
});

// --- Docs, package and built bundle --------------------------------------

test('docs, package and built bundle agree on 1.83.0', () => {
  assert.equal(pkg.version, '1.83.0');
  assert.match(built, /\/\/ @version\s+1.83.0\b/);
  assert.ok(ui.includes("const VERSION = '1.83.0';"));
  assert.match(meta, /\/\/ @version\s+1.83.0\b/);
  assert.match(changelog, /^## 1\.83\.0 /m);
  assert.match(readme, /1\.83\.0/);
  assert.ok(verify.includes('## 78. Thread from message, active threads and join thread (1.66.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND124.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.66.0.md')));
  assert.equal(pkg.scripts['test:round124'], 'node tools/round124-check.js');
});

test('the built bundle carries thread from message, active threads and join', () => {
  for (const pin of [
    'threadFromMessageUrl',
    'activeThreadsUrl',
    'joinThreadUrl',
    'startThreadFromMessage',
    'guildActiveThreads',
    'joinThread',
    'id="threadToolBox"',
    'id="threadFromMessage"',
    'id="threadFromName"',
    'id="threadFromArchive"',
    'data-act="startThreadFromMessage"',
    'data-act="loadThreads"',
    'id="threadList"',
    'id="threadListNote"',
    'Starts a thread on a message, or lists the active server threads.',
    'Thread name must be 1 to 100 characters.',
    'Started thread #',
    'No active threads.',
    'Joined thread ',
    'Load the active threads with a saved token.',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
