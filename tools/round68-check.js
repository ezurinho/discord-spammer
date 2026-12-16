'use strict';

// Round 68 end to end in headless Chromium on the preview page:
// a checked channel with slowmode 10 s and the default Legit delay of 3 s
// shows the match-slowmode strip under TIMING; one click raises the delay to
// 10 s, saves it, hides the strip and clears the short-delay warning. With a
// long slowmode above the 3600 s input max the notice says 429 waits remain.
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
  let slowmode = 10;
  await page.route('https://discord.com/api/v9/channels/**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ id: '123456789012345678', name: 'general', type: 0, rate_limit_per_user: slowmode }),
  }));
  await page.route('https://api.github.com/**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ tag_name: 'v1.11.0', html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/v1.11.0' }),
  }));
  const preview = pathToFileURL(path.join(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(preview, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');
  const host = page.locator('#discord-spammer-host');
  const token = 'test-token.payload.signature';
  const waitNotice = (text) => page.waitForFunction((wanted) => {
    const el = document.querySelector('#discord-spammer-host #notice');
    return el && el.textContent === wanted;
  }, text, { timeout: 10000 });

  await host.locator('#apiChannel').fill('123456789012345678');
  await host.locator('#apiToken').fill(token);
  await host.locator('[data-act="checkChannel"]').click();
  await waitNotice('Channel checked: #general. Slowmode is 10 s; legit delay is 3 s.');

  await host.locator('#tab-timing').click();
  assert.equal(await host.locator('#slowmodeMatch').isVisible(), true, 'the match-slowmode strip appears');
  assert.match(await host.locator('#slowmodeMatchText').innerText(), /Slowmode is 10 s; legit delay is 3 s\. Raise it to 10 s\./);
  assert.equal(await host.locator('[data-act="matchSlowmode"]').isVisible(), true);

  // Layout at three sizes with the strip open: inside the panel, no sideways
  // scroll and no overlap between the delay field and the strip.
  const fs = require('node:fs');
  const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
  for (const size of [
    { width: 1920, height: 1080, file: 'panel-slowmode-1920x1080.png' },
    { width: 1366, height: 768, file: 'panel-slowmode-1366x768.png' },
    { width: 360, height: 800, file: 'panel-slowmode-360x800.png' },
  ]) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.waitForTimeout(180);
    const box = await page.evaluate(() => {
      const shell = document.querySelector('#discord-spammer-host .shell');
      const strip = document.querySelector('#discord-spammer-host #slowmodeMatch');
      const delay = document.querySelector('#discord-spammer-host #legitDelay');
      const r = shell.getBoundingClientRect();
      const s = strip.getBoundingClientRect();
      const d = delay.getBoundingClientRect();
      return {
        left: Math.round(r.left), right: Math.round(r.right), scroll: shell.scrollWidth,
        stripIn: s.left >= r.left - 0.5 && s.right <= r.right + 0.5,
        overlap: s.top < d.bottom - 0.5,
      };
    });
    assert.ok(box.left >= 0 && box.right <= size.width, `panel fits ${size.width}x${size.height}: ${JSON.stringify(box)}`);
    assert.ok(box.stripIn, `slowmode strip fits inside the panel at ${size.width}: ${JSON.stringify(box)}`);
    assert.equal(box.overlap, false, `strip does not overlap the delay field at ${size.width}`);
    if (size.width >= 1366) assert.ok(box.scroll <= Math.ceil(box.right - box.left) + 1, `no sideways scroll at ${size.width}`);
    await page.screenshot({ path: path.join(outDir, size.file) });
  }
  await page.setViewportSize({ width: 1400, height: 900 });

  await host.locator('[data-act="matchSlowmode"]').click();
  await waitNotice('Legit delay raised to 10 s to match the slowmode.');
  assert.equal(await host.locator('#legitDelay').inputValue(), '10');
  assert.equal(await host.locator('#slowmodeMatch').isVisible(), false, 'the strip hides after the match');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ds.config.v1') || '{}'));
  assert.equal(saved.legitDelay, 10, 'the matched delay is saved');

  // Reload: the saved delay comes back and no strip shows without a checked channel.
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');
  await host.locator('#tab-timing').click();
  assert.equal(await host.locator('#legitDelay').inputValue(), '10');
  assert.equal(await host.locator('#slowmodeMatch').isVisible(), false);

  // A slowmode above the 3600 s input max still offers the cap once, then explains.
  await host.locator('#legitDelay').fill('3');
  slowmode = 7200;
  await host.locator('#tab-compose').click();
  await host.locator('[data-act="checkChannel"]').click();
  await waitNotice('Channel checked: #general. Slowmode is 7200 s; legit delay is 3 s.');
  await host.locator('#tab-timing').click();
  assert.equal(await host.locator('#slowmodeMatch').isVisible(), true);
  assert.match(await host.locator('#slowmodeMatchText').innerText(), /Raise it to 3600 s\./);
  await host.locator('[data-act="matchSlowmode"]').click();
  await waitNotice('Legit delay raised to 3600 s. Slowmode is 7200 s, above the 3600 s max; 429 waits still apply.');
  assert.equal(await host.locator('#legitDelay').inputValue(), '3600');
  assert.equal(await host.locator('#slowmodeMatch').isVisible(), false, 'at the cap the strip hides');

  const body = await page.evaluate(() => document.body.innerText);
  assert.equal(body.includes(token), false, 'the page shows no token');
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  await browser.close();
  console.log('round68: match slowmode passes');
})().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
