'use strict';

(function boot() {
  const C = globalThis.DS_CORE;
  const params = new URLSearchParams(location.search);
  const preview = params.has('preview');
  const demoUpdate = preview ? params.get('update') : null;
  if (!C.isDiscordHost(location.host) && !preview) return;

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function visible(node) {
    if (!node || !node.getClientRects().length) return false;
    const style = getComputedStyle(node);
    return style.visibility !== 'hidden' && style.display !== 'none';
  }

  function findComposer() {
    const boxes = Array.from(document.querySelectorAll('div[role="textbox"][contenteditable="true"]')).filter(visible);
    return boxes.find((box) => box.closest('form')) || boxes[0] || null;
  }

  function hasComposer() {
    return Boolean(findComposer());
  }

  function composerEmpty() {
    const box = findComposer();
    return Boolean(box) && !C.normalizeText(box.textContent);
  }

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

  function selectAll(box) {
    box.focus();
    const range = document.createRange();
    range.selectNodeContents(box);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }

  function insertText(box, text) {
    selectAll(box);
    let ok = false;
    try {
      ok = document.execCommand('insertText', false, text);
    } catch (_) {
      ok = false;
    }
    if (!ok || C.normalizeText(box.textContent) !== C.normalizeText(text)) {
      selectAll(box);
      try {
        document.execCommand('delete', false);
      } catch (_) {
        /* The next step still tries an input event. */
      }
      box.dispatchEvent(new InputEvent('beforeinput', {
        inputType: 'insertText',
        data: text,
        bubbles: true,
        cancelable: true,
      }));
      box.dispatchEvent(new InputEvent('input', {
        inputType: 'insertText',
        data: text,
        bubbles: true,
      }));
    }
    return C.normalizeText(box.textContent) === C.normalizeText(text);
  }

  function clearBox(box) {
    selectAll(box);
    try {
      document.execCommand('delete', false);
    } catch (_) {
      /* The return value tells the caller if text remains. */
    }
    return !C.normalizeText(box.textContent);
  }

  function sendButton(box) {
    const form = box.closest('form');
    if (!form) return null;
    const buttons = Array.from(form.querySelectorAll('button')).filter(visible);
    return buttons.find((button) => {
      const label = String(button.getAttribute('aria-label') || button.title || '');
      return /send/i.test(label) && !button.disabled;
    }) || buttons.find((button) => button.type === 'submit' && !button.disabled) || null;
  }

  function pressEnter(box) {
    for (const type of ['keydown', 'keypress', 'keyup']) {
      box.dispatchEvent(new KeyboardEvent(type, {
        key: 'Enter',
        code: 'Enter',
        keyCode: 13,
        which: 13,
        bubbles: true,
        cancelable: true,
      }));
    }
  }

  function alertText() {
    const nodes = Array.from(document.querySelectorAll('[role="alert"], [class*="toast"]'));
    for (const node of nodes) {
      const text = C.normalizeText(node.textContent);
      if (/slowmode|rate limit|too fast|try again/i.test(text)) return text;
    }
    return '';
  }

  async function send(text, config, expectedKey) {
    if (expectedKey && channelKey() !== expectedKey) {
      throw new Error('Channel changed before send. Run stopped.');
    }
    const info = preview ? { direct: false } : C.channelFromPath(location.pathname);
    if (!info) throw new Error('Open a server channel first.');
    if (info.direct) throw new Error('Direct messages are blocked.');
    const box = findComposer();
    if (!box) throw new Error('No message box found. Open a channel and try again.');
    if (C.normalizeText(box.textContent)) throw new Error('The message box has text. Clear it first.');
    if (text.length > 2000) throw new Error('Discord accepts 2000 characters or fewer.');
    const startPath = location.pathname;

    if (!insertText(box, text)) {
      clearBox(box);
      throw new Error('Discord did not accept the text. Click the message box and try again.');
    }

    if (config.typing) {
      const wait = config.typeMin + Math.random() * Math.max(0, config.typeMax - config.typeMin);
      await sleep(wait);
    } else {
      await sleep(120);
    }

    if (!preview && location.pathname !== startPath) {
      clearBox(box);
      throw new Error('Channel changed before send. Run stopped.');
    }

    if (config.dryRun) {
      if (!clearBox(box)) return { ok: false, error: 'Could not clear the message box after dry run.' };
      return { ok: true, dry: true };
    }

    const button = sendButton(box);
    if (button) button.click();
    else pressEnter(box);

    let empty = false;
    let lost = false;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      await sleep(200);
      const liveBox = findComposer();
      if (!liveBox) {
        lost = true;
        break;
      }
      if (!C.normalizeText(liveBox.textContent)) {
        empty = true;
        break;
      }
      if (attempt === 4) {
        const retry = sendButton(liveBox);
        if (retry) retry.click();
      }
    }

    if (lost) return { ok: false, error: 'Lost the message box after send. Check the channel.' };

    if (!empty) {
      const warning = alertText();
      const liveBox = findComposer();
      if (liveBox) clearBox(liveBox);
      return {
        ok: false,
        error: warning || 'Discord did not send. Check slowmode, permissions or the channel.',
      };
    }

    return { ok: true, dry: false };
  }

  function mount() {
    if (!document.documentElement) return;
    DS_UI.mount({
      send,
      hasComposer,
      composerEmpty,
      preview,
      demoUpdate,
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
