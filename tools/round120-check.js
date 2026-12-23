'use strict';

// Round 120, real check in headless Chromium (preview.html, mock Discord):
// A) Theme fold: colors, angle, mix, base, preview and preflight.
// B) Guards: bad color, too many colors, bad angle and webhook themes.
// C) Token send with shared_client_theme and receipt line.
// D) Forward tool: one message reference, default channel and bad IDs.
// E) Webhook tag picker: load tags, toggle chips, max 5, no token, text channel.
// F) Reload restores the theme fields.
// G) Renders at 1920, 1440 and 390 px plus the theme fold and forward box.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const FORUM = '333333333333333333';
const GUILD = '111111111111111111';
const MSG1 = '723456789012345678';
const MSG2 = '823456789012345678';
const USER_ID = '300234059000000001';
const TOKEN = 'test-token.payload.signature';
const HOOK_ID = '123456789012345678';
const HOOK_TOKEN = 'fake-token';
const WEBHOOK = 'https://discord.com/api/webhooks/' + HOOK_ID + '/' + HOOK_TOKEN;
const WEBHOOK_TEXT = 'https://discord.com/api/webhooks/' + HOOK_ID + '/fake-text';
const TAG_IDS = [
  '111111111111111111',
  '222222222222222222',
  '333333333333333333',
  '444444444444444444',
  '555555555555555555',
  '666666666666666666',
];
const TAGS = [
  { id: TAG_IDS[0], name: 'News' },
  { id: TAG_IDS[1], name: 'Guide' },
  { id: TAG_IDS[2], name: 'Showcase' },
  { id: TAG_IDS[3], name: 'Help' },
  { id: TAG_IDS[4], name: 'Event' },
  { id: TAG_IDS[5], name: 'Other' },
];

const CHANNELS = {
  [A]: { id: A, name: 'general', type: 0, guild_id: GUILD, position: 0 },
  [FORUM]: { id: FORUM, name: 'news', type: 15, guild_id: GUILD, available_tags: TAGS },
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
        const token = parts[parts.length - 1];
        const channelId = token === 'fake-text' ? A : FORUM;
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: cors,
          body: JSON.stringify({ id: HOOK_ID, name: 'News bot', channel_id: channelId, guild_id: GUILD, type: 1 }),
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
          body: JSON.stringify({ id: state.webhookPosts.length % 2 ? MSG1 : MSG2, channel_id: FORUM }),
        });
      }
    }
    const id = parts[4];
    if (req.method() === 'POST' && parts[5] === 'messages') {
      const headers = req.headers();
      const body = req.postDataJSON();
      if (body && body.message_reference && body.message_reference.type === 1) {
        state.forwards.push({ body, headers, channelId: id });
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: cors,
          body: JSON.stringify({ id: MSG2 }),
        });
      }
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
  await setValue('#reactWith', '');
  await setValue('#replyTo', '');
  await setValue('#deleteAfter', '0');
  await setValue('#repeat', '1');
  await host.locator('[data-tab="compose"]').click();
}

async function webhookSetup(t, url) {
  const { host, setValue, setSwitch, ensureAdvanced } = t;
  await ensureAdvanced();
  await host.locator('[data-tab="compose"]').click();
  await host.locator('[data-api-mode="webhook"]').click();
  await setValue('#apiWebhook', url || WEBHOOK);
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
  const state = { posts: [], forwards: [], webhookGets: [], webhookPosts: [] };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitState, waitNotice, setValue, setSwitch, ensureAdvanced, openFold } = t;

    // A) Theme fold.
    await tokenSetup(t);
    await openFold('themeBox');
    await setValue('#themeColors', '#5865F2, #7258F2');
    await setValue('#themeAngle', '90');
    await setValue('#themeMix', '58');
    await setValue('#themeBase', '1');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #themeHint');
      return el && el.textContent.includes('theme on · 2 colors · angle 90° · mix 58 · dark');
    }, null, { timeout: 5000 });
    assert.match(await text('#themeHint'), /theme on · 2 colors · angle 90° · mix 58 · dark/);
    const preview = await host.locator('#themePreview').evaluate((node) => ({ hidden: node.hidden, bg: node.style.background }));
    assert.equal(preview.hidden, false, 'the theme preview shows');
    assert.match(preview.bg, /linear-gradient\(90deg/);
    assert.match(preview.bg, /rgb\(88, 101, 242\)/);
    await setValue('#messages', 'theme test');
    await setValue('#maxSends', '1');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #preflightDetail');
      return el && el.textContent.includes('shares a theme with 2 colors');
    }, null, { timeout: 5000 });
    assert.match(await text('#preflightDetail'), /shares a theme with 2 colors/);
    console.log('A) theme fold, preview and preflight ok');

    // B) Guards.
    await setValue('#themeColors', 'nope');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #themeHint');
      return el && el.textContent.includes('Theme color 1 must be a hex color.');
    }, null, { timeout: 5000 });
    await host.locator('[data-act="start"]').click();
    await waitNotice('Theme color 1 must be a hex color.');
    assert.equal(state.posts.length, 0, 'a bad theme color makes no request');
    await setValue('#themeColors', '#5865F2, #7258F2, #9858F2, #BE58F2, #E558F2, #123456');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #themeHint');
      return el && el.textContent.includes('Use up to 5 theme colors.');
    }, null, { timeout: 5000 });
    await host.locator('[data-act="start"]').click();
    await waitNotice('Use up to 5 theme colors.');
    assert.equal(state.posts.length, 0, 'six theme colors make no request');
    await setValue('#themeColors', '#5865F2, #7258F2');
    await setValue('#themeAngle', '400');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #themeHint');
      return el && el.textContent.includes('Theme angle must be 0 to 360.');
    }, null, { timeout: 5000 });
    await host.locator('[data-act="start"]').click();
    await waitNotice('Theme angle must be 0 to 360.');
    assert.equal(state.posts.length, 0, 'a bad theme angle makes no request');
    await setValue('#themeAngle', '90');
    console.log('B) theme guards ok');

    // C) Token send with shared_client_theme.
    state.posts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1, 'one token send');
    const tokenPost = state.posts[0];
    assert.equal(tokenPost.headers.authorization, TOKEN, 'token mode keeps the auth header');
    assert.deepEqual(tokenPost.body.shared_client_theme, {
      colors: ['5865F2', '7258F2'],
      gradient_angle: 90,
      base_mix: 58,
      base_theme: 1,
    });
    await host.locator('[data-act="copyReceipt"]').click();
    await waitNotice('Run receipt copied.');
    const copied = await page.evaluate(() => window.__copied || '');
    assert.match(copied, /Theme: 2 colors/);
    assert.equal(copied.includes(TOKEN), false, 'the receipt never includes the token');
    assert.match(await text('#receiptNote'), /theme/);
    console.log('C) token send with shared_client_theme ok');

    // D) Webhook theme guard.
    await webhookSetup(t);
    await host.locator('[data-act="checkWebhook"]').click();
    await waitNotice('Webhook checked: "News bot" · channel ' + FORUM + '.');
    await setValue('#messages', 'theme test');
    await setValue('#maxSends', '1');
    await host.locator('[data-act="start"]').click();
    await waitNotice('Themes need token mode.');
    assert.equal(state.webhookPosts.length, 0, 'webhook mode blocks themes before any request');
    console.log('D) webhook theme guard ok');

    // E) Forward tool.
    await tokenSetup(t);
    await openFold('forwardBox');
    await setValue('#forwardMessage', MSG1);
    await setValue('#forwardChannel', FORUM);
    await page.waitForFunction((id) => {
      const el = document.querySelector('#discord-spammer-host #forwardHint');
      return el && el.textContent.includes('forwards message ' + id);
    }, MSG1, { timeout: 5000 });
    await host.locator('[data-act="forwardMessage"]').click();
    await waitNotice('Forwarded message ' + MSG1 + '.');
    assert.equal(state.forwards.length, 1, 'one forward request');
    assert.equal(state.forwards[0].channelId, A, 'the forward lands in the target channel');
    assert.equal(state.forwards[0].headers.authorization, TOKEN, 'the forward uses the token');
    assert.deepEqual(state.forwards[0].body, {
      message_reference: { type: 1, message_id: MSG1, channel_id: FORUM },
    });
    assert.match(await text('#log'), /forwarded message/);
    await setValue('#forwardChannel', '');
    await host.locator('[data-act="forwardMessage"]').click();
    await waitNotice('Forwarded message ' + MSG1 + '.');
    assert.equal(state.forwards.length, 2, 'a second forward request');
    assert.equal(state.forwards[1].body.message_reference.channel_id, A, 'empty from channel uses the target channel');
    await setValue('#forwardMessage', 'abc');
    await host.locator('[data-act="forwardMessage"]').click();
    await waitNotice('Forward message ID must be 15 to 22 digits.');
    assert.equal(state.forwards.length, 2, 'a bad message ID makes no request');
    await setValue('#forwardMessage', MSG1);
    await setValue('#forwardChannel', 'abc');
    await host.locator('[data-act="forwardMessage"]').click();
    await waitNotice('From channel ID must be 15 to 22 digits.');
    assert.equal(state.forwards.length, 2, 'a bad from channel makes no request');
    console.log('E) forward tool ok');

    // F) Webhook tag picker.
    await webhookSetup(t);
    await host.locator('[data-act="loadWebhookTags"]').click();
    await waitNotice('Loaded 6 tags.');
    assert.equal(await host.locator('#webhookTagChips .tag-chip').count(), 6, 'six tag chips show');
    assert.match(await text('#webhookTagNote'), /6 tags loaded · 0 picked/);
    await host.locator('#webhookTagChips .tag-chip').nth(0).click();
    await waitNotice('Tag added.');
    assert.equal(await host.locator('#webhookTags').inputValue(), TAG_IDS[0]);
    assert.equal(await host.locator('#webhookTagChips .tag-chip').nth(0).getAttribute('aria-pressed'), 'true');
    await host.locator('#webhookTagChips .tag-chip').nth(1).click();
    await waitNotice('Tag added.');
    assert.equal(await host.locator('#webhookTags').inputValue(), TAG_IDS[0] + ', ' + TAG_IDS[1]);
    await host.locator('#webhookTagChips .tag-chip').nth(0).click();
    await waitNotice('Tag removed.');
    assert.equal(await host.locator('#webhookTags').inputValue(), TAG_IDS[1]);
    for (const n of [2, 3, 4, 5]) {
      await host.locator('#webhookTagChips .tag-chip').nth(n).click();
      await waitNotice('Tag added.');
    }
    assert.equal(await host.locator('#webhookTags').inputValue(), TAG_IDS.slice(1).join(', '));
    await host.locator('#webhookTagChips .tag-chip').nth(0).click();
    await waitNotice('Use up to 5 tag IDs.');
    assert.equal(await host.locator('#webhookTags').inputValue(), TAG_IDS.slice(1).join(', '), 'a sixth tag is blocked');
    await setValue('#apiToken', '');
    await host.locator('[data-act="loadWebhookTags"]').click();
    await waitNotice('Add a token in token mode to load tags.');
    assert.match(await text('#webhookTagNote'), /Add a token in token mode to load tags./);
    await setValue('#apiToken', TOKEN);
    await setValue('#apiWebhook', WEBHOOK_TEXT);
    await host.locator('[data-act="loadWebhookTags"]').click();
    await waitNotice('This webhook is not in a forum or media channel.');
    assert.match(await text('#webhookTagNote'), /This webhook is not in a forum or media channel./);
    await setValue('#apiWebhook', WEBHOOK);
    console.log('F) webhook tag picker ok');

    // G) Reload restores the theme fields.
    await tokenSetup(t);
    await openFold('themeBox');
    await setValue('#themeColors', '#5865F2, #7258F2');
    await setValue('#themeAngle', '90');
    await setValue('#themeMix', '58');
    await setValue('#themeBase', '1');
    await setValue('#messages', 'theme test');
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    assert.equal(await host.locator('#themeColors').inputValue(), '#5865F2, #7258F2', 'the theme colors come back');
    assert.equal(await host.locator('#themeAngle').inputValue(), '90', 'the theme angle comes back');
    assert.equal(await host.locator('#themeBase').inputValue(), '1', 'the theme base comes back');
    assert.equal(await host.locator('#themeBox').evaluate((node) => node.open), true, 'the theme fold opens by itself');
    assert.match(await text('#themeHint'), /theme on · 2 colors/);
    assert.equal(await host.locator('#forwardMessage').inputValue(), '', 'forward fields stay in memory only');
    console.log('G) reload restores the theme fields ok');

    // H) Renders.
    await ensureAdvanced();
    await host.locator('[data-tab="compose"]').click();
    await host.locator('[data-api-mode="token"]').click();
    await openFold('themeBox');
    await openFold('forwardBox');
    await setValue('#themeColors', '#5865F2, #7258F2');
    await setValue('#themeAngle', '90');
    await setValue('#themeMix', '58');
    await setValue('#themeBase', '1');
    await setValue('#forwardMessage', MSG1);
    await setValue('#forwardChannel', FORUM);
    await setValue('#messages', '**gm chat** the message has a *theme*\n> dry run keeps this safe');
    await setValue('#maxSends', '2');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #preflightDetail');
      return el && el.textContent.includes('shares a theme with 2 colors');
    }, null, { timeout: 5000 });
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round120-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round120-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round120-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => {
        const box = document.querySelector('#discord-spammer-host #themeBox');
        if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(240);
      const fit = await page.evaluate(() => {
        const shellNode = document.querySelector('#discord-spammer-host .shell');
        const box = document.querySelector('#discord-spammer-host #themeBox');
        const s = shellNode.getBoundingClientRect();
        const b = box.getBoundingClientRect();
        return {
          boxInside: b.left >= s.left - 1 && b.right <= s.right + 1,
          noSideScroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          shellNoSideScroll: shellNode.scrollWidth <= shellNode.clientWidth + 1,
        };
      });
      assert.equal(fit.boxInside, true, size.file + ': the theme fold fits inside the shell');
      assert.equal(fit.noSideScroll, true, size.file + ': no sideways scroll');
      assert.equal(fit.shellNoSideScroll, true, size.file + ': the shell has no sideways scroll');
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #forwardBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round120-forward-1440x900.png') });
    console.log('render: panel-round120-forward-1440x900.png');
    await webhookSetup(t);
    await host.locator('[data-act="loadWebhookTags"]').click();
    await waitNotice('Loaded 6 tags.');
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #webhookFields');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round120-tags-1440x900.png') });
    console.log('render: panel-round120-tags-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round120 ok · shared client theme, message forward and webhook tag picker');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round120:', error.message); process.exit(1); });
