/* MenuDirecto QR · app.js — arranque de la aplicación */
(function () {
  'use strict';
  const MD = (window.MD = window.MD || {});
  const U = MD.util, S = MD.store, h = U.h;

  function fatal(msg) {
    const root = document.getElementById('app');
    U.clear(root);
    root.appendChild(U.h('div', { class: 'fatal' },
      U.h('h1', { text: 'No se pudo cargar el menú' }),
      U.h('p', { text: msg })
    ));
  }

  /* Pantalla de servicio pausado (config-servicio.js: SERVICIO_ACTIVO = false) */
  function servicioPausado(sv) {
    const root = document.getElementById('app');
    U.clear(root);
    document.documentElement.classList.add('theme-dark');
    document.body.classList.add('is-paused');
    document.title = sv.titulo || 'Menú temporalmente fuera de servicio';
    const num = String(sv.whatsappProveedor || '').replace(/\D/g, '');
    const link = num ? 'https://wa.me/' + num + '?text=' + encodeURIComponent('Hola, vengo del menú digital de ' + ((window.CONFIG_MENU && window.CONFIG_MENU.negocio && window.CONFIG_MENU.negocio.nombre) || 'un negocio') + '.') : '';
    root.appendChild(h('main', { class: 'paused', role: 'main' },
      h('div', { class: 'paused__card' },
        h('div', { class: 'paused__icon' }, U.icon('pause')),
        h('h1', { class: 'paused__title', text: sv.titulo || 'Menú temporalmente fuera de servicio' }),
        h('p', { class: 'paused__msg', text: sv.mensaje || 'Menú temporalmente fuera de servicio. Por favor contacta directamente al establecimiento o a administración.' })
      ),
      link ? h('a', { class: 'paused__support', href: link, target: '_blank', rel: 'noopener noreferrer', text: 'Soporte · ' + (sv.proveedor || 'Vldz Estudio') }) : null
    ));
  }

  function registerSW() {
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      window.addEventListener('load', function () {
        const hadController = !!navigator.serviceWorker.controller;
        navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (reg) {
          reg.update();
          // Al volver a la pestaña (o reabrir la app), busca una versión nueva publicada.
          document.addEventListener('visibilitychange', function () {
            if (document.visibilityState === 'visible') reg.update().catch(function () {});
          });
        }).catch(function (err) { console.warn('Service Worker no registrado:', err); });
        // Cuando se instala una versión nueva, recarga una sola vez para usarla completa.
        let reloaded = false;
        navigator.serviceWorker.addEventListener('controllerchange', function () {
          if (!hadController || reloaded) return;
          reloaded = true;
          window.location.reload();
        });
      });
    }
  }

  function init() {
    const root = document.getElementById('app');
    const sv = window.CONFIG_SERVICIO;
    if (sv && sv.activo === false) { servicioPausado(sv); registerSW(); return; }
    try {
      S.initConfig(window.CONFIG_MENU);
      S.loadMenu();
      S.loadCart();
      S.loadCheckout();
      MD.menuUI.applyTheme();
      MD.menuUI.mount(root);
      MD.cartUI.mountBar();
      if (MD.pedidos) setTimeout(MD.pedidos.flush, 1500); // sube pedidos que quedaron guardados sin internet
    } catch (e) {
      console.error(e);
      fatal(e && e.message ? e.message : 'Revisa el archivo config-menu.js.');
      return;
    }
    if (location.hash === '#dueno') MD.ownerUI.open();
    window.addEventListener('hashchange', function () { if (location.hash === '#dueno') MD.ownerUI.open(); });

    registerSW();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
