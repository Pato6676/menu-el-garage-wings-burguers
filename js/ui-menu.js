/* El Garage · ui-menu.js — portada, buscador, categorías, tarjetas inteligentes y personalización */
(function () {
  'use strict';
  const MD = (window.MD = window.MD || {});
  const U = MD.util, S = MD.store, h = U.h;
  const M = (MD.menuUI = {});

  const ui = { query: '', tag: '' };
  let refs = {};
  let spyHandler = null;
  let revealObserver = null;
  const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const TAG_CLASS = { 'mas pedido': 'tag--hot' };

  M.tagBadge = function (t) {
    return h('span', { class: 'tag ' + (TAG_CLASS[U.norm(t)] || ''), text: t });
  };

  /** Foto real del platillo. Sin foto (o si falla) devuelve null / se retira sola: nunca hay relleno. */
  M.media = function (prod, cls, onFail) {
    const src = U.safeUrl(prod.img);
    if (!src) return null;
    const wrap = h('span', { class: 'media ' + (cls || '') });
    const img = h('img', { src: src, alt: prod.nombre, loading: 'lazy', decoding: 'async' });
    img.addEventListener('error', function () { wrap.remove(); if (onFail) onFail(); }, { once: true });
    img.addEventListener('load', function () { wrap.classList.add('media--ready'); }, { once: true });
    wrap.appendChild(img);
    return wrap;
  };

  function isImageRef(v) { return typeof v === 'string' && U.safeUrl(v) && (/\.(png|jpe?g|webp|svg|gif|avif)(\?.*)?$/i.test(v) || /^https?:\/\//i.test(v)); }

  function mapsUrl(n) {
    if (U.safeUrl(n.mapaUrl)) return n.mapaUrl;
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(n.direccion || n.nombre || '');
  }

  function shortSize(name) { return String(name).replace(/\bpiezas\b/gi, 'pz').replace(/\bcon papas\b/i, '+ papas'); }

  /* ------------------------------------------------------------------ */
  /* Entrada suave al hacer scroll (IntersectionObserver)                 */
  /* ------------------------------------------------------------------ */
  function reveal(nodes) {
    if (reduceMotion || !('IntersectionObserver' in window)) return;
    if (!revealObserver) {
      revealObserver = new IntersectionObserver(function (entries) {
        let i = 0;
        entries.forEach(function (e) {
          if (!e.isIntersecting) return;
          const el = e.target;
          el.style.setProperty('--d', Math.min(i++, 6) * 55 + 'ms');
          el.classList.add('is-in');
          revealObserver.unobserve(el);
        });
      }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    }
    nodes.forEach(function (el) { el.classList.add('reveal'); revealObserver.observe(el); });
  }

  /* ------------------------------------------------------------------ */
  /* Tema                                                                */
  /* ------------------------------------------------------------------ */
  M.applyTheme = function () {
    const c = S.cfg, t = c.tema, root = document.documentElement.style;
    const map = { primario: '--c-primary', secundario: '--c-secondary', acento: '--c-accent', fondo: '--c-bg', superficie: '--c-surface', texto: '--c-text' };
    Object.keys(map).forEach(function (k) { if (U.isHexColor(t[k])) root.setProperty(map[k], t[k].trim()); });
    if (U.isHexColor(t.primario)) root.setProperty('--c-on-primary', U.luminance(t.primario) > 0.5 ? '#111111' : '#ffffff');
    document.documentElement.classList.toggle('theme-dark', !!c.oscuro);
    const n = c.negocio.nombre || 'Menú digital';
    document.title = n + ' · Menú y pedidos por WhatsApp';
    const meta = document.querySelector('meta[name="theme-color"]');
    const metaColor = c.oscuro ? t.fondo : t.primario;
    if (meta && U.isHexColor(metaColor)) meta.setAttribute('content', metaColor);
  };

  /* ------------------------------------------------------------------ */
  /* Estructura principal                                                */
  /* ------------------------------------------------------------------ */
  M.mount = function (root) {
    const n = S.cfg.negocio;
    U.clear(root);

    // --- portada ---
    const hasLogoImg = isImageRef(n.logo);
    const hero = h('header', { class: 'hero' });
    refs.status = h('button', { class: 'status', type: 'button', 'aria-label': 'Ver horarios' });
    refs.status.addEventListener('click', M.openInfo);
    hero.appendChild(h('div', { class: 'hero__inner container' },
      hasLogoImg ? h('div', { class: 'hero__logo' }, h('img', { class: 'hero__logo-img', src: n.logo, alt: n.nombre || 'Logo', width: 640, height: 380, decoding: 'async', fetchpriority: 'high' })) : null,
      h('h1', { class: 'hero__name' + (hasLogoImg ? ' sr-only' : ''), text: n.nombre || 'Mi negocio' }),
      n.eslogan ? h('p', { class: 'hero__tagline', text: n.eslogan }) : null,
      h('div', { class: 'hero__row' },
        refs.status,
        h('button', { class: 'pill pill--ghost', type: 'button', onClick: M.openInfo }, U.icon('info'), h('span', { text: 'Horario, pagos y entrega' }))
      ),
      h('div', { class: 'hero__meta' },
        S.cfg.textoHorario ? h('p', { class: 'meta' }, U.icon('clock'), h('span', { text: S.cfg.textoHorario })) : null,
        n.direccion ? h('p', { class: 'meta' }, U.icon('pin'), h('a', { href: mapsUrl(n), target: '_blank', rel: 'noopener noreferrer', text: n.direccion })) : null
      )
    ));
    root.appendChild(hero);

    // --- buscador + filtros ---
    refs.search = h('input', { class: 'search__input', type: 'search', placeholder: 'Buscar platillo o bebida', 'aria-label': 'Buscar en el menú', autocomplete: 'off', enterkeyhint: 'search', maxlength: 60 });
    refs.search.addEventListener('input', U.debounce(function () { ui.query = refs.search.value; M.renderSections(); }, 120));
    refs.chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Filtros rápidos' });
    root.appendChild(h('div', { class: 'toolbar container' },
      h('label', { class: 'search' }, h('span', { class: 'search__icon' }, U.icon('search')), refs.search),
      refs.chips
    ));

    // --- favoritos con foto ---
    refs.featured = h('section', { class: 'featured', 'aria-labelledby': 'featured-h' });
    root.appendChild(refs.featured);

    // --- barra de categorías (fija) ---
    refs.catbar = h('nav', { class: 'catbar', 'aria-label': 'Categorías' });
    refs.cattrack = h('div', { class: 'catbar__track container' });
    refs.catbar.appendChild(refs.cattrack);
    root.appendChild(refs.catbar);

    // --- secciones ---
    refs.sections = h('main', { class: 'menu container', id: 'menu' });
    root.appendChild(refs.sections);

    // --- pie ---
    root.appendChild(h('footer', { class: 'footer container' },
      hasLogoImg ? h('img', { class: 'footer__logo', src: n.logo, alt: '', loading: 'lazy' }) : null,
      n.direccion ? h('p', { class: 'meta' }, U.icon('pin'), h('a', { href: mapsUrl(n), target: '_blank', rel: 'noopener noreferrer', text: n.direccion })) : null,
      S.cfg.textoHorario ? h('p', { class: 'meta' }, U.icon('clock'), h('span', { text: S.cfg.textoHorario })) : null,
      h('p', { class: 'footer__small' }, 'Precios en pesos mexicanos (MXN). Imágenes ilustrativas.'),
      h('div', { class: 'footer__row' },
        h('button', { class: 'link-btn link-btn--quiet', type: 'button', onClick: function () { MD.ownerUI.open(); }, text: 'Acceso dueño' })
      ),
      h('a', { class: 'credit', href: 'https://pato6676.github.io/portafolio-agencia-digital/', target: '_blank', rel: 'noopener', 'aria-label': 'Menú digital creado por Vldz Estudio. Ver portafolio' },
        h('span', { class: 'credit__label', text: 'Menú digital creado por' }),
        h('span', { class: 'credit__plate' }, h('img', { class: 'credit__logo', src: 'img/vldz-estudio.svg', alt: 'Vldz Estudio', width: 112, height: 103, loading: 'lazy' })),
        h('span', { class: 'credit__cta' }, 'Conoce nuestro trabajo', U.icon('arrow'))
      )
    ));

    M.renderChips();
    M.renderSections();
    M.updateStatus();
    setInterval(M.updateStatus, 60000);
    window.removeEventListener('scroll', spyHandler);
    let ticking = false;
    spyHandler = function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () { ticking = false; spy(); });
    };
    window.addEventListener('scroll', spyHandler, { passive: true });
  };

  M.updateStatus = function () {
    if (!refs.status) return;
    const st = S.openStatus();
    refs.status.className = 'status ' + (st.open ? 'status--open' : 'status--closed');
    U.clear(refs.status);
    refs.status.appendChild(h('span', { class: 'status__dot', 'aria-hidden': 'true' }));
    refs.status.appendChild(document.createTextNode(st.text));
  };

  M.renderChips = function () {
    U.clear(refs.chips);
    const present = {};
    S.menu.productos.forEach(function (p) { p.etiquetas.forEach(function (t) { present[t] = true; }); });
    const order = S.cfg.etiquetas.filter(function (t) { return present[t]; });
    Object.keys(present).forEach(function (t) { if (order.indexOf(t) < 0) order.push(t); });
    if (ui.tag && order.indexOf(ui.tag) < 0) ui.tag = '';
    const mk = function (label, value) {
      const on = ui.tag === value;
      return h('button', {
        class: 'chip' + (on ? ' chip--on' : ''), type: 'button', 'aria-pressed': on ? 'true' : 'false', text: label,
        onClick: function () { ui.tag = value; M.renderChips(); M.renderSections(); }
      });
    };
    refs.chips.appendChild(mk('Todo', ''));
    order.forEach(function (t) { refs.chips.appendChild(mk(t, t)); });
  };

  function visibleProducts() {
    const q = U.norm(ui.query);
    return S.menu.productos.filter(function (p) {
      if (ui.tag && p.etiquetas.indexOf(ui.tag) < 0) return false;
      if (!q) return true;
      const cat = S.menu.categorias.filter(function (c) { return c.id === p.cat; })[0];
      const hay = U.norm(p.nombre + ' ' + p.desc + ' ' + p.etiquetas.join(' ') + ' ' + (cat ? cat.nombre : ''));
      return q.split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
    });
  }

  function priceLabel(p) {
    const pi = S.priceInfo(p);
    return (pi.desde ? 'Desde ' : '') + U.money(pi.min);
  }

  function renderFeatured() {
    if (!refs.featured) return;
    U.clear(refs.featured);
    const list = S.menu.productos.filter(function (p) { return p.destacado && U.safeUrl(p.img); });
    refs.featured.hidden = !list.length || !!ui.query || !!ui.tag;
    if (refs.featured.hidden) return;
    refs.featured.appendChild(h('div', { class: 'section-head container' },
      h('h2', { class: 'section-head__title', id: 'featured-h', text: 'Los favoritos de la casa' }),
      h('span', { class: 'section-head__count', text: list.length + ' platillos' })
    ));
    const track = h('div', { class: 'featured__track' }, list.map(function (p) {
      const fc = h('button', { class: 'fcard' + (p.agotado ? ' fcard--sold' : ''), type: 'button', 'aria-label': p.nombre + ', ' + priceLabel(p) + (p.agotado ? ', agotado' : ''), onClick: function () { M.openProduct(p.id); } });
      const media = M.media(p, 'fcard__media', function () { fc.remove(); });
      fc.appendChild(media);
      if (p.agotado) fc.appendChild(h('span', { class: 'badge-sold', text: 'Agotado hoy' }));
      fc.appendChild(h('span', { class: 'fcard__body' },
        h('span', { class: 'fcard__name', text: p.nombre }),
        h('span', { class: 'fcard__price num', text: priceLabel(p) })
      ));
      return fc;
    }));
    refs.featured.appendChild(track);
  }

  M.renderSections = function () {
    renderFeatured();
    const prods = visibleProducts();
    U.clear(refs.sections);
    U.clear(refs.cattrack);
    let shown = 0;
    const cards = [];
    S.menu.categorias.forEach(function (c) {
      const list = prods.filter(function (p) { return p.cat === c.id; });
      if (!list.length) return;
      shown++;
      const avail = list.filter(function (p) { return !p.agotado; }).length;
      const listCards = list.map(card);
      Array.prototype.push.apply(cards, listCards);
      const sec = h('section', { class: 'cat', id: 'cat-' + c.id, 'aria-labelledby': 'cat-h-' + c.id, dataset: { cat: c.id } },
        h('div', { class: 'section-head' },
          h('h2', { class: 'section-head__title cat__title', id: 'cat-h-' + c.id, text: c.nombre }),
          h('span', { class: 'section-head__count', text: avail === list.length ? list.length + (list.length === 1 ? ' platillo' : ' platillos') : avail + ' de ' + list.length + ' disponibles' })
        ),
        h('div', { class: 'grid' }, listCards)
      );
      refs.sections.appendChild(sec);
      const tab = h('button', { class: 'cattab', type: 'button', dataset: { cat: c.id }, text: c.nombre, onClick: function () {
        const top = sec.getBoundingClientRect().top + window.scrollY - (refs.catbar.offsetHeight || 52) - 6;
        window.scrollTo({ top: top, behavior: reduceMotion ? 'auto' : 'smooth' });
        refs._active = c.id;
        setActiveTab(c.id);
      } });
      refs.cattrack.appendChild(tab);
    });
    refs.catbar.hidden = shown === 0;
    if (!shown) {
      refs.sections.appendChild(h('div', { class: 'empty' },
        h('span', { class: 'empty__icon' }, U.icon('search')),
        h('p', { text: ui.query ? 'No encontramos platillos con «' + ui.query.trim() + '».' : 'No hay platillos con este filtro.' }),
        h('button', { class: 'btn btn--ghost', type: 'button', text: 'Ver todo el menú', onClick: function () {
          ui.query = ''; ui.tag = ''; refs.search.value = ''; M.renderChips(); M.renderSections();
        } })
      ));
    }
    reveal(cards);
    spy();
  };

  function setActiveTab(id) {
    const tabs = refs.cattrack.querySelectorAll('.cattab');
    let active = null;
    tabs.forEach(function (t) {
      const on = t.dataset.cat === id;
      t.classList.toggle('cattab--on', on);
      if (on) { t.setAttribute('aria-current', 'true'); active = t; } else t.removeAttribute('aria-current');
    });
    if (active) {
      const bar = refs.catbar, left = active.offsetLeft - (bar.clientWidth - active.offsetWidth) / 2;
      bar.scrollTo({ left: left, behavior: reduceMotion ? 'auto' : 'smooth' });
    }
  }

  function spy() {
    if (!refs.sections) return;
    const secs = refs.sections.querySelectorAll('.cat');
    if (!secs.length) return;
    const barH = refs.catbar.offsetHeight || 52;
    let current = secs[0].dataset.cat;
    secs.forEach(function (s) { if (s.getBoundingClientRect().top <= barH + 40) current = s.dataset.cat; });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) current = secs[secs.length - 1].dataset.cat;
    refs.catbar.classList.toggle('catbar--stuck', refs.catbar.getBoundingClientRect().top <= 0);
    if (refs._active !== current) { refs._active = current; setActiveTab(current); }
  }

  /* ------------------------------------------------------------------ */
  /* Tarjeta inteligente: con foto real o editorial de solo texto         */
  /* ------------------------------------------------------------------ */
  function quickAdd(p, btn) {
    U.press(btn);
    if (S.needsOptions(p)) { M.openProduct(p.id); return; }
    if (S.addToCart(p.id, {}, '', 1)) U.toast('Agregado a tu orden');
  }

  function card(p) {
    const sold = p.agotado;
    const pi = S.priceInfo(p);
    const el = h('article', { class: 'card' + (sold ? ' card--sold' : '') });
    const open = function () { M.openProduct(p.id); };
    const media = M.media(p, 'card__thumb', function () { el.classList.remove('card--photo'); el.classList.add('card--text'); });
    el.classList.add(media ? 'card--photo' : 'card--text');
    const main = h('button', { class: 'card__main', type: 'button', 'aria-label': p.nombre + ', ' + priceLabel(p) + (sold ? ', agotado' : ''), onClick: open },
      h('span', { class: 'card__text' },
        h('span', { class: 'card__name', text: p.nombre }),
        p.desc ? h('span', { class: 'card__desc', text: p.desc }) : null,
        p.etiquetas.length ? h('span', { class: 'card__tags' }, p.etiquetas.map(M.tagBadge)) : null
      ),
      media
    );
    const price = pi.variants.length > 1
      ? h('span', { class: 'card__sizes' }, pi.variants.map(function (v) {
          return h('span', { class: 'size' }, h('span', { class: 'size__n', text: shortSize(v.nombre) }), h('span', { class: 'size__p num', text: U.money(v.precio) }));
        }))
      : h('span', { class: 'card__price num', text: priceLabel(p) });
    const foot = h('div', { class: 'card__foot', onClick: function (e) { if (e.target === foot || foot.firstChild.contains(e.target)) open(); } }, price);
    if (sold) foot.appendChild(h('span', { class: 'badge-sold', text: 'Agotado hoy' }));
    else {
      const add = h('button', { class: 'card__add', type: 'button', 'aria-label': 'Agregar ' + p.nombre }, U.icon('plus'));
      add.addEventListener('click', function (e) { e.stopPropagation(); quickAdd(p, add); });
      foot.appendChild(add);
    }
    el.appendChild(main);
    el.appendChild(foot);
    return el;
  }

  /* ------------------------------------------------------------------ */
  /* Personalización del producto                                        */
  /* ------------------------------------------------------------------ */
  /** opts.editKey: clave de la línea del carrito que se está editando */
  M.openProduct = function (prodId, opts) {
    opts = opts || {};
    const prod = S.getProduct(prodId);
    if (!prod) return;
    const existing = opts.editKey ? S.cart.filter(function (i) { return i.key === opts.editKey; })[0] : null;
    const sel = {};
    prod.opciones.forEach(function (g) { sel[g.id] = existing && existing.sel[g.id] ? existing.sel[g.id].slice() : []; });
    let qty = existing ? existing.qty : 1;
    let sheet;

    const addBtn = h('button', { class: 'btn btn--primary btn--block num', type: 'button' });
    const qtyVal = h('output', { class: 'qty__val', 'aria-live': 'polite', text: String(qty) });
    const errBox = h('p', { class: 'form-error', role: 'alert', hidden: true });
    const notes = h('textarea', { class: 'input', rows: 2, maxlength: 200, placeholder: prod.cat === 'bebidas' ? 'Ej. sabor que prefieres…' : 'Ej. sin cebolla, salsa aparte, mitad BBQ y mitad Buffalo…', 'aria-label': 'Instrucciones especiales' });
    notes.value = existing ? existing.notes : '';

    function refreshBtn() {
      const unit = S.unitPrice(prod, sel);
      addBtn.textContent = (existing ? 'Guardar cambios' : 'Agregar al pedido') + ' · ' + U.money(unit * qty);
      qtyVal.textContent = String(qty);
    }

    const groups = prod.opciones.map(function (g) {
      const err = h('p', { class: 'opt__err', hidden: true });
      const inputs = [];
      const isVar = g.tipo === 'variante';
      const legendHint = g.tipo === 'multiple' ? (g.requerido ? 'Obligatorio · hasta ' + g.max : 'Opcional · hasta ' + g.max) : (g.requerido ? 'Obligatorio' : 'Opcional');
      const list = h('div', { class: 'opt__list' }, g.items.map(function (it, idx) {
        const input = h('input', { type: g.tipo === 'multiple' ? 'checkbox' : 'radio', name: 'opt-' + g.id, value: it.nombre });
        if (isVar && !existing && g.items.length === 1) sel[g.id] = [it.nombre];
        input.checked = sel[g.id].indexOf(it.nombre) >= 0;
        input.dataset.was = input.checked ? '1' : '0';
        inputs.push(input);
        input.addEventListener('click', function () {
          if (g.tipo === 'multiple') {
            const now = inputs.filter(function (i) { return i.checked; });
            if (now.length > g.max) { input.checked = false; err.textContent = 'Máximo ' + g.max + ' opciones.'; err.hidden = false; return; }
          } else if (!g.requerido && input.dataset.was === '1') {
            input.checked = false; // permite deseleccionar un radio opcional
          }
          err.hidden = true;
          errBox.hidden = true;
          inputs.forEach(function (i) { i.dataset.was = i.checked ? '1' : '0'; });
          sel[g.id] = inputs.filter(function (i) { return i.checked; }).map(function (i) { return i.value; });
          refreshBtn();
        });
        return h('label', { class: 'opt__item' },
          input,
          h('span', { class: 'opt__name', text: it.nombre }),
          isVar ? h('span', { class: 'opt__price opt__price--abs num', text: U.money(it.precio) }) :
            it.precio ? h('span', { class: 'opt__price num', text: '+' + U.money(it.precio) }) : null
        );
      }));
      return h('fieldset', { class: 'opt', dataset: { group: g.id } },
        h('legend', { class: 'opt__title' }, g.titulo, h('small', { class: 'opt__hint' + (g.requerido ? ' opt__hint--req' : ''), text: legendHint })),
        list, err
      );
    });

    addBtn.addEventListener('click', function () {
      const msg = S.validateSelection(prod, sel);
      if (msg) {
        errBox.textContent = msg; errBox.hidden = false;
        const bad = prod.opciones.filter(function (g) { return (g.requerido && !sel[g.id].length) || sel[g.id].length > g.max; })[0];
        const fs = bad && sheet.el.querySelector('[data-group="' + bad.id + '"]');
        if (fs) fs.scrollIntoView({ block: 'center', behavior: 'smooth' });
        return;
      }
      let ok;
      if (existing) ok = S.replaceCartLine(existing.key, prod.id, sel, notes.value, qty);
      else ok = S.addToCart(prod.id, sel, notes.value, qty);
      if (!ok) { U.toast('No se pudo agregar este producto.', 'error'); return; }
      U.press(addBtn);
      sheet.close();
      U.toast(existing ? 'Orden actualizada' : 'Agregado a tu orden');
    });

    const dec = h('button', { class: 'qty__btn', type: 'button', 'aria-label': 'Quitar uno', onClick: function () { qty = Math.max(1, qty - 1); U.press(dec); refreshBtn(); } }, U.icon('minus'));
    const inc = h('button', { class: 'qty__btn', type: 'button', 'aria-label': 'Agregar uno', onClick: function () { qty = Math.min(99, qty + 1); U.press(inc); refreshBtn(); } }, U.icon('plus'));

    const content = h('div', { class: 'pform' },
      M.media(prod, 'pform__media'),
      h('div', { class: 'pform__info' },
        prod.etiquetas.length ? h('div', { class: 'card__tags' }, prod.etiquetas.map(M.tagBadge)) : null,
        prod.desc ? h('p', { class: 'pform__desc', text: prod.desc }) : null,
        (function () { const pi = S.priceInfo(prod); return h('p', { class: 'pform__base num' }, pi.desde ? 'Desde ' : '', h('strong', { text: U.money(pi.min) })); })(),
        prod.agotado ? h('p', { class: 'notice', text: 'Este platillo está agotado por hoy.' }) : null
      ),
      groups,
      h('label', { class: 'field' }, h('span', { class: 'field__label', text: 'Instrucciones especiales (opcional)' }), notes),
      errBox,
      h('div', { class: 'pform__footer' },
        h('div', { class: 'qty', role: 'group', 'aria-label': 'Cantidad' }, dec, qtyVal, inc),
        addBtn
      )
    );
    sheet = U.openSheet({ title: prod.nombre, content: content, className: 'sheet--product' });
    refreshBtn();
    if (prod.agotado) { addBtn.disabled = true; addBtn.textContent = 'Agotado hoy'; }
  };

  /* ------------------------------------------------------------------ */
  /* Información: horarios, pagos, entrega                                */
  /* ------------------------------------------------------------------ */
  M.openInfo = function () {
    const c = S.cfg, n = c.negocio, st = S.openStatus();
    const rows = S.scheduleRows().map(function (r) {
      return h('tr', { class: r.today ? 'is-today' : '' }, h('th', { scope: 'row', text: r.name }), h('td', { class: 'num', text: r.text }));
    });
    const pay = [];
    if (c.pagos.efectivo && c.pagos.efectivo.activo) pay.push(c.pagos.efectivo.nombre || 'Efectivo');
    if (c.pagos.transferencia && c.pagos.transferencia.activo) pay.push((c.pagos.transferencia.nombre || 'Transferencia') + (c.pagos.transferencia.clabe ? '' : ' (datos por WhatsApp)'));
    if (c.pagos.tarjeta && c.pagos.tarjeta.activo) pay.push(c.pagos.tarjeta.nombre || 'Tarjeta');
    const hasDom = c.modalidades.some(function (m) { return m.id === 'domicilio'; });
    const content = h('div', { class: 'info' },
      h('p', { class: 'status ' + (st.open ? 'status--open' : 'status--closed') }, h('span', { class: 'status__dot', 'aria-hidden': 'true' }), st.text),
      n.descripcion ? h('p', { class: 'muted', text: n.descripcion }) : null,
      h('h3', { class: 'info__h', text: 'Horario' }),
      h('table', { class: 'schedule' }, h('tbody', null, rows)),
      h('h3', { class: 'info__h', text: 'Formas de pago' }),
      h('ul', { class: 'plain-list' }, pay.map(function (p) { return h('li', { text: p }); })),
      c.pagos.tarjeta && c.pagos.tarjeta.activo && c.pagos.tarjeta.nota ? h('p', { class: 'muted', text: c.pagos.tarjeta.nota }) : null,
      h('h3', { class: 'info__h', text: 'Formas de entrega' }),
      h('ul', { class: 'plain-list' }, c.modalidades.map(function (m) { return h('li', { text: m.nombre }); })),
      hasDom && !c.zonasEnvio.length ? h('p', { class: 'muted', text: 'El costo de envío a domicilio se confirma por WhatsApp según tu ubicación.' }) : null,
      hasDom && c.zonasEnvio.length ? [
        h('h3', { class: 'info__h', text: 'Envío a domicilio' }),
        h('ul', { class: 'plain-list' }, c.zonasEnvio.map(function (z) {
          const extra = [];
          if (U.num(z.minimo) > 0) extra.push('mínimo ' + U.money(z.minimo));
          if (U.num(z.gratisDesde) > 0) extra.push('gratis desde ' + U.money(z.gratisDesde));
          return h('li', { text: z.nombre + ' — ' + U.money(z.costo) + (extra.length ? ' (' + extra.join(', ') + ')' : '') });
        }))
      ] : null,
      n.direccion ? h('p', { class: 'meta' }, U.icon('pin'), h('a', { href: mapsUrl(n), target: '_blank', rel: 'noopener noreferrer', text: n.direccion })) : null,
      (U.safeUrl(n.instagram) || U.safeUrl(n.facebook)) ? h('p', null,
        U.safeUrl(n.instagram) ? h('a', { href: n.instagram, target: '_blank', rel: 'noopener noreferrer', text: 'Instagram' }) : null,
        U.safeUrl(n.instagram) && U.safeUrl(n.facebook) ? ' · ' : null,
        U.safeUrl(n.facebook) ? h('a', { href: n.facebook, target: '_blank', rel: 'noopener noreferrer', text: 'Facebook' }) : null
      ) : null
    );
    U.openSheet({ title: n.nombre || 'Información', content: content });
  };
})();
