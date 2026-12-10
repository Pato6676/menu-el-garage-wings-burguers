/* Prueba de humo end-to-end (Playwright). Uso: node tests/e2e.js  (requiere `playwright` instalado)
   Sirve el sitio en un servidor local, recorre el flujo completo en móvil y escritorio y falla si hay errores de consola. */
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
let jsQR, PNG; try { jsQR = require('jsqr'); PNG = require('pngjs').PNG; } catch (e) { /* opcional */ }

const ROOT = path.join(__dirname, '..');
const OUT = process.env.SHOT_DIR || path.join(require('os').tmpdir(), 'garage-shots');
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});

let failures = 0;
const CFG = (function () { const w = {}; new Function('window', fs.readFileSync(path.join(ROOT, 'config-menu.js'), 'utf8'))(w); return w.CONFIG_MENU; })();
const TOTAL_PRODUCTS = CFG.productos.length, PIN = CFG.pinDueno, URL_PUBLICA = CFG.urlPublica;
const FB = 'https://el-garage-pedidos-default-rtdb.firebaseio.com';
const NODO = 'pedidos_el_garage';
/* Firebase Realtime Database simulado (misma API REST): GET / PUT / PATCH, incremento atómico y multi-ruta. */
function firebaseMock(state) {
  return async route => {
    const req = route.request(), m = req.method();
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,PUT,PATCH,POST,DELETE,OPTIONS', 'Access-Control-Allow-Headers': '*', 'Content-Type': 'application/json' };
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (state.down) return route.abort('internetdisconnected');
    const parts = new URL(req.url()).pathname.replace(/\.json$/, '').split('/').filter(Boolean).map(decodeURIComponent);
    state.log.push(m + ' ' + parts.join('/'));
    const db = state.db, node = parts[0];
    if (node !== NODO) return route.fulfill({ status: 401, headers: cors, body: '{"error":"Permission denied"}' });
    const body = req.postData() ? JSON.parse(req.postData()) : null;
    let out = null;
    if (parts.length === 1) {
      if (m === 'GET') {
        const q = new URL(req.url()).searchParams;
        if (!q.get('orderBy')) state.full = (state.full || 0) + 1; // descarga completa (no debe pasar)
        const ini = q.has('startAt') ? Number(q.get('startAt')) : -Infinity, fin = q.has('endAt') ? Number(q.get('endAt')) : Infinity;
        const r = {}; Object.keys(db).forEach(k => { const v = db[k]; if (!q.get('orderBy') || (v && typeof v.ts === 'number' && v.ts >= ini && v.ts <= fin)) r[k] = v; });
        out = Object.keys(r).length ? r : null;
      }
      else if (m === 'PATCH') { Object.keys(body).forEach(k => { const [id, f] = k.split('/'); if (f) db[id][f] = body[k]; else db[id] = body[k]; }); out = body; }
    } else {
      const id = parts[1];
      if (m === 'GET') out = db[id] === undefined ? null : db[id];
      else if (m === 'DELETE') { delete db[id]; out = null; }
      else if (m === 'PUT' && id !== '_folio' && id !== '_seguridad' && !db[id] && db._seguridad) {
        const sg = db._seguridad, aplica = sg.alcance !== 'recoger_efectivo' || (body.entrega === 'recoger' && body.pago === 'efectivo');
        if (sg.pedidosActivos === false || (sg.claveActiva && aplica && body.claveHash !== sg.claveHash)) return route.fulfill({ status: 401, headers: cors, body: '{"error":"Permission denied"}' });
        db[id] = body; out = body;
      }
      else if (m === 'PUT') { if (body && body['.sv']) { db[id] = (db[id] || 0) + body['.sv'].increment; out = db[id]; } else { db[id] = body; out = body; } }
      else if (m === 'PATCH') { Object.assign(db[id], body); out = body; }
    }
    return route.fulfill({ status: 200, headers: cors, body: JSON.stringify(out) });
  };
}
const orders = st => Object.keys(st.db).filter(k => k[0] !== '_').map(k => Object.assign({ id: k }, st.db[k])).sort((a, b) => a.num - b.num);

const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Monterrey' }).format(new Date());
const sinLimite = page => page.evaluate(() => Object.keys(localStorage).filter(k => k.endsWith(':ultimoEnvio')).forEach(k => localStorage.removeItem(k)));
function ok(cond, msg) { if (cond) console.log('  ✔', msg); else { failures++; console.log('  ✘ FALLO:', msg); } }

async function run(browser, name, ctxOpts, base) {
  console.log('\n== ' + name + ' ==');
  const ctx = await browser.newContext(ctxOpts);
  const fb = { db: {}, log: [], down: false };
  await ctx.route(FB + '/**', firebaseMock(fb));
  await ctx.addInitScript(() => {
    window.__wa = []; window.__beeps = 0;
    if (window.AudioContext) { const o = AudioContext.prototype.createOscillator; AudioContext.prototype.createOscillator = function () { window.__beeps++; return o.call(this); }; }
    const orig = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (/wa\.me/.test(this.href)) { window.__wa.push(this.href); return; } return orig.call(this); };
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', r => errors.push('requestfailed: ' + r.url()));
  page.on('response', r => { if (r.status() >= 400) errors.push('http ' + r.status() + ' ' + r.url()); });

  await page.goto(base + '/index.html');
  await page.waitForSelector('.card');
  ok((await page.title()).includes('El Garage'), 'título del negocio aplicado');
  ok(await page.locator('.cat').count() === 7, '7 categorías renderizadas');
  ok(await page.locator('.card').count() === TOTAL_PRODUCTS, 'todos los platillos (' + TOTAL_PRODUCTS + ') renderizados');
  ok(await page.locator('.fcard').count() === 6, 'carrusel de favoritos con 6 fotos');
  const noPhoto = CFG.productos.filter(p => !p.img).length;
  ok(await page.locator('.card--text').count() === noPhoto && await page.locator('.card--text .media').count() === 0, 'platillos sin foto: tarjeta editorial de solo texto (' + noPhoto + '), sin relleno');
  ok(await page.locator('.card--photo .card__thumb img').count() === CFG.productos.length - noPhoto, 'platillos con foto muestran su fotografía real');
  const emojiRe = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/u;
  ok(!emojiRe.test(await page.evaluate(() => document.body.innerText + document.title)), 'cero emojis en la página');
  // ver todo el menú para la captura (dispara las animaciones de entrada)
  for (let y = 0; y < 14000; y += 500) { await page.evaluate(v => window.scrollTo(0, v), y); await page.waitForTimeout(40); }
  await page.waitForTimeout(500);
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300);
  ok((await page.locator('.status').first().innerText()).match(/Abierto|Cerrado/), 'indicador abierto/cerrado: ' + (await page.locator('.status').first().innerText()));
  const sw0 = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  ok(sw0, 'sin desbordamiento horizontal');
  await page.screenshot({ path: path.join(OUT, name + '-1-inicio.png') });
  await page.screenshot({ path: path.join(OUT, name + '-1b-completo.png'), fullPage: true });

  ok(await page.locator('.credit').getAttribute('href') === 'https://pato6676.github.io/portafolio-agencia-digital/' && await page.locator('.credit img[src="img/vldz-estudio-h.svg"]').count() === 1, 'logo de Vldz Estudio al final enlaza al portafolio');
  await page.locator('.credit').scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, name + '-1c-credito.png') });
  // búsqueda
  await page.fill('.search__input', 'pizza hawaiana xyz'); await page.waitForTimeout(250);
  ok(await page.locator('.empty').count() === 1, 'búsqueda sin resultados muestra estado vacío');
  await page.fill('.search__input', 'piston'); await page.waitForTimeout(250);
  ok(await page.locator('.card').count() === 1, 'búsqueda sin acentos encuentra «Ensalada Pistón»');
  await page.fill('.search__input', ''); await page.waitForTimeout(250);

  // agregar rápido sin opciones
  await page.locator('.card:has-text("Papas Naturales") .card__add').click();
  ok(await page.locator('.cartbar').isVisible(), 'barra de carrito aparece al agregar');
  ok((await page.locator('#toast').innerText()).includes('Agregado a tu orden'), 'toast «Agregado a tu orden»');

  // Super Wings: tamaño + salsa
  await page.locator('.card:has-text("Super Wings") .card__main').click();
  await page.waitForSelector('.sheet--product');
  await page.click('.pform__footer .btn--primary');
  ok(await page.locator('.pform .form-error').isVisible(), 'valida tamaño/salsa obligatorios');
  await page.locator('.opt__item:has-text("9 piezas")').click();
  await page.locator('.opt__item:has-text("Mango Habanero")').click();
  await page.fill('.pform textarea', 'extra crujientes <b>x</b>');
  await page.click('.pform__footer .qty__btn[aria-label="Agregar uno"]');
  ok((await page.locator('.pform__footer .btn--primary').innerText()).includes('320'), 'precio por tamaño (2 × $160 = $320)');
  await page.screenshot({ path: path.join(OUT, name + '-2-producto.png') });
  await page.click('.pform__footer .btn--primary');
  await page.waitForTimeout(300);

  // burger con carne extra
  await page.locator('.card:has-text("Clásica GT") .card__main').click();
  await page.locator('.opt__item:has-text("Carne extra")').click();
  ok((await page.locator('.pform__footer .btn--primary').innerText()).includes('125'), 'carne extra suma $25');
  await page.click('.pform__footer .btn--primary');
  await page.waitForTimeout(300);

  // carrito
  await page.click('.cartbar');
  await page.waitForSelector('.sheet--cart .line');
  ok(await page.locator('.line').count() === 3, 'carrito tiene 3 líneas');
  ok(await page.locator('.line__name:has-text("Super Wings (9 piezas)")').count() === 1, 'línea muestra el tamaño');
  ok(await page.locator('.choice:has-text("Recoger en local")').count() === 1 && await page.locator('.choice:has-text("Envío a domicilio")').count() === 1 && await page.locator('.choice:has-text("Comer en el local")').count() === 0, 'tipo de entrega: Recoger en local / Envío a domicilio');
  ok(await page.locator('.choice:has-text("Efectivo")').count() === 1 && await page.locator('.choice:has-text("Transferencia")').count() === 1, 'método de pago: Efectivo / Transferencia');
  await page.locator('.choice:has-text("Envío a domicilio")').click();
  await page.click('.cart .btn--send');
  ok(await page.locator('.cart .form-error').isVisible(), 'valida nombre/teléfono/dirección antes de enviar');
  await page.fill('#f-nombre', 'Juan Pérez');
  await page.fill('#f-telefono', '12345');
  ok((await page.locator('label.field:has(#f-telefono) .field__label').innerText()) === 'Teléfono / WhatsApp (Opcional)', 'teléfono marcado como opcional');
  await page.click('.cart .btn--send');
  ok((await page.locator('.cart .form-error').innerText()).includes('10 dígitos'), 'si escribe teléfono, exige 10 dígitos');
  await page.fill('#f-telefono', '81 1234 5678');
  await page.fill('#f-calle', 'Calle Luna 12, Col. Centro, Apodaca');
  await page.fill('#f-refs', 'Portón negro');
  await page.fill('#f-efectivo', '1000');
  const summary = await page.locator('.summary').innerText();
  ok(/Por confirmar/.test(summary) && /\$490/.test(summary), 'envío por confirmar y total $490: ' + summary.replace(/\s+/g, ' '));
  ok((await page.locator('.cart .btn--send').innerText()).includes('WhatsApp') && await page.locator('.flow-note--wa').count() === 1, 'domicilio avisa que se confirma por WhatsApp');
  await page.screenshot({ path: path.join(OUT, name + '-3-carrito.png') });
  await page.click('.cart .btn--send');
  await page.waitForSelector('.done__folio');
  ok(await page.locator('.done__folio').innerText() === '#001', 'folio consecutivo #001');
  const o1 = orders(fb)[0];
  ok(o1 && o1.folio === '#001' && o1.estado === 'Pendiente' && o1.cliente.nombre === 'Juan Pérez' && o1.cliente.telefono === '8112345678' && o1.total === 490 && o1.items.length === 3 && o1.entrega === 'domicilio' && o1.pago === 'efectivo' && /^\d{2}\/\d{2}\/\d{4}$/.test(o1.fecha) && /^\d{2}:\d{2}:\d{2}$/.test(o1.hora), 'pedido guardado en Firebase con folio, fecha, hora, cliente, total y estado Pendiente');
  ok(o1 && o1.items.some(it => it.opciones.some(g => g.items.join().includes('Mango Habanero')) && it.notas.includes('extra crujientes')), 'Firebase guarda salsas y notas por platillo');
  ok(await page.locator('.done__alert').isVisible(), 'aviso claro: confirmar por WhatsApp (ubicación)');
  const wa = await page.evaluate(() => window.__wa);
  ok(wa.length === 1 && /^https:\/\/wa\.me\/528130746700\?text=/.test(wa[0]), 'domicilio abre WhatsApp del negocio (528130746700)');
  const msg = decodeURIComponent(wa[0].split('text=')[1]);
  console.log('--- mensaje ---\n' + msg + '\n---------------');
  ok(msg.includes('#001') && msg.includes('Juan Pérez') && msg.includes('8112345678') && msg.includes('2 × Super Wings (9 piezas)') && msg.includes('Mango Habanero') && msg.includes('Carne extra') && msg.includes('TOTAL') && msg.includes('Envío a domicilio') && msg.includes('Efectivo') && msg.includes('ubicación'), 'resumen completo con folio');
  ok(msg.includes('extra crujientes <b>x</b>'), 'texto del cliente se conserva literal');
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(OUT, name + '-3b-folio-whatsapp.png') });
  await page.click('.sheet--done .btn--primary:has-text("Listo")');
  await page.waitForTimeout(300);
  ok(await page.locator('.cartbar').isHidden(), 'carrito se vacía al registrar el pedido');

  // Recoger + Efectivo: entra directo a cocina, sin WhatsApp
  await page.locator('.card:has-text("Papas Naturales") .card__add').click();
  await page.click('.cartbar');
  await page.waitForSelector('.sheet--cart .line');
  await page.click('.cart .btn--send');
  ok((await page.locator('.cart .form-error').innerText()).includes('Acabas de enviar un pedido') && orders(fb).length === 1, 'límite: un pedido por minuto desde el mismo celular');
  await sinLimite(page);
  ok(await page.inputValue('#f-nombre') === 'Juan Pérez' && await page.inputValue('#f-telefono') === '8112345678', 'datos del cliente se recuerdan');
  await page.locator('.choice:has-text("Recoger en local")').click();
  await page.locator('.choice:has-text("Transferencia")').click();
  const bank = await page.locator('.cart .bank').innerText();
  ok(bank.includes('728969000070925554') && bank.includes('Cecilia Llanas') && bank.includes('Spin'), 'transferencia muestra CLABE, nombre y banco');
  await page.locator('.choice:has-text("Efectivo")').click();
  await page.click('.optout');
  ok(await page.locator('#f-telefono').isDisabled() && await page.inputValue('#f-telefono') === '', '«Prefiero no dejar mi número» limpia y deshabilita el teléfono');
  ok((await page.locator('.cart .btn--send').innerText()) === 'Confirmar pedido' && await page.locator('.flow-note--wa').count() === 0, 'recoger + efectivo no requiere WhatsApp');
  await page.click('.cart .btn--send');
  await page.waitForSelector('.done__folio');
  ok(await page.locator('.done__folio').innerText() === '#002', 'folio consecutivo #002');
  ok(await page.locator('.done__msg').innerText() === 'Tu pedido ya entró a cocina. No necesitas enviar mensaje, pasa a recogerlo en el tiempo indicado', 'mensaje «Tu pedido ya entró a cocina…»');
  ok((await page.evaluate(() => window.__wa)).length === 1, 'no se abre WhatsApp automáticamente');
  ok(/^https:\/\/wa\.me\/528130746700\?text=/.test(await page.locator('.btn--secondary-wa').getAttribute('href')), 'botón secundario opcional de WhatsApp');
  ok(orders(fb).length === 2 && orders(fb)[1].entrega === 'recoger' && orders(fb)[1].cliente.telefono === '', 'segundo pedido en Firebase sin teléfono (sin error de validación)');
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(OUT, name + '-3c-folio-cocina.png') });
  await page.click('.sheet--done .btn--primary:has-text("Listo")');
  await page.waitForTimeout(300);

  // Acceso dueño
  await page.click('.footer .link-btn:has-text("Acceso dueño")');
  await page.fill('.input--pin', '0000'); await page.waitForTimeout(200);
  ok(await page.locator('.sheet--small .form-error').isVisible(), 'PIN incorrecto rechazado');
  await page.fill('.input--pin', PIN);
  await page.waitForSelector('.sheet--owner .order');
  ok(true, 'PIN correcto abre el panel en «Pedidos»');
  ok(await page.locator('.tab--on').innerText().then(t => t.startsWith('Pedidos')), 'Pedidos es la pestaña principal');
  ok(await page.locator('.order').count() === 2 && (await page.locator('.tab__badge').innerText()) === '2', 'contador de pendientes (2)');
  await page.waitForSelector('.live--on');
  ok((await page.locator('.live').innerText()).includes('En vivo'), 'indicador visual en vivo');
  const c1 = page.locator('.order:has(.order__folio:text-is("#001"))');
  ok(await c1.locator('.coord').count() === 1 && (await c1.locator('.coord').innerText()).includes('El cliente te contactó por WhatsApp para ponerse de acuerdo con la entrega'), 'caja de coordinación por WhatsApp en domicilio');
  ok(await c1.locator('.coord a').getAttribute('href') === 'https://wa.me/528112345678', 'botón «Abrir chat con cliente»');
  ok((await c1.innerText()).includes('Mango Habanero') && (await c1.innerText()).includes('Calle Luna 12'), 'tarjeta con detalle de piezas, salsas y dirección');
  const c2 = page.locator('.order:has(.order__folio:text-is("#002"))');
  ok(await c2.locator('.coord').count() === 0, 'recoger + efectivo sin caja de WhatsApp');
  ok((await c2.locator('.order__notel').innerText()) === 'Sin teléfono registrado', 'tarjeta muestra «Sin teléfono registrado»');
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(OUT, name + '-4a-pedidos.png') });
  await c1.locator('.seg__btn:has-text("En preparación")').click();
  await c2.locator('.seg__btn:has-text("Entregado")').click();
  await page.waitForTimeout(300);
  ok(orders(fb)[0].estado === 'En preparación' && orders(fb)[1].estado === 'Entregado', 'cambio de estado se guarda en Firebase');
  ok(await page.locator('.order').count() === 1 && (await page.locator('.tab__badge').isHidden()), 'filtro Pendientes oculta entregados; contador en 0');
  await page.click('.orders__filters .chip[data-filter="entregados"]');
  ok(await page.locator('.order').count() === 1 && (await page.locator('.order__folio').innerText()) === '#002', 'filtro Entregados');
  await page.click('.orders__filters .chip[data-filter="todos"]');
  ok(await page.locator('.order').count() === 2, 'filtro Todos');
  await page.click('.orders__filters .chip[data-filter="pendientes"]');
  // llega un pedido nuevo desde otro teléfono
  const beeps0 = await page.evaluate(() => window.__beeps);
  fb.db._folio = 3;
  fb.db.pnuevo = { folio: '#003', num: 3, ts: Date.now(), fecha: '10/12/2026', dia: hoy(), hora: '20:40:00', cliente: { nombre: 'Ana López', telefono: '' }, entrega: 'recoger', entregaNombre: 'Recoger en local', pago: 'transferencia', pagoNombre: 'Transferencia', items: [{ cantidad: 1, titulo: 'Hawaiana', nombre: 'Hawaiana', opciones: [], notas: '', total: 120 }], subtotal: 120, total: 120, estado: 'Pendiente', archivado: false };
  await page.waitForSelector('.order--new', { timeout: 8000 }).then(() => ok(true, 'pedido nuevo aparece solo (consulta cada 5 s)'), () => ok(false, 'pedido nuevo aparece solo'));
  ok(await page.evaluate(() => window.__beeps) > beeps0, 'aviso sonoro con Web Audio API');
  ok((await page.locator('.tab__badge').innerText()) === '1', 'contador de pendientes se actualiza');
  ok((await page.locator('.order--new .coord').innerText()).includes('abrirá WhatsApp hacia el negocio') && (await page.locator('.order--new .coord').innerText()).includes('la transferencia'), 'sin teléfono: aviso de que el cliente escribirá al negocio');
  ok(await page.locator('.order--new .coord a').count() === 0, 'sin teléfono: no hay botón «Abrir chat con cliente»');
  await page.waitForTimeout(3200);
  await page.screenshot({ path: path.join(OUT, name + '-4b-nuevo.png') });
  // cancelar pedido falso
  await page.locator('.order--new .order__cancel').click();
  await page.fill('#f-motivo', 'Pedido falso');
  await page.click('.sheet--small .btn--danger:has-text("Cancelar pedido")');
  await page.waitForTimeout(400);
  ok(fb.db.pnuevo.cancelado === true && fb.db.pnuevo.motivoCancelacion === 'Pedido falso', 'cancelar pedido: queda marcado como cancelado en Firebase');
  ok(await page.locator('.tab__badge').isHidden(), 'cancelado no cuenta como pendiente');
  await page.click('.orders__filters .chip[data-filter="cancelados"]');
  ok(await page.locator('.order--cancelado').count() === 1 && (await page.locator('.order--cancelado .order__cancel-note').innerText()).includes('Pedido falso'), 'filtro Cancelados con motivo');
  await page.screenshot({ path: path.join(OUT, name + '-4c-cancelado.png') });
  await page.click('.order--cancelado .link-btn:has-text("Reactivar pedido")');
  await page.waitForSelector('.order--cancelado', { state: 'detached', timeout: 6000 }).catch(() => {});
  ok(fb.db.pnuevo.cancelado === false && await page.locator('.order--cancelado').count() === 0, 'reactivar pedido cancelado');
  await page.click('.orders__filters .chip[data-filter="pendientes"]');
  await page.locator('.order:has-text("#003") .order__cancel').click();
  await page.click('.sheet--small .btn--danger:has-text("Cancelar pedido")');
  await page.waitForTimeout(300);
  // corte del día
  await page.click('.tab:has-text("Corte")');
  await page.waitForSelector('#corte-total');
  const esperado = orders(fb).filter(o => !o.cancelado).reduce((a, o) => a + o.total, 0);
  ok((await page.locator('#corte-total').innerText()).replace(/[^\d]/g, '') === String(esperado) && (await page.locator('#corte-pedidos').innerText()) === '2', 'corte: suma ' + esperado + ' de 2 pedidos, sin el cancelado');
  ok((await page.locator('.corte').innerText()).includes('Cancelados'), 'corte muestra cancelados aparte');
  await page.click('#corte-generar'); await page.waitForTimeout(200);
  ok(await page.locator('.corte').count() === 1, 'botón «Generar corte»');
  await page.screenshot({ path: path.join(OUT, name + '-4d-corte.png'), fullPage: false });
  // eliminar definitivamente
  await page.click('.tab:has-text("Pedidos")');
  await page.click('.orders__filters .chip[data-filter="cancelados"]');
  await page.click('.order--cancelado .link-btn:has-text("Eliminar definitivamente")');
  await page.click('.sheet--small .btn--danger:has-text("Eliminar")');
  await page.waitForTimeout(300);
  ok(fb.db.pnuevo === undefined && await page.locator('.order--cancelado').count() === 0, 'eliminar pedido falso de la base de datos');
  // seguridad: palabra clave
  await page.click('.tab:has-text("Seguridad")');
  await page.waitForSelector('#seg-clave');
  await page.click('#seg-clave');
  await page.fill('#seg-clave-texto', 'Garage 24');
  await page.click('#seg-guardar'); await page.waitForTimeout(400);
  ok(fb.db._seguridad && fb.db._seguridad.claveActiva === true && /^[0-9a-f]{64}$/.test(fb.db._seguridad.claveHash) && !JSON.stringify(fb.db._seguridad).includes('Garage'), 'palabra clave guardada cifrada (sin texto visible)');
  await page.screenshot({ path: path.join(OUT, name + '-4e-seguridad.png') });
  await page.click('.tab:has-text("Pedidos")');
  await page.click('.orders__filters .chip[data-filter="entregados"]');
  await page.click('.orders__archive');
  await page.click('.sheet--small .btn--danger:has-text("Archivar")');
  await page.waitForTimeout(300);
  ok(fb.db[orders(fb)[1].id].archivado === true && await page.locator('.order').count() === 0, 'archivar entregados de hoy');
  await page.click('.tab:has-text("Menú")');
  await page.waitForSelector('.sheet--owner .orow');
  const row = page.locator('.orow:has-text("Papas Naturales")');
  await row.locator('input[type=number]').fill('50'); await row.locator('input[type=number]').dispatchEvent('change');
  await page.locator('.orow:has-text("Tenders") .switch').click();
  ok(await page.locator('.card:has-text("Tenders") .badge-sold').count() === 1, 'agotado hoy se refleja en el menú');
  await page.click('.owner__bar .btn--primary');
  await page.fill('.editor label:has-text("Nombre") input', '<img src=x onerror="window.__xss=1">Alitas XSS');
  await page.fill('.editor label:has-text("Precio") input', '99');
  await page.fill('.editor label:has-text("Opciones") textarea', 'Tamaño | variante | obligatorio | 6 piezas:99, 12 piezas:180');
  await page.click('.editor .btn--primary');
  await page.waitForTimeout(300);
  ok(await page.locator('.orow:has-text("Alitas XSS")').count() === 1, 'platillo nuevo agregado');
  await page.screenshot({ path: path.join(OUT, name + '-4-dueno.png') });
  // QR
  await page.click('.tab:has-text("Código QR")');
  await page.waitForTimeout(300);
  ok(await page.locator('.qrbox svg').count() === 1, 'QR renderizado');
  ok(await page.inputValue('#qr-url') === URL_PUBLICA, 'QR apunta a la URL pública');
  await page.screenshot({ path: path.join(OUT, name + '-5-qr.png') });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Solo QR (PNG")')]);
  const pngPath = path.join(OUT, name + '-qr.png'); await dl.saveAs(pngPath);
  if (jsQR) {
    const png = PNG.sync.read(fs.readFileSync(pngPath));
    const r = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
    ok(r && r.data === URL_PUBLICA, 'QR descargado se decodifica con lector independiente');
  }
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Cartel para imprimir")')]);
  await dl2.saveAs(path.join(OUT, name + '-cartel.png'));
  ok(/cartel-qr-.*\.png$/.test(dl2.suggestedFilename()), 'cartel PNG descargable');
  // enviar cambios a Vldz
  await page.click('.tab:has-text("Enviar cambios")');
  ok(await page.locator('.changes li').count() === 3, 'resumen con 3 cambios');
  await page.screenshot({ path: path.join(OUT, name + '-6-enviar.png') });
  await page.click('button:has-text("Enviar actualización a Vldz Estudio")');
  const wa2 = await page.evaluate(() => window.__wa);
  ok(wa2.length === 2 && /^https:\/\/wa\.me\/528123773646\?text=/.test(wa2[1]), 'abre WhatsApp de Vldz Estudio');
  const upd = decodeURIComponent(wa2[1].split('text=')[1]);
  console.log('--- actualización ---\n' + upd + '\n---------------');
  ok(upd.includes('Papas Naturales') && upd.includes('Tenders') && upd.includes('Alitas XSS'), 'resumen de cambios completo');
  await page.click('button:has-text("Volver al menú original")');
  await page.click('.sheet--small .btn--danger');
  await page.waitForTimeout(300);
  await page.click('.tab:has-text("Menú")');
  ok(await page.locator('.orow').count() === TOTAL_PRODUCTS, 'restaurar vuelve al menú original');
  await page.keyboard.press('Escape');
  ok(await page.evaluate(() => window.__xss === undefined), 'sin XSS');
  const gets0 = fb.log.length; await page.waitForTimeout(5600);
  ok(fb.log.length === gets0, 'deja de consultar Firebase al cerrar el panel');
  ok(!fb.full && fb.log.some(l => l === 'GET ' + NODO), 'el panel solo descarga pedidos recientes (nunca toda la base de datos)');

  // sin conexión con Firebase: respaldo local + WhatsApp, y se sube después
  const segGuardada = fb.db._seguridad; delete fb.db._seguridad;
  await sinLimite(page);
  await page.reload(); await page.waitForSelector('.card');
  fb.down = true;
  await page.locator('.card:has-text("Papas Naturales") .card__add').click();
  await page.click('.cartbar'); await page.waitForSelector('.sheet--cart .line');
  await page.click('.cart .btn--send');
  await page.waitForSelector('.done__folio');
  ok((await page.locator('.done__label').textContent()).includes('provisional') && (await page.evaluate(() => window.__wa)).length === 1, 'sin red: folio provisional y se envía por WhatsApp');
  ok(await page.evaluate(() => Object.keys(localStorage).some(k => k.includes('pedidosPorSubir'))), 'pedido respaldado en localStorage');
  fb.down = false;
  await page.reload(); await page.waitForSelector('.card'); await page.waitForTimeout(2500);
  ok(orders(fb).some(o => o.folio === '#004' && o.folioProvisional), 'pedido respaldado se sube al volver la conexión (#004)');

  // palabra clave del día en el pedido del cliente
  fb.db._seguridad = segGuardada;
  await sinLimite(page);
  await page.reload(); await page.waitForSelector('.card');
  await page.locator('.card:has-text("Papas Naturales") .card__add').click();
  await page.click('.cartbar'); await page.waitForSelector('.sheet--cart .line');
  ok(await page.locator('#f-clave').isVisible(), 'pide «Palabra clave del día» cuando está activada');
  await page.click('.cart .btn--send');
  await page.waitForFunction(() => /\S/.test((document.querySelector('.cart .form-error') || {}).textContent || ''), null, { timeout: 4000 }).catch(() => {});
  const e0 = await page.locator('.cart .form-error').innerText();
  ok(e0.includes('palabra clave'), 'sin palabra clave no se envía' + (e0.includes('palabra clave') ? '' : ': ' + e0));
  await page.fill('#f-clave', 'otra');
  await page.click('.cart .btn--send'); await page.waitForTimeout(400);
  ok((await page.locator('.cart .form-error').innerText()).includes('no es correcta') && !orders(fb).some(o => o.num === 5), 'palabra clave incorrecta: no llega a la base de datos');
  await page.screenshot({ path: path.join(OUT, name + '-8-clave.png') });
  await page.fill('#f-clave', 'garage24');
  await page.click('.cart .btn--send');
  await page.waitForSelector('.done__folio');
  ok(await page.locator('.done__folio').innerText() === '#005', 'palabra clave correcta (sin mayúsculas ni espacios): pedido #005');
  await page.click('.sheet--done .btn--primary:has-text("Listo")');
  // pedidos pausados
  fb.db._seguridad = Object.assign({}, segGuardada, { pedidosActivos: false });
  await sinLimite(page);
  await page.reload(); await page.waitForSelector('.card');
  await page.locator('.card:has-text("Papas Naturales") .card__add').click();
  await page.click('.cartbar'); await page.waitForSelector('.sheet--cart .line');
  await page.waitForTimeout(400);
  ok(await page.locator('.cart .notice--warn').isVisible() && await page.locator('.cart .btn--send').isDisabled(), 'pedidos pausados: aviso y botón deshabilitado');
  await page.keyboard.press('Escape');
  delete fb.db._seguridad;

  // persistencia
  await page.locator('.card:has-text("Papas Naturales") .card__add').click();
  await page.reload(); await page.waitForSelector('.card');
  ok(await page.locator('.cartbar').isVisible(), 'carrito persiste tras recargar');

  const sw = await page.evaluate(async () => { await navigator.serviceWorker.ready; return caches.keys(); });
  ok(sw.some(k => k.startsWith('menudirecto-')), 'service worker activo');
  await ctx.setOffline(true);
  await page.reload(); await page.waitForSelector('.card', { timeout: 8000 }).then(() => ok(true, 'abre sin conexión'), () => ok(false, 'abre sin conexión'));
  await ctx.setOffline(false);

  // servicio pausado (contexto nuevo sin service worker para poder simular el cambio del archivo)
  const ctx2 = await browser.newContext(Object.assign({}, ctxOpts, { serviceWorkers: 'block' }));
  const p2 = await ctx2.newPage();
  p2.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await p2.route('**/config-servicio.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'config-servicio.js'), 'utf8').replace('var SERVICIO_ACTIVO = true', 'var SERVICIO_ACTIVO = false') }));
  await p2.goto(base + '/index.html'); await p2.waitForSelector('.paused');
  ok((await p2.locator('.paused__msg').innerText()).includes('Menú temporalmente fuera de servicio. Por favor contacta directamente al establecimiento o a administración.'), 'pantalla de servicio pausado');
  ok(await p2.locator('.card').count() === 0 && await p2.locator('.cartbar').count() === 0, 'menú bloqueado por completo');
  ok(/wa\.me\/528123773646/.test(await p2.locator('.paused__support').getAttribute('href')), 'enlace discreto de soporte a Vldz Estudio');
  await p2.screenshot({ path: path.join(OUT, name + '-7-pausado.png') });
  await ctx2.close();

  // (los fallos hacia Firebase son los simulados de la prueba sin conexión)
  const real = errors.filter(e => !/favicon|fonts\.(googleapis|gstatic)\.com/.test(e) && !/^requestfailed: https:\/\/el-garage-pedidos/.test(e) && !/ERR_INTERNET_DISCONNECTED/.test(e));
  ok(real.length === 0, 'sin errores de consola/red' + (real.length ? ': ' + JSON.stringify(real) : ''));
  await ctx.close();
}

(async () => {
  await new Promise(r => server.listen(0, r));
  const base = 'http://localhost:' + server.address().port;
  const browser = await chromium.launch();
  await run(browser, 'movil', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, acceptDownloads: true, locale: 'es-MX', timezoneId: 'America/Monterrey' }, base);
  await run(browser, 'movil-360', { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, acceptDownloads: true, locale: 'es-MX', timezoneId: 'America/Monterrey' }, base);
  await run(browser, 'escritorio', { viewport: { width: 1280, height: 800 }, acceptDownloads: true, locale: 'es-MX', timezoneId: 'America/Monterrey' }, base);
  await browser.close(); server.close();
  console.log('\nCapturas en: ' + OUT);
  console.log(failures ? '\n' + failures + ' FALLO(S)' : '\nTODO OK');
  process.exit(failures ? 1 : 0);
})();
