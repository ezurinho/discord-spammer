'use strict';

// Round 109, real check in headless Chromium (preview.html, mock Discord):
// A) Check token: 200 shows the account line, notice and log; 401 shows the
//    error; the token never shows in the line, notice or log.
// B) Channel checks: forum and voice block, thread and NSFW pass with the
//    type and flag, Check channel covers every rotation channel.
// C) Reply and TTS: POST body has message_reference and tts; no pings sets
//    replied_user false; off sends neither.
// D) Reply guards: reply with rotation blocks, bad reply ID blocks.
// E) Bucket wait: Legit waits for the reset before the next send; Rage does
//    not wait.
// F) Renders at 1920, 1440 and 390 px plus the account line and reply & tts.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const B = '223456789012345678';
const FORUM = '323456789012345678';
const VOICE = '423456789012345678';
const THREAD = '523456789012345678';
const NSFW = '623456789012345678';
const REPLY = '723456789012345678';
const USER_ID = '300234059000000001';
const TOKEN = 'test-token.payload.signature';
const BAD_TOKEN = 'bad-token.payload.signature';

const CHANNELS = {
  [A]: { id: A, name: 'general', type: 0, nsfw: false, guild_id: '1', rate_limit_per_user: 0 },
  [B]: { id: B, name: 'second', type: 0, nsfw: false, guild_id: '1', rate_limit_per_user: 0 },
  [FORUM]: { id: FORUM, name: 'forum', type: 15, nsfw: false, guild_id: '1' },
  [VOICE]: { id: VOICE, name: 'voice', type: 2, nsfw: false, guild_id: '1' },
  [THREAD]: { id: THREAD, name: 'thread', type: 11, nsfw: false, guild_id: '1', parent_id: A },
  [NSFW]: { id: NSFW, name: 'nsfw', type: 0, nsfw: true, guild_id: '1', rate_limit_per_user: 0 },
};

async function openPage(browser, state) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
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
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Expose-Headers': '*',
    };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (url.pathname === '/api/v9/users/@me') {
      const auth = req.headers()['authorization'] || '';
      if (auth === BAD_TOKEN) {
        return route.fulfill({
          status: 401,
          contentType: 'application/json',
          headers: cors,
          body: JSON.stringify({ message: '401: Unauthorized', code: 0 }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({
          id: USER_ID,
          username: 'ezur',
          global_name: 'Ezur',
          discriminator: '0',
          bot: false,
        }),
      });
    }
    const id = url.pathname.split('/')[4];
    if (req.method() === 'POST') {
      const body = req.postDataJSON();
      state.posts.push({ body, headers: req.headers(), channelId: id, at: Date.now() });
      const reply = state.respond(body, state.posts.length, id) || {};
      if (reply.delayMs) await new Promise((resolve) => setTimeout(resolve, reply.delayMs));
      return route.fulfill({
        status: reply.status || 200,
        contentType: 'application/json',
        headers: { ...cors, ...(reply.headers || {}) },
        body: JSON.stringify(reply.body || {}),
      });
    }
    const reply = state.getReply(id) || {};
    if (reply.delayMs) await new Promise((resolve) => setTimeout(resolve, reply.delayMs));
    return route.fulfill({
      status: reply.status || 200,
      contentType: 'application/json',
      headers: cors,
      body: JSON.stringify(reply.body || CHANNELS[id] || { id, name: 'general', type: 0 }),
    });
  });
  await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 404, body: '{}' }));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 404, body: 'nf' }));
  const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host .shell');
  const host = page.locator('#discord-spammer-host');
  const text = (selector) => host.locator(selector).innerText();
  const stateText = () => text('#state');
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
  const reload = async () => {
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
  };
  return { page, context, errors, host, text, stateText, waitState, waitNotice, setValue, setSwitch, ensureAdvanced, reload };
}

async function liveSetup(t, pace) {
  const { host, setValue, setSwitch, ensureAdvanced } = t;
  await ensureAdvanced();
  await setValue('#apiChannel', A);
  await setValue('#apiExtra', '');
  await setValue('#apiToken', TOKEN);
  await host.locator('[data-pace="' + pace + '"]').click();
  await host.locator('[data-tab="timing"]').click();
  await setSwitch('typing', false);
  await setSwitch('dryRun', false);
  await setValue('#legitDelay', '1');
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
    posts: [],
    respond: () => ({ status: 200, body: { id: 'm' } }),
    getReply: () => ({}),
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, stateText, waitState, waitNotice, setValue, setSwitch, ensureAdvanced } = t;

    // A) Check token: 200 shows the account, 401 shows the error.
    await setValue('#apiToken', TOKEN);
    await host.locator('[data-act="checkToken"]').click();
    await page.waitForFunction((want) => {
      const el = document.querySelector('#discord-spammer-host #apiUser');
      return el && el.textContent === want;
    }, 'Account @ezur \u00b7 ID ' + USER_ID, { timeout: 8000 });
    assert.equal(await text('#apiUser'), 'Account @ezur \u00b7 ID ' + USER_ID);
    assert.equal(await text('#notice'), 'Token belongs to @ezur.');
    assert.match(await text('#log'), /Token account checked: @ezur\./);
    assert.equal((await text('#apiUser')).includes(TOKEN), false, 'the account line hides the token');
    assert.equal((await text('#notice')).includes(TOKEN), false, 'the notice hides the token');
    assert.equal((await text('#log')).includes(TOKEN), false, 'the log hides the token');
    await setValue('#apiToken', BAD_TOKEN);
    await host.locator('[data-act="checkToken"]').click();
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #apiUser');
      return el && el.textContent === 'Token expired or invalid.';
    }, null, { timeout: 8000 });
    assert.equal(await text('#apiUser'), 'Token expired or invalid.');
    assert.equal(await text('#notice'), 'Token expired or invalid.');
    assert.match(await text('#log'), /Token check failed: Token expired or invalid\./);
    await setValue('#apiToken', TOKEN);
    console.log('A) check token 200 and 401 ok');

    // B) Channel checks: forum and voice block, thread and NSFW pass, all channels checked.
    await ensureAdvanced();
    await setValue('#apiChannel', FORUM);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Forum channel. Use a thread ID in the forum.');
    assert.equal(await text('#apiName'), 'Forum channel. Use a thread ID in the forum.');
    assert.equal(await text('#readyChannel'), 'blocked', 'readiness shows blocked for a forum');
    await host.locator('[data-act="start"]').click();
    await waitNotice('Forum channel. Use a thread ID in the forum.');
    assert.equal(state.posts.length, 0, 'a blocked forum never sends');
    assert.notEqual(await stateText(), 'RUNNING', 'a blocked forum does not start');
    await setValue('#apiChannel', VOICE);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Voice channel cannot take messages. Use a text channel.');
    assert.equal(await text('#apiName'), 'Voice channel cannot take messages. Use a text channel.');
    assert.equal(await text('#readyChannel'), 'blocked', 'readiness shows blocked for a voice channel');
    await setValue('#apiChannel', THREAD);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #thread.');
    assert.match(await text('#apiName'), /#thread \u00b7 public thread \u00b7 channel ready/, 'the ready line names the thread type');
    assert.equal(await text('#readyChannel'), 'ready', 'a thread is ready');
    await setValue('#apiChannel', NSFW);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #nsfw. NSFW channel.');
    assert.match(await text('#apiName'), /#nsfw \u00b7 nsfw \u00b7 channel ready/, 'the ready line names the NSFW flag');
    await setValue('#apiChannel', A);
    await setValue('#apiExtra', B);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #general + 1 more.');
    assert.match(await text('#apiName'), /rotates over 2 channels/, 'the ready line names the rotation');
    await setValue('#apiExtra', VOICE);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Voice channel cannot take messages. Use a text channel.');
    assert.match(await text('#notice'), new RegExp('channel ' + VOICE + ' \\u00b7 Voice channel cannot take messages\\. Use a text channel\\.'));
    assert.match(await text('#apiName'), new RegExp('channel ' + VOICE + ' \\u00b7 Voice channel cannot take messages\\. Use a text channel\\.'));
    await setValue('#apiExtra', '');
    console.log('B) channel type checks and all-channel check ok');

    // C) Reply and TTS: POST body fields and no pings replied_user false.
    await liveSetup(t, 'rage');
    await host.locator('[data-tab="timing"]').click();
    await setValue('#replyTo', REPLY);
    await setSwitch('tts', true);
    await setSwitch('noPings', true);
    await host.locator('[data-tab="compose"]').click();
    await setValue('#messages', 'reply tts test');
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    state.respond = () => ({ status: 200, body: { id: 'r1' } });
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1);
    assert.deepEqual(state.posts[0].body.message_reference, {
      message_id: REPLY,
      channel_id: A,
      fail_if_not_exists: false,
    }, 'the reply carries message_reference with fail_if_not_exists false');
    assert.equal(state.posts[0].body.tts, true, 'tts is on');
    assert.deepEqual(state.posts[0].body.allowed_mentions, { parse: [], replied_user: false }, 'no pings turns off the reply ping');
    await host.locator('[data-tab="timing"]').click();
    await setSwitch('noPings', false);
    await host.locator('[data-tab="compose"]').click();
    state.posts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1);
    assert.equal('allowed_mentions' in state.posts[0].body, false, 'without no pings the body has no allowed_mentions');
    assert.equal(state.posts[0].body.tts, true, 'tts stays on');
    // Turn reply and TTS off: the body has neither.
    await host.locator('[data-tab="timing"]').click();
    await setSwitch('tts', false);
    await setValue('#replyTo', '');
    await host.locator('[data-tab="compose"]').click();
    state.posts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1);
    assert.equal('message_reference' in state.posts[0].body, false, 'off sends no reply');
    assert.equal('tts' in state.posts[0].body, false, 'off sends no tts');
    console.log('C) reply and TTS body ok');

    // D) Reply guards: reply with rotation blocks, bad reply ID blocks.
    await liveSetup(t, 'rage');
    await setValue('#replyTo', REPLY);
    await setValue('#apiExtra', B);
    await setValue('#messages', 'guard one');
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitNotice('Reply to message needs one channel. Clear extra channels or the reply ID.');
    assert.equal(state.posts.length, 0, 'a reply with rotation does not send');
    await setValue('#apiExtra', '');
    await setValue('#replyTo', 'abc');
    await host.locator('[data-act="start"]').click();
    await waitNotice('Reply message ID must be 15 to 22 digits.');
    assert.equal(state.posts.length, 0, 'a bad reply ID does not send');
    await setValue('#replyTo', '');
    console.log('D) reply guards ok');

    // E) Bucket wait: Legit waits for the reset, Rage does not.
    await liveSetup(t, 'legit');
    await setValue('#replyTo', '');
    await setValue('#messages', 'bucket one\nbucket two');
    await setValue('#maxSends', '2');
    state.posts.length = 0;
    state.respond = (body, n) => (n === 1
      ? {
        status: 200,
        headers: { 'X-RateLimit-Limit': '1', 'X-RateLimit-Remaining': '0', 'X-RateLimit-Reset-After': '2.5' },
        body: { id: 'b1' },
      }
      : {
        status: 200,
        headers: { 'X-RateLimit-Limit': '1', 'X-RateLimit-Remaining': '1', 'X-RateLimit-Reset-After': '2.5' },
        body: { id: 'b2' },
      });
    await host.locator('[data-act="start"]').click();
    await waitNotice('Rate bucket empty. Waiting');
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 2, 'both lines sent');
    const gap = state.posts[1].at - state.posts[0].at;
    assert.ok(gap >= 2400, 'Legit waited for the bucket reset: ' + gap + 'ms');
    assert.match(await text('#log'), /#general \u00b7 bucket empty \u00b7 wait \d+s/, 'the log names the bucket wait');
    const beforeLog = await text('#log');
    const beforeCount = (beforeLog.match(/bucket empty/g) || []).length;
    await liveSetup(t, 'rage');
    await setValue('#messages', 'rage one\nrage two');
    await setValue('#maxSends', '2');
    state.posts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 2, 'Rage sent both lines');
    const rageGap = state.posts[1].at - state.posts[0].at;
    assert.ok(rageGap < 1500, 'Rage did not wait for the bucket: ' + rageGap + 'ms');
    const afterLog = await text('#log');
    assert.equal((afterLog.match(/bucket empty/g) || []).length, beforeCount, 'Rage logs no bucket wait');
    console.log('E) bucket wait Legit and Rage ok');

    // F) Renders at 1920, 1440 and 390 px plus the account line and reply & tts.
    await ensureAdvanced();
    await setValue('#apiChannel', A);
    await setValue('#apiExtra', '');
    await setValue('#apiToken', TOKEN);
    await host.locator('[data-act="checkToken"]').click();
    await page.waitForFunction((want) => {
      const el = document.querySelector('#discord-spammer-host #apiUser');
      return el && el.textContent === want;
    }, 'Account @ezur \u00b7 ID ' + USER_ID, { timeout: 8000 });
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #general.');
    await setValue('#messages', [
      '**gm chat** the panel is *awake*',
      '```js',
      'const queue = ["hi", "hello"];',
      '```',
      '> dry run keeps this safe',
      '-# made by ezur',
    ].join('\n'));
    await setValue('#variables', '');
    await host.locator('[data-tab="compose"]').click();
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round109-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round109-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round109-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => {
        const box = document.querySelector('#discord-spammer-host #previewBox');
        if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
      });
      await page.waitForTimeout(240);
      const fit = await page.evaluate(() => {
        const shellNode = document.querySelector('#discord-spammer-host .shell');
        const preview = document.querySelector('#discord-spammer-host #previewBox');
        const s = shellNode.getBoundingClientRect();
        const p = preview.getBoundingClientRect();
        return {
          previewInside: p.left >= s.left - 1 && p.right <= s.right + 1,
          noSideScroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          shellNoSideScroll: shellNode.scrollWidth <= shellNode.clientWidth + 1,
        };
      });
      assert.equal(fit.previewInside, true, size.file + ': the preview fits inside the shell');
      assert.equal(fit.noSideScroll, true, size.file + ': no sideways scroll');
      assert.equal(fit.shellNoSideScroll, true, size.file + ': the shell has no sideways scroll');
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await host.locator('[data-tab="compose"]').click();
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #apiBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round109-account-1440x900.png') });
    console.log('render: panel-round109-account-1440x900.png');
    await host.locator('[data-tab="timing"]').click();
    await setValue('#replyTo', REPLY);
    await setSwitch('tts', true);
    await setSwitch('noPings', true);
    await page.evaluate(() => {
      const input = document.querySelector('#discord-spammer-host #replyTo');
      const group = input && input.closest('.field-group');
      if (group && typeof group.scrollIntoView === 'function') group.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round109-reply-tts-1440x900.png') });
    console.log('render: panel-round109-reply-tts-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round109 ok · target checks, account check, reply and TTS');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round109:', error.message); process.exit(1); });
