// ==UserScript==
// @name         Discord Spammer
// @namespace    https://github.com/ezurinho/discord-spammer
// @version      1.73.0
// @description  Queue and send by channel ID and token. Dry run is on by default.
// @author       ezurinho
// @match        https://discord.com/channels/*
// @match        https://*.discord.com/channels/*
// @match        https://ptb.discord.com/channels/*
// @match        https://canary.discord.com/channels/*
// @run-at       document-start
// @grant        GM.xmlHttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_openInTab
// @connect      api.github.com
// @connect      github.com
// @connect      release-assets.githubusercontent.com
// @connect      objects.githubusercontent.com
// @connect      raw.githubusercontent.com
// @homepageURL  https://github.com/ezurinho/discord-spammer
// @supportURL   https://github.com/ezurinho/discord-spammer/issues
// @updateURL    https://github.com/ezurinho/discord-spammer/releases/latest/download/discord-spammer.meta.js
// @downloadURL  https://github.com/ezurinho/discord-spammer/releases/latest/download/discord-spammer.user.js
// @license      MIT
// ==/UserScript==
/*
* Discord Spammer 1.73.0
* made by ezur
* MIT. The token stays in this browser and is never logged.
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
parseTagIds,
parseStickerIds,
stickerIdsFromConfig,
embedFromConfig,
linkButtonsFromConfig,
parseThemeColors,
sharedThemeFromConfig,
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
(function (root, factory) {
const api = factory();
if (typeof module === 'object' && module.exports) module.exports = api;
root.DS_TOKEN = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
'use strict';
const STORE = 'ds.token.v1';
const PENDING = 'ds.token.pending.v1';
function isToken(value) {
return /^[A-Za-z0-9_-]{3,}\.[A-Za-z0-9_-]{3,}\.[A-Za-z0-9_-]{3,}$/.test(String(value == null ? '' : value).trim());
}
function storageOf(win) {
try {
return win && win.localStorage ? win.localStorage : null;
} catch (_) {
return null;
}
}
// The token lives in the userscript storage (GM_setValue), not in the page
// localStorage, so page scripts cannot read it. Without GM (preview or a
// plain browser) the old localStorage path still works.
function gmStore() {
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
function readRaw(win, key) {
const gm = gmStore();
if (gm) {
try {
const value = gm.get(key);
if (value != null && value !== '') return String(value);
} catch (_) {
/* Fall back to localStorage. */
}
}
const store = storageOf(win);
if (!store) return '';
try {
return store.getItem(key) || '';
} catch (_) {
return '';
}
}
function writeRaw(win, key, value) {
const gm = gmStore();
if (gm) {
try {
gm.set(key, value);
const store = storageOf(win);
if (store) {
try {
store.removeItem(key);
} catch (_) {
/* The old page copy is optional. */
}
}
return true;
} catch (_) {
/* Fall back to localStorage. */
}
}
const store = storageOf(win);
if (!store) return false;
try {
store.setItem(key, value);
return true;
} catch (_) {
return false;
}
}
function removeRaw(win, key) {
const gm = gmStore();
if (gm) {
try {
gm.del(key);
} catch (_) {
/* Storage is optional. */
}
}
const store = storageOf(win);
if (!store) return;
try {
store.removeItem(key);
} catch (_) {
/* Storage is optional. */
}
}
function parseEntry(raw) {
if (!raw) return null;
try {
let value = raw;
try {
value = JSON.parse(raw);
} catch (_) {
value = raw;
}
if (typeof value === 'string') return isToken(value) ? { token: value, at: '' } : null;
if (!value || !isToken(value.token)) return null;
return { token: String(value.token), at: value.at ? String(value.at) : '' };
} catch (_) {
return null;
}
}
function read(win) {
const gm = gmStore();
const store = storageOf(win);
if (gm) {
let raw = '';
try {
const value = gm.get(STORE);
if (value != null && value !== '') raw = String(value);
} catch (_) {
raw = '';
}
const entry = parseEntry(raw);
if (entry) {
// Drop an old page copy left by an earlier version.
if (store) {
try {
store.removeItem(STORE);
} catch (_) {
/* The old page copy is optional. */
}
}
return entry;
}
// Migration: an old token in page localStorage moves to GM storage.
if (store) {
try {
const old = parseEntry(store.getItem(STORE));
if (old) {
const moved = { token: old.token, at: old.at || new Date().toISOString() };
if (writeRaw(win, STORE, JSON.stringify(moved))) return moved;
return old;
}
} catch (_) {
/* Storage is optional. */
}
}
return null;
}
if (!store) return null;
try {
return parseEntry(store.getItem(STORE));
} catch (_) {
return null;
}
}
function save(win, value, options) {
const token = parseToken(value);
if (!token) return null;
const previous = read(win);
if (previous && !(options && options.force)) return previous;
const entry = { token, at: new Date().toISOString() };
if (!writeRaw(win, STORE, JSON.stringify(entry))) return null;
return entry;
}
function clear(win) {
removeRaw(win, STORE);
removeRaw(win, PENDING);
}
// A different valid token seen in a header is kept here until the person
// presses Detect again. The current token stays in use meanwhile.
function pending(win) {
return parseEntry(readRaw(win, PENDING));
}
function adoptPending(win) {
const next = pending(win);
if (!next) return null;
const entry = { token: next.token, at: new Date().toISOString() };
if (!writeRaw(win, STORE, JSON.stringify(entry))) return null;
removeRaw(win, PENDING);
return entry;
}
function unquote(raw) {
let text = String(raw == null ? '' : raw).trim();
if ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'"))) {
text = text.slice(1, -1).trim();
}
return text;
}
// Reads a raw localStorage value. A quoted token and a JSON map of user ids
// to tokens are both accepted. The result is never printed.
function parseToken(raw) {
let text = unquote(raw);
if (!text) return '';
if (isToken(text)) return text;
try {
const parsed = JSON.parse(text);
if (typeof parsed === 'string' && isToken(parsed)) return parsed;
if (parsed && typeof parsed === 'object') {
const values = Object.values(parsed).map((value) => unquote(value)).filter(isToken);
const unique = Array.from(new Set(values));
if (unique.length === 1) return unique[0];
}
} catch (_) {
/* Not JSON: the caller gets no token. */
}
return '';
}
function headerValue(headers) {
if (!headers) return '';
try {
if (typeof headers.get === 'function') return String(headers.get('authorization') || '');
if (Array.isArray(headers)) {
for (const pair of headers) {
if (Array.isArray(pair) && String(pair[0]).toLowerCase() === 'authorization') return String(pair[1] || '');
}
}
if (typeof headers === 'object') {
for (const key of Object.keys(headers)) {
if (key.toLowerCase() === 'authorization') return String(headers[key] || '');
}
}
} catch (_) {
return '';
}
return '';
}
function fromFetch(input, init) {
const fromInit = headerValue(init && init.headers);
if (fromInit) return fromInit;
return headerValue(input && input.headers);
}
function saveFromHeader(win, value) {
const token = parseToken(unquote(value));
if (!token) return null;
const previous = read(win);
if (!previous) return save(win, token, { force: false });
if (previous.token === token) return previous;
// Another account or a fresh login sent a different token. Keep the
// current one and remember this one for Detect again.
writeRaw(win, PENDING, JSON.stringify({ token, at: new Date().toISOString() }));
return previous;
}
// Hooks run at document-start. A failure here must never break Discord.
function install(win) {
if (!win || win.__dsTokenHook) return;
win.__dsTokenHook = true;
try {
const nativeFetch = win.fetch;
if (typeof nativeFetch === 'function') {
win.fetch = function (input, init) {
try {
saveFromHeader(win, fromFetch(input, init));
} catch (_) {
/* Capture is optional. */
}
return nativeFetch.apply(this, arguments);
};
}
} catch (_) {
/* A locked fetch leaves the iframe fallback. */
}
try {
const proto = win.XMLHttpRequest && win.XMLHttpRequest.prototype;
const nativeHeader = proto && proto.setRequestHeader;
if (typeof nativeHeader === 'function') {
proto.setRequestHeader = function (name, value) {
try {
if (String(name).toLowerCase() === 'authorization') saveFromHeader(win, value);
} catch (_) {
/* Capture is optional. */
}
return nativeHeader.apply(this, arguments);
};
}
} catch (_) {
/* A locked XHR leaves the iframe fallback. */
}
}
function readStorage(store, key) {
try {
return store ? store.getItem(key) : '';
} catch (_) {
return '';
}
}
// Discord sometimes hides its own localStorage from the page. A same-origin
// iframe is the backup path: read .token and .tokens from its window.
function detect(doc, win, options) {
const documentRef = doc || (win && win.document) || (typeof document !== 'undefined' ? document : null);
if (!documentRef || !documentRef.createElement || !documentRef.documentElement) return null;
let frame = null;
try {
frame = documentRef.createElement('iframe');
if (frame.style) frame.style.display = 'none';
if (typeof frame.setAttribute === 'function') frame.setAttribute('aria-hidden', 'true');
frame.src = 'about:blank';
documentRef.documentElement.appendChild(frame);
const frameWindow = frame.contentWindow || (frame.contentDocument && frame.contentDocument.defaultView);
if (!frameWindow) return null;
const store = frameWindow.localStorage;
const direct = parseToken(readStorage(store, 'token'));
const tokens = parseToken(readStorage(store, 'tokens'));
const found = direct || tokens;
return found ? save(win || frameWindow, found, { force: !(options && options.keepFirst) }) : null;
} catch (_) {
return null;
} finally {
if (frame && frame.parentNode) {
try {
frame.parentNode.removeChild(frame);
} catch (_) {
/* The frame is harmless if removal fails. */
}
}
}
}
function redact(text, token) {
let out = String(text == null ? '' : text);
if (token) out = out.split(String(token)).join('[token hidden]');
return out;
}
return { STORE, PENDING, isToken, parseToken, headerValue, fromFetch, read, save, saveFromHeader, clear, pending, adoptPending, install, detect, redact };
});
// This runs before Discord draws the page. The UI loads much later.
if (typeof window !== 'undefined' && window.document) {
try {
globalThis.DS_TOKEN.install(window);
} catch (_) {
/* The iframe fallback still works. */
}
}
(function (root, factory) {
const api = factory();
if (typeof module === 'object' && module.exports) module.exports = api;
root.DS_PRESETS = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
'use strict';
// Short pieces in the style of messletters.com/es/text-art (Decorations,
// Love, Various, Symbols) and messletters.com/es/big-text (block letters).
// No kaomoji, no color emoji, and every line is 40 columns or fewer.
const PRESETS = [
{ id: 'div-dot', name: 'dot line', category: 'Dividers', text: '.·:*¨¨* ≈☆≈ *¨¨*:·.' },
{ id: 'div-music', name: 'music line', category: 'Dividers', text: '.•♫•♬••♬•♫•.' },
{ id: 'div-spark', name: 'spark line', category: 'Dividers', text: '*°:⋆ₓₒ    ₓₒ⋆:°*' },
{ id: 'div-wave', name: 'wave line', category: 'Dividers', text: '.・゜゜・    ・゜゜・.' },
{ id: 'div-dash', name: 'dash line', category: 'Dividers', text: '⋆ ---––——––--- ⋆' },
{ id: 'div-cross', name: 'cross line', category: 'Dividers', text: '✧∭✧∭✧∰✧∭✧∭✧' },
{ id: 'div-thin', name: 'thin line', category: 'Dividers', text: '•·.·´¯`·.·••·.·´¯`·.·•' },
{ id: 'div-long', name: 'long line', category: 'Dividers', text: '»»-------------¤-------------««' },
{ id: 'div-star', name: 'star line', category: 'Dividers', text: '»»————-　★　————-««' },
{ id: 'div-heavy', name: 'heavy line', category: 'Dividers', text: '━━━━━━❰･❉･❱━━━━' },
{ id: 'frame-round', name: 'round frame', category: 'Frames', block: true, text: '╭────╮\n\n╰────╯' },
{ id: 'frame-double', name: 'double frame', category: 'Frames', block: true, text: '╔══════════╗\n\n╚══════════╝' },
{ id: 'frame-cut', name: 'cut frame', category: 'Frames', block: true, text: '┍━━━━━✁━━━━━┑\n\n┕━━━━━✃━━━━━┙' },
{ id: 'frame-star', name: 'star frame', category: 'Frames', block: true, text: '┍━━━━━★━━━━━┑\n\n┕━━━━━★━━━━━┙' },
{ id: 'frame-heart', name: 'heart frame', category: 'Frames', block: true, text: '╭── ♡ ──╮\n\n╰── ♡ ──╯' },
{ id: 'frame-small', name: 'small frame', category: 'Frames', block: true, text: '┏━━━━━━┓\n\n┗━━━━━━┛' },
{ id: 'frame-brackets', name: 'bracket frame', category: 'Frames', block: true, text: '「 ──────── 」\n\n「 ──────── 」' },
{ id: 'frame-slant', name: 'slant frame', category: 'Frames', block: true, text: '╱                       ╲\n\n╲                       ╱' },
{ id: 'star-row', name: 'star row', category: 'Stars', text: '☆ ★ ✮ ★ ☆ ☆ ★ ✮ ★ ☆' },
{ id: 'star-glow', name: 'glow stars', category: 'Stars', text: '✧･ﾟ: *✧･ﾟ:*  *:･ﾟ✧*:･ﾟ✧' },
{ id: 'star-soft', name: 'soft stars', category: 'Stars', text: '⋆｡°✩ ⋆｡°✩ ⋆｡°✩' },
{ id: 'star-arc', name: 'arc stars', category: 'Stars', text: '☆⌒★⌒☆⌒★⌒☆⌒★⌒☆' },
{ id: 'star-pair', name: 'star pair', category: 'Stars', text: '*ੈ✩‧₊˚༺☆༻*ੈ✩‧₊˚' },
{ id: 'arrow-feather', name: 'feather arrow', category: 'Arrows', text: '➳➳➳➳➳┄┄※┄┄➳➳➳➳➳' },
{ id: 'arrow-wide', name: 'wide arrow', category: 'Arrows', text: '»»————-　➤　————-««' },
{ id: 'arrow-dash', name: 'dash arrow', category: 'Arrows', text: '⇢ ⇢ ⇢ ⇢ ⇢ ⇢ ⇢ ⇢' },
{ id: 'arrow-turn', name: 'turn arrow', category: 'Arrows', text: '↳ ↳ ↳ ↳ ↳ ↳ ↳ ↳' },
{ id: 'space-dot', name: 'dot spacer', category: 'Spacers', text: '· • —– ٠ ✤ ٠ —– • ·' },
{ id: 'space-mid', name: 'mid spacer', category: 'Spacers', text: '• · • · • · • · • · •' },
{ id: 'space-wave', name: 'wave spacer', category: 'Spacers', text: '⌁  ⌁  ⌁  ⌁  ⌁  ⌁  ⌁' },
{ id: 'text-ezur', name: 'EZUR block', category: 'Text', block: true, text: '█████  █████  █   █  ████\n█         █   █   █  █   █\n████      █   █   █  ████\n█        █    █   █  █  █\n█████  █████   ███   █   █' },
{ id: 'text-gg', name: 'GG block', category: 'Text', block: true, text: '████   ████\n█      █\n█  ██  █ ██\n█   █  █   █\n████   ████' },
{ id: 'text-made', name: 'made by', category: 'Text', text: 'm a d e   b y   e z u r' },
{ id: 'text-ezur-star', name: 'EZUR star', category: 'Text', text: '☆ EZUR ☆' },
{ id: 'text-bracket', name: 'bracket line', category: 'Text', text: '﹤⳾ ⳾ ⳾﹡⊹﹡⳾ ⳾ ⳾ ⳾﹥' },
{ id: 'text-sign', name: 'sign line', category: 'Text', text: '«-(¯·v´¯)-« EZUR »-(¯·v´¯)-»' },
];
function width(item) {
return Math.max(...String(item.text).split('\n').map((line) => [...line].length));
}
function list() {
return PRESETS.map((item) => ({
...item,
payload: payload(item),
width: width(item),
lines: String(item.text).split('\n').length,
}));
}
// The preset search matches a name, a category or the art itself.
function search(query) {
const term = String(query == null ? '' : query).trim().toLowerCase();
if (!term) return list();
return list().filter((item) => item.name.toLowerCase().includes(term)
|| item.category.toLowerCase().includes(term)
|| item.text.toLowerCase().includes(term));
}
function payload(item) {
return item.block ? '```\n' + item.text + '\n```' : item.text;
}
function byId(id) {
return list().find((item) => item.id === id) || null;
}
return { PRESETS: list(), byId, search, width };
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
function metaValue(source, name) {
const match = new RegExp('^//\\s*@' + name + '\\s+(.+)$', 'm').exec(String(source || ''));
return match ? match[1].trim() : '';
}
// The script header is the source of truth for the Update button.
function parseUpdateMeta(source, current) {
const version = metaValue(source, 'version').replace(/^v/i, '');
const updateURL = metaValue(source, 'updateURL');
const downloadURL = metaValue(source, 'downloadURL');
return {
version,
updateURL,
downloadURL,
newer: Boolean(version) && compareVersions(current, version) < 0,
};
}
function updateTextOnce(url, options) {
const opts = options || {};
const GM = opts.GM || (typeof globalThis !== 'undefined' ? globalThis.GM : null);
const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
if (GM && typeof GM.xmlHttpRequest === 'function') {
return new Promise((resolve, reject) => {
GM.xmlHttpRequest({
method: 'GET',
url,
timeout: Number(opts.timeoutMs) || 4000,
onload(response) {
if (response.status < 200 || response.status >= 300) {
reject(new Error('Update check returned ' + response.status + '.'));
return;
}
resolve(String(response.responseText || ''));
},
onerror() { reject(new Error('Update check failed.')); },
ontimeout() { reject(new Error('Update check timed out.')); },
});
});
}
if (!fetchImpl) return Promise.reject(new Error('fetch is not available.'));
return fetchImpl(url, { cache: 'no-store' }).then(async (response) => {
if (!response.ok) throw new Error('Update check returned ' + response.status + '.');
return response.text();
});
}
// Round 86: a short network blip must not leave the update bar empty. The
// read retries a few times with a small wait; a final failure still reports
// the last real error.
function updateText(url, opts) {
const options = opts || {};
const retries = Math.max(0, Math.min(5, Number(options.retries) || 0));
const retryMs = Math.max(20, Number(options.retryMs) || 350);
const attempt = (left) => updateTextOnce(url, options).catch((error) => {
if (left <= 0) throw error;
return new Promise((resolve) => setTimeout(resolve, retryMs)).then(() => attempt(left - 1));
});
return attempt(retries);
}
function httpsUrl(value) {
const text = String(value == null ? '' : value).trim();
return /^https:\/\//i.test(text) ? text : '';
}
// The release asset URL follows one fixed shape. When the API response has
// no asset list, the tag still names the file the release should carry.
function releaseAssetUrlFor(tag, file) {
const clean = String(tag == null ? '' : tag).trim();
if (!/^v?\d+(\.\d+){0,3}$/.test(clean)) return '';
const name = String(file || UPDATE_FILE);
return 'https://github.com/ezurinho/discord-spammer/releases/download/' + clean + '/' + name;
}
// SHA256SUMS.txt sits next to the script in the same release or branch.
function sumsUrlFor(url) {
const text = httpsUrl(url);
if (!text) return '';
const match = /^(https:\/\/[^?#]+)\/[^/?#]+(?:[?#].*)?$/i.exec(text);
return match ? match[1] + '/SHA256SUMS.txt' : '';
}
async function readUpdate(source, current, options) {
const opts = options || {};
const local = parseUpdateMeta(source, current);
const url = opts.updateURL || local.updateURL;
// The release API is the primary source. Release asset links
// (github.com/.../releases/latest/download/...) carry no CORS header, so a
// plain browser fetch fails there; api.github.com sends `*`. The @updateURL
// (the release .meta.js file) stays as the fallback and works through GM.
let apiError = '';
if (opts.api !== false) {
const readLatest = typeof opts.fetchLatest === 'function' ? opts.fetchLatest : fetchLatest;
try {
const release = await readLatest({ ...opts, timeoutMs: Number(opts.timeoutMs) || 6000 });
const latest = String(release.version || String(release.tag || '').replace(/^v/i, '')).trim();
const newer = Boolean(latest) && compareVersions(current, latest) < 0;
const assetUrl = httpsUrl(release.assetUrl) || releaseAssetUrlFor(release.tag, UPDATE_FILE);
const sumsUrl = httpsUrl(release.sumsUrl) || sumsUrlFor(assetUrl);
return {
ok: true,
via: 'api',
url: assetUrl || url,
downloadURL: assetUrl || url,
local,
latest,
newer,
notes: release.notes || '',
digest: release.digest || '',
sumsUrl,
tag: release.tag || '',
releaseUrl: release.url || '',
};
} catch (error) {
apiError = error && error.message ? error.message : 'release check failed';
}
}
if (!url) return { ok: false, error: apiError || 'The script has no @updateURL.', local };
try {
const text = await updateText(url, opts);
const remote = parseUpdateMeta(text, current);
const downloadURL = remote.downloadURL || url;
return {
ok: true,
via: 'raw',
url,
local,
latest: remote.version,
newer: remote.newer,
downloadURL,
notes: '',
digest: '',
sumsUrl: sumsUrlFor(downloadURL),
text,
};
} catch (error) {
return {
ok: false,
error: error && error.message ? error.message : (apiError || 'Update check failed.'),
local,
url,
};
}
}
// One short line from a release body: the first line that has words in it,
// with markdown marks removed so the update bar can show it as plain text.
function firstNote(body) {
for (const raw of String(body || '').split(/\r?\n/)) {
const line = raw
.replace(/^#+\s*/, '')
.replace(/^[-*]\s*/, '')
.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
.replace(/[*_`]/g, '')
.replace(/\s+/g, ' ')
.trim();
if (line) return line.slice(0, 120);
}
return '';
}
function latestFromJson(data) {
if (!data || !data.tag_name) throw new Error('GitHub returned no tag');
const tag = String(data.tag_name).trim();
const version = tag.replace(/^v/i, '');
const assets = Array.isArray(data.assets) ? data.assets : [];
const script = assets.find((asset) => asset && asset.name === UPDATE_FILE) || null;
const sums = assets.find((asset) => asset && asset.name === 'SHA256SUMS.txt') || null;
return {
tag,
version,
url: httpsUrl(data.html_url),
assetUrl: script ? httpsUrl(script.browser_download_url) : '',
sumsUrl: sums ? httpsUrl(sums.browser_download_url) : '',
digest: script && script.digest ? String(script.digest) : '',
body: String(data.body || ''),
notes: firstNote(data.body),
checkedAt: new Date().toISOString(),
at: Date.now(),
};
}
// SHA-256 of a text and a SHA256SUMS.txt lookup. The download button is a
// plain link, so the check runs on files read as text (the meta, a changelog
// or a copy pasted into the panel). Pure helpers, no network.
function sha256Hex(text, opts) {
const options = opts || {};
const subtle = options.subtle
|| (typeof crypto !== 'undefined' && crypto.subtle ? crypto.subtle : null);
if (!subtle || typeof TextEncoder !== 'function') return Promise.reject(new Error('SHA-256 is not available.'));
return subtle.digest('SHA-256', new TextEncoder().encode(String(text == null ? '' : text))).then((buffer) => {
const bytes = new Uint8Array(buffer);
let out = '';
for (let i = 0; i < bytes.length; i += 1) out += bytes[i].toString(16).padStart(2, '0');
return out;
});
}
function checksumFor(sumsText, filename) {
const name = String(filename || '').replace(/^.*[\\/]/, '');
if (!name) return '';
for (const line of String(sumsText || '').replace(/\r\n/g, '\n').split('\n')) {
const match = /^([0-9a-fA-F]{64})\s+[* ]?(.+?)\s*$/.exec(line.trim());
if (match && match[2] === name) return match[1].toLowerCase();
}
return '';
}
function verifyChecksum(text, sumsText, filename, opts) {
const expected = checksumFor(sumsText, filename);
if (!expected) return Promise.resolve({ ok: false, expected: '', actual: '', error: 'no checksum for ' + filename });
return sha256Hex(text, opts).then((actual) => ({
ok: actual === expected,
expected,
actual,
error: actual === expected ? '' : 'checksum mismatch',
}));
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
// Verified install. The bar fetches the new script itself in Range chunks
// with retries and compares the SHA-256 with the digest GitHub publishes for
// the release asset (or SHA256SUMS.txt) before Tampermonkey sees it. No
// hash, no install. The bytes are kept as bytes until the end: the script
// has non-ASCII text, so a string length is not a byte offset.
const UPDATE_FILE = 'discord-spammer.user.js';
const UPDATE_CHUNK = 64 * 1024;
const UPDATE_MAX_BYTES = 4 * 1024 * 1024;
function digestHex(value) {
const raw = String(value == null ? '' : value).trim();
const match = /^sha256:([0-9a-f]{64})$/i.exec(raw) || /^([0-9a-f]{64})$/i.exec(raw);
return match ? match[1].toLowerCase() : '';
}
function headerValue(headers, name) {
const match = new RegExp('^' + name + ':\\s*(.+)$', 'mi').exec(String(headers || ''));
return match ? match[1].trim() : '';
}
function totalFromContentRange(value) {
const match = /\/(\d+)\s*$/.exec(String(value || ''));
return match ? Number(match[1]) : 0;
}
function responseBytes(response) {
const value = response && response.response;
if (value instanceof Uint8Array) return value;
if (typeof ArrayBuffer !== 'undefined' && value instanceof ArrayBuffer) return new Uint8Array(value);
if (typeof ArrayBuffer !== 'undefined' && value && value.buffer instanceof ArrayBuffer && typeof value.byteLength === 'number') {
return new Uint8Array(value.buffer, value.byteOffset || 0, value.byteLength);
}
return null;
}
function decodeBytes(chunks, decoder) {
let total = 0;
for (const chunk of chunks) total += chunk.length;
const all = new Uint8Array(total);
let at = 0;
for (const chunk of chunks) {
all.set(chunk, at);
at += chunk.length;
}
if (decoder) return decoder.decode(all);
let out = '';
for (let i = 0; i < all.length; i += 1) out += String.fromCharCode(all[i]);
return out;
}
function defaultGet(url, headers, timeoutMs) {
const GM = typeof globalThis !== 'undefined' ? globalThis.GM : null;
if (GM && typeof GM.xmlHttpRequest === 'function') {
return new Promise((resolve, reject) => {
GM.xmlHttpRequest({
method: 'GET',
url,
headers: headers || {},
timeout: timeoutMs || 15000,
responseType: 'arraybuffer',
onload(response) {
const bytes = responseBytes(response);
resolve({
status: Number(response.status) || 0,
bytes: bytes || undefined,
text: bytes ? '' : String(response.responseText == null ? '' : response.responseText),
headers: response.responseHeaders || '',
});
},
onerror() { reject(new Error('Download failed.')); },
ontimeout() { reject(new Error('Download timed out.')); },
});
});
}
if (typeof fetch !== 'function') return Promise.reject(new Error('fetch is not available.'));
const controller = typeof AbortController === 'function' ? new AbortController() : null;
const timer = setTimeout(() => { if (controller) controller.abort(); }, timeoutMs || 15000);
return fetch(url, {
headers: headers || {},
cache: 'no-store',
signal: controller ? controller.signal : undefined,
}).then(async (response) => {
const lines = [];
if (response.headers && typeof response.headers.forEach === 'function') {
response.headers.forEach((value, key) => lines.push(key + ': ' + value));
}
const buffer = await response.arrayBuffer();
return { status: response.status, bytes: new Uint8Array(buffer), headers: lines.join('\r\n') };
}).finally(() => clearTimeout(timer));
}
// Downloads the file in byte Range chunks. A failed chunk is retried with a
// short wait. A server that ignores Range (200) returns the whole body at
// once. The body is capped so a bad server cannot fill memory.
async function downloadRange(url, opts) {
const options = opts || {};
const get = typeof options.get === 'function' ? options.get : defaultGet;
const chunkSize = Math.max(1, Number(options.chunkSize) || UPDATE_CHUNK);
const retries = Math.max(0, Math.min(5, Number(options.retries) || 0));
const retryMs = Number(options.retryMs) == null ? 60 : Math.max(0, Number(options.retryMs));
const timeoutMs = Number(options.timeoutMs) || 15000;
const maxBytes = Math.max(1, Number(options.maxBytes) || UPDATE_MAX_BYTES);
const wait = () => new Promise((resolve) => setTimeout(resolve, retryMs));
const encoder = typeof TextEncoder === 'function' ? new TextEncoder() : null;
const decoder = typeof TextDecoder === 'function' ? new TextDecoder('utf-8') : null;
const chunks = [];
let byteLength = 0;
for (let guard = 0; guard < 4096; guard += 1) {
const start = byteLength;
const end = start + chunkSize - 1;
let response = null;
let left = retries;
for (;;) {
try {
response = await get(url, { Range: 'bytes=' + start + '-' + end }, timeoutMs);
if (response.status === 416) return decodeBytes(chunks, decoder);
if (response.status < 200 || response.status >= 300) throw new Error('Download returned ' + response.status + '.');
break;
} catch (error) {
if (left <= 0) throw error;
left -= 1;
await wait();
}
}
const raw = response.bytes instanceof Uint8Array
? response.bytes
: (response.bytes instanceof ArrayBuffer ? new Uint8Array(response.bytes) : null);
const bodyText = String(response.text == null ? '' : response.text);
const body = raw || (encoder ? encoder.encode(bodyText) : null);
const size = body ? body.length : bodyText.length;
if (size > maxBytes || byteLength + size > maxBytes) throw new Error('Download is too large.');
if (response.status !== 206) {
return raw ? decodeBytes([raw], decoder) : bodyText;
}
if (body) {
chunks.push(body);
byteLength += body.length;
} else {
byteLength += bodyText.length;
}
const total = totalFromContentRange(headerValue(response.headers, 'Content-Range'));
if (!size || (total && byteLength >= total) || size < chunkSize) {
return decodeBytes(chunks, decoder);
}
}
return decodeBytes(chunks, decoder);
}
function scriptVersion(text) {
const match = /^\/\/\s*@version\s+(\S+)\s*$/m.exec(String(text == null ? '' : text));
return match ? match[1].replace(/^v/i, '') : '';
}
// A release asset must be a full userscript, not a metadata-only .meta.js
// file or an HTML error page that happens to carry a version line.
function isFullUserscript(text) {
const raw = String(text == null ? '' : text).replace(/^\uFEFF/, '');
if (!/^\/\/ ==UserScript==/.test(raw)) return false;
const end = raw.indexOf('// ==/UserScript==');
if (end < 0) return false;
return raw.slice(end + '// ==/UserScript=='.length).trim().length > 0;
}
// Fetches the new script text, checks its SHA-256 against the expected
// digest and retries the whole download once when the hash does not match.
// When the release names a version, the file must carry that version and be
// a full userscript. An absent or wrong hash returns ok:false and nothing is
// handed over.
async function downloadUpdate(info, opts) {
const options = opts || {};
const url = httpsUrl(info && (info.downloadURL || info.url));
if (!url) {
const raw = info && (info.downloadURL || info.url);
return { ok: false, text: '', sha256: '', expected: '', error: raw ? 'download URL is not HTTPS' : 'no download URL', attempts: 0 };
}
const get = typeof options.get === 'function' ? options.get : defaultGet;
let expected = digestHex(info && info.digest);
const sumsUrl = httpsUrl(info && info.sumsUrl);
if (info && info.sumsUrl && !sumsUrl) {
return { ok: false, text: '', sha256: '', expected, error: 'checksum URL is not HTTPS', attempts: 0 };
}
if (sumsUrl) {
try {
const sums = await downloadRange(sumsUrl, { ...options, get });
const fromSums = digestHex(checksumFor(sums, UPDATE_FILE));
if (fromSums && expected && fromSums !== expected) {
return { ok: false, text: '', sha256: '', expected, error: 'release digest and SHA256SUMS.txt do not match', attempts: 0 };
}
if (!expected) expected = fromSums;
} catch (error) {
if (!expected) {
return {
ok: false, text: '', sha256: '', expected: '',
error: error && error.message ? error.message : 'checksum download failed',
attempts: 0,
};
}
}
}
if (!expected) {
return { ok: false, text: '', sha256: '', expected: '', error: 'no published SHA-256 for this release', attempts: 0 };
}
const wanted = String(info && info.latest || '').trim().replace(/^v/i, '');
const maxAttempts = Math.max(1, Math.min(4, Number(options.attempts) || 2));
const retryMs = Number(options.retryMs) == null ? 60 : Math.max(0, Number(options.retryMs));
let actual = '';
let lastError = '';
let attempts = 0;
for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
attempts = attempt;
try {
const text = await downloadRange(url, options);
actual = await sha256Hex(text, options);
if (actual !== expected) {
lastError = 'checksum mismatch';
} else {
const fileVersion = scriptVersion(text);
if (wanted && !isFullUserscript(text)) {
return { ok: false, text: '', sha256: actual, expected, error: 'downloaded file is not a full userscript', attempts };
}
if (wanted && fileVersion !== wanted) {
return {
ok: false, text: '', sha256: actual, expected,
error: 'version mismatch: release says ' + wanted + ', file says ' + (fileVersion || 'none'),
attempts,
};
}
return { ok: true, text, sha256: actual, expected, version: fileVersion, error: '', attempts };
}
} catch (error) {
lastError = error && error.message ? error.message : 'download failed';
}
if (attempt < maxAttempts) await new Promise((resolve) => setTimeout(resolve, retryMs));
}
return { ok: false, text: '', sha256: actual, expected, error: lastError, attempts };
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
const mount = data.mount === 'light' ? 'light' : 'shadow';
rows.push({
key: 'mount',
label: 'Panel mount',
value: mount === 'light' ? 'light DOM' : 'shadow DOM',
detail: mount === 'light'
? 'The panel uses a normal container with prefixed CSS. This is the main mount.'
: 'Optional. The window guard and the shadow shell guard are active.',
state: 'ok',
});
const storage = data.storage || null;
rows.push({
key: 'storage',
label: 'Browser storage',
value: storage == null ? 'not checked' : storage.ok ? 'writable' : 'blocked',
detail: storage == null
? 'Press Run check to test where settings and the token are saved.'
: storage.ok
? 'The panel can save settings and the token in this browser.'
: 'The panel cannot save settings. ' + (storage.error || 'Browser storage is blocked.'),
state: storage == null ? 'info' : storage.ok ? 'ok' : 'bad',
});
const presets = data.presets || null;
rows.push({
key: 'presets',
label: 'Preset data',
value: presets ? presets.count + ' pieces' : 'not checked',
detail: presets
? (Number(presets.maxWidth) <= 40
? 'Every line is 40 columns or fewer.'
: 'One piece is ' + Number(presets.maxWidth) + ' columns wide. It may clip in the panel.')
: 'Press Run check to count the built-in pieces.',
state: presets
? (Number(presets.count) >= 30 && Number(presets.count) <= 40 && Number(presets.maxWidth) <= 40 ? 'ok' : 'bad')
: 'info',
});
const update = data.update || null;
const updateUrl = update && update.url ? String(update.url) : '';
rows.push({
key: 'update',
label: 'Update source',
value: !update ? 'not checked' : updateUrl ? 'set' : 'missing',
detail: !update
? 'Press Run check to read the @updateURL from the panel.'
: updateUrl
? (updateUrl.startsWith('https://') ? 'The update check reads this HTTPS URL.' : 'The update URL is not HTTPS.')
: 'The script header has no @updateURL.',
state: !update ? 'info' : !updateUrl ? 'bad' : updateUrl.startsWith('https://') ? 'ok' : 'warn',
});
const access = data.api || {};
const webhookMode = access.mode === 'webhook';
rows.push({
key: 'account',
label: 'API access',
value: webhookMode
? (access.webhookOk ? 'webhook saved' : access.webhook ? 'bad webhook URL' : 'no webhook')
: access.direct
? 'direct message'
: access.hasToken
? (access.channelId ? 'token saved' : 'no channel ID')
: 'no token',
detail: webhookMode
? (access.webhookOk
? 'The webhook URL stays in this browser and is never logged. A webhook sends without your token.'
: 'Add a valid webhook URL in Compose. A run cannot start without it.')
: access.direct
? 'Direct messages are blocked.'
: access.hasToken
? 'The token stays in this browser and is never logged.'
: 'Add a token in Compose. A run cannot start without it.',
state: webhookMode
? (access.webhookOk ? 'ok' : 'bad')
: (access.direct || !access.hasToken || !access.channelId ? 'bad' : 'ok'),
});
const user = access.user || null;
rows.push({
key: 'tokenAccount',
label: 'Token account',
value: webhookMode ? 'not used' : (!user ? 'not checked' : user.ok ? '@' + (user.username || user.id) : 'check failed'),
detail: webhookMode
? 'Webhook mode sends without a token. Switch to token mode to check an account.'
: !user
? 'Press Check token in Compose to read the account name.'
: user.ok
? 'The token belongs to @' + (user.username || user.id) + ' (ID ' + user.id + ').'
+ (user.bot ? ' This is a bot account.' : '')
: (user.error || 'Press Check token to try again.'),
state: webhookMode ? 'info' : (!user ? 'info' : user.ok ? (user.bot ? 'warn' : 'ok') : 'bad'),
});
const apiChannel = access.name
? '#' + access.name
: access.channelId
? 'channel ' + String(access.channelId).slice(-6)
: '';
const slowmode = Math.max(0, Math.round(Number(access.slowmode) || 0));
const legitDelay = Math.max(1, Math.round(Number(config.legitDelay) || 0));
const slowShort = slowmode > 0 && config.paceMode !== 'rage' && legitDelay < slowmode;
const channels = Math.max(0, Math.round(Number(access.channels) || 0));
const blocked = access.direct
? 'Direct messages are blocked by design.'
: (access.blocked || '');
const typeName = access.typeName && access.typeName !== 'text' ? access.typeName : '';
const webhookLabel = access.webhookName ? 'webhook "' + access.webhookName + '"' : 'webhook';
rows.push({
key: 'channel',
label: 'Send channel',
value: webhookMode
? (access.webhookOk ? webhookLabel : 'no webhook')
: access.direct
? 'direct message'
: blocked
? 'blocked channel type'
: channels > 1
? channels + ' channels'
: apiChannel || channel.label || 'no channel',
detail: webhookMode
? (access.webhookOk
? 'The webhook sends to its own channel'
+ (access.webhookChannelId ? ' (' + access.webhookChannelId + ')' : '')
+ '. Press Check webhook in Compose to read its name.'
: 'Add a valid webhook URL in Compose before a run.')
: blocked
? blocked
: access.channelId
? 'The API run sends to this channel even when it is not open.'
+ (typeName ? ' Channel type: ' + typeName + '.' : '')
+ (access.nsfw ? ' NSFW channel.' : '')
+ (channels > 1 ? ' Each send rotates to the next of the ' + channels + ' channels.' : '')
+ (slowmode ? ' Slowmode ' + slowmode + ' s.' : '')
+ (slowShort ? ' Legit delay is ' + legitDelay + ' s; raise it or use Rage.' : '')
: 'Add a channel ID in Compose before a run.',
state: webhookMode
? (access.webhookOk ? 'ok' : 'bad')
: (access.direct || blocked || !access.channelId ? 'bad' : slowShort ? 'warn' : 'ok'),
});
const board = data.queue || null;
rows.push({
key: 'messages',
label: 'Queue data',
value: messages.length ? messages.length + ' ready' : 'no messages',
detail: messages.length
? (board ? board.count + ' lines · ' + board.totalChars + ' chars · ' + (board.warnings ? board.warnings + ' long' : 'no long lines') + '. ' : '')
+ 'Run limit ' + Number(config.maxSends || 0) + '; ' + (config.dryRun ? 'dry run is on.' : 'live send is on.')
: 'Add at least one message in Compose.',
state: messages.length ? 'ok' : 'bad',
});
const repeats = data.repeats || null;
rows.push({
key: 'repeats',
label: 'Queue repeats',
value: repeats ? repeats.label : 'not checked',
detail: repeats
? repeats.detail + ' A repeated line sends the same message twice.'
: 'Open the panel or add a message to count repeats.',
state: !repeats ? 'info' : repeats.count ? 'warn' : 'ok',
});
const budget = data.budget || null;
rows.push({
key: 'budget',
label: 'Queue budget',
value: budget ? budget.count + ' queued · ' + (budget.limit > 0 ? 'limit ' + budget.limit : 'no limit') : 'not measured',
detail: budget
? 'Plan peak ' + budget.peak + ' per minute · ' + budget.label + '. ' + budget.detail
: 'Open the panel or add a message to see the queue budget.',
state: !budget ? 'info' : budget.state === 'over' || budget.state === 'hot' ? 'warn' : 'ok',
});
const nextUp = data.nextUp || null;
rows.push({
key: 'nextUp',
label: 'Next up',
value: nextUp && nextUp.hasNext ? nextUp.chars + ' chars · line ' + nextUp.index + '/' + nextUp.count : 'no next message',
detail: nextUp && nextUp.hasNext
? 'Pass ' + nextUp.passLabel + '. Starts with: ' + nextUp.text.slice(0, 80).replace(/\s+/g, ' ')
: 'Add one message per line in Compose. The preview never includes the token.',
state: nextUp && nextUp.hasNext ? 'ok' : 'info',
});
const receipt = data.receipt || null;
rows.push({
key: 'receipt',
label: 'Last run',
value: receipt && receipt.hasRun ? receipt.sent + ' sent · ' + receipt.failed + ' failed' : 'no run yet',
detail: receipt && receipt.hasRun
? receipt.label + ' · ' + (receipt.dryRun ? 'dry run' : 'live send') + ' · ' + receipt.reason + ' Copy the receipt from the run deck.'
: 'Start a dry run. The run receipt appears after the run and never includes the token.',
state: !receipt || !receipt.hasRun ? 'info' : (receipt.failed || receipt.outcome === 'error') ? 'warn' : 'ok',
});
const pace = data.pace || null;
rows.push({
key: 'pace',
label: 'Send pace',
value: pace ? pace.count + ' in 60s' : 'not measured',
detail: pace
? (Number(pace.planPeak) > 0 ? 'Plan peak ' + Number(pace.planPeak) + ' per minute. ' : '')
+ 'Local soft cap ' + (pace.cap || 20) + ' per minute; it is not a Discord limit. '
+ (pace.level === 'high' ? 'Slow the queue down.' : 'Pace is under the cap.')
: 'Open the panel to measure the last minute.',
state: !pace ? 'info' : pace.level === 'high' ? 'warn' : 'ok',
});
rows.push({
key: 'mode',
label: 'Safety mode',
value: config.dryRun ? 'dry run' : 'live send',
detail: (config.dryRun
? 'Messages fill the box and clear. Nothing is sent.'
: 'Live send is on. A run writes to the open channel.')
+ (config.noPings ? ' No pings is on.' : '')
+ (config.silent ? ' Silent send is on.' : '')
+ (config.crosspost ? ' Publish announcement is on.' : '')
+ (config.deleteAfter ? ' Delete after send is on (' + config.deleteAfter + ' s).' : ''),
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
metaValue,
parseUpdateMeta,
// The panel reads the changelog entry of the offered version through
// updateText; it was documented in the tests but never exported.
updateText,
readUpdate,
browserLabel,
explainError,
buildReport,
latestFromJson,
fetchLatest,
firstNote,
sha256Hex,
checksumFor,
verifyChecksum,
UPDATE_FILE,
UPDATE_CHUNK,
UPDATE_MAX_BYTES,
digestHex,
httpsUrl,
releaseAssetUrlFor,
sumsUrlFor,
scriptVersion,
isFullUserscript,
downloadRange,
downloadUpdate,
};
});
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
const body = buildBody(content, opts, cid);
const spoilers = Array.isArray(opts.fileSpoilers) ? opts.fileSpoilers : [];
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
withComponents: Array.isArray(opts.components) && opts.components.length > 0,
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
availableTags: tags,
thread: json && json.thread_metadata
? {
archived: Boolean(json.thread_metadata.archived === true),
locked: Boolean(json.thread_metadata.locked === true),
autoArchive: Math.round(Number(json.thread_metadata.auto_archive_duration) || 0),
archiveTimestamp: clean(json.thread_metadata.archive_timestamp),
}
: null,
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
const spoilers = Array.isArray(opts.fileSpoilers) ? opts.fileSpoilers : [];
try {
embed = cleanEmbed(opts.embed);
components = cleanComponents(opts.components);
stickers = cleanStickerIds(opts.stickerIds);
meta = attachmentMeta(files, opts.fileAlts, spoilers);
} catch (error) {
return { ok: false, error: error.message };
}
const body = { name, message: { content } };
if (embed) body.message.embeds = [embed];
if (components) body.message.components = components;
if (stickers) body.message.sticker_ids = stickers;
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
messages.push({
id,
author,
content,
timestamp: item && item.timestamp ? String(item.timestamp) : '',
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
},
};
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
const roles = [];
for (const item of raw) {
const id = messageId(item && item.id);
if (!id) continue;
roles.push({
id,
name: clean(item && item.name) || id,
color: Math.max(0, Math.round(Number(item && item.color) || 0)),
position: Math.round(Number(item && item.position) || 0),
managed: Boolean(item && item.managed === true),
mentionable: Boolean(item && item.mentionable === true),
everyone: id === snowflake(opts.guildId),
});
}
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
return {
ok: true,
id,
channelId: channelId(opts.channelId),
author,
content: json && typeof json.content === 'string' ? json.content : '',
timestamp: json && json.timestamp ? String(json.timestamp) : '',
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
if (!Object.keys(body).length) return { ok: false, error: 'Add a channel change first.' };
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
return {
ok: true,
id: messageId(json && json.id) || channelId(opts.channelId),
name: clean(json && json.name) || body.name || '',
topic: clean(topicValue).slice(0, 1024),
nsfw: typeof (json && json.nsfw) === 'boolean' ? json.nsfw : Boolean(body.nsfw),
slowmode: slowmode(json && json.rate_limit_per_user !== undefined ? json.rate_limit_per_user : body.rate_limit_per_user),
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
if (!text.trim()) throw new Error('Add the new message text.');
if (text.length > 2000) throw new Error('New message text is over 2000 characters.');
const body = { content: text };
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
body = editBody(opts.content, { noPings: opts.noPings === true });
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
body = editBody(opts.content, { noPings: opts.noPings === true });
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
guildMembersSearchUrl,
guildMemberUrl,
guildRolesUrl,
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
guildMember,
guildRoles,
guildRoleMemberCounts,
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
addThreadMember,
removeThreadMember,
joinThread,
leaveThread,
bulkDelete,
createInvite,
listInvites,
deleteInvite,
editBody,
editMessage,
editWebhookMessage,
verifyChannel,
runKeyFor,
runKeyAllows,
startCheck,
target,
};
});
'use strict';
// The panel frame: the flat stylesheet and the markup that never changes.
// ui.js owns state and paint. This module owns the shell for both mounts.
const DS_UI_SHELL = (function () {
function render(version) {
return `
<style>:host{all:initial;display:block}*{box-sizing:border-box}.shell{width:404px;max-width:calc(100vw - 28px);max-height:calc(100vh - 8px);overflow-x:hidden;overflow-y:auto;color:var(--ink);background:var(--paper);border:1px solid var(--line-strong);border-radius:14px;font-family:"Segoe UI",system-ui,-apple-system,sans-serif;font-size:13px;line-height:1.4;color-scheme:dark;animation:ds-in .18s cubic-bezier(.2,.8,.2,1) both}.shell[data-theme="paper"]{color-scheme:light}.shell[data-theme="night"]{color-scheme:dark;--paper:#171a18;--card:#1e2220;--soft:#242925;--ink:#edf2ec;--muted:#9ca59d;--line:#333a35;--line-strong:#485149;--accent:#63d69b;--on-accent:#0b1a11;--warn:#e6ad63;--bad:#ef8b80;--track:#2a302c}.shell[data-theme="paper"]{color-scheme:light;--paper:#f2efe6;--card:#fffdf7;--soft:#e9e4d8;--ink:#1b201c;--muted:#656b62;--line:#d9d3c5;--line-strong:#bdb6a6;--accent:#2f6b4f;--on-accent:#f8fff9;--warn:#9e5d22;--bad:#a13e34;--track:#ded9cc}.shell[data-theme="rgb"]{color-scheme:dark;--paper:#171a18;--card:#1e2220;--soft:#242925;--ink:#edf2ec;--muted:#9ca59d;--line:hsl(var(--ds-hue,160) 24% 28%);--line-strong:hsl(var(--ds-hue,160) 42% 44%);--accent:hsl(var(--ds-hue,160) 86% 62%);--on-accent:#08130d;--warn:#e6ad63;--bad:#ef8b80;--track:#2a302c;border-color:hsl(var(--ds-hue,160) 86% 62%);animation:ds-in .18s cubic-bezier(.2,.8,.2,1) both,ds-rgb-hue 12s linear infinite}.shell[data-theme="rgb"] .name{color:hsl(var(--ds-hue,160) 88% 74%)}.shell[data-theme="rgb"] .logo{background:hsl(var(--ds-hue,160) 86% 62%)}.shell{--paper:#171a18;--card:#1e2220;--soft:#242925;--ink:#edf2ec;--muted:#9ca59d;--line:#333a35;--line-strong:#485149;--accent:#63d69b;--on-accent:#0b1a11;--warn:#e6ad63;--bad:#ef8b80;--track:#2a302c}.shell[data-minimized="true"] .content{display:none}.shell[data-minimized="true"] .bar{border-bottom:0}.bar{position:sticky;top:0;z-index:4;display:flex;align-items:center;gap:10px;padding:11px 11px 11px 13px;background:var(--card);border-bottom:1px solid var(--line);cursor:grab;user-select:none}.bar:active{cursor:grabbing}.brand{display:flex;align-items:center;gap:9px;min-width:0;flex:1}.logo{width:30px;height:30px;flex:0 0 30px;display:grid;place-items:center;background:var(--accent);color:var(--on-accent);border-radius:8px;font:800 10px/1 ui-monospace,monospace;letter-spacing:.03em}.logo svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round}.name{font:700 13px/1.2 Georgia,"Times New Roman",serif;letter-spacing:.04em;white-space:nowrap}.name em{font:600 9px/1 ui-monospace,monospace;color:var(--muted);letter-spacing:0}.sub{color:var(--muted);font-size:10px;letter-spacing:.04em}.sub .by{color:var(--accent);font-weight:600}.mini{display:none;margin-left:6px;color:var(--muted);font:600 11px ui-monospace,monospace}.shell[data-minimized="true"] .mini{display:inline}.top-actions{display:flex;gap:4px}.icon{width:29px;height:29px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--muted);font:inherit;font-size:15px;cursor:pointer;display:grid;place-items:center}.icon:hover{border-color:var(--line);color:var(--ink);background:var(--soft)}.bar-button{min-height:28px;border:1px solid var(--line);border-radius:6px;background:var(--card);color:var(--muted);padding:0 7px;font:700 9px "Segoe UI",system-ui,sans-serif;letter-spacing:.04em;cursor:pointer}.bar-button:hover{background:var(--soft);color:var(--ink)}.bar-button[aria-pressed="true"]{color:var(--accent);border-color:var(--line-strong)}.shell[data-ui-mode="simple"] .cadence,.shell[data-ui-mode="simple"] .pace,.shell[data-ui-mode="simple"] .runway,.shell[data-ui-mode="simple"] .readiness{display:none}.shell[data-ui-mode="simple"] .field-group[data-advanced]{display:none}.shell[data-ui-mode="advanced"] .mode-note{display:none}.mode-note{margin:0 0 10px;color:var(--muted);font:600 10px/1.45 "Segoe UI",system-ui,sans-serif}.shell[data-ui-mode="advanced"] .content{animation:ds-mode-in 180ms ease-out both}@keyframes ds-mode-in{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion:reduce){.shell[data-ui-mode="advanced"] .content{animation:none}}.content{padding:14px}.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}.status-card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px 11px 9px}.status-head{display:flex;align-items:baseline;gap:8px;margin:0 0 8px;padding-bottom:7px;border-bottom:1px solid var(--line)}.status-head span{font:800 8px "Segoe UI",system-ui,sans-serif;letter-spacing:.13em;color:var(--muted)}.status-head b{margin-left:auto;font:600 9px ui-monospace,monospace;color:var(--muted)}.receipt{border:1px solid var(--line);border-left:3px solid var(--accent);border-radius:8px;background:var(--card);padding:9px 10px 8px;margin:0 0 9px}.receipt[hidden]{display:none}.receipt[data-state="warn"]{border-left-color:var(--warn)}.receipt-head{display:flex;align-items:baseline;gap:8px}.receipt-head span{font:800 8px "Segoe UI",system-ui,sans-serif;letter-spacing:.12em;color:var(--muted)}.receipt-head b{margin-left:auto;font:800 9px "Segoe UI",system-ui,sans-serif;letter-spacing:.06em;color:var(--accent)}.receipt[data-state="warn"] .receipt-head b{color:var(--warn)}.receipt-summary{margin:4px 0 6px;font:700 12px/1.3 "Segoe UI",system-ui,sans-serif;color:var(--ink)}.receipt-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px}.receipt-grid div{border-left:2px solid var(--line);padding-left:6px;min-width:0}.receipt-grid span{display:block;font:800 8px "Segoe UI",system-ui,sans-serif;letter-spacing:.08em;color:var(--muted)}.receipt-grid b{display:block;margin-top:1px;font:700 11px ui-monospace,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.receipt-actions{display:flex;gap:5px;margin-top:7px}.receipt-actions button{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:5px;padding:4px 7px;min-height:26px;font:600 9px "Segoe UI",system-ui,sans-serif;cursor:pointer}.receipt-actions button:hover{background:var(--soft)}.receipt-actions button.danger{color:var(--bad)}.receipt-note{margin:5px 0 0;color:var(--muted);font-size:8px;line-height:1.35}.preflight{margin:0 0 8px;padding:8px 9px;border:1px solid var(--line);border-left:2px solid var(--muted);border-radius:8px;background:var(--card)}.preflight[data-state="ready"]{border-left-color:var(--accent)}.preflight[data-state="check"]{border-left-color:var(--warn)}.preflight-head{display:flex;align-items:baseline;gap:8px}.preflight-head span{font:800 9px "Segoe UI",system-ui,sans-serif;letter-spacing:.1em;color:var(--muted);text-transform:lowercase}.preflight-head b{margin-left:auto;font:700 10px ui-monospace,monospace;color:var(--ink);text-transform:lowercase}.preflight[data-state="ready"] .preflight-head b{color:var(--accent)}.preflight[data-state="check"] .preflight-head b{color:var(--warn)}.preflight-detail{margin:5px 0 0;color:var(--muted);font-size:10px;line-height:1.4}.preflight-fixes{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}.preflight-fixes[hidden]{display:none}.preflight-fixes button{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:5px;padding:4px 8px;min-height:24px;font:600 9px "Segoe UI",system-ui,sans-serif;text-transform:lowercase;cursor:pointer;transition:color 140ms ease-out,background 140ms ease-out,transform 140ms ease-out}.preflight-fixes button:hover{background:var(--soft);color:var(--accent)}.preflight-fixes button:active{transform:translateY(1px)}.history{margin:0 0 8px;padding:8px 9px;border:1px solid var(--line);border-left:2px solid var(--accent);border-radius:8px;background:var(--card)}.history[hidden]{display:none}.history-head{display:flex;align-items:baseline;flex-wrap:wrap;gap:7px}.history-head span{font:800 8px "Segoe UI",system-ui,sans-serif;letter-spacing:.12em;color:var(--muted);text-transform:lowercase}.history-head b{font:700 9px ui-monospace,monospace;font-variant-numeric:tabular-nums;color:var(--accent)}.history-head button{margin-left:auto;border:1px solid var(--line);background:transparent;color:var(--muted);border-radius:5px;padding:3px 7px;min-height:24px;font:600 9px "Segoe UI",system-ui,sans-serif;cursor:pointer;transition:color 140ms ease-out,transform 140ms ease-out,border-color 140ms ease-out}.history-head button:hover{color:var(--ink);border-color:var(--muted);transform:translateY(-1px)}.history-head button + button{margin-left:0}.history-head button:active{transform:translateY(0) scale(.97)}.history-head button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}.history-summary{margin:4px 0 0;color:var(--muted);font:600 9px/1.35 ui-monospace,monospace;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.history-summary[hidden]{display:none}.history-list{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:3px}.history-list li{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font:600 10px/1.35 ui-monospace,monospace;font-variant-numeric:tabular-nums;color:var(--ink)}.history-list li[data-state="warn"]{color:var(--warn)}.history-note{margin:5px 0 0;color:var(--muted);font-size:8px;line-height:1.35}@media (prefers-reduced-motion:reduce){.history-head button{transition:none}.history-head button:hover,.history-head button:active{transform:none}}.readiness{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border:1px solid var(--line);border-radius:8px;background:var(--card);margin:0 0 7px;overflow:hidden}.ready-step{min-width:0;min-height:44px;border:0;border-right:1px solid var(--line);background:transparent;color:var(--ink);text-align:left;padding:6px 7px;cursor:pointer;font:inherit}.ready-step:last-child{border-right:0}.ready-step:hover{background:var(--soft)}.ready-step span{display:block;color:var(--muted);font:8px ui-monospace,monospace;letter-spacing:.06em}.ready-step b{display:block;margin-top:1px;font:800 9px "Segoe UI",system-ui,sans-serif;letter-spacing:.08em}.ready-step em{display:block;margin-top:1px;color:var(--muted);font:600 10px/1.2 ui-monospace,monospace;font-style:normal;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ready-step.ok em{color:var(--accent)}.ready-step.bad em{color:var(--bad)}.status-line{display:flex;align-items:center;gap:6px;min-width:0}.dot{width:7px;height:7px;flex:0 0 7px;border-radius:50%;background:var(--muted)}.dot.running{background:var(--accent);animation:ds-pulse 1.3s ease-in-out infinite}.dot.paused{background:var(--warn)}.dot.done{background:var(--accent)}.dot.error{background:var(--bad)}.state{font-size:10px;font-weight:800;letter-spacing:.12em}.tag{font-size:9px;font-weight:800;letter-spacing:.08em;padding:2px 5px;border:1px solid var(--line);border-radius:4px;color:var(--muted)}.tag.live{color:var(--bad);border-color:var(--bad)}.chan{margin-left:auto;color:var(--muted);font-size:10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:44%}.count-row{display:flex;align-items:baseline;gap:6px;margin-top:7px}.count{font:800 40px/1 Georgia,"Times New Roman",serif;letter-spacing:-.03em}.of{color:var(--muted);font:600 12px ui-monospace,monospace}.eta{margin-left:auto;color:var(--muted);font-size:10px;text-align:right;max-width:45%}.track{height:4px;background:var(--track);border-radius:2px;margin:8px 0 9px;overflow:hidden}.track i{display:block;height:100%;width:100%;background:var(--accent);transform:scaleX(0);transform-origin:left center;transition:transform .18s ease}.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:5px}.metrics div{border-left:2px solid var(--line);padding-left:7px}.metrics span{display:block;font-size:9px;font-weight:800;letter-spacing:.1em;color:var(--muted)}.metrics b{display:block;font:700 12px ui-monospace,monospace;margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.gap-range{margin:6px 0 0;color:var(--muted);font:600 9px/1.4 ui-monospace,monospace}.dry-run{margin:2px 0 0;color:var(--muted);font:600 9px/1.4 ui-monospace,monospace}.run-mix{margin:2px 0 0;color:var(--muted);font:600 9px/1.4 ui-monospace,monospace}.run-mix.bucket[data-state="ok"]{color:var(--accent)}.run-mix.bucket[data-state="empty"]{color:var(--bad)}.timeline{margin:2px 0 0;color:var(--muted);font:600 9px/1.4 ui-monospace,monospace}.start-line{margin:2px 0 0;color:var(--accent);font:600 9px/1.4 ui-monospace,monospace}.start-line[hidden]{display:none}.transport{display:grid;grid-template-columns:1.15fr 1fr 1fr;gap:6px;margin:9px 0 7px}.mode-row{display:flex;align-items:center;gap:6px;margin-top:7px;padding-top:7px;border-top:1px solid var(--line)}.mode-row>span{font-size:8px;font-weight:800;letter-spacing:.12em;color:var(--muted)}.mode-options{display:flex;gap:3px}.mode-option{border:1px solid var(--line);background:var(--card);color:var(--muted);border-radius:4px;font:800 9px "Segoe UI",system-ui,sans-serif;letter-spacing:.05em;padding:4px 7px;min-height:24px;cursor:pointer}.mode-option[aria-pressed="true"]{border-color:var(--accent);color:var(--ink);background:var(--soft)}.mode-option.rage[aria-pressed="true"]{border-color:var(--bad);color:var(--bad)}.mode-hint{margin-left:auto;color:var(--muted);font:8px ui-monospace,monospace;text-align:right}.budget{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border:1px solid var(--line);border-radius:6px;background:var(--card);margin:8px 0 0;overflow:hidden}.budget>div{min-width:0;padding:6px 7px;border-right:1px solid var(--line)}.budget>div:last-child{border-right:0}.budget span{display:block;color:var(--muted);font:800 8px "Segoe UI",system-ui,sans-serif;letter-spacing:.1em}.budget b{display:block;margin-top:1px;font:700 17px/1.1 ui-monospace,monospace;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.budget-state{margin:5px 0 0;color:var(--muted);font-size:9px;line-height:1.35}.budget-state b{color:var(--ink);font-weight:700}.budget[data-state="fits"] .budget-state b{color:var(--accent)}.budget[data-state="hot"] .budget-state b{color:var(--warn)}.budget[data-state="over"] .budget-state b{color:var(--bad)}.nextup{border-top:1px solid var(--line);margin-top:8px;padding-top:7px}.nextup-head{display:flex;align-items:baseline;gap:7px}.nextup-head span{font:800 8px "Segoe UI",system-ui,sans-serif;letter-spacing:.12em;color:var(--muted)}.nextup-head b{margin-left:auto;font:600 9px ui-monospace,monospace;color:var(--ink)}.nextup-text{margin:4px 0 0;font:600 11px/1.4 ui-monospace,monospace;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.nextup-meta{margin:2px 0 0;color:var(--muted);font-size:9px;line-height:1.35}.nextup[data-state="empty"] .nextup-text{color:var(--muted);font-weight:400}.cadence{border:1px solid var(--line);border-radius:8px;background:var(--card);padding:6px 8px 5px;margin:0 0 9px}.cadence-head{display:flex;align-items:baseline;gap:7px}.cadence-head span{font-size:8px;font-weight:800;letter-spacing:.12em;color:var(--muted)}.cadence-head b{margin-left:auto;font:600 9px ui-monospace,monospace;color:var(--muted)}.cadence-bars{display:flex;align-items:flex-end;gap:3px;height:30px;margin-top:4px;border-bottom:1px solid var(--line);padding-bottom:2px}.cadence-bars i{flex:1;min-width:3px;background:var(--accent);border-radius:1px 1px 0 0}.cadence-bars i.empty{background:var(--track);height:3px}.cadence-bars.hot i{background:var(--bad)}.cadence-axis{display:flex;align-items:baseline;gap:6px;color:var(--muted);font:8px ui-monospace,monospace;margin-top:3px}.cadence-axis b{margin-left:auto;font-weight:600}.runway{border:1px solid var(--line);border-radius:8px;background:var(--card);padding:7px 8px 6px;margin:0 0 9px}.runway-head{display:flex;align-items:baseline;gap:7px}.runway-head span{font-size:8px;font-weight:800;letter-spacing:.12em;color:var(--muted)}.runway-head b{margin-left:auto;font:600 9px ui-monospace,monospace;color:var(--ink)}.runway-track{position:relative;height:25px;margin:6px 1px 2px;border-bottom:1px solid var(--line);background:none}.runway-tick{position:absolute;bottom:2px;width:2px;height:11px;background:var(--accent);border-radius:1px 1px 0 0}.runway-tick.break{height:18px;width:3px;background:var(--warn)}.runway-track.empty{background:none}.runway-track.empty::after{content:"No sends planned";position:absolute;left:0;bottom:5px;color:var(--muted);font:9px ui-monospace,monospace}.runway-axis{display:flex;justify-content:space-between;gap:6px;color:var(--muted);font:8px ui-monospace,monospace;margin-top:3px}.runway-detail{color:var(--muted);font-size:9px;line-height:1.35;margin:4px 0 0}.btn{min-height:33px;border:1px solid var(--line-strong);border-radius:7px;background:var(--card);color:var(--ink);font:700 11px "Segoe UI",system-ui,sans-serif;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:5px}.btn svg{width:12px;height:12px;fill:currentColor}.btn:hover:not(:disabled){background:var(--soft)}.btn:disabled{opacity:.4;cursor:default}.btn.primary{background:var(--accent);color:var(--on-accent);border-color:var(--accent)}.btn.primary:hover:not(:disabled){filter:brightness(1.08);background:var(--accent)}.btn.danger{color:var(--bad);border-color:color-mix(in srgb,var(--bad) 45%,var(--line))}.notice{border:1px solid var(--warn);border-left-width:3px;color:var(--ink);background:var(--card);border-radius:6px;padding:7px 8px;margin-bottom:9px;font-size:11px}.notice.bad{border-color:var(--bad)}.notice[hidden]{display:none}.api-box{border:1px solid var(--line);border-radius:8px;background:var(--card);padding:8px;margin-bottom:10px}.api-head{display:flex;justify-content:space-between;color:var(--muted);font-size:9px;font-weight:800;letter-spacing:.08em;margin-bottom:6px}.seg.api-mode{grid-template-columns:1fr 1fr;margin:0 0 8px}.api-fields[hidden]{display:none}.api-actions button[hidden],.token-row button[hidden]{display:none}.recent-channels{display:flex;flex-wrap:wrap;gap:4px;margin:-4px 0 8px}.recent-channels[hidden]{display:none}.recent-channels button{border:1px solid var(--line);background:var(--card);color:var(--muted);border-radius:5px;padding:4px 8px;min-height:24px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;font:600 9px "Segoe UI",system-ui,sans-serif;transition:color .14s ease,background .14s ease,transform .14s ease}.recent-channels button:hover{color:var(--ink);background:var(--soft)}.recent-channels button:active{transform:translateY(1px)}.recent-channels button[aria-pressed="true"]{color:var(--ink);border-color:var(--line-strong);background:var(--soft)}@media (prefers-reduced-motion:reduce){.recent-channels button{transition:none}}.token-state{display:flex;align-items:center;gap:6px;margin:0 0 6px;color:var(--muted);font-size:9px;line-height:1.35}.token-state.ok{color:var(--accent)}.token-state.bad{color:var(--bad)}.token-state button{margin-left:auto;flex:0 0 auto;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:4px;padding:3px 5px;min-height:24px;font:600 9px "Segoe UI",system-ui,sans-serif;cursor:pointer}.token-state button:hover{background:var(--soft)}.update-bar{display:flex;align-items:center;flex-wrap:wrap;gap:7px;border:1px solid var(--accent);border-left-width:3px;background:var(--card);border-radius:6px;padding:7px 8px;margin-bottom:9px;font-size:10px}.update-bar[hidden]{display:none}.update-bar span{min-width:0}.update-bar b{display:block;font-size:10px}.update-bar small{display:block;color:var(--muted);font-size:8px}.update-bar a{margin-left:auto;flex:0 0 auto;color:var(--on-accent);background:var(--accent);border-radius:4px;padding:4px 6px;min-height:24px;display:inline-flex;align-items:center;font-weight:700;text-decoration:none}.update-bar .update-acts{margin-left:auto;display:inline-flex;align-items:center;gap:6px;flex:0 0 auto}.update-bar .update-acts a{margin-left:0}.update-bar button{flex:0 0 auto;border:1px solid var(--line-strong);background:var(--card);color:var(--ink);border-radius:4px;padding:4px 6px;min-height:24px;font:700 10px "Segoe UI",system-ui,sans-serif;cursor:pointer}.update-bar button:hover:not(:disabled){background:var(--soft)}.update-bar button:disabled{opacity:.5;cursor:default}.preset-head{display:flex;align-items:flex-start;gap:8px;margin-bottom:7px}.preset-head b{display:block;font-size:12px}.preset-head small{display:block;color:var(--muted);font-size:9px;margin-top:1px}.preset-head button{margin-left:auto;flex:0 0 auto;border:1px solid var(--line-strong);background:var(--card);color:var(--ink);border-radius:5px;padding:5px 7px;min-height:24px;font:700 9px "Segoe UI",system-ui,sans-serif;cursor:pointer}.preset-head button:hover:not(:disabled){background:var(--soft)}.preset-head button:disabled{opacity:.4}.preset-group{margin:0 0 9px}.preset-group>span{display:block;color:var(--muted);font-size:8px;font-weight:800;letter-spacing:.1em;margin-bottom:4px}.preset-find{display:flex;align-items:flex-end;gap:8px;margin-bottom:9px}.preset-find .field{flex:1;min-width:0;margin-bottom:0}.preset-find>span{flex:0 0 auto;color:var(--muted);font:9px ui-monospace,monospace;padding-bottom:7px}.preset-grid{display:grid;grid-template-columns:1fr;gap:5px}.preset{display:block;width:100%;min-width:0;text-align:left;border:1px solid var(--line);border-radius:5px;background:var(--card);color:var(--ink);padding:7px 8px;cursor:pointer}.preset:hover{border-color:var(--line-strong);background:var(--soft)}.preset b{display:flex;align-items:baseline;gap:6px;color:var(--muted);font-size:9px;font-weight:700;margin-bottom:3px}.preset b span{margin-left:auto;font-weight:500;font-size:8px;letter-spacing:0}.preset code,.preset pre{display:block;margin:0;color:var(--ink);font:10px/1.5 ui-monospace,"SFMono-Regular",Consolas,monospace;white-space:pre;overflow-x:auto;overflow-y:hidden;max-width:100%}.preset pre{max-height:none}.preset-empty{border:1px dashed var(--line-strong);border-radius:5px;color:var(--muted);font-size:10px;padding:12px 8px;text-align:center;margin:0}.preset-empty[hidden]{display:none}.preset-note{color:var(--muted);font-size:8px;line-height:1.4;margin:7px 0 0}.token-row{display:flex;gap:4px;margin-top:4px}.token-row input{flex:1;min-width:0;margin-top:0}.token-row button,.api-actions button{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:5px;font:600 10px "Segoe UI",system-ui,sans-serif;padding:5px 7px;min-height:26px;cursor:pointer}.token-row button:hover,.api-actions button:hover{background:var(--soft)}.api-actions{display:grid;grid-template-columns:1fr 1fr;gap:5px;margin:2px 0 6px}.api-name{margin:0;font-size:10px;color:var(--muted)}.api-name.ok{color:var(--accent)}.api-name.bad{color:var(--bad)}.api-user{margin:0 0 6px;font-size:10px;color:var(--muted)}.api-user.ok{color:var(--accent)}.api-user.warn{color:var(--warn)}.api-user.bad{color:var(--bad)}.api-user[hidden]{display:none}.channel-pick{margin:0 0 8px}.channel-pick[hidden]{display:none}.channel-pick input,.channel-pick select{width:100%}.channel-pick input{margin-bottom:5px}.channel-pick-hint{margin:4px 0 0;color:var(--muted);font-size:9px;line-height:1.35}.channel-pick-hint[hidden]{display:none}.thread-box{margin:8px 0 0;padding:8px;border:1px solid var(--line);border-radius:8px;background:var(--soft)}.thread-box[hidden]{display:none}.thread-head{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:6px;font-size:10px;color:var(--muted)}.thread-head span{color:var(--ink);font-weight:700;letter-spacing:.04em;text-transform:lowercase}.thread-head small{text-align:right}.thread-box .field{margin-bottom:6px}.thread-box .field[hidden]{display:none}.thread-box button{width:100%;min-height:30px;padding:0 10px;font:inherit;font-size:10px;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:7px;cursor:pointer}.thread-box button:hover{background:var(--soft)}.thread-box button:disabled{opacity:.6;cursor:default}.api-note{margin:5px 0 0;font-size:9px;color:var(--muted)}.slowmode-match{display:flex;align-items:center;gap:8px;margin:2px 0 9px;padding:7px 9px;border:1px solid var(--warn);border-radius:7px;background:var(--card);color:var(--muted);font-size:11px;line-height:1.35}.slowmode-match[hidden]{display:none}.slowmode-match span{flex:1;min-width:0}.slowmode-match b{color:var(--ink);font-weight:700}.slowmode-match button{flex:0 0 auto;min-height:28px;border:1px solid var(--line-strong);background:var(--soft);color:var(--ink);border-radius:6px;padding:4px 9px;font:700 10px "Segoe UI",system-ui,sans-serif;text-transform:lowercase;cursor:pointer;transition:background .16s ease,transform .16s ease}.slowmode-match button:hover{background:var(--card);transform:translateY(-1px)}@media (prefers-reduced-motion:reduce){.slowmode-match button{transition:none}}.tabs{display:grid;grid-template-columns:repeat(5,1fr);border-bottom:1px solid var(--line);gap:2px}.tab{width:100%;min-height:38px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--muted);font:700 10px "Segoe UI",system-ui,sans-serif;letter-spacing:.06em;padding:8px 4px 7px;cursor:pointer}.tab:hover{color:var(--ink);background:var(--soft)}.tab[aria-selected="true"]{color:var(--ink);border-bottom-color:var(--accent)}.pane{padding-top:10px}.pane[hidden]{display:none}.field{display:block;color:var(--muted);font-size:9px;font-weight:800;letter-spacing:.08em;margin-bottom:8px}.field[hidden]{display:none}.field>span{float:right;font-weight:500;letter-spacing:0;color:var(--muted);text-transform:none}.field,.field>span,label.field{user-select:text;-webkit-user-select:text}#apiChannel,#apiToken,#messages,#variables{user-select:text;-webkit-user-select:text;pointer-events:auto;cursor:text}textarea,input[type="number"],input[type="text"],input[type="password"],input[type="search"]{display:block;width:100%;margin-top:4px;border:1px solid var(--line);border-radius:6px;background:var(--card);color:var(--ink);font:12px/1.45 ui-monospace,"SFMono-Regular",Consolas,monospace;padding:7px 8px}textarea{resize:vertical;min-height:96px;max-height:190px}textarea.vars-box{min-height:48px;max-height:120px}textarea:focus,input:focus,button:focus-visible{outline:2px solid var(--accent);outline-offset:1px}input[type="number"]{height:29px}.meta-row{display:flex;justify-content:space-between;color:var(--muted);font:10px ui-monospace,monospace;margin:-3px 0 7px}.tpl-row{margin:0 0 8px}.tpl-tools{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:5px;align-items:center;margin-top:3px}.tpl-tools select{min-width:0;height:26px;padding:0 6px;font:inherit;font-size:10px;color:inherit;background:transparent;border:1px solid var(--line);border-radius:6px}.tpl-tools button,.tpl-io button{height:26px;padding:0 8px;font:inherit;font-size:10px;cursor:pointer;color:var(--muted);background:transparent;border:1px solid var(--line);border-radius:6px;transition:transform 160ms ease,opacity 160ms ease}.tpl-tools button:hover,.tpl-io button:hover{color:inherit;transform:translateY(-1px)}.tpl-tools button:active,.tpl-io button:active{transform:translateY(0) scale(.98)}.tpl-io{display:flex;flex-wrap:wrap;gap:5px;justify-content:flex-end;margin-top:4px}.tpl-line{margin:4px 0 0;color:var(--muted);font:600 9px/1.4 ui-monospace,monospace}@media (prefers-reduced-motion:reduce){.tpl-tools button,.tpl-io button{transition:none}}.attach-box{border:1px solid var(--line);border-radius:6px;background:var(--card);margin:0 0 9px;padding:7px 8px}.attach-head{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:5px;font-size:10px;color:var(--muted)}.attach-head span{color:var(--ink);font-weight:700;letter-spacing:.04em;text-transform:lowercase}.attach-head small{text-align:right}.attach-row{display:flex;gap:6px;align-items:center}.attach-row input[type="file"]{flex:1;min-width:0;font-size:10px;color:var(--muted)}.attach-row button{flex:0 0 auto;min-height:26px;padding:0 8px;font:inherit;font-size:10px;color:var(--muted);background:transparent;border:1px solid var(--line);border-radius:6px;cursor:pointer}.attach-row button:hover{color:inherit;background:var(--soft)}.attach-row button[hidden]{display:none}.attach-list{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:4px}.attach-list li{display:block;padding:4px 6px;border:1px solid var(--line);border-radius:6px;background:var(--soft);font-size:10px}.attach-main{display:flex;align-items:center;gap:6px}.attach-alt{width:100%;margin:4px 0 0;min-height:24px;padding:2px 6px;font:inherit;font-size:10px;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:5px}.attach-alt::placeholder{color:var(--muted)}.attach-alt:focus-visible{outline:2px solid var(--accent);outline-offset:1px}.attach-spoiler{display:inline-flex;align-items:center;gap:3px;flex:0 0 auto;font-size:9px;color:var(--muted);cursor:pointer}.attach-spoiler input{width:12px;height:12px;margin:0;accent-color:var(--accent)}.format-row{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 5px}.format-row button{min-height:24px;padding:0 7px;font:inherit;font-size:10px;color:var(--muted);background:transparent;border:1px solid var(--line);border-radius:5px;cursor:pointer}.format-row button:hover{color:var(--ink);background:var(--soft)}.format-row button:focus-visible{outline:2px solid var(--accent);outline-offset:1px}.attach-list .attach-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ink)}.attach-list .attach-size{color:var(--muted);font:600 9px ui-monospace,monospace}.attach-list button{flex:0 0 auto;min-height:22px;padding:0 6px;font:inherit;font-size:9px;color:var(--bad);background:transparent;border:1px solid var(--line);border-radius:5px;cursor:pointer}.attach-list button:hover{background:var(--card)}.attach-box.dragging{border-color:var(--accent);background:var(--soft)}.attach-box.dragging .attach-head span{color:var(--accent)}.attach-thumb{width:26px;height:26px;flex:0 0 auto;object-fit:cover;border:1px solid var(--line);border-radius:4px;background:var(--card)}.attach-kind{width:26px;height:26px;flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;border:1px solid var(--line);border-radius:4px;background:var(--card);color:var(--muted);font:700 8px ui-monospace,monospace;letter-spacing:.02em}.poll-box{border:1px solid var(--line);border-radius:6px;background:var(--card);margin:0 0 9px}.poll-box summary{display:flex;justify-content:space-between;align-items:baseline;gap:8px;padding:7px 8px;cursor:pointer;list-style:none;font-size:10px;color:var(--muted)}.poll-box summary::-webkit-details-marker{display:none}.poll-box summary span{color:var(--ink);font-weight:700;letter-spacing:.04em;text-transform:lowercase}.poll-box summary span::before{content:'▸ ';color:var(--muted)}.poll-box[open] summary span::before{content:'▾ '}.poll-box summary small{text-align:right}.poll-box[data-state="on"] summary small{color:var(--accent)}.poll-box[data-state="bad"] summary small{color:var(--bad)}.poll-box summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:4px}.poll-body{padding:0 8px 8px;display:grid;gap:7px}.poll-body .field{margin-bottom:0}.poll-body textarea{min-height:58px;max-height:120px}.embed-box{border:1px solid var(--line);border-radius:6px;background:var(--card);margin:0 0 9px}.embed-box summary{display:flex;justify-content:space-between;align-items:baseline;gap:8px;padding:7px 8px;cursor:pointer;list-style:none;font-size:10px;color:var(--muted)}.embed-box summary::-webkit-details-marker{display:none}.embed-box summary span{color:var(--ink);font-weight:700;letter-spacing:.04em;text-transform:lowercase}.embed-box summary span::before{content:'▸ ';color:var(--muted)}.embed-box[open] summary span::before{content:'▾ '}.embed-box summary small{text-align:right}.embed-box[data-state="on"] summary small{color:var(--accent)}.embed-box[data-state="bad"] summary small{color:var(--bad)}.embed-box summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:4px}.embed-body{padding:0 8px 8px;display:grid;gap:7px}.embed-body .field{margin-bottom:0}.embed-body textarea{min-height:58px;max-height:120px}.embed-preview{display:flex;gap:8px;border:1px solid var(--line);border-radius:6px;background:var(--soft);padding:8px;overflow:hidden}.embed-preview[hidden]{display:none}.embed-color-bar{width:4px;border-radius:2px;background:var(--line);flex:none}.embed-preview-body{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:'title thumb' 'desc thumb' 'fields thumb' 'footer thumb';gap:3px 8px;min-width:0;flex:1}.embed-preview-body b{grid-area:title;font-size:11px;color:var(--ink);overflow-wrap:anywhere}.embed-preview-body p{grid-area:desc;margin:0;font-size:10px;color:var(--muted);white-space:pre-wrap;overflow-wrap:anywhere}.embed-preview-fields{grid-area:fields;font-size:9px;color:var(--muted);white-space:pre-wrap;overflow-wrap:anywhere}.embed-preview-fields[hidden]{display:none}.embed-preview-footer{grid-area:footer;display:flex;align-items:center;gap:4px;min-width:0}.embed-preview-footer[hidden]{display:none}.embed-preview-footer small{font-size:9px;color:var(--muted);overflow-wrap:anywhere}.embed-preview-footer small[hidden]{display:none}.embed-preview-icon{width:14px;height:14px;object-fit:cover;border-radius:3px;flex:none}.embed-preview-icon[hidden]{display:none}.embed-preview-thumb{grid-area:thumb;align-self:start;width:44px;height:44px;object-fit:cover;border-radius:4px}.embed-preview-thumb[hidden]{display:none}.embed-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:5px}.embed-actions button{font:inherit;font-size:10px;color:var(--muted);background:transparent;border:1px solid var(--line);border-radius:4px;padding:3px 8px;cursor:pointer}.embed-actions button:hover{color:var(--ink);border-color:var(--muted)}.embed-actions button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}.embed-fields{display:grid;gap:5px}.embed-fields-head{display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:10px;color:var(--muted)}.embed-fields-head span{color:var(--ink);font-weight:700;letter-spacing:.04em;text-transform:lowercase}.embed-fields-list{display:grid;gap:5px}.embed-field-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px;border:1px solid var(--line);border-radius:5px;background:var(--soft);padding:5px}.embed-field-row input[type="text"]{width:100%;min-width:0;margin:0;min-height:28px;padding:4px 6px;font-size:10px}.embed-field-row button{font:inherit;font-size:12px;line-height:1;color:var(--muted);background:transparent;border:1px solid var(--line);border-radius:4px;padding:4px 7px;cursor:pointer}.embed-field-row button:hover{color:var(--bad);border-color:var(--bad)}.embed-field-row button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}.embed-field-row [data-embed-field="value"]{grid-column:1 / -1}.embed-inline{grid-column:1 / -1;display:inline-flex;align-items:center;gap:5px;font-size:9px;color:var(--muted);cursor:pointer}.embed-inline input{width:12px;height:12px;margin:0;accent-color:var(--accent)}.embed-fields>button{justify-self:start;font:inherit;font-size:10px;color:var(--muted);background:transparent;border:1px solid var(--line);border-radius:4px;padding:3px 8px;cursor:pointer}.embed-fields>button:hover{color:var(--ink);border-color:var(--muted)}.embed-fields>button:disabled{opacity:.45;cursor:not-allowed}.embed-fields>button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}.button-row [data-button-field="url"]{grid-column:1 / -1}.buttons-preview{display:flex;flex-wrap:wrap;gap:5px}.buttons-preview span{display:inline-flex;align-items:center;min-height:24px;max-width:100%;padding:0 10px;border:1px solid var(--line);border-radius:4px;background:var(--soft);color:var(--ink);font-size:10px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.theme-preview{display:flex;align-items:center;justify-content:center;min-height:44px;border:1px solid var(--line);border-radius:6px;overflow:hidden}.theme-preview[hidden]{display:none}.theme-preview span{font-size:10px;font-weight:700;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.45)}.theme-preview[data-base="2"] span{color:#111;text-shadow:none}.tag-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:4px}.tag-row[hidden]{display:none}.tag-row button{font:inherit;font-size:10px;color:var(--muted);background:transparent;border:1px solid var(--line);border-radius:4px;padding:3px 8px;cursor:pointer}.tag-row button:hover{color:var(--ink);border-color:var(--muted)}.tag-row button:disabled{opacity:.6;cursor:default}.tag-row button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}.tag-row button[aria-pressed="true"]{color:var(--accent);border-color:var(--accent);background:var(--card)}.tag-note{font-size:9px;color:var(--muted)}.tag-chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px}.tag-chips[hidden]{display:none}.tag-chip{font:inherit;font-size:9px;color:var(--muted);background:var(--soft);border:1px solid var(--line);border-radius:999px;padding:2px 8px;cursor:pointer}.tag-chip:hover{color:var(--ink);border-color:var(--muted)}.tag-chip[aria-pressed="true"]{color:var(--accent);border-color:var(--accent);background:var(--card)}.tag-chip:focus-visible{outline:2px solid var(--accent);outline-offset:2px}.forward-box{margin:8px 0 0}.pin-list{display:flex;flex-direction:column;gap:4px;margin-top:6px;min-width:0}.pin-list[hidden]{display:none}.pin-row{display:flex;align-items:center;gap:6px;padding:5px 6px;border:1px solid var(--line);border-radius:6px;background:var(--soft)}.pin-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}.pin-main b{font-size:10px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pin-main span{font-size:10px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pin-main small{font-size:9px;color:var(--muted)}.pin-row button{flex:0 0 auto;min-height:24px;padding:0 7px;font:inherit;font-size:9px;color:var(--muted);background:transparent;border:1px solid var(--line);border-radius:6px;cursor:pointer}.pin-row button:hover{color:inherit;background:var(--card)}.pin-row button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}.pin-row button[data-armed="1"]{color:var(--bad);border-color:var(--bad)}.pin-row button:disabled{opacity:.6;cursor:default}.pin-row[hidden]{display:none}.recent-pick{flex:0 0 auto;width:14px;height:14px;margin:0;accent-color:var(--accent);cursor:pointer}.recent-actions{display:flex;gap:4px;flex:0 0 auto}.embed-time{margin:0}.queue-board{border:1px solid var(--line);border-radius:6px;background:var(--card);margin:0 0 9px}.queue-head{display:flex;align-items:baseline;gap:7px;padding:6px 8px 5px;border-bottom:1px solid var(--line)}.queue-head span{color:var(--muted);font:800 9px "Segoe UI",system-ui,sans-serif;letter-spacing:.08em}.queue-head b{margin-left:auto;color:var(--muted);font:600 9px ui-monospace,monospace}.queue-list{list-style:none;margin:0;padding:0;max-height:96px;overflow:auto}.queue-row{display:grid;grid-template-columns:22px minmax(0,1fr) auto 38px auto;gap:6px;align-items:baseline;padding:4px 8px;border-bottom:1px solid var(--line)}.queue-row:last-child{border-bottom:0}.queue-state{font:700 8px "Segoe UI",system-ui,sans-serif;letter-spacing:.04em;color:var(--muted);text-transform:lowercase;opacity:0;transform:translateY(2px);transition:opacity .14s ease,transform .14s ease}.queue-row[data-line-state] .queue-state{opacity:1;transform:none}.queue-row[data-line-state="sent"] .queue-state{color:var(--accent)}.queue-row[data-line-state="dry"] .queue-state{color:var(--muted)}.queue-row[data-line-state="failed"] .queue-state{color:var(--bad)}.queue-row[data-line-state="sending"] .queue-state{color:var(--warn)}.queue-row[data-line-state="skipped repeat"] .queue-state{color:var(--warn)}.queue-actions{display:inline-flex;align-items:baseline;gap:1px}.queue-move{border:0;background:none;color:var(--muted);cursor:pointer;font:600 11px/1 ui-monospace,monospace;padding:2px 2px;border-radius:4px;min-height:20px;min-width:14px;text-align:center;transition:color .14s ease,background .14s ease,transform .14s ease}.queue-move:hover{color:var(--accent);background:var(--soft)}.queue-move:active{transform:scale(.92)}.queue-move:focus-visible{outline:2px solid var(--accent);outline-offset:1px}@media (prefers-reduced-motion:reduce){.queue-move,.queue-del{transition:none}}.queue-del{border:0;background:none;color:var(--muted);cursor:pointer;font:600 12px/1 ui-monospace,monospace;padding:2px 3px;border-radius:4px;min-height:20px;transition:color .14s ease,background .14s ease,transform .14s ease}.queue-del:hover{color:var(--bad);background:var(--soft)}.queue-del:active{transform:scale(.92)}.queue-del:focus-visible{outline:2px solid var(--accent);outline-offset:1px}.queue-tools{display:flex;flex-wrap:wrap;gap:4px;padding:6px 8px;border-top:1px solid var(--line)}.queue-tools button{border:1px solid var(--line);background:var(--card);color:var(--muted);border-radius:5px;padding:4px 8px;min-height:24px;font:600 9px "Segoe UI",system-ui,sans-serif;text-transform:lowercase;cursor:pointer;transition:color .14s ease,background .14s ease,transform .14s ease}.queue-tools button:hover{color:var(--ink);background:var(--soft)}.queue-tools button:active{transform:translateY(1px)}.queue-filter{display:flex;align-items:center;gap:5px;padding:5px 8px;border-bottom:1px solid var(--line)}.queue-filter input{flex:1 1 auto;min-width:0;min-height:26px;font:600 10px "Segoe UI",system-ui,sans-serif}.queue-filter button{border:1px solid var(--line);background:var(--card);color:var(--muted);border-radius:5px;padding:4px 8px;min-height:24px;font:600 9px "Segoe UI",system-ui,sans-serif;text-transform:lowercase;cursor:pointer;transition:color .14s ease,background .14s ease,transform .14s ease}.queue-filter button:hover{color:var(--ink);background:var(--soft)}.queue-filter button:active{transform:translateY(1px)}.queue-filter button[hidden]{display:none}@media (prefers-reduced-motion:reduce){.queue-del,.queue-tools button,.queue-filter button{transition:none}}@media (prefers-reduced-motion:reduce){.preflight-fixes button{transition:none}.preflight-fixes button:active{transform:none}}.draft-save{display:flex;gap:5px;padding:0 8px 6px}.draft-save input{flex:1 1 auto;min-width:0;min-height:28px;border:1px solid var(--line);background:var(--bg);color:var(--ink);border-radius:5px;padding:4px 7px;font:600 10px "Segoe UI",system-ui,sans-serif}.draft-save input:focus-visible{outline:2px solid var(--accent);outline-offset:1px}.draft-save button{border:1px solid var(--line);background:var(--card);color:var(--muted);border-radius:5px;padding:4px 8px;min-height:28px;font:600 10px "Segoe UI",system-ui,sans-serif;cursor:pointer;transition:color 140ms ease-out,transform 140ms ease-out,border-color 140ms ease-out}.draft-save button:hover{color:var(--ink);background:var(--soft);border-color:var(--muted);transform:translateY(-1px)}.draft-save button:active{transform:translateY(0) scale(.97)}.tpl-row .tpl-save{padding:5px 0 0}.drafts{border-top:1px solid var(--line);padding:6px 8px}.drafts[hidden]{display:none}.drafts-head{display:flex;align-items:baseline;gap:7px}.drafts-head span{color:var(--muted);font:800 8px "Segoe UI",system-ui,sans-serif;letter-spacing:.08em}.drafts-head b{margin-left:auto;color:var(--muted);font:600 9px ui-monospace,monospace}.draft-list{list-style:none;margin:5px 0 0;padding:0;display:grid;gap:4px}.draft-row{display:grid;grid-template-columns:minmax(0,1fr) auto auto auto;gap:5px;align-items:center}.draft-row b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:700 10px "Segoe UI",system-ui,sans-serif}.draft-row small{color:var(--muted);font:600 9px ui-monospace,monospace;white-space:nowrap}.draft-row button{border:1px solid var(--line);background:transparent;color:var(--muted);border-radius:4px;padding:3px 6px;min-height:24px;cursor:pointer;font:600 9px "Segoe UI",system-ui,sans-serif;transition:color 140ms ease-out,transform 140ms ease-out,border-color 140ms ease-out}.draft-row button:hover{color:var(--ink);border-color:var(--muted);transform:translateY(-1px)}.draft-row button:active{transform:translateY(0) scale(.97)}.draft-row button:focus-visible,.draft-save button:focus-visible{outline:2px solid var(--accent);outline-offset:1px}@media (prefers-reduced-motion:reduce){.draft-save button,.draft-row button{transition:none}.draft-save button:hover,.draft-save button:active,.draft-row button:hover,.draft-row button:active{transform:none}}.queue-num{color:var(--muted);font:600 8px ui-monospace,monospace}.queue-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:10px/1.4 ui-monospace,monospace}.queue-len{color:var(--muted);font:600 9px ui-monospace,monospace;text-align:right}.queue-row.long .queue-len{color:var(--warn)}.queue-row.long .queue-text{color:var(--warn)}.queue-empty{color:var(--muted);font-size:9px;line-height:1.4;margin:0;padding:7px 8px}.queue-empty[hidden]{display:none}.queue-error{color:var(--bad);font-size:9px;line-height:1.4;margin:0;padding:0 8px 6px}.queue-error[hidden]{display:none}.two{display:grid;grid-template-columns:1fr 1fr;gap:8px}.seg{display:grid;grid-template-columns:repeat(3,1fr);gap:3px;margin-top:4px;float:none}.seg button{border:1px solid var(--line);background:var(--card);color:var(--muted);font:600 9px "Segoe UI",system-ui,sans-serif;border-radius:5px;padding:5px 2px;min-height:26px;cursor:pointer}.seg button[aria-pressed="true"]{background:var(--soft);color:var(--ink);border-color:var(--line-strong)}.tokens{display:flex;align-items:center;flex-wrap:wrap;gap:4px;margin:1px 0 9px}.tokens>span{font-size:8px;font-weight:800;letter-spacing:.1em;color:var(--muted);margin-right:2px}.tokens button{border:1px dashed var(--line-strong);background:transparent;color:var(--muted);border-radius:4px;font:9px ui-monospace,monospace;padding:3px 5px;min-height:24px;cursor:pointer}.tokens button:hover{color:var(--ink);border-style:solid}.preview{margin-top:4px;height:58px;overflow:hidden;border:1px solid var(--line);border-radius:6px;background:var(--card);padding:4px 6px;font:10px/1.5 ui-monospace,monospace;color:var(--muted)}.preview p{margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.preview b{color:var(--ink);font-weight:600}.switch{display:flex;align-items:center;gap:7px;margin:2px 0 9px;cursor:pointer}.switch input{position:absolute;opacity:0;width:1px;height:1px}.switch i{width:29px;height:16px;flex:0 0 29px;border-radius:8px;background:var(--track);border:1px solid var(--line-strong);position:relative}.switch i::after{content:"";position:absolute;width:10px;height:10px;left:2px;top:2px;border-radius:50%;background:var(--muted);transition:transform .16s ease}.switch input:checked + i{background:var(--accent);border-color:var(--accent)}.switch input:checked + i::after{transform:translateX(13px);background:var(--on-accent)}.switch input:focus-visible + i{outline:2px solid var(--accent);outline-offset:2px}.switch b{display:block;font-size:11px;color:var(--ink)}.switch small{display:block;font-size:9px;color:var(--muted)}.theme-row{display:flex;align-items:center;gap:6px;border-top:1px solid var(--line);padding-top:9px;margin-top:2px}.theme-row span{font-size:9px;font-weight:800;letter-spacing:.08em;color:var(--muted);margin-right:auto}.theme-row .bar-button{min-height:26px;padding:0 9px;text-transform:lowercase}.themes{border-top:1px solid var(--line);padding-top:9px;margin-top:2px}.themes-head{display:flex;align-items:center;gap:6px;margin-bottom:7px}.themes-head span{font-size:9px;font-weight:800;letter-spacing:.08em;color:var(--muted);margin-right:auto;text-transform:lowercase}.themes-head .bar-button{min-height:26px;padding:0 9px;text-transform:lowercase}.theme-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}.swatch{display:flex;flex-direction:column;align-items:flex-start;gap:3px;min-width:0;border:1px solid var(--line);border-radius:7px;background:var(--card);color:var(--muted);padding:6px 7px;min-height:48px;cursor:pointer;text-align:left;font:600 9px "Segoe UI",system-ui,sans-serif;transition:transform .16s ease,background .16s ease,border-color .16s ease}.swatch:hover{background:var(--soft);color:var(--ink);transform:translateY(-1px)}.swatch:active{transform:translateY(0) scale(.98)}.swatch[aria-pressed="true"]{border-color:var(--accent);background:var(--soft)}.swatch b{font-size:10px;font-weight:700;color:var(--ink)}.swatch small{font-size:8px;color:var(--muted);line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}.swatch .sw{position:relative;display:block;width:20px;height:11px;border-radius:4px;border:1px solid var(--line-strong);overflow:hidden}.swatch .sw-night{background:#171a18;border-color:#485149}.swatch .sw-night::after{content:"";position:absolute;inset:2px;border-radius:2px;background:#63d69b}.swatch .sw-paper{background:#f2efe6;border-color:#bdb6a6}.swatch .sw-paper::after{content:"";position:absolute;inset:2px;border-radius:2px;background:#2f6b4f}.swatch .sw-rgb{border-color:transparent}.swatch .sw-rgb em{position:absolute;top:0;left:0;bottom:0;width:300%;background:linear-gradient(90deg,hsl(0 86% 62%),hsl(60 86% 62%),hsl(120 86% 62%),hsl(180 86% 62%),hsl(240 86% 62%),hsl(300 86% 62%),hsl(360 86% 62%));animation:ds-rgb-slide 2.4s linear infinite}@keyframes ds-rgb-slide{from{transform:translateX(0)}to{transform:translateX(-66.6667%)}}@media (prefers-reduced-motion:reduce){.swatch,.swatch .sw-rgb em{transition:none;animation:none}.swatch:hover,.swatch:active{transform:none}}.window-note{color:var(--muted);font-size:10px;line-height:1.4;margin:0 0 9px}.window-note.on{color:var(--ink)}.fineprint{color:var(--muted);font-size:9px;line-height:1.45;margin:8px 0 0;border-left:2px solid var(--line);padding-left:7px}.status-head span,.metrics span,.mode-row>span,.theme-row span,.ready-step span,.field,.nextup-head span,.budget span{text-transform:lowercase}.log-tools{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:7px}.log-tools button{border:1px solid var(--line);background:var(--card);color:var(--muted);border-radius:5px;padding:5px 7px;min-height:24px;font:600 9px "Segoe UI",system-ui,sans-serif;cursor:pointer}.log-tools button:hover{color:var(--ink);background:var(--soft)}.log-filter{display:flex;align-items:center;flex-wrap:wrap;gap:4px;margin-bottom:7px}.log-filter>span{font-size:8px;font-weight:800;letter-spacing:.1em;color:var(--muted);margin-right:2px;text-transform:lowercase}.log-filter button{border:1px solid var(--line);background:var(--card);color:var(--muted);border-radius:5px;padding:4px 7px;min-height:24px;font:600 9px "Segoe UI",system-ui,sans-serif;text-transform:lowercase;cursor:pointer}.log-filter button:hover{color:var(--ink);background:var(--soft)}.log-filter button[aria-pressed="true"]{background:var(--soft);color:var(--ink);border-color:var(--line-strong)}.log-filter b{margin-left:auto;color:var(--muted);font:600 9px ui-monospace,monospace;font-variant-numeric:tabular-nums}.log{list-style:none;margin:0;padding:0;max-height:176px;overflow:auto;border-top:1px solid var(--line)}.log li{display:grid;grid-template-columns:36px 30px 1fr;gap:5px;padding:5px 1px;border-bottom:1px solid var(--line);align-items:start}.log time{color:var(--muted);font:9px ui-monospace,monospace;padding-top:1px}.log b{font-size:8px;letter-spacing:.05em;text-transform:uppercase;padding-top:2px}.log b.ok{color:var(--accent)}.log b.err{color:var(--bad)}.log b.warn{color:var(--warn)}.log p{margin:0;font-size:10px;overflow-wrap:anywhere}.log .empty{display:block;color:var(--muted);padding:10px 0;font-size:10px}.doctor-head{display:flex;align-items:flex-start;gap:8px;margin-bottom:8px}.doctor-head b{display:block;font-size:12px}.doctor-head small{display:block;color:var(--muted);font-size:9px;margin-top:1px}.doctor-head button{margin-left:auto;flex:0 0 auto;border:1px solid var(--line-strong);background:var(--card);color:var(--ink);border-radius:5px;padding:5px 7px;min-height:24px;font:700 9px "Segoe UI",system-ui,sans-serif;cursor:pointer}.doctor-head button:hover:not(:disabled){background:var(--soft)}.doctor-head button:disabled{opacity:.45;cursor:default}.mount-switch{display:flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:6px;background:var(--card);padding:6px 8px;margin:0 0 7px}.mount-switch b{display:block;font-size:10px}.mount-switch small{display:block;color:var(--muted);font-size:9px;line-height:1.35}.mount-switch button{margin-left:auto;flex:0 0 auto;border:1px solid var(--line-strong);background:var(--card);color:var(--ink);border-radius:5px;padding:5px 7px;min-height:24px;font:700 9px "Segoe UI",system-ui,sans-serif;cursor:pointer}.mount-switch button:hover{background:var(--soft)}.doctor-summary{border-left:2px solid var(--accent);padding-left:7px;color:var(--muted);font-size:10px;margin:0 0 5px}.doctor-next{color:var(--ink);font-size:9px;line-height:1.4;margin:0 0 7px}.doctor-list{list-style:none;margin:0;padding:0;border-top:1px solid var(--line)}.doc-row{display:grid;grid-template-columns:31px minmax(0,1fr) minmax(72px,40%);gap:6px;align-items:start;padding:6px 1px;border-bottom:1px solid var(--line)}.doc-flag{font:800 8px ui-monospace,monospace;letter-spacing:.07em;border:1px solid currentColor;border-radius:3px;padding:2px 2px;text-align:center}.doc-flag.ok{color:var(--accent)}.doc-flag.warn{color:var(--warn)}.doc-flag.bad{color:var(--bad)}.doc-flag.info{color:var(--muted)}.doc-row b{display:block;font-size:10px;font-weight:700}.doc-row small{display:block;color:var(--muted);font-size:9px;line-height:1.35;margin-top:1px}.doc-value{color:var(--ink);font:600 9px/1.35 ui-monospace,monospace;overflow-wrap:anywhere;text-align:right}.doctor-foot{color:var(--muted);font-size:9px;line-height:1.4;margin:7px 0 0}footer{display:flex;align-items:center;gap:8px;border-top:1px solid var(--line);margin-top:10px;padding-top:7px;color:var(--muted);font-size:9px}footer b{color:var(--ink);font-weight:600}footer span:last-child{margin-left:auto;font-family:ui-monospace,monospace}@keyframes ds-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}@keyframes ds-rgb-hue{from{--ds-hue:0}to{--ds-hue:360}}@keyframes ds-pulse{0%,100%{opacity:1}50%{opacity:.35}}@media (max-width:460px){.shell{width:calc(100vw - 20px)}.content{padding:10px}.preset code,.preset pre{font-size:9px}}@media (max-width:380px){.content{padding:9px}.name{font-size:12px}.count{font-size:34px}.metrics b{font-size:11px}.receipt-grid{grid-template-columns:1fr 1fr}.receipt-actions{display:grid;grid-template-columns:1fr 1fr}.ready-step{padding:6px 5px}.ready-step b{font-size:8px}.ready-step em{font-size:9px}.two{grid-template-columns:1fr;gap:0}.seg button{min-height:28px}}@media (prefers-reduced-motion:reduce){.shell,.dot{animation:none !important}.track i,.switch i,.switch i::after,.queue-state{transition:none}}.queue-repeats{margin:5px 0 0;color:var(--warn);font:600 10px/1.35 ui-monospace,monospace}.queue-render{border-top:1px solid var(--line)}.queue-render[hidden]{display:none}.render-head{display:flex;align-items:baseline;gap:7px;padding:6px 8px 4px;color:var(--muted);font:800 9px "Segoe UI",system-ui,sans-serif;letter-spacing:.08em}.render-head b{margin-left:auto;color:var(--muted);font:600 9px ui-monospace,monospace;letter-spacing:0}.render-list{list-style:none;margin:0;padding:0 8px 4px;display:grid;gap:3px}.render-row{display:grid;grid-template-columns:20px minmax(0,1fr) auto;gap:6px;align-items:baseline}.render-row .r-num{color:var(--muted);font:600 8px ui-monospace,monospace}.render-row .r-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:10px/1.4 ui-monospace,monospace;color:var(--ink)}.render-row .r-len{color:var(--muted);font:600 9px ui-monospace,monospace;text-align:right}.render-row[data-flag="empty"] .r-text,.render-row[data-flag="empty"] .r-len{color:var(--bad)}.render-row[data-flag="long"] .r-text,.render-row[data-flag="long"] .r-len{color:var(--warn)}.render-row[data-flag="empty"] .r-text,.render-row[data-flag="long"] .r-text{font-style:italic}.render-note{margin:0 8px 7px;color:var(--muted);font:600 9px/1.4 "Segoe UI",system-ui,sans-serif}.render-stats{margin:0 8px 7px;color:var(--fg,#e6e6ef);opacity:.82;font:700 9px/1.4 ui-monospace,monospace;letter-spacing:.01em}.render-sched{margin-top:-5px;opacity:.92}.render-sched:not(:empty){animation:sched-in 160ms ease-out both}@keyframes sched-in{from{opacity:0;transform:translateY(3px)}to{opacity:.92;transform:none}}@media (prefers-reduced-motion:reduce){.render-sched:not(:empty){animation:none}}.render-tools{display:flex;flex-wrap:wrap;gap:4px;padding:0 8px 7px}.render-tools button{border:1px solid var(--line);background:var(--card);color:var(--muted);border-radius:5px;padding:4px 8px;min-height:24px;font:600 9px "Segoe UI",system-ui,sans-serif;cursor:pointer;transition:color .14s ease,background .14s ease,transform .14s ease}.render-tools button:hover{color:var(--ink);background:var(--soft)}.render-tools button:active{transform:translateY(1px)}.render-tools button[hidden]{display:none}.render-row{animation:ds-row-in 140ms ease-out both}@keyframes ds-row-in{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion:reduce){.render-tools button{transition:none}.render-tools button:active{transform:none}.render-row{animation:none}}.queue-row .queue-text{font-size:12px}.ready-step em{font-weight:700;letter-spacing:.02em}.shell{width:420px;font-size:14px;line-height:1.45;border-radius:16px}.bar{padding:13px 14px;gap:12px}.logo{width:34px;height:34px;flex-basis:34px;border-radius:10px;font-size:11px}.name{font-size:15px;letter-spacing:.02em}.name em{font-size:10px}.sub{font-size:11px}.bar-button{min-height:30px;padding:0 9px;font-size:10px;border-radius:8px}.icon{width:32px;height:32px;border-radius:9px}.content{padding:16px}.status-card,.receipt,.history,.readiness,.api-box,.cadence,.pace,.runway,.budget,.preset,.queue-board,.doctor,.log-box{border-radius:12px}.status-card{padding:13px 14px 12px}.status-head{margin-bottom:10px;padding-bottom:9px}.status-head span,.receipt-head span,.receipt-grid span,.metrics span,.mode-row>span,.runway-head span,.cadence-head span,.history-head span,.api-head,.ready-step span,.budget span,.field label,.set-lbl{font-size:10px;font-weight:600;letter-spacing:.02em;text-transform:lowercase}.status-head b{font-size:10px}.state{font-size:12px;letter-spacing:.04em}.tag{font-size:10px;padding:3px 7px;border-radius:6px}.chan{font-size:11px}.count{font-size:46px}.of{font-size:13px}.metrics b,.budget b{font-size:14px;font-variant-numeric:tabular-nums}.receipt{padding:12px 13px 11px}.receipt-summary{font-size:13px}.receipt-grid{gap:8px}.receipt-grid div{padding-left:8px}.receipt-grid b{font-size:12px;font-variant-numeric:tabular-nums}.receipt-actions{gap:7px;margin-top:10px}.receipt-actions button,.history-head button,.token-state button{min-height:30px;padding:5px 10px;font-size:11px;border-radius:7px;transition:transform 160ms ease,opacity 160ms ease,background-color 160ms ease}.receipt-actions button.primary{background:var(--accent);color:var(--on-accent);border-color:var(--accent)}.receipt-actions button:hover,.history-head button:hover,.token-state button:hover{transform:translateY(-1px)}.receipt-actions button:active,.history-head button:active,.token-state button:active{transform:translateY(0) scale(.985)}.receipt-note,.history-note{font-size:10px}.history{padding:11px 12px}.history-list{gap:5px;margin-top:8px}.history-list li{font-size:11px}.ready-step{min-height:52px;padding:8px 9px}.ready-step b{font-size:10px;letter-spacing:.02em}.ready-step em{font-size:11px}.btn{min-height:38px;font-size:12px;border-radius:9px;transition:transform 160ms ease,opacity 160ms ease,background-color 160ms ease}.btn:hover:not(:disabled){transform:translateY(-1px)}.btn:active:not(:disabled){transform:translateY(0) scale(.985)}.notice{font-size:12px;padding:9px 10px;border-radius:8px}.api-box{padding:11px 12px}.api-head{margin-bottom:8px}.token-state{font-size:11px}.update-bar{padding:9px 10px;font-size:11px;border-radius:8px}.update-bar b{font-size:11px}.update-bar small{font-size:10px}.preset-head b{font-size:13px}.preset-head small{font-size:10px}.budget-state,.nextup-meta,.queue-meta,.runway-detail,.cadence-note,.pace-note{font-size:11px;line-height:1.4;color:var(--muted)}.nextup-text,.queue-row .queue-text{font-size:13px}.nextup-head b,.queue-head b{font-size:11px}.queue-board{padding:11px 12px}.budget{padding:10px 11px}.cadence,.pace,.runway{padding:10px 11px}footer{font-size:10px;padding-top:9px;margin-top:12px}@media (max-width:460px){.shell{width:calc(100vw - 20px)}.content{padding:12px}.bar{gap:6px;padding:10px 10px}.bar-button{padding:0 6px}.name{font-size:12px;letter-spacing:0}.name em{display:none}.sub{display:none}}@media (prefers-reduced-motion:reduce){.receipt-actions button,.history-head button,.token-state button,.btn{transition:none}.receipt-actions button:hover,.history-head button:hover,.token-state button:hover,.btn:hover:not(:disabled),.btn:active:not(:disabled){transform:none}}.shell,.shell[data-theme="night"]{--paper:#151816;--card:#1c211e;--soft:#242a26;--ink:#eef3ee;--muted:#a3aea5;--line:#303833;--line-strong:#47544b;--track:#2a312c}.shell[data-theme="paper"]{--paper:#f2efe6;--card:#fffdf7;--soft:#e9e4d8;--ink:#1b201c;--muted:#5d635a;--line:#d9d3c5;--line-strong:#bdb6a6;--track:#ded9cc}.shell[data-theme="rgb"]{--paper:#151816;--card:#1c211e;--soft:#242a26;--ink:#eef3ee;--muted:#a3aea5;--track:#2a312c}.shell{scroll-padding-bottom:72px;overscroll-behavior:contain}.shell[data-minimized="true"] .notice{display:none}.bar{padding:12px 12px 12px 14px;gap:10px}.bar-progress{position:absolute;left:0;right:0;bottom:0;height:2px;background:var(--accent);transform:scaleX(0);transform-origin:left center;transition:transform .25s ease;pointer-events:none}.shell[data-state="paused"] .bar-progress{background:var(--warn)}.shell[data-state="error"] .bar-progress{background:var(--bad)}.sub{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:11px;letter-spacing:.02em}.brand>div{min-width:0}.name{letter-spacing:.01em;overflow:hidden;text-overflow:ellipsis}.top-actions{flex:0 0 auto}.bar-button{min-height:30px;padding:0 9px;border-radius:8px;border-color:var(--line);background:transparent;color:var(--muted);font-weight:600;font-size:10px;letter-spacing:.02em;transition:color .14s ease,background .14s ease,border-color .14s ease,transform .14s ease}.bar-button:hover{background:var(--soft);color:var(--ink);border-color:var(--line-strong)}.bar-button:active{transform:translateY(1px)}.bar-button[aria-pressed="true"]{color:var(--accent);border-color:color-mix(in srgb,var(--accent) 45%,var(--line));background:color-mix(in srgb,var(--accent) 10%,transparent)}.status-card{position:relative;padding:14px 14px 12px;transition:border-color .2s ease,box-shadow .2s ease}.shell[data-state="running"] .status-card,.shell[data-state="waiting"] .status-card,.shell[data-state="window"] .status-card{border-color:color-mix(in srgb,var(--accent) 50%,var(--line));box-shadow:0 0 0 1px color-mix(in srgb,var(--accent) 16%,transparent),0 16px 36px -24px var(--accent)}.shell[data-state="paused"] .status-card{border-color:color-mix(in srgb,var(--warn) 55%,var(--line))}.shell[data-state="error"] .status-card{border-color:color-mix(in srgb,var(--bad) 55%,var(--line))}.shell[data-state="done"] .status-card{border-color:color-mix(in srgb,var(--accent) 38%,var(--line))}.shell[data-state="running"] .state,.shell[data-state="waiting"] .state,.shell[data-state="window"] .state,.shell[data-state="done"] .state{color:var(--accent)}.shell[data-state="paused"] .state{color:var(--warn)}.shell[data-state="error"] .state{color:var(--bad)}.status-head{margin-bottom:10px;padding-bottom:9px}.status-head span,.status-head b{letter-spacing:.04em}.count-row{align-items:baseline;gap:8px;margin-top:8px}.count{font-size:48px;line-height:.9;font-variant-numeric:tabular-nums}.of{font-size:13px}.eta{font-size:11px;line-height:1.35}.track{height:6px;border-radius:999px;margin:10px 0}.track i{border-radius:999px}.shell[data-state="running"] .track i{box-shadow:0 0 12px -2px var(--accent)}.mode-row{margin-top:8px;padding-top:9px}.mode-option{min-height:28px;padding:4px 10px;font-size:10px;border-radius:6px;transition:color .14s ease,background .14s ease,border-color .14s ease}.mode-option:hover{color:var(--ink);border-color:var(--line-strong)}.mode-hint{font-size:10px}.budget{margin-top:9px;border-radius:10px}.budget>div{padding:8px 9px}.budget span{font-size:10px;letter-spacing:.03em}.budget b{font-size:15px}.budget-state{margin-top:6px;font-size:11px}.nextup{margin-top:10px;padding-top:9px}.nextup-head span{font-size:10px;letter-spacing:.04em}.nextup-head b{font-size:11px}.nextup-text{margin-top:5px;font-size:13px;line-height:1.45}.nextup-meta{margin-top:3px;font-size:11px}.metrics{gap:6px;margin-top:10px}.metrics div{padding-left:8px}.metrics span{font-size:10px;letter-spacing:.03em}.metrics b{font-size:14px;margin-top:2px}.plan-more{margin-top:10px;padding-top:9px;border-top:1px dashed var(--line)}.plan-more summary{display:flex;align-items:center;gap:7px;cursor:pointer;list-style:none;color:var(--muted);font:600 10px "Segoe UI",system-ui,sans-serif;letter-spacing:.04em;text-transform:lowercase;user-select:none}.plan-more summary::-webkit-details-marker{display:none}.plan-more summary::before{content:"";width:0;height:0;flex:0 0 auto;border-left:4px solid currentColor;border-top:3.5px solid transparent;border-bottom:3.5px solid transparent;transform-origin:2px 50%;transition:transform .14s ease}.plan-more[open] summary::before{transform:rotate(90deg)}.plan-more summary:hover{color:var(--ink)}.plan-more summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:4px}.plan-lines{margin-top:8px;display:grid;gap:3px}.plan-lines p,.status-card>.run-mix,.status-card>.start-line{margin:0;font:600 11px/1.45 ui-monospace,"SFMono-Regular",Consolas,monospace;color:var(--muted);overflow-wrap:anywhere}.status-card>.run-mix,.status-card>.start-line{margin-top:6px}.status-card>.start-line{color:var(--accent)}.status-card>.run-mix.storm{color:var(--warn)}.status-card>.run-mix.bucket[data-state="ok"]{color:var(--accent)}.status-card>.run-mix.bucket[data-state="empty"]{color:var(--bad)}.setup-hint{display:block;width:100%;margin:8px 0 0;padding:6px 9px;text-align:left;border:1px solid color-mix(in srgb,var(--warn) 45%,var(--line));border-radius:8px;background:color-mix(in srgb,var(--warn) 10%,transparent);color:var(--warn);font:600 11px/1.35 "Segoe UI",system-ui,sans-serif;cursor:pointer;transition:background .14s ease,border-color .14s ease}.setup-hint:hover{background:color-mix(in srgb,var(--warn) 16%,transparent);border-color:var(--warn)}.setup-hint[hidden]{display:none}.setup-hint:focus-visible{outline:2px solid var(--accent);outline-offset:2px}.shell[data-ui-mode="advanced"] .setup-hint{display:none}.readiness{margin:0 0 9px;border-radius:10px}.ready-step{min-height:50px;padding:8px 10px;transition:background .14s ease}.ready-step span{font-size:10px;letter-spacing:.02em}.ready-step b{font-size:10px;letter-spacing:.03em}.ready-step em{font-size:11px}.ready-step em::before{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;background:currentColor;margin-right:5px;vertical-align:1px}.preflight{margin:0 0 9px;padding:10px 11px;border-radius:10px}.preflight-head span{font-size:10px;letter-spacing:.04em}.preflight-head b{font-size:11px}.preflight-detail{margin-top:5px;font-size:11px;line-height:1.45}.preflight-fixes{margin-top:7px;gap:5px}.preflight-fixes button{min-height:28px;padding:4px 9px;font-size:10px;border-radius:6px}.transport{gap:8px;margin:10px 0 9px}.btn{min-height:40px;font-size:12.5px;border-radius:10px}.btn.primary{box-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 10px 20px -14px var(--accent)}.tabs{gap:0}.tab{position:relative;min-height:40px;font-size:10px;letter-spacing:.08em;padding:9px 4px 8px;transition:color .14s ease,background .14s ease}.tab-badge{display:inline-grid;place-items:center;min-width:16px;height:16px;padding:0 4px;margin-left:5px;border-radius:999px;vertical-align:1px;background:color-mix(in srgb,var(--bad) 20%,transparent);color:var(--bad);border:1px solid color-mix(in srgb,var(--bad) 40%,transparent);font:700 9px/1 ui-monospace,monospace}.tab-badge[hidden]{display:none}.pane{padding-top:12px}.field{font-size:10px;letter-spacing:.03em;margin-bottom:10px}.field>span{font-size:10px}textarea,input[type="number"],input[type="text"],input[type="password"],input[type="search"],input[type="time"],select{border-radius:8px;border-color:var(--line);background:var(--card);color:var(--ink);font:12.5px/1.45 ui-monospace,"SFMono-Regular",Consolas,monospace;padding:8px 9px;min-height:34px;transition:border-color .14s ease,box-shadow .14s ease}input[type="time"]{display:block;width:100%;margin-top:4px;height:34px;color-scheme:dark;background-color:var(--card);color:var(--ink)}.shell[data-theme="paper"] input[type="time"]{color-scheme:light}input[type="time"]::-webkit-calendar-picker-indicator{opacity:.7;cursor:pointer}.shell[data-theme="night"] input[type="time"]::-webkit-calendar-picker-indicator,.shell[data-theme="rgb"] input[type="time"]::-webkit-calendar-picker-indicator{filter:invert(.82)}textarea:hover,input:hover,select:hover{border-color:var(--line-strong)}textarea:focus,input:focus,select:focus,button:focus-visible{outline:2px solid var(--accent);outline-offset:1px}input[type="number"]{height:34px}textarea{min-height:104px}.meta-row{font-size:11px;margin:-4px 0 9px}.field-group{margin:0 0 12px}.group-head{display:flex;align-items:center;gap:8px;margin:0 0 9px;padding-top:10px;border-top:1px solid var(--line)}.field-group:first-child .group-head{padding-top:0;border-top:0}.group-head span{color:var(--muted);font:600 10px "Segoe UI",system-ui,sans-serif;letter-spacing:.04em;text-transform:lowercase}.group-head::after{content:"";flex:1;height:1px;background:var(--line);opacity:.6}.switch{margin:0 0 10px;gap:9px}.switch b{font-size:12px;font-weight:600}.switch small{font-size:10px;line-height:1.4;margin-top:1px}.switch i{width:32px;height:18px;flex-basis:32px;border-radius:999px}.switch i::after{width:12px;height:12px;left:2px;top:2px}.switch input:checked + i::after{transform:translateX(14px)}.tpl-tools{gap:6px;margin-top:4px}.tpl-tools select{height:34px;min-height:34px;padding:0 8px;font-size:11px;background:var(--card);border-radius:8px}.tpl-tools button,.tpl-io button{height:34px;font-size:10px;border-radius:8px}.tpl-io{gap:6px;margin-top:5px}.tpl-line{font-size:10px}.queue-board{padding:0;overflow:hidden;border-radius:12px}.queue-head{padding:9px 11px 8px}.queue-head span{font-size:10px;letter-spacing:.04em}.queue-head b{font-size:11px}.queue-filter{padding:7px 11px}.queue-filter input{min-height:30px;font-size:11px}.queue-list{max-height:140px}.queue-row{padding:5px 11px;align-items:center;transition:background .12s ease}.queue-row:hover{background:var(--soft)}.queue-num{font-size:10px}.queue-text{font-size:12.5px}.queue-len{font-size:10px}.queue-state{font-size:10px;font-weight:700;letter-spacing:.01em;text-transform:lowercase;padding:1px 6px;border-radius:999px;border:1px solid transparent;line-height:1.5}.queue-row[data-line-state="sent"] .queue-state{color:var(--accent);background:color-mix(in srgb,var(--accent) 14%,transparent);border-color:color-mix(in srgb,var(--accent) 32%,transparent)}.queue-row[data-line-state="dry"] .queue-state{color:var(--muted);background:color-mix(in srgb,var(--muted) 12%,transparent);border-color:var(--line)}.queue-row[data-line-state="failed"] .queue-state{color:var(--bad);background:color-mix(in srgb,var(--bad) 14%,transparent);border-color:color-mix(in srgb,var(--bad) 34%,transparent)}.queue-row[data-line-state="sending"] .queue-state,.queue-row[data-line-state="skipped repeat"] .queue-state{color:var(--warn);background:color-mix(in srgb,var(--warn) 14%,transparent);border-color:color-mix(in srgb,var(--warn) 34%,transparent)}.queue-tools{padding:7px 11px;gap:5px}.queue-tools button,.queue-filter button{min-height:28px;padding:4px 9px;font-size:10px;border-radius:6px}.queue-empty{font-size:11px;padding:9px 11px}.queue-error{font-size:11px;padding:0 11px 8px}.queue-repeats{font-size:11px;margin:6px 0 0;padding:0 11px}.render-head{padding:8px 11px 5px;font-size:10px}.render-head b{font-size:11px}.render-list{padding:0 11px 5px;gap:4px}.render-row .r-num{font-size:10px}.render-row .r-text{font-size:11.5px}.render-row .r-len{font-size:10px}.render-note,.render-stats{margin-left:11px;margin-right:11px;font-size:10.5px}.render-tools{padding:0 11px 9px;gap:5px}.render-tools button{min-height:28px;padding:4px 9px;font-size:10px;border-radius:6px}.draft-save{padding:0 11px 8px}.draft-save input{min-height:32px;font-size:11px;border-radius:7px}.draft-save button{min-height:32px;font-size:10px;border-radius:7px}.drafts{padding:8px 11px}.drafts-head span{font-size:10px}.drafts-head b{font-size:11px}.draft-row b{font-size:11px}.draft-row small{font-size:10px}.draft-row button{min-height:28px;font-size:10px}.seg button{min-height:32px;font-size:10px;border-radius:7px}.tokens>span{font-size:10px}.tokens button{min-height:28px;font-size:10px;padding:3px 7px;border-radius:6px}.tokens button:hover{background:var(--soft)}.api-box{padding:12px 13px;border-radius:12px;margin:12px 0 0}.api-head{font-size:10px;letter-spacing:.04em;margin-bottom:9px}.token-state{font-size:11px;margin-bottom:7px}.token-row button,.api-actions button{min-height:32px;font-size:11px;border-radius:7px}.api-actions{gap:6px;margin:6px 0 7px}.api-name{font-size:11px}.api-user{font-size:11px}.thread-box{padding:10px}.thread-box button{min-height:32px;font-size:11px}.api-note{font-size:10px;line-height:1.45}.recent-channels{margin:-2px 0 9px;gap:5px}.recent-channels button{min-height:28px;font-size:10px;border-radius:6px}.log-tools{gap:5px;margin-bottom:8px}.log-tools button{min-height:30px;padding:5px 9px;font-size:10px;border-radius:6px}.log-filter{gap:5px;margin-bottom:8px}.log-filter>span{font-size:10px}.log-filter button{min-height:28px;padding:4px 8px;font-size:10px;border-radius:6px}.log-filter b{font-size:10px}.log{max-height:220px}.log li{grid-template-columns:40px 38px 1fr;gap:6px;padding:7px 2px}.log time{font-size:10px}.log b{font-size:10px;letter-spacing:.02em}.log p{font-size:11.5px;line-height:1.45}.log .empty{font-size:11px}.doctor-head b{font-size:13px}.doctor-head small{font-size:10px}.doctor-head button{min-height:30px;font-size:10px;border-radius:6px}.mount-switch{padding:8px 10px;border-radius:8px}.mount-switch b{font-size:11px}.mount-switch small{font-size:10px}.mount-switch button{min-height:30px;font-size:10px;border-radius:6px}.doctor-summary{font-size:11px}.doctor-next{font-size:10.5px}.doc-row{grid-template-columns:38px minmax(0,1fr) minmax(72px,40%);gap:7px;padding:7px 1px}.doc-flag{font-size:9px;padding:2px 3px}.doc-row b{font-size:11px}.doc-row small{font-size:10px;line-height:1.4}.doc-value{font-size:10px}.doctor-foot{font-size:10px}.preset-head b{font-size:13px}.preset-head small{font-size:10px}.preset-head button{min-height:30px;font-size:10px;border-radius:6px}.preset-find>span{font-size:10px}.preset{border-radius:8px;padding:8px 10px}.preset b{font-size:10px}.preset code,.preset pre{font-size:11px}.preset-empty{font-size:11px}.preset-note{font-size:10px}.receipt{padding:12px 13px 11px}.receipt-head span,.receipt-head b{font-size:10px}.receipt-summary{font-size:13px}.receipt-grid span{font-size:10px}.receipt-grid b{font-size:12px}.receipt-actions button{min-height:32px;font-size:11px;border-radius:7px}.receipt-note{font-size:10px}.history{padding:11px 12px}.history-head span,.history-head b{font-size:10px}.history-head button{min-height:30px;font-size:10px;border-radius:6px}.history-list li{font-size:11px}.history-note{font-size:10px}.cadence-head span,.runway-head span{font-size:10px;letter-spacing:.04em}.cadence-head b,.runway-head b{font-size:11px}.cadence-axis,.runway-axis{font-size:10px}.runway-detail{font-size:11px}.slowmode-match{padding:9px 10px;border-radius:9px;font-size:11px}.slowmode-match button{min-height:30px;font-size:10px;border-radius:7px}.window-note{font-size:11px;margin:0 0 10px}.fineprint{font-size:10px;line-height:1.5}.update-bar{padding:10px 11px;font-size:11px;border-radius:10px}.update-bar b{font-size:11px}.update-bar small{font-size:10px}.update-bar a,.update-bar button{min-height:28px;font-size:10px;border-radius:6px}footer{font-size:10px;padding-top:10px;margin-top:12px;gap:8px}.notice{position:sticky;bottom:10px;z-index:6;margin:0 12px 12px;padding:10px 12px;border-radius:10px;border:1px solid var(--warn);border-left-width:3px;background:var(--card);color:var(--ink);font-size:12px;line-height:1.4;box-shadow:0 12px 30px -10px rgba(0,0,0,.55),0 2px 6px rgba(0,0,0,.25);animation:ds-toast-in .18s cubic-bezier(.2,.8,.2,1) both}.notice.bad{border-color:var(--bad)}.notice[hidden]{display:none}@keyframes ds-toast-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}@media (max-width:460px){.shell{width:calc(100vw - 20px)}.content{padding:12px}.bar{padding:10px 9px;gap:5px}.brand{gap:7px}.logo{width:30px;height:30px;flex-basis:30px;border-radius:9px;font-size:10px}.name{font-size:11px;letter-spacing:0}.bar-button{padding:0 6px;min-height:28px;font-size:9px}.top-actions{gap:3px}.sub{display:none}.count{font-size:42px}.notice{margin:0 8px 8px}}@media (prefers-reduced-motion:reduce){.bar-progress,.status-card,.queue-row,.tab,.bar-button,.mode-option,textarea,input,select,.ready-step{transition:none}.notice{animation:none}.bar-button:active{transform:none}}.queue-tools button[hidden]{display:none}.queue-tools button[aria-pressed="true"]{color:var(--accent);border-color:var(--line-strong)}.queue-replace{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;gap:5px;padding:7px 11px;border-top:1px solid var(--line)}.queue-replace[hidden]{display:none}.queue-replace input[type="search"],.queue-replace input[type="text"]{width:100%;min-width:0;margin-top:0;min-height:30px;padding:5px 7px;font:600 11px "Segoe UI",system-ui,sans-serif}.queue-replace button{border:1px solid var(--line);background:var(--card);color:var(--muted);border-radius:6px;padding:4px 9px;min-height:30px;font:600 10px "Segoe UI",system-ui,sans-serif;text-transform:lowercase;cursor:pointer;transition:color .14s ease,background .14s ease,transform .14s ease}.queue-replace button:hover:not(:disabled){color:var(--ink);background:var(--soft)}.queue-replace button:active:not(:disabled){transform:translateY(1px)}.queue-replace button:disabled{opacity:.45;cursor:default}.queue-replace button[aria-pressed="true"]{color:var(--accent);border-color:var(--line-strong)}.queue-replace button[data-act="replaceCase"]{text-transform:none}.replace-hint{align-self:center;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--muted);font:600 10px ui-monospace,monospace}.render-tools button[aria-pressed="true"]{color:var(--accent);border-color:var(--line-strong)}.render-row[data-format="discord"]{align-items:start}.render-row[data-format="discord"] .r-text{white-space:normal;overflow:visible;text-overflow:clip;font:11.5px/1.45 "Segoe UI",system-ui,sans-serif;overflow-wrap:anywhere}.md-line,.md-head,.md-sub,.md-quote,.md-item,.md-pre{display:block}.md-b{font-weight:700}.md-i{font-style:italic}.md-u{text-decoration:underline}.md-s{text-decoration:line-through}.md-u.md-s{text-decoration:underline line-through}.md-code{font:10.5px/1.35 ui-monospace,monospace;background:var(--soft);border:1px solid var(--line);border-radius:4px;padding:0 3px}.md-sp{background:var(--line-strong);color:transparent;border-radius:3px;padding:0 2px}.md-sp:hover{background:var(--soft);color:var(--ink)}.md-link{color:var(--accent);text-decoration:underline}.md-pre{margin:2px 0;padding:4px 6px;border:1px solid var(--line);border-radius:5px;background:var(--soft);font:10.5px/1.4 ui-monospace,monospace;color:var(--ink);white-space:pre-wrap;overflow-wrap:anywhere;max-height:96px;overflow:auto}.md-quote{margin:1px 0;padding-left:6px;border-left:3px solid var(--line-strong);color:var(--muted)}.md-head{font-weight:700;color:var(--ink)}.md-h1{font-size:14px}.md-h2{font-size:13px}.md-h3{font-size:12px}.md-sub{font-size:10px;color:var(--muted)}.md-bullet{color:var(--muted)}@media (prefers-reduced-motion:reduce){.queue-replace button{transition:none}.queue-replace button:active:not(:disabled){transform:none}}</style>
<div class="shell" data-theme="night" data-minimized="false" role="region" aria-label="Discord Spammer panel">
<header class="bar" data-drag>
<div class="brand">
<span class="logo" aria-hidden="true">DS</span>
<div>
<div class="name">DISCORD SPAMMER<span class="mini" id="mini">0/0</span></div>
<div class="sub">v${version} · <span class="by">made by ezur</span></div>
</div>
</div>
<div class="top-actions">
<button class="bar-button" data-act="uiMode" id="uiModeToggle" type="button" title="Switch Simple / Advanced" aria-label="Switch Simple or Advanced mode" aria-pressed="false">simple</button>
<button class="bar-button" data-act="theme" type="button" title="Switch the theme" aria-label="Switch the theme">theme</button>
<button class="bar-button" data-act="minimize" type="button" title="Minimize panel" aria-label="Minimize panel">hide</button>
</div>
<i class="bar-progress" id="barProgress" aria-hidden="true"></i>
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
<button class="setup-hint" id="setupHint" type="button" hidden></button>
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
<details class="plan-more" id="planMore">
<summary><span>plan details</span></summary>
<div class="plan-lines" id="planLines">
<p class="gap-range" id="gapRange">gap 3s\u20134.3s</p>
<p class="dry-run" id="dryRunLine">dry-run 1h</p>
<p class="run-mix" id="runMix">mix</p>
<p class="timeline" id="timeline">timeline</p>
</div>
</details>
<p class="run-mix" id="nextSend" hidden></p>
<p class="run-mix storm" id="storm" hidden></p>
<p class="run-mix bucket" id="bucket" hidden></p>
<p class="start-line" id="startLine" hidden></p>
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
<button data-act="runAgain" type="button" class="primary">Run again</button>
<button data-act="retryFailed" type="button" hidden>retry failed</button>
<button data-act="deleteSent" type="button" class="danger" hidden>delete sent</button>
<button data-act="copyReceipt" type="button">Copy receipt</button>
<button data-act="dismissReceipt" type="button">Dismiss</button>
</div>
<p class="receipt-note" id="receiptNote">The receipt never includes the token.</p>
</section>
<section class="history" id="historyCard" hidden aria-labelledby="historyTitle">
<div class="history-head">
<span id="historyTitle">RECENT RUNS</span>
<b id="historyCount">none yet</b>
<button data-act="exportHistory" type="button">export csv</button>
<button data-act="exportHistoryJson" type="button">export json</button>
<button data-act="clearHistory" type="button">clear</button>
</div>
<p class="history-summary" id="historySummary" hidden></p>
<ol class="history-list" id="historyList"></ol>
<p class="history-note">The last five runs stay in this browser. No token is stored.</p>
</section>
<nav class="readiness" aria-label="Setup readiness">
<button class="ready-step" data-goto="apiToken" type="button"><span>01</span><b>TOKEN</b><em id="readyToken">missing</em></button>
<button class="ready-step" data-goto="apiChannel" type="button"><span>02</span><b>CHANNEL</b><em id="readyChannel">missing</em></button>
<button class="ready-step" data-goto="messages" type="button"><span>03</span><b>QUEUE</b><em id="readyQueue">0 lines</em></button>
</nav>
<section class="preflight" id="preflightCard" data-state="empty" aria-labelledby="preflightTitle">
<div class="preflight-head"><span id="preflightTitle">PREFLIGHT</span><b id="preflightState">no queue</b></div>
<p class="preflight-detail" id="preflightDetail">Add one message to see the run plan.</p>
<div class="preflight-fixes" id="preflightFixes" hidden></div>
</section>
<div class="transport">
<button class="btn primary" data-act="start" type="button">Start</button>
<button class="btn" data-act="pause" type="button" title="Pause or resume (Alt+Shift+P)" disabled>Pause</button>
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
<div class="update-bar" id="updateBar" hidden>
<span><b>Update available <span id="updateVersion"></span></b><small id="updateNote">Press Install to verify the SHA-256 and update.</small></span>
<span class="update-acts"><button id="updateInstall" type="button">Install</button><a id="updateLink" href="#" target="_blank" rel="noopener noreferrer">Download</a></span>
</div>
<nav class="tabs" role="tablist" aria-label="Panel sections">
<button class="tab" data-tab="compose" role="tab" aria-selected="true" tabindex="0" aria-controls="pane-compose" id="tab-compose">COMPOSE</button>
<button class="tab" data-tab="timing" role="tab" aria-selected="false" tabindex="-1" aria-controls="pane-timing" id="tab-timing">TIMING</button>
<button class="tab" data-tab="presets" role="tab" aria-selected="false" tabindex="-1" aria-controls="pane-presets" id="tab-presets">PRESETS</button>
<button class="tab" data-tab="log" role="tab" aria-selected="false" tabindex="-1" aria-controls="pane-log" id="tab-log">LOG<span class="tab-badge" id="logBadge" hidden></span></button>
<button class="tab" data-tab="check" role="tab" aria-selected="false" tabindex="-1" aria-controls="pane-check" id="tab-check">CHECK<span class="tab-badge" id="checkBadge" hidden></span></button>
</nav>
<div class="panes">
<section class="pane" data-pane="compose" id="pane-compose" role="tabpanel" aria-labelledby="tab-compose">
<label class="field" for="messages">MESSAGES <span>one per line · 50 max</span></label>
<div class="format-row" role="toolbar" aria-label="Message formatting">
<button type="button" data-format="bold" title="Bold (Ctrl+B)" aria-label="Bold"><b>B</b></button>
<button type="button" data-format="italic" title="Italic (Ctrl+I)" aria-label="Italic"><i>I</i></button>
<button type="button" data-format="code" title="Inline code" aria-label="Inline code">&lt;/&gt;</button>
<button type="button" data-format="spoiler" title="Spoiler" aria-label="Spoiler">||</button>
<button type="button" data-format="quote" title="Quote" aria-label="Quote">&gt;</button>
<button type="button" data-format="link" title="Link" aria-label="Link">link</button>
</div>
<textarea id="messages" rows="5" spellcheck="false" placeholder="Hello chat.&#10;This is a test message."></textarea>
<div class="meta-row"><span id="chars">0 chars</span><span id="queueCount">0 in queue</span></div>
<div class="attach-box" id="attachBox" aria-labelledby="attachTitle" title="Drop files here or paste an image.">
<div class="attach-head"><span id="attachTitle">ATTACHMENTS</span><small id="attachHint">optional · up to 10 files · 20 MiB each · 25 MiB total</small></div>
<div class="attach-row">
<input id="attachFiles" type="file" multiple aria-label="Attach files">
<button data-act="clearAttachments" type="button" hidden>clear files</button>
</div>
<ul class="attach-list" id="attachList" aria-label="Attached files"></ul>
</div>
<label class="field" for="stickerIds">STICKERS <span>optional · up to 3 sticker IDs</span><input id="stickerIds" type="text" maxlength="200" autocomplete="off" spellcheck="false" placeholder="123456789012345678, 223456789012345678"></label>
<div class="tag-row sticker-row">
<button data-act="loadStickers" type="button">load stickers</button>
<span class="tag-note" id="stickerNote">Load the server stickers with a saved token.</span>
</div>
<div class="tag-chips" id="stickerChips" role="group" aria-label="Server stickers" hidden></div>
<details class="poll-box" id="emojiBox" data-token-only>
<summary><span>EMOJIS</span><small id="emojiHint">optional · add a server emoji</small></summary>
<div class="poll-body">
<div class="tag-row">
<button data-act="loadEmojis" type="button">load emojis</button>
<span class="tag-note" id="emojiNote">Load the server emojis with a saved token.</span>
</div>
<div class="tag-chips" id="emojiChips" role="group" aria-label="Server emojis" hidden></div>
<p class="api-note" id="emojiHelp">Click a chip to add its emoji to the message box at the cursor. Token mode only.</p>
</div>
</details>
<details class="poll-box" id="pollBox">
<summary><span>POLL</span><small id="pollHint">optional · question and 2 to 10 answers</small></summary>
<div class="poll-body">
<label class="field" for="pollQuestion">QUESTION <span>max 300 chars</span><input id="pollQuestion" type="text" maxlength="300" autocomplete="off" spellcheck="false" placeholder="Ask a question"></label>
<label class="field" for="pollAnswers">ANSWERS <span>one per line · 2 to 10 · max 55 chars each</span><textarea id="pollAnswers" rows="3" spellcheck="false" placeholder="first answer&#10;second answer"></textarea></label>
<div class="two">
<label class="field" for="pollDuration">OPEN FOR <span>hours · 1 to 768</span><input id="pollDuration" type="number" min="1" max="768" step="1"></label>
<label class="switch"><input id="pollMulti" type="checkbox"><i></i><span><b>multi pick</b><small>Voters can pick more than one answer.</small></span></label>
</div>
</div>
</details>
<details class="embed-box" id="embedBox">
<summary><span>EMBED</span><small id="embedHint">optional · rich card with title and text</small></summary>
<div class="embed-body">
<div class="two">
<label class="field" for="embedTitle">TITLE <span>max 256 chars</span><input id="embedTitle" type="text" maxlength="256" autocomplete="off" spellcheck="false" placeholder="Card title"></label>
<label class="field" for="embedColor">COLOR <span>hex like #63d69b</span><input id="embedColor" type="text" maxlength="7" autocomplete="off" spellcheck="false" placeholder="#63d69b"></label>
</div>
<label class="field" for="embedUrl">LINK <span>optional · http or https</span><input id="embedUrl" type="url" autocomplete="off" spellcheck="false" placeholder="https://example.com"></label>
<label class="field" for="embedDescription">TEXT <span>max 4096 chars</span><textarea id="embedDescription" rows="3" spellcheck="false" placeholder="Card text"></textarea></label>
<div class="two">
<label class="field" for="embedAuthor">AUTHOR <span>max 256 chars</span><input id="embedAuthor" type="text" maxlength="256" autocomplete="off" spellcheck="false" placeholder="Author name"></label>
<label class="field" for="embedFooter">FOOTER <span>max 2048 chars</span><input id="embedFooter" type="text" maxlength="2048" autocomplete="off" spellcheck="false" placeholder="Small text at the bottom"></label>
</div>
<div class="two">
<label class="field" for="embedAuthorUrl">AUTHOR URL <span>optional · http or https</span><input id="embedAuthorUrl" type="url" autocomplete="off" spellcheck="false" placeholder="https://example.com"></label>
<label class="field" for="embedAuthorIcon">AUTHOR ICON <span>http or attachment://name</span><input id="embedAuthorIcon" type="text" autocomplete="off" spellcheck="false" placeholder="https://... or attachment://pic.png"></label>
</div>
<label class="field" for="embedFooterIcon">FOOTER ICON <span>http or attachment://name</span><input id="embedFooterIcon" type="text" autocomplete="off" spellcheck="false" placeholder="https://... or attachment://pic.png"></label>
<div class="two">
<label class="field" for="embedImage">IMAGE <span>http or attachment://name</span><input id="embedImage" type="text" autocomplete="off" spellcheck="false" placeholder="https://... or attachment://pic.png"></label>
<label class="field" for="embedThumbnail">THUMBNAIL <span>http or attachment://name</span><input id="embedThumbnail" type="text" autocomplete="off" spellcheck="false" placeholder="https://... or attachment://pic.png"></label>
</div>
<div class="embed-fields">
<div class="embed-fields-head"><span>FIELDS</span><small id="embedFieldsHint">0 of 25 fields</small></div>
<div class="embed-fields-list" id="embedFieldsList"></div>
<button data-act="addEmbedField" type="button">add field</button>
</div>
<label class="switch embed-time"><input id="embedTimestamp" type="checkbox"><i></i><span><b>add time</b><small>Shows the send time in the footer.</small></span></label>
<div class="embed-preview" id="embedPreview" hidden aria-label="Embed preview">
<div class="embed-color-bar" id="embedColorBar"></div>
<div class="embed-preview-body">
<img class="embed-preview-thumb" id="embedPreviewThumb" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" hidden>
<b id="embedPreviewTitle" hidden></b>
<p id="embedPreviewDesc" hidden></p>
<div class="embed-preview-fields" id="embedPreviewFields" hidden></div>
<div class="embed-preview-footer" id="embedPreviewFooterWrap" hidden>
<img class="embed-preview-icon" id="embedPreviewAuthorIcon" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" hidden>
<img class="embed-preview-icon" id="embedPreviewFooterIcon" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" hidden>
<small id="embedPreviewFooter" hidden></small>
</div>
</div>
</div>
<div class="embed-actions"><button data-act="clearEmbed" type="button">clear embed</button></div>
</div>
</details>
<details class="embed-box" id="buttonsBox">
<summary><span>BUTTONS</span><small id="buttonsHint">optional · link buttons under the message</small></summary>
<div class="embed-body">
<div class="embed-fields">
<div class="embed-fields-head"><span>LINK BUTTONS</span><small id="buttonsCount">0 of 5 buttons</small></div>
<div class="embed-fields-list" id="buttonsList"></div>
<div class="embed-actions">
<button data-act="addButton" type="button">add button</button>
<button data-act="clearButtons" type="button">clear buttons</button>
</div>
</div>
<div class="buttons-preview" id="buttonsPreview" hidden aria-label="Button preview"></div>
</div>
</details>
<details class="embed-box" id="themeBox">
<summary><span>THEME</span><small id="themeHint">optional · share a client theme</small></summary>
<div class="embed-body">
<label class="field" for="themeColors">COLORS <span>1 to 5 hex colors · comma separated</span><input id="themeColors" type="text" maxlength="80" autocomplete="off" spellcheck="false" placeholder="#5865F2, #7258F2, #9858F2"></label>
<div class="two">
<label class="field" for="themeAngle">ANGLE <span>0 to 360</span><input id="themeAngle" type="number" min="0" max="360" step="1" value="0"></label>
<label class="field" for="themeMix">BASE MIX <span>0 to 100</span><input id="themeMix" type="number" min="0" max="100" step="1" value="58"></label>
</div>
<label class="field" for="themeBase">BASE THEME<select id="themeBase" aria-label="Theme base">
<option value="1">dark</option>
<option value="2">light</option>
<option value="3">darker</option>
<option value="4">midnight</option>
</select></label>
<div class="theme-preview" id="themePreview" hidden aria-label="Theme preview"><span>theme preview</span></div>
<div class="embed-actions"><button data-act="clearTheme" type="button">clear theme</button></div>
</div>
</details>
<div class="tpl-row">
<label class="field" for="templatePick">TEMPLATE <span>optional \u00b7 fills the queue with saved lines</span></label>
<div class="tpl-tools">
<select id="templatePick" aria-label="Message template"><option value="">no template</option></select>
<button data-act="deleteTemplate" type="button">delete</button>
</div>
<div class="draft-save tpl-save">
<input id="templateName" type="text" maxlength="32" placeholder="template name" aria-label="Template name" spellcheck="false">
<button data-act="saveTemplate" type="button">save template</button>
</div>
<div class="tpl-io">
<button data-act="exportTemplates" type="button">export templates</button>
<button data-act="importTemplates" type="button">import templates</button>
<input id="templateImportFile" type="file" accept="application/json,.json" hidden>
</div>
<p class="tpl-line" id="templateLine">template none \u00b7 free text</p>
</div>
<label class="field" for="variables">VARIABLES <span>optional · name=value · 20 max</span></label>
<textarea id="variables" class="vars-box" rows="2" spellcheck="false" placeholder="name=ezur&#10;greeting=hello {{name}}"></textarea>
<div class="meta-row"><span id="varsCount">0 vars</span><span id="varsHint">use {{name}} in any message</span></div>
<div class="queue-board" aria-labelledby="queueTitle">
<div class="queue-head"><span id="queueTitle">QUEUE BOARD</span><b id="queueMeta">0 lines</b></div>
<div class="queue-filter">
<input id="queueSearch" type="search" placeholder="filter lines" aria-label="Filter queue lines" autocomplete="off" spellcheck="false">
<button data-act="dropLong" type="button" hidden>drop over 1800</button>
</div>
<ol class="queue-list" id="queueBoard" aria-label="Queue lines"></ol>
<div class="queue-render" id="previewBox" hidden aria-labelledby="previewTitle">
<div class="render-head"><span id="previewTitle">DRY-RUN PREVIEW</span><b id="previewMeta">0 lines</b></div>
<ol class="render-list" id="previewList" aria-label="Lines as they render"></ol>
<p class="render-note" id="previewNote"></p>
<p class="render-stats" id="queueStats"></p>
<p class="render-stats render-dup" id="queueDup" hidden></p>
<p class="render-stats" id="queueRead" hidden></p>
<p class="render-stats render-sched" id="queueSched"></p>
<div class="render-tools" id="previewTools">
<button data-act="refreshPreview" type="button">refresh preview</button>
<button data-act="copyPlan" type="button">copy plan</button>
<button data-act="formatPreview" type="button" aria-pressed="false" title="Show how the lines look on Discord">discord look</button>
<button data-act="dropEmpty" type="button" hidden>drop empty</button>
<button data-act="dropRenderedLong" type="button" hidden>drop over 2000</button>
</div>
</div>
<p class="queue-empty" id="queueEmpty">Add one message per line. The board shows each line and its length.</p>
<p class="queue-repeats" id="queueRepeats" role="status" hidden></p>
<p class="queue-error" id="queueError" hidden></p>
<div class="queue-tools">
<button data-act="importQueue" type="button">import queue</button>
<button data-act="exportQueue" type="button">export queue</button>
<button data-act="dedupeQueue" type="button">dedupe queue</button>
<button data-act="toggleReplace" type="button" aria-expanded="false" aria-controls="replaceBox">find &amp; replace</button>
<button data-act="undoQueue" type="button" hidden>undo</button>
<button data-act="clearQueue" type="button">clear queue</button>
<button data-act="splitLong" type="button" hidden>split over 2000</button>
<input id="queueFile" type="file" accept=".txt,.csv,text/plain,text/csv" hidden>
</div>
<div class="queue-replace" id="replaceBox" hidden>
<input id="replaceFind" type="search" placeholder="find" aria-label="Find text in the queue" autocomplete="off" spellcheck="false">
<input id="replaceWith" type="text" placeholder="replace with" aria-label="Replace with text" autocomplete="off" spellcheck="false">
<button data-act="replaceCase" type="button" aria-pressed="false" title="Match case" aria-label="Match case">Aa</button>
<button data-act="replaceAll" type="button" disabled>replace all</button>
<span class="replace-hint" id="replaceHint" role="status" aria-live="polite">type to find</span>
<button data-act="closeReplace" type="button" title="Close find and replace" aria-label="Close find and replace">×</button>
</div>
<div class="draft-save">
<input id="draftName" type="text" maxlength="40" placeholder="draft name" aria-label="Draft name" spellcheck="false">
<button data-act="saveDraft" type="button">save draft</button>
</div>
<div class="drafts" id="draftsBox" hidden aria-labelledby="draftsTitle">
<div class="drafts-head"><span id="draftsTitle">DRAFTS</span><b id="draftsCount">0 kept</b></div>
<ol class="draft-list" id="draftList"></ol>
</div>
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
<button data-token="{channel}" type="button" title="The channel this send goes to (#name, or channel ID when the name is not read yet)">channel</button>
<button data-token="{channelid}" type="button" title="The numeric channel ID this send goes to">channel id</button>
<button data-token="{pick:a|b|c}" type="button">pick</button>
<button data-token="{{name}}" type="button" title="Custom variable from VARIABLES">variable</button>
<button data-token="{a|b}" type="button" title="Pick one of the choices at random. Nest braces for more.">spintax</button>
</div>
<label class="field" for="maxSends">RUN LIMIT <span id="maxHint">legit cap 200</span><input id="maxSends" type="number" min="1" max="200" step="1"></label>
<section class="api-box" id="apiBox" aria-labelledby="apiTitle">
<div class="api-head"><span id="apiTitle">SEND BY API</span><span id="apiSub">Discord API v9</span></div>
<div class="seg api-mode" role="group" aria-label="Send mode">
<button data-api-mode="token" type="button" aria-pressed="true">TOKEN</button>
<button data-api-mode="webhook" type="button" aria-pressed="false">WEBHOOK</button>
</div>
<div id="tokenFields" class="api-fields">
<label class="field" for="apiChannel">CHANNEL ID<input id="apiChannel" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
<div class="recent-channels" id="recentChannels" role="group" aria-label="Recent channels" hidden></div>
<div class="channel-pick" id="channelPickRow" hidden>
<input id="channelPickFilter" type="text" autocomplete="off" spellcheck="false" placeholder="filter channels" aria-label="Filter server channels">
<select id="guildChannelPick" aria-label="Server channels"></select>
<p class="channel-pick-hint" id="channelPickHint" hidden></p>
</div>
<label class="field" for="apiExtra">EXTRA CHANNELS <span>optional · rotates per send</span><input id="apiExtra" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="comma separated channel IDs"></label>
<label class="field" for="apiToken">TOKEN</label>
<p class="token-state" id="tokenState">No token detected. Paste one by hand or press Detect again.</p>
<div class="token-row">
<input id="apiToken" type="password" autocomplete="off" spellcheck="false" placeholder="Your Discord token">
<button data-act="showToken" type="button" aria-pressed="false">Show</button>
</div>
<p class="api-user" id="apiUser" hidden></p>
</div>
<div id="webhookFields" class="api-fields" hidden>
<label class="field" for="apiWebhook">WEBHOOK URL</label>
<p class="token-state" id="webhookState">No webhook saved. Paste the webhook URL from Discord.</p>
<div class="token-row">
<input id="apiWebhook" type="password" autocomplete="off" spellcheck="false" placeholder="https://discord.com/api/webhooks/...">
<button data-act="showWebhook" type="button" aria-pressed="false">Show</button>
</div>
<label class="field" for="webhookName">USERNAME <span>optional · overrides the webhook name</span><input id="webhookName" type="text" maxlength="80" autocomplete="off" spellcheck="false" placeholder="webhook name"></label>
<label class="field" for="webhookAvatar">AVATAR URL <span>optional</span><input id="webhookAvatar" type="url" maxlength="2048" autocomplete="off" spellcheck="false" placeholder="https://example.com/avatar.png"></label>
<div class="two">
<label class="field" for="webhookThreadName">THREAD NAME <span>optional · forum webhook</span><input id="webhookThreadName" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="New post title"></label>
<label class="field" for="webhookTags">TAG IDS <span>optional · up to 5</span><input id="webhookTags" type="text" maxlength="200" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
</div>
<div class="tag-row">
<button data-act="loadWebhookTags" type="button">load tags</button>
<span class="tag-note" id="webhookTagNote">Load the forum tags with a saved token.</span>
</div>
<div class="tag-chips" id="webhookTagChips" role="group" aria-label="Forum tags" hidden></div>
<p class="api-note" id="webhookThreadNote">A forum webhook with a thread name starts a new post. Tag IDs come from the forum channel.</p>
</div>
<div class="api-actions">
<button data-act="detect" data-token-only type="button">Detect again</button>
<button data-act="checkToken" data-token-only type="button">Check token</button>
<button data-act="checkChannel" data-token-only type="button">Check channel</button>
<button data-act="listChannels" data-token-only type="button">List channels</button>
<button data-act="useChannel" data-token-only type="button">Use open channel</button>
<button data-act="checkWebhook" data-webhook-only type="button" hidden>Check webhook</button>
<button data-act="clearApi" type="button">Clear saved</button>
</div>
<p class="api-name" id="apiName" aria-live="polite">Add a channel ID and a token.</p>
<div class="thread-box" id="threadBox" hidden>
<div class="thread-head"><span>new forum thread</span><small class="thread-hint">The first queue line starts the thread.</small></div>
<label class="field" for="threadName">THREAD NAME <span>1–100 chars · empty = first line</span><input id="threadName" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="thread name"></label>
<label class="field" for="threadTag" id="threadTagField" hidden>TAG<select id="threadTag" aria-label="Forum tag"></select></label>
<label class="field" for="threadArchive">ARCHIVE AFTER<select id="threadArchive" aria-label="Thread archive time">
<option value="">server default</option>
<option value="60">1 hour</option>
<option value="1440">1 day</option>
<option value="4320">3 days</option>
<option value="10080">7 days</option>
</select></label>
<button data-act="createThread" type="button">create thread</button>
</div>
<details class="embed-box forward-box" id="forwardBox" data-token-only>
<summary><span>FORWARD A MESSAGE</span><small id="forwardHint">optional · send one forward to the target channel</small></summary>
<div class="embed-body">
<label class="field" for="forwardMessage">MESSAGE ID <span>15 to 22 digits</span><input id="forwardMessage" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
<label class="field" for="forwardChannel">FROM CHANNEL ID <span>optional · empty = target channel</span><input id="forwardChannel" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
<div class="embed-actions"><button data-act="forwardMessage" type="button">forward message</button></div>
<p class="api-note" id="forwardNote">Sends one forward to the target channel. The source message must be readable. Token mode only.</p>
</div>
</details>
<details class="embed-box forward-box" id="editBox">
<summary><span>EDIT A MESSAGE</span><small id="editHint">optional · change one sent message</small></summary>
<div class="embed-body">
<label class="field" for="editMessageId">MESSAGE ID <span>15 to 22 digits</span><input id="editMessageId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
<label class="field" for="editThreadId" data-webhook-only hidden>THREAD ID <span>optional · webhook message in a thread</span><input id="editThreadId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
<label class="field" for="editText">NEW TEXT <span>max 2000 chars</span><textarea id="editText" rows="2" spellcheck="false" placeholder="new message text"></textarea></label>
<div class="embed-actions">
<button data-act="loadEditMessage" data-token-only type="button">load message</button>
<button data-act="useLastSent" type="button">use last sent</button>
<button data-act="editMessage" type="button">edit message</button>
</div>
<p class="api-note" id="editNote">Changes the text of one message in the target channel. Works in token mode and webhook mode. load message fills the text in token mode.</p>
</div>
</details>
<details class="embed-box forward-box" id="reactionBox" data-token-only>
<summary><span>REACTIONS</span><small id="reactionHint">optional · add or clear reactions</small></summary>
<div class="embed-body">
<label class="field" for="reactMessageId">MESSAGE ID <span>15 to 22 digits</span><input id="reactMessageId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
<label class="field" for="reactEmoji">EMOJI <span>one emoji or name:id</span><input id="reactEmoji" type="text" autocomplete="off" spellcheck="false" placeholder="🔥 or party:123456789012345678"></label>
<div class="tag-row" id="reactQuickRow" role="group" aria-label="Quick emojis">
<button data-act="quickEmoji" data-emoji="👍" type="button">👍</button>
<button data-act="quickEmoji" data-emoji="❤️" type="button">❤️</button>
<button data-act="quickEmoji" data-emoji="🔥" type="button">🔥</button>
<button data-act="quickEmoji" data-emoji="😂" type="button">😂</button>
<button data-act="quickEmoji" data-emoji="🎉" type="button">🎉</button>
<button data-act="quickEmoji" data-emoji="👀" type="button">👀</button>
</div>
<div class="embed-actions">
<button data-act="addReaction" type="button">add reaction</button>
<button data-act="removeReaction" type="button">remove mine</button>
<button data-act="clearReactionEmoji" type="button">clear emoji</button>
<button data-act="clearReactions" type="button">clear all</button>
</div>
<div class="tag-row">
<button data-act="loadReactionUsers" type="button">load users</button>
<span class="tag-note" id="reactionNote">Load the users who reacted with a saved token.</span>
</div>
<div class="pin-list reaction-list" id="reactionUsers" role="group" aria-label="Reaction users" hidden></div>
<p class="api-note" id="reactionHelp">Adds your reaction, removes it, or clears reactions on one message. clear emoji and clear all need Manage Messages. load users shows who reacted with one emoji. Token mode only.</p>
</div>
</details>
<details class="embed-box forward-box" id="pinBox" data-token-only>
<summary><span>PINS</span><small id="pinHint">optional · pin or unpin a message</small></summary>
<div class="embed-body">
<label class="field" for="pinMessageId">MESSAGE ID <span>15 to 22 digits</span><input id="pinMessageId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
<div class="embed-actions">
<button data-act="pinMessage" type="button">pin message</button>
<button data-act="unpinMessage" type="button">unpin message</button>
</div>
<div class="tag-row">
<button data-act="loadPins" type="button">load pins</button>
<span class="tag-note" id="pinNote">Load the pins with a saved token.</span>
</div>
<div class="pin-list" id="pinList" role="group" aria-label="Pinned messages" hidden></div>
<p class="api-note" id="pinHelp">Pin or unpin one message, or load the pins in the target channel. Needs the Pin Messages permission. Token mode only.</p>
</div>
</details>
<details class="embed-box forward-box" id="recentBox" data-token-only>
<summary><span>RECENT MESSAGES</span><small id="recentHint">optional · pick a message ID</small></summary>
<div class="embed-body">
<div class="tag-row">
<button data-act="loadRecent" type="button">load recent</button>
<button data-act="loadOlder" type="button">load older</button>
<span class="tag-note" id="recentNote">Load the last messages with a saved token.</span>
</div>
<div class="pin-list recent-list" id="recentList" role="group" aria-label="Recent messages" hidden></div>
<div class="tag-row" id="recentBulkRow" hidden>
<button data-act="pickAllRecent" type="button">pick all</button>
<button data-act="bulkDelete" type="button">delete picked</button>
<span class="tag-note" id="recentPickNote">Pick 2 or more messages.</span>
</div>
<p class="api-note" id="recentHelp">Reads the last messages in the target channel. load older adds the next older page. edit fills the edit message ID; reply fills the reply field in TIMING. Pick rows to delete them in one call. Token mode only.</p>
</div>
</details>
<details class="embed-box forward-box" id="searchBox" data-token-only>
<summary><span>SEARCH</span><small id="searchHint">optional · find messages in this channel</small></summary>
<div class="embed-body">
<label class="field" for="searchText">SEARCH TEXT <span>max 1024 chars</span><input id="searchText" type="text" autocomplete="off" spellcheck="false" placeholder="words to find"></label>
<div class="two">
<label class="field" for="searchAuthor">AUTHOR ID <span>optional</span><input id="searchAuthor" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
<label class="field" for="searchHas">HAS<select id="searchHas" aria-label="Search filter">
<option value="">anything</option>
<option value="file">file</option>
<option value="image">image</option>
<option value="link">link</option>
<option value="embed">embed</option>
<option value="poll">poll</option>
<option value="sticker">sticker</option>
</select></label>
</div>
<div class="two">
<label class="field" for="searchSort">SORT<select id="searchSort" aria-label="Search sort">
<option value="newest" selected>newest first</option>
<option value="oldest">oldest first</option>
<option value="relevance">relevance</option>
</select></label>
<label class="switch"><input id="searchWhole" type="checkbox"><i></i><span><b>whole server</b><small>Search every channel in the server.</small></span></label>
</div>
<div class="two">
<label class="field" for="searchPinned">PINNED<select id="searchPinned" aria-label="Pinned filter">
<option value="">any</option>
<option value="true">pinned</option>
<option value="false">not pinned</option>
</select></label>
<label class="field" for="searchMention">MENTION USER ID <span>optional</span><input id="searchMention" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
</div>
<label class="field" for="searchMentionRole">MENTION ROLE ID <span>optional</span><input id="searchMentionRole" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
<div class="embed-actions">
<button data-act="searchMessages" type="button">search messages</button>
<button data-act="searchMore" type="button">more results</button>
</div>
<div class="tag-row">
<span class="tag-note" id="searchNote">Search the target channel with a saved token.</span>
</div>
<div class="pin-list search-list" id="searchList" role="group" aria-label="Search results" hidden></div>
<p class="api-note" id="searchHelp">Finds messages in the target channel by text, author or type. whole server searches every channel in the server. pinned and mention filters narrow the list. edit fills the edit message ID when the result is in the target channel; copy copies the message ID. Token mode only.</p>
</div>
</details>
<details class="embed-box forward-box" id="membersBox" data-token-only>
<summary><span>MEMBERS</span><small id="membersHint">optional · find a user ID by name</small></summary>
<div class="embed-body">
<label class="field" for="memberQuery">MEMBER NAME <span>username or nickname</span><input id="memberQuery" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="name starts with"></label>
<div class="embed-actions"><button data-act="searchMembers" type="button">search members</button></div>
<div class="tag-row">
<span class="tag-note" id="membersNote">Search the server members with a saved token.</span>
</div>
<div class="pin-list member-list" id="memberList" role="group" aria-label="Server members" hidden></div>
<div class="group-head"><span>find by id</span></div>
<label class="field" for="memberLookupId">USER ID <span>15 to 22 digits</span><input id="memberLookupId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
<div class="embed-actions"><button data-act="findMember" type="button">find by id</button></div>
<p class="api-note" id="membersHelp">Finds server members by name or nickname, or by user ID. copy copies the user ID; mention adds &lt;@ID&gt; to the message box. Token mode only.</p>
</div>
</details>
<details class="embed-box forward-box" id="rolesBox" data-token-only>
<summary><span>ROLES</span><small id="rolesHint">optional · list server roles</small></summary>
<div class="embed-body">
<div class="embed-actions">
<button data-act="loadRoles" type="button">load roles</button>
<button data-act="loadRoleCounts" type="button">load counts</button>
</div>
<div class="tag-row">
<span class="tag-note" id="rolesNote">Load the server roles with a saved token.</span>
</div>
<div class="pin-list role-list" id="roleList" role="group" aria-label="Server roles" hidden></div>
<p class="api-note" id="rolesHelp">Lists the server roles. copy copies the role ID; mention adds &lt;@&amp;ID&gt; to the message box. load counts shows how many members have each role. Token mode only.</p>
</div>
</details>
<details class="embed-box forward-box" id="channelEditBox" data-token-only>
<summary><span>CHANNEL EDIT</span><small id="channelEditHint">optional · rename, topic, slowmode or nsfw</small></summary>
<div class="embed-body">
<label class="field" for="channelEditName">CHANNEL NAME <span>1–100 chars</span><input id="channelEditName" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="Channel name"></label>
<label class="field" for="channelEditTopic">TOPIC <span>0–1024 chars</span><textarea id="channelEditTopic" rows="2" maxlength="1024" spellcheck="false" placeholder="What is this channel about?"></textarea></label>
<div class="two">
<label class="field" for="channelEditSlow">SLOWMODE (S) <span>0–21600</span><input id="channelEditSlow" type="number" min="0" max="21600" step="1" value="0"></label>
<label class="switch"><input id="channelEditNsfw" type="checkbox"><i></i><span><b>age-restricted</b><small>Marks the channel as NSFW.</small></span></label>
</div>
<div class="embed-actions">
<button data-act="loadChannelEdit" type="button">load channel</button>
<button data-act="saveChannelEdit" type="button">save channel</button>
</div>
<div class="tag-row">
<span class="tag-note" id="channelEditNote">Load the target channel to edit it.</span>
</div>
<p class="api-note" id="channelEditHelp">Edits the target channel name, topic, slowmode or age-restricted flag. Load first, then save. Needs Manage Channels. Token mode only.</p>
</div>
</details>
<details class="embed-box forward-box" id="permsBox" data-token-only>
<summary><span>PERMS</span><small id="permsHint">optional · check member or role permissions</small></summary>
<div class="embed-body">
<div class="two">
<label class="field" for="permsTarget">TARGET<select id="permsTarget" aria-label="Permission target">
<option value="member" selected>member</option>
<option value="role">role</option>
</select></label>
<label class="field" for="permsScope">SCOPE<select id="permsScope" aria-label="Permission scope">
<option value="channel" selected>this channel</option>
<option value="guild">whole server</option>
</select></label>
</div>
<label class="field" for="permsId">USER OR ROLE ID <span>15 to 22 digits</span><input id="permsId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
<label class="switch"><input id="permsImplicit" type="checkbox"><i></i><span><b>skip implicit masking</b><small>Channel checks only. Shows raw bits without view or connect masking.</small></span></label>
<div class="embed-actions"><button data-act="checkPermissions" type="button">check perms</button></div>
<div class="tag-row">
<span class="tag-note" id="permsNote">Check a member or role with a saved token.</span>
</div>
<div class="pin-list perm-list" id="permsList" role="group" aria-label="Permissions" hidden></div>
<p class="api-note" id="permsHelp">Checks what a member or role can do in the target channel or the whole server. Uses the new permission endpoints. Token mode only.</p>
</div>
</details>
<details class="embed-box forward-box" id="inviteBox" data-token-only>
<summary><span>INVITE</span><small id="inviteHint">optional · create or list channel invites</small></summary>
<div class="embed-body">
<div class="two">
<label class="field" for="inviteMaxAge">MAX AGE<select id="inviteMaxAge" aria-label="Invite max age">
<option value="3600">1 hour</option>
<option value="86400" selected>1 day</option>
<option value="604800">7 days</option>
<option value="0">never</option>
</select></label>
<label class="field" for="inviteMaxUses">MAX USES <span>0 = no limit</span><input id="inviteMaxUses" type="number" min="0" max="100" step="1" value="0"></label>
</div>
<div class="two">
<label class="switch"><input id="inviteTemporary" type="checkbox"><i></i><span><b>temporary</b><small>Only grants temporary membership.</small></span></label>
<label class="switch"><input id="inviteUnique" type="checkbox"><i></i><span><b>unique</b><small>Always makes a new invite code.</small></span></label>
</div>
<div class="embed-actions"><button data-act="createInvite" type="button">create invite</button></div>
<div class="pin-row invite-row" id="inviteResult" hidden>
<div class="pin-main invite-main"><b id="inviteLink"></b><span id="inviteMeta"></span></div>
<div class="recent-actions"><button data-act="copyInvite" type="button">copy</button></div>
</div>
<div class="tag-row">
<button data-act="loadInvites" type="button">load invites</button>
<span class="tag-note" id="inviteNote">Load the channel invites with a saved token.</span>
</div>
<div class="pin-list invite-list" id="inviteList" role="group" aria-label="Channel invites" hidden></div>
<p class="api-note" id="inviteHelp">Create a channel invite or list the existing invites. copy puts the link on the clipboard; revoke deletes it. Token mode only.</p>
</div>
</details>
<details class="embed-box forward-box" id="webhooksBox" data-token-only>
<summary><span>WEBHOOKS</span><small id="webhooksHint">optional · create or list channel webhooks</small></summary>
<div class="embed-body">
<label class="field" for="webhookNewName">WEBHOOK NAME <span>1–80 chars</span><input id="webhookNewName" type="text" maxlength="80" autocomplete="off" spellcheck="false" placeholder="My webhook"></label>
<div class="embed-actions">
<button data-act="createWebhook" type="button">create webhook</button>
<button data-act="loadWebhooks" type="button">load webhooks</button>
</div>
<div class="tag-row">
<span class="tag-note" id="webhooksNote">Load the channel webhooks with a saved token.</span>
</div>
<div class="pin-list webhook-list" id="webhookList" role="group" aria-label="Channel webhooks" hidden></div>
<p class="api-note" id="webhooksHelp">Creates or lists the webhooks in the target channel. use fills the webhook URL and turns on webhook mode; delete removes the webhook after a second press. Needs Manage Webhooks. Token mode only.</p>
</div>
</details>
<details class="embed-box forward-box" id="threadToolBox" data-token-only>
<summary><span>THREADS</span><small id="threadToolHint">optional · start or pick a thread</small></summary>
<div class="embed-body">
<label class="field" for="threadFromMessage">MESSAGE ID <span>15 to 22 digits</span><input id="threadFromMessage" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
<label class="field" for="threadFromName">THREAD NAME <span>1–100 chars</span><input id="threadFromName" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="Thread title"></label>
<label class="field" for="threadFromArchive">ARCHIVE AFTER<select id="threadFromArchive" aria-label="Thread archive time">
<option value="">server default</option>
<option value="60">1 hour</option>
<option value="1440">1 day</option>
<option value="4320">3 days</option>
<option value="10080">7 days</option>
</select></label>
<div class="embed-actions">
<button data-act="startThreadFromMessage" type="button">start thread</button>
<button data-act="startEmptyThread" type="button">start empty thread</button>
</div>
<div class="tag-row">
<button data-act="loadThreads" type="button">load threads</button>
<span class="tag-note" id="threadListNote">Load the active threads with a saved token.</span>
</div>
<div class="pin-list thread-list" id="threadList" role="group" aria-label="Active threads" hidden></div>
<div class="tag-row">
<button data-act="loadArchivedThreads" type="button">load archived</button>
<span class="tag-note" id="archivedNote">Load the archived threads with a saved token.</span>
</div>
<div class="pin-list thread-list" id="archivedList" role="group" aria-label="Archived threads" hidden></div>
<div class="tag-row">
<button data-act="loadPrivateArchivedThreads" type="button">load private archived</button>
<span class="tag-note" id="privateArchivedNote">Load your private archived threads with a saved token.</span>
</div>
<div class="pin-list thread-list" id="privateArchivedList" role="group" aria-label="Private archived threads" hidden></div>
<div class="group-head"><span>edit thread</span></div>
<label class="field" for="threadEditName">THREAD NAME <span>1–100 chars</span><input id="threadEditName" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="Thread title"></label>
<div class="two">
<label class="field" for="threadEditArchive">ARCHIVE AFTER<select id="threadEditArchive" aria-label="Edit thread archive time">
<option value="">keep current</option>
<option value="60">1 hour</option>
<option value="1440">1 day</option>
<option value="4320">3 days</option>
<option value="10080">7 days</option>
</select></label>
<label class="field" for="threadEditSlow">SLOWMODE (S) <span>0–21600</span><input id="threadEditSlow" type="number" min="0" max="21600" step="1" value="0"></label>
</div>
<label class="switch"><input id="threadEditLocked" type="checkbox"><i></i><span><b>locked</b><small>Only people with Manage Threads can unarchive a locked thread.</small></span></label>
<div class="embed-actions">
<button data-act="loadThreadInfo" type="button">load thread</button>
<button data-act="saveThreadInfo" type="button">save thread</button>
</div>
<div class="tag-row">
<span class="tag-note" id="threadEditHint">optional · rename, lock or set slowmode</span>
</div>
<div class="tag-row">
<span class="tag-note" id="threadEditNote">Load the target thread to edit it.</span>
</div>
<div class="group-head"><span>thread members</span></div>
<label class="field" for="threadMemberUser">USER ID <span>15 to 22 digits</span><input id="threadMemberUser" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
<div class="embed-actions">
<button data-act="loadThreadMembers" type="button">load members</button>
<button data-act="addThreadMember" type="button">add member</button>
</div>
<div class="tag-row">
<span class="tag-note" id="threadMembersHint">optional · list, add or remove thread members</span>
</div>
<div class="tag-row">
<span class="tag-note" id="threadMembersNote">Load the thread members with a saved token.</span>
</div>
<div class="pin-list thread-list" id="threadMemberList" role="group" aria-label="Thread members" hidden></div>
<p class="api-note" id="threadToolHelp">Starts a thread on a message, or lists the active server threads. start empty thread makes a public thread; use sets a thread as the target channel; join adds you to it; leave removes you. archive closes an active thread; load archived lists closed threads; unarchive opens one again. load private archived lists your private closed threads. edit thread changes the name, lock, archive time or slowmode; load members lists who is in the thread, add member adds one user and remove removes one. Token mode only.</p>
</div>
</details>
<p class="api-note" id="apiNote">The token stays in this browser and is never logged. Tampermonkey keeps it in its own storage, away from the page. Dry run makes no API call.</p>
</section>
</section>
<section class="pane" data-pane="timing" id="pane-timing" role="tabpanel" aria-labelledby="tab-timing" hidden>
<div class="field-group">
<div class="group-head"><span>pace</span></div>
<div class="two">
<label class="field" for="legitDelay">LEGIT DELAY (S)<input id="legitDelay" type="number" min="1" max="3600" step="1"></label>
<label class="field" for="startDelay">START DELAY (S)<input id="startDelay" type="number" min="0" max="3600" step="5"></label>
</div>
<label class="field" for="jitter">LEGIT JITTER <span>±% of the delay · 0 = fixed</span><input id="jitter" type="number" min="0" max="50" step="1"></label>
<div class="slowmode-match" id="slowmodeMatch" role="status" hidden>
<span id="slowmodeMatchText"></span>
<button data-act="matchSlowmode" type="button">match slowmode</button>
</div>
</div>
<p class="mode-note" id="modeNote">Simple mode shows the main timing. Switch to Advanced for typing, breaks, limits and schedule.</p>
<div class="field-group" data-advanced="1">
<div class="group-head"><span>typing &amp; breaks</span></div>
<div class="two">
<label class="field" for="typeMin">TYPE MIN (MS)<input id="typeMin" type="number" min="120" max="5000" step="10"></label>
<label class="field" for="typeMax">TYPE MAX (MS)<input id="typeMax" type="number" min="120" max="5000" step="10"></label>
</div>
<div class="two">
<label class="field" for="breakEvery">BREAK EVERY<input id="breakEvery" type="number" min="0" max="100" step="1"></label>
<label class="field" for="breakFor">BREAK (S)<input id="breakFor" type="number" min="0" max="3600" step="5"></label>
</div>
</div>
<div class="field-group" data-advanced="1">
<div class="group-head"><span>limits</span></div>
<label class="field" for="failLimit">STOP AFTER <span>failed sends · 1–10</span><input id="failLimit" type="number" min="1" max="10" step="1"></label>
<label class="field" for="autoPauseEvery">PAUSE AFTER <span>sends · 0 = off</span><input id="autoPauseEvery" type="number" min="0" max="500" step="1"></label>
<label class="field" for="stopAfter">run time cap <span>minutes · 0 = off</span><input id="stopAfter" type="number" min="0" max="1440" step="1"></label>
</div>
<div class="field-group" data-advanced="1">
<div class="group-head"><span>schedule</span></div>
<label class="field" for="startAt">start at <span>HH:MM · empty = now</span><input id="startAt" type="time" step="60"></label>
<div class="two">
<label class="field" for="windowFrom">send from <span>HH:MM</span><input id="windowFrom" type="time" step="60"></label>
<label class="field" for="windowTo">send until <span>HH:MM</span><input id="windowTo" type="time" step="60"></label>
</div>
<p class="window-note" id="windowNote">Sends all day. Set both times to hold a run outside the window.</p>
</div>
<div class="field-group" data-advanced="1">
<div class="group-head"><span>reply, tts &amp; react</span></div>
<label class="field" for="replyTo">REPLY TO MESSAGE ID <span>optional · 15 to 22 digits · one channel</span><input id="replyTo" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="message ID"></label>
<label class="switch"><input id="tts" type="checkbox"><i></i><span><b>tts</b><small>Discord reads the message aloud. Needs the TTS permission.</small></span></label>
<label class="field" for="reactWith">REACT WITH <span>emoji · optional · unicode or name:id</span><input id="reactWith" type="text" autocomplete="off" spellcheck="false" placeholder="🔥"></label>
</div>
<div class="field-group">
<div class="group-head"><span>switches</span></div>
<label class="field" for="deleteAfter">DELETE AFTER <span>seconds · 0 = off</span><input id="deleteAfter" type="number" min="0" max="3600" step="1"></label>
<p class="window-note" id="deleteNote">Off. Each sent message stays in the channel.</p>
<label class="switch"><input id="skipRepeats" type="checkbox"><i></i><span><b>skip repeats for 60 s</b><small>Do not send the same line to the same channel twice inside a minute. Live runs only.</small></span></label>
<label class="switch"><input id="noPings" type="checkbox"><i></i><span><b>no pings</b><small>Do not ping users or roles. The mention text still shows.</small></span></label>
<label class="switch"><input id="silent" type="checkbox"><i></i><span><b>silent send</b><small>No push notifications. The message still shows in the channel.</small></span></label>
<label class="switch"><input id="crosspost" type="checkbox"><i></i><span><b>publish announcement</b><small>Crosspost each sent message in an announcement channel.</small></span></label>
<label class="switch"><input id="pinMessage" type="checkbox"><i></i><span><b>pin message</b><small>Pin each sent message. Needs the Pin Messages permission.</small></span></label>
<label class="switch"><input id="noEmbeds" type="checkbox"><i></i><span><b>no link previews</b><small>Links stay as text. Discord adds no embed card.</small></span></label>
<label class="switch"><input id="typing" type="checkbox"><i></i><span><b>Typing pause</b><small>Add a small human pause in Legit mode.</small></span></label>
<label class="switch"><input id="dryRun" type="checkbox"><i></i><span><b>Dry run</b><small>Log the plan. Do not call the API. Live mode is never saved: every reload starts in dry run.</small></span></label>
<label class="switch"><input id="sound" type="checkbox"><i></i><span><b>End sound</b><small>One short beep when the run ends.</small></span></label>
</div>
<div class="themes" role="group" aria-label="Themes">
<div class="themes-head">
<span>themes</span>
<button class="bar-button" id="themeToggle" data-act="theme" type="button" aria-pressed="false" title="Switch to the light theme">light theme</button>
</div>
<div class="theme-grid">
<button class="swatch" data-theme="night" type="button" aria-pressed="true" title="Night: dark panel"><i class="sw sw-night" aria-hidden="true"></i><b>night</b><small>dark</small></button>
<button class="swatch" data-theme="rgb" type="button" aria-pressed="false" title="RGB: the hue cycles"><i class="sw sw-rgb" aria-hidden="true"><em></em></i><b>rgb</b><small>cycles hue</small></button>
<button class="swatch" data-theme="paper" type="button" aria-pressed="false" title="Paper: light panel"><i class="sw sw-paper" aria-hidden="true"></i><b>paper</b><small>light</small></button>
</div>
</div>
<p class="fineprint">Mentions for @everyone and @here are always defused. Direct messages are blocked. Legit delay is 1 second or more. Rage sends back to back with no gap, no repeat guard, no rate-limit wait, no failed-send stop and no run cap; Stop always ends it.</p>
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
<button data-act="exportLog" type="button">Export log</button>
<button data-act="clear" type="button">Clear log</button>
</div>
<div class="log-filter" role="group" aria-label="Filter log entries">
<span>show</span>
<button data-log="all" type="button" aria-pressed="true">all</button>
<button data-log="sent" type="button" aria-pressed="false">sent</button>
<button data-log="failed" type="button" aria-pressed="false">failed</button>
<button data-log="info" type="button" aria-pressed="false">info</button>
<b id="logShown">0 of 0</b>
</div>
<input id="file" type="file" accept="application/json,.json" hidden>
<ol class="log" id="log"><li class="empty">Nothing yet. The first run writes here.</li></ol>
</section>
<section class="pane" data-pane="check" id="pane-check" role="tabpanel" aria-labelledby="tab-check" hidden>
<div class="doctor-head">
<div><b>Check my setup</b><small>Read-only checks. The storage test writes one key, then removes it.</small></div>
<button data-act="doctor" type="button">Run check</button>
<button data-act="checkUpdate" type="button">Check update</button>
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
<span title="Alt+Shift+S show or hide the panel; Alt+Shift+X stop a run; Alt+Shift+P pause or resume">Alt+Shift+S</span>
<span id="clock">--:--</span>
</footer>
</div>
<div class="notice" id="notice" role="status" aria-live="polite" hidden></div>
</div>
`;
}
return { render };
})();
'use strict';
const DS_UI = (function () {
const C = globalThis.DS_CORE;
const DOCTOR = globalThis.DS_DOCTOR;
const API = globalThis.DS_API;
const TOKEN = globalThis.DS_TOKEN;
const PRESETS = globalThis.DS_PRESETS;
const VERSION = '1.73.0';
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
let webhookList = [];
let webhooksLoaded = false;
let webhookDeleteArmed = '';
let webhookDeleteTimer = null;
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
function paintEditHint() {
if (!refs.editHint) return;
const hookMode = webhookMode();
const idRaw = field('editMessageId') ? field('editMessageId').value.trim() : '';
const threadRaw = hookMode && field('editThreadId') ? field('editThreadId').value.trim() : '';
const text = field('editText') ? field('editText').value : '';
const idOk = !idRaw || Boolean(C.messageId(idRaw));
const threadOk = !threadRaw || Boolean(API.channelId(threadRaw));
let hint = 'optional · change one sent message';
let state = 'off';
if (idRaw || text || threadRaw) {
if (!idOk) {
hint = 'message ID must be 15 to 22 digits';
state = 'bad';
} else if (!idRaw) {
hint = 'add a message ID to edit';
state = 'bad';
} else if (!text.trim()) {
hint = 'add the new message text';
state = 'bad';
} else if (text.length > C.LIMITS.maxLength) {
hint = 'new text is over 2000 characters';
state = 'bad';
} else if (!threadOk) {
hint = 'thread ID must be 15 to 22 digits';
state = 'bad';
} else {
hint = (hookMode ? 'edits webhook message ' : 'edits message ') + idRaw + ' · ' + text.length + ' chars';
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
if (!C.messageId(idRaw)) {
setNotice('Edit message ID must be 15 to 22 digits.', 'bad');
return;
}
if (!text.trim()) {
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
noPings: config.noPings === true,
threadId: threadRaw,
origin: apiOrigin(),
})
: await API.editMessage({
channelId: apiState.channelId,
token: apiState.token,
messageId: idRaw,
content: text,
noPings: config.noPings === true,
origin: apiOrigin(),
});
if (!result.ok) {
setNotice(result.error || 'Edit failed.', 'bad');
logEntry('err', 'Edit failed: ' + (result.error || 'unknown error'));
return;
}
const label = hookMode ? webhookLabel() : (apiChannel && apiChannel.name ? '#' + apiChannel.name : 'channel ' + API.channelId(apiState.channelId));
logEntry('ok', label + ' · edited message ' + idRaw + ' · ' + text);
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
if (!String(result.content || '').trim()) {
setNotice('This message has no text.', 'bad');
return;
}
if (field('editText')) field('editText').value = result.content;
paintEditHint();
const who = result.author ? '@' + result.author : 'unknown user';
logEntry('ok', 'loaded message ' + idRaw + ' from ' + who);
setNotice('Loaded message ' + idRaw + ' from ' + who + '.');
} finally {
if (button) {
button.disabled = false;
button.textContent = 'load message';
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
meta.textContent = 'ID ' + row.id + when;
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
let hint = 'optional · list, add or remove thread members';
if (raw) hint = C.messageId(raw) ? 'adds user ' + raw : 'user ID must be 15 to 22 digits';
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
small.textContent = row.joinedAt && row.joinedAt.length >= 10 ? 'joined ' + row.joinedAt.slice(0, 10) : 'thread member';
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
} else if (text.length > 1024) {
hint = 'search text is over 1024 chars';
state = 'bad';
} else if (!text) {
if (author || has || whole || sort !== 'newest' || pinned || mention || mentionRole) {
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
if (!text) return { error: 'Add search text.' };
if (text.length > 1024) return { error: 'Search text is over 1024 characters.' };
if (author && !C.messageId(author)) return { error: 'Author ID must be 15 to 22 digits.' };
if (mention && !C.messageId(mention)) return { error: 'Mention ID must be 15 to 22 digits.' };
if (mentionRole && !C.messageId(mentionRole)) return { error: 'Role ID must be 15 to 22 digits.' };
if (pinned && pinned !== 'true' && pinned !== 'false') return { error: 'Pinned filter is not valid.' };
return { text, author, has, sort, whole, pinned, mention, mentionRole };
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
let hint = 'optional · find a user ID by name';
let state = 'off';
if (query.length > 100) {
hint = 'name is over 100 characters';
state = 'bad';
} else if (query) {
const short = query.length > 28 ? query.slice(0, 28) + '...' : query;
hint = 'searches "' + short + '" in this server';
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
const small = document.createElement('small');
small.textContent = row.joinedAt && row.joinedAt.length >= 10 ? 'joined ' + row.joinedAt.slice(0, 10) : 'server member';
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
// Round 130: server roles. Lists role IDs and offers copy and mention.
function paintRoles() {
const box = refs.roleList;
const rows = Array.isArray(roleList) ? roleList : [];
if (refs.rolesHint) {
refs.rolesHint.textContent = rows.length
? rows.length + (rows.length === 1 ? ' role' : ' roles') + ' · copy or mention'
: 'optional · list server roles';
}
if (!box) return;
box.hidden = !rows.length;
box.textContent = '';
if (!rows.length) return;
for (const row of rows) {
const item = document.createElement('div');
item.className = 'pin-row role-row';
item.dataset.roleId = row.id;
const main = document.createElement('div');
main.className = 'pin-main role-main';
const name = document.createElement('b');
name.textContent = '@' + (row.name || row.id);
const meta = document.createElement('span');
const color = row.color ? ' · color #' + row.color.toString(16).padStart(6, '0') : '';
meta.textContent = 'ID ' + row.id + color + (row.managed ? ' · managed' : '') + (row.everyone ? ' · everyone' : '');
const small = document.createElement('small');
const count = roleCounts && typeof roleCounts[row.id] === 'number' ? roleCounts[row.id] : null;
const countText = count === null ? '' : ' · ' + count + (count === 1 ? ' member' : ' members');
small.textContent = 'position ' + (row.position || 0) + (row.mentionable ? ' · mentionable' : '') + countText;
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
};
if (field('channelEditName')) field('channelEditName').value = channelEditLoaded.name;
if (field('channelEditTopic')) field('channelEditTopic').value = channelEditLoaded.topic;
if (field('channelEditSlow')) field('channelEditSlow').value = String(channelEditLoaded.slowmode);
if (field('channelEditNsfw')) field('channelEditNsfw').checked = channelEditLoaded.nsfw;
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
};
if (field('channelEditName')) field('channelEditName').value = channelEditLoaded.name;
if (field('channelEditTopic')) field('channelEditTopic').value = channelEditLoaded.topic;
if (field('channelEditSlow')) field('channelEditSlow').value = String(channelEditLoaded.slowmode);
if (field('channelEditNsfw')) field('channelEditNsfw').checked = channelEditLoaded.nsfw;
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
const result = await API.createInvite({
channelId: apiState.channelId,
token: apiState.token,
maxAge,
maxUses,
temporary,
unique,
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
// Round 128: channel webhook manager. The webhook token is a secret; the
// panel only uses it to fill the webhook URL field and never logs it.
function paintWebhooksHint() {
if (!refs.webhooksHint) return;
const name = field('webhookNewName') ? field('webhookNewName').value.trim() : '';
let hint = 'optional · create or list channel webhooks';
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
const more = targets.length > 1 ? ' + ' + (targets.length - 1) + ' more' : '';
setNotice('Channel checked: ' + (apiChannel.name ? '#' + apiChannel.name : apiChannel.id) + more + '.'
+ (extra ? ' ' + extra : ''), warning ? 'bad' : '');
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
if (field('channelEditName')) field('channelEditName').value = '';
if (field('channelEditTopic')) field('channelEditTopic').value = '';
if (field('channelEditSlow')) field('channelEditSlow').value = '0';
if (field('channelEditNsfw')) field('channelEditNsfw').checked = false;
if (field('permsTarget')) field('permsTarget').value = 'member';
if (field('permsScope')) field('permsScope').value = 'channel';
if (field('permsId')) field('permsId').value = '';
if (field('permsImplicit')) field('permsImplicit').checked = false;
webhookList = [];
webhooksLoaded = false;
disarmWebhookDelete();
if (field('webhookNewName')) field('webhookNewName').value = '';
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
paintThreadEditHint();
paintThreadMembersHint();
paintThreadMembers();
paintMembersHint();
paintMembers();
paintInviteResult();
paintInvites();
paintWebhooksHint();
paintWebhooks();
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
if (refs.threadEditNote) refs.threadEditNote.textContent = 'Load the target thread to edit it.';
if (refs.threadMembersNote) refs.threadMembersNote.textContent = 'Load the thread members with a saved token.';
if (refs.membersNote) refs.membersNote.textContent = 'Search the server members with a saved token.';
if (refs.webhooksNote) refs.webhooksNote.textContent = 'Load the channel webhooks with a saved token.';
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
if (input.id === 'editMessageId' || input.id === 'editText' || input.id === 'editThreadId') {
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
if (input.id === 'searchText' || input.id === 'searchAuthor' || input.id === 'searchHas' || input.id === 'searchSort' || input.id === 'searchWhole') {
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
if (input.id === 'channelEditName' || input.id === 'channelEditTopic' || input.id === 'channelEditSlow' || input.id === 'channelEditNsfw') {
paintChannelEditHint();
return;
}
if (input.id === 'permsTarget' || input.id === 'permsScope' || input.id === 'permsId') {
paintPermissionsHint();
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
for (const id of ['searchText', 'searchAuthor', 'searchHas', 'searchSort', 'searchWhole', 'searchPinned', 'searchMention', 'searchMentionRole']) {
if (field(id)) {
field(id).addEventListener('input', paintSearchHint);
field(id).addEventListener('change', paintSearchHint);
}
}
const searchMembersButton = shell.querySelector('[data-act="searchMembers"]');
if (searchMembersButton) searchMembersButton.addEventListener('click', searchMembers);
if (field('memberQuery')) field('memberQuery').addEventListener('input', paintMembersHint);
const loadRolesButton = shell.querySelector('[data-act="loadRoles"]');
if (loadRolesButton) loadRolesButton.addEventListener('click', loadRoles);
const loadRoleCountsButton = shell.querySelector('[data-act="loadRoleCounts"]');
if (loadRoleCountsButton) loadRoleCountsButton.addEventListener('click', loadRoleCounts);
const loadChannelEditButton = shell.querySelector('[data-act="loadChannelEdit"]');
if (loadChannelEditButton) loadChannelEditButton.addEventListener('click', loadChannelEdit);
const saveChannelEditButton = shell.querySelector('[data-act="saveChannelEdit"]');
if (saveChannelEditButton) saveChannelEditButton.addEventListener('click', saveChannelEdit);
for (const id of ['channelEditName', 'channelEditTopic', 'channelEditSlow', 'channelEditNsfw']) {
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
const addThreadMemberButton = shell.querySelector('[data-act="addThreadMember"]');
if (addThreadMemberButton) addThreadMemberButton.addEventListener('click', addThreadMember);
if (field('threadMemberUser')) field('threadMemberUser').addEventListener('input', paintThreadMembersHint);
if (field('themeBase')) field('themeBase').addEventListener('change', commitForm);
const clearThemeButton = shell.querySelector('[data-act="clearTheme"]');
if (clearThemeButton) clearThemeButton.addEventListener('click', clearTheme);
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
for (const id of ['channelEditName', 'channelEditTopic', 'channelEditSlow', 'permsId', 'memberLookupId']) {
if (field(id)) field(id).addEventListener('paste', pasteIntoField);
}
guardPanelKeys();
shell.querySelector('[data-act="clearApi"]').addEventListener('click', clearApi);
for (const input of shell.querySelectorAll('input, textarea')) {
if (input.id === 'apiChannel' || input.id === 'apiExtra' || input.id === 'apiToken' || input.id === 'apiWebhook' || input.id === 'webhookName' || input.id === 'webhookAvatar' || input.id === 'webhookThreadName' || input.id === 'webhookTags' || input.id === 'forwardMessage' || input.id === 'forwardChannel' || input.id === 'editMessageId' || input.id === 'editText' || input.id === 'editThreadId' || input.id === 'pinMessageId' || input.id === 'reactMessageId' || input.id === 'reactEmoji' || input.id === 'searchText' || input.id === 'searchAuthor' || input.id === 'searchWhole' || input.id === 'searchPinned' || input.id === 'searchMention' || input.id === 'searchMentionRole' || input.id === 'webhookNewName' || input.id === 'threadFromMessage' || input.id === 'threadFromName' || input.id === 'threadEditName' || input.id === 'threadEditLocked' || input.id === 'threadEditSlow' || input.id === 'threadMemberUser' || input.id === 'memberQuery' || input.id === 'memberLookupId' || input.id === 'channelEditName' || input.id === 'channelEditTopic' || input.id === 'channelEditSlow' || input.id === 'channelEditNsfw' || input.id === 'permsTarget' || input.id === 'permsScope' || input.id === 'permsId' || input.id === 'permsImplicit' || input.id === 'inviteMaxAge' || input.id === 'inviteMaxUses' || input.id === 'inviteTemporary' || input.id === 'inviteUnique' || input.id === 'draftName' || input.id === 'templateName' || input.id === 'queueSearch' || input.id === 'channelPickFilter') continue;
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
forwardBox: $('#forwardBox'),
forwardHint: $('#forwardHint'),
editBox: $('#editBox'),
editHint: $('#editHint'),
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
inviteBox: $('#inviteBox'),
inviteHint: $('#inviteHint'),
inviteResult: $('#inviteResult'),
inviteLink: $('#inviteLink'),
inviteMeta: $('#inviteMeta'),
inviteNote: $('#inviteNote'),
inviteList: $('#inviteList'),
webhooksBox: $('#webhooksBox'),
webhooksHint: $('#webhooksHint'),
webhookList: $('#webhookList'),
webhooksNote: $('#webhooksNote'),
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
})();