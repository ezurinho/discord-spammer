'use strict';

// Round 73 end to end in headless Chromium on the preview page:
// 1) Fill EXTRA CHANNELS with two IDs (plus a duplicate and junk) and run a
//    dry queue of four lines: every send goes to the next channel and wraps,
//    the log row names the channel, no API call is made.
// 2) The extra list is saved with the channel ID in ds.api.v1 and survives a
//    reload; the field keeps its text and no token is printed.
// 3) PREFLIGHT adds the rotation note.
// 4) UI rules: night by default, RGB swatch, Check update button.
// 5) Layout at 1920x1080, 1366x768 and 360x800 with the field filled.

const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const B = '234567890123456789';
const C = '345678901234567890';

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--no-sandbox'],
  });
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.route('https://api.github.com/**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      tag_name: 'v1.16.0',
      html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/v1.16.0',
    }),
  }));
  await page.route('https://raw.githubusercontent.com/**', (route) => {
    const url = route.request().url();
    if (url.endsWith('CHANGELOG.md')) {
      return route.fulfill({ status: 200, contentType: 'text/plain', body: '# Changelog\n\n## 1.16.0 - 2026-12-16\n\n- Channel rotation.\n' });
    }
    return route.fulfill({
      status: 200,
      contentType: 'text/plain',
      body: '// ==UserScript==\n// @name         Discord Spammer\n// @version      1.16.0\n// @updateURL    https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js\n// @downloadURL  https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js\n// ==/UserScript==\n',
    });
  });
  const preview = pathToFileURL(path.join(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(preview, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');
  const host = page.locator('#discord-spammer-host');
  const text = (selector) => host.locator(selector).innerText();

  // 0) UI rules still hold.
  assert.equal(await page.evaluate(() => document.querySelector('#discord-spammer-host .shell').getAttribute('data-theme')), 'night', 'night theme is the default');
  assert.equal(await host.locator('.swatch').count(), 3, 'three theme swatches');
  assert.equal(await host.locator('[data-act="checkUpdate"]').count(), 1, 'the Check update button is visible');

  // 1) Fill the rotation and run a dry queue over three channels.
  await host.locator('#apiChannel').fill(A);
  await host.locator('#apiExtra').fill(`${B}, ${C}, ${B}, junk`);
  await host.locator('#apiToken').fill('test-token.payload.signature');
  await host.locator('#messages').fill('first line\nsecond line\nthird line\nfourth line');
  await host.locator('#repeat').fill('1');
  await host.locator('[data-pace="rage"]').click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ds.api.v1') || '{}'));
  assert.equal(saved.channelId, A, 'the channel ID is saved');
  assert.equal(saved.extraChannels, `${B}, ${C}, ${B}, junk`, 'the extra channels are saved with the channel ID');

  await host.locator('[data-act="start"]').click();
  await page.waitForFunction(() => {
    const el = document.querySelector('#discord-spammer-host #state');
    return el && el.textContent === 'DONE';
  }, null, { timeout: 15000 });

  await host.locator('#tab-log').click();
  const logText = await text('#log');
  assert.match(logText, /rotates over 3 channels/, 'the run start line names the rotation');
  const order = [
    `channel ${A} · dry run · first line`,
    `channel ${B} · dry run · second line`,
    `channel ${C} · dry run · third line`,
    `channel ${A} · dry run · fourth line`,
  ].reverse();
  // The log paints newest first, so the rows read backwards.
  let last = -1;
  for (const row of order) {
    const at = logText.indexOf(row);
    assert.ok(at > last, `log row in rotation order: ${row} :: ${logText}`);
    last = at;
  }
  assert.equal((logText.match(/ · dry run · /g) || []).length, 4, 'exactly four dry sends');
  assert.equal(logText.includes(`channel ${B} · dry run · first line`), false, 'no line went to the wrong channel');

  // 2) Preflight note on COMPOSE, and the field survives a reload.
  await host.locator('#tab-compose').click();
  assert.match(await text('#preflightDetail'), /sends rotate over 3 channels/, 'preflight names the rotation');
  assert.equal(await text('#preflightState'), '1 note');
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');
  assert.equal(await host.locator('#apiExtra').inputValue(), `${B}, ${C}, ${B}, junk`, 'the extra channels survive a reload');
  assert.equal(await host.locator('#apiChannel').inputValue(), A);

  // 3) Live run against a stubbed API: the POSTs really rotate channels.
  const posts = [];
  const gets = [];
  await page.route('https://discord.com/api/v9/channels/**', (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const id = url.pathname.split('/')[4];
    if (req.method() === 'POST') {
      posts.push({ id, content: req.postDataJSON() && req.postDataJSON().content });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'm1' }) });
    }
    gets.push(id);
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ id, name: 'chan' + id.slice(-4), type: 0 }),
    });
  });
  await host.locator('#messages').fill('live one\nlive two\nlive three');
  if (await host.locator('#dryRun').isChecked()) await host.locator('#dryRun').evaluate((el) => el.click());
  await host.locator('[data-act="start"]').click();
  await page.waitForFunction(() => {
    const el = document.querySelector('#discord-spammer-host #state');
    return el && el.textContent === 'DONE';
  }, null, { timeout: 15000 });
  assert.deepEqual(posts.map((row) => row.id), [A, B, C], 'live sends rotate over the three channels');
  assert.deepEqual(posts.map((row) => row.content), ['live one', 'live two', 'live three'], 'each line keeps its text');
  assert.ok(gets.includes(B) && gets.includes(C), 'the extra channels are read once before the first send: ' + gets.join(','));
  await host.locator('#tab-log').click();
  const liveLog = await text('#log');
  assert.match(liveLog, /#chan6789 · sent · live two/, 'the log names the channel that received the line');
  assert.match(liveLog, /Run started\..*rotates over 3 channels/, 'the start line names the rotation');

  // 4) Layout at three sizes with the rotation field filled.
  await host.locator('#tab-compose').click();
  const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
  fs.mkdirSync(outDir, { recursive: true });
  for (const size of [
    { width: 1920, height: 1080, file: 'panel-rotate-1920x1080.png' },
    { width: 1366, height: 768, file: 'panel-rotate-1366x768.png' },
    { width: 360, height: 800, file: 'panel-rotate-360x800.png' },
  ]) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.waitForTimeout(200);
    const box = await page.evaluate(() => {
      const shell = document.querySelector('#discord-spammer-host .shell');
      const extra = document.querySelector('#discord-spammer-host #apiExtra');
      const r = shell.getBoundingClientRect();
      const e = extra.getBoundingClientRect();
      const label = document.querySelector('#discord-spammer-host label[for="apiExtra"]');
      const span = label ? label.querySelector('span') : null;
      const lr = label ? label.getBoundingClientRect() : null;
      const sr = span ? span.getBoundingClientRect() : null;
      const token = document.querySelector('#discord-spammer-host #apiToken').getBoundingClientRect();
      const channel = document.querySelector('#discord-spammer-host #apiChannel').getBoundingClientRect();
      return {
        left: Math.round(r.left), right: Math.round(r.right),
        scroll: shell.scrollWidth, client: shell.clientWidth,
        extraIn: e.left >= r.left - 0.5 && e.right <= r.right + 0.5 && e.height > 10,
        extraWidth: Math.round(e.width),
        labelIn: Boolean(lr) && lr.left >= r.left - 0.5 && lr.right <= r.right + 0.5
          && Boolean(sr) && sr.right <= lr.right + 0.5,
        aboveToken: Math.round(e.bottom) <= Math.round(token.top) + 0.5,
        belowChannel: Math.round(e.top) >= Math.round(channel.bottom) - 0.5,
      };
    });
    assert.ok(box.left >= 0 && box.right <= size.width, `panel fits ${size.width}x${size.height}: ${JSON.stringify(box)}`);
    assert.ok(box.extraIn, `the extra channels field is inside the panel at ${size.width}: ${JSON.stringify(box)}`);
    assert.ok(box.labelIn, `the EXTRA CHANNELS label and hint fit at ${size.width}: ${JSON.stringify(box)}`);
    assert.ok(box.aboveToken && box.belowChannel, `the field sits between CHANNEL ID and TOKEN at ${size.width}: ${JSON.stringify(box)}`);
    assert.ok(box.extraWidth > 40, `the field has room at ${size.width}: ${JSON.stringify(box)}`);
    assert.ok(box.scroll <= box.client + 1, `no sideways scroll at ${size.width}: ${box.scroll} > ${box.client}`);
    await page.screenshot({ path: path.join(outDir, size.file) });
  }
  const body = await page.evaluate(() => document.body.innerText);
  assert.equal(body.includes('test-token.payload.signature'), false, 'the page shows no token');
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  await browser.close();
  console.log('round73: channel rotation, saved extras, preflight and layout pass');
})().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
