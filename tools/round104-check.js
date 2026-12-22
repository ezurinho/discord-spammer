'use strict';

// Round 104 end to end in headless Chromium on the preview page:
// 1) Up to date: no bar, nothing downloaded.
// 2) A newer release opens the bar with Install + Download and the note.
// 3) Install downloads a 80 KiB script with non-ASCII text in byte Range
//    chunks, verifies its SHA-256 and version, and opens the release .user.js
//    URL so Tampermonkey shows its update page.
// 4) A wrong hash applies nothing, names the mismatch and opens no tab.
// 5) A wrong @version applies nothing even when the hash matches.
// 6) The last good check paints from the cache on reload without a request.
// 7) Renders 1920x1080, 1440x900 and 390x844 in docs/renders/panel-round104-*.
// All GitHub routes are mocked; no real request leaves the machine.

const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const ASSET = 'https://github.com/ezurinho/discord-spammer/releases/download/v9.9.9/discord-spammer.user.js';
const SUMS = 'https://github.com/ezurinho/discord-spammer/releases/download/v9.9.9/SHA256SUMS.txt';
const FILE = 'discord-spammer.user.js';
// A script over 64 KiB with 2-byte and 3-byte UTF-8 characters, so a chunk
// boundary lands inside multi-byte text and a string-length offset drifts.
const GOOD = [
  '// ==UserScript==',
  '// @name         Discord Spammer',
  '// @version      9.9.9',
  '// @updateURL    https://github.com/ezurinho/discord-spammer/releases/latest/download/discord-spammer.meta.js',
  '// @downloadURL  https://github.com/ezurinho/discord-spammer/releases/latest/download/discord-spammer.user.js',
  '// ==/UserScript==',
  '{',
  '  const pad = "' + '·…↑↓—'.repeat(8000) + '";',
  '  console.log("update 9.9.9", pad.length);',
  '}();',
  '',
].join('\n');
const sha = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');
const hash = sha(GOOD);
assert.ok(Buffer.byteLength(GOOD, 'utf8') > 64 * 1024, 'the test script must span two chunks');
assert.ok(GOOD.length < Buffer.byteLength(GOOD, 'utf8'), 'the test script must have non-ASCII text');

function byteRange(body) {
  return (route) => {
    const bytes = Buffer.from(body, 'utf8');
    const headers = route.request().headers();
    const match = /bytes=(\d+)-(\d*)/.exec(headers.range || '');
    const common = {
      'access-control-allow-origin': '*',
      'access-control-expose-headers': 'content-range',
      'accept-ranges': 'bytes',
    };
    if (!match) {
      return route.fulfill({ status: 200, contentType: 'text/javascript', headers: common, body: bytes });
    }
    const start = Number(match[1]);
    const end = match[2] ? Math.min(bytes.length, Number(match[2]) + 1) : bytes.length;
    if (start >= bytes.length) {
      return route.fulfill({
        status: 416,
        headers: { ...common, 'content-range': 'bytes */' + bytes.length },
        body: '',
      });
    }
    return route.fulfill({
      status: 206,
      contentType: 'text/javascript',
      headers: { ...common, 'content-range': 'bytes ' + start + '-' + (end - 1) + '/' + bytes.length },
      body: bytes.subarray(start, end),
    });
  };
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--no-sandbox'],
  });
  const errors = [];
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (m) => {
      if (m.type() === 'error' && !/Failed to load resource|status of 404/.test(m.text())) errors.push(m.text());
    });
    let releaseTag = 'v1.46.0';
    let assetBody = GOOD;
    let publishedHash = hash;
    let apiHits = 0;
    let rangeHits = 0;
    await page.route('https://api.github.com/**', (route) => {
      apiHits += 1;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({
          tag_name: releaseTag,
          html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/' + releaseTag,
          body: '- Auto-update from GitHub releases\n- SHA-256 checked before install',
          assets: releaseTag === 'v1.46.0'
            ? [{ name: FILE, browser_download_url: 'https://github.com/ezurinho/discord-spammer/releases/download/v1.46.0/discord-spammer.user.js', digest: 'sha256:' + '0'.repeat(64) }]
            : [
              { name: FILE, browser_download_url: ASSET, digest: 'sha256:' + publishedHash },
              { name: 'SHA256SUMS.txt', browser_download_url: SUMS },
            ],
        }),
      });
    });
    await page.route(SUMS, (route) => route.fulfill({
      status: 200,
      contentType: 'text/plain',
      headers: { 'access-control-allow-origin': '*' },
      body: publishedHash + '  ' + FILE + '\n',
    }));
    await page.route('https://github.com/ezurinho/discord-spammer/releases/download/**', (route) => {
      if (route.request().url().endsWith('SHA256SUMS.txt')) return route.fallback();
      rangeHits += 1;
      return byteRange(assetBody)(route);
    });
    await page.route('https://raw.githubusercontent.com/**', (route) => route.fulfill({ status: 404, body: 'nf' }));

    const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    const host = page.locator('#discord-spammer-host');
    await page.evaluate(() => {
      window.__opened = [];
      window.open = (target) => {
        window.__opened.push(String(target));
        return { opener: window };
      };
    });

    // 1) Up to date: no bar, nothing downloaded.
    await page.evaluate(() => document.querySelector('#discord-spammer-host [data-act="checkUpdate"]').click());
    await page.waitForFunction(() => (document.querySelector('#discord-spammer-host #notice')?.textContent || '').includes('latest version'));
    assert.equal(await page.evaluate(() => document.querySelector('#discord-spammer-host #updateBar').hidden), true, 'silent when up to date');
    assert.equal(rangeHits, 0, 'nothing downloaded when up to date');
    assert.equal(await page.evaluate(() => localStorage.getItem('ds.update.v1')), null, 'no update cache when up to date');

    // 2) Newer release: bar opens with Install and the note.
    releaseTag = 'v9.9.9';
    await page.evaluate(() => document.querySelector('#discord-spammer-host [data-act="checkUpdate"]').click());
    await page.waitForFunction(() => !document.querySelector('#discord-spammer-host #updateBar').hidden);
    assert.equal(await host.locator('#updateVersion').innerText(), 'v9.9.9');
    assert.equal(await host.locator('#updateNote').innerText(), 'Auto-update from GitHub releases');
    assert.equal(await host.locator('#updateInstall').innerText(), 'Install');
    assert.equal(await host.locator('#updateLink').getAttribute('href'), ASSET);
    const cached = await page.evaluate(() => JSON.parse(localStorage.getItem('ds.update.v1') || 'null'));
    assert.equal(cached.latest, '9.9.9');
    assert.equal(cached.newer, true);
    assert.equal(cached.downloadURL, ASSET);
    assert.equal('token' in cached, false, 'the cache never holds a token');

    // 3) Install: byte chunks, SHA-256 verified, release page opened.
    await host.locator('#updateInstall').click();
    await page.waitForFunction(() => {
      const note = document.querySelector('#discord-spammer-host #updateNote');
      return note && /SHA-256 .{12} verified/.test(note.textContent || '');
    });
    const note = await host.locator('#updateNote').innerText();
    assert.ok(note.includes('SHA-256 ' + hash.slice(0, 12) + ' verified'), 'note shows the short hash: ' + note);
    assert.ok(note.includes('Tampermonkey opened the update page'), 'note names the update page');
    assert.ok(note.includes('settings and queue stay'), 'note names the data kept');
    const opened = await page.evaluate(() => window.__opened);
    assert.deepEqual(opened, [ASSET], 'the release .user.js URL was opened');
    assert.match(await host.locator('#notice').innerText(), /Press Update in Tampermonkey/);
    assert.ok(rangeHits >= 2, 'the 80 KiB script was read in at least two Range chunks: ' + rangeHits);
    assert.equal(await host.locator('#updateInstall').innerText(), 'Install', 'button returns to Install');

    // 4) Wrong hash: nothing opened, the note says why.
    assetBody = GOOD + '\n/* tampered */\n';
    const before = rangeHits;
    await host.locator('#updateInstall').click();
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #updateNote');
      return el && /Update not applied: checksum mismatch/.test(el.textContent || '');
    }, null, { timeout: 10000 });
    assert.ok(rangeHits > before, 'the wrong script was downloaded and checked');
    assert.match(await host.locator('#notice').innerText(), /Update not applied: checksum mismatch/);
    assert.deepEqual(await page.evaluate(() => window.__opened), [ASSET], 'no new tab on a bad hash');

    // 5) Wrong version: the hash matches but the @version does not.
    releaseTag = 'v9.9.10';
    assetBody = GOOD;
    publishedHash = hash;
    await page.evaluate(() => document.querySelector('#discord-spammer-host [data-act="checkUpdate"]').click());
    await page.waitForFunction(() => document.querySelector('#discord-spammer-host #updateVersion').textContent === 'v9.9.10');
    await host.locator('#updateInstall').click();
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #updateNote');
      return el && /Update not applied: version mismatch/.test(el.textContent || '');
    }, null, { timeout: 10000 });
    assert.match(await host.locator('#notice').innerText(), /release says 9\.9\.10, file says 9\.9\.9/);
    assert.deepEqual(await page.evaluate(() => window.__opened), [ASSET], 'no new tab on a wrong version');

    // 6) Cache: a good answer paints on reload without a new API call.
    releaseTag = 'v9.9.9';
    assetBody = GOOD;
    publishedHash = hash;
    await page.evaluate(() => document.querySelector('#discord-spammer-host [data-act="checkUpdate"]').click());
    await page.waitForFunction(() => document.querySelector('#discord-spammer-host #updateVersion').textContent === 'v9.9.9');
    const hitsBefore = apiHits;
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    await page.waitForFunction(() => !document.querySelector('#discord-spammer-host #updateBar').hidden);
    assert.equal(await page.locator('#discord-spammer-host #updateVersion').innerText(), 'v9.9.9', 'the cached version paints');
    assert.equal(apiHits, hitsBefore, 'a reload inside 5 minutes does not call GitHub');
    await page.evaluate(() => {
      window.__opened = [];
      window.open = (target) => {
        window.__opened.push(String(target));
        return { opener: window };
      };
    });

    // 7) Renders with the bar visible at three sizes.
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round104-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round104-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round104-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => {
        const bar = document.querySelector('#discord-spammer-host #updateBar');
        if (bar && typeof bar.scrollIntoView === 'function') bar.scrollIntoView({ block: 'center' });
      });
      await page.waitForTimeout(240);
      const fit = await page.evaluate(() => {
        const shell = document.querySelector('#discord-spammer-host .shell');
        const bar = document.querySelector('#discord-spammer-host #updateBar');
        const btn = document.querySelector('#discord-spammer-host #updateInstall');
        const link = document.querySelector('#discord-spammer-host #updateLink');
        const s = shell.getBoundingClientRect();
        const b = bar.getBoundingClientRect();
        const i = btn.getBoundingClientRect();
        const l = link.getBoundingClientRect();
        return {
          inside: b.left >= s.left - 1 && b.right <= s.right + 1,
          buttonsInside: i.left >= b.left - 1 && i.right <= b.right + 1 && l.right <= b.right + 1,
          noSideScroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        };
      });
      assert.equal(fit.inside, true, size.file + ': bar fits inside the shell');
      assert.equal(fit.buttonsInside, true, size.file + ': Install and Download stay inside the bar');
      assert.equal(fit.noSideScroll, true, size.file + ': no sideways scroll');
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }

    if (errors.length) throw new Error('page errors: ' + errors.join(' | '));
    console.log('round104 ok · hash', hash.slice(0, 12), '· range requests', rangeHits, '· api calls', apiHits);
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round104:', error.message); process.exit(1); });
