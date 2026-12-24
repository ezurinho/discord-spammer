'use strict';

// Round 142, real check in headless Chromium (preview.html, mock Discord):
// A) Card: token send with accent, spoiler and image; body, receipt and clear.
// B) Card: file component and link button inside the container (multipart).
// C) Card: guards for embed, poll, stickers, theme, accent and image.
// D) Card: webhook send with with_components=true.
// E) Message flags and scan extras on recent rows and loaded messages.
// F) Attachment editing: load files, change alt text and spoiler, edit token and webhook.
// G) Member flags and server info extras.
// H) Reload keeps the card and clears the loaded files; clear saved resets the notes.
// I) Renders at 1920, 1440 and 390 px plus the card, edit files, recent, members and server folds.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const GUILD = '111111111111111111';
const USER = '300234059000000001';
const USER2 = '300234059000000002';
const USER3 = '300234059000000003';
const ROLE = '323456789012345678';
const MESSAGE = '623456789012345678';
const MESSAGE2 = '723456789012345678';
const FILE1 = '111111111111111111';
const FILE2 = '222222222222222222';
const FILE3 = '333333333333333333';
const WEBHOOK = '823456789012345678';
const TOKEN = 'test-token.payload.signature';
const WEBHOOK_URL = 'https://discord.com/api/webhooks/' + WEBHOOK + '/secret-token';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nH0AAAAASUVORK5CYII=', 'base64');

const RECENT = () => [
  {
    id: MESSAGE,
    content: 'voice note',
    author: { username: 'bob', global_name: 'Bob' },
    timestamp: '2026-12-23T10:00:00.000Z',
    flags: 8192 | 32768 | 4096,
    attachments: [{ id: FILE1, filename: 'a.png', flags: 8 | 16 | 32 }],
    embeds: [{ flags: 64 }],
  },
  {
    id: MESSAGE2,
    content: 'plain text',
    author: { username: 'ann' },
    timestamp: '2026-12-23T09:00:00.000Z',
  },
];
const MESSAGE_OBJ = () => ({
  id: MESSAGE,
  content: 'hello file',
  author: { username: 'bob', global_name: 'Bob' },
  timestamp: '2026-12-23T10:00:00.000Z',
  attachments: [
    { id: FILE1, filename: 'pic.png', description: 'old alt', flags: 8 },
    { id: FILE2, filename: 'doc.pdf', description: '', flags: 0 },
  ],
});
const WEBHOOK_MESSAGE = () => ({
  id: MESSAGE,
  content: 'hook file',
  author: { username: 'Announce', global_name: 'Announce' },
  timestamp: '2026-12-23T10:00:00.000Z',
  attachments: [{ id: FILE3, filename: 'hook.png', description: 'hook alt', flags: 0 }],
});
const MEMBERS = () => [
  { user: { id: USER2, username: 'bob', global_name: 'Bob', bot: false }, nick: 'Bobby', joined_at: '2026-12-01T10:00:00.000Z', roles: [ROLE], flags: 1 | 2 },
  { user: { id: USER3, username: 'cara', global_name: 'Cara', bot: true }, joined_at: '2026-12-02T10:00:00.000Z', roles: [], flags: 4 | 8 },
];
const GUILD_OBJ = () => ({
  id: GUILD,
  name: 'Home',
  owner_id: USER,
  verification_level: 2,
  default_message_notifications: 0,
  explicit_content_filter: 2,
  afk_timeout: 300,
  premium_tier: 2,
  premium_subscription_count: 3,
  premium_progress_bar_enabled: true,
  features: ['COMMUNITY'],
  approximate_member_count: 12,
  approximate_presence_count: 4,
  preferred_locale: 'en-US',
  mfa_level: 1,
  nsfw_level: 3,
  system_channel_flags: 2,
  max_members: 500000,
  max_video_channel_users: 25,
  max_stage_video_channel_users: 50,
});

function parseMultipart(raw, contentType) {
  const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || '');
  assert.ok(match, 'multipart content type has a boundary: ' + contentType);
  const boundary = match[1] || match[2];
  const parts = {};
  const chunks = raw.split('--' + boundary);
  for (const chunk of chunks) {
    if (!chunk || chunk === '--\r\n' || chunk === '--' || chunk === '\r\n') continue;
    const body = chunk.replace(/^\r\n/, '').replace(/\r\n$/, '');
    const split = body.indexOf('\r\n\r\n');
    if (split < 0) continue;
    const head = body.slice(0, split);
    const value = body.slice(split + 4);
    const nameMatch = /name="([^"]+)"/.exec(head);
    if (!nameMatch) continue;
    const fileMatch = /filename="([^"]*)"/.exec(head);
    parts[nameMatch[1]] = { filename: fileMatch ? fileMatch[1] : null, value };
  }
  return parts;
}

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
  await page.route('https://discord.com/api/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
      'Access-Control-Expose-Headers': '*',
    };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const parts = url.pathname.split('/');
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });

    // Webhook routes.
    if (parts[1] === 'api' && parts[2] === 'v9' && parts[3] === 'webhooks' && parts[4] === WEBHOOK) {
      if (req.method() === 'GET' && parts[6] === 'messages' && parts[7]) {
        state.webhookMessageReads.push({ url: req.url(), headers: req.headers() });
        return json(WEBHOOK_MESSAGE());
      }
      if (req.method() === 'PATCH' && parts[6] === 'messages' && parts[7]) {
        const body = req.postDataJSON();
        state.webhookEdits.push({ url: req.url(), headers: req.headers(), body });
        return json({ id: MESSAGE, content: body.content || '' });
      }
      if (req.method() === 'POST') {
        const headers = req.headers();
        const contentType = headers['content-type'] || '';
        const raw = (req.postDataBuffer() || Buffer.alloc(0)).toString('utf8');
        const multipart = contentType.includes('multipart/form-data') ? parseMultipart(raw, contentType) : null;
        const body = multipart ? JSON.parse(multipart.payload_json.value) : req.postDataJSON();
        state.webhookPosts.push({ body, headers, url: req.url(), multipart });
        return json({ id: MESSAGE, channel_id: A });
      }
      return json({ id: WEBHOOK, name: 'Announce', channel_id: A });
    }

    if (parts[1] === 'api' && parts[2] === 'v9') {
      if (req.method() === 'GET' && parts[3] === 'users' && parts[4] === '@me') {
        state.meReads.push({ url: req.url(), headers: req.headers() });
        return json({ id: USER, username: 'ezur', global_name: 'Ezur', discriminator: '0', bot: false });
      }
      // Server info.
      if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts.length === 5) {
        state.guildReads.push({ url: req.url(), headers: req.headers() });
        return json(GUILD_OBJ());
      }
      // Member search.
      if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'members' && parts[6] === 'search') {
        state.memberSearchReads.push({ url: req.url(), headers: req.headers() });
        return json(MEMBERS());
      }
      // One message.
      if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'messages' && parts[6]) {
        state.messageReads.push({ url: req.url(), headers: req.headers() });
        return json(MESSAGE_OBJ());
      }
      // Edit message.
      if (req.method() === 'PATCH' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'messages' && parts[6]) {
        const body = req.postDataJSON();
        state.edits.push({ url: req.url(), headers: req.headers(), body });
        return json({ id: parts[6], content: body.content || '' });
      }
      // Recent messages.
      if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'messages') {
        state.recentReads.push({ url: req.url(), headers: req.headers() });
        return json(RECENT());
      }
      // Send message.
      if (req.method() === 'POST' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'messages') {
        const headers = req.headers();
        const contentType = headers['content-type'] || '';
        const raw = (req.postDataBuffer() || Buffer.alloc(0)).toString('utf8');
        const multipart = contentType.includes('multipart/form-data') ? parseMultipart(raw, contentType) : null;
        const body = multipart ? JSON.parse(multipart.payload_json.value) : req.postDataJSON();
        state.posts.push({ body, headers, url: req.url(), multipart });
        return json({ id: MESSAGE, channel_id: A });
      }
      // Text channel.
      if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts.length === 5) {
        state.channelReads.push({ url: req.url(), headers: req.headers() });
        return json({ id: A, name: 'general', type: 0, guild_id: GUILD });
      }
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
  const waitState = (names, timeout = 20000) => page.waitForFunction((list) => {
    const el = document.querySelector('#discord-spammer-host #state');
    return el && list.includes(el.textContent);
  }, names, { timeout });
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
  const addButton = async (label, url) => {
    await openFold('buttonsBox');
    await host.locator('[data-act="addButton"]').click();
    const row = host.locator('#buttonsList .button-row').last();
    if (label) await row.locator('[data-button-field="label"]').fill(label);
    if (url) await row.locator('[data-button-field="url"]').fill(url);
  };
  return { page, context, errors, host, text, waitNotice, waitState, setValue, setSwitch, ensureAdvanced, openFold, addButton };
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

async function webhookSetup(t) {
  const { host, setValue, setSwitch, ensureAdvanced } = t;
  await ensureAdvanced();
  await host.locator('[data-tab="compose"]').click();
  await host.locator('[data-api-mode="webhook"]').click();
  await setValue('#apiWebhook', WEBHOOK_URL);
  await setValue('#webhookName', '');
  await setValue('#webhookAvatar', '');
  await setValue('#webhookThreadName', '');
  await setValue('#webhookTags', '');
  await host.locator('[data-tab="timing"]').click();
  await host.locator('[data-pace="rage"]').click();
  await setSwitch('typing', false);
  await setSwitch('dryRun', false);
  await setSwitch('crosspost', false);
  await setValue('#reactWith', '');
  await setValue('#replyTo', '');
  await setValue('#deleteAfter', '0');
  await setValue('#repeat', '1');
  await host.locator('[data-tab="compose"]').click();
}

async function clearCardFields(t) {
  const { host, waitNotice } = t;
  await t.openFold('cardBox');
  await host.locator('[data-act="clearCard"]').click();
  await waitNotice('Card cleared.');
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--no-sandbox'],
  });
  const state = {
    meReads: [], channelReads: [], guildReads: [], memberSearchReads: [],
    recentReads: [], messageReads: [], webhookMessageReads: [],
    posts: [], edits: [], webhookPosts: [], webhookEdits: [],
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitNotice, waitState, setValue, setSwitch, openFold, addButton } = t;

    // A) Card send with accent, spoiler and image.
    await tokenSetup(t);
    await openFold('cardBox');
    await setSwitch('cardOn', true);
    await setValue('#cardAccent', '#63d69b');
    await setSwitch('cardSpoiler', true);
    await setValue('#cardImage', 'https://example.com/card.png');
    await setValue('#messages', 'hello card');
    await setValue('#maxSends', '1');
    assert.equal(await text('#cardHint'), 'card on · accent #63d69b · spoiler · image');
    assert.equal(await text('#cardPreviewMeta'), 'accent #63d69b · spoiler · image');
    assert.match(await text('#cardPreviewText'), /hello card/);
    assert.equal(await host.locator('#cardPreview').isVisible(), true, 'card preview shows');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #preflightDetail');
      return el && el.textContent.includes('sends a spoiler card');
    }, null, { timeout: 5000 });
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1, 'one token send');
    const cardPost = state.posts[0];
    assert.equal(cardPost.headers.authorization, TOKEN);
    assert.equal(cardPost.body.content, undefined, 'a card sends no content');
    assert.equal(cardPost.body.flags, 32768);
    assert.equal(cardPost.body.components.length, 1);
    const container = cardPost.body.components[0];
    assert.equal(container.type, 17);
    assert.equal(container.accent_color, 6543003);
    assert.equal(container.spoiler, true);
    assert.deepEqual(container.components[0], { type: 10, content: 'hello card' });
    assert.deepEqual(container.components[1], { type: 14, divider: true, spacing: 1 });
    assert.deepEqual(container.components[2], { type: 12, items: [{ media: { url: 'https://example.com/card.png' } }] });
    assert.match(await text('#receiptNote'), /· card · the receipt never includes the token\.$/);
    await host.locator('[data-act="copyReceipt"]').click();
    await waitNotice('Run receipt copied.');
    const copied = await page.evaluate(() => window.__copied || '');
    assert.match(copied, /Card: spoiler/);
    assert.equal(copied.includes(TOKEN), false, 'the receipt never includes the token');
    await clearCardFields(t);
    assert.equal(await text('#cardHint'), 'optional · send as a components v2 card');
    assert.equal(await host.locator('#cardPreview').isVisible(), false, 'card preview hides');
    console.log('A) card send with accent, spoiler and image ok');

    // B) Card with a file component and a link button.
    await host.locator('#attachFiles').setInputFiles({ name: 'pic.png', mimeType: 'image/png', buffer: PNG });
    await addButton('Open site', 'https://example.com');
    await openFold('cardBox');
    await setSwitch('cardOn', true);
    await setValue('#cardAccent', '#ff0000');
    await setValue('#messages', 'card with file');
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1, 'one multipart card send');
    const filePost = state.posts[0];
    assert.ok(filePost.multipart, 'the card send is multipart');
    assert.equal(filePost.body.content, undefined, 'a card sends no content');
    assert.equal(filePost.body.flags, 32768);
    const fileChildren = filePost.body.components[0].components;
    assert.deepEqual(fileChildren[0], { type: 10, content: 'card with file' });
    assert.deepEqual(fileChildren[1], { type: 13, file: { url: 'attachment://pic.png' } });
    assert.deepEqual(fileChildren[2], {
      type: 1,
      components: [{ type: 2, style: 5, label: 'Open site', url: 'https://example.com' }],
    });
    assert.equal(filePost.multipart['files[0]'].filename, 'pic.png');
    await host.locator('#attachList [data-attach-remove="0"]').click();
    await host.locator('[data-act="clearButtons"]').click();
    await waitNotice('Buttons cleared.');
    await clearCardFields(t);
    console.log('B) card with file component and link button ok');

    // C) Card guards.
    await openFold('embedBox');
    await setValue('#embedTitle', 'Title');
    await openFold('cardBox');
    await setSwitch('cardOn', true);
    await setValue('#messages', 'guard card');
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitNotice('Cards cannot use an embed.');
    assert.equal(state.posts.length, 0, 'card with embed makes no request');
    await openFold('embedBox');
    await host.locator('[data-act="clearEmbed"]').click();
    await waitNotice('Embed cleared.');
    await openFold('pollBox');
    await setValue('#pollQuestion', 'Pick one');
    await setValue('#pollAnswers', 'yes\nno');
    await host.locator('[data-act="start"]').click();
    await waitNotice('Cards cannot use a poll.');
    assert.equal(state.posts.length, 0, 'card with poll makes no request');
    await setValue('#pollQuestion', '');
    await setValue('#pollAnswers', '');
    await openFold('stickerBox');
    await setValue('#stickerIds', '123456789012345678');
    await host.locator('[data-act="start"]').click();
    await waitNotice('Cards cannot use stickers.');
    assert.equal(state.posts.length, 0, 'card with stickers makes no request');
    await setValue('#stickerIds', '');
    await openFold('themeBox');
    await setValue('#themeColors', '#5865F2');
    await host.locator('[data-act="start"]').click();
    await waitNotice('Cards cannot use a theme.');
    assert.equal(state.posts.length, 0, 'card with theme makes no request');
    await openFold('themeBox');
    await host.locator('[data-act="clearTheme"]').click();
    await waitNotice('Theme cleared.');
    await openFold('cardBox');
    await setValue('#cardAccent', 'nope');
    await host.locator('[data-act="start"]').click();
    await waitNotice('Card accent must be a hex color like #63d69b.');
    assert.equal(state.posts.length, 0, 'bad accent makes no request');
    await setValue('#cardAccent', '');
    await setValue('#cardImage', 'ftp://example.com/a.png');
    await host.locator('[data-act="start"]').click();
    await waitNotice('Card image must start with http://, https:// or attachment://.');
    assert.equal(state.posts.length, 0, 'bad image makes no request');
    await setValue('#cardImage', 'attachment://missing.png');
    await host.locator('[data-act="start"]').click();
    await waitNotice('Card image needs an attached file named missing.png.');
    assert.equal(state.posts.length, 0, 'missing file image makes no request');
    await clearCardFields(t);
    console.log('C) card guards ok');

    // D) Webhook card send.
    await webhookSetup(t);
    await host.locator('[data-act="checkWebhook"]').click();
    await waitNotice('Webhook checked: "Announce" · channel ' + A + '.');
    await openFold('cardBox');
    await setSwitch('cardOn', true);
    await setValue('#cardAccent', '#ff0000');
    await setValue('#messages', 'hook card');
    await setValue('#maxSends', '1');
    state.webhookPosts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.webhookPosts.length, 1, 'one webhook send');
    const hookPost = state.webhookPosts[0];
    assert.match(hookPost.url, /[?&]with_components=true/, 'the webhook URL asks for components');
    assert.equal(hookPost.body.content, undefined, 'a card sends no content');
    assert.equal(hookPost.body.flags, 32768);
    assert.equal(hookPost.body.components[0].type, 17);
    assert.equal(hookPost.body.components[0].accent_color, 16711680);
    assert.deepEqual(hookPost.body.components[0].components[0], { type: 10, content: 'hook card' });
    assert.match(await text('#receiptNote'), /· card · the receipt never includes the token\.$/);
    console.log('D) webhook card send ok');

    // E) Message flags and scan extras.
    await tokenSetup(t);
    await openFold('recentBox');
    await host.locator('[data-act="loadRecent"]').click();
    await waitUntil(() => state.recentReads.length === 1, 8000, 'load recent');
    await waitNotice('Loaded 2 messages.');
    const recentText = await text('#recentList');
    assert.match(recentText, /1 embed · 1 file · voice message · card · silent · 1 spoiler file · flagged explicit, gore/);
    await openFold('editBox');
    await setValue('#editMessageId', MESSAGE);
    await host.locator('[data-act="loadEditMessage"]').click();
    await waitUntil(() => state.messageReads.length === 1, 8000, 'load message');
    await waitNotice('Loaded message ' + MESSAGE + ' from @Bob.');
    assert.match(await text('#editLoadNote'), /Loaded message 623456789012345678 from @Bob/);
    console.log('E) message flags and scan extras ok');

    // F) Attachment editing.
    await openFold('editBox');
    assert.equal(await host.locator('#editFiles').isVisible(), true, 'files list shows');
    assert.equal(await host.locator('#editFilesList .edit-file-row').count(), 2, 'two file rows');
    assert.equal(await text('#editFilesHint'), '2 files');
    assert.equal(await host.locator('#editFilesList .edit-file-row').first().locator('b').innerText(), 'pic.png');
    assert.equal(await host.locator('#editFilesList [data-edit-file="description"]').first().inputValue(), 'old alt');
    assert.equal(await host.locator('#editFilesList [data-edit-file="spoiler"]').first().isChecked(), true);
    assert.equal(await host.locator('#editFilesList [data-edit-file="spoiler"]').nth(1).isChecked(), false);
    await host.locator('#editFilesList [data-edit-file="description"]').first().fill('new alt');
    await host.locator('#editFilesList [data-edit-file="spoiler"]').nth(1).check();
    await setValue('#editText', '');
    assert.match(await text('#editHint'), /edits message 623456789012345678 · 2 files/);
    state.edits.length = 0;
    await host.locator('[data-act="editMessage"]').click();
    await waitUntil(() => state.edits.length === 1, 8000, 'edit files');
    assert.equal(state.edits[0].url, 'https://discord.com/api/v9/channels/' + A + '/messages/' + MESSAGE);
    assert.equal(state.edits[0].body.content, undefined, 'no text means no content field');
    assert.deepEqual(state.edits[0].body.attachments, [
      { id: FILE1, description: 'new alt', is_spoiler: true },
      { id: FILE2, description: '', is_spoiler: true },
    ]);
    await waitNotice('Edited message ' + MESSAGE + '.');
    await setValue('#editText', 'new text');
    await host.locator('[data-act="editMessage"]').click();
    await waitUntil(() => state.edits.length === 2, 8000, 'edit text and files');
    assert.equal(state.edits[1].body.content, 'new text');
    assert.equal(state.edits[1].body.attachments.length, 2);
    await setValue('#editMessageId', MESSAGE2);
    assert.equal(await host.locator('#editFiles').isVisible(), false, 'a new message ID clears the files');
    await setValue('#editMessageId', MESSAGE);
    await host.locator('[data-act="loadEditMessage"]').click();
    await waitUntil(() => state.messageReads.length === 2, 8000, 'load message again');
    await waitNotice('Loaded message ' + MESSAGE + ' from @Bob.');
    await webhookSetup(t);
    await openFold('editBox');
    await setValue('#editMessageId', MESSAGE);
    await host.locator('[data-act="loadWebhookMessage"]').click();
    await waitUntil(() => state.webhookMessageReads.length === 1, 8000, 'load webhook message');
    await waitNotice('Loaded webhook message ' + MESSAGE + ' from @Announce');
    assert.equal(await host.locator('#editFilesList .edit-file-row').count(), 1, 'one webhook file row');
    assert.equal(await host.locator('#editFilesList [data-edit-file="description"]').first().inputValue(), 'hook alt');
    await host.locator('#editFilesList [data-edit-file="description"]').first().fill('hook new alt');
    await setValue('#editText', 'hook text');
    state.webhookEdits.length = 0;
    await host.locator('[data-act="editMessage"]').click();
    await waitUntil(() => state.webhookEdits.length === 1, 8000, 'edit webhook files');
    assert.equal(state.webhookEdits[0].body.content, 'hook text');
    assert.deepEqual(state.webhookEdits[0].body.attachments, [{ id: FILE3, description: 'hook new alt', is_spoiler: false }]);
    await waitNotice('Edited message ' + MESSAGE + '.');
    console.log('F) attachment editing ok');

    // G) Member flags and server info extras.
    await tokenSetup(t);
    await openFold('membersBox');
    await setValue('#memberQuery', 'bob');
    await host.locator('[data-act="searchMembers"]').click();
    await waitUntil(() => state.memberSearchReads.length === 1, 8000, 'search members');
    await waitNotice('Found 2 members.');
    const memberText = await text('#memberList');
    assert.match(memberText, /rejoined · onboarding done/);
    assert.match(memberText, /bypasses verification · onboarding started/);
    await openFold('serverBox');
    await host.locator('[data-act="loadServer"]').click();
    await waitUntil(() => state.guildReads.length === 1, 8000, 'load server');
    await waitNotice('Loaded server "Home".');
    const serverText = await text('#serverList');
    assert.match(serverText, /locale en-US · mfa elevated · nsfw age restricted · max 500000 members · video 25 · stage video 50 · system flags 2/);
    console.log('G) member flags and server info extras ok');

    // H) Reload keeps the card and clears the loaded files; clear saved resets the notes.
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    const host2 = page.locator('#discord-spammer-host');
    assert.equal(await host2.locator('#cardOn').isChecked(), true, 'the card switch stays on');
    assert.equal(await host2.locator('#cardAccent').inputValue(), '#ff0000');
    assert.equal(await host2.locator('#editFiles').isVisible(), false, 'loaded files are gone after reload');
    await host2.locator('[data-act="clearApi"]').click();
    await waitNotice('Saved token, channel and webhook cleared.');
    assert.equal(await host2.locator('#editFiles').isVisible(), false, 'clear saved hides the files');
    console.log('H) reload and clear saved ok');

    // I) Renders.
    await tokenSetup(t);
    await openFold('cardBox');
    await setSwitch('cardOn', true);
    await setValue('#cardAccent', '#63d69b');
    await setSwitch('cardSpoiler', true);
    await setValue('#cardImage', 'https://example.com/card.png');
    await setValue('#messages', 'hello card');
    await setValue('#maxSends', '1');
    await openFold('recentBox');
    await host.locator('[data-act="loadRecent"]').click();
    await waitUntil(() => state.recentReads.length >= 2, 8000, 'recent for render');
    await waitNotice('Loaded 2 messages.');
    await openFold('editBox');
    await setValue('#editMessageId', MESSAGE);
    await host.locator('[data-act="loadEditMessage"]').click();
    await waitUntil(() => state.messageReads.length >= 3, 8000, 'message for render');
    await waitNotice('Loaded message ' + MESSAGE + ' from @Bob.');
    await openFold('membersBox');
    await setValue('#memberQuery', 'bob');
    await host.locator('[data-act="searchMembers"]').click();
    await waitUntil(() => state.memberSearchReads.length >= 2, 8000, 'members for render');
    await waitNotice('Found 2 members.');
    await openFold('serverBox');
    await host.locator('[data-act="loadServer"]').click();
    await waitUntil(() => state.guildReads.length >= 2, 8000, 'server for render');
    await waitNotice('Loaded server "Home".');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(200);
    await openFold('cardBox');
    await host.locator('#cardBox').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round142-card-1440x900.png') });
    console.log('render: panel-round142-card-1440x900.png');
    await openFold('editBox');
    await host.locator('#editBox').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round142-edit-files-1440x900.png') });
    console.log('render: panel-round142-edit-files-1440x900.png');
    await openFold('recentBox');
    await host.locator('#recentList').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round142-recent-flags-1440x900.png') });
    console.log('render: panel-round142-recent-flags-1440x900.png');
    await openFold('membersBox');
    await host.locator('#memberList').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round142-members-flags-1440x900.png') });
    console.log('render: panel-round142-members-flags-1440x900.png');
    await openFold('serverBox');
    await host.locator('#serverList').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round142-server-info-1440x900.png') });
    console.log('render: panel-round142-server-info-1440x900.png');
    const sizes = [
      { width: 1920, height: 1080, file: 'panel-round142-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round142-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round142-390x844.png' },
    ];
    for (const size of sizes) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    assert.deepEqual(t.errors, []);
    console.log('round142 ok · card messages, message flags, attachment editing and server info');
    await browser.close();
  } catch (error) {
    console.error('round142 failed:', error && error.stack ? error.stack : error);
    await browser.close();
    process.exit(1);
  }
})();
