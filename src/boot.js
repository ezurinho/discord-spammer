'use strict';

(function boot() {
  const C = globalThis.DS_CORE;
  const API = globalThis.DS_API;
  const params = new URLSearchParams(location.search);
  const preview = params.has('preview');
  if (!C.isDiscordHost(location.host) && !preview) return;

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

  // The send path is the Discord API, not the page DOM. Dry run returns here,
  // before any network call.
  function send(text, config, expectedKey, api) {
    if (!api || !api.channelId || !api.token) {
      throw new Error('Add a channel ID and a token before you send.');
    }
    if (config.dryRun) return API.send({ dryRun: true });
    return API.send({
      channelId: api.channelId,
      token: api.token,
      content: text,
      dryRun: false,
    });
  }

  function mount() {
    if (!document.documentElement) return;
    DS_UI.mount({
      send,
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
