/* =====================================================================
   config-servicio.js  ·  Interruptor del servicio (Vldz Estudio)
   ---------------------------------------------------------------------
   Mensualidad del servicio: $50 MXN / mes.

   - SERVICIO_ACTIVO = true   -> el menú funciona normalmente.
   - SERVICIO_ACTIVO = false  -> el menú completo se bloquea y se muestra
                                una pantalla seria y discreta de
                                "fuera de servicio" (sin exhibir al negocio).

   Para pausar o reactivar: cambia SOLO la palabra true / false de abajo,
   guarda (Commit changes en GitHub) y en 1–2 minutos se aplica.
   ===================================================================== */

var SERVICIO_ACTIVO = true;

// NUMERO DE WHATSAPP DE PRUEBAS - Cambiar por el del cliente antes de entregar
// (52 + 10 dígitos). Número real del cliente: 528130746700.
// Si se deja vacío ("") se usa el WhatsApp de config-menu.js.
var WHATSAPP_PEDIDOS = "528111859557";

window.CONFIG_SERVICIO = {
  activo: SERVICIO_ACTIVO,

  // Número que recibe los pedidos (ver WHATSAPP_PEDIDOS arriba).
  whatsappPedidos: WHATSAPP_PEDIDOS,

  // Texto que ven los comensales cuando el servicio está pausado.
  titulo: "Menú temporalmente fuera de servicio",
  mensaje: "Menú temporalmente fuera de servicio. Por favor contacta directamente al establecimiento o a administración.",

  // Soporte / administración (Vldz Estudio). Solo dígitos: 52 + 10 dígitos.
  proveedor: "Vldz Estudio",
  whatsappProveedor: "528123773646"
};
