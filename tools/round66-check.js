'use strict';

// Round 66 end to end in headless Chromium on the preview page:
// 1) Recent channels: checking two channel IDs fills the chip row under the
//    field with the names Discord returned, newest first. A chip click fills
//    the channel ID and marks the chip as current; the list survives a reload
//    and never holds the token.
// 2) Run time cap: stopAfter 1 minute on a dry run with repeat 0 stops the
//    endless run at the deadline even though the queue is not spent, with
//    `Stopped after 1 min.` in the log and a Stopped receipt.
// The route answers 200, so no real request leaves the machine.
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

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
  const names = { '123456789012345678': 'general', '223456789012345678': 'trading' };
  const posts = [];
  await page.route('https://discord.com/api/v9/channels/**', (route) => {
    const url = route.request().url();
    const match = /channels\/(\d+)/.exec(url);
    const id = match ? match[1] : '';
    if (route.request().method() === 'POST') {
      posts.push(route.request().postData());
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'm' + posts.length }) });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ id, name: names[id] || 'unknown', type: 0, guild_id: '1' }),
    });
  });
  const preview = pathToFileURL(path.join(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(preview, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');
  const host = page.locator('#discord-spammer-host');
  const waitState = (want, timeout) => page.waitForFunction((states) => {
    const el = document.querySelector('#discord-spammer-host #state');
    return el && states.includes(el.textContent);
  }, want, { timeout: timeout || 15000 });
  const token = 'test-token.payload.signature';

  // 1) Recent channels.
  assert.equal(await host.locator('#recentChannels').isHidden(), true, 'the chip row hides with no channels yet');
  await host.locator('#apiChannel').fill(Object.keys(names)[0]);
  await host.locator('#apiToken').fill(token);
  await host.locator('[data-act="checkChannel"]').click();
  await page.waitForFunction(() => /Channel checked/.test(document.querySelector('#discord-spammer-host #notice').textContent));
  assert.equal(await host.locator('#recentChannels').isVisible(), true, 'the chip row shows after a channel is used');
  assert.equal(await host.locator('#recentChannels button').count(), 1);
  assert.equal(await host.locator('#recentChannels button').first().innerText(), '#general');
  assert.equal(await host.locator('#recentChannels button').first().getAttribute('aria-pressed'), 'true', 'the used channel is the current chip');

  // A second channel goes to the front and the first one stays behind it.
  await host.locator('#apiChannel').fill(Object.keys(names)[1]);
  await host.locator('[data-act="checkChannel"]').click();
  await page.waitForFunction(() => document.querySelectorAll('#discord-spammer-host #recentChannels button').length === 2);
  assert.deepEqual(
    await host.locator('#recentChannels button').evaluateAll((rows) => rows.map((r) => r.textContent)),
    ['#trading', '#general'],
    'newest channel first, the older one kept',
  );
  assert.equal(await host.locator('#recentChannels button').first().getAttribute('aria-pressed'), 'true');
  assert.equal(await host.locator('#recentChannels button').nth(1).getAttribute('aria-pressed'), 'false');

  // Clicking an older chip fills the channel ID, moves it to the top and
  // marks it as current.
  await host.locator('#recentChannels button').nth(1).scrollIntoViewIfNeeded();
  await host.locator('#recentChannels button').nth(1).click();
  assert.equal(await host.locator('#apiChannel').inputValue(), '123456789012345678', 'the chip fills the channel ID');
  assert.equal(await host.locator('#notice').innerText(), 'Channel set to #general.');
  assert.equal(await host.locator('#apiName').innerText(), '#general · channel ready');
  assert.deepEqual(
    await host.locator('#recentChannels button').evaluateAll((items) => items.map((r) => r.textContent)),
    ['#general', '#trading'],
    'the used channel moves back to the top',
  );
  assert.equal(await host.locator('#recentChannels button').first().getAttribute('aria-pressed'), 'true');
  assert.equal(await host.locator('#recentChannels button').nth(1).getAttribute('aria-pressed'), 'false');

  // The stored list has the IDs and names, never the token.
  const stored = await page.evaluate(() => localStorage.getItem('ds.channels.v1'));
  const rows = JSON.parse(stored);
  assert.equal(rows.length, 2);
  assert.ok(rows.every((row) => row.id && typeof row.name === 'string' && row.at > 0));
  assert.equal(stored.includes(token), false, 'the recent channels store no token');
  assert.equal(stored.includes('payload'), false, 'the recent channels store no token parts');

  // The list survives a reload.
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');
  await page.waitForFunction(() => document.querySelectorAll('#discord-spammer-host #recentChannels button').length === 2);
  assert.deepEqual(
    await host.locator('#recentChannels button').evaluateAll((items) => items.map((r) => r.textContent)),
    ['#general', '#trading'],
    'a reload keeps the saved channels with the last used one first',
  );

  // 2) Run time cap.
  const base = await page.evaluate(() => new Date(2026, 11, 15, 10, 0, 0).getTime());
  await page.evaluate((time) => { window.__fake = { t: time }; window.__dsNow = () => window.__fake.t; }, base);
  await host.locator('#messages').fill('cap one\ncap two');
  await host.locator('#repeat').fill('0');
  await host.locator('#maxSends').fill('10');
  const dry = host.locator('#dryRun');
  if (!(await dry.isChecked())) await dry.evaluate((el) => el.click());
  assert.equal(await dry.isChecked(), true, 'dry run on for the cap check');
  await host.locator('#tab-timing').click();
  await host.locator('#legitDelay').fill('1');
  const typing = host.locator('#typing');
  if (await typing.isChecked()) await typing.evaluate((el) => el.click());
  assert.equal(await typing.isChecked(), false, 'typing pause off so the gap is exactly one second');
  await host.locator('#stopAfter').fill('1');
  await host.locator('[data-act="start"]').click();
  await waitState(['RUNNING']);
  await page.waitForFunction(() => document.querySelector('#discord-spammer-host #sent').textContent === '1');
  assert.equal(posts.length, 0, 'dry run sends no POST');
  // One second later the next line goes out.
  await page.evaluate((time) => { window.__fake.t = time + 1000; }, base);
  await page.waitForFunction(() => document.querySelector('#discord-spammer-host #sent').textContent === '2');
  // Jump past the one minute cap: the endless run stops although the queue is not spent.
  await page.evaluate((time) => { window.__fake.t = time + 61000; }, base);
  await waitState(['STOPPED']);
  assert.equal(await host.locator('#sent').innerText(), '2', 'the cap stopped the run at the deadline');
  assert.equal(await host.locator('#eta').innerText(), 'stopped');
  assert.equal(await host.locator('#receiptHead').innerText(), 'Stopped');
  assert.match(await host.locator('#receiptSummary').innerText(), /2 sent · 0 failed/);
  await host.locator('#tab-log').click();
  assert.ok((await host.locator('#log').innerText()).includes('Stopped after 1 min.'), 'the log names the run cap');
  assert.equal(posts.length, 0, 'no POST left the browser');
  // The cap is saved with the rest of the timing.
  const savedConfig = await page.evaluate(() => JSON.parse(localStorage.getItem('ds.config.v1')));
  assert.equal(savedConfig.stopAfter, 1, 'the run time cap is saved');

  const body = await page.evaluate(() => document.body.innerText);
  assert.equal(body.includes(token), false, 'the page shows no token');
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  await browser.close();
  console.log('round66: recent channels and the run time cap pass');
})().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
