'use strict';

// Round 104: auto-update from GitHub releases. The header points at the
// release .meta.js and .user.js assets, the panel checks the release API
// first and the release .meta.js as fallback, downloads the script in byte
// Range chunks (the file has non-ASCII text), verifies SHA-256 against the
// release digest or SHA256SUMS.txt, checks the version and full userscript
// shape, and fails closed on every missing or wrong piece. All offline with
// mocks: no network, no token.

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');
const doctor = require('../src/doctor.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');
const meta = fs.readFileSync(path.join(root, 'discord-spammer.meta.js'), 'utf8');
const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const build = fs.readFileSync(path.join(root, 'tools', 'build.js'), 'utf8');

const sha = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');
const SCRIPT = [
  '// ==UserScript==',
  '// @name         Discord Spammer',
  '// @version      9.9.9',
  '// @updateURL    https://github.com/ezurinho/discord-spammer/releases/latest/download/discord-spammer.meta.js',
  '// @downloadURL  https://github.com/ezurinho/discord-spammer/releases/latest/download/discord-spammer.user.js',
  '// ==/UserScript==',
  '(function () {',
  '  const note = "ok · … ↑ ↓ —";',
  '})();',
  '',
].join('\n');
const SCRIPT_HASH = sha(SCRIPT);
const ASSET = 'https://github.com/ezurinho/discord-spammer/releases/download/v9.9.9/discord-spammer.user.js';
const SUMS_URL = 'https://github.com/ezurinho/discord-spammer/releases/download/v9.9.9/SHA256SUMS.txt';

// A fake server that slices the UTF-8 bytes of the body, like GitHub does.
function byteServer(body, opts) {
  const options = opts || {};
  const bytes = Buffer.from(body, 'utf8');
  const calls = [];
  const get = async (url, headers) => {
    calls.push({ url, range: headers && headers.Range });
    if (options.failAt != null && calls.length === options.failAt) throw new Error('network blip');
    if (url.endsWith('SHA256SUMS.txt')) {
      if (options.sumsFail) throw new Error('sums failed');
      return { status: 200, headers: '', bytes: new Uint8Array(Buffer.from(options.sums || '', 'utf8')) };
    }
    const match = /bytes=(\d+)-(\d*)/.exec((headers && headers.Range) || '');
    if (!match) return { status: 200, headers: '', bytes: new Uint8Array(bytes) };
    const start = Number(match[1]);
    const end = match[2] ? Math.min(bytes.length, Number(match[2]) + 1) : bytes.length;
    if (start >= bytes.length) {
      return { status: 416, headers: 'Content-Range: bytes */' + bytes.length, bytes: new Uint8Array(0) };
    }
    return {
      status: 206,
      headers: 'Content-Range: bytes ' + start + '-' + (end - 1) + '/' + bytes.length,
      bytes: new Uint8Array(bytes.subarray(start, end)),
    };
  };
  get.calls = calls;
  return get;
}

test('the header points at the release meta and script assets', () => {
  assert.ok(built.includes('// @updateURL    https://github.com/ezurinho/discord-spammer/releases/latest/download/discord-spammer.meta.js'));
  assert.ok(built.includes('// @downloadURL  https://github.com/ezurinho/discord-spammer/releases/latest/download/discord-spammer.user.js'));
  assert.match(built, /@connect\s+github\.com/);
  assert.match(built, /@connect\s+release-assets\.githubusercontent\.com/);
  assert.match(built, /@connect\s+objects\.githubusercontent\.com/);
  assert.ok(meta.startsWith('// ==UserScript==\n'));
  assert.ok(meta.includes('// @version      1.47.0\n'));
  assert.ok(meta.trimEnd().endsWith('// ==/UserScript=='));
  assert.equal(meta.includes('(function'), false, 'the meta file has no script body');
  assert.ok(sums.includes(sha(built) + '  discord-spammer.user.js\n'));
  assert.ok(sums.includes(sha(meta) + '  discord-spammer.meta.js\n'));
  assert.ok(build.includes("const metaOutput = meta + '\\n';"));
  assert.ok(build.includes("const sumsOutput = sha256(output) + '  discord-spammer.user.js\\n'"));
  assert.ok(build.includes('discord-spammer.meta.js is stale'));
  assert.ok(build.includes('SHA256SUMS.txt is stale'));
});

test('the release API answer carries the asset, digest and sums URL', () => {
  const release = doctor.latestFromJson({
    tag_name: 'v9.9.9',
    html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/v9.9.9',
    body: '- Verified updates\n\nMore',
    assets: [
      { name: 'discord-spammer.user.js', browser_download_url: ASSET, digest: 'sha256:' + SCRIPT_HASH },
      { name: 'SHA256SUMS.txt', browser_download_url: SUMS_URL },
    ],
  });
  assert.equal(release.version, '9.9.9');
  assert.equal(release.assetUrl, ASSET);
  assert.equal(release.sumsUrl, SUMS_URL);
  assert.equal(release.digest, 'sha256:' + SCRIPT_HASH);
  assert.equal(release.notes, 'Verified updates');
  const plain = doctor.latestFromJson({
    tag_name: 'v9.9.9',
    assets: [{ name: 'discord-spammer.user.js', browser_download_url: 'http://example.test/s.user.js' }],
  });
  assert.equal(plain.assetUrl, '', 'a non-HTTPS asset URL is ignored');
  assert.equal(doctor.releaseAssetUrlFor('v1.47.0', 'discord-spammer.user.js'), ASSET.replace('v9.9.9', 'v1.47.0'));
  assert.equal(doctor.releaseAssetUrlFor('junk', 'discord-spammer.user.js'), '');
  assert.equal(doctor.sumsUrlFor(ASSET), SUMS_URL);
  assert.equal(doctor.sumsUrlFor('http://example.test/s.user.js'), '');
  assert.equal(doctor.sumsUrlFor(''), '');
});

test('readUpdate uses the release API first and derives missing asset URLs', async () => {
  const local = '// ==UserScript==\n// @version 1.45.0\n// ==/UserScript==';
  const noAssets = await doctor.readUpdate(local, '1.45.0', {
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ tag_name: 'v9.9.9', html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/v9.9.9' }),
    }),
  });
  assert.equal(noAssets.ok, true);
  assert.equal(noAssets.via, 'api');
  assert.equal(noAssets.newer, true);
  assert.equal(noAssets.downloadURL, ASSET);
  assert.equal(noAssets.sumsUrl, SUMS_URL);

  const withAssets = await doctor.readUpdate(local, '1.45.0', {
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        tag_name: 'v9.9.9',
        body: '- New release',
        assets: [
          { name: 'discord-spammer.user.js', browser_download_url: ASSET, digest: 'sha256:' + SCRIPT_HASH },
          { name: 'SHA256SUMS.txt', browser_download_url: SUMS_URL },
        ],
      }),
    }),
  });
  assert.equal(withAssets.downloadURL, ASSET);
  assert.equal(withAssets.digest, 'sha256:' + SCRIPT_HASH);
  assert.equal(withAssets.sumsUrl, SUMS_URL);
  assert.equal(withAssets.notes, 'New release');

  // API fails: the release .meta.js fallback names the version and the asset.
  const metaText = [
    '// ==UserScript==',
    '// @version      9.9.9',
    '// @updateURL    https://github.com/ezurinho/discord-spammer/releases/latest/download/discord-spammer.meta.js',
    '// @downloadURL  https://github.com/ezurinho/discord-spammer/releases/latest/download/discord-spammer.user.js',
    '// ==/UserScript==',
    '',
  ].join('\n');
  const urls = [];
  const viaMeta = await doctor.readUpdate(local, '1.45.0', {
    updateURL: 'https://github.com/ezurinho/discord-spammer/releases/latest/download/discord-spammer.meta.js',
    fetchImpl: async (url) => {
      urls.push(String(url));
      if (String(url).includes('api.github.com')) return { ok: false, status: 403 };
      return { ok: true, text: async () => metaText };
    },
  });
  assert.equal(urls.length, 2, 'API then one fallback, no extra request');
  assert.equal(viaMeta.ok, true);
  assert.equal(viaMeta.via, 'raw');
  assert.equal(viaMeta.latest, '9.9.9');
  assert.equal(viaMeta.newer, true);
  assert.equal(viaMeta.downloadURL, 'https://github.com/ezurinho/discord-spammer/releases/latest/download/discord-spammer.user.js');
  assert.equal(viaMeta.sumsUrl, 'https://github.com/ezurinho/discord-spammer/releases/latest/download/SHA256SUMS.txt');

  // Old script with a raw main @updateURL still falls back to raw main + sums.
  const rawLocal = '// ==UserScript==\n// @version 1.45.0\n// @updateURL https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js\n// ==/UserScript==';
  const rawRemote = rawLocal.replace('1.45.0', '9.9.9');
  const viaRaw = await doctor.readUpdate(rawLocal, '1.45.0', {
    fetchImpl: async (url) => {
      if (String(url).includes('api.github.com')) return { ok: false, status: 403 };
      return { ok: true, text: async () => rawRemote };
    },
  });
  assert.equal(viaRaw.via, 'raw');
  assert.equal(viaRaw.latest, '9.9.9');
  assert.equal(viaRaw.downloadURL, 'https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js');
  assert.equal(viaRaw.sumsUrl, 'https://raw.githubusercontent.com/ezurinho/discord-spammer/main/SHA256SUMS.txt');

  const failed = await doctor.readUpdate(local, '1.45.0', {
    updateURL: 'https://example.test/meta.js',
    fetchImpl: async () => ({ ok: false, status: 503 }),
  });
  assert.equal(failed.ok, false);
  assert.match(failed.error, /503/);
});

test('downloadRange reads bytes, not string lengths, across non-ASCII chunks', async () => {
  const body = 'a'.repeat(100) + '·…↑↓—' + 'b'.repeat(200) + '🎉' + 'c'.repeat(100);
  const get = byteServer(body);
  const text = await doctor.downloadRange(ASSET, { get, chunkSize: 7, retryMs: 1 });
  assert.equal(text, body, 'the decoded text matches the original');
  assert.ok(get.calls.length > 10, 'the body was read in small chunks');
  assert.equal(get.calls[0].range, 'bytes=0-6');
  assert.equal(get.calls[1].range, 'bytes=7-13', 'the next offset counts bytes, not UTF-16 units');
  assert.equal(get.calls[2].range, 'bytes=14-20');

  const flaky = byteServer(body, { failAt: 3 });
  const retried = await doctor.downloadRange(ASSET, { get: flaky, chunkSize: 7, retries: 1, retryMs: 1 });
  assert.equal(retried, body, 'a failed chunk is retried');

  const whole = await doctor.downloadRange(ASSET, {
    get: async () => ({ status: 200, headers: '', bytes: new Uint8Array(Buffer.from(body, 'utf8')) }),
  });
  assert.equal(whole, body, 'a server that ignores Range returns the whole body');

  const empty = await doctor.downloadRange(ASSET, {
    get: async () => ({ status: 416, headers: 'Content-Range: bytes */0', bytes: new Uint8Array(0) }),
  });
  assert.equal(empty, '');

  await assert.rejects(
    doctor.downloadRange(ASSET, { get: byteServer(body), chunkSize: 7, maxBytes: 16 }),
    /too large/,
  );
});

test('downloadUpdate verifies SHA-256, version and full userscript shape', async () => {
  const good = await doctor.downloadUpdate(
    { downloadURL: ASSET, digest: 'sha256:' + SCRIPT_HASH, latest: '9.9.9' },
    { get: byteServer(SCRIPT), chunkSize: 4096, retryMs: 1 },
  );
  assert.equal(good.ok, true);
  assert.equal(good.text, SCRIPT);
  assert.equal(good.sha256, SCRIPT_HASH);
  assert.equal(good.version, '9.9.9');
  assert.equal(good.attempts, 1);

  let calls = 0;
  const flaky = await doctor.downloadUpdate(
    { downloadURL: ASSET, digest: SCRIPT_HASH, latest: '9.9.9' },
    {
      get: (url, headers) => {
        calls += 1;
        const server = byteServer(calls === 1 ? 'tampered' + SCRIPT : SCRIPT);
        return server(url, headers);
      },
      chunkSize: 4096, retryMs: 1,
    },
  );
  assert.equal(flaky.ok, true, 'a checksum mismatch is retried once');
  assert.equal(flaky.attempts, 2);

  const bad = await doctor.downloadUpdate(
    { downloadURL: ASSET, digest: 'sha256:' + '0'.repeat(64), latest: '9.9.9' },
    { get: byteServer(SCRIPT), chunkSize: 4096, retryMs: 1 },
  );
  assert.equal(bad.ok, false);
  assert.equal(bad.error, 'checksum mismatch');
  assert.equal(bad.text, '');

  let fetched = false;
  const none = await doctor.downloadUpdate(
    { downloadURL: ASSET, digest: '', sumsUrl: '', latest: '9.9.9' },
    { get: async () => { fetched = true; return { status: 200, headers: '', bytes: new Uint8Array(0) }; }, retryMs: 1 },
  );
  assert.equal(none.ok, false);
  assert.match(none.error, /no published SHA-256/);
  assert.equal(fetched, false, 'nothing is downloaded without a hash');

  const mismatch = await doctor.downloadUpdate(
    { downloadURL: ASSET, digest: 'sha256:' + SCRIPT_HASH, sumsUrl: SUMS_URL, latest: '9.9.9' },
    { get: byteServer(SCRIPT, { sums: 'f'.repeat(64) + '  discord-spammer.user.js\n' }), chunkSize: 4096, retryMs: 1 },
  );
  assert.equal(mismatch.ok, false);
  assert.match(mismatch.error, /do not match/);

  const both = await doctor.downloadUpdate(
    { downloadURL: ASSET, digest: 'sha256:' + SCRIPT_HASH, sumsUrl: SUMS_URL, latest: '9.9.9' },
    { get: byteServer(SCRIPT, { sums: SCRIPT_HASH + '  discord-spammer.user.js\n' }), chunkSize: 4096, retryMs: 1 },
  );
  assert.equal(both.ok, true);

  const digestOnly = await doctor.downloadUpdate(
    { downloadURL: ASSET, digest: 'sha256:' + SCRIPT_HASH, sumsUrl: SUMS_URL, latest: '9.9.9' },
    { get: byteServer(SCRIPT, { sumsFail: true }), chunkSize: 4096, retryMs: 1 },
  );
  assert.equal(digestOnly.ok, true, 'the API digest is enough when the sidecar fails');

  const wrongVersion = await doctor.downloadUpdate(
    { downloadURL: ASSET, digest: 'sha256:' + SCRIPT_HASH, latest: '9.9.10' },
    { get: byteServer(SCRIPT), chunkSize: 4096, retryMs: 1 },
  );
  assert.equal(wrongVersion.ok, false);
  assert.match(wrongVersion.error, /version mismatch: release says 9\.9\.10, file says 9\.9\.9/);
  assert.equal(wrongVersion.text, '');

  const metaOnly = await doctor.downloadUpdate(
    { downloadURL: ASSET, digest: 'sha256:' + sha(meta), latest: '1.47.0' },
    { get: byteServer(meta), chunkSize: 4096, retryMs: 1 },
  );
  assert.equal(metaOnly.ok, false);
  assert.match(metaOnly.error, /not a full userscript/);

  const insecure = await doctor.downloadUpdate(
    { downloadURL: 'http://example.test/s.user.js', digest: SCRIPT_HASH, latest: '9.9.9' },
    { get: byteServer(SCRIPT), retryMs: 1 },
  );
  assert.equal(insecure.ok, false);
  assert.match(insecure.error, /not HTTPS/);

  const noUrl = await doctor.downloadUpdate({}, { get: byteServer(SCRIPT), retryMs: 1 });
  assert.equal(noUrl.ok, false);
  assert.match(noUrl.error, /no download URL/);
});

test('the update cache keeps only clean fields and expires', () => {
  const record = core.updateCacheRecord({
    ok: true, via: 'api', latest: '9.9.9', newer: true, notes: 'New release',
    digest: 'sha256:' + SCRIPT_HASH, sumsUrl: SUMS_URL, downloadURL: ASSET,
    url: ASSET, tag: 'v9.9.9', releaseUrl: 'https://github.com/ezurinho/discord-spammer/releases/tag/v9.9.9',
    token: 'secret', text: 'full script',
  }, 1000);
  assert.equal(record.checkedAt, 1000);
  assert.equal(record.latest, '9.9.9');
  assert.equal(record.newer, true);
  assert.equal(record.downloadURL, ASSET);
  assert.equal('token' in record, false, 'extra fields never enter the cache');
  assert.equal('text' in record, false, 'the script text never enters the cache');
  assert.equal(core.freshUpdate(record, 1000 + core.UPDATE_TTL - 1), true);
  assert.equal(core.freshUpdate(record, 1000 + core.UPDATE_TTL), false);
  assert.equal(core.freshUpdate(record, 999), false, 'a clock that went back is stale');
  assert.equal(core.UPDATE_TTL, 5 * 60 * 1000);
  assert.equal(core.updateCacheRecord({ ok: false, latest: '9.9.9' }, 1000), null);
  assert.equal(core.updateCacheRecord({ ok: true, latest: 'junk' }, 1000), null);
  const parsed = core.parseUpdateCache(JSON.stringify(record));
  assert.deepEqual(parsed, record);
  assert.equal(core.parseUpdateCache('not json'), null);
  assert.equal(core.parseUpdateCache(JSON.stringify({ ...record, latest: 'junk' })), null);
  assert.equal(core.parseUpdateCache(JSON.stringify({ ...record, checkedAt: 0 })), null);
});

test('the panel checks, caches, verifies and opens the release page', () => {
  assert.ok(ui.includes("const UPDATE_URL = 'https://github.com/ezurinho/discord-spammer/releases/latest/download/discord-spammer.meta.js';"));
  assert.ok(ui.includes("const STORE_UPDATE = 'ds.update.v1';"));
  assert.ok(ui.includes('function restoreUpdateCache()'));
  assert.ok(ui.includes('C.freshUpdate(cached, Date.now())'));
  assert.ok(ui.includes('writeUpdateCache(result);'));
  assert.ok(ui.includes('clearUpdateCache();'));
  assert.ok(ui.includes('restoreUpdateCache();'));
  assert.ok(shell.includes('Press Install to verify the SHA-256 and update.'));
  const install = ui.slice(ui.indexOf('async function installUpdate()'), ui.indexOf('function startUpdateWatch()'));
  assert.ok(install.includes('DOCTOR.downloadUpdate(updateInfo'));
  assert.ok(install.includes('result.sha256.slice(0, 12)'));
  assert.ok(install.includes("window.open(target, '_blank')"));
  assert.ok(install.includes('win.opener = null'));
  assert.ok(install.includes('Tampermonkey opened the update page'));
  assert.equal(/URL\.createObjectURL|link\.download/.test(install), false, 'no dead blob download');
  assert.equal(/apiToken|apiState\.token/.test(install), false, 'the installer never reads the token');
  const check = ui.slice(ui.indexOf('async function checkUpdate(manual)'), ui.indexOf('function panelFieldFrom'));
  assert.equal((check.match(/updateBar\.hidden\s*=\s*false/g) || []).length, 1, 'one place opens the bar');
  const newerAt = check.indexOf('if (!result.newer)');
  const showAt = check.indexOf('updateBar.hidden = false');
  assert.ok(newerAt > 0 && showAt > newerAt, 'the bar opens only after the newer check');
  assert.ok(check.indexOf('clearUpdateCache();') > newerAt && check.indexOf('clearUpdateCache();') < showAt);
  assert.ok(check.indexOf('writeUpdateCache(result);') > newerAt);
});

test('docs, package and built bundle agree on 1.47.0', () => {
  assert.equal(pkg.version, '1.47.0');
  assert.match(built, /\/\/ @version\s+1\.47\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.47.0';"));
  assert.match(meta, /\/\/ @version\s+1\.47\.0\b/);
  assert.match(changelog, /^## 1\.47\.0 /m);
  assert.match(readme, /Release 1\.47\.0 adds \*\*find & replace\*\*/);
  assert.ok(built.includes('function downloadUpdate'));
  assert.ok(built.includes('function parseUpdateCache'));
  assert.ok(built.includes('function updateCacheRecord'));
  assert.ok(built.includes('function isFullUserscript'));
  assert.ok(built.includes('function sumsUrlFor'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND104.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.46.0.md')));
});
