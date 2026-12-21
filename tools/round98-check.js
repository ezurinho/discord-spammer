'use strict';

// Round 98, real check in headless Chromium (preview.html, nothing leaves the
// machine): the composer template row exports the saved templates as
// discord-spammer-templates.json and imports a picked JSON file back (merge by
// name, junk dropped), the two buttons stay inside the panel at 1920, 1440 and
// 390 px with no sideways scroll, and renders go to docs/renders/panel-round98-*.
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
  const errors = [];
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (m) => {
      if (m.type() === 'error' && !/Failed to load resource|status of 404/.test(m.text())) errors.push(m.text());
    });
    await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 404, body: '{}' }));
    await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 404, body: 'nf' }));
    const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    const host = page.locator('#discord-spammer-host');
    const text = (selector) => host.locator(selector).innerText();

    // Seed two templates in the saved config.
    await page.evaluate(() => {
      const raw = JSON.parse(localStorage.getItem('ds.config.v1') || '{}');
      raw.templates = [
        { name: 'greet', lines: ['hello chat', 'hi {{name}}'] },
        { name: 'trade', lines: ['wts item'] },
      ];
      raw.template = 'greet';
      localStorage.setItem('ds.config.v1', JSON.stringify(raw));
    });
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    await host.locator('[data-act="exportTemplates"]').waitFor({ state: 'attached' });

    // 1) Export downloads the envelope.
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      host.locator('[data-act="exportTemplates"]').click(),
    ]);
    assert.equal(download.suggestedFilename(), 'discord-spammer-templates.json');
    const raw = fs.readFileSync(await download.path(), 'utf8');
    assert.ok(raw.endsWith('}\n'), 'pretty printed with a trailing newline');
    const data = JSON.parse(raw);
    assert.equal(data.version, 1);
    assert.deepEqual(data.templates, [
      { name: 'greet', lines: ['hello chat', 'hi {{name}}'] },
      { name: 'trade', lines: ['wts item'] },
    ]);
    await page.waitForFunction(() => (document.querySelector('#discord-spammer-host #notice')?.textContent || '').includes('Templates exported as discord-spammer-templates.json.'));
    assert.match(await text('#log'), /Templates exported as discord-spammer-templates\.json · 2 templates\./);

    // 2) Import a JSON file: greet is replaced, fresh is added, junk is dropped.
    const tmp = path.join(os.tmpdir(), 'ezur-tests', 'round98-templates.json');
    fs.mkdirSync(path.dirname(tmp), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify({
      version: 1,
      templates: [
        { name: 'greet', lines: ['hello again'] },
        { name: 'fresh', lines: ['brand new line'] },
        { name: 'bad', lines: ['   '] },
        'junk',
      ],
    }));
    await host.locator('#templateImportFile').setInputFiles(tmp);
    await page.waitForFunction(() => (document.querySelector('#discord-spammer-host #notice')?.textContent || '').includes('2 templates imported from round98-templates.json.'));
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ds.config.v1') || '{}').templates);
    assert.deepEqual(saved, [
      { name: 'trade', lines: ['wts item'] },
      { name: 'greet', lines: ['hello again'] },
      { name: 'fresh', lines: ['brand new line'] },
    ]);
    const options = await page.evaluate(() => Array.from(document.querySelectorAll('#discord-spammer-host #templatePick option')).map((o) => o.textContent));
    assert.ok(options.some((o) => o.startsWith('fresh \u00b7 1')), 'picker lists the imported template: ' + options.join(' | '));
    await host.locator('#templatePick').selectOption('fresh');
    assert.equal(await host.locator('#messages').inputValue(), 'brand new line');
    // The box is untouched by the import itself (only picking a template fills it).
    assert.match(await text('#templateLine'), /template fresh \u00b7 1 line/);

    // 3) A file with no valid template: notice, nothing changes.
    fs.writeFileSync(tmp, JSON.stringify({ version: 1, templates: [{ name: 'x', lines: [] }] }));
    await host.locator('#templateImportFile').setInputFiles(tmp);
    await page.waitForFunction(() => (document.querySelector('#discord-spammer-host #notice')?.textContent || '').includes('No templates found in round98-templates.json.'));
    assert.equal((await page.evaluate(() => JSON.parse(localStorage.getItem('ds.config.v1') || '{}').templates)).length, 3);

    // 4) Fits at every width with no sideways scroll; renders saved.
    const shots = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(shots, { recursive: true });
    for (const [w, h] of [[1920, 1080], [1440, 900], [390, 844]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(150);
      const over = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
      assert.equal(over, false, 'sideways scroll at ' + w);
      const fit = await page.evaluate(() => {
        const row = document.querySelector('#discord-spammer-host .tpl-io').getBoundingClientRect();
        const shell = document.querySelector('#discord-spammer-host .shell').getBoundingClientRect();
        return { rowLeft: Math.round(row.left), rowRight: Math.round(row.right), shellLeft: Math.round(shell.left), shellRight: Math.round(shell.right), width: Math.round(row.width) };
      });
      assert.ok(fit.rowLeft >= fit.shellLeft - 1 && fit.rowRight <= fit.shellRight + 1, 'template io inside the panel at ' + w + ': ' + JSON.stringify(fit));
      assert.ok(fit.width > 100, 'template io has width at ' + w);
      await host.screenshot({ path: path.join(shots, 'panel-round98-' + w + 'x' + h + '.png') });
    }
    // 5) Empty list: notice, not an empty file.
    await page.evaluate(() => {
      const raw = JSON.parse(localStorage.getItem('ds.config.v1') || '{}');
      raw.templates = [];
      raw.template = '';
      localStorage.setItem('ds.config.v1', JSON.stringify(raw));
    });
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    await host.locator('[data-act="exportTemplates"]').dispatchEvent('click');
    await page.waitForFunction(() => /No templates to export yet/.test(document.querySelector('#discord-spammer-host #notice')?.textContent || ''));
    assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
    console.log('round98 templates json: export 2, import 3, junk dropped, fits 1920/1440/390');
    await context.close();
  } finally {
    await browser.close();
  }
  console.log('round98 check ok');
})().catch((e) => { console.error(e && e.stack ? e.stack : e); process.exit(1); });
