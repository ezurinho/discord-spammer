// ==UserScript==
// @name         Discord Spammer
// @namespace    https://github.com/ezurinho/discord-spammer
// @version      1.1.0
// @description  Queue and send chat messages from a small panel. Dry run is on by default.
// @author       ezurinho
// @match        https://discord.com/channels/*
// @match        https://ptb.discord.com/channels/*
// @match        https://canary.discord.com/channels/*
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @connect      raw.githubusercontent.com
// @homepageURL  https://github.com/ezurinho/discord-spammer
// @supportURL   https://github.com/ezurinho/discord-spammer/issues
// @updateURL    https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js
// @downloadURL  https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js
// @license      MIT
// ==/UserScript==
/*
 * Discord Spammer 1.1.0
 * made by ezur
 * MIT. One GitHub release check. No tokens. The page DOM only.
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
    infinite: false,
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

  function massMentionCount(text) {
    const found = String(text == null ? '' : text).match(/@(everyone|here)\b/gi);
    return found ? found.length : 0;
  }

  // The strip has to run after the template is filled: a {pick:...} choice can
  // put "@everyone" in the text after the queue was already cleaned.
  function renderMessage(text, context, random) {
    return stripMassMentions(renderTemplate(text, context, random));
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
      infinite: value.infinite === true,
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

  // The panel stays editable while a run is in progress, so the loop must keep
  // the settings it started with: turning dry run off mid-run used to start
  // sending for real. The messages array needs its own freeze because
  // Object.freeze only locks the top level.
  function snapshotConfig(raw) {
    const cfg = normalizeConfig(raw);
    return Object.freeze({ ...cfg, messages: Object.freeze(cfg.messages.slice()) });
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
        // An infinite run is stopped by the user, not by the finite cap: the
        // loop wraps this queue and goes around again.
        if (!cfg.infinite && queue.length >= Math.min(cfg.maxSends, LIMITS.hardCap)) return queue;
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

  function planSeconds(config, count) {
    const cfg = normalizeConfig(config);
    return cfg.startDelay + estimateSeconds(cfg, count);
  }

  function finishClock(config, count, now) {
    const cfg = normalizeConfig(config);
    const base = now instanceof Date ? now : new Date();
    const at = new Date(base.getTime() + planSeconds(cfg, count) * 1000);
    const pad = (n) => String(n).padStart(2, '0');
    const time = pad(at.getHours()) + ':' + pad(at.getMinutes());
    const sameDay = at.getFullYear() === base.getFullYear()
      && at.getMonth() === base.getMonth() && at.getDate() === base.getDate();
    if (sameDay) return time;
    const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1);
    const tomorrow = at.getFullYear() === next.getFullYear()
      && at.getMonth() === next.getMonth() && at.getDate() === next.getDate();
    return time + (tomorrow ? ' tomorrow' : ' on ' + pad(at.getMonth() + 1) + '-' + pad(at.getDate()));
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

  // What one channel did last time. The at stamp is optional: an old store
  // without it still shows the totals instead of dropping the record.
  function runSummaryText(record, now) {
    if (!record || !Number.isFinite(record.sent) || record.sent < 0) return '';
    const failed = Number.isFinite(record.failed) && record.failed > 0 ? record.failed : 0;
    const runs = Number.isFinite(record.runs) && record.runs > 1 ? ' · ' + record.runs + ' runs' : '';
    const at = Number(record.at);
    const age = Number.isFinite(now) && Number.isFinite(at) && now > at
      ? ' · ' + formatDuration((now - at) / 1000) + ' ago' : '';
    return record.sent + ' sent · ' + failed + ' failed' + runs + age;
  }

  function channelFromPath(pathname) {
    const parts = String(pathname || '').split('/').filter(Boolean);
    if (parts[0] !== 'channels' || parts.length < 3) return null;
    return { scope: parts[1], channel: parts[2], direct: parts[1] === '@me' };
  }

  function isDiscordHost(host) {
    return /(^|\.)discord\.com$/i.test(String(host || ''));
  }

  // A run belongs to the channel it started in. An empty key is never a match:
  // the first 1.2 s tick may not have read the page yet.
  function sameChannel(expected, current) {
    return Boolean(expected) && expected === current;
  }

  const UPDATE_URL = 'https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js';
  const CHANGELOG_URL = 'https://raw.githubusercontent.com/ezurinho/discord-spammer/main/CHANGELOG.md';
  const UPDATE_TTL = 6 * 60 * 60 * 1000;

  function parseVersion(text) {
    const raw = String(text == null ? '' : text).trim().replace(/^v/i, '');
    if (!/^\d+(\.\d+){0,3}$/.test(raw)) return null;
    const parts = raw.split('.').map(Number);
    while (parts.length < 4) parts.push(0);
    return parts;
  }

  function isNewer(latest, current) {
    const a = parseVersion(latest);
    const b = parseVersion(current);
    if (!a || !b) return false;
    for (let i = 0; i < 4; i += 1) {
      if (a[i] !== b[i]) return a[i] > b[i];
    }
    return false;
  }

  function versionFromScript(text) {
    const match = String(text == null ? '' : text).match(/^\/\/\s*@version\s+(\S+)\s*$/m);
    if (!match) return null;
    return parseVersion(match[1]) ? match[1] : null;
  }

  // The update panel names what changed instead of only a version. The
  // changelog is the first heading and its bullet list, kept short.
  function changelogFromText(text) {
    const lines = String(text == null ? '' : text).replace(/\r\n/g, '\n').split('\n');
    const out = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      if (trimmed.startsWith('#')) {
        if (out.length) break;
        out.push(trimmed.replace(/^#+\s*/, ''));
      } else if (/^[-*]\s+/.test(trimmed)) {
        out.push(trimmed.replace(/^[-*]\s+/, ''));
        if (out.length >= 4) break;
      } else if (out.length) {
        break;
      }
    }
    return out.join(' · ').slice(0, 180);
  }

  function freshUpdate(record, now, ttl) {
    if (!record || typeof record !== 'object') return false;
    if (!Number.isFinite(record.checkedAt)) return false;
    const age = Number(now) - record.checkedAt;
    return age >= 0 && age < (ttl == null ? UPDATE_TTL : ttl);
  }

  return {
    LIMITS,
    MODES,
    THEMES,
    DEFAULTS,
    normalizeConfig,
    snapshotConfig,
    parseMessages,
    stripMassMentions,
    massMentionCount,
    normalizeText,
    renderTemplate,
    renderMessage,
    buildQueue,
    nextGap,
    estimateSeconds,
    planSeconds,
    finishClock,
    formatDuration,
    runSummaryText,
    channelFromPath,
    isDiscordHost,
    sameChannel,
    UPDATE_URL,
    CHANGELOG_URL,
    UPDATE_TTL,
    parseVersion,
    isNewer,
    versionFromScript,
    changelogFromText,
    freshUpdate,
    shuffled,
  };
});

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.DS_RUNNER = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // The scheduling loop lives here, away from the panel DOM, so a test can
  // drive it with fake sends and a fake clock. Every effect (wait, send, stop,
  // paint) arrives through the context, which keeps the UI wiring unchanged.
  //
  // Context:
  //   id, cfg, queue, index, sent, failed
  //   isActive()        true while this run still owns the token
  //   isRunning()       state is running (not paused/error)
  //   isPaused()
  //   wait(ms)          resolves false when the run is no longer active
  //   sleep(ms)
  //   nextGap(cfg, i)
  //   sameChannel()     the page is still on the run's channel
  //   direct()          the current channel is a DM
  //   stop(reason)      ends the run and records why
  //   log(kind, text)
  //   paint()
  //   eta(text)
  //   sendNext(item, meta) -> { ok, dry, error, text, skipped }
  //   progress({ index, sent, failed })
  //   setRunning()
  async function run(ctx) {
    const { id, cfg, queue } = ctx;
    let index = Number(ctx.index) || 0;
    let sent = Number(ctx.sent) || 0;
    let failed = Number(ctx.failed) || 0;
    const active = () => ctx.isActive(id);

    const report = () => ctx.progress({ index, sent, failed });

    try {
      if (cfg.startDelay) {
        const ok = await ctx.wait(cfg.startDelay * 1000, id);
        if (!ok) return { index, sent, failed, stopped: true };
      }
      if (!active()) return { index, sent, failed, stopped: true };
      ctx.setRunning();
      while (active()
        && (cfg.infinite || (index < queue.length && sent < cfg.maxSends))) {
        // An infinite run wraps its one built queue and keeps going. Only
        // the user's stop, a channel change or three failures end it.
        if (cfg.infinite && index >= queue.length) index = 0;
        // The first message of a wrapped infinite lap still waits: index
        // resets to zero, and without sent the gap disappeared at the seam.
        if (index > 0 || sent > 0) {
          const ok = await ctx.wait(ctx.nextGap(cfg, index), id);
          if (!ok) return { index, sent, failed, stopped: true };
        }
        while (ctx.isPaused() && active()) await ctx.sleep(150);
        if (!active() || !ctx.isRunning()) return { index, sent, failed, stopped: true };
        // The page watcher runs every 1.2 s. A channel change between two
        // sends used to count as a failed send and retry the next item;
        // stop as soon as the run is no longer in its own channel.
        if (!ctx.sameChannel()) {
          ctx.stop('Channel changed. Run stopped.');
          return { index, sent, failed, stopped: true };
        }
        if (ctx.direct()) {
          ctx.stop('Direct messages are blocked. Run stopped.');
          return { index, sent, failed, stopped: true };
        }
        const item = queue[index];
        const outcome = await ctx.sendNext(item, {
          index,
          total: queue.length,
          cycle: item.cycle,
        });
        if (!active()) return { index, sent, failed, stopped: true };
        if (outcome && outcome.skipped) {
          failed += 1;
          ctx.log('err', 'Empty message skipped.');
          index += 1;
        } else if (outcome && outcome.ok) {
          index += 1;
          sent += 1;
          ctx.log('ok', (outcome.dry ? '[dry] ' : '') + outcome.text);
        } else {
          failed += 1;
          ctx.log('err', (outcome && outcome.error) || 'Send failed.');
          if (failed >= 3) {
            report();
            ctx.stop('Stopped after 3 failed sends.');
            return { index, sent, failed, stopped: true };
          }
        }
        report();
        ctx.paint();
      }
      if (active()) {
        // An infinite run only leaves the loop through stop(); calling stop
        // again here would overwrite the reason with a plain finish.
        if (cfg.infinite) return { index, sent, failed, stopped: true };
        if (index >= queue.length) ctx.stop();
        else if (sent >= cfg.maxSends) ctx.stop('Run limit reached.');
        else ctx.stop();
      }
      return { index, sent, failed, stopped: !active() };
    } finally {
      report();
    }
  }

  return { run };
});

'use strict';

const DS_UI = (function () {
  const C = globalThis.DS_CORE;
  const VERSION = '1.1.0';
  const STORE_CONFIG = 'ds.config.v1';
  const STORE_POS = 'ds.pos.v1';
  const STORE_UPDATE = 'ds.update.v1';
  const STORE_RUNS = 'ds.runs.v1';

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
  let runs = {};
  let activeConfig = null;
  let lastAnnounce = '';
  let drag = null;
  let update = null;
  let updateState = 'idle';
  let updateHidden = false;

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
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

  function loadRuns() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_RUNS) || '{}');
      return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
    } catch (_) {
      return {};
    }
  }

  function saveRuns() {
    try {
      localStorage.setItem(STORE_RUNS, JSON.stringify(runs));
    } catch (_) {
      /* The summary is optional. */
    }
  }

  function recordRun() {
    // A run that sent nothing is not a run for this summary.
    if (!runKey || !sent) return;
    const prev = runs[runKey] || {};
    runs[runKey] = {
      sent: (Number(prev.sent) || 0) + sent,
      failed: (Number(prev.failed) || 0) + failed,
      runs: (Number(prev.runs) || 0) + 1,
      at: Date.now(),
    };
    saveRuns();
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
        .last-run { margin-top: 6px; color: var(--muted); font: 10px/1.4 ui-monospace, monospace; }
        .last-run b { color: var(--text); font-weight: 600; }
        .metrics { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
        .metrics div { border-left: 2px solid var(--line); padding-left: 7px; }
        .metrics span { display: block; font-size: 8px; font-weight: 800; letter-spacing: .12em; color: var(--muted); }
        .metrics b { display: block; font: 700 12px ui-monospace, monospace; margin-top: 1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .transport { display: grid; grid-template-columns: 1.15fr 1fr 1fr; gap: 6px; margin: 9px 0; }
        .btn {
          min-height: 33px; border: 1px solid var(--line-strong); border-radius: 7px;
          background: var(--card); color: var(--ink); font: 700 11px "Segoe UI", system-ui, sans-serif;
          cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 5px;
        }
        .btn svg { width: 12px; height: 12px; fill: currentColor; }
        .btn, .icon, .tab, .seg button, .log-tools button, .swatch {
          transition: background-color .16s ease, color .16s ease, border-color .16s ease;
        }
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
        .update {
          display: flex; align-items: center; gap: 8px; margin-bottom: 9px;
          border: 1px solid var(--accent); border-left-width: 3px; border-radius: 6px;
          background: var(--card); padding: 7px 7px 7px 9px;
        }
        .update[hidden] { display: none; }
        .update-text { min-width: 0; margin-right: auto; }
        .update-text b { display: block; font-size: 11px; color: var(--ink); }
        .update-text small { display: block; font-size: 9px; color: var(--muted); }
        .update .btn { min-height: 27px; padding: 0 9px; }
        .update .icon { width: 24px; height: 24px; font-size: 14px; }
        .ver {
          border: 0; background: transparent; color: var(--muted); padding: 0; cursor: pointer;
          font: 9px "Segoe UI", system-ui, sans-serif; text-decoration: underline dotted;
        }
        .ver:hover { color: var(--ink); }
        .tabs { display: flex; border-bottom: 1px solid var(--line); gap: 2px; }
        .tab {
          border: 0; border-bottom: 2px solid transparent; background: transparent; color: var(--muted);
          font: 700 10px "Segoe UI", system-ui, sans-serif; letter-spacing: .07em;
          padding: 8px 9px 7px; cursor: pointer;
        }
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
          .switch i, .switch i::after { transition: none; }
          .btn, .icon, .tab, .seg button, .log-tools button, .swatch { transition: none; }
        }
      </style>
      <div class="shell" data-theme="paper" data-minimized="false">
        <header class="bar" data-drag>
          <div class="brand">
            <span class="logo">${icon('plane')}</span>
            <div>
              <div class="name">discord spammer <em>v${VERSION}</em><span class="mini" id="mini">0/0</span></div>
              <div class="sub">queue · repeat · log</div>
            </div>
          </div>
          <div class="top-actions">
            <button class="icon" data-act="theme" type="button" title="change theme" aria-label="change theme">◐</button>
            <button class="icon" data-act="minimize" type="button" title="minimize panel" aria-label="minimize panel">−</button>
          </div>
        </header>
        <div class="content">
          <section class="status-card">
            <span class="sr-only" id="announce" aria-live="polite"></span>
            <div class="status-line">
              <span class="dot" id="dot"></span>
              <span class="state" id="state">standby</span>
              <span class="tag" id="dry">dry run</span>
              <span class="chan" id="channel">no channel</span>
            </div>
            <div class="count-row">
              <span class="count" id="sent">0</span>
              <span class="of">/ <b id="total">0</b> sent</span>
              <span class="eta" id="eta">ready when you are</span>
            </div>
            <div class="metrics">
              <div><span>next in</span><b id="next">—</b></div>
              <div><span>gap</span><b id="gap">10–18s</b></div>
              <div><span>left</span><b id="left">0</b></div>
            </div>
            <div class="last-run" id="lastRun">no runs in this channel</div>
          </section>
          <div class="update" id="update" hidden>
            <div class="update-text">
              <b id="update-title">update available</b>
              <small id="update-note"></small>
            </div>
            <button class="btn primary" data-act="update" type="button">update</button>
            <button class="icon" data-act="later" type="button" title="later" aria-label="hide until the next page load">×</button>
          </div>
          <div class="transport">
            <button class="btn primary" data-act="start" type="button">${icon('play')} start</button>
            <button class="btn" data-act="pause" type="button" disabled>${icon('pause')} pause</button>
            <button class="btn danger" data-act="stop" type="button" disabled>${icon('stop')} stop</button>
          </div>
          <div class="notice" id="notice" hidden></div>
          <nav class="tabs" role="tablist" aria-label="panel sections">
            <button class="tab" data-tab="compose" role="tab" aria-selected="true" aria-controls="pane-compose" id="tab-compose">compose</button>
            <button class="tab" data-tab="timing" role="tab" aria-selected="false" aria-controls="pane-timing" id="tab-timing">timing</button>
            <button class="tab" data-tab="log" role="tab" aria-selected="false" aria-controls="pane-log" id="tab-log">log</button>
          </nav>
          <div class="panes">
            <section class="pane" data-pane="compose" id="pane-compose" role="tabpanel" aria-labelledby="tab-compose">
              <label class="field" for="messages">messages <span>one per line · 50 max</span></label>
              <textarea id="messages" rows="5" spellcheck="false" placeholder="hello chat.&#10;this is a test message."></textarea>
              <div class="meta-row"><span id="chars">0 chars</span><span id="queueCount">0 in queue</span></div>
              <div class="two">
                <div class="field">order
                  <div class="seg" role="group" aria-label="message order">
                    <button data-mode="sequence" type="button">in order</button>
                    <button data-mode="shuffle" type="button">shuffle</button>
                    <button data-mode="random" type="button">random</button>
                  </div>
                </div>
                <label class="field" for="repeat">repeat<input id="repeat" type="number" min="1" max="50" step="1"></label>
              </div>
              <div class="tokens">
                <span>insert</span>
                <button data-token="{n}" type="button">#n</button>
                <button data-token="{total}" type="button">total</button>
                <button data-token="{time}" type="button">time</button>
                <button data-token="{random}" type="button">4 digits</button>
                <button data-token="{pick:a|b|c}" type="button">pick</button>
              </div>
              <div class="two">
                <label class="field" for="maxSends">run limit<input id="maxSends" type="number" min="1" max="200" step="1"></label>
                <div class="field">queue preview<div class="preview" id="preview"><p>no messages yet.</p></div></div>
              </div>
              <label class="switch"><input id="infinite" type="checkbox"><i></i><span><b>infinite run</b><small>ignore the run limit and repeat until stop.</small></span></label>
            </section>
            <section class="pane" data-pane="timing" id="pane-timing" role="tabpanel" aria-labelledby="tab-timing" hidden>
              <div class="two">
                <label class="field" for="minGap">min gap (s)<input id="minGap" type="number" min="3" max="3600" step="1"></label>
                <label class="field" for="maxGap">max gap (s)<input id="maxGap" type="number" min="3" max="3600" step="1"></label>
              </div>
              <div class="two">
                <label class="field" for="typeMin">type min (ms)<input id="typeMin" type="number" min="120" max="5000" step="10"></label>
                <label class="field" for="typeMax">type max (ms)<input id="typeMax" type="number" min="120" max="5000" step="10"></label>
              </div>
              <div class="two">
                <label class="field" for="breakEvery">break every<input id="breakEvery" type="number" min="0" max="100" step="1"></label>
                <label class="field" for="breakFor">break (s)<input id="breakFor" type="number" min="0" max="3600" step="5"></label>
              </div>
              <label class="field" for="startDelay">start delay (s)<input id="startDelay" type="number" min="0" max="3600" step="5"></label>
              <label class="switch"><input id="typing" type="checkbox"><i></i><span><b>typing pause</b><small>wait like a person before enter.</small></span></label>
              <label class="switch"><input id="dryRun" type="checkbox"><i></i><span><b>dry run</b><small>fill the message box. do not send.</small></span></label>
              <label class="switch"><input id="sound" type="checkbox"><i></i><span><b>end sound</b><small>one short beep when the run ends.</small></span></label>
              <div class="theme-row">
                <span>theme</span>
                <button class="swatch paper" data-theme="paper" type="button" aria-label="paper theme" title="paper"></button>
                <button class="swatch night" data-theme="night" type="button" aria-label="night theme" title="night"></button>
                <button class="swatch mint" data-theme="mint" type="button" aria-label="mint theme" title="mint"></button>
                <button class="icon" data-act="theme" type="button" title="next theme" aria-label="next theme">→</button>
              </div>
              <p class="fineprint">mentions for @everyone and @here are always defused. direct messages are blocked. the minimum gap is 3 seconds.</p>
            </section>
            <section class="pane" data-pane="log" id="pane-log" role="tabpanel" aria-labelledby="tab-log" hidden>
              <div class="log-tools">
                <button data-act="export" type="button">export config</button>
                <button data-act="import" type="button">import</button>
                <button data-act="copy" type="button">copy log</button>
                <button data-act="clear" type="button">clear log</button>
              </div>
              <input id="file" type="file" accept="application/json,.json" hidden>
              <ol class="log" id="log"><li class="empty">nothing yet. the first run writes here.</li></ol>
            </section>
          </div>
          <footer>
            <b>made by ezur</b>
            <button class="ver" data-act="check" type="button" title="check for updates">v${VERSION} · check</button>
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
      infinite: field('infinite').checked,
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
    field('maxSends').disabled = config.infinite === true;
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
      refs.pause.innerHTML = icon('play') + ' resume';
    } else {
      refs.pause.innerHTML = icon('pause') + ' pause';
    }
    refs.start.innerHTML = stopped && sent ? icon('play') + ' again' : icon('play') + ' start';
  }

  const LABELS = {
    idle: 'standby',
    waiting: 'starting',
    running: 'running',
    paused: 'paused',
    done: 'done',
    stopped: 'stopped',
    error: 'error',
  };

  function paint() {
    shell.dataset.minimized = String(config.minimized);
    refs.dot.className = 'dot' + (state === 'running' || state === 'waiting' ? ' running' : state === 'paused' ? ' paused' : state === 'done' ? ' done' : state === 'error' ? ' error' : '');
    refs.state.textContent = LABELS[state] || state;
    // The tag follows the run while one is active, not the editable form:
    // switching dry run mid-run used to say LIVE while the run stayed dry.
    const shown = activeConfig && (state === 'running' || state === 'waiting' || state === 'paused')
      ? activeConfig : config;
    refs.dry.textContent = shown.dryRun ? 'dry run' : 'live';
    refs.dry.className = 'tag' + (shown.dryRun ? '' : ' live');
    refs.sent.textContent = String(sent);
    refs.total.textContent = String(queue.length || countQueue());
    refs.left.textContent = String(Math.max(0, (queue.length || countQueue()) - sent));
    refs.channel.textContent = channelDirect ? 'direct message blocked' : channelLabel;
    refs.channel.title = channelLabel;
    refs.mini.textContent = sent + '/' + (queue.length || countQueue());
    refs.eta.textContent = etaText();
    refs.next.textContent = nextText();
    const last = C.runSummaryText(runs[channelKey], Date.now());
    refs.lastRun.textContent = last ? 'last: ' + last : 'no runs in this channel';
    const announce = LABELS[state] + '. ' + sent + ' of ' + (queue.length || countQueue()) + ' sent.';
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
      const cfg = activeConfig || config;
      return left ? '~' + C.formatDuration(C.estimateSeconds(cfg, left)) + ' left' : 'finishing';
    }
    const count = countQueue();
    if (!count) return 'ready when you are';
    return '~' + C.formatDuration(C.planSeconds(config, count))
      + ' · by ' + C.finishClock(config, count);
  }

  function nextText() {
    if (state === 'paused') return 'paused';
    if (state === 'waiting' && nextAt) return Math.max(0, Math.ceil((nextAt - Date.now()) / 1000)) + 's';
    if (state === 'running' && nextAt) return Math.max(0, Math.ceil((nextAt - Date.now()) / 1000)) + 's';
    return '—';
  }

  function tick() {
    refs.next.textContent = nextText();
    const clock = field('clock');
    if (clock) clock.textContent = new Date().toTimeString().slice(0, 5);
    if (state === 'running') refs.eta.textContent = etaText();
  }

  function fillForm() {
    field('messages').value = config.messages.join('\n');
    field('repeat').value = String(config.repeat);
    field('maxSends').value = String(config.maxSends);
    field('infinite').checked = config.infinite === true;
    field('maxSends').disabled = config.infinite === true;
    field('minGap').value = String(config.minGap);
    field('maxGap').value = String(config.maxGap);
    field('typeMin').value = String(config.typeMin);
    field('typeMax').value = String(config.typeMax);
    field('breakEvery').value = String(config.breakEvery);
    field('breakFor').value = String(config.breakFor);
    field('startDelay').value = String(config.startDelay);
    field('typing').checked = config.typing;
    field('dryRun').checked = config.dryRun;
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
    recordRun();
    token += 1;
    nextAt = 0;
    setTimeout(() => { activeConfig = null; paint(); }, 0);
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
    if (options.composerEmpty && !options.composerEmpty()) {
      setNotice('The message box has text. Clear it first.', 'bad');
      return;
    }
    if (!channelKey) {
      setNotice('Open a server channel first.', 'bad');
      return;
    }
    runKey = channelKey;
    // Edits during the run change the form and the next run, never this one.
    const snapshot = C.snapshotConfig(config);
    activeConfig = snapshot;
    try {
      queue = C.buildQueue(snapshot);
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
    logEntry('info', 'Run started. ' + queue.length + ' in queue. '
      + (snapshot.dryRun ? 'Dry run.' : 'Live send.') + ' Edits apply to the next run.');
    run(token, snapshot);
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

  async function run(id, cfg) {
    try {
      // The scheduler is DOM-free (src/runner.js) so tests drive the real
      // infinite/seam/failure loop with fake sends and a fake clock.
      await DS_RUNNER.run({
        id,
        cfg,
        queue,
        index,
        sent,
        failed,
        isActive: (runId) => runId === token,
        isRunning: () => state === 'running',
        isPaused: () => state === 'paused',
        wait,
        sleep,
        nextGap: C.nextGap,
        sameChannel: () => C.sameChannel(runKey, channelKey),
        direct: () => channelDirect,
        stop,
        log: logEntry,
        paint,
        eta: (text) => { refs.eta.textContent = text; },
        setRunning: () => setState('running'),
        progress: (next) => {
          index = next.index;
          sent = next.sent;
          failed = next.failed;
        },
        sendNext: async (item, meta) => {
          const drafted = C.renderTemplate(item.text, meta);
          if (C.massMentionCount(drafted)) {
            logEntry('info', 'Mass mention neutralized. The template tried to ping everyone or here.');
          }
          const text = C.stripMassMentions(drafted);
          if (!C.normalizeText(text)) return { skipped: true };
          refs.eta.textContent = 'sending...';
          try {
            const result = await options.send(text, cfg, runKey);
            return { ...(result || {}), text };
          } catch (error) {
            return { ok: false, error: error.message || 'Send failed.', text };
          }
        },
      });
    } catch (error) {
      logEntry('err', error.message || 'Run stopped.');
      token += 1;
      activeConfig = null;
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
      setState('running');
      logEntry('info', 'Resumed.');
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

  function openTab(name) {
    for (const tab of shell.querySelectorAll('[data-tab]')) {
      tab.setAttribute('aria-selected', String(tab.dataset.tab === name));
    }
    for (const pane of shell.querySelectorAll('[data-pane]')) {
      pane.hidden = pane.dataset.pane !== name;
    }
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
    refs.updateBtn.addEventListener('click', installUpdate);
    shell.querySelector('[data-act="later"]').addEventListener('click', () => {
      updateHidden = true;
      paintUpdate();
    });
    refs.check.addEventListener('click', () => {
      if (update && C.isNewer(update.version, VERSION)) {
        updateHidden = false;
        paintUpdate();
        return;
      }
      checkUpdate(true);
    });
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

  function paintUpdate() {
    const available = Boolean(update && C.isNewer(update.version, VERSION));
    refs.update.hidden = !available || updateHidden;
    if (available) {
      refs.updateTitle.textContent = 'update v' + update.version + ' is out';
      const notes = update.notes ? ' · ' + update.notes : '';
      refs.updateNote.textContent = 'you have v' + VERSION + notes + '. the button opens the install page.';
    }
    let tail = ' · check';
    if (updateState === 'checking') tail = ' · checking';
    else if (updateState === 'error') tail = ' · check failed';
    else if (available) tail = ' · update ready';
    else if (updateState === 'done') tail = ' · up to date';
    refs.check.textContent = 'v' + VERSION + tail;
    refs.check.title = available ? 'update v' + update.version + ' is ready' : 'check GitHub for a newer release';
  }

  function readUpdateCache() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_UPDATE) || 'null');
      if (!saved || !C.freshUpdate(saved, Date.now()) || !C.parseVersion(saved.version)) return null;
      return saved;
    } catch (_) {
      return null;
    }
  }

  function saveUpdateCache(version, notes) {
    try {
      localStorage.setItem(STORE_UPDATE, JSON.stringify({ checkedAt: Date.now(), version, notes }));
    } catch (_) {
      /* The check still works without storage. */
    }
  }

  function requestText(url) {
    return new Promise((resolve, reject) => {
      const gm = typeof GM_xmlhttpRequest === 'function' ? GM_xmlhttpRequest : null;
      if (gm) {
        gm({
          method: 'GET',
          url,
          timeout: 8000,
          onload: (response) => {
            if (response.status >= 200 && response.status < 300) resolve(response.responseText);
            else reject(new Error('HTTP ' + response.status));
          },
          onerror: () => reject(new Error('network error')),
          ontimeout: () => reject(new Error('timeout')),
        });
        return;
      }
      if (typeof fetch !== 'function') {
        reject(new Error('no transport'));
        return;
      }
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = setTimeout(() => { if (controller) controller.abort(); }, 8000);
      fetch(url, { cache: 'no-store', signal: controller ? controller.signal : undefined })
        .then((response) => {
          if (!response.ok) throw new Error('HTTP ' + response.status);
          return response.text();
        })
        .then(resolve, reject)
        .finally(() => clearTimeout(timer));
    });
  }

  function showUpdate(release) {
    update = release && C.isNewer(release.version, VERSION) ? release : null;
    paintUpdate();
  }

  async function checkUpdate(force) {
    if (updateState === 'checking') return;
    const cached = readUpdateCache();
    if (!force && cached) {
      updateState = 'done';
      showUpdate({ version: cached.version, notes: cached.notes });
      return;
    }
    if (typeof fetch !== 'function') {
      updateState = 'error';
      paintUpdate();
      if (force) setNotice('This browser cannot check for updates.', 'bad');
      return;
    }
    updateState = 'checking';
    paintUpdate();
    try {
      const version = C.versionFromScript(await requestText(C.UPDATE_URL));
      if (!version) throw new Error('The published script has no version.');
      let notes = '';
      try {
        notes = C.changelogFromText(await requestText(C.CHANGELOG_URL));
      } catch (_) {
        // The changelog is a nicety; the version check already succeeded.
      }
      saveUpdateCache(version, notes);
      updateState = 'done';
      showUpdate({ version, notes: notes || update && update.notes });
      if (force) {
        logEntry('info', C.isNewer(version, VERSION)
          ? 'Update v' + version + ' is ready.'
          : 'The script is up to date.');
      }
    } catch (error) {
      updateState = 'error';
      paintUpdate();
      if (force) logEntry('warn', 'Update check failed: ' + (error && error.message ? error.message : 'network error'));
    }
  }

  function installUpdate() {
    try {
      // `noopener` in the feature string makes window.open return null even
      // when the tab opens, so the old check reported a blocked popup every
      // time. Open, check, then sever the opener.
      const opened = window.open(C.UPDATE_URL, '_blank');
      if (!opened) throw new Error('popup blocked');
      try {
        opened.opener = null;
      } catch (_) {
        /* The tab is already open; the link target is trusted. */
      }
      logEntry('info', 'Opened the update page.');
    } catch (_) {
      setNotice('Could not open the update page. Allow popups, then press Update again.', 'bad');
    }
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
    if (!C.sameChannel(runKey, nextKey) && (state === 'running' || state === 'waiting' || state === 'paused')) {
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
    runs = loadRuns();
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
      left: $('#left'),
      lastRun: $('#lastRun'),
      mini: $('#mini'),
      log: $('#log'),
      update: $('#update'),
      updateTitle: $('#update-title'),
      updateNote: $('#update-note'),
      updateBtn: $('[data-act="update"]'),
      check: $('[data-act="check"]'),
    };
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
    paintUpdate();
    bind();
    logEntry('info', 'Panel ready. ' + (config.dryRun ? 'Dry run is on.' : 'Live send is on.'));
    if (options.preview && options.demoUpdate) showUpdate({ version: String(options.demoUpdate) });
    else checkUpdate(false);
    setInterval(() => checkUpdate(false), C.UPDATE_TTL);
    setInterval(tick, 250);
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
  const demoUpdate = preview ? params.get('update') : null;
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

  function composerEmpty() {
    const box = findComposer();
    return Boolean(box) && !C.normalizeText(box.textContent);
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
      composerEmpty,
      preview,
      demoUpdate,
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
