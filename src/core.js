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
