# El Garage · Wings & Burgers — Menú digital con pedidos en vivo

Menú digital de **El Garage Alitas y Hamburguesas** (Av Galaxia 504, 66612 Cd. Apodaca, N.L.).
Elaborado por **Vldz Estudio** a partir de la plantilla `menu-qr-pedidos`.

- **Enlace del menú:** https://pato6676.github.io/menu-el-garage-wings-burguers/
- **Pedidos en vivo:** Firebase Realtime Database `el-garage-pedidos` → nodo `pedidos_el_garage`
  (`config-servicio.js` → `PEDIDOS_CLOUD_URL` / `PEDIDOS_NODO`). El dueño los ve en **Acceso dueño → Pedidos**.
- **WhatsApp del negocio:** `81 3074 6700` — `config-servicio.js` → `WHATSAPP_NEGOCIO`.
- **Horario:** martes a domingo, 7:00 pm – 11:30 pm (lunes cerrado)
- **Entrega:** recoger en local o envío a domicilio (el costo de envío se confirma por WhatsApp)
- **Pago:** efectivo o transferencia (los datos se comparten por WhatsApp)

## Archivos que se editan

| Archivo | Para qué |
|---|---|
| `config-servicio.js` | **Interruptor de la mensualidad** (`SERVICIO_ACTIVO = true/false`) y mensaje de suspensión |
| `config-menu.js` | Negocio, colores, horarios, WhatsApp, PIN del dueño y menú completo |
| `img/` | Logo, fotos de platillos e imagen para compartir (`og-image.jpg`) |

### Fotos de platillos
Sube la foto a `img/` y pon su ruta en el campo `img` del platillo en `config-menu.js` (ej. `img: "img/tenders.jpg"`).
Sin foto (`img: ""`), la tarjeta se muestra en diseño editorial de solo texto; con foto, aparece sola.

### Pausar / reactivar el servicio
1. En GitHub abre `config-servicio.js` → ícono de lápiz (Edit).
2. Cambia `var SERVICIO_ACTIVO = true;` por `false` (pausar) o `true` (reactivar).
3. **Commit changes**. En 1–2 minutos el menú muestra (o quita) la pantalla
   «Menú temporalmente fuera de servicio».

### Publicar cambios que mande el dueño
El dueño entra con **Acceso dueño** (pie de página, PIN de 4 dígitos), hace sus cambios y pulsa
**«Enviar actualización a Vldz Estudio»**: llega un WhatsApp con el resumen. Aplícalos en `config-menu.js`
(o usa «Copiar código completo del menú» del panel) y súbelo.

### Precios por tamaño
Los grupos `tipo: "variante"` usan el **precio final** de cada tamaño (ej. `6 piezas: 110`, `9 piezas: 160`).
Los grupos `unica` / `multiple` suman un costo **extra** (ej. `Carne extra: 25`).

## Pedidos en vivo (Firebase)

**Cómo fluye un pedido**
1. El cliente llena Nombre, Tipo de entrega y Método de pago. El Teléfono/WhatsApp es **opcional** (si lo escribe
   se valida a 10 dígitos; puede marcar «Prefiero no dejar mi número de teléfono»). En el panel, esos pedidos dicen
   «Sin teléfono registrado» y no muestran «Abrir chat con cliente».
2. Al confirmar, el pedido se guarda en `PEDIDOS_CLOUD_URL/PEDIDOS_NODO/<id>.json` con folio consecutivo
   (`#001`, `#002`… contador atómico en `pedidos_el_garage/_folio`), fecha y hora de Monterrey, platillos con tamaño,
   salsas y notas, total y estado `Pendiente`.
3. **Recoger + Efectivo:** pantalla con el folio y «Tu pedido ya entró a cocina…». WhatsApp solo como botón opcional.
4. **Domicilio o Transferencia:** se registra igual y además se abre WhatsApp del negocio con el resumen y folio
   para mandar ubicación / comprobante.
5. **Sin internet:** el pedido se guarda en el teléfono (folio provisional `L-xxxx`), se manda por WhatsApp y se
   sube solo a Firebase cuando vuelve la conexión.

**Panel del dueño → Pedidos:** contador de pendientes, consulta cada 5 s mientras el panel está abierto
(solo los pedidos de los últimos 10 min; cada minuto, la lista de las últimas 20 h; el corte pide solo el día elegido,
así la descarga no crece con el historial y se cuida la cuota gratuita de Firebase),
sonido suave e indicador «En vivo» al entrar un pedido, botones Pendiente / En preparación / Entregado,
filtros Pendientes / Entregados / Cancelados / Todos y «Archivar entregados y cancelados» (los oculta del panel;
siguen en la base de datos y cuentan en el corte). Cada pedido activo tiene «Cancelar pedido» (con motivo opcional):
queda marcado `cancelado: true` y no suma en el corte. Un cancelado se puede «Reactivar» o «Eliminar definitivamente».

**Panel del dueño → Corte:** «Generar corte» calcula el día elegido (por defecto hoy): total vendido, número de
pedidos, ticket promedio, efectivo / transferencia, recoger / domicilio, entregados / por entregar, cancelados aparte
y lo más vendido. Si el negocio sigue abierto se marca como **corte parcial**. Se puede enviar por WhatsApp o copiar.

**Panel del dueño → Seguridad (pedidos falsos):** se guarda en `pedidos_el_garage/_seguridad`.
- *Pedidos en línea:* pausarlos al momento (el carrito muestra el aviso y no deja enviar).
- *Palabra clave:* el cliente la escribe para enviar el pedido; la dueña la cambia cuando quiera. Se guarda solo su
  huella SHA-256 (no distingue mayúsculas, acentos ni espacios). Se puede pedir en todos los pedidos o solo en
  recoger + efectivo (los únicos que entran a cocina sin pasar por WhatsApp).
- Límite automático de un pedido por minuto desde el mismo celular.
- Las reglas de Firebase rechazan pedidos nuevos si están pausados o si la palabra clave no coincide.

**Reglas de la base de datos** (`database.rules.json`): publícalas (y vuelve a publicarlas cada vez que cambie
este archivo; la pestaña Seguridad no guarda hasta que estén publicadas) en
Firebase Console → Realtime Database → *Reglas* (pegar y **Publicar**), o con la CLI:
`firebase deploy --only database` (requiere `firebase login` y un `firebase.json` que apunte al archivo).

> Importante: para que el menú funcione sin inicio de sesión, el nodo `pedidos_el_garage` es de lectura y
> escritura pública; cualquiera que conozca la URL podría leer nombres y teléfonos de los pedidos. Es suficiente
> para arrancar; para endurecerlo, el siguiente paso es Firebase Authentication (dueño) + App Check. La palabra
clave y la pausa frenan a quien juega con la página, no a alguien con conocimientos técnicos que escriba directo
en la base de datos.

## Pruebas
```bash
npm install playwright jsqr pngjs   # una vez
node tests/horarios.js
node tests/e2e.js                    # móvil 360 y 390 px + escritorio (Firebase simulado)
```

## Límites (honestidad comercial)
- Sitio estático: lo que el dueño edita en su panel se guarda en **su dispositivo**; para que lo vean todos sus
  clientes se publica en `config-menu.js`.
- El PIN es una barrera de interfaz, no seguridad real (el archivo de configuración es público).
