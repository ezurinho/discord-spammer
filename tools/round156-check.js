'use strict';

// Round 156, real check in headless Chromium (preview.html):
// A) The CHECK tab shows the REPO AGENT strip with one line and the new
//    recent window, trend, context confidence, win streak and best win streak in DS_AGENT.status().
// B) run agent runs a browser cycle, updates the line and the notice, and
//    keeps the shared memory schema in localStorage.
// C) Inconsistent browser memory is repaired on the next cycle.
// D) A broken memory file is repaired on the next cycle.
// E) The paper (light) theme keeps the strip readable with its green pill.
// F) Renders at 1440, 1920 and 390 px.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const LINE_RE = /^agent: .+ · hit rate \d+% \(\d+\/\d+\) · \d+ blocked$/;

async function openPage(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !/status of (400|401|403|404|409|429|503)|Failed to load resource/.test(message.text())) errors.push(message.text());
  });
  await page.route('https://discord.com/api/**', (route) => {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'Access-Control-Expose-Headers': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    return route.fulfill({ status: 404, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'Not Found', code: 0 }) });
  });
  await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 404, body: '{}' }));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 404, body: 'nf' }));
  const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host .shell');
  return { page, errors, context };
}

async function waitLine(page, want, timeout = 8000) {
  try {
    await page.waitForFunction((value) => {
      const el = document.querySelector('#discord-spammer-host #agentLine');
      return el && el.textContent === value;
    }, want, { timeout });
  } catch (error) {
    const current = await page.locator('#discord-spammer-host #agentLine').innerText().catch(() => '');
    throw new Error('agent line not found: ' + want + ' · current: ' + current);
  }
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--no-sandbox'],
  });
  try {
    const { page, errors } = await openPage(browser);
    const host = page.locator('#discord-spammer-host');

    // A) The CHECK tab shows the agent strip with one line and rich status.
    await host.locator('[data-tab="check"]').click();
    await waitLine(page, 'agent: Save the latest observation snapshot · hit rate 100% (1/1) · 0 blocked');
    assert.equal(await host.locator('#agentStrip').isVisible(), true, 'the agent strip is visible');
    assert.equal(await host.locator('#agentRun').innerText(), 'run agent');
    const firstLine = await host.locator('#agentLine').innerText();
    assert.match(firstLine, LINE_RE);
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('ds.agent.v1') || 'null'));
    assert.equal(stored.version, 1);
    assert.equal(stored.history.length, 1);
    assert.equal(stored.history[0].kind, 'save_observation');
    assert.equal(stored.history[0].ok, true);
    assert.equal(stored.stats.save_observation.wins, 1);
    assert.ok(await page.evaluate(() => Boolean(localStorage.getItem('ds.agent.obs.v1'))), 'the observation snapshot is saved');
    const status = await page.evaluate(() => {
      const api = globalThis.DS_AGENT;
      return api ? api.status() : null;
    });
    assert.ok(status && status.per_kind && status.per_kind.save_observation, 'DS_AGENT.status() is available');
    assert.equal(status.per_kind.save_observation.confidence_label, 'low');
    assert.equal(status.per_kind.save_observation.confidence, 0.2);
    assert.equal(status.per_kind.save_observation.trend, 'flat');
    assert.equal(typeof status.per_kind.save_observation.weighted_rate, 'number');
    assert.equal(typeof status.per_kind.save_observation.fast_rate, 'number');
    assert.ok(status.per_kind.save_observation.fast_rate > 0.7);
    assert.equal(typeof status.per_kind.save_observation.contexts.observation.fast_rate, 'number');
    assert.equal(status.fast_recency_alpha, 0.6);
    assert.equal(status.fast_recent_window, 5);
    assert.equal(status.single_try_after_tries, 8);
    assert.equal(status.per_kind.save_observation.streak, 0);
    assert.equal(status.per_kind.save_observation.contexts.observation.wins, 1);
    assert.equal(status.per_kind.save_observation.contexts.observation.tries, 1);
    assert.equal(status.per_kind.save_observation.contexts.observation.confidence_label, 'low');
    assert.equal(status.per_kind.save_observation.contexts.observation.trend, 'flat');
    assert.equal(status.per_kind.save_observation.recent.tries, 1);
    assert.equal(status.per_kind.save_observation.recent.wins, 1);
    assert.equal(status.per_kind.save_observation.contexts.observation.recent.tries, 1);
    assert.equal(status.per_kind.save_observation.contexts.observation.recent.trend, 'flat');
    assert.equal(status.per_kind.save_observation.win_streak, 1);
    assert.equal(status.per_kind.save_observation.contexts.observation.win_streak, 1);
    assert.equal(status.per_kind.save_observation.best_win_streak, 1);
    assert.equal(status.per_kind.save_observation.contexts.observation.best_win_streak, 1);
    assert.equal(status.recent.window, 10);
    assert.equal(status.recent.tries, 1);
    assert.equal(status.recent.trend, 'flat');
    assert.equal(status.cooldown_ms, 24 * 60 * 60 * 1000);
    assert.equal(status.max_cooldown_ms, 7 * 24 * 60 * 60 * 1000);
    assert.equal(status.recency_half_life_ms, 7 * 24 * 60 * 60 * 1000);
    assert.equal(status.streak_penalty, 0.2);
    assert.equal(status.explore_after_tries, 5);
    console.log('A) agent strip line and recent window status ok');

    // B) Press run agent: the line and the notice update and the tries go up.
    await host.locator('[data-act="agent"]').click();
    await waitLine(page, 'agent: Save the latest observation snapshot · hit rate 100% (2/2) · 0 blocked');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #notice');
      return el && !el.hidden && el.textContent === 'agent: Save the latest observation snapshot · hit rate 100% (2/2) · 0 blocked';
    }, null, { timeout: 5000 });
    const secondLine = await host.locator('#agentLine').innerText();
    assert.match(secondLine, LINE_RE);
    const stored2 = await page.evaluate(() => JSON.parse(localStorage.getItem('ds.agent.v1') || 'null'));
    assert.equal(stored2.history.length, 2);
    assert.equal(stored2.stats.save_observation.wins, 2);
    const status2 = await page.evaluate(() => globalThis.DS_AGENT.status());
    assert.equal(status2.recent.tries, 2);
    assert.equal(status2.per_kind.save_observation.contexts.observation.tries, 2);
    assert.equal(status2.per_kind.save_observation.win_streak, 2);
    assert.equal(status2.per_kind.save_observation.contexts.observation.win_streak, 2);
    assert.equal(status2.per_kind.save_observation.best_win_streak, 2);
    assert.equal(status2.per_kind.save_observation.contexts.observation.best_win_streak, 2);
    console.log('B) run agent ok');

    // C) Inconsistent browser memory is repaired by the next cycle.
    await page.evaluate(() => {
      localStorage.setItem('ds.agent.v1', JSON.stringify({
        version: 1,
        stats: { save_observation: { wins: 1, losses: 0, tries: 4, last: '2026-12-29T20:00:00Z' } },
        blocked: [],
        history: [],
      }));
    });
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    await host.locator('[data-tab="check"]').click();
    await waitLine(page, 'agent: Repair the agent memory · hit rate 40% (2/5) · 0 blocked');
    const fixedStats = await page.evaluate(() => JSON.parse(localStorage.getItem('ds.agent.v1') || 'null'));
    assert.equal(fixedStats.stats.save_observation.losses, 3);
    assert.equal(fixedStats.stats.save_observation.tries, 4);
    const check = await page.evaluate(() => globalThis.DS_AGENT.status());
    assert.equal(check.recent.tries, 1);
    assert.equal(check.per_kind.repair_memory.recent.tries, 1);
    assert.equal(check.per_kind.repair_memory.contexts.memory.recent.wins, 1);
    assert.equal(check.per_kind.repair_memory.win_streak, 1);
    assert.equal(check.per_kind.repair_memory.contexts.memory.win_streak, 1);
    assert.equal(check.per_kind.repair_memory.best_win_streak, 1);
    assert.equal(check.per_kind.repair_memory.contexts.memory.best_win_streak, 1);
    console.log('C) inconsistent memory repair ok');

    // D) Broken browser memory is repaired by the next cycle.
    await page.evaluate(() => localStorage.setItem('ds.agent.v1', '{broken'));
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    await host.locator('[data-tab="check"]').click();
    await waitLine(page, 'agent: Repair the agent memory · hit rate 100% (1/1) · 0 blocked');
    const repaired = await page.evaluate(() => JSON.parse(localStorage.getItem('ds.agent.v1') || 'null'));
    assert.equal(repaired.version, 1);
    assert.equal(repaired.history.length, 1);
    assert.equal(repaired.history[0].kind, 'repair_memory');
    assert.equal(repaired.blocked.length, 0);
    await host.locator('[data-act="agent"]').click();
    await waitLine(page, 'agent: Save the latest observation snapshot · hit rate 100% (2/2) · 0 blocked');
    console.log('D) memory repair ok');

    // E) Paper (light) theme keeps its own style.
    await page.evaluate(() => {
      const swatch = document.querySelector('#discord-spammer-host .swatch[data-theme="paper"]');
      if (swatch) swatch.click();
    });
    await page.waitForFunction(() => {
      const shell = document.querySelector('#discord-spammer-host .shell');
      return shell && shell.getAttribute('data-theme') === 'paper';
    }, null, { timeout: 5000 });
    await host.locator('[data-tab="check"]').click();
    await page.waitForTimeout(300);
    const paper = await page.evaluate(() => {
      const strip = document.querySelector('#discord-spammer-host .agent-strip');
      const button = document.querySelector('#discord-spammer-host #agentRun');
      const line = document.querySelector('#discord-spammer-host #agentLine');
      const s = getComputedStyle(strip);
      const b = getComputedStyle(button);
      const l = getComputedStyle(line);
      return {
        background: s.backgroundImage || s.backgroundColor,
        border: s.borderTopColor,
        buttonBg: b.backgroundColor,
        buttonColor: b.color,
        lineColor: l.color,
        width: Math.round(strip.getBoundingClientRect().width),
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    assert.equal(paper.buttonBg, 'rgb(47, 107, 79)', 'the paper theme button uses the green pill');
    assert.equal(paper.overflow, false, 'the paper panel has no sideways scroll');
    assert.ok(paper.width > 0);
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    await page.screenshot({ path: path.join(outDir, 'panel-round156-paper-1440x900.png') });
    console.log('E) paper theme ok · button ' + paper.buttonBg + ' · line ' + paper.lineColor);

    // F) Back to night and renders at three sizes.
    await page.evaluate(() => {
      const swatch = document.querySelector('#discord-spammer-host .swatch[data-theme="night"]');
      if (swatch) swatch.click();
    });
    await page.waitForFunction(() => {
      const shell = document.querySelector('#discord-spammer-host .shell');
      return shell && shell.getAttribute('data-theme') === 'night';
    }, null, { timeout: 5000 });
    await host.locator('[data-tab="check"]').click();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round156-1440x900.png') });
    console.log('render: panel-round156-1440x900.png');
    const sizes = [
      { width: 1920, height: 1080, file: 'panel-round156-1920x1080.png' },
      { width: 390, height: 844, file: 'panel-round156-390x844.png' },
    ];
    for (const size of sizes) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.waitForTimeout(250);
      const fits = await page.evaluate(() => {
        const shell = document.querySelector('#discord-spammer-host .shell');
        const r = shell.getBoundingClientRect();
        return {
          left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width),
          overflow: document.documentElement.scrollWidth > window.innerWidth,
          line: document.querySelector('#discord-spammer-host #agentLine').textContent,
        };
      });
      assert.equal(fits.overflow, false, 'no sideways scroll at ' + size.width);
      assert.ok(fits.left >= 0 && fits.right <= size.width, 'panel fits at ' + size.width + ': ' + JSON.stringify(fits));
      assert.match(fits.line, LINE_RE);
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file, '· panel ' + fits.width + 'px');
    }
    assert.deepEqual(errors, []);
    console.log('round156 ok · repo agent strip, recent window, memory repair, paper theme and renders');
  } catch (error) {
    console.error('round156 failed:', error && error.stack ? error.stack : error);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
