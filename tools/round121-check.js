'use strict';

// Round 121, real check in headless Chromium (preview.html, mock Discord):
// A) Attachment spoiler flag, pin switch and preflight.
// B) Token send with is_spoiler metadata and pin after send.
// C) Pin failure warning; the send still counts.
// D) Webhook pin guard.
// E) Edit message tool: PATCH body, no pings and bad input guards.
// F) Reload restores the pin switch; edit fields stay in memory only.
// G) Renders at 1920, 1440 and 390 px plus the pin switch.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const GUILD = '111111111111111111';
const MSG1 = '723456789012345678';
const MSG2 = '823456789012345678';
const USER_ID = '300234059000000001';
const TOKEN = 'test-token.payload.signature';
const HOOK_ID = '123456789012345678';
const WEBHOOK = 'https://discord.com/api/webhooks/' + HOOK_ID + '/fake-token';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nH0AAAAASUVORK5CYII=', 'base64');

const CHANNELS = {
  [A]: { id: A, name: 'general', type: 0, guild_id: GUILD, position: 0 },
};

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

async function openPage(browser, state) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.addInitScript(() => {
    try {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async (text) => { window.__copied = text; } },
      });
    } catch (_) {}
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !/status of (400|401|403|404|429|503)|Failed to load resource/.test(message.text())) errors.push(message.text());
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
        body: JSON.stringify({ id: USER_ID, username: 'ezur', global_name: 'Ezur', discriminator: '0', bot: false }),
      });
    }
    const parts = url.pathname.split('/');
    if (parts[3] === 'webhooks') {
      if (req.method() === 'GET') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: cors,
          body: JSON.stringify({ id: HOOK_ID, name: 'News bot', channel_id: A, guild_id: GUILD, type: 1 }),
        });
      }
      if (req.method() === 'POST') {
        const body = req.postDataJSON();
        state.webhookPosts.push({ body, headers: req.headers(), url: req.url() });
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: cors,
          body: JSON.stringify({ id: MSG1, channel_id: A }),
        });
      }
    }
    const id = parts[4];
    if (req.method() === 'POST' && parts[5] === 'messages') {
      const headers = req.headers();
      const contentType = headers['content-type'] || '';
      const raw = (req.postDataBuffer() || Buffer.alloc(0)).toString('utf8');
      const multipart = contentType.includes('multipart/form-data') ? parseMultipart(raw, contentType) : null;
      const body = multipart ? JSON.parse(multipart.payload_json.value) : req.postDataJSON();
      state.posts.push({ body, headers, channelId: id, multipart });
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ id: state.posts.length % 2 ? MSG1 : MSG2 }),
      });
    }
    if (req.method() === 'PUT' && parts[5] === 'messages' && parts[6] === 'pins') {
      const messageId = parts[7];
      state.pins.push({ messageId, headers: req.headers(), url: req.url() });
      if (state.pinFail) {
        return route.fulfill({
          status: 403,
          contentType: 'application/json',
          headers: cors,
          body: JSON.stringify({ code: 50013, message: 'Missing Permissions' }),
        });
      }
      return route.fulfill({ status: 204, headers: cors, body: '' });
    }
    if (req.method() === 'PATCH' && parts[5] === 'messages') {
      const messageId = parts[6];
      const body = req.postDataJSON();
      state.edits.push({ messageId, body, headers: req.headers(), url: req.url() });
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ id: messageId, content: body.content }),
      });
    }
    const info = CHANNELS[id] || { id, name: 'general', type: 0, guild_id: GUILD };
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: cors,
      body: JSON.stringify(info),
    });
  });
  await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 404, body: '{}' }));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 404, body: 'nf' }));
  const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host .shell');
  const host = page.locator('#discord-spammer-host');
  const text = (selector) => host.locator(selector).innerText();
  const waitState = (names, timeout = 20000) => page.waitForFunction((list) => {
    const el = document.querySelector('#discord-spammer-host #state');
    return el && list.includes(el.textContent);
  }, names, { timeout });
  const waitNotice = (want, timeout = 8000) => page.waitForFunction((value) => {
    const el = document.querySelector('#discord-spammer-host #notice');
    return el && el.textContent.includes(value);
  }, want, { timeout });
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
  const attachPng = async () => {
    await host.locator('#attachFiles').setInputFiles({ name: 'pic.png', mimeType: 'image/png', buffer: PNG });
  };
  return { page, context, errors, host, text, waitState, waitNotice, setValue, setSwitch, ensureAdvanced, openFold, attachPng };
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
  await setValue('#apiWebhook', WEBHOOK);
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

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--no-sandbox'],
  });
  const state = { posts: [], pins: [], edits: [], webhookPosts: [], pinFail: false };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitState, waitNotice, setValue, setSwitch, ensureAdvanced, openFold, attachPng } = t;

    // A) Attachment spoiler flag, pin switch and preflight.
    await tokenSetup(t);
    await attachPng();
    await host.locator('#attachList .attach-alt').fill('A small cat');
    await host.locator('#attachList .attach-spoiler input').check();
    await setValue('#messages', 'pin test');
    await setValue('#maxSends', '1');
    await host.locator('[data-tab="timing"]').click();
    await setSwitch('pinMessage', true);
    await host.locator('[data-tab="compose"]').click();
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #preflightDetail');
      return el && el.textContent.includes('pins each message') && el.textContent.includes('marks 1 file as spoiler');
    }, null, { timeout: 5000 });
    assert.match(await text('#preflightDetail'), /pins each message/);
    console.log('A) spoiler flag, pin switch and preflight ok');

    // B) Token multipart send with is_spoiler metadata and pin after send.
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1, 'one token send');
    const post = state.posts[0];
    assert.ok(post.multipart, 'the send is multipart');
    assert.equal(post.multipart['files[0]'].filename, 'SPOILER_pic.png', 'the spoiler prefix stays on the upload name');
    assert.deepEqual(post.body.attachments, [
      { id: 0, filename: 'SPOILER_pic.png', description: 'A small cat', is_spoiler: true },
    ], 'the attachments array carries is_spoiler');
    assert.equal(state.pins.length, 1, 'one pin request');
    assert.equal(state.pins[0].messageId, MSG1, 'the pin uses the sent message ID');
    assert.equal(state.pins[0].url, 'https://discord.com/api/v9/channels/' + A + '/messages/pins/' + MSG1, 'the pin uses the current route');
    assert.equal(state.pins[0].headers.authorization, TOKEN, 'the pin uses the token');
    assert.match(await text('#log'), /pinned/);
    await host.locator('[data-act="copyReceipt"]').click();
    await waitNotice('Run receipt copied.');
    const copied = await page.evaluate(() => window.__copied || '');
    assert.match(copied, /Pinned: 1 message/);
    assert.match(await text('#receiptNote'), /pinned 1/);
    console.log('B) is_spoiler metadata and pin after send ok');

    // C) Pin failure warning; the send still counts.
    state.pinFail = true;
    state.posts.length = 0;
    state.pins.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1, 'the send still goes out');
    assert.equal(state.pins.length, 1, 'the pin was tried');
    assert.match(await text('#log'), /pin failed: Missing permission in that channel\./);
    const failNote = await text('#receiptNote');
    assert.equal(failNote.includes('pinned'), false, 'a failed pin is not counted');
    state.pinFail = false;
    console.log('C) pin failure warning ok');

    // D) Webhook pin guard.
    await setValue('#messages', 'pin test');
    await setValue('#maxSends', '1');
    await webhookSetup(t);
    await setSwitch('pinMessage', true);
    await host.locator('[data-act="start"]').click();
    await waitNotice('Pin needs token mode.');
    assert.equal(state.webhookPosts.length, 0, 'webhook mode blocks pin before any request');
    console.log('D) webhook pin guard ok');

    // E) Edit message tool.
    await tokenSetup(t);
    await openFold('editBox');
    await setValue('#editMessageId', MSG1);
    await setValue('#editText', 'new text');
    await page.waitForFunction((id) => {
      const el = document.querySelector('#discord-spammer-host #editHint');
      return el && el.textContent.includes('edits message ' + id);
    }, MSG1, { timeout: 5000 });
    await host.locator('[data-act="editMessage"]').click();
    await waitNotice('Edited message ' + MSG1 + '.');
    assert.equal(state.edits.length, 1, 'one edit request');
    assert.equal(state.edits[0].messageId, MSG1, 'the edit targets the message ID');
    assert.equal(state.edits[0].url, 'https://discord.com/api/v9/channels/' + A + '/messages/' + MSG1, 'the edit uses the message route');
    assert.equal(state.edits[0].headers.authorization, TOKEN, 'the edit uses the token');
    assert.deepEqual(state.edits[0].body, { content: 'new text' }, 'the edit body has only the new text');
    assert.match(await text('#log'), /edited message/);
    await host.locator('[data-tab="timing"]').click();
    await setSwitch('noPings', true);
    await host.locator('[data-tab="compose"]').click();
    await setValue('#editText', 'new text 2');
    await host.locator('[data-act="editMessage"]').click();
    await waitNotice('Edited message ' + MSG1 + '.');
    assert.deepEqual(state.edits[1].body, { content: 'new text 2', allowed_mentions: { parse: [] } }, 'no pings adds allowed_mentions');
    await host.locator('[data-tab="timing"]').click();
    await setSwitch('noPings', false);
    await host.locator('[data-tab="compose"]').click();
    await setValue('#editMessageId', 'abc');
    await host.locator('[data-act="editMessage"]').click();
    await waitNotice('Edit message ID must be 15 to 22 digits.');
    assert.equal(state.edits.length, 2, 'a bad message ID makes no request');
    await setValue('#editMessageId', MSG1);
    await setValue('#editText', '');
    await host.locator('[data-act="editMessage"]').click();
    await waitNotice('Add the new message text.');
    assert.equal(state.edits.length, 2, 'empty text makes no request');
    await setValue('#editText', 'x'.repeat(2001));
    await host.locator('[data-act="editMessage"]').click();
    await waitNotice('New message text is over 2000 characters.');
    assert.equal(state.edits.length, 2, 'over 2000 chars makes no request');
    console.log('E) edit message tool ok');

    // F) Reload restores the pin switch; edit fields stay in memory only.
    await setValue('#editMessageId', MSG1);
    await setValue('#editText', 'new text');
    await host.locator('[data-tab="timing"]').click();
    await setSwitch('pinMessage', true);
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    assert.equal(await host.locator('#pinMessage').isChecked(), true, 'the pin switch comes back');
    assert.equal(await host.locator('#editMessageId').inputValue(), '', 'edit message ID stays in memory only');
    assert.equal(await host.locator('#editText').inputValue(), '', 'edit text stays in memory only');
    assert.match(await text('#editHint'), /optional · change one sent message/);
    console.log('F) reload restores the pin switch ok');

    // G) Renders.
    await ensureAdvanced();
    await host.locator('[data-tab="compose"]').click();
    await host.locator('[data-api-mode="token"]').click();
    await openFold('editBox');
    await setValue('#editMessageId', MSG1);
    await setValue('#editText', 'new text here');
    await setValue('#messages', '**gm chat** the message is pinned\n> dry run keeps this safe');
    await setValue('#maxSends', '2');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #preflightDetail');
      return el && el.textContent.includes('pins each message');
    }, null, { timeout: 5000 });
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round121-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round121-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round121-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => {
        const box = document.querySelector('#discord-spammer-host #editBox');
        if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(240);
      const fit = await page.evaluate(() => {
        const shellNode = document.querySelector('#discord-spammer-host .shell');
        const box = document.querySelector('#discord-spammer-host #editBox');
        const s = shellNode.getBoundingClientRect();
        const b = box.getBoundingClientRect();
        return {
          boxInside: b.left >= s.left - 1 && b.right <= s.right + 1,
          noSideScroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          shellNoSideScroll: shellNode.scrollWidth <= shellNode.clientWidth + 1,
        };
      });
      assert.equal(fit.boxInside, true, size.file + ': the edit box fits inside the shell');
      assert.equal(fit.noSideScroll, true, size.file + ': no sideways scroll');
      assert.equal(fit.shellNoSideScroll, true, size.file + ': the shell has no sideways scroll');
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await host.locator('[data-tab="timing"]').click();
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #pinMessage');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round121-pin-1440x900.png') });
    console.log('render: panel-round121-pin-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round121 ok · is_spoiler metadata, pin after send and edit message tool');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round121:', error.message); process.exit(1); });
