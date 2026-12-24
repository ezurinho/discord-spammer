'use strict';

(function boot() {
  const PREFIX = '[Discord Spammer]';
  const C = globalThis.DS_CORE;
  const API = globalThis.DS_API;
  const params = new URLSearchParams(location.search);
  const preview = params.has('preview');
  if (!C || (!C.isDiscordHost(location.host) && !preview)) return;

  let panelMounted = false;
  let observer = null;
  let deadlineTimer = 0;
  let waiting = false;
  let navigationHooked = false;

  function channelInfo() {
    if (preview) return { scope: 'preview', channel: 'preview', direct: false };
    return C.channelFromPath(location.pathname);
  }

  function channel() {
    if (preview) return { label: '#general', direct: false, key: 'preview' };
    const info = channelInfo();
    if (!info) return { label: 'no channel', direct: false, key: location.pathname };
    if (info.direct) return { label: 'direct message', direct: true, key: location.pathname };
    const title = String(document.title || '').split('|').pop().trim();
    return {
      label: title && title.indexOf('#') === 0 ? title : '#' + info.channel.slice(-6),
      direct: false,
      key: location.pathname,
    };
  }

  function appReady() {
    return Boolean(document.querySelector('#app-mount, [data-list-item-id^="channels___"], main'));
  }

  function channelReady() {
    return preview || (Boolean(channelInfo()) && appReady());
  }

  function updateChannel() {
    try {
      const info = channel();
      DS_UI.setChannel(info.label, info.direct, info.key);
    } catch (error) {
      console.error(PREFIX, 'channel update failed', error);
    }
  }

  // The send path is the Discord API, not the page DOM. A throw here must not
  // stop the run loop; return a failed result and let the scheduler retry.
  function send(text, config, expectedKey, api) {
    try {
      const webhook = Boolean(api && api.webhookUrl);
      if (webhook) {
        if (expectedKey && !API.webhookRunKeyAllows(expectedKey, api.webhookUrl)) {
          return { ok: false, kind: 'other', error: 'Webhook changed before send. Run stopped.' };
        }
        if (config.dryRun) return API.send({ dryRun: true });
        return API.sendWebhook({
          webhookUrl: api.webhookUrl,
          content: text,
          username: api.username || '',
          avatarUrl: api.avatarUrl || '',
          threadName: api.threadName || '',
          appliedTags: Array.isArray(api.appliedTags) ? api.appliedTags : [],
          noPings: config.noPings === true,
          silent: config.silent === true,
          noEmbeds: config.noEmbeds === true,
          tts: config.tts === true,
          poll: api.poll || null,
          embed: api.embed || null,
          components: Array.isArray(api.components) ? api.components : [],
          stickerIds: Array.isArray(api.stickerIds) ? api.stickerIds : [],
          card: api.card || null,
          files: Array.isArray(api.files) ? api.files : [],
          fileAlts: Array.isArray(api.fileAlts) ? api.fileAlts : [],
          fileSpoilers: Array.isArray(api.fileSpoilers) ? api.fileSpoilers : [],
          origin: location.origin,
          dryRun: false,
        });
      }
      if (!api || !api.channelId || !api.token) {
        return { ok: false, kind: 'other', error: 'Add a channel ID and a token before you send.' };
      }
      if (expectedKey) {
        const pinned = expectedKey.indexOf('api:') === 0
          ? API.runKeyAllows(expectedKey, api.channelId)
          : channel().key === expectedKey;
        if (!pinned) {
          return { ok: false, kind: 'other', error: 'Channel changed before send. Run stopped.' };
        }
      }
      if (config.dryRun) return API.send({ dryRun: true });
      return API.send({
        channelId: api.channelId,
        token: api.token,
        content: text,
        nonce: api.nonce,
        noPings: config.noPings === true,
        silent: config.silent === true,
        noEmbeds: config.noEmbeds === true,
        replyTo: config.replyTo || '',
        tts: config.tts === true,
        poll: api.poll || null,
        embed: api.embed || null,
        components: Array.isArray(api.components) ? api.components : [],
        stickerIds: Array.isArray(api.stickerIds) ? api.stickerIds : [],
        theme: api.theme || null,
        card: api.card || null,
        files: Array.isArray(api.files) ? api.files : [],
        fileAlts: Array.isArray(api.fileAlts) ? api.fileAlts : [],
        fileSpoilers: Array.isArray(api.fileSpoilers) ? api.fileSpoilers : [],
        origin: location.origin,
        dryRun: false,
      });
    } catch (error) {
      console.error(PREFIX, 'send failed', error);
      return {
        ok: false,
        kind: 'other',
        error: error && error.message ? error.message : 'Send failed.',
      };
    }
  }

  function errorText(error) {
    if (!error) return 'Unknown boot error.';
    if (error.stack) return String(error.stack);
    return String(error.message || error);
  }

  // A mount failure must leave a visible panel. This path uses plain DOM and
  // inline styles, so it works even when the main panel CSS or shadow root fails.
  function showBootError(error) {
    try {
      if (observer) observer.disconnect();
      observer = null;
      waiting = false;
      if (deadlineTimer) clearTimeout(deadlineTimer);
      deadlineTimer = 0;
      const old = document.getElementById('discord-spammer-host');
      if (old) old.remove();
      if (!document.body) {
        document.addEventListener('DOMContentLoaded', () => showBootError(error), { once: true });
        return;
      }
      const text = errorText(error);
      const box = document.createElement('div');
      box.id = 'discord-spammer-host';
      box.setAttribute('data-boot-error', '1');
      box.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;width:min(380px,calc(100vw - 24px));background:#1b1d1f;color:#f3f4f5;border:1px solid #d05a4f;border-radius:8px;padding:14px;font:13px/1.45 "Segoe UI",system-ui,sans-serif;';
      const title = document.createElement('b');
      title.textContent = 'Discord Spammer did not start';
      title.style.cssText = 'display:block;font-size:14px;margin-bottom:6px;';
      const note = document.createElement('p');
      note.textContent = 'Copy the error and open the browser console. The prefix is ' + PREFIX + '.';
      note.style.cssText = 'margin:0 0 8px;color:#c9ced4;font-size:12px;';
      const pre = document.createElement('pre');
      pre.id = 'ds-boot-error-text';
      pre.textContent = text;
      pre.style.cssText = 'margin:0 0 10px;padding:8px;max-height:180px;overflow:auto;background:#111315;border:1px solid #34383c;border-radius:5px;color:#ffd8d4;font:12px/1.4 ui-monospace,Consolas,monospace;white-space:pre-wrap;word-break:break-word;';
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:8px;';
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.textContent = 'Copy error';
      copy.style.cssText = 'min-height:30px;padding:5px 10px;border:1px solid #63d69b;border-radius:5px;background:#63d69b;color:#0b1a11;font:700 12px "Segoe UI",system-ui,sans-serif;cursor:pointer;';
      copy.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(text);
          copy.textContent = 'Copied';
          setTimeout(() => { copy.textContent = 'Copy error'; }, 1200);
        } catch (_) {
          const range = document.createRange();
          range.selectNodeContents(pre);
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
          copy.textContent = 'Selected below';
        }
      });
      const close = document.createElement('button');
      close.type = 'button';
      close.textContent = 'Dismiss';
      close.style.cssText = 'min-height:30px;padding:5px 10px;border:1px solid #5a6168;border-radius:5px;background:transparent;color:#f3f4f5;font:700 12px "Segoe UI",system-ui,sans-serif;cursor:pointer;';
      close.addEventListener('click', () => box.remove());
      row.append(copy, close);
      box.append(title, note, pre, row);
      document.body.appendChild(box);
      console.error(PREFIX, 'boot failed', error);
    } catch (nested) {
      console.error(PREFIX, 'error panel failed', nested);
    }
  }

  function mountPanel() {
    if (observer) observer.disconnect();
    observer = null;
    waiting = false;
    if (deadlineTimer) clearTimeout(deadlineTimer);
    deadlineTimer = 0;
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', mountPanel, { once: true });
      return;
    }
    try {
      const existing = document.getElementById('discord-spammer-host');
      if (existing) {
        panelMounted = true;
        updateChannel();
        return;
      }
      DS_UI.mount({ send, preview });
      panelMounted = true;
      updateChannel();
      console.log(PREFIX, 'panel mounted in the normal DOM.');
    } catch (error) {
      panelMounted = false;
      showBootError(error);
    }
  }

  // Wait for a real channel path and the Discord app root, but never forever.
  // Discord can open a channel after the page load; the navigation hook and
  // this observer both catch it.
  function waitForChannel() {
    if (waiting || panelMounted) return;
    if (channelReady()) {
      mountPanel();
      return;
    }
    waiting = true;
    const deadline = Date.now() + 15000;
    const finish = () => {
      if (!waiting) return;
      waiting = false;
      if (observer) observer.disconnect();
      observer = null;
      if (deadlineTimer) clearTimeout(deadlineTimer);
      deadlineTimer = 0;
      mountPanel();
    };
    const check = () => {
      if (channelReady()) finish();
      else if (Date.now() >= deadline) finish();
    };
    try {
      observer = new MutationObserver(check);
      observer.observe(document.documentElement, { childList: true, subtree: true });
    } catch (error) {
      console.error(PREFIX, 'channel observer failed', error);
      finish();
      return;
    }
    deadlineTimer = setTimeout(finish, Math.max(0, deadline - Date.now()));
    check();
  }

  function onNavigation() {
    try {
      const existing = document.getElementById('discord-spammer-host');
      if (existing) {
        panelMounted = true;
        updateChannel();
        return;
      }
      panelMounted = false;
      if (channelReady()) mountPanel();
      else waitForChannel();
    } catch (error) {
      showBootError(error);
    }
  }

  // Discord is a single page app. It changes the path with pushState, so a
  // load listener alone misses a channel that opens later.
  function hookNavigation() {
    if (navigationHooked) return;
    navigationHooked = true;
    for (const name of ['pushState', 'replaceState']) {
      try {
        const original = history[name];
        if (typeof original !== 'function') continue;
        history[name] = function patchedHistory() {
          const result = original.apply(this, arguments);
          window.dispatchEvent(new Event('ds:navigation'));
          return result;
        };
      } catch (error) {
        console.error(PREFIX, 'history hook failed', error);
      }
    }
    window.addEventListener('ds:navigation', onNavigation);
    window.addEventListener('popstate', onNavigation);
    window.addEventListener('hashchange', onNavigation);
  }

  function start() {
    try {
      hookNavigation();
      if (channelReady()) mountPanel();
      else waitForChannel();
    } catch (error) {
      showBootError(error);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
