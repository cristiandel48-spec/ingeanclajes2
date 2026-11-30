// «Jalar mediciones»: pasa los tramos medidos en el mapa al detalle
// economico de la propuesta.
//
// POR QUE ASI. Antes el boton REEMPLAZABA todo el detalle por los tramos, sin
// preguntar: quien ya tenia la cotizacion armada -anclajes, diseño,
// certificacion- y tocaba el boton para sumar los metros, perdia todo lo
// demas. Ademas los precios estaban escritos en el codigo y cada linea se
// llamaba «LÍNEA 1», «LÍNEA 2», que no le dice nada al cliente.
//
// Ahora:
//   - Se AGREGAN lineas; lo que ya habia en el detalle se conserva.
//   - Cada linea recuerda de que tramo salio (tramoId). Si se vuelve a jalar,
//     no se duplica: solo se actualizan los metros de las que cambiaron. La
//     descripcion y el precio que la persona haya corregido no se tocan.
//   - El nombre y el precio salen del catalogo de servicios, que es el que se
//     mantiene al dia desde la pantalla. Solo si el catalogo no tiene el
//     servicio se usa el precio de referencia de siempre.

import { itemsPlanos } from "./catalogo";

// Servicio de catalogo para cada tipo de tramo, con el precio de referencia
// (el de la semilla del catalogo) por si no esta en el catalogo de la base.
const SERVICIO_POR_TIPO = {
  LVH: { desc: "LINEA DE VIDA HORIZONTAL", unit: "ML", vu: 280000 },
  LVV: { desc: "LINEA DE VIDA VERTICAL", unit: "ML", vu: 320000 },
  CON: { desc: "LINEA DE VIDA CONEXION / TRANSVERSAL", unit: "ML", vu: 280000 },
  ESC: { desc: "ESCALERA FIJA CON LINEA DE VIDA VERTICAL", unit: "ML", vu: 1200000 },
};

// El catalogo se escribe sin tildes y con espacios a mano: se compara sin
// mayusculas, tildes ni espacios de mas.
const normalizar = (texto) =>
  String(texto || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();

/** Servicio del catalogo para un tipo de tramo, y si salio del catalogo. */
export function servicioDelTramo(tipo, catalogo) {
  const referencia = SERVICIO_POR_TIPO[tipo] || SERVICIO_POR_TIPO.LVH;
  const buscado = normalizar(referencia.desc);
  const delCatalogo = itemsPlanos(catalogo).find((item) => normalizar(item.desc) === buscado);
  if (delCatalogo) {
    return {
      // El nombre tal como esta en el catalogo, sin espacios dobles.
      desc: String(delCatalogo.desc).replace(/\s+/g, " ").trim(),
      unit: delCatalogo.unit || referencia.unit,
      vu: Number(delCatalogo.vu) || 0,
      deCatalogo: true,
    };
  }
  return { ...referencia, deCatalogo: false };
}

// «LÍNEA 3» es el nombre que el medidor le pone solo; si la persona lo
// cambio («Cubierta norte»), ese nombre va en la descripcion.
const NOMBRE_AUTOMATICO = /^L[IÍ]NEA\s+\d+$/i;

/** Descripcion de la linea: el servicio y de que tramo es. */
export function descripcionDelTramo(servicio, tramo, numero) {
  const nombre = String(tramo?.label || "").trim();
  const detalle = nombre && !NOMBRE_AUTOMATICO.test(nombre) ? nombre : `TRAMO ${numero}`;
  return `${servicio.desc} - ${detalle}`.toUpperCase();
}

const claveDelTramo = (tramo, indice) =>
  String(tramo?.id ?? `tramo-${indice + 1}`);

const metros = (tramo) => Number(Number(tramo?.ml || 0).toFixed(2));

/**
 * Junta los tramos con el detalle que ya existe.
 *
 * Devuelve la lista nueva y cuantas lineas se agregaron, cuantas cambiaron de
 * metros y cuantas usan un precio de referencia por no estar en el catalogo.
 * No modifica la lista que recibe.
 */
export function fusionarMediciones(items, tramos, catalogo) {
  const resultado = (Array.isArray(items) ? items : []).map((item) => ({ ...item }));
  let siguienteId = resultado.reduce((max, item) => Math.max(max, Number(item?.id) || 0), 0) + 1;
  let agregadas = 0;
  let actualizadas = 0;
  let sinCatalogo = 0;

  (Array.isArray(tramos) ? tramos : []).forEach((tramo, indice) => {
    if (!tramo) return;
    const clave = claveDelTramo(tramo, indice);
    const cant = metros(tramo);
    const existente = resultado.find((item) => item.tramoId === clave);
    if (existente) {
      if (Number(existente.cant) !== cant) {
        existente.cant = cant;
        actualizadas += 1;
      }
      return;
    }
    const servicio = servicioDelTramo(tramo.tipo, catalogo);
    if (!servicio.deCatalogo) sinCatalogo += 1;
    resultado.push({
      id: siguienteId,
      desc: descripcionDelTramo(servicio, tramo, indice + 1),
      cant,
      unit: servicio.unit,
      vu: servicio.vu,
      tramoId: clave,
    });
    siguienteId += 1;
    agregadas += 1;
  });

  return { items: resultado, agregadas, actualizadas, sinCatalogo };
}
