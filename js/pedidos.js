/* El Garage · pedidos.js — pedidos en vivo con Firebase Realtime Database (API REST).
   - Cada pedido se guarda en  ${PEDIDOS_CLOUD_URL}/${PEDIDOS_NODO}/<id>.json  con folio consecutivo (#001, #002…).
   - El folio sale de un contador atómico en el servidor (${PEDIDOS_NODO}/_folio, incremento del lado de Firebase).
   - Si falla la red, el pedido se guarda en este teléfono (localStorage) y se reintenta al volver la conexión. */
(function () {
  'use strict';
  const MD = (window.MD = window.MD || {});
  const U = MD.util;
  const P = (MD.pedidos = {});

  const sv = window.CONFIG_SERVICIO || {};
  const BASE = String((typeof PEDIDOS_CLOUD_URL !== 'undefined' ? PEDIDOS_CLOUD_URL : sv.pedidosCloudUrl) || '').replace(/\/+$/, '');
  const NODO = String((typeof PEDIDOS_NODO !== 'undefined' ? PEDIDOS_NODO : sv.pedidosNodo) || 'pedidos');
  const TIMEOUT = 9000;

  P.ESTADOS = ['Pendiente', 'En preparación', 'Entregado'];
  P.enabled = !!BASE;
  P.url = function (path) { return BASE + '/' + NODO + (path ? '/' + path : '') + '.json'; };

  function request(method, path, body, query) {
    if (!BASE) return Promise.reject(new Error('Sin base de datos configurada'));
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(function () { ctrl.abort(); }, TIMEOUT) : null;
    const opts = { method: method, cache: 'no-store', signal: ctrl ? ctrl.signal : undefined };
    if (body !== undefined) opts.body = JSON.stringify(body); // sin Content-Type: petición simple, sin preflight
    return fetch(P.url(path) + (query ? '?' + query : ''), opts).then(function (res) {
      if (timer) clearTimeout(timer);
      if (!res.ok) { const e = new Error('Firebase respondió ' + res.status); e.status = res.status; throw e; }
      return res.json();
    }, function (err) { if (timer) clearTimeout(timer); throw err; });
  }

  function pad(n) { return '#' + String(n).padStart(3, '0'); }
  P.folio = pad;

  function newId(ts) { return 'p' + ts.toString(36) + Math.random().toString(36).slice(2, 6); }

  /** Siguiente número de folio (contador atómico en Firebase). */
  function nextNumber() {
    return request('PUT', '_folio', { '.sv': { increment: 1 } }).then(function (n) {
      if (typeof n === 'number') return n;
      return request('GET', '_folio').then(function (v) { if (typeof v !== 'number') throw new Error('Folio inválido'); return v; });
    }, function (err) {
      if (!err.status || err.status === 401 || err.status === 403) throw err; // sin red o sin permiso
      // Si el servidor no acepta el incremento, se lee y se escribe el contador.
      return request('GET', '_folio').then(function (v) {
        const n = (typeof v === 'number' ? v : 0) + 1;
        return request('PUT', '_folio', n).then(function () { return n; });
      });
    });
  }

  function saveRemote(order) {
    return nextNumber().then(function (n) {
      order.num = n;
      order.folio = pad(n);
      order.id = order.id || newId(order.ts);
      return request('PUT', encodeURIComponent(order.id), order).then(function () { return order; });
    });
  }

  /* ---------------- respaldo local ---------------- */
  function queue() { const q = U.storage.get('pedidosPorSubir', []); return Array.isArray(q) ? q : []; }
  function setQueue(q) { if (q.length) U.storage.set('pedidosPorSubir', q); else U.storage.remove('pedidosPorSubir'); }
  P.pendingUploads = function () { return queue().length; };

  /** Guarda el pedido. Resuelve {order, offline:boolean}. */
  P.create = function (order) {
    order.id = newId(order.ts);
    return saveRemote(order).then(function (o) {
      U.storage.set('ultimoPedido', { id: o.id, folio: o.folio, ts: o.ts });
      return { order: o, offline: false };
    }, function (err) {
      // Rechazado por las reglas (pedidos pausados o palabra clave incorrecta): no se guarda.
      if (err && (err.status === 401 || err.status === 403)) return { order: order, rejected: true };
      console.info('Pedido guardado en el teléfono (sin conexión con la nube):', err && err.message);
      order.folio = 'L-' + String(order.ts).slice(-4);
      order.provisional = true;
      const q = queue(); q.push(order); setQueue(q.slice(-20));
      return { order: order, offline: true };
    });
  };

  /** Reintenta subir los pedidos que quedaron guardados sin conexión. */
  let flushing = false;
  P.flush = function () {
    const q = queue();
    if (flushing || !q.length || !BASE) return Promise.resolve(0);
    flushing = true;
    let sent = 0;
    return q.reduce(function (chain, o) {
      return chain.then(function () {
        const copy = JSON.parse(JSON.stringify(o));
        copy.folioProvisional = o.folio;
        delete copy.provisional;
        copy.comentarios = (copy.comentarios ? copy.comentarios + ' · ' : '') + 'Subido después (sin internet al pedir, folio provisional ' + o.folio + ')';
        return saveRemote(copy).then(function () {
          sent++;
          setQueue(queue().filter(function (x) { return x.id !== o.id; }));
        });
      });
    }, Promise.resolve()).catch(function () { /* se reintenta después */ }).then(function () { flushing = false; return sent; });
  };

  /* ---------------- panel del dueño ---------------- */
  /** Lista de pedidos (más recientes primero). Usa la última copia si no hay red.
      Solo descarga el rango pedido (por la hora del pedido, «ts») para no gastar la cuota de Firebase:
      opts.desde / opts.hasta en milisegundos; opts.guardar = guardar copia para usar sin red. */
  P.sortList = function (list) {
    return list.sort(function (a, b) { return (b.num || 0) - (a.num || 0) || (b.ts || 0) - (a.ts || 0); });
  };
  P.list = function (opts) {
    opts = opts || {};
    const q = ['orderBy=' + encodeURIComponent('"ts"'), 'startAt=' + Math.floor(Number(opts.desde) || 0)];
    if (opts.hasta) q.push('endAt=' + Math.ceil(Number(opts.hasta)));
    return request('GET', '', undefined, q.join('&')).then(function (data) {
      const list = [];
      Object.keys(data || {}).forEach(function (k) {
        const o = data[k];
        if (!o || typeof o !== 'object' || !o.folio) return;
        o.id = k;
        list.push(o);
      });
      P.sortList(list);
      if (opts.guardar) U.storage.set('pedidosCache', { at: Date.now(), list: list.slice(0, 200) });
      return { list: list, offline: false, at: Date.now() };
    }, function () {
      const c = U.storage.get('pedidosCache', null);
      return { list: c && Array.isArray(c.list) ? c.list : [], offline: true, at: c ? c.at : 0 };
    });
  };

  P.setEstado = function (id, estado) {
    if (P.ESTADOS.indexOf(estado) < 0) return Promise.reject(new Error('Estado inválido'));
    return request('PATCH', encodeURIComponent(id), { estado: estado, actualizado: Date.now() });
  };

  /** Cancela (o reactiva) un pedido: queda guardado y marcado, y no cuenta en el corte. */
  P.setCancelado = function (id, cancelado, motivo) {
    return request('PATCH', encodeURIComponent(id), cancelado
      ? { cancelado: true, canceladoTs: Date.now(), motivoCancelacion: String(motivo || '').slice(0, 120) }
      : { cancelado: false, canceladoTs: null, motivoCancelacion: null });
  };

  /** Borra un pedido de la base de datos (solo para pedidos falsos ya cancelados). */
  P.remove = function (id) { return request('DELETE', encodeURIComponent(id)); };

  /** Archiva (oculta del panel) los pedidos entregados y los cancelados. */
  P.archiveDelivered = function (orders) {
    const patch = {};
    orders.forEach(function (o) { if ((o.estado === 'Entregado' || o.cancelado) && !o.archivado) patch[o.id + '/archivado'] = true; });
    const n = Object.keys(patch).length;
    if (!n) return Promise.resolve(0);
    return request('PATCH', '', patch).then(function () { return n; });
  };

  /* ---------------- seguridad (palabra clave y pausa) ---------------- */
  P.SEGURIDAD_DEF = { pedidosActivos: true, claveActiva: false, claveHash: '', alcance: 'todos', mensaje: 'Pídela en el local o por WhatsApp.' };
  let segCache = null, segAt = 0;
  /** Configuración de seguridad vigente (se consulta a Firebase; 20 s de caché). */
  P.seguridad = function (fresh) {
    if (!fresh && segCache && Date.now() - segAt < 20000) return Promise.resolve(segCache);
    return request('GET', '_seguridad').then(function (v) {
      segCache = Object.assign({}, P.SEGURIDAD_DEF, v && typeof v === 'object' ? v : {});
      segAt = Date.now();
      return segCache;
    }, function () { return segCache || Object.assign({}, P.SEGURIDAD_DEF); });
  };
  P.saveSeguridad = function (cfg) {
    const v = {
      pedidosActivos: cfg.pedidosActivos !== false, claveActiva: !!cfg.claveActiva, claveHash: String(cfg.claveHash || ''),
      alcance: cfg.alcance === 'recoger_efectivo' ? 'recoger_efectivo' : 'todos',
      mensaje: String(cfg.mensaje || '').slice(0, 120), actualizado: Date.now()
    };
    return request('PUT', '_seguridad', v).then(function () { segCache = v; segAt = Date.now(); return v; });
  };
  /** ¿Este pedido necesita palabra clave? */
  P.needsKey = function (seg, entrega, pago) {
    if (!seg || !seg.claveActiva || !seg.claveHash) return false;
    return seg.alcance === 'recoger_efectivo' ? (entrega === 'recoger' && pago === 'efectivo') : true;
  };
  /** Huella SHA-256 de la palabra clave (sin acentos, mayúsculas ni espacios). */
  P.hashKey = function (key) {
    const norm = String(key || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '');
    const data = new TextEncoder().encode('el-garage|' + norm);
    return crypto.subtle.digest('SHA-256', data).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    });
  };

  window.addEventListener('online', function () { P.flush(); });
})();
