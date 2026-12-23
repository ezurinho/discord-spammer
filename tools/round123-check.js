'use strict';

// Round 123, real check in headless Chromium (preview.html, mock Discord):
// A) Server sticker picker: load, toggle, cap and remove.
// B) Recent messages: load, edit target, reply target and delete twice.
// C) Reload clears memory lists; clear saved resets notes and blocks loads.
// D) Renders at 1920, 1440 and 390 px plus the sticker chips.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const GUILD = '111111111111111111';
const MSG1 = '723456789012345678';
const MSG2 = '823456789012345678';
const ST1 = '923456789012345678';
const ST2 = '933456789012345678';
const ST3 = '943456789012345678';
const ST4 = '953456789012345678';
const USER_ID = '300234059000000001';
const TOKEN = 'test-token.payload.signature';
const STICKER_ITEMS = () => [
  { id: ST1, name: 'Party', description: 'Fun', tags: 'party' },
  { id: ST2, name: 'Cat', description: 'Meow', tags: 'cat' },
  { id: ST3, name: 'Wave', description: 'Hi', tags: 'wave' },
  { id: ST4, name: 'Star', description: 'Shine', tags: 'star' },
];
const RECENT_ITEMS = () => [
  { id: MSG1, content: 'first recent', author: { username: 'ezur', global_name: 'Ezur' }, timestamp: '2026-12-23T07:00:00.000Z' },
  { id: MSG2, content: 'second recent', author: { username: 'bob' }, timestamp: '2026-12-22T06:00:00.000Z' },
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
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[5] === 'stickers') {
      state.stickerReads.push({ url: req.url(), headers: req.headers() });
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify(state.stickers),
      });
    }
    const id = parts[4];
    if (req.method() === 'GET' && parts[5] === 'messages' && parts.length === 6 && id === A) {
      state.recentReads.push({ url: req.url(), headers: req.headers() });
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify(state.recentItems),
      });
    }
    if (req.method() === 'DELETE' && parts[5] === 'messages' && parts.length === 7 && id === A) {
      const messageId = parts[6];
      state.deleteRequests.push({ messageId, url: req.url(), headers: req.headers() });
      state.recentItems = state.recentItems.filter((row) => row.id !== messageId);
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
    stickers: STICKER_ITEMS(),
    recentItems: RECENT_ITEMS(),
    stickerReads: [],
    recentReads: [],
    deleteRequests: [],
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitNotice, setValue, ensureAdvanced, openFold } = t;

    // A) Server sticker picker: load, toggle, cap and remove.
    await tokenSetup(t);
    await setValue('#stickerIds', '');
    await host.locator('[data-act="loadStickers"]').click();
    await waitUntil(() => state.stickerReads.length === 1, 8000, 'sticker read');
    assert.equal(state.stickerReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/stickers');
    assert.equal(state.stickerReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded 4 stickers.');
    assert.equal(await host.locator('#stickerChips .tag-chip').count(), 4, 'four sticker chips');
    assert.match(await text('#stickerNote'), /4 stickers loaded · 0 picked/);
    await host.locator('#stickerChips .tag-chip[data-sticker-id="' + ST1 + '"]').click();
    await waitNotice('Sticker added.');
    assert.equal(await host.locator('#stickerIds').inputValue(), ST1);
    assert.match(await host.locator('#stickerNote').textContent(), /4 stickers loaded · 1 picked/);
    await host.locator('#stickerChips .tag-chip[data-sticker-id="' + ST2 + '"]').click();
    await host.locator('#stickerChips .tag-chip[data-sticker-id="' + ST3 + '"]').click();
    assert.equal(await host.locator('#stickerIds').inputValue(), ST1 + ', ' + ST2 + ', ' + ST3);
    await host.locator('#stickerChips .tag-chip[data-sticker-id="' + ST4 + '"]').click();
    await waitNotice('Use up to 3 sticker IDs.');
    assert.equal(await host.locator('#stickerIds').inputValue(), ST1 + ', ' + ST2 + ', ' + ST3, 'a fourth sticker is blocked');
    await host.locator('#stickerChips .tag-chip[data-sticker-id="' + ST2 + '"]').click();
    await waitNotice('Sticker removed.');
    assert.equal(await host.locator('#stickerIds').inputValue(), ST1 + ', ' + ST3);
    assert.equal(await host.locator('#stickerChips .tag-chip[data-sticker-id="' + ST2 + '"]').getAttribute('aria-pressed'), 'false');
    console.log('A) server sticker picker ok');

    // B) Recent messages: load, edit target, reply target and delete twice.
    await openFold('recentBox');
    await host.locator('[data-act="loadRecent"]').click();
    await waitUntil(() => state.recentReads.length === 1, 8000, 'recent read');
    assert.equal(state.recentReads[0].url, 'https://discord.com/api/v9/channels/' + A + '/messages?limit=10');
    assert.equal(state.recentReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded 2 messages.');
    assert.equal(await host.locator('#recentList .recent-row').count(), 2, 'two recent rows');
    assert.match(await text('#recentNote'), /2 messages loaded\./);
    const recentText = await host.locator('#recentList').innerText();
    assert.match(recentText, /@Ezur/);
    assert.match(recentText, /first recent/);
    assert.match(recentText, new RegExp('ID ' + MSG1));
    await host.locator('[data-act="recentEdit"][data-id="' + MSG1 + '"]').click();
    await waitNotice('Edit target filled.');
    assert.equal(await host.locator('#editMessageId').inputValue(), MSG1);
    assert.equal(await host.locator('#editBox').evaluate((node) => node.open), true, 'the edit fold opens');
    await host.locator('[data-act="recentReply"][data-id="' + MSG2 + '"]').click();
    await waitNotice('Reply target filled in TIMING.');
    assert.equal(await host.locator('#replyTo').inputValue(), MSG2);
    await host.locator('[data-act="recentDelete"][data-id="' + MSG1 + '"]').click();
    await waitNotice('Press delete again to remove message ' + MSG1 + '.');
    assert.equal(state.deleteRequests.length, 0, 'the first delete press only arms');
    assert.equal(await host.locator('[data-act="recentDelete"][data-id="' + MSG1 + '"]').innerText(), 'sure?');
    await host.locator('[data-act="recentDelete"][data-id="' + MSG1 + '"]').click();
    await waitUntil(() => state.deleteRequests.length === 1, 8000, 'delete request');
    assert.equal(state.deleteRequests[0].messageId, MSG1);
    assert.equal(state.deleteRequests[0].url, 'https://discord.com/api/v9/channels/' + A + '/messages/' + MSG1);
    assert.equal(state.deleteRequests[0].headers.authorization, TOKEN);
    await waitNotice('Deleted message ' + MSG1 + '.');
    assert.match(await text('#log'), /deleted message/);
    await waitUntil(async () => (await host.locator('#recentList .recent-row').count()) === 1, 8000, 'one row left');
    assert.match(await text('#recentNote'), /1 message loaded\./);
    await host.locator('[data-act="recentDelete"][data-id="' + MSG2 + '"]').click();
    await waitNotice('Press delete again to remove message ' + MSG2 + '.');
    await host.locator('[data-act="recentDelete"][data-id="' + MSG2 + '"]').click();
    await waitUntil(() => state.deleteRequests.length === 2, 8000, 'second delete request');
    await waitNotice('Deleted message ' + MSG2 + '.');
    await waitUntil(async () => (await host.locator('#recentList .recent-row').count()) === 0, 8000, 'no rows left');
    assert.match(await text('#recentNote'), /No recent messages\./);
    await host.locator('[data-act="loadRecent"]').click();
    await waitUntil(() => state.recentReads.length === 2, 8000, 'second recent read');
    await waitNotice('No recent messages.');
    console.log('B) recent messages picker ok');

    // C) Reload clears memory lists; clear saved resets notes and blocks loads.
    state.recentItems = RECENT_ITEMS();
    await host.locator('[data-act="loadStickers"]').click();
    await waitNotice('Loaded 4 stickers.');
    await openFold('recentBox');
    await host.locator('[data-act="loadRecent"]').click();
    await waitNotice('Loaded 2 messages.');
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    assert.equal(await host.locator('#stickerChips .tag-chip').count(), 0, 'sticker chips stay in memory only');
    assert.equal(await host.locator('#stickerChips').isHidden(), true);
    assert.match(await host.locator('#stickerNote').textContent(), /Load the server stickers with a saved token\./);
    assert.equal(await host.locator('#recentList .recent-row').count(), 0, 'recent rows stay in memory only');
    assert.equal(await host.locator('#recentList').isHidden(), true);
    assert.match(await host.locator('#recentNote').textContent(), /Load the last messages with a saved token\./);
    assert.equal(await host.locator('#editMessageId').inputValue(), '', 'edit message ID stays in memory only');
    await ensureAdvanced();
    await host.locator('[data-tab="compose"]').click();
    await openFold('recentBox');
    await host.locator('[data-act="clearApi"]').click();
    await waitNotice('Saved token, channel and webhook cleared.');
    assert.match(await host.locator('#stickerNote').textContent(), /Load the server stickers with a saved token\./);
    assert.match(await host.locator('#recentNote').textContent(), /Load the last messages with a saved token\./);
    await host.locator('[data-act="loadStickers"]').click();
    await waitNotice('Add a token in token mode to load stickers.');
    await host.locator('[data-act="loadRecent"]').click();
    await waitNotice('Add a token in token mode to load recent messages.');
    console.log('C) reload and clear saved ok');

    // D) Renders.
    state.stickers = STICKER_ITEMS();
    state.recentItems = RECENT_ITEMS();
    await tokenSetup(t);
    await setValue('#stickerIds', '');
    await host.locator('[data-act="loadStickers"]').click();
    await waitNotice('Loaded 4 stickers.');
    await host.locator('#stickerChips .tag-chip[data-sticker-id="' + ST1 + '"]').click();
    await waitNotice('Sticker added.');
    await openFold('recentBox');
    await host.locator('[data-act="loadRecent"]').click();
    await waitNotice('Loaded 2 messages.');
    await setValue('#messages', '**gm chat** the recent list is ready\n> dry run keeps this safe');
    await setValue('#maxSends', '2');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round123-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round123-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round123-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => {
        const box = document.querySelector('#discord-spammer-host #recentBox');
        if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(240);
      const fit = await page.evaluate(() => {
        const shellNode = document.querySelector('#discord-spammer-host .shell');
        const box = document.querySelector('#discord-spammer-host #recentBox');
        const s = shellNode.getBoundingClientRect();
        const b = box.getBoundingClientRect();
        return {
          boxInside: b.left >= s.left - 1 && b.right <= s.right + 1,
          noSideScroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          shellNoSideScroll: shellNode.scrollWidth <= shellNode.clientWidth + 1,
        };
      });
      assert.equal(fit.boxInside, true, size.file + ': the recent box fits inside the shell');
      assert.equal(fit.noSideScroll, true, size.file + ': no sideways scroll');
      assert.equal(fit.shellNoSideScroll, true, size.file + ': the shell has no sideways scroll');
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #stickerChips');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round123-stickers-1440x900.png') });
    console.log('render: panel-round123-stickers-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round123 ok · server sticker picker, recent messages picker and delete');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round123:', error.message); process.exit(1); });
