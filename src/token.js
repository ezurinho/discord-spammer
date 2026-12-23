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
