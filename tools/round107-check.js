'use strict';

// Round 107, real check in headless Chromium (preview.html, mock Discord):
// A) Safe retry: a 503 then 200 sends the same nonce and finishes with one
//    sent line; the next line gets a new nonce.
// B) Quiet send: no pings and silent send change the POST body and stay after
//    a reload; off sends neither field.
// C) Clear error: a 400 reply shows the real Discord reason and is not retried.
// D) Global 429: the log, notice and bucket line name the global limit.
// E) Import a config with an empty queue: notice shows and the queue stays
//    empty after a reload.
// F) Over-long render: a line over 2000 chars after render is skipped with no
//    POST and a clear log line.
// G) Renders at 1920, 1440 and 390 px. No real network: GitHub routes 404.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const TOKEN = 'test-token.payload.signature';

async function openPage(browser, state) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !/status of (400|403|404|429|503)|Failed to load resource/.test(message.text())) errors.push(message.text());
  });
  await page.route('https://discord.com/api/v9/channels/**', (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const id = url.pathname.split('/')[4];
    if (req.method() === 'POST') {
      const body = req.postDataJSON();
      state.posts.push({ body, headers: req.headers() });
      const reply = state.respond(body, state.posts.length) || {};
      return route.fulfill({
        status: reply.status || 200,
        contentType: 'application/json',
        headers: reply.headers || {},
        body: JSON.stringify(reply.body || {}),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ id, name: 'general', type: 0, guild_id: '1' }),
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
  return { page, context, errors, host, text, stateText, waitState, setValue, setSwitch };
}

async function liveSetup(t, pace) {
  const { host, setValue, setSwitch } = t;
  await setValue('#apiChannel', A);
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
  const state = { posts: [], respond: () => ({ status: 200, body: { id: 'm' } }) };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, stateText, waitState, setValue, setSwitch } = t;

    // A) Safe retry: a 503 then 200 sends the same nonce; the next line a new one.
    await liveSetup(t, 'rage');
    await setValue('#messages', 'retry one\nretry two');
    await setValue('#maxSends', '2');
    state.posts.length = 0;
    state.respond = (body, n) => (n === 1 ? { status: 503, body: { message: 'Server error' } } : { status: 200, body: { id: 'm' + n } });
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 20000);
    assert.equal(state.posts.length, 3, 'one failed try, one retry and the second line');
    assert.equal(state.posts[0].body.nonce, state.posts[1].body.nonce, 'the retry reuses the same nonce');
    assert.equal(state.posts[0].body.enforce_nonce, true);
    assert.equal(state.posts[1].body.enforce_nonce, true);
    assert.notEqual(state.posts[2].body.nonce, state.posts[0].body.nonce, 'the next line gets a new nonce');
    assert.ok(state.posts[0].body.nonce.length <= 25, 'the nonce is 25 chars or fewer');
    assert.equal(await text('#sent'), '2');
    assert.equal(await text('#receiptFailed'), '0');
    console.log('A) safe retry nonce ok');

    // B) Quiet send: no pings and silent send change the body and stay after reload.
    await host.locator('[data-tab="timing"]').click();
    await setSwitch('noPings', true);
    await setSwitch('silent', true);
    await host.locator('[data-tab="compose"]').click();
    await setValue('#messages', 'quiet one');
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    state.respond = () => ({ status: 200, body: { id: 'q' } });
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1);
    assert.deepEqual(state.posts[0].body.allowed_mentions, { parse: [] }, 'no pings sends allowed_mentions parse []');
    assert.equal(state.posts[0].body.flags, 4096, 'silent send sets the SUPPRESS_NOTIFICATIONS flag');
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    await host.locator('[data-tab="timing"]').click();
    assert.equal(await host.locator('#noPings').isChecked(), true, 'no pings stays on after a reload');
    assert.equal(await host.locator('#silent').isChecked(), true, 'silent send stays on after a reload');
    await setSwitch('noPings', false);
    await setSwitch('silent', false);
    await setSwitch('typing', false);
    await setSwitch('dryRun', false);
    await host.locator('[data-pace="rage"]').click();
    await setValue('#legitDelay', '1');
    await setValue('#repeat', '1');
    await host.locator('[data-tab="compose"]').click();
    await setValue('#messages', 'quiet off');
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1);
    assert.equal('allowed_mentions' in state.posts[0].body, false, 'off sends no allowed_mentions');
    assert.equal('flags' in state.posts[0].body, false, 'off sends no flags');
    console.log('B) quiet send ok');

    // C) Clear error: a 400 shows the real reason and is not retried.
    await setValue('#messages', 'bad one');
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    state.respond = () => ({
      status: 400,
      body: {
        code: 50035,
        message: 'Invalid Form Body',
        errors: { content: { _errors: [{ code: 'BASE_TYPE_MAX_LENGTH', message: 'Must be 2000 or fewer in length.' }] } },
      },
    });
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1, 'a 400 is not retried');
    assert.equal(await text('#receiptFailed'), '1');
    assert.match(await text('#notice'), /Must be 2000 or fewer in length\./);
    assert.match(await text('#log'), /Discord answered 400: Invalid Form Body: content: Must be 2000 or fewer in length\./);
    console.log('C) clear error and no retry ok');

    // D) Global 429: the log, notice and bucket line name the global limit.
    await host.locator('[data-pace="legit"]').click();
    await host.locator('[data-tab="timing"]').click();
    await setValue('#legitDelay', '1');
    await host.locator('[data-tab="compose"]').click();
    await setValue('#messages', 'global one');
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    state.respond = (body, n) => (n === 1
      ? {
        status: 429,
        headers: { 'X-RateLimit-Global': 'true', 'X-RateLimit-Scope': 'global' },
        body: { message: 'You are being rate limited.', retry_after: 1, global: true },
      }
      : { status: 200, body: { id: 'g' } });
    await host.locator('[data-act="start"]').click();
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #notice');
      return el && el.textContent.includes('Discord global rate limit.');
    }, null, { timeout: 5000 });
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 2);
    assert.equal(state.posts[0].body.nonce, state.posts[1].body.nonce, 'the 429 retry reuses the nonce');
    assert.match(await text('#log'), /429 global · wait 1s/);
    assert.match(await text('#bucket'), /global limit/);
    console.log('D) global 429 ok');

    // E) Import a config with an empty queue.
    await setValue('#messages', 'temp line');
    await host.locator('#file').setInputFiles({
      name: 'empty-config.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ app: 'discord-spammer', version: '1.49.0', config: { messages: [], dryRun: true } })),
    });
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #notice');
      return el && el.textContent === 'Config imported from empty-config.json.';
    }, null, { timeout: 5000 });
    assert.equal(await host.locator('#messages').inputValue(), '', 'the imported empty queue is empty');
    assert.equal(await host.locator('#queueBoard > li').count(), 0);
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    assert.equal(await host.locator('#messages').inputValue(), '', 'the empty queue stays empty after a reload');
    assert.equal(await host.locator('#queueBoard > li').count(), 0);
    console.log('E) import empty config ok');

    // F) Over-long render: skipped before the request with a clear log line.
    await host.locator('[data-tab="timing"]').click();
    await setSwitch('typing', false);
    await setSwitch('dryRun', false);
    await host.locator('[data-pace="rage"]').click();
    await setValue('#legitDelay', '1');
    await setValue('#repeat', '1');
    await host.locator('[data-tab="compose"]').click();
    await setValue('#variables', 'big=' + 'x'.repeat(200));
    await setValue('#messages', '{{big}}'.repeat(11));
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    state.respond = () => ({ status: 200, body: { id: 'x' } });
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 0, 'an over-long render makes no POST');
    assert.equal(await text('#receiptFailed'), '1');
    assert.match(await text('#log'), /over 2000 chars after render · skipped/);
    assert.match(await text('#notice'), /over 2000 characters after render/);
    console.log('F) over-long render guard ok');

    // G) Renders at 1920, 1440 and 390 px.
    await setValue('#variables', '');
    await setValue('#messages', [
      '**gm chat** the panel is *awake*',
      '```js',
      'const queue = ["hi", "hello"];',
      '```',
      '> dry run keeps this safe',
      '-# made by ezur',
    ].join('\n'));
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round107-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round107-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round107-390x844.png' },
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

    // One more render of the TIMING switches at 1440 px.
    await page.setViewportSize({ width: 1440, height: 900 });
    await host.locator('[data-tab="timing"]').click();
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #noPings');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round107-timing-1440x900.png') });
    console.log('render: panel-round107-timing-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round107 ok · safe retries, quiet send, clear errors and empty config import');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round107:', error.message); process.exit(1); });
