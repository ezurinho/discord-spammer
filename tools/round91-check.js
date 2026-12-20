'use strict';

// Round 91, real send-loop test in headless Chromium with a mocked Discord
// API (route interception, nothing leaves the machine):
// 1) Rage, repeat 0 (endless), one identical line: at least 40 POSTs leave
//    back to back, the run never shows STOPPED, never pauses on a rate limit
//    and never logs "skipped repeat".
// 2) Rage with a burst of 429s: retries at once, no "rate limit" notice, and
//    after the streak it moves to the next line and keeps going.
// 3) Legit still honours the repeat guard: identical lines get skipped and
//    the run stops with "Skipped repeats".
// 4) The API route only ever sees POST /channels/<id>/messages with the
//    queued text.
const path = require('node:path');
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
  let streakLeft = mode.streak || 0;
  await page.route('https://discord.com/api/v9/channels/**', (route) => {
    const req = route.request();
    if (req.method() === 'POST') {
      posts.push(JSON.parse(req.postData() || '{}').content);
      if (streakLeft > 0) {
        streakLeft -= 1;
        return route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ message: 'You are being rate limited.', retry_after: 0.05, global: false }) });
      }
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
    // The delay field lives in Advanced; set it the way the form does.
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

  // 1) Rage endless, identical line.
  {
    const t = await openPage(browser, { pace: 'rage', repeat: 0, maxSends: 30, messages: 'same line again' });
    assert.match(await t.text('#modeHint'), /no limits/);
    assert.match(await t.text('#maxHint'), /no cap/);
    await t.host.locator('[data-act="start"]').click();
    const deadline = Date.now() + 15000;
    while (t.posts.length < 40 && Date.now() < deadline) await t.page.waitForTimeout(50);
    const stateMid = await t.state();
    const noticeMid = await t.text('#notice');
    const logMid = await t.text('#log');
    await t.host.locator('[data-act="stop"]').click();
    await t.page.waitForTimeout(400);
    const tallyNote = await t.text('#receiptNote');
    const tallyLog = await t.text('#log');
    assert.ok(t.posts.length >= 40, 'rage sends at least 40 identical messages: ' + t.posts.length);
    assert.match(tallyNote, /by channel: (channel 123456789012345678|#general) [0-9]+/, 'the receipt names sends per channel: ' + tallyNote);
    assert.ok(/Stopped|stopped/i.test(await t.text('#receiptHead') + ' ' + tallyLog), 'the stopped run leaves a receipt');
    assert.equal(stateMid, 'RUNNING', 'rage stays running past 40 sends, got ' + stateMid);
    assert.ok(!/STOPPED/.test(stateMid), 'no STOPPED in rage');
    assert.ok(!/rate limit/i.test(noticeMid), 'no rate limit notice in rage: ' + noticeMid);
    assert.ok(!/skipped repeat/i.test(logMid), 'no skipped repeat in rage');
    assert.ok(t.posts.every((c) => c === 'same line again'), 'the queued text is what the API receives');
    assert.deepEqual(t.errors, [], 'no page errors (rage): ' + t.errors.join(' | '));
    await t.context.close();
    console.log('rage endless: ' + t.posts.length + ' sent, state at stop ' + stateMid);
  }

  // 2) Rage with a 429 streak: retries at once, then moves on and keeps sending.
  {
    const t = await openPage(browser, { pace: 'rage', repeat: 0, maxSends: 30, messages: 'first line\nsecond line', streak: 22 });
    await t.host.locator('[data-act="start"]').click();
    const deadline = Date.now() + 15000;
    while (t.posts.length < 27 && Date.now() < deadline) await t.page.waitForTimeout(50);
    const stateMid = await t.state();
    const noticeMid = await t.text('#notice');
    const logNow = await t.text('#log');
    await t.host.locator('[data-act="stop"]').click();
    await t.page.waitForTimeout(300);
    assert.equal(stateMid, 'RUNNING', 'rage keeps running after a 429 streak: ' + stateMid);
    assert.ok(t.posts.length >= 26, 'rage keeps sending after 429s: ' + t.posts.length);
    assert.ok(/429 · rage retries at once/.test(logNow), 'rage logs instant retries: ' + logNow.slice(-400));
    assert.ok(!/rate limit\. waiting/i.test(noticeMid), 'no rate limit wait notice in rage: ' + noticeMid);
    assert.ok(t.posts.includes('second line'), 'after the streak the next line goes out');
    assert.deepEqual(t.errors, [], 'no page errors (429): ' + t.errors.join(' | '));
    await t.context.close();
    console.log('rage 429 streak: ' + t.posts.length + ' posts, next line sent');
  }

  // 3) Legit keeps the repeat guard and still stops.
  {
    const t = await openPage(browser, { pace: 'legit', repeat: 0, maxSends: 30, messages: 'same line again' });
    await t.host.locator('[data-act="start"]').click();
    await t.stateIsDone();
    const stateEnd = await t.state();
    const noticeEnd = await t.text('#notice');
    const logEnd = await t.text('#log');
    assert.equal(stateEnd, 'STOPPED', 'legit stop after skipped repeats');
    assert.match(logEnd, /skipped repeat/, 'legit logs the skipped repeat: ' + logEnd.slice(-300) + ' | notice ' + noticeEnd);
    assert.match(logEnd, /Skipped repeats inside 60 s/, 'legit stops on the repeat guard: ' + logEnd.slice(-300));
    assert.ok(t.posts.length <= 1, 'legit sends the identical line once: ' + t.posts.length);
    assert.deepEqual(t.errors, [], 'no page errors (legit): ' + t.errors.join(' | '));
    await t.context.close();
    console.log('legit repeat guard: ' + t.posts.length + ' sent, ' + stateEnd);
  }

  // 4) Renders at 1920/1440/390 with rage picked.
  {
    const fs = require('node:fs');
    const t = await openPage(browser, { pace: 'rage', repeat: 0, maxSends: 30, messages: 'gm chat\ngm again\ngm once more' });
    const shots = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(shots, { recursive: true });
    for (const [w, h] of [[1920, 1080], [1440, 900], [390, 844]]) {
      await t.page.setViewportSize({ width: w, height: h });
      await t.page.waitForTimeout(200);
      const over = await t.page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
      assert.equal(over, false, 'sideways scroll at ' + w);
      await t.host.screenshot({ path: path.join(shots, 'panel-round91-' + w + 'x' + h + '.png') });
    }
    assert.match(await t.text('#modeHint'), /no limits/);
    const headText = await t.page.evaluate(() => {
      const node = document.querySelector('#discord-spammer-host');
      const root = node.shadowRoot || node;
      const sub = root.querySelector('.sub') || node.querySelector('header') || node;
      return sub.textContent || '';
    });
    assert.match(headText, /v?1\.38\.0/, 'the panel header names 1.38.0: ' + headText.slice(0, 80));
    assert.deepEqual(t.errors, [], 'no page errors (renders): ' + t.errors.join(' | '));
    await t.context.close();
  }

  await browser.close();
  console.log('round91 check ok');
})().catch((e) => { console.error(e && e.stack ? e.stack : e); process.exit(1); });
