(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.DS_TOKEN = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const STORE = 'ds.token.v1';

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

  function read(win) {
    const store = storageOf(win);
    if (!store) return null;
    try {
      const raw = store.getItem(STORE);
      if (!raw) return null;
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

  function save(win, value, options) {
    const token = parseToken(value);
    if (!token) return null;
    const store = storageOf(win);
    if (!store) return null;
    const previous = read(win);
    if (previous && !(options && options.force)) return previous;
    const entry = { token, at: new Date().toISOString() };
    try {
      store.setItem(STORE, JSON.stringify(entry));
      return entry;
    } catch (_) {
      return null;
    }
  }

  function clear(win) {
    const store = storageOf(win);
    if (!store) return;
    try {
      store.removeItem(STORE);
    } catch (_) {
      /* Storage is optional. */
    }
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
    if (!isToken(unquote(value))) return null;
    return save(win, value, { force: false });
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

  return { STORE, isToken, parseToken, headerValue, fromFetch, read, save, clear, install, detect, redact };
});

// This runs before Discord draws the page. The UI loads much later.
if (typeof window !== 'undefined' && window.document) {
  try {
    globalThis.DS_TOKEN.install(window);
  } catch (_) {
    /* The iframe fallback still works. */
  }
}
