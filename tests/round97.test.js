'use strict';

// Round 97: verified update install. The check runs at open and every 30
// minutes, the bar opens only for a newer release, and Install downloads the
// new script in Range chunks, checks its SHA-256 against the published digest
// (release asset digest or SHA256SUMS.txt) and only then hands it to
// Tampermonkey. Pure helpers plus source pins; no network, no token.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const doctor = require('../src/doctor.js');

const root = path.join(__dirname, '..');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

test('digestHex reads only a full SHA-256, with or without the sha256 prefix', () => {
  const hex = 'a'.repeat(64);
  assert.equal(doctor.digestHex('sha256:' + hex), hex);
  assert.equal(doctor.digestHex('SHA256:' + hex.toUpperCase()), hex);
  assert.equal(doctor.digestHex(' ' + hex + ' '), hex);
  assert.equal(doctor.digestHex('sha256:abc'), '');
  assert.equal(doctor.digestHex('sha256:' + 'a'.repeat(63)), '');
  assert.equal(doctor.digestHex('md5:' + hex), '');
  assert.equal(doctor.digestHex(''), '');
  assert.equal(doctor.digestHex(null), '');
});

test('downloadRange asks in Range chunks, retries a failed chunk and joins the text', async () => {
  const body = 'abcdefghij';
  const calls = [];
  let failedOnce = false;
  const get = async (url, headers) => {
    calls.push({ url, range: headers.Range });
    const start = Number(/bytes=(\d+)-/.exec(headers.Range)[1]);
    if (start === 4 && !failedOnce) {
      failedOnce = true;
      throw new Error('network blip');
    }
    const end = Math.min(body.length, start + 4) - 1;
    return {
      status: 206,
      headers: 'Content-Range: bytes ' + start + '-' + end + '/' + body.length,
      text: body.slice(start, end + 1),
    };
  };
  const text = await doctor.downloadRange('https://example.test/s.user.js', {
    get, chunkSize: 4, retries: 1, retryMs: 1,
  });
  assert.equal(text, body);
  assert.deepEqual(calls.map((c) => c.range), ['bytes=0-3', 'bytes=4-7', 'bytes=4-7', 'bytes=8-11']);
  // A server that ignores Range sends the whole file with status 200.
  const whole = await doctor.downloadRange('https://example.test/s.user.js', {
    get: async (url, headers) => {
      assert.equal(headers.Range, 'bytes=0-65535');
      return { status: 200, headers: '', text: 'full body' };
    },
  });
  assert.equal(whole, 'full body');
});

test('downloadUpdate verifies SHA-256 against the release digest and retries a mismatch', async () => {
  const body = '// ==UserScript==\n// @version 9.9.9\n// ==/UserScript==\n';
  const hash = await doctor.sha256Hex(body);
  const serve = (payload) => async (url, headers) => {
    const start = Number(/bytes=(\d+)-/.exec(headers.Range)[1]);
    const end = Math.min(payload.length, start + 4096) - 1;
    return {
      status: 206,
      headers: 'Content-Range: bytes ' + start + '-' + end + '/' + payload.length,
      text: payload.slice(start, end + 1),
    };
  };
  const good = await doctor.downloadUpdate(
    { downloadURL: 'https://example.test/s.user.js', digest: 'sha256:' + hash },
    { get: serve(body), chunkSize: 4096, retryMs: 1 },
  );
  assert.equal(good.ok, true);
  assert.equal(good.text, body);
  assert.equal(good.sha256, hash);
  assert.equal(good.attempts, 1);

  // First download is corrupted, second one is good: one retry, then ok.
  let calls = 0;
  const flaky = await doctor.downloadUpdate(
    { downloadURL: 'https://example.test/s.user.js', digest: hash },
    {
      get: (url, headers) => { calls += 1; return serve(calls === 1 ? 'tampered' + body : body)(url, headers); },
      chunkSize: 4096, retryMs: 1,
    },
  );
  assert.equal(flaky.ok, true, 'a mismatch is retried');
  assert.equal(flaky.attempts, 2);

  // Wrong hash twice: nothing is returned.
  const bad = await doctor.downloadUpdate(
    { downloadURL: 'https://example.test/s.user.js', digest: 'sha256:' + '0'.repeat(64) },
    { get: serve(body), chunkSize: 4096, retryMs: 1 },
  );
  assert.equal(bad.ok, false);
  assert.equal(bad.error, 'checksum mismatch');
  assert.equal(bad.text, '');
  assert.equal(bad.attempts, 2);
});

test('downloadUpdate falls back to SHA256SUMS.txt and refuses a release with no hash', async () => {
  const body = 'verified script text';
  const hash = await doctor.sha256Hex(body);
  const sums = hash + ' *discord-spammer.user.js\n';
  const get = async (url, headers) => {
    if (url.endsWith('SHA256SUMS.txt')) return { status: 200, headers: '', text: sums };
    const start = Number(/bytes=(\d+)-/.exec(headers.Range)[1]);
    const end = Math.min(body.length, start + 4096) - 1;
    return {
      status: 206,
      headers: 'Content-Range: bytes ' + start + '-' + end + '/' + body.length,
      text: body.slice(start, end + 1),
    };
  };
  const viaSums = await doctor.downloadUpdate(
    { downloadURL: 'https://example.test/s.user.js', digest: '', sumsUrl: 'https://example.test/SHA256SUMS.txt' },
    { get, chunkSize: 4096, retryMs: 1 },
  );
  assert.equal(viaSums.ok, true);
  assert.equal(viaSums.expected, hash);

  let fetched = false;
  const none = await doctor.downloadUpdate(
    { downloadURL: 'https://example.test/s.user.js', digest: '', sumsUrl: '' },
    { get: async () => { fetched = true; return { status: 200, headers: '', text: body }; }, retryMs: 1 },
  );
  assert.equal(none.ok, false);
  assert.match(none.error, /no published SHA-256/);
  assert.equal(fetched, false, 'nothing is downloaded without a hash to check it against');

  const noUrl = await doctor.downloadUpdate({}, { get, retryMs: 1 });
  assert.equal(noUrl.ok, false);
  assert.match(noUrl.error, /no download URL/);

  const fromApi = await doctor.readUpdate(
    '// ==UserScript==\n// @version 1.40.0\n// ==/UserScript==',
    '1.40.0',
    {
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({
          tag_name: 'v9.9.9',
          html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/v9.9.9',
          body: '- Verified updates',
          assets: [
            { name: 'discord-spammer.user.js', browser_download_url: 'https://example.test/s.user.js', digest: 'sha256:' + hash },
            { name: 'SHA256SUMS.txt', browser_download_url: 'https://example.test/SHA256SUMS.txt' },
          ],
        }),
      }),
    },
  );
  assert.equal(fromApi.sumsUrl, 'https://example.test/SHA256SUMS.txt');
  assert.equal(fromApi.digest, 'sha256:' + hash);
  assert.equal(fromApi.newer, true);
});

test('the bar has an Install button, closes when up to date and rechecks every 30 minutes', () => {
  assert.match(shell, /id="updateInstall"/);
  assert.match(shell, /id="updateLink"/);
  const start = ui.indexOf('async function checkUpdate(manual)');
  const end = ui.indexOf('function panelFieldFrom', start);
  const body = ui.slice(start, end);
  assert.ok(start > 0 && end > start);
  assert.equal((body.match(/updateBar\.hidden\s*=\s*false/g) || []).length, 1, 'one place opens the bar');
  const newerAt = body.indexOf('if (!result.newer)');
  const showAt = body.indexOf('updateBar.hidden = false');
  const hideAt = body.indexOf('updateBar.hidden = true');
  assert.ok(newerAt > 0 && hideAt > newerAt && hideAt < showAt, 'the bar closes when there is no newer version');
  assert.ok(ui.includes('const UPDATE_WATCH_MS = 30 * 60 * 1000;'));
  assert.match(ui, /setInterval\(\(\) => \{[\s\S]{0,160}checkUpdate\(false\);[\s\S]{0,40}\}, UPDATE_WATCH_MS\)/);
  assert.ok(ui.includes('startUpdateWatch();'));
  assert.ok(ui.includes("refs.updateInstall.addEventListener('click', () => installUpdate());"));
  const install = ui.slice(ui.indexOf('async function installUpdate()'), ui.indexOf('function startUpdateWatch()'));
  assert.ok(install.includes('DOCTOR.downloadUpdate(updateInfo'));
  assert.ok(install.includes('result.sha256.slice(0, 12)'));
  assert.match(install, /Update not applied: /);
  assert.equal(/apiToken|apiState\.token/.test(install), false, 'the installer never reads the token');
  assert.equal(pkg.version, '1.41.0');
  assert.match(built, /@version\s+1\.41\.0\b/);
  assert.ok(built.includes('id="updateInstall"'));
  assert.ok(built.includes('function downloadUpdate'));
});
