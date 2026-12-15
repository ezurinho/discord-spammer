'use strict';

// Round 61 end to end in headless Chromium on the preview page: the theme
// button cycles dark -> rgb -> light, the rgb hue animates on its own and
// stops under reduce-motion, the pick survives a reload, and Export log
// downloads the same lines Copy log uses without the token.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--no-sandbox'],
  });
  const context = await browser.newContext({
    viewport: { width: 1400, height: 900 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  const preview = pathToFileURL(path.join(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(preview, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');
  const host = page.locator('#discord-spammer-host');
  const shellTheme = () => host.locator('.shell').getAttribute('data-theme');
  const hue = () => page.evaluate(() => {
    const shell = document.querySelector('#discord-spammer-host .shell');
    const cs = getComputedStyle(shell);
    return {
      hue: parseFloat(cs.getPropertyValue('--ds-hue')),
      name: getComputedStyle(shell.querySelector('.name')).color,
      frame: cs.borderTopColor,
      anim: cs.animationName,
    };
  });

  assert.equal(await shellTheme(), 'night', 'the panel starts dark');
  await host.locator('#tab-timing').click();
  assert.equal(await host.locator('#themeToggle').innerText(), 'rgb theme');
  await host.locator('#themeToggle').click();
  assert.equal(await shellTheme(), 'rgb', 'first click turns on rgb');
  assert.equal(await host.locator('#themeToggle').innerText(), 'light theme');
  await page.waitForTimeout(120);
  const first = await hue();
  await page.waitForTimeout(1100);
  const second = await hue();
  assert.ok(first.anim.includes('ds-rgb-hue'), 'the hue animation runs: ' + first.anim);
  assert.ok(second.hue > first.hue + 5, `hue moves: ${first.hue} -> ${second.hue}`);
  assert.notEqual(second.name, first.name, 'title colour follows the hue');

  // Reduce motion freezes the hue.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const still = await hue();
  await page.waitForTimeout(350);
  const still2 = await hue();
  assert.equal(still.anim, 'none', 'reduce-motion stops the hue animation');
  assert.equal(Math.round(still.hue), Math.round(still2.hue), 'hue holds under reduce-motion');
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  // Light and back to dark, then rgb survives a reload.
  await host.locator('#themeToggle').click();
  assert.equal(await shellTheme(), 'paper', 'second click turns on light');
  assert.equal(await host.locator('#themeToggle').innerText(), 'dark theme');
  await host.locator('#themeToggle').click();
  assert.equal(await shellTheme(), 'night', 'third click returns to dark');
  await host.locator('#themeToggle').click();
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');
  assert.equal(await shellTheme(), 'rgb', 'rgb pick is kept across reload');

  // Export log: the panel logs on boot, so the log is never empty here.
  await host.locator('#tab-compose').click();
  await host.locator('#apiToken').fill('test-token.payload.signature');
  await host.locator('#tab-log').click();
  await Promise.all([
    page.waitForEvent('download').then((d) => d.path()),
    host.locator('[data-act="export"]').click(),
  ]);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    host.locator('[data-act="exportLog"]').click(),
  ]);
  assert.match(download.suggestedFilename(), /^discord-spammer-log-\d{4}-\d{2}-\d{2}-\d{4}\.txt$/);
  const file = await download.path();
  const body = fs.readFileSync(file, 'utf8');
  assert.match(body, /info Panel ready\./);
  assert.match(body, /info Config exported\./);
  assert.match(body, /info Log exported as discord-spammer-log-/);
  assert.equal(body.includes('test-token.payload.signature'), false, 'the exported log has no token');
  assert.deepEqual(errors, []);
  await browser.close();
  console.log('round61: rgb hue ' + Math.round(first.hue) + ' -> ' + Math.round(second.hue)
    + ', reduce-motion holds, reload keeps rgb, export log downloads ' + download.suggestedFilename());
})().catch((error) => { console.error(error); process.exit(1); });
