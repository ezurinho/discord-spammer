'use strict';

// Round 142: card messages, message flags, attachment editing and server info.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const api = require('../src/api.js');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const boot = fs.readFileSync(path.join(root, 'src', 'boot.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');
const meta = fs.readFileSync(path.join(root, 'discord-spammer.meta.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const verify = fs.readFileSync(path.join(root, 'docs', 'VERIFY.md'), 'utf8');

const CHANNEL = '123456789012345678';
const GUILD = '223456789012345678';
const USER = '323456789012345678';
const USER2 = '423456789012345678';
const MESSAGE = '623456789012345678';
const FILE1 = '111111111111111111';
const FILE2 = '222222222222222222';
const WEBHOOK = '823456789012345678';
const TOKEN = 'test-token.payload.signature';
const BASE = 'https://discord.com/api/v9';
const WEBHOOK_URL = 'https://discord.com/api/webhooks/' + WEBHOOK + '/secret-token';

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

// --- API: card messages ----------------------------------------------------

test('cleanCard reads accent, spoiler and image and checks the inputs', () => {
  assert.equal(api.cleanCard(null), null);
  assert.deepEqual(api.cleanCard({}), { accent: null, spoiler: false, image: '' });
  assert.deepEqual(api.cleanCard({ accent: 6543003, spoiler: true, image: 'https://example.com/a.png' }), {
    accent: 6543003,
    spoiler: true,
    image: 'https://example.com/a.png',
  });
  assert.deepEqual(api.cleanCard({ image: 'attachment://pic.png' }).image, 'attachment://pic.png');
  assert.throws(() => api.cleanCard('bad'), { message: 'Card is not valid.' });
  assert.throws(() => api.cleanCard({ accent: -1 }), { message: 'Card accent must be a color from 0 to 16777215.' });
  assert.throws(() => api.cleanCard({ accent: 1.5 }), { message: 'Card accent must be a color from 0 to 16777215.' });
  assert.throws(() => api.cleanCard({ image: 'ftp://example.com/a.png' }), { message: 'Card image must start with http://, https:// or attachment://.' });
  assert.throws(() => api.cleanCard({ image: 'https://example.com/' + 'a'.repeat(2048) }), { message: 'Card image URL is over 2048 characters.' });
});

test('cardComponents builds a container with text, image, files and buttons', () => {
  const rows = api.cardComponents('hello card', { accent: 6543003, spoiler: true, image: 'https://example.com/a.png' }, [{ name: 'pic.png' }], [{ label: 'Open', url: 'https://example.com' }]);
  assert.equal(rows.length, 1);
  const container = rows[0];
  assert.equal(container.type, 17);
  assert.equal(container.accent_color, 6543003);
  assert.equal(container.spoiler, true);
  assert.deepEqual(container.components, [
    { type: 10, content: 'hello card' },
    { type: 14, divider: true, spacing: 1 },
    { type: 12, items: [{ media: { url: 'https://example.com/a.png' } }] },
    { type: 13, file: { url: 'attachment://pic.png' } },
    { type: 1, components: [{ type: 2, style: 5, label: 'Open', url: 'https://example.com' }] },
  ]);
  const plain = api.cardComponents('plain', {}, [], []);
  assert.deepEqual(plain, [{ type: 17, components: [{ type: 10, content: 'plain' }] }]);
  assert.throws(() => api.cardComponents('  ', {}, [], []), { message: 'Add a message for the card.' });
  assert.throws(() => api.cardComponents('x'.repeat(4001), {}, [], []), { message: 'Card text is over 4000 characters.' });
});

test('buildBody sends a card with the components v2 flag and no content', () => {
  const body = api.buildBody('hello card', {
    card: { accent: 6543003, spoiler: true, image: 'https://example.com/a.png' },
    silent: true,
    noPings: true,
    replyTo: MESSAGE,
    components: [{ label: 'Open', url: 'https://example.com' }],
  }, CHANNEL);
  assert.equal(body.content, undefined);
  assert.equal(body.flags, 32768 | 4096);
  assert.deepEqual(body.allowed_mentions, { parse: [], replied_user: false });
  assert.deepEqual(body.message_reference, { message_id: MESSAGE, channel_id: CHANNEL, fail_if_not_exists: false });
  assert.equal(body.components[0].type, 17);
  assert.equal(body.components[0].accent_color, 6543003);
  assert.equal(body.components[0].spoiler, true);
  assert.equal(body.components[0].components.length, 4);
});

test('buildBody blocks a card with an embed, poll, stickers or theme', () => {
  const card = { accent: null, spoiler: false, image: '' };
  assert.throws(() => api.buildBody('x', { card, embed: { title: 'x' } }, CHANNEL), { message: 'Cards cannot use an embed.' });
  assert.throws(() => api.buildBody('x', { card, poll: { question: { text: 'q' }, answers: [{ poll_media: { text: 'a' } }, { poll_media: { text: 'b' } }] } }, CHANNEL), { message: 'Cards cannot use a poll.' });
  assert.throws(() => api.buildBody('x', { card, stickerIds: ['123456789012345678'] }, CHANNEL), { message: 'Cards cannot use stickers.' });
  assert.throws(() => api.buildBody('x', { card, theme: { colors: ['5865F2'], gradient_angle: 0, base_mix: 58, base_theme: 1 } }, CHANNEL), { message: 'Cards cannot use a theme.' });
});

test('buildUploadRequest adds file components with the uploaded names', () => {
  const file = new File(['x'], 'pic.png', { type: 'image/png' });
  const request = api.buildUploadRequest(CHANNEL, TOKEN, 'card file', {
    card: { accent: null, spoiler: false, image: '' },
    fileSpoilers: [true],
  }, [file]);
  const payload = JSON.parse(request.options.body.get('payload_json'));
  assert.equal(payload.content, undefined);
  assert.equal(payload.flags, 32768);
  assert.deepEqual(payload.components[0].components[1], { type: 13, file: { url: 'attachment://SPOILER_pic.png' } });
  assert.equal(request.options.body.get('files[0]').name, 'SPOILER_pic.png');
});

test('sendWebhook sends a card with with_components=true', async () => {
  const seen = {};
  const result = await api.sendWebhook({
    webhookUrl: WEBHOOK_URL,
    content: 'hook card',
    card: { accent: 16711680, spoiler: false, image: '' },
    username: 'Bot',
    silent: true,
    fetchImpl: mockFetch(200, { id: MESSAGE }, seen),
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/webhooks/' + WEBHOOK + '/secret-token?wait=true&with_components=true');
  assert.equal(seen.body.content, undefined);
  assert.equal(seen.body.flags, 32768 | 4096);
  assert.equal(seen.body.username, 'Bot');
  assert.equal(seen.body.components[0].type, 17);
  assert.equal(seen.body.components[0].accent_color, 16711680);
  const blocked = await api.sendWebhook({
    webhookUrl: WEBHOOK_URL,
    content: 'x',
    card: { accent: null, spoiler: false, image: '' },
    embed: { title: 'x' },
    fetchImpl: mockFetch(200, {}),
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.error, 'Cards cannot use an embed.');
});

test('createForumThread sends a card starter', async () => {
  const seen = {};
  const result = await api.createForumThread({
    channelId: CHANNEL,
    token: TOKEN,
    name: 'Post',
    content: 'card starter',
    card: { accent: null, spoiler: false, image: '' },
    fetchImpl: mockFetch(200, { id: CHANNEL, name: 'Post' }, seen),
  });
  assert.equal(result.ok, true);
  assert.equal(seen.body.message.content, undefined);
  assert.equal(seen.body.message.flags, 32768);
  assert.deepEqual(seen.body.message.components[0].components[0], { type: 10, content: 'card starter' });
  const blocked = await api.createForumThread({
    channelId: CHANNEL,
    token: TOKEN,
    name: 'Post',
    content: 'x',
    card: { accent: null, spoiler: false, image: '' },
    embed: { title: 'x' },
    fetchImpl: mockFetch(200, {}),
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.error, 'Cards cannot use an embed.');
});

// --- Core: card config, preflight and receipt ------------------------------

test('cardFromConfig reads the card fields and checks the conflicts', () => {
  const off = core.cardFromConfig({});
  assert.equal(off.active, false);
  assert.equal(off.card, null);
  const on = core.cardFromConfig({ card: true, cardAccent: '#63d69b', cardSpoiler: true, cardImage: 'https://example.com/a.png' });
  assert.equal(on.active, true);
  assert.equal(on.valid, true);
  assert.deepEqual(on.card, { accent: 6543003, spoiler: true, image: 'https://example.com/a.png' });
  assert.equal(on.accent, '#63d69b');
  const auto = core.cardFromConfig({ cardAccent: '#fff' });
  assert.equal(auto.active, true);
  assert.equal(auto.accent, '#ffffff');
  assert.equal(core.cardFromConfig({ card: true, cardAccent: 'nope' }).error, 'Card accent must be a hex color like #63d69b.');
  assert.equal(core.cardFromConfig({ card: true, cardImage: 'ftp://x' }).error, 'Card image must start with http://, https:// or attachment://.');
  assert.equal(core.cardFromConfig({ card: true, cardImage: 'attachment://pic.png' }, { files: ['pic.png'] }).valid, true);
  assert.equal(core.cardFromConfig({ card: true, cardImage: 'attachment://missing.png' }, { files: ['pic.png'] }).error, 'Card image needs an attached file named missing.png.');
  assert.equal(core.cardFromConfig({ card: true, embedTitle: 'x' }).error, 'Cards cannot use an embed.');
  assert.equal(core.cardFromConfig({ card: true, pollQuestion: 'q', pollAnswers: ['a', 'b'] }).error, 'Cards cannot use a poll.');
  assert.equal(core.cardFromConfig({ card: true, stickerIds: '123456789012345678' }).error, 'Cards cannot use stickers.');
  assert.equal(core.cardFromConfig({ card: true, themeColors: '#5865F2' }).error, 'Cards cannot use a theme.');
});

test('preflight adds the card notes', () => {
  const card = { accent: 6543003, spoiler: false, image: '' };
  const plain = core.preflight({ messages: ['hello'], card: true, cardAccent: '#63d69b' }, { card });
  assert.ok(plain.notes.includes('sends a card'));
  assert.equal(plain.card, true);
  assert.equal(plain.cardSpoiler, false);
  const spoiler = core.preflight({ messages: ['hello'], card: true, cardSpoiler: true }, { card: { accent: null, spoiler: true, image: '' } });
  assert.ok(spoiler.notes.includes('sends a spoiler card'));
  assert.equal(spoiler.cardSpoiler, true);
  const bad = core.preflight({ messages: ['hello'], card: true, embedTitle: 'x' }, { cardError: 'Cards cannot use an embed.' });
  assert.ok(bad.notes.includes('card: Cards cannot use an embed.'));
  assert.equal(bad.cardError, 'Cards cannot use an embed.');
});

test('runReceipt adds the card line', () => {
  const plain = core.runReceipt({ sent: 1, failed: 0, startedAt: 1000, endedAt: 2000, outcome: 'done', card: true });
  assert.ok(plain.text.includes('Card: yes'));
  assert.equal(plain.card, true);
  assert.equal(plain.cardSpoiler, false);
  const spoiler = core.runReceipt({ sent: 1, failed: 0, startedAt: 1000, endedAt: 2000, outcome: 'done', card: true, cardSpoiler: true });
  assert.ok(spoiler.text.includes('Card: spoiler'));
  assert.equal(spoiler.cardSpoiler, true);
  const none = core.runReceipt({ sent: 1, failed: 0, startedAt: 1000, endedAt: 2000, outcome: 'done' });
  assert.equal(none.text.includes('Card:'), false);
});

// --- API: message flags and scan extras ------------------------------------

test('messageExtras reads voice, card, silent, file flags and scan flags', () => {
  const extras = api.messageExtras({
    flags: 8192 | 32768 | 4096,
    attachments: [
      { id: FILE1, flags: 8 | 16 | 32 },
      { id: FILE2, flags: 64 },
    ],
    embeds: [{ flags: 128 }],
    components: [{ type: 17 }],
  });
  assert.equal(extras.voice, true);
  assert.equal(extras.card, true);
  assert.equal(extras.silent, true);
  assert.equal(extras.components, 1);
  assert.equal(extras.spoilerFiles, 1);
  assert.equal(extras.animatedFiles, 1);
  assert.deepEqual(extras.scan, ['explicit', 'gore', 'self-harm']);
  assert.equal(api.messageExtrasText(extras), '1 embed · 2 files · voice message · card · silent · 1 spoiler file · flagged explicit, gore, self-harm');
  const plain = api.messageExtras({});
  assert.equal(plain.voice, false);
  assert.equal(plain.card, false);
  assert.equal(plain.silent, false);
  assert.equal(plain.components, 0);
  assert.equal(plain.spoilerFiles, 0);
  assert.equal(plain.animatedFiles, 0);
  assert.deepEqual(plain.scan, []);
  assert.equal(api.messageExtrasText(plain), '');
});

test('listMessages and getMessage return the new extras', async () => {
  const list = await api.listMessages({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: mockFetch(200, [{ id: MESSAGE, content: 'hi', flags: 32768, attachments: [{ id: FILE1, flags: 8 }] }]),
  });
  assert.equal(list.messages[0].extras.card, true);
  assert.equal(list.messages[0].extras.spoilerFiles, 1);
  assert.equal(list.messages[0].extrasText, '1 file · card · 1 spoiler file');
  const one = await api.getMessage({
    channelId: CHANNEL,
    token: TOKEN,
    messageId: MESSAGE,
    fetchImpl: mockFetch(200, { id: MESSAGE, content: 'hi', flags: 8192 }),
  });
  assert.equal(one.extras.voice, true);
  assert.equal(one.extrasText, 'voice message');
});

// --- API: attachment editing -----------------------------------------------

test('attachmentList reads files and the spoiler flag', () => {
  const files = api.attachmentList({
    attachments: [
      { id: FILE1, filename: 'pic.png', description: 'alt', flags: 8 },
      { id: FILE2, filename: 'doc.pdf' },
      { id: 'bad' },
    ],
  });
  assert.deepEqual(files, [
    { id: FILE1, filename: 'pic.png', description: 'alt', spoiler: true, flags: 8 },
    { id: FILE2, filename: 'doc.pdf', description: '', spoiler: false, flags: 0 },
  ]);
});

test('cleanEditAttachments checks ids, descriptions and the spoiler flag', () => {
  assert.equal(api.cleanEditAttachments(null), null);
  assert.equal(api.cleanEditAttachments([]), null);
  assert.deepEqual(api.cleanEditAttachments([{ id: FILE1, description: 'new alt', is_spoiler: true }]), [
    { id: FILE1, description: 'new alt', is_spoiler: true },
  ]);
  assert.deepEqual(api.cleanEditAttachments([{ id: FILE1, description: '', is_spoiler: false }]), [
    { id: FILE1, description: '', is_spoiler: false },
  ]);
  assert.throws(() => api.cleanEditAttachments('bad'), { message: 'Attachments are not valid.' });
  assert.throws(() => api.cleanEditAttachments([{ id: 'bad' }]), { message: 'Attachment ID is not valid.' });
  assert.throws(() => api.cleanEditAttachments([{ id: FILE1, description: 'x'.repeat(1025) }]), { message: 'Attachment description is over 1024 characters.' });
});

test('editBody allows attachment edits without text', () => {
  assert.deepEqual(api.editBody('', { attachments: [{ id: FILE1, description: 'alt', is_spoiler: true }] }), {
    attachments: [{ id: FILE1, description: 'alt', is_spoiler: true }],
  });
  assert.deepEqual(api.editBody('new text', { attachments: [{ id: FILE1, is_spoiler: false }] }), {
    content: 'new text',
    attachments: [{ id: FILE1, is_spoiler: false }],
  });
  assert.deepEqual(api.editBody('new text', {}), { content: 'new text' });
  assert.throws(() => api.editBody('', {}), { message: 'Add the new message text.' });
  assert.throws(() => api.editBody('x'.repeat(2001), {}), { message: 'New message text is over 2000 characters.' });
});

test('editMessage sends the attachments array', async () => {
  const seen = {};
  const result = await api.editMessage({
    channelId: CHANNEL,
    token: TOKEN,
    messageId: MESSAGE,
    content: '',
    attachments: [{ id: FILE1, description: 'new alt', is_spoiler: true }],
    fetchImpl: mockFetch(200, { id: MESSAGE }, seen),
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/channels/' + CHANNEL + '/messages/' + MESSAGE);
  assert.equal(seen.options.method, 'PATCH');
  assert.deepEqual(seen.body, { attachments: [{ id: FILE1, description: 'new alt', is_spoiler: true }] });
});

test('editWebhookMessage sends the attachments array', async () => {
  const seen = {};
  const result = await api.editWebhookMessage({
    webhookUrl: WEBHOOK_URL,
    messageId: MESSAGE,
    content: 'hook text',
    attachments: [{ id: FILE1, description: 'hook alt', is_spoiler: false }],
    fetchImpl: mockFetch(200, { id: MESSAGE }, seen),
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/webhooks/' + WEBHOOK + '/secret-token/messages/' + MESSAGE);
  assert.deepEqual(seen.body, {
    content: 'hook text',
    attachments: [{ id: FILE1, description: 'hook alt', is_spoiler: false }],
  });
});

test('getMessage and getWebhookMessage return the file list', async () => {
  const body = {
    id: MESSAGE,
    content: 'hello',
    attachments: [{ id: FILE1, filename: 'pic.png', description: 'old alt', flags: 8 }],
  };
  const one = await api.getMessage({ channelId: CHANNEL, token: TOKEN, messageId: MESSAGE, fetchImpl: mockFetch(200, body) });
  assert.deepEqual(one.files, [{ id: FILE1, filename: 'pic.png', description: 'old alt', spoiler: true, flags: 8 }]);
  const hook = await api.getWebhookMessage({ webhookUrl: WEBHOOK_URL, messageId: MESSAGE, fetchImpl: mockFetch(200, body) });
  assert.deepEqual(hook.message.files, [{ id: FILE1, filename: 'pic.png', description: 'old alt', spoiler: true, flags: 8 }]);
});

// --- API: member flags and server info -------------------------------------

test('memberFlagNames reads the four member flags', () => {
  assert.deepEqual(api.memberFlagNames(0), []);
  assert.deepEqual(api.memberFlagNames(1), ['rejoined']);
  assert.deepEqual(api.memberFlagNames(2), ['onboarding done']);
  assert.deepEqual(api.memberFlagNames(4), ['bypasses verification']);
  assert.deepEqual(api.memberFlagNames(8), ['onboarding started']);
  assert.deepEqual(api.memberFlagNames(1 | 2 | 4 | 8), ['rejoined', 'onboarding done', 'bypasses verification', 'onboarding started']);
});

test('member lookups return flags and flagNames', async () => {
  const member = { user: { id: USER, username: 'bob' }, joined_at: '2026-12-01T00:00:00.000Z', flags: 1 | 4 };
  const one = await api.guildMember({ guildId: GUILD, userId: USER, token: TOKEN, fetchImpl: mockFetch(200, member) });
  assert.equal(one.member.flags, 5);
  assert.deepEqual(one.member.flagNames, ['rejoined', 'bypasses verification']);
  const search = await api.searchGuildMembers({ guildId: GUILD, token: TOKEN, query: 'bob', fetchImpl: mockFetch(200, [member]) });
  assert.equal(search.members[0].flags, 5);
  assert.deepEqual(search.members[0].flagNames, ['rejoined', 'bypasses verification']);
  const list = await api.listGuildMembers({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(200, [member]) });
  assert.equal(list.members[0].flags, 5);
  assert.deepEqual(list.members[0].flagNames, ['rejoined', 'bypasses verification']);
});

test('getGuild reads the extra server fields', async () => {
  const result = await api.getGuild({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: mockFetch(200, {
      id: GUILD,
      name: 'Home',
      preferred_locale: 'en-US',
      mfa_level: 1,
      nsfw_level: 3,
      system_channel_flags: 2,
      max_members: 500000,
      max_presences: 25000,
      max_video_channel_users: 25,
      max_stage_video_channel_users: 50,
    }),
  });
  assert.equal(result.ok, true);
  assert.equal(result.guild.preferredLocale, 'en-US');
  assert.equal(result.guild.mfaLevel, 1);
  assert.equal(result.guild.nsfwLevel, 3);
  assert.equal(result.guild.systemChannelFlags, 2);
  assert.equal(result.guild.maxMembers, 500000);
  assert.equal(result.guild.maxPresences, 25000);
  assert.equal(result.guild.maxVideoChannelUsers, 25);
  assert.equal(result.guild.maxStageVideoChannelUsers, 50);
  const empty = await api.getGuild({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(200, { id: GUILD, name: 'Home' }) });
  assert.equal(empty.guild.preferredLocale, '');
  assert.equal(empty.guild.maxMembers, 0);
});

// --- UI wiring -------------------------------------------------------------

test('the shell ships the card fold and the edit files block', () => {
  for (const pin of [
    'id="cardBox"',
    'id="cardOn"',
    'id="cardAccent"',
    'id="cardImage"',
    'id="cardSpoiler"',
    'id="cardPreview"',
    'id="cardPreviewText"',
    'id="cardPreviewImage"',
    'id="cardPreviewMeta"',
    'data-act="clearCard"',
    'id="editFiles"',
    'id="editFilesList"',
    'id="editFilesHint"',
    '.card-preview',
    '.card-preview[data-spoiler="true"]',
    '.edit-file-row [data-edit-file="description"]',
    '.embed-fields[hidden] { display: none; }',
    'send as a card',
    'spoiler card',
    'clear card',
  ]) {
    assert.ok(shell.includes(pin), pin + ' is in the shell');
  }
});

test('the panel wires the card, attachment editing, member flags and server info', () => {
  for (const fn of ['paintCard', 'clearCard', 'paintEditFiles', 'readEditFiles']) {
    assert.ok(ui.includes('function ' + fn + '('), fn + ' is in ui.js');
  }
  for (const pin of [
    "card: field('cardOn') ? field('cardOn').checked : config.card === true,",
    "cardAccent: field('cardAccent') ? field('cardAccent').value : config.cardAccent,",
    "cardSpoiler: field('cardSpoiler') ? field('cardSpoiler').checked : config.cardSpoiler === true,",
    "cardImage: field('cardImage') ? field('cardImage').value : config.cardImage,",
    "if (field('cardOn')) field('cardOn').checked = config.card === true;",
    "if (refs.cardBox) refs.cardBox.open = Boolean(config.card || config.cardAccent || config.cardImage || config.cardSpoiler);",
    "const cardCheck = C.cardFromConfig ? C.cardFromConfig(frozen, { files: attachmentFiles.map((file) => (file && file.name ? file.name : '')) }) : { active: false, valid: true, card: null, error: '', accent: '', spoiler: false, image: '' };",
    "if (cardCheck.active && !cardCheck.valid) {",
    "card: cardCheck.card,",
    "const runCard = runMeta && runMeta.card ? runMeta.card : null;",
    "card: runCard,",
    "const cardKey = cardCheck.active ? (cardCheck.valid ? 'card:' + (cardCheck.accent || '') + ':' + (cardCheck.spoiler ? '1' : '0') + ':' + (cardCheck.image || '') : 'cardbad:' + cardCheck.error) : '';",
    "card: cardCheck.card,",
    "cardError: cardCheck.active && !cardCheck.valid ? cardCheck.error : '',",
    "card: Boolean(meta.card),",
    "cardSpoiler: Boolean(meta.card && meta.card.spoiler),",
    "+ (receipt.card ? ' · card' : '')",
    "const clearCardButton = shell.querySelector('[data-act=\"clearCard\"]');",
    "editAttachments = loadedFiles.map((file) => ({ id: file.id, filename: file.filename, description: file.description, spoiler: file.spoiler === true }));",
    "editLoadedId = idRaw;",
    "const files = editAttachments.length && editLoadedId === idRaw ? readEditFiles() : [];",
    "attachments: files.length ? files : undefined,",
    "const editedText = text.trim() ? text : files.length + (files.length === 1 ? ' file' : ' files');",
    "if (editLoadedId && input.value.trim() !== editLoadedId) {",
    "small.textContent = joinedText + (row.flagNames && row.flagNames.length ? ' · ' + row.flagNames.join(' · ') : '');",
    "if (info.preferredLocale) extra.push('locale ' + info.preferredLocale);",
    "if (info.mfaLevel) extra.push('mfa ' + (info.mfaLevel === 1 ? 'elevated' : 'level ' + info.mfaLevel));",
    "if (info.maxMembers) extra.push('max ' + info.maxMembers + ' members');",
    "if (info.systemChannelFlags) extra.push('system flags ' + info.systemChannelFlags);",
  ]) {
    assert.ok(ui.includes(pin), pin + ' is in ui.js');
  }
  assert.ok(boot.includes('card: api.card || null,'), 'boot passes the card to the send path');
});

// --- Version, docs and built bundle ----------------------------------------

test('the version, changelog, readme and verify docs match 1.84.0', () => {
  assert.equal(pkg.version, '1.84.0');
  assert.match(built, /@version\s+1\.84\.0/);
  assert.ok(ui.includes("const VERSION = '1.84.0';"));
  assert.match(meta, /@version\s+1\.84\.0/);
  assert.ok(changelog.includes('## 1.84.0'));
  assert.ok(readme.includes('1.84.0'));
  assert.ok(verify.includes('## 96.'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND142.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.84.0.md')));
  assert.equal(pkg.scripts['test:round142'], 'node tools/round142-check.js');
});

test('the built bundle carries card messages, message flags, attachment editing and server info', () => {
  for (const pin of [
    'cleanCard',
    'cardComponents',
    'cleanEditAttachments',
    'attachmentList',
    'memberFlagNames',
    'id="cardBox"',
    'id="cardOn"',
    'id="editFiles"',
    'data-act="clearCard"',
    'function paintCard(',
    'function paintEditFiles(',
    'Cards cannot use an embed.',
    "Card: ' + (cardSpoiler ? 'spoiler' : 'yes')",
    'flagged ',
    'voice message',
    'spoiler file',
    'preferredLocale',
    'maxStageVideoChannelUsers',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
