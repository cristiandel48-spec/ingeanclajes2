// Fuente unica de verdad de la navegacion.
// Para agregar una pantalla: anadir una entrada aqui y su componente en
// el registro de App.jsx. Nada mas necesita cambiar.

const ico = (paths) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {paths}
  </svg>
);

export const ICONS = {
  agenda: ico(<><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><circle cx="8" cy="14" r="1.1"/><circle cx="12" cy="14" r="1.1"/><circle cx="16" cy="14" r="1.1"/><circle cx="8" cy="18" r="1.1"/><circle cx="12" cy="18" r="1.1"/></>),
  // Lista de chequeo: renglones con su casilla marcada.
  tareas: ico(<><path d="M3.5 6.5l1.5 1.5 3-3"/><line x1="11" y1="7" x2="21" y2="7"/><path d="M3.5 12.5l1.5 1.5 3-3"/><line x1="11" y1="13" x2="21" y2="13"/><rect x="3.5" y="16.5" width="4" height="4" rx="1"/><line x1="11" y1="19" x2="21" y2="19"/></>),
  // Libro abierto.
  guia: ico(<><path d="M12 6.5C10.3 5.2 8 4.5 4 4.5v13c4 0 6.3.7 8 2 1.700-1.300 4-2 8-2v-13c-4 0-6.300.7-8 2z"/><line x1="12" y1="6.5" x2="12" y2="19.5"/></>),
  dashboard: ico(<><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></>),
  radar: ico(<><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/><line x1="12" y1="3" x2="12" y2="12"/><line x1="12" y1="12" x2="19" y2="7"/></>),
  cotizacion: ico(<><path d="M6 2h8l5 5v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z"/><path d="M14 2v6h6"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="14" y2="17"/></>),
  // Signo de porcentaje: lo que se gana sobre cada venta.
  comisiones: ico(<><line x1="18.5" y1="5.5" x2="5.5" y2="18.5"/><circle cx="7" cy="7" r="2.6"/><circle cx="17" cy="17" r="2.6"/></>),
  clientes: ico(<><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><circle cx="17" cy="8" r="2.6"/><path d="M17.5 14.6c2.4.4 3.9 2.2 3.9 5.4"/></>),
  obras: ico(<><rect x="4" y="3" width="10" height="18" rx="1.5"/><rect x="14" y="9" width="6" height="12" rx="1.5"/><line x1="7" y1="7" x2="7" y2="7.01"/><line x1="11" y1="7" x2="11" y2="7.01"/><line x1="7" y1="11" x2="7" y2="11.01"/><line x1="11" y1="11" x2="11" y2="11.01"/></>),
  fototeca: ico(<><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></>),
  // Etiqueta de precio.
  catalogo: ico(<><path d="M20.6 12.6 12.7 20.5a1.8 1.8 0 0 1-2.5 0l-6.7-6.7a1.8 1.8 0 0 1-.5-1.3V4.8c0-1 .8-1.8 1.8-1.8h7.7c.5 0 1 .2 1.3.5l6.8 6.8c.7.7.7 1.7 0 2.3z"/><circle cx="8" cy="8" r="1.4"/></>),
  // Caja isometrica: bienes y equipos propios de la empresa.
  inventario: ico(<><path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3z"/><path d="M4 7.5 12 12l8-4.5"/><path d="M12 12v9"/></>),
  // La burbuja de WhatsApp, dibujada con el mismo trazo que las demas para que
  // no desentone: el logotipo oficial es macizo y aqui todos son de linea.
  whatsapp: ico(<><path d="M3.5 20.5l1.3-4.4A8.2 8.2 0 1 1 8 19.3l-4.5 1.2z"/><path d="M9 9.2c.2 1 .7 2 1.4 2.8.8.8 1.7 1.3 2.7 1.6l.9-1.1c.2-.2.4-.2.6-.1l1.7.8c.2.1.3.3.3.5-.1.9-.9 1.6-1.8 1.5a7.7 7.7 0 0 1-6.8-6.8c-.1-.9.6-1.7 1.5-1.8.2 0 .4.1.5.3l.8 1.7c.1.2.1.4-.1.6z"/></>),
  pagos: ico(<><rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18"/><circle cx="16.5" cy="14.5" r="1.2"/></>),
  certificaciones: ico(<><path d="M12 3l7 3v6c0 4.5-3 7.7-7 9-4-1.3-7-4.5-7-9V6z"/><path d="M9 12l2 2 4-4"/></>),
  vencimientos: ico(<><circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2.5"/><path d="M5 3 2.5 5.5"/><path d="M19 3l2.5 2.5"/></>),
  informes: ico(<><rect x="5" y="4" width="14" height="17" rx="2"/><rect x="8.5" y="2" width="7" height="3.5" rx="1"/><line x1="8" y1="11" x2="16" y2="11"/><line x1="8" y1="15" x2="16" y2="15"/><line x1="8" y1="19" x2="13" y2="19"/></>),
  proveedores: ico(<><path d="M6 2h12v19l-2.5-1.5L13 21l-2.5-1.5L8 21l-2-19z"/><line x1="9" y1="7" x2="15" y2="7"/><line x1="9" y1="11" x2="15" y2="11"/><line x1="9" y1="15" x2="13" y2="15"/></>),
  contabilidad: ico(<><rect x="5" y="2" width="14" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="10.5" x2="8" y2="10.51"/><line x1="12" y1="10.5" x2="12" y2="10.51"/><line x1="16" y1="10.5" x2="16" y2="10.51"/></>),
  nomina: ico(<><rect x="2" y="6" width="20" height="12" rx="2.5"/><circle cx="12" cy="12" r="3"/><line x1="6" y1="9" x2="6" y2="9.01"/><line x1="18" y1="15" x2="18" y2="15.01"/></>),
  horarios: ico(<><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></>),
  financiero: ico(<><line x1="4" y1="20" x2="4" y2="10"/><line x1="10" y1="20" x2="10" y2="4"/><line x1="16" y1="20" x2="16" y2="13"/><line x1="21" y1="20" x2="3" y2="20"/></>),
  usuarios: ico(<><circle cx="9" cy="8" r="3.4"/><path d="M2.5 20c0-3.5 2.9-5.8 6.5-5.8s6.5 2.3 6.5 5.8"/><circle cx="18.5" cy="6.5" r="2"/><path d="M18.5 11v4"/><path d="M16.5 13h4"/></>),
  auditoria: ico(<><path d="M4 4h13l3 3v13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><circle cx="11" cy="12" r="3"/><path d="M13.2 14.2 16 17"/></>),
};

// El color del cuadro de cada modulo en el menu, como los iconos de Ajustes
// del Sistema en el Mac: se reconoce el modulo por el color antes de leerlo.
// Los que no estan aqui salen en gris.
export const ICON_COLORS = {
  dashboard: "#E0342A",
  tareas: "#F5A300",
  guia: "#5B6B8C",
  agenda: "#FF375F",
  cotizacion: "#0A84FF",
  comisiones: "#0E7C86",
  clientes: "#5E5CE6",
  catalogo: "#30B0C7",
  inventario: "#00A878",
  obras: "#FF7A00",
  horarios: "#AF52DE",
  nomina: "#A2845E",
  fototeca: "#E64AA6",
  informes: "#0FA3E0",
  certificaciones: "#28B446",
  vencimientos: "#F2B100",
  usuarios: "#8E8E93",
  auditoria: "#636366",
};

// Secciones del menu. `label` es el nombre visible; `short` se usa en la
// barra superior movil cuando el nombre largo no cabe.
export const NAV_SECTIONS = [
  {
    title: "General",
    items: [
      { id: "dashboard", label: "Dashboard" },
      // Lista personal de cada usuario: la ven todos y cada quien solo la suya.
      { id: "tareas", label: "Mis tareas y recordatorios", short: "Mis tareas" },
      // Que hace el programa y como se usa. La ven todos (MODULOS_MINIMOS).
      { id: "guia", label: "Guía del programa", short: "Guía" },
    ],
  },
  {
    title: "Comercial y proyectos",
    items: [
      { id: "agenda", label: "Recordatorio de agendas y visitas en obra", short: "Recordatorio de agendas" },
      { id: "cotizacion", label: "Cotizaciones" },
      // Lo que se causa por cada cotizacion aprobada. Solo administradores
      // (MODULOS_SOLO_ADMIN en lib/permisos.js).
      { id: "comisiones", label: "Comisiones de ventas", short: "Comisiones" },
      { id: "clientes", label: "Clientes" },
      // Los precios de los que salen todas las cotizaciones.
      { id: "catalogo", label: "Catálogo y precios", short: "Catálogo" },
      { id: "obras", label: "Ejecución de obra", short: "Obras" },
      // Los horarios se arman al lado de la obra: es donde se decide quien va
      // a cada sitio y se le avisa.
      { id: "horarios", label: "Horarios" },
      // De nomina vuelve solo el area de personal: las fichas de la gente que
      // despues se asigna a la obra y a los turnos. El resto del proceso
      // (liquidacion, nominas generadas, colillas y planilla) sigue apagado.
      { id: "nomina", label: "Personal y empleados", short: "Personal" },
      { id: "inventario", label: "Inventario" },
      { id: "fototeca", label: "Fototeca de obras", short: "Fototeca" },
    ],
  },
  {
    title: "Calidad y entregables",
    // En el orden en que se generan: el informe documenta el trabajo, el
    // certificado se apoya en el, y el vencimiento vigila la recertificacion.
    items: [
      { id: "informes", label: "Informes de actividades", short: "Informes" },
      { id: "certificaciones", label: "Certificaciones" },
      { id: "vencimientos", label: "Vencimientos" },
    ],
  },
  {
    title: "Sistema",
    items: [
      { id: "usuarios", label: "Usuarios y permisos", short: "Usuarios" },
      { id: "auditoria", label: "Auditoría y registro de cambios", short: "Auditoría" },
    ],
  },
];

export const NAV_ITEMS = NAV_SECTIONS.flatMap((section) =>
  section.items.map((item) => ({ ...item, section: section.title }))
);

export const NAV_BY_ID = Object.fromEntries(NAV_ITEMS.map((item) => [item.id, item]));

export const getScreenTitle = (id) => NAV_BY_ID[id]?.label || "Dashboard";
export const getScreenSection = (id) => NAV_BY_ID[id]?.section || "";
// Nombre corto para la barra superior del telefono. `short` estaba definido
// desde el principio y no lo leia nadie: en movil se recortaban con puntos
// suspensivos nombres como «Recordatorio de agendas y visitas en obra».
export const getScreenShort = (id) => NAV_BY_ID[id]?.short || getScreenTitle(id);
