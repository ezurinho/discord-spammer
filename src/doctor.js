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

    rows.push({
      key: 'account',
      label: 'Discord account',
      value: 'not stored',
      detail: 'The panel reads the open page only. It asks for no token and saves no account.',
      state: 'info',
    });

    rows.push({
      key: 'channel',
      label: 'Open channel',
      value: channel.direct ? 'direct message' : channel.label || 'no channel',
      detail: channel.direct
        ? 'Direct messages are blocked by design.'
        : channel.label && channel.label !== 'no channel'
          ? 'The run follows this channel key and stops if it changes.'
          : 'Open a server channel before a run.',
      state: channel.direct || !channel.label || channel.label === 'no channel' ? 'bad' : 'ok',
    });

    rows.push({
      key: 'messages',
      label: 'Queue data',
      value: messages.length ? messages.length + ' ready' : 'no messages',
      detail: messages.length
        ? 'Run limit ' + Number(config.maxSends || 0) + '; ' + (config.dryRun ? 'dry run is on.' : 'live send is on.')
        : 'Add at least one message in Compose.',
      state: messages.length ? 'ok' : 'bad',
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
    return {
      version,
      rows,
      ok,
      warnings,
      summary: ok + ' ok · ' + warnings + ' to review',
      checkedAt: new Date().toISOString(),
    };
  }

  return {
    compareVersions,
    browserLabel,
    explainError,
    buildReport,
  };
});
