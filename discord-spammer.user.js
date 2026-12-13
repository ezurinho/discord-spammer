// ==UserScript==
// @name         Discord Spammer
// @namespace    https://github.com/ezurinho/discord-spammer
// @version      1.1.2
// @description  Queue and send chat messages from a small panel. Dry run is on by default.
// @author       ezurinho
// @match        https://discord.com/channels/*
// @match        https://ptb.discord.com/channels/*
// @match        https://canary.discord.com/channels/*
// @run-at       document-idle
// @grant        GM.xmlHttpRequest
// @connect      api.github.com
// @homepageURL  https://github.com/ezurinho/discord-spammer
// @supportURL   https://github.com/ezurinho/discord-spammer/issues
// @updateURL    https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js
// @downloadURL  https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js
// @license      MIT
// ==/UserScript==
/*
 * Discord Spammer 1.1.2
 * made by ezur
 * MIT. No tokens. One on-demand GitHub release check. The page DOM otherwise.
 */
(function () {
  'use strict';
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.DS_CORE = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const LIMITS = {
    minGap: 3,
    maxGap: 3600,
    maxMessages: 50,
    maxLength: 2000,
    maxRepeat: 50,
    hardCap: 200,
    minTyping: 120,
    maxTyping: 5000,
  };

  const MODES = ['sequence', 'shuffle', 'random'];
  const THEMES = ['paper', 'night', 'mint'];

  const DEFAULTS = {
    messages: ['Hello chat.', 'This is a test message.', 'Dry run is on.'],
    mode: 'sequence',
    repeat: 1,
    maxSends: 30,
    minGap: 10,
    maxGap: 18,
    typing: true,
    typeMin: 450,
    typeMax: 1300,
    breakEvery: 8,
    breakFor: 45,
    startDelay: 0,
    dryRun: true,
    holdHidden: true,
    sound: false,
    theme: 'paper',
    minimized: false,
  };

  function clamp(value, low, high) {
    const n = Number(value);
    if (!Number.isFinite(n)) return low;
    return Math.min(high, Math.max(low, n));
  }

  function trimNumber(value, low, high, fallback) {
    if (value === '' || value == null) return fallback;
    return Math.round(clamp(value, low, high));
  }

  function parseMessages(text) {
    const lines = String(text == null ? '' : text)
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (!lines.length) throw new Error('Add at least one message.');
    if (lines.length > LIMITS.maxMessages) {
      throw new Error('Use ' + LIMITS.maxMessages + ' messages or fewer.');
    }
    for (const line of lines) {
      if (line.length > LIMITS.maxLength) {
        throw new Error('A message is longer than ' + LIMITS.maxLength + ' characters.');
      }
    }
    return lines;
  }

  function stripMassMentions(text) {
    return String(text).replace(/@(everyone|here)\b/gi, '@ $1');
  }

  function normalizeConfig(raw) {
    const value = raw && typeof raw === 'object' ? raw : {};
    const gap = trimNumber(value.minGap, LIMITS.minGap, LIMITS.maxGap, DEFAULTS.minGap);
    const maxGap = trimNumber(value.maxGap, gap, LIMITS.maxGap, Math.max(gap, DEFAULTS.maxGap));
    const typeMin = trimNumber(value.typeMin, LIMITS.minTyping, LIMITS.maxTyping, DEFAULTS.typeMin);
    const typeMax = trimNumber(value.typeMax, typeMin, LIMITS.maxTyping, Math.max(typeMin, DEFAULTS.typeMax));
    let messages = DEFAULTS.messages;
    try {
      messages = parseMessages(Array.isArray(value.messages) ? value.messages.join('\n') : value.messages);
    } catch (_) {
      messages = DEFAULTS.messages;
    }
    return {
      messages,
      mode: MODES.includes(value.mode) ? value.mode : DEFAULTS.mode,
      repeat: trimNumber(value.repeat, 1, LIMITS.maxRepeat, DEFAULTS.repeat),
      maxSends: trimNumber(value.maxSends, 1, LIMITS.hardCap, DEFAULTS.maxSends),
      minGap: gap,
      maxGap,
      typing: value.typing !== false,
      typeMin,
      typeMax,
      breakEvery: trimNumber(value.breakEvery, 0, 100, DEFAULTS.breakEvery),
      breakFor: trimNumber(value.breakFor, 0, 3600, DEFAULTS.breakFor),
      startDelay: trimNumber(value.startDelay, 0, 3600, DEFAULTS.startDelay),
      dryRun: value.dryRun !== false,
      holdHidden: value.holdHidden !== false,
      sound: value.sound === true,
      theme: THEMES.includes(value.theme) ? value.theme : DEFAULTS.theme,
      minimized: value.minimized === true,
    };
  }

  function normalizeText(text) {
    return String(text == null ? '' : text)
      .replace(/\r?\n/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function pick(list, random) {
    if (!list.length) return '';
    return list[Math.floor(random() * list.length) % list.length];
  }

  function renderTemplate(text, context, random) {
    const ctx = context || {};
    const rnd = typeof random === 'function' ? random : Math.random;
    const now = ctx.now instanceof Date ? ctx.now : new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const values = {
      n: String((ctx.index || 0) + 1),
      i: String(ctx.index || 0),
      total: String(ctx.total || 0),
      cycle: String((ctx.cycle || 0) + 1),
      time: pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds()),
      date: now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()),
      random: String(Math.floor(rnd() * 9000) + 1000),
    };
    return String(text).replace(/\{([a-z]+)(?::([^}]+))?\}/gi, (whole, name, arg) => {
      const key = String(name).toLowerCase();
      if (key === 'pick' && arg) return pick(arg.split('|'), rnd).trim();
      return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : whole;
    });
  }

  function shuffled(list, random) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function buildQueue(config, random) {
    const cfg = normalizeConfig(config);
    const rnd = typeof random === 'function' ? random : Math.random;
    const queue = [];
    for (let cycle = 0; cycle < cfg.repeat; cycle += 1) {
      let order;
      if (cfg.mode === 'shuffle') order = shuffled(cfg.messages, rnd);
      else if (cfg.mode === 'random') {
        order = Array.from({ length: cfg.messages.length }, () => pick(cfg.messages, rnd));
      } else order = cfg.messages.slice();
      for (const text of order) {
        queue.push({ text: stripMassMentions(text), cycle, slot: queue.length });
        if (queue.length >= Math.min(cfg.maxSends, LIMITS.hardCap)) return queue;
      }
    }
    return queue;
  }

  function nextGap(config, sentCount, random) {
    const cfg = normalizeConfig(config);
    const rnd = typeof random === 'function' ? random : Math.random;
    const base = cfg.minGap + rnd() * Math.max(0, cfg.maxGap - cfg.minGap);
    const sent = Number(sentCount) || 0;
    const rest = cfg.breakEvery > 0 && sent > 0 && sent % cfg.breakEvery === 0 ? cfg.breakFor : 0;
    return Math.round((base + rest) * 1000);
  }

  function estimateSeconds(config, count) {
    const cfg = normalizeConfig(config);
    const sends = Math.max(0, Number(count) || 0);
    if (!sends) return 0;
    const gap = (cfg.minGap + cfg.maxGap) / 2;
    const typing = cfg.typing ? (cfg.typeMin + cfg.typeMax) / 2000 : 0;
    const breaks = cfg.breakEvery ? Math.floor((sends - 1) / cfg.breakEvery) * cfg.breakFor : 0;
    return Math.round((sends - 1) * (gap + typing) + breaks);
  }

  function formatDuration(totalSeconds) {
    const seconds = Math.max(0, Math.round(Number(totalSeconds) || 0));
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const rest = seconds % 60;
    if (hours) return hours + 'h ' + String(minutes).padStart(2, '0') + 'm';
    if (minutes) return minutes + 'm ' + String(rest).padStart(2, '0') + 's';
    return rest + 's';
  }

  function cadenceStats(times, limit) {
    const max = Math.max(2, Math.min(24, Number(limit) || 12));
    const clean = (Array.isArray(times) ? times : [])
      .map((time) => Number(time))
      .filter((time) => Number.isFinite(time) && time > 0)
      .slice(-(max + 1));
    const gaps = [];
    for (let i = 1; i < clean.length; i += 1) {
      const gap = clean[i] - clean[i - 1];
      if (gap > 0) gaps.push(gap);
    }
    const average = gaps.length ? gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length : 0;
    const peak = gaps.length ? Math.max(...gaps) : 0;
    const low = gaps.length ? Math.min(...gaps) : 0;
    const last = gaps.length ? gaps[gaps.length - 1] : 0;
    const bars = gaps.map((gap) => ({
      ms: gap,
      height: peak ? Math.max(3, Math.round((gap / peak) * 28)) : 3,
      label: (gap / 1000).toFixed(1) + 's',
    }));
    return {
      gaps,
      average,
      peak,
      low,
      last,
      bars,
      label: gaps.length
        ? 'Avg ' + (average / 1000).toFixed(1) + 's · ' + gaps.length + (gaps.length === 1 ? ' gap' : ' gaps')
        : 'First sends fill this chart.',
      detail: gaps.length
        ? 'Low ' + (low / 1000).toFixed(1) + 's. Last ' + (last / 1000).toFixed(1) + 's. Peak ' + (peak / 1000).toFixed(1) + 's.'
        : 'No gaps recorded yet.',
    };
  }

  function runwayPlan(config, count) {
    const cfg = normalizeConfig(config);
    const sends = Math.min(Math.max(0, Math.round(Number(count) || 0)), cfg.maxSends, LIMITS.hardCap);
    if (!sends) {
      return {
        sends: 0,
        ticks: [],
        breaks: 0,
        totalSeconds: 0,
        label: 'Queue a message.',
        detail: 'The runway uses the current queue and timing.',
      };
    }
    const gap = (cfg.minGap + cfg.maxGap) / 2;
    const typing = cfg.typing ? (cfg.typeMin + cfg.typeMax) / 2000 : 0;
    let at = cfg.startDelay;
    let breaks = 0;
    const ticks = [];
    for (let i = 0; i < sends; i += 1) {
      let breakBefore = false;
      if (i > 0) {
        at += gap;
        if (cfg.breakEvery > 0 && i % cfg.breakEvery === 0) {
          at += cfg.breakFor;
          breaks += 1;
          breakBefore = true;
        }
      }
      at += typing;
      ticks.push({ index: i, at: Math.round(at * 10) / 10, breakBefore });
    }
    const totalSeconds = Math.round(at);
    return {
      sends,
      ticks,
      breaks,
      totalSeconds,
      label: sends + (sends === 1 ? ' send' : ' sends') + ' · ~' + formatDuration(totalSeconds) + (breaks ? ' · ' + breaks + ' break' + (breaks === 1 ? '' : 's') : ''),
      detail: 'Plan with ' + cfg.minGap + '–' + cfg.maxGap + 's gaps'
        + (cfg.typing ? ' and a typing pause' : '')
        + (breaks ? '; ' + (cfg.breakEvery === 1 ? 'a break after every send' : 'a break after every ' + cfg.breakEvery + ' sends') : '')
        + '.',
    };
  }

  function shouldHold(config, hidden, state) {
    const cfg = config || {};
    return Boolean(hidden && cfg.holdHidden !== false && (state === 'running' || state === 'waiting'));
  }

  function channelFromPath(pathname) {
    const parts = String(pathname || '').split('/').filter(Boolean);
    if (parts[0] !== 'channels' || parts.length < 3) return null;
    return { scope: parts[1], channel: parts[2], direct: parts[1] === '@me' };
  }

  function isDiscordHost(host) {
    return /(^|\.)discord\.com$/i.test(String(host || ''));
  }

  return {
    LIMITS,
    MODES,
    THEMES,
    DEFAULTS,
    normalizeConfig,
    parseMessages,
    stripMassMentions,
    normalizeText,
    renderTemplate,
    buildQueue,
    nextGap,
    estimateSeconds,
    formatDuration,
    cadenceStats,
    runwayPlan,
    shouldHold,
    channelFromPath,
    isDiscordHost,
    shuffled,
  };
});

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

  function latestFromJson(data) {
    if (!data || !data.tag_name) throw new Error('GitHub returned no tag');
    return {
      tag: data.tag_name,
      url: data.html_url || '',
      checkedAt: new Date().toISOString(),
      at: Date.now(),
    };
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

    rows.push({
      key: 'account',
      label: 'Discord account',
      value: 'not stored',
      detail: 'The panel reads the open page only. It asks for no token and saves no account.',
      state: 'info',
    });

    rows.push({
      key: 'channel',
      label: 'Open channel',
      value: channel.direct ? 'direct message' : channel.label || 'no channel',
      detail: channel.direct
        ? 'Direct messages are blocked by design.'
        : channel.label && channel.label !== 'no channel'
          ? 'The run follows this channel key and stops if it changes.'
          : 'Open a server channel before a run.',
      state: channel.direct || !channel.label || channel.label === 'no channel' ? 'bad' : 'ok',
    });

    rows.push({
      key: 'messages',
      label: 'Queue data',
      value: messages.length ? messages.length + ' ready' : 'no messages',
      detail: messages.length
        ? 'Run limit ' + Number(config.maxSends || 0) + '; ' + (config.dryRun ? 'dry run is on.' : 'live send is on.')
        : 'Add at least one message in Compose.',
      state: messages.length ? 'ok' : 'bad',
    });

    rows.push({
      key: 'mode',
      label: 'Safety mode',
      value: config.dryRun ? 'dry run' : 'live send',
      detail: config.dryRun
        ? 'Messages fill the box and clear. Nothing is sent.'
        : 'Live send is on. A run writes to the open channel.',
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
    browserLabel,
    explainError,
    buildReport,
    latestFromJson,
    fetchLatest,
  };
});

'use strict';

const DS_UI = (function () {
  const C = globalThis.DS_CORE;
  const DOCTOR = globalThis.DS_DOCTOR;
  const VERSION = '1.1.2';
  const STORE_CONFIG = 'ds.config.v1';
  const STORE_POS = 'ds.pos.v1';
  const STORE_CADENCE = 'ds.cadence.v1';
  const STORE_LATEST = 'ds.latest.v1';
  const STORE_ERROR = 'ds.lastError.v1';
  const LATEST_TTL = 6 * 60 * 60 * 1000;

  let options = null;
  let host = null;
  let shell = null;
  let refs = {};
  let config = null;
  let state = 'idle';
  let queue = [];
  let index = 0;
  let sent = 0;
  let failed = 0;
  let nextAt = 0;
  let token = 0;
  let log = [];
  let channelLabel = 'no channel';
  let channelKey = '';
  let channelDirect = false;
  let runKey = '';
  let lastAnnounce = '';
  let drag = null;
  let sendTimes = [];
  let latest = null;
  let lastError = null;
  let doctorBusy = false;
  let visibilityHeld = false;

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function loadJson(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || 'null');
      return value == null ? fallback : value;
    } catch (_) {
      return fallback;
    }
  }

  function saveJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {
      /* The panel still works without storage. */
    }
  }

  function userscriptHost() {
    try {
      if (typeof GM_info !== 'undefined' && GM_info) {
        return [GM_info.scriptHandler, GM_info.version].filter(Boolean).join(' ') || 'Userscript host';
      }
    } catch (_) {
      /* GM_info is optional. */
    }
    return 'Tampermonkey or compatible host';
  }

  function doctorInput() {
    return {
      version: VERSION,
      userscript: userscriptHost(),
      browser: { ua: typeof navigator !== 'undefined' ? navigator.userAgent : '' },
      channel: { label: channelLabel, direct: channelDirect, key: channelKey },
      config,
      latest,
      lastError,
    };
  }

  function renderDoctor(report) {
    refs.doctorSummary.textContent = report.summary + ' · checked ' + new Date(report.checkedAt).toTimeString().slice(0, 5);
    refs.doctorNext.textContent = report.nextStep || '';
    refs.doctorList.textContent = '';
    const frag = document.createDocumentFragment();
    for (const row of report.rows) {
      const li = document.createElement('li');
      li.className = 'doc-row';
      const flag = document.createElement('span');
      flag.className = 'doc-flag ' + row.state;
      flag.textContent = row.state === 'ok' ? 'OK' : row.state === 'warn' ? 'WARN' : row.state === 'bad' ? 'BAD' : 'INFO';
      const body = document.createElement('div');
      const label = document.createElement('b');
      label.textContent = row.label;
      const detail = document.createElement('small');
      detail.textContent = row.detail;
      body.append(label, detail);
      const value = document.createElement('span');
      value.className = 'doc-value';
      value.textContent = row.value;
      li.append(flag, body, value);
      frag.appendChild(li);
    }
    refs.doctorList.appendChild(frag);
  }

  async function runDoctor(force) {
    if (!DOCTOR || doctorBusy) return;
    doctorBusy = true;
    refs.doctorButton.disabled = true;
    refs.doctorButton.textContent = 'Checking...';
    const cached = loadJson(STORE_LATEST, null);
    if (cached && cached.tag) latest = cached;
    renderDoctor(DOCTOR.buildReport(doctorInput()));
    const stale = !latest || !latest.at || Date.now() - latest.at > LATEST_TTL;
    if (force || stale) {
      try {
        latest = await DOCTOR.fetchLatest();
        saveJson(STORE_LATEST, latest);
      } catch (error) {
        latest = { tag: '', error: error.message, checkedAt: new Date().toISOString() };
      }
    }
    renderDoctor(DOCTOR.buildReport(doctorInput()));
    refs.doctorButton.disabled = false;
    refs.doctorButton.textContent = 'Run check';
    doctorBusy = false;
  }

  function rememberError(message) {
    lastError = {
      message: String(message || 'Unknown error'),
      cause: DOCTOR ? DOCTOR.explainError(message) : '',
      at: new Date().toISOString(),
    };
    saveJson(STORE_ERROR, lastError);
  }

  function paintCadence() {
    const stats = C.cadenceStats(sendTimes, 12);
    refs.cadenceAvg.textContent = stats.label;
    refs.cadencePeak.textContent = stats.bars.length ? 'peak ' + (stats.peak / 1000).toFixed(1) + 's' : 'peak —';
    refs.cadenceData.textContent = stats.detail;
    refs.cadenceBars.textContent = '';
    const slots = Math.max(12, stats.bars.length);
    const start = Math.max(0, stats.bars.length - 12);
    for (let i = 0; i < slots; i += 1) {
      const bar = document.createElement('i');
      const data = stats.bars[start + i];
      if (data) {
        bar.style.height = data.height + 'px';
        bar.title = data.label;
      } else bar.className = 'empty';
      refs.cadenceBars.appendChild(bar);
    }
    refs.cadenceBars.setAttribute('aria-label', stats.bars.length
      ? 'Send cadence: ' + stats.bars.length + ' gaps, average ' + (stats.average / 1000).toFixed(1) + ' seconds. ' + stats.detail
      : 'No send cadence yet. First sends fill this chart.');
  }

  function paintRunway(count) {
    if (!refs.runwayTrack) return;
    const total = Number.isFinite(Number(count)) ? Math.max(0, Number(count)) : countQueue();
    const plan = C.runwayPlan(config, total);
    refs.runwayLabel.textContent = plan.label;
    refs.runwayDetail.textContent = plan.detail;
    refs.runwayEnd.textContent = plan.sends ? '~' + C.formatDuration(plan.totalSeconds) : '—';
    refs.runwayTrack.textContent = '';
    refs.runwayTrack.classList.toggle('empty', !plan.sends);
    const span = Math.max(1, plan.totalSeconds);
    for (const tick of plan.ticks) {
      const mark = document.createElement('i');
      mark.className = 'runway-tick' + (tick.breakBefore ? ' break' : '');
      const left = plan.sends === 1 ? 50 : 3 + (tick.at / span) * 94;
      mark.style.left = left + '%';
      mark.title = 'Send ' + (tick.index + 1) + ' at ' + C.formatDuration(tick.at)
        + (tick.breakBefore ? ', after a planned break' : '');
      refs.runwayTrack.appendChild(mark);
    }
    refs.runwayTrack.setAttribute('aria-label', plan.sends
      ? 'Planned runway: ' + plan.label + '. ' + plan.detail
      : 'No sends planned. Queue a message to preview the run.');
  }

  function recordSend() {
    sendTimes.push(Date.now());
    if (sendTimes.length > 13) sendTimes = sendTimes.slice(-13);
    saveJson(STORE_CADENCE, sendTimes);
    paintCadence();
  }

  function loadConfig() {
    const preview = options && options.preview;
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(STORE_CONFIG) || 'null');
    } catch (_) {
      saved = null;
    }
    const cfg = C.normalizeConfig(saved || {});
    cfg.dryRun = true;
    if (!saved && preview) {
      cfg.messages = [
        'gm chat, the panel is awake',
        'three lines in, one queue ready',
        'dry run keeps this safe',
      ];
    }
    return cfg;
  }

  function saveConfig() {
    try {
      localStorage.setItem(STORE_CONFIG, JSON.stringify(config));
    } catch (_) {
      /* The panel still works without storage. */
    }
  }

  function loadPos() {
    try {
      return JSON.parse(localStorage.getItem(STORE_POS) || 'null');
    } catch (_) {
      return null;
    }
  }

  function savePos() {
    if (!host) return;
    try {
      localStorage.setItem(STORE_POS, JSON.stringify({
        left: parseInt(host.style.left, 10),
        top: parseInt(host.style.top, 10),
      }));
    } catch (_) {
      /* Position is optional. */
    }
  }

  function icon(name) {
    if (name === 'plane') {
      return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.5 21 4l-7.5 18-2.4-7.1L3 11.5Z"/><path d="m11.1 14.9 4.2-4.2"/></svg>';
    }
    if (name === 'play') {
      return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7L8 5Z"/></svg>';
    }
    if (name === 'pause') {
      return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM14 5h4v14h-4z"/></svg>';
    }
    if (name === 'stop') {
      return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6h12v12H6z"/></svg>';
    }
    return '';
  }

  function markup() {
    return `
      <style>
        :host { all: initial; }
        * { box-sizing: border-box; }
        .shell {
          width: 386px;
          max-width: calc(100vw - 28px);
          max-height: calc(100vh - 8px);
          overflow-x: hidden;
          overflow-y: auto;
          color: var(--ink);
          background: var(--paper);
          border: 1px solid var(--line-strong);
          border-radius: 14px;
          font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
          font-size: 13px;
          line-height: 1.4;
          color-scheme: light;
          animation: ds-in .28s cubic-bezier(.2,.8,.2,1) both;
        }
        .shell[data-theme="night"] {
          color-scheme: dark;
          --paper: #171a18;
          --card: #1e2220;
          --soft: #242925;
          --ink: #edf2ec;
          --muted: #9ca59d;
          --line: #333a35;
          --line-strong: #485149;
          --accent: #63d69b;
          --on-accent: #0b1a11;
          --warn: #e6ad63;
          --bad: #ef8b80;
          --track: #2a302c;
        }
        .shell[data-theme="mint"] {
          color-scheme: light;
          --paper: #e5f0e9;
          --card: #f8fdf9;
          --soft: #d6e8dd;
          --ink: #17251d;
          --muted: #5e7467;
          --line: #c4d9ca;
          --line-strong: #9fbeac;
          --accent: #1f6b49;
          --on-accent: #f7fff9;
          --warn: #9b5c1a;
          --bad: #993b31;
          --track: #c8ddd0;
        }
        .shell {
          --paper: #f2efe6;
          --card: #fffdf7;
          --soft: #e9e4d8;
          --ink: #1b201c;
          --muted: #656b62;
          --line: #d9d3c5;
          --line-strong: #bdb6a6;
          --accent: #2f6b4f;
          --on-accent: #f8fff9;
          --warn: #9e5d22;
          --bad: #a13e34;
          --track: #ded9cc;
        }
        .shell[data-minimized="true"] .content { display: none; }
        .shell[data-minimized="true"] .bar { border-bottom: 0; }
        .bar {
          position: sticky;
          top: 0;
          z-index: 4;
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 11px 11px 11px 13px;
          background: var(--card);
          border-bottom: 1px solid var(--line);
          cursor: grab;
          user-select: none;
        }
        .bar:active { cursor: grabbing; }
        .brand { display: flex; align-items: center; gap: 9px; min-width: 0; flex: 1; }
        .logo {
          width: 30px; height: 30px; flex: 0 0 30px;
          display: grid; place-items: center;
          background: var(--accent); color: var(--on-accent);
          border-radius: 8px;
        }
        .logo svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linejoin: round; }
        .name { font-weight: 800; font-size: 12px; letter-spacing: .09em; white-space: nowrap; }
        .name em { font-style: normal; color: var(--muted); font-weight: 600; letter-spacing: 0; }
        .sub { color: var(--muted); font-size: 10px; letter-spacing: .04em; }
        .mini { display: none; margin-left: 6px; color: var(--muted); font: 600 11px ui-monospace, monospace; }
        .shell[data-minimized="true"] .mini { display: inline; }
        .top-actions { display: flex; gap: 4px; }
        .icon {
          width: 29px; height: 29px; border: 1px solid transparent; border-radius: 7px;
          background: transparent; color: var(--muted); font: inherit; font-size: 15px;
          cursor: pointer; display: grid; place-items: center;
        }
        .icon:hover { border-color: var(--line); color: var(--ink); background: var(--soft); }
        .content { padding: 12px; }
        .sr-only {
          position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
          overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
        }
        .status-card {
          background: var(--card); border: 1px solid var(--line); border-radius: 10px;
          padding: 10px 11px 9px;
        }
        .status-line { display: flex; align-items: center; gap: 6px; min-width: 0; }
        .dot { width: 7px; height: 7px; flex: 0 0 7px; border-radius: 50%; background: var(--muted); }
        .dot.running { background: var(--accent); animation: ds-pulse 1.3s ease-in-out infinite; }
        .dot.paused { background: var(--warn); }
        .dot.done { background: var(--accent); }
        .dot.error { background: var(--bad); }
        .state { font-size: 10px; font-weight: 800; letter-spacing: .12em; }
        .tag {
          font-size: 9px; font-weight: 800; letter-spacing: .08em; padding: 2px 5px;
          border: 1px solid var(--line); border-radius: 4px; color: var(--muted);
        }
        .tag.live { color: var(--bad); border-color: var(--bad); }
        .chan { margin-left: auto; color: var(--muted); font-size: 10px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 44%; }
        .count-row { display: flex; align-items: baseline; gap: 6px; margin-top: 7px; }
        .count { font: 800 32px/1 ui-monospace, "SFMono-Regular", Consolas, monospace; letter-spacing: -.05em; }
        .of { color: var(--muted); font: 600 12px ui-monospace, monospace; }
        .eta { margin-left: auto; color: var(--muted); font-size: 10px; text-align: right; max-width: 45%; }
        .track { height: 4px; background: var(--track); border-radius: 2px; margin: 8px 0 9px; overflow: hidden; }
        .track i { display: block; height: 100%; width: 0; background: var(--accent); transition: width .25s ease; }
        .metrics { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
        .metrics div { border-left: 2px solid var(--line); padding-left: 7px; }
        .metrics span { display: block; font-size: 8px; font-weight: 800; letter-spacing: .12em; color: var(--muted); }
        .metrics b { display: block; font: 700 12px ui-monospace, monospace; margin-top: 1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .transport { display: grid; grid-template-columns: 1.15fr 1fr 1fr; gap: 6px; margin: 9px 0 7px; }
        .cadence { border: 1px solid var(--line); border-radius: 8px; background: var(--card); padding: 6px 8px 5px; margin: 0 0 9px; }
        .cadence-head { display: flex; align-items: baseline; gap: 7px; }
        .cadence-head span { font-size: 8px; font-weight: 800; letter-spacing: .12em; color: var(--muted); }
        .cadence-head b { margin-left: auto; font: 600 9px ui-monospace, monospace; color: var(--muted); }
        .cadence-bars { display: flex; align-items: flex-end; gap: 3px; height: 30px; margin-top: 4px; border-bottom: 1px solid var(--line); padding-bottom: 2px; }
        .cadence-bars i { flex: 1; min-width: 3px; background: var(--accent); border-radius: 1px 1px 0 0; }
        .cadence-bars i.empty { background: var(--track); height: 3px; }
        .cadence-axis { display: flex; align-items: baseline; gap: 6px; color: var(--muted); font: 8px ui-monospace, monospace; margin-top: 3px; }
        .cadence-axis b { margin-left: auto; font-weight: 600; }
        .runway { border: 1px solid var(--line); border-radius: 8px; background: var(--card); padding: 7px 8px 6px; margin: 0 0 9px; }
        .runway-head { display: flex; align-items: baseline; gap: 7px; }
        .runway-head span { font-size: 8px; font-weight: 800; letter-spacing: .12em; color: var(--muted); }
        .runway-head b { margin-left: auto; font: 600 9px ui-monospace, monospace; color: var(--ink); }
        .runway-track {
          position: relative; height: 25px; margin: 6px 1px 2px;
          border-bottom: 1px solid var(--line);
          background: repeating-linear-gradient(90deg, transparent 0, transparent 24px, var(--line) 24px, var(--line) 25px);
        }
        .runway-tick {
          position: absolute; bottom: 2px; width: 2px; height: 11px;
          background: var(--accent); border-radius: 1px 1px 0 0;
        }
        .runway-tick.break { height: 18px; width: 3px; background: var(--warn); }
        .runway-track.empty { background: none; }
        .runway-track.empty::after { content: "No sends planned"; position: absolute; left: 0; bottom: 5px; color: var(--muted); font: 9px ui-monospace, monospace; }
        .runway-axis { display: flex; justify-content: space-between; gap: 6px; color: var(--muted); font: 8px ui-monospace, monospace; margin-top: 3px; }
        .runway-detail { color: var(--muted); font-size: 9px; line-height: 1.35; margin: 4px 0 0; }
        .btn {
          min-height: 33px; border: 1px solid var(--line-strong); border-radius: 7px;
          background: var(--card); color: var(--ink); font: 700 11px "Segoe UI", system-ui, sans-serif;
          cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 5px;
        }
        .btn svg { width: 12px; height: 12px; fill: currentColor; }
        .btn:hover:not(:disabled) { background: var(--soft); }
        .btn:disabled { opacity: .4; cursor: default; }
        .btn.primary { background: var(--accent); color: var(--on-accent); border-color: var(--accent); }
        .btn.primary:hover:not(:disabled) { filter: brightness(1.08); background: var(--accent); }
        .btn.danger { color: var(--bad); border-color: color-mix(in srgb, var(--bad) 45%, var(--line)); }
        .notice {
          border: 1px solid var(--warn); border-left-width: 3px; color: var(--ink);
          background: var(--card); border-radius: 6px; padding: 7px 8px; margin-bottom: 9px;
          font-size: 11px;
        }
        .notice.bad { border-color: var(--bad); }
        .notice[hidden] { display: none; }
        .tabs { display: grid; grid-template-columns: repeat(4, 1fr); border-bottom: 1px solid var(--line); gap: 2px; }
        .tab {
          width: 100%; min-height: 34px; border: 0; border-bottom: 2px solid transparent;
          background: transparent; color: var(--muted);
          font: 700 10px "Segoe UI", system-ui, sans-serif; letter-spacing: .06em;
          padding: 8px 4px 7px; cursor: pointer;
        }
        .tab:hover { color: var(--ink); background: var(--soft); }
        .tab[aria-selected="true"] { color: var(--ink); border-bottom-color: var(--accent); }
        .pane { padding-top: 10px; }
        .pane[hidden] { display: none; }
        .field { display: block; color: var(--muted); font-size: 9px; font-weight: 800; letter-spacing: .08em; margin-bottom: 8px; }
        .field > span { float: right; font-weight: 500; letter-spacing: 0; color: var(--muted); text-transform: none; }
        textarea, input[type="number"] {
          display: block; width: 100%; margin-top: 4px; border: 1px solid var(--line);
          border-radius: 6px; background: var(--card); color: var(--ink);
          font: 12px/1.45 ui-monospace, "SFMono-Regular", Consolas, monospace; padding: 7px 8px;
        }
        textarea { resize: vertical; min-height: 96px; max-height: 190px; }
        textarea:focus, input:focus, button:focus-visible {
          outline: 2px solid var(--accent); outline-offset: 1px;
        }
        input[type="number"] { height: 29px; }
        .meta-row { display: flex; justify-content: space-between; color: var(--muted); font: 10px ui-monospace, monospace; margin: -3px 0 9px; }
        .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
        .seg { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px; margin-top: 4px; float: none; }
        .seg button {
          border: 1px solid var(--line); background: var(--card); color: var(--muted);
          font: 600 9px "Segoe UI", system-ui, sans-serif; border-radius: 5px; padding: 5px 2px; cursor: pointer;
        }
        .seg button[aria-pressed="true"] { background: var(--soft); color: var(--ink); border-color: var(--line-strong); }
        .tokens { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; margin: 1px 0 9px; }
        .tokens > span { font-size: 8px; font-weight: 800; letter-spacing: .1em; color: var(--muted); margin-right: 2px; }
        .tokens button {
          border: 1px dashed var(--line-strong); background: transparent; color: var(--muted);
          border-radius: 4px; font: 9px ui-monospace, monospace; padding: 3px 5px; cursor: pointer;
        }
        .tokens button:hover { color: var(--ink); border-style: solid; }
        .preview {
          margin-top: 4px; height: 58px; overflow: hidden; border: 1px solid var(--line);
          border-radius: 6px; background: var(--card); padding: 4px 6px;
          font: 10px/1.5 ui-monospace, monospace; color: var(--muted);
        }
        .preview p { margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .preview b { color: var(--ink); font-weight: 600; }
        .switch { display: flex; align-items: center; gap: 7px; margin: 2px 0 9px; cursor: pointer; }
        .switch input { position: absolute; opacity: 0; width: 1px; height: 1px; }
        .switch i {
          width: 29px; height: 16px; flex: 0 0 29px; border-radius: 8px; background: var(--track);
          border: 1px solid var(--line-strong); position: relative; transition: background .15s;
        }
        .switch i::after {
          content: ""; position: absolute; width: 10px; height: 10px; left: 2px; top: 2px;
          border-radius: 50%; background: var(--muted); transition: left .15s, background .15s;
        }
        .switch input:checked + i { background: var(--accent); border-color: var(--accent); }
        .switch input:checked + i::after { left: 16px; background: var(--on-accent); }
        .switch input:focus-visible + i { outline: 2px solid var(--accent); outline-offset: 2px; }
        .switch b { display: block; font-size: 11px; color: var(--ink); }
        .switch small { display: block; font-size: 9px; color: var(--muted); }
        .theme-row { display: flex; align-items: center; gap: 6px; border-top: 1px solid var(--line); padding-top: 9px; margin-top: 2px; }
        .theme-row span { font-size: 9px; font-weight: 800; letter-spacing: .08em; color: var(--muted); margin-right: auto; }
        .fineprint { color: var(--muted); font-size: 9px; line-height: 1.45; margin: 8px 0 0; border-left: 2px solid var(--line); padding-left: 7px; }
        .swatch { width: 19px; height: 19px; border-radius: 50%; border: 2px solid var(--line); cursor: pointer; padding: 0; }
        .swatch[aria-pressed="true"] { border-color: var(--ink); }
        .swatch.paper { background: #f2efe6; }
        .swatch.night { background: #171a18; }
        .swatch.mint { background: #cfe6d8; }
        .log-tools { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 7px; }
        .log-tools button {
          border: 1px solid var(--line); background: var(--card); color: var(--muted);
          border-radius: 5px; padding: 5px 7px; font: 600 9px "Segoe UI", system-ui, sans-serif; cursor: pointer;
        }
        .log-tools button:hover { color: var(--ink); background: var(--soft); }
        .log { list-style: none; margin: 0; padding: 0; max-height: 176px; overflow: auto; border-top: 1px solid var(--line); }
        .log li { display: grid; grid-template-columns: 36px 30px 1fr; gap: 5px; padding: 5px 1px; border-bottom: 1px solid var(--line); align-items: start; }
        .log time { color: var(--muted); font: 9px ui-monospace, monospace; padding-top: 1px; }
        .log b { font-size: 8px; letter-spacing: .05em; text-transform: uppercase; padding-top: 2px; }
        .log b.ok { color: var(--accent); }
        .log b.err { color: var(--bad); }
        .log b.warn { color: var(--warn); }
        .log p { margin: 0; font-size: 10px; overflow-wrap: anywhere; }
        .log .empty { display: block; color: var(--muted); padding: 10px 0; font-size: 10px; }
        .doctor-head { display: flex; align-items: flex-start; gap: 8px; margin-bottom: 8px; }
        .doctor-head b { display: block; font-size: 12px; }
        .doctor-head small { display: block; color: var(--muted); font-size: 9px; margin-top: 1px; }
        .doctor-head button { margin-left: auto; flex: 0 0 auto; border: 1px solid var(--line-strong); background: var(--card); color: var(--ink); border-radius: 5px; padding: 5px 7px; font: 700 9px "Segoe UI", system-ui, sans-serif; cursor: pointer; }
        .doctor-head button:hover:not(:disabled) { background: var(--soft); }
        .doctor-head button:disabled { opacity: .45; cursor: default; }
        .doctor-summary { border-left: 2px solid var(--accent); padding-left: 7px; color: var(--muted); font-size: 10px; margin: 0 0 5px; }
        .doctor-next { color: var(--ink); font-size: 9px; line-height: 1.4; margin: 0 0 7px; }
        .doctor-list { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--line); }
        .doc-row { display: grid; grid-template-columns: 31px minmax(0, 1fr) minmax(72px, 40%); gap: 6px; align-items: start; padding: 6px 1px; border-bottom: 1px solid var(--line); }
        .doc-flag { font: 800 8px ui-monospace, monospace; letter-spacing: .07em; border: 1px solid currentColor; border-radius: 3px; padding: 2px 2px; text-align: center; }
        .doc-flag.ok { color: var(--accent); }
        .doc-flag.warn { color: var(--warn); }
        .doc-flag.bad { color: var(--bad); }
        .doc-flag.info { color: var(--muted); }
        .doc-row b { display: block; font-size: 10px; font-weight: 700; }
        .doc-row small { display: block; color: var(--muted); font-size: 9px; line-height: 1.35; margin-top: 1px; }
        .doc-value { color: var(--ink); font: 600 9px/1.35 ui-monospace, monospace; overflow-wrap: anywhere; text-align: right; }
        .doctor-foot { color: var(--muted); font-size: 9px; line-height: 1.4; margin: 7px 0 0; }
        footer {
          display: flex; align-items: center; gap: 8px; border-top: 1px solid var(--line);
          margin-top: 10px; padding-top: 7px; color: var(--muted); font-size: 9px;
        }
        footer b { color: var(--ink); font-weight: 600; }
        footer span:last-child { margin-left: auto; font-family: ui-monospace, monospace; }
        @keyframes ds-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
        @keyframes ds-pulse { 0%, 100% { opacity: 1; } 50% { opacity: .35; } }
        @media (max-width: 460px) {
          .shell { width: calc(100vw - 20px); }
          .content { padding: 10px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .shell, .dot { animation: none !important; }
          .track i, .switch i, .switch i::after { transition: none; }
        }
      </style>
      <div class="shell" data-theme="paper" data-minimized="false">
        <header class="bar" data-drag>
          <div class="brand">
            <span class="logo">${icon('plane')}</span>
            <div>
              <div class="name">DISCORD SPAMMER <em>v${VERSION}</em><span class="mini" id="mini">0/0</span></div>
              <div class="sub">queue · repeat · log</div>
            </div>
          </div>
          <div class="top-actions">
            <button class="icon" data-act="theme" type="button" title="Change theme" aria-label="Change theme">◐</button>
            <button class="icon" data-act="minimize" type="button" title="Minimize" aria-label="Minimize panel">−</button>
          </div>
        </header>
        <div class="content">
          <section class="status-card" aria-label="Run status">
            <span class="sr-only" id="announce" aria-live="polite"></span>
            <div class="status-line">
              <span class="dot" id="dot"></span>
              <span class="state" id="state">STANDBY</span>
              <span class="tag" id="dry">DRY RUN</span>
              <span class="chan" id="channel">no channel</span>
            </div>
            <div class="count-row">
              <span class="count" id="sent">0</span>
              <span class="of">/ <b id="total">0</b> sent</span>
              <span class="eta" id="eta">ready when you are</span>
            </div>
            <div class="track" id="progressTrack" role="progressbar" aria-label="Run progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i id="progress"></i></div>
            <div class="metrics">
              <div><span>NEXT IN</span><b id="next">—</b></div>
              <div><span>GAP</span><b id="gap">10–18s</b></div>
              <div><span>LEFT</span><b id="left">0</b></div>
            </div>
          </section>
          <div class="transport">
            <button class="btn primary" data-act="start" type="button">${icon('play')} Start</button>
            <button class="btn" data-act="pause" type="button" disabled>${icon('pause')} Pause</button>
            <button class="btn danger" data-act="stop" type="button" disabled>${icon('stop')} Stop</button>
          </div>
          <section class="cadence" aria-label="Send cadence">
            <div class="cadence-head"><span>CADENCE</span><b id="cadenceAvg">First sends fill this chart.</b></div>
            <div class="cadence-bars" id="cadenceBars" role="img" aria-label="No cadence data yet"></div>
            <div class="cadence-axis"><span>oldest</span><b id="cadencePeak">peak —</b><span>now</span></div>
            <p class="sr-only" id="cadenceData"></p>
          </section>
          <section class="runway" aria-labelledby="runwayTitle">
            <div class="runway-head"><span id="runwayTitle">RUNWAY</span><b id="runwayLabel">Queue a message.</b></div>
            <div class="runway-track empty" id="runwayTrack" role="img" aria-label="No runway yet"></div>
            <div class="runway-axis"><span>planned start</span><span id="runwayEnd">—</span></div>
            <p class="runway-detail" id="runwayDetail">The runway uses the current queue and timing.</p>
          </section>
          <div class="notice" id="notice" role="status" aria-live="polite" hidden></div>
          <nav class="tabs" role="tablist" aria-label="Panel sections">
            <button class="tab" data-tab="compose" role="tab" aria-selected="true" tabindex="0" aria-controls="pane-compose" id="tab-compose">COMPOSE</button>
            <button class="tab" data-tab="timing" role="tab" aria-selected="false" tabindex="-1" aria-controls="pane-timing" id="tab-timing">TIMING</button>
            <button class="tab" data-tab="log" role="tab" aria-selected="false" tabindex="-1" aria-controls="pane-log" id="tab-log">LOG</button>
            <button class="tab" data-tab="check" role="tab" aria-selected="false" tabindex="-1" aria-controls="pane-check" id="tab-check">CHECK</button>
          </nav>
          <div class="panes">
            <section class="pane" data-pane="compose" id="pane-compose" role="tabpanel" aria-labelledby="tab-compose">
              <label class="field" for="messages">MESSAGES <span>one per line · 50 max</span></label>
              <textarea id="messages" rows="5" spellcheck="false" placeholder="Hello chat.&#10;This is a test message."></textarea>
              <div class="meta-row"><span id="chars">0 chars</span><span id="queueCount">0 in queue</span></div>
              <div class="two">
                <div class="field">ORDER
                  <div class="seg" role="group" aria-label="Message order">
                    <button data-mode="sequence" type="button">IN ORDER</button>
                    <button data-mode="shuffle" type="button">SHUFFLE</button>
                    <button data-mode="random" type="button">RANDOM</button>
                  </div>
                </div>
                <label class="field" for="repeat">REPEAT<input id="repeat" type="number" min="1" max="50" step="1"></label>
              </div>
              <div class="tokens">
                <span>INSERT</span>
                <button data-token="{n}" type="button">#n</button>
                <button data-token="{total}" type="button">total</button>
                <button data-token="{time}" type="button">time</button>
                <button data-token="{random}" type="button">4 digits</button>
                <button data-token="{pick:a|b|c}" type="button">pick</button>
              </div>
              <div class="two">
                <label class="field" for="maxSends">RUN LIMIT<input id="maxSends" type="number" min="1" max="200" step="1"></label>
                <div class="field">QUEUE PREVIEW<div class="preview" id="preview"><p>No messages yet.</p></div></div>
              </div>
            </section>
            <section class="pane" data-pane="timing" id="pane-timing" role="tabpanel" aria-labelledby="tab-timing" hidden>
              <div class="two">
                <label class="field" for="minGap">MIN GAP (S)<input id="minGap" type="number" min="3" max="3600" step="1"></label>
                <label class="field" for="maxGap">MAX GAP (S)<input id="maxGap" type="number" min="3" max="3600" step="1"></label>
              </div>
              <div class="two">
                <label class="field" for="typeMin">TYPE MIN (MS)<input id="typeMin" type="number" min="120" max="5000" step="10"></label>
                <label class="field" for="typeMax">TYPE MAX (MS)<input id="typeMax" type="number" min="120" max="5000" step="10"></label>
              </div>
              <div class="two">
                <label class="field" for="breakEvery">BREAK EVERY<input id="breakEvery" type="number" min="0" max="100" step="1"></label>
                <label class="field" for="breakFor">BREAK (S)<input id="breakFor" type="number" min="0" max="3600" step="5"></label>
              </div>
              <label class="field" for="startDelay">START DELAY (S)<input id="startDelay" type="number" min="0" max="3600" step="5"></label>
              <label class="switch"><input id="typing" type="checkbox"><i></i><span><b>Typing pause</b><small>Wait like a person before Enter.</small></span></label>
              <label class="switch"><input id="dryRun" type="checkbox"><i></i><span><b>Dry run</b><small>Fill the message box. Do not send.</small></span></label>
              <label class="switch"><input id="holdHidden" type="checkbox"><i></i><span><b>Hold when tab hidden</b><small>Pause at the next safe point. Resume by hand.</small></span></label>
              <label class="switch"><input id="sound" type="checkbox"><i></i><span><b>End sound</b><small>One short beep when the run ends.</small></span></label>
              <div class="theme-row">
                <span>THEME</span>
                <button class="swatch paper" data-theme="paper" type="button" aria-label="Paper theme" title="Paper"></button>
                <button class="swatch night" data-theme="night" type="button" aria-label="Night theme" title="Night"></button>
                <button class="swatch mint" data-theme="mint" type="button" aria-label="Mint theme" title="Mint"></button>
                <button class="icon" data-act="theme" type="button" title="Next theme" aria-label="Next theme">→</button>
              </div>
              <p class="fineprint">Mentions for @everyone and @here are always defused. Direct messages are blocked. The minimum gap is 3 seconds.</p>
            </section>
            <section class="pane" data-pane="log" id="pane-log" role="tabpanel" aria-labelledby="tab-log" hidden>
              <div class="log-tools">
                <button data-act="export" type="button">Export config</button>
                <button data-act="import" type="button">Import</button>
                <button data-act="copy" type="button">Copy log</button>
                <button data-act="clear" type="button">Clear log</button>
              </div>
              <input id="file" type="file" accept="application/json,.json" hidden>
              <ol class="log" id="log"><li class="empty">Nothing yet. The first run writes here.</li></ol>
            </section>
            <section class="pane" data-pane="check" id="pane-check" role="tabpanel" aria-labelledby="tab-check" hidden>
              <div class="doctor-head">
                <div><b>Check my setup</b><small>Read-only. It writes nothing.</small></div>
                <button data-act="doctor" type="button">Run check</button>
              </div>
              <p class="doctor-summary" id="doctorSummary" aria-live="polite">Press Run check.</p>
              <p class="doctor-next" id="doctorNext"></p>
              <ul class="doctor-list" id="doctorList"></ul>
              <p class="doctor-foot">Only this check asks GitHub for the latest release. It sends no messages and stores no account.</p>
            </section>
          </div>
          <footer>
            <b>made by ezur</b>
            <span>no tokens</span>
            <span>Alt+Shift+S</span>
            <span id="clock">--:--</span>
          </footer>
        </div>
      </div>
    `;
  }

  function $(selector) {
    return shell.querySelector(selector);
  }

  function field(id) {
    return shell.querySelector('#' + id);
  }

  function setNotice(text, kind) {
    const node = refs.notice;
    if (!text) {
      node.hidden = true;
      node.textContent = '';
      return;
    }
    node.hidden = false;
    node.textContent = text;
    node.className = 'notice' + (kind === 'bad' ? ' bad' : '');
  }

  function logEntry(kind, text) {
    log.unshift({ kind, text: String(text), at: new Date() });
    if (log.length > 80) log.pop();
    paintLog();
  }

  function paintLog() {
    const node = refs.log;
    node.textContent = '';
    if (!log.length) {
      const empty = document.createElement('li');
      empty.className = 'empty';
      empty.textContent = 'Nothing yet. The first run writes here.';
      node.appendChild(empty);
      return;
    }
    const frag = document.createDocumentFragment();
    for (const item of log) {
      const li = document.createElement('li');
      const time = document.createElement('time');
      time.dateTime = item.at.toISOString();
      time.textContent = item.at.toTimeString().slice(0, 5);
      const kind = document.createElement('b');
      kind.className = item.kind;
      kind.textContent = item.kind === 'ok' ? 'sent' : item.kind;
      const body = document.createElement('p');
      body.textContent = item.text;
      li.append(time, kind, body);
      frag.appendChild(li);
    }
    node.appendChild(frag);
  }

  function theme(name) {
    if (!C.THEMES.includes(name)) return;
    config.theme = name;
    shell.dataset.theme = name;
    for (const button of shell.querySelectorAll('[data-theme]')) {
      if (button.classList.contains('swatch')) {
        button.setAttribute('aria-pressed', String(button.dataset.theme === name));
      }
    }
    saveConfig();
  }

  function cycleTheme() {
    const at = C.THEMES.indexOf(config.theme);
    theme(C.THEMES[(at + 1) % C.THEMES.length]);
  }

  function mode(value) {
    if (!C.MODES.includes(value)) return;
    config.mode = value;
    for (const button of shell.querySelectorAll('[data-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.mode === value));
    }
    summary();
  }

  function readForm() {
    const numbers = {
      repeat: field('repeat').value,
      maxSends: field('maxSends').value,
      minGap: field('minGap').value,
      maxGap: field('maxGap').value,
      typeMin: field('typeMin').value,
      typeMax: field('typeMax').value,
      breakEvery: field('breakEvery').value,
      breakFor: field('breakFor').value,
      startDelay: field('startDelay').value,
    };
    let messages = [];
    try {
      messages = C.parseMessages(field('messages').value);
    } catch (_) {
      messages = [];
    }
    const next = C.normalizeConfig({
      ...config,
      ...numbers,
      messages: messages.length ? messages : config.messages,
      mode: config.mode,
      typing: field('typing').checked,
      dryRun: field('dryRun').checked,
      holdHidden: field('holdHidden').checked,
      sound: field('sound').checked,
    });
    next.messages = messages;
    return next;
  }

  function commitForm() {
    const next = readForm();
    if (!next.messages.length) {
      next.messages = config.messages;
    }
    config = next;
    saveConfig();
    summary();
    paint();
  }

  function summary() {
    const text = field('messages').value;
    field('chars').textContent = text.length + ' chars';
    let count = 0;
    try {
      const messages = C.parseMessages(text);
      count = C.buildQueue({ ...config, messages }).length;
    } catch (_) {
      count = 0;
    }
    field('queueCount').textContent = count + ' in queue';
    field('total').textContent = String(count);
    field('left').textContent = String(Math.max(0, count - sent));
    field('gap').textContent = config.minGap + '–' + config.maxGap + 's';
    refs.mini.textContent = sent + '/' + count;
    paintRunway(count);
    preview();
  }

  function preview() {
    const node = field('preview');
    node.textContent = '';
    let messages;
    try {
      messages = C.parseMessages(field('messages').value);
    } catch (_) {
      const p = document.createElement('p');
      p.textContent = 'No messages yet.';
      node.appendChild(p);
      return;
    }
    for (const text of messages.slice(0, 3)) {
      const p = document.createElement('p');
      const n = document.createElement('b');
      n.textContent = '01 ';
      p.appendChild(n);
      p.appendChild(document.createTextNode(text.length > 58 ? text.slice(0, 55) + '...' : text));
      node.appendChild(p);
    }
  }

  function paintButtons() {
    const running = state === 'running' || state === 'waiting';
    const paused = state === 'paused';
    const stopped = state === 'idle' || state === 'done' || state === 'error';
    refs.start.disabled = running || paused;
    refs.pause.disabled = !running && !paused;
    refs.stop.disabled = !running && !paused;
    if (paused) {
      refs.pause.innerHTML = icon('play') + ' Resume';
    } else {
      refs.pause.innerHTML = icon('pause') + ' Pause';
    }
    refs.start.innerHTML = stopped && sent ? icon('play') + ' Again' : icon('play') + ' Start';
  }

  const LABELS = {
    idle: 'STANDBY',
    waiting: 'STARTING',
    running: 'RUNNING',
    paused: 'PAUSED',
    done: 'DONE',
    stopped: 'STOPPED',
    error: 'ERROR',
  };

  function paint() {
    shell.dataset.minimized = String(config.minimized);
    refs.dot.className = 'dot' + (state === 'running' || state === 'waiting' ? ' running' : state === 'paused' ? ' paused' : state === 'done' ? ' done' : state === 'error' ? ' error' : '');
    refs.state.textContent = LABELS[state] || state.toUpperCase();
    refs.dry.textContent = config.dryRun ? 'DRY RUN' : 'LIVE';
    refs.dry.className = 'tag' + (config.dryRun ? '' : ' live');
    const total = queue.length || countQueue();
    const percent = total ? Math.min(100, Math.round((sent / total) * 100)) : 0;
    refs.sent.textContent = String(sent);
    refs.total.textContent = String(total);
    refs.left.textContent = String(Math.max(0, total - sent));
    refs.progress.style.width = percent + '%';
    refs.progressTrack.setAttribute('aria-valuenow', String(percent));
    refs.channel.textContent = channelDirect ? 'DM blocked' : channelLabel;
    refs.channel.title = channelLabel;
    refs.mini.textContent = sent + '/' + (queue.length || countQueue());
    refs.eta.textContent = etaText();
    refs.next.textContent = nextText();
    paintRunway(total);
    const announce = LABELS[state] + '. ' + sent + ' of ' + total + ' sent.';
    if (announce !== lastAnnounce) {
      lastAnnounce = announce;
      refs.announce.textContent = announce;
    }
    paintButtons();
  }

  function countQueue() {
    try {
      return C.buildQueue({ ...config, messages: C.parseMessages(field('messages').value) }).length;
    } catch (_) {
      return 0;
    }
  }

  function etaText() {
    if (state === 'done') return 'run complete';
    if (state === 'stopped') return 'stopped';
    if (state === 'paused') return 'paused';
    if (state === 'running' || state === 'waiting') {
      const left = Math.max(0, queue.length - sent);
      return left ? '~' + C.formatDuration(C.estimateSeconds(config, left)) + ' left' : 'finishing';
    }
    return C.estimateSeconds(config, countQueue()) ? '~' + C.formatDuration(C.estimateSeconds(config, countQueue())) + ' planned' : 'ready when you are';
  }

  function nextText() {
    if (state === 'paused') return 'paused';
    if (state === 'waiting' && nextAt) return Math.max(0, Math.ceil((nextAt - Date.now()) / 1000)) + 's';
    if (state === 'running' && nextAt) return Math.max(0, Math.ceil((nextAt - Date.now()) / 1000)) + 's';
    return '—';
  }

  function tick() {
    const next = nextText();
    if (refs.next.textContent !== next) refs.next.textContent = next;
    const clock = field('clock');
    const now = new Date().toTimeString().slice(0, 5);
    if (clock && clock.textContent !== now) clock.textContent = now;
    if (state === 'running') refs.eta.textContent = etaText();
  }

  function fillForm() {
    field('messages').value = config.messages.join('\n');
    field('repeat').value = String(config.repeat);
    field('maxSends').value = String(config.maxSends);
    field('minGap').value = String(config.minGap);
    field('maxGap').value = String(config.maxGap);
    field('typeMin').value = String(config.typeMin);
    field('typeMax').value = String(config.typeMax);
    field('breakEvery').value = String(config.breakEvery);
    field('breakFor').value = String(config.breakFor);
    field('startDelay').value = String(config.startDelay);
    field('typing').checked = config.typing;
    field('dryRun').checked = config.dryRun;
    field('holdHidden').checked = config.holdHidden;
    field('sound').checked = config.sound;
    theme(config.theme);
    mode(config.mode);
    summary();
  }

  function setState(next) {
    state = next;
    paint();
  }

  function stop(reason) {
    if (state === 'idle' || state === 'done' || state === 'stopped') return;
    token += 1;
    nextAt = 0;
    setState(reason ? 'stopped' : 'done');
    if (reason) logEntry('warn', reason);
    else logEntry('ok', 'Run complete. ' + sent + ' sent, ' + failed + ' failed.');
    beep();
  }

  function start() {
    if (state === 'running' || state === 'paused' || state === 'waiting') return;
    if (!options) return;
    const candidate = readForm();
    if (!candidate.messages.length) {
      setNotice('Add at least one message.', 'bad');
      return;
    }
    config = candidate;
    saveConfig();
    summary();
    setNotice('');
    if (channelDirect) {
      setNotice('Direct messages are blocked. Open a server channel.', 'bad');
      return;
    }
    if (!options.hasComposer()) {
      setNotice('No Discord message box found. Open a channel and try again.', 'bad');
      return;
    }
    if (!channelKey) {
      setNotice('Open a server channel first.', 'bad');
      return;
    }
    runKey = channelKey;
    try {
      queue = C.buildQueue(config);
    } catch (error) {
      setNotice(error.message, 'bad');
      return;
    }
    if (!queue.length) {
      setNotice('Add at least one message.', 'bad');
      return;
    }
    sent = 0;
    failed = 0;
    index = 0;
    token += 1;
    nextAt = 0;
    setState('waiting');
    logEntry('info', 'Run started. ' + queue.length + ' in queue. ' + (config.dryRun ? 'Dry run.' : 'Live send.'));
    run(token);
  }

  async function wait(ms, id) {
    let end = Date.now() + ms;
    nextAt = end;
    while (Date.now() < end) {
      if (id !== token) return false;
      if (state === 'paused') {
        const pausedAt = Date.now();
        await sleep(150);
        end += Date.now() - pausedAt;
        nextAt = end;
        continue;
      }
      if (state === 'stopped' || state === 'done' || state === 'error') return false;
      await sleep(Math.min(200, Math.max(20, end - Date.now())));
    }
    nextAt = 0;
    return id === token;
  }

  async function run(id) {
    try {
      if (config.startDelay) {
        const ok = await wait(config.startDelay * 1000, id);
        if (!ok) return;
      }
      if (id !== token) return;
      setState('running');
      while (id === token && index < queue.length && sent < config.maxSends) {
        if (index > 0) {
          const ok = await wait(C.nextGap(config, index), id);
          if (!ok) return;
        }
        while (state === 'paused' && id === token) await sleep(150);
        if (id !== token || state !== 'running') return;
        const item = queue[index];
        const text = C.renderTemplate(item.text, {
          index,
          total: queue.length,
          cycle: item.cycle,
        });
        if (!C.normalizeText(text)) {
          failed += 1;
          logEntry('err', 'Empty message skipped.');
          index += 1;
          paint();
          continue;
        }
            refs.eta.textContent = 'sending...';
        let result;
        try {
          result = await options.send(text, config, runKey);
        } catch (error) {
          result = { ok: false, error: error.message || 'Send failed.' };
        }
        if (id !== token) return;
        if (result && result.ok) {
          index += 1;
          sent += 1;
          recordSend();
          logEntry('ok', (result.dry ? '[dry] ' : '') + text);
        } else {
          failed += 1;
          const errorText = (result && result.error) || 'Send failed.';
          rememberError(errorText);
          logEntry('err', errorText);
          if (failed >= 3) {
            stop('Stopped after 3 failed sends.');
            return;
          }
        }
        paint();
      }
      if (id === token) {
        if (index >= queue.length) stop();
        else if (sent >= config.maxSends) stop('Run limit reached.');
        else stop();
      }
    } catch (error) {
      rememberError(error.message || 'Run stopped.');
      logEntry('err', error.message || 'Run stopped.');
      token += 1;
      setState('error');
      setNotice(error.message || 'Run stopped.', 'bad');
      beep();
    }
  }

  function pause() {
    if (state === 'running' || state === 'waiting') {
      setState('paused');
      logEntry('info', 'Paused.');
    } else if (state === 'paused') {
      visibilityHeld = false;
      if (!refs.notice.hidden && /Tab hidden|Tab is visible/.test(refs.notice.textContent)) setNotice('');
      setState('running');
      logEntry('info', 'Resumed.');
    }
  }

  function onVisibility() {
    if (C.shouldHold(config, document.hidden, state)) {
      visibilityHeld = true;
      setState('paused');
      setNotice('Tab hidden. The run is paused. Press Resume when you return.');
      logEntry('info', 'Paused because the tab is hidden.');
      return;
    }
    if (!document.hidden && visibilityHeld && state === 'paused') {
      setNotice('Tab is visible again. Press Resume to continue.');
    }
  }

  function beep() {
    if (!config.sound) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 660;
      gain.gain.value = 0.04;
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.09);
    } catch (_) {
      /* Sound is optional. */
    }
  }

  function exportConfig() {
    const payload = JSON.stringify({ app: 'discord-spammer', version: VERSION, config }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'discord-spammer-config.json';
    shell.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    logEntry('info', 'Config exported.');
  }

  async function importConfig(file) {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const raw = data && data.config ? data.config : data;
      if (!raw || !Array.isArray(raw.messages) || !raw.messages.length) throw new Error('The file has no messages.');
      const next = C.normalizeConfig(raw);
      next.dryRun = true;
      config = next;
      saveConfig();
      fillForm();
      logEntry('info', 'Config imported from ' + file.name + '.');
    } catch (error) {
      setNotice('Import failed: ' + error.message, 'bad');
    }
  }

  async function copyLog() {
    const text = log.map((item) => item.at.toTimeString().slice(0, 8) + ' ' + item.kind + ' ' + item.text).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      logEntry('info', 'Log copied.');
    } catch (_) {
      setNotice('Copy failed. Select the log text instead.', 'bad');
    }
  }

  function insertToken(value) {
    const area = field('messages');
    const start = area.selectionStart || area.value.length;
    const end = area.selectionEnd == null ? start : area.selectionEnd;
    area.setRangeText(value, start, end, 'end');
    area.focus();
    commitForm();
  }

  function openTab(name, focusTab) {
    let active = null;
    for (const tab of shell.querySelectorAll('[data-tab]')) {
      const selected = tab.dataset.tab === name;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected) active = tab;
    }
    for (const pane of shell.querySelectorAll('[data-pane]')) {
      pane.hidden = pane.dataset.pane !== name;
    }
    if (focusTab && active) active.focus();
    if (name === 'check') runDoctor(false);
  }

  function moveTab(event) {
    const tabs = Array.from(shell.querySelectorAll('[data-tab]'));
    const at = tabs.indexOf(event.currentTarget);
    let next = at;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (at + 1) % tabs.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (at - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    openTab(tabs[next].dataset.tab, true);
  }

  function bind() {
    refs.start.addEventListener('click', start);
    refs.pause.addEventListener('click', pause);
    refs.stop.addEventListener('click', () => stop('Stopped by you.'));
    for (const button of shell.querySelectorAll('[data-mode]')) {
      button.addEventListener('click', () => mode(button.dataset.mode));
    }
    for (const button of shell.querySelectorAll('[data-token]')) {
      button.addEventListener('click', () => insertToken(button.dataset.token));
    }
    for (const button of shell.querySelectorAll('.swatch')) {
      button.addEventListener('click', () => theme(button.dataset.theme));
    }
    for (const button of shell.querySelectorAll('[data-tab]')) {
      button.addEventListener('click', () => openTab(button.dataset.tab));
      button.addEventListener('keydown', moveTab);
    }
    for (const button of shell.querySelectorAll('[data-act="theme"]')) {
      button.addEventListener('click', cycleTheme);
    }
    shell.querySelector('[data-act="minimize"]').addEventListener('click', toggleMinimize);
    shell.querySelector('[data-act="export"]').addEventListener('click', exportConfig);
    shell.querySelector('[data-act="import"]').addEventListener('click', () => field('file').click());
    shell.querySelector('[data-act="copy"]').addEventListener('click', copyLog);
    shell.querySelector('[data-act="clear"]').addEventListener('click', () => {
      log = [];
      paintLog();
    });
    refs.doctorButton.addEventListener('click', () => runDoctor(true));
    field('file').addEventListener('change', (event) => importConfig(event.target.files[0]));
    for (const input of shell.querySelectorAll('input, textarea')) {
      input.addEventListener('input', commitForm);
      input.addEventListener('change', commitForm);
      if (input.type === 'number') input.addEventListener('blur', () => {
        input.value = String(readForm()[input.id]);
        commitForm();
      });
    }
    shell.querySelector('[data-drag]').addEventListener('pointerdown', startDrag);
    window.addEventListener('pointermove', onDrag);
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('resize', clampHost);
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('keydown', (event) => {
      if (event.altKey && event.shiftKey && event.code === 'KeyS') {
        event.preventDefault();
        toggleMinimize();
      }
      if (event.altKey && event.shiftKey && event.code === 'KeyX') {
        event.preventDefault();
        stop('Stopped by keyboard.');
      }
    });
  }

  function startDrag(event) {
    if (event.button !== 0 || event.target.closest('button')) return;
    const rect = host.getBoundingClientRect();
    drag = { x: event.clientX, y: event.clientY, left: rect.left, top: rect.top, moved: false };
    event.preventDefault();
  }

  function onDrag(event) {
    if (!drag) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    if (!drag.moved) return;
    host.style.left = Math.max(4, Math.min(window.innerWidth - host.offsetWidth - 4, drag.left + dx)) + 'px';
    host.style.top = Math.max(4, Math.min(window.innerHeight - 44, drag.top + dy)) + 'px';
    host.style.right = 'auto';
    host.style.bottom = 'auto';
  }

  function endDrag() {
    if (!drag) return;
    const moved = drag.moved;
    drag = null;
    if (moved) savePos();
  }

  function clampHost() {
    const rect = host.getBoundingClientRect();
    if (rect.right > window.innerWidth) host.style.left = Math.max(4, window.innerWidth - rect.width - 4) + 'px';
    if (rect.bottom > window.innerHeight) host.style.top = Math.max(4, window.innerHeight - Math.min(rect.height, window.innerHeight - 4) - 4) + 'px';
    if (rect.left < 0) host.style.left = '4px';
    if (rect.top < 0) host.style.top = '4px';
  }

  function toggleMinimize() {
    config.minimized = !config.minimized;
    paint();
    saveConfig();
  }

  function setChannel(label, direct, key) {
    const nextLabel = label || 'no channel';
    const nextKey = key || '';
    if (runKey && nextKey !== runKey && (state === 'running' || state === 'waiting' || state === 'paused')) {
      stop('Channel changed. Run stopped.');
    }
    channelLabel = nextLabel;
    channelKey = nextKey;
    channelDirect = Boolean(direct);
    if (channelDirect) setNotice('Direct messages are blocked. Open a server channel.', 'bad');
    else if (!refs.notice.hidden && refs.notice.textContent.indexOf('Direct messages') === 0) setNotice('');
    paint();
  }

  function mount(opts) {
    if (host) return;
    options = opts;
    config = loadConfig();
    host = document.createElement('div');
    host.id = 'discord-spammer-host';
    host.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:2147483000;';
    host.attachShadow({ mode: 'open' });
    host.shadowRoot.innerHTML = markup();
    shell = host.shadowRoot.querySelector('.shell');
    refs = {
      announce: $('#announce'),
      start: $('[data-act="start"]'),
      pause: $('[data-act="pause"]'),
      stop: $('[data-act="stop"]'),
      notice: $('#notice'),
      dot: $('#dot'),
      state: $('#state'),
      dry: $('#dry'),
      channel: $('#channel'),
      sent: $('#sent'),
      total: $('#total'),
      eta: $('#eta'),
      next: $('#next'),
      progress: $('#progress'),
      left: $('#left'),
      mini: $('#mini'),
      log: $('#log'),
      cadenceAvg: $('#cadenceAvg'),
      cadenceBars: $('#cadenceBars'),
      cadencePeak: $('#cadencePeak'),
      cadenceData: $('#cadenceData'),
      runwayLabel: $('#runwayLabel'),
      runwayTrack: $('#runwayTrack'),
      runwayEnd: $('#runwayEnd'),
      runwayDetail: $('#runwayDetail'),
      progressTrack: $('#progressTrack'),
      doctorSummary: $('#doctorSummary'),
      doctorNext: $('#doctorNext'),
      doctorList: $('#doctorList'),
      doctorButton: $('[data-act="doctor"]'),
    };
    sendTimes = loadJson(STORE_CADENCE, []).filter((time) => Number.isFinite(Number(time))).slice(-13);
    latest = loadJson(STORE_LATEST, null);
    lastError = loadJson(STORE_ERROR, null);
    document.documentElement.appendChild(host);
    const pos = loadPos();
    if (pos && Number.isFinite(pos.left) && Number.isFinite(pos.top)) {
      host.style.left = pos.left + 'px';
      host.style.top = pos.top + 'px';
      host.style.right = 'auto';
      host.style.bottom = 'auto';
      clampHost();
    }
    fillForm();
    paint();
    paintCadence();
    bind();
    openTab('compose', false);
    logEntry('info', 'Panel ready. ' + (config.dryRun ? 'Dry run is on.' : 'Live send is on.'));
    setInterval(tick, 500);
    clampHost();
  }

  return {
    mount,
    setChannel,
    toggleMinimize,
    stop: () => stop('Stopped by keyboard.'),
  };
})();

'use strict';

(function boot() {
  const C = globalThis.DS_CORE;
  const params = new URLSearchParams(location.search);
  const preview = params.has('preview');
  if (!C.isDiscordHost(location.host) && !preview) return;

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function visible(node) {
    if (!node || !node.getClientRects().length) return false;
    const style = getComputedStyle(node);
    return style.visibility !== 'hidden' && style.display !== 'none';
  }

  function findComposer() {
    const boxes = Array.from(document.querySelectorAll('div[role="textbox"][contenteditable="true"]')).filter(visible);
    return boxes.find((box) => box.closest('form')) || boxes[0] || null;
  }

  function hasComposer() {
    return Boolean(findComposer());
  }

  function channelKey() {
    return preview ? 'preview' : location.pathname;
  }

  function channel() {
    if (preview) return { label: '#general', direct: false, key: 'preview' };
    const info = C.channelFromPath(location.pathname);
    if (!info) return { label: 'no channel', direct: false, key: channelKey() };
    if (info.direct) return { label: 'direct message', direct: true, key: channelKey() };
    const title = String(document.title || '').split('|').pop().trim();
    return {
      label: title && title.indexOf('#') === 0 ? title : '#' + info.channel.slice(-6),
      direct: false,
      key: channelKey(),
    };
  }

  function selectAll(box) {
    box.focus();
    const range = document.createRange();
    range.selectNodeContents(box);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }

  function insertText(box, text) {
    selectAll(box);
    let ok = false;
    try {
      ok = document.execCommand('insertText', false, text);
    } catch (_) {
      ok = false;
    }
    if (!ok || C.normalizeText(box.textContent) !== C.normalizeText(text)) {
      selectAll(box);
      try {
        document.execCommand('delete', false);
      } catch (_) {
        /* The next step still tries an input event. */
      }
      box.dispatchEvent(new InputEvent('beforeinput', {
        inputType: 'insertText',
        data: text,
        bubbles: true,
        cancelable: true,
      }));
      box.dispatchEvent(new InputEvent('input', {
        inputType: 'insertText',
        data: text,
        bubbles: true,
      }));
    }
    return C.normalizeText(box.textContent) === C.normalizeText(text);
  }

  function clearBox(box) {
    selectAll(box);
    try {
      document.execCommand('delete', false);
    } catch (_) {
      /* The return value tells the caller if text remains. */
    }
    return !C.normalizeText(box.textContent);
  }

  function sendButton(box) {
    const form = box.closest('form');
    if (!form) return null;
    const buttons = Array.from(form.querySelectorAll('button')).filter(visible);
    return buttons.find((button) => {
      const label = String(button.getAttribute('aria-label') || button.title || '');
      return /send/i.test(label) && !button.disabled;
    }) || buttons.find((button) => button.type === 'submit' && !button.disabled) || null;
  }

  function pressEnter(box) {
    for (const type of ['keydown', 'keypress', 'keyup']) {
      box.dispatchEvent(new KeyboardEvent(type, {
        key: 'Enter',
        code: 'Enter',
        keyCode: 13,
        which: 13,
        bubbles: true,
        cancelable: true,
      }));
    }
  }

  function alertText() {
    const nodes = Array.from(document.querySelectorAll('[role="alert"], [class*="toast"]'));
    for (const node of nodes) {
      const text = C.normalizeText(node.textContent);
      if (/slowmode|rate limit|too fast|try again/i.test(text)) return text;
    }
    return '';
  }

  async function send(text, config, expectedKey) {
    if (expectedKey && channelKey() !== expectedKey) {
      throw new Error('Channel changed before send. Run stopped.');
    }
    const info = preview ? { direct: false } : C.channelFromPath(location.pathname);
    if (!info) throw new Error('Open a server channel first.');
    if (info.direct) throw new Error('Direct messages are blocked.');
    const box = findComposer();
    if (!box) throw new Error('No message box found. Open a channel and try again.');
    if (C.normalizeText(box.textContent)) throw new Error('The message box has text. Clear it first.');
    if (text.length > 2000) throw new Error('Discord accepts 2000 characters or fewer.');
    const startPath = location.pathname;

    if (!insertText(box, text)) {
      clearBox(box);
      throw new Error('Discord did not accept the text. Click the message box and try again.');
    }

    if (config.typing) {
      const wait = config.typeMin + Math.random() * Math.max(0, config.typeMax - config.typeMin);
      await sleep(wait);
    } else {
      await sleep(120);
    }

    if (!preview && location.pathname !== startPath) {
      clearBox(box);
      throw new Error('Channel changed before send. Run stopped.');
    }

    if (config.dryRun) {
      if (!clearBox(box)) return { ok: false, error: 'Could not clear the message box after dry run.' };
      return { ok: true, dry: true };
    }

    const button = sendButton(box);
    if (button) button.click();
    else pressEnter(box);

    let empty = false;
    let lost = false;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      await sleep(200);
      const liveBox = findComposer();
      if (!liveBox) {
        lost = true;
        break;
      }
      if (!C.normalizeText(liveBox.textContent)) {
        empty = true;
        break;
      }
      if (attempt === 4) {
        const retry = sendButton(liveBox);
        if (retry) retry.click();
      }
    }

    if (lost) return { ok: false, error: 'Lost the message box after send. Check the channel.' };

    if (!empty) {
      const warning = alertText();
      const liveBox = findComposer();
      if (liveBox) clearBox(liveBox);
      return {
        ok: false,
        error: warning || 'Discord did not send. Check slowmode, permissions or the channel.',
      };
    }

    return { ok: true, dry: false };
  }

  function mount() {
    if (!document.documentElement) return;
    DS_UI.mount({
      send,
      hasComposer,
      preview,
    });
    updateChannel();
  }

  function updateChannel() {
    const info = channel();
    DS_UI.setChannel(info.label, info.direct, info.key);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }

  setInterval(() => {
    const host = document.getElementById('discord-spammer-host');
    if (!host) mount();
    else updateChannel();
  }, 1200);
})();

})();
