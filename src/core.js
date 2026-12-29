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
    softLength: 1800,
    maxRepeat: 50,
    hardCap: 200,
    rageCap: 500,
    infiniteCap: 2000,
    maxLegitDelay: 3600,
    minTyping: 120,
    maxTyping: 5000,
    failLimitMin: 1,
    failLimitMax: 10,
    autoPauseMax: 500,
    stopAfterMax: 1440,
    deleteAfterMax: 3600,
    slowmodeMax: 21600,
    maxJitter: 50,
    maxTargets: 10,
    maxVars: 20,
    maxVarName: 24,
    maxVarValue: 200,
    pollQuestionMax: 300,
    pollAnswerMax: 55,
    pollAnswersMax: 10,
    pollDurationMax: 768,
    reactWithMax: 64,
    embedTitleMax: 256,
    embedDescriptionMax: 4096,
    embedFooterMax: 2048,
    embedAuthorMax: 256,
    embedTotalMax: 6000,
    embedFieldsMax: 25,
    embedFieldNameMax: 256,
    embedFieldValueMax: 1024,
    linkButtonsMax: 5,
    linkButtonLabelMax: 80,
    linkButtonUrlMax: 512,
    themeColorsMax: 5,
    themeAngleMax: 360,
    themeMixMax: 100,
    themeBaseMax: 4,
    cardImageMax: 2048,
    cardTextMax: 4000,
    cardCollapseItemsMax: 10,
    cardCollapseLabelMax: 100,
    cardCollapseDescMax: 100,
    cardOverflowItemsMax: 8,
    cardOverflowGroupsMax: 8,
    cardOverflowLabelMax: 80,
    cardOverflowDescMax: 100,
    cardOverflowGroupMax: 80,
    cardOverflowUrlMax: 512,
    cardThumbMax: 2048,
  };

  // A live send repeats the same line to the same channel inside this window
  // when skipRepeats is on. Dry runs never record and never skip.
  const REPEAT_WINDOW_MS = 60000;
  const MODES = ['sequence', 'shuffle', 'random'];
  const PACES = ['legit', 'rage'];

  // Round 90: rage sends with NO limits. The rate limit wait, the 60 s repeat
  // guard (which skipped a burst of identical lines and stopped the run), the
  // auto pause, the failed-send stop and the per-run cap apply to legit only.
  function limitsFor(paceMode) {
    const rage = paceMode === 'rage';
    return Object.freeze({
      rage,
      rateLimited: !rage,
      repeatGuard: !rage,
      autoPause: !rage,
      failStop: !rage,
      unlimited: rage,
      maxSends: rage ? Number.POSITIVE_INFINITY : LIMITS.hardCap,
    });
  }
  // Three skins: dark is the default, rgb animates the accent hue, light is paper.
  const THEMES = ['night', 'rgb', 'paper'];
  // Round 145: thumbnail sizes from the component docs (type 11, size 0 to 4).
  const CARD_THUMB_SIZE_NAMES = ['large responsive', 'large', 'medium responsive', 'medium', 'small'];

  const DEFAULTS = {
    messages: ['Hello chat.', 'This is a test message.', 'Dry run is on.'],
    mode: 'sequence',
    paceMode: 'legit',
    legitDelay: 3,
    // Percent spread around the legit delay: 0 keeps the delay fixed, 50 lets
    // each gap move between half and one and a half times the delay.
    jitter: 0,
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
    startAt: '',
    windowFrom: '',
    windowTo: '',
    failLimit: 3,
    autoPauseEvery: 0,
    stopAfter: 0,
    skipRepeats: true,
    // Quiet send: no pings (allowed_mentions parse []) and silent (no push
    // notifications). Both are off by default.
    noPings: false,
    silent: false,
    noEmbeds: false,
    // Reply to one message ID and TTS are off by default. A reply needs one
    // channel; TTS needs the SEND_TTS_MESSAGES permission.
    replyTo: '',
    tts: false,
    // Publish announcement: crosspost each sent message in an announcement
    // channel. Off by default.
    crosspost: false,
    // Pin each sent message. Off by default. Needs the Pin Messages permission.
    pinMessage: false,
    // Delete each sent message after this many seconds. 0 is off.
    deleteAfter: 0,
    // React with this emoji after each live send. Empty is off.
    reactWith: '',
    // Poll attached to each message. Empty question and answers = off.
    pollQuestion: '',
    pollAnswers: [],
    pollDuration: 24,
    pollMulti: false,
    // Rich embed attached to each message. Empty fields = no embed.
    embedTitle: '',
    embedUrl: '',
    embedDescription: '',
    embedColor: '',
    embedFooter: '',
    embedImage: '',
    embedThumbnail: '',
    embedAuthor: '',
    embedAuthorUrl: '',
    embedAuthorIcon: '',
    embedFooterIcon: '',
    embedFields: [],
    embedTimestamp: false,
    linkButtons: [],
    stickerIds: '',
    // Shared client theme. Empty colors = off.
    themeColors: '',
    themeAngle: '0',
    themeMix: '58',
    themeBase: '1',
    // Components v2 card. Off by default.
    card: false,
    cardAccent: '',
    cardSpoiler: false,
    cardImage: '',
    cardCollapsible: [],
    cardOverflow: [],
    cardThumb: '',
    cardThumbSize: '0',
    cardThumbSpoiler: false,
    dryRun: true,
    sound: false,
    theme: 'night',
    themePicked: false,
    minimized: false,
    // Simple keeps the essentials (run monitor, preview, tabs); advanced adds
    // the cadence, pace, runway and readiness strips.
    uiMode: 'simple',
    formatPreview: false,
    variables: '',
    templates: [],
    template: '',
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

  // HH:MM in 24 hour local time, or empty. One leading zero is added so
  // 9:05 and 09:05 are the same target.
  function normalizeStartAt(value) {
    const match = /^(\d{1,2}):(\d{2})$/.exec(String(value == null ? '' : value).trim());
    if (!match) return '';
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours > 23 || minutes > 59) return '';
    return String(hours).padStart(2, '0') + ':' + match[2];
  }

  // A Discord message ID is a snowflake: 15 to 22 digits. Empty means no
  // reply. Anything else is dropped so a bad value never reaches the API.
  function messageId(value) {
    const text = String(value == null ? '' : value).trim();
    return /^\d{15,22}$/.test(text) ? text : '';
  }

  // Local time timestamp for HH:MM. A time already passed today rolls to
  // tomorrow; an empty or invalid value returns 0 (no schedule).
  function nextStartMs(now, hhmm) {
    const target = normalizeStartAt(hhmm);
    if (!target) return 0;
    const base = new Date(Number.isFinite(Number(now)) ? Number(now) : Date.now());
    const parts = target.split(':').map(Number);
    const at = new Date(base.getFullYear(), base.getMonth(), base.getDate(), parts[0], parts[1], 0, 0);
    if (at.getTime() <= base.getTime()) at.setDate(at.getDate() + 1);
    return at.getTime();
  }

  // A send window is two HH:MM values in local time. Both are needed and
  // they must differ, so a single filled field is off and an overnight window
  // (22:00 to 06:00) wraps midnight. Null means the window is off.
  function windowRange(from, to) {
    const a = normalizeStartAt(from);
    const b = normalizeStartAt(to);
    if (!a || !b || a === b) return null;
    return { from: a, to: b };
  }

  function clockMinutes(text) {
    const target = normalizeStartAt(text);
    if (!target) return -1;
    const parts = target.split(':');
    return Number(parts[0]) * 60 + Number(parts[1]);
  }

  // Text for the panel: `09:00–18:00`, or empty when the window is off.
  function windowText(from, to) {
    const range = windowRange(from, to);
    return range ? range.from + '\u2013' + range.to : '';
  }

  // True when a send is allowed at now. A window that is off or malformed
  // allows every send, so an old config or a half-typed field never holds a run.
  function inSendWindow(now, from, to) {
    const range = windowRange(from, to);
    if (!range) return true;
    const base = new Date(Number.isFinite(Number(now)) ? Number(now) : Date.now());
    const minutes = base.getHours() * 60 + base.getMinutes();
    const start = clockMinutes(range.from);
    const end = clockMinutes(range.to);
    if (start < end) return minutes >= start && minutes < end;
    return minutes >= start || minutes < end;
  }

  // Timestamp of the next window opening, or 0 when now is already inside or
  // the window is off. A time already passed today opens tomorrow.
  function nextWindowOpen(now, from, to) {
    const range = windowRange(from, to);
    if (!range) return 0;
    const end = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    if (inSendWindow(end, range.from, range.to)) return 0;
    const base = new Date(end);
    const start = clockMinutes(range.from);
    const at = new Date(base.getFullYear(), base.getMonth(), base.getDate(),
      Math.floor(start / 60), start % 60, 0, 0);
    if (at.getTime() <= end) at.setDate(at.getDate() + 1);
    return at.getTime();
  }

  // Countdown text: mm:ss under an hour, h mm under a day.
  function formatCountdown(ms) {
    const seconds = Math.max(0, Math.ceil(Number(ms) / 1000) || 0);
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const rest = seconds % 60;
    if (hours) return hours + 'h ' + String(minutes).padStart(2, '0') + 'm';
    return String(minutes).padStart(2, '0') + ':' + String(rest).padStart(2, '0');
  }

  // Round 86: scheduled start line. The wall clock target in startAt becomes
  // the wait from now plus a short text for the panel, from the same
  // nextStartMs the Start button uses. No startAt means no wait and no line.
  function startDelay(config, now) {
    const cfg = normalizeConfig(config || {});
    const base = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    if (!cfg.startAt) return { target: 0, ms: 0, text: '' };
    const target = nextStartMs(base, cfg.startAt);
    const ms = Math.max(0, target - base);
    return { target, ms, text: 'starts at ' + cfg.startAt + ' (in ' + formatCountdown(ms) + ')' };
  }

  // A run time cap in minutes: 0 is off. The deadline is measured from the
  // moment the run really starts, after any scheduled wait or start delay.
  function stopDeadline(startedAt, minutes) {
    const start = Number(startedAt);
    const mins = Math.max(0, Math.round(Number(minutes) || 0));
    if (!Number.isFinite(start) || start <= 0 || !mins) return 0;
    return start + mins * 60000;
  }

  function stopReached(startedAt, minutes, now) {
    const deadline = stopDeadline(startedAt, minutes);
    const end = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    return deadline > 0 && end >= deadline;
  }

  // Raw message blocks with the same fence rule as parseMessages. Rebuilding
  // the composer from blocks keeps every fenced preset whole on a row remove.
  function messageBlocks(text) {
    const raw = String(text == null ? '' : text).split(/\r?\n/);
    const blocks = [];
    let block = null;
    for (const line of raw) {
      const trimmed = line.trim();
      if (trimmed.startsWith('```')) {
        if (block) {
          block.push(line.replace(/\s+$/, ''));
          while (block.length > 1 && !block[block.length - 1].trim()) block.pop();
          blocks.push(block.join('\n'));
          block = null;
        } else block = [trimmed];
        continue;
      }
      if (block) block.push(line.replace(/\s+$/, ''));
      else if (trimmed) blocks.push(trimmed);
    }
    if (block) {
      while (block.length > 1 && !block[block.length - 1].trim()) block.pop();
      blocks.push(block.join('\n'));
    }
    return blocks;
  }

  // Remove one queue row by zero-based index. An index outside the queue
  // returns the text unchanged.
  function removeMessage(text, index) {
    const raw = String(text == null ? '' : text);
    const blocks = messageBlocks(raw);
    const at = Math.round(Number(index));
    if (!Number.isFinite(at) || at < 0 || at >= blocks.length) return raw;
    blocks.splice(at, 1);
    return blocks.join('\n');
  }

  // Move one queue row by zero-based index one step up (-1) or down (+1).
  // Fenced blocks count as one row, same as removeMessage and the board. A
  // move off either edge, a step other than 1, or an index outside the queue
  // returns the raw text unchanged so the caller can tell there was no edit.
  function moveMessage(text, index, delta) {
    const raw = String(text == null ? '' : text);
    const blocks = messageBlocks(raw);
    if (index === null || index === undefined || index === '') return raw;
    if (delta === null || delta === undefined || delta === '') return raw;
    const at = Math.round(Number(index));
    const step = Math.round(Number(delta));
    if (!Number.isFinite(at) || at < 0 || at >= blocks.length) return raw;
    if (!Number.isFinite(step) || Math.abs(step) !== 1) return raw;
    const to = at + step;
    if (to < 0 || to >= blocks.length) return raw;
    const moved = blocks[at];
    blocks[at] = blocks[to];
    blocks[to] = moved;
    return blocks.join('\n');
  }

  // Drop repeated queue rows, keeping the first copy of each line and the
  // original order. Fenced blocks count as one row, same as the board, so a
  // deduped queue matches what duplicateLines counted. With no repeats the
  // text is returned unchanged.
  function dedupeMessages(text) {
    const raw = String(text == null ? '' : text);
    const blocks = messageBlocks(raw);
    const seen = new Set();
    const kept = [];
    let removed = 0;
    for (const block of blocks) {
      if (seen.has(block)) {
        removed += 1;
        continue;
      }
      seen.add(block);
      kept.push(block);
    }
    return { text: removed ? kept.join('\n') : raw, removed, count: kept.length };
  }

  // Round 143: reverse the queue order. It works on the same whole rows as the
  // board, so a fenced block stays one block. Local text only: no token, no net.
  function reverseMessages(text) {
    const raw = String(text == null ? '' : text);
    const blocks = messageBlocks(raw);
    if (blocks.length < 2) return { text: raw, count: blocks.length, reversed: false };
    const out = blocks.slice().reverse().join(String.fromCharCode(10));
    return { text: out, count: blocks.length, reversed: out !== raw };
  }

  // Round 145: shuffle the queue order. It works on the same whole rows as
  // the board, so a fenced block stays one block. The optional random
  // function makes tests deterministic; it defaults to Math.random. A short
  // queue or one with every row the same comes back unchanged.
  function shuffleMessages(text, random) {
    const raw = String(text == null ? '' : text);
    const blocks = messageBlocks(raw);
    if (blocks.length < 2) return { text: raw, count: blocks.length, shuffled: false };
    const rnd = typeof random === 'function' ? random : Math.random;
    const distinct = new Set(blocks).size > 1;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const out = blocks.slice();
      for (let i = out.length - 1; i > 0; i -= 1) {
        const roll = Number(rnd());
        const safe = Number.isFinite(roll) ? Math.min(0.999999999, Math.max(0, roll)) : 0;
        const j = Math.floor(safe * (i + 1));
        const swap = out[i];
        out[i] = out[j];
        out[j] = swap;
      }
      const next = out.join('\n');
      if (next !== raw) return { text: next, count: blocks.length, shuffled: true };
      if (!distinct) break;
    }
    return { text: raw, count: blocks.length, shuffled: false };
  }

  // Round 105: find and replace across the queue. It works on the same whole
  // rows as the board, so a fenced block stays one block. The search is plain
  // text, not a pattern: every character matches itself. Case is ignored
  // unless `options.caseSensitive` is true. Local text only: no token, no net.
  function escapeLiteral(text) {
    return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function literalMatcher(find, options) {
    const opts = options && typeof options === 'object' ? options : {};
    const needle = String(find == null ? '' : find);
    if (!needle) return null;
    return new RegExp(escapeLiteral(needle), opts.caseSensitive ? 'g' : 'gi');
  }

  function countMatches(text, find, options) {
    const raw = String(find == null ? '' : find);
    if (!raw) return { hits: 0, lines: 0 };
    let hits = 0;
    let lines = 0;
    for (const block of messageBlocks(text)) {
      const found = block.match(literalMatcher(raw, options));
      if (!found || !found.length) continue;
      hits += found.length;
      lines += 1;
    }
    return { hits, lines };
  }

  function replaceMessages(text, find, replace, options) {
    const raw = String(text == null ? '' : text);
    const needle = String(find == null ? '' : find);
    const withText = String(replace == null ? '' : replace);
    if (!needle) return { text: raw, hits: 0, lines: 0, changed: false };
    let hits = 0;
    let lines = 0;
    const next = messageBlocks(raw).map((block) => {
      const found = block.match(literalMatcher(needle, options));
      if (!found || !found.length) return block;
      hits += found.length;
      lines += 1;
      return block.replace(literalMatcher(needle, options), () => withText);
    });
    if (!hits) return { text: raw, hits: 0, lines: 0, changed: false };
    const joined = next.join('\n');
    if (joined.trim()) {
      try {
        parseMessages(joined);
      } catch (failure) {
        return {
          text: raw,
          hits: 0,
          lines: 0,
          changed: false,
          error: failure && failure.message ? failure.message : 'The queue is not valid.',
        };
      }
    }
    return { text: joined, hits, lines, changed: true };
  }

  // Queue filter: keeps the rows whose text holds every word of the query,
  // in any case. It reads the board rows only; the composer text is untouched.
  // An empty query returns every row in order.
  function filterQueue(items, query) {
    const rows = Array.isArray(items) ? items : [];
    const words = String(query == null ? '' : query).toLowerCase().trim().split(/\s+/).filter(Boolean);
    if (!words.length) return rows.slice();
    return rows.filter((item) => {
      const text = String(item && item.text != null ? item.text : '').toLowerCase();
      return words.every((word) => text.includes(word));
    });
  }

  // Drop queue blocks longer than the limit (default: the 1800-character
  // warning line). Fenced blocks count as one row, same as the board and
  // dedupeMessages. With nothing over the limit the raw text comes back
  // unchanged so the caller can tell there was no edit.
  function dropLongMessages(text, limit) {
    const raw = String(text == null ? '' : text);
    const cap = Math.round(Number(limit));
    const max = Number.isFinite(cap) && cap > 0 ? cap : LIMITS.softLength;
    const blocks = messageBlocks(raw);
    const kept = [];
    let removed = 0;
    for (const block of blocks) {
      if (block.length > max) removed += 1;
      else kept.push(block);
    }
    return { text: removed ? kept.join('\n') : raw, removed, count: kept.length, limit: max };
  }

  // Cut one line into pieces of at most `limit` characters, ending at the last
  // space that fits (or the last whole character when a word is longer). A
  // cut never lands between the two halves of a surrogate pair.
  function cutLine(line, limit) {
    const pieces = [];
    let rest = String(line == null ? '' : line);
    while (rest.length > limit) {
      let cut = rest.lastIndexOf(' ', limit);
      if (cut <= 0) cut = limit;
      const code = rest.charCodeAt(cut - 1);
      if (code >= 0xD800 && code <= 0xDBFF && cut > 1) cut -= 1;
      pieces.push(rest.slice(0, cut).replace(/\s+$/, ''));
      rest = rest.slice(cut).replace(/^\s+/, '');
    }
    if (rest.length || !pieces.length) pieces.push(rest);
    return pieces;
  }

  // Pack a block body into chunks no longer than `limit`, keeping line breaks
  // whole where they fit and cutting a single over-long line at whitespace.
  function chunkBlock(body, limit) {
    const out = [];
    let current = '';
    for (const line of String(body == null ? '' : body).split('\n')) {
      const pieces = line.length > limit ? cutLine(line, limit) : [line];
      for (const piece of pieces) {
        if (current && current.length + 1 + piece.length > limit) {
          out.push(current);
          current = piece;
        } else {
          current = current ? current + '\n' + piece : piece;
        }
      }
    }
    if (current || !out.length) out.push(current);
    return out;
  }

  // Split queue blocks longer than the Discord limit (default 2000 characters)
  // into several messages. Plain blocks break at line ends, then at spaces,
  // and a fenced block is closed and reopened around each piece so every
  // piece still paints as code. Blocks that fit come back untouched; `split`
  // counts the blocks that changed and `count` is the total result size.
  function splitLongMessages(text, limit) {
    const raw = String(text == null ? '' : text);
    const cap = Math.round(Number(limit));
    const max = Number.isFinite(cap) && cap > 0 ? cap : LIMITS.maxLength;
    const blocks = messageBlocks(raw);
    const out = [];
    let split = 0;
    for (const block of blocks) {
      if (block.length <= max) {
        out.push(block);
        continue;
      }
      split += 1;
      const lines = block.split('\n');
      const open = lines.length > 2 && /^```/.test(lines[0].trim()) && lines[lines.length - 1].trim() === '```'
        ? lines[0].replace(/\s+$/, '')
        : '';
      if (open) {
        const close = lines[lines.length - 1].trim();
        const room = max - (open.length + 2 + close.length);
        if (room >= 10) {
          for (const piece of chunkBlock(lines.slice(1, -1).join('\n'), room)) {
            out.push(open + '\n' + piece + '\n' + close);
          }
          continue;
        }
      }
      for (const piece of chunkBlock(block, max)) out.push(piece);
    }
    return { text: out.join('\n'), split, added: out.length - blocks.length, count: out.length, limit: max };
  }

  // First column of an RFC-4180 CSV: quoted fields may hold commas, doubled
  // quotes and line breaks. Other columns are read and dropped.
  function csvFirstColumn(text) {
    const rows = [];
    let field = '';
    let first = '';
    let column = 0;
    let quoted = false;
    const source = String(text == null ? '' : text);
    for (let i = 0; i < source.length; i += 1) {
      const ch = source[i];
      if (quoted) {
        if (ch === '"') {
          if (source[i + 1] === '"') { field += '"'; i += 1; } else quoted = false;
        } else field += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ',') {
        if (column === 0) first = field;
        field = '';
        column += 1;
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && source[i + 1] === '\n') i += 1;
        if (column === 0) first = field;
        rows.push(first);
        field = '';
        first = '';
        column = 0;
      } else field += ch;
    }
    if (field.length || column > 0 || first.length) {
      if (column === 0) first = field;
      rows.push(first);
    }
    return rows;
  }

  function checkQueueList(list) {
    const lines = (Array.isArray(list) ? list : [])
      .map((line) => String(line == null ? '' : line))
      .filter((line) => line.trim());
    if (!lines.length) throw new Error('Add at least one message.');
    if (lines.length > LIMITS.maxMessages) throw new Error('Use ' + LIMITS.maxMessages + ' messages or fewer.');
    for (const line of lines) {
      if (line.length > LIMITS.maxLength) {
        throw new Error('A message is longer than ' + LIMITS.maxLength + ' characters.');
      }
    }
    return lines;
  }

  // Queue file import: .txt is one message per line (fences stay whole, same
  // as the composer), .csv reads the first column with a header row skipped
  // when it says message or messages. BOM and CRLF are tolerated.
  function parseQueueFile(name, content) {
    const lower = String(name == null ? '' : name).toLowerCase();
    const csv = lower.endsWith('.csv');
    if (!csv && !lower.endsWith('.txt')) throw new Error('Use a .txt or .csv queue file.');
    const clean = String(content == null ? '' : content).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    if (csv) {
      const rows = csvFirstColumn(clean);
      if (rows.length && /^(messages?|content|text)$/i.test(rows[0].trim())) rows.shift();
      return checkQueueList(rows);
    }
    return parseMessages(clean);
  }

  // Queue file export: txt one message per line (a multi-line message becomes
  // a fenced block so it stays one queue row), csv quoting only the first
  // column with CRLF line ends.
  function formatQueueFile(messages, format) {
    const lines = (Array.isArray(messages) ? messages : [])
      .map((line) => String(line == null ? '' : line))
      .filter((line) => line.trim());
    if (String(format).toLowerCase() === 'csv') {
      return lines.map((line) => '"' + line.replace(/"/g, '""') + '"').join('\r\n') + (lines.length ? '\r\n' : '');
    }
    return lines.map((line) => (line.includes('\n') && !line.startsWith('```') ? '```\n' + line + '\n```' : line)).join('\n')
      + (lines.length ? '\n' : '');
  }

  // One key per channel and message text for the 60 second repeat guard.
  function repeatKey(channelId, text) {
    return String(channelId == null ? '' : channelId).trim() + '|' + String(text == null ? '' : text);
  }

  function isRecentRepeat(record, key, now, windowMs) {
    const map = record && typeof record === 'object' ? record : {};
    const at = Number(map[key]);
    const end = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    const span = Number(windowMs) > 0 ? Number(windowMs) : REPEAT_WINDOW_MS;
    return Number.isFinite(at) && at > 0 && end - at >= 0 && end - at < span;
  }

  // Returns a new map with the key stamped at now and old stamps dropped, so
  // the stored object cannot grow without bound.
  function rememberRepeat(record, key, now, windowMs) {
    const end = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    const span = Number(windowMs) > 0 ? Number(windowMs) : REPEAT_WINDOW_MS;
    const out = {};
    for (const [name, value] of Object.entries(record && typeof record === 'object' ? record : {})) {
      const at = Number(value);
      if (Number.isFinite(at) && at > 0 && end - at >= 0 && end - at < span) out[name] = at;
    }
    out[key] = end;
    return out;
  }

  // Recent channels: the IDs that were checked or used, newest first. The row
  // keeps the channel ID, the name Discord returned and the last time. It
  // never holds the token and it is capped so a long session stays small.
  const CHANNELS_MAX = 5;

  function channelEntry(input) {
    const data = input && typeof input === 'object' ? input : {};
    const id = String(data.id == null ? '' : data.id).replace(/\D+/g, '');
    if (!/^\d{15,22}$/.test(id)) return null;
    const name = normalizeText(data.name).slice(0, 80);
    const at = Number(data.at);
    return { id, name, at: Number.isFinite(at) && at > 0 ? Math.round(at) : 0 };
  }

  // Adds or refreshes one channel at the top, dropping the oldest past the
  // cap. A refresh without a name keeps the name the last check returned.
  function pushChannel(list, entry, max) {
    const limit = Math.max(1, Math.min(CHANNELS_MAX, Math.round(Number(max) || CHANNELS_MAX)));
    const next = channelEntry(entry);
    const rows = (Array.isArray(list) ? list : [])
      .map((row) => channelEntry(row))
      .filter((row) => row && (!next || row.id !== next.id));
    if (next) {
      if (!next.name) {
        const old = (Array.isArray(list) ? list : [])
          .map((row) => channelEntry(row))
          .find((row) => row && row.id === next.id);
        if (old) next.name = old.name;
      }
      rows.unshift(next);
    }
    return rows.slice(0, limit);
  }

  // Chip text: the name Discord returned when there is one, else the ID.
  function channelLine(entry) {
    const row = channelEntry(entry);
    if (!row) return '';
    return row.name ? '#' + row.name : 'channel ' + row.id;
  }

  // Channel rotation: the primary channel ID plus extra IDs pasted in the
  // EXTRA CHANNELS field, comma, space, semicolon or newline separated. Only
  // valid Discord IDs survive, duplicates collapse and the list caps at
  // maxTargets so a paste of junk cannot grow an unbounded rotation.
  function parseChannelList(text) {
    const raw = String(text == null ? '' : text);
    const ids = [];
    const seen = new Set();
    for (const part of raw.split(/\D+/)) {
      if (!/^\d{15,22}$/.test(part)) continue;
      if (seen.has(part)) continue;
      seen.add(part);
      ids.push(part);
      if (ids.length >= LIMITS.maxTargets) break;
    }
    return ids;
  }

  // The full rotation: the primary channel first, then the extras in the order
  // they were pasted. A blank or bad primary lets the extras stand alone, and
  // a channel already in the list is never repeated.
  function targetList(primary, extras) {
    const raw = String(primary == null ? '' : primary).trim();
    const first = /^\d{15,22}$/.test(raw) ? raw : '';
    const list = [];
    const seen = new Set();
    for (const id of [first].concat(parseChannelList(extras))) {
      if (!id || seen.has(id)) continue;
      seen.add(id);
      list.push(id);
      if (list.length >= LIMITS.maxTargets) break;
    }
    return list;
  }

  // Which channel a send goes to: the turn counter walks the list and wraps.
  function targetAt(list, turn) {
    const rows = Array.isArray(list) ? list : [];
    if (!rows.length) return '';
    const n = Math.round(Number(turn) || 0);
    return rows[((n % rows.length) + rows.length) % rows.length];
  }

  // A word for the rotation count, or empty when there is nothing to rotate.
  function rotationText(count) {
    const n = Math.max(0, Math.round(Number(count) || 0));
    return n > 1 ? n + ' channels' : '';
  }

  function parseMessages(text) {
    const raw = String(text == null ? '' : text).split(/\r?\n/);
    const lines = [];
    let block = null;
    // A message is either one trimmed line or a fenced block. The fence lines
    // stay in the payload: Discord renders them as a code block.
    for (const line of raw) {
      const trimmed = line.trim();
      if (trimmed.startsWith('```')) {
        if (block) {
          block.push(line.replace(/\s+$/, ''));
          while (block.length > 1 && !block[block.length - 1].trim()) block.pop();
          lines.push(block.join('\n'));
          block = null;
        } else {
          block = [trimmed];
        }
        continue;
      }
      if (block) {
        block.push(line.replace(/\s+$/, ''));
      } else if (trimmed) {
        lines.push(trimmed);
      }
    }
    // An unclosed block still becomes one message so a paste never scatters.
    if (block) {
      while (block.length > 1 && !block[block.length - 1].trim()) block.pop();
      lines.push(block.join('\n'));
    }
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

  // The queue board shows one row per message and the cost of each line.
  // A line over 1800 characters is a warning; over 2000 is an error.
  function queueBoard(text) {
    const raw = String(text == null ? '' : text).replace(/\r\n?/g, '\n');
    let messages = [];
    let error = '';
    try {
      messages = parseMessages(raw);
    } catch (failure) {
      error = failure && failure.message ? failure.message : 'The queue is not valid.';
      messages = raw.split('\n').map((line) => line.trim()).filter(Boolean).slice(0, LIMITS.maxMessages);
    }
    const items = messages.map((message, at) => ({
      index: at + 1,
      text: message,
      length: message.length,
      lines: message.split('\n').length,
      long: message.length > LIMITS.softLength,
    }));
    const totalChars = items.reduce((sum, item) => sum + item.length, 0);
    const warnings = items.filter((item) => item.long).length;
    const over = items.filter((item) => item.length > LIMITS.maxLength).length;
    const variations = Math.min(VARIANT_CAP, items.reduce((sum, item) => sum + countVariants(item.text), 0));
    return {
      items,
      count: items.length,
      totalChars,
      longest: items.reduce((most, item) => Math.max(most, item.length), 0),
      variations,
      warnings,
      over,
      error,
      label: items.length
        ? items.length + (items.length === 1 ? ' line' : ' lines') + ' · ' + totalChars + ' chars'
        : 'No messages yet.',
    };
  }

  // Discord tokens have three non-empty parts separated by dots.
  function isToken(value) {
    return /^[A-Za-z0-9_-]{3,}\.[A-Za-z0-9_-]{3,}\.[A-Za-z0-9_-]{3,}$/.test(String(value || '').trim());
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
    // An explicit empty list stays empty, so clearing the queue survives a
    // reload. A missing list or a broken one still falls back to the demo
    // messages.
    let messages = DEFAULTS.messages;
    const rawMessages = value.messages;
    const hasMessages = Array.isArray(rawMessages) || typeof rawMessages === 'string';
    let emptyMessages = false;
    if (hasMessages) {
      const joined = Array.isArray(rawMessages) ? rawMessages.join('\n') : rawMessages;
      if (!String(joined).trim()) {
        messages = [];
        emptyMessages = true;
      } else {
        try {
          messages = parseMessages(joined);
        } catch (_) {
          messages = DEFAULTS.messages;
        }
      }
    }
    const paceMode = PACES.includes(value.paceMode) ? value.paceMode : DEFAULTS.paceMode;
    // Rage has no per-run cap (round 90); legit keeps the 200 cap.
    const cap = limitsFor(paceMode).maxSends === Number.POSITIVE_INFINITY ? LIMITS.infiniteCap : LIMITS.hardCap;
    // Round 86: a named template fills the queue when the queue is missing or
    // empty. Edited lines always win: when the lines differ from the template,
    // the template is left behind so a reload or Start never brings it back.
    const templates = normalizeTemplates(value.templates);
    const activeTemplate = templateFind(templates, value.template);
    let template = activeTemplate ? activeTemplate.name : '';
    if (activeTemplate) {
      const same = messages.length === activeTemplate.lines.length
        && messages.every((line, at) => line === activeTemplate.lines[at]);
      if (!hasMessages || emptyMessages) messages = activeTemplate.lines.slice();
      else if (!same) template = '';
    }
    return {
      messages,
      templates,
      template,
      mode: MODES.includes(value.mode) ? value.mode : DEFAULTS.mode,
      paceMode,
      legitDelay: trimNumber(value.legitDelay, 1, LIMITS.maxLegitDelay, DEFAULTS.legitDelay),
      jitter: trimNumber(value.jitter, 0, LIMITS.maxJitter, DEFAULTS.jitter),
      repeat: trimNumber(value.repeat, 0, LIMITS.maxRepeat, DEFAULTS.repeat),
      maxSends: trimNumber(value.maxSends, 1, cap, Math.min(DEFAULTS.maxSends, cap)),
      minGap: gap,
      maxGap,
      typing: value.typing !== false,
      typeMin,
      typeMax,
      breakEvery: trimNumber(value.breakEvery, 0, 100, DEFAULTS.breakEvery),
      breakFor: trimNumber(value.breakFor, 0, 3600, DEFAULTS.breakFor),
      startDelay: trimNumber(value.startDelay, 0, 3600, DEFAULTS.startDelay),
      // Wall clock start (HH:MM, local). Empty means start now.
      startAt: normalizeStartAt(value.startAt),
      // Daily send window (HH:MM local). Both empty = all day; outside the
      // window a run holds until it opens again instead of sending.
      windowFrom: normalizeStartAt(value.windowFrom),
      windowTo: normalizeStartAt(value.windowTo),
      // A run stops after this many failed sends, so a dead token or a missing
      // permission cannot burn the whole queue. 1..10, default 3.
      failLimit: trimNumber(value.failLimit, LIMITS.failLimitMin, LIMITS.failLimitMax, DEFAULTS.failLimit),
      // 0 is off. Any other value pauses the run after that many sends so a
      // long queue can be checked before it keeps going.
      autoPauseEvery: trimNumber(value.autoPauseEvery, 0, LIMITS.autoPauseMax, DEFAULTS.autoPauseEvery),
      // Runtime cap in minutes. 0 is off; a run stops once the deadline passes,
      // so repeat 0 cannot run past the cap. 1..1440.
      stopAfter: trimNumber(value.stopAfter, 0, LIMITS.stopAfterMax, DEFAULTS.stopAfter),
      skipRepeats: value.skipRepeats !== false,
      noPings: value.noPings === true,
      silent: value.silent === true,
      noEmbeds: value.noEmbeds === true,
      replyTo: messageId(value.replyTo),
      tts: value.tts === true,
      crosspost: value.crosspost === true,
      pinMessage: value.pinMessage === true,
      deleteAfter: trimNumber(value.deleteAfter, 0, LIMITS.deleteAfterMax, DEFAULTS.deleteAfter),
      reactWith: normalizeText(value.reactWith).slice(0, LIMITS.reactWithMax),
      pollQuestion: normalizeText(value.pollQuestion).slice(0, LIMITS.pollQuestionMax),
      pollAnswers: normalizePollAnswers(value.pollAnswers),
      pollDuration: trimNumber(value.pollDuration, 1, LIMITS.pollDurationMax, DEFAULTS.pollDuration),
      pollMulti: value.pollMulti === true,
      // Keep one char past each limit so the embed check can still name the
      // error, while a huge paste stays bounded in storage.
      embedTitle: normalizeText(value.embedTitle).slice(0, LIMITS.embedTitleMax + 1),
      embedUrl: normalizeText(value.embedUrl).slice(0, 2048),
      embedDescription: normalizeBlock(value.embedDescription).slice(0, LIMITS.embedDescriptionMax + 1),
      embedColor: normalizeText(value.embedColor).slice(0, 16),
      embedFooter: normalizeText(value.embedFooter).slice(0, LIMITS.embedFooterMax + 1),
      embedImage: normalizeText(value.embedImage).slice(0, 2048),
      embedThumbnail: normalizeText(value.embedThumbnail).slice(0, 2048),
      embedAuthor: normalizeText(value.embedAuthor).slice(0, LIMITS.embedAuthorMax + 1),
      embedAuthorUrl: normalizeText(value.embedAuthorUrl).slice(0, 2048),
      embedAuthorIcon: normalizeText(value.embedAuthorIcon).slice(0, 2048),
      embedFooterIcon: normalizeText(value.embedFooterIcon).slice(0, 2048),
      embedFields: normalizeEmbedFields(value.embedFields),
      embedTimestamp: value.embedTimestamp === true,
      linkButtons: normalizeLinkButtons(value.linkButtons),
      stickerIds: normalizeText(value.stickerIds).slice(0, 200),
      themeColors: normalizeText(value.themeColors).slice(0, 80),
      themeAngle: normalizeText(value.themeAngle).slice(0, 8) || DEFAULTS.themeAngle,
      themeMix: normalizeText(value.themeMix).slice(0, 8) || DEFAULTS.themeMix,
      themeBase: normalizeText(value.themeBase).slice(0, 4) || DEFAULTS.themeBase,
      card: value.card === true,
      cardAccent: normalizeText(value.cardAccent).slice(0, 16),
      cardSpoiler: value.cardSpoiler === true,
      cardImage: normalizeText(value.cardImage).slice(0, LIMITS.cardImageMax),
      cardCollapsible: normalizeCardCollapsible(value.cardCollapsible),
      cardOverflow: normalizeCardOverflow(value.cardOverflow),
      cardThumb: normalizeText(value.cardThumb).slice(0, LIMITS.cardThumbMax),
      cardThumbSize: normalizeText(value.cardThumbSize).slice(0, 4) || DEFAULTS.cardThumbSize,
      cardThumbSpoiler: value.cardThumbSpoiler === true,
      dryRun: value.dryRun !== false,
      sound: value.sound === true,
      theme: THEMES.includes(value.theme) ? value.theme : DEFAULTS.theme,
      // True only after the user uses the toggle. Until then the system
      // preference may choose the theme, and the choice is not saved.
      themePicked: value.themePicked === true,
      minimized: value.minimized === true,
      uiMode: value.uiMode === 'advanced' ? 'advanced' : 'simple',
      formatPreview: value.formatPreview === true,
      variables: normalizeVariables(value.variables),
    };
  }

  // One log line per entry: time, kind, text. The log never holds the token.
  function formatLog(items) {
    return (Array.isArray(items) ? items : [])
      .map((item) => {
        const at = item && item.at instanceof Date ? item.at.toTimeString().slice(0, 8) : '';
        return at + ' ' + String(item && item.kind || 'info') + ' ' + String(item && item.text || '');
      })
      .join('\n');
  }

  function normalizeText(text) {
    return String(text == null ? '' : text)
      .replace(/\r?\n/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Round 115: embed text keeps its line breaks. Trailing spaces on a line
  // drop and the ends trim, so a pasted block stays readable.
  function normalizeBlock(text) {
    return String(text == null ? '' : text)
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t]+\n/g, '\n')
      .trim();
  }

  // Round 116: embed fields are name/value rows with an inline switch. Empty
  // rows drop. One row past each limit stays so the check can name the error.
  function normalizeEmbedFields(raw) {
    const list = Array.isArray(raw) ? raw : [];
    const out = [];
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const name = normalizeText(item.name).slice(0, LIMITS.embedFieldNameMax + 1);
      const value = normalizeBlock(item.value).slice(0, LIMITS.embedFieldValueMax + 1);
      if (!name && !value) continue;
      out.push({ name, value, inline: item.inline === true });
      if (out.length >= LIMITS.embedFieldsMax + 1) break;
    }
    return out;
  }

  // Round 118: link button rows. Empty rows drop, the list keeps up to 6 so a
  // list over 5 can still show its error, and each text keeps one char past
  // its limit so a too-long value can still show its error.
  function normalizeLinkButtons(raw) {
    const list = Array.isArray(raw) ? raw : [];
    const out = [];
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const label = normalizeText(item.label).slice(0, LIMITS.linkButtonLabelMax + 1);
      const url = normalizeText(item.url).slice(0, LIMITS.linkButtonUrlMax + 1);
      if (!label && !url) continue;
      out.push({ label, url });
      if (out.length >= LIMITS.linkButtonsMax + 1) break;
    }
    return out;
  }

  // Round 145: card collapsible items and link overflow items. Empty rows
  // drop, one row past each limit stays so the check can name the error, and
  // each text keeps one char past its limit for the same reason.
  function normalizeCardCollapsible(raw) {
    const list = Array.isArray(raw) ? raw : [];
    const out = [];
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const label = normalizeText(item.label).slice(0, LIMITS.cardCollapseLabelMax + 1);
      const description = normalizeText(item.description).slice(0, LIMITS.cardCollapseDescMax + 1);
      const text = normalizeBlock(item.text).slice(0, LIMITS.cardTextMax + 1);
      if (!label && !description && !text) continue;
      out.push({ label, description, expanded: item.expanded === true, text });
      if (out.length >= LIMITS.cardCollapseItemsMax + 1) break;
    }
    return out;
  }

  function normalizeCardOverflow(raw) {
    const list = Array.isArray(raw) ? raw : [];
    const out = [];
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const label = normalizeText(item.label).slice(0, LIMITS.cardOverflowLabelMax + 1);
      const url = normalizeText(item.url).slice(0, LIMITS.cardOverflowUrlMax + 1);
      const description = normalizeText(item.description).slice(0, LIMITS.cardOverflowDescMax + 1);
      const group = normalizeText(item.group).slice(0, LIMITS.cardOverflowGroupMax + 1);
      if (!label && !url && !description && !group) continue;
      out.push({ label, url, description, group });
      if (out.length >= LIMITS.cardOverflowItemsMax + 1) break;
    }
    return out;
  }

  // Round 116: tag IDs from a comma or space separated list. Bad values stay
  // in the list so the caller can name the error.
  function parseTagIds(value) {
    const text = Array.isArray(value) ? value.join(',') : String(value == null ? '' : value);
    return text.split(/[,\s]+/).map((part) => part.trim()).filter(Boolean);
  }

  // Round 119: sticker IDs from a comma or space separated list. Up to 3
  // stickers per message, each a snowflake of 15 to 22 digits.
  function parseStickerIds(value) {
    return parseTagIds(value);
  }

  function stickerIdsFromConfig(raw) {
    const cfg = raw && typeof raw === 'object' ? raw : {};
    const ids = parseStickerIds(cfg.stickerIds);
    const count = ids.length;
    const active = count > 0;
    const fail = (error) => ({ active: true, valid: false, ids: [], error, count });
    if (!active) return { active: false, valid: true, ids: [], error: '', count: 0 };
    if (count > 3) return fail('Use up to 3 sticker IDs.');
    if (ids.some((id) => !/^\d{15,22}$/.test(id))) return fail('Sticker IDs must be 15 to 22 digits.');
    return { active: true, valid: true, ids: ids.slice(), error: '', count };
  }

  // Round 113: poll answers are one per line in the panel and a short list in
  // the config. Empty lines drop, the list keeps up to 20 so a list over 10
  // can still show its error, and each answer keeps up to 100 chars so a
  // too-long answer can still show its error.
  function normalizePollAnswers(value) {
    const list = Array.isArray(value) ? value : String(value == null ? '' : value).split(/\r?\n/);
    const out = [];
    for (const item of list) {
      const text = normalizeText(item).slice(0, 100);
      if (text) out.push(text);
      if (out.length >= LIMITS.pollAnswersMax * 2) break;
    }
    return out;
  }

  // Round 113: build the poll request object from the saved config. Empty
  // fields mean no poll. A filled poll must have a question, 2 to 10 answers,
  // a question up to 300 chars and answers up to 55 chars.
  function pollFromConfig(raw) {
    const cfg = raw && typeof raw === 'object' ? raw : {};
    const question = normalizeText(cfg.pollQuestion);
    const answers = normalizePollAnswers(cfg.pollAnswers);
    const active = Boolean(question || answers.length);
    if (!active) return { active: false, valid: true, poll: null, error: '', answers: 0 };
    if (!question) return { active: true, valid: false, poll: null, error: 'Add a poll question.', answers: answers.length };
    if (question.length > LIMITS.pollQuestionMax) {
      return { active: true, valid: false, poll: null, error: 'The poll question is over 300 characters.', answers: answers.length };
    }
    if (answers.length < 2) return { active: true, valid: false, poll: null, error: 'Add at least 2 answers.', answers: answers.length };
    if (answers.length > LIMITS.pollAnswersMax) {
      return { active: true, valid: false, poll: null, error: 'Use up to 10 answers.', answers: answers.length };
    }
    if (answers.some((answer) => answer.length > LIMITS.pollAnswerMax)) {
      return { active: true, valid: false, poll: null, error: 'An answer is over 55 characters.', answers: answers.length };
    }
    const duration = trimNumber(cfg.pollDuration, 1, LIMITS.pollDurationMax, DEFAULTS.pollDuration);
    return {
      active: true,
      valid: true,
      error: '',
      answers: answers.length,
      poll: {
        question: { text: question },
        answers: answers.map((text) => ({ poll_media: { text } })),
        duration,
        allow_multiselect: cfg.pollMulti === true,
        layout_type: 1,
      },
    };
  }

  // Round 115: rich embed. A hex color like #63d69b or #fff becomes a
  // Discord color integer. Empty means no color.
  function parseEmbedColor(value) {
    const raw = normalizeText(value).replace(/^#/, '');
    if (!raw) return { ok: true, color: null, hex: '' };
    let hex = raw;
    if (/^[0-9a-fA-F]{3}$/.test(hex)) hex = hex.split('').map((ch) => ch + ch).join('');
    if (!/^[0-9a-fA-F]{6}$/.test(hex)) {
      return { ok: false, color: null, hex: '', error: 'Use a hex color like #63d69b.' };
    }
    return { ok: true, color: parseInt(hex, 16), hex: '#' + hex.toLowerCase() };
  }

  function embedMediaCheck(value, label, files) {
    const url = normalizeText(value);
    if (!url) return { ok: true, url: '' };
    if (/^https?:\/\//i.test(url)) return { ok: true, url };
    if (/^attachment:\/\//i.test(url)) {
      const name = url.slice('attachment://'.length);
      if (!name) return { ok: false, url: '', error: label + ' needs a file name after attachment://.' };
      if (Array.isArray(files) && !files.includes(name)) {
        return { ok: false, url: '', error: label + ' needs an attached file named ' + name + '.' };
      }
      return { ok: true, url };
    }
    return { ok: false, url: '', error: label + ' must start with http://, https:// or attachment://.' };
  }

  // Round 115: build one rich embed from the config fields. Round 116 adds
  // fields (up to 25 name/value rows) and an optional send time. Empty fields
  // mean no embed. The limits match the Discord embed limits: title 256,
  // description 4096, footer 2048, author 256, field name 256, field value
  // 1024 and 6000 chars in total.
  function embedFromConfig(raw, options) {
    const cfg = raw && typeof raw === 'object' ? raw : {};
    const opts = options && typeof options === 'object' ? options : {};
    const files = Array.isArray(opts.files) ? opts.files : null;
    const title = normalizeText(cfg.embedTitle);
    const url = normalizeText(cfg.embedUrl);
    const description = normalizeBlock(cfg.embedDescription);
    const footer = normalizeText(cfg.embedFooter);
    const image = normalizeText(cfg.embedImage);
    const thumbnail = normalizeText(cfg.embedThumbnail);
    const author = normalizeText(cfg.embedAuthor);
    const authorUrl = normalizeText(cfg.embedAuthorUrl);
    const authorIcon = normalizeText(cfg.embedAuthorIcon);
    const footerIcon = normalizeText(cfg.embedFooterIcon);
    const colorRaw = normalizeText(cfg.embedColor);
    const fields = normalizeEmbedFields(cfg.embedFields);
    const timestampOn = cfg.embedTimestamp === true;
    const fieldCount = fields.length;
    const active = Boolean(title || url || description || footer || image || thumbnail || author || authorUrl || authorIcon || footerIcon || colorRaw || fieldCount || timestampOn);
    const fail = (error) => ({ active: true, valid: false, embed: null, error, title, color: '', fields: fieldCount, timestamp: timestampOn });
    if (!active) return { active: false, valid: true, embed: null, error: '', title: '', color: '', fields: 0, timestamp: false };
    if ((authorUrl || authorIcon) && !author) return fail('Add an embed author name first.');
    if (footerIcon && !footer) return fail('Add an embed footer text first.');
    if (!title && !description && !footer && !author && !image && !thumbnail && !fieldCount) {
      return fail('Add an embed title, description, footer, author, image or field.');
    }
    if (title.length > LIMITS.embedTitleMax) return fail('The embed title is over 256 characters.');
    if (description.length > LIMITS.embedDescriptionMax) return fail('The embed description is over 4096 characters.');
    if (footer.length > LIMITS.embedFooterMax) return fail('The embed footer is over 2048 characters.');
    if (author.length > LIMITS.embedAuthorMax) return fail('The embed author is over 256 characters.');
    if (fieldCount > LIMITS.embedFieldsMax) return fail('The embed has over 25 fields.');
    let fieldChars = 0;
    for (let i = 0; i < fields.length; i += 1) {
      const item = fields[i];
      const n = i + 1;
      if (!item.name) return fail('Embed field ' + n + ' needs a name.');
      if (!item.value) return fail('Embed field ' + n + ' needs a value.');
      if (item.name.length > LIMITS.embedFieldNameMax) return fail('Embed field ' + n + ' name is over 256 characters.');
      if (item.value.length > LIMITS.embedFieldValueMax) return fail('Embed field ' + n + ' value is over 1024 characters.');
      fieldChars += item.name.length + item.value.length;
    }
    const total = title.length + description.length + footer.length + author.length + fieldChars;
    if (total > LIMITS.embedTotalMax) return fail('The embed text is over 6000 characters.');
    if (url && !/^https?:\/\//i.test(url)) return fail('Embed URL must start with http:// or https://.');
    if (authorUrl && !/^https?:\/\//i.test(authorUrl)) return fail('Embed author URL must start with http:// or https://.');
    const imageCheck = embedMediaCheck(image, 'Embed image', files);
    if (!imageCheck.ok) return fail(imageCheck.error);
    const thumbCheck = embedMediaCheck(thumbnail, 'Embed thumbnail', files);
    if (!thumbCheck.ok) return fail(thumbCheck.error);
    const authorIconCheck = embedMediaCheck(authorIcon, 'Embed author icon', files);
    if (!authorIconCheck.ok) return fail(authorIconCheck.error);
    const footerIconCheck = embedMediaCheck(footerIcon, 'Embed footer icon', files);
    if (!footerIconCheck.ok) return fail(footerIconCheck.error);
    const colorCheck = parseEmbedColor(colorRaw);
    if (!colorCheck.ok) return fail(colorCheck.error);
    const embed = {};
    if (title) embed.title = title;
    if (url) embed.url = url;
    if (description) embed.description = description;
    if (colorCheck.color != null) embed.color = colorCheck.color;
    if (footer) {
      embed.footer = { text: footer };
      if (footerIconCheck.url) embed.footer.icon_url = footerIconCheck.url;
    }
    if (imageCheck.url) embed.image = { url: imageCheck.url };
    if (thumbCheck.url) embed.thumbnail = { url: thumbCheck.url };
    if (author) {
      embed.author = { name: author };
      if (authorUrl) embed.author.url = authorUrl;
      if (authorIconCheck.url) embed.author.icon_url = authorIconCheck.url;
    }
    if (fieldCount) {
      embed.fields = fields.map((item) => {
        const out = { name: item.name, value: item.value };
        if (item.inline) out.inline = true;
        return out;
      });
    }
    if (timestampOn) {
      const now = Number.isFinite(Number(opts.now)) ? Number(opts.now) : Date.now();
      embed.timestamp = new Date(now).toISOString();
    }
    return { active: true, valid: true, embed, error: '', title, color: colorCheck.hex, fields: fieldCount, timestamp: timestampOn };
  }

  // Round 118: link buttons under the message. Each row needs a label (max 80
  // chars) and an http(s) URL (max 512 chars). Up to 5 buttons fit in one
  // action row. Empty rows drop on save.
  function linkButtonsFromConfig(raw) {
    const cfg = raw && typeof raw === 'object' ? raw : {};
    const buttons = normalizeLinkButtons(cfg.linkButtons);
    const count = buttons.length;
    const active = count > 0;
    const fail = (error) => ({ active: true, valid: false, buttons: [], error, count });
    if (!active) return { active: false, valid: true, buttons: [], error: '', count: 0 };
    if (count > LIMITS.linkButtonsMax) return fail('Use up to 5 buttons.');
    for (let i = 0; i < buttons.length; i += 1) {
      const item = buttons[i];
      const n = i + 1;
      if (!item.label) return fail('Button ' + n + ' needs a label.');
      if (!item.url) return fail('Button ' + n + ' needs a URL.');
      if (item.label.length > LIMITS.linkButtonLabelMax) return fail('Button ' + n + ' label is over 80 characters.');
      if (item.url.length > LIMITS.linkButtonUrlMax) return fail('Button ' + n + ' URL is over 512 characters.');
      if (!/^https?:\/\//i.test(item.url)) return fail('Button ' + n + ' URL must start with http:// or https://.');
    }
    return { active: true, valid: true, buttons: buttons.map((item) => ({ label: item.label, url: item.url })), error: '', count };
  }

  // Round 120: shared client theme. Colors are 1 to 5 hex values, with or
  // without a leading #. Short #rgb values grow to #rrggbb. The theme is on
  // only when at least one color is set.
  function parseThemeColors(value) {
    const parts = parseTagIds(value);
    const colors = [];
    for (let i = 0; i < parts.length; i += 1) {
      const raw = String(parts[i]).replace(/^#/, '');
      if (!/^[0-9a-f]{3}$|^[0-9a-f]{6}$/i.test(raw)) {
        return { ok: false, colors: [], error: 'Theme color ' + (i + 1) + ' must be a hex color.' };
      }
      const hex = raw.length === 3 ? raw.split('').map((char) => char + char).join('') : raw;
      colors.push(hex.toUpperCase());
    }
    return { ok: true, colors, error: '' };
  }

  function sharedThemeFromConfig(raw) {
    const cfg = raw && typeof raw === 'object' ? raw : {};
    const colorsRaw = normalizeText(cfg.themeColors);
    const angleRaw = normalizeText(cfg.themeAngle);
    const mixRaw = normalizeText(cfg.themeMix);
    const baseRaw = normalizeText(cfg.themeBase);
    const active = parseTagIds(colorsRaw).length > 0;
    const fail = (error) => ({ active: true, valid: false, theme: null, error, colors: [], count: 0 });
    if (!active) return { active: false, valid: true, theme: null, error: '', colors: [], count: 0 };
    const parsed = parseThemeColors(colorsRaw);
    if (!parsed.ok) return fail(parsed.error);
    if (parsed.colors.length > LIMITS.themeColorsMax) return fail('Use up to 5 theme colors.');
    const angle = angleRaw === '' ? 0 : Number(angleRaw);
    if (!Number.isInteger(angle) || angle < 0 || angle > LIMITS.themeAngleMax) return fail('Theme angle must be 0 to 360.');
    const mix = mixRaw === '' ? 58 : Number(mixRaw);
    if (!Number.isInteger(mix) || mix < 0 || mix > LIMITS.themeMixMax) return fail('Theme base mix must be 0 to 100.');
    const base = baseRaw === '' ? 1 : Number(baseRaw);
    if (!Number.isInteger(base) || base < 0 || base > LIMITS.themeBaseMax) return fail('Theme base must be dark, light, darker or midnight.');
    const theme = {
      colors: parsed.colors,
      gradient_angle: angle,
      base_mix: mix,
      base_theme: base,
    };
    return { active: true, valid: true, theme, error: '', colors: parsed.colors, count: parsed.colors.length };
  }

  // Round 142: components v2 card. The message text becomes a text display
  // inside a container with an optional accent color, spoiler blur, image
  // gallery, file components and link buttons. A card cannot share a message
  // with an embed, a poll, stickers or a theme. Round 145 adds collapsible
  // items, link overflow items and a section thumbnail with a size.
  function cardFromConfig(raw, options) {
    const cfg = raw && typeof raw === 'object' ? raw : {};
    const opts = options && typeof options === 'object' ? options : {};
    const files = Array.isArray(opts.files) ? opts.files : null;
    const accentRaw = normalizeText(cfg.cardAccent);
    const image = normalizeText(cfg.cardImage);
    const spoiler = cfg.cardSpoiler === true;
    const thumbRaw = normalizeText(cfg.cardThumb);
    const thumbSizeRaw = normalizeText(cfg.cardThumbSize);
    const thumbSpoiler = cfg.cardThumbSpoiler === true;
    const collapsible = normalizeCardCollapsible(cfg.cardCollapsible);
    const overflow = normalizeCardOverflow(cfg.cardOverflow);
    const active = cfg.card === true || Boolean(accentRaw || image || spoiler || thumbRaw || thumbSpoiler || collapsible.length || overflow.length);
    const fail = (error) => ({ active: true, valid: false, card: null, error, accent: '', spoiler, image });
    if (!active) return { active: false, valid: true, card: null, error: '', accent: '', spoiler: false, image: '' };
    const colorCheck = parseEmbedColor(accentRaw);
    if (!colorCheck.ok) return fail('Card accent must be a hex color like #63d69b.');
    const imageCheck = embedMediaCheck(image, 'Card image', files);
    if (!imageCheck.ok) return fail(imageCheck.error);
    const thumbCheck = embedMediaCheck(thumbRaw, 'Card thumbnail', files);
    if (!thumbCheck.ok) return fail(thumbCheck.error);
    const thumbSize = thumbSizeRaw === '' ? 0 : Number(thumbSizeRaw);
    if (!Number.isInteger(thumbSize) || thumbSize < 0 || thumbSize > 4) return fail('Card thumbnail size must be 0 to 4.');
    if (collapsible.length > LIMITS.cardCollapseItemsMax) return fail('Use up to 10 collapsible items.');
    for (let i = 0; i < collapsible.length; i += 1) {
      const item = collapsible[i];
      const n = i + 1;
      if (!item.label) return fail('Collapsible item ' + n + ' needs a label.');
      if (item.label.length > LIMITS.cardCollapseLabelMax) return fail('Collapsible item ' + n + ' label is over 100 characters.');
      if (item.description.length > LIMITS.cardCollapseDescMax) return fail('Collapsible item ' + n + ' description is over 100 characters.');
      if (!item.text) return fail('Collapsible item ' + n + ' needs text.');
      if (item.text.length > LIMITS.cardTextMax) return fail('Collapsible item ' + n + ' text is over 4000 characters.');
    }
    if (overflow.length > LIMITS.cardOverflowItemsMax) return fail('Use up to 8 overflow items.');
    const groups = new Set();
    for (let i = 0; i < overflow.length; i += 1) {
      const item = overflow[i];
      const n = i + 1;
      if (!item.label) return fail('Overflow item ' + n + ' needs a label.');
      if (item.label.length > LIMITS.cardOverflowLabelMax) return fail('Overflow item ' + n + ' label is over 80 characters.');
      if (!item.url) return fail('Overflow item ' + n + ' needs a URL.');
      if (item.url.length > LIMITS.cardOverflowUrlMax) return fail('Overflow item ' + n + ' URL is over 512 characters.');
      if (!/^https?:\/\//i.test(item.url)) return fail('Overflow item ' + n + ' URL must start with http:// or https://.');
      if (item.description.length > LIMITS.cardOverflowDescMax) return fail('Overflow item ' + n + ' description is over 100 characters.');
      if (item.group.length > LIMITS.cardOverflowGroupMax) return fail('Overflow group label is over 80 characters.');
      if (item.group) groups.add(item.group);
    }
    if (groups.size > LIMITS.cardOverflowGroupsMax) return fail('Use up to 8 overflow groups.');
    if (embedFromConfig(cfg, { files }).active) return fail('Cards cannot use an embed.');
    if (pollFromConfig(cfg).active) return fail('Cards cannot use a poll.');
    if (stickerIdsFromConfig(cfg).active) return fail('Cards cannot use stickers.');
    if (sharedThemeFromConfig(cfg).active) return fail('Cards cannot use a theme.');
    const card = { accent: colorCheck.color, spoiler, image: imageCheck.url };
    if (collapsible.length) {
      card.collapsible = collapsible.map((item) => ({ label: item.label, description: item.description, expanded: item.expanded, text: item.text }));
    }
    if (overflow.length) {
      card.overflow = overflow.map((item) => ({ label: item.label, url: item.url, description: item.description, group: item.group }));
    }
    if (thumbCheck.url) card.thumb = { url: thumbCheck.url, size: thumbSize, spoiler: thumbSpoiler };
    return { active: true, valid: true, card, error: '', accent: colorCheck.hex, spoiler, image: imageCheck.url };
  }

  // Custom template variables: one `name=value` per line. Names are simple
  // identifiers so `{{name}}` never collides with spintax or the built-in
  // `{token}` syntax. Comments start with `#`, duplicate names keep the last
  // value, and the caps stop a pasted wall from growing without bound.
  function cleanVariableName(value) {
    const name = String(value == null ? '' : value).trim().toLowerCase();
    return /^[a-z0-9_-]{1,24}$/.test(name) ? name : '';
  }

  function parseVariables(raw) {
    const text = Array.isArray(raw) ? raw.join('\n') : String(raw == null ? '' : raw);
    const lines = text.replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    const seen = new Map();
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const at = trimmed.indexOf('=');
      if (at < 1) continue;
      const name = cleanVariableName(trimmed.slice(0, at));
      if (!name) continue;
      const value = trimmed.slice(at + 1).trim().slice(0, LIMITS.maxVarValue);
      if (seen.has(name)) {
        out[seen.get(name)].value = value;
      } else {
        if (out.length >= LIMITS.maxVars) break;
        seen.set(name, out.length);
        out.push({ name, value });
      }
    }
    return out;
  }

  function normalizeVariables(raw) {
    return parseVariables(raw).map((item) => item.name + '=' + item.value).join('\n');
  }

  function variablesMap(raw) {
    const map = {};
    for (const item of parseVariables(raw)) map[item.name] = item.value;
    return map;
  }

  // Expand `{{name}}` in a template. Values can point at other variables or
  // carry built-in `{tokens}` and spintax; the depth cap keeps cycles literal
  // instead of hanging the panel.
  function expandVariables(text, vars, depth) {
    const limit = Math.max(0, Math.min(4, Number(depth) || 0));
    const source = String(text == null ? '' : text);
    if (!limit || !vars || !Object.keys(vars).length) return source;
    const replaced = source.replace(/\{\{\s*([a-z0-9_-]+)\s*\}\}/gi, (whole, rawName) => {
      const name = String(rawName).toLowerCase();
      return Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : whole;
    });
    return replaced === source ? source : expandVariables(replaced, vars, limit - 1);
  }

  function pick(list, random) {
    if (!list.length) return '';
    return list[Math.floor(random() * list.length) % list.length];
  }

  // Nested spintax: `{a|b|c}` picks one choice at random. The innermost group
  // is picked first, so `{hi|hello} {there|friend}` and `{a|{b|c}}` both
  // resolve. `{pick:...}` is left for the token step, a group with no pipe is
  // a token, and the depth cap stops a pathological paste from spinning.
  const SPINTAX_DEPTH = 8;

  // Walk the string: a {...} group with a top-level pipe picks one of its
  // parts at random and walks the pick, so {hi|hello} and {a|{b|c}} resolve.
  // {pick:...} stays whole for the token step, and a group without a pipe is
  // a token or a nested group, kept with its own groups expanded.
  function spreadParts(inner) {
    const parts = [];
    let depth = 0;
    let last = 0;
    for (let i = 0; i < inner.length; i += 1) {
      const ch = inner[i];
      if (ch === '{') depth += 1;
      else if (ch === '}') depth -= 1;
      else if (ch === '|' && depth === 0) {
        parts.push(inner.slice(last, i));
        last = i + 1;
      }
    }
    parts.push(inner.slice(last));
    return parts;
  }

  function expandRange(st, rnd, depth) {
    let out = '';
    let i = 0;
    while (i < st.length) {
      if (st[i] !== '{') {
        out += st[i];
        i += 1;
        continue;
      }
      let level = 1;
      let j = i + 1;
      while (j < st.length && level > 0) {
        if (st[j] === '{') level += 1;
        else if (st[j] === '}') level -= 1;
        j += 1;
      }
      if (level !== 0) {
        out += st.slice(i);
        break;
      }
      const inner = st.slice(i + 1, j - 1);
      if (/^\s*pick\s*:/i.test(inner)) out += st.slice(i, j);
      else {
        const parts = spreadParts(inner);
        if (parts.length > 1) {
          const choice = pick(parts, rnd).trim();
          out += depth > 1 ? expandRange(choice, rnd, depth - 1) : choice;
        } else {
          out += '{' + (depth > 1 ? expandRange(inner, rnd, depth - 1) : inner) + '}';
        }
      }
      i = j;
    }
    return out;
  }

  function expandSpintax(text, random, depth) {
    const rnd = typeof random === 'function' ? random : Math.random;
    const limit = Math.max(1, Math.min(SPINTAX_DEPTH, Math.round(Number(depth) || SPINTAX_DEPTH)));
    return expandRange(String(text == null ? '' : text), rnd, limit);
  }

  // How many different texts a template can produce: nested groups add their
  // alternatives, separate groups multiply. `{n}` and an unknown token count
  // as one. Capped so a pasted wall of braces cannot overflow the number.
  const VARIANT_CAP = 100000;

  function countVariants(text) {
    const src = String(text == null ? '' : text);
    const mul = (a, b) => Math.min(VARIANT_CAP, a * b);
    function splitTop(inner) {
      return spreadParts(inner);
    }
    function scan(st) {
      let total = 1;
      let i = 0;
      while (i < st.length) {
        if (st[i] !== '{') {
          i += 1;
          continue;
        }
        let depth = 1;
        let j = i + 1;
        while (j < st.length && depth > 0) {
          if (st[j] === '{') depth += 1;
          else if (st[j] === '}') depth -= 1;
          j += 1;
        }
        if (depth !== 0) break;
        const inner = st.slice(i + 1, j - 1);
        const parts = splitTop(inner);
        if (parts.length > 1) {
          let sum = 0;
          for (const part of parts) sum += scan(part);
          total = mul(total, Math.max(1, Math.min(VARIANT_CAP, sum)));
        } else {
          const pickParts = /^\s*pick\s*:([\s\S]*)$/i.exec(inner);
          if (pickParts) total = mul(total, Math.max(1, pickParts[1].split('|').length));
          else if (!/^[a-z]+$/i.test(inner)) total = mul(total, scan(inner));
        }
        i = j;
      }
      return total;
    }
    return Math.max(1, scan(src));
  }

  // Round 146: {random:min-max} picks a whole number in a range, both ends
  // included. A bad range returns null so the plain {random} value stays.
  function randomRange(arg, random) {
    const match = /^(\d{1,9})-(\d{1,9})$/.exec(String(arg == null ? '' : arg).trim());
    if (!match) return null;
    const min = Number(match[1]);
    const max = Number(match[2]);
    if (max < min) return null;
    const roll = Number(random());
    const safe = Number.isFinite(roll) ? Math.min(0.999999999, Math.max(0, roll)) : 0;
    return String(min + Math.floor(safe * (max - min + 1)));
  }

  function renderTemplate(text, context, random) {
    const ctx = context || {};
    const rnd = typeof random === 'function' ? random : Math.random;
    const now = ctx.now instanceof Date ? ctx.now : new Date();
    const custom = {};
    if (ctx.variables != null) Object.assign(custom, variablesMap(ctx.variables));
    if (ctx.vars && typeof ctx.vars === 'object') {
      for (const [rawName, rawValue] of Object.entries(ctx.vars)) {
        const name = cleanVariableName(rawName);
        if (name) custom[name] = String(rawValue == null ? '' : rawValue).slice(0, LIMITS.maxVarValue);
      }
    }
    const withVariables = expandVariables(text, custom, 4);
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
    // Channel tokens are filled at the moment of a send, because the rotation
    // picks the channel. Without a channel context they stay literal, so a
    // preview never invents a channel name.
    if (ctx.channel) values.channel = String(ctx.channel);
    if (ctx.channelId) values.channelid = String(ctx.channelId);
    return expandSpintax(withVariables, rnd).replace(/\{([a-z]+)(?::([^}]+))?\}/gi, (whole, name, arg) => {
      const key = String(name).toLowerCase();
      if (key === 'pick' && arg) return pick(arg.split('|'), rnd).trim();
      if (key === 'random' && arg) {
        const ranged = randomRange(arg, rnd);
        if (ranged != null) return ranged;
      }
      return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : whole;
    });
  }

  // The strip has to run after the template is filled: a {pick:...} choice can
  // put "@everyone" in the text after the queue was already cleaned.
  function renderMessage(text, context, random) {
    return stripMassMentions(renderTemplate(text, context, random));
  }

  // Dry-run preview: the text each queue line really renders to. Pass 1 is the
  // first pass (the one the next-up preview shows), and pass 0 is every pass,
  // which can catch a spintax choice that only empties on a later send. Each
  // line uses the first channel of the rotation, the same as next up. The
  // limit keeps a 2000-send repeat cheap; the loop never touches the network.
  const RENDER_PREVIEW_CAP = 400;
  const RENDER_PREVIEW_TIMEOUT_MS = 750;
  const PREVIEW_EMPTY_MS = 20;

  function renderPreview(messages, context, options) {
    const list = (Array.isArray(messages) ? messages : [])
      .filter((line) => typeof line === 'string' && line.length > 0);
    const ctx = context && typeof context === 'object' ? context : {};
    const opts = options && typeof options === 'object' ? options : {};
    const passesMax = opts.pass === 1 ? 1 : Math.max(1, Math.round(Number(opts.passes) || 1));
    const cap = Math.max(1, Math.round(Number(opts.cap) || RENDER_PREVIEW_CAP));
    const budgetMs = Math.max(1, Number(opts.budgetMs) || RENDER_PREVIEW_TIMEOUT_MS);
    const clock = typeof opts.now === 'function' ? opts.now : Date.now;
    const deadlines = ctx.now instanceof Date ? ctx.now : new Date();
    const started = clock();
    const base = {
      variables: ctx.variables,
      vars: ctx.vars,
      channel: ctx.channel,
      channelId: ctx.channelId,
      now: deadlines,
    };
    const items = [];
    let truncated = false;
    let empty = 0;
    const total = list.length * passesMax;
    for (let k = 0; k < total; k += 1) {
      if (k >= cap || clock() - started > budgetMs) {
        truncated = true;
        break;
      }
      const lineIndex = k % list.length;
      const pass = Math.floor(k / list.length);
      const variables = Object.assign({}, base, { index: k, total: list.length, cycle: pass });
      const text = stripMassMentions(renderTemplate(list[lineIndex], variables));
      const blank = !normalizeText(text);
      if (blank) empty += 1;
      items.push({ lineIndex, pass, src: list[lineIndex], text, blank });
    }
    return {
      items,
      empty,
      checked: items.length,
      total,
      truncated,
      label: items.length + ' of ' + total + ' sends checked',
    };
  }

  // True when a send would arrive as whitespace only. The run loop uses this to
  // decide the `Empty message skipped.` branch instead of sending a blank.
  function rendersEmpty(text, context, random) {
    return !normalizeText(renderMessage(text, context, random));
  }

  // One-click fixes for dry-run preview problems: a line that renders empty,
  // then lines that render past Discord's 2000-character limit.
  function previewFixes(preview) {
    const p = preview || {};
    const items = Array.isArray(p.items) ? p.items : [];
    const lines = new Set();
    const long = new Set();
    for (const item of items) {
      if (item.blank) lines.add(item.lineIndex);
      else if (String(item.text || '').length > LIMITS.maxLength) long.add(item.lineIndex);
    }
    const fixes = [];
    if (lines.size) fixes.push({ id: 'empty', label: 'drop empty · ' + lines.size, lines: lines.size });
    if (long.size) fixes.push({ id: 'longer', label: 'drop over 2000 · ' + long.size, lines: long.size });
    return { fixes, emptyLines: lines.size, longLines: long.size };
  }

  // Round 105: Discord look for the dry-run preview. It turns one rendered
  // line into small blocks and text runs, using the rules Discord shows in
  // chat: bold, italic, underline, strike, spoiler, code, quotes, headings,
  // subtext, lists and links. It only describes the text; the panel builds
  // the nodes with textContent, never with HTML. No token, no network.
  const MD_MARKERS = [
    { mark: '***', styles: ['bold', 'italic'], boundary: false },
    { mark: '**', styles: ['bold'], boundary: false },
    { mark: '__', styles: ['underline'], boundary: true },
    { mark: '~~', styles: ['strike'], boundary: false },
    { mark: '||', styles: ['spoiler'], boundary: false },
    { mark: '*', styles: ['italic'], boundary: false },
    { mark: '_', styles: ['italic'], boundary: true },
  ];
  const MD_ESCAPES = '\\`*_~|[]()#>-+.!';

  function mdWordChar(char) {
    return /[A-Za-z0-9]/.test(char || '');
  }

  function mdFindClose(text, from, mark, boundary) {
    let at = from;
    while (at < text.length) {
      const hit = text.indexOf(mark, at);
      if (hit < 0) return -1;
      let slashes = 0;
      for (let k = hit - 1; k >= 0 && text[k] === '\\'; k -= 1) slashes += 1;
      if (slashes % 2 === 1) {
        at = hit + 1;
        continue;
      }
      if (hit === from) return -1;
      if (boundary) {
        const before = text[hit - 1] || '';
        const after = text[hit + mark.length] || '';
        if (!before || /\s/.test(before) || mdWordChar(after)) {
          at = hit + 1;
          continue;
        }
      }
      return hit;
    }
    return -1;
  }

  function mdPushRun(runs, text, styles, url) {
    if (!text) return;
    const last = runs[runs.length - 1];
    if (last && last.styles.join(',') === styles.join(',') && (last.url || '') === (url || '')) {
      last.text += text;
      return;
    }
    const run = { text, styles: styles.slice() };
    if (url) run.url = url;
    runs.push(run);
  }

  function mdInline(text, styles, runs) {
    const base = Array.isArray(styles) ? styles : [];
    const out = Array.isArray(runs) ? runs : [];
    const raw = String(text == null ? '' : text);
    let i = 0;
    while (i < raw.length) {
      const ch = raw[i];
      if (ch === '\\' && i + 1 < raw.length && MD_ESCAPES.includes(raw[i + 1])) {
        mdPushRun(out, raw[i + 1], base);
        i += 2;
        continue;
      }
      if (ch === '`') {
        const close = raw.indexOf('`', i + 1);
        if (close > i + 1) {
          mdPushRun(out, raw.slice(i + 1, close), base.concat('code'));
          i = close + 1;
          continue;
        }
      }
      if (ch === '[') {
        const link = /^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/.exec(raw.slice(i));
        if (link) {
          const label = [];
          mdInline(link[1], base.concat('link'), label);
          for (const run of label) mdPushRun(out, run.text, run.styles, link[2]);
          i += link[0].length;
          continue;
        }
      }
      if (ch === 'h') {
        const urlMatch = /^https?:\/\/[^\s<]+/.exec(raw.slice(i));
        if (urlMatch) {
          let url = urlMatch[0];
          while (url.length > 8 && /[.,!?;:)]$/.test(url)) url = url.slice(0, -1);
          mdPushRun(out, url, base.concat('link'), url);
          i += url.length;
          continue;
        }
      }
      let matched = false;
      for (const rule of MD_MARKERS) {
        if (!raw.startsWith(rule.mark, i)) continue;
        if (rule.boundary) {
          const before = raw[i - 1] || '';
          const after = raw[i + rule.mark.length] || '';
          if (mdWordChar(before) || !after || /\s/.test(after)) continue;
        }
        const from = i + rule.mark.length;
        const close = mdFindClose(raw, from, rule.mark, rule.boundary);
        if (close < 0 || close === from) continue;
        mdInline(raw.slice(from, close), base.concat(rule.styles), out);
        i = close + rule.mark.length;
        matched = true;
        break;
      }
      if (matched) continue;
      mdPushRun(out, ch, base);
      i += 1;
    }
    return out;
  }

  function markdownBlocks(text) {
    const raw = String(text == null ? '' : text).replace(/\r\n?/g, '\n');
    const lines = raw.split('\n');
    const blocks = [];
    let plain = [];
    const flushPlain = () => {
      if (!plain.length) return;
      const joined = plain.join('\n');
      const runs = mdInline(joined, [], []);
      if (joined.trim() || runs.length) blocks.push({ type: 'text', runs });
      plain = [];
    };
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      const fence = /^\s*```(.*)$/.exec(line);
      if (fence) {
        flushPlain();
        const lang = fence[1].trim().split(/\s+/)[0] || '';
        const body = [];
        i += 1;
        while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
          body.push(lines[i]);
          i += 1;
        }
        if (i < lines.length) i += 1;
        blocks.push({ type: 'code', lang, text: body.join('\n') });
        continue;
      }
      if (/^>>>(\s|$)/.test(line)) {
        flushPlain();
        const first = line.replace(/^>>>\s?/, '');
        const rest = [first].concat(lines.slice(i + 1)).join('\n');
        blocks.push({ type: 'quote', runs: mdInline(rest, [], []) });
        i = lines.length;
        continue;
      }
      if (/^>(\s|$)/.test(line)) {
        flushPlain();
        const quoted = [];
        while (i < lines.length && /^>(\s|$)/.test(lines[i])) {
          quoted.push(lines[i].replace(/^>\s?/, ''));
          i += 1;
        }
        blocks.push({ type: 'quote', runs: mdInline(quoted.join('\n'), [], []) });
        continue;
      }
      const heading = /^(#{1,3})\s+(.+)$/.exec(line);
      if (heading) {
        flushPlain();
        blocks.push({ type: 'heading', level: heading[1].length, runs: mdInline(heading[2], [], []) });
        i += 1;
        continue;
      }
      const subtext = /^-#\s+(.+)$/.exec(line);
      if (subtext) {
        flushPlain();
        blocks.push({ type: 'subtext', runs: mdInline(subtext[1], [], []) });
        i += 1;
        continue;
      }
      const bullet = /^[-*+]\s+(.+)$/.exec(line);
      if (bullet) {
        flushPlain();
        blocks.push({ type: 'list', marker: '\u2022', runs: mdInline(bullet[1], [], []) });
        i += 1;
        continue;
      }
      const numbered = /^(\d{1,3})\.\s+(.+)$/.exec(line);
      if (numbered) {
        flushPlain();
        blocks.push({ type: 'list', marker: numbered[1] + '.', runs: mdInline(numbered[2], [], []) });
        i += 1;
        continue;
      }
      plain.push(line);
      i += 1;
    }
    flushPlain();
    return blocks;
  }

  // Round 79: queue stats for the composer. One pure pass over the lines the
  // user typed: how many are unique, repeated, empty, use tokens/spintax or
  // custom variables, and how long the rendered text runs. Local only: reads
  // the text and the saved variables/channel, never the token.
  function queueStats(messages, context) {
    const list = (Array.isArray(messages) ? messages : [])
      .map((line) => (typeof line === 'string' ? line : ''))
      .filter((line) => line.length > 0);
    const ctx = context && typeof context === 'object' ? context : {};
    const seen = new Set();
    let unique = 0;
    let duplicate = 0;
    let empty = 0;
    let tokenLines = 0;
    let spintaxLines = 0;
    let variableLines = 0;
    let totalLength = 0;
    let longest = 0;
    for (const line of list) {
      const key = normalizeText(line);
      if (!key) { empty += 1; continue; }
      if (seen.has(key)) duplicate += 1;
      else { seen.add(key); unique += 1; }
      if (/\{\{[^}]*\}\}/.test(line)) tokenLines += 1;
      if (/\{[^{}]*\|[^{}]*\}/.test(line)) spintaxLines += 1;
      if (/(?<!\{)\{[a-z][a-z0-9_]*\}(?!\})|#\{[a-z0-9_]+\}/i.test(line)) variableLines += 1;
      const rendered = stripMassMentions(renderTemplate(line, {
        variables: ctx.variables,
        vars: ctx.vars,
        channel: ctx.channel,
        channelId: ctx.channelId,
      }));
      const length = rendered.length;
      totalLength += length;
      if (length > longest) longest = length;
    }
    const counted = unique + duplicate;
    return {
      lines: list.length,
      unique,
      duplicate,
      empty,
      tokenLines,
      spintaxLines,
      variableLines,
      longest,
      average: counted ? Math.round(totalLength / counted) : 0,
    };
  }

  // Round 87: the repeated lines named, with their counts, so the dedupe
  // button is never a blind click. Local text only; no token, no network.
  function duplicateReport(messages, limit) {
    const max = Math.max(1, Math.min(10, Math.round(Number(limit) || 4)));
    const counts = new Map();
    for (const line of Array.isArray(messages) ? messages : []) {
      if (typeof line !== 'string') continue;
      const key = normalizeText(line);
      if (!key) continue;
      const entry = counts.get(key);
      if (entry) entry.count += 1;
      else counts.set(key, { text: line.trim().slice(0, 40), count: 1 });
    }
    const items = [...counts.values()]
      .filter((e) => e.count > 1)
      .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text));
    const shown = items.slice(0, max);
    const more = items.length - shown.length;
    const total = items.reduce((n, e) => n + (e.count - 1), 0);
    if (!items.length) return { total: 0, items: [], more: 0, text: '' };
    const text = 'repeats: ' + shown.map((e) => e.count + '\u00d7 "' + e.text + '"').join(' \u00b7 ')
      + (more ? ' \u00b7 +' + more + ' more' : '');
    return { total, items: shown, more, text };
  }

  // Round 89: reading load of the queue. A reader needs about 220 words a
  // minute, so a long queue with heavy lines is named before the run starts.
  // Local text only; no token, no network.
  const READ_WPM = 220;
  function queueReadTime(messages) {
    const lines = (Array.isArray(messages) ? messages : [])
      .map((m) => (typeof m === 'string' ? m.trim() : ''))
      .filter(Boolean);
    if (!lines.length) return { lines: 0, words: 0, avgWords: 0, seconds: 0, longest: 0, text: '' };
    let words = 0;
    let longest = 0;
    for (const line of lines) {
      const w = line.split(/\s+/).filter(Boolean).length;
      words += w;
      if (line.length > longest) longest = line.length;
    }
    const seconds = Math.max(0.1, Math.round((words / READ_WPM) * 60 * 10) / 10);
    const avgWords = Math.round((words / lines.length) * 10) / 10;
    const text = 'read ~' + seconds.toFixed(1) + 's \u00b7 ' + avgWords + ' words avg \u00b7 longest ' + longest + ' chars';
    return { lines: lines.length, words, avgWords, seconds, longest, text };
  }

  function statsLine(stats) {
    const s = stats || {};
    if (!s.lines) return 'No lines to summarize.';
    const parts = [s.lines + (s.lines === 1 ? ' line' : ' lines')];
    parts.push(s.unique + ' unique' + (s.duplicate ? ' · ' + s.duplicate + ' repeated' : ''));
    if (s.empty) parts.push(s.empty + ' empty');
    if (s.tokenLines) parts.push(s.tokenLines + ' with tokens');
    if (s.spintaxLines) parts.push(s.spintaxLines + ' with spintax');
    if (s.variableLines) parts.push(s.variableLines + ' with variables');
    parts.push('avg ' + s.average + ' chars · longest ' + s.longest);
    return parts.join(' · ');
  }

  // Round 80: one line under the preview stats that projects the run: how
  // many sends the visible lines make, how long they take and when they end,
  // from the same runwayPlan() the runway card uses. Local math only.
  function scheduleLine(messages, config, now) {
    const lines = (Array.isArray(messages) ? messages : []).filter((line) => typeof line === 'string' && line.length > 0).length;
    const cfg = config && typeof config === 'object' ? config : {};
    const base = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    if (!lines) return { text: 'No sends planned.', sends: 0, totalSeconds: 0, finishAt: 0, finishText: '', breaks: 0, heldSeconds: 0 };
    const repeat = Math.max(0, Math.round(Number(cfg.repeat) || 0));
    const limit = Math.max(1, Math.round(Number(cfg.maxSends) || 0) || 1);
    const cycles = repeat === 0 ? Math.max(1, Math.ceil(limit / lines)) : repeat;
    const wanted = repeat === 0 ? limit : Math.min(lines * cycles, limit);
    const plan = runwayPlan(cfg, wanted, base);
    const sends = plan.sends;
    if (!sends) return { text: 'No sends planned.', sends: 0, totalSeconds: 0, finishAt: 0, finishText: '', breaks: 0, heldSeconds: 0 };
    const text = 'about ' + formatDuration(plan.totalSeconds) + ' for ' + sends + (sends === 1 ? ' send' : ' sends')
      + (plan.breaks ? ' · ' + plan.breaks + ' break' + (plan.breaks === 1 ? '' : 's') : '')
      + (plan.finishText ? ' · ends about ' + plan.finishText : '');
    return { text, sends, totalSeconds: plan.totalSeconds, finishAt: plan.finishAt, finishText: plan.finishText, breaks: plan.breaks, heldSeconds: plan.heldSeconds };
  }

  // Round 81: plain-text copy of the dry-run preview. One row per shown line
  // of the first pass (the same 50-row cap and text the list prints), then the
  // stats line and the run estimate. Copy plan puts this on the clipboard;
  // local string building only.
  function planText(preview, stats, sched) {
    const items = preview && Array.isArray(preview.items) ? preview.items : [];
    const rows = [];
    const seen = new Set();
    for (const item of items) {
      if (!item || seen.has(item.lineIndex)) continue;
      seen.add(item.lineIndex);
      const content = item.blank ? 'renders empty · skipped at send'
        : String(item.text == null ? '' : item.text).replace(/\r?\n/g, ' / ');
      rows.push(String(item.lineIndex + 1).padStart(2, '0') + '  ' + content);
      if (rows.length >= 50) break;
    }
    if (!rows.length) return '';
    const statText = typeof stats === 'string' ? stats : (stats && stats.text ? String(stats.text) : '');
    const schedText = typeof sched === 'string' ? sched : (sched && sched.text ? String(sched.text) : '');
    if (statText) rows.push(statText);
    if (schedText) rows.push(schedText);
    return rows.join('\n');
  }

  function massMentionCount(text) {
    const found = String(text == null ? '' : text).match(/@(everyone|here)\b/gi);
    return found ? found.length : 0;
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
    const cycles = cfg.repeat === 0
      ? Math.max(1, Math.ceil(cfg.maxSends / Math.max(1, cfg.messages.length)))
      : cfg.repeat;
    // `line` is the composer row (0-based) the item came from. Shuffle and
    // random reorder the queue, so the queue slot cannot key the row badge.
    const lines = cfg.messages.map((_, at) => at);
    // Rage with a repeat count sends the whole repeat: the run limit does not
    // cut the queue short. Endless rage still starts from the run limit size.
    const cap = cfg.paceMode === 'rage' && cfg.repeat > 0 ? Number.POSITIVE_INFINITY : cfg.maxSends;
    for (let cycle = 0; cycle < cycles; cycle += 1) {
      let order;
      if (cfg.mode === 'shuffle') order = shuffled(lines, rnd);
      else if (cfg.mode === 'random') {
        order = Array.from({ length: cfg.messages.length }, () => pick(lines, rnd));
      } else order = lines.slice();
      for (const line of order) {
        queue.push({ text: stripMassMentions(cfg.messages[line]), cycle, slot: queue.length, line });
        if (queue.length >= cap) return queue;
      }
    }
    return queue;
  }

  // With jitter on, each legit gap moves inside ±jitter% of the delay, never
  // below the 1 s floor. 0 (the default) keeps the delay fixed and does not
  // touch the random stream.
  function jitterDelay(cfg, rnd) {
    if (!cfg.jitter) return cfg.legitDelay;
    const spread = cfg.legitDelay * cfg.jitter / 100;
    return Math.max(1, cfg.legitDelay + (rnd() * 2 - 1) * spread);
  }

  function nextGap(config, sentCount, random) {
    const cfg = normalizeConfig(config);
    if (cfg.paceMode === 'rage') return 0;
    const rnd = typeof random === 'function' ? random : Math.random;
    const typing = cfg.typing ? cfg.typeMin + rnd() * Math.max(0, cfg.typeMax - cfg.typeMin) : 0;
    const delay = jitterDelay(cfg, rnd);
    const sent = Number(sentCount) || 0;
    const rest = cfg.breakEvery > 0 && sent > 0 && sent % cfg.breakEvery === 0 ? cfg.breakFor * 1000 : 0;
    return Math.round(delay * 1000 + typing + rest);
  }

  // The real spread of one gap: the legit delay with its jitter, the typing
  // pause range and the break rule. The GAP metric shows the base delay; this
  // line names the fastest and slowest gap the saved settings can produce.
  function gapRange(config) {
    const cfg = normalizeConfig(config);
    if (cfg.paceMode === 'rage') return { minMs: 0, maxMs: 0, text: 'gap none \u00b7 rage sends back to back' };
    const spread = cfg.legitDelay * cfg.jitter / 100;
    const delayMin = Math.max(1, cfg.legitDelay - spread);
    const delayMax = cfg.legitDelay + spread;
    const typeMin = cfg.typing ? cfg.typeMin : 0;
    const typeMax = cfg.typing ? cfg.typeMax : 0;
    const minMs = Math.round(delayMin * 1000 + typeMin);
    const maxMs = Math.round(delayMax * 1000 + typeMax);
    const sec = (ms) => (ms / 1000).toFixed(1).replace(/\.0$/, '') + 's';
    const parts = ['gap ' + sec(minMs) + '\u2013' + sec(maxMs)];
    if (cfg.jitter) parts.push('jitter \u00b1' + cfg.jitter + '%');
    if (cfg.typing) parts.push('typing ' + sec(typeMin) + '\u2013' + sec(typeMax));
    if (cfg.breakEvery > 0) parts.push('break ' + cfg.breakFor + 's every ' + cfg.breakEvery);
    return { minMs, maxMs, text: parts.join(' \u00b7 ') };
  }

  // Round 83: dry-run estimate for one hour. The fastest and slowest gaps from
  // gapRange average out to one mean gap per send; the break rule adds its
  // share. A send window narrower than an hour cuts the span. Discord does not
  // publish a fixed per-route send quota (the docs say to read the
  // X-RateLimit headers and honour retry_after), so rage mode names the 429
  // bucket instead of promising a count. Local math only.
  function dryRun(config) {
    const cfg = normalizeConfig(config);
    const win = windowRange(cfg.windowFrom, cfg.windowTo);
    let spanMin = 60;
    if (win) {
      const len = (clockMinutes(win.to) - clockMinutes(win.from) + 1440) % 1440;
      spanMin = Math.min(60, len);
    }
    if (cfg.paceMode === 'rage') {
      return { perHour: 0, spanMin, meanMs: 0, text: 'dry-run 1h \u00b7 rage sends with no gap \u00b7 429 retry_after sets the pace' };
    }
    const range = gapRange(cfg);
    const meanMs = (range.minMs + range.maxMs) / 2;
    const breakMs = cfg.breakEvery > 0 ? (cfg.breakFor * 1000) / cfg.breakEvery : 0;
    const perSendMs = Math.max(1, meanMs + breakMs);
    const perHour = Math.max(0, Math.floor((spanMin * 60000) / perSendMs));
    if (!perHour) {
      return { perHour: 0, spanMin, meanMs, text: 'dry-run ' + spanTag(spanMin) + ' \u00b7 under 1 send' };
    }
    const lastMs = cfg.startDelay * 1000 + (perHour - 1) * perSendMs;
    const span = spanTag(spanMin);
    const sec = (ms) => (ms / 1000).toFixed(1).replace(/\.0$/, '') + 's';
    return {
      perHour,
      spanMin,
      meanMs,
      text: 'dry-run ' + span + ' \u00b7 rate ~' + perHour + (perHour === 1 ? ' send' : ' sends')
        + (perHour > cfg.maxSends ? ' \u00b7 cap ' + cfg.maxSends + '/run' : '')
        + ' \u00b7 avg gap ' + sec(meanMs) + ' \u00b7 last at ' + spanClock(lastMs),
    };
  }

  // Round 88: local wall-clock time of the first send. With a saved start
  // time it is that HH:MM (already rolled to the next day when passed); with
  // a send window that starts later than now it is the window start; with
  // neither it is now plus the saved start delay. Pure over config and now,
  // so the panel and the tests read the same answer.
  function nextSendClock(config, now) {
    const cfg = normalizeConfig(config);
    const base = new Date(Number.isFinite(Number(now)) ? Number(now) : Date.now());
    const pad = (n) => String(n).padStart(2, '0');
    const hm = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes());
    const startAt = normalizeStartAt(cfg.startAt);
    if (startAt) {
      const parts = startAt.split(':').map(Number);
      const at = new Date(base.getFullYear(), base.getMonth(), base.getDate(), parts[0], parts[1], 0, 0);
      if (at.getTime() <= base.getTime()) at.setDate(at.getDate() + 1);
      return { text: 'next send ' + hm(at), kind: 'start-at', at: at.getTime() };
    }
    const win = windowRange(cfg.windowFrom, cfg.windowTo);
    if (win) {
      const fromMin = clockMinutes(win.from);
      const toMin = clockMinutes(win.to);
      const nowMin = base.getHours() * 60 + base.getMinutes();
      const inside = fromMin <= toMin ? (nowMin >= fromMin && nowMin < toMin) : (nowMin >= fromMin || nowMin < toMin);
      if (!inside) {
        const parts = win.from.split(':').map(Number);
        const at = new Date(base.getFullYear(), base.getMonth(), base.getDate(), parts[0], parts[1], 0, 0);
        if (at.getTime() <= base.getTime()) at.setDate(at.getDate() + 1);
        return { text: 'next send ' + hm(at) + ' (window opens ' + win.from + ')', kind: 'window', at: at.getTime() };
      }
    }
    // Round to the next whole minute so the label is a real clock time a
    // user can watch for (14:30:00 + 5 s reads 14:31, not 14:30).
    const delaySec = Math.max(0, cfg.startDelay);
    const at = new Date(base.getTime() + delaySec * 1000);
    if (delaySec > 0) at.setMinutes(at.getMinutes() + (at.getSeconds() > 0 ? 1 : 0), 0, 0);
    return { text: 'next send ' + hm(at), kind: 'delay', at: at.getTime() };
  }

  // Round 84: run mix. How many sends each message line gets in one run, so
  // a short cap or a partial last pass is visible before Start. Sequence and
  // shuffle fill every pass with every line, so the counts are fixed by the
  // repeat target and maxSends. Random mode picks per send and has no count.
  // Local math only.
  function runMix(config) {
    const cfg = normalizeConfig(config);
    const lines = (Array.isArray(cfg.messages) ? cfg.messages : []).filter((line) => typeof line === 'string' && line.length > 0);
    const cap = Math.max(0, Math.round(Number(cfg.maxSends) || 0));
    if (!lines.length) return { total: 0, counts: [], text: 'mix \u2014 no messages' };
    if (cfg.mode === 'random') {
      return {
        total: cap,
        counts: [],
        text: 'mix \u00b7 ' + cap + ' sends \u00b7 ' + lines.length + (lines.length === 1 ? ' line' : ' lines') + ' \u00b7 random pick each send',
      };
    }
    const perPass = lines.length;
    const passes = cfg.repeat === 0 ? Math.max(1, Math.ceil(cap / Math.max(1, perPass))) : cfg.repeat;
    const total = Math.min(cap, passes * perPass);
    const each = Math.floor(total / perPass);
    const extra = total % perPass;
    const counts = lines.map((_, at) => each + (at < extra ? 1 : 0));
    const unseen = counts.filter((n) => n === 0).length;
    const same = counts.every((n) => n === counts[0]);
    const list = same ? counts[0] + '\u00d7 each' : counts.map((n) => n + '\u00d7').join(' \u00b7 ');
    return {
      total,
      counts,
      text: 'mix \u00b7 ' + total + (total === 1 ? ' send' : ' sends') + ' \u00b7 ' + perPass + (perPass === 1 ? ' line' : ' lines') + ' \u00b7 ' + list
        + (unseen ? ' \u00b7 ' + unseen + (unseen === 1 ? ' line' : ' lines') + ' never sent' : ''),
    };
  }

  // Round 85: send timeline. One run simulated from now with the real gap,
  // typing pause, break rule and send window, so the first minutes show how
  // many sends land in each minute and when the run ends. Local math only.
  function timeline(config, now) {
    const cfg = normalizeConfig(config);
    const lines = (Array.isArray(cfg.messages) ? cfg.messages : []).filter((line) => typeof line === 'string' && line.length > 0);
    const cap = Math.max(0, Math.round(Number(cfg.maxSends) || 0));
    if (!lines.length || !cap) return { sends: 0, minutes: [], text: 'timeline \u2014 no sends' };
    const sends = cfg.repeat === 0 ? cap : Math.min(cap, cfg.repeat * lines.length);
    if (!sends) return { sends: 0, minutes: [], text: 'timeline \u2014 no sends' };
    const sched = sendSchedule(cfg, sends, now);
    const ticks = sched.ticks;
    const lastMin = Math.floor((ticks[ticks.length - 1].at || 0) / 60);
    const mins = Math.min(5, lastMin + 1);
    const minutes = [];
    for (let m = 0; m < mins; m += 1) {
      const n = ticks.filter((t) => t.at >= m * 60 && t.at < (m + 1) * 60).length;
      minutes.push(n);
    }
    const parts = minutes.map((n, m) => m + ':00 ' + n + (m === 0 ? (n === 1 ? ' send' : ' sends') : ''));
    const end = sched.totalSeconds;
    const h = Math.floor(end / 3600);
    const mm = Math.floor((end % 3600) / 60);
    const ss = String(end % 60).padStart(2, '0');
    const endText = h ? h + ':' + String(mm).padStart(2, '0') + ':' + ss : mm + ':' + ss;
    return {
      sends,
      minutes,
      endSeconds: end,
      text: 'timeline ' + parts.join(' \u00b7 ') + ' \u00b7 ends ' + endText,
    };
  }

  function spanTag(min) {
    return min >= 60 ? Math.round(min / 60) + 'h' : Math.round(min) + 'm';
  }

  function spanClock(ms) {
    const s = Math.max(0, Math.round(ms / 1000));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h) return h + 'h ' + m + 'm ' + r + 's';
    if (m) return m + 'm ' + r + 's';
    return r + 's';
  }

  // One schedule for the runway, the ETA and the preflight. It starts at `now`
  // (`options.start === false` drops the start delay, `options.delayMs` starts
  // the first send that far from now). Each send lands after the gap (legit
  // delay plus the mean typing pause) and the planned break, and then the
  // daily send window is applied: a send that would land outside the window
  // holds until the next opening, so the ETA is never optimistic. The mean
  // typing pause and the base delay are used, matching the real gap average.
  function sendSchedule(config, count, now, options) {
    const cfg = normalizeConfig(config);
    const opts = options || {};
    const sends = Math.min(Math.max(0, Math.round(Number(count) || 0)), cfg.maxSends);
    const base = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    if (!sends) {
      return { sends: 0, ticks: [], breaks: 0, totalSeconds: 0, heldSeconds: 0, finishAt: 0 };
    }
    const gap = cfg.paceMode === 'rage' ? 0 : cfg.legitDelay;
    const typing = cfg.paceMode === 'rage' || !cfg.typing ? 0 : (cfg.typeMin + cfg.typeMax) / 2000;
    const range = windowRange(cfg.windowFrom, cfg.windowTo);
    const delay = opts.delayMs != null
      ? Math.max(0, Number(opts.delayMs) || 0)
      : (opts.start === false ? 0 : cfg.startDelay * 1000);
    let at = base + delay;
    let breaks = 0;
    let held = 0;
    const ticks = [];
    for (let i = 0; i < sends; i += 1) {
      let breakBefore = false;
      if (i > 0) {
        at += (gap + typing) * 1000;
        if (cfg.breakEvery > 0 && i % cfg.breakEvery === 0) {
          at += cfg.breakFor * 1000;
          breaks += 1;
          breakBefore = true;
        }
      }
      let heldBefore = 0;
      if (range && !inSendWindow(at, range.from, range.to)) {
        const open = nextWindowOpen(at, range.from, range.to);
        if (open > at) {
          heldBefore = (open - at) / 1000;
          held += heldBefore;
          at = open;
        }
      }
      ticks.push({
        index: i,
        at: Math.round((at - base) / 100) / 10,
        breakBefore,
        heldBefore: Math.round(heldBefore * 10) / 10,
      });
    }
    return {
      sends,
      ticks,
      breaks,
      totalSeconds: Math.round((at - base) / 1000),
      heldSeconds: Math.round(held),
      finishAt: at,
    };
  }

  // Seconds for `count` sends from now: the same arithmetic as the runway,
  // including the start delay and any time held outside the send window.
  function estimateSeconds(config, count, now, options) {
    return sendSchedule(config, count, now, options).totalSeconds;
  }

  function liveRate(sentCount, startedAt, now) {
    const sent = Math.max(0, Number(sentCount) || 0);
    const start = Number(startedAt) || 0;
    const end = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    if (!sent || !start || end <= start) return 0;
    const minutes = Math.max(1 / 60, (end - start) / 60000);
    return Math.round(sent / minutes);
  }

  // Round 92: storm meter for rage. Sends per second over a short sliding
  // window (5 s by default) plus the busiest 1 s bucket inside it, so a rage
  // burst shows its real speed. Pure over the send timestamps, no network.
  function stormRate(times, now, options) {
    const opts = options || {};
    const end = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    const windowMs = Math.max(1000, Math.min(30000, Number(opts.windowMs) || 5000));
    const marks = (Array.isArray(times) ? times : [])
      .map(Number)
      .filter((t) => Number.isFinite(t) && t <= end && t > end - windowMs)
      .sort((a, b) => a - b);
    if (!marks.length) return { count: 0, perSec: 0, peak: 0, windowMs, text: '' };
    const spanMs = Math.max(1000, Math.min(windowMs, end - marks[0]));
    const perSec = Math.round((marks.length / (spanMs / 1000)) * 10) / 10;
    let peak = 0;
    for (let i = 0; i < marks.length; i += 1) {
      let j = i;
      while (j < marks.length && marks[j] - marks[i] < 1000) j += 1;
      if (j - i > peak) peak = j - i;
    }
    const windowSec = Math.round(windowMs / 1000);
    const text = 'storm ' + perSec.toFixed(1) + ' msg/s · peak ' + peak + '/s · ' + marks.length + ' in ' + windowSec + 's';
    return { count: marks.length, perSec, peak, windowMs, text };
  }

  // Round 93: pacing summary for a whole run: every send timestamp of the run
  // (the panel keeps a bounded list), the average per second over the time
  // they span, the busiest 1 s bucket and the total count. Pure, no network.
  function pacingSummary(times, now, options) {
    const opts = options || {};
    const end = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    const marks = (Array.isArray(times) ? times : [])
      .map(Number)
      .filter((t) => Number.isFinite(t) && t <= end)
      .sort((a, b) => a - b);
    if (!marks.length) return { count: 0, perSec: 0, peak: 0, spanMs: 0, text: '' };
    const spanMs = Math.max(1000, marks[marks.length - 1] - marks[0]);
    const perSec = Math.round((marks.length / (spanMs / 1000)) * 10) / 10;
    let peak = 0;
    for (let i = 0; i < marks.length; i += 1) {
      let j = i;
      while (j < marks.length && marks[j] - marks[i] < 1000) j += 1;
      if (j - i > peak) peak = j - i;
    }
    const text = 'pacing ' + perSec.toFixed(1) + ' msg/s avg · peak ' + peak + '/s · ' + marks.length + ' sent';
    return { count: marks.length, perSec, peak, spanMs, text };
  }

  // Keep only the recent sends. Two windows of history let the 60 second
  // meter stay correct after a reload without growing local storage.
  function trimSendTimes(times, now, keepMs) {
    const end = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    const span = Math.max(60000, Math.min(600000, Number(keepMs) || 120000));
    const start = end - span;
    return (Array.isArray(times) ? times : [])
      .map((time) => Number(time))
      .filter((time) => Number.isFinite(time) && time > start && time <= end)
      .slice(-600);
  }

  // A trailing rate: number of real sends in the window, divided by the time
  // they span. A short burst uses minSpanMs so the first two sends do not
  // show an absurd number. The window length is part of the result.
  function windowRate(times, now, options) {
    const opts = options || {};
    const end = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    const windowMs = Math.max(10000, Math.min(300000, Number(opts.windowMs) || 60000));
    const minSpan = Math.max(1000, Math.min(windowMs, Number(opts.minSpanMs) || 3000));
    const start = end - windowMs;
    const clean = (Array.isArray(times) ? times : [])
      .map((time) => Number(time))
      .filter((time) => Number.isFinite(time) && time > start && time <= end)
      .sort((a, b) => a - b);
    const count = clean.length;
    if (!count) return { count: 0, rate: 0, spanMs: 0, windowMs };
    const span = Math.max(minSpan, Math.min(windowMs, end - clean[0]));
    return {
      count,
      rate: Math.round((count * 60000) / span),
      spanMs: span,
      windowMs,
    };
  }

  // Round 100: wall-clock finish estimate for the run monitor. Given the
  // remaining seconds and "now", it returns `ends 21:04` in local time (or
  // `ends tomorrow 00:12` when the run crosses midnight). Zero, negative or
  // junk seconds return '' so the monitor never prints a fake clock.
  function finishClock(seconds, nowMs) {
    const s = Number(seconds);
    if (!Number.isFinite(s) || s <= 0) return '';
    const base = Number.isFinite(Number(nowMs)) && Number(nowMs) > 0 ? Number(nowMs) : Date.now();
    const end = new Date(base + Math.round(s) * 1000);
    const hh = String(end.getHours()).padStart(2, '0');
    const mm = String(end.getMinutes()).padStart(2, '0');
    const sameDay = end.toDateString() === new Date(base).toDateString();
    return 'ends ' + (sameDay ? '' : 'tomorrow ') + hh + ':' + mm;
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

  // Round 112: short file size text for the attachment list.
  function formatBytes(bytes) {
    const n = Math.max(0, Number(bytes) || 0);
    if (n < 1024) return Math.round(n) + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1).replace(/\.0$/, '') + ' KB';
    return (n / (1024 * 1024)).toFixed(1).replace(/\.0$/, '') + ' MB';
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

  // Clock label for a projected finish: HH:MM, with `tomorrow` or the date
  // when the plan lands on another day.
  function clockText(ms, base) {
    const target = Number(ms);
    if (!Number.isFinite(target) || target <= 0) return '';
    const day = new Date(target);
    const origin = new Date(Number.isFinite(Number(base)) ? Number(base) : Date.now());
    const pad = (n) => String(n).padStart(2, '0');
    const hm = pad(day.getHours()) + ':' + pad(day.getMinutes());
    const startDay = new Date(origin.getFullYear(), origin.getMonth(), origin.getDate());
    const endDay = new Date(day.getFullYear(), day.getMonth(), day.getDate());
    const days = Math.round((endDay - startDay) / 86400000);
    if (days === 1) return 'tomorrow ' + hm;
    if (days > 1) return pad(day.getMonth() + 1) + '-' + pad(day.getDate()) + ' ' + hm;
    return hm;
  }

  function runwayPlan(config, count, now) {
    const cfg = normalizeConfig(config);
    const plan = sendSchedule(cfg, count, now);
    if (!plan.sends) {
      return {
        sends: 0,
        ticks: [],
        breaks: 0,
        totalSeconds: 0,
        heldSeconds: 0,
        finishAt: 0,
        finishText: '',
        label: 'Queue a message.',
        detail: 'The runway uses the current queue and timing.',
      };
    }
    const base = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    const range = windowRange(cfg.windowFrom, cfg.windowTo);
    const finishText = clockText(plan.finishAt, base);
    return {
      sends: plan.sends,
      ticks: plan.ticks,
      breaks: plan.breaks,
      totalSeconds: plan.totalSeconds,
      heldSeconds: plan.heldSeconds,
      finishAt: plan.finishAt,
      finishText,
      label: plan.sends + (plan.sends === 1 ? ' send' : ' sends') + ' · ~' + formatDuration(plan.totalSeconds)
        + (plan.breaks ? ' · ' + plan.breaks + ' break' + (plan.breaks === 1 ? '' : 's') : '')
        + (plan.heldSeconds ? ' · hold ' + formatDuration(plan.heldSeconds) : ''),
      detail: (cfg.paceMode === 'rage'
        ? 'Rage mode sends back to back and waits only for a 429'
        : 'Plan with a ' + cfg.legitDelay + 's legit delay' + (cfg.jitter ? ' ±' + cfg.jitter + '%' : ''))
        + (cfg.paceMode !== 'rage' && cfg.typing ? ' and a typing pause' : '')
        + (plan.breaks ? '; ' + (cfg.breakEvery === 1 ? 'a break after every send' : 'a break after every ' + cfg.breakEvery + ' sends') : '')
        + (range ? '; sends only ' + range.from + '–' + range.to + (plan.heldSeconds ? ', held ' + formatDuration(plan.heldSeconds) + ' outside the window' : '') : '')
        + '. Ends ~' + finishText + '.',
    };
  }

  function paceStats(times, now, windowMs) {
    const end = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    const span = Math.max(10000, Math.min(120000, Number(windowMs) || 60000));
    const bucketCount = 12;
    const bucketMs = span / bucketCount;
    const start = end - span;
    const clean = (Array.isArray(times) ? times : [])
      .map((time) => Number(time))
      .filter((time) => Number.isFinite(time) && time > start && time <= end);
    const buckets = Array.from({ length: bucketCount }, (_, index) => ({
      from: Math.round(start + index * bucketMs),
      count: 0,
    }));
    for (const time of clean) {
      const at = Math.min(bucketCount - 1, Math.max(0, Math.floor((time - start) / bucketMs)));
      buckets[at].count += 1;
    }
    const count = clean.length;
    const peak = buckets.reduce((most, bucket) => Math.max(most, bucket.count), 0);
    const cap = 20;
    const level = count >= cap ? 'high' : count >= 10 ? 'warn' : 'ok';
    return {
      count,
      peak,
      buckets,
      span,
      cap,
      level,
      label: count
        ? count + ' in the last ' + Math.round(span / 1000) + 's'
        : 'No sends in the last ' + Math.round(span / 1000) + 's.',
      detail: count
        ? 'Soft cap ' + cap + ' per minute. ' + (level === 'high' ? 'Slow the queue down.' : 'Pace is under the cap.')
        : 'The last minute is clear. The soft cap is ' + cap + ' per minute.',
    };
  }

  function planPeak(config, count) {
    const plan = runwayPlan(config, count);
    const times = plan.ticks.map((tick) => tick.at);
    // Sliding window: each index advances at most once, so a 500-send plan
    // costs O(n) instead of rescanning the rest of the list per send.
    let peak = 0;
    let start = 0;
    for (let end = 0; end < times.length; end += 1) {
      while (times[end] - times[start] >= 60) start += 1;
      const inWindow = end - start + 1;
      if (inWindow > peak) peak = inWindow;
    }
    return { peak, sends: plan.sends, totalSeconds: plan.totalSeconds };
  }

  // The run budget is the pre-flight check: the queue size, the run limit and
  // the busiest planned minute. A limit of 0 means no limit.
  function runBudget(config, count) {
    const cfg = config || {};
    const total = Math.max(0, Math.round(Number(count) || 0));
    const limit = Math.max(0, Math.round(Number(cfg.maxSends) || 0));
    const plan = planPeak(cfg, total);
    const over = limit > 0 && total > limit;
    const hot = plan.peak >= 20;
    const state = !total ? 'empty' : over ? 'over' : hot ? 'hot' : 'fits';
    const label = state === 'empty' ? 'no queue' : state === 'over' ? 'over limit' : state === 'hot' ? 'hot pace' : 'fits';
    return {
      count: total,
      limit,
      peak: plan.peak,
      state,
      label,
      limitLabel: limit > 0 ? String(limit) : 'no limit',
      detail: total
        ? total + ' queued · ' + (limit > 0 ? 'limit ' + limit : 'no run limit') + ' · peak ' + plan.peak + '/min'
        : 'Queue a message to see the plan.',
    };
  }

  // The run receipt is the visible end state of a run. It carries counts,
  // timing, mode and the channel label. It never carries the token.
  // Round 91: per-channel sent tally. The map is label -> count; the text is
  // `by channel: #general 12 · #other 3`, busiest first, labels sorted on ties.
  function channelTally(map) {
    const src = map && typeof map === 'object' ? map : {};
    const rows = Object.keys(src)
      .map((key) => ({ label: normalizeText(key) || 'channel', count: Math.max(0, Math.round(Number(src[key]) || 0)) }))
      .filter((row) => row.count > 0)
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
    if (!rows.length) return '';
    const shown = rows.slice(0, 4).map((row) => row.label + ' ' + row.count).join(' · ');
    return 'by channel: ' + shown + (rows.length > 4 ? ' · +' + (rows.length - 4) + ' more' : '');
  }

  // Round 94: error breakdown for the run receipt. The map is label -> count
  // (`429`, `5xx`, `403`, `401`, `network`, `other`); the text is
  // `errors: 429 ×3 · 5xx ×1`, busiest first, labels sorted on ties.
  function errorTally(map) {
    const src = map && typeof map === 'object' ? map : {};
    const rows = Object.keys(src)
      .map((key) => ({ label: normalizeText(key) || 'other', count: Math.max(0, Math.round(Number(src[key]) || 0)) }))
      .filter((row) => row.count > 0)
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
    if (!rows.length) return '';
    return 'errors: ' + rows.map((row) => row.label + ' ×' + row.count).join(' · ');
  }

  // Round 95: one line for the Discord rate-limit bucket, read from the
  // response headers (limit / remaining / reset-after) with the time the reply
  // arrived. `bucket 4/5 · resets 0.4s`, `bucket empty · resets 5.0s`, or
  // `bucket 5/5 · ready` once the window has passed. No info gives ''.
  function rateLine(info, now) {
    if (!info || typeof info !== 'object') return '';
    const limit = Math.max(1, Math.round(Number(info.limit) || 1));
    const remaining = Math.max(0, Math.min(limit, Math.round(Number(info.remaining) || 0)));
    const resetAfter = Math.max(0, Number(info.resetAfter) || 0);
    const at = Number(info.at) || 0;
    const left = at > 0 ? Math.max(0, resetAfter - Math.max(0, (Number(now) || at) - at) / 1000) : resetAfter;
    if (info.global) {
      if (left <= 0) return 'global limit · ready';
      const wait = (left >= 10 ? Math.ceil(left) : Math.round(left * 10) / 10).toFixed(1);
      return 'global limit · resets ' + wait + 's';
    }
    if (left <= 0) return 'bucket ' + remaining + '/' + limit + ' · ready';
    const secs = (left >= 10 ? Math.ceil(left) : Math.round(left * 10) / 10).toFixed(1);
    if (remaining <= 0) return 'bucket empty · resets ' + secs + 's';
    return 'bucket ' + remaining + '/' + limit + ' · resets ' + secs + 's';
  }

  // Round 109: how long to hold the next send so an empty bucket resets first.
  // Discord sends X-RateLimit-Remaining and X-RateLimit-Reset-After on every
  // reply. When remaining is 0 the next send waits until the reset plus a
  // small margin. A bucket with remaining > 0 or a reset already passed waits
  // 0. A missing or broken bucket also waits 0.
  const BUCKET_MARGIN_MS = 100;
  function bucketWaitMs(info, now) {
    if (!info || typeof info !== 'object') return 0;
    const remaining = Number(info.remaining);
    if (!Number.isFinite(remaining) || remaining > 0) return 0;
    const resetAfter = Math.max(0, Number(info.resetAfter) || 0);
    if (!resetAfter) return 0;
    const at = Number(info.at) || 0;
    const elapsed = at > 0 ? Math.max(0, (Number(now) || at) - at) / 1000 : 0;
    const left = resetAfter - elapsed;
    if (left <= 0) return 0;
    return Math.ceil(left * 1000) + BUCKET_MARGIN_MS;
  }

  // Local date and time for the panel and the receipt: YYYY-MM-DD HH:MM:SS.
  // CSV and JSON keep ISO so scripts read one fixed format.
  function localStamp(ms) {
    const date = new Date(Number(ms) || Date.now());
    const pad = (n) => String(n).padStart(2, '0');
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
      + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes()) + ':' + pad(date.getSeconds());
  }

  function runReceipt(input) {
    const data = input && typeof input === 'object' ? input : {};
    const sent = Math.max(0, Math.round(Number(data.sent) || 0));
    const failed = Math.max(0, Math.round(Number(data.failed) || 0));
    const startedAt = Number(data.startedAt) || 0;
    const endedAt = Number(data.endedAt) || 0;
    const elapsedMs = startedAt > 0 && endedAt > startedAt ? endedAt - startedAt : 0;
    const seconds = Math.round(elapsedMs / 1000);
    const outcome = ['done', 'stopped', 'error'].includes(data.outcome)
      ? data.outcome
      : failed ? 'error' : 'done';
    const label = outcome === 'error' ? 'Error' : outcome === 'stopped' ? 'Stopped' : 'Complete';
    const dryRun = data.dryRun !== false;
    const paceMode = data.paceMode === 'rage' ? 'rage' : 'legit';
    const deleteAfter = Math.max(0, Math.round(Number(data.deleteAfter) || 0));
    const attachments = Math.max(0, Math.round(Number(data.attachments) || 0));
    const pollAnswers = Math.max(0, Math.round(Number(data.pollAnswers) || 0));
    const embedTitle = normalizeText(data.embedTitle);
    const embed = Boolean(data.embed) || Boolean(embedTitle);
    const buttons = Math.max(0, Math.round(Number(data.buttons) || 0));
    const stickers = Math.max(0, Math.round(Number(data.stickers) || 0));
    const themeColors = Math.max(0, Math.round(Number(data.themeColors) || 0));
    const theme = themeColors > 0 || Boolean(data.theme);
    const card = Boolean(data.card);
    const cardSpoiler = Boolean(data.cardSpoiler);
    const pinned = Math.max(0, Math.round(Number(data.pinned) || 0));
    const channel = normalizeText(data.channel) || 'No channel';
    const reason = normalizeText(data.reason)
      || (outcome === 'error' ? 'The run stopped with an error.' : outcome === 'stopped' ? 'You stopped the run.' : 'The run finished.');
    const rate = sent && seconds ? Math.round((sent * 60) / seconds) : 0;
    const pacing = pacingSummary(data.sendTimes, endedAt || Date.now());
    const errors = errorTally(data.errors);
    const hasRun = sent > 0 || failed > 0 || outcome === 'error';
    const when = localStamp(endedAt || Date.now());
    const stats = [
      { label: 'SENT', value: String(sent) },
      { label: 'FAILED', value: String(failed) },
      { label: 'AVG', value: rate ? rate + '/min' : '—' },
      { label: 'ELAPSED', value: formatDuration(seconds) },
    ];
    const summary = sent > 0 || failed > 0
      ? sent + ' sent · ' + failed + ' failed · ' + formatDuration(seconds)
      : 'No sends recorded.';
    const text = [
      'Discord Spammer run receipt',
      'Channel: ' + channel,
      'Mode: ' + (dryRun ? 'dry run' : 'live send') + ' · ' + paceMode,
      ...(deleteAfter ? ['Delete after: ' + deleteAfter + ' s'] : []),
      ...(attachments ? ['Attachments: ' + attachments + (attachments === 1 ? ' file' : ' files')] : []),
      ...(pollAnswers ? ['Poll: ' + pollAnswers + (pollAnswers === 1 ? ' answer' : ' answers')] : []),
      ...(embed ? ['Embed: ' + (embedTitle || '1')] : []),
      ...(buttons ? ['Buttons: ' + buttons + (buttons === 1 ? ' link button' : ' link buttons')] : []),
      ...(stickers ? ['Stickers: ' + stickers + (stickers === 1 ? ' sticker' : ' stickers')] : []),
      ...(theme ? ['Theme: ' + themeColors + (themeColors === 1 ? ' color' : ' colors')] : []),
      ...(card ? ['Card: ' + (cardSpoiler ? 'spoiler' : 'yes')] : []),
      ...(pinned ? ['Pinned: ' + pinned + (pinned === 1 ? ' message' : ' messages')] : []),
      'Sent: ' + sent,
      'Failed: ' + failed,
      'Elapsed: ' + formatDuration(seconds),
      'Average: ' + (rate ? rate + ' per minute' : 'not enough data'),
      'Result: ' + reason,
      ...(channelTally(data.channels) ? ['By channel: ' + channelTally(data.channels).replace(/^by channel: /, '')] : []),
      ...(pacing.text ? ['Pacing: ' + pacing.text.replace(/^pacing /, '')] : []),
      ...(errors ? ['Errors: ' + errors.replace(/^errors: /, '')] : []),
      'Finished: ' + when,
      'Version: ' + String(data.version || ''),
      'Token: not included',
    ].join('\n');
    return {
      hasRun,
      outcome,
      label,
      summary,
      sent,
      failed,
      elapsedSeconds: seconds,
      rate,
      channel,
      dryRun,
      paceMode,
      deleteAfter,
      attachments,
      pollAnswers,
      embed,
      embedTitle,
      buttons,
      stickers,
      theme,
      themeColors,
      card,
      cardSpoiler,
      pinned,
      reason,
      channels: channelTally(data.channels),
      pacing: pacing.text,
      errors,
      stats,
      text,
    };
  }

  // The panel keeps the last few runs so a reload does not erase what the bot
  // did. One entry is the receipt without the free text; it never carries the
  // token and it is trimmed here, not in the panel.
  const HISTORY_MAX = 5;

  function historyEntry(receipt) {
    const data = receipt && typeof receipt === 'object' ? receipt : {};
    const sent = Math.max(0, Math.round(Number(data.sent) || 0));
    const failed = Math.max(0, Math.round(Number(data.failed) || 0));
    const outcome = ['done', 'stopped', 'error'].includes(data.outcome)
      ? data.outcome
      : failed ? 'error' : 'done';
    const at = Number(data.endedAt) || Number(data.at) || 0;
    return {
      at: Number.isFinite(at) && at > 0 ? Math.round(at) : 0,
      sent,
      failed,
      outcome,
      label: outcome === 'error' ? 'Error' : outcome === 'stopped' ? 'Stopped' : 'Complete',
      dryRun: data.dryRun !== false,
    };
  }

  // Newest first, bad rows dropped, length capped. A corrupted saved list can
  // never grow the panel or hide the newest run.
  // Lines that failed in a run, ready to put back in the composer: empty rows
  // dropped, each line once, the same 50-line and 2000-char limits as the queue.
  function retryQueue(list, limit) {
    const max = Math.max(1, Math.min(50, Math.round(Number(limit) || 50)));
    const out = [];
    for (const item of Array.isArray(list) ? list : []) {
      const text = String(item == null ? '' : item);
      if (!text.trim() || text.length > 2000) continue;
      if (out.includes(text)) continue;
      if (out.length >= max) break;
      out.push(text);
    }
    return out;
  }

  function pushHistory(history, entry, max) {
    const limit = Math.max(1, Math.min(HISTORY_MAX, Math.round(Number(max) || HISTORY_MAX)));
    const saved = (Array.isArray(history) ? history : [])
      .map((row) => historyEntry(row))
      .filter((row) => row.at > 0);
    const next = historyEntry(entry);
    if (next.at > 0) saved.unshift(next);
    return saved.slice(0, limit);
  }

  // One line per run, in the panel voice: `3 sent · 0 failed · dry run · 14:02`.
  function historyLine(entry) {
    const row = historyEntry(entry);
    if (!row.at) return '';
    const time = new Date(row.at).toTimeString().slice(0, 5);
    const counts = row.sent + ' sent · ' + row.failed + ' failed';
    return counts + ' · ' + (row.dryRun ? 'dry run' : 'live') + ' · ' + time;
  }

  // Extra copies of a line are easy to miss in a long paste. A repeat is a
  // real risk: the same message leaves twice. This reads parsed text only.
  function duplicateLines(messages) {
    const list = (Array.isArray(messages) ? messages : [])
      .filter((line) => typeof line === 'string' && line.length > 0);
    const seen = new Map();
    let count = 0;
    let first = 0;
    let firstOf = 0;
    list.forEach((line, at) => {
      if (seen.has(line)) {
        count += 1;
        if (!first) { first = at + 1; firstOf = seen.get(line); }
      } else {
        seen.set(line, at + 1);
      }
    });
    return {
      count,
      first,
      firstOf,
      label: count ? count + (count === 1 ? ' repeat' : ' repeats') : 'no repeats',
      detail: count ? 'Line ' + first + ' repeats line ' + firstOf + '.' : 'Every line is different.',
    };
  }

  // Discord slowmode is `rate_limit_per_user` on the channel object: 0 is off,
  // Discord caps it at 6 hours. The value is rounded and clamped so a bad
  // payload cannot store a wild number.
  function slowmodeSeconds(value) {
    const n = Math.round(Number(value) || 0);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.min(LIMITS.slowmodeMax, n);
  }

  // A Legit run that sends faster than the channel slowmode will meet 429s.
  // Rage waits on retry_after, so only Legit gets a warning. An empty string
  // means the timing is fine.
  function slowmodeWarning(slowmode, config) {
    const secs = slowmodeSeconds(slowmode);
    const cfg = config || {};
    if (!secs || cfg.paceMode === 'rage') return '';
    const delay = Math.max(1, Math.round(Number(cfg.legitDelay) || 0));
    if (delay >= secs) return '';
    return 'Slowmode is ' + secs + ' s; legit delay is ' + delay + ' s.';
  }

  // One click for a Legit delay that is shorter than the checked slowmode:
  // the target is the slowmode capped at maxLegitDelay. 0 means there is no
  // useful change (Rage, no slowmode, already slow enough or at the cap).
  function slowmodeMatch(slowmode, config) {
    const secs = slowmodeSeconds(slowmode);
    const cfg = config || {};
    if (!secs || cfg.paceMode === 'rage') return 0;
    const delay = Math.max(1, Math.round(Number(cfg.legitDelay) || 0));
    if (delay >= secs) return 0;
    const target = Math.min(secs, LIMITS.maxLegitDelay);
    return target > delay ? target : 0;
  }

  // One-click fixes for the notes the preflight already shows. It reads the
  // report and the same config/channel data, adds no request or storage key,
  // and names only fixes that can change something right now.
  function preflightFixes(config, report, data) {
    const cfg = config || {};
    const info = data || {};
    const r = report || {};
    const fixes = [];
    const dupes = Math.max(0, Math.round(Number(r.duplicates) || 0));
    if (dupes > 0) fixes.push({ id: 'dedupe', label: 'drop duplicates · ' + dupes });
    const long = Math.max(0, Math.round(Number(r.long) || 0));
    if (long > 0) fixes.push({ id: 'long', label: 'drop long · ' + long });
    const slow = slowmodeSeconds(info.slowmode);
    const target = slowmodeMatch(slow, cfg);
    if (r.slowShort && target > 0) fixes.push({ id: 'slowmode', label: 'match slowmode · ' + target + 's', seconds: target });
    return fixes;
  }

  // The next line that will send. It shows the text, its length and the
  // repeat pass, so the reader can check the paste before Start. It reads
  // saved queue data and never touches the token.
  // With a built queue it reads the real queue slot, so shuffle, random and
  // failed or skipped lines all show the true next line. Without one it keeps
  // the simple sent-count preview.
  function nextUp(input) {
    const data = input && typeof input === 'object' ? input : {};
    const messages = (Array.isArray(data.messages) ? data.messages : [])
      .filter((line) => typeof line === 'string' && line.length > 0);
    const sent = Math.max(0, Math.round(Number(data.sent) || 0));
    const repeat = Math.max(0, Math.round(Number(data.repeat) || 0));
    const limit = Math.max(0, Math.round(Number(data.limit) || 0));
    const queue = (Array.isArray(data.queue) ? data.queue : [])
      .filter((item) => item && typeof item.text === 'string' && item.text.length > 0);
    const useQueue = queue.length > 0;
    const count = useQueue ? Math.max(1, messages.length || queue.length) : messages.length;
    if (!useQueue && !messages.length) {
      return { hasNext: false, text: '', chars: 0, index: 0, count: 0, pass: 0, passTotal: repeat, passLabel: '-', label: 'no next message', detail: 'Add one message per line in Compose.' };
    }
    if (limit > 0 && sent >= limit) {
      return { hasNext: false, text: '', chars: 0, index: 0, count, pass: 0, passTotal: repeat, passLabel: '-', label: 'run limit reached', detail: 'Raise the run limit or start again.' };
    }
    const at = useQueue ? Math.max(0, Math.round(Number(data.index) || 0)) : sent;
    if (useQueue && at >= queue.length) {
      return { hasNext: false, text: '', chars: 0, index: 0, count, pass: 0, passTotal: repeat, passLabel: '-', label: 'queue done', detail: 'The queue is finished. Start again to send more.' };
    }
    const item = useQueue ? queue[at] : null;
    const row = item && Number.isFinite(item.line)
      ? Math.max(0, Math.round(item.line))
      : at % Math.max(1, messages.length || count);
    const pass = item && Number.isFinite(item.cycle)
      ? Math.max(0, Math.round(item.cycle)) + 1
      : Math.floor(at / Math.max(1, messages.length || count)) + 1;
    const text = item ? item.text : messages[row % messages.length];
    const lineIndex = messages.length ? row % messages.length : row;
    const passLabel = repeat > 0 ? pass + '/' + repeat : String(pass);
    return {
      hasNext: true,
      text,
      chars: text.length,
      index: lineIndex + 1,
      count,
      pass,
      passTotal: repeat,
      passLabel,
      label: text.length + ' chars · line ' + (lineIndex + 1) + '/' + count + ' · pass ' + passLabel,
      detail: 'Next line in the queue.',
    };
  }

  // A nonce for one send: the run id plus the queue index, 25 chars max.
  // Discord returns the first message when the same nonce is sent again, so a
  // retry of the same line cannot post twice.
  function sendNonce(runId, index) {
    const base = String(runId == null ? '' : runId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 12) || 'run';
    const n = Math.max(0, Math.round(Number(index) || 0)).toString(36);
    return ('ds' + base + '-' + n).slice(0, 25);
  }

  // A pasted value is cleaned before it enters a field. A channel ID keeps
  // digits only. A token keeps its characters and loses whitespace. A message
  // keeps its line breaks and uses one newline style.
  function cleanPaste(kind, text) {
    const raw = String(text == null ? '' : text).replace(/\r\n?/g, '\n');
    if (kind === 'channel') return raw.replace(/\D+/g, '');
    // A paste of several channel IDs keeps its separators; words around the
    // numbers become spaces so two IDs glued by text never merge into one.
    if (kind === 'channels') return raw.replace(/[^\d,\s;]+/g, ' ');
    if (kind === 'token') return raw.replace(/\s+/g, '');
    return raw;
  }

  // The panel stays editable while a run is in progress, so the loop must keep
  // the settings it started with: turning dry run off mid-run used to start
  // sending for real. The messages array needs its own freeze because
  // Object.freeze only locks the top level.
  function snapshotConfig(raw) {
    const cfg = normalizeConfig(raw);
    // Rage carries no per-run limit into the send loop: the run sends the
    // whole queue (or until Stop / the 2000 endless safety ceiling).
    const maxSends = limitsFor(cfg.paceMode).unlimited ? Number.POSITIVE_INFINITY : cfg.maxSends;
    return Object.freeze({ ...cfg, maxSends, messages: Object.freeze(cfg.messages.slice()) });
  }

  const UPDATE_URL = 'https://github.com/ezurinho/discord-spammer/releases/latest/download/discord-spammer.meta.js';
  const CHANGELOG_URL = 'https://raw.githubusercontent.com/ezurinho/discord-spammer/main/CHANGELOG.md';
  // A reload inside five minutes reuses the last answer. The 30-minute watch
  // still asks GitHub, so a new release shows up without a reload.
  const UPDATE_TTL = 5 * 60 * 1000;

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

  // The update bar names what changed instead of only a version. The changelog
  // is the first heading and its bullet list, kept short.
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
        if (out.length >= 2) break;
      } else if (out.length) {
        break;
      }
    }
    return out.join(' · ').slice(0, 160);
  }

  // The update bar offers one version, so the note must be that version's
  // entry, not the newest heading in the file. A missing heading falls back to
  // the top entry: an old release without notes still says something.
  function changelogForVersion(text, version) {
    const wanted = String(version == null ? '' : version).trim().replace(/^v/i, '');
    if (!wanted) return changelogFromText(text);
    const lines = String(text == null ? '' : text).replace(/\r\n/g, '\n').split('\n');
    let at = -1;
    for (let i = 0; i < lines.length; i += 1) {
      const heading = /^#{1,3}\s+v?(\d+(?:\.\d+)*)\b/.exec(lines[i].trim());
      if (heading && heading[1] === wanted) {
        at = i;
        break;
      }
    }
    if (at < 0) return changelogFromText(text);
    const out = [];
    for (let i = at + 1; i < lines.length; i += 1) {
      const trimmed = lines[i].trim();
      if (!trimmed) continue;
      if (trimmed.startsWith('#')) break;
      if (/^[-*]\s+/.test(trimmed)) {
        out.push(trimmed.replace(/^[-*]\s+/, '').replace(/\*\*/g, '').replace(/`/g, ''));
        if (out.length >= 2) break;
      } else if (out.length) {
        break;
      }
    }
    if (!out.length) return changelogFromText(text);
    return out.join(' · ').slice(0, 160);
  }

  function freshUpdate(record, now, ttl) {
    if (!record || typeof record !== 'object') return false;
    if (!Number.isFinite(record.checkedAt)) return false;
    const age = Number(now) - record.checkedAt;
    return age >= 0 && age < (ttl == null ? UPDATE_TTL : ttl);
  }

  // The last good update answer lives in localStorage so a reload paints the
  // bar at once and a short burst of reloads does not call GitHub again. Only
  // the fields the bar needs are kept; junk or a bad version is no cache.
  function parseUpdateCache(text) {
    let data = null;
    try {
      data = typeof text === 'string' ? JSON.parse(text) : text;
    } catch (_) {
      return null;
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    if (!parseVersion(data.latest)) return null;
    const checkedAt = Number(data.checkedAt);
    if (!Number.isFinite(checkedAt) || checkedAt <= 0) return null;
    const clean = (value, max) => String(value == null ? '' : value).slice(0, max);
    return {
      checkedAt,
      via: clean(data.via, 12),
      latest: clean(data.latest, 24),
      newer: Boolean(data.newer),
      notes: clean(data.notes, 200),
      digest: clean(data.digest, 80),
      sumsUrl: clean(data.sumsUrl, 300),
      downloadURL: clean(data.downloadURL, 300),
      url: clean(data.url, 300),
      tag: clean(data.tag, 40),
      releaseUrl: clean(data.releaseUrl, 300),
    };
  }

  function updateCacheRecord(result, now) {
    if (!result || typeof result !== 'object' || !result.ok) return null;
    if (!parseVersion(result.latest)) return null;
    const clean = (value, max) => String(value == null ? '' : value).slice(0, max);
    return {
      checkedAt: Number.isFinite(Number(now)) ? Number(now) : Date.now(),
      via: clean(result.via, 12),
      latest: clean(result.latest, 24),
      newer: Boolean(result.newer),
      notes: clean(result.notes, 200),
      digest: clean(result.digest, 80),
      sumsUrl: clean(result.sumsUrl, 300),
      downloadURL: clean(result.downloadURL, 300),
      url: clean(result.url, 300),
      tag: clean(result.tag, 40),
      releaseUrl: clean(result.releaseUrl, 300),
    };
  }

  function channelFromPath(pathname) {
    const parts = String(pathname || '').split('/').filter(Boolean);
    if (parts[0] !== 'channels' || parts.length < 3) return null;
    return { scope: parts[1], channel: parts[2], direct: parts[1] === '@me' };
  }

  function isDiscordHost(host) {
    return /(^|\.)discord\.com$/i.test(String(host || ''));
  }

  const LOG_FILTERS = ['all', 'sent', 'failed', 'info'];

  function logBucket(kind) {
    if (kind === 'ok') return 'sent';
    if (kind === 'err' || kind === 'warn') return 'failed';
    return 'info';
  }

  // Keeps the entries that match a log filter. An unknown filter acts like
  // 'all' so a saved value from another version cannot hide the log.
  function filterLog(entries, filter) {
    const rows = Array.isArray(entries) ? entries : [];
    if (!LOG_FILTERS.includes(filter) || filter === 'all') return rows.slice();
    return rows.filter((entry) => entry && logBucket(entry.kind) === filter);
  }

  // A small CSV of the runs kept in this browser for a spreadsheet. Only the
  // stored receipt columns leave; the token never exists in a history row.
  function historyCsv(history) {
    const rows = (Array.isArray(history) ? history : [])
      .map((row) => historyEntry(row))
      .filter((row) => row.at > 0);
    const cell = (value) => {
      const text = String(value == null ? '' : value);
      return /[",\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
    };
    const head = 'finished_at,outcome,sent,failed,mode';
    if (!rows.length) return head + '\n';
    const lines = rows.map((row) => [
      new Date(row.at).toISOString(),
      row.outcome,
      row.sent,
      row.failed,
      row.dryRun ? 'dry run' : 'live',
    ].map(cell).join(','));
    return head + '\n' + lines.join('\n') + '\n';
  }

  // Round 96: the same saved runs as JSON for scripts and bug reports: a
  // pretty array, newest first, same trim and drop rules as the CSV. The token
  // never exists in a history row, so it can never appear here either.
  function historyJson(history) {
    const rows = (Array.isArray(history) ? history : [])
      .map((row) => historyEntry(row))
      .filter((row) => row.at > 0)
      .map((row) => ({
        finished_at: new Date(row.at).toISOString(),
        outcome: row.outcome,
        sent: row.sent,
        failed: row.failed,
        mode: row.dryRun ? 'dry run' : 'live',
      }));
    return JSON.stringify(rows, null, 2) + '\n';
  }

  // Counts over the saved run list. It only reads stored receipt rows, so the
  // token can never appear here.
  function historyStats(history) {
    const rows = (Array.isArray(history) ? history : [])
      .map((row) => historyEntry(row))
      .filter((row) => row.at > 0);
    const stats = {
      runs: rows.length, sent: 0, failed: 0, done: 0, stopped: 0, error: 0,
      dry: 0, live: 0, label: 'no runs yet',
    };
    for (const row of rows) {
      stats.sent += row.sent;
      stats.failed += row.failed;
      stats[row.outcome] += 1;
      if (row.dryRun) stats.dry += 1; else stats.live += 1;
    }
    if (rows.length) {
      const parts = [
        rows.length + (rows.length === 1 ? ' run' : ' runs'),
        stats.sent + ' sent',
        stats.failed + ' failed',
      ];
      if (stats.done) parts.push(stats.done + ' done');
      if (stats.stopped) parts.push(stats.stopped + ' stopped');
      if (stats.error) parts.push(stats.error + ' error');
      parts.push(stats.dry + ' dry', stats.live + ' live');
      stats.label = parts.join(' · ');
    }
    return stats;
  }

  // Saved drafts: a named snapshot of the composer text, kept in this browser.
  // Names are trimmed to 40 chars and dedupe by case; the text keeps its lines.
  const DRAFTS_MAX = 20;

  function cleanDraftName(value) {
    return String(value == null ? '' : value)
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 40);
  }

  function normalizeDraft(value) {
    const data = value && typeof value === 'object' ? value : {};
    const name = cleanDraftName(data.name);
    const text = String(data.text == null ? '' : data.text).replace(/\r\n?/g, '\n');
    const at = Number(data.at);
    if (!name || !text.trim()) return null;
    return {
      name,
      text,
      at: Number.isFinite(at) && at > 0 ? Math.round(at) : 0,
    };
  }

  function normalizeDrafts(list) {
    const out = [];
    const seen = new Set();
    for (const item of Array.isArray(list) ? list : []) {
      const draft = normalizeDraft(item);
      if (!draft) continue;
      const key = draft.name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(draft);
      if (out.length >= DRAFTS_MAX) break;
    }
    return out;
  }

  function saveDraft(list, name, text, at) {
    const draft = normalizeDraft({ name, text, at });
    const saved = normalizeDrafts(list);
    if (!draft) return saved;
    const key = draft.name.toLowerCase();
    return [draft].concat(saved.filter((item) => item.name.toLowerCase() !== key))
      .slice(0, DRAFTS_MAX);
  }

  function removeDraft(list, name) {
    const key = cleanDraftName(name).toLowerCase();
    return normalizeDrafts(list).filter((item) => item.name.toLowerCase() !== key);
  }

  function draftSummary(draft) {
    const row = normalizeDraft(draft);
    if (!row) return '';
    const lines = row.text.split('\n').filter((line) => line.trim()).length;
    return lines + (lines === 1 ? ' line' : ' lines') + ' · ' + row.text.length + ' chars';
  }

  // Round 86: message templates. A template is a named list of lines that can
  // fill the queue with one pick. The active template name lives in
  // config.template; saving the same name replaces it, and only the newest 30
  // stay. Local data only: no token, no network.
  const TEMPLATES_MAX = 30;
  const TEMPLATE_NAME_MAX = 32;

  function cleanTemplateName(value) {
    return String(value == null ? '' : value)
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, TEMPLATE_NAME_MAX);
  }

  function normalizeTemplate(value) {
    const data = value && typeof value === 'object' ? value : {};
    const name = cleanTemplateName(data.name);
    let lines = [];
    try {
      lines = parseMessages(Array.isArray(data.lines) ? data.lines.join('\n') : data.lines);
    } catch (_) {
      lines = [];
    }
    lines = lines.slice(0, 50);
    if (!name || !lines.length) return null;
    return { name, lines };
  }

  function normalizeTemplates(list) {
    const out = [];
    const seen = new Set();
    for (const item of Array.isArray(list) ? list : []) {
      const tpl = normalizeTemplate(item);
      if (!tpl) continue;
      const key = tpl.name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(tpl);
      if (out.length >= TEMPLATES_MAX) break;
    }
    return out;
  }

  function templateFind(templates, name) {
    const key = cleanTemplateName(name).toLowerCase();
    if (!key) return null;
    for (const tpl of normalizeTemplates(templates)) {
      if (tpl.name.toLowerCase() === key) return tpl;
    }
    return null;
  }

  function saveTemplate(templates, name, messages) {
    const tpl = normalizeTemplate({ name, lines: messages });
    const saved = normalizeTemplates(templates);
    if (!tpl) return saved;
    const key = tpl.name.toLowerCase();
    return saved.filter((item) => item.name.toLowerCase() !== key).concat([tpl]).slice(-TEMPLATES_MAX);
  }

  function removeTemplate(templates, name) {
    const key = cleanTemplateName(name).toLowerCase();
    return normalizeTemplates(templates).filter((item) => item.name.toLowerCase() !== key);
  }

  function templateLine(config) {
    const cfg = normalizeConfig(config || {});
    const tpl = cfg.template ? templateFind(cfg.templates, cfg.template) : null;
    if (!tpl) {
      return {
        active: '',
        count: cfg.templates.length,
        text: cfg.templates.length ? 'template none · ' + cfg.templates.length + ' saved' : 'template none · free text',
      };
    }
    const n = tpl.lines.length;
    return {
      active: tpl.name,
      count: cfg.templates.length,
      text: 'template ' + tpl.name + ' · ' + n + (n === 1 ? ' line' : ' lines') + ' · fills the queue',
    };
  }

  // Round 98: templates as a portable JSON file. The envelope carries a
  // version and the cleaned templates only (name + lines, same rules as the
  // saved list: no token, no network). parseTemplatesJson accepts the envelope
  // or a bare array and drops anything that is not a valid template.
  function templatesJson(templates) {
    const list = normalizeTemplates(templates).map((tpl) => ({ name: tpl.name, lines: tpl.lines.slice() }));
    return JSON.stringify({ version: 1, templates: list }, null, 2) + '\n';
  }

  function parseTemplatesJson(text) {
    let data;
    try {
      data = JSON.parse(String(text == null ? '' : text));
    } catch (_) {
      return [];
    }
    const raw = Array.isArray(data) ? data : (data && Array.isArray(data.templates) ? data.templates : []);
    return normalizeTemplates(raw);
  }

  // Pre-flight for the composer: what the saved form would do before Start.
  // It reads the worst cases into a short list of notes and never invents a
  // stat: planned sends come from buildQueue (already capped by maxSends).
  function preflight(config, info) {
    const raw = Array.isArray(config && config.messages) ? config.messages : [];
    const cfg = normalizeConfig(config || {});
    // normalizeConfig falls back to the demo messages on an empty list; the
    // preflight must read the real composer, including the empty one.
    cfg.messages = raw;
    const data = info || {};
    const now = Number.isFinite(Number(data.now)) ? Number(data.now) : Date.now();
    const board = queueBoard(cfg.messages.join('\n'));
    let sends = 0;
    const emptyInput = !raw.some((line) => String(line == null ? '' : line).trim());
    const invalid = !emptyInput && Boolean(board.error);
    if (board.count && raw.length) {
      try {
        sends = buildQueue({ ...cfg, messages: raw }).length;
      } catch (_) {
        sends = 0;
      }
    }
    const plan = runwayPlan(cfg, sends, now);
    const repeats = duplicateLines(cfg.messages);
    const mentions = cfg.messages.reduce((sum, line) => sum + massMentionCount(line), 0);
    const window = windowRange(cfg.windowFrom, cfg.windowTo);
    const inWindow = !window || inSendWindow(now, cfg.windowFrom, cfg.windowTo);
    const nextOpen = window && !inWindow ? nextWindowOpen(now, cfg.windowFrom, cfg.windowTo) : 0;
    const slow = Math.max(0, Math.round(Number(data.slowmode) || 0));
    const slowShort = slow > 0 && cfg.paceMode !== 'rage' && cfg.legitDelay < slow;
    const want = cfg.repeat === 0 ? cfg.maxSends : board.count * cfg.repeat;
    const trimmed = sends > 0 && want > sends;
    const notes = [];
    if (invalid) notes.push('queue is not valid');
    if (board.warnings) notes.push(board.warnings + (board.warnings === 1 ? ' line over 1800 chars' : ' lines over 1800 chars'));
    if (repeats.count) notes.push(repeats.count + (repeats.count === 1 ? ' repeated line' : ' repeated lines'));
    if (mentions) notes.push(mentions + ' mass mention' + (mentions === 1 ? '' : 's') + ' will be neutralized');
    if (slowShort) notes.push('slowmode ' + slow + 's is above the ' + cfg.legitDelay + 's delay');
    if (window && !inWindow && nextOpen) {
      const when = new Date(nextOpen).toTimeString().slice(0, 5);
      notes.push('held outside the window until ' + when);
    }
    if (window && inWindow && plan.heldSeconds) {
      notes.push('run holds ' + formatDuration(plan.heldSeconds) + ' outside the window');
    }
    if (trimmed) notes.push('run is capped at ' + sends + ' sends');
    const channels = Math.max(0, Math.round(Number(data.channels) || 0));
    if (channels > 1) notes.push('sends rotate over ' + channels + ' channels');
    if (cfg.deleteAfter > 0) notes.push('deletes each message after ' + cfg.deleteAfter + 's');
    if (cfg.pinMessage) notes.push('pins each message');
    if (cfg.reactWith) notes.push('adds reaction ' + cfg.reactWith);
    if (data.webhook) notes.push('sends by webhook');
    const webhookThreadName = normalizeText(data.webhookThreadName);
    if (data.webhook && webhookThreadName) notes.push('starts a forum post: ' + webhookThreadName);
    const webhookTags = Math.max(0, Math.round(Number(data.webhookTags) || 0));
    if (data.webhook && webhookTags) notes.push('applies ' + webhookTags + (webhookTags === 1 ? ' tag' : ' tags'));
    const attachments = Math.max(0, Math.round(Number(data.attachments) || 0));
    if (attachments > 0) notes.push('sends ' + attachments + (attachments === 1 ? ' attachment' : ' attachments'));
    const alts = Math.max(0, Math.round(Number(data.alts) || 0));
    if (alts > 0) notes.push(alts + (alts === 1 ? ' alt text' : ' alt texts'));
    const spoilers = Math.max(0, Math.round(Number(data.spoilers) || 0));
    if (spoilers > 0) notes.push('marks ' + spoilers + (spoilers === 1 ? ' file' : ' files') + ' as spoiler');
    const poll = data.poll && typeof data.poll === 'object' ? data.poll : null;
    const pollError = normalizeText(data.pollError);
    if (pollError) notes.push('poll: ' + pollError);
    else if (poll) {
      const pollAnswers = Array.isArray(poll.answers) ? poll.answers.length : 0;
      notes.push('sends a poll with ' + pollAnswers + (pollAnswers === 1 ? ' answer' : ' answers'));
    }
    const embed = data.embed && typeof data.embed === 'object' ? data.embed : null;
    const embedError = normalizeText(data.embedError);
    if (embedError) notes.push('embed: ' + embedError);
    else if (embed) notes.push('sends an embed');
    const buttons = Array.isArray(data.buttons) ? data.buttons : [];
    const buttonsError = normalizeText(data.buttonsError);
    if (buttonsError) notes.push('buttons: ' + buttonsError);
    else if (buttons.length) notes.push('adds ' + buttons.length + (buttons.length === 1 ? ' link button' : ' link buttons'));
    const stickers = Array.isArray(data.stickers) ? data.stickers : [];
    const stickersError = normalizeText(data.stickersError);
    if (stickersError) notes.push('stickers: ' + stickersError);
    else if (stickers.length) notes.push('sends ' + stickers.length + (stickers.length === 1 ? ' sticker' : ' stickers'));
    const theme = data.theme && typeof data.theme === 'object' ? data.theme : null;
    const themeError = normalizeText(data.themeError);
    if (themeError) notes.push('theme: ' + themeError);
    else if (theme) {
      const themeColors = Array.isArray(theme.colors) ? theme.colors.length : 0;
      notes.push('shares a theme with ' + themeColors + (themeColors === 1 ? ' color' : ' colors'));
    }
    const card = data.card && typeof data.card === 'object' ? data.card : null;
    const cardError = normalizeText(data.cardError);
    if (cardError) notes.push('card: ' + cardError);
    else if (card) {
      notes.push(card.spoiler ? 'sends a spoiler card' : 'sends a card');
      if (Array.isArray(card.collapsible) && card.collapsible.length) {
        notes.push(card.collapsible.length + (card.collapsible.length === 1 ? ' collapsible item' : ' collapsible items'));
      }
      if (Array.isArray(card.overflow) && card.overflow.length) {
        notes.push(card.overflow.length + (card.overflow.length === 1 ? ' overflow link' : ' overflow links'));
      }
      if (card.thumb) notes.push('card thumbnail ' + (CARD_THUMB_SIZE_NAMES[card.thumb.size] || 'large responsive'));
    }
    const ready = board.count > 0 && !invalid;
    const state = !ready ? 'empty' : notes.length ? 'check' : 'ready';
    const mode = cfg.dryRun ? 'Dry run' : 'Live send';
    let detail;
    if (!ready) {
      detail = invalid ? 'Fix the queue to see the run plan.' : 'Add one message to see the run plan.';
    } else {
      const parts = [mode + ' · ' + sends + (sends === 1 ? ' send' : ' sends') + ' · ~' + formatDuration(plan.totalSeconds)];
      if (window) parts.push(inWindow ? 'inside window ' + windowText(cfg.windowFrom, cfg.windowTo) : 'outside window');
      if (notes.length) parts.push(notes.join(' · '));
      else parts.push('all clear');
      detail = parts.join(' · ');
    }
    return {
      state,
      ready,
      dryRun: cfg.dryRun,
      sends,
      lines: board.count,
      chars: board.totalChars,
      duplicates: repeats.count,
      long: board.warnings,
      invalid,
      mentions,
      trimmed,
      channels,
      deleteAfter: cfg.deleteAfter,
      pinMessage: cfg.pinMessage,
      reactWith: cfg.reactWith,
      webhook: Boolean(data.webhook),
      attachments,
      alts,
      spoilers,
      poll: Boolean(poll),
      pollAnswers: poll && Array.isArray(poll.answers) ? poll.answers.length : 0,
      pollError,
      embed: Boolean(embed),
      embedTitle: embed && embed.title ? embed.title : '',
      embedError,
      buttons: buttons.length,
      buttonsError,
      stickers: stickers.length,
      stickersError,
      theme: Boolean(theme),
      themeColors: theme && Array.isArray(theme.colors) ? theme.colors.length : 0,
      themeError,
      card: Boolean(card),
      cardSpoiler: Boolean(card && card.spoiler),
      cardError,
      seconds: plan.totalSeconds,
      inWindow,
      nextOpen,
      window: window ? windowText(cfg.windowFrom, cfg.windowTo) : '',
      slowShort,
      notes,
      noteCount: notes.length,
      label: state === 'empty' ? 'no queue' : state === 'check' ? notes.length + (notes.length === 1 ? ' note' : ' notes') : 'all clear',
      detail,
    };
  }

  return {
    LIMITS,
    REPEAT_WINDOW_MS,
    normalizeStartAt,
    messageId,
    nextStartMs,
    formatCountdown,
    startDelay,
    TEMPLATES_MAX,
    TEMPLATE_NAME_MAX,
    cleanTemplateName,
    normalizeTemplate,
    normalizeTemplates,
    templateFind,
    templatesJson,
    parseTemplatesJson,
    saveTemplate,
    removeTemplate,
    templateLine,
    stopDeadline,
    stopReached,
    CHANNELS_MAX,
    channelEntry,
    pushChannel,
    channelLine,
    parseChannelList,
    targetList,
    targetAt,
    rotationText,
    removeMessage,
    moveMessage,
    messageBlocks,
    dedupeMessages,
    reverseMessages,
    shuffleMessages,
    countMatches,
    replaceMessages,
    filterQueue,
    dropLongMessages,
    splitLongMessages,
    slowmodeSeconds,
    slowmodeWarning,
    slowmodeMatch,
    parseQueueFile,
    formatQueueFile,
    repeatKey,
    isRecentRepeat,
    rememberRepeat,
    MODES,
    LOG_FILTERS,
    logBucket,
    filterLog,
    PACES,
    limitsFor,
    THEMES,
    DEFAULTS,
    normalizeConfig,
    snapshotConfig,
    parseMessages,
    queueBoard,
    isToken,
    stripMassMentions,
    massMentionCount,
    normalizeText,
    normalizePollAnswers,
    pollFromConfig,
    parseEmbedColor,
    normalizeEmbedFields,
    normalizeLinkButtons,
    normalizeCardCollapsible,
    normalizeCardOverflow,
    CARD_THUMB_SIZE_NAMES,
    parseTagIds,
    parseStickerIds,
    stickerIdsFromConfig,
    embedFromConfig,
    linkButtonsFromConfig,
    parseThemeColors,
    sharedThemeFromConfig,
    cardFromConfig,
    cleanVariableName,
    parseVariables,
    normalizeVariables,
    variablesMap,
    renderTemplate,
    renderMessage,
    expandSpintax,
    countVariants,
    VARIANT_CAP,
    windowRange,
    windowText,
    inSendWindow,
    nextWindowOpen,
    buildQueue,
    nextGap,
    gapRange,
    dryRun,
    nextSendClock,
    timeline,
    jitterDelay,
    sendSchedule,
    clockText,
    estimateSeconds,
    finishClock,
    formatDuration,
    formatBytes,
    formatLog,
    liveRate,
    stormRate,
    pacingSummary,
    trimSendTimes,
    windowRate,
    cadenceStats,
    runwayPlan,
    runReceipt,
    errorTally,
    rateLine,
    bucketWaitMs,
    channelTally,
    retryQueue,
    historyEntry,
    pushHistory,
    historyLine,
    HISTORY_MAX,
    historyCsv,
    historyJson,
    historyStats,
    cleanDraftName,
    normalizeDrafts,
    saveDraft,
    removeDraft,
    draftSummary,
    DRAFTS_MAX,
    preflight,
    preflightFixes,
    renderPreview,
    queueStats,
      duplicateReport,
    queueReadTime,
    statsLine,
    scheduleLine,
    planText,
    rendersEmpty,
    previewFixes,
    markdownBlocks,
    RENDER_PREVIEW_CAP,
    runBudget,
    nextUp,
    runMix,
    duplicateLines,
    paceStats,
    planPeak,
    sendNonce,
    cleanPaste,
    UPDATE_URL,
    CHANGELOG_URL,
    UPDATE_TTL,
    parseVersion,
    isNewer,
    versionFromScript,
    changelogFromText,
    changelogForVersion,
    freshUpdate,
    parseUpdateCache,
    updateCacheRecord,
    channelFromPath,
    isDiscordHost,
    shuffled,
  };
});
