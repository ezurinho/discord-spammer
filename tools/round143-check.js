'use strict';

// Round 143, real check in headless Chromium (preview.html, mock Discord):
// A) Reverse queue flips the composer lines and keeps fenced blocks whole.
// B) Undo puts the old order back.
// C) One line and repeated lines say there is nothing to reverse.
// D) Renders at 1920, 1440 and 390 px.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

async function openPage(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !/status of (400|401|403|404|409|429|503)|Failed to load resource/.test(message.text())) errors.push(message.text());
  });
  await page.route('https://discord.com/api/**', (route) => {
    const req = route.request();
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
      'Access-Control-Expose-Headers': '*',
    };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ id: '123456789012345678', name: 'general', type: 0, guild_id: '223456789012345678' }) });
  });
  await page.route('https://discord.com/api/guilds/**', (route) => route.fulfill({ status: 404, body: '' }));
  await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 404, body: '{}' }));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 404, body: 'nf' }));
  const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host .shell');
  const host = page.locator('#discord-spammer-host');
  const waitNotice = async (want, timeout = 8000) => {
    try {
      await page.waitForFunction((value) => {
        const el = document.querySelector('#discord-spammer-host #notice');
        return el && el.textContent.includes(value);
      }, want, { timeout });
    } catch (error) {
      const current = await host.locator('#notice').innerText().catch(() => '');
      throw new Error('notice not found: ' + want + ' · current: ' + current);
    }
  };
  const setValue = (selector, value) => page.evaluate(([sel, val]) => {
    const el = document.querySelector('#discord-spammer-host ' + sel);
    el.value = val;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, [selector, value]);
  const queueValue = () => page.evaluate(() => document.querySelector('#discord-spammer-host #messages').value);
  return { page, context, errors, host, waitNotice, setValue, queueValue };
}

(async () => {
  const launch = { headless: true };
  const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  if (fs.existsSync(chrome)) launch.executablePath = chrome;
  const browser = await chromium.launch(launch);
  try {
    const t = await openPage(browser);
    const { page, host, waitNotice, setValue, queueValue } = t;
    await host.locator('[data-tab="compose"]').click();
    await setValue('#messages', 'alpha\nbravo\ncharlie');
    assert.equal(await queueValue(), 'alpha\nbravo\ncharlie');
    const button = host.locator('[data-act="reverseQueue"]');
    assert.equal(await button.count(), 1, 'the reverse queue button exists');
    assert.equal((await button.innerText()).trim(), 'reverse queue');
    await button.click();
    await waitNotice('Reversed 3 lines.');
    assert.equal(await queueValue(), 'charlie\nbravo\nalpha', 'the queue is reversed');
    await host.locator('[data-act="undoQueue"]').click();
    assert.equal(await queueValue(), 'alpha\nbravo\ncharlie', 'undo puts the old order back');
    await setValue('#messages', 'a\n```\ncode\nline\n```\nb');
    await button.click();
    await waitNotice('Reversed 3 lines.');
    assert.equal(await queueValue(), 'b\n```\ncode\nline\n```\na', 'a fenced block stays whole');
    await setValue('#messages', 'one');
    await button.click();
    await waitNotice('Need at least two different lines to reverse.');
    assert.equal(await queueValue(), 'one', 'one line stays as it is');
    await setValue('#messages', 'same\nsame');
    await button.click();
    await waitNotice('Need at least two different lines to reverse.');
    assert.equal(await queueValue(), 'same\nsame', 'repeated lines stay as they are');
    await setValue('#messages', 'first line\nsecond line\nthird line');
    await button.click();
    await waitNotice('Reversed 3 lines.');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    await host.locator('.queue-tools').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round143-1440x900.png') });
    console.log('render: panel-round143-1440x900.png');
    const sizes = [
      { width: 1920, height: 1080, file: 'panel-round143-1920x1080.png' },
      { width: 390, height: 844, file: 'panel-round143-390x844.png' },
    ];
    for (const size of sizes) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    assert.deepEqual(t.errors, []);
    console.log('round143 ok · reverse queue');
    await browser.close();
  } catch (error) {
    console.error('round143 failed:', error && error.stack ? error.stack : error);
    await browser.close();
    process.exit(1);
  }
})();
