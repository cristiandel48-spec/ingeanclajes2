// Cotizacion en Word (.docx) editable: el mismo contenido del PDF
// (cotizacionPrint.js) con un formato sencillo. Los textos, las tablas y los
// totales son de Word y se pueden corregir; el mapa de medicion y las fichas
// tecnicas, que son laminas de diseño, van como imagen (laminasDe).
import { fmt, fmtL } from "../format";
import { normalizarMayusculas, normalizarTituloFormal } from "../normalizarEntrada";
import { getQuotePrintableProposals, porcentajeUtilidad } from "../cotizaciones";
import { getTextosDocumento, lineasDeTexto } from "../cotizacionTextos";
import { corregirOrtografiaLocal } from "../correctorTexto";
import { htmlDefinicionesCotizacion, lineasDeIncluye } from "../cotizacionPrint";
import { nombreCotizacion } from "../nombreArchivo";
import { selloDe } from "../controlDocumental";
import { LOGO_INGEANCLAJES } from "../../assets/embeddedImages";
import {
  EMPRESA, COLOR_SUAVE, FONDO_TITULOS, armarDocx, cargarDocx, cargarImagen, nombreDocx, piezas,
} from "./documentoWord";

const NOMBRE_GENERICO = /^propuesta(\s+[a-z0-9]+)?$/i;

// Lo que cabe en la hoja entre margenes, en puntos (carta, 2 cm por lado).
const ANCHO_HOJA_PT = 498;
const ALTO_HOJA_PT = 640;

/**
 * Las laminas diseñadas de la cotizacion -el mapa de medicion con sus rotulos
 * y las fichas tecnicas- no se pueden rehacer como texto de Word: se
 * fotografian del mismo documento del PDF y van como imagen, cada ficha en
 * su hoja. Si algo falla (o no hay navegador, como en las pruebas) el Word
 * sale sin ellas.
 */
async function laminasDe(c, { firmaImg, sello }) {
  const nada = { mapas: [], fichas: [] };
  if (typeof document === "undefined") return nada;
  try {
    const { fotosDeCotizacion } = await import("../cotizacionPdf");
    const fotos = await fotosDeCotizacion(c, {
      firmaImg,
      sello,
      hayAlgo: (html) => /class="(map-wrap|page appendix-page|ficha-grid)/.test(html),
      elegir: (doc) => [
        ...[...doc.querySelectorAll(".map-wrap")].map((el) => ({ el, etiqueta: "mapa" })),
        ...[...doc.querySelectorAll(".page")]
          .filter((hoja) => hoja.classList.contains("appendix-page") || hoja.querySelector(".ficha-grid"))
          .map((hoja) => ({ el: hoja.querySelector(".page-content"), etiqueta: "ficha" }))
          .filter((x) => x.el),
      ],
    });
    return { mapas: fotos.filter((f) => f.etiqueta === "mapa"), fichas: fotos.filter((f) => f.etiqueta === "ficha") };
  } catch (fallo) {
    console.warn("El Word de la cotización sale sin mapa ni fichas técnicas:", fallo);
    return nada;
  }
}
const numero = (n) => new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 }).format(Number(n) || 0);

/** Arma la cotizacion en Word. Devuelve { blob, nombre }. */
export async function generarCotizacionWord(c, { firmaImg = "", empresaConfig } = {}) {
  const d = await cargarDocx();
  const w = piezas(d);
  const propuestas = getQuotePrintableProposals(c);
  const textos = getTextosDocumento(c);
  const textoInicial = String(c?.textoInicial || "").trim();
  const valorTotal = propuestas.reduce((s, p) => s + Math.round(Number.isFinite(p.tot) ? p.tot : Number(p.quote?.total) || 0), 0);
  const fecha = c?.fecha ? fmtL(c.fecha) : "";

  const sello = selloDe(empresaConfig, "cotizacion");

  // Imagenes: el logo, la firma, las fotos de cada propuesta y las laminas
  // (mapa y fichas tecnicas), todas a la vez.
  const [logo, firma, fotosPorPropuesta, laminas] = await Promise.all([
    cargarImagen(LOGO_INGEANCLAJES, { maxLado: 600 }),
    cargarImagen(firmaImg, { maxLado: 600, transparente: true }),
    Promise.all(propuestas.map((p) => Promise.all(
      (p.fotos || []).filter((f) => f?.src).map(async (f, i) => ({ img: await cargarImagen(f.src), pie: f.label || `Foto ${i + 1}` })),
    ))),
    laminasDe(c, { firmaImg, sello }),
  ]);
  // El mapa de cada propuesta que lo tiene, en su orden. Si no se pudo
  // fotografiar con sus rotulos, va la imagen del mapa sola.
  const conMapa = propuestas.filter((p) => typeof p.mapImg === "string" && p.mapImg.trim());
  const mapaDe = new Map();
  await Promise.all(conMapa.map(async (p, i) => {
    mapaDe.set(p, laminas.mapas.length === conMapa.length ? laminas.mapas[i] : await cargarImagen(p.mapImg));
  }));

  const hijos = [];
  hijos.push(...w.encabezado({
    logo,
    empresa: EMPRESA,
    tituloDoc: normalizarTituloFormal(lineasDeTexto(textos.tituloPortada).join(" ")) || "Propuesta comercial",
    numero: `Cotización ${c?.numero || c?.id || ""}`.trim(),
    fecha: fecha ? `Envigado, ${fecha}` : "",
    control: sello,
  }));

  // Datos del cliente y de la cotizacion.
  const nit = String(c?.nit || "").trim();
  hijos.push(w.tablaDatos([
    ["Cliente", c?.cliente ? normalizarMayusculas(c.cliente) : ""],
    ["NIT", nit ? (/^nit/i.test(nit) ? nit : `NIT ${nit}`) : ""],
    ["Obra", c?.obra ? normalizarMayusculas(c.obra) : ""],
    ["Ciudad", c?.ciudad || ""],
    ["Contacto", c?.contacto || c?.cliente || ""],
    ["Teléfono", c?.telefono || ""],
    ["Validez", `${c?.val || 30} días`],
    ["Valor total", fmt(valorTotal)],
  ]));

  // Saludo y presentacion.
  hijos.push(w.titulo(`Cordial saludo${c?.cliente ? `, ${normalizarMayusculas(c.cliente)}` : ""}`, { tam: 13, antes: 280 }));
  const apertura = String(textos.saludo || "").trim().replace(/\.$/, "");
  hijos.push(c?.obra
    ? w.parrafoMixto([[`${apertura} en la obra `], [normalizarMayusculas(c.obra), { negrita: true }], ["."]], { alinear: "justificado", despues: 100 })
    : w.parrafo(`${apertura}.`, { alinear: "justificado", despues: 100 }));
  if (textoInicial) hijos.push(w.parrafo(textoInicial, { alinear: "justificado", despues: 100 }));
  lineasDeTexto(textos.presentacion).forEach((linea) => hijos.push(w.parrafo(linea, { alinear: "justificado", despues: 60 })));

  // Definiciones (el mismo texto del PDF).
  const definiciones = w.desdeHtml(htmlDefinicionesCotizacion(c, { textos, propuestas }));
  if (definiciones.length) {
    hijos.push(w.seccion("Definiciones que estructuran el alcance"));
    hijos.push(...definiciones);
  }

  // Fichas tecnicas: cada lamina en su hoja, antes de las propuestas (el
  // mismo orden del PDF).
  laminas.fichas.forEach((ficha) => {
    hijos.push(w.imagen(ficha, { maxAncho: ANCHO_HOJA_PT, maxAlto: ALTO_HOJA_PT, alinear: "centro", saltoAntes: true, despues: 0 }));
  });

  // Cada propuesta.
  const columnas = [
    { titulo: "Descripción", ancho: 0.46 },
    { titulo: "Cant.", ancho: 0.09, alinear: "derecha" },
    { titulo: "Unidad", ancho: 0.11, alinear: "centro" },
    { titulo: "V. unitario", ancho: 0.16, alinear: "derecha" },
    { titulo: "Subtotal", ancho: 0.18, alinear: "derecha" },
  ];
  propuestas.forEach((p, idx) => {
    const nombre = String(p.nombre || "").trim();
    const titulo = nombre && !NOMBRE_GENERICO.test(nombre)
      ? nombre
      : propuestas.length > 1 ? `Propuesta ${String.fromCharCode(65 + idx)}` : "Propuesta económica";
    // Despues de las fichas, las propuestas empiezan en hoja nueva.
    hijos.push(w.seccion(titulo, { saltoAntes: idx === 0 && laminas.fichas.length > 0 }));
    if (p.esObraBlanca && String(p.requerimientoCliente || "").trim()) {
      hijos.push(w.parrafo("Necesidad del cliente", { negrita: true, despues: 40, conSiguiente: true }));
      hijos.push(w.parrafo(String(p.requerimientoCliente).trim(), { alinear: "justificado" }));
    }
    if (String(p.alcancePropuesta || "").trim()) {
      hijos.push(w.parrafo("Alcance de esta propuesta", { negrita: true, despues: 40, conSiguiente: true }));
      hijos.push(w.parrafo(String(p.alcancePropuesta).trim(), { alinear: "justificado" }));
    }
    if (String(p.narrative || "").trim()) hijos.push(w.parrafo(String(p.narrative).trim(), { alinear: "justificado" }));
    hijos.push(w.rejillaFotos(fotosPorPropuesta[idx] || []));
    const mapa = mapaDe.get(p);
    if (mapa) {
      hijos.push(w.parrafo("Medición satelital", { negrita: true, antes: 120, despues: 60, conSiguiente: true }));
      hijos.push(w.imagen(mapa, { maxAncho: ANCHO_HOJA_PT, maxAlto: 300, alinear: "centro", despues: 80 }));
    }

    const items = Array.isArray(p.items) ? p.items : [];
    const filas = items.map((it) => [
      corregirOrtografiaLocal(String(it.desc || "")).toUpperCase(),
      numero(it.cant),
      String(it.unit || ""),
      fmt(Number(it.vu) || 0),
      fmt((Number(it.cant) || 0) * (Number(it.vu) || 0)),
    ]);
    const pie = [w.filaTotal(columnas, "Subtotal", fmt(p.sub))];
    if (p.sinAiu) {
      pie.push(w.filaTotal(columnas, "IVA (19%)", fmt(p.iva)));
    } else {
      pie.push(w.filaTotal(columnas, `Utilidades (${numero(porcentajeUtilidad(p.quote?.util))}% del valor de la obra)`, fmt(p.ut)));
      pie.push(w.filaTotal(columnas, "IVA (19% sobre utilidades)", fmt(p.iva)));
    }
    pie.push(w.filaTotal(columnas, "Total propuesta", fmt(p.tot), { fondo: FONDO_TITULOS }));
    hijos.push(w.parrafo("", { despues: 60 }));
    hijos.push(w.tabla(columnas, filas, { pie }));
  });

  // Resumen: el valor de cada propuesta y la suma.
  if (propuestas.length >= 2) {
    hijos.push(w.seccion("Valor de cada propuesta"));
    const colResumen = [{ titulo: "Propuesta", ancho: 0.7 }, { titulo: "Total", ancho: 0.3, alinear: "derecha" }];
    const filas = propuestas.map((p, idx) => {
      const nombre = String(p.nombre || "").trim();
      return [nombre && !NOMBRE_GENERICO.test(nombre) ? nombre.toUpperCase() : `PROPUESTA ${String.fromCharCode(65 + idx)}`, fmt(p.tot)];
    });
    hijos.push(w.tabla(colResumen, filas, { pie: [w.filaTotal(colResumen, "Valor total", fmt(valorTotal), { fondo: FONDO_TITULOS })] }));
  }

  // Condiciones comerciales.
  hijos.push(w.seccion("Condiciones comerciales"));
  hijos.push(w.tablaDatos([
    ["Forma de pago", c?.formaPago || "50% ANTICIPO, 50% CONCLUIR LABORES"],
    ["Tiempo de ejecución", c?.tiempoEjec || "10 DIAS (4 EN FABRICACION, 6 DIAS EN INSTALACION)"],
    ["Validez de la oferta", `${c?.val || 30} días desde la entrega de esta cotización`],
    ["Certificación", "Se entrega con el pago total"],
  ], { columnas: 1 }));

  // Lo que incluye (texto de la propuesta activa, como el PDF).
  const propuestaDelCierre = propuestas.find((p) => p.id === c?.propuestaActivaId) || propuestas[0];
  const incluye = lineasDeIncluye(propuestaDelCierre?.incluyeTexto || c?.incluyeTexto || "");
  if (incluye.length) {
    hijos.push(w.seccion("Esta cotización incluye"));
    incluye.forEach((linea) => hijos.push(w.vineta(linea)));
  }

  // Seguridad y salud en el trabajo.
  if (String(textos.sst || "").trim()) {
    hijos.push(w.seccion("Sistema de Gestión de Seguridad y Salud en el Trabajo"));
    hijos.push(w.parrafo(textos.sst, { alinear: "justificado" }));
  }

  // Proximos pasos, contacto y firma.
  const pasos = lineasDeTexto(textos.proximosPasos);
  if (pasos.length) {
    hijos.push(w.seccion("Próximos pasos"));
    pasos.forEach((paso, i) => hijos.push(w.vineta(paso, { marca: `${i + 1}.` })));
  }
  if (textos.contactoTelefono || textos.contactoEmail) {
    hijos.push(w.parrafo("Para aceptar o resolver dudas", { negrita: true, antes: 160, despues: 20, conSiguiente: true }));
    [textos.contactoTelefono, textos.contactoEmail].filter(Boolean).forEach((l) => hijos.push(w.parrafo(l, { despues: 0 })));
  }
  hijos.push(w.parrafo("Cordialmente,", { antes: 280, despues: 80, conSiguiente: true }));
  hijos.push(w.firmas([{
    img: firma,
    nombre: textos.firmaNombre,
    cargo: textos.firmaCargo,
    etiqueta: lineasDeTexto(textos.firmaDetalle).join("\n"),
  }]));
  hijos.push(w.parrafo("Documento confidencial · Uso exclusivo del destinatario", { tam: 8, color: COLOR_SUAVE, antes: 240 }));

  const nombre = nombreDocx(nombreCotizacion(c));
  const blob = await armarDocx(d, hijos, {
    titulo: nombre.replace(/\.docx$/, ""),
    piePagina: `Ingeanclajes S.A.S. · Cotización ${c?.numero || c?.id || ""}`.trim(),
  });
  return { blob, nombre };
}
