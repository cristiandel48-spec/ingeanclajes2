// Arma la cotizacion de una recertificacion a partir de una certificacion
// anterior: el mismo cliente, la misma obra y los mismos sistemas, con los
// precios de recertificacion del catalogo.
//
// POR QUE: en Vencimientos «Recertificar» arma el certificado nuevo, pero antes
// de eso hay que cotizar y cobrar la recertificacion, y esa cotizacion se
// hacia a mano copiando los datos de la certificacion vieja.
//
// Reglas de los items (sobre la cotizacion original de la obra):
// - Cada linea de vida por metros pasa a «RECERTIFICACIÓN <la misma linea>»
//   con los mismos metros y el precio de «RECERTIFICACION LINEA DE VIDA».
// - Todo lo demas (anclajes, escaleras, barandas...) va en una sola linea
//   global de «RECERTIFICACIÓN ANUAL DE ...» con el precio de
//   «RECERTIFICACION ANUAL», que es como se viene cotizando.
// - Lo administrativo (viaticos, transporte, cursos...) no se recertifica.
// Los precios se pueden cambiar en el editor como cualquier otro.

import { getQuoteActiveProposal, normalizeProposalItems } from "./cotizaciones";
import { esItemAdministrativo } from "./certificacionTexto";
import { agruparCatalogo } from "./catalogo";

const sinTildes = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();

const DESC_RECERT_LINEA = "RECERTIFICACION LINEA DE VIDA";
const DESC_RECERT_ANUAL = "RECERTIFICACION ANUAL";

/** Precio del servicio del catalogo con esa descripcion (sin mirar tildes). */
export function precioDelCatalogo(catalogoItems, descripcion) {
  const clave = sinTildes(descripcion).trim();
  for (const grupo of agruparCatalogo(catalogoItems)) {
    const it = (grupo.items || []).find((x) => sinTildes(x.desc).trim() === clave);
    if (it) return Number(it.vu) || 0;
  }
  return 0;
}

// Caminaderos y pasarelas: se recertifican por metro, cada uno en su linea,
// con el precio de «RECERTIFICACION CAMINADERO» si existe en el Catalogo. Antes
// quedaban dentro de la linea global de recertificacion anual.
const DESC_RECERT_CAMINADERO = ["RECERTIFICACION CAMINADERO", "RECERTIFICACION CAMINADEROS", "RECERTIFICACION DE CAMINADEROS"];
const esCaminadero = (it) => /\b(CAMINADER\w*|PASAREL\w*)\b/.test(sinTildes(it.desc));

const esLineaDeVidaPorMetros = (it) =>
  /\bLINEA(S)? DE VIDA\b/.test(sinTildes(it.desc)) &&
  !/\bESCALERA\b/.test(sinTildes(it.desc)) &&
  /^(ML|M|MT|MTS|METRO|METROS)$/.test(sinTildes(it.unit).replace(/\./g, "").trim());

const fmtCant = (n) => {
  const v = Number(n) || 0;
  return Number.isInteger(v) ? String(v) : String(v).replace(".", ",");
};

/** La cotizacion con la que se hizo la obra de la certificacion, si existe. */
export function cotizacionOriginal(cert, { obras = [], cotizaciones = [] } = {}) {
  const obra = (obras || []).find((o) => o.id === cert?.obraId);
  return (cotizaciones || []).find((c) => c.id === obra?.cotizacionId)
    || (cotizaciones || []).find((c) => cert?.obraId && c.obraId === cert.obraId)
    || null;
}

/** Items de la recertificacion segun las reglas de arriba. */
export function itemsDeRecertificacion(itemsOriginales = [], catalogoItems = [], { sistemaRespaldo = "" } = {}) {
  const items = (itemsOriginales || []).filter((it) => it && String(it.desc || "").trim() && !esItemAdministrativo(it.desc));
  const precioLinea = precioDelCatalogo(catalogoItems, DESC_RECERT_LINEA);
  const precioAnual = precioDelCatalogo(catalogoItems, DESC_RECERT_ANUAL);

  const precioCaminadero = DESC_RECERT_CAMINADERO.map((d) => precioDelCatalogo(catalogoItems, d)).find((v) => v > 0) || 0;

  const caminaderos = items.filter(esCaminadero);
  const lineas = items.filter((it) => !esCaminadero(it) && esLineaDeVidaPorMetros(it));
  const otros = items.filter((it) => !esCaminadero(it) && !esLineaDeVidaPorMetros(it));

  const resultado = lineas.map((it) => ({
    desc: `RECERTIFICACIÓN ${String(it.desc).trim().toUpperCase()}`,
    cant: Number(it.cant) || 0,
    unit: "ML",
    vu: precioLinea,
  }));
  // Si no hay precio de recertificacion de caminaderos en el Catalogo, la
  // linea sale en $0 a proposito: mejor que se vea y se llene que cobrar el
  // metro de linea de vida por un caminadero.
  for (const it of caminaderos) {
    resultado.push({
      desc: `RECERTIFICACIÓN ${String(it.desc).trim().toUpperCase()}`,
      cant: Number(it.cant) || 0,
      unit: String(it.unit || "ML"),
      vu: precioCaminadero,
    });
  }

  if (otros.length) {
    const nombres = otros.map((it) => {
      const n = Number(it.cant) || 0;
      return n > 1 ? `${fmtCant(n)} ${String(it.desc).trim().toUpperCase()}` : String(it.desc).trim().toUpperCase();
    });
    resultado.push({ desc: `RECERTIFICACIÓN ANUAL DE ${nombres.join(", ")}`, cant: 1, unit: "Global", vu: precioAnual });
  }

  if (!resultado.length) {
    const sistema = String(sistemaRespaldo || "").trim().toUpperCase();
    resultado.push({
      desc: sistema ? `RECERTIFICACIÓN ANUAL DE ${sistema}` : "RECERTIFICACIÓN ANUAL DEL SISTEMA ANTICAÍDAS",
      cant: 1,
      unit: "Global",
      vu: precioAnual,
    });
  }
  return resultado;
}

/**
 * Borrador de cotizacion nueva para recertificar lo que cubre `cert`. Va por el
 * mismo buzon (cotDraft) que la tarea y Planos.
 */
export function borradorRecertificacion(cert, { obras = [], cotizaciones = [], catalogoItems = [] } = {}) {
  const obra = (obras || []).find((o) => o.id === cert?.obraId) || null;
  const original = cotizacionOriginal(cert, { obras, cotizaciones });
  const itemsOriginales = original ? normalizeProposalItems(getQuoteActiveProposal(original).items || original.items || []) : [];
  return {
    nueva: true,
    tipoCotizacion: "servicios",
    cliente: cert?.cliente || original?.cliente || obra?.cliente || "",
    nit: cert?.nit || original?.nit || "",
    contacto: original?.contacto || obra?.recibeNombre || "",
    contactoEmail: original?.contactoEmail || obra?.recibeEmail || "",
    telefono: original?.telefono || obra?.tel || "",
    obra: obra?.proyecto || original?.obra || "",
    ciudad: obra?.ciudad || original?.ciudad || "",
    direccion: obra?.direccion || original?.direccion || cert?.direccion || "",
    items: itemsDeRecertificacion(itemsOriginales, catalogoItems, { sistemaRespaldo: cert?.tipoSistema }),
  };
}
