'use strict';

// Round 102, real checks in headless Chromium (preview.html, mocked Discord):
// A) Shuffle mode: a failed line paints its badge on the composer row that
//    really failed, not on the row of the queue slot.
// B) Repeat guard: a skipped repeat does not advance the channel rotation, so
//    the next line stays on the same channel.
// C) 429: the retry waits only retry_after (no extra nextGap) and stays on the
//    channel of the attempt.
// D) Start with an invalid composer shows the parse error, not the generic
//    "Add at least one message." notice.
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const B = '234567890123456789';
const TOKEN = 'test-token.payload.signature';

async function openPage(browser, handler) {
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !/status of (403|429)|Failed to load resource/.test(message.text())) errors.push(message.text());
  });
  const posts = [];
  let reply = handler || (() => ({ status: 200, body: { id: 'ok' } }));
  await page.route('https://discord.com/api/v9/channels/**', (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const id = url.pathname.split('/')[4];
    if (req.method() === 'POST') {
      const content = JSON.parse(req.postData() || '{}').content;
      const at = Date.now();
      const index = posts.length;
      const answer = reply({ id, content, at, index });
      posts.push({ id, content, at, status: answer.status });
      return route.fulfill({
        status: answer.status,
        contentType: 'application/json',
        body: JSON.stringify(answer.body || {}),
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
  const setValue = (selector, value) => page.evaluate(([sel, val]) => {
    const el = document.querySelector('#discord-spammer-host ' + sel);
    el.value = val;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, [selector, value]);
  const click = (selector) => page.evaluate((sel) => {
    const el = document.querySelector('#discord-spammer-host ' + sel);
    if (!el) throw new Error('missing ' + sel);
    el.click();
  }, selector);
  const clickIfChecked = (selector) => page.evaluate((sel) => {
    const el = document.querySelector('#discord-spammer-host ' + sel);
    if (el && el.checked) el.click();
  }, selector);
  const state = () => page.evaluate(() => document.querySelector('#discord-spammer-host #state').textContent);
  const waitDone = () => page.waitForFunction(() => {
    const el = document.querySelector('#discord-spammer-host #state');
    return el && ['DONE', 'STOPPED', 'ERROR'].includes(el.textContent);
  }, null, { timeout: 20000 });
  const rows = () => page.evaluate(() => Array.from(document.querySelectorAll('#discord-spammer-host #queueBoard > li')).map((li) => ({
    text: li.querySelector('.queue-text').textContent,
    state: li.dataset.lineState || '',
  })));
  const notice = () => page.evaluate(() => document.querySelector('#discord-spammer-host #notice').textContent);
  return { page, context, posts, errors, setValue, click, clickIfChecked, state, waitDone, rows, notice };
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
  try {
    // A) Shuffle badge lands on the composer row that failed.
    {
      const t = await openPage(browser, ({ index }) => index === 0
        ? { status: 403, body: { message: 'Missing Access', code: 50001 } }
        : { status: 200, body: { id: 'm' + index } });
      await t.setValue('#apiChannel', A);
      await t.setValue('#apiToken', TOKEN);
      await t.setValue('#messages', 'alpha\nbravo\ncharlie\ndelta\necho');
      await t.setValue('#repeat', '1');
      await t.setValue('#maxSends', '5');
      await t.click('[data-mode="shuffle"]');
      await t.click('[data-pace="rage"]');
      await t.clickIfChecked('#dryRun');
      await t.page.evaluate(() => { Math.random = () => 0; });
      await t.click('[data-act="start"]');
      await t.waitDone();
      assert.equal(t.posts.length, 5, 'five sends in shuffle');
      assert.equal(t.posts[0].content, 'bravo', 'shuffle order starts with bravo');
      const byText = Object.fromEntries((await t.rows()).map((r) => [r.text, r.state]));
      assert.equal(byText.bravo, 'failed', 'failed badge on bravo');
      for (const name of ['alpha', 'charlie', 'delta', 'echo']) assert.equal(byText[name], 'sent', name + ' badge is sent');
      assert.deepEqual(t.errors, [], 'no page errors (shuffle): ' + t.errors.join(' | '));
      await t.context.close();
      console.log('A) shuffle badge ok');
    }

    // B) Repeat guard skip does not advance the rotation.
    {
      const t = await openPage(browser);
      await t.page.evaluate(([channel, key]) => {
        localStorage.clear();
        localStorage.setItem('ds.repeats.v1', JSON.stringify({ [key]: Date.now() }));
      }, [A, A + '|first line']);
      await t.page.reload({ waitUntil: 'load' });
      await t.page.waitForSelector('#discord-spammer-host .shell');
      await t.setValue('#apiChannel', A);
      await t.setValue('#apiExtra', B);
      await t.setValue('#apiToken', TOKEN);
      await t.setValue('#messages', 'first line\nsecond line');
      await t.setValue('#repeat', '1');
      await t.setValue('#maxSends', '2');
      await t.click('[data-mode="sequence"]');
      await t.click('[data-pace="legit"]');
      await t.clickIfChecked('#typing');
      await t.setValue('#legitDelay', '1');
      await t.clickIfChecked('#dryRun');
      await t.click('[data-act="start"]');
      await t.waitDone();
      assert.equal(t.posts.length, 1, 'only the second line is sent');
      assert.equal(t.posts[0].content, 'second line');
      assert.equal(t.posts[0].id, A, 'the second line stays on the first channel');
      const byText = Object.fromEntries((await t.rows()).map((r) => [r.text, r.state]));
      assert.equal(byText['first line'], 'skipped repeat');
      assert.equal(byText['second line'], 'sent');
      assert.deepEqual(t.errors, [], 'no page errors (repeat guard): ' + t.errors.join(' | '));
      await t.context.close();
      console.log('B) repeat guard rotation ok');
    }

    // C) 429 retry waits only retry_after and stays on the same channel.
    {
      const t = await openPage(browser, ({ index }) => index === 1
        ? { status: 429, body: { message: 'You are being rate limited.', retry_after: 0.05, global: false } }
        : { status: 200, body: { id: 'm' + index } });
      await t.page.evaluate(() => localStorage.clear());
      await t.page.reload({ waitUntil: 'load' });
      await t.page.waitForSelector('#discord-spammer-host .shell');
      await t.setValue('#apiChannel', A);
      await t.setValue('#apiExtra', B);
      await t.setValue('#apiToken', TOKEN);
      await t.setValue('#messages', 'one\ntwo');
      await t.setValue('#repeat', '1');
      await t.setValue('#maxSends', '2');
      await t.click('[data-mode="sequence"]');
      await t.click('[data-pace="legit"]');
      await t.clickIfChecked('#typing');
      await t.setValue('#legitDelay', '2');
      await t.clickIfChecked('#dryRun');
      await t.click('[data-act="start"]');
      await t.waitDone();
      assert.equal(t.posts.length, 3, 'two lines plus one 429 retry');
      assert.deepEqual(t.posts.map((p) => p.id), [A, B, B], 'the retry stays on channel B');
      assert.deepEqual(t.posts.map((p) => p.content), ['one', 'two', 'two']);
      assert.deepEqual(t.posts.map((p) => p.status), [200, 429, 200]);
      const retryMs = t.posts[2].at - t.posts[1].at;
      assert.ok(retryMs >= 1000 && retryMs < 2600, 'retry waits retry_after only, got ' + retryMs + 'ms');
      assert.deepEqual(t.errors, [], 'no page errors (429): ' + t.errors.join(' | '));
      await t.context.close();
      console.log('C) 429 retry ok: ' + retryMs + 'ms');
    }

    // D) Invalid composer shows the parse error on Start.
    {
      const t = await openPage(browser);
      await t.page.evaluate(() => localStorage.clear());
      await t.page.reload({ waitUntil: 'load' });
      await t.page.waitForSelector('#discord-spammer-host .shell');
      await t.setValue('#apiChannel', A);
      await t.setValue('#apiToken', TOKEN);
      await t.setValue('#messages', 'x'.repeat(2001));
      await t.clickIfChecked('#dryRun');
      await t.click('[data-act="start"]');
      await t.page.waitForTimeout(300);
      assert.match(await t.notice(), /longer than 2000/, 'notice names the parse error');
      assert.equal(t.posts.length, 0, 'no send on an invalid composer');
      assert.deepEqual(t.errors, [], 'no page errors (parse error): ' + t.errors.join(' | '));
      await t.context.close();
      console.log('D) parse error notice ok');
    }
  } finally {
    await browser.close();
  }
  console.log('round102 check ok');
})().catch((e) => { console.error(e && e.stack ? e.stack : e); process.exit(1); });
