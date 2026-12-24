'use strict';

// Round 131: channel edit, role member counts, permission checks and member lookup.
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
const ROLE = '423456789012345678';
const USER = '300234059000000001';
const TOKEN = 'test-token.payload.signature';
const BASE = 'https://discord.com/api/v9';

// --- API: member lookup by ID ----------------------------------------------

test('guildMemberUrl builds the member route and checks both IDs', () => {
  assert.equal(api.guildMemberUrl(GUILD, USER), BASE + '/guilds/' + GUILD + '/members/' + USER);
  assert.equal(api.guildMemberUrl(GUILD, USER, 'https://ptb.discord.com'), 'https://ptb.discord.com/api/v9/guilds/' + GUILD + '/members/' + USER);
  assert.throws(() => api.guildMemberUrl('abc', USER), { message: 'Guild ID is not valid.' });
  assert.throws(() => api.guildMemberUrl(GUILD, 'abc'), { message: 'User ID is not valid.' });
});

test('guildMember sends a GET and parses one member', async () => {
  let seen = null;
  const result = await api.guildMember({
    guildId: GUILD,
    userId: USER,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => ({
          user: { id: USER, username: 'bob', global_name: 'Bob', bot: false },
          nick: 'Bobby',
          joined_at: '2026-12-20T10:00:00.000Z',
        }),
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/members/' + USER);
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.deepEqual(result.member, {
    id: USER,
    name: 'Bobby',
    username: 'bob',
    nick: 'Bobby',
    bot: false,
    joinedAt: '2026-12-20T10:00:00.000Z',
    premiumSince: '',
    pending: false,
    flags: 0,
    flagNames: [],
  });
});

test('guildMember guards input and maps every error', async () => {
  assert.equal((await api.guildMember({ guildId: 'abc', userId: USER, token: TOKEN })).error, 'Guild ID is not valid.');
  assert.equal((await api.guildMember({ guildId: GUILD, userId: 'abc', token: TOKEN })).error, 'User ID is not valid.');
  assert.equal((await api.guildMember({ guildId: GUILD, userId: USER, token: '' })).error, 'Add a token.');
  const make = (status, body) => api.guildMember({
    guildId: GUILD,
    userId: USER,
    token: TOKEN,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to read members.');
  assert.equal((await make(404, {})).error, 'Member not found. Check the user ID.');
  const limited = await make(429, { retry_after: 2 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 2);
  assert.equal((await make(400, { message: 'Invalid Form Body' })).error, 'Discord answered 400: Invalid Form Body.');
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  const offline = await api.guildMember({ guildId: GUILD, userId: USER, token: TOKEN, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
});

// --- API: role member counts -----------------------------------------------

test('guildRoleMemberCountsUrl builds the counts route and checks the server ID', () => {
  assert.equal(api.guildRoleMemberCountsUrl(GUILD), BASE + '/guilds/' + GUILD + '/roles/member-counts');
  assert.equal(api.guildRoleMemberCountsUrl(GUILD, 'https://ptb.discord.com'), 'https://ptb.discord.com/api/v9/guilds/' + GUILD + '/roles/member-counts');
  assert.throws(() => api.guildRoleMemberCountsUrl('abc'), { message: 'Guild ID is not valid.' });
});

test('guildRoleMemberCounts sends a GET and parses the map', async () => {
  let seen = null;
  const result = await api.guildRoleMemberCounts({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => ({ [ROLE]: 12, '433456789012345678': 0, bad: 5, '523456789012345678': '3' }),
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/roles/member-counts');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(result.count, 3);
  assert.deepEqual(result.counts, { [ROLE]: 12, '433456789012345678': 0, '523456789012345678': 3 });
});

test('guildRoleMemberCounts guards input and maps every error', async () => {
  assert.equal((await api.guildRoleMemberCounts({ guildId: 'abc', token: TOKEN })).error, 'Guild ID is not valid.');
  assert.equal((await api.guildRoleMemberCounts({ guildId: GUILD, token: '' })).error, 'Add a token.');
  const make = (status, body) => api.guildRoleMemberCounts({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to read role counts.');
  assert.equal((await make(404, {})).error, 'Server not found.');
  const limited = await make(429, { retry_after: 5 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 5);
  assert.equal((await make(400, { message: 'Invalid Form Body' })).error, 'Discord answered 400: Invalid Form Body.');
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  const offline = await api.guildRoleMemberCounts({ guildId: GUILD, token: TOKEN, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
});

// --- API: permission checks ------------------------------------------------

test('permission URLs build the four routes and check IDs', () => {
  assert.equal(api.guildMemberPermissionsUrl(GUILD, USER), BASE + '/guilds/' + GUILD + '/permissions/member/' + USER);
  assert.equal(api.guildRolePermissionsUrl(GUILD, ROLE), BASE + '/guilds/' + GUILD + '/permissions/role/' + ROLE);
  assert.equal(api.channelMemberPermissionsUrl(CHANNEL, USER), BASE + '/channels/' + CHANNEL + '/permissions/member/' + USER);
  assert.equal(api.channelRolePermissionsUrl(CHANNEL, ROLE), BASE + '/channels/' + CHANNEL + '/permissions/role/' + ROLE);
  assert.equal(api.channelRolePermissionsUrl(CHANNEL, ROLE, 'https://ptb.discord.com'), 'https://ptb.discord.com/api/v9/channels/' + CHANNEL + '/permissions/role/' + ROLE);
  assert.throws(() => api.guildMemberPermissionsUrl('abc', USER), { message: 'Guild ID is not valid.' });
  assert.throws(() => api.guildMemberPermissionsUrl(GUILD, 'abc'), { message: 'User ID is not valid.' });
  assert.throws(() => api.guildRolePermissionsUrl(GUILD, 'abc'), { message: 'Role ID is not valid.' });
  assert.throws(() => api.channelMemberPermissionsUrl('abc', USER), { message: 'Channel ID is not valid.' });
  assert.throws(() => api.channelRolePermissionsUrl(CHANNEL, 'abc'), { message: 'Role ID is not valid.' });
});

test('permissionNames turns the bitfield into readable names', () => {
  assert.deepEqual(api.permissionNames('0'), []);
  assert.deepEqual(api.permissionNames('abc'), []);
  assert.deepEqual(api.permissionNames('1024'), ['VIEW_CHANNEL']);
  assert.deepEqual(api.permissionNames('3072'), ['VIEW_CHANNEL', 'SEND_MESSAGES']);
  assert.deepEqual(api.permissionNames('8'), ['ADMINISTRATOR']);
  assert.deepEqual(api.permissionNames(String(2 ** 51)), ['PIN_MESSAGES']);
  assert.deepEqual(api.permissionNames(String(2 ** 52)), ['BYPASS_SLOWMODE']);
  assert.equal(api.PERMISSION_FLAGS.length, 52);
});

test('checkPermissions sends channel and guild checks and parses the bits', async () => {
  let seen = null;
  const channel = await api.checkPermissions({
    target: 'member',
    scope: 'channel',
    id: USER,
    channelId: CHANNEL,
    implicit: false,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ permissions: '1024' }) };
    },
  });
  assert.equal(channel.ok, true);
  assert.equal(seen.url, BASE + '/channels/' + CHANNEL + '/permissions/member/' + USER + '?implicit=false');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(channel.raw, '1024');
  assert.deepEqual(channel.names, ['VIEW_CHANNEL']);
  assert.deepEqual(channel.labels, ['View Channel']);
  assert.equal(channel.count, 1);
  assert.equal(channel.admin, false);
  let plainUrl = '';
  const guild = await api.checkPermissions({
    target: 'role',
    scope: 'guild',
    id: ROLE,
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: async (url) => {
      plainUrl = url;
      return { status: 200, headers: {}, json: async () => ({ permissions: '8' }) };
    },
  });
  assert.equal(guild.ok, true);
  assert.equal(plainUrl, BASE + '/guilds/' + GUILD + '/permissions/role/' + ROLE);
  assert.equal(guild.admin, true);
  assert.deepEqual(guild.names, ['ADMINISTRATOR']);
  const roleChannel = await api.checkPermissions({
    target: 'role',
    scope: 'channel',
    id: ROLE,
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async (url) => {
      plainUrl = url;
      return { status: 200, headers: {}, json: async () => ({ permissions: '0' }) };
    },
  });
  assert.equal(roleChannel.ok, true);
  assert.equal(plainUrl, BASE + '/channels/' + CHANNEL + '/permissions/role/' + ROLE);
  assert.equal(roleChannel.count, 0);
});

test('checkPermissions guards input and maps every error', async () => {
  const base = { target: 'member', scope: 'channel', id: USER, channelId: CHANNEL, token: TOKEN };
  assert.equal((await api.checkPermissions({ ...base, target: 'bot' })).error, 'Target must be member or role.');
  assert.equal((await api.checkPermissions({ ...base, scope: 'dm' })).error, 'Scope must be channel or guild.');
  assert.equal((await api.checkPermissions({ ...base, id: 'abc' })).error, 'User ID is not valid.');
  assert.equal((await api.checkPermissions({ ...base, target: 'role', id: 'abc' })).error, 'Role ID is not valid.');
  assert.equal((await api.checkPermissions({ ...base, channelId: 'abc' })).error, 'Channel ID is not valid.');
  assert.equal((await api.checkPermissions({ ...base, scope: 'guild', guildId: 'abc' })).error, 'Guild ID is not valid.');
  assert.equal((await api.checkPermissions({ ...base, token: '' })).error, 'Add a token.');
  const make = (status, body) => api.checkPermissions({
    ...base,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to check permissions there.');
  assert.equal((await make(404, {})).error, 'Not found. Check the ID.');
  const limited = await make(429, { retry_after: 6 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 6);
  assert.equal((await make(400, { message: 'Invalid Form Body' })).error, 'Discord answered 400: Invalid Form Body.');
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  assert.equal((await make(200, {})).error, 'Discord sent no permission bits.');
  const offline = await api.checkPermissions({ ...base, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
});

// --- API: channel edit -----------------------------------------------------

test('getChannel sends a GET and keeps the full topic', async () => {
  const topic = 'x'.repeat(1024);
  let seen = null;
  const result = await api.getChannel({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => ({
          id: CHANNEL,
          name: 'general',
          type: 0,
          guild_id: GUILD,
          parent_id: '999999999999999999',
          topic,
          nsfw: true,
          rate_limit_per_user: 15,
          flags: 0,
        }),
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/channels/' + CHANNEL);
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(result.id, CHANNEL);
  assert.equal(result.name, 'general');
  assert.equal(result.guildId, GUILD);
  assert.equal(result.topic, topic);
  assert.equal(result.topic.length, 1024);
  assert.equal(result.nsfw, true);
  assert.equal(result.slowmode, 15);
  assert.equal(result.direct, false);
});

test('getChannel guards input and maps every error', async () => {
  assert.equal((await api.getChannel({ channelId: 'abc', token: TOKEN })).error, 'Channel ID is not valid.');
  assert.equal((await api.getChannel({ channelId: CHANNEL, token: '' })).error, 'Add a token.');
  const make = (status, body) => api.getChannel({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to read that channel.');
  assert.equal((await make(404, {})).error, 'Channel not found. Check the channel ID.');
  const limited = await make(429, { retry_after: 7 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 7);
  assert.equal((await make(400, { message: 'Invalid Form Body' })).error, 'Discord answered 400: Invalid Form Body.');
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  const offline = await api.getChannel({ channelId: CHANNEL, token: TOKEN, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
});

test('editChannel sends only changed fields and parses the reply', async () => {
  let seen = null;
  const result = await api.editChannel({
    channelId: CHANNEL,
    token: TOKEN,
    name: ' news ',
    topic: ' fresh topic ',
    nsfw: true,
    slowmode: 10,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => ({
          id: CHANNEL,
          name: 'news',
          topic: 'fresh topic',
          nsfw: true,
          rate_limit_per_user: 10,
        }),
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/channels/' + CHANNEL);
  assert.equal(seen.options.method, 'PATCH');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(seen.options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(seen.options.body), {
    name: 'news',
    topic: 'fresh topic',
    nsfw: true,
    rate_limit_per_user: 10,
  });
  assert.equal(result.id, CHANNEL);
  assert.equal(result.name, 'news');
  assert.equal(result.topic, 'fresh topic');
  assert.equal(result.nsfw, true);
  assert.equal(result.slowmode, 10);
  const onlyName = await api.editChannel({
    channelId: CHANNEL,
    token: TOKEN,
    name: 'news',
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ id: CHANNEL, name: 'news' }) };
    },
  });
  assert.equal(onlyName.ok, true);
  assert.deepEqual(JSON.parse(seen.options.body), { name: 'news' });
  assert.equal(onlyName.topic, '');
  assert.equal(onlyName.nsfw, false);
  assert.equal(onlyName.slowmode, 0);
});

test('editChannel guards input and maps every error', async () => {
  assert.equal((await api.editChannel({ channelId: 'abc', token: TOKEN, name: 'x' })).error, 'Channel ID is not valid.');
  assert.equal((await api.editChannel({ channelId: CHANNEL, token: '', name: 'x' })).error, 'Add a token.');
  assert.equal((await api.editChannel({ channelId: CHANNEL, token: TOKEN, name: '   ' })).error, 'Add a channel name.');
  assert.equal((await api.editChannel({ channelId: CHANNEL, token: TOKEN, name: 'x'.repeat(101) })).error, 'Channel name must be 1 to 100 characters.');
  assert.equal((await api.editChannel({ channelId: CHANNEL, token: TOKEN, topic: 'x'.repeat(1025) })).error, 'Topic must be 0 to 1024 characters.');
  assert.equal((await api.editChannel({ channelId: CHANNEL, token: TOKEN, nsfw: 'yes' })).error, 'NSFW must be true or false.');
  assert.equal((await api.editChannel({ channelId: CHANNEL, token: TOKEN, slowmode: 21601 })).error, 'Slowmode must be 0 to 21600 seconds.');
  assert.equal((await api.editChannel({ channelId: CHANNEL, token: TOKEN, slowmode: 1.5 })).error, 'Slowmode must be 0 to 21600 seconds.');
  assert.equal((await api.editChannel({ channelId: CHANNEL, token: TOKEN })).error, 'Add a channel change first.');
  const make = (status, body) => api.editChannel({
    channelId: CHANNEL,
    token: TOKEN,
    name: 'news',
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to edit that channel.');
  assert.equal((await make(404, {})).error, 'Channel not found. Check the channel ID.');
  const limited = await make(429, { retry_after: 8 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 8);
  assert.equal((await make(400, { message: 'Invalid Form Body' })).error, 'Discord answered 400: Invalid Form Body.');
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  const offline = await api.editChannel({ channelId: CHANNEL, token: TOKEN, name: 'news', fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
});

// --- Panel wiring ----------------------------------------------------------

test('the shell ships channel edit, perms, role counts and member lookup', () => {
  for (const pin of [
    'id="channelEditBox"',
    'id="channelEditHint"',
    'optional · rename, topic, slowmode or nsfw',
    'id="channelEditName"',
    'id="channelEditTopic"',
    'id="channelEditSlow"',
    'id="channelEditNsfw"',
    'data-act="loadChannelEdit"',
    'data-act="saveChannelEdit"',
    'id="channelEditNote"',
    'Load the target channel to edit it.',
    'Needs Manage Channels.',
    'id="permsBox"',
    'id="permsHint"',
    'optional · check member or role permissions',
    'id="permsTarget"',
    'id="permsScope"',
    'id="permsId"',
    'id="permsImplicit"',
    'data-act="checkPermissions"',
    'id="permsNote"',
    'Check a member or role with a saved token.',
    'id="permsList"',
    'Uses the new permission endpoints.',
    'data-act="loadRoleCounts"',
    'load counts shows how many members have each role.',
    'id="memberLookupId"',
    'data-act="findMember"',
    'Finds server members by name or nickname, or by user ID.',
  ]) {
    assert.ok(shell.includes(pin), pin + ' is in the shell');
  }
});

test('the panel wires channel edit, perms, role counts and member lookup', () => {
  for (const pin of [
    'let roleCounts = null;',
    'let channelEditLoaded = null;',
    'let permsResult = null;',
    'function paintChannelEditHint()',
    'async function loadChannelEdit()',
    'async function saveChannelEdit()',
    'function paintPermissionsHint()',
    'function paintPermissions()',
    'async function checkPermissions()',
    'async function findMember()',
    'async function loadRoleCounts()',
    "setNotice('Add a token in token mode to load role counts.', 'bad');",
    "setNotice('Loaded role counts.');",
    "setNotice('No role counts found.');",
    "logEntry('ok', label + ' · loaded role counts');",
    "setNotice('Add a token in token mode to load the channel.', 'bad');",
    "setNotice('Channel edit works in a server channel.', 'bad');",
    "setNotice('Channel loaded.');",
    "setNotice('Channel updated.');",
    "setNotice('Load the channel first.', 'bad');",
    "setNotice('Add a channel name.', 'bad');",
    "setNotice('Channel name must be 1 to 100 characters.', 'bad');",
    "setNotice('Topic must be 0 to 1024 characters.', 'bad');",
    "setNotice('Slowmode must be 0 to 21600 seconds.', 'bad');",
    "setNotice('Nothing changed.');",
    "setNotice('Add a token in token mode to check permissions.', 'bad');",
    "setNotice('Add a user or role ID.', 'bad');",
    "const message = target === 'role' ? 'Role ID must be 15 to 22 digits.' : 'User ID must be 15 to 22 digits.';",
    "setNotice(message, 'bad');",
    "setNotice('User ID must be 15 to 22 digits.', 'bad');",
    "setNotice('Permissions work in a server channel.', 'bad');",
    "setNotice('No permissions.');",
    "setNotice('Found ' + result.count + (result.count === 1 ? ' permission.' : ' permissions.'));",
    "setNotice('Add a token in token mode to find a member.', 'bad');",
    "setNotice('Add a user ID to find.', 'bad');",
    "setNotice('Found @' + (result.member.name || result.member.username || result.member.id) + '.');",
    "logEntry('ok', label + ' · found member ' + result.member.id);",
    "if (refs.rolesNote) refs.rolesNote.textContent = 'Add a token in token mode to load role counts.';",
    "if (refs.channelEditNote) refs.channelEditNote.textContent = 'Load the target channel to edit it.';",
    "if (refs.permsNote) refs.permsNote.textContent = 'Check a member or role with a saved token.';",
    "channelEditHint: $('#channelEditHint'),",
    "channelEditNote: $('#channelEditNote'),",
    "permsBox: $('#permsBox'),",
    "permsHint: $('#permsHint'),",
    "permsList: $('#permsList'),",
    "permsNote: $('#permsNote'),",
    "const loadRoleCountsButton = shell.querySelector('[data-act=\"loadRoleCounts\"]');",
    "const loadChannelEditButton = shell.querySelector('[data-act=\"loadChannelEdit\"]');",
    "const saveChannelEditButton = shell.querySelector('[data-act=\"saveChannelEdit\"]');",
    "const checkPermissionsButton = shell.querySelector('[data-act=\"checkPermissions\"]');",
    "const findMemberButton = shell.querySelector('[data-act=\"findMember\"]');",
    "if (field('channelEditName')) field('channelEditName').value = '';",
    "if (field('channelEditTopic')) field('channelEditTopic').value = '';",
    "if (field('channelEditSlow')) field('channelEditSlow').value = '0';",
    "if (field('channelEditNsfw')) field('channelEditNsfw').checked = false;",
    "if (field('permsTarget')) field('permsTarget').value = 'member';",
    "if (field('permsScope')) field('permsScope').value = 'channel';",
    "if (field('permsId')) field('permsId').value = '';",
    "if (field('permsImplicit')) field('permsImplicit').checked = false;",
    "if (field('memberLookupId')) field('memberLookupId').value = '';",
    "roleCounts = null;",
    "channelEditLoaded = null;",
    "permsResult = null;",
    "paintChannelEditHint();",
    "paintPermissionsHint();",
    "paintPermissions();",
    "roleCounts[row.id]",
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
  assert.ok(verify.includes('## 85. Channel edit, role counts, permission checks and member lookup (1.73.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND131.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.73.0.md')));
  assert.equal(pkg.scripts['test:round131'], 'node tools/round131-check.js');
});

test('the built bundle carries channel edit, perms, role counts and member lookup', () => {
  for (const pin of [
    'guildMemberUrl',
    'guildMember',
    'guildRoleMemberCountsUrl',
    'guildRoleMemberCounts',
    'guildMemberPermissionsUrl',
    'guildRolePermissionsUrl',
    'channelMemberPermissionsUrl',
    'channelRolePermissionsUrl',
    'permissionNames',
    'checkPermissions',
    'getChannel',
    'editChannel',
    'id="channelEditBox"',
    'id="channelEditHint"',
    'data-act="loadChannelEdit"',
    'data-act="saveChannelEdit"',
    'id="permsBox"',
    'id="permsHint"',
    'data-act="checkPermissions"',
    'id="permsList"',
    'data-act="loadRoleCounts"',
    'id="memberLookupId"',
    'data-act="findMember"',
    'Load the target channel to edit it.',
    'Check a member or role with a saved token.',
    'Channel edit works in a server channel.',
    'Permissions work in a server channel.',
    'No permissions.',
    'Loaded role counts.',
    'Channel updated.',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
