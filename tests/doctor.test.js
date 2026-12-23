'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const doctor = require('../src/doctor.js');
const core = require('../src/core.js');

const saved = {
  version: '1.1.3',
  userscript: 'Tampermonkey 5.3.0',
  browser: { ua: 'Mozilla/5.0 Chrome/143.0.0.0 Safari/537.36' },
  channel: { label: '#general', direct: false },
  api: { channelId: '123456789012345678', hasToken: true, name: 'general', direct: false },
  config: { messages: ['one', 'two'], maxSends: 30, dryRun: true },
  pace: { count: 4, planPeak: 6, cap: 20, level: 'ok' },
  budget: { count: 2, limit: 30, peak: 6, state: 'fits', label: 'fits', detail: '2 queued · limit 30 · peak 6/min' },
  nextUp: { hasNext: true, text: 'one', chars: 3, index: 1, count: 2, pass: 1, passTotal: 0, passLabel: '1' },
  repeats: { count: 0, first: 0, firstOf: 0, label: 'no repeats', detail: 'Every line is different.' },
  lastError: null,
  latest: { tag: 'v1.2.0', checkedAt: '2026-12-13T00:00:00.000Z' },
};

test('version comparison handles tags and missing parts', () => {
  assert.equal(doctor.compareVersions('1.1.1', 'v1.2.0'), -1);
  assert.equal(doctor.compareVersions('v1.2', '1.2.0'), 0);
  assert.equal(doctor.compareVersions('2.0.0', '1.9.9'), 1);
});

test('browser labels are readable and never use the raw UA', () => {
  assert.equal(doctor.browserLabel(saved.browser.ua), 'Chrome 143');
  assert.equal(doctor.browserLabel('Firefox/128.0'), 'Firefox 128');
  assert.equal(doctor.browserLabel(''), 'Not reported');
});

test('a newer release is a warning with an update path', () => {
  const report = doctor.buildReport(saved);
  const row = report.rows.find((item) => item.key === 'release');
  assert.equal(row.state, 'warn');
  assert.match(row.value, /v1\.2\.0 available/);
  assert.match(row.detail, /raw install URL/);
  assert.equal(report.warnings, 1);
});

test('the queue budget row names the queue, limit and plan peak', () => {
  const report = doctor.buildReport(saved);
  const row = report.rows.find((item) => item.key === 'budget');
  assert.equal(row.state, 'ok');
  assert.equal(row.value, '2 queued · limit 30');
  assert.match(row.detail, /peak 6 per minute/);
  const over = doctor.buildReport({
    ...saved,
    budget: { count: 9, limit: 4, peak: 22, state: 'over', label: 'over limit', detail: '9 queued · limit 4 · peak 22/min' },
  });
  assert.equal(over.rows.find((item) => item.key === 'budget').state, 'warn');
});

test('the repeats row warns on a repeated line', () => {
  const clean = doctor.buildReport(saved).rows.find((row) => row.key === 'repeats');
  assert.equal(clean.state, 'ok');
  assert.equal(clean.value, 'no repeats');
  const bad = doctor.buildReport({ ...saved, repeats: { count: 2, first: 4, firstOf: 1, label: '2 repeats', detail: 'Line 4 repeats line 1.' } });
  const row = bad.rows.find((item) => item.key === 'repeats');
  assert.equal(row.state, 'warn');
  assert.equal(row.value, '2 repeats');
  assert.match(row.detail, /Line 4 repeats line 1/);
});

test('the next up row names the next line and never the token', () => {
  const report = doctor.buildReport(saved);
  const row = report.rows.find((item) => item.key === 'nextUp');
  assert.equal(row.state, 'ok');
  assert.equal(row.value, '3 chars · line 1/2');
  assert.match(row.detail, /Pass 1\. Starts with: one/);
  const empty = doctor.buildReport({ ...saved, nextUp: null });
  const none = empty.rows.find((item) => item.key === 'nextUp');
  assert.equal(none.state, 'info');
  assert.equal(none.value, 'no next message');
  assert.match(none.detail, /never includes the token/);
});

test('the same version is up to date', () => {
  const report = doctor.buildReport({ ...saved, latest: { tag: 'v1.1.3' } });
  const row = report.rows.find((item) => item.key === 'release');
  assert.equal(row.state, 'ok');
  assert.equal(row.value, 'up to date');
});

test('an offline release check keeps the cause visible', () => {
  const report = doctor.buildReport({ ...saved, latest: { error: 'network timeout' } });
  const row = report.rows.find((item) => item.key === 'release');
  assert.equal(row.state, 'warn');
  assert.equal(row.value, 'not checked');
  assert.match(row.detail, /network timeout/);
});

test('the doctor reads saved data only and blocks DMs', () => {
  const report = doctor.buildReport({
    ...saved,
    channel: { label: 'direct message', direct: true },
    api: { channelId: '123456789012345678', hasToken: true, name: '', direct: true },
  });
  const channel = report.rows.find((item) => item.key === 'channel');
  const account = report.rows.find((item) => item.key === 'account');
  assert.equal(channel.state, 'bad');
  assert.match(channel.detail, /blocked/);
  assert.equal(account.value, 'direct message');
  assert.match(account.detail, /blocked/);
});

test('the doctor names a missing token without showing one', () => {
  const report = doctor.buildReport({
    ...saved,
    api: { channelId: '123456789012345678', hasToken: false, name: '', direct: false },
  });
  const account = report.rows.find((item) => item.key === 'account');
  assert.equal(account.state, 'bad');
  assert.equal(account.value, 'no token');
  assert.match(account.detail, /cannot start/);
  assert.ok(!JSON.stringify(report).includes('test-token'));
});

test('missing messages and a last error have a cause', () => {
  const report = doctor.buildReport({
    ...saved,
    config: { messages: [], maxSends: 30, dryRun: true },
    lastError: { message: 'The message box has text. Clear it first.' },
  });
  const queue = report.rows.find((item) => item.key === 'messages');
  const error = report.rows.find((item) => item.key === 'error');
  assert.equal(queue.state, 'bad');
  assert.match(queue.detail, /Add at least one message/);
  assert.equal(error.state, 'warn');
  assert.match(error.detail, /Clear the draft/);
});

test('saved report is stable and has the required rows', () => {
  const report = doctor.buildReport(saved);
  assert.deepEqual(report.rows.map((row) => row.key), [
    'version', 'release', 'browser', 'mount', 'storage', 'presets', 'update', 'account', 'tokenAccount', 'channel', 'messages', 'repeats', 'budget', 'nextUp', 'receipt', 'pace', 'mode', 'error',
  ]);
  assert.match(report.summary, /ok/);
  assert.match(report.nextStep, /Newer release/);
});

test('the panel mount row names the shadow and light paths', () => {
  const shadow = doctor.buildReport({ ...saved, mount: 'shadow' });
  const light = doctor.buildReport({ ...saved, mount: 'light' });
  assert.equal(shadow.rows.find((row) => row.key === 'mount').value, 'shadow DOM');
  assert.match(shadow.rows.find((row) => row.key === 'mount').detail, /window guard/);
  assert.equal(light.rows.find((row) => row.key === 'mount').value, 'light DOM');
  assert.match(light.rows.find((row) => row.key === 'mount').detail, /prefixed CSS/);
});

test('the queue row shows the board counts and a long line', () => {
  const report = doctor.buildReport({
    ...saved,
    queue: { count: 3, totalChars: 42, warnings: 1 },
  });
  const row = report.rows.find((item) => item.key === 'messages');
  assert.match(row.detail, /3 lines · 42 chars · 1 long/);
});

test('storage, presets and update source show pass and fail states', () => {
  const good = doctor.buildReport({
    ...saved,
    latest: { tag: 'v1.1.3' },
    storage: { ok: true },
    presets: { count: 36, maxWidth: 40 },
    update: { url: 'https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js' },
  });
  assert.equal(good.rows.find((row) => row.key === 'storage').state, 'ok');
  assert.equal(good.rows.find((row) => row.key === 'storage').value, 'writable');
  assert.equal(good.rows.find((row) => row.key === 'presets').state, 'ok');
  assert.equal(good.rows.find((row) => row.key === 'presets').value, '36 pieces');
  assert.equal(good.rows.find((row) => row.key === 'update').state, 'ok');
  assert.equal(good.warnings, 0);

  const bad = doctor.buildReport({
    ...saved,
    latest: { tag: 'v1.1.3' },
    storage: { ok: false, error: 'storage blocked' },
    presets: { count: 20, maxWidth: 52 },
    update: { url: 'http://example.test/discord-spammer.user.js' },
  });
  const storage = bad.rows.find((row) => row.key === 'storage');
  const presets = bad.rows.find((row) => row.key === 'presets');
  const update = bad.rows.find((row) => row.key === 'update');
  assert.equal(storage.state, 'bad');
  assert.match(storage.detail, /storage blocked/);
  assert.equal(presets.state, 'bad');
  assert.match(presets.detail, /52 columns/);
  assert.equal(update.state, 'warn');
  assert.match(update.detail, /not HTTPS/);
  assert.match(bad.nextStep, /Browser storage/);
});

test('the last run receipt is visible in the setup check without the token', () => {
  const receipt = core.runReceipt({
    sent: 2,
    failed: 0,
    startedAt: 1000,
    endedAt: 7000,
    outcome: 'done',
    dryRun: true,
    paceMode: 'legit',
    channel: '#general',
    version: '1.5.0',
  });
  const report = doctor.buildReport({ ...saved, latest: { tag: 'v1.1.3' }, receipt });
  const row = report.rows.find((item) => item.key === 'receipt');
  assert.equal(row.state, 'ok');
  assert.equal(row.value, '2 sent · 0 failed');
  assert.match(row.detail, /dry run/);
  assert.match(row.detail, /Copy the receipt/);
  assert.ok(!JSON.stringify(report).includes('test-token'));
});

test('a missing last run is an info row', () => {
  const report = doctor.buildReport({ ...saved, latest: { tag: 'v1.1.3' } });
  const row = report.rows.find((item) => item.key === 'receipt');
  assert.equal(row.state, 'info');
  assert.equal(row.value, 'no run yet');
  assert.match(row.detail, /never includes the token/);
});

test('a high pace is a warning with the local cap named', () => {
  const report = doctor.buildReport({
    ...saved,
    latest: { tag: 'v1.1.3' },
    pace: { count: 22, planPeak: 24, cap: 20, level: 'high' },
  });
  const row = report.rows.find((item) => item.key === 'pace');
  assert.equal(row.state, 'warn');
  assert.equal(row.value, '22 in 60s');
  assert.match(row.detail, /Plan peak 24 per minute/);
  assert.match(row.detail, /not a Discord limit/);
  assert.match(report.nextStep, /Send pace/);
});

test('a panel with no pace sample says so without a warning', () => {
  const report = doctor.buildReport({ ...saved, latest: { tag: 'v1.1.3' }, pace: null });
  const row = report.rows.find((item) => item.key === 'pace');
  assert.equal(row.state, 'info');
  assert.equal(row.value, 'not measured');
  assert.match(row.detail, /last minute/);
});

test('a live mode is a warning and becomes the next step', () => {
  const report = doctor.buildReport({
    ...saved,
    latest: { tag: 'v1.1.2' },
    config: { messages: ['one'], maxSends: 5, dryRun: false },
  });
  const mode = report.rows.find((row) => row.key === 'mode');
  assert.equal(mode.state, 'warn');
  assert.equal(mode.value, 'live send');
  assert.match(report.nextStep, /Live send is on/);
});

test('a clean report says all checks passed', () => {
  const report = doctor.buildReport({
    ...saved,
    latest: { tag: 'v1.1.2' },
    config: { messages: ['one'], maxSends: 5, dryRun: true },
  });
  assert.equal(report.warnings, 0);
  assert.match(report.nextStep, /All checks passed/);
});

test('cadence ignores bad times and keeps real gaps', () => {
  const stats = core.cadenceStats([1000, 4000, 7000, 12000, 12000, null], 12);
  assert.deepEqual(stats.gaps, [3000, 3000, 5000]);
  assert.equal(stats.average, 11000 / 3);
  assert.equal(stats.bars.length, 3);
  assert.equal(stats.bars[2].height, 28);
  assert.match(stats.label, /Avg 3\.7s · 3 gaps/);
  assert.equal(core.cadenceStats([1000, 4000]).label, 'Avg 3.0s · 1 gap');
});

test('cadence has a calm empty state', () => {
  const stats = core.cadenceStats([], 12);
  assert.deepEqual(stats.bars, []);
  assert.equal(stats.average, 0);
  assert.equal(stats.label, 'First sends fill this chart.');
  assert.equal(stats.detail, 'No gaps recorded yet.');
});

test('cadence reports the low, last and peak gap for the chart labels', () => {
  const stats = core.cadenceStats([1000, 4000, 12000]);
  assert.equal(stats.low, 3000);
  assert.equal(stats.last, 8000);
  assert.equal(stats.peak, 8000);
  assert.match(stats.detail, /Low 3\.0s\. Last 8\.0s\. Peak 8\.0s\./);
});

test('the update button reads @updateURL and finds a newer version', async () => {
  const local = [
    '// ==UserScript==',
    '// @version 1.3.0',
    '// @updateURL https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js',
    '// ==/UserScript==',
  ].join('\n');
  const remote = local.replace('@version 1.3.0', '@version 1.4.0');
  const result = await doctor.readUpdate(local, '1.3.0', {
    fetchImpl: async (url) => {
      assert.match(url, /discord-spammer\.user\.js$/);
      return { ok: true, text: async () => remote };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.newer, true);
  assert.equal(result.latest, '1.4.0');
});

test('an up-to-date script does not show the update bar', async () => {
  const local = [
    '// ==UserScript==',
    '// @version 1.3.0',
    '// @updateURL https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js',
    '// ==/UserScript==',
  ].join('\n');
  const result = await doctor.readUpdate(local, '1.3.0', {
    fetchImpl: async () => ({ ok: true, text: async () => local }),
  });
  assert.equal(result.ok, true);
  assert.equal(result.newer, false);
});

test('the release fetch reads a real GitHub payload', async () => {
  const latest = await doctor.fetchLatest({
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ tag_name: 'v1.1.1', html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/v1.1.1' }),
    }),
  });
  assert.equal(latest.tag, 'v1.1.1');
  assert.match(latest.url, /v1\.1\.1/);
  assert.ok(latest.at > 0);
});

test('a GitHub 404 keeps the status in the error', async () => {
  await assert.rejects(
    doctor.fetchLatest({ fetchImpl: async () => ({ ok: false, status: 404 }) }),
    /GitHub returned 404/,
  );
});

test('a response without a tag is rejected', async () => {
  await assert.rejects(
    doctor.fetchLatest({ fetchImpl: async () => ({ ok: true, json: async () => ({}) }) }),
    /no tag/,
  );
});

test('the Tampermonkey transport resolves and times out', async () => {
  const okGM = {
    xmlHttpRequest(request) {
      request.onload({ status: 200, responseText: JSON.stringify({ tag_name: 'v1.1.1', html_url: 'https://example.test' }) });
    },
  };
  const latest = await doctor.fetchLatest({ GM: okGM });
  assert.equal(latest.tag, 'v1.1.1');

  const slowGM = { xmlHttpRequest(request) { request.ontimeout(); } };
  await assert.rejects(doctor.fetchLatest({ GM: slowGM }), /timed out/);
});
