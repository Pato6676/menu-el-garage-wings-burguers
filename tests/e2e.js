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
function ok(cond, msg) { if (cond) console.log('  ✔', msg); else { failures++; console.log('  ✘ FALLO:', msg); } }

async function run(browser, name, ctxOpts, base) {
  console.log('\n== ' + name + ' ==');
  const ctx = await browser.newContext(ctxOpts);
  await ctx.addInitScript(() => {
    window.__wa = [];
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
  ok(await page.locator('.choice').count() >= 3, 'modalidades recoger/domicilio/local');
  await page.locator('.choice:has-text("Envío a domicilio")').click();
  await page.click('.cart .btn--wa');
  ok(await page.locator('.cart .form-error').isVisible(), 'valida nombre/dirección antes de enviar');
  await page.fill('#f-nombre', 'Juan Pérez');
  await page.fill('#f-calle', 'Calle Luna 12, Col. Centro, Apodaca');
  await page.fill('#f-refs', 'Portón negro');
  await page.fill('#f-efectivo', '1000');
  const summary = await page.locator('.summary').innerText();
  ok(/Por confirmar/.test(summary) && /\$490/.test(summary), 'envío por confirmar y total $490: ' + summary.replace(/\s+/g, ' '));
  await page.screenshot({ path: path.join(OUT, name + '-3-carrito.png') });
  await page.click('.cart .btn--wa');
  await page.waitForSelector('.confirm__big');
  const wa = await page.evaluate(() => window.__wa);
  ok(wa.length === 1 && /^https:\/\/wa\.me\/528111859557\?text=/.test(wa[0]), 'pedido va al WhatsApp de pruebas 528111859557');
  const msg = decodeURIComponent(wa[0].split('text=')[1]);
  console.log('--- mensaje ---\n' + msg + '\n---------------');
  ok(msg.includes('Juan Pérez') && msg.includes('2 × Super Wings (9 piezas)') && msg.includes('Mango Habanero') && msg.includes('Carne extra') && msg.includes('TOTAL') && msg.includes('Envío a domicilio') && msg.includes('Efectivo'), 'ticket completo');
  ok(msg.includes('extra crujientes <b>x</b>'), 'texto del cliente se conserva literal');
  await page.click('.sheet--small .btn--primary:has-text("vaciar")');
  await page.waitForTimeout(300);
  ok(await page.locator('.cartbar').isHidden(), 'carrito se vacía tras confirmar envío');

  // Acceso dueño
  await page.click('.footer .link-btn:has-text("Acceso dueño")');
  await page.fill('.input--pin', '0000'); await page.waitForTimeout(200);
  ok(await page.locator('.sheet--small .form-error').isVisible(), 'PIN incorrecto rechazado');
  await page.fill('.input--pin', PIN);
  await page.waitForSelector('.sheet--owner .orow');
  ok(true, 'PIN correcto abre el panel');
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

  const real = errors.filter(e => !/favicon|fonts\.(googleapis|gstatic)\.com/.test(e));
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
