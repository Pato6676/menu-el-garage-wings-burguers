/* El Garage · ui-owner.js — Modo Dueño: PIN, pedidos en vivo, editor de menú, generador de QR y envío de cambios */
(function () {
  'use strict';
  const MD = (window.MD = window.MD || {});
  const U = MD.util, S = MD.store, Q = MD.qr, h = U.h;
  const O = (MD.ownerUI = {});

  let panel = null;
  let fails = 0, lockedUntil = 0;

  function unlocked() { return U.session.get('owner', false) === true; }

  O.open = function () {
    if (panel) return;
    if (unlocked()) openPanel(); else openPin();
  };

  /* ------------------------------------------------------------------ */
  /* PIN                                                                 */
  /* ------------------------------------------------------------------ */
  function openPin() {
    const pin = h('input', { class: 'input input--pin', type: 'password', inputmode: 'numeric', pattern: '[0-9]*', autocomplete: 'off', maxlength: 4, 'aria-label': 'PIN de 4 dígitos del dueño', placeholder: '••••' });
    const err = h('p', { class: 'form-error', role: 'alert', hidden: true });
    let sheet;
    function submit() {
      if (Date.now() < lockedUntil) {
        err.textContent = 'Demasiados intentos. Espera ' + Math.ceil((lockedUntil - Date.now()) / 1000) + ' s.'; err.hidden = false; return;
      }
      if (String(S.cfg.pinDueno || '') && pin.value === String(S.cfg.pinDueno)) {
        U.session.set('owner', true);
        sheet.close();
        openPanel();
      } else {
        fails++;
        pin.value = '';
        if (fails >= 3) { fails = 0; lockedUntil = Date.now() + 30000; err.textContent = 'PIN incorrecto. Bloqueado 30 s.'; }
        else err.textContent = 'PIN incorrecto.';
        err.hidden = false;
      }
    }
    pin.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
    pin.addEventListener('input', function () {
      pin.value = pin.value.replace(/\D/g, '').slice(0, 4);
      if (pin.value.length === 4) submit();
    });
    sheet = U.openSheet({
      title: 'Acceso dueño', className: 'sheet--small',
      content: h('div', { class: 'confirm' },
        h('p', { text: 'Escribe tu PIN de 4 dígitos para administrar tu menú.' }),
        pin, err,
        h('div', { class: 'row-actions' },
          h('button', { class: 'btn btn--ghost', type: 'button', text: 'Cancelar', onClick: function () { sheet.close(); } }),
          h('button', { class: 'btn btn--primary', type: 'button', text: 'Entrar', onClick: submit })
        )
      )
    });
    setTimeout(function () { pin.focus(); }, 60);
  }

  /* ------------------------------------------------------------------ */
  /* Panel con pestañas                                                  */
  /* ------------------------------------------------------------------ */
  function openPanel() {
    const tabs = [
      { id: 'pedidos', label: 'Pedidos', render: renderOrdersTab },
      { id: 'corte', label: 'Corte', render: renderCorteTab },
      { id: 'menu', label: 'Menú', render: renderMenuTab },
      { id: 'qr', label: 'Código QR', render: renderQrTab },
      { id: 'datos', label: 'Enviar cambios', render: renderDataTab },
      { id: 'seguridad', label: 'Seguridad', render: renderSeguridadTab }
    ];
    const tabBar = h('div', { class: 'tabs', role: 'tablist' });
    const view = h('div', { class: 'owner__view', role: 'tabpanel' });
    let current = 'pedidos'; // la pestaña principal siempre es Pedidos

    function show(id) {
      current = id;
      tabBar.querySelectorAll('button').forEach(function (b) {
        const on = b.dataset.tab === id;
        b.classList.toggle('tab--on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      live.view = null;
      U.clear(view);
      tabs.filter(function (t) { return t.id === id; })[0].render(view);
    }
    tabs.forEach(function (t) {
      const btn = h('button', { class: 'tab', type: 'button', role: 'tab', dataset: { tab: t.id }, onClick: function () { show(t.id); } }, h('span', { text: t.label }));
      if (t.id === 'pedidos') { live.badge = h('span', { class: 'tab__badge num', hidden: true }); btn.appendChild(live.badge); }
      tabBar.appendChild(btn);
    });

    const content = h('div', { class: 'owner' }, tabBar, view);
    panel = U.openSheet({
      title: 'Panel del dueño · ' + (S.cfg.negocio.nombreCorto || S.cfg.negocio.nombre || ''), content: content, className: 'sheet--owner',
      onClose: function () { panel = null; stopLive(); }
    });
    panel.refresh = function () { show(current); };
    unlockAudio();
    show(current);
    startLive();
  }

  /* ------------------------------------------------------------------ */
  /* Pestaña Pedidos (en vivo)                                           */
  /* ------------------------------------------------------------------ */
  const POLL_MS = 5000;
  /* Para cuidar la cuota gratuita de Firebase: cada 5 s solo se piden los pedidos recientes (últimos 10 min);
     cada minuto se recarga la lista completa de las últimas 20 horas (cambios hechos desde otro celular). */
  const VENTANA_MS = 20 * 3600 * 1000, RECIENTES_MS = 10 * 60 * 1000, COMPLETA_CADA = 12;
  const live = { list: [], filter: 'pendientes', timer: null, tick: null, seen: null, offline: false, at: 0, loaded: false, loading: false, n: 0, maxTs: 0, view: null, badge: null, sig: '', fresh: {}, audio: null };
  const P = MD.pedidos;

  function startLive() {
    if (live.timer) clearInterval(live.timer);
    if (live.tick) clearInterval(live.tick);
    pollOrders();
    live.timer = setInterval(pollOrders, POLL_MS);
    live.tick = setInterval(paintLiveHead, 1000);
  }
  function stopLive() {
    if (live.timer) clearInterval(live.timer);
    if (live.tick) clearInterval(live.tick);
    live.timer = live.tick = null;
    live.view = null; live.seen = null; live.loaded = false; live.sig = ''; live.n = 0; live.maxTs = 0;
  }

  function pollOrders() {
    if (live.loading) return;
    live.loading = true;
    P.flush();
    const full = !live.loaded || live.offline || live.n % COMPLETA_CADA === 0;
    live.n++;
    const desde = full ? Date.now() - VENTANA_MS : (live.maxTs || Date.now()) - RECIENTES_MS;
    P.list({ desde: desde, guardar: full }).then(function (res) {
      live.loading = false;
      if (!panel) return;
      live.offline = res.offline;
      if (!res.offline) live.at = res.at; else if (!live.at) live.at = res.at;
      let list = res.list;
      if (!full && !res.offline) {
        const byId = {};
        live.list.forEach(function (o) { byId[o.id] = o; });
        list.forEach(function (o) { byId[o.id] = o; });
        list = P.sortList(Object.keys(byId).map(function (k) { return byId[k]; }));
      }
      list.forEach(function (o) { if ((o.ts || 0) > live.maxTs) live.maxTs = o.ts; });
      if (live.seen === null) {
        live.seen = {};
        list.forEach(function (o) { live.seen[o.id] = true; });
      } else {
        const fresh = list.filter(function (o) { return !live.seen[o.id] && o.estado === 'Pendiente' && !o.archivado && !o.cancelado; });
        list.forEach(function (o) { live.seen[o.id] = true; });
        if (fresh.length) {
          fresh.forEach(function (o) { live.fresh[o.id] = true; });
          chime();
          U.toast(fresh.length === 1 ? 'Nuevo pedido ' + fresh[0].folio + ' · ' + fresh[0].cliente.nombre : fresh.length + ' pedidos nuevos');
        }
      }
      live.list = list;
      live.loaded = true;
      paintBadge();
      paintLiveHead();
      if (live.view) renderOrderList();
    }, function () { live.loading = false; });
  }

  function pendingCount() { return live.list.filter(function (o) { return o.estado === 'Pendiente' && !o.archivado && !o.cancelado; }).length; }
  function paintBadge() {
    if (!live.badge) return;
    const n = pendingCount();
    live.badge.hidden = n === 0;
    live.badge.textContent = String(n);
    live.badge.setAttribute('aria-label', n + ' pedidos pendientes');
  }

  function ago(ms) {
    const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
    if (s < 60) return 'hace ' + s + ' s';
    const m = Math.round(s / 60);
    return m < 60 ? 'hace ' + m + ' min' : 'hace ' + Math.round(m / 60) + ' h';
  }

  function paintLiveHead() {
    const v = live.view;
    if (!v || !v.liveEl) return;
    v.liveEl.className = 'live' + (live.offline ? ' live--off' : live.loaded ? ' live--on' : '');
    v.liveText.textContent = !live.loaded ? 'Conectando…' : live.offline
      ? 'Sin conexión · ' + (live.at ? 'última copia ' + ago(live.at) : 'reintentando')
      : 'En vivo · actualizado ' + ago(live.at);
    v.pendNum.textContent = String(pendingCount());
  }

  function renderOrdersTab(view) {
    live.view = view;
    live.sig = '';
    view.liveText = h('span', { class: 'live__text' });
    view.liveEl = h('div', { class: 'live', role: 'status', 'aria-live': 'polite' }, h('span', { class: 'live__dot' }), view.liveText);
    view.pendNum = h('strong', { class: 'orders__count num' });
    view.filters = h('div', { class: 'chips chips--wrap orders__filters', role: 'group', 'aria-label': 'Filtrar pedidos' });
    view.list = h('div', { class: 'orders__list' });
    view.archiveBtn = h('button', { class: 'btn btn--ghost btn--sm orders__archive', type: 'button', onClick: archiveDelivered }, U.icon('archive'), h('span', { text: 'Archivar entregados y cancelados' }));
    view.appendChild(h('div', { class: 'orders__head' },
      h('div', { class: 'orders__kpi' }, view.pendNum, h('span', { text: 'pendientes' })),
      h('div', { class: 'orders__side' }, view.liveEl,
        h('button', { class: 'link-btn', type: 'button', text: 'Probar sonido', onClick: function () { unlockAudio(); chime(); } }))
    ));
    view.appendChild(view.filters);
    view.appendChild(view.list);
    view.appendChild(h('div', { class: 'orders__tools' }, view.archiveBtn));
    paintLiveHead();
    renderOrderList();
  }

  function visible() {
    return live.list.filter(function (o) {
      if (o.archivado) return false;
      if (live.filter === 'pendientes') return !o.cancelado && o.estado !== 'Entregado';
      if (live.filter === 'entregados') return !o.cancelado && o.estado === 'Entregado';
      if (live.filter === 'cancelados') return !!o.cancelado;
      return true;
    });
  }

  function renderOrderList(force) {
    const v = live.view;
    if (!v) return;
    const items = visible();
    const sig = live.filter + '|' + live.loaded + '|' + live.list.map(function (o) { return o.id + ':' + o.estado + ':' + (o.archivado ? 1 : 0) + ':' + (o.cancelado ? 1 : 0) + ':' + (live.fresh[o.id] ? 1 : 0); }).join(',');
    if (!force && sig === live.sig) return;
    live.sig = sig;

    const active = live.list.filter(function (o) { return !o.archivado && !o.cancelado && o.estado !== 'Entregado'; }).length;
    const done = live.list.filter(function (o) { return !o.archivado && !o.cancelado && o.estado === 'Entregado'; }).length;
    const canc = live.list.filter(function (o) { return !o.archivado && o.cancelado; }).length;
    const all = live.list.filter(function (o) { return !o.archivado; }).length;
    U.clear(v.filters);
    [['pendientes', 'Pendientes', active], ['entregados', 'Entregados', done], ['cancelados', 'Cancelados', canc], ['todos', 'Todos', all]].forEach(function (f) {
      v.filters.appendChild(h('button', { class: 'chip' + (live.filter === f[0] ? ' chip--on' : ''), type: 'button', 'aria-pressed': live.filter === f[0] ? 'true' : 'false', dataset: { filter: f[0] },
        onClick: function () { live.filter = f[0]; renderOrderList(true); } }, f[1] + ' ', h('span', { class: 'num', text: '(' + f[2] + ')' })));
    });
    v.archiveBtn.hidden = done + canc === 0;

    const sc = panel ? panel.body.scrollTop : 0;
    U.clear(v.list);
    if (!live.loaded) v.list.appendChild(h('p', { class: 'orders__empty muted', text: 'Cargando pedidos…' }));
    else if (!items.length) v.list.appendChild(h('div', { class: 'orders__empty' },
      U.icon('bag'),
      h('p', { text: live.filter === 'pendientes' ? 'Sin pedidos pendientes. Los nuevos aparecerán aquí solos y sonará un aviso.' : live.filter === 'entregados' ? 'Aún no hay pedidos entregados.' : live.filter === 'cancelados' ? 'No hay pedidos cancelados.' : 'Todavía no hay pedidos.' })
    ));
    else items.forEach(function (o) { v.list.appendChild(orderCard(o)); });
    if (panel) panel.body.scrollTop = sc;
  }

  function fmtPhone(t) { t = String(t || ''); return t.length === 10 ? t.slice(0, 2) + ' ' + t.slice(2, 6) + ' ' + t.slice(6) : t; }
  function stateClass(e) { return e === 'Entregado' ? 'entregado' : e === 'En preparación' ? 'preparacion' : 'pendiente'; }

  function orderCard(o) {
    const isNew = !!live.fresh[o.id];
    let tel = String((o.cliente && o.cliente.telefono) || '').replace(/\D/g, '');
    if (tel.length !== 10) tel = ''; // solo teléfonos válidos de 10 dígitos
    const needsWa = o.entrega === 'domicilio' || o.pago === 'transferencia';
    const what = [];
    if (o.entrega === 'domicilio') what.push('la entrega');
    if (o.pago === 'transferencia') what.push('la transferencia');
    const items = Array.isArray(o.items) ? o.items : [];
    const canc = !!o.cancelado;
    const card = h('article', { class: 'order order--' + (canc ? 'cancelado' : stateClass(o.estado)) + (isNew && !canc ? ' order--new' : ''), dataset: { id: o.id }, 'aria-label': 'Pedido ' + o.folio },
      h('header', { class: 'order__head' },
        h('span', { class: 'order__folio num', text: o.folio }),
        h('span', { class: 'order__time' }, U.icon('clock'), h('span', { class: 'num', text: String(o.hora || '').slice(0, 5) + (o.fecha ? ' · ' + String(o.fecha).slice(0, 5) : '') })),
        h('span', { class: 'order__state', text: canc ? 'Cancelado' : o.estado })
      ),
      canc ? h('p', { class: 'order__cancel-note', text: 'Pedido cancelado' + (o.motivoCancelacion ? ': ' + o.motivoCancelacion : '') + '. No cuenta en el corte.' }) : null,
      h('div', { class: 'order__client' },
        h('strong', { text: (o.cliente && o.cliente.nombre) || 'Cliente' }),
        tel ? h('a', { class: 'order__tel', href: 'tel:+52' + tel }, U.icon('phone'), h('span', { class: 'num', text: fmtPhone(tel) }))
          : h('span', { class: 'order__notel' }, U.icon('phone'), h('span', { text: 'Sin teléfono registrado' }))
      ),
      h('div', { class: 'order__tags' },
        h('span', { class: 'tag tag--' + (o.entrega === 'domicilio' ? 'hot' : 'plain'), text: o.entregaNombre || o.entrega }),
        h('span', { class: 'tag tag--' + (o.pago === 'transferencia' ? 'hot' : 'plain'), text: (o.pagoNombre || o.pago) + (o.pago === 'efectivo' ? (o.pagaCon ? ' · paga con ' + U.money(o.pagaCon) + (o.cambio ? ' (cambio ' + U.money(o.cambio) + ')' : '') : ' · exacto') : '') })
      ),
      o.entrega === 'domicilio' && o.direccion ? h('p', { class: 'order__addr' }, U.icon('pin'), h('span', { text: o.direccion + (o.referencias ? ' · ' + o.referencias : '') })) : null,
      h('ul', { class: 'order__items' }, items.map(function (it) {
        return h('li', null,
          h('div', { class: 'order__line' }, h('span', { text: it.cantidad + ' × ' + (it.titulo || it.nombre) }), h('span', { class: 'num', text: U.money(it.total) })),
          (Array.isArray(it.opciones) ? it.opciones : []).map(function (g) { return h('div', { class: 'order__opt', text: g.titulo + ': ' + (Array.isArray(g.items) ? g.items.join(', ') : '') }); }),
          it.notas ? h('div', { class: 'order__opt order__opt--note', text: 'Nota: ' + it.notas }) : null
        );
      })),
      o.comentarios ? h('p', { class: 'order__note', text: 'Comentarios: ' + o.comentarios }) : null,
      h('div', { class: 'order__total' }, h('span', { text: 'Total' }), h('strong', { class: 'num', text: U.money(o.total) + (o.envioPorConfirmar ? ' + envío' : '') })),
      needsWa && !canc ? h('div', { class: 'coord' },
        h('p', null, U.icon('chat'), h('span', { text: tel
          ? 'El cliente te contactó por WhatsApp para ponerse de acuerdo con ' + what.join(' y ') + '.'
          : 'El cliente no dejó teléfono: abrirá WhatsApp hacia el negocio para ponerse de acuerdo con ' + what.join(' y ') + '. Respóndele desde ese chat.' })),
        tel ? h('a', { class: 'btn btn--wa btn--sm', href: 'https://wa.me/52' + tel, target: '_blank', rel: 'noopener noreferrer' }, U.icon('chat'), h('span', { text: 'Abrir chat con cliente' })) : null
      ) : null,
      canc ? null : h('div', { class: 'seg', role: 'group', 'aria-label': 'Estado del pedido ' + o.folio },
        P.ESTADOS.map(function (e) {
          return h('button', { class: 'seg__btn seg__btn--' + stateClass(e) + (o.estado === e ? ' seg__btn--on' : ''), type: 'button', 'aria-pressed': o.estado === e ? 'true' : 'false', text: e,
            onClick: function () { changeState(o, e); } });
        })
      ),
      h('div', { class: 'order__actions' }, canc
        ? [h('button', { class: 'link-btn', type: 'button', text: 'Reactivar pedido', onClick: function () { setCancel(o, false); } }),
           h('button', { class: 'link-btn link-btn--danger', type: 'button', text: 'Eliminar definitivamente', onClick: function () { removeOrder(o); } })]
        : h('button', { class: 'link-btn link-btn--danger order__cancel', type: 'button', text: 'Cancelar pedido', onClick: function () { askCancel(o); } }))
    );
    return card;
  }

  function changeState(o, estado) {
    if (o.estado === estado) return;
    const prev = o.estado;
    o.estado = estado;
    delete live.fresh[o.id];
    paintBadge(); paintLiveHead(); renderOrderList(true);
    P.setEstado(o.id, estado).then(function () {
      U.toast(o.folio + ' · ' + estado);
    }, function () {
      o.estado = prev;
      paintBadge(); paintLiveHead(); renderOrderList(true);
      U.toast('No se pudo actualizar ' + o.folio + '. Revisa tu conexión.', 'error');
    });
  }

  function askCancel(o) {
    const motivo = h('input', { class: 'input', type: 'text', maxlength: 120, id: 'f-motivo', placeholder: 'Ej. Pedido falso, el cliente no contestó…' });
    let sheet;
    sheet = U.openSheet({ title: 'Cancelar ' + o.folio, className: 'sheet--small', content: h('div', { class: 'confirm' },
      h('p', { text: 'El pedido de ' + ((o.cliente && o.cliente.nombre) || 'cliente') + ' por ' + U.money(o.total) + ' quedará marcado como cancelado y no contará en el corte.' }),
      h('label', { class: 'field' }, h('span', { class: 'field__label', text: 'Motivo (opcional)' }), motivo),
      h('div', { class: 'row-actions' },
        h('button', { class: 'btn btn--ghost', type: 'button', text: 'Volver', onClick: function () { sheet.close(); } }),
        h('button', { class: 'btn btn--danger', type: 'button', text: 'Cancelar pedido', onClick: function () { sheet.close(); setCancel(o, true, motivo.value.trim()); } })
      )
    ) });
    setTimeout(function () { motivo.focus(); }, 80);
  }

  function setCancel(o, value, motivo) {
    const prev = { cancelado: o.cancelado, motivo: o.motivoCancelacion };
    o.cancelado = value; o.motivoCancelacion = value ? (motivo || '') : '';
    delete live.fresh[o.id];
    paintBadge(); paintLiveHead(); renderOrderList(true);
    P.setCancelado(o.id, value, motivo).then(function () {
      U.toast(o.folio + (value ? ' cancelado' : ' reactivado'));
    }, function () {
      o.cancelado = prev.cancelado; o.motivoCancelacion = prev.motivo;
      paintBadge(); paintLiveHead(); renderOrderList(true);
      U.toast('No se pudo actualizar ' + o.folio + '. Revisa tu conexión.', 'error');
    });
  }

  function removeOrder(o) {
    U.confirmDialog('¿Eliminar definitivamente el pedido ' + o.folio + '? Se borra de la base de datos y no se puede recuperar.', 'Eliminar', function () {
      P.remove(o.id).then(function () {
        live.list = live.list.filter(function (x) { return x.id !== o.id; });
        paintBadge(); renderOrderList(true);
        U.toast(o.folio + ' eliminado');
      }, function () { U.toast('No se pudo eliminar. Revisa tu conexión.', 'error'); });
    });
  }

  function archiveDelivered() {
    const list = live.list.filter(function (o) { return (o.estado === 'Entregado' || o.cancelado) && !o.archivado; });
    if (!list.length) return;
    U.confirmDialog('¿Archivar ' + list.length + (list.length === 1 ? ' pedido entregado o cancelado' : ' pedidos entregados o cancelados') + '? Dejarán de verse en el panel (siguen guardados y cuentan en el corte).', 'Archivar', function () {
      P.archiveDelivered(list).then(function (n) {
        list.forEach(function (o) { o.archivado = true; });
        paintBadge(); renderOrderList(true);
        U.toast(n + (n === 1 ? ' pedido archivado' : ' pedidos archivados'));
      }, function () { U.toast('No se pudo archivar. Revisa tu conexión.', 'error'); });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Pestaña Corte (diario o parcial)                                    */
  /* ------------------------------------------------------------------ */
  function renderCorteTab(view) {
    const today = S.stamp(new Date()).dia;
    const date = h('input', { class: 'input corte__date', type: 'date', id: 'corte-fecha', value: today, max: today, 'aria-label': 'Día del corte' });
    const out = h('div', { class: 'corte__out', 'aria-live': 'polite' });
    const btn = h('button', { class: 'btn btn--primary', type: 'button', id: 'corte-generar', onClick: generar }, U.icon('check'), h('span', { text: 'Generar corte' }));
    view.appendChild(h('div', { class: 'corte__head' },
      h('p', { class: 'muted', text: 'Toca «Generar corte» para ver lo vendido del día. Si el negocio sigue abierto, es un corte parcial hasta este momento.' }),
      h('div', { class: 'corte__controls' }, h('label', { class: 'field corte__field' }, h('span', { class: 'field__label', text: 'Día' }), date), btn)
    ));
    view.appendChild(out);

    function generar() {
      btn.disabled = true;
      U.clear(out);
      out.appendChild(h('p', { class: 'muted', text: 'Calculando…' }));
      const dia = date.value || today;
      const inicio = Date.parse(dia + 'T00:00:00-06:00'); // Monterrey (UTC-6)
      P.list({ desde: inicio - 3600000, hasta: inicio + 25 * 3600000 }).then(function (res) {
        btn.disabled = false;
        U.clear(out);
        const c = calcCorte(res.list, dia);
        if (res.offline) out.appendChild(h('p', { class: 'notice notice--warn', text: 'Sin conexión: el corte usa la última copia guardada en este dispositivo.' }));
        out.appendChild(corteView(c));
      });
    }
    generar();
  }

  function sumTotal(arr) { return Math.round(arr.reduce(function (a, o) { return a + (Number(o.total) || 0); }, 0) * 100) / 100; }

  function calcCorte(list, dia) {
    const now = S.stamp(new Date());
    const delDia = list.filter(function (o) { return o.dia === dia; });
    const val = delDia.filter(function (o) { return !o.cancelado; });
    const canc = delDia.filter(function (o) { return o.cancelado; });
    function grupo(fn) { const a = val.filter(fn); return { n: a.length, total: sumTotal(a) }; }
    const prods = {};
    val.forEach(function (o) {
      (Array.isArray(o.items) ? o.items : []).forEach(function (it) {
        const k = it.titulo || it.nombre || 'Platillo';
        prods[k] = prods[k] || { nombre: k, cant: 0, total: 0 };
        prods[k].cant += Number(it.cantidad) || 0;
        prods[k].total += Number(it.total) || 0;
      });
    });
    const top = Object.keys(prods).map(function (k) { return prods[k]; }).sort(function (a, b) { return b.cant - a.cant || b.total - a.total; });
    const parcial = dia === now.dia && S.openStatus().open;
    const p = dia.split('-');
    return {
      dia: dia, fecha: p[2] + '/' + p[1] + '/' + p[0], parcial: parcial, hora: now.hora.slice(0, 5),
      pedidos: val.length, total: sumTotal(val), promedio: val.length ? Math.round(sumTotal(val) / val.length * 100) / 100 : 0,
      efectivo: grupo(function (o) { return o.pago === 'efectivo'; }),
      transferencia: grupo(function (o) { return o.pago === 'transferencia'; }),
      recoger: grupo(function (o) { return o.entrega === 'recoger'; }),
      domicilio: grupo(function (o) { return o.entrega === 'domicilio'; }),
      entregados: grupo(function (o) { return o.estado === 'Entregado'; }),
      abiertos: grupo(function (o) { return o.estado !== 'Entregado'; }),
      cancelados: { n: canc.length, total: sumTotal(canc) },
      envioPend: val.filter(function (o) { return o.envioPorConfirmar; }).length,
      top: top.slice(0, 5)
    };
  }

  function corteTitulo(c) { return c.parcial ? 'Corte parcial · ' + c.fecha + ' hasta las ' + c.hora : 'Corte del día · ' + c.fecha; }

  function corteTexto(c) {
    const L = [];
    const nm = S.cfg.negocio.nombreCorto || S.cfg.negocio.nombre || '';
    L.push('*' + corteTitulo(c).toUpperCase() + '* · ' + nm);
    L.push('');
    L.push('*Total vendido: ' + U.money(c.total) + '*');
    L.push('Pedidos: ' + c.pedidos + ' · Ticket promedio: ' + U.money(c.promedio));
    L.push('');
    L.push('Efectivo: ' + U.money(c.efectivo.total) + ' (' + c.efectivo.n + ')');
    L.push('Transferencia: ' + U.money(c.transferencia.total) + ' (' + c.transferencia.n + ')');
    L.push('Recoger en local: ' + U.money(c.recoger.total) + ' (' + c.recoger.n + ')');
    L.push('Envío a domicilio: ' + U.money(c.domicilio.total) + ' (' + c.domicilio.n + ')');
    L.push('Entregados: ' + U.money(c.entregados.total) + ' (' + c.entregados.n + ')');
    if (c.abiertos.n) L.push('Sin entregar: ' + U.money(c.abiertos.total) + ' (' + c.abiertos.n + ')');
    L.push('Cancelados (no suman): ' + c.cancelados.n + (c.cancelados.n ? ' · ' + U.money(c.cancelados.total) : ''));
    if (c.envioPend) L.push('Envíos a domicilio cobrados aparte: ' + c.envioPend);
    if (c.top.length) {
      L.push('');
      L.push('*Más vendidos*');
      c.top.forEach(function (t, i) { L.push((i + 1) + ') ' + t.cant + ' × ' + t.nombre + ' — ' + U.money(t.total)); });
    }
    return L.join('\n');
  }

  function corteView(c) {
    function row(label, g, cls) {
      return h('div', { class: 'corte__row' + (cls ? ' ' + cls : '') }, h('span', { text: label }),
        h('span', { class: 'corte__n num', text: g.n + (g.n === 1 ? ' pedido' : ' pedidos') }), h('strong', { class: 'num', text: U.money(g.total) }));
    }
    const text = corteTexto(c);
    return h('section', { class: 'corte', 'aria-label': corteTitulo(c) },
      h('header', { class: 'corte__title' },
        h('span', { class: 'corte__badge' + (c.parcial ? ' corte__badge--live' : ''), text: c.parcial ? 'Parcial' : 'Del día' }),
        h('h3', { text: c.parcial ? c.fecha + ' · hasta las ' + c.hora : c.fecha })),
      h('div', { class: 'corte__kpis' },
        h('div', { class: 'kpi kpi--main' }, h('span', { class: 'kpi__label', text: 'Total vendido' }), h('strong', { class: 'kpi__value num', id: 'corte-total', text: U.money(c.total) })),
        h('div', { class: 'kpi' }, h('span', { class: 'kpi__label', text: 'Pedidos' }), h('strong', { class: 'kpi__value num', id: 'corte-pedidos', text: String(c.pedidos) })),
        h('div', { class: 'kpi' }, h('span', { class: 'kpi__label', text: 'Ticket promedio' }), h('strong', { class: 'kpi__value num', text: U.money(c.promedio) }))
      ),
      h('div', { class: 'corte__group' }, h('h4', { text: 'Forma de pago' }), row('Efectivo', c.efectivo), row('Transferencia', c.transferencia)),
      h('div', { class: 'corte__group' }, h('h4', { text: 'Tipo de entrega' }), row('Recoger en local', c.recoger), row('Envío a domicilio', c.domicilio),
        c.envioPend ? h('p', { class: 'corte__hint', text: 'El costo de envío no está incluido: se cobra aparte (' + c.envioPend + (c.envioPend === 1 ? ' pedido' : ' pedidos') + ').' }) : null),
      h('div', { class: 'corte__group' }, h('h4', { text: 'Estado' }), row('Entregados', c.entregados), c.abiertos.n ? row('Sin entregar todavía', c.abiertos) : null,
        row('Cancelados (no suman)', c.cancelados, 'corte__row--canc')),
      c.top.length ? h('div', { class: 'corte__group' }, h('h4', { text: 'Más vendidos' }),
        c.top.map(function (t) { return h('div', { class: 'corte__row' }, h('span', { text: t.nombre }), h('span', { class: 'corte__n num', text: t.cant + ' vendidos' }), h('strong', { class: 'num', text: U.money(t.total) })); })) : null,
      !c.pedidos && !c.cancelados.n ? h('p', { class: 'orders__empty muted', text: 'No hay pedidos registrados en este día.' }) : null,
      h('div', { class: 'row-actions row-actions--wrap corte__share' },
        h('a', { class: 'btn btn--wa btn--sm', href: 'https://wa.me/?text=' + encodeURIComponent(text), target: '_blank', rel: 'noopener noreferrer' }, U.icon('chat'), h('span', { text: 'Enviar por WhatsApp' })),
        h('button', { class: 'btn btn--ghost btn--sm', type: 'button', text: 'Copiar corte', onClick: function () { U.copy(text).then(function () { U.toast('Corte copiado'); }); } })
      )
    );
  }

  /* ------------------------------------------------------------------ */
  /* Pestaña Seguridad (pedidos falsos)                                  */
  /* ------------------------------------------------------------------ */
  function renderSeguridadTab(view) {
    view.appendChild(h('p', { class: 'muted', text: 'Cargando…' }));
    P.seguridad(true).then(function (seg) {
      U.clear(view);
      const st = Object.assign({}, seg);
      const saved = U.storage.get('claveTexto', '');

      const pedidosSw = h('button', { class: 'switch', type: 'button', role: 'switch', id: 'seg-pedidos' });
      const claveSw = h('button', { class: 'switch', type: 'button', role: 'switch', id: 'seg-clave' });
      function paintSw(sw, on, onTxt, offTxt) { sw.setAttribute('aria-checked', on ? 'true' : 'false'); sw.textContent = on ? onTxt : offTxt; sw.classList.toggle('switch--off', !on); }
      function paint() {
        paintSw(pedidosSw, st.pedidosActivos !== false, 'Recibiendo', 'Pausados');
        paintSw(claveSw, !!st.claveActiva, 'Activada', 'Desactivada');
        claveBox.hidden = !st.claveActiva;
      }
      pedidosSw.addEventListener('click', function () { st.pedidosActivos = st.pedidosActivos === false; paint(); });
      claveSw.addEventListener('click', function () { st.claveActiva = !st.claveActiva; paint(); });

      const clave = h('input', { class: 'input', type: 'text', id: 'seg-clave-texto', maxlength: 40, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', placeholder: saved ? '' : 'Ej. garage24', value: saved });
      const mensaje = h('input', { class: 'input', type: 'text', id: 'seg-mensaje', maxlength: 120, value: st.mensaje || '' });
      const alcance = h('div', { class: 'choice-grid', role: 'radiogroup', 'aria-label': 'Cuándo pedir la palabra clave' });
      [['todos', 'Todos los pedidos'], ['recoger_efectivo', 'Solo recoger + efectivo']].forEach(function (a) {
        const input = h('input', { type: 'radio', name: 'seg-alcance', value: a[0] });
        input.checked = (st.alcance || 'todos') === a[0];
        input.addEventListener('change', function () { st.alcance = a[0]; });
        alcance.appendChild(h('label', { class: 'choice' }, input, h('span', { class: 'choice__label', text: a[1] })));
      });
      const err = h('p', { class: 'form-error', role: 'alert', hidden: true });
      const claveBox = h('div', { class: 'seg__sub' },
        h('label', { class: 'field' }, h('span', { class: 'field__label', text: 'Palabra clave' + (saved ? ' (actual)' : '') }), clave,
          h('span', { class: 'field__hint', text: 'Cámbiala cuando quieras. No distingue mayúsculas, acentos ni espacios.' })),
        h('div', { class: 'field' }, h('span', { class: 'field__label', text: 'Pedirla en' }), alcance),
        h('label', { class: 'field' }, h('span', { class: 'field__label', text: 'Dónde la consigue el cliente (se le muestra en el pedido)' }), mensaje)
      );
      const saveBtn = h('button', { class: 'btn btn--primary btn--block', type: 'button', id: 'seg-guardar', text: 'Guardar seguridad', onClick: save });

      view.appendChild(h('div', { class: 'seg__card' },
        h('div', { class: 'seg__row' }, h('div', null, h('strong', { text: 'Pedidos en línea' }),
          h('p', { class: 'muted', text: 'Si recibes pedidos falsos en este momento, páusalos. Los clientes verán que por ahora no se reciben pedidos.' })), pedidosSw)));
      view.appendChild(h('div', { class: 'seg__card' },
        h('div', { class: 'seg__row' }, h('div', null, h('strong', { text: 'Palabra clave' }),
          h('p', { class: 'muted', text: 'El cliente debe escribirla para enviar su pedido. Compártela en el local, en tus estados de WhatsApp o en el cartel.' })), claveSw),
        claveBox));
      view.appendChild(err);
      view.appendChild(saveBtn);
      view.appendChild(h('div', { class: 'seg__info' },
        h('p', { class: 'seg__info-title', text: 'Protección incluida' }),
        h('ul', null,
          h('li', { text: 'Cancelar pedido: en Pedidos, cada tarjeta tiene «Cancelar pedido». Queda marcado como cancelado y no suma en el corte. Si es falso, puedes eliminarlo definitivamente.' }),
          h('li', { text: 'Límite automático: desde un mismo celular solo se puede enviar un pedido por minuto.' }),
          h('li', { text: 'Domicilio y transferencia siempre se confirman por WhatsApp antes de prepararlos.' })
        )));
      paint();

      function save() {
        err.hidden = true;
        const txt = clave.value.trim();
        if (st.claveActiva && txt.replace(/\s+/g, '').length < 3) { err.textContent = 'Escribe una palabra clave de al menos 3 letras.'; err.hidden = false; clave.focus(); return; }
        saveBtn.disabled = true;
        (st.claveActiva ? P.hashKey(txt) : Promise.resolve(st.claveHash || '')).then(function (hash) {
          st.claveHash = hash;
          st.mensaje = mensaje.value.trim();
          return P.saveSeguridad(st);
        }).then(function () {
          saveBtn.disabled = false;
          if (st.claveActiva) U.storage.set('claveTexto', txt);
          U.toast(st.pedidosActivos === false ? 'Pedidos en línea pausados' : st.claveActiva ? 'Palabra clave guardada' : 'Seguridad guardada');
        }, function (e) {
          saveBtn.disabled = false;
          err.textContent = e && (e.status === 401 || e.status === 403)
            ? 'Firebase rechazó el cambio: falta publicar las reglas nuevas de la base de datos (database.rules.json).'
            : 'No se pudo guardar. Revisa tu conexión.';
          err.hidden = false;
        });
      }
    });
  }

  /* Aviso sonoro suave (Web Audio API, sin archivos de audio). */
  function unlockAudio() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!live.audio) live.audio = new AC();
      if (live.audio.state === 'suspended') live.audio.resume();
    } catch (e) { /* sin audio */ }
  }
  function chime() {
    try {
      unlockAudio();
      const ctx = live.audio;
      if (!ctx) return;
      const t = ctx.currentTime + 0.02;
      [[784, 0], [1175, 0.17]].forEach(function (n) {
        const osc = ctx.createOscillator(), g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(n[0], t + n[1]);
        g.gain.setValueAtTime(0.0001, t + n[1]);
        g.gain.exponentialRampToValueAtTime(0.16, t + n[1] + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t + n[1] + 0.6);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(t + n[1]); osc.stop(t + n[1] + 0.65);
      });
    } catch (e) { /* sin audio */ }
  }

  function redrawKeepScroll(view, fn) {
    const sc = panel ? panel.body.scrollTop : 0;
    U.clear(view);
    fn(view);
    if (panel) panel.body.scrollTop = sc;
  }

  /* ------------------------------------------------------------------ */
  /* Pestaña Menú                                                        */
  /* ------------------------------------------------------------------ */
  function renderMenuTab(view) {
    view.appendChild(h('p', { class: 'owner__note' }, 'Lo que cambies aquí se guarda en ', h('strong', { text: 'este dispositivo' }), '. Para que lo vean todos tus clientes, ve a «Enviar cambios» y mándalo a Vldz Estudio.'));
    const total = S.menu.productos.length, sold = S.menu.productos.filter(function (p) { return p.agotado; }).length;
    view.appendChild(h('div', { class: 'owner__bar' },
      h('p', { class: 'muted', text: total + ' platillos · ' + sold + ' agotados hoy · Toca «Disponible» para marcarlo como agotado.' }),
      h('div', { class: 'row-actions row-actions--wrap' },
        h('button', { class: 'btn btn--primary', type: 'button', text: '+ Nuevo platillo', onClick: function () { openEditor(null, view); } }),
        h('button', { class: 'btn btn--ghost', type: 'button', text: '+ Categoría', onClick: function () { openCategoryForm(view); } })
      )
    ));

    S.menu.categorias.forEach(function (c) {
      const prods = S.menu.productos.filter(function (p) { return p.cat === c.id; });
      view.appendChild(h('div', { class: 'owner__cat' },
        h('h3', { text: c.nombre }),
        !prods.length ? h('button', { class: 'link-btn link-btn--danger', type: 'button', text: 'Eliminar categoría vacía', onClick: function () {
          U.confirmDialog('¿Eliminar la categoría «' + c.nombre + '»?', 'Eliminar', function () {
            S.menu.categorias = S.menu.categorias.filter(function (x) { return x.id !== c.id; });
            if (!S.menu.categorias.length) { U.toast('Debe quedar al menos una categoría.', 'error'); S.menu.categorias.push(c); return; }
            persist(); redrawKeepScroll(view, renderMenuTab);
          });
        } }) : null
      ));
      prods.forEach(function (p) { view.appendChild(productRow(p, view)); });
    });
  }

  function persist() {
    S.saveMenu();
    MD.menuUI.renderChips();
    MD.menuUI.renderSections();
  }

  function productRow(p, view) {
    const price = h('input', { class: 'input input--price', type: 'number', min: 0, step: '0.5', inputmode: 'decimal', 'aria-label': 'Precio de ' + p.nombre });
    price.value = String(p.precio);
    price.addEventListener('change', function () {
      const v = Math.max(0, Math.round(U.num(price.value, p.precio) * 100) / 100);
      p.precio = v; price.value = String(v);
      persist(); U.toast('Precio guardado');
    });
    const sw = h('button', { class: 'switch', type: 'button', role: 'switch' });
    const row = h('div', { class: 'orow' });
    function paint() {
      sw.setAttribute('aria-checked', p.agotado ? 'false' : 'true');
      sw.setAttribute('aria-label', (p.agotado ? 'Agotado hoy: ' : 'Disponible: ') + p.nombre);
      sw.textContent = p.agotado ? 'Agotado hoy' : 'Disponible';
      sw.classList.toggle('switch--off', p.agotado);
      row.classList.toggle('orow--sold', p.agotado);
    }
    sw.addEventListener('click', function () { p.agotado = !p.agotado; paint(); persist(); U.toast(p.agotado ? 'Marcado como agotado hoy' : 'Marcado como disponible'); });
    const vInfo = S.priceInfo(p);
    row.appendChild(h('div', { class: 'orow__name' }, h('strong', { text: p.nombre }),
      h('small', { class: 'muted', text: vInfo.variants.length ? vInfo.variants.map(function (v) { return v.nombre + ' ' + U.money(v.precio); }).join(' · ') + ' (edita los tamaños en «Editar»)' : p.etiquetas.join(' · ') })));
    row.appendChild(h('div', { class: 'orow__controls' },
      vInfo.variants.length ? null : h('label', { class: 'orow__price' }, h('span', { class: 'sr-only', text: 'Precio' }), '$', price),
      sw,
      h('button', { class: 'btn btn--ghost btn--sm', type: 'button', text: 'Editar', onClick: function () { openEditor(p, view); } })
    ));
    paint();
    return row;
  }

  function openCategoryForm(view) {
    const name = h('input', { class: 'input', type: 'text', maxlength: 40, placeholder: 'Ej. Ensaladas', 'aria-label': 'Nombre de la categoría' });
    const err = h('p', { class: 'form-error', hidden: true });
    let sheet;
    sheet = U.openSheet({ title: 'Nueva categoría', className: 'sheet--small', content: h('div', { class: 'confirm' },
      h('label', { class: 'field' }, h('span', { class: 'field__label', text: 'Nombre' }), name),
      err,
      h('div', { class: 'row-actions' },
        h('button', { class: 'btn btn--ghost', type: 'button', text: 'Cancelar', onClick: function () { sheet.close(); } }),
        h('button', { class: 'btn btn--primary', type: 'button', text: 'Crear', onClick: function () {
          const n = name.value.trim();
          if (!n) { err.textContent = 'Escribe un nombre.'; err.hidden = false; return; }
          let id = U.slug(n);
          while (S.menu.categorias.some(function (c) { return c.id === id; })) id += '-2';
          S.menu.categorias.push({ id: id, nombre: n.slice(0, 60), icono: '' });
          persist(); sheet.close(); redrawKeepScroll(view, renderMenuTab);
        } })
      )
    ) });
  }

  /* ---- editor de producto ---- */
  function optionsToText(opts) {
    return opts.map(function (g) {
      return g.titulo + ' | ' + (g.tipo === 'multiple' ? 'multiple:' + g.max : g.tipo === 'variante' ? 'variante' : 'unica') + ' | ' + (g.requerido ? 'obligatorio' : 'opcional') + ' | ' +
        g.items.map(function (i) { return i.nombre + (i.precio ? ':' + i.precio : ''); }).join(', ');
    }).join('\n');
  }

  function textToOptions(text) {
    const out = [];
    text.split('\n').forEach(function (line, idx) {
      line = line.trim();
      if (!line) return;
      const parts = line.split('|').map(function (x) { return x.trim(); });
      if (parts.length < 4) throw new Error('Opciones, línea ' + (idx + 1) + ': usa el formato  Título | unica | obligatorio | Item:precio, Item:precio');
      const m = /^multiple(?::(\d+))?$/i.exec(parts[1]);
      const tipo = m ? 'multiple' : /^variante/i.test(parts[1]) ? 'variante' : 'unica';
      const items = parts.slice(3).join('|').split(',').map(function (raw) {
        const i = raw.lastIndexOf(':');
        const nombre = (i >= 0 ? raw.slice(0, i) : raw).trim();
        return { nombre: nombre, precio: i >= 0 ? U.num(raw.slice(i + 1), 0) : 0 };
      }).filter(function (it) { return it.nombre; });
      if (!items.length) throw new Error('Opciones, línea ' + (idx + 1) + ': agrega al menos un elemento.');
      out.push({ id: U.slug(parts[0]), titulo: parts[0], tipo: tipo, requerido: tipo === 'variante' || /^obligatori/i.test(parts[2]), max: m && m[1] ? parseInt(m[1], 10) : items.length, items: items });
    });
    return out;
  }

  function openEditor(prod, view) {
    const isNew = !prod;
    const f = {
      nombre: h('input', { class: 'input', type: 'text', maxlength: 80 }),
      desc: h('textarea', { class: 'input', rows: 3, maxlength: 280 }),
      precio: h('input', { class: 'input', type: 'number', min: 0, step: '0.5', inputmode: 'decimal' }),
      cat: h('select', { class: 'input' }, S.menu.categorias.map(function (c) { return h('option', { value: c.id, text: c.nombre }); })),
      img: h('input', { class: 'input', type: 'url', maxlength: 400, placeholder: 'img/platillo.jpg o https://…' }),
      opciones: h('textarea', { class: 'input mono', rows: 5, placeholder: 'Salsa | unica | obligatorio | Roja, Verde, Habanero:5\nExtras | multiple:2 | opcional | Queso:15, Tocino:20' })
    };
    f.nombre.value = prod ? prod.nombre : '';
    f.desc.value = prod ? prod.desc : '';
    f.precio.value = prod ? String(prod.precio) : '';
    f.cat.value = prod ? prod.cat : S.menu.categorias[0].id;
    f.img.value = prod ? prod.img : '';
    f.opciones.value = prod ? optionsToText(prod.opciones) : '';
    const tagSet = {};
    (prod ? prod.etiquetas : []).forEach(function (t) { tagSet[t] = true; });
    const tagBoxes = S.cfg.etiquetas.map(function (t) {
      const cb = h('input', { type: 'checkbox', value: t });
      cb.checked = !!tagSet[t];
      return h('label', { class: 'chip chip--check' }, cb, h('span', { text: t }));
    });
    const sold = h('input', { type: 'checkbox' });
    sold.checked = !!(prod && prod.agotado);
    const err = h('p', { class: 'form-error', role: 'alert', hidden: true });
    let sheet;

    function save() {
      err.hidden = true;
      try {
        const nombre = f.nombre.value.trim();
        if (!nombre) throw new Error('Escribe el nombre del platillo.');
        const precio = U.num(f.precio.value, NaN);
        if (!isFinite(precio) || precio < 0) throw new Error('Escribe un precio válido.');
        const extra = prod ? prod.etiquetas.filter(function (t) { return S.cfg.etiquetas.indexOf(t) < 0; }) : [];
        const data = {
          id: prod ? prod.id : U.slug(nombre), cat: f.cat.value, nombre: nombre, desc: f.desc.value.trim(), precio: precio,
          emoji: '', img: f.img.value.trim(),
          etiquetas: tagBoxes.map(function (l) { return l.querySelector('input'); }).filter(function (i) { return i.checked; }).map(function (i) { return i.value; }).concat(extra),
          agotado: sold.checked, destacado: prod ? !!prod.destacado : false, opciones: textToOptions(f.opciones.value)
        };
        if (data.img && !U.safeUrl(data.img)) throw new Error('La imagen debe ser una ruta o una URL http(s).');
        const next = { categorias: S.menu.categorias, productos: S.menu.productos.slice() };
        if (prod) next.productos[next.productos.indexOf(prod)] = data; else next.productos.push(data);
        S.menu = S.sanitizeMenu(next);
        persist();
        sheet.close();
        redrawKeepScroll(view, renderMenuTab);
        U.toast(isNew ? 'Platillo agregado' : 'Cambios guardados');
      } catch (e) {
        err.textContent = e.message; err.hidden = false;
      }
    }

    const content = h('div', { class: 'pform editor' },
      lab('Nombre *', f.nombre), lab('Descripción', f.desc), lab('Precio *', f.precio), lab('Categoría', f.cat),
      lab('Foto (ruta, opcional). Sin foto, la tarjeta se muestra en diseño de solo texto.', f.img),
      h('div', { class: 'field' }, h('span', { class: 'field__label', text: 'Etiquetas' }), h('div', { class: 'chips chips--wrap' }, tagBoxes)),
      h('label', { class: 'field field--inline' }, sold, h('span', { text: 'Marcar como agotado' })),
      lab('Opciones de personalización (una por línea)', f.opciones),
      h('p', { class: 'muted small', text: 'Formato: Título | variante, unica o multiple:máx | obligatorio u opcional | Elemento:precio, Elemento2. En «variante» (tamaños) el número es el PRECIO FINAL: Tamaño | variante | obligatorio | 6 piezas:110, 9 piezas:160. En «unica»/«multiple» es un costo EXTRA: Extras | multiple:1 | opcional | Carne extra:25' }),
      err,
      h('div', { class: 'row-actions row-actions--wrap' },
        prod ? h('button', { class: 'btn btn--danger', type: 'button', text: 'Eliminar', onClick: function () {
          U.confirmDialog('¿Eliminar «' + prod.nombre + '» del menú?', 'Eliminar', function () {
            S.menu.productos = S.menu.productos.filter(function (x) { return x !== prod; });
            persist(); sheet.close(); redrawKeepScroll(view, renderMenuTab);
          });
        } }) : null,
        h('button', { class: 'btn btn--ghost', type: 'button', text: 'Cancelar', onClick: function () { sheet.close(); } }),
        h('button', { class: 'btn btn--primary', type: 'button', text: 'Guardar', onClick: save })
      )
    );
    sheet = U.openSheet({ title: isNew ? 'Nuevo platillo' : 'Editar platillo', content: content, className: 'sheet--product' });
    function lab(text, control) { return h('label', { class: 'field' }, h('span', { class: 'field__label', text: text }), control); }
  }

  /* ------------------------------------------------------------------ */
  /* Pestaña QR                                                          */
  /* ------------------------------------------------------------------ */
  function defaultUrl() {
    if (S.cfg.urlPublica) return S.cfg.urlPublica;
    const saved = U.storage.get('qrUrl', '');
    if (saved) return saved;
    return (location.origin + location.pathname).replace(/index\.html$/, '');
  }

  function renderQrTab(view) {
    const url = h('input', { class: 'input', type: 'url', id: 'qr-url', maxlength: 500, 'aria-label': 'Dirección del menú', placeholder: 'https://tu-usuario.github.io/tu-menu/' });
    url.value = defaultUrl();
    if (S.cfg.urlPublica) url.readOnly = true;
    const level = h('select', { class: 'input', 'aria-label': 'Nivel de corrección de errores' },
      h('option', { value: 'M', text: 'Estándar (M) — recomendado' }),
      h('option', { value: 'Q', text: 'Alto (Q) — para impresiones rústicas' }),
      h('option', { value: 'H', text: 'Máximo (H) — QR más denso' })
    );
    const box = h('div', { class: 'qrbox' });
    const warn = h('p', { class: 'notice', hidden: true });
    const info = h('p', { class: 'muted small' });
    let qr = null;

    function build() {
      U.clear(box);
      const v = url.value.trim();
      const safe = U.safeUrl(v);
      if (!v) { warn.textContent = 'Escribe la dirección pública de tu menú.'; warn.hidden = false; qr = null; return; }
      if (!safe) { warn.textContent = 'La dirección debe empezar con https:// (o http://).'; warn.hidden = false; qr = null; return; }
      const local = /^https?:\/\/(localhost|127\.|0\.0\.0\.0|192\.168\.|10\.)/i.test(v);
      warn.textContent = local ? 'Atención: esta dirección solo funciona en tu red o computadora. Para imprimir, escribe la URL pública del menú (por ejemplo la de GitHub Pages).' : '';
      warn.hidden = !local;
      try {
        qr = Q.encode(v, level.value);
        box.appendChild(Q.toSvg(qr, { margin: 4, label: 'Código QR de ' + (S.cfg.negocio.nombre || 'tu menú') }));
        info.textContent = 'Versión ' + qr.version + ' · ' + qr.size + '×' + qr.size + ' módulos. Prueba escanearlo con tu celular antes de imprimir.';
        U.storage.set('qrUrl', v);
      } catch (e) { qr = null; warn.textContent = e.message; warn.hidden = false; }
    }
    url.addEventListener('input', U.debounce(build, 150));
    level.addEventListener('change', build);

    const fname = U.slug(S.cfg.negocio.nombre || 'menu');
    function need(fn) { return function () { if (!qr) { U.toast('Primero escribe una dirección válida.', 'error'); return; } fn(); }; }

    view.appendChild(h('div', { class: 'qr' },
      h('p', { class: 'muted small', text: 'Este código abre exactamente tu menú. Descárgalo en alta calidad para imprimirlo en mesas, mostrador, volantes o bolsas.' }),
      h('label', { class: 'field' }, h('span', { class: 'field__label', text: 'Enlace de tu menú' }), url),
      h('label', { class: 'field' }, h('span', { class: 'field__label', text: 'Resistencia del código' }), level),
      warn,
      box, info,
      h('div', { class: 'row-actions row-actions--wrap' },
        h('button', { class: 'btn btn--primary', type: 'button', text: 'Cartel para imprimir (PNG)', onClick: need(function () { downloadPoster(qr, url.value.trim(), fname); }) }),
        h('button', { class: 'btn btn--ghost', type: 'button', text: 'Imprimir cartel', onClick: need(function () { printPoster(qr, url.value.trim()); }) })
      ),
      h('div', { class: 'row-actions row-actions--wrap' },
        h('button', { class: 'btn btn--ghost', type: 'button', text: 'Solo QR (PNG alta calidad)', onClick: need(function () {
          Q.toPngBlob(qr, 2048, { margin: 4 }).then(function (b) { U.download('qr-' + fname + '.png', b); });
        }) }),
        h('button', { class: 'btn btn--ghost', type: 'button', text: 'Solo QR (SVG)', onClick: need(function () {
          U.download('qr-' + fname + '.svg', Q.svgString(qr, { margin: 4, px: 1024 }), 'image/svg+xml');
        }) })
      )
    ));
    build();
  }

  function posterColors() {
    const t = S.cfg.tema;
    return {
      bg: U.isHexColor(t.secundario) ? t.secundario : '#000000',
      fg: U.isHexColor(t.secundario) && U.luminance(t.secundario) > 0.5 ? '#1b1b1b' : '#ffffff',
      accent: U.isHexColor(t.primario) ? t.primario : '#d9480f'
    };
  }

  let logoImg = null;
  function loadLogo() {
    const src = S.cfg.negocio.logo;
    if (!src || !/\.(png|jpe?g|webp|svg)$/i.test(src)) return Promise.resolve(null);
    if (logoImg) return Promise.resolve(logoImg);
    return new Promise(function (res) {
      const im = new Image();
      im.onload = function () { logoImg = im; res(im); };
      im.onerror = function () { res(null); };
      im.src = src;
    });
  }

  function downloadPoster(qr, url, fname) {
    loadLogo().then(function (logo) {
      const W = 1240, H = 1754, cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      const ctx = cv.getContext('2d'), col = posterColors(), n = S.cfg.negocio;
      const font = '-apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = col.bg; ctx.fillRect(0, 0, W, 470);
      // franja a cuadros
      const sq = 31;
      for (let i = 0; i * sq < W; i++) for (let j = 0; j < 2; j++) {
        ctx.fillStyle = (i + j) % 2 ? '#ffffff' : col.accent; ctx.fillRect(i * sq, 470 + j * sq, sq, sq);
      }
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      if (logo) {
        const maxW = 640, maxH = 390, r = Math.min(maxW / logo.width, maxH / logo.height);
        const lw = logo.width * r, lh = logo.height * r;
        ctx.drawImage(logo, (W - lw) / 2, (470 - lh) / 2, lw, lh);
      } else {
        ctx.fillStyle = col.fg; ctx.font = '700 110px ' + font;
        fitText(ctx, n.nombre || '', W / 2, 260, W - 140, 60);
      }
      ctx.fillStyle = '#1b1b1b'; ctx.font = '800 92px ' + font;
      ctx.fillText('Escanea y pide', W / 2, 660);
      ctx.font = '400 54px ' + font;
      ctx.fillText('directo por WhatsApp', W / 2, 730);
      const size = 720, x = (W - size) / 2, y = 800;
      ctx.strokeStyle = col.accent; ctx.lineWidth = 12;
      ctx.strokeRect(x - 30, y - 30, size + 60, size + 60);
      Q.drawOn(ctx, qr, x, y, size, { margin: 2 });
      ctx.fillStyle = '#1b1b1b'; ctx.font = '600 48px ' + font;
      ctx.fillText('Abre la cámara de tu celular', W / 2, 1640);
      ctx.font = '400 34px ' + font; ctx.fillStyle = '#555555';
      fitText(ctx, url, W / 2, 1700, W - 160, 26);
      cv.toBlob(function (b) { U.download('cartel-qr-' + fname + '.png', b); }, 'image/png');
    });
  }

  function fitText(ctx, text, x, y, maxW, minSize) {
    let size = parseInt(/(\d+)px/.exec(ctx.font)[1], 10);
    while (ctx.measureText(text).width > maxW && size > (minSize || 20)) { size -= 4; ctx.font = ctx.font.replace(/\d+px/, size + 'px'); }
    ctx.fillText(text, x, y);
  }

  function printPoster(qr, url) {
    const root = document.getElementById('print-root'), n = S.cfg.negocio, col = posterColors();
    U.clear(root);
    root.appendChild(h('div', { class: 'poster' },
      h('div', { class: 'poster__head', style: 'background:' + col.bg + ';color:' + col.fg },
        /\.(png|jpe?g|webp|svg)$/i.test(n.logo || '') ? h('img', { class: 'poster__logo', src: n.logo, alt: n.nombre || '' }) : h('div', { class: 'poster__name', text: n.nombre || '' })
      ),
      h('div', { class: 'poster__cta', text: 'Escanea y pide' }),
      h('div', { class: 'poster__sub', text: 'directo por WhatsApp' }),
      h('div', { class: 'poster__qr', style: 'border-color:' + col.accent }, Q.toSvg(qr, { margin: 2 })),
      h('div', { class: 'poster__how', text: 'Abre la cámara de tu celular' }),
      h('div', { class: 'poster__url', text: url })
    ));
    document.body.classList.add('printing');
    const cleanup = function () { document.body.classList.remove('printing'); U.clear(root); window.removeEventListener('afterprint', cleanup); };
    window.addEventListener('afterprint', cleanup);
    setTimeout(function () { window.print(); }, 80);
  }

  /* ------------------------------------------------------------------ */
  /* Resumen de cambios para Vldz Estudio                                */
  /* ------------------------------------------------------------------ */
  function optSig(p) {
    return JSON.stringify(p.opciones.map(function (g) { return [g.titulo, g.tipo, g.requerido, g.max, g.items.map(function (i) { return [i.nombre, i.precio]; })]; }));
  }
  function priceText(p) {
    const pi = S.priceInfo(p);
    return pi.variants.length ? pi.variants.map(function (v) { return v.nombre + ' ' + U.money(v.precio); }).join(', ') : U.money(p.precio);
  }
  function diffMenu() {
    let base;
    try { base = S.baseMenu(); } catch (e) { return []; }
    const out = [], byId = {}, catName = {};
    base.productos.forEach(function (p) { byId[p.id] = p; });
    S.menu.categorias.concat(base.categorias).forEach(function (c) { if (!catName[c.id]) catName[c.id] = c.nombre; });
    const baseCats = base.categorias.map(function (c) { return c.id; }), curCats = S.menu.categorias.map(function (c) { return c.id; });
    S.menu.categorias.forEach(function (c) { if (baseCats.indexOf(c.id) < 0) out.push('Categoría nueva: ' + c.nombre); });
    base.categorias.forEach(function (c) { if (curCats.indexOf(c.id) < 0) out.push('Categoría eliminada: ' + c.nombre); });
    const seen = {};
    S.menu.productos.forEach(function (p) {
      const b = byId[p.id];
      seen[p.id] = true;
      if (!b) { out.push('Platillo nuevo: ' + p.nombre + ' (' + (catName[p.cat] || p.cat) + ') — ' + priceText(p) + (p.desc ? '. ' + p.desc : '') + (p.opciones.length ? ' · Opciones: ' + p.opciones.map(function (g) { return g.titulo + ': ' + g.items.map(function (i) { return i.nombre; }).join('/'); }).join('; ') : '')); return; }
      if (b.agotado !== p.agotado) out.push((p.agotado ? 'Agotado hoy: ' : 'Disponible otra vez: ') + p.nombre);
      if (b.precio !== p.precio && !S.priceInfo(p).variants.length) out.push('Precio ' + p.nombre + ': ' + U.money(b.precio) + ' → ' + U.money(p.precio));
      if (b.nombre !== p.nombre) out.push('Nombre: «' + b.nombre + '» → «' + p.nombre + '»');
      if (b.desc !== p.desc) out.push('Descripción de ' + p.nombre + ': ' + p.desc);
      if (b.cat !== p.cat) out.push('Categoría: ' + p.nombre + ' ahora va en ' + (catName[p.cat] || p.cat));
      if (optSig(b) !== optSig(p)) out.push('Opciones/tamaños de ' + p.nombre + ': ' + (S.priceInfo(p).variants.length ? priceText(p) + '; ' : '') + p.opciones.filter(function (g) { return g.tipo !== 'variante'; }).map(function (g) { return g.titulo + ': ' + g.items.map(function (i) { return i.nombre + (i.precio ? ' +' + U.money(i.precio) : ''); }).join('/'); }).join('; '));
      if (b.img !== p.img) out.push('Foto de ' + p.nombre + ': ' + (p.img || 'sin imagen'));
      if (b.etiquetas.join() !== p.etiquetas.join()) out.push('Etiquetas de ' + p.nombre + ': ' + (p.etiquetas.join(', ') || 'ninguna'));
    });
    base.productos.forEach(function (p) { if (!seen[p.id]) out.push('Platillo eliminado: ' + p.nombre); });
    return out;
  }
  function buildUpdateMessage(changes) {
    const d = new Date(), two = function (x) { return String(x).padStart(2, '0'); };
    return ['*ACTUALIZACIÓN DE MENÚ*', 'Negocio: ' + (S.cfg.negocio.nombre || ''), 'Menú: ' + (S.cfg.urlPublica || location.href),
      'Fecha: ' + two(d.getDate()) + '/' + two(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + two(d.getHours()) + ':' + two(d.getMinutes()), '',
      '*Cambios (' + changes.length + '):*'].concat(changes.map(function (c) { return '• ' + c; }))
      .concat(['', 'Por favor déjenlos guardados de forma permanente para todos mis clientes. ¡Gracias!']).join('\n');
  }
  function vldzUrl(text) {
    const sv = window.CONFIG_SERVICIO || {};
    const num = String(sv.whatsappProveedor || '').replace(/\D/g, '');
    return 'https://wa.me/' + num + '?text=' + encodeURIComponent(text);
  }
  O.diffMenu = diffMenu;

  /* ------------------------------------------------------------------ */
  /* Pestaña Respaldo                                                    */
  /* ------------------------------------------------------------------ */
  function renderDataTab(view) {
    const fname = U.slug(S.cfg.negocio.nombre || 'menu');
    const paste = h('textarea', { class: 'input mono', rows: 5, placeholder: 'Pega aquí el JSON del menú…', 'aria-label': 'JSON del menú a importar' });
    const file = h('input', { type: 'file', accept: 'application/json,.json', class: 'sr-only', id: 'import-file' });
    const msg = h('p', { class: 'form-error', hidden: true, role: 'alert' });

    function doImport(text) {
      msg.hidden = true;
      let data;
      try { data = JSON.parse(text); } catch (e) { msg.textContent = 'El archivo no es un JSON válido.'; msg.hidden = false; return; }
      try {
        const clean = S.sanitizeMenu(data);
        U.confirmDialog('Se reemplazará tu menú actual por uno con ' + clean.productos.length + ' productos en ' + clean.categorias.length + ' categorías. ¿Continuar?', 'Importar', function () {
          S.replaceMenu(clean);
          MD.menuUI.renderChips(); MD.menuUI.renderSections();
          U.toast('Menú importado');
          if (panel) panel.refresh();
        });
      } catch (e) { msg.textContent = e.message; msg.hidden = false; }
    }
    file.addEventListener('change', function () {
      const f = file.files && file.files[0];
      if (!f) return;
      if (f.size > 2 * 1024 * 1024) { msg.textContent = 'El archivo es demasiado grande (máx. 2 MB).'; msg.hidden = false; return; }
      const r = new FileReader();
      r.onload = function () { doImport(String(r.result)); file.value = ''; };
      r.readAsText(f);
    });

    const changes = diffMenu();
    view.appendChild(h('div', { class: 'data' },
      h('section', { class: 'data__sec data__sec--main' },
        h('h3', { text: 'Enviar actualización a Vldz Estudio' }),
        h('p', { class: 'muted', text: 'Tus cambios (precios, agotados, platillos nuevos o eliminados) se guardan en este dispositivo. Envíanos el resumen por WhatsApp y los dejamos guardados de forma permanente para todos tus clientes.' }),
        changes.length
          ? h('ul', { class: 'changes' }, changes.slice(0, 40).map(function (c) { return h('li', { text: c }); }), changes.length > 40 ? h('li', { text: '… y ' + (changes.length - 40) + ' cambio(s) más' }) : null)
          : h('p', { class: 'notice notice--info', text: 'Aún no hay cambios respecto al menú publicado.' }),
        h('div', { class: 'row-actions row-actions--wrap' },
          h('button', { class: 'btn btn--wa btn--block', type: 'button', text: 'Enviar actualización a Vldz Estudio', onClick: function () {
            if (!changes.length) { U.toast('No hay cambios que enviar.', 'error'); return; }
            const a = h('a', { href: vldzUrl(buildUpdateMessage(changes)), target: '_blank', rel: 'noopener noreferrer' });
            document.body.appendChild(a); a.click(); a.remove();
          } })
        ),
        h('div', { class: 'row-actions row-actions--wrap' },
          h('button', { class: 'btn btn--ghost btn--sm', type: 'button', text: 'Copiar código completo del menú', onClick: function () { U.copy(S.exportConfigSnippet()).then(function () { U.toast('Código copiado'); }); } })
        )
      ),
      h('section', { class: 'data__sec' },
        h('h3', { text: 'Respaldo del menú (JSON)' }),
        h('div', { class: 'row-actions row-actions--wrap' },
          h('button', { class: 'btn btn--ghost', type: 'button', text: 'Descargar menú .json', onClick: function () { U.download('menu-' + fname + '.json', S.exportJSON(), 'application/json'); } }),
          h('label', { class: 'btn btn--ghost', for: 'import-file', tabindex: '0', text: 'Cargar archivo .json', onKeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } } })
        ),
        file, paste,
        h('div', { class: 'row-actions' }, h('button', { class: 'btn btn--ghost', type: 'button', text: 'Importar texto pegado', onClick: function () { doImport(paste.value); } })),
        msg
      ),
      h('section', { class: 'data__sec' },
        h('h3', { text: 'Restaurar / salir' }),
        h('p', { class: 'muted', text: S.hasLocalEdits ? 'Este dispositivo tiene ediciones guardadas.' : 'Este dispositivo muestra el menú original de config-menu.js.' }),
        h('div', { class: 'row-actions row-actions--wrap' },
          h('button', { class: 'btn btn--danger', type: 'button', text: 'Volver al menú original', onClick: function () {
            U.confirmDialog('Se borrarán tus ediciones de este dispositivo y volverá el menú de config-menu.js. ¿Continuar?', 'Restaurar', function () {
              S.resetMenu(); MD.menuUI.renderChips(); MD.menuUI.renderSections(); U.toast('Menú restaurado'); if (panel) panel.refresh();
            });
          } }),
          h('button', { class: 'btn btn--ghost', type: 'button', text: 'Cerrar sesión de dueño', onClick: function () { U.session.remove('owner'); if (panel) panel.close(); U.toast('Sesión cerrada'); } })
        )
      )
    ));
  }
})();
