'use strict';

// Round 130: server roles, private archived threads and search filters.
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
const ROLE = '423456789012345678';
const ROLE2 = '433456789012345678';
const USER = '300234059000000001';
const TOKEN = 'test-token.payload.signature';
const BASE = 'https://discord.com/api/v9';

// --- API: server roles ------------------------------------------------------

test('guildRolesUrl builds the roles route and checks the server ID', () => {
  assert.equal(api.guildRolesUrl(GUILD), BASE + '/guilds/' + GUILD + '/roles');
  assert.equal(api.guildRolesUrl(GUILD, 'https://ptb.discord.com'), 'https://ptb.discord.com/api/v9/guilds/' + GUILD + '/roles');
  assert.throws(() => api.guildRolesUrl('abc'), { message: 'Guild ID is not valid.' });
  assert.throws(() => api.guildRolesUrl(''), { message: 'Guild ID is not valid.' });
});

test('guildRoles sends a GET and parses the role rows', async () => {
  let seen = null;
  const result = await api.guildRoles({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => ([
          { id: GUILD, name: '@everyone', color: 0, position: 0, managed: false, mentionable: false },
          { id: ROLE, name: 'Mods', color: 16711680, position: 5, managed: true, mentionable: true },
          { id: ROLE2, name: 'News', color: 0, position: 2 },
          { id: 'bad', name: 'skip' },
        ]),
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/roles');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(result.count, 3);
  const plain = { primaryColor: null, secondaryColor: null, tertiaryColor: null };
  assert.deepEqual(result.roles, [
    { id: GUILD, name: '@everyone', color: 0, colors: plain, hoist: false, icon: '', unicodeEmoji: '', mentionable: false, permissions: '0', position: 0, managed: false, everyone: true },
    { id: ROLE, name: 'Mods', color: 16711680, colors: plain, hoist: false, icon: '', unicodeEmoji: '', mentionable: true, permissions: '0', position: 5, managed: true, everyone: false },
    { id: ROLE2, name: 'News', color: 0, colors: plain, hoist: false, icon: '', unicodeEmoji: '', mentionable: false, permissions: '0', position: 2, managed: false, everyone: false },
  ]);
});

test('guildRoles guards input and maps every error', async () => {
  assert.equal((await api.guildRoles({ guildId: 'abc', token: TOKEN })).error, 'Guild ID is not valid.');
  assert.equal((await api.guildRoles({ guildId: GUILD, token: '' })).error, 'Add a token.');
  const make = (status, body) => api.guildRoles({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to read roles.');
  assert.equal((await make(404, {})).error, 'Server not found.');
  const limited = await make(429, { retry_after: 3 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 3);
  assert.equal(limited.error, 'Discord rate limit. Try again in 3 s.');
  assert.equal((await make(400, { message: 'Invalid Form Body' })).error, 'Discord answered 400: Invalid Form Body.');
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  const offline = await api.guildRoles({ guildId: GUILD, token: TOKEN, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
  assert.equal(offline.error, 'Network error. Check the connection.');
});

// --- API: private archived threads -----------------------------------------

test('privateArchivedThreadsUrl builds the private archived route', () => {
  assert.equal(api.privateArchivedThreadsUrl(CHANNEL), BASE + '/channels/' + CHANNEL + '/users/@me/threads/archived/private');
  assert.equal(api.privateArchivedThreadsUrl(CHANNEL, 'https://ptb.discord.com'), 'https://ptb.discord.com/api/v9/channels/' + CHANNEL + '/users/@me/threads/archived/private');
  assert.throws(() => api.privateArchivedThreadsUrl('abc'), { message: 'Channel ID is not valid.' });
});

test('guildPrivateArchivedThreads sends limit and before and parses the rows', async () => {
  let seen = null;
  const result = await api.guildPrivateArchivedThreads({
    channelId: CHANNEL,
    token: TOKEN,
    limit: 10,
    before: THREAD,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => ({
          threads: [
            {
              id: THREAD,
              name: 'Secret Talk',
              parent_id: CHANNEL,
              guild_id: GUILD,
              type: 12,
              message_count: 2,
              member_count: 3,
              thread_metadata: {
                archived: true,
                locked: false,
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
  assert.equal(seen.url, BASE + '/channels/' + CHANNEL + '/users/@me/threads/archived/private?limit=10&before=' + THREAD);
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(result.count, 1);
  assert.equal(result.hasMore, true);
  assert.deepEqual(result.threads, [
    {
      id: THREAD,
      name: 'Secret Talk',
      parentId: CHANNEL,
      guildId: GUILD,
      type: 12,
      messageCount: 2,
      memberCount: 3,
      archived: true,
      locked: false,
      autoArchive: 1440,
      archiveTimestamp: '2026-12-22T00:00:00.000Z',
      joined: true,
    },
  ]);
  let plainUrl = '';
  const plain = await api.guildPrivateArchivedThreads({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async (url) => {
      plainUrl = url;
      return { status: 200, headers: {}, json: async () => ({ threads: [] }) };
    },
  });
  assert.equal(plain.ok, true);
  assert.equal(plainUrl, BASE + '/channels/' + CHANNEL + '/users/@me/threads/archived/private?limit=25');
  assert.equal(plain.count, 0);
  assert.equal(plain.hasMore, false);
});

test('guildPrivateArchivedThreads guards input and maps every error', async () => {
  assert.equal((await api.guildPrivateArchivedThreads({ channelId: 'abc', token: TOKEN })).error, 'Channel ID is not valid.');
  assert.equal((await api.guildPrivateArchivedThreads({ channelId: CHANNEL, token: '' })).error, 'Add a token.');
  assert.equal((await api.guildPrivateArchivedThreads({ channelId: CHANNEL, token: TOKEN, before: 'abc' })).error, 'Before ID is not valid.');
  const make = (status, body) => api.guildPrivateArchivedThreads({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to read that channel.');
  assert.equal((await make(404, {})).error, 'Channel not found. Check the channel ID.');
  const limited = await make(429, { retry_after: 4 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 4);
  assert.equal((await make(400, { message: 'Invalid Form Body' })).error, 'Discord answered 400: Invalid Form Body.');
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  const offline = await api.guildPrivateArchivedThreads({ channelId: CHANNEL, token: TOKEN, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
});

// --- API: search filters ---------------------------------------------------

test('searchGuildMessages sends pinned, mention and mentionRole filters', async () => {
  let seen = null;
  const result = await api.searchGuildMessages({
    guildId: GUILD,
    token: TOKEN,
    content: 'hello',
    channelId: CHANNEL,
    authorId: USER,
    has: 'file',
    pinned: 'true',
    mention: USER,
    mentionRole: ROLE,
    sort: 'newest',
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ total_results: 0, messages: [] }) };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/messages/search?content=hello&limit=25&offset=0&channel_id=' + CHANNEL + '&author_id=' + USER + '&has=file&pinned=true&mentions=' + USER + '&mentions_role_id=' + ROLE + '&sort_by=timestamp&sort_order=desc');
  const notPinned = await api.searchGuildMessages({
    guildId: GUILD,
    token: TOKEN,
    content: 'hello',
    pinned: 'false',
    fetchImpl: async (url) => {
      seen = { url };
      return { status: 200, headers: {}, json: async () => ({ total_results: 0, messages: [] }) };
    },
  });
  assert.equal(notPinned.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/messages/search?content=hello&limit=25&offset=0&pinned=false&sort_by=timestamp&sort_order=desc');
});

test('searchGuildMessages guards bad pinned, mention and role IDs', async () => {
  const base = { guildId: GUILD, token: TOKEN, content: 'hello' };
  assert.equal((await api.searchGuildMessages({ ...base, pinned: 'maybe' })).error, 'Pinned filter is not valid.');
  assert.equal((await api.searchGuildMessages({ ...base, mention: 'abc' })).error, 'Mention ID is not valid.');
  assert.equal((await api.searchGuildMessages({ ...base, mentionRole: 'abc' })).error, 'Role ID is not valid.');
});

// --- Panel wiring -----------------------------------------------------------

test('the shell ships the roles fold, private archived controls and search filters', () => {
  for (const pin of [
    'id="rolesBox"',
    'id="rolesHint"',
    'optional · list, edit, move, colors and icons',
    'data-act="loadRoles"',
    'id="rolesNote"',
    'Load the server roles with a saved token.',
    'id="roleList"',
    'mention adds &lt;@&amp;ID&gt; to the message box.',
    'id="searchPinned"',
    'id="searchMention"',
    'id="searchMentionRole"',
    'pinned and mention filters narrow the list.',
    'data-act="loadPrivateArchivedThreads"',
    'id="privateArchivedNote"',
    'Load your private archived threads with a saved token.',
    'id="privateArchivedList"',
    'load private archived lists your private closed threads.',
  ]) {
    assert.ok(shell.includes(pin), pin + ' is in the shell');
  }
});

test('the panel wires roles, private archived threads and search filters', () => {
  for (const pin of [
    'let privateArchivedThreads = [];',
    'let privateArchivedLoaded = false;',
    'let roleList = [];',
    'let rolesLoaded = false;',
    'function paintRoles()',
    'async function copyRoleId(id)',
    'function insertRoleMention(role)',
    'async function loadRoles()',
    'function paintPrivateArchivedThreads()',
    'async function loadPrivateArchivedThreads()',
    "hint = 'mention ID must be 15 to 22 digits';",
    "hint = 'role ID must be 15 to 22 digits';",
    "if (pinned === 'true') hint += ' · pinned';",
    "else if (pinned === 'false') hint += ' · not pinned';",
    "if (mention) hint += ' · mentions ' + mention;",
    "if (mentionRole) hint += ' · role ' + mentionRole;",
    "if (mention && !C.messageId(mention)) return { error: 'Mention ID must be 15 to 22 digits.' };",
    "if (mentionRole && !C.messageId(mentionRole)) return { error: 'Role ID must be 15 to 22 digits.' };",
    "if (pinned && pinned !== 'true' && pinned !== 'false') return { error: 'Pinned filter is not valid.' };",
    "pinned: form.pinned,",
    "mention: form.mention,",
    "mentionRole: form.mentionRole,",
    "pinned: searchLast.pinned,",
    "mention: searchLast.mention,",
    "mentionRole: searchLast.mentionRole,",
    "setNotice('Role ID copied.');",
    "setNotice('Role @' + (role.name || role.id) + ' added.');",
    "copyButton.dataset.act = 'copyRoleId';",
    "mentionButton.dataset.act = 'mentionRole';",
    "setNotice('Add a token in token mode to load roles.', 'bad');",
    "setNotice('Roles work in a server channel.', 'bad');",
    "setNotice('No roles found.');",
    "setNotice('Loaded ' + roleList.length + (roleList.length === 1 ? ' role.' : ' roles.'));",
    "logEntry('ok', label + ' · loaded ' + roleList.length + (roleList.length === 1 ? ' role' : ' roles'));",
    "setNotice('Add a token in token mode to load private archived threads.', 'bad');",
    "setNotice('No private archived threads.');",
    "setNotice('Loaded ' + privateArchivedThreads.length + (privateArchivedThreads.length === 1 ? ' private archived thread.' : ' private archived threads.'));",
    "if (row.private) {",
    "privateArchivedThreads = privateArchivedThreads.filter((item) => item.id !== row.id);",
    "paintPrivateArchivedThreads();",
    "refs.privateArchivedNote.textContent = privateArchivedThreads.length",
    "' · private'",
    "rolesBox: $('#rolesBox'),",
    "rolesHint: $('#rolesHint'),",
    "roleList: $('#roleList'),",
    "rolesNote: $('#rolesNote'),",
    "privateArchivedList: $('#privateArchivedList'),",
    "privateArchivedNote: $('#privateArchivedNote'),",
    "const loadRolesButton = shell.querySelector('[data-act=\"loadRoles\"]');",
    "const loadPrivateArchivedThreadsButton = shell.querySelector('[data-act=\"loadPrivateArchivedThreads\"]');",
    "if (field('searchPinned')) field('searchPinned').value = '';",
    "if (field('searchMention')) field('searchMention').value = '';",
    "if (field('searchMentionRole')) field('searchMentionRole').value = '';",
    "if (refs.privateArchivedNote) refs.privateArchivedNote.textContent = 'Load your private archived threads with a saved token.';",
    "if (refs.rolesNote) refs.rolesNote.textContent = 'Load the server roles with a saved token.';",
    "paintPrivateArchivedThreads();",
    "paintRoles();",
  ]) {
    assert.ok(ui.includes(pin), pin + ' is in ui.js');
  }
});

// --- Docs, package and built bundle --------------------------------------

test('docs, package and built bundle agree on 1.82.0', () => {
  assert.equal(pkg.version, '1.82.0');
  assert.match(built, /\/\/ @version\s+1.82.0\b/);
  assert.ok(ui.includes("const VERSION = '1.82.0';"));
  assert.match(meta, /\/\/ @version\s+1.82.0\b/);
  assert.match(changelog, /^## 1\.82\.0 /m);
  assert.match(readme, /1\.82\.0/);
  assert.ok(verify.includes('## 84. Server roles, private archived threads and search filters (1.72.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND130.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.72.0.md')));
  assert.equal(pkg.scripts['test:round130'], 'node tools/round130-check.js');
});

test('the built bundle carries roles, private archived threads and search filters', () => {
  for (const pin of [
    'guildRolesUrl',
    'guildRoles',
    'privateArchivedThreadsUrl',
    'guildPrivateArchivedThreads',
    'id="rolesBox"',
    'id="rolesHint"',
    'data-act="loadRoles"',
    'id="roleList"',
    'id="searchPinned"',
    'id="searchMention"',
    'id="searchMentionRole"',
    'data-act="loadPrivateArchivedThreads"',
    'id="privateArchivedNote"',
    'id="privateArchivedList"',
    "copyButton.dataset.act = 'copyRoleId'",
    "mentionButton.dataset.act = 'mentionRole'",
    'Load the server roles with a saved token.',
    'Load your private archived threads with a saved token.',
    'Roles work in a server channel.',
    'No roles found.',
    'No private archived threads.',
    'Pinned filter is not valid.',
    'Mention ID is not valid.',
    'Role ID is not valid.',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
