/* El Garage · ui-cart.js — barra de carrito, pedido, datos del cliente y registro del pedido en vivo */
(function () {
  'use strict';
  const MD = (window.MD = window.MD || {});
  const U = MD.util, S = MD.store, h = U.h;
  const C = (MD.cartUI = {});

  let bar, barText, barCount, barTotal, lastCount = 0, cartSheet = null, refreshFn = null;

  /* ------------------------------------------------------------------ */
  /* Barra flotante                                                      */
  /* ------------------------------------------------------------------ */
  C.mountBar = function () {
    barCount = h('span', { class: 'cartbar__count num' });
    barText = h('span', { class: 'cartbar__text', text: 'Ver mi orden' });
    barTotal = h('span', { class: 'cartbar__total num' });
    bar = h('button', { class: 'cartbar', type: 'button', hidden: true, onClick: C.open },
      h('span', { class: 'cartbar__icon' }, U.icon('bag'), barCount),
      barText,
      barTotal
    );
    document.body.appendChild(bar);
    S.onCart(updateBar);
    S.onMenu(function () { if (refreshFn) refreshFn(); });
    updateBar();
  };

  function updateBar() {
    const n = S.cartCount();
    const wasHidden = bar.hidden;
    bar.hidden = n === 0;
    document.body.classList.toggle('has-cartbar', n > 0);
    barCount.textContent = String(n);
    barText.textContent = 'Ver mi orden';
    bar.setAttribute('aria-label', 'Ver mi orden: ' + n + (n === 1 ? ' producto' : ' productos') + ', ' + U.money(S.subtotal()));
    barTotal.textContent = U.money(S.subtotal());
    if (n > 0 && wasHidden) { bar.classList.remove('cartbar--in'); void bar.offsetWidth; bar.classList.add('cartbar--in'); }
    if (n > lastCount && !wasHidden && barCount.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      barCount.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(0.92)' }, { transform: 'scale(1)' }], { duration: 480, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    }
    lastCount = n;
  }

  /* ------------------------------------------------------------------ */
  /* Pedido                                                              */
  /* ------------------------------------------------------------------ */
  C.open = function () {
    if (cartSheet) return;
    const co = S.checkout, cfg = S.cfg;
    const el = {};
    let seg = null; // configuración de seguridad (palabra clave / pausa)
    const root = h('div', { class: 'cart' });

    // ---- contenedores ----
    el.items = h('div', { class: 'cart__items' });
    el.empty = h('div', { class: 'empty' },
      h('span', { class: 'empty__icon' }, U.icon('bag')),
      h('p', { text: 'Tu pedido está vacío. Agrega algo delicioso del menú.' }),
      h('button', { class: 'btn btn--primary', type: 'button', text: 'Ver el menú', onClick: function () { cartSheet.close(); } })
    );
    el.form = h('div', { class: 'cart__form' });
    root.appendChild(el.items);
    root.appendChild(el.empty);
    root.appendChild(el.form);

    // ---- modalidad ----
    el.modes = h('div', { class: 'choice-grid', role: 'radiogroup', 'aria-label': 'Tipo de entrega' });
    cfg.modalidades.forEach(function (m) {
      const input = h('input', { type: 'radio', name: 'modo', value: m.id });
      input.checked = co.modo === m.id;
      input.addEventListener('change', function () { co.modo = m.id; onModeChange(); });
      el.modes.appendChild(h('label', { class: 'choice' }, input, h('span', { class: 'choice__label', text: m.nombre })));
    });

    // ---- campos ----
    el.nombre = textInput('nombre', 'Nombre *', 'Ej. Juan Pérez', 'name', 60);
    el.telefono = textInput('telefono', 'Teléfono / WhatsApp (Opcional)', 'Ej. 81 1234 5678', 'tel', 16);
    el.telefono.input.type = 'tel';
    el.telefono.input.setAttribute('inputmode', 'tel');
    el.noTel = h('input', { type: 'checkbox', id: 'f-sin-telefono', class: 'optout__input' });
    el.noTel.checked = !!co.sinTelefono;
    el.noTelWrap = h('label', { class: 'optout', for: 'f-sin-telefono' }, el.noTel,
      h('span', { class: 'optout__box', 'aria-hidden': 'true' }, U.icon('check')),
      h('span', { class: 'optout__text', text: 'Prefiero no dejar mi número de teléfono' }));
    function paintNoTel() {
      el.telefono.input.disabled = !!co.sinTelefono;
      el.telefono.wrap.classList.toggle('field--off', !!co.sinTelefono);
      if (co.sinTelefono) { co.telefono = ''; el.telefono.input.value = ''; el.telefono.input.classList.remove('input--bad'); el.error.hidden = true; }
    }
    el.noTel.addEventListener('change', function () { co.sinTelefono = el.noTel.checked ? '1' : ''; paintNoTel(); S.saveCheckout(); });
    el.zona = h('select', { class: 'input', id: 'f-zona', 'aria-label': 'Zona de entrega' },
      h('option', { value: '', text: 'Elige tu zona…' }),
      cfg.zonasEnvio.map(function (z) { return h('option', { value: z.id, text: z.nombre + ' — ' + U.money(z.costo) }); })
    );
    el.zona.value = co.zona;
    el.zona.addEventListener('change', function () { co.zona = el.zona.value; S.saveCheckout(); renderSummary(); });
    el.calle = textInput('calle', 'Dirección de entrega *', 'Calle, número, colonia', 'street-address', 160);
    el.refs = textInput('refs', 'Referencias (opcional)', 'Casa azul, entre calles…', 'off', 160);

    el.domBox = h('div', { class: 'cart__block' },
      cfg.zonasEnvio.length ? field('Zona de entrega *', el.zona) : h('p', { class: 'notice notice--info', text: 'El costo de envío depende de tu ubicación: te lo confirmamos por WhatsApp al recibir tu pedido.' }),
      el.calle.wrap, el.refs.wrap
    );
    el.nombreErr = null;

    // ---- pago ----
    el.pays = h('div', { class: 'choice-grid', role: 'radiogroup', 'aria-label': 'Método de pago' });
    el.payDetail = h('div', { class: 'pay-detail' });
    el.cashInput = h('input', { class: 'input', type: 'text', inputmode: 'decimal', id: 'f-efectivo', placeholder: 'Ej. 500 (déjalo vacío si pagas exacto)', maxlength: 8, 'aria-label': 'Con cuánto vas a pagar' });
    el.cashInput.value = co.efectivo;
    el.cashInput.addEventListener('input', function () {
      co.efectivo = el.cashInput.value.replace(/[^\d.,]/g, '').replace(',', '.');
      if (el.cashInput.value !== co.efectivo) el.cashInput.value = co.efectivo;
      S.saveCheckout(); renderSummary(); renderCashHelp();
    });
    el.cashHelp = h('p', { class: 'cash-help', 'aria-live': 'polite' });
    el.cashChips = h('div', { class: 'chips chips--wrap' });

    el.comentarios = h('textarea', { class: 'input', rows: 2, maxlength: 300, id: 'f-comentarios', placeholder: 'Algo más que debamos saber…', 'aria-label': 'Comentarios del pedido' });
    el.comentarios.value = co.comentarios;
    el.comentarios.addEventListener('input', function () { co.comentarios = el.comentarios.value; S.saveCheckout(); });

    // ---- resumen ----
    el.summary = h('dl', { class: 'summary' });
    el.notice = h('p', { class: 'notice', hidden: true });
    el.error = h('p', { class: 'form-error', role: 'alert', hidden: true });
    el.flow = h('div', { class: 'flow-note' });
    el.send = h('button', { class: 'btn btn--primary btn--block btn--send', type: 'button', onClick: send }, 'Confirmar pedido');
    el.clear = h('button', { class: 'link-btn link-btn--danger', type: 'button', text: 'Vaciar pedido', onClick: function () {
      U.confirmDialog('¿Quieres vaciar todo tu pedido?', 'Vaciar', function () { S.clearCart(); });
    } });

    el.form.appendChild(h('h3', { class: 'cart__h', text: 'Tus datos' }));
    el.form.appendChild(el.nombre.wrap);
    el.form.appendChild(el.telefono.wrap);
    el.form.appendChild(el.noTelWrap);
    el.form.appendChild(h('h3', { class: 'cart__h', text: 'Tipo de entrega' }));
    el.form.appendChild(el.modes);
    el.form.appendChild(el.domBox);
    el.form.appendChild(h('h3', { class: 'cart__h', text: 'Método de pago' }));
    el.form.appendChild(el.pays);
    el.form.appendChild(el.payDetail);
    el.form.appendChild(field('Comentarios del pedido (opcional)', el.comentarios));
    // ---- seguridad: palabra clave y pausa de pedidos (las define el dueño) ----
    el.clave = h('input', { class: 'input', type: 'text', id: 'f-clave', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: 40, placeholder: 'Escribe la palabra clave' });
    el.claveHint = h('span', { class: 'field__hint' });
    el.claveWrap = h('div', { class: 'cart__block keybox', hidden: true },
      h('label', { class: 'field' }, h('span', { class: 'field__label' }, U.icon('lock'), h('span', { text: 'Palabra clave del día *' })), el.clave, el.claveHint));
    el.clave.addEventListener('input', function () { el.clave.classList.remove('input--bad'); });
    el.paused = h('p', { class: 'notice notice--warn', role: 'status', hidden: true, text: 'Por el momento no estamos recibiendo pedidos en línea. Llámanos o escríbenos por WhatsApp.' });
    el.form.appendChild(el.claveWrap);
    el.form.appendChild(el.paused);
    function renderSecurity() {
      const need = MD.pedidos.needsKey(seg, co.modo, co.pago);
      el.claveWrap.hidden = !need;
      el.claveHint.textContent = seg && seg.mensaje ? seg.mensaje : '';
      const paused = !!(seg && seg.pedidosActivos === false);
      el.paused.hidden = !paused;
      el.send.disabled = paused || (!S.openStatus().open && !cfg.permitirPedidoCerrado);
    }
    MD.pedidos.seguridad().then(function (v) { seg = v; renderSecurity(); });
    el.form.appendChild(el.summary);
    el.form.appendChild(el.notice);
    el.form.appendChild(el.flow);
    el.form.appendChild(el.error);
    el.form.appendChild(el.send);
    el.form.appendChild(h('div', { class: 'cart__tools' }, el.clear));

    function textInput(key, label, ph, ac, max) {
      const input = h('input', { class: 'input', type: 'text', id: 'f-' + key, placeholder: ph, autocomplete: ac, maxlength: max });
      input.value = co[key];
      input.addEventListener('input', function () { co[key] = input.value; S.saveCheckout(); input.classList.remove('input--bad'); });
      return { input: input, wrap: field(label, input) };
    }
    function field(label, control) {
      return h('label', { class: 'field' }, h('span', { class: 'field__label', text: label }), control);
    }

    // ---- lógica ----
    function renderItems() {
      U.clear(el.items);
      const has = S.cart.length > 0;
      el.empty.hidden = has;
      el.form.hidden = !has;
      el.items.hidden = !has;
      S.cart.forEach(function (it) {
        const li = S.lineInfo(it);
        if (!li) return;
        el.items.appendChild(h('div', { class: 'line' + (li.prod.agotado ? ' line--sold' : '') },
          h('div', { class: 'line__main' },
            h('div', { class: 'line__name', text: li.title }),
            li.prod.agotado ? h('div', { class: 'line__warn', text: 'Este producto se agotó. Quítalo para continuar.' }) : null,
            li.groups.map(function (g) {
              return h('div', { class: 'line__opt', text: g.titulo + ': ' + g.items.map(function (x) { return x.nombre + (x.precio ? ' (+' + U.money(x.precio) + ')' : ''); }).join(', ') });
            }),
            it.notes ? h('div', { class: 'line__opt line__opt--note', text: 'Nota: ' + it.notes }) : null,
            h('div', { class: 'line__actions' },
              h('button', { class: 'link-btn', type: 'button', text: 'Editar', onClick: function () { MD.menuUI.openProduct(it.id, { editKey: it.key }); } }),
              h('button', { class: 'link-btn link-btn--danger', type: 'button', text: 'Quitar', onClick: function () { S.removeLine(it.key); } })
            )
          ),
          h('div', { class: 'line__side' },
            h('div', { class: 'line__total num', text: U.money(li.total) }),
            h('div', { class: 'qty qty--sm', role: 'group', 'aria-label': 'Cantidad de ' + li.prod.nombre },
              h('button', { class: 'qty__btn', type: 'button', 'aria-label': 'Quitar uno', onClick: function () { S.setQty(it.key, it.qty - 1); } }, U.icon('minus')),
              h('output', { class: 'qty__val num', text: String(it.qty) }),
              h('button', { class: 'qty__btn', type: 'button', 'aria-label': 'Agregar uno', onClick: function () { S.setQty(it.key, it.qty + 1); } }, U.icon('plus'))
            )
          )
        ));
      });
    }

    function renderPays() {
      const list = S.enabledPayments(co.modo);
      if (list.map(function (p) { return p.id; }).indexOf(co.pago) < 0) co.pago = list.length ? list[0].id : '';
      U.clear(el.pays);
      list.forEach(function (p) {
        const input = h('input', { type: 'radio', name: 'pago', value: p.id });
        input.checked = co.pago === p.id;
        input.addEventListener('change', function () { co.pago = p.id; S.saveCheckout(); renderPayDetail(); renderSummary(); renderFlow(); });
        el.pays.appendChild(h('label', { class: 'choice' }, input, h('span', { class: 'choice__label', text: p.nombre })));
      });
      renderPayDetail();
    }

    function renderPayDetail() {
      U.clear(el.payDetail);
      const pg = cfg.pagos;
      if (co.pago === 'efectivo') {
        el.payDetail.appendChild(field('¿Con cuánto vas a pagar? (para calcular tu cambio)', el.cashInput));
        el.payDetail.appendChild(el.cashChips);
        el.payDetail.appendChild(el.cashHelp);
        renderCashHelp();
      } else if (co.pago === 'transferencia' && pg.transferencia && !pg.transferencia.clabe) {
        el.payDetail.appendChild(h('p', { class: 'muted', text: 'Al confirmar te abrimos WhatsApp: ahí te compartimos los datos para transferir y nos envías tu comprobante.' }));
      } else if (co.pago === 'transferencia' && pg.transferencia) {
        el.payDetail.appendChild(bankBox('Al confirmar te abrimos WhatsApp para que nos envíes tu comprobante.'));
      } else if (co.pago === 'tarjeta' && pg.tarjeta) {
        el.payDetail.appendChild(h('p', { class: 'muted', text: pg.tarjeta.nota || 'Pagas con tarjeta en la terminal del local.' }));
      }
    }

    function renderCashHelp() {
      const t = S.totals(), paid = co.efectivo === '' ? NaN : U.num(co.efectivo, NaN);
      U.clear(el.cashChips);
      el.cashChips.appendChild(h('button', { class: 'chip' + (co.efectivo === '' ? ' chip--on' : ''), type: 'button', text: 'Pago exacto', onClick: function () { co.efectivo = ''; el.cashInput.value = ''; S.saveCheckout(); renderCashHelp(); renderSummary(); } }));
      let shown = 0;
      [50, 100, 200, 500, 1000].forEach(function (b) {
        if (b >= t.total && shown < 3) {
          shown++;
          el.cashChips.appendChild(h('button', { class: 'chip' + (paid === b ? ' chip--on' : ''), type: 'button', text: U.money(b), onClick: function () { co.efectivo = String(b); el.cashInput.value = String(b); S.saveCheckout(); renderCashHelp(); renderSummary(); } }));
        }
      });
      el.cashHelp.className = 'cash-help';
      if (!isFinite(paid)) { el.cashHelp.textContent = 'Sin monto: avisaremos que pagas exacto.'; }
      else if (paid < t.total && !t.porConfirmar) { el.cashHelp.textContent = 'Te faltan ' + U.money(t.total - paid) + ' para cubrir el total.'; el.cashHelp.classList.add('cash-help--bad'); }
      else if (t.porConfirmar) { el.cashHelp.textContent = 'Pagas con ' + U.money(paid) + '. Te confirmamos por WhatsApp el total con envío y tu cambio.'; el.cashHelp.classList.add('cash-help--ok'); }
      else { el.cashHelp.textContent = 'Tu cambio será de ' + U.money(paid - t.total) + '.'; el.cashHelp.classList.add('cash-help--ok'); }
    }

    function row(dt, dd, cls) { return [h('dt', { class: cls || '', text: dt }), h('dd', { class: cls || '', text: dd })]; }

    function renderSummary() {
      const t = S.totals();
      U.clear(el.summary);
      el.summary.appendChild(h('div', { class: 'summary__row' }, row('Subtotal', U.money(t.subtotal))));
      if (co.modo === 'domicilio') {
        el.summary.appendChild(h('div', { class: 'summary__row' }, row('Envío', t.porConfirmar ? 'Por confirmar' : t.zone ? (t.gratis ? '¡Gratis!' : U.money(t.envio)) : 'Elige tu zona')));
        if (t.zone && !t.gratis && U.num(t.zone.gratisDesde) > 0) {
          el.summary.appendChild(h('p', { class: 'summary__hint', text: 'Envío gratis desde ' + U.money(t.zone.gratisDesde) + ' (te faltan ' + U.money(Math.max(0, t.zone.gratisDesde - t.subtotal)) + ').' }));
        }
      }
      el.summary.appendChild(h('div', { class: 'summary__row summary__row--total' }, row(t.porConfirmar ? 'Total (sin envío)' : 'Total', U.money(t.total))));

      const st = S.openStatus(), msgs = [];
      if (!st.open) msgs.push(cfg.permitirPedidoCerrado ? 'Ahora estamos cerrados. Puedes enviar tu pedido y lo atenderemos en cuanto abramos.' : 'Ahora estamos cerrados, no se pueden enviar pedidos. ' + st.text + '.');
      if (co.modo === 'domicilio' && t.zone && t.minimo > 0 && t.subtotal < t.minimo) msgs.push('El pedido mínimo para esta zona es ' + U.money(t.minimo) + '.');
      el.notice.hidden = !msgs.length;
      el.notice.textContent = msgs.join(' ');
      el.send.disabled = (!st.open && !cfg.permitirPedidoCerrado) || !!(seg && seg.pedidosActivos === false);
      if (co.pago === 'efectivo') renderCashHelp();
    }

    function onModeChange() {
      S.saveCheckout();
      el.domBox.hidden = co.modo !== 'domicilio';
      renderPays();
      renderSummary();
      renderFlow();
    }

    /** Explica qué pasará al confirmar (cocina directa o confirmación por WhatsApp). */
    function renderFlow() {
      U.clear(el.flow);
      const wa = S.needsWhatsapp({ entrega: co.modo, pago: co.pago });
      const why = [];
      if (co.modo === 'domicilio') why.push('tu ubicación');
      if (co.pago === 'transferencia') why.push('tu comprobante de transferencia');
      el.flow.className = 'flow-note' + (wa ? ' flow-note--wa' : '');
      el.flow.appendChild(U.icon(wa ? 'chat' : 'check'));
      el.flow.appendChild(h('p', { text: wa
        ? 'Tu pedido entra al sistema con folio y después te abrimos WhatsApp para confirmar ' + why.join(' y ') + '.'
        : 'Tu pedido entra directo a cocina con folio. No necesitas enviar mensaje.' }));
      el.send.className = 'btn btn--block btn--send ' + (wa ? 'btn--wa' : 'btn--primary');
      el.send.textContent = wa ? 'Confirmar y enviar por WhatsApp' : 'Confirmar pedido';
      if (el.claveWrap) renderSecurity();
    }

    function showError(fieldKey, msg) {
      el.error.textContent = msg;
      el.error.hidden = false;
      const target = { clave: el.clave, nombre: el.nombre.input, telefono: el.telefono.input, calle: el.calle.input, zona: el.zona, efectivo: el.cashInput }[fieldKey];
      if (target) { target.classList.add('input--bad'); target.focus({ preventScroll: true }); target.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      else el.error.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }

    let sending = false;
    function send() {
      if (sending) return;
      el.error.hidden = true;
      [el.clave, el.nombre.input, el.telefono.input, el.calle.input, el.zona, el.cashInput].forEach(function (i) { i.classList.remove('input--bad'); });
      const unavailable = S.cart.filter(function (it) { const p = S.getProduct(it.id); return !p || p.agotado; })[0];
      if (unavailable) { showError('items', 'Hay productos agotados en tu pedido. Quítalos para continuar.'); return; }
      const errs = S.validateCheckout();
      if (errs.length) { showError(errs[0].field, errs[0].msg); return; }
      if (!S.openStatus().open && !cfg.permitirPedidoCerrado) { showError('items', 'Estamos cerrados en este momento.'); return; }
      // Un pedido por minuto desde el mismo teléfono (evita pedidos repetidos o de broma).
      const last = U.storage.get('ultimoEnvio', 0);
      if (typeof last === 'number' && Date.now() - last < 60000) {
        showError('items', 'Acabas de enviar un pedido. Espera ' + Math.ceil((60000 - (Date.now() - last)) / 1000) + ' segundos para enviar otro.');
        return;
      }
      co.telefono = co.sinTelefono ? '' : S.cleanPhone(co.telefono);
      S.saveCheckout();
      const order = S.buildOrder();
      sending = true;
      const label = el.send.textContent;
      el.send.disabled = true;
      el.send.classList.add('btn--busy');
      el.send.textContent = 'Registrando tu pedido…';
      function stop(field, msg) {
        sending = false;
        el.send.disabled = false;
        el.send.classList.remove('btn--busy');
        el.send.textContent = label;
        if (msg) showError(field, msg);
      }
      MD.pedidos.seguridad(true).then(function (v) {
        seg = v; renderSecurity();
        if (seg.pedidosActivos === false) throw { field: 'items', msg: 'Por el momento no estamos recibiendo pedidos en línea. Llámanos o escríbenos por WhatsApp.' };
        if (!MD.pedidos.needsKey(seg, order.entrega, order.pago)) return order;
        if (!el.clave.value.trim()) throw { field: 'clave', msg: 'Escribe la palabra clave del día. ' + (seg.mensaje || '') };
        return MD.pedidos.hashKey(el.clave.value).then(function (hash) {
          if (hash !== seg.claveHash) throw { field: 'clave', msg: 'La palabra clave no es correcta. ' + (seg.mensaje || '') };
          order.claveHash = hash;
          return order;
        });
      }).then(function (order) {
        return MD.pedidos.create(order);
      }).then(function (res) {
        if (res.rejected) { stop('items', 'No pudimos registrar tu pedido. Revisa la palabra clave o comunícate con el negocio.'); return; }
        stop();
        U.storage.set('ultimoEnvio', Date.now());
        el.clave.value = '';
        const o = res.order;
        const wa = S.needsWhatsapp(o) || res.offline;
        const text = S.orderMessage(o), url = S.whatsappUrl(text);
        if (wa) openLink(url);
        S.clearCart();
        co.efectivo = ''; co.comentarios = ''; S.saveCheckout();
        if (cartSheet) cartSheet.close();
        showDone(o, wa, url, text, res.offline);
      }, function (e) {
        if (e && e.msg) stop(e.field, e.msg);
        else { console.error(e); stop('items', 'No pudimos registrar tu pedido. Intenta de nuevo.'); }
      });
    }

    function openLink(url) {
      const a = h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' });
      document.body.appendChild(a);
      a.click();
      a.remove();
    }

    // ---- montaje ----
    paintNoTel();
    renderItems();
    el.domBox.hidden = co.modo !== 'domicilio';
    renderPays();
    renderSummary();
    renderFlow();

    const unsub = S.onCart(function () {
      renderItems();
      renderSummary();
    });
    refreshFn = function () { renderItems(); renderSummary(); };
    cartSheet = U.openSheet({
      title: 'Tu pedido', content: root, className: 'sheet--cart',
      onClose: function () { unsub(); cartSheet = null; refreshFn = null; }
    });
  };

  /** Datos bancarios para transferencia (con botón para copiar la CLABE). */
  function bankBox(note, folio) {
    const t = S.cfg.pagos.transferencia || {};
    if (!t.clabe) return null;
    return h('div', { class: 'bank' },
      h('p', { class: 'bank__title', text: 'Datos para tu transferencia' }),
      t.banco ? h('p', null, 'Banco: ', h('strong', { text: t.banco })) : null,
      t.titular ? h('p', null, 'Nombre: ', h('strong', { text: t.titular })) : null,
      h('p', { class: 'bank__clabe' }, 'CLABE: ', h('strong', { class: 'mono num', text: t.clabe }),
        h('button', { class: 'btn btn--ghost btn--sm', type: 'button', onClick: function () { U.copy(t.clabe).then(function () { U.toast('CLABE copiada'); }); } }, 'Copiar')),
      folio ? h('p', null, 'Concepto: ', h('strong', { text: folio })) : (t.concepto ? h('p', null, 'Concepto: ', h('strong', { text: t.concepto })) : null),
      note ? h('p', { class: 'muted', text: note }) : null
    );
  }
  C.bankBox = bankBox;

  /* ------------------------------------------------------------------ */
  /* Confirmación del pedido                                             */
  /* ------------------------------------------------------------------ */
  function showDone(o, wa, url, text, offline) {
    const cfg = S.cfg;
    const why = [];
    if (o.entrega === 'domicilio') why.push('compartir tu ubicación');
    if (o.pago === 'transferencia') why.push('enviar tu comprobante de transferencia');
    const content = h('div', { class: 'done' },
      h('span', { class: 'done__icon' + (wa ? ' done__icon--wa' : '') }, U.icon(wa ? 'chat' : 'check')),
      h('p', { class: 'done__label', text: offline ? 'Folio provisional' : 'Tu folio' }),
      h('p', { class: 'done__folio num', text: o.folio }),
      h('p', { class: 'done__meta', text: o.cliente.nombre + ' · ' + o.entregaNombre + ' · ' + o.pagoNombre + ' · ' + U.money(o.total) + (o.envioPorConfirmar ? ' + envío' : '') }),
      wa ? null : h('p', { class: 'done__msg', text: 'Tu pedido ya entró a cocina. No necesitas enviar mensaje, pasa a recogerlo en el tiempo indicado' }),
      wa ? null : (cfg.tiempoRecoger ? h('p', { class: 'done__time' }, U.icon('clock'), h('span', { text: 'Tiempo estimado: ' + cfg.tiempoRecoger })) : null),
      wa ? null : (cfg.negocio.direccion ? h('p', { class: 'done__time' }, U.icon('pin'), h('span', { text: cfg.negocio.direccion })) : null),
      wa ? h('div', { class: 'done__alert', role: 'alert' },
        h('p', { class: 'done__alert-title', text: offline ? 'Sin conexión: confirma por WhatsApp' : 'Falta un paso: confirma por WhatsApp' }),
        h('p', { text: offline
          ? 'No pudimos registrar tu pedido en línea. Envíalo por WhatsApp para que la cocina lo reciba' + (why.length ? ' y aprovecha para ' + why.join(' y ') : '') + '.'
          : 'Tu pedido ya está registrado. Para continuar necesitamos que por WhatsApp nos ayudes a ' + why.join(' y ') + '. Abrimos el chat con tu pedido y folio listos: solo presiona «Enviar».' })
      ) : null,
      o.pago === 'transferencia' ? bankBox('Transfiere el total y envíanos tu comprobante por WhatsApp para preparar tu pedido.', o.folio + ' · ' + o.cliente.nombre) : null,
      wa ? h('a', { class: 'btn btn--wa btn--block', href: url, target: '_blank', rel: 'noopener noreferrer' }, U.icon('chat'), h('span', { text: o.pago === 'transferencia' ? 'Enviar comprobante por WhatsApp' : 'Abrir WhatsApp con mi pedido' })) : null,
      wa ? h('button', { class: 'link-btn', type: 'button', text: 'Copiar pedido', onClick: function () { U.copy(text).then(function () { U.toast('Pedido copiado'); }); } }) : null,
      !wa ? h('a', { class: 'btn btn--ghost btn--block btn--secondary-wa', href: url, target: '_blank', rel: 'noopener noreferrer' }, U.icon('chat'), h('span', { text: 'Enviar copia por WhatsApp (opcional)' })) : null,
      h('button', { class: 'btn btn--primary btn--block', type: 'button', text: 'Listo', onClick: function () { sheet.close(); } })
    );
    const sheet = U.openSheet({ title: offline ? 'Pedido guardado' : 'Pedido recibido', content: content, className: 'sheet--small sheet--done' });
  }
})();
