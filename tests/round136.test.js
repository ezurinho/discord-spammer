'use strict';

// Round 136: emoji manager, sticker manager, guild templates and user tools.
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
const EMOJI = '911111111111111111';
const STICKER = '922222222222222222';
const PACK = '933333333333333333';
const CODE = 'abc123';
const TOKEN = 'test-token.payload.signature';
const BASE = 'https://discord.com/api/v9';

function mockFetch(status, body, seen) {
  return async (url, options) => {
    if (seen) {
      seen.url = url;
      seen.options = options;
      seen.body = options && options.body && typeof options.body === 'string' ? JSON.parse(options.body) : options && options.body;
    }
    return { status, headers: {}, json: async () => body };
  };
}

// --- API: emoji manager ---------------------------------------------------

test('emoji URLs build the routes and check IDs', () => {
  assert.equal(api.guildEmojiUrl(GUILD), BASE + '/guilds/' + GUILD + '/emojis');
  assert.equal(api.guildEmojiUrl(GUILD, EMOJI), BASE + '/guilds/' + GUILD + '/emojis/' + EMOJI);
  assert.equal(api.guildEmojiUrl(GUILD, undefined, 'https://ptb.discord.com'), 'https://ptb.discord.com/api/v9/guilds/' + GUILD + '/emojis');
  assert.throws(() => api.guildEmojiUrl('abc'), { message: 'Guild ID is not valid.' });
  assert.throws(() => api.guildEmojiUrl(GUILD, 'abc'), { message: 'Emoji ID is not valid.' });
  assert.equal(api.EMOJI_NAME_MIN, 2);
  assert.equal(api.EMOJI_NAME_MAX, 32);
  assert.equal(api.EMOJI_MAX_BYTES, 256 * 1024);
});

test('emojiFromJson reads markup, roles and user', () => {
  const emoji = api.emojiFromJson({
    id: EMOJI,
    name: 'party_blob',
    animated: true,
    managed: false,
    available: true,
    require_colons: true,
    roles: [ROLE, 'bad'],
    user: { id: USER, username: 'ezur' },
  });
  assert.equal(emoji.id, EMOJI);
  assert.equal(emoji.name, 'party_blob');
  assert.equal(emoji.animated, true);
  assert.equal(emoji.managed, false);
  assert.equal(emoji.available, true);
  assert.deepEqual(emoji.roles, [ROLE]);
  assert.equal(emoji.userId, USER);
  assert.equal(emoji.userName, 'ezur');
  assert.equal(emoji.markup, '<a:party_blob:' + EMOJI + '>');
  const plain = api.emojiFromJson({ id: EMOJI, name: 'wave', available: false });
  assert.equal(plain.markup, '<:wave:' + EMOJI + '>');
  assert.equal(plain.available, false);
});

test('emoji name, roles and image guards', () => {
  assert.equal(api.emojiName('party_blob'), 'party_blob');
  assert.throws(() => api.emojiName(''), { message: 'Add an emoji name.' });
  assert.throws(() => api.emojiName('a'), { message: 'Emoji name must be 2 to 32 letters, numbers or underscores.' });
  assert.throws(() => api.emojiName('bad name'), { message: 'Emoji name must be 2 to 32 letters, numbers or underscores.' });
  assert.deepEqual(api.emojiRoles('123456789012345678, 223456789012345678'), ['123456789012345678', '223456789012345678']);
  assert.deepEqual(api.emojiRoles('123456789012345678 123456789012345678'), ['123456789012345678']);
  assert.equal(api.emojiRoles(''), undefined);
  assert.throws(() => api.emojiRoles('abc'), { message: 'Role IDs must be 15 to 22 digits.' });
  assert.equal(api.emojiImage('data:image/png;base64,AAAA'), 'data:image/png;base64,AAAA');
  assert.throws(() => api.emojiImage(''), { message: 'Pick an emoji image first.' });
  assert.throws(() => api.emojiImage('https://example.com/a.png'), { message: 'Emoji image must be a PNG, JPG, GIF or WebP data URI.' });
  assert.throws(() => api.emojiImage('data:image/png;base64,' + 'A'.repeat(400000)), { message: 'Emoji image must be 256 KB or less.' });
});

test('listGuildEmojis and getGuildEmoji read the routes', async () => {
  const seen = {};
  const listed = await api.listGuildEmojis({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: mockFetch(200, [
      { id: EMOJI, name: 'party_blob', animated: true },
      { id: '923333333333333333', name: 'wave' },
      { id: 'bad' },
    ], seen),
  });
  assert.equal(listed.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/emojis');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(listed.count, 2);
  assert.equal(listed.emojis[0].markup, '<a:party_blob:' + EMOJI + '>');
  const got = {};
  const one = await api.getGuildEmoji({ guildId: GUILD, emojiId: EMOJI, token: TOKEN, fetchImpl: mockFetch(200, { id: EMOJI, name: 'wave' }, got) });
  assert.equal(one.ok, true);
  assert.equal(got.url, BASE + '/guilds/' + GUILD + '/emojis/' + EMOJI);
  assert.equal(one.emoji.name, 'wave');
  assert.equal((await api.listGuildEmojis({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to read server emojis.');
  assert.equal((await api.getGuildEmoji({ guildId: GUILD, emojiId: EMOJI, token: TOKEN, fetchImpl: mockFetch(404, {}) })).error, 'Emoji not found.');
});

test('createGuildEmoji sends name, image, roles and reason', async () => {
  const seen = {};
  const created = await api.createGuildEmoji({
    guildId: GUILD,
    name: 'party_blob',
    image: 'data:image/png;base64,AAAA',
    roles: ROLE,
    reason: 'add',
    token: TOKEN,
    fetchImpl: mockFetch(200, { id: EMOJI, name: 'party_blob', roles: [ROLE] }, seen),
  });
  assert.equal(created.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/emojis');
  assert.equal(seen.options.method, 'POST');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'add');
  assert.deepEqual(seen.body, { name: 'party_blob', image: 'data:image/png;base64,AAAA', roles: [ROLE] });
  assert.equal(created.emoji.id, EMOJI);
  const plain = {};
  await api.createGuildEmoji({ guildId: GUILD, name: 'wave', image: 'data:image/png;base64,AAAA', token: TOKEN, fetchImpl: mockFetch(200, { id: EMOJI, name: 'wave' }, plain) });
  assert.deepEqual(plain.body, { name: 'wave', image: 'data:image/png;base64,AAAA' });
  assert.equal((await api.createGuildEmoji({ guildId: GUILD, name: 'wave', image: 'data:image/png;base64,AAAA', token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to create emojis.');
  assert.equal((await api.createGuildEmoji({ guildId: GUILD, name: 'wave', token: TOKEN })).error, 'Pick an emoji image first.');
});

test('modifyGuildEmoji and deleteGuildEmoji send the right body', async () => {
  const seen = {};
  const saved = await api.modifyGuildEmoji({
    guildId: GUILD,
    emojiId: EMOJI,
    name: 'new_name',
    roles: '',
    reason: 'edit',
    token: TOKEN,
    fetchImpl: mockFetch(200, { id: EMOJI, name: 'new_name', roles: [] }, seen),
  });
  assert.equal(saved.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/emojis/' + EMOJI);
  assert.equal(seen.options.method, 'PATCH');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'edit');
  assert.deepEqual(seen.body, { name: 'new_name', roles: [] });
  assert.equal(saved.emoji.name, 'new_name');
  assert.equal((await api.modifyGuildEmoji({ guildId: GUILD, emojiId: EMOJI, token: TOKEN })).error, 'Add a name or roles first.');
  assert.equal((await api.modifyGuildEmoji({ guildId: GUILD, emojiId: EMOJI, name: 'ok', token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to edit that emoji.');
  const delSeen = {};
  const del = await api.deleteGuildEmoji({ guildId: GUILD, emojiId: EMOJI, reason: 'bye', token: TOKEN, fetchImpl: mockFetch(204, null, delSeen) });
  assert.equal(del.ok, true);
  assert.equal(delSeen.options.method, 'DELETE');
  assert.equal(delSeen.options.headers['X-Audit-Log-Reason'], 'bye');
  assert.equal(del.emojiId, EMOJI);
  assert.equal((await api.deleteGuildEmoji({ guildId: GUILD, emojiId: EMOJI, token: TOKEN, fetchImpl: mockFetch(404, {}) })).error, 'Emoji not found.');
});

// --- API: sticker manager -------------------------------------------------

test('sticker URLs and constants', () => {
  assert.equal(api.guildStickerUrl(GUILD), BASE + '/guilds/' + GUILD + '/stickers');
  assert.equal(api.guildStickerUrl(GUILD, STICKER), BASE + '/guilds/' + GUILD + '/stickers/' + STICKER);
  assert.equal(api.stickerUrl(STICKER), BASE + '/stickers/' + STICKER);
  assert.equal(api.stickerPacksUrl(), BASE + '/sticker-packs');
  assert.equal(api.stickerPackUrl(PACK), BASE + '/sticker-packs/' + PACK);
  assert.throws(() => api.guildStickerUrl('abc'), { message: 'Guild ID is not valid.' });
  assert.throws(() => api.guildStickerUrl(GUILD, 'abc'), { message: 'Sticker ID is not valid.' });
  assert.throws(() => api.stickerUrl('abc'), { message: 'Sticker ID is not valid.' });
  assert.throws(() => api.stickerPackUrl('abc'), { message: 'Pack ID is not valid.' });
  assert.equal(api.STICKER_NAME_MIN, 2);
  assert.equal(api.STICKER_NAME_MAX, 30);
  assert.equal(api.STICKER_DESCRIPTION_MAX, 100);
  assert.equal(api.STICKER_TAGS_MAX, 200);
  assert.equal(api.STICKER_MAX_BYTES, 512 * 1024);
  assert.equal(api.STICKER_FORMAT_NAMES[3], 'lottie');
  assert.equal(api.STICKER_TYPE_NAMES[2], 'guild');
});

test('stickerFromJson and stickerPackFromJson read the fields', () => {
  const sticker = api.stickerFromJson({
    id: STICKER,
    pack_id: PACK,
    name: 'Wave',
    description: 'A waving hand',
    tags: 'wave hello',
    type: 2,
    format_type: 4,
    available: true,
    guild_id: GUILD,
    user: { id: USER, username: 'ezur' },
  });
  assert.equal(sticker.id, STICKER);
  assert.equal(sticker.packId, PACK);
  assert.equal(sticker.name, 'Wave');
  assert.equal(sticker.description, 'A waving hand');
  assert.equal(sticker.tags, 'wave hello');
  assert.equal(sticker.typeName, 'guild');
  assert.equal(sticker.formatName, 'gif');
  assert.equal(sticker.available, true);
  assert.equal(sticker.guildId, GUILD);
  assert.equal(sticker.userId, USER);
  assert.equal(sticker.userName, 'ezur');
  const pack = api.stickerPackFromJson({
    id: PACK,
    name: 'Pack',
    description: 'A pack',
    sku_id: '1',
    cover_sticker_id: STICKER,
    stickers: [{ id: STICKER, name: 'Wave', format_type: 1, type: 1 }, { id: 'bad' }],
  });
  assert.equal(pack.id, PACK);
  assert.equal(pack.name, 'Pack');
  assert.equal(pack.coverStickerId, STICKER);
  assert.equal(pack.count, 1);
  assert.equal(pack.stickers[0].formatName, 'png');
});

test('sticker name, description, tags and file guards', () => {
  assert.equal(api.stickerName('Wave'), 'Wave');
  assert.throws(() => api.stickerName('W'), { message: 'Sticker name must be 2 to 30 characters.' });
  assert.throws(() => api.stickerName('x'.repeat(31)), { message: 'Sticker name must be 2 to 30 characters.' });
  assert.equal(api.stickerDescription(''), '');
  assert.equal(api.stickerDescription('A waving hand'), 'A waving hand');
  assert.throws(() => api.stickerDescription('A'), { message: 'Sticker description must be empty or 2 to 100 characters.' });
  assert.throws(() => api.stickerDescription('x'.repeat(101)), { message: 'Sticker description must be empty or 2 to 100 characters.' });
  assert.equal(api.stickerTags('wave hello'), 'wave hello');
  assert.throws(() => api.stickerTags(''), { message: 'Add sticker tags first.' });
  assert.throws(() => api.stickerTags('x'.repeat(201)), { message: 'Sticker tags must be 200 characters or less.' });
  assert.equal(api.stickerFileCheck(null), 'Pick a sticker file first.');
  assert.equal(api.stickerFileCheck({ type: 'text/plain', name: 'a.txt' }), 'Sticker file must be PNG, APNG, GIF or Lottie JSON.');
  assert.equal(api.stickerFileCheck({ type: 'image/png', name: 'a.png', size: 600000 }), 'Sticker file must be 512 KB or less.');
  assert.equal(api.stickerFileCheck({ type: 'image/png', name: 'a.png', size: 100 }), '');
  assert.equal(api.stickerFileCheck({ type: 'application/json', name: 'a.json', size: 100 }), '');
});

test('listGuildStickers, getGuildSticker, getSticker and packs', async () => {
  const seen = {};
  const listed = await api.listGuildStickers({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(200, [{ id: STICKER, name: 'Wave', format_type: 1, type: 2 }, { id: 'bad' }], seen) });
  assert.equal(listed.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/stickers');
  assert.equal(listed.count, 1);
  assert.equal(listed.stickers[0].name, 'Wave');
  const got = {};
  const one = await api.getGuildSticker({ guildId: GUILD, stickerId: STICKER, token: TOKEN, fetchImpl: mockFetch(200, { id: STICKER, name: 'Wave' }, got) });
  assert.equal(one.ok, true);
  assert.equal(got.url, BASE + '/guilds/' + GUILD + '/stickers/' + STICKER);
  const global = {};
  const byId = await api.getSticker({ stickerId: STICKER, token: TOKEN, fetchImpl: mockFetch(200, { id: STICKER, name: 'Wave' }, global) });
  assert.equal(byId.ok, true);
  assert.equal(global.url, BASE + '/stickers/' + STICKER);
  const packsSeen = {};
  const packs = await api.listStickerPacks({ token: TOKEN, fetchImpl: mockFetch(200, { sticker_packs: [{ id: PACK, name: 'Pack', stickers: [{ id: STICKER, name: 'Wave' }] }] }, packsSeen) });
  assert.equal(packs.ok, true);
  assert.equal(packsSeen.url, BASE + '/sticker-packs');
  assert.equal(packs.count, 1);
  assert.equal(packs.packs[0].name, 'Pack');
  const packSeen = {};
  const pack = await api.getStickerPack({ packId: PACK, token: TOKEN, fetchImpl: mockFetch(200, { id: PACK, name: 'Pack', stickers: [] }, packSeen) });
  assert.equal(pack.ok, true);
  assert.equal(packSeen.url, BASE + '/sticker-packs/' + PACK);
  assert.equal(pack.pack.id, PACK);
  assert.equal((await api.listGuildStickers({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to read server stickers.');
  assert.equal((await api.getGuildSticker({ guildId: GUILD, stickerId: STICKER, token: TOKEN, fetchImpl: mockFetch(404, {}) })).error, 'Sticker not found.');
  assert.equal((await api.getSticker({ stickerId: STICKER, token: TOKEN, fetchImpl: mockFetch(404, {}) })).error, 'Sticker not found.');
  assert.equal((await api.listStickerPacks({ token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to read sticker packs.');
  assert.equal((await api.getStickerPack({ packId: PACK, token: TOKEN, fetchImpl: mockFetch(404, {}) })).error, 'Sticker pack not found.');
});

test('createGuildSticker sends multipart with name, description, tags and file', async () => {
  const seen = {};
  const file = new Blob([Buffer.from('png')], { type: 'image/png' });
  const created = await api.createGuildSticker({
    guildId: GUILD,
    name: 'Wave',
    description: 'A waving hand',
    tags: 'wave hello',
    file,
    fileName: 'wave.png',
    fileBytes: 3,
    reason: 'add',
    token: TOKEN,
    fetchImpl: mockFetch(200, { id: STICKER, name: 'Wave', format_type: 1, type: 2 }, seen),
  });
  assert.equal(created.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/stickers');
  assert.equal(seen.options.method, 'POST');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'add');
  assert.equal(seen.options.headers['Content-Type'], undefined);
  assert.equal(seen.body.get('name'), 'Wave');
  assert.equal(seen.body.get('description'), 'A waving hand');
  assert.equal(seen.body.get('tags'), 'wave hello');
  assert.equal(seen.body.get('file').name, 'wave.png');
  assert.equal(created.sticker.id, STICKER);
  const plain = {};
  await api.createGuildSticker({ guildId: GUILD, name: 'Wave', tags: 'wave', file, fileName: 'wave.png', fileBytes: 3, token: TOKEN, fetchImpl: mockFetch(200, { id: STICKER, name: 'Wave' }, plain) });
  assert.equal(plain.body.get('description'), null);
  assert.equal((await api.createGuildSticker({ guildId: GUILD, name: 'Wave', tags: 'wave', token: TOKEN })).error, 'Pick a sticker file first.');
  assert.equal((await api.createGuildSticker({ guildId: GUILD, name: 'W', tags: 'wave', file, fileName: 'wave.png', fileBytes: 3, token: TOKEN })).error, 'Sticker name must be 2 to 30 characters.');
  assert.equal((await api.createGuildSticker({ guildId: GUILD, name: 'Wave', tags: '', file, fileName: 'wave.png', fileBytes: 3, token: TOKEN })).error, 'Add sticker tags first.');
  assert.equal((await api.createGuildSticker({ guildId: GUILD, name: 'Wave', tags: 'wave', file, fileName: 'wave.png', fileBytes: 3, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to create stickers.');
});

test('modifyGuildSticker and deleteGuildSticker send the right body', async () => {
  const seen = {};
  const saved = await api.modifyGuildSticker({
    guildId: GUILD,
    stickerId: STICKER,
    name: 'New name',
    description: '',
    tags: 'new tags',
    reason: 'edit',
    token: TOKEN,
    fetchImpl: mockFetch(200, { id: STICKER, name: 'New name', description: '', tags: 'new tags' }, seen),
  });
  assert.equal(saved.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/stickers/' + STICKER);
  assert.equal(seen.options.method, 'PATCH');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'edit');
  assert.deepEqual(seen.body, { name: 'New name', description: null, tags: 'new tags' });
  assert.equal(saved.sticker.name, 'New name');
  assert.equal((await api.modifyGuildSticker({ guildId: GUILD, stickerId: STICKER, token: TOKEN })).error, 'Add a name, description or tags first.');
  assert.equal((await api.modifyGuildSticker({ guildId: GUILD, stickerId: STICKER, name: 'Ok', token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to edit that sticker.');
  const delSeen = {};
  const del = await api.deleteGuildSticker({ guildId: GUILD, stickerId: STICKER, reason: 'bye', token: TOKEN, fetchImpl: mockFetch(204, null, delSeen) });
  assert.equal(del.ok, true);
  assert.equal(delSeen.options.method, 'DELETE');
  assert.equal(delSeen.options.headers['X-Audit-Log-Reason'], 'bye');
  assert.equal(del.stickerId, STICKER);
  assert.equal((await api.deleteGuildSticker({ guildId: GUILD, stickerId: STICKER, token: TOKEN, fetchImpl: mockFetch(404, {}) })).error, 'Sticker not found.');
});

// --- API: guild templates -------------------------------------------------

test('template URLs, code and constants', () => {
  assert.equal(api.guildTemplatesUrl(GUILD), BASE + '/guilds/' + GUILD + '/templates');
  assert.equal(api.guildTemplateUrl(GUILD, CODE), BASE + '/guilds/' + GUILD + '/templates/' + CODE);
  assert.equal(api.templateByCodeUrl(CODE), BASE + '/guilds/templates/' + CODE);
  assert.equal(api.templateCode('abc123'), 'abc123');
  assert.throws(() => api.templateCode(''), { message: 'Add a template code.' });
  assert.throws(() => api.templateCode('bad code!'), { message: 'Template code is not valid.' });
  assert.equal(api.TEMPLATE_NAME_MIN, 1);
  assert.equal(api.TEMPLATE_NAME_MAX, 100);
  assert.equal(api.TEMPLATE_DESCRIPTION_MAX, 120);
});

test('templateFromJson reads code, link, creator and source', () => {
  const template = api.templateFromJson({
    code: CODE,
    name: 'My server',
    description: 'A nice place',
    usage_count: 12,
    creator_id: USER,
    creator: { username: 'ezur' },
    created_at: '2026-12-20T10:00:00.000Z',
    updated_at: '2026-12-21T10:00:00.000Z',
    source_guild_id: GUILD,
    serialized_source_guild: { name: 'Test server' },
    is_dirty: true,
  });
  assert.equal(template.code, CODE);
  assert.equal(template.name, 'My server');
  assert.equal(template.description, 'A nice place');
  assert.equal(template.usageCount, 12);
  assert.equal(template.creatorId, USER);
  assert.equal(template.creatorName, 'ezur');
  assert.equal(template.sourceGuildId, GUILD);
  assert.equal(template.sourceGuildName, 'Test server');
  assert.equal(template.dirty, true);
  assert.equal(template.link, 'https://discord.new/' + CODE);
});

test('template name and description guards', () => {
  assert.equal(api.templateName('My server'), 'My server');
  assert.throws(() => api.templateName(''), { message: 'Template name must be 1 to 100 characters.' });
  assert.throws(() => api.templateName('x'.repeat(101)), { message: 'Template name must be 1 to 100 characters.' });
  assert.equal(api.templateDescription(''), '');
  assert.throws(() => api.templateDescription('x'.repeat(121)), { message: 'Template description must be 120 characters or less.' });
});

test('listGuildTemplates, getGuildTemplate, create, sync, modify and delete', async () => {
  const seen = {};
  const listed = await api.listGuildTemplates({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(200, [{ code: CODE, name: 'My server', usage_count: 2 }, { code: '' }], seen) });
  assert.equal(listed.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/templates');
  assert.equal(listed.count, 1);
  assert.equal(listed.templates[0].code, CODE);
  const gotSeen = {};
  const got = await api.getGuildTemplate({ code: CODE, token: TOKEN, fetchImpl: mockFetch(200, { code: CODE, name: 'My server' }, gotSeen) });
  assert.equal(got.ok, true);
  assert.equal(gotSeen.url, BASE + '/guilds/templates/' + CODE);
  assert.equal(got.template.code, CODE);
  const createdSeen = {};
  const created = await api.createGuildTemplate({ guildId: GUILD, name: 'My server', description: 'A nice place', token: TOKEN, fetchImpl: mockFetch(200, { code: CODE, name: 'My server', description: 'A nice place' }, createdSeen) });
  assert.equal(created.ok, true);
  assert.equal(createdSeen.options.method, 'POST');
  assert.deepEqual(createdSeen.body, { name: 'My server', description: 'A nice place' });
  assert.equal(created.template.code, CODE);
  const syncSeen = {};
  const synced = await api.syncGuildTemplate({ guildId: GUILD, code: CODE, token: TOKEN, fetchImpl: mockFetch(200, { code: CODE, name: 'My server', is_dirty: false }, syncSeen) });
  assert.equal(synced.ok, true);
  assert.equal(syncSeen.options.method, 'PUT');
  assert.equal(syncSeen.url, BASE + '/guilds/' + GUILD + '/templates/' + CODE);
  assert.equal(synced.template.dirty, false);
  const savedSeen = {};
  const saved = await api.modifyGuildTemplate({ guildId: GUILD, code: CODE, name: 'New name', description: '', token: TOKEN, fetchImpl: mockFetch(200, { code: CODE, name: 'New name', description: '' }, savedSeen) });
  assert.equal(saved.ok, true);
  assert.equal(savedSeen.options.method, 'PATCH');
  assert.deepEqual(savedSeen.body, { name: 'New name', description: null });
  assert.equal(saved.template.name, 'New name');
  assert.equal((await api.modifyGuildTemplate({ guildId: GUILD, code: CODE, token: TOKEN })).error, 'Add a name or description first.');
  const delSeen = {};
  const del = await api.deleteGuildTemplate({ guildId: GUILD, code: CODE, token: TOKEN, fetchImpl: mockFetch(204, null, delSeen) });
  assert.equal(del.ok, true);
  assert.equal(delSeen.options.method, 'DELETE');
  assert.equal(del.code, CODE);
  assert.equal((await api.listGuildTemplates({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to read server templates.');
  assert.equal((await api.getGuildTemplate({ code: CODE, token: TOKEN, fetchImpl: mockFetch(404, {}) })).error, 'Template not found.');
  assert.equal((await api.createGuildTemplate({ guildId: GUILD, name: 'My server', token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to create templates.');
  assert.equal((await api.syncGuildTemplate({ guildId: GUILD, code: CODE, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to sync that template.');
  assert.equal((await api.modifyGuildTemplate({ guildId: GUILD, code: CODE, name: 'Ok', token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to edit that template.');
  assert.equal((await api.deleteGuildTemplate({ guildId: GUILD, code: CODE, token: TOKEN, fetchImpl: mockFetch(404, {}) })).error, 'Template not found.');
});

// --- API: user tools ------------------------------------------------------

test('user URLs and constants', () => {
  assert.equal(api.currentUserGuildsUrl(), BASE + '/users/@me/guilds?with_counts=true');
  assert.equal(api.leaveGuildUrl(GUILD), BASE + '/users/@me/guilds/' + GUILD);
  assert.equal(api.createDmUrl(), BASE + '/users/@me/channels');
  assert.equal(api.typingUrl(CHANNEL), BASE + '/channels/' + CHANNEL + '/typing');
  assert.equal(api.userByIdUrl(USER), BASE + '/users/' + USER);
  assert.equal(api.currentUserGuildMemberUrl(GUILD), BASE + '/users/@me/guilds/' + GUILD + '/member');
  assert.equal(api.currentMemberUrl(GUILD), BASE + '/guilds/' + GUILD + '/members/@me');
  assert.throws(() => api.leaveGuildUrl('abc'), { message: 'Guild ID is not valid.' });
  assert.throws(() => api.typingUrl('abc'), { message: 'Channel ID is not valid.' });
  assert.throws(() => api.userByIdUrl('abc'), { message: 'User ID is not valid.' });
  assert.equal(api.MEMBER_NICK_MAX, 32);
  assert.equal(api.MEMBER_BIO_MAX, 190);
  assert.equal(api.IMAGE_DATA_MAX_BYTES, 10 * 1024 * 1024);
});

test('myGuildFromJson, userFromJson and myMemberFromJson read the fields', () => {
  const guild = api.myGuildFromJson({
    id: GUILD,
    name: 'Test server',
    owner: true,
    permissions: '36953089',
    features: ['COMMUNITY', ''],
    approximate_member_count: 120,
    approximate_presence_count: 30,
  });
  assert.equal(guild.id, GUILD);
  assert.equal(guild.name, 'Test server');
  assert.equal(guild.owner, true);
  assert.deepEqual(guild.features, ['COMMUNITY']);
  assert.equal(guild.memberCount, 120);
  assert.equal(guild.presenceCount, 30);
  const user = api.userFromJson({
    id: USER,
    username: 'ezur',
    global_name: 'Ezur',
    discriminator: '0',
    bot: false,
    avatar: 'abc',
    banner: 'def',
    accent_color: 123,
    public_flags: 64,
  });
  assert.equal(user.id, USER);
  assert.equal(user.username, 'ezur');
  assert.equal(user.globalName, 'Ezur');
  assert.equal(user.bot, false);
  assert.equal(user.avatar, 'abc');
  assert.equal(user.banner, 'def');
  assert.equal(user.accentColor, 123);
  assert.equal(user.flags, 64);
  assert.match(user.createdAt, /^\d{4}-\d{2}-\d{2}T/);
  const member = api.myMemberFromJson({
    user: { id: USER, username: 'ezur' },
    nick: 'Bobby',
    roles: [ROLE, 'bad'],
    joined_at: '2026-12-20T10:00:00.000Z',
    avatar: 'a',
    banner: 'b',
    bio: 'Hello',
  });
  assert.equal(member.userId, USER);
  assert.equal(member.username, 'ezur');
  assert.equal(member.nick, 'Bobby');
  assert.deepEqual(member.roles, [ROLE]);
  assert.equal(member.bio, 'Hello');
  assert.equal(member.avatar, 'a');
  assert.equal(member.banner, 'b');
});

test('imageDataCheck guards the member images', () => {
  assert.equal(api.imageDataCheck('data:image/png;base64,AAAA', 'Avatar'), '');
  assert.equal(api.imageDataCheck('', 'Avatar'), '');
  assert.equal(api.imageDataCheck('https://example.com/a.png', 'Avatar'), 'Avatar must be a PNG, JPG, GIF or WebP data URI.');
  assert.equal(api.imageDataCheck('data:image/png;base64,' + 'A'.repeat(14000000), 'Banner'), 'Banner must be 10 MB or less.');
});

test('listMyGuilds, leaveGuild, createDm, sendTyping and getUser', async () => {
  const seen = {};
  const listed = await api.listMyGuilds({ token: TOKEN, fetchImpl: mockFetch(200, [{ id: GUILD, name: 'Test server', owner: true }, { id: 'bad' }], seen) });
  assert.equal(listed.ok, true);
  assert.equal(seen.url, BASE + '/users/@me/guilds?with_counts=true');
  assert.equal(listed.count, 1);
  assert.equal(listed.guilds[0].name, 'Test server');
  const leaveSeen = {};
  const left = await api.leaveGuild({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(204, null, leaveSeen) });
  assert.equal(left.ok, true);
  assert.equal(leaveSeen.url, BASE + '/users/@me/guilds/' + GUILD);
  assert.equal(leaveSeen.options.method, 'DELETE');
  assert.equal(left.guildId, GUILD);
  const dmSeen = {};
  const dm = await api.createDm({ recipientId: USER, token: TOKEN, fetchImpl: mockFetch(200, { id: CHANNEL, type: 1, recipients: [{ id: USER, username: 'ezur', global_name: 'Ezur' }] }, dmSeen) });
  assert.equal(dm.ok, true);
  assert.equal(dmSeen.url, BASE + '/users/@me/channels');
  assert.equal(dmSeen.options.method, 'POST');
  assert.deepEqual(dmSeen.body, { recipient_id: USER });
  assert.equal(dm.channelId, CHANNEL);
  assert.equal(dm.recipients[0].username, 'ezur');
  assert.equal((await api.createDm({ recipientId: 'abc', token: TOKEN })).error, 'User ID is not valid.');
  const typingSeen = {};
  const typed = await api.sendTyping({ channelId: CHANNEL, token: TOKEN, fetchImpl: mockFetch(204, null, typingSeen) });
  assert.equal(typed.ok, true);
  assert.equal(typingSeen.url, BASE + '/channels/' + CHANNEL + '/typing');
  assert.equal(typingSeen.options.method, 'POST');
  assert.equal(typed.channelId, CHANNEL);
  const userSeen = {};
  const user = await api.getUser({ userId: USER, token: TOKEN, fetchImpl: mockFetch(200, { id: USER, username: 'ezur' }, userSeen) });
  assert.equal(user.ok, true);
  assert.equal(userSeen.url, BASE + '/users/' + USER);
  assert.equal(user.user.username, 'ezur');
  assert.equal((await api.listMyGuilds({ token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to read your servers.');
  assert.equal((await api.leaveGuild({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to leave that server.');
  assert.equal((await api.createDm({ recipientId: USER, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to open a DM with that user.');
  assert.equal((await api.sendTyping({ channelId: CHANNEL, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to type in that channel.');
  assert.equal((await api.getUser({ userId: USER, token: TOKEN, fetchImpl: mockFetch(404, {}) })).error, 'User not found.');
});

test('getMyMember and modifyMyMember send the right body', async () => {
  const seen = {};
  const got = await api.getMyMember({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(200, { user: { id: USER, username: 'ezur' }, nick: 'Bobby', roles: [ROLE], bio: 'Hello' }, seen) });
  assert.equal(got.ok, true);
  assert.equal(seen.url, BASE + '/users/@me/guilds/' + GUILD + '/member');
  assert.equal(got.member.nick, 'Bobby');
  assert.equal(got.member.bio, 'Hello');
  const savedSeen = {};
  const saved = await api.modifyMyMember({
    guildId: GUILD,
    nick: 'New nick',
    bio: 'Hello',
    avatar: 'data:image/png;base64,AAAA',
    banner: 'data:image/png;base64,BBBB',
    reason: 'me',
    token: TOKEN,
    fetchImpl: mockFetch(200, { user: { id: USER, username: 'ezur' }, nick: 'New nick', bio: 'Hello' }, savedSeen),
  });
  assert.equal(saved.ok, true);
  assert.equal(savedSeen.url, BASE + '/guilds/' + GUILD + '/members/@me');
  assert.equal(savedSeen.options.method, 'PATCH');
  assert.equal(savedSeen.options.headers['X-Audit-Log-Reason'], 'me');
  assert.deepEqual(savedSeen.body, { nick: 'New nick', bio: 'Hello', avatar: 'data:image/png;base64,AAAA', banner: 'data:image/png;base64,BBBB' });
  assert.equal(saved.member.nick, 'New nick');
  const cleared = {};
  await api.modifyMyMember({ guildId: GUILD, nick: '', bio: '', token: TOKEN, fetchImpl: mockFetch(200, { user: { id: USER } }, cleared) });
  assert.deepEqual(cleared.body, { nick: null, bio: null });
  assert.equal((await api.modifyMyMember({ guildId: GUILD, token: TOKEN })).error, 'Add a nick, bio, avatar or banner first.');
  assert.equal((await api.modifyMyMember({ guildId: GUILD, nick: 'x'.repeat(33), token: TOKEN })).error, 'Nick must be 32 characters or less.');
  assert.equal((await api.modifyMyMember({ guildId: GUILD, bio: 'x'.repeat(191), token: TOKEN })).error, 'Bio must be 190 characters or less.');
  assert.equal((await api.modifyMyMember({ guildId: GUILD, avatar: 'http://x', token: TOKEN })).error, 'Avatar must be a PNG, JPG, GIF or WebP data URI.');
  assert.equal((await api.modifyMyMember({ guildId: GUILD, nick: 'Ok', token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to edit your member profile.');
  assert.equal((await api.getMyMember({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to read your member profile.');
});

// --- UI and docs ----------------------------------------------------------

test('the shell ships the new folds and blocks', () => {
  for (const id of ['emojiManageBox', 'stickerBox', 'templateBox', 'userBox']) {
    assert.ok(shell.includes('id="' + id + '"'), id + ' is in the shell');
  }
  for (const id of ['emName', 'emFile', 'emRoles', 'emReason', 'emId', 'emEditName', 'emEditRoles', 'emList', 'emNote', 'emHint', 'emFileNote', 'emEditNote', 'stkName', 'stkTags', 'stkDesc', 'stkFile', 'stkReason', 'stkId', 'stkEditName', 'stkEditTags', 'stkEditDesc', 'stkList', 'stkNote', 'stkHint', 'stkFileNote', 'stkEditNote', 'stkPackId', 'stkPackList', 'tplName', 'tplDesc', 'tplCode', 'tplEditName', 'tplEditDesc', 'tplList', 'tplNote', 'tplHint', 'tplEditNote', 'userGuildList', 'userGuildNote', 'dmUserId', 'dmNote', 'dmList', 'typingChannel', 'typingNote', 'userLookupId', 'userLookupList', 'userLookupNote', 'myMemberNick', 'myMemberBio', 'myMemberAvatar', 'myMemberBanner', 'myMemberReason', 'myMemberNote']) {
    assert.ok(shell.includes('id="' + id + '"'), id + ' is in the shell');
  }
  for (const act of ['loadEmojiManager', 'createEmoji', 'saveEmoji', 'deleteEmoji', 'loadStickerManager', 'loadStickerPacks', 'createSticker', 'saveSticker', 'deleteSticker', 'getSticker', 'getStickerPack', 'loadTemplates', 'createTemplate', 'saveGuildTemplate', 'syncTemplate', 'deleteGuildTemplate', 'getTemplate', 'loadMyGuilds', 'createDm', 'sendTyping', 'getUser', 'loadMyMember', 'saveMyMember']) {
    assert.ok(shell.includes('data-act="' + act + '"'), act + ' button is in the shell');
  }
});

test('the panel wires the new tools and keeps the token out of notes', () => {
  for (const fn of ['loadEmojiManager', 'createEmoji', 'saveEmoji', 'deleteEmoji', 'loadStickerManager', 'createSticker', 'saveSticker', 'deleteSticker', 'getSticker', 'loadStickerPacks', 'getStickerPack', 'loadTemplates', 'createTemplate', 'saveTemplate', 'syncTemplateByCode', 'deleteTemplate', 'getTemplate', 'loadMyGuilds', 'leaveGuildRow', 'createDm', 'useDmChannel', 'sendTyping', 'getUser', 'loadMyMember', 'saveMyMember', 'readMyMemberFile']) {
    assert.ok(ui.includes('function ' + fn + '('), fn + ' is in ui.js');
  }
  for (const ref of ['emojiManageBox', 'emHint', 'emNote', 'emList', 'emFileNote', 'emEditNote', 'stickerBox', 'stkHint', 'stkNote', 'stkList', 'stkFileNote', 'stkEditNote', 'stkPackList', 'templateBox', 'tplHint', 'tplNote', 'tplList', 'tplEditNote', 'userBox', 'userHint', 'userGuildNote', 'userGuildList', 'dmNote', 'dmList', 'typingNote', 'userLookupList', 'userLookupNote', 'myMemberNote']) {
    assert.ok(ui.includes(ref + ': $('), ref + ' ref is wired');
  }
  assert.ok(ui.includes('Press delete emoji again to remove '));
  assert.ok(ui.includes('Press delete sticker again to remove '));
  assert.ok(ui.includes('Press delete template again to remove '));
  assert.ok(ui.includes('Press leave again to leave '));
  assert.ok(ui.includes('Add an emoji name first.'));
  assert.ok(ui.includes('Add a sticker name first.'));
  assert.ok(ui.includes('Add a template name first.'));
  assert.ok(ui.includes('Add a user ID first.'));
  assert.ok(ui.includes('Add a nick, bio, avatar or banner first.'));
});

test('the version, changelog, readme and verify docs match 1.83.0', () => {
  assert.equal(pkg.version, '1.83.0');
  assert.match(built, /@version\s+1\.83\.0/);
  assert.match(meta, /@version\s+1\.83\.0/);
  assert.ok(changelog.includes('## 1.83.0'));
  assert.ok(readme.includes('1.83.0'));
  assert.ok(verify.includes('## 90.'));
  assert.ok(pkg.scripts['test:round136'] === 'node tools/round136-check.js');
});
