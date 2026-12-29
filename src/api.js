(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.DS_API = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const BASE = 'https://discord.com/api/v9';
  const DM_TYPES = [1, 3];
  // Channel types that can take a message: text, announcement, and the three
  // thread types. Voice, category, stage, directory, forum and media channels
  // cannot take a message directly; a forum or media post needs a thread ID.
  const TYPE_NAMES = {
    0: 'text',
    1: 'direct message',
    2: 'voice',
    3: 'group dm',
    4: 'category',
    5: 'announcement',
    10: 'announcement thread',
    11: 'public thread',
    12: 'private thread',
    13: 'stage',
    14: 'directory',
    15: 'forum',
    16: 'media',
  };
  const BLOCKED_TYPES = [1, 2, 3, 4, 13, 14, 15, 16];

  // The API lives on the same host as the page. ptb and canary use their own
  // origin, so a request from there stays same-origin and the token never
  // travels to another host. Any other origin falls back to discord.com.
  function baseFor(origin) {
    const raw = String(origin == null ? '' : origin).trim().replace(/\/+$/, '');
    if (/^https:\/\/([a-z0-9-]+\.)?discord\.com$/i.test(raw)) return raw + '/api/v9';
    return BASE;
  }
  // Discord caps channel slowmode at 6 hours.
  const SLOWMODE_MAX = 21600;

  // Round 115: rich embed limits from the Discord embed docs.
  const EMBED_TITLE_MAX = 256;
  const EMBED_DESCRIPTION_MAX = 4096;
  const EMBED_FOOTER_MAX = 2048;
  const EMBED_AUTHOR_MAX = 256;
  const EMBED_TOTAL_MAX = 6000;
  const EMBED_FIELDS_MAX = 25;
  const EMBED_FIELD_NAME_MAX = 256;
  const EMBED_FIELD_VALUE_MAX = 1024;

  // Round 114: webhook mode. A webhook URL holds the webhook id and its token.
  // The URL is a secret and stays in this browser, never in the config, the
  // log or the receipt.
  function parseWebhookUrl(value) {
    const raw = clean(value);
    if (!raw) return null;
    let url;
    try {
      url = new URL(raw);
    } catch (_) {
      return null;
    }
    if (url.protocol !== 'https:') return null;
    if (!/^(?:(?:ptb|canary)\.)?discord(?:app)?\.com$/i.test(url.hostname)) return null;
    const match = /^\/api\/(?:v\d+\/)?webhooks\/(\d{15,22})\/([A-Za-z0-9._-]+)\/?$/.exec(url.pathname);
    if (!match) return null;
    const threadId = snowflake(url.searchParams.get('thread_id') || '');
    return { id: match[1], token: match[2], threadId: threadId || '' };
  }

  function webhookBase(value, origin) {
    const parts = parseWebhookUrl(value);
    if (!parts) throw new Error('Webhook URL is not valid.');
    return baseFor(origin) + '/webhooks/' + parts.id + '/' + parts.token;
  }

  function webhookExecuteUrl(value, options) {
    const opts = options && typeof options === 'object' ? options : {};
    const parts = parseWebhookUrl(value);
    if (!parts) throw new Error('Webhook URL is not valid.');
    const query = ['wait=true'];
    const threadId = snowflake(opts.threadId) || parts.threadId;
    if (threadId) query.push('thread_id=' + threadId);
    if (opts.withComponents === true) query.push('with_components=true');
    return baseFor(opts.origin) + '/webhooks/' + parts.id + '/' + parts.token + '?' + query.join('&');
  }

  function webhookMessageUrl(value, messageIdValue, options) {
    const opts = options && typeof options === 'object' ? options : {};
    const parts = parseWebhookUrl(value);
    if (!parts) throw new Error('Webhook URL is not valid.');
    const mid = messageId(messageIdValue);
    if (!mid) throw new Error('Message ID is not valid.');
    const query = [];
    const threadId = snowflake(opts.threadId) || parts.threadId;
    if (threadId) query.push('thread_id=' + threadId);
    return baseFor(opts.origin) + '/webhooks/' + parts.id + '/' + parts.token + '/messages/' + mid + (query.length ? '?' + query.join('&') : '');
  }

  function webhookRunKey(value) {
    const parts = parseWebhookUrl(value);
    return parts ? 'webhook:' + parts.id : '';
  }

  function webhookRunKeyAllows(key, value) {
    const parts = parseWebhookUrl(value);
    return Boolean(parts && String(key) === 'webhook:' + parts.id);
  }

  function clean(value) {
    return String(value == null ? '' : value).trim();
  }

  // Round 109: read the channel type so the panel can block a channel that
  // cannot take a message before a run starts. A missing type reads as text so
  // old mocks and partial replies keep working.
  function channelTypeInfo(value) {
    const raw = Number(value);
    const type = Number.isFinite(raw) ? raw : 0;
    const direct = DM_TYPES.includes(type);
    return {
      type,
      typeName: TYPE_NAMES[type] || '',
      direct,
      sendable: !BLOCKED_TYPES.includes(type),
    };
  }

  // One short reason when a channel cannot take a message, else ''.
  function channelBlock(info) {
    if (!info || typeof info !== 'object') return '';
    if (info.direct === true) return 'Direct messages are blocked.';
    if (info.sendable !== false) return '';
    const type = Number(info.type);
    if (type === 15) return 'Forum channel. Use a thread ID in the forum.';
    if (type === 16) return 'Media channel. Use a thread ID in the channel.';
    if (type === 2) return 'Voice channel cannot take messages. Use a text channel.';
    if (type === 4) return 'Category cannot take messages. Use a text channel.';
    if (type === 13) return 'Stage channel cannot take messages. Use a text channel.';
    if (type === 14) return 'Directory channel cannot take messages. Use a text channel.';
    return 'This channel type cannot take messages. Use a text channel or thread.';
  }

  function snowflake(value) {
    const id = clean(value);
    return /^\d{15,22}$/.test(id) ? id : '';
  }

  function channelId(value) {
    return snowflake(value);
  }

  function messageId(value) {
    return snowflake(value);
  }

  function token(value) {
    return clean(value);
  }

  // Round 132: audit log reason header. Discord takes a URL-encoded string
  // and caps it at 512 chars.
  function auditReason(value) {
    const reason = clean(value);
    if (!reason) return '';
    return encodeURIComponent(reason.slice(0, 512));
  }

  // Round 132: shared JSON request for the new moderation and role tools.
  // It keeps the same timeout, error and rate-limit shape as the older calls.
  async function jsonRequest(opts, method, url, body, headersExtra, errorMap) {
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const headers = Object.assign({ Authorization: secret }, headersExtra || {});
    const requestOptions = { method, headers, cache: 'no-store' };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      requestOptions.body = JSON.stringify(body);
    }
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    const map = errorMap || {};
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: map[403] || 'No permission.' };
    if (response.status === 404) return { ok: false, status: 404, error: map[404] || 'Not found.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const friendly = friendlyError(json);
      if (friendly) return { ok: false, status: response.status, error: friendly };
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    return { ok: true, status: response.status, json };
  }

  function messageUrl(id, origin) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/messages';
  }

  function channelUrl(id, origin) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    return baseFor(origin) + '/channels/' + cid;
  }

  function userUrl(origin) {
    return baseFor(origin) + '/users/@me';
  }

  // Round 110: forum and media channels take threads, not messages. These
  // helpers build the thread, guild channel list and crosspost URLs.
  function threadsUrl(id, origin) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/threads';
  }

  function guildChannelsUrl(guildIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/channels';
  }

  function crosspostUrl(id, messageIdValue, origin) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    const mid = messageId(messageIdValue);
    if (!mid) throw new Error('Message ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/messages/' + mid + '/crosspost';
  }

  // Round 111: delete one message. Own messages need no extra permission.
  function deleteMessageUrl(id, messageIdValue, origin) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    const mid = messageId(messageIdValue);
    if (!mid) throw new Error('Message ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/messages/' + mid;
  }

  // Round 126: delete 2 to 100 messages in one call.
  function bulkDeleteUrl(id, origin) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/messages/bulk-delete';
  }

  // Round 121: pin one message with the current endpoint. The old
  // /channels/{id}/pins/{id} route is deprecated.
  function pinUrl(id, messageIdValue, origin) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    const mid = messageId(messageIdValue);
    if (!mid) throw new Error('Message ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/messages/pins/' + mid;
  }

  // Round 122: list the pins in one channel. Uses the current
  // /messages/pins route; the old /pins route is deprecated.
  function pinsUrl(id, origin) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/messages/pins';
  }

  // Round 121: edit one message with the current endpoint.
  function editMessageUrl(id, messageIdValue, origin) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    const mid = messageId(messageIdValue);
    if (!mid) throw new Error('Message ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/messages/' + mid;
  }

  // Round 125: read one message by ID. Same route as edit, GET method.
  function getMessageUrl(id, messageIdValue, origin) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    const mid = messageId(messageIdValue);
    if (!mid) throw new Error('Message ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/messages/' + mid;
  }

  // Round 113: add a reaction to a sent message. The emoji is URL encoded;
  // a custom emoji uses the name:id form.
  function reactionUrl(id, messageIdValue, emojiValue, origin) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    const mid = messageId(messageIdValue);
    if (!mid) throw new Error('Message ID is not valid.');
    const emoji = clean(emojiValue);
    if (!emoji) throw new Error('Add an emoji.');
    return baseFor(origin) + '/channels/' + cid + '/messages/' + mid + '/reactions/' + encodeURIComponent(emoji) + '/@me';
  }

  // Round 127: clear reactions on one message or on one emoji.
  function reactionsUrl(id, messageIdValue, origin) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    const mid = messageId(messageIdValue);
    if (!mid) throw new Error('Message ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/messages/' + mid + '/reactions';
  }

  function reactionEmojiUrl(id, messageIdValue, emojiValue, origin) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    const mid = messageId(messageIdValue);
    if (!mid) throw new Error('Message ID is not valid.');
    const emoji = clean(emojiValue);
    if (!emoji) throw new Error('Add an emoji.');
    return baseFor(origin) + '/channels/' + cid + '/messages/' + mid + '/reactions/' + encodeURIComponent(emoji);
  }

  function reactionUsersUrl(id, messageIdValue, emojiValue, limit, origin) {
    const n = Math.max(1, Math.min(100, Math.round(Number(limit) || 25)));
    return reactionEmojiUrl(id, messageIdValue, emojiValue, origin) + '?limit=' + n;
  }

  function userReactionUrl(id, messageIdValue, emojiValue, userIdValue, origin) {
    const uid = snowflake(userIdValue);
    if (!uid) throw new Error('User ID is not valid.');
    return reactionEmojiUrl(id, messageIdValue, emojiValue, origin) + '/' + uid;
  }

  // A nonce is a short id for one send. Discord keeps it for a few minutes
  // and returns the first message when the same nonce arrives again, so a
  // retry after a timeout cannot post the message twice. Max 25 characters.
  const NONCE_MAX = 25;
  // SUPPRESS_NOTIFICATIONS: the message shows but sends no push notification.
  const SILENT_FLAG = 4096;
  // SUPPRESS_EMBEDS: links stay as text and no link preview is added.
  const NO_EMBEDS_FLAG = 4;

  function cleanNonce(value) {
    return String(value == null ? '' : value)
      .replace(/[^A-Za-z0-9_-]/g, '')
      .slice(0, NONCE_MAX);
  }

  // Round 112: file uploads. Discord allows up to 10 files per message, 20 MiB
  // per file by default and 25 MiB for the whole request.
  const MAX_FILES = 10;
  const MAX_FILE_BYTES = 20 * 1024 * 1024;
  const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
  // Round 118: attachment alt text (max 1024 chars) and link buttons. A link
  // button has a label (max 80 chars) and an http(s) URL (max 512 chars). Up
  // to 5 buttons fit in one action row.
  const ATTACHMENT_ALT_MAX = 1024;
  const LINK_BUTTONS_MAX = 5;
  const BUTTON_LABEL_MAX = 80;
  const BUTTON_URL_MAX = 512;
  const STICKERS_MAX = 3;
  const THEME_COLORS_MAX = 5;
  const THEME_ANGLE_MAX = 360;
  const THEME_MIX_MAX = 100;
  const THEME_BASE_MAX = 4;
  // Round 142: components v2 card messages and message flags.
  const CARD_FLAG = 32768;
  const CARD_ACCENT_MAX = 0xFFFFFF;
  const CARD_IMAGE_MAX = 2048;
  const CARD_TEXT_MAX = 4000;
  // Round 145: components v2 extras from the December 2026 changelog.
  // Collapsible (type 24), Overflow Menu (type 25), Menu Action Item
  // (type 26) with link style 3, and Thumbnail (type 11) sizes.
  const CARD_COMPONENTS_MAX = 40;
  const CARD_COLLAPSE_ITEMS_MAX = 10;
  const CARD_COLLAPSE_LABEL_MAX = 100;
  const CARD_COLLAPSE_DESC_MAX = 100;
  const CARD_OVERFLOW_ITEMS_MAX = 8;
  const CARD_OVERFLOW_GROUPS_MAX = 8;
  const CARD_OVERFLOW_LABEL_MAX = 80;
  const CARD_OVERFLOW_DESC_MAX = 100;
  const CARD_OVERFLOW_GROUP_MAX = 80;
  const CARD_OVERFLOW_URL_MAX = 512;
  const CARD_THUMB_MAX = 2048;
  const CARD_THUMB_SIZE_NAMES = ['large responsive', 'large', 'medium responsive', 'medium', 'small'];
  const GROUP_DM_NICK_MAX = 100;
  // Round 146: group DM create takes 1 to 9 access tokens (you plus up to 9
  // other people fills a 10 person group) and an optional nick per user ID.
  const GROUP_DM_TOKENS_MAX = 9;
  const GROUP_DM_NICKS_MAX = 9;
  const GUILD_MEMBER_ROLES_MAX = 100;
  const MESSAGE_FLAG_SILENT = 4096;
  const MESSAGE_FLAG_VOICE = 8192;
  const MESSAGE_FLAG_SNAPSHOT = 16384;
  const MESSAGE_FLAG_CARD = 32768;
  const ATTACHMENT_FLAG_SPOILER = 8;
  const ATTACHMENT_FLAG_EXPLICIT = 16;
  const ATTACHMENT_FLAG_ANIMATED = 32;
  const ATTACHMENT_FLAG_GORE = 64;
  const ATTACHMENT_FLAG_SELF_HARM = 128;
  const EMBED_FLAG_EXPLICIT = 16;
  const EMBED_FLAG_GORE = 64;
  const EMBED_FLAG_SELF_HARM = 128;

  // Round 119: a spoiler file keeps the legacy SPOILER_ name prefix, which
  // works in API v9. The prefix is added once, never twice.
  function uploadName(file, spoiler) {
    const raw = file && file.name ? file.name : 'file';
    if (spoiler !== true) return raw;
    return /^SPOILER_/i.test(raw) ? raw : 'SPOILER_' + raw;
  }

  // Sticker IDs come as a list or a comma/space separated string. Up to 3
  // stickers per message, each a snowflake of 15 to 22 digits.
  function cleanStickerIds(value) {
    if (value == null) return null;
    const list = Array.isArray(value) ? value : String(value).split(/[,\s]+/);
    const ids = list.map((item) => clean(item)).filter(Boolean);
    if (!ids.length) return null;
    if (ids.length > STICKERS_MAX) throw new Error('Use up to 3 sticker IDs.');
    if (ids.some((id) => !/^\d{15,22}$/.test(id))) throw new Error('Sticker IDs must be 15 to 22 digits.');
    return ids;
  }

  function checkFileAlts(files, fileAlts) {
    const list = (Array.isArray(files) ? files : []).filter(Boolean);
    const alts = Array.isArray(fileAlts) ? fileAlts : [];
    for (let i = 0; i < list.length; i += 1) {
      const text = clean(alts[i]);
      if (text.length > ATTACHMENT_ALT_MAX) {
        const name = list[i] && list[i].name ? list[i].name : 'file ' + (i + 1);
        return { ok: false, error: 'Alt text for ' + name + ' is over 1024 characters.' };
      }
    }
    return { ok: true, error: '' };
  }

  // The attachments array for a multipart send. It goes in only when at least
  // one file has alt text, so a plain upload keeps the same body as before.
  function attachmentMeta(files, fileAlts, fileSpoilers) {
    const list = (Array.isArray(files) ? files : []).filter(Boolean);
    const alts = Array.isArray(fileAlts) ? fileAlts : [];
    const spoilers = Array.isArray(fileSpoilers) ? fileSpoilers : [];
    let any = false;
    const meta = list.map((file, index) => {
      const description = clean(alts[index]);
      if (description.length > ATTACHMENT_ALT_MAX) {
        const name = file && file.name ? file.name : 'file ' + (index + 1);
        throw new Error('Alt text for ' + name + ' is over 1024 characters.');
      }
      const spoiler = spoilers[index] === true;
      if (description || spoiler) any = true;
      const item = { id: index, filename: uploadName(file, spoiler) };
      if (description) item.description = description;
      if (spoiler) item.is_spoiler = true;
      return item;
    });
    return any ? meta : null;
  }

  // Link buttons only. They open a URL and need no app to answer a click, so
  // they work in token mode and in webhook mode. The list comes as
  // [{ label, url }] and becomes one action row of style 5 buttons.
  function cleanComponents(value) {
    if (value == null) return null;
    if (!Array.isArray(value)) throw new Error('Components are not valid.');
    const rows = [];
    for (const item of value) {
      if (!item || typeof item !== 'object') continue;
      const label = clean(item.label);
      const url = clean(item.url);
      if (!label && !url) continue;
      rows.push({ label, url });
    }
    if (!rows.length) return null;
    if (rows.length > LINK_BUTTONS_MAX) throw new Error('Use up to 5 buttons.');
    const buttons = rows.map((item, index) => {
      const n = index + 1;
      if (!item.label) throw new Error('Button ' + n + ' needs a label.');
      if (!item.url) throw new Error('Button ' + n + ' needs a URL.');
      if (item.label.length > BUTTON_LABEL_MAX) throw new Error('Button ' + n + ' label is over 80 characters.');
      if (item.url.length > BUTTON_URL_MAX) throw new Error('Button ' + n + ' URL is over 512 characters.');
      if (!/^https?:\/\//i.test(item.url)) throw new Error('Button ' + n + ' URL must start with http:// or https://.');
      return { type: 2, style: 5, label: item.label, url: item.url };
    });
    return [{ type: 1, components: buttons }];
  }

  // Round 145: collapsible items (type 24), link overflow items (type 25
  // with type 26 link items) and the thumbnail (type 11) for the card.
  function cleanCardCollapsible(value) {
    if (value == null) return [];
    if (!Array.isArray(value)) throw new Error('Card collapsible items are not valid.');
    if (value.length > CARD_COLLAPSE_ITEMS_MAX) throw new Error('Use up to 10 collapsible items.');
    const items = [];
    for (let i = 0; i < value.length; i += 1) {
      const raw = value[i] && typeof value[i] === 'object' ? value[i] : {};
      const n = i + 1;
      const label = clean(raw.label);
      const description = clean(raw.description);
      const text = String(raw.text == null ? '' : raw.text).replace(/\r\n?/g, '\n').trim();
      if (!label) throw new Error('Collapsible item ' + n + ' needs a label.');
      if (label.length > CARD_COLLAPSE_LABEL_MAX) throw new Error('Collapsible item ' + n + ' label is over 100 characters.');
      if (description.length > CARD_COLLAPSE_DESC_MAX) throw new Error('Collapsible item ' + n + ' description is over 100 characters.');
      if (!text) throw new Error('Collapsible item ' + n + ' needs text.');
      if (text.length > CARD_TEXT_MAX) throw new Error('Collapsible item ' + n + ' text is over 4000 characters.');
      items.push({ label, description, expanded: raw.expanded === true, text });
    }
    return items;
  }

  function cleanCardOverflow(value) {
    if (value == null) return [];
    if (!Array.isArray(value)) throw new Error('Card overflow items are not valid.');
    if (value.length > CARD_OVERFLOW_ITEMS_MAX) throw new Error('Use up to 8 overflow items.');
    const groups = new Set();
    const items = [];
    for (let i = 0; i < value.length; i += 1) {
      const raw = value[i] && typeof value[i] === 'object' ? value[i] : {};
      const n = i + 1;
      const label = clean(raw.label);
      const url = clean(raw.url);
      const description = clean(raw.description);
      const group = clean(raw.group);
      if (!label) throw new Error('Overflow item ' + n + ' needs a label.');
      if (label.length > CARD_OVERFLOW_LABEL_MAX) throw new Error('Overflow item ' + n + ' label is over 80 characters.');
      if (!url) throw new Error('Overflow item ' + n + ' needs a URL.');
      if (url.length > CARD_OVERFLOW_URL_MAX) throw new Error('Overflow item ' + n + ' URL is over 512 characters.');
      if (!/^https?:\/\//i.test(url)) throw new Error('Overflow item ' + n + ' URL must start with http:// or https://.');
      if (description.length > CARD_OVERFLOW_DESC_MAX) throw new Error('Overflow item ' + n + ' description is over 100 characters.');
      if (group.length > CARD_OVERFLOW_GROUP_MAX) throw new Error('Overflow group label is over 80 characters.');
      if (group) groups.add(group);
      items.push({ label, url, description, group });
    }
    if (groups.size > CARD_OVERFLOW_GROUPS_MAX) throw new Error('Use up to 8 overflow groups.');
    return items;
  }

  function cleanCardThumb(value) {
    if (value == null || value === '') return null;
    const raw = typeof value === 'string' ? { url: value } : (value && typeof value === 'object' && !Array.isArray(value) ? value : null);
    if (!raw) throw new Error('Card thumbnail is not valid.');
    const url = clean(raw.url);
    if (!url) return null;
    if (url.length > CARD_THUMB_MAX) throw new Error('Card thumbnail URL is over 2048 characters.');
    if (!/^https?:\/\//i.test(url) && !/^attachment:\/\//i.test(url)) {
      throw new Error('Card thumbnail must start with http://, https:// or attachment://.');
    }
    if (/^attachment:\/\//i.test(url) && !url.slice('attachment://'.length)) {
      throw new Error('Card thumbnail needs a file name after attachment://.');
    }
    const sizeRaw = raw.size == null || raw.size === '' ? 0 : Number(raw.size);
    if (!Number.isInteger(sizeRaw) || sizeRaw < 0 || sizeRaw > 4) throw new Error('Card thumbnail size must be 0 to 4.');
    return { url, size: sizeRaw, spoiler: raw.spoiler === true };
  }

  // Round 142: components v2 card messages. A card is one container with a
  // text display, an optional image gallery, file components and link
  // buttons. The message flag IS_COMPONENTS_V2 turns it on. content, embeds,
  // stickers, polls and themes are not allowed with this flag. Round 145
  // adds collapsible items, link overflow items and a section thumbnail.
  function cleanCard(value) {
    if (value == null) return null;
    if (typeof value !== 'object' || Array.isArray(value)) throw new Error('Card is not valid.');
    let accent = null;
    if (value.accent != null && value.accent !== '') {
      const n = Number(value.accent);
      if (!Number.isInteger(n) || n < 0 || n > CARD_ACCENT_MAX) throw new Error('Card accent must be a color from 0 to 16777215.');
      accent = n;
    }
    const spoiler = value.spoiler === true;
    const image = clean(value.image);
    if (image) {
      if (image.length > CARD_IMAGE_MAX) throw new Error('Card image URL is over 2048 characters.');
      if (!/^https?:\/\//i.test(image) && !/^attachment:\/\//i.test(image)) {
        throw new Error('Card image must start with http://, https:// or attachment://.');
      }
    }
    const collapsible = cleanCardCollapsible(value.collapsible);
    const overflow = cleanCardOverflow(value.overflow);
    const thumb = cleanCardThumb(value.thumb);
    const card = { accent, spoiler, image };
    if (collapsible.length) card.collapsible = collapsible;
    if (overflow.length) card.overflow = overflow;
    if (thumb) card.thumb = thumb;
    return card;
  }

  // Every component counts toward the 40 total limit: the container, its
  // children, the collapsible, the child components inside each collapsible
  // item, the overflow menu and each menu action item. Collapsible items and
  // overflow groups themselves do not count.
  function cardComponentCount(components) {
    let count = 0;
    for (const item of Array.isArray(components) ? components : []) {
      if (!item || typeof item !== 'object') continue;
      count += 1;
      if (Array.isArray(item.components)) count += cardComponentCount(item.components);
      if (Array.isArray(item.items)) {
        for (const entry of item.items) {
          if (entry && Array.isArray(entry.components)) count += cardComponentCount(entry.components);
        }
      }
      if (Array.isArray(item.groups)) {
        for (const group of item.groups) {
          if (group && Array.isArray(group.components)) count += cardComponentCount(group.components);
        }
      }
    }
    return count;
  }

  function cardComponents(content, card, files, buttons) {
    const info = card && typeof card === 'object' ? card : {};
    const text = String(content == null ? '' : content);
    if (!text.trim()) throw new Error('Add a message for the card.');
    if (text.length > CARD_TEXT_MAX) throw new Error('Card text is over 4000 characters.');
    const children = [];
    const thumb = info.thumb && typeof info.thumb === 'object' ? info.thumb : null;
    if (thumb && clean(thumb.url)) {
      const accessory = { type: 11, media: { url: clean(thumb.url) } };
      const size = Number(thumb.size);
      if (Number.isInteger(size) && size >= 0 && size <= 4) accessory.size = size;
      if (thumb.spoiler === true) accessory.spoiler = true;
      children.push({ type: 9, components: [{ type: 10, content: text }], accessory });
    } else {
      children.push({ type: 10, content: text });
    }
    const image = clean(info.image);
    if (image) {
      children.push({ type: 14, divider: true, spacing: 1 });
      children.push({ type: 12, items: [{ media: { url: image } }] });
    }
    const list = (Array.isArray(files) ? files : []).filter(Boolean);
    for (const file of list) {
      const name = clean(file && file.name);
      if (!name) continue;
      children.push({ type: 13, file: { url: 'attachment://' + name } });
    }
    const collapsible = Array.isArray(info.collapsible) ? info.collapsible : [];
    if (collapsible.length) {
      children.push({
        type: 24,
        items: collapsible.map((raw) => {
          const item = raw && typeof raw === 'object' ? raw : {};
          const entry = {
            label: clean(item.label),
            components: [{ type: 10, content: String(item.text == null ? '' : item.text) }],
          };
          const description = clean(item.description);
          if (description) entry.description = description;
          if (item.expanded === true) entry.expanded = true;
          return entry;
        }),
      });
    }
    const rows = cleanComponents(buttons);
    if (rows) children.push(...rows);
    const overflow = Array.isArray(info.overflow) ? info.overflow : [];
    if (overflow.length) {
      const groups = [];
      const index = new Map();
      for (const raw of overflow) {
        const item = raw && typeof raw === 'object' ? raw : {};
        const label = clean(item.group);
        let group = index.has(label) ? groups[index.get(label)] : null;
        if (!group) {
          group = label ? { label, components: [] } : { components: [] };
          index.set(label, groups.length);
          groups.push(group);
        }
        const entry = { type: 26, label: clean(item.label), style: 3, url: clean(item.url) };
        const description = clean(item.description);
        if (description) entry.description = description;
        group.components.push(entry);
      }
      children.push({ type: 1, components: [{ type: 25, groups }] });
    }
    const container = { type: 17, components: children };
    if (info.accent != null) container.accent_color = info.accent;
    if (info.spoiler === true) container.spoiler = true;
    if (cardComponentCount([container]) > CARD_COMPONENTS_MAX) throw new Error('Cards allow up to 40 components.');
    return [container];
  }

  // Round 120: shared client theme. Colors are 1 to 5 hex values, with or
  // without a leading #. Short #rgb values grow to #rrggbb. The theme is on
  // only when at least one color is set.
  function cleanSharedTheme(value) {
    if (value == null) return null;
    if (typeof value !== 'object' || Array.isArray(value)) throw new Error('Theme is not valid.');
    const rawColors = Array.isArray(value.colors) ? value.colors : [];
    const colors = [];
    for (let i = 0; i < rawColors.length; i += 1) {
      const raw = clean(rawColors[i]).replace(/^#/, '');
      if (!/^[0-9a-f]{3}$|^[0-9a-f]{6}$/i.test(raw)) throw new Error('Theme color ' + (i + 1) + ' must be a hex color.');
      const hex = raw.length === 3 ? raw.split('').map((char) => char + char).join('') : raw;
      colors.push(hex.toUpperCase());
    }
    if (!colors.length) throw new Error('Add at least one theme color.');
    if (colors.length > THEME_COLORS_MAX) throw new Error('Use up to 5 theme colors.');
    const angle = Number(value.gradient_angle);
    if (!Number.isInteger(angle) || angle < 0 || angle > THEME_ANGLE_MAX) throw new Error('Theme angle must be 0 to 360.');
    const mix = Number(value.base_mix);
    if (!Number.isInteger(mix) || mix < 0 || mix > THEME_MIX_MAX) throw new Error('Theme base mix must be 0 to 100.');
    const base = value.base_theme == null || value.base_theme === '' ? 1 : Number(value.base_theme);
    if (!Number.isInteger(base) || base < 0 || base > THEME_BASE_MAX) throw new Error('Theme base must be dark, light, darker or midnight.');
    return { colors, gradient_angle: angle, base_mix: mix, base_theme: base };
  }

  function checkFiles(files) {
    const list = (Array.isArray(files) ? files : []).filter(Boolean);
    const count = list.length;
    let bytes = 0;
    for (const file of list) {
      const size = Number(file && file.size);
      if (!Number.isFinite(size) || size < 0) {
        return { ok: false, count, bytes, error: 'A file has no size.' };
      }
      if (size > MAX_FILE_BYTES) {
        return { ok: false, count, bytes, error: 'A file is over 20 MiB.' };
      }
      bytes += size;
    }
    if (count > MAX_FILES) return { ok: false, count, bytes, error: 'Attach up to 10 files.' };
    if (bytes > MAX_UPLOAD_BYTES) return { ok: false, count, bytes, error: 'Attachments are over 25 MiB in total.' };
    return { ok: true, count, bytes, error: '' };
  }

  // Round 113: poll limits from the Discord docs. A poll has a question
  // (300 chars), 2 to 10 answers (55 chars each) and a duration in hours
  // (1 to 768, default 24).
  const POLL_QUESTION_MAX = 300;
  const POLL_ANSWER_MAX = 55;
  const POLL_ANSWERS_MAX = 10;
  const POLL_DURATION_MAX = 768;

  function cleanPoll(value) {
    if (!value || typeof value !== 'object') return null;
    const question = value.question && typeof value.question === 'object' ? clean(value.question.text) : '';
    const rawAnswers = Array.isArray(value.answers) ? value.answers : [];
    if (!question && !rawAnswers.length) return null;
    if (!question) throw new Error('Add a poll question.');
    if (question.length > POLL_QUESTION_MAX) throw new Error('The poll question is over 300 characters.');
    if (rawAnswers.length < 2) throw new Error('Add at least 2 answers.');
    if (rawAnswers.length > POLL_ANSWERS_MAX) throw new Error('Use up to 10 answers.');
    const answers = rawAnswers.map((answer) => {
      const text = answer && typeof answer === 'object' && answer.poll_media && typeof answer.poll_media === 'object'
        ? clean(answer.poll_media.text)
        : clean(answer);
      if (!text) throw new Error('An answer is empty.');
      if (text.length > POLL_ANSWER_MAX) throw new Error('An answer is over 55 characters.');
      return { poll_media: { text } };
    });
    const rawDuration = value.duration;
    const duration = rawDuration === undefined || rawDuration === null || rawDuration === ''
      ? 24
      : Math.round(Number(rawDuration));
    if (!Number.isFinite(duration) || duration < 1 || duration > POLL_DURATION_MAX) {
      throw new Error('Poll duration must be 1 to 768 hours.');
    }
    return {
      question: { text: question },
      answers,
      duration,
      allow_multiselect: value.allow_multiselect === true,
      layout_type: 1,
    };
  }

  // Round 115: check one rich embed object. Round 116 adds fields (up to 25
  // name/value rows) and an optional ISO8601 timestamp. Empty or missing means
  // no embed. The limits match the Discord embed docs: title 256, description
  // 4096, footer 2048, author 256, field name 256, field value 1024 and 6000
  // chars in total.
  function cleanEmbed(value) {
    if (value == null) return null;
    if (typeof value !== 'object' || Array.isArray(value)) throw new Error('Embed is not valid.');
    const title = clean(value.title);
    const description = String(value.description == null ? '' : value.description)
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t]+\n/g, '\n')
      .trim();
    const footerText = value.footer && typeof value.footer === 'object' ? clean(value.footer.text) : '';
    const footerIcon = value.footer && typeof value.footer === 'object' ? clean(value.footer.icon_url) : '';
    const authorName = value.author && typeof value.author === 'object' ? clean(value.author.name) : '';
    const authorUrl = value.author && typeof value.author === 'object' ? clean(value.author.url) : '';
    const authorIcon = value.author && typeof value.author === 'object' ? clean(value.author.icon_url) : '';
    const url = clean(value.url);
    const imageUrl = value.image && typeof value.image === 'object' ? clean(value.image.url) : '';
    const thumbUrl = value.thumbnail && typeof value.thumbnail === 'object' ? clean(value.thumbnail.url) : '';
    const rawFields = value.fields == null ? [] : value.fields;
    if (!Array.isArray(rawFields)) throw new Error('Embed fields are not valid.');
    if (rawFields.length > EMBED_FIELDS_MAX) throw new Error('The embed has over 25 fields.');
    const fields = rawFields.map((item, index) => {
      const n = index + 1;
      if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('Embed field ' + n + ' is not valid.');
      const name = clean(item.name);
      const fieldValue = String(item.value == null ? '' : item.value)
        .replace(/\r\n?/g, '\n')
        .replace(/[ \t]+\n/g, '\n')
        .trim();
      if (!name) throw new Error('Embed field ' + n + ' needs a name.');
      if (!fieldValue) throw new Error('Embed field ' + n + ' needs a value.');
      if (name.length > EMBED_FIELD_NAME_MAX) throw new Error('Embed field ' + n + ' name is over 256 characters.');
      if (fieldValue.length > EMBED_FIELD_VALUE_MAX) throw new Error('Embed field ' + n + ' value is over 1024 characters.');
      const field = { name, value: fieldValue };
      if (item.inline === true) field.inline = true;
      return field;
    });
    if ((authorUrl || authorIcon) && !authorName) throw new Error('Add an embed author name first.');
    if (footerIcon && !footerText) throw new Error('Add an embed footer text first.');
    if (!title && !description && !footerText && !authorName && !imageUrl && !thumbUrl && !fields.length) {
      throw new Error('Add an embed title, description, footer, author, image or field.');
    }
    if (title.length > EMBED_TITLE_MAX) throw new Error('The embed title is over 256 characters.');
    if (description.length > EMBED_DESCRIPTION_MAX) throw new Error('The embed description is over 4096 characters.');
    if (footerText.length > EMBED_FOOTER_MAX) throw new Error('The embed footer is over 2048 characters.');
    if (authorName.length > EMBED_AUTHOR_MAX) throw new Error('The embed author is over 256 characters.');
    const fieldChars = fields.reduce((sum, field) => sum + field.name.length + field.value.length, 0);
    if (title.length + description.length + footerText.length + authorName.length + fieldChars > EMBED_TOTAL_MAX) {
      throw new Error('The embed text is over 6000 characters.');
    }
    if (url && !/^https?:\/\//i.test(url)) throw new Error('Embed URL must start with http:// or https://.');
    if (authorUrl && !/^https?:\/\//i.test(authorUrl)) throw new Error('Embed author URL must start with http:// or https://.');
    if (imageUrl && !/^(https?:\/\/|attachment:\/\/)/i.test(imageUrl)) {
      throw new Error('Embed image must start with http://, https:// or attachment://.');
    }
    if (thumbUrl && !/^(https?:\/\/|attachment:\/\/)/i.test(thumbUrl)) {
      throw new Error('Embed thumbnail must start with http://, https:// or attachment://.');
    }
    if (authorIcon && !/^(https?:\/\/|attachment:\/\/)/i.test(authorIcon)) {
      throw new Error('Embed author icon must start with http://, https:// or attachment://.');
    }
    if (footerIcon && !/^(https?:\/\/|attachment:\/\/)/i.test(footerIcon)) {
      throw new Error('Embed footer icon must start with http://, https:// or attachment://.');
    }
    let color = null;
    if (value.color != null && value.color !== '') {
      const n = Number(value.color);
      if (!Number.isInteger(n) || n < 0 || n > 0xffffff) throw new Error('Embed color is not valid.');
      color = n;
    }
    const timestamp = clean(value.timestamp);
    if (timestamp && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.test(timestamp)) {
      throw new Error('Embed timestamp is not valid.');
    }
    const embed = {};
    if (title) embed.title = title;
    if (url) embed.url = url;
    if (description) embed.description = description;
    if (color != null) embed.color = color;
    if (footerText) {
      embed.footer = { text: footerText };
      if (footerIcon) embed.footer.icon_url = footerIcon;
    }
    if (imageUrl) embed.image = { url: imageUrl };
    if (thumbUrl) embed.thumbnail = { url: thumbUrl };
    if (authorName) {
      embed.author = { name: authorName };
      if (authorUrl) embed.author.url = authorUrl;
      if (authorIcon) embed.author.icon_url = authorIcon;
    }
    if (fields.length) embed.fields = fields;
    if (timestamp) embed.timestamp = timestamp;
    return embed;
  }

  // The JSON body shared by a plain send and a multipart upload.
  function buildBody(content, options, cid) {
    const opts = options && typeof options === 'object' ? options : {};
    const card = cleanCard(opts.card);
    if (card) {
      if (cleanEmbed(opts.embed)) throw new Error('Cards cannot use an embed.');
      if (cleanPoll(opts.poll)) throw new Error('Cards cannot use a poll.');
      if (cleanStickerIds(opts.stickerIds)) throw new Error('Cards cannot use stickers.');
      if (cleanSharedTheme(opts.theme)) throw new Error('Cards cannot use a theme.');
      const cardBody = {};
      const nonce = cleanNonce(opts.nonce);
      if (nonce) {
        cardBody.nonce = nonce;
        cardBody.enforce_nonce = true;
      }
      const reply = messageId(opts.replyTo);
      if (reply) {
        cardBody.message_reference = {
          message_id: reply,
          channel_id: cid,
          fail_if_not_exists: false,
        };
      }
      if (opts.tts === true) cardBody.tts = true;
      if (opts.noPings === true) {
        cardBody.allowed_mentions = { parse: [] };
        if (reply) cardBody.allowed_mentions.replied_user = false;
      }
      let cardFlags = CARD_FLAG;
      if (opts.silent === true) cardFlags |= SILENT_FLAG;
      cardBody.flags = cardFlags;
      const files = Array.isArray(opts.files) ? opts.files : [];
      const spoilers = Array.isArray(opts.fileSpoilers) ? opts.fileSpoilers : [];
      const named = files.map((file, index) => ({ name: uploadName(file, spoilers[index] === true) }));
      cardBody.components = cardComponents(content, card, named, opts.components);
      return cardBody;
    }
    const body = { content: String(content == null ? '' : content) };
    const nonce = cleanNonce(opts.nonce);
    if (nonce) {
      body.nonce = nonce;
      body.enforce_nonce = true;
    }
    const reply = messageId(opts.replyTo);
    if (reply) {
      body.message_reference = {
        message_id: reply,
        channel_id: cid,
        fail_if_not_exists: false,
      };
    }
    if (opts.tts === true) body.tts = true;
    if (opts.noPings === true) {
      body.allowed_mentions = { parse: [] };
      // A reply pings the replied user by default; no pings turns that off too.
      if (reply) body.allowed_mentions.replied_user = false;
    }
    let flags = 0;
    if (opts.silent === true) flags |= SILENT_FLAG;
    if (opts.noEmbeds === true) flags |= NO_EMBEDS_FLAG;
    if (flags) body.flags = flags;
    const poll = cleanPoll(opts.poll);
    if (poll) body.poll = poll;
    const embed = cleanEmbed(opts.embed);
    if (embed) body.embeds = [embed];
    const components = cleanComponents(opts.components);
    if (components) body.components = components;
    const stickers = cleanStickerIds(opts.stickerIds);
    if (stickers) body.sticker_ids = stickers;
    const theme = cleanSharedTheme(opts.theme);
    if (theme) body.shared_client_theme = theme;
    return body;
  }

  // The token travels in the Authorization header and never in the URL.
  // options: nonce (safe retry), noPings (allowed_mentions parse []),
  // silent (SUPPRESS_NOTIFICATIONS flag), noEmbeds (SUPPRESS_EMBEDS flag),
  // replyTo (message ID for a reply), tts (read the message aloud),
  // origin (same host as the page).
  function buildRequest(id, value, content, options) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    const secret = token(value);
    if (!secret) throw new Error('Add a token.');
    const opts = options && typeof options === 'object' ? options : {};
    const body = buildBody(content, opts, cid);
    return {
      url: messageUrl(cid, opts.origin),
      options: {
        method: 'POST',
        headers: {
          Authorization: secret,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      },
    };
  }

  // Round 112: multipart upload. The browser sets the boundary, so the
  // Content-Type header stays out. payload_json carries the same body fields
  // as a plain send, and files[n] carries each file with its own name.
  function buildUploadRequest(id, value, content, options, files) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    const secret = token(value);
    if (!secret) throw new Error('Add a token.');
    if (typeof FormData !== 'function') throw new Error('File upload is not available.');
    const opts = options && typeof options === 'object' ? options : {};
    const list = (Array.isArray(files) ? files : []).filter(Boolean);
    const check = checkFiles(list);
    if (!check.ok) throw new Error(check.error);
    const spoilers = Array.isArray(opts.fileSpoilers) ? opts.fileSpoilers : [];
    const body = buildBody(content, { ...opts, files: list, fileSpoilers: spoilers }, cid);
    const meta = attachmentMeta(list, opts.fileAlts, spoilers);
    if (meta) body.attachments = meta;
    const form = new FormData();
    form.append('payload_json', JSON.stringify(body));
    list.forEach((file, index) => {
      form.append('files[' + index + ']', file, uploadName(file, spoilers[index] === true));
    });
    return {
      url: messageUrl(cid, opts.origin),
      options: {
        method: 'POST',
        headers: { Authorization: secret },
        body: form,
      },
    };
  }

  // Channel slowmode in seconds from `rate_limit_per_user`: 0 is off.
  function slowmode(value) {
    const n = Math.round(Number(value) || 0);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.min(SLOWMODE_MAX, n);
  }

  // Round 94: Retry-After can arrive as a header (seconds) as well as in the
  // JSON body. Headers are optional on mocked responses, so every read is
  // guarded. A value that is not a finite number >= 0 reads as 0 (no hint).
  function headerRaw(headers, name) {
    if (!headers) return null;
    let raw = null;
    try {
      if (typeof headers.get === 'function') raw = headers.get(name);
      else if (typeof headers === 'object') {
        const want = String(name).toLowerCase();
        const key = Object.keys(headers).find((k) => k.toLowerCase() === want);
        raw = key ? headers[key] : null;
      }
    } catch (_) {
      raw = null;
    }
    return raw == null ? null : raw;
  }

  // RFC 9110: Retry-After is delay-seconds or an HTTP-date. A date in the
  // past reads as 0 (retry now); a bad value reads as 0 (no hint).
  function headerSeconds(headers, name) {
    const raw = headerRaw(headers, name);
    if (raw == null) return 0;
    const text = String(raw).trim();
    if (!text) return 0;
    const n = Number(text);
    if (Number.isFinite(n)) return n >= 0 ? n : 0;
    const at = Date.parse(text);
    if (!Number.isFinite(at)) return 0;
    return Math.max(0, (at - Date.now()) / 1000);
  }

  // Round 95: Discord reports the channel rate-limit bucket on every reply
  // (X-RateLimit-Limit / -Remaining / -Reset-After). Reads are guarded: a
  // response without those headers gives null and changes nothing.
  function rateInfo(headers) {
    const limit = Math.round(headerSeconds(headers, 'x-ratelimit-limit'));
    const rawRemaining = headerRaw(headers, 'x-ratelimit-remaining');
    const remaining = rawRemaining === null || rawRemaining === '' ? NaN : Number(rawRemaining);
    const hasRemaining = Number.isFinite(remaining) && remaining >= 0;
    if (!(limit > 0) && !hasRemaining) return null;
    const max = limit > 0 ? limit : Math.max(1, Math.round(remaining));
    const left = hasRemaining ? Math.min(max, Math.round(remaining)) : max;
    const resetAfter = headerSeconds(headers, 'x-ratelimit-reset-after');
    return { limit: max, remaining: left, resetAfter };
  }

  function retryHeader(headers) {
    return headerSeconds(headers, 'retry-after') || headerSeconds(headers, 'x-ratelimit-reset-after');
  }

  function retryAfter(json, headers) {
    const raw = json && Number(json.retry_after);
    const fromBody = Number.isFinite(raw) && raw >= 0 ? raw : 0;
    const fromHeader = retryHeader(headers);
    const best = Math.max(fromBody, fromHeader);
    return best > 0 ? best : 1;
  }

  function retryDelayMs(result) {
    const seconds = Math.max(1, Math.ceil(Number(result && result.retryAfter) || 1));
    return seconds * 1000 + 250;
  }

  // Discord error bodies carry a short message and, for 400 form errors, a
  // nested `errors` tree with `_errors[0].message` at the bad field. Read the
  // first one so the panel can show the real reason instead of only the code.
  function firstFieldError(node, path, depth) {
    if (!node || typeof node !== 'object' || depth > 6) return '';
    if (Array.isArray(node._errors) && node._errors.length) {
      const message = clean(node._errors[0] && node._errors[0].message);
      if (message) return (path ? path + ': ' : '') + message.slice(0, 120);
    }
    for (const key of Object.keys(node)) {
      if (key === '_errors') continue;
      const found = firstFieldError(node[key], path ? path + '.' + key : key, depth + 1);
      if (found) return found;
    }
    return '';
  }

  function errorDetail(json) {
    if (!json || typeof json !== 'object') return '';
    const parts = [];
    const head = clean(json.message);
    if (head) parts.push(head.slice(0, 120));
    const field = firstFieldError(json.errors, '', 0);
    if (field) parts.push(field);
    return parts.join(': ').slice(0, 240);
  }

  function sentence(text) {
    const raw = String(text == null ? '' : text).trim();
    if (!raw) return '';
    return /[.!?]$/.test(raw) ? raw : raw + '.';
  }

  // Round 111: short, clear text for the Discord error codes a sender meets
  // most. Unknown codes keep the real message from Discord.
  const ERROR_TEXT = {
    10008: 'Message not found. It may be deleted.',
    50001: 'Missing access to that channel.',
    50006: 'Cannot send an empty message.',
    50007: 'Cannot send messages to this user.',
    50013: 'Missing permission in that channel.',
    50034: 'Message is over 2000 characters.',
    50083: 'Thread is archived. Send to an open thread.',
    160005: 'Thread is locked.',
    160014: 'You cannot forward a message you cannot read.',
    30003: 'This channel already has 50 pins.',
    50021: 'Cannot pin a system message.',
    10014: 'Unknown emoji. Check the emoji name.',
  };

  function friendlyError(json) {
    const code = Number(json && json.code);
    return Number.isFinite(code) && ERROR_TEXT[code] ? ERROR_TEXT[code] : '';
  }

  // A 429 is global when the body says so or the headers name the global
  // scope. The wait is the same; the panel can name the cause.
  function isGlobalRateLimit(json, headers) {
    if (json && json.global === true) return true;
    const flag = String(headerRaw(headers, 'x-ratelimit-global') || '').trim().toLowerCase();
    if (flag === 'true') return true;
    const scope = String(headerRaw(headers, 'x-ratelimit-scope') || '').trim().toLowerCase();
    return scope === 'global';
  }

  // Round 94: 5xx and 408 are marked retryable so the run loop retries them a
  // bounded number of times; 429 keeps `retryAfter` from body or headers.
  function classify(status, json, headers) {
    const code = Number(status) || 0;
    if (code >= 200 && code < 300) {
      const rate = rateInfo(headers);
      const id = clean(json && json.id);
      const base = { ok: true, kind: 'sent', status: code };
      if (id) base.id = id;
      if (rate) base.rate = rate;
      return base;
    }
    if (code === 429) {
      return {
        ok: false,
        kind: '429',
        status: code,
        rateLimited: true,
        global: isGlobalRateLimit(json, headers),
        retryAfter: retryAfter(json, headers),
        error: 'Discord rate limit.',
      };
    }
    if (code === 401) {
      return { ok: false, kind: '401', status: code, error: 'Token expired or invalid.' };
    }
    if (code === 403) {
      const friendly = friendlyError(json);
      return { ok: false, kind: '403', status: code, error: friendly || 'No permission in that channel.' };
    }
    if (code === 408) {
      return {
        ok: false,
        kind: '5xx',
        status: code,
        serverError: true,
        retryable: true,
        retryAfter: retryHeader(headers),
        error: 'Discord timed out the request (408). Retrying.',
      };
    }
    if (code >= 500) {
      return {
        ok: false,
        kind: '5xx',
        status: code,
        serverError: true,
        retryable: true,
        retryAfter: retryHeader(headers),
        error: 'Discord server error (' + code + '). Retrying.',
      };
    }
    if (captchaChallenge(json)) {
      return {
        ok: false,
        kind: 'captcha',
        status: code,
        captcha: true,
        error: 'Discord asked for a captcha.',
      };
    }
    const friendly = friendlyError(json);
    if (friendly) {
      return {
        ok: false,
        kind: 'other',
        status: code,
        code: Number(json && json.code) || 0,
        error: friendly,
      };
    }
    const detail = errorDetail(json);
    return {
      ok: false,
      kind: 'other',
      status: code,
      error: 'Discord answered ' + (code || 'no status') + (detail ? ': ' + sentence(detail) : '.'),
    };
  }

  // Round 99: Discord answers a flagged send with a captcha challenge
  // (`captcha_key` plus `captcha_service`, HTTP 400). It is not retryable:
  // the run pauses until the person solves it in Discord.
  function captchaChallenge(json) {
    if (!json || typeof json !== 'object') return false;
    if (Array.isArray(json.captcha_key) && json.captcha_key.length) return true;
    if (typeof json.captcha_key === 'string' && json.captcha_key) return true;
    return /captcha/i.test(String(json.captcha_service || ''));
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
    const files = (Array.isArray(opts.files) ? opts.files : []).filter(Boolean);
    let request;
    try {
      const requestOptions = {
        nonce: opts.nonce,
        noPings: opts.noPings,
        silent: opts.silent,
        noEmbeds: opts.noEmbeds,
        replyTo: opts.replyTo,
        tts: opts.tts,
        poll: opts.poll,
        embed: opts.embed,
        components: opts.components,
        stickerIds: opts.stickerIds,
        theme: opts.theme,
        card: opts.card,
        fileAlts: opts.fileAlts,
        fileSpoilers: opts.fileSpoilers,
        origin: opts.origin,
      };
      request = files.length
        ? buildUploadRequest(opts.channelId, opts.token, opts.content, requestOptions, files)
        : buildRequest(opts.channelId, opts.token, opts.content, requestOptions);
    } catch (error) {
      return { ok: false, kind: 'other', error: error.message };
    }
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, kind: 'other', error: 'fetch is not available.' };
    // Round 94: a hung request must not stall the run forever. Each send gets
    // an AbortController; on timeout the loop can retry a bounded number of
    // times and then move to the next line.
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const sendOptions = controller
      ? { ...request.options, signal: controller.signal }
      : request.options;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(request.url, sendOptions);
      // The timer stays on while the body is read: a reply that sends headers
      // and then hangs must not stall the run loop.
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    return classify(response.status, json, response.headers);
  }

  // Round 114: read a webhook with its token. It shows the webhook name and
  // channel before a run. The webhook URL stays out of the result.
  async function webhookInfo(options) {
    const opts = options || {};
    let url;
    try {
      url = webhookBase(opts.webhookUrl, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { headers: {}, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Webhook token is invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'Missing access to that webhook.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Webhook not found. Check the webhook URL.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    return {
      ok: true,
      id: clean(json && json.id),
      name: clean(json && json.name),
      channelId: clean(json && json.channel_id),
      guildId: clean(json && json.guild_id),
      type: Number(json && json.type) || 0,
    };
  }

  // Round 128: manage channel webhooks with the saved token. The webhook
  // token is a secret; the panel only uses it to fill the webhook URL field.
  function channelWebhooksUrl(id, origin) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/webhooks';
  }

  function webhookUrl(id, origin) {
    const wid = snowflake(id);
    if (!wid) throw new Error('Webhook ID is not valid.');
    return baseFor(origin) + '/webhooks/' + wid;
  }

  function webhookFromJson(json, origin) {
    const item = json && typeof json === 'object' ? json : {};
    const id = snowflake(item.id);
    if (!id) return null;
    const tokenValue = clean(item.token);
    return {
      id,
      name: clean(item.name) || 'webhook',
      channelId: clean(item.channel_id),
      guildId: clean(item.guild_id),
      type: Number(item.type) || 1,
      token: tokenValue,
      url: tokenValue ? baseFor(origin) + '/webhooks/' + id + '/' + tokenValue : '',
      avatar: clean(item.avatar),
      applicationId: clean(item.application_id),
    };
  }

  async function listWebhooks(options) {
    const opts = options || {};
    let url;
    try {
      url = channelWebhooksUrl(opts.channelId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'GET', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to read channel webhooks.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Channel not found. Check the channel ID.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const raw = Array.isArray(json) ? json : [];
    const webhooks = [];
    for (const item of raw) {
      const row = webhookFromJson(item, opts.origin);
      if (row) webhooks.push(row);
    }
    return { ok: true, webhooks, count: webhooks.length };
  }

  async function createWebhook(options) {
    const opts = options || {};
    let url;
    try {
      url = channelWebhooksUrl(opts.channelId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const name = clean(opts.name);
    if (!name) return { ok: false, error: 'Add a webhook name.' };
    if (name.length > 80) return { ok: false, error: 'Webhook name must be 1 to 80 characters.' };
    if (/clyde|discord/i.test(name)) return { ok: false, error: 'Webhook name cannot contain clyde or discord.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = {
      method: 'POST',
      headers: { Authorization: secret, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
      cache: 'no-store',
    };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to create a webhook.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Channel not found. Check the channel ID.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const friendly = friendlyError(json);
      if (friendly) return { ok: false, status: response.status, error: friendly };
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const webhook = webhookFromJson(json, opts.origin);
    if (!webhook) return { ok: false, error: 'Discord did not return a webhook.' };
    return { ok: true, webhook, id: webhook.id, name: webhook.name, url: webhook.url };
  }

  async function deleteWebhook(options) {
    const opts = options || {};
    let url;
    try {
      url = webhookUrl(opts.webhookId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'DELETE', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to delete that webhook.' };
    if (response.status === 404) {
      if (Number(json && json.code) === 10015) return { ok: true, already: true, id: snowflake(opts.webhookId) };
      return { ok: false, status: 404, error: 'Webhook not found.' };
    }
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    return { ok: true, id: snowflake(opts.webhookId) };
  }

  // Round 114: execute a webhook. The webhook URL holds the secret token, so
  // it is never logged or returned. wait=true returns the message object with
  // its id, so delete sent and delete after can use it.
  async function sendWebhook(options) {
    const opts = options || {};
    if (opts.dryRun) return { ok: true, dry: true, kind: 'dry' };
    if (opts.theme) return { ok: false, kind: 'other', error: 'Themes need token mode.' };
    let url;
    try {
      url = webhookExecuteUrl(opts.webhookUrl, {
        origin: opts.origin,
        threadId: opts.threadId,
        withComponents: Boolean(opts.card) || (Array.isArray(opts.components) && opts.components.length > 0),
      });
    } catch (error) {
      return { ok: false, kind: 'other', error: error.message };
    }
    const parsed = parseWebhookUrl(opts.webhookUrl);
    const threadName = clean(opts.threadName).slice(0, 100);
    const tags = (Array.isArray(opts.appliedTags) ? opts.appliedTags : []).map((tag) => clean(tag)).filter(Boolean);
    if (tags.length > 5) return { ok: false, kind: 'other', error: 'Use up to 5 tag IDs.' };
    if (tags.some((tag) => !/^\d{15,22}$/.test(tag))) return { ok: false, kind: 'other', error: 'Tag IDs must be 15 to 22 digits.' };
    if (tags.length && !threadName) return { ok: false, kind: 'other', error: 'Tag IDs need a thread name.' };
    if (threadName && parsed && parsed.threadId) return { ok: false, kind: 'other', error: 'Use a thread ID in the URL or a thread name, not both.' };
    const files = (Array.isArray(opts.files) ? opts.files : []).filter(Boolean);
    const spoilers = Array.isArray(opts.fileSpoilers) ? opts.fileSpoilers : [];
    let body;
    try {
      const card = cleanCard(opts.card);
      if (card) {
        if (cleanEmbed(opts.embed)) return { ok: false, kind: 'other', error: 'Cards cannot use an embed.' };
        if (cleanPoll(opts.poll)) return { ok: false, kind: 'other', error: 'Cards cannot use a poll.' };
        if (cleanStickerIds(opts.stickerIds)) return { ok: false, kind: 'other', error: 'Stickers need token mode.' };
        if (cleanSharedTheme(opts.theme)) return { ok: false, kind: 'other', error: 'Themes need token mode.' };
        body = {};
        const username = clean(opts.username).slice(0, 80);
        if (username) body.username = username;
        const avatar = clean(opts.avatarUrl).slice(0, 2048);
        if (avatar) body.avatar_url = avatar;
        if (threadName) body.thread_name = threadName;
        if (tags.length) body.applied_tags = tags;
        if (opts.tts === true) body.tts = true;
        if (opts.noPings === true) body.allowed_mentions = { parse: [] };
        let cardFlags = CARD_FLAG;
        if (opts.silent === true) cardFlags |= SILENT_FLAG;
        body.flags = cardFlags;
        const named = files.map((file, index) => ({ name: uploadName(file, spoilers[index] === true) }));
        body.components = cardComponents(opts.content, card, named, opts.components);
        const meta = attachmentMeta(files, opts.fileAlts, spoilers);
        if (meta) body.attachments = meta;
      } else {
        body = { content: String(opts.content == null ? '' : opts.content) };
        const username = clean(opts.username).slice(0, 80);
        if (username) body.username = username;
        const avatar = clean(opts.avatarUrl).slice(0, 2048);
        if (avatar) body.avatar_url = avatar;
        if (threadName) body.thread_name = threadName;
        if (tags.length) body.applied_tags = tags;
        if (opts.tts === true) body.tts = true;
        if (opts.noPings === true) body.allowed_mentions = { parse: [] };
        let flags = 0;
        if (opts.silent === true) flags |= SILENT_FLAG;
        if (opts.noEmbeds === true) flags |= NO_EMBEDS_FLAG;
        if (flags) body.flags = flags;
        const poll = cleanPoll(opts.poll);
        if (poll) body.poll = poll;
        const embed = cleanEmbed(opts.embed);
        if (embed) body.embeds = [embed];
        const components = cleanComponents(opts.components);
        if (components) body.components = components;
        const stickers = cleanStickerIds(opts.stickerIds);
        if (stickers) return { ok: false, kind: 'other', error: 'Stickers need token mode.' };
        const meta = attachmentMeta(files, opts.fileAlts, spoilers);
        if (meta) body.attachments = meta;
      }
    } catch (error) {
      return { ok: false, kind: 'other', error: error.message };
    }
    let requestOptions;
    if (files.length) {
      const check = checkFiles(files);
      if (!check.ok) return { ok: false, kind: 'other', error: check.error };
      if (typeof FormData !== 'function') return { ok: false, kind: 'other', error: 'File upload is not available.' };
      const form = new FormData();
      form.append('payload_json', JSON.stringify(body));
      files.forEach((file, index) => {
        form.append('files[' + index + ']', file, uploadName(file, spoilers[index] === true));
      });
      requestOptions = { method: 'POST', headers: {}, body: form, cache: 'no-store' };
    } else {
      requestOptions = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        cache: 'no-store',
      };
    }
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, kind: 'other', error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    const result = classify(response.status, json, response.headers);
    if (result.ok) return result;
    if (result.status === 401) return { ...result, kind: 'other', error: 'Webhook token is invalid. Check the webhook URL.' };
    if (result.status === 403) return { ...result, kind: 'other', error: 'Missing access to that webhook.' };
    if (result.status === 404) return { ...result, kind: 'other', error: 'Webhook not found. Check the webhook URL.' };
    return result;
  }

  // Round 114: delete a message created by a webhook. A 404 with code 10008
  // counts as already gone, the same as a normal delete.
  async function deleteWebhookMessage(options) {
    const opts = options || {};
    let url;
    try {
      url = webhookMessageUrl(opts.webhookUrl, opts.messageId, { origin: opts.origin, threadId: opts.threadId });
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const mid = messageId(opts.messageId);
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'DELETE', headers: {}, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Webhook token is invalid.' };
    if (response.status === 403) {
      const friendly = friendlyError(json);
      return { ok: false, status: 403, error: friendly || 'Missing access to that webhook.' };
    }
    if (response.status === 404) {
      if (Number(json && json.code) === 10008) return { ok: true, already: true, id: mid };
      const friendly = friendlyError(json);
      return { ok: false, status: 404, error: friendly || 'Webhook message not found.' };
    }
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const friendly = friendlyError(json);
      if (friendly) return { ok: false, status: response.status, error: friendly };
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    return { ok: true, id: mid };
  }

  async function channelInfo(options) {
    const opts = options || {};
    const id = channelId(opts.channelId);
    if (!id) return { ok: false, error: 'Channel ID is not valid.' };
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    // The channel check gets the same 15 s timeout as a send, so a hung reply
    // cannot leave the Check channel button or Start stuck.
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(channelUrl(id, opts.origin), requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission in that channel.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Channel not found. Check the channel ID.' };
    if (response.status < 200 || response.status >= 300) {
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const kind = channelTypeInfo(json && json.type);
    const tags = Array.isArray(json && json.available_tags)
      ? json.available_tags
        .map((tag) => ({ id: clean(tag && tag.id), name: clean(tag && tag.name) }))
        .filter((tag) => tag.id)
        .slice(0, 20)
      : [];
    return {
      ok: true,
      id,
      name: clean(json && json.name),
      type: kind.type,
      typeName: kind.typeName,
      direct: kind.direct,
      sendable: kind.sendable,
      nsfw: Boolean(json && json.nsfw === true),
      guildId: clean(json && json.guild_id),
      parentId: clean(json && json.parent_id),
      topic: clean(json && json.topic).slice(0, 200),
      slowmode: slowmode(json && json.rate_limit_per_user),
      flags: Number(json && json.flags) || 0,
      flagNames: channelFlagNames(json && json.flags),
      availableTags: tags,
      thread: json && json.thread_metadata
        ? {
          archived: Boolean(json.thread_metadata.archived === true),
          locked: Boolean(json.thread_metadata.locked === true),
          autoArchive: Math.round(Number(json.thread_metadata.auto_archive_duration) || 0),
          archiveTimestamp: clean(json.thread_metadata.archive_timestamp),
        }
        : null,
      ...channelInfoExtrasFromJson(json),
    };
  }

  // Round 131: read the full channel settings for the edit tool. The topic
  // keeps all 1024 chars so a save does not cut it.
  async function getChannel(options) {
    const opts = options || {};
    const id = channelId(opts.channelId);
    if (!id) return { ok: false, error: 'Channel ID is not valid.' };
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'GET', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(channelUrl(id, opts.origin), requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to read that channel.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Channel not found. Check the channel ID.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const friendly = friendlyError(json);
      if (friendly) return { ok: false, status: response.status, error: friendly };
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const kind = channelTypeInfo(json && json.type);
    return {
      ok: true,
      id,
      name: clean(json && json.name),
      type: kind.type,
      typeName: kind.typeName,
      direct: kind.direct,
      guildId: clean(json && json.guild_id),
      parentId: clean(json && json.parent_id),
      topic: clean(json && json.topic).slice(0, 1024),
      nsfw: Boolean(json && json.nsfw === true),
      slowmode: slowmode(json && json.rate_limit_per_user),
      flags: Number(json && json.flags) || 0,
      ...channelExtrasFromJson(json),
    };
  }

  // Round 109: read the account behind the token. It shows who will send and
  // catches an expired token before a run. The token stays in the header and
  // never enters the result.
  async function currentUser(options) {
    const opts = options || {};
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(userUrl(opts.origin), requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    return {
      ok: true,
      id: clean(json && json.id),
      username: clean(json && json.username),
      globalName: clean(json && json.global_name),
      discriminator: clean(json && json.discriminator),
      bot: Boolean(json && json.bot === true),
    };
  }

  // Round 110: start a thread in a forum or media channel. The first queue
  // line becomes the starter message. The token stays in the header.
  async function createForumThread(options) {
    const opts = options || {};
    const cid = channelId(opts.channelId);
    if (!cid) return { ok: false, error: 'Channel ID is not valid.' };
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const name = clean(opts.name).slice(0, 100);
    if (!name) return { ok: false, error: 'Add a thread name.' };
    if (opts.theme) return { ok: false, error: 'Themes are not supported in forum starters.' };
    const content = String(opts.content == null ? '' : opts.content);
    if (!content.trim()) return { ok: false, error: 'Add a starter message.' };
    if (content.length > 2000) return { ok: false, error: 'The starter message is over 2000 characters.' };
    const files = (Array.isArray(opts.files) ? opts.files : []).filter(Boolean);
    if (files.length) {
      const check = checkFiles(files);
      if (!check.ok) return { ok: false, error: check.error };
      if (typeof FormData !== 'function') return { ok: false, error: 'File upload is not available.' };
    }
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    let embed = null;
    let components = null;
    let stickers = null;
    let meta = null;
    let card = null;
    const spoilers = Array.isArray(opts.fileSpoilers) ? opts.fileSpoilers : [];
    try {
      card = cleanCard(opts.card);
      embed = cleanEmbed(opts.embed);
      components = cleanComponents(opts.components);
      stickers = cleanStickerIds(opts.stickerIds);
      meta = attachmentMeta(files, opts.fileAlts, spoilers);
      if (card) {
        if (embed) return { ok: false, error: 'Cards cannot use an embed.' };
        if (stickers) return { ok: false, error: 'Cards cannot use stickers.' };
      }
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const body = { name, message: {} };
    if (card) {
      const named = files.map((file, index) => ({ name: uploadName(file, spoilers[index] === true) }));
      body.message.flags = CARD_FLAG | (opts.silent === true ? SILENT_FLAG : 0);
      body.message.components = cardComponents(content, card, named, opts.components);
    } else {
      body.message.content = content;
      if (embed) body.message.embeds = [embed];
      if (components) body.message.components = components;
      if (stickers) body.message.sticker_ids = stickers;
    }
    if (meta) body.message.attachments = meta;
    const tags = (Array.isArray(opts.appliedTags) ? opts.appliedTags : [])
      .map((tag) => clean(tag))
      .filter(Boolean)
      .slice(0, 5);
    if (tags.length) body.applied_tags = tags;
    const archive = Number(opts.autoArchiveDuration);
    if ([60, 1440, 4320, 10080].includes(archive)) body.auto_archive_duration = archive;
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    let requestOptions;
    if (files.length) {
      const form = new FormData();
      form.append('payload_json', JSON.stringify(body));
      files.forEach((file, index) => {
        form.append('files[' + index + ']', file, uploadName(file, spoilers[index] === true));
      });
      requestOptions = { method: 'POST', headers: { Authorization: secret }, body: form, cache: 'no-store' };
    } else {
      requestOptions = {
        method: 'POST',
        headers: { Authorization: secret, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        cache: 'no-store',
      };
    }
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(threadsUrl(cid, opts.origin), requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to create a thread in that channel.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Channel not found. Check the channel ID.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const id = clean(json && json.id);
    if (!id) return { ok: false, error: 'Discord did not return the new thread.' };
    const type = Number(json && json.type) || 11;
    const kind = channelTypeInfo(type);
    return {
      ok: true,
      id,
      name: clean(json && json.name) || name,
      type: kind.type,
      typeName: kind.typeName,
      direct: kind.direct,
      sendable: kind.sendable,
      nsfw: Boolean(json && json.nsfw === true),
      guildId: clean(json && json.guild_id),
      parentId: clean(json && json.parent_id) || cid,
      topic: clean(json && json.topic).slice(0, 200),
      slowmode: slowmode(json && json.rate_limit_per_user),
      flags: Number(json && json.flags) || 0,
      availableTags: [],
      messageId: clean(json && json.message && json.message.id),
    };
  }

  // Round 110: list the channels of a server so the panel can offer a picker
  // instead of asking for a channel ID from memory. Threads are not included.
  async function guildChannels(options) {
    const opts = options || {};
    const gid = snowflake(opts.guildId);
    if (!gid) return { ok: false, error: 'Guild ID is not valid.' };
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(guildChannelsUrl(gid, opts.origin), requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to read that server.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Server not found.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    if (!Array.isArray(json)) return { ok: false, error: 'Discord did not return a channel list.' };
    const channels = json
      .map((raw) => {
        const kind = channelTypeInfo(raw && raw.type);
        return {
          id: clean(raw && raw.id),
          name: clean(raw && raw.name),
          type: kind.type,
          typeName: kind.typeName,
          sendable: kind.sendable,
          nsfw: Boolean(raw && raw.nsfw === true),
          position: Number(raw && raw.position) || 0,
          parentId: clean(raw && raw.parent_id),
          slowmode: slowmode(raw && raw.rate_limit_per_user),
        };
      })
      .filter((channel) => channel.id)
      .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
    return { ok: true, channels };
  }

  // Round 110: publish a message in an announcement channel to every server
  // that follows it. A message that is already published counts as done.
  async function crosspostMessage(options) {
    const opts = options || {};
    const cid = channelId(opts.channelId);
    if (!cid) return { ok: false, error: 'Channel ID is not valid.' };
    const mid = messageId(opts.messageId);
    if (!mid) return { ok: false, error: 'Message ID is not valid.' };
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'POST', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(crosspostUrl(cid, mid, opts.origin), requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to publish in that channel.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Message or channel not found.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      if (Number(json && json.code) === 40033) return { ok: true, already: true, id: mid };
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    return { ok: true, id: clean(json && json.id) || mid };
  }

  // Round 111: delete one message. A 404 with code 10008 means the message is
  // already gone, so the caller can count it as done. The token stays in the
  // header and never enters the result.
  async function deleteMessage(options) {
    const opts = options || {};
    const cid = channelId(opts.channelId);
    if (!cid) return { ok: false, error: 'Channel ID is not valid.' };
    const mid = messageId(opts.messageId);
    if (!mid) return { ok: false, error: 'Message ID is not valid.' };
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'DELETE', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(deleteMessageUrl(cid, mid, opts.origin), requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) {
      const friendly = friendlyError(json);
      return { ok: false, status: 403, error: friendly || 'No permission to delete that message.' };
    }
    if (response.status === 404) {
      if (Number(json && json.code) === 10008) return { ok: true, already: true, id: mid };
      const friendly = friendlyError(json);
      return { ok: false, status: 404, error: friendly || 'Message or channel not found.' };
    }
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const friendly = friendlyError(json);
      if (friendly) return { ok: false, status: response.status, error: friendly };
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    return { ok: true, id: mid };
  }

  // Round 113: add one reaction to a sent message. A 204 is a success. The
  // token stays in the header and the emoji is URL encoded in the path.
  async function addReaction(options) {
    const opts = options || {};
    let url;
    try {
      url = reactionUrl(opts.channelId, opts.messageId, opts.emoji, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'PUT', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    return classify(response.status, json, response.headers);
  }

  // Round 127: remove your own reaction, clear one emoji or clear all.
  async function reactionAction(options, mode) {
    const opts = options || {};
    let url;
    try {
      if (mode === 'remove') url = reactionUrl(opts.channelId, opts.messageId, opts.emoji, opts.origin);
      else if (mode === 'emoji') url = reactionEmojiUrl(opts.channelId, opts.messageId, opts.emoji, opts.origin);
      else if (mode === 'user') url = userReactionUrl(opts.channelId, opts.messageId, opts.emoji, opts.userId, opts.origin);
      else url = reactionsUrl(opts.channelId, opts.messageId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'DELETE', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    return classify(response.status, json, response.headers);
  }

  function removeReaction(options) {
    return reactionAction(options, 'remove');
  }

  function clearReactionEmoji(options) {
    return reactionAction(options, 'emoji');
  }

  function clearReactions(options) {
    return reactionAction(options, 'all');
  }

  // Round 127: remove another user's reaction. Needs Manage Messages.
  function removeUserReaction(options) {
    return reactionAction(options, 'user');
  }

  // Round 127: list the users who reacted with one emoji. Limit is 1 to 100.
  async function listReactionUsers(options) {
    const opts = options || {};
    let url;
    try {
      url = reactionUsersUrl(opts.channelId, opts.messageId, opts.emoji, opts.limit, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'GET', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to read reactions.' };
    if (response.status === 404) {
      const code = Number(json && json.code);
      return {
        ok: false,
        status: 404,
        error: friendlyError(json) || (code === 10003 ? 'Channel not found. Check the channel ID.' : 'Message not found. It may be deleted.'),
      };
    }
    if (response.status === 400) {
      const friendly = friendlyError(json);
      if (friendly) return { ok: false, status: 400, error: friendly };
    }
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const raw = Array.isArray(json) ? json : [];
    const users = [];
    for (const item of raw) {
      const uid = clean(item && item.id);
      if (!uid) continue;
      const name = clean(item && (item.global_name || item.username)) || 'user ' + uid;
      users.push({
        id: uid,
        name,
        username: clean(item && item.username),
        bot: Boolean(item && item.bot),
      });
    }
    return { ok: true, users, count: users.length };
  }

  // Round 120: forward one message to the target channel. A forward carries
  // only a message_reference with type 1, the source message ID and the
  // source channel ID. Extra content is not allowed on a forward.
  function forwardBody(messageIdValue, fromChannelIdValue) {
    const message = messageId(messageIdValue);
    if (!message) throw new Error('Forward message ID must be 15 to 22 digits.');
    const from = channelId(fromChannelIdValue);
    if (!from) throw new Error('From channel ID must be 15 to 22 digits.');
    return { message_reference: { type: 1, message_id: message, channel_id: from } };
  }

  async function forwardMessage(options) {
    const opts = options || {};
    const target = channelId(opts.channelId);
    if (!target) return { ok: false, error: 'Channel ID is not valid.' };
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const from = opts.fromChannelId ? channelId(opts.fromChannelId) : target;
    let body;
    try {
      body = forwardBody(opts.messageId, from);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = {
      method: 'POST',
      headers: { Authorization: secret, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(messageUrl(target, opts.origin), requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    return classify(response.status, json, response.headers);
  }

  // Round 122: pin and unpin share one request helper. Uses the current
  // /messages/pins route. A success is 204 and a failure keeps the Discord
  // error text.
  async function pinRequest(method, options) {
    const opts = options || {};
    let url;
    try {
      url = pinUrl(opts.channelId, opts.messageId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method, headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    return classify(response.status, json, response.headers);
  }

  async function pinMessage(options) {
    return pinRequest('PUT', options);
  }

  async function unpinMessage(options) {
    return pinRequest('DELETE', options);
  }

  // Round 122: read the pins in one channel. Returns short rows for the panel:
  // id, author, text snippet and the time it was pinned.
  async function listPins(options) {
    const opts = options || {};
    let url;
    try {
      const cid = channelId(opts.channelId);
      if (!cid) throw new Error('Channel ID is not valid.');
      const limit = Math.max(1, Math.min(50, Math.round(Number(opts.limit) || 50)));
      const query = ['limit=' + limit];
      const before = clean(opts.before);
      if (before) query.push('before=' + encodeURIComponent(before));
      url = pinsUrl(cid, opts.origin) + '?' + query.join('&');
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'GET', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      return classify(response.status, json, response.headers);
    }
    const items = Array.isArray(json && json.items) ? json.items : [];
    const pins = [];
    for (const item of items) {
      const msg = item && item.message ? item.message : {};
      const id = messageId(msg.id);
      if (!id) continue;
      const author = msg.author ? clean(msg.author.global_name || msg.author.username) : '';
      const content = clean(msg.content).replace(/\s+/g, ' ').slice(0, 120);
      pins.push({
        id,
        author,
        content,
        pinnedAt: item && item.pinned_at ? String(item.pinned_at) : '',
      });
    }
    return { ok: true, pins, count: pins.length, hasMore: Boolean(json && json.has_more) };
  }

  // Round 123: read recent channel messages for the message picker. The
  // endpoint returns newest first. Limit is 1 to 100.
  function messagesUrl(id, origin) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/messages';
  }

  // Round 126: channel invite routes and invite code checks.
  function channelInvitesUrl(id, origin) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/invites';
  }

  function inviteCode(value) {
    const code = clean(value);
    return /^[A-Za-z0-9_-]{2,64}$/.test(code) ? code : '';
  }

  function inviteUrl(codeValue, origin) {
    const code = inviteCode(codeValue);
    if (!code) throw new Error('Invite code is not valid.');
    return baseFor(origin) + '/invites/' + code;
  }

  // Round 132: read an invite code from a bare code or a full invite link.
  function inviteCodeFromInput(value) {
    const raw = clean(value);
    if (!raw) return '';
    const direct = inviteCode(raw);
    if (direct) return direct;
    let url;
    try {
      url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : 'https://' + raw);
    } catch (_) {
      return '';
    }
    const host = url.hostname.toLowerCase();
    const parts = url.pathname.split('/').filter(Boolean);
    if (!parts.length) return '';
    if (host === 'discord.gg' || host === 'www.discord.gg') return inviteCode(parts[0]);
    if (/^(?:(?:ptb|canary)\.)?discord(?:app)?\.com$/.test(host) && parts[0] === 'invite' && parts[1]) {
      return inviteCode(parts[1]);
    }
    return '';
  }

  function parseIdList(value, max) {
    if (value == null) return { ok: true, ids: [] };
    const raw = Array.isArray(value) ? value : String(value).split(/[,\s]+/);
    const ids = [];
    for (const item of raw) {
      const text = clean(item);
      if (!text) continue;
      const id = snowflake(text);
      if (!id) return { ok: false, error: 'bad' };
      if (!ids.includes(id)) ids.push(id);
    }
    if (ids.length > max) return { ok: false, error: 'max' };
    return { ok: true, ids };
  }

  function inviteInfoUrl(codeValue, origin) {
    const code = inviteCode(codeValue);
    if (!code) throw new Error('Invite code is not valid.');
    return baseFor(origin) + '/invites/' + code + '?with_counts=true';
  }

  // Round 132: read one invite with member counts. The token is optional
  // because Discord lets anyone read an invite.
  async function inviteInfo(options) {
    const opts = options || {};
    const code = inviteCodeFromInput(opts.code);
    if (!code) return { ok: false, error: 'Invite code is not valid.' };
    let url;
    try {
      url = inviteInfoUrl(code, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const headers = {};
    if (secret) headers.Authorization = secret;
    const requestOptions = { method: 'GET', headers, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to read that invite.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Invite not found. Check the code.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const friendly = friendlyError(json);
      if (friendly) return { ok: false, status: response.status, error: friendly };
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const base = inviteFromJson(json, '');
    if (!base) return { ok: false, status: response.status, error: 'Discord did not return an invite code.' };
    const guild = json && json.guild
      ? { id: clean(json.guild.id), name: clean(json.guild.name) }
      : null;
    const channel = json && json.channel
      ? { id: clean(json.channel.id), name: clean(json.channel.name), type: Number(json.channel.type) || 0 }
      : null;
    const inviter = json && json.inviter
      ? { id: clean(json.inviter.id), username: clean(json.inviter.username), globalName: clean(json.inviter.global_name) }
      : null;
    const roles = Array.isArray(json && json.roles)
      ? json.roles
        .map((role) => ({ id: snowflake(role && role.id), name: clean(role && role.name) }))
        .filter((role) => role.id)
      : [];
    return {
      ok: true,
      invite: Object.assign({}, base, {
        guild,
        channel,
        inviter,
        roles,
        approximateMemberCount: Math.max(0, Math.round(Number(json && json.approximate_member_count) || 0)),
        approximatePresenceCount: Math.max(0, Math.round(Number(json && json.approximate_presence_count) || 0)),
      }),
    };
  }

  function inviteFromJson(json, fallbackChannelId) {
    const code = inviteCode(json && json.code);
    if (!code) return null;
    const chan = clean(json && json.channel && json.channel.id) || channelId(fallbackChannelId);
    const uses = Math.max(0, Math.round(Number(json && json.uses) || 0));
    const maxUses = Math.max(0, Math.round(Number(json && json.max_uses) || 0));
    const maxAge = Math.max(0, Math.round(Number(json && json.max_age) || 0));
    return {
      code,
      url: 'https://discord.gg/' + code,
      channelId: chan,
      uses,
      maxUses,
      maxAge,
      temporary: Boolean(json && json.temporary === true),
      createdAt: clean(json && json.created_at),
      expiresAt: clean(json && json.expires_at),
    };
  }

  // Round 142: member flags. 1 did rejoin, 2 completed onboarding, 4 bypasses
  // verification, 8 started onboarding.
  function memberFlagNames(flags) {
    const n = Number(flags) || 0;
    const out = [];
    if (n & 1) out.push('rejoined');
    if (n & 2) out.push('onboarding done');
    if (n & 4) out.push('bypasses verification');
    if (n & 8) out.push('onboarding started');
    return out;
  }

  function messageExtras(json) {
    const item = json && typeof json === 'object' ? json : {};
    const ref = item.message_reference && typeof item.message_reference === 'object' ? item.message_reference : null;
    const snapshots = Array.isArray(item.message_snapshots) ? item.message_snapshots : [];
    const stickers = Array.isArray(item.sticker_items) ? item.sticker_items : [];
    const embeds = Array.isArray(item.embeds) ? item.embeds.length : 0;
    const attachments = Array.isArray(item.attachments) ? item.attachments.length : 0;
    const interaction = item.interaction_metadata && typeof item.interaction_metadata === 'object' ? item.interaction_metadata : null;
    const thread = item.thread && typeof item.thread === 'object' ? item.thread : null;
    const poll = item.poll && typeof item.poll === 'object' ? item.poll : null;
    const forwarded = snapshots.length > 0 || Boolean(ref && Number(ref.type) === 1);
    const reply = Boolean(ref && Number(ref.type || 0) === 0 && !forwarded);
    const referenced = item.referenced_message && typeof item.referenced_message === 'object' ? item.referenced_message : null;
    const replyAuthor = referenced && referenced.author ? clean(referenced.author.global_name || referenced.author.username) : '';
    const replyText = referenced ? clean(referenced.content).replace(/\s+/g, ' ').slice(0, 60) : '';
    const snapshot = snapshots.length && snapshots[0] && snapshots[0].message && typeof snapshots[0].message === 'object' ? snapshots[0].message : null;
    const snapshotText = snapshot ? clean(snapshot.content).replace(/\s+/g, ' ').slice(0, 60) : '';
    const stickerNames = stickers.map((sticker) => clean(sticker && sticker.name)).filter(Boolean);
    const flags = Number(item.flags) || 0;
    const attachmentList = Array.isArray(item.attachments) ? item.attachments : [];
    const embedList = Array.isArray(item.embeds) ? item.embeds : [];
    const componentList = Array.isArray(item.components) ? item.components : [];
    const scan = [];
    const addScan = (bits, explicit, gore, selfHarm) => {
      if ((bits & explicit) === explicit && !scan.includes('explicit')) scan.push('explicit');
      if ((bits & gore) === gore && !scan.includes('gore')) scan.push('gore');
      if ((bits & selfHarm) === selfHarm && !scan.includes('self-harm')) scan.push('self-harm');
    };
    let spoilerFiles = 0;
    let animatedFiles = 0;
    for (const file of attachmentList) {
      const bits = Number(file && file.flags) || 0;
      if ((bits & ATTACHMENT_FLAG_SPOILER) === ATTACHMENT_FLAG_SPOILER) spoilerFiles += 1;
      if ((bits & ATTACHMENT_FLAG_ANIMATED) === ATTACHMENT_FLAG_ANIMATED) animatedFiles += 1;
      addScan(bits, ATTACHMENT_FLAG_EXPLICIT, ATTACHMENT_FLAG_GORE, ATTACHMENT_FLAG_SELF_HARM);
    }
    for (const embed of embedList) {
      const bits = Number(embed && embed.flags) || 0;
      addScan(bits, EMBED_FLAG_EXPLICIT, EMBED_FLAG_GORE, EMBED_FLAG_SELF_HARM);
    }
    return {
      reply,
      replyAuthor,
      replyText,
      forwarded,
      snapshotText,
      stickers: stickerNames,
      embeds,
      attachments,
      poll: Boolean(poll),
      thread: thread ? { id: clean(thread.id), name: clean(thread.name) } : null,
      pinned: Boolean(item.pinned === true),
      edited: Boolean(item.edited_timestamp),
      webhook: Boolean(item.webhook_id),
      interaction: interaction ? { type: Number(interaction.type) || 0, name: clean(interaction.name) } : null,
      voice: (flags & MESSAGE_FLAG_VOICE) === MESSAGE_FLAG_VOICE,
      card: (flags & MESSAGE_FLAG_CARD) === MESSAGE_FLAG_CARD,
      silent: (flags & MESSAGE_FLAG_SILENT) === MESSAGE_FLAG_SILENT,
      components: componentList.length,
      spoilerFiles,
      animatedFiles,
      scan,
    };
  }

  function messageExtrasText(extras) {
    const info = extras && typeof extras === 'object' ? extras : {};
    const parts = [];
    if (info.reply) parts.push(info.replyAuthor ? 'reply to @' + info.replyAuthor : 'reply');
    if (info.forwarded) parts.push('forwarded');
    if (info.stickers && info.stickers.length) parts.push(info.stickers.length === 1 ? 'sticker ' + info.stickers[0] : info.stickers.length + ' stickers');
    if (info.embeds) parts.push(info.embeds + (info.embeds === 1 ? ' embed' : ' embeds'));
    if (info.attachments) parts.push(info.attachments + (info.attachments === 1 ? ' file' : ' files'));
    if (info.poll) parts.push('poll');
    if (info.thread) parts.push('thread' + (info.thread.name ? ' ' + info.thread.name : ''));
    if (info.pinned) parts.push('pinned');
    if (info.edited) parts.push('edited');
    if (info.webhook) parts.push('webhook');
    if (info.interaction) parts.push(info.interaction.name ? 'command /' + info.interaction.name : 'interaction');
    if (info.voice) parts.push('voice message');
    if (info.card) parts.push('card');
    if (info.silent) parts.push('silent');
    if (info.spoilerFiles) parts.push(info.spoilerFiles + (info.spoilerFiles === 1 ? ' spoiler file' : ' spoiler files'));
    if (info.scan && info.scan.length) parts.push('flagged ' + info.scan.join(', '));
    return parts.join(' · ');
  }

  // Round 142: attachment list for edit and load. The flags read the spoiler
  // and content scan bits. A file with no id is dropped.
  function attachmentList(json) {
    const raw = Array.isArray(json && json.attachments) ? json.attachments : [];
    const out = [];
    for (const item of raw) {
      const id = messageId(item && item.id);
      if (!id) continue;
      const flags = Number(item && item.flags) || 0;
      out.push({
        id,
        filename: clean(item && item.filename),
        description: clean(item && item.description),
        spoiler: (flags & ATTACHMENT_FLAG_SPOILER) === ATTACHMENT_FLAG_SPOILER,
        flags,
      });
    }
    return out;
  }

  // Round 142: edit attachments. Each item keeps its id and can set a new
  // description (max 1024 chars, empty clears it) and the spoiler flag.
  function cleanEditAttachments(value) {
    if (value == null) return null;
    if (!Array.isArray(value)) throw new Error('Attachments are not valid.');
    const list = [];
    for (const item of value) {
      if (!item || typeof item !== 'object') continue;
      const id = messageId(item.id);
      if (!id) throw new Error('Attachment ID is not valid.');
      const out = { id };
      if (item.description !== undefined && item.description !== null) {
        const description = clean(item.description);
        if (description.length > ATTACHMENT_ALT_MAX) throw new Error('Attachment description is over 1024 characters.');
        out.description = description;
      }
      if (item.is_spoiler === true) out.is_spoiler = true;
      else if (item.is_spoiler === false) out.is_spoiler = false;
      list.push(out);
    }
    return list.length ? list : null;
  }

  async function listMessages(options) {
    const opts = options || {};
    let url;
    try {
      const cid = channelId(opts.channelId);
      if (!cid) throw new Error('Channel ID is not valid.');
      const limit = Math.max(1, Math.min(100, Math.round(Number(opts.limit) || 25)));
      const query = ['limit=' + limit];
      for (const key of ['around', 'before', 'after']) {
        if (opts[key] == null || String(opts[key]).trim() === '') continue;
        const mid = messageId(opts[key]);
        if (!mid) throw new Error('Message ID is not valid.');
        query.push(key + '=' + mid);
      }
      url = messagesUrl(cid, opts.origin) + '?' + query.join('&');
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'GET', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission in that channel.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Channel not found. Check the channel ID.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const raw = Array.isArray(json) ? json : [];
    const messages = [];
    for (const item of raw) {
      const id = messageId(item && item.id);
      if (!id) continue;
      const author = item && item.author ? clean(item.author.global_name || item.author.username) : '';
      const content = clean(item && item.content).replace(/\s+/g, ' ').slice(0, 120);
      const extras = messageExtras(item);
      messages.push({
        id,
        author,
        content,
        timestamp: item && item.timestamp ? String(item.timestamp) : '',
        extras,
        extrasText: messageExtrasText(extras),
      });
    }
    return { ok: true, messages, count: messages.length };
  }

  // Round 128: search messages in one server. The route is guild-wide; the
  // panel sends channel_id to keep the search in the target channel unless
  // the whole server is asked for. The response nests messages in arrays.
  function guildSearchUrl(guildIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/messages/search';
  }

  const SEARCH_HAS = ['file', 'image', 'link', 'embed', 'poll', 'sticker'];
  const SEARCH_SORTS = ['newest', 'oldest', 'relevance'];

  async function searchGuildMessages(options) {
    const opts = options || {};
    let url;
    try {
      url = guildSearchUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const content = clean(opts.content);
    if (!content) return { ok: false, error: 'Add search text.' };
    if (content.length > 1024) return { ok: false, error: 'Search text is over 1024 characters.' };
    const limit = Math.max(1, Math.min(25, Math.round(Number(opts.limit) || 25)));
    const offsetRaw = opts.offset == null || opts.offset === '' ? 0 : Number(opts.offset);
    if (!Number.isFinite(offsetRaw) || Math.round(offsetRaw) !== offsetRaw || offsetRaw < 0 || offsetRaw > 9975) {
      return { ok: false, error: 'Search offset must be 0 to 9975.' };
    }
    const offset = offsetRaw;
    const query = ['content=' + encodeURIComponent(content), 'limit=' + limit, 'offset=' + offset];
    if (opts.channelId != null && String(opts.channelId).trim() !== '') {
      const cid = channelId(opts.channelId);
      if (!cid) return { ok: false, error: 'Channel ID is not valid.' };
      query.push('channel_id=' + cid);
    }
    if (opts.authorId != null && String(opts.authorId).trim() !== '') {
      const aid = snowflake(opts.authorId);
      if (!aid) return { ok: false, error: 'Author ID is not valid.' };
      query.push('author_id=' + aid);
    }
    const has = clean(opts.has);
    if (has) {
      if (!SEARCH_HAS.includes(has)) return { ok: false, error: 'Search filter is not valid.' };
      query.push('has=' + has);
    }
    const pinnedRaw = opts.pinned == null ? '' : String(opts.pinned).trim().toLowerCase();
    if (pinnedRaw) {
      if (pinnedRaw !== 'true' && pinnedRaw !== 'false') return { ok: false, error: 'Pinned filter is not valid.' };
      query.push('pinned=' + pinnedRaw);
    }
    if (opts.mention != null && String(opts.mention).trim() !== '') {
      const mid = snowflake(opts.mention);
      if (!mid) return { ok: false, error: 'Mention ID is not valid.' };
      query.push('mentions=' + mid);
    }
    if (opts.mentionRole != null && String(opts.mentionRole).trim() !== '') {
      const rid = snowflake(opts.mentionRole);
      if (!rid) return { ok: false, error: 'Role ID is not valid.' };
      query.push('mentions_role_id=' + rid);
    }
    const everyoneRaw = opts.mentionEveryone == null ? '' : String(opts.mentionEveryone).trim().toLowerCase();
    if (everyoneRaw) {
      if (everyoneRaw !== 'true' && everyoneRaw !== 'false') return { ok: false, error: 'Mention everyone filter is not valid.' };
      query.push('mention_everyone=' + everyoneRaw);
    }
    if (opts.includeNsfw === true || opts.includeNsfw === 'true') query.push('include_nsfw=true');
    const host = clean(opts.linkHostname);
    if (host) {
      if (host.length > 256) return { ok: false, error: 'Link hostname is over 256 characters.' };
      query.push('link_hostname=' + encodeURIComponent(host));
    }
    const filename = clean(opts.attachmentFilename);
    if (filename) {
      if (filename.length > 1024) return { ok: false, error: 'Attachment filename is over 1024 characters.' };
      query.push('attachment_filename=' + encodeURIComponent(filename));
    }
    const sort = clean(opts.sort) || 'newest';
    if (!SEARCH_SORTS.includes(sort)) return { ok: false, error: 'Search sort is not valid.' };
    if (sort === 'newest') query.push('sort_by=timestamp', 'sort_order=desc');
    else if (sort === 'oldest') query.push('sort_by=timestamp', 'sort_order=asc');
    else query.push('sort_by=relevance');
    url += '?' + query.join('&');
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'GET', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to search that server.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Server not found.' };
    if (response.status === 202) {
      const wait = Math.max(1, Math.ceil(retryAfter(json, response.headers)));
      return {
        ok: false,
        status: 202,
        indexing: true,
        retryAfter: wait,
        error: 'Search index is not ready. Try again in ' + wait + ' s.',
      };
    }
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const friendly = friendlyError(json);
      if (friendly) return { ok: false, status: response.status, error: friendly };
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const groups = Array.isArray(json && json.messages) ? json.messages : [];
    const messages = [];
    const seen = new Set();
    for (const group of groups) {
      const items = Array.isArray(group) ? group : [group];
      for (const item of items) {
        const id = messageId(item && item.id);
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const author = item && item.author ? clean(item.author.global_name || item.author.username) : '';
        const text = clean(item && item.content).replace(/\s+/g, ' ').slice(0, 140);
        messages.push({
          id,
          channelId: clean(item && item.channel_id),
          author,
          content: text,
          timestamp: item && item.timestamp ? String(item.timestamp) : '',
        });
      }
    }
    const threads = [];
    for (const item of Array.isArray(json && json.threads) ? json.threads : []) {
      const id = messageId(item && item.id);
      if (!id) continue;
      threads.push({ id, name: clean(item.name) || id });
    }
    const total = Math.max(0, Math.round(Number(json && json.total_results) || 0));
    return { ok: true, messages, count: messages.length, total, offset, limit, threads };
  }

  // Round 140: list server members with a limit and an optional after ID.
  function guildMembersUrl(guildIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/members';
  }

  // Round 129: search server members by name or nickname. The query matches
  // the start of a username or nickname. Token mode only.
  function guildMembersSearchUrl(guildIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/members/search';
  }

  async function searchGuildMembers(options) {
    const opts = options || {};
    let url;
    try {
      url = guildMembersSearchUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const query = String(opts.query == null ? '' : opts.query).trim();
    if (!query) return { ok: false, error: 'Add a member name to search.' };
    if (query.length > 100) return { ok: false, error: 'Member name is over 100 characters.' };
    const rawLimit = opts.limit == null || opts.limit === '' ? 25 : Number(opts.limit);
    if (!Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > 100) {
      return { ok: false, error: 'Member limit must be 1 to 100.' };
    }
    url += '?query=' + encodeURIComponent(query) + '&limit=' + rawLimit;
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'GET', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to search members.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Server not found.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const friendly = friendlyError(json);
      if (friendly) return { ok: false, status: response.status, error: friendly };
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const raw = Array.isArray(json) ? json : [];
    const members = [];
    for (const item of raw) {
      const user = item && item.user ? item.user : {};
      const id = messageId(user.id);
      if (!id) continue;
      const username = clean(user.username);
      const globalName = clean(user.global_name);
      const nick = clean(item && item.nick);
      const name = nick || globalName || username || ('user ' + id);
      members.push({
        id,
        name,
        username,
        nick,
        bot: Boolean(user.bot),
        joinedAt: clean(item && item.joined_at),
        premiumSince: clean(item && item.premium_since),
        pending: Boolean(item && item.pending === true),
        flags: Number(item && item.flags) || 0,
        flagNames: memberFlagNames(item && item.flags),
      });
    }
    return { ok: true, members, count: members.length };
  }

  // Round 140: list server members with a limit and an optional after ID.
  async function listGuildMembers(options) {
    const opts = options || {};
    let url;
    try {
      url = guildMembersUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const rawLimit = opts.limit == null || opts.limit === '' ? 25 : Number(opts.limit);
    if (!Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > 1000) {
      return { ok: false, error: 'Member limit must be 1 to 1000.' };
    }
    const query = ['limit=' + rawLimit];
    const afterRaw = clean(opts.after);
    if (afterRaw) {
      const after = snowflake(afterRaw);
      if (!after) return { ok: false, error: 'After user ID must be 15 to 22 digits.' };
      query.push('after=' + after);
    }
    url += '?' + query.join('&');
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to list members. Bots need the GUILD_MEMBERS intent.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    const raw = Array.isArray(result.json) ? result.json : [];
    const members = [];
    for (const item of raw) {
      const user = item && item.user ? item.user : {};
      const id = messageId(user.id);
      if (!id) continue;
      const username = clean(user.username);
      const globalName = clean(user.global_name);
      const nick = clean(item && item.nick);
      members.push({
        id,
        name: nick || globalName || username || ('user ' + id),
        username,
        nick,
        bot: Boolean(user.bot),
        joinedAt: clean(item && item.joined_at),
        roles: Array.isArray(item && item.roles) ? item.roles.length : 0,
        premiumSince: clean(item && item.premium_since),
        pending: Boolean(item && item.pending === true),
        flags: Number(item && item.flags) || 0,
        flagNames: memberFlagNames(item && item.flags),
      });
    }
    return { ok: true, members, count: members.length };
  }

  // Round 131: read one server member by user ID. Token mode only.
  function guildMemberUrl(guildIdValue, userIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    const uid = snowflake(userIdValue);
    if (!uid) throw new Error('User ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/members/' + uid;
  }

  async function guildMember(options) {
    const opts = options || {};
    let url;
    try {
      url = guildMemberUrl(opts.guildId, opts.userId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'GET', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to read members.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Member not found. Check the user ID.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const friendly = friendlyError(json);
      if (friendly) return { ok: false, status: response.status, error: friendly };
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const user = json && json.user ? json.user : {};
    const id = messageId(user.id) || snowflake(opts.userId);
    const username = clean(user.username);
    const globalName = clean(user.global_name);
    const nick = clean(json && json.nick);
    const name = nick || globalName || username || ('user ' + id);
    return {
      ok: true,
      member: {
        id,
        name,
        username,
        nick,
        bot: Boolean(user.bot),
        joinedAt: clean(json && json.joined_at),
        premiumSince: clean(json && json.premium_since),
        pending: Boolean(json && json.pending === true),
        flags: Number(json && json.flags) || 0,
        flagNames: memberFlagNames(json && json.flags),
      },
    };
  }

  // Round 132: moderation tools. List bans, ban, unban, kick and time out
  // one user. Every call can carry an audit log reason.
  function guildBansUrl(guildIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/bans';
  }

  function guildBanUrl(guildIdValue, userIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    const uid = snowflake(userIdValue);
    if (!uid) throw new Error('User ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/bans/' + uid;
  }

  async function listGuildBans(options) {
    const opts = options || {};
    let url;
    try {
      url = guildBansUrl(opts.guildId, opts.origin) + '?limit=25';
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read bans.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    const raw = Array.isArray(result.json) ? result.json : [];
    const bans = [];
    for (const item of raw) {
      const user = item && item.user ? item.user : {};
      const id = messageId(user.id);
      if (!id) continue;
      const username = clean(user.username);
      const globalName = clean(user.global_name);
      bans.push({
        id,
        name: globalName || username || ('user ' + id),
        username,
        reason: clean(item && item.reason),
      });
    }
    return { ok: true, bans, count: bans.length };
  }

  // Round 140: read one ban by user ID and show the reason.
  async function getGuildBan(options) {
    const opts = options || {};
    let url;
    try {
      url = guildBanUrl(opts.guildId, opts.userId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read bans.',
      404: 'This user is not banned.',
    });
    if (!result.ok) return result;
    const json = result.json && typeof result.json === 'object' ? result.json : {};
    const user = json.user && typeof json.user === 'object' ? json.user : {};
    const id = messageId(user.id) || snowflake(opts.userId);
    const username = clean(user.username);
    const globalName = clean(user.global_name);
    return {
      ok: true,
      ban: {
        id,
        name: globalName || username || ('user ' + id),
        username,
        reason: clean(json.reason),
      },
    };
  }

  async function banMember(options) {
    const opts = options || {};
    let url;
    try {
      url = guildBanUrl(opts.guildId, opts.userId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secondsRaw = opts.deleteMessageSeconds == null || opts.deleteMessageSeconds === '' ? 0 : Number(opts.deleteMessageSeconds);
    if (!Number.isInteger(secondsRaw) || secondsRaw < 0 || secondsRaw > 604800) {
      return { ok: false, error: 'Delete seconds must be 0 to 604800.' };
    }
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const body = {};
    if (secondsRaw > 0) body.delete_message_seconds = secondsRaw;
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'PUT', url, body, headers, {
      403: 'No permission to ban that user.',
      404: 'User or server not found.',
    });
    if (!result.ok) return result;
    return { ok: true, id: snowflake(opts.userId), deleteMessageSeconds: secondsRaw };
  }

  async function unbanMember(options) {
    const opts = options || {};
    let url;
    try {
      url = guildBanUrl(opts.guildId, opts.userId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'DELETE', url, undefined, headers, {
      403: 'No permission to unban that user.',
      404: 'Ban not found. Check the user ID.',
    });
    if (!result.ok) return result;
    return { ok: true, id: snowflake(opts.userId) };
  }

  async function kickMember(options) {
    const opts = options || {};
    let url;
    try {
      url = guildMemberUrl(opts.guildId, opts.userId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'DELETE', url, undefined, headers, {
      403: 'No permission to kick that member.',
      404: 'Member not found. Check the user ID.',
    });
    if (!result.ok) return result;
    return { ok: true, id: snowflake(opts.userId) };
  }

  async function timeoutMember(options) {
    const opts = options || {};
    let url;
    try {
      url = guildMemberUrl(opts.guildId, opts.userId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const minutesRaw = opts.minutes == null || opts.minutes === '' ? 0 : Number(opts.minutes);
    if (!Number.isInteger(minutesRaw) || minutesRaw < 0 || minutesRaw > 40320) {
      return { ok: false, error: 'Timeout minutes must be 0 to 40320.' };
    }
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const now = Number.isFinite(Number(opts.now)) && Number(opts.now) > 0 ? Number(opts.now) : Date.now();
    const until = minutesRaw === 0 ? null : new Date(now + minutesRaw * 60000).toISOString();
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'PATCH', url, { communication_disabled_until: until }, headers, {
      403: 'No permission to time out that member.',
      404: 'Member not found. Check the user ID.',
    });
    if (!result.ok) return result;
    return { ok: true, id: snowflake(opts.userId), until };
  }

  // Round 130: list the roles of one server. Rows carry the role ID, name,
  // color, position and flags so the panel can copy the ID or add a mention.
  function guildRolesUrl(guildIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/roles';
  }

  async function guildRoles(options) {
    const opts = options || {};
    let url;
    try {
      url = guildRolesUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'GET', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to read roles.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Server not found.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const friendly = friendlyError(json);
      if (friendly) return { ok: false, status: response.status, error: friendly };
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const raw = Array.isArray(json) ? json : [];
    const roles = raw.map((item) => roleFromJson(item, opts.guildId)).filter(Boolean);
    return { ok: true, roles, count: roles.length };
  }

  // Round 131: role member counts. The map holds role ID to member count and
  // does not include the @everyone role.
  function guildRoleMemberCountsUrl(guildIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/roles/member-counts';
  }

  async function guildRoleMemberCounts(options) {
    const opts = options || {};
    let url;
    try {
      url = guildRoleMemberCountsUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'GET', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to read role counts.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Server not found.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const friendly = friendlyError(json);
      if (friendly) return { ok: false, status: response.status, error: friendly };
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const raw = json && typeof json === 'object' && !Array.isArray(json) ? json : {};
    const counts = {};
    let count = 0;
    for (const key of Object.keys(raw)) {
      const id = messageId(key);
      if (!id) continue;
      counts[id] = Math.max(0, Math.round(Number(raw[key]) || 0));
      count += 1;
    }
    return { ok: true, counts, count };
  }

  // Round 132: role management. Create and delete a role, and add or remove
  // one role on a member. Every call can carry an audit log reason.
  function guildRoleUrl(guildIdValue, roleIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    const rid = snowflake(roleIdValue);
    if (!rid) throw new Error('Role ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/roles/' + rid;
  }

  function guildMemberRoleUrl(guildIdValue, userIdValue, roleIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    const uid = snowflake(userIdValue);
    if (!uid) throw new Error('User ID is not valid.');
    const rid = snowflake(roleIdValue);
    if (!rid) throw new Error('Role ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/members/' + uid + '/roles/' + rid;
  }

  function parseRoleColor(value) {
    if (value == null || String(value).trim() === '') return { ok: true, color: undefined };
    if (typeof value === 'number') {
      if (!Number.isInteger(value) || value < 0 || value > 16777215) {
        return { ok: false, error: 'Color must be a hex color like #ff0000.' };
      }
      return { ok: true, color: value };
    }
    const text = String(value).trim().replace(/^#/, '');
    if (!/^[0-9a-fA-F]{6}$/.test(text)) return { ok: false, error: 'Color must be a hex color like #ff0000.' };
    return { ok: true, color: parseInt(text, 16) };
  }

  async function createGuildRole(options) {
    const opts = options || {};
    let url;
    try {
      url = guildRolesUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const name = clean(opts.name);
    if (!name) return { ok: false, error: 'Add a role name.' };
    if (name.length > 100) return { ok: false, error: 'Role name must be 1 to 100 characters.' };
    const color = parseRoleColor(opts.color);
    if (!color.ok) return { ok: false, error: color.error };
    if (opts.hoist !== undefined && opts.hoist !== true && opts.hoist !== false) {
      return { ok: false, error: 'Hoist must be true or false.' };
    }
    if (opts.mentionable !== undefined && opts.mentionable !== true && opts.mentionable !== false) {
      return { ok: false, error: 'Mentionable must be true or false.' };
    }
    let colors = null;
    if (opts.colors !== undefined) {
      const parsed = parseRoleColors(opts.colors);
      if (!parsed.ok) return { ok: false, error: parsed.error };
      colors = parsed.colors;
    }
    const body = { name };
    if (colors && colors.primaryColor != null) {
      body.color = colors.primaryColor;
      if (colors.secondaryColor != null) body.colors = roleColorsBody(colors);
    } else if (color.color !== undefined) {
      body.color = color.color;
    }
    if (opts.hoist !== undefined) body.hoist = opts.hoist;
    if (opts.mentionable !== undefined) body.mentionable = opts.mentionable;
    const extrasError = applyRoleExtras(opts, body);
    if (extrasError) return { ok: false, error: extrasError };
    const headers = {};
    const encoded = auditReason(opts.reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'POST', url, body, headers, {
      403: 'No permission to create roles.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    const json = result.json || {};
    const id = messageId(json.id);
    if (!id) return { ok: false, status: result.status, error: 'Discord did not return a role ID.' };
    const merged = Object.assign({}, json, { id });
    if (!clean(merged.name)) merged.name = name;
    return { ok: true, role: roleFromJson(merged, opts.guildId) };
  }

  async function deleteGuildRole(options) {
    const opts = options || {};
    let url;
    try {
      url = guildRoleUrl(opts.guildId, opts.roleId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'DELETE', url, undefined, headers, {
      403: 'No permission to delete that role.',
      404: 'Role not found. Check the role ID.',
    });
    if (!result.ok) return result;
    return { ok: true, id: snowflake(opts.roleId) };
  }

  async function addMemberRole(options) {
    const opts = options || {};
    let url;
    try {
      url = guildMemberRoleUrl(opts.guildId, opts.userId, opts.roleId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'PUT', url, undefined, headers, {
      403: 'No permission to add that role.',
      404: 'Member or role not found.',
    });
    if (!result.ok) return result;
    return { ok: true, userId: snowflake(opts.userId), roleId: snowflake(opts.roleId) };
  }

  async function removeMemberRole(options) {
    const opts = options || {};
    let url;
    try {
      url = guildMemberRoleUrl(opts.guildId, opts.userId, opts.roleId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'DELETE', url, undefined, headers, {
      403: 'No permission to remove that role.',
      404: 'Member or role not found.',
    });
    if (!result.ok) return result;
    return { ok: true, userId: snowflake(opts.userId), roleId: snowflake(opts.roleId) };
  }

  // Round 131: permission flags from the Discord docs. The permission
  // endpoints return a bitfield string, and these rows turn it into names.
  const PERMISSION_FLAGS = [
    { bit: 0, name: 'CREATE_INSTANT_INVITE', label: 'Create Invite' },
    { bit: 1, name: 'KICK_MEMBERS', label: 'Kick Members' },
    { bit: 2, name: 'BAN_MEMBERS', label: 'Ban Members' },
    { bit: 3, name: 'ADMINISTRATOR', label: 'Administrator' },
    { bit: 4, name: 'MANAGE_CHANNELS', label: 'Manage Channels' },
    { bit: 5, name: 'MANAGE_GUILD', label: 'Manage Server' },
    { bit: 6, name: 'ADD_REACTIONS', label: 'Add Reactions' },
    { bit: 7, name: 'VIEW_AUDIT_LOG', label: 'View Audit Log' },
    { bit: 8, name: 'PRIORITY_SPEAKER', label: 'Priority Speaker' },
    { bit: 9, name: 'STREAM', label: 'Video' },
    { bit: 10, name: 'VIEW_CHANNEL', label: 'View Channel' },
    { bit: 11, name: 'SEND_MESSAGES', label: 'Send Messages' },
    { bit: 12, name: 'SEND_TTS_MESSAGES', label: 'Send TTS Messages' },
    { bit: 13, name: 'MANAGE_MESSAGES', label: 'Manage Messages' },
    { bit: 14, name: 'EMBED_LINKS', label: 'Embed Links' },
    { bit: 15, name: 'ATTACH_FILES', label: 'Attach Files' },
    { bit: 16, name: 'READ_MESSAGE_HISTORY', label: 'Read Message History' },
    { bit: 17, name: 'MENTION_EVERYONE', label: 'Mention Everyone' },
    { bit: 18, name: 'USE_EXTERNAL_EMOJIS', label: 'Use External Emojis' },
    { bit: 19, name: 'VIEW_GUILD_INSIGHTS', label: 'View Server Insights' },
    { bit: 20, name: 'CONNECT', label: 'Connect' },
    { bit: 21, name: 'SPEAK', label: 'Speak' },
    { bit: 22, name: 'MUTE_MEMBERS', label: 'Mute Members' },
    { bit: 23, name: 'DEAFEN_MEMBERS', label: 'Deafen Members' },
    { bit: 24, name: 'MOVE_MEMBERS', label: 'Move Members' },
    { bit: 25, name: 'USE_VAD', label: 'Use Voice Activity' },
    { bit: 26, name: 'CHANGE_NICKNAME', label: 'Change Nickname' },
    { bit: 27, name: 'MANAGE_NICKNAMES', label: 'Manage Nicknames' },
    { bit: 28, name: 'MANAGE_ROLES', label: 'Manage Roles' },
    { bit: 29, name: 'MANAGE_WEBHOOKS', label: 'Manage Webhooks' },
    { bit: 30, name: 'MANAGE_GUILD_EXPRESSIONS', label: 'Manage Expressions' },
    { bit: 31, name: 'USE_APPLICATION_COMMANDS', label: 'Use App Commands' },
    { bit: 32, name: 'REQUEST_TO_SPEAK', label: 'Request to Speak' },
    { bit: 33, name: 'MANAGE_EVENTS', label: 'Manage Events' },
    { bit: 34, name: 'MANAGE_THREADS', label: 'Manage Threads' },
    { bit: 35, name: 'CREATE_PUBLIC_THREADS', label: 'Create Public Threads' },
    { bit: 36, name: 'CREATE_PRIVATE_THREADS', label: 'Create Private Threads' },
    { bit: 37, name: 'USE_EXTERNAL_STICKERS', label: 'Use External Stickers' },
    { bit: 38, name: 'SEND_MESSAGES_IN_THREADS', label: 'Send Messages in Threads' },
    { bit: 39, name: 'USE_EMBEDDED_ACTIVITIES', label: 'Use Activities' },
    { bit: 40, name: 'MODERATE_MEMBERS', label: 'Timeout Members' },
    { bit: 41, name: 'VIEW_CREATOR_MONETIZATION_ANALYTICS', label: 'View Monetization Analytics' },
    { bit: 42, name: 'USE_SOUNDBOARD', label: 'Use Soundboard' },
    { bit: 43, name: 'CREATE_GUILD_EXPRESSIONS', label: 'Create Expressions' },
    { bit: 44, name: 'CREATE_EVENTS', label: 'Create Events' },
    { bit: 45, name: 'USE_EXTERNAL_SOUNDS', label: 'Use External Sounds' },
    { bit: 46, name: 'SEND_VOICE_MESSAGES', label: 'Send Voice Messages' },
    { bit: 48, name: 'SET_VOICE_CHANNEL_STATUS', label: 'Set Voice Channel Status' },
    { bit: 49, name: 'SEND_POLLS', label: 'Send Polls' },
    { bit: 50, name: 'USE_EXTERNAL_APPS', label: 'Use External Apps' },
    { bit: 51, name: 'PIN_MESSAGES', label: 'Pin Messages' },
    { bit: 52, name: 'BYPASS_SLOWMODE', label: 'Bypass Slowmode' },
  ];

  function permissionNames(raw) {
    const text = String(raw == null ? '' : raw).trim();
    if (!/^\d+$/.test(text)) return [];
    if (typeof BigInt !== 'function') return [];
    const value = BigInt(text);
    const names = [];
    for (const flag of PERMISSION_FLAGS) {
      if ((value & (BigInt(1) << BigInt(flag.bit))) !== BigInt(0)) names.push(flag.name);
    }
    return names;
  }

  function guildMemberPermissionsUrl(guildIdValue, userIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    const uid = snowflake(userIdValue);
    if (!uid) throw new Error('User ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/permissions/member/' + uid;
  }

  function guildRolePermissionsUrl(guildIdValue, roleIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    const rid = snowflake(roleIdValue);
    if (!rid) throw new Error('Role ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/permissions/role/' + rid;
  }

  function channelMemberPermissionsUrl(channelIdValue, userIdValue, origin) {
    const cid = channelId(channelIdValue);
    if (!cid) throw new Error('Channel ID is not valid.');
    const uid = snowflake(userIdValue);
    if (!uid) throw new Error('User ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/permissions/member/' + uid;
  }

  function channelRolePermissionsUrl(channelIdValue, roleIdValue, origin) {
    const cid = channelId(channelIdValue);
    if (!cid) throw new Error('Channel ID is not valid.');
    const rid = snowflake(roleIdValue);
    if (!rid) throw new Error('Role ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/permissions/role/' + rid;
  }

  // Round 131: check what a member or role can do in a channel or a server.
  // The channel routes take implicit=false to skip implicit masking.
  async function checkPermissions(options) {
    const opts = options || {};
    const target = clean(opts.target) || 'member';
    const scope = clean(opts.scope) || 'channel';
    if (target !== 'member' && target !== 'role') return { ok: false, error: 'Target must be member or role.' };
    if (scope !== 'channel' && scope !== 'guild') return { ok: false, error: 'Scope must be channel or guild.' };
    let url;
    try {
      if (scope === 'channel') {
        url = target === 'member'
          ? channelMemberPermissionsUrl(opts.channelId, opts.id, opts.origin)
          : channelRolePermissionsUrl(opts.channelId, opts.id, opts.origin);
      } else {
        url = target === 'member'
          ? guildMemberPermissionsUrl(opts.guildId, opts.id, opts.origin)
          : guildRolePermissionsUrl(opts.guildId, opts.id, opts.origin);
      }
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    if (scope === 'channel' && opts.implicit === false) url += '?implicit=false';
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'GET', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to check permissions there.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Not found. Check the ID.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const friendly = friendlyError(json);
      if (friendly) return { ok: false, status: response.status, error: friendly };
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const raw = clean(json && json.permissions);
    if (!/^\d+$/.test(raw)) return { ok: false, status: response.status, error: 'Discord sent no permission bits.' };
    const names = permissionNames(raw);
    const labels = names.map((name) => {
      const flag = PERMISSION_FLAGS.find((item) => item.name === name);
      return flag ? flag.label : name;
    });
    return {
      ok: true,
      raw,
      names,
      labels,
      count: names.length,
      admin: names.includes('ADMINISTRATOR'),
    };
  }

  // Round 125: read one message by ID for the edit tool. Keeps the raw text
  // so a load followed by edit does not change spaces or line breaks.
  async function getMessage(options) {
    const opts = options || {};
    let url;
    try {
      url = getMessageUrl(opts.channelId, opts.messageId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'GET', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) {
      return { ok: false, status: 403, error: friendlyError(json) || 'No permission to read that channel.' };
    }
    if (response.status === 404) {
      const friendly = friendlyError(json);
      const code = Number(json && json.code) || 0;
      return {
        ok: false,
        status: 404,
        error: friendly || (code === 10003 ? 'Channel not found. Check the channel ID.' : 'Message not found. Check the message ID.'),
      };
    }
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const id = messageId(json && json.id) || messageId(opts.messageId);
    const author = json && json.author ? clean(json.author.global_name || json.author.username) : '';
    const extras = messageExtras(json);
    return {
      ok: true,
      id,
      channelId: channelId(opts.channelId),
      author,
      content: json && typeof json.content === 'string' ? json.content : '',
      timestamp: json && json.timestamp ? String(json.timestamp) : '',
      extras,
      extrasText: messageExtrasText(extras),
      files: attachmentList(json),
    };
  }

  // Round 123: read the guild sticker list for the sticker picker.
  function guildStickersUrl(guildIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/stickers';
  }

  async function guildStickers(options) {
    const opts = options || {};
    const gid = snowflake(opts.guildId);
    if (!gid) return { ok: false, error: 'Guild ID is not valid.' };
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'GET', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(guildStickersUrl(gid, opts.origin), requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to read that server.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Server not found.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const raw = Array.isArray(json) ? json : [];
    const stickers = [];
    for (const item of raw) {
      const id = messageId(item && item.id);
      if (!id) continue;
      stickers.push({
        id,
        name: clean(item.name),
        description: clean(item.description),
        tags: clean(item.tags),
      });
    }
    return { ok: true, stickers, count: stickers.length };
  }

  // Round 125: read the guild emoji list for the emoji picker. Each row
  // carries the message markup: <:name:id> or <a:name:id>.
  function guildEmojisUrl(guildIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/emojis';
  }

  async function guildEmojis(options) {
    const opts = options || {};
    const gid = snowflake(opts.guildId);
    if (!gid) return { ok: false, error: 'Guild ID is not valid.' };
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'GET', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(guildEmojisUrl(gid, opts.origin), requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to read that server.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Server not found.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const raw = Array.isArray(json) ? json : [];
    const emojis = [];
    for (const item of raw) {
      const id = messageId(item && item.id);
      const name = clean(item && item.name);
      if (!id || !name) continue;
      if (item.available === false) continue;
      const animated = item.animated === true;
      emojis.push({
        id,
        name,
        animated,
        markup: (animated ? '<a:' : '<:') + name + ':' + id + '>',
      });
    }
    return { ok: true, emojis, count: emojis.length };
  }

  // Round 124: thread tools. Start a public thread on a message, list active
  // guild threads and join one.
  function threadFromMessageUrl(id, messageIdValue, origin) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    const mid = messageId(messageIdValue);
    if (!mid) throw new Error('Message ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/messages/' + mid + '/threads';
  }

  function activeThreadsUrl(guildIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/threads/active';
  }

  function joinThreadUrl(id, origin) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/thread-members/@me';
  }

  async function startThreadFromMessage(options) {
    const opts = options || {};
    let url;
    try {
      url = threadFromMessageUrl(opts.channelId, opts.messageId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const name = String(opts.name == null ? '' : opts.name).trim();
    if (!name) return { ok: false, error: 'Add a thread name.' };
    if (name.length > 100) return { ok: false, error: 'Thread name must be 1 to 100 characters.' };
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const body = { name };
    if (opts.autoArchiveDuration != null && opts.autoArchiveDuration !== '') {
      const archive = Number(opts.autoArchiveDuration);
      if (![60, 1440, 4320, 10080].includes(archive)) {
        return { ok: false, error: 'Thread archive time must be 60, 1440, 4320 or 10080.' };
      }
      body.auto_archive_duration = archive;
    }
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = {
      method: 'POST',
      headers: { Authorization: secret, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      return classify(response.status, json, response.headers);
    }
    const kind = channelTypeInfo(json && json.type);
    const id = messageId(json && json.id) || messageId(opts.messageId);
    const threadName = clean(json && json.name) || name;
    return {
      ok: true,
      id,
      name: threadName,
      type: kind.type,
      thread: {
        id,
        name: threadName,
        type: kind.type,
        typeName: kind.typeName,
        guildId: clean(json && json.guild_id) || '',
      },
    };
  }

  // Round 125: start a public thread without a message. Sends type 11
  // because the docs say the API default is private thread.
  async function startThread(options) {
    const opts = options || {};
    let url;
    try {
      url = threadsUrl(opts.channelId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const name = String(opts.name == null ? '' : opts.name).trim();
    if (!name) return { ok: false, error: 'Add a thread name.' };
    if (name.length > 100) return { ok: false, error: 'Thread name must be 1 to 100 characters.' };
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const type = opts.type == null || opts.type === '' ? 11 : Number(opts.type);
    if (![11, 12].includes(type)) return { ok: false, error: 'Thread type must be 11 or 12.' };
    const body = { name, type };
    if (opts.autoArchiveDuration != null && opts.autoArchiveDuration !== '') {
      const archive = Number(opts.autoArchiveDuration);
      if (![60, 1440, 4320, 10080].includes(archive)) {
        return { ok: false, error: 'Thread archive time must be 60, 1440, 4320 or 10080.' };
      }
      body.auto_archive_duration = archive;
    }
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = {
      method: 'POST',
      headers: { Authorization: secret, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      return classify(response.status, json, response.headers);
    }
    const id = messageId(json && json.id);
    if (!id) return { ok: false, status: response.status, error: 'Discord did not return the new thread ID.' };
    const kind = channelTypeInfo(json && json.type == null ? type : json.type);
    const threadName = clean(json && json.name) || name;
    return {
      ok: true,
      id,
      name: threadName,
      type: kind.type,
      thread: {
        id,
        name: threadName,
        type: kind.type,
        typeName: kind.typeName,
        guildId: clean(json && json.guild_id) || '',
      },
    };
  }

  async function guildActiveThreads(options) {
    const opts = options || {};
    const gid = snowflake(opts.guildId);
    if (!gid) return { ok: false, error: 'Guild ID is not valid.' };
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'GET', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(activeThreadsUrl(gid, opts.origin), requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to read that server.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Server not found.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const rawThreads = Array.isArray(json && json.threads) ? json.threads : [];
    const members = Array.isArray(json && json.members) ? json.members : [];
    const joinedIds = new Set(members.map((item) => clean(item && item.thread_id)).filter(Boolean));
    const threads = [];
    for (const item of rawThreads) {
      const id = messageId(item && item.id);
      if (!id) continue;
      const meta = item && item.thread_metadata ? item.thread_metadata : {};
      threads.push({
        id,
        name: clean(item.name) || id,
        parentId: clean(item.parent_id),
        guildId: gid,
        type: Number(item.type) || 11,
        messageCount: Math.max(0, Math.round(Number(item.message_count) || 0)),
        memberCount: Math.max(0, Math.round(Number(item.member_count) || 0)),
        archived: Boolean(meta.archived === true),
        locked: Boolean(meta.locked === true),
        autoArchive: Math.round(Number(meta.auto_archive_duration) || 0),
        joined: joinedIds.has(id),
      });
    }
    return { ok: true, threads, count: threads.length };
  }

  async function joinThread(options) {
    const opts = options || {};
    let url;
    try {
      url = joinThreadUrl(opts.channelId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'PUT', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    return classify(response.status, json, response.headers);
  }

  // Round 125: leave a thread. Same route as join with DELETE.
  async function leaveThread(options) {
    const opts = options || {};
    let url;
    try {
      url = joinThreadUrl(opts.channelId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'DELETE', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    return classify(response.status, json, response.headers);
  }

  // Round 128: list public archived threads in a channel and archive or
  // unarchive one thread with PATCH /channels/{id}.
  function archivedThreadsUrl(id, origin) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/threads/archived/public';
  }

  function modifyChannelUrl(id, origin) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    return baseFor(origin) + '/channels/' + cid;
  }

  async function guildArchivedThreads(options) {
    const opts = options || {};
    let url;
    try {
      url = archivedThreadsUrl(opts.channelId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const limit = Math.max(1, Math.min(100, Math.round(Number(opts.limit) || 25)));
    const query = ['limit=' + limit];
    const before = clean(opts.before);
    if (before) query.push('before=' + encodeURIComponent(before));
    url += '?' + query.join('&');
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'GET', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to read that channel.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Channel not found. Check the channel ID.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const rawThreads = Array.isArray(json && json.threads) ? json.threads : [];
    const members = Array.isArray(json && json.members) ? json.members : [];
    const joinedIds = new Set(members.map((item) => clean(item && item.thread_id)).filter(Boolean));
    const threads = [];
    for (const item of rawThreads) {
      const id = messageId(item && item.id);
      if (!id) continue;
      const meta = item && item.thread_metadata ? item.thread_metadata : {};
      threads.push({
        id,
        name: clean(item.name) || id,
        parentId: clean(item.parent_id),
        guildId: clean(item.guild_id),
        type: Number(item.type) || 11,
        messageCount: Math.max(0, Math.round(Number(item.message_count) || 0)),
        memberCount: Math.max(0, Math.round(Number(item.member_count) || 0)),
        archived: meta.archived !== false,
        locked: Boolean(meta.locked === true),
        autoArchive: Math.round(Number(meta.auto_archive_duration) || 0),
        archiveTimestamp: clean(meta.archive_timestamp),
        joined: joinedIds.has(id),
      });
    }
    return { ok: true, threads, count: threads.length, hasMore: Boolean(json && json.has_more) };
  }

  // Round 130: list the private archived threads the user has joined in one
  // channel. The route is under /users/@me and returns the same thread shape.
  function privateArchivedThreadsUrl(id, origin) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/users/@me/threads/archived/private';
  }

  async function guildPrivateArchivedThreads(options) {
    const opts = options || {};
    let url;
    try {
      url = privateArchivedThreadsUrl(opts.channelId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const limit = Math.max(1, Math.min(100, Math.round(Number(opts.limit) || 25)));
    const query = ['limit=' + limit];
    if (opts.before != null && String(opts.before).trim() !== '') {
      const before = messageId(opts.before);
      if (!before) return { ok: false, error: 'Before ID is not valid.' };
      query.push('before=' + before);
    }
    url += '?' + query.join('&');
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'GET', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to read that channel.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Channel not found. Check the channel ID.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const friendly = friendlyError(json);
      if (friendly) return { ok: false, status: response.status, error: friendly };
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const rawThreads = Array.isArray(json && json.threads) ? json.threads : [];
    const threads = [];
    for (const item of rawThreads) {
      const id = messageId(item && item.id);
      if (!id) continue;
      const meta = item && item.thread_metadata ? item.thread_metadata : {};
      threads.push({
        id,
        name: clean(item.name) || id,
        parentId: clean(item.parent_id),
        guildId: clean(item.guild_id),
        type: Number(item.type) || 12,
        messageCount: Math.max(0, Math.round(Number(item.message_count) || 0)),
        memberCount: Math.max(0, Math.round(Number(item.member_count) || 0)),
        archived: meta.archived !== false,
        locked: Boolean(meta.locked === true),
        autoArchive: Math.round(Number(meta.auto_archive_duration) || 0),
        archiveTimestamp: clean(meta.archive_timestamp),
        joined: true,
      });
    }
    return { ok: true, threads, count: threads.length, hasMore: Boolean(json && json.has_more) };
  }

  async function setThreadArchived(options) {
    const opts = options || {};
    let url;
    try {
      url = modifyChannelUrl(opts.channelId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    if (opts.archived !== true && opts.archived !== false) {
      return { ok: false, error: 'Archived must be true or false.' };
    }
    const archived = opts.archived === true;
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = {
      method: 'PATCH',
      headers: { Authorization: secret, 'Content-Type': 'application/json' },
      body: JSON.stringify({ archived }),
      cache: 'no-store',
    };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to archive or unarchive that thread.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Thread not found. Check the thread ID.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const friendly = friendlyError(json);
      if (friendly) return { ok: false, status: response.status, error: friendly };
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    return {
      ok: true,
      id: messageId(json && json.id) || channelId(opts.channelId),
      archived,
      name: clean(json && json.name),
    };
  }

  // Round 129: edit a thread with PATCH /channels/{id}. Only the fields sent
  // in the options go in the body, so a rename does not touch the lock or
  // slowmode.
  async function editThread(options) {
    const opts = options || {};
    let url;
    try {
      url = modifyChannelUrl(opts.channelId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const body = {};
    if (opts.name !== undefined) {
      const name = String(opts.name == null ? '' : opts.name).trim();
      if (!name) return { ok: false, error: 'Add a thread name.' };
      if (name.length > 100) return { ok: false, error: 'Thread name must be 1 to 100 characters.' };
      body.name = name;
    }
    if (opts.locked !== undefined) {
      if (opts.locked !== true && opts.locked !== false) {
        return { ok: false, error: 'Locked must be true or false.' };
      }
      body.locked = opts.locked;
    }
    if (opts.autoArchive !== undefined && opts.autoArchive !== '' && opts.autoArchive !== null) {
      const archive = Number(opts.autoArchive);
      if (![60, 1440, 4320, 10080].includes(archive)) {
        return { ok: false, error: 'Thread archive time must be 60, 1440, 4320 or 10080.' };
      }
      body.auto_archive_duration = archive;
    }
    if (opts.slowmode !== undefined && opts.slowmode !== '' && opts.slowmode !== null) {
      const slow = Number(opts.slowmode);
      if (!Number.isInteger(slow) || slow < 0 || slow > 21600) {
        return { ok: false, error: 'Slowmode must be 0 to 21600 seconds.' };
      }
      body.rate_limit_per_user = slow;
    }
    if (!Object.keys(body).length) return { ok: false, error: 'Add a thread change first.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = {
      method: 'PATCH',
      headers: { Authorization: secret, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to edit that thread.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Thread not found. Check the thread ID.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const friendly = friendlyError(json);
      if (friendly) return { ok: false, status: response.status, error: friendly };
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const meta = json && json.thread_metadata ? json.thread_metadata : {};
    return {
      ok: true,
      id: messageId(json && json.id) || channelId(opts.channelId),
      name: clean(json && json.name) || body.name || '',
      locked: typeof meta.locked === 'boolean' ? meta.locked : Boolean(body.locked === true),
      autoArchive: Math.round(Number(meta.auto_archive_duration) || Number(body.auto_archive_duration) || 0),
      slowmode: slowmode(json && json.rate_limit_per_user !== undefined ? json.rate_limit_per_user : body.rate_limit_per_user),
    };
  }

  // Round 131: edit a server channel with PATCH /channels/{id}. Only the
  // fields sent in the options go in the body.
  async function editChannel(options) {
    const opts = options || {};
    let url;
    try {
      url = modifyChannelUrl(opts.channelId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const body = {};
    if (opts.name !== undefined) {
      const name = String(opts.name == null ? '' : opts.name).trim();
      if (!name) return { ok: false, error: 'Add a channel name.' };
      if (name.length > 100) return { ok: false, error: 'Channel name must be 1 to 100 characters.' };
      body.name = name;
    }
    if (opts.topic !== undefined) {
      const topic = String(opts.topic == null ? '' : opts.topic).trim();
      if (topic.length > 1024) return { ok: false, error: 'Topic must be 0 to 1024 characters.' };
      body.topic = topic;
    }
    if (opts.nsfw !== undefined) {
      if (opts.nsfw !== true && opts.nsfw !== false) return { ok: false, error: 'NSFW must be true or false.' };
      body.nsfw = opts.nsfw;
    }
    if (opts.slowmode !== undefined && opts.slowmode !== '' && opts.slowmode !== null) {
      const slow = Number(opts.slowmode);
      if (!Number.isInteger(slow) || slow < 0 || slow > 21600) {
        return { ok: false, error: 'Slowmode must be 0 to 21600 seconds.' };
      }
      body.rate_limit_per_user = slow;
    }
    if (opts.bitrate !== undefined && opts.bitrate !== '' && opts.bitrate !== null) {
      const bitrate = Number(opts.bitrate);
      if (!Number.isInteger(bitrate) || bitrate < CHANNEL_BITRATE_MIN || bitrate > CHANNEL_BITRATE_MAX) {
        return { ok: false, error: 'Bitrate must be 8000 to 384000.' };
      }
      body.bitrate = bitrate;
    }
    if (opts.userLimit !== undefined && opts.userLimit !== '' && opts.userLimit !== null) {
      const limit = Number(opts.userLimit);
      if (!Number.isInteger(limit) || limit < 0 || limit > CHANNEL_USER_LIMIT_MAX) {
        return { ok: false, error: 'User limit must be 0 to 10000.' };
      }
      body.user_limit = limit;
    }
    if (opts.rtcRegion !== undefined) {
      const region = clean(opts.rtcRegion);
      if (region.length > 64) return { ok: false, error: 'Voice region must be 64 characters or less.' };
      body.rtc_region = region || null;
    }
    if (opts.defaultAutoArchiveDuration !== undefined && opts.defaultAutoArchiveDuration !== '' && opts.defaultAutoArchiveDuration !== null) {
      const archive = Number(opts.defaultAutoArchiveDuration);
      if (!CHANNEL_ARCHIVE_VALUES.includes(archive)) {
        return { ok: false, error: 'Auto archive must be 60, 1440, 4320 or 10080 minutes.' };
      }
      body.default_auto_archive_duration = archive;
    }
    if (opts.defaultThreadRateLimitPerUser !== undefined && opts.defaultThreadRateLimitPerUser !== '' && opts.defaultThreadRateLimitPerUser !== null) {
      const threadSlow = Number(opts.defaultThreadRateLimitPerUser);
      if (!Number.isInteger(threadSlow) || threadSlow < 0 || threadSlow > 21600) {
        return { ok: false, error: 'Thread slowmode must be 0 to 21600 seconds.' };
      }
      body.default_thread_rate_limit_per_user = threadSlow;
    }
    if (opts.defaultSortOrder !== undefined && opts.defaultSortOrder !== '' && opts.defaultSortOrder !== null) {
      const sort = Number(opts.defaultSortOrder);
      if (sort !== 0 && sort !== 1) return { ok: false, error: 'Forum sort must be 0 or 1.' };
      body.default_sort_order = sort;
    }
    if (opts.defaultForumLayout !== undefined && opts.defaultForumLayout !== '' && opts.defaultForumLayout !== null) {
      const layout = Number(opts.defaultForumLayout);
      if (layout !== 0 && layout !== 1 && layout !== 2) return { ok: false, error: 'Forum layout must be 0, 1 or 2.' };
      body.default_forum_layout = layout;
    }
    if (opts.defaultReactionEmoji !== undefined) {
      const parsed = reactionEmoji(opts.defaultReactionEmoji);
      if (!parsed.ok) return { ok: false, error: parsed.error };
      body.default_reaction_emoji = parsed.value;
    }
    if (opts.availableTags !== undefined) {
      const parsed = forumTags(opts.availableTags);
      if (!parsed.ok) return { ok: false, error: parsed.error };
      body.available_tags = parsed.value;
    }
    if (!Object.keys(body).length) return { ok: false, error: 'Add a channel change first.' };
    const reason = clean(opts.reason);
    if (reason.length > CHANNEL_REASON_MAX) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const headers = { Authorization: secret, 'Content-Type': 'application/json' };
    const encodedReason = auditReason(reason);
    if (encodedReason) headers['X-Audit-Log-Reason'] = encodedReason;
    const requestOptions = {
      method: 'PATCH',
      headers,
      body: JSON.stringify(body),
      cache: 'no-store',
    };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to edit that channel.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Channel not found. Check the channel ID.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const friendly = friendlyError(json);
      if (friendly) return { ok: false, status: response.status, error: friendly };
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const topicValue = json && json.topic !== undefined ? json.topic : (body.topic !== undefined ? body.topic : '');
    const extras = channelExtrasFallback(channelExtrasFromJson(json), json, body);
    return {
      ok: true,
      id: messageId(json && json.id) || channelId(opts.channelId),
      name: clean(json && json.name) || body.name || '',
      topic: clean(topicValue).slice(0, 1024),
      nsfw: typeof (json && json.nsfw) === 'boolean' ? json.nsfw : Boolean(body.nsfw),
      slowmode: slowmode(json && json.rate_limit_per_user !== undefined ? json.rate_limit_per_user : body.rate_limit_per_user),
      ...extras,
    };
  }

  // Round 129: thread members. List who is in a thread, add one user by ID
  // and remove one user by ID. The list asks for member details so rows can
  // show names instead of bare IDs.
  function threadMembersUrl(id, origin) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/thread-members';
  }

  function threadMemberUrl(id, userIdValue, origin) {
    const cid = channelId(id);
    if (!cid) throw new Error('Channel ID is not valid.');
    const uid = messageId(userIdValue);
    if (!uid) throw new Error('User ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/thread-members/' + uid;
  }

  async function listThreadMembers(options) {
    const opts = options || {};
    let url;
    try {
      url = threadMembersUrl(opts.channelId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const rawLimit = opts.limit == null || opts.limit === '' ? 100 : Number(opts.limit);
    if (!Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > 100) {
      return { ok: false, error: 'Member limit must be 1 to 100.' };
    }
    url += '?with_member=true&limit=' + rawLimit;
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'GET', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to read thread members.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Thread not found. Check the thread ID.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const friendly = friendlyError(json);
      if (friendly) return { ok: false, status: response.status, error: friendly };
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const raw = Array.isArray(json) ? json : [];
    const members = [];
    for (const item of raw) {
      const userId = messageId(item && item.user_id);
      if (!userId) continue;
      const member = item && item.member ? item.member : {};
      const user = member.user ? member.user : {};
      const username = clean(user.username);
      const globalName = clean(user.global_name);
      const nick = clean(member.nick);
      const name = nick || globalName || username || ('user ' + userId);
      members.push({
        id: userId,
        name,
        username,
        nick,
        bot: Boolean(user.bot),
        joinedAt: clean(item && item.join_timestamp),
        flags: Math.round(Number(item && item.flags) || 0),
      });
    }
    return { ok: true, members, count: members.length };
  }

  // Round 140: read one thread member by user ID with the member details.
  async function getThreadMember(options) {
    const opts = options || {};
    let url;
    try {
      url = threadMemberUrl(opts.channelId, opts.userId, opts.origin) + '?with_member=true';
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read thread members.',
      404: 'That user is not in this thread.',
    });
    if (!result.ok) return result;
    const json = result.json && typeof result.json === 'object' ? result.json : {};
    const member = json.member && typeof json.member === 'object' ? json.member : {};
    const user = member.user && typeof member.user === 'object' ? member.user : {};
    const id = messageId(json.user_id) || messageId(user.id) || snowflake(opts.userId);
    const username = clean(user.username);
    const globalName = clean(user.global_name);
    const nick = clean(member.nick);
    return {
      ok: true,
      member: {
        id,
        name: nick || globalName || username || ('user ' + id),
        username,
        nick,
        bot: Boolean(user.bot),
        joinedAt: clean(json.join_timestamp),
        flags: Math.round(Number(json.flags) || 0),
        roles: Array.isArray(member.roles) ? member.roles.length : 0,
      },
    };
  }

  async function addThreadMember(options) {
    const opts = options || {};
    let url;
    try {
      url = threadMemberUrl(opts.channelId, opts.userId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'PUT', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to add that member to the thread.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Thread or user not found.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const friendly = friendlyError(json);
      if (friendly) return { ok: false, status: response.status, error: friendly };
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    return { ok: true, channelId: channelId(opts.channelId), userId: messageId(opts.userId) };
  }

  async function removeThreadMember(options) {
    const opts = options || {};
    let url;
    try {
      url = threadMemberUrl(opts.channelId, opts.userId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'DELETE', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to remove that member from the thread.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Thread or member not found.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const friendly = friendlyError(json);
      if (friendly) return { ok: false, status: response.status, error: friendly };
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    return { ok: true, channelId: channelId(opts.channelId), userId: messageId(opts.userId) };
  }

  // Round 126: bulk delete messages with POST /messages/bulk-delete.
  async function bulkDelete(options) {
    const opts = options || {};
    let url;
    try {
      url = bulkDeleteUrl(opts.channelId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const raw = Array.isArray(opts.messageIds)
      ? opts.messageIds
      : String(opts.messageIds == null ? '' : opts.messageIds).split(/[\s,]+/);
    const ids = [];
    for (const item of raw) {
      if (String(item == null ? '' : item).trim() === '') continue;
      const mid = messageId(item);
      if (!mid) return { ok: false, error: 'Message IDs must be 15 to 22 digits.' };
      if (!ids.includes(mid)) ids.push(mid);
    }
    if (ids.length < 2) return { ok: false, error: 'Pick at least 2 messages to delete.' };
    if (ids.length > 100) return { ok: false, error: 'Delete up to 100 messages at once.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = {
      method: 'POST',
      headers: { Authorization: secret, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: ids }),
      cache: 'no-store',
    };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) {
      return { ok: false, status: 403, error: friendlyError(json) || 'No permission to delete messages.' };
    }
    if (response.status === 404) {
      return { ok: false, status: 404, error: friendlyError(json) || 'Channel not found. Check the channel ID.' };
    }
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      return classify(response.status, json, response.headers);
    }
    return { ok: true, count: ids.length, ids };
  }

  // Round 126: create, list and revoke channel invites.
  async function createInvite(options) {
    const opts = options || {};
    let url;
    try {
      url = channelInvitesUrl(opts.channelId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const maxAge = opts.maxAge == null || opts.maxAge === '' ? 86400 : Number(opts.maxAge);
    if (!Number.isInteger(maxAge) || maxAge < 0 || maxAge > 604800) {
      return { ok: false, error: 'Invite max age must be between 0 and 604800.' };
    }
    const maxUses = opts.maxUses == null || opts.maxUses === '' ? 0 : Number(opts.maxUses);
    if (!Number.isInteger(maxUses) || maxUses < 0 || maxUses > 100) {
      return { ok: false, error: 'Invite max uses must be between 0 and 100.' };
    }
    const body = {
      max_age: maxAge,
      max_uses: maxUses,
      temporary: opts.temporary === true,
      unique: opts.unique === true,
    };
    const roles = parseIdList(opts.roleIds, 100);
    if (!roles.ok) {
      return {
        ok: false,
        error: roles.error === 'max' ? 'Add up to 100 role IDs.' : 'Role IDs must be 15 to 22 digits, separated by commas.',
      };
    }
    if (roles.ids.length) body.role_ids = roles.ids;
    const targets = parseIdList(opts.targetUserIds, 1000);
    if (!targets.ok) {
      return {
        ok: false,
        error: targets.error === 'max' ? 'Add up to 1000 target user IDs.' : 'Target user IDs must be 15 to 22 digits, separated by commas.',
      };
    }
    if (targets.ids.length) body.target_user_ids = targets.ids;
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = {
      method: 'POST',
      headers: { Authorization: secret, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      return classify(response.status, json, response.headers);
    }
    const invite = inviteFromJson(json, opts.channelId);
    if (!invite) return { ok: false, status: response.status, error: 'Discord did not return an invite code.' };
    return { ok: true, invite, code: invite.code, url: invite.url };
  }

  async function listInvites(options) {
    const opts = options || {};
    let url;
    try {
      url = channelInvitesUrl(opts.channelId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'GET', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: 'No permission to read channel invites.' };
    if (response.status === 404) {
      const friendly = friendlyError(json);
      const code = Number(json && json.code) || 0;
      return {
        ok: false,
        status: 404,
        error: friendly || (code === 10003 ? 'Channel not found. Check the channel ID.' : 'Channel invites not found.'),
      };
    }
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const raw = Array.isArray(json) ? json : [];
    const invites = [];
    for (const item of raw) {
      const invite = inviteFromJson(item, opts.channelId);
      if (invite) invites.push(invite);
    }
    return { ok: true, invites, count: invites.length };
  }

  async function deleteInvite(options) {
    const opts = options || {};
    let url;
    try {
      url = inviteUrl(opts.code, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'DELETE', headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) {
      return { ok: false, status: 403, error: friendlyError(json) || 'No permission to delete that invite.' };
    }
    if (response.status === 404) {
      if (Number(json && json.code) === 10006) return { ok: true, already: true, code: inviteCode(opts.code) };
      return { ok: false, status: 404, error: friendlyError(json) || 'Invite not found.' };
    }
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      return classify(response.status, json, response.headers);
    }
    return { ok: true, code: inviteCode(opts.code) };
  }

  // Round 121: edit one message. The body carries the new text and, when no
  // pings is on, allowed_mentions parse [].
  function editBody(content, options) {
    const opts = options && typeof options === 'object' ? options : {};
    const text = String(content == null ? '' : content);
    const attachments = cleanEditAttachments(opts.attachments);
    if (!text.trim() && !attachments) throw new Error('Add the new message text.');
    if (text.length > 2000) throw new Error('New message text is over 2000 characters.');
    const body = {};
    if (text.trim()) body.content = text;
    if (attachments) body.attachments = attachments;
    if (opts.noPings === true) body.allowed_mentions = { parse: [] };
    return body;
  }

  async function editMessage(options) {
    const opts = options || {};
    let url;
    try {
      url = editMessageUrl(opts.channelId, opts.messageId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    let body;
    try {
      body = editBody(opts.content, { noPings: opts.noPings === true, attachments: opts.attachments });
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = {
      method: 'PATCH',
      headers: { Authorization: secret, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    return classify(response.status, json, response.headers);
  }

  // Round 140: read one webhook message by ID with the webhook token.
  async function getWebhookMessage(options) {
    const opts = options || {};
    let url;
    try {
      url = webhookMessageUrl(opts.webhookUrl, opts.messageId, { origin: opts.origin, threadId: opts.threadId });
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'GET', headers: {}, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Webhook token is invalid.' };
    if (response.status === 403) {
      const friendly = friendlyError(json);
      return { ok: false, status: 403, error: friendly || 'Missing access to that webhook.' };
    }
    if (response.status === 404) {
      const friendly = friendlyError(json);
      return { ok: false, status: 404, error: friendly || 'Webhook message not found.' };
    }
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const friendly = friendlyError(json);
      if (friendly) return { ok: false, status: response.status, error: friendly };
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    const id = messageId(json && json.id) || messageId(opts.messageId);
    const author = json && json.author ? clean(json.author.global_name || json.author.username) : '';
    const extras = messageExtras(json);
    return {
      ok: true,
      message: {
        id,
        author,
        content: json && typeof json.content === 'string' ? json.content : '',
        timestamp: json && json.timestamp ? String(json.timestamp) : '',
        embeds: Array.isArray(json && json.embeds) ? json.embeds.length : 0,
        attachments: Array.isArray(json && json.attachments) ? json.attachments.length : 0,
        extras,
        extrasText: messageExtrasText(extras),
        files: attachmentList(json),
      },
    };
  }

  // Round 122: edit a webhook message with the same body rules. The webhook
  // URL carries the webhook id and token. A thread message can pass threadId.
  async function editWebhookMessage(options) {
    const opts = options || {};
    let url;
    try {
      url = webhookMessageUrl(opts.webhookUrl, opts.messageId, { origin: opts.origin, threadId: opts.threadId });
    } catch (error) {
      return { ok: false, error: error.message };
    }
    let body;
    try {
      body = editBody(opts.content, { noPings: opts.noPings === true, attachments: opts.attachments });
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 401) return { ok: false, status: 401, error: 'Webhook token is invalid.' };
    if (response.status === 403) {
      const friendly = friendlyError(json);
      return { ok: false, status: 403, error: friendly || 'Missing access to that webhook.' };
    }
    if (response.status === 404) {
      const friendly = friendlyError(json);
      return { ok: false, status: 404, error: friendly || 'Webhook message not found.' };
    }
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit.',
      };
    }
    return classify(response.status, json, response.headers);
  }

  // A live run must know the channel type. A checked channel is reused; an
  // unchecked one is read once before the first send.
  async function verifyChannel(options) {
    const opts = options || {};
    if (opts.channel && opts.channel.ok === true) return opts.channel;
    return channelInfo(opts);
  }

  // The run key pins a live run to the channel IDs frozen at Start. A send
  // must target one of them; a page-path key pins a DOM run to the open channel.
  function runKeyFor(targets) {
    const list = (Array.isArray(targets) ? targets : [])
      .map((id) => channelId(id))
      .filter(Boolean);
    return 'api:' + list.join(',');
  }

  function runKeyAllows(key, channelIdValue) {
    const raw = String(key == null ? '' : key);
    if (!raw) return true;
    if (raw.indexOf('api:') !== 0) return false;
    const target = channelId(channelIdValue);
    if (!target) return false;
    return raw.slice(4).split(',').includes(target);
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
    const blocked = channelBlock(channel);
    if (blocked) {
      return { ok: false, message: blocked };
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

  // Round 133: audit log, bulk ban, prune and scheduled events.
  function snowflakeTime(value) {
    const id = snowflake(value);
    if (!id) return '';
    try {
      const ms = Number((BigInt(id) >> 22n) + 1420070400000n);
      if (!Number.isFinite(ms) || ms <= 0) return '';
      return new Date(ms).toISOString();
    } catch (_) {
      return '';
    }
  }

  const AUDIT_ACTIONS = {
    1: 'Server updated',
    10: 'Channel created',
    11: 'Channel updated',
    12: 'Channel deleted',
    13: 'Channel permission added',
    14: 'Channel permission updated',
    15: 'Channel permission deleted',
    16: 'Channels reordered',
    20: 'Member kicked',
    21: 'Members pruned',
    22: 'Member banned',
    23: 'Member unbanned',
    24: 'Member updated',
    25: 'Member role updated',
    26: 'Member moved',
    27: 'Member disconnected',
    28: 'Bot added',
    30: 'Role created',
    31: 'Role updated',
    32: 'Role deleted',
    33: 'Roles reordered',
    40: 'Invite created',
    41: 'Invite updated',
    42: 'Invite deleted',
    50: 'Webhook created',
    51: 'Webhook updated',
    52: 'Webhook deleted',
    60: 'Emoji created',
    61: 'Emoji updated',
    62: 'Emoji deleted',
    72: 'Message deleted',
    73: 'Messages bulk deleted',
    74: 'Message pinned',
    75: 'Message unpinned',
    80: 'App added',
    81: 'App updated',
    82: 'App removed',
    83: 'Stage started',
    84: 'Stage updated',
    85: 'Stage ended',
    90: 'Sticker created',
    91: 'Sticker updated',
    92: 'Sticker deleted',
    100: 'Event created',
    101: 'Event updated',
    102: 'Event deleted',
    110: 'Thread created',
    111: 'Thread updated',
    112: 'Thread deleted',
    121: 'Command permissions updated',
    130: 'Sound created',
    131: 'Sound updated',
    132: 'Sound deleted',
    140: 'Auto mod rule created',
    141: 'Auto mod rule updated',
    142: 'Auto mod rule deleted',
    143: 'Auto mod blocked a message',
    144: 'Auto mod flagged a message',
    145: 'Auto mod timed out a member',
    146: 'Auto mod quarantined a member',
    150: 'Monetization request created',
    151: 'Monetization terms accepted',
    163: 'Onboarding prompt created',
    164: 'Onboarding prompt updated',
    165: 'Onboarding prompt deleted',
    166: 'Onboarding created',
    167: 'Onboarding updated',
    190: 'Server guide created',
    191: 'Server guide updated',
    192: 'Voice status set',
    193: 'Voice status deleted',
  };

  function auditActionName(type) {
    const n = Number(type);
    if (!Number.isInteger(n)) return 'Action';
    return AUDIT_ACTIONS[n] || ('Action ' + n);
  }

  function guildAuditLogUrl(guildIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/audit-logs';
  }

  async function listAuditLog(options) {
    const opts = options || {};
    let url;
    try {
      url = guildAuditLogUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const limitRaw = opts.limit == null || opts.limit === '' ? 25 : Number(opts.limit);
    if (!Number.isInteger(limitRaw) || limitRaw < 1 || limitRaw > 100) {
      return { ok: false, error: 'Audit limit must be 1 to 100.' };
    }
    const params = ['limit=' + limitRaw];
    const actionRaw = opts.actionType == null || opts.actionType === '' ? '' : String(opts.actionType).trim();
    if (actionRaw) {
      if (!/^\d+$/.test(actionRaw)) return { ok: false, error: 'Action filter is not valid.' };
      params.push('action_type=' + actionRaw);
    }
    const userRaw = clean(opts.userId);
    if (userRaw) {
      const uid = snowflake(userRaw);
      if (!uid) return { ok: false, error: 'User ID must be 15 to 22 digits.' };
      params.push('user_id=' + uid);
    }
    url += '?' + params.join('&');
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read the audit log.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    const json = result.json || {};
    const raw = Array.isArray(json.audit_log_entries) ? json.audit_log_entries : [];
    const users = {};
    for (const user of Array.isArray(json.users) ? json.users : []) {
      const id = messageId(user && user.id);
      if (!id) continue;
      const username = clean(user.username);
      const globalName = clean(user.global_name);
      users[id] = { username, name: globalName || username || ('user ' + id) };
    }
    const entries = [];
    for (const item of raw) {
      const id = messageId(item && item.id);
      if (!id) continue;
      const actionType = Number(item.action_type);
      const userId = messageId(item.user_id);
      const who = userId && users[userId] ? users[userId] : null;
      const extra = item && item.options && typeof item.options === 'object' ? item.options : {};
      entries.push({
        id,
        actionType: Number.isInteger(actionType) ? actionType : 0,
        action: auditActionName(actionType),
        userId,
        userName: who ? who.name : (userId ? 'user ' + userId : ''),
        targetId: clean(item.target_id),
        reason: clean(item.reason),
        time: snowflakeTime(id),
        changes: Array.isArray(item.changes) ? item.changes.length : 0,
        count: clean(extra.count),
        channelId: messageId(extra.channel_id),
        membersRemoved: clean(extra.members_removed),
        deleteMemberDays: clean(extra.delete_member_days),
      });
    }
    return { ok: true, entries, count: entries.length };
  }

  function guildBulkBanUrl(guildIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/bulk-ban';
  }

  async function bulkBanMembers(options) {
    const opts = options || {};
    let url;
    try {
      url = guildBulkBanUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const parsed = parseIdList(opts.userIds, 200);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error === 'max' ? 'Add up to 200 user IDs.' : 'User IDs must be 15 to 22 digits, separated by commas.' };
    }
    if (!parsed.ids.length) return { ok: false, error: 'Add at least one user ID.' };
    const secondsRaw = opts.deleteMessageSeconds == null || opts.deleteMessageSeconds === '' ? 0 : Number(opts.deleteMessageSeconds);
    if (!Number.isInteger(secondsRaw) || secondsRaw < 0 || secondsRaw > 604800) {
      return { ok: false, error: 'Delete seconds must be 0 to 604800.' };
    }
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const body = { user_ids: parsed.ids };
    if (secondsRaw > 0) body.delete_message_seconds = secondsRaw;
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'POST', url, body, headers, {
      403: 'No permission to bulk ban users.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    const json = result.json || {};
    const banned = (Array.isArray(json.banned_users) ? json.banned_users : []).map((id) => snowflake(id)).filter(Boolean);
    const failed = (Array.isArray(json.failed_users) ? json.failed_users : []).map((id) => snowflake(id)).filter(Boolean);
    return { ok: true, banned, failed, bannedCount: banned.length, failedCount: failed.length };
  }

  function guildPruneUrl(guildIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/prune';
  }

  function pruneDays(value) {
    const raw = value == null || value === '' ? 7 : Number(value);
    if (!Number.isInteger(raw) || raw < 1 || raw > 30) return { ok: false, error: 'Prune days must be 1 to 30.' };
    return { ok: true, days: raw };
  }

  async function countGuildPrune(options) {
    const opts = options || {};
    let url;
    try {
      url = guildPruneUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const days = pruneDays(opts.days);
    if (!days.ok) return { ok: false, error: days.error };
    const roles = parseIdList(opts.includeRoles, 100);
    if (!roles.ok) {
      return { ok: false, error: roles.error === 'max' ? 'Add up to 100 role IDs.' : 'Role IDs must be 15 to 22 digits, separated by commas.' };
    }
    const params = ['days=' + days.days];
    if (roles.ids.length) params.push('include_roles=' + roles.ids.join(','));
    url += '?' + params.join('&');
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to count prune.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    const pruned = result.json && typeof result.json.pruned === 'number' ? result.json.pruned : 0;
    return { ok: true, pruned, days: days.days };
  }

  async function beginGuildPrune(options) {
    const opts = options || {};
    let url;
    try {
      url = guildPruneUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const days = pruneDays(opts.days);
    if (!days.ok) return { ok: false, error: days.error };
    const roles = parseIdList(opts.includeRoles, 100);
    if (!roles.ok) {
      return { ok: false, error: roles.error === 'max' ? 'Add up to 100 role IDs.' : 'Role IDs must be 15 to 22 digits, separated by commas.' };
    }
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const body = { days: days.days, compute_prune_count: true };
    if (roles.ids.length) body.include_roles = roles.ids;
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'POST', url, body, headers, {
      403: 'No permission to prune members.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    const pruned = result.json && typeof result.json.pruned === 'number' ? result.json.pruned : null;
    return { ok: true, pruned, days: days.days };
  }

  const EVENT_STATUS_NAMES = { 1: 'scheduled', 2: 'active', 3: 'completed', 4: 'canceled' };
  const EVENT_ENTITY_NAMES = { 1: 'stage', 2: 'voice', 3: 'external' };
  const EVENT_ENTITY_TYPES = { stage: 1, voice: 2, external: 3 };
  const EVENT_RECURRENCE_NAMES = ['yearly', 'monthly', 'weekly', 'daily'];
  const EVENT_WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const EVENT_NTH_NAMES = ['first', 'second', 'third', 'fourth', 'fifth'];
  const EVENT_MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function guildScheduledEventsUrl(guildIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/scheduled-events';
  }

  function guildScheduledEventUrl(guildIdValue, eventIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    const eid = snowflake(eventIdValue);
    if (!eid) throw new Error('Event ID is not valid.');
    return guildScheduledEventsUrl(gid, origin) + '/' + eid;
  }

  function guildScheduledEventUsersUrl(guildIdValue, eventIdValue, origin) {
    return guildScheduledEventUrl(guildIdValue, eventIdValue, origin) + '/users';
  }

  function eventTime(value, label) {
    const raw = clean(value);
    if (!raw) return { ok: true, iso: '' };
    const ms = Date.parse(raw);
    if (!Number.isFinite(ms)) return { ok: false, error: label + ' is not valid.' };
    return { ok: true, iso: new Date(ms).toISOString() };
  }

  function recurrenceRuleFromJson(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const frequency = Number(raw.frequency);
    if (!Number.isInteger(frequency) || frequency < 0 || frequency > 3) return null;
    const interval = Math.max(1, Math.round(Number(raw.interval) || 1));
    const byWeekday = Array.isArray(raw.by_weekday)
      ? raw.by_weekday.map((day) => Number(day)).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)
      : [];
    const byNWeekday = Array.isArray(raw.by_n_weekday)
      ? raw.by_n_weekday
        .map((item) => ({ n: Number(item && item.n), day: Number(item && item.day) }))
        .filter((item) => Number.isInteger(item.n) && item.n >= 1 && item.n <= 5 && Number.isInteger(item.day) && item.day >= 0 && item.day <= 6)
      : [];
    const byMonth = Array.isArray(raw.by_month)
      ? raw.by_month.map((month) => Number(month)).filter((month) => Number.isInteger(month) && month >= 1 && month <= 12)
      : [];
    const byMonthDay = Array.isArray(raw.by_month_day)
      ? raw.by_month_day.map((day) => Number(day)).filter((day) => Number.isInteger(day) && day >= 1 && day <= 31)
      : [];
    const count = Number.isInteger(Number(raw.count)) && Number(raw.count) > 0 ? Number(raw.count) : null;
    return {
      start: clean(raw.start),
      end: clean(raw.end),
      frequency,
      frequencyName: EVENT_RECURRENCE_NAMES[frequency] || 'daily',
      interval,
      byWeekday,
      byNWeekday,
      byMonth,
      byMonthDay,
      count,
    };
  }

  function recurrenceText(rule) {
    if (!rule) return '';
    const dayName = (day) => EVENT_WEEKDAY_NAMES[day] || '';
    const nthName = (n) => EVENT_NTH_NAMES[n - 1] || '';
    const monthName = (m) => EVENT_MONTH_NAMES[m - 1] || '';
    if (rule.frequency === 3) {
      const days = rule.byWeekday || [];
      const key = days.join(',');
      if (key === '0,1,2,3,4') return 'every weekday';
      if (key === '1,2,3,4,5') return 'Tuesday to Saturday';
      if (key === '6,0,1,2,3') return 'Sunday to Thursday';
      if (key === '4,5') return 'Friday and Saturday';
      if (key === '5,6') return 'Saturday and Sunday';
      if (key === '6,0') return 'Sunday and Monday';
      return 'every day';
    }
    if (rule.frequency === 2) {
      const day = dayName((rule.byWeekday || [])[0]);
      const every = rule.interval === 2 ? 'every 2 weeks' : 'every week';
      return day ? every + ' on ' + day : every;
    }
    if (rule.frequency === 1) {
      const item = (rule.byNWeekday || [])[0];
      if (item) return 'every month on the ' + nthName(item.n) + ' ' + dayName(item.day);
      return 'every month';
    }
    if (rule.frequency === 0) {
      const month = (rule.byMonth || [])[0];
      const day = (rule.byMonthDay || [])[0];
      if (month && day) return 'every year on ' + monthName(month) + ' ' + day;
      return 'every year';
    }
    return '';
  }

  function recurrenceRuleBody(input, startIso) {
    const raw = input && typeof input === 'object' ? input : {};
    const kind = clean(raw.frequency).toLowerCase() || 'none';
    if (kind === 'none') return { ok: true, rule: null };
    const start = clean(startIso);
    if (!start) return { ok: false, error: 'Add a start time.' };
    const startCheck = eventTime(start, 'Start time');
    if (!startCheck.ok) return { ok: false, error: startCheck.error };
    const weekday = raw.weekday == null || raw.weekday === '' ? 0 : Number(raw.weekday);
    const nth = raw.nth == null || raw.nth === '' ? 1 : Number(raw.nth);
    const month = raw.month == null || raw.month === '' ? 1 : Number(raw.month);
    const monthDay = raw.monthDay == null || raw.monthDay === '' ? 1 : Number(raw.monthDay);
    const rule = { start: startCheck.iso };
    if (kind === 'daily') {
      rule.frequency = 3;
      rule.interval = 1;
    } else if (kind === 'weekdays') {
      rule.frequency = 3;
      rule.interval = 1;
      rule.by_weekday = [0, 1, 2, 3, 4];
    } else if (kind === 'weekly' || kind === 'biweekly') {
      if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) return { ok: false, error: 'Weekday must be Monday to Sunday.' };
      rule.frequency = 2;
      rule.interval = kind === 'biweekly' ? 2 : 1;
      rule.by_weekday = [weekday];
    } else if (kind === 'monthly') {
      if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) return { ok: false, error: 'Weekday must be Monday to Sunday.' };
      if (!Number.isInteger(nth) || nth < 1 || nth > 5) return { ok: false, error: 'Week of month must be 1 to 5.' };
      rule.frequency = 1;
      rule.interval = 1;
      rule.by_n_weekday = [{ n: nth, day: weekday }];
    } else if (kind === 'yearly') {
      if (!Number.isInteger(month) || month < 1 || month > 12) return { ok: false, error: 'Month must be 1 to 12.' };
      if (!Number.isInteger(monthDay) || monthDay < 1 || monthDay > 31) return { ok: false, error: 'Day of month must be 1 to 31.' };
      rule.frequency = 0;
      rule.interval = 1;
      rule.by_month = [month];
      rule.by_month_day = [monthDay];
    } else {
      return { ok: false, error: 'Repeat must be none, daily, weekdays, weekly, biweekly, monthly or yearly.' };
    }
    return { ok: true, rule };
  }

  function scheduledEventFromJson(json) {
    const item = json && typeof json === 'object' ? json : {};
    const id = messageId(item.id);
    const status = Number(item.status);
    const entityType = Number(item.entity_type);
    const metadata = item.entity_metadata && typeof item.entity_metadata === 'object' ? item.entity_metadata : {};
    const creator = item.creator && typeof item.creator === 'object' ? item.creator : {};
    const creatorName = clean(creator.global_name) || clean(creator.username) || '';
    return {
      id,
      guildId: messageId(item.guild_id),
      channelId: messageId(item.channel_id),
      name: clean(item.name),
      description: clean(item.description),
      start: clean(item.scheduled_start_time),
      end: clean(item.scheduled_end_time),
      status: Number.isInteger(status) ? status : 0,
      statusName: EVENT_STATUS_NAMES[status] || 'unknown',
      entityType: Number.isInteger(entityType) ? entityType : 0,
      entityName: EVENT_ENTITY_NAMES[entityType] || 'unknown',
      location: clean(metadata.location),
      image: clean(item.image),
      userCount: typeof item.user_count === 'number' ? item.user_count : null,
      creatorId: messageId(item.creator_id) || messageId(creator.id),
      creatorName,
      recurrence: recurrenceRuleFromJson(item.recurrence_rule),
      recurrenceText: recurrenceText(recurrenceRuleFromJson(item.recurrence_rule)),
    };
  }

  async function listGuildScheduledEvents(options) {
    const opts = options || {};
    let url;
    try {
      url = guildScheduledEventsUrl(opts.guildId, opts.origin) + '?with_user_count=true';
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read events.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    const raw = Array.isArray(result.json) ? result.json : [];
    const events = raw.map(scheduledEventFromJson).filter((event) => event.id);
    return { ok: true, events, count: events.length };
  }

  async function createGuildScheduledEvent(options) {
    const opts = options || {};
    let url;
    try {
      url = guildScheduledEventsUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const name = clean(opts.name);
    if (!name) return { ok: false, error: 'Add an event name.' };
    if (name.length > 100) return { ok: false, error: 'Event name must be 1 to 100 characters.' };
    const description = clean(opts.description);
    if (description.length > 1000) return { ok: false, error: 'Description must be 1000 characters or less.' };
    const startRaw = clean(opts.start);
    if (!startRaw) return { ok: false, error: 'Add a start time.' };
    const start = eventTime(startRaw, 'Start time');
    if (!start.ok) return { ok: false, error: start.error };
    const kind = clean(opts.entityType).toLowerCase() || 'voice';
    const entityType = EVENT_ENTITY_TYPES[kind];
    if (!entityType) return { ok: false, error: 'Event type must be voice, stage or external.' };
    const endRaw = clean(opts.end);
    let endIso = '';
    if (endRaw) {
      const end = eventTime(endRaw, 'End time');
      if (!end.ok) return { ok: false, error: end.error };
      if (Date.parse(end.iso) <= Date.parse(start.iso)) return { ok: false, error: 'End time must be after the start time.' };
      endIso = end.iso;
    }
    const body = {
      name,
      privacy_level: 2,
      scheduled_start_time: start.iso,
      entity_type: entityType,
    };
    if (description) body.description = description;
    if (opts.image !== undefined) {
      const image = opts.image === null ? '' : clean(opts.image);
      if (image) {
        if (!/^data:image\/(png|jpeg|jpg|gif);base64,/.test(image)) return { ok: false, error: 'Cover image must be a PNG, JPG or GIF data URI.' };
        const comma = image.indexOf(',');
        const bytes = Math.floor(((image.length - comma - 1) * 3) / 4);
        if (bytes > EVENT_IMAGE_MAX_BYTES) return { ok: false, error: 'Cover image must be 8 MB or less.' };
        body.image = image;
      }
    }
    if (entityType === 3) {
      if (!endIso) return { ok: false, error: 'Add an end time.' };
      const location = clean(opts.location);
      if (!location) return { ok: false, error: 'Add a location.' };
      if (location.length > 100) return { ok: false, error: 'Location must be 1 to 100 characters.' };
      body.scheduled_end_time = endIso;
      body.channel_id = null;
      body.entity_metadata = { location };
    } else {
      const channelRaw = clean(opts.channelId);
      if (!channelRaw) return { ok: false, error: 'Add a channel ID.' };
      const channel = snowflake(channelRaw);
      if (!channel) return { ok: false, error: 'Channel ID is not valid.' };
      body.channel_id = channel;
      if (endIso) body.scheduled_end_time = endIso;
    }
    if (opts.recurrence !== undefined && opts.recurrence !== null) {
      const rule = recurrenceRuleBody(opts.recurrence, start.iso);
      if (!rule.ok) return { ok: false, error: rule.error };
      if (rule.rule) body.recurrence_rule = rule.rule;
    }
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'POST', url, body, headers, {
      403: 'No permission to create events.',
      404: 'Server or channel not found.',
    });
    if (!result.ok) return result;
    const event = scheduledEventFromJson(result.json);
    if (!event.id) return { ok: false, error: 'Discord did not return an event ID.' };
    return { ok: true, event };
  }

  async function modifyGuildScheduledEventStatus(options) {
    const opts = options || {};
    let url;
    try {
      url = guildScheduledEventUrl(opts.guildId, opts.eventId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const map = { start: 2, end: 3, cancel: 4 };
    const status = typeof opts.status === 'number' ? opts.status : map[clean(opts.status).toLowerCase()];
    if (!status || [2, 3, 4].indexOf(status) === -1) return { ok: false, error: 'Event status is not valid.' };
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'PATCH', url, { status }, headers, {
      403: 'No permission to edit that event.',
      404: 'Event not found. Check the event ID.',
    });
    if (!result.ok) return result;
    return { ok: true, event: scheduledEventFromJson(result.json) };
  }

  async function deleteGuildScheduledEvent(options) {
    const opts = options || {};
    let url;
    try {
      url = guildScheduledEventUrl(opts.guildId, opts.eventId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'DELETE', url, undefined, headers, {
      403: 'No permission to delete that event.',
      404: 'Event not found. Check the event ID.',
    });
    if (!result.ok) return result;
    return { ok: true, id: snowflake(opts.eventId) };
  }

  async function listGuildScheduledEventUsers(options) {
    const opts = options || {};
    let url;
    try {
      url = guildScheduledEventUsersUrl(opts.guildId, opts.eventId, opts.origin) + '?limit=100&with_member=true';
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read event users.',
      404: 'Event not found. Check the event ID.',
    });
    if (!result.ok) return result;
    const raw = Array.isArray(result.json) ? result.json : [];
    const users = [];
    for (const item of raw) {
      const user = item && item.user ? item.user : {};
      const id = messageId(user.id);
      if (!id) continue;
      const username = clean(user.username);
      const globalName = clean(user.global_name);
      users.push({
        id,
        name: globalName || username || ('user ' + id),
        username,
        bot: Boolean(user.bot),
      });
    }
    return { ok: true, users, count: users.length };
  }

  // Round 134: auto moderation rules. List, create, toggle and delete rules.
  const AUTO_MOD_EVENT_NAMES = { 1: 'message sent', 2: 'member profile' };
  const AUTO_MOD_TRIGGER_NAMES = { 1: 'keyword', 3: 'spam', 4: 'keyword preset', 5: 'mention spam', 6: 'member profile' };
  const AUTO_MOD_TRIGGERS = { keyword: 1, spam: 3, preset: 4, mention: 5, profile: 6 };
  const AUTO_MOD_ACTION_NAMES = { 1: 'block message', 2: 'send alert', 3: 'timeout', 4: 'block interaction' };
  const AUTO_MOD_ACTIONS = { block: 1, alert: 2, timeout: 3, interaction: 4 };
  const AUTO_MOD_PRESET_NAMES = { 1: 'profanity', 2: 'sexual content', 3: 'slurs' };
  const AUTO_MOD_PRESETS = { profanity: 1, sexual: 2, slurs: 3 };

  function guildAutoModRulesUrl(guildIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/auto-moderation/rules';
  }

  function guildAutoModRuleUrl(guildIdValue, ruleIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    const rid = snowflake(ruleIdValue);
    if (!rid) throw new Error('Rule ID is not valid.');
    return guildAutoModRulesUrl(gid, origin) + '/' + rid;
  }

  function autoModRuleFromJson(json) {
    const item = json && typeof json === 'object' ? json : {};
    const id = messageId(item.id);
    const eventType = Number(item.event_type);
    const triggerType = Number(item.trigger_type);
    const meta = item.trigger_metadata && typeof item.trigger_metadata === 'object' ? item.trigger_metadata : {};
    const keywords = Array.isArray(meta.keyword_filter) ? meta.keyword_filter.map(clean).filter(Boolean) : [];
    const regexPatterns = Array.isArray(meta.regex_patterns) ? meta.regex_patterns.map(clean).filter(Boolean) : [];
    const presets = Array.isArray(meta.presets) ? meta.presets.map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
    const allowList = Array.isArray(meta.allow_list) ? meta.allow_list.map(clean).filter(Boolean) : [];
    const mentionLimit = typeof meta.mention_total_limit === 'number' ? meta.mention_total_limit : null;
    const actions = [];
    for (const raw of Array.isArray(item.actions) ? item.actions : []) {
      const action = raw && typeof raw === 'object' ? raw : {};
      const type = Number(action.type);
      const data = action.metadata && typeof action.metadata === 'object' ? action.metadata : {};
      actions.push({
        type: Number.isInteger(type) ? type : 0,
        name: AUTO_MOD_ACTION_NAMES[type] || 'action',
        channelId: messageId(data.channel_id),
        durationSeconds: typeof data.duration_seconds === 'number' ? data.duration_seconds : null,
        customMessage: clean(data.custom_message),
      });
    }
    const actionText = actions.map((action) => {
      if (action.type === 3 && action.durationSeconds) return 'timeout ' + Math.round(action.durationSeconds / 60) + ' min';
      return action.name;
    }).join(' + ');
    const triggerName = AUTO_MOD_TRIGGER_NAMES[triggerType] || 'unknown';
    const bits = [];
    if (keywords.length) bits.push('keywords: ' + keywords.slice(0, 3).join(', ') + (keywords.length > 3 ? ' +' + (keywords.length - 3) : ''));
    if (regexPatterns.length) bits.push(regexPatterns.length + ' regex');
    if (presets.length) bits.push('presets: ' + presets.map((n) => AUTO_MOD_PRESET_NAMES[n] || ('preset ' + n)).join(', '));
    if (mentionLimit != null) bits.push('mentions over ' + mentionLimit);
    if (triggerType === 3) bits.push('generic spam');
    const triggerText = bits.join(' · ') || triggerName;
    const exemptRoles = Array.isArray(item.exempt_roles) ? item.exempt_roles.map(messageId).filter(Boolean) : [];
    const exemptChannels = Array.isArray(item.exempt_channels) ? item.exempt_channels.map(messageId).filter(Boolean) : [];
    return {
      id,
      guildId: messageId(item.guild_id),
      name: clean(item.name),
      creatorId: messageId(item.creator_id),
      eventType: Number.isInteger(eventType) ? eventType : 0,
      eventName: AUTO_MOD_EVENT_NAMES[eventType] || 'unknown',
      triggerType: Number.isInteger(triggerType) ? triggerType : 0,
      triggerName,
      triggerText,
      keywords,
      regexPatterns,
      presets,
      presetNames: presets.map((n) => AUTO_MOD_PRESET_NAMES[n] || ('preset ' + n)),
      allowList,
      mentionLimit,
      mentionRaid: meta.mention_raid_protection_enabled === true,
      actions,
      actionText,
      enabled: item.enabled === true,
      exemptRoles,
      exemptChannels,
    };
  }

  function parseTextList(value, max, maxChars, noun, plural, separator) {
    if (value == null) return { ok: true, list: [] };
    const raw = Array.isArray(value) ? value : String(value).split(separator || /[,\n]+/);
    const list = [];
    for (const item of raw) {
      const text = clean(item);
      if (!text) continue;
      if (text.length > maxChars) return { ok: false, error: noun + ' must be ' + maxChars + ' characters or less.' };
      if (!list.includes(text)) list.push(text);
    }
    if (list.length > max) return { ok: false, error: 'Too many ' + plural + '. Max is ' + max + '.' };
    return { ok: true, list };
  }

  async function listAutoModRules(options) {
    const opts = options || {};
    let url;
    try {
      url = guildAutoModRulesUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read auto mod rules.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    const raw = Array.isArray(result.json) ? result.json : [];
    const rules = raw.map(autoModRuleFromJson).filter((rule) => rule.id);
    return { ok: true, rules, count: rules.length };
  }

  async function createAutoModRule(options) {
    const opts = options || {};
    let url;
    try {
      url = guildAutoModRulesUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const name = clean(opts.name);
    if (!name) return { ok: false, error: 'Add a rule name.' };
    if (name.length > 100) return { ok: false, error: 'Rule name must be 1 to 100 characters.' };
    const triggerKey = clean(opts.trigger).toLowerCase() || 'keyword';
    const triggerType = AUTO_MOD_TRIGGERS[triggerKey];
    if (!triggerType) return { ok: false, error: 'Trigger must be keyword, spam, preset, mention or profile.' };
    const eventType = triggerType === 6 ? 2 : 1;
    const body = { name, event_type: eventType, trigger_type: triggerType };
    const meta = autoModMetadataFor(triggerType, opts);
    if (!meta.ok) return meta;
    if (Object.keys(meta.metadata).length) body.trigger_metadata = meta.metadata;
    const actionKey = clean(opts.action).toLowerCase() || 'block';
    const actionType = AUTO_MOD_ACTIONS[actionKey];
    if (!actionType) return { ok: false, error: 'Action must be block, alert, timeout or interaction.' };
    if (actionType === 3 && triggerType !== 1 && triggerType !== 5) {
      return { ok: false, error: 'Timeout works only with keyword or mention spam rules.' };
    }
    const built = autoModActionsFor(actionType, opts);
    if (!built.ok) return built;
    body.actions = built.actions;
    if (opts.enabled !== undefined) body.enabled = opts.enabled === true;
    const roles = parseIdList(opts.exemptRoles, 20);
    if (!roles.ok) return { ok: false, error: roles.error === 'max' ? 'Exempt roles must be 20 or less.' : 'Exempt role IDs must be 15 to 22 digits, separated by commas.' };
    if (roles.ids.length) body.exempt_roles = roles.ids;
    const channels = parseIdList(opts.exemptChannels, 50);
    if (!channels.ok) return { ok: false, error: channels.error === 'max' ? 'Exempt channels must be 50 or less.' : 'Exempt channel IDs must be 15 to 22 digits, separated by commas.' };
    if (channels.ids.length) body.exempt_channels = channels.ids;
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'POST', url, body, headers, {
      403: 'No permission to create auto mod rules.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    const rule = autoModRuleFromJson(result.json);
    if (!rule.id) return { ok: false, error: 'Discord did not return a rule ID.' };
    return { ok: true, rule };
  }

  async function modifyAutoModRule(options) {
    const opts = options || {};
    let url;
    try {
      url = guildAutoModRuleUrl(opts.guildId, opts.ruleId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const body = {};
    if (opts.enabled !== undefined) {
      if (opts.enabled !== true && opts.enabled !== false) return { ok: false, error: 'Enabled must be true or false.' };
      body.enabled = opts.enabled;
    }
    if (opts.name !== undefined) {
      const name = clean(opts.name);
      if (!name) return { ok: false, error: 'Add a rule name.' };
      if (name.length > 100) return { ok: false, error: 'Rule name must be 1 to 100 characters.' };
      body.name = name;
    }
    let triggerType = 0;
    if (opts.trigger !== undefined) {
      const triggerKey = clean(opts.trigger).toLowerCase();
      triggerType = AUTO_MOD_TRIGGERS[triggerKey];
      if (!triggerType) return { ok: false, error: 'Trigger must be keyword, spam, preset, mention or profile.' };
      const meta = autoModMetadataFor(triggerType, opts);
      if (!meta.ok) return meta;
      body.trigger_metadata = meta.metadata;
      body.event_type = triggerType === 6 ? 2 : 1;
    }
    if (opts.action !== undefined) {
      const actionKey = clean(opts.action).toLowerCase();
      const actionType = AUTO_MOD_ACTIONS[actionKey];
      if (!actionType) return { ok: false, error: 'Action must be block, alert, timeout or interaction.' };
      if (actionType === 3 && triggerType !== 0 && triggerType !== 1 && triggerType !== 5) {
        return { ok: false, error: 'Timeout works only with keyword or mention spam rules.' };
      }
      const built = autoModActionsFor(actionType, opts);
      if (!built.ok) return built;
      body.actions = built.actions;
    }
    if (opts.exemptRoles !== undefined) {
      const roles = parseIdList(opts.exemptRoles, 20);
      if (!roles.ok) return { ok: false, error: roles.error === 'max' ? 'Exempt roles must be 20 or less.' : 'Exempt role IDs must be 15 to 22 digits, separated by commas.' };
      body.exempt_roles = roles.ids;
    }
    if (opts.exemptChannels !== undefined) {
      const channels = parseIdList(opts.exemptChannels, 50);
      if (!channels.ok) return { ok: false, error: channels.error === 'max' ? 'Exempt channels must be 50 or less.' : 'Exempt channel IDs must be 15 to 22 digits, separated by commas.' };
      body.exempt_channels = channels.ids;
    }
    if (!Object.keys(body).length) return { ok: false, error: 'Add a rule change first.' };
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'PATCH', url, body, headers, {
      403: 'No permission to edit auto mod rules.',
      404: 'Rule not found. Check the rule ID.',
    });
    if (!result.ok) return result;
    return { ok: true, rule: autoModRuleFromJson(result.json) };
  }

  async function deleteAutoModRule(options) {
    const opts = options || {};
    let url;
    try {
      url = guildAutoModRuleUrl(opts.guildId, opts.ruleId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'DELETE', url, undefined, headers, {
      403: 'No permission to delete auto mod rules.',
      404: 'Rule not found. Check the rule ID.',
    });
    if (!result.ok) return result;
    return { ok: true, id: snowflake(opts.ruleId) };
  }

  // Round 134: create and delete guild channels.
  const CHANNEL_CREATE_TYPES = { text: 0, voice: 2, category: 4, announcement: 5, stage: 13, forum: 15 };

  async function createGuildChannel(options) {
    const opts = options || {};
    let url;
    try {
      url = guildChannelsUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const name = clean(opts.name);
    if (!name) return { ok: false, error: 'Add a channel name.' };
    if (name.length > 100) return { ok: false, error: 'Channel name must be 1 to 100 characters.' };
    const kindKey = clean(opts.type).toLowerCase() || 'text';
    const type = CHANNEL_CREATE_TYPES[kindKey];
    if (type === undefined) return { ok: false, error: 'Channel type must be text, voice, category, announcement, stage or forum.' };
    const body = { name, type };
    const topic = clean(opts.topic);
    if (topic) {
      if (type !== 0 && type !== 5 && type !== 15) return { ok: false, error: 'Topic works only on text, announcement or forum channels.' };
      if (topic.length > 1024) return { ok: false, error: 'Topic must be 0 to 1024 characters.' };
      body.topic = topic;
    }
    const parentRaw = clean(opts.parentId);
    if (parentRaw) {
      const parent = snowflake(parentRaw);
      if (!parent) return { ok: false, error: 'Category ID is not valid.' };
      body.parent_id = parent;
    }
    const slowRaw = opts.slowmode === '' || opts.slowmode == null ? 0 : Number(opts.slowmode);
    if (!Number.isInteger(slowRaw) || slowRaw < 0 || slowRaw > 21600) return { ok: false, error: 'Slowmode must be 0 to 21600 seconds.' };
    if (slowRaw > 0) {
      if (type === 4) return { ok: false, error: 'Slowmode does not work on categories.' };
      body.rate_limit_per_user = slowRaw;
    }
    if (opts.nsfw === true) {
      if (type === 4) return { ok: false, error: 'NSFW does not work on categories.' };
      body.nsfw = true;
    }
    const limitRaw = opts.userLimit === '' || opts.userLimit == null ? 0 : Number(opts.userLimit);
    if (!Number.isInteger(limitRaw) || limitRaw < 0 || limitRaw > 99) return { ok: false, error: 'User limit must be 0 to 99.' };
    if (limitRaw > 0) {
      if (type !== 2 && type !== 13) return { ok: false, error: 'User limit works only on voice or stage channels.' };
      body.user_limit = limitRaw;
    }
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'POST', url, body, headers, {
      403: 'No permission to create channels.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    const json = result.json && typeof result.json === 'object' ? result.json : {};
    const id = messageId(json.id);
    if (!id) return { ok: false, error: 'Discord did not return a channel ID.' };
    const kind = channelTypeInfo(json.type);
    return {
      ok: true,
      channel: {
        id,
        name: clean(json.name) || name,
        type: kind.type,
        typeName: kind.typeName || kindKey,
        guildId: messageId(json.guild_id) || snowflake(opts.guildId),
        parentId: messageId(json.parent_id),
        topic: clean(json.topic),
        nsfw: json.nsfw === true,
        slowmode: slowmode(json.rate_limit_per_user),
      },
    };
  }

  async function deleteChannel(options) {
    const opts = options || {};
    let url;
    try {
      url = channelUrl(opts.channelId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'DELETE', url, undefined, headers, {
      403: 'No permission to delete that channel.',
      404: 'Channel not found. Check the channel ID.',
    });
    if (!result.ok) return result;
    return { ok: true, id: channelId(opts.channelId) };
  }

  // Round 134: guild soundboard sounds.
  const SOUND_MAX_BYTES = 512 * 1024;

  function guildSoundboardSoundsUrl(guildIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/soundboard-sounds';
  }

  function guildSoundboardSoundUrl(guildIdValue, soundIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    const sid = snowflake(soundIdValue);
    if (!sid) throw new Error('Sound ID is not valid.');
    return guildSoundboardSoundsUrl(gid, origin) + '/' + sid;
  }

  function defaultSoundboardSoundsUrl(origin) {
    return baseFor(origin) + '/soundboard-default-sounds';
  }

  function soundboardSoundFromJson(json) {
    const item = json && typeof json === 'object' ? json : {};
    const user = item.user && typeof item.user === 'object' ? item.user : {};
    const rawVolume = typeof item.volume === 'number' && Number.isFinite(item.volume) ? item.volume : 1;
    const volume = Math.max(0, Math.min(1, rawVolume));
    return {
      id: clean(item.sound_id),
      guildId: messageId(item.guild_id),
      name: clean(item.name),
      volume,
      volumePercent: Math.round(volume * 100),
      emojiId: messageId(item.emoji_id),
      emojiName: clean(item.emoji_name),
      available: item.available !== false,
      userId: messageId(user.id),
      userName: clean(user.global_name) || clean(user.username),
    };
  }

  async function listGuildSoundboardSounds(options) {
    const opts = options || {};
    let url;
    try {
      url = guildSoundboardSoundsUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read soundboard sounds.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    const raw = result.json && Array.isArray(result.json.items) ? result.json.items : Array.isArray(result.json) ? result.json : [];
    const sounds = raw.map(soundboardSoundFromJson).filter((sound) => snowflake(sound.id));
    return { ok: true, sounds, count: sounds.length };
  }

  async function listDefaultSoundboardSounds(options) {
    const opts = options || {};
    const result = await jsonRequest(opts, 'GET', defaultSoundboardSoundsUrl(opts.origin), undefined, null, {
      403: 'No permission to read default sounds.',
      404: 'Default sounds not found.',
    });
    if (!result.ok) return result;
    const raw = Array.isArray(result.json) ? result.json : [];
    const sounds = raw.map(soundboardSoundFromJson).filter((sound) => sound.id);
    return { ok: true, sounds, count: sounds.length };
  }

  async function createGuildSoundboardSound(options) {
    const opts = options || {};
    let url;
    try {
      url = guildSoundboardSoundsUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const name = clean(opts.name);
    if (name.length < 2 || name.length > 32) return { ok: false, error: 'Sound name must be 2 to 32 characters.' };
    const sound = clean(opts.sound);
    if (!sound) return { ok: false, error: 'Pick an mp3 or ogg file first.' };
    if (!/^data:audio\/(mpeg|mp3|ogg);base64,[A-Za-z0-9+/=]+$/.test(sound)) {
      return { ok: false, error: 'Sound must be an mp3 or ogg data URI.' };
    }
    const base64 = sound.slice(sound.indexOf(',') + 1);
    const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
    const bytes = Math.floor((base64.length * 3) / 4) - padding;
    if (bytes > SOUND_MAX_BYTES) return { ok: false, error: 'Sound file must be 512 KB or less.' };
    const body = { name, sound };
    if (opts.volume !== undefined && opts.volume !== '' && opts.volume !== null) {
      const volume = Number(opts.volume);
      if (!Number.isFinite(volume) || volume < 0 || volume > 1) return { ok: false, error: 'Volume must be 0 to 1.' };
      body.volume = volume;
    }
    const emojiRaw = clean(opts.emoji);
    if (emojiRaw) {
      if (/^\d{15,22}$/.test(emojiRaw)) body.emoji_id = emojiRaw;
      else body.emoji_name = emojiRaw;
    }
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'POST', url, body, headers, {
      403: 'No permission to add soundboard sounds.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    const row = soundboardSoundFromJson(result.json);
    if (!row.id) return { ok: false, error: 'Discord did not return a sound ID.' };
    return { ok: true, sound: row };
  }

  async function deleteGuildSoundboardSound(options) {
    const opts = options || {};
    let url;
    try {
      url = guildSoundboardSoundUrl(opts.guildId, opts.soundId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'DELETE', url, undefined, headers, {
      403: 'No permission to delete that sound.',
      404: 'Sound not found. Check the sound ID.',
    });
    if (!result.ok) return result;
    return { ok: true, id: clean(opts.soundId) };
  }

  // Round 134: guild welcome screen.
  const WELCOME_DESCRIPTION_MAX = 140;
  const WELCOME_CHANNEL_DESCRIPTION_MAX = 50;
  const WELCOME_CHANNELS_MAX = 5;

  function guildWelcomeScreenUrl(guildIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/welcome-screen';
  }

  function welcomeScreenFromJson(json) {
    const item = json && typeof json === 'object' ? json : {};
    const channels = [];
    for (const raw of Array.isArray(item.welcome_channels) ? item.welcome_channels : []) {
      const row = raw && typeof raw === 'object' ? raw : {};
      const channelIdValue = messageId(row.channel_id);
      if (!channelIdValue) continue;
      channels.push({
        channelId: channelIdValue,
        description: clean(row.description),
        emojiId: messageId(row.emoji_id),
        emojiName: clean(row.emoji_name),
      });
    }
    return {
      description: clean(item.description),
      channels,
      enabled: item.enabled === true,
    };
  }

  function parseWelcomeChannelLines(value) {
    const lines = String(value == null ? '' : value).split(/\n+/);
    const channels = [];
    for (const line of lines) {
      const text = clean(line);
      if (!text) continue;
      const parts = text.split('|').map(clean);
      if (parts.length < 2 || parts.length > 3) return { ok: false, error: 'Each line needs a channel ID, text and emoji, separated by |.' };
      const cid = snowflake(parts[0]);
      if (!cid) return { ok: false, error: 'Channel ID must be 15 to 22 digits.' };
      const description = parts[1];
      if (!description) return { ok: false, error: 'Add a description for each welcome channel.' };
      if (description.length > WELCOME_CHANNEL_DESCRIPTION_MAX) return { ok: false, error: 'Channel description must be 50 characters or less.' };
      const emoji = parts.length === 3 ? parts[2] : '';
      const entry = { channelId: cid, description };
      if (emoji) {
        if (/^\d{15,22}$/.test(emoji)) entry.emojiId = emoji;
        else entry.emojiName = emoji;
      }
      channels.push(entry);
    }
    if (channels.length > WELCOME_CHANNELS_MAX) return { ok: false, error: 'Welcome screen channels must be 5 or less.' };
    return { ok: true, channels };
  }

  function welcomeChannelLines(channels) {
    const rows = Array.isArray(channels) ? channels : [];
    return rows.map((row) => {
      const emoji = row.emojiId || row.emojiName || '';
      return emoji ? row.channelId + ' | ' + row.description + ' | ' + emoji : row.channelId + ' | ' + row.description;
    }).join('\n');
  }

  async function getGuildWelcomeScreen(options) {
    const opts = options || {};
    let url;
    try {
      url = guildWelcomeScreenUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read the welcome screen.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    return { ok: true, screen: welcomeScreenFromJson(result.json) };
  }

  async function modifyGuildWelcomeScreen(options) {
    const opts = options || {};
    let url;
    try {
      url = guildWelcomeScreenUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const body = {};
    if (opts.enabled !== undefined) {
      if (opts.enabled !== true && opts.enabled !== false) return { ok: false, error: 'Enabled must be true or false.' };
      body.enabled = opts.enabled;
    }
    if (opts.description !== undefined) {
      const description = clean(opts.description);
      if (description.length > WELCOME_DESCRIPTION_MAX) return { ok: false, error: 'Description must be 140 characters or less.' };
      body.description = description;
    }
    if (opts.channels !== undefined) {
      const raw = Array.isArray(opts.channels) ? opts.channels : [];
      if (raw.length > WELCOME_CHANNELS_MAX) return { ok: false, error: 'Welcome screen channels must be 5 or less.' };
      const channels = [];
      for (const item of raw) {
        const row = item && typeof item === 'object' ? item : {};
        const cid = snowflake(row.channelId);
        if (!cid) return { ok: false, error: 'Channel ID is not valid.' };
        const text = clean(row.description);
        if (!text) return { ok: false, error: 'Add a description for each welcome channel.' };
        if (text.length > WELCOME_CHANNEL_DESCRIPTION_MAX) return { ok: false, error: 'Channel description must be 50 characters or less.' };
        const entry = { channel_id: cid, description: text };
        const emojiId = snowflake(row.emojiId);
        const emojiName = clean(row.emojiName);
        if (emojiId) entry.emoji_id = emojiId;
        else if (emojiName) entry.emoji_name = emojiName;
        else {
          entry.emoji_id = null;
          entry.emoji_name = null;
        }
        channels.push(entry);
      }
      body.welcome_channels = channels;
    }
    if (!Object.keys(body).length) return { ok: false, error: 'Add a welcome screen change first.' };
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'PATCH', url, body, headers, {
      403: 'No permission to edit the welcome screen.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    return { ok: true, screen: welcomeScreenFromJson(result.json) };
  }

  // Round 135: server settings, widget, onboarding, integrations, stage,
  // voice, role edit, member edit, channel overwrites and channel move.
  const GUILD_NAME_MIN = 2;
  const GUILD_NAME_MAX = 100;
  const GUILD_DESCRIPTION_MAX = 120;
  const AFK_TIMEOUTS = [60, 300, 900, 1800, 3600];
  const VERIFICATION_LEVELS = { none: 0, low: 1, medium: 2, high: 3, very_high: 4 };
  const VERIFICATION_NAMES = { 0: 'none', 1: 'low', 2: 'medium', 3: 'high', 4: 'very high' };
  const NOTIFICATION_LEVELS = { all: 0, mentions: 1 };
  const NOTIFICATION_NAMES = { 0: 'all messages', 1: 'only mentions' };
  const CONTENT_FILTERS = { disabled: 0, roles: 1, all: 2 };
  const CONTENT_FILTER_NAMES = { 0: 'disabled', 1: 'members without roles', 2: 'all members' };
  const WIDGET_STYLES = ['shield', 'banner1', 'banner2', 'banner3', 'banner4'];
  const ONBOARDING_MODES = { default: 0, advanced: 1 };
  const ONBOARDING_MODE_NAMES = { 0: 'default', 1: 'advanced' };
  const STAGE_PRIVACY = { public: 1, guild: 2 };
  const STAGE_PRIVACY_NAMES = { 1: 'public', 2: 'guild only' };
  const INCIDENT_MAX_MINUTES = 1440;
  const VOICE_STATUS_MAX = 500;
  const OVERWRITE_TYPES = { role: 0, member: 1 };
  const OVERWRITE_TYPE_NAMES = { 0: 'role', 1: 'member' };

  function guildUrl(guildIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid;
  }

  function guildPreviewUrl(guildIdValue, origin) {
    return guildUrl(guildIdValue, origin) + '/preview';
  }

  function guildVanityUrl(guildIdValue, origin) {
    return guildUrl(guildIdValue, origin) + '/vanity-url';
  }

  function guildIncidentActionsUrl(guildIdValue, origin) {
    return guildUrl(guildIdValue, origin) + '/incident-actions';
  }

  function guildFromJson(json) {
    const row = json && typeof json === 'object' ? json : {};
    const verification = Number(row.verification_level);
    const notifications = Number(row.default_message_notifications);
    const filter = Number(row.explicit_content_filter);
    const incidents = row.incidents_data && typeof row.incidents_data === 'object' ? row.incidents_data : {};
    return {
      id: messageId(row.id),
      name: clean(row.name),
      description: clean(row.description),
      ownerId: messageId(row.owner_id),
      icon: clean(row.icon),
      verificationLevel: VERIFICATION_NAMES[verification] ? verification : 0,
      verificationName: VERIFICATION_NAMES[verification] || 'none',
      notifications: NOTIFICATION_NAMES[notifications] ? notifications : 0,
      notificationName: NOTIFICATION_NAMES[notifications] || 'all messages',
      contentFilter: CONTENT_FILTER_NAMES[filter] ? filter : 0,
      contentFilterName: CONTENT_FILTER_NAMES[filter] || 'disabled',
      afkChannelId: messageId(row.afk_channel_id),
      afkTimeout: AFK_TIMEOUTS.includes(Number(row.afk_timeout)) ? Number(row.afk_timeout) : 300,
      systemChannelId: messageId(row.system_channel_id),
      rulesChannelId: messageId(row.rules_channel_id),
      publicUpdatesChannelId: messageId(row.public_updates_channel_id),
      safetyAlertsChannelId: messageId(row.safety_alerts_channel_id),
      boostBar: row.premium_progress_bar_enabled === true,
      premiumTier: Math.max(0, Math.round(Number(row.premium_tier) || 0)),
      boostCount: Math.max(0, Math.round(Number(row.premium_subscription_count) || 0)),
      preferredLocale: clean(row.preferred_locale),
      mfaLevel: Math.max(0, Math.round(Number(row.mfa_level) || 0)),
      nsfwLevel: Math.max(0, Math.round(Number(row.nsfw_level) || 0)),
      systemChannelFlags: Math.max(0, Math.round(Number(row.system_channel_flags) || 0)),
      maxMembers: Math.max(0, Math.round(Number(row.max_members) || 0)),
      maxPresences: Math.max(0, Math.round(Number(row.max_presences) || 0)),
      maxVideoChannelUsers: Math.max(0, Math.round(Number(row.max_video_channel_users) || 0)),
      maxStageVideoChannelUsers: Math.max(0, Math.round(Number(row.max_stage_video_channel_users) || 0)),
      features: Array.isArray(row.features) ? row.features.map((item) => clean(item)).filter(Boolean) : [],
      memberCount: Math.max(0, Math.round(Number(row.approximate_member_count) || 0)),
      presenceCount: Math.max(0, Math.round(Number(row.approximate_presence_count) || 0)),
      vanityCode: clean(row.vanity_url_code),
      incidents: {
        invitesDisabledUntil: clean(incidents.invites_disabled_until),
        dmsDisabledUntil: clean(incidents.dms_disabled_until),
      },
    };
  }

  async function getGuild(options) {
    const opts = options || {};
    let url;
    try {
      url = guildUrl(opts.guildId, opts.origin) + '?with_counts=true';
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read that server.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    return { ok: true, guild: guildFromJson(result.json) };
  }

  async function modifyGuild(options) {
    const opts = options || {};
    let url;
    try {
      url = guildUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const body = {};
    if (opts.name !== undefined) {
      const name = clean(opts.name);
      if (name.length < GUILD_NAME_MIN || name.length > GUILD_NAME_MAX) return { ok: false, error: 'Server name must be 2 to 100 characters.' };
      body.name = name;
    }
    if (opts.description !== undefined) {
      const description = clean(opts.description);
      if (description.length > GUILD_DESCRIPTION_MAX) return { ok: false, error: 'Description must be 120 characters or less.' };
      body.description = description || null;
    }
    if (opts.verificationLevel !== undefined) {
      const level = Number(opts.verificationLevel);
      if (!Number.isInteger(level) || level < 0 || level > 4) return { ok: false, error: 'Verification level must be 0 to 4.' };
      body.verification_level = level;
    }
    if (opts.notifications !== undefined) {
      const level = Number(opts.notifications);
      if (!Number.isInteger(level) || level < 0 || level > 1) return { ok: false, error: 'Notifications must be 0 or 1.' };
      body.default_message_notifications = level;
    }
    if (opts.contentFilter !== undefined) {
      const level = Number(opts.contentFilter);
      if (!Number.isInteger(level) || level < 0 || level > 2) return { ok: false, error: 'Content filter must be 0 to 2.' };
      body.explicit_content_filter = level;
    }
    if (opts.afkTimeout !== undefined) {
      const timeout = Number(opts.afkTimeout);
      if (!AFK_TIMEOUTS.includes(timeout)) return { ok: false, error: 'AFK timeout must be 60, 300, 900, 1800 or 3600 seconds.' };
      body.afk_timeout = timeout;
    }
    const channelFields = [
      ['afkChannelId', 'afk_channel_id', 'AFK channel ID'],
      ['systemChannelId', 'system_channel_id', 'System channel ID'],
      ['rulesChannelId', 'rules_channel_id', 'Rules channel ID'],
      ['publicUpdatesChannelId', 'public_updates_channel_id', 'Public updates channel ID'],
      ['safetyAlertsChannelId', 'safety_alerts_channel_id', 'Safety alerts channel ID'],
    ];
    for (const [key, field, label] of channelFields) {
      if (opts[key] === undefined) continue;
      const raw = clean(opts[key]);
      if (!raw || raw === 'none') {
        body[field] = null;
        continue;
      }
      const id = snowflake(raw);
      if (!id) return { ok: false, error: label + ' is not valid.' };
      body[field] = id;
    }
    if (opts.boostBar !== undefined) {
      if (opts.boostBar !== true && opts.boostBar !== false) return { ok: false, error: 'Boost bar must be true or false.' };
      body.premium_progress_bar_enabled = opts.boostBar;
    }
    if (!Object.keys(body).length) return { ok: false, error: 'Add a server change first.' };
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'PATCH', url, body, headers, {
      403: 'No permission to edit the server.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    return { ok: true, guild: guildFromJson(result.json) };
  }

  function guildPreviewFromJson(json) {
    const row = json && typeof json === 'object' ? json : {};
    return {
      id: messageId(row.id),
      name: clean(row.name),
      description: clean(row.description),
      icon: clean(row.icon),
      features: Array.isArray(row.features) ? row.features.map((item) => clean(item)).filter(Boolean) : [],
      memberCount: Math.max(0, Math.round(Number(row.approximate_member_count) || 0)),
      presenceCount: Math.max(0, Math.round(Number(row.approximate_presence_count) || 0)),
      emojiCount: Array.isArray(row.emojis) ? row.emojis.length : 0,
      stickerCount: Array.isArray(row.stickers) ? row.stickers.length : 0,
    };
  }

  async function getGuildPreview(options) {
    const opts = options || {};
    let url;
    try {
      url = guildPreviewUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read the server preview.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    return { ok: true, preview: guildPreviewFromJson(result.json) };
  }

  async function getGuildVanityUrl(options) {
    const opts = options || {};
    let url;
    try {
      url = guildVanityUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read the vanity URL.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    const json = result.json && typeof result.json === 'object' ? result.json : {};
    const code = clean(json.code);
    return {
      ok: true,
      code,
      uses: Math.max(0, Math.round(Number(json.uses) || 0)),
      url: code ? 'https://discord.gg/' + code : '',
    };
  }

  function incidentMinutes(value, label) {
    if (value === '' || value == null) return { ok: true, minutes: 0 };
    const minutes = Number(value);
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > INCIDENT_MAX_MINUTES) {
      return { ok: false, error: label + ' must be 0 to 1440 minutes.' };
    }
    return { ok: true, minutes };
  }

  async function modifyGuildIncidentActions(options) {
    const opts = options || {};
    let url;
    try {
      url = guildIncidentActionsUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const invites = incidentMinutes(opts.invitesMinutes, 'Invites off');
    if (!invites.ok) return { ok: false, error: invites.error };
    const dms = incidentMinutes(opts.dmsMinutes, 'DMs off');
    if (!dms.ok) return { ok: false, error: dms.error };
    const now = Number.isFinite(Number(opts.now)) ? Number(opts.now) : Date.now();
    const body = {
      invites_disabled_until: invites.minutes ? new Date(now + invites.minutes * 60000).toISOString() : null,
      dms_disabled_until: dms.minutes ? new Date(now + dms.minutes * 60000).toISOString() : null,
    };
    const result = await jsonRequest(opts, 'PUT', url, body, null, {
      403: 'No permission to change incident actions.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    const json = result.json && typeof result.json === 'object' ? result.json : {};
    return {
      ok: true,
      incidents: {
        invitesDisabledUntil: clean(json.invites_disabled_until),
        dmsDisabledUntil: clean(json.dms_disabled_until),
      },
    };
  }

  function guildWidgetUrl(guildIdValue, origin) {
    return guildUrl(guildIdValue, origin) + '/widget';
  }

  function guildWidgetJsonUrl(guildIdValue, origin) {
    return guildUrl(guildIdValue, origin) + '/widget.json';
  }

  function guildWidgetImageUrl(guildIdValue, styleValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    const style = clean(styleValue).toLowerCase() || 'shield';
    if (!WIDGET_STYLES.includes(style)) throw new Error('Widget style must be shield, banner1, banner2, banner3 or banner4.');
    return baseFor(origin).replace(/\/api\/v9$/, '/api') + '/guilds/' + gid + '/widget.png?style=' + style;
  }

  function widgetSettingsFromJson(json) {
    const row = json && typeof json === 'object' ? json : {};
    return { enabled: row.enabled === true, channelId: messageId(row.channel_id) };
  }

  async function getGuildWidget(options) {
    const opts = options || {};
    let url;
    try {
      url = guildWidgetUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read the widget settings.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    return { ok: true, widget: widgetSettingsFromJson(result.json) };
  }

  async function modifyGuildWidget(options) {
    const opts = options || {};
    let url;
    try {
      url = guildWidgetUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const body = {};
    if (opts.enabled !== undefined) {
      if (opts.enabled !== true && opts.enabled !== false) return { ok: false, error: 'Enabled must be true or false.' };
      body.enabled = opts.enabled;
    }
    if (opts.channelId !== undefined) {
      const raw = clean(opts.channelId);
      if (!raw || raw === 'none') {
        body.channel_id = null;
      } else {
        const cid = snowflake(raw);
        if (!cid) return { ok: false, error: 'Widget channel ID is not valid.' };
        body.channel_id = cid;
      }
    }
    if (!Object.keys(body).length) return { ok: false, error: 'Add a widget change first.' };
    const result = await jsonRequest(opts, 'PATCH', url, body, null, {
      403: 'No permission to edit the widget.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    return { ok: true, widget: widgetSettingsFromJson(result.json) };
  }

  function widgetFromJson(json) {
    const row = json && typeof json === 'object' ? json : {};
    const channels = Array.isArray(row.channels) ? row.channels : [];
    const members = Array.isArray(row.members) ? row.members : [];
    return {
      id: messageId(row.id),
      name: clean(row.name),
      instantInvite: clean(row.instant_invite),
      presenceCount: Math.max(0, Math.round(Number(row.presence_count) || 0)),
      channels: channels.map((item) => ({
        id: messageId(item && item.id),
        name: clean(item && item.name),
        position: Math.round(Number(item && item.position) || 0),
      })).filter((item) => item.id),
      members: members.map((item) => ({
        id: clean(item && item.id),
        username: clean(item && item.username),
        status: clean(item && item.status),
      })),
    };
  }

  async function getGuildWidgetJson(options) {
    const opts = options || {};
    let url;
    try {
      url = guildWidgetJsonUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method: 'GET', cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    if (response.status === 403) return { ok: false, status: 403, error: 'Widget is off or the server is not found.' };
    if (response.status === 404) return { ok: false, status: 404, error: 'Server not found.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    return { ok: true, widget: widgetFromJson(json) };
  }

  function guildOnboardingUrl(guildIdValue, origin) {
    return guildUrl(guildIdValue, origin) + '/onboarding';
  }

  function onboardingPromptFromJson(json) {
    const row = json && typeof json === 'object' ? json : {};
    const options = Array.isArray(row.options) ? row.options : [];
    const type = Number(row.type) === 1 ? 1 : 0;
    return {
      id: messageId(row.id),
      title: clean(row.title),
      type,
      typeName: type === 1 ? 'dropdown' : 'multiple choice',
      singleSelect: row.single_select === true,
      required: row.required === true,
      inOnboarding: row.in_onboarding !== false,
      options: options.map((item) => {
        const opt = item && typeof item === 'object' ? item : {};
        return {
          id: messageId(opt.id),
          title: clean(opt.title),
          description: clean(opt.description),
          channelIds: Array.isArray(opt.channel_ids) ? opt.channel_ids.map((id) => messageId(id)).filter(Boolean) : [],
          roleIds: Array.isArray(opt.role_ids) ? opt.role_ids.map((id) => messageId(id)).filter(Boolean) : [],
          emojiName: clean(opt.emoji_name),
          emojiId: messageId(opt.emoji_id),
          emojiAnimated: opt.emoji_animated === true,
        };
      }),
    };
  }

  function onboardingFromJson(json) {
    const row = json && typeof json === 'object' ? json : {};
    const mode = Number(row.mode) === 1 ? 1 : 0;
    const prompts = Array.isArray(row.prompts) ? row.prompts : [];
    return {
      guildId: messageId(row.guild_id),
      enabled: row.enabled === true,
      mode,
      modeName: ONBOARDING_MODE_NAMES[mode],
      defaultChannelIds: Array.isArray(row.default_channel_ids) ? row.default_channel_ids.map((id) => messageId(id)).filter(Boolean) : [],
      prompts: prompts.map(onboardingPromptFromJson),
      rawPrompts: prompts.map((item) => JSON.parse(JSON.stringify(item && typeof item === 'object' ? item : {}))),
    };
  }

  async function getGuildOnboarding(options) {
    const opts = options || {};
    let url;
    try {
      url = guildOnboardingUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read onboarding.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    return { ok: true, onboarding: onboardingFromJson(result.json) };
  }

  async function modifyGuildOnboarding(options) {
    const opts = options || {};
    let url;
    try {
      url = guildOnboardingUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const body = {};
    if (opts.enabled !== undefined) {
      if (opts.enabled !== true && opts.enabled !== false) return { ok: false, error: 'Enabled must be true or false.' };
      body.enabled = opts.enabled;
    }
    if (opts.mode !== undefined) {
      const mode = Number(opts.mode);
      if (mode !== 0 && mode !== 1) return { ok: false, error: 'Mode must be 0 or 1.' };
      body.mode = mode;
    }
    if (opts.defaultChannelIds !== undefined) {
      const parsed = parseIdList(opts.defaultChannelIds, 100);
      if (!parsed.ok) return { ok: false, error: parsed.error === 'max' ? 'Use up to 100 default channels.' : 'Default channel IDs must be 15 to 22 digits.' };
      body.default_channel_ids = parsed.ids;
    }
    if (opts.prompts !== undefined) {
      if (!Array.isArray(opts.prompts)) return { ok: false, error: 'Prompts must be a list.' };
      body.prompts = opts.prompts;
    }
    if (!Object.keys(body).length) return { ok: false, error: 'Add an onboarding change first.' };
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'PUT', url, body, headers, {
      403: 'No permission to edit onboarding.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    return { ok: true, onboarding: onboardingFromJson(result.json) };
  }

  function guildIntegrationsUrl(guildIdValue, origin) {
    return guildUrl(guildIdValue, origin) + '/integrations';
  }

  function guildIntegrationUrl(guildIdValue, integrationIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    const iid = snowflake(integrationIdValue);
    if (!iid) throw new Error('Integration ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/integrations/' + iid;
  }

  function integrationFromJson(json) {
    const row = json && typeof json === 'object' ? json : {};
    const account = row.account && typeof row.account === 'object' ? row.account : {};
    const application = row.application && typeof row.application === 'object' ? row.application : {};
    const user = row.user && typeof row.user === 'object' ? row.user : {};
    const expire = Number(row.expire_behavior);
    return {
      id: messageId(row.id),
      name: clean(row.name),
      type: clean(row.type),
      enabled: row.enabled === true,
      syncing: row.syncing === true,
      roleId: messageId(row.role_id),
      expireBehavior: expire === 1 ? 'kick' : expire === 0 ? 'remove role' : '',
      expireGracePeriod: Math.max(0, Math.round(Number(row.expire_grace_period) || 0)),
      accountId: clean(account.id),
      accountName: clean(account.name),
      applicationName: clean(application.name),
      applicationDescription: clean(application.description),
      userName: clean(user.username),
      subscriberCount: Math.max(0, Math.round(Number(row.subscriber_count) || 0)),
      revoked: row.revoked === true,
      scopes: Array.isArray(row.scopes) ? row.scopes.map((item) => clean(item)).filter(Boolean) : [],
    };
  }

  async function listGuildIntegrations(options) {
    const opts = options || {};
    let url;
    try {
      url = guildIntegrationsUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read integrations.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    const raw = Array.isArray(result.json) ? result.json : [];
    const integrations = raw.map(integrationFromJson).filter((item) => item.id);
    return { ok: true, integrations, count: integrations.length };
  }

  async function deleteGuildIntegration(options) {
    const opts = options || {};
    let url;
    try {
      url = guildIntegrationUrl(opts.guildId, opts.integrationId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'DELETE', url, undefined, headers, {
      403: 'No permission to delete that integration.',
      404: 'Integration not found.',
    });
    if (!result.ok) return result;
    return { ok: true, id: snowflake(opts.integrationId) };
  }

  function stageInstancesUrl(origin) {
    return baseFor(origin) + '/stage-instances';
  }

  function stageInstanceUrl(channelIdValue, origin) {
    const id = channelId(channelIdValue);
    if (!id) throw new Error('Channel ID is not valid.');
    return baseFor(origin) + '/stage-instances/' + id;
  }

  function stageInstanceFromJson(json) {
    const row = json && typeof json === 'object' ? json : {};
    const privacy = Number(row.privacy_level) === 1 ? 1 : 2;
    return {
      id: messageId(row.id),
      guildId: messageId(row.guild_id),
      channelId: messageId(row.channel_id),
      topic: clean(row.topic),
      privacyLevel: privacy,
      privacyName: STAGE_PRIVACY_NAMES[privacy],
      discoverableDisabled: row.discoverable_disabled === true,
      guildScheduledEventId: messageId(row.guild_scheduled_event_id),
    };
  }

  function stageTopic(value) {
    const topic = clean(value);
    if (!topic) return { ok: false, error: 'Add a stage topic.' };
    if (topic.length > 120) return { ok: false, error: 'Stage topic must be 1 to 120 characters.' };
    return { ok: true, topic };
  }

  function stagePrivacy(value) {
    if (value === '' || value == null) return { ok: true, level: 2 };
    const raw = clean(value).toLowerCase();
    if (raw === 'public' || raw === '1') return { ok: true, level: 1 };
    if (raw === 'guild' || raw === 'guild only' || raw === '2') return { ok: true, level: 2 };
    return { ok: false, error: 'Privacy must be guild or public.' };
  }

  async function getStageInstance(options) {
    const opts = options || {};
    let url;
    try {
      url = stageInstanceUrl(opts.channelId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read the stage.',
      404: 'No stage instance in that channel.',
    });
    if (!result.ok) return result;
    return { ok: true, stage: stageInstanceFromJson(result.json) };
  }

  async function createStageInstance(options) {
    const opts = options || {};
    let url;
    try {
      url = stageInstancesUrl(opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const cid = channelId(opts.channelId);
    if (!cid) return { ok: false, error: 'Channel ID is not valid.' };
    const topic = stageTopic(opts.topic);
    if (!topic.ok) return { ok: false, error: topic.error };
    const privacy = stagePrivacy(opts.privacy);
    if (!privacy.ok) return { ok: false, error: privacy.error };
    const body = { channel_id: cid, topic: topic.topic, privacy_level: privacy.level };
    if (opts.sendStartNotification === true) body.send_start_notification = true;
    const eventRaw = clean(opts.eventId);
    if (eventRaw) {
      const eid = snowflake(eventRaw);
      if (!eid) return { ok: false, error: 'Event ID is not valid.' };
      body.guild_scheduled_event_id = eid;
    }
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'POST', url, body, headers, {
      403: 'No permission to start a stage here.',
      404: 'Stage channel not found.',
    });
    if (!result.ok) return result;
    return { ok: true, stage: stageInstanceFromJson(result.json) };
  }

  async function modifyStageInstance(options) {
    const opts = options || {};
    let url;
    try {
      url = stageInstanceUrl(opts.channelId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const body = {};
    if (opts.topic !== undefined) {
      const topic = stageTopic(opts.topic);
      if (!topic.ok) return { ok: false, error: topic.error };
      body.topic = topic.topic;
    }
    if (opts.privacy !== undefined) {
      const privacy = stagePrivacy(opts.privacy);
      if (!privacy.ok) return { ok: false, error: privacy.error };
      body.privacy_level = privacy.level;
    }
    if (!Object.keys(body).length) return { ok: false, error: 'Add a stage change first.' };
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'PATCH', url, body, headers, {
      403: 'No permission to edit the stage.',
      404: 'No stage instance in that channel.',
    });
    if (!result.ok) return result;
    return { ok: true, stage: stageInstanceFromJson(result.json) };
  }

  async function deleteStageInstance(options) {
    const opts = options || {};
    let url;
    try {
      url = stageInstanceUrl(opts.channelId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'DELETE', url, undefined, headers, {
      403: 'No permission to end the stage.',
      404: 'No stage instance in that channel.',
    });
    if (!result.ok) return result;
    return { ok: true, channelId: channelId(opts.channelId) };
  }

  function guildVoiceRegionsUrl(guildIdValue, origin) {
    return guildUrl(guildIdValue, origin) + '/regions';
  }

  function voiceRegionFromJson(json) {
    const row = json && typeof json === 'object' ? json : {};
    return {
      id: clean(row.id),
      name: clean(row.name) || clean(row.id),
      optimal: row.optimal === true,
      deprecated: row.deprecated === true,
      custom: row.custom === true,
    };
  }

  async function listGuildVoiceRegions(options) {
    const opts = options || {};
    let url;
    try {
      url = guildVoiceRegionsUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read voice regions.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    const raw = Array.isArray(result.json) ? result.json : [];
    const regions = raw.map(voiceRegionFromJson).filter((item) => item.id);
    return { ok: true, regions, count: regions.length };
  }

  function voiceStatusUrl(channelIdValue, origin) {
    const id = channelId(channelIdValue);
    if (!id) throw new Error('Channel ID is not valid.');
    return baseFor(origin) + '/channels/' + id + '/voice-status';
  }

  async function setVoiceChannelStatus(options) {
    const opts = options || {};
    let url;
    try {
      url = voiceStatusUrl(opts.channelId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const status = clean(opts.status);
    if (status.length > VOICE_STATUS_MAX) return { ok: false, error: 'Voice status must be 500 characters or less.' };
    const body = { status: status || null };
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'PUT', url, body, headers, {
      403: 'No permission to set the voice status.',
      404: 'Voice channel not found.',
    });
    if (!result.ok) return result;
    return { ok: true, status };
  }

  async function getGuildRole(options) {
    const opts = options || {};
    let url;
    try {
      url = guildRoleUrl(opts.guildId, opts.roleId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read that role.',
      404: 'Role not found. Check the role ID.',
    });
    if (!result.ok) return result;
    const json = result.json && typeof result.json === 'object' ? result.json : {};
    const id = messageId(json.id) || snowflake(opts.roleId);
    const role = roleFromJson(Object.assign({}, json, { id }), opts.guildId);
    if (!role) return { ok: false, error: 'Discord did not return a role.' };
    return { ok: true, role };
  }

  async function modifyGuildRole(options) {
    const opts = options || {};
    let url;
    try {
      url = guildRoleUrl(opts.guildId, opts.roleId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const body = {};
    if (opts.name !== undefined) {
      const name = clean(opts.name);
      if (!name) return { ok: false, error: 'Add a role name.' };
      if (name.length > 100) return { ok: false, error: 'Role name must be 1 to 100 characters.' };
      body.name = name;
    }
    if (opts.color !== undefined) {
      const color = parseRoleColor(opts.color);
      if (!color.ok) return { ok: false, error: color.error };
      body.color = color.color === undefined ? 0 : color.color;
    }
    if (opts.colors !== undefined) {
      const parsed = parseRoleColors(opts.colors);
      if (!parsed.ok) return { ok: false, error: parsed.error };
      if (parsed.colors === null) {
        body.color = 0;
        body.colors = roleColorsBody({ primaryColor: 0, secondaryColor: null, tertiaryColor: null });
      } else {
        body.color = parsed.colors.primaryColor;
        body.colors = roleColorsBody(parsed.colors);
      }
    }
    if (opts.hoist !== undefined) {
      if (opts.hoist !== true && opts.hoist !== false) return { ok: false, error: 'Hoist must be true or false.' };
      body.hoist = opts.hoist;
    }
    if (opts.mentionable !== undefined) {
      if (opts.mentionable !== true && opts.mentionable !== false) return { ok: false, error: 'Mentionable must be true or false.' };
      body.mentionable = opts.mentionable;
    }
    if (opts.permissions !== undefined) {
      const parsed = parsePermissionBits(opts.permissions);
      if (!parsed.ok) return { ok: false, error: parsed.error };
      body.permissions = parsed.bits;
    }
    const extrasError = applyRoleExtras(opts, body);
    if (extrasError) return { ok: false, error: extrasError };
    if (!Object.keys(body).length) return { ok: false, error: 'Add a role change first.' };
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'PATCH', url, body, headers, {
      403: 'No permission to edit that role.',
      404: 'Role not found. Check the role ID.',
    });
    if (!result.ok) return result;
    const json = result.json && typeof result.json === 'object' ? result.json : {};
    const id = messageId(json.id) || snowflake(opts.roleId);
    const merged = Object.assign({}, json, { id });
    if (!clean(merged.name) && clean(opts.name)) merged.name = clean(opts.name);
    return { ok: true, role: roleFromJson(merged, opts.guildId) };
  }

  function parsePermissionBits(value) {
    const text = clean(value);
    if (!text) return { ok: true, bits: '0' };
    if (typeof BigInt !== 'function') return { ok: false, error: 'Big numbers are not supported here.' };
    if (/^\d+$/.test(text)) {
      try {
        const raw = BigInt(text);
        if (raw < BigInt(0)) return { ok: false, error: 'Permissions must be a positive number.' };
        return { ok: true, bits: raw.toString() };
      } catch (_) {
        return { ok: false, error: 'Permissions must be a number or permission names.' };
      }
    }
    const parts = text.split(/[,\s]+/).map((item) => item.trim()).filter(Boolean);
    if (!parts.length) return { ok: true, bits: '0' };
    let bits = BigInt(0);
    for (const part of parts) {
      const key = part.toUpperCase().replace(/[\s-]+/g, '_');
      const flag = PERMISSION_FLAGS.find((item) => item.name === key);
      if (!flag) return { ok: false, error: 'Unknown permission: ' + part + '.' };
      bits = bits | (BigInt(1) << BigInt(flag.bit));
    }
    return { ok: true, bits: bits.toString() };
  }

  async function guildMemberDetails(options) {
    const opts = options || {};
    let url;
    try {
      url = guildMemberUrl(opts.guildId, opts.userId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read members.',
      404: 'Member not found. Check the user ID.',
    });
    if (!result.ok) return result;
    const json = result.json && typeof result.json === 'object' ? result.json : {};
    const user = json.user && typeof json.user === 'object' ? json.user : {};
    const id = messageId(user.id) || snowflake(opts.userId);
    const username = clean(user.username);
    const globalName = clean(user.global_name);
    const nick = clean(json.nick);
    return {
      ok: true,
      member: {
        id,
        name: nick || globalName || username || ('user ' + id),
        username,
        nick,
        bot: user.bot === true,
        mute: json.mute === true,
        deaf: json.deaf === true,
        roles: Array.isArray(json.roles) ? json.roles.map((item) => messageId(item)).filter(Boolean) : [],
        timeoutUntil: clean(json.communication_disabled_until),
        joinedAt: clean(json.joined_at),
      },
    };
  }

  async function modifyGuildMember(options) {
    const opts = options || {};
    let url;
    try {
      url = guildMemberUrl(opts.guildId, opts.userId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const body = {};
    if (opts.nick !== undefined) {
      const nick = clean(opts.nick);
      if (nick.length > 32) return { ok: false, error: 'Nick must be 32 characters or less.' };
      body.nick = nick || null;
    }
    if (opts.mute !== undefined) {
      if (opts.mute !== true && opts.mute !== false) return { ok: false, error: 'Mute must be true or false.' };
      body.mute = opts.mute;
    }
    if (opts.deaf !== undefined) {
      if (opts.deaf !== true && opts.deaf !== false) return { ok: false, error: 'Deaf must be true or false.' };
      body.deaf = opts.deaf;
    }
    if (opts.channelId !== undefined) {
      const raw = clean(opts.channelId);
      if (!raw || raw === 'none') {
        body.channel_id = null;
      } else {
        const cid = snowflake(raw);
        if (!cid) return { ok: false, error: 'Voice channel ID is not valid.' };
        body.channel_id = cid;
      }
    }
    if (!Object.keys(body).length) return { ok: false, error: 'Add a member change first.' };
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'PATCH', url, body, headers, {
      403: 'No permission to edit that member.',
      404: 'Member not found. Check the user ID.',
    });
    if (!result.ok) return result;
    const json = result.json && typeof result.json === 'object' ? result.json : {};
    const user = json.user && typeof json.user === 'object' ? json.user : {};
    const id = messageId(user.id) || snowflake(opts.userId);
    return {
      ok: true,
      member: {
        id,
        nick: clean(json.nick),
        mute: json.mute === true,
        deaf: json.deaf === true,
        roles: Array.isArray(json.roles) ? json.roles.map((item) => messageId(item)).filter(Boolean) : [],
      },
    };
  }

  // Round 146: add a user to a server with an OAuth2 access token that has
  // the guilds.join scope. The access token is a secret: it is sent once and
  // never saved, logged or shown in the panel.
  async function addGuildMember(options) {
    const opts = options || {};
    let url;
    try {
      url = guildMemberUrl(opts.guildId, opts.userId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const access = clean(opts.accessToken);
    if (!access) return { ok: false, error: 'Add the user access token first.' };
    const body = { access_token: access };
    const nick = clean(opts.nick);
    if (nick) {
      if (nick.length > 32) return { ok: false, error: 'Nick must be 32 characters or less.' };
      body.nick = nick;
    }
    if (opts.roles !== undefined && opts.roles !== null && opts.roles !== '') {
      const parsed = parseIdList(opts.roles, GUILD_MEMBER_ROLES_MAX);
      if (!parsed.ok) {
        return {
          ok: false,
          error: parsed.error === 'max' ? 'Use up to 100 role IDs.' : 'Role IDs must be 15 to 22 digits.',
        };
      }
      if (parsed.ids.length) body.roles = parsed.ids;
    }
    if (opts.mute === true) body.mute = true;
    if (opts.deaf === true) body.deaf = true;
    const result = await jsonRequest(opts, 'PUT', url, body, null, {
      403: 'No permission to add that member.',
      404: 'Server or user not found.',
    });
    if (!result.ok) return result;
    return {
      ok: true,
      guildId: snowflake(opts.guildId),
      userId: snowflake(opts.userId),
      roles: Array.isArray(body.roles) ? body.roles.length : 0,
      nick,
    };
  }

  function channelPermissionUrl(channelIdValue, overwriteIdValue, origin) {
    const cid = channelId(channelIdValue);
    if (!cid) throw new Error('Channel ID is not valid.');
    const oid = snowflake(overwriteIdValue);
    if (!oid) throw new Error('Target ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/permissions/' + oid;
  }

  function overwriteFromJson(json) {
    const row = json && typeof json === 'object' ? json : {};
    const type = Number(row.type) === 1 ? 1 : 0;
    const allow = clean(row.allow) || '0';
    const deny = clean(row.deny) || '0';
    return {
      id: messageId(row.id),
      type,
      typeName: OVERWRITE_TYPE_NAMES[type],
      allow,
      deny,
      allowNames: permissionNames(allow),
      denyNames: permissionNames(deny),
    };
  }

  async function listChannelOverwrites(options) {
    const opts = options || {};
    let url;
    try {
      url = channelUrl(opts.channelId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read that channel.',
      404: 'Channel not found. Check the channel ID.',
    });
    if (!result.ok) return result;
    const json = result.json && typeof result.json === 'object' ? result.json : {};
    const raw = Array.isArray(json.permission_overwrites) ? json.permission_overwrites : [];
    const overwrites = raw.map(overwriteFromJson).filter((item) => item.id);
    return { ok: true, overwrites, count: overwrites.length };
  }

  async function setChannelOverwrite(options) {
    const opts = options || {};
    let url;
    try {
      url = channelPermissionUrl(opts.channelId, opts.overwriteId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const typeRaw = clean(opts.type).toLowerCase() || 'role';
    const type = OVERWRITE_TYPES[typeRaw];
    if (type === undefined) return { ok: false, error: 'Type must be role or member.' };
    const allow = parsePermissionBits(opts.allow);
    if (!allow.ok) return { ok: false, error: allow.error };
    const deny = parsePermissionBits(opts.deny);
    if (!deny.ok) return { ok: false, error: deny.error };
    const body = { allow: allow.bits, deny: deny.bits, type };
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'PUT', url, body, headers, {
      403: 'No permission to edit channel permissions.',
      404: 'Channel or target not found.',
    });
    if (!result.ok) return result;
    return {
      ok: true,
      overwrite: {
        id: snowflake(opts.overwriteId),
        type,
        typeName: OVERWRITE_TYPE_NAMES[type],
        allow: allow.bits,
        deny: deny.bits,
        allowNames: permissionNames(allow.bits),
        denyNames: permissionNames(deny.bits),
      },
    };
  }

  async function deleteChannelOverwrite(options) {
    const opts = options || {};
    let url;
    try {
      url = channelPermissionUrl(opts.channelId, opts.overwriteId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'DELETE', url, undefined, headers, {
      403: 'No permission to delete channel permissions.',
      404: 'Channel or target not found.',
    });
    if (!result.ok) return result;
    return { ok: true, id: snowflake(opts.overwriteId) };
  }

  async function modifyGuildChannelPositions(options) {
    const opts = options || {};
    let url;
    try {
      url = guildChannelsUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const cid = channelId(opts.channelId);
    if (!cid) return { ok: false, error: 'Channel ID is not valid.' };
    const entry = { id: cid };
    if (opts.position !== undefined && opts.position !== '' && opts.position != null) {
      const position = Number(opts.position);
      if (!Number.isInteger(position) || position < 0 || position > 1000) return { ok: false, error: 'Position must be 0 to 1000.' };
      entry.position = position;
    }
    if (opts.parentId !== undefined) {
      const raw = clean(opts.parentId);
      if (raw === 'none') entry.parent_id = null;
      else if (raw) {
        const pid = snowflake(raw);
        if (!pid) return { ok: false, error: 'Category ID is not valid.' };
        entry.parent_id = pid;
      }
    }
    if (opts.lockPermissions === true && entry.parent_id) entry.lock_permissions = true;
    if (Object.keys(entry).length === 1) return { ok: false, error: 'Add a position or category first.' };
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'PATCH', url, [entry], headers, {
      403: 'No permission to move that channel.',
      404: 'Channel not found.',
    });
    if (!result.ok) return result;
    return { ok: true, channelId: cid };
  }

  async function followAnnouncementChannel(options) {
    const opts = options || {};
    let url;
    try {
      url = channelUrl(opts.channelId, opts.origin) + '/followers';
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const target = channelId(opts.targetChannelId);
    if (!target) return { ok: false, error: 'Target channel ID is not valid.' };
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'POST', url, { webhook_channel_id: target }, headers, {
      403: 'No permission to follow that channel.',
      404: 'Channel not found.',
    });
    if (!result.ok) return result;
    const json = result.json && typeof result.json === 'object' ? result.json : {};
    return { ok: true, channelId: channelId(opts.channelId), webhookId: messageId(json.webhook_id) };
  }

  // Round 136: emoji manager, sticker manager, guild templates and user tools.
  const EMOJI_NAME_MIN = 2;
  const EMOJI_NAME_MAX = 32;
  const EMOJI_MAX_BYTES = 256 * 1024;
  const EMOJI_NAME_RE = /^[A-Za-z0-9_]{2,32}$/;
  const STICKER_NAME_MIN = 2;
  const STICKER_NAME_MAX = 30;
  const STICKER_DESCRIPTION_MAX = 100;
  const STICKER_TAGS_MAX = 200;
  const STICKER_MAX_BYTES = 512 * 1024;
  const STICKER_TYPE_NAMES = { 1: 'standard', 2: 'guild' };
  const STICKER_FORMAT_NAMES = { 1: 'png', 2: 'apng', 3: 'lottie', 4: 'gif' };
  const TEMPLATE_NAME_MIN = 1;
  const TEMPLATE_NAME_MAX = 100;
  const TEMPLATE_DESCRIPTION_MAX = 120;
  const TEMPLATE_CODE_RE = /^[A-Za-z0-9_-]{2,64}$/;
  const MEMBER_NICK_MAX = 32;
  const MEMBER_BIO_MAX = 190;
  const IMAGE_DATA_MAX_BYTES = 10 * 1024 * 1024;

  function guildEmojiUrl(guildIdValue, emojiIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    const base = baseFor(origin) + '/guilds/' + gid + '/emojis';
    if (emojiIdValue === undefined) return base;
    const eid = snowflake(emojiIdValue);
    if (!eid) throw new Error('Emoji ID is not valid.');
    return base + '/' + eid;
  }

  function emojiFromJson(json) {
    const row = json && typeof json === 'object' ? json : {};
    const id = messageId(row.id);
    const name = clean(row.name);
    const animated = row.animated === true;
    const roles = Array.isArray(row.roles) ? row.roles.map((item) => messageId(item)).filter(Boolean) : [];
    const user = row.user && typeof row.user === 'object' ? row.user : null;
    return {
      id,
      name,
      animated,
      managed: row.managed === true,
      available: row.available !== false,
      requireColons: row.require_colons !== false,
      roles,
      userId: user ? messageId(user.id) : '',
      userName: user ? clean(user.username) : '',
      markup: id && name ? '<' + (animated ? 'a' : '') + ':' + name + ':' + id + '>' : '',
    };
  }

  function emojiName(value) {
    const name = clean(value);
    if (!name) throw new Error('Add an emoji name.');
    if (!EMOJI_NAME_RE.test(name)) throw new Error('Emoji name must be 2 to 32 letters, numbers or underscores.');
    return name;
  }

  function emojiRoles(value) {
    if (value === undefined || value === null || value === '') return undefined;
    const raw = Array.isArray(value) ? value : String(value).split(/[\s,]+/);
    const roles = [];
    for (const item of raw) {
      const text = clean(item);
      if (!text) continue;
      const rid = snowflake(text);
      if (!rid) throw new Error('Role IDs must be 15 to 22 digits.');
      if (!roles.includes(rid)) roles.push(rid);
    }
    return roles;
  }

  function emojiImage(value) {
    const image = clean(value);
    if (!image) throw new Error('Pick an emoji image first.');
    if (!/^data:image\/(png|jpeg|jpg|gif|webp);base64,/.test(image)) throw new Error('Emoji image must be a PNG, JPG, GIF or WebP data URI.');
    const comma = image.indexOf(',');
    const bytes = Math.floor(((image.length - comma - 1) * 3) / 4);
    if (bytes > EMOJI_MAX_BYTES) throw new Error('Emoji image must be 256 KB or less.');
    return image;
  }

  async function listGuildEmojis(options) {
    const opts = options || {};
    let url;
    try {
      url = guildEmojiUrl(opts.guildId, undefined, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read server emojis.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    const raw = Array.isArray(result.json) ? result.json : [];
    const emojis = raw.map(emojiFromJson).filter((item) => item.id);
    return { ok: true, emojis, count: emojis.length };
  }

  async function getGuildEmoji(options) {
    const opts = options || {};
    let url;
    try {
      url = guildEmojiUrl(opts.guildId, opts.emojiId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read that emoji.',
      404: 'Emoji not found.',
    });
    if (!result.ok) return result;
    return { ok: true, emoji: emojiFromJson(result.json) };
  }

  async function createGuildEmoji(options) {
    const opts = options || {};
    let url;
    try {
      url = guildEmojiUrl(opts.guildId, undefined, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const body = {};
    try {
      body.name = emojiName(opts.name);
      body.image = emojiImage(opts.image);
      const roles = emojiRoles(opts.roles);
      if (roles && roles.length) body.roles = roles;
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'POST', url, body, headers, {
      403: 'No permission to create emojis.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    return { ok: true, emoji: emojiFromJson(result.json) };
  }

  async function modifyGuildEmoji(options) {
    const opts = options || {};
    let url;
    try {
      url = guildEmojiUrl(opts.guildId, opts.emojiId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const body = {};
    try {
      if (opts.name !== undefined) body.name = emojiName(opts.name);
      if (opts.roles !== undefined) {
        const roles = emojiRoles(opts.roles);
        body.roles = roles || [];
      }
    } catch (error) {
      return { ok: false, error: error.message };
    }
    if (!Object.keys(body).length) return { ok: false, error: 'Add a name or roles first.' };
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'PATCH', url, body, headers, {
      403: 'No permission to edit that emoji.',
      404: 'Emoji not found.',
    });
    if (!result.ok) return result;
    return { ok: true, emoji: emojiFromJson(result.json) };
  }

  async function deleteGuildEmoji(options) {
    const opts = options || {};
    let url;
    try {
      url = guildEmojiUrl(opts.guildId, opts.emojiId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'DELETE', url, undefined, headers, {
      403: 'No permission to delete that emoji.',
      404: 'Emoji not found.',
    });
    if (!result.ok) return result;
    return { ok: true, emojiId: messageId(opts.emojiId) };
  }

  function guildStickerUrl(guildIdValue, stickerIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    const base = baseFor(origin) + '/guilds/' + gid + '/stickers';
    if (stickerIdValue === undefined) return base;
    const sid = snowflake(stickerIdValue);
    if (!sid) throw new Error('Sticker ID is not valid.');
    return base + '/' + sid;
  }

  function stickerUrl(stickerIdValue, origin) {
    const sid = snowflake(stickerIdValue);
    if (!sid) throw new Error('Sticker ID is not valid.');
    return baseFor(origin) + '/stickers/' + sid;
  }

  function stickerPacksUrl(origin) {
    return baseFor(origin) + '/sticker-packs';
  }

  function stickerPackUrl(packIdValue, origin) {
    const pid = snowflake(packIdValue);
    if (!pid) throw new Error('Pack ID is not valid.');
    return baseFor(origin) + '/sticker-packs/' + pid;
  }

  function stickerFromJson(json) {
    const row = json && typeof json === 'object' ? json : {};
    const id = messageId(row.id);
    const type = Number(row.type);
    const format = Number(row.format_type);
    const user = row.user && typeof row.user === 'object' ? row.user : null;
    return {
      id,
      packId: messageId(row.pack_id),
      name: clean(row.name),
      description: clean(row.description),
      tags: clean(row.tags),
      type: STICKER_TYPE_NAMES[type] ? type : 0,
      typeName: STICKER_TYPE_NAMES[type] || 'unknown',
      formatType: STICKER_FORMAT_NAMES[format] ? format : 0,
      formatName: STICKER_FORMAT_NAMES[format] || 'unknown',
      available: row.available !== false,
      guildId: messageId(row.guild_id),
      userId: user ? messageId(user.id) : '',
      userName: user ? clean(user.username) : '',
    };
  }

  function stickerPackFromJson(json) {
    const row = json && typeof json === 'object' ? json : {};
    const stickers = Array.isArray(row.stickers) ? row.stickers.map(stickerFromJson).filter((item) => item.id) : [];
    return {
      id: messageId(row.id),
      name: clean(row.name),
      description: clean(row.description),
      skuId: messageId(row.sku_id),
      coverStickerId: messageId(row.cover_sticker_id),
      bannerAssetId: messageId(row.banner_asset_id),
      stickers,
      count: stickers.length,
    };
  }

  function stickerName(value) {
    const name = clean(value);
    if (name.length < STICKER_NAME_MIN || name.length > STICKER_NAME_MAX) throw new Error('Sticker name must be 2 to 30 characters.');
    return name;
  }

  function stickerDescription(value) {
    const text = clean(value);
    if (!text) return '';
    if (text.length < 2 || text.length > STICKER_DESCRIPTION_MAX) throw new Error('Sticker description must be empty or 2 to 100 characters.');
    return text;
  }

  function stickerTags(value) {
    const tags = clean(value);
    if (!tags) throw new Error('Add sticker tags first.');
    if (tags.length > STICKER_TAGS_MAX) throw new Error('Sticker tags must be 200 characters or less.');
    return tags;
  }

  function stickerFileCheck(file, fileName, fileBytes) {
    if (!file) return 'Pick a sticker file first.';
    const name = clean(fileName || (file && file.name) || 'sticker.png');
    const lower = name.toLowerCase();
    const type = String((file && file.type) || '').toLowerCase();
    const okType = type === 'image/png' || type === 'image/apng' || type === 'image/gif' || type === 'application/json' || /\.(png|apng|gif|json)$/.test(lower);
    if (!okType) return 'Sticker file must be PNG, APNG, GIF or Lottie JSON.';
    const bytes = Number(fileBytes || (file && file.size) || 0);
    if (bytes > STICKER_MAX_BYTES) return 'Sticker file must be 512 KB or less.';
    return '';
  }

  async function formRequest(opts, method, url, form, headersExtra, errorMap) {
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const headers = Object.assign({ Authorization: secret }, headersExtra || {});
    const requestOptions = { method, headers, cache: 'no-store', body: form };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let json = null;
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      json = await readJson(response);
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    const map = errorMap || {};
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: map[403] || 'No permission.' };
    if (response.status === 404) return { ok: false, status: 404, error: map[404] || 'Not found.' };
    if (response.status === 429) {
      const wait = retryAfter(json, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      const friendly = friendlyError(json);
      if (friendly) return { ok: false, status: response.status, error: friendly };
      const detail = errorDetail(json);
      return {
        ok: false,
        status: response.status,
        error: 'Discord answered ' + response.status + (detail ? ': ' + sentence(detail) : '.'),
      };
    }
    return { ok: true, status: response.status, json };
  }

  async function listGuildStickers(options) {
    const opts = options || {};
    let url;
    try {
      url = guildStickerUrl(opts.guildId, undefined, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read server stickers.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    const raw = Array.isArray(result.json) ? result.json : [];
    const stickers = raw.map(stickerFromJson).filter((item) => item.id);
    return { ok: true, stickers, count: stickers.length };
  }

  async function getGuildSticker(options) {
    const opts = options || {};
    let url;
    try {
      url = guildStickerUrl(opts.guildId, opts.stickerId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read that sticker.',
      404: 'Sticker not found.',
    });
    if (!result.ok) return result;
    return { ok: true, sticker: stickerFromJson(result.json) };
  }

  async function createGuildSticker(options) {
    const opts = options || {};
    let url;
    try {
      url = guildStickerUrl(opts.guildId, undefined, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    if (typeof FormData !== 'function') return { ok: false, error: 'File upload is not available.' };
    let name;
    let description;
    let tags;
    try {
      name = stickerName(opts.name);
      description = stickerDescription(opts.description);
      tags = stickerTags(opts.tags);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const fileError = stickerFileCheck(opts.file, opts.fileName, opts.fileBytes);
    if (fileError) return { ok: false, error: fileError };
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const fileName = clean(opts.fileName || (opts.file && opts.file.name) || 'sticker.png');
    const form = new FormData();
    form.append('name', name);
    if (description) form.append('description', description);
    form.append('tags', tags);
    form.append('file', opts.file, fileName);
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await formRequest(opts, 'POST', url, form, headers, {
      403: 'No permission to create stickers.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    return { ok: true, sticker: stickerFromJson(result.json) };
  }

  async function modifyGuildSticker(options) {
    const opts = options || {};
    let url;
    try {
      url = guildStickerUrl(opts.guildId, opts.stickerId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const body = {};
    try {
      if (opts.name !== undefined) body.name = stickerName(opts.name);
      if (opts.description !== undefined) body.description = stickerDescription(opts.description) || null;
      if (opts.tags !== undefined) body.tags = stickerTags(opts.tags);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    if (!Object.keys(body).length) return { ok: false, error: 'Add a name, description or tags first.' };
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'PATCH', url, body, headers, {
      403: 'No permission to edit that sticker.',
      404: 'Sticker not found.',
    });
    if (!result.ok) return result;
    return { ok: true, sticker: stickerFromJson(result.json) };
  }

  async function deleteGuildSticker(options) {
    const opts = options || {};
    let url;
    try {
      url = guildStickerUrl(opts.guildId, opts.stickerId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'DELETE', url, undefined, headers, {
      403: 'No permission to delete that sticker.',
      404: 'Sticker not found.',
    });
    if (!result.ok) return result;
    return { ok: true, stickerId: messageId(opts.stickerId) };
  }

  async function getSticker(options) {
    const opts = options || {};
    let url;
    try {
      url = stickerUrl(opts.stickerId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read that sticker.',
      404: 'Sticker not found.',
    });
    if (!result.ok) return result;
    return { ok: true, sticker: stickerFromJson(result.json) };
  }

  async function listStickerPacks(options) {
    const opts = options || {};
    let url;
    try {
      url = stickerPacksUrl(opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read sticker packs.',
      404: 'Sticker packs not found.',
    });
    if (!result.ok) return result;
    const raw = result.json && Array.isArray(result.json.sticker_packs) ? result.json.sticker_packs : [];
    const packs = raw.map(stickerPackFromJson).filter((item) => item.id);
    return { ok: true, packs, count: packs.length };
  }

  async function getStickerPack(options) {
    const opts = options || {};
    let url;
    try {
      url = stickerPackUrl(opts.packId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read that sticker pack.',
      404: 'Sticker pack not found.',
    });
    if (!result.ok) return result;
    return { ok: true, pack: stickerPackFromJson(result.json) };
  }

  function templateCode(value) {
    const code = clean(value);
    if (!code) throw new Error('Add a template code.');
    if (!TEMPLATE_CODE_RE.test(code)) throw new Error('Template code is not valid.');
    return code;
  }

  function guildTemplatesUrl(guildIdValue, origin) {
    return guildUrl(guildIdValue, origin) + '/templates';
  }

  function guildTemplateUrl(guildIdValue, codeValue, origin) {
    const code = templateCode(codeValue);
    return guildUrl(guildIdValue, origin) + '/templates/' + code;
  }

  function templateByCodeUrl(codeValue, origin) {
    const code = templateCode(codeValue);
    return baseFor(origin) + '/guilds/templates/' + code;
  }

  function templateFromJson(json) {
    const row = json && typeof json === 'object' ? json : {};
    const creator = row.creator && typeof row.creator === 'object' ? row.creator : null;
    const source = row.serialized_source_guild && typeof row.serialized_source_guild === 'object' ? row.serialized_source_guild : {};
    const code = clean(row.code);
    return {
      code,
      name: clean(row.name),
      description: clean(row.description),
      usageCount: Math.max(0, Math.round(Number(row.usage_count) || 0)),
      creatorId: messageId(row.creator_id),
      creatorName: creator ? clean(creator.username) : '',
      createdAt: clean(row.created_at),
      updatedAt: clean(row.updated_at),
      sourceGuildId: messageId(row.source_guild_id),
      sourceGuildName: clean(source.name),
      dirty: row.is_dirty === true,
      link: code ? 'https://discord.new/' + code : '',
    };
  }

  function templateName(value) {
    const name = clean(value);
    if (name.length < TEMPLATE_NAME_MIN || name.length > TEMPLATE_NAME_MAX) throw new Error('Template name must be 1 to 100 characters.');
    return name;
  }

  function templateDescription(value) {
    const text = clean(value);
    if (text.length > TEMPLATE_DESCRIPTION_MAX) throw new Error('Template description must be 120 characters or less.');
    return text;
  }

  async function listGuildTemplates(options) {
    const opts = options || {};
    let url;
    try {
      url = guildTemplatesUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read server templates.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    const raw = Array.isArray(result.json) ? result.json : [];
    const templates = raw.map(templateFromJson).filter((item) => item.code);
    return { ok: true, templates, count: templates.length };
  }

  async function getGuildTemplate(options) {
    const opts = options || {};
    let url;
    try {
      url = templateByCodeUrl(opts.code, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read that template.',
      404: 'Template not found.',
    });
    if (!result.ok) return result;
    return { ok: true, template: templateFromJson(result.json) };
  }

  async function createGuildTemplate(options) {
    const opts = options || {};
    let url;
    try {
      url = guildTemplatesUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const body = {};
    try {
      body.name = templateName(opts.name);
      if (opts.description !== undefined) body.description = templateDescription(opts.description) || null;
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'POST', url, body, null, {
      403: 'No permission to create templates.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    return { ok: true, template: templateFromJson(result.json) };
  }

  async function syncGuildTemplate(options) {
    const opts = options || {};
    let url;
    try {
      url = guildTemplateUrl(opts.guildId, opts.code, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'PUT', url, undefined, null, {
      403: 'No permission to sync that template.',
      404: 'Template not found.',
    });
    if (!result.ok) return result;
    return { ok: true, template: templateFromJson(result.json) };
  }

  async function modifyGuildTemplate(options) {
    const opts = options || {};
    let url;
    try {
      url = guildTemplateUrl(opts.guildId, opts.code, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const body = {};
    try {
      if (opts.name !== undefined) body.name = templateName(opts.name);
      if (opts.description !== undefined) body.description = templateDescription(opts.description) || null;
    } catch (error) {
      return { ok: false, error: error.message };
    }
    if (!Object.keys(body).length) return { ok: false, error: 'Add a name or description first.' };
    const result = await jsonRequest(opts, 'PATCH', url, body, null, {
      403: 'No permission to edit that template.',
      404: 'Template not found.',
    });
    if (!result.ok) return result;
    return { ok: true, template: templateFromJson(result.json) };
  }

  async function deleteGuildTemplate(options) {
    const opts = options || {};
    let url;
    try {
      url = guildTemplateUrl(opts.guildId, opts.code, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'DELETE', url, undefined, null, {
      403: 'No permission to delete that template.',
      404: 'Template not found.',
    });
    if (!result.ok) return result;
    return { ok: true, code: templateCode(opts.code) };
  }

  function currentUserGuildsUrl(origin) {
    return baseFor(origin) + '/users/@me/guilds?with_counts=true';
  }

  function leaveGuildUrl(guildIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    return baseFor(origin) + '/users/@me/guilds/' + gid;
  }

  function createDmUrl(origin) {
    return baseFor(origin) + '/users/@me/channels';
  }

  function typingUrl(channelIdValue, origin) {
    return channelUrl(channelIdValue, origin) + '/typing';
  }

  function userByIdUrl(userIdValue, origin) {
    const uid = snowflake(userIdValue);
    if (!uid) throw new Error('User ID is not valid.');
    return baseFor(origin) + '/users/' + uid;
  }

  function currentUserGuildMemberUrl(guildIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    return baseFor(origin) + '/users/@me/guilds/' + gid + '/member';
  }

  function currentMemberUrl(guildIdValue, origin) {
    return guildUrl(guildIdValue, origin) + '/members/@me';
  }

  function myGuildFromJson(json) {
    const row = json && typeof json === 'object' ? json : {};
    return {
      id: messageId(row.id),
      name: clean(row.name),
      icon: clean(row.icon),
      owner: row.owner === true,
      permissions: clean(row.permissions),
      features: Array.isArray(row.features) ? row.features.map((item) => clean(item)).filter(Boolean) : [],
      memberCount: Math.max(0, Math.round(Number(row.approximate_member_count) || 0)),
      presenceCount: Math.max(0, Math.round(Number(row.approximate_presence_count) || 0)),
    };
  }

  function userFromJson(json) {
    const row = json && typeof json === 'object' ? json : {};
    const id = messageId(row.id);
    let createdAt = '';
    if (id) {
      try {
        createdAt = new Date(Number((BigInt(id) >> 22n) + 1420070400000n)).toISOString();
      } catch (_) {
        createdAt = '';
      }
    }
    const accent = row.accent_color === null || row.accent_color === undefined ? null : Number(row.accent_color);
    const pg = row.primary_guild && typeof row.primary_guild === 'object' ? row.primary_guild : null;
    const tag = pg ? clean(pg.tag) : '';
    return {
      id,
      username: clean(row.username),
      globalName: clean(row.global_name),
      discriminator: clean(row.discriminator),
      bot: row.bot === true,
      avatar: clean(row.avatar),
      banner: clean(row.banner),
      accentColor: Number.isInteger(accent) ? accent : null,
      flags: Math.max(0, Math.round(Number(row.public_flags) || 0)),
      primaryGuild: pg && tag ? {
        id: messageId(pg.identity_guild_id),
        tag,
        badge: clean(pg.badge),
        enabled: pg.identity_enabled === true,
      } : null,
      createdAt,
    };
  }

  function myMemberFromJson(json) {
    const row = json && typeof json === 'object' ? json : {};
    const user = row.user && typeof row.user === 'object' ? row.user : {};
    return {
      userId: messageId(user.id) || messageId(row.user_id),
      username: clean(user.username),
      nick: clean(row.nick),
      roles: Array.isArray(row.roles) ? row.roles.map((item) => messageId(item)).filter(Boolean) : [],
      joinedAt: clean(row.joined_at),
      avatar: clean(row.avatar),
      banner: clean(row.banner),
      bio: clean(row.bio),
    };
  }

  function imageDataCheck(value, label) {
    const image = clean(value);
    if (!image) return '';
    if (!/^data:image\/(png|jpeg|jpg|gif|webp);base64,/.test(image)) return label + ' must be a PNG, JPG, GIF or WebP data URI.';
    const comma = image.indexOf(',');
    const bytes = Math.floor(((image.length - comma - 1) * 3) / 4);
    if (bytes > IMAGE_DATA_MAX_BYTES) return label + ' must be 10 MB or less.';
    return '';
  }

  async function listMyGuilds(options) {
    const opts = options || {};
    let url;
    try {
      url = currentUserGuildsUrl(opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read your servers.',
      404: 'User not found.',
    });
    if (!result.ok) return result;
    const raw = Array.isArray(result.json) ? result.json : [];
    const guilds = raw.map(myGuildFromJson).filter((item) => item.id);
    return { ok: true, guilds, count: guilds.length };
  }

  async function leaveGuild(options) {
    const opts = options || {};
    let url;
    try {
      url = leaveGuildUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'DELETE', url, undefined, null, {
      403: 'No permission to leave that server.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    return { ok: true, guildId: snowflake(opts.guildId) };
  }

  // Round 146: delete a server. Only the server owner can do this, and it
  // cannot be undone, so the panel asks for a second press first.
  async function deleteGuild(options) {
    const opts = options || {};
    let url;
    try {
      url = guildUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'DELETE', url, undefined, null, {
      403: 'Only the server owner can delete a server.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    return { ok: true, guildId: snowflake(opts.guildId) };
  }

  async function createDm(options) {
    const opts = options || {};
    let url;
    try {
      url = createDmUrl(opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const uid = snowflake(opts.recipientId);
    if (!uid) return { ok: false, error: 'User ID is not valid.' };
    const result = await jsonRequest(opts, 'POST', url, { recipient_id: uid }, null, {
      403: 'No permission to open a DM with that user.',
      404: 'User not found.',
    });
    if (!result.ok) return result;
    const json = result.json && typeof result.json === 'object' ? result.json : {};
    const recipients = Array.isArray(json.recipients)
      ? json.recipients.map((item) => ({ id: messageId(item && item.id), username: clean(item && item.username), globalName: clean(item && item.global_name) })).filter((item) => item.id)
      : [];
    return { ok: true, channelId: messageId(json.id), recipients };
  }

  async function sendTyping(options) {
    const opts = options || {};
    let url;
    try {
      url = typingUrl(opts.channelId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'POST', url, undefined, null, {
      403: 'No permission to type in that channel.',
      404: 'Channel not found.',
    });
    if (!result.ok) return result;
    return { ok: true, channelId: channelId(opts.channelId) };
  }

  async function getUser(options) {
    const opts = options || {};
    let url;
    try {
      url = userByIdUrl(opts.userId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read that user.',
      404: 'User not found.',
    });
    if (!result.ok) return result;
    return { ok: true, user: userFromJson(result.json) };
  }

  async function getMyMember(options) {
    const opts = options || {};
    let url;
    try {
      url = currentUserGuildMemberUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read your member profile.',
      404: 'Member not found.',
    });
    if (!result.ok) return result;
    return { ok: true, member: myMemberFromJson(result.json) };
  }

  async function modifyMyMember(options) {
    const opts = options || {};
    let url;
    try {
      url = currentMemberUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const body = {};
    if (opts.nick !== undefined) {
      const nick = clean(opts.nick);
      if (nick.length > MEMBER_NICK_MAX) return { ok: false, error: 'Nick must be 32 characters or less.' };
      body.nick = nick || null;
    }
    if (opts.bio !== undefined) {
      const bio = clean(opts.bio);
      if (bio.length > MEMBER_BIO_MAX) return { ok: false, error: 'Bio must be 190 characters or less.' };
      body.bio = bio || null;
    }
    if (opts.avatar !== undefined) {
      const avatar = clean(opts.avatar);
      const avatarError = imageDataCheck(avatar, 'Avatar');
      if (avatarError) return { ok: false, error: avatarError };
      body.avatar = avatar || null;
    }
    if (opts.banner !== undefined) {
      const banner = clean(opts.banner);
      const bannerError = imageDataCheck(banner, 'Banner');
      if (bannerError) return { ok: false, error: bannerError };
      body.banner = banner || null;
    }
    if (!Object.keys(body).length) return { ok: false, error: 'Add a nick, bio, avatar or banner first.' };
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'PATCH', url, body, headers, {
      403: 'No permission to edit your member profile.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    return { ok: true, member: myMemberFromJson(result.json) };
  }

  // Round 137: profile editor and channel settings. The profile tools read and
  // edit the account behind the token. The channel settings extend the channel
  // edit with voice, stage, thread and forum fields.
  const USERNAME_MIN = 2;
  const USERNAME_MAX = 32;
  const CHANNEL_BITRATE_MIN = 8000;
  const CHANNEL_BITRATE_MAX = 384000;
  const CHANNEL_USER_LIMIT_MAX = 10000;
  const CHANNEL_ARCHIVE_VALUES = [60, 1440, 4320, 10080];
  const CHANNEL_REASON_MAX = 512;
  const FORUM_TAG_MAX = 20;
  const FORUM_TAG_NAME_MAX = 20;

  function usernameValue(value) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  }

  function usernameCheck(value) {
    const raw = usernameValue(value);
    if (!raw) return 'Add a username first.';
    if (raw.length < USERNAME_MIN || raw.length > USERNAME_MAX) return 'Username must be 2 to 32 characters.';
    if (raw.includes('@') || raw.includes('#') || raw.includes(':') || raw.includes('```') || /discord/i.test(raw)) {
      return 'Username cannot contain @, #, :, ``` or discord.';
    }
    if (raw.toLowerCase() === 'everyone' || raw.toLowerCase() === 'here') return 'Username cannot be everyone or here.';
    return '';
  }

  function reactionEmoji(value) {
    if (value === null || value === undefined) return { ok: true, value: null };
    if (typeof value === 'object') {
      const emojiId = messageId(value.emojiId !== undefined ? value.emojiId : value.emoji_id);
      const emojiName = clean(value.emojiName !== undefined ? value.emojiName : value.emoji_name);
      if (emojiId && emojiName) return { ok: false, error: 'Default reaction must be an emoji or name:id.' };
      if (!emojiId && !emojiName) return { ok: true, value: null };
      return { ok: true, value: emojiId ? { emoji_id: emojiId, emoji_name: null } : { emoji_id: null, emoji_name: emojiName } };
    }
    const raw = clean(value);
    if (!raw) return { ok: true, value: null };
    if (raw.length > 100) return { ok: false, error: 'Default reaction must be 100 characters or less.' };
    const custom = /^([^:\s]+):(\d{15,22})$/.exec(raw);
    if (custom) return { ok: true, value: { emoji_id: custom[2], emoji_name: null } };
    if (/^\d{15,22}$/.test(raw)) return { ok: true, value: { emoji_id: raw, emoji_name: null } };
    if (/:\d+$/.test(raw)) return { ok: false, error: 'Default reaction must be an emoji or name:id.' };
    return { ok: true, value: { emoji_id: null, emoji_name: raw } };
  }

  function forumTags(value) {
    let list;
    if (typeof value === 'string') {
      list = value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    } else if (Array.isArray(value)) {
      list = value;
    } else {
      return { ok: false, error: 'Forum tags must be a list.' };
    }
    if (list.length > FORUM_TAG_MAX) return { ok: false, error: 'Forum tags are limited to 20.' };
    const tags = [];
    for (const item of list) {
      let name = '';
      let emoji = '';
      let id = '';
      let moderated = false;
      if (typeof item === 'string') {
        const parts = item.split('|');
        name = clean(parts[0]);
        emoji = clean(parts.slice(1).join('|'));
      } else if (item && typeof item === 'object') {
        name = clean(item.name);
        emoji = clean(item.emoji !== undefined ? item.emoji : (item.emojiName !== undefined ? item.emojiName : item.emoji_name));
        id = messageId(item.id);
        moderated = item.moderated === true;
      } else {
        return { ok: false, error: 'Forum tags must be a list.' };
      }
      if (!name) return { ok: false, error: 'Add a name for each forum tag.' };
      if (name.length > FORUM_TAG_NAME_MAX) return { ok: false, error: 'Tag name must be 1 to 20 characters.' };
      const tag = { name };
      if (id) tag.id = id;
      if (moderated) tag.moderated = true;
      if (emoji) {
        const parsed = reactionEmoji(emoji);
        if (!parsed.ok || !parsed.value) return { ok: false, error: 'Tag emoji must be an emoji or name:id.' };
        if (parsed.value.emoji_id) tag.emoji_id = parsed.value.emoji_id;
        else tag.emoji_name = parsed.value.emoji_name;
      }
      tags.push(tag);
    }
    return { ok: true, value: tags };
  }

  function channelTagFromJson(json) {
    const row = json && typeof json === 'object' ? json : {};
    return {
      id: messageId(row.id),
      name: clean(row.name).slice(0, FORUM_TAG_NAME_MAX),
      moderated: row.moderated === true,
      emojiId: clean(row.emoji_id),
      emojiName: clean(row.emoji_name),
    };
  }

  function channelReactionFromJson(json) {
    if (!json || typeof json !== 'object') return null;
    const emojiId = clean(json.emoji_id);
    const emojiName = clean(json.emoji_name);
    if (!emojiId && !emojiName) return null;
    return { emojiId, emojiName };
  }

  function channelExtrasFromJson(json) {
    const row = json && typeof json === 'object' ? json : {};
    const sortRaw = row.default_sort_order;
    const sort = sortRaw === null || sortRaw === undefined || sortRaw === '' ? null : Number(sortRaw);
    return {
      bitrate: Math.max(0, Math.round(Number(row.bitrate) || 0)),
      userLimit: Math.max(0, Math.round(Number(row.user_limit) || 0)),
      rtcRegion: clean(row.rtc_region),
      defaultAutoArchiveDuration: Math.max(0, Math.round(Number(row.default_auto_archive_duration) || 0)),
      defaultThreadRateLimitPerUser: Math.max(0, Math.round(Number(row.default_thread_rate_limit_per_user) || 0)),
      defaultSortOrder: sort === 0 || sort === 1 ? sort : null,
      defaultForumLayout: Math.max(0, Math.round(Number(row.default_forum_layout) || 0)),
      defaultReactionEmoji: channelReactionFromJson(row.default_reaction_emoji),
      availableTags: Array.isArray(row.available_tags) ? row.available_tags.map(channelTagFromJson).filter((tag) => tag.name) : [],
    };
  }

  function channelExtrasFallback(extras, json, body) {
    const row = json && typeof json === 'object' ? json : {};
    if (row.bitrate === undefined && body.bitrate !== undefined) extras.bitrate = body.bitrate;
    if (row.user_limit === undefined && body.user_limit !== undefined) extras.userLimit = body.user_limit;
    if (row.rtc_region === undefined && body.rtc_region !== undefined) extras.rtcRegion = clean(body.rtc_region);
    if (row.default_auto_archive_duration === undefined && body.default_auto_archive_duration !== undefined) {
      extras.defaultAutoArchiveDuration = body.default_auto_archive_duration;
    }
    if (row.default_thread_rate_limit_per_user === undefined && body.default_thread_rate_limit_per_user !== undefined) {
      extras.defaultThreadRateLimitPerUser = body.default_thread_rate_limit_per_user;
    }
    if (row.default_sort_order === undefined && body.default_sort_order !== undefined) extras.defaultSortOrder = body.default_sort_order;
    if (row.default_forum_layout === undefined && body.default_forum_layout !== undefined) extras.defaultForumLayout = body.default_forum_layout;
    if (row.default_reaction_emoji === undefined && body.default_reaction_emoji !== undefined) {
      extras.defaultReactionEmoji = body.default_reaction_emoji
        ? { emojiId: clean(body.default_reaction_emoji.emoji_id), emojiName: clean(body.default_reaction_emoji.emoji_name) }
        : null;
    }
    if (row.available_tags === undefined && body.available_tags !== undefined) {
      extras.availableTags = body.available_tags.map((tag) => ({
        id: clean(tag.id),
        name: clean(tag.name),
        moderated: tag.moderated === true,
        emojiId: clean(tag.emoji_id),
        emojiName: clean(tag.emoji_name),
      }));
    }
    return extras;
  }

  // Round 144: channel info extras. The channel check card shows activity,
  // pins, position, voice, forum and group DM details from GET /channels/{id}.
  function channelFlagNames(flags) {
    const n = Number(flags) || 0;
    const names = [];
    if ((n & 2) === 2) names.push('pinned');
    if ((n & 16) === 16) names.push('requires tag');
    if ((n & 32768) === 32768) names.push('hides media download');
    if ((n & 131072) === 131072) names.push('obfuscated');
    if ((n & 2097152) === 2097152) names.push('spoiler channel');
    return names;
  }

  function channelInfoExtrasFromJson(json) {
    const row = json && typeof json === 'object' ? json : {};
    const positionRaw = Number(row.position);
    const videoRaw = Number(row.video_quality_mode);
    const sortRaw = row.default_sort_order;
    const sort = sortRaw === null || sortRaw === undefined || sortRaw === '' ? null : Number(sortRaw);
    const hasPosition = row.position !== null && row.position !== undefined && row.position !== '' && Number.isFinite(positionRaw);
    return {
      position: hasPosition ? Math.round(positionRaw) : null,
      lastMessageId: messageId(row.last_message_id),
      lastPinTimestamp: clean(row.last_pin_timestamp),
      totalMessageSent: Math.max(0, Math.round(Number(row.total_message_sent) || 0)),
      messageCount: Math.max(0, Math.round(Number(row.message_count) || 0)),
      memberCount: Math.max(0, Math.round(Number(row.member_count) || 0)),
      ownerId: messageId(row.owner_id),
      icon: clean(row.icon),
      videoQualityMode: Number.isFinite(videoRaw) && videoRaw > 0 ? Math.round(videoRaw) : 1,
      appliedTags: Array.isArray(row.applied_tags) ? row.applied_tags.map((id) => messageId(id)).filter(Boolean).slice(0, 5) : [],
      overwriteCount: Array.isArray(row.permission_overwrites) ? row.permission_overwrites.length : 0,
      recipientCount: Array.isArray(row.recipients) ? row.recipients.length : 0,
      managed: row.managed === true,
      applicationId: messageId(row.application_id),
      bitrate: Math.max(0, Math.round(Number(row.bitrate) || 0)),
      userLimit: Math.max(0, Math.round(Number(row.user_limit) || 0)),
      rtcRegion: clean(row.rtc_region),
      defaultAutoArchiveDuration: Math.max(0, Math.round(Number(row.default_auto_archive_duration) || 0)),
      defaultThreadRateLimitPerUser: Math.max(0, Math.round(Number(row.default_thread_rate_limit_per_user) || 0)),
      defaultSortOrder: sort === 0 || sort === 1 ? sort : null,
      defaultForumLayout: Math.max(0, Math.round(Number(row.default_forum_layout) || 0)),
      defaultReactionEmoji: channelReactionFromJson(row.default_reaction_emoji),
    };
  }

  function channelInfoExtrasText(info) {
    const row = info && typeof info === 'object' ? info : {};
    const parts = [];
    if (row.totalMessageSent > 0) parts.push(row.totalMessageSent + (row.totalMessageSent === 1 ? ' message sent' : ' messages sent'));
    if (row.lastPinTimestamp) parts.push('last pin ' + row.lastPinTimestamp.slice(0, 10));
    if (row.lastMessageId) {
      const when = snowflakeTime(row.lastMessageId);
      parts.push('last message ' + (when ? when.slice(0, 10) : row.lastMessageId));
    }
    if (row.position !== null && row.position !== undefined) parts.push('position ' + row.position);
    if (row.overwriteCount > 0) parts.push(row.overwriteCount + (row.overwriteCount === 1 ? ' overwrite' : ' overwrites'));
    if (Array.isArray(row.flagNames) && row.flagNames.length) parts.push('flags ' + row.flagNames.join(', '));
    else if (row.flags > 0) parts.push('flags ' + row.flags);
    return parts.join(' · ');
  }

  async function getCurrentUser(options) {
    const opts = options || {};
    const result = await jsonRequest(opts, 'GET', userUrl(opts.origin), undefined, null, {
      403: 'No permission to read your profile.',
      404: 'User not found.',
    });
    if (!result.ok) return result;
    return { ok: true, user: userFromJson(result.json) };
  }

  async function modifyCurrentUser(options) {
    const opts = options || {};
    const body = {};
    if (opts.username !== undefined) {
      const username = usernameValue(opts.username);
      const usernameError = usernameCheck(username);
      if (usernameError) return { ok: false, error: usernameError };
      body.username = username;
    }
    if (opts.avatar !== undefined) {
      const avatar = clean(opts.avatar);
      const avatarError = imageDataCheck(avatar, 'Avatar');
      if (avatarError) return { ok: false, error: avatarError };
      body.avatar = avatar || null;
    }
    if (opts.banner !== undefined) {
      const banner = clean(opts.banner);
      const bannerError = imageDataCheck(banner, 'Banner');
      if (bannerError) return { ok: false, error: bannerError };
      body.banner = banner || null;
    }
    if (!Object.keys(body).length) return { ok: false, error: 'Add a username, avatar or banner first.' };
    const result = await jsonRequest(opts, 'PATCH', userUrl(opts.origin), body, null, {
      403: 'No permission to edit your profile.',
      404: 'User not found.',
    });
    if (!result.ok) return result;
    return { ok: true, user: userFromJson(result.json) };
  }

  // Round 138: polls, soundboard send and edit, voice states, invite target
  // users, server invites and server webhooks. The token stays in the header.
  const POLL_ANSWER_ID_MIN = 1;
  const POLL_ANSWER_ID_MAX = 10;
  const POLL_VOTERS_LIMIT_MAX = 100;
  const INVITE_TARGET_MAX = 1000;
  const VOICE_STATE_JOB_NAMES = { 0: 'unspecified', 1: 'processing', 2: 'completed', 3: 'failed' };

  function pollAnswerFromJson(json) {
    const row = json && typeof json === 'object' ? json : {};
    const media = row.poll_media && typeof row.poll_media === 'object' ? row.poll_media : {};
    const emoji = media.emoji && typeof media.emoji === 'object' ? media.emoji : null;
    return {
      answerId: Math.max(0, Math.round(Number(row.answer_id) || 0)),
      text: clean(media.text).slice(0, 55),
      emojiId: clean(emoji && emoji.id),
      emojiName: clean(emoji && emoji.name),
    };
  }

  function pollFromJson(json) {
    const row = json && typeof json === 'object' ? json : {};
    const question = row.question && typeof row.question === 'object' ? row.question : {};
    const results = row.results && typeof row.results === 'object' ? row.results : null;
    const counts = results && Array.isArray(results.answer_counts) ? results.answer_counts : [];
    const answers = Array.isArray(row.answers) ? row.answers.map((item) => {
      const answer = pollAnswerFromJson(item);
      const count = counts.find((entry) => Number(entry && entry.id) === answer.answerId);
      answer.count = count ? Math.max(0, Math.round(Number(count.count) || 0)) : 0;
      answer.meVoted = Boolean(count && count.me_voted === true);
      return answer;
    }) : [];
    return {
      question: clean(question.text).slice(0, 300),
      answers,
      expiry: clean(row.expiry),
      allowMultiselect: row.allow_multiselect === true,
      layoutType: Math.max(1, Math.round(Number(row.layout_type) || 1)),
      finalized: Boolean(results && results.is_finalized === true),
      hasResults: Boolean(results),
    };
  }

  function pollAnswersUrl(channelIdValue, messageIdValue, answerIdValue, origin) {
    const cid = channelId(channelIdValue);
    if (!cid) throw new Error('Channel ID is not valid.');
    const mid = messageId(messageIdValue);
    if (!mid) throw new Error('Message ID is not valid.');
    const answer = Number(answerIdValue);
    if (!Number.isInteger(answer) || answer < POLL_ANSWER_ID_MIN || answer > POLL_ANSWER_ID_MAX) {
      throw new Error('Answer ID must be 1 to 10.');
    }
    return baseFor(origin) + '/channels/' + cid + '/polls/' + mid + '/answers/' + answer;
  }

  function pollExpireUrl(channelIdValue, messageIdValue, origin) {
    const cid = channelId(channelIdValue);
    if (!cid) throw new Error('Channel ID is not valid.');
    const mid = messageId(messageIdValue);
    if (!mid) throw new Error('Message ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/polls/' + mid + '/expire';
  }

  async function getPollVoters(options) {
    const opts = options || {};
    let url;
    try {
      url = pollAnswersUrl(opts.channelId, opts.messageId, opts.answerId, opts.origin);
      const limit = Math.max(1, Math.min(POLL_VOTERS_LIMIT_MAX, Math.round(Number(opts.limit) || 25)));
      const query = ['limit=' + limit];
      const afterRaw = clean(opts.after);
      if (afterRaw) {
        const after = messageId(afterRaw);
        if (!after) throw new Error('Message ID is not valid.');
        query.push('after=' + after);
      }
      url += '?' + query.join('&');
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read poll voters.',
      404: 'Poll or answer not found.',
    });
    if (!result.ok) return result;
    const raw = result.json && typeof result.json === 'object' ? result.json : {};
    const users = Array.isArray(raw.users) ? raw.users.map(userFromJson).filter((user) => user.id) : [];
    return { ok: true, users, count: users.length };
  }

  async function endPoll(options) {
    const opts = options || {};
    let url;
    try {
      url = pollExpireUrl(opts.channelId, opts.messageId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'POST', url, undefined, null, {
      403: 'No permission to end that poll.',
      404: 'Poll not found.',
    });
    if (!result.ok) return result;
    const json = result.json && typeof result.json === 'object' ? result.json : {};
    return { ok: true, messageId: messageId(json.id) || messageId(opts.messageId), poll: pollFromJson(json.poll) };
  }

  function sendSoundboardSoundUrl(channelIdValue, origin) {
    const cid = channelId(channelIdValue);
    if (!cid) throw new Error('Channel ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/send-soundboard-sound';
  }

  async function sendSoundboardSound(options) {
    const opts = options || {};
    let url;
    try {
      url = sendSoundboardSoundUrl(opts.channelId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const soundId = messageId(opts.soundId);
    if (!soundId) return { ok: false, error: 'Sound ID must be 15 to 22 digits.' };
    const body = { sound_id: soundId };
    if (opts.sourceGuildId !== undefined && clean(opts.sourceGuildId) !== '') {
      const source = messageId(opts.sourceGuildId);
      if (!source) return { ok: false, error: 'Source server ID must be 15 to 22 digits.' };
      body.source_guild_id = source;
    }
    const result = await jsonRequest(opts, 'POST', url, body, null, {
      403: 'No permission to send that sound.',
      404: 'Voice channel or sound not found.',
    });
    if (!result.ok) return result;
    return { ok: true, channelId: channelId(opts.channelId), soundId };
  }

  async function getGuildSoundboardSound(options) {
    const opts = options || {};
    let url;
    try {
      url = guildSoundboardSoundUrl(opts.guildId, opts.soundId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read that sound.',
      404: 'Sound not found. Check the sound ID.',
    });
    if (!result.ok) return result;
    const sound = soundboardSoundFromJson(result.json);
    if (!sound.id) return { ok: false, error: 'Discord did not return a sound ID.' };
    return { ok: true, sound };
  }

  async function modifyGuildSoundboardSound(options) {
    const opts = options || {};
    let url;
    try {
      url = guildSoundboardSoundUrl(opts.guildId, opts.soundId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const body = {};
    if (opts.name !== undefined) {
      const name = clean(opts.name);
      if (name.length < 2 || name.length > 32) return { ok: false, error: 'Sound name must be 2 to 32 characters.' };
      body.name = name;
    }
    if (opts.volume !== undefined && opts.volume !== '' && opts.volume !== null) {
      const volume = Number(opts.volume);
      if (!Number.isFinite(volume) || volume < 0 || volume > 1) return { ok: false, error: 'Volume must be 0 to 1.' };
      body.volume = volume;
    }
    if (opts.emoji !== undefined) {
      const raw = clean(opts.emoji);
      if (!raw) {
        body.emoji_id = null;
        body.emoji_name = null;
      } else if (/^\d{15,22}$/.test(raw)) {
        body.emoji_id = raw;
        body.emoji_name = null;
      } else {
        body.emoji_id = null;
        body.emoji_name = raw;
      }
    }
    if (!Object.keys(body).length) return { ok: false, error: 'Add a sound change first.' };
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'PATCH', url, body, headers, {
      403: 'No permission to edit that sound.',
      404: 'Sound not found. Check the sound ID.',
    });
    if (!result.ok) return result;
    const sound = soundboardSoundFromJson(result.json);
    if (!sound.id) return { ok: false, error: 'Discord did not return a sound ID.' };
    return { ok: true, sound };
  }

  function voiceRegionsUrl(origin) {
    return baseFor(origin) + '/voice/regions';
  }

  async function listVoiceRegions(options) {
    const opts = options || {};
    const result = await jsonRequest(opts, 'GET', voiceRegionsUrl(opts.origin), undefined, null, {
      403: 'No permission to read voice regions.',
      404: 'Voice regions not found.',
    });
    if (!result.ok) return result;
    const raw = Array.isArray(result.json) ? result.json : [];
    const regions = raw.map(voiceRegionFromJson).filter((region) => region.id);
    return { ok: true, regions, count: regions.length };
  }

  function guildVoiceStateUrl(guildIdValue, userIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    const uid = messageId(userIdValue);
    return baseFor(origin) + '/guilds/' + gid + '/voice-states/' + (uid || '@me');
  }

  function voiceStateFromJson(json) {
    const row = json && typeof json === 'object' ? json : {};
    const member = row.member && typeof row.member === 'object' ? row.member : {};
    const user = member.user && typeof member.user === 'object' ? member.user : {};
    return {
      guildId: messageId(row.guild_id),
      channelId: messageId(row.channel_id),
      userId: messageId(row.user_id) || messageId(user.id),
      userName: clean(user.global_name) || clean(user.username),
      sessionId: clean(row.session_id),
      deaf: row.deaf === true,
      mute: row.mute === true,
      selfDeaf: row.self_deaf === true,
      selfMute: row.self_mute === true,
      selfStream: row.self_stream === true,
      selfVideo: row.self_video === true,
      suppress: row.suppress === true,
      requestToSpeakTimestamp: clean(row.request_to_speak_timestamp),
    };
  }

  async function getVoiceState(options) {
    const opts = options || {};
    let url;
    try {
      url = guildVoiceStateUrl(opts.guildId, opts.userId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read that voice state.',
      404: 'Voice state not found.',
    });
    if (!result.ok) return result;
    return { ok: true, state: voiceStateFromJson(result.json) };
  }

  async function modifyVoiceState(options) {
    const opts = options || {};
    let url;
    try {
      url = guildVoiceStateUrl(opts.guildId, opts.userId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const body = {};
    if (opts.suppress !== undefined) {
      if (opts.suppress !== true && opts.suppress !== false) return { ok: false, error: 'Suppress must be true or false.' };
      body.suppress = opts.suppress;
    }
    if (opts.channelId !== undefined && clean(opts.channelId) !== '') {
      const cid = channelId(opts.channelId);
      if (!cid) return { ok: false, error: 'Channel ID must be 15 to 22 digits.' };
      body.channel_id = cid;
    }
    if (opts.requestToSpeak !== undefined) {
      if (opts.requestToSpeak === null || opts.requestToSpeak === '') {
        body.request_to_speak_timestamp = null;
      } else {
        const when = new Date(String(opts.requestToSpeak));
        if (Number.isNaN(when.getTime())) return { ok: false, error: 'Speak time must be a valid date.' };
        body.request_to_speak_timestamp = when.toISOString();
      }
    }
    if (!Object.keys(body).length) return { ok: false, error: 'Add a voice state change first.' };
    const result = await jsonRequest(opts, 'PATCH', url, body, null, {
      403: 'No permission to change that voice state.',
      404: 'Voice state not found.',
    });
    if (!result.ok) return result;
    return { ok: true, userId: messageId(opts.userId) || '@me' };
  }

  function guildInvitesUrl(guildIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/invites';
  }

  async function listGuildInvites(options) {
    const opts = options || {};
    let url;
    try {
      url = guildInvitesUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read server invites.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    const raw = Array.isArray(result.json) ? result.json : [];
    const invites = [];
    for (const item of raw) {
      const invite = inviteFromJson(item, '');
      if (!invite) continue;
      const inviter = item && item.inviter && typeof item.inviter === 'object' ? item.inviter : {};
      const channel = item && item.channel && typeof item.channel === 'object' ? item.channel : {};
      invite.inviterId = messageId(inviter.id);
      invite.inviterName = clean(inviter.global_name) || clean(inviter.username);
      invite.channelName = clean(channel.name);
      invites.push(invite);
    }
    return { ok: true, invites, count: invites.length };
  }

  function inviteTargetUsersUrl(codeValue, userIdValue, origin) {
    const code = inviteCode(codeValue);
    if (!code) throw new Error('Invite code is not valid.');
    const uid = messageId(userIdValue);
    if (!uid) throw new Error('User ID must be 15 to 22 digits.');
    return baseFor(origin) + '/invites/' + code + '/target-users/' + uid;
  }

  function inviteTargetBulkUrl(codeValue, action, origin) {
    const code = inviteCode(codeValue);
    if (!code) throw new Error('Invite code is not valid.');
    return baseFor(origin) + '/invites/' + code + '/target-users/' + (action === 'delete' ? 'bulk-delete' : 'bulk-add');
  }

  function inviteTargetJobUrl(codeValue, origin) {
    const code = inviteCode(codeValue);
    if (!code) throw new Error('Invite code is not valid.');
    return baseFor(origin) + '/invites/' + code + '/target-users/job-status';
  }

  function parseTargetUsersCsv(text) {
    const lines = String(text == null ? '' : text).split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const ids = [];
    for (const line of lines) {
      if (line.toLowerCase() === 'user_id') continue;
      const id = snowflake(line);
      if (id && !ids.includes(id)) ids.push(id);
    }
    return ids;
  }

  async function textRequest(opts, method, url, errorMap) {
    const secret = token(opts.token);
    if (!secret) return { ok: false, error: 'Add a token.' };
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) return { ok: false, error: 'fetch is not available.' };
    const timeoutMs = opts.timeoutMs === 0 ? 0 : Math.max(50, Number(opts.timeoutMs) || 15000);
    const controller = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;
    const requestOptions = { method, headers: { Authorization: secret }, cache: 'no-store' };
    if (controller) requestOptions.signal = controller.signal;
    let response;
    let text = '';
    try {
      if (controller) {
        timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (_) {} }, timeoutMs);
      }
      response = await fetchImpl(url, requestOptions);
      text = await response.text();
    } catch (error) {
      if (timedOut || (error && error.name === 'AbortError')) {
        return {
          ok: false,
          kind: 'network',
          network: true,
          retryable: true,
          error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
        };
      }
      return { ok: false, kind: 'network', network: true, retryable: true, error: 'Network error. Check the connection.' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (timedOut) {
      return {
        ok: false,
        kind: 'network',
        network: true,
        retryable: true,
        error: 'Network timeout after ' + Math.round(timeoutMs / 1000) + ' s. Check the connection.',
      };
    }
    const map = errorMap || {};
    if (response.status === 401) return { ok: false, status: 401, error: 'Token expired or invalid.' };
    if (response.status === 403) return { ok: false, status: 403, error: map[403] || 'No permission.' };
    if (response.status === 404) return { ok: false, status: 404, error: map[404] || 'Not found.' };
    if (response.status === 429) {
      const wait = retryAfter(null, response.headers);
      return {
        ok: false,
        status: 429,
        rateLimited: true,
        retryAfter: wait,
        error: 'Discord rate limit. Try again in ' + Math.ceil(wait) + ' s.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      return { ok: false, status: response.status, error: 'Discord answered ' + response.status + '.' };
    }
    return { ok: true, text };
  }

  async function getInviteTargetUsers(options) {
    const opts = options || {};
    let url;
    try {
      const code = inviteCode(opts.code);
      if (!code) throw new Error('Invite code is not valid.');
      url = baseFor(opts.origin) + '/invites/' + code + '/target-users';
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await textRequest(opts, 'GET', url, {
      403: 'No permission to read invite target users.',
      404: 'Invite not found.',
    });
    if (!result.ok) return result;
    const users = parseTargetUsersCsv(result.text);
    return { ok: true, users, count: users.length };
  }

  async function addInviteTargetUser(options) {
    const opts = options || {};
    let url;
    try {
      url = inviteTargetUsersUrl(opts.code, opts.userId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'PUT', url, undefined, null, {
      403: 'No permission to change invite target users.',
      404: 'Invite or user not found.',
    });
    if (!result.ok) return result;
    return { ok: true, code: inviteCode(opts.code), userId: messageId(opts.userId) };
  }

  async function removeInviteTargetUser(options) {
    const opts = options || {};
    let url;
    try {
      url = inviteTargetUsersUrl(opts.code, opts.userId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'DELETE', url, undefined, null, {
      403: 'No permission to change invite target users.',
      404: 'Invite or user not found.',
    });
    if (!result.ok) return result;
    return { ok: true, code: inviteCode(opts.code), userId: messageId(opts.userId) };
  }

  async function bulkInviteTargetUsers(options) {
    const opts = options || {};
    let url;
    try {
      url = inviteTargetBulkUrl(opts.code, opts.action === 'delete' ? 'delete' : 'add', opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const parsed = parseIdList(opts.userIds, INVITE_TARGET_MAX);
    if (!parsed.ok) {
      return {
        ok: false,
        error: parsed.error === 'max' ? 'Add up to 1000 user IDs.' : 'User IDs must be 15 to 22 digits, separated by commas.',
      };
    }
    if (!parsed.ids.length) return { ok: false, error: 'Add at least one user ID.' };
    const result = await jsonRequest(opts, 'POST', url, { user_ids: parsed.ids }, null, {
      403: 'No permission to change invite target users.',
      404: 'Invite not found.',
    });
    if (!result.ok) return result;
    return { ok: true, code: inviteCode(opts.code), count: parsed.ids.length, action: opts.action === 'delete' ? 'delete' : 'add' };
  }

  async function getInviteTargetJob(options) {
    const opts = options || {};
    let url;
    try {
      url = inviteTargetJobUrl(opts.code, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read the invite target job.',
      404: 'Invite not found.',
    });
    if (!result.ok) return result;
    const raw = result.json && typeof result.json === 'object' ? result.json : {};
    const status = Math.max(0, Math.round(Number(raw.status) || 0));
    return {
      ok: true,
      job: {
        status,
        statusName: VOICE_STATE_JOB_NAMES[status] || 'unknown',
        totalUsers: Math.max(0, Math.round(Number(raw.total_users) || 0)),
        processedUsers: Math.max(0, Math.round(Number(raw.processed_users) || 0)),
        createdAt: clean(raw.created_at),
        completedAt: clean(raw.completed_at),
        errorMessage: clean(raw.error_message),
      },
    };
  }

  function guildWebhooksUrl(guildIdValue, origin) {
    const gid = snowflake(guildIdValue);
    if (!gid) throw new Error('Guild ID is not valid.');
    return baseFor(origin) + '/guilds/' + gid + '/webhooks';
  }

  async function listGuildWebhooks(options) {
    const opts = options || {};
    let url;
    try {
      url = guildWebhooksUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read server webhooks.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    const raw = Array.isArray(result.json) ? result.json : [];
    const webhooks = raw.map((item) => webhookFromJson(item, opts.origin)).filter(Boolean);
    return { ok: true, webhooks, count: webhooks.length };
  }

  // Round 139: role extras (gradient colors, icon, emoji, positions), event
  // edit, auto mod edit, webhook edit and the DM channel list.
  const ROLE_ICON_MAX_BYTES = 256 * 1024;
  const ROLE_GRADIENT_HOLOGRAPHIC = [11127295, 16759788, 16761760];
  const EVENT_IMAGE_MAX_BYTES = 8 * 1024 * 1024;

  function roleFromJson(json, guildIdValue) {
    const item = json && typeof json === 'object' ? json : {};
    const id = messageId(item.id);
    if (!id) return null;
    const color = Math.max(0, Math.round(Number(item.color) || 0));
    const rawColors = item.colors && typeof item.colors === 'object' ? item.colors : {};
    const colors = {
      primaryColor: rawColors.primary_color == null ? null : Math.max(0, Math.round(Number(rawColors.primary_color) || 0)),
      secondaryColor: rawColors.secondary_color == null ? null : Math.max(0, Math.round(Number(rawColors.secondary_color) || 0)),
      tertiaryColor: rawColors.tertiary_color == null ? null : Math.max(0, Math.round(Number(rawColors.tertiary_color) || 0)),
    };
    return {
      id,
      name: clean(item.name) || id,
      color,
      colors,
      hoist: item.hoist === true,
      icon: clean(item.icon),
      unicodeEmoji: clean(item.unicode_emoji),
      mentionable: item.mentionable === true,
      permissions: clean(item.permissions) || '0',
      position: Math.round(Number(item.position) || 0),
      managed: item.managed === true,
      everyone: guildIdValue ? id === snowflake(guildIdValue) : false,
    };
  }

  function parseRoleColors(value) {
    if (value == null || String(value).trim() === '') return { ok: true, colors: null };
    if (typeof value === 'number') {
      const single = parseRoleColor(value);
      if (!single.ok) return single;
      return { ok: true, colors: { primaryColor: single.color, secondaryColor: null, tertiaryColor: null } };
    }
    const parts = String(value).split(',').map((part) => part.trim()).filter(Boolean);
    if (!parts.length) return { ok: true, colors: null };
    if (parts.length > 3) return { ok: false, error: 'Gradient must be 2 or 3 hex colors like #ff0000,#00ff00.' };
    const values = [];
    for (const part of parts) {
      const parsed = parseRoleColor(part);
      if (!parsed.ok) {
        if (parts.length === 1) return parsed;
        return { ok: false, error: 'Gradient must be 2 or 3 hex colors like #ff0000,#00ff00.' };
      }
      values.push(parsed.color);
    }
    if (values.length === 1) return { ok: true, colors: { primaryColor: values[0], secondaryColor: null, tertiaryColor: null } };
    if (values.length === 3) {
      if (values[0] !== ROLE_GRADIENT_HOLOGRAPHIC[0] || values[1] !== ROLE_GRADIENT_HOLOGRAPHIC[1] || values[2] !== ROLE_GRADIENT_HOLOGRAPHIC[2]) {
        return { ok: false, error: 'Holographic gradient must be #a9c9ff,#ffbbec,#ffc3a0.' };
      }
      return { ok: true, colors: { primaryColor: values[0], secondaryColor: values[1], tertiaryColor: values[2] } };
    }
    return { ok: true, colors: { primaryColor: values[0], secondaryColor: values[1], tertiaryColor: null } };
  }

  function roleIconCheck(value) {
    const image = clean(value);
    if (!image) return '';
    if (!/^data:image\/(png|jpeg|jpg|gif);base64,/.test(image)) return 'Role icon must be a PNG, JPG or GIF data URI.';
    const comma = image.indexOf(',');
    const bytes = Math.floor(((image.length - comma - 1) * 3) / 4);
    if (bytes > ROLE_ICON_MAX_BYTES) return 'Role icon must be 256 KB or less.';
    return '';
  }

  function applyRoleExtras(opts, body) {
    const iconText = opts.icon === undefined || opts.icon === null ? '' : clean(opts.icon);
    const emojiText = opts.unicodeEmoji === undefined || opts.unicodeEmoji === null ? '' : clean(opts.unicodeEmoji);
    const hasEmoji = Boolean(emojiText) && emojiText.toLowerCase() !== 'none';
    if (iconText && hasEmoji) return 'Pick a role icon or an emoji, not both.';
    if (opts.icon !== undefined) {
      if (!iconText) {
        body.icon = null;
      } else {
        const iconError = roleIconCheck(iconText);
        if (iconError) return iconError;
        body.icon = iconText;
      }
    }
    if (opts.unicodeEmoji !== undefined) {
      if (!hasEmoji) {
        body.unicode_emoji = null;
      } else {
        if (emojiText.length > 64) return 'Role emoji must be 64 characters or less.';
        body.unicode_emoji = emojiText;
        if (opts.icon === undefined) body.icon = null;
      }
    }
    return '';
  }

  function roleColorsBody(colors) {
    const body = { primary_color: colors.primaryColor, secondary_color: colors.secondaryColor == null ? null : colors.secondaryColor };
    if (colors.tertiaryColor != null) body.tertiary_color = colors.tertiaryColor;
    return body;
  }

  async function modifyGuildRolePositions(options) {
    const opts = options || {};
    let url;
    try {
      url = guildRolesUrl(opts.guildId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const raw = Array.isArray(opts.positions) ? opts.positions : [];
    if (!raw.length) return { ok: false, error: 'Add at least one role position.' };
    if (raw.length > 100) return { ok: false, error: 'Move 100 roles or less at once.' };
    const positions = [];
    for (const item of raw) {
      const id = snowflake(item && item.id);
      if (!id) return { ok: false, error: 'Role ID is not valid.' };
      const position = Number(item && item.position);
      if (!Number.isInteger(position) || position < 0) return { ok: false, error: 'Role position must be 0 or more.' };
      positions.push({ id, position });
    }
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'PATCH', url, positions, headers, {
      403: 'No permission to move roles.',
      404: 'Server not found.',
    });
    if (!result.ok) return result;
    const list = Array.isArray(result.json) ? result.json : [];
    const roles = list.map((item) => roleFromJson(item, opts.guildId)).filter(Boolean);
    return { ok: true, roles, count: roles.length };
  }

  async function getGuildScheduledEvent(options) {
    const opts = options || {};
    let url;
    try {
      url = guildScheduledEventUrl(opts.guildId, opts.eventId, opts.origin) + '?with_user_count=true';
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read that event.',
      404: 'Event not found. Check the event ID.',
    });
    if (!result.ok) return result;
    const event = scheduledEventFromJson(result.json);
    if (!event.id) return { ok: false, error: 'Discord did not return an event.' };
    return { ok: true, event };
  }

  async function modifyGuildScheduledEvent(options) {
    const opts = options || {};
    let url;
    try {
      url = guildScheduledEventUrl(opts.guildId, opts.eventId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const body = {};
    if (opts.name !== undefined) {
      const name = clean(opts.name);
      if (!name) return { ok: false, error: 'Add an event name.' };
      if (name.length > 100) return { ok: false, error: 'Event name must be 1 to 100 characters.' };
      body.name = name;
    }
    if (opts.description !== undefined) {
      const description = clean(opts.description);
      if (description.length > 1000) return { ok: false, error: 'Description must be 1000 characters or less.' };
      body.description = description || null;
    }
    if (opts.start !== undefined) {
      const start = eventTime(opts.start, 'Start time');
      if (!start.ok) return { ok: false, error: start.error };
      if (!start.iso) return { ok: false, error: 'Add a start time.' };
      body.scheduled_start_time = start.iso;
    }
    if (opts.end !== undefined) {
      const end = eventTime(opts.end, 'End time');
      if (!end.ok) return { ok: false, error: end.error };
      body.scheduled_end_time = end.iso || null;
    }
    if (body.scheduled_start_time && body.scheduled_end_time && Date.parse(body.scheduled_end_time) <= Date.parse(body.scheduled_start_time)) {
      return { ok: false, error: 'End time must be after the start time.' };
    }
    if (opts.entityType !== undefined) {
      const kind = clean(opts.entityType).toLowerCase();
      const entityType = EVENT_ENTITY_TYPES[kind];
      if (!entityType) return { ok: false, error: 'Event type must be voice, stage or external.' };
      body.entity_type = entityType;
      if (entityType === 3) body.channel_id = null;
    }
    if (opts.channelId !== undefined) {
      const channelRaw = clean(opts.channelId);
      if (!channelRaw) {
        body.channel_id = null;
      } else {
        const channel = snowflake(channelRaw);
        if (!channel) return { ok: false, error: 'Channel ID is not valid.' };
        body.channel_id = channel;
      }
    }
    if (opts.location !== undefined) {
      const location = clean(opts.location);
      if (location.length > 100) return { ok: false, error: 'Location must be 1 to 100 characters.' };
      body.entity_metadata = location ? { location } : null;
    }
    if (opts.image !== undefined) {
      const image = opts.image === null ? '' : clean(opts.image);
      if (!image) {
        body.image = null;
      } else {
        if (!/^data:image\/(png|jpeg|jpg|gif);base64,/.test(image)) return { ok: false, error: 'Cover image must be a PNG, JPG or GIF data URI.' };
        const comma = image.indexOf(',');
        const bytes = Math.floor(((image.length - comma - 1) * 3) / 4);
        if (bytes > EVENT_IMAGE_MAX_BYTES) return { ok: false, error: 'Cover image must be 8 MB or less.' };
        body.image = image;
      }
    }
    if (opts.recurrence !== undefined) {
      if (opts.recurrence === null) {
        body.recurrence_rule = null;
      } else {
        const startIso = body.scheduled_start_time || clean(opts.recurrence.start);
        const rule = recurrenceRuleBody(opts.recurrence, startIso);
        if (!rule.ok) return { ok: false, error: rule.error };
        body.recurrence_rule = rule.rule;
      }
    }
    if (!Object.keys(body).length) return { ok: false, error: 'Add an event change first.' };
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'PATCH', url, body, headers, {
      403: 'No permission to edit that event.',
      404: 'Event not found. Check the event ID.',
    });
    if (!result.ok) return result;
    return { ok: true, event: scheduledEventFromJson(result.json) };
  }

  function autoModMetadataFor(triggerType, opts) {
    const metadata = {};
    if (triggerType === 1 || triggerType === 6) {
      const keywords = parseTextList(opts.keywords, 1000, 60, 'Keyword', 'keywords', /[,\n]+/);
      if (!keywords.ok) return keywords;
      const regex = parseTextList(opts.regex, 10, 260, 'Regex', 'regex patterns', /\n+/);
      if (!regex.ok) return regex;
      if (!keywords.list.length && !regex.list.length) return { ok: false, error: 'Add at least one keyword or regex.' };
      if (keywords.list.length) metadata.keyword_filter = keywords.list;
      if (regex.list.length) metadata.regex_patterns = regex.list;
      const allow = parseTextList(opts.allowList, 100, 60, 'Allow list word', 'allow list words', /[,\n]+/);
      if (!allow.ok) return allow;
      if (allow.list.length) metadata.allow_list = allow.list;
    } else if (triggerType === 4) {
      const rawPresets = Array.isArray(opts.presets) ? opts.presets : [opts.preset];
      const presets = [];
      for (const item of rawPresets) {
        const key = clean(item).toLowerCase();
        if (!key) continue;
        const value = AUTO_MOD_PRESETS[key] || (Number.isInteger(Number(key)) ? Number(key) : 0);
        if (!value || !AUTO_MOD_PRESET_NAMES[value]) return { ok: false, error: 'Preset must be profanity, sexual or slurs.' };
        if (!presets.includes(value)) presets.push(value);
      }
      if (!presets.length) return { ok: false, error: 'Pick at least one preset.' };
      metadata.presets = presets;
      const allow = parseTextList(opts.allowList, 1000, 60, 'Allow list word', 'allow list words', /[,\n]+/);
      if (!allow.ok) return allow;
      if (allow.list.length) metadata.allow_list = allow.list;
    } else if (triggerType === 5) {
      const rawLimit = opts.mentionLimit === '' || opts.mentionLimit == null ? 5 : Number(opts.mentionLimit);
      if (!Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > 50) return { ok: false, error: 'Mention limit must be 1 to 50.' };
      metadata.mention_total_limit = rawLimit;
      if (opts.mentionRaid === true) metadata.mention_raid_protection_enabled = true;
    }
    return { ok: true, metadata };
  }

  function autoModActionsFor(actionType, opts) {
    const alertRaw = clean(opts.alertChannelId);
    let alertChannel = '';
    if (alertRaw) {
      alertChannel = snowflake(alertRaw);
      if (!alertChannel) return { ok: false, error: 'Alert channel ID is not valid.' };
    }
    const customMessage = clean(opts.customMessage);
    if (customMessage.length > 150) return { ok: false, error: 'Custom message must be 150 characters or less.' };
    const actions = [];
    if (actionType === 1) {
      const action = { type: 1 };
      if (customMessage) action.metadata = { custom_message: customMessage };
      actions.push(action);
    } else if (actionType === 2) {
      if (!alertChannel) return { ok: false, error: 'Add an alert channel ID.' };
      actions.push({ type: 2, metadata: { channel_id: alertChannel } });
    } else if (actionType === 3) {
      const minutes = opts.minutes === '' || opts.minutes == null ? 60 : Number(opts.minutes);
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 40320) return { ok: false, error: 'Timeout minutes must be 1 to 40320.' };
      actions.push({ type: 3, metadata: { duration_seconds: minutes * 60 } });
    } else {
      actions.push({ type: 4 });
    }
    if (alertChannel && actionType !== 2) actions.push({ type: 2, metadata: { channel_id: alertChannel } });
    return { ok: true, actions };
  }

  async function getAutoModRule(options) {
    const opts = options || {};
    let url;
    try {
      url = guildAutoModRuleUrl(opts.guildId, opts.ruleId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read auto mod rules.',
      404: 'Rule not found. Check the rule ID.',
    });
    if (!result.ok) return result;
    const rule = autoModRuleFromJson(result.json);
    if (!rule.id) return { ok: false, error: 'Discord did not return a rule.' };
    return { ok: true, rule };
  }

  async function getWebhook(options) {
    const opts = options || {};
    let url;
    try {
      url = webhookUrl(opts.webhookId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read that webhook.',
      404: 'Webhook not found. Check the webhook ID.',
    });
    if (!result.ok) return result;
    const webhook = webhookFromJson(result.json, opts.origin);
    if (!webhook) return { ok: false, error: 'Discord did not return a webhook.' };
    return { ok: true, webhook };
  }

  async function modifyWebhook(options) {
    const opts = options || {};
    let url;
    try {
      url = webhookUrl(opts.webhookId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const body = {};
    if (opts.name !== undefined) {
      const name = clean(opts.name);
      if (!name) return { ok: false, error: 'Add a webhook name.' };
      if (name.length > 80) return { ok: false, error: 'Webhook name must be 1 to 80 characters.' };
      if (/clyde|discord/i.test(name)) return { ok: false, error: 'Webhook name cannot contain clyde or discord.' };
      body.name = name;
    }
    if (opts.avatar !== undefined) {
      const avatar = opts.avatar === null ? '' : clean(opts.avatar);
      if (!avatar) {
        body.avatar = null;
      } else {
        const avatarError = imageDataCheck(avatar, 'Avatar');
        if (avatarError) return { ok: false, error: avatarError };
        body.avatar = avatar;
      }
    }
    if (opts.channelId !== undefined) {
      const channelRaw = clean(opts.channelId);
      if (!channelRaw) return { ok: false, error: 'Add a channel ID.' };
      const channel = snowflake(channelRaw);
      if (!channel) return { ok: false, error: 'Channel ID is not valid.' };
      body.channel_id = channel;
    }
    if (!Object.keys(body).length) return { ok: false, error: 'Add a webhook change first.' };
    const reason = clean(opts.reason);
    if (reason.length > 512) return { ok: false, error: 'Reason must be 512 characters or less.' };
    const headers = {};
    const encoded = auditReason(reason);
    if (encoded) headers['X-Audit-Log-Reason'] = encoded;
    const result = await jsonRequest(opts, 'PATCH', url, body, headers, {
      403: 'No permission to edit that webhook.',
      404: 'Webhook not found. Check the webhook ID.',
    });
    if (!result.ok) return result;
    const webhook = webhookFromJson(result.json, opts.origin);
    if (!webhook) return { ok: false, error: 'Discord did not return a webhook.' };
    return { ok: true, webhook };
  }

  function userDmsUrl(origin) {
    return baseFor(origin) + '/users/@me/channels';
  }

  function dmChannelFromJson(json) {
    const item = json && typeof json === 'object' ? json : {};
    const id = messageId(item.id);
    if (!id) return null;
    const type = Number(item.type) || 1;
    const recipients = Array.isArray(item.recipients)
      ? item.recipients.map((raw) => {
          const user = raw && typeof raw === 'object' ? raw : {};
          const uid = messageId(user.id);
          if (!uid) return null;
          const username = clean(user.username);
          const globalName = clean(user.global_name);
          return { id: uid, username, globalName, name: globalName || username || ('user ' + uid), bot: user.bot === true };
        }).filter(Boolean)
      : [];
    const first = recipients[0] || {};
    const name = clean(item.name) || first.name || (type === 3 ? 'group dm' : 'dm');
    return {
      id,
      type,
      typeName: type === 3 ? 'group dm' : 'dm',
      name,
      recipients,
      recipientCount: recipients.length,
      lastMessageId: messageId(item.last_message_id),
    };
  }

  async function listUserDms(options) {
    const opts = options || {};
    let url;
    try {
      url = userDmsUrl(opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read your DMs.',
      404: 'User not found.',
    });
    if (!result.ok) return result;
    const raw = Array.isArray(result.json) ? result.json : [];
    const channels = raw.map(dmChannelFromJson).filter(Boolean);
    return { ok: true, channels, count: channels.length };
  }

  // Round 146: connected accounts on the current user. Read only.
  function userConnectionsUrl(origin) {
    return baseFor(origin) + '/users/@me/connections';
  }

  function connectionFromJson(json) {
    const row = json && typeof json === 'object' ? json : {};
    const visibility = Number(row.visibility);
    const integrations = Array.isArray(row.integrations)
      ? row.integrations.map((item) => (item && typeof item === 'object' ? clean(item.id || item.name) : clean(item))).filter(Boolean)
      : [];
    return {
      id: clean(row.id),
      name: clean(row.name),
      type: clean(row.type),
      verified: row.verified === true,
      friendSync: row.friend_sync === true,
      showActivity: row.show_activity === true,
      twoWayLink: row.two_way_link === true,
      revoked: row.revoked === true,
      visibility: Number.isFinite(visibility) ? visibility : 0,
      integrations,
    };
  }

  async function listUserConnections(options) {
    const opts = options || {};
    let url;
    try {
      url = userConnectionsUrl(opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'GET', url, undefined, null, {
      403: 'No permission to read your connections.',
      404: 'User not found.',
    });
    if (!result.ok) return result;
    const raw = Array.isArray(result.json) ? result.json : [];
    const connections = raw.map(connectionFromJson).filter((item) => item.id || item.type || item.name);
    return { ok: true, connections, count: connections.length };
  }

  // Round 145: group DM recipients. Add takes the user access token (the
  // gdm.join scope) and an optional nick; remove takes no body. Neither logs
  // the access token.
  function groupDmRecipientUrl(channelIdValue, userIdValue, origin) {
    const cid = channelId(channelIdValue);
    if (!cid) throw new Error('Channel ID is not valid.');
    const uid = snowflake(userIdValue);
    if (!uid) throw new Error('User ID is not valid.');
    return baseFor(origin) + '/channels/' + cid + '/recipients/' + uid;
  }

  async function addGroupDmRecipient(options) {
    const opts = options || {};
    let url;
    try {
      url = groupDmRecipientUrl(opts.channelId, opts.userId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const access = clean(opts.accessToken);
    if (!access) return { ok: false, error: 'Add the user access token first.' };
    const body = { access_token: access };
    const nick = clean(opts.nick);
    if (nick) {
      if (nick.length > GROUP_DM_NICK_MAX) return { ok: false, error: 'Nick is over 100 characters.' };
      body.nick = nick;
    }
    const result = await jsonRequest(opts, 'PUT', url, body, null, {
      403: 'No permission to add that user to the group DM.',
      404: 'Group DM or user not found.',
    });
    if (!result.ok) return result;
    const json = result.json && typeof result.json === 'object' ? result.json : {};
    return {
      ok: true,
      channelId: messageId(json.id) || channelId(opts.channelId),
      recipientCount: Array.isArray(json.recipients) ? json.recipients.length : 0,
    };
  }

  async function removeGroupDmRecipient(options) {
    const opts = options || {};
    let url;
    try {
      url = groupDmRecipientUrl(opts.channelId, opts.userId, opts.origin);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const result = await jsonRequest(opts, 'DELETE', url, undefined, null, {
      403: 'No permission to remove that user from the group DM.',
      404: 'Group DM or user not found.',
    });
    if (!result.ok) return result;
    return { ok: true, channelId: channelId(opts.channelId), userId: snowflake(opts.userId) };
  }

  // Round 146: create a group DM with 1 to 9 user access tokens (gdm.join
  // scope) and an optional nick per user ID. The tokens are a secret: they
  // are sent once and never saved, logged or shown in the panel.
  function createGroupDmUrl(origin) {
    return baseFor(origin) + '/users/@me/channels';
  }

  function groupDmTokens(value) {
    if (value == null) return [];
    const list = Array.isArray(value) ? value : String(value).split(/[\s,]+/);
    const tokens = [];
    for (const item of list) {
      const text = clean(item);
      if (!text || tokens.includes(text)) continue;
      tokens.push(text);
    }
    return tokens;
  }

  function cleanGroupDmTokens(value) {
    const tokens = groupDmTokens(value);
    if (!tokens.length) throw new Error('Add at least one access token.');
    if (tokens.length > GROUP_DM_TOKENS_MAX) throw new Error('Use up to 9 access tokens.');
    return tokens;
  }

  function cleanGroupDmNicks(value) {
    if (value == null) return {};
    const raw = Array.isArray(value) ? value : String(value).replace(/\r\n?/g, '\n').split('\n');
    const nicks = {};
    let count = 0;
    for (const line of raw) {
      const trimmed = clean(line);
      if (!trimmed) continue;
      const at = trimmed.indexOf(':');
      if (at < 1) throw new Error('Nick line ' + (count + 1) + ' needs USER ID: NICK.');
      const uid = snowflake(trimmed.slice(0, at));
      if (!uid) throw new Error('Nick line ' + (count + 1) + ' has a bad user ID.');
      const nick = clean(trimmed.slice(at + 1));
      if (!nick) throw new Error('Nick line ' + (count + 1) + ' needs a nick.');
      if (nick.length > GROUP_DM_NICK_MAX) throw new Error('Nick line ' + (count + 1) + ' is over 100 characters.');
      count += 1;
      if (count > GROUP_DM_NICKS_MAX) throw new Error('Use up to 9 nicks.');
      nicks[uid] = nick;
    }
    return nicks;
  }

  async function createGroupDm(options) {
    const opts = options || {};
    let tokens;
    let nicks;
    try {
      tokens = cleanGroupDmTokens(opts.accessTokens);
      nicks = cleanGroupDmNicks(opts.nicks);
    } catch (error) {
      return { ok: false, error: error.message };
    }
    const body = { access_tokens: tokens };
    if (Object.keys(nicks).length) body.nicks = nicks;
    const result = await jsonRequest(opts, 'POST', createGroupDmUrl(opts.origin), body, null, {
      403: 'No permission to create a group DM with those tokens.',
      404: 'User not found.',
    });
    if (!result.ok) return result;
    const channel = dmChannelFromJson(result.json);
    if (!channel) return { ok: false, error: 'Discord did not return a group DM.' };
    return {
      ok: true,
      channelId: channel.id,
      name: channel.name,
      type: channel.type,
      recipients: channel.recipients,
      recipientCount: channel.recipientCount,
    };
  }

  return {
    BASE,
    baseFor,
    parseWebhookUrl,
    webhookBase,
    webhookExecuteUrl,
    webhookMessageUrl,
    webhookRunKey,
    webhookRunKeyAllows,
    NO_EMBEDS_FLAG,
    channelId,
    messageId,
    channelTypeInfo,
    channelBlock,
    token,
    auditReason,
    messageUrl,
    channelUrl,
    userUrl,
    threadsUrl,
    guildChannelsUrl,
    crosspostUrl,
    deleteMessageUrl,
    pinUrl,
    pinsUrl,
    messagesUrl,
    guildSearchUrl,
    guildMembersUrl,
    guildMembersSearchUrl,
    guildMemberUrl,
    guildBansUrl,
    guildBanUrl,
    guildRolesUrl,
    guildRoleUrl,
    guildMemberRoleUrl,
    guildRoleMemberCountsUrl,
    guildMemberPermissionsUrl,
    guildRolePermissionsUrl,
    channelMemberPermissionsUrl,
    channelRolePermissionsUrl,
    archivedThreadsUrl,
    privateArchivedThreadsUrl,
    modifyChannelUrl,
    threadMembersUrl,
    threadMemberUrl,
    channelWebhooksUrl,
    webhookUrl,
    guildStickersUrl,
    guildEmojisUrl,
    channelInvitesUrl,
    inviteUrl,
    inviteInfoUrl,
    bulkDeleteUrl,
    getMessageUrl,
    threadFromMessageUrl,
    activeThreadsUrl,
    joinThreadUrl,
    editMessageUrl,
    reactionUrl,
    reactionsUrl,
    reactionEmojiUrl,
    reactionUsersUrl,
    userReactionUrl,
    POLL_QUESTION_MAX,
    POLL_ANSWER_MAX,
    POLL_ANSWERS_MAX,
    POLL_DURATION_MAX,
    cleanPoll,
    EMBED_TITLE_MAX,
    EMBED_DESCRIPTION_MAX,
    EMBED_FOOTER_MAX,
    EMBED_AUTHOR_MAX,
    EMBED_TOTAL_MAX,
    EMBED_FIELDS_MAX,
    EMBED_FIELD_NAME_MAX,
    EMBED_FIELD_VALUE_MAX,
    cleanEmbed,
    MAX_FILES,
    MAX_FILE_BYTES,
    MAX_UPLOAD_BYTES,
    ATTACHMENT_ALT_MAX,
    LINK_BUTTONS_MAX,
    BUTTON_LABEL_MAX,
    BUTTON_URL_MAX,
    STICKERS_MAX,
    THEME_COLORS_MAX,
    THEME_ANGLE_MAX,
    THEME_MIX_MAX,
    THEME_BASE_MAX,
    cleanSharedTheme,
    uploadName,
    cleanStickerIds,
    checkFileAlts,
    cleanComponents,
    checkFiles,
    slowmode,
    buildBody,
    buildRequest,
    buildUploadRequest,
    cleanNonce,
    errorDetail,
    friendlyError,
    isGlobalRateLimit,
    classify,
    captchaChallenge,
    headerSeconds,
    rateInfo,
    retryDelayMs,
    send,
    webhookInfo,
    listWebhooks,
    createWebhook,
    deleteWebhook,
    sendWebhook,
    deleteWebhookMessage,
    channelInfo,
    getChannel,
    currentUser,
    createForumThread,
    guildChannels,
    crosspostMessage,
    deleteMessage,
    addReaction,
    removeReaction,
    clearReactionEmoji,
    clearReactions,
    removeUserReaction,
    listReactionUsers,
    forwardBody,
    forwardMessage,
    pinMessage,
    unpinMessage,
    listPins,
    listMessages,
    searchGuildMessages,
    searchGuildMembers,
    listGuildMembers,
    guildMember,
    listGuildBans,
    getGuildBan,
    banMember,
    unbanMember,
    kickMember,
    timeoutMember,
    guildRoles,
    guildRoleMemberCounts,
    parseRoleColor,
    createGuildRole,
    deleteGuildRole,
    addMemberRole,
    removeMemberRole,
    PERMISSION_FLAGS,
    permissionNames,
    checkPermissions,
    getMessage,
    guildStickers,
    guildEmojis,
    startThreadFromMessage,
    startThread,
    guildActiveThreads,
    guildArchivedThreads,
    guildPrivateArchivedThreads,
    setThreadArchived,
    editThread,
    editChannel,
    listThreadMembers,
    getThreadMember,
    addThreadMember,
    removeThreadMember,
    joinThread,
    leaveThread,
    bulkDelete,
    inviteCodeFromInput,
    parseIdList,
    inviteInfo,
    snowflakeTime,
    AUDIT_ACTIONS,
    auditActionName,
    guildAuditLogUrl,
    listAuditLog,
    guildBulkBanUrl,
    bulkBanMembers,
    guildPruneUrl,
    countGuildPrune,
    beginGuildPrune,
    guildScheduledEventsUrl,
    guildScheduledEventUrl,
    guildScheduledEventUsersUrl,
    scheduledEventFromJson,
    recurrenceRuleFromJson,
    recurrenceRuleBody,
    recurrenceText,
    listGuildScheduledEvents,
    createGuildScheduledEvent,
    modifyGuildScheduledEventStatus,
    EVENT_IMAGE_MAX_BYTES,
    getGuildScheduledEvent,
    modifyGuildScheduledEvent,
    deleteGuildScheduledEvent,
    listGuildScheduledEventUsers,
    AUTO_MOD_TRIGGERS,
    AUTO_MOD_ACTIONS,
    AUTO_MOD_PRESETS,
    AUTO_MOD_TRIGGER_NAMES,
    AUTO_MOD_ACTION_NAMES,
    AUTO_MOD_PRESET_NAMES,
    guildAutoModRulesUrl,
    guildAutoModRuleUrl,
    autoModRuleFromJson,
    listAutoModRules,
    createAutoModRule,
    modifyAutoModRule,
    getAutoModRule,
    deleteAutoModRule,
    CHANNEL_CREATE_TYPES,
    createGuildChannel,
    deleteChannel,
    SOUND_MAX_BYTES,
    guildSoundboardSoundsUrl,
    guildSoundboardSoundUrl,
    defaultSoundboardSoundsUrl,
    soundboardSoundFromJson,
    listGuildSoundboardSounds,
    listDefaultSoundboardSounds,
    createGuildSoundboardSound,
    deleteGuildSoundboardSound,
    WELCOME_DESCRIPTION_MAX,
    WELCOME_CHANNEL_DESCRIPTION_MAX,
    WELCOME_CHANNELS_MAX,
    guildWelcomeScreenUrl,
    welcomeScreenFromJson,
    parseWelcomeChannelLines,
    welcomeChannelLines,
    getGuildWelcomeScreen,
    modifyGuildWelcomeScreen,
    GUILD_NAME_MIN,
    GUILD_NAME_MAX,
    GUILD_DESCRIPTION_MAX,
    AFK_TIMEOUTS,
    VERIFICATION_LEVELS,
    VERIFICATION_NAMES,
    NOTIFICATION_LEVELS,
    NOTIFICATION_NAMES,
    CONTENT_FILTERS,
    CONTENT_FILTER_NAMES,
    WIDGET_STYLES,
    ONBOARDING_MODES,
    ONBOARDING_MODE_NAMES,
    STAGE_PRIVACY,
    STAGE_PRIVACY_NAMES,
    INCIDENT_MAX_MINUTES,
    VOICE_STATUS_MAX,
    OVERWRITE_TYPES,
    OVERWRITE_TYPE_NAMES,
    guildUrl,
    guildPreviewUrl,
    guildVanityUrl,
    guildIncidentActionsUrl,
    guildFromJson,
    getGuild,
    modifyGuild,
    guildPreviewFromJson,
    getGuildPreview,
    getGuildVanityUrl,
    incidentMinutes,
    modifyGuildIncidentActions,
    guildWidgetUrl,
    guildWidgetJsonUrl,
    guildWidgetImageUrl,
    widgetSettingsFromJson,
    getGuildWidget,
    modifyGuildWidget,
    widgetFromJson,
    getGuildWidgetJson,
    guildOnboardingUrl,
    onboardingPromptFromJson,
    onboardingFromJson,
    getGuildOnboarding,
    modifyGuildOnboarding,
    guildIntegrationsUrl,
    guildIntegrationUrl,
    integrationFromJson,
    listGuildIntegrations,
    deleteGuildIntegration,
    stageInstancesUrl,
    stageInstanceUrl,
    stageInstanceFromJson,
    stageTopic,
    stagePrivacy,
    getStageInstance,
    createStageInstance,
    modifyStageInstance,
    deleteStageInstance,
    guildVoiceRegionsUrl,
    voiceRegionFromJson,
    listGuildVoiceRegions,
    voiceStatusUrl,
    setVoiceChannelStatus,
    getGuildRole,
    modifyGuildRole,
    ROLE_ICON_MAX_BYTES,
    ROLE_GRADIENT_HOLOGRAPHIC,
    roleFromJson,
    parseRoleColors,
    roleIconCheck,
    modifyGuildRolePositions,
    parsePermissionBits,
    guildMemberDetails,
    modifyGuildMember,
    addGuildMember,
    GUILD_MEMBER_ROLES_MAX,
    channelPermissionUrl,
    overwriteFromJson,
    listChannelOverwrites,
    setChannelOverwrite,
    deleteChannelOverwrite,
    modifyGuildChannelPositions,
    followAnnouncementChannel,
    EMOJI_NAME_MIN,
    EMOJI_NAME_MAX,
    EMOJI_MAX_BYTES,
    EMOJI_NAME_RE,
    STICKER_NAME_MIN,
    STICKER_NAME_MAX,
    STICKER_DESCRIPTION_MAX,
    STICKER_TAGS_MAX,
    STICKER_MAX_BYTES,
    STICKER_TYPE_NAMES,
    STICKER_FORMAT_NAMES,
    TEMPLATE_NAME_MIN,
    TEMPLATE_NAME_MAX,
    TEMPLATE_DESCRIPTION_MAX,
    TEMPLATE_CODE_RE,
    MEMBER_NICK_MAX,
    MEMBER_BIO_MAX,
    IMAGE_DATA_MAX_BYTES,
    guildEmojiUrl,
    emojiFromJson,
    emojiName,
    emojiRoles,
    emojiImage,
    listGuildEmojis,
    getGuildEmoji,
    createGuildEmoji,
    modifyGuildEmoji,
    deleteGuildEmoji,
    guildStickerUrl,
    stickerUrl,
    stickerPacksUrl,
    stickerPackUrl,
    stickerFromJson,
    stickerPackFromJson,
    stickerName,
    stickerDescription,
    stickerTags,
    stickerFileCheck,
    formRequest,
    listGuildStickers,
    getGuildSticker,
    createGuildSticker,
    modifyGuildSticker,
    deleteGuildSticker,
    getSticker,
    listStickerPacks,
    getStickerPack,
    templateCode,
    guildTemplatesUrl,
    guildTemplateUrl,
    templateByCodeUrl,
    templateFromJson,
    templateName,
    templateDescription,
    listGuildTemplates,
    getGuildTemplate,
    createGuildTemplate,
    syncGuildTemplate,
    modifyGuildTemplate,
    deleteGuildTemplate,
    currentUserGuildsUrl,
    leaveGuildUrl,
    createDmUrl,
    userDmsUrl,
    dmChannelFromJson,
    listUserDms,
    userConnectionsUrl,
    connectionFromJson,
    listUserConnections,
    GROUP_DM_NICK_MAX,
    GROUP_DM_TOKENS_MAX,
    GROUP_DM_NICKS_MAX,
    groupDmRecipientUrl,
    addGroupDmRecipient,
    removeGroupDmRecipient,
    createGroupDmUrl,
    groupDmTokens,
    cleanGroupDmTokens,
    cleanGroupDmNicks,
    createGroupDm,
    typingUrl,
    userByIdUrl,
    currentUserGuildMemberUrl,
    currentMemberUrl,
    myGuildFromJson,
    userFromJson,
    myMemberFromJson,
    imageDataCheck,
    listMyGuilds,
    leaveGuild,
    deleteGuild,
    createDm,
    sendTyping,
    getUser,
    getMyMember,
    modifyMyMember,
    USERNAME_MIN,
    USERNAME_MAX,
    CHANNEL_BITRATE_MIN,
    CHANNEL_BITRATE_MAX,
    CHANNEL_USER_LIMIT_MAX,
    CHANNEL_ARCHIVE_VALUES,
    CHANNEL_REASON_MAX,
    FORUM_TAG_MAX,
    FORUM_TAG_NAME_MAX,
    usernameValue,
    usernameCheck,
    reactionEmoji,
    forumTags,
    channelTagFromJson,
    channelReactionFromJson,
    channelExtrasFromJson,
    channelExtrasFallback,
    channelFlagNames,
    channelInfoExtrasFromJson,
    channelInfoExtrasText,
    getCurrentUser,
    modifyCurrentUser,
    POLL_ANSWER_ID_MIN,
    POLL_ANSWER_ID_MAX,
    POLL_VOTERS_LIMIT_MAX,
    INVITE_TARGET_MAX,
    VOICE_STATE_JOB_NAMES,
    pollAnswerFromJson,
    pollFromJson,
    pollAnswersUrl,
    pollExpireUrl,
    getPollVoters,
    endPoll,
    sendSoundboardSoundUrl,
    sendSoundboardSound,
    getGuildSoundboardSound,
    modifyGuildSoundboardSound,
    voiceRegionsUrl,
    listVoiceRegions,
    guildVoiceStateUrl,
    voiceStateFromJson,
    getVoiceState,
    modifyVoiceState,
    guildInvitesUrl,
    listGuildInvites,
    inviteTargetUsersUrl,
    inviteTargetBulkUrl,
    inviteTargetJobUrl,
    parseTargetUsersCsv,
    textRequest,
    getInviteTargetUsers,
    addInviteTargetUser,
    removeInviteTargetUser,
    bulkInviteTargetUsers,
    getInviteTargetJob,
    guildWebhooksUrl,
    listGuildWebhooks,
    getWebhook,
    modifyWebhook,
    createInvite,
    listInvites,
    deleteInvite,
    editBody,
    editMessage,
    getWebhookMessage,
    messageExtras,
    messageExtrasText,
    cleanCard,
    cardComponents,
    cleanCardCollapsible,
    cleanCardOverflow,
    cleanCardThumb,
    CARD_COMPONENTS_MAX,
    CARD_COLLAPSE_ITEMS_MAX,
    CARD_COLLAPSE_LABEL_MAX,
    CARD_COLLAPSE_DESC_MAX,
    CARD_OVERFLOW_ITEMS_MAX,
    CARD_OVERFLOW_GROUPS_MAX,
    CARD_OVERFLOW_LABEL_MAX,
    CARD_OVERFLOW_DESC_MAX,
    CARD_OVERFLOW_GROUP_MAX,
    CARD_OVERFLOW_URL_MAX,
    CARD_THUMB_MAX,
    CARD_THUMB_SIZE_NAMES,
    cleanEditAttachments,
    attachmentList,
    memberFlagNames,
    CARD_FLAG,
    editWebhookMessage,
    verifyChannel,
    runKeyFor,
    runKeyAllows,
    startCheck,
    target,
  };
});
