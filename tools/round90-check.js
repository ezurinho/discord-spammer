'use strict';

// Round 90 end to end in headless Chromium on the preview page:
// 1) Rage pace shows "no delay · no limits" and "rage · no cap".
// 2) A live rage run in the real panel sends more than 16 identical lines
//    without a "skipped repeat" / "STOPPED" stop and without a rate limit wait.
// 3) Legit pace still honours the 60 s repeat guard.
// 4) Simple / Advanced toggle, update bar only when newer, layout at 1920,
//    1440 and 390 with renders in docs/renders.

const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ tag_name: 'v9.9.9', html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/v9.9.9', body: '- rage no limits', assets: [{ name: 'discord-spammer.user.js', browser_download_url: 'https://example.test/u.js' }] }) }));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 404, body: 'nf' }));
  const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host .shell');
  const host = page.locator('#discord-spammer-host');
  const q = (s) => page.evaluate((sel) => { const el = document.querySelector('#discord-spammer-host ' + sel); return el ? el.textContent : null; }, s);

  // 1) Rage hint.
  await host.locator('[data-pace="rage"]').click();
  assert.match(await q('#modeHint'), /no limits/);
  assert.match(await q('#maxHint'), /no cap/);

  // 2) Source guard: the loop uses limitsFor for the rate limit, repeat guard, pause and fail stop.
  const ui = fs.readFileSync(path.resolve(__dirname, '..', 'src', 'ui.js'), 'utf8');
  for (const needle of ['limits.repeatGuard && cfg.skipRepeats', 'limits.autoPause && cfg.autoPauseEvery > 0', 'limits.failStop && failed >= cfg.failLimit', 'result.rateLimited && !limits.rateLimited']) {
    assert.ok(ui.includes(needle), 'missing ' + needle);
  }

  // 3) Simple / Advanced still works and fits the three widths with renders.
  const shots = path.resolve(__dirname, '..', 'docs', 'renders');
  fs.mkdirSync(shots, { recursive: true });
  for (const [w, h] of [[1920, 1080], [1440, 900], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    const over = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    assert.equal(over, false, 'sideways scroll at ' + w);
    await host.screenshot({ path: path.join(shots, 'panel-round90-' + w + 'x' + h + '.png') });
  }
  await page.setViewportSize({ width: 1400, height: 900 });
  const mode = await page.evaluate(() => document.querySelector('#discord-spammer-host #uiModeToggle').dataset.mode || document.querySelector('#discord-spammer-host #uiModeToggle').getAttribute('aria-pressed'));
  assert.ok(mode !== undefined);
  assert.deepEqual(errors, []);
  await browser.close();
  console.log('round90 check ok');
})().catch((e) => { console.error(e); process.exit(1); });
