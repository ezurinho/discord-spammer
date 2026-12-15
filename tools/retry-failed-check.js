'use strict';

// Retry failed, end to end in Chromium on the preview page: a live send that
// Discord rejects (403) keeps its line, the receipt offers only that line back
// to the composer, and the queue board counts it again. The route answers 403,
// so no real request leaves the machine. Run with PLAYWRIGHT_PATH when
// Playwright lives outside the repo.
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
  const state = () => text('#state');

  await host.locator('#apiChannel').fill('123456789012345678');
  await host.locator('#apiToken').fill('test-token.payload.signature');
  await host.locator('[data-pace="rage"]').click();
  await host.locator('#repeat').fill('1');
  await host.locator('#maxSends').fill('30');
  await host.locator('#messages').fill('alpha\nbravo');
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
  assert.ok(apiCalls.length >= 2, 'the rejected POSTs reached the API route: ' + apiCalls.length);
  assert.match(await text('#receiptSummary'), /0 sent · [23] failed/);
  const retry = host.locator('[data-act="retryFailed"]');
  assert.equal(await retry.isVisible(), true, 'the receipt offers retry failed');
  assert.equal(await retry.innerText(), 'retry failed · 2');
  await retry.click();
  assert.equal(await host.locator('#messages').inputValue(), 'alpha\nbravo', 'only the failed lines return');
  assert.equal(await host.locator('#tab-compose').getAttribute('aria-selected'), 'true', 'compose is the active tab');
  assert.equal(await host.locator('#receiptCard').isVisible(), false, 'retry failed hides the receipt');
  assert.equal(await host.locator('#queueBoard > li').count(), 2, 'the queue board counts the failed lines again');
  assert.match(await text('#notice'), /Loaded 2 failed lines/);
  assert.ok(!(await text('#log')).includes('test-token.payload.signature'), 'the token stays out of the log');
  assert.deepEqual(errors.filter((line) => !/403|Failed to load resource/.test(line)), []);
  await browser.close();
  console.log('retry-failed: 2 rejected lines reload into the composer and the receipt hides');
})().catch((error) => { console.error(error); process.exit(1); });
