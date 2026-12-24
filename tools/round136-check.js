'use strict';

// Round 136, real check in headless Chromium (preview.html, mock Discord):
// A) Emoji manager: load, rows, copy markup, create, edit, save, delete, errors.
// B) Sticker manager: load, create multipart, edit, save, delete, get, packs, errors.
// C) Templates: load, create, edit, save, sync, delete, get, errors.
// D) User tools: my servers, leave, create DM, use DM, typing, get user, my member, errors.
// E) Reload and clear saved.
// F) Renders at 1920, 1440 and 390 px plus the emoji, sticker and user folds.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const GUILD = '111111111111111111';
const GUILD2 = '111111111111111112';
const ROLE = '423456789012345678';
const USER = '300234059000000001';
const EMOJI = '911111111111111111';
const EMOJI2 = '911111111111111112';
const STICKER = '922222222222222222';
const PACK = '933333333333333333';
const CODE = 'abc123';
const DM = '123456789012345679';
const TOKEN = 'test-token.payload.signature';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

const EMOJI_OBJ = () => ({
  id: EMOJI,
  name: 'party_blob',
  animated: true,
  managed: false,
  available: true,
  require_colons: true,
  roles: [ROLE],
  user: { id: USER, username: 'ezur' },
});
const EMOJI_PLAIN = () => ({
  id: EMOJI2,
  name: 'wave',
  animated: false,
  managed: false,
  available: true,
  require_colons: true,
  roles: [],
});
const STICKER_OBJ = () => ({
  id: STICKER,
  name: 'Wave',
  description: 'A waving hand',
  tags: 'wave hello',
  type: 2,
  format_type: 1,
  available: true,
  guild_id: GUILD,
  user: { id: USER, username: 'ezur' },
});
const PACK_OBJ = () => ({
  id: PACK,
  name: 'Pack',
  description: 'A pack',
  sku_id: '1',
  cover_sticker_id: STICKER,
  stickers: [{ id: STICKER, name: 'Wave', format_type: 1, type: 1 }],
});
const TEMPLATE_OBJ = () => ({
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
const MY_GUILDS = () => [
  { id: GUILD, name: 'Test server', owner: true, features: ['COMMUNITY'], approximate_member_count: 120, approximate_presence_count: 30 },
  { id: GUILD2, name: 'Other server', owner: false, features: [], approximate_member_count: 5, approximate_presence_count: 1 },
];
const USER_OBJ = () => ({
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
const MY_MEMBER_OBJ = () => ({
  user: { id: USER, username: 'ezur' },
  nick: 'Bobby',
  roles: [ROLE],
  joined_at: '2026-12-20T10:00:00.000Z',
  avatar: 'a',
  banner: 'b',
  bio: 'Hello',
});
const CHANNEL_OBJ = () => ({ id: A, name: 'general', type: 0, guild_id: GUILD });

async function waitUntil(fn, timeout = 8000, label = 'condition') {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await fn()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('timeout: ' + label);
}

async function openPage(browser, state) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.addInitScript(() => {
    try {
      window.__copied = '';
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async (text) => { window.__copied = text; } },
      });
    } catch (_) {}
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !/status of (400|401|403|404|409|429|503)|Failed to load resource/.test(message.text())) errors.push(message.text());
  });
  await page.route('https://discord.com/api/v9/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
      'Access-Control-Expose-Headers': '*',
    };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (url.pathname === '/api/v9/users/@me') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ id: USER, username: 'ezur', global_name: 'Ezur', discriminator: '0', bot: false }),
      });
    }
    const parts = url.pathname.split('/');
    const forbidden = () => route.fulfill({ status: 403, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'Missing Permissions', code: 50013 }) });
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
    const empty = () => route.fulfill({ status: 204, headers: cors, body: '' });

    // Emoji manager.
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'emojis' && parts.length === 6) {
      state.emojiReads.push({ url: req.url(), headers: req.headers() });
      if (state.emojiForbidden) return forbidden();
      return json([EMOJI_OBJ(), EMOJI_PLAIN()]);
    }
    if (req.method() === 'POST' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'emojis' && parts.length === 6) {
      const body = req.postDataJSON();
      state.emojiCreates.push({ url: req.url(), headers: req.headers(), body });
      if (state.emojiForbidden) return forbidden();
      return json({ ...EMOJI_OBJ(), ...body, id: EMOJI2, name: body.name, animated: false, roles: body.roles || [] });
    }
    if (req.method() === 'PATCH' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'emojis' && parts[6] === EMOJI2) {
      const body = req.postDataJSON();
      state.emojiPatches.push({ url: req.url(), headers: req.headers(), body });
      if (state.emojiForbidden) return forbidden();
      return json({ ...EMOJI_PLAIN(), ...body, roles: body.roles || [] });
    }
    if (req.method() === 'DELETE' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'emojis' && parts[6] === EMOJI) {
      state.emojiDeletes.push({ url: req.url(), headers: req.headers() });
      if (state.emojiForbidden) return forbidden();
      return empty();
    }

    // Sticker manager.
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'stickers' && parts.length === 6) {
      state.stickerReads.push({ url: req.url(), headers: req.headers() });
      if (state.stickerForbidden) return forbidden();
      return json([STICKER_OBJ()]);
    }
    if (req.method() === 'POST' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'stickers' && parts.length === 6) {
      const raw = (req.postDataBuffer() || Buffer.alloc(0)).toString('latin1');
      state.stickerCreates.push({ url: req.url(), headers: req.headers(), raw });
      if (state.stickerForbidden) return forbidden();
      return json({ ...STICKER_OBJ(), name: 'Wave', description: 'A waving hand', tags: 'wave hello' });
    }
    if (req.method() === 'PATCH' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'stickers' && parts[6] === STICKER) {
      const body = req.postDataJSON();
      state.stickerPatches.push({ url: req.url(), headers: req.headers(), body });
      if (state.stickerForbidden) return forbidden();
      return json({ ...STICKER_OBJ(), ...body, description: body.description === null ? '' : (body.description || STICKER_OBJ().description) });
    }
    if (req.method() === 'DELETE' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'stickers' && parts[6] === STICKER) {
      state.stickerDeletes.push({ url: req.url(), headers: req.headers() });
      if (state.stickerForbidden) return forbidden();
      return empty();
    }
    if (req.method() === 'GET' && parts[3] === 'stickers' && parts[4] === STICKER) {
      state.stickerGets.push({ url: req.url(), headers: req.headers() });
      if (state.stickerForbidden) return forbidden();
      return json(STICKER_OBJ());
    }
    if (req.method() === 'GET' && parts[3] === 'sticker-packs' && parts.length === 4) {
      state.packReads.push({ url: req.url(), headers: req.headers() });
      if (state.stickerForbidden) return forbidden();
      return json({ sticker_packs: [PACK_OBJ()] });
    }
    if (req.method() === 'GET' && parts[3] === 'sticker-packs' && parts[4] === PACK) {
      state.packGets.push({ url: req.url(), headers: req.headers() });
      if (state.stickerForbidden) return forbidden();
      return json(PACK_OBJ());
    }

    // Templates.
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'templates' && parts.length === 6) {
      state.templateReads.push({ url: req.url(), headers: req.headers() });
      if (state.templateForbidden) return forbidden();
      return json([TEMPLATE_OBJ()]);
    }
    if (req.method() === 'POST' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'templates' && parts.length === 6) {
      const body = req.postDataJSON();
      state.templateCreates.push({ url: req.url(), headers: req.headers(), body });
      if (state.templateForbidden) return forbidden();
      return json({ ...TEMPLATE_OBJ(), ...body, code: 'new456', usage_count: 0, is_dirty: false });
    }
    if (req.method() === 'PATCH' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'templates' && parts[6] === CODE) {
      const body = req.postDataJSON();
      state.templatePatches.push({ url: req.url(), headers: req.headers(), body });
      if (state.templateForbidden) return forbidden();
      return json({ ...TEMPLATE_OBJ(), ...body, description: body.description === null ? '' : (body.description || TEMPLATE_OBJ().description) });
    }
    if (req.method() === 'PUT' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'templates' && parts[6] === CODE) {
      state.templateSyncs.push({ url: req.url(), headers: req.headers() });
      if (state.templateForbidden) return forbidden();
      return json({ ...TEMPLATE_OBJ(), is_dirty: false });
    }
    if (req.method() === 'DELETE' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'templates' && parts[6] === CODE) {
      state.templateDeletes.push({ url: req.url(), headers: req.headers() });
      if (state.templateForbidden) return forbidden();
      return json(TEMPLATE_OBJ());
    }
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === 'templates' && parts[5] === CODE) {
      state.templateGets.push({ url: req.url(), headers: req.headers() });
      if (state.templateForbidden) return forbidden();
      return json(TEMPLATE_OBJ());
    }

    // User tools.
    if (req.method() === 'GET' && parts[3] === 'users' && parts[4] === '@me' && parts[5] === 'guilds' && parts.length === 6) {
      state.myGuildReads.push({ url: req.url(), headers: req.headers() });
      if (state.userForbidden) return forbidden();
      return json(MY_GUILDS());
    }
    if (req.method() === 'DELETE' && parts[3] === 'users' && parts[4] === '@me' && parts[5] === 'guilds' && parts[6] === GUILD2) {
      state.leaveDeletes.push({ url: req.url(), headers: req.headers() });
      if (state.userForbidden) return forbidden();
      return empty();
    }
    if (req.method() === 'POST' && parts[3] === 'users' && parts[4] === '@me' && parts[5] === 'channels') {
      const body = req.postDataJSON();
      state.dmCreates.push({ url: req.url(), headers: req.headers(), body });
      if (state.userForbidden) return forbidden();
      return json({ id: DM, type: 1, recipients: [{ id: USER, username: 'ezur', global_name: 'Ezur' }] });
    }
    if (req.method() === 'POST' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'typing') {
      state.typingPosts.push({ url: req.url(), headers: req.headers() });
      if (state.userForbidden) return forbidden();
      return empty();
    }
    if (req.method() === 'GET' && parts[3] === 'users' && parts[4] === USER) {
      state.userReads.push({ url: req.url(), headers: req.headers() });
      if (state.userForbidden) return forbidden();
      return json(USER_OBJ());
    }
    if (req.method() === 'GET' && parts[3] === 'users' && parts[4] === '@me' && parts[5] === 'guilds' && parts[6] === GUILD && parts[7] === 'member') {
      state.myMemberReads.push({ url: req.url(), headers: req.headers() });
      if (state.userForbidden) return forbidden();
      return json(MY_MEMBER_OBJ());
    }
    if (req.method() === 'PATCH' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'members' && parts[6] === '@me') {
      const body = req.postDataJSON();
      state.myMemberPatches.push({ url: req.url(), headers: req.headers(), body });
      if (state.userForbidden) return forbidden();
      return json({ ...MY_MEMBER_OBJ(), ...body, nick: body.nick === null ? '' : (body.nick || 'Bobby'), bio: body.bio === null ? '' : (body.bio || 'Hello') });
    }

    // Channel check.
    if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts.length === 5) {
      state.channelGets.push({ url: req.url(), headers: req.headers() });
      return json(state.directChannel ? { id: A, name: 'dm', type: 1, recipients: [] } : CHANNEL_OBJ());
    }
    return json({ id: A, name: 'general', type: 0, guild_id: GUILD });
  });
  await page.route('https://discord.com/api/guilds/**', (route) => route.fulfill({ status: 404, body: '' }));
  await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 404, body: '{}' }));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 404, body: 'nf' }));
  const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host .shell');
  const host = page.locator('#discord-spammer-host');
  const text = (selector) => host.locator(selector).innerText();
  const waitNotice = async (want, timeout = 8000) => {
    try {
      await page.waitForFunction((value) => {
        const el = document.querySelector('#discord-spammer-host #notice');
        return el && el.textContent.includes(value);
      }, want, { timeout });
    } catch (error) {
      const current = await host.locator('#notice').innerText().catch(() => '');
      throw new Error('notice not found: ' + want + ' · current: ' + current);
    }
  };
  const setValue = (selector, value) => page.evaluate(([sel, val]) => {
    const el = document.querySelector('#discord-spammer-host ' + sel);
    el.value = val;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, [selector, value]);
  const setSwitch = async (id, on) => {
    const box = host.locator('#' + id);
    if ((await box.isChecked()) !== on) await host.locator('label.switch:has(#' + id + ')').click();
  };
  const ensureAdvanced = async () => {
    const mode = await host.locator('.shell').getAttribute('data-ui-mode');
    if (mode !== 'advanced') await host.locator('#uiModeToggle').click();
  };
  const openFold = async (id) => {
    const box = host.locator('#' + id);
    if (!(await box.evaluate((node) => node.open))) await box.locator('summary').click();
  };
  return { page, context, errors, host, text, waitNotice, setValue, setSwitch, ensureAdvanced, openFold };
}

async function tokenSetup(t) {
  const { host, setValue, setSwitch, ensureAdvanced } = t;
  await ensureAdvanced();
  await host.locator('[data-tab="compose"]').click();
  await host.locator('[data-api-mode="token"]').click();
  await setValue('#apiChannel', A);
  await setValue('#apiExtra', '');
  await setValue('#apiToken', TOKEN);
  await host.locator('[data-act="checkToken"]').click();
  await t.waitNotice('Token belongs to @ezur.');
  await host.locator('[data-act="checkChannel"]').click();
  await t.waitNotice('Channel checked: #general.');
  await host.locator('[data-tab="timing"]').click();
  await host.locator('[data-pace="rage"]').click();
  await setSwitch('typing', false);
  await setSwitch('dryRun', false);
  await setSwitch('crosspost', false);
  await setSwitch('pinMessage', false);
  await setSwitch('noPings', false);
  await setValue('#reactWith', '');
  await setValue('#replyTo', '');
  await setValue('#deleteAfter', '0');
  await setValue('#repeat', '1');
  await host.locator('[data-tab="compose"]').click();
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--no-sandbox'],
  });
  const state = {
    channelGets: [],
    emojiReads: [], emojiCreates: [], emojiPatches: [], emojiDeletes: [],
    stickerReads: [], stickerCreates: [], stickerPatches: [], stickerDeletes: [], stickerGets: [], packReads: [], packGets: [],
    templateReads: [], templateCreates: [], templatePatches: [], templateSyncs: [], templateDeletes: [], templateGets: [],
    myGuildReads: [], leaveDeletes: [], dmCreates: [], typingPosts: [], userReads: [], myMemberReads: [], myMemberPatches: [],
    emojiForbidden: false, stickerForbidden: false, templateForbidden: false, userForbidden: false,
    directChannel: false,
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitNotice, setValue, openFold } = t;
    const copied = () => page.evaluate(() => window.__copied);
    await tokenSetup(t);

    // A) Emoji manager.
    await openFold('emojiManageBox');
    assert.match(await text('#emHint'), /optional · list, add, get, edit or delete server emojis/);
    await host.locator('[data-act="loadEmojiManager"]').click();
    await waitUntil(() => state.emojiReads.length === 1, 8000, 'emoji load');
    assert.equal(state.emojiReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/emojis');
    assert.equal(state.emojiReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded 2 emojis.');
    const emojiText = await text('#emList');
    assert.match(emojiText, /party_blob/);
    assert.match(emojiText, /animated · custom · available · 1 role/);
    assert.match(emojiText, /ID 911111111111111111 · <a:party_blob:911111111111111111>/);
    assert.match(emojiText, /wave/);
    await host.locator('#emList [data-act="copyEmojiMarkup"]').first().click();
    await waitNotice('Emoji markup copied.');
    assert.equal(await copied(), '<a:party_blob:' + EMOJI + '>');
    await host.locator('[data-act="createEmoji"]').click();
    await waitNotice('Add an emoji name first.');
    await setValue('#emName', 'party_blob');
    await host.locator('[data-act="createEmoji"]').click();
    await waitNotice('Pick an emoji image first.');
    await host.locator('#emFile').setInputFiles({ name: 'party.png', mimeType: 'image/png', buffer: PNG });
    await waitNotice('Emoji file ready.');
    assert.match(await text('#emFileNote'), /party\.png · 1 KB ready\./);
    await setValue('#emRoles', ROLE);
    await setValue('#emReason', 'add');
    await host.locator('[data-act="createEmoji"]').click();
    await waitUntil(() => state.emojiCreates.length === 1, 8000, 'emoji create');
    assert.equal(state.emojiCreates[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/emojis');
    assert.equal(state.emojiCreates[0].headers['x-audit-log-reason'], 'add');
    assert.equal(state.emojiCreates[0].body.name, 'party_blob');
    assert.match(state.emojiCreates[0].body.image, /^data:image\/png;base64,/);
    assert.deepEqual(state.emojiCreates[0].body.roles, [ROLE]);
    await waitNotice('Created emoji <:party_blob:' + EMOJI2 + '>.');
    assert.match(await text('#emList'), /party_blob/);
    await host.locator('#emList [data-act="editEmojiRow"]').nth(1).click();
    await waitNotice('Loaded emoji wave for edit.');
    assert.equal(await host.locator('#emId').inputValue(), EMOJI2);
    assert.equal(await host.locator('#emEditName').inputValue(), 'wave');
    assert.equal(await host.locator('#emEditRoles').inputValue(), '');
    await setValue('#emEditName', 'wave2');
    await setValue('#emEditRoles', ROLE);
    await host.locator('[data-act="saveEmoji"]').click();
    await waitUntil(() => state.emojiPatches.length === 1, 8000, 'emoji save');
    assert.equal(state.emojiPatches[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/emojis/' + EMOJI2);
    assert.deepEqual(state.emojiPatches[0].body, { name: 'wave2', roles: [ROLE] });
    await waitNotice('Saved emoji wave2.');
    assert.match(await text('#emList'), /wave2/);
    await host.locator('#emList [data-act="deleteEmojiRow"]').first().click();
    await waitNotice('Press delete emoji again to remove party_blob.');
    assert.equal(await host.locator('#emList [data-act="deleteEmojiRow"]').first().textContent(), 'sure?');
    await host.locator('#emList [data-act="deleteEmojiRow"]').first().click();
    await waitUntil(() => state.emojiDeletes.length === 1, 8000, 'emoji delete');
    assert.equal(state.emojiDeletes[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/emojis/' + EMOJI);
    await waitNotice('Deleted emoji party_blob.');
    assert.doesNotMatch(await text('#emList'), /party_blob/);
    state.emojiForbidden = true;
    await host.locator('[data-act="loadEmojiManager"]').click();
    await waitNotice('No permission to read server emojis.');
    state.emojiForbidden = false;
    state.directChannel = true;
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Direct messages are blocked.');
    await host.locator('[data-act="loadEmojiManager"]').click();
    await waitNotice('Emoji tools work in a server channel.');
    state.directChannel = false;
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #general.');
    console.log('A) emoji manager ok');

    // B) Sticker manager.
    await openFold('stickerBox');
    assert.match(await text('#stkHint'), /optional · list, add, edit or delete server stickers/);
    await host.locator('[data-act="loadStickerManager"]').click();
    await waitUntil(() => state.stickerReads.length === 1, 8000, 'sticker load');
    assert.equal(state.stickerReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/stickers');
    await waitNotice('Loaded 1 sticker.');
    const stickerText = await text('#stkList');
    assert.match(stickerText, /Wave/);
    assert.match(stickerText, /png · guild · available · tags wave hello/);
    assert.match(stickerText, /ID 922222222222222222 · A waving hand/);
    await host.locator('#stkList [data-act="copyStickerId"]').first().click();
    await waitNotice('Sticker ID copied.');
    assert.equal(await copied(), STICKER);
    await host.locator('[data-act="createSticker"]').click();
    await waitNotice('Add a sticker name first.');
    await setValue('#stkName', 'Wave');
    await host.locator('[data-act="createSticker"]').click();
    await waitNotice('Add sticker tags first.');
    await setValue('#stkTags', 'wave hello');
    await host.locator('[data-act="createSticker"]').click();
    await waitNotice('Pick a sticker file first.');
    await host.locator('#stkFile').setInputFiles({ name: 'wave.png', mimeType: 'image/png', buffer: PNG });
    await waitNotice('Sticker file ready.');
    assert.match(await text('#stkFileNote'), /wave\.png · 1 KB ready\./);
    await setValue('#stkDesc', 'A waving hand');
    await setValue('#stkReason', 'add');
    await host.locator('[data-act="createSticker"]').click();
    await waitUntil(() => state.stickerCreates.length === 1, 8000, 'sticker create');
    assert.equal(state.stickerCreates[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/stickers');
    assert.match(state.stickerCreates[0].headers['content-type'], /multipart\/form-data; boundary=/);
    assert.equal(state.stickerCreates[0].headers['x-audit-log-reason'], 'add');
    assert.match(state.stickerCreates[0].raw, /name="name"/);
    assert.match(state.stickerCreates[0].raw, /Wave/);
    assert.match(state.stickerCreates[0].raw, /name="description"/);
    assert.match(state.stickerCreates[0].raw, /A waving hand/);
    assert.match(state.stickerCreates[0].raw, /name="tags"/);
    assert.match(state.stickerCreates[0].raw, /wave hello/);
    assert.match(state.stickerCreates[0].raw, /name="file"; filename="wave\.png"/);
    await waitNotice('Created sticker Wave.');
    await host.locator('#stkList [data-act="editStickerRow"]').first().click();
    await waitNotice('Loaded sticker Wave for edit.');
    assert.equal(await host.locator('#stkId').inputValue(), STICKER);
    assert.equal(await host.locator('#stkEditName').inputValue(), 'Wave');
    assert.equal(await host.locator('#stkEditTags').inputValue(), 'wave hello');
    assert.equal(await host.locator('#stkEditDesc').inputValue(), 'A waving hand');
    await setValue('#stkEditName', 'Wave 2');
    await setValue('#stkEditDesc', '');
    await host.locator('[data-act="saveSticker"]').click();
    await waitUntil(() => state.stickerPatches.length === 1, 8000, 'sticker save');
    assert.equal(state.stickerPatches[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/stickers/' + STICKER);
    assert.deepEqual(state.stickerPatches[0].body, { name: 'Wave 2', description: null, tags: 'wave hello' });
    await waitNotice('Saved sticker Wave 2.');
    await host.locator('#stkList [data-act="deleteStickerRow"]').first().click();
    await waitNotice('Press delete sticker again to remove Wave 2.');
    await host.locator('#stkList [data-act="deleteStickerRow"]').first().click();
    await waitUntil(() => state.stickerDeletes.length === 1, 8000, 'sticker delete');
    assert.equal(state.stickerDeletes[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/stickers/' + STICKER);
    await waitNotice('Deleted sticker Wave 2.');
    await setValue('#stkId', STICKER);
    await host.locator('[data-act="getSticker"]').click();
    await waitUntil(() => state.stickerGets.length === 1, 8000, 'sticker get');
    assert.equal(state.stickerGets[0].url, 'https://discord.com/api/v9/stickers/' + STICKER);
    await waitNotice('Sticker: Wave · png · guild.');
    await host.locator('[data-act="loadStickerPacks"]').click();
    await waitUntil(() => state.packReads.length === 1, 8000, 'packs load');
    assert.equal(state.packReads[0].url, 'https://discord.com/api/v9/sticker-packs');
    await waitNotice('Loaded 1 sticker pack.');
    const packText = await text('#stkPackList');
    assert.match(packText, /Pack/);
    assert.match(packText, /1 sticker · A pack/);
    assert.match(packText, /ID 933333333333333333 · cover 922222222222222222/);
    await setValue('#stkPackId', PACK);
    await host.locator('[data-act="getStickerPack"]').click();
    await waitUntil(() => state.packGets.length === 1, 8000, 'pack get');
    assert.equal(state.packGets[0].url, 'https://discord.com/api/v9/sticker-packs/' + PACK);
    await waitNotice('Pack: Pack · 1 sticker.');
    state.stickerForbidden = true;
    await host.locator('[data-act="loadStickerManager"]').click();
    await waitNotice('No permission to read server stickers.');
    state.stickerForbidden = false;
    console.log('B) sticker manager ok');

    // C) Templates.
    await openFold('templateBox');
    assert.match(await text('#tplHint'), /optional · server templates/);
    await host.locator('[data-act="loadTemplates"]').click();
    await waitUntil(() => state.templateReads.length === 1, 8000, 'template load');
    assert.equal(state.templateReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/templates');
    await waitNotice('Loaded 1 template.');
    const tplText = await text('#tplList');
    assert.match(tplText, /My server/);
    assert.match(tplText, /code abc123 · 12 uses · needs sync · by ezur/);
    assert.match(tplText, /https:\/\/discord\.new\/abc123 · A nice place/);
    await host.locator('#tplList [data-act="copyTemplateCode"]').first().click();
    await waitNotice('Template code copied.');
    assert.equal(await copied(), CODE);
    await host.locator('#tplList [data-act="copyTemplateLink"]').first().click();
    await waitNotice('Template link copied.');
    assert.equal(await copied(), 'https://discord.new/' + CODE);
    await host.locator('[data-act="createTemplate"]').click();
    await waitNotice('Add a template name first.');
    await setValue('#tplName', 'My server');
    await setValue('#tplDesc', 'A nice place');
    await host.locator('[data-act="createTemplate"]').click();
    await waitUntil(() => state.templateCreates.length === 1, 8000, 'template create');
    assert.equal(state.templateCreates[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/templates');
    assert.deepEqual(state.templateCreates[0].body, { name: 'My server', description: 'A nice place' });
    await waitNotice('Created template new456.');
    assert.match(await text('#tplList'), /new456/);
    await host.locator('#tplList [data-act="editTemplateRow"]').first().click();
    await waitNotice('Loaded template abc123 for edit.');
    assert.equal(await host.locator('#tplCode').inputValue(), CODE);
    assert.equal(await host.locator('#tplEditName').inputValue(), 'My server');
    assert.equal(await host.locator('#tplEditDesc').inputValue(), 'A nice place');
    await setValue('#tplEditName', 'My server 2');
    await setValue('#tplEditDesc', '');
    await host.locator('[data-act="saveGuildTemplate"]').click();
    await waitUntil(() => state.templatePatches.length === 1, 8000, 'template save');
    assert.equal(state.templatePatches[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/templates/' + CODE);
    assert.deepEqual(state.templatePatches[0].body, { name: 'My server 2', description: null });
    await waitNotice('Saved template abc123.');
    await host.locator('#tplList [data-act="syncTemplateRow"]').first().click();
    await waitUntil(() => state.templateSyncs.length === 1, 8000, 'template sync');
    assert.equal(state.templateSyncs[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/templates/' + CODE);
    await waitNotice('Synced template abc123.');
    assert.match(await text('#tplList'), /synced/);
    await host.locator('#tplList [data-act="deleteTemplateRow"]').first().click();
    await waitNotice('Press delete template again to remove abc123.');
    await host.locator('#tplList [data-act="deleteTemplateRow"]').first().click();
    await waitUntil(() => state.templateDeletes.length === 1, 8000, 'template delete');
    assert.equal(state.templateDeletes[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/templates/' + CODE);
    await waitNotice('Deleted template abc123.');
    await setValue('#tplCode', CODE);
    await host.locator('[data-act="getTemplate"]').click();
    await waitUntil(() => state.templateGets.length === 1, 8000, 'template get');
    assert.equal(state.templateGets[0].url, 'https://discord.com/api/v9/guilds/templates/' + CODE);
    await waitNotice('Template: My server · 12 uses · Test server.');
    state.templateForbidden = true;
    await host.locator('[data-act="loadTemplates"]').click();
    await waitNotice('No permission to read server templates.');
    state.templateForbidden = false;
    console.log('C) templates ok');

    // D) User tools.
    await openFold('userBox');
    assert.match(await text('#userHint'), /optional · my servers, DMs, typing and my member/);
    await host.locator('[data-act="loadMyGuilds"]').click();
    await waitUntil(() => state.myGuildReads.length === 1, 8000, 'my guilds');
    assert.equal(state.myGuildReads[0].url, 'https://discord.com/api/v9/users/@me/guilds?with_counts=true');
    await waitNotice('Loaded 2 servers.');
    const guildText = await text('#userGuildList');
    assert.match(guildText, /Test server/);
    assert.match(guildText, /owner · 120 members · 30 online · COMMUNITY/);
    assert.match(guildText, /ID 111111111111111111/);
    assert.match(guildText, /Other server/);
    await host.locator('#userGuildList [data-act="copyMyGuildId"]').first().click();
    await waitNotice('Server ID copied.');
    assert.equal(await copied(), GUILD);
    await host.locator('#userGuildList [data-act="leaveGuildRow"]').nth(1).click();
    await waitNotice('Press leave again to leave Other server.');
    assert.equal(await host.locator('#userGuildList [data-act="leaveGuildRow"]').nth(1).textContent(), 'sure?');
    await host.locator('#userGuildList [data-act="leaveGuildRow"]').nth(1).click();
    await waitUntil(() => state.leaveDeletes.length === 1, 8000, 'leave guild');
    assert.equal(state.leaveDeletes[0].url, 'https://discord.com/api/v9/users/@me/guilds/' + GUILD2);
    await waitNotice('Left server Other server.');
    assert.doesNotMatch(await text('#userGuildList'), /Other server/);
    await host.locator('[data-act="createDm"]').click();
    await waitNotice('Add a user ID first.');
    await setValue('#dmUserId', USER);
    await host.locator('[data-act="createDm"]').click();
    await waitUntil(() => state.dmCreates.length === 1, 8000, 'create dm');
    assert.equal(state.dmCreates[0].url, 'https://discord.com/api/v9/users/@me/channels');
    assert.deepEqual(state.dmCreates[0].body, { recipient_id: USER });
    await waitNotice('DM channel ready: ' + DM + '.');
    const dmText = await text('#dmList');
    assert.match(dmText, /DM with Ezur/);
    assert.match(dmText, /ID 123456789012345679/);
    await host.locator('#dmList [data-act="copyDmChannel"]').click();
    await waitNotice('DM channel ID copied.');
    assert.equal(await copied(), DM);
    await host.locator('#dmList [data-act="useDmChannel"]').click();
    await waitNotice('DM channel ' + DM + ' is the target.');
    assert.equal(await host.locator('#apiChannel').inputValue(), DM);
    await setValue('#apiChannel', A);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #general.');
    await setValue('#typingChannel', '');
    await host.locator('[data-act="sendTyping"]').click();
    await waitUntil(() => state.typingPosts.length === 1, 8000, 'typing');
    assert.equal(state.typingPosts[0].url, 'https://discord.com/api/v9/channels/' + A + '/typing');
    await waitNotice('Typing sent to ' + A + '.');
    await host.locator('[data-act="getUser"]').click();
    await waitNotice('Add a user ID first.');
    await setValue('#userLookupId', USER);
    await host.locator('[data-act="getUser"]').click();
    await waitUntil(() => state.userReads.length === 1, 8000, 'get user');
    assert.equal(state.userReads[0].url, 'https://discord.com/api/v9/users/' + USER);
    await waitNotice('Loaded user @ezur.');
    const userText = await text('#userLookupList');
    assert.match(userText, /Ezur \(@ezur\)/);
    assert.match(userText, /user · ID 300234059000000001 · created \d{4}-\d{2}-\d{2}/);
    assert.match(userText, /avatar abc · banner def · flags 64/);
    await host.locator('#userLookupList [data-act="copyUserLookupId"]').click();
    await waitNotice('User ID copied.');
    assert.equal(await copied(), USER);
    await host.locator('[data-act="saveMyMember"]').click();
    await waitNotice('Add a nick, bio, avatar or banner first.');
    await host.locator('[data-act="loadMyMember"]').click();
    await waitUntil(() => state.myMemberReads.length === 1, 8000, 'my member load');
    assert.equal(state.myMemberReads[0].url, 'https://discord.com/api/v9/users/@me/guilds/' + GUILD + '/member');
    await waitNotice('Loaded my member: Bobby.');
    assert.equal(await host.locator('#myMemberNick').inputValue(), 'Bobby');
    assert.equal(await host.locator('#myMemberBio').inputValue(), 'Hello');
    await setValue('#myMemberNick', 'New nick');
    await setValue('#myMemberBio', 'New bio');
    await host.locator('#myMemberAvatar').setInputFiles({ name: 'avatar.png', mimeType: 'image/png', buffer: PNG });
    await waitNotice('Avatar ready.');
    await setValue('#myMemberReason', 'me');
    await host.locator('[data-act="saveMyMember"]').click();
    await waitUntil(() => state.myMemberPatches.length === 1, 8000, 'my member save');
    assert.equal(state.myMemberPatches[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/members/@me');
    assert.equal(state.myMemberPatches[0].headers['x-audit-log-reason'], 'me');
    assert.equal(state.myMemberPatches[0].body.nick, 'New nick');
    assert.equal(state.myMemberPatches[0].body.bio, 'New bio');
    assert.match(state.myMemberPatches[0].body.avatar, /^data:image\/png;base64,/);
    await waitNotice('Saved my member: New nick.');
    state.userForbidden = true;
    await host.locator('[data-act="loadMyGuilds"]').click();
    await waitNotice('No permission to read your servers.');
    state.userForbidden = false;
    console.log('D) user tools ok');

    // E) Reload and clear saved.
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    const host2 = page.locator('#discord-spammer-host');
    assert.equal(await host2.locator('#emName').inputValue(), '');
    assert.equal(await host2.locator('#stkName').inputValue(), '');
    assert.equal(await host2.locator('#tplName').inputValue(), '');
    assert.equal(await host2.locator('#dmUserId').inputValue(), '');
    assert.equal(await host2.locator('#myMemberNick').inputValue(), '');
    assert.equal(await host2.locator('#emList').isVisible(), false);
    assert.equal(await host2.locator('#stkList').isVisible(), false);
    assert.equal(await host2.locator('#tplList').isVisible(), false);
    assert.equal(await host2.locator('#userGuildList').isVisible(), false);
    assert.equal(await host2.locator('#dmList').isVisible(), false);
    assert.equal(await host2.locator('#userLookupList').isVisible(), false);
    assert.match(await host2.locator('#emNote').textContent(), /Load the server emojis with a saved token\./);
    assert.match(await host2.locator('#stkNote').textContent(), /Load the server stickers with a saved token\./);
    assert.match(await host2.locator('#tplNote').textContent(), /Load the server templates with a saved token\./);
    assert.match(await host2.locator('#userGuildNote').textContent(), /Load the servers on this account with a saved token\./);
    assert.match(await host2.locator('#dmNote').textContent(), /Open a DM channel with a user ID\./);
    assert.match(await host2.locator('#myMemberNote').textContent(), /Load your member profile first, then save\./);
    await tokenSetup({ ...t, host: host2 });
    await host2.locator('[data-act="clearApi"]').click();
    assert.equal(await host2.locator('#emName').inputValue(), '');
    assert.equal(await host2.locator('#stkName').inputValue(), '');
    assert.equal(await host2.locator('#tplName').inputValue(), '');
    assert.equal(await host2.locator('#dmUserId').inputValue(), '');
    assert.match(await host2.locator('#emNote').textContent(), /Load the server emojis with a saved token\./);
    await openFold('emojiManageBox');
    await host2.locator('[data-act="loadEmojiManager"]').click();
    await waitNotice('Add a token in token mode to load emojis.');
    await openFold('stickerBox');
    await host2.locator('[data-act="loadStickerManager"]').click();
    await waitNotice('Add a token in token mode to load stickers.');
    await host2.locator('[data-act="loadStickerPacks"]').click();
    await waitNotice('Add a token in token mode to load sticker packs.');
    await openFold('templateBox');
    await host2.locator('[data-act="loadTemplates"]').click();
    await waitNotice('Add a token in token mode to load templates.');
    await openFold('userBox');
    await host2.locator('[data-act="loadMyGuilds"]').click();
    await waitNotice('Add a token in token mode to load your servers.');
    await host2.locator('[data-act="createDm"]').click();
    await waitNotice('Add a token in token mode to create a DM.');
    await host2.locator('[data-act="sendTyping"]').click();
    await waitNotice('Add a token in token mode to send a typing indicator.');
    await host2.locator('[data-act="getUser"]').click();
    await waitNotice('Add a token in token mode to look up a user.');
    await host2.locator('[data-act="loadMyMember"]').click();
    await waitNotice('Add a token in token mode to load your member profile.');
    console.log('E) reload and clear saved ok');

    // F) Renders.
    await tokenSetup(t);
    const clickLoad = async (act, counter, label) => {
      const before = counter.length;
      await host.locator('[data-act="' + act + '"]').click();
      await waitUntil(() => counter.length > before, 8000, label);
    };
    await openFold('emojiManageBox');
    await clickLoad('loadEmojiManager', state.emojiReads, 'emoji for render');
    await host.locator('#emList [data-act="editEmojiRow"]').first().click();
    await openFold('stickerBox');
    await clickLoad('loadStickerManager', state.stickerReads, 'sticker for render');
    await clickLoad('loadStickerPacks', state.packReads, 'packs for render');
    await host.locator('#stkList [data-act="editStickerRow"]').first().click();
    await openFold('templateBox');
    await clickLoad('loadTemplates', state.templateReads, 'templates for render');
    await host.locator('#tplList [data-act="editTemplateRow"]').first().click();
    await openFold('userBox');
    await clickLoad('loadMyGuilds', state.myGuildReads, 'guilds for render');
    await setValue('#dmUserId', USER);
    await clickLoad('createDm', state.dmCreates, 'dm for render');
    await setValue('#userLookupId', USER);
    await clickLoad('getUser', state.userReads, 'user for render');
    await clickLoad('loadMyMember', state.myMemberReads, 'member for render');
    await clickLoad('sendTyping', state.typingPosts, 'typing for render');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    const sizes = [
      { width: 1920, height: 1080, file: 'panel-round136-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round136-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round136-390x844.png' },
    ];
    for (const size of sizes) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(200);
    await openFold('emojiManageBox');
    await host.locator('#emojiManageBox').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round136-emoji-1440x900.png') });
    console.log('render: panel-round136-emoji-1440x900.png');
    await openFold('stickerBox');
    await host.locator('#stickerBox').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round136-sticker-1440x900.png') });
    console.log('render: panel-round136-sticker-1440x900.png');
    await openFold('userBox');
    await host.locator('#userBox').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round136-user-1440x900.png') });
    console.log('render: panel-round136-user-1440x900.png');
    assert.deepEqual(t.errors, []);
    console.log('round136 ok · emoji manager, sticker manager, templates and user tools');
    await browser.close();
  } catch (error) {
    console.error('round136 failed:', error && error.stack ? error.stack : error);
    await browser.close();
    process.exit(1);
  }
})();
