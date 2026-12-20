'use strict';

// Round 94, real send-loop check in headless Chromium with a mocked Discord API
// (route interception, nothing leaves the machine):
// - alpha: first POST gets 503 with `Retry-After: 1`, the retry gets 200.
//   The run waits ~1 s and sends it: no failed line, no 5xx in the receipt.
// - beta: 403 -> fails the line, counted as 403.
// - gamma: 200.
// The receipt must read `2 sent · 1 failed` and carry the error breakdown
// `errors: 403 ×1` in the panel note. Renders 1920/1440/390 go to docs/renders.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
  const errors = [];
  const posts = [];
  let alpha = 0;
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (m) => {
      if (m.type() === 'error' && !/429|Failed to load resource|status of 403|status of 503/.test(m.text())) errors.push(m.text());
    });
    await page.route('https://discord.com/api/v9/channels/**', (route) => {
      const req = route.request();
      const cors = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
      if (req.method() === 'POST') {
        const body = JSON.parse(req.postData() || '{}');
        const content = String(body.content || '');
        posts.push(content);
        if (content === 'alpha') {
          alpha += 1;
          if (alpha === 1) {
            return route.fulfill({ status: 503, headers: { ...cors, 'Retry-After': '1' }, body: JSON.stringify({ message: 'service unavailable' }) });
          }
          return route.fulfill({ status: 200, headers: cors, body: JSON.stringify({ id: 'm' + posts.length }) });
        }
        if (content === 'beta') {
          return route.fulfill({ status: 403, headers: cors, body: JSON.stringify({ message: 'Missing Permissions', code: 50013 }) });
        }
        return route.fulfill({ status: 200, headers: cors, body: JSON.stringify({ id: 'm' + posts.length }) });
      }
      return route.fulfill({ status: 200, headers: cors, body: JSON.stringify({ id: '123456789012345678', name: 'general', type: 0, guild_id: '1' }) });
    });
    await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 404, body: '{}' }));
    await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 404, body: 'nf' }));
    const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    const host = page.locator('#discord-spammer-host');
    const text = (selector) => host.locator(selector).innerText();
    await host.locator('#apiChannel').fill('123456789012345678');
    await host.locator('#apiToken').fill('test-token.payload.signature');
    await host.locator('#repeat').fill('1');
    await host.locator('#messages').fill('alpha\nbeta\ngamma');
    const dry = host.locator('#dryRun');
    if (await dry.isChecked()) await dry.evaluate((el) => el.click());
    assert.equal(await dry.isChecked(), false, 'live send for this check');
    await host.locator('[data-act="start"]').click();
    const deadline = Date.now() + 40000;
    while (!(await host.locator('#receiptCard').isVisible()) && Date.now() < deadline) await page.waitForTimeout(100);
    assert.ok(await host.locator('#receiptCard').isVisible(), 'the run receipt is visible after the run ends');
    assert.equal(posts.length, 4, 'POSTs: alpha twice (503 then 200), beta once, gamma once: ' + JSON.stringify(posts));
    assert.equal(alpha, 2, 'the 503 was retried once');
    const summary = await text('#receiptSummary');
    assert.match(summary, /^2 sent · 1 failed · /, 'sums the real sends: ' + summary);
    const note = await text('#receiptNote');
    assert.match(note, /errors: 403 ×1/, 'error breakdown in the receipt note: ' + note);
    assert.ok(!/5xx/.test(note), 'the retried 503 is not counted as a failure: ' + note);
    assert.ok(!/token=/.test(note), 'the note never prints a token');
    const logText = await text('#log');
    assert.match(logText, /retry 1 \(5xx\) in 1s/, '5xx retry logged with the header hint: ' + logText.split('\n').slice(-6).join(' | '));
    const shots = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(shots, { recursive: true });
    for (const [w, h] of [[1920, 1080], [1440, 900], [390, 844]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(150);
      const over = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
      assert.equal(over, false, 'sideways scroll at ' + w);
      await host.screenshot({ path: path.join(shots, 'panel-round94-' + w + 'x' + h + '.png') });
    }
    // Copy receipt: the copied text carries the same error line.
    await host.locator('[data-act="copyReceipt"]').click().catch(() => {});
    await page.waitForTimeout(200);
    assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
    console.log('round94 receipt: ' + posts.length + ' posts, "' + summary + '", "' + note + '"');
    await context.close();
  } finally {
    await browser.close();
  }
  console.log('round94 check ok');
})().catch((e) => { console.error(e && e.stack ? e.stack : e); process.exit(1); });
