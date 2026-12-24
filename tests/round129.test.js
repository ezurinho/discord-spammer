'use strict';

// Round 129: server member search, thread edit and thread members.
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
const USER = '300234059000000001';
const USER2 = '300234059000000002';
const TOKEN = 'test-token.payload.signature';
const BASE = 'https://discord.com/api/v9';

// --- API: server member search ---------------------------------------------

test('guildMembersSearchUrl builds the member search route and checks the server ID', () => {
  assert.equal(api.guildMembersSearchUrl(GUILD), BASE + '/guilds/' + GUILD + '/members/search');
  assert.equal(api.guildMembersSearchUrl(GUILD, 'https://ptb.discord.com'), 'https://ptb.discord.com/api/v9/guilds/' + GUILD + '/members/search');
  assert.throws(() => api.guildMembersSearchUrl('abc'), { message: 'Guild ID is not valid.' });
  assert.throws(() => api.guildMembersSearchUrl(''), { message: 'Guild ID is not valid.' });
});

test('searchGuildMembers sends the query and limit and parses the rows', async () => {
  let seen = null;
  const result = await api.searchGuildMembers({
    guildId: GUILD,
    token: TOKEN,
    query: '  bob ',
    limit: 10,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => ([
          { user: { id: USER, username: 'bob', global_name: 'Bob', bot: false }, nick: 'Bobby', joined_at: '2026-12-01T00:00:00.000Z' },
          { user: { id: USER2, username: 'ann', global_name: 'Ann', bot: true }, nick: null, joined_at: '2026-12-02T00:00:00.000Z' },
          { user: { id: 'bad', username: 'skip' } },
        ]),
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/members/search?query=bob&limit=10');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(result.count, 2);
  assert.deepEqual(result.members, [
    { id: USER, name: 'Bobby', username: 'bob', nick: 'Bobby', bot: false, joinedAt: '2026-12-01T00:00:00.000Z', premiumSince: '', pending: false, flags: 0, flagNames: [] },
    { id: USER2, name: 'Ann', username: 'ann', nick: '', bot: true, joinedAt: '2026-12-02T00:00:00.000Z', premiumSince: '', pending: false, flags: 0, flagNames: [] },
  ]);
});

test('searchGuildMembers uses a default limit and falls back to the username', async () => {
  let seenUrl = '';
  const result = await api.searchGuildMembers({
    guildId: GUILD,
    token: TOKEN,
    query: 'carl',
    fetchImpl: async (url) => {
      seenUrl = url;
      return { status: 200, headers: {}, json: async () => ([{ user: { id: USER, username: 'carl' } }]) };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seenUrl, BASE + '/guilds/' + GUILD + '/members/search?query=carl&limit=25');
  assert.equal(result.members[0].name, 'carl');
  assert.equal(result.members[0].bot, false);
  assert.equal(result.members[0].joinedAt, '');
});

test('searchGuildMembers guards input and maps every error', async () => {
  const base = { guildId: GUILD, token: TOKEN, query: 'bob' };
  assert.equal((await api.searchGuildMembers({ ...base, guildId: 'abc' })).error, 'Guild ID is not valid.');
  assert.equal((await api.searchGuildMembers({ ...base, token: '' })).error, 'Add a token.');
  assert.equal((await api.searchGuildMembers({ ...base, query: '  ' })).error, 'Add a member name to search.');
  assert.equal((await api.searchGuildMembers({ ...base, query: 'x'.repeat(101) })).error, 'Member name is over 100 characters.');
  assert.equal((await api.searchGuildMembers({ ...base, limit: 0 })).error, 'Member limit must be 1 to 100.');
  assert.equal((await api.searchGuildMembers({ ...base, limit: 101 })).error, 'Member limit must be 1 to 100.');
  assert.equal((await api.searchGuildMembers({ ...base, limit: 1.5 })).error, 'Member limit must be 1 to 100.');
  const make = (status, body) => api.searchGuildMembers({
    ...base,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to search members.');
  assert.equal((await make(404, {})).error, 'Server not found.');
  const limited = await make(429, { retry_after: 5 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 5);
  assert.equal(limited.error, 'Discord rate limit. Try again in 5 s.');
  assert.equal((await make(400, { message: 'Invalid Form Body' })).error, 'Discord answered 400: Invalid Form Body.');
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  const offline = await api.searchGuildMembers({ ...base, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
  assert.equal(offline.error, 'Network error. Check the connection.');
});

// --- API: edit thread -------------------------------------------------------

test('editThread sends only the changed fields and parses the reply', async () => {
  const seen = [];
  const fake = async (url, options) => {
    seen.push({ url, options });
    return {
      status: 200,
      headers: {},
      json: async () => ({
        id: THREAD,
        name: 'New Talk',
        rate_limit_per_user: 5,
        thread_metadata: { archived: false, locked: true, auto_archive_duration: 4320 },
      }),
    };
  };
  const result = await api.editThread({ channelId: THREAD, token: TOKEN, name: 'New Talk', locked: true, autoArchive: 4320, slowmode: 5, fetchImpl: fake });
  assert.equal(result.ok, true);
  assert.equal(result.id, THREAD);
  assert.equal(result.name, 'New Talk');
  assert.equal(result.locked, true);
  assert.equal(result.autoArchive, 4320);
  assert.equal(result.slowmode, 5);
  assert.equal(seen[0].url, BASE + '/channels/' + THREAD);
  assert.equal(seen[0].options.method, 'PATCH');
  assert.equal(seen[0].options.headers.Authorization, TOKEN);
  assert.equal(seen[0].options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(seen[0].options.body), { name: 'New Talk', locked: true, auto_archive_duration: 4320, rate_limit_per_user: 5 });
  const rename = await api.editThread({ channelId: THREAD, token: TOKEN, name: 'Only Name', fetchImpl: fake });
  assert.equal(rename.ok, true);
  assert.deepEqual(JSON.parse(seen[1].options.body), { name: 'Only Name' });
});

test('editThread guards input and maps every error', async () => {
  const base = { channelId: THREAD, token: TOKEN, name: 'Talk' };
  assert.equal((await api.editThread({ ...base, channelId: 'abc' })).error, 'Channel ID is not valid.');
  assert.equal((await api.editThread({ ...base, token: '' })).error, 'Add a token.');
  assert.equal((await api.editThread({ ...base, name: '  ' })).error, 'Add a thread name.');
  assert.equal((await api.editThread({ ...base, name: 'x'.repeat(101) })).error, 'Thread name must be 1 to 100 characters.');
  assert.equal((await api.editThread({ ...base, locked: 'yes' })).error, 'Locked must be true or false.');
  assert.equal((await api.editThread({ ...base, autoArchive: 30 })).error, 'Thread archive time must be 60, 1440, 4320 or 10080.');
  assert.equal((await api.editThread({ ...base, slowmode: -1 })).error, 'Slowmode must be 0 to 21600 seconds.');
  assert.equal((await api.editThread({ ...base, slowmode: 21601 })).error, 'Slowmode must be 0 to 21600 seconds.');
  assert.equal((await api.editThread({ ...base, slowmode: 1.5 })).error, 'Slowmode must be 0 to 21600 seconds.');
  assert.equal((await api.editThread({ channelId: THREAD, token: TOKEN })).error, 'Add a thread change first.');
  const make = (status, body) => api.editThread({
    ...base,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to edit that thread.');
  assert.equal((await make(404, {})).error, 'Thread not found. Check the thread ID.');
  const limited = await make(429, { retry_after: 2 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 2);
  assert.equal((await make(400, { message: 'Invalid Form Body' })).error, 'Discord answered 400: Invalid Form Body.');
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  const offline = await api.editThread({ ...base, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
});

test('channelInfo returns thread metadata when the channel is a thread', async () => {
  const thread = await api.channelInfo({
    channelId: THREAD,
    token: TOKEN,
    fetchImpl: async () => ({
      status: 200,
      json: async () => ({
        id: THREAD,
        name: 'Guide Talk',
        type: 11,
        guild_id: GUILD,
        parent_id: CHANNEL,
        rate_limit_per_user: 10,
        thread_metadata: { archived: false, locked: true, auto_archive_duration: 1440, archive_timestamp: '2026-12-22T00:00:00.000Z' },
      }),
    }),
  });
  assert.equal(thread.ok, true);
  assert.equal(thread.slowmode, 10);
  assert.deepEqual(thread.thread, {
    archived: false,
    locked: true,
    autoArchive: 1440,
    archiveTimestamp: '2026-12-22T00:00:00.000Z',
  });
  const plain = await api.channelInfo({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({ status: 200, json: async () => ({ id: CHANNEL, name: 'general', type: 0 }) }),
  });
  assert.equal(plain.ok, true);
  assert.equal(plain.thread, null);
});

// --- API: thread members ----------------------------------------------------

test('threadMembersUrl and threadMemberUrl build the routes and check the IDs', () => {
  assert.equal(api.threadMembersUrl(THREAD), BASE + '/channels/' + THREAD + '/thread-members');
  assert.equal(api.threadMemberUrl(THREAD, USER), BASE + '/channels/' + THREAD + '/thread-members/' + USER);
  assert.throws(() => api.threadMembersUrl('abc'), { message: 'Channel ID is not valid.' });
  assert.throws(() => api.threadMemberUrl('abc', USER), { message: 'Channel ID is not valid.' });
  assert.throws(() => api.threadMemberUrl(THREAD, 'abc'), { message: 'User ID is not valid.' });
});

test('listThreadMembers asks for member details and parses the rows', async () => {
  let seen = null;
  const result = await api.listThreadMembers({
    channelId: THREAD,
    token: TOKEN,
    limit: 50,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => ([
          { id: THREAD, user_id: USER, join_timestamp: '2026-12-20T00:00:00.000Z', flags: 1, member: { nick: 'Bobby', user: { username: 'bob', global_name: 'Bob', bot: false } } },
          { id: THREAD, user_id: USER2, join_timestamp: '2026-12-21T00:00:00.000Z', flags: 0, member: { user: { username: 'ann', bot: true } } },
          { id: THREAD, user_id: 'bad' },
        ]),
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/channels/' + THREAD + '/thread-members?with_member=true&limit=50');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(result.count, 2);
  assert.deepEqual(result.members, [
    { id: USER, name: 'Bobby', username: 'bob', nick: 'Bobby', bot: false, joinedAt: '2026-12-20T00:00:00.000Z', flags: 1 },
    { id: USER2, name: 'ann', username: 'ann', nick: '', bot: true, joinedAt: '2026-12-21T00:00:00.000Z', flags: 0 },
  ]);
});

test('listThreadMembers uses a default limit and falls back to the user ID', async () => {
  let seenUrl = '';
  const result = await api.listThreadMembers({
    channelId: THREAD,
    token: TOKEN,
    fetchImpl: async (url) => {
      seenUrl = url;
      return { status: 200, headers: {}, json: async () => ([{ user_id: USER }]) };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seenUrl, BASE + '/channels/' + THREAD + '/thread-members?with_member=true&limit=100');
  assert.equal(result.members[0].name, 'user ' + USER);
  assert.equal(result.members[0].joinedAt, '');
});

test('listThreadMembers guards input and maps every error', async () => {
  const base = { channelId: THREAD, token: TOKEN };
  assert.equal((await api.listThreadMembers({ ...base, channelId: 'abc' })).error, 'Channel ID is not valid.');
  assert.equal((await api.listThreadMembers({ ...base, token: '' })).error, 'Add a token.');
  assert.equal((await api.listThreadMembers({ ...base, limit: 0 })).error, 'Member limit must be 1 to 100.');
  assert.equal((await api.listThreadMembers({ ...base, limit: 101 })).error, 'Member limit must be 1 to 100.');
  const make = (status, body) => api.listThreadMembers({
    ...base,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to read thread members.');
  assert.equal((await make(404, {})).error, 'Thread not found. Check the thread ID.');
  const limited = await make(429, { retry_after: 3 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 3);
  assert.equal((await make(400, { message: 'Invalid Form Body' })).error, 'Discord answered 400: Invalid Form Body.');
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  const offline = await api.listThreadMembers({ ...base, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
});

test('addThreadMember sends a PUT and returns the IDs', async () => {
  let seen = null;
  const result = await api.addThreadMember({
    channelId: THREAD,
    userId: USER,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 204, headers: {}, json: async () => null };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.channelId, THREAD);
  assert.equal(result.userId, USER);
  assert.equal(seen.url, BASE + '/channels/' + THREAD + '/thread-members/' + USER);
  assert.equal(seen.options.method, 'PUT');
  assert.equal(seen.options.headers.Authorization, TOKEN);
});

test('addThreadMember guards input and maps every error', async () => {
  const base = { channelId: THREAD, userId: USER, token: TOKEN };
  assert.equal((await api.addThreadMember({ ...base, channelId: 'abc' })).error, 'Channel ID is not valid.');
  assert.equal((await api.addThreadMember({ ...base, userId: 'abc' })).error, 'User ID is not valid.');
  assert.equal((await api.addThreadMember({ ...base, token: '' })).error, 'Add a token.');
  const make = (status, body) => api.addThreadMember({
    ...base,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to add that member to the thread.');
  assert.equal((await make(404, {})).error, 'Thread or user not found.');
  const limited = await make(429, { retry_after: 4 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 4);
  assert.equal((await make(400, { message: 'Invalid Form Body' })).error, 'Discord answered 400: Invalid Form Body.');
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  const offline = await api.addThreadMember({ ...base, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
});

test('removeThreadMember sends a DELETE and returns the IDs', async () => {
  let seen = null;
  const result = await api.removeThreadMember({
    channelId: THREAD,
    userId: USER,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 204, headers: {}, json: async () => null };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.channelId, THREAD);
  assert.equal(result.userId, USER);
  assert.equal(seen.url, BASE + '/channels/' + THREAD + '/thread-members/' + USER);
  assert.equal(seen.options.method, 'DELETE');
  assert.equal(seen.options.headers.Authorization, TOKEN);
});

test('removeThreadMember guards input and maps every error', async () => {
  const base = { channelId: THREAD, userId: USER, token: TOKEN };
  assert.equal((await api.removeThreadMember({ ...base, channelId: 'abc' })).error, 'Channel ID is not valid.');
  assert.equal((await api.removeThreadMember({ ...base, userId: 'abc' })).error, 'User ID is not valid.');
  assert.equal((await api.removeThreadMember({ ...base, token: '' })).error, 'Add a token.');
  const make = (status, body) => api.removeThreadMember({
    ...base,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to remove that member from the thread.');
  assert.equal((await make(404, {})).error, 'Thread or member not found.');
  const limited = await make(429, { retry_after: 6 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 6);
  assert.equal((await make(400, { message: 'Invalid Form Body' })).error, 'Discord answered 400: Invalid Form Body.');
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  const offline = await api.removeThreadMember({ ...base, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
});

// --- Panel wiring -----------------------------------------------------------

test('the shell ships the members fold and the thread edit and member controls', () => {
  for (const pin of [
    'id="membersBox"',
    'id="membersHint"',
    'optional · find or list server members',
    'id="memberQuery"',
    'data-act="searchMembers"',
    'id="membersNote"',
    'Search the server members with a saved token.',
    'id="memberList"',
    'mention adds &lt;@ID&gt; to the message box.',
    'id="threadEditName"',
    'id="threadEditArchive"',
    'id="threadEditSlow"',
    'id="threadEditLocked"',
    'data-act="loadThreadInfo"',
    'data-act="saveThreadInfo"',
    'id="threadEditHint"',
    'optional · rename, lock or set slowmode',
    'id="threadEditNote"',
    'Load the target thread to edit it.',
    'id="threadMemberUser"',
    'data-act="loadThreadMembers"',
    'data-act="addThreadMember"',
    'id="threadMembersHint"',
    'optional · list, add, load or remove thread members',
    'id="threadMembersNote"',
    'Load the thread members with a saved token.',
    'id="threadMemberList"',
    'edit thread changes the name, lock, archive time or slowmode; load members lists who is in the thread, load member reads one user, add member adds one user and remove removes one.',
  ]) {
    assert.ok(shell.includes(pin), pin + ' is in the shell');
  }
});

test('the panel wires member search, thread edit and thread members', () => {
  for (const pin of [
    'let threadEditLoaded = null;',
    'let threadMembers = [];',
    'let threadMembersLoaded = false;',
    'let threadMemberArmed = \'\';',
    'let threadMemberTimer = null;',
    'let memberResults = [];',
    'let membersLoaded = false;',
    'function paintMembersHint()',
    'function paintMembers()',
    'async function copyUserId(id)',
    'function insertMention(member)',
    'async function searchMembers()',
    'function threadArchiveLabel(value)',
    'function paintThreadEditHint()',
    'async function loadThreadInfo()',
    'async function saveThreadInfo()',
    'function paintThreadMembersHint()',
    'function paintThreadMembers()',
    'function disarmThreadMember(button)',
    'function armThreadMember(row, button)',
    'async function removeThreadMemberRow(row, button)',
    'async function loadThreadMembers()',
    'async function addThreadMember()',
    "hint = 'optional · find or list server members';",
    "hint = 'name is over 100 characters';",
    "hint = 'searches \"' + short + '\" in this server';",
    "setNotice('Add a member name to search.', 'bad');",
    "setNotice('Member name is over 100 characters.', 'bad');",
    "setNotice('Search works in a server channel.', 'bad');",
    "setNotice('No members found.');",
    "setNotice('Found ' + memberResults.length + (memberResults.length === 1 ? ' member.' : ' members.'));",
    "setNotice('User ID copied.');",
    "setNotice('Mention @' + (member.name || member.id) + ' added.');",
    "copyButton.dataset.act = 'copyMemberId';",
    "mentionButton.dataset.act = 'mentionMember';",
    "hint = 'optional · rename, lock or set slowmode';",
    "changes.push('renames to \"' + short + '\"');",
    "changes.push(locked ? 'locks the thread' : 'unlocks the thread');",
    "changes.push('archive after ' + threadArchiveLabel(archive));",
    "changes.push('slowmode ' + slow + ' s');",
    "hint = changes.length ? changes.join(' · ') : 'no changes yet';",
    "setNotice('Add a token in token mode to load the thread.', 'bad');",
    "setNotice('This channel is not a thread.', 'bad');",
    "setNotice('Thread loaded.');",
    "setNotice('Load the thread first.', 'bad');",
    "setNotice('Load the thread again. The channel changed.', 'bad');",
    "setNotice('Add a thread name.', 'bad');",
    "setNotice('Thread name must be 1 to 100 characters.', 'bad');",
    "setNotice('Thread archive time must be 60, 1440, 4320 or 10080.', 'bad');",
    "setNotice('Slowmode must be 0 to 21600 seconds.', 'bad');",
    "setNotice('Nothing changed.');",
    "setNotice('Thread updated.');",
    "logEntry('ok', label + ' · updated thread #' + nextName + ' (' + targetId + ')');",
    "hint = 'optional · list, add, load or remove thread members';",
    "hint = C.messageId(raw) ? 'adds or loads user ' + raw : 'user ID must be 15 to 22 digits';",
    "setNotice('Press remove again to remove @' + (row.name || row.id) + ' from the thread.');",
    "setNotice('Removed @' + (row.name || row.id) + ' from the thread.');",
    "logEntry('ok', label + ' · removed thread member @' + (row.name || row.id) + ' (' + row.id + ')');",
    "setNotice('Add a token in token mode to load thread members.', 'bad');",
    "setNotice('Use a thread ID in the channel field first.', 'bad');",
    "setNotice('No thread members.');",
    "setNotice('Loaded ' + threadMembers.length + (threadMembers.length === 1 ? ' thread member.' : ' thread members.'));",
    "setNotice('User ID must be 15 to 22 digits.', 'bad');",
    "setNotice('Added user ' + userId + ' to the thread.');",
    "logEntry('ok', label + ' · added thread member ' + userId);",
    "removeButton.dataset.act = 'removeThreadMember';",
    "membersBox: $('#membersBox'),",
    "membersHint: $('#membersHint'),",
    "memberList: $('#memberList'),",
    "membersNote: $('#membersNote'),",
    "threadEditHint: $('#threadEditHint'),",
    "threadEditNote: $('#threadEditNote'),",
    "threadMemberList: $('#threadMemberList'),",
    "threadMembersHint: $('#threadMembersHint'),",
    "threadMembersNote: $('#threadMembersNote'),",
    "const searchMembersButton = shell.querySelector('[data-act=\"searchMembers\"]');",
    "const loadThreadInfoButton = shell.querySelector('[data-act=\"loadThreadInfo\"]');",
    "const saveThreadInfoButton = shell.querySelector('[data-act=\"saveThreadInfo\"]');",
    "const loadThreadMembersButton = shell.querySelector('[data-act=\"loadThreadMembers\"]');",
    "const addThreadMemberButton = shell.querySelector('[data-act=\"addThreadMember\"]');",
    "if (field('memberQuery')) field('memberQuery').value = '';",
    "if (field('threadEditName')) field('threadEditName').value = '';",
    "if (field('threadEditLocked')) field('threadEditLocked').checked = false;",
    "if (field('threadEditArchive')) field('threadEditArchive').value = '';",
    "if (field('threadEditSlow')) field('threadEditSlow').value = '0';",
    "if (field('threadMemberUser')) field('threadMemberUser').value = '';",
    "if (refs.membersNote) refs.membersNote.textContent = 'Search the server members with a saved token.';",
    "if (refs.threadEditNote) refs.threadEditNote.textContent = 'Load the target thread to edit it.';",
    "if (refs.threadMembersNote) refs.threadMembersNote.textContent = 'Load the thread members with a saved token.';",
    "paintMembersHint();",
    "paintMembers();",
    "paintThreadEditHint();",
    "paintThreadMembersHint();",
    "paintThreadMembers();",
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
  assert.ok(verify.includes('## 83. Server member search, thread edit and thread members (1.71.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND129.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.71.0.md')));
  assert.equal(pkg.scripts['test:round129'], 'node tools/round129-check.js');
});

test('the built bundle carries member search, thread edit and thread members', () => {
  for (const pin of [
    'guildMembersSearchUrl',
    'searchGuildMembers',
    'editThread',
    'threadMembersUrl',
    'threadMemberUrl',
    'listThreadMembers',
    'addThreadMember',
    'removeThreadMember',
    'id="membersBox"',
    'id="membersHint"',
    'id="memberQuery"',
    'data-act="searchMembers"',
    'id="memberList"',
    'id="threadEditName"',
    'id="threadEditArchive"',
    'id="threadEditSlow"',
    'id="threadEditLocked"',
    'data-act="loadThreadInfo"',
    'data-act="saveThreadInfo"',
    'id="threadEditHint"',
    'id="threadEditNote"',
    'id="threadMemberUser"',
    'data-act="loadThreadMembers"',
    'data-act="addThreadMember"',
    'id="threadMembersHint"',
    'id="threadMembersNote"',
    'id="threadMemberList"',
    "copyButton.dataset.act = 'copyMemberId'",
    "mentionButton.dataset.act = 'mentionMember'",
    "removeButton.dataset.act = 'removeThreadMember'",
    'Search the server members with a saved token.',
    'Load the target thread to edit it.',
    'Load the thread members with a saved token.',
    'This channel is not a thread.',
    'Thread updated.',
    'No thread members.',
    'Added user ',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
