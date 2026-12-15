'use strict';

// Round 64 end to end in headless Chromium on the preview page:
// 1) Live run of 3 lines (200, 403, 200) paints sent / failed / sent on the
//    queue board rows.
// 2) Log filter chips all/sent/failed/info narrow the rows, count shown of
//    total, save the choice across a reload, and Clear log resets to 0 of 0.
// 3) A dry run paints dry on the row.
// The route answers 200/403, so no real request leaves the machine.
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
  page.on('console', (message) => {
    // The mocked 403 is a planned failure of the run; Chrome logs it as a
    // resource error. Any other console error still fails the check.
    if (message.type() === 'error' && !/status of 403/.test(message.text())) errors.push(message.text());
  });
  const posts = [];
  await page.route('https://discord.com/api/v9/channels/**', (route) => {
    if (route.request().method() === 'POST') {
      posts.push(route.request().postData());
      if (posts.length === 2) {
        return route.fulfill({
          status: 403,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Missing Access', code: 50001 }),
        });
      }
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
  }, want, { timeout: timeout || 15000 });

  // 1) Live run: first and third sends pass, the second gets 403.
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
  await waitState(['DONE']);
  assert.equal(posts.length, 3, 'three POSTs');
  assert.equal(await host.locator('#sent').innerText(), '2');
  assert.match(await host.locator('#receiptSummary').innerText(), /2 sent · 1 failed/);

  const states = await host.locator('#queueBoard > li').evaluateAll((rows) =>
    rows.map((row) => row.getAttribute('data-line-state')));
  assert.deepEqual(states, ['sent', 'failed', 'sent'], 'queue rows carry the run state');
  const badges = await host.locator('#queueBoard > li .queue-state').allInnerTexts();
  assert.deepEqual(badges, ['sent', 'failed', 'sent'], 'badges name the state');
  const failedColor = await host.locator('#queueBoard > li[data-line-state="failed"] .queue-state')
    .evaluate((el) => getComputedStyle(el).color);
  const sentColor = await host.locator('#queueBoard > li[data-line-state="sent"] .queue-state').first()
    .evaluate((el) => getComputedStyle(el).color);
  assert.notEqual(failedColor, sentColor, 'failed and sent use different colours');

  // 2) Log filter chips.
  await host.locator('#tab-log').click();
  const shownText = () => host.locator('#logShown').innerText();
  const rowCount = () => host.locator('#log > li:not(.empty)').count();
  const total = Number((await shownText()).split(' of ')[1]);
  assert.equal(await rowCount(), total, 'all rows shown at start');
  assert.equal((await shownText()).split(' of ')[0], String(total));

  await host.locator('[data-log="sent"]').click();
  const sentRows = await rowCount();
  assert.ok(sentRows >= 2, 'sent rows include the two sends');
  assert.equal(await host.locator('[data-log="sent"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await host.locator('[data-log="all"]').getAttribute('aria-pressed'), 'false');
  assert.equal(await shownText(), sentRows + ' of ' + total);
  const sentText = await host.locator('#log').innerText();
  assert.equal(sentText.includes('403'), false, 'sent view hides the failure');

  await host.locator('[data-log="failed"]').click();
  assert.equal(await rowCount(), 1, 'one failed row');
  assert.match(await host.locator('#log').innerText(), /403 no permission/);
  assert.equal(await shownText(), '1 of ' + total);

  await host.locator('[data-log="info"]').click();
  const infoRows = await rowCount();
  assert.ok(infoRows >= 2, 'info rows include ready and run started');
  assert.match(await host.locator('#log').innerText(), /Run started/);
  assert.equal(await shownText(), infoRows + ' of ' + total);

  // Filter survives a reload; the empty filtered view names the filter.
  await host.locator('[data-log="failed"]').click();
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');
  await host.locator('#tab-log').click();
  assert.equal(await host.locator('[data-log="failed"]').getAttribute('aria-pressed'), 'true', 'filter persisted');
  assert.equal(await host.locator('[data-log="all"]').getAttribute('aria-pressed'), 'false');
  assert.equal(await rowCount(), 0, 'no failed rows after reload');
  assert.match(await host.locator('#log').innerText(), /No entries for this filter\./);
  assert.equal(await shownText(), '0 of 1', 'only the ready line is logged after reload');
  await host.locator('[data-log="all"]').click();
  assert.equal(await rowCount(), 1, 'all shows the ready line');
  assert.equal(await host.locator('[data-log="all"]').getAttribute('aria-pressed'), 'true');

  // 3) Dry run paints dry on the row.
  await host.locator('#tab-compose').click();
  await host.locator('#messages').fill('dry one');
  await host.locator('#maxSends').fill('1');
  assert.equal(await host.locator('#dryRun').isChecked(), true, 'reload turns dry run back on');
  await host.locator('[data-act="start"]').click();
  await waitState(['DONE']);
  assert.equal(posts.length, 3, 'dry run makes no POST');
  const dryStates = await host.locator('#queueBoard > li').evaluateAll((rows) =>
    rows.map((row) => row.getAttribute('data-line-state')));
  assert.deepEqual(dryStates, ['dry'], 'dry badge on the row');
  assert.equal(await host.locator('#queueBoard > li .queue-state').innerText(), 'dry');

  // Clear log leaves the count at 0 of 0.
  await host.locator('#tab-log').click();
  await host.locator('[data-act="clear"]').click();
  assert.equal(await host.locator('#log > li').innerText(), 'Nothing yet. The first run writes here.');
  assert.equal(await shownText(), '0 of 0');

  const body = await page.evaluate(() => document.body.innerText);
  assert.equal(body.includes('test-token.payload.signature'), false, 'the page shows no token');
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  await browser.close();
  console.log('round64: log filter and queue line status pass');
})().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
