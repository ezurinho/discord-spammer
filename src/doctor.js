(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.DS_DOCTOR = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function parts(value) {
    return String(value || '')
      .replace(/^v/i, '')
      .split(/[.+-]/)
      .map((part) => parseInt(part, 10))
      .filter((part) => Number.isFinite(part));
  }

  function compareVersions(left, right) {
    const a = parts(left);
    const b = parts(right);
    const size = Math.max(a.length, b.length, 3);
    for (let i = 0; i < size; i += 1) {
      const x = a[i] || 0;
      const y = b[i] || 0;
      if (x !== y) return x < y ? -1 : 1;
    }
    return 0;
  }

  function browserLabel(userAgent) {
    const ua = String(userAgent || '');
    const rules = [
      [/Edg\/([\d.]+)/, 'Edge'],
      [/OPR\/([\d.]+)/, 'Opera'],
      [/Firefox\/([\d.]+)/, 'Firefox'],
      [/Chrome\/([\d.]+)/, 'Chrome'],
      [/Version\/([\d.]+).*Safari/, 'Safari'],
    ];
    for (const [pattern, name] of rules) {
      const match = pattern.exec(ua);
      if (match) return name + ' ' + match[1].split('.')[0];
    }
    return ua ? 'Unknown browser' : 'Not reported';
  }

  function metaValue(source, name) {
    const match = new RegExp('^//\\s*@' + name + '\\s+(.+)$', 'm').exec(String(source || ''));
    return match ? match[1].trim() : '';
  }

  // The script header is the source of truth for the Update button.
  function parseUpdateMeta(source, current) {
    const version = metaValue(source, 'version').replace(/^v/i, '');
    const updateURL = metaValue(source, 'updateURL');
    const downloadURL = metaValue(source, 'downloadURL');
    return {
      version,
      updateURL,
      downloadURL,
      newer: Boolean(version) && compareVersions(current, version) < 0,
    };
  }

  function updateTextOnce(url, options) {
    const opts = options || {};
    const GM = opts.GM || (typeof globalThis !== 'undefined' ? globalThis.GM : null);
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (GM && typeof GM.xmlHttpRequest === 'function') {
      return new Promise((resolve, reject) => {
        GM.xmlHttpRequest({
          method: 'GET',
          url,
          timeout: Number(opts.timeoutMs) || 4000,
          onload(response) {
            if (response.status < 200 || response.status >= 300) {
              reject(new Error('Update check returned ' + response.status + '.'));
              return;
            }
            resolve(String(response.responseText || ''));
          },
          onerror() { reject(new Error('Update check failed.')); },
          ontimeout() { reject(new Error('Update check timed out.')); },
        });
      });
    }
    if (!fetchImpl) return Promise.reject(new Error('fetch is not available.'));
    return fetchImpl(url, { cache: 'no-store' }).then(async (response) => {
      if (!response.ok) throw new Error('Update check returned ' + response.status + '.');
      return response.text();
    });
  }

  // Round 86: a short network blip must not leave the update bar empty. The
  // read retries a few times with a small wait; a final failure still reports
  // the last real error.
  function updateText(url, opts) {
    const options = opts || {};
    const retries = Math.max(0, Math.min(5, Number(options.retries) || 0));
    const retryMs = Math.max(20, Number(options.retryMs) || 350);
    const attempt = (left) => updateTextOnce(url, options).catch((error) => {
      if (left <= 0) throw error;
      return new Promise((resolve) => setTimeout(resolve, retryMs)).then(() => attempt(left - 1));
    });
    return attempt(retries);
  }

  function httpsUrl(value) {
    const text = String(value == null ? '' : value).trim();
    return /^https:\/\//i.test(text) ? text : '';
  }

  // The release asset URL follows one fixed shape. When the API response has
  // no asset list, the tag still names the file the release should carry.
  function releaseAssetUrlFor(tag, file) {
    const clean = String(tag == null ? '' : tag).trim();
    if (!/^v?\d+(\.\d+){0,3}$/.test(clean)) return '';
    const name = String(file || UPDATE_FILE);
    return 'https://github.com/ezurinho/discord-spammer/releases/download/' + clean + '/' + name;
  }

  // SHA256SUMS.txt sits next to the script in the same release or branch.
  function sumsUrlFor(url) {
    const text = httpsUrl(url);
    if (!text) return '';
    const match = /^(https:\/\/[^?#]+)\/[^/?#]+(?:[?#].*)?$/i.exec(text);
    return match ? match[1] + '/SHA256SUMS.txt' : '';
  }

  async function readUpdate(source, current, options) {
    const opts = options || {};
    const local = parseUpdateMeta(source, current);
    const url = opts.updateURL || local.updateURL;
    // The release API is the primary source. Release asset links
    // (github.com/.../releases/latest/download/...) carry no CORS header, so a
    // plain browser fetch fails there; api.github.com sends `*`. The @updateURL
    // (the release .meta.js file) stays as the fallback and works through GM.
    let apiError = '';
    if (opts.api !== false) {
      const readLatest = typeof opts.fetchLatest === 'function' ? opts.fetchLatest : fetchLatest;
      try {
        const release = await readLatest({ ...opts, timeoutMs: Number(opts.timeoutMs) || 6000 });
        const latest = String(release.version || String(release.tag || '').replace(/^v/i, '')).trim();
        const newer = Boolean(latest) && compareVersions(current, latest) < 0;
        const assetUrl = httpsUrl(release.assetUrl) || releaseAssetUrlFor(release.tag, UPDATE_FILE);
        const sumsUrl = httpsUrl(release.sumsUrl) || sumsUrlFor(assetUrl);
        return {
          ok: true,
          via: 'api',
          url: assetUrl || url,
          downloadURL: assetUrl || url,
          local,
          latest,
          newer,
          notes: release.notes || '',
          digest: release.digest || '',
          sumsUrl,
          tag: release.tag || '',
          releaseUrl: release.url || '',
        };
      } catch (error) {
        apiError = error && error.message ? error.message : 'release check failed';
      }
    }
    if (!url) return { ok: false, error: apiError || 'The script has no @updateURL.', local };
    try {
      const text = await updateText(url, opts);
      const remote = parseUpdateMeta(text, current);
      const downloadURL = remote.downloadURL || url;
      return {
        ok: true,
        via: 'raw',
        url,
        local,
        latest: remote.version,
        newer: remote.newer,
        downloadURL,
        notes: '',
        digest: '',
        sumsUrl: sumsUrlFor(downloadURL),
        text,
      };
    } catch (error) {
      return {
        ok: false,
        error: error && error.message ? error.message : (apiError || 'Update check failed.'),
        local,
        url,
      };
    }
  }

  // One short line from a release body: the first line that has words in it,
  // with markdown marks removed so the update bar can show it as plain text.
  function firstNote(body) {
    for (const raw of String(body || '').split(/\r?\n/)) {
      const line = raw
        .replace(/^#+\s*/, '')
        .replace(/^[-*]\s*/, '')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/[*_`]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (line) return line.slice(0, 120);
    }
    return '';
  }

  function latestFromJson(data) {
    if (!data || !data.tag_name) throw new Error('GitHub returned no tag');
    const tag = String(data.tag_name).trim();
    const version = tag.replace(/^v/i, '');
    const assets = Array.isArray(data.assets) ? data.assets : [];
    const script = assets.find((asset) => asset && asset.name === UPDATE_FILE) || null;
    const sums = assets.find((asset) => asset && asset.name === 'SHA256SUMS.txt') || null;
    return {
      tag,
      version,
      url: httpsUrl(data.html_url),
      assetUrl: script ? httpsUrl(script.browser_download_url) : '',
      sumsUrl: sums ? httpsUrl(sums.browser_download_url) : '',
      digest: script && script.digest ? String(script.digest) : '',
      body: String(data.body || ''),
      notes: firstNote(data.body),
      checkedAt: new Date().toISOString(),
      at: Date.now(),
    };
  }

  // SHA-256 of a text and a SHA256SUMS.txt lookup. The download button is a
  // plain link, so the check runs on files read as text (the meta, a changelog
  // or a copy pasted into the panel). Pure helpers, no network.
  function sha256Hex(text, opts) {
    const options = opts || {};
    const subtle = options.subtle
      || (typeof crypto !== 'undefined' && crypto.subtle ? crypto.subtle : null);
    if (!subtle || typeof TextEncoder !== 'function') return Promise.reject(new Error('SHA-256 is not available.'));
    return subtle.digest('SHA-256', new TextEncoder().encode(String(text == null ? '' : text))).then((buffer) => {
      const bytes = new Uint8Array(buffer);
      let out = '';
      for (let i = 0; i < bytes.length; i += 1) out += bytes[i].toString(16).padStart(2, '0');
      return out;
    });
  }

  function checksumFor(sumsText, filename) {
    const name = String(filename || '').replace(/^.*[\\/]/, '');
    if (!name) return '';
    for (const line of String(sumsText || '').replace(/\r\n/g, '\n').split('\n')) {
      const match = /^([0-9a-fA-F]{64})\s+[* ]?(.+?)\s*$/.exec(line.trim());
      if (match && match[2] === name) return match[1].toLowerCase();
    }
    return '';
  }

  function verifyChecksum(text, sumsText, filename, opts) {
    const expected = checksumFor(sumsText, filename);
    if (!expected) return Promise.resolve({ ok: false, expected: '', actual: '', error: 'no checksum for ' + filename });
    return sha256Hex(text, opts).then((actual) => ({
      ok: actual === expected,
      expected,
      actual,
      error: actual === expected ? '' : 'checksum mismatch',
    }));
  }

  function fetchLatest(options) {
    const opts = options || {};
    const url = 'https://api.github.com/repos/ezurinho/discord-spammer/releases/latest';
    const GM = opts.GM || (typeof globalThis !== 'undefined' ? globalThis.GM : null);
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    const timeoutMs = Number(opts.timeoutMs) || 4000;

    if (GM && typeof GM.xmlHttpRequest === 'function') {
      return new Promise((resolve, reject) => {
        GM.xmlHttpRequest({
          method: 'GET',
          url,
          headers: { accept: 'application/vnd.github+json' },
          timeout: timeoutMs,
          onload(response) {
            try {
              if (response.status < 200 || response.status >= 300) throw new Error('GitHub returned ' + response.status);
              resolve(latestFromJson(JSON.parse(response.responseText)));
            } catch (error) {
              reject(error);
            }
          },
          onerror() { reject(new Error('release check failed')); },
          ontimeout() { reject(new Error('GitHub check timed out')); },
        });
      });
    }
    if (!fetchImpl) return Promise.reject(new Error('fetch is not available'));
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => {
      if (controller) controller.abort();
    }, timeoutMs);
    return fetchImpl(url, {
      headers: { accept: 'application/vnd.github+json' },
      cache: 'no-store',
      signal: controller ? controller.signal : undefined,
    }).then(async (response) => {
      if (!response.ok) throw new Error('GitHub returned ' + response.status);
      return latestFromJson(await response.json());
    }).catch((error) => {
      throw new Error(error && error.message ? error.message : 'release check failed');
    }).finally(() => clearTimeout(timer));
  }

  // Verified install. The bar fetches the new script itself in Range chunks
  // with retries and compares the SHA-256 with the digest GitHub publishes for
  // the release asset (or SHA256SUMS.txt) before Tampermonkey sees it. No
  // hash, no install. The bytes are kept as bytes until the end: the script
  // has non-ASCII text, so a string length is not a byte offset.
  const UPDATE_FILE = 'discord-spammer.user.js';
  const UPDATE_CHUNK = 64 * 1024;
  const UPDATE_MAX_BYTES = 4 * 1024 * 1024;

  function digestHex(value) {
    const raw = String(value == null ? '' : value).trim();
    const match = /^sha256:([0-9a-f]{64})$/i.exec(raw) || /^([0-9a-f]{64})$/i.exec(raw);
    return match ? match[1].toLowerCase() : '';
  }

  function headerValue(headers, name) {
    const match = new RegExp('^' + name + ':\\s*(.+)$', 'mi').exec(String(headers || ''));
    return match ? match[1].trim() : '';
  }

  function totalFromContentRange(value) {
    const match = /\/(\d+)\s*$/.exec(String(value || ''));
    return match ? Number(match[1]) : 0;
  }

  function responseBytes(response) {
    const value = response && response.response;
    if (value instanceof Uint8Array) return value;
    if (typeof ArrayBuffer !== 'undefined' && value instanceof ArrayBuffer) return new Uint8Array(value);
    if (typeof ArrayBuffer !== 'undefined' && value && value.buffer instanceof ArrayBuffer && typeof value.byteLength === 'number') {
      return new Uint8Array(value.buffer, value.byteOffset || 0, value.byteLength);
    }
    return null;
  }

  function decodeBytes(chunks, decoder) {
    let total = 0;
    for (const chunk of chunks) total += chunk.length;
    const all = new Uint8Array(total);
    let at = 0;
    for (const chunk of chunks) {
      all.set(chunk, at);
      at += chunk.length;
    }
    if (decoder) return decoder.decode(all);
    let out = '';
    for (let i = 0; i < all.length; i += 1) out += String.fromCharCode(all[i]);
    return out;
  }

  function defaultGet(url, headers, timeoutMs) {
    const GM = typeof globalThis !== 'undefined' ? globalThis.GM : null;
    if (GM && typeof GM.xmlHttpRequest === 'function') {
      return new Promise((resolve, reject) => {
        GM.xmlHttpRequest({
          method: 'GET',
          url,
          headers: headers || {},
          timeout: timeoutMs || 15000,
          responseType: 'arraybuffer',
          onload(response) {
            const bytes = responseBytes(response);
            resolve({
              status: Number(response.status) || 0,
              bytes: bytes || undefined,
              text: bytes ? '' : String(response.responseText == null ? '' : response.responseText),
              headers: response.responseHeaders || '',
            });
          },
          onerror() { reject(new Error('Download failed.')); },
          ontimeout() { reject(new Error('Download timed out.')); },
        });
      });
    }
    if (typeof fetch !== 'function') return Promise.reject(new Error('fetch is not available.'));
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => { if (controller) controller.abort(); }, timeoutMs || 15000);
    return fetch(url, {
      headers: headers || {},
      cache: 'no-store',
      signal: controller ? controller.signal : undefined,
    }).then(async (response) => {
      const lines = [];
      if (response.headers && typeof response.headers.forEach === 'function') {
        response.headers.forEach((value, key) => lines.push(key + ': ' + value));
      }
      const buffer = await response.arrayBuffer();
      return { status: response.status, bytes: new Uint8Array(buffer), headers: lines.join('\r\n') };
    }).finally(() => clearTimeout(timer));
  }

  // Downloads the file in byte Range chunks. A failed chunk is retried with a
  // short wait. A server that ignores Range (200) returns the whole body at
  // once. The body is capped so a bad server cannot fill memory.
  async function downloadRange(url, opts) {
    const options = opts || {};
    const get = typeof options.get === 'function' ? options.get : defaultGet;
    const chunkSize = Math.max(1, Number(options.chunkSize) || UPDATE_CHUNK);
    const retries = Math.max(0, Math.min(5, Number(options.retries) || 0));
    const retryMs = Number(options.retryMs) == null ? 60 : Math.max(0, Number(options.retryMs));
    const timeoutMs = Number(options.timeoutMs) || 15000;
    const maxBytes = Math.max(1, Number(options.maxBytes) || UPDATE_MAX_BYTES);
    const wait = () => new Promise((resolve) => setTimeout(resolve, retryMs));
    const encoder = typeof TextEncoder === 'function' ? new TextEncoder() : null;
    const decoder = typeof TextDecoder === 'function' ? new TextDecoder('utf-8') : null;
    const chunks = [];
    let byteLength = 0;
    for (let guard = 0; guard < 4096; guard += 1) {
      const start = byteLength;
      const end = start + chunkSize - 1;
      let response = null;
      let left = retries;
      for (;;) {
        try {
          response = await get(url, { Range: 'bytes=' + start + '-' + end }, timeoutMs);
          if (response.status === 416) return decodeBytes(chunks, decoder);
          if (response.status < 200 || response.status >= 300) throw new Error('Download returned ' + response.status + '.');
          break;
        } catch (error) {
          if (left <= 0) throw error;
          left -= 1;
          await wait();
        }
      }
      const raw = response.bytes instanceof Uint8Array
        ? response.bytes
        : (response.bytes instanceof ArrayBuffer ? new Uint8Array(response.bytes) : null);
      const bodyText = String(response.text == null ? '' : response.text);
      const body = raw || (encoder ? encoder.encode(bodyText) : null);
      const size = body ? body.length : bodyText.length;
      if (size > maxBytes || byteLength + size > maxBytes) throw new Error('Download is too large.');
      if (response.status !== 206) {
        return raw ? decodeBytes([raw], decoder) : bodyText;
      }
      if (body) {
        chunks.push(body);
        byteLength += body.length;
      } else {
        byteLength += bodyText.length;
      }
      const total = totalFromContentRange(headerValue(response.headers, 'Content-Range'));
      if (!size || (total && byteLength >= total) || size < chunkSize) {
        return decodeBytes(chunks, decoder);
      }
    }
    return decodeBytes(chunks, decoder);
  }

  function scriptVersion(text) {
    const match = /^\/\/\s*@version\s+(\S+)\s*$/m.exec(String(text == null ? '' : text));
    return match ? match[1].replace(/^v/i, '') : '';
  }

  // A release asset must be a full userscript, not a metadata-only .meta.js
  // file or an HTML error page that happens to carry a version line.
  function isFullUserscript(text) {
    const raw = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    if (!/^\/\/ ==UserScript==/.test(raw)) return false;
    const end = raw.indexOf('// ==/UserScript==');
    if (end < 0) return false;
    return raw.slice(end + '// ==/UserScript=='.length).trim().length > 0;
  }

  // Fetches the new script text, checks its SHA-256 against the expected
  // digest and retries the whole download once when the hash does not match.
  // When the release names a version, the file must carry that version and be
  // a full userscript. An absent or wrong hash returns ok:false and nothing is
  // handed over.
  async function downloadUpdate(info, opts) {
    const options = opts || {};
    const url = httpsUrl(info && (info.downloadURL || info.url));
    if (!url) {
      const raw = info && (info.downloadURL || info.url);
      return { ok: false, text: '', sha256: '', expected: '', error: raw ? 'download URL is not HTTPS' : 'no download URL', attempts: 0 };
    }
    const get = typeof options.get === 'function' ? options.get : defaultGet;
    let expected = digestHex(info && info.digest);
    const sumsUrl = httpsUrl(info && info.sumsUrl);
    if (info && info.sumsUrl && !sumsUrl) {
      return { ok: false, text: '', sha256: '', expected, error: 'checksum URL is not HTTPS', attempts: 0 };
    }
    if (sumsUrl) {
      try {
        const sums = await downloadRange(sumsUrl, { ...options, get });
        const fromSums = digestHex(checksumFor(sums, UPDATE_FILE));
        if (fromSums && expected && fromSums !== expected) {
          return { ok: false, text: '', sha256: '', expected, error: 'release digest and SHA256SUMS.txt do not match', attempts: 0 };
        }
        if (!expected) expected = fromSums;
      } catch (error) {
        if (!expected) {
          return {
            ok: false, text: '', sha256: '', expected: '',
            error: error && error.message ? error.message : 'checksum download failed',
            attempts: 0,
          };
        }
      }
    }
    if (!expected) {
      return { ok: false, text: '', sha256: '', expected: '', error: 'no published SHA-256 for this release', attempts: 0 };
    }
    const wanted = String(info && info.latest || '').trim().replace(/^v/i, '');
    const maxAttempts = Math.max(1, Math.min(4, Number(options.attempts) || 2));
    const retryMs = Number(options.retryMs) == null ? 60 : Math.max(0, Number(options.retryMs));
    let actual = '';
    let lastError = '';
    let attempts = 0;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      attempts = attempt;
      try {
        const text = await downloadRange(url, options);
        actual = await sha256Hex(text, options);
        if (actual !== expected) {
          lastError = 'checksum mismatch';
        } else {
          const fileVersion = scriptVersion(text);
          if (wanted && !isFullUserscript(text)) {
            return { ok: false, text: '', sha256: actual, expected, error: 'downloaded file is not a full userscript', attempts };
          }
          if (wanted && fileVersion !== wanted) {
            return {
              ok: false, text: '', sha256: actual, expected,
              error: 'version mismatch: release says ' + wanted + ', file says ' + (fileVersion || 'none'),
              attempts,
            };
          }
          return { ok: true, text, sha256: actual, expected, version: fileVersion, error: '', attempts };
        }
      } catch (error) {
        lastError = error && error.message ? error.message : 'download failed';
      }
      if (attempt < maxAttempts) await new Promise((resolve) => setTimeout(resolve, retryMs));
    }
    return { ok: false, text: '', sha256: actual, expected, error: lastError, attempts };
  }

  function explainError(message) {
    const text = String(message || '');
    if (!text) return '';
    if (/direct message/i.test(text)) return 'Open a server channel. The panel blocks DMs.';
    if (/clear|did not send/i.test(text)) return 'Clear the draft in Discord and check the send permission.';
    if (/message box|composer/i.test(text)) return 'Open a channel and click its message box.';
    if (/slowmode|rate limit|too fast/i.test(text)) return 'Wait for slowmode or the rate limit, then start again.';
    if (/channel changed|run stopped/i.test(text)) return 'Keep the same channel open for the whole run.';
    return 'Read the log. Fix the cause, then run the check again.';
  }

  function buildReport(input) {
    const data = input || {};
    const version = String(data.version || '0.0.0');
    const latest = data.latest || null;
    const config = data.config || { messages: [], maxSends: 0, dryRun: true };
    const channel = data.channel || { label: 'no channel', direct: false };
    const messages = Array.isArray(config.messages) ? config.messages : [];
    const rows = [];

    rows.push({
      key: 'version',
      label: 'Installed script',
      value: 'v' + version,
      detail: data.userscript ? 'Host: ' + data.userscript : 'Version from the userscript header.',
      state: 'ok',
    });

    if (!latest || !latest.tag) {
      rows.push({
        key: 'release',
        label: 'Newer release',
        value: 'not checked',
        detail: latest && latest.error ? 'Last check failed: ' + latest.error : 'Press Run check to ask GitHub.',
        state: 'warn',
      });
    } else {
      const delta = compareVersions(version, latest.tag);
      rows.push({
        key: 'release',
        label: 'Newer release',
        value: delta < 0 ? latest.tag + ' available' : delta === 0 ? 'up to date' : 'local build ahead',
        detail: delta < 0
          ? 'Open the raw install URL to update. The setup check never writes files.'
          : 'Latest published tag: ' + latest.tag + '.',
        state: delta < 0 ? 'warn' : 'ok',
      });
    }

    const browser = browserLabel(data.browser && data.browser.ua);
    rows.push({
      key: 'browser',
      label: 'Browser and userscript host',
      value: browser,
      detail: data.userscript || 'Tampermonkey or another userscript host.',
      state: browser === 'Not reported' ? 'warn' : 'ok',
    });

    const mount = data.mount === 'light' ? 'light' : 'shadow';
    rows.push({
      key: 'mount',
      label: 'Panel mount',
      value: mount === 'light' ? 'light DOM' : 'shadow DOM',
      detail: mount === 'light'
        ? 'The panel uses a normal container with prefixed CSS. This is the main mount.'
        : 'Optional. The window guard and the shadow shell guard are active.',
      state: 'ok',
    });

    const storage = data.storage || null;
    rows.push({
      key: 'storage',
      label: 'Browser storage',
      value: storage == null ? 'not checked' : storage.ok ? 'writable' : 'blocked',
      detail: storage == null
        ? 'Press Run check to test where settings and the token are saved.'
        : storage.ok
          ? 'The panel can save settings and the token in this browser.'
          : 'The panel cannot save settings. ' + (storage.error || 'Browser storage is blocked.'),
      state: storage == null ? 'info' : storage.ok ? 'ok' : 'bad',
    });

    const presets = data.presets || null;
    rows.push({
      key: 'presets',
      label: 'Preset data',
      value: presets ? presets.count + ' pieces' : 'not checked',
      detail: presets
        ? (Number(presets.maxWidth) <= 40
          ? 'Every line is 40 columns or fewer.'
          : 'One piece is ' + Number(presets.maxWidth) + ' columns wide. It may clip in the panel.')
        : 'Press Run check to count the built-in pieces.',
      state: presets
        ? (Number(presets.count) >= 30 && Number(presets.count) <= 40 && Number(presets.maxWidth) <= 40 ? 'ok' : 'bad')
        : 'info',
    });

    const update = data.update || null;
    const updateUrl = update && update.url ? String(update.url) : '';
    rows.push({
      key: 'update',
      label: 'Update source',
      value: !update ? 'not checked' : updateUrl ? 'set' : 'missing',
      detail: !update
        ? 'Press Run check to read the @updateURL from the panel.'
        : updateUrl
          ? (updateUrl.startsWith('https://') ? 'The update check reads this HTTPS URL.' : 'The update URL is not HTTPS.')
          : 'The script header has no @updateURL.',
      state: !update ? 'info' : !updateUrl ? 'bad' : updateUrl.startsWith('https://') ? 'ok' : 'warn',
    });

    const access = data.api || {};
    const webhookMode = access.mode === 'webhook';
    rows.push({
      key: 'account',
      label: 'API access',
      value: webhookMode
        ? (access.webhookOk ? 'webhook saved' : access.webhook ? 'bad webhook URL' : 'no webhook')
        : access.direct
          ? 'direct message'
          : access.hasToken
            ? (access.channelId ? 'token saved' : 'no channel ID')
            : 'no token',
      detail: webhookMode
        ? (access.webhookOk
          ? 'The webhook URL stays in this browser and is never logged. A webhook sends without your token.'
          : 'Add a valid webhook URL in Compose. A run cannot start without it.')
        : access.direct
          ? 'Direct messages are blocked.'
          : access.hasToken
            ? 'The token stays in this browser and is never logged.'
            : 'Add a token in Compose. A run cannot start without it.',
      state: webhookMode
        ? (access.webhookOk ? 'ok' : 'bad')
        : (access.direct || !access.hasToken || !access.channelId ? 'bad' : 'ok'),
    });

    const user = access.user || null;
    rows.push({
      key: 'tokenAccount',
      label: 'Token account',
      value: webhookMode ? 'not used' : (!user ? 'not checked' : user.ok ? '@' + (user.username || user.id) : 'check failed'),
      detail: webhookMode
        ? 'Webhook mode sends without a token. Switch to token mode to check an account.'
        : !user
          ? 'Press Check token in Compose to read the account name.'
          : user.ok
            ? 'The token belongs to @' + (user.username || user.id) + ' (ID ' + user.id + ').'
              + (user.bot ? ' This is a bot account.' : '')
            : (user.error || 'Press Check token to try again.'),
      state: webhookMode ? 'info' : (!user ? 'info' : user.ok ? (user.bot ? 'warn' : 'ok') : 'bad'),
    });

    const apiChannel = access.name
      ? '#' + access.name
      : access.channelId
        ? 'channel ' + String(access.channelId).slice(-6)
        : '';
    const slowmode = Math.max(0, Math.round(Number(access.slowmode) || 0));
    const legitDelay = Math.max(1, Math.round(Number(config.legitDelay) || 0));
    const slowShort = slowmode > 0 && config.paceMode !== 'rage' && legitDelay < slowmode;
    const channels = Math.max(0, Math.round(Number(access.channels) || 0));
    const blocked = access.direct
      ? 'Direct messages are blocked by design.'
      : (access.blocked || '');
    const typeName = access.typeName && access.typeName !== 'text' ? access.typeName : '';
    const webhookLabel = access.webhookName ? 'webhook "' + access.webhookName + '"' : 'webhook';
    rows.push({
      key: 'channel',
      label: 'Send channel',
      value: webhookMode
        ? (access.webhookOk ? webhookLabel : 'no webhook')
        : access.direct
          ? 'direct message'
          : blocked
            ? 'blocked channel type'
            : channels > 1
              ? channels + ' channels'
              : apiChannel || channel.label || 'no channel',
      detail: webhookMode
        ? (access.webhookOk
          ? 'The webhook sends to its own channel'
            + (access.webhookChannelId ? ' (' + access.webhookChannelId + ')' : '')
            + '. Press Check webhook in Compose to read its name.'
          : 'Add a valid webhook URL in Compose before a run.')
        : blocked
          ? blocked
          : access.channelId
            ? 'The API run sends to this channel even when it is not open.'
              + (typeName ? ' Channel type: ' + typeName + '.' : '')
              + (access.nsfw ? ' NSFW channel.' : '')
              + (channels > 1 ? ' Each send rotates to the next of the ' + channels + ' channels.' : '')
              + (slowmode ? ' Slowmode ' + slowmode + ' s.' : '')
              + (slowShort ? ' Legit delay is ' + legitDelay + ' s; raise it or use Rage.' : '')
            : 'Add a channel ID in Compose before a run.',
      state: webhookMode
        ? (access.webhookOk ? 'ok' : 'bad')
        : (access.direct || blocked || !access.channelId ? 'bad' : slowShort ? 'warn' : 'ok'),
    });

    const board = data.queue || null;
    rows.push({
      key: 'messages',
      label: 'Queue data',
      value: messages.length ? messages.length + ' ready' : 'no messages',
      detail: messages.length
        ? (board ? board.count + ' lines · ' + board.totalChars + ' chars · ' + (board.warnings ? board.warnings + ' long' : 'no long lines') + '. ' : '')
          + 'Run limit ' + Number(config.maxSends || 0) + '; ' + (config.dryRun ? 'dry run is on.' : 'live send is on.')
        : 'Add at least one message in Compose.',
      state: messages.length ? 'ok' : 'bad',
    });

    const repeats = data.repeats || null;
    rows.push({
      key: 'repeats',
      label: 'Queue repeats',
      value: repeats ? repeats.label : 'not checked',
      detail: repeats
        ? repeats.detail + ' A repeated line sends the same message twice.'
        : 'Open the panel or add a message to count repeats.',
      state: !repeats ? 'info' : repeats.count ? 'warn' : 'ok',
    });

    const budget = data.budget || null;
    rows.push({
      key: 'budget',
      label: 'Queue budget',
      value: budget ? budget.count + ' queued · ' + (budget.limit > 0 ? 'limit ' + budget.limit : 'no limit') : 'not measured',
      detail: budget
        ? 'Plan peak ' + budget.peak + ' per minute · ' + budget.label + '. ' + budget.detail
        : 'Open the panel or add a message to see the queue budget.',
      state: !budget ? 'info' : budget.state === 'over' || budget.state === 'hot' ? 'warn' : 'ok',
    });

    const nextUp = data.nextUp || null;
    rows.push({
      key: 'nextUp',
      label: 'Next up',
      value: nextUp && nextUp.hasNext ? nextUp.chars + ' chars · line ' + nextUp.index + '/' + nextUp.count : 'no next message',
      detail: nextUp && nextUp.hasNext
        ? 'Pass ' + nextUp.passLabel + '. Starts with: ' + nextUp.text.slice(0, 80).replace(/\s+/g, ' ')
        : 'Add one message per line in Compose. The preview never includes the token.',
      state: nextUp && nextUp.hasNext ? 'ok' : 'info',
    });

    const receipt = data.receipt || null;
    rows.push({
      key: 'receipt',
      label: 'Last run',
      value: receipt && receipt.hasRun ? receipt.sent + ' sent · ' + receipt.failed + ' failed' : 'no run yet',
      detail: receipt && receipt.hasRun
        ? receipt.label + ' · ' + (receipt.dryRun ? 'dry run' : 'live send') + ' · ' + receipt.reason + ' Copy the receipt from the run deck.'
        : 'Start a dry run. The run receipt appears after the run and never includes the token.',
      state: !receipt || !receipt.hasRun ? 'info' : (receipt.failed || receipt.outcome === 'error') ? 'warn' : 'ok',
    });

    const pace = data.pace || null;
    rows.push({
      key: 'pace',
      label: 'Send pace',
      value: pace ? pace.count + ' in 60s' : 'not measured',
      detail: pace
        ? (Number(pace.planPeak) > 0 ? 'Plan peak ' + Number(pace.planPeak) + ' per minute. ' : '')
          + 'Local soft cap ' + (pace.cap || 20) + ' per minute; it is not a Discord limit. '
          + (pace.level === 'high' ? 'Slow the queue down.' : 'Pace is under the cap.')
        : 'Open the panel to measure the last minute.',
      state: !pace ? 'info' : pace.level === 'high' ? 'warn' : 'ok',
    });

    rows.push({
      key: 'mode',
      label: 'Safety mode',
      value: config.dryRun ? 'dry run' : 'live send',
      detail: (config.dryRun
        ? 'Messages fill the box and clear. Nothing is sent.'
        : 'Live send is on. A run writes to the open channel.')
        + (config.noPings ? ' No pings is on.' : '')
        + (config.silent ? ' Silent send is on.' : '')
        + (config.crosspost ? ' Publish announcement is on.' : '')
        + (config.deleteAfter ? ' Delete after send is on (' + config.deleteAfter + ' s).' : ''),
      state: config.dryRun ? 'ok' : 'warn',
    });

    const errorText = data.lastError && (data.lastError.message || data.lastError);
    const cause = data.lastError && data.lastError.cause
      ? data.lastError.cause
      : explainError(errorText);
    rows.push({
      key: 'error',
      label: 'Last error',
      value: errorText ? String(errorText) : 'none',
      detail: errorText ? cause : 'No error recorded in this panel session.',
      state: errorText ? 'warn' : 'ok',
    });

    const ok = rows.filter((row) => row.state === 'ok').length;
    const warnings = rows.filter((row) => row.state === 'warn' || row.state === 'bad').length;
    const issue = rows.find((row) => row.state === 'bad') || rows.find((row) => row.state === 'warn');
    return {
      version,
      rows,
      ok,
      warnings,
      summary: ok + ' ok · ' + warnings + ' to review',
      nextStep: issue ? issue.label + ': ' + issue.detail : 'All checks passed. Keep dry run on until the test channel is ready.',
      checkedAt: new Date().toISOString(),
    };
  }

  return {
    compareVersions,
    metaValue,
    parseUpdateMeta,
    // The panel reads the changelog entry of the offered version through
    // updateText; it was documented in the tests but never exported.
    updateText,
    readUpdate,
    browserLabel,
    explainError,
    buildReport,
    latestFromJson,
    fetchLatest,
    firstNote,
    sha256Hex,
    checksumFor,
    verifyChecksum,
    UPDATE_FILE,
    UPDATE_CHUNK,
    UPDATE_MAX_BYTES,
    digestHex,
    httpsUrl,
    releaseAssetUrlFor,
    sumsUrlFor,
    scriptVersion,
    isFullUserscript,
    downloadRange,
    downloadUpdate,
  };
});
