/* MenuDirecto QR · store.js — datos: configuración, menú editable, carrito, horarios, totales y mensaje de WhatsApp */
(function () {
  'use strict';
  const MD = (window.MD = window.MD || {});
  const U = MD.util;
  const S = (MD.store = {});

  const DAY_KEYS = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'];
  const DAY_NAMES = { dom: 'Domingo', lun: 'Lunes', mar: 'Martes', mie: 'Miércoles', jue: 'Jueves', vie: 'Viernes', sab: 'Sábado' };
  const DAY_ORDER = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'];
  S.DAY_NAMES = DAY_NAMES;
  S.DAY_ORDER = DAY_ORDER;

  /* ------------------------------------------------------------------ */
  /* Configuración                                                       */
  /* ------------------------------------------------------------------ */
  S.cfg = null;

  S.initConfig = function (raw) {
    if (!raw || typeof raw !== 'object') throw new Error('No se encontró CONFIG_MENU (revisa config-menu.js).');
    const c = raw;
    c.negocio = c.negocio || {};
    c.tema = c.tema || {};
    c.moneda = c.moneda || { codigo: 'MXN', locale: 'es-MX' };
    c.horarios = c.horarios || {};
    c.zonasEnvio = Array.isArray(c.zonasEnvio) ? c.zonasEnvio : [];
    c.pagos = c.pagos || {};
    c.etiquetas = Array.isArray(c.etiquetas) ? c.etiquetas : [];
    c.modalidades = (Array.isArray(c.modalidades) ? c.modalidades : []).filter(function (m) { return m && m.activo !== false; });
    if (!c.modalidades.length) c.modalidades = [{ id: 'recoger', nombre: 'Recoger en sucursal', activo: true }];
    const sv = window.CONFIG_SERVICIO || {};
    const override = String(sv.whatsappPedidos || '').replace(/\D/g, '');
    c.whatsapp = override || String(c.whatsapp || '').replace(/\D/g, '');
    c.idAlmacen = c.idAlmacen || 'menudirecto';
    U.setStoragePrefix(c.idAlmacen);
    U.setCurrency(c.moneda.codigo || 'MXN', c.moneda.locale || 'es-MX');
    S.cfg = c;
    return c;
  };

  S.enabledPayments = function (modeId) {
    const p = S.cfg.pagos, out = [];
    if (p.efectivo && p.efectivo.activo) out.push({ id: 'efectivo', nombre: p.efectivo.nombre || 'Efectivo' });
    if (p.transferencia && p.transferencia.activo) out.push({ id: 'transferencia', nombre: p.transferencia.nombre || 'Transferencia' });
    if (p.tarjeta && p.tarjeta.activo && (!Array.isArray(p.tarjeta.modalidades) || p.tarjeta.modalidades.indexOf(modeId) >= 0)) {
      out.push({ id: 'tarjeta', nombre: p.tarjeta.nombre || 'Tarjeta' });
    }
    return out;
  };

  /* ------------------------------------------------------------------ */
  /* Sanitización del menú (también protege las importaciones JSON)       */
  /* ------------------------------------------------------------------ */
  function str(v, max) { return (typeof v === 'string' || typeof v === 'number' ? String(v) : '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max || 200); }
  function price(v) { const n = U.num(v, 0); return Math.max(0, Math.min(1000000, Math.round(n * 100) / 100)); }

  S.sanitizeMenu = function (raw) {
    if (!raw || typeof raw !== 'object') throw new Error('El archivo no tiene el formato del menú.');
    const cats = [], seenCat = {};
    (Array.isArray(raw.categorias) ? raw.categorias : []).slice(0, 40).forEach(function (c) {
      if (!c || typeof c !== 'object') return;
      const nombre = str(c.nombre, 60);
      if (!nombre) return;
      let id = U.slug(str(c.id, 40) || nombre);
      while (seenCat[id]) id += '-2';
      seenCat[id] = true;
      cats.push({ id: id, nombre: nombre, icono: str(c.icono, 8) });
    });
    if (!cats.length) throw new Error('El menú debe tener al menos una categoría.');

    const prods = [], seen = {};
    (Array.isArray(raw.productos) ? raw.productos : []).slice(0, 600).forEach(function (p) {
      if (!p || typeof p !== 'object') return;
      const nombre = str(p.nombre, 80);
      const cat = str(p.cat, 40);
      if (!nombre || !seenCat[cat]) return;
      let id = U.slug(str(p.id, 50) || nombre);
      while (seen[id]) id += '-2';
      seen[id] = true;
      const opciones = [];
      (Array.isArray(p.opciones) ? p.opciones : []).slice(0, 12).forEach(function (o, oi) {
        if (!o || typeof o !== 'object') return;
        const titulo = str(o.titulo, 60);
        const items = [];
        (Array.isArray(o.items) ? o.items : []).slice(0, 40).forEach(function (it) {
          if (!it || typeof it !== 'object') return;
          const n = str(it.nombre, 60).replace(/[,|]/g, ' ');
          if (n) items.push({ nombre: n, precio: price(it.precio) });
        });
        if (!titulo || !items.length) return;
        const tipo = o.tipo === 'multiple' ? 'multiple' : o.tipo === 'variante' ? 'variante' : 'unica';
        opciones.push({
          id: U.slug(str(o.id, 30) || titulo) + (oi ? '-' + oi : ''),
          titulo: titulo, tipo: tipo, requerido: tipo === 'variante' ? true : !!o.requerido,
          max: tipo === 'multiple' ? Math.max(1, Math.min(items.length, Math.floor(U.num(o.max, items.length)) || items.length)) : 1,
          items: items
        });
      });
      prods.push({
        id: id, cat: cat, nombre: nombre, desc: str(p.desc, 280), precio: price(p.precio),
        emoji: str(p.emoji, 8), img: U.safeUrl(p.img),
        etiquetas: (Array.isArray(p.etiquetas) ? p.etiquetas : []).map(function (t) { return str(t, 24); }).filter(Boolean).slice(0, 5),
        destacado: !!p.destacado, agotado: !!p.agotado, opciones: opciones
      });
    });
    return { categorias: cats, productos: prods };
  };

  /* ------------------------------------------------------------------ */
  /* Menú (base del config + ediciones guardadas por el Modo Dueño)       */
  /* ------------------------------------------------------------------ */
  S.menu = { categorias: [], productos: [] };
  const menuListeners = [];
  S.onMenu = function (fn) { menuListeners.push(fn); };
  function emitMenu() { menuListeners.forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } }); }

  S.baseMenu = function () {
    return S.sanitizeMenu({ categorias: S.cfg.categorias, productos: S.cfg.productos });
  };

  S.loadMenu = function () {
    const stored = U.storage.get('menu', null);
    S.hasLocalEdits = false;
    if (stored && stored.v === S.cfg.versionMenu && stored.data) {
      try { S.menu = S.sanitizeMenu(stored.data); S.hasLocalEdits = true; return; } catch (e) { /* cae al menú base */ }
    }
    S.menu = S.baseMenu();
  };

  S.saveMenu = function () {
    S.hasLocalEdits = true;
    U.storage.set('menu', { v: S.cfg.versionMenu, data: S.menu });
    revalidateCart();
    emitMenu();
  };

  S.resetMenu = function () {
    U.storage.remove('menu');
    S.hasLocalEdits = false;
    S.menu = S.baseMenu();
    revalidateCart();
    emitMenu();
  };

  S.replaceMenu = function (raw) {
    S.menu = S.sanitizeMenu(raw);
    S.saveMenu();
  };

  S.exportJSON = function () {
    return JSON.stringify({ app: 'MenuDirecto QR', version: S.cfg.versionMenu, categorias: S.menu.categorias, productos: S.menu.productos }, null, 2);
  };

  S.exportConfigSnippet = function () {
    return '  categorias: ' + JSON.stringify(S.menu.categorias, null, 2).replace(/\n/g, '\n  ') +
      ',\n\n  productos: ' + JSON.stringify(S.menu.productos, null, 2).replace(/\n/g, '\n  ') + '\n';
  };

  S.getProduct = function (id) {
    for (let i = 0; i < S.menu.productos.length; i++) if (S.menu.productos[i].id === id) return S.menu.productos[i];
    return null;
  };

  /* ------------------------------------------------------------------ */
  /* Precios y selecciones                                               */
  /* ------------------------------------------------------------------ */
  /** selecciones: { idGrupo: [nombreItem,...] } */
  S.unitPrice = function (prod, sel) {
    let total = prod.precio;
    // Variante (tamaño): su precio es el precio final del platillo.
    prod.opciones.forEach(function (g) {
      if (g.tipo !== 'variante') return;
      const chosen = (sel && sel[g.id]) || [];
      g.items.forEach(function (it) { if (chosen.indexOf(it.nombre) >= 0) total = it.precio; });
    });
    prod.opciones.forEach(function (g) {
      if (g.tipo === 'variante') return;
      const chosen = (sel && sel[g.id]) || [];
      g.items.forEach(function (it) { if (chosen.indexOf(it.nombre) >= 0) total += it.precio; });
    });
    return Math.round(total * 100) / 100;
  };

  /** Devuelve un texto de error o '' si las selecciones son válidas. */
  S.validateSelection = function (prod, sel) {
    for (let i = 0; i < prod.opciones.length; i++) {
      const g = prod.opciones[i];
      const chosen = ((sel && sel[g.id]) || []).filter(function (n) { return g.items.some(function (it) { return it.nombre === n; }); });
      if (g.requerido && chosen.length === 0) return 'Elige una opción en «' + g.titulo + '».';
      if (g.tipo !== 'multiple' && chosen.length > 1) return 'Solo puedes elegir una opción en «' + g.titulo + '».';
      if (g.tipo === 'multiple' && chosen.length > g.max) return 'Máximo ' + g.max + ' opciones en «' + g.titulo + '».';
    }
    return '';
  };

  S.needsOptions = function (prod) {
    return prod.opciones.some(function (g) { return g.requerido; });
  };

  /** Precio mínimo y lista de variantes (para mostrar «Desde» y los tamaños en la tarjeta). */
  S.priceInfo = function (prod) {
    const v = prod.opciones.filter(function (g) { return g.tipo === 'variante'; })[0];
    if (!v) return { desde: false, min: prod.precio, variants: [] };
    const prices = v.items.map(function (i) { return i.precio; });
    const min = Math.min.apply(null, prices);
    return { desde: prices.some(function (x) { return x !== min; }), min: min, variants: v.items };
  };

  /* ------------------------------------------------------------------ */
  /* Horarios                                                            */
  /* ------------------------------------------------------------------ */
  function toMin(hhmm) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ''));
    if (!m) return null;
    return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  }
  function fmt12(hhmm) {
    const m = toMin(hhmm);
    if (m == null) return hhmm;
    let h = Math.floor(m / 60) % 24; const mm = m % 60;
    const suf = h >= 12 ? 'p.\u00a0m.' : 'a.\u00a0m.';
    h = h % 12 || 12;
    return h + (mm ? ':' + String(mm).padStart(2, '0') : '') + ' ' + suf;
  }
  S.fmtTime = fmt12;

  function nowParts(date) {
    const tz = S.cfg.zonaHoraria;
    let fmt;
    try {
      fmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    } catch (e) {
      fmt = new Intl.DateTimeFormat('en-US', { weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    }
    const out = {};
    fmt.formatToParts(date || new Date()).forEach(function (p) { out[p.type] = p.value; });
    const map = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    return { day: map[out.weekday], min: (parseInt(out.hour, 10) % 24) * 60 + parseInt(out.minute, 10) };
  }

  function rangesOf(dayIdx) {
    const r = S.cfg.horarios[DAY_KEYS[(dayIdx + 7) % 7]];
    return (Array.isArray(r) ? r : []).map(function (x) { return { o: toMin(x[0]), c: toMin(x[1]), oS: x[0], cS: x[1] }; })
      .filter(function (x) { return x.o != null && x.c != null; });
  }

  /** {open:boolean, text:string, closesAt?:string} */
  S.openStatus = function (date) {
    const now = nowParts(date);
    const today = rangesOf(now.day), prev = rangesOf(now.day - 1);
    for (let i = 0; i < today.length; i++) {
      const r = today[i];
      if (r.c > r.o) { if (now.min >= r.o && now.min < r.c) return { open: true, text: 'Abierto ahora · cierra a las ' + fmt12(r.cS) }; }
      else if (now.min >= r.o) return { open: true, text: 'Abierto ahora · cierra a las ' + fmt12(r.cS) };
    }
    for (let i = 0; i < prev.length; i++) {
      const r = prev[i];
      if (r.c <= r.o && now.min < r.c) return { open: true, text: 'Abierto ahora · cierra a las ' + fmt12(r.cS) };
    }
    // Próxima apertura
    for (let d = 0; d < 8; d++) {
      const rs = rangesOf(now.day + d).slice().sort(function (a, b) { return a.o - b.o; });
      for (let i = 0; i < rs.length; i++) {
        if (d === 0 && rs[i].o <= now.min) continue;
        const when = d === 0 ? 'hoy' : d === 1 ? 'mañana' : 'el ' + DAY_NAMES[DAY_KEYS[(now.day + d) % 7]].toLowerCase();
        return { open: false, text: 'Cerrado ahora · abre ' + when + ' a las ' + fmt12(rs[i].oS) };
      }
    }
    return { open: false, text: 'Cerrado por el momento' };
  };

  S.scheduleRows = function () {
    return DAY_ORDER.map(function (k) {
      const r = S.cfg.horarios[k];
      const txt = Array.isArray(r) && r.length ? r.map(function (x) { return fmt12(x[0]) + ' – ' + fmt12(x[1]); }).join(' y ') : 'Cerrado';
      return { key: k, name: DAY_NAMES[k], text: txt, today: DAY_KEYS[nowParts().day] === k };
    });
  };

  /* ------------------------------------------------------------------ */
  /* Carrito                                                             */
  /* ------------------------------------------------------------------ */
  S.cart = [];       // [{key, id, qty, sel, notes}]
  const cartListeners = [];
  S.onCart = function (fn) { cartListeners.push(fn); return function () { const i = cartListeners.indexOf(fn); if (i >= 0) cartListeners.splice(i, 1); }; };
  function emitCart() { U.storage.set('cart', S.cart); cartListeners.slice().forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } }); }

  function cartKey(id, sel, notes) {
    const keys = Object.keys(sel || {}).sort();
    return id + '|' + keys.map(function (k) { return k + '=' + (sel[k] || []).slice().sort().join('+'); }).join(';') + '|' + (notes || '');
  }

  function cleanSel(prod, sel) {
    const out = {};
    prod.opciones.forEach(function (g) {
      const chosen = ((sel && sel[g.id]) || []).filter(function (n) { return g.items.some(function (it) { return it.nombre === n; }); });
      if (chosen.length) out[g.id] = chosen;
    });
    return out;
  }

  S.loadCart = function () {
    const raw = U.storage.get('cart', []);
    S.cart = [];
    (Array.isArray(raw) ? raw : []).slice(0, 80).forEach(function (it) {
      if (!it || typeof it !== 'object') return;
      const prod = S.getProduct(it.id);
      if (!prod) return;
      const sel = cleanSel(prod, it.sel);
      const notes = str(it.notes, 200);
      const qty = Math.max(1, Math.min(99, Math.floor(U.num(it.qty, 1))));
      S.cart.push({ key: cartKey(prod.id, sel, notes), id: prod.id, qty: qty, sel: sel, notes: notes });
    });
  };

  function revalidateCart() {
    const before = S.cart.length;
    S.cart = S.cart.filter(function (it) { return !!S.getProduct(it.id); }).map(function (it) {
      const prod = S.getProduct(it.id);
      const sel = cleanSel(prod, it.sel);
      return { key: cartKey(prod.id, sel, it.notes), id: prod.id, qty: it.qty, sel: sel, notes: it.notes };
    });
    if (before !== S.cart.length || before) emitCart();
  }

  /** Agrega o fusiona una línea. Devuelve false si el producto no se puede pedir. */
  S.addToCart = function (prodId, sel, notes, qty) {
    const prod = S.getProduct(prodId);
    if (!prod || prod.agotado) return false;
    sel = cleanSel(prod, sel);
    if (S.validateSelection(prod, sel)) return false;
    notes = str(notes, 200);
    qty = Math.max(1, Math.min(99, Math.floor(qty || 1)));
    const key = cartKey(prodId, sel, notes);
    const found = S.cart.filter(function (it) { return it.key === key; })[0];
    if (found) found.qty = Math.min(99, found.qty + qty);
    else S.cart.push({ key: key, id: prodId, qty: qty, sel: sel, notes: notes });
    emitCart();
    return true;
  };

  S.replaceCartLine = function (oldKey, prodId, sel, notes, qty) {
    const idx = S.cart.map(function (i) { return i.key; }).indexOf(oldKey);
    const prod = S.getProduct(prodId);
    if (!prod || prod.agotado) return false;
    sel = cleanSel(prod, sel);
    if (S.validateSelection(prod, sel)) return false;
    notes = str(notes, 200);
    const key = cartKey(prodId, sel, notes);
    const line = { key: key, id: prodId, qty: Math.max(1, Math.min(99, Math.floor(qty || 1))), sel: sel, notes: notes };
    if (idx >= 0) S.cart.splice(idx, 1);
    const dup = S.cart.filter(function (it) { return it.key === key; })[0];
    if (dup) dup.qty = Math.min(99, dup.qty + line.qty);
    else if (idx >= 0) S.cart.splice(idx, 0, line);
    else S.cart.push(line);
    emitCart();
    return true;
  };

  S.setQty = function (key, qty) {
    const it = S.cart.filter(function (x) { return x.key === key; })[0];
    if (!it) return;
    if (qty <= 0) S.cart = S.cart.filter(function (x) { return x.key !== key; });
    else it.qty = Math.min(99, qty);
    emitCart();
  };
  S.removeLine = function (key) { S.cart = S.cart.filter(function (x) { return x.key !== key; }); emitCart(); };
  S.clearCart = function () { S.cart = []; emitCart(); };

  S.lineInfo = function (it) {
    const prod = S.getProduct(it.id);
    if (!prod) return null;
    const unit = S.unitPrice(prod, it.sel);
    const groups = [];
    let variant = '';
    prod.opciones.forEach(function (g) {
      const chosen = it.sel[g.id];
      if (!chosen || !chosen.length) return;
      if (g.tipo === 'variante') { variant = chosen[0]; return; }
      groups.push({
        titulo: g.titulo,
        items: chosen.map(function (n) {
          const found = g.items.filter(function (x) { return x.nombre === n; })[0];
          return { nombre: n, precio: found ? found.precio : 0 };
        })
      });
    });
    return { prod: prod, unit: unit, total: Math.round(unit * it.qty * 100) / 100, groups: groups, variant: variant,
      title: prod.nombre + (variant ? ' (' + variant + ')' : '') };
  };

  S.cartCount = function () { return S.cart.reduce(function (a, i) { return a + i.qty; }, 0); };
  S.subtotal = function () {
    let t = 0;
    S.cart.forEach(function (it) { const li = S.lineInfo(it); if (li) t += li.total; });
    return Math.round(t * 100) / 100;
  };

  /* ------------------------------------------------------------------ */
  /* Datos del pedido (cliente, modalidad, pago)                          */
  /* ------------------------------------------------------------------ */
  S.checkout = { nombre: '', modo: '', mesa: '', zona: '', calle: '', refs: '', pago: '', efectivo: '', comentarios: '' };
  S.loadCheckout = function () {
    const saved = U.storage.get('checkout', {});
    Object.keys(S.checkout).forEach(function (k) { if (typeof saved[k] === 'string') S.checkout[k] = str(saved[k], 300); });
    const ids = S.cfg.modalidades.map(function (m) { return m.id; });
    if (ids.indexOf(S.checkout.modo) < 0) S.checkout.modo = ids[0];
    if (S.checkout.zona && !zoneById(S.checkout.zona)) S.checkout.zona = '';
  };
  S.saveCheckout = function () { U.storage.set('checkout', S.checkout); };

  function zoneById(id) { return S.cfg.zonasEnvio.filter(function (z) { return z.id === id; })[0] || null; }
  S.zoneById = zoneById;

  S.totals = function () {
    const sub = S.subtotal();
    const co = S.checkout;
    let envio = 0, zone = null, minimo = 0, gratis = false, porConfirmar = false;
    if (co.modo === 'domicilio' && !S.cfg.zonasEnvio.length) porConfirmar = true;
    if (co.modo === 'domicilio') {
      zone = zoneById(co.zona);
      if (zone) {
        minimo = U.num(zone.minimo, 0);
        const g = U.num(zone.gratisDesde, 0);
        if (g > 0 && sub >= g) gratis = true;
        envio = gratis ? 0 : U.num(zone.costo, 0);
      }
    }
    return { subtotal: sub, envio: envio, total: Math.round((sub + envio) * 100) / 100, zone: zone, minimo: minimo, gratis: gratis, porConfirmar: porConfirmar };
  };

  /** Devuelve lista de errores [{field, msg}] */
  S.validateCheckout = function () {
    const co = S.checkout, t = S.totals(), errs = [];
    if (!S.cart.length) errs.push({ field: 'items', msg: 'Tu pedido está vacío.' });
    if (!S.cfg.whatsapp) errs.push({ field: 'wa', msg: 'Este menú no tiene número de WhatsApp configurado.' });
    if (!co.nombre.trim()) errs.push({ field: 'nombre', msg: 'Escribe tu nombre.' });
    if (co.modo === 'domicilio') {
      if (S.cfg.zonasEnvio.length && !co.zona) errs.push({ field: 'zona', msg: 'Elige tu zona de entrega.' });
      if (!co.calle.trim()) errs.push({ field: 'calle', msg: 'Escribe tu dirección de entrega.' });
      if (t.zone && t.minimo > 0 && t.subtotal < t.minimo) errs.push({ field: 'items', msg: 'El pedido mínimo para esta zona es ' + U.money(t.minimo) + '.' });
    }
    const pays = S.enabledPayments(co.modo).map(function (p) { return p.id; });
    if (pays.indexOf(co.pago) < 0) errs.push({ field: 'pago', msg: 'Elige cómo vas a pagar.' });
    if (co.pago === 'efectivo' && co.efectivo !== '' && !t.porConfirmar) {
      const paid = U.num(co.efectivo, NaN);
      if (!isFinite(paid) || paid < t.total) errs.push({ field: 'efectivo', msg: 'El monto con el que pagas debe cubrir el total (' + U.money(t.total) + ').' });
    }
    return errs;
  };

  function two(n) { return String(n).padStart(2, '0'); }

  S.buildMessage = function () {
    const cfg = S.cfg, co = S.checkout, t = S.totals();
    const mode = cfg.modalidades.filter(function (m) { return m.id === co.modo; })[0];
    const d = new Date();
    const folio = (d.getFullYear() % 100) + two(d.getMonth() + 1) + two(d.getDate()) + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const L = [];
    L.push('*NUEVO PEDIDO* · ' + (cfg.negocio.nombreCorto || cfg.negocio.nombre || ''));
    L.push('Folio: ' + folio + ' · ' + two(d.getDate()) + '/' + two(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + two(d.getHours()) + ':' + two(d.getMinutes()));
    L.push('');
    L.push('*Cliente:* ' + co.nombre.trim());
    L.push('*Entrega:* ' + (mode ? mode.nombre : co.modo));
    if (co.modo === 'mesa' && co.mesa.trim()) L.push('*Mesa / lugar:* ' + co.mesa.trim());
    if (co.modo === 'domicilio') {
      if (t.zone) L.push('*Zona:* ' + t.zone.nombre);
      L.push('*Dirección:* ' + co.calle.trim());
      if (co.refs.trim()) L.push('*Referencias:* ' + co.refs.trim());
    }
    L.push('');
    L.push('*— PEDIDO —*');
    let n = 0;
    S.cart.forEach(function (it) {
      const li = S.lineInfo(it);
      if (!li) return;
      n++;
      L.push(n + ') ' + it.qty + ' × ' + li.title + ' — ' + U.money(li.total));
      li.groups.forEach(function (g) {
        L.push('     • ' + g.titulo + ': ' + g.items.map(function (x) { return x.nombre + (x.precio ? ' (+' + U.money(x.precio) + ')' : ''); }).join(', '));
      });
      if (it.notes) L.push('     Nota: ' + it.notes);
    });
    L.push('');
    L.push('Subtotal: ' + U.money(t.subtotal));
    if (co.modo === 'domicilio') L.push('Envío: ' + (t.porConfirmar ? 'por confirmar' : t.gratis ? 'GRATIS' : U.money(t.envio)));
    L.push('*TOTAL: ' + U.money(t.total) + (t.porConfirmar ? ' + envío*' : '*'));
    L.push('');
    const payName = (S.enabledPayments(co.modo).filter(function (p) { return p.id === co.pago; })[0] || {}).nombre || co.pago;
    let pay = '*Pago:* ' + payName;
    if (co.pago === 'efectivo') {
      if (co.efectivo !== '' && isFinite(U.num(co.efectivo, NaN))) {
        const paid = U.num(co.efectivo);
        pay += ' — paga con ' + U.money(paid) + (t.porConfirmar ? '' : ' (cambio: ' + U.money(Math.max(0, paid - t.total)) + ')');
      } else pay += ' — pago exacto';
    }
    if (co.pago === 'transferencia') pay += ' — enviaré mi comprobante por este chat';
    L.push(pay);
    if (co.comentarios.trim()) L.push('*Comentarios:* ' + co.comentarios.trim());
    return L.join('\n');
  };

  S.whatsappUrl = function (text) {
    return 'https://wa.me/' + S.cfg.whatsapp + '?text=' + encodeURIComponent(text);
  };
})();
