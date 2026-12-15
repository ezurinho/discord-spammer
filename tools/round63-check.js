'use strict';

// Round 63 end to end in headless Chromium on the preview page:
// 1) PAUSE AFTER (autoPauseEvery) lives in TIMING, saves across reload, clamps.
// 2) A live 3-line run with PAUSE AFTER 1 stops on PAUSED after each send,
//    Resume continues with the next line, and the third send ends DONE.
// 3) Stop while auto-paused ends STOPPED and sends nothing more.
// The route answers 200 to every POST, so no real request leaves the machine.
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
  const posts = [];
  await page.route('https://discord.com/api/v9/channels/**', (route) => {
    if (route.request().method() === 'POST') {
      posts.push(route.request().postData());
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: 'm' + posts.length }),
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
  const stateText = () => page.evaluate(() => {
    const node = document.querySelector('#discord-spammer-host');
    const root = node && node.shadowRoot ? node.shadowRoot : document;
    const el = root.querySelector('#state');
    return el ? el.textContent : '';
  });
  const waitState = (want, timeout) => page.waitForFunction((states) => {
    const node = document.querySelector('#discord-spammer-host');
    const root = node && node.shadowRoot ? node.shadowRoot : document;
    const el = root.querySelector('#state');
    return el && states.includes(el.textContent);
  }, want, { timeout: timeout || 12000 });

  // 1) Field in TIMING, saved and clamped.
  await host.locator('#tab-timing').click();
  await host.locator('#autoPauseEvery').fill('1');
  await page.waitForTimeout(120);
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');
  await host.locator('#tab-timing').click();
  assert.equal(await host.locator('#autoPauseEvery').inputValue(), '1', 'auto pause survives a reload');
  assert.equal(await host.locator('#autoPauseEvery').getAttribute('min'), '0');
  assert.equal(await host.locator('#autoPauseEvery').getAttribute('max'), '500');

  // 2) Live run of 3 lines, pause after every send.
  await host.locator('#tab-compose').click();
  await host.locator('#apiChannel').fill('123456789012345678');
  await host.locator('#apiToken').fill('test-token.payload.signature');
  await host.locator('[data-pace="rage"]').click();
  await host.locator('#repeat').fill('1');
  await host.locator('#maxSends').fill('3');
  await host.locator('#messages').fill('alpha\nbravo\ncharlie');
  const dry = host.locator('#dryRun');
  if (await dry.isChecked()) await dry.evaluate((el) => el.click());
  assert.equal(await dry.isChecked(), false, 'live send for this check');

  await host.locator('[data-act="start"]').click();
  await waitState(['PAUSED']);
  assert.equal(posts.length, 1, 'paused after the first send');
  assert.equal(JSON.parse(posts[0]).content, 'alpha');
  assert.equal(await host.locator('#sent').innerText(), '1');
  assert.equal((await host.locator('[data-act="pause"]').innerText()).toLowerCase(), 'resume');
  assert.match(await host.locator('#notice').innerText(), /Paused after 1 sends\. Press Resume\./);
  assert.match(await host.locator('#log').innerText(), /Auto pause after 1 sends\./);

  await host.locator('[data-act="pause"]').click();
  await page.waitForFunction(() => true);
  for (let i = 0; i < 60 && !(posts.length === 2 && await stateText() === 'PAUSED'); i += 1) {
    await page.waitForTimeout(100);
  }
  assert.equal(posts.length, 2, 'resume sends the second line then pauses again');
  assert.equal(await stateText(), 'PAUSED');
  assert.equal(JSON.parse(posts[1]).content, 'bravo');

  await host.locator('[data-act="pause"]').click();
  await waitState(['DONE', 'STOPPED']);
  assert.equal(await stateText(), 'DONE', 'the third send ends the run');
  assert.equal(posts.length, 3, 'three POSTs for three lines');
  assert.equal(JSON.parse(posts[2]).content, 'charlie');
  assert.equal(await host.locator('#sent').innerText(), '3');
  assert.match(await host.locator('#receiptSummary').innerText(), /3 sent · 0 failed/);

  // 3) Stop while auto-paused ends the run and sends nothing more.
  await host.locator('#messages').fill('one\ntwo');
  await host.locator('#maxSends').fill('2');
  await host.locator('[data-act="start"]').click();
  await waitState(['PAUSED']);
  assert.equal(posts.length, 4, 'the new run sends its first line then pauses');
  await host.locator('[data-act="stop"]').click();
  await waitState(['STOPPED']);
  await page.waitForTimeout(500);
  assert.equal(posts.length, 4, 'Stop while paused sends no second line');
  assert.equal(await stateText(), 'STOPPED');

  const log = await host.locator('#log').innerText();
  assert.equal(log.includes('test-token.payload.signature'), false, 'the log has no token');
  const unexpected = errors.filter((line) => !/Failed to load resource/.test(line));
  assert.deepEqual(unexpected, [], 'no unexpected console error');
  await browser.close();
  console.log('round63: pause after 1 send holds on PAUSED with Resume continuing, 3 lines = 3 POSTs, Stop while paused sends no more');
})().catch((error) => { console.error(error); process.exit(1); });
