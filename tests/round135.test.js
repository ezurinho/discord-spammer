'use strict';

// Round 135: server settings, widget, onboarding, integrations, stage,
// voice, role edit, member edit, channel overwrites and channel move.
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
const CHANNEL2 = '123456789012345679';
const ROLE = '423456789012345678';
const USER = '300234059000000001';
const INTEGRATION = '555555555555555555';
const STAGE = '666666666666666666';
const EVENT = '777777777777777777';
const TOKEN = 'test-token.payload.signature';
const BASE = 'https://discord.com/api/v9';

function mockFetch(status, body, seen) {
  return async (url, options) => {
    if (seen) {
      seen.url = url;
      seen.options = options;
      seen.body = options && options.body ? JSON.parse(options.body) : null;
    }
    return { status, headers: {}, json: async () => body };
  };
}

// --- API: server settings -------------------------------------------------

test('server URLs build the routes and check IDs', () => {
  assert.equal(api.guildUrl(GUILD), BASE + '/guilds/' + GUILD);
  assert.equal(api.guildUrl(GUILD, 'https://ptb.discord.com'), 'https://ptb.discord.com/api/v9/guilds/' + GUILD);
  assert.equal(api.guildPreviewUrl(GUILD), BASE + '/guilds/' + GUILD + '/preview');
  assert.equal(api.guildVanityUrl(GUILD), BASE + '/guilds/' + GUILD + '/vanity-url');
  assert.equal(api.guildIncidentActionsUrl(GUILD), BASE + '/guilds/' + GUILD + '/incident-actions');
  assert.throws(() => api.guildUrl('abc'), { message: 'Guild ID is not valid.' });
  assert.equal(api.GUILD_NAME_MIN, 2);
  assert.equal(api.GUILD_NAME_MAX, 100);
  assert.equal(api.GUILD_DESCRIPTION_MAX, 120);
  assert.deepEqual(api.AFK_TIMEOUTS, [60, 300, 900, 1800, 3600]);
  assert.equal(api.VERIFICATION_LEVELS.very_high, 4);
  assert.equal(api.NOTIFICATION_LEVELS.mentions, 1);
  assert.equal(api.CONTENT_FILTERS.all, 2);
  assert.equal(api.INCIDENT_MAX_MINUTES, 1440);
});

test('guildFromJson reads counts, levels, features and incidents', () => {
  const guild = api.guildFromJson({
    id: GUILD,
    name: 'Test server',
    description: 'A nice place',
    owner_id: USER,
    verification_level: 3,
    default_message_notifications: 1,
    explicit_content_filter: 2,
    afk_channel_id: CHANNEL,
    afk_timeout: 900,
    system_channel_id: CHANNEL2,
    rules_channel_id: CHANNEL,
    public_updates_channel_id: CHANNEL2,
    safety_alerts_channel_id: CHANNEL,
    premium_progress_bar_enabled: true,
    premium_tier: 2,
    premium_subscription_count: 7,
    features: ['COMMUNITY', 'NEWS', ''],
    approximate_member_count: 120,
    approximate_presence_count: 30,
    vanity_url_code: 'test',
    incidents_data: { invites_disabled_until: '2026-12-23T20:00:00.000Z', dms_disabled_until: null },
  });
  assert.equal(guild.id, GUILD);
  assert.equal(guild.name, 'Test server');
  assert.equal(guild.description, 'A nice place');
  assert.equal(guild.ownerId, USER);
  assert.equal(guild.verificationLevel, 3);
  assert.equal(guild.verificationName, 'high');
  assert.equal(guild.notifications, 1);
  assert.equal(guild.notificationName, 'only mentions');
  assert.equal(guild.contentFilter, 2);
  assert.equal(guild.contentFilterName, 'all members');
  assert.equal(guild.afkChannelId, CHANNEL);
  assert.equal(guild.afkTimeout, 900);
  assert.equal(guild.systemChannelId, CHANNEL2);
  assert.equal(guild.rulesChannelId, CHANNEL);
  assert.equal(guild.publicUpdatesChannelId, CHANNEL2);
  assert.equal(guild.safetyAlertsChannelId, CHANNEL);
  assert.equal(guild.boostBar, true);
  assert.equal(guild.premiumTier, 2);
  assert.equal(guild.boostCount, 7);
  assert.deepEqual(guild.features, ['COMMUNITY', 'NEWS']);
  assert.equal(guild.memberCount, 120);
  assert.equal(guild.presenceCount, 30);
  assert.equal(guild.vanityCode, 'test');
  assert.equal(guild.incidents.invitesDisabledUntil, '2026-12-23T20:00:00.000Z');
  assert.equal(guild.incidents.dmsDisabledUntil, '');
  const empty = api.guildFromJson({});
  assert.equal(empty.id, '');
  assert.equal(empty.verificationName, 'none');
  assert.equal(empty.afkTimeout, 300);
  assert.deepEqual(empty.features, []);
});

test('getGuild sends a GET with counts', async () => {
  const seen = {};
  const result = await api.getGuild({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: mockFetch(200, { id: GUILD, name: 'Test server', approximate_member_count: 5 }, seen),
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '?with_counts=true');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(result.guild.name, 'Test server');
  assert.equal(result.guild.memberCount, 5);
  assert.equal((await api.getGuild({ guildId: 'abc', token: TOKEN })).error, 'Guild ID is not valid.');
  assert.equal((await api.getGuild({ guildId: GUILD, token: '' })).error, 'Add a token.');
  const make = (status, body) => api.getGuild({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(status, body) });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to read that server.');
  assert.equal((await make(404, {})).error, 'Server not found.');
  assert.equal((await make(429, { retry_after: 2 })).retryAfter, 2);
});

test('modifyGuild sends a PATCH with the edited fields and reason', async () => {
  const seen = {};
  const result = await api.modifyGuild({
    guildId: GUILD,
    name: 'New name',
    description: 'New text',
    verificationLevel: 2,
    notifications: 1,
    contentFilter: 1,
    afkTimeout: 300,
    afkChannelId: CHANNEL,
    systemChannelId: '',
    rulesChannelId: 'none',
    publicUpdatesChannelId: CHANNEL2,
    safetyAlertsChannelId: '',
    boostBar: true,
    reason: 'clean up',
    token: TOKEN,
    fetchImpl: mockFetch(200, { id: GUILD, name: 'New name', description: 'New text' }, seen),
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD);
  assert.equal(seen.options.method, 'PATCH');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'clean%20up');
  assert.deepEqual(seen.body, {
    name: 'New name',
    description: 'New text',
    verification_level: 2,
    default_message_notifications: 1,
    explicit_content_filter: 1,
    afk_timeout: 300,
    afk_channel_id: CHANNEL,
    system_channel_id: null,
    rules_channel_id: null,
    public_updates_channel_id: CHANNEL2,
    safety_alerts_channel_id: null,
    premium_progress_bar_enabled: true,
  });
  assert.equal(result.guild.name, 'New name');
  const clear = {};
  await api.modifyGuild({ guildId: GUILD, description: '', token: TOKEN, fetchImpl: mockFetch(200, { id: GUILD }, clear) });
  assert.deepEqual(clear.body, { description: null });
  assert.equal((await api.modifyGuild({ guildId: GUILD, name: 'x', token: TOKEN })).error, 'Server name must be 2 to 100 characters.');
  assert.equal((await api.modifyGuild({ guildId: GUILD, name: 'x'.repeat(101), token: TOKEN })).error, 'Server name must be 2 to 100 characters.');
  assert.equal((await api.modifyGuild({ guildId: GUILD, description: 'x'.repeat(121), token: TOKEN })).error, 'Description must be 120 characters or less.');
  assert.equal((await api.modifyGuild({ guildId: GUILD, verificationLevel: 5, token: TOKEN })).error, 'Verification level must be 0 to 4.');
  assert.equal((await api.modifyGuild({ guildId: GUILD, notifications: 2, token: TOKEN })).error, 'Notifications must be 0 or 1.');
  assert.equal((await api.modifyGuild({ guildId: GUILD, contentFilter: 3, token: TOKEN })).error, 'Content filter must be 0 to 2.');
  assert.equal((await api.modifyGuild({ guildId: GUILD, afkTimeout: 120, token: TOKEN })).error, 'AFK timeout must be 60, 300, 900, 1800 or 3600 seconds.');
  assert.equal((await api.modifyGuild({ guildId: GUILD, afkChannelId: 'abc', token: TOKEN })).error, 'AFK channel ID is not valid.');
  assert.equal((await api.modifyGuild({ guildId: GUILD, boostBar: 'yes', token: TOKEN })).error, 'Boost bar must be true or false.');
  assert.equal((await api.modifyGuild({ guildId: GUILD, token: TOKEN })).error, 'Add a server change first.');
  assert.equal((await api.modifyGuild({ guildId: GUILD, name: 'Ok', reason: 'x'.repeat(513), token: TOKEN })).error, 'Reason must be 512 characters or less.');
  const forbidden = await api.modifyGuild({ guildId: GUILD, name: 'Ok', token: TOKEN, fetchImpl: mockFetch(403, {}) });
  assert.equal(forbidden.error, 'No permission to edit the server.');
});

test('getGuildPreview and getGuildVanityUrl parse the replies', async () => {
  const preview = await api.getGuildPreview({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: mockFetch(200, {
      id: GUILD,
      name: 'Test server',
      description: 'Hello',
      features: ['COMMUNITY'],
      emojis: [{ id: '1' }, { id: '2' }],
      stickers: [{ id: '3' }],
      approximate_member_count: 50,
      approximate_presence_count: 12,
    }),
  });
  assert.equal(preview.ok, true);
  assert.equal(preview.preview.name, 'Test server');
  assert.equal(preview.preview.memberCount, 50);
  assert.equal(preview.preview.presenceCount, 12);
  assert.equal(preview.preview.emojiCount, 2);
  assert.equal(preview.preview.stickerCount, 1);
  assert.deepEqual(preview.preview.features, ['COMMUNITY']);
  assert.equal((await api.getGuildPreview({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to read the server preview.');
  const vanity = await api.getGuildVanityUrl({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(200, { code: 'test', uses: 12 }) });
  assert.equal(vanity.ok, true);
  assert.equal(vanity.code, 'test');
  assert.equal(vanity.uses, 12);
  assert.equal(vanity.url, 'https://discord.gg/test');
  const none = await api.getGuildVanityUrl({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(200, { code: null, uses: 0 }) });
  assert.equal(none.code, '');
  assert.equal(none.url, '');
  assert.equal((await api.getGuildVanityUrl({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to read the vanity URL.');
});

test('modifyGuildIncidentActions builds ISO times and clears with 0', async () => {
  const seen = {};
  const now = Date.UTC(2026, 11, 23, 12, 0, 0);
  const result = await api.modifyGuildIncidentActions({
    guildId: GUILD,
    invitesMinutes: 60,
    dmsMinutes: 30,
    now,
    token: TOKEN,
    fetchImpl: mockFetch(200, { invites_disabled_until: '2026-12-23T13:00:00.000Z', dms_disabled_until: '2026-12-23T12:30:00.000Z' }, seen),
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/incident-actions');
  assert.equal(seen.options.method, 'PUT');
  assert.deepEqual(seen.body, {
    invites_disabled_until: '2026-12-23T13:00:00.000Z',
    dms_disabled_until: '2026-12-23T12:30:00.000Z',
  });
  assert.equal(result.incidents.invitesDisabledUntil, '2026-12-23T13:00:00.000Z');
  const cleared = {};
  await api.modifyGuildIncidentActions({ guildId: GUILD, invitesMinutes: 0, dmsMinutes: 0, now, token: TOKEN, fetchImpl: mockFetch(200, {}, cleared) });
  assert.deepEqual(cleared.body, { invites_disabled_until: null, dms_disabled_until: null });
  assert.equal((await api.modifyGuildIncidentActions({ guildId: GUILD, invitesMinutes: 1441, token: TOKEN })).error, 'Invites off must be 0 to 1440 minutes.');
  assert.equal((await api.modifyGuildIncidentActions({ guildId: GUILD, dmsMinutes: -1, token: TOKEN })).error, 'DMs off must be 0 to 1440 minutes.');
  assert.equal((await api.modifyGuildIncidentActions({ guildId: GUILD, invitesMinutes: 5, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to change incident actions.');
});

// --- API: widget ----------------------------------------------------------

test('widget URLs, settings and json parse', async () => {
  assert.equal(api.guildWidgetUrl(GUILD), BASE + '/guilds/' + GUILD + '/widget');
  assert.equal(api.guildWidgetJsonUrl(GUILD), BASE + '/guilds/' + GUILD + '/widget.json');
  assert.equal(api.guildWidgetImageUrl(GUILD), 'https://discord.com/api/guilds/' + GUILD + '/widget.png?style=shield');
  assert.equal(api.guildWidgetImageUrl(GUILD, 'banner3'), 'https://discord.com/api/guilds/' + GUILD + '/widget.png?style=banner3');
  assert.equal(api.guildWidgetImageUrl(GUILD, 'banner1', 'https://ptb.discord.com'), 'https://ptb.discord.com/api/guilds/' + GUILD + '/widget.png?style=banner1');
  assert.throws(() => api.guildWidgetImageUrl(GUILD, 'huge'), { message: 'Widget style must be shield, banner1, banner2, banner3 or banner4.' });
  assert.deepEqual(api.WIDGET_STYLES, ['shield', 'banner1', 'banner2', 'banner3', 'banner4']);
  const seen = {};
  const loaded = await api.getGuildWidget({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(200, { enabled: true, channel_id: CHANNEL }, seen) });
  assert.equal(loaded.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/widget');
  assert.equal(loaded.widget.enabled, true);
  assert.equal(loaded.widget.channelId, CHANNEL);
  const saved = {};
  const patched = await api.modifyGuildWidget({ guildId: GUILD, enabled: false, channelId: '', token: TOKEN, fetchImpl: mockFetch(200, { enabled: false, channel_id: null }, saved) });
  assert.equal(patched.ok, true);
  assert.equal(saved.options.method, 'PATCH');
  assert.deepEqual(saved.body, { enabled: false, channel_id: null });
  assert.equal((await api.modifyGuildWidget({ guildId: GUILD, channelId: 'abc', token: TOKEN })).error, 'Widget channel ID is not valid.');
  assert.equal((await api.modifyGuildWidget({ guildId: GUILD, enabled: 'yes', token: TOKEN })).error, 'Enabled must be true or false.');
  assert.equal((await api.modifyGuildWidget({ guildId: GUILD, token: TOKEN })).error, 'Add a widget change first.');
  const jsonSeen = {};
  const json = await api.getGuildWidgetJson({
    guildId: GUILD,
    fetchImpl: mockFetch(200, {
      id: GUILD,
      name: 'Test server',
      instant_invite: 'https://discord.com/invite/abc',
      presence_count: 9,
      channels: [{ id: CHANNEL, name: 'voice', position: 1 }, { id: 'bad' }],
      members: [{ id: '0', username: 'bob', status: 'online' }],
    }, jsonSeen),
  });
  assert.equal(json.ok, true);
  assert.equal(jsonSeen.url, BASE + '/guilds/' + GUILD + '/widget.json');
  assert.equal((jsonSeen.options.headers || {}).Authorization, undefined);
  assert.equal(json.widget.name, 'Test server');
  assert.equal(json.widget.presenceCount, 9);
  assert.equal(json.widget.instantInvite, 'https://discord.com/invite/abc');
  assert.deepEqual(json.widget.channels, [{ id: CHANNEL, name: 'voice', position: 1 }]);
  assert.deepEqual(json.widget.members, [{ id: '0', username: 'bob', status: 'online' }]);
  assert.equal((await api.getGuildWidgetJson({ guildId: GUILD, fetchImpl: mockFetch(403, {}) })).error, 'Widget is off or the server is not found.');
  assert.equal((await api.getGuildWidgetJson({ guildId: GUILD, fetchImpl: mockFetch(404, {}) })).error, 'Server not found.');
});

// --- API: onboarding ------------------------------------------------------

test('onboarding parses prompts and options and saves with prompts', async () => {
  assert.equal(api.guildOnboardingUrl(GUILD), BASE + '/guilds/' + GUILD + '/onboarding');
  const raw = {
    guild_id: GUILD,
    enabled: true,
    mode: 1,
    default_channel_ids: [CHANNEL, CHANNEL2],
    prompts: [
      {
        id: '900000000000000001',
        type: 0,
        title: 'What do you want?',
        single_select: true,
        required: true,
        in_onboarding: true,
        options: [
          { id: '900000000000000002', title: 'Chat', description: 'Talk', channel_ids: [CHANNEL], role_ids: [ROLE], emoji_name: '💬', emoji_id: null, emoji_animated: false },
          { id: '900000000000000003', title: 'Games', description: '', channel_ids: [], role_ids: [], emoji_id: '900000000000000009', emoji_name: null, emoji_animated: true },
        ],
      },
    ],
  };
  const seen = {};
  const loaded = await api.getGuildOnboarding({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(200, raw, seen) });
  assert.equal(loaded.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/onboarding');
  assert.equal(loaded.onboarding.enabled, true);
  assert.equal(loaded.onboarding.mode, 1);
  assert.equal(loaded.onboarding.modeName, 'advanced');
  assert.deepEqual(loaded.onboarding.defaultChannelIds, [CHANNEL, CHANNEL2]);
  assert.equal(loaded.onboarding.prompts.length, 1);
  assert.equal(loaded.onboarding.prompts[0].typeName, 'multiple choice');
  assert.equal(loaded.onboarding.prompts[0].singleSelect, true);
  assert.equal(loaded.onboarding.prompts[0].options[0].emojiName, '💬');
  assert.deepEqual(loaded.onboarding.prompts[0].options[0].roleIds, [ROLE]);
  assert.equal(loaded.onboarding.prompts[0].options[1].emojiId, '900000000000000009');
  assert.equal(loaded.onboarding.prompts[0].options[1].emojiAnimated, true);
  assert.equal(loaded.onboarding.rawPrompts.length, 1);
  const saved = {};
  const result = await api.modifyGuildOnboarding({
    guildId: GUILD,
    enabled: false,
    mode: 0,
    defaultChannelIds: CHANNEL + ', ' + CHANNEL2,
    prompts: loaded.onboarding.rawPrompts,
    reason: 'new flow',
    token: TOKEN,
    fetchImpl: mockFetch(200, { ...raw, enabled: false, mode: 0 }, saved),
  });
  assert.equal(result.ok, true);
  assert.equal(saved.options.method, 'PUT');
  assert.equal(saved.options.headers['X-Audit-Log-Reason'], 'new%20flow');
  assert.deepEqual(saved.body, {
    enabled: false,
    mode: 0,
    default_channel_ids: [CHANNEL, CHANNEL2],
    prompts: raw.prompts,
  });
  assert.equal(result.onboarding.enabled, false);
  assert.equal(result.onboarding.modeName, 'default');
  assert.equal((await api.modifyGuildOnboarding({ guildId: GUILD, mode: 2, token: TOKEN })).error, 'Mode must be 0 or 1.');
  assert.equal((await api.modifyGuildOnboarding({ guildId: GUILD, defaultChannelIds: 'abc', token: TOKEN })).error, 'Default channel IDs must be 15 to 22 digits.');
  assert.equal((await api.modifyGuildOnboarding({ guildId: GUILD, prompts: 'x', token: TOKEN })).error, 'Prompts must be a list.');
  assert.equal((await api.modifyGuildOnboarding({ guildId: GUILD, token: TOKEN })).error, 'Add an onboarding change first.');
  assert.equal((await api.modifyGuildOnboarding({ guildId: GUILD, enabled: true, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to edit onboarding.');
});

// --- API: integrations ----------------------------------------------------

test('integrations list and delete', async () => {
  assert.equal(api.guildIntegrationsUrl(GUILD), BASE + '/guilds/' + GUILD + '/integrations');
  assert.equal(api.guildIntegrationUrl(GUILD, INTEGRATION), BASE + '/guilds/' + GUILD + '/integrations/' + INTEGRATION);
  assert.throws(() => api.guildIntegrationUrl(GUILD, 'abc'), { message: 'Integration ID is not valid.' });
  const seen = {};
  const result = await api.listGuildIntegrations({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: mockFetch(200, [
      {
        id: INTEGRATION,
        name: 'Twitch',
        type: 'twitch',
        enabled: true,
        syncing: true,
        role_id: ROLE,
        expire_behavior: 1,
        expire_grace_period: 7,
        account: { id: 'abc', name: 'streamer' },
        subscriber_count: 12,
        scopes: ['identify'],
      },
      { id: 'bad', name: 'skip' },
    ], seen),
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/integrations');
  assert.equal(result.count, 1);
  assert.equal(result.integrations[0].name, 'Twitch');
  assert.equal(result.integrations[0].type, 'twitch');
  assert.equal(result.integrations[0].enabled, true);
  assert.equal(result.integrations[0].syncing, true);
  assert.equal(result.integrations[0].accountName, 'streamer');
  assert.equal(result.integrations[0].expireBehavior, 'kick');
  assert.equal(result.integrations[0].subscriberCount, 12);
  assert.deepEqual(result.integrations[0].scopes, ['identify']);
  const delSeen = {};
  const del = await api.deleteGuildIntegration({ guildId: GUILD, integrationId: INTEGRATION, reason: 'bye', token: TOKEN, fetchImpl: mockFetch(204, null, delSeen) });
  assert.equal(del.ok, true);
  assert.equal(delSeen.url, BASE + '/guilds/' + GUILD + '/integrations/' + INTEGRATION);
  assert.equal(delSeen.options.method, 'DELETE');
  assert.equal(delSeen.options.headers['X-Audit-Log-Reason'], 'bye');
  assert.equal((await api.deleteGuildIntegration({ guildId: GUILD, integrationId: INTEGRATION, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to delete that integration.');
  assert.equal((await api.listGuildIntegrations({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to read integrations.');
});

// --- API: stage instances -------------------------------------------------

test('stage instance routes, create, modify and delete', async () => {
  assert.equal(api.stageInstancesUrl(), BASE + '/stage-instances');
  assert.equal(api.stageInstanceUrl(CHANNEL), BASE + '/stage-instances/' + CHANNEL);
  assert.throws(() => api.stageInstanceUrl('abc'), { message: 'Channel ID is not valid.' });
  assert.equal(api.STAGE_PRIVACY.public, 1);
  assert.equal(api.STAGE_PRIVACY.guild, 2);
  const seen = {};
  const created = await api.createStageInstance({
    channelId: CHANNEL,
    topic: 'Game night',
    privacy: 'guild',
    eventId: EVENT,
    sendStartNotification: true,
    reason: 'start',
    token: TOKEN,
    fetchImpl: mockFetch(200, { id: STAGE, guild_id: GUILD, channel_id: CHANNEL, topic: 'Game night', privacy_level: 2, guild_scheduled_event_id: EVENT }, seen),
  });
  assert.equal(created.ok, true);
  assert.equal(seen.url, BASE + '/stage-instances');
  assert.equal(seen.options.method, 'POST');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'start');
  assert.deepEqual(seen.body, { channel_id: CHANNEL, topic: 'Game night', privacy_level: 2, send_start_notification: true, guild_scheduled_event_id: EVENT });
  assert.equal(created.stage.id, STAGE);
  assert.equal(created.stage.privacyName, 'guild only');
  assert.equal(created.stage.guildScheduledEventId, EVENT);
  const got = await api.getStageInstance({ channelId: CHANNEL, token: TOKEN, fetchImpl: mockFetch(200, { id: STAGE, channel_id: CHANNEL, topic: 'Game night', privacy_level: 1 }) });
  assert.equal(got.ok, true);
  assert.equal(got.stage.privacyName, 'public');
  const patched = {};
  const mod = await api.modifyStageInstance({ channelId: CHANNEL, topic: 'New topic', privacy: 'public', token: TOKEN, fetchImpl: mockFetch(200, { id: STAGE, channel_id: CHANNEL, topic: 'New topic', privacy_level: 1 }, patched) });
  assert.equal(mod.ok, true);
  assert.equal(patched.options.method, 'PATCH');
  assert.equal(patched.url, BASE + '/stage-instances/' + CHANNEL);
  assert.deepEqual(patched.body, { topic: 'New topic', privacy_level: 1 });
  const delSeen = {};
  const del = await api.deleteStageInstance({ channelId: CHANNEL, reason: 'done', token: TOKEN, fetchImpl: mockFetch(204, null, delSeen) });
  assert.equal(del.ok, true);
  assert.equal(delSeen.options.method, 'DELETE');
  assert.equal(delSeen.options.headers['X-Audit-Log-Reason'], 'done');
  assert.equal((await api.createStageInstance({ channelId: CHANNEL, topic: '', token: TOKEN })).error, 'Add a stage topic.');
  assert.equal((await api.createStageInstance({ channelId: CHANNEL, topic: 'x'.repeat(121), token: TOKEN })).error, 'Stage topic must be 1 to 120 characters.');
  assert.equal((await api.createStageInstance({ channelId: CHANNEL, topic: 'Ok', eventId: 'abc', token: TOKEN })).error, 'Event ID is not valid.');
  assert.equal((await api.createStageInstance({ channelId: 'abc', topic: 'Ok', token: TOKEN })).error, 'Channel ID is not valid.');
  assert.equal((await api.modifyStageInstance({ channelId: CHANNEL, token: TOKEN })).error, 'Add a stage change first.');
  assert.equal((await api.getStageInstance({ channelId: CHANNEL, token: TOKEN, fetchImpl: mockFetch(404, {}) })).error, 'No stage instance in that channel.');
});

// --- API: voice -----------------------------------------------------------

test('voice regions and voice channel status', async () => {
  assert.equal(api.guildVoiceRegionsUrl(GUILD), BASE + '/guilds/' + GUILD + '/regions');
  assert.equal(api.voiceStatusUrl(CHANNEL), BASE + '/channels/' + CHANNEL + '/voice-status');
  assert.throws(() => api.voiceStatusUrl('abc'), { message: 'Channel ID is not valid.' });
  const seen = {};
  const regions = await api.listGuildVoiceRegions({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: mockFetch(200, [
      { id: 'us-east', name: 'US East', optimal: true, deprecated: false, custom: false },
      { id: 'old', name: 'Old', optimal: false, deprecated: true, custom: true },
      { id: '' },
    ], seen),
  });
  assert.equal(regions.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/regions');
  assert.equal(regions.count, 2);
  assert.equal(regions.regions[0].name, 'US East');
  assert.equal(regions.regions[0].optimal, true);
  assert.equal(regions.regions[1].deprecated, true);
  assert.equal(regions.regions[1].custom, true);
  const setSeen = {};
  const set = await api.setVoiceChannelStatus({ channelId: CHANNEL, status: 'Playing games', reason: 'fun', token: TOKEN, fetchImpl: mockFetch(204, null, setSeen) });
  assert.equal(set.ok, true);
  assert.equal(setSeen.url, BASE + '/channels/' + CHANNEL + '/voice-status');
  assert.equal(setSeen.options.method, 'PUT');
  assert.equal(setSeen.options.headers['X-Audit-Log-Reason'], 'fun');
  assert.deepEqual(setSeen.body, { status: 'Playing games' });
  assert.equal(set.status, 'Playing games');
  const clearSeen = {};
  await api.setVoiceChannelStatus({ channelId: CHANNEL, status: '', token: TOKEN, fetchImpl: mockFetch(204, null, clearSeen) });
  assert.deepEqual(clearSeen.body, { status: null });
  assert.equal((await api.setVoiceChannelStatus({ channelId: CHANNEL, status: 'x'.repeat(501), token: TOKEN })).error, 'Voice status must be 500 characters or less.');
  assert.equal((await api.setVoiceChannelStatus({ channelId: CHANNEL, status: 'ok', token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to set the voice status.');
});

// --- API: role edit -------------------------------------------------------

test('getGuildRole and modifyGuildRole edit name, color, hoist and permissions', async () => {
  const seen = {};
  const loaded = await api.getGuildRole({ guildId: GUILD, roleId: ROLE, token: TOKEN, fetchImpl: mockFetch(200, { id: ROLE, name: 'Mods', color: 16711680, hoist: true, mentionable: false, permissions: '1024', position: 5 }, seen) });
  assert.equal(loaded.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/roles/' + ROLE);
  assert.equal(loaded.role.name, 'Mods');
  assert.equal(loaded.role.color, 16711680);
  assert.equal(loaded.role.hoist, true);
  assert.equal(loaded.role.mentionable, false);
  assert.equal(loaded.role.permissions, '1024');
  const patched = {};
  const saved = await api.modifyGuildRole({
    guildId: GUILD,
    roleId: ROLE,
    name: 'Helpers',
    color: '#00ff00',
    hoist: false,
    mentionable: true,
    permissions: 'view_channel, send_messages',
    reason: 'rename',
    token: TOKEN,
    fetchImpl: mockFetch(200, { id: ROLE, name: 'Helpers', color: 65280, hoist: false, mentionable: true, permissions: '3072' }, patched),
  });
  assert.equal(saved.ok, true);
  assert.equal(patched.options.method, 'PATCH');
  assert.equal(patched.options.headers['X-Audit-Log-Reason'], 'rename');
  assert.deepEqual(patched.body, { name: 'Helpers', color: 65280, hoist: false, mentionable: true, permissions: '3072' });
  assert.equal(saved.role.name, 'Helpers');
  assert.equal(saved.role.color, 65280);
  assert.equal(saved.role.permissions, '3072');
  const cleared = {};
  await api.modifyGuildRole({ guildId: GUILD, roleId: ROLE, color: '', token: TOKEN, fetchImpl: mockFetch(200, { id: ROLE, name: 'Helpers', color: 0 }, cleared) });
  assert.deepEqual(cleared.body, { color: 0 });
  assert.equal((await api.modifyGuildRole({ guildId: GUILD, roleId: ROLE, name: '', token: TOKEN })).error, 'Add a role name.');
  assert.equal((await api.modifyGuildRole({ guildId: GUILD, roleId: ROLE, name: 'x'.repeat(101), token: TOKEN })).error, 'Role name must be 1 to 100 characters.');
  assert.equal((await api.modifyGuildRole({ guildId: GUILD, roleId: ROLE, color: 'red', token: TOKEN })).error, 'Color must be a hex color like #ff0000.');
  assert.equal((await api.modifyGuildRole({ guildId: GUILD, roleId: ROLE, permissions: 'bogus', token: TOKEN })).error, 'Unknown permission: bogus.');
  assert.equal((await api.modifyGuildRole({ guildId: GUILD, roleId: ROLE, token: TOKEN })).error, 'Add a role change first.');
  assert.equal((await api.modifyGuildRole({ guildId: GUILD, roleId: ROLE, name: 'Ok', token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to edit that role.');
});

test('parsePermissionBits reads names, numbers and rejects bad input', () => {
  assert.deepEqual(api.parsePermissionBits(''), { ok: true, bits: '0' });
  assert.deepEqual(api.parsePermissionBits('0'), { ok: true, bits: '0' });
  assert.deepEqual(api.parsePermissionBits('1024'), { ok: true, bits: '1024' });
  assert.deepEqual(api.parsePermissionBits('view_channel'), { ok: true, bits: '1024' });
  assert.deepEqual(api.parsePermissionBits('view_channel, send_messages'), { ok: true, bits: '3072' });
  assert.deepEqual(api.parsePermissionBits('VIEW-CHANNEL send_messages'), { ok: true, bits: '3072' });
  assert.deepEqual(api.parsePermissionBits('administrator'), { ok: true, bits: '8' });
  assert.deepEqual(api.parsePermissionBits('bogus'), { ok: false, error: 'Unknown permission: bogus.' });
  assert.deepEqual(api.parsePermissionBits('view_channel, nope'), { ok: false, error: 'Unknown permission: nope.' });
});

// --- API: member edit -----------------------------------------------------

test('guildMemberDetails and modifyGuildMember edit nick, mute, deaf and voice', async () => {
  const seen = {};
  const loaded = await api.guildMemberDetails({
    guildId: GUILD,
    userId: USER,
    token: TOKEN,
    fetchImpl: mockFetch(200, {
      user: { id: USER, username: 'bob', global_name: 'Bob', bot: false },
      nick: 'Bobby',
      mute: true,
      deaf: false,
      roles: [ROLE],
      communication_disabled_until: '2026-12-24T00:00:00.000Z',
      joined_at: '2026-12-20T10:00:00.000Z',
    }, seen),
  });
  assert.equal(loaded.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/members/' + USER);
  assert.equal(loaded.member.id, USER);
  assert.equal(loaded.member.name, 'Bobby');
  assert.equal(loaded.member.nick, 'Bobby');
  assert.equal(loaded.member.mute, true);
  assert.equal(loaded.member.deaf, false);
  assert.deepEqual(loaded.member.roles, [ROLE]);
  assert.equal(loaded.member.timeoutUntil, '2026-12-24T00:00:00.000Z');
  const patched = {};
  const saved = await api.modifyGuildMember({
    guildId: GUILD,
    userId: USER,
    nick: 'New nick',
    mute: false,
    deaf: true,
    channelId: CHANNEL,
    reason: 'move',
    token: TOKEN,
    fetchImpl: mockFetch(200, { user: { id: USER }, nick: 'New nick', mute: false, deaf: true, roles: [ROLE] }, patched),
  });
  assert.equal(saved.ok, true);
  assert.equal(patched.options.method, 'PATCH');
  assert.equal(patched.options.headers['X-Audit-Log-Reason'], 'move');
  assert.deepEqual(patched.body, { nick: 'New nick', mute: false, deaf: true, channel_id: CHANNEL });
  assert.equal(saved.member.nick, 'New nick');
  assert.equal(saved.member.mute, false);
  assert.equal(saved.member.deaf, true);
  const cleared = {};
  await api.modifyGuildMember({ guildId: GUILD, userId: USER, nick: '', channelId: 'none', token: TOKEN, fetchImpl: mockFetch(200, { user: { id: USER } }, cleared) });
  assert.deepEqual(cleared.body, { nick: null, channel_id: null });
  assert.equal((await api.modifyGuildMember({ guildId: GUILD, userId: USER, nick: 'x'.repeat(33), token: TOKEN })).error, 'Nick must be 32 characters or less.');
  assert.equal((await api.modifyGuildMember({ guildId: GUILD, userId: USER, channelId: 'abc', token: TOKEN })).error, 'Voice channel ID is not valid.');
  assert.equal((await api.modifyGuildMember({ guildId: GUILD, userId: USER, token: TOKEN })).error, 'Add a member change first.');
  assert.equal((await api.modifyGuildMember({ guildId: GUILD, userId: USER, nick: 'Ok', token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to edit that member.');
});

// --- API: channel overwrites ----------------------------------------------

test('channel overwrites list, save and delete', async () => {
  assert.equal(api.channelPermissionUrl(CHANNEL, ROLE), BASE + '/channels/' + CHANNEL + '/permissions/' + ROLE);
  assert.throws(() => api.channelPermissionUrl(CHANNEL, 'abc'), { message: 'Target ID is not valid.' });
  assert.equal(api.OVERWRITE_TYPES.role, 0);
  assert.equal(api.OVERWRITE_TYPES.member, 1);
  const seen = {};
  const listed = await api.listChannelOverwrites({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: mockFetch(200, {
      id: CHANNEL,
      permission_overwrites: [
        { id: ROLE, type: 0, allow: '3072', deny: '0' },
        { id: USER, type: 1, allow: '0', deny: '1024' },
        { id: 'bad' },
      ],
    }, seen),
  });
  assert.equal(listed.ok, true);
  assert.equal(seen.url, BASE + '/channels/' + CHANNEL);
  assert.equal(listed.count, 2);
  assert.equal(listed.overwrites[0].typeName, 'role');
  assert.deepEqual(listed.overwrites[0].allowNames, ['VIEW_CHANNEL', 'SEND_MESSAGES']);
  assert.deepEqual(listed.overwrites[0].denyNames, []);
  assert.equal(listed.overwrites[1].typeName, 'member');
  assert.deepEqual(listed.overwrites[1].denyNames, ['VIEW_CHANNEL']);
  const savedSeen = {};
  const saved = await api.setChannelOverwrite({
    channelId: CHANNEL,
    overwriteId: ROLE,
    type: 'role',
    allow: 'view_channel, send_messages',
    deny: 'attach_files',
    reason: 'lock',
    token: TOKEN,
    fetchImpl: mockFetch(204, null, savedSeen),
  });
  assert.equal(saved.ok, true);
  assert.equal(savedSeen.url, BASE + '/channels/' + CHANNEL + '/permissions/' + ROLE);
  assert.equal(savedSeen.options.method, 'PUT');
  assert.equal(savedSeen.options.headers['X-Audit-Log-Reason'], 'lock');
  assert.deepEqual(savedSeen.body, { allow: '3072', deny: '32768', type: 0 });
  assert.equal(saved.overwrite.typeName, 'role');
  assert.equal(saved.overwrite.allow, '3072');
  assert.equal(saved.overwrite.deny, '32768');
  assert.deepEqual(saved.overwrite.allowNames, ['VIEW_CHANNEL', 'SEND_MESSAGES']);
  assert.deepEqual(saved.overwrite.denyNames, ['ATTACH_FILES']);
  const delSeen = {};
  const del = await api.deleteChannelOverwrite({ channelId: CHANNEL, overwriteId: ROLE, reason: 'unlock', token: TOKEN, fetchImpl: mockFetch(204, null, delSeen) });
  assert.equal(del.ok, true);
  assert.equal(delSeen.options.method, 'DELETE');
  assert.equal(delSeen.options.headers['X-Audit-Log-Reason'], 'unlock');
  assert.equal((await api.setChannelOverwrite({ channelId: CHANNEL, overwriteId: ROLE, type: 'bot', token: TOKEN })).error, 'Type must be role or member.');
  assert.equal((await api.setChannelOverwrite({ channelId: CHANNEL, overwriteId: ROLE, allow: 'bogus', token: TOKEN })).error, 'Unknown permission: bogus.');
  assert.equal((await api.setChannelOverwrite({ channelId: CHANNEL, overwriteId: ROLE, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to edit channel permissions.');
  assert.equal((await api.listChannelOverwrites({ channelId: CHANNEL, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to read that channel.');
});

// --- API: channel move and follow -----------------------------------------

test('modifyGuildChannelPositions and followAnnouncementChannel', async () => {
  const seen = {};
  const moved = await api.modifyGuildChannelPositions({
    guildId: GUILD,
    channelId: CHANNEL,
    position: 3,
    parentId: CHANNEL2,
    lockPermissions: true,
    reason: 'sort',
    token: TOKEN,
    fetchImpl: mockFetch(204, null, seen),
  });
  assert.equal(moved.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/channels');
  assert.equal(seen.options.method, 'PATCH');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'sort');
  assert.deepEqual(seen.body, [{ id: CHANNEL, position: 3, parent_id: CHANNEL2, lock_permissions: true }]);
  const cleared = {};
  await api.modifyGuildChannelPositions({ guildId: GUILD, channelId: CHANNEL, parentId: 'none', token: TOKEN, fetchImpl: mockFetch(204, null, cleared) });
  assert.deepEqual(cleared.body, [{ id: CHANNEL, parent_id: null }]);
  assert.equal((await api.modifyGuildChannelPositions({ guildId: GUILD, channelId: CHANNEL, token: TOKEN })).error, 'Add a position or category first.');
  assert.equal((await api.modifyGuildChannelPositions({ guildId: GUILD, channelId: CHANNEL, position: 1001, token: TOKEN })).error, 'Position must be 0 to 1000.');
  assert.equal((await api.modifyGuildChannelPositions({ guildId: GUILD, channelId: CHANNEL, parentId: 'abc', token: TOKEN })).error, 'Category ID is not valid.');
  assert.equal((await api.modifyGuildChannelPositions({ guildId: GUILD, channelId: CHANNEL, position: 1, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to move that channel.');
  const followSeen = {};
  const followed = await api.followAnnouncementChannel({ channelId: CHANNEL, targetChannelId: CHANNEL2, reason: 'news', token: TOKEN, fetchImpl: mockFetch(200, { channel_id: CHANNEL, webhook_id: '888888888888888888' }, followSeen) });
  assert.equal(followed.ok, true);
  assert.equal(followSeen.url, BASE + '/channels/' + CHANNEL + '/followers');
  assert.equal(followSeen.options.method, 'POST');
  assert.equal(followSeen.options.headers['X-Audit-Log-Reason'], 'news');
  assert.deepEqual(followSeen.body, { webhook_channel_id: CHANNEL2 });
  assert.equal(followed.webhookId, '888888888888888888');
  assert.equal((await api.followAnnouncementChannel({ channelId: CHANNEL, targetChannelId: 'abc', token: TOKEN })).error, 'Target channel ID is not valid.');
  assert.equal((await api.followAnnouncementChannel({ channelId: CHANNEL, targetChannelId: CHANNEL2, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to follow that channel.');
});

// --- UI and docs ----------------------------------------------------------

test('the shell ships the new folds and blocks', () => {
  for (const id of ['serverBox', 'widgetBox', 'onboardingBox', 'integrationsBox', 'stageBox', 'voiceBox']) {
    assert.ok(shell.includes('id="' + id + '"'), id + ' is in the shell');
  }
  for (const id of ['serverName', 'serverDesc', 'serverVerification', 'serverNotifications', 'serverFilter', 'serverAfkTimeout', 'serverAfkChannel', 'serverSystemChannel', 'serverRulesChannel', 'serverUpdatesChannel', 'serverSafetyChannel', 'serverBoostBar', 'incidentInvites', 'incidentDms', 'widgetEnabled', 'widgetChannel', 'widgetStyle', 'widgetImage', 'onboardingEnabled', 'onboardingMode', 'onboardingChannels', 'integrationReason', 'stageChannel', 'stageTopic', 'stagePrivacy', 'stageEvent', 'stageReason', 'stageNotify', 'voiceChannel', 'voiceStatus', 'roleEditId', 'roleEditName', 'roleEditColor', 'roleEditPerms', 'roleEditHoist', 'roleEditMentionable', 'memberEditUser', 'memberEditNick', 'memberEditChannel', 'memberEditReason', 'memberEditMute', 'memberEditDeaf', 'overwriteChannel', 'overwriteTarget', 'overwriteType', 'overwriteReason', 'overwriteAllow', 'overwriteDeny', 'overwriteList', 'channelMovePosition', 'channelMoveParent', 'channelMoveLock', 'channelFollowTarget']) {
    assert.ok(shell.includes('id="' + id + '"'), id + ' is in the shell');
  }
  for (const act of ['loadServer', 'saveServer', 'loadPreview', 'loadVanity', 'copyVanity', 'applyIncidents', 'loadWidget', 'saveWidget', 'loadWidgetJson', 'copyWidgetImage', 'showWidgetImage', 'loadOnboarding', 'saveOnboarding', 'loadIntegrations', 'getStage', 'startStage', 'updateStage', 'endStage', 'loadRegions', 'setVoiceStatus', 'clearVoiceStatus', 'loadRole', 'saveRole', 'loadMemberEdit', 'saveMemberEdit', 'loadOverwrites', 'saveOverwrite', 'deleteOverwrite', 'moveChannel', 'followChannel']) {
    assert.ok(shell.includes('data-act="' + act + '"'), act + ' button is in the shell');
  }
  assert.ok(shell.includes('.widget-image'));
});

test('the panel wires the new tools and keeps the token out of notes', () => {
  for (const fn of ['loadServer', 'saveServer', 'loadPreview', 'loadVanity', 'copyVanity', 'applyIncidents', 'loadWidget', 'saveWidget', 'loadWidgetJson', 'copyWidgetImage', 'showWidgetImage', 'loadOnboarding', 'saveOnboarding', 'loadIntegrations', 'deleteIntegration', 'getStage', 'startStage', 'updateStage', 'endStage', 'loadRegions', 'setVoiceStatus', 'loadRoleEdit', 'saveRoleEdit', 'loadMemberEdit', 'saveMemberEdit', 'loadOverwrites', 'saveOverwrite', 'deleteOverwrite', 'moveChannel', 'followChannel']) {
    assert.ok(ui.includes('function ' + fn + '('), fn + ' is in ui.js');
  }
  for (const ref of ['serverBox', 'serverHint', 'serverNote', 'serverList', 'serverPreviewList', 'vanityRow', 'vanityCode', 'vanityMeta', 'incidentNote', 'widgetBox', 'widgetHint', 'widgetNote', 'widgetList', 'widgetImage', 'widgetImageNote', 'onboardingBox', 'onboardingHint', 'onboardingNote', 'onboardingList', 'integrationsBox', 'integrationsHint', 'integrationsNote', 'integrationList', 'stageBox', 'stageHint', 'stageNote', 'stageList', 'voiceBox', 'voiceHint', 'voiceNote', 'regionList', 'voiceStatusNote', 'roleEditNote', 'memberEditNote', 'overwriteNote', 'overwriteList', 'channelMoveNote']) {
    assert.ok(ui.includes(ref + ': $('), ref + ' ref is wired');
  }
  assert.ok(ui.includes("dataset.act = 'editRole'"));
  assert.ok(ui.includes('Load the server first.'));
  assert.ok(ui.includes('Load onboarding first.'));
  assert.ok(ui.includes('Load the role first.'));
  assert.ok(ui.includes('Load the member first.'));
  assert.ok(ui.includes('Press delete overwrite again'));
  assert.ok(ui.includes('Press end stage again'));
  assert.ok(ui.includes('Press delete again to remove integration'));
});

test('the version, changelog, readme and verify docs match 1.77.0', () => {
  assert.equal(pkg.version, '1.77.0');
  assert.match(built, /@version\s+1\.77\.0/);
  assert.match(meta, /@version\s+1\.77\.0/);
  assert.ok(changelog.includes('## 1.77.0'));
  assert.ok(readme.includes('1.77.0'));
  assert.ok(verify.includes('## 89.'));
  assert.ok(pkg.scripts['test:round135'] === 'node tools/round135-check.js');
});
