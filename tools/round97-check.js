'use strict';

// Round 97 end to end in headless Chromium on the preview page:
// 1) Bar stays hidden when no newer release exists (silence).
// 2) A newer release opens the bar with Install + Download and the note.
// 3) Install downloads the script in Range chunks, verifies its SHA-256
//    against the release digest and opens the release .user.js URL so
//    Tampermonkey shows its update page.
// 4) A wrong hash applies nothing and names the checksum mismatch.
// 5) Renders 1920x1080, 1440x900 and 390x844 in docs/renders/panel-round97-*.

const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const ASSET = 'https://github.com/ezurinho/discord-spammer/releases/download/v9.9.9/discord-spammer.user.js';
const SUMS = 'https://github.com/ezurinho/discord-spammer/releases/download/v9.9.9/SHA256SUMS.txt';
const FILE = 'discord-spammer.user.js';
const GOOD = [
  '// ==UserScript==',
  '// @name         Discord Spammer',
  '// @version      9.9.9',
  '// ==/UserScript==',
  'console.log("update 9.9.9");',
  '',
].join('\n');
const sha = (text) => crypto.createHash('sha256').update(text).digest('hex');
const hash = sha(GOOD);

function rangeHandler(body) {
  return (route) => {
    const headers = route.request().headers();
    const range = headers.range || '';
    const match = /bytes=(\d+)-(\d*)/.exec(range);
    if (!match) {
      return route.fulfill({ status: 200, contentType: 'text/javascript', body });
    }
    const start = Number(match[1]);
    const end = Math.min(body.length, match[2] ? Number(match[2]) + 1 : body.length);
    if (start >= body.length) {
      return route.fulfill({ status: 416, headers: { 'content-range': 'bytes */' + body.length }, body: '' });
    }
    return route.fulfill({
      status: 206,
      contentType: 'text/javascript',
      headers: { 'content-range': 'bytes ' + start + '-' + (end - 1) + '/' + body.length, 'accept-ranges': 'bytes' },
      body: body.slice(start, end),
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
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (m) => {
      if (m.type() === 'error' && !/Failed to load resource|status of 404/.test(m.text())) errors.push(m.text());
    });
    let releaseTag = 'v9.9.9';
    let assetBody = GOOD;
    let rangeHits = 0;
    await page.route('https://api.github.com/**', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        tag_name: releaseTag,
        html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/' + releaseTag,
        body: '- Verified update install\n- SHA-256 checked before install',
        assets: [
          { name: FILE, browser_download_url: ASSET, digest: 'sha256:' + hash },
          { name: 'SHA256SUMS.txt', browser_download_url: SUMS },
        ],
      }),
    }));
    await page.route(SUMS, (route) => route.fulfill({ status: 200, contentType: 'text/plain', body: hash + ' *' + FILE + '\n' }));
    await page.route(ASSET, (route) => { rangeHits += 1; return rangeHandler(assetBody)(route); });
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
    releaseTag = 'v1.44.0';
    await page.evaluate(() => document.querySelector('#discord-spammer-host [data-act="checkUpdate"]').click());
    await page.waitForFunction(() => (document.querySelector('#discord-spammer-host #notice')?.textContent || '').includes('latest version'));
    assert.equal(await page.evaluate(() => document.querySelector('#discord-spammer-host #updateBar').hidden), true, 'silent when up to date');
    assert.equal(await page.evaluate(() => document.querySelector('#discord-spammer-host #updateBar').classList.contains('on')), false);
    assert.equal(rangeHits, 0, 'nothing downloaded when up to date');

    // 2) Newer release: bar opens with Install and the note.
    releaseTag = 'v9.9.9';
    await page.evaluate(() => document.querySelector('#discord-spammer-host [data-act="checkUpdate"]').click());
    await page.waitForFunction(() => !document.querySelector('#discord-spammer-host #updateBar').hidden);
    assert.equal(await host.locator('#updateVersion').innerText(), 'v9.9.9');
    assert.equal(await host.locator('#updateNote').innerText(), 'Verified update install');
    assert.equal(await host.locator('#updateInstall').innerText(), 'Install');
    assert.equal(await host.locator('#updateLink').getAttribute('href'), ASSET);

    // 3) Install: Range chunks, SHA-256 verified, release page opened.
    await host.locator('#updateInstall').click();
    await page.waitForFunction(() => {
      const note = document.querySelector('#discord-spammer-host #updateNote');
      return note && /SHA-256 .{12} verified/.test(note.textContent || '');
    });
    const note = await host.locator('#updateNote').innerText();
    assert.ok(note.includes('SHA-256 ' + hash.slice(0, 12) + ' verified'), 'note shows the short hash: ' + note);
    assert.ok(note.includes('Tampermonkey opened the update page'), 'note names the update page');
    assert.ok(note.includes('settings and queue stay'), 'note names the data kept');
    assert.deepEqual(await page.evaluate(() => window.__opened), [ASSET], 'the release .user.js URL was opened');
    assert.ok(rangeHits >= 1, 'the script was downloaded, not linked');
    assert.equal(await host.locator('#updateInstall').innerText(), 'Install', 'button returns to Install');

    // 4) Renders with the bar visible at three sizes.
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round97-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round97-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round97-390x844.png' },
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

    // 5) Wrong hash: nothing is handed over and the note says why.
    assetBody = GOOD + '\n/* tampered */\n';
    await page.setViewportSize({ width: 1440, height: 900 });
    const before = rangeHits;
    await host.locator('#updateInstall').click();
    await page.waitForFunction(() => {
      const note = document.querySelector('#discord-spammer-host #updateNote');
      return note && /Update not applied: checksum mismatch/.test(note.textContent || '');
    }, null, { timeout: 8000 });
    assert.ok(rangeHits > before, 'the wrong script was downloaded and checked');
    assert.match(await host.locator('#notice').innerText(), /Update not applied: checksum mismatch/);
    assert.deepEqual(await page.evaluate(() => window.__opened), [ASSET], 'no new tab on a bad hash');
    assert.equal(await host.locator('#updateInstall').innerText(), 'Install');

    if (errors.length) throw new Error('page errors: ' + errors.join(' | '));
    console.log('round97 ok · hash', hash.slice(0, 12), '· range requests', rangeHits);
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round97:', error.message); process.exit(1); });
