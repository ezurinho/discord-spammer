'use strict';

// Round 86 end to end in headless Chromium on the preview page:
// 1) Message templates: save the queue under a name, edit by hand, pick the
//    template again, delete it and keep the lines.
// 2) Scheduled start line shows with a start time and hides without one.
// 3) Update bar comes from the release API (tag, asset URL, short note).
// 4) Simple / Advanced toggle still works.
// 5) Layout at 1920x1080, 1440x900 and 390x844 with renders in docs/renders.

const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const ASSET = 'https://github.com/ezurinho/discord-spammer/releases/download/v9.9.9/discord-spammer.user.js';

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
    headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify({
      tag_name: 'v9.9.9',
      html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/v9.9.9',
      body: '- **Bigger picker test** note\n\nMore details here',
      assets: [
        { name: 'discord-spammer.user.js', browser_download_url: ASSET, digest: 'sha256:abc' },
        { name: 'SHA256SUMS.txt', browser_download_url: 'https://example.test/sums' },
      ],
    }),
  }));
  await page.route('https://raw.githubusercontent.com/**', (route) => route.fulfill({ status: 404, body: 'not found' }));

  const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host .shell');
  const host = page.locator('#discord-spammer-host');

  // 1) Templates.
  const before = await page.evaluate(() => {
    const q = (s) => document.querySelector('#discord-spammer-host ' + s);
    return {
      line: q('#templateLine').textContent,
      options: [...q('#templatePick').options].map((o) => o.textContent),
      value: q('#templatePick').value,
      messages: q('#messages').value.split('\n').length,
    };
  });
  assert.equal(before.line, 'template none \u00b7 free text');
  assert.deepEqual(before.options, ['no template']);
  assert.equal(before.value, '');
  assert.equal(before.messages, 3, 'three demo lines');

  await page.evaluate(() => { window.prompt = () => 'greet'; });
  await host.locator('[data-act="saveTemplate"]').click();
  await page.waitForTimeout(200);
  const saved = await page.evaluate(() => {
    const q = (s) => document.querySelector('#discord-spammer-host ' + s);
    return {
      line: q('#templateLine').textContent,
      options: [...q('#templatePick').options].map((o) => o.textContent),
      value: q('#templatePick').value,
    };
  });
  assert.equal(saved.line, 'template greet \u00b7 3 lines \u00b7 fills the queue');
  assert.deepEqual(saved.options, ['no template (1 saved)', 'greet \u00b7 3']);
  assert.equal(saved.value, 'greet');

  // Edit by hand: the template is left behind, the typed line stays.
  await host.locator('#messages').fill('only one line');
  await page.waitForTimeout(200);
  const edited = await page.evaluate(() => {
    const q = (s) => document.querySelector('#discord-spammer-host ' + s);
    return { line: q('#templateLine').textContent, value: q('#templatePick').value, messages: q('#messages').value };
  });
  assert.equal(edited.line, 'template none \u00b7 1 saved');
  assert.equal(edited.value, '');
  assert.equal(edited.messages, 'only one line');

  // Pick the template again: its lines fill the box.
  await host.locator('#templatePick').selectOption('greet');
  await page.waitForTimeout(200);
  const picked = await page.evaluate(() => {
    const q = (s) => document.querySelector('#discord-spammer-host ' + s);
    return {
      line: q('#templateLine').textContent,
      value: q('#templatePick').value,
      messages: q('#messages').value.split('\n'),
      queue: q('#queueCount').textContent,
    };
  });
  assert.equal(picked.line, 'template greet \u00b7 3 lines \u00b7 fills the queue');
  assert.equal(picked.value, 'greet');
  assert.equal(picked.messages.length, 3);
  assert.match(picked.queue, /3 in queue/);

  // Delete: the template is gone, the lines stay in the box.
  await host.locator('[data-act="deleteTemplate"]').click();
  await page.waitForTimeout(200);
  const removed = await page.evaluate(() => {
    const q = (s) => document.querySelector('#discord-spammer-host ' + s);
    return {
      line: q('#templateLine').textContent,
      options: [...q('#templatePick').options].map((o) => o.textContent),
      messages: q('#messages').value.split('\n').length,
    };
  });
  assert.equal(removed.line, 'template none \u00b7 free text');
  assert.deepEqual(removed.options, ['no template']);
  assert.equal(removed.messages, 3, 'the lines stay after delete');

  // 2) Scheduled start line.
  const startHiddenAtFirst = await page.evaluate(() => document.querySelector('#discord-spammer-host #startLine').hidden);
  assert.equal(startHiddenAtFirst, true, 'no start time, no line');
  const startText = await page.evaluate(() => {
    const el = document.querySelector('#discord-spammer-host #startAt');
    const d = new Date(Date.now() + 2 * 3600 * 1000 + 5 * 60 * 1000);
    el.value = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return el.value;
  });
  await page.waitForTimeout(260);
  const startLine = await page.evaluate(() => {
    const el = document.querySelector('#discord-spammer-host #startLine');
    return { hidden: el.hidden, text: el.textContent };
  });
  assert.equal(startLine.hidden, false, 'the start line shows with a start time');
  assert.ok(startLine.text.indexOf('starts at ' + startText + ' (in 2h 0') === 0, 'start line names the time: ' + startLine.text);
  assert.match(startLine.text, /^starts at \d\d:\d\d \(in 2h \d\dm\)$/, 'start line text: ' + startLine.text);
  await page.evaluate(() => {
    const el = document.querySelector('#discord-spammer-host #startAt');
    el.value = '';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForTimeout(200);
  const startGone = await page.evaluate(() => document.querySelector('#discord-spammer-host #startLine').hidden);
  assert.equal(startGone, true, 'clearing the start time hides the line');

  // 2b) Queue reading load line.
  const readLine = await page.evaluate(() => {
    const el = document.querySelector('#discord-spammer-host #queueRead');
    return { hidden: el.hidden, text: el.textContent, title: el.title };
  });
  assert.equal(readLine.hidden, false, 'the reading load line shows with a queue');
  assert.match(readLine.text, /^read ~[0-9]+.[0-9]s · [0-9]+(.[0-9]+)? words avg · longest [0-9]+ chars$/, 'read line: ' + readLine.text);
  assert.match(readLine.title, /^a reader needs about /, 'read line title: ' + readLine.title);

  // 3) Update bar from the release API.
  await page.evaluate(() => document.querySelector('#discord-spammer-host [data-act="checkUpdate"]').click());
  await page.waitForFunction(() => {
    const bar = document.querySelector('#discord-spammer-host #updateBar');
    return bar && !bar.hidden;
  }, null, { timeout: 4000 });
  const upd = await page.evaluate(() => {
    const q = (s) => document.querySelector('#discord-spammer-host ' + s);
    return {
      version: q('#updateVersion').textContent,
      href: q('#updateLink').href,
      note: q('#updateNote').textContent,
    };
  });
  assert.equal(upd.version, 'v9.9.9');
  assert.equal(upd.href, ASSET, 'the download link is the release asset URL from the API');
  assert.equal(upd.note, 'Bigger picker test note');

  // 4) Simple / Advanced toggle still works.
  const modeBefore = await page.evaluate(() => document.querySelector('#discord-spammer-host .shell').dataset.uiMode);
  await host.locator('#uiModeToggle').click();
  await page.waitForTimeout(260);
  const modeAfter = await page.evaluate(() => document.querySelector('#discord-spammer-host .shell').dataset.uiMode);
  assert.equal(modeBefore, 'simple', 'fresh install starts simple');
  assert.equal(modeAfter, 'advanced', 'the header toggle flips to advanced');
  await host.locator('#uiModeToggle').click();
  await page.waitForTimeout(260);

  // 5) Layout at three sizes with renders.
  const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
  fs.mkdirSync(outDir, { recursive: true });
  for (const size of [
    { width: 1920, height: 1080, file: 'panel-round89-1920x1080.png' },
    { width: 1440, height: 900, file: 'panel-round89-1440x900.png' },
    { width: 390, height: 844, file: 'panel-round89-390x844.png' },
  ]) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #templatePick');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    const box = await page.evaluate(() => {
      const shell = document.querySelector('#discord-spammer-host .shell');
      const r = shell.getBoundingClientRect();
      const line = document.querySelector('#discord-spammer-host #templateLine').getBoundingClientRect();
      const row = document.querySelector('#discord-spammer-host .tpl-tools').getBoundingClientRect();
      return {
        left: Math.round(r.left), right: Math.round(r.right),
        scroll: shell.scrollWidth, client: shell.clientWidth,
        lineIn: line.left >= r.left - 0.5 && line.right <= r.right + 0.5 && line.width > 0 && line.height > 0,
        rowIn: row.left >= r.left - 0.5 && row.right <= r.right + 0.5 && row.width > 0 && row.height > 0,
      };
    });
    assert.ok(box.left >= 0 && box.right <= size.width, `panel fits ${size.width}: ${JSON.stringify(box)}`);
    assert.ok(box.scroll <= box.client + 1, `no sideways scroll at ${size.width}: ${box.scroll} > ${box.client}`);
    assert.ok(box.lineIn, `template line fits the panel at ${size.width}: ${JSON.stringify(box)}`);
    assert.ok(box.rowIn, `template tools row fits the panel at ${size.width}: ${JSON.stringify(box)}`);
    await page.screenshot({ path: path.join(outDir, size.file) });
  }
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  await browser.close();
  console.log('round89: templates, start line, update bar from the API, layout pass');
})().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
