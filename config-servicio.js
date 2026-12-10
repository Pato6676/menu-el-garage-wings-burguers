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

/* ---------- Pedidos en vivo (Firebase Realtime Database) ----------
   Los pedidos se guardan en ${PEDIDOS_CLOUD_URL}/${PEDIDOS_NODO}.json
   y el dueño los ve entrar en su panel (Acceso dueño > Pedidos).
   Si no hay internet, el pedido se guarda en el teléfono y se reintenta. */
const PEDIDOS_CLOUD_URL = "https://el-garage-pedidos-default-rtdb.firebaseio.com";
const PEDIDOS_NODO = "pedidos_el_garage";

// Número que recibe los pedidos que requieren WhatsApp (domicilio / transferencia).
// Número real del cliente: 528130746700.
const WHATSAPP_NEGOCIO = "528111859557"; // Número temporal de pruebas - cambiar por el del cliente antes de entregar

window.CONFIG_SERVICIO = {
  activo: SERVICIO_ACTIVO,

  // Número que recibe los pedidos (ver WHATSAPP_NEGOCIO arriba).
  whatsappPedidos: WHATSAPP_NEGOCIO,

  // Base de datos de pedidos en vivo (ver arriba).
  pedidosCloudUrl: PEDIDOS_CLOUD_URL,
  pedidosNodo: PEDIDOS_NODO,

  // Texto que ven los comensales cuando el servicio está pausado.
  titulo: "Menú temporalmente fuera de servicio",
  mensaje: "Menú temporalmente fuera de servicio. Por favor contacta directamente al establecimiento o a administración.",

  // Soporte / administración (Vldz Estudio). Solo dígitos: 52 + 10 dígitos.
  proveedor: "Vldz Estudio",
  whatsappProveedor: "528123773646"
};
