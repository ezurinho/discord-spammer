'use strict';

// Round 65 end to end in headless Chromium on the preview page:
// 1) Queue row remove (× button) deletes that line, repaints the board and
//    keeps focus on the next remove button.
// 2) Export queue downloads the txt file; import queue reads .txt and .csv
//    (quoted commas, doubled quotes, line breaks inside a CSV cell, BOM, CRLF).
// 3) Scheduled start: start at a future HH:MM enters SCHEDULED with a live
//    countdown and a Cancel start button; moving the fake clock starts the
//    dry run; Cancel start ends it before anything is sent.
// 4) Skip repeats for 60 s: a live run of alpha, alpha sends only one POST,
//    the second row reads skipped repeat; turning the switch off sends both.
// The route answers 200, so no real request leaves the machine.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--no-sandbox'],
  });
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  const posts = [];
  await page.route('https://discord.com/api/v9/channels/**', (route) => {
    if (route.request().method() === 'POST') {
      posts.push(route.request().postData());
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: 'm' + posts.length }),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ id: '123456789012345678', name: 'general', type: 0, guild_id: '1' }),
    });
  });
  const preview = pathToFileURL(path.join(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(preview, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');
  const host = page.locator('#discord-spammer-host');
  const waitState = (want, timeout) => page.waitForFunction((states) => {
    const el = document.querySelector('#discord-spammer-host #state');
    return el && states.includes(el.textContent);
  }, want, { timeout: timeout || 15000 });
  const activeId = () => page.evaluate(() => {
    const el = document.activeElement;
    return el ? (el.getAttribute('data-remove') != null ? 'remove:' + el.getAttribute('data-remove') : el.id || el.tagName.toLowerCase()) : '';
  });

  // 1) Queue row remove.
  await host.locator('#messages').fill('alpha\nbravo\ncharlie');
  assert.equal(await host.locator('#queueBoard > li').count(), 3);
  await host.locator('#queueBoard > li .queue-del').nth(1).scrollIntoViewIfNeeded();
  await host.locator('#queueBoard > li .queue-del').nth(1).click();
  assert.equal(await host.locator('#messages').inputValue(), 'alpha\ncharlie', 'row 2 removed from the composer');
  assert.equal(await host.locator('#queueBoard > li').count(), 2);
  assert.match(await host.locator('#queueMeta').innerText(), /2 lines/);
  assert.equal(await host.locator('#nextUpText').innerText(), 'alpha');
  assert.equal(await host.locator('#notice').innerText(), 'Line 2 removed.');
  assert.equal(await activeId(), 'remove:1', 'focus moves to the next remove button');
  await host.locator('#queueBoard > li .queue-del').nth(0).scrollIntoViewIfNeeded();
  await host.locator('#queueBoard > li .queue-del').nth(0).focus();
  await page.keyboard.press('Enter');
  assert.equal(await host.locator('#messages').inputValue(), 'charlie', 'Enter on the × removes the row');
  assert.equal(await host.locator('#queueBoard > li').count(), 1);
  assert.equal(await activeId(), 'remove:0', 'focus stays on the remaining remove button');
  await page.keyboard.press('Enter');
  assert.equal(await host.locator('#messages').inputValue(), '', 'removing the last row empties the composer');
  assert.equal(await host.locator('#queueBoard > li').count(), 0);
  assert.equal(await activeId(), 'messages', 'focus returns to the textarea when the queue is empty');

  // Multi-line fenced block stays whole when a neighbour row goes.
  await host.locator('#messages').fill('one\n```\nblock a\nblock b\n```\ntwo');
  assert.equal(await host.locator('#queueBoard > li').count(), 3);
  await host.locator('#queueBoard > li .queue-del').nth(1).scrollIntoViewIfNeeded();
  await host.locator('#queueBoard > li .queue-del').nth(1).click();
  assert.equal(await host.locator('#messages').inputValue(), 'one\ntwo');
  assert.equal(await host.locator('#queueBoard > li').count(), 2);

  // 2) Export queue downloads the txt file.
  await host.locator('#messages').fill('alpha\nhello, "world"\ntwo\nlines');
  // The third and fourth raw lines are separate rows; rebuild one two-line row through CSV import later.
  await host.locator('#messages').fill('alpha\nbravo');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    host.locator('[data-act="exportQueue"]').scrollIntoViewIfNeeded().then(() => host.locator('[data-act="exportQueue"]').click()),
  ]);
  const exported = fs.readFileSync(await download.path(), 'utf8');
  assert.equal(exported, 'alpha\nbravo\n');
  assert.equal(download.suggestedFilename(), 'discord-spammer-queue.txt');

  // Import CSV with header, quoted comma, doubled quotes and a two-line cell.
  const csvFile = path.join(os.tmpdir(), 'discord-spammer-round65.csv');
  fs.writeFileSync(csvFile, '\uFEFFmessage,extra\r\n"hello, world",1\r\n"say ""hi""",2\r\n"two\nlines",3\r\n', 'utf8');
  await host.locator('#queueFile').setInputFiles(csvFile);
  await page.waitForFunction(() => document.querySelector('#discord-spammer-host #queueBoard').children.length === 3);
  assert.equal(await host.locator('#messages').inputValue(), 'hello, world\nsay "hi"\n```\ntwo\nlines\n```');
  assert.equal(await host.locator('#queueBoard > li').count(), 3);
  assert.match(await host.locator('#queueBoard > li').nth(2).innerText(), /two \/ lines/);
  assert.match(await host.locator('#notice').innerText(), /Imported 3 lines from discord-spammer-round65\.csv\./);
  fs.rmSync(csvFile, { force: true });

  // Import txt with BOM and CRLF.
  const txtFile = path.join(os.tmpdir(), 'discord-spammer-round65.txt');
  fs.writeFileSync(txtFile, '\uFEFFone\r\ntwo\r\nthree\r\n', 'utf8');
  await host.locator('#queueFile').setInputFiles(txtFile);
  await page.waitForFunction(() => document.querySelector('#discord-spammer-host #queueBoard').children.length === 3
    && document.querySelector('#discord-spammer-host #messages').value.startsWith('one'));
  assert.equal(await host.locator('#messages').inputValue(), 'one\ntwo\nthree');
  assert.match(await host.locator('#notice').innerText(), /Imported 3 lines from discord-spammer-round65\.txt\./);
  fs.rmSync(txtFile, { force: true });

  // Bad file: clear error, composer untouched.
  const badFile = path.join(os.tmpdir(), 'discord-spammer-round65.json');
  fs.writeFileSync(badFile, '[]', 'utf8');
  await host.locator('#queueFile').setInputFiles(badFile);
  await page.waitForFunction(() => /Queue import failed/.test(document.querySelector('#discord-spammer-host #notice').textContent));
  assert.match(await host.locator('#notice').innerText(), /Queue import failed: Use a \.txt or \.csv queue file\./);
  assert.equal(await host.locator('#messages').inputValue(), 'one\ntwo\nthree');
  fs.rmSync(badFile, { force: true });

  // 3) Scheduled start with a fake clock in the page.
  const base = await page.evaluate(() => new Date(2026, 11, 15, 10, 0, 0).getTime());
  await page.evaluate((time) => { window.__fake = { t: time }; window.__dsNow = () => window.__fake.t; }, base);
  await host.locator('#apiChannel').fill('123456789012345678');
  await host.locator('#apiToken').fill('test-token.payload.signature');
  await host.locator('[data-pace="rage"]').click();
  await host.locator('#repeat').fill('1');
  await host.locator('#maxSends').fill('2');
  await host.locator('#messages').fill('sched one\nsched two');
  const dry = host.locator('#dryRun');
  if (!(await dry.isChecked())) await dry.evaluate((el) => el.click());
  assert.equal(await dry.isChecked(), true, 'dry run on for the schedule check');
  await host.locator('#tab-timing').click();
  await host.locator('#startAt').fill('10:01');
  await host.locator('[data-act="start"]').click();
  await waitState(['SCHEDULED']);
  assert.equal(await host.locator('[data-act="stop"]').innerText(), 'Cancel start');
  assert.equal(await host.locator('[data-act="start"]').isDisabled(), true, 'start disabled while scheduled');
  assert.equal(await host.locator('[data-act="pause"]').isDisabled(), true, 'pause disabled while scheduled');
  assert.equal(await host.locator('[data-act="stop"]').isDisabled(), false, 'cancel start enabled');
  assert.equal(await host.locator('#next').innerText(), '01:00');
  assert.equal(await host.locator('#eta').innerText(), 'starts in 01:00');
  assert.equal(posts.length, 0, 'nothing sent while scheduled');
  assert.ok((await host.locator('#log').innerText()).includes('Start scheduled for 10:01'));
  // Move the fake clock one minute and one second: the worker tick starts the run.
  await page.evaluate((time) => { window.__fake.t = time + 61000; }, base);
  await waitState(['DONE']);
  assert.equal(await host.locator('#sent').innerText(), '2', 'dry run sent both lines after the scheduled time');
  assert.equal(posts.length, 0, 'dry run makes no POST');
  assert.ok((await host.locator('#queueBoard > li').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-line-state')))).every((s) => s === 'dry'));
  assert.equal(await host.locator('#eta').innerText(), 'run complete');
  // A time already passed rolls to tomorrow, so the panel schedules again.
  await host.locator('#startAt').fill('10:01');
  await host.locator('[data-act="start"]').click();
  await waitState(['SCHEDULED']);
  assert.equal(await host.locator('#next').innerText(), '23h 59m');
  // Cancel start.
  await host.locator('[data-act="stop"]').click();
  await waitState(['STOPPED']);
  assert.equal(await host.locator('[data-act="stop"]').innerText(), 'Stop');
  assert.ok((await host.locator('#log').innerText()).includes('Start cancelled.'));
  assert.equal(await host.locator('#sent').innerText(), '0');
  // Clear the schedule field, then go back to the composer.
  await host.locator('#startAt').fill('');
  assert.equal(await host.locator('#startAt').inputValue(), '');
  await host.locator('#tab-compose').click();

  // 4) Skip repeats for 60 s on a live run.
  await host.locator('#messages').fill('alpha\nalpha');
  await host.locator('#maxSends').fill('2');
  await host.locator('#repeat').fill('1');
  assert.equal(await host.locator('#skipRepeats').isChecked(), true, 'skip repeats is on by default');
  if (await dry.isChecked()) await dry.evaluate((el) => el.click());
  assert.equal(await dry.isChecked(), false, 'live send for the repeat check');
  await host.locator('[data-act="start"]').click();
  await waitState(['DONE']);
  assert.equal(posts.length, 1, 'the second identical line is skipped inside 60 s');
  assert.equal(await host.locator('#sent').innerText(), '1');
  const rowStates = await host.locator('#queueBoard > li').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-line-state')));
  assert.deepEqual(rowStates, ['sent', 'skipped repeat']);
  assert.equal(await host.locator('#queueBoard > li .queue-state').nth(1).innerText(), 'skipped repeat');
  await host.locator('#tab-log').click();
  assert.ok((await host.locator('#log').innerText()).includes('skipped repeat · alpha'), 'the log names the skipped repeat');

  // Turning the switch off restores the old behaviour: both lines go out.
  await host.locator('#tab-timing').click();
  await host.locator('#skipRepeats').evaluate((el) => el.click());
  assert.equal(await host.locator('#skipRepeats').isChecked(), false);
  await host.locator('#tab-compose').click();
  await host.locator('[data-act="start"]').click();
  await waitState(['DONE']);
  assert.equal(posts.length, 3, 'with the switch off the repeated line sends again');
  assert.equal(await host.locator('#sent').innerText(), '2');

  // Dry run never records a repeat: two dry runs of the same line both reach the log.
  if (!(await dry.isChecked())) await dry.evaluate((el) => el.click());
  await host.locator('#repeat').fill('1');
  await host.locator('#maxSends').fill('2');
  await host.locator('#messages').fill('dryline');
  await host.locator('[data-act="start"]').click();
  await waitState(['DONE']);
  const dryRow = await host.locator('#queueBoard > li .queue-state').first().innerText();
  assert.equal(dryRow, 'dry', 'dry run line is dry, not skipped repeat');
  assert.equal(posts.length, 3, 'dry run made no POST');

  // Token never shows on the page.
  const body = await page.evaluate(() => document.body.innerText);
  assert.equal(body.includes('test-token.payload.signature'), false, 'the page shows no token');
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  await browser.close();
  console.log('round65: row remove, queue import/export, scheduled start and skip repeats pass');
})().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
