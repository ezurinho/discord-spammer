'use strict';

// Round 122, real check in headless Chromium (preview.html, mock Discord):
// A) Use last sent fills the edit message ID after a live send.
// B) Pins fold: pin by ID, load pins, unpin a row and unpin by ID.
// C) Bad pin IDs stop before any request.
// D) Webhook edit message with thread ID, no pings and bad input guards.
// E) Reload clears the edit and pin fields; clear saved resets the pin note.
// F) Renders at 1920, 1440 and 390 px plus the webhook edit fold.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const GUILD = '111111111111111111';
const MSG1 = '723456789012345678';
const MSG2 = '823456789012345678';
const THREAD = '223456789012345678';
const USER_ID = '300234059000000001';
const TOKEN = 'test-token.payload.signature';
const HOOK_ID = '123456789012345678';
const WEBHOOK = 'https://discord.com/api/webhooks/' + HOOK_ID + '/fake-token';
const PIN_ITEMS = () => [
  { pinned_at: '2026-12-23T01:02:03.000Z', message: { id: MSG1, content: 'pinned one', author: { username: 'ezur', global_name: 'Ezur' } } },
  { pinned_at: '2026-12-22T04:05:06.000Z', message: { id: MSG2, content: 'pinned two', author: { username: 'bob' } } },
];
const CHANNELS = {
  [A]: { id: A, name: 'general', type: 0, guild_id: GUILD, position: 0 },
};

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
      if (req.method() === 'PATCH' && parts[6] === 'messages') {
        const messageId = parts[7];
        const body = req.postDataJSON();
        state.webhookEdits.push({ messageId, body, headers: req.headers(), url: req.url() });
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: cors,
          body: JSON.stringify({ id: messageId, content: body.content }),
        });
      }
    }
    const id = parts[4];
    if (req.method() === 'POST' && parts[5] === 'messages') {
      const body = req.postDataJSON();
      state.posts.push({ body, headers: req.headers(), url: req.url() });
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ id: MSG1 }),
      });
    }
    if (req.method() === 'GET' && parts[5] === 'messages' && parts[6] === 'pins') {
      state.pinReads.push(req.url());
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ items: state.pinItems, has_more: false }),
      });
    }
    if (parts[5] === 'messages' && parts[6] === 'pins' && (req.method() === 'PUT' || req.method() === 'DELETE')) {
      const messageId = parts[7];
      if (req.method() === 'PUT') {
        state.pinRequests.push({ messageId, headers: req.headers(), url: req.url() });
        if (!state.pinItems.some((item) => item.message && item.message.id === messageId)) {
          state.pinItems.push({ pinned_at: '2026-12-23T01:02:03.000Z', message: { id: messageId, content: 'pinned now', author: { username: 'ezur' } } });
        }
        return route.fulfill({ status: 204, headers: cors, body: '' });
      }
      state.unpinRequests.push({ messageId, headers: req.headers(), url: req.url() });
      state.pinItems = state.pinItems.filter((item) => !(item.message && item.message.id === messageId));
      return route.fulfill({ status: 204, headers: cors, body: '' });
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
  return { page, context, errors, host, text, waitState, waitNotice, setValue, setSwitch, ensureAdvanced, openFold };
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
  const state = { posts: [], pinItems: PIN_ITEMS(), pinRequests: [], unpinRequests: [], pinReads: [], webhookEdits: [] };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitState, waitNotice, setValue, setSwitch, ensureAdvanced, openFold } = t;

    // A) Use last sent fills the edit message ID after a live send.
    await tokenSetup(t);
    await openFold('editBox');
    assert.equal(await host.locator('#editThreadId').isVisible(), false, 'thread ID stays hidden in token mode');
    await host.locator('[data-act="useLastSent"]').click();
    await waitNotice('Send a message first.');
    await setValue('#messages', 'last sent test');
    await setValue('#maxSends', '1');
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1, 'one live token send');
    await host.locator('[data-act="useLastSent"]').click();
    await waitNotice('Last sent message ID filled.');
    assert.equal(await host.locator('#editMessageId').inputValue(), MSG1, 'the last sent ID fills the edit field');
    console.log('A) use last sent ok');

    // B) Pins fold: pin by ID, load pins, unpin a row and unpin by ID.
    await openFold('pinBox');
    await setValue('#pinMessageId', MSG1);
    await page.waitForFunction((id) => {
      const el = document.querySelector('#discord-spammer-host #pinHint');
      return el && el.textContent.includes('message ' + id + ' ready');
    }, MSG1, { timeout: 5000 });
    await host.locator('[data-act="pinMessage"]').click();
    await waitUntil(() => state.pinRequests.length === 1, 8000, 'pin request');
    assert.equal(state.pinRequests[0].messageId, MSG1);
    assert.equal(state.pinRequests[0].url, 'https://discord.com/api/v9/channels/' + A + '/messages/pins/' + MSG1);
    assert.equal(state.pinRequests[0].headers.authorization, TOKEN);
    await waitNotice('Pinned message ' + MSG1 + '.');
    assert.match(await text('#log'), /pinned message/);
    await host.locator('[data-act="loadPins"]').click();
    await waitUntil(async () => (await host.locator('#pinList .pin-row').count()) === 2, 8000, 'pin rows');
    assert.match(await text('#pinNote'), /2 pins loaded\./);
    await waitNotice('Loaded 2 pins.');
    const rowText = await host.locator('#pinList').innerText();
    assert.match(rowText, /@Ezur/);
    assert.match(rowText, /pinned one/);
    assert.match(rowText, new RegExp('ID ' + MSG1));
    await host.locator('[data-act="unpinPin"][data-id="' + MSG2 + '"]').click();
    await waitUntil(() => state.unpinRequests.length === 1, 8000, 'row unpin request');
    assert.equal(state.unpinRequests[0].messageId, MSG2);
    assert.equal(state.unpinRequests[0].url, 'https://discord.com/api/v9/channels/' + A + '/messages/pins/' + MSG2);
    assert.equal(state.unpinRequests[0].headers.authorization, TOKEN);
    await waitNotice('Unpinned message ' + MSG2 + '.');
    await waitUntil(async () => (await host.locator('#pinList .pin-row').count()) === 1, 8000, 'one row left');
    assert.match(await text('#pinNote'), /1 pin loaded\./);
    await setValue('#pinMessageId', MSG1);
    await host.locator('[data-act="unpinMessage"]').click();
    await waitUntil(() => state.unpinRequests.length === 2, 8000, 'field unpin request');
    assert.equal(state.unpinRequests[1].messageId, MSG1);
    await waitNotice('Unpinned message ' + MSG1 + '.');
    await waitUntil(async () => (await host.locator('#pinList .pin-row').count()) === 0, 8000, 'no rows left');
    assert.match(await text('#pinNote'), /No pins in this channel\./);
    await host.locator('[data-act="loadPins"]').click();
    await waitUntil(() => state.pinReads.length >= 2, 8000, 'second pin read');
    await waitNotice('No pins in this channel.');
    console.log('B) pins manager ok');

    // C) Bad pin IDs stop before any request.
    await setValue('#pinMessageId', 'abc');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #pinHint');
      return el && el.textContent.includes('message ID must be 15 to 22 digits');
    }, null, { timeout: 5000 });
    const pinsBefore = state.pinRequests.length;
    const unpinsBefore = state.unpinRequests.length;
    await host.locator('[data-act="pinMessage"]').click();
    await waitNotice('Pin message ID must be 15 to 22 digits.');
    await host.locator('[data-act="unpinMessage"]').click();
    await waitNotice('Unpin message ID must be 15 to 22 digits.');
    assert.equal(state.pinRequests.length, pinsBefore, 'bad pin ID makes no request');
    assert.equal(state.unpinRequests.length, unpinsBefore, 'bad unpin ID makes no request');
    await setValue('#pinMessageId', '');
    console.log('C) bad pin IDs ok');

    // D) Webhook edit message with thread ID, no pings and bad input guards.
    await webhookSetup(t);
    assert.equal(await host.locator('#editBox').isVisible(), true, 'edit fold is visible in webhook mode');
    assert.equal(await host.locator('#editThreadId').isVisible(), true, 'thread ID shows in webhook mode');
    assert.equal(await host.locator('#pinBox').isVisible(), false, 'pins fold stays token only');
    await openFold('editBox');
    await setValue('#editMessageId', MSG1);
    await setValue('#editThreadId', THREAD);
    await setValue('#editText', 'new text');
    await page.waitForFunction((id) => {
      const el = document.querySelector('#discord-spammer-host #editHint');
      return el && el.textContent.includes('edits webhook message ' + id);
    }, MSG1, { timeout: 5000 });
    await host.locator('[data-act="editMessage"]').click();
    await waitUntil(() => state.webhookEdits.length === 1, 8000, 'webhook edit request');
    const edit1 = state.webhookEdits[0];
    assert.equal(edit1.messageId, MSG1);
    assert.equal(edit1.url, 'https://discord.com/api/v9/webhooks/' + HOOK_ID + '/fake-token/messages/' + MSG1 + '?thread_id=' + THREAD);
    assert.equal(edit1.headers['content-type'], 'application/json');
    assert.equal(edit1.headers.authorization, undefined);
    assert.deepEqual(edit1.body, { content: 'new text' });
    await waitNotice('Edited message ' + MSG1 + '.');
    assert.match(await text('#log'), /edited message/);
    await host.locator('[data-tab="timing"]').click();
    await setSwitch('noPings', true);
    await host.locator('[data-tab="compose"]').click();
    await setValue('#editText', 'new text 2');
    await host.locator('[data-act="editMessage"]').click();
    await waitUntil(() => state.webhookEdits.length === 2, 8000, 'second webhook edit request');
    assert.deepEqual(state.webhookEdits[1].body, { content: 'new text 2', allowed_mentions: { parse: [] } });
    await host.locator('[data-tab="timing"]').click();
    await setSwitch('noPings', false);
    await host.locator('[data-tab="compose"]').click();
    await setValue('#editThreadId', 'abc');
    await host.locator('[data-act="editMessage"]').click();
    await waitNotice('Thread ID must be 15 to 22 digits.');
    assert.equal(state.webhookEdits.length, 2, 'bad thread ID makes no request');
    await setValue('#editThreadId', THREAD);
    await setValue('#editMessageId', 'abc');
    await host.locator('[data-act="editMessage"]').click();
    await waitNotice('Edit message ID must be 15 to 22 digits.');
    await setValue('#editMessageId', MSG1);
    await setValue('#editText', '');
    await host.locator('[data-act="editMessage"]').click();
    await waitNotice('Add the new message text.');
    await setValue('#apiWebhook', '');
    await host.locator('[data-act="editMessage"]').click();
    await waitNotice('Add a webhook URL first.');
    assert.equal(state.webhookEdits.length, 2, 'bad input makes no webhook request');
    await setValue('#apiWebhook', WEBHOOK);
    console.log('D) webhook edit message ok');

    // E) Reload clears the edit and pin fields; clear saved resets the pin note.
    await setValue('#pinMessageId', MSG1);
    await setValue('#editMessageId', MSG1);
    await setValue('#editThreadId', THREAD);
    await setValue('#editText', 'keep me in memory only');
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    assert.equal(await host.locator('#editMessageId').inputValue(), '', 'edit message ID stays in memory only');
    assert.equal(await host.locator('#editText').inputValue(), '', 'edit text stays in memory only');
    assert.equal(await host.locator('#editThreadId').inputValue(), '', 'thread ID stays in memory only');
    assert.equal(await host.locator('#pinMessageId').inputValue(), '', 'pin message ID stays in memory only');
    assert.match(await text('#editHint'), /optional · change one sent message/);
    assert.match(await text('#pinHint'), /optional · pin or unpin a message/);
    await openFold('editBox');
    assert.equal(await host.locator('#editThreadId').isVisible(), true, 'webhook mode comes back after reload');
    await tokenSetup(t);
    await host.locator('[data-act="clearApi"]').click();
    await waitNotice('Saved token, channel and webhook cleared.');
    assert.equal(await host.locator('#pinMessageId').inputValue(), '');
    assert.equal(await host.locator('#editMessageId').inputValue(), '');
    assert.equal(await host.locator('#editThreadId').inputValue(), '');
    assert.match(await host.locator('#pinNote').textContent(), /Load the pins with a saved token\./);
    console.log('E) reload and clear saved ok');

    // F) Renders.
    state.pinItems = PIN_ITEMS();
    await tokenSetup(t);
    await openFold('pinBox');
    await setValue('#pinMessageId', MSG1);
    await host.locator('[data-act="loadPins"]').click();
    await waitUntil(async () => (await host.locator('#pinList .pin-row').count()) === 2, 8000, 'render pin rows');
    await setValue('#messages', '**gm chat** the pins are ready\n> dry run keeps this safe');
    await setValue('#maxSends', '2');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round122-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round122-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round122-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => {
        const box = document.querySelector('#discord-spammer-host #pinBox');
        if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(240);
      const fit = await page.evaluate(() => {
        const shellNode = document.querySelector('#discord-spammer-host .shell');
        const box = document.querySelector('#discord-spammer-host #pinBox');
        const s = shellNode.getBoundingClientRect();
        const b = box.getBoundingClientRect();
        return {
          boxInside: b.left >= s.left - 1 && b.right <= s.right + 1,
          noSideScroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          shellNoSideScroll: shellNode.scrollWidth <= shellNode.clientWidth + 1,
        };
      });
      assert.equal(fit.boxInside, true, size.file + ': the pins box fits inside the shell');
      assert.equal(fit.noSideScroll, true, size.file + ': no sideways scroll');
      assert.equal(fit.shellNoSideScroll, true, size.file + ': the shell has no sideways scroll');
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await webhookSetup(t);
    await openFold('editBox');
    await setValue('#editMessageId', MSG1);
    await setValue('#editThreadId', THREAD);
    await setValue('#editText', 'new text here');
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #editBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round122-webhook-1440x900.png') });
    console.log('render: panel-round122-webhook-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round122 ok · pins manager, webhook edit message and use last sent');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round122:', error.message); process.exit(1); });
