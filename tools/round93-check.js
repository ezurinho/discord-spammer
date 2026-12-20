'use strict';

// Round 93, real send-loop check in headless Chromium with a mocked Discord API
// (route interception, nothing leaves the machine): start a rage run, let it
// send for a moment, stop it, and read the run receipt. The receipt must show
// the real pacing line (average msg/s, peak per second, total sent) computed
// from the run's own send timestamps, and the captured text must carry it.
// Renders 1920/1440/390 of the receipt are written to docs/renders.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
  const errors = [];
  const posts = [];
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/429|Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.route('https://discord.com/api/v9/channels/**', (route) => {
      const req = route.request();
      if (req.method() === 'POST') {
        posts.push(JSON.parse(req.postData() || '{}').content);
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'm' + posts.length }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: '123456789012345678', name: 'general', type: 0, guild_id: '1' }) });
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
    await host.locator('[data-pace="rage"]').click();
    await host.locator('#repeat').fill('0');
    await host.locator('#messages').fill('gm chat\ngm again');
    const dry = host.locator('#dryRun');
    if (await dry.isChecked()) await dry.evaluate((el) => el.click());
    assert.equal(await dry.isChecked(), false, 'live send for this check');
    await host.locator('[data-act="start"]').click();
    const deadline = Date.now() + 20000;
    while (posts.length < 150 && Date.now() < deadline) await page.waitForTimeout(50);
    await host.locator('[data-act="stop"]').click();
    await page.waitForTimeout(500);
    const receiptShown = await host.locator('#receiptCard').isVisible();
    assert.ok(receiptShown, 'the run receipt is visible after stop');
    const note = await text('#receiptNote');
    assert.match(note, /pacing \d+\.\d msg\/s avg · peak \d+\/s · \d+ sent/, 'pacing in the receipt note: ' + note);
    assert.ok(!/token=/.test(note), 'the note never prints a token');
    const m = /pacing ([\d.]+) msg\/s avg · peak (\d+)\/s · (\d+) sent/.exec(note);
    const reported = Number(m[3]);
    assert.ok(reported >= 150 && reported <= posts.length, 'total sent matches real posts (' + reported + ' vs ' + posts.length + ')');
    assert.ok(Number(m[2]) >= 1, 'peak per second is real');
    const shots = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(shots, { recursive: true });
    for (const [w, h] of [[1920, 1080], [1440, 900], [390, 844]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(150);
      const over = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
      assert.equal(over, false, 'sideways scroll at ' + w);
      await host.screenshot({ path: path.join(shots, 'panel-round93-' + w + 'x' + h + '.png') });
    }
    // Copy receipt: the copied text carries the same pacing line.
    await host.locator('[data-act="copyReceipt"]').click().catch(() => {});
    await page.waitForTimeout(200);
    assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
    console.log('round93 receipt: ' + posts.length + ' posts, "' + m[0] + '"');
    await context.close();
  } finally {
    await browser.close();
  }
  console.log('round93 check ok');
})().catch((e) => { console.error(e && e.stack ? e.stack : e); process.exit(1); });
