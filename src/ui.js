'use strict';

const DS_UI = (function () {
  const C = globalThis.DS_CORE;
  const DOCTOR = globalThis.DS_DOCTOR;
  const API = globalThis.DS_API;
  const TOKEN = globalThis.DS_TOKEN;
  const PRESETS = globalThis.DS_PRESETS;
  const VERSION = '1.87.0';
  const STORE_CONFIG = 'ds.config.v1';
  const STORE_API = 'ds.api.v1';
  const STORE_WEBHOOK = 'ds.webhook.v1';
  const STORE_POS = 'ds.pos.v1';
  const STORE_CADENCE = 'ds.cadence.v1';
  const STORE_LATEST = 'ds.latest.v1';
  const STORE_ERROR = 'ds.lastError.v1';
  const STORE_HISTORY = 'ds.history.v1';
  const STORE_MOUNT = 'ds.mount.v1';
  const STORE_LOG_FILTER = 'ds.logFilter.v1';
  const STORE_REPEATS = 'ds.repeats.v1';
  const STORE_CHANNELS = 'ds.channels.v1';
  const STORE_DRAFTS = 'ds.drafts.v1';
  const UPDATE_URL = 'https://github.com/ezurinho/discord-spammer/releases/latest/download/discord-spammer.meta.js';
  const STORE_UPDATE = 'ds.update.v1';
  const LATEST_TTL = 6 * 60 * 60 * 1000;

  let options = null;
  let host = null;
  let shell = null;
  let refs = {};
  let config = null;
  let state = 'idle';
  let queue = [];
  let failedLines = [];
  let lastFailed = [];
  let index = 0;
  let sent = 0;
  let sentByChannel = {};
  let stormPeak = 0;
  // Round 95: last rate-limit bucket Discord reported for this channel
  // (limit, remaining, resetAfter, at). Null until the first reply.
  let rateBucket = null;
  // Round 108: one bucket per channel ID, so rotation shows the bucket of the
  // channel the next send lands on.
  let rateBuckets = {};
  // Round 93: every send timestamp of the current run, bounded, so the run
  // receipt can print the real pacing (average, peak, total).
  let runSendTimes = [];
  // Round 94: per-kind error counts for the current run (429, 5xx, 403, 401,
  // network, other). The receipt prints the breakdown; the token never enters.
  let runErrors = {};
  const ERROR_KINDS = ['429', '5xx', '403', '401', 'captcha', 'network'];
  let failed = 0;
  let nextAt = 0;
  let token = 0;
  let log = [];
  let logFilter = 'all';
  let lineStates = new Map();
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
  let apiState = { mode: 'token', channelId: '', token: '', extraChannels: '', webhookUrl: '', webhookUsername: '', webhookAvatar: '', webhookThreadName: '', webhookTags: '' };
  let apiChannel = null;
  let apiUser = null;
  let webhookInfo = null;
  let webhookTagList = [];
  let pinList = [];
  let pinsLoaded = false;
  let stickerList = [];
  let emojiList = [];
  let recentMessages = [];
  let recentLoaded = false;
  let recentDeleteArmed = '';
  let recentDeleteTimer = null;
  let recentPicked = [];
  let recentBulkArmed = false;
  let recentBulkTimer = null;
  let reactionUsers = [];
  let reactionsLoaded = false;
  let reactionUsersEmoji = '';
  let reactionUsersMessageId = '';
  let reactionArmed = '';
  let reactionTimer = null;
  let reactionUserArmed = '';
  let reactionUserTimer = null;
  let searchResults = [];
  let searchOffset = 0;
  let searchTotal = 0;
  let searchThreads = {};
  let searchLast = null;
  let searchLoaded = false;
  let archivedThreads = [];
  let archivedLoaded = false;
  let privateArchivedThreads = [];
  let privateArchivedLoaded = false;
  let roleList = [];
  let rolesLoaded = false;
  let roleCounts = null;
  let channelEditLoaded = null;
  let permsResult = null;
  let modArmed = '';
  let modTimer = null;
  let banList = [];
  let banLookup = null;
  let banArmed = '';
  let banTimer = null;
  let roleDeleteArmed = '';
  let roleDeleteTimer = null;
  let roleNewIconData = null;
  let roleEditIconData = null;
  let roleEditIconClear = false;
  let inviteCheck = null;
  let auditEntries = [];
  let auditLoaded = false;
  let bulkBanArmed = '';
  let bulkBanTimer = null;
  let pruneArmed = '';
  let pruneTimer = null;
  let pruneCount = null;
  let eventList = [];
  let eventsLoaded = false;
  let eventArmed = '';
  let eventTimer = null;
  let eventUsers = [];
  let eventUsersEventId = '';
  let eventEditLoaded = null;
  let eventImageData = null;
  let eventImageClear = false;
  let autoModRules = [];
  let autoModLoaded = false;
  let autoModArmed = '';
  let autoModTimer = null;
  let autoModEditLoaded = null;
  let channelResult = null;
  let channelDeleteArmed = '';
  let channelDeleteTimer = null;
  let soundList = [];
  let soundsLoaded = false;
  let defaultSoundList = [];
  let defaultSoundsLoaded = false;
  let soundDeleteArmed = '';
  let soundDeleteTimer = null;
  let soundFileData = null;
  let welcomeScreen = null;
  let welcomeLoaded = false;
  let welcomeEnabledTouched = false;
  let serverInfo = null;
  let serverLoaded = false;
  let previewInfo = null;
  let vanityInfo = null;
  let widgetSettings = null;
  let widgetInfo = null;
  let onboardingInfo = null;
  let onboardingLoaded = false;
  let integrationList = [];
  let integrationsLoaded = false;
  let integrationArmed = '';
  let integrationTimer = null;
  let stageInfo = null;
  let stageArmed = '';
  let stageTimer = null;
  let regionList = [];
  let regionsLoaded = false;
  let roleEditLoaded = null;
  let memberEditLoaded = null;
  let overwriteList = [];
  let overwritesLoaded = false;
  let overwritesChannel = '';
  let overwriteArmed = '';
  let overwriteTimer = null;
  let profileInfo = null;
  let profileLoaded = false;
  let profileAvatarData = null;
  let profileBannerData = null;
  let profileArmed = '';
  let profileTimer = null;
  let pollVoters = [];
  let pollVotersLoaded = false;
  let pollResult = null;
  let pollArmed = '';
  let pollTimer = null;
  let soundEditLoaded = null;
  let voiceStateInfo = null;
  let voiceStateLoaded = false;
  let guildInviteList = [];
  let guildInvitesLoaded = false;
  let guildInviteArmed = '';
  let guildInviteTimer = null;
  let inviteTargetList = [];
  let inviteTargetsLoaded = false;
  let inviteTargetJob = null;
  let guildWebhookList = [];
  let guildWebhooksLoaded = false;
  let emojiManagerList = [];
  let emojiManagerLoaded = false;
  let emojiManagerGuild = '';
  let emojiFileData = null;
  let emojiEditLoaded = null;
  let emojiArmed = '';
  let emojiTimer = null;
  let stickerManagerList = [];
  let stickerManagerLoaded = false;
  let stickerManagerGuild = '';
  let stickerFileData = null;
  let stickerEditLoaded = null;
  let stickerArmed = '';
  let stickerTimer = null;
  let stickerPackList = [];
  let stickerPackLoaded = false;
  let templateList = [];
  let templatesLoaded = false;
  let templatesGuild = '';
  let templateEditLoaded = null;
  let templateArmed = '';
  let templateTimer = null;
  let myGuildList = [];
  let myGuildsLoaded = false;
  let myGuildArmed = '';
  let myGuildTimer = null;
  let dmChannel = null;
  let dmList = [];
  let dmsLoaded = false;
  let userLookup = null;
  let myMemberInfo = null;
  let myMemberLoaded = false;
  let myMemberAvatarData = null;
  let myMemberBannerData = null;
  let webhookList = [];
  let webhooksLoaded = false;
  let webhookDeleteArmed = '';
  let webhookDeleteTimer = null;
  let webhookEditLoaded = null;
  let webhookAvatarData = null;
  let webhookAvatarClear = false;
  let inviteList = [];
  let invitesLoaded = false;
  let inviteResult = null;
  let inviteDeleteArmed = '';
  let inviteDeleteTimer = null;
  let threadList = [];
  let threadEditLoaded = null;
  let threadMembers = [];
  let threadMembersLoaded = false;
  let threadMemberArmed = '';
  let threadMemberTimer = null;
  let memberResults = [];
  let membersLoaded = false;
  let guildChannelList = [];
  let attachmentFiles = [];
  let attachmentAlts = [];
  let attachmentSpoilers = [];
  let editAttachments = [];
  let editLoadedId = '';
  let attachUrls = [];
  let targetInfo = {};
  let runTargets = [];
  // Round 108: frozen run facts for the receipt and the send token, so a live
  // edit during the run cannot change what the receipt says.
  let runMeta = null;
  let runTurn = 0;
  let nextQueueCache = { key: '', queue: [] };
  let runViaApi = false;
  let detectedToken = null;
  let runStartedAt = 0;
  let lastReceipt = null;
  let runSentMessages = [];
  let runPinned = 0;
  let lastSentMessages = [];
  let lastDeleteBusy = false;
  let lastDeleteNote = '';
  let deleteQueue = [];
  let deletePump = false;
  let runHistory = [];
  let updateUrl = '';
  // Round 97: the update bar checks on open and every UPDATE_WATCH_MS, and
  // only the Install button downloads the new script after its SHA-256 checks.
  const UPDATE_WATCH_MS = 30 * 60 * 1000;
  let updateInfo = null;
  let updateBusy = false;
  let updateTimer = 0;
  let updateCheckedAt = 0;
  let runwayKey = '';
  let lastMinute = -1;
  let mountMode = 'light';
  let uiTimer = 0;
  let cleanupBound = false;
  let starting = false;
  let parseCache = { text: null, board: null, messages: [] };
  let queueCache = { key: '', count: 0 };
  let repeatLog = {};
  let recentChannels = [];
  let drafts = [];
  let scheduledAt = 0;
  // Round 105: the last queue actions, so a wrong click can be taken back.
  // The stack lives in this tab only and clears when the text is typed in.
  const QUEUE_UNDO_MAX = 10;
  let queueUndo = [];
  let queueEditFromPanel = false;
  let replaceCaseSensitive = false;

  // The hue rides a registered property so the browser can ease it between
  // keyframes. Registration is per document; @property inside the shadow style
  // is ignored, so it is done once here on the page.
  function registerHueProperty() {
    try {
      const css = globalThis.CSS;
      if (css && typeof css.registerProperty === 'function') {
        css.registerProperty({ name: '--ds-hue', syntax: '<number>', inherits: true, initialValue: '160' });
      }
    } catch (_) {}
  }
  registerHueProperty();

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  // The schedule and its countdown read one clock. A test can replace
  // window.__dsNow to move time without waiting for a real minute.
  function nowMs() {
    return typeof window.__dsNow === 'function' ? Number(window.__dsNow()) : Date.now();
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
    const now = nowMs();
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

  // Round 114: the webhook URL is a secret. It lives in the userscript
  // storage (GM_setValue), never in ds.api.v1, the config, the log or the
  // receipt. Without GM (preview or a plain browser) localStorage still works.
  function webhookStore() {
    try {
      if (typeof GM_getValue === 'function' && typeof GM_setValue === 'function') {
        return {
          get: (key) => GM_getValue(key, ''),
          set: (key, value) => GM_setValue(key, value),
          del: (key) => {
            if (typeof GM_deleteValue === 'function') GM_deleteValue(key);
          },
        };
      }
    } catch (_) {
      /* Fall back to localStorage. */
    }
    return null;
  }

  function loadWebhook() {
    let raw = '';
    const gm = webhookStore();
    if (gm) {
      try {
        raw = String(gm.get(STORE_WEBHOOK) || '');
      } catch (_) {
        raw = '';
      }
    }
    if (!raw) {
      try {
        raw = localStorage.getItem(STORE_WEBHOOK) || '';
      } catch (_) {
        raw = '';
      }
    }
    if (!raw) return { url: '', username: '', avatar: '', threadName: '', tags: '' };
    try {
      const saved = JSON.parse(raw);
      return {
        url: saved && saved.url ? String(saved.url) : '',
        username: saved && saved.username ? String(saved.username).slice(0, 80) : '',
        avatar: saved && saved.avatar ? String(saved.avatar).slice(0, 2048) : '',
        threadName: saved && saved.threadName ? String(saved.threadName).slice(0, 100) : '',
        tags: saved && saved.tags ? String(saved.tags).slice(0, 200) : '',
      };
    } catch (_) {
      return { url: '', username: '', avatar: '', threadName: '', tags: '' };
    }
  }

  function saveWebhook() {
    const raw = JSON.stringify({
      url: apiState.webhookUrl || '',
      username: apiState.webhookUsername || '',
      avatar: apiState.webhookAvatar || '',
      threadName: apiState.webhookThreadName || '',
      tags: apiState.webhookTags || '',
    });
    const gm = webhookStore();
    if (gm) {
      try {
        gm.set(STORE_WEBHOOK, raw);
        try {
          localStorage.removeItem(STORE_WEBHOOK);
        } catch (_) {
          /* The old page copy is optional. */
        }
        return;
      } catch (_) {
        /* Fall back to localStorage. */
      }
    }
    try {
      localStorage.setItem(STORE_WEBHOOK, raw);
    } catch (_) {
      /* The panel still works without storage. */
    }
  }

  function clearWebhook() {
    const gm = webhookStore();
    if (gm) {
      try {
        gm.del(STORE_WEBHOOK);
      } catch (_) {
        /* Storage is optional. */
      }
    }
    try {
      localStorage.removeItem(STORE_WEBHOOK);
    } catch (_) {
      /* Storage is optional. */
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
        mode: apiState.mode === 'webhook' ? 'webhook' : 'token',
        webhook: Boolean(apiState.webhookUrl),
        webhookOk: Boolean(API.parseWebhookUrl(apiState.webhookUrl)),
        webhookName: webhookInfo && webhookInfo.ok ? webhookInfo.name : '',
        webhookChannelId: webhookInfo && webhookInfo.ok ? webhookInfo.channelId : '',
        channelId: apiState.channelId,
        hasToken: Boolean(apiState.token),
        name: apiChannel && apiChannel.name,
        direct: Boolean(apiChannel && apiChannel.direct),
        typeName: apiChannel && apiChannel.typeName ? apiChannel.typeName : '',
        sendable: apiChannel ? apiChannel.sendable !== false : true,
        nsfw: Boolean(apiChannel && apiChannel.nsfw),
        blocked: apiChannel && API.channelBlock ? API.channelBlock(apiChannel) : '',
        slowmode: apiChannel && apiChannel.slowmode ? apiChannel.slowmode : 0,
        channels: C.targetList ? C.targetList(apiState.channelId, apiState.extraChannels).length : 0,
        user: apiUser,
      },
      config,
      receipt: lastReceipt,
      budget: C.runBudget(config, countQueue()),
      nextUp: C.nextUp(nextUpInput()),
      repeats: C.duplicateLines(parsed().messages),
      latest,
      lastError,
    };
  }

  function renderDoctor(report) {
    refs.doctorSummary.textContent = report.summary + ' · checked ' + new Date(report.checkedAt).toTimeString().slice(0, 5);
    refs.doctorNext.textContent = report.nextStep || '';
    if (refs.checkBadge) {
      const issues = Number(report.warnings) || 0;
      refs.checkBadge.hidden = !issues;
      refs.checkBadge.textContent = issues > 99 ? '99+' : String(issues);
      refs.checkBadge.title = issues + (issues === 1 ? ' check needs a look' : ' checks need a look');
    }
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
    const plan = C.runwayPlan(config, total, nowMs());
    // A Rage run paints after every send. The plan is the same each time, so
    // one key skips hundreds of needless DOM writes. With a send window the
    // plan changes as the clock moves, so the detail and the finish time are
    // part of the key.
    const key = plan.sends + '|' + plan.totalSeconds + '|' + plan.breaks + '|' + plan.label + '|' + plan.detail;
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

  function activeRun() {
    return state === 'running' || state === 'paused' || state === 'waiting' || state === 'window' || state === 'scheduled';
  }

  // The input for core.nextUp. During a run it reads the real queue slot, the
  // real rotation turn and the frozen targets. While idle it builds a preview
  // queue once per config, so shuffle and random show the true first pick and
  // stay still between paints.
  function nextUpInput() {
    const messages = parsed().messages;
    if (activeRun() && queue.length) {
      return {
        messages,
        queue,
        index,
        sent,
        repeat: runMeta && runMeta.repeat !== undefined ? runMeta.repeat : config.repeat,
        limit: runMeta && runMeta.maxSends !== undefined ? runMeta.maxSends : config.maxSends,
        turn: runTurn,
        rotation: runMeta && runMeta.targets && runMeta.targets.length ? runMeta.targets : runTargets,
      };
    }
    const key = [config.mode, config.repeat, config.maxSends, config.paceMode, messages.join('\u0000')].join('\u0001');
    if (nextQueueCache.key !== key) {
      let built = [];
      try {
        built = C.buildQueue({ ...config, messages });
      } catch (_) {
        built = [];
      }
      nextQueueCache = { key, queue: built };
    }
    return {
      messages,
      queue: nextQueueCache.queue,
      index: 0,
      sent: 0,
      repeat: config.repeat,
      limit: config.maxSends,
      turn: 0,
      rotation: webhookMode() ? ['webhook'] : (C.targetList ? C.targetList(apiState.channelId, apiState.extraChannels) : []),
    };
  }

  function paintNextUp() {
    if (!refs.nextUp) return;
    const input = nextUpInput();
    const plan = C.nextUp(input);
    // Show the line as it will leave: tokens filled with the next send's
    // index and pass, mass mentions already stripped like the live send. The
    // channel tokens name the channel the next send really lands on.
    const isWebhook = webhookMode();
    const rotation = input.rotation && input.rotation.length
      ? input.rotation
      : (isWebhook ? ['webhook'] : (C.targetList ? C.targetList(apiState.channelId, apiState.extraChannels) : []));
    const nextChannelId = C.targetAt ? C.targetAt(rotation, input.turn || 0) : (rotation[0] || '');
    const nextInfo = nextChannelId && targetInfo[nextChannelId] ? targetInfo[nextChannelId] : null;
    const nextChannelLabel = isWebhook
      ? webhookLabel()
      : (nextChannelId
        ? (nextInfo && nextInfo.name ? '#' + nextInfo.name : 'channel ' + nextChannelId)
        : '');
    const shown = plan.hasNext
      ? C.renderMessage(plan.text, {
        index: activeRun() && queue.length ? index : 0,
        total: plan.count,
        cycle: Math.max(0, plan.pass - 1),
        channel: nextChannelLabel,
        channelId: nextChannelId,
        variables: field('variables') ? field('variables').value : config.variables,
      })
      : plan.detail;
    refs.nextUp.dataset.state = plan.hasNext ? 'ready' : 'empty';
    refs.nextUpPass.textContent = plan.hasNext
      ? 'line ' + plan.index + '/' + plan.count + ' · pass ' + plan.passLabel
      : plan.label;
    refs.nextUpText.textContent = plan.hasNext ? shown.replace(/\s+/g, ' ') : plan.detail;
    refs.nextUpText.title = shown;
    refs.nextUpMeta.textContent = plan.hasNext
      ? shown.length + ' chars at the next send.'
      : 'The preview never includes the token.';
    refs.nextUp.setAttribute('aria-label', 'Next up: ' + (plan.hasNext ? plan.label + '. ' + shown : plan.label + '. ' + plan.detail));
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

  // Round 92: cadence timestamps are written at most every 400 ms (trailing
  // save), so a rage storm does not hit localStorage on every send.
  let cadenceSaveAt = 0;
  let cadenceTimer = 0;
  function saveCadence() {
    const now = Date.now();
    if (now - cadenceSaveAt >= 400) {
      cadenceSaveAt = now;
      saveJson(STORE_CADENCE, sendTimes);
      return;
    }
    if (!cadenceTimer) {
      cadenceTimer = setTimeout(() => {
        cadenceTimer = 0;
        cadenceSaveAt = Date.now();
        saveJson(STORE_CADENCE, sendTimes);
      }, 400);
    }
  }

  // Round 92: storm meter line, shown while a rage burst is active and for a
  // few seconds after it. Peak is kept per run.
  function paintStorm() {
    if (!refs.storm) return;
    const now = Date.now();
    const st = C.stormRate(sendTimes, now);
    if (st.peak > stormPeak) stormPeak = st.peak;
    const active = state === 'running' || state === 'waiting' || state === 'window';
    const show = st.count > 0 && (config.paceMode === 'rage' || active);
    if (!show) {
      if (!refs.storm.hidden) refs.storm.hidden = true;
      return;
    }
    const line = 'storm ' + st.perSec.toFixed(1) + ' msg/s · peak ' + stormPeak + '/s · ' + st.count + ' in ' + Math.round(st.windowMs / 1000) + 's';
    if (refs.storm.textContent !== line) refs.storm.textContent = line;
    refs.storm.hidden = false;
    refs.storm.dataset.kind = config.paceMode;
  }

  // Round 95: rate-limit bucket meter, read from Discord's response headers
  // (X-RateLimit-Limit / -Remaining / -Reset-After). Hidden until the first
  // reply; turns red when the bucket is empty and counts the reset down.
  function bucketForNext() {
    if (activeRun() && runMeta && runMeta.targets && runMeta.targets.length) {
      const nextChannel = C.targetAt ? C.targetAt(runMeta.targets, runTurn) : runMeta.targets[0];
      if (nextChannel && rateBuckets[nextChannel]) return rateBuckets[nextChannel];
    }
    return rateBucket;
  }

  function paintBucket() {
    if (!refs.bucket) return;
    const bucket = bucketForNext();
    const line = typeof C.rateLine === 'function' ? C.rateLine(bucket, Date.now()) : '';
    if (!line) {
      if (!refs.bucket.hidden) refs.bucket.hidden = true;
      return;
    }
    if (refs.bucket.textContent !== line) refs.bucket.textContent = line;
    refs.bucket.hidden = false;
    refs.bucket.dataset.state = bucket && bucket.remaining <= 0 ? 'empty' : 'ok';
  }

  function recordSend() {
    const now = Date.now();
    sendTimes = C.trimSendTimes([...sendTimes, now], now, 120000);
    runSendTimes.push(now);
    if (runSendTimes.length > 20000) runSendTimes.splice(0, runSendTimes.length - 20000);
    saveCadence();
    paintCadence();
    paintPace();
    paintRate();
  }

  // Round 94: count one error of a kind for the run receipt breakdown. Unknown
  // kinds fold into 'other'.
  function noteError(kind) {
    const key = ERROR_KINDS.includes(kind) ? kind : 'other';
    runErrors[key] = (runErrors[key] || 0) + 1;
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
    const extra = field('apiExtra');
    const webhook = field('apiWebhook');
    const webhookName = field('webhookName');
    const webhookAvatar = field('webhookAvatar');
    const webhookThreadName = field('webhookThreadName');
    const webhookTags = field('webhookTags');
    apiState = {
      mode: apiState.mode === 'webhook' ? 'webhook' : 'token',
      channelId: String(field('apiChannel').value || '').trim(),
      token: String(field('apiToken').value || '').trim(),
      extraChannels: extra ? String(extra.value || '').trim() : '',
      webhookUrl: webhook ? String(webhook.value || '').trim() : (apiState.webhookUrl || ''),
      webhookUsername: webhookName ? String(webhookName.value || '').trim().slice(0, 80) : (apiState.webhookUsername || ''),
      webhookAvatar: webhookAvatar ? String(webhookAvatar.value || '').trim().slice(0, 2048) : (apiState.webhookAvatar || ''),
      webhookThreadName: webhookThreadName ? String(webhookThreadName.value || '').trim().slice(0, 100) : (apiState.webhookThreadName || ''),
      webhookTags: webhookTags ? String(webhookTags.value || '').trim().slice(0, 200) : (apiState.webhookTags || ''),
    };
  }

  function loadApi() {
    const saved = loadJson(STORE_API, null);
    const webhook = loadWebhook();
    detectedToken = TOKEN ? TOKEN.read(window) : null;
    let tokenValue = detectedToken ? detectedToken.token : '';
    if (saved && saved.token) {
      // Migration: an old token in the page record moves to the token store,
      // and the page record is rewritten without it.
      if (!tokenValue && TOKEN && TOKEN.isToken(saved.token)) {
        const moved = TOKEN.save(window, saved.token, { force: true });
        tokenValue = moved ? moved.token : String(saved.token);
        detectedToken = moved || detectedToken;
      }
      saveJson(STORE_API, {
        mode: saved.mode === 'webhook' ? 'webhook' : 'token',
        channelId: saved.channelId ? String(saved.channelId) : '',
        extraChannels: saved.extraChannels ? String(saved.extraChannels) : '',
      });
    }
    apiState = {
      mode: saved && saved.mode === 'webhook' ? 'webhook' : 'token',
      channelId: saved && saved.channelId ? String(saved.channelId) : '',
      token: tokenValue,
      extraChannels: saved && saved.extraChannels ? String(saved.extraChannels) : '',
      webhookUrl: webhook.url,
      webhookUsername: webhook.username,
      webhookAvatar: webhook.avatar,
      webhookThreadName: webhook.threadName,
      webhookTags: webhook.tags,
    };
    webhookInfo = null;
  }

  function saveApi() {
    // The token never goes into the page storage. It lives in the token store
    // (GM_setValue when available), so a manual token also survives a reload.
    if (TOKEN && TOKEN.isToken(apiState.token)) TOKEN.save(window, apiState.token, { force: true });
    saveJson(STORE_API, {
      mode: apiState.mode === 'webhook' ? 'webhook' : 'token',
      channelId: apiState.channelId,
      extraChannels: apiState.extraChannels || '',
    });
    saveWebhook();
  }

  // Recent channels: five IDs with the name Discord returned. The list lives
  // in this browser, never holds the token, and a click fills the channel ID.
  function loadChannels() {
    if (!C || typeof C.pushChannel !== 'function') return [];
    return C.pushChannel(loadJson(STORE_CHANNELS, []), null, C.CHANNELS_MAX);
  }

  function rememberChannel(input) {
    if (!C || typeof C.pushChannel !== 'function') return;
    const entry = C.channelEntry(input);
    if (!entry) return;
    entry.at = Date.now();
    recentChannels = C.pushChannel(recentChannels, entry, C.CHANNELS_MAX);
    saveJson(STORE_CHANNELS, recentChannels);
    paintChannels();
  }

  function paintChannels() {
    if (!refs.recentChannels) return;
    const rows = Array.isArray(recentChannels) ? recentChannels : [];
    refs.recentChannels.hidden = !rows.length;
    const current = API.channelId(apiState.channelId);
    const key = rows.map((row) => row.id + '|' + row.name + '|' + (row.id === current ? '1' : '0')).join('\n');
    if (refs.recentChannels.dataset.channelKey === key) return;
    refs.recentChannels.dataset.channelKey = key;
    refs.recentChannels.textContent = '';
    for (const row of rows) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.recent = row.id;
      button.textContent = C.channelLine(row);
      button.title = row.name ? '#' + row.name + ' · ' + row.id : row.id;
      button.setAttribute('aria-pressed', String(row.id === current));
      button.setAttribute('aria-label', 'Use channel ' + (row.name ? '#' + row.name : row.id));
      refs.recentChannels.appendChild(button);
    }
  }

  function useRecentChannel(id) {
    if (state === 'running' || state === 'waiting' || state === 'window' || state === 'paused' || state === 'scheduled') return;
    const row = (Array.isArray(recentChannels) ? recentChannels : []).find((item) => item.id === id);
    if (!row) return;
    const input = field('apiChannel');
    input.value = row.id;
    if (refs.channelPickRow) refs.channelPickRow.hidden = true;
    apiState.channelId = row.id;
    apiState.token = String(field('apiToken').value || '').trim();
    apiState.extraChannels = String((field('apiExtra') && field('apiExtra').value) || '').trim();
    apiChannel = row.name ? { ok: true, id: row.id, name: row.name, type: 0, direct: false } : null;
    if (apiChannel) targetInfo[row.id] = apiChannel;
    saveApi();
    // Using a chip counts as using the channel: it goes back to the top.
    rememberChannel({ id: row.id, name: row.name });
    paintTokenAndApi();
    setNotice('Channel set to ' + (row.name ? '#' + row.name : row.id) + '.');
  }

  function tokenTime(entry) {
    if (!entry || !entry.at) return 'now';
    const date = new Date(entry.at);
    return Number.isNaN(date.getTime()) ? 'now' : date.toTimeString().slice(0, 5);
  }

  function paintToken() {
    if (!refs.tokenState) return;
    const pending = TOKEN && typeof TOKEN.pending === 'function' ? TOKEN.pending(window) : null;
    if (pending && pending.token !== apiState.token) {
      refs.tokenState.textContent = 'Another token was seen. Press Detect again to use it.';
      refs.tokenState.className = 'token-state';
      return;
    }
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
    let found = null;
    if (force && typeof TOKEN.adoptPending === 'function') found = TOKEN.adoptPending(window);
    if (!found) found = TOKEN.read(window);
    if (!found) {
      paintToken();
      return;
    }
    detectedToken = found;
    if (force || !apiState.token) {
      apiState.token = found.token;
      field('apiToken').value = found.token;
      apiUser = null;
      saveApi();
    }
    paintApi();
  }

  function detectToken() {
    if (!TOKEN) return;
    // A different token seen in a header waits as pending; Detect again uses it.
    let found = typeof TOKEN.adoptPending === 'function' ? TOKEN.adoptPending(window) : null;
    if (!found) found = TOKEN.detect(document, window, { keepFirst: false });
    if (!found) {
      detectedToken = TOKEN.read(window);
      paintToken();
      setNotice('No token found. Paste one by hand.');
      return;
    }
    detectedToken = found;
    apiState.token = found.token;
    field('apiToken').value = found.token;
    apiUser = null;
    saveApi();
    paintApi();
    setNotice('Token detected at ' + tokenTime(found) + '.');
    logEntry('info', 'Token detected. The value stays hidden.');
  }

  // Round 109: read the account behind the token. It shows who will send and
  // catches an expired token before a run. The token stays hidden.
  async function checkToken() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      apiUser = null;
      paintApiUser();
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    const button = shell.querySelector('[data-act="checkToken"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Checking...';
    }
    try {
      const info = await API.currentUser({ token: apiState.token, origin: apiOrigin() });
      apiUser = info;
      paintApiUser();
      if (info.ok) {
        setNotice('Token belongs to @' + info.username + '.');
        logEntry('info', 'Token account checked: @' + info.username + '.');
      } else {
        setNotice(info.error, 'bad');
        logEntry('err', 'Token check failed: ' + info.error);
      }
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'Check token';
      }
    }
  }

  function fillApi() {
    field('apiChannel').value = apiState.channelId;
    field('apiToken').value = apiState.token;
    if (field('apiExtra')) field('apiExtra').value = apiState.extraChannels || '';
    if (field('apiWebhook')) field('apiWebhook').value = apiState.webhookUrl || '';
    if (field('webhookName')) field('webhookName').value = apiState.webhookUsername || '';
    if (field('webhookAvatar')) field('webhookAvatar').value = apiState.webhookAvatar || '';
    if (field('webhookThreadName')) field('webhookThreadName').value = apiState.webhookThreadName || '';
    if (field('webhookTags')) field('webhookTags').value = apiState.webhookTags || '';
    paintApiMode();
    syncDetected(false);
    paintTokenAndApi();
  }

  function apiTarget() {
    return API.target({ channelId: apiState.channelId, name: apiChannel && apiChannel.name });
  }

  // The API base follows the page host: ptb and canary keep the request on
  // their own origin. Any other host (preview) falls back to discord.com.
  function apiOrigin() {
    try {
      return C.isDiscordHost(location.host) ? location.origin : '';
    } catch (_) {
      return '';
    }
  }

  function paintApiUser() {
    const node = refs.apiUser;
    if (!node) return;
    if (webhookMode()) {
      node.hidden = true;
      node.textContent = '';
      node.className = 'api-user';
      return;
    }
    if (!apiUser) {
      node.hidden = true;
      node.textContent = '';
      node.className = 'api-user';
      return;
    }
    node.hidden = false;
    if (apiUser.ok) {
      const name = apiUser.username ? '@' + apiUser.username : 'account ' + apiUser.id;
      node.textContent = 'Account ' + name + (apiUser.bot ? ' · bot' : '') + ' · ID ' + apiUser.id;
      node.className = 'api-user ' + (apiUser.bot ? 'warn' : 'ok');
      return;
    }
    node.textContent = apiUser.error || 'Token check failed.';
    node.className = 'api-user bad';
  }

  // Round 110: a forum or media channel takes threads, not messages. Show the
  // thread starter box only for those two types and list the tags Discord
  // returned. A forum that needs a tag asks for one before the request.
  function paintThreadBox() {
    const box = refs.threadBox;
    if (!box) return;
    const info = apiChannel;
    const show = Boolean(info && (info.type === 15 || info.type === 16));
    box.hidden = !show;
    if (!show) return;
    const tags = Array.isArray(info.availableTags) ? info.availableTags : [];
    const required = (Number(info.flags) & 16) === 16;
    const hint = box.querySelector('.thread-hint');
    if (hint) {
      hint.textContent = required
        ? (tags.length
          ? 'This forum needs a tag. The first queue line starts the thread.'
          : 'This forum needs a tag, but Discord returned no tags.')
        : 'The first queue line starts the thread.';
    }
    const tagField = refs.threadTagField;
    const select = refs.threadTag;
    if (!tagField || !select) return;
    tagField.hidden = tags.length === 0;
    if (!tags.length) return;
    const current = select.value;
    select.innerHTML = '';
    const none = document.createElement('option');
    none.value = '';
    none.textContent = required ? 'pick a tag' : 'no tag';
    select.appendChild(none);
    for (const tag of tags) {
      const option = document.createElement('option');
      option.value = tag.id;
      option.textContent = tag.name || tag.id;
      select.appendChild(option);
    }
    if (tags.some((tag) => tag.id === current)) select.value = current;
  }

  function webhookMode() {
    return apiState.mode === 'webhook';
  }

  function webhookLabel() {
    if (webhookInfo && webhookInfo.ok && webhookInfo.name) return 'webhook "' + webhookInfo.name + '"';
    return 'webhook';
  }

  function paintApiMode() {
    const webhook = webhookMode();
    if (refs.tokenFields) refs.tokenFields.hidden = webhook;
    if (refs.webhookFields) refs.webhookFields.hidden = !webhook;
    for (const node of shell.querySelectorAll('[data-token-only]')) node.hidden = webhook;
    for (const node of shell.querySelectorAll('[data-webhook-only]')) node.hidden = !webhook;
    for (const button of shell.querySelectorAll('[data-api-mode]')) {
      const on = button.dataset.apiMode === apiState.mode;
      button.classList.toggle('on', on);
      button.setAttribute('aria-pressed', String(on));
    }
    if (refs.apiTitle) refs.apiTitle.textContent = webhook ? 'SEND BY WEBHOOK' : 'SEND BY API';
    if (refs.apiSub) refs.apiSub.textContent = webhook ? 'Discord webhook' : 'Discord API v9';
    if (refs.apiNote) {
      refs.apiNote.textContent = webhook
        ? 'The webhook URL stays in this browser and is never logged. A webhook sends without your token. Dry run makes no API call.'
        : 'The token stays in this browser and is never logged. Tampermonkey keeps it in its own storage, away from the page. Dry run makes no API call.';
    }
    if (webhook) {
      if (refs.threadBox) refs.threadBox.hidden = true;
      if (refs.apiUser) {
        refs.apiUser.hidden = true;
        refs.apiUser.textContent = '';
      }
    }
  }

  function setApiMode(next) {
    if (state === 'running' || state === 'waiting' || state === 'window' || state === 'paused' || state === 'scheduled') {
      setNotice('Stop the run before changing the send mode.', 'bad');
      return;
    }
    const mode = next === 'webhook' ? 'webhook' : 'token';
    if (apiState.mode === mode) return;
    readApiFields();
    apiState.mode = mode;
    saveApi();
    paintApiMode();
    paintApi();
    paintReadiness();
    paintPreflight();
    paint();
    setNotice(mode === 'webhook'
      ? 'Webhook mode. Sends go through the webhook URL.'
      : 'Token mode. Sends go through the Discord API with your token.');
  }

  function toggleWebhook() {
    const input = field('apiWebhook');
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    const button = shell.querySelector('[data-act="showWebhook"]');
    if (button) {
      button.textContent = show ? 'Hide' : 'Show';
      button.setAttribute('aria-pressed', String(show));
    }
    input.focus();
  }

  async function checkWebhook() {
    readApiFields();
    saveApi();
    if (!API.parseWebhookUrl(apiState.webhookUrl)) {
      webhookInfo = null;
      paintApi();
      setNotice('Webhook URL is not valid.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="checkWebhook"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Checking...';
    }
    try {
      const info = await API.webhookInfo({ webhookUrl: apiState.webhookUrl, origin: apiOrigin() });
      webhookInfo = info;
      paintApi();
      if (info.ok) {
        const name = info.name ? '"' + info.name + '"' : 'webhook';
        const channel = info.channelId ? ' · channel ' + info.channelId : '';
        setNotice('Webhook checked: ' + name + channel + '.');
        logEntry('info', 'Webhook checked: ' + name + channel + '.');
      } else {
        setNotice(info.error, 'bad');
        logEntry('err', 'Webhook check failed: ' + info.error);
      }
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'Check webhook';
      }
    }
  }

  // Round 144: the channel info card under the channel line. It shows the
  // extra fields from GET /channels/{id}: activity, pins, position, voice,
  // forum and group DM details. The last message has edit, reply and copy.
  function paintChannelInfo() {
    const box = refs.channelInfoList;
    if (!box) return;
    box.textContent = '';
    const info = apiChannel;
    if (webhookMode() || !info || !info.id) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const rows = [];
    const addRow = (title, meta, small, actions) => {
      const row = document.createElement('div');
      row.className = 'pin-row channel-info-row';
      const main = document.createElement('div');
      main.className = 'pin-main channel-info-main';
      if (title) {
        const b = document.createElement('b');
        b.textContent = title;
        main.appendChild(b);
      }
      if (meta) {
        const span = document.createElement('span');
        span.textContent = meta;
        main.appendChild(span);
      }
      if (small) {
        const note = document.createElement('small');
        note.textContent = small;
        main.appendChild(note);
      }
      row.appendChild(main);
      if (actions && actions.length) {
        const wrap = document.createElement('div');
        wrap.className = 'recent-actions';
        for (const action of actions) wrap.appendChild(action);
        row.appendChild(wrap);
      }
      rows.push(row);
    };
    const typeName = info.typeName || (info.direct ? 'direct message' : 'text');
    const head = ['ID ' + info.id, typeName];
    if (info.position !== null && info.position !== undefined) head.push('position ' + info.position);
    addRow(info.name ? '#' + info.name : 'channel ' + info.id, head.join(' · '));
    const activity = [];
    if (info.totalMessageSent > 0) activity.push(info.totalMessageSent + (info.totalMessageSent === 1 ? ' message sent' : ' messages sent'));
    if (info.lastPinTimestamp) activity.push('last pin ' + info.lastPinTimestamp.slice(0, 10));
    if (activity.length) addRow('', activity.join(' · '));
    if (info.lastMessageId) {
      const when = API.snowflakeTime ? API.snowflakeTime(info.lastMessageId) : '';
      const meta = 'last message ' + info.lastMessageId;
      const small = when ? when.slice(0, 16).replace('T', ' ') : '';
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.dataset.act = 'channelInfoEdit';
      edit.textContent = 'edit';
      edit.addEventListener('click', () => recentEdit(info.lastMessageId));
      const reply = document.createElement('button');
      reply.type = 'button';
      reply.dataset.act = 'channelInfoReply';
      reply.textContent = 'reply';
      reply.addEventListener('click', () => recentReply(info.lastMessageId));
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.dataset.act = 'channelInfoCopy';
      copy.textContent = 'copy';
      copy.addEventListener('click', () => copyChannelLastMessage(info.lastMessageId));
      addRow('', meta, small, [edit, reply, copy]);
    }
    const structure = [];
    if (info.parentId) structure.push('parent ' + info.parentId);
    if (info.overwriteCount > 0) structure.push(info.overwriteCount + (info.overwriteCount === 1 ? ' overwrite' : ' overwrites'));
    if (info.flags > 0) {
      const names = Array.isArray(info.flagNames) && info.flagNames.length ? info.flagNames.join(', ') : String(info.flags);
      structure.push('flags ' + names);
    }
    if (structure.length) addRow('', structure.join(' · '));
    const voice = [];
    if (info.bitrate > 0) voice.push('bitrate ' + info.bitrate);
    if (info.userLimit > 0) voice.push('user limit ' + info.userLimit);
    if (info.rtcRegion) voice.push('region ' + info.rtcRegion);
    if (info.videoQualityMode === 2) voice.push('video 720p');
    if (voice.length) addRow('', voice.join(' · '));
    const forum = [];
    if (info.defaultThreadRateLimitPerUser > 0) forum.push('thread slowmode ' + info.defaultThreadRateLimitPerUser + ' s');
    if (info.defaultSortOrder === 0) forum.push('forum sort latest activity');
    if (info.defaultSortOrder === 1) forum.push('forum sort creation date');
    if (info.defaultForumLayout === 1) forum.push('forum layout list');
    if (info.defaultForumLayout === 2) forum.push('forum layout gallery');
    if (info.defaultReactionEmoji) {
      const emoji = info.defaultReactionEmoji.emojiName || info.defaultReactionEmoji.emojiId;
      if (emoji) forum.push('default reaction ' + emoji);
    }
    if (Array.isArray(info.availableTags) && info.availableTags.length) {
      forum.push(info.availableTags.length + (info.availableTags.length === 1 ? ' tag' : ' tags'));
    }
    if (Array.isArray(info.appliedTags) && info.appliedTags.length) {
      forum.push(info.appliedTags.length + (info.appliedTags.length === 1 ? ' applied tag' : ' applied tags'));
    }
    if (forum.length) addRow('', forum.join(' · '));
    const thread = [];
    if (info.memberCount > 0) thread.push(info.memberCount + (info.memberCount === 1 ? ' member' : ' members'));
    if (info.messageCount > 0) thread.push(info.messageCount + (info.messageCount === 1 ? ' message' : ' messages'));
    if (thread.length) addRow('', thread.join(' · '));
    const dm = [];
    if (info.recipientCount > 0) dm.push(info.recipientCount + (info.recipientCount === 1 ? ' recipient' : ' recipients'));
    if (info.ownerId) dm.push('owner ' + info.ownerId);
    if (info.icon) dm.push('icon ' + info.icon);
    if (info.managed) dm.push('managed');
    if (info.applicationId) dm.push('app ' + info.applicationId);
    if (dm.length) addRow('', dm.join(' · '));
    if (info.topic) addRow('', '', 'topic: ' + info.topic);
    for (const row of rows) box.appendChild(row);
  }

  async function copyChannelLastMessage(id) {
    if (!id) return;
    try {
      await navigator.clipboard.writeText(id);
      setNotice('Last message ID copied.');
    } catch (_) {
      setNotice('Copy failed. The ID stays in the panel.', 'bad');
    }
  }

  function paintApi() {
    paintApiUser();
    const node = refs.apiName;
    if (webhookMode()) {
      if (refs.threadBox) refs.threadBox.hidden = true;
      const stateNode = refs.webhookState;
      const parts = API.parseWebhookUrl(apiState.webhookUrl);
      if (stateNode) {
        if (!apiState.webhookUrl) {
          stateNode.textContent = 'No webhook saved. Paste the webhook URL from Discord.';
          stateNode.className = 'token-state';
        } else if (!parts) {
          stateNode.textContent = 'Webhook URL is not valid.';
          stateNode.className = 'token-state bad';
        } else if (webhookInfo && webhookInfo.ok) {
          stateNode.textContent = 'Webhook URL saved in this browser.';
          stateNode.className = 'token-state ok';
        } else if (webhookInfo && !webhookInfo.ok) {
          stateNode.textContent = 'Webhook URL saved in this browser.';
          stateNode.className = 'token-state';
        } else {
          stateNode.textContent = 'Not checked. Press Check webhook to read its name.';
          stateNode.className = 'token-state';
        }
      }
      if (!node) return;
      if (!apiState.webhookUrl) {
        node.textContent = 'Add a webhook URL.';
        node.className = 'api-name';
      } else if (!parts) {
        node.textContent = 'Webhook URL is not valid.';
        node.className = 'api-name bad';
      } else if (webhookInfo && webhookInfo.ok) {
        const name = webhookInfo.name ? ' "' + webhookInfo.name + '"' : '';
        const channel = webhookInfo.channelId ? ' · channel ' + webhookInfo.channelId : '';
        node.textContent = 'Webhook' + name + channel + ' · ready';
        node.className = 'api-name ok';
      } else if (webhookInfo && !webhookInfo.ok) {
        node.textContent = webhookInfo.error || 'Webhook check failed.';
        node.className = 'api-name bad';
      } else {
        node.textContent = 'Not checked. Press Check webhook to read its name.';
        node.className = 'api-name';
      }
      paintWebhookTags();
      paintPreview();
      return;
    }
    paintThreadBox();
    paintChannelInfo();
    if (!node) return;
    const hasId = Boolean(API.channelId(apiState.channelId));
    const hasToken = Boolean(API.token(apiState.token));
    const blocked = apiChannel && API.channelBlock ? API.channelBlock(apiChannel) : '';
    if (blocked) {
      node.textContent = blocked;
      node.className = 'api-name bad';
      return;
    }
    if (apiChannel && apiChannel.name) {
      const slow = C.slowmodeSeconds ? C.slowmodeSeconds(apiChannel.slowmode) : 0;
      const rotating = C.rotationText ? C.rotationText(C.targetList(apiState.channelId, apiState.extraChannels).length) : '';
      const kind = apiChannel.typeName && apiChannel.typeName !== 'text' ? ' · ' + apiChannel.typeName : '';
      const nsfw = apiChannel.nsfw ? ' · nsfw' : '';
      node.textContent = '#' + apiChannel.name + (slow ? ' · slowmode ' + slow + ' s' : '') + kind + nsfw + ' · channel ready'
        + (rotating ? ' · rotates over ' + rotating : '');
      node.className = 'api-name ok';
      paintPreview();
      return;
    }
    node.className = 'api-name';
    node.textContent = !hasId || !hasToken
      ? 'Add a channel ID and a token.'
      : 'Not checked. Press Check channel to read its name.';
  }


  // The send window line under the two time fields: all day, a real window,
  // or a short ask when only one of the two times is filled.
  function paintWindowNote() {
    const node = refs.windowNote;
    if (!node) return;
    const from = field('windowFrom').value;
    const to = field('windowTo').value;
    const range = C.windowRange(from, to);
    node.classList.toggle('on', Boolean(range));
    node.textContent = range
      ? 'Sends only between ' + range.from + ' and ' + range.to + ' local time. Outside it the run shows WAITING until the window opens.'
      : (from || to)
        ? 'Set both send from and send until to use a send window.'
        : 'Sends all day. Set both times to hold a run outside the window.';
  }

  // Round 111: the delete after line under the field. 0 is off.
  function paintDeleteNote() {
    const node = refs.deleteNote;
    if (!node) return;
    const raw = field('deleteAfter') ? field('deleteAfter').value : config.deleteAfter;
    const secs = Math.max(0, Math.min(C.LIMITS.deleteAfterMax || 3600, Math.round(Number(raw) || 0)));
    node.classList.toggle('on', secs > 0);
    node.textContent = secs > 0
      ? 'Each sent message is deleted after ' + secs + ' s. A delete failure logs a warning and the send still counts.'
      : 'Off. Each sent message stays in the channel.';
  }

  // Round 112: attachments. Files live in memory only and go with every send.
  // Round 113: image thumbnails and short file kind badges.
  function revokeAttachUrls() {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      for (const url of attachUrls) {
        try { URL.revokeObjectURL(url); } catch (_) { /* Already gone. */ }
      }
    }
    attachUrls = [];
  }

  function fileKind(name) {
    const raw = String(name == null ? '' : name);
    const dot = raw.lastIndexOf('.');
    const ext = dot > 0 ? raw.slice(dot + 1).replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() : '';
    return ext || 'FILE';
  }

  function paintAttachments() {
    const list = refs.attachList;
    if (!list) return;
    revokeAttachUrls();
    const check = API.checkFiles ? API.checkFiles(attachmentFiles) : { count: attachmentFiles.length, bytes: 0 };
    const count = check.count || 0;
    const bytes = check.bytes || 0;
    const spoilerCount = attachmentSpoilers.filter(Boolean).length;
    if (refs.attachHint) {
      refs.attachHint.textContent = count
        ? count + (count === 1 ? ' file' : ' files') + ' · ' + C.formatBytes(bytes) + ' of 25 MiB'
          + (spoilerCount ? ' · ' + spoilerCount + ' spoiler' + (spoilerCount === 1 ? '' : 's') : '')
        : 'optional · up to 10 files · 20 MiB each · 25 MiB total';
    }
    const clear = shell ? shell.querySelector('[data-act="clearAttachments"]') : null;
    if (clear) clear.hidden = !count;
    list.textContent = '';
    attachmentFiles.forEach((file, index) => {
      const item = document.createElement('li');
      const main = document.createElement('div');
      main.className = 'attach-main';
      const label = file && file.name ? file.name : 'file ' + (index + 1);
      const image = file && typeof file.type === 'string' && file.type.indexOf('image/') === 0
        && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';
      if (image) {
        const thumb = document.createElement('img');
        thumb.className = 'attach-thumb';
        thumb.alt = '';
        thumb.src = URL.createObjectURL(file);
        attachUrls.push(thumb.src);
        main.appendChild(thumb);
      } else {
        const kind = document.createElement('span');
        kind.className = 'attach-kind';
        kind.textContent = fileKind(label);
        kind.setAttribute('aria-hidden', 'true');
        main.appendChild(kind);
      }
      const name = document.createElement('span');
      name.className = 'attach-name';
      name.textContent = label;
      name.title = name.textContent;
      const size = document.createElement('span');
      size.className = 'attach-size';
      size.textContent = C.formatBytes(file && file.size);
      const spoilerLabel = document.createElement('label');
      spoilerLabel.className = 'attach-spoiler';
      const spoiler = document.createElement('input');
      spoiler.type = 'checkbox';
      spoiler.dataset.attachSpoiler = String(index);
      spoiler.checked = Boolean(attachmentSpoilers[index]);
      spoiler.setAttribute('aria-label', 'Mark ' + label + ' as spoiler');
      spoilerLabel.appendChild(spoiler);
      spoilerLabel.appendChild(document.createTextNode('spoiler'));
      spoiler.addEventListener('change', () => {
        attachmentSpoilers[index] = spoiler.checked;
        paintAttachments();
        commitForm();
      });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.dataset.attachRemove = String(index);
      remove.textContent = '×';
      remove.setAttribute('aria-label', 'Remove ' + name.textContent);
      main.appendChild(name);
      main.appendChild(size);
      main.appendChild(spoilerLabel);
      main.appendChild(remove);
      item.appendChild(main);
      const alt = document.createElement('input');
      alt.type = 'text';
      alt.className = 'attach-alt';
      alt.maxLength = 1024;
      alt.placeholder = 'alt text (optional) · max 1024 chars';
      alt.autocomplete = 'off';
      alt.spellcheck = false;
      alt.dataset.attachAlt = String(index);
      alt.value = attachmentAlts[index] || '';
      alt.setAttribute('aria-label', 'Alt text for ' + label);
      alt.addEventListener('input', () => {
        attachmentAlts[index] = alt.value;
        commitForm();
      });
      alt.addEventListener('change', () => {
        attachmentAlts[index] = alt.value;
        commitForm();
      });
      item.appendChild(alt);
      list.appendChild(item);
    });
    paintEmbed();
  }

  function addAttachments(fileList) {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;
    const next = attachmentFiles.concat(incoming);
    const check = API.checkFiles ? API.checkFiles(next) : { ok: true, error: '' };
    if (!check.ok) {
      setNotice(check.error, 'bad');
      return;
    }
    attachmentFiles = next;
    attachmentAlts = attachmentAlts.concat(incoming.map(() => ''));
    attachmentSpoilers = attachmentSpoilers.concat(incoming.map(() => false));
    paintAttachments();
    setNotice('Attached ' + incoming.length + (incoming.length === 1 ? ' file.' : ' files.'));
  }

  function removeAttachment(index) {
    const file = attachmentFiles[index];
    if (!file) return;
    attachmentFiles = attachmentFiles.filter((_, at) => at !== index);
    attachmentAlts = attachmentAlts.filter((_, at) => at !== index);
    attachmentSpoilers = attachmentSpoilers.filter((_, at) => at !== index);
    paintAttachments();
    setNotice('Removed ' + (file.name || 'file') + '.');
  }

  function clearAttachments() {
    if (!attachmentFiles.length) return;
    attachmentFiles = [];
    attachmentAlts = [];
    attachmentSpoilers = [];
    paintAttachments();
    setNotice('Attachments cleared.');
  }

  // Round 113: the poll summary line and state. Empty fields mean no poll.
  function paintPoll() {
    if (!refs.pollHint) return;
    const check = C.pollFromConfig ? C.pollFromConfig(config) : { active: false, valid: true, error: '', answers: 0 };
    if (!check.active) {
      refs.pollHint.textContent = 'optional · question and 2 to 10 answers';
    } else if (!check.valid) {
      refs.pollHint.textContent = check.error;
    } else {
      refs.pollHint.textContent = 'poll on · ' + check.answers + (check.answers === 1 ? ' answer' : ' answers')
        + ' · ' + (config.pollDuration || 24) + ' h';
    }
    if (refs.pollBox) refs.pollBox.dataset.state = check.active ? (check.valid ? 'on' : 'bad') : 'off';
  }

  // Round 118: the link button summary line, state and small chip preview.
  function paintLinkButtonsHint() {
    if (!refs.buttonsHint) return;
    const check = C.linkButtonsFromConfig ? C.linkButtonsFromConfig(config) : { active: false, valid: true, buttons: [], error: '', count: 0 };
    if (!check.active) {
      refs.buttonsHint.textContent = 'optional · link buttons under the message';
    } else if (!check.valid) {
      refs.buttonsHint.textContent = check.error;
    } else {
      refs.buttonsHint.textContent = 'buttons on · ' + check.count + (check.count === 1 ? ' button' : ' buttons');
    }
    if (refs.buttonsBox) refs.buttonsBox.dataset.state = check.active ? (check.valid ? 'on' : 'bad') : 'off';
    if (refs.buttonsPreview) {
      refs.buttonsPreview.textContent = '';
      const list = check.valid && Array.isArray(check.buttons) ? check.buttons : [];
      refs.buttonsPreview.hidden = !list.length;
      for (const item of list) {
        const chip = document.createElement('span');
        chip.textContent = item.label;
        chip.title = item.url;
        refs.buttonsPreview.appendChild(chip);
      }
    }
  }

  // Round 120: shared client theme summary and gradient preview.
  function paintTheme() {
    if (!refs.themeHint) return;
    const raw = {
      themeColors: field('themeColors') ? field('themeColors').value : config.themeColors,
      themeAngle: field('themeAngle') ? field('themeAngle').value : config.themeAngle,
      themeMix: field('themeMix') ? field('themeMix').value : config.themeMix,
      themeBase: field('themeBase') ? field('themeBase').value : config.themeBase,
    };
    const check = C.sharedThemeFromConfig ? C.sharedThemeFromConfig(raw) : { active: false, valid: true, theme: null, error: '', colors: [], count: 0 };
    const baseNames = { 0: 'unset', 1: 'dark', 2: 'light', 3: 'darker', 4: 'midnight' };
    if (!check.active) {
      refs.themeHint.textContent = 'optional · share a client theme';
    } else if (!check.valid) {
      refs.themeHint.textContent = check.error;
    } else {
      const theme = check.theme;
      refs.themeHint.textContent = 'theme on · ' + check.count + (check.count === 1 ? ' color' : ' colors')
        + ' · angle ' + theme.gradient_angle + '°'
        + ' · mix ' + theme.base_mix
        + ' · ' + (baseNames[theme.base_theme] || 'dark');
    }
    if (refs.themeBox) refs.themeBox.dataset.state = check.active ? (check.valid ? 'on' : 'bad') : 'off';
    const preview = refs.themePreview;
    if (!preview) return;
    preview.hidden = !check.active || !check.valid;
    if (!check.active || !check.valid) return;
    const theme = check.theme;
    preview.style.background = 'linear-gradient(' + theme.gradient_angle + 'deg, ' + theme.colors.map((color) => '#' + color).join(', ') + ')';
    preview.dataset.base = String(theme.base_theme);
  }

  // Round 142: components v2 card summary, state and preview. The preview
  // uses textContent only, never HTML. Round 145 adds the thumbnail, the
  // collapsible items and the overflow menu links.
  function paintCard() {
    if (!refs.cardHint) return;
    const raw = {
      card: field('cardOn') ? field('cardOn').checked : config.card === true,
      cardAccent: field('cardAccent') ? field('cardAccent').value : config.cardAccent,
      cardSpoiler: field('cardSpoiler') ? field('cardSpoiler').checked : config.cardSpoiler === true,
      cardImage: field('cardImage') ? field('cardImage').value : config.cardImage,
      cardCollapsible: readCardCollapsible(),
      cardOverflow: readCardOverflow(),
      cardThumb: field('cardThumb') ? field('cardThumb').value : config.cardThumb,
      cardThumbSize: field('cardThumbSize') ? field('cardThumbSize').value : config.cardThumbSize,
      cardThumbSpoiler: field('cardThumbSpoiler') ? field('cardThumbSpoiler').checked : config.cardThumbSpoiler === true,
    };
    const files = attachmentFiles.map((file) => (file && file.name ? file.name : ''));
    const check = C.cardFromConfig ? C.cardFromConfig(raw, { files }) : { active: false, valid: true, card: null, error: '', accent: '', spoiler: false, image: '' };
    const sizeNames = C.CARD_THUMB_SIZE_NAMES || ['large responsive', 'large', 'medium responsive', 'medium', 'small'];
    const card = check.valid && check.card ? check.card : null;
    if (!check.active) {
      refs.cardHint.textContent = 'optional · send as a components v2 card';
    } else if (!check.valid) {
      refs.cardHint.textContent = check.error;
    } else {
      const bits = ['card on'];
      if (check.accent) bits.push('accent ' + check.accent);
      if (check.spoiler) bits.push('spoiler');
      if (check.image) bits.push('image');
      if (card && card.thumb) bits.push('thumbnail ' + (sizeNames[card.thumb.size] || card.thumb.size));
      if (card && card.collapsible && card.collapsible.length) bits.push(card.collapsible.length + (card.collapsible.length === 1 ? ' collapsible' : ' collapsibles'));
      if (card && card.overflow && card.overflow.length) bits.push(card.overflow.length + (card.overflow.length === 1 ? ' overflow link' : ' overflow links'));
      refs.cardHint.textContent = bits.join(' · ');
    }
    if (refs.cardBox) refs.cardBox.dataset.state = check.active ? (check.valid ? 'on' : 'bad') : 'off';
    const preview = refs.cardPreview;
    if (!preview) return;
    preview.hidden = !check.active || !check.valid;
    if (!check.active || !check.valid) return;
    preview.dataset.spoiler = String(check.spoiler === true);
    if (refs.cardPreviewBar) refs.cardPreviewBar.style.background = check.accent || 'var(--accent)';
    if (refs.cardPreviewText) {
      const text = field('messages') ? field('messages').value.trim() : '';
      refs.cardPreviewText.textContent = text ? text.slice(0, 160) : 'Your message text shows here.';
    }
    if (refs.cardPreviewThumb) {
      const thumb = card && card.thumb ? card.thumb.url : '';
      const show = /^https?:\/\//i.test(thumb);
      refs.cardPreviewThumb.hidden = !show;
      if (show) refs.cardPreviewThumb.src = thumb;
      else refs.cardPreviewThumb.removeAttribute('src');
    }
    if (refs.cardPreviewImage) {
      const image = check.image || '';
      const show = /^https?:\/\//i.test(image);
      refs.cardPreviewImage.hidden = !show;
      if (show) refs.cardPreviewImage.src = image;
      else refs.cardPreviewImage.removeAttribute('src');
    }
    if (refs.cardPreviewItems) {
      refs.cardPreviewItems.textContent = '';
      const tags = [];
      for (const item of (card && card.collapsible) || []) tags.push('▸ ' + item.label);
      for (const item of (card && card.overflow) || []) tags.push('↗ ' + item.label);
      refs.cardPreviewItems.hidden = !tags.length;
      for (const tag of tags) {
        const span = document.createElement('span');
        span.textContent = tag;
        refs.cardPreviewItems.appendChild(span);
      }
    }
    if (refs.cardPreviewMeta) {
      const bits = [];
      if (check.accent) bits.push('accent ' + check.accent);
      if (check.spoiler) bits.push('spoiler');
      if (check.image) bits.push(check.image.startsWith('attachment://') ? 'file image' : 'image');
      if (card && card.thumb) {
        bits.push(card.thumb.url.startsWith('attachment://') ? 'file thumbnail' : 'thumbnail ' + (sizeNames[card.thumb.size] || card.thumb.size));
        if (card.thumb.spoiler) bits.push('thumb spoiler');
      }
      if (card && card.collapsible && card.collapsible.length) bits.push(card.collapsible.length + (card.collapsible.length === 1 ? ' collapsible' : ' collapsibles'));
      if (card && card.overflow && card.overflow.length) bits.push(card.overflow.length + (card.overflow.length === 1 ? ' overflow link' : ' overflow links'));
      refs.cardPreviewMeta.textContent = bits.join(' · ') || 'plain card';
    }
  }

  // Round 145: one row per collapsible item. The list is built only on load,
  // add, remove and clear, so typing in a row never loses focus.
  function paintCardCollapsible(items) {
    const list = refs.cardCollapsibleList;
    if (!list) return;
    const rows = Array.isArray(items) ? items : [];
    list.textContent = '';
    rows.forEach((item, index) => {
      const row = document.createElement('div');
      row.className = 'embed-field-row card-collapse-row';
      const label = document.createElement('input');
      label.type = 'text';
      label.maxLength = 100;
      label.placeholder = 'item label';
      label.autocomplete = 'off';
      label.spellcheck = false;
      label.dataset.cardCollapse = 'label';
      label.value = item && item.label ? item.label : '';
      label.setAttribute('aria-label', 'Collapsible ' + (index + 1) + ' label');
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.dataset.act = 'removeCollapsible';
      remove.textContent = '×';
      remove.setAttribute('aria-label', 'Remove collapsible ' + (index + 1));
      const text = document.createElement('input');
      text.type = 'text';
      text.maxLength = 4000;
      text.placeholder = 'text inside the item';
      text.autocomplete = 'off';
      text.spellcheck = false;
      text.dataset.cardCollapse = 'text';
      text.value = item && item.text ? item.text : '';
      text.setAttribute('aria-label', 'Collapsible ' + (index + 1) + ' text');
      const description = document.createElement('input');
      description.type = 'text';
      description.maxLength = 100;
      description.placeholder = 'description (optional)';
      description.autocomplete = 'off';
      description.spellcheck = false;
      description.dataset.cardCollapse = 'description';
      description.value = item && item.description ? item.description : '';
      description.setAttribute('aria-label', 'Collapsible ' + (index + 1) + ' description');
      const openLabel = document.createElement('label');
      openLabel.className = 'embed-inline';
      const open = document.createElement('input');
      open.type = 'checkbox';
      open.dataset.cardCollapse = 'expanded';
      open.checked = Boolean(item && item.expanded);
      openLabel.appendChild(open);
      openLabel.appendChild(document.createTextNode(' open at start'));
      row.appendChild(label);
      row.appendChild(remove);
      row.appendChild(text);
      row.appendChild(description);
      row.appendChild(openLabel);
      list.appendChild(row);
      for (const input of [label, text, description, open]) {
        input.addEventListener('input', commitForm);
        input.addEventListener('change', commitForm);
      }
      remove.addEventListener('click', () => removeCardCollapsible(index));
    });
    if (refs.cardCollapsibleHint) refs.cardCollapsibleHint.textContent = rows.length + ' of 10 items';
    const addButton = shell ? shell.querySelector('[data-act="addCollapsible"]') : null;
    if (addButton) addButton.disabled = rows.length >= 10;
  }

  function readCardCollapsible() {
    if (!refs.cardCollapsibleList) return [];
    return Array.from(refs.cardCollapsibleList.querySelectorAll('.card-collapse-row')).map((row) => {
      const pick = (name) => row.querySelector('[data-card-collapse="' + name + '"]');
      const label = pick('label');
      const description = pick('description');
      const expanded = pick('expanded');
      const text = pick('text');
      return {
        label: label ? label.value : '',
        description: description ? description.value : '',
        expanded: Boolean(expanded && expanded.checked),
        text: text ? text.value : '',
      };
    });
  }

  function addCardCollapsible() {
    const rows = readCardCollapsible();
    if (rows.length >= 10) {
      setNotice('You can add up to 10 collapsible items.', 'bad');
      return;
    }
    rows.push({ label: '', description: '', expanded: false, text: '' });
    paintCardCollapsible(rows);
    const inputs = refs.cardCollapsibleList ? refs.cardCollapsibleList.querySelectorAll('[data-card-collapse="label"]') : [];
    if (inputs.length) inputs[inputs.length - 1].focus();
    commitForm();
  }

  function removeCardCollapsible(index) {
    const rows = readCardCollapsible();
    rows.splice(index, 1);
    paintCardCollapsible(rows);
    commitForm();
  }

  // Round 145: one row per link overflow item. Items with the same group
  // label share a group in the menu; an empty group has no header.
  function paintCardOverflow(items) {
    const list = refs.cardOverflowList;
    if (!list) return;
    const rows = Array.isArray(items) ? items : [];
    list.textContent = '';
    rows.forEach((item, index) => {
      const row = document.createElement('div');
      row.className = 'embed-field-row card-overflow-row';
      const label = document.createElement('input');
      label.type = 'text';
      label.maxLength = 80;
      label.placeholder = 'link label';
      label.autocomplete = 'off';
      label.spellcheck = false;
      label.dataset.cardOverflow = 'label';
      label.value = item && item.label ? item.label : '';
      label.setAttribute('aria-label', 'Overflow link ' + (index + 1) + ' label');
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.dataset.act = 'removeOverflow';
      remove.textContent = '×';
      remove.setAttribute('aria-label', 'Remove overflow link ' + (index + 1));
      const url = document.createElement('input');
      url.type = 'text';
      url.maxLength = 512;
      url.placeholder = 'https://example.com';
      url.autocomplete = 'off';
      url.spellcheck = false;
      url.dataset.cardOverflow = 'url';
      url.value = item && item.url ? item.url : '';
      url.setAttribute('aria-label', 'Overflow link ' + (index + 1) + ' URL');
      const description = document.createElement('input');
      description.type = 'text';
      description.maxLength = 100;
      description.placeholder = 'description (optional)';
      description.autocomplete = 'off';
      description.spellcheck = false;
      description.dataset.cardOverflow = 'description';
      description.value = item && item.description ? item.description : '';
      description.setAttribute('aria-label', 'Overflow link ' + (index + 1) + ' description');
      const group = document.createElement('input');
      group.type = 'text';
      group.maxLength = 80;
      group.placeholder = 'group label (optional)';
      group.autocomplete = 'off';
      group.spellcheck = false;
      group.dataset.cardOverflow = 'group';
      group.value = item && item.group ? item.group : '';
      group.setAttribute('aria-label', 'Overflow link ' + (index + 1) + ' group');
      row.appendChild(label);
      row.appendChild(remove);
      row.appendChild(url);
      row.appendChild(description);
      row.appendChild(group);
      list.appendChild(row);
      for (const input of [label, url, description, group]) {
        input.addEventListener('input', commitForm);
        input.addEventListener('change', commitForm);
      }
      remove.addEventListener('click', () => removeCardOverflow(index));
    });
    if (refs.cardOverflowHint) refs.cardOverflowHint.textContent = rows.length + ' of 8 links';
    const addButton = shell ? shell.querySelector('[data-act="addOverflow"]') : null;
    if (addButton) addButton.disabled = rows.length >= 8;
  }

  function readCardOverflow() {
    if (!refs.cardOverflowList) return [];
    return Array.from(refs.cardOverflowList.querySelectorAll('.card-overflow-row')).map((row) => {
      const pick = (name) => row.querySelector('[data-card-overflow="' + name + '"]');
      const label = pick('label');
      const url = pick('url');
      const description = pick('description');
      const group = pick('group');
      return {
        label: label ? label.value : '',
        url: url ? url.value : '',
        description: description ? description.value : '',
        group: group ? group.value : '',
      };
    });
  }

  function addCardOverflow() {
    const rows = readCardOverflow();
    if (rows.length >= 8) {
      setNotice('You can add up to 8 overflow links.', 'bad');
      return;
    }
    rows.push({ label: '', url: '', description: '', group: '' });
    paintCardOverflow(rows);
    const inputs = refs.cardOverflowList ? refs.cardOverflowList.querySelectorAll('[data-card-overflow="label"]') : [];
    if (inputs.length) inputs[inputs.length - 1].focus();
    commitForm();
  }

  function removeCardOverflow(index) {
    const rows = readCardOverflow();
    rows.splice(index, 1);
    paintCardOverflow(rows);
    commitForm();
  }

  // Round 120: one-shot forward hint. The forward sends only a message
  // reference to the target channel, so it is not part of the queue run.
  function paintForwardHint() {
    if (!refs.forwardHint) return;
    const messageRaw = field('forwardMessage') ? field('forwardMessage').value.trim() : '';
    const channelRaw = field('forwardChannel') ? field('forwardChannel').value.trim() : '';
    const messageOk = !messageRaw || Boolean(C.messageId(messageRaw));
    const channelOk = !channelRaw || Boolean(API.channelId(channelRaw));
    let text = 'optional · send one forward to the target channel';
    let state = 'off';
    if (messageRaw || channelRaw) {
      if (!messageOk) {
        text = 'message ID must be 15 to 22 digits';
        state = 'bad';
      } else if (!channelOk) {
        text = 'from channel ID must be 15 to 22 digits';
        state = 'bad';
      } else if (!messageRaw) {
        text = 'add a message ID to forward';
        state = 'bad';
      } else {
        text = 'forwards message ' + messageRaw + (channelRaw ? ' from channel ' + channelRaw : ' from the target channel');
        state = 'on';
      }
    }
    refs.forwardHint.textContent = text;
    if (refs.forwardBox) refs.forwardBox.dataset.state = state;
  }

  // Round 120: forum tag picker for webhook posts. A webhook read does not
  // return the tag list, so the picker reads the webhook channel with the
  // saved token and shows the tags as chips.
  function paintWebhookTags() {
    const box = refs.webhookTagChips;
    if (!box) return;
    const tags = Array.isArray(webhookTagList) ? webhookTagList : [];
    box.hidden = !tags.length;
    box.textContent = '';
    if (!tags.length) return;
    const selected = C.parseTagIds ? C.parseTagIds(apiState.webhookTags) : [];
    for (const tag of tags) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tag-chip';
      button.dataset.webhookTag = tag.id;
      button.textContent = tag.name || tag.id;
      button.title = 'Tag ID ' + tag.id;
      button.setAttribute('aria-pressed', String(selected.includes(tag.id)));
      button.addEventListener('click', () => toggleWebhookTag(tag.id));
      box.appendChild(button);
    }
    if (refs.webhookTagNote) {
      refs.webhookTagNote.textContent = tags.length + (tags.length === 1 ? ' tag' : ' tags') + ' loaded · ' + selected.length + ' picked';
    }
  }

  function toggleWebhookTag(id) {
    const input = field('webhookTags');
    if (!input) return;
    const ids = C.parseTagIds ? C.parseTagIds(input.value) : [];
    const at = ids.indexOf(id);
    if (at >= 0) ids.splice(at, 1);
    else if (ids.length >= 5) {
      setNotice('Use up to 5 tag IDs.', 'bad');
      return;
    } else ids.push(id);
    input.value = ids.join(', ');
    readApiFields();
    saveApi();
    paintWebhookTags();
    paintPreflight();
    setNotice(at >= 0 ? 'Tag removed.' : 'Tag added.');
  }

  async function loadWebhookTags() {
    readApiFields();
    saveApi();
    if (!API.parseWebhookUrl(apiState.webhookUrl)) {
      setNotice('Webhook URL is not valid.', 'bad');
      return;
    }
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.webhookTagNote) refs.webhookTagNote.textContent = 'Add a token in token mode to load tags.';
      setNotice('Add a token in token mode to load tags.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadWebhookTags"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const info = await API.webhookInfo({ webhookUrl: apiState.webhookUrl, origin: apiOrigin() });
      if (!info.ok) {
        if (refs.webhookTagNote) refs.webhookTagNote.textContent = info.error || 'Webhook check failed.';
        setNotice(info.error || 'Webhook check failed.', 'bad');
        return;
      }
      webhookInfo = info;
      if (!info.channelId) {
        if (refs.webhookTagNote) refs.webhookTagNote.textContent = 'Discord did not return a channel for this webhook.';
        setNotice('Discord did not return a channel for this webhook.', 'bad');
        return;
      }
      const channel = await API.channelInfo({ channelId: info.channelId, token: apiState.token, origin: apiOrigin() });
      if (!channel.ok) {
        if (refs.webhookTagNote) refs.webhookTagNote.textContent = channel.error || 'Channel check failed.';
        setNotice(channel.error || 'Channel check failed.', 'bad');
        return;
      }
      if (channel.type !== 15 && channel.type !== 16) {
        if (refs.webhookTagNote) refs.webhookTagNote.textContent = 'This webhook is not in a forum or media channel.';
        setNotice('This webhook is not in a forum or media channel.', 'bad');
        return;
      }
      const tags = Array.isArray(channel.availableTags) ? channel.availableTags : [];
      webhookTagList = tags;
      if (!tags.length) {
        if (refs.webhookTagNote) refs.webhookTagNote.textContent = 'This forum has no tags.';
        setNotice('This forum has no tags.', 'bad');
        paintWebhookTags();
        return;
      }
      paintWebhookTags();
      paintApi();
      setNotice('Loaded ' + tags.length + (tags.length === 1 ? ' tag.' : ' tags.'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load tags';
      }
    }
  }

  // Round 123: server sticker picker. It reads the channel to find its server,
  // then lists the guild stickers and shows them as chips. Click a chip to add
  // or remove its ID. Up to 3 stickers.
  function paintStickers() {
    const box = refs.stickerChips;
    if (!box) return;
    const stickers = Array.isArray(stickerList) ? stickerList : [];
    box.hidden = !stickers.length;
    box.textContent = '';
    if (!stickers.length) return;
    const input = field('stickerIds');
    const selected = C.parseStickerIds ? C.parseStickerIds(input ? input.value : '') : [];
    for (const sticker of stickers) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tag-chip';
      button.dataset.stickerId = sticker.id;
      button.textContent = sticker.name || sticker.id;
      button.title = 'Sticker ID ' + sticker.id + (sticker.description ? ' · ' + sticker.description : '');
      button.setAttribute('aria-pressed', String(selected.includes(sticker.id)));
      button.addEventListener('click', () => toggleSticker(sticker.id));
      box.appendChild(button);
    }
    if (refs.stickerNote) {
      refs.stickerNote.textContent = stickers.length + (stickers.length === 1 ? ' sticker' : ' stickers') + ' loaded · ' + selected.length + ' picked';
    }
  }

  function toggleSticker(id) {
    const input = field('stickerIds');
    if (!input) return;
    const ids = C.parseStickerIds ? C.parseStickerIds(input.value) : [];
    const at = ids.indexOf(id);
    if (at >= 0) ids.splice(at, 1);
    else if (ids.length >= 3) {
      setNotice('Use up to 3 sticker IDs.', 'bad');
      return;
    } else ids.push(id);
    input.value = ids.join(', ');
    commitForm();
    paintStickers();
    setNotice(at >= 0 ? 'Sticker removed.' : 'Sticker added.');
  }

  async function loadStickers() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.stickerNote) refs.stickerNote.textContent = 'Add a token in token mode to load stickers.';
      setNotice('Add a token in token mode to load stickers.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.stickerNote) refs.stickerNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadStickers"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const channel = await API.channelInfo({ channelId: apiState.channelId, token: apiState.token, origin: apiOrigin() });
      if (!channel.ok) {
        if (refs.stickerNote) refs.stickerNote.textContent = channel.error || 'Channel check failed.';
        setNotice(channel.error || 'Channel check failed.', 'bad');
        return;
      }
      if (!channel.guildId) {
        if (refs.stickerNote) refs.stickerNote.textContent = 'This channel is not in a server.';
        setNotice('This channel is not in a server.', 'bad');
        return;
      }
      const result = await API.guildStickers({ guildId: channel.guildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.stickerNote) refs.stickerNote.textContent = result.error || 'Load stickers failed.';
        setNotice(result.error || 'Load stickers failed.', 'bad');
        return;
      }
      stickerList = result.stickers;
      if (!stickerList.length) {
        paintStickers();
        if (refs.stickerNote) refs.stickerNote.textContent = 'This server has no stickers.';
        setNotice('This server has no stickers.', 'bad');
        return;
      }
      paintStickers();
      setNotice('Loaded ' + stickerList.length + (stickerList.length === 1 ? ' sticker.' : ' stickers.'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load stickers';
      }
    }
  }

  // Round 125: server emoji picker. Reads the channel to find its server,
  // lists the guild emojis and shows them as chips. Click a chip to insert
  // the emoji markup into the message box at the cursor.
  function paintEmojis() {
    const box = refs.emojiChips;
    const emojis = Array.isArray(emojiList) ? emojiList : [];
    if (refs.emojiHint) {
      refs.emojiHint.textContent = emojis.length
        ? emojis.length + (emojis.length === 1 ? ' emoji' : ' emojis') + ' · click to add'
        : 'optional · add a server emoji';
    }
    if (!box) return;
    box.hidden = !emojis.length;
    box.textContent = '';
    if (!emojis.length) return;
    for (const emoji of emojis) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tag-chip';
      button.dataset.emojiId = emoji.id;
      button.textContent = ':' + emoji.name + ':';
      button.title = 'Insert ' + emoji.markup;
      button.setAttribute('aria-label', 'Add :' + emoji.name + ': to the message box');
      button.addEventListener('click', () => insertEmoji(emoji));
      box.appendChild(button);
    }
  }

  function insertEmoji(emoji) {
    const area = field('messages');
    if (!area || !emoji) return;
    const markup = emoji.markup || '<:' + emoji.name + ':' + emoji.id + '>';
    const value = area.value;
    const start = area.selectionStart == null ? value.length : area.selectionStart;
    const end = area.selectionEnd == null ? start : area.selectionEnd;
    area.value = value.slice(0, start) + markup + value.slice(end);
    const pos = start + markup.length;
    area.focus();
    area.setSelectionRange(pos, pos);
    area.dispatchEvent(new Event('input', { bubbles: true }));
    setNotice('Emoji :' + emoji.name + ': added.');
  }

  async function loadEmojis() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.emojiNote) refs.emojiNote.textContent = 'Add a token in token mode to load emojis.';
      setNotice('Add a token in token mode to load emojis.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.emojiNote) refs.emojiNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadEmojis"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const channel = await API.channelInfo({ channelId: apiState.channelId, token: apiState.token, origin: apiOrigin() });
      if (!channel.ok) {
        if (refs.emojiNote) refs.emojiNote.textContent = channel.error || 'Channel check failed.';
        setNotice(channel.error || 'Channel check failed.', 'bad');
        return;
      }
      if (!channel.guildId) {
        if (refs.emojiNote) refs.emojiNote.textContent = 'This channel is not in a server.';
        setNotice('This channel is not in a server.', 'bad');
        return;
      }
      const result = await API.guildEmojis({ guildId: channel.guildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.emojiNote) refs.emojiNote.textContent = result.error || 'Load emojis failed.';
        setNotice(result.error || 'Load emojis failed.', 'bad');
        return;
      }
      emojiList = result.emojis;
      paintEmojis();
      if (!emojiList.length) {
        if (refs.emojiNote) refs.emojiNote.textContent = 'This server has no emojis.';
        setNotice('This server has no emojis.', 'bad');
        return;
      }
      if (refs.emojiNote) refs.emojiNote.textContent = emojiList.length + (emojiList.length === 1 ? ' emoji loaded.' : ' emojis loaded.');
      setNotice('Loaded ' + emojiList.length + (emojiList.length === 1 ? ' emoji.' : ' emojis.'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load emojis';
      }
    }
  }

  // Round 120: forward one message to the target channel. A forward carries
  // only a message_reference with type 1. Token mode only.
  async function forwardMessage() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    const messageRaw = field('forwardMessage') ? field('forwardMessage').value.trim() : '';
    const channelRaw = field('forwardChannel') ? field('forwardChannel').value.trim() : '';
    if (!C.messageId(messageRaw)) {
      setNotice('Forward message ID must be 15 to 22 digits.', 'bad');
      return;
    }
    if (channelRaw && !API.channelId(channelRaw)) {
      setNotice('From channel ID must be 15 to 22 digits.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="forwardMessage"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Forwarding...';
    }
    try {
      const result = await API.forwardMessage({
        channelId: apiState.channelId,
        token: apiState.token,
        messageId: messageRaw,
        fromChannelId: channelRaw,
        origin: apiOrigin(),
      });
      if (!result.ok) {
        setNotice(result.error || 'Forward failed.', 'bad');
        logEntry('err', 'Forward failed: ' + (result.error || 'unknown error'));
        return;
      }
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · forwarded message ' + messageRaw + (result.id ? ' · ' + result.id : ''));
      setNotice('Forwarded message ' + messageRaw + '.');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'forward message';
      }
    }
  }

  // Round 121: edit one message hint. Round 122 adds webhook mode and an
  // optional thread ID for a webhook message in a thread.
  // Round 142: files of the loaded message. Each row edits the alt text and
  // the spoiler flag of one attachment.
  function paintEditFiles() {
    const box = refs.editFiles;
    const list = refs.editFilesList;
    if (!box || !list) return;
    const rows = Array.isArray(editAttachments) ? editAttachments : [];
    box.hidden = !rows.length;
    list.textContent = '';
    if (!rows.length) return;
    rows.forEach((item, index) => {
      const row = document.createElement('div');
      row.className = 'embed-field-row edit-file-row';
      row.dataset.editFileId = item.id;
      const name = document.createElement('b');
      name.textContent = item.filename || ('file ' + (index + 1));
      name.title = item.filename || '';
      const spoilerLabel = document.createElement('label');
      spoilerLabel.className = 'embed-inline';
      const spoiler = document.createElement('input');
      spoiler.type = 'checkbox';
      spoiler.dataset.editFile = 'spoiler';
      spoiler.checked = item.spoiler === true;
      spoilerLabel.appendChild(spoiler);
      spoilerLabel.appendChild(document.createTextNode(' spoiler'));
      const description = document.createElement('input');
      description.type = 'text';
      description.maxLength = 1024;
      description.placeholder = 'alt text';
      description.autocomplete = 'off';
      description.spellcheck = false;
      description.dataset.editFile = 'description';
      description.value = item.description || '';
      description.setAttribute('aria-label', 'Alt text for ' + (item.filename || 'file ' + (index + 1)));
      row.appendChild(name);
      row.appendChild(spoilerLabel);
      row.appendChild(description);
      list.appendChild(row);
      for (const input of [spoiler, description]) {
        input.addEventListener('input', paintEditHint);
        input.addEventListener('change', paintEditHint);
      }
    });
    if (refs.editFilesHint) refs.editFilesHint.textContent = rows.length + (rows.length === 1 ? ' file' : ' files');
  }

  function readEditFiles() {
    if (!refs.editFilesList) return [];
    return Array.from(refs.editFilesList.querySelectorAll('.edit-file-row')).map((row) => {
      const id = row.dataset.editFileId || '';
      const description = row.querySelector('[data-edit-file="description"]');
      const spoiler = row.querySelector('[data-edit-file="spoiler"]');
      return {
        id,
        description: description ? description.value : '',
        is_spoiler: Boolean(spoiler && spoiler.checked),
      };
    }).filter((item) => item.id);
  }

  function paintEditHint() {
    if (!refs.editHint) return;
    const hookMode = webhookMode();
    const idRaw = field('editMessageId') ? field('editMessageId').value.trim() : '';
    const threadRaw = hookMode && field('editThreadId') ? field('editThreadId').value.trim() : '';
    const text = field('editText') ? field('editText').value : '';
    const fileCount = editAttachments.length;
    const idOk = !idRaw || Boolean(C.messageId(idRaw));
    const threadOk = !threadRaw || Boolean(API.channelId(threadRaw));
    let hint = 'optional · change one sent message';
    let state = 'off';
    if (idRaw || text || threadRaw || fileCount) {
      if (!idOk) {
        hint = 'message ID must be 15 to 22 digits';
        state = 'bad';
      } else if (!idRaw) {
        hint = 'add a message ID to edit';
        state = 'bad';
      } else if (!text.trim() && !fileCount) {
        hint = 'add the new message text';
        state = 'bad';
      } else if (text.length > C.LIMITS.maxLength) {
        hint = 'new text is over 2000 characters';
        state = 'bad';
      } else if (!threadOk) {
        hint = 'thread ID must be 15 to 22 digits';
        state = 'bad';
      } else {
        const filesText = fileCount ? ' · ' + fileCount + (fileCount === 1 ? ' file' : ' files') : '';
        hint = (hookMode ? 'edits webhook message ' : 'edits message ') + idRaw + (text.trim() ? ' · ' + text.length + ' chars' : '') + filesText;
        state = 'on';
      }
    }
    refs.editHint.textContent = hint;
    if (refs.editBox) refs.editBox.dataset.state = state;
  }

  // Round 122: fill the edit message ID from the last sent message in the
  // current mode. No network call.
  function lastSentId() {
    const hookMode = webhookMode();
    const rows = (Array.isArray(lastSentMessages) ? lastSentMessages : [])
      .filter((row) => row && Boolean(row.webhookUrl) === hookMode);
    const row = rows[rows.length - 1];
    return row && row.messageId ? row.messageId : '';
  }

  function useLastSent() {
    const id = lastSentId();
    if (!id) {
      setNotice('Send a message first.', 'bad');
      return;
    }
    const input = field('editMessageId');
    if (input) input.value = id;
    if (editLoadedId && id !== editLoadedId) {
      editAttachments = [];
      editLoadedId = '';
      paintEditFiles();
    }
    paintEditHint();
    setNotice('Last sent message ID filled.');
  }

  async function editMessage() {
    readApiFields();
    saveApi();
    const hookMode = webhookMode();
    if (hookMode) {
      if (!apiState.webhookUrl) {
        setNotice('Add a webhook URL first.', 'bad');
        return;
      }
      if (!API.parseWebhookUrl(apiState.webhookUrl)) {
        setNotice('Webhook URL is not valid.', 'bad');
        return;
      }
    } else if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    const idRaw = field('editMessageId') ? field('editMessageId').value.trim() : '';
    const threadRaw = hookMode && field('editThreadId') ? field('editThreadId').value.trim() : '';
    const text = field('editText') ? field('editText').value : '';
    const files = editAttachments.length && editLoadedId === idRaw ? readEditFiles() : [];
    if (!C.messageId(idRaw)) {
      setNotice('Edit message ID must be 15 to 22 digits.', 'bad');
      return;
    }
    if (!text.trim() && !files.length) {
      setNotice('Add the new message text.', 'bad');
      return;
    }
    if (text.length > C.LIMITS.maxLength) {
      setNotice('New message text is over 2000 characters.', 'bad');
      return;
    }
    if (!hookMode && !API.channelId(apiState.channelId)) {
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (hookMode && threadRaw && !API.channelId(threadRaw)) {
      setNotice('Thread ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="editMessage"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }
    try {
      const result = hookMode
        ? await API.editWebhookMessage({
          webhookUrl: apiState.webhookUrl,
          messageId: idRaw,
          content: text,
          attachments: files.length ? files : undefined,
          noPings: config.noPings === true,
          threadId: threadRaw,
          origin: apiOrigin(),
        })
        : await API.editMessage({
          channelId: apiState.channelId,
          token: apiState.token,
          messageId: idRaw,
          content: text,
          attachments: files.length ? files : undefined,
          noPings: config.noPings === true,
          origin: apiOrigin(),
        });
      if (!result.ok) {
        setNotice(result.error || 'Edit failed.', 'bad');
        logEntry('err', 'Edit failed: ' + (result.error || 'unknown error'));
        return;
      }
      const label = hookMode ? webhookLabel() : (apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId));
      const editedText = text.trim() ? text : files.length + (files.length === 1 ? ' file' : ' files');
      logEntry('ok', label + ' · edited message ' + idRaw + ' · ' + editedText);
      setNotice('Edited message ' + idRaw + '.');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'edit message';
      }
    }
  }

  // Round 125: load one message text into EDIT A MESSAGE. Token mode only.
  async function loadEditMessage() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const idRaw = field('editMessageId') ? field('editMessageId').value.trim() : '';
    if (!C.messageId(idRaw)) {
      setNotice('Edit message ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadEditMessage"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getMessage({
        channelId: apiState.channelId,
        token: apiState.token,
        messageId: idRaw,
        origin: apiOrigin(),
      });
      if (!result.ok) {
        setNotice(result.error || 'Load message failed.', 'bad');
        logEntry('err', 'Load message failed: ' + (result.error || 'unknown error'));
        return;
      }
      const loadedFiles = Array.isArray(result.files) ? result.files : [];
      if (!String(result.content || '').trim() && !loadedFiles.length) {
        setNotice('This message has no text.', 'bad');
        return;
      }
      if (field('editText')) field('editText').value = result.content || '';
      editAttachments = loadedFiles.map((file) => ({ id: file.id, filename: file.filename, description: file.description, spoiler: file.spoiler === true }));
      editLoadedId = idRaw;
      paintEditFiles();
      paintEditHint();
      const who = result.author ? '@' + result.author : 'unknown user';
      const extrasText = result.extrasText ? ' · ' + result.extrasText : '';
      if (refs.editLoadNote) refs.editLoadNote.textContent = 'Loaded message ' + idRaw + ' from ' + who + extrasText + '.';
      logEntry('ok', 'loaded message ' + idRaw + ' from ' + who);
      setNotice('Loaded message ' + idRaw + ' from ' + who + '.');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load message';
      }
    }
  }

  // Round 140: load one webhook message text into EDIT A MESSAGE.
  async function loadWebhookMessage() {
    readApiFields();
    saveApi();
    if (!webhookMode()) {
      setNotice('Switch to webhook mode first.', 'bad');
      return;
    }
    if (!apiState.webhookUrl) {
      setNotice('Add a webhook URL first.', 'bad');
      return;
    }
    if (!API.parseWebhookUrl(apiState.webhookUrl)) {
      setNotice('Webhook URL is not valid.', 'bad');
      return;
    }
    const idRaw = field('editMessageId') ? field('editMessageId').value.trim() : '';
    const threadRaw = field('editThreadId') ? field('editThreadId').value.trim() : '';
    if (!C.messageId(idRaw)) {
      setNotice('Edit message ID must be 15 to 22 digits.', 'bad');
      return;
    }
    if (threadRaw && !API.channelId(threadRaw)) {
      setNotice('Thread ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadWebhookMessage"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getWebhookMessage({
        webhookUrl: apiState.webhookUrl,
        messageId: idRaw,
        threadId: threadRaw,
        origin: apiOrigin(),
      });
      if (!result.ok) {
        if (refs.editLoadNote) refs.editLoadNote.textContent = result.error || 'Load webhook message failed.';
        setNotice(result.error || 'Load webhook message failed.', 'bad');
        logEntry('err', 'Load webhook message failed: ' + (result.error || 'unknown error'));
        return;
      }
      const message = result.message;
      const who = message.author ? '@' + message.author : 'the webhook';
      const extra = [];
      if (message.extrasText) extra.push(message.extrasText);
      else {
        if (message.embeds) extra.push(message.embeds + (message.embeds === 1 ? ' embed' : ' embeds'));
        if (message.attachments) extra.push(message.attachments + (message.attachments === 1 ? ' file' : ' files'));
      }
      const loadedFiles = Array.isArray(message.files) ? message.files : [];
      if (!String(message.content || '').trim() && !loadedFiles.length) {
        const text = 'Webhook message ' + idRaw + ' has no text' + (extra.length ? ' · ' + extra.join(' · ') : '') + '.';
        if (refs.editLoadNote) refs.editLoadNote.textContent = text;
        setNotice(text, 'bad');
        return;
      }
      if (field('editText')) field('editText').value = message.content || '';
      editAttachments = loadedFiles.map((file) => ({ id: file.id, filename: file.filename, description: file.description, spoiler: file.spoiler === true }));
      editLoadedId = idRaw;
      paintEditFiles();
      paintEditHint();
      const text = 'Loaded webhook message ' + idRaw + ' from ' + who + (extra.length ? ' · ' + extra.join(' · ') : '') + '.';
      if (refs.editLoadNote) refs.editLoadNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'loaded webhook message ' + idRaw + ' from ' + who);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load webhook message';
      }
    }
  }

  // Round 127: reaction tools. Add or remove your own reaction, remove one
  // user from the list, clear one emoji or clear the whole message.
  function reactionTarget() {
    const rawId = field('reactMessageId') ? field('reactMessageId').value.trim() : '';
    const emoji = field('reactEmoji') ? field('reactEmoji').value.trim() : '';
    if (!C.messageId(rawId)) return { error: 'Reaction message ID must be 15 to 22 digits.' };
    if (!emoji) return { error: 'Add an emoji.' };
    return { id: rawId, emoji };
  }

  function paintReactionHint() {
    if (!refs.reactionHint) return;
    const rawId = field('reactMessageId') ? field('reactMessageId').value.trim() : '';
    const emoji = field('reactEmoji') ? field('reactEmoji').value.trim() : '';
    let hint = 'optional · add or clear reactions';
    let state = 'off';
    if (rawId || emoji) {
      if (rawId && !C.messageId(rawId)) {
        hint = 'message ID must be 15 to 22 digits';
        state = 'bad';
      } else if (!rawId) {
        hint = 'add a message ID';
        state = 'bad';
      } else if (!emoji) {
        hint = 'message ' + rawId + ' · add an emoji';
        state = 'on';
      } else {
        hint = 'message ' + rawId + ' · ' + emoji;
        state = 'on';
      }
    }
    refs.reactionHint.textContent = hint;
    if (refs.reactionBox) refs.reactionBox.dataset.state = state;
  }

  function reactionReady() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return null;
    }
    if (!API.channelId(apiState.channelId)) {
      setNotice('Add a channel ID first.', 'bad');
      return null;
    }
    const target = reactionTarget();
    if (target.error) {
      setNotice(target.error, 'bad');
      return null;
    }
    return target;
  }

  function reactionUsersText(emoji) {
    const count = reactionUsers.length;
    return count
      ? count + (count === 1 ? ' user reacted with ' : ' users reacted with ') + emoji + '.'
      : 'No users reacted with ' + emoji + '.';
  }

  function paintReactionUsers() {
    const box = refs.reactionUsers;
    if (!box) return;
    const rows = Array.isArray(reactionUsers) ? reactionUsers : [];
    box.hidden = !rows.length;
    box.textContent = '';
    if (!rows.length) return;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row reaction-row';
      item.dataset.userId = row.id;
      const main = document.createElement('div');
      main.className = 'pin-main';
      const who = document.createElement('b');
      who.textContent = '@' + row.name + (row.bot ? ' · bot' : '');
      const meta = document.createElement('small');
      meta.textContent = 'ID ' + row.id;
      main.appendChild(who);
      main.appendChild(meta);
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.act = 'removeUserReaction';
      button.dataset.id = row.id;
      button.textContent = 'remove';
      button.addEventListener('click', () => armUserReaction(row.id, button));
      item.appendChild(main);
      item.appendChild(button);
      box.appendChild(item);
    }
  }

  function resetReactionUserArm() {
    reactionUserArmed = '';
    if (reactionUserTimer) {
      clearTimeout(reactionUserTimer);
      reactionUserTimer = null;
    }
    const old = shell.querySelector('[data-act="removeUserReaction"][data-armed="1"]');
    if (old) {
      old.textContent = 'remove';
      delete old.dataset.armed;
    }
  }

  function clearReactionUsers() {
    reactionUsers = [];
    reactionsLoaded = false;
    reactionUsersEmoji = '';
    reactionUsersMessageId = '';
    resetReactionUserArm();
    paintReactionUsers();
    if (refs.reactionNote) refs.reactionNote.textContent = 'Load the users who reacted with a saved token.';
  }

  async function reactAdd() {
    const target = reactionReady();
    if (!target) return;
    const button = shell.querySelector('[data-act="addReaction"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Adding...';
    }
    try {
      const result = await API.addReaction({
        channelId: apiState.channelId,
        token: apiState.token,
        messageId: target.id,
        emoji: target.emoji,
        origin: apiOrigin(),
      });
      if (!result.ok) {
        setNotice(result.error || 'Add reaction failed.', 'bad');
        logEntry('err', 'Add reaction failed: ' + (result.error || 'unknown error'));
        return;
      }
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · added reaction ' + target.emoji + ' to message ' + target.id);
      setNotice('Reaction ' + target.emoji + ' added.');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'add reaction';
      }
    }
  }

  async function reactRemove() {
    const target = reactionReady();
    if (!target) return;
    const button = shell.querySelector('[data-act="removeReaction"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Removing...';
    }
    try {
      const result = await API.removeReaction({
        channelId: apiState.channelId,
        token: apiState.token,
        messageId: target.id,
        emoji: target.emoji,
        origin: apiOrigin(),
      });
      if (!result.ok) {
        setNotice(result.error || 'Remove reaction failed.', 'bad');
        logEntry('err', 'Remove reaction failed: ' + (result.error || 'unknown error'));
        return;
      }
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · removed reaction ' + target.emoji + ' from message ' + target.id);
      setNotice('Reaction ' + target.emoji + ' removed.');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'remove mine';
      }
    }
  }

  function resetReactionArm() {
    reactionArmed = '';
    if (reactionTimer) {
      clearTimeout(reactionTimer);
      reactionTimer = null;
    }
    const emojiButton = shell.querySelector('[data-act="clearReactionEmoji"]');
    if (emojiButton) {
      emojiButton.disabled = false;
      emojiButton.textContent = 'clear emoji';
      delete emojiButton.dataset.armed;
    }
    const allButton = shell.querySelector('[data-act="clearReactions"]');
    if (allButton) {
      allButton.disabled = false;
      allButton.textContent = 'clear all';
      delete allButton.dataset.armed;
    }
  }

  async function reactClear(mode) {
    const target = reactionReady();
    if (!target) return;
    const isAll = mode === 'all';
    const act = isAll ? 'clearReactions' : 'clearReactionEmoji';
    const button = shell.querySelector('[data-act="' + act + '"]');
    if (button && button.disabled) return;
    if (reactionArmed !== mode) {
      resetReactionArm();
      reactionArmed = mode;
      if (button) {
        button.textContent = 'sure?';
        button.dataset.armed = '1';
      }
      setNotice(isAll
        ? 'Press clear all again to remove every reaction on message ' + target.id + '.'
        : 'Press clear emoji again to remove every ' + target.emoji + ' reaction on message ' + target.id + '.');
      reactionTimer = setTimeout(() => { resetReactionArm(); }, 4000);
      return;
    }
    resetReactionArm();
    if (button) {
      button.disabled = true;
      button.textContent = 'Clearing...';
    }
    try {
      const result = isAll
        ? await API.clearReactions({
          channelId: apiState.channelId,
          token: apiState.token,
          messageId: target.id,
          origin: apiOrigin(),
        })
        : await API.clearReactionEmoji({
          channelId: apiState.channelId,
          token: apiState.token,
          messageId: target.id,
          emoji: target.emoji,
          origin: apiOrigin(),
        });
      if (!result.ok) {
        setNotice(result.error || (isAll ? 'Clear reactions failed.' : 'Clear emoji failed.'), 'bad');
        logEntry('err', (isAll ? 'Clear reactions failed: ' : 'Clear emoji failed: ') + (result.error || 'unknown error'));
        return;
      }
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + (isAll
        ? ' · cleared all reactions on message ' + target.id
        : ' · cleared ' + target.emoji + ' reactions on message ' + target.id));
      setNotice(isAll
        ? 'Cleared all reactions on message ' + target.id + '.'
        : 'Cleared ' + target.emoji + ' reactions on message ' + target.id + '.');
      if (reactionsLoaded && (isAll || reactionUsersEmoji === target.emoji)) clearReactionUsers();
    } finally {
      if (button && button.isConnected) {
        button.disabled = false;
        button.textContent = isAll ? 'clear all' : 'clear emoji';
        delete button.dataset.armed;
      }
    }
  }

  async function armUserReaction(userId, button) {
    if (!button || button.disabled) return;
    if (reactionUserArmed === userId) {
      resetReactionUserArm();
      await removeReactionUser(userId, button);
      return;
    }
    if (!reactionUsersEmoji || !reactionUsersMessageId) {
      setNotice('Load the users first.', 'bad');
      return;
    }
    resetReactionUserArm();
    reactionUserArmed = userId;
    button.dataset.armed = '1';
    button.textContent = 'sure?';
    setNotice('Press remove again to remove ' + reactionUsersEmoji + ' from user ' + userId + '.');
    reactionUserTimer = setTimeout(() => { resetReactionUserArm(); }, 4000);
  }

  async function removeReactionUser(userId, button) {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const target = { id: reactionUsersMessageId, emoji: reactionUsersEmoji };
    if (button) {
      button.disabled = true;
      button.textContent = 'Removing...';
    }
    try {
      const result = await API.removeUserReaction({
        channelId: apiState.channelId,
        token: apiState.token,
        messageId: target.id,
        emoji: target.emoji,
        userId,
        origin: apiOrigin(),
      });
      if (!result.ok) {
        setNotice(result.error || 'Remove reaction failed.', 'bad');
        logEntry('err', 'Remove reaction failed: ' + (result.error || 'unknown error'));
        return;
      }
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      reactionUsers = reactionUsers.filter((row) => row.id !== userId);
      paintReactionUsers();
      if (refs.reactionNote) refs.reactionNote.textContent = reactionUsersText(target.emoji);
      logEntry('ok', label + ' · removed ' + target.emoji + ' reaction of user ' + userId + ' on message ' + target.id);
      setNotice('Removed ' + target.emoji + ' reaction of user ' + userId + '.');
    } finally {
      if (button && button.isConnected) {
        button.disabled = false;
        button.textContent = 'remove';
        delete button.dataset.armed;
      }
    }
  }

  async function loadReactionUsers() {
    const target = reactionReady();
    if (!target) return;
    const button = shell.querySelector('[data-act="loadReactionUsers"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.listReactionUsers({
        channelId: apiState.channelId,
        token: apiState.token,
        messageId: target.id,
        emoji: target.emoji,
        limit: 25,
        origin: apiOrigin(),
      });
      if (!result.ok) {
        if (refs.reactionNote) refs.reactionNote.textContent = result.error || 'Load users failed.';
        setNotice(result.error || 'Load users failed.', 'bad');
        logEntry('err', 'Load reaction users failed: ' + (result.error || 'unknown error'));
        return;
      }
      reactionUsers = result.users;
      reactionsLoaded = true;
      reactionUsersEmoji = target.emoji;
      reactionUsersMessageId = target.id;
      resetReactionUserArm();
      paintReactionUsers();
      if (refs.reactionNote) refs.reactionNote.textContent = reactionUsersText(target.emoji);
      if (!reactionUsers.length) {
        setNotice('No users reacted with ' + target.emoji + '.');
        return;
      }
      setNotice('Loaded ' + reactionUsers.length + (reactionUsers.length === 1 ? ' user.' : ' users.'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load users';
      }
    }
  }

  function pickReactionEmoji(value) {
    const input = field('reactEmoji');
    if (!input) return;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    for (const button of shell.querySelectorAll('[data-act="quickEmoji"]')) {
      button.setAttribute('aria-pressed', button.dataset.emoji === value ? 'true' : 'false');
    }
    paintReactionHint();
    setNotice('Emoji ' + value + ' filled.');
  }

  // Round 122: pin and unpin tools. The panel can pin or unpin one message by
  // ID and load the channel pins with an unpin button on each row.
  function paintPinHint() {
    if (!refs.pinHint) return;
    const raw = field('pinMessageId') ? field('pinMessageId').value.trim() : '';
    let hint = 'optional · pin or unpin a message';
    let state = 'off';
    if (raw) {
      if (!C.messageId(raw)) {
        hint = 'message ID must be 15 to 22 digits';
        state = 'bad';
      } else {
        hint = 'message ' + raw + ' ready to pin or unpin';
        state = 'on';
      }
    }
    refs.pinHint.textContent = hint;
    if (refs.pinBox) refs.pinBox.dataset.state = state;
  }

  function paintPins() {
    const box = refs.pinList;
    if (!box) return;
    const rows = Array.isArray(pinList) ? pinList : [];
    box.hidden = !rows.length;
    box.textContent = '';
    if (!rows.length) return;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row';
      item.dataset.pinId = row.id;
      const main = document.createElement('div');
      main.className = 'pin-main';
      const who = document.createElement('b');
      who.textContent = row.author ? '@' + row.author : 'message';
      const text = document.createElement('span');
      text.textContent = row.content || '(no text)';
      const meta = document.createElement('small');
      const date = row.pinnedAt && row.pinnedAt.length >= 10 ? ' · pinned ' + row.pinnedAt.slice(0, 10) : '';
      meta.textContent = 'ID ' + row.id + date;
      main.appendChild(who);
      main.appendChild(text);
      main.appendChild(meta);
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.act = 'unpinPin';
      button.dataset.id = row.id;
      button.textContent = 'unpin';
      button.addEventListener('click', () => unpinPin(row.id));
      item.appendChild(main);
      item.appendChild(button);
      box.appendChild(item);
    }
  }

  async function pinAction(kind, rowId) {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    const isPin = kind === 'pin';
    const idRaw = String(rowId || (field('pinMessageId') ? field('pinMessageId').value.trim() : '')).trim();
    if (!C.messageId(idRaw)) {
      setNotice((isPin ? 'Pin' : 'Unpin') + ' message ID must be 15 to 22 digits.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const button = isPin
      ? shell.querySelector('[data-act="pinMessage"]')
      : (rowId ? shell.querySelector('[data-act="unpinPin"][data-id="' + idRaw + '"]') : shell.querySelector('[data-act="unpinMessage"]'));
    if (button && button.disabled) return;
    const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
    if (button) {
      button.disabled = true;
      button.textContent = isPin ? 'Pinning...' : 'Unpinning...';
    }
    try {
      const result = isPin
        ? await API.pinMessage({ channelId: apiState.channelId, token: apiState.token, messageId: idRaw, origin: apiOrigin() })
        : await API.unpinMessage({ channelId: apiState.channelId, token: apiState.token, messageId: idRaw, origin: apiOrigin() });
      if (!result.ok) {
        setNotice(result.error || (isPin ? 'Pin failed.' : 'Unpin failed.'), 'bad');
        logEntry('err', (isPin ? 'Pin failed: ' : 'Unpin failed: ') + (result.error || 'unknown error'));
        return;
      }
      logEntry('ok', label + ' · ' + (isPin ? 'pinned' : 'unpinned') + ' message ' + idRaw);
      setNotice((isPin ? 'Pinned' : 'Unpinned') + ' message ' + idRaw + '.');
      if (!isPin) {
        pinList = pinList.filter((row) => row.id !== idRaw);
        if (pinsLoaded) {
          paintPins();
          if (refs.pinNote) refs.pinNote.textContent = pinList.length ? pinList.length + (pinList.length === 1 ? ' pin loaded.' : ' pins loaded.') : 'No pins in this channel.';
        }
      }
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = isPin ? 'pin message' : (rowId ? 'unpin' : 'unpin message');
      }
    }
  }

  function pinMessage() {
    return pinAction('pin');
  }

  function unpinMessage() {
    return pinAction('unpin');
  }

  function unpinPin(id) {
    return pinAction('unpin', id);
  }

  async function loadPins() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.pinNote) refs.pinNote.textContent = 'Add a token in token mode to load pins.';
      setNotice('Add a token in token mode to load pins.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.pinNote) refs.pinNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadPins"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.listPins({ channelId: apiState.channelId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.pinNote) refs.pinNote.textContent = result.error || 'Load pins failed.';
        setNotice(result.error || 'Load pins failed.', 'bad');
        logEntry('err', 'Load pins failed: ' + (result.error || 'unknown error'));
        return;
      }
      pinList = result.pins;
      pinsLoaded = true;
      paintPins();
      if (!pinList.length) {
        if (refs.pinNote) refs.pinNote.textContent = 'No pins in this channel.';
        setNotice('No pins in this channel.');
        return;
      }
      if (refs.pinNote) refs.pinNote.textContent = pinList.length + (pinList.length === 1 ? ' pin loaded.' : ' pins loaded.');
      setNotice('Loaded ' + pinList.length + (pinList.length === 1 ? ' pin.' : ' pins.'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load pins';
      }
    }
  }

  // Round 123: recent messages picker. It reads the last messages in the
  // target channel. Rows can fill the edit or reply ID, or delete a message
  // after a second press.
  function paintRecent() {
    const box = refs.recentList;
    if (!box) return;
    const rows = Array.isArray(recentMessages) ? recentMessages : [];
    box.hidden = !rows.length;
    box.textContent = '';
    paintRecentBulk();
    if (!rows.length) return;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row recent-row';
      item.dataset.recentId = row.id;
      const pick = document.createElement('input');
      pick.type = 'checkbox';
      pick.className = 'recent-pick';
      pick.dataset.recentPick = row.id;
      pick.checked = recentPicked.includes(row.id);
      pick.setAttribute('aria-label', 'Pick message ' + row.id);
      pick.addEventListener('change', () => {
        if (pick.checked) {
          if (!recentPicked.includes(row.id)) recentPicked.push(row.id);
        } else {
          recentPicked = recentPicked.filter((pickId) => pickId !== row.id);
        }
        resetRecentBulkArm();
        paintRecentBulk();
      });
      const main = document.createElement('div');
      main.className = 'pin-main recent-main';
      const who = document.createElement('b');
      who.textContent = row.author ? '@' + row.author : 'message';
      const text = document.createElement('span');
      text.textContent = row.content || '(no text)';
      const meta = document.createElement('small');
      const when = row.timestamp && row.timestamp.length >= 16 ? ' · ' + row.timestamp.slice(0, 16).replace('T', ' ') : '';
      meta.textContent = 'ID ' + row.id + when + (row.extrasText ? ' · ' + row.extrasText : '');
      main.appendChild(who);
      main.appendChild(text);
      main.appendChild(meta);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const editButton = document.createElement('button');
      editButton.type = 'button';
      editButton.dataset.act = 'recentEdit';
      editButton.dataset.id = row.id;
      editButton.textContent = 'edit';
      editButton.addEventListener('click', () => recentEdit(row.id));
      const replyButton = document.createElement('button');
      replyButton.type = 'button';
      replyButton.dataset.act = 'recentReply';
      replyButton.dataset.id = row.id;
      replyButton.textContent = 'reply';
      replyButton.addEventListener('click', () => recentReply(row.id));
      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.dataset.act = 'recentDelete';
      deleteButton.dataset.id = row.id;
      deleteButton.textContent = 'delete';
      deleteButton.addEventListener('click', () => armRecentDelete(row.id, deleteButton));
      actions.appendChild(editButton);
      actions.appendChild(replyButton);
      actions.appendChild(deleteButton);
      item.appendChild(pick);
      item.appendChild(main);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  function recentEdit(id) {
    const input = field('editMessageId');
    if (input) input.value = id;
    if (refs.editBox) refs.editBox.open = true;
    paintEditHint();
    setNotice('Edit target filled.');
  }

  function recentReply(id) {
    const input = field('replyTo');
    if (!input) return;
    input.value = id;
    commitForm();
    setNotice('Reply target filled in TIMING.');
  }

  function armRecentDelete(id, button) {
    if (!button || button.disabled) return;
    if (recentDeleteArmed === id) {
      recentDeleteArmed = '';
      if (recentDeleteTimer) {
        clearTimeout(recentDeleteTimer);
        recentDeleteTimer = null;
      }
      deleteRecent(id, button);
      return;
    }
    if (recentDeleteArmed) {
      const old = shell.querySelector('[data-act="recentDelete"][data-id="' + recentDeleteArmed + '"]');
      if (old) {
        old.textContent = 'delete';
        delete old.dataset.armed;
      }
    }
    recentDeleteArmed = id;
    if (recentDeleteTimer) clearTimeout(recentDeleteTimer);
    button.dataset.armed = '1';
    button.textContent = 'sure?';
    setNotice('Press delete again to remove message ' + id + '.');
    recentDeleteTimer = setTimeout(() => {
      recentDeleteArmed = '';
      recentDeleteTimer = null;
      if (button && button.isConnected) {
        button.textContent = 'delete';
        delete button.dataset.armed;
      }
    }, 4000);
  }

  async function deleteRecent(id, button) {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Deleting...';
    }
    try {
      const result = await API.deleteMessage({
        channelId: apiState.channelId,
        token: apiState.token,
        messageId: id,
        origin: apiOrigin(),
      });
      if (!result.ok) {
        setNotice(result.error || 'Delete failed.', 'bad');
        logEntry('err', 'Delete failed: ' + (result.error || 'unknown error'));
        return;
      }
      recentMessages = recentMessages.filter((row) => row.id !== id);
      recentPicked = recentPicked.filter((pickId) => pickId !== id);
      resetRecentBulkArm();
      recentLoaded = true;
      paintRecent();
      if (refs.recentNote) {
        refs.recentNote.textContent = recentMessages.length
          ? recentMessages.length + (recentMessages.length === 1 ? ' message loaded.' : ' messages loaded.')
          : 'No recent messages.';
      }
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · deleted message ' + id);
      setNotice(result.already ? 'Message was already gone.' : 'Deleted message ' + id + '.');
    } finally {
      if (button && button.isConnected) {
        button.disabled = false;
        button.textContent = 'delete';
        delete button.dataset.armed;
      }
    }
  }

  async function loadRecent() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.recentNote) refs.recentNote.textContent = 'Add a token in token mode to load recent messages.';
      setNotice('Add a token in token mode to load recent messages.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.recentNote) refs.recentNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadRecent"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.listMessages({
        channelId: apiState.channelId,
        token: apiState.token,
        limit: 10,
        origin: apiOrigin(),
      });
      if (!result.ok) {
        if (refs.recentNote) refs.recentNote.textContent = result.error || 'Load recent failed.';
        setNotice(result.error || 'Load recent failed.', 'bad');
        logEntry('err', 'Load recent failed: ' + (result.error || 'unknown error'));
        return;
      }
      recentMessages = result.messages;
      recentPicked = [];
      resetRecentBulkArm();
      recentLoaded = true;
      paintRecent();
      if (!recentMessages.length) {
        if (refs.recentNote) refs.recentNote.textContent = 'No recent messages.';
        setNotice('No recent messages.');
        return;
      }
      if (refs.recentNote) refs.recentNote.textContent = recentMessages.length + (recentMessages.length === 1 ? ' message loaded.' : ' messages loaded.');
      setNotice('Loaded ' + recentMessages.length + (recentMessages.length === 1 ? ' message.' : ' messages.'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load recent';
      }
    }
  }

  // Round 127: load the next older page and pick every row in one click.
  async function loadOlder() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.recentNote) refs.recentNote.textContent = 'Add a token in token mode to load recent messages.';
      setNotice('Add a token in token mode to load recent messages.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.recentNote) refs.recentNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (!recentLoaded || !recentMessages.length) {
      setNotice('Load recent messages first.');
      return;
    }
    const button = shell.querySelector('[data-act="loadOlder"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const oldest = recentMessages[recentMessages.length - 1];
      const result = await API.listMessages({
        channelId: apiState.channelId,
        token: apiState.token,
        limit: 10,
        before: oldest.id,
        origin: apiOrigin(),
      });
      if (!result.ok) {
        if (refs.recentNote) refs.recentNote.textContent = result.error || 'Load older failed.';
        setNotice(result.error || 'Load older failed.', 'bad');
        logEntry('err', 'Load older failed: ' + (result.error || 'unknown error'));
        return;
      }
      const known = new Set(recentMessages.map((row) => row.id));
      const fresh = result.messages.filter((row) => !known.has(row.id));
      recentMessages = recentMessages.concat(fresh);
      recentLoaded = true;
      paintRecent();
      if (!fresh.length) {
        if (refs.recentNote) refs.recentNote.textContent = recentMessages.length + (recentMessages.length === 1 ? ' message loaded' : ' messages loaded') + ' · no older messages.';
        setNotice('No older messages.');
        return;
      }
      if (refs.recentNote) refs.recentNote.textContent = recentMessages.length + (recentMessages.length === 1 ? ' message loaded' : ' messages loaded') + ' · older added.';
      setNotice('Added ' + fresh.length + (fresh.length === 1 ? ' older message.' : ' older messages.'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load older';
      }
    }
  }

  function pickAllRecent() {
    const rows = Array.isArray(recentMessages) ? recentMessages : [];
    if (!rows.length) return;
    const ids = rows.map((row) => row.id);
    const allPicked = ids.every((id) => recentPicked.includes(id));
    recentPicked = allPicked ? [] : ids.slice(0, 100);
    resetRecentBulkArm();
    paintRecent();
    setNotice(allPicked ? 'Picked messages cleared.' : 'Picked ' + recentPicked.length + (recentPicked.length === 1 ? ' message.' : ' messages.'));
  }

  // Round 126: pick recent messages and delete them in one bulk call.
  function resetRecentBulkArm() {
    recentBulkArmed = false;
    if (recentBulkTimer) {
      clearTimeout(recentBulkTimer);
      recentBulkTimer = null;
    }
    const button = shell.querySelector('[data-act="bulkDelete"]');
    if (button) {
      button.disabled = false;
      button.textContent = 'delete picked';
      delete button.dataset.armed;
    }
  }

  function paintRecentBulk() {
    const row = refs.recentBulkRow;
    const rows = Array.isArray(recentMessages) ? recentMessages : [];
    const button = shell.querySelector('[data-act="bulkDelete"]');
    if (!row) return;
    row.hidden = !rows.length;
    if (!rows.length) return;
    if (refs.recentPickNote) {
      refs.recentPickNote.textContent = recentPicked.length
        ? recentPicked.length + (recentPicked.length === 1 ? ' message picked' : ' messages picked')
        : 'Pick 2 or more messages.';
    }
    if (button && !recentBulkArmed && !button.disabled) button.textContent = 'delete picked';
    const pickAll = shell.querySelector('[data-act="pickAllRecent"]');
    if (pickAll) {
      const allPicked = rows.length > 0 && rows.every((row) => recentPicked.includes(row.id));
      pickAll.textContent = allPicked ? 'unpick all' : 'pick all';
      pickAll.disabled = !rows.length;
    }
  }

  async function bulkDeletePicked() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const ids = recentPicked.filter((id) => recentMessages.some((row) => row.id === id));
    if (ids.length < 2) {
      setNotice('Pick at least 2 messages to delete.', 'bad');
      return;
    }
    if (ids.length > 100) {
      setNotice('Delete up to 100 messages at once.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="bulkDelete"]');
    if (button && button.disabled) return;
    if (!recentBulkArmed) {
      resetRecentBulkArm();
      recentBulkArmed = true;
      if (button) {
        button.textContent = 'sure?';
        button.dataset.armed = '1';
      }
      setNotice('Press delete picked again to remove ' + ids.length + ' messages.');
      recentBulkTimer = setTimeout(() => { resetRecentBulkArm(); }, 4000);
      return;
    }
    resetRecentBulkArm();
    if (button) {
      button.disabled = true;
      button.textContent = 'Deleting...';
    }
    const count = ids.length;
    try {
      const result = await API.bulkDelete({
        channelId: apiState.channelId,
        token: apiState.token,
        messageIds: ids,
        origin: apiOrigin(),
      });
      if (!result.ok) {
        setNotice(result.error || 'Bulk delete failed.', 'bad');
        logEntry('err', 'Bulk delete failed: ' + (result.error || 'unknown error'));
        return;
      }
      recentMessages = recentMessages.filter((row) => !ids.includes(row.id));
      recentPicked = [];
      recentLoaded = true;
      paintRecent();
      if (refs.recentNote) {
        refs.recentNote.textContent = recentMessages.length
          ? recentMessages.length + (recentMessages.length === 1 ? ' message loaded.' : ' messages loaded.')
          : 'No recent messages.';
      }
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · deleted ' + count + ' messages');
      setNotice('Deleted ' + count + ' messages.');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'delete picked';
      }
    }
  }

  // Round 124: thread tools. Start a public thread on a message, list active
  // server threads and use or join one.
  function paintThreadToolHint() {
    if (!refs.threadToolHint) return;
    const messageRaw = field('threadFromMessage') ? field('threadFromMessage').value.trim() : '';
    const name = field('threadFromName') ? field('threadFromName').value.trim() : '';
    let hint = 'optional · start or pick a thread';
    let state = 'off';
    if (messageRaw || name) {
      if (!messageRaw && name) {
        if (name.length > 100) {
          hint = 'thread name is over 100 characters';
          state = 'bad';
        } else {
          hint = 'starts an empty thread';
          state = 'on';
        }
      } else if (!C.messageId(messageRaw)) {
        hint = 'message ID must be 15 to 22 digits';
        state = 'bad';
      } else if (!name) {
        hint = 'add a thread name';
        state = 'bad';
      } else if (name.length > 100) {
        hint = 'thread name is over 100 characters';
        state = 'bad';
      } else {
        hint = 'starts a thread on message ' + messageRaw;
        state = 'on';
      }
    }
    refs.threadToolHint.textContent = hint;
    if (refs.threadToolBox) refs.threadToolBox.dataset.state = state;
  }

  function paintThreads() {
    const box = refs.threadList;
    if (!box) return;
    const rows = Array.isArray(threadList) ? threadList : [];
    box.hidden = !rows.length;
    box.textContent = '';
    if (!rows.length) return;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row thread-row';
      item.dataset.threadId = row.id;
      const main = document.createElement('div');
      main.className = 'pin-main thread-main';
      const name = document.createElement('b');
      name.textContent = '#' + (row.name || row.id);
      const meta = document.createElement('span');
      meta.textContent = 'ID ' + row.id + (row.parentId ? ' · in ' + row.parentId : '');
      const small = document.createElement('small');
      small.textContent = (row.messageCount || 0) + (row.messageCount === 1 ? ' message' : ' messages') + (row.joined ? ' · joined' : '');
      main.appendChild(name);
      main.appendChild(meta);
      main.appendChild(small);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const useButton = document.createElement('button');
      useButton.type = 'button';
      useButton.dataset.act = 'useThread';
      useButton.dataset.id = row.id;
      useButton.textContent = 'use';
      useButton.addEventListener('click', () => useThread(row));
      const joinButton = document.createElement('button');
      joinButton.type = 'button';
      joinButton.dataset.act = 'joinThread';
      joinButton.dataset.id = row.id;
      joinButton.textContent = row.joined ? 'joined' : 'join';
      joinButton.disabled = Boolean(row.joined);
      if (!row.joined) joinButton.addEventListener('click', () => joinThread(row, joinButton));
      actions.appendChild(useButton);
      actions.appendChild(joinButton);
      if (row.joined) {
        const leaveButton = document.createElement('button');
        leaveButton.type = 'button';
        leaveButton.dataset.act = 'leaveThread';
        leaveButton.dataset.id = row.id;
        leaveButton.textContent = 'leave';
        leaveButton.addEventListener('click', () => leaveThread(row, leaveButton));
        actions.appendChild(leaveButton);
      }
      const archiveButton = document.createElement('button');
      archiveButton.type = 'button';
      archiveButton.dataset.act = 'archiveThread';
      archiveButton.dataset.id = row.id;
      archiveButton.textContent = 'archive';
      archiveButton.addEventListener('click', () => archiveThreadRow(row, archiveButton));
      actions.appendChild(archiveButton);
      item.appendChild(main);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  function useThread(row) {
    if (state === 'running' || state === 'waiting' || state === 'window' || state === 'paused' || state === 'scheduled') {
      setNotice('Stop the run before changing the target.', 'bad');
      return;
    }
    readApiFields();
    const kind = API.channelTypeInfo ? API.channelTypeInfo(11) : { type: 11, typeName: 'thread', direct: false, sendable: true };
    const name = row.name || row.id;
    apiState.channelId = row.id;
    if (field('apiChannel')) field('apiChannel').value = row.id;
    saveApi();
    apiChannel = {
      ok: true,
      id: row.id,
      name,
      type: kind.type,
      typeName: kind.typeName,
      direct: kind.direct,
      sendable: kind.sendable,
      nsfw: false,
      guildId: row.guildId || '',
      parentId: row.parentId || '',
      topic: '',
      slowmode: 0,
      flags: 0,
      availableTags: [],
    };
    targetInfo[row.id] = apiChannel;
    rememberChannel({ id: row.id, name });
    paintApi();
    paint();
    setNotice('Thread #' + name + ' is the target.');
    logEntry('ok', 'Target set to thread #' + name + ' (' + row.id + ').');
  }

  async function joinThread(row, button) {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Joining...';
    }
    try {
      const result = await API.joinThread({ channelId: row.id, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        setNotice(result.error || 'Join failed.', 'bad');
        logEntry('err', 'Join thread failed: ' + (result.error || 'unknown error'));
        if (button && button.isConnected) {
          button.disabled = false;
          button.textContent = 'join';
        }
        return;
      }
      row.joined = true;
      paintThreads();
      setNotice('Joined thread ' + row.id + '.');
      logEntry('ok', 'joined thread #' + (row.name || row.id) + ' (' + row.id + ')');
    } catch (error) {
      setNotice('Join failed.', 'bad');
      if (button && button.isConnected) {
        button.disabled = false;
        button.textContent = 'join';
      }
    }
  }

  async function leaveThread(row, button) {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Leaving...';
    }
    try {
      const result = await API.leaveThread({ channelId: row.id, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        setNotice(result.error || 'Leave failed.', 'bad');
        logEntry('err', 'Leave thread failed: ' + (result.error || 'unknown error'));
        if (button && button.isConnected) {
          button.disabled = false;
          button.textContent = 'leave';
        }
        return;
      }
      row.joined = false;
      paintThreads();
      setNotice('Left thread ' + row.id + '.');
      logEntry('ok', 'left thread #' + (row.name || row.id) + ' (' + row.id + ')');
    } catch (error) {
      setNotice('Leave failed.', 'bad');
      if (button && button.isConnected) {
        button.disabled = false;
        button.textContent = 'leave';
      }
    }
  }

  // Round 128: archive an active thread, list archived threads and unarchive
  // one. PATCH /channels/{id} with { archived: true | false }.
  async function archiveThreadRow(row, button) {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Archiving...';
    }
    try {
      const result = await API.setThreadArchived({ channelId: row.id, token: apiState.token, archived: true, origin: apiOrigin() });
      if (!result.ok) {
        setNotice(result.error || 'Archive failed.', 'bad');
        logEntry('err', 'Archive thread failed: ' + (result.error || 'unknown error'));
        if (button && button.isConnected) {
          button.disabled = false;
          button.textContent = 'archive';
        }
        return;
      }
      threadList = threadList.filter((item) => item.id !== row.id);
      paintThreads();
      if (refs.threadListNote) {
        refs.threadListNote.textContent = threadList.length
          ? threadList.length + (threadList.length === 1 ? ' thread loaded.' : ' threads loaded.')
          : 'No active threads.';
      }
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · archived thread #' + (row.name || row.id) + ' (' + row.id + ')');
      setNotice('Archived thread #' + (row.name || row.id) + '.');
    } catch (error) {
      setNotice('Archive failed.', 'bad');
      if (button && button.isConnected) {
        button.disabled = false;
        button.textContent = 'archive';
      }
    }
  }

  async function unarchiveThreadRow(row, button) {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Unarchiving...';
    }
    try {
      const result = await API.setThreadArchived({ channelId: row.id, token: apiState.token, archived: false, origin: apiOrigin() });
      if (!result.ok) {
        setNotice(result.error || 'Unarchive failed.', 'bad');
        logEntry('err', 'Unarchive thread failed: ' + (result.error || 'unknown error'));
        if (button && button.isConnected) {
          button.disabled = false;
          button.textContent = 'unarchive';
        }
        return;
      }
      if (row.private) {
        privateArchivedThreads = privateArchivedThreads.filter((item) => item.id !== row.id);
        paintPrivateArchivedThreads();
        if (refs.privateArchivedNote) {
          refs.privateArchivedNote.textContent = privateArchivedThreads.length
            ? privateArchivedThreads.length + (privateArchivedThreads.length === 1 ? ' private archived thread loaded.' : ' private archived threads loaded.')
            : 'No private archived threads.';
        }
      } else {
        archivedThreads = archivedThreads.filter((item) => item.id !== row.id);
        paintArchivedThreads();
        if (refs.archivedNote) {
          refs.archivedNote.textContent = archivedThreads.length
            ? archivedThreads.length + (archivedThreads.length === 1 ? ' archived thread loaded.' : ' archived threads loaded.')
            : 'No archived threads.';
        }
      }
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · unarchived thread #' + (row.name || row.id) + ' (' + row.id + ')');
      setNotice('Unarchived thread #' + (row.name || row.id) + '.');
    } catch (error) {
      setNotice('Unarchive failed.', 'bad');
      if (button && button.isConnected) {
        button.disabled = false;
        button.textContent = 'unarchive';
      }
    }
  }

  function paintArchivedThreads() {
    const box = refs.archivedList;
    if (!box) return;
    const rows = Array.isArray(archivedThreads) ? archivedThreads : [];
    box.hidden = !rows.length;
    box.textContent = '';
    if (!rows.length) return;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row thread-row archived-row';
      item.dataset.archivedId = row.id;
      const main = document.createElement('div');
      main.className = 'pin-main thread-main';
      const name = document.createElement('b');
      name.textContent = '#' + (row.name || row.id);
      const meta = document.createElement('span');
      const date = row.archiveTimestamp && row.archiveTimestamp.length >= 10 ? ' · archived ' + row.archiveTimestamp.slice(0, 10) : '';
      meta.textContent = 'ID ' + row.id + date;
      const small = document.createElement('small');
      small.textContent = (row.messageCount || 0) + (row.messageCount === 1 ? ' message' : ' messages') + (row.locked ? ' · locked' : '');
      main.appendChild(name);
      main.appendChild(meta);
      main.appendChild(small);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const useButton = document.createElement('button');
      useButton.type = 'button';
      useButton.dataset.act = 'useThread';
      useButton.dataset.id = row.id;
      useButton.textContent = 'use';
      useButton.addEventListener('click', () => useThread(row));
      const unarchiveButton = document.createElement('button');
      unarchiveButton.type = 'button';
      unarchiveButton.dataset.act = 'unarchiveThread';
      unarchiveButton.dataset.id = row.id;
      unarchiveButton.textContent = 'unarchive';
      unarchiveButton.addEventListener('click', () => unarchiveThreadRow(row, unarchiveButton));
      actions.appendChild(useButton);
      actions.appendChild(unarchiveButton);
      item.appendChild(main);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  async function loadArchivedThreads() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.archivedNote) refs.archivedNote.textContent = 'Add a token in token mode to load archived threads.';
      setNotice('Add a token in token mode to load archived threads.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.archivedNote) refs.archivedNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadArchivedThreads"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.guildArchivedThreads({ channelId: apiState.channelId, token: apiState.token, limit: 25, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.archivedNote) refs.archivedNote.textContent = result.error || 'Load archived failed.';
        setNotice(result.error || 'Load archived failed.', 'bad');
        logEntry('err', 'Load archived failed: ' + (result.error || 'unknown error'));
        return;
      }
      const fallbackGuild = apiChannel && apiChannel.guildId ? apiChannel.guildId : '';
      archivedThreads = result.threads.map((row) => ({ ...row, guildId: row.guildId || fallbackGuild }));
      archivedLoaded = true;
      paintArchivedThreads();
      if (!archivedThreads.length) {
        if (refs.archivedNote) refs.archivedNote.textContent = 'No archived threads.';
        setNotice('No archived threads.');
        return;
      }
      if (refs.archivedNote) {
        refs.archivedNote.textContent = archivedThreads.length + (archivedThreads.length === 1 ? ' archived thread loaded.' : ' archived threads loaded.');
      }
      setNotice('Loaded ' + archivedThreads.length + (archivedThreads.length === 1 ? ' archived thread.' : ' archived threads.'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load archived';
      }
    }
  }

  // Round 130: private archived threads the user has joined. Rows reuse the
  // archived row shape and the same unarchive call.
  function paintPrivateArchivedThreads() {
    const box = refs.privateArchivedList;
    if (!box) return;
    const rows = Array.isArray(privateArchivedThreads) ? privateArchivedThreads : [];
    box.hidden = !rows.length;
    box.textContent = '';
    if (!rows.length) return;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row thread-row archived-row private-archived-row';
      item.dataset.privateArchivedId = row.id;
      const main = document.createElement('div');
      main.className = 'pin-main thread-main';
      const name = document.createElement('b');
      name.textContent = '#' + (row.name || row.id);
      const meta = document.createElement('span');
      const date = row.archiveTimestamp && row.archiveTimestamp.length >= 10 ? ' · archived ' + row.archiveTimestamp.slice(0, 10) : '';
      meta.textContent = 'ID ' + row.id + date;
      const small = document.createElement('small');
      small.textContent = (row.messageCount || 0) + (row.messageCount === 1 ? ' message' : ' messages') + (row.locked ? ' · locked' : '') + ' · private';
      main.appendChild(name);
      main.appendChild(meta);
      main.appendChild(small);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const useButton = document.createElement('button');
      useButton.type = 'button';
      useButton.dataset.act = 'useThread';
      useButton.dataset.id = row.id;
      useButton.textContent = 'use';
      useButton.addEventListener('click', () => useThread(row));
      const unarchiveButton = document.createElement('button');
      unarchiveButton.type = 'button';
      unarchiveButton.dataset.act = 'unarchiveThread';
      unarchiveButton.dataset.id = row.id;
      unarchiveButton.textContent = 'unarchive';
      unarchiveButton.addEventListener('click', () => unarchiveThreadRow(row, unarchiveButton));
      actions.appendChild(useButton);
      actions.appendChild(unarchiveButton);
      item.appendChild(main);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  async function loadPrivateArchivedThreads() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.privateArchivedNote) refs.privateArchivedNote.textContent = 'Add a token in token mode to load private archived threads.';
      setNotice('Add a token in token mode to load private archived threads.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.privateArchivedNote) refs.privateArchivedNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadPrivateArchivedThreads"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.guildPrivateArchivedThreads({ channelId: apiState.channelId, token: apiState.token, limit: 25, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.privateArchivedNote) refs.privateArchivedNote.textContent = result.error || 'Load private archived failed.';
        setNotice(result.error || 'Load private archived failed.', 'bad');
        logEntry('err', 'Load private archived failed: ' + (result.error || 'unknown error'));
        return;
      }
      const fallbackGuild = apiChannel && apiChannel.guildId ? apiChannel.guildId : '';
      privateArchivedThreads = result.threads.map((row) => ({ ...row, private: true, guildId: row.guildId || fallbackGuild }));
      privateArchivedLoaded = true;
      paintPrivateArchivedThreads();
      if (!privateArchivedThreads.length) {
        if (refs.privateArchivedNote) refs.privateArchivedNote.textContent = 'No private archived threads.';
        setNotice('No private archived threads.');
        return;
      }
      if (refs.privateArchivedNote) {
        refs.privateArchivedNote.textContent = privateArchivedThreads.length + (privateArchivedThreads.length === 1 ? ' private archived thread loaded.' : ' private archived threads loaded.');
      }
      setNotice('Loaded ' + privateArchivedThreads.length + (privateArchivedThreads.length === 1 ? ' private archived thread.' : ' private archived threads.'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load private archived';
      }
    }
  }

  // Round 129: edit the target thread. load thread reads the current name,
  // lock, archive time and slowmode; save thread sends only the changed fields.
  function threadArchiveLabel(value) {
    if (value === 60) return '1 hour';
    if (value === 1440) return '1 day';
    if (value === 4320) return '3 days';
    if (value === 10080) return '7 days';
    return '';
  }

  function paintThreadEditHint() {
    if (!refs.threadEditHint) return;
    const nameInput = field('threadEditName');
    const name = nameInput ? nameInput.value.trim() : '';
    const locked = field('threadEditLocked') ? field('threadEditLocked').checked : false;
    const archiveRaw = field('threadEditArchive') ? field('threadEditArchive').value : '';
    const archive = [60, 1440, 4320, 10080].includes(Number(archiveRaw)) ? Number(archiveRaw) : 0;
    const slowRaw = field('threadEditSlow') ? field('threadEditSlow').value.trim() : '';
    const slow = slowRaw === '' ? 0 : Number(slowRaw);
    let hint = 'optional · rename, lock or set slowmode';
    if (threadEditLoaded) {
      const changes = [];
      if (name && name !== threadEditLoaded.name) {
        const short = name.length > 24 ? name.slice(0, 24) + '...' : name;
        changes.push('renames to "' + short + '"');
      }
      if (locked !== threadEditLoaded.locked) changes.push(locked ? 'locks the thread' : 'unlocks the thread');
      if (archive && archive !== threadEditLoaded.autoArchive) changes.push('archive after ' + threadArchiveLabel(archive));
      if (Number.isInteger(slow) && slow >= 0 && slow <= 21600 && slow !== threadEditLoaded.slowmode) changes.push('slowmode ' + slow + ' s');
      hint = changes.length ? changes.join(' · ') : 'no changes yet';
    }
    refs.threadEditHint.textContent = hint;
  }

  async function loadThreadInfo() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.threadEditNote) refs.threadEditNote.textContent = 'Add a token in token mode to load the thread.';
      setNotice('Add a token in token mode to load the thread.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.threadEditNote) refs.threadEditNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadThreadInfo"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.channelInfo({ channelId: apiState.channelId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.threadEditNote) refs.threadEditNote.textContent = result.error || 'Thread load failed.';
        setNotice(result.error || 'Thread load failed.', 'bad');
        return;
      }
      if (!result.thread) {
        if (refs.threadEditNote) refs.threadEditNote.textContent = 'This channel is not a thread.';
        setNotice('This channel is not a thread.', 'bad');
        return;
      }
      const archive = [60, 1440, 4320, 10080].includes(result.thread.autoArchive) ? result.thread.autoArchive : 0;
      threadEditLoaded = {
        id: result.id,
        name: result.name || '',
        locked: Boolean(result.thread.locked),
        autoArchive: archive,
        slowmode: result.slowmode || 0,
      };
      if (field('threadEditName')) field('threadEditName').value = threadEditLoaded.name;
      if (field('threadEditLocked')) field('threadEditLocked').checked = threadEditLoaded.locked;
      if (field('threadEditArchive')) field('threadEditArchive').value = archive ? String(archive) : '';
      if (field('threadEditSlow')) field('threadEditSlow').value = String(threadEditLoaded.slowmode);
      if (refs.threadEditNote) refs.threadEditNote.textContent = 'Editing #' + (threadEditLoaded.name || threadEditLoaded.id) + '.';
      paintThreadEditHint();
      setNotice('Thread loaded.');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load thread';
      }
    }
  }

  async function saveThreadInfo() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    const targetId = API.channelId(apiState.channelId);
    if (!targetId) {
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (!threadEditLoaded) {
      if (refs.threadEditNote) refs.threadEditNote.textContent = 'Load the thread first.';
      setNotice('Load the thread first.', 'bad');
      return;
    }
    if (threadEditLoaded.id !== targetId) {
      if (refs.threadEditNote) refs.threadEditNote.textContent = 'Load the thread again. The channel changed.';
      setNotice('Load the thread again. The channel changed.', 'bad');
      return;
    }
    const name = field('threadEditName') ? field('threadEditName').value.trim() : '';
    if (!name) {
      setNotice('Add a thread name.', 'bad');
      return;
    }
    if (name.length > 100) {
      setNotice('Thread name must be 1 to 100 characters.', 'bad');
      return;
    }
    const locked = field('threadEditLocked') ? field('threadEditLocked').checked : false;
    const archiveRaw = field('threadEditArchive') ? field('threadEditArchive').value : '';
    const archive = archiveRaw === '' ? 0 : Number(archiveRaw);
    if (archiveRaw !== '' && ![60, 1440, 4320, 10080].includes(archive)) {
      setNotice('Thread archive time must be 60, 1440, 4320 or 10080.', 'bad');
      return;
    }
    const slowRaw = field('threadEditSlow') ? field('threadEditSlow').value.trim() : '';
    const slow = slowRaw === '' ? 0 : Number(slowRaw);
    if (!Number.isInteger(slow) || slow < 0 || slow > 21600) {
      setNotice('Slowmode must be 0 to 21600 seconds.', 'bad');
      return;
    }
    const patch = {};
    if (name !== threadEditLoaded.name) patch.name = name;
    if (locked !== threadEditLoaded.locked) patch.locked = locked;
    if (archive && archive !== threadEditLoaded.autoArchive) patch.autoArchive = archive;
    if (slow !== threadEditLoaded.slowmode) patch.slowmode = slow;
    if (!Object.keys(patch).length) {
      setNotice('Nothing changed.');
      return;
    }
    const button = shell.querySelector('[data-act="saveThreadInfo"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }
    try {
      const result = await API.editThread({ channelId: targetId, token: apiState.token, ...patch, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.threadEditNote) refs.threadEditNote.textContent = result.error || 'Thread save failed.';
        setNotice(result.error || 'Thread save failed.', 'bad');
        logEntry('err', 'Thread save failed: ' + (result.error || 'unknown error'));
        return;
      }
      const nextName = result.name || name;
      threadEditLoaded = {
        id: result.id || targetId,
        name: nextName,
        locked: typeof result.locked === 'boolean' ? result.locked : locked,
        autoArchive: result.autoArchive || archive || threadEditLoaded.autoArchive,
        slowmode: typeof result.slowmode === 'number' ? result.slowmode : slow,
      };
      if (field('threadEditName')) field('threadEditName').value = threadEditLoaded.name;
      if (field('threadEditLocked')) field('threadEditLocked').checked = threadEditLoaded.locked;
      if (field('threadEditArchive')) field('threadEditArchive').value = threadEditLoaded.autoArchive ? String(threadEditLoaded.autoArchive) : '';
      if (field('threadEditSlow')) field('threadEditSlow').value = String(threadEditLoaded.slowmode);
      if (apiChannel && apiChannel.id === targetId) apiChannel.name = nextName;
      for (const row of threadList) {
        if (row.id !== targetId) continue;
        row.name = nextName;
        row.locked = threadEditLoaded.locked;
        row.autoArchive = threadEditLoaded.autoArchive;
      }
      paintThreads();
      paintThreadEditHint();
      if (refs.threadEditNote) refs.threadEditNote.textContent = 'Saved #' + nextName + '.';
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + targetId;
      logEntry('ok', label + ' · updated thread #' + nextName + ' (' + targetId + ')');
      setNotice('Thread updated.');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'save thread';
      }
    }
  }

  // Round 129: thread members. List who is in the target thread, add one
  // user by ID and remove one user after a second press.
  function paintThreadMembersHint() {
    if (!refs.threadMembersHint) return;
    const input = field('threadMemberUser');
    const raw = input ? input.value.trim() : '';
    let hint = 'optional · list, add, load or remove thread members';
    if (raw) hint = C.messageId(raw) ? 'adds or loads user ' + raw : 'user ID must be 15 to 22 digits';
    refs.threadMembersHint.textContent = hint;
  }

  function paintThreadMembers() {
    const box = refs.threadMemberList;
    if (!box) return;
    const rows = Array.isArray(threadMembers) ? threadMembers : [];
    box.hidden = !rows.length;
    box.textContent = '';
    if (!rows.length) return;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row thread-row thread-member-row';
      item.dataset.threadMemberId = row.id;
      const main = document.createElement('div');
      main.className = 'pin-main thread-main';
      const name = document.createElement('b');
      name.textContent = '@' + (row.name || row.username || row.id);
      const meta = document.createElement('span');
      const extra = row.username && row.username !== row.name ? ' · @' + row.username : '';
      meta.textContent = 'ID ' + row.id + extra + (row.bot ? ' · bot' : '');
      const small = document.createElement('small');
      const bits = [row.joinedAt && row.joinedAt.length >= 10 ? 'joined ' + row.joinedAt.slice(0, 10) : 'thread member'];
      if (row.flags) bits.push('flags ' + row.flags);
      if (row.roles) bits.push(row.roles + (row.roles === 1 ? ' role' : ' roles'));
      small.textContent = bits.join(' · ');
      main.appendChild(name);
      main.appendChild(meta);
      main.appendChild(small);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const removeButton = document.createElement('button');
      removeButton.type = 'button';
      removeButton.dataset.act = 'removeThreadMember';
      removeButton.dataset.id = row.id;
      removeButton.textContent = threadMemberArmed === row.id ? 'sure?' : 'remove';
      if (threadMemberArmed === row.id) removeButton.dataset.armed = '1';
      removeButton.addEventListener('click', () => removeThreadMemberRow(row, removeButton));
      actions.appendChild(removeButton);
      item.appendChild(main);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  function disarmThreadMember(button) {
    if (threadMemberTimer) {
      clearTimeout(threadMemberTimer);
      threadMemberTimer = null;
    }
    threadMemberArmed = '';
    if (button && button.isConnected) {
      button.textContent = 'remove';
      delete button.dataset.armed;
    }
  }

  function armThreadMember(row, button) {
    if (threadMemberTimer) clearTimeout(threadMemberTimer);
    threadMemberArmed = row.id;
    if (button) {
      button.textContent = 'sure?';
      button.dataset.armed = '1';
    }
    setNotice('Press remove again to remove @' + (row.name || row.id) + ' from the thread.');
    threadMemberTimer = setTimeout(() => {
      threadMemberTimer = null;
      threadMemberArmed = '';
      paintThreadMembers();
    }, 4000);
  }

  async function removeThreadMemberRow(row, button) {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    if (threadMemberArmed !== row.id) {
      armThreadMember(row, button);
      return;
    }
    disarmThreadMember(button);
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Removing...';
    }
    try {
      const result = await API.removeThreadMember({ channelId: apiState.channelId, userId: row.id, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        setNotice(result.error || 'Remove member failed.', 'bad');
        logEntry('err', 'Remove thread member failed: ' + (result.error || 'unknown error'));
        if (button && button.isConnected) {
          button.disabled = false;
          button.textContent = 'remove';
        }
        return;
      }
      threadMembers = threadMembers.filter((item) => item.id !== row.id);
      paintThreadMembers();
      if (refs.threadMembersNote) {
        refs.threadMembersNote.textContent = threadMembers.length
          ? threadMembers.length + (threadMembers.length === 1 ? ' member loaded.' : ' members loaded.')
          : 'No thread members.';
      }
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · removed thread member @' + (row.name || row.id) + ' (' + row.id + ')');
      setNotice('Removed @' + (row.name || row.id) + ' from the thread.');
    } catch (error) {
      setNotice('Remove member failed.', 'bad');
      if (button && button.isConnected) {
        button.disabled = false;
        button.textContent = 'remove';
      }
    }
  }

  async function loadThreadMembers() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.threadMembersNote) refs.threadMembersNote.textContent = 'Add a token in token mode to load thread members.';
      setNotice('Add a token in token mode to load thread members.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.threadMembersNote) refs.threadMembersNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && typeof apiChannel.type === 'number' && ![10, 11, 12].includes(apiChannel.type)) {
      if (refs.threadMembersNote) refs.threadMembersNote.textContent = 'Use a thread ID in the channel field first.';
      setNotice('Use a thread ID in the channel field first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadThreadMembers"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.listThreadMembers({ channelId: apiState.channelId, token: apiState.token, limit: 100, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.threadMembersNote) refs.threadMembersNote.textContent = result.error || 'Load members failed.';
        setNotice(result.error || 'Load members failed.', 'bad');
        logEntry('err', 'Load thread members failed: ' + (result.error || 'unknown error'));
        return;
      }
      threadMembers = result.members;
      threadMembersLoaded = true;
      disarmThreadMember();
      paintThreadMembers();
      if (!threadMembers.length) {
        if (refs.threadMembersNote) refs.threadMembersNote.textContent = 'No thread members.';
        setNotice('No thread members.');
        return;
      }
      if (refs.threadMembersNote) refs.threadMembersNote.textContent = threadMembers.length + (threadMembers.length === 1 ? ' member loaded.' : ' members loaded.');
      setNotice('Loaded ' + threadMembers.length + (threadMembers.length === 1 ? ' thread member.' : ' thread members.'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load members';
      }
    }
  }

  // Round 140: read one thread member by user ID.
  async function loadThreadMember() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.threadMembersNote) refs.threadMembersNote.textContent = 'Add a token in token mode to load a thread member.';
      setNotice('Add a token in token mode to load a thread member.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.threadMembersNote) refs.threadMembersNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && typeof apiChannel.type === 'number' && ![10, 11, 12].includes(apiChannel.type)) {
      if (refs.threadMembersNote) refs.threadMembersNote.textContent = 'Use a thread ID in the channel field first.';
      setNotice('Use a thread ID in the channel field first.', 'bad');
      return;
    }
    const userId = field('threadMemberUser') ? field('threadMemberUser').value.trim() : '';
    if (!C.messageId(userId)) {
      if (refs.threadMembersNote) refs.threadMembersNote.textContent = 'User ID must be 15 to 22 digits.';
      setNotice('User ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadThreadMember"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getThreadMember({ channelId: apiState.channelId, userId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.threadMembersNote) refs.threadMembersNote.textContent = result.error || 'Load thread member failed.';
        setNotice(result.error || 'Load thread member failed.', 'bad');
        logEntry('err', 'Load thread member failed: ' + (result.error || 'unknown error'));
        return;
      }
      threadMembers = [result.member];
      threadMembersLoaded = true;
      disarmThreadMember();
      paintThreadMembers();
      const text = 'Loaded thread member @' + (result.member.name || result.member.id) + '.';
      if (refs.threadMembersNote) refs.threadMembersNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · loaded thread member @' + (result.member.name || result.member.id) + ' (' + result.member.id + ')');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load member';
      }
    }
  }

  async function addThreadMember() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const input = field('threadMemberUser');
    const userId = input ? input.value.trim() : '';
    if (!C.messageId(userId)) {
      setNotice('User ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="addThreadMember"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Adding...';
    }
    try {
      const result = await API.addThreadMember({ channelId: apiState.channelId, userId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        setNotice(result.error || 'Add member failed.', 'bad');
        logEntry('err', 'Add thread member failed: ' + (result.error || 'unknown error'));
        return;
      }
      if (threadMembersLoaded && !threadMembers.some((item) => item.id === userId)) {
        threadMembers = threadMembers.concat([{ id: userId, name: 'user ' + userId, username: '', nick: '', bot: false, joinedAt: '', flags: 0 }]);
        paintThreadMembers();
        if (refs.threadMembersNote) refs.threadMembersNote.textContent = threadMembers.length + (threadMembers.length === 1 ? ' member loaded.' : ' members loaded.');
      }
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · added thread member ' + userId);
      setNotice('Added user ' + userId + ' to the thread.');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'add member';
      }
    }
  }

  async function loadThreads() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.threadListNote) refs.threadListNote.textContent = 'Add a token in token mode to load threads.';
      setNotice('Add a token in token mode to load threads.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.threadListNote) refs.threadListNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadThreads"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const channel = await API.channelInfo({ channelId: apiState.channelId, token: apiState.token, origin: apiOrigin() });
      if (!channel.ok) {
        if (refs.threadListNote) refs.threadListNote.textContent = channel.error || 'Channel check failed.';
        setNotice(channel.error || 'Channel check failed.', 'bad');
        return;
      }
      if (!channel.guildId) {
        if (refs.threadListNote) refs.threadListNote.textContent = 'This channel is not in a server.';
        setNotice('This channel is not in a server.', 'bad');
        return;
      }
      const result = await API.guildActiveThreads({ guildId: channel.guildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.threadListNote) refs.threadListNote.textContent = result.error || 'Load threads failed.';
        setNotice(result.error || 'Load threads failed.', 'bad');
        logEntry('err', 'Load threads failed: ' + (result.error || 'unknown error'));
        return;
      }
      threadList = result.threads;
      paintThreads();
      if (!threadList.length) {
        if (refs.threadListNote) refs.threadListNote.textContent = 'No active threads.';
        setNotice('No active threads.');
        return;
      }
      if (refs.threadListNote) refs.threadListNote.textContent = threadList.length + (threadList.length === 1 ? ' thread loaded.' : ' threads loaded.');
      setNotice('Loaded ' + threadList.length + (threadList.length === 1 ? ' thread.' : ' threads.'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load threads';
      }
    }
  }

  async function startThreadFromMessage() {
    readApiFields();
    saveApi();
    if (state === 'running' || state === 'waiting' || state === 'window' || state === 'paused' || state === 'scheduled') {
      setNotice('Stop the run before changing the target.', 'bad');
      return;
    }
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    const channelRaw = apiState.channelId;
    if (!API.channelId(channelRaw)) {
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && (apiChannel.type === 15 || apiChannel.type === 16)) {
      setNotice('Thread from message works in a text or announcement channel.', 'bad');
      return;
    }
    const messageRaw = field('threadFromMessage') ? field('threadFromMessage').value.trim() : '';
    const name = field('threadFromName') ? field('threadFromName').value.trim() : '';
    if (!C.messageId(messageRaw)) {
      setNotice('Thread message ID must be 15 to 22 digits.', 'bad');
      return;
    }
    if (!name) {
      setNotice('Add a thread name.', 'bad');
      return;
    }
    if (name.length > 100) {
      setNotice('Thread name must be 1 to 100 characters.', 'bad');
      return;
    }
    const archiveRaw = field('threadFromArchive') ? field('threadFromArchive').value : '';
    const archive = [60, 1440, 4320, 10080].includes(Number(archiveRaw)) ? Number(archiveRaw) : undefined;
    const startLabel = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(channelRaw);
    const button = shell.querySelector('[data-act="startThreadFromMessage"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Starting...';
    }
    try {
      const result = await API.startThreadFromMessage({
        channelId: channelRaw,
        token: apiState.token,
        messageId: messageRaw,
        name,
        autoArchiveDuration: archive,
        origin: apiOrigin(),
      });
      if (!result.ok) {
        setNotice(result.error || 'Start thread failed.', 'bad');
        logEntry('err', 'Start thread failed: ' + (result.error || 'unknown error'));
        return;
      }
      const thread = result.thread;
      const kind = API.channelTypeInfo ? API.channelTypeInfo(thread.type || 11) : { type: 11, typeName: 'thread', direct: false, sendable: true };
      const threadName = thread.name || name;
      apiState.channelId = thread.id;
      if (field('apiChannel')) field('apiChannel').value = thread.id;
      saveApi();
      apiChannel = {
        ok: true,
        id: thread.id,
        name: threadName,
        type: kind.type,
        typeName: kind.typeName,
        direct: kind.direct,
        sendable: kind.sendable,
        nsfw: false,
        guildId: thread.guildId || '',
        parentId: channelRaw,
        topic: '',
        slowmode: 0,
        flags: 0,
        availableTags: [],
      };
      targetInfo[thread.id] = apiChannel;
      rememberChannel({ id: thread.id, name: threadName });
      if (field('threadFromMessage')) field('threadFromMessage').value = '';
      if (field('threadFromName')) field('threadFromName').value = '';
      if (field('threadFromArchive')) field('threadFromArchive').value = '';
      paintThreadToolHint();
      paintApi();
      paint();
      logEntry('ok', startLabel + ' · started thread ' + thread.id + ' · ' + threadName);
      setNotice('Started thread #' + threadName + '. It is the target channel.');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'start thread';
      }
    }
  }

  async function startEmptyThread() {
    readApiFields();
    saveApi();
    if (state === 'running' || state === 'waiting' || state === 'window' || state === 'paused' || state === 'scheduled') {
      setNotice('Stop the run before changing the target.', 'bad');
      return;
    }
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    const channelRaw = apiState.channelId;
    if (!API.channelId(channelRaw)) {
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && (apiChannel.type === 15 || apiChannel.type === 16)) {
      setNotice('Empty thread works in a text or announcement channel.', 'bad');
      return;
    }
    const name = field('threadFromName') ? field('threadFromName').value.trim() : '';
    if (!name) {
      setNotice('Add a thread name.', 'bad');
      return;
    }
    if (name.length > 100) {
      setNotice('Thread name must be 1 to 100 characters.', 'bad');
      return;
    }
    const archiveRaw = field('threadFromArchive') ? field('threadFromArchive').value : '';
    const archive = [60, 1440, 4320, 10080].includes(Number(archiveRaw)) ? Number(archiveRaw) : undefined;
    const startLabel = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(channelRaw);
    const button = shell.querySelector('[data-act="startEmptyThread"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Starting...';
    }
    try {
      const result = await API.startThread({
        channelId: channelRaw,
        token: apiState.token,
        name,
        autoArchiveDuration: archive,
        type: 11,
        origin: apiOrigin(),
      });
      if (!result.ok) {
        setNotice(result.error || 'Start thread failed.', 'bad');
        logEntry('err', 'Start thread failed: ' + (result.error || 'unknown error'));
        return;
      }
      const thread = result.thread;
      const kind = API.channelTypeInfo ? API.channelTypeInfo(thread.type || 11) : { type: 11, typeName: 'public thread', direct: false, sendable: true };
      const threadName = thread.name || name;
      apiState.channelId = thread.id;
      if (field('apiChannel')) field('apiChannel').value = thread.id;
      saveApi();
      apiChannel = {
        ok: true,
        id: thread.id,
        name: threadName,
        type: kind.type,
        typeName: kind.typeName,
        direct: kind.direct,
        sendable: kind.sendable,
        nsfw: false,
        guildId: thread.guildId || '',
        parentId: channelRaw,
        topic: '',
        slowmode: 0,
        flags: 0,
        availableTags: [],
      };
      targetInfo[thread.id] = apiChannel;
      rememberChannel({ id: thread.id, name: threadName });
      if (field('threadFromMessage')) field('threadFromMessage').value = '';
      if (field('threadFromName')) field('threadFromName').value = '';
      if (field('threadFromArchive')) field('threadFromArchive').value = '';
      paintThreadToolHint();
      paintApi();
      paint();
      logEntry('ok', startLabel + ' · started thread ' + thread.id + ' · ' + threadName);
      setNotice('Started thread #' + threadName + '. It is the target channel.');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'start empty thread';
      }
    }
  }

  // Round 128: message search. The route is guild-wide; the panel keeps the
  // search in the target channel unless whole server is on.
  function paintSearchHint() {
    if (!refs.searchHint) return;
    const text = field('searchText') ? field('searchText').value.trim() : '';
    const author = field('searchAuthor') ? field('searchAuthor').value.trim() : '';
    const has = field('searchHas') ? field('searchHas').value : '';
    const sort = field('searchSort') ? field('searchSort').value : 'newest';
    const whole = field('searchWhole') ? field('searchWhole').checked : false;
    const pinned = field('searchPinned') ? field('searchPinned').value : '';
    const mention = field('searchMention') ? field('searchMention').value.trim() : '';
    const mentionRole = field('searchMentionRole') ? field('searchMentionRole').value.trim() : '';
    const everyone = field('searchEveryone') ? field('searchEveryone').value : '';
    const nsfw = field('searchNsfw') ? field('searchNsfw').checked : false;
    const host = field('searchHost') ? field('searchHost').value.trim() : '';
    const file = field('searchFile') ? field('searchFile').value.trim() : '';
    let hint = 'optional · find messages in this channel';
    let state = 'off';
    if (author && !C.messageId(author)) {
      hint = 'author ID must be 15 to 22 digits';
      state = 'bad';
    } else if (mention && !C.messageId(mention)) {
      hint = 'mention ID must be 15 to 22 digits';
      state = 'bad';
    } else if (mentionRole && !C.messageId(mentionRole)) {
      hint = 'role ID must be 15 to 22 digits';
      state = 'bad';
    } else if (host.length > 256) {
      hint = 'link hostname is over 256 chars';
      state = 'bad';
    } else if (file.length > 1024) {
      hint = 'file name is over 1024 chars';
      state = 'bad';
    } else if (text.length > 1024) {
      hint = 'search text is over 1024 chars';
      state = 'bad';
    } else if (!text) {
      if (author || has || whole || sort !== 'newest' || pinned || mention || mentionRole || everyone || nsfw || host || file) {
        hint = 'add search text';
        state = 'bad';
      }
    } else {
      const short = text.length > 28 ? text.slice(0, 28) + '...' : text;
      hint = 'searches "' + short + '" ' + (whole ? 'in the whole server' : 'in this channel');
      if (has) hint += ' · has ' + has;
      if (sort !== 'newest') hint += ' · ' + sort;
      if (pinned === 'true') hint += ' · pinned';
      else if (pinned === 'false') hint += ' · not pinned';
      if (mention) hint += ' · mentions ' + mention;
      if (mentionRole) hint += ' · role ' + mentionRole;
      if (everyone === 'true') hint += ' · @everyone';
      else if (everyone === 'false') hint += ' · no @everyone';
      if (nsfw) hint += ' · nsfw';
      if (host) hint += ' · host ' + host;
      if (file) hint += ' · file ' + file;
      state = 'on';
    }
    refs.searchHint.textContent = hint;
    if (refs.searchBox) refs.searchBox.dataset.state = state;
  }

  function searchForm() {
    const text = field('searchText') ? field('searchText').value.trim() : '';
    const author = field('searchAuthor') ? field('searchAuthor').value.trim() : '';
    const has = field('searchHas') ? field('searchHas').value : '';
    const sort = field('searchSort') ? field('searchSort').value : 'newest';
    const whole = field('searchWhole') ? field('searchWhole').checked : false;
    const pinned = field('searchPinned') ? field('searchPinned').value : '';
    const mention = field('searchMention') ? field('searchMention').value.trim() : '';
    const mentionRole = field('searchMentionRole') ? field('searchMentionRole').value.trim() : '';
    const everyone = field('searchEveryone') ? field('searchEveryone').value : '';
    const nsfw = field('searchNsfw') ? field('searchNsfw').checked : false;
    const host = field('searchHost') ? field('searchHost').value.trim() : '';
    const file = field('searchFile') ? field('searchFile').value.trim() : '';
    if (!text) return { error: 'Add search text.' };
    if (text.length > 1024) return { error: 'Search text is over 1024 characters.' };
    if (author && !C.messageId(author)) return { error: 'Author ID must be 15 to 22 digits.' };
    if (mention && !C.messageId(mention)) return { error: 'Mention ID must be 15 to 22 digits.' };
    if (mentionRole && !C.messageId(mentionRole)) return { error: 'Role ID must be 15 to 22 digits.' };
    if (pinned && pinned !== 'true' && pinned !== 'false') return { error: 'Pinned filter is not valid.' };
    if (everyone && everyone !== 'true' && everyone !== 'false') return { error: 'Mention everyone filter is not valid.' };
    if (host.length > 256) return { error: 'Link hostname is over 256 characters.' };
    if (file.length > 1024) return { error: 'Attachment filename is over 1024 characters.' };
    return { text, author, has, sort, whole, pinned, mention, mentionRole, everyone, nsfw, host, file };
  }

  async function searchContext() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return null;
    }
    const channelRaw = API.channelId(apiState.channelId);
    if (!channelRaw) {
      setNotice('Add a channel ID first.', 'bad');
      return null;
    }
    let guildId = apiChannel && apiChannel.id === channelRaw ? apiChannel.guildId : '';
    if (!guildId) {
      const channel = await API.channelInfo({ channelId: channelRaw, token: apiState.token, origin: apiOrigin() });
      if (!channel.ok) {
        setNotice(channel.error || 'Channel check failed.', 'bad');
        return null;
      }
      apiChannel = channel;
      targetInfo[channel.id] = channel;
      guildId = channel.guildId || '';
      paintApi();
    }
    if (!guildId) {
      setNotice('Search works in a server channel.', 'bad');
      return null;
    }
    return { channelId: channelRaw, guildId, token: apiState.token };
  }

  function searchChannelLabel(row) {
    const targetId = searchLast ? searchLast.channelId : '';
    if (row.channelId && row.channelId === targetId) return '#' + (searchLast.targetName || targetId);
    if (row.channelId && searchThreads[row.channelId]) return '#' + searchThreads[row.channelId];
    return row.channelId ? 'channel ' + row.channelId : 'channel';
  }

  function paintSearch() {
    const box = refs.searchList;
    if (!box) return;
    const rows = Array.isArray(searchResults) ? searchResults : [];
    box.hidden = !rows.length;
    box.textContent = '';
    if (!rows.length) return;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row search-row';
      item.dataset.searchId = row.id;
      const main = document.createElement('div');
      main.className = 'pin-main search-main';
      const who = document.createElement('b');
      who.textContent = (row.author ? '@' + row.author : 'message') + ' · ' + searchChannelLabel(row);
      const text = document.createElement('span');
      text.textContent = row.content || '(no text)';
      const meta = document.createElement('small');
      const when = row.timestamp && row.timestamp.length >= 16 ? ' · ' + row.timestamp.slice(0, 16).replace('T', ' ') : '';
      meta.textContent = 'ID ' + row.id + when;
      main.appendChild(who);
      main.appendChild(text);
      main.appendChild(meta);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      if (searchLast && row.channelId === searchLast.channelId) {
        const editButton = document.createElement('button');
        editButton.type = 'button';
        editButton.dataset.act = 'searchEdit';
        editButton.dataset.id = row.id;
        editButton.textContent = 'edit';
        editButton.addEventListener('click', () => recentEdit(row.id));
        actions.appendChild(editButton);
      }
      const copyButton = document.createElement('button');
      copyButton.type = 'button';
      copyButton.dataset.act = 'copySearchId';
      copyButton.dataset.id = row.id;
      copyButton.textContent = 'copy';
      copyButton.addEventListener('click', () => copyMessageId(row.id));
      actions.appendChild(copyButton);
      item.appendChild(main);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  async function copyMessageId(id) {
    if (!id) return;
    try {
      await navigator.clipboard.writeText(id);
      setNotice('Message ID copied.');
    } catch (_) {
      try {
        const area = document.createElement('textarea');
        area.value = id;
        area.className = 'sr-only';
        shell.appendChild(area);
        area.select();
        document.execCommand('copy');
        area.remove();
        setNotice('Message ID copied.');
      } catch (_) {
        setNotice('Copy failed. The ID stays in the panel.', 'bad');
      }
    }
  }

  async function searchMessages() {
    const form = searchForm();
    if (form.error) {
      setNotice(form.error, 'bad');
      return;
    }
    const ctx = await searchContext();
    if (!ctx) return;
    const button = shell.querySelector('[data-act="searchMessages"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Searching...';
    }
    try {
      const result = await API.searchGuildMessages({
        guildId: ctx.guildId,
        token: ctx.token,
        content: form.text,
        channelId: form.whole ? '' : ctx.channelId,
        authorId: form.author,
        has: form.has,
        pinned: form.pinned,
        mention: form.mention,
        mentionRole: form.mentionRole,
        mentionEveryone: form.everyone,
        includeNsfw: form.nsfw,
        linkHostname: form.host,
        attachmentFilename: form.file,
        sort: form.sort,
        offset: 0,
        limit: 25,
        origin: apiOrigin(),
      });
      if (!result.ok) {
        if (refs.searchNote) refs.searchNote.textContent = result.error || 'Search failed.';
        setNotice(result.error || 'Search failed.', 'bad');
        logEntry('err', 'Search failed: ' + (result.error || 'unknown error'));
        return;
      }
      searchLast = {
        guildId: ctx.guildId,
        channelId: ctx.channelId,
        targetName: apiChannel && apiChannel.name ? apiChannel.name : '',
        content: form.text,
        authorId: form.author,
        has: form.has,
        pinned: form.pinned,
        mention: form.mention,
        mentionRole: form.mentionRole,
        everyone: form.everyone,
        nsfw: form.nsfw,
        host: form.host,
        file: form.file,
        sort: form.sort,
        whole: form.whole,
      };
      searchResults = result.messages;
      searchOffset = 0;
      searchTotal = result.total;
      searchThreads = {};
      for (const thread of result.threads || []) searchThreads[thread.id] = thread.name;
      searchLoaded = true;
      paintSearch();
      if (!searchResults.length) {
        if (refs.searchNote) refs.searchNote.textContent = 'No messages found.';
        setNotice('No messages found.');
        return;
      }
      if (refs.searchNote) {
        refs.searchNote.textContent = searchResults.length + (searchResults.length === 1 ? ' result' : ' results')
          + (searchTotal ? ' · ' + searchTotal + ' total' : '') + '.';
      }
      setNotice('Found ' + searchResults.length + (searchResults.length === 1 ? ' message.' : ' messages.'));
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + ctx.channelId;
      logEntry('ok', label + ' · searched "' + form.text.slice(0, 60) + '" · ' + searchResults.length + (searchResults.length === 1 ? ' result' : ' results'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'search messages';
      }
    }
  }

  async function searchMore() {
    if (!searchLast) {
      setNotice('Search messages first.');
      return;
    }
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    const nextOffset = searchOffset + 25;
    if (nextOffset > 9975) {
      setNotice('Search offset is too high.');
      return;
    }
    const button = shell.querySelector('[data-act="searchMore"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.searchGuildMessages({
        guildId: searchLast.guildId,
        token: apiState.token,
        content: searchLast.content,
        channelId: searchLast.whole ? '' : searchLast.channelId,
        authorId: searchLast.authorId,
        has: searchLast.has,
        pinned: searchLast.pinned,
        mention: searchLast.mention,
        mentionRole: searchLast.mentionRole,
        mentionEveryone: searchLast.everyone,
        includeNsfw: searchLast.nsfw,
        linkHostname: searchLast.host,
        attachmentFilename: searchLast.file,
        sort: searchLast.sort,
        offset: nextOffset,
        limit: 25,
        origin: apiOrigin(),
      });
      if (!result.ok) {
        if (refs.searchNote) refs.searchNote.textContent = result.error || 'Search failed.';
        setNotice(result.error || 'Search failed.', 'bad');
        logEntry('err', 'Search failed: ' + (result.error || 'unknown error'));
        return;
      }
      const known = new Set(searchResults.map((row) => row.id));
      const fresh = result.messages.filter((row) => !known.has(row.id));
      searchResults = searchResults.concat(fresh);
      searchOffset = nextOffset;
      searchTotal = result.total || searchTotal;
      for (const thread of result.threads || []) searchThreads[thread.id] = thread.name;
      paintSearch();
      if (!fresh.length) {
        if (refs.searchNote) {
          refs.searchNote.textContent = searchResults.length + (searchResults.length === 1 ? ' result' : ' results') + ' · no more results.';
        }
        setNotice('No more results.');
        return;
      }
      if (refs.searchNote) {
        refs.searchNote.textContent = searchResults.length + (searchResults.length === 1 ? ' result' : ' results')
          + (searchTotal ? ' · ' + searchTotal + ' total' : '') + '.';
      }
      setNotice('Added ' + fresh.length + (fresh.length === 1 ? ' more message.' : ' more messages.'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'more results';
      }
    }
  }

  // Round 129: server member search. Finds user IDs by username or nickname
  // and offers copy and mention actions. Token mode only.
  function paintMembersHint() {
    if (!refs.membersHint) return;
    const input = field('memberQuery');
    const query = input ? input.value.trim() : '';
    const limitRaw = field('memberListLimit') ? field('memberListLimit').value.trim() : '';
    const limit = limitRaw === '' ? 25 : Number(limitRaw);
    const after = field('memberListAfter') ? field('memberListAfter').value.trim() : '';
    let hint = 'optional · find or list server members';
    let state = 'off';
    if (query.length > 100) {
      hint = 'name is over 100 characters';
      state = 'bad';
    } else if (query) {
      const short = query.length > 28 ? query.slice(0, 28) + '...' : query;
      hint = 'searches "' + short + '" in this server';
      state = 'on';
    } else if (after && !C.messageId(after)) {
      hint = 'after user ID must be 15 to 22 digits';
      state = 'bad';
    } else if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
      hint = 'limit must be 1 to 1000';
      state = 'bad';
    } else if (after) {
      hint = 'lists ' + limit + ' members after ' + after;
      state = 'on';
    } else if (limit !== 25) {
      hint = 'lists ' + limit + ' members';
      state = 'on';
    }
    refs.membersHint.textContent = hint;
    if (refs.membersBox) refs.membersBox.dataset.state = state;
  }

  function paintMembers() {
    const box = refs.memberList;
    if (!box) return;
    const rows = Array.isArray(memberResults) ? memberResults : [];
    box.hidden = !rows.length;
    box.textContent = '';
    if (!rows.length) return;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row member-row';
      item.dataset.memberId = row.id;
      const main = document.createElement('div');
      main.className = 'pin-main member-main';
      const who = document.createElement('b');
      who.textContent = '@' + (row.name || row.username || row.id);
      const meta = document.createElement('span');
      const extra = row.username && row.username !== row.name ? ' · @' + row.username : '';
      meta.textContent = 'ID ' + row.id + extra + (row.bot ? ' · bot' : '');
      if (row.roles) meta.textContent += ' · ' + row.roles + (row.roles === 1 ? ' role' : ' roles');
      if (row.premiumSince && row.premiumSince.length >= 10) meta.textContent += ' · boosting since ' + row.premiumSince.slice(0, 10);
      if (row.pending) meta.textContent += ' · pending';
      const small = document.createElement('small');
      const joinedText = row.joinedAt && row.joinedAt.length >= 10 ? 'joined ' + row.joinedAt.slice(0, 10) : 'server member';
      small.textContent = joinedText + (row.flagNames && row.flagNames.length ? ' · ' + row.flagNames.join(' · ') : '');
      main.appendChild(who);
      main.appendChild(meta);
      main.appendChild(small);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const copyButton = document.createElement('button');
      copyButton.type = 'button';
      copyButton.dataset.act = 'copyMemberId';
      copyButton.dataset.id = row.id;
      copyButton.textContent = 'copy';
      copyButton.addEventListener('click', () => copyUserId(row.id));
      const mentionButton = document.createElement('button');
      mentionButton.type = 'button';
      mentionButton.dataset.act = 'mentionMember';
      mentionButton.dataset.id = row.id;
      mentionButton.textContent = 'mention';
      mentionButton.addEventListener('click', () => insertMention(row));
      actions.appendChild(copyButton);
      actions.appendChild(mentionButton);
      item.appendChild(main);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  async function copyUserId(id) {
    if (!id) return;
    try {
      await navigator.clipboard.writeText(id);
      setNotice('User ID copied.');
    } catch (_) {
      try {
        const area = document.createElement('textarea');
        area.value = id;
        area.className = 'sr-only';
        shell.appendChild(area);
        area.select();
        document.execCommand('copy');
        area.remove();
        setNotice('User ID copied.');
      } catch (_) {
        setNotice('Copy failed. The ID stays in the panel.', 'bad');
      }
    }
  }

  function insertMention(member) {
    const area = field('messages');
    if (!area || !member || !member.id) return;
    const markup = '<@' + member.id + '>';
    const value = area.value;
    const start = area.selectionStart == null ? value.length : area.selectionStart;
    const end = area.selectionEnd == null ? start : area.selectionEnd;
    area.value = value.slice(0, start) + markup + value.slice(end);
    const pos = start + markup.length;
    area.focus();
    area.setSelectionRange(pos, pos);
    area.dispatchEvent(new Event('input', { bubbles: true }));
    setNotice('Mention @' + (member.name || member.id) + ' added.');
  }

  async function searchMembers() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.membersNote) refs.membersNote.textContent = 'Add a token in token mode to search members.';
      setNotice('Add a token in token mode to search members.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.membersNote) refs.membersNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const input = field('memberQuery');
    const query = input ? input.value.trim() : '';
    if (!query) {
      if (refs.membersNote) refs.membersNote.textContent = 'Add a member name to search.';
      setNotice('Add a member name to search.', 'bad');
      return;
    }
    if (query.length > 100) {
      if (refs.membersNote) refs.membersNote.textContent = 'Member name is over 100 characters.';
      setNotice('Member name is over 100 characters.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.membersNote) refs.membersNote.textContent = 'Search works in a server channel.';
      setNotice('Search works in a server channel.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="searchMembers"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Searching...';
    }
    try {
      let guildId = apiChannel && apiChannel.guildId ? apiChannel.guildId : '';
      if (!guildId) {
        const channel = await API.channelInfo({ channelId: apiState.channelId, token: apiState.token, origin: apiOrigin() });
        if (!channel.ok) {
          if (refs.membersNote) refs.membersNote.textContent = channel.error || 'Channel check failed.';
          setNotice(channel.error || 'Channel check failed.', 'bad');
          return;
        }
        guildId = channel.guildId || '';
        if (guildId && !apiChannel) apiChannel = channel;
      }
      if (!guildId) {
        if (refs.membersNote) refs.membersNote.textContent = 'Search works in a server channel.';
        setNotice('Search works in a server channel.', 'bad');
        return;
      }
      const result = await API.searchGuildMembers({ guildId, token: apiState.token, query, limit: 25, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.membersNote) refs.membersNote.textContent = result.error || 'Member search failed.';
        setNotice(result.error || 'Member search failed.', 'bad');
        logEntry('err', 'Member search failed: ' + (result.error || 'unknown error'));
        return;
      }
      memberResults = result.members;
      membersLoaded = true;
      paintMembers();
      if (!memberResults.length) {
        if (refs.membersNote) refs.membersNote.textContent = 'No members found.';
        setNotice('No members found.');
        return;
      }
      if (refs.membersNote) refs.membersNote.textContent = memberResults.length + (memberResults.length === 1 ? ' member loaded.' : ' members loaded.');
      setNotice('Found ' + memberResults.length + (memberResults.length === 1 ? ' member.' : ' members.'));
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · searched members "' + query.slice(0, 60) + '" · ' + memberResults.length + (memberResults.length === 1 ? ' result' : ' results'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'search members';
      }
    }
  }

  // Round 140: list server members with a limit and an optional after ID.
  async function listMembers() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.membersNote) refs.membersNote.textContent = 'Add a token in token mode to list members.';
      setNotice('Add a token in token mode to list members.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.membersNote) refs.membersNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.membersNote) refs.membersNote.textContent = 'Members work in a server channel.';
      setNotice('Members work in a server channel.', 'bad');
      return;
    }
    const limitRaw = field('memberListLimit') ? field('memberListLimit').value.trim() : '';
    const limit = limitRaw === '' ? 25 : Number(limitRaw);
    if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
      if (refs.membersNote) refs.membersNote.textContent = 'Member limit must be 1 to 1000.';
      setNotice('Member limit must be 1 to 1000.', 'bad');
      return;
    }
    const after = field('memberListAfter') ? field('memberListAfter').value.trim() : '';
    if (after && !C.messageId(after)) {
      if (refs.membersNote) refs.membersNote.textContent = 'After user ID must be 15 to 22 digits.';
      setNotice('After user ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="listMembers"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      let guildId = apiChannel && apiChannel.guildId ? apiChannel.guildId : '';
      if (!guildId) {
        const channel = await API.channelInfo({ channelId: apiState.channelId, token: apiState.token, origin: apiOrigin() });
        if (!channel.ok) {
          if (refs.membersNote) refs.membersNote.textContent = channel.error || 'Channel check failed.';
          setNotice(channel.error || 'Channel check failed.', 'bad');
          return;
        }
        guildId = channel.guildId || '';
        if (guildId && !apiChannel) apiChannel = channel;
      }
      if (!guildId) {
        if (refs.membersNote) refs.membersNote.textContent = 'Members work in a server channel.';
        setNotice('Members work in a server channel.', 'bad');
        return;
      }
      const result = await API.listGuildMembers({ guildId, token: apiState.token, limit, after, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.membersNote) refs.membersNote.textContent = result.error || 'List members failed.';
        setNotice(result.error || 'List members failed.', 'bad');
        logEntry('err', 'List members failed: ' + (result.error || 'unknown error'));
        return;
      }
      memberResults = result.members;
      membersLoaded = true;
      paintMembers();
      if (!memberResults.length) {
        if (refs.membersNote) refs.membersNote.textContent = 'No members found.';
        setNotice('No members found.');
        return;
      }
      if (refs.membersNote) refs.membersNote.textContent = memberResults.length + (memberResults.length === 1 ? ' member loaded.' : ' members loaded.');
      setNotice('Loaded ' + memberResults.length + (memberResults.length === 1 ? ' member.' : ' members.'));
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · listed ' + memberResults.length + (memberResults.length === 1 ? ' member' : ' members') + (after ? ' after ' + after : ''));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'list members';
      }
    }
  }

  // Round 130: server roles. Lists role IDs and offers copy and mention.
  function paintRoles() {
    const box = refs.roleList;
    const rows = Array.isArray(roleList) ? roleList : [];
    if (refs.rolesHint) {
      refs.rolesHint.textContent = rows.length
        ? rows.length + (rows.length === 1 ? ' role' : ' roles') + ' · copy or mention'
        : 'optional · list, edit, move, colors and icons';
    }
    if (!box) return;
    box.hidden = !rows.length;
    box.textContent = '';
    if (!rows.length) return;
    const movable = rows.filter((item) => !item.everyone).slice().sort((a, b) => (a.position - b.position) || String(a.id).localeCompare(String(b.id)));
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row role-row';
      item.dataset.roleId = row.id;
      const main = document.createElement('div');
      main.className = 'pin-main role-main';
      const name = document.createElement('b');
      name.textContent = '@' + (row.name || row.id);
      const meta = document.createElement('span');
      const iconText = row.icon ? ' · icon' : (row.unicodeEmoji ? ' · ' + row.unicodeEmoji : '');
      meta.textContent = 'ID ' + row.id + roleColorMeta(row) + iconText + (row.managed ? ' · managed' : '') + (row.everyone ? ' · everyone' : '');
      const small = document.createElement('small');
      const count = roleCounts && typeof roleCounts[row.id] === 'number' ? roleCounts[row.id] : null;
      const countText = count === null ? '' : ' · ' + count + (count === 1 ? ' member' : ' members');
      small.textContent = 'position ' + (row.position || 0) + (row.hoist ? ' · hoist' : '') + (row.mentionable ? ' · mentionable' : '') + countText;
      main.appendChild(name);
      main.appendChild(meta);
      main.appendChild(small);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const copyButton = document.createElement('button');
      copyButton.type = 'button';
      copyButton.dataset.act = 'copyRoleId';
      copyButton.dataset.id = row.id;
      copyButton.textContent = 'copy';
      copyButton.addEventListener('click', () => copyRoleId(row.id));
      const mentionButton = document.createElement('button');
      mentionButton.type = 'button';
      mentionButton.dataset.act = 'mentionRole';
      mentionButton.dataset.id = row.id;
      mentionButton.textContent = 'mention';
      mentionButton.addEventListener('click', () => insertRoleMention(row));
      actions.appendChild(copyButton);
      actions.appendChild(mentionButton);
      if (!row.everyone) {
        const moveIndex = movable.findIndex((item) => item.id === row.id);
        if (moveIndex !== -1 && moveIndex < movable.length - 1) {
          const upButton = document.createElement('button');
          upButton.type = 'button';
          upButton.dataset.act = 'moveRoleUp';
          upButton.dataset.id = row.id;
          upButton.textContent = 'up';
          upButton.addEventListener('click', () => moveRole(row, 1, upButton));
          actions.appendChild(upButton);
        }
        if (moveIndex > 0) {
          const downButton = document.createElement('button');
          downButton.type = 'button';
          downButton.dataset.act = 'moveRoleDown';
          downButton.dataset.id = row.id;
          downButton.textContent = 'down';
          downButton.addEventListener('click', () => moveRole(row, -1, downButton));
          actions.appendChild(downButton);
        }
      }
      if (!row.everyone) {
        const editButton = document.createElement('button');
        editButton.type = 'button';
        editButton.dataset.act = 'editRole';
        editButton.dataset.id = row.id;
        editButton.textContent = 'edit';
        editButton.addEventListener('click', () => loadRoleEdit(row.id));
        actions.appendChild(editButton);
      }
      if (!row.everyone && !row.managed) {
        const deleteButton = document.createElement('button');
        deleteButton.type = 'button';
        deleteButton.dataset.act = 'deleteRole';
        deleteButton.dataset.id = row.id;
        deleteButton.textContent = 'delete';
        deleteButton.addEventListener('click', () => deleteRoleRow(row, deleteButton));
        actions.appendChild(deleteButton);
      }
      item.appendChild(main);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  async function copyRoleId(id) {
    if (!id) return;
    try {
      await navigator.clipboard.writeText(id);
      setNotice('Role ID copied.');
    } catch (_) {
      try {
        const area = document.createElement('textarea');
        area.value = id;
        area.className = 'sr-only';
        shell.appendChild(area);
        area.select();
        document.execCommand('copy');
        area.remove();
        setNotice('Role ID copied.');
      } catch (_) {
        setNotice('Copy failed. The ID stays in the panel.', 'bad');
      }
    }
  }

  function insertRoleMention(role) {
    const area = field('messages');
    if (!area || !role || !role.id) return;
    const markup = '<@&' + role.id + '>';
    const value = area.value;
    const start = area.selectionStart == null ? value.length : area.selectionStart;
    const end = area.selectionEnd == null ? start : area.selectionEnd;
    area.value = value.slice(0, start) + markup + value.slice(end);
    const pos = start + markup.length;
    area.focus();
    area.setSelectionRange(pos, pos);
    area.dispatchEvent(new Event('input', { bubbles: true }));
    setNotice('Role @' + (role.name || role.id) + ' added.');
  }

  async function loadRoles() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.rolesNote) refs.rolesNote.textContent = 'Add a token in token mode to load roles.';
      setNotice('Add a token in token mode to load roles.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.rolesNote) refs.rolesNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.rolesNote) refs.rolesNote.textContent = 'Roles work in a server channel.';
      setNotice('Roles work in a server channel.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadRoles"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      let guildId = apiChannel && apiChannel.guildId ? apiChannel.guildId : '';
      if (!guildId) {
        const channel = await API.channelInfo({ channelId: apiState.channelId, token: apiState.token, origin: apiOrigin() });
        if (!channel.ok) {
          if (refs.rolesNote) refs.rolesNote.textContent = channel.error || 'Channel check failed.';
          setNotice(channel.error || 'Channel check failed.', 'bad');
          return;
        }
        guildId = channel.guildId || '';
        if (guildId && !apiChannel) apiChannel = channel;
      }
      if (!guildId) {
        if (refs.rolesNote) refs.rolesNote.textContent = 'Roles work in a server channel.';
        setNotice('Roles work in a server channel.', 'bad');
        return;
      }
      const result = await API.guildRoles({ guildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.rolesNote) refs.rolesNote.textContent = result.error || 'Load roles failed.';
        setNotice(result.error || 'Load roles failed.', 'bad');
        logEntry('err', 'Load roles failed: ' + (result.error || 'unknown error'));
        return;
      }
      roleList = result.roles;
      rolesLoaded = true;
      paintRoles();
      if (!roleList.length) {
        if (refs.rolesNote) refs.rolesNote.textContent = 'No roles found.';
        setNotice('No roles found.');
        return;
      }
      if (refs.rolesNote) refs.rolesNote.textContent = roleList.length + (roleList.length === 1 ? ' role loaded.' : ' roles loaded.');
      setNotice('Loaded ' + roleList.length + (roleList.length === 1 ? ' role.' : ' roles.'));
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · loaded ' + roleList.length + (roleList.length === 1 ? ' role' : ' roles'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load roles';
      }
    }
  }

  async function loadRoleCounts() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.rolesNote) refs.rolesNote.textContent = 'Add a token in token mode to load role counts.';
      setNotice('Add a token in token mode to load role counts.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.rolesNote) refs.rolesNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.rolesNote) refs.rolesNote.textContent = 'Roles work in a server channel.';
      setNotice('Roles work in a server channel.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadRoleCounts"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      let guildId = apiChannel && apiChannel.guildId ? apiChannel.guildId : '';
      if (!guildId) {
        const channel = await API.channelInfo({ channelId: apiState.channelId, token: apiState.token, origin: apiOrigin() });
        if (!channel.ok) {
          if (refs.rolesNote) refs.rolesNote.textContent = channel.error || 'Channel check failed.';
          setNotice(channel.error || 'Channel check failed.', 'bad');
          return;
        }
        guildId = channel.guildId || '';
        if (guildId && !apiChannel) apiChannel = channel;
      }
      if (!guildId) {
        if (refs.rolesNote) refs.rolesNote.textContent = 'Roles work in a server channel.';
        setNotice('Roles work in a server channel.', 'bad');
        return;
      }
      const result = await API.guildRoleMemberCounts({ guildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.rolesNote) refs.rolesNote.textContent = result.error || 'Load role counts failed.';
        setNotice(result.error || 'Load role counts failed.', 'bad');
        logEntry('err', 'Load role counts failed: ' + (result.error || 'unknown error'));
        return;
      }
      roleCounts = result.counts;
      paintRoles();
      if (!result.count) {
        if (refs.rolesNote) refs.rolesNote.textContent = 'No role counts found.';
        setNotice('No role counts found.');
        return;
      }
      if (refs.rolesNote) refs.rolesNote.textContent = result.count + (result.count === 1 ? ' role count loaded.' : ' role counts loaded.');
      setNotice('Loaded role counts.');
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · loaded role counts');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load counts';
      }
    }
  }

  // Round 132: read the server ID from the checked channel or one channel
  // call. New tools share this so they do not repeat the same lookup.
  async function resolveGuildId(serverMessage) {
    let guildId = apiChannel && apiChannel.guildId ? apiChannel.guildId : '';
    if (guildId) return { ok: true, guildId };
    const channel = await API.channelInfo({ channelId: apiState.channelId, token: apiState.token, origin: apiOrigin() });
    if (!channel.ok) return { ok: false, error: channel.error || 'Channel check failed.' };
    guildId = channel.guildId || '';
    if (guildId && !apiChannel) apiChannel = channel;
    if (!guildId) return { ok: false, error: serverMessage || 'This works in a server channel.' };
    return { ok: true, guildId };
  }

  // Round 132: role management. Create a role, delete a role after a second
  // press, and add or remove one role on a member.
  function disarmRoleDelete(button) {
    roleDeleteArmed = '';
    if (roleDeleteTimer) {
      clearTimeout(roleDeleteTimer);
      roleDeleteTimer = null;
    }
    const target = button || shell.querySelector('[data-act="deleteRole"][data-armed="1"]');
    if (target) {
      target.disabled = false;
      target.textContent = 'delete';
      delete target.dataset.armed;
    }
  }

  async function createRole() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.rolesNote) refs.rolesNote.textContent = 'Add a token in token mode to create a role.';
      setNotice('Add a token in token mode to create a role.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.rolesNote) refs.rolesNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.rolesNote) refs.rolesNote.textContent = 'Roles work in a server channel.';
      setNotice('Roles work in a server channel.', 'bad');
      return;
    }
    const name = field('roleNewName') ? field('roleNewName').value.trim() : '';
    if (!name) {
      if (refs.rolesNote) refs.rolesNote.textContent = 'Add a role name.';
      setNotice('Add a role name.', 'bad');
      return;
    }
    if (name.length > 100) {
      if (refs.rolesNote) refs.rolesNote.textContent = 'Role name must be 1 to 100 characters.';
      setNotice('Role name must be 1 to 100 characters.', 'bad');
      return;
    }
    const colorRaw = field('roleNewColor') ? field('roleNewColor').value.trim() : '';
    const color = API.parseRoleColors(colorRaw);
    if (!color.ok) {
      if (refs.rolesNote) refs.rolesNote.textContent = color.error;
      setNotice(color.error, 'bad');
      return;
    }
    const emojiRaw = field('roleNewEmoji') ? field('roleNewEmoji').value.trim() : '';
    if (emojiRaw.length > 64) {
      if (refs.rolesNote) refs.rolesNote.textContent = 'Role emoji must be 64 characters or less.';
      setNotice('Role emoji must be 64 characters or less.', 'bad');
      return;
    }
    if (roleNewIconData && emojiRaw) {
      if (refs.rolesNote) refs.rolesNote.textContent = 'Pick a role icon or an emoji, not both.';
      setNotice('Pick a role icon or an emoji, not both.', 'bad');
      return;
    }
    const hoist = field('roleNewHoist') ? field('roleNewHoist').checked : false;
    const mentionable = field('roleNewMentionable') ? field('roleNewMentionable').checked : false;
    const button = shell.querySelector('[data-act="createRole"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Creating...';
    }
    try {
      const guild = await resolveGuildId('Roles work in a server channel.');
      if (!guild.ok) {
        if (refs.rolesNote) refs.rolesNote.textContent = guild.error;
        setNotice(guild.error, 'bad');
        return;
      }
      const roleOptions = {
        guildId: guild.guildId,
        name,
        hoist,
        mentionable,
        token: apiState.token,
        origin: apiOrigin(),
      };
      if (colorRaw.includes(',')) roleOptions.colors = colorRaw;
      else roleOptions.color = colorRaw;
      if (roleNewIconData) roleOptions.icon = roleNewIconData.dataUri;
      if (emojiRaw) roleOptions.unicodeEmoji = emojiRaw;
      const result = await API.createGuildRole(roleOptions);
      if (!result.ok) {
        if (refs.rolesNote) refs.rolesNote.textContent = result.error || 'Create role failed.';
        setNotice(result.error || 'Create role failed.', 'bad');
        logEntry('err', 'Create role failed: ' + (result.error || 'unknown error'));
        return;
      }
      roleList = roleList.concat([result.role]);
      rolesLoaded = true;
      paintRoles();
      if (field('roleNewName')) field('roleNewName').value = '';
      if (field('roleNewColor')) field('roleNewColor').value = '';
      if (field('roleNewEmoji')) field('roleNewEmoji').value = '';
      if (field('roleNewIcon')) field('roleNewIcon').value = '';
      roleNewIconData = null;
      paintRoleIconNotes();
      if (field('roleNewHoist')) field('roleNewHoist').checked = false;
      if (field('roleNewMentionable')) field('roleNewMentionable').checked = false;
      if (refs.rolesNote) refs.rolesNote.textContent = 'Created role @' + result.role.name + '.';
      setNotice('Created role @' + result.role.name + '.');
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · created role @' + result.role.name + ' (' + result.role.id + ')');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'create role';
      }
    }
  }

  async function deleteRoleRow(row, button) {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    if (!row || !row.id || !button || button.disabled) return;
    if (row.everyone || row.managed) {
      setNotice('This role cannot be deleted.', 'bad');
      return;
    }
    if (roleDeleteArmed === row.id) {
      disarmRoleDelete(button);
      button.disabled = true;
      button.textContent = 'Deleting...';
      try {
        const guild = await resolveGuildId('Roles work in a server channel.');
        if (!guild.ok) {
          if (refs.rolesNote) refs.rolesNote.textContent = guild.error;
          setNotice(guild.error, 'bad');
          return;
        }
        const result = await API.deleteGuildRole({ guildId: guild.guildId, roleId: row.id, token: apiState.token, origin: apiOrigin() });
        if (!result.ok) {
          if (refs.rolesNote) refs.rolesNote.textContent = result.error || 'Delete role failed.';
          setNotice(result.error || 'Delete role failed.', 'bad');
          logEntry('err', 'Delete role failed: ' + (result.error || 'unknown error'));
          return;
        }
        roleList = roleList.filter((item) => item.id !== row.id);
        if (roleCounts && typeof roleCounts === 'object') delete roleCounts[row.id];
        paintRoles();
        if (refs.rolesNote) refs.rolesNote.textContent = 'Deleted role @' + (row.name || row.id) + '.';
        setNotice('Deleted role @' + (row.name || row.id) + '.');
        const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
        logEntry('ok', label + ' · deleted role @' + (row.name || row.id) + ' (' + row.id + ')');
      } finally {
        button.disabled = false;
        button.textContent = 'delete';
      }
      return;
    }
    roleDeleteArmed = row.id;
    button.dataset.armed = '1';
    button.textContent = 'sure?';
    setNotice('Press delete again to remove role @' + (row.name || row.id) + '.');
    if (roleDeleteTimer) clearTimeout(roleDeleteTimer);
    roleDeleteTimer = setTimeout(() => {
      if (roleDeleteArmed === row.id) disarmRoleDelete(button);
    }, 4000);
  }

  async function changeMemberRole(add) {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.rolesNote) refs.rolesNote.textContent = 'Add a token in token mode to change member roles.';
      setNotice('Add a token in token mode to change member roles.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.rolesNote) refs.rolesNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.rolesNote) refs.rolesNote.textContent = 'Roles work in a server channel.';
      setNotice('Roles work in a server channel.', 'bad');
      return;
    }
    const userId = field('roleMemberUser') ? field('roleMemberUser').value.trim() : '';
    if (!userId) {
      if (refs.rolesNote) refs.rolesNote.textContent = 'Add a user ID.';
      setNotice('Add a user ID.', 'bad');
      return;
    }
    if (!C.messageId(userId)) {
      if (refs.rolesNote) refs.rolesNote.textContent = 'User ID must be 15 to 22 digits.';
      setNotice('User ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const roleId = field('roleMemberRole') ? field('roleMemberRole').value.trim() : '';
    if (!roleId) {
      if (refs.rolesNote) refs.rolesNote.textContent = 'Add a role ID.';
      setNotice('Add a role ID.', 'bad');
      return;
    }
    if (!C.messageId(roleId)) {
      if (refs.rolesNote) refs.rolesNote.textContent = 'Role ID must be 15 to 22 digits.';
      setNotice('Role ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="' + (add ? 'addMemberRole' : 'removeMemberRole') + '"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = add ? 'Adding...' : 'Removing...';
    }
    try {
      const guild = await resolveGuildId('Roles work in a server channel.');
      if (!guild.ok) {
        if (refs.rolesNote) refs.rolesNote.textContent = guild.error;
        setNotice(guild.error, 'bad');
        return;
      }
      const call = add ? API.addMemberRole : API.removeMemberRole;
      const result = await call({ guildId: guild.guildId, userId, roleId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.rolesNote) refs.rolesNote.textContent = result.error || 'Role change failed.';
        setNotice(result.error || 'Role change failed.', 'bad');
        logEntry('err', 'Role change failed: ' + (result.error || 'unknown error'));
        return;
      }
      const verb = add ? 'Added' : 'Removed';
      const prep = add ? 'to' : 'from';
      if (refs.rolesNote) refs.rolesNote.textContent = verb + ' role ' + roleId + ' ' + prep + ' user ' + userId + '.';
      setNotice(verb + ' role ' + prep + ' user ' + userId + '.');
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · ' + (add ? 'added' : 'removed') + ' role ' + roleId + ' ' + prep + ' user ' + userId);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = add ? 'add role' : 'remove role';
      }
    }
  }

  async function addMemberRole() {
    return changeMemberRole(true);
  }

  async function removeMemberRole() {
    return changeMemberRole(false);
  }

  // Round 131: edit the target channel. load channel reads the current name,
  // topic, slowmode and age-restricted flag; save channel sends only changes.
  function paintChannelEditHint() {
    if (!refs.channelEditHint) return;
    const nameInput = field('channelEditName');
    const name = nameInput ? nameInput.value.trim() : '';
    const topicInput = field('channelEditTopic');
    const topic = topicInput ? topicInput.value.trim() : '';
    const slowRaw = field('channelEditSlow') ? field('channelEditSlow').value.trim() : '';
    const slow = slowRaw === '' ? 0 : Number(slowRaw);
    const nsfw = field('channelEditNsfw') ? field('channelEditNsfw').checked : false;
    let hint = 'optional · rename, topic, slowmode or nsfw';
    if (channelEditLoaded) {
      const changes = [];
      if (name && name !== channelEditLoaded.name) {
        const short = name.length > 24 ? name.slice(0, 24) + '...' : name;
        changes.push('renames to "' + short + '"');
      }
      if (topic !== channelEditLoaded.topic) changes.push(topic ? 'changes the topic' : 'clears the topic');
      if (Number.isInteger(slow) && slow >= 0 && slow <= 21600 && slow !== channelEditLoaded.slowmode) changes.push('slowmode ' + slow + ' s');
      if (nsfw !== channelEditLoaded.nsfw) changes.push(nsfw ? 'marks NSFW' : 'removes NSFW');
      const bitrateRaw = field('channelEditBitrate') ? field('channelEditBitrate').value.trim() : '';
      if (bitrateRaw !== '' && Number(bitrateRaw) !== channelEditLoaded.bitrate) changes.push('bitrate ' + bitrateRaw);
      const limitRaw = field('channelEditUserLimit') ? field('channelEditUserLimit').value.trim() : '';
      if (limitRaw !== '' && Number(limitRaw) !== channelEditLoaded.userLimit) changes.push('user limit ' + limitRaw);
      const region = field('channelEditRegion') ? field('channelEditRegion').value.trim() : '';
      if (region !== channelEditLoaded.rtcRegion) changes.push(region ? 'region ' + region : 'auto region');
      const archiveRaw = field('channelEditArchive') ? field('channelEditArchive').value : '';
      if (archiveRaw !== '' && Number(archiveRaw) !== channelEditLoaded.defaultAutoArchiveDuration) {
        changes.push('archive ' + (archiveRaw === '60' ? '1 hour' : archiveRaw === '1440' ? '1 day' : archiveRaw === '4320' ? '3 days' : '7 days'));
      }
      const threadSlowRaw = field('channelEditThreadSlow') ? field('channelEditThreadSlow').value.trim() : '';
      if (threadSlowRaw !== '' && Number(threadSlowRaw) !== channelEditLoaded.defaultThreadRateLimitPerUser) {
        changes.push('thread slowmode ' + threadSlowRaw + ' s');
      }
      const sortRaw = field('channelEditSort') ? field('channelEditSort').value : '';
      if (sortRaw !== '' && Number(sortRaw) !== channelEditLoaded.defaultSortOrder) {
        changes.push('sort ' + (sortRaw === '0' ? 'latest activity' : 'creation date'));
      }
      const layoutRaw = field('channelEditLayout') ? field('channelEditLayout').value : '';
      if (layoutRaw !== '' && Number(layoutRaw) !== channelEditLoaded.defaultForumLayout) {
        changes.push('layout ' + (layoutRaw === '0' ? 'not set' : layoutRaw === '1' ? 'list' : 'gallery'));
      }
      const reaction = field('channelEditReaction') ? field('channelEditReaction').value.trim() : '';
      if (reaction !== channelEditReactionText(channelEditLoaded)) {
        changes.push(reaction ? 'default reaction ' + reaction : 'clears default reaction');
      }
      const tagsText = field('channelEditTags') ? field('channelEditTags').value.trim() : '';
      if (tagsText !== channelEditTagsText(channelEditLoaded)) {
        const count = tagsText ? tagsText.split(/\r?\n/).filter((line) => line.trim()).length : 0;
        changes.push(count ? 'forum tags ' + count : 'clears forum tags');
      }
      hint = changes.length ? changes.join(' · ') : 'no changes yet';
    }
    refs.channelEditHint.textContent = hint;
  }

  async function loadChannelEdit() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.channelEditNote) refs.channelEditNote.textContent = 'Add a token in token mode to load the channel.';
      setNotice('Add a token in token mode to load the channel.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.channelEditNote) refs.channelEditNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.channelEditNote) refs.channelEditNote.textContent = 'Channel edit works in a server channel.';
      setNotice('Channel edit works in a server channel.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadChannelEdit"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getChannel({ channelId: apiState.channelId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.channelEditNote) refs.channelEditNote.textContent = result.error || 'Channel load failed.';
        setNotice(result.error || 'Channel load failed.', 'bad');
        return;
      }
      if (result.direct) {
        if (refs.channelEditNote) refs.channelEditNote.textContent = 'Channel edit works in a server channel.';
        setNotice('Channel edit works in a server channel.', 'bad');
        return;
      }
      channelEditLoaded = {
        id: result.id,
        name: result.name || '',
        topic: result.topic || '',
        nsfw: Boolean(result.nsfw),
        slowmode: result.slowmode || 0,
        bitrate: result.bitrate || 0,
        userLimit: result.userLimit || 0,
        rtcRegion: result.rtcRegion || '',
        defaultAutoArchiveDuration: result.defaultAutoArchiveDuration || 0,
        defaultThreadRateLimitPerUser: result.defaultThreadRateLimitPerUser || 0,
        defaultSortOrder: result.defaultSortOrder === undefined ? null : result.defaultSortOrder,
        defaultForumLayout: result.defaultForumLayout || 0,
        defaultReactionEmoji: result.defaultReactionEmoji || null,
        availableTags: Array.isArray(result.availableTags) ? result.availableTags : [],
      };
      paintChannelEditFields();
      if (refs.channelEditNote) refs.channelEditNote.textContent = 'Editing #' + (channelEditLoaded.name || channelEditLoaded.id) + '.';
      paintChannelEditHint();
      setNotice('Channel loaded.');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load channel';
      }
    }
  }

  async function saveChannelEdit() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    const targetId = API.channelId(apiState.channelId);
    if (!targetId) {
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (!channelEditLoaded) {
      if (refs.channelEditNote) refs.channelEditNote.textContent = 'Load the channel first.';
      setNotice('Load the channel first.', 'bad');
      return;
    }
    if (channelEditLoaded.id !== targetId) {
      if (refs.channelEditNote) refs.channelEditNote.textContent = 'Load the channel again. The channel changed.';
      setNotice('Load the channel again. The channel changed.', 'bad');
      return;
    }
    const name = field('channelEditName') ? field('channelEditName').value.trim() : '';
    if (!name) {
      setNotice('Add a channel name.', 'bad');
      return;
    }
    if (name.length > 100) {
      setNotice('Channel name must be 1 to 100 characters.', 'bad');
      return;
    }
    const topic = field('channelEditTopic') ? field('channelEditTopic').value.trim() : '';
    if (topic.length > 1024) {
      setNotice('Topic must be 0 to 1024 characters.', 'bad');
      return;
    }
    const slowRaw = field('channelEditSlow') ? field('channelEditSlow').value.trim() : '';
    const slow = slowRaw === '' ? 0 : Number(slowRaw);
    if (!Number.isInteger(slow) || slow < 0 || slow > 21600) {
      setNotice('Slowmode must be 0 to 21600 seconds.', 'bad');
      return;
    }
    const nsfw = field('channelEditNsfw') ? field('channelEditNsfw').checked : false;
    const patch = {};
    if (name !== channelEditLoaded.name) patch.name = name;
    if (topic !== channelEditLoaded.topic) patch.topic = topic;
    if (slow !== channelEditLoaded.slowmode) patch.slowmode = slow;
    if (nsfw !== channelEditLoaded.nsfw) patch.nsfw = nsfw;
    const bitrateRaw = field('channelEditBitrate') ? field('channelEditBitrate').value.trim() : '';
    if (bitrateRaw !== '') {
      const bitrate = Number(bitrateRaw);
      if (!Number.isInteger(bitrate) || bitrate < 8000 || bitrate > 384000) {
        setNotice('Bitrate must be 8000 to 384000.', 'bad');
        return;
      }
      if (bitrate !== channelEditLoaded.bitrate) patch.bitrate = bitrate;
    }
    const limitRaw = field('channelEditUserLimit') ? field('channelEditUserLimit').value.trim() : '';
    if (limitRaw !== '') {
      const limit = Number(limitRaw);
      if (!Number.isInteger(limit) || limit < 0 || limit > 10000) {
        setNotice('User limit must be 0 to 10000.', 'bad');
        return;
      }
      if (limit !== channelEditLoaded.userLimit) patch.userLimit = limit;
    }
    const region = field('channelEditRegion') ? field('channelEditRegion').value.trim() : '';
    if (region.length > 64) {
      setNotice('Voice region must be 64 characters or less.', 'bad');
      return;
    }
    if (region !== channelEditLoaded.rtcRegion) patch.rtcRegion = region;
    const archiveRaw = field('channelEditArchive') ? field('channelEditArchive').value : '';
    if (archiveRaw !== '') {
      const archive = Number(archiveRaw);
      if (![60, 1440, 4320, 10080].includes(archive)) {
        setNotice('Auto archive must be 60, 1440, 4320 or 10080 minutes.', 'bad');
        return;
      }
      if (archive !== channelEditLoaded.defaultAutoArchiveDuration) patch.defaultAutoArchiveDuration = archive;
    }
    const threadSlowRaw = field('channelEditThreadSlow') ? field('channelEditThreadSlow').value.trim() : '';
    if (threadSlowRaw !== '') {
      const threadSlow = Number(threadSlowRaw);
      if (!Number.isInteger(threadSlow) || threadSlow < 0 || threadSlow > 21600) {
        setNotice('Thread slowmode must be 0 to 21600 seconds.', 'bad');
        return;
      }
      if (threadSlow !== channelEditLoaded.defaultThreadRateLimitPerUser) patch.defaultThreadRateLimitPerUser = threadSlow;
    }
    const sortRaw = field('channelEditSort') ? field('channelEditSort').value : '';
    if (sortRaw !== '') {
      const sort = Number(sortRaw);
      if (sort !== 0 && sort !== 1) {
        setNotice('Forum sort must be 0 or 1.', 'bad');
        return;
      }
      if (sort !== channelEditLoaded.defaultSortOrder) patch.defaultSortOrder = sort;
    }
    const layoutRaw = field('channelEditLayout') ? field('channelEditLayout').value : '';
    if (layoutRaw !== '') {
      const layout = Number(layoutRaw);
      if (layout !== 0 && layout !== 1 && layout !== 2) {
        setNotice('Forum layout must be 0, 1 or 2.', 'bad');
        return;
      }
      if (layout !== channelEditLoaded.defaultForumLayout) patch.defaultForumLayout = layout;
    }
    const reaction = field('channelEditReaction') ? field('channelEditReaction').value.trim() : '';
    if (reaction !== channelEditReactionText(channelEditLoaded)) {
      const parsed = API.reactionEmoji(reaction);
      if (!parsed.ok) {
        setNotice(parsed.error, 'bad');
        return;
      }
      patch.defaultReactionEmoji = reaction;
    }
    const tagsText = field('channelEditTags') ? field('channelEditTags').value.trim() : '';
    if (tagsText !== channelEditTagsText(channelEditLoaded)) {
      const tagList = channelEditTagList(tagsText, channelEditLoaded);
      const parsed = API.forumTags(tagList);
      if (!parsed.ok) {
        setNotice(parsed.error, 'bad');
        return;
      }
      patch.availableTags = tagList;
    }
    const reason = field('channelEditReason') ? field('channelEditReason').value.trim() : '';
    if (reason.length > 512) {
      setNotice('Reason must be 512 characters or less.', 'bad');
      return;
    }
    if (reason) patch.reason = reason;
    if (!Object.keys(patch).length) {
      setNotice('Nothing changed.');
      return;
    }
    const button = shell.querySelector('[data-act="saveChannelEdit"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }
    try {
      const result = await API.editChannel({ channelId: targetId, token: apiState.token, ...patch, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.channelEditNote) refs.channelEditNote.textContent = result.error || 'Channel save failed.';
        setNotice(result.error || 'Channel save failed.', 'bad');
        logEntry('err', 'Channel save failed: ' + (result.error || 'unknown error'));
        return;
      }
      const nextName = result.name || patch.name || channelEditLoaded.name;
      channelEditLoaded = {
        id: result.id || targetId,
        name: nextName,
        topic: patch.topic !== undefined ? result.topic : channelEditLoaded.topic,
        nsfw: patch.nsfw !== undefined ? Boolean(result.nsfw) : channelEditLoaded.nsfw,
        slowmode: patch.slowmode !== undefined ? result.slowmode : channelEditLoaded.slowmode,
        bitrate: patch.bitrate !== undefined ? result.bitrate : channelEditLoaded.bitrate,
        userLimit: patch.userLimit !== undefined ? result.userLimit : channelEditLoaded.userLimit,
        rtcRegion: patch.rtcRegion !== undefined ? result.rtcRegion : channelEditLoaded.rtcRegion,
        defaultAutoArchiveDuration: patch.defaultAutoArchiveDuration !== undefined ? result.defaultAutoArchiveDuration : channelEditLoaded.defaultAutoArchiveDuration,
        defaultThreadRateLimitPerUser: patch.defaultThreadRateLimitPerUser !== undefined ? result.defaultThreadRateLimitPerUser : channelEditLoaded.defaultThreadRateLimitPerUser,
        defaultSortOrder: patch.defaultSortOrder !== undefined ? result.defaultSortOrder : channelEditLoaded.defaultSortOrder,
        defaultForumLayout: patch.defaultForumLayout !== undefined ? result.defaultForumLayout : channelEditLoaded.defaultForumLayout,
        defaultReactionEmoji: patch.defaultReactionEmoji !== undefined ? result.defaultReactionEmoji : channelEditLoaded.defaultReactionEmoji,
        availableTags: patch.availableTags !== undefined ? result.availableTags : channelEditLoaded.availableTags,
      };
      paintChannelEditFields();
      if (apiChannel && apiChannel.id === targetId) {
        apiChannel.name = nextName;
        apiChannel.topic = channelEditLoaded.topic.slice(0, 200);
        apiChannel.nsfw = channelEditLoaded.nsfw;
        apiChannel.slowmode = channelEditLoaded.slowmode;
      }
      paintChannelEditHint();
      if (refs.channelEditNote) refs.channelEditNote.textContent = 'Saved #' + nextName + '.';
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + targetId;
      logEntry('ok', label + ' · updated channel #' + nextName + ' (' + targetId + ')');
      setNotice('Channel updated.');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'save channel';
      }
    }
  }

  // Round 131: check member or role permissions with the new permission
  // endpoints. Shows readable names and the raw bitfield.
  function paintPermissionsHint() {
    if (!refs.permsHint) return;
    const target = field('permsTarget') ? field('permsTarget').value : 'member';
    const scope = field('permsScope') ? field('permsScope').value : 'channel';
    const input = field('permsId');
    const raw = input ? input.value.trim() : '';
    let hint = 'optional · check member or role permissions';
    if (raw) {
      const kind = target === 'role' ? 'role' : 'member';
      const place = scope === 'guild' ? 'in this server' : 'in this channel';
      hint = C.messageId(raw) ? 'checks ' + kind + ' ' + raw + ' ' + place : kind + ' ID must be 15 to 22 digits';
    }
    refs.permsHint.textContent = hint;
  }

  function paintPermissions() {
    const box = refs.permsList;
    if (!box) return;
    const result = permsResult;
    const rows = result && Array.isArray(result.labels) ? result.labels : [];
    box.hidden = !rows.length;
    box.textContent = '';
    if (!rows.length) return;
    const head = document.createElement('div');
    head.className = 'pin-row perm-row perm-head';
    const headMain = document.createElement('div');
    headMain.className = 'pin-main perm-main';
    const headTitle = document.createElement('b');
    headTitle.textContent = rows.length + (rows.length === 1 ? ' permission' : ' permissions');
    const headMeta = document.createElement('span');
    headMeta.textContent = 'raw ' + result.raw;
    headMain.appendChild(headTitle);
    headMain.appendChild(headMeta);
    head.appendChild(headMain);
    box.appendChild(head);
    for (let i = 0; i < rows.length; i += 1) {
      const item = document.createElement('div');
      item.className = 'pin-row perm-row';
      item.dataset.perm = result.names[i] || '';
      const main = document.createElement('div');
      main.className = 'pin-main perm-main';
      const label = document.createElement('b');
      label.textContent = rows[i];
      const name = document.createElement('span');
      name.textContent = result.names[i] || '';
      main.appendChild(label);
      main.appendChild(name);
      item.appendChild(main);
      box.appendChild(item);
    }
  }

  async function checkPermissions() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.permsNote) refs.permsNote.textContent = 'Add a token in token mode to check permissions.';
      setNotice('Add a token in token mode to check permissions.', 'bad');
      return;
    }
    const target = field('permsTarget') ? field('permsTarget').value : 'member';
    const scope = field('permsScope') ? field('permsScope').value : 'channel';
    const id = field('permsId') ? field('permsId').value.trim() : '';
    if (!id) {
      if (refs.permsNote) refs.permsNote.textContent = 'Add a user or role ID.';
      setNotice('Add a user or role ID.', 'bad');
      return;
    }
    if (!C.messageId(id)) {
      const message = target === 'role' ? 'Role ID must be 15 to 22 digits.' : 'User ID must be 15 to 22 digits.';
      if (refs.permsNote) refs.permsNote.textContent = message;
      setNotice(message, 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.permsNote) refs.permsNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.permsNote) refs.permsNote.textContent = 'Permissions work in a server channel.';
      setNotice('Permissions work in a server channel.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="checkPermissions"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Checking...';
    }
    try {
      let guildId = apiChannel && apiChannel.guildId ? apiChannel.guildId : '';
      if (scope === 'guild' && !guildId) {
        const channel = await API.channelInfo({ channelId: apiState.channelId, token: apiState.token, origin: apiOrigin() });
        if (!channel.ok) {
          if (refs.permsNote) refs.permsNote.textContent = channel.error || 'Channel check failed.';
          setNotice(channel.error || 'Channel check failed.', 'bad');
          return;
        }
        guildId = channel.guildId || '';
        if (guildId && !apiChannel) apiChannel = channel;
      }
      if (scope === 'guild' && !guildId) {
        if (refs.permsNote) refs.permsNote.textContent = 'Permissions work in a server channel.';
        setNotice('Permissions work in a server channel.', 'bad');
        return;
      }
      const implicit = field('permsImplicit') ? field('permsImplicit').checked : false;
      const result = await API.checkPermissions({
        target,
        scope,
        id,
        channelId: apiState.channelId,
        guildId,
        implicit: implicit ? false : true,
        token: apiState.token,
        origin: apiOrigin(),
      });
      if (!result.ok) {
        if (refs.permsNote) refs.permsNote.textContent = result.error || 'Permission check failed.';
        setNotice(result.error || 'Permission check failed.', 'bad');
        logEntry('err', 'Permission check failed: ' + (result.error || 'unknown error'));
        return;
      }
      permsResult = {
        target,
        scope,
        id,
        raw: result.raw,
        names: result.names,
        labels: result.labels,
        admin: result.admin,
      };
      paintPermissions();
      if (!result.count) {
        if (refs.permsNote) refs.permsNote.textContent = 'No permissions.';
        setNotice('No permissions.');
        return;
      }
      const where = scope === 'guild' ? 'in the server' : 'in this channel';
      const note = result.admin ? 'Administrator · all permissions.' : result.count + (result.count === 1 ? ' permission ' : ' permissions ') + where + '.';
      if (refs.permsNote) refs.permsNote.textContent = note;
      setNotice('Found ' + result.count + (result.count === 1 ? ' permission.' : ' permissions.'));
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · checked ' + target + ' ' + id + ' · ' + result.count + (result.count === 1 ? ' permission' : ' permissions'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'check perms';
      }
    }
  }

  // Round 131: find one server member by user ID. Reuses the member rows.
  async function findMember() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.membersNote) refs.membersNote.textContent = 'Add a token in token mode to find a member.';
      setNotice('Add a token in token mode to find a member.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.membersNote) refs.membersNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const input = field('memberLookupId');
    const userId = input ? input.value.trim() : '';
    if (!userId) {
      if (refs.membersNote) refs.membersNote.textContent = 'Add a user ID to find.';
      setNotice('Add a user ID to find.', 'bad');
      return;
    }
    if (!C.messageId(userId)) {
      if (refs.membersNote) refs.membersNote.textContent = 'User ID must be 15 to 22 digits.';
      setNotice('User ID must be 15 to 22 digits.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.membersNote) refs.membersNote.textContent = 'Search works in a server channel.';
      setNotice('Search works in a server channel.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="findMember"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Finding...';
    }
    try {
      let guildId = apiChannel && apiChannel.guildId ? apiChannel.guildId : '';
      if (!guildId) {
        const channel = await API.channelInfo({ channelId: apiState.channelId, token: apiState.token, origin: apiOrigin() });
        if (!channel.ok) {
          if (refs.membersNote) refs.membersNote.textContent = channel.error || 'Channel check failed.';
          setNotice(channel.error || 'Channel check failed.', 'bad');
          return;
        }
        guildId = channel.guildId || '';
        if (guildId && !apiChannel) apiChannel = channel;
      }
      if (!guildId) {
        if (refs.membersNote) refs.membersNote.textContent = 'Search works in a server channel.';
        setNotice('Search works in a server channel.', 'bad');
        return;
      }
      const result = await API.guildMember({ guildId, userId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.membersNote) refs.membersNote.textContent = result.error || 'Member lookup failed.';
        setNotice(result.error || 'Member lookup failed.', 'bad');
        logEntry('err', 'Member lookup failed: ' + (result.error || 'unknown error'));
        return;
      }
      memberResults = [result.member];
      membersLoaded = true;
      paintMembers();
      if (refs.membersNote) refs.membersNote.textContent = '1 member loaded.';
      setNotice('Found @' + (result.member.name || result.member.username || result.member.id) + '.');
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · found member ' + result.member.id);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'find by id';
      }
    }
  }

  // Round 132: moderation. Time out, kick, ban or unban one user, and list
  // the server bans. Kick, ban and unban need a second press.
  function paintModHint() {
    if (!refs.modHint) return;
    const action = field('modAction') ? field('modAction').value : 'timeout';
    const userId = field('modUserId') ? field('modUserId').value.trim() : '';
    const minutesRaw = field('modMinutes') ? field('modMinutes').value.trim() : '';
    const minutes = minutesRaw === '' ? 60 : Number(minutesRaw);
    const secondsRaw = field('modDeleteSeconds') ? field('modDeleteSeconds').value.trim() : '';
    const seconds = secondsRaw === '' ? 0 : Number(secondsRaw);
    let hint = 'optional · timeout, kick, ban or unban';
    if (userId) {
      if (!C.messageId(userId)) {
        hint = 'user ID must be 15 to 22 digits';
      } else if (action === 'timeout') {
        if (!Number.isInteger(minutes) || minutes < 1 || minutes > 40320) hint = 'timeout minutes must be 1 to 40320';
        else hint = 'timeout user ' + userId + ' for ' + minutes + ' min';
      } else if (action === 'untimeout') {
        hint = 'remove timeout for user ' + userId;
      } else if (action === 'kick') {
        hint = 'kick user ' + userId;
      } else if (action === 'ban') {
        if (!Number.isInteger(seconds) || seconds < 0 || seconds > 604800) hint = 'delete seconds must be 0 to 604800';
        else hint = 'ban user ' + userId + (seconds > 0 ? ' · delete ' + seconds + ' s of messages' : '');
      } else if (action === 'unban') {
        hint = 'unban user ' + userId;
      }
    }
    refs.modHint.textContent = hint;
  }

  function disarmMod(button) {
    modArmed = '';
    if (modTimer) {
      clearTimeout(modTimer);
      modTimer = null;
    }
    const target = button || shell.querySelector('[data-act="runModAction"][data-armed="1"]');
    if (target) {
      target.disabled = false;
      target.textContent = 'run action';
      delete target.dataset.armed;
    }
  }

  async function runModAction() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.modNote) refs.modNote.textContent = 'Add a token in token mode to run moderation.';
      setNotice('Add a token in token mode to run moderation.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.modNote) refs.modNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.modNote) refs.modNote.textContent = 'Moderation works in a server channel.';
      setNotice('Moderation works in a server channel.', 'bad');
      return;
    }
    const action = field('modAction') ? field('modAction').value : 'timeout';
    const userId = field('modUserId') ? field('modUserId').value.trim() : '';
    if (!userId) {
      if (refs.modNote) refs.modNote.textContent = 'Add a user ID.';
      setNotice('Add a user ID.', 'bad');
      return;
    }
    if (!C.messageId(userId)) {
      if (refs.modNote) refs.modNote.textContent = 'User ID must be 15 to 22 digits.';
      setNotice('User ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const minutesRaw = field('modMinutes') ? field('modMinutes').value.trim() : '';
    const minutes = minutesRaw === '' ? 60 : Number(minutesRaw);
    if (action === 'timeout' && (!Number.isInteger(minutes) || minutes < 1 || minutes > 40320)) {
      if (refs.modNote) refs.modNote.textContent = 'Timeout minutes must be 1 to 40320.';
      setNotice('Timeout minutes must be 1 to 40320.', 'bad');
      return;
    }
    const secondsRaw = field('modDeleteSeconds') ? field('modDeleteSeconds').value.trim() : '';
    const seconds = secondsRaw === '' ? 0 : Number(secondsRaw);
    if (action === 'ban' && (!Number.isInteger(seconds) || seconds < 0 || seconds > 604800)) {
      if (refs.modNote) refs.modNote.textContent = 'Delete seconds must be 0 to 604800.';
      setNotice('Delete seconds must be 0 to 604800.', 'bad');
      return;
    }
    const reason = field('modReason') ? field('modReason').value.trim() : '';
    if (reason.length > 512) {
      if (refs.modNote) refs.modNote.textContent = 'Reason must be 512 characters or less.';
      setNotice('Reason must be 512 characters or less.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="runModAction"]');
    if (button && button.disabled) return;
    const needsConfirm = action === 'kick' || action === 'ban' || action === 'unban';
    if (needsConfirm && modArmed !== action + ':' + userId) {
      modArmed = action + ':' + userId;
      if (button) {
        button.dataset.armed = '1';
        button.textContent = 'sure?';
      }
      setNotice('Press run action again to ' + action + ' user ' + userId + '.');
      if (modTimer) clearTimeout(modTimer);
      modTimer = setTimeout(() => {
        if (modArmed === action + ':' + userId) disarmMod(button);
      }, 4000);
      return;
    }
    if (needsConfirm) disarmMod(button);
    if (button) {
      button.disabled = true;
      button.textContent = 'Working...';
    }
    try {
      const guild = await resolveGuildId('Moderation works in a server channel.');
      if (!guild.ok) {
        if (refs.modNote) refs.modNote.textContent = guild.error;
        setNotice(guild.error, 'bad');
        return;
      }
      let result;
      if (action === 'timeout') {
        result = await API.timeoutMember({ guildId: guild.guildId, userId, minutes, reason, token: apiState.token, origin: apiOrigin() });
      } else if (action === 'untimeout') {
        result = await API.timeoutMember({ guildId: guild.guildId, userId, minutes: 0, reason, token: apiState.token, origin: apiOrigin() });
      } else if (action === 'kick') {
        result = await API.kickMember({ guildId: guild.guildId, userId, reason, token: apiState.token, origin: apiOrigin() });
      } else if (action === 'ban') {
        result = await API.banMember({ guildId: guild.guildId, userId, deleteMessageSeconds: seconds, reason, token: apiState.token, origin: apiOrigin() });
      } else {
        result = await API.unbanMember({ guildId: guild.guildId, userId, reason, token: apiState.token, origin: apiOrigin() });
      }
      if (!result.ok) {
        if (refs.modNote) refs.modNote.textContent = result.error || 'Moderation failed.';
        setNotice(result.error || 'Moderation failed.', 'bad');
        logEntry('err', 'Moderation failed: ' + (result.error || 'unknown error'));
        return;
      }
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      if (action === 'timeout') {
        if (refs.modNote) refs.modNote.textContent = 'Timed out user ' + userId + ' for ' + minutes + ' min.';
        setNotice('Timed out user ' + userId + ' for ' + minutes + ' min.');
        logEntry('ok', label + ' · timed out user ' + userId + ' for ' + minutes + ' min');
      } else if (action === 'untimeout') {
        if (refs.modNote) refs.modNote.textContent = 'Timeout removed for user ' + userId + '.';
        setNotice('Timeout removed for user ' + userId + '.');
        logEntry('ok', label + ' · removed timeout for user ' + userId);
      } else if (action === 'kick') {
        if (refs.modNote) refs.modNote.textContent = 'Kicked user ' + userId + '.';
        setNotice('Kicked user ' + userId + '.');
        logEntry('ok', label + ' · kicked user ' + userId);
      } else if (action === 'ban') {
        if (refs.modNote) refs.modNote.textContent = 'Banned user ' + userId + '.';
        setNotice('Banned user ' + userId + '.');
        logEntry('ok', label + ' · banned user ' + userId);
      } else {
        if (refs.modNote) refs.modNote.textContent = 'Unbanned user ' + userId + '.';
        setNotice('Unbanned user ' + userId + '.');
        logEntry('ok', label + ' · unbanned user ' + userId);
      }
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'run action';
        delete button.dataset.armed;
      }
    }
  }

  function paintBans() {
    const box = refs.banList;
    if (!box) return;
    const rows = Array.isArray(banList) ? banList : [];
    box.hidden = !rows.length;
    box.textContent = '';
    if (!rows.length) return;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row ban-row';
      item.dataset.banId = row.id;
      const main = document.createElement('div');
      main.className = 'pin-main ban-main';
      const who = document.createElement('b');
      who.textContent = '@' + (row.name || row.username || row.id);
      const meta = document.createElement('span');
      const extra = row.username && row.username !== row.name ? ' · @' + row.username : '';
      meta.textContent = 'ID ' + row.id + extra;
      const small = document.createElement('small');
      small.textContent = row.reason ? 'reason: ' + row.reason : 'no reason';
      main.appendChild(who);
      main.appendChild(meta);
      main.appendChild(small);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const unbanButton = document.createElement('button');
      unbanButton.type = 'button';
      unbanButton.dataset.act = 'unbanRow';
      unbanButton.dataset.id = row.id;
      unbanButton.textContent = 'unban';
      unbanButton.addEventListener('click', () => unbanRow(row, unbanButton));
      actions.appendChild(unbanButton);
      item.appendChild(main);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  function disarmBan(button) {
    banArmed = '';
    if (banTimer) {
      clearTimeout(banTimer);
      banTimer = null;
    }
    const target = button || shell.querySelector('[data-act="unbanRow"][data-armed="1"]');
    if (target) {
      target.disabled = false;
      target.textContent = 'unban';
      delete target.dataset.armed;
    }
  }

  async function loadBans() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.modNote) refs.modNote.textContent = 'Add a token in token mode to load bans.';
      setNotice('Add a token in token mode to load bans.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.modNote) refs.modNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.modNote) refs.modNote.textContent = 'Moderation works in a server channel.';
      setNotice('Moderation works in a server channel.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadBans"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const guild = await resolveGuildId('Moderation works in a server channel.');
      if (!guild.ok) {
        if (refs.modNote) refs.modNote.textContent = guild.error;
        setNotice(guild.error, 'bad');
        return;
      }
      const result = await API.listGuildBans({ guildId: guild.guildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.modNote) refs.modNote.textContent = result.error || 'Load bans failed.';
        setNotice(result.error || 'Load bans failed.', 'bad');
        logEntry('err', 'Load bans failed: ' + (result.error || 'unknown error'));
        return;
      }
      banList = result.bans;
      paintBans();
      if (!banList.length) {
        if (refs.modNote) refs.modNote.textContent = 'No bans found.';
        setNotice('No bans found.');
        return;
      }
      if (refs.modNote) refs.modNote.textContent = banList.length + (banList.length === 1 ? ' ban loaded.' : ' bans loaded.');
      setNotice('Loaded ' + banList.length + (banList.length === 1 ? ' ban.' : ' bans.'));
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · loaded ' + banList.length + (banList.length === 1 ? ' ban' : ' bans'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load bans';
      }
    }
  }

  // Round 140: read one ban by user ID and show the reason.
  function paintBanLookup() {
    const box = refs.banLookupList;
    if (!box) return;
    box.textContent = '';
    const row = banLookup;
    if (!row || !row.id) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const item = document.createElement('div');
    item.className = 'pin-row ban-row';
    item.dataset.banId = row.id;
    const main = document.createElement('div');
    main.className = 'pin-main ban-main';
    const who = document.createElement('b');
    who.textContent = '@' + (row.name || row.username || row.id);
    const meta = document.createElement('span');
    const extra = row.username && row.username !== row.name ? ' · @' + row.username : '';
    meta.textContent = 'ID ' + row.id + extra;
    const small = document.createElement('small');
    small.textContent = row.reason ? 'reason: ' + row.reason : 'no reason';
    main.appendChild(who);
    main.appendChild(meta);
    main.appendChild(small);
    const actions = document.createElement('div');
    actions.className = 'recent-actions';
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.dataset.act = 'copyBanId';
    copy.textContent = 'copy';
    copy.addEventListener('click', () => copyUserId(row.id));
    actions.appendChild(copy);
    item.appendChild(main);
    item.appendChild(actions);
    box.appendChild(item);
  }

  async function loadBan() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.modNote) refs.modNote.textContent = 'Add a token in token mode to load a ban.';
      setNotice('Add a token in token mode to load a ban.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.modNote) refs.modNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.modNote) refs.modNote.textContent = 'Moderation works in a server channel.';
      setNotice('Moderation works in a server channel.', 'bad');
      return;
    }
    const userId = field('modUserId') ? field('modUserId').value.trim() : '';
    if (!C.messageId(userId)) {
      if (refs.modNote) refs.modNote.textContent = 'User ID must be 15 to 22 digits.';
      setNotice('User ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadBan"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const guild = await resolveGuildId('Moderation works in a server channel.');
      if (!guild.ok) {
        if (refs.modNote) refs.modNote.textContent = guild.error;
        setNotice(guild.error, 'bad');
        return;
      }
      const result = await API.getGuildBan({ guildId: guild.guildId, userId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        banLookup = null;
        paintBanLookup();
        if (refs.modNote) refs.modNote.textContent = result.error || 'Load ban failed.';
        setNotice(result.error || 'Load ban failed.', 'bad');
        logEntry('err', 'Load ban failed: ' + (result.error || 'unknown error'));
        return;
      }
      banLookup = result.ban;
      paintBanLookup();
      const text = 'Loaded ban for @' + (banLookup.name || banLookup.id) + '.';
      if (refs.modNote) refs.modNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · loaded ban for ' + banLookup.id);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load ban';
      }
    }
  }

  async function unbanRow(row, button) {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    if (!row || !row.id || !button || button.disabled) return;
    if (banArmed === row.id) {
      disarmBan(button);
      button.disabled = true;
      button.textContent = 'Unbanning...';
      try {
        const guild = await resolveGuildId('Moderation works in a server channel.');
        if (!guild.ok) {
          if (refs.modNote) refs.modNote.textContent = guild.error;
          setNotice(guild.error, 'bad');
          return;
        }
        const result = await API.unbanMember({ guildId: guild.guildId, userId: row.id, token: apiState.token, origin: apiOrigin() });
        if (!result.ok) {
          if (refs.modNote) refs.modNote.textContent = result.error || 'Unban failed.';
          setNotice(result.error || 'Unban failed.', 'bad');
          logEntry('err', 'Unban failed: ' + (result.error || 'unknown error'));
          return;
        }
        banList = banList.filter((item) => item.id !== row.id);
        paintBans();
        if (refs.modNote) refs.modNote.textContent = banList.length ? banList.length + (banList.length === 1 ? ' ban loaded.' : ' bans loaded.') : 'No bans found.';
        setNotice('Unbanned user ' + row.id + '.');
        const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
        logEntry('ok', label + ' · unbanned user ' + row.id);
      } finally {
        button.disabled = false;
        button.textContent = 'unban';
      }
      return;
    }
    banArmed = row.id;
    button.dataset.armed = '1';
    button.textContent = 'sure?';
    setNotice('Press unban again to unban user ' + row.id + '.');
    if (banTimer) clearTimeout(banTimer);
    banTimer = setTimeout(() => {
      if (banArmed === row.id) disarmBan(button);
    }, 4000);
  }

  // Round 126: channel invites. Create one invite, list the channel invites,
  // copy a link and revoke an invite after a second press.
  function inviteMetaText(invite) {
    if (!invite) return '';
    const age = invite.maxAge === 0
      ? 'never expires'
      : invite.maxAge === 3600
        ? '1 hour'
        : invite.maxAge === 86400
          ? '1 day'
          : invite.maxAge === 604800
            ? '7 days'
            : invite.maxAge + ' s';
    const uses = invite.maxUses === 0 ? 'no use limit' : invite.uses + ' of ' + invite.maxUses + ' uses';
    return age + ' · ' + uses + (invite.temporary ? ' · temporary' : '');
  }

  function paintInviteResult() {
    const box = refs.inviteResult;
    if (!box) return;
    box.hidden = !inviteResult;
    if (!inviteResult) {
      if (refs.inviteLink) refs.inviteLink.textContent = '';
      if (refs.inviteMeta) refs.inviteMeta.textContent = '';
      return;
    }
    if (refs.inviteLink) refs.inviteLink.textContent = 'discord.gg/' + inviteResult.code;
    if (refs.inviteMeta) refs.inviteMeta.textContent = inviteMetaText(inviteResult);
  }

  function paintInvites() {
    const box = refs.inviteList;
    if (!box) return;
    const rows = Array.isArray(inviteList) ? inviteList : [];
    box.hidden = !rows.length;
    box.textContent = '';
    if (!rows.length) return;
    for (const invite of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row invite-row';
      item.dataset.inviteCode = invite.code;
      const main = document.createElement('div');
      main.className = 'pin-main invite-main';
      const code = document.createElement('b');
      code.textContent = 'discord.gg/' + invite.code;
      const meta = document.createElement('span');
      meta.textContent = inviteMetaText(invite);
      main.appendChild(code);
      main.appendChild(meta);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const copyButton = document.createElement('button');
      copyButton.type = 'button';
      copyButton.dataset.act = 'copyInviteRow';
      copyButton.dataset.code = invite.code;
      copyButton.textContent = 'copy';
      copyButton.addEventListener('click', () => copyInviteLink(invite.url));
      const revokeButton = document.createElement('button');
      revokeButton.type = 'button';
      revokeButton.dataset.act = 'revokeInvite';
      revokeButton.dataset.code = invite.code;
      revokeButton.textContent = 'revoke';
      revokeButton.addEventListener('click', () => revokeInvite(invite.code, revokeButton));
      actions.appendChild(copyButton);
      actions.appendChild(revokeButton);
      item.appendChild(main);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  async function copyInviteLink(text) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setNotice('Invite link copied.');
    } catch (_) {
      try {
        const area = document.createElement('textarea');
        area.value = text;
        area.className = 'sr-only';
        shell.appendChild(area);
        area.select();
        document.execCommand('copy');
        area.remove();
        setNotice('Invite link copied.');
      } catch (_) {
        setNotice('Copy failed. The link stays in the panel.', 'bad');
      }
    }
  }

  function disarmInviteDelete(button) {
    inviteDeleteArmed = '';
    if (inviteDeleteTimer) {
      clearTimeout(inviteDeleteTimer);
      inviteDeleteTimer = null;
    }
    const target = button || shell.querySelector('[data-act="revokeInvite"][data-armed="1"]');
    if (target) {
      target.disabled = false;
      target.textContent = 'revoke';
      delete target.dataset.armed;
    }
  }

  async function createInvite() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="createInvite"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Creating...';
    }
    try {
      const maxAge = field('inviteMaxAge') ? field('inviteMaxAge').value : '86400';
      const maxUses = field('inviteMaxUses') ? field('inviteMaxUses').value : '0';
      const temporary = field('inviteTemporary') ? field('inviteTemporary').checked : false;
      const unique = field('inviteUnique') ? field('inviteUnique').checked : false;
      const roleIds = field('inviteRoleIds') ? field('inviteRoleIds').value.trim() : '';
      const targetUserIds = field('inviteTargetUsers') ? field('inviteTargetUsers').value.trim() : '';
      const result = await API.createInvite({
        channelId: apiState.channelId,
        token: apiState.token,
        maxAge,
        maxUses,
        temporary,
        unique,
        roleIds,
        targetUserIds,
        origin: apiOrigin(),
      });
      if (!result.ok) {
        setNotice(result.error || 'Create invite failed.', 'bad');
        logEntry('err', 'Create invite failed: ' + (result.error || 'unknown error'));
        return;
      }
      inviteResult = result.invite;
      paintInviteResult();
      if (invitesLoaded && !inviteList.some((row) => row.code === result.code)) {
        inviteList = [result.invite].concat(inviteList);
        paintInvites();
        if (refs.inviteNote) refs.inviteNote.textContent = inviteList.length + (inviteList.length === 1 ? ' invite loaded.' : ' invites loaded.');
      }
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · created invite ' + result.code);
      setNotice('Created invite ' + result.code + '.');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'create invite';
      }
    }
  }

  async function loadInvites() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.inviteNote) refs.inviteNote.textContent = 'Add a token in token mode to load invites.';
      setNotice('Add a token in token mode to load invites.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.inviteNote) refs.inviteNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadInvites"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.listInvites({ channelId: apiState.channelId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.inviteNote) refs.inviteNote.textContent = result.error || 'Load invites failed.';
        setNotice(result.error || 'Load invites failed.', 'bad');
        logEntry('err', 'Load invites failed: ' + (result.error || 'unknown error'));
        return;
      }
      inviteList = result.invites;
      invitesLoaded = true;
      paintInvites();
      if (!inviteList.length) {
        if (refs.inviteNote) refs.inviteNote.textContent = 'No channel invites.';
        setNotice('No channel invites.');
        return;
      }
      if (refs.inviteNote) refs.inviteNote.textContent = inviteList.length + (inviteList.length === 1 ? ' invite loaded.' : ' invites loaded.');
      setNotice('Loaded ' + inviteList.length + (inviteList.length === 1 ? ' invite.' : ' invites.'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load invites';
      }
    }
  }

  async function revokeInvite(code, button) {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    if (!button || button.disabled) return;
    if (inviteDeleteArmed === code) {
      disarmInviteDelete(button);
      button.disabled = true;
      button.textContent = 'Revoking...';
      try {
        const result = await API.deleteInvite({ code, token: apiState.token, origin: apiOrigin() });
        if (!result.ok) {
          setNotice(result.error || 'Revoke failed.', 'bad');
          logEntry('err', 'Revoke invite failed: ' + (result.error || 'unknown error'));
          return;
        }
        inviteList = inviteList.filter((row) => row.code !== code);
        if (inviteResult && inviteResult.code === code) {
          inviteResult = null;
          paintInviteResult();
        }
        paintInvites();
        const remaining = inviteList.length;
        if (refs.inviteNote) refs.inviteNote.textContent = remaining ? remaining + (remaining === 1 ? ' invite loaded.' : ' invites loaded.') : 'No channel invites.';
        const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
        logEntry('ok', label + ' · revoked invite ' + code);
        setNotice(result.already ? 'Invite was already gone.' : 'Revoked invite ' + code + '.');
      } catch (error) {
        setNotice('Revoke failed.', 'bad');
      } finally {
        if (button.isConnected) {
          button.disabled = false;
          button.textContent = 'revoke';
        }
      }
      return;
    }
    disarmInviteDelete();
    inviteDeleteArmed = code;
    button.dataset.armed = '1';
    button.textContent = 'sure?';
    setNotice('Press revoke again to delete invite ' + code + '.');
    inviteDeleteTimer = setTimeout(() => { disarmInviteDelete(button); }, 4000);
  }

  // Round 132: check one invite code or link. The token is optional.
  function paintInviteCheck() {
    const box = refs.inviteCheckList;
    if (!box) return;
    const invite = inviteCheck;
    box.hidden = !invite;
    box.textContent = '';
    if (!invite) return;
    const item = document.createElement('div');
    item.className = 'pin-row invite-check-row';
    item.dataset.inviteCode = invite.code;
    const main = document.createElement('div');
    main.className = 'pin-main invite-check-main';
    const title = document.createElement('b');
    const guildName = invite.guild && invite.guild.name ? invite.guild.name : '';
    const channelName = invite.channel && invite.channel.name ? invite.channel.name : '';
    title.textContent = guildName ? '#' + guildName : (channelName ? '#' + channelName : 'discord.gg/' + invite.code);
    const meta = document.createElement('span');
    const parts = [];
    if (channelName) parts.push('#' + channelName);
    if (invite.channel && invite.channel.id) parts.push('ID ' + invite.channel.id);
    if (invite.inviter) parts.push('by @' + (invite.inviter.globalName || invite.inviter.username || invite.inviter.id));
    meta.textContent = parts.length ? parts.join(' · ') : 'discord.gg/' + invite.code;
    const small = document.createElement('small');
    const bits = [];
    bits.push(invite.approximateMemberCount + (invite.approximateMemberCount === 1 ? ' member' : ' members'));
    bits.push(invite.approximatePresenceCount + ' online');
    bits.push(invite.expiresAt ? 'expires ' + invite.expiresAt.slice(0, 10) : 'never expires');
    if (invite.roles && invite.roles.length) bits.push('roles ' + invite.roles.map((role) => '@' + (role.name || role.id)).join(', '));
    small.textContent = bits.join(' · ');
    main.appendChild(title);
    main.appendChild(meta);
    main.appendChild(small);
    const actions = document.createElement('div');
    actions.className = 'recent-actions';
    const copyButton = document.createElement('button');
    copyButton.type = 'button';
    copyButton.dataset.act = 'copyInviteCheck';
    copyButton.textContent = 'copy';
    copyButton.addEventListener('click', () => copyInviteLink('https://discord.gg/' + invite.code));
    actions.appendChild(copyButton);
    item.appendChild(main);
    item.appendChild(actions);
    box.appendChild(item);
  }

  async function checkInvite() {
    readApiFields();
    saveApi();
    const raw = field('inviteCheckCode') ? field('inviteCheckCode').value.trim() : '';
    if (!raw) {
      if (refs.inviteCheckNote) refs.inviteCheckNote.textContent = 'Add an invite code or link.';
      setNotice('Add an invite code or link.', 'bad');
      return;
    }
    const code = API.inviteCodeFromInput(raw);
    if (!code) {
      if (refs.inviteCheckNote) refs.inviteCheckNote.textContent = 'Invite code is not valid.';
      setNotice('Invite code is not valid.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="checkInvite"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Checking...';
    }
    try {
      const token = TOKEN && TOKEN.isToken(apiState.token) ? apiState.token : '';
      const result = await API.inviteInfo({ code, token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.inviteCheckNote) refs.inviteCheckNote.textContent = result.error || 'Invite check failed.';
        setNotice(result.error || 'Invite check failed.', 'bad');
        logEntry('err', 'Invite check failed: ' + (result.error || 'unknown error'));
        return;
      }
      inviteCheck = result.invite;
      paintInviteCheck();
      const name = inviteCheck.guild && inviteCheck.guild.name
        ? inviteCheck.guild.name
        : (inviteCheck.channel && inviteCheck.channel.name ? inviteCheck.channel.name : code);
      if (refs.inviteCheckNote) refs.inviteCheckNote.textContent = 'Invite checked: ' + name + '.';
      setNotice('Invite checked: ' + name + '.');
      const channelLabel = apiChannel && apiChannel.name ? '#' + apiChannel.name : (API.channelId(apiState.channelId) ? 'channel ' + API.channelId(apiState.channelId) : 'panel');
      logEntry('ok', channelLabel + ' · checked invite ' + code);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'check invite';
      }
    }
  }

  // Round 133: server audit log. List recent entries with an optional action
  // and user filter. copy copies the target ID or the entry ID.
  function paintAuditHint() {
    if (!refs.auditHint) return;
    const action = field('auditAction') ? field('auditAction').value : '';
    const userId = field('auditUserId') ? field('auditUserId').value.trim() : '';
    let hint = 'optional · see who did what';
    if (userId && !C.messageId(userId)) {
      hint = 'user ID must be 15 to 22 digits';
    } else {
      const parts = [];
      if (action) parts.push('action: ' + API.auditActionName(action).toLowerCase());
      if (userId) parts.push('user ' + userId);
      if (parts.length) hint = parts.join(' · ');
    }
    refs.auditHint.textContent = hint;
  }

  function paintAudit() {
    const box = refs.auditList;
    if (!box) return;
    const rows = Array.isArray(auditEntries) ? auditEntries : [];
    box.hidden = !rows.length;
    box.textContent = '';
    if (!rows.length) return;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row audit-row';
      item.dataset.auditId = row.id;
      const main = document.createElement('div');
      main.className = 'pin-main audit-main';
      const what = document.createElement('b');
      what.textContent = row.action || 'Action';
      const meta = document.createElement('span');
      const bits = [];
      if (row.userName) bits.push('by @' + row.userName);
      if (row.targetId) bits.push('target ' + row.targetId);
      if (row.count) bits.push('count ' + row.count);
      meta.textContent = bits.length ? bits.join(' · ') : 'ID ' + row.id;
      const small = document.createElement('small');
      const when = row.time && row.time.length >= 16 ? row.time.slice(0, 16).replace('T', ' ') : '';
      const extra = [];
      if (when) extra.push(when);
      if (row.reason) extra.push('reason: ' + row.reason);
      if (row.changes) extra.push(row.changes + (row.changes === 1 ? ' change' : ' changes'));
      small.textContent = extra.length ? extra.join(' · ') : 'no reason';
      main.appendChild(what);
      main.appendChild(meta);
      main.appendChild(small);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const copyButton = document.createElement('button');
      copyButton.type = 'button';
      copyButton.dataset.act = 'copyAuditTarget';
      copyButton.dataset.id = row.targetId || row.id;
      copyButton.textContent = 'copy';
      copyButton.addEventListener('click', () => copyAuditTarget(row));
      actions.appendChild(copyButton);
      item.appendChild(main);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  async function copyAuditTarget(row) {
    const value = row && (row.targetId || row.id);
    if (!value) return;
    const okNotice = row.targetId ? 'Target ID copied.' : 'Entry ID copied.';
    try {
      await navigator.clipboard.writeText(value);
      setNotice(okNotice);
    } catch (_) {
      try {
        const area = document.createElement('textarea');
        area.value = value;
        area.className = 'sr-only';
        shell.appendChild(area);
        area.select();
        document.execCommand('copy');
        area.remove();
        setNotice(okNotice);
      } catch (_) {
        setNotice('Copy failed. The ID stays in the panel.', 'bad');
      }
    }
  }

  async function loadAuditLog() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.auditNote) refs.auditNote.textContent = 'Add a token in token mode to load the audit log.';
      setNotice('Add a token in token mode to load the audit log.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.auditNote) refs.auditNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.auditNote) refs.auditNote.textContent = 'Audit log works in a server channel.';
      setNotice('Audit log works in a server channel.', 'bad');
      return;
    }
    const actionType = field('auditAction') ? field('auditAction').value : '';
    const userId = field('auditUserId') ? field('auditUserId').value.trim() : '';
    if (userId && !C.messageId(userId)) {
      if (refs.auditNote) refs.auditNote.textContent = 'User ID must be 15 to 22 digits.';
      setNotice('User ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadAuditLog"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const guild = await resolveGuildId('Audit log works in a server channel.');
      if (!guild.ok) {
        if (refs.auditNote) refs.auditNote.textContent = guild.error;
        setNotice(guild.error, 'bad');
        return;
      }
      const result = await API.listAuditLog({ guildId: guild.guildId, token: apiState.token, actionType, userId, limit: 25, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.auditNote) refs.auditNote.textContent = result.error || 'Audit log failed.';
        setNotice(result.error || 'Audit log failed.', 'bad');
        logEntry('err', 'Audit log failed: ' + (result.error || 'unknown error'));
        return;
      }
      auditEntries = result.entries;
      auditLoaded = true;
      paintAudit();
      if (!auditEntries.length) {
        if (refs.auditNote) refs.auditNote.textContent = 'No audit entries found.';
        setNotice('No audit entries found.');
        return;
      }
      if (refs.auditNote) refs.auditNote.textContent = auditEntries.length + (auditEntries.length === 1 ? ' audit entry loaded.' : ' audit entries loaded.');
      setNotice('Loaded ' + auditEntries.length + (auditEntries.length === 1 ? ' audit entry.' : ' audit entries.'));
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · loaded ' + auditEntries.length + (auditEntries.length === 1 ? ' audit entry' : ' audit entries'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load audit log';
      }
    }
  }

  // Round 133: bulk ban and prune inactive members in the MODERATION fold.
  function disarmBulkBan(button) {
    bulkBanArmed = '';
    if (bulkBanTimer) {
      clearTimeout(bulkBanTimer);
      bulkBanTimer = null;
    }
    const target = button || shell.querySelector('[data-act="bulkBan"][data-armed="1"]');
    if (target) {
      target.disabled = false;
      target.textContent = 'bulk ban';
      delete target.dataset.armed;
    }
  }

  async function bulkBanUsers() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.modNote) refs.modNote.textContent = 'Add a token in token mode to run moderation.';
      setNotice('Add a token in token mode to run moderation.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.modNote) refs.modNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.modNote) refs.modNote.textContent = 'Moderation works in a server channel.';
      setNotice('Moderation works in a server channel.', 'bad');
      return;
    }
    const raw = field('bulkBanIds') ? field('bulkBanIds').value.trim() : '';
    const parsed = API.parseIdList(raw, 200);
    if (!parsed.ok) {
      const message = parsed.error === 'max' ? 'Add up to 200 user IDs.' : 'User IDs must be 15 to 22 digits, separated by commas.';
      if (refs.modNote) refs.modNote.textContent = message;
      setNotice(message, 'bad');
      return;
    }
    if (!parsed.ids.length) {
      if (refs.modNote) refs.modNote.textContent = 'Add at least one user ID.';
      setNotice('Add at least one user ID.', 'bad');
      return;
    }
    const secondsRaw = field('bulkBanSeconds') ? field('bulkBanSeconds').value.trim() : '';
    const seconds = secondsRaw === '' ? 0 : Number(secondsRaw);
    if (!Number.isInteger(seconds) || seconds < 0 || seconds > 604800) {
      if (refs.modNote) refs.modNote.textContent = 'Delete seconds must be 0 to 604800.';
      setNotice('Delete seconds must be 0 to 604800.', 'bad');
      return;
    }
    const reason = field('modReason') ? field('modReason').value.trim() : '';
    if (reason.length > 512) {
      if (refs.modNote) refs.modNote.textContent = 'Reason must be 512 characters or less.';
      setNotice('Reason must be 512 characters or less.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="bulkBan"]');
    if (button && button.disabled) return;
    const key = parsed.ids.join(',') + ':' + seconds;
    if (bulkBanArmed !== key) {
      bulkBanArmed = key;
      if (button) {
        button.dataset.armed = '1';
        button.textContent = 'sure?';
      }
      setNotice('Press bulk ban again to ban ' + parsed.ids.length + (parsed.ids.length === 1 ? ' user.' : ' users.'));
      if (bulkBanTimer) clearTimeout(bulkBanTimer);
      bulkBanTimer = setTimeout(() => {
        if (bulkBanArmed === key) disarmBulkBan(button);
      }, 4000);
      return;
    }
    disarmBulkBan(button);
    if (button) {
      button.disabled = true;
      button.textContent = 'Banning...';
    }
    try {
      const guild = await resolveGuildId('Moderation works in a server channel.');
      if (!guild.ok) {
        if (refs.modNote) refs.modNote.textContent = guild.error;
        setNotice(guild.error, 'bad');
        return;
      }
      const result = await API.bulkBanMembers({ guildId: guild.guildId, userIds: parsed.ids, deleteMessageSeconds: seconds, reason, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.modNote) refs.modNote.textContent = result.error || 'Bulk ban failed.';
        setNotice(result.error || 'Bulk ban failed.', 'bad');
        logEntry('err', 'Bulk ban failed: ' + (result.error || 'unknown error'));
        return;
      }
      const bannedText = result.bannedCount + (result.bannedCount === 1 ? ' user' : ' users');
      const failedText = result.failedCount ? ' Failed: ' + result.failedCount + '.' : '';
      if (refs.modNote) refs.modNote.textContent = 'Banned ' + bannedText + '.' + failedText;
      setNotice('Banned ' + bannedText + '.' + failedText);
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · bulk banned ' + bannedText + (result.failedCount ? ' · failed ' + result.failedCount : ''));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'bulk ban';
        delete button.dataset.armed;
      }
    }
  }

  function disarmPrune(button) {
    pruneArmed = '';
    if (pruneTimer) {
      clearTimeout(pruneTimer);
      pruneTimer = null;
    }
    const target = button || shell.querySelector('[data-act="runPrune"][data-armed="1"]');
    if (target) {
      target.disabled = false;
      target.textContent = 'run prune';
      delete target.dataset.armed;
    }
  }

  function pruneForm() {
    const daysRaw = field('pruneDays') ? field('pruneDays').value.trim() : '';
    const days = daysRaw === '' ? 7 : Number(daysRaw);
    if (!Number.isInteger(days) || days < 1 || days > 30) return { error: 'Prune days must be 1 to 30.' };
    const rolesRaw = field('pruneRoles') ? field('pruneRoles').value.trim() : '';
    const roles = API.parseIdList(rolesRaw, 100);
    if (!roles.ok) return { error: roles.error === 'max' ? 'Add up to 100 role IDs.' : 'Role IDs must be 15 to 22 digits, separated by commas.' };
    return { days, roles: roles.ids };
  }

  async function countPrune() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.modNote) refs.modNote.textContent = 'Add a token in token mode to run moderation.';
      setNotice('Add a token in token mode to run moderation.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.modNote) refs.modNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.modNote) refs.modNote.textContent = 'Moderation works in a server channel.';
      setNotice('Moderation works in a server channel.', 'bad');
      return;
    }
    const form = pruneForm();
    if (form.error) {
      if (refs.modNote) refs.modNote.textContent = form.error;
      setNotice(form.error, 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="countPrune"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Counting...';
    }
    try {
      const guild = await resolveGuildId('Moderation works in a server channel.');
      if (!guild.ok) {
        if (refs.modNote) refs.modNote.textContent = guild.error;
        setNotice(guild.error, 'bad');
        return;
      }
      const result = await API.countGuildPrune({ guildId: guild.guildId, days: form.days, includeRoles: form.roles, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.modNote) refs.modNote.textContent = result.error || 'Prune count failed.';
        setNotice(result.error || 'Prune count failed.', 'bad');
        logEntry('err', 'Prune count failed: ' + (result.error || 'unknown error'));
        return;
      }
      pruneCount = result.pruned;
      const text = result.pruned === 0 ? 'No members would be removed.' : result.pruned + (result.pruned === 1 ? ' member would be removed.' : ' members would be removed.');
      if (refs.modNote) refs.modNote.textContent = text;
      setNotice(text);
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · prune count: ' + result.pruned + ' after ' + form.days + ' days');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'count prune';
      }
    }
  }

  async function runPrune() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.modNote) refs.modNote.textContent = 'Add a token in token mode to run moderation.';
      setNotice('Add a token in token mode to run moderation.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.modNote) refs.modNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.modNote) refs.modNote.textContent = 'Moderation works in a server channel.';
      setNotice('Moderation works in a server channel.', 'bad');
      return;
    }
    const form = pruneForm();
    if (form.error) {
      if (refs.modNote) refs.modNote.textContent = form.error;
      setNotice(form.error, 'bad');
      return;
    }
    const reason = field('modReason') ? field('modReason').value.trim() : '';
    if (reason.length > 512) {
      if (refs.modNote) refs.modNote.textContent = 'Reason must be 512 characters or less.';
      setNotice('Reason must be 512 characters or less.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="runPrune"]');
    if (button && button.disabled) return;
    const key = form.days + ':' + form.roles.join(',');
    if (pruneArmed !== key) {
      pruneArmed = key;
      if (button) {
        button.dataset.armed = '1';
        button.textContent = 'sure?';
      }
      setNotice('Press run prune again to remove inactive members.');
      if (pruneTimer) clearTimeout(pruneTimer);
      pruneTimer = setTimeout(() => {
        if (pruneArmed === key) disarmPrune(button);
      }, 4000);
      return;
    }
    disarmPrune(button);
    if (button) {
      button.disabled = true;
      button.textContent = 'Pruning...';
    }
    try {
      const guild = await resolveGuildId('Moderation works in a server channel.');
      if (!guild.ok) {
        if (refs.modNote) refs.modNote.textContent = guild.error;
        setNotice(guild.error, 'bad');
        return;
      }
      const result = await API.beginGuildPrune({ guildId: guild.guildId, days: form.days, includeRoles: form.roles, reason, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.modNote) refs.modNote.textContent = result.error || 'Prune failed.';
        setNotice(result.error || 'Prune failed.', 'bad');
        logEntry('err', 'Prune failed: ' + (result.error || 'unknown error'));
        return;
      }
      pruneCount = result.pruned;
      const text = result.pruned == null ? 'Prune started.' : (result.pruned === 0 ? 'No members were removed.' : 'Pruned ' + result.pruned + (result.pruned === 1 ? ' member.' : ' members.'));
      if (refs.modNote) refs.modNote.textContent = text;
      setNotice(text);
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · pruned ' + (result.pruned == null ? 'members' : result.pruned + (result.pruned === 1 ? ' member' : ' members')) + ' after ' + form.days + ' days');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'run prune';
        delete button.dataset.armed;
      }
    }
  }

  // Round 133: server scheduled events. List, create, start, end, cancel,
  // delete and list interested users.
  function paintEventsHint() {
    if (!refs.eventsHint) return;
    const name = field('eventName') ? field('eventName').value.trim() : '';
    const type = field('eventType') ? field('eventType').value : 'voice';
    const location = field('eventLocation') ? field('eventLocation').value.trim() : '';
    const start = field('eventStart') ? field('eventStart').value.trim() : '';
    let hint = 'optional · list, create or edit server events';
    if (name) {
      const short = name.length > 28 ? name.slice(0, 28) + '...' : name;
      hint = 'creates "' + short + '" · ' + type + (type === 'external' && location ? ' at ' + location : '');
    } else if (start) {
      hint = 'start ' + start;
    }
    refs.eventsHint.textContent = hint;
  }

  function paintEvents() {
    const box = refs.eventList;
    if (!box) return;
    const rows = Array.isArray(eventList) ? eventList : [];
    box.hidden = !rows.length;
    box.textContent = '';
    if (!rows.length) return;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row event-row';
      item.dataset.eventId = row.id;
      const main = document.createElement('div');
      main.className = 'pin-main event-main';
      const name = document.createElement('b');
      name.textContent = row.name || ('event ' + row.id);
      const meta = document.createElement('span');
      meta.textContent = 'ID ' + row.id + ' · ' + row.entityName + ' · ' + row.statusName;
      const small = document.createElement('small');
      const bits = [];
      const start = row.start && row.start.length >= 16 ? row.start.slice(0, 16).replace('T', ' ') : '';
      if (start) bits.push('starts ' + start);
      if (row.end && row.end.length >= 16) {
        const end = row.end.slice(0, 16).replace('T', ' ');
        bits.push('ends ' + (start && end.slice(0, 10) === start.slice(0, 10) ? end.slice(11) : end));
      }
      if (row.recurrenceText) bits.push(row.recurrenceText);
      if (row.userCount != null) bits.push(row.userCount + ' interested');
      if (row.location) bits.push('at ' + row.location);
      else if (row.channelId) bits.push('channel ' + row.channelId);
      small.textContent = bits.length ? bits.join(' · ') : 'no time set';
      main.appendChild(name);
      main.appendChild(meta);
      main.appendChild(small);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const copyButton = document.createElement('button');
      copyButton.type = 'button';
      copyButton.dataset.act = 'copyEventId';
      copyButton.dataset.id = row.id;
      copyButton.textContent = 'copy';
      copyButton.addEventListener('click', () => copyEventId(row.id));
      actions.appendChild(copyButton);
      const usersButton = document.createElement('button');
      usersButton.type = 'button';
      usersButton.dataset.act = 'eventUsers';
      usersButton.dataset.id = row.id;
      usersButton.textContent = 'users';
      usersButton.addEventListener('click', () => loadEventUsers(row));
      actions.appendChild(usersButton);
      const editButton = document.createElement('button');
      editButton.type = 'button';
      editButton.dataset.act = 'editEvent';
      editButton.dataset.id = row.id;
      editButton.textContent = 'edit';
      editButton.addEventListener('click', () => editEventRow(row));
      actions.appendChild(editButton);
      if (row.status === 1) {
        const startButton = document.createElement('button');
        startButton.type = 'button';
        startButton.dataset.act = 'startEvent';
        startButton.dataset.id = row.id;
        startButton.textContent = 'start';
        startButton.addEventListener('click', () => eventStatus(row, 'start', startButton));
        actions.appendChild(startButton);
        const cancelButton = document.createElement('button');
        cancelButton.type = 'button';
        cancelButton.dataset.act = 'cancelEvent';
        cancelButton.dataset.id = row.id;
        cancelButton.textContent = 'cancel';
        cancelButton.addEventListener('click', () => eventStatus(row, 'cancel', cancelButton));
        actions.appendChild(cancelButton);
      }
      if (row.status === 2) {
        const endButton = document.createElement('button');
        endButton.type = 'button';
        endButton.dataset.act = 'endEvent';
        endButton.dataset.id = row.id;
        endButton.textContent = 'end';
        endButton.addEventListener('click', () => eventStatus(row, 'end', endButton));
        actions.appendChild(endButton);
      }
      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.dataset.act = 'deleteEvent';
      deleteButton.dataset.id = row.id;
      deleteButton.textContent = 'delete';
      deleteButton.addEventListener('click', () => deleteEventRow(row, deleteButton));
      actions.appendChild(deleteButton);
      item.appendChild(main);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  async function copyEventId(id) {
    if (!id) return;
    try {
      await navigator.clipboard.writeText(id);
      setNotice('Event ID copied.');
    } catch (_) {
      setNotice('Copy failed. The ID stays in the panel.', 'bad');
    }
  }

  async function copyEventUserId(id) {
    if (!id) return;
    try {
      await navigator.clipboard.writeText(id);
      setNotice('User ID copied.');
    } catch (_) {
      setNotice('Copy failed. The ID stays in the panel.', 'bad');
    }
  }

  function disarmEvent(button) {
    eventArmed = '';
    if (eventTimer) {
      clearTimeout(eventTimer);
      eventTimer = null;
    }
    const target = button || shell.querySelector('[data-armed="1"][data-act$="Event"]');
    if (target) {
      target.disabled = false;
      if (target.dataset.act === 'cancelEvent') target.textContent = 'cancel';
      else if (target.dataset.act === 'endEvent') target.textContent = 'end';
      else if (target.dataset.act === 'deleteEvent') target.textContent = 'delete';
      delete target.dataset.armed;
    }
  }

  async function loadEvents() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.eventsNote) refs.eventsNote.textContent = 'Add a token in token mode to load events.';
      setNotice('Add a token in token mode to load events.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.eventsNote) refs.eventsNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.eventsNote) refs.eventsNote.textContent = 'Events work in a server channel.';
      setNotice('Events work in a server channel.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadEvents"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const guild = await resolveGuildId('Events work in a server channel.');
      if (!guild.ok) {
        if (refs.eventsNote) refs.eventsNote.textContent = guild.error;
        setNotice(guild.error, 'bad');
        return;
      }
      const result = await API.listGuildScheduledEvents({ guildId: guild.guildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.eventsNote) refs.eventsNote.textContent = result.error || 'Load events failed.';
        setNotice(result.error || 'Load events failed.', 'bad');
        logEntry('err', 'Load events failed: ' + (result.error || 'unknown error'));
        return;
      }
      eventList = result.events;
      eventsLoaded = true;
      paintEvents();
      if (!eventList.length) {
        if (refs.eventsNote) refs.eventsNote.textContent = 'No events found.';
        setNotice('No events found.');
        return;
      }
      if (refs.eventsNote) refs.eventsNote.textContent = eventList.length + (eventList.length === 1 ? ' event loaded.' : ' events loaded.');
      setNotice('Loaded ' + eventList.length + (eventList.length === 1 ? ' event.' : ' events.'));
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · loaded ' + eventList.length + (eventList.length === 1 ? ' event' : ' events'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load events';
      }
    }
  }

  async function createEvent() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.eventsNote) refs.eventsNote.textContent = 'Add a token in token mode to create an event.';
      setNotice('Add a token in token mode to create an event.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.eventsNote) refs.eventsNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.eventsNote) refs.eventsNote.textContent = 'Events work in a server channel.';
      setNotice('Events work in a server channel.', 'bad');
      return;
    }
    const name = field('eventName') ? field('eventName').value.trim() : '';
    const description = field('eventDesc') ? field('eventDesc').value.trim() : '';
    const start = field('eventStart') ? field('eventStart').value.trim() : '';
    const end = field('eventEnd') ? field('eventEnd').value.trim() : '';
    const entityType = field('eventType') ? field('eventType').value : 'voice';
    const channelId = field('eventChannel') ? field('eventChannel').value.trim() : '';
    const location = field('eventLocation') ? field('eventLocation').value.trim() : '';
    const recurrence = eventRecurrenceInput('event');
    const button = shell.querySelector('[data-act="createEvent"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Creating...';
    }
    try {
      const guild = await resolveGuildId('Events work in a server channel.');
      if (!guild.ok) {
        if (refs.eventsNote) refs.eventsNote.textContent = guild.error;
        setNotice(guild.error, 'bad');
        return;
      }
      const result = await API.createGuildScheduledEvent({
        guildId: guild.guildId,
        name,
        description,
        start,
        end,
        entityType,
        channelId,
        location,
        recurrence: recurrence.frequency === 'none' ? undefined : recurrence,
        token: apiState.token,
        origin: apiOrigin(),
      });
      if (!result.ok) {
        if (refs.eventsNote) refs.eventsNote.textContent = result.error || 'Create event failed.';
        setNotice(result.error || 'Create event failed.', 'bad');
        logEntry('err', 'Create event failed: ' + (result.error || 'unknown error'));
        return;
      }
      eventList = eventList.concat([result.event]);
      eventsLoaded = true;
      paintEvents();
      if (field('eventName')) field('eventName').value = '';
      if (field('eventDesc')) field('eventDesc').value = '';
      if (field('eventStart')) field('eventStart').value = '';
      if (field('eventEnd')) field('eventEnd').value = '';
      if (field('eventChannel')) field('eventChannel').value = '';
      if (field('eventLocation')) field('eventLocation').value = '';
      fillEventRecurrence('event', null);
      paintEventsHint();
      const createdText = 'Created event "' + result.event.name + '"' + (result.event.recurrenceText ? ' · ' + result.event.recurrenceText : '') + '.';
      if (refs.eventsNote) refs.eventsNote.textContent = createdText;
      setNotice(createdText);
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · created event "' + result.event.name + '" (' + result.event.id + ')');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'create event';
      }
    }
  }

  async function eventStatus(row, status, button) {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    if (!row || !row.id || !button || button.disabled) return;
    const needsConfirm = status === 'end' || status === 'cancel';
    const key = status + ':' + row.id;
    if (needsConfirm && eventArmed !== key) {
      eventArmed = key;
      button.dataset.armed = '1';
      button.textContent = 'sure?';
      setNotice('Press ' + status + ' again to ' + status + ' event "' + (row.name || row.id) + '".');
      if (eventTimer) clearTimeout(eventTimer);
      eventTimer = setTimeout(() => {
        if (eventArmed === key) disarmEvent(button);
      }, 4000);
      return;
    }
    if (needsConfirm) disarmEvent(button);
    button.disabled = true;
    button.textContent = status === 'start' ? 'Starting...' : status === 'end' ? 'Ending...' : 'Canceling...';
    try {
      const guild = await resolveGuildId('Events work in a server channel.');
      if (!guild.ok) {
        if (refs.eventsNote) refs.eventsNote.textContent = guild.error;
        setNotice(guild.error, 'bad');
        return;
      }
      const result = await API.modifyGuildScheduledEventStatus({ guildId: guild.guildId, eventId: row.id, status, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.eventsNote) refs.eventsNote.textContent = result.error || 'Event update failed.';
        setNotice(result.error || 'Event update failed.', 'bad');
        logEntry('err', 'Event update failed: ' + (result.error || 'unknown error'));
        return;
      }
      const updated = result.event && result.event.id ? result.event : Object.assign({}, row, { status: status === 'start' ? 2 : status === 'end' ? 3 : 4, statusName: status === 'start' ? 'active' : status === 'end' ? 'completed' : 'canceled' });
      eventList = eventList.map((item) => item.id === row.id ? updated : item);
      paintEvents();
      const verb = status === 'start' ? 'Started' : status === 'end' ? 'Ended' : 'Canceled';
      const label = updated.name || row.name || row.id;
      if (refs.eventsNote) refs.eventsNote.textContent = verb + ' event "' + label + '".';
      setNotice(verb + ' event "' + label + '".');
      const channelLabel = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', channelLabel + ' · ' + verb.toLowerCase() + ' event "' + label + '" (' + row.id + ')');
    } finally {
      button.disabled = false;
      button.textContent = status === 'start' ? 'start' : status === 'end' ? 'end' : 'cancel';
      delete button.dataset.armed;
    }
  }

  async function deleteEventRow(row, button) {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    if (!row || !row.id || !button || button.disabled) return;
    const key = 'delete:' + row.id;
    if (eventArmed === key) {
      disarmEvent(button);
      button.disabled = true;
      button.textContent = 'Deleting...';
      try {
        const guild = await resolveGuildId('Events work in a server channel.');
        if (!guild.ok) {
          if (refs.eventsNote) refs.eventsNote.textContent = guild.error;
          setNotice(guild.error, 'bad');
          return;
        }
        const result = await API.deleteGuildScheduledEvent({ guildId: guild.guildId, eventId: row.id, token: apiState.token, origin: apiOrigin() });
        if (!result.ok) {
          if (refs.eventsNote) refs.eventsNote.textContent = result.error || 'Delete event failed.';
          setNotice(result.error || 'Delete event failed.', 'bad');
          logEntry('err', 'Delete event failed: ' + (result.error || 'unknown error'));
          return;
        }
        eventList = eventList.filter((item) => item.id !== row.id);
        if (eventUsersEventId === row.id) {
          eventUsers = [];
          eventUsersEventId = '';
          paintEventUsers();
          if (refs.eventUserNote) refs.eventUserNote.textContent = 'Press users on an event to see who is interested.';
        }
        paintEvents();
        if (refs.eventsNote) refs.eventsNote.textContent = 'Deleted event "' + (row.name || row.id) + '".';
        setNotice('Deleted event "' + (row.name || row.id) + '".');
        const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
        logEntry('ok', label + ' · deleted event "' + (row.name || row.id) + '" (' + row.id + ')');
      } finally {
        button.disabled = false;
        button.textContent = 'delete';
      }
      return;
    }
    eventArmed = key;
    button.dataset.armed = '1';
    button.textContent = 'sure?';
    setNotice('Press delete again to remove event "' + (row.name || row.id) + '".');
    if (eventTimer) clearTimeout(eventTimer);
    eventTimer = setTimeout(() => {
      if (eventArmed === key) disarmEvent(button);
    }, 4000);
  }

  function paintEventUsers() {
    const box = refs.eventUserList;
    if (!box) return;
    const rows = Array.isArray(eventUsers) ? eventUsers : [];
    box.hidden = !rows.length;
    box.textContent = '';
    if (!rows.length) return;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row event-user-row';
      item.dataset.userId = row.id;
      const main = document.createElement('div');
      main.className = 'pin-main event-user-main';
      const who = document.createElement('b');
      who.textContent = '@' + (row.name || row.username || row.id);
      const meta = document.createElement('span');
      meta.textContent = 'ID ' + row.id + (row.username && row.username !== row.name ? ' · @' + row.username : '') + (row.bot ? ' · bot' : '');
      main.appendChild(who);
      main.appendChild(meta);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const copyButton = document.createElement('button');
      copyButton.type = 'button';
      copyButton.dataset.act = 'copyEventUserId';
      copyButton.dataset.id = row.id;
      copyButton.textContent = 'copy';
      copyButton.addEventListener('click', () => copyEventUserId(row.id));
      actions.appendChild(copyButton);
      item.appendChild(main);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  async function loadEventUsers(row) {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    if (!row || !row.id) return;
    const button = shell.querySelector('[data-act="eventUsers"][data-id="' + row.id + '"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const guild = await resolveGuildId('Events work in a server channel.');
      if (!guild.ok) {
        if (refs.eventUserNote) refs.eventUserNote.textContent = guild.error;
        setNotice(guild.error, 'bad');
        return;
      }
      const result = await API.listGuildScheduledEventUsers({ guildId: guild.guildId, eventId: row.id, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.eventUserNote) refs.eventUserNote.textContent = result.error || 'Load event users failed.';
        setNotice(result.error || 'Load event users failed.', 'bad');
        logEntry('err', 'Load event users failed: ' + (result.error || 'unknown error'));
        return;
      }
      eventUsers = result.users;
      eventUsersEventId = row.id;
      paintEventUsers();
      if (!eventUsers.length) {
        if (refs.eventUserNote) refs.eventUserNote.textContent = 'No users interested.';
        setNotice('No users interested.');
        return;
      }
      if (refs.eventUserNote) refs.eventUserNote.textContent = eventUsers.length + (eventUsers.length === 1 ? ' user interested in "' : ' users interested in "') + (row.name || row.id) + '".';
      setNotice('Loaded ' + eventUsers.length + (eventUsers.length === 1 ? ' event user.' : ' event users.'));
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · loaded ' + eventUsers.length + (eventUsers.length === 1 ? ' event user' : ' event users'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'users';
      }
    }
  }

  // Round 134: auto moderation rules. List rules, toggle one on or off, delete
  // one after a second press and create keyword, spam, preset, mention spam or
  // member profile rules.
  function paintAutoModHint() {
    if (!refs.autoModHint) return;
    const name = field('autoModName') ? field('autoModName').value.trim() : '';
    const trigger = field('autoModTrigger') ? field('autoModTrigger').value : 'keyword';
    const action = field('autoModAction') ? field('autoModAction').value : 'block';
    let hint = 'optional · list, create or edit auto mod rules';
    if (name) {
      const short = name.length > 28 ? name.slice(0, 28) + '...' : name;
      hint = 'creates "' + short + '" · ' + trigger + ' · ' + action;
    }
    refs.autoModHint.textContent = hint;
  }

  function paintAutoMod() {
    const box = refs.autoModList;
    if (!box) return;
    const rows = Array.isArray(autoModRules) ? autoModRules : [];
    box.hidden = !rows.length;
    box.textContent = '';
    if (!rows.length) return;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row automod-row';
      item.dataset.ruleId = row.id;
      const main = document.createElement('div');
      main.className = 'pin-main automod-main';
      const name = document.createElement('b');
      name.textContent = row.name || ('rule ' + row.id);
      const meta = document.createElement('span');
      const bits = ['ID ' + row.id, row.triggerName, row.enabled ? 'on' : 'off'];
      if (row.actionText) bits.push(row.actionText);
      meta.textContent = bits.join(' · ');
      const small = document.createElement('small');
      const extra = [];
      if (row.triggerText && row.triggerText !== row.triggerName) extra.push(row.triggerText);
      if (row.exemptRoles.length) extra.push(row.exemptRoles.length + (row.exemptRoles.length === 1 ? ' exempt role' : ' exempt roles'));
      if (row.exemptChannels.length) extra.push(row.exemptChannels.length + (row.exemptChannels.length === 1 ? ' exempt channel' : ' exempt channels'));
      small.textContent = extra.length ? extra.join(' · ') : 'no extra filters';
      main.appendChild(name);
      main.appendChild(meta);
      main.appendChild(small);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const copyButton = document.createElement('button');
      copyButton.type = 'button';
      copyButton.dataset.act = 'copyAutoModId';
      copyButton.dataset.id = row.id;
      copyButton.textContent = 'copy';
      copyButton.addEventListener('click', () => copyAutoModId(row.id));
      actions.appendChild(copyButton);
      const editButton = document.createElement('button');
      editButton.type = 'button';
      editButton.dataset.act = 'editAutoMod';
      editButton.dataset.id = row.id;
      editButton.textContent = 'edit';
      editButton.addEventListener('click', () => editAutoModRow(row));
      actions.appendChild(editButton);
      const toggleButton = document.createElement('button');
      toggleButton.type = 'button';
      toggleButton.dataset.act = 'toggleAutoMod';
      toggleButton.dataset.id = row.id;
      toggleButton.textContent = row.enabled ? 'turn off' : 'turn on';
      toggleButton.addEventListener('click', () => toggleAutoModRule(row, toggleButton));
      actions.appendChild(toggleButton);
      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.dataset.act = 'deleteAutoMod';
      deleteButton.dataset.id = row.id;
      deleteButton.textContent = 'delete';
      deleteButton.addEventListener('click', () => deleteAutoModRule(row, deleteButton));
      actions.appendChild(deleteButton);
      item.appendChild(main);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  async function copyAutoModId(id) {
    if (!id) return;
    try {
      await navigator.clipboard.writeText(id);
      setNotice('Rule ID copied.');
    } catch (_) {
      setNotice('Copy failed. The ID stays in the panel.', 'bad');
    }
  }

  function disarmAutoMod(button) {
    autoModArmed = '';
    if (autoModTimer) {
      clearTimeout(autoModTimer);
      autoModTimer = null;
    }
    const target = button || shell.querySelector('[data-act="deleteAutoMod"][data-armed="1"]');
    if (target) {
      target.disabled = false;
      target.textContent = 'delete';
      delete target.dataset.armed;
    }
  }

  async function loadAutoMod() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.autoModNote) refs.autoModNote.textContent = 'Add a token in token mode to load auto mod rules.';
      setNotice('Add a token in token mode to load auto mod rules.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.autoModNote) refs.autoModNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.autoModNote) refs.autoModNote.textContent = 'Auto mod works in a server channel.';
      setNotice('Auto mod works in a server channel.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadAutoMod"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const guild = await resolveGuildId('Auto mod works in a server channel.');
      if (!guild.ok) {
        if (refs.autoModNote) refs.autoModNote.textContent = guild.error;
        setNotice(guild.error, 'bad');
        return;
      }
      const result = await API.listAutoModRules({ guildId: guild.guildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.autoModNote) refs.autoModNote.textContent = result.error || 'Load auto mod rules failed.';
        setNotice(result.error || 'Load auto mod rules failed.', 'bad');
        logEntry('err', 'Load auto mod rules failed: ' + (result.error || 'unknown error'));
        return;
      }
      autoModRules = result.rules;
      autoModLoaded = true;
      paintAutoMod();
      if (!autoModRules.length) {
        if (refs.autoModNote) refs.autoModNote.textContent = 'No auto mod rules found.';
        setNotice('No auto mod rules found.');
        return;
      }
      if (refs.autoModNote) refs.autoModNote.textContent = autoModRules.length + (autoModRules.length === 1 ? ' rule loaded.' : ' rules loaded.');
      setNotice('Loaded ' + autoModRules.length + (autoModRules.length === 1 ? ' auto mod rule.' : ' auto mod rules.'));
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · loaded ' + autoModRules.length + (autoModRules.length === 1 ? ' auto mod rule' : ' auto mod rules'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load rules';
      }
    }
  }

  async function createAutoModRule() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.autoModNote) refs.autoModNote.textContent = 'Add a token in token mode to create a rule.';
      setNotice('Add a token in token mode to create a rule.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.autoModNote) refs.autoModNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.autoModNote) refs.autoModNote.textContent = 'Auto mod works in a server channel.';
      setNotice('Auto mod works in a server channel.', 'bad');
      return;
    }
    const name = field('autoModName') ? field('autoModName').value.trim() : '';
    const trigger = field('autoModTrigger') ? field('autoModTrigger').value : 'keyword';
    const action = field('autoModAction') ? field('autoModAction').value : 'block';
    const keywords = field('autoModKeywords') ? field('autoModKeywords').value : '';
    const regex = field('autoModRegex') ? field('autoModRegex').value : '';
    const allowList = field('autoModAllow') ? field('autoModAllow').value : '';
    const mentionLimit = field('autoModMention') ? field('autoModMention').value.trim() : '';
    const preset = field('autoModPreset') ? field('autoModPreset').value : 'profanity';
    const alertChannelId = field('autoModAlertChannel') ? field('autoModAlertChannel').value.trim() : '';
    const minutes = field('autoModMinutes') ? field('autoModMinutes').value.trim() : '';
    const customMessage = field('autoModMessage') ? field('autoModMessage').value.trim() : '';
    const exemptRoles = field('autoModExemptRoles') ? field('autoModExemptRoles').value : '';
    const exemptChannels = field('autoModExemptChannels') ? field('autoModExemptChannels').value : '';
    const enabled = field('autoModEnabled') ? field('autoModEnabled').checked : true;
    const button = shell.querySelector('[data-act="createAutoMod"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Creating...';
    }
    try {
      const guild = await resolveGuildId('Auto mod works in a server channel.');
      if (!guild.ok) {
        if (refs.autoModNote) refs.autoModNote.textContent = guild.error;
        setNotice(guild.error, 'bad');
        return;
      }
      const result = await API.createAutoModRule({
        guildId: guild.guildId,
        name,
        trigger,
        action,
        keywords,
        regex,
        allowList,
        mentionLimit,
        preset,
        alertChannelId,
        minutes,
        customMessage,
        exemptRoles,
        exemptChannels,
        enabled,
        token: apiState.token,
        origin: apiOrigin(),
      });
      if (!result.ok) {
        if (refs.autoModNote) refs.autoModNote.textContent = result.error || 'Create rule failed.';
        setNotice(result.error || 'Create rule failed.', 'bad');
        logEntry('err', 'Create auto mod rule failed: ' + (result.error || 'unknown error'));
        return;
      }
      autoModRules = autoModRules.concat([result.rule]);
      autoModLoaded = true;
      paintAutoMod();
      if (field('autoModName')) field('autoModName').value = '';
      if (field('autoModKeywords')) field('autoModKeywords').value = '';
      if (field('autoModRegex')) field('autoModRegex').value = '';
      if (field('autoModAllow')) field('autoModAllow').value = '';
      if (field('autoModAlertChannel')) field('autoModAlertChannel').value = '';
      if (field('autoModMessage')) field('autoModMessage').value = '';
      if (field('autoModExemptRoles')) field('autoModExemptRoles').value = '';
      if (field('autoModExemptChannels')) field('autoModExemptChannels').value = '';
      paintAutoModHint();
      if (refs.autoModNote) refs.autoModNote.textContent = 'Created rule "' + result.rule.name + '".';
      setNotice('Created rule "' + result.rule.name + '".');
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · created auto mod rule "' + result.rule.name + '" (' + result.rule.id + ')');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'create rule';
      }
    }
  }

  async function toggleAutoModRule(row, button) {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    if (!row || !row.id || !button || button.disabled) return;
    button.disabled = true;
    button.textContent = 'Saving...';
    try {
      const guild = await resolveGuildId('Auto mod works in a server channel.');
      if (!guild.ok) {
        if (refs.autoModNote) refs.autoModNote.textContent = guild.error;
        setNotice(guild.error, 'bad');
        return;
      }
      const result = await API.modifyAutoModRule({ guildId: guild.guildId, ruleId: row.id, enabled: !row.enabled, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.autoModNote) refs.autoModNote.textContent = result.error || 'Rule update failed.';
        setNotice(result.error || 'Rule update failed.', 'bad');
        logEntry('err', 'Rule update failed: ' + (result.error || 'unknown error'));
        return;
      }
      const updated = result.rule && result.rule.id ? result.rule : Object.assign({}, row, { enabled: !row.enabled });
      autoModRules = autoModRules.map((item) => item.id === row.id ? updated : item);
      paintAutoMod();
      const verb = updated.enabled ? 'Turned on' : 'Turned off';
      if (refs.autoModNote) refs.autoModNote.textContent = verb + ' rule "' + (updated.name || row.id) + '".';
      setNotice(verb + ' rule "' + (updated.name || row.id) + '".');
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · ' + verb.toLowerCase() + ' auto mod rule "' + (updated.name || row.id) + '" (' + row.id + ')');
    } finally {
      button.disabled = false;
      button.textContent = row.enabled ? 'turn off' : 'turn on';
    }
  }

  async function deleteAutoModRule(row, button) {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    if (!row || !row.id || !button || button.disabled) return;
    const key = 'delete:' + row.id;
    if (autoModArmed === key) {
      disarmAutoMod(button);
      button.disabled = true;
      button.textContent = 'Deleting...';
      try {
        const guild = await resolveGuildId('Auto mod works in a server channel.');
        if (!guild.ok) {
          if (refs.autoModNote) refs.autoModNote.textContent = guild.error;
          setNotice(guild.error, 'bad');
          return;
        }
        const result = await API.deleteAutoModRule({ guildId: guild.guildId, ruleId: row.id, token: apiState.token, origin: apiOrigin() });
        if (!result.ok) {
          if (refs.autoModNote) refs.autoModNote.textContent = result.error || 'Delete rule failed.';
          setNotice(result.error || 'Delete rule failed.', 'bad');
          logEntry('err', 'Delete auto mod rule failed: ' + (result.error || 'unknown error'));
          return;
        }
        autoModRules = autoModRules.filter((item) => item.id !== row.id);
        paintAutoMod();
        if (refs.autoModNote) refs.autoModNote.textContent = 'Deleted rule "' + (row.name || row.id) + '".';
        setNotice('Deleted rule "' + (row.name || row.id) + '".');
        const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
        logEntry('ok', label + ' · deleted auto mod rule "' + (row.name || row.id) + '" (' + row.id + ')');
      } finally {
        button.disabled = false;
        button.textContent = 'delete';
      }
      return;
    }
    autoModArmed = key;
    button.dataset.armed = '1';
    button.textContent = 'sure?';
    setNotice('Press delete again to remove rule "' + (row.name || row.id) + '".');
    if (autoModTimer) clearTimeout(autoModTimer);
    autoModTimer = setTimeout(() => {
      if (autoModArmed === key) disarmAutoMod(button);
    }, 4000);
  }

  // Round 134: create and delete guild channels.
  function paintChannelsHint() {
    if (!refs.channelsHint) return;
    const name = field('channelNewName') ? field('channelNewName').value.trim() : '';
    const type = field('channelNewType') ? field('channelNewType').value : 'text';
    let hint = 'optional · create or delete a channel';
    if (name) {
      const short = name.length > 28 ? name.slice(0, 28) + '...' : name;
      hint = 'creates #' + short + ' · ' + type;
    }
    refs.channelsHint.textContent = hint;
  }

  function paintChannelResult() {
    const row = refs.channelResult;
    if (!row) return;
    const data = channelResult;
    row.hidden = !data;
    if (!data) return;
    if (refs.channelResultName) refs.channelResultName.textContent = '#' + (data.name || data.id);
    if (refs.channelResultMeta) refs.channelResultMeta.textContent = 'ID ' + data.id + ' · ' + (data.typeName || 'channel');
  }

  async function copyChannelId() {
    if (!channelResult || !channelResult.id) return;
    try {
      await navigator.clipboard.writeText(channelResult.id);
      setNotice('Channel ID copied.');
    } catch (_) {
      setNotice('Copy failed. The ID stays in the panel.', 'bad');
    }
  }

  function disarmChannelDelete(button) {
    channelDeleteArmed = '';
    if (channelDeleteTimer) {
      clearTimeout(channelDeleteTimer);
      channelDeleteTimer = null;
    }
    const target = button || shell.querySelector('[data-act="deleteChannel"][data-armed="1"]');
    if (target) {
      target.disabled = false;
      target.textContent = 'delete channel';
      delete target.dataset.armed;
    }
  }

  async function createChannel() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.channelsNote) refs.channelsNote.textContent = 'Add a token in token mode to create a channel.';
      setNotice('Add a token in token mode to create a channel.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.channelsNote) refs.channelsNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.channelsNote) refs.channelsNote.textContent = 'Channels work in a server channel.';
      setNotice('Channels work in a server channel.', 'bad');
      return;
    }
    const name = field('channelNewName') ? field('channelNewName').value.trim() : '';
    const type = field('channelNewType') ? field('channelNewType').value : 'text';
    const topic = field('channelNewTopic') ? field('channelNewTopic').value.trim() : '';
    const parentId = field('channelNewParent') ? field('channelNewParent').value.trim() : '';
    const slowmode = field('channelNewSlow') ? field('channelNewSlow').value.trim() : '0';
    const nsfw = field('channelNewNsfw') ? field('channelNewNsfw').checked : false;
    const userLimit = field('channelNewUserLimit') ? field('channelNewUserLimit').value.trim() : '0';
    const button = shell.querySelector('[data-act="createChannel"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Creating...';
    }
    try {
      const guild = await resolveGuildId('Channels work in a server channel.');
      if (!guild.ok) {
        if (refs.channelsNote) refs.channelsNote.textContent = guild.error;
        setNotice(guild.error, 'bad');
        return;
      }
      const result = await API.createGuildChannel({
        guildId: guild.guildId,
        name,
        type,
        topic,
        parentId,
        slowmode,
        nsfw,
        userLimit,
        token: apiState.token,
        origin: apiOrigin(),
      });
      if (!result.ok) {
        if (refs.channelsNote) refs.channelsNote.textContent = result.error || 'Create channel failed.';
        setNotice(result.error || 'Create channel failed.', 'bad');
        logEntry('err', 'Create channel failed: ' + (result.error || 'unknown error'));
        return;
      }
      channelResult = result.channel;
      paintChannelResult();
      if (field('channelNewName')) field('channelNewName').value = '';
      if (field('channelNewTopic')) field('channelNewTopic').value = '';
      if (field('channelNewParent')) field('channelNewParent').value = '';
      if (field('channelNewSlow')) field('channelNewSlow').value = '0';
      if (field('channelNewNsfw')) field('channelNewNsfw').checked = false;
      if (field('channelNewUserLimit')) field('channelNewUserLimit').value = '0';
      paintChannelsHint();
      if (refs.channelsNote) refs.channelsNote.textContent = 'Created #' + result.channel.name + ' (' + result.channel.id + ').';
      setNotice('Created #' + result.channel.name + '.');
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · created channel #' + result.channel.name + ' (' + result.channel.id + ')');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'create channel';
      }
    }
  }

  async function deleteChannelAction() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    const raw = field('channelDeleteId') ? field('channelDeleteId').value.trim() : '';
    const targetId = raw || API.channelId(apiState.channelId);
    if (!targetId) {
      if (refs.channelsNote) refs.channelsNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (!API.channelId(targetId)) {
      if (refs.channelsNote) refs.channelsNote.textContent = 'Channel ID must be 15 to 22 digits.';
      setNotice('Channel ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const reason = field('channelDeleteReason') ? field('channelDeleteReason').value.trim() : '';
    if (reason.length > 512) {
      if (refs.channelsNote) refs.channelsNote.textContent = 'Reason must be 512 characters or less.';
      setNotice('Reason must be 512 characters or less.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="deleteChannel"]');
    if (!button || button.disabled) return;
    const key = 'delete:' + targetId;
    if (channelDeleteArmed !== key) {
      channelDeleteArmed = key;
      button.dataset.armed = '1';
      button.textContent = 'sure?';
      setNotice('Press delete channel again to remove channel ' + targetId + '.');
      if (channelDeleteTimer) clearTimeout(channelDeleteTimer);
      channelDeleteTimer = setTimeout(() => {
        if (channelDeleteArmed === key) disarmChannelDelete(button);
      }, 4000);
      return;
    }
    disarmChannelDelete(button);
    button.disabled = true;
    button.textContent = 'Deleting...';
    try {
      const result = await API.deleteChannel({ channelId: targetId, reason, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.channelsNote) refs.channelsNote.textContent = result.error || 'Delete channel failed.';
        setNotice(result.error || 'Delete channel failed.', 'bad');
        logEntry('err', 'Delete channel failed: ' + (result.error || 'unknown error'));
        return;
      }
      if (channelResult && channelResult.id === targetId) {
        channelResult = null;
        paintChannelResult();
      }
      if (field('channelDeleteId')) field('channelDeleteId').value = '';
      if (field('channelDeleteReason')) field('channelDeleteReason').value = '';
      if (refs.channelsNote) refs.channelsNote.textContent = 'Deleted channel ' + targetId + '.';
      setNotice('Deleted channel ' + targetId + '.');
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · deleted channel ' + targetId);
    } finally {
      button.disabled = false;
      button.textContent = 'delete channel';
      delete button.dataset.armed;
    }
  }

  // Round 134: guild soundboard sounds. List sounds, add one from a small mp3
  // or ogg file, delete one after a second press and list default sounds.
  function paintSoundboardHint() {
    if (!refs.soundboardHint) return;
    const name = field('soundName') ? field('soundName').value.trim() : '';
    let hint = 'optional · list, add, send or edit sounds';
    if (name) {
      const short = name.length > 28 ? name.slice(0, 28) + '...' : name;
      hint = 'adds "' + short + '"';
    }
    refs.soundboardHint.textContent = hint;
  }

  function paintSoundFileNote() {
    if (!refs.soundFileNote) return;
    if (!soundFileData) {
      refs.soundFileNote.textContent = 'Pick an mp3 or ogg file up to 512 KB.';
      return;
    }
    const kb = Math.max(1, Math.round(soundFileData.bytes / 1024));
    refs.soundFileNote.textContent = soundFileData.name + ' · ' + kb + ' KB ready.';
  }

  function soundEmojiText(row) {
    if (row.emojiName) return row.emojiName;
    if (row.emojiId) return 'emoji ' + row.emojiId;
    return '';
  }

  function paintSounds() {
    const box = refs.soundList;
    if (!box) return;
    const rows = Array.isArray(soundList) ? soundList : [];
    box.hidden = !rows.length;
    box.textContent = '';
    if (!rows.length) return;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row sound-row';
      item.dataset.soundId = row.id;
      const main = document.createElement('div');
      main.className = 'pin-main sound-main';
      const name = document.createElement('b');
      const emoji = soundEmojiText(row);
      name.textContent = (emoji ? emoji + ' ' : '') + (row.name || ('sound ' + row.id));
      const meta = document.createElement('span');
      const bits = ['ID ' + row.id, 'volume ' + row.volumePercent + '%', row.available ? 'ready' : 'unavailable'];
      if (row.userName) bits.push('by @' + row.userName);
      meta.textContent = bits.join(' · ');
      const small = document.createElement('small');
      small.textContent = row.available ? 'can play in voice channels' : 'needs more server boosts';
      main.appendChild(name);
      main.appendChild(meta);
      main.appendChild(small);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const copyButton = document.createElement('button');
      copyButton.type = 'button';
      copyButton.dataset.act = 'copySoundId';
      copyButton.dataset.id = row.id;
      copyButton.textContent = 'copy';
      copyButton.addEventListener('click', () => copySoundId(row.id));
      actions.appendChild(copyButton);
      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.dataset.act = 'deleteSound';
      deleteButton.dataset.id = row.id;
      deleteButton.textContent = 'delete';
      deleteButton.addEventListener('click', () => deleteSoundRow(row, deleteButton));
      actions.appendChild(deleteButton);
      item.appendChild(main);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  function paintDefaultSounds() {
    const box = refs.defaultSoundList;
    if (!box) return;
    const rows = Array.isArray(defaultSoundList) ? defaultSoundList : [];
    box.hidden = !rows.length;
    box.textContent = '';
    if (!rows.length) return;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row sound-row default-sound-row';
      item.dataset.soundId = row.id;
      const main = document.createElement('div');
      main.className = 'pin-main sound-main';
      const name = document.createElement('b');
      const emoji = soundEmojiText(row);
      name.textContent = (emoji ? emoji + ' ' : '') + (row.name || ('sound ' + row.id));
      const meta = document.createElement('span');
      meta.textContent = 'default · volume ' + row.volumePercent + '%';
      main.appendChild(name);
      main.appendChild(meta);
      item.appendChild(main);
      box.appendChild(item);
    }
  }

  async function copySoundId(id) {
    if (!id) return;
    try {
      await navigator.clipboard.writeText(id);
      setNotice('Sound ID copied.');
    } catch (_) {
      setNotice('Copy failed. The ID stays in the panel.', 'bad');
    }
  }

  function disarmSoundDelete(button) {
    soundDeleteArmed = '';
    if (soundDeleteTimer) {
      clearTimeout(soundDeleteTimer);
      soundDeleteTimer = null;
    }
    const target = button || shell.querySelector('[data-act="deleteSound"][data-armed="1"]');
    if (target) {
      target.disabled = false;
      target.textContent = 'delete';
      delete target.dataset.armed;
    }
  }

  function readSoundFile(file) {
    if (!file) {
      soundFileData = null;
      paintSoundFileNote();
      return;
    }
    const name = String(file.name || 'sound');
    const lower = name.toLowerCase();
    const type = String(file.type || '').toLowerCase();
    const okType = type === 'audio/mpeg' || type === 'audio/mp3' || type === 'audio/ogg' || /\.(mp3|ogg)$/.test(lower);
    if (!okType) {
      soundFileData = null;
      paintSoundFileNote();
      if (refs.soundFileNote) refs.soundFileNote.textContent = 'Pick an mp3 or ogg file.';
      setNotice('Pick an mp3 or ogg file.', 'bad');
      return;
    }
    if (file.size > API.SOUND_MAX_BYTES) {
      soundFileData = null;
      paintSoundFileNote();
      if (refs.soundFileNote) refs.soundFileNote.textContent = 'Sound file must be 512 KB or less.';
      setNotice('Sound file must be 512 KB or less.', 'bad');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      let dataUri = String(reader.result || '');
      if (!/^data:audio\/(mpeg|mp3|ogg);base64,/.test(dataUri)) {
        const comma = dataUri.indexOf(',');
        if (comma === -1) {
          soundFileData = null;
          paintSoundFileNote();
          if (refs.soundFileNote) refs.soundFileNote.textContent = 'Could not read that file.';
          setNotice('Could not read that file.', 'bad');
          return;
        }
        const mime = /\.ogg$/.test(lower) ? 'audio/ogg' : 'audio/mpeg';
        dataUri = 'data:' + mime + ';base64,' + dataUri.slice(comma + 1);
      }
      soundFileData = { name, bytes: file.size, dataUri };
      paintSoundFileNote();
      setNotice('Sound file ready.');
    };
    reader.onerror = () => {
      soundFileData = null;
      paintSoundFileNote();
      if (refs.soundFileNote) refs.soundFileNote.textContent = 'Could not read that file.';
      setNotice('Could not read that file.', 'bad');
    };
    reader.readAsDataURL(file);
  }

  async function loadSounds() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.soundboardNote) refs.soundboardNote.textContent = 'Add a token in token mode to load sounds.';
      setNotice('Add a token in token mode to load sounds.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.soundboardNote) refs.soundboardNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.soundboardNote) refs.soundboardNote.textContent = 'Soundboard works in a server channel.';
      setNotice('Soundboard works in a server channel.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadSounds"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const guild = await resolveGuildId('Soundboard works in a server channel.');
      if (!guild.ok) {
        if (refs.soundboardNote) refs.soundboardNote.textContent = guild.error;
        setNotice(guild.error, 'bad');
        return;
      }
      const result = await API.listGuildSoundboardSounds({ guildId: guild.guildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.soundboardNote) refs.soundboardNote.textContent = result.error || 'Load sounds failed.';
        setNotice(result.error || 'Load sounds failed.', 'bad');
        logEntry('err', 'Load sounds failed: ' + (result.error || 'unknown error'));
        return;
      }
      soundList = result.sounds;
      soundsLoaded = true;
      paintSounds();
      if (!soundList.length) {
        if (refs.soundboardNote) refs.soundboardNote.textContent = 'No sounds found.';
        setNotice('No sounds found.');
        return;
      }
      if (refs.soundboardNote) refs.soundboardNote.textContent = soundList.length + (soundList.length === 1 ? ' sound loaded.' : ' sounds loaded.');
      setNotice('Loaded ' + soundList.length + (soundList.length === 1 ? ' sound.' : ' sounds.'));
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · loaded ' + soundList.length + (soundList.length === 1 ? ' sound' : ' sounds'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load sounds';
      }
    }
  }

  async function loadDefaultSounds() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.soundboardNote) refs.soundboardNote.textContent = 'Add a token in token mode to load default sounds.';
      setNotice('Add a token in token mode to load default sounds.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadDefaultSounds"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.listDefaultSoundboardSounds({ token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.soundboardNote) refs.soundboardNote.textContent = result.error || 'Load default sounds failed.';
        setNotice(result.error || 'Load default sounds failed.', 'bad');
        logEntry('err', 'Load default sounds failed: ' + (result.error || 'unknown error'));
        return;
      }
      defaultSoundList = result.sounds;
      defaultSoundsLoaded = true;
      paintDefaultSounds();
      if (!defaultSoundList.length) {
        if (refs.soundboardNote) refs.soundboardNote.textContent = 'No default sounds found.';
        setNotice('No default sounds found.');
        return;
      }
      if (refs.soundboardNote) refs.soundboardNote.textContent = defaultSoundList.length + (defaultSoundList.length === 1 ? ' default sound loaded.' : ' default sounds loaded.');
      setNotice('Loaded ' + defaultSoundList.length + (defaultSoundList.length === 1 ? ' default sound.' : ' default sounds.'));
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · loaded ' + defaultSoundList.length + (defaultSoundList.length === 1 ? ' default sound' : ' default sounds'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'default sounds';
      }
    }
  }

  async function addSound() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.soundboardNote) refs.soundboardNote.textContent = 'Add a token in token mode to add a sound.';
      setNotice('Add a token in token mode to add a sound.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.soundboardNote) refs.soundboardNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.soundboardNote) refs.soundboardNote.textContent = 'Soundboard works in a server channel.';
      setNotice('Soundboard works in a server channel.', 'bad');
      return;
    }
    const name = field('soundName') ? field('soundName').value.trim() : '';
    if (name.length < 2 || name.length > 32) {
      if (refs.soundboardNote) refs.soundboardNote.textContent = 'Sound name must be 2 to 32 characters.';
      setNotice('Sound name must be 2 to 32 characters.', 'bad');
      return;
    }
    if (!soundFileData) {
      if (refs.soundboardNote) refs.soundboardNote.textContent = 'Pick an mp3 or ogg file first.';
      setNotice('Pick an mp3 or ogg file first.', 'bad');
      return;
    }
    const volumeRaw = field('soundVolume') ? field('soundVolume').value.trim() : '100';
    const volumePercent = volumeRaw === '' ? 100 : Number(volumeRaw);
    if (!Number.isInteger(volumePercent) || volumePercent < 0 || volumePercent > 100) {
      if (refs.soundboardNote) refs.soundboardNote.textContent = 'Volume must be 0 to 100.';
      setNotice('Volume must be 0 to 100.', 'bad');
      return;
    }
    const emoji = field('soundEmoji') ? field('soundEmoji').value.trim() : '';
    const button = shell.querySelector('[data-act="addSound"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Adding...';
    }
    try {
      const guild = await resolveGuildId('Soundboard works in a server channel.');
      if (!guild.ok) {
        if (refs.soundboardNote) refs.soundboardNote.textContent = guild.error;
        setNotice(guild.error, 'bad');
        return;
      }
      const result = await API.createGuildSoundboardSound({
        guildId: guild.guildId,
        name,
        sound: soundFileData.dataUri,
        volume: volumePercent / 100,
        emoji,
        token: apiState.token,
        origin: apiOrigin(),
      });
      if (!result.ok) {
        if (refs.soundboardNote) refs.soundboardNote.textContent = result.error || 'Add sound failed.';
        setNotice(result.error || 'Add sound failed.', 'bad');
        logEntry('err', 'Add sound failed: ' + (result.error || 'unknown error'));
        return;
      }
      soundList = soundList.concat([result.sound]);
      soundsLoaded = true;
      paintSounds();
      if (field('soundName')) field('soundName').value = '';
      if (field('soundEmoji')) field('soundEmoji').value = '';
      if (field('soundFile')) field('soundFile').value = '';
      soundFileData = null;
      paintSoundboardHint();
      paintSoundFileNote();
      if (refs.soundboardNote) refs.soundboardNote.textContent = 'Added sound "' + result.sound.name + '".';
      setNotice('Added sound "' + result.sound.name + '".');
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · added soundboard sound "' + result.sound.name + '" (' + result.sound.id + ')');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'add sound';
      }
    }
  }

  async function deleteSoundRow(row, button) {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    if (!row || !row.id || !button || button.disabled) return;
    const key = 'delete:' + row.id;
    if (soundDeleteArmed === key) {
      disarmSoundDelete(button);
      button.disabled = true;
      button.textContent = 'Deleting...';
      try {
        const guild = await resolveGuildId('Soundboard works in a server channel.');
        if (!guild.ok) {
          if (refs.soundboardNote) refs.soundboardNote.textContent = guild.error;
          setNotice(guild.error, 'bad');
          return;
        }
        const result = await API.deleteGuildSoundboardSound({ guildId: guild.guildId, soundId: row.id, token: apiState.token, origin: apiOrigin() });
        if (!result.ok) {
          if (refs.soundboardNote) refs.soundboardNote.textContent = result.error || 'Delete sound failed.';
          setNotice(result.error || 'Delete sound failed.', 'bad');
          logEntry('err', 'Delete sound failed: ' + (result.error || 'unknown error'));
          return;
        }
        soundList = soundList.filter((item) => item.id !== row.id);
        paintSounds();
        if (refs.soundboardNote) refs.soundboardNote.textContent = 'Deleted sound "' + (row.name || row.id) + '".';
        setNotice('Deleted sound "' + (row.name || row.id) + '".');
        const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
        logEntry('ok', label + ' · deleted soundboard sound "' + (row.name || row.id) + '" (' + row.id + ')');
      } finally {
        button.disabled = false;
        button.textContent = 'delete';
      }
      return;
    }
    soundDeleteArmed = key;
    button.dataset.armed = '1';
    button.textContent = 'sure?';
    setNotice('Press delete again to remove sound "' + (row.name || row.id) + '".');
    if (soundDeleteTimer) clearTimeout(soundDeleteTimer);
    soundDeleteTimer = setTimeout(() => {
      if (soundDeleteArmed === key) disarmSoundDelete(button);
    }, 4000);
  }

  // Round 134: guild welcome screen. Load the text and channels, then save
  // them. The enabled switch is sent only when the user flips it because the
  // GET reply does not say if the welcome screen is on.
  function paintWelcomeHint() {
    if (!refs.welcomeHint) return;
    const desc = field('welcomeDesc') ? field('welcomeDesc').value.trim() : '';
    const lines = field('welcomeChannels') ? field('welcomeChannels').value.trim() : '';
    let hint = 'optional · welcome screen text and channels';
    if (desc || lines) {
      const count = lines ? lines.split(/\n+/).filter((line) => line.trim()).length : 0;
      const bits = [];
      if (desc) bits.push('text ' + desc.length + ' chars');
      if (count) bits.push(count + (count === 1 ? ' channel' : ' channels'));
      hint = 'saves welcome screen · ' + bits.join(' · ');
    }
    refs.welcomeHint.textContent = hint;
  }

  async function loadWelcome() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.welcomeNote) refs.welcomeNote.textContent = 'Add a token in token mode to load the welcome screen.';
      setNotice('Add a token in token mode to load the welcome screen.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.welcomeNote) refs.welcomeNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.welcomeNote) refs.welcomeNote.textContent = 'Welcome screen works in a server channel.';
      setNotice('Welcome screen works in a server channel.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadWelcome"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const guild = await resolveGuildId('Welcome screen works in a server channel.');
      if (!guild.ok) {
        if (refs.welcomeNote) refs.welcomeNote.textContent = guild.error;
        setNotice(guild.error, 'bad');
        return;
      }
      const result = await API.getGuildWelcomeScreen({ guildId: guild.guildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.welcomeNote) refs.welcomeNote.textContent = result.error || 'Load welcome screen failed.';
        setNotice(result.error || 'Load welcome screen failed.', 'bad');
        logEntry('err', 'Load welcome screen failed: ' + (result.error || 'unknown error'));
        return;
      }
      welcomeScreen = result.screen;
      welcomeLoaded = true;
      welcomeEnabledTouched = false;
      if (field('welcomeDesc')) field('welcomeDesc').value = welcomeScreen.description;
      if (field('welcomeChannels')) field('welcomeChannels').value = API.welcomeChannelLines(welcomeScreen.channels);
      if (field('welcomeEnabled')) field('welcomeEnabled').checked = false;
      paintWelcomeHint();
      const hasData = Boolean(welcomeScreen.description || welcomeScreen.channels.length);
      if (refs.welcomeNote) refs.welcomeNote.textContent = hasData ? 'Loaded welcome screen.' : 'No welcome screen set yet.';
      setNotice(hasData ? 'Loaded welcome screen.' : 'No welcome screen set yet.');
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · loaded welcome screen');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load welcome';
      }
    }
  }

  async function saveWelcome() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.welcomeNote) refs.welcomeNote.textContent = 'Add a token in token mode to save the welcome screen.';
      setNotice('Add a token in token mode to save the welcome screen.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.welcomeNote) refs.welcomeNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    if (apiChannel && apiChannel.direct) {
      if (refs.welcomeNote) refs.welcomeNote.textContent = 'Welcome screen works in a server channel.';
      setNotice('Welcome screen works in a server channel.', 'bad');
      return;
    }
    const description = field('welcomeDesc') ? field('welcomeDesc').value.trim() : '';
    if (description.length > API.WELCOME_DESCRIPTION_MAX) {
      if (refs.welcomeNote) refs.welcomeNote.textContent = 'Description must be 140 characters or less.';
      setNotice('Description must be 140 characters or less.', 'bad');
      return;
    }
    const lines = field('welcomeChannels') ? field('welcomeChannels').value : '';
    const parsed = API.parseWelcomeChannelLines(lines);
    if (!parsed.ok) {
      if (refs.welcomeNote) refs.welcomeNote.textContent = parsed.error;
      setNotice(parsed.error, 'bad');
      return;
    }
    const enabledTouched = welcomeEnabledTouched;
    const enabled = field('welcomeEnabled') ? field('welcomeEnabled').checked : false;
    const button = shell.querySelector('[data-act="saveWelcome"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }
    try {
      const guild = await resolveGuildId('Welcome screen works in a server channel.');
      if (!guild.ok) {
        if (refs.welcomeNote) refs.welcomeNote.textContent = guild.error;
        setNotice(guild.error, 'bad');
        return;
      }
      const options = {
        guildId: guild.guildId,
        description,
        channels: parsed.channels,
        token: apiState.token,
        origin: apiOrigin(),
      };
      if (enabledTouched) options.enabled = enabled;
      const result = await API.modifyGuildWelcomeScreen(options);
      if (!result.ok) {
        if (refs.welcomeNote) refs.welcomeNote.textContent = result.error || 'Save welcome screen failed.';
        setNotice(result.error || 'Save welcome screen failed.', 'bad');
        logEntry('err', 'Save welcome screen failed: ' + (result.error || 'unknown error'));
        return;
      }
      welcomeScreen = result.screen;
      welcomeLoaded = true;
      welcomeEnabledTouched = false;
      if (field('welcomeDesc')) field('welcomeDesc').value = welcomeScreen.description;
      if (field('welcomeChannels')) field('welcomeChannels').value = API.welcomeChannelLines(welcomeScreen.channels);
      paintWelcomeHint();
      if (refs.welcomeNote) refs.welcomeNote.textContent = 'Saved welcome screen.';
      setNotice('Saved welcome screen.');
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · saved welcome screen');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'save welcome';
      }
    }
  }

  // Round 135: server settings, widget, onboarding, integrations, stage,
  // voice, role edit, member edit, channel overwrites and channel move.
  function channelLogLabel() {
    if (apiChannel && apiChannel.name) return '#' + apiChannel.name;
    return API.channelId(apiState.channelId) ? 'channel ' + API.channelId(apiState.channelId) : 'panel';
  }

  async function serverGuild(noteEl, tokenMessage, serverMessage) {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      const text = 'Add a token in token mode to ' + tokenMessage + '.';
      if (noteEl) noteEl.textContent = text;
      setNotice(text, 'bad');
      return null;
    }
    if (!API.channelId(apiState.channelId)) {
      if (noteEl) noteEl.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return null;
    }
    if (apiChannel && apiChannel.direct) {
      if (noteEl) noteEl.textContent = serverMessage;
      setNotice(serverMessage, 'bad');
      return null;
    }
    const guild = await resolveGuildId(serverMessage);
    if (!guild.ok) {
      if (noteEl) noteEl.textContent = guild.error;
      setNotice(guild.error, 'bad');
      return null;
    }
    return guild.guildId;
  }

  function paintServerHint() {
    if (!refs.serverHint) return;
    const name = field('serverName') ? field('serverName').value.trim() : '';
    refs.serverHint.textContent = name ? 'saves server · ' + name : 'optional · server info and settings';
  }

  function paintServer() {
    const box = refs.serverList;
    if (!box) return;
    box.textContent = '';
    const info = serverInfo;
    if (!info || !info.id) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const rows = [];
    const addRow = (title, meta, small) => {
      const row = document.createElement('div');
      row.className = 'pin-row server-row';
      const main = document.createElement('div');
      main.className = 'pin-main server-main';
      if (title) {
        const b = document.createElement('b');
        b.textContent = title;
        main.appendChild(b);
      }
      if (meta) {
        const span = document.createElement('span');
        span.textContent = meta;
        main.appendChild(span);
      }
      if (small) {
        const note = document.createElement('small');
        note.textContent = small;
        main.appendChild(note);
      }
      row.appendChild(main);
      rows.push(row);
    };
    addRow(info.name || 'server', 'ID ' + info.id + ' · owner ' + (info.ownerId || 'unknown'));
    addRow(info.memberCount + ' members · ' + info.presenceCount + ' online', 'verification ' + info.verificationName + ' · boost tier ' + info.premiumTier + ' · ' + info.boostCount + (info.boostCount === 1 ? ' boost' : ' boosts'));
    const extra = [];
    if (info.preferredLocale) extra.push('locale ' + info.preferredLocale);
    if (info.mfaLevel) extra.push('mfa ' + (info.mfaLevel === 1 ? 'elevated' : 'level ' + info.mfaLevel));
    const nsfwNames = { 1: 'explicit', 2: 'safe', 3: 'age restricted' };
    if (info.nsfwLevel && nsfwNames[info.nsfwLevel]) extra.push('nsfw ' + nsfwNames[info.nsfwLevel]);
    if (info.maxMembers) extra.push('max ' + info.maxMembers + ' members');
    if (info.maxVideoChannelUsers) extra.push('video ' + info.maxVideoChannelUsers);
    if (info.maxStageVideoChannelUsers) extra.push('stage video ' + info.maxStageVideoChannelUsers);
    if (info.systemChannelFlags) extra.push('system flags ' + info.systemChannelFlags);
    if (extra.length) addRow('', '', extra.join(' · '));
    if (info.features.length) addRow('', '', 'features: ' + info.features.join(', '));
    if (info.description) addRow('', '', info.description);
    const incidents = info.incidents || {};
    if (incidents.invitesDisabledUntil || incidents.dmsDisabledUntil) {
      const bits = [];
      if (incidents.invitesDisabledUntil) bits.push('invites off until ' + incidents.invitesDisabledUntil);
      if (incidents.dmsDisabledUntil) bits.push('dms off until ' + incidents.dmsDisabledUntil);
      addRow('', '', bits.join(' · '));
    }
    for (const row of rows) box.appendChild(row);
  }

  function paintServerPreview() {
    const box = refs.serverPreviewList;
    if (!box) return;
    box.textContent = '';
    const info = previewInfo;
    if (!info || !info.id) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const row = document.createElement('div');
    row.className = 'pin-row server-row';
    const main = document.createElement('div');
    main.className = 'pin-main server-main';
    const title = document.createElement('b');
    title.textContent = info.name || 'server preview';
    const meta = document.createElement('span');
    meta.textContent = info.memberCount + ' members · ' + info.presenceCount + ' online · ' + info.emojiCount + ' emojis · ' + info.stickerCount + ' stickers';
    main.appendChild(title);
    main.appendChild(meta);
    if (info.features.length) {
      const feat = document.createElement('small');
      feat.textContent = 'features: ' + info.features.join(', ');
      main.appendChild(feat);
    }
    if (info.description) {
      const desc = document.createElement('small');
      desc.textContent = info.description;
      main.appendChild(desc);
    }
    row.appendChild(main);
    box.appendChild(row);
  }

  function paintVanity() {
    const row = refs.vanityRow;
    if (!row) return;
    const info = vanityInfo;
    if (!info) {
      row.hidden = true;
      return;
    }
    row.hidden = false;
    if (refs.vanityCode) refs.vanityCode.textContent = info.code ? 'discord.gg/' + info.code : 'no vanity URL';
    if (refs.vanityMeta) refs.vanityMeta.textContent = info.code ? info.uses + (info.uses === 1 ? ' use' : ' uses') : 'Set a vanity URL in server settings first.';
  }

  async function loadServer() {
    const guildId = await serverGuild(refs.serverNote, 'load the server info', 'Server settings work in a server channel.');
    if (!guildId) return;
    const button = shell.querySelector('[data-act="loadServer"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getGuild({ guildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.serverNote) refs.serverNote.textContent = result.error || 'Load server failed.';
        setNotice(result.error || 'Load server failed.', 'bad');
        logEntry('err', 'Load server failed: ' + (result.error || 'unknown error'));
        return;
      }
      serverInfo = result.guild;
      serverLoaded = true;
      if (field('serverName')) field('serverName').value = serverInfo.name;
      if (field('serverDesc')) field('serverDesc').value = serverInfo.description;
      if (field('serverVerification')) field('serverVerification').value = String(serverInfo.verificationLevel);
      if (field('serverNotifications')) field('serverNotifications').value = String(serverInfo.notifications);
      if (field('serverFilter')) field('serverFilter').value = String(serverInfo.contentFilter);
      if (field('serverAfkTimeout')) field('serverAfkTimeout').value = String(serverInfo.afkTimeout);
      if (field('serverAfkChannel')) field('serverAfkChannel').value = serverInfo.afkChannelId;
      if (field('serverSystemChannel')) field('serverSystemChannel').value = serverInfo.systemChannelId;
      if (field('serverRulesChannel')) field('serverRulesChannel').value = serverInfo.rulesChannelId;
      if (field('serverUpdatesChannel')) field('serverUpdatesChannel').value = serverInfo.publicUpdatesChannelId;
      if (field('serverSafetyChannel')) field('serverSafetyChannel').value = serverInfo.safetyAlertsChannelId;
      if (field('serverBoostBar')) field('serverBoostBar').checked = serverInfo.boostBar;
      paintServer();
      paintServerHint();
      const text = 'Loaded server "' + (serverInfo.name || guildId) + '".';
      if (refs.serverNote) refs.serverNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · loaded server info');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load server';
      }
    }
  }

  async function saveServer() {
    const guildId = await serverGuild(refs.serverNote, 'save the server', 'Server settings work in a server channel.');
    if (!guildId) return;
    if (!serverLoaded) {
      if (refs.serverNote) refs.serverNote.textContent = 'Load the server first.';
      setNotice('Load the server first.', 'bad');
      return;
    }
    const name = field('serverName') ? field('serverName').value.trim() : '';
    if (name.length < API.GUILD_NAME_MIN || name.length > API.GUILD_NAME_MAX) {
      if (refs.serverNote) refs.serverNote.textContent = 'Server name must be 2 to 100 characters.';
      setNotice('Server name must be 2 to 100 characters.', 'bad');
      return;
    }
    const description = field('serverDesc') ? field('serverDesc').value.trim() : '';
    if (description.length > API.GUILD_DESCRIPTION_MAX) {
      if (refs.serverNote) refs.serverNote.textContent = 'Description must be 120 characters or less.';
      setNotice('Description must be 120 characters or less.', 'bad');
      return;
    }
    const reason = field('serverReason') ? field('serverReason').value.trim() : '';
    if (reason.length > 512) {
      if (refs.serverNote) refs.serverNote.textContent = 'Reason must be 512 characters or less.';
      setNotice('Reason must be 512 characters or less.', 'bad');
      return;
    }
    const options = {
      guildId,
      name,
      description,
      verificationLevel: Number(field('serverVerification') ? field('serverVerification').value : 0),
      notifications: Number(field('serverNotifications') ? field('serverNotifications').value : 0),
      contentFilter: Number(field('serverFilter') ? field('serverFilter').value : 0),
      afkTimeout: Number(field('serverAfkTimeout') ? field('serverAfkTimeout').value : 300),
      afkChannelId: field('serverAfkChannel') ? field('serverAfkChannel').value.trim() : '',
      systemChannelId: field('serverSystemChannel') ? field('serverSystemChannel').value.trim() : '',
      rulesChannelId: field('serverRulesChannel') ? field('serverRulesChannel').value.trim() : '',
      publicUpdatesChannelId: field('serverUpdatesChannel') ? field('serverUpdatesChannel').value.trim() : '',
      safetyAlertsChannelId: field('serverSafetyChannel') ? field('serverSafetyChannel').value.trim() : '',
      boostBar: field('serverBoostBar') ? field('serverBoostBar').checked : false,
      reason,
      token: apiState.token,
      origin: apiOrigin(),
    };
    const button = shell.querySelector('[data-act="saveServer"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }
    try {
      const result = await API.modifyGuild(options);
      if (!result.ok) {
        if (refs.serverNote) refs.serverNote.textContent = result.error || 'Save server failed.';
        setNotice(result.error || 'Save server failed.', 'bad');
        logEntry('err', 'Save server failed: ' + (result.error || 'unknown error'));
        return;
      }
      serverInfo = result.guild;
      serverLoaded = true;
      paintServer();
      paintServerHint();
      const text = 'Saved server "' + (serverInfo.name || guildId) + '".';
      if (refs.serverNote) refs.serverNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · saved server settings');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'save server';
      }
    }
  }

  async function loadPreview() {
    const guildId = await serverGuild(refs.serverNote, 'load the server preview', 'Server settings work in a server channel.');
    if (!guildId) return;
    const button = shell.querySelector('[data-act="loadPreview"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getGuildPreview({ guildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.serverNote) refs.serverNote.textContent = result.error || 'Load preview failed.';
        setNotice(result.error || 'Load preview failed.', 'bad');
        logEntry('err', 'Load preview failed: ' + (result.error || 'unknown error'));
        return;
      }
      previewInfo = result.preview;
      paintServerPreview();
      const text = 'Loaded preview for "' + (previewInfo.name || guildId) + '".';
      if (refs.serverNote) refs.serverNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · loaded server preview');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load preview';
      }
    }
  }

  async function loadVanity() {
    const guildId = await serverGuild(refs.serverNote, 'load the vanity URL', 'Server settings work in a server channel.');
    if (!guildId) return;
    const button = shell.querySelector('[data-act="loadVanity"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getGuildVanityUrl({ guildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.serverNote) refs.serverNote.textContent = result.error || 'Load vanity URL failed.';
        setNotice(result.error || 'Load vanity URL failed.', 'bad');
        logEntry('err', 'Load vanity URL failed: ' + (result.error || 'unknown error'));
        return;
      }
      vanityInfo = { code: result.code, uses: result.uses, url: result.url };
      paintVanity();
      const text = result.code ? 'Vanity URL: discord.gg/' + result.code + ' · ' + result.uses + (result.uses === 1 ? ' use.' : ' uses.') : 'No vanity URL set.';
      if (refs.serverNote) refs.serverNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · loaded vanity URL');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load vanity';
      }
    }
  }

  async function copyVanity() {
    if (!vanityInfo || !vanityInfo.url) {
      if (refs.serverNote) refs.serverNote.textContent = 'Load a vanity URL first.';
      setNotice('Load a vanity URL first.', 'bad');
      return;
    }
    try {
      await navigator.clipboard.writeText(vanityInfo.url);
      setNotice('Vanity link copied.');
    } catch (_) {
      setNotice('Copy failed. The link stays in the panel.', 'bad');
    }
  }

  async function applyIncidents() {
    const guildId = await serverGuild(refs.serverNote, 'change incident actions', 'Server settings work in a server channel.');
    if (!guildId) return;
    const invitesRaw = field('incidentInvites') ? field('incidentInvites').value.trim() : '';
    const dmsRaw = field('incidentDms') ? field('incidentDms').value.trim() : '';
    const invites = invitesRaw === '' ? 0 : Number(invitesRaw);
    const dms = dmsRaw === '' ? 0 : Number(dmsRaw);
    if (!Number.isInteger(invites) || invites < 0 || invites > API.INCIDENT_MAX_MINUTES) {
      if (refs.incidentNote) refs.incidentNote.textContent = 'Invites off must be 0 to 1440 minutes.';
      setNotice('Invites off must be 0 to 1440 minutes.', 'bad');
      return;
    }
    if (!Number.isInteger(dms) || dms < 0 || dms > API.INCIDENT_MAX_MINUTES) {
      if (refs.incidentNote) refs.incidentNote.textContent = 'DMs off must be 0 to 1440 minutes.';
      setNotice('DMs off must be 0 to 1440 minutes.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="applyIncidents"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Working...';
    }
    try {
      const result = await API.modifyGuildIncidentActions({ guildId, invitesMinutes: invites, dmsMinutes: dms, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.incidentNote) refs.incidentNote.textContent = result.error || 'Incident actions failed.';
        setNotice(result.error || 'Incident actions failed.', 'bad');
        logEntry('err', 'Incident actions failed: ' + (result.error || 'unknown error'));
        return;
      }
      if (serverInfo) {
        serverInfo.incidents = result.incidents;
        paintServer();
      }
      const bits = [];
      if (result.incidents.invitesDisabledUntil) bits.push('invites off until ' + result.incidents.invitesDisabledUntil);
      if (result.incidents.dmsDisabledUntil) bits.push('dms off until ' + result.incidents.dmsDisabledUntil);
      const text = bits.length ? bits.join(' · ') : 'Incident locks cleared.';
      if (refs.incidentNote) refs.incidentNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · ' + text.toLowerCase());
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'apply incidents';
      }
    }
  }

  function paintWidgetHint() {
    if (!refs.widgetHint) return;
    const channel = field('widgetChannel') ? field('widgetChannel').value.trim() : '';
    refs.widgetHint.textContent = channel ? 'saves widget · channel ' + channel : 'optional · server widget and invite';
  }

  function paintWidget() {
    const box = refs.widgetList;
    if (!box) return;
    box.textContent = '';
    const info = widgetInfo;
    if (!info || !info.id) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const row1 = document.createElement('div');
    row1.className = 'pin-row widget-row';
    const main1 = document.createElement('div');
    main1.className = 'pin-main widget-main';
    const title = document.createElement('b');
    title.textContent = info.name || 'widget';
    const meta = document.createElement('span');
    meta.textContent = info.presenceCount + ' online · ' + info.channels.length + (info.channels.length === 1 ? ' voice channel' : ' voice channels') + ' · ' + info.members.length + (info.members.length === 1 ? ' member' : ' members');
    main1.appendChild(title);
    main1.appendChild(meta);
    row1.appendChild(main1);
    if (info.instantInvite) {
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.dataset.act = 'copyWidgetInvite';
      copy.textContent = 'copy invite';
      copy.addEventListener('click', copyWidgetInvite);
      row1.appendChild(copy);
    }
    box.appendChild(row1);
    if (info.channels.length) {
      const row2 = document.createElement('div');
      row2.className = 'pin-row widget-row';
      const main2 = document.createElement('div');
      main2.className = 'pin-main widget-main';
      const ch = document.createElement('small');
      ch.textContent = 'channels: ' + info.channels.map((item) => item.name || item.id).join(', ');
      main2.appendChild(ch);
      row2.appendChild(main2);
      box.appendChild(row2);
    }
    if (info.members.length) {
      const row3 = document.createElement('div');
      row3.className = 'pin-row widget-row';
      const main3 = document.createElement('div');
      main3.className = 'pin-main widget-main';
      const mem = document.createElement('small');
      mem.textContent = 'online: ' + info.members.slice(0, 10).map((item) => item.username || item.id).join(', ') + (info.members.length > 10 ? ' +' + (info.members.length - 10) + ' more' : '');
      main3.appendChild(mem);
      row3.appendChild(main3);
      box.appendChild(row3);
    }
  }

  async function copyWidgetInvite() {
    if (!widgetInfo || !widgetInfo.instantInvite) {
      setNotice('Load the widget json first.', 'bad');
      return;
    }
    try {
      await navigator.clipboard.writeText(widgetInfo.instantInvite);
      setNotice('Widget invite copied.');
    } catch (_) {
      setNotice('Copy failed. The invite stays in the panel.', 'bad');
    }
  }

  async function loadWidget() {
    const guildId = await serverGuild(refs.widgetNote, 'load the widget', 'Widget settings work in a server channel.');
    if (!guildId) return;
    const button = shell.querySelector('[data-act="loadWidget"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getGuildWidget({ guildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.widgetNote) refs.widgetNote.textContent = result.error || 'Load widget failed.';
        setNotice(result.error || 'Load widget failed.', 'bad');
        logEntry('err', 'Load widget failed: ' + (result.error || 'unknown error'));
        return;
      }
      widgetSettings = result.widget;
      if (field('widgetEnabled')) field('widgetEnabled').checked = widgetSettings.enabled;
      if (field('widgetChannel')) field('widgetChannel').value = widgetSettings.channelId;
      paintWidgetHint();
      const text = 'Widget is ' + (widgetSettings.enabled ? 'on' : 'off') + (widgetSettings.channelId ? ' · invite channel ' + widgetSettings.channelId : '') + '.';
      if (refs.widgetNote) refs.widgetNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · loaded widget settings');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load widget';
      }
    }
  }

  async function saveWidget() {
    const guildId = await serverGuild(refs.widgetNote, 'save the widget', 'Widget settings work in a server channel.');
    if (!guildId) return;
    const enabled = field('widgetEnabled') ? field('widgetEnabled').checked : false;
    const channelId = field('widgetChannel') ? field('widgetChannel').value.trim() : '';
    if (channelId && channelId !== 'none' && !API.channelId(channelId)) {
      if (refs.widgetNote) refs.widgetNote.textContent = 'Widget channel ID must be 15 to 22 digits.';
      setNotice('Widget channel ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="saveWidget"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }
    try {
      const result = await API.modifyGuildWidget({ guildId, enabled, channelId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.widgetNote) refs.widgetNote.textContent = result.error || 'Save widget failed.';
        setNotice(result.error || 'Save widget failed.', 'bad');
        logEntry('err', 'Save widget failed: ' + (result.error || 'unknown error'));
        return;
      }
      widgetSettings = result.widget;
      if (field('widgetEnabled')) field('widgetEnabled').checked = widgetSettings.enabled;
      if (field('widgetChannel')) field('widgetChannel').value = widgetSettings.channelId;
      paintWidgetHint();
      const text = 'Saved widget: ' + (widgetSettings.enabled ? 'on' : 'off') + (widgetSettings.channelId ? ' · invite channel ' + widgetSettings.channelId : '') + '.';
      if (refs.widgetNote) refs.widgetNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · saved widget settings');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'save widget';
      }
    }
  }

  async function loadWidgetJson() {
    const guildId = await serverGuild(refs.widgetNote, 'load the widget json', 'Widget settings work in a server channel.');
    if (!guildId) return;
    const button = shell.querySelector('[data-act="loadWidgetJson"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getGuildWidgetJson({ guildId, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.widgetNote) refs.widgetNote.textContent = result.error || 'Load widget json failed.';
        setNotice(result.error || 'Load widget json failed.', 'bad');
        logEntry('err', 'Load widget json failed: ' + (result.error || 'unknown error'));
        return;
      }
      widgetInfo = result.widget;
      paintWidget();
      const text = 'Widget: ' + widgetInfo.presenceCount + ' online · ' + widgetInfo.channels.length + (widgetInfo.channels.length === 1 ? ' voice channel.' : ' voice channels.');
      if (refs.widgetNote) refs.widgetNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · loaded widget json');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load widget json';
      }
    }
  }

  async function widgetGuildId(noteEl) {
    if (serverInfo && serverInfo.id) return serverInfo.id;
    if (apiChannel && apiChannel.guildId) return apiChannel.guildId;
    return await serverGuild(noteEl, 'copy the widget image link', 'Widget settings work in a server channel.');
  }

  async function copyWidgetImage() {
    const guildId = await widgetGuildId(refs.widgetImageNote);
    if (!guildId) return;
    const style = field('widgetStyle') ? field('widgetStyle').value : 'shield';
    let url;
    try {
      url = API.guildWidgetImageUrl(guildId, style, apiOrigin());
    } catch (error) {
      if (refs.widgetImageNote) refs.widgetImageNote.textContent = error.message;
      setNotice(error.message, 'bad');
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      if (refs.widgetImageNote) refs.widgetImageNote.textContent = 'Copied ' + style + ' image link.';
      setNotice('Widget image link copied.');
    } catch (_) {
      setNotice('Copy failed. The link stays in the panel.', 'bad');
    }
  }

  async function showWidgetImage() {
    const guildId = await widgetGuildId(refs.widgetImageNote);
    if (!guildId) return;
    const style = field('widgetStyle') ? field('widgetStyle').value : 'shield';
    let url;
    try {
      url = API.guildWidgetImageUrl(guildId, style, apiOrigin());
    } catch (error) {
      if (refs.widgetImageNote) refs.widgetImageNote.textContent = error.message;
      setNotice(error.message, 'bad');
      return;
    }
    const img = refs.widgetImage;
    if (!img) return;
    img.hidden = false;
    img.dataset.style = style;
    img.src = url;
    if (refs.widgetImageNote) refs.widgetImageNote.textContent = 'Loading ' + style + ' image...';
    setNotice('Loading widget image.');
  }

  function paintOnboardingHint() {
    if (!refs.onboardingHint) return;
    let hint = 'optional · new member onboarding';
    if (onboardingLoaded) {
      const on = field('onboardingEnabled') ? field('onboardingEnabled').checked : false;
      const mode = field('onboardingMode') && field('onboardingMode').value === '1' ? 'advanced' : 'default';
      hint = 'saves onboarding · ' + (on ? 'on' : 'off') + ' · ' + mode;
    }
    refs.onboardingHint.textContent = hint;
  }

  function paintOnboarding() {
    const box = refs.onboardingList;
    if (!box) return;
    box.textContent = '';
    const info = onboardingInfo;
    if (!info) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const row1 = document.createElement('div');
    row1.className = 'pin-row onboarding-row';
    const main1 = document.createElement('div');
    main1.className = 'pin-main onboarding-main';
    const title = document.createElement('b');
    title.textContent = 'onboarding ' + (info.enabled ? 'on' : 'off') + ' · ' + info.modeName;
    const meta = document.createElement('span');
    meta.textContent = info.defaultChannelIds.length + (info.defaultChannelIds.length === 1 ? ' default channel' : ' default channels') + ' · ' + info.prompts.length + (info.prompts.length === 1 ? ' prompt' : ' prompts');
    main1.appendChild(title);
    main1.appendChild(meta);
    row1.appendChild(main1);
    box.appendChild(row1);
    for (const prompt of info.prompts) {
      const row = document.createElement('div');
      row.className = 'pin-row onboarding-row';
      const main = document.createElement('div');
      main.className = 'pin-main onboarding-main';
      const name = document.createElement('b');
      name.textContent = prompt.title || 'prompt';
      const bits = [prompt.typeName];
      if (prompt.required) bits.push('required');
      if (prompt.singleSelect) bits.push('single pick');
      if (!prompt.inOnboarding) bits.push('not in flow');
      bits.push(prompt.options.length + (prompt.options.length === 1 ? ' option' : ' options'));
      const line = document.createElement('span');
      line.textContent = bits.join(' · ');
      main.appendChild(name);
      main.appendChild(line);
      for (const opt of prompt.options) {
        const small = document.createElement('small');
        const parts = [opt.title || 'option'];
        if (opt.roleIds.length) parts.push('roles: ' + opt.roleIds.join(', '));
        if (opt.channelIds.length) parts.push('channels: ' + opt.channelIds.join(', '));
        if (opt.emojiName) parts.push('emoji: ' + opt.emojiName);
        else if (opt.emojiId) parts.push('emoji: ' + opt.emojiId);
        small.textContent = parts.join(' · ');
        main.appendChild(small);
      }
      row.appendChild(main);
      box.appendChild(row);
    }
  }

  async function loadOnboarding() {
    const guildId = await serverGuild(refs.onboardingNote, 'load onboarding', 'Onboarding works in a server channel.');
    if (!guildId) return;
    const button = shell.querySelector('[data-act="loadOnboarding"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getGuildOnboarding({ guildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.onboardingNote) refs.onboardingNote.textContent = result.error || 'Load onboarding failed.';
        setNotice(result.error || 'Load onboarding failed.', 'bad');
        logEntry('err', 'Load onboarding failed: ' + (result.error || 'unknown error'));
        return;
      }
      onboardingInfo = result.onboarding;
      onboardingLoaded = true;
      if (field('onboardingEnabled')) field('onboardingEnabled').checked = onboardingInfo.enabled;
      if (field('onboardingMode')) field('onboardingMode').value = String(onboardingInfo.mode);
      if (field('onboardingChannels')) field('onboardingChannels').value = onboardingInfo.defaultChannelIds.join(', ');
      paintOnboarding();
      paintOnboardingHint();
      const text = 'Loaded onboarding: ' + (onboardingInfo.enabled ? 'on' : 'off') + ' · ' + onboardingInfo.modeName + ' · ' + onboardingInfo.prompts.length + (onboardingInfo.prompts.length === 1 ? ' prompt.' : ' prompts.');
      if (refs.onboardingNote) refs.onboardingNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · loaded onboarding');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load onboarding';
      }
    }
  }

  async function saveOnboarding() {
    const guildId = await serverGuild(refs.onboardingNote, 'save onboarding', 'Onboarding works in a server channel.');
    if (!guildId) return;
    if (!onboardingLoaded || !onboardingInfo) {
      if (refs.onboardingNote) refs.onboardingNote.textContent = 'Load onboarding first.';
      setNotice('Load onboarding first.', 'bad');
      return;
    }
    const channelsRaw = field('onboardingChannels') ? field('onboardingChannels').value.trim() : '';
    const parsed = API.parseIdList(channelsRaw, 100);
    if (!parsed.ok) {
      const text = parsed.error === 'max' ? 'Use up to 100 default channels.' : 'Default channel IDs must be 15 to 22 digits.';
      if (refs.onboardingNote) refs.onboardingNote.textContent = text;
      setNotice(text, 'bad');
      return;
    }
    const enabled = field('onboardingEnabled') ? field('onboardingEnabled').checked : false;
    const mode = Number(field('onboardingMode') ? field('onboardingMode').value : 0);
    const button = shell.querySelector('[data-act="saveOnboarding"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }
    try {
      const result = await API.modifyGuildOnboarding({
        guildId,
        enabled,
        mode,
        defaultChannelIds: parsed.ids,
        prompts: onboardingInfo.rawPrompts,
        token: apiState.token,
        origin: apiOrigin(),
      });
      if (!result.ok) {
        if (refs.onboardingNote) refs.onboardingNote.textContent = result.error || 'Save onboarding failed.';
        setNotice(result.error || 'Save onboarding failed.', 'bad');
        logEntry('err', 'Save onboarding failed: ' + (result.error || 'unknown error'));
        return;
      }
      onboardingInfo = result.onboarding;
      onboardingLoaded = true;
      if (field('onboardingEnabled')) field('onboardingEnabled').checked = onboardingInfo.enabled;
      if (field('onboardingMode')) field('onboardingMode').value = String(onboardingInfo.mode);
      if (field('onboardingChannels')) field('onboardingChannels').value = onboardingInfo.defaultChannelIds.join(', ');
      paintOnboarding();
      paintOnboardingHint();
      const text = 'Saved onboarding: ' + (onboardingInfo.enabled ? 'on' : 'off') + ' · ' + onboardingInfo.modeName + '.';
      if (refs.onboardingNote) refs.onboardingNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · saved onboarding');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'save onboarding';
      }
    }
  }

  function paintIntegrations() {
    const box = refs.integrationList;
    if (!box) return;
    box.textContent = '';
    const rows = Array.isArray(integrationList) ? integrationList : [];
    if (!rows.length) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row integration-row';
      const main = document.createElement('div');
      main.className = 'pin-main integration-main';
      const name = document.createElement('b');
      name.textContent = row.name || row.applicationName || row.id;
      const meta = document.createElement('span');
      const bits = [row.type || 'integration', row.enabled ? 'on' : 'off'];
      if (row.accountName) bits.push('account ' + row.accountName);
      if (row.syncing) bits.push('syncing');
      if (row.subscriberCount) bits.push(row.subscriberCount + (row.subscriberCount === 1 ? ' subscriber' : ' subscribers'));
      meta.textContent = bits.join(' · ');
      const small = document.createElement('small');
      small.textContent = 'ID ' + row.id + (row.applicationName ? ' · app ' + row.applicationName : '');
      main.appendChild(name);
      main.appendChild(meta);
      main.appendChild(small);
      item.appendChild(main);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.dataset.act = 'copyIntegrationId';
      copy.textContent = 'copy';
      copy.addEventListener('click', () => copyIntegrationId(row.id));
      actions.appendChild(copy);
      const del = document.createElement('button');
      del.type = 'button';
      del.dataset.act = 'deleteIntegration';
      del.textContent = 'delete';
      del.addEventListener('click', () => deleteIntegration(row, del));
      actions.appendChild(del);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  async function copyIntegrationId(id) {
    if (!id) return;
    try {
      await navigator.clipboard.writeText(id);
      setNotice('Integration ID copied.');
    } catch (_) {
      setNotice('Copy failed. The ID stays in the panel.', 'bad');
    }
  }

  function disarmIntegration(button) {
    integrationArmed = '';
    if (integrationTimer) {
      clearTimeout(integrationTimer);
      integrationTimer = null;
    }
    const target = button || shell.querySelector('[data-act="deleteIntegration"][data-armed="1"]');
    if (target) {
      delete target.dataset.armed;
      target.textContent = 'delete';
    }
  }

  async function deleteIntegration(row, button) {
    const key = row.id;
    if (integrationArmed === key) {
      disarmIntegration(button);
      const guildId = await serverGuild(refs.integrationsNote, 'delete an integration', 'Integrations work in a server channel.');
      if (!guildId) return;
      const reason = field('integrationReason') ? field('integrationReason').value.trim() : '';
      if (reason.length > 512) {
        if (refs.integrationsNote) refs.integrationsNote.textContent = 'Reason must be 512 characters or less.';
        setNotice('Reason must be 512 characters or less.', 'bad');
        return;
      }
      if (button) {
        button.disabled = true;
        button.textContent = 'Deleting...';
      }
      try {
        const result = await API.deleteGuildIntegration({ guildId, integrationId: row.id, reason, token: apiState.token, origin: apiOrigin() });
        if (!result.ok) {
          if (refs.integrationsNote) refs.integrationsNote.textContent = result.error || 'Delete integration failed.';
          setNotice(result.error || 'Delete integration failed.', 'bad');
          logEntry('err', 'Delete integration failed: ' + (result.error || 'unknown error'));
          return;
        }
        integrationList = integrationList.filter((item) => item.id !== row.id);
        paintIntegrations();
        const text = 'Deleted integration "' + (row.name || row.id) + '".';
        if (refs.integrationsNote) refs.integrationsNote.textContent = text;
        setNotice(text);
        logEntry('ok', channelLogLabel() + ' · deleted integration ' + row.id);
      } finally {
        if (button) {
          button.disabled = false;
          button.textContent = 'delete';
        }
      }
      return;
    }
    integrationArmed = key;
    if (button) {
      button.dataset.armed = '1';
      button.textContent = 'sure?';
    }
    setNotice('Press delete again to remove integration "' + (row.name || row.id) + '".');
    if (integrationTimer) clearTimeout(integrationTimer);
    integrationTimer = setTimeout(() => {
      if (integrationArmed === key) disarmIntegration(button);
    }, 4000);
  }

  async function loadIntegrations() {
    const guildId = await serverGuild(refs.integrationsNote, 'load integrations', 'Integrations work in a server channel.');
    if (!guildId) return;
    const button = shell.querySelector('[data-act="loadIntegrations"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.listGuildIntegrations({ guildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.integrationsNote) refs.integrationsNote.textContent = result.error || 'Load integrations failed.';
        setNotice(result.error || 'Load integrations failed.', 'bad');
        logEntry('err', 'Load integrations failed: ' + (result.error || 'unknown error'));
        return;
      }
      integrationList = result.integrations;
      integrationsLoaded = true;
      paintIntegrations();
      const text = integrationList.length ? 'Loaded ' + integrationList.length + (integrationList.length === 1 ? ' integration.' : ' integrations.') : 'No integrations found.';
      if (refs.integrationsNote) refs.integrationsNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · loaded ' + integrationList.length + (integrationList.length === 1 ? ' integration' : ' integrations'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load integrations';
      }
    }
  }

  function paintStageHint() {
    if (!refs.stageHint) return;
    const topic = field('stageTopic') ? field('stageTopic').value.trim() : '';
    const channel = field('stageChannel') ? field('stageChannel').value.trim() : '';
    let hint = 'optional · start or edit a stage';
    if (topic) hint = 'stage · ' + topic;
    else if (channel) hint = 'stage · channel ' + channel;
    refs.stageHint.textContent = hint;
  }

  function paintStage() {
    const box = refs.stageList;
    if (!box) return;
    box.textContent = '';
    const info = stageInfo;
    if (!info || !info.id) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const row = document.createElement('div');
    row.className = 'pin-row stage-row';
    const main = document.createElement('div');
    main.className = 'pin-main stage-main';
    const title = document.createElement('b');
    title.textContent = info.topic || 'stage';
    const meta = document.createElement('span');
    meta.textContent = 'ID ' + info.id + ' · channel ' + info.channelId + ' · ' + info.privacyName;
    main.appendChild(title);
    main.appendChild(meta);
    if (info.guildScheduledEventId) {
      const small = document.createElement('small');
      small.textContent = 'event ' + info.guildScheduledEventId;
      main.appendChild(small);
    }
    row.appendChild(main);
    box.appendChild(row);
  }

  function stageChannelValue() {
    const raw = field('stageChannel') ? field('stageChannel').value.trim() : '';
    return raw || (apiState.channelId || '');
  }

  async function getStage() {
    const guildId = await serverGuild(refs.stageNote, 'get the stage', 'Stage works in a server channel.');
    if (!guildId) return;
    const channelId = stageChannelValue();
    if (!API.channelId(channelId)) {
      if (refs.stageNote) refs.stageNote.textContent = 'Channel ID must be 15 to 22 digits.';
      setNotice('Channel ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="getStage"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getStageInstance({ channelId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.stageNote) refs.stageNote.textContent = result.error || 'Get stage failed.';
        setNotice(result.error || 'Get stage failed.', 'bad');
        logEntry('err', 'Get stage failed: ' + (result.error || 'unknown error'));
        return;
      }
      stageInfo = result.stage;
      paintStage();
      const text = 'Stage: ' + (stageInfo.topic || 'no topic') + ' · ' + stageInfo.privacyName + '.';
      if (refs.stageNote) refs.stageNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · loaded stage');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'get stage';
      }
    }
  }

  async function startStage() {
    const guildId = await serverGuild(refs.stageNote, 'start a stage', 'Stage works in a server channel.');
    if (!guildId) return;
    const channelId = stageChannelValue();
    if (!API.channelId(channelId)) {
      if (refs.stageNote) refs.stageNote.textContent = 'Channel ID must be 15 to 22 digits.';
      setNotice('Channel ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const topic = field('stageTopic') ? field('stageTopic').value.trim() : '';
    if (!topic) {
      if (refs.stageNote) refs.stageNote.textContent = 'Add a stage topic.';
      setNotice('Add a stage topic.', 'bad');
      return;
    }
    if (topic.length > 120) {
      if (refs.stageNote) refs.stageNote.textContent = 'Stage topic must be 1 to 120 characters.';
      setNotice('Stage topic must be 1 to 120 characters.', 'bad');
      return;
    }
    const eventId = field('stageEvent') ? field('stageEvent').value.trim() : '';
    if (eventId && !API.messageId(eventId)) {
      if (refs.stageNote) refs.stageNote.textContent = 'Event ID must be 15 to 22 digits.';
      setNotice('Event ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const reason = field('stageReason') ? field('stageReason').value.trim() : '';
    if (reason.length > 512) {
      if (refs.stageNote) refs.stageNote.textContent = 'Reason must be 512 characters or less.';
      setNotice('Reason must be 512 characters or less.', 'bad');
      return;
    }
    const privacy = field('stagePrivacy') ? field('stagePrivacy').value : 'guild';
    const notify = field('stageNotify') ? field('stageNotify').checked : false;
    const button = shell.querySelector('[data-act="startStage"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Starting...';
    }
    try {
      const result = await API.createStageInstance({ channelId, topic, privacy, eventId, sendStartNotification: notify, reason, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.stageNote) refs.stageNote.textContent = result.error || 'Start stage failed.';
        setNotice(result.error || 'Start stage failed.', 'bad');
        logEntry('err', 'Start stage failed: ' + (result.error || 'unknown error'));
        return;
      }
      stageInfo = result.stage;
      paintStage();
      const text = 'Started stage "' + (stageInfo.topic || topic) + '".';
      if (refs.stageNote) refs.stageNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · started stage in channel ' + channelId);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'start stage';
      }
    }
  }

  async function updateStage() {
    const guildId = await serverGuild(refs.stageNote, 'update the stage', 'Stage works in a server channel.');
    if (!guildId) return;
    const channelId = stageChannelValue();
    if (!API.channelId(channelId)) {
      if (refs.stageNote) refs.stageNote.textContent = 'Channel ID must be 15 to 22 digits.';
      setNotice('Channel ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const topic = field('stageTopic') ? field('stageTopic').value.trim() : '';
    if (!topic) {
      if (refs.stageNote) refs.stageNote.textContent = 'Add a stage topic.';
      setNotice('Add a stage topic.', 'bad');
      return;
    }
    if (topic.length > 120) {
      if (refs.stageNote) refs.stageNote.textContent = 'Stage topic must be 1 to 120 characters.';
      setNotice('Stage topic must be 1 to 120 characters.', 'bad');
      return;
    }
    const reason = field('stageReason') ? field('stageReason').value.trim() : '';
    if (reason.length > 512) {
      if (refs.stageNote) refs.stageNote.textContent = 'Reason must be 512 characters or less.';
      setNotice('Reason must be 512 characters or less.', 'bad');
      return;
    }
    const privacy = field('stagePrivacy') ? field('stagePrivacy').value : 'guild';
    const button = shell.querySelector('[data-act="updateStage"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }
    try {
      const result = await API.modifyStageInstance({ channelId, topic, privacy, reason, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.stageNote) refs.stageNote.textContent = result.error || 'Update stage failed.';
        setNotice(result.error || 'Update stage failed.', 'bad');
        logEntry('err', 'Update stage failed: ' + (result.error || 'unknown error'));
        return;
      }
      stageInfo = result.stage;
      paintStage();
      const text = 'Updated stage "' + (stageInfo.topic || topic) + '".';
      if (refs.stageNote) refs.stageNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · updated stage in channel ' + channelId);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'update stage';
      }
    }
  }

  function disarmStage(button) {
    stageArmed = '';
    if (stageTimer) {
      clearTimeout(stageTimer);
      stageTimer = null;
    }
    const target = button || shell.querySelector('[data-act="endStage"][data-armed="1"]');
    if (target) {
      delete target.dataset.armed;
      target.textContent = 'end stage';
    }
  }

  async function endStage() {
    const button = shell.querySelector('[data-act="endStage"]');
    const channelId = stageChannelValue();
    if (!API.channelId(channelId)) {
      if (refs.stageNote) refs.stageNote.textContent = 'Channel ID must be 15 to 22 digits.';
      setNotice('Channel ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const key = channelId;
    if (stageArmed === key) {
      disarmStage(button);
      const guildId = await serverGuild(refs.stageNote, 'end the stage', 'Stage works in a server channel.');
      if (!guildId) return;
      const reason = field('stageReason') ? field('stageReason').value.trim() : '';
      if (reason.length > 512) {
        if (refs.stageNote) refs.stageNote.textContent = 'Reason must be 512 characters or less.';
        setNotice('Reason must be 512 characters or less.', 'bad');
        return;
      }
      if (button) {
        button.disabled = true;
        button.textContent = 'Ending...';
      }
      try {
        const result = await API.deleteStageInstance({ channelId, reason, token: apiState.token, origin: apiOrigin() });
        if (!result.ok) {
          if (refs.stageNote) refs.stageNote.textContent = result.error || 'End stage failed.';
          setNotice(result.error || 'End stage failed.', 'bad');
          logEntry('err', 'End stage failed: ' + (result.error || 'unknown error'));
          return;
        }
        stageInfo = null;
        paintStage();
        const text = 'Ended stage in channel ' + channelId + '.';
        if (refs.stageNote) refs.stageNote.textContent = text;
        setNotice(text);
        logEntry('ok', channelLogLabel() + ' · ended stage in channel ' + channelId);
      } finally {
        if (button) {
          button.disabled = false;
          button.textContent = 'end stage';
        }
      }
      return;
    }
    stageArmed = key;
    if (button) {
      button.dataset.armed = '1';
      button.textContent = 'sure?';
    }
    setNotice('Press end stage again to end the stage in channel ' + channelId + '.');
    if (stageTimer) clearTimeout(stageTimer);
    stageTimer = setTimeout(() => {
      if (stageArmed === key) disarmStage(button);
    }, 4000);
  }

  function paintRegions() {
    const box = refs.regionList;
    if (!box) return;
    box.textContent = '';
    const rows = Array.isArray(regionList) ? regionList : [];
    if (!rows.length) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row region-row';
      const main = document.createElement('div');
      main.className = 'pin-main region-main';
      const name = document.createElement('b');
      name.textContent = row.name || row.id;
      const meta = document.createElement('span');
      const bits = [row.id];
      if (row.optimal) bits.push('best');
      if (row.deprecated) bits.push('deprecated');
      if (row.custom) bits.push('custom');
      meta.textContent = bits.join(' · ');
      main.appendChild(name);
      main.appendChild(meta);
      item.appendChild(main);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.dataset.act = 'copyRegionId';
      copy.textContent = 'copy';
      copy.addEventListener('click', () => copyRegionId(row.id));
      actions.appendChild(copy);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  async function copyRegionId(id) {
    if (!id) return;
    try {
      await navigator.clipboard.writeText(id);
      setNotice('Region ID copied.');
    } catch (_) {
      setNotice('Copy failed. The ID stays in the panel.', 'bad');
    }
  }

  async function loadRegions() {
    const guildId = await serverGuild(refs.voiceNote, 'load voice regions', 'Voice works in a server channel.');
    if (!guildId) return;
    const button = shell.querySelector('[data-act="loadRegions"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.listGuildVoiceRegions({ guildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.voiceNote) refs.voiceNote.textContent = result.error || 'Load regions failed.';
        setNotice(result.error || 'Load regions failed.', 'bad');
        logEntry('err', 'Load regions failed: ' + (result.error || 'unknown error'));
        return;
      }
      regionList = result.regions;
      regionsLoaded = true;
      paintRegions();
      const text = regionList.length ? 'Loaded ' + regionList.length + (regionList.length === 1 ? ' voice region.' : ' voice regions.') : 'No voice regions found.';
      if (refs.voiceNote) refs.voiceNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · loaded ' + regionList.length + (regionList.length === 1 ? ' voice region' : ' voice regions'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load regions';
      }
    }
  }

  function voiceChannelValue() {
    const raw = field('voiceChannel') ? field('voiceChannel').value.trim() : '';
    return raw || (apiState.channelId || '');
  }

  async function setVoiceStatus(clear) {
    const guildId = await serverGuild(refs.voiceStatusNote, clear ? 'clear the voice status' : 'set the voice status', 'Voice works in a server channel.');
    if (!guildId) return;
    const channelId = voiceChannelValue();
    if (!API.channelId(channelId)) {
      if (refs.voiceStatusNote) refs.voiceStatusNote.textContent = 'Channel ID must be 15 to 22 digits.';
      setNotice('Channel ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const status = clear ? '' : (field('voiceStatus') ? field('voiceStatus').value.trim() : '');
    if (status.length > API.VOICE_STATUS_MAX) {
      if (refs.voiceStatusNote) refs.voiceStatusNote.textContent = 'Voice status must be 500 characters or less.';
      setNotice('Voice status must be 500 characters or less.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="' + (clear ? 'clearVoiceStatus' : 'setVoiceStatus') + '"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }
    try {
      const result = await API.setVoiceChannelStatus({ channelId, status, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.voiceStatusNote) refs.voiceStatusNote.textContent = result.error || 'Voice status failed.';
        setNotice(result.error || 'Voice status failed.', 'bad');
        logEntry('err', 'Voice status failed: ' + (result.error || 'unknown error'));
        return;
      }
      const text = status ? 'Voice status set: ' + status + '.' : 'Voice status cleared.';
      if (refs.voiceStatusNote) refs.voiceStatusNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · ' + (status ? 'set voice status' : 'cleared voice status'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = clear ? 'clear status' : 'set status';
      }
    }
  }

  function fillRoleEdit(role) {
    roleEditLoaded = role;
    if (field('roleEditId')) field('roleEditId').value = role.id;
    if (field('roleEditName')) field('roleEditName').value = role.name || '';
    if (field('roleEditColor')) field('roleEditColor').value = roleColorText(role);
    if (field('roleEditEmoji')) field('roleEditEmoji').value = role.unicodeEmoji || '';
    if (field('roleEditHoist')) field('roleEditHoist').checked = role.hoist === true;
    if (field('roleEditMentionable')) field('roleEditMentionable').checked = role.mentionable === true;
    if (field('roleEditPerms')) field('roleEditPerms').value = role.permissions || '';
    roleEditIconData = null;
    roleEditIconClear = false;
    if (field('roleEditIcon')) field('roleEditIcon').value = '';
    paintRoleIconNotes();
  }

  async function loadRoleEdit(roleIdValue) {
    const guildId = await serverGuild(refs.roleEditNote, 'load a role', 'Roles work in a server channel.');
    if (!guildId) return;
    const roleId = API.messageId(roleIdValue || (field('roleEditId') ? field('roleEditId').value.trim() : ''));
    if (!roleId) {
      if (refs.roleEditNote) refs.roleEditNote.textContent = 'Role ID must be 15 to 22 digits.';
      setNotice('Role ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadRole"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getGuildRole({ guildId, roleId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.roleEditNote) refs.roleEditNote.textContent = result.error || 'Load role failed.';
        setNotice(result.error || 'Load role failed.', 'bad');
        logEntry('err', 'Load role failed: ' + (result.error || 'unknown error'));
        return;
      }
      fillRoleEdit(result.role);
      const text = 'Loaded role "' + (result.role.name || roleId) + '". Change fields and save.';
      if (refs.roleEditNote) refs.roleEditNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · loaded role ' + roleId);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load role';
      }
    }
  }

  async function saveRoleEdit() {
    const guildId = await serverGuild(refs.roleEditNote, 'save a role', 'Roles work in a server channel.');
    if (!guildId) return;
    const roleId = API.messageId(field('roleEditId') ? field('roleEditId').value.trim() : '');
    if (!roleId) {
      if (refs.roleEditNote) refs.roleEditNote.textContent = 'Role ID must be 15 to 22 digits.';
      setNotice('Role ID must be 15 to 22 digits.', 'bad');
      return;
    }
    if (!roleEditLoaded || roleEditLoaded.id !== roleId) {
      if (refs.roleEditNote) refs.roleEditNote.textContent = 'Load the role first.';
      setNotice('Load the role first.', 'bad');
      return;
    }
    const name = field('roleEditName') ? field('roleEditName').value.trim() : '';
    if (!name) {
      if (refs.roleEditNote) refs.roleEditNote.textContent = 'Add a role name.';
      setNotice('Add a role name.', 'bad');
      return;
    }
    if (name.length > 100) {
      if (refs.roleEditNote) refs.roleEditNote.textContent = 'Role name must be 1 to 100 characters.';
      setNotice('Role name must be 1 to 100 characters.', 'bad');
      return;
    }
    const colorRaw = field('roleEditColor') ? field('roleEditColor').value.trim() : '';
    const colorParsed = API.parseRoleColors(colorRaw);
    if (!colorParsed.ok) {
      if (refs.roleEditNote) refs.roleEditNote.textContent = colorParsed.error;
      setNotice(colorParsed.error, 'bad');
      return;
    }
    const emojiRaw = field('roleEditEmoji') ? field('roleEditEmoji').value.trim() : '';
    if (emojiRaw.length > 64) {
      if (refs.roleEditNote) refs.roleEditNote.textContent = 'Role emoji must be 64 characters or less.';
      setNotice('Role emoji must be 64 characters or less.', 'bad');
      return;
    }
    if (roleEditIconData && emojiRaw && emojiRaw.toLowerCase() !== 'none') {
      if (refs.roleEditNote) refs.roleEditNote.textContent = 'Pick a role icon or an emoji, not both.';
      setNotice('Pick a role icon or an emoji, not both.', 'bad');
      return;
    }
    const permsRaw = field('roleEditPerms') ? field('roleEditPerms').value.trim() : '';
    if (permsRaw) {
      const parsed = API.parsePermissionBits(permsRaw);
      if (!parsed.ok) {
        if (refs.roleEditNote) refs.roleEditNote.textContent = parsed.error;
        setNotice(parsed.error, 'bad');
        return;
      }
    }
    const options = {
      guildId,
      roleId,
      name,
      hoist: field('roleEditHoist') ? field('roleEditHoist').checked : false,
      mentionable: field('roleEditMentionable') ? field('roleEditMentionable').checked : false,
      token: apiState.token,
      origin: apiOrigin(),
    };
    const loadedColors = roleEditLoaded && roleEditLoaded.colors ? roleEditLoaded.colors : {};
    const hadGradient = loadedColors.secondaryColor != null;
    if (colorRaw.includes(',')) options.colors = colorRaw;
    else if (!colorRaw && hadGradient) options.colors = '';
    else if (hadGradient) {
      options.color = colorRaw;
      options.colors = colorRaw;
    } else options.color = colorRaw;
    if (roleEditIconData) {
      options.icon = roleEditIconData.dataUri;
      options.unicodeEmoji = null;
    } else if (roleEditIconClear) {
      options.icon = null;
    }
    if (emojiRaw) {
      if (emojiRaw.toLowerCase() === 'none') options.unicodeEmoji = null;
      else if (emojiRaw !== (roleEditLoaded.unicodeEmoji || '')) options.unicodeEmoji = emojiRaw;
    }
    if (permsRaw) options.permissions = permsRaw;
    const button = shell.querySelector('[data-act="saveRole"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }
    try {
      const result = await API.modifyGuildRole(options);
      if (!result.ok) {
        if (refs.roleEditNote) refs.roleEditNote.textContent = result.error || 'Save role failed.';
        setNotice(result.error || 'Save role failed.', 'bad');
        logEntry('err', 'Save role failed: ' + (result.error || 'unknown error'));
        return;
      }
      roleEditLoaded = result.role;
      fillRoleEdit(result.role);
      roleList = roleList.map((item) => item.id === result.role.id ? Object.assign({}, item, {
        name: result.role.name,
        color: result.role.color,
        colors: result.role.colors,
        hoist: result.role.hoist,
        icon: result.role.icon,
        unicodeEmoji: result.role.unicodeEmoji,
        mentionable: result.role.mentionable,
        permissions: result.role.permissions,
      }) : item);
      paintRoles();
      const text = 'Saved role "' + (result.role.name || roleId) + '".';
      if (refs.roleEditNote) refs.roleEditNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · saved role ' + roleId);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'save role';
      }
    }
  }

  function fillMemberEdit(member) {
    memberEditLoaded = member;
    if (field('memberEditUser')) field('memberEditUser').value = member.id;
    if (field('memberEditNick')) field('memberEditNick').value = member.nick || '';
    if (field('memberEditMute')) field('memberEditMute').checked = member.mute === true;
    if (field('memberEditDeaf')) field('memberEditDeaf').checked = member.deaf === true;
  }

  async function loadMemberEdit() {
    const guildId = await serverGuild(refs.memberEditNote, 'load a member', 'Member edit works in a server channel.');
    if (!guildId) return;
    const userId = API.messageId(field('memberEditUser') ? field('memberEditUser').value.trim() : '');
    if (!userId) {
      if (refs.memberEditNote) refs.memberEditNote.textContent = 'User ID must be 15 to 22 digits.';
      setNotice('User ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadMemberEdit"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.guildMemberDetails({ guildId, userId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.memberEditNote) refs.memberEditNote.textContent = result.error || 'Load member failed.';
        setNotice(result.error || 'Load member failed.', 'bad');
        logEntry('err', 'Load member failed: ' + (result.error || 'unknown error'));
        return;
      }
      fillMemberEdit(result.member);
      const text = 'Loaded member "' + (result.member.name || userId) + '". Change fields and save.';
      if (refs.memberEditNote) refs.memberEditNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · loaded member ' + userId);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load member';
      }
    }
  }

  async function saveMemberEdit() {
    const guildId = await serverGuild(refs.memberEditNote, 'save a member', 'Member edit works in a server channel.');
    if (!guildId) return;
    const userId = API.messageId(field('memberEditUser') ? field('memberEditUser').value.trim() : '');
    if (!userId) {
      if (refs.memberEditNote) refs.memberEditNote.textContent = 'User ID must be 15 to 22 digits.';
      setNotice('User ID must be 15 to 22 digits.', 'bad');
      return;
    }
    if (!memberEditLoaded || memberEditLoaded.id !== userId) {
      if (refs.memberEditNote) refs.memberEditNote.textContent = 'Load the member first.';
      setNotice('Load the member first.', 'bad');
      return;
    }
    const nick = field('memberEditNick') ? field('memberEditNick').value.trim() : '';
    if (nick.length > 32) {
      if (refs.memberEditNote) refs.memberEditNote.textContent = 'Nick must be 32 characters or less.';
      setNotice('Nick must be 32 characters or less.', 'bad');
      return;
    }
    const channelRaw = field('memberEditChannel') ? field('memberEditChannel').value.trim() : '';
    if (channelRaw && channelRaw !== 'none' && !API.channelId(channelRaw)) {
      if (refs.memberEditNote) refs.memberEditNote.textContent = 'Voice channel ID must be 15 to 22 digits.';
      setNotice('Voice channel ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const reason = field('memberEditReason') ? field('memberEditReason').value.trim() : '';
    if (reason.length > 512) {
      if (refs.memberEditNote) refs.memberEditNote.textContent = 'Reason must be 512 characters or less.';
      setNotice('Reason must be 512 characters or less.', 'bad');
      return;
    }
    const options = {
      guildId,
      userId,
      nick,
      mute: field('memberEditMute') ? field('memberEditMute').checked : false,
      deaf: field('memberEditDeaf') ? field('memberEditDeaf').checked : false,
      reason,
      token: apiState.token,
      origin: apiOrigin(),
    };
    if (channelRaw) options.channelId = channelRaw;
    const button = shell.querySelector('[data-act="saveMemberEdit"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }
    try {
      const result = await API.modifyGuildMember(options);
      if (!result.ok) {
        if (refs.memberEditNote) refs.memberEditNote.textContent = result.error || 'Save member failed.';
        setNotice(result.error || 'Save member failed.', 'bad');
        logEntry('err', 'Save member failed: ' + (result.error || 'unknown error'));
        return;
      }
      memberEditLoaded = { ...memberEditLoaded, ...result.member };
      fillMemberEdit(memberEditLoaded);
      const text = 'Saved member "' + (memberEditLoaded.name || userId) + '".';
      if (refs.memberEditNote) refs.memberEditNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · saved member ' + userId);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'save member';
      }
    }
  }

  function paintOverwrites() {
    const box = refs.overwriteList;
    if (!box) return;
    box.textContent = '';
    const rows = Array.isArray(overwriteList) ? overwriteList : [];
    if (!rows.length) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row overwrite-row';
      const main = document.createElement('div');
      main.className = 'pin-main overwrite-main';
      const name = document.createElement('b');
      name.textContent = row.typeName + ' ' + row.id;
      const meta = document.createElement('span');
      meta.textContent = 'allow: ' + (row.allowNames.length ? row.allowNames.join(', ') : 'none') + ' · deny: ' + (row.denyNames.length ? row.denyNames.join(', ') : 'none');
      const small = document.createElement('small');
      small.textContent = 'allow ' + row.allow + ' · deny ' + row.deny;
      main.appendChild(name);
      main.appendChild(meta);
      main.appendChild(small);
      item.appendChild(main);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.dataset.act = 'copyOverwriteId';
      copy.textContent = 'copy';
      copy.addEventListener('click', () => copyOverwriteId(row.id));
      actions.appendChild(copy);
      const use = document.createElement('button');
      use.type = 'button';
      use.dataset.act = 'useOverwrite';
      use.textContent = 'edit';
      use.addEventListener('click', () => useOverwrite(row));
      actions.appendChild(use);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  async function copyOverwriteId(id) {
    if (!id) return;
    try {
      await navigator.clipboard.writeText(id);
      setNotice('Overwrite target ID copied.');
    } catch (_) {
      setNotice('Copy failed. The ID stays in the panel.', 'bad');
    }
  }

  function useOverwrite(row) {
    if (field('overwriteChannel')) field('overwriteChannel').value = overwritesChannel || '';
    if (field('overwriteTarget')) field('overwriteTarget').value = row.id;
    if (field('overwriteType')) field('overwriteType').value = row.typeName;
    if (field('overwriteAllow')) field('overwriteAllow').value = row.allowNames.length ? row.allowNames.join(', ') : row.allow;
    if (field('overwriteDeny')) field('overwriteDeny').value = row.denyNames.length ? row.denyNames.join(', ') : row.deny;
    if (refs.overwriteNote) refs.overwriteNote.textContent = 'Editing ' + row.typeName + ' ' + row.id + '. Change allow or deny and save.';
    setNotice('Loaded overwrite for ' + row.id + '.');
  }

  async function loadOverwrites() {
    const guildId = await serverGuild(refs.overwriteNote, 'load channel overwrites', 'Channel overwrites work in a server channel.');
    if (!guildId) return;
    const channelRaw = field('overwriteChannel') ? field('overwriteChannel').value.trim() : '';
    const channelId = channelRaw || (apiState.channelId || '');
    if (!API.channelId(channelId)) {
      if (refs.overwriteNote) refs.overwriteNote.textContent = 'Channel ID must be 15 to 22 digits.';
      setNotice('Channel ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadOverwrites"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.listChannelOverwrites({ channelId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.overwriteNote) refs.overwriteNote.textContent = result.error || 'Load overwrites failed.';
        setNotice(result.error || 'Load overwrites failed.', 'bad');
        logEntry('err', 'Load overwrites failed: ' + (result.error || 'unknown error'));
        return;
      }
      overwriteList = result.overwrites;
      overwritesLoaded = true;
      overwritesChannel = channelId;
      paintOverwrites();
      const text = overwriteList.length ? 'Loaded ' + overwriteList.length + (overwriteList.length === 1 ? ' overwrite.' : ' overwrites.') : 'No overwrites in that channel.';
      if (refs.overwriteNote) refs.overwriteNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · loaded ' + overwriteList.length + (overwriteList.length === 1 ? ' overwrite' : ' overwrites'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load overwrites';
      }
    }
  }

  async function saveOverwrite() {
    const guildId = await serverGuild(refs.overwriteNote, 'save an overwrite', 'Channel overwrites work in a server channel.');
    if (!guildId) return;
    const channelRaw = field('overwriteChannel') ? field('overwriteChannel').value.trim() : '';
    const channelId = channelRaw || (apiState.channelId || '');
    if (!API.channelId(channelId)) {
      if (refs.overwriteNote) refs.overwriteNote.textContent = 'Channel ID must be 15 to 22 digits.';
      setNotice('Channel ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const targetId = field('overwriteTarget') ? field('overwriteTarget').value.trim() : '';
    if (!API.messageId(targetId)) {
      if (refs.overwriteNote) refs.overwriteNote.textContent = 'Target ID must be 15 to 22 digits.';
      setNotice('Target ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const type = field('overwriteType') ? field('overwriteType').value : 'role';
    const allowRaw = field('overwriteAllow') ? field('overwriteAllow').value.trim() : '';
    const denyRaw = field('overwriteDeny') ? field('overwriteDeny').value.trim() : '';
    const allow = API.parsePermissionBits(allowRaw);
    if (!allow.ok) {
      if (refs.overwriteNote) refs.overwriteNote.textContent = allow.error;
      setNotice(allow.error, 'bad');
      return;
    }
    const deny = API.parsePermissionBits(denyRaw);
    if (!deny.ok) {
      if (refs.overwriteNote) refs.overwriteNote.textContent = deny.error;
      setNotice(deny.error, 'bad');
      return;
    }
    const reason = field('overwriteReason') ? field('overwriteReason').value.trim() : '';
    if (reason.length > 512) {
      if (refs.overwriteNote) refs.overwriteNote.textContent = 'Reason must be 512 characters or less.';
      setNotice('Reason must be 512 characters or less.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="saveOverwrite"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }
    try {
      const result = await API.setChannelOverwrite({ channelId, overwriteId: targetId, type, allow: allowRaw, deny: denyRaw, reason, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.overwriteNote) refs.overwriteNote.textContent = result.error || 'Save overwrite failed.';
        setNotice(result.error || 'Save overwrite failed.', 'bad');
        logEntry('err', 'Save overwrite failed: ' + (result.error || 'unknown error'));
        return;
      }
      overwriteList = overwriteList.filter((item) => item.id !== result.overwrite.id).concat([result.overwrite]);
      overwritesLoaded = true;
      overwritesChannel = channelId;
      paintOverwrites();
      const text = 'Saved ' + result.overwrite.typeName + ' overwrite for ' + result.overwrite.id + '.';
      if (refs.overwriteNote) refs.overwriteNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · saved overwrite for ' + result.overwrite.id);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'save overwrite';
      }
    }
  }

  function disarmOverwrite(button) {
    overwriteArmed = '';
    if (overwriteTimer) {
      clearTimeout(overwriteTimer);
      overwriteTimer = null;
    }
    const target = button || shell.querySelector('[data-act="deleteOverwrite"][data-armed="1"]');
    if (target) {
      delete target.dataset.armed;
      target.textContent = 'delete overwrite';
    }
  }

  async function deleteOverwrite() {
    const button = shell.querySelector('[data-act="deleteOverwrite"]');
    const channelRaw = field('overwriteChannel') ? field('overwriteChannel').value.trim() : '';
    const channelId = channelRaw || (apiState.channelId || '');
    const targetId = field('overwriteTarget') ? field('overwriteTarget').value.trim() : '';
    if (!API.channelId(channelId)) {
      if (refs.overwriteNote) refs.overwriteNote.textContent = 'Channel ID must be 15 to 22 digits.';
      setNotice('Channel ID must be 15 to 22 digits.', 'bad');
      return;
    }
    if (!API.messageId(targetId)) {
      if (refs.overwriteNote) refs.overwriteNote.textContent = 'Target ID must be 15 to 22 digits.';
      setNotice('Target ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const key = channelId + ':' + targetId;
    if (overwriteArmed === key) {
      disarmOverwrite(button);
      const guildId = await serverGuild(refs.overwriteNote, 'delete an overwrite', 'Channel overwrites work in a server channel.');
      if (!guildId) return;
      const reason = field('overwriteReason') ? field('overwriteReason').value.trim() : '';
      if (reason.length > 512) {
        if (refs.overwriteNote) refs.overwriteNote.textContent = 'Reason must be 512 characters or less.';
        setNotice('Reason must be 512 characters or less.', 'bad');
        return;
      }
      if (button) {
        button.disabled = true;
        button.textContent = 'Deleting...';
      }
      try {
        const result = await API.deleteChannelOverwrite({ channelId, overwriteId: targetId, reason, token: apiState.token, origin: apiOrigin() });
        if (!result.ok) {
          if (refs.overwriteNote) refs.overwriteNote.textContent = result.error || 'Delete overwrite failed.';
          setNotice(result.error || 'Delete overwrite failed.', 'bad');
          logEntry('err', 'Delete overwrite failed: ' + (result.error || 'unknown error'));
          return;
        }
        overwriteList = overwriteList.filter((item) => item.id !== targetId);
        paintOverwrites();
        const text = 'Deleted overwrite for ' + targetId + '.';
        if (refs.overwriteNote) refs.overwriteNote.textContent = text;
        setNotice(text);
        logEntry('ok', channelLogLabel() + ' · deleted overwrite for ' + targetId);
      } finally {
        if (button) {
          button.disabled = false;
          button.textContent = 'delete overwrite';
        }
      }
      return;
    }
    overwriteArmed = key;
    if (button) {
      button.dataset.armed = '1';
      button.textContent = 'sure?';
    }
    setNotice('Press delete overwrite again to remove the overwrite for ' + targetId + '.');
    if (overwriteTimer) clearTimeout(overwriteTimer);
    overwriteTimer = setTimeout(() => {
      if (overwriteArmed === key) disarmOverwrite(button);
    }, 4000);
  }

  async function moveChannel() {
    const guildId = await serverGuild(refs.channelMoveNote, 'move the channel', 'Channel tools work in a server channel.');
    if (!guildId) return;
    const channelId = apiState.channelId || '';
    if (!API.channelId(channelId)) {
      if (refs.channelMoveNote) refs.channelMoveNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const positionRaw = field('channelMovePosition') ? field('channelMovePosition').value.trim() : '';
    const parentRaw = field('channelMoveParent') ? field('channelMoveParent').value.trim() : '';
    if (positionRaw === '' && parentRaw === '') {
      if (refs.channelMoveNote) refs.channelMoveNote.textContent = 'Add a position or category first.';
      setNotice('Add a position or category first.', 'bad');
      return;
    }
    if (positionRaw !== '' && (!Number.isInteger(Number(positionRaw)) || Number(positionRaw) < 0 || Number(positionRaw) > 1000)) {
      if (refs.channelMoveNote) refs.channelMoveNote.textContent = 'Position must be 0 to 1000.';
      setNotice('Position must be 0 to 1000.', 'bad');
      return;
    }
    if (parentRaw && parentRaw !== 'none' && !API.channelId(parentRaw)) {
      if (refs.channelMoveNote) refs.channelMoveNote.textContent = 'Category ID must be 15 to 22 digits or none.';
      setNotice('Category ID must be 15 to 22 digits or none.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="moveChannel"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Moving...';
    }
    try {
      const options = {
        guildId,
        channelId,
        lockPermissions: field('channelMoveLock') ? field('channelMoveLock').checked : false,
        token: apiState.token,
        origin: apiOrigin(),
      };
      if (positionRaw !== '') options.position = positionRaw;
      if (parentRaw !== '') options.parentId = parentRaw;
      const result = await API.modifyGuildChannelPositions(options);
      if (!result.ok) {
        if (refs.channelMoveNote) refs.channelMoveNote.textContent = result.error || 'Move channel failed.';
        setNotice(result.error || 'Move channel failed.', 'bad');
        logEntry('err', 'Move channel failed: ' + (result.error || 'unknown error'));
        return;
      }
      const bits = [];
      if (positionRaw !== '') bits.push('position ' + positionRaw);
      if (parentRaw !== '') bits.push(parentRaw === 'none' ? 'no category' : 'category ' + parentRaw);
      const text = 'Moved channel: ' + bits.join(' · ') + '.';
      if (refs.channelMoveNote) refs.channelMoveNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · moved channel ' + channelId);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'move channel';
      }
    }
  }

  async function followChannel() {
    const guildId = await serverGuild(refs.channelMoveNote, 'follow a channel', 'Channel tools work in a server channel.');
    if (!guildId) return;
    const channelId = apiState.channelId || '';
    if (!API.channelId(channelId)) {
      if (refs.channelMoveNote) refs.channelMoveNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const target = field('channelFollowTarget') ? field('channelFollowTarget').value.trim() : '';
    if (!API.channelId(target)) {
      if (refs.channelMoveNote) refs.channelMoveNote.textContent = 'Target channel ID must be 15 to 22 digits.';
      setNotice('Target channel ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="followChannel"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Following...';
    }
    try {
      const result = await API.followAnnouncementChannel({ channelId, targetChannelId: target, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.channelMoveNote) refs.channelMoveNote.textContent = result.error || 'Follow channel failed.';
        setNotice(result.error || 'Follow channel failed.', 'bad');
        logEntry('err', 'Follow channel failed: ' + (result.error || 'unknown error'));
        return;
      }
      const text = 'Following channel ' + channelId + ' to ' + target + (result.webhookId ? ' · webhook ' + result.webhookId : '') + '.';
      if (refs.channelMoveNote) refs.channelMoveNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · followed channel ' + channelId + ' to ' + target);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'follow channel';
      }
    }
  }

  // Round 136: emoji manager, sticker manager, guild templates and user tools.
  function userToken(noteEl, tokenMessage) {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      const text = 'Add a token in token mode to ' + tokenMessage + '.';
      if (noteEl) noteEl.textContent = text;
      setNotice(text, 'bad');
      return false;
    }
    return true;
  }

  function paintEmojiFileNote() {
    if (!refs.emFileNote) return;
    if (!emojiFileData) {
      refs.emFileNote.textContent = 'Pick a PNG, JPG, GIF or WebP file up to 256 KB.';
      return;
    }
    const kb = Math.max(1, Math.round(emojiFileData.bytes / 1024));
    refs.emFileNote.textContent = emojiFileData.name + ' · ' + kb + ' KB ready.';
  }

  function readEmojiFile(file) {
    if (!file) {
      emojiFileData = null;
      paintEmojiFileNote();
      return;
    }
    const name = String(file.name || 'emoji');
    const lower = name.toLowerCase();
    const type = String(file.type || '').toLowerCase();
    const okType = type === 'image/png' || type === 'image/jpeg' || type === 'image/jpg' || type === 'image/gif' || type === 'image/webp' || /\.(png|jpg|jpeg|gif|webp)$/.test(lower);
    if (!okType) {
      emojiFileData = null;
      paintEmojiFileNote();
      if (refs.emFileNote) refs.emFileNote.textContent = 'Pick a PNG, JPG, GIF or WebP file.';
      setNotice('Pick a PNG, JPG, GIF or WebP file.', 'bad');
      return;
    }
    if (file.size > API.EMOJI_MAX_BYTES) {
      emojiFileData = null;
      paintEmojiFileNote();
      if (refs.emFileNote) refs.emFileNote.textContent = 'Emoji image must be 256 KB or less.';
      setNotice('Emoji image must be 256 KB or less.', 'bad');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      let dataUri = String(reader.result || '');
      if (!/^data:image\/(png|jpeg|jpg|gif|webp);base64,/.test(dataUri)) {
        const comma = dataUri.indexOf(',');
        if (comma === -1) {
          emojiFileData = null;
          paintEmojiFileNote();
          if (refs.emFileNote) refs.emFileNote.textContent = 'Could not read that file.';
          setNotice('Could not read that file.', 'bad');
          return;
        }
        let mime = 'image/png';
        if (/\.jpe?g$/.test(lower)) mime = 'image/jpeg';
        else if (/\.gif$/.test(lower)) mime = 'image/gif';
        else if (/\.webp$/.test(lower)) mime = 'image/webp';
        dataUri = 'data:' + mime + ';base64,' + dataUri.slice(comma + 1);
      }
      emojiFileData = { name, bytes: file.size, dataUri };
      paintEmojiFileNote();
      setNotice('Emoji file ready.');
    };
    reader.onerror = () => {
      emojiFileData = null;
      paintEmojiFileNote();
      if (refs.emFileNote) refs.emFileNote.textContent = 'Could not read that file.';
      setNotice('Could not read that file.', 'bad');
    };
    reader.readAsDataURL(file);
  }

  function paintEmojiManager() {
    const box = refs.emList;
    if (!box) return;
    box.textContent = '';
    const rows = Array.isArray(emojiManagerList) ? emojiManagerList : [];
    if (!rows.length) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row emoji-row';
      const main = document.createElement('div');
      main.className = 'pin-main emoji-main';
      const name = document.createElement('b');
      name.textContent = row.name || row.id;
      const meta = document.createElement('span');
      const bits = [row.animated ? 'animated' : 'static', row.managed ? 'managed' : 'custom', row.available ? 'available' : 'unavailable'];
      if (row.roles.length) bits.push(row.roles.length + (row.roles.length === 1 ? ' role' : ' roles'));
      meta.textContent = bits.join(' · ');
      const small = document.createElement('small');
      small.textContent = 'ID ' + row.id + (row.markup ? ' · ' + row.markup : '');
      main.appendChild(name);
      main.appendChild(meta);
      main.appendChild(small);
      item.appendChild(main);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.dataset.act = 'copyEmojiMarkup';
      copy.textContent = 'copy';
      copy.addEventListener('click', () => copyEmojiMarkup(row));
      actions.appendChild(copy);
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.dataset.act = 'editEmojiRow';
      edit.textContent = 'edit';
      edit.addEventListener('click', () => fillEmojiEdit(row));
      actions.appendChild(edit);
      const del = document.createElement('button');
      del.type = 'button';
      del.dataset.act = 'deleteEmojiRow';
      del.textContent = 'delete';
      del.addEventListener('click', () => deleteEmoji(row, del));
      actions.appendChild(del);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  async function copyEmojiMarkup(row) {
    const text = row && (row.markup || row.id);
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setNotice('Emoji markup copied.');
    } catch (_) {
      setNotice('Copy failed. The markup stays in the panel.', 'bad');
    }
  }

  function fillEmojiEdit(row) {
    emojiEditLoaded = row;
    if (field('emId')) field('emId').value = row.id;
    if (field('emEditName')) field('emEditName').value = row.name;
    if (field('emEditRoles')) field('emEditRoles').value = row.roles.join(', ');
    if (refs.emEditNote) refs.emEditNote.textContent = 'Editing emoji ' + row.name + '.';
    setNotice('Loaded emoji ' + row.name + ' for edit.');
  }

  function disarmEmoji(button) {
    emojiArmed = '';
    if (emojiTimer) {
      clearTimeout(emojiTimer);
      emojiTimer = null;
    }
    const target = button || shell.querySelector('[data-act="deleteEmoji"][data-armed="1"], [data-act="deleteEmojiRow"][data-armed="1"]');
    if (target) {
      delete target.dataset.armed;
      target.textContent = target.dataset.act === 'deleteEmoji' ? 'delete emoji' : 'delete';
    }
  }

  async function loadEmojiManager() {
    const guildId = await serverGuild(refs.emNote, 'load emojis', 'Emoji tools work in a server channel.');
    if (!guildId) return;
    const button = shell.querySelector('[data-act="loadEmojiManager"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.listGuildEmojis({ guildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.emNote) refs.emNote.textContent = result.error || 'Load emojis failed.';
        setNotice(result.error || 'Load emojis failed.', 'bad');
        logEntry('err', 'Load emojis failed: ' + (result.error || 'unknown error'));
        return;
      }
      emojiManagerList = result.emojis;
      emojiManagerLoaded = true;
      emojiManagerGuild = guildId;
      paintEmojiManager();
      const text = 'Loaded ' + result.count + (result.count === 1 ? ' emoji.' : ' emojis.');
      if (refs.emNote) refs.emNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · loaded ' + result.count + ' emojis');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load emojis';
      }
    }
  }

  async function createEmoji() {
    const guildId = await serverGuild(refs.emNote, 'create an emoji', 'Emoji tools work in a server channel.');
    if (!guildId) return;
    const name = field('emName') ? field('emName').value.trim() : '';
    const roles = field('emRoles') ? field('emRoles').value.trim() : '';
    const reason = field('emReason') ? field('emReason').value.trim() : '';
    if (!name) {
      if (refs.emFileNote) refs.emFileNote.textContent = 'Add an emoji name first.';
      setNotice('Add an emoji name first.', 'bad');
      return;
    }
    if (!emojiFileData) {
      if (refs.emFileNote) refs.emFileNote.textContent = 'Pick an emoji image first.';
      setNotice('Pick an emoji image first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="createEmoji"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Creating...';
    }
    try {
      const result = await API.createGuildEmoji({
        guildId,
        name,
        image: emojiFileData.dataUri,
        roles,
        reason,
        token: apiState.token,
        origin: apiOrigin(),
      });
      if (!result.ok) {
        if (refs.emFileNote) refs.emFileNote.textContent = result.error || 'Create emoji failed.';
        setNotice(result.error || 'Create emoji failed.', 'bad');
        logEntry('err', 'Create emoji failed: ' + (result.error || 'unknown error'));
        return;
      }
      if (!emojiManagerList.some((item) => item.id === result.emoji.id)) emojiManagerList = emojiManagerList.concat([result.emoji]);
      emojiManagerLoaded = true;
      paintEmojiManager();
      const text = 'Created emoji ' + result.emoji.markup + '.';
      if (refs.emFileNote) refs.emFileNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · created emoji ' + result.emoji.id);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'create emoji';
      }
    }
  }

  async function saveEmoji() {
    const guildId = await serverGuild(refs.emEditNote, 'edit an emoji', 'Emoji tools work in a server channel.');
    if (!guildId) return;
    const emojiId = field('emId') ? field('emId').value.trim() : '';
    if (!API.channelId(emojiId)) {
      if (refs.emEditNote) refs.emEditNote.textContent = 'Add an emoji ID first.';
      setNotice('Add an emoji ID first.', 'bad');
      return;
    }
    const nameRaw = field('emEditName') ? field('emEditName').value.trim() : '';
    const rolesRaw = field('emEditRoles') ? field('emEditRoles').value.trim() : '';
    const reason = field('emReason') ? field('emReason').value.trim() : '';
    const loaded = emojiEditLoaded && emojiEditLoaded.id === emojiId ? emojiEditLoaded : null;
    const options = { guildId, emojiId, reason, token: apiState.token, origin: apiOrigin() };
    if (nameRaw) options.name = nameRaw;
    if (rolesRaw !== '' || (loaded && loaded.roles.length)) options.roles = rolesRaw;
    if (!options.name && options.roles === undefined) {
      if (refs.emEditNote) refs.emEditNote.textContent = 'Add a name or roles first.';
      setNotice('Add a name or roles first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="saveEmoji"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }
    try {
      const result = await API.modifyGuildEmoji(options);
      if (!result.ok) {
        if (refs.emEditNote) refs.emEditNote.textContent = result.error || 'Save emoji failed.';
        setNotice(result.error || 'Save emoji failed.', 'bad');
        logEntry('err', 'Save emoji failed: ' + (result.error || 'unknown error'));
        return;
      }
      const index = emojiManagerList.findIndex((item) => item.id === result.emoji.id);
      if (index >= 0) emojiManagerList[index] = result.emoji;
      else emojiManagerList = emojiManagerList.concat([result.emoji]);
      emojiEditLoaded = result.emoji;
      paintEmojiManager();
      const text = 'Saved emoji ' + result.emoji.name + '.';
      if (refs.emEditNote) refs.emEditNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · saved emoji ' + result.emoji.id);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'save emoji';
      }
    }
  }

  // Round 140: read one emoji by ID and fill the edit fields.
  async function getEmoji() {
    const guildId = await serverGuild(refs.emEditNote, 'get an emoji', 'Emoji tools work in a server channel.');
    if (!guildId) return;
    const emojiId = field('emId') ? field('emId').value.trim() : '';
    if (!API.channelId(emojiId)) {
      if (refs.emEditNote) refs.emEditNote.textContent = 'Emoji ID must be 15 to 22 digits.';
      setNotice('Emoji ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="getEmoji"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getGuildEmoji({ guildId, emojiId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.emEditNote) refs.emEditNote.textContent = result.error || 'Get emoji failed.';
        setNotice(result.error || 'Get emoji failed.', 'bad');
        logEntry('err', 'Get emoji failed: ' + (result.error || 'unknown error'));
        return;
      }
      const emoji = result.emoji;
      emojiEditLoaded = emoji;
      if (field('emId')) field('emId').value = emoji.id;
      if (field('emEditName')) field('emEditName').value = emoji.name;
      if (field('emEditRoles')) field('emEditRoles').value = emoji.roles.join(', ');
      const index = emojiManagerList.findIndex((item) => item.id === emoji.id);
      if (index >= 0) emojiManagerList[index] = emoji;
      else emojiManagerList = emojiManagerList.concat([emoji]);
      paintEmojiManager();
      const text = 'Loaded emoji ' + emoji.name + '.';
      if (refs.emEditNote) refs.emEditNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · loaded emoji ' + emoji.id);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'get emoji';
      }
    }
  }

  async function deleteEmoji(row, button) {
    const key = row.id;
    if (emojiArmed === key) {
      disarmEmoji(button);
      const guildId = await serverGuild(refs.emEditNote, 'delete an emoji', 'Emoji tools work in a server channel.');
      if (!guildId) return;
      const reason = field('emReason') ? field('emReason').value.trim() : '';
      if (reason.length > 512) {
        if (refs.emEditNote) refs.emEditNote.textContent = 'Reason must be 512 characters or less.';
        setNotice('Reason must be 512 characters or less.', 'bad');
        return;
      }
      if (button) {
        button.disabled = true;
        button.textContent = 'Deleting...';
      }
      try {
        const result = await API.deleteGuildEmoji({ guildId, emojiId: row.id, reason, token: apiState.token, origin: apiOrigin() });
        if (!result.ok) {
          if (refs.emEditNote) refs.emEditNote.textContent = result.error || 'Delete emoji failed.';
          setNotice(result.error || 'Delete emoji failed.', 'bad');
          logEntry('err', 'Delete emoji failed: ' + (result.error || 'unknown error'));
          return;
        }
        emojiManagerList = emojiManagerList.filter((item) => item.id !== row.id);
        if (emojiEditLoaded && emojiEditLoaded.id === row.id) emojiEditLoaded = null;
        paintEmojiManager();
        const text = 'Deleted emoji ' + (row.name || row.id) + '.';
        if (refs.emEditNote) refs.emEditNote.textContent = text;
        setNotice(text);
        logEntry('ok', channelLogLabel() + ' · deleted emoji ' + row.id);
      } finally {
        if (button) {
          button.disabled = false;
          button.textContent = button.dataset.act === 'deleteEmoji' ? 'delete emoji' : 'delete';
        }
      }
      return;
    }
    emojiArmed = key;
    if (button) {
      button.dataset.armed = '1';
      button.textContent = 'sure?';
    }
    setNotice('Press delete emoji again to remove ' + (row.name || row.id) + '.');
    if (emojiTimer) clearTimeout(emojiTimer);
    emojiTimer = setTimeout(() => {
      if (emojiArmed === key) disarmEmoji(button);
    }, 4000);
  }

  function deleteEmojiById(act) {
    const emojiId = field('emId') ? field('emId').value.trim() : '';
    if (!API.channelId(emojiId)) {
      if (refs.emEditNote) refs.emEditNote.textContent = 'Add an emoji ID first.';
      setNotice('Add an emoji ID first.', 'bad');
      return;
    }
    const row = emojiManagerList.find((item) => item.id === emojiId) || { id: emojiId, name: emojiId };
    const button = shell.querySelector('[data-act="' + act + '"]');
    deleteEmoji(row, button);
  }

  function paintStickerFileNote() {
    if (!refs.stkFileNote) return;
    if (!stickerFileData) {
      refs.stkFileNote.textContent = 'Pick a PNG, APNG, GIF or Lottie JSON file up to 512 KB.';
      return;
    }
    const kb = Math.max(1, Math.round(stickerFileData.bytes / 1024));
    refs.stkFileNote.textContent = stickerFileData.name + ' · ' + kb + ' KB ready.';
  }

  function readStickerFile(file) {
    if (!file) {
      stickerFileData = null;
      paintStickerFileNote();
      return;
    }
    const name = String(file.name || 'sticker.png');
    const lower = name.toLowerCase();
    const type = String(file.type || '').toLowerCase();
    const okType = type === 'image/png' || type === 'image/apng' || type === 'image/gif' || type === 'application/json' || /\.(png|apng|gif|json)$/.test(lower);
    if (!okType) {
      stickerFileData = null;
      paintStickerFileNote();
      if (refs.stkFileNote) refs.stkFileNote.textContent = 'Pick a PNG, APNG, GIF or Lottie JSON file.';
      setNotice('Pick a PNG, APNG, GIF or Lottie JSON file.', 'bad');
      return;
    }
    if (file.size > API.STICKER_MAX_BYTES) {
      stickerFileData = null;
      paintStickerFileNote();
      if (refs.stkFileNote) refs.stkFileNote.textContent = 'Sticker file must be 512 KB or less.';
      setNotice('Sticker file must be 512 KB or less.', 'bad');
      return;
    }
    stickerFileData = { name, bytes: file.size, file };
    paintStickerFileNote();
    setNotice('Sticker file ready.');
  }

  function paintStickerManager() {
    const box = refs.stkList;
    if (!box) return;
    box.textContent = '';
    const rows = Array.isArray(stickerManagerList) ? stickerManagerList : [];
    if (!rows.length) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row sticker-row';
      const main = document.createElement('div');
      main.className = 'pin-main sticker-main';
      const name = document.createElement('b');
      name.textContent = row.name || row.id;
      const meta = document.createElement('span');
      const bits = [row.formatName || 'unknown', row.typeName || 'unknown', row.available ? 'available' : 'unavailable'];
      if (row.tags) bits.push('tags ' + row.tags);
      meta.textContent = bits.join(' · ');
      const small = document.createElement('small');
      small.textContent = 'ID ' + row.id + (row.description ? ' · ' + row.description : '');
      main.appendChild(name);
      main.appendChild(meta);
      main.appendChild(small);
      item.appendChild(main);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.dataset.act = 'copyStickerId';
      copy.textContent = 'copy';
      copy.addEventListener('click', () => copyStickerId(row.id));
      actions.appendChild(copy);
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.dataset.act = 'editStickerRow';
      edit.textContent = 'edit';
      edit.addEventListener('click', () => fillStickerEdit(row));
      actions.appendChild(edit);
      const del = document.createElement('button');
      del.type = 'button';
      del.dataset.act = 'deleteStickerRow';
      del.textContent = 'delete';
      del.addEventListener('click', () => deleteSticker(row, del));
      actions.appendChild(del);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  async function copyStickerId(id) {
    if (!id) return;
    try {
      await navigator.clipboard.writeText(id);
      setNotice('Sticker ID copied.');
    } catch (_) {
      setNotice('Copy failed. The ID stays in the panel.', 'bad');
    }
  }

  function fillStickerEdit(row) {
    stickerEditLoaded = row;
    if (field('stkId')) field('stkId').value = row.id;
    if (field('stkEditName')) field('stkEditName').value = row.name;
    if (field('stkEditTags')) field('stkEditTags').value = row.tags;
    if (field('stkEditDesc')) field('stkEditDesc').value = row.description;
    if (refs.stkEditNote) refs.stkEditNote.textContent = 'Editing sticker ' + row.name + '.';
    setNotice('Loaded sticker ' + row.name + ' for edit.');
  }

  function disarmSticker(button) {
    stickerArmed = '';
    if (stickerTimer) {
      clearTimeout(stickerTimer);
      stickerTimer = null;
    }
    const target = button || shell.querySelector('[data-act="deleteSticker"][data-armed="1"], [data-act="deleteStickerRow"][data-armed="1"]');
    if (target) {
      delete target.dataset.armed;
      target.textContent = target.dataset.act === 'deleteSticker' ? 'delete sticker' : 'delete';
    }
  }

  async function loadStickerManager() {
    const guildId = await serverGuild(refs.stkNote, 'load stickers', 'Sticker tools work in a server channel.');
    if (!guildId) return;
    const button = shell.querySelector('[data-act="loadStickerManager"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.listGuildStickers({ guildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.stkNote) refs.stkNote.textContent = result.error || 'Load stickers failed.';
        setNotice(result.error || 'Load stickers failed.', 'bad');
        logEntry('err', 'Load stickers failed: ' + (result.error || 'unknown error'));
        return;
      }
      stickerManagerList = result.stickers;
      stickerManagerLoaded = true;
      stickerManagerGuild = guildId;
      paintStickerManager();
      const text = 'Loaded ' + result.count + (result.count === 1 ? ' sticker.' : ' stickers.');
      if (refs.stkNote) refs.stkNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · loaded ' + result.count + ' stickers');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load stickers';
      }
    }
  }

  async function createSticker() {
    const guildId = await serverGuild(refs.stkNote, 'create a sticker', 'Sticker tools work in a server channel.');
    if (!guildId) return;
    const name = field('stkName') ? field('stkName').value.trim() : '';
    const tags = field('stkTags') ? field('stkTags').value.trim() : '';
    const description = field('stkDesc') ? field('stkDesc').value.trim() : '';
    const reason = field('stkReason') ? field('stkReason').value.trim() : '';
    if (!name) {
      if (refs.stkFileNote) refs.stkFileNote.textContent = 'Add a sticker name first.';
      setNotice('Add a sticker name first.', 'bad');
      return;
    }
    if (!tags) {
      if (refs.stkFileNote) refs.stkFileNote.textContent = 'Add sticker tags first.';
      setNotice('Add sticker tags first.', 'bad');
      return;
    }
    if (!stickerFileData) {
      if (refs.stkFileNote) refs.stkFileNote.textContent = 'Pick a sticker file first.';
      setNotice('Pick a sticker file first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="createSticker"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Creating...';
    }
    try {
      const result = await API.createGuildSticker({
        guildId,
        name,
        description,
        tags,
        file: stickerFileData.file,
        fileName: stickerFileData.name,
        fileBytes: stickerFileData.bytes,
        reason,
        token: apiState.token,
        origin: apiOrigin(),
      });
      if (!result.ok) {
        if (refs.stkFileNote) refs.stkFileNote.textContent = result.error || 'Create sticker failed.';
        setNotice(result.error || 'Create sticker failed.', 'bad');
        logEntry('err', 'Create sticker failed: ' + (result.error || 'unknown error'));
        return;
      }
      if (!stickerManagerList.some((item) => item.id === result.sticker.id)) stickerManagerList = stickerManagerList.concat([result.sticker]);
      stickerManagerLoaded = true;
      paintStickerManager();
      const text = 'Created sticker ' + result.sticker.name + '.';
      if (refs.stkFileNote) refs.stkFileNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · created sticker ' + result.sticker.id);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'create sticker';
      }
    }
  }

  async function saveSticker() {
    const guildId = await serverGuild(refs.stkEditNote, 'edit a sticker', 'Sticker tools work in a server channel.');
    if (!guildId) return;
    const stickerId = field('stkId') ? field('stkId').value.trim() : '';
    if (!API.channelId(stickerId)) {
      if (refs.stkEditNote) refs.stkEditNote.textContent = 'Add a sticker ID first.';
      setNotice('Add a sticker ID first.', 'bad');
      return;
    }
    const nameRaw = field('stkEditName') ? field('stkEditName').value.trim() : '';
    const tagsRaw = field('stkEditTags') ? field('stkEditTags').value.trim() : '';
    const descRaw = field('stkEditDesc') ? field('stkEditDesc').value.trim() : '';
    const reason = field('stkReason') ? field('stkReason').value.trim() : '';
    const loaded = stickerEditLoaded && stickerEditLoaded.id === stickerId ? stickerEditLoaded : null;
    const options = { guildId, stickerId, reason, token: apiState.token, origin: apiOrigin() };
    if (nameRaw) options.name = nameRaw;
    if (tagsRaw) options.tags = tagsRaw;
    if (descRaw !== '' || (loaded && loaded.description)) options.description = descRaw;
    if (!options.name && !options.tags && options.description === undefined) {
      if (refs.stkEditNote) refs.stkEditNote.textContent = 'Add a name, description or tags first.';
      setNotice('Add a name, description or tags first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="saveSticker"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }
    try {
      const result = await API.modifyGuildSticker(options);
      if (!result.ok) {
        if (refs.stkEditNote) refs.stkEditNote.textContent = result.error || 'Save sticker failed.';
        setNotice(result.error || 'Save sticker failed.', 'bad');
        logEntry('err', 'Save sticker failed: ' + (result.error || 'unknown error'));
        return;
      }
      const index = stickerManagerList.findIndex((item) => item.id === result.sticker.id);
      if (index >= 0) stickerManagerList[index] = result.sticker;
      else stickerManagerList = stickerManagerList.concat([result.sticker]);
      stickerEditLoaded = result.sticker;
      paintStickerManager();
      const text = 'Saved sticker ' + result.sticker.name + '.';
      if (refs.stkEditNote) refs.stkEditNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · saved sticker ' + result.sticker.id);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'save sticker';
      }
    }
  }

  async function deleteSticker(row, button) {
    const key = row.id;
    if (stickerArmed === key) {
      disarmSticker(button);
      const guildId = await serverGuild(refs.stkEditNote, 'delete a sticker', 'Sticker tools work in a server channel.');
      if (!guildId) return;
      const reason = field('stkReason') ? field('stkReason').value.trim() : '';
      if (reason.length > 512) {
        if (refs.stkEditNote) refs.stkEditNote.textContent = 'Reason must be 512 characters or less.';
        setNotice('Reason must be 512 characters or less.', 'bad');
        return;
      }
      if (button) {
        button.disabled = true;
        button.textContent = 'Deleting...';
      }
      try {
        const result = await API.deleteGuildSticker({ guildId, stickerId: row.id, reason, token: apiState.token, origin: apiOrigin() });
        if (!result.ok) {
          if (refs.stkEditNote) refs.stkEditNote.textContent = result.error || 'Delete sticker failed.';
          setNotice(result.error || 'Delete sticker failed.', 'bad');
          logEntry('err', 'Delete sticker failed: ' + (result.error || 'unknown error'));
          return;
        }
        stickerManagerList = stickerManagerList.filter((item) => item.id !== row.id);
        if (stickerEditLoaded && stickerEditLoaded.id === row.id) stickerEditLoaded = null;
        paintStickerManager();
        const text = 'Deleted sticker ' + (row.name || row.id) + '.';
        if (refs.stkEditNote) refs.stkEditNote.textContent = text;
        setNotice(text);
        logEntry('ok', channelLogLabel() + ' · deleted sticker ' + row.id);
      } finally {
        if (button) {
          button.disabled = false;
          button.textContent = button.dataset.act === 'deleteSticker' ? 'delete sticker' : 'delete';
        }
      }
      return;
    }
    stickerArmed = key;
    if (button) {
      button.dataset.armed = '1';
      button.textContent = 'sure?';
    }
    setNotice('Press delete sticker again to remove ' + (row.name || row.id) + '.');
    if (stickerTimer) clearTimeout(stickerTimer);
    stickerTimer = setTimeout(() => {
      if (stickerArmed === key) disarmSticker(button);
    }, 4000);
  }

  function deleteStickerById(act) {
    const stickerId = field('stkId') ? field('stkId').value.trim() : '';
    if (!API.channelId(stickerId)) {
      if (refs.stkEditNote) refs.stkEditNote.textContent = 'Add a sticker ID first.';
      setNotice('Add a sticker ID first.', 'bad');
      return;
    }
    const row = stickerManagerList.find((item) => item.id === stickerId) || { id: stickerId, name: stickerId };
    const button = shell.querySelector('[data-act="' + act + '"]');
    deleteSticker(row, button);
  }

  async function getSticker() {
    if (!userToken(refs.stkEditNote, 'get a sticker')) return;
    const stickerId = field('stkId') ? field('stkId').value.trim() : '';
    if (!API.channelId(stickerId)) {
      if (refs.stkEditNote) refs.stkEditNote.textContent = 'Add a sticker ID first.';
      setNotice('Add a sticker ID first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="getSticker"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getSticker({ stickerId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.stkEditNote) refs.stkEditNote.textContent = result.error || 'Get sticker failed.';
        setNotice(result.error || 'Get sticker failed.', 'bad');
        logEntry('err', 'Get sticker failed: ' + (result.error || 'unknown error'));
        return;
      }
      const sticker = result.sticker;
      stickerEditLoaded = sticker;
      if (field('stkId')) field('stkId').value = sticker.id;
      if (field('stkEditName')) field('stkEditName').value = sticker.name;
      if (field('stkEditTags')) field('stkEditTags').value = sticker.tags;
      if (field('stkEditDesc')) field('stkEditDesc').value = sticker.description;
      const text = 'Sticker: ' + sticker.name + ' · ' + sticker.formatName + ' · ' + sticker.typeName + '.';
      if (refs.stkEditNote) refs.stkEditNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · got sticker ' + sticker.id);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'get sticker';
      }
    }
  }

  function paintStickerPacks() {
    const box = refs.stkPackList;
    if (!box) return;
    box.textContent = '';
    const rows = Array.isArray(stickerPackList) ? stickerPackList : [];
    if (!rows.length) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row sticker-pack-row';
      const main = document.createElement('div');
      main.className = 'pin-main sticker-pack-main';
      const name = document.createElement('b');
      name.textContent = row.name || row.id;
      const meta = document.createElement('span');
      meta.textContent = row.count + (row.count === 1 ? ' sticker' : ' stickers') + (row.description ? ' · ' + row.description : '');
      const small = document.createElement('small');
      small.textContent = 'ID ' + row.id + (row.coverStickerId ? ' · cover ' + row.coverStickerId : '');
      main.appendChild(name);
      main.appendChild(meta);
      main.appendChild(small);
      item.appendChild(main);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.dataset.act = 'copyStickerPackId';
      copy.textContent = 'copy';
      copy.addEventListener('click', () => copyStickerPackId(row.id));
      actions.appendChild(copy);
      const use = document.createElement('button');
      use.type = 'button';
      use.dataset.act = 'useStickerPack';
      use.textContent = 'get';
      use.addEventListener('click', () => {
        if (field('stkPackId')) field('stkPackId').value = row.id;
        getStickerPack();
      });
      actions.appendChild(use);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  async function copyStickerPackId(id) {
    if (!id) return;
    try {
      await navigator.clipboard.writeText(id);
      setNotice('Pack ID copied.');
    } catch (_) {
      setNotice('Copy failed. The ID stays in the panel.', 'bad');
    }
  }

  async function loadStickerPacks() {
    if (!userToken(refs.stkNote, 'load sticker packs')) return;
    const button = shell.querySelector('[data-act="loadStickerPacks"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.listStickerPacks({ token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.stkNote) refs.stkNote.textContent = result.error || 'Load packs failed.';
        setNotice(result.error || 'Load packs failed.', 'bad');
        logEntry('err', 'Load packs failed: ' + (result.error || 'unknown error'));
        return;
      }
      stickerPackList = result.packs;
      stickerPackLoaded = true;
      paintStickerPacks();
      const text = 'Loaded ' + result.count + (result.count === 1 ? ' sticker pack.' : ' sticker packs.');
      if (refs.stkNote) refs.stkNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · loaded ' + result.count + ' sticker packs');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load packs';
      }
    }
  }

  async function getStickerPack() {
    if (!userToken(refs.stkEditNote, 'get a sticker pack')) return;
    const packId = field('stkPackId') ? field('stkPackId').value.trim() : '';
    if (!API.channelId(packId)) {
      if (refs.stkEditNote) refs.stkEditNote.textContent = 'Add a pack ID first.';
      setNotice('Add a pack ID first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="getStickerPack"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getStickerPack({ packId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.stkEditNote) refs.stkEditNote.textContent = result.error || 'Get pack failed.';
        setNotice(result.error || 'Get pack failed.', 'bad');
        logEntry('err', 'Get pack failed: ' + (result.error || 'unknown error'));
        return;
      }
      stickerPackList = [result.pack];
      stickerPackLoaded = true;
      paintStickerPacks();
      const text = 'Pack: ' + result.pack.name + ' · ' + result.pack.count + (result.pack.count === 1 ? ' sticker.' : ' stickers.');
      if (refs.stkEditNote) refs.stkEditNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · got sticker pack ' + result.pack.id);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'get pack';
      }
    }
  }

  function paintGuildTemplates() {
    const box = refs.tplList;
    if (!box) return;
    box.textContent = '';
    const rows = Array.isArray(templateList) ? templateList : [];
    if (!rows.length) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row template-row';
      const main = document.createElement('div');
      main.className = 'pin-main template-main';
      const name = document.createElement('b');
      name.textContent = row.name || row.code;
      const meta = document.createElement('span');
      const bits = ['code ' + row.code, row.usageCount + (row.usageCount === 1 ? ' use' : ' uses'), row.dirty ? 'needs sync' : 'synced'];
      if (row.creatorName) bits.push('by ' + row.creatorName);
      meta.textContent = bits.join(' · ');
      const small = document.createElement('small');
      small.textContent = row.link + (row.description ? ' · ' + row.description : '');
      main.appendChild(name);
      main.appendChild(meta);
      main.appendChild(small);
      item.appendChild(main);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const copyCode = document.createElement('button');
      copyCode.type = 'button';
      copyCode.dataset.act = 'copyTemplateCode';
      copyCode.textContent = 'copy code';
      copyCode.addEventListener('click', () => copyTemplateCode(row.code));
      actions.appendChild(copyCode);
      const copyLink = document.createElement('button');
      copyLink.type = 'button';
      copyLink.dataset.act = 'copyTemplateLink';
      copyLink.textContent = 'copy link';
      copyLink.addEventListener('click', () => copyTemplateLink(row.link));
      actions.appendChild(copyLink);
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.dataset.act = 'editTemplateRow';
      edit.textContent = 'edit';
      edit.addEventListener('click', () => fillTemplateEdit(row));
      actions.appendChild(edit);
      const sync = document.createElement('button');
      sync.type = 'button';
      sync.dataset.act = 'syncTemplateRow';
      sync.textContent = 'sync';
      sync.addEventListener('click', () => syncTemplateByCode(row.code, sync));
      actions.appendChild(sync);
      const del = document.createElement('button');
      del.type = 'button';
      del.dataset.act = 'deleteTemplateRow';
      del.textContent = 'delete';
      del.addEventListener('click', () => deleteTemplate(row, del));
      actions.appendChild(del);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  async function copyTemplateCode(code) {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setNotice('Template code copied.');
    } catch (_) {
      setNotice('Copy failed. The code stays in the panel.', 'bad');
    }
  }

  async function copyTemplateLink(link) {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setNotice('Template link copied.');
    } catch (_) {
      setNotice('Copy failed. The link stays in the panel.', 'bad');
    }
  }

  function fillTemplateEdit(row) {
    templateEditLoaded = row;
    if (field('tplCode')) field('tplCode').value = row.code;
    if (field('tplEditName')) field('tplEditName').value = row.name;
    if (field('tplEditDesc')) field('tplEditDesc').value = row.description;
    if (refs.tplEditNote) refs.tplEditNote.textContent = 'Editing template ' + row.code + '.';
    setNotice('Loaded template ' + row.code + ' for edit.');
  }

  function disarmTemplate(button) {
    templateArmed = '';
    if (templateTimer) {
      clearTimeout(templateTimer);
      templateTimer = null;
    }
    const target = button || shell.querySelector('[data-act="deleteGuildTemplate"][data-armed="1"], [data-act="deleteTemplateRow"][data-armed="1"]');
    if (target) {
      delete target.dataset.armed;
      target.textContent = target.dataset.act === 'deleteGuildTemplate' ? 'delete template' : 'delete';
    }
  }

  async function loadTemplates() {
    const guildId = await serverGuild(refs.tplNote, 'load templates', 'Template tools work in a server channel.');
    if (!guildId) return;
    const button = shell.querySelector('[data-act="loadTemplates"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.listGuildTemplates({ guildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.tplNote) refs.tplNote.textContent = result.error || 'Load templates failed.';
        setNotice(result.error || 'Load templates failed.', 'bad');
        logEntry('err', 'Load templates failed: ' + (result.error || 'unknown error'));
        return;
      }
      templateList = result.templates;
      templatesLoaded = true;
      templatesGuild = guildId;
      paintGuildTemplates();
      const text = 'Loaded ' + result.count + (result.count === 1 ? ' template.' : ' templates.');
      if (refs.tplNote) refs.tplNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · loaded ' + result.count + ' templates');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load templates';
      }
    }
  }

  async function createTemplate() {
    const guildId = await serverGuild(refs.tplNote, 'create a template', 'Template tools work in a server channel.');
    if (!guildId) return;
    const name = field('tplName') ? field('tplName').value.trim() : '';
    const description = field('tplDesc') ? field('tplDesc').value.trim() : '';
    if (!name) {
      if (refs.tplNote) refs.tplNote.textContent = 'Add a template name first.';
      setNotice('Add a template name first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="createTemplate"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Creating...';
    }
    try {
      const result = await API.createGuildTemplate({ guildId, name, description, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.tplNote) refs.tplNote.textContent = result.error || 'Create template failed.';
        setNotice(result.error || 'Create template failed.', 'bad');
        logEntry('err', 'Create template failed: ' + (result.error || 'unknown error'));
        return;
      }
      if (!templateList.some((item) => item.code === result.template.code)) templateList = templateList.concat([result.template]);
      templatesLoaded = true;
      paintGuildTemplates();
      const text = 'Created template ' + result.template.code + '.';
      if (refs.tplNote) refs.tplNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · created template ' + result.template.code);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'create template';
      }
    }
  }

  async function saveTemplate() {
    const guildId = await serverGuild(refs.tplEditNote, 'edit a template', 'Template tools work in a server channel.');
    if (!guildId) return;
    const code = field('tplCode') ? field('tplCode').value.trim() : '';
    if (!code) {
      if (refs.tplEditNote) refs.tplEditNote.textContent = 'Add a template code first.';
      setNotice('Add a template code first.', 'bad');
      return;
    }
    const nameRaw = field('tplEditName') ? field('tplEditName').value.trim() : '';
    const descRaw = field('tplEditDesc') ? field('tplEditDesc').value.trim() : '';
    const loaded = templateEditLoaded && templateEditLoaded.code === code ? templateEditLoaded : null;
    const options = { guildId, code, token: apiState.token, origin: apiOrigin() };
    if (nameRaw) options.name = nameRaw;
    if (descRaw !== '' || (loaded && loaded.description)) options.description = descRaw;
    if (!options.name && options.description === undefined) {
      if (refs.tplEditNote) refs.tplEditNote.textContent = 'Add a name or description first.';
      setNotice('Add a name or description first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="saveTemplate"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }
    try {
      const result = await API.modifyGuildTemplate(options);
      if (!result.ok) {
        if (refs.tplEditNote) refs.tplEditNote.textContent = result.error || 'Save template failed.';
        setNotice(result.error || 'Save template failed.', 'bad');
        logEntry('err', 'Save template failed: ' + (result.error || 'unknown error'));
        return;
      }
      const index = templateList.findIndex((item) => item.code === result.template.code);
      if (index >= 0) templateList[index] = result.template;
      else templateList = templateList.concat([result.template]);
      templateEditLoaded = result.template;
      paintGuildTemplates();
      const text = 'Saved template ' + result.template.code + '.';
      if (refs.tplEditNote) refs.tplEditNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · saved template ' + result.template.code);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'save template';
      }
    }
  }

  async function syncTemplateByCode(code, button) {
    const guildId = await serverGuild(refs.tplEditNote, 'sync a template', 'Template tools work in a server channel.');
    if (!guildId) return;
    if (!code) {
      if (refs.tplEditNote) refs.tplEditNote.textContent = 'Add a template code first.';
      setNotice('Add a template code first.', 'bad');
      return;
    }
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Syncing...';
    }
    try {
      const result = await API.syncGuildTemplate({ guildId, code, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.tplEditNote) refs.tplEditNote.textContent = result.error || 'Sync template failed.';
        setNotice(result.error || 'Sync template failed.', 'bad');
        logEntry('err', 'Sync template failed: ' + (result.error || 'unknown error'));
        return;
      }
      const index = templateList.findIndex((item) => item.code === result.template.code);
      if (index >= 0) templateList[index] = result.template;
      else templateList = templateList.concat([result.template]);
      templateEditLoaded = result.template;
      paintGuildTemplates();
      const text = 'Synced template ' + result.template.code + '.';
      if (refs.tplEditNote) refs.tplEditNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · synced template ' + result.template.code);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'sync';
      }
    }
  }

  function syncTemplateFromForm() {
    const code = field('tplCode') ? field('tplCode').value.trim() : '';
    if (!code) {
      if (refs.tplEditNote) refs.tplEditNote.textContent = 'Add a template code first.';
      setNotice('Add a template code first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="syncTemplate"]');
    syncTemplateByCode(code, button);
  }

  async function deleteTemplate(row, button) {
    const key = row.code;
    if (templateArmed === key) {
      disarmTemplate(button);
      const guildId = await serverGuild(refs.tplEditNote, 'delete a template', 'Template tools work in a server channel.');
      if (!guildId) return;
      if (button) {
        button.disabled = true;
        button.textContent = 'Deleting...';
      }
      try {
        const result = await API.deleteGuildTemplate({ guildId, code: row.code, token: apiState.token, origin: apiOrigin() });
        if (!result.ok) {
          if (refs.tplEditNote) refs.tplEditNote.textContent = result.error || 'Delete template failed.';
          setNotice(result.error || 'Delete template failed.', 'bad');
          logEntry('err', 'Delete template failed: ' + (result.error || 'unknown error'));
          return;
        }
        templateList = templateList.filter((item) => item.code !== row.code);
        if (templateEditLoaded && templateEditLoaded.code === row.code) templateEditLoaded = null;
        paintGuildTemplates();
        const text = 'Deleted template ' + row.code + '.';
        if (refs.tplEditNote) refs.tplEditNote.textContent = text;
        setNotice(text);
        logEntry('ok', channelLogLabel() + ' · deleted template ' + row.code);
      } finally {
        if (button) {
          button.disabled = false;
          button.textContent = button.dataset.act === 'deleteGuildTemplate' ? 'delete template' : 'delete';
        }
      }
      return;
    }
    templateArmed = key;
    if (button) {
      button.dataset.armed = '1';
      button.textContent = 'sure?';
    }
    setNotice('Press delete template again to remove ' + row.code + '.');
    if (templateTimer) clearTimeout(templateTimer);
    templateTimer = setTimeout(() => {
      if (templateArmed === key) disarmTemplate(button);
    }, 4000);
  }

  function deleteTemplateById(act) {
    const code = field('tplCode') ? field('tplCode').value.trim() : '';
    if (!code) {
      if (refs.tplEditNote) refs.tplEditNote.textContent = 'Add a template code first.';
      setNotice('Add a template code first.', 'bad');
      return;
    }
    const row = templateList.find((item) => item.code === code) || { code, name: code };
    const button = shell.querySelector('[data-act="' + act + '"]');
    deleteTemplate(row, button);
  }

  async function getTemplate() {
    if (!userToken(refs.tplEditNote, 'get a template')) return;
    const code = field('tplCode') ? field('tplCode').value.trim() : '';
    if (!code) {
      if (refs.tplEditNote) refs.tplEditNote.textContent = 'Add a template code first.';
      setNotice('Add a template code first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="getTemplate"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getGuildTemplate({ code, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.tplEditNote) refs.tplEditNote.textContent = result.error || 'Get template failed.';
        setNotice(result.error || 'Get template failed.', 'bad');
        logEntry('err', 'Get template failed: ' + (result.error || 'unknown error'));
        return;
      }
      const template = result.template;
      templateEditLoaded = template;
      if (field('tplCode')) field('tplCode').value = template.code;
      if (field('tplEditName')) field('tplEditName').value = template.name;
      if (field('tplEditDesc')) field('tplEditDesc').value = template.description;
      const text = 'Template: ' + template.name + ' · ' + template.usageCount + (template.usageCount === 1 ? ' use' : ' uses') + (template.sourceGuildName ? ' · ' + template.sourceGuildName : '') + '.';
      if (refs.tplEditNote) refs.tplEditNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · got template ' + template.code);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'get template';
      }
    }
  }

  function paintMyGuilds() {
    const box = refs.userGuildList;
    if (!box) return;
    box.textContent = '';
    const rows = Array.isArray(myGuildList) ? myGuildList : [];
    if (!rows.length) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row user-guild-row';
      const main = document.createElement('div');
      main.className = 'pin-main user-guild-main';
      const name = document.createElement('b');
      name.textContent = row.name || row.id;
      const meta = document.createElement('span');
      const bits = [];
      if (row.owner) bits.push('owner');
      if (row.memberCount) bits.push(row.memberCount + ' members');
      if (row.presenceCount) bits.push(row.presenceCount + ' online');
      if (row.features.length) bits.push(row.features.slice(0, 3).join(', '));
      meta.textContent = bits.join(' · ') || 'server';
      const small = document.createElement('small');
      small.textContent = 'ID ' + row.id;
      main.appendChild(name);
      main.appendChild(meta);
      main.appendChild(small);
      item.appendChild(main);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.dataset.act = 'copyMyGuildId';
      copy.textContent = 'copy';
      copy.addEventListener('click', () => copyMyGuildId(row.id));
      actions.appendChild(copy);
      const leave = document.createElement('button');
      leave.type = 'button';
      leave.dataset.act = 'leaveGuildRow';
      leave.textContent = 'leave';
      leave.addEventListener('click', () => leaveGuildRow(row, leave));
      actions.appendChild(leave);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  async function copyMyGuildId(id) {
    if (!id) return;
    try {
      await navigator.clipboard.writeText(id);
      setNotice('Server ID copied.');
    } catch (_) {
      setNotice('Copy failed. The ID stays in the panel.', 'bad');
    }
  }

  function disarmMyGuild(button) {
    myGuildArmed = '';
    if (myGuildTimer) {
      clearTimeout(myGuildTimer);
      myGuildTimer = null;
    }
    const target = button || shell.querySelector('[data-act="leaveGuildRow"][data-armed="1"]');
    if (target) {
      delete target.dataset.armed;
      target.textContent = 'leave';
    }
  }

  async function loadMyGuilds() {
    if (!userToken(refs.userGuildNote, 'load your servers')) return;
    const button = shell.querySelector('[data-act="loadMyGuilds"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.listMyGuilds({ token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.userGuildNote) refs.userGuildNote.textContent = result.error || 'Load servers failed.';
        setNotice(result.error || 'Load servers failed.', 'bad');
        logEntry('err', 'Load servers failed: ' + (result.error || 'unknown error'));
        return;
      }
      myGuildList = result.guilds;
      myGuildsLoaded = true;
      paintMyGuilds();
      const text = 'Loaded ' + result.count + (result.count === 1 ? ' server.' : ' servers.');
      if (refs.userGuildNote) refs.userGuildNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'loaded ' + result.count + ' servers');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'my servers';
      }
    }
  }

  async function leaveGuildRow(row, button) {
    const key = row.id;
    if (myGuildArmed === key) {
      disarmMyGuild(button);
      if (!userToken(refs.userGuildNote, 'leave a server')) return;
      if (button) {
        button.disabled = true;
        button.textContent = 'Leaving...';
      }
      try {
        const result = await API.leaveGuild({ guildId: row.id, token: apiState.token, origin: apiOrigin() });
        if (!result.ok) {
          if (refs.userGuildNote) refs.userGuildNote.textContent = result.error || 'Leave server failed.';
          setNotice(result.error || 'Leave server failed.', 'bad');
          logEntry('err', 'Leave server failed: ' + (result.error || 'unknown error'));
          return;
        }
        myGuildList = myGuildList.filter((item) => item.id !== row.id);
        paintMyGuilds();
        const text = 'Left server ' + (row.name || row.id) + '.';
        if (refs.userGuildNote) refs.userGuildNote.textContent = text;
        setNotice(text);
        logEntry('ok', 'left server ' + row.id);
      } finally {
        if (button) {
          button.disabled = false;
          button.textContent = 'leave';
        }
      }
      return;
    }
    myGuildArmed = key;
    if (button) {
      button.dataset.armed = '1';
      button.textContent = 'sure?';
    }
    setNotice('Press leave again to leave ' + (row.name || row.id) + '.');
    if (myGuildTimer) clearTimeout(myGuildTimer);
    myGuildTimer = setTimeout(() => {
      if (myGuildArmed === key) disarmMyGuild(button);
    }, 4000);
  }

  function paintDm() {
    const box = refs.dmList;
    if (!box) return;
    box.textContent = '';
    if (!dmChannel || !dmChannel.channelId) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const item = document.createElement('div');
    item.className = 'pin-row dm-row';
    const main = document.createElement('div');
    main.className = 'pin-main dm-main';
    const name = document.createElement('b');
    const names = dmChannel.recipients.map((item) => item.globalName || item.username || item.id).filter(Boolean);
    name.textContent = names.length ? 'DM with ' + names.join(', ') : 'DM channel';
    const small = document.createElement('small');
    small.textContent = 'ID ' + dmChannel.channelId;
    main.appendChild(name);
    main.appendChild(small);
    item.appendChild(main);
    const actions = document.createElement('div');
    actions.className = 'recent-actions';
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.dataset.act = 'copyDmChannel';
    copy.textContent = 'copy';
    copy.addEventListener('click', () => copyDmChannel());
    actions.appendChild(copy);
    const use = document.createElement('button');
    use.type = 'button';
    use.dataset.act = 'useDmChannel';
    use.textContent = 'use';
    use.addEventListener('click', () => useDmChannel());
    actions.appendChild(use);
    item.appendChild(actions);
    box.appendChild(item);
  }

  async function copyDmChannel() {
    if (!dmChannel || !dmChannel.channelId) return;
    try {
      await navigator.clipboard.writeText(dmChannel.channelId);
      setNotice('DM channel ID copied.');
    } catch (_) {
      setNotice('Copy failed. The ID stays in the panel.', 'bad');
    }
  }

  function useDmChannel() {
    if (!dmChannel || !dmChannel.channelId) return;
    if (state === 'running' || state === 'waiting' || state === 'window' || state === 'paused' || state === 'scheduled') {
      setNotice('Stop the run before changing the target.', 'bad');
      return;
    }
    readApiFields();
    const id = dmChannel.channelId;
    const first = dmChannel.recipients[0] || {};
    const name = first.globalName || first.username || 'dm';
    apiState.channelId = id;
    if (field('apiChannel')) field('apiChannel').value = id;
    saveApi();
    apiChannel = {
      ok: true,
      id,
      name,
      type: 1,
      typeName: 'dm',
      direct: true,
      sendable: true,
      nsfw: false,
      guildId: '',
      parentId: '',
      topic: '',
      slowmode: 0,
      flags: 0,
      availableTags: [],
    };
    targetInfo[id] = apiChannel;
    rememberChannel({ id, name });
    paintApi();
    paint();
    setNotice('DM channel ' + id + ' is the target.');
    logEntry('ok', 'Target set to DM channel ' + id + '.');
  }

  async function createDm() {
    if (!userToken(refs.dmNote, 'create a DM')) return;
    const recipientId = field('dmUserId') ? field('dmUserId').value.trim() : '';
    if (!API.channelId(recipientId)) {
      if (refs.dmNote) refs.dmNote.textContent = 'Add a user ID first.';
      setNotice('Add a user ID first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="createDm"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Opening...';
    }
    try {
      const result = await API.createDm({ recipientId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.dmNote) refs.dmNote.textContent = result.error || 'Create DM failed.';
        setNotice(result.error || 'Create DM failed.', 'bad');
        logEntry('err', 'Create DM failed: ' + (result.error || 'unknown error'));
        return;
      }
      dmChannel = { channelId: result.channelId, recipients: result.recipients };
      paintDm();
      const text = 'DM channel ready: ' + result.channelId + '.';
      if (refs.dmNote) refs.dmNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'opened DM channel ' + result.channelId);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'create DM';
      }
    }
  }

  async function sendTyping() {
    if (!userToken(refs.typingNote, 'send a typing indicator')) return;
    const raw = field('typingChannel') ? field('typingChannel').value.trim() : '';
    const channelId = raw || apiState.channelId || '';
    if (!API.channelId(channelId)) {
      if (refs.typingNote) refs.typingNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="sendTyping"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Sending...';
    }
    try {
      const result = await API.sendTyping({ channelId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.typingNote) refs.typingNote.textContent = result.error || 'Send typing failed.';
        setNotice(result.error || 'Send typing failed.', 'bad');
        logEntry('err', 'Send typing failed: ' + (result.error || 'unknown error'));
        return;
      }
      const text = 'Typing sent to ' + channelId + '.';
      if (refs.typingNote) refs.typingNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'sent typing to ' + channelId);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'send typing';
      }
    }
  }

  function paintUserLookup() {
    const box = refs.userLookupList;
    if (!box) return;
    box.textContent = '';
    const user = userLookup;
    if (!user || !user.id) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const item = document.createElement('div');
    item.className = 'pin-row user-lookup-row';
    const main = document.createElement('div');
    main.className = 'pin-main user-lookup-main';
    const name = document.createElement('b');
    name.textContent = user.globalName ? user.globalName + ' (@' + user.username + ')' : '@' + user.username;
    const meta = document.createElement('span');
    const bits = [user.bot ? 'bot' : 'user', 'ID ' + user.id];
    if (user.primaryGuild && user.primaryGuild.tag) bits.push('tag ' + user.primaryGuild.tag);
    if (user.createdAt) bits.push('created ' + user.createdAt.slice(0, 10));
    meta.textContent = bits.join(' · ');
    const small = document.createElement('small');
    const extra = [];
    if (user.avatar) extra.push('avatar ' + user.avatar);
    if (user.banner) extra.push('banner ' + user.banner);
    if (user.flags) extra.push('flags ' + user.flags);
    small.textContent = extra.join(' · ') || 'no avatar or banner';
    main.appendChild(name);
    main.appendChild(meta);
    main.appendChild(small);
    item.appendChild(main);
    const actions = document.createElement('div');
    actions.className = 'recent-actions';
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.dataset.act = 'copyUserLookupId';
    copy.textContent = 'copy';
    copy.addEventListener('click', () => copyUserLookupId(user.id));
    actions.appendChild(copy);
    item.appendChild(actions);
    box.appendChild(item);
  }

  async function copyUserLookupId(id) {
    if (!id) return;
    try {
      await navigator.clipboard.writeText(id);
      setNotice('User ID copied.');
    } catch (_) {
      setNotice('Copy failed. The ID stays in the panel.', 'bad');
    }
  }

  async function getUser() {
    if (!userToken(refs.userLookupNote, 'look up a user')) return;
    const userId = field('userLookupId') ? field('userLookupId').value.trim() : '';
    if (!API.channelId(userId)) {
      if (refs.userLookupNote) refs.userLookupNote.textContent = 'Add a user ID first.';
      setNotice('Add a user ID first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="getUser"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getUser({ userId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.userLookupNote) refs.userLookupNote.textContent = result.error || 'Get user failed.';
        setNotice(result.error || 'Get user failed.', 'bad');
        logEntry('err', 'Get user failed: ' + (result.error || 'unknown error'));
        return;
      }
      userLookup = result.user;
      paintUserLookup();
      const text = 'Loaded user @' + result.user.username + '.';
      if (refs.userLookupNote) refs.userLookupNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'loaded user ' + result.user.id);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'get user';
      }
    }
  }

  function paintMyMemberNote() {
    if (!refs.myMemberNote) return;
    if (!myMemberLoaded || !myMemberInfo) {
      refs.myMemberNote.textContent = 'Load your member profile first, then save.';
      return;
    }
    const name = myMemberInfo.nick || myMemberInfo.username || 'me';
    const bits = ['my member: ' + name];
    if (myMemberInfo.roles.length) bits.push(myMemberInfo.roles.length + (myMemberInfo.roles.length === 1 ? ' role' : ' roles'));
    if (myMemberInfo.bio) bits.push('bio set');
    if (myMemberAvatarData) bits.push('new avatar');
    if (myMemberBannerData) bits.push('new banner');
    refs.myMemberNote.textContent = bits.join(' · ') + '.';
  }

  function readMyMemberFile(kind, file) {
    const label = kind === 'banner' ? 'Banner' : 'Avatar';
    const setData = (value) => {
      if (kind === 'banner') myMemberBannerData = value;
      else myMemberAvatarData = value;
      paintMyMemberNote();
    };
    if (!file) {
      setData(null);
      return;
    }
    const name = String(file.name || 'image');
    const lower = name.toLowerCase();
    const type = String(file.type || '').toLowerCase();
    const okType = type === 'image/png' || type === 'image/jpeg' || type === 'image/jpg' || type === 'image/gif' || /\.(png|jpg|jpeg|gif)$/.test(lower);
    if (!okType) {
      setData(null);
      if (refs.myMemberNote) refs.myMemberNote.textContent = 'Pick a PNG, JPG or GIF file.';
      setNotice('Pick a PNG, JPG or GIF file.', 'bad');
      return;
    }
    if (file.size > API.IMAGE_DATA_MAX_BYTES) {
      setData(null);
      if (refs.myMemberNote) refs.myMemberNote.textContent = label + ' must be 10 MB or less.';
      setNotice(label + ' must be 10 MB or less.', 'bad');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      let dataUri = String(reader.result || '');
      if (!/^data:image\/(png|jpeg|jpg|gif);base64,/.test(dataUri)) {
        const comma = dataUri.indexOf(',');
        if (comma === -1) {
          setData(null);
          if (refs.myMemberNote) refs.myMemberNote.textContent = 'Could not read that file.';
          setNotice('Could not read that file.', 'bad');
          return;
        }
        let mime = 'image/png';
        if (/\.jpe?g$/.test(lower)) mime = 'image/jpeg';
        else if (/\.gif$/.test(lower)) mime = 'image/gif';
        dataUri = 'data:' + mime + ';base64,' + dataUri.slice(comma + 1);
      }
      setData({ name, bytes: file.size, dataUri });
      setNotice(label + ' ready.');
    };
    reader.onerror = () => {
      setData(null);
      if (refs.myMemberNote) refs.myMemberNote.textContent = 'Could not read that file.';
      setNotice('Could not read that file.', 'bad');
    };
    reader.readAsDataURL(file);
  }

  async function loadMyMember() {
    const guildId = await serverGuild(refs.myMemberNote, 'load your member profile', 'Member tools work in a server channel.');
    if (!guildId) return;
    const button = shell.querySelector('[data-act="loadMyMember"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getMyMember({ guildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.myMemberNote) refs.myMemberNote.textContent = result.error || 'Load my member failed.';
        setNotice(result.error || 'Load my member failed.', 'bad');
        logEntry('err', 'Load my member failed: ' + (result.error || 'unknown error'));
        return;
      }
      myMemberInfo = result.member;
      myMemberLoaded = true;
      if (field('myMemberNick')) field('myMemberNick').value = myMemberInfo.nick;
      if (field('myMemberBio')) field('myMemberBio').value = myMemberInfo.bio;
      paintMyMemberNote();
      const text = 'Loaded my member: ' + (myMemberInfo.nick || myMemberInfo.username || 'me') + '.';
      if (refs.myMemberNote) refs.myMemberNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · loaded my member');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load my member';
      }
    }
  }

  async function saveMyMember() {
    const guildId = await serverGuild(refs.myMemberNote, 'save your member profile', 'Member tools work in a server channel.');
    if (!guildId) return;
    const nickRaw = field('myMemberNick') ? field('myMemberNick').value.trim() : '';
    const bioRaw = field('myMemberBio') ? field('myMemberBio').value.trim() : '';
    const reason = field('myMemberReason') ? field('myMemberReason').value.trim() : '';
    const loaded = myMemberLoaded ? myMemberInfo : null;
    const options = { guildId, reason, token: apiState.token, origin: apiOrigin() };
    if (nickRaw !== '' || (loaded && loaded.nick)) options.nick = nickRaw;
    if (bioRaw !== '' || (loaded && loaded.bio)) options.bio = bioRaw;
    if (myMemberAvatarData) options.avatar = myMemberAvatarData.dataUri;
    if (myMemberBannerData) options.banner = myMemberBannerData.dataUri;
    if (options.nick === undefined && options.bio === undefined && options.avatar === undefined && options.banner === undefined) {
      if (refs.myMemberNote) refs.myMemberNote.textContent = 'Add a nick, bio, avatar or banner first.';
      setNotice('Add a nick, bio, avatar or banner first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="saveMyMember"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }
    try {
      const result = await API.modifyMyMember(options);
      if (!result.ok) {
        if (refs.myMemberNote) refs.myMemberNote.textContent = result.error || 'Save my member failed.';
        setNotice(result.error || 'Save my member failed.', 'bad');
        logEntry('err', 'Save my member failed: ' + (result.error || 'unknown error'));
        return;
      }
      myMemberInfo = result.member;
      myMemberLoaded = true;
      myMemberAvatarData = null;
      myMemberBannerData = null;
      paintMyMemberNote();
      const text = 'Saved my member: ' + (myMemberInfo.nick || myMemberInfo.username || 'me') + '.';
      if (refs.myMemberNote) refs.myMemberNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · saved my member');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'save my member';
      }
    }
  }

  // Round 137: fold filter, profile editor and channel settings helpers.
  function foldFilterFolds() {
    const box = refs.apiBox || shell.querySelector('#apiBox');
    if (!box) return [];
    return Array.from(box.querySelectorAll('details.embed-box'));
  }

  function foldFilterMatch(fold, words) {
    const summary = fold.querySelector('summary');
    const text = ((summary ? summary.textContent : '') + ' ' + (fold.id || '')).toLowerCase();
    return words.every((word) => text.includes(word));
  }

  function paintFoldFilter() {
    const folds = foldFilterFolds();
    const raw = field('foldFilter') ? field('foldFilter').value : '';
    const words = raw.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const fold of folds) {
      const on = !words.length || foldFilterMatch(fold, words);
      fold.classList.toggle('fold-off', !on);
      if (on) shown += 1;
    }
    if (words.length && shown === 1) {
      for (const fold of folds) {
        if (!fold.classList.contains('fold-off')) fold.open = true;
      }
    }
    if (refs.foldFilterNote) {
      if (!folds.length) refs.foldFilterNote.textContent = 'no tools';
      else if (!words.length) refs.foldFilterNote.textContent = folds.length + (folds.length === 1 ? ' tool' : ' tools');
      else if (!shown) refs.foldFilterNote.textContent = 'no tools match';
      else refs.foldFilterNote.textContent = shown + ' of ' + folds.length + (folds.length === 1 ? ' tool' : ' tools');
    }
    if (refs.foldFilterRow) refs.foldFilterRow.dataset.filtered = words.length ? '1' : '';
  }

  function clearFoldFilter() {
    if (field('foldFilter')) field('foldFilter').value = '';
    paintFoldFilter();
    if (field('foldFilter')) field('foldFilter').focus();
  }

  function profileName(user) {
    if (!user) return 'me';
    return user.globalName ? user.globalName + ' (@' + user.username + ')' : '@' + user.username;
  }

  function disarmProfile() {
    profileArmed = '';
    if (profileTimer) {
      clearTimeout(profileTimer);
      profileTimer = null;
    }
  }

  function paintProfileHint() {
    if (!refs.profileHint) return;
    const usernameInput = field('profileUsername');
    const username = usernameInput ? API.usernameValue(usernameInput.value) : '';
    const loadedName = profileLoaded && profileInfo ? profileInfo.username : '';
    const changes = [];
    if (username && username !== loadedName) {
      const short = username.length > 24 ? username.slice(0, 24) + '...' : username;
      changes.push('renames to "' + short + '"');
    }
    if (profileAvatarData) changes.push('new avatar');
    if (profileBannerData) changes.push('new banner');
    if (changes.length) {
      refs.profileHint.textContent = changes.join(' · ');
      return;
    }
    if (profileLoaded && profileInfo) {
      refs.profileHint.textContent = 'my profile: @' + profileInfo.username;
      return;
    }
    refs.profileHint.textContent = 'optional · my account name, avatar and banner';
  }

  function paintProfileNote() {
    if (!refs.profileNote) return;
    if (profileArmed) {
      refs.profileNote.textContent = 'Press save profile again to change the username to ' + profileArmed + '.';
      return;
    }
    if (!profileLoaded || !profileInfo) {
      refs.profileNote.textContent = 'Load your profile first, then save.';
      return;
    }
    const bits = ['my profile: ' + profileName(profileInfo)];
    if (profileAvatarData) bits.push('new avatar');
    if (profileBannerData) bits.push('new banner');
    refs.profileNote.textContent = bits.join(' · ') + '.';
  }

  function paintProfile() {
    const box = refs.profileList;
    if (!box) return;
    box.textContent = '';
    const user = profileInfo;
    if (!user || !user.id) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const item = document.createElement('div');
    item.className = 'pin-row profile-row';
    const main = document.createElement('div');
    main.className = 'pin-main profile-main';
    const name = document.createElement('b');
    name.textContent = profileName(user);
    const meta = document.createElement('span');
    const bits = ['ID ' + user.id];
    if (user.primaryGuild && user.primaryGuild.tag) bits.push('tag ' + user.primaryGuild.tag);
    if (user.createdAt) bits.push('created ' + user.createdAt.slice(0, 10));
    meta.textContent = bits.join(' · ');
    const small = document.createElement('small');
    const extra = [];
    extra.push(user.avatar ? 'avatar ' + user.avatar : 'no avatar');
    extra.push(user.banner ? 'banner ' + user.banner : 'no banner');
    if (user.flags) extra.push('flags ' + user.flags);
    small.textContent = extra.join(' · ');
    main.appendChild(name);
    main.appendChild(meta);
    main.appendChild(small);
    item.appendChild(main);
    const actions = document.createElement('div');
    actions.className = 'recent-actions';
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.dataset.act = 'copyProfileId';
    copy.textContent = 'copy';
    copy.addEventListener('click', () => copyProfileId(user.id));
    actions.appendChild(copy);
    item.appendChild(actions);
    box.appendChild(item);
  }

  async function copyProfileId(id) {
    if (!id) return;
    try {
      await navigator.clipboard.writeText(id);
      setNotice('Profile ID copied.');
    } catch (_) {
      setNotice('Copy failed. The ID stays in the panel.', 'bad');
    }
  }

  function readProfileFile(kind, file) {
    const label = kind === 'banner' ? 'Banner' : 'Avatar';
    const setData = (value) => {
      if (kind === 'banner') profileBannerData = value;
      else profileAvatarData = value;
      paintProfileHint();
      paintProfileNote();
    };
    if (!file) {
      setData(null);
      return;
    }
    const name = String(file.name || 'image');
    const lower = name.toLowerCase();
    const type = String(file.type || '').toLowerCase();
    const okType = type === 'image/png' || type === 'image/jpeg' || type === 'image/jpg' || type === 'image/gif' || /\.(png|jpg|jpeg|gif)$/.test(lower);
    if (!okType) {
      setData(null);
      if (refs.profileNote) refs.profileNote.textContent = 'Pick a PNG, JPG or GIF file.';
      setNotice('Pick a PNG, JPG or GIF file.', 'bad');
      return;
    }
    if (file.size > API.IMAGE_DATA_MAX_BYTES) {
      setData(null);
      if (refs.profileNote) refs.profileNote.textContent = label + ' must be 10 MB or less.';
      setNotice(label + ' must be 10 MB or less.', 'bad');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      let dataUri = String(reader.result || '');
      if (!/^data:image\/(png|jpeg|jpg|gif);base64,/.test(dataUri)) {
        const comma = dataUri.indexOf(',');
        if (comma === -1) {
          setData(null);
          if (refs.profileNote) refs.profileNote.textContent = 'Could not read that file.';
          setNotice('Could not read that file.', 'bad');
          return;
        }
        let mime = 'image/png';
        if (/\.jpe?g$/.test(lower)) mime = 'image/jpeg';
        else if (/\.gif$/.test(lower)) mime = 'image/gif';
        dataUri = 'data:' + mime + ';base64,' + dataUri.slice(comma + 1);
      }
      setData({ name, bytes: file.size, dataUri });
      setNotice(label + ' ready.');
    };
    reader.onerror = () => {
      setData(null);
      if (refs.profileNote) refs.profileNote.textContent = 'Could not read that file.';
      setNotice('Could not read that file.', 'bad');
    };
    reader.readAsDataURL(file);
  }

  async function loadProfile() {
    if (!userToken(refs.profileNote, 'load your profile')) return;
    const button = shell.querySelector('[data-act="loadProfile"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getCurrentUser({ token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.profileNote) refs.profileNote.textContent = result.error || 'Load profile failed.';
        setNotice(result.error || 'Load profile failed.', 'bad');
        logEntry('err', 'Load profile failed: ' + (result.error || 'unknown error'));
        return;
      }
      profileInfo = result.user;
      profileLoaded = true;
      disarmProfile();
      if (field('profileUsername')) field('profileUsername').value = profileInfo.username;
      paintProfile();
      paintProfileHint();
      paintProfileNote();
      const text = 'Loaded profile @' + profileInfo.username + '.';
      if (refs.profileNote) refs.profileNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'profile · loaded @' + profileInfo.username);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load profile';
      }
    }
  }

  async function saveProfile() {
    if (!userToken(refs.profileNote, 'save your profile')) return;
    const usernameInput = field('profileUsername');
    const username = usernameInput ? API.usernameValue(usernameInput.value) : '';
    const loadedName = profileLoaded && profileInfo ? profileInfo.username : '';
    const options = { token: apiState.token, origin: apiOrigin() };
    const wantsUsername = username !== '' && username !== loadedName;
    if (wantsUsername) {
      const usernameError = API.usernameCheck(username);
      if (usernameError) {
        if (refs.profileNote) refs.profileNote.textContent = usernameError;
        setNotice(usernameError, 'bad');
        return;
      }
      if (profileArmed !== username) {
        disarmProfile();
        profileArmed = username;
        paintProfileHint();
        paintProfileNote();
        const text = 'Press save profile again to change the username to ' + username + '.';
        if (refs.profileNote) refs.profileNote.textContent = text;
        setNotice(text);
        profileTimer = setTimeout(() => {
          if (profileArmed === username) {
            disarmProfile();
            paintProfileHint();
            paintProfileNote();
          }
        }, 5000);
        return;
      }
    }
    if (wantsUsername) options.username = username;
    if (profileAvatarData) options.avatar = profileAvatarData.dataUri;
    if (profileBannerData) options.banner = profileBannerData.dataUri;
    if (options.username === undefined && options.avatar === undefined && options.banner === undefined) {
      const text = profileLoaded ? 'Nothing changed.' : 'Add a username, avatar or banner first.';
      if (refs.profileNote) refs.profileNote.textContent = text;
      if (profileLoaded) setNotice('Nothing changed.');
      else setNotice('Add a username, avatar or banner first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="saveProfile"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }
    try {
      const result = await API.modifyCurrentUser(options);
      if (!result.ok) {
        disarmProfile();
        if (refs.profileNote) refs.profileNote.textContent = result.error || 'Save profile failed.';
        setNotice(result.error || 'Save profile failed.', 'bad');
        logEntry('err', 'Save profile failed: ' + (result.error || 'unknown error'));
        return;
      }
      profileInfo = result.user;
      profileLoaded = true;
      profileAvatarData = null;
      profileBannerData = null;
      disarmProfile();
      if (field('profileUsername')) field('profileUsername').value = profileInfo.username;
      if (field('profileAvatar')) field('profileAvatar').value = '';
      if (field('profileBanner')) field('profileBanner').value = '';
      paintProfile();
      paintProfileHint();
      paintProfileNote();
      const text = 'Saved profile @' + profileInfo.username + '.';
      if (refs.profileNote) refs.profileNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'profile · saved @' + profileInfo.username);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'save profile';
      }
    }
  }

  function channelEditReactionText(loaded) {
    if (!loaded || !loaded.defaultReactionEmoji) return '';
    const emoji = loaded.defaultReactionEmoji;
    if (emoji.emojiId) return emoji.emojiId;
    return emoji.emojiName || '';
  }

  function channelEditTagsText(loaded) {
    if (!loaded || !Array.isArray(loaded.availableTags)) return '';
    return loaded.availableTags.map((tag) => {
      if (tag.emojiId) return tag.name + ' | ' + tag.emojiId;
      if (tag.emojiName) return tag.name + ' | ' + tag.emojiName;
      return tag.name;
    }).join('\n');
  }

  function channelEditTagList(text, loaded) {
    const lines = String(text || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const old = loaded && Array.isArray(loaded.availableTags) ? loaded.availableTags : [];
    return lines.map((line) => {
      const parts = line.split('|');
      const name = parts[0].trim();
      const emoji = parts.slice(1).join('|').trim();
      const match = old.find((tag) => tag.name === name);
      const item = { name, emoji };
      if (match && match.id) item.id = match.id;
      if (match && match.moderated) item.moderated = true;
      return item;
    });
  }

  function paintChannelEditFields() {
    const loaded = channelEditLoaded;
    if (!loaded) return;
    if (field('channelEditName')) field('channelEditName').value = loaded.name;
    if (field('channelEditTopic')) field('channelEditTopic').value = loaded.topic;
    if (field('channelEditSlow')) field('channelEditSlow').value = String(loaded.slowmode);
    if (field('channelEditNsfw')) field('channelEditNsfw').checked = loaded.nsfw;
    if (field('channelEditBitrate')) field('channelEditBitrate').value = loaded.bitrate ? String(loaded.bitrate) : '';
    if (field('channelEditUserLimit')) field('channelEditUserLimit').value = String(loaded.userLimit || 0);
    if (field('channelEditRegion')) field('channelEditRegion').value = loaded.rtcRegion || '';
    if (field('channelEditArchive')) field('channelEditArchive').value = loaded.defaultAutoArchiveDuration ? String(loaded.defaultAutoArchiveDuration) : '';
    if (field('channelEditThreadSlow')) field('channelEditThreadSlow').value = String(loaded.defaultThreadRateLimitPerUser || 0);
    if (field('channelEditSort')) field('channelEditSort').value = loaded.defaultSortOrder === null || loaded.defaultSortOrder === undefined ? '' : String(loaded.defaultSortOrder);
    if (field('channelEditLayout')) field('channelEditLayout').value = String(loaded.defaultForumLayout || 0);
    if (field('channelEditReaction')) field('channelEditReaction').value = channelEditReactionText(loaded);
    if (field('channelEditTags')) field('channelEditTags').value = channelEditTagsText(loaded);
    if (field('channelEditReason')) field('channelEditReason').value = '';
  }

  // Round 138: polls, soundboard send and edit, voice states, server invites,
  // invite target users and server webhooks.
  async function copyRowValue(text, label) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setNotice(label + ' copied.');
    } catch (_) {
      setNotice('Copy failed. The value stays in the panel.', 'bad');
    }
  }

  function pollAnswerLabel(answer) {
    const emoji = answer.emojiName || (answer.emojiId ? 'emoji ' + answer.emojiId : '');
    const text = answer.text || ('answer ' + answer.answerId);
    return (emoji ? emoji + ' ' : '') + text;
  }

  function disarmPoll() {
    pollArmed = '';
    if (pollTimer) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
  }

  function paintPollVoters() {
    const box = refs.pollVoterList;
    if (!box) return;
    const rows = Array.isArray(pollVoters) ? pollVoters : [];
    box.hidden = !rows.length;
    box.textContent = '';
    if (!rows.length) return;
    for (const user of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row poll-voter-row';
      item.dataset.userId = user.id;
      const main = document.createElement('div');
      main.className = 'pin-main poll-voter-main';
      const name = document.createElement('b');
      name.textContent = user.globalName ? user.globalName + ' (@' + user.username + ')' : '@' + (user.username || user.id);
      const meta = document.createElement('span');
      meta.textContent = 'ID ' + user.id + (user.bot ? ' · bot' : '');
      main.appendChild(name);
      main.appendChild(meta);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.dataset.act = 'copyPollVoterId';
      copy.dataset.id = user.id;
      copy.textContent = 'copy';
      copy.addEventListener('click', () => copyRowValue(user.id, 'User ID'));
      actions.appendChild(copy);
      item.appendChild(main);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  function paintPollResult() {
    const box = refs.pollResultList;
    if (!box) return;
    const result = pollResult;
    box.textContent = '';
    if (!result || !result.poll) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const poll = result.poll;
    const item = document.createElement('div');
    item.className = 'pin-row poll-result-row';
    item.dataset.messageId = result.messageId || '';
    const main = document.createElement('div');
    main.className = 'pin-main poll-result-main';
    const title = document.createElement('b');
    title.textContent = poll.question || 'Poll';
    const meta = document.createElement('span');
    const bits = ['message ' + (result.messageId || '?'), poll.finalized ? 'ended' : 'open'];
    if (poll.expiry) bits.push('ends ' + poll.expiry);
    if (poll.allowMultiselect) bits.push('multi pick');
    meta.textContent = bits.join(' · ');
    main.appendChild(title);
    main.appendChild(meta);
    if (!poll.answers.length) {
      const empty = document.createElement('small');
      empty.textContent = 'No answers in the reply.';
      main.appendChild(empty);
    }
    for (const answer of poll.answers) {
      const line = document.createElement('small');
      line.textContent = answer.answerId + '. ' + pollAnswerLabel(answer) + ' · ' + answer.count + (answer.count === 1 ? ' vote' : ' votes') + (answer.meVoted ? ' · my vote' : '');
      main.appendChild(line);
    }
    item.appendChild(main);
    box.appendChild(item);
  }

  async function loadPollVoters() {
    if (!userToken(refs.pollsNote, 'load poll voters')) return;
    const channelId = apiState.channelId;
    if (!API.channelId(channelId)) {
      if (refs.pollsNote) refs.pollsNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const messageId = field('pollMessageId') ? field('pollMessageId').value.trim() : '';
    if (!API.messageId(messageId)) {
      if (refs.pollsNote) refs.pollsNote.textContent = 'Message ID must be 15 to 22 digits.';
      setNotice('Message ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const answerRaw = field('pollAnswerId') ? field('pollAnswerId').value.trim() : '1';
    const answerId = Number(answerRaw);
    if (!Number.isInteger(answerId) || answerId < API.POLL_ANSWER_ID_MIN || answerId > API.POLL_ANSWER_ID_MAX) {
      if (refs.pollsNote) refs.pollsNote.textContent = 'Answer ID must be 1 to 10.';
      setNotice('Answer ID must be 1 to 10.', 'bad');
      return;
    }
    const limitRaw = field('pollVoterLimit') ? field('pollVoterLimit').value.trim() : '25';
    const limit = Number(limitRaw);
    if (!Number.isInteger(limit) || limit < 1 || limit > API.POLL_VOTERS_LIMIT_MAX) {
      if (refs.pollsNote) refs.pollsNote.textContent = 'Limit must be 1 to 100.';
      setNotice('Limit must be 1 to 100.', 'bad');
      return;
    }
    const after = field('pollVoterAfter') ? field('pollVoterAfter').value.trim() : '';
    if (after && !API.messageId(after)) {
      if (refs.pollsNote) refs.pollsNote.textContent = 'After user ID must be 15 to 22 digits.';
      setNotice('After user ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadPollVoters"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getPollVoters({ channelId, messageId, answerId, limit, after, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.pollsNote) refs.pollsNote.textContent = result.error || 'Load voters failed.';
        setNotice(result.error || 'Load voters failed.', 'bad');
        logEntry('err', 'Load poll voters failed: ' + (result.error || 'unknown error'));
        return;
      }
      pollVoters = result.users;
      pollVotersLoaded = true;
      paintPollVoters();
      const text = pollVoters.length
        ? 'Loaded ' + pollVoters.length + (pollVoters.length === 1 ? ' voter for answer ' : ' voters for answer ') + answerId + '.'
        : 'No voters for answer ' + answerId + '.';
      if (refs.pollsNote) refs.pollsNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · loaded ' + pollVoters.length + (pollVoters.length === 1 ? ' poll voter' : ' poll voters'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load voters';
      }
    }
  }

  async function endPoll() {
    if (!userToken(refs.pollsNote, 'end a poll')) return;
    const channelId = apiState.channelId;
    if (!API.channelId(channelId)) {
      if (refs.pollsNote) refs.pollsNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const messageId = field('pollMessageId') ? field('pollMessageId').value.trim() : '';
    if (!API.messageId(messageId)) {
      if (refs.pollsNote) refs.pollsNote.textContent = 'Message ID must be 15 to 22 digits.';
      setNotice('Message ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="endPoll"]');
    if (!button || button.disabled) return;
    if (pollArmed !== messageId) {
      disarmPoll();
      pollArmed = messageId;
      button.dataset.armed = '1';
      button.textContent = 'sure?';
      const text = 'Press end poll again to close the poll on message ' + messageId + '.';
      if (refs.pollsNote) refs.pollsNote.textContent = text;
      setNotice(text);
      pollTimer = setTimeout(() => {
        if (pollArmed === messageId) {
          disarmPoll();
          if (button.isConnected) {
            button.disabled = false;
            button.textContent = 'end poll';
            delete button.dataset.armed;
          }
        }
      }, 4000);
      return;
    }
    disarmPoll();
    button.disabled = true;
    button.textContent = 'Ending...';
    try {
      const result = await API.endPoll({ channelId, messageId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.pollsNote) refs.pollsNote.textContent = result.error || 'End poll failed.';
        setNotice(result.error || 'End poll failed.', 'bad');
        logEntry('err', 'End poll failed: ' + (result.error || 'unknown error'));
        return;
      }
      pollResult = { messageId: result.messageId, poll: result.poll };
      paintPollResult();
      const text = 'Poll ended on message ' + result.messageId + '.';
      if (refs.pollsNote) refs.pollsNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · ended poll on message ' + result.messageId);
    } finally {
      if (button.isConnected) {
        button.disabled = false;
        button.textContent = 'end poll';
        delete button.dataset.armed;
      }
    }
  }

  async function sendSound() {
    if (!userToken(refs.soundSendNote, 'send a sound')) return;
    const channelId = (field('soundSendChannel') ? field('soundSendChannel').value.trim() : '') || apiState.channelId;
    if (!API.channelId(channelId)) {
      if (refs.soundSendNote) refs.soundSendNote.textContent = 'Channel ID must be 15 to 22 digits.';
      setNotice('Channel ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const soundId = field('soundSendId') ? field('soundSendId').value.trim() : '';
    if (!API.messageId(soundId)) {
      if (refs.soundSendNote) refs.soundSendNote.textContent = 'Sound ID must be 15 to 22 digits.';
      setNotice('Sound ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const sourceGuildId = field('soundSendGuild') ? field('soundSendGuild').value.trim() : '';
    if (sourceGuildId && !API.messageId(sourceGuildId)) {
      if (refs.soundSendNote) refs.soundSendNote.textContent = 'Source server ID must be 15 to 22 digits.';
      setNotice('Source server ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="sendSound"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Sending...';
    }
    try {
      const result = await API.sendSoundboardSound({ channelId, soundId, sourceGuildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.soundSendNote) refs.soundSendNote.textContent = result.error || 'Send sound failed.';
        setNotice(result.error || 'Send sound failed.', 'bad');
        logEntry('err', 'Send sound failed: ' + (result.error || 'unknown error'));
        return;
      }
      const text = 'Sound ' + soundId + ' sent to channel ' + channelId + '.';
      if (refs.soundSendNote) refs.soundSendNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'soundboard · sent sound ' + soundId + ' to channel ' + channelId);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'send sound';
      }
    }
  }

  function soundEditEmojiText(sound) {
    if (!sound) return '';
    return sound.emojiId || sound.emojiName || '';
  }

  function fillSoundEdit(sound) {
    soundEditLoaded = sound;
    if (field('soundEditId')) field('soundEditId').value = sound.id;
    if (field('soundEditName')) field('soundEditName').value = sound.name || '';
    if (field('soundEditVolume')) field('soundEditVolume').value = String(sound.volume);
    if (field('soundEditEmoji')) field('soundEditEmoji').value = soundEditEmojiText(sound);
    if (field('soundEditReason')) field('soundEditReason').value = '';
  }

  async function loadSound() {
    const guildId = await serverGuild(refs.soundEditNote, 'load a sound', 'Sounds work in a server channel.');
    if (!guildId) return;
    const soundId = field('soundEditId') ? field('soundEditId').value.trim() : '';
    if (!API.messageId(soundId)) {
      if (refs.soundEditNote) refs.soundEditNote.textContent = 'Sound ID must be 15 to 22 digits.';
      setNotice('Sound ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadSound"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getGuildSoundboardSound({ guildId, soundId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.soundEditNote) refs.soundEditNote.textContent = result.error || 'Load sound failed.';
        setNotice(result.error || 'Load sound failed.', 'bad');
        logEntry('err', 'Load sound failed: ' + (result.error || 'unknown error'));
        return;
      }
      fillSoundEdit(result.sound);
      const text = 'Loaded sound "' + (result.sound.name || result.sound.id) + '".';
      if (refs.soundEditNote) refs.soundEditNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'soundboard · loaded sound ' + result.sound.id);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load sound';
      }
    }
  }

  async function saveSound() {
    const guildId = await serverGuild(refs.soundEditNote, 'save a sound', 'Sounds work in a server channel.');
    if (!guildId) return;
    const soundId = field('soundEditId') ? field('soundEditId').value.trim() : '';
    if (!API.messageId(soundId)) {
      if (refs.soundEditNote) refs.soundEditNote.textContent = 'Sound ID must be 15 to 22 digits.';
      setNotice('Sound ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const loaded = soundEditLoaded && soundEditLoaded.id === soundId ? soundEditLoaded : null;
    const options = { guildId, soundId, token: apiState.token, origin: apiOrigin() };
    const name = field('soundEditName') ? field('soundEditName').value.trim() : '';
    if (name && (!loaded || name !== loaded.name)) options.name = name;
    const volumeRaw = field('soundEditVolume') ? field('soundEditVolume').value.trim() : '';
    if (volumeRaw !== '') {
      const volume = Number(volumeRaw);
      if (!Number.isFinite(volume) || volume < 0 || volume > 1) {
        if (refs.soundEditNote) refs.soundEditNote.textContent = 'Volume must be 0 to 1.';
        setNotice('Volume must be 0 to 1.', 'bad');
        return;
      }
      if (!loaded || volume !== loaded.volume) options.volume = volume;
    }
    const emojiRaw = field('soundEditEmoji') ? field('soundEditEmoji').value.trim() : '';
    if (emojiRaw !== '') {
      const next = emojiRaw.toLowerCase() === 'none' ? '' : emojiRaw;
      const current = loaded ? soundEditEmojiText(loaded) : null;
      if (current === null || next !== current) options.emoji = next;
    }
    const reason = field('soundEditReason') ? field('soundEditReason').value.trim() : '';
    if (reason) options.reason = reason;
    if (options.name === undefined && options.volume === undefined && options.emoji === undefined) {
      const text = loaded ? 'Nothing changed.' : 'Add a sound change first.';
      if (refs.soundEditNote) refs.soundEditNote.textContent = text;
      setNotice(text, loaded ? undefined : 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="saveSound"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }
    try {
      const result = await API.modifyGuildSoundboardSound(options);
      if (!result.ok) {
        if (refs.soundEditNote) refs.soundEditNote.textContent = result.error || 'Save sound failed.';
        setNotice(result.error || 'Save sound failed.', 'bad');
        logEntry('err', 'Save sound failed: ' + (result.error || 'unknown error'));
        return;
      }
      fillSoundEdit(result.sound);
      const text = 'Saved sound "' + (result.sound.name || result.sound.id) + '".';
      if (refs.soundEditNote) refs.soundEditNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'soundboard · saved sound ' + result.sound.id);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'save sound';
      }
    }
  }

  function paintVoiceState() {
    const box = refs.voiceStateList;
    if (!box) return;
    const state = voiceStateInfo;
    box.textContent = '';
    if (!state) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const item = document.createElement('div');
    item.className = 'pin-row voice-state-row';
    const main = document.createElement('div');
    main.className = 'pin-main voice-state-main';
    const name = document.createElement('b');
    name.textContent = state.userName ? state.userName + ' (' + (state.userId || 'me') + ')' : (state.userId || 'me');
    const meta = document.createElement('span');
    const bits = [];
    bits.push(state.channelId ? 'channel ' + state.channelId : 'not in a voice channel');
    if (state.suppress) bits.push('suppressed');
    if (state.requestToSpeakTimestamp) bits.push('wants to speak');
    meta.textContent = bits.join(' · ');
    const small = document.createElement('small');
    const flags = [];
    if (state.mute) flags.push('server mute');
    if (state.deaf) flags.push('server deaf');
    if (state.selfMute) flags.push('self mute');
    if (state.selfDeaf) flags.push('self deaf');
    if (state.selfVideo) flags.push('camera on');
    if (state.selfStream) flags.push('streaming');
    if (state.requestToSpeakTimestamp) flags.push('asked at ' + state.requestToSpeakTimestamp);
    small.textContent = flags.length ? flags.join(' · ') : 'no extra flags';
    main.appendChild(name);
    main.appendChild(meta);
    main.appendChild(small);
    item.appendChild(main);
    const actions = document.createElement('div');
    actions.className = 'recent-actions';
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.dataset.act = 'copyVoiceStateUser';
    copy.textContent = 'copy';
    copy.addEventListener('click', () => copyRowValue(state.userId, 'User ID'));
    actions.appendChild(copy);
    item.appendChild(actions);
    box.appendChild(item);
  }

  async function loadVoiceState() {
    const guildId = await serverGuild(refs.voiceStateNote, 'load a voice state', 'Voice states work in a server channel.');
    if (!guildId) return;
    const userId = field('voiceStateUser') ? field('voiceStateUser').value.trim() : '';
    if (userId && !API.messageId(userId)) {
      if (refs.voiceStateNote) refs.voiceStateNote.textContent = 'User ID must be 15 to 22 digits.';
      setNotice('User ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadVoiceState"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getVoiceState({ guildId, userId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.voiceStateNote) refs.voiceStateNote.textContent = result.error || 'Load voice state failed.';
        setNotice(result.error || 'Load voice state failed.', 'bad');
        logEntry('err', 'Load voice state failed: ' + (result.error || 'unknown error'));
        return;
      }
      voiceStateInfo = result.state;
      voiceStateLoaded = true;
      paintVoiceState();
      const text = 'Loaded voice state for ' + (result.state.userName || result.state.userId || 'me') + '.';
      if (refs.voiceStateNote) refs.voiceStateNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'voice · loaded state for ' + (result.state.userId || 'me'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load state';
      }
    }
  }

  async function changeVoiceState(kind) {
    const labels = {
      suppress: ['suppress', 'Suppress', 'suppress a voice state'],
      unsuppress: ['unsuppress', 'Unsuppress', 'unsuppress a voice state'],
      requestToSpeak: ['request to speak', 'Request to speak', 'request to speak'],
      clearSpeakRequest: ['clear request', 'Clear request', 'clear the speak request'],
    };
    const entry = labels[kind];
    if (!entry) return;
    const guildId = await serverGuild(refs.voiceStateNote, entry[2], 'Voice states work in a server channel.');
    if (!guildId) return;
    const userId = field('voiceStateUser') ? field('voiceStateUser').value.trim() : '';
    if (userId && !API.messageId(userId)) {
      if (refs.voiceStateNote) refs.voiceStateNote.textContent = 'User ID must be 15 to 22 digits.';
      setNotice('User ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const channelId = field('voiceStateChannel') ? field('voiceStateChannel').value.trim() : '';
    if (channelId && !API.channelId(channelId)) {
      if (refs.voiceStateNote) refs.voiceStateNote.textContent = 'Channel ID must be 15 to 22 digits.';
      setNotice('Channel ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const options = { guildId, userId, token: apiState.token, origin: apiOrigin() };
    if (channelId) options.channelId = channelId;
    if (kind === 'suppress') options.suppress = true;
    else if (kind === 'unsuppress') options.suppress = false;
    else if (kind === 'requestToSpeak') options.requestToSpeak = new Date().toISOString();
    else if (kind === 'clearSpeakRequest') options.requestToSpeak = null;
    const act = kind === 'suppress' ? 'suppressVoice' : kind === 'unsuppress' ? 'unsuppressVoice' : kind;
    const button = shell.querySelector('[data-act="' + act + '"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }
    try {
      const result = await API.modifyVoiceState(options);
      if (!result.ok) {
        if (refs.voiceStateNote) refs.voiceStateNote.textContent = result.error || 'Voice state change failed.';
        setNotice(result.error || 'Voice state change failed.', 'bad');
        logEntry('err', 'Voice state change failed: ' + (result.error || 'unknown error'));
        return;
      }
      const text = entry[1] + ' done for ' + (userId || 'me') + '.';
      if (refs.voiceStateNote) refs.voiceStateNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'voice · ' + entry[0] + ' for ' + (userId || 'me'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = entry[0];
      }
    }
  }

  async function loadAllRegions() {
    if (!userToken(refs.voiceNote, 'load all voice regions')) return;
    const button = shell.querySelector('[data-act="loadAllRegions"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.listVoiceRegions({ token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.voiceNote) refs.voiceNote.textContent = result.error || 'Load all regions failed.';
        setNotice(result.error || 'Load all regions failed.', 'bad');
        logEntry('err', 'Load all regions failed: ' + (result.error || 'unknown error'));
        return;
      }
      regionList = result.regions;
      regionsLoaded = true;
      paintRegions();
      const text = regionList.length ? 'Loaded ' + regionList.length + (regionList.length === 1 ? ' voice region.' : ' voice regions.') : 'No voice regions found.';
      if (refs.voiceNote) refs.voiceNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'voice · loaded ' + regionList.length + (regionList.length === 1 ? ' region' : ' regions'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'all regions';
      }
    }
  }

  function guildInviteMeta(invite) {
    const bits = [inviteMetaText(invite)];
    if (invite.inviterName) bits.push('by ' + invite.inviterName);
    if (invite.channelName) bits.push('#' + invite.channelName);
    else if (invite.channelId) bits.push('channel ' + invite.channelId);
    return bits.join(' · ');
  }

  function disarmGuildInvite() {
    guildInviteArmed = '';
    if (guildInviteTimer) {
      clearTimeout(guildInviteTimer);
      guildInviteTimer = null;
    }
  }

  function paintGuildInvites() {
    const box = refs.guildInviteList;
    if (!box) return;
    const rows = Array.isArray(guildInviteList) ? guildInviteList : [];
    box.hidden = !rows.length;
    box.textContent = '';
    if (!rows.length) return;
    for (const invite of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row invite-row';
      item.dataset.inviteCode = invite.code;
      const main = document.createElement('div');
      main.className = 'pin-main invite-main';
      const code = document.createElement('b');
      code.textContent = 'discord.gg/' + invite.code;
      const meta = document.createElement('span');
      meta.textContent = guildInviteMeta(invite);
      main.appendChild(code);
      main.appendChild(meta);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const copyButton = document.createElement('button');
      copyButton.type = 'button';
      copyButton.dataset.act = 'copyGuildInvite';
      copyButton.dataset.code = invite.code;
      copyButton.textContent = 'copy';
      copyButton.addEventListener('click', () => copyInviteLink(invite.url));
      const revokeButton = document.createElement('button');
      revokeButton.type = 'button';
      revokeButton.dataset.act = 'revokeGuildInvite';
      revokeButton.dataset.code = invite.code;
      revokeButton.textContent = 'revoke';
      revokeButton.addEventListener('click', () => revokeGuildInvite(invite.code, revokeButton));
      actions.appendChild(copyButton);
      actions.appendChild(revokeButton);
      item.appendChild(main);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  async function loadGuildInvites() {
    const guildId = await serverGuild(refs.guildInviteNote, 'load server invites', 'Server invites work in a server channel.');
    if (!guildId) return;
    const button = shell.querySelector('[data-act="loadGuildInvites"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.listGuildInvites({ guildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.guildInviteNote) refs.guildInviteNote.textContent = result.error || 'Load server invites failed.';
        setNotice(result.error || 'Load server invites failed.', 'bad');
        logEntry('err', 'Load server invites failed: ' + (result.error || 'unknown error'));
        return;
      }
      guildInviteList = result.invites;
      guildInvitesLoaded = true;
      disarmGuildInvite();
      paintGuildInvites();
      const text = guildInviteList.length ? 'Loaded ' + guildInviteList.length + (guildInviteList.length === 1 ? ' server invite.' : ' server invites.') : 'No server invites.';
      if (refs.guildInviteNote) refs.guildInviteNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'server · loaded ' + guildInviteList.length + (guildInviteList.length === 1 ? ' invite' : ' invites'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load server invites';
      }
    }
  }

  async function revokeGuildInvite(code, button) {
    if (!userToken(refs.guildInviteNote, 'revoke a server invite')) return;
    if (!button || button.disabled) return;
    if (guildInviteArmed !== code) {
      disarmGuildInvite();
      guildInviteArmed = code;
      button.dataset.armed = '1';
      button.textContent = 'sure?';
      setNotice('Press revoke again to delete invite ' + code + '.');
      guildInviteTimer = setTimeout(() => {
        if (guildInviteArmed === code) {
          disarmGuildInvite();
          if (button.isConnected) {
            button.disabled = false;
            button.textContent = 'revoke';
            delete button.dataset.armed;
          }
        }
      }, 4000);
      return;
    }
    disarmGuildInvite();
    button.disabled = true;
    button.textContent = 'Revoking...';
    try {
      const result = await API.deleteInvite({ code, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        setNotice(result.error || 'Revoke failed.', 'bad');
        logEntry('err', 'Revoke server invite failed: ' + (result.error || 'unknown error'));
        return;
      }
      guildInviteList = guildInviteList.filter((row) => row.code !== code);
      paintGuildInvites();
      const remaining = guildInviteList.length;
      if (refs.guildInviteNote) refs.guildInviteNote.textContent = remaining ? remaining + (remaining === 1 ? ' server invite.' : ' server invites.') : 'No server invites.';
      setNotice(result.already ? 'Invite was already gone.' : 'Revoked invite ' + code + '.');
      logEntry('ok', 'server · revoked invite ' + code);
    } catch (error) {
      setNotice('Revoke failed.', 'bad');
    } finally {
      if (button.isConnected) {
        button.disabled = false;
        button.textContent = 'revoke';
        delete button.dataset.armed;
      }
    }
  }

  function inviteTargetCodeValue() {
    return API.inviteCodeFromInput(field('inviteTargetCode') ? field('inviteTargetCode').value : '');
  }

  function paintInviteTargets() {
    const box = refs.inviteTargetList;
    if (!box) return;
    const rows = Array.isArray(inviteTargetList) ? inviteTargetList : [];
    box.hidden = !rows.length;
    box.textContent = '';
    if (!rows.length) return;
    for (const userId of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row invite-target-row';
      item.dataset.userId = userId;
      const main = document.createElement('div');
      main.className = 'pin-main invite-target-main';
      const id = document.createElement('b');
      id.textContent = 'user ' + userId;
      main.appendChild(id);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.dataset.act = 'copyInviteTarget';
      copy.dataset.id = userId;
      copy.textContent = 'copy';
      copy.addEventListener('click', () => copyRowValue(userId, 'User ID'));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.dataset.act = 'removeInviteTargetRow';
      remove.dataset.id = userId;
      remove.textContent = 'remove';
      remove.addEventListener('click', () => removeInviteTargetFor(userId, remove, 'remove'));
      actions.appendChild(copy);
      actions.appendChild(remove);
      item.appendChild(main);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  async function loadInviteTargets() {
    if (!userToken(refs.inviteTargetNote, 'load invite target users')) return;
    const code = inviteTargetCodeValue();
    if (!code) {
      if (refs.inviteTargetNote) refs.inviteTargetNote.textContent = 'Invite code is not valid.';
      setNotice('Invite code is not valid.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadInviteTargets"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getInviteTargetUsers({ code, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.inviteTargetNote) refs.inviteTargetNote.textContent = result.error || 'Load targets failed.';
        setNotice(result.error || 'Load targets failed.', 'bad');
        logEntry('err', 'Load invite targets failed: ' + (result.error || 'unknown error'));
        return;
      }
      inviteTargetList = result.users;
      inviteTargetsLoaded = true;
      inviteTargetJob = null;
      paintInviteTargets();
      const text = inviteTargetList.length
        ? 'Loaded ' + inviteTargetList.length + (inviteTargetList.length === 1 ? ' target user.' : ' target users.')
        : 'No target users. Anyone with the link can join.';
      if (refs.inviteTargetNote) refs.inviteTargetNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'invite ' + code + ' · loaded ' + inviteTargetList.length + (inviteTargetList.length === 1 ? ' target user' : ' target users'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load targets';
      }
    }
  }

  async function addInviteTarget() {
    if (!userToken(refs.inviteTargetNote, 'add an invite target user')) return;
    const code = inviteTargetCodeValue();
    if (!code) {
      if (refs.inviteTargetNote) refs.inviteTargetNote.textContent = 'Invite code is not valid.';
      setNotice('Invite code is not valid.', 'bad');
      return;
    }
    const userId = field('inviteTargetUser') ? field('inviteTargetUser').value.trim() : '';
    if (!API.messageId(userId)) {
      if (refs.inviteTargetNote) refs.inviteTargetNote.textContent = 'User ID must be 15 to 22 digits.';
      setNotice('User ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="addInviteTarget"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Adding...';
    }
    try {
      const result = await API.addInviteTargetUser({ code, userId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.inviteTargetNote) refs.inviteTargetNote.textContent = result.error || 'Add user failed.';
        setNotice(result.error || 'Add user failed.', 'bad');
        logEntry('err', 'Add invite target failed: ' + (result.error || 'unknown error'));
        return;
      }
      if (!inviteTargetList.includes(userId)) inviteTargetList = inviteTargetList.concat([userId]);
      paintInviteTargets();
      const text = 'Added user ' + userId + ' to invite ' + code + '.';
      if (refs.inviteTargetNote) refs.inviteTargetNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'invite ' + code + ' · added target user ' + userId);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'add user';
      }
    }
  }

  async function removeInviteTargetFor(userId, button, label) {
    if (!userToken(refs.inviteTargetNote, 'remove an invite target user')) return;
    const code = inviteTargetCodeValue();
    if (!code) {
      if (refs.inviteTargetNote) refs.inviteTargetNote.textContent = 'Invite code is not valid.';
      setNotice('Invite code is not valid.', 'bad');
      return;
    }
    if (!button || button.disabled) return;
    button.disabled = true;
    button.textContent = 'Removing...';
    try {
      const result = await API.removeInviteTargetUser({ code, userId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.inviteTargetNote) refs.inviteTargetNote.textContent = result.error || 'Remove user failed.';
        setNotice(result.error || 'Remove user failed.', 'bad');
        logEntry('err', 'Remove invite target failed: ' + (result.error || 'unknown error'));
        return;
      }
      inviteTargetList = inviteTargetList.filter((id) => id !== userId);
      paintInviteTargets();
      const text = 'Removed user ' + userId + ' from invite ' + code + '.';
      if (refs.inviteTargetNote) refs.inviteTargetNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'invite ' + code + ' · removed target user ' + userId);
    } finally {
      if (button.isConnected) {
        button.disabled = false;
        button.textContent = label || 'remove';
      }
    }
  }

  async function removeInviteTarget() {
    const userId = field('inviteTargetUser') ? field('inviteTargetUser').value.trim() : '';
    if (!API.messageId(userId)) {
      if (refs.inviteTargetNote) refs.inviteTargetNote.textContent = 'User ID must be 15 to 22 digits.';
      setNotice('User ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="removeInviteTarget"]');
    await removeInviteTargetFor(userId, button, 'remove user');
  }

  async function bulkInviteTargets(action) {
    const remove = action === 'delete';
    if (!userToken(refs.inviteTargetNote, remove ? 'bulk remove invite target users' : 'bulk add invite target users')) return;
    const code = inviteTargetCodeValue();
    if (!code) {
      if (refs.inviteTargetNote) refs.inviteTargetNote.textContent = 'Invite code is not valid.';
      setNotice('Invite code is not valid.', 'bad');
      return;
    }
    const raw = field('inviteTargetBulk') ? field('inviteTargetBulk').value.trim() : '';
    if (!raw) {
      if (refs.inviteTargetNote) refs.inviteTargetNote.textContent = 'Add user IDs in bulk first.';
      setNotice('Add user IDs in bulk first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="' + (remove ? 'bulkRemoveInviteTargets' : 'bulkAddInviteTargets') + '"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Sending...';
    }
    try {
      const result = await API.bulkInviteTargetUsers({ code, userIds: raw, action: remove ? 'delete' : 'add', token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.inviteTargetNote) refs.inviteTargetNote.textContent = result.error || 'Bulk change failed.';
        setNotice(result.error || 'Bulk change failed.', 'bad');
        logEntry('err', 'Bulk invite target failed: ' + (result.error || 'unknown error'));
        return;
      }
      const text = 'Bulk ' + (remove ? 'remove' : 'add') + ' sent for ' + result.count + (result.count === 1 ? ' user.' : ' users.') + ' Press job status to check.';
      if (refs.inviteTargetNote) refs.inviteTargetNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'invite ' + code + ' · bulk ' + (remove ? 'remove' : 'add') + ' ' + result.count + (result.count === 1 ? ' user' : ' users'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = remove ? 'bulk remove' : 'bulk add';
      }
    }
  }

  async function loadInviteTargetJob() {
    if (!userToken(refs.inviteTargetNote, 'read the invite target job')) return;
    const code = inviteTargetCodeValue();
    if (!code) {
      if (refs.inviteTargetNote) refs.inviteTargetNote.textContent = 'Invite code is not valid.';
      setNotice('Invite code is not valid.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="inviteTargetJob"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getInviteTargetJob({ code, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.inviteTargetNote) refs.inviteTargetNote.textContent = result.error || 'Job status failed.';
        setNotice(result.error || 'Job status failed.', 'bad');
        logEntry('err', 'Invite target job failed: ' + (result.error || 'unknown error'));
        return;
      }
      inviteTargetJob = result.job;
      const job = result.job;
      const bits = ['job ' + job.statusName, job.processedUsers + ' of ' + job.totalUsers + ' users'];
      if (job.errorMessage) bits.push('error: ' + job.errorMessage);
      const text = bits.join(' · ') + '.';
      if (refs.inviteTargetNote) refs.inviteTargetNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'invite ' + code + ' · target job ' + job.statusName + ' ' + job.processedUsers + '/' + job.totalUsers);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'job status';
      }
    }
  }

  function paintGuildWebhooks() {
    const box = refs.guildWebhookList;
    if (!box) return;
    const rows = Array.isArray(guildWebhookList) ? guildWebhookList : [];
    box.hidden = !rows.length;
    box.textContent = '';
    if (!rows.length) return;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row webhook-row';
      item.dataset.webhookId = row.id;
      const main = document.createElement('div');
      main.className = 'pin-main webhook-main';
      const name = document.createElement('b');
      name.textContent = row.name || 'webhook';
      const meta = document.createElement('span');
      meta.textContent = 'ID ' + row.id + ' · type ' + row.type + (row.channelId ? ' · channel ' + row.channelId : '');
      const small = document.createElement('small');
      small.textContent = row.url ? 'token ready · use fills the webhook URL' : 'no token in the reply';
      main.appendChild(name);
      main.appendChild(meta);
      main.appendChild(small);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const useButton = document.createElement('button');
      useButton.type = 'button';
      useButton.dataset.act = 'useGuildWebhook';
      useButton.dataset.id = row.id;
      useButton.textContent = 'use';
      useButton.disabled = !row.url;
      if (row.url) useButton.addEventListener('click', () => useWebhook(row));
      const copyButton = document.createElement('button');
      copyButton.type = 'button';
      copyButton.dataset.act = 'copyGuildWebhookId';
      copyButton.dataset.id = row.id;
      copyButton.textContent = 'copy';
      copyButton.addEventListener('click', () => copyRowValue(row.id, 'Webhook ID'));
      actions.appendChild(useButton);
      actions.appendChild(copyButton);
      const editButton = document.createElement('button');
      editButton.type = 'button';
      editButton.dataset.act = 'editGuildWebhook';
      editButton.dataset.id = row.id;
      editButton.textContent = 'edit';
      editButton.addEventListener('click', () => editWebhookRow(row));
      actions.appendChild(editButton);
      item.appendChild(main);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  async function loadGuildWebhooks() {
    const guildId = await serverGuild(refs.guildWebhookNote, 'load server webhooks', 'Server webhooks work in a server channel.');
    if (!guildId) return;
    const button = shell.querySelector('[data-act="loadGuildWebhooks"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.listGuildWebhooks({ guildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.guildWebhookNote) refs.guildWebhookNote.textContent = result.error || 'Load server webhooks failed.';
        setNotice(result.error || 'Load server webhooks failed.', 'bad');
        logEntry('err', 'Load server webhooks failed: ' + (result.error || 'unknown error'));
        return;
      }
      guildWebhookList = result.webhooks;
      guildWebhooksLoaded = true;
      paintGuildWebhooks();
      const text = guildWebhookList.length ? 'Loaded ' + guildWebhookList.length + (guildWebhookList.length === 1 ? ' server webhook.' : ' server webhooks.') : 'No server webhooks.';
      if (refs.guildWebhookNote) refs.guildWebhookNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'server · loaded ' + guildWebhookList.length + (guildWebhookList.length === 1 ? ' webhook' : ' webhooks'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load server webhooks';
      }
    }
  }

  // Round 139: role extras, event edit, auto mod edit, webhook edit and my DMs.
  function roleHex(value) {
    return '#' + Math.max(0, Math.round(Number(value) || 0)).toString(16).padStart(6, '0');
  }

  function roleColorText(role) {
    if (!role) return '';
    const colors = role.colors || {};
    const primary = colors.primaryColor != null ? colors.primaryColor : (role.color || 0);
    const parts = [];
    if (primary || colors.secondaryColor != null || colors.tertiaryColor != null) parts.push(roleHex(primary));
    if (colors.secondaryColor != null) parts.push(roleHex(colors.secondaryColor));
    if (colors.tertiaryColor != null) parts.push(roleHex(colors.tertiaryColor));
    return parts.join(',');
  }

  function roleColorMeta(role) {
    if (!role) return '';
    const colors = role.colors || {};
    if (colors.secondaryColor != null) {
      const parts = [roleHex(colors.primaryColor != null ? colors.primaryColor : role.color), roleHex(colors.secondaryColor)];
      if (colors.tertiaryColor != null) parts.push(roleHex(colors.tertiaryColor));
      return ' · gradient ' + parts.join(' → ');
    }
    const color = role.color || 0;
    return color ? ' · color ' + roleHex(color) : '';
  }

  function paintRoleIconNotes() {
    if (refs.roleNewIconNote) {
      refs.roleNewIconNote.textContent = roleNewIconData
        ? roleNewIconData.name + ' · ' + Math.max(1, Math.round(roleNewIconData.bytes / 1024)) + ' KB ready.'
        : 'Pick a PNG, JPG or GIF file up to 256 KB, or type an emoji.';
    }
    if (refs.roleEditIconNote) {
      if (roleEditIconData) refs.roleEditIconNote.textContent = roleEditIconData.name + ' · ' + Math.max(1, Math.round(roleEditIconData.bytes / 1024)) + ' KB ready. Save to set it.';
      else if (roleEditIconClear) refs.roleEditIconNote.textContent = 'Icon will be removed on save.';
      else if (roleEditLoaded && roleEditLoaded.icon) refs.roleEditIconNote.textContent = 'This role has an icon. Pick a new file to replace it, or press clear icon.';
      else refs.roleEditIconNote.textContent = 'Pick a PNG, JPG or GIF file up to 256 KB, or type an emoji.';
    }
  }

  function readRoleIconFile(kind, file) {
    const setData = (value) => {
      if (kind === 'new') roleNewIconData = value;
      else {
        roleEditIconData = value;
        if (value) roleEditIconClear = false;
      }
      paintRoleIconNotes();
    };
    if (!file) {
      setData(null);
      return;
    }
    const name = String(file.name || 'image');
    const lower = name.toLowerCase();
    const type = String(file.type || '').toLowerCase();
    const okType = type === 'image/png' || type === 'image/jpeg' || type === 'image/jpg' || type === 'image/gif' || /\.(png|jpg|jpeg|gif)$/.test(lower);
    if (!okType) {
      setData(null);
      setNotice('Pick a PNG, JPG or GIF file.', 'bad');
      return;
    }
    if (file.size > API.ROLE_ICON_MAX_BYTES) {
      setData(null);
      setNotice('Role icon must be 256 KB or less.', 'bad');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      let dataUri = String(reader.result || '');
      if (!/^data:image\/(png|jpeg|jpg|gif);base64,/.test(dataUri)) {
        const comma = dataUri.indexOf(',');
        if (comma === -1) {
          setData(null);
          setNotice('Could not read that file.', 'bad');
          return;
        }
        let mime = 'image/png';
        if (/\.jpe?g$/.test(lower)) mime = 'image/jpeg';
        else if (/\.gif$/.test(lower)) mime = 'image/gif';
        dataUri = 'data:' + mime + ';base64,' + dataUri.slice(comma + 1);
      }
      setData({ name, bytes: file.size, dataUri });
      setNotice('Role icon ready.');
    };
    reader.onerror = () => {
      setData(null);
      setNotice('Could not read that file.', 'bad');
    };
    reader.readAsDataURL(file);
  }

  function clearRoleIcon() {
    roleEditIconData = null;
    roleEditIconClear = true;
    if (field('roleEditIcon')) field('roleEditIcon').value = '';
    paintRoleIconNotes();
    setNotice('Icon will be removed on save.');
  }

  async function moveRole(row, dir, button) {
    if (!row || !row.id || !button || button.disabled) return;
    const guildId = await serverGuild(refs.rolesNote, 'move a role', 'Roles work in a server channel.');
    if (!guildId) return;
    const movable = roleList.filter((item) => !item.everyone).slice().sort((a, b) => (a.position - b.position) || String(a.id).localeCompare(String(b.id)));
    const index = movable.findIndex((item) => item.id === row.id);
    if (index === -1) return;
    const neighbor = movable[index + dir];
    if (!neighbor) {
      setNotice(dir > 0 ? 'That role is already at the top.' : 'That role is already at the bottom.', 'bad');
      return;
    }
    let positions;
    if (neighbor.position === row.position) {
      const target = dir > 0 ? neighbor.position + 1 : Math.max(1, neighbor.position - 1);
      positions = [{ id: row.id, position: target }];
    } else {
      positions = [{ id: row.id, position: neighbor.position }, { id: neighbor.id, position: row.position }];
    }
    button.disabled = true;
    button.textContent = '...';
    try {
      const result = await API.modifyGuildRolePositions({ guildId, positions, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.rolesNote) refs.rolesNote.textContent = result.error || 'Move role failed.';
        setNotice(result.error || 'Move role failed.', 'bad');
        logEntry('err', 'Move role failed: ' + (result.error || 'unknown error'));
        return;
      }
      if (result.roles.length) roleList = result.roles;
      paintRoles();
      const moved = roleList.find((item) => item.id === row.id);
      const text = 'Moved role @' + (row.name || row.id) + ' to position ' + (moved ? moved.position : '?') + '.';
      if (refs.rolesNote) refs.rolesNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · moved role @' + (row.name || row.id));
    } finally {
      if (button.isConnected) {
        button.disabled = false;
        button.textContent = dir > 0 ? 'up' : 'down';
      }
    }
  }

  function paintEventImageNote() {
    if (!refs.eventEditImageNote) return;
    if (eventImageData) refs.eventEditImageNote.textContent = eventImageData.name + ' · ' + Math.max(1, Math.round(eventImageData.bytes / 1024)) + ' KB ready. Save to set it.';
    else if (eventImageClear) refs.eventEditImageNote.textContent = 'Cover image will be removed on save.';
    else if (eventEditLoaded && eventEditLoaded.image) refs.eventEditImageNote.textContent = 'This event has a cover image. Pick a new file to replace it, or press clear image.';
    else refs.eventEditImageNote.textContent = 'Pick a PNG, JPG or GIF file up to 8 MB.';
  }

  function readEventImageFile(file) {
    if (!file) {
      eventImageData = null;
      paintEventImageNote();
      return;
    }
    const name = String(file.name || 'image');
    const lower = name.toLowerCase();
    const type = String(file.type || '').toLowerCase();
    const okType = type === 'image/png' || type === 'image/jpeg' || type === 'image/jpg' || type === 'image/gif' || /\.(png|jpg|jpeg|gif)$/.test(lower);
    if (!okType) {
      eventImageData = null;
      paintEventImageNote();
      setNotice('Pick a PNG, JPG or GIF file.', 'bad');
      return;
    }
    if (file.size > API.EVENT_IMAGE_MAX_BYTES) {
      eventImageData = null;
      paintEventImageNote();
      setNotice('Cover image must be 8 MB or less.', 'bad');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      let dataUri = String(reader.result || '');
      if (!/^data:image\/(png|jpeg|jpg|gif);base64,/.test(dataUri)) {
        const comma = dataUri.indexOf(',');
        if (comma === -1) {
          eventImageData = null;
          paintEventImageNote();
          setNotice('Could not read that file.', 'bad');
          return;
        }
        let mime = 'image/png';
        if (/\.jpe?g$/.test(lower)) mime = 'image/jpeg';
        else if (/\.gif$/.test(lower)) mime = 'image/gif';
        dataUri = 'data:' + mime + ';base64,' + dataUri.slice(comma + 1);
      }
      eventImageData = { name, bytes: file.size, dataUri };
      eventImageClear = false;
      paintEventImageNote();
      setNotice('Cover image ready.');
    };
    reader.onerror = () => {
      eventImageData = null;
      paintEventImageNote();
      setNotice('Could not read that file.', 'bad');
    };
    reader.readAsDataURL(file);
  }

  function clearEventImage() {
    eventImageData = null;
    eventImageClear = true;
    if (field('eventEditImage')) field('eventEditImage').value = '';
    paintEventImageNote();
    setNotice('Cover image will be removed on save.');
  }

  function eventRecurrenceInput(prefix) {
    const repeat = field(prefix + 'Recurrence') ? field(prefix + 'Recurrence').value : 'none';
    return {
      frequency: repeat || 'none',
      weekday: field(prefix + 'Weekday') ? Number(field(prefix + 'Weekday').value) : 0,
      nth: field(prefix + 'Nth') ? Number(field(prefix + 'Nth').value) : 1,
      month: field(prefix + 'Month') ? Number(field(prefix + 'Month').value) : 1,
      monthDay: field(prefix + 'MonthDay') ? Number(field(prefix + 'MonthDay').value) : 1,
    };
  }

  function eventRecurrenceKey(input) {
    const item = input || {};
    const kind = item.frequency || 'none';
    if (kind === 'none') return 'none';
    if (kind === 'daily' || kind === 'weekdays') return kind;
    if (kind === 'weekly' || kind === 'biweekly') return kind + ':' + (item.weekday == null ? 0 : item.weekday);
    if (kind === 'monthly') return 'monthly:' + (item.nth == null ? 1 : item.nth) + ':' + (item.weekday == null ? 0 : item.weekday);
    if (kind === 'yearly') return 'yearly:' + (item.month == null ? 1 : item.month) + ':' + (item.monthDay == null ? 1 : item.monthDay);
    return kind;
  }

  function eventRecurrenceFromRule(rule) {
    if (!rule) return { frequency: 'none', weekday: 0, nth: 1, month: 1, monthDay: 1 };
    const weekday = rule.byWeekday && rule.byWeekday.length ? rule.byWeekday[0] : 0;
    if (rule.frequency === 3) {
      const days = rule.byWeekday || [];
      return { frequency: days.join(',') === '0,1,2,3,4' ? 'weekdays' : 'daily', weekday: 0, nth: 1, month: 1, monthDay: 1 };
    }
    if (rule.frequency === 2) return { frequency: rule.interval === 2 ? 'biweekly' : 'weekly', weekday, nth: 1, month: 1, monthDay: 1 };
    if (rule.frequency === 1) {
      const item = (rule.byNWeekday || [])[0] || { n: 1, day: 0 };
      return { frequency: 'monthly', weekday: item.day, nth: item.n, month: 1, monthDay: 1 };
    }
    if (rule.frequency === 0) {
      return { frequency: 'yearly', weekday: 0, nth: 1, month: (rule.byMonth || [])[0] || 1, monthDay: (rule.byMonthDay || [])[0] || 1 };
    }
    return { frequency: 'none', weekday: 0, nth: 1, month: 1, monthDay: 1 };
  }

  function fillEventRecurrence(prefix, rule) {
    const value = eventRecurrenceFromRule(rule);
    if (field(prefix + 'Recurrence')) field(prefix + 'Recurrence').value = value.frequency;
    if (field(prefix + 'Weekday')) field(prefix + 'Weekday').value = String(value.weekday);
    if (field(prefix + 'Nth')) field(prefix + 'Nth').value = String(value.nth);
    if (field(prefix + 'Month')) field(prefix + 'Month').value = String(value.month);
    if (field(prefix + 'MonthDay')) field(prefix + 'MonthDay').value = String(value.monthDay);
  }

  function eventEntityKey(event) {
    if (!event) return 'voice';
    if (event.entityType === 3 || event.entityName === 'external') return 'external';
    if (event.entityType === 1 || event.entityName === 'stage') return 'stage';
    return 'voice';
  }

  function fillEventEdit(event) {
    eventEditLoaded = event;
    if (field('eventEditId')) field('eventEditId').value = event.id || '';
    if (field('eventEditName')) field('eventEditName').value = event.name || '';
    if (field('eventEditDesc')) field('eventEditDesc').value = event.description || '';
    if (field('eventEditStart')) field('eventEditStart').value = event.start || '';
    if (field('eventEditEnd')) field('eventEditEnd').value = event.end || '';
    if (field('eventEditType')) field('eventEditType').value = eventEntityKey(event);
    if (field('eventEditChannel')) field('eventEditChannel').value = event.channelId || '';
    if (field('eventEditLocation')) field('eventEditLocation').value = event.location || '';
    fillEventRecurrence('eventEdit', event.recurrence);
    if (field('eventEditReason')) field('eventEditReason').value = '';
    eventImageData = null;
    eventImageClear = false;
    if (field('eventEditImage')) field('eventEditImage').value = '';
    paintEventImageNote();
  }

  function editEventRow(row) {
    if (!row || !row.id) return;
    fillEventEdit(row);
    const text = 'Editing event "' + (row.name || row.id) + '". Change fields and save.';
    if (refs.eventEditNote) refs.eventEditNote.textContent = text;
    setNotice(text);
  }

  async function loadEvent() {
    const guildId = await serverGuild(refs.eventEditNote, 'load an event', 'Events work in a server channel.');
    if (!guildId) return;
    const eventId = API.messageId(field('eventEditId') ? field('eventEditId').value.trim() : '');
    if (!eventId) {
      if (refs.eventEditNote) refs.eventEditNote.textContent = 'Event ID must be 15 to 22 digits.';
      setNotice('Event ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadEvent"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getGuildScheduledEvent({ guildId, eventId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.eventEditNote) refs.eventEditNote.textContent = result.error || 'Load event failed.';
        setNotice(result.error || 'Load event failed.', 'bad');
        logEntry('err', 'Load event failed: ' + (result.error || 'unknown error'));
        return;
      }
      fillEventEdit(result.event);
      const text = 'Loaded event "' + (result.event.name || eventId) + '". Change fields and save.';
      if (refs.eventEditNote) refs.eventEditNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · loaded event ' + eventId);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load event';
      }
    }
  }

  async function saveEvent() {
    const guildId = await serverGuild(refs.eventEditNote, 'save an event', 'Events work in a server channel.');
    if (!guildId) return;
    const eventId = API.messageId(field('eventEditId') ? field('eventEditId').value.trim() : '');
    if (!eventId) {
      if (refs.eventEditNote) refs.eventEditNote.textContent = 'Event ID must be 15 to 22 digits.';
      setNotice('Event ID must be 15 to 22 digits.', 'bad');
      return;
    }
    if (!eventEditLoaded || eventEditLoaded.id !== eventId) {
      if (refs.eventEditNote) refs.eventEditNote.textContent = 'Load the event first.';
      setNotice('Load the event first.', 'bad');
      return;
    }
    const loaded = eventEditLoaded;
    const recurrence = eventRecurrenceInput('eventEdit');
    const loadedRecurrence = eventRecurrenceFromRule(loaded.recurrence);
    const name = field('eventEditName') ? field('eventEditName').value.trim() : '';
    const description = field('eventEditDesc') ? field('eventEditDesc').value.trim() : '';
    const start = field('eventEditStart') ? field('eventEditStart').value.trim() : '';
    const end = field('eventEditEnd') ? field('eventEditEnd').value.trim() : '';
    const entityType = field('eventEditType') ? field('eventEditType').value : 'voice';
    const channelId = field('eventEditChannel') ? field('eventEditChannel').value.trim() : '';
    const location = field('eventEditLocation') ? field('eventEditLocation').value.trim() : '';
    const reason = field('eventEditReason') ? field('eventEditReason').value.trim() : '';
    const options = { guildId, eventId, token: apiState.token, origin: apiOrigin() };
    const loadedType = eventEntityKey(loaded);
    if (name !== (loaded.name || '')) {
      if (!name) {
        if (refs.eventEditNote) refs.eventEditNote.textContent = 'Add an event name.';
        setNotice('Add an event name.', 'bad');
        return;
      }
      if (name.length > 100) {
        if (refs.eventEditNote) refs.eventEditNote.textContent = 'Event name must be 1 to 100 characters.';
        setNotice('Event name must be 1 to 100 characters.', 'bad');
        return;
      }
      options.name = name;
    }
    if (description !== (loaded.description || '')) options.description = description;
    if (start !== (loaded.start || '')) {
      if (!start) {
        if (refs.eventEditNote) refs.eventEditNote.textContent = 'Add a start time.';
        setNotice('Add a start time.', 'bad');
        return;
      }
      options.start = start;
    }
    if (end !== (loaded.end || '')) options.end = end;
    if (entityType !== loadedType) options.entityType = entityType;
    if (entityType === 'external') {
      if (!end) {
        if (refs.eventEditNote) refs.eventEditNote.textContent = 'Add an end time.';
        setNotice('Add an end time.', 'bad');
        return;
      }
      if (entityType !== loadedType) options.end = end;
      if (location !== (loaded.location || '') || entityType !== loadedType) {
        if (!location) {
          if (refs.eventEditNote) refs.eventEditNote.textContent = 'Add a location.';
          setNotice('Add a location.', 'bad');
          return;
        }
        options.location = location;
      }
    } else if (channelId !== (loaded.channelId || '') || entityType !== loadedType) {
      if (!channelId) {
        if (refs.eventEditNote) refs.eventEditNote.textContent = 'Add a channel ID.';
        setNotice('Add a channel ID.', 'bad');
        return;
      }
      options.channelId = channelId;
    }
    const startCheck = options.start || loaded.start || '';
    const endCheck = options.end !== undefined ? options.end : (loaded.end || '');
    if (startCheck && endCheck && Date.parse(endCheck) <= Date.parse(startCheck)) {
      if (refs.eventEditNote) refs.eventEditNote.textContent = 'End time must be after the start time.';
      setNotice('End time must be after the start time.', 'bad');
      return;
    }
    if (eventImageData) options.image = eventImageData.dataUri;
    else if (eventImageClear) options.image = null;
    if (eventRecurrenceKey(recurrence) !== eventRecurrenceKey(loadedRecurrence) || (options.start !== undefined && recurrence.frequency !== 'none')) {
      options.recurrence = recurrence.frequency === 'none' ? null : Object.assign({}, recurrence, { start: options.start || loaded.start || '' });
    }
    if (reason) options.reason = reason;
    const keys = Object.keys(options).filter((key) => key !== 'guildId' && key !== 'eventId' && key !== 'token' && key !== 'origin' && key !== 'reason');
    if (!keys.length) {
      if (refs.eventEditNote) refs.eventEditNote.textContent = 'Nothing changed.';
      setNotice('Nothing changed.');
      return;
    }
    const button = shell.querySelector('[data-act="saveEvent"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }
    try {
      const result = await API.modifyGuildScheduledEvent(options);
      if (!result.ok) {
        if (refs.eventEditNote) refs.eventEditNote.textContent = result.error || 'Save event failed.';
        setNotice(result.error || 'Save event failed.', 'bad');
        logEntry('err', 'Save event failed: ' + (result.error || 'unknown error'));
        return;
      }
      eventEditLoaded = result.event;
      fillEventEdit(result.event);
      eventList = eventList.map((item) => item.id === result.event.id ? result.event : item);
      paintEvents();
      const text = 'Saved event "' + (result.event.name || eventId) + '".';
      if (refs.eventEditNote) refs.eventEditNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · saved event ' + eventId);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'save event';
      }
    }
  }

  function autoModTriggerKey(rule) {
    const map = { 1: 'keyword', 3: 'spam', 4: 'preset', 5: 'mention', 6: 'profile' };
    return map[rule && rule.triggerType] || 'keyword';
  }

  function autoModActionKey(rule) {
    const first = rule && rule.actions && rule.actions.length ? rule.actions[0] : null;
    if (!first) return 'block';
    if (first.type === 2) return 'alert';
    if (first.type === 3) return 'timeout';
    if (first.type === 4) return 'interaction';
    return 'block';
  }

  function autoModPresetKey(rule) {
    const preset = rule && rule.presets && rule.presets.length ? rule.presets[0] : 1;
    if (preset === 2) return 'sexual';
    if (preset === 3) return 'slurs';
    return 'profanity';
  }

  function fillAutoModEdit(rule) {
    autoModEditLoaded = rule;
    if (field('autoModEditId')) field('autoModEditId').value = rule.id || '';
    if (field('autoModEditName')) field('autoModEditName').value = rule.name || '';
    if (field('autoModEditAction')) field('autoModEditAction').value = autoModActionKey(rule);
    if (field('autoModEditPreset')) field('autoModEditPreset').value = autoModPresetKey(rule);
    if (field('autoModEditKeywords')) field('autoModEditKeywords').value = (rule.keywords || []).join(', ');
    if (field('autoModEditRegex')) field('autoModEditRegex').value = (rule.regexPatterns || []).join('\n');
    if (field('autoModEditAllow')) field('autoModEditAllow').value = (rule.allowList || []).join(', ');
    if (field('autoModEditMention')) field('autoModEditMention').value = String(rule.mentionLimit == null ? 5 : rule.mentionLimit);
    const alert = (rule.actions || []).find((item) => item.type === 2);
    if (field('autoModEditAlertChannel')) field('autoModEditAlertChannel').value = alert ? alert.channelId : '';
    const timeout = (rule.actions || []).find((item) => item.type === 3);
    if (field('autoModEditMinutes')) field('autoModEditMinutes').value = String(timeout && timeout.durationSeconds ? Math.round(timeout.durationSeconds / 60) : 60);
    const block = (rule.actions || []).find((item) => item.type === 1);
    if (field('autoModEditMessage')) field('autoModEditMessage').value = block ? block.customMessage : '';
    if (field('autoModEditExemptRoles')) field('autoModEditExemptRoles').value = (rule.exemptRoles || []).join(', ');
    if (field('autoModEditExemptChannels')) field('autoModEditExemptChannels').value = (rule.exemptChannels || []).join(', ');
    if (field('autoModEditEnabled')) field('autoModEditEnabled').checked = rule.enabled === true;
    if (field('autoModEditReason')) field('autoModEditReason').value = '';
  }

  function editAutoModRow(row) {
    if (!row || !row.id) return;
    fillAutoModEdit(row);
    const text = 'Editing rule "' + (row.name || row.id) + '". Change fields and save.';
    if (refs.autoModEditNote) refs.autoModEditNote.textContent = text;
    setNotice(text);
  }

  async function loadAutoModRule() {
    const guildId = await serverGuild(refs.autoModEditNote, 'load a rule', 'Auto mod works in a server channel.');
    if (!guildId) return;
    const ruleId = API.messageId(field('autoModEditId') ? field('autoModEditId').value.trim() : '');
    if (!ruleId) {
      if (refs.autoModEditNote) refs.autoModEditNote.textContent = 'Rule ID must be 15 to 22 digits.';
      setNotice('Rule ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadAutoModRule"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getAutoModRule({ guildId, ruleId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.autoModEditNote) refs.autoModEditNote.textContent = result.error || 'Load rule failed.';
        setNotice(result.error || 'Load rule failed.', 'bad');
        logEntry('err', 'Load auto mod rule failed: ' + (result.error || 'unknown error'));
        return;
      }
      fillAutoModEdit(result.rule);
      const text = 'Loaded rule "' + (result.rule.name || ruleId) + '". Change fields and save.';
      if (refs.autoModEditNote) refs.autoModEditNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · loaded auto mod rule ' + ruleId);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load rule';
      }
    }
  }

  async function saveAutoModRule() {
    const guildId = await serverGuild(refs.autoModEditNote, 'save a rule', 'Auto mod works in a server channel.');
    if (!guildId) return;
    const ruleId = API.messageId(field('autoModEditId') ? field('autoModEditId').value.trim() : '');
    if (!ruleId) {
      if (refs.autoModEditNote) refs.autoModEditNote.textContent = 'Rule ID must be 15 to 22 digits.';
      setNotice('Rule ID must be 15 to 22 digits.', 'bad');
      return;
    }
    if (!autoModEditLoaded || autoModEditLoaded.id !== ruleId) {
      if (refs.autoModEditNote) refs.autoModEditNote.textContent = 'Load the rule first.';
      setNotice('Load the rule first.', 'bad');
      return;
    }
    const loaded = autoModEditLoaded;
    const triggerKey = autoModTriggerKey(loaded);
    const name = field('autoModEditName') ? field('autoModEditName').value.trim() : '';
    if (!name) {
      if (refs.autoModEditNote) refs.autoModEditNote.textContent = 'Add a rule name.';
      setNotice('Add a rule name.', 'bad');
      return;
    }
    if (name.length > 100) {
      if (refs.autoModEditNote) refs.autoModEditNote.textContent = 'Rule name must be 1 to 100 characters.';
      setNotice('Rule name must be 1 to 100 characters.', 'bad');
      return;
    }
    const action = field('autoModEditAction') ? field('autoModEditAction').value : 'block';
    const preset = field('autoModEditPreset') ? field('autoModEditPreset').value : 'profanity';
    const keywords = field('autoModEditKeywords') ? field('autoModEditKeywords').value : '';
    const regex = field('autoModEditRegex') ? field('autoModEditRegex').value : '';
    const allowList = field('autoModEditAllow') ? field('autoModEditAllow').value : '';
    const mentionLimit = field('autoModEditMention') ? field('autoModEditMention').value.trim() : '';
    const alertChannelId = field('autoModEditAlertChannel') ? field('autoModEditAlertChannel').value.trim() : '';
    const minutes = field('autoModEditMinutes') ? field('autoModEditMinutes').value.trim() : '';
    const customMessage = field('autoModEditMessage') ? field('autoModEditMessage').value.trim() : '';
    const exemptRoles = field('autoModEditExemptRoles') ? field('autoModEditExemptRoles').value : '';
    const exemptChannels = field('autoModEditExemptChannels') ? field('autoModEditExemptChannels').value : '';
    const enabled = field('autoModEditEnabled') ? field('autoModEditEnabled').checked : true;
    const reason = field('autoModEditReason') ? field('autoModEditReason').value.trim() : '';
    const loadedAction = autoModActionKey(loaded);
    const loadedAlert = (loaded.actions || []).find((item) => item.type === 2);
    const loadedTimeout = (loaded.actions || []).find((item) => item.type === 3);
    const loadedBlock = (loaded.actions || []).find((item) => item.type === 1);
    const changed = name !== (loaded.name || '')
      || keywords.trim() !== (loaded.keywords || []).join(', ')
      || regex.trim() !== (loaded.regexPatterns || []).join('\n')
      || allowList.trim() !== (loaded.allowList || []).join(', ')
      || (triggerKey === 'mention' && mentionLimit !== String(loaded.mentionLimit == null ? 5 : loaded.mentionLimit))
      || (triggerKey === 'preset' && preset !== autoModPresetKey(loaded))
      || action !== loadedAction
      || alertChannelId !== (loadedAlert ? loadedAlert.channelId : '')
      || (action === 'timeout' && minutes !== String(loadedTimeout && loadedTimeout.durationSeconds ? Math.round(loadedTimeout.durationSeconds / 60) : 60))
      || (action === 'block' && customMessage !== (loadedBlock ? loadedBlock.customMessage : ''))
      || exemptRoles.trim() !== (loaded.exemptRoles || []).join(', ')
      || exemptChannels.trim() !== (loaded.exemptChannels || []).join(', ')
      || enabled !== (loaded.enabled === true);
    if (!changed) {
      if (refs.autoModEditNote) refs.autoModEditNote.textContent = 'Nothing changed.';
      setNotice('Nothing changed.');
      return;
    }
    const options = {
      guildId,
      ruleId,
      trigger: triggerKey,
      action,
      keywords,
      regex,
      allowList,
      mentionLimit,
      preset,
      alertChannelId,
      minutes,
      customMessage,
      exemptRoles,
      exemptChannels,
      enabled,
      token: apiState.token,
      origin: apiOrigin(),
    };
    if (name !== (loaded.name || '')) options.name = name;
    if (loaded.mentionRaid) options.mentionRaid = true;
    if (reason) options.reason = reason;
    const button = shell.querySelector('[data-act="saveAutoModRule"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }
    try {
      const result = await API.modifyAutoModRule(options);
      if (!result.ok) {
        if (refs.autoModEditNote) refs.autoModEditNote.textContent = result.error || 'Save rule failed.';
        setNotice(result.error || 'Save rule failed.', 'bad');
        logEntry('err', 'Save auto mod rule failed: ' + (result.error || 'unknown error'));
        return;
      }
      autoModEditLoaded = result.rule;
      fillAutoModEdit(result.rule);
      autoModRules = autoModRules.map((item) => item.id === result.rule.id ? result.rule : item);
      paintAutoMod();
      const text = 'Saved rule "' + (result.rule.name || ruleId) + '".';
      if (refs.autoModEditNote) refs.autoModEditNote.textContent = text;
      setNotice(text);
      logEntry('ok', channelLogLabel() + ' · saved auto mod rule ' + ruleId);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'save rule';
      }
    }
  }

  function paintWebhookEditNote() {
    if (!refs.webhookEditNote) return;
    if (webhookAvatarData) refs.webhookEditNote.textContent = webhookAvatarData.name + ' · ' + Math.max(1, Math.round(webhookAvatarData.bytes / 1024)) + ' KB ready. Save to set it.';
    else if (webhookAvatarClear) refs.webhookEditNote.textContent = 'Avatar will be removed on save.';
    else if (webhookEditLoaded && webhookEditLoaded.avatar) refs.webhookEditNote.textContent = 'This webhook has an avatar. Pick a new file to replace it, or press clear avatar.';
    else refs.webhookEditNote.textContent = 'Pick a PNG, JPG or GIF file up to 10 MB.';
  }

  function readWebhookAvatarFile(file) {
    if (!file) {
      webhookAvatarData = null;
      paintWebhookEditNote();
      return;
    }
    const name = String(file.name || 'image');
    const lower = name.toLowerCase();
    const type = String(file.type || '').toLowerCase();
    const okType = type === 'image/png' || type === 'image/jpeg' || type === 'image/jpg' || type === 'image/gif' || /\.(png|jpg|jpeg|gif)$/.test(lower);
    if (!okType) {
      webhookAvatarData = null;
      paintWebhookEditNote();
      setNotice('Pick a PNG, JPG or GIF file.', 'bad');
      return;
    }
    if (file.size > API.IMAGE_DATA_MAX_BYTES) {
      webhookAvatarData = null;
      paintWebhookEditNote();
      setNotice('Avatar must be 10 MB or less.', 'bad');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      let dataUri = String(reader.result || '');
      if (!/^data:image\/(png|jpeg|jpg|gif);base64,/.test(dataUri)) {
        const comma = dataUri.indexOf(',');
        if (comma === -1) {
          webhookAvatarData = null;
          paintWebhookEditNote();
          setNotice('Could not read that file.', 'bad');
          return;
        }
        let mime = 'image/png';
        if (/\.jpe?g$/.test(lower)) mime = 'image/jpeg';
        else if (/\.gif$/.test(lower)) mime = 'image/gif';
        dataUri = 'data:' + mime + ';base64,' + dataUri.slice(comma + 1);
      }
      webhookAvatarData = { name, bytes: file.size, dataUri };
      webhookAvatarClear = false;
      paintWebhookEditNote();
      setNotice('Avatar ready.');
    };
    reader.onerror = () => {
      webhookAvatarData = null;
      paintWebhookEditNote();
      setNotice('Could not read that file.', 'bad');
    };
    reader.readAsDataURL(file);
  }

  function clearWebhookAvatar() {
    webhookAvatarData = null;
    webhookAvatarClear = true;
    if (field('webhookEditAvatar')) field('webhookEditAvatar').value = '';
    paintWebhookEditNote();
    setNotice('Avatar will be removed on save.');
  }

  function fillWebhookEdit(webhook) {
    webhookEditLoaded = webhook;
    if (field('webhookEditId')) field('webhookEditId').value = webhook.id || '';
    if (field('webhookEditName')) field('webhookEditName').value = webhook.name || '';
    if (field('webhookEditChannel')) field('webhookEditChannel').value = webhook.channelId || '';
    if (field('webhookEditReason')) field('webhookEditReason').value = '';
    webhookAvatarData = null;
    webhookAvatarClear = false;
    if (field('webhookEditAvatar')) field('webhookEditAvatar').value = '';
    paintWebhookEditNote();
  }

  function editWebhookRow(row) {
    if (!row || !row.id) return;
    fillWebhookEdit(row);
    setNotice('Editing webhook "' + (row.name || row.id) + '". Change fields and save.');
  }

  async function loadWebhookEdit() {
    if (!userToken(refs.webhookEditNote, 'load a webhook')) return;
    const webhookId = API.messageId(field('webhookEditId') ? field('webhookEditId').value.trim() : '');
    if (!webhookId) {
      if (refs.webhookEditNote) refs.webhookEditNote.textContent = 'Webhook ID must be 15 to 22 digits.';
      setNotice('Webhook ID must be 15 to 22 digits.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadWebhook"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.getWebhook({ webhookId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.webhookEditNote) refs.webhookEditNote.textContent = result.error || 'Load webhook failed.';
        setNotice(result.error || 'Load webhook failed.', 'bad');
        logEntry('err', 'Load webhook failed: ' + (result.error || 'unknown error'));
        return;
      }
      fillWebhookEdit(result.webhook);
      const text = 'Loaded webhook "' + (result.webhook.name || webhookId) + '". Change fields and save.';
      if (refs.webhookEditNote) refs.webhookEditNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'webhook · loaded ' + webhookId);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load webhook';
      }
    }
  }

  async function saveWebhookEdit() {
    if (!userToken(refs.webhookEditNote, 'save a webhook')) return;
    const webhookId = API.messageId(field('webhookEditId') ? field('webhookEditId').value.trim() : '');
    if (!webhookId) {
      if (refs.webhookEditNote) refs.webhookEditNote.textContent = 'Webhook ID must be 15 to 22 digits.';
      setNotice('Webhook ID must be 15 to 22 digits.', 'bad');
      return;
    }
    if (!webhookEditLoaded || webhookEditLoaded.id !== webhookId) {
      if (refs.webhookEditNote) refs.webhookEditNote.textContent = 'Load the webhook first.';
      setNotice('Load the webhook first.', 'bad');
      return;
    }
    const loaded = webhookEditLoaded;
    const name = field('webhookEditName') ? field('webhookEditName').value.trim() : '';
    const channelId = field('webhookEditChannel') ? field('webhookEditChannel').value.trim() : '';
    const reason = field('webhookEditReason') ? field('webhookEditReason').value.trim() : '';
    const options = { webhookId, token: apiState.token, origin: apiOrigin() };
    if (name && name !== (loaded.name || '')) {
      if (name.length > 80) {
        if (refs.webhookEditNote) refs.webhookEditNote.textContent = 'Webhook name must be 1 to 80 characters.';
        setNotice('Webhook name must be 1 to 80 characters.', 'bad');
        return;
      }
      if (/clyde|discord/i.test(name)) {
        if (refs.webhookEditNote) refs.webhookEditNote.textContent = 'Webhook name cannot contain clyde or discord.';
        setNotice('Webhook name cannot contain clyde or discord.', 'bad');
        return;
      }
      options.name = name;
    }
    if (webhookAvatarData) options.avatar = webhookAvatarData.dataUri;
    else if (webhookAvatarClear) options.avatar = null;
    if (channelId && channelId !== (loaded.channelId || '')) {
      if (!API.channelId(channelId)) {
        if (refs.webhookEditNote) refs.webhookEditNote.textContent = 'Channel ID is not valid.';
        setNotice('Channel ID is not valid.', 'bad');
        return;
      }
      options.channelId = channelId;
    }
    if (reason) options.reason = reason;
    const keys = Object.keys(options).filter((key) => key !== 'webhookId' && key !== 'token' && key !== 'origin' && key !== 'reason');
    if (!keys.length) {
      if (refs.webhookEditNote) refs.webhookEditNote.textContent = 'Nothing changed.';
      setNotice('Nothing changed.');
      return;
    }
    const button = shell.querySelector('[data-act="saveWebhook"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }
    try {
      const result = await API.modifyWebhook(options);
      if (!result.ok) {
        if (refs.webhookEditNote) refs.webhookEditNote.textContent = result.error || 'Save webhook failed.';
        setNotice(result.error || 'Save webhook failed.', 'bad');
        logEntry('err', 'Save webhook failed: ' + (result.error || 'unknown error'));
        return;
      }
      webhookEditLoaded = result.webhook;
      fillWebhookEdit(result.webhook);
      webhookList = webhookList.map((item) => item.id === result.webhook.id ? Object.assign({}, item, { name: result.webhook.name, channelId: result.webhook.channelId, avatar: result.webhook.avatar }) : item);
      guildWebhookList = guildWebhookList.map((item) => item.id === result.webhook.id ? Object.assign({}, item, { name: result.webhook.name, channelId: result.webhook.channelId, avatar: result.webhook.avatar }) : item);
      paintWebhooks();
      paintGuildWebhooks();
      const text = 'Saved webhook "' + (result.webhook.name || webhookId) + '".';
      if (refs.webhookEditNote) refs.webhookEditNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'webhook · saved ' + webhookId);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'save webhook';
      }
    }
  }

  function paintDms() {
    const box = refs.dmAllList;
    if (!box) return;
    const rows = Array.isArray(dmList) ? dmList : [];
    box.hidden = !rows.length;
    box.textContent = '';
    if (!rows.length) return;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row dm-row';
      item.dataset.channelId = row.id;
      const main = document.createElement('div');
      main.className = 'pin-main dm-main';
      const name = document.createElement('b');
      name.textContent = row.name || 'dm';
      const meta = document.createElement('span');
      meta.textContent = 'ID ' + row.id + ' · ' + row.typeName + (row.recipientCount ? ' · ' + row.recipientCount + (row.recipientCount === 1 ? ' person' : ' people') : '');
      const small = document.createElement('small');
      small.textContent = row.recipients.length ? row.recipients.slice(0, 3).map((user) => user.name).join(', ') + (row.recipients.length > 3 ? ' +' + (row.recipients.length - 3) : '') : 'no recipients in the reply';
      main.appendChild(name);
      main.appendChild(meta);
      main.appendChild(small);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const copyButton = document.createElement('button');
      copyButton.type = 'button';
      copyButton.dataset.act = 'copyDmRow';
      copyButton.dataset.id = row.id;
      copyButton.textContent = 'copy';
      copyButton.addEventListener('click', () => copyRowValue(row.id, 'DM channel ID'));
      const useButton = document.createElement('button');
      useButton.type = 'button';
      useButton.dataset.act = 'useDmRow';
      useButton.dataset.id = row.id;
      useButton.textContent = 'use';
      useButton.addEventListener('click', () => useDmRow(row));
      actions.appendChild(copyButton);
      actions.appendChild(useButton);
      item.appendChild(main);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  function useDmRow(row) {
    if (!row || !row.id) return;
    if (state === 'running' || state === 'waiting' || state === 'window' || state === 'paused' || state === 'scheduled') {
      setNotice('Stop the run before changing the target.', 'bad');
      return;
    }
    readApiFields();
    const first = row.recipients[0] || {};
    const name = row.name || first.name || 'dm';
    apiState.channelId = row.id;
    if (field('apiChannel')) field('apiChannel').value = row.id;
    saveApi();
    apiChannel = {
      ok: true,
      id: row.id,
      name,
      type: row.type === 3 ? 3 : 1,
      typeName: row.typeName,
      direct: true,
      sendable: true,
      nsfw: false,
      guildId: '',
      parentId: '',
      topic: '',
      slowmode: 0,
      flags: 0,
      availableTags: [],
    };
    targetInfo[row.id] = apiChannel;
    rememberChannel({ id: row.id, name });
    paintApi();
    paint();
    setNotice('DM channel ' + row.id + ' is the target.');
    logEntry('ok', 'Target set to DM channel ' + row.id + '.');
  }

  async function loadDms() {
    if (!userToken(refs.dmAllNote, 'load your DMs')) return;
    const button = shell.querySelector('[data-act="loadDms"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.listUserDms({ token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.dmAllNote) refs.dmAllNote.textContent = result.error || 'Load DMs failed.';
        setNotice(result.error || 'Load DMs failed.', 'bad');
        logEntry('err', 'Load DMs failed: ' + (result.error || 'unknown error'));
        return;
      }
      dmList = result.channels;
      dmsLoaded = true;
      paintDms();
      const text = dmList.length ? 'Loaded ' + dmList.length + (dmList.length === 1 ? ' DM channel.' : ' DM channels.') : 'No DM channels.';
      if (refs.dmAllNote) refs.dmAllNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'user · loaded ' + dmList.length + (dmList.length === 1 ? ' DM channel' : ' DM channels'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load my DMs';
      }
    }
  }

  // Round 145: add or remove a group DM recipient. The access token field is
  // a secret: it is read at click time and never saved, logged or shown.
  function groupDmTarget(noteEl, action) {
    if (!userToken(noteEl, action)) return null;
    const channelRaw = field('groupDmChannel') ? field('groupDmChannel').value.trim() : '';
    const channelId = channelRaw || apiState.channelId || '';
    if (!API.channelId(channelId)) {
      const text = 'Add a group DM channel ID first.';
      if (noteEl) noteEl.textContent = text;
      setNotice(text, 'bad');
      return null;
    }
    const userId = field('groupDmUser') ? field('groupDmUser').value.trim() : '';
    if (!API.channelId(userId)) {
      const text = 'Add a user ID first.';
      if (noteEl) noteEl.textContent = text;
      setNotice(text, 'bad');
      return null;
    }
    return { channelId, userId };
  }

  async function addGroupDm() {
    const target = groupDmTarget(refs.groupDmNote, 'add a recipient');
    if (!target) return;
    const accessToken = field('groupDmToken') ? field('groupDmToken').value.trim() : '';
    if (!accessToken) {
      const text = 'Add the user access token first.';
      if (refs.groupDmNote) refs.groupDmNote.textContent = text;
      setNotice(text, 'bad');
      return;
    }
    const nick = field('groupDmNick') ? field('groupDmNick').value.trim() : '';
    const button = shell.querySelector('[data-act="addGroupDm"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Adding...';
    }
    try {
      const result = await API.addGroupDmRecipient({ channelId: target.channelId, userId: target.userId, accessToken, nick, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.groupDmNote) refs.groupDmNote.textContent = result.error || 'Add recipient failed.';
        setNotice(result.error || 'Add recipient failed.', 'bad');
        logEntry('err', 'Add group DM recipient failed: ' + (result.error || 'unknown error'));
        return;
      }
      const text = 'Added user ' + target.userId + ' to the group DM.';
      if (refs.groupDmNote) refs.groupDmNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'user · added ' + target.userId + ' to group DM ' + target.channelId);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'add recipient';
      }
    }
  }

  async function removeGroupDm() {
    const target = groupDmTarget(refs.groupDmNote, 'remove a recipient');
    if (!target) return;
    const button = shell.querySelector('[data-act="removeGroupDm"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Removing...';
    }
    try {
      const result = await API.removeGroupDmRecipient({ channelId: target.channelId, userId: target.userId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.groupDmNote) refs.groupDmNote.textContent = result.error || 'Remove recipient failed.';
        setNotice(result.error || 'Remove recipient failed.', 'bad');
        logEntry('err', 'Remove group DM recipient failed: ' + (result.error || 'unknown error'));
        return;
      }
      const text = 'Removed user ' + target.userId + ' from the group DM.';
      if (refs.groupDmNote) refs.groupDmNote.textContent = text;
      setNotice(text);
      logEntry('ok', 'user · removed ' + target.userId + ' from group DM ' + target.channelId);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'remove recipient';
      }
    }
  }

  // Round 128: channel webhook manager. The webhook token is a secret; the
  // panel only uses it to fill the webhook URL field and never logs it.
  function paintWebhooksHint() {
    if (!refs.webhooksHint) return;
    const name = field('webhookNewName') ? field('webhookNewName').value.trim() : '';
    let hint = 'optional · create, list or edit webhooks';
    let state = 'off';
    if (name) {
      if (name.length > 80) {
        hint = 'webhook name is over 80 characters';
        state = 'bad';
      } else if (/clyde|discord/i.test(name)) {
        hint = 'name cannot contain clyde or discord';
        state = 'bad';
      } else {
        hint = 'creates webhook "' + (name.length > 28 ? name.slice(0, 28) + '...' : name) + '"';
        state = 'on';
      }
    }
    refs.webhooksHint.textContent = hint;
    if (refs.webhooksBox) refs.webhooksBox.dataset.state = state;
  }

  function paintWebhooks() {
    const box = refs.webhookList;
    if (!box) return;
    const rows = Array.isArray(webhookList) ? webhookList : [];
    box.hidden = !rows.length;
    box.textContent = '';
    if (!rows.length) return;
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'pin-row webhook-row';
      item.dataset.webhookId = row.id;
      const main = document.createElement('div');
      main.className = 'pin-main webhook-main';
      const name = document.createElement('b');
      name.textContent = row.name || 'webhook';
      const meta = document.createElement('span');
      meta.textContent = 'ID ' + row.id + ' · type ' + row.type;
      const small = document.createElement('small');
      small.textContent = (row.channelId ? 'channel ' + row.channelId + ' · ' : '') + (row.url ? 'token ready · use fills the webhook URL' : 'no token in the reply');
      main.appendChild(name);
      main.appendChild(meta);
      main.appendChild(small);
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const useButton = document.createElement('button');
      useButton.type = 'button';
      useButton.dataset.act = 'useWebhook';
      useButton.dataset.id = row.id;
      useButton.textContent = 'use';
      useButton.disabled = !row.url;
      if (row.url) useButton.addEventListener('click', () => useWebhook(row));
      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.dataset.act = 'deleteWebhook';
      deleteButton.dataset.id = row.id;
      deleteButton.textContent = 'delete';
      deleteButton.addEventListener('click', () => armWebhookDelete(row, deleteButton));
      actions.appendChild(useButton);
      const editButton = document.createElement('button');
      editButton.type = 'button';
      editButton.dataset.act = 'editWebhook';
      editButton.dataset.id = row.id;
      editButton.textContent = 'edit';
      editButton.addEventListener('click', () => editWebhookRow(row));
      actions.appendChild(editButton);
      actions.appendChild(deleteButton);
      item.appendChild(main);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  function useWebhook(row) {
    if (!row || !row.url) {
      setNotice('This webhook has no token.', 'bad');
      return;
    }
    if (state === 'running' || state === 'waiting' || state === 'window' || state === 'paused' || state === 'scheduled') {
      setNotice('Stop the run before changing the send mode.', 'bad');
      return;
    }
    const input = field('apiWebhook');
    if (!input) return;
    input.value = row.url;
    readApiFields();
    apiState.mode = 'webhook';
    webhookInfo = { ok: true, id: row.id, name: row.name, channelId: row.channelId, guildId: row.guildId, type: row.type };
    saveApi();
    paintApiMode();
    paintApi();
    paintReadiness();
    paintPreflight();
    paint();
    setNotice('Webhook "' + row.name + '" is the send webhook. Webhook mode is on.');
    logEntry('ok', 'Webhook "' + row.name + '" set as the send webhook.');
  }

  function disarmWebhookDelete(button) {
    webhookDeleteArmed = '';
    if (webhookDeleteTimer) {
      clearTimeout(webhookDeleteTimer);
      webhookDeleteTimer = null;
    }
    const target = button || shell.querySelector('[data-act="deleteWebhook"][data-armed="1"]');
    if (target) {
      target.disabled = false;
      target.textContent = 'delete';
      delete target.dataset.armed;
    }
  }

  function armWebhookDelete(row, button) {
    if (!button || button.disabled) return;
    if (webhookDeleteArmed === row.id) {
      disarmWebhookDelete(button);
      deleteWebhookRow(row, button);
      return;
    }
    disarmWebhookDelete();
    webhookDeleteArmed = row.id;
    button.dataset.armed = '1';
    button.textContent = 'sure?';
    setNotice('Press delete again to remove webhook "' + (row.name || row.id) + '".');
    webhookDeleteTimer = setTimeout(() => { disarmWebhookDelete(button); }, 4000);
  }

  async function deleteWebhookRow(row, button) {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Deleting...';
    }
    try {
      const result = await API.deleteWebhook({ webhookId: row.id, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        setNotice(result.error || 'Delete webhook failed.', 'bad');
        logEntry('err', 'Delete webhook failed: ' + (result.error || 'unknown error'));
        if (button && button.isConnected) {
          button.disabled = false;
          button.textContent = 'delete';
        }
        return;
      }
      webhookList = webhookList.filter((item) => item.id !== row.id);
      paintWebhooks();
      if (refs.webhooksNote) {
        refs.webhooksNote.textContent = webhookList.length
          ? webhookList.length + (webhookList.length === 1 ? ' webhook loaded.' : ' webhooks loaded.')
          : 'No channel webhooks.';
      }
      const current = API.parseWebhookUrl(apiState.webhookUrl);
      let cleared = false;
      if (current && current.id === row.id) {
        if (field('apiWebhook')) field('apiWebhook').value = '';
        apiState.webhookUrl = '';
        webhookInfo = null;
        saveApi();
        paintApi();
        cleared = true;
      }
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · deleted webhook ' + row.id + ' · ' + (row.name || 'webhook'));
      setNotice(result.already
        ? 'Webhook was already gone.'
        : (cleared ? 'Deleted webhook "' + (row.name || row.id) + '". The saved webhook URL was cleared.' : 'Deleted webhook "' + (row.name || row.id) + '".'));
    } catch (error) {
      setNotice('Delete webhook failed.', 'bad');
      if (button && button.isConnected) {
        button.disabled = false;
        button.textContent = 'delete';
      }
    }
  }

  async function createWebhook() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const name = field('webhookNewName') ? field('webhookNewName').value.trim() : '';
    if (!name) {
      setNotice('Add a webhook name.', 'bad');
      return;
    }
    if (name.length > 80) {
      setNotice('Webhook name must be 1 to 80 characters.', 'bad');
      return;
    }
    if (/clyde|discord/i.test(name)) {
      setNotice('Webhook name cannot contain clyde or discord.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="createWebhook"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Creating...';
    }
    try {
      const result = await API.createWebhook({ channelId: apiState.channelId, token: apiState.token, name, origin: apiOrigin() });
      if (!result.ok) {
        setNotice(result.error || 'Create webhook failed.', 'bad');
        logEntry('err', 'Create webhook failed: ' + (result.error || 'unknown error'));
        return;
      }
      if (webhooksLoaded) {
        webhookList = webhookList.filter((row) => row.id !== result.webhook.id);
        webhookList.unshift(result.webhook);
        paintWebhooks();
        if (refs.webhooksNote) {
          refs.webhooksNote.textContent = webhookList.length + (webhookList.length === 1 ? ' webhook loaded.' : ' webhooks loaded.');
        }
      }
      if (field('webhookNewName')) field('webhookNewName').value = '';
      paintWebhooksHint();
      const label = apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId);
      logEntry('ok', label + ' · created webhook ' + result.webhook.id + ' · ' + result.webhook.name);
      setNotice('Created webhook "' + result.webhook.name + '".');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'create webhook';
      }
    }
  }

  async function loadWebhooks() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      if (refs.webhooksNote) refs.webhooksNote.textContent = 'Add a token in token mode to load webhooks.';
      setNotice('Add a token in token mode to load webhooks.', 'bad');
      return;
    }
    if (!API.channelId(apiState.channelId)) {
      if (refs.webhooksNote) refs.webhooksNote.textContent = 'Add a channel ID first.';
      setNotice('Add a channel ID first.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="loadWebhooks"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.listWebhooks({ channelId: apiState.channelId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        if (refs.webhooksNote) refs.webhooksNote.textContent = result.error || 'Load webhooks failed.';
        setNotice(result.error || 'Load webhooks failed.', 'bad');
        logEntry('err', 'Load webhooks failed: ' + (result.error || 'unknown error'));
        return;
      }
      webhookList = result.webhooks;
      webhooksLoaded = true;
      disarmWebhookDelete();
      paintWebhooks();
      if (!webhookList.length) {
        if (refs.webhooksNote) refs.webhooksNote.textContent = 'No channel webhooks.';
        setNotice('No channel webhooks.');
        return;
      }
      if (refs.webhooksNote) refs.webhooksNote.textContent = webhookList.length + (webhookList.length === 1 ? ' webhook loaded.' : ' webhooks loaded.');
      setNotice('Loaded ' + webhookList.length + (webhookList.length === 1 ? ' webhook.' : ' webhooks.'));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'load webhooks';
      }
    }
  }

  function clearTheme() {
    if (field('themeColors')) field('themeColors').value = '';
    if (field('themeAngle')) field('themeAngle').value = '0';
    if (field('themeMix')) field('themeMix').value = '58';
    if (field('themeBase')) field('themeBase').value = '1';
    commitForm();
    setNotice('Theme cleared.');
  }

  function clearCard() {
    if (field('cardOn')) field('cardOn').checked = false;
    if (field('cardAccent')) field('cardAccent').value = '';
    if (field('cardSpoiler')) field('cardSpoiler').checked = false;
    if (field('cardImage')) field('cardImage').value = '';
    if (field('cardThumb')) field('cardThumb').value = '';
    if (field('cardThumbSize')) field('cardThumbSize').value = '0';
    if (field('cardThumbSpoiler')) field('cardThumbSpoiler').checked = false;
    paintCardCollapsible([]);
    paintCardOverflow([]);
    commitForm();
    paintCard();
    setNotice('Card cleared.');
  }

  // Round 115: the embed summary line, state and small preview card. Round
  // 116 adds field rows and an optional send time. The preview uses
  // textContent only, never HTML.
  function paintEmbed() {
    if (!refs.embedHint) return;
    const files = attachmentFiles.map((file) => (file && file.name ? file.name : ''));
    const check = C.embedFromConfig ? C.embedFromConfig(config, { files }) : { active: false, valid: true, embed: null, error: '', title: '', color: '', fields: 0, timestamp: false };
    if (!check.active) {
      refs.embedHint.textContent = 'optional · rich card with title and text';
    } else if (!check.valid) {
      refs.embedHint.textContent = check.error;
    } else {
      const fieldCount = Number(check.fields) || 0;
      const iconOn = Boolean((check.embed && check.embed.author && check.embed.author.icon_url) || (check.embed && check.embed.footer && check.embed.footer.icon_url));
      refs.embedHint.textContent = 'embed on'
        + (check.title ? ' · ' + check.title : '')
        + (check.color ? ' · ' + check.color : '')
        + (fieldCount ? ' · ' + fieldCount + (fieldCount === 1 ? ' field' : ' fields') : '')
        + (check.timestamp ? ' · time' : '')
        + (iconOn ? ' · icons' : '');
    }
    if (refs.embedBox) refs.embedBox.dataset.state = check.active ? (check.valid ? 'on' : 'bad') : 'off';
    const preview = refs.embedPreview;
    if (!preview) return;
    const embed = check.embed;
    preview.hidden = !embed;
    if (!embed) return;
    if (refs.embedPreviewTitle) {
      refs.embedPreviewTitle.textContent = embed.title || '';
      refs.embedPreviewTitle.hidden = !embed.title;
    }
    if (refs.embedPreviewDesc) {
      const desc = embed.description || '';
      refs.embedPreviewDesc.textContent = desc.length > 240 ? desc.slice(0, 240) + '…' : desc;
      refs.embedPreviewDesc.hidden = !desc;
    }
    if (refs.embedPreviewFields) {
      const list = Array.isArray(embed.fields) ? embed.fields : [];
      const lines = list.slice(0, 3).map((item) => item.name + ': ' + (item.value.length > 60 ? item.value.slice(0, 60) + '…' : item.value));
      if (list.length > 3) lines.push('+' + (list.length - 3) + ' more');
      refs.embedPreviewFields.textContent = lines.join('\n');
      refs.embedPreviewFields.hidden = !lines.length;
    }
    if (refs.embedPreviewFooter) {
      const parts = [];
      if (embed.author && embed.author.name) parts.push(embed.author.name);
      if (embed.footer && embed.footer.text) parts.push(embed.footer.text);
      if (embed.timestamp) parts.push('time on');
      refs.embedPreviewFooter.textContent = parts.join(' · ');
      refs.embedPreviewFooter.hidden = !parts.length;
      const authorIcon = embed.author && embed.author.icon_url && /^https?:\/\//i.test(embed.author.icon_url) ? embed.author.icon_url : '';
      const footerIcon = embed.footer && embed.footer.icon_url && /^https?:\/\//i.test(embed.footer.icon_url) ? embed.footer.icon_url : '';
      if (refs.embedPreviewAuthorIcon) {
        refs.embedPreviewAuthorIcon.hidden = !authorIcon;
        if (authorIcon) refs.embedPreviewAuthorIcon.src = authorIcon;
        else refs.embedPreviewAuthorIcon.removeAttribute('src');
      }
      if (refs.embedPreviewFooterIcon) {
        refs.embedPreviewFooterIcon.hidden = !footerIcon;
        if (footerIcon) refs.embedPreviewFooterIcon.src = footerIcon;
        else refs.embedPreviewFooterIcon.removeAttribute('src');
      }
      if (refs.embedPreviewFooterWrap) refs.embedPreviewFooterWrap.hidden = !parts.length && !authorIcon && !footerIcon;
    }
    if (refs.embedColorBar) {
      refs.embedColorBar.style.background = embed.color != null
        ? '#' + Number(embed.color).toString(16).padStart(6, '0')
        : 'var(--line)';
    }
    if (refs.embedPreviewThumb) {
      const thumb = embed.thumbnail && embed.thumbnail.url && /^https?:\/\//i.test(embed.thumbnail.url)
        ? embed.thumbnail.url
        : '';
      refs.embedPreviewThumb.hidden = !thumb;
      if (thumb) refs.embedPreviewThumb.src = thumb;
      else refs.embedPreviewThumb.removeAttribute('src');
    }
  }

  // Round 116: one row per embed field. The list is built only on load, add,
  // remove and clear, so typing in a row never loses focus.
  function paintEmbedFields(fields) {
    const list = refs.embedFieldsList;
    if (!list) return;
    const rows = Array.isArray(fields) ? fields : [];
    list.textContent = '';
    rows.forEach((item, index) => {
      const row = document.createElement('div');
      row.className = 'embed-field-row';
      const name = document.createElement('input');
      name.type = 'text';
      name.maxLength = 256;
      name.placeholder = 'field name';
      name.autocomplete = 'off';
      name.spellcheck = false;
      name.dataset.embedField = 'name';
      name.value = item && item.name ? item.name : '';
      name.setAttribute('aria-label', 'Field ' + (index + 1) + ' name');
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.dataset.act = 'removeEmbedField';
      remove.textContent = '×';
      remove.setAttribute('aria-label', 'Remove field ' + (index + 1));
      const value = document.createElement('input');
      value.type = 'text';
      value.maxLength = 1024;
      value.placeholder = 'field value';
      value.autocomplete = 'off';
      value.spellcheck = false;
      value.dataset.embedField = 'value';
      value.value = item && item.value ? item.value : '';
      value.setAttribute('aria-label', 'Field ' + (index + 1) + ' value');
      const inlineLabel = document.createElement('label');
      inlineLabel.className = 'embed-inline';
      const inline = document.createElement('input');
      inline.type = 'checkbox';
      inline.dataset.embedField = 'inline';
      inline.checked = Boolean(item && item.inline);
      inlineLabel.appendChild(inline);
      inlineLabel.appendChild(document.createTextNode(' inline'));
      row.appendChild(name);
      row.appendChild(remove);
      row.appendChild(value);
      row.appendChild(inlineLabel);
      list.appendChild(row);
      for (const input of [name, value, inline]) {
        input.addEventListener('input', commitForm);
        input.addEventListener('change', commitForm);
      }
      remove.addEventListener('click', () => removeEmbedField(index));
    });
    if (refs.embedFieldsHint) refs.embedFieldsHint.textContent = rows.length + ' of 25 fields';
    const addButton = shell ? shell.querySelector('[data-act="addEmbedField"]') : null;
    if (addButton) addButton.disabled = rows.length >= 25;
  }

  function readEmbedFields() {
    if (!refs.embedFieldsList) return [];
    return Array.from(refs.embedFieldsList.querySelectorAll('.embed-field-row')).map((row) => {
      const name = row.querySelector('[data-embed-field="name"]');
      const value = row.querySelector('[data-embed-field="value"]');
      const inline = row.querySelector('[data-embed-field="inline"]');
      return {
        name: name ? name.value : '',
        value: value ? value.value : '',
        inline: Boolean(inline && inline.checked),
      };
    });
  }

  function addEmbedField() {
    const rows = readEmbedFields();
    if (rows.length >= 25) {
      setNotice('You can add up to 25 fields.', 'bad');
      return;
    }
    rows.push({ name: '', value: '', inline: false });
    paintEmbedFields(rows);
    const inputs = refs.embedFieldsList ? refs.embedFieldsList.querySelectorAll('[data-embed-field="name"]') : [];
    if (inputs.length) inputs[inputs.length - 1].focus();
    commitForm();
  }

  function removeEmbedField(index) {
    const rows = readEmbedFields();
    rows.splice(index, 1);
    paintEmbedFields(rows);
    commitForm();
  }

  function clearEmbed() {
    for (const id of ['embedTitle', 'embedUrl', 'embedDescription', 'embedColor', 'embedFooter', 'embedImage', 'embedThumbnail', 'embedAuthor', 'embedAuthorUrl', 'embedAuthorIcon', 'embedFooterIcon']) {
      const input = field(id);
      if (input) input.value = '';
    }
    if (field('embedTimestamp')) field('embedTimestamp').checked = false;
    paintEmbedFields([]);
    commitForm();
    setNotice('Embed cleared.');
  }

  // Round 118: one row per link button. The list is built only on load, add,
  // remove and clear, so typing in a row never loses focus.
  function paintLinkButtons(buttons) {
    const list = refs.buttonsList;
    if (!list) return;
    const rows = Array.isArray(buttons) ? buttons : [];
    list.textContent = '';
    rows.forEach((item, index) => {
      const row = document.createElement('div');
      row.className = 'embed-field-row button-row';
      const label = document.createElement('input');
      label.type = 'text';
      label.maxLength = 80;
      label.placeholder = 'button label';
      label.autocomplete = 'off';
      label.spellcheck = false;
      label.dataset.buttonField = 'label';
      label.value = item && item.label ? item.label : '';
      label.setAttribute('aria-label', 'Button ' + (index + 1) + ' label');
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.dataset.act = 'removeButton';
      remove.textContent = '×';
      remove.setAttribute('aria-label', 'Remove button ' + (index + 1));
      const url = document.createElement('input');
      url.type = 'text';
      url.maxLength = 512;
      url.placeholder = 'https://example.com';
      url.autocomplete = 'off';
      url.spellcheck = false;
      url.dataset.buttonField = 'url';
      url.value = item && item.url ? item.url : '';
      url.setAttribute('aria-label', 'Button ' + (index + 1) + ' URL');
      row.appendChild(label);
      row.appendChild(remove);
      row.appendChild(url);
      list.appendChild(row);
      for (const input of [label, url]) {
        input.addEventListener('input', commitForm);
        input.addEventListener('change', commitForm);
      }
      remove.addEventListener('click', () => removeLinkButton(index));
    });
    if (refs.buttonsCount) refs.buttonsCount.textContent = rows.length + ' of 5 buttons';
    const addButton = shell ? shell.querySelector('[data-act="addButton"]') : null;
    if (addButton) addButton.disabled = rows.length >= 5;
  }

  function readLinkButtons() {
    if (!refs.buttonsList) return [];
    return Array.from(refs.buttonsList.querySelectorAll('.button-row')).map((row) => {
      const label = row.querySelector('[data-button-field="label"]');
      const url = row.querySelector('[data-button-field="url"]');
      return {
        label: label ? label.value : '',
        url: url ? url.value : '',
      };
    });
  }

  function addLinkButton() {
    const rows = readLinkButtons();
    if (rows.length >= 5) {
      setNotice('You can add up to 5 buttons.', 'bad');
      return;
    }
    rows.push({ label: '', url: '' });
    paintLinkButtons(rows);
    const inputs = refs.buttonsList ? refs.buttonsList.querySelectorAll('[data-button-field="label"]') : [];
    if (inputs.length) inputs[inputs.length - 1].focus();
    commitForm();
  }

  function removeLinkButton(index) {
    const rows = readLinkButtons();
    rows.splice(index, 1);
    paintLinkButtons(rows);
    commitForm();
  }

  function clearLinkButtons() {
    paintLinkButtons([]);
    commitForm();
    setNotice('Buttons cleared.');
  }

  // When the checked channel has a slowmode above the Legit delay, offer one
  // click to raise the delay (capped at maxLegitDelay). Rage waits on
  // retry_after and gets no button; a channel with no slowmode hides it.
  function paintSlowmodeMatch() {
    const box = refs.slowmodeMatch;
    if (!box) return;
    if (webhookMode()) {
      box.hidden = true;
      if (refs.slowmodeMatchText) refs.slowmodeMatchText.textContent = '';
      return;
    }
    const slow = apiChannel && apiChannel.slowmode && C.slowmodeSeconds ? C.slowmodeSeconds(apiChannel.slowmode) : 0;
    const target = C.slowmodeMatch ? C.slowmodeMatch(slow, config) : 0;
    box.hidden = !target;
    if (!target) {
      if (refs.slowmodeMatchText) refs.slowmodeMatchText.textContent = '';
      return;
    }
    if (refs.slowmodeMatchText) {
      refs.slowmodeMatchText.textContent = C.slowmodeWarning(slow, config) + ' Raise it to ' + target + ' s.';
    }
  }

  function matchSlowmode() {
    const slow = apiChannel && apiChannel.slowmode && C.slowmodeSeconds ? C.slowmodeSeconds(apiChannel.slowmode) : 0;
    const target = C.slowmodeMatch ? C.slowmodeMatch(slow, config) : 0;
    if (!target) return;
    config.legitDelay = target;
    field('legitDelay').value = String(target);
    saveConfig();
    summary();
    paint();
    const capped = target < slow;
    setNotice(capped
      ? 'Legit delay raised to ' + target + ' s. Slowmode is ' + slow + ' s, above the ' + C.LIMITS.maxLegitDelay + ' s max; 429 waits still apply.'
      : 'Legit delay raised to ' + target + ' s to match the slowmode.');
  }

  async function checkChannel() {
    readApiFields();
    saveApi();
    const gate = API.startCheck({ channelId: apiState.channelId, token: apiState.token });
    if (!gate.ok) {
      apiChannel = null;
      paintChannelInfo();
      paintSlowmodeMatch();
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
      const primaryId = API.channelId(apiState.channelId);
      const targets = C.targetList ? C.targetList(apiState.channelId, apiState.extraChannels) : [primaryId];
      let primaryInfo = null;
      for (const id of targets) {
        const info = await API.channelInfo({ channelId: id, token: apiState.token, origin: apiOrigin() });
        const label = id === primaryId ? '' : API.target({ channelId: id }) + ' · ';
        if (!info.ok) {
          apiChannel = null;
          paintChannelInfo();
          paintSlowmodeMatch();
          refs.apiName.textContent = label + info.error;
          refs.apiName.className = 'api-name bad';
          setNotice(label + info.error, 'bad');
          paint();
          return;
        }
        const blocked = API.channelBlock ? API.channelBlock(info) : (info.direct ? 'Direct messages are blocked.' : '');
        if (blocked) {
          apiChannel = id === primaryId ? info : null;
          if (apiChannel) {
            paintApi();
          } else {
            paintChannelInfo();
            refs.apiName.textContent = label + blocked;
            refs.apiName.className = 'api-name bad';
          }
          setNotice(label + blocked, 'bad');
          paint();
          return;
        }
        targetInfo[id] = info;
        rememberChannel({ id: info.id, name: info.name });
        if (id === primaryId) primaryInfo = info;
      }
      apiChannel = primaryInfo;
      if (apiChannel) rememberChannel({ id: apiChannel.id, name: apiChannel.name });
      paintApi();
      const warning = C.slowmodeWarning ? C.slowmodeWarning(apiChannel.slowmode, config) : '';
      const slow = C.slowmodeSeconds ? C.slowmodeSeconds(apiChannel.slowmode) : 0;
      const slowLine = warning || (slow ? 'Slowmode ' + slow + ' s.' : '');
      const nsfwLine = apiChannel.nsfw ? 'NSFW channel.' : '';
      const extra = [slowLine, nsfwLine].filter(Boolean).join(' ');
      const extrasText = API.channelInfoExtrasText ? API.channelInfoExtrasText(apiChannel) : '';
      const more = targets.length > 1 ? ' + ' + (targets.length - 1) + ' more' : '';
      setNotice('Channel checked: ' + (apiChannel.name ? '#' + apiChannel.name : apiChannel.id) + more + '.'
        + (extra ? ' ' + extra : '') + (extrasText ? ' ' + extrasText + '.' : ''), warning ? 'bad' : '');
      paint();
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'Check channel';
      }
      if (refs.apiBox) refs.apiBox.removeAttribute('aria-busy');
    }
  }

  // Round 111: paint the server channel picker from the saved list and the
  // filter text. The picker keeps the current choice when it still matches.
  function paintChannelPicker() {
    const select = refs.guildChannelPick;
    if (!select) return;
    const query = refs.channelPickFilter ? refs.channelPickFilter.value.trim().toLowerCase() : '';
    const all = Array.isArray(guildChannelList) ? guildChannelList : [];
    const words = query.split(/\s+/).filter(Boolean);
    const list = all.filter((channel) => {
      if (!words.length) return true;
      const hay = ('#' + (channel.name || channel.id) + ' ' + (channel.typeName || '')).toLowerCase();
      return words.every((word) => hay.includes(word));
    });
    const current = select.value;
    select.innerHTML = '';
    const first = document.createElement('option');
    first.value = '';
    first.textContent = 'pick a channel';
    select.appendChild(first);
    for (const channel of list) {
      const option = document.createElement('option');
      option.value = channel.id;
      option.textContent = '#' + (channel.name || channel.id)
        + (channel.typeName && channel.typeName !== 'text' ? ' · ' + channel.typeName : '')
        + (channel.nsfw ? ' · nsfw' : '');
      select.appendChild(option);
    }
    if (list.some((channel) => channel.id === current)) select.value = current;
    const hint = refs.channelPickHint;
    if (hint) {
      hint.hidden = !all.length;
      hint.textContent = !all.length
        ? ''
        : list.length === all.length
          ? all.length + (all.length === 1 ? ' channel' : ' channels')
          : list.length + ' of ' + all.length + ' channels';
    }
  }

  // Round 110: list the channels of the server behind the checked channel and
  // let the person pick one by name. The token stays in the header.
  async function listChannels() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    const guildId = apiChannel && apiChannel.guildId;
    if (!guildId) {
      setNotice('Check a server channel first. Then list channels.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="listChannels"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Loading...';
    }
    try {
      const result = await API.guildChannels({ guildId, token: apiState.token, origin: apiOrigin() });
      if (!result.ok) {
        setNotice(result.error, 'bad');
        logEntry('err', 'Channel list failed: ' + result.error);
        return;
      }
      const list = result.channels.filter((channel) => channel.sendable || channel.type === 15 || channel.type === 16);
      if (!list.length) {
        setNotice('No text channels found.', 'bad');
        logEntry('info', 'Channel list is empty.');
        return;
      }
      const select = refs.guildChannelPick;
      if (!select) return;
      guildChannelList = list;
      if (refs.channelPickFilter) refs.channelPickFilter.value = '';
      paintChannelPicker();
      if (refs.channelPickRow) refs.channelPickRow.hidden = false;
      setNotice('Channel list loaded: ' + list.length + ' channels. Pick one.');
      logEntry('info', 'Channel list loaded: ' + list.length + ' channels.');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'List channels';
      }
    }
  }

  async function pickGuildChannel() {
    const select = refs.guildChannelPick;
    const id = select ? select.value : '';
    if (!id) return;
    field('apiChannel').value = id;
    apiChannel = null;
    if (refs.channelPickRow) refs.channelPickRow.hidden = true;
    if (refs.channelPickFilter) refs.channelPickFilter.value = '';
    paintApi();
    await checkChannel();
  }

  // Round 110: start a thread in a forum or media channel from the first queue
  // line. The new thread ID becomes the channel ID and the first line leaves
  // the queue, so the starter message is not sent twice.
  async function createThread() {
    readApiFields();
    saveApi();
    if (!TOKEN || !TOKEN.isToken(apiState.token)) {
      setNotice('The token must have three parts separated by dots.', 'bad');
      paintToken();
      return;
    }
    const info = apiChannel;
    if (!info || (info.type !== 15 && info.type !== 16)) {
      setNotice('Check a forum or media channel first.', 'bad');
      return;
    }
    const board = parsed().board;
    if (board.error && board.error !== 'Add at least one message.') {
      setNotice(board.error, 'bad');
      return;
    }
    if (!board.count) {
      setNotice('Add a message first. The first line starts the thread.', 'bad');
      return;
    }
    const candidate = readForm();
    const pollCheck = C.pollFromConfig ? C.pollFromConfig(candidate) : { active: false, valid: true, error: '' };
    if (pollCheck.active) {
      setNotice(pollCheck.valid ? 'Polls are not supported in forum starters.' : pollCheck.error, 'bad');
      return;
    }
    const themeCheck = C.sharedThemeFromConfig ? C.sharedThemeFromConfig(candidate) : { active: false, valid: true, error: '' };
    if (themeCheck.active) {
      setNotice(themeCheck.valid ? 'Themes are not supported in forum starters.' : themeCheck.error, 'bad');
      return;
    }
    const cardCheck = C.cardFromConfig ? C.cardFromConfig(candidate, { files: attachmentFiles.map((file) => (file && file.name ? file.name : '')) }) : { active: false, valid: true, card: null, error: '' };
    if (cardCheck.active && !cardCheck.valid) {
      setNotice(cardCheck.error, 'bad');
      return;
    }
    const embedCheck = C.embedFromConfig ? C.embedFromConfig(candidate, { files: attachmentFiles.map((file) => (file && file.name ? file.name : '')) }) : { active: false, valid: true, embed: null, error: '' };
    if (embedCheck.active && !embedCheck.valid) {
      setNotice(embedCheck.error, 'bad');
      return;
    }
    const altCheck = API.checkFileAlts ? API.checkFileAlts(attachmentFiles, attachmentAlts) : { ok: true, error: '' };
    if (!altCheck.ok) {
      setNotice(altCheck.error, 'bad');
      return;
    }
    const buttonsCheck = C.linkButtonsFromConfig ? C.linkButtonsFromConfig(candidate) : { active: false, valid: true, buttons: [], error: '', count: 0 };
    if (buttonsCheck.active && !buttonsCheck.valid) {
      setNotice(buttonsCheck.error, 'bad');
      return;
    }
    const stickerCheck = C.stickerIdsFromConfig ? C.stickerIdsFromConfig(candidate) : { active: false, valid: true, ids: [], error: '', count: 0 };
    if (stickerCheck.active && !stickerCheck.valid) {
      setNotice(stickerCheck.error, 'bad');
      return;
    }
    const first = board.items[0].text;
    const text = C.renderMessage(first, {
      index: 0,
      total: board.count,
      cycle: 0,
      channel: info.name ? '#' + info.name : 'channel ' + info.id,
      channelId: info.id,
      variables: candidate.variables,
    });
    if (!C.normalizeText(text)) {
      setNotice('The first line renders empty. Fix it first.', 'bad');
      return;
    }
    if (text.length > 2000) {
      setNotice('The first line is over 2000 chars after render. Shorten it first.', 'bad');
      return;
    }
    const nameInput = field('threadName');
    let name = nameInput ? nameInput.value.trim() : '';
    if (!name) name = text.replace(/\s+/g, ' ').trim().slice(0, 100);
    if (!name) name = 'New thread';
    if (name.length > 100) name = name.slice(0, 100);
    const tagId = refs.threadTag ? refs.threadTag.value : '';
    const archiveRaw = refs.threadArchive ? refs.threadArchive.value : '';
    const archive = Number(archiveRaw);
    const autoArchiveDuration = [60, 1440, 4320, 10080].includes(archive) ? archive : undefined;
    const required = (Number(info.flags) & 16) === 16;
    const tags = Array.isArray(info.availableTags) ? info.availableTags : [];
    if (required && !tagId) {
      setNotice(tags.length ? 'This forum needs a tag. Pick one.' : 'This forum needs a tag, but Discord returned no tags.', 'bad');
      return;
    }
    const button = shell.querySelector('[data-act="createThread"]');
    if (button && button.disabled) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Creating...';
    }
    try {
      const result = await API.createForumThread({
        channelId: info.id,
        token: apiState.token,
        name,
        content: text,
        embed: embedCheck.embed,
        components: buttonsCheck.buttons,
        stickerIds: stickerCheck.ids,
        card: cardCheck.card,
        appliedTags: tagId ? [tagId] : [],
        autoArchiveDuration,
        files: attachmentFiles.slice(),
        fileAlts: attachmentAlts.slice(),
        fileSpoilers: attachmentSpoilers.slice(),
        origin: apiOrigin(),
      });
      if (!result.ok) {
        setNotice(result.error, 'bad');
        logEntry('err', 'Thread create failed: ' + result.error);
        return;
      }
      const thread = result;
      apiState.channelId = thread.id;
      field('apiChannel').value = thread.id;
      saveApi();
      apiChannel = thread;
      targetInfo[thread.id] = thread;
      rememberChannel({ id: thread.id, name: thread.name });
      if (nameInput) nameInput.value = '';
      if (refs.threadTag) refs.threadTag.value = '';
      if (refs.threadArchive) refs.threadArchive.value = '';
      const rest = board.items.slice(1).map((item) => item.text);
      pushQueueUndo('create thread');
      writeQueueText(C.formatQueueFile(rest, 'txt').replace(/\n$/, ''));
      paintApi();
      paint();
      const label = thread.name ? '#' + thread.name : thread.id;
      setNotice('Thread created: ' + label + '. First line sent as starter.');
      logEntry('ok', 'Thread created in #' + (info.name || info.id) + ': ' + label + ' (' + thread.id + ').');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'create thread';
      }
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
    if (state === 'running' || state === 'waiting' || state === 'window' || state === 'paused' || state === 'scheduled') {
      stop('Saved token cleared. Run stopped.');
    }
    try {
      localStorage.removeItem(STORE_API);
    } catch (_) {
      /* Storage is optional. */
    }
    if (TOKEN) TOKEN.clear(window);
    clearWebhook();
    detectedToken = null;
    webhookInfo = null;
    webhookTagList = [];
    pinList = [];
    pinsLoaded = false;
    apiState = {
      mode: apiState.mode === 'webhook' ? 'webhook' : 'token',
      channelId: '',
      token: '',
      extraChannels: '',
      webhookUrl: '',
      webhookUsername: '',
      webhookAvatar: '',
      webhookThreadName: '',
      webhookTags: '',
    };
    apiChannel = null;
    apiUser = null;
    targetInfo = {};
    field('apiChannel').value = '';
    if (field('apiExtra')) field('apiExtra').value = '';
    field('apiToken').value = '';
    field('apiToken').type = 'password';
    if (field('apiWebhook')) {
      field('apiWebhook').value = '';
      field('apiWebhook').type = 'password';
    }
    if (field('webhookName')) field('webhookName').value = '';
    if (field('webhookAvatar')) field('webhookAvatar').value = '';
    if (field('webhookThreadName')) field('webhookThreadName').value = '';
    if (field('webhookTags')) field('webhookTags').value = '';
    if (field('forwardMessage')) field('forwardMessage').value = '';
    if (field('forwardChannel')) field('forwardChannel').value = '';
    if (field('editMessageId')) field('editMessageId').value = '';
    if (field('editText')) field('editText').value = '';
    if (field('editThreadId')) field('editThreadId').value = '';
    editAttachments = [];
    editLoadedId = '';
    paintEditFiles();
    if (field('pinMessageId')) field('pinMessageId').value = '';
    if (field('threadFromMessage')) field('threadFromMessage').value = '';
    if (field('threadFromName')) field('threadFromName').value = '';
    if (field('threadFromArchive')) field('threadFromArchive').value = '';
    stickerList = [];
    emojiList = [];
    recentMessages = [];
    recentLoaded = false;
    recentDeleteArmed = '';
    if (recentDeleteTimer) {
      clearTimeout(recentDeleteTimer);
      recentDeleteTimer = null;
    }
    recentPicked = [];
    resetRecentBulkArm();
    reactionUsers = [];
    reactionsLoaded = false;
    reactionUsersEmoji = '';
    clearReactionUsers();
    resetReactionArm();
    if (field('reactMessageId')) field('reactMessageId').value = '';
    if (field('reactEmoji')) field('reactEmoji').value = '';
    for (const quick of shell.querySelectorAll('[data-act="quickEmoji"]')) quick.setAttribute('aria-pressed', 'false');
    searchResults = [];
    searchOffset = 0;
    searchTotal = 0;
    searchThreads = {};
    searchLast = null;
    searchLoaded = false;
    if (field('searchText')) field('searchText').value = '';
    if (field('searchAuthor')) field('searchAuthor').value = '';
    if (field('searchHas')) field('searchHas').value = '';
    if (field('searchSort')) field('searchSort').value = 'newest';
    if (field('searchWhole')) field('searchWhole').checked = false;
    if (field('searchPinned')) field('searchPinned').value = '';
    if (field('searchMention')) field('searchMention').value = '';
    if (field('searchMentionRole')) field('searchMentionRole').value = '';
    inviteList = [];
    invitesLoaded = false;
    inviteResult = null;
    disarmInviteDelete();
    if (field('inviteMaxAge')) field('inviteMaxAge').value = '86400';
    if (field('inviteMaxUses')) field('inviteMaxUses').value = '0';
    if (field('inviteTemporary')) field('inviteTemporary').checked = false;
    if (field('inviteUnique')) field('inviteUnique').checked = false;
    threadList = [];
    archivedThreads = [];
    archivedLoaded = false;
    privateArchivedThreads = [];
    privateArchivedLoaded = false;
    roleList = [];
    rolesLoaded = false;
    roleCounts = null;
    channelEditLoaded = null;
    permsResult = null;
    modArmed = '';
    if (modTimer) {
      clearTimeout(modTimer);
      modTimer = null;
    }
    banList = [];
    banLookup = null;
    banArmed = '';
    if (banTimer) {
      clearTimeout(banTimer);
      banTimer = null;
    }
    roleDeleteArmed = '';
    if (roleDeleteTimer) {
      clearTimeout(roleDeleteTimer);
      roleDeleteTimer = null;
    }
    roleNewIconData = null;
    roleEditIconData = null;
    roleEditIconClear = false;
    inviteCheck = null;
    auditEntries = [];
    auditLoaded = false;
    bulkBanArmed = '';
    if (bulkBanTimer) {
      clearTimeout(bulkBanTimer);
      bulkBanTimer = null;
    }
    pruneArmed = '';
    if (pruneTimer) {
      clearTimeout(pruneTimer);
      pruneTimer = null;
    }
    pruneCount = null;
    eventList = [];
    eventsLoaded = false;
    eventArmed = '';
    if (eventTimer) {
      clearTimeout(eventTimer);
      eventTimer = null;
    }
    eventUsers = [];
    eventUsersEventId = '';
    eventEditLoaded = null;
    eventImageData = null;
    eventImageClear = false;
    autoModRules = [];
    autoModLoaded = false;
    autoModArmed = '';
    if (autoModTimer) {
      clearTimeout(autoModTimer);
      autoModTimer = null;
    }
    autoModEditLoaded = null;
    channelResult = null;
    channelDeleteArmed = '';
    if (channelDeleteTimer) {
      clearTimeout(channelDeleteTimer);
      channelDeleteTimer = null;
    }
    soundList = [];
    soundsLoaded = false;
    defaultSoundList = [];
    defaultSoundsLoaded = false;
    soundDeleteArmed = '';
    if (soundDeleteTimer) {
      clearTimeout(soundDeleteTimer);
      soundDeleteTimer = null;
    }
    soundFileData = null;
    welcomeScreen = null;
    welcomeLoaded = false;
    welcomeEnabledTouched = false;
    serverInfo = null;
    serverLoaded = false;
    previewInfo = null;
    vanityInfo = null;
    widgetSettings = null;
    widgetInfo = null;
    onboardingInfo = null;
    onboardingLoaded = false;
    integrationList = [];
    integrationsLoaded = false;
    disarmIntegration();
    stageInfo = null;
    disarmStage();
    regionList = [];
    regionsLoaded = false;
    roleEditLoaded = null;
    memberEditLoaded = null;
    overwriteList = [];
    overwritesLoaded = false;
    overwritesChannel = '';
    disarmOverwrite();
    emojiManagerList = [];
    emojiManagerLoaded = false;
    emojiManagerGuild = '';
    emojiFileData = null;
    emojiEditLoaded = null;
    disarmEmoji();
    stickerManagerList = [];
    stickerManagerLoaded = false;
    stickerManagerGuild = '';
    stickerFileData = null;
    stickerEditLoaded = null;
    disarmSticker();
    stickerPackList = [];
    stickerPackLoaded = false;
    templateList = [];
    templatesLoaded = false;
    templatesGuild = '';
    templateEditLoaded = null;
    disarmTemplate();
    myGuildList = [];
    myGuildsLoaded = false;
    disarmMyGuild();
    dmChannel = null;
    dmList = [];
    dmsLoaded = false;
    userLookup = null;
    myMemberInfo = null;
    myMemberLoaded = false;
    myMemberAvatarData = null;
    myMemberBannerData = null;
    profileInfo = null;
    profileLoaded = false;
    profileAvatarData = null;
    profileBannerData = null;
    disarmProfile();
    pollVoters = [];
    pollVotersLoaded = false;
    pollResult = null;
    disarmPoll();
    soundEditLoaded = null;
    voiceStateInfo = null;
    voiceStateLoaded = false;
    guildInviteList = [];
    guildInvitesLoaded = false;
    disarmGuildInvite();
    inviteTargetList = [];
    inviteTargetsLoaded = false;
    inviteTargetJob = null;
    guildWebhookList = [];
    guildWebhooksLoaded = false;
    threadEditLoaded = null;
    threadMembers = [];
    threadMembersLoaded = false;
    disarmThreadMember();
    memberResults = [];
    membersLoaded = false;
    if (field('threadEditName')) field('threadEditName').value = '';
    if (field('threadEditLocked')) field('threadEditLocked').checked = false;
    if (field('threadEditArchive')) field('threadEditArchive').value = '';
    if (field('threadEditSlow')) field('threadEditSlow').value = '0';
    if (field('threadMemberUser')) field('threadMemberUser').value = '';
    if (field('memberQuery')) field('memberQuery').value = '';
    if (field('memberLookupId')) field('memberLookupId').value = '';
    if (field('memberListLimit')) field('memberListLimit').value = '25';
    if (field('memberListAfter')) field('memberListAfter').value = '';
    if (field('channelEditName')) field('channelEditName').value = '';
    if (field('channelEditTopic')) field('channelEditTopic').value = '';
    if (field('channelEditSlow')) field('channelEditSlow').value = '0';
    if (field('channelEditNsfw')) field('channelEditNsfw').checked = false;
    if (field('permsTarget')) field('permsTarget').value = 'member';
    if (field('permsScope')) field('permsScope').value = 'channel';
    if (field('permsId')) field('permsId').value = '';
    if (field('permsImplicit')) field('permsImplicit').checked = false;
    if (field('roleNewName')) field('roleNewName').value = '';
    if (field('roleNewColor')) field('roleNewColor').value = '';
    if (field('roleNewEmoji')) field('roleNewEmoji').value = '';
    if (field('roleNewIcon')) field('roleNewIcon').value = '';
    if (field('roleNewHoist')) field('roleNewHoist').checked = false;
    if (field('roleNewMentionable')) field('roleNewMentionable').checked = false;
    if (field('roleMemberUser')) field('roleMemberUser').value = '';
    if (field('roleMemberRole')) field('roleMemberRole').value = '';
    if (field('modUserId')) field('modUserId').value = '';
    if (field('modAction')) field('modAction').value = 'timeout';
    if (field('modMinutes')) field('modMinutes').value = '60';
    if (field('modDeleteSeconds')) field('modDeleteSeconds').value = '0';
    if (field('modReason')) field('modReason').value = '';
    if (field('inviteRoleIds')) field('inviteRoleIds').value = '';
    if (field('inviteTargetUsers')) field('inviteTargetUsers').value = '';
    if (field('inviteCheckCode')) field('inviteCheckCode').value = '';
    if (field('auditAction')) field('auditAction').value = '';
    if (field('auditUserId')) field('auditUserId').value = '';
    if (field('bulkBanIds')) field('bulkBanIds').value = '';
    if (field('bulkBanSeconds')) field('bulkBanSeconds').value = '0';
    if (field('pruneDays')) field('pruneDays').value = '7';
    if (field('pruneRoles')) field('pruneRoles').value = '';
    if (field('eventName')) field('eventName').value = '';
    if (field('eventDesc')) field('eventDesc').value = '';
    if (field('eventStart')) field('eventStart').value = '';
    if (field('eventEnd')) field('eventEnd').value = '';
    if (field('eventType')) field('eventType').value = 'voice';
    if (field('eventChannel')) field('eventChannel').value = '';
    if (field('eventLocation')) field('eventLocation').value = '';
    fillEventRecurrence('event', null);
    if (field('eventEditId')) field('eventEditId').value = '';
    if (field('eventEditName')) field('eventEditName').value = '';
    if (field('eventEditDesc')) field('eventEditDesc').value = '';
    if (field('eventEditStart')) field('eventEditStart').value = '';
    if (field('eventEditEnd')) field('eventEditEnd').value = '';
    if (field('eventEditType')) field('eventEditType').value = 'voice';
    if (field('eventEditChannel')) field('eventEditChannel').value = '';
    if (field('eventEditLocation')) field('eventEditLocation').value = '';
    if (field('eventEditImage')) field('eventEditImage').value = '';
    if (field('eventEditReason')) field('eventEditReason').value = '';
    fillEventRecurrence('eventEdit', null);
    if (field('autoModName')) field('autoModName').value = '';
    if (field('autoModTrigger')) field('autoModTrigger').value = 'keyword';
    if (field('autoModAction')) field('autoModAction').value = 'block';
    if (field('autoModKeywords')) field('autoModKeywords').value = '';
    if (field('autoModRegex')) field('autoModRegex').value = '';
    if (field('autoModAllow')) field('autoModAllow').value = '';
    if (field('autoModMention')) field('autoModMention').value = '5';
    if (field('autoModPreset')) field('autoModPreset').value = 'profanity';
    if (field('autoModAlertChannel')) field('autoModAlertChannel').value = '';
    if (field('autoModMinutes')) field('autoModMinutes').value = '60';
    if (field('autoModMessage')) field('autoModMessage').value = '';
    if (field('autoModExemptRoles')) field('autoModExemptRoles').value = '';
    if (field('autoModExemptChannels')) field('autoModExemptChannels').value = '';
    if (field('autoModEnabled')) field('autoModEnabled').checked = true;
    if (field('autoModEditId')) field('autoModEditId').value = '';
    if (field('autoModEditName')) field('autoModEditName').value = '';
    if (field('autoModEditAction')) field('autoModEditAction').value = 'block';
    if (field('autoModEditPreset')) field('autoModEditPreset').value = 'profanity';
    if (field('autoModEditKeywords')) field('autoModEditKeywords').value = '';
    if (field('autoModEditRegex')) field('autoModEditRegex').value = '';
    if (field('autoModEditAllow')) field('autoModEditAllow').value = '';
    if (field('autoModEditMention')) field('autoModEditMention').value = '5';
    if (field('autoModEditAlertChannel')) field('autoModEditAlertChannel').value = '';
    if (field('autoModEditMinutes')) field('autoModEditMinutes').value = '60';
    if (field('autoModEditMessage')) field('autoModEditMessage').value = '';
    if (field('autoModEditExemptRoles')) field('autoModEditExemptRoles').value = '';
    if (field('autoModEditExemptChannels')) field('autoModEditExemptChannels').value = '';
    if (field('autoModEditEnabled')) field('autoModEditEnabled').checked = true;
    if (field('autoModEditReason')) field('autoModEditReason').value = '';
    if (field('channelNewName')) field('channelNewName').value = '';
    if (field('channelNewType')) field('channelNewType').value = 'text';
    if (field('channelNewTopic')) field('channelNewTopic').value = '';
    if (field('channelNewParent')) field('channelNewParent').value = '';
    if (field('channelNewSlow')) field('channelNewSlow').value = '0';
    if (field('channelNewNsfw')) field('channelNewNsfw').checked = false;
    if (field('channelNewUserLimit')) field('channelNewUserLimit').value = '0';
    if (field('channelDeleteId')) field('channelDeleteId').value = '';
    if (field('channelDeleteReason')) field('channelDeleteReason').value = '';
    if (field('soundName')) field('soundName').value = '';
    if (field('soundFile')) field('soundFile').value = '';
    if (field('soundVolume')) field('soundVolume').value = '100';
    if (field('soundEmoji')) field('soundEmoji').value = '';
    if (field('welcomeDesc')) field('welcomeDesc').value = '';
    if (field('welcomeChannels')) field('welcomeChannels').value = '';
    if (field('welcomeEnabled')) field('welcomeEnabled').checked = false;
    if (field('serverName')) field('serverName').value = '';
    if (field('serverDesc')) field('serverDesc').value = '';
    if (field('serverVerification')) field('serverVerification').value = '0';
    if (field('serverNotifications')) field('serverNotifications').value = '0';
    if (field('serverFilter')) field('serverFilter').value = '0';
    if (field('serverAfkTimeout')) field('serverAfkTimeout').value = '300';
    if (field('serverAfkChannel')) field('serverAfkChannel').value = '';
    if (field('serverSystemChannel')) field('serverSystemChannel').value = '';
    if (field('serverRulesChannel')) field('serverRulesChannel').value = '';
    if (field('serverUpdatesChannel')) field('serverUpdatesChannel').value = '';
    if (field('serverSafetyChannel')) field('serverSafetyChannel').value = '';
    if (field('serverReason')) field('serverReason').value = '';
    if (field('serverBoostBar')) field('serverBoostBar').checked = false;
    if (field('incidentInvites')) field('incidentInvites').value = '0';
    if (field('incidentDms')) field('incidentDms').value = '0';
    if (field('widgetEnabled')) field('widgetEnabled').checked = false;
    if (field('widgetChannel')) field('widgetChannel').value = '';
    if (field('widgetStyle')) field('widgetStyle').value = 'shield';
    if (field('widgetImage')) {
      field('widgetImage').hidden = true;
      field('widgetImage').removeAttribute('src');
    }
    if (field('onboardingEnabled')) field('onboardingEnabled').checked = false;
    if (field('onboardingMode')) field('onboardingMode').value = '0';
    if (field('onboardingChannels')) field('onboardingChannels').value = '';
    if (field('integrationReason')) field('integrationReason').value = '';
    if (field('stageChannel')) field('stageChannel').value = '';
    if (field('stageTopic')) field('stageTopic').value = '';
    if (field('stagePrivacy')) field('stagePrivacy').value = 'guild';
    if (field('stageEvent')) field('stageEvent').value = '';
    if (field('stageReason')) field('stageReason').value = '';
    if (field('stageNotify')) field('stageNotify').checked = false;
    if (field('voiceChannel')) field('voiceChannel').value = '';
    if (field('voiceStatus')) field('voiceStatus').value = '';
    if (field('roleEditId')) field('roleEditId').value = '';
    if (field('roleEditName')) field('roleEditName').value = '';
    if (field('roleEditColor')) field('roleEditColor').value = '';
    if (field('roleEditPerms')) field('roleEditPerms').value = '';
    if (field('roleEditHoist')) field('roleEditHoist').checked = false;
    if (field('roleEditMentionable')) field('roleEditMentionable').checked = false;
    if (field('roleEditEmoji')) field('roleEditEmoji').value = '';
    if (field('roleEditIcon')) field('roleEditIcon').value = '';
    if (field('memberEditUser')) field('memberEditUser').value = '';
    if (field('memberEditNick')) field('memberEditNick').value = '';
    if (field('memberEditChannel')) field('memberEditChannel').value = '';
    if (field('memberEditReason')) field('memberEditReason').value = '';
    if (field('memberEditMute')) field('memberEditMute').checked = false;
    if (field('memberEditDeaf')) field('memberEditDeaf').checked = false;
    if (field('overwriteChannel')) field('overwriteChannel').value = '';
    if (field('overwriteTarget')) field('overwriteTarget').value = '';
    if (field('overwriteType')) field('overwriteType').value = 'role';
    if (field('overwriteReason')) field('overwriteReason').value = '';
    if (field('overwriteAllow')) field('overwriteAllow').value = '';
    if (field('overwriteDeny')) field('overwriteDeny').value = '';
    if (field('channelMovePosition')) field('channelMovePosition').value = '';
    if (field('channelMoveParent')) field('channelMoveParent').value = '';
    if (field('channelMoveLock')) field('channelMoveLock').checked = false;
    if (field('channelFollowTarget')) field('channelFollowTarget').value = '';
    if (field('emName')) field('emName').value = '';
    if (field('emFile')) field('emFile').value = '';
    if (field('emRoles')) field('emRoles').value = '';
    if (field('emReason')) field('emReason').value = '';
    if (field('emId')) field('emId').value = '';
    if (field('emEditName')) field('emEditName').value = '';
    if (field('emEditRoles')) field('emEditRoles').value = '';
    if (field('stkName')) field('stkName').value = '';
    if (field('stkTags')) field('stkTags').value = '';
    if (field('stkDesc')) field('stkDesc').value = '';
    if (field('stkFile')) field('stkFile').value = '';
    if (field('stkReason')) field('stkReason').value = '';
    if (field('stkId')) field('stkId').value = '';
    if (field('stkEditName')) field('stkEditName').value = '';
    if (field('stkEditTags')) field('stkEditTags').value = '';
    if (field('stkEditDesc')) field('stkEditDesc').value = '';
    if (field('stkPackId')) field('stkPackId').value = '';
    if (field('tplName')) field('tplName').value = '';
    if (field('tplDesc')) field('tplDesc').value = '';
    if (field('tplCode')) field('tplCode').value = '';
    if (field('tplEditName')) field('tplEditName').value = '';
    if (field('tplEditDesc')) field('tplEditDesc').value = '';
    if (field('dmUserId')) field('dmUserId').value = '';
    if (field('groupDmChannel')) field('groupDmChannel').value = '';
    if (field('groupDmUser')) field('groupDmUser').value = '';
    if (field('groupDmToken')) field('groupDmToken').value = '';
    if (field('groupDmNick')) field('groupDmNick').value = '';
    if (refs.groupDmNote) refs.groupDmNote.textContent = 'Add or remove a user in a group DM. Empty channel ID uses the target channel.';
    if (field('typingChannel')) field('typingChannel').value = '';
    if (field('userLookupId')) field('userLookupId').value = '';
    if (field('myMemberNick')) field('myMemberNick').value = '';
    if (field('myMemberBio')) field('myMemberBio').value = '';
    if (field('myMemberAvatar')) field('myMemberAvatar').value = '';
    if (field('myMemberBanner')) field('myMemberBanner').value = '';
    if (field('myMemberReason')) field('myMemberReason').value = '';
    if (field('profileUsername')) field('profileUsername').value = '';
    if (field('profileAvatar')) field('profileAvatar').value = '';
    if (field('profileBanner')) field('profileBanner').value = '';
    if (field('foldFilter')) field('foldFilter').value = '';
    if (field('channelEditBitrate')) field('channelEditBitrate').value = '';
    if (field('channelEditUserLimit')) field('channelEditUserLimit').value = '';
    if (field('channelEditRegion')) field('channelEditRegion').value = '';
    if (field('channelEditArchive')) field('channelEditArchive').value = '';
    if (field('channelEditThreadSlow')) field('channelEditThreadSlow').value = '';
    if (field('channelEditSort')) field('channelEditSort').value = '';
    if (field('channelEditLayout')) field('channelEditLayout').value = '';
    if (field('channelEditReaction')) field('channelEditReaction').value = '';
    if (field('channelEditTags')) field('channelEditTags').value = '';
    if (field('channelEditReason')) field('channelEditReason').value = '';
    if (field('pollMessageId')) field('pollMessageId').value = '';
    if (field('pollAnswerId')) field('pollAnswerId').value = '1';
    if (field('pollVoterLimit')) field('pollVoterLimit').value = '25';
    if (field('pollVoterAfter')) field('pollVoterAfter').value = '';
    if (field('soundSendChannel')) field('soundSendChannel').value = '';
    if (field('soundSendId')) field('soundSendId').value = '';
    if (field('soundSendGuild')) field('soundSendGuild').value = '';
    if (field('soundEditId')) field('soundEditId').value = '';
    if (field('soundEditName')) field('soundEditName').value = '';
    if (field('soundEditVolume')) field('soundEditVolume').value = '';
    if (field('soundEditEmoji')) field('soundEditEmoji').value = '';
    if (field('soundEditReason')) field('soundEditReason').value = '';
    if (field('voiceStateUser')) field('voiceStateUser').value = '';
    if (field('voiceStateChannel')) field('voiceStateChannel').value = '';
    if (field('inviteTargetCode')) field('inviteTargetCode').value = '';
    if (field('inviteTargetUser')) field('inviteTargetUser').value = '';
    if (field('inviteTargetBulk')) field('inviteTargetBulk').value = '';
    if (field('searchEveryone')) field('searchEveryone').value = '';
    if (field('searchNsfw')) field('searchNsfw').checked = false;
    if (field('searchHost')) field('searchHost').value = '';
    if (field('searchFile')) field('searchFile').value = '';
    webhookList = [];
    webhooksLoaded = false;
    disarmWebhookDelete();
    webhookEditLoaded = null;
    webhookAvatarData = null;
    webhookAvatarClear = false;
    if (field('webhookNewName')) field('webhookNewName').value = '';
    if (field('webhookEditId')) field('webhookEditId').value = '';
    if (field('webhookEditName')) field('webhookEditName').value = '';
    if (field('webhookEditAvatar')) field('webhookEditAvatar').value = '';
    if (field('webhookEditChannel')) field('webhookEditChannel').value = '';
    if (field('webhookEditReason')) field('webhookEditReason').value = '';
    paintForwardHint();
    paintEditHint();
    paintReactionHint();
    paintSearchHint();
    paintPinHint();
    paintPins();
    paintStickers();
    paintEmojis();
    paintRecent();
    paintSearch();
    paintThreadToolHint();
    paintThreads();
    paintArchivedThreads();
    paintPrivateArchivedThreads();
    paintRoles();
    paintRoleIconNotes();
    paintChannelEditHint();
    paintPermissionsHint();
    paintPermissions();
    paintModHint();
    paintBans();
    paintBanLookup();
    paintAuditHint();
    paintAudit();
    paintEventsHint();
    paintEvents();
    paintEventImageNote();
    paintEventUsers();
    paintAutoModHint();
    paintAutoMod();
    paintChannelsHint();
    paintChannelResult();
    paintSoundboardHint();
    paintSoundFileNote();
    paintSounds();
    paintDefaultSounds();
    paintWelcomeHint();
    paintServerHint();
    paintServer();
    paintServerPreview();
    paintVanity();
    paintWidgetHint();
    paintWidget();
    paintOnboardingHint();
    paintOnboarding();
    paintIntegrations();
    paintStageHint();
    paintStage();
    paintRegions();
    paintOverwrites();
    paintEmojiManager();
    paintEmojiFileNote();
    paintStickerManager();
    paintStickerFileNote();
    paintStickerPacks();
    paintGuildTemplates();
    paintMyGuilds();
    paintDm();
    paintDms();
    paintUserLookup();
    paintMyMemberNote();
    paintProfile();
    paintPollVoters();
    paintPollResult();
    paintVoiceState();
    paintGuildInvites();
    paintInviteTargets();
    paintGuildWebhooks();
    paintProfileHint();
    paintProfileNote();
    paintFoldFilter();
    paintThreadEditHint();
    paintThreadMembersHint();
    paintThreadMembers();
    paintMembersHint();
    paintMembers();
    paintInviteResult();
    paintInvites();
    paintInviteCheck();
    paintWebhooksHint();
    paintWebhooks();
    paintWebhookEditNote();
    if (refs.pinNote) refs.pinNote.textContent = 'Load the pins with a saved token.';
    if (refs.stickerNote) refs.stickerNote.textContent = 'Load the server stickers with a saved token.';
    if (refs.emojiNote) refs.emojiNote.textContent = 'Load the server emojis with a saved token.';
    if (refs.recentNote) refs.recentNote.textContent = 'Load the last messages with a saved token.';
    if (refs.inviteNote) refs.inviteNote.textContent = 'Load the channel invites with a saved token.';
    if (refs.threadListNote) refs.threadListNote.textContent = 'Load the active threads with a saved token.';
    if (refs.searchNote) refs.searchNote.textContent = 'Search the target channel with a saved token.';
    if (refs.archivedNote) refs.archivedNote.textContent = 'Load the archived threads with a saved token.';
    if (refs.privateArchivedNote) refs.privateArchivedNote.textContent = 'Load your private archived threads with a saved token.';
    if (refs.rolesNote) refs.rolesNote.textContent = 'Load the server roles with a saved token.';
    if (refs.channelEditNote) refs.channelEditNote.textContent = 'Load the target channel to edit it.';
    if (refs.permsNote) refs.permsNote.textContent = 'Check a member or role with a saved token.';
    if (refs.modNote) refs.modNote.textContent = 'Pick an action and a user ID.';
    if (refs.auditNote) refs.auditNote.textContent = 'Load the server audit log with a saved token.';
    if (refs.eventsNote) refs.eventsNote.textContent = 'Load the server events with a saved token.';
    if (refs.eventUserNote) refs.eventUserNote.textContent = 'Press users on an event to see who is interested.';
    if (refs.autoModNote) refs.autoModNote.textContent = 'Load the server auto mod rules with a saved token.';
    if (refs.channelsNote) refs.channelsNote.textContent = 'Create a channel or delete one with a saved token.';
    if (refs.soundboardNote) refs.soundboardNote.textContent = 'Load the server soundboard sounds with a saved token.';
    if (refs.welcomeNote) refs.welcomeNote.textContent = 'Load the server welcome screen with a saved token.';
    if (refs.inviteCheckNote) refs.inviteCheckNote.textContent = 'Paste an invite code or link.';
    if (refs.threadEditNote) refs.threadEditNote.textContent = 'Load the target thread to edit it.';
    if (refs.threadMembersNote) refs.threadMembersNote.textContent = 'Load the thread members with a saved token.';
    if (refs.membersNote) refs.membersNote.textContent = 'Search the server members with a saved token.';
    if (refs.webhooksNote) refs.webhooksNote.textContent = 'Load the channel webhooks with a saved token.';
    if (refs.eventEditNote) refs.eventEditNote.textContent = 'Press edit on an event or load one by ID. Empty fields stay the same.';
    if (refs.autoModEditNote) refs.autoModEditNote.textContent = 'Load a rule first, then save. The trigger type stays the same.';
    if (refs.webhookEditNote) refs.webhookEditNote.textContent = 'Press edit on a webhook or load one by ID. Empty fields stay the same.';
    if (refs.dmAllNote) refs.dmAllNote.textContent = 'List your DM and group DM channels with a saved token.';
    if (refs.editLoadNote) refs.editLoadNote.textContent = 'Load a message to fill the text.';
    if (refs.pollsNote) refs.pollsNote.textContent = 'Load the voters of one poll answer, or end the poll.';
    if (refs.soundSendNote) refs.soundSendNote.textContent = 'Send a sound to a voice channel where you are connected.';
    if (refs.soundEditNote) refs.soundEditNote.textContent = 'Load a sound first, then save. Empty fields stay the same.';
    if (refs.voiceStateNote) refs.voiceStateNote.textContent = 'Load a voice state, then change it. Empty user ID means you.';
    if (refs.guildInviteNote) refs.guildInviteNote.textContent = 'List every invite in the server with a saved token.';
    if (refs.inviteTargetNote) refs.inviteTargetNote.textContent = 'Load the target users of an invite. Add or remove one user, or many at once.';
    if (refs.guildWebhookNote) refs.guildWebhookNote.textContent = 'List every webhook in the server with a saved token.';
    paintWebhookTags();
    if (refs.channelPickRow) refs.channelPickRow.hidden = true;
    if (refs.guildChannelPick) refs.guildChannelPick.innerHTML = '';
    if (refs.channelPickFilter) refs.channelPickFilter.value = '';
    if (refs.channelPickHint) { refs.channelPickHint.hidden = true; refs.channelPickHint.textContent = ''; }
    guildChannelList = [];
    if (refs.threadName) refs.threadName.value = '';
    if (refs.threadTag) refs.threadTag.innerHTML = '';
    if (refs.threadArchive) refs.threadArchive.value = '';
    if (refs.threadBox) refs.threadBox.hidden = true;
    const button = shell.querySelector('[data-act="showToken"]');
    if (button) {
      button.textContent = 'Show';
      button.setAttribute('aria-pressed', 'false');
    }
    const webhookButton = shell.querySelector('[data-act="showWebhook"]');
    if (webhookButton) {
      webhookButton.textContent = 'Show';
      webhookButton.setAttribute('aria-pressed', 'false');
    }
    paintApiMode();
    paintTokenAndApi();
    setNotice('Saved token, channel and webhook cleared.');
    logEntry('info', 'Saved token, channel and webhook cleared.');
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
    return DS_UI_SHELL.render(VERSION);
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
    const rows = C.filterLog(log, logFilter);
    if (refs.logShown) refs.logShown.textContent = rows.length + ' of ' + log.length;
    if (refs.logBadge) {
      const issues = log.filter((item) => item.kind === 'err' || item.kind === 'warn').length;
      refs.logBadge.hidden = !issues;
      refs.logBadge.textContent = issues > 99 ? '99+' : String(issues);
      refs.logBadge.title = issues + (issues === 1 ? ' failed entry in the log' : ' failed entries in the log');
    }
    for (const button of shell.querySelectorAll('[data-log]')) {
      button.setAttribute('aria-pressed', String(button.dataset.log === logFilter));
    }
    node.textContent = '';
    if (!log.length) {
      const empty = document.createElement('li');
      empty.className = 'empty';
      empty.textContent = 'Nothing yet. The first run writes here.';
      node.appendChild(empty);
      return;
    }
    if (!rows.length) {
      const empty = document.createElement('li');
      empty.className = 'empty';
      empty.textContent = 'No entries for this filter.';
      node.appendChild(empty);
      return;
    }
    const frag = document.createDocumentFragment();
    for (const item of rows) {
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

  function setLogFilter(name) {
    if (!C.LOG_FILTERS.includes(name)) return;
    logFilter = name;
    try {
      localStorage.setItem(STORE_LOG_FILTER, name);
    } catch (_) {
      /* The filter still works without storage. */
    }
    paintLog();
  }

  // One state per composer line, keyed by the line id (item.line) so shuffle,
  // random and repeat cycles paint the badge on the right row, and two equal
  // lines still show different badges. The key falls back to the text for
  // callers that do not pass a line.
  function setLineState(text, value, slot) {
    const key = Number.isFinite(slot) ? slot : text;
    if (value) lineStates.set(key, value);
    else lineStates.delete(key);
    paintBoard();
  }

  function clearLineState(value) {
    for (const [text, state] of Array.from(lineStates.entries())) {
      if (state === value) lineStates.delete(text);
    }
  }

  // Paints the theme without saving it: the first boot may follow the system
  // preference, and that is not a user choice.
  function nextTheme(name) {
    const list = C.THEMES;
    const index = list.indexOf(name);
    return list[(index + 1) % list.length];
  }

  function applyTheme(name) {
    if (!C.THEMES.includes(name)) return;
    config.theme = name;
    shell.dataset.theme = name;
    for (const button of shell.querySelectorAll('.swatch')) {
      button.setAttribute('aria-pressed', String(button.dataset.theme === name));
    }
    const toggle = shell.querySelector('#themeToggle');
    if (toggle) {
      const labels = { night: 'rgb theme', rgb: 'light theme', paper: 'dark theme' };
      const titles = {
        night: 'Switch to the rgb theme',
        rgb: 'Switch to the light theme',
        paper: 'Switch to the dark theme',
      };
      const light = name === 'paper';
      toggle.textContent = labels[name];
      toggle.setAttribute('aria-pressed', String(light));
      toggle.title = titles[name];
    }
  }

  function theme(name) {
    if (!C.THEMES.includes(name)) return;
    applyTheme(name);
    config.themePicked = true;
    saveConfig();
  }

  function cycleTheme() {
    theme(nextTheme(config.theme));
  }

  // Simple is the default: the run monitor, the preview and the tabs. Advanced
  // adds the cadence, pace, runway and readiness strips. The choice is saved.
  function applyUiMode(mode) {
    const value = mode === 'advanced' ? 'advanced' : 'simple';
    config.uiMode = value;
    shell.dataset.uiMode = value;
    if (refs.planMore) refs.planMore.open = value === 'advanced';
    const toggle = shell.querySelector('#uiModeToggle');
    if (toggle) {
      toggle.textContent = value;
      toggle.setAttribute('aria-pressed', String(value === 'advanced'));
      toggle.title = value === 'advanced' ? 'Switch to Simple mode' : 'Switch to Advanced mode';
    }
  }

  function toggleUiMode() {
    applyUiMode(config.uiMode === 'advanced' ? 'simple' : 'advanced');
    saveConfig();
  }

  // Dark is the default on every machine, light OS or not. The light theme is
  // one click away and a picked theme is kept.
  function themeBeforeChoice() {
    return config.theme;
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
      variables: field('variables') ? field('variables').value : config.variables,
      repeat: field('repeat').value,
      maxSends: field('maxSends').value,
      legitDelay: field('legitDelay').value,
      jitter: field('jitter').value,
      typeMin: field('typeMin').value,
      typeMax: field('typeMax').value,
      breakEvery: field('breakEvery').value,
      breakFor: field('breakFor').value,
      startDelay: field('startDelay').value,
      startAt: field('startAt').value,
      windowFrom: field('windowFrom').value,
      windowTo: field('windowTo').value,
      failLimit: field('failLimit').value,
      autoPauseEvery: field('autoPauseEvery').value,
      stopAfter: field('stopAfter').value,
      deleteAfter: field('deleteAfter') ? field('deleteAfter').value : config.deleteAfter,
      pollDuration: field('pollDuration') ? field('pollDuration').value : config.pollDuration,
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
      skipRepeats: field('skipRepeats').checked,
      noPings: field('noPings').checked,
      silent: field('silent').checked,
      noEmbeds: field('noEmbeds').checked,
      replyTo: field('replyTo') ? field('replyTo').value : config.replyTo,
      tts: field('tts') ? field('tts').checked : config.tts === true,
      reactWith: field('reactWith') ? field('reactWith').value : config.reactWith,
      crosspost: field('crosspost') ? field('crosspost').checked : config.crosspost === true,
      pinMessage: field('pinMessage') ? field('pinMessage').checked : config.pinMessage === true,
      pollQuestion: field('pollQuestion') ? field('pollQuestion').value : config.pollQuestion,
      pollAnswers: field('pollAnswers') ? field('pollAnswers').value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean) : config.pollAnswers,
      pollMulti: field('pollMulti') ? field('pollMulti').checked : config.pollMulti === true,
      embedTitle: field('embedTitle') ? field('embedTitle').value : config.embedTitle,
      embedUrl: field('embedUrl') ? field('embedUrl').value : config.embedUrl,
      embedDescription: field('embedDescription') ? field('embedDescription').value : config.embedDescription,
      embedColor: field('embedColor') ? field('embedColor').value : config.embedColor,
      embedFooter: field('embedFooter') ? field('embedFooter').value : config.embedFooter,
      embedImage: field('embedImage') ? field('embedImage').value : config.embedImage,
      embedThumbnail: field('embedThumbnail') ? field('embedThumbnail').value : config.embedThumbnail,
      embedAuthor: field('embedAuthor') ? field('embedAuthor').value : config.embedAuthor,
      embedAuthorUrl: field('embedAuthorUrl') ? field('embedAuthorUrl').value : config.embedAuthorUrl,
      embedAuthorIcon: field('embedAuthorIcon') ? field('embedAuthorIcon').value : config.embedAuthorIcon,
      embedFooterIcon: field('embedFooterIcon') ? field('embedFooterIcon').value : config.embedFooterIcon,
      embedFields: readEmbedFields(),
      embedTimestamp: field('embedTimestamp') ? field('embedTimestamp').checked : config.embedTimestamp === true,
      linkButtons: readLinkButtons(),
      stickerIds: field('stickerIds') ? field('stickerIds').value : config.stickerIds,
      themeColors: field('themeColors') ? field('themeColors').value : config.themeColors,
      themeAngle: field('themeAngle') ? field('themeAngle').value : config.themeAngle,
      themeMix: field('themeMix') ? field('themeMix').value : config.themeMix,
      themeBase: field('themeBase') ? field('themeBase').value : config.themeBase,
      card: field('cardOn') ? field('cardOn').checked : config.card === true,
      cardAccent: field('cardAccent') ? field('cardAccent').value : config.cardAccent,
      cardSpoiler: field('cardSpoiler') ? field('cardSpoiler').checked : config.cardSpoiler === true,
      cardImage: field('cardImage') ? field('cardImage').value : config.cardImage,
      cardCollapsible: readCardCollapsible(),
      cardOverflow: readCardOverflow(),
      cardThumb: field('cardThumb') ? field('cardThumb').value : config.cardThumb,
      cardThumbSize: field('cardThumbSize') ? field('cardThumbSize').value : config.cardThumbSize,
      cardThumbSpoiler: field('cardThumbSpoiler') ? field('cardThumbSpoiler').checked : config.cardThumbSpoiler === true,
      sound: field('sound').checked,
    });
    next.messages = messages;
    return next;
  }

  function templateMatches(next) {
    if (!next.template) return true;
    const tpl = C.templateFind(next.templates, next.template);
    if (!tpl) return false;
    return next.messages.length === tpl.lines.length
      && next.messages.every((line, at) => line === tpl.lines[at]);
  }

  function commitForm() {
    const next = readForm();
    const area = field('messages');
    // An empty box is a real edit and stays empty after a reload. A box with
    // broken text keeps the last good queue in storage.
    if (!next.messages.length && area && area.value.trim()) {
      next.messages = config.messages;
    }
    // Edited lines leave the template behind. This runs for every edit path:
    // typing, paste, insert token, presets, drafts and queue tools.
    if (!templateMatches(next)) next.template = '';
    const hadTemplate = config.template || '';
    config = next;
    saveConfig();
    summary();
    paint();
    if ((config.template || '') !== hadTemplate) paintTemplates();
  }

  function summary() {
    const text = field('messages').value;
    field('chars').textContent = text.length + ' chars';
    const vars = C.parseVariables ? C.parseVariables(field('variables') ? field('variables').value : config.variables) : [];
    if (refs.varsCount) {
      refs.varsCount.textContent = vars.length
        ? vars.length + (vars.length === 1 ? ' var' : ' vars') + ' · ' + vars[0].name + (vars.length > 1 ? ' +' + (vars.length - 1) : '')
        : '0 vars';
    }
    if (refs.varsHint) {
      refs.varsHint.textContent = vars.length ? '{{name}} fills at send' : 'use {{name}} in any message';
    }
    const count = countQueue();
    const variants = parsed().board.variations || 0;
    const variantText = variants > 1
      ? ' · ' + (variants >= 100000 ? '100k+' : variants) + ' variations'
      : '';
    field('queueCount').textContent = (config.repeat === 0 ? 'until Stop' : count + ' in queue') + variantText;
    field('total').textContent = String(count);
    field('left').textContent = String(Math.max(0, count - sent));
    field('gap').textContent = config.paceMode === 'rage' ? 'none' : config.legitDelay + 's';
    if (refs.gapRange) refs.gapRange.textContent = C.gapRange(config).text;
    if (refs.dryRunLine) refs.dryRunLine.textContent = C.dryRun(config).text;
    if (refs.runMix) refs.runMix.textContent = C.runMix(config).text;
    if (refs.nextSend) {
      const ns = C.nextSendClock(config, nowMs());
      if (refs.nextSend.textContent !== ns.text) refs.nextSend.textContent = ns.text;
      refs.nextSend.hidden = false;
      refs.nextSend.dataset.kind = ns.kind;
    }
    if (refs.timeline) refs.timeline.textContent = C.timeline(config).text;
    if (refs.startLine) {
      const sd = C.startDelay(config, nowMs());
      if (refs.startLine.textContent !== sd.text) refs.startLine.textContent = sd.text;
      refs.startLine.hidden = !sd.text;
    }
    if (refs.templateLine) {
      const tl = C.templateLine(config).text;
      if (refs.templateLine.textContent !== tl) refs.templateLine.textContent = tl;
    }
    refs.mini.textContent = sent + '/' + count;
    paintRunway(count);
    paintPace();
    paintRate();
    paintMode();
    paintBoard();
    paintReadiness();
    paintPoll();
    paintEmbed();
    paintLinkButtonsHint();
    paintCard();
    paintPreflight();
  }

  function paintBoard() {
    if (!refs.queueBoard) return;
    const board = parsed().board;
    const query = refs.queueSearch ? refs.queueSearch.value : '';
    const visible = C.filterQueue ? C.filterQueue(board.items, query) : board.items;
    field('messages').setAttribute('aria-invalid', String(Boolean(board.error)));
    // Rebuilding the rows on every paint replaces a remove button between
    // mousedown and mouseup (the textarea blur commits the form first), and
    // the browser then never fires the click. Paint only when the board or a
    // row state really changed.
    const stateKey = query + '\u0003' + board.label + '\u0000' + board.warnings + '\u0000' + board.error + '\u0000'
      + board.items.map((item) => item.text + '\u0001' + (lineStates.get(item.index - 1) || '')).join('\u0002');
    if (refs.queueBoard.dataset.boardKey === stateKey) return;
    refs.queueBoard.dataset.boardKey = stateKey;
    refs.queueMeta.textContent = board.label
      + (board.warnings ? ' · ' + board.warnings + ' long' : '')
      + (query.trim() ? ' · ' + visible.length + ' shown' : '');
    if (refs.queueLong) refs.queueLong.hidden = !board.warnings;
    if (refs.queueSplit) refs.queueSplit.hidden = !board.over;
    refs.queueBoard.textContent = '';
    for (const item of visible) {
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
      const lens = document.createElement('span');
      lens.className = 'queue-len';
      lens.textContent = String(item.length);
      const stateText = lineStates.get(item.index - 1);
      const badge = document.createElement('span');
      badge.className = 'queue-state';
      if (stateText) {
        li.dataset.lineState = stateText;
        badge.textContent = stateText;
      }
      const actions = document.createElement('span');
      actions.className = 'queue-actions';
      if (item.index > 1) {
        const up = document.createElement('button');
        up.type = 'button';
        up.className = 'queue-move';
        up.dataset.move = String(item.index - 1);
        up.dataset.step = '-1';
        up.textContent = '↑';
        up.title = 'Move line ' + item.index + ' up';
        up.setAttribute('aria-label', 'Move line ' + item.index + ' up');
        actions.appendChild(up);
      }
      if (item.index < board.count) {
        const down = document.createElement('button');
        down.type = 'button';
        down.className = 'queue-move';
        down.dataset.move = String(item.index - 1);
        down.dataset.step = '1';
        down.textContent = '↓';
        down.title = 'Move line ' + item.index + ' down';
        down.setAttribute('aria-label', 'Move line ' + item.index + ' down');
        actions.appendChild(down);
      }
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'queue-del';
      del.dataset.remove = String(item.index - 1);
      del.textContent = '×';
      del.title = 'Remove line ' + item.index;
      del.setAttribute('aria-label', 'Remove line ' + item.index);
      actions.appendChild(del);
      li.append(num, text, badge, lens, actions);
      refs.queueBoard.appendChild(li);
    }
    const repeats = C.duplicateLines(board.items.map((item) => item.text));
    refs.queueRepeats.hidden = !repeats.count;
    refs.queueRepeats.textContent = repeats.count ? repeats.label + ' · ' + repeats.detail : '';
    const noMatch = board.items.length > 0 && visible.length === 0;
    refs.queueEmpty.hidden = board.items.length > 0 && !noMatch;
    refs.queueEmpty.textContent = noMatch
      ? 'No lines match "' + query.trim() + '".'
      : 'Add one message per line. The board shows each line and its length.';
    refs.queueError.hidden = !board.error;
    refs.queueError.textContent = board.error;
  }

  function paintReadiness() {
    if (!refs.readyToken) return;
    const webhook = webhookMode();
    const webhookOk = Boolean(API.parseWebhookUrl(apiState.webhookUrl));
    const tokenOk = webhook ? webhookOk : Boolean(apiState.token && TOKEN && TOKEN.isToken(apiState.token));
    const blocked = apiChannel && API.channelBlock ? API.channelBlock(apiChannel) : '';
    const channelOk = webhook ? webhookOk : (Boolean(apiState.channelId && API && API.channelId(apiState.channelId)) && !blocked);
    const board = parsed().board;
    const set = (node, ok, value, title) => {
      const step = node.parentElement;
      step.classList.toggle('ok', ok);
      step.classList.toggle('bad', !ok);
      step.title = title;
      node.textContent = value;
    };
    set(refs.readyToken, tokenOk, tokenOk ? (webhook ? 'webhook' : 'ready') : 'missing',
      tokenOk ? (webhook ? 'A valid webhook URL is saved.' : 'A valid token is saved.') : (webhook ? 'Add a webhook URL in Compose.' : 'Add a token in Compose.'));
    set(refs.readyChannel, channelOk, channelOk ? 'ready' : (blocked ? 'blocked' : 'missing'),
      channelOk ? (webhook ? 'The webhook URL has a channel.' : 'The channel ID has digits.') : (blocked || (webhook ? 'Add a webhook URL in Compose.' : 'Add a channel ID in Compose.')));
    const queueOk = board.count > 0 && !board.error;
    set(refs.readyQueue, queueOk, queueOk ? board.count + (board.count === 1 ? ' line' : ' lines') : (board.error ? 'invalid' : 'empty'),
      queueOk ? board.label : (board.error || 'Add one message per line.'));
    shell.dataset.ready = tokenOk && channelOk && queueOk ? 'all' : 'partial';
    if (refs.setupHint) {
      const need = [];
      if (webhook) {
        if (!tokenOk) need.push('webhook URL');
      } else {
        if (!tokenOk) need.push('token');
        if (!channelOk) need.push('channel ID');
      }
      refs.setupHint.hidden = !need.length;
      if (need.length) refs.setupHint.textContent = 'setup: add a ' + need.join(' and a ') + ' in Compose';
    }
    if (webhook) {
      field('apiChannel').setAttribute('aria-invalid', 'false');
      field('apiToken').setAttribute('aria-invalid', 'false');
      if (field('apiWebhook')) field('apiWebhook').setAttribute('aria-invalid', String(Boolean(apiState.webhookUrl) && !webhookOk));
    } else {
      field('apiChannel').setAttribute('aria-invalid', String(Boolean(apiState.channelId) && !channelOk));
      field('apiToken').setAttribute('aria-invalid', String(Boolean(apiState.token) && !tokenOk));
      if (field('apiWebhook')) field('apiWebhook').setAttribute('aria-invalid', 'false');
    }
  }

  // The first channel in the rotation, with the name the last check or run
  // read. The preview and next up both name the channel the next send lands on.
  function firstChannel() {
    if (webhookMode()) return { id: '', label: webhookLabel() };
    const targets = C.targetList ? C.targetList(apiState.channelId, apiState.extraChannels) : [];
    const id = targets[0] || '';
    const info = id && targetInfo[id] ? targetInfo[id] : null;
    return { id, label: id ? (info && info.name ? '#' + info.name : 'channel ' + id) : '' };
  }

  // Dry-run preview: the text each queue line really renders to (tokens,
  // spintax, variables, the first channel of the rotation), so a template that
  // renders empty or too long is visible before Start. It reads the composer
  // and the saved API field only and never calls Discord or stores anything.
  function computePreview() {
    if (!C.renderPreview || !refs.previewBox) return null;
    const board = parsed().board;
    const items = board.error ? [] : board.items;
    if (!items.length) return null;
    const first = firstChannel();
    const firstId = first.id;
    const firstLabel = first.label;
    const passes = Math.max(1, Math.min(config.repeat > 0 ? config.repeat : 1, 2000));
    return C.renderPreview(items.map((item) => item.text), {
      variables: field('variables') ? field('variables').value : config.variables,
      channel: firstLabel,
      channelId: firstId,
    }, { passes });
  }

  // Round 105: Discord look for the preview list. Each block becomes span
  // nodes built with textContent, so a message can never inject HTML.
  const MD_CLASSES = {
    bold: 'md-b',
    italic: 'md-i',
    underline: 'md-u',
    strike: 'md-s',
    spoiler: 'md-sp',
    code: 'md-code',
    link: 'md-link',
  };

  function mdTextNode(text) {
    const frag = document.createDocumentFragment();
    String(text == null ? '' : text).split('\n').forEach((part, at) => {
      if (at) frag.appendChild(document.createElement('br'));
      if (part) frag.appendChild(document.createTextNode(part));
    });
    return frag;
  }

  function mdRunsNode(runs) {
    const frag = document.createDocumentFragment();
    for (const run of Array.isArray(runs) ? runs : []) {
      const text = String(run && run.text != null ? run.text : '');
      if (!text) continue;
      const span = document.createElement('span');
      const classes = (Array.isArray(run.styles) ? run.styles : [])
        .map((style) => MD_CLASSES[style])
        .filter(Boolean);
      if (classes.length) span.className = classes.join(' ');
      if (run.url) span.title = run.url;
      span.appendChild(mdTextNode(text));
      frag.appendChild(span);
    }
    return frag;
  }

  function paintMarkdown(node, text) {
    node.textContent = '';
    const blocks = C.markdownBlocks ? C.markdownBlocks(text) : [];
    if (!blocks.length) {
      node.textContent = String(text == null ? '' : text);
      return;
    }
    for (const block of blocks) {
      if (block.type === 'code') {
        const pre = document.createElement('span');
        pre.className = 'md-pre';
        if (block.lang) pre.title = 'code block · ' + block.lang;
        pre.textContent = block.text;
        node.appendChild(pre);
        continue;
      }
      const line = document.createElement('span');
      if (block.type === 'heading') line.className = 'md-head md-h' + block.level;
      else if (block.type === 'subtext') line.className = 'md-sub';
      else if (block.type === 'quote') line.className = 'md-quote';
      else if (block.type === 'list') line.className = 'md-item';
      else line.className = 'md-line';
      if (block.type === 'list') {
        const bullet = document.createElement('span');
        bullet.className = 'md-bullet';
        bullet.textContent = block.marker + ' ';
        line.appendChild(bullet);
      }
      line.appendChild(mdRunsNode(block.runs));
      node.appendChild(line);
    }
  }

  function toggleFormatPreview() {
    config.formatPreview = !config.formatPreview;
    saveConfig();
    paintPreview();
  }

  // The preview reads the composer, the variables, the first channel and the
  // timing fields. A paint with the same inputs keeps the rows it already
  // built, so a running queue does not rebuild the list on every send.
  function previewKey() {
    const first = firstChannel();
    return [
      field('messages').value,
      field('variables') ? field('variables').value : config.variables,
      first.id,
      first.label,
      field('repeat') ? field('repeat').value : config.repeat,
      field('legitDelay') ? field('legitDelay').value : config.legitDelay,
      config.repeat,
      config.maxSends,
      config.legitDelay,
      config.jitter,
      config.typing,
      config.paceMode,
      config.breakEvery,
      config.windowFrom,
      config.windowTo,
      config.dryRun,
      config.formatPreview === true,
    ].join('\u0000');
  }

  function refreshPreview() {
    if (refs.previewBox) delete refs.previewBox.dataset.previewKey;
    paintPreview();
    setNotice('Preview refreshed.');
  }

  function paintPreview() {
    if (!refs.previewBox || !C.renderPreview) return;
    const key = previewKey();
    if (refs.previewBox.dataset.previewKey === key) return;
    refs.previewBox.dataset.previewKey = key;
    const look = config.formatPreview === true;
    const lookButton = refs.previewTools ? refs.previewTools.querySelector('[data-act="formatPreview"]') : null;
    if (lookButton) lookButton.setAttribute('aria-pressed', String(look));
    const preview = computePreview();
    if (!preview || !preview.items.length) {
      refs.previewBox.hidden = true;
      refs.previewList.textContent = '';
      if (refs.previewMeta) refs.previewMeta.textContent = '0 lines';
      if (refs.queueStats) refs.queueStats.textContent = '';
      if (refs.queueDup) { refs.queueDup.textContent = ''; refs.queueDup.hidden = true; }
      if (refs.queueRead) { refs.queueRead.textContent = ''; refs.queueRead.hidden = true; }
      if (refs.queueSched) refs.queueSched.textContent = '';
      return;
    }
    refs.previewBox.hidden = false;
    const shows = [];
    for (const item of preview.items) {
      const key = shows.findIndex((s) => s.lineIndex === item.lineIndex);
      const flag = item.blank ? 'empty' : item.text.length > C.LIMITS.maxLength ? 'long' : '';
      if (key === -1) shows.push({ lineIndex: item.lineIndex, text: item.text, length: item.text.length, flag, pass: item.pass });
      else if (flag && !shows[key].flag) shows[key].flag = flag;
    }
    // The preview repeats the first pass; a later pass that changes (random
    // spintax, a pick) shows a count in the note instead of more rows.
    const variants = new Set(preview.items.map((item) => item.lineIndex + ':' + item.text)).size;
    refs.previewList.textContent = '';
    for (const row of shows.slice(0, 50)) {
      const li = document.createElement('li');
      li.className = 'render-row';
      li.dataset.line = String(row.lineIndex + 1);
      if (row.flag) li.dataset.flag = row.flag;
      const num = document.createElement('span');
      num.className = 'r-num';
      num.textContent = String(row.lineIndex + 1).padStart(2, '0');
      const text = document.createElement('span');
      text.className = 'r-text';
      li.dataset.format = look ? 'discord' : 'plain';
      if (row.flag === 'empty') text.textContent = 'renders empty · skipped at send';
      else if (look) paintMarkdown(text, row.text);
      else text.textContent = row.text.replace(/\n/g, ' / ');
      text.title = row.text;
      const len = document.createElement('span');
      len.className = 'r-len';
      len.textContent = row.flag === 'empty' ? 'empty' : String(row.length);
      li.append(num, text, len);
      refs.previewList.appendChild(li);
    }
    const fixes = C.previewFixes ? C.previewFixes(preview) : { fixes: [], emptyLines: 0, longLines: 0 };
    refs.previewMeta.textContent = shows.length + (shows.length === 1 ? ' line' : ' lines')
      + (variants > shows.length ? ' · ' + variants + ' renders' : '')
      + (preview.truncated ? ' · partial' : '');
    const parts = [];
    if (fixes.emptyLines) parts.push(fixes.emptyLines + ' line' + (fixes.emptyLines === 1 ? ' renders' : ' render') + ' empty and ' + (fixes.emptyLines === 1 ? 'is' : 'are') + ' skipped at send.');
    if (fixes.longLines) parts.push(fixes.longLines + ' line' + (fixes.longLines === 1 ? '' : 's') + ' renders over ' + C.LIMITS.maxLength + ' and is split at the next break, or refused at send.');
    if (preview.truncated) parts.push('Preview stopped after ' + preview.checked + ' of ' + preview.total + ' sends.');
    if (!parts.length) parts.push((config.dryRun ? 'Dry run sends these texts as shown.' : 'The real send replaces {time}, {date} and {random} each time.') + (preview.total > preview.checked ? ' Checked the first ' + preview.checked + ' sends.' : ''));
    refs.previewNote.textContent = parts.join(' ');
    if (refs.queueStats) {
      const board = parsed().board;
      const lines = board.error ? [] : board.items.map((item) => item.text);
      const targets = C.targetList ? C.targetList(apiState.channelId, apiState.extraChannels) : [];
      const stats = C.queueStats ? C.queueStats(lines, {
        variables: field('variables') ? field('variables').value : config.variables,
        channel: targets[0] || '',
        channelId: targets[0] || '',
      }) : null;
      refs.queueStats.textContent = stats && C.statsLine ? C.statsLine(stats) : '';
      if (refs.queueRead) {
        const rd = C.queueReadTime ? C.queueReadTime(lines) : { lines: 0, text: '' };
        refs.queueRead.textContent = rd.lines ? rd.text : '';
        refs.queueRead.hidden = !rd.lines;
        refs.queueRead.title = rd.lines ? 'a reader needs about ' + rd.seconds + 's for ' + rd.words + ' words' : '';
      }
      if (refs.queueDup) {
        const rep = C.duplicateReport ? C.duplicateReport(lines) : { total: 0, text: '' };
        refs.queueDup.textContent = rep.total ? rep.text : '';
        refs.queueDup.hidden = !rep.total;
        refs.queueDup.title = rep.total
          ? rep.total + ' extra line' + (rep.total === 1 ? '' : 's') + ' would be dropped by dedupe queue'
          : '';
      }
    }
    if (refs.queueSched) {
      const board = parsed().board;
      const lines = board.error ? [] : board.items.map((item) => item.text);
      const next = C.scheduleLine ? C.scheduleLine(lines, {
        repeat: field('repeat') ? field('repeat').value : config.repeat,
        maxSends: config.maxSends,
        legitDelay: field('legitDelay') ? field('legitDelay').value : config.legitDelay,
        jitter: config.jitter,
        typing: config.typing,
        paceMode: config.paceMode,
        breakEvery: config.breakEvery,
        windowFrom: config.windowFrom,
        windowTo: config.windowTo,
      }) : null;
      refs.queueSched.textContent = next && next.text ? next.text : '';
      if (refs.queueSched.dataset.state !== String(next && next.sends || 0)) refs.queueSched.dataset.state = String(next && next.sends || 0);
    }
    const fixKey = fixes.fixes.map((f) => f.id + ':' + f.label).join('|');
    if (refs.previewTools && refs.previewTools.dataset.fixKey !== fixKey) {
      refs.previewTools.dataset.fixKey = fixKey;
      for (const id of ['dropEmpty', 'dropRenderedLong']) {
        const button = refs.previewTools.querySelector('[data-act="' + id + '"]');
        if (button) button.hidden = !fixes.fixes.some((f) => (id === 'dropEmpty' ? f.id === 'empty' : f.id === 'longer'));
      }
    }
    if (refs.previewTools) {
      for (const fix of fixes.fixes) {
        const button = refs.previewTools.querySelector('[data-act="' + (fix.id === 'empty' ? 'dropEmpty' : 'dropRenderedLong') + '"]');
        if (button) button.textContent = fix.label;
      }
    }
  }

  // Drop the composer lines whose rendered text is empty (whitespace-only)
  // or over Discord's 2000-character limit after tokens fill in. One click
  // edits MESSAGES, repaints through the normal input event and names how
  // many lines left; the preview rows keep the source line numbers.
  function dropByPreview(kind) {
    const preview = computePreview();
    if (!preview) return;
    const targets = new Set();
    for (const item of preview.items) {
      if (kind === 'empty' && item.blank) targets.add(item.lineIndex);
      if (kind === 'longer' && !item.blank && item.text.length > C.LIMITS.maxLength) targets.add(item.lineIndex);
    }
    if (!targets.size) {
      setNotice(kind === 'empty' ? 'No line renders empty.' : 'No line renders over ' + C.LIMITS.maxLength + ' characters.');
      return;
    }
    const board = parsed().board;
    const kept = board.items.filter((item, i) => !targets.has(i)).map((item) => item.text);
    pushQueueUndo(kind === 'empty' ? 'drop empty lines' : 'drop long lines');
    writeQueueText(kept.join('\n'));
    setNotice('Removed ' + targets.size + (kind === 'empty' ? ' empty' : ' rendered long') + ' line' + (targets.size === 1 ? '' : 's') + '.');
  }

  function paintPreflight() {
    if (!refs.preflightCard || !C.preflight) return;
    const messages = parsed().messages;
    const webhook = webhookMode();
    const slow = !webhook && apiChannel && apiChannel.slowmode ? apiChannel.slowmode : 0;
    const channels = webhook ? 0 : (C.targetList ? C.targetList(apiState.channelId, apiState.extraChannels).length : 0);
    const attachments = attachmentFiles.length;
    const pollCheck = C.pollFromConfig ? C.pollFromConfig(config) : { active: false, valid: true, poll: null, error: '', answers: 0 };
    const pollKey = pollCheck.active ? (pollCheck.valid ? 'poll:' + pollCheck.answers : 'pollbad:' + pollCheck.error) : '';
    const files = attachmentFiles.map((file) => (file && file.name ? file.name : ''));
    const embedCheck = C.embedFromConfig ? C.embedFromConfig(config, { files }) : { active: false, valid: true, embed: null, error: '', title: '', color: '', fields: 0, timestamp: false };
    const embedKey = embedCheck.active ? (embedCheck.valid ? 'embed:' + (embedCheck.title || '1') + ':' + (embedCheck.fields || 0) + ':' + (embedCheck.timestamp ? '1' : '0') : 'embedbad:' + embedCheck.error) : '';
    const buttonsCheck = C.linkButtonsFromConfig ? C.linkButtonsFromConfig(config) : { active: false, valid: true, buttons: [], error: '', count: 0 };
    const buttonsKey = buttonsCheck.active ? (buttonsCheck.valid ? 'buttons:' + buttonsCheck.count : 'buttonsbad:' + buttonsCheck.error) : '';
    const stickerCheck = C.stickerIdsFromConfig ? C.stickerIdsFromConfig(config) : { active: false, valid: true, ids: [], error: '', count: 0 };
    const stickerKey = stickerCheck.active ? (stickerCheck.valid ? 'stickers:' + stickerCheck.count : 'stickersbad:' + stickerCheck.error) : '';
    const themeCheck = C.sharedThemeFromConfig ? C.sharedThemeFromConfig(config) : { active: false, valid: true, theme: null, error: '', colors: [], count: 0 };
    const themeKey = themeCheck.active ? (themeCheck.valid ? 'theme:' + themeCheck.count + ':' + themeCheck.theme.gradient_angle + ':' + themeCheck.theme.base_mix + ':' + themeCheck.theme.base_theme : 'themebad:' + themeCheck.error) : '';
    const cardCheck = C.cardFromConfig ? C.cardFromConfig(config, { files }) : { active: false, valid: true, card: null, error: '', accent: '', spoiler: false, image: '' };
    const cardKey = cardCheck.active ? (cardCheck.valid ? 'card:' + (cardCheck.accent || '') + ':' + (cardCheck.spoiler ? '1' : '0') + ':' + (cardCheck.image || '') : 'cardbad:' + cardCheck.error) : '';
    const cardExtraKey = cardCheck.active && cardCheck.valid && cardCheck.card
      ? ':' + JSON.stringify(cardCheck.card.collapsible || []) + ':' + JSON.stringify(cardCheck.card.overflow || []) + ':' + JSON.stringify(cardCheck.card.thumb || null)
      : '';
    const alts = attachmentAlts.filter((text) => String(text == null ? '' : text).trim()).length;
    const spoilers = attachmentSpoilers.filter(Boolean).length;
    const webhookThreadName = webhook ? apiState.webhookThreadName || '' : '';
    const webhookTags = webhook && C.parseTagIds ? C.parseTagIds(apiState.webhookTags).length : 0;
    const key = [
      messages.join('\u0001'),
      config.repeat,
      config.maxSends,
      config.legitDelay,
      config.jitter,
      config.typing,
      config.typeMin,
      config.typeMax,
      config.breakEvery,
      config.breakFor,
      config.startDelay,
      config.windowFrom,
      config.windowTo,
      config.paceMode,
      config.dryRun,
      slow,
      channels,
      attachments,
      alts,
      spoilers,
      config.deleteAfter,
      config.pinMessage,
      config.reactWith,
      pollKey,
      embedKey,
      buttonsKey,
      stickerKey,
      themeKey,
      cardKey,
      cardExtraKey,
      webhookThreadName,
      webhookTags,
      webhook ? 'webhook' : 'token',
      Math.floor(nowMs() / 60000),
    ].join('\u0000');
    if (refs.preflightCard.dataset.preflightKey === key) return;
    refs.preflightCard.dataset.preflightKey = key;
    const report = C.preflight({ ...config, messages }, {
      now: nowMs(),
      slowmode: slow,
      channels,
      attachments,
      alts,
      spoilers,
      poll: pollCheck.poll,
      pollError: pollCheck.active && !pollCheck.valid ? pollCheck.error : '',
      embed: embedCheck.embed,
      embedError: embedCheck.active && !embedCheck.valid ? embedCheck.error : '',
      buttons: buttonsCheck.buttons,
      buttonsError: buttonsCheck.active && !buttonsCheck.valid ? buttonsCheck.error : '',
      stickers: stickerCheck.ids,
      stickersError: stickerCheck.active && !stickerCheck.valid ? stickerCheck.error : '',
      theme: themeCheck.theme,
      themeError: themeCheck.active && !themeCheck.valid ? themeCheck.error : '',
      card: cardCheck.card,
      cardError: cardCheck.active && !cardCheck.valid ? cardCheck.error : '',
      webhook,
      webhookThreadName,
      webhookTags,
    });
    refs.preflightCard.dataset.state = report.state;
    refs.preflightState.textContent = report.label;
    refs.preflightDetail.textContent = report.detail;
    refs.preflightCard.setAttribute('aria-label', 'Preflight: ' + report.label + '. ' + report.detail);
    if (refs.preflightFixes) {
      const fixes = C.preflightFixes ? C.preflightFixes({ ...config, messages }, report, { slowmode: slow }) : [];
      const key = fixes.map((fix) => fix.id + ':' + fix.label).join('|');
      if (refs.preflightFixes.dataset.fixesKey !== key) {
        refs.preflightFixes.dataset.fixesKey = key;
        refs.preflightFixes.textContent = '';
        for (const fix of fixes) {
          const button = document.createElement('button');
          button.type = 'button';
          button.dataset.fix = fix.id;
          button.textContent = fix.label;
          refs.preflightFixes.appendChild(button);
        }
        refs.preflightFixes.hidden = !fixes.length;
      }
    }
  }

  function paintTokenAndApi() {
    paintToken();
    paintApi();
    paintSlowmodeMatch();
    paintReadiness();
    paintChannels();
    paintPreview();
  }

  function paintButtons() {
    const running = state === 'running' || state === 'waiting' || state === 'window';
    const paused = state === 'paused';
    const scheduled = state === 'scheduled';
    const stopped = state === 'idle' || state === 'done' || state === 'error' || state === 'stopped';
    refs.start.disabled = running || paused || scheduled;
    refs.pause.disabled = scheduled || (!running && !paused);
    refs.stop.disabled = !running && !paused && !scheduled;
    if (refs.randomPresets) refs.randomPresets.disabled = running || paused || scheduled;
    refs.pause.textContent = paused ? 'Resume' : 'Pause';
    refs.stop.textContent = scheduled ? 'Cancel start' : 'Stop';
    refs.start.textContent = stopped && sent ? 'Again' : 'Start';
  }

  const LABELS = {
    idle: 'STANDBY',
    waiting: 'STARTING',
    window: 'WAITING',
    scheduled: 'SCHEDULED',
    running: 'RUNNING',
    paused: 'PAUSED',
    done: 'DONE',
    stopped: 'STOPPED',
    error: 'ERROR',
  };

  function paint() {
    shell.dataset.minimized = String(config.minimized);
    shell.dataset.state = state;
    refs.dot.className = 'dot' + (state === 'running' || state === 'waiting' || state === 'window' || state === 'scheduled' ? ' running' : state === 'paused' ? ' paused' : state === 'done' ? ' done' : state === 'error' ? ' error' : '');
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
    // Transform only: a weak PC moves the bar without a layout pass.
    refs.progress.style.transform = 'scaleX(' + (percent / 100) + ')';
    if (refs.barProgress) refs.barProgress.style.transform = 'scaleX(' + (percent / 100) + ')';
    refs.progressTrack.setAttribute('aria-valuenow', String(percent));
    refs.channel.textContent = webhookMode() ? webhookLabel() : (apiChannel && apiChannel.name ? '#' + apiChannel.name : channelLabel);
    refs.channel.title = webhookMode() ? webhookLabel() : channelLabel;
    refs.mini.textContent = sent + '/' + (queue.length || countQueue());
    refs.eta.textContent = etaText();
    refs.next.textContent = nextText();
    paintRunway(total);
    paintMode();
    paintReadiness();
    paintSlowmodeMatch();
    paintApiUser();
    paintBudget();
    paintNextUp();
    paintPreview();
    paintTheme();
    paintForwardHint();
    paintEditHint();
    paintReactionHint();
    paintSearchHint();
    paintPinHint();
    paintStickers();
    paintEmojis();
    paintThreadToolHint();
    paintArchivedThreads();
    paintPrivateArchivedThreads();
    paintRoles();
    paintChannelEditHint();
    paintPermissionsHint();
    paintPermissions();
    paintModHint();
    paintBans();
    paintAuditHint();
    paintAudit();
    paintEventsHint();
    paintEvents();
    paintEventUsers();
    paintAutoModHint();
    paintAutoMod();
    paintChannelsHint();
    paintChannelResult();
    paintSoundboardHint();
    paintSoundFileNote();
    paintSounds();
    paintDefaultSounds();
    paintWelcomeHint();
    paintInviteCheck();
    paintThreadEditHint();
    paintThreadMembersHint();
    paintThreadMembers();
    paintMembersHint();
    paintMembers();
    paintInviteResult();
    paintInvites();
    paintWebhooksHint();
    paintWebhooks();
    paintUndo();
    if (refs.replaceBox && !refs.replaceBox.hidden) updateReplaceHint();
    paintWindowNote();
    paintDeleteNote();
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
    if (state === 'paused') {
      const left = Math.max(0, queue.length - sent);
      if (!left) return 'paused';
      const seconds = C.estimateSeconds(config, left, nowMs(), { start: false, delayMs: 0 });
      const clock = seconds ? C.finishClock(seconds, nowMs()) : '';
      return 'paused · ' + left + ' left' + (seconds ? ' · ~' + C.formatDuration(seconds) + ' to finish' + (clock ? ' · ' + clock : '') : '');
    }
    if (state === 'scheduled' && scheduledAt) return 'starts in ' + C.formatCountdown(scheduledAt - nowMs());
    if (config.repeat === 0 && (state === 'running' || state === 'waiting' || state === 'window')) return 'until Stop';
    if (state === 'running' || state === 'waiting' || state === 'window') {
      const left = Math.max(0, queue.length - sent);
      if (!left) return 'finishing';
      // The remaining time includes the send window: a run held on the clock
      // (or one whose next gap crosses the close) counts the wait, and the
      // gap already ticking toward the next send is added on top.
      const waitMs = nextAt ? Math.max(0, nextAt - nowMs()) : 0;
      const seconds = C.estimateSeconds(config, left, nowMs(), { start: false, delayMs: waitMs });
      const clock = C.finishClock(seconds, nowMs());
      return '~' + C.formatDuration(seconds) + ' left' + (clock ? ' · ' + clock : '');
    }
    const planned = C.estimateSeconds(config, countQueue(), nowMs());
    return planned ? '~' + C.formatDuration(planned) + ' planned' : 'ready when you are';
  }

  function nextText() {
    if (state === 'paused') return 'paused';
    if (state === 'scheduled' && scheduledAt) return C.formatCountdown(scheduledAt - nowMs());
    if (state === 'waiting' && nextAt) return Math.max(0, Math.ceil((nextAt - nowMs()) / 1000)) + 's';
    if (state === 'window' && nextAt) return C.formatCountdown(nextAt - nowMs());
    if (state === 'running' && nextAt) return Math.max(0, Math.ceil((nextAt - nowMs()) / 1000)) + 's';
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
    if (state === 'running' || state === 'window' || state === 'scheduled') refs.eta.textContent = etaText();
    if (state === 'running' || state === 'waiting' || state === 'window') {
      paintRate();
      paintPace();
    }
    paintBucket();
    // The runway, the ETA and the preflight read the wall clock and the send
    // window, so they are re-planned once a minute even while idle.
    const minute = Math.floor(nowMs() / 60000);
    if (minute !== lastMinute) {
      lastMinute = minute;
      if (state !== 'running' && state !== 'window' && state !== 'scheduled') {
        refs.eta.textContent = etaText();
      }
      paintRunway(queue.length || countQueue());
      paintPreflight();
    }
    if (!webhookMode() && !apiState.token && TOKEN && TOKEN.read(window)) syncDetected(false);
  }

  function rateWindow() {
    return C.windowRate(sendTimes, Date.now(), { windowMs: 60000, minSpanMs: 3000 });
  }

  function rateText() {
    const stats = rateWindow();
    if (!stats.count) {
      if (state === 'running' || state === 'waiting' || state === 'window') return '0/min';
      return sent ? 'last run' : '—';
    }
    return stats.rate + '/min';
  }

  function paintRate() {
    paintStorm();
    paintBucket();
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
        ? 'no delay · no limits'
        : config.legitDelay + 's delay' + (config.jitter ? ' ±' + config.jitter + '%' : '');
    }
    if (refs.maxHint) refs.maxHint.textContent = config.paceMode === 'rage' ? 'rage · no cap' : 'legit cap 200';
    if (refs.maxSends) refs.maxSends.max = String(config.paceMode === 'rage' ? C.LIMITS.infiniteCap : C.LIMITS.hardCap);
  }

  function setRunMode(value) {
    if (!C.PACES.includes(value) || state === 'running' || state === 'waiting' || state === 'window' || state === 'paused' || state === 'scheduled') return;
    config.paceMode = value;
    const cap = value === 'rage' ? C.LIMITS.infiniteCap : C.LIMITS.hardCap;
    config.maxSends = Math.min(config.maxSends, cap);
    field('maxSends').value = String(config.maxSends);
    saveConfig();
    summary();
    paint();
  }

  function fillForm() {
    clearQueueUndo();
    field('messages').value = config.messages.join('\n');
    if (field('variables')) field('variables').value = config.variables || '';
    field('repeat').value = String(config.repeat);
    field('maxSends').value = String(config.maxSends);
    field('legitDelay').value = String(config.legitDelay);
    field('jitter').value = String(config.jitter);
    field('typeMin').value = String(config.typeMin);
    field('typeMax').value = String(config.typeMax);
    field('breakEvery').value = String(config.breakEvery);
    field('breakFor').value = String(config.breakFor);
    field('startDelay').value = String(config.startDelay);
    field('startAt').value = config.startAt || '';
    field('windowFrom').value = config.windowFrom || '';
    field('windowTo').value = config.windowTo || '';
    field('failLimit').value = String(config.failLimit);
    field('autoPauseEvery').value = String(config.autoPauseEvery);
    field('stopAfter').value = String(config.stopAfter);
    if (field('deleteAfter')) field('deleteAfter').value = String(config.deleteAfter || 0);
    field('typing').checked = config.typing;
    field('dryRun').checked = config.dryRun;
    field('skipRepeats').checked = config.skipRepeats !== false;
    field('noPings').checked = config.noPings === true;
    field('silent').checked = config.silent === true;
    field('noEmbeds').checked = config.noEmbeds === true;
    if (field('replyTo')) field('replyTo').value = config.replyTo || '';
    if (field('tts')) field('tts').checked = config.tts === true;
    if (field('reactWith')) field('reactWith').value = config.reactWith || '';
    if (field('crosspost')) field('crosspost').checked = config.crosspost === true;
    if (field('pinMessage')) field('pinMessage').checked = config.pinMessage === true;
    if (field('pollQuestion')) field('pollQuestion').value = config.pollQuestion || '';
    if (field('pollAnswers')) field('pollAnswers').value = (config.pollAnswers || []).join('\n');
    if (field('pollDuration')) field('pollDuration').value = String(config.pollDuration || 24);
    if (field('pollMulti')) field('pollMulti').checked = config.pollMulti === true;
    if (refs.pollBox) refs.pollBox.open = Boolean(config.pollQuestion || (config.pollAnswers && config.pollAnswers.length));
    if (field('embedTitle')) field('embedTitle').value = config.embedTitle || '';
    if (field('embedUrl')) field('embedUrl').value = config.embedUrl || '';
    if (field('embedDescription')) field('embedDescription').value = config.embedDescription || '';
    if (field('embedColor')) field('embedColor').value = config.embedColor || '';
    if (field('embedFooter')) field('embedFooter').value = config.embedFooter || '';
    if (field('embedImage')) field('embedImage').value = config.embedImage || '';
    if (field('embedThumbnail')) field('embedThumbnail').value = config.embedThumbnail || '';
    if (field('embedAuthor')) field('embedAuthor').value = config.embedAuthor || '';
    if (field('embedAuthorUrl')) field('embedAuthorUrl').value = config.embedAuthorUrl || '';
    if (field('embedAuthorIcon')) field('embedAuthorIcon').value = config.embedAuthorIcon || '';
    if (field('embedFooterIcon')) field('embedFooterIcon').value = config.embedFooterIcon || '';
    if (field('embedTimestamp')) field('embedTimestamp').checked = config.embedTimestamp === true;
    paintEmbedFields(config.embedFields || []);
    if (refs.embedBox) refs.embedBox.open = Boolean(config.embedTitle || config.embedUrl || config.embedDescription || config.embedColor || config.embedFooter || config.embedImage || config.embedThumbnail || config.embedAuthor || config.embedAuthorUrl || config.embedAuthorIcon || config.embedFooterIcon || (config.embedFields && config.embedFields.length) || config.embedTimestamp);
    paintLinkButtons(config.linkButtons || []);
    if (refs.buttonsBox) refs.buttonsBox.open = Boolean(config.linkButtons && config.linkButtons.length);
    if (field('stickerIds')) field('stickerIds').value = config.stickerIds || '';
    if (field('themeColors')) field('themeColors').value = config.themeColors || '';
    if (field('themeAngle')) field('themeAngle').value = String(config.themeAngle == null ? 0 : config.themeAngle);
    if (field('themeMix')) field('themeMix').value = String(config.themeMix == null ? 58 : config.themeMix);
    if (field('themeBase')) field('themeBase').value = String(config.themeBase == null ? 1 : config.themeBase);
    if (refs.themeBox) refs.themeBox.open = Boolean(config.themeColors);
    if (field('cardOn')) field('cardOn').checked = config.card === true;
    if (field('cardAccent')) field('cardAccent').value = config.cardAccent || '';
    if (field('cardSpoiler')) field('cardSpoiler').checked = config.cardSpoiler === true;
    if (field('cardImage')) field('cardImage').value = config.cardImage || '';
    if (field('cardThumb')) field('cardThumb').value = config.cardThumb || '';
    if (field('cardThumbSize')) field('cardThumbSize').value = String(config.cardThumbSize == null ? 0 : config.cardThumbSize);
    if (field('cardThumbSpoiler')) field('cardThumbSpoiler').checked = config.cardThumbSpoiler === true;
    paintCardCollapsible(config.cardCollapsible || []);
    paintCardOverflow(config.cardOverflow || []);
    if (refs.cardBox) refs.cardBox.open = Boolean(config.card || config.cardAccent || config.cardImage || config.cardSpoiler);
    if (refs.cardBox && !refs.cardBox.open) refs.cardBox.open = Boolean(config.cardThumb || config.cardThumbSpoiler || (config.cardCollapsible && config.cardCollapsible.length) || (config.cardOverflow && config.cardOverflow.length));
    field('sound').checked = config.sound;
    applyTheme(themeBeforeChoice());
    mode(config.mode);
    paintMode();
    paintTemplates();
    paintAttachments();
    paintPoll();
    paintEmbed();
    paintLinkButtonsHint();
    paintTheme();
    paintCard();
    paintForwardHint();
    paintEditHint();
    paintReactionHint();
    paintSearchHint();
    paintPinHint();
    paintPins();
    paintStickers();
    paintEmojis();
    paintRecent();
    paintSearch();
    paintThreadToolHint();
    paintThreads();
    paintArchivedThreads();
    paintPrivateArchivedThreads();
    paintRoles();
    paintChannelEditHint();
    paintPermissionsHint();
    paintPermissions();
    paintModHint();
    paintBans();
    paintAuditHint();
    paintAudit();
    paintEventsHint();
    paintEvents();
    paintEventUsers();
    paintAutoModHint();
    paintAutoMod();
    paintChannelsHint();
    paintChannelResult();
    paintSoundboardHint();
    paintSoundFileNote();
    paintSounds();
    paintDefaultSounds();
    paintWelcomeHint();
    paintInviteCheck();
    paintThreadEditHint();
    paintThreadMembersHint();
    paintThreadMembers();
    paintMembersHint();
    paintMembers();
    paintInviteResult();
    paintInvites();
    paintWebhooksHint();
    paintWebhooks();
    paintWebhookTags();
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
    paintReceiptDelete();
    const retryButton = shell.querySelector('[data-act="retryFailed"]');
    if (retryButton) {
      const count = Array.isArray(lastFailed) ? lastFailed.length : 0;
      retryButton.hidden = !count;
      retryButton.textContent = 'retry failed · ' + count;
      retryButton.setAttribute('aria-label', 'Load the ' + count + ' failed line'
        + (count === 1 ? '' : 's') + ' back in the composer');
    }
  }

  // Round 111: the receipt note and the delete sent button. The button shows
  // only for a live run with saved message IDs. A failed delete stays in the
  // list so the button can retry it.
  function receiptNoteBase(receipt) {
    return (receipt.dryRun ? 'Dry run' : 'Live send')
      + (receipt.pacing ? ' · ' + receipt.pacing : '')
      + (receipt.channels ? ' · ' + receipt.channels : '')
      + (receipt.errors ? ' · ' + receipt.errors : '')
      + (receipt.deleteAfter ? ' · delete after ' + receipt.deleteAfter + 's' : '')
      + (receipt.attachments ? ' · ' + receipt.attachments + (receipt.attachments === 1 ? ' file' : ' files') : '')
      + (receipt.pollAnswers ? ' · poll ' + receipt.pollAnswers + (receipt.pollAnswers === 1 ? ' answer' : ' answers') : '')
      + (receipt.embed ? ' · embed' : '')
      + (receipt.theme ? ' · theme' : '')
      + (receipt.card ? ' · card' : '')
      + (receipt.pinned ? ' · pinned ' + receipt.pinned : '')
      + ' · the receipt never includes the token.';
  }

  function paintReceiptDelete() {
    const button = shell ? shell.querySelector('[data-act="deleteSent"]') : null;
    if (button) {
      const count = lastSentMessages.length;
      const show = Boolean(lastReceipt && !lastReceipt.dryRun && count > 0);
      button.hidden = !show;
      button.disabled = lastDeleteBusy;
      button.textContent = lastDeleteBusy ? 'deleting...' : (lastDeleteNote ? 'retry delete · ' + count : 'delete sent · ' + count);
      button.setAttribute('aria-label', lastDeleteNote
        ? 'Retry deleting ' + count + ' sent message' + (count === 1 ? '' : 's')
        : 'Delete ' + count + ' sent message' + (count === 1 ? '' : 's'));
    }
    if (refs.receiptNote && lastReceipt) {
      refs.receiptNote.textContent = receiptNoteBase(lastReceipt) + (lastDeleteNote ? ' ' + lastDeleteNote : '');
    }
  }

  function forgetSent(entry) {
    const same = (row) => row && row.messageId === entry.messageId && row.channelId === entry.channelId;
    runSentMessages = runSentMessages.filter((row) => !same(row));
    lastSentMessages = lastSentMessages.filter((row) => !same(row));
    paintReceiptDelete();
  }

  function scheduleDelete(entry, delayMs, tokenValue) {
    deleteQueue.push({ ...entry, dueAt: Date.now() + Math.max(0, delayMs), token: tokenValue });
    pumpDeletes();
  }

  async function pumpDeletes() {
    if (deletePump) return;
    deletePump = true;
    try {
      while (deleteQueue.length) {
        deleteQueue.sort((a, b) => a.dueAt - b.dueAt);
        const item = deleteQueue[0];
        const waitMs = item.dueAt - Date.now();
        if (waitMs > 0) {
          await sleep(waitMs);
          continue;
        }
        deleteQueue.shift();
        let result = null;
        let attempts = 0;
        while (true) {
          result = item.webhookUrl
            ? await API.deleteWebhookMessage({
              webhookUrl: item.webhookUrl,
              messageId: item.messageId,
              origin: apiOrigin(),
            })
            : await API.deleteMessage({
              channelId: item.channelId,
              messageId: item.messageId,
              token: item.token,
              origin: apiOrigin(),
            });
          if (result.ok) break;
          if (result.rateLimited && attempts < 3) {
            attempts += 1;
            const wait = Math.max(1000, Math.ceil(Number(result.retryAfter) || 1) * 1000 + 250);
            logEntry('warn', item.label + ' · delete 429 · wait ' + Math.ceil(wait / 1000) + 's');
            await sleep(wait);
            continue;
          }
          break;
        }
        if (result && result.ok) {
          forgetSent(item);
          if (result.already) logEntry('info', item.label + ' · already deleted · ' + item.text);
          else logEntry('ok', item.label + ' · deleted · ' + item.text);
        } else {
          logEntry('warn', item.label + ' · delete failed: ' + (result && result.error ? result.error : 'unknown error'));
        }
      }
    } finally {
      deletePump = false;
    }
  }

  async function deleteSentMessages() {
    if (lastDeleteBusy) return;
    const list = lastSentMessages.slice();
    if (!list.length) return;
    const tokenValue = apiState.token || (TOKEN && TOKEN.read(window)) || '';
    const needsToken = list.some((item) => !item.webhookUrl);
    if (needsToken && (!TOKEN || !TOKEN.isToken(tokenValue))) {
      setNotice('Add a token first.', 'bad');
      return;
    }
    lastDeleteBusy = true;
    lastDeleteNote = '';
    paintReceiptDelete();
    let deleted = 0;
    let already = 0;
    let failed = 0;
    const remaining = [];
    for (let i = 0; i < list.length; i += 1) {
      const item = list[i];
      let result = null;
      let attempts = 0;
      while (true) {
        result = item.webhookUrl
          ? await API.deleteWebhookMessage({
            webhookUrl: item.webhookUrl,
            messageId: item.messageId,
            origin: apiOrigin(),
          })
          : await API.deleteMessage({
            channelId: item.channelId,
            messageId: item.messageId,
            token: tokenValue,
            origin: apiOrigin(),
          });
        if (result.ok) break;
        if (result.rateLimited && attempts < 3) {
          attempts += 1;
          const wait = Math.max(1000, Math.ceil(Number(result.retryAfter) || 1) * 1000 + 250);
          logEntry('warn', item.label + ' · delete 429 · wait ' + Math.ceil(wait / 1000) + 's');
          await sleep(wait);
          continue;
        }
        break;
      }
      if (result && result.ok) {
        if (result.already) {
          already += 1;
          logEntry('info', item.label + ' · already deleted · ' + item.text);
        } else {
          deleted += 1;
          logEntry('ok', item.label + ' · deleted · ' + item.text);
        }
      } else {
        failed += 1;
        remaining.push(item);
        logEntry('warn', item.label + ' · delete failed: ' + (result && result.error ? result.error : 'unknown error'));
      }
      if (i < list.length - 1) await sleep(250);
    }
    lastSentMessages = remaining;
    lastDeleteBusy = false;
    const parts = [];
    if (deleted) parts.push('Deleted ' + deleted + ' sent message' + (deleted === 1 ? '' : 's') + '.');
    if (already) parts.push(already + ' already gone.');
    if (failed) parts.push(failed + ' failed.');
    lastDeleteNote = parts.join(' ');
    paintReceiptDelete();
    setNotice(lastDeleteNote, failed ? 'bad' : '');
  }

  // The last five runs survive a reload. Newest first; the core trims and
  // drops bad rows, so a corrupted saved list cannot break the panel.
  function paintHistory() {
    if (!refs.historyCard) return;
    const rows = Array.isArray(runHistory) ? runHistory : [];
    refs.historyCard.hidden = !rows.length;
    if (refs.historyList) {
      refs.historyList.textContent = '';
      for (const row of rows) {
        const item = document.createElement('li');
        item.textContent = C.historyLine(row);
        item.dataset.state = row.outcome === 'error' ? 'warn' : 'ok';
        refs.historyList.appendChild(item);
      }
    }
    if (refs.historyCount) {
      refs.historyCount.textContent = rows.length ? String(rows.length) + ' kept' : 'none yet';
    }
    if (refs.historySummary) {
      const stats = rows.length && typeof C.historyStats === 'function' ? C.historyStats(rows) : null;
      refs.historySummary.textContent = stats ? stats.label : '';
      refs.historySummary.hidden = !stats;
    }
  }

  // Saved drafts live in this browser only. A draft is the composer text under
  // a short name; load writes it back into the messages box, never sends it.
  function paintDrafts() {
    if (!refs.draftList) return;
    const rows = Array.isArray(drafts) ? drafts : [];
    refs.draftList.textContent = '';
    for (const draft of rows) {
      const item = document.createElement('li');
      item.className = 'draft-row';
      item.dataset.draft = draft.name;
      const name = document.createElement('b');
      name.textContent = draft.name;
      const meta = document.createElement('small');
      meta.textContent = C.draftSummary(draft);
      const load = document.createElement('button');
      load.type = 'button';
      load.dataset.draftLoad = draft.name;
      load.textContent = 'load';
      load.setAttribute('aria-label', 'Load draft ' + draft.name);
      const del = document.createElement('button');
      del.type = 'button';
      del.dataset.draftDelete = draft.name;
      del.textContent = 'delete';
      del.setAttribute('aria-label', 'Delete draft ' + draft.name);
      item.append(name, meta, load, del);
      refs.draftList.appendChild(item);
    }
    if (refs.draftsBox) refs.draftsBox.hidden = !rows.length;
    if (refs.draftsCount) refs.draftsCount.textContent = rows.length ? rows.length + ' kept' : '0 kept';
  }

  function saveDraftFromQueue() {
    const name = C.cleanDraftName(refs.draftName ? refs.draftName.value : '');
    const text = field('messages').value;
    if (!name) {
      setNotice('Name the draft first.', 'bad');
      if (refs.draftName) refs.draftName.focus();
      return;
    }
    if (!text.trim()) {
      setNotice('Add one message before saving a draft.', 'bad');
      return;
    }
    try {
      C.parseMessages(text);
    } catch (error) {
      setNotice(error && error.message ? error.message : 'The queue is not valid.', 'bad');
      return;
    }
    drafts = C.saveDraft(drafts, name, text, Date.now());
    saveJson(STORE_DRAFTS, drafts);
    paintDrafts();
    if (refs.draftName) refs.draftName.value = '';
    setNotice('Draft saved as ' + name + '.');
  }

  function loadDraft(name) {
    const draft = (Array.isArray(drafts) ? drafts : []).find((item) => item.name === name);
    if (!draft) return;
    const area = field('messages');
    if (draft.text !== area.value) pushQueueUndo('load draft');
    area.value = draft.text;
    commitForm();
    setNotice('Draft loaded: ' + draft.name + '.');
    area.focus();
  }

  function deleteDraft(name) {
    drafts = C.removeDraft(drafts, name);
    saveJson(STORE_DRAFTS, drafts);
    paintDrafts();
    setNotice('Draft deleted: ' + name + '.');
  }

  function rememberRun(receipt) {
    if (!C || typeof C.pushHistory !== 'function') return;
    runHistory = C.pushHistory(runHistory, receipt);
    saveJson(STORE_HISTORY, runHistory);
    paintHistory();
  }

  function clearHistory() {
    runHistory = [];
    saveJson(STORE_HISTORY, runHistory);
    paintHistory();
    setNotice('Run history cleared.');
  }

  function exportHistory() {
    const rows = Array.isArray(runHistory) ? runHistory : [];
    if (!rows.length) {
      setNotice('No runs to export yet.', 'bad');
      return;
    }
    const text = C.historyCsv(rows);
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'discord-spammer-runs.csv';
    link.style.display = 'none';
    shell.appendChild(link);
    link.click();
    setTimeout(() => { URL.revokeObjectURL(url); link.remove(); }, 1000);
    logEntry('info', 'Run history exported as ' + link.download + ' · ' + rows.length + (rows.length === 1 ? ' run.' : ' runs.'));
    setNotice('Run history exported as ' + link.download + '.');
  }

  // Round 96: the same saved runs as a JSON file for scripts and bug reports.
  // The rows go through core.historyJson, which trims and drops bad rows the
  // same way as the CSV, and never carries the token.
  function exportHistoryJson() {
    const rows = Array.isArray(runHistory) ? runHistory : [];
    if (!rows.length) {
      setNotice('No runs to export yet.', 'bad');
      return;
    }
    const text = C.historyJson(rows);
    const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'discord-spammer-runs.json';
    link.style.display = 'none';
    shell.appendChild(link);
    link.click();
    setTimeout(() => { URL.revokeObjectURL(url); link.remove(); }, 1000);
    logEntry('info', 'Run history exported as ' + link.download + ' · ' + rows.length + (rows.length === 1 ? ' run.' : ' runs.'));
    setNotice('Run history exported as ' + link.download + '.');
  }

  function showReceipt(outcome, reason) {
    if (!C || typeof C.runReceipt !== 'function') return;
    lastFailed = C && typeof C.retryQueue === 'function'
      ? C.retryQueue(failedLines)
      : failedLines.slice();
    // The receipt reads the facts frozen at Start, never the live form.
    const meta = runMeta || {};
    const channelText = meta.channel || ((apiChannel && apiChannel.name ? '#' + apiChannel.name : channelLabel)
      + (runTargets.length > 1 ? ' + ' + (runTargets.length - 1) + ' more' : ''));
    lastSentMessages = runSentMessages.slice();
    lastDeleteBusy = false;
    lastDeleteNote = '';
    lastReceipt = C.runReceipt({
      sent,
      failed,
      startedAt: runStartedAt,
      endedAt: Date.now(),
      outcome,
      reason,
      dryRun: meta.dryRun !== undefined ? meta.dryRun : config.dryRun,
      paceMode: meta.paceMode || config.paceMode,
      deleteAfter: meta.deleteAfter !== undefined ? meta.deleteAfter : config.deleteAfter,
      attachments: meta.attachments ? meta.attachments.length : 0,
      pollAnswers: meta.pollAnswers || 0,
      embed: Boolean(meta.embed),
      embedTitle: meta.embedTitle || '',
      buttons: meta.buttons ? meta.buttons.length : 0,
      stickers: meta.stickers ? meta.stickers.length : 0,
      theme: Boolean(meta.theme),
      themeColors: meta.themeColors || 0,
      card: Boolean(meta.card),
      cardSpoiler: Boolean(meta.card && meta.card.spoiler),
      pinned: runPinned,
      channel: channelText,
      channels: sentByChannel,
      sendTimes: runSendTimes.slice(),
      errors: { ...runErrors },
      version: VERSION,
    });
    paintReceipt(lastReceipt);
    rememberRun({ ...lastReceipt, endedAt: Date.now(), outcome: lastReceipt.outcome });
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

  // Round 81: copy the dry-run preview as plain text (shown lines, stats,
  // run estimate) through the same clipboard path the receipt uses.
  async function copyPlan() {
    const text = C.planText ? C.planText(computePreview(),
      refs.queueStats ? refs.queueStats.textContent : '',
      refs.queueSched ? refs.queueSched.textContent : '') : '';
    if (!text) {
      setNotice('Nothing to copy yet. Add a message first.', 'bad');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setNotice('Plan copied.');
    } catch (_) {
      try {
        const area = document.createElement('textarea');
        area.value = text;
        area.className = 'sr-only';
        shell.appendChild(area);
        area.select();
        document.execCommand('copy');
        area.remove();
        setNotice('Plan copied.');
      } catch (_) {
        setNotice('Copy failed. The preview stays in the panel.', 'bad');
      }
    }
  }

  function dismissReceipt() {
    hideReceipt();
    setNotice('Run receipt dismissed.');
  }

  // Rematch: the receipt offers the same queue again without retyping it.
  function runAgain() {
    hideReceipt();
    setNotice('');
    start();
  }

  // Retry failed: only the lines that failed go back to the composer, with the
  // current settings, so a 403 or a dropped network does not cost the queue.
  function retryFailed() {
    const lines = Array.isArray(lastFailed) ? lastFailed : [];
    const area = field('messages');
    if (!lines.length || !area) return;
    pushQueueUndo('retry failed');
    queueEditFromPanel = true;
    try {
      area.value = lines.join('\n');
      area.dispatchEvent(new Event('input', { bubbles: true }));
    } finally {
      queueEditFromPanel = false;
    }
    hideReceipt();
    const tab = shell.querySelector('[data-tab="compose"]');
    if (tab) tab.click();
    setNotice('Loaded ' + lines.length + ' failed line' + (lines.length === 1 ? '' : 's')
      + ' in the composer. Press Start to retry.');
  }

  function stop(reason) {
    if (state === 'idle' || state === 'done' || state === 'stopped') return;
    token += 1;
    nextAt = 0;
    scheduledAt = 0;
    clearLineState('sending');
    paintBoard();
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
    if (starting || state === 'running' || state === 'paused' || state === 'waiting' || state === 'window' || state === 'scheduled') return;
    if (!options) return;
    starting = true;
    try {
      await startRun();
    } finally {
      starting = false;
    }
  }

  async function startRun() {
    const board = parsed().board;
    const candidate = readForm();
    const replyRaw = field('replyTo') ? field('replyTo').value.trim() : '';
    if (replyRaw && !C.messageId(replyRaw)) {
      setNotice('Reply message ID must be 15 to 22 digits.', 'bad');
      return;
    }
    if (!candidate.messages.length) {
      setNotice(board.error || 'Add at least one message.', 'bad');
      return;
    }
    config = candidate;
    saveConfig();
    summary();
    setNotice('');
    readApiFields();
    const webhook = webhookMode();
    if (webhook) {
      if (replyRaw) {
        setNotice('Reply to message works with token mode only.', 'bad');
        return;
      }
      if (candidate.reactWith) {
        setNotice('Reactions work with token mode only.', 'bad');
        return;
      }
      if (candidate.crosspost) {
        setNotice('Publish works with token mode only.', 'bad');
        return;
      }
      if (candidate.pinMessage) {
        setNotice('Pin needs token mode.', 'bad');
        return;
      }
      const hookUrl = API.parseWebhookUrl(apiState.webhookUrl);
      if (!hookUrl) {
        setNotice('Webhook URL is not valid.', 'bad');
        paintApi();
        return;
      }
      const hookThreadName = apiState.webhookThreadName || '';
      const hookTags = C.parseTagIds ? C.parseTagIds(apiState.webhookTags) : [];
      if (hookThreadName && hookUrl.threadId) {
        setNotice('Use a thread ID in the URL or a thread name, not both.', 'bad');
        return;
      }
      if (hookTags.length && !hookThreadName) {
        setNotice('Tag IDs need a thread name.', 'bad');
        return;
      }
      if (hookTags.length > 5) {
        setNotice('Use up to 5 tag IDs.', 'bad');
        return;
      }
      if (hookTags.some((tag) => !/^\d{15,22}$/.test(tag))) {
        setNotice('Tag IDs must be 15 to 22 digits.', 'bad');
        return;
      }
      saveApi();
    } else {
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
      rememberChannel({ id: apiState.channelId, name: apiChannel && apiChannel.name });
    }
    // Freeze every run input at Start. A form edit or a channel edit during
    // the network check must not change what this run sends or its receipt.
    const frozen = C.snapshotConfig(candidate);
    const attachCheck = API.checkFiles ? API.checkFiles(attachmentFiles) : { ok: true };
    if (!attachCheck.ok) {
      setNotice(attachCheck.error, 'bad');
      return;
    }
    const altCheck = API.checkFileAlts ? API.checkFileAlts(attachmentFiles, attachmentAlts) : { ok: true, error: '' };
    if (!altCheck.ok) {
      setNotice(altCheck.error, 'bad');
      return;
    }
    const pollCheck = C.pollFromConfig ? C.pollFromConfig(frozen) : { active: false, valid: true, poll: null, error: '', answers: 0 };
    if (pollCheck.active && !pollCheck.valid) {
      setNotice(pollCheck.error, 'bad');
      return;
    }
    const embedCheck = C.embedFromConfig ? C.embedFromConfig(frozen, { files: attachmentFiles.map((file) => (file && file.name ? file.name : '')) }) : { active: false, valid: true, embed: null, error: '', title: '', color: '' };
    if (embedCheck.active && !embedCheck.valid) {
      setNotice(embedCheck.error, 'bad');
      return;
    }
    const buttonsCheck = C.linkButtonsFromConfig ? C.linkButtonsFromConfig(frozen) : { active: false, valid: true, buttons: [], error: '', count: 0 };
    if (buttonsCheck.active && !buttonsCheck.valid) {
      setNotice(buttonsCheck.error, 'bad');
      return;
    }
    const stickerCheck = C.stickerIdsFromConfig ? C.stickerIdsFromConfig(frozen) : { active: false, valid: true, ids: [], error: '', count: 0 };
    if (stickerCheck.active && !stickerCheck.valid) {
      setNotice(stickerCheck.error, 'bad');
      return;
    }
    if (webhook && stickerCheck.active) {
      setNotice('Stickers need token mode.', 'bad');
      return;
    }
    const themeCheck = C.sharedThemeFromConfig ? C.sharedThemeFromConfig(frozen) : { active: false, valid: true, theme: null, error: '', colors: [], count: 0 };
    if (themeCheck.active && !themeCheck.valid) {
      setNotice(themeCheck.error, 'bad');
      return;
    }
    if (webhook && themeCheck.active) {
      setNotice('Themes need token mode.', 'bad');
      return;
    }
    const cardCheck = C.cardFromConfig ? C.cardFromConfig(frozen, { files: attachmentFiles.map((file) => (file && file.name ? file.name : '')) }) : { active: false, valid: true, card: null, error: '', accent: '', spoiler: false, image: '' };
    if (cardCheck.active && !cardCheck.valid) {
      setNotice(cardCheck.error, 'bad');
      return;
    }
    const runToken = apiState.token;
    const runChannelId = apiState.channelId;
    const runWebhookUrl = apiState.webhookUrl;
    const runWebhookName = apiState.webhookUsername;
    const runWebhookAvatar = apiState.webhookAvatar;
    const runWebhookThreadName = apiState.webhookThreadName;
    const runWebhookTags = C.parseTagIds ? C.parseTagIds(apiState.webhookTags) : [];
    let startLabel = channelLabel;
    const origin = apiOrigin();
    // The live check is a network round trip. Show STARTING at once so the old
    // DONE from the last run is gone, and so a click on Stop during the check
    // wins: stop() bumps the token, and the check result is dropped.
    const checkState = state;
    const checkToken = token;
    runMeta = null;
    let targets;
    let names = {};
    let primary = null;
    if (!webhook) {
      // Channel rotation: the primary channel plus the extra IDs in the field.
      // The run keeps its own copy so an edit mid-run cannot retarget a send.
      targets = C.targetList
        ? C.targetList(runChannelId, apiState.extraChannels)
        : [API.channelId(runChannelId)];
      if (!targets.length) targets.push(API.channelId(runChannelId));
      if (frozen.replyTo && targets.length > 1) {
        setNotice('Reply to message needs one channel. Clear extra channels or the reply ID.', 'bad');
        return;
      }
      runTargets = targets;
      if (apiChannel && apiChannel.ok) names[API.channelId(runChannelId)] = apiChannel;
      targetInfo = { ...names };
      if (!frozen.dryRun) {
        setState('waiting');
        const info = await API.verifyChannel({
          channelId: runChannelId,
          token: runToken,
          channel: apiChannel,
          origin,
        });
        if (token !== checkToken) return;
        if (!info.ok) {
          setState(checkState);
          setNotice(info.error, 'bad');
          refs.apiName.textContent = info.error;
          refs.apiName.className = 'api-name bad';
          return;
        }
        if (!(await waitIfPaused(checkToken))) return;
        names[info.id] = info;
        targetInfo[info.id] = info;
        if (apiState.channelId === runChannelId) {
          apiChannel = info;
          paintApi();
        }
        const blocked = API.channelBlock ? API.channelBlock(info) : (info.direct ? 'Direct messages are blocked.' : '');
        if (!blocked) rememberChannel({ id: info.id, name: info.name });
        const slowWarn = C.slowmodeWarning ? C.slowmodeWarning(info.slowmode, frozen) : '';
        if (slowWarn) logEntry('warn', API.target({ channelId: info.id, name: info.name }) + ' · ' + slowWarn);
        if (blocked) {
          setState(checkState);
          setNotice(blocked, 'bad');
          refs.apiName.textContent = blocked;
          refs.apiName.className = 'api-name bad';
          return;
        }
        // Every extra channel in the rotation is read once before the first
        // send, so a channel that cannot be posted to stops the run up front
        // instead of failing a send half way through the queue.
        for (const id of targets.slice(1)) {
          const extra = await API.verifyChannel({ channelId: id, token: runToken, origin });
          if (token !== checkToken) return;
          const extraBlocked = extra.ok
            ? (API.channelBlock ? API.channelBlock(extra) : (extra.direct ? 'Direct messages are blocked.' : ''))
            : '';
          if (!extra.ok || extraBlocked) {
            setState(checkState);
            const message = extraBlocked || extra.error;
            const shown = API.target({ channelId: id, name: extra.name }) + ' · ' + message;
            setNotice(shown, 'bad');
            refs.apiName.textContent = shown;
            refs.apiName.className = 'api-name bad';
            return;
          }
          if (!(await waitIfPaused(checkToken))) return;
          names[id] = extra;
          targetInfo[id] = extra;
          const extraWarn = C.slowmodeWarning ? C.slowmodeWarning(extra.slowmode, frozen) : '';
          if (extraWarn) logEntry('warn', API.target({ channelId: id, name: extra.name }) + ' · ' + extraWarn);
        }
      }
      primary = names[API.channelId(runChannelId)] || names[runChannelId] || null;
    } else {
      targets = ['webhook'];
      runTargets = targets.slice();
      targetInfo = {};
      if (!frozen.dryRun) {
        setState('waiting');
        const info = await API.webhookInfo({ webhookUrl: runWebhookUrl, origin });
        if (token !== checkToken) return;
        if (!info.ok) {
          setState(checkState);
          setNotice(info.error, 'bad');
          refs.apiName.textContent = info.error;
          refs.apiName.className = 'api-name bad';
          return;
        }
        if (!(await waitIfPaused(checkToken))) return;
        webhookInfo = info;
        paintApi();
      }
      startLabel = webhookLabel();
    }
    let built;
    try {
      built = C.buildQueue(frozen);
    } catch (error) {
      setNotice(error.message, 'bad');
      return;
    }
    if (!built.length) {
      setNotice('Add at least one message.', 'bad');
      return;
    }
    queue = built;
    runViaApi = true;
    if (webhook) runKey = API.webhookRunKey(runWebhookUrl);
    else runKey = API.runKeyFor ? API.runKeyFor(runTargets) : 'api:' + API.channelId(runChannelId);
    runMeta = {
      dryRun: frozen.dryRun,
      paceMode: frozen.paceMode,
      pinMessage: frozen.pinMessage === true,
      deleteAfter: frozen.deleteAfter,
      attachments: attachmentFiles.slice(),
      fileAlts: attachmentAlts.slice(),
      fileSpoilers: attachmentSpoilers.slice(),
      poll: pollCheck.poll,
      pollAnswers: pollCheck.poll ? pollCheck.answers : 0,
      embed: embedCheck.embed,
      buttons: buttonsCheck.buttons,
      stickers: stickerCheck.ids,
      theme: themeCheck.theme,
      themeColors: themeCheck.count,
      card: cardCheck.card,
      cardAccent: cardCheck.accent,
      cardSpoiler: cardCheck.spoiler,
      embedTitle: embedCheck.title,
      embedColor: embedCheck.color,
      repeat: frozen.repeat,
      maxSends: frozen.maxSends,
      channel: (primary && primary.name ? '#' + primary.name : startLabel)
        + (targets.length > 1 ? ' + ' + (targets.length - 1) + ' more' : ''),
      targets: targets.slice(),
      names: { ...names },
      token: runToken,
      mode: webhook ? 'webhook' : 'token',
      webhookUrl: runWebhookUrl,
      webhookName: runWebhookName,
      webhookAvatar: runWebhookAvatar,
      webhookThreadName: runWebhookThreadName,
      webhookTags: runWebhookTags,
      webhookLabel: startLabel,
    };
    hideReceipt();
    sent = 0;
    runPinned = 0;
    sentByChannel = {};
    stormPeak = 0;
    runSendTimes = [];
    rateBucket = null;
    rateBuckets = {};
    runErrors = {};
    failed = 0;
    failedLines = [];
    runSentMessages = [];
    index = 0;
    runTurn = 0;
    lineStates = new Map();
    paintBoard();
    token += 1;
    nextAt = 0;
    scheduledAt = 0;
    runStartedAt = Date.now();
    const target = frozen.startAt ? C.nextStartMs(nowMs(), frozen.startAt) : 0;
    if (target && target > nowMs()) {
      scheduledAt = target;
      setState('scheduled');
      logEntry('info', 'Start scheduled for ' + frozen.startAt + ' · in ' + C.formatCountdown(target - nowMs()) + '. ' + (frozen.dryRun ? 'Dry run.' : 'Live send.'));
      startClock();
      keepAwake();
      run(token, frozen, target);
      return;
    }
    // A Pause during the channel check holds here until Resume. Stop still
    // wins because it bumps the token.
    if (!(await waitIfPaused(token))) return;
    setState('waiting');
    logEntry('info', 'Run started. ' + (webhook ? startLabel : API.target({ channelId: runChannelId, name: primary && primary.name }))
      + (targets.length > 1 ? ' · rotates over ' + targets.length + ' channels' : '')
      + ' · ' + queue.length + ' in queue. ' + (frozen.dryRun ? 'Dry run.' : 'Live send.'));
    startClock();
    keepAwake();
    run(token, frozen);
  }

  function wait(ms, id) {
    const end = nowMs() + ms;
    nextAt = end;
    return new Promise((resolve) => {
      if (!clock && !clockFallback) startClock();
      clockWaiters.add({ end, id, resolve });
    });
  }

  // A pause can land while the loop waits on a retry or a rate limit. The wait
  // resolves on the clock, so the loop must hold here until Resume instead of
  // returning: a returned loop left the panel on `paused` with no worker, and
  // Start stayed blocked. Stop still wins because it bumps the token.
  async function holdUntilRunning(id) {
    while (id === token && state === 'paused') await sleep(150);
    return id === token && state === 'running';
  }

  // A Pause during the channel check must hold the start until Resume. Stop
  // still wins because it bumps the token.
  async function waitIfPaused(id) {
    while (id === token && state === 'paused') await sleep(150);
    return id === token;
  }

  function appendBatch(cfg) {
    const size = Math.max(1, Math.min(cfg.maxSends, C.LIMITS.rageCap));
    const cycles = Math.max(1, Math.ceil(size / Math.max(1, cfg.messages.length)));
    const batch = C.buildQueue({ ...cfg, repeat: cycles, maxSends: size });
    const offset = queue.length ? queue[queue.length - 1].cycle + 1 : 0;
    for (const item of batch) {
      queue.push({ ...item, cycle: item.cycle + offset, slot: queue.length });
    }
    return batch.length > 0;
  }

  async function run(id, frozen, scheduledTarget) {
    // The form stays editable during a run. Every send reads this frozen copy,
    // so a mid-run edit cannot turn a dry run into a live one.
    const cfg = frozen || C.snapshotConfig(config);
    // Round 90: limits depend on the pace. Rage bypasses the rate limit wait,
    // the repeat guard, the auto pause, the failed-send stop and the run cap.
    const limits = C.limitsFor(cfg.paceMode);
    // Rotation: each send moves to the next channel and wraps. The labels come
    // from the channel names read before the run, else the raw ID.
    const rotation = runMeta && runMeta.targets && runMeta.targets.length
      ? runMeta.targets.slice()
      : (runTargets.length ? runTargets.slice() : [API.channelId(apiState.channelId)]);
    const names = runMeta ? { ...runMeta.names } : { ...targetInfo };
    const sendToken = runMeta ? runMeta.token : apiState.token;
    const isWebhook = Boolean(runMeta && runMeta.mode === 'webhook');
    const webhookUrl = runMeta ? runMeta.webhookUrl || '' : '';
    const webhookName = runMeta ? runMeta.webhookName || '' : '';
    const webhookAvatar = runMeta ? runMeta.webhookAvatar || '' : '';
    const webhookThreadName = runMeta ? runMeta.webhookThreadName || '' : '';
    const webhookTags = runMeta && Array.isArray(runMeta.webhookTags) ? runMeta.webhookTags : [];
    const webhookLabel = runMeta && runMeta.webhookLabel ? runMeta.webhookLabel : 'webhook';
    const runFiles = runMeta && Array.isArray(runMeta.attachments) ? runMeta.attachments : attachmentFiles;
    const runPoll = runMeta && runMeta.poll ? runMeta.poll : null;
    const runEmbed = runMeta && runMeta.embed ? runMeta.embed : null;
    const runButtons = runMeta && Array.isArray(runMeta.buttons) ? runMeta.buttons : [];
    const runStickers = runMeta && Array.isArray(runMeta.stickers) ? runMeta.stickers : [];
    const runTheme = runMeta && runMeta.theme ? runMeta.theme : null;
    const runCard = runMeta && runMeta.card ? runMeta.card : null;
    const runFileAlts = runMeta && Array.isArray(runMeta.fileAlts) ? runMeta.fileAlts : [];
    const runFileSpoilers = runMeta && Array.isArray(runMeta.fileSpoilers) ? runMeta.fileSpoilers : [];
    let turn = 0;
    runTurn = 0;
    // One id per run. With the queue index it makes the nonce for each send,
    // so a retry of the same line reuses the nonce and Discord does not post
    // the message twice.
    const runId = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const labelFor = (channelId) => (isWebhook ? webhookLabel : API.target({ channelId, name: names[channelId] && names[channelId].name }));
    try {
      const endless = cfg.repeat === 0;
      let skippedRun = 0;
      let rateHits = 0;
      // A 429 wait already covers the retry_after; the next iteration must not
      // add a full nextGap on top before retrying the same line.
      let skipGap = false;
      // Runtime cap in minutes, measured from the moment the run really
      // starts, so a scheduled start or a start delay does not eat the cap.
      let stopAtMs = 0;
      const stopCap = () => {
        if (!stopAtMs || nowMs() < stopAtMs) return false;
        stop('Stopped after ' + cfg.stopAfter + ' min.');
        return true;
      };
      // Send window: outside the daily window the run holds on the clock with
      // the opening time in NEXT IN. The held time is added back to the run
      // time cap, so a forced wait does not spend the run's budget.
      const holdWindow = async () => {
        if (!cfg.windowFrom || !cfg.windowTo) return id === token;
        let heldFrom = 0;
        while (id === token && !C.inSendWindow(nowMs(), cfg.windowFrom, cfg.windowTo)) {
          const openAt = C.nextWindowOpen(nowMs(), cfg.windowFrom, cfg.windowTo);
          if (!openAt) break;
          const waitMs = Math.max(0, openAt - nowMs());
          if (state !== 'window') {
            const label = C.windowText(cfg.windowFrom, cfg.windowTo);
            setState('window');
            logEntry('info', 'Outside the send window (' + label + '). Waiting ' + C.formatCountdown(waitMs) + '.');
            setNotice('Outside the send window (' + label + '). Next open in ' + C.formatCountdown(waitMs) + '.');
          }
          if (!heldFrom) heldFrom = nowMs();
          const ok = await wait(waitMs, id);
          if (!ok) return false;
        }
        if (heldFrom && stopAtMs > 0) stopAtMs += Math.max(0, nowMs() - heldFrom);
        if (id !== token) return false;
        if (state === 'window') {
          setState('running');
          setNotice('');
        }
        return true;
      };
      if (scheduledTarget) {
        const waitMs = Math.max(0, scheduledTarget - nowMs());
        if (waitMs > 0) {
          const ok = await wait(waitMs, id);
          if (!ok) return;
        }
        if (id !== token) return;
        scheduledAt = 0;
        if (state !== 'scheduled') return;
        runStartedAt = Date.now();
        stopAtMs = C.stopDeadline(nowMs(), cfg.stopAfter);
        setState('running');
      }
      if (cfg.startDelay) {
        const ok = await wait(cfg.startDelay * 1000, id);
        if (!ok) return;
        // The wait ends while the panel still says STARTING. Move to RUNNING
        // before the hold check, or the run returns and stays on STARTING.
        if (state === 'waiting') setState('running');
        if (!(await holdUntilRunning(id))) return;
      }
      if (id !== token) return;
      setState('running');
      runStartedAt = Date.now();
      stopAtMs = C.stopDeadline(nowMs(), cfg.stopAfter);
      // Round 92: rage endless has no safety cap either (limits.unlimited).
      const sendCap = limits.unlimited && endless ? Number.POSITIVE_INFINITY : (endless ? C.LIMITS.infiniteCap : cfg.maxSends);
      while (id === token && (endless || index < queue.length) && sent < sendCap) {
        if (stopCap()) return;
        if (!(await holdWindow())) return;
        if (stopCap()) return;
        if (index >= queue.length) {
          if (!endless || !appendBatch(cfg)) break;
          paint();
        }
        if (index > 0 && !skipGap) {
          const gap = C.nextGap(cfg, index);
          // A long gap must not carry the run past the cap: wait only until
          // the deadline, then stop before the next send.
          const capped = stopAtMs ? Math.min(gap, Math.max(0, stopAtMs - nowMs())) : gap;
          if (capped > 0) {
            const ok = await wait(capped, id);
            if (!ok) return;
          }
          if (stopCap()) return;
          // The gap can carry the run past the window close, so the window is
          // checked again right before the send, not only at the top of the
          // loop: no message goes out outside the window.
          if (!(await holdWindow())) return;
        }
        skipGap = false;
        if (!(await holdUntilRunning(id))) return;
        const item = queue[index];
        const slot = Number.isFinite(item.line) ? item.line : index;
        // The rotation picks the channel before the template is filled, so
        // {channel} and {channelid} name the channel this send really lands on.
        const sendChannel = C.targetAt ? C.targetAt(rotation, turn) : (rotation[0] || API.channelId(apiState.channelId));
        const sendLabel = labelFor(sendChannel);
        // Round 109: when the last reply said the bucket is empty, wait for
        // its reset before the next send instead of firing into a 429. Rage
        // skips this wait, like every other rate-limit rule.
        if (!cfg.dryRun && limits.rateLimited) {
          const bucket = rateBuckets[sendChannel];
          const waitMs = C.bucketWaitMs ? C.bucketWaitMs(bucket, nowMs()) : 0;
          if (waitMs > 0) {
            const secs = Math.ceil(waitMs / 1000);
            logEntry('info', sendLabel + ' · bucket empty · wait ' + secs + 's');
            setNotice('Rate bucket empty. Waiting ' + secs + ' seconds before the next send.', '');
            const ok = await wait(waitMs, id);
            if (!ok) return;
            if (!(await holdUntilRunning(id))) return;
            rateBuckets[sendChannel] = {
              ...bucket,
              remaining: Math.max(1, Number(bucket.limit) || 1),
              resetAfter: 0,
              at: Date.now(),
            };
            paintBucket();
          }
        }
        const text = C.renderMessage(item.text, {
          index,
          total: queue.length,
          cycle: item.cycle,
          channel: sendLabel,
          channelId: sendChannel,
          variables: cfg.variables,
        });
        if (!C.normalizeText(text)) {
          failed += 1;
          setLineState(item.text, 'failed', slot);
          logEntry('err', 'Empty message skipped.');
          index += 1;
          paint();
          continue;
        }
        // A line that grows past 2000 chars after render (variables, channel
        // names) would fail with a 400. Skip it here with a clear log line.
        if (text.length > C.LIMITS.maxLength) {
          failed += 1;
          noteError('other');
          failedLines.push(item.text);
          setLineState(item.text, 'failed', slot);
          setNotice('A message is over 2000 characters after render. It was skipped.', 'bad');
          logEntry('err', sendLabel + ' · over 2000 chars after render · skipped');
          index += 1;
          turn += 1;
          runTurn = turn;
          paint();
          continue;
        }
        const guardKey = C.repeatKey(sendChannel, C.normalizeText(text));
        // The repeat guard is a live-run rule: a dry run neither reads nor
        // writes the recent send map, and turning the switch off restores
        // the old behaviour where repeated lines go out again.
        if (!cfg.dryRun && limits.repeatGuard && cfg.skipRepeats && C.isRecentRepeat(repeatLog, guardKey, nowMs(), C.REPEAT_WINDOW_MS)) {
          skippedRun += 1;
          setLineState(item.text, 'skipped repeat', slot);
          logEntry('info', sendLabel + ' · skipped repeat · ' + text);
          index += 1;
          paint();
          if (endless && skippedRun >= cfg.messages.length) {
            stop('Skipped repeats inside ' + Math.round(C.REPEAT_WINDOW_MS / 1000) + ' s.');
            return;
          }
          continue;
        }
        skippedRun = 0;
        setLineState(item.text, 'sending', slot);
        let result;
        let attempt = 0;
        while (true) {
          try {
            result = await options.send(text, cfg, runKey, {
              channelId: sendChannel,
              token: sendToken,
              nonce: C.sendNonce(runId, index),
              poll: runPoll,
              embed: runEmbed,
              components: runButtons.slice(),
              stickerIds: runStickers.slice(),
              theme: runTheme,
              card: runCard,
              files: runFiles.slice(),
              fileAlts: runFileAlts.slice(),
              fileSpoilers: runFileSpoilers.slice(),
              webhookUrl: isWebhook ? webhookUrl : '',
              username: isWebhook ? webhookName : '',
              avatarUrl: isWebhook ? webhookAvatar : '',
              threadName: isWebhook ? webhookThreadName : '',
              appliedTags: isWebhook ? webhookTags : [],
            });
          } catch (error) {
            result = { ok: false, kind: 'other', error: error.message || 'Send failed.' };
          }
          if (!result || result.ok || result.rateLimited) break;
          // Only a retryable reply (5xx, 408, network) gets another try. A 400
          // or 404 will not fix itself, so it fails at once with the reason.
          if (!result.retryable) break;
          // Round 99: a captcha is not retried here; the loop pauses instead.
          if (result.kind === '401' || result.kind === '403' || result.kind === 'captcha') break;
          if (attempt >= 2) break;
          attempt += 1;
          // Round 94: a 5xx Retry-After header, when present, sets the wait (cap
          // 10 s); otherwise the backoff doubles 0.8 s → 1.6 s.
          const hint = result.serverError ? Math.min(10000, Math.round((Number(result.retryAfter) || 0) * 1000)) : 0;
          const retryMs = hint > 0 ? hint : 800 * attempt;
          logEntry('warn', sendLabel + ' · retry ' + attempt + (result.serverError ? ' (5xx)' : result.network ? ' (network)' : '') + ' in ' + Math.ceil(retryMs / 1000) + 's');
          setNotice('Send failed. Retrying in ' + Math.ceil(retryMs / 1000) + ' second' + (retryMs > 1000 ? 's.' : '.'), 'bad');
          const ready = await wait(retryMs, id);
          if (!ready) return;
          if (!(await holdUntilRunning(id))) return;
        }
        if (id !== token) return;
        if (result && result.ok) {
          index += 1;
          sent += 1;
          turn += 1;
          runTurn = turn;
          if (!result.dry) sentByChannel[sendLabel] = (sentByChannel[sendLabel] || 0) + 1;
          rateHits = 0;
          // Round 95: the reply headers carry the channel bucket; show it.
          if (!result.dry && result.rate) {
            rateBucket = {
              limit: result.rate.limit,
              remaining: result.rate.remaining,
              resetAfter: result.rate.resetAfter,
              at: Date.now(),
            };
            rateBuckets[sendChannel] = rateBucket;
            paintBucket();
          }
          if (!result.dry) {
            repeatLog = C.rememberRepeat(repeatLog, guardKey, nowMs(), C.REPEAT_WINDOW_MS);
            saveJson(STORE_REPEATS, repeatLog);
          }
          recordSend();
          setNotice('');
          setLineState(item.text, result.dry ? 'dry' : 'sent', slot);
          logEntry('ok', sendLabel + ' · ' + (result.dry ? 'dry run' : 'sent') + ' · ' + text);
          // Round 110: publish announcement. Only an announcement channel can
          // crosspost. A publish failure is a warning; the send still counts.
          if (!result.dry && cfg.crosspost && result.id) {
            if (!isWebhook) {
              const target = targetInfo[sendChannel]
                || (sendChannel === API.channelId(apiState.channelId) ? apiChannel : null);
              if (target && target.type === 5) {
                const posted = await API.crosspostMessage({
                  channelId: sendChannel,
                  messageId: result.id,
                  token: sendToken,
                  origin: apiOrigin(),
                });
                if (id !== token) return;
                if (posted.ok) {
                  logEntry('ok', sendLabel + ' · published · ' + text);
                } else {
                  logEntry('warn', sendLabel + ' · publish failed: ' + posted.error);
                }
              }
            }
          }
          // Round 113: react after send. A reaction failure is a warning; the
          // send still counts.
          if (!result.dry && cfg.reactWith && result.id) {
            if (!isWebhook) {
              const reacted = await API.addReaction({
                channelId: sendChannel,
                messageId: result.id,
                token: sendToken,
                emoji: cfg.reactWith,
                origin: apiOrigin(),
              });
              if (id !== token) return;
              if (reacted.ok) {
                logEntry('ok', sendLabel + ' · reacted ' + cfg.reactWith + ' · ' + text);
              } else {
                logEntry('warn', sendLabel + ' · reaction failed: ' + reacted.error);
              }
            }
          }
          // Round 121: pin after send. A pin failure is a warning; the send
          // still counts. Only token mode reaches this block.
          if (!result.dry && cfg.pinMessage && result.id && !isWebhook) {
            const pinned = await API.pinMessage({
              channelId: sendChannel,
              messageId: result.id,
              token: sendToken,
              origin: apiOrigin(),
            });
            if (id !== token) return;
            if (pinned.ok) {
              runPinned += 1;
              logEntry('ok', sendLabel + ' · pinned · ' + text);
            } else {
              logEntry('warn', sendLabel + ' · pin failed: ' + pinned.error);
            }
          }
          // Round 111: keep the message ID for delete sent and delete after.
          if (!result.dry && result.id) {
            const sentEntry = {
              channelId: sendChannel,
              messageId: result.id,
              label: sendLabel,
              text,
              webhookUrl: isWebhook ? webhookUrl : '',
            };
            runSentMessages.push(sentEntry);
            if (cfg.deleteAfter > 0) scheduleDelete(sentEntry, cfg.deleteAfter * 1000, sendToken);
          }
          // Auto pause: stop at a round number of sends while more work is
          // left, then hold here until Resume (or Stop, which bumps token).
          const moreLeft = sent < sendCap && (endless || index < queue.length);
          if (limits.autoPause && cfg.autoPauseEvery > 0 && moreLeft && sent % cfg.autoPauseEvery === 0) {
            setState('paused');
            setNotice('Paused after ' + sent + ' sends. Press Resume.', '');
            logEntry('info', 'Auto pause after ' + sent + ' sends.');
            paint();
            if (!(await holdUntilRunning(id))) return;
            setNotice('');
          }
        } else if (result && result.rateLimited && !limits.rateLimited) {
          // Rage: no rate limit wait and no 'paused by rate limit' notice. Fire
          // the next try at once; after a long 429 streak move to the next line
          // instead of spinning forever.
          rateHits += 1;
          if (rateHits <= 20) {
            logEntry('warn', sendLabel + ' · 429' + (result.global ? ' global' : '') + ' · rage retries at once');
            continue;
          }
          rateHits = 0;
          failed += 1;
          noteError('429');
          failedLines.push(item.text);
          setLineState(item.text, 'failed', slot);
          index += 1;
          turn += 1;
          runTurn = turn;
          logEntry('err', sendLabel + ' · 429 streak, next line');
        } else if (result && result.rateLimited) {
          const seconds = Math.max(1, Math.ceil(Number(result.retryAfter) || 1));
          const globalLimit = Boolean(result.global);
          noteError('429');
          logEntry('warn', sendLabel + ' · 429' + (globalLimit ? ' global' : '') + ' · wait ' + seconds + 's');
          // Round 95: a 429 means the bucket is empty until the reset. A
          // global 429 names the global limit instead of the channel bucket.
          rateBucket = {
            limit: rateBucket ? rateBucket.limit : 5,
            remaining: 0,
            resetAfter: seconds,
            at: Date.now(),
            global: globalLimit,
          };
          rateBuckets[sendChannel] = rateBucket;
          paintRate();
          setNotice((globalLimit ? 'Discord global rate limit.' : 'Discord rate limit.')
            + ' Waiting ' + seconds + ' seconds before the next try.', 'bad');
          paint();
          const ok = await wait(API.retryDelayMs(result), id);
          if (!ok) return;
          skipGap = true;
          continue;
        } else {
          const kind = (result && result.kind) || 'other';
          // Round 94: an expired token pauses the run instead of burning every
          // remaining line as failed. Update the token in Advanced and Resume.
          // Round 99: a captcha challenge pauses the run before the line is
          // counted as failed; solve it in Discord and Resume to retry it.
          if (kind === 'captcha') {
            noteError('captcha');
            logEntry('err', sendLabel + ' · captcha required · run paused until you solve it in Discord');
            setState('paused');
            setNotice('Discord asked for a captcha. Solve it in Discord, then press Resume.', 'bad');
            paint();
            if (!(await holdUntilRunning(id))) return;
            setNotice('');
            paint();
            continue;
          }
          if (kind === '401') {
            noteError('401');
            logEntry('err', sendLabel + ' · 401 token expired · run paused until the token is updated');
            setState('paused');
            setNotice('Token expired or invalid. Update the token in Advanced, then press Resume.', 'bad');
            paint();
            if (!(await holdUntilRunning(id))) return;
            setNotice('');
            paint();
            continue;
          }
          failed += 1;
          noteError(kind);
          failedLines.push(item.text);
          setLineState(item.text, 'failed', slot);
          const label = kind === '401'
            ? '401 token expired'
            : kind === '403'
              ? '403 no permission'
              : kind === '5xx'
                ? '5xx server error'
                : kind === 'network'
                  ? 'network error'
                  : 'other';
          const errorText = (result && result.error) || 'Send failed.';
          rememberError(errorText);
          setNotice(errorText, 'bad');
          logEntry('err', sendLabel + ' · ' + label + ' · ' + errorText);
          // A failed line is spent: the run moves to the next one instead of
          // hammering the same message until the fail-limit stop.
          index += 1;
          turn += 1;
          runTurn = turn;
          if (limits.failStop && failed >= cfg.failLimit) {
            stop('Stopped after ' + cfg.failLimit + ' failed sends.');
            return;
          }
        }
        paint();
      }
      if (id === token) {
        if (endless && !limits.unlimited && sent >= C.LIMITS.infiniteCap) stop('Safety cap reached (' + C.LIMITS.infiniteCap + ' sends).');
        else if (index >= queue.length) stop();
        else if (sent >= cfg.maxSends) stop('Run limit reached.');
        else stop();
      }
    } catch (error) {
      rememberError(error.message || 'Run stopped.');
      logEntry('err', error.message || 'Run stopped.');
      token += 1;
      nextAt = 0;
      scheduledAt = 0;
      clearLineState('sending');
      paintBoard();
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
    if (state === 'running' || state === 'waiting' || state === 'window') {
      setState('paused');
      logEntry('info', 'Paused.');
    } else if (state === 'paused') {
      setState('running');
      logEntry('info', 'Resumed.');
    }
  }

  function onVisibility() {
    // The worker clock owns the schedule. A hidden tab must not pause the run.
    if (document.hidden) {
      logEntry('info', 'Tab hidden. The worker clock keeps the run.');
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

  // Round 105: undo for queue edits. Every panel action that changes the
  // composer saves the text from before it. Typing in the box clears the
  // list, so undo never puts old text over a newer edit. This tab only.
  function paintUndo() {
    const button = refs.undoQueue;
    if (!button) return;
    const last = queueUndo[queueUndo.length - 1];
    button.hidden = !last;
    if (last) {
      const label = 'Undo ' + last.label;
      button.title = label;
      button.setAttribute('aria-label', label);
    }
  }

  function pushQueueUndo(label) {
    queueUndo.push({ text: field('messages').value, label });
    if (queueUndo.length > QUEUE_UNDO_MAX) queueUndo.shift();
    paintUndo();
  }

  function clearQueueUndo() {
    if (!queueUndo.length) return;
    queueUndo = [];
    paintUndo();
  }

  function writeQueueText(text) {
    const area = field('messages');
    queueEditFromPanel = true;
    area.value = text;
    try {
      area.dispatchEvent(new Event('input', { bubbles: true }));
    } finally {
      queueEditFromPanel = false;
    }
  }

  function undoQueue() {
    const entry = queueUndo.pop();
    if (!entry) {
      setNotice('Nothing to undo.');
      return;
    }
    writeQueueText(entry.text);
    setNotice('Undid ' + entry.label + '.');
    paintUndo();
    if (queueUndo.length && refs.undoQueue) refs.undoQueue.focus();
    else field('messages').focus();
  }

  // Round 105: find and replace in the queue box. The row opens from the
  // queue tools, counts hits as you type and replaces every hit in one click.
  function updateReplaceHint() {
    const find = refs.replaceFind ? refs.replaceFind.value : '';
    const button = refs.replaceAllButton;
    if (!find) {
      if (refs.replaceHint) refs.replaceHint.textContent = 'type to find';
      if (button) button.disabled = true;
      return;
    }
    const count = C.countMatches
      ? C.countMatches(field('messages').value, find, { caseSensitive: replaceCaseSensitive })
      : { hits: 0, lines: 0 };
    if (refs.replaceHint) {
      refs.replaceHint.textContent = count.hits
        ? count.hits + (count.hits === 1 ? ' hit' : ' hits') + ' in ' + count.lines + (count.lines === 1 ? ' line' : ' lines')
        : 'no matches';
    }
    if (button) button.disabled = !count.hits;
  }

  function toggleReplace(open) {
    if (!refs.replaceBox) return;
    const show = open === undefined ? refs.replaceBox.hidden : Boolean(open);
    refs.replaceBox.hidden = !show;
    if (refs.toggleReplace) refs.toggleReplace.setAttribute('aria-expanded', String(show));
    if (show) {
      if (refs.replaceFind) refs.replaceFind.focus();
      updateReplaceHint();
    } else if (refs.toggleReplace) refs.toggleReplace.focus();
  }

  function toggleReplaceCase() {
    replaceCaseSensitive = !replaceCaseSensitive;
    if (refs.replaceCaseButton) refs.replaceCaseButton.setAttribute('aria-pressed', String(replaceCaseSensitive));
    updateReplaceHint();
  }

  function replaceAllInQueue() {
    const find = refs.replaceFind ? refs.replaceFind.value : '';
    const withText = refs.replaceWith ? refs.replaceWith.value : '';
    if (!find) {
      setNotice('Type text to find.');
      return;
    }
    const result = C.replaceMessages(field('messages').value, find, withText, { caseSensitive: replaceCaseSensitive });
    if (result.error) {
      setNotice('Replace failed: ' + result.error, 'bad');
      return;
    }
    if (!result.hits) {
      setNotice('No matches.');
      return;
    }
    pushQueueUndo('replace all');
    writeQueueText(result.text);
    setNotice('Replaced ' + result.hits + ' in ' + result.lines + ' line' + (result.lines === 1 ? '' : 's') + '.');
    updateReplaceHint();
  }

  // Queue row remove: delete one parsed row from the composer and repaint the
  // board, next-up, repeats and budget. Focus lands on the next remove button
  // (or the textarea when the queue is empty) so the keyboard stays in place.
  function removeQueueRow(at) {
    const area = field('messages');
    const before = area.value;
    const next = C.removeMessage(before, at);
    if (next === before) return;
    pushQueueUndo('remove line');
    writeQueueText(next);
    const count = parsed().board.items.length;
    setNotice('Line ' + (at + 1) + ' removed.');
    const buttons = refs.queueBoard.querySelectorAll('[data-remove]');
    if (count && buttons.length) buttons[Math.min(at, buttons.length - 1)].focus();
    else area.focus();
  }

  // Move one queue row up (-1) or down (+1) from its row arrows. The composer
  // text is rebuilt from the parsed blocks, so fenced blocks stay whole; the
  // board, next up, preview and budget repaint through the same input event a
  // paste uses. Focus follows the moved line to its arrow when it still has
  // one, else to its remove button, so a second press works from the keyboard.
  function moveQueueRow(at, step) {
    const area = field('messages');
    const before = area.value;
    const next = C.moveMessage(before, at, step);
    if (next === before) return;
    pushQueueUndo('move line');
    writeQueueText(next);
    const to = at + step;
    setNotice('Line ' + (to + 1) + ' moved ' + (step < 0 ? 'up' : 'down') + '.');
    const moved = refs.queueBoard.querySelector('[data-move="' + to + '"][data-step="' + step + '"]')
      || refs.queueBoard.querySelector('[data-move="' + to + '"]')
      || refs.queueBoard.querySelector('[data-remove="' + to + '"]');
    if (moved) moved.focus();
    else area.focus();
  }

  // Clear queue: empty the composer in one click. The board, next up, preview
  // and budget repaint through the same input event a paste uses.
  function clearQueue() {
    const area = field('messages');
    if (!area.value.trim()) {
      setNotice('Queue is already empty.');
      return;
    }
    pushQueueUndo('clear queue');
    writeQueueText('');
    setNotice('Queue cleared.');
    area.focus();
  }

  // Dedupe queue: drop repeated lines from the composer, keeping the first
  // copy and fenced blocks whole. The board, next up and budget repaint
  // through the same input event a paste uses.
  function dedupeQueue() {
    const area = field('messages');
    const result = C.dedupeMessages(area.value);
    if (!result.removed) {
      setNotice('Every line is different.');
      return;
    }
    pushQueueUndo('dedupe queue');
    writeQueueText(result.text);
    setNotice('Removed ' + result.removed + ' duplicate line' + (result.removed === 1 ? '' : 's') + '.');
  }

  // Reverse queue: flip the order of the composer lines, keeping fenced blocks
  // whole. The board, next up and budget repaint through the same input event
  // a paste uses.
  function reverseQueue() {
    const area = field('messages');
    const result = C.reverseMessages(area.value);
    if (!result.reversed) {
      setNotice('Need at least two different lines to reverse.');
      return;
    }
    pushQueueUndo('reverse queue');
    writeQueueText(result.text);
    setNotice('Reversed ' + result.count + ' line' + (result.count === 1 ? '' : 's') + '.');
  }

  // Shuffle queue: random order of the composer lines, keeping fenced blocks
  // whole. The board, next up and budget repaint through the same input event
  // a paste uses, and undo puts the old order back.
  function shuffleQueue() {
    const area = field('messages');
    const result = C.shuffleMessages(area.value);
    if (!result.shuffled) {
      setNotice(result.count < 2 ? 'Need at least two lines to shuffle.' : 'Need at least two different lines to shuffle.');
      return;
    }
    pushQueueUndo('shuffle queue');
    writeQueueText(result.text);
    setNotice('Shuffled ' + result.count + ' lines.');
  }

  // Drop the lines the board flags as long (over 1800 characters). The button
  // only shows while such a line exists, and removing them repaints through
  // the same input event a paste uses.
  function dropLongQueue() {
    const area = field('messages');
    const result = C.dropLongMessages(area.value, C.LIMITS ? C.LIMITS.softLength : 1800);
    if (!result.removed) {
      setNotice('No lines over the long-line limit.');
      return;
    }
    pushQueueUndo('drop long lines');
    writeQueueText(result.text);
    setNotice('Removed ' + result.removed + ' long line' + (result.removed === 1 ? '' : 's') + '.');
  }

  // Split the lines that are over Discord's 2000-character limit into several
  // messages. Fenced blocks are closed and reopened around each piece; the
  // button only shows while a line is over the limit.
  function splitLongQueue() {
    const area = field('messages');
    const result = C.splitLongMessages(area.value, C.LIMITS ? C.LIMITS.maxLength : 2000);
    if (!result.split) {
      setNotice('No lines over 2000 characters.');
      return;
    }
    pushQueueUndo('split long lines');
    writeQueueText(result.text);
    const pieces = result.added + result.split;
    setNotice('Split ' + result.split + ' long line' + (result.split === 1 ? '' : 's') + ' into ' + pieces + ' messages.');
  }

  function exportQueue() {
    const board = parsed().board;
    if (board.error || !board.items.length) {
      setNotice(board.error || 'Add one message before exporting the queue.', 'bad');
      return;
    }
    const text = C.formatQueueFile(board.items.map((item) => item.text), 'txt');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'discord-spammer-queue.txt';
    link.style.display = 'none';
    shell.appendChild(link);
    link.click();
    setTimeout(() => { URL.revokeObjectURL(url); link.remove(); }, 1000);
    logEntry('info', 'Queue exported as ' + link.download + ' · ' + board.items.length + ' line' + (board.items.length === 1 ? '' : 's') + '.');
  }

  async function importQueueFile(file) {
    if (!file) return;
    try {
      const messages = C.parseQueueFile(file.name, await file.text());
      // Rebuild through the txt writer so a quoted CSV cell with a line break
      // goes back as one fenced message instead of splitting into two rows.
      pushQueueUndo('import queue');
      writeQueueText(C.formatQueueFile(messages, 'txt').replace(/\n$/, ''));
      hideReceipt();
      setNotice('Imported ' + messages.length + ' line' + (messages.length === 1 ? '' : 's') + ' from ' + file.name + '.');
      logEntry('info', 'Queue imported from ' + file.name + ' · ' + messages.length + ' line' + (messages.length === 1 ? '' : 's') + '.');
    } catch (error) {
      setNotice('Queue import failed: ' + error.message, 'bad');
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
      if (!raw || !Array.isArray(raw.messages)) throw new Error('The file has no messages.');
      const next = C.normalizeConfig(raw);
      next.dryRun = true;
      config = next;
      saveConfig();
      fillForm();
      paint();
      logEntry('info', 'Config imported from ' + file.name + '.');
      setNotice('Config imported from ' + file.name + '.');
    } catch (error) {
      setNotice('Import failed: ' + error.message, 'bad');
    }
  }

  function logFileName(now) {
    const d = now || new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return 'discord-spammer-log-' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
      + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.txt';
  }

  async function copyLog() {
    const text = C.formatLog(log);
    try {
      await navigator.clipboard.writeText(text);
      logEntry('info', 'Log copied.');
    } catch (_) {
      setNotice('Copy failed. Select the log text instead.', 'bad');
    }
  }

  // Export log writes the same lines Copy log puts on the clipboard: time,
  // kind and text. No config, no token. The browser pulls the file, so the
  // page does not ask for a download permission it does not have.
  function exportLog() {
    if (!log.length) {
      setNotice('Nothing to export yet. Run or check first.', 'bad');
      return;
    }
    const name = logFileName();
    // The export line is written before the snapshot so the file names itself.
    logEntry('info', 'Log exported as ' + name + '.');
    const text = C.formatLog(log) + '\n';
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.style.display = 'none';
    shell.appendChild(link);
    link.click();
    setTimeout(() => { URL.revokeObjectURL(url); link.remove(); }, 1000);
  }

  function insertToken(value) {
    const area = field('messages');
    const start = area.selectionStart == null ? area.value.length : area.selectionStart;
    const end = area.selectionEnd == null ? start : area.selectionEnd;
    area.setRangeText(value, start, end, 'end');
    area.focus();
    clearQueueUndo();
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

  // Round 86: message templates. The picker lists the saved templates, picking
  // one fills the messages box with its lines and saves config.template. Save
  // takes the current queue under a name; delete drops the active template and
  // keeps its lines in the box.
  function paintTemplates() {
    const pick = field('templatePick');
    const list = Array.isArray(config.templates) ? config.templates : [];
    const current = config.template || '';
    if (pick) {
      pick.textContent = '';
      const none = document.createElement('option');
      none.value = '';
      none.textContent = list.length ? 'no template (' + list.length + ' saved)' : 'no template';
      pick.appendChild(none);
      for (const tpl of list) {
        const opt = document.createElement('option');
        opt.value = tpl.name;
        opt.textContent = tpl.name + ' \u00b7 ' + tpl.lines.length;
        pick.appendChild(opt);
      }
      pick.value = current;
      if (pick.value !== current) pick.value = '';
    }
    if (refs.templateLine) refs.templateLine.textContent = C.templateLine(config).text;
  }

  function applyTemplate(name) {
    const tpl = C.templateFind(config.templates, name);
    if (!tpl) {
      config.template = '';
      saveConfig();
      paintTemplates();
      summary();
      paint();
      return;
    }
    const nextText = tpl.lines.join('\n');
    if (field('messages').value !== nextText) pushQueueUndo('load template');
    config.template = tpl.name;
    config.messages = tpl.lines.slice();
    field('messages').value = nextText;
    saveConfig();
    paintTemplates();
    summary();
    paint();
    setNotice('Template "' + tpl.name + '" fills the queue (' + tpl.lines.length + (tpl.lines.length === 1 ? ' line' : ' lines') + ').');
  }

  function saveTemplateFromQueue() {
    const lines = parsed().messages.slice();
    if (!lines.length) {
      setNotice('Add at least one message line before saving a template.', 'bad');
      return;
    }
    const input = field('templateName');
    const name = C.cleanTemplateName(input ? input.value : '');
    if (!name) {
      setNotice('Template not saved: type a name first.', 'bad');
      if (input) input.focus();
      return;
    }
    config.templates = C.saveTemplate(config.templates, name, lines);
    const saved = C.templateFind(config.templates, name);
    config.template = saved ? saved.name : '';
    config.messages = lines.slice();
    if (input) input.value = '';
    saveConfig();
    paintTemplates();
    summary();
    paint();
    setNotice('Template "' + config.template + '" saved \u00b7 ' + lines.length + (lines.length === 1 ? ' line' : ' lines') + '.');
  }

  function deleteTemplateFromQueue() {
    const pick = field('templatePick');
    const name = config.template || (pick ? pick.value : '');
    if (!name) {
      setNotice('Pick a template to delete.');
      return;
    }
    config.templates = C.removeTemplate(config.templates, name);
    config.template = '';
    saveConfig();
    paintTemplates();
    summary();
    paint();
    setNotice('Template "' + name + '" deleted. The queue keeps its lines.');
  }

  // Round 98: templates as a JSON file. Export downloads the cleaned list as
  // discord-spammer-templates.json (envelope with version, names and lines,
  // never a token). Import reads a picked file, cleans it with
  // core.parseTemplatesJson and merges every template under its name, so a
  // same-name template is replaced and the queue in the box stays untouched.
  function exportTemplates() {
    const list = C.normalizeTemplates(config.templates);
    if (!list.length) {
      setNotice('No templates to export yet.', 'bad');
      return;
    }
    const text = C.templatesJson(list);
    const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'discord-spammer-templates.json';
    link.style.display = 'none';
    shell.appendChild(link);
    link.click();
    setTimeout(() => { URL.revokeObjectURL(url); link.remove(); }, 1000);
    logEntry('info', 'Templates exported as ' + link.download + ' \u00b7 ' + list.length + (list.length === 1 ? ' template.' : ' templates.'));
    setNotice('Templates exported as ' + link.download + '.');
  }

  function importTemplatesFromFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const list = C.parseTemplatesJson(String(reader.result || ''));
      if (!list.length) {
        setNotice('No templates found in ' + file.name + '.', 'bad');
        return;
      }
      let merged = config.templates;
      for (const tpl of list) merged = C.saveTemplate(merged, tpl.name, tpl.lines);
      config.templates = merged;
      if (config.template && !templateMatches(config)) config.template = '';
      saveConfig();
      paintTemplates();
      summary();
      paint();
      const n = list.length;
      logEntry('info', 'Templates imported from ' + file.name + ' \u00b7 ' + n + (n === 1 ? ' template.' : ' templates.'));
      setNotice(n + (n === 1 ? ' template' : ' templates') + ' imported from ' + file.name + '.');
    };
    reader.onerror = () => setNotice('Could not read ' + file.name + '.', 'bad');
    reader.readAsText(file);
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
    clearQueueUndo();
    commitForm();
    setNotice('Added ' + item.name + ' to the message list.');
  }

  function sendRandomPresets() {
    if (!PRESETS || state === 'running' || state === 'waiting' || state === 'window' || state === 'paused' || state === 'scheduled') return;
    const items = C.shuffled(PRESETS.PRESETS, Math.random);
    config.mode = 'sequence';
    mode('sequence');
    clearQueueUndo();
    field('messages').value = items.map((item) => item.payload).join('\n');
    field('repeat').value = '1';
    field('maxSends').value = String(items.length);
    commitForm();
    setNotice('All presets are queued in random order.');
    start();
  }

  // The last good answer keeps the bar on screen and stops a burst of reloads
  // from asking GitHub again. A stale answer still gets one fresh check.
  function readUpdateCache() {
    try {
      return C.parseUpdateCache(localStorage.getItem(STORE_UPDATE));
    } catch (_) {
      return null;
    }
  }

  function writeUpdateCache(result) {
    try {
      const record = C.updateCacheRecord(result, Date.now());
      if (record) localStorage.setItem(STORE_UPDATE, JSON.stringify(record));
    } catch (_) {
      /* Private mode: the in-memory result still works. */
    }
  }

  function clearUpdateCache() {
    try {
      localStorage.removeItem(STORE_UPDATE);
    } catch (_) {
      /* Nothing saved. */
    }
  }

  function restoreUpdateCache() {
    const cached = readUpdateCache();
    if (!cached || !cached.newer || !C.isNewer(cached.latest, VERSION)) return null;
    if (!refs.updateBar) return null;
    updateInfo = cached;
    updateUrl = cached.downloadURL || cached.url || '';
    if (refs.updateVersion) refs.updateVersion.textContent = 'v' + cached.latest;
    if (refs.updateLink) refs.updateLink.href = updateUrl;
    if (refs.updateNote) refs.updateNote.textContent = cached.notes || 'Press Install to verify the SHA-256 and update.';
    if (refs.updateInstall) refs.updateInstall.disabled = false;
    refs.updateBar.hidden = false;
    return cached;
  }

  async function checkUpdate(manual) {
    if (!DOCTOR || !refs.updateBar) return null;
    const cached = readUpdateCache();
    if (!manual && cached && C.freshUpdate(cached, Date.now())) {
      updateCheckedAt = Date.now();
      if (cached.newer) restoreUpdateCache();
      return cached;
    }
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
    updateCheckedAt = Date.now();
    if (!result.ok) {
      if (manual) setNotice('Update check failed: ' + (result.error || 'network error.'), 'bad');
      return result;
    }
    if (!result.newer) {
      // Silence when there is no newer version: the bar closes again.
      clearUpdateCache();
      updateInfo = null;
      if (refs.updateBar) refs.updateBar.hidden = true;
      if (manual) setNotice('You are on the latest version (v' + VERSION + ').');
      return result;
    }
    writeUpdateCache(result);
    updateInfo = result;
    updateUrl = result.downloadURL || result.url;
    refs.updateVersion.textContent = 'v' + result.latest;
    refs.updateLink.href = updateUrl;
    refs.updateBar.hidden = false;
    // A short changelog names what changed. The install still belongs to
    // Tampermonkey: the note only reads the published file.
    if (refs.updateNote) {
      if (result.notes) {
        refs.updateNote.textContent = result.notes;
      } else {
        refs.updateNote.textContent = 'Press Install to verify the SHA-256 and update.';
        DOCTOR.updateText(C.CHANGELOG_URL, { GM: globalThis.GM || null, timeoutMs: 5000 })
          .then((text) => {
            // The offered version, not the newest heading: an older release with
            // no notes still falls back to the top entry.
            const notes = C.changelogForVersion(text, result.latest);
            if (notes) refs.updateNote.textContent = notes;
          })
          .catch(() => {
            /* The install line stays. */
          });
      }
    }
    if (refs.updateInstall) refs.updateInstall.disabled = false;
    if (manual) setNotice('Update available: v' + result.latest + '. Press Install to verify its SHA-256 and update.');
    return result;
  }

  // Install downloads the new script in Range chunks, checks its SHA-256 and
  // its version against the release, and only then opens the release asset in
  // a new tab. Tampermonkey catches the .user.js URL and shows its update
  // page. Nothing is cleared: settings and queue keep their keys.
  async function installUpdate() {
    if (!DOCTOR || !updateInfo || updateBusy) return null;
    if (typeof DOCTOR.downloadUpdate !== 'function') return null;
    updateBusy = true;
    if (refs.updateInstall) {
      refs.updateInstall.disabled = true;
      refs.updateInstall.textContent = 'Checking…';
    }
    try {
      if (refs.updateNote) refs.updateNote.textContent = 'Downloading the new script and checking its SHA-256…';
      const result = await DOCTOR.downloadUpdate(updateInfo, { GM: globalThis.GM || null, retries: 2, retryMs: 350 });
      if (!result.ok) {
        const reason = result.error || 'download failed';
        if (refs.updateNote) refs.updateNote.textContent = 'Update not applied: ' + reason + '. The Download link still works.';
        setNotice('Update not applied: ' + reason + '.', 'bad');
        logEntry('warn', 'Update not applied: ' + reason + '.');
        return result;
      }
      const short = result.sha256.slice(0, 12);
      const target = updateUrl || (updateInfo && (updateInfo.downloadURL || updateInfo.url)) || '';
      let opened = false;
      try {
        if (target) {
          // GM_openInTab opens a background tab without stealing focus. The
          // plain window.open stays as a fallback outside Tampermonkey.
          if (typeof GM_openInTab === 'function') {
            GM_openInTab(target, { active: false, insert: true, setParent: true });
            opened = true;
          } else {
            const win = window.open(target, '_blank');
            if (win) {
              try { win.opener = null; } catch (_) { /* Cross-origin window. */ }
              opened = true;
            }
          }
        }
      } catch (_) {
        opened = false;
      }
      if (refs.updateNote) {
        refs.updateNote.textContent = 'SHA-256 ' + short + ' verified. ' + (opened
          ? 'Tampermonkey opened the update page. Press Update to finish.'
          : 'Open the Download link to install it.') + ' Your settings and queue stay.';
      }
      logEntry('info', 'Update ' + (updateInfo.latest || '') + ' verified (SHA-256 ' + short + ') and opened in Tampermonkey.');
      setNotice(opened
        ? 'Update ' + updateInfo.latest + ' verified (SHA-256 ' + short + '). Press Update in Tampermonkey; your settings and queue stay.'
        : 'Update ' + updateInfo.latest + ' verified (SHA-256 ' + short + '). Open the Download link to install it.');
      return result;
    } finally {
      updateBusy = false;
      if (refs.updateInstall) {
        refs.updateInstall.disabled = false;
        refs.updateInstall.textContent = 'Install';
      }
    }
  }

  // Round 97: check on open (already scheduled below) and every 30 minutes
  // while the tab is visible; coming back to a stale tab checks again.
  function startUpdateWatch() {
    if (options.preview) return;
    if (updateTimer) clearInterval(updateTimer);
    updateTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      checkUpdate(false);
    }, UPDATE_WATCH_MS);
    window.addEventListener('visibilitychange', () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (Date.now() - updateCheckedAt >= UPDATE_WATCH_MS) checkUpdate(false);
    });
  }

  // Discord listens for keys on document. The panel sits in a shadow root, so
  // Discord sees the host as the target and cancels the key. Stop the key at
  // the panel shell before it leaves the shadow tree. Do not preventDefault:
  // the browser still types, deletes, selects and copies in the field.
  function panelFieldFrom(path) {
    const node = path && path[0];
    if (!node) return null;
    return node === field('apiChannel') || node === field('apiExtra')
      || node === field('apiToken') || node === field('apiWebhook')
      || node === field('webhookName') || node === field('webhookAvatar')
      || node === field('webhookThreadName') || node === field('webhookTags')
      || node === field('forwardMessage') || node === field('forwardChannel')
      || node === field('editMessageId') || node === field('editText')
      || node === field('editThreadId') || node === field('pinMessageId')
      || node === field('reactMessageId') || node === field('reactEmoji')
      || node === field('searchText') || node === field('searchAuthor')
      || node === field('webhookNewName')
      || node === field('threadFromMessage') || node === field('threadFromName')
      || node === field('channelEditName') || node === field('channelEditTopic')
      || node === field('channelEditSlow') || node === field('permsId')
      || node === field('memberLookupId')
      || node === field('roleNewName') || node === field('roleNewColor')
      || node === field('roleMemberUser') || node === field('roleMemberRole')
      || node === field('modUserId') || node === field('modReason')
      || node === field('inviteRoleIds') || node === field('inviteTargetUsers')
      || node === field('inviteCheckCode') || node === field('searchHost')
      || node === field('searchFile')
      || node === field('auditUserId') || node === field('bulkBanIds')
      || node === field('bulkBanSeconds') || node === field('pruneDays')
      || node === field('pruneRoles') || node === field('eventName')
      || node === field('eventDesc') || node === field('eventStart')
      || node === field('eventEnd') || node === field('eventChannel')
      || node === field('eventLocation')
      || node === field('autoModName') || node === field('autoModKeywords')
      || node === field('autoModRegex') || node === field('autoModAllow')
      || node === field('autoModMention') || node === field('autoModAlertChannel')
      || node === field('autoModMinutes') || node === field('autoModMessage')
      || node === field('autoModExemptRoles') || node === field('autoModExemptChannels')
      || node === field('channelNewName') || node === field('channelNewTopic')
      || node === field('channelNewParent') || node === field('channelNewSlow')
      || node === field('channelNewUserLimit') || node === field('channelDeleteId')
      || node === field('channelDeleteReason') || node === field('soundName')
      || node === field('soundVolume') || node === field('soundEmoji')
      || node === field('welcomeDesc') || node === field('welcomeChannels')
      || node === field('welcomeEnabled')
      || node === field('serverName') || node === field('serverDesc')
      || node === field('serverVerification') || node === field('serverNotifications')
      || node === field('serverFilter') || node === field('serverAfkTimeout')
      || node === field('serverAfkChannel') || node === field('serverSystemChannel')
      || node === field('serverRulesChannel') || node === field('serverUpdatesChannel')
      || node === field('serverSafetyChannel') || node === field('serverReason')
      || node === field('serverBoostBar') || node === field('incidentInvites')
      || node === field('incidentDms') || node === field('widgetEnabled')
      || node === field('widgetChannel') || node === field('widgetStyle')
      || node === field('onboardingEnabled') || node === field('onboardingMode')
      || node === field('onboardingChannels') || node === field('integrationReason')
      || node === field('stageChannel') || node === field('stageTopic')
      || node === field('stagePrivacy') || node === field('stageEvent')
      || node === field('stageReason') || node === field('stageNotify')
      || node === field('voiceChannel') || node === field('voiceStatus')
      || node === field('roleEditId') || node === field('roleEditName')
      || node === field('roleEditColor') || node === field('roleEditPerms')
      || node === field('roleEditHoist') || node === field('roleEditMentionable')
      || node === field('memberEditUser') || node === field('memberEditNick')
      || node === field('memberEditChannel') || node === field('memberEditReason')
      || node === field('memberEditMute') || node === field('memberEditDeaf')
      || node === field('overwriteChannel') || node === field('overwriteTarget')
      || node === field('overwriteType') || node === field('overwriteReason')
      || node === field('overwriteAllow') || node === field('overwriteDeny')
      || node === field('channelMovePosition') || node === field('channelMoveParent')
      || node === field('channelMoveLock') || node === field('channelFollowTarget')
      || node === field('emName') || node === field('emRoles') || node === field('emReason')
      || node === field('emId') || node === field('emEditName') || node === field('emEditRoles')
      || node === field('stkName') || node === field('stkTags') || node === field('stkDesc')
      || node === field('stkReason') || node === field('stkId') || node === field('stkEditName')
      || node === field('stkEditTags') || node === field('stkEditDesc') || node === field('stkPackId')
      || node === field('tplName') || node === field('tplDesc') || node === field('tplCode')
      || node === field('tplEditName') || node === field('tplEditDesc')
      || node === field('dmUserId') || node === field('typingChannel') || node === field('userLookupId')
      || node === field('myMemberNick') || node === field('myMemberBio') || node === field('myMemberReason')
      || node === field('profileUsername') || node === field('foldFilter')
      || node === field('channelEditBitrate') || node === field('channelEditUserLimit')
      || node === field('channelEditRegion') || node === field('channelEditArchive')
      || node === field('channelEditThreadSlow') || node === field('channelEditSort')
      || node === field('channelEditLayout') || node === field('channelEditReaction')
      || node === field('channelEditTags') || node === field('channelEditReason')
      || node === field('pollMessageId') || node === field('pollVoterAfter')
      || node === field('soundSendChannel') || node === field('soundSendId')
      || node === field('soundSendGuild') || node === field('soundEditId')
      || node === field('soundEditName') || node === field('soundEditEmoji')
      || node === field('soundEditReason') || node === field('voiceStateUser')
      || node === field('voiceStateChannel') || node === field('inviteTargetCode')
      || node === field('inviteTargetUser') || node === field('inviteTargetBulk')
      || node === field('roleNewEmoji') || node === field('roleEditEmoji')
      || node === field('eventEditId') || node === field('eventEditName') || node === field('eventEditDesc')
      || node === field('eventEditStart') || node === field('eventEditEnd') || node === field('eventEditType')
      || node === field('eventEditChannel') || node === field('eventEditLocation') || node === field('eventEditReason')
      || node === field('autoModEditId') || node === field('autoModEditName') || node === field('autoModEditAction')
      || node === field('autoModEditPreset') || node === field('autoModEditKeywords') || node === field('autoModEditRegex')
      || node === field('autoModEditAllow') || node === field('autoModEditMention') || node === field('autoModEditAlertChannel')
      || node === field('autoModEditMinutes') || node === field('autoModEditMessage') || node === field('autoModEditExemptRoles')
      || node === field('autoModEditExemptChannels') || node === field('autoModEditEnabled') || node === field('autoModEditReason')
      || node === field('webhookEditId') || node === field('webhookEditName') || node === field('webhookEditChannel')
      || node === field('webhookEditReason')
      || node === field('messages')
      || node === field('variables') || node === field('channelPickFilter')
      ? node
      : null;
  }

  function syncFieldInput(input) {
    if (input.id === 'channelPickFilter') {
      paintChannelPicker();
      return;
    }
    if (input.id === 'forwardMessage' || input.id === 'forwardChannel') {
      paintForwardHint();
      return;
    }
    if (input.id === 'editMessageId') {
      if (editLoadedId && input.value.trim() !== editLoadedId) {
        editAttachments = [];
        editLoadedId = '';
        paintEditFiles();
      }
      paintEditHint();
      return;
    }
    if (input.id === 'editText' || input.id === 'editThreadId') {
      paintEditHint();
      return;
    }
    if (input.id === 'pinMessageId') {
      paintPinHint();
      return;
    }
    if (input.id === 'reactMessageId' || input.id === 'reactEmoji') {
      paintReactionHint();
      return;
    }
    if (input.id === 'searchText' || input.id === 'searchAuthor' || input.id === 'searchHas' || input.id === 'searchSort' || input.id === 'searchWhole' || input.id === 'searchEveryone' || input.id === 'searchNsfw' || input.id === 'searchHost' || input.id === 'searchFile') {
      paintSearchHint();
      return;
    }
    if (input.id === 'webhookNewName') {
      paintWebhooksHint();
      return;
    }
    if (input.id === 'threadFromMessage' || input.id === 'threadFromName') {
      paintThreadToolHint();
      return;
    }
    if (input.id === 'foldFilter') {
      paintFoldFilter();
      return;
    }
    if (input.id === 'profileUsername') {
      paintProfileHint();
      return;
    }
    if (input.id === 'channelEditName' || input.id === 'channelEditTopic' || input.id === 'channelEditSlow' || input.id === 'channelEditNsfw' || input.id === 'channelEditBitrate' || input.id === 'channelEditUserLimit' || input.id === 'channelEditRegion' || input.id === 'channelEditArchive' || input.id === 'channelEditThreadSlow' || input.id === 'channelEditSort' || input.id === 'channelEditLayout' || input.id === 'channelEditReaction' || input.id === 'channelEditTags') {
      paintChannelEditHint();
      return;
    }
    if (input.id === 'permsTarget' || input.id === 'permsScope' || input.id === 'permsId') {
      paintPermissionsHint();
      return;
    }
    if (input.id === 'modAction' || input.id === 'modUserId' || input.id === 'modMinutes' || input.id === 'modDeleteSeconds') {
      paintModHint();
      return;
    }
    if (input.id === 'auditAction' || input.id === 'auditUserId') {
      paintAuditHint();
      return;
    }
    if (input.id === 'eventName' || input.id === 'eventDesc' || input.id === 'eventStart' || input.id === 'eventEnd' || input.id === 'eventType' || input.id === 'eventChannel' || input.id === 'eventLocation') {
      paintEventsHint();
      return;
    }
    if (input.id === 'autoModName' || input.id === 'autoModTrigger' || input.id === 'autoModAction') {
      paintAutoModHint();
      return;
    }
    if (input.id === 'channelNewName' || input.id === 'channelNewType') {
      paintChannelsHint();
      return;
    }
    if (input.id === 'soundName') {
      paintSoundboardHint();
      return;
    }
    if (input.id === 'welcomeDesc' || input.id === 'welcomeChannels') {
      paintWelcomeHint();
      return;
    }
    if (input.id === 'welcomeEnabled') {
      welcomeEnabledTouched = true;
      return;
    }
    if (input.id === 'serverName') {
      paintServerHint();
      return;
    }
    if (input.id === 'widgetChannel') {
      paintWidgetHint();
      return;
    }
    if (input.id === 'onboardingEnabled' || input.id === 'onboardingMode') {
      paintOnboardingHint();
      return;
    }
    if (input.id === 'stageTopic' || input.id === 'stageChannel') {
      paintStageHint();
      return;
    }
    if (input.id === 'apiChannel' || input.id === 'apiToken' || input.id === 'apiExtra') {
      readApiFields();
      if (input.id !== 'apiExtra') apiChannel = null;
      if (input.id === 'apiChannel' && refs.channelPickRow) refs.channelPickRow.hidden = true;
      paintTokenAndApi();
      return;
    }
    if (input.id === 'apiWebhook' || input.id === 'webhookName' || input.id === 'webhookAvatar' || input.id === 'webhookThreadName' || input.id === 'webhookTags') {
      readApiFields();
      if (input.id === 'apiWebhook') {
        webhookInfo = null;
        webhookTagList = [];
        paintWebhookTags();
      }
      paintApi();
      paintReadiness();
      paintPreflight();
      return;
    }
    if (input.id === 'messages' && !queueEditFromPanel) clearQueueUndo();
    commitForm();
  }

  // Round 119: small markdown helpers above the message box. They wrap the
  // selected text or drop a placeholder that stays selected, then fire input
  // so the queue board and the saved draft update.
  function applyFormat(kind) {
    const area = field('messages');
    if (!area) return;
    const value = area.value;
    const start = area.selectionStart == null ? value.length : area.selectionStart;
    const end = area.selectionEnd == null ? start : area.selectionEnd;
    const selected = value.slice(start, end);
    let next = value;
    let selStart = start;
    let selEnd = end;
    if (kind === 'quote') {
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const lineEnd = value.indexOf('\n', end);
      const blockEnd = lineEnd === -1 ? value.length : lineEnd;
      const block = value.slice(lineStart, blockEnd);
      const quoted = block.split('\n').map((line) => (line.startsWith('> ') ? line : '> ' + line)).join('\n');
      next = value.slice(0, lineStart) + quoted + value.slice(blockEnd);
      selStart = lineStart;
      selEnd = lineStart + quoted.length;
    } else if (kind === 'link') {
      const text = selected || 'text';
      const url = 'https://';
      next = value.slice(0, start) + '[' + text + '](' + url + ')' + value.slice(end);
      if (selected) {
        selStart = start + text.length + 3;
        selEnd = selStart + url.length;
      } else {
        selStart = start + 1;
        selEnd = selStart + text.length;
      }
    } else {
      const marker = kind === 'bold' ? '**' : kind === 'italic' ? '*' : kind === 'code' ? '`' : kind === 'spoiler' ? '||' : '';
      if (!marker) return;
      const text = selected || 'text';
      next = value.slice(0, start) + marker + text + marker + value.slice(end);
      selStart = start + marker.length;
      selEnd = selStart + text.length;
    }
    area.value = next;
    area.focus();
    area.setSelectionRange(selStart, selEnd);
    area.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function writePaste(input, raw) {
    const kind = input.id === 'apiChannel' || input.id === 'forwardMessage' || input.id === 'forwardChannel' || input.id === 'editMessageId' || input.id === 'editThreadId' || input.id === 'pinMessageId' || input.id === 'reactMessageId' || input.id === 'searchAuthor' || input.id === 'threadFromMessage'
      ? 'channel'
      : input.id === 'apiExtra'
        ? 'channels'
        : (input.id === 'apiToken' || input.id === 'apiWebhook') ? 'token' : 'message';
    const clean = C.cleanPaste(kind, raw);
    if (!clean) return false;
    const start = input.selectionStart == null ? input.value.length : input.selectionStart;
    const end = input.selectionEnd == null ? start : input.selectionEnd;
    input.setRangeText(clean, start, end, 'end');
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    return true;
  }

  function pasteAtWindow(event) {
    const path = event.composedPath ? event.composedPath() : [];
    const input = panelFieldFrom(path);
    const raw = event.clipboardData ? event.clipboardData.getData('text') : '';
    const files = event.clipboardData && event.clipboardData.files ? Array.from(event.clipboardData.files) : [];
    if (files.length && path.indexOf(shell) >= 0 && (!raw || !input)) {
      event.preventDefault();
      event.stopPropagation();
      addAttachments(files);
      return;
    }
    if (!input) return;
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
          if (!input) return;
          if (type === 'keydown' && input.id === 'messages' && (event.ctrlKey || event.metaKey) && !event.altKey) {
            const key = String(event.key || '').toLowerCase();
            if (key === 'b' || key === 'i') {
              event.preventDefault();
              applyFormat(key === 'b' ? 'bold' : 'italic');
            }
          }
          if (type === 'keydown' && input.id === 'foldFilter' && event.key === 'Escape') {
            event.preventDefault();
            clearFoldFilter();
          }
          event.stopPropagation();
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
    refs.stop.addEventListener('click', () => stop(state === 'scheduled' ? 'Start cancelled.' : 'Stopped by you.'));
    refs.queueBoard.addEventListener('click', (event) => {
      const mover = event.target.closest('[data-move]');
      if (mover) {
        moveQueueRow(Number(mover.dataset.move), Number(mover.dataset.step));
        return;
      }
      const button = event.target.closest('[data-remove]');
      if (button) removeQueueRow(Number(button.dataset.remove));
    });
    const importQueueButton = shell.querySelector('[data-act="importQueue"]');
    if (importQueueButton) importQueueButton.addEventListener('click', () => field('queueFile').click());
    const exportQueueButton = shell.querySelector('[data-act="exportQueue"]');
    if (exportQueueButton) exportQueueButton.addEventListener('click', exportQueue);
    const dedupeQueueButton = shell.querySelector('[data-act="dedupeQueue"]');
    if (dedupeQueueButton) dedupeQueueButton.addEventListener('click', dedupeQueue);
    const reverseQueueButton = shell.querySelector('[data-act="reverseQueue"]');
    if (reverseQueueButton) reverseQueueButton.addEventListener('click', reverseQueue);
    const shuffleQueueButton = shell.querySelector('[data-act="shuffleQueue"]');
    if (shuffleQueueButton) shuffleQueueButton.addEventListener('click', shuffleQueue);
    const clearQueueButton = shell.querySelector('[data-act="clearQueue"]');
    if (clearQueueButton) clearQueueButton.addEventListener('click', clearQueue);
    const dropLongButton = shell.querySelector('[data-act="dropLong"]');
    if (dropLongButton) dropLongButton.addEventListener('click', dropLongQueue);
    const splitLongButton = shell.querySelector('[data-act="splitLong"]');
    if (splitLongButton) splitLongButton.addEventListener('click', splitLongQueue);
    const undoQueueButton = shell.querySelector('[data-act="undoQueue"]');
    if (undoQueueButton) undoQueueButton.addEventListener('click', undoQueue);
    const toggleReplaceButton = shell.querySelector('[data-act="toggleReplace"]');
    if (toggleReplaceButton) toggleReplaceButton.addEventListener('click', () => toggleReplace());
    const closeReplaceButton = shell.querySelector('[data-act="closeReplace"]');
    if (closeReplaceButton) closeReplaceButton.addEventListener('click', () => toggleReplace(false));
    const replaceCaseButton = shell.querySelector('[data-act="replaceCase"]');
    if (replaceCaseButton) replaceCaseButton.addEventListener('click', toggleReplaceCase);
    const replaceAllButton = shell.querySelector('[data-act="replaceAll"]');
    if (replaceAllButton) replaceAllButton.addEventListener('click', replaceAllInQueue);
    for (const id of ['replaceFind', 'replaceWith']) {
      const input = field(id);
      if (input) input.addEventListener('input', updateReplaceHint);
    }
    // The panel key guard stops keydown before it reaches a field, so the
    // replace row listens on the shell capture path instead.
    shell.addEventListener('keydown', (event) => {
      const target = event.target;
      if (!target || (target.id !== 'replaceFind' && target.id !== 'replaceWith')) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        replaceAllInQueue();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        toggleReplace(false);
      }
    }, true);
    if (refs.previewTools) {
      refs.previewTools.addEventListener('click', (event) => {
        const button = event.target.closest('[data-act]');
        if (!button) return;
        if (button.dataset.act === 'refreshPreview') {
          refreshPreview();
        } else if (button.dataset.act === 'copyPlan') copyPlan();
        else if (button.dataset.act === 'dropEmpty') dropByPreview('empty');
        else if (button.dataset.act === 'dropRenderedLong') dropByPreview('longer');
        else if (button.dataset.act === 'formatPreview') toggleFormatPreview();
      });
    }
    if (refs.queueSearch) {
      refs.queueSearch.addEventListener('input', paintBoard);
      refs.queueSearch.addEventListener('search', paintBoard);
      refs.queueSearch.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || !refs.queueSearch.value) return;
        event.stopPropagation();
        refs.queueSearch.value = '';
        paintBoard();
      });
    }
    if (refs.preflightFixes) {
      refs.preflightFixes.addEventListener('click', (event) => {
        const button = event.target.closest('[data-fix]');
        if (!button) return;
        if (button.dataset.fix === 'dedupe') dedupeQueue();
        else if (button.dataset.fix === 'long') dropLongQueue();
        else if (button.dataset.fix === 'slowmode') matchSlowmode();
      });
    }
    const saveDraftButton = shell.querySelector('[data-act="saveDraft"]');
    if (saveDraftButton) saveDraftButton.addEventListener('click', saveDraftFromQueue);
    if (refs.draftList) {
      refs.draftList.addEventListener('click', (event) => {
        const load = event.target.closest('[data-draft-load]');
        if (load) { loadDraft(load.dataset.draftLoad); return; }
        const del = event.target.closest('[data-draft-delete]');
        if (del) deleteDraft(del.dataset.draftDelete);
      });
    }
    const queueFileInput = field('queueFile');
    if (queueFileInput) {
      queueFileInput.addEventListener('change', (event) => {
        const file = event.target.files[0];
        event.target.value = '';
        importQueueFile(file);
      });
    }
    const attachInput = field('attachFiles');
    if (attachInput) {
      attachInput.addEventListener('change', (event) => {
        addAttachments(event.target.files);
        event.target.value = '';
      });
    }
    if (refs.attachList) {
      refs.attachList.addEventListener('click', (event) => {
        const remove = event.target.closest('[data-attach-remove]');
        if (remove) removeAttachment(Number(remove.dataset.attachRemove));
      });
    }
    const clearAttachButton = shell.querySelector('[data-act="clearAttachments"]');
    if (clearAttachButton) clearAttachButton.addEventListener('click', clearAttachments);
    const clearEmbedButton = shell.querySelector('[data-act="clearEmbed"]');
    if (clearEmbedButton) clearEmbedButton.addEventListener('click', clearEmbed);
    const addEmbedFieldButton = shell.querySelector('[data-act="addEmbedField"]');
    if (addEmbedFieldButton) addEmbedFieldButton.addEventListener('click', addEmbedField);
    const addButtonButton = shell.querySelector('[data-act="addButton"]');
    if (addButtonButton) addButtonButton.addEventListener('click', addLinkButton);
    const addCollapsibleButton = shell.querySelector('[data-act="addCollapsible"]');
    if (addCollapsibleButton) addCollapsibleButton.addEventListener('click', addCardCollapsible);
    const addOverflowButton = shell.querySelector('[data-act="addOverflow"]');
    if (addOverflowButton) addOverflowButton.addEventListener('click', addCardOverflow);
    const clearButtonsButton = shell.querySelector('[data-act="clearButtons"]');
    if (clearButtonsButton) clearButtonsButton.addEventListener('click', clearLinkButtons);
    for (const formatButton of shell.querySelectorAll('.format-row [data-format]')) {
      formatButton.addEventListener('click', () => applyFormat(formatButton.dataset.format));
    }
    const attachBox = shell.querySelector('#attachBox');
    const hasFiles = (event) => Boolean(event.dataTransfer && Array.from(event.dataTransfer.types || []).indexOf('Files') >= 0);
    shell.addEventListener('dragover', (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (attachBox) attachBox.classList.add('dragging');
    });
    shell.addEventListener('dragleave', (event) => {
      if (attachBox && !shell.contains(event.relatedTarget)) attachBox.classList.remove('dragging');
    });
    shell.addEventListener('drop', (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
      if (attachBox) attachBox.classList.remove('dragging');
      addAttachments(event.dataTransfer.files);
    });
    window.addEventListener('pagehide', revokeAttachUrls);
    const copyReceiptButton = shell.querySelector('[data-act="copyReceipt"]');
    if (copyReceiptButton) copyReceiptButton.addEventListener('click', copyReceipt);
    const dismissButton = shell.querySelector('[data-act="dismissReceipt"]');
    if (dismissButton) dismissButton.addEventListener('click', dismissReceipt);
    const againButton = shell.querySelector('[data-act="runAgain"]');
    if (againButton) againButton.addEventListener('click', runAgain);
    const retryButton = shell.querySelector('[data-act="retryFailed"]');
    if (retryButton) retryButton.addEventListener('click', retryFailed);
    const deleteSentButton = shell.querySelector('[data-act="deleteSent"]');
    if (deleteSentButton) deleteSentButton.addEventListener('click', deleteSentMessages);
    const clearHistoryButton = shell.querySelector('[data-act="clearHistory"]');
    if (clearHistoryButton) clearHistoryButton.addEventListener('click', clearHistory);
    const exportHistoryButton = shell.querySelector('[data-act="exportHistory"]');
    if (exportHistoryButton) exportHistoryButton.addEventListener('click', exportHistory);
    const exportHistoryJsonButton = shell.querySelector('[data-act="exportHistoryJson"]');
    if (exportHistoryJsonButton) exportHistoryJsonButton.addEventListener('click', exportHistoryJson);
    for (const button of shell.querySelectorAll('[data-mode]')) {
      button.addEventListener('click', () => mode(button.dataset.mode));
    }
    for (const button of shell.querySelectorAll('[data-token]')) {
      button.addEventListener('click', () => insertToken(button.dataset.token));
    }
    for (const button of shell.querySelectorAll('[data-log]')) {
      button.addEventListener('click', () => setLogFilter(button.dataset.log));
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
    const checkTokenButton = shell.querySelector('[data-act="checkToken"]');
    if (checkTokenButton) checkTokenButton.addEventListener('click', checkToken);
    for (const button of shell.querySelectorAll('[data-api-mode]')) {
      button.addEventListener('click', () => setApiMode(button.dataset.apiMode));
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
    const uiModeButton = shell.querySelector('[data-act="uiMode"]');
    if (uiModeButton) uiModeButton.addEventListener('click', toggleUiMode);
    shell.querySelector('[data-act="minimize"]').addEventListener('click', toggleMinimize);
    shell.querySelector('[data-act="export"]').addEventListener('click', exportConfig);
    shell.querySelector('[data-act="import"]').addEventListener('click', () => field('file').click());
    shell.querySelector('[data-act="copy"]').addEventListener('click', copyLog);
    shell.querySelector('[data-act="exportLog"]').addEventListener('click', exportLog);
    shell.querySelector('[data-act="clear"]').addEventListener('click', () => {
      log = [];
      paintLog();
    });
    refs.doctorButton.addEventListener('click', () => runDoctor(true));
    const checkUpdateButton = shell.querySelector('[data-act="checkUpdate"]');
    if (checkUpdateButton) checkUpdateButton.addEventListener('click', () => checkUpdate(true));
    if (refs.updateInstall) refs.updateInstall.addEventListener('click', () => installUpdate());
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
    if (refs.setupHint) {
      refs.setupHint.addEventListener('click', () => {
        openTab('compose', false);
        const tokenOk = Boolean(apiState.token && TOKEN && TOKEN.isToken(apiState.token));
        const input = webhookMode() ? field('apiWebhook') : field(tokenOk ? 'apiChannel' : 'apiToken');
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
    if (refs.recentChannels) {
      refs.recentChannels.addEventListener('click', (event) => {
        const button = event.target.closest('[data-recent]');
        if (button) useRecentChannel(button.dataset.recent);
      });
    }
    field('apiToken').addEventListener('input', () => {
      readApiFields();
      apiUser = null;
      paintTokenAndApi();
    });
    field('apiToken').addEventListener('change', saveApi);
    if (field('apiExtra')) {
      field('apiExtra').addEventListener('input', () => {
        readApiFields();
        paintTokenAndApi();
      });
      field('apiExtra').addEventListener('change', saveApi);
    }
    shell.querySelector('[data-act="showToken"]').addEventListener('click', toggleToken);
    const showWebhookButton = shell.querySelector('[data-act="showWebhook"]');
    if (showWebhookButton) showWebhookButton.addEventListener('click', toggleWebhook);
    const checkWebhookButton = shell.querySelector('[data-act="checkWebhook"]');
    if (checkWebhookButton) checkWebhookButton.addEventListener('click', checkWebhook);
    if (field('apiWebhook')) field('apiWebhook').addEventListener('change', saveApi);
    if (field('webhookName')) field('webhookName').addEventListener('change', saveApi);
    if (field('webhookAvatar')) field('webhookAvatar').addEventListener('change', saveApi);
    if (field('webhookThreadName')) field('webhookThreadName').addEventListener('change', saveApi);
    if (field('webhookTags')) field('webhookTags').addEventListener('change', saveApi);
    const loadTagsButton = shell.querySelector('[data-act="loadWebhookTags"]');
    if (loadTagsButton) loadTagsButton.addEventListener('click', loadWebhookTags);
    const forwardButton = shell.querySelector('[data-act="forwardMessage"]');
    if (forwardButton) forwardButton.addEventListener('click', forwardMessage);
    for (const id of ['forwardMessage', 'forwardChannel']) {
      if (field(id)) field(id).addEventListener('input', paintForwardHint);
    }
    const editButton = shell.querySelector('[data-act="editMessage"]');
    if (editButton) editButton.addEventListener('click', editMessage);
    const loadEditMessageButton = shell.querySelector('[data-act="loadEditMessage"]');
    if (loadEditMessageButton) loadEditMessageButton.addEventListener('click', loadEditMessage);
    const loadWebhookMessageButton = shell.querySelector('[data-act="loadWebhookMessage"]');
    if (loadWebhookMessageButton) loadWebhookMessageButton.addEventListener('click', loadWebhookMessage);
    const useLastSentButton = shell.querySelector('[data-act="useLastSent"]');
    if (useLastSentButton) useLastSentButton.addEventListener('click', useLastSent);
    for (const id of ['editMessageId', 'editText', 'editThreadId']) {
      if (field(id)) field(id).addEventListener('input', paintEditHint);
    }
    const addReactionButton = shell.querySelector('[data-act="addReaction"]');
    if (addReactionButton) addReactionButton.addEventListener('click', reactAdd);
    const removeReactionButton = shell.querySelector('[data-act="removeReaction"]');
    if (removeReactionButton) removeReactionButton.addEventListener('click', reactRemove);
    const clearReactionEmojiButton = shell.querySelector('[data-act="clearReactionEmoji"]');
    if (clearReactionEmojiButton) clearReactionEmojiButton.addEventListener('click', () => reactClear('emoji'));
    const clearReactionsButton = shell.querySelector('[data-act="clearReactions"]');
    if (clearReactionsButton) clearReactionsButton.addEventListener('click', () => reactClear('all'));
    const loadReactionUsersButton = shell.querySelector('[data-act="loadReactionUsers"]');
    if (loadReactionUsersButton) loadReactionUsersButton.addEventListener('click', loadReactionUsers);
    for (const quick of shell.querySelectorAll('[data-act="quickEmoji"]')) {
      quick.addEventListener('click', () => pickReactionEmoji(quick.dataset.emoji || ''));
    }
    for (const id of ['reactMessageId', 'reactEmoji']) {
      if (field(id)) field(id).addEventListener('input', paintReactionHint);
    }
    const pinButton = shell.querySelector('[data-act="pinMessage"]');
    if (pinButton) pinButton.addEventListener('click', pinMessage);
    const unpinButton = shell.querySelector('[data-act="unpinMessage"]');
    if (unpinButton) unpinButton.addEventListener('click', unpinMessage);
    const loadPinsButton = shell.querySelector('[data-act="loadPins"]');
    if (loadPinsButton) loadPinsButton.addEventListener('click', loadPins);
    if (field('pinMessageId')) field('pinMessageId').addEventListener('input', paintPinHint);
    const loadStickersButton = shell.querySelector('[data-act="loadStickers"]');
    if (loadStickersButton) loadStickersButton.addEventListener('click', loadStickers);
    const loadEmojisButton = shell.querySelector('[data-act="loadEmojis"]');
    if (loadEmojisButton) loadEmojisButton.addEventListener('click', loadEmojis);
    const loadRecentButton = shell.querySelector('[data-act="loadRecent"]');
    if (loadRecentButton) loadRecentButton.addEventListener('click', loadRecent);
    const loadOlderButton = shell.querySelector('[data-act="loadOlder"]');
    if (loadOlderButton) loadOlderButton.addEventListener('click', loadOlder);
    const pickAllRecentButton = shell.querySelector('[data-act="pickAllRecent"]');
    if (pickAllRecentButton) pickAllRecentButton.addEventListener('click', pickAllRecent);
    const bulkDeleteButton = shell.querySelector('[data-act="bulkDelete"]');
    if (bulkDeleteButton) bulkDeleteButton.addEventListener('click', bulkDeletePicked);
    const searchMessagesButton = shell.querySelector('[data-act="searchMessages"]');
    if (searchMessagesButton) searchMessagesButton.addEventListener('click', searchMessages);
    const searchMoreButton = shell.querySelector('[data-act="searchMore"]');
    if (searchMoreButton) searchMoreButton.addEventListener('click', searchMore);
    for (const id of ['searchText', 'searchAuthor', 'searchHas', 'searchSort', 'searchWhole', 'searchPinned', 'searchMention', 'searchMentionRole', 'searchEveryone', 'searchNsfw', 'searchHost', 'searchFile']) {
      if (field(id)) {
        field(id).addEventListener('input', paintSearchHint);
        field(id).addEventListener('change', paintSearchHint);
      }
    }
    const searchMembersButton = shell.querySelector('[data-act="searchMembers"]');
    if (searchMembersButton) searchMembersButton.addEventListener('click', searchMembers);
    const listMembersButton = shell.querySelector('[data-act="listMembers"]');
    if (listMembersButton) listMembersButton.addEventListener('click', listMembers);
    for (const id of ['memberListLimit', 'memberListAfter']) {
      if (field(id)) {
        field(id).addEventListener('input', paintMembersHint);
        field(id).addEventListener('change', paintMembersHint);
      }
    }
    if (field('memberQuery')) field('memberQuery').addEventListener('input', paintMembersHint);
    const loadRolesButton = shell.querySelector('[data-act="loadRoles"]');
    if (loadRolesButton) loadRolesButton.addEventListener('click', loadRoles);
    const loadRoleCountsButton = shell.querySelector('[data-act="loadRoleCounts"]');
    if (loadRoleCountsButton) loadRoleCountsButton.addEventListener('click', loadRoleCounts);
    const loadChannelEditButton = shell.querySelector('[data-act="loadChannelEdit"]');
    if (loadChannelEditButton) loadChannelEditButton.addEventListener('click', loadChannelEdit);
    const saveChannelEditButton = shell.querySelector('[data-act="saveChannelEdit"]');
    if (saveChannelEditButton) saveChannelEditButton.addEventListener('click', saveChannelEdit);
    for (const id of ['channelEditName', 'channelEditTopic', 'channelEditSlow', 'channelEditNsfw', 'channelEditBitrate', 'channelEditUserLimit', 'channelEditRegion', 'channelEditArchive', 'channelEditThreadSlow', 'channelEditSort', 'channelEditLayout', 'channelEditReaction', 'channelEditTags']) {
      if (field(id)) {
        field(id).addEventListener('input', paintChannelEditHint);
        field(id).addEventListener('change', paintChannelEditHint);
      }
    }
    const checkPermissionsButton = shell.querySelector('[data-act="checkPermissions"]');
    if (checkPermissionsButton) checkPermissionsButton.addEventListener('click', checkPermissions);
    for (const id of ['permsTarget', 'permsScope', 'permsId']) {
      if (field(id)) {
        field(id).addEventListener('input', paintPermissionsHint);
        field(id).addEventListener('change', paintPermissionsHint);
      }
    }
    const findMemberButton = shell.querySelector('[data-act="findMember"]');
    if (findMemberButton) findMemberButton.addEventListener('click', findMember);
    const createRoleButton = shell.querySelector('[data-act="createRole"]');
    if (createRoleButton) createRoleButton.addEventListener('click', createRole);
    const addMemberRoleButton = shell.querySelector('[data-act="addMemberRole"]');
    if (addMemberRoleButton) addMemberRoleButton.addEventListener('click', addMemberRole);
    const removeMemberRoleButton = shell.querySelector('[data-act="removeMemberRole"]');
    if (removeMemberRoleButton) removeMemberRoleButton.addEventListener('click', removeMemberRole);
    const runModActionButton = shell.querySelector('[data-act="runModAction"]');
    if (runModActionButton) runModActionButton.addEventListener('click', runModAction);
    const loadBansButton = shell.querySelector('[data-act="loadBans"]');
    if (loadBansButton) loadBansButton.addEventListener('click', loadBans);
    const loadBanButton = shell.querySelector('[data-act="loadBan"]');
    if (loadBanButton) loadBanButton.addEventListener('click', loadBan);
    for (const id of ['modAction', 'modUserId', 'modMinutes', 'modDeleteSeconds']) {
      if (field(id)) {
        field(id).addEventListener('input', paintModHint);
        field(id).addEventListener('change', paintModHint);
      }
    }
    const bulkBanButton = shell.querySelector('[data-act="bulkBan"]');
    if (bulkBanButton) bulkBanButton.addEventListener('click', bulkBanUsers);
    const countPruneButton = shell.querySelector('[data-act="countPrune"]');
    if (countPruneButton) countPruneButton.addEventListener('click', countPrune);
    const runPruneButton = shell.querySelector('[data-act="runPrune"]');
    if (runPruneButton) runPruneButton.addEventListener('click', runPrune);
    const loadAuditLogButton = shell.querySelector('[data-act="loadAuditLog"]');
    if (loadAuditLogButton) loadAuditLogButton.addEventListener('click', loadAuditLog);
    for (const id of ['auditAction', 'auditUserId']) {
      if (field(id)) {
        field(id).addEventListener('input', paintAuditHint);
        field(id).addEventListener('change', paintAuditHint);
      }
    }
    const loadEventsButton = shell.querySelector('[data-act="loadEvents"]');
    if (loadEventsButton) loadEventsButton.addEventListener('click', loadEvents);
    const createEventButton = shell.querySelector('[data-act="createEvent"]');
    if (createEventButton) createEventButton.addEventListener('click', createEvent);
    const loadEventButton = shell.querySelector('[data-act="loadEvent"]');
    if (loadEventButton) loadEventButton.addEventListener('click', loadEvent);
    const saveEventButton = shell.querySelector('[data-act="saveEvent"]');
    if (saveEventButton) saveEventButton.addEventListener('click', saveEvent);
    const clearEventImageButton = shell.querySelector('[data-act="clearEventImage"]');
    if (clearEventImageButton) clearEventImageButton.addEventListener('click', clearEventImage);
    if (field('eventEditImage')) field('eventEditImage').addEventListener('change', () => {
      const file = field('eventEditImage').files && field('eventEditImage').files[0] ? field('eventEditImage').files[0] : null;
      readEventImageFile(file);
    });
    for (const id of ['eventName', 'eventDesc', 'eventStart', 'eventEnd', 'eventType', 'eventChannel', 'eventLocation']) {
      if (field(id)) {
        field(id).addEventListener('input', paintEventsHint);
        field(id).addEventListener('change', paintEventsHint);
      }
    }
    const loadAutoModButton = shell.querySelector('[data-act="loadAutoMod"]');
    if (loadAutoModButton) loadAutoModButton.addEventListener('click', loadAutoMod);
    const createAutoModButton = shell.querySelector('[data-act="createAutoMod"]');
    if (createAutoModButton) createAutoModButton.addEventListener('click', createAutoModRule);
    const loadAutoModRuleButton = shell.querySelector('[data-act="loadAutoModRule"]');
    if (loadAutoModRuleButton) loadAutoModRuleButton.addEventListener('click', loadAutoModRule);
    const saveAutoModRuleButton = shell.querySelector('[data-act="saveAutoModRule"]');
    if (saveAutoModRuleButton) saveAutoModRuleButton.addEventListener('click', saveAutoModRule);
    for (const id of ['autoModName', 'autoModTrigger', 'autoModAction']) {
      if (field(id)) {
        field(id).addEventListener('input', paintAutoModHint);
        field(id).addEventListener('change', paintAutoModHint);
      }
    }
    const createChannelButton = shell.querySelector('[data-act="createChannel"]');
    if (createChannelButton) createChannelButton.addEventListener('click', createChannel);
    const deleteChannelButton = shell.querySelector('[data-act="deleteChannel"]');
    if (deleteChannelButton) deleteChannelButton.addEventListener('click', deleteChannelAction);
    const copyChannelIdButton = shell.querySelector('[data-act="copyChannelId"]');
    if (copyChannelIdButton) copyChannelIdButton.addEventListener('click', copyChannelId);
    for (const id of ['channelNewName', 'channelNewType']) {
      if (field(id)) {
        field(id).addEventListener('input', paintChannelsHint);
        field(id).addEventListener('change', paintChannelsHint);
      }
    }
    const loadSoundsButton = shell.querySelector('[data-act="loadSounds"]');
    if (loadSoundsButton) loadSoundsButton.addEventListener('click', loadSounds);
    const loadDefaultSoundsButton = shell.querySelector('[data-act="loadDefaultSounds"]');
    if (loadDefaultSoundsButton) loadDefaultSoundsButton.addEventListener('click', loadDefaultSounds);
    const addSoundButton = shell.querySelector('[data-act="addSound"]');
    if (addSoundButton) addSoundButton.addEventListener('click', addSound);
    if (field('soundFile')) field('soundFile').addEventListener('change', () => {
      const file = field('soundFile').files && field('soundFile').files[0] ? field('soundFile').files[0] : null;
      readSoundFile(file);
    });
    if (field('soundName')) field('soundName').addEventListener('input', paintSoundboardHint);
    const loadWelcomeButton = shell.querySelector('[data-act="loadWelcome"]');
    if (loadWelcomeButton) loadWelcomeButton.addEventListener('click', loadWelcome);
    const saveWelcomeButton = shell.querySelector('[data-act="saveWelcome"]');
    if (saveWelcomeButton) saveWelcomeButton.addEventListener('click', saveWelcome);
    for (const id of ['welcomeDesc', 'welcomeChannels', 'serverName', 'serverDesc', 'serverAfkChannel', 'serverSystemChannel', 'serverRulesChannel', 'serverUpdatesChannel', 'serverSafetyChannel', 'serverReason', 'incidentInvites', 'incidentDms', 'widgetChannel', 'onboardingChannels', 'integrationReason', 'stageChannel', 'stageTopic', 'stageEvent', 'stageReason', 'voiceChannel', 'voiceStatus', 'roleEditId', 'roleEditName', 'roleEditColor', 'roleEditPerms', 'memberEditUser', 'memberEditNick', 'memberEditChannel', 'memberEditReason', 'overwriteChannel', 'overwriteTarget', 'overwriteReason', 'overwriteAllow', 'overwriteDeny', 'channelMovePosition', 'channelMoveParent', 'channelFollowTarget', 'emName', 'emRoles', 'emReason', 'emId', 'emEditName', 'emEditRoles', 'stkName', 'stkTags', 'stkDesc', 'stkReason', 'stkId', 'stkEditName', 'stkEditTags', 'stkEditDesc', 'stkPackId', 'tplName', 'tplDesc', 'tplCode', 'tplEditName', 'tplEditDesc', 'dmUserId', 'typingChannel', 'userLookupId', 'myMemberNick', 'myMemberBio', 'myMemberReason']) {
      if (field(id)) {
        field(id).addEventListener('input', paintWelcomeHint);
        field(id).addEventListener('change', paintWelcomeHint);
      }
    }
    const loadServerButton = shell.querySelector('[data-act="loadServer"]');
    if (loadServerButton) loadServerButton.addEventListener('click', loadServer);
    const saveServerButton = shell.querySelector('[data-act="saveServer"]');
    if (saveServerButton) saveServerButton.addEventListener('click', saveServer);
    const loadPreviewButton = shell.querySelector('[data-act="loadPreview"]');
    if (loadPreviewButton) loadPreviewButton.addEventListener('click', loadPreview);
    const loadVanityButton = shell.querySelector('[data-act="loadVanity"]');
    if (loadVanityButton) loadVanityButton.addEventListener('click', loadVanity);
    const copyVanityButton = shell.querySelector('[data-act="copyVanity"]');
    if (copyVanityButton) copyVanityButton.addEventListener('click', copyVanity);
    const applyIncidentsButton = shell.querySelector('[data-act="applyIncidents"]');
    if (applyIncidentsButton) applyIncidentsButton.addEventListener('click', applyIncidents);
    if (field('serverName')) field('serverName').addEventListener('input', paintServerHint);
    const loadWidgetButton = shell.querySelector('[data-act="loadWidget"]');
    if (loadWidgetButton) loadWidgetButton.addEventListener('click', loadWidget);
    const saveWidgetButton = shell.querySelector('[data-act="saveWidget"]');
    if (saveWidgetButton) saveWidgetButton.addEventListener('click', saveWidget);
    const loadWidgetJsonButton = shell.querySelector('[data-act="loadWidgetJson"]');
    if (loadWidgetJsonButton) loadWidgetJsonButton.addEventListener('click', loadWidgetJson);
    const copyWidgetImageButton = shell.querySelector('[data-act="copyWidgetImage"]');
    if (copyWidgetImageButton) copyWidgetImageButton.addEventListener('click', copyWidgetImage);
    const showWidgetImageButton = shell.querySelector('[data-act="showWidgetImage"]');
    if (showWidgetImageButton) showWidgetImageButton.addEventListener('click', showWidgetImage);
    if (field('widgetChannel')) field('widgetChannel').addEventListener('input', paintWidgetHint);
    if (refs.widgetImage) {
      refs.widgetImage.addEventListener('load', () => {
        if (refs.widgetImageNote) refs.widgetImageNote.textContent = 'Widget image loaded.';
      });
      refs.widgetImage.addEventListener('error', () => {
        refs.widgetImage.hidden = true;
        if (refs.widgetImageNote) refs.widgetImageNote.textContent = 'Image did not load. Check the server ID and style.';
      });
    }
    const loadOnboardingButton = shell.querySelector('[data-act="loadOnboarding"]');
    if (loadOnboardingButton) loadOnboardingButton.addEventListener('click', loadOnboarding);
    const saveOnboardingButton = shell.querySelector('[data-act="saveOnboarding"]');
    if (saveOnboardingButton) saveOnboardingButton.addEventListener('click', saveOnboarding);
    for (const id of ['onboardingEnabled', 'onboardingMode']) {
      if (field(id)) {
        field(id).addEventListener('input', paintOnboardingHint);
        field(id).addEventListener('change', paintOnboardingHint);
      }
    }
    const loadIntegrationsButton = shell.querySelector('[data-act="loadIntegrations"]');
    if (loadIntegrationsButton) loadIntegrationsButton.addEventListener('click', loadIntegrations);
    const getStageButton = shell.querySelector('[data-act="getStage"]');
    if (getStageButton) getStageButton.addEventListener('click', getStage);
    const startStageButton = shell.querySelector('[data-act="startStage"]');
    if (startStageButton) startStageButton.addEventListener('click', startStage);
    const updateStageButton = shell.querySelector('[data-act="updateStage"]');
    if (updateStageButton) updateStageButton.addEventListener('click', updateStage);
    const endStageButton = shell.querySelector('[data-act="endStage"]');
    if (endStageButton) endStageButton.addEventListener('click', endStage);
    for (const id of ['stageTopic', 'stageChannel']) {
      if (field(id)) {
        field(id).addEventListener('input', paintStageHint);
        field(id).addEventListener('change', paintStageHint);
      }
    }
    const loadRegionsButton = shell.querySelector('[data-act="loadRegions"]');
    if (loadRegionsButton) loadRegionsButton.addEventListener('click', loadRegions);
    const setVoiceStatusButton = shell.querySelector('[data-act="setVoiceStatus"]');
    if (setVoiceStatusButton) setVoiceStatusButton.addEventListener('click', () => setVoiceStatus(false));
    const clearVoiceStatusButton = shell.querySelector('[data-act="clearVoiceStatus"]');
    if (clearVoiceStatusButton) clearVoiceStatusButton.addEventListener('click', () => setVoiceStatus(true));
    const loadRoleButton = shell.querySelector('[data-act="loadRole"]');
    if (loadRoleButton) loadRoleButton.addEventListener('click', () => loadRoleEdit());
    const saveRoleButton = shell.querySelector('[data-act="saveRole"]');
    if (saveRoleButton) saveRoleButton.addEventListener('click', saveRoleEdit);
    const clearRoleIconButton = shell.querySelector('[data-act="clearRoleIcon"]');
    if (clearRoleIconButton) clearRoleIconButton.addEventListener('click', clearRoleIcon);
    if (field('roleNewIcon')) field('roleNewIcon').addEventListener('change', () => {
      const file = field('roleNewIcon').files && field('roleNewIcon').files[0] ? field('roleNewIcon').files[0] : null;
      readRoleIconFile('new', file);
    });
    if (field('roleEditIcon')) field('roleEditIcon').addEventListener('change', () => {
      const file = field('roleEditIcon').files && field('roleEditIcon').files[0] ? field('roleEditIcon').files[0] : null;
      readRoleIconFile('edit', file);
    });
    const loadMemberEditButton = shell.querySelector('[data-act="loadMemberEdit"]');
    if (loadMemberEditButton) loadMemberEditButton.addEventListener('click', loadMemberEdit);
    const saveMemberEditButton = shell.querySelector('[data-act="saveMemberEdit"]');
    if (saveMemberEditButton) saveMemberEditButton.addEventListener('click', saveMemberEdit);
    const loadOverwritesButton = shell.querySelector('[data-act="loadOverwrites"]');
    if (loadOverwritesButton) loadOverwritesButton.addEventListener('click', loadOverwrites);
    const saveOverwriteButton = shell.querySelector('[data-act="saveOverwrite"]');
    if (saveOverwriteButton) saveOverwriteButton.addEventListener('click', saveOverwrite);
    const deleteOverwriteButton = shell.querySelector('[data-act="deleteOverwrite"]');
    if (deleteOverwriteButton) deleteOverwriteButton.addEventListener('click', deleteOverwrite);
    const moveChannelButton = shell.querySelector('[data-act="moveChannel"]');
    if (moveChannelButton) moveChannelButton.addEventListener('click', moveChannel);
    const followChannelButton = shell.querySelector('[data-act="followChannel"]');
    if (followChannelButton) followChannelButton.addEventListener('click', followChannel);
    const loadProfileButton = shell.querySelector('[data-act="loadProfile"]');
    if (loadProfileButton) loadProfileButton.addEventListener('click', loadProfile);
    const saveProfileButton = shell.querySelector('[data-act="saveProfile"]');
    if (saveProfileButton) saveProfileButton.addEventListener('click', saveProfile);
    if (field('profileAvatar')) field('profileAvatar').addEventListener('change', () => {
      const file = field('profileAvatar').files && field('profileAvatar').files[0] ? field('profileAvatar').files[0] : null;
      readProfileFile('avatar', file);
    });
    if (field('profileBanner')) field('profileBanner').addEventListener('change', () => {
      const file = field('profileBanner').files && field('profileBanner').files[0] ? field('profileBanner').files[0] : null;
      readProfileFile('banner', file);
    });
    if (field('profileUsername')) field('profileUsername').addEventListener('input', paintProfileHint);
    if (field('foldFilter')) {
      field('foldFilter').addEventListener('input', paintFoldFilter);
      field('foldFilter').addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          clearFoldFilter();
        }
      });
    }
    const clearFoldFilterButton = shell.querySelector('[data-act="clearFoldFilter"]');
    if (clearFoldFilterButton) clearFoldFilterButton.addEventListener('click', clearFoldFilter);
    paintFoldFilter();
    const loadPollVotersButton = shell.querySelector('[data-act="loadPollVoters"]');
    if (loadPollVotersButton) loadPollVotersButton.addEventListener('click', loadPollVoters);
    const endPollButton = shell.querySelector('[data-act="endPoll"]');
    if (endPollButton) endPollButton.addEventListener('click', endPoll);
    const sendSoundButton = shell.querySelector('[data-act="sendSound"]');
    if (sendSoundButton) sendSoundButton.addEventListener('click', sendSound);
    const loadSoundButton = shell.querySelector('[data-act="loadSound"]');
    if (loadSoundButton) loadSoundButton.addEventListener('click', loadSound);
    const saveSoundButton = shell.querySelector('[data-act="saveSound"]');
    if (saveSoundButton) saveSoundButton.addEventListener('click', saveSound);
    const loadAllRegionsButton = shell.querySelector('[data-act="loadAllRegions"]');
    if (loadAllRegionsButton) loadAllRegionsButton.addEventListener('click', loadAllRegions);
    const loadVoiceStateButton = shell.querySelector('[data-act="loadVoiceState"]');
    if (loadVoiceStateButton) loadVoiceStateButton.addEventListener('click', loadVoiceState);
    for (const pair of [['suppressVoice', 'suppress'], ['unsuppressVoice', 'unsuppress'], ['requestToSpeak', 'requestToSpeak'], ['clearSpeakRequest', 'clearSpeakRequest']]) {
      const voiceButton = shell.querySelector('[data-act="' + pair[0] + '"]');
      if (voiceButton) voiceButton.addEventListener('click', () => changeVoiceState(pair[1]));
    }
    const loadGuildInvitesButton = shell.querySelector('[data-act="loadGuildInvites"]');
    if (loadGuildInvitesButton) loadGuildInvitesButton.addEventListener('click', loadGuildInvites);
    const loadInviteTargetsButton = shell.querySelector('[data-act="loadInviteTargets"]');
    if (loadInviteTargetsButton) loadInviteTargetsButton.addEventListener('click', loadInviteTargets);
    const addInviteTargetButton = shell.querySelector('[data-act="addInviteTarget"]');
    if (addInviteTargetButton) addInviteTargetButton.addEventListener('click', addInviteTarget);
    const removeInviteTargetButton = shell.querySelector('[data-act="removeInviteTarget"]');
    if (removeInviteTargetButton) removeInviteTargetButton.addEventListener('click', removeInviteTarget);
    const bulkAddInviteTargetsButton = shell.querySelector('[data-act="bulkAddInviteTargets"]');
    if (bulkAddInviteTargetsButton) bulkAddInviteTargetsButton.addEventListener('click', () => bulkInviteTargets('add'));
    const bulkRemoveInviteTargetsButton = shell.querySelector('[data-act="bulkRemoveInviteTargets"]');
    if (bulkRemoveInviteTargetsButton) bulkRemoveInviteTargetsButton.addEventListener('click', () => bulkInviteTargets('delete'));
    const inviteTargetJobButton = shell.querySelector('[data-act="inviteTargetJob"]');
    if (inviteTargetJobButton) inviteTargetJobButton.addEventListener('click', loadInviteTargetJob);
    const loadGuildWebhooksButton = shell.querySelector('[data-act="loadGuildWebhooks"]');
    if (loadGuildWebhooksButton) loadGuildWebhooksButton.addEventListener('click', loadGuildWebhooks);
    const loadEmojiManagerButton = shell.querySelector('[data-act="loadEmojiManager"]');
    if (loadEmojiManagerButton) loadEmojiManagerButton.addEventListener('click', loadEmojiManager);
    const createEmojiButton = shell.querySelector('[data-act="createEmoji"]');
    if (createEmojiButton) createEmojiButton.addEventListener('click', createEmoji);
    const saveEmojiButton = shell.querySelector('[data-act="saveEmoji"]');
    if (saveEmojiButton) saveEmojiButton.addEventListener('click', saveEmoji);
    const getEmojiButton = shell.querySelector('[data-act="getEmoji"]');
    if (getEmojiButton) getEmojiButton.addEventListener('click', getEmoji);
    const deleteEmojiButton = shell.querySelector('[data-act="deleteEmoji"]');
    if (deleteEmojiButton) deleteEmojiButton.addEventListener('click', () => deleteEmojiById('deleteEmoji'));
    if (field('emFile')) field('emFile').addEventListener('change', () => {
      const file = field('emFile').files && field('emFile').files[0] ? field('emFile').files[0] : null;
      readEmojiFile(file);
    });
    const loadStickerManagerButton = shell.querySelector('[data-act="loadStickerManager"]');
    if (loadStickerManagerButton) loadStickerManagerButton.addEventListener('click', loadStickerManager);
    const loadStickerPacksButton = shell.querySelector('[data-act="loadStickerPacks"]');
    if (loadStickerPacksButton) loadStickerPacksButton.addEventListener('click', loadStickerPacks);
    const createStickerButton = shell.querySelector('[data-act="createSticker"]');
    if (createStickerButton) createStickerButton.addEventListener('click', createSticker);
    const saveStickerButton = shell.querySelector('[data-act="saveSticker"]');
    if (saveStickerButton) saveStickerButton.addEventListener('click', saveSticker);
    const deleteStickerButton = shell.querySelector('[data-act="deleteSticker"]');
    if (deleteStickerButton) deleteStickerButton.addEventListener('click', () => deleteStickerById('deleteSticker'));
    const getStickerButton = shell.querySelector('[data-act="getSticker"]');
    if (getStickerButton) getStickerButton.addEventListener('click', getSticker);
    const getStickerPackButton = shell.querySelector('[data-act="getStickerPack"]');
    if (getStickerPackButton) getStickerPackButton.addEventListener('click', getStickerPack);
    if (field('stkFile')) field('stkFile').addEventListener('change', () => {
      const file = field('stkFile').files && field('stkFile').files[0] ? field('stkFile').files[0] : null;
      readStickerFile(file);
    });
    const loadTemplatesButton = shell.querySelector('[data-act="loadTemplates"]');
    if (loadTemplatesButton) loadTemplatesButton.addEventListener('click', loadTemplates);
    const createTemplateButton = shell.querySelector('[data-act="createTemplate"]');
    if (createTemplateButton) createTemplateButton.addEventListener('click', createTemplate);
    const saveGuildTemplateButton = shell.querySelector('[data-act="saveGuildTemplate"]');
    if (saveGuildTemplateButton) saveGuildTemplateButton.addEventListener('click', saveTemplate);
    const syncTemplateButton = shell.querySelector('[data-act="syncTemplate"]');
    if (syncTemplateButton) syncTemplateButton.addEventListener('click', syncTemplateFromForm);
    const deleteGuildTemplateButton = shell.querySelector('[data-act="deleteGuildTemplate"]');
    if (deleteGuildTemplateButton) deleteGuildTemplateButton.addEventListener('click', () => deleteTemplateById('deleteGuildTemplate'));
    const getTemplateButton = shell.querySelector('[data-act="getTemplate"]');
    if (getTemplateButton) getTemplateButton.addEventListener('click', getTemplate);
    const loadMyGuildsButton = shell.querySelector('[data-act="loadMyGuilds"]');
    if (loadMyGuildsButton) loadMyGuildsButton.addEventListener('click', loadMyGuilds);
    const createDmButton = shell.querySelector('[data-act="createDm"]');
    if (createDmButton) createDmButton.addEventListener('click', createDm);
    const loadDmsButton = shell.querySelector('[data-act="loadDms"]');
    if (loadDmsButton) loadDmsButton.addEventListener('click', loadDms);
    const addGroupDmButton = shell.querySelector('[data-act="addGroupDm"]');
    if (addGroupDmButton) addGroupDmButton.addEventListener('click', addGroupDm);
    const removeGroupDmButton = shell.querySelector('[data-act="removeGroupDm"]');
    if (removeGroupDmButton) removeGroupDmButton.addEventListener('click', removeGroupDm);
    const sendTypingButton = shell.querySelector('[data-act="sendTyping"]');
    if (sendTypingButton) sendTypingButton.addEventListener('click', sendTyping);
    const getUserButton = shell.querySelector('[data-act="getUser"]');
    if (getUserButton) getUserButton.addEventListener('click', getUser);
    const loadMyMemberButton = shell.querySelector('[data-act="loadMyMember"]');
    if (loadMyMemberButton) loadMyMemberButton.addEventListener('click', loadMyMember);
    const saveMyMemberButton = shell.querySelector('[data-act="saveMyMember"]');
    if (saveMyMemberButton) saveMyMemberButton.addEventListener('click', saveMyMember);
    if (field('myMemberAvatar')) field('myMemberAvatar').addEventListener('change', () => {
      const file = field('myMemberAvatar').files && field('myMemberAvatar').files[0] ? field('myMemberAvatar').files[0] : null;
      readMyMemberFile('avatar', file);
    });
    if (field('myMemberBanner')) field('myMemberBanner').addEventListener('change', () => {
      const file = field('myMemberBanner').files && field('myMemberBanner').files[0] ? field('myMemberBanner').files[0] : null;
      readMyMemberFile('banner', file);
    });
    const checkInviteButton = shell.querySelector('[data-act="checkInvite"]');
    if (checkInviteButton) checkInviteButton.addEventListener('click', checkInvite);
    const createInviteButton = shell.querySelector('[data-act="createInvite"]');
    if (createInviteButton) createInviteButton.addEventListener('click', createInvite);
    const loadInvitesButton = shell.querySelector('[data-act="loadInvites"]');
    if (loadInvitesButton) loadInvitesButton.addEventListener('click', loadInvites);
    const copyInviteButton = shell.querySelector('[data-act="copyInvite"]');
    if (copyInviteButton) copyInviteButton.addEventListener('click', () => { if (inviteResult) copyInviteLink(inviteResult.url); });
    const createWebhookButton = shell.querySelector('[data-act="createWebhook"]');
    if (createWebhookButton) createWebhookButton.addEventListener('click', createWebhook);
    const loadWebhooksButton = shell.querySelector('[data-act="loadWebhooks"]');
    if (loadWebhooksButton) loadWebhooksButton.addEventListener('click', loadWebhooks);
    const loadWebhookEditButton = shell.querySelector('[data-act="loadWebhook"]');
    if (loadWebhookEditButton) loadWebhookEditButton.addEventListener('click', loadWebhookEdit);
    const saveWebhookEditButton = shell.querySelector('[data-act="saveWebhook"]');
    if (saveWebhookEditButton) saveWebhookEditButton.addEventListener('click', saveWebhookEdit);
    const clearWebhookAvatarButton = shell.querySelector('[data-act="clearWebhookAvatar"]');
    if (clearWebhookAvatarButton) clearWebhookAvatarButton.addEventListener('click', clearWebhookAvatar);
    if (field('webhookEditAvatar')) field('webhookEditAvatar').addEventListener('change', () => {
      const file = field('webhookEditAvatar').files && field('webhookEditAvatar').files[0] ? field('webhookEditAvatar').files[0] : null;
      readWebhookAvatarFile(file);
    });
    if (field('webhookNewName')) field('webhookNewName').addEventListener('input', paintWebhooksHint);
    const startThreadButton = shell.querySelector('[data-act="startThreadFromMessage"]');
    if (startThreadButton) startThreadButton.addEventListener('click', startThreadFromMessage);
    const startEmptyThreadButton = shell.querySelector('[data-act="startEmptyThread"]');
    if (startEmptyThreadButton) startEmptyThreadButton.addEventListener('click', startEmptyThread);
    const loadThreadsButton = shell.querySelector('[data-act="loadThreads"]');
    if (loadThreadsButton) loadThreadsButton.addEventListener('click', loadThreads);
    const loadArchivedThreadsButton = shell.querySelector('[data-act="loadArchivedThreads"]');
    if (loadArchivedThreadsButton) loadArchivedThreadsButton.addEventListener('click', loadArchivedThreads);
    const loadPrivateArchivedThreadsButton = shell.querySelector('[data-act="loadPrivateArchivedThreads"]');
    if (loadPrivateArchivedThreadsButton) loadPrivateArchivedThreadsButton.addEventListener('click', loadPrivateArchivedThreads);
    for (const id of ['threadFromMessage', 'threadFromName']) {
      if (field(id)) field(id).addEventListener('input', paintThreadToolHint);
    }
    const loadThreadInfoButton = shell.querySelector('[data-act="loadThreadInfo"]');
    if (loadThreadInfoButton) loadThreadInfoButton.addEventListener('click', loadThreadInfo);
    const saveThreadInfoButton = shell.querySelector('[data-act="saveThreadInfo"]');
    if (saveThreadInfoButton) saveThreadInfoButton.addEventListener('click', saveThreadInfo);
    for (const id of ['threadEditName', 'threadEditLocked', 'threadEditArchive', 'threadEditSlow']) {
      if (field(id)) {
        field(id).addEventListener('input', paintThreadEditHint);
        field(id).addEventListener('change', paintThreadEditHint);
      }
    }
    const loadThreadMembersButton = shell.querySelector('[data-act="loadThreadMembers"]');
    if (loadThreadMembersButton) loadThreadMembersButton.addEventListener('click', loadThreadMembers);
    const loadThreadMemberButton = shell.querySelector('[data-act="loadThreadMember"]');
    if (loadThreadMemberButton) loadThreadMemberButton.addEventListener('click', loadThreadMember);
    const addThreadMemberButton = shell.querySelector('[data-act="addThreadMember"]');
    if (addThreadMemberButton) addThreadMemberButton.addEventListener('click', addThreadMember);
    if (field('threadMemberUser')) field('threadMemberUser').addEventListener('input', paintThreadMembersHint);
    if (field('themeBase')) field('themeBase').addEventListener('change', commitForm);
    if (field('cardThumbSize')) field('cardThumbSize').addEventListener('change', commitForm);
    const clearThemeButton = shell.querySelector('[data-act="clearTheme"]');
    if (clearThemeButton) clearThemeButton.addEventListener('click', clearTheme);
    const clearCardButton = shell.querySelector('[data-act="clearCard"]');
    if (clearCardButton) clearCardButton.addEventListener('click', clearCard);
    shell.querySelector('[data-act="checkChannel"]').addEventListener('click', checkChannel);
    const listChannelsButton = shell.querySelector('[data-act="listChannels"]');
    if (listChannelsButton) listChannelsButton.addEventListener('click', listChannels);
    if (refs.guildChannelPick) refs.guildChannelPick.addEventListener('change', pickGuildChannel);
    const createThreadButton = shell.querySelector('[data-act="createThread"]');
    if (createThreadButton) createThreadButton.addEventListener('click', createThread);
    if (refs.threadName) {
      refs.threadName.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          createThread();
        }
      });
    }
    const matchSlowmodeButton = shell.querySelector('[data-act="matchSlowmode"]');
    if (matchSlowmodeButton) matchSlowmodeButton.addEventListener('click', matchSlowmode);
    shell.querySelector('[data-act="useChannel"]').addEventListener('click', useOpenChannel);
    for (const id of ['apiChannel', 'apiExtra', 'apiToken', 'apiWebhook', 'webhookName', 'webhookAvatar', 'webhookThreadName', 'webhookTags', 'messages', 'variables']) {
      if (field(id)) field(id).addEventListener('paste', pasteIntoField);
    }
    for (const id of ['forwardMessage', 'forwardChannel']) {
      if (field(id)) field(id).addEventListener('paste', pasteIntoField);
    }
    for (const id of ['editMessageId', 'editText', 'editThreadId']) {
      if (field(id)) field(id).addEventListener('paste', pasteIntoField);
    }
    if (field('pinMessageId')) field('pinMessageId').addEventListener('paste', pasteIntoField);
    for (const id of ['reactMessageId', 'reactEmoji']) {
      if (field(id)) field(id).addEventListener('paste', pasteIntoField);
    }
    for (const id of ['searchText', 'searchAuthor', 'searchMention', 'searchMentionRole', 'webhookNewName', 'memberQuery']) {
      if (field(id)) field(id).addEventListener('paste', pasteIntoField);
    }
    for (const id of ['threadFromMessage', 'threadFromName', 'threadEditName', 'threadEditSlow', 'threadMemberUser']) {
      if (field(id)) field(id).addEventListener('paste', pasteIntoField);
    }
    for (const id of ['channelEditName', 'channelEditTopic', 'channelEditSlow', 'channelEditBitrate', 'channelEditUserLimit', 'channelEditRegion', 'channelEditThreadSlow', 'channelEditReaction', 'channelEditTags', 'channelEditReason', 'profileUsername', 'permsId', 'memberLookupId', 'cardAccent', 'cardImage', 'cardThumb']) {
      if (field(id)) field(id).addEventListener('paste', pasteIntoField);
    }
    for (const id of ['pollMessageId', 'pollVoterAfter', 'soundSendChannel', 'soundSendId', 'soundSendGuild', 'soundEditId', 'soundEditName', 'soundEditEmoji', 'soundEditReason', 'voiceStateUser', 'voiceStateChannel', 'inviteTargetCode', 'inviteTargetUser', 'inviteTargetBulk', 'memberListAfter']) {
      if (field(id)) field(id).addEventListener('paste', pasteIntoField);
    }
    for (const id of ['roleNewName', 'roleNewColor', 'roleMemberUser', 'roleMemberRole', 'modUserId', 'modReason', 'inviteRoleIds', 'inviteTargetUsers', 'inviteCheckCode', 'searchHost', 'searchFile', 'auditUserId', 'bulkBanIds', 'bulkBanSeconds', 'pruneDays', 'pruneRoles', 'eventName', 'eventDesc', 'eventStart', 'eventEnd', 'eventChannel', 'eventLocation', 'autoModName', 'autoModKeywords', 'autoModRegex', 'autoModAllow', 'autoModMention', 'autoModAlertChannel', 'autoModMinutes', 'autoModMessage', 'autoModExemptRoles', 'autoModExemptChannels', 'channelNewName', 'channelNewTopic', 'channelNewParent', 'channelNewSlow', 'channelNewUserLimit', 'channelDeleteId', 'channelDeleteReason', 'soundName', 'soundVolume', 'soundEmoji', 'welcomeDesc', 'welcomeChannels']) {
      if (field(id)) field(id).addEventListener('paste', pasteIntoField);
    }
    for (const id of ['roleNewEmoji', 'roleEditEmoji', 'eventEditId', 'eventEditName', 'eventEditDesc', 'eventEditStart', 'eventEditEnd', 'eventEditChannel', 'eventEditLocation', 'eventEditReason', 'autoModEditId', 'autoModEditName', 'autoModEditKeywords', 'autoModEditRegex', 'autoModEditAllow', 'autoModEditMention', 'autoModEditAlertChannel', 'autoModEditMinutes', 'autoModEditMessage', 'autoModEditExemptRoles', 'autoModEditExemptChannels', 'autoModEditReason', 'webhookEditId', 'webhookEditName', 'webhookEditChannel', 'webhookEditReason']) {
      if (field(id)) field(id).addEventListener('paste', pasteIntoField);
    }
    guardPanelKeys();
    shell.querySelector('[data-act="clearApi"]').addEventListener('click', clearApi);
    for (const input of shell.querySelectorAll('input, textarea')) {
      if (input.id === 'apiChannel' || input.id === 'apiExtra' || input.id === 'apiToken' || input.id === 'apiWebhook' || input.id === 'webhookName' || input.id === 'webhookAvatar' || input.id === 'webhookThreadName' || input.id === 'webhookTags' || input.id === 'forwardMessage' || input.id === 'forwardChannel' || input.id === 'editMessageId' || input.id === 'editText' || input.id === 'editThreadId' || input.id === 'pinMessageId' || input.id === 'reactMessageId' || input.id === 'reactEmoji' || input.id === 'searchText' || input.id === 'searchAuthor' || input.id === 'searchWhole' || input.id === 'searchPinned' || input.id === 'searchMention' || input.id === 'searchMentionRole' || input.id === 'webhookNewName' || input.id === 'threadFromMessage' || input.id === 'threadFromName' || input.id === 'threadEditName' || input.id === 'threadEditLocked' || input.id === 'threadEditSlow' || input.id === 'threadMemberUser' || input.id === 'memberQuery' || input.id === 'memberLookupId' || input.id === 'channelEditName' || input.id === 'channelEditTopic' || input.id === 'channelEditSlow' || input.id === 'channelEditNsfw' || input.id === 'permsTarget' || input.id === 'permsScope' || input.id === 'permsId' || input.id === 'permsImplicit' || input.id === 'roleNewName' || input.id === 'roleNewColor' || input.id === 'roleNewHoist' || input.id === 'roleNewMentionable' || input.id === 'roleMemberUser' || input.id === 'roleMemberRole' || input.id === 'modUserId' || input.id === 'modAction' || input.id === 'modMinutes' || input.id === 'modDeleteSeconds' || input.id === 'modReason' || input.id === 'inviteRoleIds' || input.id === 'inviteTargetUsers' || input.id === 'inviteCheckCode' || input.id === 'searchEveryone' || input.id === 'searchNsfw' || input.id === 'searchHost' || input.id === 'searchFile' || input.id === 'auditAction' || input.id === 'auditUserId' || input.id === 'bulkBanIds' || input.id === 'bulkBanSeconds' || input.id === 'pruneDays' || input.id === 'pruneRoles' || input.id === 'eventName' || input.id === 'eventDesc' || input.id === 'eventStart' || input.id === 'eventEnd' || input.id === 'eventType' || input.id === 'eventChannel' || input.id === 'eventLocation' || input.id === 'autoModName' || input.id === 'autoModTrigger' || input.id === 'autoModAction' || input.id === 'autoModKeywords' || input.id === 'autoModRegex' || input.id === 'autoModAllow' || input.id === 'autoModMention' || input.id === 'autoModPreset' || input.id === 'autoModAlertChannel' || input.id === 'autoModMinutes' || input.id === 'autoModMessage' || input.id === 'autoModExemptRoles' || input.id === 'autoModExemptChannels' || input.id === 'autoModEnabled' || input.id === 'channelNewName' || input.id === 'channelNewType' || input.id === 'channelNewTopic' || input.id === 'channelNewParent' || input.id === 'channelNewSlow' || input.id === 'channelNewNsfw' || input.id === 'channelNewUserLimit' || input.id === 'channelDeleteId' || input.id === 'channelDeleteReason' || input.id === 'soundName' || input.id === 'soundFile' || input.id === 'soundVolume' || input.id === 'soundEmoji' || input.id === 'welcomeDesc' || input.id === 'welcomeChannels' || input.id === 'welcomeEnabled' || input.id === 'inviteMaxAge' || input.id === 'inviteMaxUses' || input.id === 'inviteTemporary' || input.id === 'inviteUnique' || input.id === 'draftName' || input.id === 'templateName' || input.id === 'queueSearch' || input.id === 'channelPickFilter' || input.id === 'serverName' || input.id === 'serverDesc' || input.id === 'serverVerification' || input.id === 'serverNotifications' || input.id === 'serverFilter' || input.id === 'serverAfkTimeout' || input.id === 'serverAfkChannel' || input.id === 'serverSystemChannel' || input.id === 'serverRulesChannel' || input.id === 'serverUpdatesChannel' || input.id === 'serverSafetyChannel' || input.id === 'serverReason' || input.id === 'serverBoostBar' || input.id === 'incidentInvites' || input.id === 'incidentDms' || input.id === 'widgetEnabled' || input.id === 'widgetChannel' || input.id === 'widgetStyle' || input.id === 'onboardingEnabled' || input.id === 'onboardingMode' || input.id === 'onboardingChannels' || input.id === 'integrationReason' || input.id === 'stageChannel' || input.id === 'stageTopic' || input.id === 'stagePrivacy' || input.id === 'stageEvent' || input.id === 'stageReason' || input.id === 'stageNotify' || input.id === 'voiceChannel' || input.id === 'voiceStatus' || input.id === 'roleEditId' || input.id === 'roleEditName' || input.id === 'roleEditColor' || input.id === 'roleEditPerms' || input.id === 'roleEditHoist' || input.id === 'roleEditMentionable' || input.id === 'memberEditUser' || input.id === 'memberEditNick' || input.id === 'memberEditChannel' || input.id === 'memberEditReason' || input.id === 'memberEditMute' || input.id === 'memberEditDeaf' || input.id === 'overwriteChannel' || input.id === 'overwriteTarget' || input.id === 'overwriteType' || input.id === 'overwriteReason' || input.id === 'overwriteAllow' || input.id === 'overwriteDeny' || input.id === 'channelMovePosition' || input.id === 'channelMoveParent' || input.id === 'channelMoveLock' || input.id === 'channelFollowTarget' || input.id === 'emName' || input.id === 'emFile' || input.id === 'emRoles' || input.id === 'emReason' || input.id === 'emId' || input.id === 'emEditName' || input.id === 'emEditRoles' || input.id === 'stkName' || input.id === 'stkTags' || input.id === 'stkDesc' || input.id === 'stkFile' || input.id === 'stkReason' || input.id === 'stkId' || input.id === 'stkEditName' || input.id === 'stkEditTags' || input.id === 'stkEditDesc' || input.id === 'stkPackId' || input.id === 'tplName' || input.id === 'tplDesc' || input.id === 'tplCode' || input.id === 'tplEditName' || input.id === 'tplEditDesc' || input.id === 'dmUserId' || input.id === 'groupDmChannel' || input.id === 'groupDmUser' || input.id === 'groupDmToken' || input.id === 'groupDmNick' || input.id === 'typingChannel' || input.id === 'userLookupId' || input.id === 'myMemberNick' || input.id === 'myMemberBio' || input.id === 'myMemberAvatar' || input.id === 'myMemberBanner' || input.id === 'myMemberReason' || input.id === 'profileUsername' || input.id === 'profileAvatar' || input.id === 'profileBanner' || input.id === 'foldFilter' || input.id === 'channelEditBitrate' || input.id === 'channelEditUserLimit' || input.id === 'channelEditRegion' || input.id === 'channelEditThreadSlow' || input.id === 'channelEditReaction' || input.id === 'channelEditTags' || input.id === 'channelEditReason' || input.id === 'pollMessageId' || input.id === 'pollAnswerId' || input.id === 'pollVoterLimit' || input.id === 'pollVoterAfter' || input.id === 'soundSendChannel' || input.id === 'soundSendId' || input.id === 'soundSendGuild' || input.id === 'soundEditId' || input.id === 'soundEditName' || input.id === 'soundEditVolume' || input.id === 'soundEditEmoji' || input.id === 'soundEditReason' || input.id === 'voiceStateUser' || input.id === 'voiceStateChannel' || input.id === 'inviteTargetCode' || input.id === 'inviteTargetUser' || input.id === 'roleNewEmoji' || input.id === 'roleNewIcon' || input.id === 'roleEditEmoji' || input.id === 'roleEditIcon' || input.id === 'eventEditId' || input.id === 'eventEditName' || input.id === 'eventEditDesc' || input.id === 'eventEditStart' || input.id === 'eventEditEnd' || input.id === 'eventEditType' || input.id === 'eventEditChannel' || input.id === 'eventEditLocation' || input.id === 'eventEditImage' || input.id === 'eventEditReason' || input.id === 'autoModEditId' || input.id === 'autoModEditName' || input.id === 'autoModEditAction' || input.id === 'autoModEditPreset' || input.id === 'autoModEditKeywords' || input.id === 'autoModEditRegex' || input.id === 'autoModEditAllow' || input.id === 'autoModEditMention' || input.id === 'autoModEditAlertChannel' || input.id === 'autoModEditMinutes' || input.id === 'autoModEditMessage' || input.id === 'autoModEditExemptRoles' || input.id === 'autoModEditExemptChannels' || input.id === 'autoModEditEnabled' || input.id === 'autoModEditReason' || input.id === 'webhookEditId' || input.id === 'webhookEditName' || input.id === 'webhookEditAvatar' || input.id === 'webhookEditChannel' || input.id === 'webhookEditReason' || input.id === 'memberListLimit' || input.id === 'memberListAfter' || input.id === 'eventRecurrence' || input.id === 'eventWeekday' || input.id === 'eventNth' || input.id === 'eventMonth' || input.id === 'eventMonthDay' || input.id === 'eventEditRecurrence' || input.id === 'eventEditWeekday' || input.id === 'eventEditNth' || input.id === 'eventEditMonth' || input.id === 'eventEditMonthDay' || input.id === 'inviteTargetBulk') continue;
      if (input.id === 'replaceFind' || input.id === 'replaceWith') continue;
      input.addEventListener('input', commitForm);
      input.addEventListener('change', commitForm);
      if (input.type === 'number') input.addEventListener('blur', () => {
        input.value = String(readForm()[input.id]);
        commitForm();
      });
    }
    const templatePick = field('templatePick');
    if (templatePick) templatePick.addEventListener('change', () => applyTemplate(templatePick.value));
    const saveTemplateButton = shell.querySelector('[data-act="saveTemplate"]');
    if (saveTemplateButton) saveTemplateButton.addEventListener('click', saveTemplateFromQueue);
    const templateName = field('templateName');
    if (templateName) templateName.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        saveTemplateFromQueue();
      }
    });
    const deleteTemplateButton = shell.querySelector('[data-act="deleteTemplate"]');
    if (deleteTemplateButton) deleteTemplateButton.addEventListener('click', deleteTemplateFromQueue);
    const exportTemplatesButton = shell.querySelector('[data-act="exportTemplates"]');
    if (exportTemplatesButton) exportTemplatesButton.addEventListener('click', exportTemplates);
    const templateImportFile = field('templateImportFile');
    const importTemplatesButton = shell.querySelector('[data-act="importTemplates"]');
    if (importTemplatesButton && templateImportFile) importTemplatesButton.addEventListener('click', () => templateImportFile.click());
    if (templateImportFile) templateImportFile.addEventListener('change', () => {
      const picked = templateImportFile.files && templateImportFile.files[0];
      importTemplatesFromFile(picked);
      templateImportFile.value = '';
    });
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
      // 1.38.0: Alt+Shift+P pauses a running run or resumes a paused one, the
      // same action as the Pause button. Other states are left alone.
      if (event.altKey && event.shiftKey && event.code === 'KeyP') {
        event.preventDefault();
        pause();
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
    if (!runViaApi && runKey && nextKey !== runKey && (state === 'running' || state === 'waiting' || state === 'window' || state === 'paused')) {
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
      historyCard: $('#historyCard'),
      historyList: $('#historyList'),
      historyCount: $('#historyCount'),
      historySummary: $('#historySummary'),
      draftsBox: $('#draftsBox'),
      draftList: $('#draftList'),
      draftsCount: $('#draftsCount'),
      draftName: $('#draftName'),
      preflightCard: $('#preflightCard'),
      preflightState: $('#preflightState'),
      preflightDetail: $('#preflightDetail'),
      preflightFixes: $('#preflightFixes'),
      readyToken: $('#readyToken'),
      readyChannel: $('#readyChannel'),
      readyQueue: $('#readyQueue'),
      queueBoard: $('#queueBoard'),
      varsCount: $('#varsCount'),
      varsHint: $('#varsHint'),
      queueMeta: $('#queueMeta'),
      queueEmpty: $('#queueEmpty'),
      queueRepeats: $('#queueRepeats'),
      queueError: $('#queueError'),
      queueSearch: $('#queueSearch'),
      previewBox: $('#previewBox'),
      previewList: $('#previewList'),
      previewMeta: $('#previewMeta'),
      previewNote: $('#previewNote'),
      queueStats: $('#queueStats'),
          queueDup: $('#queueDup'),
      queueRead: $('#queueRead'),
      queueSched: $('#queueSched'),
      previewTools: $('#previewTools'),
      undoQueue: $('[data-act="undoQueue"]'),
      toggleReplace: $('[data-act="toggleReplace"]'),
      replaceBox: $('#replaceBox'),
      replaceFind: $('#replaceFind'),
      replaceWith: $('#replaceWith'),
      replaceHint: $('#replaceHint'),
      replaceAllButton: $('[data-act="replaceAll"]'),
      replaceCaseButton: $('[data-act="replaceCase"]'),
      queueLong: $('[data-act="dropLong"]'),
      queueSplit: $('[data-act="splitLong"]'),
      recentChannels: $('#recentChannels'),
      channelPickRow: $('#channelPickRow'),
      channelPickFilter: $('#channelPickFilter'),
      channelPickHint: $('#channelPickHint'),
      guildChannelPick: $('#guildChannelPick'),
      attachList: $('#attachList'),
      attachHint: $('#attachHint'),
      pollBox: $('#pollBox'),
      pollHint: $('#pollHint'),
      embedBox: $('#embedBox'),
      embedHint: $('#embedHint'),
      embedPreview: $('#embedPreview'),
      embedPreviewTitle: $('#embedPreviewTitle'),
      embedPreviewDesc: $('#embedPreviewDesc'),
      embedPreviewFooter: $('#embedPreviewFooter'),
      embedPreviewFooterWrap: $('#embedPreviewFooterWrap'),
      embedPreviewAuthorIcon: $('#embedPreviewAuthorIcon'),
      embedPreviewFooterIcon: $('#embedPreviewFooterIcon'),
      embedPreviewFields: $('#embedPreviewFields'),
      embedColorBar: $('#embedColorBar'),
      embedPreviewThumb: $('#embedPreviewThumb'),
      embedFieldsList: $('#embedFieldsList'),
      embedFieldsHint: $('#embedFieldsHint'),
      buttonsBox: $('#buttonsBox'),
      buttonsHint: $('#buttonsHint'),
      buttonsCount: $('#buttonsCount'),
      buttonsList: $('#buttonsList'),
      buttonsPreview: $('#buttonsPreview'),
      themeBox: $('#themeBox'),
      themeHint: $('#themeHint'),
      themePreview: $('#themePreview'),
      cardBox: $('#cardBox'),
      cardHint: $('#cardHint'),
      cardPreview: $('#cardPreview'),
      cardPreviewBar: $('#cardPreviewBar'),
      cardPreviewText: $('#cardPreviewText'),
      cardPreviewImage: $('#cardPreviewImage'),
      cardPreviewMeta: $('#cardPreviewMeta'),
      cardPreviewThumb: $('#cardPreviewThumb'),
      cardPreviewItems: $('#cardPreviewItems'),
      cardCollapsibleList: $('#cardCollapsibleList'),
      cardCollapsibleHint: $('#cardCollapsibleHint'),
      cardOverflowList: $('#cardOverflowList'),
      cardOverflowHint: $('#cardOverflowHint'),
      forwardBox: $('#forwardBox'),
      forwardHint: $('#forwardHint'),
      editBox: $('#editBox'),
      editHint: $('#editHint'),
      editLoadNote: $('#editLoadNote'),
      editFiles: $('#editFiles'),
      editFilesList: $('#editFilesList'),
      editFilesHint: $('#editFilesHint'),
      reactionBox: $('#reactionBox'),
      reactionHint: $('#reactionHint'),
      reactionUsers: $('#reactionUsers'),
      reactionNote: $('#reactionNote'),
      pinBox: $('#pinBox'),
      pinHint: $('#pinHint'),
      pinList: $('#pinList'),
      pinNote: $('#pinNote'),
      recentBox: $('#recentBox'),
      recentList: $('#recentList'),
      recentNote: $('#recentNote'),
      recentBulkRow: $('#recentBulkRow'),
      recentPickNote: $('#recentPickNote'),
      searchBox: $('#searchBox'),
      searchHint: $('#searchHint'),
      searchList: $('#searchList'),
      searchNote: $('#searchNote'),
      membersBox: $('#membersBox'),
      membersHint: $('#membersHint'),
      memberList: $('#memberList'),
      memberListLimit: $('#memberListLimit'),
      memberListAfter: $('#memberListAfter'),
      membersNote: $('#membersNote'),
      rolesBox: $('#rolesBox'),
      rolesHint: $('#rolesHint'),
      roleList: $('#roleList'),
      rolesNote: $('#rolesNote'),
      channelEditHint: $('#channelEditHint'),
      channelEditNote: $('#channelEditNote'),
      permsBox: $('#permsBox'),
      permsHint: $('#permsHint'),
      permsList: $('#permsList'),
      permsNote: $('#permsNote'),
      modBox: $('#modBox'),
      modHint: $('#modHint'),
      modNote: $('#modNote'),
      banList: $('#banList'),
      banLookupList: $('#banLookupList'),
      auditBox: $('#auditBox'),
      auditHint: $('#auditHint'),
      auditNote: $('#auditNote'),
      auditList: $('#auditList'),
      eventsBox: $('#eventsBox'),
      eventsHint: $('#eventsHint'),
      eventsNote: $('#eventsNote'),
      eventList: $('#eventList'),
      eventUserNote: $('#eventUserNote'),
      eventUserList: $('#eventUserList'),
      eventEditId: $('#eventEditId'),
      eventEditName: $('#eventEditName'),
      eventEditDesc: $('#eventEditDesc'),
      eventEditStart: $('#eventEditStart'),
      eventEditEnd: $('#eventEditEnd'),
      eventEditType: $('#eventEditType'),
      eventEditChannel: $('#eventEditChannel'),
      eventEditLocation: $('#eventEditLocation'),
      eventEditImage: $('#eventEditImage'),
      eventEditReason: $('#eventEditReason'),
      eventEditNote: $('#eventEditNote'),
      eventEditImageNote: $('#eventEditImageNote'),
      autoModBox: $('#autoModBox'),
      autoModHint: $('#autoModHint'),
      autoModNote: $('#autoModNote'),
      autoModList: $('#autoModList'),
      autoModEditId: $('#autoModEditId'),
      autoModEditName: $('#autoModEditName'),
      autoModEditAction: $('#autoModEditAction'),
      autoModEditPreset: $('#autoModEditPreset'),
      autoModEditKeywords: $('#autoModEditKeywords'),
      autoModEditRegex: $('#autoModEditRegex'),
      autoModEditAllow: $('#autoModEditAllow'),
      autoModEditMention: $('#autoModEditMention'),
      autoModEditAlertChannel: $('#autoModEditAlertChannel'),
      autoModEditMinutes: $('#autoModEditMinutes'),
      autoModEditMessage: $('#autoModEditMessage'),
      autoModEditExemptRoles: $('#autoModEditExemptRoles'),
      autoModEditExemptChannels: $('#autoModEditExemptChannels'),
      autoModEditEnabled: $('#autoModEditEnabled'),
      autoModEditReason: $('#autoModEditReason'),
      autoModEditNote: $('#autoModEditNote'),
      channelsBox: $('#channelsBox'),
      channelsHint: $('#channelsHint'),
      channelsNote: $('#channelsNote'),
      channelResult: $('#channelResult'),
      channelResultName: $('#channelResultName'),
      channelResultMeta: $('#channelResultMeta'),
      soundboardBox: $('#soundboardBox'),
      soundboardHint: $('#soundboardHint'),
      soundboardNote: $('#soundboardNote'),
      soundList: $('#soundList'),
      defaultSoundList: $('#defaultSoundList'),
      soundFileNote: $('#soundFileNote'),
      welcomeBox: $('#welcomeBox'),
      welcomeHint: $('#welcomeHint'),
      welcomeNote: $('#welcomeNote'),
      serverBox: $('#serverBox'),
      serverHint: $('#serverHint'),
      serverNote: $('#serverNote'),
      serverList: $('#serverList'),
      serverPreviewList: $('#serverPreviewList'),
      vanityRow: $('#vanityRow'),
      vanityCode: $('#vanityCode'),
      vanityMeta: $('#vanityMeta'),
      incidentNote: $('#incidentNote'),
      widgetBox: $('#widgetBox'),
      widgetHint: $('#widgetHint'),
      widgetNote: $('#widgetNote'),
      widgetList: $('#widgetList'),
      widgetImage: $('#widgetImage'),
      widgetImageNote: $('#widgetImageNote'),
      onboardingBox: $('#onboardingBox'),
      onboardingHint: $('#onboardingHint'),
      onboardingNote: $('#onboardingNote'),
      onboardingList: $('#onboardingList'),
      onboardingSaveNote: $('#onboardingSaveNote'),
      integrationsBox: $('#integrationsBox'),
      integrationsHint: $('#integrationsHint'),
      integrationsNote: $('#integrationsNote'),
      integrationList: $('#integrationList'),
      stageBox: $('#stageBox'),
      stageHint: $('#stageHint'),
      stageNote: $('#stageNote'),
      stageList: $('#stageList'),
      voiceBox: $('#voiceBox'),
      voiceHint: $('#voiceHint'),
      voiceNote: $('#voiceNote'),
      regionList: $('#regionList'),
      voiceStatusNote: $('#voiceStatusNote'),
      roleEditNote: $('#roleEditNote'),
      roleNewIcon: $('#roleNewIcon'),
      roleNewEmoji: $('#roleNewEmoji'),
      roleNewIconNote: $('#roleNewIconNote'),
      roleEditIcon: $('#roleEditIcon'),
      roleEditEmoji: $('#roleEditEmoji'),
      roleEditIconNote: $('#roleEditIconNote'),
      memberEditNote: $('#memberEditNote'),
      overwriteNote: $('#overwriteNote'),
      overwriteList: $('#overwriteList'),
      channelMoveNote: $('#channelMoveNote'),
      profileBox: $('#profileBox'),
      profileHint: $('#profileHint'),
      profileList: $('#profileList'),
      profileUsername: $('#profileUsername'),
      profileAvatar: $('#profileAvatar'),
      profileBanner: $('#profileBanner'),
      profileNote: $('#profileNote'),
      profileHelp: $('#profileHelp'),
      foldFilterRow: $('#foldFilterRow'),
      foldFilter: $('#foldFilter'),
      foldFilterNote: $('#foldFilterNote'),
      channelEditBitrate: $('#channelEditBitrate'),
      channelEditUserLimit: $('#channelEditUserLimit'),
      channelEditRegion: $('#channelEditRegion'),
      channelEditArchive: $('#channelEditArchive'),
      channelEditThreadSlow: $('#channelEditThreadSlow'),
      channelEditSort: $('#channelEditSort'),
      channelEditLayout: $('#channelEditLayout'),
      channelEditReaction: $('#channelEditReaction'),
      channelEditTags: $('#channelEditTags'),
      channelEditReason: $('#channelEditReason'),
      pollsBox: $('#pollsBox'),
      pollsHint: $('#pollsHint'),
      pollsNote: $('#pollsNote'),
      pollsHelp: $('#pollsHelp'),
      pollVoterList: $('#pollVoterList'),
      pollResultList: $('#pollResultList'),
      soundSendNote: $('#soundSendNote'),
      soundEditNote: $('#soundEditNote'),
      voiceStateNote: $('#voiceStateNote'),
      voiceStateList: $('#voiceStateList'),
      guildInviteNote: $('#guildInviteNote'),
      guildInviteList: $('#guildInviteList'),
      inviteTargetNote: $('#inviteTargetNote'),
      inviteTargetList: $('#inviteTargetList'),
      guildWebhookNote: $('#guildWebhookNote'),
      guildWebhookList: $('#guildWebhookList'),
      emojiManageBox: $('#emojiManageBox'),
      emHint: $('#emHint'),
      emNote: $('#emNote'),
      emList: $('#emList'),
      emName: $('#emName'),
      emFile: $('#emFile'),
      emRoles: $('#emRoles'),
      emReason: $('#emReason'),
      emFileNote: $('#emFileNote'),
      emId: $('#emId'),
      emEditName: $('#emEditName'),
      emEditRoles: $('#emEditRoles'),
      emEditNote: $('#emEditNote'),
      emHelp: $('#emHelp'),
      stickerBox: $('#stickerBox'),
      stkHint: $('#stkHint'),
      stkNote: $('#stkNote'),
      stkList: $('#stkList'),
      stkName: $('#stkName'),
      stkTags: $('#stkTags'),
      stkDesc: $('#stkDesc'),
      stkFile: $('#stkFile'),
      stkReason: $('#stkReason'),
      stkFileNote: $('#stkFileNote'),
      stkId: $('#stkId'),
      stkEditName: $('#stkEditName'),
      stkEditTags: $('#stkEditTags'),
      stkEditDesc: $('#stkEditDesc'),
      stkEditNote: $('#stkEditNote'),
      stkPackId: $('#stkPackId'),
      stkPackList: $('#stkPackList'),
      stkHelp: $('#stkHelp'),
      templateBox: $('#templateBox'),
      tplHint: $('#tplHint'),
      tplNote: $('#tplNote'),
      tplList: $('#tplList'),
      tplName: $('#tplName'),
      tplDesc: $('#tplDesc'),
      tplCode: $('#tplCode'),
      tplEditName: $('#tplEditName'),
      tplEditDesc: $('#tplEditDesc'),
      tplEditNote: $('#tplEditNote'),
      tplHelp: $('#tplHelp'),
      userBox: $('#userBox'),
      userHint: $('#userHint'),
      userGuildNote: $('#userGuildNote'),
      userGuildList: $('#userGuildList'),
      dmUserId: $('#dmUserId'),
      dmNote: $('#dmNote'),
      dmList: $('#dmList'),
      dmAllList: $('#dmAllList'),
      dmAllNote: $('#dmAllNote'),
      groupDmNote: $('#groupDmNote'),
      typingChannel: $('#typingChannel'),
      typingNote: $('#typingNote'),
      userLookupId: $('#userLookupId'),
      userLookupList: $('#userLookupList'),
      userLookupNote: $('#userLookupNote'),
      myMemberNick: $('#myMemberNick'),
      myMemberBio: $('#myMemberBio'),
      myMemberAvatar: $('#myMemberAvatar'),
      myMemberBanner: $('#myMemberBanner'),
      myMemberReason: $('#myMemberReason'),
      myMemberNote: $('#myMemberNote'),
      userHelp: $('#userHelp'),
      inviteBox: $('#inviteBox'),
      inviteHint: $('#inviteHint'),
      inviteResult: $('#inviteResult'),
      inviteLink: $('#inviteLink'),
      inviteMeta: $('#inviteMeta'),
      inviteNote: $('#inviteNote'),
      inviteList: $('#inviteList'),
      inviteCheckNote: $('#inviteCheckNote'),
      inviteCheckList: $('#inviteCheckList'),
      webhooksBox: $('#webhooksBox'),
      webhooksHint: $('#webhooksHint'),
      webhookList: $('#webhookList'),
      webhooksNote: $('#webhooksNote'),
      webhookEditId: $('#webhookEditId'),
      webhookEditName: $('#webhookEditName'),
      webhookEditAvatar: $('#webhookEditAvatar'),
      webhookEditChannel: $('#webhookEditChannel'),
      webhookEditReason: $('#webhookEditReason'),
      webhookEditNote: $('#webhookEditNote'),
      threadToolBox: $('#threadToolBox'),
      threadToolHint: $('#threadToolHint'),
      threadList: $('#threadList'),
      threadListNote: $('#threadListNote'),
      archivedList: $('#archivedList'),
      archivedNote: $('#archivedNote'),
      privateArchivedList: $('#privateArchivedList'),
      privateArchivedNote: $('#privateArchivedNote'),
      threadEditHint: $('#threadEditHint'),
      threadEditNote: $('#threadEditNote'),
      threadMemberList: $('#threadMemberList'),
      threadMembersHint: $('#threadMembersHint'),
      threadMembersNote: $('#threadMembersNote'),
      stickerChips: $('#stickerChips'),
      stickerNote: $('#stickerNote'),
      emojiHint: $('#emojiHint'),
      emojiNote: $('#emojiNote'),
      emojiChips: $('#emojiChips'),
      threadBox: $('#threadBox'),
      threadName: $('#threadName'),
      threadTag: $('#threadTag'),
      threadTagField: $('#threadTagField'),
      threadArchive: $('#threadArchive'),
      deleteNote: $('#deleteNote'),
      checkChannel: $('[data-act="checkChannel"]'),
      slowmodeMatch: $('#slowmodeMatch'),
      slowmodeMatchText: $('#slowmodeMatchText'),
      apiBox: $('#apiBox'),
      mountButton: $('[data-act="mount"]'),
      mountNote: $('#mountNote'),
      start: $('[data-act="start"]'),
      pause: $('[data-act="pause"]'),
      stop: $('[data-act="stop"]'),
      notice: $('#notice'),
      setupHint: $('#setupHint'),
      planMore: $('#planMore'),
      barProgress: $('#barProgress'),
      logBadge: $('#logBadge'),
      checkBadge: $('#checkBadge'),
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
      failLimit: $('#failLimit'),
      autoPauseEvery: $('#autoPauseEvery'),
      mini: $('#mini'),
      log: $('#log'),
      logShown: $('#logShown'),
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
      channelInfoList: $('#channelInfoList'),
      apiUser: $('#apiUser'),
      tokenState: $('#tokenState'),
      apiTitle: $('#apiTitle'),
      apiSub: $('#apiSub'),
      apiNote: $('#apiNote'),
      tokenFields: $('#tokenFields'),
      webhookFields: $('#webhookFields'),
      apiWebhook: $('#apiWebhook'),
      webhookState: $('#webhookState'),
      webhookName: $('#webhookName'),
      webhookAvatar: $('#webhookAvatar'),
      webhookThreadName: $('#webhookThreadName'),
      webhookTags: $('#webhookTags'),
      webhookTagChips: $('#webhookTagChips'),
      webhookTagNote: $('#webhookTagNote'),
      checkWebhook: $('[data-act="checkWebhook"]'),
      showWebhook: $('[data-act="showWebhook"]'),
      presetGrid: $('#presetGrid'),
      presetSearch: $('#presetSearch'),
      presetCount: $('#presetCount'),
      presetEmpty: $('#presetEmpty'),
      randomPresets: $('[data-act="randomPresets"]'),
      gapRange: $('#gapRange'),
      dryRunLine: $('#dryRunLine'),
      runMix: $('#runMix'),
          nextSend: $('#nextSend'),
      storm: $('#storm'),
      bucket: $('#bucket'),
      timeline: $('#timeline'),
      startLine: $('#startLine'),
      templatePick: $('#templatePick'),
      templateLine: $('#templateLine'),
      updateBar: $('#updateBar'),
      updateVersion: $('#updateVersion'),
      updateNote: $('#updateNote'),
      updateLink: $('#updateLink'),
      updateInstall: $('#updateInstall'),
      windowNote: $('#windowNote'),
    };
    try {
      const savedFilter = localStorage.getItem(STORE_LOG_FILTER);
      if (C.LOG_FILTERS.includes(savedFilter)) logFilter = savedFilter;
    } catch (_) {
      logFilter = 'all';
    }
    sendTimes = C.trimSendTimes(loadJson(STORE_CADENCE, []), Date.now(), 120000);
    repeatLog = loadJson(STORE_REPEATS, {});
    if (!repeatLog || typeof repeatLog !== 'object' || Array.isArray(repeatLog)) repeatLog = {};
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
    recentChannels = loadChannels();
    fillForm();
    fillApi();
    applyUiMode(config.uiMode);
    paintPresets();
    runHistory = C && typeof C.pushHistory === 'function'
      ? C.pushHistory(loadJson(STORE_HISTORY, []), null, C.HISTORY_MAX)
      : [];
    paintHistory();
    drafts = C && typeof C.normalizeDrafts === 'function'
      ? C.normalizeDrafts(loadJson(STORE_DRAFTS, []))
      : [];
    paintDrafts();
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
        if (updateTimer) clearInterval(updateTimer);
        updateTimer = 0;
        stopClock();
        releaseAudio();
      });
    }
    restoreUpdateCache();
    startUpdateWatch();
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
