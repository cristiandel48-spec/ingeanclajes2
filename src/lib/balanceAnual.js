// Cuanto va del año: obras entregadas, obras en curso, certificaciones
// emitidas e informes hechos. Son conteos, sin cifras de plata, y por eso los
// puede ver cualquiera del equipo en su pantalla de inicio.
//
// Sale de aqui y no del Dashboard para que la tarjeta de fin de año y las
// tarjetas del inicio cuenten igual.

const ESTADOS_ENTREGADA = ["Finalizado", "Terminada"];

const lista = (valor) => (Array.isArray(valor) ? valor : []);
const delAno = (fecha, ano) => String(fecha || "").startsWith(String(ano));

/** Una obra entregada ya no esta en curso; una cancelada tampoco. */
export function obraEnCurso(obra) {
  return Boolean(obra) && obra.estado !== "Cancelada" && !ESTADOS_ENTREGADA.includes(obra.estado);
}

/**
 * Conteos del año `ano` (texto o numero).
 * - obrasEntregadas: finalizadas con fecha de ese año (la de fin o, si no la
 *   tiene, la de inicio).
 * - obrasEnCurso: las que siguen abiertas hoy, sin importar cuando empezaron.
 * - certificaciones e informes: los fechados ese año.
 */
export function balanceDelAno({ obras, certs, informes } = {}, ano) {
  const todas = lista(obras);
  return {
    obrasEntregadas: todas.filter(
      (o) => o && ESTADOS_ENTREGADA.includes(o.estado) && delAno(o.fechaFin || o.fechaInicio, ano)
    ).length,
    obrasEnCurso: todas.filter(obraEnCurso).length,
    certificaciones: lista(certs).filter((c) => delAno(c?.fecha, ano)).length,
    informes: lista(informes).filter((i) => delAno(i?.fechaInforme || i?.fecha, ano)).length,
  };
}
