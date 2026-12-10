/* MenuDirecto QR · util.js — utilidades seguras (DOM sin innerHTML, formato, almacenamiento) */
(function () {
  'use strict';
  const MD = (window.MD = window.MD || {});
  const U = (MD.util = {});

  function append(el, child) {
    if (child == null || child === false || child === true) return;
    if (Array.isArray(child)) { child.forEach(function (c) { append(el, c); }); return; }
    if (child instanceof Node) { el.appendChild(child); return; }
    el.appendChild(document.createTextNode(String(child))); // siempre texto, nunca HTML
  }

  /** Crea un elemento. Los textos se insertan como texto plano (anti-XSS). */
  U.h = function h(tag, props) {
    const el = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (k) {
        const v = props[k];
        if (v == null || v === false) return;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k === 'dataset') Object.assign(el.dataset, v);
        else if (k.length > 2 && k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
        else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') el[k] = v;
        else el.setAttribute(k, v === true ? '' : String(v));
      });
    }
    for (let i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  };

  U.svgEl = function (tag, attrs) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { el.setAttribute(k, String(attrs[k])); });
    return el;
  };

  /* Íconos vectoriales monocromáticos de trazo fino (1.5px). Sin emojis. */
  const ICONS = {
    search: ['M10.5 18a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15Z', 'm21 21-5.2-5.2'],
    pin: ['M12 21s-7-6.1-7-11.5a7 7 0 1 1 14 0C19 14.9 12 21 12 21Z', 'M12 12.2a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z'],
    clock: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', 'M12 7v5l3 2'],
    bag: ['M5 8h14l-1 12.5a1 1 0 0 1-1 .9H7a1 1 0 0 1-1-.9L5 8Z', 'M9 10V6.5a3 3 0 0 1 6 0V10'],
    close: ['M6 6l12 12', 'M18 6 6 18'],
    plus: ['M12 5v14', 'M5 12h14'],
    minus: ['M5 12h14'],
    info: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', 'M12 11v5', 'M12 8h.01'],
    lock: ['M6.5 11h11a1 1 0 0 1 1 1v7.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V12a1 1 0 0 1 1-1Z', 'M8.5 11V8a3.5 3.5 0 0 1 7 0v3'],
    pause: ['M9 6v12', 'M15 6v12'],
    arrow: ['M5 12h14', 'm13 6 6 6-6 6'],
    check: ['m5 12.5 4.5 4.5L19 7.5'],
    chat: ['M4.5 19.5 6 15.6A8 8 0 1 1 9 18.8l-4.5.7Z', 'M9 11h.01', 'M12.5 11h.01', 'M16 11h.01'],
    phone: ['M6.6 3.5h2.6l1.4 4-2 1.3a11 11 0 0 0 5.6 5.6l1.3-2 4 1.4v2.6a1.6 1.6 0 0 1-1.7 1.6A15.5 15.5 0 0 1 5 5.2a1.6 1.6 0 0 1 1.6-1.7Z'],
    archive: ['M4 5h16v4H4z', 'M5.5 9v9.5a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9', 'M10 13h4'],
    bell: ['M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Z', 'M10 20.5a2 2 0 0 0 4 0']
  };
  U.icon = function (name, cls) {
    const svg = U.svgEl('svg', { viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false', class: 'ico' + (cls ? ' ' + cls : '') });
    (ICONS[name] || []).forEach(function (d) { svg.appendChild(U.svgEl('path', { d: d })); });
    return svg;
  };

  /* Micro-animación de pulsación (scale 0.92 → 1). */
  U.press = function (el) {
    if (!el || !el.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    el.animate([{ transform: 'scale(1)' }, { transform: 'scale(0.92)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
  };

  U.clear = function (el) { while (el.firstChild) el.removeChild(el.firstChild); return el; };

  /** Solo permite URLs http(s) o rutas relativas. Devuelve '' si no es segura. */
  U.safeUrl = function (u) {
    if (typeof u !== 'string') return '';
    u = u.trim();
    if (!u || u.length > 600) return '';
    try {
      const parsed = new URL(u, location.href);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
      return u;
    } catch (e) { return ''; }
  };

  U.norm = function (s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  };

  U.slug = function (s) {
    return U.norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'item';
  };

  U.uid = function (prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  };

  U.num = function (v, def) {
    const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'));
    return isFinite(n) ? n : (def === undefined ? 0 : def);
  };

  U.debounce = function (fn, ms) {
    let t;
    return function () { const a = arguments, c = this; clearTimeout(t); t = setTimeout(function () { fn.apply(c, a); }, ms); };
  };

  U.isHexColor = function (c) { return typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c.trim()); };

  U.luminance = function (hex) {
    const n = parseInt(hex.slice(1), 16);
    const f = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f((n >> 16) & 255) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255);
  };

  // ---- Moneda ----
  let moneyFmt = null, moneyFmt0 = null;
  U.setCurrency = function (code, locale) {
    try {
      moneyFmt = new Intl.NumberFormat(locale, { style: 'currency', currency: code, minimumFractionDigits: 2 });
      moneyFmt0 = new Intl.NumberFormat(locale, { style: 'currency', currency: code, minimumFractionDigits: 0, maximumFractionDigits: 0 });
    } catch (e) {
      moneyFmt = moneyFmt0 = null;
    }
  };
  U.money = function (n) {
    n = Math.round(U.num(n) * 100) / 100;
    const whole = Math.abs(n - Math.round(n)) < 0.005;
    if (moneyFmt) return (whole ? moneyFmt0 : moneyFmt).format(n);
    return '$' + (whole ? String(Math.round(n)) : n.toFixed(2));
  };

  // ---- localStorage seguro ----
  let prefix = 'menudirecto';
  U.setStoragePrefix = function (p) { prefix = String(p || 'menudirecto'); };
  U.storage = {
    get: function (key, def) {
      try { const v = localStorage.getItem(prefix + ':' + key); return v == null ? def : JSON.parse(v); } catch (e) { return def; }
    },
    set: function (key, val) {
      try { localStorage.setItem(prefix + ':' + key, JSON.stringify(val)); return true; } catch (e) { return false; }
    },
    remove: function (key) { try { localStorage.removeItem(prefix + ':' + key); } catch (e) { /* noop */ } }
  };
  U.session = {
    get: function (key, def) { try { const v = sessionStorage.getItem(prefix + ':' + key); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
    set: function (key, val) { try { sessionStorage.setItem(prefix + ':' + key, JSON.stringify(val)); } catch (e) { /* noop */ } },
    remove: function (key) { try { sessionStorage.removeItem(prefix + ':' + key); } catch (e) { /* noop */ } }
  };

  U.download = function (filename, data, mime) {
    const blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = U.h('a', { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
  };

  U.copy = function (text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  };
  function fallbackCopy(text) {
    const ta = U.h('textarea', { style: 'position:fixed;opacity:0;top:0;left:0', 'aria-hidden': 'true' });
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }

  // ---- Toast ----
  let toastTimer;
  U.toast = function (msg, kind) {
    let box = document.getElementById('toast');
    if (!box) {
      box = U.h('div', { id: 'toast', class: 'toast', role: 'status', 'aria-live': 'polite' });
      document.body.appendChild(box);
    }
    box.textContent = msg;
    box.className = 'toast show' + (kind ? ' toast--' + kind : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { box.className = 'toast'; }, 2600);
  };

  // ---- Hojas modales (bottom sheet en móvil, panel en escritorio) ----
  const stack = [];
  let scrollLockY = 0;

  function lockScroll() {
    if (stack.length === 1) {
      scrollLockY = window.scrollY;
      document.body.classList.add('no-scroll');
      document.body.style.top = '-' + scrollLockY + 'px';
    }
  }
  function unlockScroll() {
    if (stack.length === 0) {
      document.body.classList.remove('no-scroll');
      document.body.style.top = '';
      window.scrollTo(0, scrollLockY);
    }
  }

  /** opts: {title, content(Node), className, onClose} -> {el, body, close} */
  U.openSheet = function (opts) {
    const previousFocus = document.activeElement;
    const titleId = U.uid('st');
    const closeBtn = U.h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Cerrar' }, U.icon('close'));
    const body = U.h('div', { class: 'sheet__body' }, opts.content);
    const sheet = U.h('section', { class: 'sheet ' + (opts.className || ''), role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId, tabindex: '-1' },
      U.h('header', { class: 'sheet__head' }, U.h('h2', { id: titleId, class: 'sheet__title', text: opts.title || '' }), closeBtn),
      body
    );
    const overlay = U.h('div', { class: 'overlay' }, sheet);
    let closed = false;
    const api = {
      el: sheet,
      body: body,
      setTitle: function (t) { document.getElementById(titleId).textContent = t; },
      close: function () {
        if (closed) return;
        closed = true;
        const i = stack.indexOf(api);
        if (i >= 0) stack.splice(i, 1);
        overlay.classList.remove('open');
        setTimeout(function () { overlay.remove(); }, 300);
        unlockScroll();
        if (opts.onClose) opts.onClose();
        if (previousFocus && previousFocus.focus && document.contains(previousFocus)) { try { previousFocus.focus({ preventScroll: true }); } catch (e) { /* noop */ } }
      }
    };
    closeBtn.addEventListener('click', api.close);
    overlay.addEventListener('mousedown', function (e) { if (e.target === overlay) api.close(); });
    stack.push(api);
    lockScroll();
    document.body.appendChild(overlay);
    requestAnimationFrame(function () { overlay.classList.add('open'); if (!sheet.contains(document.activeElement)) sheet.focus({ preventScroll: true }); });
    return api;
  };

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && stack.length) { stack[stack.length - 1].close(); }
    if (e.key === 'Tab' && stack.length) { // trampa de foco sencilla
      const top = stack[stack.length - 1].el;
      const f = top.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])');
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (!top.contains(document.activeElement)) { first.focus(); e.preventDefault(); }
      else if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
      else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
    }
  });

  U.confirmDialog = function (message, okLabel, onOk) {
    let sheet;
    const content = U.h('div', { class: 'confirm' },
      U.h('p', { text: message }),
      U.h('div', { class: 'row-actions' },
        U.h('button', { class: 'btn btn--ghost', type: 'button', text: 'Cancelar', onClick: function () { sheet.close(); } }),
        U.h('button', { class: 'btn btn--danger', type: 'button', text: okLabel || 'Aceptar', onClick: function () { sheet.close(); onOk(); } })
      ));
    sheet = U.openSheet({ title: 'Confirmar', content: content, className: 'sheet--small' });
  };
})();
