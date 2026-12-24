'use strict';

// Round 133: audit log, bulk ban, prune and scheduled events.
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
const USER2 = '300234059000000002';
const EVENT = '555555555555555555';
const TOKEN = 'test-token.payload.signature';
const BASE = 'https://discord.com/api/v9';

// --- API: audit log --------------------------------------------------------

test('guildAuditLogUrl builds the route and checks the guild ID', () => {
  assert.equal(api.guildAuditLogUrl(GUILD), BASE + '/guilds/' + GUILD + '/audit-logs');
  assert.equal(api.guildAuditLogUrl(GUILD, 'https://ptb.discord.com'), 'https://ptb.discord.com/api/v9/guilds/' + GUILD + '/audit-logs');
  assert.throws(() => api.guildAuditLogUrl('abc'), { message: 'Guild ID is not valid.' });
});

test('snowflakeTime and auditActionName read entry facts', () => {
  assert.equal(api.snowflakeTime('175928847299117063'), '2016-04-30T11:18:25.796Z');
  assert.equal(api.snowflakeTime('1300000000000000000'), '2024-10-27T07:35:52.832Z');
  assert.equal(api.snowflakeTime('abc'), '');
  assert.equal(api.snowflakeTime(''), '');
  assert.equal(api.auditActionName(22), 'Member banned');
  assert.equal(api.auditActionName('25'), 'Member role updated');
  assert.equal(api.auditActionName(999), 'Action 999');
  assert.equal(api.auditActionName('x'), 'Action');
  assert.equal(api.AUDIT_ACTIONS[145], 'Auto mod timed out a member');
});

test('listAuditLog sends filters and parses entries with users', async () => {
  let seen = null;
  const result = await api.listAuditLog({
    guildId: GUILD,
    token: TOKEN,
    actionType: '22',
    userId: USER,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => ({
          audit_log_entries: [
            {
              id: '1300000000000000000',
              action_type: 22,
              user_id: USER,
              target_id: USER2,
              reason: 'spam',
              changes: [{ key: 'a' }, { key: 'b' }],
              options: { count: '3', channel_id: CHANNEL },
            },
            { id: '1300000000000000001', action_type: 25, user_id: '999999999999999999', target_id: ROLE },
            { id: 'bad', action_type: 22 },
          ],
          users: [
            { id: USER, username: 'bob', global_name: 'Bob' },
            { id: 'bad', username: 'skip' },
          ],
        }),
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/audit-logs?limit=25&action_type=22&user_id=' + USER);
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(result.count, 2);
  assert.deepEqual(result.entries[0], {
    id: '1300000000000000000',
    actionType: 22,
    action: 'Member banned',
    userId: USER,
    userName: 'Bob',
    targetId: USER2,
    reason: 'spam',
    time: '2024-10-27T07:35:52.832Z',
    changes: 2,
    count: '3',
    channelId: CHANNEL,
    membersRemoved: '',
    deleteMemberDays: '',
  });
  assert.equal(result.entries[1].action, 'Member role updated');
  assert.equal(result.entries[1].userName, 'user 999999999999999999');
  assert.equal(result.entries[1].reason, '');
  assert.equal(result.entries[1].changes, 0);
});

test('listAuditLog guards input and maps every error', async () => {
  assert.equal((await api.listAuditLog({ guildId: 'abc', token: TOKEN })).error, 'Guild ID is not valid.');
  assert.equal((await api.listAuditLog({ guildId: GUILD, token: '' })).error, 'Add a token.');
  assert.equal((await api.listAuditLog({ guildId: GUILD, token: TOKEN, limit: 0 })).error, 'Audit limit must be 1 to 100.');
  assert.equal((await api.listAuditLog({ guildId: GUILD, token: TOKEN, limit: 101 })).error, 'Audit limit must be 1 to 100.');
  assert.equal((await api.listAuditLog({ guildId: GUILD, token: TOKEN, actionType: 'abc' })).error, 'Action filter is not valid.');
  assert.equal((await api.listAuditLog({ guildId: GUILD, token: TOKEN, userId: 'abc' })).error, 'User ID must be 15 to 22 digits.');
  const make = (status, body) => api.listAuditLog({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to read the audit log.');
  assert.equal((await make(404, {})).error, 'Server not found.');
  const limited = await make(429, { retry_after: 2 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 2);
  assert.equal((await make(400, { message: 'Invalid Form Body' })).error, 'Discord answered 400: Invalid Form Body.');
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  const offline = await api.listAuditLog({ guildId: GUILD, token: TOKEN, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
});

// --- API: bulk ban ---------------------------------------------------------

test('guildBulkBanUrl builds the route and checks the guild ID', () => {
  assert.equal(api.guildBulkBanUrl(GUILD), BASE + '/guilds/' + GUILD + '/bulk-ban');
  assert.equal(api.guildBulkBanUrl(GUILD, 'https://ptb.discord.com'), 'https://ptb.discord.com/api/v9/guilds/' + GUILD + '/bulk-ban');
  assert.throws(() => api.guildBulkBanUrl('abc'), { message: 'Guild ID is not valid.' });
});

test('bulkBanMembers sends a POST and reads banned and failed users', async () => {
  let seen = null;
  const result = await api.bulkBanMembers({
    guildId: GUILD,
    token: TOKEN,
    userIds: USER + ', ' + USER2,
    deleteMessageSeconds: 3600,
    reason: 'raid',
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => ({ banned_users: [USER], failed_users: [USER2] }),
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/bulk-ban');
  assert.equal(seen.options.method, 'POST');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'raid');
  assert.deepEqual(JSON.parse(seen.options.body), { user_ids: [USER, USER2], delete_message_seconds: 3600 });
  assert.deepEqual(result.banned, [USER]);
  assert.deepEqual(result.failed, [USER2]);
  assert.equal(result.bannedCount, 1);
  assert.equal(result.failedCount, 1);
  let plainBody = null;
  const plain = await api.bulkBanMembers({
    guildId: GUILD,
    token: TOKEN,
    userIds: [USER],
    fetchImpl: async (url, options) => {
      plainBody = JSON.parse(options.body);
      return { status: 200, headers: {}, json: async () => ({ banned_users: [USER], failed_users: [] }) };
    },
  });
  assert.equal(plain.ok, true);
  assert.deepEqual(plainBody, { user_ids: [USER] });
});

test('bulkBanMembers guards input and maps every error', async () => {
  assert.equal((await api.bulkBanMembers({ guildId: 'abc', token: TOKEN, userIds: USER })).error, 'Guild ID is not valid.');
  assert.equal((await api.bulkBanMembers({ guildId: GUILD, token: TOKEN, userIds: '' })).error, 'Add at least one user ID.');
  assert.equal((await api.bulkBanMembers({ guildId: GUILD, token: TOKEN, userIds: 'abc' })).error, 'User IDs must be 15 to 22 digits, separated by commas.');
  const many = Array.from({ length: 201 }, (_, i) => (100000000000000000n + BigInt(i)).toString()).join(',');
  assert.equal((await api.bulkBanMembers({ guildId: GUILD, token: TOKEN, userIds: many })).error, 'Add up to 200 user IDs.');
  assert.equal((await api.bulkBanMembers({ guildId: GUILD, token: TOKEN, userIds: USER, deleteMessageSeconds: 604801 })).error, 'Delete seconds must be 0 to 604800.');
  assert.equal((await api.bulkBanMembers({ guildId: GUILD, token: TOKEN, userIds: USER, reason: 'x'.repeat(513) })).error, 'Reason must be 512 characters or less.');
  const make = (status, body) => api.bulkBanMembers({
    guildId: GUILD,
    token: TOKEN,
    userIds: USER,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to bulk ban users.');
  assert.equal((await make(404, {})).error, 'Server not found.');
  const limited = await make(429, { retry_after: 3 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 3);
  assert.equal((await make(400, { message: 'Failed to ban users', code: 500000 })).error, 'Discord answered 400: Failed to ban users.');
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
});

// --- API: prune ------------------------------------------------------------

test('guildPruneUrl builds the route and checks the guild ID', () => {
  assert.equal(api.guildPruneUrl(GUILD), BASE + '/guilds/' + GUILD + '/prune');
  assert.equal(api.guildPruneUrl(GUILD, 'https://ptb.discord.com'), 'https://ptb.discord.com/api/v9/guilds/' + GUILD + '/prune');
  assert.throws(() => api.guildPruneUrl('abc'), { message: 'Guild ID is not valid.' });
});

test('countGuildPrune sends days and roles and reads the count', async () => {
  let seen = null;
  const result = await api.countGuildPrune({
    guildId: GUILD,
    token: TOKEN,
    days: 14,
    includeRoles: ROLE,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ pruned: 7 }) };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/prune?days=14&include_roles=' + ROLE);
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(result.pruned, 7);
  assert.equal(result.days, 14);
  let plainUrl = null;
  const plain = await api.countGuildPrune({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: async (url) => {
      plainUrl = url;
      return { status: 200, headers: {}, json: async () => ({ pruned: 0 }) };
    },
  });
  assert.equal(plain.ok, true);
  assert.equal(plainUrl, BASE + '/guilds/' + GUILD + '/prune?days=7');
  assert.equal(plain.pruned, 0);
});

test('beginGuildPrune sends a POST with the reason and reads the count', async () => {
  let seen = null;
  const result = await api.beginGuildPrune({
    guildId: GUILD,
    token: TOKEN,
    days: 7,
    includeRoles: ROLE + ', ' + ROLE,
    reason: 'cleanup',
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ pruned: 4 }) };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/prune');
  assert.equal(seen.options.method, 'POST');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'cleanup');
  assert.deepEqual(JSON.parse(seen.options.body), { days: 7, compute_prune_count: true, include_roles: [ROLE] });
  assert.equal(result.pruned, 4);
  const nullCount = await api.beginGuildPrune({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: async () => ({ status: 200, headers: {}, json: async () => ({ pruned: null }) }),
  });
  assert.equal(nullCount.ok, true);
  assert.equal(nullCount.pruned, null);
});

test('prune calls guard input and map every error', async () => {
  assert.equal((await api.countGuildPrune({ guildId: 'abc', token: TOKEN })).error, 'Guild ID is not valid.');
  assert.equal((await api.countGuildPrune({ guildId: GUILD, token: TOKEN, days: 0 })).error, 'Prune days must be 1 to 30.');
  assert.equal((await api.countGuildPrune({ guildId: GUILD, token: TOKEN, days: 31 })).error, 'Prune days must be 1 to 30.');
  assert.equal((await api.countGuildPrune({ guildId: GUILD, token: TOKEN, days: 1.5 })).error, 'Prune days must be 1 to 30.');
  assert.equal((await api.countGuildPrune({ guildId: GUILD, token: TOKEN, includeRoles: 'abc' })).error, 'Role IDs must be 15 to 22 digits, separated by commas.');
  assert.equal((await api.beginGuildPrune({ guildId: GUILD, token: TOKEN, reason: 'x'.repeat(513) })).error, 'Reason must be 512 characters or less.');
  const make = (fn, status, body) => fn({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(api.countGuildPrune, 401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(api.countGuildPrune, 403, {})).error, 'No permission to count prune.');
  assert.equal((await make(api.countGuildPrune, 404, {})).error, 'Server not found.');
  assert.equal((await make(api.beginGuildPrune, 403, {})).error, 'No permission to prune members.');
  assert.equal((await make(api.beginGuildPrune, 404, {})).error, 'Server not found.');
  const limited = await make(api.beginGuildPrune, 429, { retry_after: 4 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 4);
  assert.equal((await make(api.beginGuildPrune, 500, { message: 'boom' })).error, 'Discord answered 500: boom.');
});

// --- API: scheduled events -------------------------------------------------

test('scheduled event URLs build and check IDs', () => {
  assert.equal(api.guildScheduledEventsUrl(GUILD), BASE + '/guilds/' + GUILD + '/scheduled-events');
  assert.equal(api.guildScheduledEventUrl(GUILD, EVENT), BASE + '/guilds/' + GUILD + '/scheduled-events/' + EVENT);
  assert.equal(api.guildScheduledEventUsersUrl(GUILD, EVENT), BASE + '/guilds/' + GUILD + '/scheduled-events/' + EVENT + '/users');
  assert.equal(api.guildScheduledEventUrl(GUILD, EVENT, 'https://ptb.discord.com'), 'https://ptb.discord.com/api/v9/guilds/' + GUILD + '/scheduled-events/' + EVENT);
  assert.throws(() => api.guildScheduledEventsUrl('abc'), { message: 'Guild ID is not valid.' });
  assert.throws(() => api.guildScheduledEventUrl(GUILD, 'abc'), { message: 'Event ID is not valid.' });
  assert.throws(() => api.guildScheduledEventUsersUrl('abc', EVENT), { message: 'Guild ID is not valid.' });
});

test('scheduledEventFromJson reads the event fields', () => {
  const event = api.scheduledEventFromJson({
    id: EVENT,
    guild_id: GUILD,
    channel_id: CHANNEL,
    name: 'Game night',
    description: 'Bring snacks',
    scheduled_start_time: '2026-12-31T18:00:00.000Z',
    scheduled_end_time: '2026-12-31T20:00:00.000Z',
    status: 1,
    entity_type: 3,
    entity_metadata: { location: 'Park' },
    user_count: 12,
    creator_id: USER,
    creator: { id: USER, username: 'bob', global_name: 'Bob' },
  });
  assert.deepEqual(event, {
    id: EVENT,
    guildId: GUILD,
    channelId: CHANNEL,
    name: 'Game night',
    description: 'Bring snacks',
    start: '2026-12-31T18:00:00.000Z',
    end: '2026-12-31T20:00:00.000Z',
    status: 1,
    statusName: 'scheduled',
    entityType: 3,
    entityName: 'external',
    location: 'Park',
    image: '',
    userCount: 12,
    creatorId: USER,
    creatorName: 'Bob',
    recurrence: null,
    recurrenceText: '',
  });
  const empty = api.scheduledEventFromJson({});
  assert.equal(empty.id, '');
  assert.equal(empty.statusName, 'unknown');
  assert.equal(empty.entityName, 'unknown');
  assert.equal(empty.userCount, null);
});

test('listGuildScheduledEvents sends with_user_count and parses rows', async () => {
  let seen = null;
  const result = await api.listGuildScheduledEvents({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => ([
          { id: EVENT, name: 'Game night', status: 1, entity_type: 2, channel_id: CHANNEL, user_count: 5 },
          { id: 'bad', name: 'skip' },
        ]),
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/scheduled-events?with_user_count=true');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(result.count, 1);
  assert.equal(result.events[0].name, 'Game night');
  assert.equal(result.events[0].entityName, 'voice');
  assert.equal(result.events[0].userCount, 5);
});

test('createGuildScheduledEvent sends voice, stage and external bodies', async () => {
  let seen = null;
  const make = (extra) => api.createGuildScheduledEvent({
    guildId: GUILD,
    token: TOKEN,
    name: 'Game night',
    start: '2026-12-31T18:00:00Z',
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ id: EVENT, name: 'Game night', status: 1, entity_type: 2 }) };
    },
    ...extra,
  });
  const voice = await make({ entityType: 'voice', channelId: CHANNEL, description: 'Bring snacks', end: '2026-12-31T20:00:00Z', reason: 'weekly' });
  assert.equal(voice.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/scheduled-events');
  assert.equal(seen.options.method, 'POST');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'weekly');
  assert.deepEqual(JSON.parse(seen.options.body), {
    name: 'Game night',
    privacy_level: 2,
    scheduled_start_time: '2026-12-31T18:00:00.000Z',
    entity_type: 2,
    description: 'Bring snacks',
    channel_id: CHANNEL,
    scheduled_end_time: '2026-12-31T20:00:00.000Z',
  });
  assert.equal(voice.event.id, EVENT);
  const stage = await make({ entityType: 'stage', channelId: CHANNEL });
  assert.equal(stage.ok, true);
  assert.equal(JSON.parse(seen.options.body).entity_type, 1);
  const external = await make({ entityType: 'external', end: '2026-12-31T20:00:00Z', location: 'Park' });
  assert.equal(external.ok, true);
  assert.deepEqual(JSON.parse(seen.options.body), {
    name: 'Game night',
    privacy_level: 2,
    scheduled_start_time: '2026-12-31T18:00:00.000Z',
    entity_type: 3,
    scheduled_end_time: '2026-12-31T20:00:00.000Z',
    channel_id: null,
    entity_metadata: { location: 'Park' },
  });
});

test('createGuildScheduledEvent guards input and maps every error', async () => {
  const base = { guildId: GUILD, token: TOKEN, name: 'Game night', start: '2026-12-31T18:00:00Z', entityType: 'voice', channelId: CHANNEL };
  assert.equal((await api.createGuildScheduledEvent({ ...base, guildId: 'abc' })).error, 'Guild ID is not valid.');
  assert.equal((await api.createGuildScheduledEvent({ ...base, name: '' })).error, 'Add an event name.');
  assert.equal((await api.createGuildScheduledEvent({ ...base, name: 'x'.repeat(101) })).error, 'Event name must be 1 to 100 characters.');
  assert.equal((await api.createGuildScheduledEvent({ ...base, description: 'x'.repeat(1001) })).error, 'Description must be 1000 characters or less.');
  assert.equal((await api.createGuildScheduledEvent({ ...base, start: '' })).error, 'Add a start time.');
  assert.equal((await api.createGuildScheduledEvent({ ...base, start: 'not a date' })).error, 'Start time is not valid.');
  assert.equal((await api.createGuildScheduledEvent({ ...base, end: 'not a date' })).error, 'End time is not valid.');
  assert.equal((await api.createGuildScheduledEvent({ ...base, end: '2026-12-31T17:00:00Z' })).error, 'End time must be after the start time.');
  assert.equal((await api.createGuildScheduledEvent({ ...base, entityType: 'radio' })).error, 'Event type must be voice, stage or external.');
  assert.equal((await api.createGuildScheduledEvent({ ...base, entityType: 'external', location: 'Park' })).error, 'Add an end time.');
  assert.equal((await api.createGuildScheduledEvent({ ...base, entityType: 'external', end: '2026-12-31T20:00:00Z', location: '' })).error, 'Add a location.');
  assert.equal((await api.createGuildScheduledEvent({ ...base, entityType: 'external', end: '2026-12-31T20:00:00Z', location: 'x'.repeat(101) })).error, 'Location must be 1 to 100 characters.');
  assert.equal((await api.createGuildScheduledEvent({ ...base, channelId: '' })).error, 'Add a channel ID.');
  assert.equal((await api.createGuildScheduledEvent({ ...base, channelId: 'abc' })).error, 'Channel ID is not valid.');
  assert.equal((await api.createGuildScheduledEvent({ ...base, reason: 'x'.repeat(513) })).error, 'Reason must be 512 characters or less.');
  const make = (status, body) => api.createGuildScheduledEvent({
    ...base,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to create events.');
  assert.equal((await make(404, {})).error, 'Server or channel not found.');
  const limited = await make(429, { retry_after: 5 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 5);
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  assert.equal((await make(200, {})).error, 'Discord did not return an event ID.');
});

test('modifyGuildScheduledEventStatus maps start, end and cancel', async () => {
  let seen = null;
  const make = (status) => api.modifyGuildScheduledEventStatus({
    guildId: GUILD,
    eventId: EVENT,
    token: TOKEN,
    status,
    reason: 'go',
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ id: EVENT, name: 'Game night', status: 2, entity_type: 2 }) };
    },
  });
  const start = await make('start');
  assert.equal(start.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/scheduled-events/' + EVENT);
  assert.equal(seen.options.method, 'PATCH');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'go');
  assert.deepEqual(JSON.parse(seen.options.body), { status: 2 });
  assert.equal(start.event.statusName, 'active');
  await make('end');
  assert.deepEqual(JSON.parse(seen.options.body), { status: 3 });
  await make('cancel');
  assert.deepEqual(JSON.parse(seen.options.body), { status: 4 });
  assert.equal((await make('pause')).error, 'Event status is not valid.');
  assert.equal((await api.modifyGuildScheduledEventStatus({ guildId: GUILD, eventId: 'abc', token: TOKEN, status: 'start' })).error, 'Event ID is not valid.');
  assert.equal((await api.modifyGuildScheduledEventStatus({ guildId: GUILD, eventId: EVENT, token: TOKEN, status: 'start', reason: 'x'.repeat(513) })).error, 'Reason must be 512 characters or less.');
  const forbidden = await api.modifyGuildScheduledEventStatus({
    guildId: GUILD,
    eventId: EVENT,
    token: TOKEN,
    status: 'start',
    fetchImpl: async () => ({ status: 403, headers: {}, json: async () => ({}) }),
  });
  assert.equal(forbidden.error, 'No permission to edit that event.');
  const missing = await api.modifyGuildScheduledEventStatus({
    guildId: GUILD,
    eventId: EVENT,
    token: TOKEN,
    status: 'start',
    fetchImpl: async () => ({ status: 404, headers: {}, json: async () => ({}) }),
  });
  assert.equal(missing.error, 'Event not found. Check the event ID.');
});

test('deleteGuildScheduledEvent sends a DELETE and maps errors', async () => {
  let seen = null;
  const result = await api.deleteGuildScheduledEvent({
    guildId: GUILD,
    eventId: EVENT,
    token: TOKEN,
    reason: 'done',
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 204, headers: {}, json: async () => null };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/scheduled-events/' + EVENT);
  assert.equal(seen.options.method, 'DELETE');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'done');
  assert.equal(result.id, EVENT);
  assert.equal((await api.deleteGuildScheduledEvent({ guildId: GUILD, eventId: 'abc', token: TOKEN })).error, 'Event ID is not valid.');
  const forbidden = await api.deleteGuildScheduledEvent({
    guildId: GUILD,
    eventId: EVENT,
    token: TOKEN,
    fetchImpl: async () => ({ status: 403, headers: {}, json: async () => ({}) }),
  });
  assert.equal(forbidden.error, 'No permission to delete that event.');
  const missing = await api.deleteGuildScheduledEvent({
    guildId: GUILD,
    eventId: EVENT,
    token: TOKEN,
    fetchImpl: async () => ({ status: 404, headers: {}, json: async () => ({}) }),
  });
  assert.equal(missing.error, 'Event not found. Check the event ID.');
});

test('listGuildScheduledEventUsers reads interested users', async () => {
  let seen = null;
  const result = await api.listGuildScheduledEventUsers({
    guildId: GUILD,
    eventId: EVENT,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => ([
          { user: { id: USER, username: 'bob', global_name: 'Bob' } },
          { user: { id: USER2, username: 'ann', bot: true } },
          { user: { id: 'bad' } },
        ]),
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/scheduled-events/' + EVENT + '/users?limit=100&with_member=true');
  assert.equal(seen.options.method, 'GET');
  assert.equal(result.count, 2);
  assert.deepEqual(result.users, [
    { id: USER, name: 'Bob', username: 'bob', bot: false },
    { id: USER2, name: 'ann', username: 'ann', bot: true },
  ]);
  const forbidden = await api.listGuildScheduledEventUsers({
    guildId: GUILD,
    eventId: EVENT,
    token: TOKEN,
    fetchImpl: async () => ({ status: 403, headers: {}, json: async () => ({}) }),
  });
  assert.equal(forbidden.error, 'No permission to read event users.');
  const missing = await api.listGuildScheduledEventUsers({
    guildId: GUILD,
    eventId: EVENT,
    token: TOKEN,
    fetchImpl: async () => ({ status: 404, headers: {}, json: async () => ({}) }),
  });
  assert.equal(missing.error, 'Event not found. Check the event ID.');
});

// --- Panel wiring ----------------------------------------------------------

test('the shell ships audit log, bulk ban, prune and scheduled events', () => {
  for (const pin of [
    'id="auditBox"',
    'id="auditHint"',
    'optional · see who did what',
    'id="auditAction"',
    'id="auditUserId"',
    'data-act="loadAuditLog"',
    'id="auditNote"',
    'Load the server audit log with a saved token.',
    'id="auditList"',
    'id="auditHelp"',
    'id="eventsBox"',
    'id="eventsHint"',
    'optional · list, create or edit server events',
    'id="eventsNote"',
    'Load the server events with a saved token.',
    'id="eventList"',
    'id="eventName"',
    'id="eventDesc"',
    'id="eventStart"',
    'id="eventEnd"',
    'id="eventType"',
    'id="eventChannel"',
    'id="eventLocation"',
    'data-act="createEvent"',
    'id="eventUserNote"',
    'Press users on an event to see who is interested.',
    'id="eventUserList"',
    'id="eventsHelp"',
    'id="bulkBanIds"',
    'id="bulkBanSeconds"',
    'data-act="bulkBan"',
    'id="pruneDays"',
    'id="pruneRoles"',
    'data-act="countPrune"',
    'data-act="runPrune"',
    'bulk ban bans up to 200 user IDs after a second press; prune counts or removes inactive members.',
  ]) {
    assert.ok(shell.includes(pin), pin + ' is in the shell');
  }
});

test('the panel wires audit log, bulk ban, prune and scheduled events', () => {
  for (const pin of [
    'let auditEntries = [];',
    'let bulkBanArmed = \'\';',
    'let pruneArmed = \'\';',
    'let eventList = [];',
    'let eventArmed = \'\';',
    'function paintAuditHint()',
    'function paintAudit()',
    'async function loadAuditLog()',
    'async function copyAuditTarget(row)',
    'function disarmBulkBan(button)',
    'async function bulkBanUsers()',
    'function disarmPrune(button)',
    'function pruneForm()',
    'async function countPrune()',
    'async function runPrune()',
    'function paintEventsHint()',
    'function paintEvents()',
    'async function loadEvents()',
    'async function createEvent()',
    'async function eventStatus(row, status, button)',
    'async function deleteEventRow(row, button)',
    'function paintEventUsers()',
    'async function loadEventUsers(row)',
    "setNotice('Add a token in token mode to load the audit log.', 'bad');",
    "setNotice('Audit log works in a server channel.', 'bad');",
    "setNotice('User ID must be 15 to 22 digits.', 'bad');",
    "setNotice('No audit entries found.');",
    "setNotice('Loaded ' + auditEntries.length + (auditEntries.length === 1 ? ' audit entry.' : ' audit entries.'));",
    "setNotice('Add at least one user ID.', 'bad');",
    "const message = parsed.error === 'max' ? 'Add up to 200 user IDs.' : 'User IDs must be 15 to 22 digits, separated by commas.';",
    "setNotice('Press bulk ban again to ban ' + parsed.ids.length + (parsed.ids.length === 1 ? ' user.' : ' users.'));",
    "setNotice('Banned ' + bannedText + '.' + failedText);",
    "if (!Number.isInteger(days) || days < 1 || days > 30) return { error: 'Prune days must be 1 to 30.' };",
    "if (!roles.ok) return { error: roles.error === 'max' ? 'Add up to 100 role IDs.' : 'Role IDs must be 15 to 22 digits, separated by commas.' };",
    "const text = result.pruned === 0 ? 'No members would be removed.' : result.pruned + (result.pruned === 1 ? ' member would be removed.' : ' members would be removed.');",
    "setNotice('Press run prune again to remove inactive members.');",
    "const text = result.pruned == null ? 'Prune started.' : (result.pruned === 0 ? 'No members were removed.' : 'Pruned ' + result.pruned + (result.pruned === 1 ? ' member.' : ' members.'));",
    "setNotice('Add a token in token mode to load events.', 'bad');",
    "setNotice('Events work in a server channel.', 'bad');",
    "setNotice('No events found.');",
    "setNotice('Loaded ' + eventList.length + (eventList.length === 1 ? ' event.' : ' events.'));",
    "const createdText = 'Created event \"' + result.event.name + '\"' + (result.event.recurrenceText ? ' · ' + result.event.recurrenceText : '') + '.';",
    "setNotice('Press ' + status + ' again to ' + status + ' event \"' + (row.name || row.id) + '\".');",
    "setNotice(verb + ' event \"' + label + '\".');",
    "setNotice('Press delete again to remove event \"' + (row.name || row.id) + '\".');",
    "setNotice('Deleted event \"' + (row.name || row.id) + '\".');",
    "setNotice('No users interested.');",
    "setNotice('Loaded ' + eventUsers.length + (eventUsers.length === 1 ? ' event user.' : ' event users.'));",
    "copyButton.dataset.act = 'copyAuditTarget';",
    "copyButton.dataset.act = 'copyEventId';",
    "usersButton.dataset.act = 'eventUsers';",
    "startButton.dataset.act = 'startEvent';",
    "cancelButton.dataset.act = 'cancelEvent';",
    "endButton.dataset.act = 'endEvent';",
    "deleteButton.dataset.act = 'deleteEvent';",
    "copyButton.dataset.act = 'copyEventUserId';",
    "auditBox: $('#auditBox'),",
    "auditHint: $('#auditHint'),",
    "auditNote: $('#auditNote'),",
    "auditList: $('#auditList'),",
    "eventsBox: $('#eventsBox'),",
    "eventsHint: $('#eventsHint'),",
    "eventsNote: $('#eventsNote'),",
    "eventList: $('#eventList'),",
    "eventUserNote: $('#eventUserNote'),",
    "eventUserList: $('#eventUserList'),",
    "const bulkBanButton = shell.querySelector('[data-act=\"bulkBan\"]');",
    "const countPruneButton = shell.querySelector('[data-act=\"countPrune\"]');",
    "const runPruneButton = shell.querySelector('[data-act=\"runPrune\"]');",
    "const loadAuditLogButton = shell.querySelector('[data-act=\"loadAuditLog\"]');",
    "const loadEventsButton = shell.querySelector('[data-act=\"loadEvents\"]');",
    "const createEventButton = shell.querySelector('[data-act=\"createEvent\"]');",
    "if (field('auditAction')) field('auditAction').value = '';",
    "if (field('auditUserId')) field('auditUserId').value = '';",
    "if (field('bulkBanIds')) field('bulkBanIds').value = '';",
    "if (field('bulkBanSeconds')) field('bulkBanSeconds').value = '0';",
    "if (field('pruneDays')) field('pruneDays').value = '7';",
    "if (field('pruneRoles')) field('pruneRoles').value = '';",
    "if (field('eventName')) field('eventName').value = '';",
    "if (field('eventType')) field('eventType').value = 'voice';",
    "if (refs.auditNote) refs.auditNote.textContent = 'Load the server audit log with a saved token.';",
    "if (refs.eventsNote) refs.eventsNote.textContent = 'Load the server events with a saved token.';",
    "if (refs.eventUserNote) refs.eventUserNote.textContent = 'Press users on an event to see who is interested.';",
    "paintAuditHint();",
    "paintAudit();",
    "paintEventsHint();",
    "paintEvents();",
    "paintEventUsers();",
    "|| node === field('auditUserId') || node === field('bulkBanIds')",
    "|| node === field('eventLocation')",
    "if (input.id === 'auditAction' || input.id === 'auditUserId') {",
    "if (input.id === 'eventName' || input.id === 'eventDesc' || input.id === 'eventStart' || input.id === 'eventEnd' || input.id === 'eventType' || input.id === 'eventChannel' || input.id === 'eventLocation') {",
    "'auditUserId', 'bulkBanIds', 'bulkBanSeconds', 'pruneDays', 'pruneRoles', 'eventName', 'eventDesc', 'eventStart', 'eventEnd', 'eventChannel', 'eventLocation'",
    "input.id === 'auditAction' || input.id === 'auditUserId' || input.id === 'bulkBanIds'",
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
  assert.ok(verify.includes('## 87. Audit log, bulk ban, prune and scheduled events (1.75.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND133.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.75.0.md')));
  assert.equal(pkg.scripts['test:round133'], 'node tools/round133-check.js');
});

test('the built bundle carries audit log, bulk ban, prune and scheduled events', () => {
  for (const pin of [
    'guildAuditLogUrl',
    'listAuditLog',
    'auditActionName',
    'snowflakeTime',
    'guildBulkBanUrl',
    'bulkBanMembers',
    'guildPruneUrl',
    'countGuildPrune',
    'beginGuildPrune',
    'guildScheduledEventsUrl',
    'guildScheduledEventUrl',
    'guildScheduledEventUsersUrl',
    'scheduledEventFromJson',
    'listGuildScheduledEvents',
    'createGuildScheduledEvent',
    'modifyGuildScheduledEventStatus',
    'deleteGuildScheduledEvent',
    'listGuildScheduledEventUsers',
    'id="auditBox"',
    'id="auditHint"',
    'data-act="loadAuditLog"',
    'id="auditList"',
    'id="eventsBox"',
    'id="eventsHint"',
    'data-act="loadEvents"',
    'data-act="createEvent"',
    'id="eventList"',
    'id="eventUserList"',
    'id="bulkBanIds"',
    'data-act="bulkBan"',
    'id="pruneDays"',
    'data-act="countPrune"',
    'data-act="runPrune"',
    'No permission to read the audit log.',
    'No permission to bulk ban users.',
    'No permission to count prune.',
    'No permission to create events.',
    'Event not found. Check the event ID.',
    'Add an event name.',
    'Add at least one user ID.',
    'Prune days must be 1 to 30.',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
