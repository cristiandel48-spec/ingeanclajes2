import { useEffect, useRef, useState } from "react";
import { Button, EmptyState, Icono, Sheet } from "../../components/ui";
import CreditoDesarrollo from "../../components/CreditoDesarrollo";
import { DecoracionImagenNavidad, GorroNavidad } from "../../components/DecoracionNavidad";
import logoIa from "../../assets/logo-ia.png";
import { useIsMobile } from "../../hooks/useMediaQuery";
import { today } from "../../lib/format";
import { obrasMasNuevasPrimero } from "../../lib/identificadores";
import { normalizarNombrePropio } from "../../lib/normalizarEntrada";
import { FUENTE } from "../../styles/designTokens";
import { PildoraDesplegable } from "./ListaDesplegable";
import { opcionesDeObra } from "./opcionesDeLista";
import { useSugerencias } from "./useSugerencias";

// Planilla «Actividades y clientes» del dia: edicion directa en pantalla
// (tabla limpia estilo Apple en escritorio y tarjetas tactiles en celular) y
// exportacion como imagen PNG lista para el grupo de WhatsApp.
//
// Usa los mismos tokens de color y tipografia (Inter / Apple) que toda la
// aplicacion. En la copia que se fotografia para WhatsApp (.hor-planilla--imagen)
// se fijan valores de papel claro para que salga nitida incluso en modo oscuro.

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

const fechaLarga = (iso) => {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso || "";
  return `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}, ${d.getFullYear()}`;
};

const sumarDias = (iso, n) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const hora12 = (hhmm) => {
  const [hs, ms = "00"] = String(hhmm || "").trim().split(":");
  const h = Number(hs);
  if (!hs || Number.isNaN(h)) return "";
  return `${((h + 11) % 12) + 1}:${ms.padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
};

const ENCUENTRO_POR_DEFECTO = "Salida desde la oficina";
// Lo que se sugiere al escribir el punto de encuentro (useSugerencias.jsx).
const ENCUENTROS_SUGERIDOS = [ENCUENTRO_POR_DEFECTO, "Llegada a la obra"];
const INICIO_POR_DEFECTO = "07:00";

const limpio = (v) => String(v ?? "").trim();
const inicioDelTurno = (turno) => limpio(turno).split("-")[0].trim();
const distintos = (lista) => [...new Set(lista)];

const etiquetaTrabajador = (e) => {
  const base = limpio(e?.nombre) || "—";
  const nombre = base === base.toUpperCase() && base.length > 3 ? normalizarNombrePropio(base) : base;
  return /\bSST\b|SEGURIDAD/i.test(String(e?.cargo || "")) ? `${nombre} · SST` : nombre;
};

const direccionDe = (o) => [limpio(o?.direccion), limpio(o?.ciudad)].filter(Boolean).join(", ");
// Dejar escrita la misma direccion de la obra no es una correccion: se guarda
// vacio, para que la fila siga a la obra si alguien la arregla alla.
const mismaDireccion = (a, b) =>
  limpio(a).toLowerCase().replace(/\s+/g, " ") === limpio(b).toLowerCase().replace(/\s+/g, " ");

// El nombre de la obra, cuando no es el mismo del cliente.
const nombreDeObra = (o) => {
  const cliente = limpio(o?.cliente);
  const proyecto = limpio(o?.proyecto);
  return proyecto && proyecto.toLowerCase() !== cliente.toLowerCase() ? proyecto : "";
};

// En «Agregar obra» se elige la obra, con su codigo, y no solo el cliente: un
// cliente puede tener varias, y los trabajadores de la fila viajan a la obra
// elegida en «Ejecucion de obra». Como se arma cada renglon de esa lista esta
// en opcionesDeLista.js; llegan las mas nuevas primero.

// La imagen que va al grupo de WhatsApp lleva valores fijos, no variables de
// tema: tiene que salir igual en modo claro y oscuro.
// Los dos colores del logotipo: el grafito de las letras llena la cabecera y
// el rojo (--accent del tema claro en designTokens) queda de acento.
const GRAFITO = "#1d1d1f";
const ROJO_CORPORATIVO = "#E0342A";
// El mismo rojo, mas oscuro: para texto sobre fondo claro y para el hover.
const ROJO_OSCURO = "#C42B22";
// Tipografia Apple: San Francisco donde existe (iPhone, iPad, Mac). En
// Windows y Android no esta instalada y no se puede distribuir, asi que cae
// en Inter, que es la mas cercana y ya viene con la aplicacion.
const FUENTE_IMAGEN = "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'Inter', 'Helvetica Neue', 'Segoe UI', Roboto, Arial, sans-serif";

const ESTILOS_PLANILLA = `
  .hor-shell {
    background: #ffffff;
    color: #1d1d1f;
    border: 1px solid #e5e5ea;
    border-radius: 18px;
    overflow: hidden;
    font-family: ${FUENTE};
    -webkit-font-smoothing: antialiased;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04), 0 8px 24px rgba(0, 0, 0, 0.05);
  }

  /* ── Cabecera grafito con filete rojo: los dos colores del logotipo ──
     Todo lo que vive dentro (botones, flechas, atajos) va pensado para
     fondo oscuro: blanco translucido en reposo, blanco pleno al elegirlo. */
  .hor-head {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px 20px;
    background: ${GRAFITO};
    border-bottom: 3px solid ${ROJO_CORPORATIVO};
  }
  /* Una sola fila: titulo, fecha, acciones y, al fondo a la derecha, los
     atajos Hoy / Mañana. Antes la fecha y los atajos iban en una segunda
     fila y la cabecera ocupaba el doble de alto. Si la pantalla no da el
     ancho, lo que no cabe baja a otra fila en vez de apretarse. */
  .hor-head__top {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px 12px;
  }
  .hor-head__marca {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    flex: none;
  }
  .hor-head__acciones {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }
  .ui-hor-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 34px;
    padding: 0 14px;
    border-radius: 980px;
    font-family: inherit;
    font-size: 13px;
    font-weight: 600;
    line-height: 1;
    white-space: nowrap;
    cursor: pointer;
    transition: background var(--transicion-rapida), border-color var(--transicion-rapida),
                color var(--transicion-rapida), transform var(--transicion-rapida), box-shadow var(--transicion-rapida);
  }
  .ui-hor-btn:active:not(:disabled) { transform: scale(0.975); }
  .ui-hor-btn--ghost {
    background: rgba(255, 255, 255, 0.12);
    border: 1px solid rgba(255, 255, 255, 0.22);
    color: #ffffff;
  }
  .ui-hor-btn--ghost:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.2);
    border-color: rgba(255, 255, 255, 0.34);
  }
  .ui-hor-btn--primary {
    background: ${ROJO_CORPORATIVO};
    border: 1px solid ${ROJO_CORPORATIVO};
    color: #ffffff;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.24);
  }
  .ui-hor-btn--primary:hover:not(:disabled) {
    background: ${ROJO_OSCURO};
    border-color: ${ROJO_OSCURO};
  }
  .ui-hor-btn--secondary {
    background: #ffffff;
    border: 1px solid #ffffff;
    color: #1d1d1f;
  }
  .ui-hor-btn--secondary:hover:not(:disabled) {
    background: #ececf0;
    border-color: #ececf0;
  }
  .hor-head__punto {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: ${ROJO_CORPORATIVO};
    flex: none;
  }
  .hor-head__titulo {
    margin: 0;
    font-size: 17px;
    line-height: 22px;
    font-weight: 700;
    letter-spacing: -0.015em;
    color: #ffffff;
  }
  .hor-head__cuenta {
    display: inline-flex;
    align-items: center;
    padding: 3px 10px;
    border-radius: 980px;
    background: rgba(255, 255, 255, 0.14);
    color: #ffffff;
    font-size: 12px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .hor-head .ui-seg {
    background: rgba(255, 255, 255, 0.12);
  }
  .hor-head .ui-seg__op {
    color: rgba(255, 255, 255, 0.76);
  }
  .hor-head .ui-seg__op[aria-selected="true"] {
    background: #ffffff;
    color: #1d1d1f;
  }

  /* ── Navegacion unificada de fecha (vive en la misma fila del titulo) ── */
  .hor-nav__grupo {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px;
    background: rgba(255, 255, 255, 0.1);
    border: 1px solid rgba(255, 255, 255, 0.18);
    border-radius: 980px;
    max-width: 100%;
    flex: none;
  }
  /* El margen automatico los lleva al borde derecho, esten en la fila del
     titulo o hayan bajado a la siguiente. */
  .hor-nav__atajos {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    margin-left: auto;
  }
  .ui-hor-flecha {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: transparent;
    color: rgba(255, 255, 255, 0.78);
    cursor: pointer;
    flex: none;
    transition: background var(--transicion-rapida), color var(--transicion-rapida);
  }
  .ui-hor-flecha:hover {
    background: rgba(255, 255, 255, 0.16);
    color: #ffffff;
  }
  .ui-hor-chip {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    height: 30px;
    padding: 0 13px;
    border: 1px solid transparent;
    border-radius: 980px;
    background: transparent;
    color: rgba(255, 255, 255, 0.78);
    font-family: inherit;
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
    transition: background var(--transicion-rapida), color var(--transicion-rapida), box-shadow var(--transicion-rapida);
  }
  .ui-hor-chip:hover {
    color: #ffffff;
  }
  .ui-hor-chip--activo,
  .ui-hor-chip--activo:hover {
    background: #ffffff;
    color: #1d1d1f;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
  }
  .hor-nav__seg {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 3px;
    border-radius: 980px;
    background: rgba(255, 255, 255, 0.1);
    border: 1px solid rgba(255, 255, 255, 0.18);
  }

  /* ── Botones nativos de Hora y Fecha (tactiles en iOS/Android y clic en PC) ── */
  .ui-hor-picker {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 32px;
    padding: 4px 12px;
    border-radius: 980px;
    font-family: inherit;
    font-size: 12.5px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    line-height: 1.2;
    white-space: nowrap;
    cursor: pointer;
    user-select: none;
    transition: background var(--transicion-rapida), border-color var(--transicion-rapida),
                color var(--transicion-rapida), transform var(--transicion-rapida);
  }
  .ui-hor-picker:active {
    transform: scale(0.98);
  }
  .ui-hor-picker--fecha-head {
    border: 1px solid transparent;
    background: transparent;
    color: #ffffff;
    font-size: 13.5px;
    font-weight: 600;
    padding: 4px 10px;
  }
  .ui-hor-picker--fecha-head svg { color: #ffffff; }
  .ui-hor-picker--fecha-head:hover {
    background: rgba(255, 255, 255, 0.14);
  }
  /* La hora es el dato que la cuadrilla busca primero: es lo unico de la
     tabla que lleva el rojo. Lo demas va en grises para no competirle. */
  .ui-hor-picker--hora {
    background: #fdeceb;
    color: ${ROJO_OSCURO};
    border: 1px solid #f7cfcb;
  }
  .ui-hor-picker--hora:hover {
    background: #fbdcd9;
    border-color: #f0b3ad;
  }
  .ui-hor-picker--hora-vacia {
    background: #f5f5f7;
    color: #515154;
    border: 1px solid #e0e0e5;
  }
  .ui-hor-picker--hora-vacia:hover {
    background: #ececf0;
    color: #1d1d1f;
  }
  .ui-hor-picker--fecha {
    background: #ffffff;
    color: #1d1d1f;
    border: 1px solid #e0e0e5;
  }
  .ui-hor-picker--fecha:hover {
    background: #f5f5f7;
    border-color: #c7c7cc;
  }
  .ui-hor-picker--select {
    background: #f5f5f7;
    color: #1d1d1f;
    border: 1px solid #e0e0e5;
    min-height: 34px;
    padding: 5px 12px;
  }
  .ui-hor-picker--select:hover {
    background: #ececf0;
    border-color: #c7c7cc;
  }
  .ui-hor-picker--bloque {
    width: 100%;
    box-sizing: border-box;
    min-height: 44px;
    font-size: 14px;
    padding: 8px 14px;
  }
  .ui-hor-picker:focus-within {
    outline: 2px solid #1d1d1f;
    outline-offset: 2px;
  }
  .hor-native-overlay {
    position: absolute !important;
    inset: 0 !important;
    width: 100% !important;
    height: 100% !important;
    max-width: none !important;
    min-height: 0 !important;
    opacity: 0 !important;
    cursor: pointer !important;
    margin: 0 !important;
    padding: 0 !important;
    border: 0 !important;
    font-size: 16px !important;
    z-index: 2;
  }

  /* ── Tabla limpia estilo Apple, en blanco y grises neutros ── */
  .hor-marco-tabla {
    width: 100%;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    box-sizing: border-box;
  }
  .hor-tabla {
    width: 100%;
    min-width: 960px;
    border-collapse: collapse;
    table-layout: auto;
    font-family: ${FUENTE};
  }
  .hor-tabla th {
    background: #f5f5f7;
    color: #6e6e73;
    font-weight: 600;
    font-size: 11.5px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    text-align: left;
    padding: 11px 14px;
    border-bottom: 1px solid #e5e5ea;
    border-right: 1px solid #e5e5ea;
    white-space: nowrap;
  }
  .hor-tabla th:last-child { border-right: none; }
  .hor-tabla th.hor-col-centro,
  .hor-tabla td.hor-col-centro { text-align: center; }

  .hor-tabla td {
    position: relative;
    background: #ffffff;
    color: #1d1d1f;
    font-size: 13.5px;
    font-weight: 400;
    line-height: 1.5;
    vertical-align: middle;
    padding: 16px 14px;
    border-bottom: 1px solid #e5e5ea;
    border-right: 1px solid #e5e5ea;
    overflow-wrap: break-word;
    word-break: normal;
    transition: background var(--transicion-rapida);
  }
  .hor-tabla td:last-child { border-right: none; }
  .hor-tabla tbody tr:last-child td { border-bottom: none; }
  .hor-tabla tbody tr.hor-fila-datos:nth-child(even) td { background: #fafafa; }
  .hor-tabla tbody tr.hor-fila-datos:hover td { background: #f5f5f7; }
  .hor-tabla tbody tr.hor-fila-nueva td { background: #fcfcfd; }

  .hor-cliente {
    display: block;
    font-weight: 600;
    font-size: 14px;
    color: #1d1d1f;
    letter-spacing: -0.008em;
  }
  .hor-proyecto {
    display: block;
    margin-top: 2px;
    font-size: 12px;
    color: #86868b;
  }
  .hor-direccion {
    font-size: 13px;
    color: #515154;
  }
  /* Codigo de la obra bajo el cliente: dice a cual obra viajan los
     trabajadores cuando el cliente tiene varias. Solo en pantalla. */
  .hor-obra-codigo {
    display: inline-block;
    margin-top: 5px;
    padding: 1px 7px;
    border-radius: 6px;
    background: #f5f5f7;
    color: #515154;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.02em;
  }
  .ui-hor-enlace {
    display: block;
    margin-top: 6px;
    padding: 2px 0;
    border: none;
    background: transparent;
    color: ${ROJO_OSCURO};
    font: inherit;
    font-size: 12px;
    font-weight: 600;
    text-align: left;
    cursor: pointer;
  }
  .ui-hor-enlace:hover, .ui-hor-enlace:focus-visible { text-decoration: underline; }
  .hor-cifra {
    display: inline-block;
    font-size: 18px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.02em;
    color: #1d1d1f;
  }
  .hor-vacio { color: #c7c7cc; }
  .hor-sin-datos {
    padding: 22px 16px !important;
    text-align: center !important;
    color: #86868b !important;
    font-size: 13px !important;
    background: #fafafa !important;
  }

  /* ── Edicion inline limpia ── */
  .hor-celda {
    display: block;
    min-height: 24px;
    margin: -4px -6px;
    padding: 5px 8px;
    border: 1px solid transparent;
    border-radius: 10px;
    cursor: text;
    outline: none;
    transition: background var(--transicion-rapida), border-color var(--transicion-rapida);
  }
  .hor-celda:hover, .hor-celda:focus-visible {
    background: #f5f5f7;
    border-color: #d2d2d7;
  }
  .hor-celda--linea { display: inline-flex; align-items: center; gap: 5px; margin: 0; }
  .hor-celda__ph {
    color: #a1a1a6;
    font-size: 13px;
    font-weight: 400;
  }
  .hor-input {
    display: block;
    width: 100%;
    box-sizing: border-box;
    font-family: inherit;
    font-size: 14px;
    color: #1d1d1f;
    background: #ffffff;
    border: 1.5px solid #1d1d1f;
    border-radius: 10px;
    padding: 6px 10px;
    outline: none !important;
    box-shadow: 0 0 0 3px rgba(0, 0, 0, 0.1) !important;
  }
  .hor-input::placeholder { color: #a1a1a6; }

  /* ── Chips de trabajadores ── */
  .hor-trabs-lista {
    display: flex;
    flex-direction: column;
    gap: 5px;
    align-items: flex-start;
  }
  .hor-trab-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 6px 4px 11px;
    border-radius: 980px;
    background: #f5f5f7;
    color: #1d1d1f;
    font-size: 12.5px;
    font-weight: 500;
    line-height: 1.3;
    max-width: 100%;
  }
  .hor-trab-chip__nombre {
    white-space: nowrap;
  }
  .ui-hor-x {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: transparent;
    color: #86868b;
    font-size: 14px;
    line-height: 1;
    cursor: pointer;
    flex: none;
    transition: background var(--transicion-rapida), color var(--transicion-rapida);
  }
  .ui-hor-x:hover, .ui-hor-x:focus-visible {
    background: #ffe5e5;
    color: #d70015;
  }
  .ui-hor-x--fila {
    position: absolute;
    top: 8px;
    right: 8px;
    width: 26px;
    height: 26px;
    opacity: 0.55;
  }
  .hor-tabla tr:hover .ui-hor-x--fila { opacity: 1; }

  /* ── Columna Fecha y Hora ── */
  .hor-fecha-bloque {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    text-align: center;
  }
  .hor-fecha-texto {
    font-size: 13px;
    font-weight: 600;
    color: #1d1d1f;
  }
  .hor-encuentro-texto {
    font-size: 12px;
    color: #515154;
  }
  .hor-acciones-fecha {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 6px;
    margin-top: 2px;
  }

  .hor-pista {
    display: block;
    margin-top: 6px;
    font-size: 12px;
    font-weight: 500;
    color: #b54708;
  }
  .hor-pista--suave { color: #a1a1a6; font-weight: 400; }

  /* ── Vista Tarjetas Apple para Celular (misma paleta neutra) ── */
  .hor-cards {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 12px;
    background: #f5f5f7;
  }
  .hor-card {
    background: #ffffff;
    border: 1px solid #e5e5ea;
    border-radius: 16px;
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .hor-card--nueva {
    background: #ffffff;
    border: 1px solid #d2d2d7;
  }
  .hor-card__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
  }
  .hor-card__label {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: #6e6e73;
    margin-bottom: 5px;
  }
  .hor-card__grid2 {
    display: grid;
    grid-template-columns: minmax(0, 2.2fr) minmax(88px, 1fr);
    gap: 10px;
  }
  .hor-card__panel {
    background: #fafafa;
    border: 1px solid #ececf0;
    border-radius: 12px;
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .hor-card__pickers {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .hor-card__chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 8px;
  }
  .hor-card .hor-trab-chip {
    padding: 6px 8px 6px 12px;
    font-size: 13px;
  }
  .hor-card .ui-hor-x {
    width: 28px;
    height: 28px;
    font-size: 16px;
  }
  .hor-card .hor-input {
    font-size: 16px;
    padding: 9px 12px;
  }
  .hor-card .ui-hor-picker {
    min-height: 40px;
    width: 100%;
    box-sizing: border-box;
    font-size: 13px;
    padding: 6px 10px;
  }
  .hor-card-input {
    width: 100%;
    box-sizing: border-box;
    height: 42px;
    padding: 0 12px;
    border-radius: 12px;
    border: 1px solid #e5e5ea;
    background: #fafafa;
    color: #1d1d1f;
    font-family: inherit;
    font-size: 16px;
    transition: background var(--transicion-rapida), border-color var(--transicion-rapida);
  }
  .hor-card-input:focus {
    outline: none;
    background: #ffffff;
    border-color: #1d1d1f;
    box-shadow: 0 0 0 3px rgba(0, 0, 0, 0.1);
  }
  .hor-card-input::placeholder { color: #a1a1a6; }

  /* ── Pie de acciones de la planilla ── */
  .hor-pie {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
    padding: 12px 18px;
    background: #fafafa;
    border-top: 1px solid #e5e5ea;
  }
  .hor-pie__acciones {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  /* ── Espejo oculto para exportar PNG cuando el celular esta en vista Tarjetas ── */
  .hor-export-offscreen {
    position: fixed;
    left: -10000px;
    top: 0;
    width: 1120px;
    pointer-events: none;
    z-index: -1;
  }

  /* ── La hoja fotografiada para WhatsApp ──
     Es la cara de la empresa en el grupo: cabecera grafito con filete rojo,
     el resto en blanco y grises neutros, y tipografia del sistema Apple. La
     planilla en pantalla usa la misma paleta; aqui se fija para la foto. */
  .hor-shell.hor-planilla--imagen {
    position: absolute;
    left: 0;
    top: 0;
    margin: 0;
    width: 1120px;
    min-width: 0;
    border-radius: 0;
    border: 1px solid #e5e5ea;
    box-shadow: none;
    overflow: visible;
    background: #ffffff;
    color: #1d1d1f;
  }
  .hor-shell.hor-planilla--imagen,
  .hor-planilla--imagen .hor-tabla { font-family: ${FUENTE_IMAGEN}; }
  .hor-planilla--imagen .hor-head {
    background: ${GRAFITO};
    border-bottom: 3px solid ${ROJO_CORPORATIVO};
    align-items: center;
    text-align: center;
    padding: 20px 24px 17px;
    gap: 5px;
  }
  /* La marca y el credito del sistema: solo existen en la imagen. En
     pantalla la planilla ya vive dentro de la aplicacion, que trae su marca. */
  .hor-marca__lado,
  .hor-marca__razon,
  .hor-navidad { display: none; }
  .hor-planilla--imagen .hor-navidad { display: block; }
  /* Con los bombillos colgados arriba, la cabecera baja un poco su texto. */
  .hor-planilla--imagen .hor-head:has(.hor-navidad) { padding-top: 40px; }
  .hor-planilla--imagen .hor-head { position: relative; }
  /* En fin de año el logo se centra en el espacio que queda bajo los
     bombillos, a la altura del titulo, y el credito del sistema baja al
     fondo de la cabecera, sobre la linea roja. */
  .hor-planilla--imagen .hor-head:has(.hor-navidad) .hor-marca__lado {
    top: 34px;
    bottom: 0;
  }
  .hor-planilla--imagen .hor-head:has(.hor-navidad) .hor-marca__lado > :last-child {
    position: absolute;
    left: 0;
    bottom: 8px;
    white-space: nowrap;
  }
  /* El isotipo y, debajo, el credito del sistema van a la izquierda de la
     cabecera, centrados en su alto y fuera del flujo: el titulo sigue
     centrado en la hoja. */
  .hor-planilla--imagen .hor-marca__lado {
    position: absolute;
    left: 30px;
    top: 0;
    bottom: 0;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    gap: 7px;
  }
  /* Ficha blanca redondeada: la «i» del isotipo es del mismo grafito que la
     cabecera y sin ella no se veria. */
  .hor-marca__logo {
    display: block;
    box-sizing: content-box;
    height: 36px;
    width: auto;
    padding: 7px 10px;
    background: #ffffff;
    border-radius: 13px;
  }
  .hor-planilla--imagen .hor-marca__razon {
    display: block;
    font-size: 11px;
    line-height: 14px;
    font-weight: 600;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: rgba(255, 255, 255, 0.86);
  }
  /* En la imagen el titulo va arriba y la fecha debajo, centrados: la fila
     unica es solo para la pantalla, donde ademas hay botones. */
  .hor-planilla--imagen .hor-head__top {
    flex-direction: column;
    align-items: center;
    gap: 5px;
  }
  .hor-planilla--imagen .hor-head__punto { display: none; }
  .hor-planilla--imagen .hor-head__titulo {
    font-size: 23px;
    line-height: 28px;
    font-weight: 700;
    letter-spacing: -0.022em;
    color: #ffffff;
  }
  .hor-planilla--imagen .hor-nav__grupo { border: none; background: transparent; padding: 0; }
  .hor-planilla--imagen .ui-hor-picker--fecha-head {
    color: #ffffff;
    font-size: 14px;
    font-weight: 500;
    letter-spacing: -0.006em;
  }
  .hor-planilla--imagen .ui-hor-picker--fecha-head svg { color: #ffffff; }
  .hor-planilla--imagen .hor-tabla { min-width: 0; }
  .hor-planilla--imagen .hor-tabla th {
    background: #f5f5f7;
    color: #6e6e73;
    font-size: 11px;
    border-bottom: 1px solid #e5e5ea;
    border-right: 1px solid #e5e5ea;
  }
  .hor-planilla--imagen .hor-tabla td {
    letter-spacing: -0.006em;
    border-bottom: 1px solid #e5e5ea;
    border-right: 1px solid #e5e5ea;
  }
  .hor-planilla--imagen .hor-tabla th:last-child,
  .hor-planilla--imagen .hor-tabla td:last-child { border-right: none; }
  .hor-planilla--imagen .hor-tabla tbody tr:last-child td { border-bottom: none; }
  .hor-planilla--imagen .hor-tabla tbody tr.hor-fila-datos:nth-child(even) td { background: #fafafa; }
  .hor-planilla--imagen .hor-cliente { letter-spacing: -0.012em; }
  .hor-planilla--imagen .hor-proyecto { color: #86868b; }
  .hor-planilla--imagen .hor-direccion { color: #515154; }
  .hor-planilla--imagen .hor-encuentro-texto { color: #6e6e73; }
  .hor-planilla--imagen .hor-vacio { color: #c7c7cc; }
  .hor-planilla--imagen .hor-trab-chip {
    background: transparent;
    padding: 1px 0;
    font-weight: 500;
    font-size: 13.5px;
  }
  .hor-planilla--imagen .hor-trabs-lista { align-items: center; gap: 3px; }
  .hor-planilla--imagen .hor-tabla th,
  .hor-planilla--imagen .hor-tabla td { text-align: center; }
  .hor-planilla--imagen .ui-hor-picker--hora {
    border: none;
    padding: 3px 11px;
    min-height: 26px;
    background: #fdeceb;
    color: #c42b22;
  }
  .hor-shell.hor-planilla--imagen.hor-planilla--preview {
    position: relative;
    left: auto;
    top: auto;
    border: none;
  }
  .hor-preview-marco {
    position: relative;
    width: 100%;
    overflow: hidden;
    border-radius: 12px;
    border: 1px solid #e5e5ea;
    background: #ffffff;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.06);
    cursor: zoom-in;
    transition: border-color var(--transicion-rapida), box-shadow var(--transicion-rapida);
  }
  .hor-preview-marco:hover {
    border-color: #c7c7cc;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.1);
  }
  .hor-preview-marco__escala {
    position: absolute;
    top: 0;
    left: 0;
    width: 1120px;
    transform-origin: top left;
    pointer-events: none;
  }

  /* El mismo corte de useIsMobile: desde aqui aparece el selector
     Tarjetas / Tabla y la fila unica ya no cabe. Se conserva el orden de
     siempre: titulo y acciones arriba, y debajo la fecha con sus atajos. El
     titulo crece para empujar las acciones a la derecha si comparten fila. */
  @media (max-width: 900px) {
    .hor-head__marca { flex: 1 1 auto; }
    .hor-head__acciones { order: 2; }
    .hor-nav__grupo { order: 3; }
    .hor-nav__atajos { order: 4; }
  }
  /* En celular los atajos quedan solos en su renglon: alineados a la
     izquierda, como los botones de arriba. */
  @media (max-width: 600px) {
    .hor-nav__atajos { margin-left: 0; }
  }

  @media (max-width: 768px) {
    .hor-head { padding: 14px; }
    .hor-pie { padding: 12px 14px; }
    .ui-hor-flecha { width: 36px; height: 36px; }
    .ui-hor-chip { height: 34px; padding: 0 13px; }
    .ui-hor-btn { height: 38px; padding: 0 14px; font-size: 13px; }
    .ui-hor-picker--fecha-head { font-size: 13px; padding: 6px 8px; }
    .ui-hor-x--fila { opacity: 1; width: 34px; height: 34px; }
  }
`;

// Lo que la imagen lleva y la pantalla no, todo en la cabecera: a la
// izquierda el isotipo con el credito del sistema debajo, y la razon social
// sobre el titulo. Van dentro de la hoja, ocultos por CSS, y solo aparecen
// cuando la hoja se fotografia (.hor-planilla--imagen).
function MarcaDeLaImagen() {
  return (
    <>
      {/* Fin de año (1 de diciembre - 6 de enero): bombillos arriba, nieve y
          gorro en el logo. Quietos: la imagen es una foto. */}
      <DecoracionImagenNavidad />
      <div className="hor-marca__lado">
        <span style={{ position: "relative", display: "inline-block" }}>
          <img className="hor-marca__logo" src={logoIa} alt="" />
          {/* Sin transform de CSS: html2canvas lo recortaba. */}
          <GorroNavidad giro={18} style={{ top: -19, right: -24 }} />
        </span>
        {/* Sobre grafito: mas claro que el tono «oscuro» del menu, que en una
            imagen de WhatsApp vista en el telefono no se alcanzaria a leer. */}
        <CreditoDesarrollo style={{ color: "rgba(255, 255, 255, 0.74)", textAlign: "left" }} />
      </div>
      <span className="hor-marca__razon">Ingeanclajes S.A.S.</span>
    </>
  );
}

// La decoracion de fin de año (bombillos, copos, gorro) va oculta en
// pantalla y solo aparece en la imagen. html2canvas escribe en cada SVG
// clonado TODO el estilo que tenia en pantalla, y de un elemento oculto eso
// trae giros anulados y tamaños sin calcular: el gorro salia corrido y
// cortado y los copos deformes. Se le devuelve a cada nodo el estilo con que
// lo pinto React, tomado de la hoja original (misma estructura, mismo orden).
const SEL_DECORACION = ".hor-navidad svg, .hor-navidad svg *, .navidad-gorro svg, .navidad-gorro svg *";
function restaurarDecoracion(original, copia) {
  if (!original) return;
  const origen = original.querySelectorAll(SEL_DECORACION);
  copia.querySelectorAll(SEL_DECORACION).forEach((nodo, i) => {
    const estilo = origen[i]?.getAttribute("style");
    if (estilo == null) nodo.removeAttribute("style");
    else nodo.setAttribute("style", estilo);
  });
}

// html2canvas deja escrito en cada icono el color que tenia en pantalla, y lo
// hace al clonar: antes de que la copia reciba .hor-planilla--imagen. Sin
// esto los iconos saldrian con el color que tienen en pantalla y no con el de la
// imagen. Se borra lo copiado y se fija el color que ya calcula la hoja.
function repintarIconos(doc, copia) {
  const vista = doc.defaultView;
  if (!vista) return;
  copia.querySelectorAll("svg").forEach((svg) => {
    [svg, ...svg.querySelectorAll("*")].forEach((nodo) => {
      nodo.style.removeProperty("color");
      nodo.style.removeProperty("stroke");
      nodo.style.removeProperty("fill");
    });
    svg.style.color = vista.getComputedStyle(svg).color;
  });
}

function filasDeLaPlanilla(dia, obras, empleados) {
  const porObra = new Map();
  for (const h of dia) {
    if (!porObra.has(h.obraId)) porObra.set(h.obraId, []);
    porObra.get(h.obraId).push(h);
  }
  return [...porObra.entries()].map(([obraId, turnos]) => {
    const o = obras.find((x) => x.id === obraId);
    const trabajadores = distintos(turnos.map((t) => t.empleadoId))
      .map((id) => empleados.find((e) => e.id === id))
      .filter(Boolean)
      .map((e) => ({ id: e.id, etiqueta: etiquetaTrabajador(e) }));
    const tareas = distintos(turnos.map((t) => limpio(t.tarea)));
    const cantidades = distintos(turnos.map((t) => limpio(t.cantidad)));
    const encuentros = distintos(turnos.map((t) => limpio(t.encuentro)));
    // La direccion escrita a mano en el turno manda sobre la de la obra, que
    // viene de la cotizacion y muchas veces no es la del sitio.
    const direcciones = distintos(turnos.map((t) => limpio(t.direccion)));
    const direccionBase = direccionDe(o);
    const horas = distintos(turnos.map((t) => limpio(t.turno)));
    const inicios = horas.map(inicioDelTurno).filter(Boolean).sort();
    const cliente = limpio(o?.cliente) || "Sin obra";
    const proyecto = limpio(o?.proyecto);
    return {
      obraId,
      cliente,
      proyecto: proyecto && proyecto.toLowerCase() !== cliente.toLowerCase() ? proyecto : "",
      trabajadores,
      direccionBase,
      // Nulo = cambia entre los turnos de la fila: se muestra, no se edita.
      direccion: direcciones.length === 1 ? (direcciones[0] || direccionBase) : null,
      direccionTexto: distintos(direcciones.map((x) => x || direccionBase)).filter(Boolean).join(" / "),
      direccionManual: direcciones.some(Boolean),
      tarea: tareas.length === 1 ? tareas[0] : null,
      tareaTexto: tareas.filter(Boolean).join(" / "),
      cantidad: cantidades.length === 1 ? cantidades[0] : null,
      cantidadTexto: cantidades.filter(Boolean).join(" / "),
      encuentro: encuentros.length === 1 ? encuentros[0] : null,
      encuentroTexto: distintos(encuentros.map((x) => x || ENCUENTRO_POR_DEFECTO)).join(" / "),
      inicio: horas.length === 1 ? inicioDelTurno(horas[0]) : null,
      inicioTexto: inicios[0] ? hora12(inicios[0]) : "",
    };
  });
}

const VARIA = "Este dato cambia entre los turnos de la fila. Edítalo abajo en «Turnos del día».";

function CeldaTexto({
  valor, mostrar, placeholder, onGuardar, sugerencias, maxLength = 160,
  etiqueta, enLinea = false, claseTexto, icono = null,
}) {
  const [editando, setEditando] = useState(false);
  const [borrador, setBorrador] = useState("");
  const cerrado = useRef(false);

  // `texto`: lo que se guarda. Por defecto, lo escrito; al tocar una
  // sugerencia, la sugerencia (el borrador aun no la tiene).
  const cerrar = (guardar, texto = borrador) => {
    if (cerrado.current) return;
    cerrado.current = true;
    setEditando(false);
    const nuevo = limpio(texto);
    if (guardar && nuevo !== valor) onGuardar(nuevo);
  };
  // Tocar una sugerencia la deja guardada de una vez: es lo que se queria.
  const sug = useSugerencias({ sugerencias, texto: borrador, onElegir: (s) => cerrar(true, s) });

  if (valor === null) {
    return <span title={VARIA} className={claseTexto}>{mostrar}</span>;
  }

  const abrir = () => {
    cerrado.current = false;
    setBorrador(valor);
    setEditando(true);
  };

  if (editando) {
    return (
      <>
        <input
          autoFocus
          className="hor-input no-full-width"
          value={borrador}
          autoComplete="off"
          maxLength={maxLength}
          placeholder={placeholder}
          aria-label={etiqueta}
          onFocus={sug.alEnfocar}
          onChange={(e) => { setBorrador(e.target.value); sug.alEscribir(); }}
          onBlur={() => { sug.alSalir(); cerrar(true); }}
          onKeyDown={(e) => {
            if (sug.alTeclear(e)) return;
            if (e.key === "Enter") { e.preventDefault(); cerrar(true); }
            if (e.key === "Escape") { e.preventDefault(); cerrar(false); }
          }}
        />
        {sug.lista}
      </>
    );
  }

  const texto = mostrar ?? valor;
  return (
    <div
      role="button"
      tabIndex={0}
      className={`hor-celda${enLinea ? " hor-celda--linea" : ""}`}
      title="Clic para escribir"
      aria-label={`${etiqueta}: ${texto || "vacío"}. Clic para escribir`}
      onClick={abrir}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " " || e.key === "F2") { e.preventDefault(); abrir(); }
      }}
    >
      {icono && <span data-html2canvas-ignore="true" style={{ color: "var(--text-tertiary)", display: "inline-flex" }}>{icono}</span>}
      {texto
        ? <span className={claseTexto}>{texto}</span>
        : <span className="hor-celda__ph" data-html2canvas-ignore="true">{placeholder}</span>}
    </div>
  );
}

// Campo con borrador local para la vista de tarjetas moviles: guarda al salir
// o pulsar Enter sin perder el foco en cada tecla.
function CampoTarjeta({
  valor, placeholder, onGuardar, sugerencias, maxLength = 160, etiqueta, disabled = false,
}) {
  const [borrador, setBorrador] = useState(valor ?? "");
  const [enfocado, setEnfocado] = useState(false);
  const campo = useRef(null);
  // Al tocar una sugerencia ya se guardo: el `blur` que sigue no debe volver
  // a guardar lo que estaba escrito a medias.
  const yaGuardado = useRef(false);

  const visible = enfocado ? borrador : (valor ?? "");
  const confirmarValor = (texto) => {
    const nuevo = limpio(texto);
    if (nuevo !== limpio(valor)) onGuardar(nuevo);
  };
  const sug = useSugerencias({
    sugerencias,
    texto: enfocado ? borrador : "",
    onElegir: (s) => {
      yaGuardado.current = true;
      setBorrador(s);
      confirmarValor(s);
      // Cierra el teclado del telefono: la actividad ya quedo puesta.
      campo.current?.blur();
    },
  });

  return (
    <>
      <input
        ref={campo}
        className="hor-card-input"
        value={visible}
        autoComplete="off"
        maxLength={maxLength}
        placeholder={placeholder}
        aria-label={etiqueta}
        disabled={disabled}
        onFocus={(e) => { yaGuardado.current = false; setBorrador(valor ?? ""); setEnfocado(true); sug.alEnfocar(e); }}
        onChange={(e) => { setBorrador(e.target.value); sug.alEscribir(); }}
        onBlur={(e) => {
          sug.alSalir();
          setEnfocado(false);
          if (yaGuardado.current) { yaGuardado.current = false; return; }
          confirmarValor(e.target.value);
        }}
        onKeyDown={(e) => {
          if (sug.alTeclear(e)) return;
          if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); }
          if (e.key === "Escape") { setBorrador(valor ?? ""); setEnfocado(false); e.currentTarget.blur(); }
        }}
      />
      {sug.lista}
    </>
  );
}

// Boton tactil de hora: cubre el boton con el <input type="time"> nativo para
// que funcione igual de bien al tocar en iPhone/Android que al hacer clic en PC.
function BotonHora({ inicio, mostrar, onGuardar, editable }) {
  const tieneHora = Boolean(inicio || mostrar);
  if (!editable) {
    return tieneHora ? (
      <span className="ui-hor-picker ui-hor-picker--hora" style={{ cursor: "default" }}>
        <Icono nombre="reloj" size={13} />
        <span>{mostrar || hora12(inicio)}</span>
      </span>
    ) : null;
  }

  return (
    <span
      className={`ui-hor-picker ${tieneHora ? "ui-hor-picker--hora" : "ui-hor-picker--hora-vacia"}`}
      title={inicio === null ? "Unificar hora de entrada de esta fila" : "Toca para cambiar o agregar la hora"}
    >
      <Icono nombre="reloj" size={14} />
      <span>{tieneHora ? (mostrar || hora12(inicio)) : "Agregar hora"}</span>
      <span data-html2canvas-ignore="true" style={{ display: "inline-flex", opacity: 0.7 }}>
        <Icono nombre="flechaAbajo" size={12} />
      </span>
      <input
        type="time"
        className="hor-native-overlay no-full-width"
        aria-label="Elegir hora de entrada"
        data-html2canvas-ignore="true"
        value={inicio || ""}
        onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch { /* nativo en movil */ } }}
        onChange={(e) => {
          if (e.target.value && e.target.value !== inicio) onGuardar(e.target.value);
        }}
      />
    </span>
  );
}

// Boton tactil de fecha con <input type="date"> nativo superpuesto.
function BotonFecha({ fecha, onCambiar, className, titulo, soloImagen = false, children }) {
  if (soloImagen || !onCambiar) {
    return <span className={className}>{children}</span>;
  }
  return (
    <span className={`ui-hor-picker ${className || "ui-hor-picker--fecha"}`} title={titulo}>
      {children}
      <input
        type="date"
        className="hor-native-overlay no-full-width"
        aria-label={titulo || "Elegir fecha"}
        data-html2canvas-ignore="true"
        value={fecha}
        onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch { /* nativo en movil */ } }}
        onChange={(e) => {
          if (e.target.value && e.target.value !== fecha) onCambiar(e.target.value);
        }}
      />
    </span>
  );
}

// El atajo «Todo el equipo de la obra» de la lista de trabajadores.
const TODO_EL_EQUIPO = "__equipo";

function AgregarTrabajador({ empleados, yaEstan, equipo, ocupados, onAgregar, fullWidth = false }) {
  const libres = empleados.filter((e) => !yaEstan.includes(e.id));
  if (!libres.length) return null;
  const delEquipo = libres.filter((e) => equipo.includes(e.id));
  const resto = libres.filter((e) => !equipo.includes(e.id));
  // Cada persona: su nombre y, debajo en gris, el cargo y -si ya tiene turno
  // ese dia en otra obra- donde esta, para no mandarla a dos sitios sin querer.
  const opcion = (e, grupo) => ({
    id: e.id,
    nombre: limpio(e.nombre) || e.id,
    detalle: [limpio(e.cargo), ocupados.has(e.id) ? `Ya en ${ocupados.get(e.id)}` : ""].filter(Boolean).join(" · "),
    grupo,
  });
  // Con equipo asignado a la obra va primero y aparte del resto; sin equipo
  // no hace falta ningun titulo: es una sola lista.
  const opciones = [
    ...(delEquipo.length > 1
      ? [{ id: TODO_EL_EQUIPO, nombre: `Todo el equipo de la obra (${delEquipo.length})`, fuerte: true, grupo: "Equipo de la obra" }]
      : []),
    ...delEquipo.map((e) => opcion(e, "Equipo de la obra")),
    ...resto.map((e) => opcion(e, delEquipo.length ? "Resto del personal" : "")),
  ];
  return (
    <PildoraDesplegable
      etiqueta="Agregar trabajador"
      buscar="Buscar persona"
      bloque={fullWidth}
      anchoMinimo={340}
      opciones={opciones}
      onElegir={(id) => onAgregar(id === TODO_EL_EQUIPO ? delEquipo.map((x) => x.id) : [id])}
      data-html2canvas-ignore="true"
    />
  );
}

const puedeCompartirArchivos = () => {
  try {
    const prueba = new File([""], "prueba.png", { type: "image/png" });
    return Boolean(navigator.canShare && navigator.canShare({ files: [prueba] }));
  } catch {
    return false;
  }
};

const FILA_NUEVA = {
  obraId: "", empleadoIds: [], tarea: "", cantidad: "", encuentro: "", direccion: "", inicio: INICIO_POR_DEFECTO,
};

const normalizarEncuentro = (texto) =>
  limpio(texto).toLowerCase() === ENCUENTRO_POR_DEFECTO.toLowerCase() ? "" : limpio(texto);

export default function PlanillaDia({
  fecha, dia, obras, empleados, tareasSugeridas = [],
  onCrearFila, onEditarFila, onAgregarTrabajadores, onQuitarTrabajador, onQuitarFila,
  onCambiarFecha, onMoverFila, onAbrirTextoGrupo, accionesCabecera = null,
  direccionSugerida,
}) {
  const isMobile = useIsMobile();
  const [vistaMovil, setVistaMovil] = useState("tarjetas");
  const mostrarTarjetas = isMobile && vistaMovil === "tarjetas";

  const hoy = today();
  const manana = sumarDias(hoy, 1);
  const hojaRef = useRef(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState(null);
  const [pendiente, setPendiente] = useState(null);
  const [puedeCompartir] = useState(puedeCompartirArchivos);

  useEffect(() => {
    import("html2canvas").catch(() => {});
  }, []);

  const [nueva, setNueva] = useState(FILA_NUEVA);
  const filas = filasDeLaPlanilla(dia, obras, empleados);
  const fechaTexto = fechaLarga(fecha);
  const editable = Boolean(onCrearFila && onEditarFila);

  const ocupadosFuera = (obraId) => {
    const mapa = new Map();
    for (const h of dia) {
      if (h.obraId === obraId || mapa.has(h.empleadoId)) continue;
      const o = obras.find((x) => x.id === h.obraId);
      mapa.set(h.empleadoId, limpio(o?.cliente) || "otra obra");
    }
    return mapa;
  };
  const equipoDe = (obraId) => {
    const o = obras.find((x) => x.id === obraId);
    return Array.isArray(o?.empleados) ? o.empleados : [];
  };

  const cambiarNueva = (cambios) => {
    const siguiente = { ...nueva, ...cambios };
    // Al elegir la obra, la fila arranca con la direccion que se le corrigio
    // la ultima vez: no hay que volver a escribirla cada dia.
    if (cambios.obraId && !siguiente.direccion && direccionSugerida) {
      siguiente.direccion = direccionSugerida(cambios.obraId) || "";
    }
    if (siguiente.obraId && siguiente.empleadoIds.length) {
      onCrearFila(siguiente);
      setNueva(FILA_NUEVA);
    } else {
      setNueva(siguiente);
    }
  };
  const obraNueva = obras.find((o) => o.id === nueva.obraId);
  const obrasLibres = obrasMasNuevasPrimero(obras).filter((o) => !filas.some((f) => f.obraId === o.id));
  const nuevaEmpezada = Boolean(
    nueva.obraId || nueva.empleadoIds.length || nueva.tarea || nueva.cantidad || nueva.encuentro || nueva.direccion
  );
  // La direccion de la fila nueva: la corregida o, si no, la de la obra.
  const direccionNueva = nueva.direccion || direccionDe(obraNueva);
  const guardarDireccionNueva = (v) => cambiarNueva({
    direccion: mismaDireccion(v, direccionDe(obraNueva)) ? "" : v,
  });
  const guardarDireccionFila = (f, v) => onEditarFila(f.obraId, {
    direccion: mismaDireccion(v, f.direccionBase) ? "" : v,
  });

  // ── Exportacion como imagen PNG para WhatsApp ────────────────────────────
  const avisoTimer = useRef(null);
  const avisar = (siguiente, segundos = 8) => {
    clearTimeout(avisoTimer.current);
    setAviso(siguiente);
    if (siguiente && segundos) avisoTimer.current = setTimeout(() => setAviso(null), segundos * 1000);
  };

  const generarImagen = async () => {
    const { default: html2canvas } = await import("html2canvas");
    const lienzo = await html2canvas(hojaRef.current, {
      scale: 2,
      backgroundColor: "#ffffff",
      windowWidth: 1400,
      onclone: (doc, copia) => {
        copia.classList.add("hor-planilla--imagen");
        doc.body.appendChild(copia);
        const tabla = copia.querySelector("table");
        if (tabla && tabla.scrollWidth > copia.clientWidth) {
          copia.style.width = `${tabla.scrollWidth + 2}px`;
        }
        restaurarDecoracion(hojaRef.current, copia);
        repintarIconos(doc, copia);
      },
    });
    const blob = await new Promise((ok) => lienzo.toBlob(ok, "image/png"));
    if (!blob) throw new Error("No se pudo generar la imagen.");
    return new File([blob], `programacion-${fecha}.png`, { type: "image/png" });
  };

  const bajar = (archivo) => {
    const url = URL.createObjectURL(archivo);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = archivo.name;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const conImagen = async (accion) => {
    if (!hojaRef.current || ocupado) return;
    setOcupado(true);
    setPendiente(null);
    avisar(null);
    try {
      await accion(await generarImagen());
    } catch {
      avisar({ tono: "error", texto: "No se pudo generar la imagen. Intenta de nuevo." });
    } finally {
      setOcupado(false);
    }
  };

  const abrirMenuCompartir = async (archivo) => {
    try {
      await navigator.share({ files: [archivo], title: `Programación · ${fechaTexto}` });
      setPendiente(null);
      avisar(null);
    } catch (error) {
      if (error?.name === "AbortError") return;
      if (error?.name === "NotAllowedError") {
        setPendiente(archivo);
        avisar({ tono: "ok", texto: "La imagen ya está lista. Toca «Compartir ahora»." }, 0);
        return;
      }
      bajar(archivo);
      avisar({ tono: "ok", texto: "Imagen descargada: adjúntala en el grupo de WhatsApp." }, 12);
    }
  };

  const enviarPorWhatsApp = () => conImagen(async (archivo) => {
    if (puedeCompartir) {
      await abrirMenuCompartir(archivo);
      return;
    }
    await copiarParaPegar(archivo);
  });

  const copiarImagen = () => conImagen((archivo) => copiarParaPegar(archivo));

  const copiarParaPegar = async (archivo) => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": archivo })]);
      avisar({
        tono: "ok",
        texto: "Imagen copiada. Abre el grupo en WhatsApp y pégala con Ctrl+V.",
        enlace: "https://web.whatsapp.com/",
        textoEnlace: "Abrir WhatsApp Web",
      }, 60);
    } catch {
      bajar(archivo);
      avisar({
        tono: "ok",
        texto: "Imagen descargada: adjúntala en el grupo de WhatsApp.",
        enlace: "https://web.whatsapp.com/",
        textoEnlace: "Abrir WhatsApp Web",
      }, 60);
    }
  };

  const descargarImagen = () => conImagen(async (archivo) => {
    bajar(archivo);
    avisar({ tono: "ok", texto: "Imagen descargada." });
  });

  // Cabecera compartida de la hoja (se usa en pantalla y en el espejo de exportacion)
  const renderCabecera = (esSoloImagen = false) => (
    <div className="hor-head">
      <MarcaDeLaImagen />
      <div className="hor-head__top">
        <div className="hor-head__marca">
          <span className="hor-head__punto" aria-hidden="true" />
          <h2 className="hor-head__titulo">Actividades y clientes</h2>
          {!esSoloImagen && (
            <span className="hor-head__cuenta" data-html2canvas-ignore="true">
              {dia.length} turno{dia.length !== 1 ? "s" : ""}
            </span>
          )}
        </div>
        <div className="hor-nav__grupo">
          {!esSoloImagen && onCambiarFecha && (
            <button
              type="button"
              className="ui-hor-flecha"
              data-html2canvas-ignore="true"
              title="Día anterior"
              aria-label="Día anterior"
              onClick={() => onCambiarFecha(sumarDias(fecha, -1))}
            >
              <Icono nombre="flechaIzq" size={16} />
            </button>
          )}
          <BotonFecha
            fecha={fecha}
            onCambiar={esSoloImagen ? null : onCambiarFecha}
            soloImagen={esSoloImagen}
            className="ui-hor-picker--fecha-head"
            titulo="Elegir otro día"
          >
            {!esSoloImagen && <Icono nombre="calendario" size={14} />}
            <span>{fechaTexto}</span>
          </BotonFecha>
          {!esSoloImagen && onCambiarFecha && (
            <button
              type="button"
              className="ui-hor-flecha"
              data-html2canvas-ignore="true"
              title="Día siguiente"
              aria-label="Día siguiente"
              onClick={() => onCambiarFecha(sumarDias(fecha, 1))}
            >
              <Icono nombre="flechaDer" size={16} />
            </button>
          )}
        </div>

        {!esSoloImagen && accionesCabecera && (
          <div className="hor-head__acciones" data-html2canvas-ignore="true">
            {accionesCabecera}
          </div>
        )}

        {!esSoloImagen && (onCambiarFecha || isMobile) && (
          <div className="hor-nav__atajos" data-html2canvas-ignore="true">
            {onCambiarFecha && (
              <div className="hor-nav__seg" role="group" aria-label="Atajos de fecha">
                <button
                  type="button"
                  className={`ui-hor-chip${fecha === hoy ? " ui-hor-chip--activo" : ""}`}
                  onClick={() => onCambiarFecha(hoy)}
                >
                  Hoy
                </button>
                <button
                  type="button"
                  className={`ui-hor-chip${fecha === manana ? " ui-hor-chip--activo" : ""}`}
                  onClick={() => onCambiarFecha(manana)}
                >
                  Mañana
                </button>
              </div>
            )}
            {isMobile && (
              <div className="ui-seg" role="tablist" aria-label="Vista de la planilla">
                <button
                  type="button"
                  role="tab"
                  className="ui-seg__op"
                  aria-selected={vistaMovil === "tarjetas"}
                  onClick={() => setVistaMovil("tarjetas")}
                >
                  Tarjetas
                </button>
                <button
                  type="button"
                  role="tab"
                  className="ui-seg__op"
                  aria-selected={vistaMovil === "tabla"}
                  onClick={() => setVistaMovil("tabla")}
                >
                  Tabla
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  // Tabla completa (editable en escritorio / tabla movil, o limpia en espejo de exportacion)
  const renderTabla = (esSoloImagen = false) => {
    const permiteEditar = editable && !esSoloImagen;
    return (
      <div className={esSoloImagen ? undefined : "hor-marco-tabla"}>
        <table className="hor-tabla">
          <colgroup>
            <col style={{ width: "17%" }} />
            <col style={{ width: "18%", minWidth: 160 }} />
            <col style={{ width: "8%" }} />
            <col style={{ width: "22%" }} />
            <col style={{ width: "15%" }} />
            <col style={{ width: "20%" }} />
          </colgroup>
          <thead>
            <tr>
              <th>Clientes</th>
              <th>Actividad</th>
              <th className="hor-col-centro">Cantidades</th>
              <th>Trabajadores</th>
              <th>Dirección</th>
              <th className="hor-col-centro">Fecha y hora</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.obraId} className="hor-fila-datos">
                <td>
                  <span className="hor-cliente">{f.cliente}</span>
                  {f.proyecto && <span className="hor-proyecto">{f.proyecto}</span>}
                  {/* El codigo de la obra: con varias obras del mismo cliente,
                      es lo que dice a cual viajan los trabajadores. Solo en
                      pantalla; en la imagen no hace falta. */}
                  {permiteEditar && (
                    <span className="hor-obra-codigo" data-html2canvas-ignore="true" title="Obra a la que viajan estos trabajadores">
                      {f.obraId}
                    </span>
                  )}
                  {permiteEditar && (
                    <button
                      type="button"
                      className="ui-hor-x ui-hor-x--fila"
                      data-html2canvas-ignore="true"
                      title="Quitar esta obra de la planilla"
                      aria-label={`Quitar la fila de ${f.cliente}`}
                      onClick={() => onQuitarFila(f.obraId)}
                    >
                      ×
                    </button>
                  )}
                </td>
                <td>
                  {permiteEditar ? (
                    <CeldaTexto
                      etiqueta="Actividad"
                      valor={f.tarea}
                      mostrar={f.tareaTexto}
                      placeholder="Escribir actividad"
                      sugerencias={tareasSugeridas}
                      onGuardar={(v) => onEditarFila(f.obraId, { tarea: v })}
                    />
                  ) : (f.tareaTexto || <span className="hor-vacio">—</span>)}
                </td>
                <td className="hor-col-centro">
                  {permiteEditar ? (
                    <CeldaTexto
                      etiqueta="Cantidad"
                      valor={f.cantidad}
                      mostrar={f.cantidadTexto}
                      placeholder="—"
                      maxLength={40}
                      claseTexto={/^\d+$/.test(f.cantidadTexto) ? "hor-cifra" : undefined}
                      onGuardar={(v) => onEditarFila(f.obraId, { cantidad: v })}
                    />
                  ) : f.cantidadTexto ? (
                    <span className={/^\d+$/.test(f.cantidadTexto) ? "hor-cifra" : undefined}>{f.cantidadTexto}</span>
                  ) : (
                    <span className="hor-vacio">—</span>
                  )}
                </td>
                <td>
                  <div className="hor-trabs-lista">
                    {f.trabajadores.map((t) => (
                      <span key={t.id} className="hor-trab-chip">
                        <span className="hor-trab-chip__nombre">{t.etiqueta}</span>
                        {permiteEditar && (
                          <button
                            type="button"
                            className="ui-hor-x"
                            data-html2canvas-ignore="true"
                            title="Quitar de esta fila"
                            aria-label={`Quitar a ${t.etiqueta} de ${f.cliente}`}
                            onClick={() => onQuitarTrabajador(f.obraId, t.id)}
                          >
                            ×
                          </button>
                        )}
                      </span>
                    ))}
                    {permiteEditar && (
                      <div style={{ marginTop: 4 }} data-html2canvas-ignore="true">
                        <AgregarTrabajador
                          empleados={empleados}
                          yaEstan={f.trabajadores.map((t) => t.id)}
                          equipo={equipoDe(f.obraId)}
                          ocupados={ocupadosFuera(f.obraId)}
                          onAgregar={(ids) => onAgregarTrabajadores(f.obraId, ids)}
                        />
                      </div>
                    )}
                  </div>
                </td>
                <td>
                  {permiteEditar ? (
                    <>
                      <CeldaTexto
                        etiqueta="Dirección"
                        valor={f.direccion}
                        mostrar={f.direccionTexto}
                        placeholder="Escribir dirección"
                        maxLength={200}
                        claseTexto="hor-direccion"
                        onGuardar={(v) => guardarDireccionFila(f, v)}
                      />
                      {/* Corregida a mano: un toque la devuelve a la de la obra. */}
                      {f.direccionManual && f.direccionBase && (
                        <button
                          type="button"
                          className="ui-hor-enlace"
                          data-html2canvas-ignore="true"
                          title={`Vuelve a la dirección de la obra: ${f.direccionBase}`}
                          onClick={() => onEditarFila(f.obraId, { direccion: "" })}
                        >
                          Usar la de la obra
                        </button>
                      )}
                    </>
                  ) : (
                    <span className="hor-direccion">{f.direccionTexto || <span className="hor-vacio">—</span>}</span>
                  )}
                </td>
                <td className="hor-col-centro">
                  <div className="hor-fecha-bloque">
                    <span className="hor-fecha-texto">{fechaTexto}</span>
                    {permiteEditar ? (
                      <CeldaTexto
                        enLinea
                        etiqueta="Punto de encuentro"
                        valor={f.encuentro}
                        mostrar={f.encuentroTexto}
                        placeholder={ENCUENTRO_POR_DEFECTO}
                        sugerencias={ENCUENTROS_SUGERIDOS}
                        maxLength={60}
                        claseTexto="hor-encuentro-texto"
                        icono={<Icono nombre="ubicacion" size={13} />}
                        onGuardar={(v) => onEditarFila(f.obraId, { encuentro: normalizarEncuentro(v) })}
                      />
                    ) : (
                      <span className="hor-encuentro-texto">{f.encuentroTexto}</span>
                    )}
                    <div className="hor-acciones-fecha">
                      <BotonHora
                        inicio={f.inicio}
                        mostrar={f.inicioTexto}
                        editable={permiteEditar}
                        onGuardar={(v) => onEditarFila(f.obraId, { inicio: v })}
                      />
                      {permiteEditar && onMoverFila && (
                        <span data-html2canvas-ignore="true">
                          <BotonFecha
                            fecha={fecha}
                            onCambiar={(iso) => onMoverFila(f.obraId, iso)}
                            className="ui-hor-picker--fecha"
                            titulo="Mover esta fila a otra fecha"
                          >
                            <Icono nombre="calendario" size={13} />
                            <span>Cambiar fecha</span>
                          </BotonFecha>
                        </span>
                      )}
                    </div>
                  </div>
                </td>
              </tr>
            ))}

            {/* Fila para agregar un cliente nuevo (no aparece en la imagen exportada) */}
            {permiteEditar && (
              <tr className="hor-fila-nueva" data-html2canvas-ignore="true">
                <td>
                  {obraNueva ? (
                    <>
                      <span className="hor-cliente">{limpio(obraNueva.cliente) || obraNueva.id}</span>
                      {nombreDeObra(obraNueva) && (
                        <span className="hor-proyecto">{nombreDeObra(obraNueva)}</span>
                      )}
                      <span className="hor-obra-codigo">{obraNueva.id}</span>
                    </>
                  ) : obrasLibres.length ? (
                    <PildoraDesplegable
                      etiqueta="Agregar obra"
                      buscar="Buscar obra"
                      opciones={opcionesDeObra(obrasLibres)}
                      onElegir={(obraId) => cambiarNueva({ obraId })}
                    />
                  ) : (
                    <span className="hor-pista hor-pista--suave" style={{ marginTop: 0 }}>
                      {obras.length ? "Todas las obras ya están en la hoja" : "Crea primero la obra"}
                    </span>
                  )}
                  {nuevaEmpezada && (
                    <button
                      type="button"
                      className="ui-hor-x ui-hor-x--fila"
                      title="Limpiar fila nueva"
                      aria-label="Descartar la fila nueva"
                      onClick={() => setNueva(FILA_NUEVA)}
                    >
                      ×
                    </button>
                  )}
                </td>
                <td>
                  <CeldaTexto
                    etiqueta="Actividad"
                    valor={nueva.tarea}
                    placeholder="Escribir actividad"
                    sugerencias={tareasSugeridas}
                    onGuardar={(v) => cambiarNueva({ tarea: v })}
                  />
                </td>
                <td className="hor-col-centro">
                  <CeldaTexto
                    etiqueta="Cantidad"
                    valor={nueva.cantidad}
                    placeholder="—"
                    maxLength={40}
                    claseTexto={/^\d+$/.test(nueva.cantidad) ? "hor-cifra" : undefined}
                    onGuardar={(v) => cambiarNueva({ cantidad: v })}
                  />
                </td>
                <td>
                  <div className="hor-trabs-lista">
                    {nueva.empleadoIds.map((id) => {
                      const e = empleados.find((x) => x.id === id);
                      return (
                        <span key={id} className="hor-trab-chip">
                          <span className="hor-trab-chip__nombre">{etiquetaTrabajador(e)}</span>
                          <button
                            type="button"
                            className="ui-hor-x"
                            title="Quitar"
                            aria-label={`Quitar a ${limpio(e?.nombre)}`}
                            onClick={() => cambiarNueva({ empleadoIds: nueva.empleadoIds.filter((x) => x !== id) })}
                          >
                            ×
                          </button>
                        </span>
                      );
                    })}
                    <AgregarTrabajador
                      empleados={empleados}
                      yaEstan={nueva.empleadoIds}
                      equipo={equipoDe(nueva.obraId)}
                      ocupados={ocupadosFuera(nueva.obraId)}
                      onAgregar={(ids) => cambiarNueva({ empleadoIds: [...nueva.empleadoIds, ...ids] })}
                    />
                  </div>
                  {nueva.obraId && !nueva.empleadoIds.length && (
                    <span className="hor-pista">Agrega un trabajador para guardar</span>
                  )}
                  {!nueva.obraId && nueva.empleadoIds.length > 0 && (
                    <span className="hor-pista">Elige la obra para guardar</span>
                  )}
                </td>
                <td>
                  {obraNueva ? (
                    <CeldaTexto
                      etiqueta="Dirección"
                      valor={direccionNueva}
                      placeholder="Escribir dirección"
                      maxLength={200}
                      claseTexto="hor-direccion"
                      onGuardar={guardarDireccionNueva}
                    />
                  ) : (
                    <span className="hor-pista hor-pista--suave" style={{ marginTop: 0 }}>
                      Sale al elegir la obra; se puede corregir
                    </span>
                  )}
                </td>
                <td className="hor-col-centro">
                  <div className="hor-fecha-bloque">
                    <span className="hor-fecha-texto">{fechaTexto}</span>
                    <CeldaTexto
                      enLinea
                      etiqueta="Punto de encuentro"
                      valor={nueva.encuentro}
                      mostrar={nueva.encuentro || ENCUENTRO_POR_DEFECTO}
                      placeholder={ENCUENTRO_POR_DEFECTO}
                      sugerencias={ENCUENTROS_SUGERIDOS}
                      maxLength={60}
                      claseTexto="hor-encuentro-texto"
                      icono={<Icono nombre="ubicacion" size={13} />}
                      onGuardar={(v) => cambiarNueva({ encuentro: normalizarEncuentro(v) })}
                    />
                    <div className="hor-acciones-fecha">
                      <BotonHora
                        inicio={nueva.inicio}
                        mostrar={hora12(nueva.inicio)}
                        editable
                        onGuardar={(v) => cambiarNueva({ inicio: v })}
                      />
                      {onCambiarFecha && (
                        <BotonFecha
                          fecha={fecha}
                          onCambiar={onCambiarFecha}
                          className="ui-hor-picker--fecha"
                          titulo="Elegir fecha de la hoja"
                        >
                          <Icono nombre="calendario" size={13} />
                          <span>Elegir fecha</span>
                        </BotonFecha>
                      )}
                    </div>
                  </div>
                </td>
              </tr>
            )}

            {filas.length === 0 && (
              <tr>
                <td colSpan={6} className="hor-sin-datos">
                  Sin actividades programadas para este día
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    );
  };

  // Vista Tarjetas Apple para celular (cero scroll horizontal, botones tactiles 44px)
  const renderTarjetasMovil = () => (
    <div className="hor-cards">
      {filas.map((f) => (
        <div key={f.obraId} className="hor-card">
          <div className="hor-card__head">
            <div style={{ minWidth: 0, flex: 1 }}>
              <span className="hor-cliente" style={{ fontSize: 15.5 }}>{f.cliente}</span>
              {f.proyecto && <span className="hor-proyecto">{f.proyecto}</span>}
              <span className="hor-obra-codigo" title="Obra a la que viajan estos trabajadores">{f.obraId}</span>
            </div>
            {editable && (
              <Button
                variante="destructive"
                tam="sm"
                soloIcono
                icono="papelera"
                aria-label={`Quitar la fila de ${f.cliente}`}
                title="Quitar esta obra del día"
                onClick={() => onQuitarFila(f.obraId)}
              />
            )}
          </div>

          <div className="hor-card__grid2">
            <div>
              <div className="hor-card__label">Actividad</div>
              {f.tarea === null ? (
                <div style={{ fontSize: 14, color: "var(--text-primary)", padding: "8px 0" }} title={VARIA}>
                  {f.tareaTexto || "—"}
                </div>
              ) : (
                <CampoTarjeta
                  etiqueta="Actividad"
                  valor={f.tarea}
                  placeholder="Escribir actividad"
                  sugerencias={tareasSugeridas}
                  onGuardar={(v) => onEditarFila(f.obraId, { tarea: v })}
                />
              )}
            </div>
            <div>
              <div className="hor-card__label">Cant.</div>
              {f.cantidad === null ? (
                <div style={{ fontSize: 16, fontWeight: 700, padding: "8px 0" }} title={VARIA}>
                  {f.cantidadTexto || "—"}
                </div>
              ) : (
                <CampoTarjeta
                  etiqueta="Cantidad"
                  valor={f.cantidad}
                  placeholder="—"
                  maxLength={40}
                  onGuardar={(v) => onEditarFila(f.obraId, { cantidad: v })}
                />
              )}
            </div>
          </div>

          <div>
            <div className="hor-card__label">Trabajadores ({f.trabajadores.length})</div>
            <div className="hor-card__chips">
              {f.trabajadores.map((t) => (
                <span key={t.id} className="hor-trab-chip">
                  <span>{t.etiqueta}</span>
                  {editable && (
                    <button
                      type="button"
                      className="ui-hor-x"
                      title="Quitar trabajador"
                      aria-label={`Quitar a ${t.etiqueta}`}
                      onClick={() => onQuitarTrabajador(f.obraId, t.id)}
                    >
                      ×
                    </button>
                  )}
                </span>
              ))}
            </div>
            {editable && (
              <AgregarTrabajador
                fullWidth
                empleados={empleados}
                yaEstan={f.trabajadores.map((t) => t.id)}
                equipo={equipoDe(f.obraId)}
                ocupados={ocupadosFuera(f.obraId)}
                onAgregar={(ids) => onAgregarTrabajadores(f.obraId, ids)}
              />
            )}
          </div>

          {/* La direccion sale de la obra y se corrige aqui cuando la de la
              cotizacion no es la del sitio. */}
          <div>
            <div className="hor-card__label">Dirección</div>
            {f.direccion === null || !editable ? (
              <div style={{ fontSize: 14, color: "var(--text-primary)", padding: "8px 0" }} title={f.direccion === null ? VARIA : undefined}>
                {f.direccionTexto || "—"}
              </div>
            ) : (
              <CampoTarjeta
                etiqueta="Dirección"
                valor={f.direccion}
                placeholder="Escribir dirección"
                maxLength={200}
                onGuardar={(v) => guardarDireccionFila(f, v)}
              />
            )}
            {editable && f.direccionManual && f.direccionBase && (
              <Button
                variante="texto"
                tam="sm"
                title={`Vuelve a la dirección de la obra: ${f.direccionBase}`}
                onClick={() => onEditarFila(f.obraId, { direccion: "" })}
              >
                Usar la de la obra
              </Button>
            )}
          </div>

          <div className="hor-card__panel">
            <div className="hor-card__label" style={{ marginBottom: 0 }}>Punto de encuentro</div>
            {f.encuentro === null ? (
              <div style={{ fontSize: 13.5, color: "var(--text-secondary)" }} title={VARIA}>
                {f.encuentroTexto}
              </div>
            ) : (
              <CampoTarjeta
                etiqueta="Punto de encuentro"
                valor={f.encuentro || ""}
                placeholder={ENCUENTRO_POR_DEFECTO}
                sugerencias={ENCUENTROS_SUGERIDOS}
                maxLength={60}
                onGuardar={(v) => onEditarFila(f.obraId, { encuentro: normalizarEncuentro(v) })}
              />
            )}
            <div className="hor-card__pickers">
              <BotonHora
                inicio={f.inicio}
                mostrar={f.inicioTexto}
                editable={editable}
                onGuardar={(v) => onEditarFila(f.obraId, { inicio: v })}
              />
              {editable && onMoverFila && (
                <BotonFecha
                  fecha={fecha}
                  onCambiar={(iso) => onMoverFila(f.obraId, iso)}
                  className="ui-hor-picker--fecha"
                  titulo="Mover a otra fecha"
                >
                  <Icono nombre="calendario" size={14} />
                  <span>Cambiar fecha</span>
                </BotonFecha>
              )}
            </div>
          </div>
        </div>
      ))}

      {/* Tarjeta para agregar una nueva obra / cliente */}
      {editable && (
        <div className="hor-card hor-card--nueva">
          <div className="hor-card__head">
            <div>
              <div className="hor-card__label" style={{ color: ROJO_OSCURO, marginBottom: 2 }}>
                + Nueva fila en la planilla
              </div>
              <div style={{ fontSize: 12.5, color: "var(--text-tertiary)" }}>
                Elige la obra y un trabajador; se guarda sola.
              </div>
            </div>
            {nuevaEmpezada && (
              <Button variante="texto" tam="sm" onClick={() => setNueva(FILA_NUEVA)}>
                Limpiar
              </Button>
            )}
          </div>

          <div>
            <div className="hor-card__label">Obra</div>
            {obraNueva ? (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "10px 12px", borderRadius: 12, background: "var(--fill)" }}>
                <div style={{ minWidth: 0 }}>
                  <span className="hor-cliente">{limpio(obraNueva.cliente) || obraNueva.id}</span>
                  {nombreDeObra(obraNueva) && (
                    <span className="hor-proyecto">{nombreDeObra(obraNueva)}</span>
                  )}
                  <span className="hor-obra-codigo">{obraNueva.id}</span>
                </div>
                <Button variante="texto" tam="sm" onClick={() => setNueva((prev) => ({ ...prev, obraId: "" }))}>
                  Cambiar
                </Button>
              </div>
            ) : obrasLibres.length ? (
              <PildoraDesplegable
                etiqueta="Agregar obra"
                buscar="Buscar obra"
                bloque
                opciones={opcionesDeObra(obrasLibres)}
                onElegir={(obraId) => cambiarNueva({ obraId })}
              />
            ) : (
              <span className="hor-pista hor-pista--suave" style={{ marginTop: 0 }}>
                {obras.length ? "Todas las obras ya están en la hoja" : "Crea primero la obra"}
              </span>
            )}
          </div>

          {obraNueva && (
            <div>
              <div className="hor-card__label">Dirección</div>
              <CampoTarjeta
                etiqueta="Dirección"
                valor={direccionNueva}
                placeholder="Escribir dirección"
                maxLength={200}
                onGuardar={guardarDireccionNueva}
              />
            </div>
          )}

          <div className="hor-card__grid2">
            <div>
              <div className="hor-card__label">Actividad</div>
              <CampoTarjeta
                etiqueta="Actividad"
                valor={nueva.tarea}
                placeholder="Escribir actividad"
                sugerencias={tareasSugeridas}
                onGuardar={(v) => cambiarNueva({ tarea: v })}
              />
            </div>
            <div>
              <div className="hor-card__label">Cant.</div>
              <CampoTarjeta
                etiqueta="Cantidad"
                valor={nueva.cantidad}
                placeholder="—"
                maxLength={40}
                onGuardar={(v) => cambiarNueva({ cantidad: v })}
              />
            </div>
          </div>

          <div>
            <div className="hor-card__label">Trabajadores</div>
            {nueva.empleadoIds.length > 0 && (
              <div className="hor-card__chips">
                {nueva.empleadoIds.map((id) => {
                  const e = empleados.find((x) => x.id === id);
                  return (
                    <span key={id} className="hor-trab-chip">
                      <span>{etiquetaTrabajador(e)}</span>
                      <button
                        type="button"
                        className="ui-hor-x"
                        title="Quitar"
                        aria-label={`Quitar a ${limpio(e?.nombre)}`}
                        onClick={() => cambiarNueva({ empleadoIds: nueva.empleadoIds.filter((x) => x !== id) })}
                      >
                        ×
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
            <AgregarTrabajador
              fullWidth
              empleados={empleados}
              yaEstan={nueva.empleadoIds}
              equipo={equipoDe(nueva.obraId)}
              ocupados={ocupadosFuera(nueva.obraId)}
              onAgregar={(ids) => cambiarNueva({ empleadoIds: [...nueva.empleadoIds, ...ids] })}
            />
            {nueva.obraId && !nueva.empleadoIds.length && (
              <span className="hor-pista">Agrega al menos un trabajador para guardar</span>
            )}
            {!nueva.obraId && nueva.empleadoIds.length > 0 && (
              <span className="hor-pista">Elige la obra para guardar</span>
            )}
          </div>

          <div className="hor-card__panel">
            <div className="hor-card__label" style={{ marginBottom: 0 }}>Punto de encuentro, hora y fecha</div>
            <CampoTarjeta
              etiqueta="Punto de encuentro"
              valor={nueva.encuentro}
              placeholder={ENCUENTRO_POR_DEFECTO}
              sugerencias={ENCUENTROS_SUGERIDOS}
              maxLength={60}
              onGuardar={(v) => cambiarNueva({ encuentro: normalizarEncuentro(v) })}
            />
            <div className="hor-card__pickers">
              <BotonHora
                inicio={nueva.inicio}
                mostrar={hora12(nueva.inicio)}
                editable
                onGuardar={(v) => cambiarNueva({ inicio: v })}
              />
              {onCambiarFecha && (
                <BotonFecha
                  fecha={fecha}
                  onCambiar={onCambiarFecha}
                  className="ui-hor-picker--fecha"
                  titulo="Elegir fecha de la hoja"
                >
                  <Icono nombre="calendario" size={14} />
                  <span>Elegir fecha</span>
                </BotonFecha>
              )}
            </div>
          </div>
        </div>
      )}

      {filas.length === 0 && (
        <div style={{ textAlign: "center", fontSize: 13, color: "var(--text-tertiary)", padding: "4px 8px 8px" }}>
          Sin actividades programadas para este día
        </div>
      )}
    </div>
  );

  return (
    <div>
      <style>{ESTILOS_PLANILLA}</style>

      {/* Tarjeta principal en pantalla (doc-shell mantiene la hoja clara como documento) */}
      <div ref={mostrarTarjetas ? undefined : hojaRef} className="hor-shell doc-shell">
        {renderCabecera(false)}
        {mostrarTarjetas ? renderTarjetasMovil() : renderTabla(false)}

        <div className="hor-pie" data-html2canvas-ignore="true">
          <div className="hor-pie__acciones">
            {filas.length === 0 ? (
              <span style={{ fontSize: 13, color: "var(--text-tertiary)" }}>
                {mostrarTarjetas
                  ? "Elige un cliente y un trabajador arriba · Todo se guarda solo."
                  : "Haz clic en cualquier celda para escribir · Los cambios se guardan solos."}
              </span>
            ) : pendiente ? (
              <Button variante="primary" icono="compartir" onClick={() => abrirMenuCompartir(pendiente)}>
                Compartir ahora
              </Button>
            ) : (
              <>
                <Button variante="primary" icono="enviar" onClick={enviarPorWhatsApp} disabled={ocupado}>
                  {ocupado ? "Generando imagen…" : "Enviar por WhatsApp"}
                </Button>
                <Button
                  variante="secondary"
                  icono="documento"
                  onClick={copiarImagen}
                  disabled={ocupado}
                  title="Copia la imagen para pegarla en WhatsApp Web con Ctrl+V"
                >
                  Copiar imagen
                </Button>
                <Button variante="texto" icono="descargar" onClick={descargarImagen} disabled={ocupado}>
                  Descargar
                </Button>
                {onAbrirTextoGrupo && (
                  <Button
                    variante="texto"
                    icono="lista"
                    onClick={onAbrirTextoGrupo}
                    title="Copia el horario en texto para pegarlo en el grupo"
                  >
                    Texto para grupo
                  </Button>
                )}
              </>
            )}
          </div>

          {aviso && (
            <span
              role="status"
              style={{ fontSize: 13, color: aviso.tono === "error" ? "var(--danger-text)" : "var(--success-text)" }}
            >
              {aviso.texto}
              {aviso.enlace && (
                <>
                  {" "}
                  <a
                    href={aviso.enlace}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ fontWeight: 600, color: "inherit", textDecoration: "underline" }}
                  >
                    {aviso.textoEnlace}
                  </a>
                </>
              )}
            </span>
          )}
        </div>
      </div>

      {/* Espejo oculto para exportar tabla horizontal nitida cuando el celular esta en vista Tarjetas */}
      {mostrarTarjetas && filas.length > 0 && (
        <div className="hor-export-offscreen" aria-hidden="true">
          <div ref={hojaRef} className="hor-shell doc-shell">
            {renderCabecera(true)}
            {renderTabla(true)}
          </div>
        </div>
      )}
    </div>
  );
}

// Vista previa en vivo de la imagen exacta que saldra para WhatsApp (solo del dia seleccionado).
export function VistaPreviaImagenDia({ fecha, dia, obras, empleados }) {
  const filas = filasDeLaPlanilla(dia, obras, empleados);
  const fechaTexto = fechaLarga(fecha);
  const marcoRef = useRef(null);
  const hojaRef = useRef(null);
  const [medida, setMedida] = useState({ escala: 0.4, alto: 220 });
  const [ampliada, setAmpliada] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState(null);
  const [pendiente, setPendiente] = useState(null);
  const [puedeCompartir] = useState(puedeCompartirArchivos);
  const avisoTimer = useRef(null);

  useEffect(() => {
    const marco = marcoRef.current;
    const hoja = hojaRef.current;
    if (!marco || !hoja) return undefined;
    const recalcular = () => {
      const ancho = marco.clientWidth || 420;
      // La hoja mide 1120 de ancho y se escala al marco, hacia abajo y
      // tambien hacia arriba. Antes el tope era 1: en un marco mas ancho que
      // 1120 la hoja no crecia y quedaba una franja blanca a la derecha.
      const escala = ancho / 1120;
      const altoHoja = hoja.offsetHeight || 260;
      setMedida({ escala, alto: Math.max(120, Math.ceil(altoHoja * escala)) });
    };
    recalcular();
    if (typeof ResizeObserver === "undefined") return undefined;
    const obs = new ResizeObserver(recalcular);
    obs.observe(marco);
    obs.observe(hoja);
    return () => obs.disconnect();
  }, [filas.length, fecha, dia]);

  const avisar = (siguiente, segundos = 8) => {
    clearTimeout(avisoTimer.current);
    setAviso(siguiente);
    if (siguiente && segundos) avisoTimer.current = setTimeout(() => setAviso(null), segundos * 1000);
  };

  const generarImagen = async () => {
    const { default: html2canvas } = await import("html2canvas");
    const lienzo = await html2canvas(hojaRef.current, {
      scale: 2,
      backgroundColor: "#ffffff",
      windowWidth: 1400,
      onclone: (doc, copia) => {
        copia.classList.remove("hor-planilla--preview");
        copia.classList.add("hor-planilla--imagen");
        doc.body.appendChild(copia);
        const tabla = copia.querySelector("table");
        if (tabla && tabla.scrollWidth > copia.clientWidth) {
          copia.style.width = `${tabla.scrollWidth + 2}px`;
        }
        restaurarDecoracion(hojaRef.current, copia);
        repintarIconos(doc, copia);
      },
    });
    const blob = await new Promise((ok) => lienzo.toBlob(ok, "image/png"));
    if (!blob) throw new Error("No se pudo generar la imagen.");
    return new File([blob], `programacion-${fecha}.png`, { type: "image/png" });
  };

  const bajar = (archivo) => {
    const url = URL.createObjectURL(archivo);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = archivo.name;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const conImagen = async (accion) => {
    if (!hojaRef.current || ocupado) return;
    setOcupado(true);
    setPendiente(null);
    avisar(null);
    try {
      await accion(await generarImagen());
    } catch {
      avisar({ tono: "error", texto: "No se pudo generar la imagen. Intenta de nuevo." });
    } finally {
      setOcupado(false);
    }
  };

  const abrirMenuCompartir = async (archivo) => {
    try {
      await navigator.share({ files: [archivo], title: `Programación · ${fechaTexto}` });
      setPendiente(null);
      avisar(null);
    } catch (error) {
      if (error?.name === "AbortError") return;
      if (error?.name === "NotAllowedError") {
        setPendiente(archivo);
        avisar({ tono: "ok", texto: "La imagen ya está lista. Toca «Compartir ahora»." }, 0);
        return;
      }
      bajar(archivo);
      avisar({ tono: "ok", texto: "Imagen descargada: adjúntala en el grupo de WhatsApp." }, 12);
    }
  };

  const copiarParaPegar = async (archivo) => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": archivo })]);
      avisar({ tono: "ok", texto: "Imagen copiada. Pégala en WhatsApp con Ctrl+V." }, 10);
    } catch {
      bajar(archivo);
      avisar({ tono: "ok", texto: "Imagen descargada: adjúntala en el grupo de WhatsApp." }, 10);
    }
  };

  const enviarPorWhatsApp = () => conImagen(async (archivo) => {
    if (puedeCompartir) { await abrirMenuCompartir(archivo); return; }
    await copiarParaPegar(archivo);
  });
  const descargarImagen = () => conImagen(async (archivo) => {
    bajar(archivo);
    avisar({ tono: "ok", texto: "Imagen descargada." });
  });

  if (filas.length === 0) {
    return (
      <EmptyState
        icono="camara"
        titulo="Sin imagen para este día"
        texto="Cuando agregues clientes y trabajadores arriba, aquí verás al instante la imagen exacta del horario de este día."
      />
    );
  }

  const hojaLimpia = (conRef) => (
    <div ref={conRef ? hojaRef : undefined} className="hor-shell doc-shell hor-planilla--imagen hor-planilla--preview">
      <div className="hor-head">
        <MarcaDeLaImagen />
        <div className="hor-head__top">
          <div className="hor-head__marca">
            <h2 className="hor-head__titulo">Actividades y clientes</h2>
          </div>
          <div className="hor-nav__grupo">
            <span className="ui-hor-picker ui-hor-picker--fecha-head" style={{ cursor: "default" }}>
              <Icono nombre="calendario" size={14} />
              <span>{fechaTexto}</span>
            </span>
          </div>
        </div>
      </div>
      <table className="hor-tabla">
        <colgroup>
          <col style={{ width: "17%" }} />
          <col style={{ width: "18%" }} />
          <col style={{ width: "9%" }} />
          <col style={{ width: "22%" }} />
          <col style={{ width: "15%" }} />
          <col style={{ width: "19%" }} />
        </colgroup>
        <thead>
          <tr>
            <th>Clientes</th>
            <th>Actividad</th>
            <th className="hor-col-centro">Cantidades</th>
            <th>Trabajadores</th>
            <th>Dirección</th>
            <th className="hor-col-centro">Fecha y hora</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.obraId} className="hor-fila-datos">
              <td>
                <span className="hor-cliente">{f.cliente}</span>
                {f.proyecto && <span className="hor-proyecto">{f.proyecto}</span>}
              </td>
              <td>{f.tareaTexto || <span className="hor-vacio">—</span>}</td>
              <td className="hor-col-centro">
                {f.cantidadTexto ? (
                  <span className={/^\d+$/.test(f.cantidadTexto) ? "hor-cifra" : undefined}>{f.cantidadTexto}</span>
                ) : (
                  <span className="hor-vacio">—</span>
                )}
              </td>
              <td>
                <div className="hor-trabs-lista">
                  {f.trabajadores.map((t) => (
                    <span key={t.id} className="hor-trab-chip">
                      <span className="hor-trab-chip__nombre">{t.etiqueta}</span>
                    </span>
                  ))}
                </div>
              </td>
              <td>
                <span className="hor-direccion">{f.direccionTexto || <span className="hor-vacio">—</span>}</span>
              </td>
              <td className="hor-col-centro">
                <div className="hor-fecha-bloque">
                  <span className="hor-fecha-texto">{fechaTexto}</span>
                  <span className="hor-encuentro-texto">{f.encuentroTexto}</span>
                  {f.inicioTexto && (
                    <span className="ui-hor-picker ui-hor-picker--hora" style={{ cursor: "default" }}>
                      <Icono nombre="reloj" size={13} />
                      <span>{f.inicioTexto}</span>
                    </span>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div>
      <div
        ref={marcoRef}
        role="button"
        tabIndex={0}
        className="hor-preview-marco"
        style={{ height: medida.alto }}
        title="Toca para ver la imagen en grande"
        aria-label="Ver imagen del horario en grande"
        onClick={() => setAmpliada(true)}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setAmpliada(true); } }}
      >
        <div
          className="hor-preview-marco__escala"
          style={{ transform: `scale(${medida.escala})` }}
        >
          {hojaLimpia(true)}
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          {pendiente ? (
            <Button variante="primary" tam="sm" icono="compartir" onClick={() => abrirMenuCompartir(pendiente)}>
              Compartir ahora
            </Button>
          ) : (
            <>
              <Button variante="primary" tam="sm" icono="enviar" onClick={enviarPorWhatsApp} disabled={ocupado}>
                {ocupado ? "Generando…" : "Enviar por WhatsApp"}
              </Button>
              <Button variante="secondary" tam="sm" icono="descargar" onClick={descargarImagen} disabled={ocupado}>
                Descargar
              </Button>
            </>
          )}
        </div>
        <Button variante="texto" tam="sm" icono="ojo" onClick={() => setAmpliada(true)}>
          Ver en grande
        </Button>
      </div>

      {aviso && (
        <div role="status" style={{ fontSize: 12.5, marginTop: 8, color: aviso.tono === "error" ? "var(--danger-text)" : "var(--success-text)" }}>
          {aviso.texto}
        </div>
      )}

      {ampliada && (
        <Sheet
          ancha
          titulo="Imagen del horario del día"
          subtitulo={fechaTexto}
          onCerrar={() => setAmpliada(false)}
          pie={
            <>
              <Button variante="secondary" onClick={() => setAmpliada(false)}>Cerrar</Button>
              <Button variante="secondary" icono="descargar" onClick={descargarImagen} disabled={ocupado}>
                Descargar PNG
              </Button>
              <Button variante="primary" icono="enviar" onClick={enviarPorWhatsApp} disabled={ocupado}>
                {ocupado ? "Generando…" : "Enviar por WhatsApp"}
              </Button>
            </>
          }
        >
          <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch", borderRadius: 12, border: "1px solid #e5e5ea" }}>
            {hojaLimpia(false)}
          </div>
        </Sheet>
      )}
    </div>
  );
}
