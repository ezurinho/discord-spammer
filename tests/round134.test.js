'use strict';

// Round 134: auto moderation, channels, soundboard and welcome screen.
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
const RULE = '777777777777777777';
const SOUND = '888888888888888888';
const TOKEN = 'test-token.payload.signature';
const BASE = 'https://discord.com/api/v9';
const SMALL_SOUND = 'data:audio/mpeg;base64,' + Buffer.alloc(100, 1).toString('base64');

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

// --- API: auto moderation --------------------------------------------------

test('auto mod URLs build the routes and check IDs', () => {
  assert.equal(api.guildAutoModRulesUrl(GUILD), BASE + '/guilds/' + GUILD + '/auto-moderation/rules');
  assert.equal(api.guildAutoModRulesUrl(GUILD, 'https://ptb.discord.com'), 'https://ptb.discord.com/api/v9/guilds/' + GUILD + '/auto-moderation/rules');
  assert.equal(api.guildAutoModRuleUrl(GUILD, RULE), BASE + '/guilds/' + GUILD + '/auto-moderation/rules/' + RULE);
  assert.throws(() => api.guildAutoModRulesUrl('abc'), { message: 'Guild ID is not valid.' });
  assert.throws(() => api.guildAutoModRuleUrl(GUILD, 'abc'), { message: 'Rule ID is not valid.' });
  assert.equal(api.AUTO_MOD_TRIGGERS.keyword, 1);
  assert.equal(api.AUTO_MOD_TRIGGERS.spam, 3);
  assert.equal(api.AUTO_MOD_TRIGGERS.preset, 4);
  assert.equal(api.AUTO_MOD_TRIGGERS.mention, 5);
  assert.equal(api.AUTO_MOD_TRIGGERS.profile, 6);
  assert.equal(api.AUTO_MOD_ACTIONS.block, 1);
  assert.equal(api.AUTO_MOD_ACTIONS.alert, 2);
  assert.equal(api.AUTO_MOD_ACTIONS.timeout, 3);
  assert.equal(api.AUTO_MOD_ACTIONS.interaction, 4);
  assert.equal(api.AUTO_MOD_PRESETS.profanity, 1);
  assert.equal(api.AUTO_MOD_PRESETS.sexual, 2);
  assert.equal(api.AUTO_MOD_PRESETS.slurs, 3);
});

test('autoModRuleFromJson reads trigger, actions and exempt lists', () => {
  const rule = api.autoModRuleFromJson({
    id: RULE,
    guild_id: GUILD,
    name: 'Block bad words',
    creator_id: USER,
    event_type: 1,
    trigger_type: 1,
    trigger_metadata: {
      keyword_filter: ['badword', 'scam*', 'third', 'fourth'],
      regex_patterns: ['(b|c)at'],
      allow_list: ['goodword'],
      mention_total_limit: 5,
    },
    actions: [
      { type: 1, metadata: { custom_message: 'Keep it friendly' } },
      { type: 2, metadata: { channel_id: CHANNEL } },
      { type: 3, metadata: { duration_seconds: 900 } },
    ],
    enabled: true,
    exempt_roles: [ROLE],
    exempt_channels: [CHANNEL],
  });
  assert.equal(rule.id, RULE);
  assert.equal(rule.name, 'Block bad words');
  assert.equal(rule.triggerName, 'keyword');
  assert.equal(rule.triggerText, 'keywords: badword, scam*, third +1 · 1 regex · mentions over 5');
  assert.deepEqual(rule.keywords, ['badword', 'scam*', 'third', 'fourth']);
  assert.deepEqual(rule.regexPatterns, ['(b|c)at']);
  assert.deepEqual(rule.allowList, ['goodword']);
  assert.equal(rule.mentionLimit, 5);
  assert.equal(rule.actions.length, 3);
  assert.equal(rule.actions[0].customMessage, 'Keep it friendly');
  assert.equal(rule.actions[1].channelId, CHANNEL);
  assert.equal(rule.actions[2].durationSeconds, 900);
  assert.equal(rule.actionText, 'block message + send alert + timeout 15 min');
  assert.equal(rule.enabled, true);
  assert.deepEqual(rule.exemptRoles, [ROLE]);
  assert.deepEqual(rule.exemptChannels, [CHANNEL]);
  const preset = api.autoModRuleFromJson({ id: RULE, trigger_type: 4, trigger_metadata: { presets: [1, 3] }, actions: [{ type: 4 }] });
  assert.equal(preset.triggerName, 'keyword preset');
  assert.equal(preset.triggerText, 'presets: profanity, slurs');
  assert.equal(preset.actionText, 'block interaction');
  const spam = api.autoModRuleFromJson({ id: RULE, trigger_type: 3, actions: [] });
  assert.equal(spam.triggerText, 'generic spam');
  assert.equal(spam.enabled, false);
  assert.equal(api.autoModRuleFromJson({}).id, '');
});

test('listAutoModRules sends a GET and parses rows', async () => {
  const seen = {};
  const result = await api.listAutoModRules({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: mockFetch(200, [
      { id: RULE, name: 'Rule one', trigger_type: 3, event_type: 1, actions: [{ type: 1 }], enabled: true },
      { id: 'bad', name: 'skip' },
    ], seen),
  });
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/auto-moderation/rules');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(result.ok, true);
  assert.equal(result.count, 1);
  assert.equal(result.rules[0].name, 'Rule one');
});

test('listAutoModRules guards input and maps errors', async () => {
  const bad = await api.listAutoModRules({ guildId: 'abc', token: TOKEN });
  assert.equal(bad.error, 'Guild ID is not valid.');
  const make = (status, body) => api.listAutoModRules({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(status, body) });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to read auto mod rules.');
  assert.equal((await make(404, {})).error, 'Server not found.');
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
});

test('createAutoModRule sends a keyword rule with block, alert and exemptions', async () => {
  const seen = {};
  const result = await api.createAutoModRule({
    guildId: GUILD,
    token: TOKEN,
    name: 'Block bad words',
    trigger: 'keyword',
    keywords: 'badword, scam*, badword',
    regex: '(b|c)at\n^spam$',
    allowList: 'goodword',
    action: 'block',
    customMessage: 'Keep it friendly',
    alertChannelId: CHANNEL,
    exemptRoles: ROLE,
    exemptChannels: CHANNEL,
    enabled: true,
    reason: 'keep chat clean',
    fetchImpl: mockFetch(200, { id: RULE, name: 'Block bad words', trigger_type: 1, event_type: 1, actions: [{ type: 1 }], enabled: true }, seen),
  });
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/auto-moderation/rules');
  assert.equal(seen.options.method, 'POST');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'keep%20chat%20clean');
  assert.deepEqual(seen.body, {
    name: 'Block bad words',
    event_type: 1,
    trigger_type: 1,
    trigger_metadata: {
      keyword_filter: ['badword', 'scam*'],
      regex_patterns: ['(b|c)at', '^spam$'],
      allow_list: ['goodword'],
    },
    actions: [
      { type: 1, metadata: { custom_message: 'Keep it friendly' } },
      { type: 2, metadata: { channel_id: CHANNEL } },
    ],
    enabled: true,
    exempt_roles: [ROLE],
    exempt_channels: [CHANNEL],
  });
  assert.equal(result.ok, true);
  assert.equal(result.rule.id, RULE);
});

test('createAutoModRule sends mention, preset, profile and spam rules', async () => {
  const mentionSeen = {};
  const mention = await api.createAutoModRule({
    guildId: GUILD,
    token: TOKEN,
    name: 'Mention spam',
    trigger: 'mention',
    mentionLimit: '3',
    mentionRaid: true,
    action: 'timeout',
    minutes: '15',
    alertChannelId: CHANNEL,
    enabled: false,
    fetchImpl: mockFetch(200, { id: RULE, name: 'Mention spam', trigger_type: 5, actions: [{ type: 3 }] }, mentionSeen),
  });
  assert.deepEqual(mentionSeen.body, {
    name: 'Mention spam',
    event_type: 1,
    trigger_type: 5,
    trigger_metadata: { mention_total_limit: 3, mention_raid_protection_enabled: true },
    actions: [
      { type: 3, metadata: { duration_seconds: 900 } },
      { type: 2, metadata: { channel_id: CHANNEL } },
    ],
    enabled: false,
  });
  assert.equal(mention.ok, true);

  const presetSeen = {};
  await api.createAutoModRule({
    guildId: GUILD,
    token: TOKEN,
    name: 'Slurs',
    trigger: 'preset',
    preset: 'slurs',
    allowList: 'friend',
    action: 'alert',
    alertChannelId: CHANNEL,
    fetchImpl: mockFetch(200, { id: RULE, name: 'Slurs', trigger_type: 4, actions: [{ type: 2 }] }, presetSeen),
  });
  assert.deepEqual(presetSeen.body, {
    name: 'Slurs',
    event_type: 1,
    trigger_type: 4,
    trigger_metadata: { presets: [3], allow_list: ['friend'] },
    actions: [{ type: 2, metadata: { channel_id: CHANNEL } }],
  });

  const profileSeen = {};
  await api.createAutoModRule({
    guildId: GUILD,
    token: TOKEN,
    name: 'Profile filter',
    trigger: 'profile',
    keywords: 'bad',
    action: 'interaction',
    fetchImpl: mockFetch(200, { id: RULE, name: 'Profile filter', trigger_type: 6, event_type: 2, actions: [{ type: 4 }] }, profileSeen),
  });
  assert.deepEqual(profileSeen.body, {
    name: 'Profile filter',
    event_type: 2,
    trigger_type: 6,
    trigger_metadata: { keyword_filter: ['bad'] },
    actions: [{ type: 4 }],
  });

  const spamSeen = {};
  await api.createAutoModRule({
    guildId: GUILD,
    token: TOKEN,
    name: 'Spam',
    trigger: 'spam',
    action: 'block',
    fetchImpl: mockFetch(200, { id: RULE, name: 'Spam', trigger_type: 3, actions: [{ type: 1 }] }, spamSeen),
  });
  assert.deepEqual(spamSeen.body, {
    name: 'Spam',
    event_type: 1,
    trigger_type: 3,
    actions: [{ type: 1 }],
  });
});

test('createAutoModRule guards input and maps errors', async () => {
  const base = { guildId: GUILD, token: TOKEN, name: 'Rule', trigger: 'keyword', keywords: 'bad', action: 'block' };
  const make = (extra) => api.createAutoModRule(Object.assign({}, base, extra, { fetchImpl: mockFetch(200, { id: RULE }) }));
  assert.equal((await api.createAutoModRule({ guildId: 'abc', token: TOKEN })).error, 'Guild ID is not valid.');
  assert.equal((await make({ name: '' })).error, 'Add a rule name.');
  assert.equal((await make({ name: 'x'.repeat(101) })).error, 'Rule name must be 1 to 100 characters.');
  assert.equal((await make({ trigger: 'nope' })).error, 'Trigger must be keyword, spam, preset, mention or profile.');
  assert.equal((await make({ keywords: '', regex: '' })).error, 'Add at least one keyword or regex.');
  assert.equal((await make({ keywords: 'x'.repeat(61) })).error, 'Keyword must be 60 characters or less.');
  assert.equal((await make({ keywords: '', regex: Array.from({ length: 11 }, (_, i) => 'a' + i).join('\n') })).error, 'Too many regex patterns. Max is 10.');
  assert.equal((await make({ regex: 'x'.repeat(261) })).error, 'Regex must be 260 characters or less.');
  assert.equal((await make({ allowList: 'x'.repeat(61) })).error, 'Allow list word must be 60 characters or less.');
  assert.equal((await make({ trigger: 'preset', preset: 'nope' })).error, 'Preset must be profanity, sexual or slurs.');
  assert.equal((await make({ trigger: 'preset', preset: '' })).error, 'Pick at least one preset.');
  assert.equal((await make({ trigger: 'mention', mentionLimit: '0' })).error, 'Mention limit must be 1 to 50.');
  assert.equal((await make({ action: 'nope' })).error, 'Action must be block, alert, timeout or interaction.');
  assert.equal((await make({ trigger: 'spam', keywords: '', action: 'timeout' })).error, 'Timeout works only with keyword or mention spam rules.');
  assert.equal((await make({ action: 'alert' })).error, 'Add an alert channel ID.');
  assert.equal((await make({ alertChannelId: 'abc' })).error, 'Alert channel ID is not valid.');
  assert.equal((await make({ customMessage: 'x'.repeat(151) })).error, 'Custom message must be 150 characters or less.');
  assert.equal((await make({ action: 'timeout', minutes: '0' })).error, 'Timeout minutes must be 1 to 40320.');
  assert.equal((await make({ exemptRoles: 'abc' })).error, 'Exempt role IDs must be 15 to 22 digits, separated by commas.');
  const manyRoles = Array.from({ length: 21 }, (_, i) => '123456789012345' + String(i).padStart(2, '0')).join(', ');
  assert.equal((await make({ exemptRoles: manyRoles })).error, 'Exempt roles must be 20 or less.');
  assert.equal((await make({ exemptChannels: 'abc' })).error, 'Exempt channel IDs must be 15 to 22 digits, separated by commas.');
  const manyChannels = Array.from({ length: 51 }, (_, i) => '123456789012345' + String(i).padStart(2, '0')).join(', ');
  assert.equal((await make({ exemptChannels: manyChannels })).error, 'Exempt channels must be 50 or less.');
  assert.equal((await make({ reason: 'x'.repeat(513) })).error, 'Reason must be 512 characters or less.');
  const status = (code, body) => api.createAutoModRule(Object.assign({}, base, { fetchImpl: mockFetch(code, body) }));
  assert.equal((await status(401, {})).error, 'Token expired or invalid.');
  assert.equal((await status(403, {})).error, 'No permission to create auto mod rules.');
  assert.equal((await status(404, {})).error, 'Server not found.');
  assert.equal((await status(200, {})).error, 'Discord did not return a rule ID.');
});

test('modifyAutoModRule sends a PATCH and maps errors', async () => {
  const seen = {};
  const result = await api.modifyAutoModRule({
    guildId: GUILD,
    ruleId: RULE,
    enabled: false,
    reason: 'pause rule',
    token: TOKEN,
    fetchImpl: mockFetch(200, { id: RULE, name: 'Rule', trigger_type: 3, actions: [{ type: 1 }], enabled: false }, seen),
  });
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/auto-moderation/rules/' + RULE);
  assert.equal(seen.options.method, 'PATCH');
  assert.deepEqual(seen.body, { enabled: false });
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'pause%20rule');
  assert.equal(result.ok, true);
  assert.equal(result.rule.enabled, false);
  const nameSeen = {};
  await api.modifyAutoModRule({ guildId: GUILD, ruleId: RULE, name: 'New name', token: TOKEN, fetchImpl: mockFetch(200, { id: RULE, name: 'New name' }, nameSeen) });
  assert.deepEqual(nameSeen.body, { name: 'New name' });
  const base = { guildId: GUILD, ruleId: RULE, token: TOKEN, enabled: true };
  assert.equal((await api.modifyAutoModRule({ guildId: 'abc', ruleId: RULE, token: TOKEN })).error, 'Guild ID is not valid.');
  assert.equal((await api.modifyAutoModRule({ guildId: GUILD, ruleId: 'abc', token: TOKEN })).error, 'Rule ID is not valid.');
  assert.equal((await api.modifyAutoModRule(Object.assign({}, base, { enabled: 'yes' }))).error, 'Enabled must be true or false.');
  assert.equal((await api.modifyAutoModRule(Object.assign({}, base, { name: '' }))).error, 'Add a rule name.');
  assert.equal((await api.modifyAutoModRule(Object.assign({}, base, { name: 'x'.repeat(101) }))).error, 'Rule name must be 1 to 100 characters.');
  assert.equal((await api.modifyAutoModRule({ guildId: GUILD, ruleId: RULE, token: TOKEN })).error, 'Add a rule change first.');
  assert.equal((await api.modifyAutoModRule(Object.assign({}, base, { reason: 'x'.repeat(513) }))).error, 'Reason must be 512 characters or less.');
  const status = (code, body) => api.modifyAutoModRule(Object.assign({}, base, { fetchImpl: mockFetch(code, body) }));
  assert.equal((await status(403, {})).error, 'No permission to edit auto mod rules.');
  assert.equal((await status(404, {})).error, 'Rule not found. Check the rule ID.');
});

test('deleteAutoModRule sends a DELETE and maps errors', async () => {
  const seen = {};
  const result = await api.deleteAutoModRule({ guildId: GUILD, ruleId: RULE, reason: 'old rule', token: TOKEN, fetchImpl: mockFetch(204, null, seen) });
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/auto-moderation/rules/' + RULE);
  assert.equal(seen.options.method, 'DELETE');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'old%20rule');
  assert.deepEqual(result, { ok: true, id: RULE });
  assert.equal((await api.deleteAutoModRule({ guildId: 'abc', ruleId: RULE, token: TOKEN })).error, 'Guild ID is not valid.');
  assert.equal((await api.deleteAutoModRule({ guildId: GUILD, ruleId: 'abc', token: TOKEN })).error, 'Rule ID is not valid.');
  assert.equal((await api.deleteAutoModRule({ guildId: GUILD, ruleId: RULE, token: TOKEN, reason: 'x'.repeat(513) })).error, 'Reason must be 512 characters or less.');
  const status = (code, body) => api.deleteAutoModRule({ guildId: GUILD, ruleId: RULE, token: TOKEN, fetchImpl: mockFetch(code, body) });
  assert.equal((await status(403, {})).error, 'No permission to delete auto mod rules.');
  assert.equal((await status(404, {})).error, 'Rule not found. Check the rule ID.');
});

// --- API: channels ---------------------------------------------------------

test('createGuildChannel sends text and voice bodies and parses the reply', async () => {
  const seen = {};
  const result = await api.createGuildChannel({
    guildId: GUILD,
    token: TOKEN,
    name: 'new-chat',
    type: 'text',
    topic: 'hello',
    parentId: ROLE,
    slowmode: '10',
    nsfw: true,
    reason: 'setup',
    fetchImpl: mockFetch(200, { id: CHANNEL2, name: 'new-chat', type: 0, guild_id: GUILD, parent_id: ROLE, topic: 'hello', nsfw: true, rate_limit_per_user: 10 }, seen),
  });
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/channels');
  assert.equal(seen.options.method, 'POST');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'setup');
  assert.deepEqual(seen.body, { name: 'new-chat', type: 0, topic: 'hello', parent_id: ROLE, rate_limit_per_user: 10, nsfw: true });
  assert.equal(result.ok, true);
  assert.equal(result.channel.id, CHANNEL2);
  assert.equal(result.channel.name, 'new-chat');
  assert.equal(result.channel.typeName, 'text');
  assert.equal(result.channel.slowmode, 10);
  assert.equal(result.channel.nsfw, true);

  const voiceSeen = {};
  const voice = await api.createGuildChannel({
    guildId: GUILD,
    token: TOKEN,
    name: 'Lounge',
    type: 'voice',
    userLimit: '5',
    fetchImpl: mockFetch(200, { id: CHANNEL2, name: 'Lounge', type: 2, guild_id: GUILD, user_limit: 5 }, voiceSeen),
  });
  assert.deepEqual(voiceSeen.body, { name: 'Lounge', type: 2, user_limit: 5 });
  assert.equal(voice.channel.typeName, 'voice');

  for (const [kind, type] of [['category', 4], ['announcement', 5], ['stage', 13], ['forum', 15]]) {
    const seenKind = {};
    await api.createGuildChannel({ guildId: GUILD, token: TOKEN, name: 'Kind', type: kind, fetchImpl: mockFetch(200, { id: CHANNEL2, name: 'Kind', type }, seenKind) });
    assert.equal(seenKind.body.type, type, kind + ' type');
  }
  const forumSeen = {};
  await api.createGuildChannel({ guildId: GUILD, token: TOKEN, name: 'Talk', type: 'forum', topic: 'chat', fetchImpl: mockFetch(200, { id: CHANNEL2, name: 'Talk', type: 15 }, forumSeen) });
  assert.deepEqual(forumSeen.body, { name: 'Talk', type: 15, topic: 'chat' });
  const stageSeen = {};
  await api.createGuildChannel({ guildId: GUILD, token: TOKEN, name: 'Stage', type: 'stage', userLimit: '10', fetchImpl: mockFetch(200, { id: CHANNEL2, name: 'Stage', type: 13 }, stageSeen) });
  assert.deepEqual(stageSeen.body, { name: 'Stage', type: 13, user_limit: 10 });
});

test('createGuildChannel guards input and maps errors', async () => {
  const base = { guildId: GUILD, token: TOKEN, name: 'new-chat', type: 'text' };
  const make = (extra) => api.createGuildChannel(Object.assign({}, base, extra, { fetchImpl: mockFetch(200, { id: CHANNEL2, name: 'new-chat', type: 0 }) }));
  assert.equal((await api.createGuildChannel({ guildId: 'abc', token: TOKEN })).error, 'Guild ID is not valid.');
  assert.equal((await make({ name: '' })).error, 'Add a channel name.');
  assert.equal((await make({ name: 'x'.repeat(101) })).error, 'Channel name must be 1 to 100 characters.');
  assert.equal((await make({ type: 'nope' })).error, 'Channel type must be text, voice, category, announcement, stage or forum.');
  assert.equal((await make({ type: 'voice', topic: 'hi' })).error, 'Topic works only on text, announcement or forum channels.');
  assert.equal((await make({ topic: 'x'.repeat(1025) })).error, 'Topic must be 0 to 1024 characters.');
  assert.equal((await make({ parentId: 'abc' })).error, 'Category ID is not valid.');
  assert.equal((await make({ slowmode: '-1' })).error, 'Slowmode must be 0 to 21600 seconds.');
  assert.equal((await make({ type: 'category', slowmode: '5' })).error, 'Slowmode does not work on categories.');
  assert.equal((await make({ type: 'category', nsfw: true })).error, 'NSFW does not work on categories.');
  assert.equal((await make({ userLimit: '-1' })).error, 'User limit must be 0 to 99.');
  assert.equal((await make({ userLimit: '5' })).error, 'User limit works only on voice or stage channels.');
  assert.equal((await make({ reason: 'x'.repeat(513) })).error, 'Reason must be 512 characters or less.');
  const status = (code, body) => api.createGuildChannel(Object.assign({}, base, { fetchImpl: mockFetch(code, body) }));
  assert.equal((await status(403, {})).error, 'No permission to create channels.');
  assert.equal((await status(404, {})).error, 'Server not found.');
  assert.equal((await status(200, {})).error, 'Discord did not return a channel ID.');
});

test('deleteChannel sends a DELETE and maps errors', async () => {
  const seen = {};
  const result = await api.deleteChannel({ channelId: CHANNEL, reason: 'old channel', token: TOKEN, fetchImpl: mockFetch(204, null, seen) });
  assert.equal(seen.url, BASE + '/channels/' + CHANNEL);
  assert.equal(seen.options.method, 'DELETE');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'old%20channel');
  assert.deepEqual(result, { ok: true, id: CHANNEL });
  assert.equal((await api.deleteChannel({ channelId: 'abc', token: TOKEN })).error, 'Channel ID is not valid.');
  assert.equal((await api.deleteChannel({ channelId: CHANNEL, token: TOKEN, reason: 'x'.repeat(513) })).error, 'Reason must be 512 characters or less.');
  const status = (code, body) => api.deleteChannel({ channelId: CHANNEL, token: TOKEN, fetchImpl: mockFetch(code, body) });
  assert.equal((await status(403, {})).error, 'No permission to delete that channel.');
  assert.equal((await status(404, {})).error, 'Channel not found. Check the channel ID.');
});

// --- API: soundboard -------------------------------------------------------

test('soundboard URLs build the routes and check IDs', () => {
  assert.equal(api.guildSoundboardSoundsUrl(GUILD), BASE + '/guilds/' + GUILD + '/soundboard-sounds');
  assert.equal(api.guildSoundboardSoundUrl(GUILD, SOUND), BASE + '/guilds/' + GUILD + '/soundboard-sounds/' + SOUND);
  assert.equal(api.defaultSoundboardSoundsUrl(), BASE + '/soundboard-default-sounds');
  assert.equal(api.defaultSoundboardSoundsUrl('https://ptb.discord.com'), 'https://ptb.discord.com/api/v9/soundboard-default-sounds');
  assert.throws(() => api.guildSoundboardSoundsUrl('abc'), { message: 'Guild ID is not valid.' });
  assert.throws(() => api.guildSoundboardSoundUrl(GUILD, 'abc'), { message: 'Sound ID is not valid.' });
  assert.equal(api.SOUND_MAX_BYTES, 524288);
});

test('soundboardSoundFromJson reads guild and default sounds', () => {
  const sound = api.soundboardSoundFromJson({
    name: 'Air horn',
    sound_id: SOUND,
    volume: 0.5,
    emoji_id: null,
    emoji_name: '🔊',
    guild_id: GUILD,
    available: false,
    user: { id: USER, username: 'bob', global_name: 'Bob' },
  });
  assert.equal(sound.id, SOUND);
  assert.equal(sound.name, 'Air horn');
  assert.equal(sound.volume, 0.5);
  assert.equal(sound.volumePercent, 50);
  assert.equal(sound.emojiName, '🔊');
  assert.equal(sound.available, false);
  assert.equal(sound.userName, 'Bob');
  assert.equal(sound.guildId, GUILD);
  const def = api.soundboardSoundFromJson({ name: 'quack', sound_id: '1', volume: 1, emoji_name: '🦆', available: true });
  assert.equal(def.id, '1');
  assert.equal(def.volumePercent, 100);
  assert.equal(def.available, true);
  const clamped = api.soundboardSoundFromJson({ sound_id: '2', volume: 3 });
  assert.equal(clamped.volume, 1);
});

test('listGuildSoundboardSounds and listDefaultSoundboardSounds parse replies', async () => {
  const seen = {};
  const result = await api.listGuildSoundboardSounds({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: mockFetch(200, { items: [{ sound_id: SOUND, name: 'Air horn', volume: 1, available: true }, { sound_id: 'bad' }] }, seen),
  });
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/soundboard-sounds');
  assert.equal(result.ok, true);
  assert.equal(result.count, 1);
  assert.equal(result.sounds[0].name, 'Air horn');
  const plain = await api.listGuildSoundboardSounds({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(200, [{ sound_id: SOUND, name: 'Plain' }]) });
  assert.equal(plain.sounds[0].name, 'Plain');
  const defSeen = {};
  const defaults = await api.listDefaultSoundboardSounds({ token: TOKEN, fetchImpl: mockFetch(200, [{ sound_id: '1', name: 'quack', emoji_name: '🦆' }], defSeen) });
  assert.equal(defSeen.url, BASE + '/soundboard-default-sounds');
  assert.equal(defaults.count, 1);
  assert.equal(defaults.sounds[0].name, 'quack');
  const bad = await api.listGuildSoundboardSounds({ guildId: 'abc', token: TOKEN });
  assert.equal(bad.error, 'Guild ID is not valid.');
  const status = (code, body) => api.listGuildSoundboardSounds({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(code, body) });
  assert.equal((await status(403, {})).error, 'No permission to read soundboard sounds.');
  assert.equal((await status(404, {})).error, 'Server not found.');
  const defStatus = (code, body) => api.listDefaultSoundboardSounds({ token: TOKEN, fetchImpl: mockFetch(code, body) });
  assert.equal((await defStatus(403, {})).error, 'No permission to read default sounds.');
  assert.equal((await defStatus(404, {})).error, 'Default sounds not found.');
});

test('createGuildSoundboardSound sends a data URI and reads the reply', async () => {
  const seen = {};
  const result = await api.createGuildSoundboardSound({
    guildId: GUILD,
    token: TOKEN,
    name: 'Air horn',
    sound: SMALL_SOUND,
    volume: 0.5,
    emoji: '🔊',
    reason: 'fun sound',
    fetchImpl: mockFetch(200, { sound_id: SOUND, name: 'Air horn', volume: 0.5, emoji_name: '🔊', guild_id: GUILD, available: true }, seen),
  });
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/soundboard-sounds');
  assert.equal(seen.options.method, 'POST');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'fun%20sound');
  assert.deepEqual(seen.body, { name: 'Air horn', sound: SMALL_SOUND, volume: 0.5, emoji_name: '🔊' });
  assert.equal(result.ok, true);
  assert.equal(result.sound.id, SOUND);
  const customSeen = {};
  await api.createGuildSoundboardSound({ guildId: GUILD, token: TOKEN, name: 'Custom', sound: SMALL_SOUND, emoji: ROLE, fetchImpl: mockFetch(200, { sound_id: SOUND, name: 'Custom' }, customSeen) });
  assert.deepEqual(customSeen.body, { name: 'Custom', sound: SMALL_SOUND, emoji_id: ROLE });
});

test('createGuildSoundboardSound guards input and maps errors', async () => {
  const base = { guildId: GUILD, token: TOKEN, name: 'Air horn', sound: SMALL_SOUND };
  const make = (extra) => api.createGuildSoundboardSound(Object.assign({}, base, extra, { fetchImpl: mockFetch(200, { sound_id: SOUND, name: 'Air horn' }) }));
  assert.equal((await api.createGuildSoundboardSound({ guildId: 'abc', token: TOKEN })).error, 'Guild ID is not valid.');
  assert.equal((await make({ name: 'a' })).error, 'Sound name must be 2 to 32 characters.');
  assert.equal((await make({ name: 'x'.repeat(33) })).error, 'Sound name must be 2 to 32 characters.');
  assert.equal((await make({ sound: '' })).error, 'Pick an mp3 or ogg file first.');
  assert.equal((await make({ sound: 'data:text/plain;base64,AAAA' })).error, 'Sound must be an mp3 or ogg data URI.');
  assert.equal((await make({ sound: 'data:audio/mpeg;base64,' + 'A'.repeat(700000) })).error, 'Sound file must be 512 KB or less.');
  assert.equal((await make({ volume: 2 })).error, 'Volume must be 0 to 1.');
  assert.equal((await make({ reason: 'x'.repeat(513) })).error, 'Reason must be 512 characters or less.');
  const status = (code, body) => api.createGuildSoundboardSound(Object.assign({}, base, { fetchImpl: mockFetch(code, body) }));
  assert.equal((await status(403, {})).error, 'No permission to add soundboard sounds.');
  assert.equal((await status(404, {})).error, 'Server not found.');
  assert.equal((await status(200, {})).error, 'Discord did not return a sound ID.');
});

test('deleteGuildSoundboardSound sends a DELETE and maps errors', async () => {
  const seen = {};
  const result = await api.deleteGuildSoundboardSound({ guildId: GUILD, soundId: SOUND, reason: 'old sound', token: TOKEN, fetchImpl: mockFetch(204, null, seen) });
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/soundboard-sounds/' + SOUND);
  assert.equal(seen.options.method, 'DELETE');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'old%20sound');
  assert.deepEqual(result, { ok: true, id: SOUND });
  assert.equal((await api.deleteGuildSoundboardSound({ guildId: 'abc', soundId: SOUND, token: TOKEN })).error, 'Guild ID is not valid.');
  assert.equal((await api.deleteGuildSoundboardSound({ guildId: GUILD, soundId: 'abc', token: TOKEN })).error, 'Sound ID is not valid.');
  assert.equal((await api.deleteGuildSoundboardSound({ guildId: GUILD, soundId: SOUND, token: TOKEN, reason: 'x'.repeat(513) })).error, 'Reason must be 512 characters or less.');
  const status = (code, body) => api.deleteGuildSoundboardSound({ guildId: GUILD, soundId: SOUND, token: TOKEN, fetchImpl: mockFetch(code, body) });
  assert.equal((await status(403, {})).error, 'No permission to delete that sound.');
  assert.equal((await status(404, {})).error, 'Sound not found. Check the sound ID.');
});

// --- API: welcome screen ---------------------------------------------------

test('welcome screen URL and parser read the screen and channels', () => {
  assert.equal(api.guildWelcomeScreenUrl(GUILD), BASE + '/guilds/' + GUILD + '/welcome-screen');
  assert.throws(() => api.guildWelcomeScreenUrl('abc'), { message: 'Guild ID is not valid.' });
  assert.equal(api.WELCOME_DESCRIPTION_MAX, 140);
  assert.equal(api.WELCOME_CHANNEL_DESCRIPTION_MAX, 50);
  assert.equal(api.WELCOME_CHANNELS_MAX, 5);
  const screen = api.welcomeScreenFromJson({
    description: 'Welcome to the server',
    welcome_channels: [
      { channel_id: CHANNEL, description: 'Read the rules', emoji_id: null, emoji_name: '📜' },
      { channel_id: CHANNEL2, description: 'Chat', emoji_id: ROLE, emoji_name: null },
      { channel_id: 'bad', description: 'skip' },
    ],
  });
  assert.equal(screen.description, 'Welcome to the server');
  assert.equal(screen.channels.length, 2);
  assert.equal(screen.channels[0].emojiName, '📜');
  assert.equal(screen.channels[1].emojiId, ROLE);
  assert.equal(screen.enabled, false);
  assert.deepEqual(api.welcomeScreenFromJson(null), { description: '', channels: [], enabled: false });
});

test('parseWelcomeChannelLines and welcomeChannelLines round trip', () => {
  const parsed = api.parseWelcomeChannelLines('123456789012345678 | Read the rules | 📜\n223456789012345678 | Chat');
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.channels, [
    { channelId: '123456789012345678', description: 'Read the rules', emojiName: '📜' },
    { channelId: '223456789012345678', description: 'Chat' },
  ]);
  const custom = api.parseWelcomeChannelLines('123456789012345678 | Rules | 423456789012345678');
  assert.equal(custom.channels[0].emojiId, ROLE);
  assert.equal(api.welcomeChannelLines(parsed.channels), '123456789012345678 | Read the rules | 📜\n223456789012345678 | Chat');
  assert.equal(api.welcomeChannelLines(custom.channels), '123456789012345678 | Rules | ' + ROLE);
  assert.deepEqual(api.parseWelcomeChannelLines(''), { ok: true, channels: [] });
  assert.equal(api.parseWelcomeChannelLines('abc | text').error, 'Channel ID must be 15 to 22 digits.');
  assert.equal(api.parseWelcomeChannelLines('123456789012345678').error, 'Each line needs a channel ID, text and emoji, separated by |.');
  assert.equal(api.parseWelcomeChannelLines('123456789012345678 | a | b | c').error, 'Each line needs a channel ID, text and emoji, separated by |.');
  assert.equal(api.parseWelcomeChannelLines('123456789012345678 | ').error, 'Add a description for each welcome channel.');
  assert.equal(api.parseWelcomeChannelLines('123456789012345678 | ' + 'x'.repeat(51)).error, 'Channel description must be 50 characters or less.');
  const six = Array.from({ length: 6 }, (_, i) => '123456789012345' + String(i).padStart(2, '0') + ' | text').join('\n');
  assert.equal(api.parseWelcomeChannelLines(six).error, 'Welcome screen channels must be 5 or less.');
});

test('getGuildWelcomeScreen sends a GET and maps errors', async () => {
  const seen = {};
  const result = await api.getGuildWelcomeScreen({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: mockFetch(200, { description: 'Hi', welcome_channels: [{ channel_id: CHANNEL, description: 'Rules', emoji_name: '📜' }] }, seen),
  });
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/welcome-screen');
  assert.equal(seen.options.method, 'GET');
  assert.equal(result.ok, true);
  assert.equal(result.screen.description, 'Hi');
  assert.equal(result.screen.channels.length, 1);
  const empty = await api.getGuildWelcomeScreen({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(204, null) });
  assert.equal(empty.ok, true);
  assert.equal(empty.screen.description, '');
  assert.equal((await api.getGuildWelcomeScreen({ guildId: 'abc', token: TOKEN })).error, 'Guild ID is not valid.');
  const status = (code, body) => api.getGuildWelcomeScreen({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(code, body) });
  assert.equal((await status(403, {})).error, 'No permission to read the welcome screen.');
  assert.equal((await status(404, {})).error, 'Server not found.');
});

test('modifyGuildWelcomeScreen sends a PATCH and maps errors', async () => {
  const seen = {};
  const result = await api.modifyGuildWelcomeScreen({
    guildId: GUILD,
    token: TOKEN,
    enabled: true,
    description: 'Welcome to the server',
    channels: [
      { channelId: CHANNEL, description: 'Read the rules', emojiName: '📜' },
      { channelId: CHANNEL2, description: 'Chat', emojiId: ROLE },
      { channelId: CHANNEL, description: 'Plain' },
    ],
    reason: 'new welcome',
    fetchImpl: mockFetch(200, { description: 'Welcome to the server', welcome_channels: [{ channel_id: CHANNEL, description: 'Read the rules', emoji_name: '📜' }] }, seen),
  });
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/welcome-screen');
  assert.equal(seen.options.method, 'PATCH');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'new%20welcome');
  assert.deepEqual(seen.body, {
    enabled: true,
    description: 'Welcome to the server',
    welcome_channels: [
      { channel_id: CHANNEL, description: 'Read the rules', emoji_name: '📜' },
      { channel_id: CHANNEL2, description: 'Chat', emoji_id: ROLE },
      { channel_id: CHANNEL, description: 'Plain', emoji_id: null, emoji_name: null },
    ],
  });
  assert.equal(result.ok, true);
  assert.equal(result.screen.description, 'Welcome to the server');
  const base = { guildId: GUILD, token: TOKEN, description: 'Hi' };
  const make = (extra) => api.modifyGuildWelcomeScreen(Object.assign({}, base, extra, { fetchImpl: mockFetch(200, { description: 'Hi', welcome_channels: [] }) }));
  assert.equal((await api.modifyGuildWelcomeScreen({ guildId: 'abc', token: TOKEN })).error, 'Guild ID is not valid.');
  assert.equal((await make({ enabled: 'yes' })).error, 'Enabled must be true or false.');
  assert.equal((await make({ description: 'x'.repeat(141) })).error, 'Description must be 140 characters or less.');
  const six = Array.from({ length: 6 }, (_, i) => ({ channelId: '123456789012345' + String(i).padStart(2, '0'), description: 'text' }));
  assert.equal((await make({ channels: six })).error, 'Welcome screen channels must be 5 or less.');
  assert.equal((await make({ channels: [{ channelId: 'abc', description: 'text' }] })).error, 'Channel ID is not valid.');
  assert.equal((await make({ channels: [{ channelId: CHANNEL, description: '' }] })).error, 'Add a description for each welcome channel.');
  assert.equal((await make({ channels: [{ channelId: CHANNEL, description: 'x'.repeat(51) }] })).error, 'Channel description must be 50 characters or less.');
  assert.equal((await api.modifyGuildWelcomeScreen({ guildId: GUILD, token: TOKEN })).error, 'Add a welcome screen change first.');
  assert.equal((await make({ reason: 'x'.repeat(513) })).error, 'Reason must be 512 characters or less.');
  const status = (code, body) => api.modifyGuildWelcomeScreen(Object.assign({}, base, { fetchImpl: mockFetch(code, body) }));
  assert.equal((await status(403, {})).error, 'No permission to edit the welcome screen.');
  assert.equal((await status(404, {})).error, 'Server not found.');
});

// --- Shell and panel -------------------------------------------------------

test('the shell ships auto mod, channels, soundboard and welcome folds', () => {
  for (const pin of [
    'id="autoModBox"',
    'id="autoModHint"',
    'optional · list, create or edit auto mod rules',
    'data-act="loadAutoMod"',
    'id="autoModNote"',
    'Load the server auto mod rules with a saved token.',
    'id="autoModList"',
    'id="autoModName"',
    'id="autoModTrigger"',
    'id="autoModAction"',
    'id="autoModKeywords"',
    'id="autoModRegex"',
    'id="autoModAllow"',
    'id="autoModMention"',
    'id="autoModPreset"',
    'id="autoModAlertChannel"',
    'id="autoModMinutes"',
    'id="autoModMessage"',
    'id="autoModExemptRoles"',
    'id="autoModExemptChannels"',
    'id="autoModEnabled"',
    'data-act="createAutoMod"',
    'id="autoModHelp"',
    'id="channelsBox"',
    'id="channelsHint"',
    'optional · create or delete a channel',
    'id="channelNewName"',
    'id="channelNewType"',
    'id="channelNewTopic"',
    'id="channelNewParent"',
    'id="channelNewSlow"',
    'id="channelNewNsfw"',
    'id="channelNewUserLimit"',
    'data-act="createChannel"',
    'id="channelResult"',
    'data-act="copyChannelId"',
    'id="channelsNote"',
    'Create a channel or delete one with a saved token.',
    'id="channelDeleteId"',
    'id="channelDeleteReason"',
    'data-act="deleteChannel"',
    'id="channelsHelp"',
    'id="soundboardBox"',
    'id="soundboardHint"',
    'optional · list, add, send or edit sounds',
    'data-act="loadSounds"',
    'data-act="loadDefaultSounds"',
    'id="soundboardNote"',
    'Load the server soundboard sounds with a saved token.',
    'id="soundList"',
    'id="soundName"',
    'id="soundFile"',
    'id="soundVolume"',
    'id="soundEmoji"',
    'data-act="addSound"',
    'id="soundFileNote"',
    'Pick an mp3 or ogg file up to 512 KB.',
    'id="defaultSoundList"',
    'id="soundboardHelp"',
    'id="welcomeBox"',
    'id="welcomeHint"',
    'optional · welcome screen text and channels',
    'data-act="loadWelcome"',
    'id="welcomeNote"',
    'Load the server welcome screen with a saved token.',
    'id="welcomeDesc"',
    'id="welcomeChannels"',
    'id="welcomeEnabled"',
    'data-act="saveWelcome"',
    'id="welcomeHelp"',
  ]) {
    assert.ok(shell.includes(pin), pin + ' is in the shell');
  }
});

test('the panel wires auto mod, channels, soundboard and welcome', () => {
  for (const pin of [
    'let autoModRules = [];',
    'let autoModArmed = \'\';',
    'let channelResult = null;',
    'let channelDeleteArmed = \'\';',
    'let soundList = [];',
    'let defaultSoundList = [];',
    'let soundDeleteArmed = \'\';',
    'let soundFileData = null;',
    'let welcomeScreen = null;',
    'let welcomeEnabledTouched = false;',
    'function paintAutoModHint()',
    'function paintAutoMod()',
    'async function copyAutoModId(id)',
    'function disarmAutoMod(button)',
    'async function loadAutoMod()',
    'async function createAutoModRule()',
    'async function toggleAutoModRule(row, button)',
    'async function deleteAutoModRule(row, button)',
    'function paintChannelsHint()',
    'function paintChannelResult()',
    'async function copyChannelId()',
    'function disarmChannelDelete(button)',
    'async function createChannel()',
    'async function deleteChannelAction()',
    'function paintSoundboardHint()',
    'function paintSoundFileNote()',
    'function soundEmojiText(row)',
    'function paintSounds()',
    'function paintDefaultSounds()',
    'async function copySoundId(id)',
    'function disarmSoundDelete(button)',
    'function readSoundFile(file)',
    'async function loadSounds()',
    'async function loadDefaultSounds()',
    'async function addSound()',
    'async function deleteSoundRow(row, button)',
    'function paintWelcomeHint()',
    'async function loadWelcome()',
    'async function saveWelcome()',
    "setNotice('Add a token in token mode to load auto mod rules.', 'bad');",
    "setNotice('Auto mod works in a server channel.', 'bad');",
    "setNotice('No auto mod rules found.');",
    "setNotice('Loaded ' + autoModRules.length + (autoModRules.length === 1 ? ' auto mod rule.' : ' auto mod rules.'));",
    "setNotice('Created rule \"' + result.rule.name + '\".');",
    "setNotice(verb + ' rule \"' + (updated.name || row.id) + '\".');",
    "setNotice('Press delete again to remove rule \"' + (row.name || row.id) + '\".');",
    "setNotice('Deleted rule \"' + (row.name || row.id) + '\".');",
    "setNotice('Add a token in token mode to create a channel.', 'bad');",
    "setNotice('Channels work in a server channel.', 'bad');",
    "setNotice('Created #' + result.channel.name + '.');",
    "setNotice('Channel ID must be 15 to 22 digits.', 'bad');",
    "setNotice('Press delete channel again to remove channel ' + targetId + '.');",
    "setNotice('Deleted channel ' + targetId + '.');",
    "setNotice('Add a token in token mode to load sounds.', 'bad');",
    "setNotice('Soundboard works in a server channel.', 'bad');",
    "setNotice('No sounds found.');",
    "setNotice('Loaded ' + soundList.length + (soundList.length === 1 ? ' sound.' : ' sounds.'));",
    "setNotice('Loaded ' + defaultSoundList.length + (defaultSoundList.length === 1 ? ' default sound.' : ' default sounds.'));",
    "setNotice('Sound name must be 2 to 32 characters.', 'bad');",
    "setNotice('Pick an mp3 or ogg file first.', 'bad');",
    "setNotice('Volume must be 0 to 100.', 'bad');",
    "setNotice('Added sound \"' + result.sound.name + '\".');",
    "setNotice('Press delete again to remove sound \"' + (row.name || row.id) + '\".');",
    "setNotice('Deleted sound \"' + (row.name || row.id) + '\".');",
    "setNotice('Pick an mp3 or ogg file.', 'bad');",
    "setNotice('Sound file must be 512 KB or less.', 'bad');",
    "setNotice('Sound file ready.');",
    "setNotice('Add a token in token mode to load the welcome screen.', 'bad');",
    "setNotice('Welcome screen works in a server channel.', 'bad');",
    "setNotice(hasData ? 'Loaded welcome screen.' : 'No welcome screen set yet.');",
    "setNotice('Description must be 140 characters or less.', 'bad');",
    "setNotice('Saved welcome screen.');",
    "copyButton.dataset.act = 'copyAutoModId';",
    "toggleButton.dataset.act = 'toggleAutoMod';",
    "deleteButton.dataset.act = 'deleteAutoMod';",
    "copyButton.dataset.act = 'copySoundId';",
    "deleteButton.dataset.act = 'deleteSound';",
    "autoModBox: $('#autoModBox'),",
    "autoModHint: $('#autoModHint'),",
    "autoModNote: $('#autoModNote'),",
    "autoModList: $('#autoModList'),",
    "channelsBox: $('#channelsBox'),",
    "channelsHint: $('#channelsHint'),",
    "channelsNote: $('#channelsNote'),",
    "channelResult: $('#channelResult'),",
    "channelResultName: $('#channelResultName'),",
    "channelResultMeta: $('#channelResultMeta'),",
    "soundboardBox: $('#soundboardBox'),",
    "soundboardHint: $('#soundboardHint'),",
    "soundboardNote: $('#soundboardNote'),",
    "soundList: $('#soundList'),",
    "defaultSoundList: $('#defaultSoundList'),",
    "soundFileNote: $('#soundFileNote'),",
    "welcomeBox: $('#welcomeBox'),",
    "welcomeHint: $('#welcomeHint'),",
    "welcomeNote: $('#welcomeNote'),",
    "const loadAutoModButton = shell.querySelector('[data-act=\"loadAutoMod\"]');",
    "const createAutoModButton = shell.querySelector('[data-act=\"createAutoMod\"]');",
    "const createChannelButton = shell.querySelector('[data-act=\"createChannel\"]');",
    "const deleteChannelButton = shell.querySelector('[data-act=\"deleteChannel\"]');",
    "const copyChannelIdButton = shell.querySelector('[data-act=\"copyChannelId\"]');",
    "const loadSoundsButton = shell.querySelector('[data-act=\"loadSounds\"]');",
    "const loadDefaultSoundsButton = shell.querySelector('[data-act=\"loadDefaultSounds\"]');",
    "const addSoundButton = shell.querySelector('[data-act=\"addSound\"]');",
    "const loadWelcomeButton = shell.querySelector('[data-act=\"loadWelcome\"]');",
    "const saveWelcomeButton = shell.querySelector('[data-act=\"saveWelcome\"]');",
    "if (field('autoModName')) field('autoModName').value = '';",
    "if (field('autoModTrigger')) field('autoModTrigger').value = 'keyword';",
    "if (field('autoModAction')) field('autoModAction').value = 'block';",
    "if (field('autoModEnabled')) field('autoModEnabled').checked = true;",
    "if (field('channelNewName')) field('channelNewName').value = '';",
    "if (field('channelNewType')) field('channelNewType').value = 'text';",
    "if (field('channelNewSlow')) field('channelNewSlow').value = '0';",
    "if (field('channelDeleteId')) field('channelDeleteId').value = '';",
    "if (field('soundName')) field('soundName').value = '';",
    "if (field('soundVolume')) field('soundVolume').value = '100';",
    "if (field('welcomeDesc')) field('welcomeDesc').value = '';",
    "if (field('welcomeChannels')) field('welcomeChannels').value = '';",
    "if (field('welcomeEnabled')) field('welcomeEnabled').checked = false;",
    "if (refs.autoModNote) refs.autoModNote.textContent = 'Load the server auto mod rules with a saved token.';",
    "if (refs.channelsNote) refs.channelsNote.textContent = 'Create a channel or delete one with a saved token.';",
    "if (refs.soundboardNote) refs.soundboardNote.textContent = 'Load the server soundboard sounds with a saved token.';",
    "if (refs.welcomeNote) refs.welcomeNote.textContent = 'Load the server welcome screen with a saved token.';",
    "paintAutoModHint();",
    "paintAutoMod();",
    "paintChannelsHint();",
    "paintChannelResult();",
    "paintSoundboardHint();",
    "paintSoundFileNote();",
    "paintSounds();",
    "paintDefaultSounds();",
    "paintWelcomeHint();",
    "|| node === field('autoModName') || node === field('autoModKeywords')",
    "|| node === field('welcomeDesc') || node === field('welcomeChannels')",
    "|| node === field('welcomeEnabled')",
    "if (input.id === 'autoModName' || input.id === 'autoModTrigger' || input.id === 'autoModAction') {",
    "if (input.id === 'channelNewName' || input.id === 'channelNewType') {",
    "if (input.id === 'soundName') {",
    "if (input.id === 'welcomeDesc' || input.id === 'welcomeChannels') {",
    "if (input.id === 'welcomeEnabled') {",
    "welcomeEnabledTouched = true;",
    "'autoModName', 'autoModKeywords', 'autoModRegex', 'autoModAllow', 'autoModMention', 'autoModAlertChannel', 'autoModMinutes', 'autoModMessage', 'autoModExemptRoles', 'autoModExemptChannels', 'channelNewName', 'channelNewTopic', 'channelNewParent', 'channelNewSlow', 'channelNewUserLimit', 'channelDeleteId', 'channelDeleteReason', 'soundName', 'soundVolume', 'soundEmoji', 'welcomeDesc', 'welcomeChannels'",
    "input.id === 'autoModName' || input.id === 'autoModTrigger' || input.id === 'autoModAction' || input.id === 'autoModKeywords'",
    "input.id === 'welcomeDesc' || input.id === 'welcomeChannels' || input.id === 'welcomeEnabled'",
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
  assert.ok(verify.includes('## 88. Auto mod, channels, soundboard and welcome screen (1.76.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND134.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.76.0.md')));
  assert.equal(pkg.scripts['test:round134'], 'node tools/round134-check.js');
});

test('the built bundle carries auto mod, channels, soundboard and welcome', () => {
  for (const pin of [
    'guildAutoModRulesUrl',
    'guildAutoModRuleUrl',
    'autoModRuleFromJson',
    'listAutoModRules',
    'createAutoModRule',
    'modifyAutoModRule',
    'deleteAutoModRule',
    'createGuildChannel',
    'deleteChannel',
    'guildSoundboardSoundsUrl',
    'guildSoundboardSoundUrl',
    'defaultSoundboardSoundsUrl',
    'soundboardSoundFromJson',
    'listGuildSoundboardSounds',
    'listDefaultSoundboardSounds',
    'createGuildSoundboardSound',
    'deleteGuildSoundboardSound',
    'guildWelcomeScreenUrl',
    'welcomeScreenFromJson',
    'parseWelcomeChannelLines',
    'welcomeChannelLines',
    'getGuildWelcomeScreen',
    'modifyGuildWelcomeScreen',
    'id="autoModBox"',
    'id="autoModHint"',
    'data-act="loadAutoMod"',
    'id="autoModList"',
    'data-act="createAutoMod"',
    'id="channelsBox"',
    'id="channelsHint"',
    'data-act="createChannel"',
    'data-act="deleteChannel"',
    'id="soundboardBox"',
    'id="soundboardHint"',
    'data-act="loadSounds"',
    'data-act="addSound"',
    'id="welcomeBox"',
    'id="welcomeHint"',
    'data-act="loadWelcome"',
    'data-act="saveWelcome"',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
