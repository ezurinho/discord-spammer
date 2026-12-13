'use strict';

// The preview page has no Discord client. This test drives the real panel in
// Chromium: keyboard tabs, the hidden-tab hold, the cadence chart and the
// setup check. Set PLAYWRIGHT_PATH and CHROME_PATH when both live outside the
// repo. CI does not run this file; it needs a local browser.
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--no-sandbox'],
  });
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  const apiCalls = [];
  page.on('request', (request) => {
    if (request.url().startsWith('https://discord.com/api/v9/')) apiCalls.push(request.url());
  });
  const preview = pathToFileURL(path.join(__dirname, '..', 'preview.html')).href + '?preview=1';
  await page.goto(preview, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');

  const host = page.locator('#discord-spammer-host');
  const text = (selector) => host.locator(selector).innerText();
  const state = () => text('#state');
  const waitState = (value) => page.waitForFunction(
    (wanted) => document.querySelector('#discord-spammer-host').shadowRoot.querySelector('#state').textContent === wanted,
    value,
    { timeout: 8000 },
  );

  assert.equal(await host.locator('#paceBars > i').count(), 12, 'twelve pace buckets');
  assert.match(await text('#paceLabel'), /No sends/);
  assert.match(await text('#pacePlan'), /plan peak 3\/min/);
  assert.equal(await host.locator('#runwayTrack > i').count(), 3, 'three runway ticks');
  assert.match(await text('#runwayLabel'), /3 sends · ~/);
  assert.match(await text('#runwayDetail'), /10–18s gaps/);
  assert.equal(await host.locator('#holdHidden').isChecked(), true);

  await host.locator('#tab-compose').focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.evaluate(() => document.querySelector('#discord-spammer-host').shadowRoot.activeElement.id), 'tab-timing');
  assert.equal(await host.locator('#pane-timing').isVisible(), true);
  assert.equal(await host.locator('#tab-compose').getAttribute('tabindex'), '-1');
  await page.keyboard.press('End');
  assert.equal(await page.evaluate(() => document.querySelector('#discord-spammer-host').shadowRoot.activeElement.id), 'tab-check');
  await page.keyboard.press('Home');
  assert.equal(await page.evaluate(() => document.querySelector('#discord-spammer-host').shadowRoot.activeElement.id), 'tab-compose');

  await host.locator('#messages').fill('hold one\nhold two');
  await host.locator('#maxSends').fill('2');
  await host.locator('#tab-timing').click();
  await host.locator('#minGap').fill('3');
  await host.locator('#maxGap').fill('3');
  await host.locator('#typeMin').fill('120');
  await host.locator('#typeMax').fill('120');
  await host.locator('#tab-compose').click();
  await host.locator('[data-act="start"]').click();
  assert.equal(await state(), 'STANDBY');
  assert.match(await text('#notice'), /token|Channel ID/i);
  await host.locator('#apiChannel').fill('123456789012345678');
  await host.locator('#apiToken').fill('test-token-not-real');
  assert.equal(await host.locator('#apiToken').getAttribute('type'), 'password');
  await host.locator('[data-act="start"]').click();
  await waitState('RUNNING');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await waitState('PAUSED');
  assert.match(await text('#notice'), /Tab hidden/);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  assert.match(await text('#notice'), /visible again/);
  assert.equal(await state(), 'PAUSED');
  await host.locator('[data-act="pause"]').click();
  await waitState('DONE');
  assert.equal(await text('#sent'), '2');
  assert.match(await text('#cadenceAvg'), /gaps|Avg/);
  assert.match(await text('#cadencePeak'), /peak/);
  assert.match(await text('#paceLabel'), /2 in the last 60s/);
  assert.match(await text('#pacePlan'), /plan peak 2\/min/);
  assert.match(await text('#paceData'), /Soft cap 20/);
  assert.ok((await page.locator('#composer').innerText()).trim() === '', 'composer empty');
  assert.equal(apiCalls.length, 0, 'dry run made no API call');
  assert.ok(!(await text('#log')).includes('test-token-not-real'), 'token is not in the log');
  await host.locator('[data-act="showToken"]').click();
  assert.equal(await host.locator('#apiToken').getAttribute('type'), 'text');
  await host.locator('[data-act="showToken"]').click();
  assert.equal(await host.locator('#apiToken').getAttribute('type'), 'password');

  await host.locator('#tab-check').click();
  await page.waitForTimeout(800);
  assert.equal(await host.locator('#doctorList > li').count(), 9);
  assert.ok((await text('#doctorSummary')).includes('checked'));
  assert.ok((await text('#doctorNext')).length > 0);

  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');
  await page.waitForTimeout(200);
  assert.equal(await host.locator('#apiChannel').inputValue(), '123456789012345678');
  assert.equal(await host.locator('#apiToken').inputValue(), 'test-token-not-real');
  assert.equal(await host.locator('#apiToken').getAttribute('type'), 'password');

  await host.locator('#tab-compose').click();
  await host.locator('[data-act="clearApi"]').click();
  assert.equal(await host.locator('#apiChannel').inputValue(), '');
  assert.equal(await host.locator('#apiToken').inputValue(), '');
  assert.match(await text('#apiName'), /Add a channel ID/);
  assert.match(await text('#log'), /cleared/);

  await page.setViewportSize({ width: 360, height: 640 });
  await page.waitForTimeout(200);
  const box = await host.boundingBox();
  assert.ok(box.y >= 0 && box.y + box.height <= 640, 'fits 360x640');
  assert.deepEqual(errors, []);
  await browser.close();
  console.log('browser: runway, tabs, hidden hold, cadence, pace and setup check pass');
})().catch((error) => { console.error(error); process.exit(1); });
