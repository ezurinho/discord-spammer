'use strict';

// Round 116, real check in headless Chromium (preview.html, mock Discord):
// A) Embed field rows: add, fill, inline, preview, remove, bad field guard.
// B) Embed time: switch, preview, token send with fields and timestamp.
// C) Webhook forum post: thread name and tags, preflight notes, send, guards.
// D) Clear embed empties fields and time.
// E) Reload restores fields, time and webhook forum fields.
// F) Renders at 1920, 1440 and 390 px plus the embed fields fold.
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
const TAG1 = '123456789012345678';
const TAG2 = '223456789012345678';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nH0AAAAASUVORK5CYII=', 'base64');

const CHANNELS = {
  [A]: { id: A, name: 'general', type: 0, guild_id: GUILD, position: 0 },
};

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
        const headers = req.headers();
        const body = req.postDataJSON();
        state.webhookPosts.push({ body, headers, url: req.url() });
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
      const body = req.postDataJSON();
      state.posts.push({ body, headers, channelId: id });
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
  const openEmbed = async () => {
    if (!(await host.locator('#embedBox').evaluate((el) => el.open))) {
      await host.locator('#embedBox summary').click();
    }
  };
  const setEmbed = async (fields) => {
    await openEmbed();
    for (const [id, value] of Object.entries(fields)) await setValue('#' + id, value);
  };
  const addField = async (name, value, inline) => {
    await openEmbed();
    await host.locator('[data-act="addEmbedField"]').click();
    const row = host.locator('#embedFieldsList .embed-field-row').last();
    if (name) await row.locator('[data-embed-field="name"]').fill(name);
    if (value) await row.locator('[data-embed-field="value"]').fill(value);
    if (inline) await row.locator('[data-embed-field="inline"]').check();
  };
  return { page, context, errors, host, text, waitState, waitNotice, setValue, setSwitch, ensureAdvanced, openEmbed, setEmbed, addField };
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
    const { page, host, text, waitState, waitNotice, setValue, setSwitch, ensureAdvanced, openEmbed, setEmbed, addField } = t;

    // A) Embed field rows.
    await tokenSetup(t);
    await setEmbed({ embedTitle: 'Status', embedColor: '#63d69b' });
    await addField('Ping', '12 ms', true);
    assert.equal(await text('#embedFieldsHint'), '1 of 25 fields');
    assert.equal(await text('#embedHint'), 'embed on · Status · #63d69b · 1 field');
    assert.match(await text('#embedPreviewFields'), /Ping: 12 ms/);
    await addField('Note', 'all good', false);
    assert.equal(await text('#embedFieldsHint'), '2 of 25 fields');
    assert.equal(await text('#embedHint'), 'embed on · Status · #63d69b · 2 fields');
    assert.match(await text('#embedPreviewFields'), /Note: all good/);
    await host.locator('#embedFieldsList .embed-field-row').last().locator('[data-act="removeEmbedField"]').click();
    assert.equal(await text('#embedFieldsHint'), '1 of 25 fields');
    assert.equal((await text('#embedPreviewFields')).includes('Note'), false, 'the removed field leaves the preview');
    await addField('Empty', '', false);
    await setValue('#messages', 'embed fields');
    await setValue('#maxSends', '1');
    await host.locator('[data-act="start"]').click();
    await waitNotice('Embed field 2 needs a value.');
    assert.equal(state.posts.length, 0, 'a field with no value stops Start before any request');
    await host.locator('#embedFieldsList .embed-field-row').last().locator('[data-act="removeEmbedField"]').click();
    assert.equal(await text('#embedFieldsHint'), '1 of 25 fields');
    console.log('A) embed field rows, preview, remove and bad field guard ok');

    // B) Embed time and token send.
    await setSwitch('embedTimestamp', true);
    assert.equal(await text('#embedHint'), 'embed on · Status · #63d69b · 1 field · time');
    assert.match(await text('#embedPreviewFooter'), /time on/);
    await setValue('#messages', 'embed fields');
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1, 'one token send');
    const tokenPost = state.posts[0];
    assert.equal(tokenPost.headers.authorization, TOKEN, 'token mode keeps the auth header');
    assert.equal(tokenPost.body.content, 'embed fields');
    assert.equal(tokenPost.body.embeds.length, 1);
    assert.deepEqual(tokenPost.body.embeds[0].fields, [{ name: 'Ping', value: '12 ms', inline: true }]);
    assert.match(tokenPost.body.embeds[0].timestamp, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    assert.match(await text('#receiptNote'), /· embed · the receipt never includes the token\.$/);
    await host.locator('[data-act="copyReceipt"]').click();
    await waitNotice('Run receipt copied.');
    const copied = await page.evaluate(() => window.__copied || '');
    assert.match(copied, /Embed: Status/);
    assert.equal(copied.includes(TOKEN), false, 'the receipt never includes the token');
    console.log('B) embed time and token send with fields ok');

    // C) Webhook forum post with thread name and tags.
    await webhookSetup(t);
    await host.locator('[data-act="checkWebhook"]').click();
    await waitNotice('Webhook checked: "News bot" · channel ' + A + '.');
    await setValue('#webhookThreadName', 'News post');
    await setValue('#webhookTags', TAG1 + ',' + TAG2);
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #preflightDetail');
      return el && el.textContent.includes('starts a forum post: News post') && el.textContent.includes('applies 2 tags');
    }, null, { timeout: 5000 });
    assert.match(await text('#preflightDetail'), /starts a forum post: News post/);
    assert.match(await text('#preflightDetail'), /applies 2 tags/);
    await setValue('#messages', 'forum post');
    await setValue('#maxSends', '1');
    state.webhookPosts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.webhookPosts.length, 1, 'one webhook send');
    const hookPost = state.webhookPosts[0];
    assert.equal(hookPost.headers.authorization, undefined, 'webhook send sends no auth header');
    assert.equal(hookPost.body.content, 'forum post');
    assert.equal(hookPost.body.thread_name, 'News post');
    assert.deepEqual(hookPost.body.applied_tags, [TAG1, TAG2]);
    assert.equal(hookPost.body.embeds.length, 1);
    assert.deepEqual(hookPost.body.embeds[0].fields, [{ name: 'Ping', value: '12 ms', inline: true }]);
    assert.match(hookPost.body.embeds[0].timestamp, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    console.log('C) webhook forum post with thread name and tags ok');

    // C2) Webhook forum guards.
    await setValue('#webhookThreadName', '');
    await host.locator('[data-act="start"]').click();
    await waitNotice('Tag IDs need a thread name.');
    assert.equal(state.webhookPosts.length, 1, 'tags without a thread name make no request');
    await setValue('#webhookThreadName', 'Post');
    await setValue('#webhookTags', 'bad');
    await host.locator('[data-act="start"]').click();
    await waitNotice('Tag IDs must be 15 to 22 digits.');
    assert.equal(state.webhookPosts.length, 1, 'a bad tag ID makes no request');
    await setValue('#webhookTags', TAG1);
    await setValue('#apiWebhook', WEBHOOK + '?thread_id=' + MSG1);
    await host.locator('[data-act="start"]').click();
    await waitNotice('Use a thread ID in the URL or a thread name, not both.');
    assert.equal(state.webhookPosts.length, 1, 'a thread ID and a thread name make no request');
    await setValue('#apiWebhook', WEBHOOK);
    await setValue('#webhookThreadName', 'News post');
    await setValue('#webhookTags', TAG1 + ',' + TAG2);
    console.log('C2) webhook forum guards ok');

    // D) Clear embed.
    await host.locator('[data-tab="compose"]').click();
    await openEmbed();
    await host.locator('[data-act="clearEmbed"]').click();
    await waitNotice('Embed cleared.');
    for (const id of ['embedTitle', 'embedUrl', 'embedDescription', 'embedColor', 'embedFooter', 'embedImage', 'embedThumbnail', 'embedAuthor']) {
      assert.equal(await host.locator('#' + id).inputValue(), '', id + ' is empty');
    }
    assert.equal(await host.locator('#embedTimestamp').isChecked(), false, 'the time switch turns off');
    assert.equal(await host.locator('#embedFieldsList .embed-field-row').count(), 0, 'the field rows leave');
    assert.equal(await text('#embedFieldsHint'), '0 of 25 fields');
    assert.equal(await text('#embedHint'), 'optional · rich card with title and text');
    assert.equal(await host.locator('#embedPreview').isVisible(), false, 'the preview hides');
    console.log('D) clear embed clears fields and time ok');

    // E) Reload restores fields, time and webhook forum fields.
    await setEmbed({ embedTitle: 'Status', embedColor: '#63d69b' });
    await addField('Ping', '12 ms', true);
    await setSwitch('embedTimestamp', true);
    await setValue('#messages', 'embed fields');
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    assert.equal(await host.locator('#embedTitle').inputValue(), 'Status');
    assert.equal(await host.locator('#embedFieldsList .embed-field-row').count(), 1, 'one field row comes back');
    assert.equal(await host.locator('#embedFieldsList [data-embed-field="name"]').inputValue(), 'Ping');
    assert.equal(await host.locator('#embedFieldsList [data-embed-field="value"]').inputValue(), '12 ms');
    assert.equal(await host.locator('#embedFieldsList [data-embed-field="inline"]').isChecked(), true);
    assert.equal(await host.locator('#embedTimestamp').isChecked(), true, 'the time switch comes back');
    assert.equal(await host.locator('#embedBox').evaluate((el) => el.open), true, 'the fold opens by itself');
    assert.equal(await text('#embedHint'), 'embed on · Status · #63d69b · 1 field · time');
    assert.equal(await host.locator('#webhookThreadName').inputValue(), 'News post');
    assert.equal(await host.locator('#webhookTags').inputValue(), TAG1 + ',' + TAG2);
    console.log('E) reload restores fields, time and webhook forum fields ok');

    // F) Renders.
    await ensureAdvanced();
    await host.locator('[data-tab="compose"]').click();
    await openEmbed();
    await setValue('#messages', '**gm chat** the embed has *fields*\n> dry run keeps this safe');
    await setValue('#maxSends', '2');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #preflightDetail');
      return el && el.textContent.includes('starts a forum post: News post') && el.textContent.includes('sends an embed');
    }, null, { timeout: 5000 });
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round116-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round116-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round116-390x844.png' },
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
      const box = document.querySelector('#discord-spammer-host #embedBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round116-fields-1440x900.png') });
    console.log('render: panel-round116-fields-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round116 ok · embed fields, time and webhook forum posts');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round116:', error.message); process.exit(1); });
