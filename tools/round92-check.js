'use strict';

// Round 92, real send-loop test in headless Chromium with a mocked Discord
// API (route interception, nothing leaves the machine):
// 1) Rage, repeat 0 (endless), one identical line: the loop passes the old
//    2000-send safety cap and keeps running (no STOPPED, no rate-limit pause,
//    no "skipped repeat"), and the new storm line names the real speed.
// 2) Renders 1920/1440/390 while the rage storm line is on screen.
// 3) Legit still keeps the repeat guard and ends STOPPED.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const CID = '123456789012345678';

async function openPage(browser, mode) {
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error' && !/429|Failed to load resource/.test(message.text())) errors.push(message.text()); });
  const posts = [];
  await page.route('https://discord.com/api/v9/channels/**', (route) => {
    const req = route.request();
    if (req.method() === 'POST') {
      posts.push(JSON.parse(req.postData() || '{}').content);
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'm' + posts.length }) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: CID, name: 'general', type: 0, guild_id: '1' }) });
  });
  await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 404, body: '{}' }));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 404, body: 'nf' }));
  const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host .shell');
  const host = page.locator('#discord-spammer-host');
  const text = (selector) => host.locator(selector).innerText();
  const state = () => text('#state');
  const stateIsDone = () => page.waitForFunction(() => {
    const node = document.querySelector('#discord-spammer-host');
    const root = node && node.shadowRoot ? node.shadowRoot : document;
    const el = root.querySelector('#state');
    return el && ['DONE', 'STOPPED', 'ERROR'].includes(el.textContent);
  }, null, { timeout: 20000 });

  await host.locator('#apiChannel').fill(CID);
  await host.locator('#apiToken').fill('test-token.payload.signature');
  await host.locator('[data-pace="' + mode.pace + '"]').click();
  await host.locator('#repeat').fill(String(mode.repeat));
  await host.locator('#maxSends').fill(String(mode.maxSends === undefined ? 30 : mode.maxSends));
  await host.locator('#messages').fill(mode.messages);
  if (mode.pace === 'legit') {
    await page.evaluate(() => {
      const el = document.querySelector('#discord-spammer-host #legitDelay');
      el.value = '1';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }
  const dry = host.locator('#dryRun');
  if (await dry.isChecked()) await dry.evaluate((el) => el.click());
  assert.equal(await dry.isChecked(), false, 'live send for this check');
  return { page, host, text, state, stateIsDone, posts, errors, context };
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });

  // 1) Rage endless past the old 2000-send safety cap.
  {
    const t = await openPage(browser, { pace: 'rage', repeat: 0, maxSends: 30, messages: 'same line again' });
    assert.match(await t.text('#modeHint'), /no limits/);
    await t.host.locator('[data-act="start"]').click();
    const started = Date.now();
    const deadline = started + 90000;
    while (t.posts.length < 2100 && Date.now() < deadline) await t.page.waitForTimeout(100);
    const elapsed = ((Date.now() - started) / 1000).toFixed(1);
    const stateMid = await t.state();
    const noticeMid = await t.text('#notice');
    const logMid = await t.text('#log');
    const stormText = await t.text('#storm');
    const stormShown = await t.host.locator('#storm').isVisible();
    await t.context.close();
    assert.ok(t.posts.length >= 2100, 'rage passes 2100 identical sends: ' + t.posts.length + ' in ' + elapsed + 's');
    assert.equal(stateMid, 'RUNNING', 'rage stays running past the old 2000 cap, got ' + stateMid);
    assert.ok(!/STOPPED/.test(stateMid), 'no STOPPED in rage');
    assert.ok(!/rate limit/i.test(noticeMid), 'no rate limit notice in rage: ' + noticeMid);
    assert.ok(!/skipped repeat/i.test(logMid), 'no skipped repeat in rage');
    assert.ok(!/Safety cap/.test(logMid), 'no safety cap stop in rage');
    assert.ok(stormShown, 'the storm line is visible during a rage run');
    assert.match(stormText, /^storm \d+\.\d msg\/s · peak \d+\/s · \d+ in 5s$/, 'storm line format: ' + stormText);
    assert.deepEqual(t.errors, [], 'no page errors (rage): ' + t.errors.join(' | '));
    console.log('rage past cap: ' + t.posts.length + ' identical sends in ' + elapsed + 's, state ' + stateMid + ', "' + stormText + '"');
  }

  // 2) Renders 1920/1440/390 during a rage storm.
  {
    const t = await openPage(browser, { pace: 'rage', repeat: 0, maxSends: 30, messages: 'gm chat\ngm again\ngm once more' });
    const shots = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(shots, { recursive: true });
    await t.host.locator('[data-act="start"]').click();
    const deadline = Date.now() + 20000;
    while (t.posts.length < 60 && Date.now() < deadline) await t.page.waitForTimeout(50);
    for (const [w, h] of [[1920, 1080], [1440, 900], [390, 844]]) {
      await t.page.setViewportSize({ width: w, height: h });
      await t.page.waitForTimeout(150);
      const over = await t.page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
      assert.equal(over, false, 'sideways scroll at ' + w);
      await t.host.screenshot({ path: path.join(shots, 'panel-round92-' + w + 'x' + h + '.png') });
    }
    const stormText = await t.text('#storm');
    await t.host.locator('[data-act="stop"]').click();
    await t.page.waitForTimeout(300);
    assert.match(stormText, /^storm \d+\.\d msg\/s · peak \d+\/s/, 'storm line on render: ' + stormText);
    assert.deepEqual(t.errors, [], 'no page errors (renders): ' + t.errors.join(' | '));
    await t.context.close();
  }

  // 3) Legit keeps the repeat guard.
  {
    const t = await openPage(browser, { pace: 'legit', repeat: 0, maxSends: 30, messages: 'same line again' });
    await t.host.locator('[data-act="start"]').click();
    await t.stateIsDone();
    const stateEnd = await t.state();
    const logEnd = await t.text('#log');
    assert.equal(stateEnd, 'STOPPED', 'legit stop after skipped repeats');
    assert.match(logEnd, /Skipped repeats inside 60 s/, 'legit stops on the repeat guard: ' + logEnd.slice(-300));
    assert.ok(t.posts.length <= 1, 'legit sends the identical line once: ' + t.posts.length);
    assert.deepEqual(t.errors, [], 'no page errors (legit): ' + t.errors.join(' | '));
    await t.context.close();
    console.log('legit repeat guard: ' + t.posts.length + ' sent, ' + stateEnd);
  }

  await browser.close();
  console.log('round92 check ok');
})().catch((e) => { console.error(e && e.stack ? e.stack : e); process.exit(1); });
