'use strict';

// Round 115, real check in headless Chromium (preview.html, mock Discord):
// A) Embed fold: fields, preview, hint, bad color, bad link, missing file.
// B) Token send: JSON body has embeds, receipt names the embed.
// C) Webhook send: JSON and multipart bodies have embeds.
// D) Forum thread starter carries the embed.
// E) Clear embed empties every field and hides the preview.
// F) Reload restores the embed fields and opens the fold.
// G) Renders at 1920, 1440 and 390 px plus the embed fold.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const FORUM = '223456789012345678';
const THREAD = '323456789012345678';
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
  [FORUM]: { id: FORUM, name: 'forum', type: 15, guild_id: GUILD, position: 1, flags: 0, available_tags: [] },
  [THREAD]: { id: THREAD, name: 'My thread', type: 11, guild_id: GUILD, parent_id: FORUM },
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
  await page.route('https://example.com/**', (route) => route.fulfill({
    status: 200,
    contentType: 'image/png',
    headers: { 'Access-Control-Allow-Origin': '*' },
    body: PNG,
  }));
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
        const raw = (req.postDataBuffer() || Buffer.alloc(0)).toString('utf8');
        const headers = req.headers();
        const contentType = headers['content-type'] || '';
        const multipart = contentType.includes('multipart/form-data') ? parseMultipart(raw, contentType) : null;
        const body = multipart ? JSON.parse(multipart.payload_json.value) : req.postDataJSON();
        state.webhookPosts.push({ body, raw, headers, multipart, url: req.url() });
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: cors,
          body: JSON.stringify({ id: state.webhookPosts.length % 2 ? MSG1 : MSG2, channel_id: A }),
        });
      }
    }
    const id = parts[4];
    if (req.method() === 'POST' && parts[5] === 'threads') {
      const body = req.postDataJSON();
      state.threadPosts.push({ body, headers: req.headers() });
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ id: THREAD, name: body.name, type: 11, guild_id: GUILD, parent_id: id, message: { id: MSG1 } }),
      });
    }
    if (req.method() === 'POST' && parts[5] === 'messages') {
      const raw = (req.postDataBuffer() || Buffer.alloc(0)).toString('utf8');
      const headers = req.headers();
      const contentType = headers['content-type'] || '';
      const multipart = contentType.includes('multipart/form-data') ? parseMultipart(raw, contentType) : null;
      const body = multipart ? JSON.parse(multipart.payload_json.value) : req.postDataJSON();
      state.posts.push({ body, raw, headers, channelId: id, multipart });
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
  const pickFiles = async (files) => {
    await host.locator('#attachFiles').setInputFiles(files);
  };
  const openEmbed = async () => {
    if (!(await host.locator('#embedBox').evaluate((el) => el.open))) {
      await host.locator('#embedBox summary').click();
    }
  };
  const setEmbed = async (fields) => {
    await openEmbed();
    for (const [id, value] of Object.entries(fields)) await setValue('#' + id, value);
  };
  return { page, context, errors, host, text, waitState, waitNotice, setValue, setSwitch, ensureAdvanced, pickFiles, openEmbed, setEmbed };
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
  const state = { posts: [], webhookGets: [], webhookPosts: [], threadPosts: [] };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitState, waitNotice, setValue, setSwitch, ensureAdvanced, pickFiles, openEmbed, setEmbed } = t;

    // A) Embed fold, preview and bad input guards.
    await tokenSetup(t);
    await openEmbed();
    assert.equal(await host.locator('#embedBox').isVisible(), true, 'the embed fold is visible');
    assert.equal(await text('#embedHint'), 'optional · rich card with title and text');
    await setEmbed({
      embedTitle: 'News',
      embedDescription: 'Line one\nLine two',
      embedColor: '#63d69b',
      embedAuthor: 'ezur',
      embedFooter: 'daily note',
      embedThumbnail: 'https://example.com/thumb.png',
    });
    assert.equal(await text('#embedHint'), 'embed on · News · #63d69b');
    assert.equal(await host.locator('#embedPreview').isVisible(), true, 'the preview shows');
    assert.equal(await text('#embedPreviewTitle'), 'News');
    assert.match(await text('#embedPreviewDesc'), /Line one/);
    assert.match(await text('#embedPreviewFooter'), /ezur · daily note/);
    assert.equal(await host.locator('#embedPreviewThumb').isVisible(), true, 'the thumbnail shows');
    assert.equal(await host.locator('#embedPreviewThumb').getAttribute('src'), 'https://example.com/thumb.png');
    const bar = await host.locator('#embedColorBar').evaluate((el) => getComputedStyle(el).backgroundColor);
    assert.equal(bar, 'rgb(99, 214, 155)', 'the color bar uses the hex color');
    await setValue('#messages', 'embed one');
    await setValue('#maxSends', '1');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #preflightDetail');
      return el && el.textContent.includes('sends an embed');
    }, null, { timeout: 5000 });
    assert.match(await text('#preflightDetail'), /sends an embed/);
    await setValue('#embedColor', '#12345');
    await host.locator('[data-act="start"]').click();
    await waitNotice('Use a hex color like #63d69b.');
    assert.equal(state.posts.length, 0, 'a bad color stops Start before any request');
    await setValue('#embedColor', '#63d69b');
    await setValue('#embedUrl', 'ftp://example.com');
    await host.locator('[data-act="start"]').click();
    await waitNotice('Embed URL must start with http:// or https://.');
    assert.equal(state.posts.length, 0, 'a bad link stops Start before any request');
    await setValue('#embedUrl', '');
    await setValue('#embedImage', 'attachment://missing.png');
    await host.locator('[data-act="start"]').click();
    await waitNotice('Embed image needs an attached file named missing.png.');
    assert.equal(state.posts.length, 0, 'a missing attached file stops Start before any request');
    await setValue('#embedImage', '');
    console.log('A) embed fold, preview and bad input guards ok');

    // B) Token send with the embed.
    await setValue('#messages', 'embed one');
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1, 'one token send');
    const tokenPost = state.posts[0];
    assert.equal(tokenPost.headers.authorization, TOKEN, 'token mode keeps the auth header');
    assert.equal(tokenPost.body.content, 'embed one');
    assert.equal(Array.isArray(tokenPost.body.embeds), true, 'the token body has embeds');
    assert.equal(tokenPost.body.embeds.length, 1);
    assert.equal(tokenPost.body.embeds[0].title, 'News');
    assert.equal(tokenPost.body.embeds[0].description, 'Line one\nLine two');
    assert.equal(tokenPost.body.embeds[0].color, 0x63d69b);
    assert.equal(tokenPost.body.embeds[0].footer.text, 'daily note');
    assert.equal(tokenPost.body.embeds[0].author.name, 'ezur');
    assert.equal(tokenPost.body.embeds[0].thumbnail.url, 'https://example.com/thumb.png');
    assert.match(await text('#receiptNote'), /· embed · the receipt never includes the token\.$/);
    await host.locator('[data-act="copyReceipt"]').click();
    await waitNotice('Run receipt copied.');
    const copied = await page.evaluate(() => window.__copied || '');
    assert.match(copied, /Embed: News/);
    assert.equal(copied.includes(TOKEN), false, 'the receipt never includes the token');
    console.log('B) token send with embed and receipt ok');

    // C) Webhook send with the embed in JSON and multipart.
    await webhookSetup(t);
    await host.locator('[data-act="checkWebhook"]').click();
    await waitNotice('Webhook checked: "News bot" · channel ' + A + '.');
    await setValue('#messages', 'embed hook');
    await setValue('#maxSends', '1');
    state.webhookPosts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.webhookPosts.length, 1, 'one webhook send');
    const hookPost = state.webhookPosts[0];
    assert.equal(hookPost.headers.authorization, undefined, 'webhook send sends no auth header');
    assert.equal(hookPost.body.content, 'embed hook');
    assert.equal(hookPost.body.embeds.length, 1);
    assert.equal(hookPost.body.embeds[0].title, 'News');
    assert.equal(hookPost.body.embeds[0].color, 0x63d69b);
    await pickFiles([{ name: 'shot.png', mimeType: 'image/png', buffer: PNG }]);
    await waitNotice('Attached 1 file.');
    await setValue('#embedImage', 'attachment://shot.png');
    await setValue('#messages', 'embed file');
    await setValue('#maxSends', '1');
    state.webhookPosts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.webhookPosts.length, 1, 'one webhook file send');
    const hookFile = state.webhookPosts[0];
    assert.ok(hookFile.multipart, 'the webhook file send is multipart');
    assert.equal(hookFile.headers.authorization, undefined, 'webhook multipart sends no auth header');
    assert.equal(hookFile.body.embeds.length, 1);
    assert.equal(hookFile.body.embeds[0].image.url, 'attachment://shot.png');
    assert.equal(hookFile.multipart['files[0]'].filename, 'shot.png');
    assert.match(await text('#receiptNote'), /· 1 file · embed · the receipt never includes the token\.$/);
    await host.locator('[data-act="clearAttachments"]').click();
    await waitNotice('Attachments cleared.');
    await setValue('#embedImage', '');
    console.log('C) webhook JSON and multipart sends with embed ok');

    // D) Forum thread starter carries the embed.
    await host.locator('[data-api-mode="token"]').click();
    await setValue('#apiChannel', FORUM);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Forum channel. Use a thread ID in the forum.');
    assert.equal(await host.locator('#threadBox').isVisible(), true, 'the thread box shows for a forum');
    await setValue('#messages', 'starter line\nsecond line');
    await host.locator('#threadName').fill('My thread');
    state.threadPosts.length = 0;
    await host.locator('[data-act="createThread"]').click();
    await waitNotice('Thread created: #My thread. First line sent as starter.');
    assert.equal(state.threadPosts.length, 1, 'one thread call');
    assert.equal(state.threadPosts[0].body.message.content, 'starter line');
    assert.equal(state.threadPosts[0].body.message.embeds.length, 1);
    assert.equal(state.threadPosts[0].body.message.embeds[0].title, 'News');
    assert.equal(state.threadPosts[0].headers.authorization, TOKEN, 'the token goes in the header');
    console.log('D) forum starter with embed ok');

    // E) Clear embed.
    await host.locator('[data-tab="compose"]').click();
    await openEmbed();
    await host.locator('[data-act="clearEmbed"]').click();
    await waitNotice('Embed cleared.');
    for (const id of ['embedTitle', 'embedUrl', 'embedDescription', 'embedColor', 'embedFooter', 'embedImage', 'embedThumbnail', 'embedAuthor']) {
      assert.equal(await host.locator('#' + id).inputValue(), '', id + ' is empty');
    }
    assert.equal(await text('#embedHint'), 'optional · rich card with title and text');
    assert.equal(await host.locator('#embedPreview').isVisible(), false, 'the preview hides');
    console.log('E) clear embed ok');

    // F) Reload restores the embed fields and opens the fold.
    await setEmbed({
      embedTitle: 'News',
      embedDescription: 'Line one\nLine two',
      embedColor: '#63d69b',
      embedAuthor: 'ezur',
      embedFooter: 'daily note',
      embedThumbnail: 'https://example.com/thumb.png',
    });
    await setValue('#messages', 'embed one');
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    assert.equal(await host.locator('#embedTitle').inputValue(), 'News');
    assert.equal(await host.locator('#embedDescription').inputValue(), 'Line one\nLine two');
    assert.equal(await host.locator('#embedColor').inputValue(), '#63d69b');
    assert.equal(await host.locator('#embedBox').evaluate((el) => el.open), true, 'the fold opens by itself');
    assert.equal(await text('#embedHint'), 'embed on · News · #63d69b');
    assert.equal(await host.locator('#embedPreview').isVisible(), true, 'the preview shows after reload');
    console.log('F) reload restores the embed ok');

    // G) Renders.
    await ensureAdvanced();
    await host.locator('[data-tab="compose"]').click();
    await openEmbed();
    await setValue('#messages', '**gm chat** the embed is *awake*\n> dry run keeps this safe');
    await setValue('#maxSends', '2');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #preflightDetail');
      return el && el.textContent.includes('sends an embed');
    }, null, { timeout: 5000 });
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round115-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round115-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round115-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(240);
      const fit = await page.evaluate(() => {
        const shellNode = document.querySelector('#discord-spammer-host .shell');
        const box = document.querySelector('#discord-spammer-host #embedBox');
        const s = shellNode.getBoundingClientRect();
        const b = box.getBoundingClientRect();
        return {
          boxInside: b.left >= s.left - 1 && b.right <= s.right + 1,
          noSideScroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          shellNoSideScroll: shellNode.scrollWidth <= shellNode.clientWidth + 1,
        };
      });
      assert.equal(fit.boxInside, true, size.file + ': the embed box fits inside the shell');
      assert.equal(fit.noSideScroll, true, size.file + ': no sideways scroll');
      assert.equal(fit.shellNoSideScroll, true, size.file + ': the shell has no sideways scroll');
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #embedBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round115-embed-1440x900.png') });
    console.log('render: panel-round115-embed-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round115 ok · rich embeds');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round115:', error.message); process.exit(1); });
