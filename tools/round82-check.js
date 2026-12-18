'use strict';

// Round 82 end to end in headless Chromium on the preview page:
// 1) Simple is the default: the cadence, pace, runway and readiness strips are hidden.
// 2) The header toggle flips to Advanced, the strips show, and the choice survives a reload.
// 3) The gap range line follows the saved timing.
// 4) Layout at 1920x1080, 1440x900 and 390x844 with renders in docs/renders.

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
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.route('https://api.github.com/**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ tag_name: 'v1.29.0', html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/v1.29.0' }),
  }));
  await page.route('https://raw.githubusercontent.com/**', (route) => route.fulfill({ status: 404, body: 'not found' }));

  const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host .shell');
  const host = page.locator('#discord-spammer-host');

  // 1) Simple default.
  const simple = await page.evaluate(() => {
    const shell = document.querySelector('#discord-spammer-host .shell');
    const vis = (sel) => {
      const el = document.querySelector('#discord-spammer-host ' + sel);
      return el ? getComputedStyle(el).display !== 'none' : null;
    };
    const toggle = document.querySelector('#discord-spammer-host #uiModeToggle');
    return {
      mode: shell.dataset.uiMode,
      label: toggle.textContent,
      pressed: toggle.getAttribute('aria-pressed'),
      cadence: vis('.cadence'), pace: vis('.pace'), runway: vis('.runway'), readiness: vis('.readiness'),
      status: vis('.status-card'), tabs: vis('.tabs'),
    };
  });
  assert.equal(simple.mode, 'simple', 'fresh install starts simple');
  assert.equal(simple.label, 'simple');
  assert.equal(simple.pressed, 'false');
  assert.equal(simple.cadence, false, 'cadence strip hidden in simple');
  assert.equal(simple.pace, false, 'pace strip hidden in simple');
  assert.equal(simple.runway, false, 'runway strip hidden in simple');
  assert.equal(simple.readiness, false, 'readiness strip hidden in simple');
  assert.equal(simple.status, true, 'the run monitor stays visible');
  assert.equal(simple.tabs, true, 'the tabs stay visible');

  // 2) Toggle to Advanced and check the strips.
  await host.locator('#uiModeToggle').click();
  await page.waitForTimeout(260);
  const advanced = await page.evaluate(() => {
    const shell = document.querySelector('#discord-spammer-host .shell');
    const vis = (sel) => {
      const el = document.querySelector('#discord-spammer-host ' + sel);
      return el ? getComputedStyle(el).display !== 'none' : null;
    };
    const toggle = document.querySelector('#discord-spammer-host #uiModeToggle');
    return {
      mode: shell.dataset.uiMode,
      label: toggle.textContent,
      pressed: toggle.getAttribute('aria-pressed'),
      cadence: vis('.cadence'), pace: vis('.pace'), runway: vis('.runway'), readiness: vis('.readiness'),
      saved: JSON.parse(localStorage.getItem('ds.config.v1') || '{}').uiMode,
    };
  });
  assert.equal(advanced.mode, 'advanced', 'the toggle flips to advanced');
  assert.equal(advanced.label, 'advanced');
  assert.equal(advanced.pressed, 'true');
  assert.equal(advanced.cadence, true, 'cadence strip shows in advanced');
  assert.equal(advanced.pace, true, 'pace strip shows in advanced');
  assert.equal(advanced.runway, true, 'runway strip shows in advanced');
  assert.equal(advanced.readiness, true, 'readiness strip shows in advanced');
  assert.equal(advanced.saved, 'advanced', 'the mode is saved in the config');

  // 3) Reload keeps Advanced; the gap range line follows the timing.
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host .shell');
  const afterReload = await page.evaluate(() => {
    const shell = document.querySelector('#discord-spammer-host .shell');
    const toggle = document.querySelector('#discord-spammer-host #uiModeToggle');
    return {
      mode: shell.dataset.uiMode,
      label: toggle.textContent,
      gap: document.querySelector('#discord-spammer-host #gapRange').textContent,
    };
  });
  assert.equal(afterReload.mode, 'advanced', 'advanced comes back after a reload');
  assert.equal(afterReload.label, 'advanced');
  assert.equal(afterReload.gap, 'gap 3.5s\u20134.3s \u00b7 typing 0.5s\u20131.3s \u00b7 break 45s every 8', 'default gap range: ' + afterReload.gap);

  await host.locator('#tab-timing').click();
  await host.locator('#jitter').fill('20');
  await page.waitForTimeout(260);
  const withJitter = await page.evaluate(() => document.querySelector('#discord-spammer-host #gapRange').textContent);
  assert.equal(withJitter, 'gap 2.9s\u20134.9s \u00b7 jitter \u00b120% \u00b7 typing 0.5s\u20131.3s \u00b7 break 45s every 8', 'gap range follows the jitter: ' + withJitter);
  await host.locator('#tab-compose').click();

  // 4) Layout at three sizes with renders.
  const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
  fs.mkdirSync(outDir, { recursive: true });
  for (const size of [
    { width: 1920, height: 1080, file: 'panel-round82-1920x1080.png' },
    { width: 1440, height: 900, file: 'panel-round82-1440x900.png' },
    { width: 390, height: 844, file: 'panel-round82-390x844.png' },
  ]) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.evaluate(() => {
      const shell = document.querySelector('#discord-spammer-host .shell');
      if (shell) shell.scrollTop = 0;
    });
    await page.waitForTimeout(240);
    const box = await page.evaluate(() => {
      const shell = document.querySelector('#discord-spammer-host .shell');
      const r = shell.getBoundingClientRect();
      const gap = document.querySelector('#discord-spammer-host #gapRange').getBoundingClientRect();
      const toggle = document.querySelector('#discord-spammer-host #uiModeToggle').getBoundingClientRect();
      return {
        left: Math.round(r.left), right: Math.round(r.right),
        scroll: shell.scrollWidth, client: shell.clientWidth,
        gapIn: gap.left >= r.left - 0.5 && gap.right <= r.right + 0.5 && gap.width > 0 && gap.height > 0,
        toggleIn: toggle.left >= r.left - 0.5 && toggle.right <= r.right + 0.5 && toggle.width > 0 && toggle.height > 0,
      };
    });
    assert.ok(box.left >= 0 && box.right <= size.width, `panel fits ${size.width}: ${JSON.stringify(box)}`);
    assert.ok(box.scroll <= box.client + 1, `no sideways scroll at ${size.width}: ${box.scroll} > ${box.client}`);
    assert.ok(box.gapIn, `gap range line fits the panel at ${size.width}: ${JSON.stringify(box)}`);
    assert.ok(box.toggleIn, `mode toggle fits the panel at ${size.width}: ${JSON.stringify(box)}`);
    await page.screenshot({ path: path.join(outDir, size.file) });
  }
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  await browser.close();
  console.log('round82: simple/advanced toggle, gap range line and layout pass');
})().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
