'use strict';

// Round 67 end to end in headless Chromium on the preview page:
// 1) Slowmode check: checking a channel whose route carries
//    rate_limit_per_user 10 paints `#general · slowmode 10 s · channel ready`
//    and warns when the Legit delay is shorter. Raising the delay drops the
//    warning. Check my setup shows the slowmode and the warn row.
// 2) Dedupe queue: one click turns three lines with a repeat and a repeated
//    fenced block into two rows, repaints the board and leaves a clean queue
//    untouched with `Every line is different.`
// The routes answer 200, so no real request leaves the machine.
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
  await page.route('https://discord.com/api/v9/channels/**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ id: '123456789012345678', name: 'general', type: 0, rate_limit_per_user: 10 }),
  }));
  await page.route('https://api.github.com/**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ tag_name: 'v1.10.0', html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/v1.10.0' }),
  }));
  const preview = pathToFileURL(path.join(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(preview, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');
  const host = page.locator('#discord-spammer-host');
  const token = 'test-token.payload.signature';
  const waitNotice = (text, timeout) => page.waitForFunction((wanted) => {
    const el = document.querySelector('#discord-spammer-host #notice');
    return el && el.textContent === wanted;
  }, text, { timeout: timeout || 10000 });

  // 1) Slowmode check with the default legit delay (3 s) below the 10 s slowmode.
  await host.locator('#apiChannel').fill('123456789012345678');
  await host.locator('#apiToken').fill(token);
  await host.locator('[data-act="checkChannel"]').click();
  await waitNotice('Channel checked: #general. Slowmode is 10 s; legit delay is 3 s.');
  assert.equal(await host.locator('#apiName').innerText(), '#general · slowmode 10 s · channel ready');

  // Raising the legit delay to the slowmode drops the warning from the notice.
  await host.locator('#tab-timing').click();
  await host.locator('#legitDelay').fill('12');
  await host.locator('#tab-compose').click();
  await host.locator('[data-act="checkChannel"]').click();
  await waitNotice('Channel checked: #general. Slowmode 10 s.');
  assert.equal(await host.locator('#apiName').innerText(), '#general · slowmode 10 s · channel ready');

  // Check my setup names the slowmode and warns again once the delay is short.
  await host.locator('#tab-timing').click();
  await host.locator('#legitDelay').fill('3');
  await host.locator('#tab-check').click();
  await host.locator('[data-act="doctor"]').click();
  await page.waitForFunction(() => /Slowmode 10 s/.test(document.querySelector('#discord-spammer-host #doctorList').textContent));
  const channelRow = await host.locator('#doctorList li').evaluateAll((rows) => {
    const row = rows.find((item) => item.textContent.includes('Send channel'));
    return row ? { text: row.textContent, flag: row.querySelector('.doc-flag').className } : null;
  });
  assert.ok(channelRow && channelRow.text.includes('Slowmode 10 s'), 'the check names the slowmode');
  assert.match(channelRow.text, /Legit delay is 3 s/);
  assert.match(channelRow.flag, /warn/, 'the check warns on a short legit delay');

  // 2) Dedupe queue: repeats and a repeated fenced block are dropped, first
  // copy kept, fence kept whole.
  await host.locator('#tab-compose').click();
  const source = [
    'alpha',
    'bravo',
    'alpha',
    '```',
    'line one',
    'line two',
    '```',
    '```',
    'line one',
    'line two',
    '```',
  ].join('\n');
  await host.locator('#messages').fill(source);
  assert.equal(await host.locator('#queueBoard .queue-row').count(), 5);
  await host.locator('[data-act="dedupeQueue"]').click();
  await waitNotice('Removed 2 duplicate lines.');
  assert.equal(await host.locator('#messages').inputValue(), 'alpha\nbravo\n```\nline one\nline two\n```');
  assert.equal(await host.locator('#queueBoard .queue-row').count(), 3);
  assert.equal(await host.locator('#queueRepeats').isHidden(), true, 'the repeat warning clears');

  // A clean queue is left untouched.
  const before = await host.locator('#messages').inputValue();
  await host.locator('[data-act="dedupeQueue"]').click();
  await waitNotice('Every line is different.');
  assert.equal(await host.locator('#messages').inputValue(), before);

  const body = await page.evaluate(() => document.body.innerText);
  assert.equal(body.includes(token), false, 'the page shows no token');
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  await browser.close();
  console.log('round67: slowmode check and dedupe queue pass');
})().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
