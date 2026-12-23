'use strict';

// Round 114, real check in headless Chromium (preview.html, mock Discord):
// A) Mode switch: token fields hide, webhook fields show, bad URL notice.
// B) Check webhook: name and channel line, readiness and preflight note.
// C) Webhook send: JSON body, username and avatar, no auth header, receipt.
// D) Webhook with files and poll: multipart payload_json and files[0].
// E) Delete sent and delete after through the webhook delete endpoint.
// F) Token-only features are blocked in webhook mode with clear notices.
// G) Token mode still works after switching back.
// H) Renders at 1920, 1440 and 390 px plus the webhook box.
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
      const token = parts[5];
      if (req.method() === 'GET') {
        state.webhookGets.push({ url: req.url(), headers: req.headers() });
        if (token === 'bad-token') {
          return route.fulfill({ status: 401, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: '401: Unauthorized' }) });
        }
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: cors,
          body: JSON.stringify({ id: HOOK_ID, name: 'News bot', channel_id: A, guild_id: GUILD, type: 1 }),
        });
      }
      if (req.method() === 'POST') {
        const raw = (req.postDataBuffer() || Buffer.alloc(0)).toString('utf8');
        const headers = req.headers();
        const contentType = headers['content-type'] || '';
        const multipart = contentType.includes('multipart/form-data') ? parseMultipart(raw, contentType) : null;
        const body = multipart ? JSON.parse(multipart.payload_json.value) : req.postDataJSON();
        state.webhookPosts.push({ body, raw, headers, multipart, url: req.url(), at: Date.now() });
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: cors,
          body: JSON.stringify({ id: state.webhookPosts.length % 2 ? MSG1 : MSG2, channel_id: A }),
        });
      }
      if (req.method() === 'DELETE' && parts[6] === 'messages') {
        state.webhookDeletes.push({ url: req.url(), headers: req.headers(), messageId: parts[7] });
        return route.fulfill({ status: 204, headers: cors });
      }
    }
    const id = parts[4];
    if (req.method() === 'POST' && parts[5] === 'messages') {
      const raw = (req.postDataBuffer() || Buffer.alloc(0)).toString('utf8');
      const headers = req.headers();
      const contentType = headers['content-type'] || '';
      const multipart = contentType.includes('multipart/form-data') ? parseMultipart(raw, contentType) : null;
      const body = multipart ? JSON.parse(multipart.payload_json.value) : req.postDataJSON();
      state.posts.push({ body, raw, headers, channelId: id, multipart, at: Date.now() });
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ id: state.posts.length % 2 ? MSG1 : MSG2 }),
      });
    }
    if (req.method() === 'DELETE' && parts[5] === 'messages') {
      state.deletes.push({ url: req.url(), headers: req.headers(), messageId: parts[6] });
      return route.fulfill({ status: 204, headers: cors });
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
  const waitLog = (want, timeout = 8000) => page.waitForFunction((value) => {
    const el = document.querySelector('#discord-spammer-host #log');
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
  const pickFiles = async (files) => {
    await host.locator('#attachFiles').setInputFiles(files);
  };
  return { page, context, errors, host, text, waitState, waitNotice, waitLog, setValue, setSwitch, ensureAdvanced, pickFiles };
}

async function webhookSetup(t, opts) {
  const { host, setValue, setSwitch, ensureAdvanced } = t;
  await ensureAdvanced();
  await host.locator('[data-tab="compose"]').click();
  await host.locator('[data-api-mode="webhook"]').click();
  await setValue('#apiWebhook', (opts && opts.url) || WEBHOOK);
  await setValue('#webhookName', (opts && opts.username) || '');
  await setValue('#webhookAvatar', (opts && opts.avatar) || '');
  await host.locator('[data-tab="timing"]').click();
  await host.locator('[data-pace="rage"]').click();
  await setSwitch('typing', false);
  await setSwitch('dryRun', false);
  await setSwitch('crosspost', false);
  await setValue('#reactWith', '');
  await setValue('#replyTo', '');
  await setValue('#deleteAfter', '0');
  await setValue('#legitDelay', '1');
  await setValue('#repeat', '1');
  await host.locator('[data-tab="compose"]').click();
}

async function setPoll(t, question, answers, duration, multi) {
  const { host, setValue, setSwitch } = t;
  if (!(await host.locator('#pollBox').evaluate((el) => el.open))) {
    await host.locator('#pollBox summary').click();
  }
  await setValue('#pollQuestion', question);
  await setValue('#pollAnswers', answers);
  await setValue('#pollDuration', String(duration == null ? 24 : duration));
  await setSwitch('pollMulti', multi === true);
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--no-sandbox'],
  });
  const state = {
    posts: [],
    deletes: [],
    webhookGets: [],
    webhookPosts: [],
    webhookDeletes: [],
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitState, waitNotice, waitLog, setValue, setSwitch, ensureAdvanced, pickFiles } = t;

    // A) Mode switch and bad URL.
    await ensureAdvanced();
    await host.locator('[data-tab="compose"]').click();
    assert.equal(await host.locator('#tokenFields').isVisible(), true, 'token fields show by default');
    assert.equal(await host.locator('#webhookFields').isVisible(), false, 'webhook fields start hidden');
    await host.locator('[data-api-mode="webhook"]').click();
    assert.equal(await host.locator('#tokenFields').isVisible(), false, 'token fields hide in webhook mode');
    assert.equal(await host.locator('#webhookFields').isVisible(), true, 'webhook fields show in webhook mode');
    assert.equal(await host.locator('#apiTitle').textContent(), 'SEND BY WEBHOOK');
    assert.equal(await host.locator('#apiSub').textContent(), 'Discord webhook');
    assert.match(await text('#apiNote'), /webhook URL stays in this browser/);
    assert.equal(await text('#apiName'), 'Add a webhook URL.');
    await setValue('#apiWebhook', 'not a url');
    assert.equal(await text('#apiName'), 'Webhook URL is not valid.');
    assert.equal(await text('#webhookState'), 'Webhook URL is not valid.');
    await host.locator('[data-act="checkWebhook"]').click();
    await waitNotice('Webhook URL is not valid.');
    await setValue('#messages', 'hook one');
    await setValue('#maxSends', '1');
    await host.locator('[data-act="start"]').click();
    await waitNotice('Webhook URL is not valid.');
    assert.equal(state.webhookPosts.length, 0, 'a bad webhook URL stops Start before any request');
    console.log('A) mode switch, bad URL and Start block ok');

    // B) Check webhook, readiness and preflight.
    await setValue('#apiWebhook', WEBHOOK);
    await host.locator('[data-act="checkWebhook"]').click();
    await waitNotice('Webhook checked: "News bot" · channel ' + A + '.');
    assert.equal(await text('#apiName'), 'Webhook "News bot" · channel ' + A + ' · ready');
    assert.equal(await text('#webhookState'), 'Webhook URL saved in this browser.');
    assert.equal(await text('#readyToken'), 'webhook');
    assert.equal(await text('#readyChannel'), 'ready');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #preflightDetail');
      return el && el.textContent.includes('sends by webhook');
    }, null, { timeout: 5000 });
    assert.match(await text('#preflightDetail'), /sends by webhook/);
    assert.equal(state.webhookGets.length, 1, 'one webhook check call');
    assert.equal(state.webhookGets[0].headers.authorization, undefined, 'webhook check sends no auth header');
    assert.equal(state.webhookGets[0].url.includes('fake-token'), true, 'the webhook token is in the URL path');
    console.log('B) check webhook, readiness and preflight note ok');

    // C) Webhook send: JSON body, username and avatar, no auth header.
    await webhookSetup(t, { username: 'News bot', avatar: 'https://example.com/a.png' });
    await host.locator('[data-act="checkWebhook"]').click();
    await waitNotice('Webhook checked: "News bot" · channel ' + A + '.');
    await setValue('#messages', 'hook one');
    await setValue('#maxSends', '1');
    state.webhookPosts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.webhookPosts.length, 1, 'one webhook send');
    const first = state.webhookPosts[0];
    assert.equal(first.url, 'https://discord.com/api/v9/webhooks/' + HOOK_ID + '/' + HOOK_TOKEN + '?wait=true');
    assert.equal(first.headers.authorization, undefined, 'webhook send sends no auth header');
    assert.match(first.headers['content-type'], /^application\/json/, 'a webhook send without files stays JSON');
    assert.equal(first.body.content, 'hook one');
    assert.equal(first.body.username, 'News bot');
    assert.equal(first.body.avatar_url, 'https://example.com/a.png');
    assert.equal(first.body.nonce, undefined, 'webhook send has no nonce');
    assert.match(await text('#log'), /webhook "News bot" · sent · hook one/);
    await host.locator('[data-act="copyReceipt"]').click();
    await waitNotice('Run receipt copied.');
    const copied = await page.evaluate(() => window.__copied || '');
    assert.match(copied, /Channel: webhook "News bot"/, 'the receipt names the webhook');
    assert.equal(copied.includes('fake-token'), false, 'the receipt never includes the webhook token');
    const stored = await page.evaluate(() => ({
      api: localStorage.getItem('ds.api.v1') || '',
      config: localStorage.getItem('ds.config.v1') || '',
      webhook: localStorage.getItem('ds.webhook.v1') || '',
    }));
    assert.equal(stored.api.includes('fake-token'), false, 'ds.api.v1 never holds the webhook token');
    assert.equal(stored.api.includes('webhooks'), false, 'ds.api.v1 never holds the webhook URL');
    assert.equal(stored.config.includes('fake-token'), false, 'ds.config.v1 never holds the webhook token');
    assert.equal(stored.webhook.includes('fake-token'), true, 'the webhook URL lives in ds.webhook.v1');
    console.log('C) webhook JSON send, username, avatar, receipt and secret storage ok');

    // D) Webhook with files and poll: multipart payload_json and files[0].
    await setPoll(t, 'Best color?', 'green\nblue', 24, false);
    await pickFiles([
      { name: 'shot.png', mimeType: 'image/png', buffer: PNG },
      { name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('hello file') },
    ]);
    await waitNotice('Attached 2 files.');
    await setValue('#messages', 'hook file');
    await setValue('#maxSends', '1');
    state.webhookPosts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.webhookPosts.length, 1, 'one webhook file send');
    const second = state.webhookPosts[0];
    assert.ok(second.multipart, 'the webhook file send is multipart');
    assert.equal(second.headers.authorization, undefined, 'webhook multipart sends no auth header');
    assert.equal(second.body.content, 'hook file');
    assert.equal(second.body.username, 'News bot');
    assert.equal(second.body.poll.question.text, 'Best color?');
    assert.equal(second.body.poll.answers.length, 2);
    assert.equal(second.multipart['files[0]'].filename, 'shot.png');
    assert.equal(second.multipart['files[1]'].filename, 'note.txt');
    assert.match(await text('#receiptNote'), /· 2 files · poll 2 answers · the receipt never includes the token\.$/);
    console.log('D) webhook multipart with files and poll ok');

    // E) Delete sent and delete after through the webhook delete endpoint.
    await host.locator('[data-act="clearAttachments"]').click();
    await waitNotice('Attachments cleared.');
    await setPoll(t, '', '', 24, false);
    await setValue('#messages', 'hook delete');
    await setValue('#maxSends', '1');
    state.webhookPosts.length = 0;
    state.webhookDeletes.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    await host.locator('[data-act="deleteSent"]').click();
    await waitNotice('Deleted 1 sent message.');
    assert.equal(state.webhookDeletes.length, 1, 'one webhook delete call');
    assert.equal(state.webhookDeletes[0].url, 'https://discord.com/api/v9/webhooks/' + HOOK_ID + '/' + HOOK_TOKEN + '/messages/' + MSG1);
    assert.equal(state.webhookDeletes[0].headers.authorization, undefined, 'webhook delete sends no auth header');
    assert.match(await text('#log'), /webhook "News bot" · deleted · hook delete/);
    // Delete after 1 second.
    await host.locator('[data-tab="timing"]').click();
    await setValue('#deleteAfter', '1');
    await host.locator('[data-tab="compose"]').click();
    await setValue('#messages', 'hook after');
    await setValue('#maxSends', '1');
    state.webhookPosts.length = 0;
    state.webhookDeletes.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    await waitLog('webhook "News bot" · deleted · hook after', 8000);
    assert.equal(state.webhookDeletes.length, 1, 'one delete after call');
    assert.equal(state.webhookDeletes[0].messageId, MSG1);
    await host.locator('[data-tab="timing"]').click();
    await setValue('#deleteAfter', '0');
    await host.locator('[data-tab="compose"]').click();
    console.log('E) webhook delete sent and delete after ok');

    // F) Token-only features are blocked in webhook mode.
    await host.locator('[data-tab="timing"]').click();
    await setValue('#replyTo', MSG1);
    await host.locator('[data-tab="compose"]').click();
    await setValue('#messages', 'block one');
    await setValue('#maxSends', '1');
    state.webhookPosts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitNotice('Reply to message works with token mode only.');
    assert.equal(state.webhookPosts.length, 0, 'reply blocks the webhook send');
    await host.locator('[data-tab="timing"]').click();
    await setValue('#replyTo', '');
    await setValue('#reactWith', '🔥');
    await host.locator('[data-tab="compose"]').click();
    await host.locator('[data-act="start"]').click();
    await waitNotice('Reactions work with token mode only.');
    assert.equal(state.webhookPosts.length, 0, 'reaction blocks the webhook send');
    await host.locator('[data-tab="timing"]').click();
    await setValue('#reactWith', '');
    await setSwitch('crosspost', true);
    await host.locator('[data-tab="compose"]').click();
    await host.locator('[data-act="start"]').click();
    await waitNotice('Publish works with token mode only.');
    assert.equal(state.webhookPosts.length, 0, 'publish blocks the webhook send');
    await host.locator('[data-tab="timing"]').click();
    await setSwitch('crosspost', false);
    await host.locator('[data-tab="compose"]').click();
    console.log('F) reply, reaction and publish blocks ok');

    // G) Token mode still works after switching back.
    await host.locator('[data-api-mode="token"]').click();
    assert.equal(await host.locator('#tokenFields').isVisible(), true, 'token fields come back');
    assert.equal(await host.locator('#webhookFields').isVisible(), false, 'webhook fields hide in token mode');
    await setValue('#apiChannel', A);
    await setValue('#apiExtra', '');
    await setValue('#apiToken', TOKEN);
    await host.locator('[data-act="checkToken"]').click();
    await waitNotice('Token belongs to @ezur.');
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #general.');
    await setValue('#messages', 'token one');
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1, 'one token send');
    assert.equal(state.posts[0].headers.authorization, TOKEN, 'token mode keeps the auth header');
    assert.equal(state.posts[0].body.content, 'token one');
    console.log('G) token mode still works ok');

    // H) Renders.
    await webhookSetup(t, { username: 'News bot', avatar: 'https://example.com/a.png' });
    await host.locator('[data-act="checkWebhook"]').click();
    await waitNotice('Webhook checked: "News bot" · channel ' + A + '.');
    await setValue('#messages', '**gm chat** the webhook is *awake*\n> dry run keeps this safe');
    await setValue('#maxSends', '2');
    await setPoll(t, 'Best color?', 'green\nblue', 24, false);
    await pickFiles([
      { name: 'shot.png', mimeType: 'image/png', buffer: PNG },
      { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello file') },
    ]);
    await waitNotice('Attached 2 files.');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #preflightDetail');
      return el && el.textContent.includes('sends by webhook') && el.textContent.includes('sends 2 attachments');
    }, null, { timeout: 5000 });
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round114-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round114-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round114-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => window.scrollTo(0, 0));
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
      const box = document.querySelector('#discord-spammer-host #apiBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round114-webhook-1440x900.png') });
    console.log('render: panel-round114-webhook-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round114 ok · webhook mode');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round114:', error.message); process.exit(1); });
