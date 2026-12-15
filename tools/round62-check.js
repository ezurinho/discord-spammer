'use strict';

// Round 62 end to end in headless Chromium on the preview page:
// 1) Next up shows the line as it will leave: {n}, {total}, {date} filled.
// 2) STOP AFTER (failLimit) is saved, survives a reload, and a live run stops
//    after exactly that many failed sends instead of the old hard 3.
// The route answers 403, so no real request leaves the machine.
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
  const apiCalls = [];
  await page.route('https://discord.com/api/v9/channels/**', (route) => {
    if (route.request().method() === 'POST') {
      apiCalls.push(route.request().url());
      return route.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Missing Access', code: 50001 }),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ id: '123456789012345678', name: 'general', type: 0, guild_id: '1' }),
    });
  });
  const preview = pathToFileURL(path.join(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(preview, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');
  const host = page.locator('#discord-spammer-host');
  const text = (selector) => host.locator(selector).innerText();

  // 1) Next up fills the template tokens for the next send.
  await host.locator('#messages').fill('hello {n} of {total} on {date}');
  const shown = await text('#nextUpText');
  assert.match(shown, /^hello 1 of 1 on \d{4}-\d{2}-\d{2}$/, 'next up shows the filled line: ' + shown);
  assert.equal(await host.locator('#nextUpText').getAttribute('title'), shown, 'title carries the filled line');
  assert.match(await text('#nextUpMeta'), new RegExp('^' + shown.length + ' chars at the next send\\.$'));
  await host.locator('#messages').fill('alpha\nbravo\ncharlie\ndelta');
  assert.equal(await text('#nextUpText'), 'alpha', 'a plain line still shows as typed');

  // 2) STOP AFTER: the field lives in TIMING and saves across reload.
  await host.locator('#tab-timing').click();
  await host.locator('#failLimit').fill('2');
  await page.waitForTimeout(120);
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');
  await host.locator('#tab-timing').click();
  assert.equal(await host.locator('#failLimit').inputValue(), '2', 'fail limit survives a reload');
  assert.equal(await host.locator('#failLimit').getAttribute('max'), '10');

  await host.locator('#tab-compose').click();
  await host.locator('#apiChannel').fill('123456789012345678');
  await host.locator('#apiToken').fill('test-token.payload.signature');
  await host.locator('[data-pace="rage"]').click();
  await host.locator('#repeat').fill('1');
  await host.locator('#maxSends').fill('10');
  await host.locator('#messages').fill('alpha\nbravo\ncharlie\ndelta');
  const dry = host.locator('#dryRun');
  if (await dry.isChecked()) await dry.evaluate((el) => el.click());
  assert.equal(await dry.isChecked(), false, 'live send for this check');

  await host.locator('[data-act="start"]').click();
  await page.waitForFunction(() => {
    const node = document.querySelector('#discord-spammer-host');
    const root = node && node.shadowRoot ? node.shadowRoot : document;
    const el = root.querySelector('#state');
    return el && ['DONE', 'STOPPED'].includes(el.textContent);
  }, null, { timeout: 15000 });
  assert.equal(apiCalls.length, 2, 'the run stops after 2 failed sends, not 4: ' + apiCalls.length);
  assert.match(await text('#receiptSummary'), /0 sent · 2 failed/);
  const log = await text('#log');
  assert.match(log, /Stopped after 2 failed sends\./);
  assert.equal(log.includes('test-token.payload.signature'), false, 'the log has no token');
  assert.deepEqual(errors.filter((line) => !/403|Failed to load resource/.test(line)), []);
  await browser.close();
  console.log('round62: next up fills tokens (' + shown + '), stop after 2 failures holds with 2 POSTs of 4 lines');
})().catch((error) => { console.error(error); process.exit(1); });
