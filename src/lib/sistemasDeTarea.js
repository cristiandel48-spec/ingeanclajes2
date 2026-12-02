// Lee de una tarea escrita a mano los sistemas que hay que cotizar -«enviar
// cotizacion ecoflora para unos caminaderos pasamanos y puntos de anclajes y
// lineas de vida»- y los convierte en el tipo de la cotizacion y en lineas del
// catalogo.
//
// La cantidad va en 0 (o 1 si el servicio es global): la tarea no dice
// cuantos metros ni cuantos puntos, y es mejor que se vea en $0 y se llene que
// inventar una cifra.
//
// Una tarea puede mezclar algo nuevo con una recertificacion («puntos para un
// pozo y recertificar una canastilla»). Se parte por «y» y por comas: lo que
// esta en el mismo pedazo que «recertificar» o «mantenimiento» se cotiza como
// recertificacion, lo demas como instalacion.

import { agruparCatalogo, itemsPlanos } from "./catalogo";
import { inferirTipoDesdeTitulo } from "./cotizaciones";

const norm = (s) => String(s || "")
  .normalize("NFD").replace(/[̀-ͯ]/g, "")
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, " ")
  .trim();
const normDesc = (s) => norm(s).toUpperCase();

const ES_REVISION = /\b(recertific\w*|mantenim\w*|inspecci\w*)/;
// «vuida», «vda»: las tareas se escriben rapido.
const LINEA_DE_VIDA = /\blineas? de v\w{0,3}da\b|\blvh\b|\blvv\b/;
const ANCLAJE = /\banclaj\w*|\bpuntos?\b/;
const CAMINADERO = /\bcaminader\w*|\bpasarel\w*/;
const BARANDA = /\bpasaman\w*|\bbarand\w*/;
const ESCALERA = /\bescaler\w*|\bescala\b/;
const ARREGLO = /\b(modific\w*|arregl\w*|repar\w*|ajust\w*)/;

// Respaldo por si el catalogo de la base no tiene el servicio con ese nombre.
const RESPALDO = {
  caminadero: { desc: "PASARELA DE SEGURIDAD EN CUBIERTA", unit: "ML" },
  baranda: { desc: "BARANDILLA DE PROTECCION EN CABLE", unit: "ML" },
  lineaH: { desc: "LINEA DE VIDA HORIZONTAL", unit: "ML" },
  lineaV: { desc: "LINEA DE VIDA VERTICAL", unit: "ML" },
  recertLinea: { desc: "RECERTIFICACION LINEA DE VIDA", unit: "ML" },
  recertAnual: { desc: "RECERTIFICACION ANUAL", unit: "Global" },
};

function buscar(planos, { desc, primeroDe }) {
  if (desc) {
    const exacto = planos.find((it) => normDesc(it.desc) === normDesc(desc));
    if (exacto) return exacto;
  }
  if (primeroDe) {
    // Primero por categoria («Anclajes»); solo si no hay, por descripcion: si
    // no, «PUNTO DE ANCLAJE EMPOTRADO EN OBRA BLANCA» ganaba por salir antes.
    const deCategoria = planos.find((it) => primeroDe.test(norm(it.categoria)))
      || planos.find((it) => primeroDe.test(norm(it.desc)));
    if (deCategoria) return deCategoria;
  }
  return null;
}

const linea = (it, respaldo) => {
  const base = it || respaldo;
  const unit = base.unit || "Und";
  return { desc: base.desc, cant: /^global$/i.test(unit) ? 1 : 0, unit, vu: Number(it?.vu) || 0 };
};

/** Pedazos de la tarea: se parte por « y », comas y punto y coma. */
function pedazos(texto) {
  return norm(texto).split(/\s(?:y|e)\s|\s*[,;]\s*/).filter(Boolean);
}

/**
 * { tipoCotizacion, items } para la tarea. tipoCotizacion queda en "" si la
 * tarea no nombra ningun sistema (se usa el de siempre).
 */
export function sistemasDeTarea(texto, catalogoItems = []) {
  const planos = itemsPlanos(agruparCatalogo(catalogoItems));
  const completo = norm(texto);
  const items = [];
  const agregar = (l) => { if (!items.some((x) => normDesc(x.desc) === normDesc(l.desc))) items.push(l); };

  const hayEscalera = ESCALERA.test(completo);
  let algunaRevision = false;

  for (const p of pedazos(texto)) {
    if (ES_REVISION.test(p)) {
      algunaRevision = true;
      if (LINEA_DE_VIDA.test(p)) agregar(linea(buscar(planos, { desc: RESPALDO.recertLinea.desc }), RESPALDO.recertLinea));
      // Anclajes, canastillas, escaleras o el sistema en general: una linea
      // global, que es como se viene cotizando la recertificacion.
      if (!LINEA_DE_VIDA.test(p) || ANCLAJE.test(p) || CAMINADERO.test(p) || BARANDA.test(p) || ESCALERA.test(p)) {
        agregar(linea(buscar(planos, { desc: RESPALDO.recertAnual.desc }), RESPALDO.recertAnual));
      }
      continue;
    }
    if (CAMINADERO.test(p)) agregar(linea(buscar(planos, { desc: RESPALDO.caminadero.desc, primeroDe: /caminader|pasarel/ }), RESPALDO.caminadero));
    if (BARANDA.test(p)) agregar(linea(buscar(planos, { desc: RESPALDO.baranda.desc, primeroDe: /barand/ }), RESPALDO.baranda));
    if (ANCLAJE.test(p)) {
      const it = buscar(planos, { primeroDe: /anclaj/ });
      if (it) agregar(linea(it, it));
    }
    if (LINEA_DE_VIDA.test(p)) {
      // Junto a una escalera la linea de vida es la vertical.
      const vertical = /\bvertical\w*|\blvv\b/.test(p) || hayEscalera;
      const r = vertical ? RESPALDO.lineaV : RESPALDO.lineaH;
      agregar(linea(buscar(planos, { desc: r.desc }), r));
    }
    // Una escalera nueva, no la modificacion de una que ya existe.
    if (ESCALERA.test(p) && !ARREGLO.test(p)) {
      const it = buscar(planos, { primeroDe: /escaler/ });
      if (it) agregar(linea(it, it));
    }
  }

  const tipoCotizacion = algunaRevision ? "servicios" : (items.length ? inferirTipoDesdeTitulo(texto) : "");
  return { tipoCotizacion, items };
}
