# El Garage · Wings & Burgers — Menú digital con pedidos por WhatsApp

Menú digital de **El Garage Alitas y Hamburguesas** (Av Galaxia 504, 66612 Cd. Apodaca, N.L.).
Elaborado por **Vldz Estudio** a partir de la plantilla `menu-qr-pedidos`.

- **Enlace del menú:** https://pato6676.github.io/menu-el-garage-wings-burguers/
- **Pedidos llegan a (PRUEBAS):** `81 1185 9557` — definido en `config-servicio.js` → `WHATSAPP_PEDIDOS`.
  Antes de entregar, cámbialo por el del negocio (`528130746700`) o déjalo vacío.
- **Horario:** martes a domingo, 7:00 pm – 11:30 pm (lunes cerrado)
- **Entrega:** recoger en el local, envío a domicilio (costo se confirma por WhatsApp) y comer en el local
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
1. En GitHub abre `config-servicio.js` → ✏️ (Edit).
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

## Pruebas
```bash
npm install playwright jsqr pngjs   # una vez
node tests/horarios.js
node tests/e2e.js                    # móvil 360 y 390 px + escritorio
```

## Límites (honestidad comercial)
- Sitio estático: lo que el dueño edita en su panel se guarda en **su dispositivo**; para que lo vean todos sus
  clientes se publica en `config-menu.js`.
- El PIN es una barrera de interfaz, no seguridad real (el archivo de configuración es público).
