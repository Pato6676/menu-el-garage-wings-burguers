/* =====================================================================
   El Garage Alitas y Hamburguesas  ·  config-menu.js
   ---------------------------------------------------------------------
   Datos del negocio, colores, horarios, WhatsApp y menú completo.
   El interruptor de la mensualidad vive aparte en config-servicio.js.
   Menú digital elaborado por Vldz Estudio.
   ===================================================================== */
window.CONFIG_MENU = {

  /* ---------- 1. NEGOCIO ---------- */
  negocio: {
    nombre: "El Garage Alitas y Hamburguesas",
    nombreCorto: "El Garage",
    eslogan: "Alitas y Hamburguesas · Alitas, boneless, hamburguesas y tacos de sirlón",
    descripcion: "Alitas y boneless premium, hamburguesas en pan artesanal y tacos de sirlón al carbón. ¡Ah ta weno!",
    logo: "img/logo.png",
    banner: "",
    direccion: "Av Galaxia 504, 66612 Cdad. Apodaca, N.L.",
    mapaUrl: "",
    instagram: "",
    facebook: ""
  },

  /* ---------- 2. TEMA DE COLORES (editorial oscuro; naranja de la marca solo como acento) ---------- */
  tema: {
    primario: "#F97316",   // naranja fuego: botón activo, precios y botón de agregar
    secundario: "#0B0B0D", // negro carbón mate
    acento: "#F97316",
    fondo: "#0B0B0D",      // fondo principal
    superficie: "#141417", // tarjetas (gris grafito)
    texto: "#F5F5F7"       // blanco hueso
  },
  oscuro: true,

  /* ---------- 3. WHATSAPP PARA PEDIDOS ----------
     Número real del cliente. OJO: mientras WHATSAPP_PEDIDOS de config-servicio.js
     tenga un número (pruebas), los pedidos se envían a ese número. */
  whatsapp: "528130746700",

  /* ---------- 4. MONEDA Y HORARIOS ---------- */
  moneda: { codigo: "MXN", locale: "es-MX" },
  zonaHoraria: "America/Monterrey",

  // Martes a domingo de 7:00 pm a 11:30 pm. Lunes cerrado.
  horarios: {
    lun: [],
    mar: [["19:00", "23:30"]],
    mie: [["19:00", "23:30"]],
    jue: [["19:00", "23:30"]],
    vie: [["19:00", "23:30"]],
    sab: [["19:00", "23:30"]],
    dom: [["19:00", "23:30"]]
  },
  textoHorario: "Martes a domingo · 7:00 pm a 11:30 pm",

  // true = si está cerrado igual se puede enviar el pedido (se atiende al abrir).
  permitirPedidoCerrado: true,

  /* ---------- 5. MODALIDADES DE PEDIDO ---------- */
  modalidades: [
    { id: "recoger",   nombre: "Recoger en local",    activo: true },
    { id: "domicilio", nombre: "Envío a domicilio",   activo: true }
  ],

  // Tiempo que se le indica al cliente para pasar a recoger su pedido.
  tiempoRecoger: "20 a 30 minutos",

  /* ---------- 6. ENVÍO A DOMICILIO ----------
     Sin zonas configuradas: el costo de envío se confirma por WhatsApp.
     Si el negocio define zonas, agrégalas así:
     { id: "cerca", nombre: "Hasta 3 km", costo: 30, minimo: 0, gratisDesde: 0 } */
  zonasEnvio: [],

  /* ---------- 7. MÉTODOS DE PAGO ---------- */
  pagos: {
    efectivo: { activo: true, nombre: "Efectivo" },
    transferencia: {
      activo: true,
      nombre: "Transferencia",
      banco: "Spin",
      titular: "Cecilia Llanas",
      clabe: "728969000070925554",
      concepto: "Tu nombre y folio del pedido"
    },
    tarjeta: {
      activo: false,
      nombre: "Tarjeta (terminal)",
      modalidades: ["mesa", "recoger"],
      nota: ""
    }
  },

  /* ---------- 8. MODO DUEÑO ---------- */
  pinDueno: "9052",

  /* ---------- 9. QR ---------- */
  urlPublica: "https://pato6676.github.io/menu-el-garage-wings-burguers/",

  /* ---------- 10. TÉCNICO ---------- */
  idAlmacen: "elgarage-apodaca",
  versionMenu: 1,

  /* ---------- 11. ETIQUETAS ---------- */
  etiquetas: ["Más pedido", "De la casa", "Para compartir", "Incluye papas"],

  /* ---------- 12. CATEGORÍAS ---------- */
  categorias: [
    { id: "alitas",    nombre: "Wings & Boneless" },
    { id: "burgers",   nombre: "Burgers" },
    { id: "tacos",     nombre: "Tacos de Sirlón" },
    { id: "entradas",  nombre: "Entradas" },
    { id: "ensaladas", nombre: "Ensaladas" },
    { id: "bebidas",   nombre: "Refrigerantes" },
    { id: "extras",    nombre: "Extras" }
  ],

  /* ---------- 13. PRODUCTOS ----------
     img: ruta de la foto real (ej. "img/tenders.jpg"). Si va vacía (""), la tarjeta se
          muestra en diseño editorial de solo texto; al agregar la ruta, la foto aparece sola.
     opciones: grupos de personalización
       tipo "variante": tamaño/presentación; el precio de cada elemento es el PRECIO FINAL.
       tipo "unica" / "multiple": el precio de cada elemento es un COSTO ADICIONAL.
  --------------------------------------------------------------------- */
  productos: [

    /* ===== WINGS & BONELESS ===== */
    {
      id: "super-wings", cat: "alitas", nombre: "Super Wings",
      desc: "Deliciosas alitas premium con zanahoria, apio y aderezo. Naturales o bañadas en salsa a elegir. La orden de 20 incluye porción de papas.",
      precio: 110, img: "img/super-wings.jpg", destacado: true, etiquetas: ["Más pedido"], agotado: false,
      opciones: [
        { id: "tamano", titulo: "Tamaño", tipo: "variante", requerido: true, items: [
          { nombre: "6 piezas", precio: 110 }, { nombre: "9 piezas", precio: 160 },
          { nombre: "15 piezas", precio: 260 }, { nombre: "20 piezas con papas", precio: 345 } ] },
        { id: "salsa", titulo: "Salsa", tipo: "unica", requerido: true, items: [
          { nombre: "Buffalo", precio: 0 }, { nombre: "BBQ", precio: 0 }, { nombre: "Mango Habanero", precio: 0 }, { nombre: "Naturales", precio: 0 } ] }
      ]
    },
    {
      id: "premium-boneless", cat: "alitas", nombre: "Premium Boneless",
      desc: "Deliciosas porciones de pollo con zanahoria, apio, aderezo y porción de papas a la francesa. Naturales o bañados en salsa a elegir.",
      precio: 100, img: "", etiquetas: ["Más pedido", "Incluye papas"], agotado: false,
      opciones: [
        { id: "tamano", titulo: "Tamaño", tipo: "variante", requerido: true, items: [
          { nombre: "6 piezas", precio: 100 }, { nombre: "9 piezas", precio: 150 },
          { nombre: "15 piezas", precio: 245 }, { nombre: "20 piezas", precio: 310 } ] },
        { id: "salsa", titulo: "Salsa", tipo: "unica", requerido: true, items: [
          { nombre: "Buffalo", precio: 0 }, { nombre: "BBQ", precio: 0 }, { nombre: "Mango Habanero", precio: 0 }, { nombre: "Naturales", precio: 0 } ] }
      ]
    },
    {
      id: "tenders", cat: "alitas", nombre: "Tenders",
      desc: "Cruji tiras de pollo empanizadas con zanahoria, apio y aderezo de la casa. Naturales o bañadas en salsa a elegir.",
      precio: 110, img: "", etiquetas: [], agotado: false,
      opciones: [
        { id: "tamano", titulo: "Tamaño", tipo: "variante", requerido: true, items: [
          { nombre: "3 piezas", precio: 110 }, { nombre: "5 piezas", precio: 170 } ] },
        { id: "salsa", titulo: "Salsa", tipo: "unica", requerido: true, items: [
          { nombre: "Buffalo", precio: 0 }, { nombre: "BBQ", precio: 0 }, { nombre: "Mango Habanero", precio: 0 }, { nombre: "Naturales", precio: 0 } ] }
      ]
    },

    /* ===== BURGERS ===== */
    {
      id: "clasica", cat: "burgers", nombre: "Clásica",
      desc: "Pan artesanal, mayonesa, carne de res premium (receta de la casa), jamón de pavo, queso amarillo, aguacate, tomate, cebolla y lechuga romana.",
      precio: 85, img: "", etiquetas: [], agotado: false,
      opciones: [ { id: "extras", titulo: "Extras", tipo: "multiple", requerido: false, max: 1, items: [ { nombre: "Carne extra", precio: 25 } ] } ]
    },
    {
      id: "clasica-gt", cat: "burgers", nombre: "Clásica GT",
      desc: "Pan artesanal, carne de res (receta de la casa), aderezo de la casa, jamón de pavo, queso blanco, aguacate, tomate, cebolla morada, pepinillos y lechuga orejona.",
      precio: 100, img: "", etiquetas: ["Más pedido"], agotado: false,
      opciones: [ { id: "extras", titulo: "Extras", tipo: "multiple", requerido: false, max: 1, items: [ { nombre: "Carne extra", precio: 25 } ] } ]
    },
    {
      id: "turbo-3-quesos", cat: "burgers", nombre: "Turbo 3 Quesos",
      desc: "Pan artesanal, carne de res (receta de la casa), queso gouda, queso crema, queso chedar, aderezo de la casa, jamón de pavo, aguacate, tomate, cebolla morada y lechuga orejona.",
      precio: 110, img: "", etiquetas: [], agotado: false,
      opciones: [ { id: "extras", titulo: "Extras", tipo: "multiple", requerido: false, max: 1, items: [ { nombre: "Carne extra", precio: 25 } ] } ]
    },
    {
      id: "turbo-bbq", cat: "burgers", nombre: "Turbo BBQ",
      desc: "Pan artesanal, carne de res (receta de la casa), jamón de pavo, queso blanco, tocino, aros de cebolla empanizados, tomate, cebolla morada y lechuga orejona.",
      precio: 110, img: "", etiquetas: [], agotado: false,
      opciones: [ { id: "extras", titulo: "Extras", tipo: "multiple", requerido: false, max: 1, items: [ { nombre: "Carne extra", precio: 25 } ] } ]
    },
    {
      id: "hawaiana", cat: "burgers", nombre: "Hawaiana",
      desc: "Pan artesanal, carne de res (receta de la casa), salsa de pizza, piña, tocino, jamón de pavo, queso blanco, tomate, cebolla morada y lechuga orejona.",
      precio: 110, img: "img/hawaiana.jpg", destacado: true, etiquetas: [], agotado: false,
      opciones: [ { id: "extras", titulo: "Extras", tipo: "multiple", requerido: false, max: 1, items: [ { nombre: "Carne extra", precio: 25 } ] } ]
    },
    {
      id: "tocino-rt", cat: "burgers", nombre: "Tocino RT",
      desc: "Pan artesanal, carne de res (receta de la casa), salsa de pizza, tocino, aros de cebolla empanizados y cebolla morada.",
      precio: 110, img: "", etiquetas: [], agotado: false,
      opciones: [ { id: "extras", titulo: "Extras", tipo: "multiple", requerido: false, max: 1, items: [ { nombre: "Carne extra", precio: 25 } ] } ]
    },
    {
      id: "queso-philadelfia", cat: "burgers", nombre: "Queso Philadelfia",
      desc: "Pan artesanal, carne de res (receta de la casa), aderezo de la casa, jamón de pavo, queso Philadelfia, aguacate, tomate y cebolla morada.",
      precio: 110, img: "", etiquetas: [], agotado: false,
      opciones: [ { id: "extras", titulo: "Extras", tipo: "multiple", requerido: false, max: 1, items: [ { nombre: "Carne extra", precio: 25 } ] } ]
    },
    {
      id: "bonnelissa", cat: "burgers", nombre: "Bonnelissa",
      desc: "Pan artesanal, boneless muchos boneless en salsa de tu elección o naturales, aderezo de la casa, queso amarillo, tomate y lechuga orejona.",
      precio: 100, img: "", etiquetas: ["De la casa"], agotado: false,
      opciones: [
        { id: "salsa", titulo: "Salsa de los boneless", tipo: "unica", requerido: true, items: [
          { nombre: "Buffalo", precio: 0 }, { nombre: "BBQ", precio: 0 }, { nombre: "Mango Habanero", precio: 0 }, { nombre: "Naturales", precio: 0 } ] }
      ]
    },
    {
      id: "pollo-empanizado", cat: "burgers", nombre: "Pollo Empanizado",
      desc: "Pan artesanal, pechuga de pollo empanizada natural o en salsa de tu elección, aderezo de la casa, jamón de pavo, queso blanco, aguacate, tomate, cebolla morada, pepinillos y lechuga orejona.",
      precio: 120, img: "", etiquetas: [], agotado: false,
      opciones: [
        { id: "salsa", titulo: "Pechuga", tipo: "unica", requerido: true, items: [
          { nombre: "Natural", precio: 0 }, { nombre: "Buffalo", precio: 0 }, { nombre: "BBQ", precio: 0 }, { nombre: "Mango Habanero", precio: 0 } ] }
      ]
    },
    {
      id: "carne-asada-sirlon", cat: "burgers", nombre: "Carne Asada al Carbón (Sirlón)",
      desc: "Pan artesanal, carne asada al carbón corte sirlón, mayonesa, queso blanco, jamón de pavo, aguacate, tomate, cebolla morada y lechuga orejona.",
      precio: 120, img: "", etiquetas: ["De la casa"], agotado: false,
      opciones: [ { id: "extras", titulo: "Extras", tipo: "multiple", requerido: false, max: 1, items: [ { nombre: "Carne extra", precio: 25 } ] } ]
    },
    {
      id: "choriqueso", cat: "burgers", nombre: "Choriqueso",
      desc: "Pan artesanal, carne asada al carbón sirlón, mayonesa, queso flameado con chorizo, jamón de pavo, tomate y cebolla morada.",
      precio: 120, img: "", etiquetas: [], agotado: false,
      opciones: [ { id: "extras", titulo: "Extras", tipo: "multiple", requerido: false, max: 1, items: [ { nombre: "Carne extra", precio: 25 } ] } ]
    },

    /* ===== TACOS DE SIRLÓN ===== */
    {
      id: "todoterreno", cat: "tacos", nombre: "Todoterreno",
      desc: "Cama de queso gouda en base de 4 tortillas de maíz, rellena de sirlón y guacamole. Con salsa verde cremosita, salsa borracha y cebolla asada.",
      precio: 150, img: "img/todoterreno-tacos.jpg", destacado: true, etiquetas: ["De la casa"], agotado: false, opciones: []
    },
    {
      id: "tacos-de-maiz", cat: "tacos", nombre: "Tacos de Maíz (5)",
      desc: "Carne asada al carbón corte sirlón con salsa verde cremosita, salsa borracha y cebolla asada.",
      precio: 110, img: "", etiquetas: [], agotado: false, opciones: []
    },
    {
      id: "piratitas", cat: "tacos", nombre: "Piratitas (5)",
      desc: "Tortilla de harina, queso asadero, carne asada al carbón corte sirlón y aguacate. Con salsa verde cremosita, salsa borracha y cebolla asada.",
      precio: 120, img: "", etiquetas: [], agotado: false, opciones: []
    },

    /* ===== ENTRADAS ===== */
    {
      id: "chicken-papas", cat: "entradas", nombre: "Chicken Papas",
      desc: "Papas a la francesa con trozos de pechuga de pollo empanizado bañadas en queso chedar amarillo, con salsa a tu elección y aderezo de la casa.",
      precio: 100, img: "img/chicken-papas.jpg", destacado: true, etiquetas: ["Más pedido"], agotado: false,
      opciones: [
        { id: "salsa", titulo: "Salsa", tipo: "unica", requerido: true, items: [
          { nombre: "Buffalo", precio: 0 }, { nombre: "BBQ", precio: 0 }, { nombre: "Mango Habanero", precio: 0 } ] }
      ]
    },
    {
      id: "super-nachos", cat: "entradas", nombre: "Super Nachos",
      desc: "Triángulos de maíz fritos al momento, queso chedar, frijoles sabor Texas, queso blanco rallado, carne asada estilo sirlón, dip de guacamole y jalapeños.",
      precio: 165, img: "img/super-nachos.jpg", destacado: true, etiquetas: ["Para compartir"], agotado: false, opciones: []
    },
    {
      id: "botanero-garage", cat: "entradas", nombre: "Botanero Garage",
      desc: "Platillo al centro para botanear: 4 boneless, 4 alitas, 4 dedos de queso, 4 aros de cebolla y porción de papas.",
      precio: 250, img: "", etiquetas: ["Para compartir", "Incluye papas"], agotado: false,
      opciones: [
        { id: "salsa", titulo: "Salsa para alitas y boneless", tipo: "unica", requerido: true, items: [
          { nombre: "Buffalo", precio: 0 }, { nombre: "BBQ", precio: 0 }, { nombre: "Mango Habanero", precio: 0 }, { nombre: "Naturales", precio: 0 } ] }
      ]
    },
    {
      id: "dedos-de-queso", cat: "entradas", nombre: "Dedos de Queso",
      desc: "Nuestros deliciosos dedos de queso mozzarella empanizados, acompañados de salsa de tomate condimentada.",
      precio: 95, img: "img/dedos-de-queso.jpg", destacado: true, etiquetas: [], agotado: false,
      opciones: [
        { id: "tamano", titulo: "Tamaño", tipo: "variante", requerido: true, items: [
          { nombre: "6 piezas", precio: 95 }, { nombre: "10 piezas", precio: 160 } ] }
      ]
    },
    {
      id: "aros-coupe", cat: "entradas", nombre: "Aros Coupe",
      desc: "Deliciosos aros de cebolla empanizados, acompañados de salsa de tomate condimentada.",
      precio: 65, img: "", etiquetas: [], agotado: false,
      opciones: [
        { id: "tamano", titulo: "Tamaño", tipo: "variante", requerido: true, items: [
          { nombre: "6 piezas", precio: 65 }, { nombre: "10 piezas", precio: 115 } ] }
      ]
    },
    {
      id: "papas-con-queso", cat: "entradas", nombre: "Papas con Queso",
      desc: "Nuestras exclusivas papas a la francesa con nuestro condimento especial, queso chedar y tocino.",
      precio: 75, img: "", etiquetas: [], agotado: false, opciones: []
    },
    {
      id: "papas-crisscut", cat: "entradas", nombre: "Papas Crisscut",
      desc: "Nuestras exclusivas papas crisscut con nuestro aderezo especial.",
      precio: 65, img: "", etiquetas: [], agotado: false, opciones: []
    },
    {
      id: "papas-naturales", cat: "entradas", nombre: "Papas Naturales",
      desc: "Nuestras exclusivas papas a la francesa con nuestro condimento especial.",
      precio: 45, img: "", etiquetas: [], agotado: false, opciones: []
    },

    /* ===== ENSALADAS ===== */
    {
      id: "ensalada-piston", cat: "ensaladas", nombre: "Ensalada Pistón",
      desc: "Mezcla de lechuga orejona y romana, zanahoria, apio, tomate, trozos de pechuga empanizada, tiras de tortilla de maíz dorada al momento, queso gouda y condimentos de la casa. Con aderezo y salsa a elegir.",
      precio: 140, img: "", etiquetas: [], agotado: false,
      opciones: [
        { id: "salsa", titulo: "Salsa", tipo: "unica", requerido: true, items: [
          { nombre: "Buffalo", precio: 0 }, { nombre: "BBQ", precio: 0 }, { nombre: "Mango Habanero", precio: 0 }, { nombre: "Sin salsa", precio: 0 } ] }
      ]
    },

    /* ===== REFRIGERANTES ===== */
    {
      id: "refresco", cat: "bebidas", nombre: "Refresco",
      desc: "Bien frío. Escribe en las instrucciones el sabor que prefieres.",
      precio: 30, img: "", etiquetas: [], agotado: false, opciones: []
    },
    {
      id: "agua-sabor", cat: "bebidas", nombre: "Agua de Sabor",
      desc: "Agua fresca del día.",
      precio: 30, img: "", etiquetas: [], agotado: false,
      opciones: [
        { id: "tamano", titulo: "Tamaño", tipo: "variante", requerido: true, items: [
          { nombre: "1/2 litro", precio: 30 }, { nombre: "1 litro", precio: 50 } ] }
      ]
    },

    /* ===== EXTRAS ===== */
    {
      id: "salsa-aderezo-extra", cat: "extras", nombre: "Salsa o Aderezo Extra",
      desc: "Porción extra de tu salsa o aderezo favorito.",
      precio: 20, img: "", etiquetas: [], agotado: false,
      opciones: [
        { id: "tamano", titulo: "Tamaño", tipo: "variante", requerido: true, items: [
          { nombre: "2 oz", precio: 20 }, { nombre: "4 oz", precio: 30 } ] },
        { id: "tipo", titulo: "¿Cuál quieres?", tipo: "unica", requerido: true, items: [
          { nombre: "Buffalo", precio: 0 }, { nombre: "BBQ", precio: 0 }, { nombre: "Mango Habanero", precio: 0 }, { nombre: "Aderezo de la casa", precio: 0 } ] }
      ]
    }
  ]
};
