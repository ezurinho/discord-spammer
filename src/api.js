(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.DS_API = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const BASE = 'https://discord.com/api/v9';
  const DM_TYPES = [1, 3];
  // Discord caps channel slowmode at 6 hours.
  const SLOWMODE_MAX = 21600;

  function clean(value) {
    return String(value == null ? '' : value).trim();
  }

  function channelId(value) {
    const id = clean(value);
    return /^\d{15,22}$/.test(id) ? id : '';
  }

  function token(value) {
    return clean(value);
  }

  function messageUrl(id) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    return BASE + '/channels/' + cid + '/messages';
  }

  function channelUrl(id) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    return BASE + '/channels/' + cid;
  }

  // The token travels in the Authorization header and never in the URL.
  function buildRequest(id, value, content) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    const secret = token(value);
    if (!secret) throw new Error('Add a token.');
    return {
      url: messageUrl(cid),
      options: {
        method: 'POST',
        headers: {
          Authorization: secret,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ content: String(content == null ? '' : content) }),
      },
    };
  }

  // Channel slowmode in seconds from `rate_limit_per_user`: 0 is off.
  function slowmode(value) {
    const n = Math.round(Number(value) || 0);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.min(SLOWMODE_MAX, n);
  }

  function retryAfter(json) {
    const raw = json && Number(json.retry_after);
    return Number.isFinite(raw) && raw >= 0 ? raw : 1;
  }

  function retryDelayMs(result) {
    const seconds = Math.max(1, Math.ceil(Number(result && result.retryAfter) || 1));
    return seconds * 1000 + 250;
  }

  function classify(status, json) {
    const code = Number(status) || 0;
    if (code >= 200 && code < 300) return { ok: true, kind: 'sent', status: code };
    if (code === 429) {
      return {
        ok: false,
        kind: '429',
        status: code,
        rateLimited: true,
        retryAfter: retryAfter(json),
        error: 'Discord rate limit.',
      };
    }
    if (code === 401) {
      return { ok: false, kind: '401', status: code, error: 'Token expired or invalid.' };
    }
    if (code === 403) {
      return { ok: false, kind: '403', status: code, error: 'No permission in that channel.' };
    }
    return {
      ok: false,
      kind: 'other',
      status: code,
      error: 'Discord answered ' + (code || 'no status') + '.',
    };
  }

  async function readJson(response) {
    try {
      return await response.json();
    } catch (_) {
      return null;
    }
  }

  async function send(options) {
    const opts = options || {};
    if (opts.dryRun) return { ok: true, dry: true, kind: 'dry' };
    let request;
    try {
      request = buildRequest(opts.channelId, opts.token, opts.content);
    } catch (error) {
      return { ok: false, kind: 'other', error: error.message };
    }
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, kind: 'other', error: 'fetch is not available.' };
    let response;
    try {
      response = await fetchImpl(request.url, request.options);
    } catch (_) {
      return { ok: false, kind: 'other', error: 'Network error. Check the connection.' };
    }
    return classify(response.status, await readJson(response));
  }

  async function channelInfo(options) {
    const opts = options || {};
    const id = channelId(opts.channelId);
    if (!id) return { ok: false, error: 'Channel ID is not valid.' };
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    let response;
    try {
      response = await fetchImpl(channelUrl(id), {
        headers: { Authorization: secret },
        cache: 'no-store',
      });
    } catch (_) {
      return { ok: false, error: 'Network error. Check the connection.' };
    }
    const json = await readJson(response);
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission in that channel.' };
    if (response.status < 200 || response.status >= 300) {
      return { ok: false, status: response.status, error: 'Discord answered ' + response.status + '.' };
    }
    const type = Number(json && json.type);
    return {
      ok: true,
      id,
      name: clean(json && json.name),
      type,
      direct: DM_TYPES.includes(type),
      slowmode: slowmode(json && json.rate_limit_per_user),
    };
  }

  // A live run must know the channel type. A checked channel is reused; an
  // unchecked one is read once before the first send.
  async function verifyChannel(options) {
    const opts = options || {};
    if (opts.channel && opts.channel.ok === true) return opts.channel;
    return channelInfo(opts);
  }

  function startCheck(options) {
    const opts = options || {};
    if (!channelId(opts.channelId)) {
      return { ok: false, message: 'Add a valid Channel ID before you start.' };
    }
    if (!token(opts.token)) {
      return { ok: false, message: 'Add a token before you start. The token is saved in this browser.' };
    }
    const channel = opts.channel || null;
    if (channel && channel.direct) {
      return { ok: false, message: 'Direct messages are blocked.' };
    }
    return { ok: true };
  }

  function target(options) {
    const opts = options || {};
    const id = channelId(opts.channelId);
    const name = clean(opts.name);
    if (name) return '#' + name;
    return id ? 'channel ' + id : 'no channel';
  }

  return {
    BASE,
    channelId,
    token,
    messageUrl,
    channelUrl,
    slowmode,
    buildRequest,
    classify,
    retryDelayMs,
    send,
    channelInfo,
    verifyChannel,
    startCheck,
    target,
  };
});
