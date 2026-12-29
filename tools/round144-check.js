'use strict';

// Round 144, real check in headless Chromium (preview.html, mock Discord):
// A) Check channel shows the channel info card with activity, pins, position,
//    voice, forum and topic rows.
// B) The last message row has edit, reply and copy.
// C) A forum channel shows the forum rows and the flag names.
// D) A group DM shows the recipients, owner, icon, managed and app rows.
// E) A missing channel hides the card.
// F) Renders at 1920, 1440 and 390 px.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const GUILD = '111111111111111111';
const USER = '300234059000000001';
const MESSAGE = '1587047458529856789';
const TAG = '944444444444444444';
const TOKEN = 'test-token.payload.signature';

const TEXT_CHANNEL = () => ({
  id: A,
  name: 'general',
  type: 0,
  guild_id: GUILD,
  parent_id: GUILD,
  position: 3,
  topic: 'hello topic',
  last_message_id: MESSAGE,
  last_pin_timestamp: '2026-12-01T10:00:00+00:00',
  total_message_sent: 1234,
  bitrate: 64000,
  user_limit: 10,
  rtc_region: 'rotterdam',
  video_quality_mode: 2,
  default_thread_rate_limit_per_user: 5,
  default_sort_order: 1,
  default_forum_layout: 2,
  default_reaction_emoji: { emoji_id: null, emoji_name: '👍' },
  permission_overwrites: [{}, {}],
  flags: 16,
  available_tags: [{ id: TAG, name: 'bug', moderated: true }],
});

const FORUM_CHANNEL = () => ({
  id: A,
  name: 'posts',
  type: 15,
  guild_id: GUILD,
  position: 5,
  flags: 16,
  available_tags: [{ id: TAG, name: 'bug', moderated: true }],
  applied_tags: [TAG],
  default_sort_order: 0,
  default_forum_layout: 1,
  default_reaction_emoji: { emoji_id: null, emoji_name: '👍' },
  default_thread_rate_limit_per_user: 10,
});

const GROUP_DM = () => ({
  id: A,
  name: 'friends',
  type: 3,
  recipients: [{ id: USER }, { id: '300234059000000002' }],
  owner_id: USER,
  icon: 'abc',
  managed: true,
  application_id: GUILD,
  last_message_id: MESSAGE,
});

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
    const parts = url.pathname.split('/');
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
    if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts.length === 5) {
      state.channelGets += 1;
      if (state.channelMode === 'missing') return json({ message: 'Unknown Channel', code: 10003 }, 404);
      if (state.channelMode === 'forum') return json(FORUM_CHANNEL());
      if (state.channelMode === 'dm') return json(GROUP_DM());
      return json(TEXT_CHANNEL());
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
  const ensureAdvanced = async () => {
    const mode = await host.locator('.shell').getAttribute('data-ui-mode');
    if (mode !== 'advanced') await host.locator('#uiModeToggle').click();
  };
  return { page, context, errors, host, waitNotice, setValue, ensureAdvanced };
}

(async () => {
  const launch = { headless: true };
  const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  if (fs.existsSync(chrome)) launch.executablePath = chrome;
  const browser = await chromium.launch(launch);
  const state = { channelMode: 'text', channelGets: 0 };
  try {
    const t = await openPage(browser, state);
    const { page, host, waitNotice, setValue, ensureAdvanced } = t;
    const card = host.locator('#channelInfoList');
    const cardText = () => card.innerText();
    await ensureAdvanced();
    await host.locator('[data-tab="compose"]').click();
    await host.locator('[data-api-mode="token"]').click();
    await setValue('#apiChannel', A);
    await setValue('#apiExtra', '');
    await setValue('#apiToken', TOKEN);

    // A) Text channel card.
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #general.');
    assert.equal(await card.isVisible(), true, 'the channel info card shows');
    const text = await cardText();
    assert.ok(text.includes('#general'), 'the card names the channel');
    assert.ok(text.includes('ID ' + A + ' · text · position 3'), 'the card shows the ID, type and position');
    assert.ok(text.includes('1234 messages sent · last pin 2026-12-01'), 'the card shows activity and the last pin');
    assert.ok(text.includes('last message ' + MESSAGE), 'the card shows the last message');
    assert.ok(text.includes('2026-12-28 10:00'), 'the card shows the last message time');
    assert.ok(text.includes('parent ' + GUILD + ' · 2 overwrites · flags requires tag'), 'the card shows the parent, overwrites and flags');
    assert.ok(text.includes('bitrate 64000 · user limit 10 · region rotterdam · video 720p'), 'the card shows the voice rows');
    assert.ok(text.includes('thread slowmode 5 s · forum sort creation date · forum layout gallery · default reaction 👍 · 1 tag'), 'the card shows the forum rows');
    assert.ok(text.includes('topic: hello topic'), 'the card shows the topic');
    const notice = await host.locator('#notice').innerText();
    assert.ok(notice.includes('1234 messages sent'), 'the notice adds the activity text');

    // B) Last message actions.
    await host.locator('[data-act="channelInfoEdit"]').click();
    assert.equal(await host.locator('#editMessageId').inputValue(), MESSAGE, 'edit fills the message ID');
    assert.equal(await host.locator('#editBox').evaluate((node) => node.open), true, 'edit opens the edit fold');
    await waitNotice('Edit target filled.');
    await host.locator('[data-act="channelInfoReply"]').click();
    assert.equal(await host.locator('#replyTo').inputValue(), MESSAGE, 'reply fills the reply ID');
    await waitNotice('Reply target filled in TIMING.');
    await host.locator('[data-act="channelInfoCopy"]').click();
    await waitNotice('Last message ID copied.');
    assert.equal(await page.evaluate(() => window.__copied), MESSAGE, 'copy copies the last message ID');

    // C) Forum channel card.
    state.channelMode = 'forum';
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Forum channel. Use a thread ID in the forum.');
    const forumText = await cardText();
    assert.ok(forumText.includes('#posts'), 'the forum card names the channel');
    assert.ok(forumText.includes('ID ' + A + ' · forum · position 5'), 'the forum card shows the type and position');
    assert.ok(forumText.includes('flags requires tag'), 'the forum card shows the flag names');
    assert.ok(forumText.includes('thread slowmode 10 s · forum sort latest activity · forum layout list · default reaction 👍 · 1 tag · 1 applied tag'), 'the forum card shows the forum rows');

    // D) Group DM card.
    state.channelMode = 'dm';
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Direct messages are blocked.');
    const dmText = await cardText();
    assert.ok(dmText.includes('#friends'), 'the DM card names the channel');
    assert.ok(dmText.includes('ID ' + A + ' · group dm'), 'the DM card shows the type');
    assert.ok(dmText.includes('2 recipients · owner ' + USER + ' · icon abc · managed · app ' + GUILD), 'the DM card shows the group DM rows');
    assert.ok(dmText.includes('last message ' + MESSAGE), 'the DM card shows the last message');

    // E) Missing channel hides the card.
    state.channelMode = 'missing';
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel not found. Check the channel ID.');
    assert.equal(await card.isVisible(), false, 'the card hides on a missing channel');

    // F) Renders.
    state.channelMode = 'text';
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #general.');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    await card.scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round144-1440x900.png') });
    console.log('render: panel-round144-1440x900.png');
    const sizes = [
      { width: 1920, height: 1080, file: 'panel-round144-1920x1080.png' },
      { width: 390, height: 844, file: 'panel-round144-390x844.png' },
    ];
    for (const size of sizes) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    assert.deepEqual(t.errors, []);
    console.log('round144 ok · channel info extras');
    await browser.close();
  } catch (error) {
    console.error('round144 failed:', error && error.stack ? error.stack : error);
    await browser.close();
    process.exit(1);
  }
})();
