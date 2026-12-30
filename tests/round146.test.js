'use strict';

// Round 146: create group DM, user connections, add member, delete server
// and the random range token.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const api = require('../src/api.js');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');
const meta = fs.readFileSync(path.join(root, 'discord-spammer.meta.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const verify = fs.readFileSync(path.join(root, 'docs', 'VERIFY.md'), 'utf8');

const BASE = 'https://discord.com/api/v9';
const GUILD = '111111111111111111';
const CHANNEL = '123456789012345678';
const USER = '300234059000000001';
const USER2 = '300234059000000002';
const ROLE = '444444444444444441';
const ROLE2 = '444444444444444442';
const TOKEN = 'test-token.payload.signature';

const fixed = (value) => () => value;

function mockFetch(status, body, seen) {
  return async (url, options) => {
    if (seen) {
      seen.url = url;
      seen.options = options;
    }
    return { status, headers: {}, json: async () => body };
  };
}

// --- API: create group DM --------------------------------------------------

test('groupDmTokens and cleanGroupDmNicks check the form side', () => {
  assert.deepEqual(api.groupDmTokens(null), []);
  assert.deepEqual(api.groupDmTokens('a\nb, a  c'), ['a', 'b', 'c']);
  assert.deepEqual(api.groupDmTokens(['a', 'a', 'b']), ['a', 'b']);
  assert.deepEqual(api.cleanGroupDmTokens('one\ntwo'), ['one', 'two']);
  assert.throws(() => api.cleanGroupDmTokens('  '), { message: 'Add at least one access token.' });
  assert.throws(() => api.cleanGroupDmTokens(Array.from({ length: 10 }, (_, i) => 't' + i)), { message: 'Use up to 9 access tokens.' });
  assert.equal(api.cleanGroupDmTokens(Array.from({ length: 10 }, (_, i) => (i === 9 ? 't0' : 't' + i))).length, 9);
  assert.equal(api.GROUP_DM_TOKENS_MAX, 9);
  assert.equal(api.GROUP_DM_NICKS_MAX, 9);
  assert.deepEqual(api.cleanGroupDmNicks(''), {});
  assert.deepEqual(api.cleanGroupDmNicks(null), {});
  assert.deepEqual(
    api.cleanGroupDmNicks(USER + ': pal\n\n' + USER2 + ': bob'),
    { [USER]: 'pal', [USER2]: 'bob' },
  );
  assert.throws(() => api.cleanGroupDmNicks('no colon'), { message: 'Nick line 1 needs USER ID: NICK.' });
  assert.throws(() => api.cleanGroupDmNicks('bad: pal'), { message: 'Nick line 1 has a bad user ID.' });
  assert.throws(() => api.cleanGroupDmNicks(USER + ': '), { message: 'Nick line 1 needs a nick.' });
  assert.throws(() => api.cleanGroupDmNicks(USER + ': ' + 'n'.repeat(101)), { message: 'Nick line 1 is over 100 characters.' });
  const many = Array.from({ length: 10 }, (_, i) => USER + ': nick' + i).join('\n');
  assert.throws(() => api.cleanGroupDmNicks(many), { message: 'Use up to 9 nicks.' });
});

test('createGroupDm sends a POST with tokens and optional nicks', async () => {
  const seen = {};
  const result = await api.createGroupDm({
    accessTokens: 'tok-one\n tok-two ',
    nicks: USER + ': pal',
    token: TOKEN,
    fetchImpl: mockFetch(200, {
      id: CHANNEL,
      type: 3,
      name: 'Squad',
      recipients: [{ id: USER, username: 'ana', global_name: 'Ana' }, { id: USER2, username: 'bob' }],
    }, seen),
  });
  assert.equal(seen.url, BASE + '/users/@me/channels');
  assert.equal(seen.options.method, 'POST');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.deepEqual(JSON.parse(seen.options.body), {
    access_tokens: ['tok-one', 'tok-two'],
    nicks: { [USER]: 'pal' },
  });
  assert.equal(result.ok, true);
  assert.equal(result.channelId, CHANNEL);
  assert.equal(result.type, 3);
  assert.equal(result.name, 'Squad');
  assert.equal(result.recipientCount, 2);
  assert.equal(result.recipients[0].name, 'Ana');
  const plainSeen = {};
  const plain = await api.createGroupDm({
    accessTokens: ['tok-one', 'tok-two'],
    token: TOKEN,
    fetchImpl: mockFetch(200, { id: CHANNEL, type: 3, recipients: [{ id: USER, username: 'ana' }] }, plainSeen),
  });
  assert.deepEqual(JSON.parse(plainSeen.options.body), { access_tokens: ['tok-one', 'tok-two'] });
  assert.equal(plain.ok, true);
  const noFetch = async () => { throw new Error('no request expected'); };
  assert.deepEqual(await api.createGroupDm({ accessTokens: '', token: TOKEN, fetchImpl: noFetch }), { ok: false, error: 'Add at least one access token.' });
  assert.deepEqual(await api.createGroupDm({ accessTokens: 'a', nicks: 'bad', token: TOKEN, fetchImpl: noFetch }), { ok: false, error: 'Nick line 1 needs USER ID: NICK.' });
  assert.deepEqual(await api.createGroupDm({ accessTokens: 'a', token: TOKEN, fetchImpl: mockFetch(403, {}) }), { ok: false, status: 403, error: 'No permission to create a group DM with those tokens.' });
  assert.deepEqual(await api.createGroupDm({ accessTokens: 'a', token: TOKEN, fetchImpl: mockFetch(404, {}) }), { ok: false, status: 404, error: 'User not found.' });
  assert.deepEqual(await api.createGroupDm({ accessTokens: 'a', token: TOKEN, fetchImpl: mockFetch(401, {}) }), { ok: false, status: 401, error: 'Token expired or invalid.' });
  assert.deepEqual(await api.createGroupDm({ accessTokens: 'a', token: TOKEN, fetchImpl: mockFetch(200, {}) }), { ok: false, error: 'Discord did not return a group DM.' });
});

// --- API: user connections ------------------------------------------------

test('connectionFromJson reads the connection flags', () => {
  assert.deepEqual(api.connectionFromJson({
    id: 'steam-1',
    name: 'ezur',
    type: 'steam',
    verified: true,
    friend_sync: true,
    show_activity: false,
    two_way_link: true,
    visibility: 1,
    revoked: false,
    integrations: [{ id: 'app-1' }, 'app-2'],
  }), {
    id: 'steam-1',
    name: 'ezur',
    type: 'steam',
    verified: true,
    friendSync: true,
    showActivity: false,
    twoWayLink: true,
    revoked: false,
    visibility: 1,
    integrations: ['app-1', 'app-2'],
  });
  assert.deepEqual(api.connectionFromJson(null), {
    id: '',
    name: '',
    type: '',
    verified: false,
    friendSync: false,
    showActivity: false,
    twoWayLink: false,
    revoked: false,
    visibility: 0,
    integrations: [],
  });
  assert.deepEqual(api.connectionFromJson({ id: 'gh', type: 'github', visibility: '1' }).integrations, []);
  assert.equal(api.connectionFromJson({ id: 'gh', visibility: '1' }).visibility, 1);
});

test('listUserConnections sends a GET and maps errors', async () => {
  const seen = {};
  const result = await api.listUserConnections({
    token: TOKEN,
    fetchImpl: mockFetch(200, [
      { id: 'steam-1', name: 'ezur', type: 'steam', verified: true, visibility: 1 },
      { id: 'gh', name: 'ezur', type: 'github', friend_sync: true },
      {},
    ], seen),
  });
  assert.equal(seen.url, BASE + '/users/@me/connections');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(result.ok, true);
  assert.equal(result.count, 2);
  assert.equal(result.connections[0].type, 'steam');
  assert.equal(result.connections[0].verified, true);
  assert.equal(result.connections[1].friendSync, true);
  const noFetch = async () => { throw new Error('no request expected'); };
  assert.deepEqual(await api.listUserConnections({ token: '', fetchImpl: noFetch }), { ok: false, error: 'Add a token.' });
  assert.deepEqual(await api.listUserConnections({ token: TOKEN, fetchImpl: mockFetch(403, {}) }), { ok: false, status: 403, error: 'No permission to read your connections.' });
  assert.deepEqual(await api.listUserConnections({ token: TOKEN, fetchImpl: mockFetch(404, {}) }), { ok: false, status: 404, error: 'User not found.' });
  assert.deepEqual(await api.listUserConnections({ token: TOKEN, fetchImpl: mockFetch(401, {}) }), { ok: false, status: 401, error: 'Token expired or invalid.' });
  assert.deepEqual(await api.listUserConnections({ token: TOKEN, fetchImpl: mockFetch(200, []) }), { ok: true, connections: [], count: 0 });
});

// --- API: add member -------------------------------------------------------

test('addGuildMember sends a PUT with the access token and options', async () => {
  const seen = {};
  const full = await api.addGuildMember({
    guildId: GUILD,
    userId: USER,
    accessToken: 'secret-access',
    nick: 'Pal',
    roles: ROLE + ', ' + ROLE2 + ' ' + ROLE,
    mute: true,
    deaf: true,
    token: TOKEN,
    fetchImpl: mockFetch(201, { user: { id: USER } }, seen),
  });
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/members/' + USER);
  assert.equal(seen.options.method, 'PUT');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(seen.options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(seen.options.body), {
    access_token: 'secret-access',
    nick: 'Pal',
    roles: [ROLE, ROLE2],
    mute: true,
    deaf: true,
  });
  assert.deepEqual(full, { ok: true, guildId: GUILD, userId: USER, roles: 2, nick: 'Pal' });
  const plainSeen = {};
  const plain = await api.addGuildMember({
    guildId: GUILD,
    userId: USER,
    accessToken: 'secret-access',
    token: TOKEN,
    fetchImpl: mockFetch(204, null, plainSeen),
  });
  assert.deepEqual(JSON.parse(plainSeen.options.body), { access_token: 'secret-access' });
  assert.deepEqual(plain, { ok: true, guildId: GUILD, userId: USER, roles: 0, nick: '' });
  const noFetch = async () => { throw new Error('no request expected'); };
  assert.deepEqual(await api.addGuildMember({ guildId: 'bad', userId: USER, accessToken: 'a', token: TOKEN, fetchImpl: noFetch }), { ok: false, error: 'Guild ID is not valid.' });
  assert.deepEqual(await api.addGuildMember({ guildId: GUILD, userId: 'bad', accessToken: 'a', token: TOKEN, fetchImpl: noFetch }), { ok: false, error: 'User ID is not valid.' });
  assert.deepEqual(await api.addGuildMember({ guildId: GUILD, userId: USER, token: TOKEN, fetchImpl: noFetch }), { ok: false, error: 'Add the user access token first.' });
  assert.deepEqual(await api.addGuildMember({ guildId: GUILD, userId: USER, accessToken: 'a', nick: 'n'.repeat(33), token: TOKEN, fetchImpl: noFetch }), { ok: false, error: 'Nick must be 32 characters or less.' });
  assert.deepEqual(await api.addGuildMember({ guildId: GUILD, userId: USER, accessToken: 'a', roles: 'bad', token: TOKEN, fetchImpl: noFetch }), { ok: false, error: 'Role IDs must be 15 to 22 digits.' });
  const manyRoles = Array.from({ length: 101 }, (_, i) => String(400000000000000000n + BigInt(i))).join(',');
  assert.deepEqual(await api.addGuildMember({ guildId: GUILD, userId: USER, accessToken: 'a', roles: manyRoles, token: TOKEN, fetchImpl: noFetch }), { ok: false, error: 'Use up to 100 role IDs.' });
  assert.deepEqual(await api.addGuildMember({ guildId: GUILD, userId: USER, accessToken: 'a', token: TOKEN, fetchImpl: mockFetch(403, {}) }), { ok: false, status: 403, error: 'No permission to add that member.' });
  assert.deepEqual(await api.addGuildMember({ guildId: GUILD, userId: USER, accessToken: 'a', token: TOKEN, fetchImpl: mockFetch(404, {}) }), { ok: false, status: 404, error: 'Server or user not found.' });
  assert.deepEqual(await api.addGuildMember({ guildId: GUILD, userId: USER, accessToken: 'a', token: TOKEN, fetchImpl: mockFetch(401, {}) }), { ok: false, status: 401, error: 'Token expired or invalid.' });
  assert.equal(api.GUILD_MEMBER_ROLES_MAX, 100);
});

// --- API: delete server ----------------------------------------------------

test('deleteGuild sends a DELETE and maps errors', async () => {
  const seen = {};
  const result = await api.deleteGuild({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(204, null, seen) });
  assert.equal(seen.url, BASE + '/guilds/' + GUILD);
  assert.equal(seen.options.method, 'DELETE');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(seen.options.body, undefined);
  assert.deepEqual(result, { ok: true, guildId: GUILD });
  const noFetch = async () => { throw new Error('no request expected'); };
  assert.deepEqual(await api.deleteGuild({ guildId: 'bad', token: TOKEN, fetchImpl: noFetch }), { ok: false, error: 'Guild ID is not valid.' });
  assert.deepEqual(await api.deleteGuild({ guildId: GUILD, token: '', fetchImpl: noFetch }), { ok: false, error: 'Add a token.' });
  assert.deepEqual(await api.deleteGuild({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(403, {}) }), { ok: false, status: 403, error: 'Only the server owner can delete a server.' });
  assert.deepEqual(await api.deleteGuild({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(404, {}) }), { ok: false, status: 404, error: 'Server not found.' });
  assert.deepEqual(await api.deleteGuild({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(401, {}) }), { ok: false, status: 401, error: 'Token expired or invalid.' });
});

// --- Core: random range token ----------------------------------------------

test('renderTemplate fills {random:min-max} ranges and keeps old tokens', () => {
  assert.equal(core.renderTemplate('{random:1-6}', {}, fixed(0)), '1');
  assert.equal(core.renderTemplate('{random:1-6}', {}, fixed(0.5)), '4');
  assert.equal(core.renderTemplate('{random:1-6}', {}, fixed(0.999999)), '6');
  assert.equal(core.renderTemplate('{random:10-20}', {}, fixed(0.5)), '15');
  assert.equal(core.renderTemplate('{random:0-1}', {}, fixed(0)), '0');
  assert.equal(core.renderTemplate('roll {random:1-6} #{n}', { index: 2 }, fixed(0)), 'roll 1 #3');
  assert.equal(core.renderTemplate('{random:1-6}', {}, fixed(1)), '6');
  assert.equal(core.renderTemplate('{random:1-6}', {}, fixed(-1)), '1');
  assert.equal(core.renderTemplate('{random:1-6}', {}, fixed(Number.NaN)), '1');
  assert.equal(core.renderTemplate('{random:6-1}', {}, fixed(0)), '1000');
  assert.equal(core.renderTemplate('{random:abc}', {}, fixed(0)), '1000');
  assert.equal(core.renderTemplate('{random:1-1000000000}', {}, fixed(0)), '1000');
  assert.equal(core.renderTemplate('{random}', {}, fixed(0)), '1000');
  assert.equal(core.renderTemplate('{random}', {}, fixed(0.999999)), '9999');
  assert.equal(core.renderMessage('{random:1-6} @everyone', {}, fixed(0)), '1 @ everyone');
});

// --- Panel wiring and built bundle -----------------------------------------

test('the shell ships the new groups and the range button', () => {
  for (const pin of [
    'id="groupDmTokens"',
    'id="groupDmNicks"',
    'id="createGroupDmNote"',
    'data-act="createGroupDm"',
    'create group DM',
    'one per line · 1–9 · never saved',
    'USER ID: NICK per line',
    'id="connectionList"',
    'id="connectionsNote"',
    'data-act="loadConnections"',
    'load connections',
    'id="memberAddUser"',
    'id="memberAddToken"',
    'id="memberAddNick"',
    'id="memberAddRoles"',
    'id="memberAddMute"',
    'id="memberAddDeaf"',
    'id="memberAddNote"',
    'data-act="addMember"',
    'add member',
    'id="deleteServerNote"',
    'data-act="deleteServer"',
    'delete server',
    'danger zone',
    'data-token="{random:1-6}"',
    '>range</button>',
    'create group DM opens a new group DM with 1 to 9 access tokens and optional nicks',
    'load connections lists the connected accounts on this account',
    'add member adds a user to the server with an access token that has the guilds.join scope',
    'delete server removes the whole server after a second press; only the owner can do this',
  ]) {
    assert.ok(shell.includes(pin), pin + ' is in the shell');
  }
});

test('the panel wires the new tools and clears their secrets', () => {
  for (const fn of [
    'createGroupDm',
    'paintConnections',
    'loadConnections',
    'addMember',
    'disarmDeleteServer',
    'deleteServer',
  ]) {
    assert.ok(ui.includes('function ' + fn + '('), fn + ' is in ui.js');
  }
  for (const pin of [
    "const result = await API.createGroupDm({ accessTokens, nicks, token: apiState.token, origin: apiOrigin() });",
    "const text = 'Created group DM ' + result.channelId + ' with ' + result.recipientCount + (result.recipientCount === 1 ? ' recipient.' : ' recipients.');",
    "if (field('groupDmTokens')) field('groupDmTokens').value = '';",
    "if (field('groupDmNicks')) field('groupDmNicks').value = '';",
    "logEntry('ok', 'user · created group DM ' + result.channelId + ' with ' + result.recipientCount + ' recipients');",
    "const result = await API.listUserConnections({ token: apiState.token, origin: apiOrigin() });",
    "const text = result.count ? 'Loaded ' + result.count + (result.count === 1 ? ' connection.' : ' connections.') : 'No connections.';",
    "copy.addEventListener('click', () => copyRowValue(row.id, 'Connection ID'));",
    "if (row.verified) bits.push('verified');",
    "if (row.visibility === 1) bits.push('visible');",
    "if (row.friendSync) bits.push('friend sync');",
    "if (row.showActivity) bits.push('activity');",
    "if (row.twoWayLink) bits.push('two-way');",
    "if (row.revoked) bits.push('revoked');",
    "const result = await API.addGuildMember({",
    "if (field('memberAddToken')) field('memberAddToken').value = '';",
    "const text = 'Added user ' + userId + ' to the server'",
    "logEntry('ok', 'server · added member ' + userId + (result.roles ? ' with ' + result.roles + ' roles' : ''));",
    "const result = await API.deleteGuild({ guildId, token: apiState.token, origin: apiOrigin() });",
    "const warn = 'Press delete server again to delete ' + label + '. This cannot be undone.';",
    "const label = serverInfo && serverInfo.name ? 'server ' + serverInfo.name : 'server ' + guildId;",
    "const text = 'Deleted ' + label + '.';",
    "if (refs.createGroupDmNote) refs.createGroupDmNote.textContent = 'Create a group DM with access tokens that have the gdm.join scope.';",
    "if (refs.connectionsNote) refs.connectionsNote.textContent = 'List the connected accounts on this account with a saved token.';",
    "if (refs.memberAddNote) refs.memberAddNote.textContent = 'Add a user to the server with an access token that has the guilds.join scope.';",
    "if (refs.deleteServerNote) refs.deleteServerNote.textContent = 'Delete this server after a second press. Only the owner can do this.';",
    "const createGroupDmButton = shell.querySelector('[data-act=\"createGroupDm\"]');",
    "if (createGroupDmButton) createGroupDmButton.addEventListener('click', createGroupDm);",
    "const loadConnectionsButton = shell.querySelector('[data-act=\"loadConnections\"]');",
    "if (loadConnectionsButton) loadConnectionsButton.addEventListener('click', loadConnections);",
    "const addMemberButton = shell.querySelector('[data-act=\"addMember\"]');",
    "if (addMemberButton) addMemberButton.addEventListener('click', addMember);",
    "const deleteServerButton = shell.querySelector('[data-act=\"deleteServer\"]');",
    "if (deleteServerButton) deleteServerButton.addEventListener('click', deleteServer);",
    "createGroupDmNote: $('#createGroupDmNote'),",
    "connectionsNote: $('#connectionsNote'),",
    "connectionList: $('#connectionList'),",
    "memberAddNote: $('#memberAddNote'),",
    "deleteServerNote: $('#deleteServerNote'),",
    "|| input.id === 'groupDmNick' || input.id === 'groupDmTokens' || input.id === 'groupDmNicks' || input.id === 'memberAddUser' || input.id === 'memberAddToken' || input.id === 'memberAddNick' || input.id === 'memberAddRoles' || input.id === 'memberAddMute' || input.id === 'memberAddDeaf' || input.id === 'typingChannel' ||",
    "const kind = dmChannel.type === 3 ? 'Group DM' : 'DM';",
    "typeName: group ? 'group dm' : 'dm',",
    "setNotice((group ? 'Group DM channel ' : 'DM channel ') + id + ' is the target.');",
    "if (field('memberAddUser')) field('memberAddUser').value = '';",
    "if (field('memberAddMute')) field('memberAddMute').checked = false;",
    "if (field('groupDmTokens')) field('groupDmTokens').value = '';",
    "disarmDeleteServer();",
    "paintConnections();",
  ]) {
    assert.ok(ui.includes(pin), pin + ' is in ui.js');
  }
});

test('the built bundle carries the new tools', () => {
  for (const pin of [
    'function createGroupDm(',
    'function cleanGroupDmTokens(',
    'function cleanGroupDmNicks(',
    'function listUserConnections(',
    'function addGuildMember(',
    'function deleteGuild(',
    'function randomRange(',
    'id="groupDmTokens"',
    'id="connectionList"',
    'id="memberAddToken"',
    'id="deleteServerNote"',
    'data-act="createGroupDm"',
    'data-act="loadConnections"',
    'data-act="addMember"',
    'data-act="deleteServer"',
    'data-token="{random:1-6}"',
    "'Created group DM '",
    "const text = 'Deleted ' + label + '.';",
    "'Only the server owner can delete a server.'",
    'needs USER ID: NICK.',
    'Use up to 9 access tokens.',
    'Role IDs must be 15 to 22 digits.',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});

// --- Docs, version and release flow ----------------------------------------

test('the docs describe the round in simple English', () => {
  assert.equal(pkg.version, '1.96.0');
  assert.match(built, /\/\/ @version\s+1\.96\.0\b/);
  assert.match(meta, /\/\/ @version\s+1\.96\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.96.0';"));
  assert.match(changelog, /^## 1\.96\.0 /m);
  assert.ok(changelog.includes('group DM'));
  assert.ok(changelog.includes('connections'));
  assert.ok(changelog.includes('delete server'));
  assert.ok(changelog.includes('{random:1-6}'));
  assert.ok(readme.includes('1.96.0'));
  assert.ok(readme.includes('create group DM'));
  assert.ok(readme.includes('user connections'));
  assert.ok(readme.includes('add member'));
  assert.ok(readme.includes('delete server'));
  assert.ok(readme.includes('{random:min-max}'));
  assert.ok(verify.includes('## 100. Create group DM, user connections, add member, delete server and random range (1.88.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND146.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.96.0.md')));
  assert.equal(pkg.scripts['test:round146'], 'node tools/round146-check.js');
});
