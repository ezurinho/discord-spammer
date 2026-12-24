'use strict';

// Round 139: role extras (gradient colors, icon, emoji, positions), event
// edit, auto mod edit, webhook edit and my DMs.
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
const GUILD = '223456789012345678';
const ROLE = '323456789012345678';
const ROLE2 = '423456789012345678';
const EVENT = '523456789012345678';
const RULE = '623456789012345678';
const WEBHOOK = '723456789012345678';
const USER = '823456789012345678';
const USER2 = '923456789012345678';
const TOKEN = 'test-token.payload.signature';
const BASE = 'https://discord.com/api/v9';
const PNG = 'data:image/png;base64,AAAA';

function mockFetch(status, body, seen) {
  return async (url, options) => {
    if (seen) {
      seen.url = url;
      seen.options = options;
      seen.body = options && options.body && typeof options.body === 'string' ? JSON.parse(options.body) : options && options.body;
    }
    return {
      status,
      headers: {},
      json: async () => body,
      text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
    };
  };
}

// --- API: role extras ------------------------------------------------------

test('roleFromJson reads colors, icon, emoji, hoist and permissions', () => {
  const role = api.roleFromJson({
    id: ROLE,
    name: 'Sunset',
    color: 16711680,
    colors: { primary_color: 16711680, secondary_color: 65280, tertiary_color: null },
    hoist: true,
    icon: 'abc123',
    unicode_emoji: null,
    mentionable: true,
    permissions: '3072',
    position: 4,
    managed: false,
  }, GUILD);
  assert.deepEqual(role, {
    id: ROLE,
    name: 'Sunset',
    color: 16711680,
    colors: { primaryColor: 16711680, secondaryColor: 65280, tertiaryColor: null },
    hoist: true,
    icon: 'abc123',
    unicodeEmoji: '',
    mentionable: true,
    permissions: '3072',
    position: 4,
    managed: false,
    everyone: false,
  });
  const everyone = api.roleFromJson({ id: GUILD, name: '@everyone' }, GUILD);
  assert.equal(everyone.everyone, true);
  assert.deepEqual(everyone.colors, { primaryColor: null, secondaryColor: null, tertiaryColor: null });
  assert.equal(api.roleFromJson({ id: 'bad' }), null);
  assert.equal(api.roleFromJson(null), null);
});

test('parseRoleColors reads single colors, gradients and the holographic style', () => {
  assert.deepEqual(api.parseRoleColors(''), { ok: true, colors: null });
  assert.deepEqual(api.parseRoleColors(null), { ok: true, colors: null });
  assert.deepEqual(api.parseRoleColors('#ff0000'), { ok: true, colors: { primaryColor: 16711680, secondaryColor: null, tertiaryColor: null } });
  assert.deepEqual(api.parseRoleColors(255), { ok: true, colors: { primaryColor: 255, secondaryColor: null, tertiaryColor: null } });
  assert.deepEqual(api.parseRoleColors('#ff0000, #00ff00'), { ok: true, colors: { primaryColor: 16711680, secondaryColor: 65280, tertiaryColor: null } });
  assert.deepEqual(api.parseRoleColors('#a9c9ff,#ffbbec,#ffc3a0'), { ok: true, colors: { primaryColor: 11127295, secondaryColor: 16759788, tertiaryColor: 16761760 } });
  assert.equal(api.parseRoleColors('red').error, 'Color must be a hex color like #ff0000.');
  assert.equal(api.parseRoleColors('#ff0000,red').error, 'Gradient must be 2 or 3 hex colors like #ff0000,#00ff00.');
  assert.equal(api.parseRoleColors('#ff0000,#00ff00,#0000ff,#ffffff').error, 'Gradient must be 2 or 3 hex colors like #ff0000,#00ff00.');
  assert.equal(api.parseRoleColors('#ff0000,#00ff00,#0000ff').error, 'Holographic gradient must be #a9c9ff,#ffbbec,#ffc3a0.');
  assert.equal(api.parseRoleColors(99999999).error, 'Color must be a hex color like #ff0000.');
});

test('roleIconCheck checks the type and the 256 KB limit', () => {
  assert.equal(api.roleIconCheck(''), '');
  assert.equal(api.roleIconCheck(PNG), '');
  assert.equal(api.roleIconCheck('data:image/gif;base64,AAAA'), '');
  assert.equal(api.roleIconCheck('data:image/webp;base64,AAAA'), 'Role icon must be a PNG, JPG or GIF data URI.');
  assert.equal(api.roleIconCheck('not-an-image'), 'Role icon must be a PNG, JPG or GIF data URI.');
  assert.equal(api.roleIconCheck('data:image/png;base64,' + 'A'.repeat(350000)), 'Role icon must be 256 KB or less.');
  assert.equal(api.ROLE_ICON_MAX_BYTES, 256 * 1024);
  assert.deepEqual(api.ROLE_GRADIENT_HOLOGRAPHIC, [11127295, 16759788, 16761760]);
});

test('createGuildRole sends gradient colors, icon and emoji', async () => {
  const seen = {};
  const result = await api.createGuildRole({
    guildId: GUILD,
    token: TOKEN,
    name: 'Sunset',
    colors: '#ff0000,#00ff00',
    icon: PNG,
    hoist: true,
    fetchImpl: mockFetch(200, { id: ROLE, name: 'Sunset', color: 16711680, colors: { primary_color: 16711680, secondary_color: 65280 }, icon: 'hash', position: 2 }, seen),
  });
  assert.equal(result.ok, true);
  assert.deepEqual(seen.body, { name: 'Sunset', color: 16711680, colors: { primary_color: 16711680, secondary_color: 65280 }, hoist: true, icon: PNG });
  assert.equal(result.role.colors.secondaryColor, 65280);
  assert.equal(result.role.icon, 'hash');

  const emojiSeen = {};
  const emoji = await api.createGuildRole({
    guildId: GUILD,
    token: TOKEN,
    name: 'Fire',
    unicodeEmoji: '🔥',
    fetchImpl: mockFetch(200, { id: ROLE2, name: 'Fire', unicode_emoji: '🔥' }, emojiSeen),
  });
  assert.equal(emoji.ok, true);
  assert.deepEqual(emojiSeen.body, { name: 'Fire', unicode_emoji: '🔥', icon: null });
  assert.equal(emoji.role.unicodeEmoji, '🔥');

  assert.equal((await api.createGuildRole({ guildId: GUILD, token: TOKEN, name: 'x', colors: '#ff0000,red' })).error, 'Gradient must be 2 or 3 hex colors like #ff0000,#00ff00.');
  assert.equal((await api.createGuildRole({ guildId: GUILD, token: TOKEN, name: 'x', colors: '#ff0000,#00ff00,#0000ff' })).error, 'Holographic gradient must be #a9c9ff,#ffbbec,#ffc3a0.');
  assert.equal((await api.createGuildRole({ guildId: GUILD, token: TOKEN, name: 'x', icon: 'bad' })).error, 'Role icon must be a PNG, JPG or GIF data URI.');
  assert.equal((await api.createGuildRole({ guildId: GUILD, token: TOKEN, name: 'x', icon: PNG, unicodeEmoji: '🔥' })).error, 'Pick a role icon or an emoji, not both.');
  assert.equal((await api.createGuildRole({ guildId: GUILD, token: TOKEN, name: 'x', unicodeEmoji: 'e'.repeat(65) })).error, 'Role emoji must be 64 characters or less.');
});

test('modifyGuildRole sends gradients, clears them and edits icon and emoji', async () => {
  const gradient = {};
  const saved = await api.modifyGuildRole({ guildId: GUILD, roleId: ROLE, colors: '#ff0000,#00ff00', token: TOKEN, fetchImpl: mockFetch(200, { id: ROLE, name: 'Sunset', color: 16711680, colors: { primary_color: 16711680, secondary_color: 65280 } }, gradient) });
  assert.equal(saved.ok, true);
  assert.deepEqual(gradient.body, { color: 16711680, colors: { primary_color: 16711680, secondary_color: 65280 } });
  assert.equal(saved.role.colors.secondaryColor, 65280);

  const holo = {};
  await api.modifyGuildRole({ guildId: GUILD, roleId: ROLE, colors: '#a9c9ff,#ffbbec,#ffc3a0', token: TOKEN, fetchImpl: mockFetch(200, { id: ROLE }, holo) });
  assert.deepEqual(holo.body, { color: 11127295, colors: { primary_color: 11127295, secondary_color: 16759788, tertiary_color: 16761760 } });

  const cleared = {};
  await api.modifyGuildRole({ guildId: GUILD, roleId: ROLE, colors: '', token: TOKEN, fetchImpl: mockFetch(200, { id: ROLE }, cleared) });
  assert.deepEqual(cleared.body, { color: 0, colors: { primary_color: 0, secondary_color: null } });

  const single = {};
  await api.modifyGuildRole({ guildId: GUILD, roleId: ROLE, colors: '#00ff00', token: TOKEN, fetchImpl: mockFetch(200, { id: ROLE }, single) });
  assert.deepEqual(single.body, { color: 65280, colors: { primary_color: 65280, secondary_color: null } });

  const both = {};
  await api.modifyGuildRole({ guildId: GUILD, roleId: ROLE, color: '#00ff00', colors: '#00ff00', token: TOKEN, fetchImpl: mockFetch(200, { id: ROLE }, both) });
  assert.deepEqual(both.body, { color: 65280, colors: { primary_color: 65280, secondary_color: null } });

  const icon = {};
  await api.modifyGuildRole({ guildId: GUILD, roleId: ROLE, icon: PNG, token: TOKEN, fetchImpl: mockFetch(200, { id: ROLE, icon: 'hash' }, icon) });
  assert.deepEqual(icon.body, { icon: PNG });

  const iconClear = {};
  await api.modifyGuildRole({ guildId: GUILD, roleId: ROLE, icon: null, token: TOKEN, fetchImpl: mockFetch(200, { id: ROLE }, iconClear) });
  assert.deepEqual(iconClear.body, { icon: null });

  const emoji = {};
  await api.modifyGuildRole({ guildId: GUILD, roleId: ROLE, unicodeEmoji: '🔥', token: TOKEN, fetchImpl: mockFetch(200, { id: ROLE, unicode_emoji: '🔥' }, emoji) });
  assert.deepEqual(emoji.body, { unicode_emoji: '🔥', icon: null });

  const emojiClear = {};
  await api.modifyGuildRole({ guildId: GUILD, roleId: ROLE, unicodeEmoji: 'none', token: TOKEN, fetchImpl: mockFetch(200, { id: ROLE }, emojiClear) });
  assert.deepEqual(emojiClear.body, { unicode_emoji: null });

  assert.equal((await api.modifyGuildRole({ guildId: GUILD, roleId: ROLE, icon: PNG, unicodeEmoji: '🔥', token: TOKEN })).error, 'Pick a role icon or an emoji, not both.');
  assert.equal((await api.modifyGuildRole({ guildId: GUILD, roleId: ROLE, colors: '#ff0000,red', token: TOKEN })).error, 'Gradient must be 2 or 3 hex colors like #ff0000,#00ff00.');
  assert.equal((await api.modifyGuildRole({ guildId: GUILD, roleId: ROLE, icon: 'bad', token: TOKEN })).error, 'Role icon must be a PNG, JPG or GIF data URI.');
});

test('modifyGuildRolePositions sends the array body and parses the role list', async () => {
  const seen = {};
  const result = await api.modifyGuildRolePositions({
    guildId: GUILD,
    token: TOKEN,
    reason: 'move up',
    positions: [{ id: ROLE, position: 3 }, { id: ROLE2, position: 1 }],
    fetchImpl: mockFetch(200, [
      { id: GUILD, name: '@everyone', color: 0, position: 0 },
      { id: ROLE, name: 'Sunset', color: 16711680, position: 3 },
      { id: ROLE2, name: 'Helpers', color: 65280, position: 1 },
    ], seen),
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/roles');
  assert.equal(seen.options.method, 'PATCH');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'move%20up');
  assert.deepEqual(seen.body, [{ id: ROLE, position: 3 }, { id: ROLE2, position: 1 }]);
  assert.equal(result.count, 3);
  assert.equal(result.roles[1].position, 3);
  assert.equal(result.roles[0].everyone, true);

  assert.equal((await api.modifyGuildRolePositions({ guildId: 'bad', token: TOKEN })).error, 'Guild ID is not valid.');
  assert.equal((await api.modifyGuildRolePositions({ guildId: GUILD, token: TOKEN, positions: [] })).error, 'Add at least one role position.');
  assert.equal((await api.modifyGuildRolePositions({ guildId: GUILD, token: TOKEN, positions: [{ id: 'bad', position: 1 }] })).error, 'Role ID is not valid.');
  assert.equal((await api.modifyGuildRolePositions({ guildId: GUILD, token: TOKEN, positions: [{ id: ROLE, position: -1 }] })).error, 'Role position must be 0 or more.');
  assert.equal((await api.modifyGuildRolePositions({ guildId: GUILD, token: TOKEN, positions: [{ id: ROLE, position: 1.5 }] })).error, 'Role position must be 0 or more.');
  assert.equal((await api.modifyGuildRolePositions({ guildId: GUILD, token: TOKEN, positions: Array.from({ length: 101 }, () => ({ id: ROLE, position: 1 })) })).error, 'Move 100 roles or less at once.');
  assert.equal((await api.modifyGuildRolePositions({ guildId: GUILD, token: TOKEN, positions: [{ id: ROLE, position: 1 }], reason: 'x'.repeat(513) })).error, 'Reason must be 512 characters or less.');
  const make = (status, body) => api.modifyGuildRolePositions({ guildId: GUILD, token: TOKEN, positions: [{ id: ROLE, position: 1 }], fetchImpl: mockFetch(status, body) });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to move roles.');
  assert.equal((await make(404, {})).error, 'Server not found.');
  const limited = await make(429, { retry_after: 2 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 2);
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
});

// --- API: event edit -------------------------------------------------------

test('getGuildScheduledEvent sends with_user_count and reads the image', async () => {
  const seen = {};
  const result = await api.getGuildScheduledEvent({
    guildId: GUILD,
    eventId: EVENT,
    token: TOKEN,
    fetchImpl: mockFetch(200, { id: EVENT, guild_id: GUILD, name: 'Game night', entity_type: 2, channel_id: CHANNEL, status: 1, image: 'coverhash', scheduled_start_time: '2026-12-31T18:00:00.000Z' }, seen),
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/scheduled-events/' + EVENT + '?with_user_count=true');
  assert.equal(seen.options.method, 'GET');
  assert.equal(result.event.image, 'coverhash');
  assert.equal(result.event.entityName, 'voice');
  assert.equal((await api.getGuildScheduledEvent({ guildId: 'bad', eventId: EVENT, token: TOKEN })).error, 'Guild ID is not valid.');
  assert.equal((await api.getGuildScheduledEvent({ guildId: GUILD, eventId: 'bad', token: TOKEN })).error, 'Event ID is not valid.');
  const make = (status, body) => api.getGuildScheduledEvent({ guildId: GUILD, eventId: EVENT, token: TOKEN, fetchImpl: mockFetch(status, body) });
  assert.equal((await make(403, {})).error, 'No permission to read that event.');
  assert.equal((await make(404, {})).error, 'Event not found. Check the event ID.');
  assert.equal((await make(200, {})).error, 'Discord did not return an event.');
});

test('modifyGuildScheduledEvent sends changed fields and checks input', async () => {
  const seen = {};
  const result = await api.modifyGuildScheduledEvent({
    guildId: GUILD,
    eventId: EVENT,
    token: TOKEN,
    name: 'Big game night',
    description: 'Bring snacks',
    start: '2026-12-31T18:00:00Z',
    end: '2026-12-31T20:00:00Z',
    entityType: 'external',
    location: 'Park',
    image: PNG,
    reason: 'new plan',
    fetchImpl: mockFetch(200, { id: EVENT, name: 'Big game night', entity_type: 3, entity_metadata: { location: 'Park' }, image: 'hash', scheduled_start_time: '2026-12-31T18:00:00.000Z', scheduled_end_time: '2026-12-31T20:00:00.000Z' }, seen),
  });
  assert.equal(result.ok, true);
  assert.equal(seen.options.method, 'PATCH');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'new%20plan');
  assert.deepEqual(seen.body, {
    name: 'Big game night',
    description: 'Bring snacks',
    scheduled_start_time: '2026-12-31T18:00:00.000Z',
    scheduled_end_time: '2026-12-31T20:00:00.000Z',
    entity_type: 3,
    channel_id: null,
    entity_metadata: { location: 'Park' },
    image: PNG,
  });
  assert.equal(result.event.location, 'Park');
  assert.equal(result.event.image, 'hash');

  const voice = {};
  await api.modifyGuildScheduledEvent({ guildId: GUILD, eventId: EVENT, entityType: 'voice', channelId: CHANNEL, token: TOKEN, fetchImpl: mockFetch(200, { id: EVENT, entity_type: 2, channel_id: CHANNEL }, voice) });
  assert.deepEqual(voice.body, { entity_type: 2, channel_id: CHANNEL });

  const clear = {};
  await api.modifyGuildScheduledEvent({ guildId: GUILD, eventId: EVENT, description: '', end: '', image: null, location: '', token: TOKEN, fetchImpl: mockFetch(200, { id: EVENT }, clear) });
  assert.deepEqual(clear.body, { description: null, scheduled_end_time: null, entity_metadata: null, image: null });

  assert.equal((await api.modifyGuildScheduledEvent({ guildId: 'bad', eventId: EVENT, token: TOKEN })).error, 'Guild ID is not valid.');
  assert.equal((await api.modifyGuildScheduledEvent({ guildId: GUILD, eventId: 'bad', token: TOKEN })).error, 'Event ID is not valid.');
  assert.equal((await api.modifyGuildScheduledEvent({ guildId: GUILD, eventId: EVENT, name: '', token: TOKEN })).error, 'Add an event name.');
  assert.equal((await api.modifyGuildScheduledEvent({ guildId: GUILD, eventId: EVENT, name: 'x'.repeat(101), token: TOKEN })).error, 'Event name must be 1 to 100 characters.');
  assert.equal((await api.modifyGuildScheduledEvent({ guildId: GUILD, eventId: EVENT, description: 'x'.repeat(1001), token: TOKEN })).error, 'Description must be 1000 characters or less.');
  assert.equal((await api.modifyGuildScheduledEvent({ guildId: GUILD, eventId: EVENT, start: '', token: TOKEN })).error, 'Add a start time.');
  assert.equal((await api.modifyGuildScheduledEvent({ guildId: GUILD, eventId: EVENT, start: 'nope', token: TOKEN })).error, 'Start time is not valid.');
  assert.equal((await api.modifyGuildScheduledEvent({ guildId: GUILD, eventId: EVENT, end: 'nope', token: TOKEN })).error, 'End time is not valid.');
  assert.equal((await api.modifyGuildScheduledEvent({ guildId: GUILD, eventId: EVENT, start: '2026-12-31T20:00:00Z', end: '2026-12-31T18:00:00Z', token: TOKEN })).error, 'End time must be after the start time.');
  assert.equal((await api.modifyGuildScheduledEvent({ guildId: GUILD, eventId: EVENT, entityType: 'bogus', token: TOKEN })).error, 'Event type must be voice, stage or external.');
  assert.equal((await api.modifyGuildScheduledEvent({ guildId: GUILD, eventId: EVENT, channelId: 'bad', token: TOKEN })).error, 'Channel ID is not valid.');
  assert.equal((await api.modifyGuildScheduledEvent({ guildId: GUILD, eventId: EVENT, location: 'x'.repeat(101), token: TOKEN })).error, 'Location must be 1 to 100 characters.');
  assert.equal((await api.modifyGuildScheduledEvent({ guildId: GUILD, eventId: EVENT, image: 'bad', token: TOKEN })).error, 'Cover image must be a PNG, JPG or GIF data URI.');
  assert.equal((await api.modifyGuildScheduledEvent({ guildId: GUILD, eventId: EVENT, image: 'data:image/png;base64,' + 'A'.repeat(12000000), token: TOKEN })).error, 'Cover image must be 8 MB or less.');
  assert.equal((await api.modifyGuildScheduledEvent({ guildId: GUILD, eventId: EVENT, token: TOKEN })).error, 'Add an event change first.');
  assert.equal((await api.modifyGuildScheduledEvent({ guildId: GUILD, eventId: EVENT, name: 'Ok', token: TOKEN, reason: 'x'.repeat(513) })).error, 'Reason must be 512 characters or less.');
  const make = (status, body) => api.modifyGuildScheduledEvent({ guildId: GUILD, eventId: EVENT, name: 'Ok', token: TOKEN, fetchImpl: mockFetch(status, body) });
  assert.equal((await make(403, {})).error, 'No permission to edit that event.');
  assert.equal((await make(404, {})).error, 'Event not found. Check the event ID.');
  assert.equal((await make(429, { retry_after: 1 })).rateLimited, true);
  assert.equal(api.EVENT_IMAGE_MAX_BYTES, 8 * 1024 * 1024);
});

test('createGuildScheduledEvent accepts a cover image', async () => {
  const seen = {};
  const result = await api.createGuildScheduledEvent({ guildId: GUILD, token: TOKEN, name: 'Game night', start: '2026-12-31T18:00:00Z', entityType: 'voice', channelId: CHANNEL, image: PNG, fetchImpl: mockFetch(200, { id: EVENT, name: 'Game night', entity_type: 2, channel_id: CHANNEL, image: 'hash' }, seen) });
  assert.equal(result.ok, true);
  assert.equal(seen.body.image, PNG);
  assert.equal(result.event.image, 'hash');
  assert.equal((await api.createGuildScheduledEvent({ guildId: GUILD, token: TOKEN, name: 'x', start: '2026-12-31T18:00:00Z', entityType: 'voice', channelId: CHANNEL, image: 'bad' })).error, 'Cover image must be a PNG, JPG or GIF data URI.');
});

// --- API: auto mod edit ----------------------------------------------------

test('getAutoModRule reads one rule and maps errors', async () => {
  const seen = {};
  const result = await api.getAutoModRule({
    guildId: GUILD,
    ruleId: RULE,
    token: TOKEN,
    fetchImpl: mockFetch(200, {
      id: RULE,
      guild_id: GUILD,
      name: 'Block bad words',
      creator_id: USER,
      event_type: 1,
      trigger_type: 1,
      trigger_metadata: { keyword_filter: ['badword'], regex_patterns: ['(b|c)at'], allow_list: ['goodword'] },
      actions: [{ type: 1, metadata: { custom_message: 'Keep it friendly' } }, { type: 2, metadata: { channel_id: CHANNEL } }],
      enabled: true,
      exempt_roles: [ROLE],
      exempt_channels: [CHANNEL],
    }, seen),
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/auto-moderation/rules/' + RULE);
  assert.equal(seen.options.method, 'GET');
  assert.equal(result.rule.name, 'Block bad words');
  assert.deepEqual(result.rule.keywords, ['badword']);
  assert.deepEqual(result.rule.regexPatterns, ['(b|c)at']);
  assert.deepEqual(result.rule.allowList, ['goodword']);
  assert.equal(result.rule.actions.length, 2);
  assert.equal(result.rule.actions[0].customMessage, 'Keep it friendly');
  assert.equal(result.rule.actions[1].channelId, CHANNEL);
  assert.equal(result.rule.enabled, true);
  assert.deepEqual(result.rule.exemptRoles, [ROLE]);
  assert.equal((await api.getAutoModRule({ guildId: 'bad', ruleId: RULE, token: TOKEN })).error, 'Guild ID is not valid.');
  assert.equal((await api.getAutoModRule({ guildId: GUILD, ruleId: 'bad', token: TOKEN })).error, 'Rule ID is not valid.');
  const make = (status, body) => api.getAutoModRule({ guildId: GUILD, ruleId: RULE, token: TOKEN, fetchImpl: mockFetch(status, body) });
  assert.equal((await make(403, {})).error, 'No permission to read auto mod rules.');
  assert.equal((await make(404, {})).error, 'Rule not found. Check the rule ID.');
  assert.equal((await make(200, {})).error, 'Discord did not return a rule.');
});

test('modifyAutoModRule edits the trigger, actions, exempt lists and state', async () => {
  const seen = {};
  const result = await api.modifyAutoModRule({
    guildId: GUILD,
    ruleId: RULE,
    token: TOKEN,
    name: 'Block bad words',
    trigger: 'keyword',
    keywords: 'badword, scam*',
    regex: '(b|c)at',
    allowList: 'goodword',
    action: 'timeout',
    minutes: 30,
    alertChannelId: CHANNEL,
    exemptRoles: ROLE,
    exemptChannels: CHANNEL,
    enabled: false,
    reason: 'tune',
    fetchImpl: mockFetch(200, { id: RULE, name: 'Block bad words', trigger_type: 1, trigger_metadata: { keyword_filter: ['badword', 'scam*'], regex_patterns: ['(b|c)at'], allow_list: ['goodword'] }, actions: [{ type: 3, metadata: { duration_seconds: 1800 } }, { type: 2, metadata: { channel_id: CHANNEL } }], exempt_roles: [ROLE], exempt_channels: [CHANNEL], enabled: false }, seen),
  });
  assert.equal(result.ok, true);
  assert.equal(seen.options.method, 'PATCH');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'tune');
  assert.deepEqual(seen.body, {
    enabled: false,
    name: 'Block bad words',
    trigger_metadata: { keyword_filter: ['badword', 'scam*'], regex_patterns: ['(b|c)at'], allow_list: ['goodword'] },
    event_type: 1,
    actions: [{ type: 3, metadata: { duration_seconds: 1800 } }, { type: 2, metadata: { channel_id: CHANNEL } }],
    exempt_roles: [ROLE],
    exempt_channels: [CHANNEL],
  });
  assert.equal(result.rule.enabled, false);
  assert.equal(result.rule.actions[0].durationSeconds, 1800);

  const preset = {};
  await api.modifyAutoModRule({ guildId: GUILD, ruleId: RULE, trigger: 'preset', preset: 'slurs', allowList: 'ok', action: 'block', customMessage: 'No slurs', token: TOKEN, fetchImpl: mockFetch(200, { id: RULE }, preset) });
  assert.deepEqual(preset.body, { trigger_metadata: { presets: [3], allow_list: ['ok'] }, event_type: 1, actions: [{ type: 1, metadata: { custom_message: 'No slurs' } }] });

  const mention = {};
  await api.modifyAutoModRule({ guildId: GUILD, ruleId: RULE, trigger: 'mention', mentionLimit: 8, mentionRaid: true, action: 'alert', alertChannelId: CHANNEL, token: TOKEN, fetchImpl: mockFetch(200, { id: RULE }, mention) });
  assert.deepEqual(mention.body, { trigger_metadata: { mention_total_limit: 8, mention_raid_protection_enabled: true }, event_type: 1, actions: [{ type: 2, metadata: { channel_id: CHANNEL } }] });

  const spam = {};
  await api.modifyAutoModRule({ guildId: GUILD, ruleId: RULE, trigger: 'spam', action: 'interaction', exemptRoles: '', exemptChannels: '', token: TOKEN, fetchImpl: mockFetch(200, { id: RULE }, spam) });
  assert.deepEqual(spam.body, { trigger_metadata: {}, event_type: 1, actions: [{ type: 4 }], exempt_roles: [], exempt_channels: [] });

  const profile = {};
  await api.modifyAutoModRule({ guildId: GUILD, ruleId: RULE, trigger: 'profile', keywords: 'bad bio', action: 'block', token: TOKEN, fetchImpl: mockFetch(200, { id: RULE }, profile) });
  assert.deepEqual(profile.body, { trigger_metadata: { keyword_filter: ['bad bio'] }, event_type: 2, actions: [{ type: 1 }] });

  assert.equal((await api.modifyAutoModRule({ guildId: GUILD, ruleId: RULE, trigger: 'bogus', token: TOKEN })).error, 'Trigger must be keyword, spam, preset, mention or profile.');
  assert.equal((await api.modifyAutoModRule({ guildId: GUILD, ruleId: RULE, trigger: 'keyword', keywords: '', regex: '', token: TOKEN })).error, 'Add at least one keyword or regex.');
  assert.equal((await api.modifyAutoModRule({ guildId: GUILD, ruleId: RULE, trigger: 'preset', preset: 'bogus', token: TOKEN })).error, 'Preset must be profanity, sexual or slurs.');
  assert.equal((await api.modifyAutoModRule({ guildId: GUILD, ruleId: RULE, trigger: 'mention', mentionLimit: 51, token: TOKEN })).error, 'Mention limit must be 1 to 50.');
  assert.equal((await api.modifyAutoModRule({ guildId: GUILD, ruleId: RULE, trigger: 'keyword', keywords: 'x', action: 'bogus', token: TOKEN })).error, 'Action must be block, alert, timeout or interaction.');
  assert.equal((await api.modifyAutoModRule({ guildId: GUILD, ruleId: RULE, trigger: 'preset', preset: 'slurs', action: 'timeout', token: TOKEN })).error, 'Timeout works only with keyword or mention spam rules.');
  assert.equal((await api.modifyAutoModRule({ guildId: GUILD, ruleId: RULE, trigger: 'keyword', keywords: 'x', action: 'alert', token: TOKEN })).error, 'Add an alert channel ID.');
  assert.equal((await api.modifyAutoModRule({ guildId: GUILD, ruleId: RULE, trigger: 'keyword', keywords: 'x', action: 'alert', alertChannelId: 'bad', token: TOKEN })).error, 'Alert channel ID is not valid.');
  assert.equal((await api.modifyAutoModRule({ guildId: GUILD, ruleId: RULE, trigger: 'keyword', keywords: 'x', action: 'timeout', minutes: 0, token: TOKEN })).error, 'Timeout minutes must be 1 to 40320.');
  assert.equal((await api.modifyAutoModRule({ guildId: GUILD, ruleId: RULE, trigger: 'keyword', keywords: 'x', action: 'block', customMessage: 'x'.repeat(151), token: TOKEN })).error, 'Custom message must be 150 characters or less.');
  assert.equal((await api.modifyAutoModRule({ guildId: GUILD, ruleId: RULE, exemptRoles: 'bad', token: TOKEN })).error, 'Exempt role IDs must be 15 to 22 digits, separated by commas.');
  assert.equal((await api.modifyAutoModRule({ guildId: GUILD, ruleId: RULE, exemptChannels: 'bad', token: TOKEN })).error, 'Exempt channel IDs must be 15 to 22 digits, separated by commas.');
  assert.equal((await api.modifyAutoModRule({ guildId: GUILD, ruleId: RULE, token: TOKEN })).error, 'Add a rule change first.');
  const make = (status, body) => api.modifyAutoModRule({ guildId: GUILD, ruleId: RULE, enabled: true, token: TOKEN, fetchImpl: mockFetch(status, body) });
  assert.equal((await make(403, {})).error, 'No permission to edit auto mod rules.');
  assert.equal((await make(404, {})).error, 'Rule not found. Check the rule ID.');
  assert.equal((await make(429, { retry_after: 1 })).rateLimited, true);
});

// --- API: webhook edit -----------------------------------------------------

test('getWebhook reads one webhook and maps errors', async () => {
  const seen = {};
  const result = await api.getWebhook({ webhookId: WEBHOOK, token: TOKEN, fetchImpl: mockFetch(200, { id: WEBHOOK, name: 'News', channel_id: CHANNEL, guild_id: GUILD, type: 1, avatar: 'hash' }, seen) });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/webhooks/' + WEBHOOK);
  assert.equal(seen.options.method, 'GET');
  assert.equal(result.webhook.name, 'News');
  assert.equal(result.webhook.channelId, CHANNEL);
  assert.equal(result.webhook.avatar, 'hash');
  assert.equal(result.webhook.url, '');
  assert.equal((await api.getWebhook({ webhookId: 'bad', token: TOKEN })).error, 'Webhook ID is not valid.');
  const make = (status, body) => api.getWebhook({ webhookId: WEBHOOK, token: TOKEN, fetchImpl: mockFetch(status, body) });
  assert.equal((await make(403, {})).error, 'No permission to read that webhook.');
  assert.equal((await make(404, {})).error, 'Webhook not found. Check the webhook ID.');
  assert.equal((await make(200, {})).error, 'Discord did not return a webhook.');
});

test('modifyWebhook edits name, avatar and channel with checks', async () => {
  const seen = {};
  const result = await api.modifyWebhook({ webhookId: WEBHOOK, token: TOKEN, name: 'News 2', avatar: PNG, channelId: CHANNEL, reason: 'move', fetchImpl: mockFetch(200, { id: WEBHOOK, name: 'News 2', channel_id: CHANNEL, avatar: 'hash', type: 1 }, seen) });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/webhooks/' + WEBHOOK);
  assert.equal(seen.options.method, 'PATCH');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'move');
  assert.deepEqual(seen.body, { name: 'News 2', avatar: PNG, channel_id: CHANNEL });
  assert.equal(result.webhook.name, 'News 2');
  assert.equal(result.webhook.avatar, 'hash');

  const clear = {};
  await api.modifyWebhook({ webhookId: WEBHOOK, avatar: null, token: TOKEN, fetchImpl: mockFetch(200, { id: WEBHOOK, name: 'News' }, clear) });
  assert.deepEqual(clear.body, { avatar: null });

  assert.equal((await api.modifyWebhook({ webhookId: 'bad', token: TOKEN })).error, 'Webhook ID is not valid.');
  assert.equal((await api.modifyWebhook({ webhookId: WEBHOOK, name: '', token: TOKEN })).error, 'Add a webhook name.');
  assert.equal((await api.modifyWebhook({ webhookId: WEBHOOK, name: 'x'.repeat(81), token: TOKEN })).error, 'Webhook name must be 1 to 80 characters.');
  assert.equal((await api.modifyWebhook({ webhookId: WEBHOOK, name: 'Discord bot', token: TOKEN })).error, 'Webhook name cannot contain clyde or discord.');
  assert.equal((await api.modifyWebhook({ webhookId: WEBHOOK, avatar: 'bad', token: TOKEN })).error, 'Avatar must be a PNG, JPG, GIF or WebP data URI.');
  assert.equal((await api.modifyWebhook({ webhookId: WEBHOOK, avatar: 'data:image/png;base64,' + 'A'.repeat(15000000), token: TOKEN })).error, 'Avatar must be 10 MB or less.');
  assert.equal((await api.modifyWebhook({ webhookId: WEBHOOK, channelId: '', token: TOKEN })).error, 'Add a channel ID.');
  assert.equal((await api.modifyWebhook({ webhookId: WEBHOOK, channelId: 'bad', token: TOKEN })).error, 'Channel ID is not valid.');
  assert.equal((await api.modifyWebhook({ webhookId: WEBHOOK, token: TOKEN })).error, 'Add a webhook change first.');
  assert.equal((await api.modifyWebhook({ webhookId: WEBHOOK, name: 'Ok', token: TOKEN, reason: 'x'.repeat(513) })).error, 'Reason must be 512 characters or less.');
  const make = (status, body) => api.modifyWebhook({ webhookId: WEBHOOK, name: 'Ok', token: TOKEN, fetchImpl: mockFetch(status, body) });
  assert.equal((await make(403, {})).error, 'No permission to edit that webhook.');
  assert.equal((await make(404, {})).error, 'Webhook not found. Check the webhook ID.');
  assert.equal((await make(429, { retry_after: 1 })).rateLimited, true);
});

// --- API: my DMs -----------------------------------------------------------

test('dmChannelFromJson reads DM and group DM channels', () => {
  const dm = api.dmChannelFromJson({ id: CHANNEL, type: 1, recipients: [{ id: USER, username: 'ana', global_name: 'Ana', bot: false }], last_message_id: EVENT });
  assert.deepEqual(dm, {
    id: CHANNEL,
    type: 1,
    typeName: 'dm',
    name: 'Ana',
    recipients: [{ id: USER, username: 'ana', globalName: 'Ana', name: 'Ana', bot: false }],
    recipientCount: 1,
    lastMessageId: EVENT,
  });
  const group = api.dmChannelFromJson({ id: ROLE, type: 3, name: 'Squad', recipients: [{ id: USER, username: 'ana' }, { id: USER2, username: 'bob', global_name: 'Bob' }] });
  assert.equal(group.typeName, 'group dm');
  assert.equal(group.name, 'Squad');
  assert.equal(group.recipientCount, 2);
  assert.equal(group.recipients[0].name, 'ana');
  assert.equal(group.recipients[1].name, 'Bob');
  assert.equal(api.dmChannelFromJson({ id: 'bad' }), null);
  assert.equal(api.dmChannelFromJson(null), null);
  assert.equal(api.userDmsUrl(), BASE + '/users/@me/channels');
});

test('listUserDms sends a GET and maps errors', async () => {
  const seen = {};
  const result = await api.listUserDms({ token: TOKEN, fetchImpl: mockFetch(200, [{ id: CHANNEL, type: 1, recipients: [{ id: USER, username: 'ana' }] }, { id: ROLE, type: 3, name: 'Squad', recipients: [] }, { id: 'bad' }], seen) });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/users/@me/channels');
  assert.equal(seen.options.method, 'GET');
  assert.equal(result.count, 2);
  assert.equal(result.channels[0].name, 'ana');
  assert.equal(result.channels[1].typeName, 'group dm');
  assert.equal((await api.listUserDms({ token: '' })).error, 'Add a token.');
  const make = (status, body) => api.listUserDms({ token: TOKEN, fetchImpl: mockFetch(status, body) });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to read your DMs.');
  assert.equal((await make(404, {})).error, 'User not found.');
  assert.equal((await make(429, { retry_after: 3 })).rateLimited, true);
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
});

// --- Shell and panel -------------------------------------------------------

test('the shell ships the role extras, event edit, auto mod edit, webhook edit and my DMs', () => {
  for (const pin of [
    'id="roleNewIcon"',
    'id="roleNewEmoji"',
    'id="roleNewIconNote"',
    'id="roleEditIcon"',
    'id="roleEditEmoji"',
    'id="roleEditIconNote"',
    'data-act="clearRoleIcon"',
    'optional · list, edit, move, colors and icons',
    'Gradients need the server ENHANCED_ROLE_COLORS feature; icons need ROLE_ICONS.',
    'id="eventEditId"',
    'id="eventEditName"',
    'id="eventEditDesc"',
    'id="eventEditStart"',
    'id="eventEditEnd"',
    'id="eventEditType"',
    'id="eventEditChannel"',
    'id="eventEditLocation"',
    'id="eventEditImage"',
    'id="eventEditReason"',
    'id="eventEditNote"',
    'id="eventEditImageNote"',
    'data-act="loadEvent"',
    'data-act="saveEvent"',
    'data-act="clearEventImage"',
    'optional · list, create or edit server events',
    'edit loads one event and saves its name, description, times, type, channel, location, cover image and reason.',
    'id="autoModEditId"',
    'id="autoModEditName"',
    'id="autoModEditAction"',
    'id="autoModEditPreset"',
    'id="autoModEditKeywords"',
    'id="autoModEditRegex"',
    'id="autoModEditAllow"',
    'id="autoModEditMention"',
    'id="autoModEditAlertChannel"',
    'id="autoModEditMinutes"',
    'id="autoModEditMessage"',
    'id="autoModEditExemptRoles"',
    'id="autoModEditExemptChannels"',
    'id="autoModEditEnabled"',
    'id="autoModEditReason"',
    'id="autoModEditNote"',
    'data-act="loadAutoModRule"',
    'data-act="saveAutoModRule"',
    'optional · list, create or edit auto mod rules',
    'edit loads one rule and saves its name, trigger details, action, exempt lists and on/off state.',
    'id="webhookEditId"',
    'id="webhookEditName"',
    'id="webhookEditAvatar"',
    'id="webhookEditChannel"',
    'id="webhookEditReason"',
    'id="webhookEditNote"',
    'data-act="loadWebhook"',
    'data-act="saveWebhook"',
    'data-act="clearWebhookAvatar"',
    'optional · create, list or edit webhooks',
    'edit loads one webhook and saves a new name, avatar, channel or reason.',
    'id="dmAllList"',
    'id="dmAllNote"',
    'data-act="loadDms"',
    'load my DMs lists your DM and group DM channels with copy and use.',
  ]) {
    assert.ok(shell.includes(pin), pin + ' is in the shell');
  }
});

test('the panel wires the role extras, event edit, auto mod edit, webhook edit and my DMs', () => {
  for (const fn of ['roleHex', 'roleColorText', 'roleColorMeta', 'paintRoleIconNotes', 'readRoleIconFile', 'clearRoleIcon', 'moveRole', 'paintEventImageNote', 'readEventImageFile', 'clearEventImage', 'eventEntityKey', 'fillEventEdit', 'editEventRow', 'loadEvent', 'saveEvent', 'autoModTriggerKey', 'autoModActionKey', 'autoModPresetKey', 'fillAutoModEdit', 'editAutoModRow', 'loadAutoModRule', 'saveAutoModRule', 'paintWebhookEditNote', 'readWebhookAvatarFile', 'clearWebhookAvatar', 'fillWebhookEdit', 'editWebhookRow', 'loadWebhookEdit', 'saveWebhookEdit', 'paintDms', 'useDmRow', 'loadDms']) {
    assert.ok(ui.includes('function ' + fn + '('), fn + ' is in ui.js');
  }
  for (const ref of ['roleNewIcon', 'roleNewEmoji', 'roleNewIconNote', 'roleEditIcon', 'roleEditEmoji', 'roleEditIconNote', 'eventEditId', 'eventEditName', 'eventEditDesc', 'eventEditStart', 'eventEditEnd', 'eventEditType', 'eventEditChannel', 'eventEditLocation', 'eventEditImage', 'eventEditReason', 'eventEditNote', 'eventEditImageNote', 'autoModEditId', 'autoModEditName', 'autoModEditAction', 'autoModEditPreset', 'autoModEditKeywords', 'autoModEditRegex', 'autoModEditAllow', 'autoModEditMention', 'autoModEditAlertChannel', 'autoModEditMinutes', 'autoModEditMessage', 'autoModEditExemptRoles', 'autoModEditExemptChannels', 'autoModEditEnabled', 'autoModEditReason', 'autoModEditNote', 'webhookEditId', 'webhookEditName', 'webhookEditAvatar', 'webhookEditChannel', 'webhookEditReason', 'webhookEditNote', 'dmAllList', 'dmAllNote']) {
    assert.ok(ui.includes(ref + ': $('), ref + ' ref is wired');
  }
  for (const pin of [
    'let roleNewIconData = null;',
    'let roleEditIconData = null;',
    'let roleEditIconClear = false;',
    'let eventEditLoaded = null;',
    'let eventImageData = null;',
    'let eventImageClear = false;',
    'let autoModEditLoaded = null;',
    'let webhookEditLoaded = null;',
    'let webhookAvatarData = null;',
    'let webhookAvatarClear = false;',
    'let dmList = [];',
    'let dmsLoaded = false;',
    "const clearRoleIconButton = shell.querySelector('[data-act=\"clearRoleIcon\"]');",
    "const loadEventButton = shell.querySelector('[data-act=\"loadEvent\"]');",
    "const saveEventButton = shell.querySelector('[data-act=\"saveEvent\"]');",
    "const clearEventImageButton = shell.querySelector('[data-act=\"clearEventImage\"]');",
    "const loadAutoModRuleButton = shell.querySelector('[data-act=\"loadAutoModRule\"]');",
    "const saveAutoModRuleButton = shell.querySelector('[data-act=\"saveAutoModRule\"]');",
    "const loadWebhookEditButton = shell.querySelector('[data-act=\"loadWebhook\"]');",
    "const saveWebhookEditButton = shell.querySelector('[data-act=\"saveWebhook\"]');",
    "const clearWebhookAvatarButton = shell.querySelector('[data-act=\"clearWebhookAvatar\"]');",
    "const loadDmsButton = shell.querySelector('[data-act=\"loadDms\"]');",
    "setNotice('Role icon must be 256 KB or less.', 'bad');",
    "setNotice('Role emoji must be 64 characters or less.', 'bad');",
    "setNotice('Pick a role icon or an emoji, not both.', 'bad');",
    "setNotice('Cover image must be 8 MB or less.', 'bad');",
    "setNotice('Avatar must be 10 MB or less.', 'bad');",
    "setNotice('Load the event first.', 'bad');",
    "setNotice('Load the rule first.', 'bad');",
    "setNotice('Load the webhook first.', 'bad');",
    "setNotice('Nothing changed.');",
    "setNotice(dir > 0 ? 'That role is already at the top.' : 'That role is already at the bottom.', 'bad');",
    "setNotice('DM channel ' + row.id + ' is the target.');",
    "const text = 'Moved role @' + (row.name || row.id) + ' to position ' + (moved ? moved.position : '?') + '.';",
    "const text = 'Saved event \"' + (result.event.name || eventId) + '\".';",
    "const text = 'Saved rule \"' + (result.rule.name || ruleId) + '\".';",
    "const text = 'Saved webhook \"' + (result.webhook.name || webhookId) + '\".';",
    "if (field('roleNewEmoji')) field('roleNewEmoji').value = '';",
    "if (field('roleEditEmoji')) field('roleEditEmoji').value = '';",
    "if (field('eventEditId')) field('eventEditId').value = '';",
    "if (field('autoModEditId')) field('autoModEditId').value = '';",
    "if (field('webhookEditId')) field('webhookEditId').value = '';",
    'roleNewIconData = null;',
    'roleEditIconData = null;',
    'eventEditLoaded = null;',
    'eventImageData = null;',
    'autoModEditLoaded = null;',
    'webhookEditLoaded = null;',
    'webhookAvatarData = null;',
    'dmList = [];',
    'paintRoleIconNotes();',
    'paintEventImageNote();',
    'paintDms();',
    'paintWebhookEditNote();',
    "|| node === field('roleNewEmoji') || node === field('roleEditEmoji')",
    "|| node === field('eventEditId') || node === field('eventEditName') || node === field('eventEditDesc')",
    "|| node === field('autoModEditId') || node === field('autoModEditName') || node === field('autoModEditAction')",
    "|| node === field('webhookEditId') || node === field('webhookEditName') || node === field('webhookEditChannel')",
    "for (const id of ['roleNewEmoji', 'roleEditEmoji', 'eventEditId', 'eventEditName', 'eventEditDesc', 'eventEditStart', 'eventEditEnd', 'eventEditChannel', 'eventEditLocation', 'eventEditReason', 'autoModEditId', 'autoModEditName', 'autoModEditKeywords', 'autoModEditRegex', 'autoModEditAllow', 'autoModEditMention', 'autoModEditAlertChannel', 'autoModEditMinutes', 'autoModEditMessage', 'autoModEditExemptRoles', 'autoModEditExemptChannels', 'autoModEditReason', 'webhookEditId', 'webhookEditName', 'webhookEditChannel', 'webhookEditReason']) {",
    "|| input.id === 'roleNewEmoji' || input.id === 'roleNewIcon'",
    "|| input.id === 'webhookEditReason' || input.id === 'memberListLimit' || input.id === 'memberListAfter' || input.id === 'eventRecurrence' || input.id === 'eventWeekday' || input.id === 'eventNth' || input.id === 'eventMonth' || input.id === 'eventMonthDay' || input.id === 'eventEditRecurrence' || input.id === 'eventEditWeekday' || input.id === 'eventEditNth' || input.id === 'eventEditMonth' || input.id === 'eventEditMonthDay' || input.id === 'inviteTargetBulk') continue;",
    "if (refs.eventEditNote) refs.eventEditNote.textContent = 'Press edit on an event or load one by ID. Empty fields stay the same.';",
    "if (refs.autoModEditNote) refs.autoModEditNote.textContent = 'Load a rule first, then save. The trigger type stays the same.';",
    "if (refs.webhookEditNote) refs.webhookEditNote.textContent = 'Press edit on a webhook or load one by ID. Empty fields stay the same.';",
    "if (refs.dmAllNote) refs.dmAllNote.textContent = 'List your DM and group DM channels with a saved token.';",
  ]) {
    assert.ok(ui.includes(pin), pin + ' is in ui.js');
  }
});

test('the version, changelog, readme and verify docs match 1.83.0', () => {
  assert.equal(pkg.version, '1.83.0');
  assert.match(built, /@version\s+1\.83\.0/);
  assert.ok(ui.includes("const VERSION = '1.83.0';"));
  assert.match(meta, /@version\s+1\.83\.0/);
  assert.ok(changelog.includes('## 1.83.0'));
  assert.ok(readme.includes('1.83.0'));
  assert.ok(verify.includes('## 93.'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND139.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.81.0.md')));
  assert.equal(pkg.scripts['test:round139'], 'node tools/round139-check.js');
});

test('the built bundle carries the role extras, event edit, auto mod edit, webhook edit and my DMs', () => {
  for (const pin of [
    'roleFromJson',
    'parseRoleColors',
    'roleIconCheck',
    'modifyGuildRolePositions',
    'getGuildScheduledEvent',
    'modifyGuildScheduledEvent',
    'getAutoModRule',
    'getWebhook',
    'modifyWebhook',
    'dmChannelFromJson',
    'listUserDms',
    'id="roleNewIcon"',
    'data-act="clearRoleIcon"',
    'id="eventEditId"',
    'data-act="loadEvent"',
    'id="autoModEditId"',
    'data-act="loadAutoModRule"',
    'id="webhookEditId"',
    'data-act="loadWebhook"',
    'id="dmAllList"',
    'data-act="loadDms"',
    'function moveRole(',
    'function saveEvent(',
    'function saveAutoModRule(',
    'function saveWebhookEdit(',
    'function loadDms(',
    'Pick a role icon or an emoji, not both.',
    'Holographic gradient must be #a9c9ff,#ffbbec,#ffc3a0.',
    'Cover image must be 8 MB or less.',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
