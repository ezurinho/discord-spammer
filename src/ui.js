'use strict';

const DS_UI = (function () {
  const C = globalThis.DS_CORE;
  const DOCTOR = globalThis.DS_DOCTOR;
  const API = globalThis.DS_API;
  const TOKEN = globalThis.DS_TOKEN;
  const PRESETS = globalThis.DS_PRESETS;
  const VERSION = '1.5.1';
  const STORE_CONFIG = 'ds.config.v1';
  const STORE_API = 'ds.api.v1';
  const STORE_POS = 'ds.pos.v1';
  const STORE_CADENCE = 'ds.cadence.v1';
  const STORE_LATEST = 'ds.latest.v1';
  const STORE_ERROR = 'ds.lastError.v1';
  const STORE_MOUNT = 'ds.mount.v1';
  const UPDATE_URL = 'https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js';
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
  let apiState = { channelId: '', token: '' };
  let apiChannel = null;
  let runViaApi = false;
  let detectedToken = null;
  let runStartedAt = 0;
  let lastReceipt = null;
  let updateUrl = '';
  let runwayKey = '';
  let mountMode = 'light';
  let uiTimer = 0;
  let cleanupBound = false;
  let starting = false;
  let parseCache = { text: null, board: null, messages: [] };
  let queueCache = { key: '', count: 0 };

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  // The run clock lives in a worker. A hidden tab slows document timers, but a
  // worker keeps its own interval and posts a tick. If the worker cannot start,
  // a one second fetch keeps the page alive and the same tick runs.
  let clock = null;
  let clockFallback = null;
  let clockWaiters = new Set();
  let audioCtx = null;
  let audioOsc = null;

  function onClock() {
    if (window.__dsClock) window.__dsClock.ticks += 1;
    const now = Date.now();
    for (const entry of Array.from(clockWaiters)) {
      if (state === 'paused') {
        entry.end += 250;
        nextAt = entry.end;
        continue;
      }
      if (now >= entry.end) {
        clockWaiters.delete(entry);
        nextAt = 0;
        entry.resolve(entry.id === token);
      }
    }
  }

  function startFetchClock() {
    if (clockFallback) return;
    window.__dsClock = { mode: 'fetch', ticks: 0 };
    clockFallback = setInterval(() => {
      onClock();
      try {
        fetch(location.href, { method: 'HEAD', cache: 'no-store' }).catch(() => {});
      } catch (_) {
        /* The tick still runs. */
      }
    }, 1000);
  }

  function startClock() {
    if (clock || clockFallback) return;
    try {
      const source = "let t=0;onmessage=function(e){if(e.data==='start'){clearInterval(t);t=setInterval(function(){postMessage('tick')},250)}else if(e.data==='stop'){clearInterval(t)}}";
      const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
      clock = new Worker(url);
      window.__dsClock = { mode: 'worker', ticks: 0 };
      clock.onmessage = onClock;
      clock.onerror = () => {
        try { clock.terminate(); } catch (_) { /* already gone */ }
        clock = null;
        startFetchClock();
      };
      clock.postMessage('start');
    } catch (_) {
      startFetchClock();
    }
  }

  function stopClock() {
    for (const entry of Array.from(clockWaiters)) entry.resolve(false);
    clockWaiters.clear();
    if (clock) {
      try { clock.postMessage('stop'); clock.terminate(); } catch (_) { /* already gone */ }
      clock = null;
    }
    if (clockFallback) {
      clearInterval(clockFallback);
      clockFallback = null;
    }
  }

  function keepAwake() {
    if (audioCtx) {
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    try {
      audioCtx = new AudioCtor();
      const gain = audioCtx.createGain();
      gain.gain.value = 0;
      audioOsc = audioCtx.createOscillator();
      audioOsc.connect(gain).connect(audioCtx.destination);
      audioOsc.start();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    } catch (_) {
      audioCtx = null;
      audioOsc = null;
    }
  }

  function releaseAudio() {
    if (audioOsc) {
      try { audioOsc.stop(); } catch (_) { /* already stopped */ }
      audioOsc = null;
    }
    if (audioCtx) {
      try { audioCtx.close(); } catch (_) { /* already closed */ }
      audioCtx = null;
    }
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

  function storageProbe() {
    const key = 'ds.doctor.v1';
    try {
      const value = 'ok-' + Date.now();
      localStorage.setItem(key, value);
      const read = localStorage.getItem(key);
      localStorage.removeItem(key);
      if (read !== value) return { ok: false, error: 'The saved value did not come back.' };
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error && error.message ? error.message : 'Browser storage is blocked.' };
    }
  }

  function presetSummary() {
    if (!PRESETS || !Array.isArray(PRESETS.PRESETS)) return null;
    const items = PRESETS.PRESETS;
    return {
      count: items.length,
      maxWidth: items.reduce((max, item) => Math.max(max, Number(item.width) || 0), 0),
    };
  }

  function doctorInput() {
    const pace = C.paceStats(sendTimes, Date.now());
    pace.planPeak = C.planPeak(config, countQueue()).peak;
    return {
      version: VERSION,
      storage: storageProbe(),
      presets: presetSummary(),
      mount: mountMode,
      queue: C.queueBoard(field('messages').value),
      update: { url: UPDATE_URL },
      pace,
      userscript: userscriptHost(),
      browser: { ua: typeof navigator !== 'undefined' ? navigator.userAgent : '' },
      channel: { label: channelLabel, direct: channelDirect, key: channelKey },
      api: {
        channelId: apiState.channelId,
        hasToken: Boolean(apiState.token),
        name: apiChannel && apiChannel.name,
        direct: Boolean(apiChannel && apiChannel.direct),
      },
      config,
      receipt: lastReceipt,
      budget: C.runBudget(config, countQueue()),
      nextUp: C.nextUp({ messages: parsed().messages, sent, repeat: config.repeat, limit: config.maxSends }),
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
    if (refs.doctorList) refs.doctorList.setAttribute('aria-busy', 'true');
    try {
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
    } finally {
      refs.doctorButton.disabled = false;
      refs.doctorButton.textContent = 'Run check';
      if (refs.doctorList) refs.doctorList.removeAttribute('aria-busy');
      doctorBusy = false;
    }
  }

  function safeText(text) {
    return TOKEN ? TOKEN.redact(text, apiState.token) : String(text == null ? '' : text);
  }

  function rememberError(message) {
    lastError = {
      message: safeText(message || 'Unknown error'),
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
    // A Rage run paints after every send. The plan is the same each time, so
    // one key skips hundreds of needless DOM writes.
    const key = plan.sends + '|' + plan.totalSeconds + '|' + plan.breaks + '|' + plan.detail;
    if (key === runwayKey) return;
    runwayKey = key;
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

  function paintBudget() {
    if (!refs.budget) return;
    const plan = C.runBudget(config, countQueue());
    refs.budget.dataset.state = plan.state;
    refs.budgetQueue.textContent = String(plan.count);
    refs.budgetLimit.textContent = plan.limitLabel;
    refs.budgetPeak.textContent = String(plan.peak);
    refs.budgetLabel.textContent = plan.label;
    refs.budgetDetail.textContent = plan.detail;
    refs.budget.setAttribute('aria-label', 'Queue budget: ' + plan.detail + '. ' + plan.label + '.');
  }

  function paintNextUp() {
    if (!refs.nextUp) return;
    const plan = C.nextUp({
      messages: parsed().messages,
      sent,
      repeat: config.repeat,
      limit: config.maxSends,
    });
    refs.nextUp.dataset.state = plan.hasNext ? 'ready' : 'empty';
    refs.nextUpPass.textContent = plan.hasNext
      ? 'line ' + plan.index + '/' + plan.count + ' · pass ' + plan.passLabel
      : plan.label;
    refs.nextUpText.textContent = plan.hasNext ? plan.text.replace(/\s+/g, ' ') : plan.detail;
    refs.nextUpText.title = plan.hasNext ? plan.text : plan.detail;
    refs.nextUpMeta.textContent = plan.hasNext
      ? plan.chars + ' chars at the next send.'
      : 'The preview never includes the token.';
    refs.nextUp.setAttribute('aria-label', 'Next up: ' + (plan.hasNext ? plan.label + '. ' + plan.text : plan.label + '. ' + plan.detail));
  }

  function paintPace() {
    if (!refs.paceBars) return;
    const stats = C.paceStats(sendTimes, Date.now());
    const plan = C.planPeak(config, countQueue());
    refs.paceLabel.textContent = stats.label;
    refs.pacePlan.textContent = plan.sends ? 'plan peak ' + plan.peak + '/min' : 'plan peak —';
    refs.paceData.textContent = stats.detail
      + (plan.sends ? ' The plan peaks at ' + plan.peak + ' sends in one minute.' : '');
    refs.paceBars.textContent = '';
    refs.paceBars.classList.toggle('hot', stats.level === 'high');
    for (const bucket of stats.buckets) {
      const bar = document.createElement('i');
      if (bucket.count) {
        bar.style.height = Math.min(28, 5 + bucket.count * 4) + 'px';
        bar.title = bucket.count + (bucket.count === 1 ? ' send' : ' sends') + ' in 5s';
      } else bar.className = 'empty';
      refs.paceBars.appendChild(bar);
    }
    refs.paceBars.setAttribute('aria-label', 'Pace: ' + stats.label + '. ' + stats.detail
      + (plan.sends ? ' Plan peak ' + plan.peak + ' per minute.' : ''));
  }

  function recordSend() {
    const now = Date.now();
    sendTimes = C.trimSendTimes([...sendTimes, now], now, 120000);
    saveJson(STORE_CADENCE, sendTimes);
    paintCadence();
    paintPace();
    paintRate();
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

  function readApiFields() {
    apiState = {
      channelId: String(field('apiChannel').value || '').trim(),
      token: String(field('apiToken').value || '').trim(),
    };
  }

  function loadApi() {
    const saved = loadJson(STORE_API, null);
    detectedToken = TOKEN ? TOKEN.read(window) : null;
    apiState = {
      channelId: saved && saved.channelId ? String(saved.channelId) : '',
      token: saved && saved.token
        ? String(saved.token)
        : detectedToken
          ? detectedToken.token
          : '',
    };
  }

  function saveApi() {
    saveJson(STORE_API, { channelId: apiState.channelId, token: apiState.token });
  }

  function tokenTime(entry) {
    if (!entry || !entry.at) return 'now';
    const date = new Date(entry.at);
    return Number.isNaN(date.getTime()) ? 'now' : date.toTimeString().slice(0, 5);
  }

  function paintToken() {
    if (!refs.tokenState) return;
    const hasToken = Boolean(apiState.token);
    if (!hasToken) {
      refs.tokenState.textContent = 'No token detected. Paste one by hand or press Detect again.';
      refs.tokenState.className = 'token-state';
      return;
    }
    if (detectedToken && detectedToken.token === apiState.token) {
      refs.tokenState.textContent = 'Token detected at ' + tokenTime(detectedToken) + ' · saved in this browser';
      refs.tokenState.className = 'token-state ok';
      return;
    }
    refs.tokenState.textContent = TOKEN && TOKEN.isToken(apiState.token)
      ? 'Manual token saved. Press Detect again to try the browser copy.'
      : 'The token must have three parts separated by dots.';
    refs.tokenState.className = 'token-state' + (TOKEN && TOKEN.isToken(apiState.token) ? '' : ' bad');
  }

  function syncDetected(force) {
    if (!TOKEN || !field('apiToken')) return;
    const found = TOKEN.read(window);
    if (!found) {
      paintToken();
      return;
    }
    detectedToken = found;
    if (force || !apiState.token) {
      apiState.token = found.token;
      field('apiToken').value = found.token;
      saveApi();
    }
    paintApi();
  }

  function detectToken() {
    if (!TOKEN) return;
    const found = TOKEN.detect(document, window, { keepFirst: false });
    if (!found) {
      detectedToken = TOKEN.read(window);
      paintToken();
      setNotice('No token found. Paste one by hand.');
      return;
    }
    detectedToken = found;
    apiState.token = found.token;
    field('apiToken').value = found.token;
    saveApi();
    paintApi();
    setNotice('Token detected at ' + tokenTime(found) + '.');
    logEntry('info', 'Token detected. The value stays hidden.');
  }

  function fillApi() {
    field('apiChannel').value = apiState.channelId;
    field('apiToken').value = apiState.token;
    syncDetected(false);
    paintTokenAndApi();
  }

  function apiTarget() {
    return API.target({ channelId: apiState.channelId, name: apiChannel && apiChannel.name });
  }

  function paintApi() {
    const node = refs.apiName;
    if (!node) return;
    const hasId = Boolean(API.channelId(apiState.channelId));
    const hasToken = Boolean(API.token(apiState.token));
    if (apiChannel && apiChannel.direct) {
      node.textContent = 'Direct messages are blocked.';
      node.className = 'api-name bad';
      return;
    }
    if (apiChannel && apiChannel.name) {
      node.textContent = '#' + apiChannel.name + ' · channel ready';
      node.className = 'api-name ok';
      return;
    }
    node.className = 'api-name';
    node.textContent = !hasId || !hasToken
      ? 'Add a channel ID and a token.'
      : 'Not checked. Press Check channel to read its name.';
  }


  async function checkChannel() {
    readApiFields();
    saveApi();
    const gate = API.startCheck({ channelId: apiState.channelId, token: apiState.token });
    if (!gate.ok) {
      apiChannel = null;
      refs.apiName.textContent = gate.message;
      refs.apiName.className = 'api-name bad';
      setNotice(gate.message, 'bad');
      return;
    }
    const button = refs.checkChannel;
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Checking...';
    }
    if (refs.apiBox) refs.apiBox.setAttribute('aria-busy', 'true');
    refs.apiName.textContent = 'Checking...';
    refs.apiName.className = 'api-name';
    try {
      const info = await API.channelInfo({ channelId: apiState.channelId, token: apiState.token });
      if (!info.ok) {
        apiChannel = null;
        refs.apiName.textContent = info.error;
        refs.apiName.className = 'api-name bad';
        setNotice(info.error, 'bad');
        return;
      }
      apiChannel = info;
      paintApi();
      setNotice(info.direct
        ? 'Direct messages are blocked.'
        : 'Channel checked: ' + (info.name ? '#' + info.name : info.id) + '.');
      paint();
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'Check channel';
      }
      if (refs.apiBox) refs.apiBox.removeAttribute('aria-busy');
    }
  }

  function toggleToken() {
    const input = field('apiToken');
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    const button = shell.querySelector('[data-act="showToken"]');
    button.textContent = show ? 'Hide' : 'Show';
    button.setAttribute('aria-pressed', String(show));
    input.focus();
  }

  function clearApi() {
    if (state === 'running' || state === 'waiting' || state === 'paused') {
      stop('Saved token cleared. Run stopped.');
    }
    try {
      localStorage.removeItem(STORE_API);
    } catch (_) {
      /* Storage is optional. */
    }
    if (TOKEN) TOKEN.clear(window);
    detectedToken = null;
    apiState = { channelId: '', token: '' };
    apiChannel = null;
    field('apiChannel').value = '';
    field('apiToken').value = '';
    field('apiToken').type = 'password';
    const button = shell.querySelector('[data-act="showToken"]');
    button.textContent = 'Show';
    button.setAttribute('aria-pressed', 'false');
    paintTokenAndApi();
    setNotice('Saved token and channel cleared.');
    logEntry('info', 'Saved token and channel cleared.');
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

  // A light DOM mount keeps the same panel, but every selector needs the
  // host prefix. Shadow DOM style isolation is not available in that mode.
  function scopeCss(css) {
    const scope = '#discord-spammer-host';
    const prefix = (selector) => selector.split(',').map((part) => {
      const value = part.trim();
      if (!value) return value;
      if (value === ':host') return scope;
      if (value.startsWith(':host')) return scope + value.slice(5);
      if (value.startsWith(scope)) return value;
      return scope + ' ' + value;
    }).join(', ');
    let out = '';
    let at = 0;
    while (at < css.length) {
      const open = css.indexOf('{', at);
      if (open < 0) {
        out += css.slice(at);
        break;
      }
      const prelude = css.slice(at, open).trim();
      let depth = 1;
      let end = open + 1;
      while (end < css.length && depth) {
        if (css[end] === '{') depth += 1;
        else if (css[end] === '}') depth -= 1;
        end += 1;
      }
      const body = css.slice(open + 1, end - 1);
      if (/^@(media|supports|layer)/.test(prelude)) out += prelude + '{' + scopeCss(body) + '}';
      else if (/^@/.test(prelude)) out += prelude + '{' + body + '}';
      else out += prefix(prelude) + '{' + body + '}';
      at = end;
    }
    return out;
  }

  function markup() {
    return `
      <style>
        :host { all: initial; display: block; }
        * { box-sizing: border-box; }
        .shell {
          width: 404px;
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
          font: 800 10px/1 ui-monospace, monospace; letter-spacing: .03em;
        }
        .logo svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linejoin: round; }
        .name { font: 700 13px/1.2 Georgia, "Times New Roman", serif; letter-spacing: .04em; white-space: nowrap; }
        .name em { font: 600 9px/1 ui-monospace, monospace; color: var(--muted); letter-spacing: 0; }
        .sub { color: var(--muted); font-size: 10px; letter-spacing: .04em; }
        .sub .by { color: var(--accent); font-weight: 600; }
        .mini { display: none; margin-left: 6px; color: var(--muted); font: 600 11px ui-monospace, monospace; }
        .shell[data-minimized="true"] .mini { display: inline; }
        .top-actions { display: flex; gap: 4px; }
        .icon {
          width: 29px; height: 29px; border: 1px solid transparent; border-radius: 7px;
          background: transparent; color: var(--muted); font: inherit; font-size: 15px;
          cursor: pointer; display: grid; place-items: center;
        }
        .icon:hover { border-color: var(--line); color: var(--ink); background: var(--soft); }
        .bar-button {
          min-height: 28px; border: 1px solid var(--line); border-radius: 6px;
          background: var(--card); color: var(--muted); padding: 0 7px;
          font: 700 9px "Segoe UI", system-ui, sans-serif; letter-spacing: .04em; cursor: pointer;
        }
        .bar-button:hover { background: var(--soft); color: var(--ink); }
        .content { padding: 14px; }
        .sr-only {
          position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
          overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
        }
        .status-card {
          background: var(--card); border: 1px solid var(--line); border-radius: 10px;
          padding: 10px 11px 9px;
        }
        .status-head {
          display: flex; align-items: baseline; gap: 8px; margin: 0 0 8px;
          padding-bottom: 7px; border-bottom: 1px solid var(--line);
        }
        .status-head span { font: 800 8px "Segoe UI", system-ui, sans-serif; letter-spacing: .13em; color: var(--muted); }
        .status-head b { margin-left: auto; font: 600 9px ui-monospace, monospace; color: var(--muted); }
        .receipt {
          border: 1px solid var(--line); border-left: 3px solid var(--accent);
          border-radius: 8px; background: var(--card); padding: 9px 10px 8px; margin: 0 0 9px;
        }
        .receipt[hidden] { display: none; }
        .receipt[data-state="warn"] { border-left-color: var(--warn); }
        .receipt-head { display: flex; align-items: baseline; gap: 8px; }
        .receipt-head span { font: 800 8px "Segoe UI", system-ui, sans-serif; letter-spacing: .12em; color: var(--muted); }
        .receipt-head b { margin-left: auto; font: 800 9px "Segoe UI", system-ui, sans-serif; letter-spacing: .06em; color: var(--accent); }
        .receipt[data-state="warn"] .receipt-head b { color: var(--warn); }
        .receipt-summary { margin: 4px 0 6px; font: 700 12px/1.3 "Segoe UI", system-ui, sans-serif; color: var(--ink); }
        .receipt-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
        .receipt-grid div { border-left: 2px solid var(--line); padding-left: 6px; min-width: 0; }
        .receipt-grid span { display: block; font: 800 8px "Segoe UI", system-ui, sans-serif; letter-spacing: .08em; color: var(--muted); }
        .receipt-grid b { display: block; margin-top: 1px; font: 700 11px ui-monospace, monospace; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .receipt-actions { display: flex; gap: 5px; margin-top: 7px; }
        .receipt-actions button {
          border: 1px solid var(--line); background: var(--card); color: var(--ink); border-radius: 5px;
          padding: 4px 7px; min-height: 26px; font: 600 9px "Segoe UI", system-ui, sans-serif; cursor: pointer;
        }
        .receipt-actions button:hover { background: var(--soft); }
        .receipt-note { margin: 5px 0 0; color: var(--muted); font-size: 8px; line-height: 1.35; }
        .readiness {
          display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
          border: 1px solid var(--line); border-radius: 8px; background: var(--card);
          margin: 0 0 7px; overflow: hidden;
        }
        .ready-step {
          min-width: 0; min-height: 44px; border: 0; border-right: 1px solid var(--line);
          background: transparent; color: var(--ink); text-align: left;
          padding: 6px 7px; cursor: pointer; font: inherit;
        }
        .ready-step:last-child { border-right: 0; }
        .ready-step:hover { background: var(--soft); }
        .ready-step span { display: block; color: var(--muted); font: 8px ui-monospace, monospace; letter-spacing: .06em; }
        .ready-step b { display: block; margin-top: 1px; font: 800 9px "Segoe UI", system-ui, sans-serif; letter-spacing: .08em; }
        .ready-step em {
          display: block; margin-top: 1px; color: var(--muted); font: 600 10px/1.2 ui-monospace, monospace;
          font-style: normal; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
        }
        .ready-step.ok em { color: var(--accent); }
        .ready-step.bad em { color: var(--bad); }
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
        .count { font: 800 40px/1 Georgia, "Times New Roman", serif; letter-spacing: -.03em; }
        .of { color: var(--muted); font: 600 12px ui-monospace, monospace; }
        .eta { margin-left: auto; color: var(--muted); font-size: 10px; text-align: right; max-width: 45%; }
        .track { height: 4px; background: var(--track); border-radius: 2px; margin: 8px 0 9px; overflow: hidden; }
        .track i { display: block; height: 100%; width: 0; background: var(--accent); transition: width .25s ease; }
        .metrics { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; }
        .metrics div { border-left: 2px solid var(--line); padding-left: 7px; }
        .metrics span { display: block; font-size: 9px; font-weight: 800; letter-spacing: .1em; color: var(--muted); }
        .metrics b { display: block; font: 700 12px ui-monospace, monospace; margin-top: 1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .transport { display: grid; grid-template-columns: 1.15fr 1fr 1fr; gap: 6px; margin: 9px 0 7px; }
        .mode-row { display: flex; align-items: center; gap: 6px; margin-top: 7px; padding-top: 7px; border-top: 1px solid var(--line); }
        .mode-row > span { font-size: 8px; font-weight: 800; letter-spacing: .12em; color: var(--muted); }
        .mode-options { display: flex; gap: 3px; }
        .mode-option {
          border: 1px solid var(--line); background: var(--card); color: var(--muted);
          border-radius: 4px; font: 800 9px "Segoe UI", system-ui, sans-serif; letter-spacing: .05em;
          padding: 4px 7px; min-height: 24px; cursor: pointer;
        }
        .mode-option[aria-pressed="true"] { border-color: var(--accent); color: var(--ink); background: var(--soft); }
        .mode-option.rage[aria-pressed="true"] { border-color: var(--bad); color: var(--bad); }
        .mode-hint { margin-left: auto; color: var(--muted); font: 8px ui-monospace, monospace; text-align: right; }
        .budget {
          display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
          border: 1px solid var(--line); border-radius: 6px; background: var(--card);
          margin: 8px 0 0; overflow: hidden;
        }
        .budget > div { min-width: 0; padding: 6px 7px; border-right: 1px solid var(--line); }
        .budget > div:last-child { border-right: 0; }
        .budget span { display: block; color: var(--muted); font: 800 8px "Segoe UI", system-ui, sans-serif; letter-spacing: .1em; }
        .budget b { display: block; margin-top: 1px; font: 700 17px/1.1 ui-monospace, monospace; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .budget-state { margin: 5px 0 0; color: var(--muted); font-size: 9px; line-height: 1.35; }
        .budget-state b { color: var(--ink); font-weight: 700; }
        .budget[data-state="fits"] .budget-state b { color: var(--accent); }
        .budget[data-state="hot"] .budget-state b { color: var(--warn); }
        .budget[data-state="over"] .budget-state b { color: var(--bad); }
        .nextup { border-top: 1px solid var(--line); margin-top: 8px; padding-top: 7px; }
        .nextup-head { display: flex; align-items: baseline; gap: 7px; }
        .nextup-head span { font: 800 8px "Segoe UI", system-ui, sans-serif; letter-spacing: .12em; color: var(--muted); }
        .nextup-head b { margin-left: auto; font: 600 9px ui-monospace, monospace; color: var(--ink); }
        .nextup-text { margin: 4px 0 0; font: 600 11px/1.4 ui-monospace, monospace; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .nextup-meta { margin: 2px 0 0; color: var(--muted); font-size: 9px; line-height: 1.35; }
        .nextup[data-state="empty"] .nextup-text { color: var(--muted); font-weight: 400; }
        .cadence { border: 1px solid var(--line); border-radius: 8px; background: var(--card); padding: 6px 8px 5px; margin: 0 0 9px; }
        .cadence-head { display: flex; align-items: baseline; gap: 7px; }
        .cadence-head span { font-size: 8px; font-weight: 800; letter-spacing: .12em; color: var(--muted); }
        .cadence-head b { margin-left: auto; font: 600 9px ui-monospace, monospace; color: var(--muted); }
        .cadence-bars { display: flex; align-items: flex-end; gap: 3px; height: 30px; margin-top: 4px; border-bottom: 1px solid var(--line); padding-bottom: 2px; }
        .cadence-bars i { flex: 1; min-width: 3px; background: var(--accent); border-radius: 1px 1px 0 0; }
        .cadence-bars i.empty { background: var(--track); height: 3px; }
        .cadence-bars.hot i { background: var(--bad); }
        .cadence-axis { display: flex; align-items: baseline; gap: 6px; color: var(--muted); font: 8px ui-monospace, monospace; margin-top: 3px; }
        .cadence-axis b { margin-left: auto; font-weight: 600; }
        .runway { border: 1px solid var(--line); border-radius: 8px; background: var(--card); padding: 7px 8px 6px; margin: 0 0 9px; }
        .runway-head { display: flex; align-items: baseline; gap: 7px; }
        .runway-head span { font-size: 8px; font-weight: 800; letter-spacing: .12em; color: var(--muted); }
        .runway-head b { margin-left: auto; font: 600 9px ui-monospace, monospace; color: var(--ink); }
        .runway-track {
          position: relative; height: 25px; margin: 6px 1px 2px;
          border-bottom: 1px solid var(--line);
          background: none;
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
        .api-box { border: 1px solid var(--line); border-radius: 8px; background: var(--card); padding: 8px; margin-bottom: 10px; }
        .api-head { display: flex; justify-content: space-between; color: var(--muted); font-size: 9px; font-weight: 800; letter-spacing: .08em; margin-bottom: 6px; }
        .token-state { display: flex; align-items: center; gap: 6px; margin: 0 0 6px; color: var(--muted); font-size: 9px; line-height: 1.35; }
        .token-state.ok { color: var(--accent); }
        .token-state.bad { color: var(--bad); }
        .token-state button {
          margin-left: auto; flex: 0 0 auto; border: 1px solid var(--line); background: var(--card);
          color: var(--ink); border-radius: 4px; padding: 3px 5px; min-height: 24px; font: 600 9px "Segoe UI", system-ui, sans-serif; cursor: pointer;
        }
        .token-state button:hover { background: var(--soft); }
        .update-bar {
          display: flex; align-items: center; gap: 7px; border: 1px solid var(--accent);
          border-left-width: 3px; background: var(--card); border-radius: 6px; padding: 7px 8px; margin-bottom: 9px;
          font-size: 10px;
        }
        .update-bar[hidden] { display: none; }
        .update-bar span { min-width: 0; }
        .update-bar b { display: block; font-size: 10px; }
        .update-bar small { display: block; color: var(--muted); font-size: 8px; }
        .update-bar a {
          margin-left: auto; flex: 0 0 auto; color: var(--on-accent); background: var(--accent);
          border-radius: 4px; padding: 4px 6px; min-height: 24px; display: inline-flex; align-items: center; font-weight: 700; text-decoration: none;
        }
        .preset-head { display: flex; align-items: flex-start; gap: 8px; margin-bottom: 7px; }
        .preset-head b { display: block; font-size: 12px; }
        .preset-head small { display: block; color: var(--muted); font-size: 9px; margin-top: 1px; }
        .preset-head button {
          margin-left: auto; flex: 0 0 auto; border: 1px solid var(--line-strong); background: var(--card);
          color: var(--ink); border-radius: 5px; padding: 5px 7px; min-height: 24px; font: 700 9px "Segoe UI", system-ui, sans-serif; cursor: pointer;
        }
        .preset-head button:hover:not(:disabled) { background: var(--soft); }
        .preset-head button:disabled { opacity: .4; }
        .preset-group { margin: 0 0 9px; }
        .preset-group > span { display: block; color: var(--muted); font-size: 8px; font-weight: 800; letter-spacing: .1em; margin-bottom: 4px; }
        .preset-find { display: flex; align-items: flex-end; gap: 8px; margin-bottom: 9px; }
        .preset-find .field { flex: 1; min-width: 0; margin-bottom: 0; }
        .preset-find > span { flex: 0 0 auto; color: var(--muted); font: 9px ui-monospace, monospace; padding-bottom: 7px; }
        .preset-grid { display: grid; grid-template-columns: 1fr; gap: 5px; }
        .preset {
          display: block; width: 100%; min-width: 0; text-align: left;
          border: 1px solid var(--line); border-radius: 5px;
          background: var(--card); color: var(--ink); padding: 7px 8px; cursor: pointer;
        }
        .preset:hover { border-color: var(--line-strong); background: var(--soft); }
        .preset b { display: flex; align-items: baseline; gap: 6px; color: var(--muted); font-size: 9px; font-weight: 700; margin-bottom: 3px; }
        .preset b span { margin-left: auto; font-weight: 500; font-size: 8px; letter-spacing: 0; }
        .preset code, .preset pre {
          display: block; margin: 0; color: var(--ink); font: 10px/1.5 ui-monospace, "SFMono-Regular", Consolas, monospace;
          white-space: pre; overflow-x: auto; overflow-y: hidden; max-width: 100%;
        }
        .preset pre { max-height: none; }
        .preset-empty { border: 1px dashed var(--line-strong); border-radius: 5px; color: var(--muted); font-size: 10px; padding: 12px 8px; text-align: center; margin: 0; }
        .preset-empty[hidden] { display: none; }
        .preset-note { color: var(--muted); font-size: 8px; line-height: 1.4; margin: 7px 0 0; }
        .token-row { display: flex; gap: 4px; margin-top: 4px; }
        .token-row input { flex: 1; min-width: 0; margin-top: 0; }
        .token-row button, .api-actions button {
          border: 1px solid var(--line); background: var(--card); color: var(--ink);
          border-radius: 5px; font: 600 10px "Segoe UI", system-ui, sans-serif; padding: 5px 7px; min-height: 26px; cursor: pointer;
        }
        .token-row button:hover, .api-actions button:hover { background: var(--soft); }
        .api-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 5px; margin: 2px 0 6px; }
        .api-name { margin: 0; font-size: 10px; color: var(--muted); }
        .api-name.ok { color: var(--accent); }
        .api-name.bad { color: var(--bad); }
        .api-note { margin: 5px 0 0; font-size: 9px; color: var(--muted); }
        .tabs { display: grid; grid-template-columns: repeat(5, 1fr); border-bottom: 1px solid var(--line); gap: 2px; }
        .tab {
          width: 100%; min-height: 38px; border: 0; border-bottom: 2px solid transparent;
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
        .field, .field > span, label.field { user-select: text; -webkit-user-select: text; }
        #apiChannel, #apiToken, #messages {
          user-select: text; -webkit-user-select: text; pointer-events: auto; cursor: text;
        }
        textarea, input[type="number"], input[type="text"], input[type="password"], input[type="search"] {
          display: block; width: 100%; margin-top: 4px; border: 1px solid var(--line);
          border-radius: 6px; background: var(--card); color: var(--ink);
          font: 12px/1.45 ui-monospace, "SFMono-Regular", Consolas, monospace; padding: 7px 8px;
        }
        textarea { resize: vertical; min-height: 96px; max-height: 190px; }
        textarea:focus, input:focus, button:focus-visible {
          outline: 2px solid var(--accent); outline-offset: 1px;
        }
        input[type="number"] { height: 29px; }
        .meta-row { display: flex; justify-content: space-between; color: var(--muted); font: 10px ui-monospace, monospace; margin: -3px 0 7px; }
        .queue-board { border: 1px solid var(--line); border-radius: 6px; background: var(--card); margin: 0 0 9px; }
        .queue-head { display: flex; align-items: baseline; gap: 7px; padding: 6px 8px 5px; border-bottom: 1px solid var(--line); }
        .queue-head span { color: var(--muted); font: 800 9px "Segoe UI", system-ui, sans-serif; letter-spacing: .08em; }
        .queue-head b { margin-left: auto; color: var(--muted); font: 600 9px ui-monospace, monospace; }
        .queue-list { list-style: none; margin: 0; padding: 0; max-height: 96px; overflow: auto; }
        .queue-row { display: grid; grid-template-columns: 22px minmax(0, 1fr) 38px; gap: 6px; align-items: baseline; padding: 4px 8px; border-bottom: 1px solid var(--line); }
        .queue-row:last-child { border-bottom: 0; }
        .queue-num { color: var(--muted); font: 600 8px ui-monospace, monospace; }
        .queue-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 10px/1.4 ui-monospace, monospace; }
        .queue-len { color: var(--muted); font: 600 9px ui-monospace, monospace; text-align: right; }
        .queue-row.long .queue-len { color: var(--warn); }
        .queue-row.long .queue-text { color: var(--warn); }
        .queue-empty { color: var(--muted); font-size: 9px; line-height: 1.4; margin: 0; padding: 7px 8px; }
        .queue-empty[hidden] { display: none; }
        .queue-error { color: var(--bad); font-size: 9px; line-height: 1.4; margin: 0; padding: 0 8px 6px; }
        .queue-error[hidden] { display: none; }
        .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
        .seg { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px; margin-top: 4px; float: none; }
        .seg button {
          border: 1px solid var(--line); background: var(--card); color: var(--muted);
          font: 600 9px "Segoe UI", system-ui, sans-serif; border-radius: 5px; padding: 5px 2px; min-height: 26px; cursor: pointer;
        }
        .seg button[aria-pressed="true"] { background: var(--soft); color: var(--ink); border-color: var(--line-strong); }
        .tokens { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; margin: 1px 0 9px; }
        .tokens > span { font-size: 8px; font-weight: 800; letter-spacing: .1em; color: var(--muted); margin-right: 2px; }
        .tokens button {
          border: 1px dashed var(--line-strong); background: transparent; color: var(--muted);
          border-radius: 4px; font: 9px ui-monospace, monospace; padding: 3px 5px; min-height: 24px; cursor: pointer;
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
        .swatch { width: 24px; height: 24px; border-radius: 50%; border: 2px solid var(--line); cursor: pointer; padding: 0; }
        .swatch[aria-pressed="true"] { border-color: var(--ink); }
        .swatch.paper { background: #f2efe6; }
        .swatch.night { background: #171a18; }
        .swatch.mint { background: #cfe6d8; }
        .log-tools { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 7px; }
        .log-tools button {
          border: 1px solid var(--line); background: var(--card); color: var(--muted);
          border-radius: 5px; padding: 5px 7px; min-height: 24px; font: 600 9px "Segoe UI", system-ui, sans-serif; cursor: pointer;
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
        .doctor-head button { margin-left: auto; flex: 0 0 auto; border: 1px solid var(--line-strong); background: var(--card); color: var(--ink); border-radius: 5px; padding: 5px 7px; min-height: 24px; font: 700 9px "Segoe UI", system-ui, sans-serif; cursor: pointer; }
        .doctor-head button:hover:not(:disabled) { background: var(--soft); }
        .doctor-head button:disabled { opacity: .45; cursor: default; }
        .mount-switch { display: flex; align-items: center; gap: 8px; border: 1px solid var(--line); border-radius: 6px; background: var(--card); padding: 6px 8px; margin: 0 0 7px; }
        .mount-switch b { display: block; font-size: 10px; }
        .mount-switch small { display: block; color: var(--muted); font-size: 9px; line-height: 1.35; }
        .mount-switch button { margin-left: auto; flex: 0 0 auto; border: 1px solid var(--line-strong); background: var(--card); color: var(--ink); border-radius: 5px; padding: 5px 7px; min-height: 24px; font: 700 9px "Segoe UI", system-ui, sans-serif; cursor: pointer; }
        .mount-switch button:hover { background: var(--soft); }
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
          .preset code, .preset pre { font-size: 9px; }
        }
        @media (max-width: 380px) {
          .content { padding: 9px; }
          .name { font-size: 12px; }
          .count { font-size: 34px; }
          .metrics b { font-size: 11px; }
          .receipt-grid { grid-template-columns: 1fr 1fr; }
          .receipt-actions { display: grid; grid-template-columns: 1fr 1fr; }
          .ready-step { padding: 6px 5px; }
          .ready-step b { font-size: 8px; }
          .ready-step em { font-size: 9px; }
          .two { grid-template-columns: 1fr; gap: 0; }
          .seg button { min-height: 28px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .shell, .dot { animation: none !important; }
          .track i, .switch i, .switch i::after { transition: none; }
        }
      </style>
      <div class="shell" data-theme="paper" data-minimized="false" role="region" aria-label="Discord Spammer panel">
        <header class="bar" data-drag>
          <div class="brand">
            <span class="logo" aria-hidden="true">DS</span>
            <div>
              <div class="name">DISCORD SPAMMER <em>v${VERSION}</em><span class="mini" id="mini">0/0</span></div>
              <div class="sub">queue · repeat · log · <span class="by">made by ezur</span></div>
            </div>
          </div>
          <div class="top-actions">
            <button class="bar-button" data-act="theme" type="button" title="Change theme" aria-label="Change theme">Theme</button>
            <button class="bar-button" data-act="minimize" type="button" title="Minimize panel" aria-label="Minimize panel">Hide</button>
          </div>
        </header>
        <div class="content">
          <section class="status-card" aria-label="Run monitor">
            <span class="sr-only" id="announce" aria-live="polite"></span>
            <div class="status-head"><span>RUN MONITOR</span><b id="statusMode">SAFE MODE</b></div>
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
            <div class="mode-row">
              <span>MODE</span>
              <div class="mode-options" role="group" aria-label="Send mode">
                <button class="mode-option" data-pace="legit" type="button" aria-pressed="true">LEGIT</button>
                <button class="mode-option rage" data-pace="rage" type="button" aria-pressed="false">RAGE</button>
              </div>
              <span class="mode-hint" id="modeHint">3s delay</span>
            </div>
            <div class="budget" id="budget" data-state="empty" aria-label="Queue budget">
              <div><span>QUEUE</span><b id="budgetQueue">0</b></div>
              <div><span>RUN LIMIT</span><b id="budgetLimit">no limit</b></div>
              <div><span>PEAK/MIN</span><b id="budgetPeak">0</b></div>
            </div>
            <p class="budget-state" id="budgetState" aria-live="polite"><b id="budgetLabel">no queue</b> <span id="budgetDetail">Queue a message to see the plan.</span></p>
            <div class="nextup" id="nextUp" data-state="empty">
              <div class="nextup-head"><span>NEXT UP</span><b id="nextUpPass">no queue</b></div>
              <p class="nextup-text" id="nextUpText">Add one message per line.</p>
              <p class="nextup-meta" id="nextUpMeta">The preview never includes the token.</p>
            </div>
            <div class="metrics">
              <div><span>NEXT IN</span><b id="next">—</b></div>
              <div><span>GAP</span><b id="gap">3s</b></div>
              <div><span>RATE · 60S</span><b id="rate" title="Real sends in the last 60 seconds">—</b></div>
              <div><span>LEFT</span><b id="left">0</b></div>
            </div>
          </section>
          <section class="receipt" id="receiptCard" hidden aria-labelledby="receiptTitle" role="status" aria-live="polite" aria-atomic="true">
            <div class="receipt-head"><span id="receiptTitle">RUN RECEIPT</span><b id="receiptHead">Complete</b></div>
            <p class="receipt-summary" id="receiptSummary"></p>
            <div class="receipt-grid">
              <div><span>SENT</span><b id="receiptSent">0</b></div>
              <div><span>FAILED</span><b id="receiptFailed">0</b></div>
              <div><span>AVG</span><b id="receiptRate">—</b></div>
              <div><span>ELAPSED</span><b id="receiptElapsed">0s</b></div>
            </div>
            <div class="receipt-actions">
              <button data-act="copyReceipt" type="button">Copy receipt</button>
              <button data-act="dismissReceipt" type="button">Dismiss</button>
            </div>
            <p class="receipt-note" id="receiptNote">The receipt never includes the token.</p>
          </section>
          <nav class="readiness" aria-label="Setup readiness">
            <button class="ready-step" data-goto="apiToken" type="button"><span>01</span><b>TOKEN</b><em id="readyToken">missing</em></button>
            <button class="ready-step" data-goto="apiChannel" type="button"><span>02</span><b>CHANNEL</b><em id="readyChannel">missing</em></button>
            <button class="ready-step" data-goto="messages" type="button"><span>03</span><b>QUEUE</b><em id="readyQueue">0 lines</em></button>
          </nav>
          <div class="transport">
            <button class="btn primary" data-act="start" type="button">Start</button>
            <button class="btn" data-act="pause" type="button" disabled>Pause</button>
            <button class="btn danger" data-act="stop" type="button" disabled>Stop</button>
          </div>
          <section class="cadence" aria-label="Send cadence">
            <div class="cadence-head"><span>CADENCE</span><b id="cadenceAvg">First sends fill this chart.</b></div>
            <div class="cadence-bars" id="cadenceBars" role="img" aria-label="No cadence data yet"></div>
            <div class="cadence-axis"><span>oldest</span><b id="cadencePeak">peak —</b><span>now</span></div>
            <p class="sr-only" id="cadenceData"></p>
          </section>
          <section class="cadence pace" aria-labelledby="paceTitle">
            <div class="cadence-head"><span id="paceTitle">PACE</span><b id="paceLabel">No sends in the last 60s.</b></div>
            <div class="cadence-bars" id="paceBars" role="img" aria-label="No pace data yet"></div>
            <div class="cadence-axis"><span>60s ago</span><b id="pacePlan">plan peak —</b><span>now</span></div>
            <p class="sr-only" id="paceData"></p>
          </section>
          <section class="runway" aria-labelledby="runwayTitle">
            <div class="runway-head"><span id="runwayTitle">RUNWAY</span><b id="runwayLabel">Queue a message.</b></div>
            <div class="runway-track empty" id="runwayTrack" role="img" aria-label="No runway yet"></div>
            <div class="runway-axis"><span>planned start</span><span id="runwayEnd">—</span></div>
            <p class="runway-detail" id="runwayDetail">The runway uses the current queue and timing.</p>
          </section>
          <div class="notice" id="notice" role="status" aria-live="polite" hidden></div>
          <div class="update-bar" id="updateBar" hidden>
            <span><b>Update available <span id="updateVersion"></span></b><small>Open the raw script and install it again.</small></span>
            <a id="updateLink" href="#" target="_blank" rel="noopener noreferrer">Download</a>
          </div>
          <nav class="tabs" role="tablist" aria-label="Panel sections">
            <button class="tab" data-tab="compose" role="tab" aria-selected="true" tabindex="0" aria-controls="pane-compose" id="tab-compose">COMPOSE</button>
            <button class="tab" data-tab="timing" role="tab" aria-selected="false" tabindex="-1" aria-controls="pane-timing" id="tab-timing">TIMING</button>
            <button class="tab" data-tab="presets" role="tab" aria-selected="false" tabindex="-1" aria-controls="pane-presets" id="tab-presets">PRESETS</button>
            <button class="tab" data-tab="log" role="tab" aria-selected="false" tabindex="-1" aria-controls="pane-log" id="tab-log">LOG</button>
            <button class="tab" data-tab="check" role="tab" aria-selected="false" tabindex="-1" aria-controls="pane-check" id="tab-check">CHECK</button>
          </nav>
          <div class="panes">
            <section class="pane" data-pane="compose" id="pane-compose" role="tabpanel" aria-labelledby="tab-compose">
              <section class="api-box" id="apiBox" aria-labelledby="apiTitle">
                <div class="api-head"><span id="apiTitle">SEND BY API</span><span>Discord API v9</span></div>
                <label class="field" for="apiChannel">CHANNEL ID<input id="apiChannel" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                <label class="field" for="apiToken">TOKEN</label>
                <p class="token-state" id="tokenState">No token detected. Paste one by hand or press Detect again.</p>
                <div class="token-row">
                  <input id="apiToken" type="password" autocomplete="off" spellcheck="false" placeholder="Your Discord token">
                  <button data-act="showToken" type="button" aria-pressed="false">Show</button>
                </div>
                <div class="api-actions">
                  <button data-act="detect" type="button">Detect again</button>
                  <button data-act="checkChannel" type="button">Check channel</button>
                  <button data-act="useChannel" type="button">Use open channel</button>
                  <button data-act="clearApi" type="button">Clear saved</button>
                </div>
                <p class="api-name" id="apiName" aria-live="polite">Add a channel ID and a token.</p>
                <p class="api-note">The token stays in this browser and is never logged. Dry run makes no API call.</p>
              </section>
              <label class="field" for="messages">MESSAGES <span>one per line · 50 max</span></label>
              <textarea id="messages" rows="5" spellcheck="false" placeholder="Hello chat.&#10;This is a test message."></textarea>
              <div class="meta-row"><span id="chars">0 chars</span><span id="queueCount">0 in queue</span></div>
              <div class="queue-board" aria-labelledby="queueTitle">
                <div class="queue-head"><span id="queueTitle">QUEUE BOARD</span><b id="queueMeta">0 lines</b></div>
                <ol class="queue-list" id="queueBoard" aria-label="Queue lines"></ol>
                <p class="queue-empty" id="queueEmpty">Add one message per line. The board shows each line and its length.</p>
                <p class="queue-error" id="queueError" hidden></p>
              </div>
              <div class="two">
                <div class="field">ORDER
                  <div class="seg" role="group" aria-label="Message order">
                    <button data-mode="sequence" type="button">IN ORDER</button>
                    <button data-mode="shuffle" type="button">SHUFFLE</button>
                    <button data-mode="random" type="button">RANDOM</button>
                  </div>
                </div>
                <label class="field" for="repeat">REPEAT <span>0 = until Stop</span><input id="repeat" type="number" min="0" max="50" step="1"></label>
              </div>
              <div class="tokens">
                <span>INSERT</span>
                <button data-token="{n}" type="button">#n</button>
                <button data-token="{total}" type="button">total</button>
                <button data-token="{time}" type="button">time</button>
                <button data-token="{random}" type="button">4 digits</button>
                <button data-token="{pick:a|b|c}" type="button">pick</button>
              </div>
              <label class="field" for="maxSends">RUN LIMIT <span id="maxHint">legit cap 200</span><input id="maxSends" type="number" min="1" max="200" step="1"></label>
            </section>
            <section class="pane" data-pane="timing" id="pane-timing" role="tabpanel" aria-labelledby="tab-timing" hidden>
              <div class="two">
                <label class="field" for="legitDelay">LEGIT DELAY (S)<input id="legitDelay" type="number" min="1" max="3600" step="1"></label>
                <label class="field" for="startDelay">START DELAY (S)<input id="startDelay" type="number" min="0" max="3600" step="5"></label>
              </div>
              <div class="two">
                <label class="field" for="typeMin">TYPE MIN (MS)<input id="typeMin" type="number" min="120" max="5000" step="10"></label>
                <label class="field" for="typeMax">TYPE MAX (MS)<input id="typeMax" type="number" min="120" max="5000" step="10"></label>
              </div>
              <div class="two">
                <label class="field" for="breakEvery">BREAK EVERY<input id="breakEvery" type="number" min="0" max="100" step="1"></label>
                <label class="field" for="breakFor">BREAK (S)<input id="breakFor" type="number" min="0" max="3600" step="5"></label>
              </div>
              <label class="switch"><input id="typing" type="checkbox"><i></i><span><b>Typing pause</b><small>Add a small human pause in Legit mode.</small></span></label>
              <label class="switch"><input id="dryRun" type="checkbox"><i></i><span><b>Dry run</b><small>Log the plan. Do not call the API.</small></span></label>
              <label class="switch"><input id="sound" type="checkbox"><i></i><span><b>End sound</b><small>One short beep when the run ends.</small></span></label>
              <div class="theme-row">
                <span>THEME</span>
                <button class="swatch paper" data-theme="paper" type="button" aria-label="Paper theme" title="Paper"></button>
                <button class="swatch night" data-theme="night" type="button" aria-label="Night theme" title="Night"></button>
                <button class="swatch mint" data-theme="mint" type="button" aria-label="Mint theme" title="Mint"></button>
                <button class="bar-button" data-act="theme" type="button" title="Next theme">Next</button>
              </div>
              <p class="fineprint">Mentions for @everyone and @here are always defused. Direct messages are blocked. Legit delay is 1 second or more. Rage sends back to back and still stops on a 429 or after 3 failures.</p>
            </section>
            <section class="pane" data-pane="presets" id="pane-presets" role="tabpanel" aria-labelledby="tab-presets" hidden>
              <div class="preset-head">
                <div><b>Block presets</b><small>Click one to add it. Multi-line pieces use a code block.</small></div>
                <button data-act="randomPresets" type="button">Send random order</button>
              </div>
              <div class="preset-find">
                <label class="field" for="presetSearch">FIND A PIECE<input id="presetSearch" type="search" placeholder="star, frame, divider" autocomplete="off" spellcheck="false"></label>
                <span id="presetCount">36 pieces</span>
              </div>
              <div id="presetGrid"></div>
              <p class="preset-empty" id="presetEmpty" hidden>No piece matches that word. Try star, frame or divider.</p>
              <p class="preset-note">36 short pieces. No kaomoji, no color emoji. Each line is 40 columns or fewer. The art uses the full panel width, so no line is cut off.</p>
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
                <div><b>Check my setup</b><small>Read-only checks. The storage test writes one key, then removes it.</small></div>
                <button data-act="doctor" type="button">Run check</button>
              </div>
              <div class="mount-switch">
                <div><b>Panel mount</b><small id="mountNote">Light DOM is the main mount. The panel uses a normal container and prefixed CSS.</small></div>
                <button data-act="mount" type="button">Use shadow DOM</button>
              </div>
              <p class="doctor-summary" id="doctorSummary" aria-live="polite">Press Run check.</p>
              <p class="doctor-next" id="doctorNext"></p>
              <ul class="doctor-list" id="doctorList"></ul>
              <p class="doctor-foot">Only this check asks GitHub for the latest release. It sends no messages, changes no setting and never shows the token. The storage test removes its key.</p>
            <p class="preset-note">Auto token: the fetch and XHR hooks save the first token. The iframe backup reads the browser copy.</p>
            </section>
          </div>
          <footer>
            <b>made by ezur</b>
            <span>token stays here</span>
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
    node.textContent = safeText(text);
    node.className = 'notice' + (kind === 'bad' ? ' bad' : '');
  }

  function logEntry(kind, text) {
    log.unshift({ kind, text: safeText(text), at: new Date() });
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

  // One parse per textarea value serves the form, the board, the readiness
  // rail and the queue count. Invalid input yields no messages, which is what
  // readForm and countQueue did when parseMessages threw.
  function parsed() {
    const text = field('messages').value;
    if (parseCache.text === text) return parseCache;
    const board = C.queueBoard(text);
    const messages = board.error ? [] : board.items.map((item) => item.text);
    parseCache = { text, board, messages };
    return parseCache;
  }

  function readForm() {
    const numbers = {
      repeat: field('repeat').value,
      maxSends: field('maxSends').value,
      legitDelay: field('legitDelay').value,
      typeMin: field('typeMin').value,
      typeMax: field('typeMax').value,
      breakEvery: field('breakEvery').value,
      breakFor: field('breakFor').value,
      startDelay: field('startDelay').value,
    };
    const messages = parsed().messages;
    const next = C.normalizeConfig({
      ...config,
      ...numbers,
      messages: messages.length ? messages : config.messages,
      mode: config.mode,
      paceMode: config.paceMode,
      typing: field('typing').checked,
      dryRun: field('dryRun').checked,
      holdHidden: false,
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
    const count = countQueue();
    field('queueCount').textContent = config.repeat === 0 ? 'until Stop' : count + ' in queue';
    field('total').textContent = String(count);
    field('left').textContent = String(Math.max(0, count - sent));
    field('gap').textContent = config.paceMode === 'rage' ? 'none' : config.legitDelay + 's';
    refs.mini.textContent = sent + '/' + count;
    paintRunway(count);
    paintPace();
    paintRate();
    paintMode();
    paintBoard();
    paintReadiness();
  }

  function paintBoard() {
    if (!refs.queueBoard) return;
    const board = parsed().board;
    refs.queueMeta.textContent = board.label + (board.warnings ? ' · ' + board.warnings + ' long' : '');
    refs.queueBoard.textContent = '';
    for (const item of board.items) {
      const li = document.createElement('li');
      li.className = 'queue-row' + (item.long ? ' long' : '');
      li.setAttribute('aria-label', 'Line ' + item.index + ': ' + item.length + ' characters');
      const num = document.createElement('span');
      num.className = 'queue-num';
      num.textContent = String(item.index).padStart(2, '0');
      const text = document.createElement('span');
      text.className = 'queue-text';
      text.textContent = item.text.replace(/\n/g, ' / ');
      text.title = item.text.length > 120 ? item.text.slice(0, 117) + '...' : item.text;
      const len = document.createElement('span');
      len.className = 'queue-len';
      len.textContent = String(item.length);
      li.append(num, text, len);
      refs.queueBoard.appendChild(li);
    }
    refs.queueEmpty.hidden = board.items.length > 0;
    refs.queueError.hidden = !board.error;
    refs.queueError.textContent = board.error;
    field('messages').setAttribute('aria-invalid', String(Boolean(board.error)));
  }

  function paintReadiness() {
    if (!refs.readyToken) return;
    const tokenOk = Boolean(apiState.token && TOKEN && TOKEN.isToken(apiState.token));
    const channelOk = Boolean(apiState.channelId && API && API.channelId(apiState.channelId));
    const board = parsed().board;
    const set = (node, ok, value, title) => {
      const step = node.parentElement;
      step.classList.toggle('ok', ok);
      step.classList.toggle('bad', !ok);
      step.title = title;
      node.textContent = value;
    };
    set(refs.readyToken, tokenOk, tokenOk ? 'ready' : 'missing',
      tokenOk ? 'A valid token is saved.' : 'Add a token in Compose.');
    set(refs.readyChannel, channelOk, channelOk ? 'ready' : 'missing',
      channelOk ? 'The channel ID has digits.' : 'Add a channel ID in Compose.');
    set(refs.readyQueue, board.count > 0, board.count ? board.count + (board.count === 1 ? ' line' : ' lines') : 'empty',
      board.count ? board.label : 'Add one message per line.');
    field('apiChannel').setAttribute('aria-invalid', String(Boolean(apiState.channelId) && !channelOk));
    field('apiToken').setAttribute('aria-invalid', String(Boolean(apiState.token) && !tokenOk));
  }

  function paintTokenAndApi() {
    paintToken();
    paintApi();
    paintReadiness();
  }

  function paintButtons() {
    const running = state === 'running' || state === 'waiting';
    const paused = state === 'paused';
    const stopped = state === 'idle' || state === 'done' || state === 'error';
    refs.start.disabled = running || paused;
    refs.pause.disabled = !running && !paused;
    refs.stop.disabled = !running && !paused;
    if (refs.randomPresets) refs.randomPresets.disabled = running || paused;
    refs.pause.textContent = paused ? 'Resume' : 'Pause';
    refs.start.textContent = stopped && sent ? 'Again' : 'Start';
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
    if (refs.statusMode) refs.statusMode.textContent = config.dryRun ? 'SAFE MODE' : 'LIVE SEND';
    const total = queue.length || countQueue();
    const percent = total ? Math.min(100, Math.round((sent / total) * 100)) : 0;
    refs.sent.textContent = String(sent);
    refs.total.textContent = String(total);
    refs.left.textContent = String(Math.max(0, total - sent));
    paintRate();
    refs.progress.style.width = percent + '%';
    refs.progressTrack.setAttribute('aria-valuenow', String(percent));
    refs.channel.textContent = apiChannel && apiChannel.name ? '#' + apiChannel.name : channelLabel;
    refs.channel.title = channelLabel;
    refs.mini.textContent = sent + '/' + (queue.length || countQueue());
    refs.eta.textContent = etaText();
    refs.next.textContent = nextText();
    paintRunway(total);
    paintMode();
    paintReadiness();
    paintBudget();
    paintNextUp();
    const announce = LABELS[state] + '. ' + sent + ' of ' + total + ' sent.';
    if (announce !== lastAnnounce) {
      lastAnnounce = announce;
      refs.announce.textContent = announce;
    }
    paintButtons();
  }

  function countQueue() {
    const key = [
      field('messages').value,
      config.mode,
      config.repeat,
      config.maxSends,
      config.paceMode,
    ].join('\u0000');
    if (key === queueCache.key) return queueCache.count;
    const messages = parsed().messages;
    let count = 0;
    // buildQueue falls back to the default messages on bad input; an empty
    // parse must stay at zero here.
    if (messages.length) {
      try {
        count = C.buildQueue({ ...config, messages }).length;
      } catch (_) {
        count = 0;
      }
    }
    queueCache = { key, count };
    return count;
  }

  function etaText() {
    if (state === 'done') return 'run complete';
    if (state === 'stopped') return 'stopped';
    if (state === 'paused') return 'paused';
    if (config.repeat === 0 && (state === 'running' || state === 'waiting')) return 'until Stop';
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
    const clock = field('clock');
    const now = new Date().toTimeString().slice(0, 5);
    if (clock && clock.textContent !== now) clock.textContent = now;
    // A minimized idle panel only needs the clock. Skip the rest of the DOM
    // writes until there is a run to watch.
    if (config && config.minimized && state === 'idle') return;
    const next = nextText();
    if (refs.next.textContent !== next) refs.next.textContent = next;
    if (state === 'running') refs.eta.textContent = etaText();
    if (state === 'running' || state === 'waiting') {
      paintRate();
      paintPace();
    }
    if (!apiState.token && TOKEN && TOKEN.read(window)) syncDetected(false);
  }

  function rateWindow() {
    return C.windowRate(sendTimes, Date.now(), { windowMs: 60000, minSpanMs: 3000 });
  }

  function rateText() {
    const stats = rateWindow();
    if (!stats.count) {
      if (state === 'running' || state === 'waiting') return '0/min';
      return sent ? 'last run' : '—';
    }
    return stats.rate + '/min';
  }

  function paintRate() {
    if (!refs.rate) return;
    const stats = rateWindow();
    const label = rateText();
    refs.rate.textContent = label;
    const detail = stats.count
      ? stats.count + (stats.count === 1 ? ' send' : ' sends') + ' in the last ' + Math.round(stats.spanMs / 1000) + 's. The rate uses a 60s sliding window.'
      : 'No sends in the last 60 seconds.';
    refs.rate.title = detail;
    refs.rate.setAttribute('aria-label', label + '. ' + detail);
  }

  function paintMode() {
    if (!config) return;
    for (const button of shell.querySelectorAll('[data-pace]')) {
      button.setAttribute('aria-pressed', String(button.dataset.pace === config.paceMode));
    }
    if (refs.modeHint) {
      refs.modeHint.textContent = config.paceMode === 'rage'
        ? 'no delay · 429 aware'
        : config.legitDelay + 's delay';
    }
    if (refs.maxHint) refs.maxHint.textContent = config.paceMode === 'rage' ? 'rage cap 500' : 'legit cap 200';
    if (refs.maxSends) refs.maxSends.max = String(config.paceMode === 'rage' ? C.LIMITS.rageCap : C.LIMITS.hardCap);
  }

  function setRunMode(value) {
    if (!C.PACES.includes(value) || state === 'running' || state === 'waiting' || state === 'paused') return;
    config.paceMode = value;
    const cap = value === 'rage' ? C.LIMITS.rageCap : C.LIMITS.hardCap;
    config.maxSends = Math.min(config.maxSends, cap);
    field('maxSends').value = String(config.maxSends);
    saveConfig();
    summary();
    paint();
  }

  function fillForm() {
    field('messages').value = config.messages.join('\n');
    field('repeat').value = String(config.repeat);
    field('maxSends').value = String(config.maxSends);
    field('legitDelay').value = String(config.legitDelay);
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
    paintMode();
    summary();
  }

  function setState(next) {
    state = next;
    paint();
  }

  function paintReceipt(receipt) {
    if (!refs.receipt) return;
    refs.receipt.hidden = false;
    refs.receipt.dataset.state = receipt.failed || receipt.outcome === 'error' ? 'warn' : 'ok';
    refs.receiptHead.textContent = receipt.label;
    refs.receiptSummary.textContent = receipt.summary;
    refs.receiptSent.textContent = String(receipt.sent);
    refs.receiptFailed.textContent = String(receipt.failed);
    refs.receiptRate.textContent = receipt.rate ? receipt.rate + '/min' : '—';
    refs.receiptElapsed.textContent = C.formatDuration(receipt.elapsedSeconds);
    refs.receiptNote.textContent = (receipt.dryRun ? 'Dry run' : 'Live send')
      + ' · the receipt never includes the token.';
  }

  function showReceipt(outcome, reason) {
    if (!C || typeof C.runReceipt !== 'function') return;
    lastReceipt = C.runReceipt({
      sent,
      failed,
      startedAt: runStartedAt,
      endedAt: Date.now(),
      outcome,
      reason,
      dryRun: config.dryRun,
      paceMode: config.paceMode,
      channel: apiChannel && apiChannel.name ? '#' + apiChannel.name : channelLabel,
      version: VERSION,
    });
    paintReceipt(lastReceipt);
  }

  function hideReceipt() {
    lastReceipt = null;
    if (refs.receipt) {
      refs.receipt.hidden = true;
      refs.receipt.removeAttribute('data-state');
    }
  }

  async function copyReceipt() {
    if (!lastReceipt) return;
    const text = lastReceipt.text;
    try {
      await navigator.clipboard.writeText(text);
      setNotice('Run receipt copied.');
    } catch (_) {
      try {
        const area = document.createElement('textarea');
        area.value = text;
        area.className = 'sr-only';
        shell.appendChild(area);
        area.select();
        document.execCommand('copy');
        area.remove();
        setNotice('Run receipt copied.');
      } catch (_) {
        setNotice('Copy failed. The receipt stays in the panel.', 'bad');
      }
    }
  }

  function dismissReceipt() {
    hideReceipt();
    setNotice('Run receipt dismissed.');
  }

  function stop(reason) {
    if (state === 'idle' || state === 'done' || state === 'stopped') return;
    token += 1;
    nextAt = 0;
    stopClock();
    releaseAudio();
    runViaApi = false;
    setState(reason ? 'stopped' : 'done');
    if (reason) logEntry('warn', reason);
    else logEntry('ok', 'Run complete. ' + sent + ' sent, ' + failed + ' failed.');
    showReceipt(reason ? 'stopped' : 'done', reason || 'Run complete.');
    beep();
  }

  // The live channel check is async. The flag stops a second click from
  // starting a second loop while the first one still waits on the API.
  async function start() {
    if (starting || state === 'running' || state === 'paused' || state === 'waiting') return;
    if (!options) return;
    starting = true;
    try {
      await startRun();
    } finally {
      starting = false;
    }
  }

  async function startRun() {
    const candidate = readForm();
    if (!candidate.messages.length) {
      setNotice('Add at least one message.', 'bad');
      return;
    }
    config = candidate;
    saveConfig();
    summary();
    setNotice('');
    readApiFields();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    const gate = API.startCheck({
      channelId: apiState.channelId,
      token: apiState.token,
      channel: apiChannel,
    });
    if (!gate.ok) {
      setNotice(gate.message, 'bad');
      refs.apiName.textContent = gate.message;
      refs.apiName.className = 'api-name bad';
      return;
    }
    saveApi();
    if (!config.dryRun) {
      const info = await API.verifyChannel({
        channelId: apiState.channelId,
        token: apiState.token,
        channel: apiChannel,
      });
      if (!info.ok) {
        setNotice(info.error, 'bad');
        refs.apiName.textContent = info.error;
        refs.apiName.className = 'api-name bad';
        return;
      }
      apiChannel = info;
      paintApi();
      if (info.direct) {
        setNotice('Direct messages are blocked.', 'bad');
        refs.apiName.textContent = 'Direct messages are blocked.';
        refs.apiName.className = 'api-name bad';
        return;
      }
    }
    runViaApi = true;
    runKey = 'api:' + API.channelId(apiState.channelId);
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
    hideReceipt();
    sent = 0;
    failed = 0;
    index = 0;
    token += 1;
    nextAt = 0;
    runStartedAt = Date.now();
    setState('waiting');
    logEntry('info', 'Run started. ' + apiTarget() + ' · ' + queue.length + ' in queue. ' + (config.dryRun ? 'Dry run.' : 'Live send.'));
    startClock();
    keepAwake();
    run(token);
  }

  function wait(ms, id) {
    const end = Date.now() + ms;
    nextAt = end;
    return new Promise((resolve) => {
      if (!clock && !clockFallback) startClock();
      clockWaiters.add({ end, id, resolve });
    });
  }

  function appendBatch() {
    const size = Math.max(1, Math.min(config.maxSends, C.LIMITS.rageCap));
    const cycles = Math.max(1, Math.ceil(size / Math.max(1, config.messages.length)));
    const batch = C.buildQueue({ ...config, repeat: cycles, maxSends: size });
    const offset = queue.length ? queue[queue.length - 1].cycle + 1 : 0;
    for (const item of batch) {
      queue.push({ ...item, cycle: item.cycle + offset, slot: queue.length });
    }
    return batch.length > 0;
  }

  async function run(id) {
    try {
      const endless = config.repeat === 0;
      if (config.startDelay) {
        const ok = await wait(config.startDelay * 1000, id);
        if (!ok) return;
      }
      if (id !== token) return;
      setState('running');
      runStartedAt = Date.now();
      while (id === token && (endless || index < queue.length) && (endless ? sent < C.LIMITS.infiniteCap : sent < config.maxSends)) {
        if (index >= queue.length) {
          if (!endless || !appendBatch()) break;
          paint();
        }
        if (index > 0) {
          const gap = C.nextGap(config, index);
          if (gap > 0) {
            const ok = await wait(gap, id);
            if (!ok) return;
          }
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
        let attempt = 0;
        while (true) {
          try {
            result = await options.send(text, config, runKey, {
              channelId: apiState.channelId,
              token: apiState.token,
            });
          } catch (error) {
            result = { ok: false, kind: 'other', error: error.message || 'Send failed.' };
          }
          if (!result || result.ok || result.rateLimited) break;
          if (result.kind === '401' || result.kind === '403') break;
          if (attempt >= 2) break;
          attempt += 1;
          const retryMs = 800 * attempt;
          logEntry('warn', apiTarget() + ' · retry ' + attempt + ' in ' + Math.ceil(retryMs / 1000) + 's');
          setNotice('Send failed. Retrying in ' + Math.ceil(retryMs / 1000) + ' second' + (retryMs > 1000 ? 's.' : '.'), 'bad');
          const ready = await wait(retryMs, id);
          if (!ready) return;
          if (id !== token || state !== 'running') return;
        }
        if (id !== token) return;
        if (result && result.ok) {
          index += 1;
          sent += 1;
          recordSend();
          setNotice('');
          logEntry('ok', apiTarget() + ' · ' + (result.dry ? 'dry run' : 'sent') + ' · ' + text);
        } else if (result && result.rateLimited) {
          const seconds = Math.max(1, Math.ceil(Number(result.retryAfter) || 1));
          logEntry('warn', apiTarget() + ' · 429 · wait ' + seconds + 's');
          setNotice('Discord rate limit. Waiting ' + seconds + ' seconds before the next try.', 'bad');
          paint();
          const ok = await wait(API.retryDelayMs(result), id);
          if (!ok) return;
          continue;
        } else {
          failed += 1;
          const kind = (result && result.kind) || 'other';
          const label = kind === '401'
            ? '401 token expired'
            : kind === '403'
              ? '403 no permission'
              : 'other';
          const errorText = (result && result.error) || 'Send failed.';
          rememberError(errorText);
          setNotice(errorText, 'bad');
          logEntry('err', apiTarget() + ' · ' + label + ' · ' + errorText);
          if (failed >= 3) {
            stop('Stopped after 3 failed sends.');
            return;
          }
        }
        paint();
      }
      if (id === token) {
        if (endless && sent >= C.LIMITS.infiniteCap) stop('Safety cap reached (' + C.LIMITS.infiniteCap + ' sends).');
        else if (index >= queue.length) stop();
        else if (sent >= config.maxSends) stop('Run limit reached.');
        else stop();
      }
    } catch (error) {
      rememberError(error.message || 'Run stopped.');
      logEntry('err', error.message || 'Run stopped.');
      token += 1;
      nextAt = 0;
      stopClock();
      releaseAudio();
      runViaApi = false;
      setState('error');
      setNotice(error.message || 'Run stopped.', 'bad');
      showReceipt('error', error.message || 'Run stopped.');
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
    // The worker clock owns the schedule. A hidden tab must not pause the run.
    if (document.hidden) {
      logEntry('info', 'Tab hidden. The worker clock keeps the run.');
    } else if (visibilityHeld && state === 'paused') {
      setNotice('Tab is visible again. Press Resume to continue.');
    }
  }

  function beep() {
    if (!config.sound) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      // Reuse the keep-awake context when it is alive. A fresh one is closed
      // after the tone: a context per run leaves the browser holding them.
      const own = !audioCtx;
      const ctx = audioCtx || new AudioCtx();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 660;
      gain.gain.value = 0.04;
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.09);
      if (own) {
        setTimeout(() => {
          try {
            ctx.close();
          } catch (_) {
            /* already closed */
          }
        }, 400);
      }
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
    const start = area.selectionStart == null ? area.value.length : area.selectionStart;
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

  function paintPresets() {
    if (!refs.presetGrid || !PRESETS) return;
    const term = refs.presetSearch ? String(refs.presetSearch.value || '').trim() : '';
    const items = typeof PRESETS.search === 'function' ? PRESETS.search(term) : PRESETS.PRESETS;
    refs.presetGrid.textContent = '';
    if (refs.presetCount) {
      refs.presetCount.textContent = term
        ? items.length + ' of ' + PRESETS.PRESETS.length
        : PRESETS.PRESETS.length + ' pieces';
    }
    if (refs.presetEmpty) refs.presetEmpty.hidden = items.length > 0;
    const order = ['Dividers', 'Frames', 'Stars', 'Arrows', 'Spacers', 'Text'];
    for (const category of order) {
      const groupItems = items.filter((item) => item.category === category);
      if (!groupItems.length) continue;
      const group = document.createElement('div');
      group.className = 'preset-group';
      const label = document.createElement('span');
      label.textContent = category.toUpperCase();
      const grid = document.createElement('div');
      grid.className = 'preset-grid';
      for (const item of groupItems) {
        const button = document.createElement('button');
        button.className = 'preset';
        button.type = 'button';
        button.dataset.preset = item.id;
        button.setAttribute('aria-label', 'Add ' + category.toLowerCase() + ' piece: ' + item.name);
        const name = document.createElement('b');
        name.textContent = item.name;
        const size = document.createElement('span');
        size.textContent = item.lines > 1 ? item.lines + ' lines' : item.width + ' cols';
        name.appendChild(size);
        const preview = document.createElement(item.block ? 'pre' : 'code');
        preview.textContent = item.text;
        preview.setAttribute('aria-hidden', 'true');
        button.append(name, preview);
        grid.appendChild(button);
      }
      group.append(label, grid);
      refs.presetGrid.appendChild(group);
    }
  }

  function insertPreset(id) {
    const item = PRESETS && PRESETS.byId(id);
    if (!item) return;
    const area = field('messages');
    const value = String(area.value || '');
    const spacer = value && !value.endsWith('\n') ? '\n' : '';
    const start = area.selectionStart == null ? value.length : area.selectionStart;
    const end = area.selectionEnd == null ? start : area.selectionEnd;
    area.setRangeText(spacer + item.payload, start, end, 'end');
    area.focus();
    commitForm();
    setNotice('Added ' + item.name + ' to the message list.');
  }

  function sendRandomPresets() {
    if (!PRESETS || state === 'running' || state === 'waiting' || state === 'paused') return;
    const items = C.shuffled(PRESETS.PRESETS, Math.random);
    config.mode = 'sequence';
    mode('sequence');
    field('messages').value = items.map((item) => item.payload).join('\n');
    field('repeat').value = '1';
    field('maxSends').value = String(items.length);
    commitForm();
    setNotice('All presets are queued in random order.');
    start();
  }

  async function checkUpdate() {
    if (!DOCTOR || !refs.updateBar) return;
    let meta = '';
    let hint = '';
    try {
      if (typeof GM_info !== 'undefined' && GM_info) {
        meta = GM_info.scriptMetaStr || (GM_info.script && GM_info.script.meta) || '';
        hint = (GM_info.script && GM_info.script.updateURL) || '';
      }
    } catch (_) {
      /* The fallback URL below is enough. */
    }
    const result = await DOCTOR.readUpdate(meta, VERSION, {
      updateURL: hint || UPDATE_URL,
      GM: globalThis.GM || null,
    });
    if (!result.ok || !result.newer) return;
    updateUrl = result.downloadURL || result.url;
    refs.updateVersion.textContent = 'v' + result.latest;
    refs.updateLink.href = updateUrl;
    refs.updateBar.hidden = false;
  }

  // Discord listens for keys on document. The panel sits in a shadow root, so
  // Discord sees the host as the target and cancels the key. Stop the key at
  // the panel shell before it leaves the shadow tree. Do not preventDefault:
  // the browser still types, deletes, selects and copies in the field.
  function panelFieldFrom(path) {
    const node = path && path[0];
    if (!node) return null;
    return node === field('apiChannel') || node === field('apiToken') || node === field('messages')
      ? node
      : null;
  }

  function syncFieldInput(input) {
    if (input.id === 'apiChannel' || input.id === 'apiToken') {
      readApiFields();
      apiChannel = null;
      paintTokenAndApi();
      return;
    }
    commitForm();
  }

  function writePaste(input, raw) {
    const kind = input.id === 'apiChannel' ? 'channel' : input.id === 'apiToken' ? 'token' : 'message';
    const clean = C.cleanPaste(kind, raw);
    if (!clean) return false;
    const start = input.selectionStart == null ? input.value.length : input.selectionStart;
    const end = input.selectionEnd == null ? start : input.selectionEnd;
    input.setRangeText(clean, start, end, 'end');
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    return true;
  }

  function pasteAtWindow(event) {
    const input = panelFieldFrom(event.composedPath ? event.composedPath() : []);
    if (!input) return;
    const raw = event.clipboardData ? event.clipboardData.getData('text') : '';
    event.stopPropagation();
    if (!raw) return;
    event.preventDefault();
    writePaste(input, raw);
  }

  let keysBound = false;

  // Discord listens for keys on document. A document capture handler runs
  // before a shadow root listener, so the first guard sits on window capture.
  // The shell listeners below are the second guard for the bubble path.
  function guardPanelKeys() {
    const isTyping = (node) => node && (node.tagName === 'INPUT' || node.tagName === 'TEXTAREA');
    if (!keysBound) {
      keysBound = true;
      for (const type of ['keydown', 'keypress', 'keyup']) {
        window.addEventListener(type, (event) => {
          const input = panelFieldFrom(event.composedPath ? event.composedPath() : []);
          if (input) event.stopPropagation();
        }, true);
      }
      window.addEventListener('paste', pasteAtWindow, true);
      window.addEventListener('cut', (event) => {
        if (panelFieldFrom(event.composedPath ? event.composedPath() : [])) event.stopPropagation();
      }, true);
      window.addEventListener('input', (event) => {
        const input = panelFieldFrom(event.composedPath ? event.composedPath() : []);
        if (!input) return;
        event.stopPropagation();
        syncFieldInput(input);
      }, true);
    }
    for (const type of ['keydown', 'keypress', 'keyup']) {
      shell.addEventListener(type, (event) => {
        const path = event.composedPath ? event.composedPath() : [];
        if (path.indexOf(shell) < 0) return;
        // Tab must reach the next field. The other edit keys are stopped here.
        if (isTyping(path[0]) && event.key !== 'Tab') event.stopPropagation();
      }, true);
      // A key on a tab or a button must reach its own handler first. Stop it
      // after that handler, before the Discord document listener.
      shell.addEventListener(type, (event) => {
        if (event.composedPath && event.composedPath().indexOf(shell) >= 0) event.stopPropagation();
      }, false);
    }
    for (const type of ['paste', 'cut', 'input']) {
      shell.addEventListener(type, (event) => {
        if (event.composedPath && event.composedPath().indexOf(shell) >= 0) event.stopPropagation();
      }, false);
    }
  }

  // A paste is read from the clipboard and written by the panel. The channel
  // field keeps digits only, and the message box keeps its line breaks.
  function pasteIntoField(event) {
    const raw = event.clipboardData ? event.clipboardData.getData('text') : '';
    if (!raw) return;
    event.preventDefault();
    event.stopPropagation();
    writePaste(event.currentTarget, raw);
  }

  function openChannelPath() {
    if (options && options.preview) {
      const override = new URLSearchParams(location.search).get('path');
      if (override) return override;
    }
    return location.pathname;
  }

  function useOpenChannel() {
    const info = C.channelFromPath(openChannelPath());
    if (!info) {
      setNotice('Open a server channel first.', 'bad');
      return;
    }
    if (info.direct) {
      setNotice('Direct messages are blocked.', 'bad');
      return;
    }
    const input = field('apiChannel');
    input.value = String(info.channel || '');
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    setNotice('Channel ID filled from the open channel.');
    input.focus();
  }

  function bind() {
    refs.start.addEventListener('click', start);
    refs.pause.addEventListener('click', pause);
    refs.stop.addEventListener('click', () => stop('Stopped by you.'));
    const copyReceiptButton = shell.querySelector('[data-act="copyReceipt"]');
    if (copyReceiptButton) copyReceiptButton.addEventListener('click', copyReceipt);
    const dismissButton = shell.querySelector('[data-act="dismissReceipt"]');
    if (dismissButton) dismissButton.addEventListener('click', dismissReceipt);
    for (const button of shell.querySelectorAll('[data-mode]')) {
      button.addEventListener('click', () => mode(button.dataset.mode));
    }
    for (const button of shell.querySelectorAll('[data-token]')) {
      button.addEventListener('click', () => insertToken(button.dataset.token));
    }
    for (const button of shell.querySelectorAll('[data-pace]')) {
      button.addEventListener('click', () => setRunMode(button.dataset.pace));
    }
    refs.presetGrid.addEventListener('click', (event) => {
      const button = event.target.closest('[data-preset]');
      if (button) insertPreset(button.dataset.preset);
    });
    if (refs.presetSearch) refs.presetSearch.addEventListener('input', paintPresets);
    refs.randomPresets.addEventListener('click', sendRandomPresets);
    shell.querySelector('[data-act="detect"]').addEventListener('click', detectToken);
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
    refs.mountButton.addEventListener('click', switchMount);
    for (const step of shell.querySelectorAll('[data-goto]')) {
      step.addEventListener('click', () => {
        openTab('compose', false);
        const input = field(step.dataset.goto);
        if (!input) return;
        input.focus();
        if (typeof input.setSelectionRange === 'function') {
          input.setSelectionRange(input.value.length, input.value.length);
        }
      });
    }
    field('file').addEventListener('change', (event) => importConfig(event.target.files[0]));
    field('apiChannel').addEventListener('input', () => {
      readApiFields();
      apiChannel = null;
      paintTokenAndApi();
    });
    field('apiChannel').addEventListener('change', saveApi);
    field('apiToken').addEventListener('input', () => {
      readApiFields();
      paintTokenAndApi();
    });
    field('apiToken').addEventListener('change', saveApi);
    shell.querySelector('[data-act="showToken"]').addEventListener('click', toggleToken);
    shell.querySelector('[data-act="checkChannel"]').addEventListener('click', checkChannel);
    shell.querySelector('[data-act="useChannel"]').addEventListener('click', useOpenChannel);
    for (const id of ['apiChannel', 'apiToken', 'messages']) {
      field(id).addEventListener('paste', pasteIntoField);
    }
    guardPanelKeys();
    shell.querySelector('[data-act="clearApi"]').addEventListener('click', clearApi);
    for (const input of shell.querySelectorAll('input, textarea')) {
      if (input.id === 'apiChannel' || input.id === 'apiToken') continue;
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

  function paintMount() {
    if (!refs.mountButton) return;
    refs.mountButton.textContent = mountMode === 'light' ? 'Use shadow DOM' : 'Use light DOM';
    if (refs.mountNote) {
      refs.mountNote.textContent = mountMode === 'light'
        ? 'Light DOM is the main mount. The panel uses a normal container and prefixed CSS. Use shadow DOM only if the page CSS leaks in.'
        : 'Shadow DOM is optional. Use light DOM if the panel disappears or the page hides it. The page reloads.';
    }
  }

  // This is the escape path for a real Discord page that still cancels keys
  // before they reach the shadow field. The next load uses a normal container.
  function switchMount() {
    const next = mountMode === 'light' ? 'shadow' : 'light';
    try {
      localStorage.setItem(STORE_MOUNT, next);
    } catch (_) {
      setNotice('Browser storage is blocked. The panel cannot switch mount.', 'bad');
      return;
    }
    location.reload();
  }

  function setChannel(label, direct, key) {
    const nextLabel = label || 'no channel';
    const nextKey = key || '';
    if (!runViaApi && runKey && nextKey !== runKey && (state === 'running' || state === 'waiting' || state === 'paused')) {
      stop('Channel changed. Run stopped.');
    }
    channelLabel = nextLabel;
    channelKey = nextKey;
    channelDirect = Boolean(direct);
    paint();
  }

  function savedMount() {
    try {
      return localStorage.getItem(STORE_MOUNT) === 'shadow' ? 'shadow' : 'light';
    } catch (_) {
      return 'light';
    }
  }

  function mount(opts) {
    if (host && document.documentElement.contains(host)) return;
    options = opts;
    mountMode = savedMount();
    config = loadConfig();
    host = document.createElement('div');
    host.id = 'discord-spammer-host';
    host.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:2147483000;';
    if (mountMode === 'light') {
      const template = document.createElement('template');
      template.innerHTML = markup();
      const style = template.content.querySelector('style');
      if (style) style.textContent = scopeCss(style.textContent);
      host.appendChild(template.content);
      shell = host.querySelector('.shell');
    } else {
      host.attachShadow({ mode: 'open' });
      host.shadowRoot.innerHTML = markup();
      shell = host.shadowRoot.querySelector('.shell');
    }
    shell.dataset.mount = mountMode;
    refs = {
      announce: $('#announce'),
      statusMode: $('#statusMode'),
      receipt: $('#receiptCard'),
      receiptHead: $('#receiptHead'),
      receiptSummary: $('#receiptSummary'),
      receiptSent: $('#receiptSent'),
      receiptFailed: $('#receiptFailed'),
      receiptRate: $('#receiptRate'),
      receiptElapsed: $('#receiptElapsed'),
      receiptNote: $('#receiptNote'),
      readyToken: $('#readyToken'),
      readyChannel: $('#readyChannel'),
      readyQueue: $('#readyQueue'),
      queueBoard: $('#queueBoard'),
      queueMeta: $('#queueMeta'),
      queueEmpty: $('#queueEmpty'),
      queueError: $('#queueError'),
      checkChannel: $('[data-act="checkChannel"]'),
      apiBox: $('#apiBox'),
      mountButton: $('[data-act="mount"]'),
      mountNote: $('#mountNote'),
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
      rate: $('#rate'),
      budget: $('#budget'),
      budgetQueue: $('#budgetQueue'),
      budgetLimit: $('#budgetLimit'),
      budgetPeak: $('#budgetPeak'),
      budgetLabel: $('#budgetLabel'),
      budgetDetail: $('#budgetDetail'),
      nextUp: $('#nextUp'),
      nextUpPass: $('#nextUpPass'),
      nextUpText: $('#nextUpText'),
      nextUpMeta: $('#nextUpMeta'),
      modeHint: $('#modeHint'),
      maxHint: $('#maxHint'),
      maxSends: $('#maxSends'),
      mini: $('#mini'),
      log: $('#log'),
      cadenceAvg: $('#cadenceAvg'),
      cadenceBars: $('#cadenceBars'),
      cadencePeak: $('#cadencePeak'),
      cadenceData: $('#cadenceData'),
      paceLabel: $('#paceLabel'),
      paceBars: $('#paceBars'),
      pacePlan: $('#pacePlan'),
      paceData: $('#paceData'),
      runwayLabel: $('#runwayLabel'),
      runwayTrack: $('#runwayTrack'),
      runwayEnd: $('#runwayEnd'),
      runwayDetail: $('#runwayDetail'),
      progressTrack: $('#progressTrack'),
      doctorSummary: $('#doctorSummary'),
      doctorNext: $('#doctorNext'),
      doctorList: $('#doctorList'),
      doctorButton: $('[data-act="doctor"]'),
      apiName: $('#apiName'),
      tokenState: $('#tokenState'),
      presetGrid: $('#presetGrid'),
      presetSearch: $('#presetSearch'),
      presetCount: $('#presetCount'),
      presetEmpty: $('#presetEmpty'),
      randomPresets: $('[data-act="randomPresets"]'),
      updateBar: $('#updateBar'),
      updateVersion: $('#updateVersion'),
      updateLink: $('#updateLink'),
    };
    sendTimes = C.trimSendTimes(loadJson(STORE_CADENCE, []), Date.now(), 120000);
    latest = loadJson(STORE_LATEST, null);
    lastError = loadJson(STORE_ERROR, null);
    document.body.appendChild(host);
    const pos = loadPos();
    if (pos && Number.isFinite(pos.left) && Number.isFinite(pos.top)) {
      host.style.left = pos.left + 'px';
      host.style.top = pos.top + 'px';
      host.style.right = 'auto';
      host.style.bottom = 'auto';
      clampHost();
    }
    loadApi();
    fillForm();
    fillApi();
    paintPresets();
    paint();
    paintCadence();
    paintPace();
    paintMount();
    bind();
    openTab('compose', false);
    logEntry('info', 'Panel ready. ' + (config.dryRun ? 'Dry run is on.' : 'Live send is on.'));
    if (uiTimer) clearInterval(uiTimer);
    uiTimer = setInterval(tick, 500);
    if (!cleanupBound) {
      cleanupBound = true;
      window.addEventListener('pagehide', () => {
        if (uiTimer) clearInterval(uiTimer);
        uiTimer = 0;
        stopClock();
        releaseAudio();
      });
    }
    if (!options.preview) setTimeout(checkUpdate, 1500);
    clampHost();
  }

  return {
    mount,
    setChannel,
    toggleMinimize,
    stop: () => stop('Stopped by keyboard.'),
  };
})();
