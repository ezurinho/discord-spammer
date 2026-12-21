'use strict';

// Round 99, real check in headless Chromium (preview.html, mock Discord): a
// send answered with a captcha challenge (400, captcha_key + captcha_service)
// pauses the run at once, shows the notice and never counts the line as failed;
// Resume retries it. Renders go to docs/renders/panel-round99-*.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const CHANNEL = '123456789012345678';
const TOKEN = 'test-token.payload.signature';

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
  const errors = [];
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 404, body: '{}' }));
    await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 404, body: 'nf' }));
    const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    // Seed a live run: token, channel, two lines, no typing gap.
    await page.evaluate(({ channel, token }) => {
      localStorage.setItem('ds.api.v1', JSON.stringify({ channelId: channel, token, extraChannels: '' }));
      const raw = JSON.parse(localStorage.getItem('ds.config.v1') || '{}');
      Object.assign(raw, {
        dryRun: false,
        messages: ['hello captcha', 'second line'],
        paceMode: 'legit',
        legitDelay: 1,
        jitter: 0,
        typing: false,
        repeat: 1,
        maxSends: 5,
        startAt: '',
        startDelay: 0,
        windowFrom: '',
        windowTo: '',
        stopAfter: 0,
        autoPauseEvery: 0,
      });
      localStorage.setItem('ds.config.v1', JSON.stringify(raw));
    }, { channel: CHANNEL, token: TOKEN });
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    // Mock fetch: channel lookup ok, every message send answers a captcha.
    await page.evaluate(() => {
      window.__sends = 0;
      const real = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        const href = typeof input === 'string' ? input : (input && input.url) || '';
        const method = ((init && init.method) || 'GET').toUpperCase();
        if (/\/channels\/\d+$/.test(href) && method === 'GET') {
          return new Response(JSON.stringify({ id: '123456789012345678', name: 'general', type: 0, rate_limit_per_user: 0 }), { status: 200, headers: { 'content-type': 'application/json' } });
        }
        if (/\/messages$/.test(href) && method === 'POST') {
          window.__sends += 1;
          return new Response(JSON.stringify({ message: 'You need to verify you are human', code: 0, captcha_key: ['abc123'], captcha_service: 'hcaptcha' }), { status: 400, headers: { 'content-type': 'application/json' } });
        }
        if (/discord\.com/.test(href)) return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
        return real(input, init);
      };
    });
    // Live send: Dry run is on at load, uncheck it like a person would.
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #dryRun');
      box.checked = false;
      box.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const host = page.locator('#discord-spammer-host');
    const text = (selector) => host.locator(selector).innerText();

    await host.locator('[data-act="start"]').click();
    await page.waitForFunction(() => (document.querySelector('#discord-spammer-host #notice')?.textContent || '').includes('captcha'), null, { timeout: 15000 });
    assert.equal((await text('#state')).trim(), 'PAUSED', 'run paused on captcha');
    assert.match(await text('#notice'), /Discord asked for a captcha\. Solve it in Discord, then press Resume\./);
    assert.match(await text('#log'), /captcha required · run paused until you solve it in Discord/);
    assert.equal(await page.evaluate(() => window.__sends), 1, 'the line is not retried on its own');
    assert.match(await text('#mini'), /^0\//, 'nothing counted as sent');

    // Renders while the captcha pause is on screen.
    const shots = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(shots, { recursive: true });
    for (const [w, h] of [[1920, 1080], [1440, 900], [390, 844]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(150);
      const over = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
      assert.equal(over, false, 'sideways scroll at ' + w);
      const notice = await host.locator('#notice').boundingBox();
      const shell = await host.locator('.shell').boundingBox();
      assert.ok(notice && notice.x >= shell.x - 1 && notice.x + notice.width <= shell.x + shell.width + 1, 'notice inside the panel at ' + w);
      await host.screenshot({ path: path.join(shots, 'panel-round99-' + w + 'x' + h + '.png') });
    }

    // Resume retries the same line: another captcha reply, paused again.
    await host.locator('[data-act="pause"]').click();
    await page.waitForFunction(() => window.__sends >= 2, null, { timeout: 10000 });
    await page.waitForFunction(() => !(document.querySelector('#discord-spammer-host #notice')?.textContent || '').includes('captcha'), null, { timeout: 5000 }).catch(() => {});
    await page.waitForFunction(() => (document.querySelector('#discord-spammer-host #notice')?.textContent || '').includes('captcha'), null, { timeout: 10000 });
    assert.equal(await page.evaluate(() => window.__sends), 2, 'resume sends the same line again, not the next one');
    const log = await text('#log');
    assert.equal((log.match(/captcha required/g) || []).length, 2, 'captcha logged twice');
    assert.equal(await host.locator('[data-act="stop"]').isEnabled(), true);
    await host.locator('[data-act="stop"]').click();
    await page.waitForTimeout(300);
    assert.equal((await text('#state')).trim(), 'STOPPED');
    assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
    console.log('round99 captcha guard: pause on 400 captcha, notice shown, resume retries same line, fits 1920/1440/390');
    await context.close();
  } finally {
    await browser.close();
  }
  console.log('round99 check ok');
})().catch((e) => { console.error(e && e.stack ? e.stack : e); process.exit(1); });
