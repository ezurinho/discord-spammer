'use strict';

// Round 118, real check in headless Chromium (preview.html, mock Discord):
// A) Attachment alt text and link button rows with the chip preview.
// B) Guards: missing label, missing URL, bad URL and over-long alt text.
// C) Token multipart send with alt text and link buttons.
// D) Webhook send with link buttons and with_components=true.
// E) Clear buttons empties the list.
// F) Reload restores the link buttons.
// G) Renders at 1920, 1440 and 390 px plus the buttons fold.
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
const HOOK_TOKEN = 'fake-token';
const WEBHOOK = 'https://discord.com/api/webhooks/' + HOOK_ID + '/' + HOOK_TOKEN;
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
      'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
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
        state.webhookGets.push({ url: req.url(), headers: req.headers() });
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: cors,
          body: JSON.stringify({ id: HOOK_ID, name: 'News bot', channel_id: A, guild_id: GUILD, type: 1 }),
        });
      }
      if (req.method() === 'POST') {
        const headers = req.headers();
        const contentType = headers['content-type'] || '';
        const raw = (req.postDataBuffer() || Buffer.alloc(0)).toString('utf8');
        const multipart = contentType.includes('multipart/form-data') ? parseMultipart(raw, contentType) : null;
        const body = multipart ? JSON.parse(multipart.payload_json.value) : req.postDataJSON();
        state.webhookPosts.push({ body, headers, url: req.url(), multipart });
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: cors,
          body: JSON.stringify({ id: state.webhookPosts.length % 2 ? MSG1 : MSG2, channel_id: A }),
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
  const openButtons = async () => {
    if (!(await host.locator('#buttonsBox').evaluate((el) => el.open))) {
      await host.locator('#buttonsBox summary').click();
    }
  };
  const addButton = async (label, url) => {
    await openButtons();
    await host.locator('[data-act="addButton"]').click();
    const row = host.locator('#buttonsList .button-row').last();
    if (label) await row.locator('[data-button-field="label"]').fill(label);
    if (url) await row.locator('[data-button-field="url"]').fill(url);
  };
  const attachPng = async () => {
    await host.locator('#attachFiles').setInputFiles({ name: 'pic.png', mimeType: 'image/png', buffer: PNG });
  };
  return { page, context, errors, host, text, waitState, waitNotice, setValue, setSwitch, ensureAdvanced, openButtons, addButton, attachPng };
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
  const state = { posts: [], webhookGets: [], webhookPosts: [] };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitState, waitNotice, setValue, setSwitch, ensureAdvanced, openButtons, addButton, attachPng } = t;

    // A) Alt text and link button rows.
    await tokenSetup(t);
    await attachPng();
    assert.equal(await host.locator('#attachList .attach-alt').count(), 1, 'one alt text input');
    await host.locator('#attachList .attach-alt').fill('A small cat');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #preflightDetail');
      return el && el.textContent.includes('sends 1 attachment') && el.textContent.includes('1 alt text');
    }, null, { timeout: 5000 });
    assert.match(await text('#preflightDetail'), /sends 1 attachment/);
    assert.match(await text('#preflightDetail'), /1 alt text/);
    await addButton('Open site', 'https://example.com');
    assert.equal(await text('#buttonsHint'), 'buttons on · 1 button');
    assert.equal(await text('#buttonsCount'), '1 of 5 buttons');
    assert.equal(await text('#buttonsPreview'), 'Open site');
    await addButton('News', 'https://example.com/news');
    assert.equal(await text('#buttonsHint'), 'buttons on · 2 buttons');
    assert.equal(await text('#buttonsCount'), '2 of 5 buttons');
    assert.equal(await host.locator('#buttonsPreview span').count(), 2, 'two preview chips');
    await host.locator('#buttonsList .button-row').last().locator('[data-act="removeButton"]').click();
    assert.equal(await text('#buttonsHint'), 'buttons on · 1 button');
    assert.equal(await text('#buttonsCount'), '1 of 5 buttons');
    assert.equal(await host.locator('#buttonsPreview span').count(), 1, 'one preview chip');
    console.log('A) alt text and link button rows with preview ok');

    // B) Guards.
    await setValue('#messages', 'alt text and buttons');
    await setValue('#maxSends', '1');
    await addButton('Bad', '');
    await host.locator('[data-act="start"]').click();
    await waitNotice('Button 2 needs a URL.');
    assert.equal(state.posts.length, 0, 'a button with no URL makes no request');
    await host.locator('#buttonsList .button-row').last().locator('[data-button-field="url"]').fill('ftp://example.com');
    await host.locator('[data-act="start"]').click();
    await waitNotice('Button 2 URL must start with http:// or https://.');
    assert.equal(state.posts.length, 0, 'a bad button URL makes no request');
    await host.locator('#buttonsList .button-row').last().locator('[data-button-field="label"]').fill('');
    await host.locator('#buttonsList .button-row').last().locator('[data-button-field="url"]').fill('https://example.com/bad');
    await host.locator('[data-act="start"]').click();
    await waitNotice('Button 2 needs a label.');
    assert.equal(state.posts.length, 0, 'a button with no label makes no request');
    await host.locator('#buttonsList .button-row').last().locator('[data-act="removeButton"]').click();
    await page.evaluate(() => {
      const el = document.querySelector('#discord-spammer-host #attachList .attach-alt');
      el.value = 'a'.repeat(1025);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await host.locator('[data-act="start"]').click();
    await waitNotice('Alt text for pic.png is over 1024 characters.');
    assert.equal(state.posts.length, 0, 'over-long alt text makes no request');
    await host.locator('#attachList .attach-alt').fill('A small cat');
    console.log('B) alt text and button guards ok');

    // C) Token multipart send with alt text and link buttons.
    state.posts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1, 'one token send');
    const tokenPost = state.posts[0];
    assert.equal(tokenPost.headers.authorization, TOKEN, 'token mode keeps the auth header');
    assert.ok(tokenPost.multipart, 'the send is multipart');
    assert.equal(tokenPost.body.content, 'alt text and buttons');
    assert.deepEqual(tokenPost.body.attachments, [{ id: 0, filename: 'pic.png', description: 'A small cat' }]);
    assert.deepEqual(tokenPost.body.components, [{
      type: 1,
      components: [{ type: 2, style: 5, label: 'Open site', url: 'https://example.com' }],
    }]);
    assert.equal(tokenPost.multipart['files[0]'].filename, 'pic.png');
    assert.match(await text('#receiptNote'), /· 1 file · the receipt never includes the token\.$/);
    await host.locator('[data-act="copyReceipt"]').click();
    await waitNotice('Run receipt copied.');
    const copied = await page.evaluate(() => window.__copied || '');
    assert.match(copied, /Buttons: 1 link button/);
    assert.equal(copied.includes(TOKEN), false, 'the receipt never includes the token');
    console.log('C) token multipart send with alt text and link buttons ok');

    // D) Webhook send with link buttons and with_components=true.
    await webhookSetup(t);
    await host.locator('[data-act="checkWebhook"]').click();
    await waitNotice('Webhook checked: "News bot" · channel ' + A + '.');
    await setValue('#messages', 'alt text and buttons');
    await setValue('#maxSends', '1');
    state.webhookPosts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.webhookPosts.length, 1, 'one webhook send');
    const hookPost = state.webhookPosts[0];
    assert.equal(hookPost.headers.authorization, undefined, 'webhook send sends no auth header');
    assert.match(hookPost.url, /[?&]with_components=true/, 'the webhook URL asks for components');
    assert.equal(hookPost.body.content, 'alt text and buttons');
    assert.deepEqual(hookPost.body.components, [{
      type: 1,
      components: [{ type: 2, style: 5, label: 'Open site', url: 'https://example.com' }],
    }]);
    console.log('D) webhook send with link buttons and with_components ok');

    // E) Clear buttons.
    await host.locator('[data-tab="compose"]').click();
    await openButtons();
    await host.locator('[data-act="clearButtons"]').click();
    await waitNotice('Buttons cleared.');
    assert.equal(await host.locator('#buttonsList .button-row').count(), 0, 'the button rows leave');
    assert.equal(await text('#buttonsCount'), '0 of 5 buttons');
    assert.equal(await text('#buttonsHint'), 'optional · link buttons under the message');
    assert.equal(await host.locator('#buttonsPreview').isVisible(), false, 'the preview hides');
    console.log('E) clear buttons ok');

    // F) Reload restores the link buttons.
    await addButton('Open site', 'https://example.com');
    await setValue('#messages', 'alt text and buttons');
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    assert.equal(await host.locator('#buttonsList .button-row').count(), 1, 'one button row comes back');
    assert.equal(await host.locator('#buttonsList [data-button-field="label"]').inputValue(), 'Open site');
    assert.equal(await host.locator('#buttonsList [data-button-field="url"]').inputValue(), 'https://example.com');
    assert.equal(await host.locator('#buttonsBox').evaluate((el) => el.open), true, 'the fold opens by itself');
    assert.equal(await text('#buttonsHint'), 'buttons on · 1 button');
    assert.equal(await host.locator('#attachList .attach-alt').count(), 0, 'files stay in memory only');
    console.log('F) reload restores the link buttons ok');

    // G) Renders.
    await ensureAdvanced();
    await host.locator('[data-tab="compose"]').click();
    await host.locator('[data-api-mode="token"]').click();
    await attachPng();
    await host.locator('#attachList .attach-alt').fill('A small cat');
    await openButtons();
    await setValue('#messages', '**gm chat** the message has *buttons*\n> dry run keeps this safe');
    await setValue('#maxSends', '2');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #preflightDetail');
      return el && el.textContent.includes('adds 1 link button') && el.textContent.includes('1 alt text');
    }, null, { timeout: 5000 });
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round118-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round118-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round118-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => {
        const box = document.querySelector('#discord-spammer-host #apiBox');
        if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'start' });
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(240);
      const fit = await page.evaluate(() => {
        const shellNode = document.querySelector('#discord-spammer-host .shell');
        const box = document.querySelector('#discord-spammer-host #apiBox');
        const s = shellNode.getBoundingClientRect();
        const b = box.getBoundingClientRect();
        return {
          boxInside: b.left >= s.left - 1 && b.right <= s.right + 1,
          noSideScroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          shellNoSideScroll: shellNode.scrollWidth <= shellNode.clientWidth + 1,
        };
      });
      assert.equal(fit.boxInside, true, size.file + ': the API box fits inside the shell');
      assert.equal(fit.noSideScroll, true, size.file + ': no sideways scroll');
      assert.equal(fit.shellNoSideScroll, true, size.file + ': the shell has no sideways scroll');
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #buttonsBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round118-buttons-1440x900.png') });
    console.log('render: panel-round118-buttons-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round118 ok · attachment alt text and link buttons');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round118:', error.message); process.exit(1); });
