'use strict';

// Round 128: message search, archived threads and channel webhooks.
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

const GUILD = '111111111111111111';
const CHANNEL = '123456789012345678';
const THREAD = '523456789012345678';
const MESSAGE = '723456789012345678';
const MESSAGE2 = '823456789012345678';
const USER = '300234059000000001';
const WEBHOOK = '423456789012345678';
const WEBHOOK2 = '433456789012345678';
const TOKEN = 'test-token.payload.signature';
const BASE = 'https://discord.com/api/v9';

// --- API: message search ----------------------------------------------------

test('guildSearchUrl builds the search route and checks the server ID', () => {
  assert.equal(api.guildSearchUrl(GUILD), BASE + '/guilds/' + GUILD + '/messages/search');
  assert.equal(api.guildSearchUrl(GUILD, 'https://ptb.discord.com'), 'https://ptb.discord.com/api/v9/guilds/' + GUILD + '/messages/search');
  assert.throws(() => api.guildSearchUrl('abc'), { message: 'Guild ID is not valid.' });
  assert.throws(() => api.guildSearchUrl(''), { message: 'Guild ID is not valid.' });
});

test('searchGuildMessages sends the filters and flattens the nested rows', async () => {
  let seen = null;
  const result = await api.searchGuildMessages({
    guildId: GUILD,
    token: TOKEN,
    content: 'hello world',
    channelId: CHANNEL,
    authorId: USER,
    has: 'file',
    sort: 'oldest',
    offset: 25,
    limit: 10,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => ({
          total_results: 3,
          messages: [
            [{ id: MESSAGE, channel_id: CHANNEL, content: 'hello world', author: { username: 'bob', global_name: 'Bob' }, timestamp: '2026-12-23T07:00:00.000Z' }],
            [{ id: MESSAGE2, channel_id: CHANNEL, content: 'hello   again', author: { username: 'ann' } }],
            [{ id: MESSAGE, channel_id: CHANNEL, content: 'hello world' }],
          ],
          threads: [{ id: THREAD, name: 'Guide Talk' }, { id: 'bad' }],
        }),
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/messages/search?content=hello%20world&limit=10&offset=25&channel_id=' + CHANNEL + '&author_id=' + USER + '&has=file&sort_by=timestamp&sort_order=asc');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(result.count, 2);
  assert.equal(result.total, 3);
  assert.equal(result.offset, 25);
  assert.equal(result.limit, 10);
  assert.deepEqual(result.messages, [
    { id: MESSAGE, channelId: CHANNEL, author: 'Bob', content: 'hello world', timestamp: '2026-12-23T07:00:00.000Z' },
    { id: MESSAGE2, channelId: CHANNEL, author: 'ann', content: 'hello again', timestamp: '' },
  ]);
  assert.deepEqual(result.threads, [{ id: THREAD, name: 'Guide Talk' }]);
});

test('searchGuildMessages uses newest by default and relevance when asked', async () => {
  const urls = [];
  const fake = async (url) => {
    urls.push(url);
    return { status: 200, headers: {}, json: async () => ({ total_results: 0, messages: [] }) };
  };
  const newest = await api.searchGuildMessages({ guildId: GUILD, token: TOKEN, content: 'gm', fetchImpl: fake });
  assert.equal(newest.ok, true);
  assert.equal(urls[0], BASE + '/guilds/' + GUILD + '/messages/search?content=gm&limit=25&offset=0&sort_by=timestamp&sort_order=desc');
  const relevance = await api.searchGuildMessages({ guildId: GUILD, token: TOKEN, content: 'gm', sort: 'relevance', fetchImpl: fake });
  assert.equal(relevance.ok, true);
  assert.equal(urls[1], BASE + '/guilds/' + GUILD + '/messages/search?content=gm&limit=25&offset=0&sort_by=relevance');
});

test('searchGuildMessages guards bad input and maps every error', async () => {
  const base = { guildId: GUILD, token: TOKEN, content: 'gm' };
  assert.equal((await api.searchGuildMessages({ ...base, guildId: 'abc' })).error, 'Guild ID is not valid.');
  assert.equal((await api.searchGuildMessages({ ...base, token: '' })).error, 'Add a token.');
  assert.equal((await api.searchGuildMessages({ ...base, content: '  ' })).error, 'Add search text.');
  assert.equal((await api.searchGuildMessages({ ...base, content: 'x'.repeat(1025) })).error, 'Search text is over 1024 characters.');
  assert.equal((await api.searchGuildMessages({ ...base, channelId: 'abc' })).error, 'Channel ID is not valid.');
  assert.equal((await api.searchGuildMessages({ ...base, authorId: 'abc' })).error, 'Author ID is not valid.');
  assert.equal((await api.searchGuildMessages({ ...base, has: 'video' })).error, 'Search filter is not valid.');
  assert.equal((await api.searchGuildMessages({ ...base, sort: 'random' })).error, 'Search sort is not valid.');
  assert.equal((await api.searchGuildMessages({ ...base, offset: -1 })).error, 'Search offset must be 0 to 9975.');
  assert.equal((await api.searchGuildMessages({ ...base, offset: 9976 })).error, 'Search offset must be 0 to 9975.');
  assert.equal((await api.searchGuildMessages({ ...base, offset: 1.5 })).error, 'Search offset must be 0 to 9975.');
  const make = (status, body) => api.searchGuildMessages({
    ...base,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to search that server.');
  assert.equal((await make(404, {})).error, 'Server not found.');
  const indexing = await make(202, { code: 110000, message: 'Index not yet available. Try again later', retry_after: 2 });
  assert.equal(indexing.ok, false);
  assert.equal(indexing.indexing, true);
  assert.equal(indexing.retryAfter, 2);
  assert.equal(indexing.error, 'Search index is not ready. Try again in 2 s.');
  const indexingZero = await make(202, { code: 110000, retry_after: 0 });
  assert.equal(indexingZero.error, 'Search index is not ready. Try again in 1 s.');
  const limited = await make(429, { retry_after: 4 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 4);
  assert.equal(limited.error, 'Discord rate limit. Try again in 4 s.');
  assert.equal((await make(400, { message: 'Invalid Form Body' })).error, 'Discord answered 400: Invalid Form Body.');
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  const offline = await api.searchGuildMessages({ ...base, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
  assert.equal(offline.error, 'Network error. Check the connection.');
});

// --- API: archived threads and archive/unarchive ---------------------------

test('archivedThreadsUrl and modifyChannelUrl build the thread routes', () => {
  assert.equal(api.archivedThreadsUrl(CHANNEL), BASE + '/channels/' + CHANNEL + '/threads/archived/public');
  assert.equal(api.modifyChannelUrl(CHANNEL), BASE + '/channels/' + CHANNEL);
  assert.throws(() => api.archivedThreadsUrl('abc'), { message: 'Channel ID is not valid.' });
  assert.throws(() => api.modifyChannelUrl('abc'), { message: 'Channel ID is not valid.' });
});

test('guildArchivedThreads sends limit and before and parses the rows', async () => {
  let seen = null;
  const result = await api.guildArchivedThreads({
    channelId: CHANNEL,
    token: TOKEN,
    limit: 10,
    before: '2026-12-23T00:00:00.000Z',
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => ({
          threads: [
            {
              id: THREAD,
              name: 'Old Talk',
              parent_id: CHANNEL,
              guild_id: GUILD,
              type: 11,
              message_count: 4,
              member_count: 2,
              thread_metadata: {
                archived: true,
                locked: true,
                auto_archive_duration: 1440,
                archive_timestamp: '2026-12-22T00:00:00.000Z',
              },
            },
            { id: 'bad' },
          ],
          members: [{ thread_id: THREAD }],
          has_more: true,
        }),
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/channels/' + CHANNEL + '/threads/archived/public?limit=10&before=2026-12-23T00%3A00%3A00.000Z');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(result.count, 1);
  assert.equal(result.hasMore, true);
  assert.deepEqual(result.threads, [
    {
      id: THREAD,
      name: 'Old Talk',
      parentId: CHANNEL,
      guildId: GUILD,
      type: 11,
      messageCount: 4,
      memberCount: 2,
      archived: true,
      locked: true,
      autoArchive: 1440,
      archiveTimestamp: '2026-12-22T00:00:00.000Z',
      joined: true,
    },
  ]);
  let plainUrl = '';
  const plain = await api.guildArchivedThreads({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async (url) => {
      plainUrl = url;
      return { status: 200, headers: {}, json: async () => ({ threads: [] }) };
    },
  });
  assert.equal(plain.ok, true);
  assert.equal(plainUrl, BASE + '/channels/' + CHANNEL + '/threads/archived/public?limit=25');
  assert.equal(plain.count, 0);
  assert.equal(plain.hasMore, false);
});

test('guildArchivedThreads guards input and maps errors', async () => {
  assert.equal((await api.guildArchivedThreads({ channelId: 'abc', token: TOKEN })).error, 'Channel ID is not valid.');
  assert.equal((await api.guildArchivedThreads({ channelId: CHANNEL, token: '' })).error, 'Add a token.');
  const make = (status, body) => api.guildArchivedThreads({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to read that channel.');
  assert.equal((await make(404, {})).error, 'Channel not found. Check the channel ID.');
  const limited = await make(429, { retry_after: 3 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 3);
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  const offline = await api.guildArchivedThreads({ channelId: CHANNEL, token: TOKEN, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
});

test('setThreadArchived sends a PATCH with the archived flag', async () => {
  const seen = [];
  const fake = async (url, options) => {
    seen.push({ url, options });
    return { status: 200, headers: {}, json: async () => ({ id: THREAD, name: 'Guide Talk', thread_metadata: { archived: true } }) };
  };
  const archived = await api.setThreadArchived({ channelId: THREAD, token: TOKEN, archived: true, fetchImpl: fake });
  assert.equal(archived.ok, true);
  assert.equal(archived.id, THREAD);
  assert.equal(archived.archived, true);
  assert.equal(archived.name, 'Guide Talk');
  const opened = await api.setThreadArchived({ channelId: THREAD, token: TOKEN, archived: false, fetchImpl: fake });
  assert.equal(opened.ok, true);
  assert.equal(opened.archived, false);
  assert.equal(seen[0].url, BASE + '/channels/' + THREAD);
  assert.equal(seen[0].options.method, 'PATCH');
  assert.equal(seen[0].options.headers.Authorization, TOKEN);
  assert.equal(seen[0].options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(seen[0].options.body), { archived: true });
  assert.deepEqual(JSON.parse(seen[1].options.body), { archived: false });
});

test('setThreadArchived guards input and maps errors', async () => {
  assert.equal((await api.setThreadArchived({ channelId: 'abc', token: TOKEN, archived: true })).error, 'Channel ID is not valid.');
  assert.equal((await api.setThreadArchived({ channelId: THREAD, token: '', archived: true })).error, 'Add a token.');
  assert.equal((await api.setThreadArchived({ channelId: THREAD, token: TOKEN, archived: 'yes' })).error, 'Archived must be true or false.');
  assert.equal((await api.setThreadArchived({ channelId: THREAD, token: TOKEN })).error, 'Archived must be true or false.');
  const make = (status, body) => api.setThreadArchived({
    channelId: THREAD,
    token: TOKEN,
    archived: true,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to archive or unarchive that thread.');
  assert.equal((await make(404, {})).error, 'Thread not found. Check the thread ID.');
  const limited = await make(429, { retry_after: 2 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 2);
  assert.equal((await make(400, { code: 50013, message: 'Missing Permissions' })).error, 'Missing permission in that channel.');
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  const offline = await api.setThreadArchived({ channelId: THREAD, token: TOKEN, archived: true, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
});

// --- API: channel webhooks --------------------------------------------------

test('channelWebhooksUrl and webhookUrl build the webhook routes', () => {
  assert.equal(api.channelWebhooksUrl(CHANNEL), BASE + '/channels/' + CHANNEL + '/webhooks');
  assert.equal(api.webhookUrl(WEBHOOK), BASE + '/webhooks/' + WEBHOOK);
  assert.throws(() => api.channelWebhooksUrl('abc'), { message: 'Channel ID is not valid.' });
  assert.throws(() => api.webhookUrl('abc'), { message: 'Webhook ID is not valid.' });
});

test('listWebhooks sends a GET and parses the rows without leaking the token', async () => {
  let seen = null;
  const result = await api.listWebhooks({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => [
          { id: WEBHOOK, type: 1, channel_id: CHANNEL, guild_id: GUILD, name: 'News', token: 'secret-token', avatar: null },
          { id: WEBHOOK2, type: 1, channel_id: CHANNEL, name: 'NoToken' },
          { id: 'bad' },
        ],
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.count, 2);
  assert.equal(seen.url, BASE + '/channels/' + CHANNEL + '/webhooks');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.deepEqual(result.webhooks[0], {
    id: WEBHOOK,
    name: 'News',
    channelId: CHANNEL,
    guildId: GUILD,
    type: 1,
    token: 'secret-token',
    url: BASE + '/webhooks/' + WEBHOOK + '/secret-token',
    avatar: '',
    applicationId: '',
  });
  assert.equal(result.webhooks[1].url, '');
  assert.equal(result.webhooks[1].token, '');
});

test('listWebhooks guards input and maps errors', async () => {
  assert.equal((await api.listWebhooks({ channelId: 'abc', token: TOKEN })).error, 'Channel ID is not valid.');
  assert.equal((await api.listWebhooks({ channelId: CHANNEL, token: '' })).error, 'Add a token.');
  const make = (status, body) => api.listWebhooks({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to read channel webhooks.');
  assert.equal((await make(404, {})).error, 'Channel not found. Check the channel ID.');
  const limited = await make(429, { retry_after: 5 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 5);
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  const offline = await api.listWebhooks({ channelId: CHANNEL, token: TOKEN, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
});

test('createWebhook sends a POST with the name and returns the webhook URL', async () => {
  let seen = null;
  const result = await api.createWebhook({
    channelId: CHANNEL,
    token: TOKEN,
    name: 'News',
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => ({ id: WEBHOOK, name: 'News', channel_id: CHANNEL, guild_id: GUILD, type: 1, token: 'secret-token' }),
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/channels/' + CHANNEL + '/webhooks');
  assert.equal(seen.options.method, 'POST');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(seen.options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(seen.options.body), { name: 'News' });
  assert.equal(result.id, WEBHOOK);
  assert.equal(result.name, 'News');
  assert.equal(result.url, BASE + '/webhooks/' + WEBHOOK + '/secret-token');
  assert.equal(result.webhook.url, result.url);
});

test('createWebhook guards the name and maps errors', async () => {
  assert.equal((await api.createWebhook({ channelId: 'abc', token: TOKEN, name: 'News' })).error, 'Channel ID is not valid.');
  assert.equal((await api.createWebhook({ channelId: CHANNEL, token: '', name: 'News' })).error, 'Add a token.');
  assert.equal((await api.createWebhook({ channelId: CHANNEL, token: TOKEN, name: '  ' })).error, 'Add a webhook name.');
  assert.equal((await api.createWebhook({ channelId: CHANNEL, token: TOKEN, name: 'x'.repeat(81) })).error, 'Webhook name must be 1 to 80 characters.');
  assert.equal((await api.createWebhook({ channelId: CHANNEL, token: TOKEN, name: 'Clyde bot' })).error, 'Webhook name cannot contain clyde or discord.');
  assert.equal((await api.createWebhook({ channelId: CHANNEL, token: TOKEN, name: 'discord news' })).error, 'Webhook name cannot contain clyde or discord.');
  const make = (status, body) => api.createWebhook({
    channelId: CHANNEL,
    token: TOKEN,
    name: 'News',
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to create a webhook.');
  assert.equal((await make(404, {})).error, 'Channel not found. Check the channel ID.');
  assert.equal((await make(400, { message: 'Invalid Form Body' })).error, 'Discord answered 400: Invalid Form Body.');
  const limited = await make(429, { retry_after: 6 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 6);
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  assert.equal((await make(200, {})).error, 'Discord did not return a webhook.');
  const offline = await api.createWebhook({ channelId: CHANNEL, token: TOKEN, name: 'News', fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
});

test('deleteWebhook sends a DELETE and treats an unknown webhook as already gone', async () => {
  let seen = null;
  const result = await api.deleteWebhook({
    webhookId: WEBHOOK,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 204, headers: {}, json: async () => null };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.id, WEBHOOK);
  assert.equal(result.already, undefined);
  assert.equal(seen.url, BASE + '/webhooks/' + WEBHOOK);
  assert.equal(seen.options.method, 'DELETE');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  const gone = await api.deleteWebhook({
    webhookId: WEBHOOK,
    token: TOKEN,
    fetchImpl: async () => ({ status: 404, headers: {}, json: async () => ({ code: 10015, message: 'Unknown Webhook' }) }),
  });
  assert.equal(gone.ok, true);
  assert.equal(gone.already, true);
  assert.equal(gone.id, WEBHOOK);
  assert.equal((await api.deleteWebhook({ webhookId: 'abc', token: TOKEN })).error, 'Webhook ID is not valid.');
  assert.equal((await api.deleteWebhook({ webhookId: WEBHOOK, token: '' })).error, 'Add a token.');
  const make = (status, body) => api.deleteWebhook({
    webhookId: WEBHOOK,
    token: TOKEN,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to delete that webhook.');
  assert.equal((await make(404, {})).error, 'Webhook not found.');
  const limited = await make(429, { retry_after: 7 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 7);
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  const offline = await api.deleteWebhook({ webhookId: WEBHOOK, token: TOKEN, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
});

// --- Panel wiring -----------------------------------------------------------

test('the shell ships the search, webhooks and archived thread controls', () => {
  for (const pin of [
    'id="searchBox"',
    'id="searchHint"',
    'optional · find messages in this channel',
    'id="searchText"',
    'id="searchAuthor"',
    'id="searchHas"',
    'id="searchSort"',
    'id="searchWhole"',
    'data-act="searchMessages"',
    'data-act="searchMore"',
    'id="searchNote"',
    'Search the target channel with a saved token.',
    'id="searchList"',
    'Finds messages in the target channel by text, author or type.',
    'id="webhooksBox"',
    'id="webhooksHint"',
    'optional · create or list channel webhooks',
    'id="webhookNewName"',
    'data-act="createWebhook"',
    'data-act="loadWebhooks"',
    'id="webhooksNote"',
    'Load the channel webhooks with a saved token.',
    'id="webhookList"',
    'Creates or lists the webhooks in the target channel.',
    'data-act="loadArchivedThreads"',
    'id="archivedNote"',
    'Load the archived threads with a saved token.',
    'id="archivedList"',
    'archive closes an active thread; load archived lists closed threads; unarchive opens one again.',
  ]) {
    assert.ok(shell.includes(pin), pin + ' is in the shell');
  }
});

test('the panel wires search, archived threads and webhooks', () => {
  for (const pin of [
    'let searchResults = [];',
    'let searchOffset = 0;',
    'let searchTotal = 0;',
    'let searchThreads = {};',
    'let searchLast = null;',
    'let searchLoaded = false;',
    'let archivedThreads = [];',
    'let archivedLoaded = false;',
    'let webhookList = [];',
    'let webhooksLoaded = false;',
    'let webhookDeleteArmed = \'\';',
    'let webhookDeleteTimer = null;',
    'function paintSearchHint()',
    'function searchForm()',
    'async function searchContext()',
    'function searchChannelLabel(row)',
    'function paintSearch()',
    'async function copyMessageId(id)',
    'async function searchMessages()',
    'async function searchMore()',
    'async function archiveThreadRow(row, button)',
    'async function unarchiveThreadRow(row, button)',
    'function paintArchivedThreads()',
    'async function loadArchivedThreads()',
    'function paintWebhooksHint()',
    'function paintWebhooks()',
    'function useWebhook(row)',
    'function disarmWebhookDelete(button)',
    'function armWebhookDelete(row, button)',
    'async function deleteWebhookRow(row, button)',
    'async function createWebhook()',
    'async function loadWebhooks()',
    "hint = 'optional · find messages in this channel';",
    "hint = 'author ID must be 15 to 22 digits';",
    "hint = 'search text is over 1024 chars';",
    "hint = 'add search text';",
    "hint = 'searches \"' + short + '\" ' + (whole ? 'in the whole server' : 'in this channel');",
    "if (!text) return { error: 'Add search text.' };",
    "if (text.length > 1024) return { error: 'Search text is over 1024 characters.' };",
    "if (author && !C.messageId(author)) return { error: 'Author ID must be 15 to 22 digits.' };",
    "setNotice('Search works in a server channel.', 'bad');",
    "setNotice('Search messages first.');",
    "setNotice('Search offset is too high.');",
    "setNotice('No messages found.');",
    "setNotice('Found ' + searchResults.length + (searchResults.length === 1 ? ' message.' : ' messages.'));",
    "setNotice('Added ' + fresh.length + (fresh.length === 1 ? ' more message.' : ' more messages.'));",
    "setNotice('No more results.');",
    "setNotice('Message ID copied.');",
    "editButton.dataset.act = 'searchEdit';",
    "copyButton.dataset.act = 'copySearchId';",
    "' · no more results.'",
    "' · ' + searchTotal + ' total'",
    "archiveButton.dataset.act = 'archiveThread';",
    "unarchiveButton.dataset.act = 'unarchiveThread';",
    "setNotice('Archived thread #' + (row.name || row.id) + '.');",
    "logEntry('ok', label + ' · archived thread #' + (row.name || row.id) + ' (' + row.id + ')');",
    "setNotice('Unarchived thread #' + (row.name || row.id) + '.');",
    "logEntry('ok', label + ' · unarchived thread #' + (row.name || row.id) + ' (' + row.id + ')');",
    "if (refs.archivedNote) refs.archivedNote.textContent = 'No archived threads.';",
    "if (refs.archivedNote) refs.archivedNote.textContent = 'Add a token in token mode to load archived threads.';",
    "setNotice('Loaded ' + archivedThreads.length + (archivedThreads.length === 1 ? ' archived thread.' : ' archived threads.'));",
    "' · archived ' + row.archiveTimestamp.slice(0, 10)",
    "' · locked'",
    "hint = 'optional · create or list channel webhooks';",
    "hint = 'webhook name is over 80 characters';",
    "hint = 'name cannot contain clyde or discord';",
    "setNotice('Add a webhook name.', 'bad');",
    "setNotice('Webhook name must be 1 to 80 characters.', 'bad');",
    "setNotice('Webhook name cannot contain clyde or discord.', 'bad');",
    "setNotice('Created webhook \"' + result.webhook.name + '\".');",
    "logEntry('ok', label + ' · created webhook ' + result.webhook.id + ' · ' + result.webhook.name);",
    "setNotice('Loaded ' + webhookList.length + (webhookList.length === 1 ? ' webhook.' : ' webhooks.'));",
    "if (refs.webhooksNote) refs.webhooksNote.textContent = 'No channel webhooks.';",
    "if (refs.webhooksNote) refs.webhooksNote.textContent = 'Add a token in token mode to load webhooks.';",
    "setNotice('Press delete again to remove webhook \"' + (row.name || row.id) + '\".');",
    "'Webhook was already gone.'",
    "'Deleted webhook \"' + (row.name || row.id) + '\". The saved webhook URL was cleared.'",
    "setNotice('Webhook \"' + row.name + '\" is the send webhook. Webhook mode is on.');",
    "logEntry('ok', 'Webhook \"' + row.name + '\" set as the send webhook.');",
    "useButton.dataset.act = 'useWebhook';",
    "deleteButton.dataset.act = 'deleteWebhook';",
    "small.textContent = (row.channelId ? 'channel ' + row.channelId + ' · ' : '') + (row.url ? 'token ready · use fills the webhook URL' : 'no token in the reply');",
    "searchBox: $('#searchBox'),",
    "searchHint: $('#searchHint'),",
    "searchList: $('#searchList'),",
    "searchNote: $('#searchNote'),",
    "webhooksBox: $('#webhooksBox'),",
    "webhooksHint: $('#webhooksHint'),",
    "webhookList: $('#webhookList'),",
    "webhooksNote: $('#webhooksNote'),",
    "archivedList: $('#archivedList'),",
    "archivedNote: $('#archivedNote'),",
    "const searchMessagesButton = shell.querySelector('[data-act=\"searchMessages\"]');",
    "const searchMoreButton = shell.querySelector('[data-act=\"searchMore\"]');",
    "const createWebhookButton = shell.querySelector('[data-act=\"createWebhook\"]');",
    "const loadWebhooksButton = shell.querySelector('[data-act=\"loadWebhooks\"]');",
    "const loadArchivedThreadsButton = shell.querySelector('[data-act=\"loadArchivedThreads\"]');",
    "if (field('searchText')) field('searchText').value = '';",
    "if (field('searchAuthor')) field('searchAuthor').value = '';",
    "if (field('searchHas')) field('searchHas').value = '';",
    "if (field('searchSort')) field('searchSort').value = 'newest';",
    "if (field('searchWhole')) field('searchWhole').checked = false;",
    "if (field('webhookNewName')) field('webhookNewName').value = '';",
    "if (refs.searchNote) refs.searchNote.textContent = 'Search the target channel with a saved token.';",
    "if (refs.archivedNote) refs.archivedNote.textContent = 'Load the archived threads with a saved token.';",
    "if (refs.webhooksNote) refs.webhooksNote.textContent = 'Load the channel webhooks with a saved token.';",
    "paintSearchHint();",
    "paintSearch();",
    "paintArchivedThreads();",
    "paintWebhooksHint();",
    "paintWebhooks();",
  ]) {
    assert.ok(ui.includes(pin), pin + ' is in ui.js');
  }
});

// --- Docs, package and built bundle --------------------------------------

test('docs, package and built bundle agree on 1.77.0', () => {
  assert.equal(pkg.version, '1.77.0');
  assert.match(built, /\/\/ @version\s+1.77.0\b/);
  assert.ok(ui.includes("const VERSION = '1.77.0';"));
  assert.match(meta, /\/\/ @version\s+1.77.0\b/);
  assert.match(changelog, /^## 1\.77\.0 /m);
  assert.match(readme, /1\.77\.0/);
  assert.ok(verify.includes('## 82. Message search, archived threads and channel webhooks (1.70.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND128.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.70.0.md')));
  assert.equal(pkg.scripts['test:round128'], 'node tools/round128-check.js');
});

test('the built bundle carries search, archived threads and webhooks', () => {
  for (const pin of [
    'guildSearchUrl',
    'searchGuildMessages',
    'archivedThreadsUrl',
    'modifyChannelUrl',
    'guildArchivedThreads',
    'setThreadArchived',
    'channelWebhooksUrl',
    'webhookUrl',
    'listWebhooks',
    'createWebhook',
    'deleteWebhook',
    'id="searchBox"',
    'id="searchHint"',
    'id="searchText"',
    'id="searchAuthor"',
    'id="searchHas"',
    'id="searchSort"',
    'id="searchWhole"',
    'data-act="searchMessages"',
    'data-act="searchMore"',
    'id="searchList"',
    'id="webhooksBox"',
    'id="webhooksHint"',
    'id="webhookNewName"',
    'data-act="createWebhook"',
    'data-act="loadWebhooks"',
    'id="webhookList"',
    'data-act="loadArchivedThreads"',
    'id="archivedList"',
    "archiveButton.dataset.act = 'archiveThread'",
    "unarchiveButton.dataset.act = 'unarchiveThread'",
    "useButton.dataset.act = 'useWebhook'",
    "deleteButton.dataset.act = 'deleteWebhook'",
    'Search the target channel with a saved token.',
    'Load the channel webhooks with a saved token.',
    'Load the archived threads with a saved token.',
    'Search index is not ready.',
    'No archived threads.',
    'No channel webhooks.',
    'Created webhook ',
    'Archived thread #',
    'Unarchived thread #',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
