'use strict';

// Full-page docs renders: the mock Discord page at 1920x1080 and 1366x768 with
// the panel open. Needs Playwright (PLAYWRIGHT_PATH points at a copy when it
// is not installed here). npm run check does not call it.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const SIZES = [
  { width: 1920, height: 1080, file: 'panel-1920x1080.png' },
  { width: 1366, height: 768, file: 'panel-1366x768.png' },
];

(async () => {
  const out = path.resolve(__dirname, '..', 'docs', 'renders');
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--no-sandbox'],
  });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: SIZES[0] });
    page.on('pageerror', (error) => errors.push(error.message));
    const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href
      + '?preview=1&path=%2Fchannels%2F111%2F222';
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    for (const size of SIZES) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.waitForTimeout(250);
      const box = await page.evaluate(() => {
        const shell = document.querySelector('#discord-spammer-host .shell');
        const r = shell.getBoundingClientRect();
        const side = document.querySelector('.main');
        const m = side ? side.getBoundingClientRect() : null;
        return {
          theme: shell.getAttribute('data-theme'),
          x: Math.round(r.x), y: Math.round(r.y),
          right: Math.round(r.right), bottom: Math.round(r.bottom),
          width: Math.round(r.width), height: Math.round(r.height),
          mainLeft: m ? Math.round(m.left) : null,
        };
      });
      assert.equal(box.theme, 'night', 'the panel is dark by default');
      assert.ok(box.x >= 0 && box.y >= 0 && box.right <= size.width && box.bottom <= size.height,
        `the panel fits ${size.width}x${size.height}: ${JSON.stringify(box)}`);
      assert.ok(box.mainLeft === null || box.x >= box.mainLeft, 'the panel sits over the chat, not the sidebar');
      await page.screenshot({ path: path.join(out, size.file) });
      console.log(`render: ${size.file} · night · panel ${box.width}x${box.height} at ${box.x},${box.y}`);
    }
    assert.deepEqual(errors, [], 'no page errors');
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('renders:', error.message); process.exit(1); });
