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
import { nombreDelTramo } from "./maps";

// Servicio de catalogo para cada tipo de tramo, con el precio de referencia
// (el de la semilla del catalogo) por si no esta en el catalogo de la base.
const SERVICIO_POR_TIPO = {
  LVH: { desc: "LINEA DE VIDA HORIZONTAL", unit: "ML", vu: 280000 },
  LVV: { desc: "LINEA DE VIDA VERTICAL", unit: "ML", vu: 320000 },
  CON: { desc: "LINEA DE VIDA CONEXION / TRANSVERSAL", unit: "ML", vu: 280000 },
  ESC: { desc: "ESCALERA FIJA CON LINEA DE VIDA VERTICAL", unit: "ML", vu: 1200000 },
};

// Una escalera puede ser de cuatro clases, cada una con su servicio en el
// catalogo. Antes todas salian como «fija con linea de vida» y habia que
// corregir la descripcion y el precio a mano en el detalle. El tramo guarda
// cual es en `escalera`; sin ese dato es la fija, como antes.
export const TIPOS_ESCALERA = [
  { id: "fija_lv", label: "Fija con línea de vida", desc: "ESCALERA FIJA CON LINEA DE VIDA VERTICAL", unit: "ML", vu: 1200000 },
  { id: "gato_lv", label: "Tipo gato con línea de vida", desc: "ESCALERA TIPO GATO CON LINEA DE VIDA VERTICAL", unit: "ML", vu: 1250000 },
  { id: "gato", label: "Tipo gato", desc: "ESCALERA TIPO GATO", unit: "ML", vu: 850000 },
  { id: "marinera", label: "Marinera", desc: "ESCALERA MARINERA", unit: "ML", vu: 950000 },
];

const referenciaDe = (tipo, escalera) => {
  if (tipo === "ESC") {
    const clase = TIPOS_ESCALERA.find((t) => t.id === escalera) || TIPOS_ESCALERA[0];
    return { desc: clase.desc, unit: clase.unit, vu: clase.vu };
  }
  return SERVICIO_POR_TIPO[tipo] || SERVICIO_POR_TIPO.LVH;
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

/**
 * Servicio del catalogo para un tipo de tramo (y, si es escalera, su clase),
 * y si salio del catalogo.
 */
export function servicioDelTramo(tipo, catalogo, escalera) {
  const referencia = referenciaDe(tipo, escalera);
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

/**
 * Descripcion de la linea: el servicio y de que tramo es, con el mismo
 * nombre que lleva el tramo en la imagen del mapa del documento.
 */
export function descripcionDelTramo(servicio, tramo, numero) {
  return `${servicio.desc} - ${nombreDelTramo(tramo, numero - 1)}`.toUpperCase();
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
    const servicio = servicioDelTramo(tramo.tipo, catalogo, tramo.escalera);
    const descAuto = descripcionDelTramo(servicio, tramo, indice + 1);
    const existente = resultado.find((item) => item.tramoId === clave);
    if (existente) {
      let cambio = false;
      if (Number(existente.cant) !== cant) {
        existente.cant = cant;
        cambio = true;
      }
      // Si despues de jalar se cambio el tipo del tramo (otra clase de
      // escalera, por ejemplo), la linea pasa al servicio nuevo. Solo si nadie
      // la corrigio a mano: la descripcion y el precio siguen siendo los que
      // puso el sistema.
      const sinRetocar =
        existente.descTramo !== undefined &&
        existente.desc === existente.descTramo &&
        Number(existente.vu) === Number(existente.vuTramo);
      if (sinRetocar && existente.descTramo !== descAuto) {
        Object.assign(existente, { desc: descAuto, unit: servicio.unit, vu: servicio.vu, descTramo: descAuto, vuTramo: servicio.vu });
        cambio = true;
      }
      if (cambio) actualizadas += 1;
      return;
    }
    if (!servicio.deCatalogo) sinCatalogo += 1;
    resultado.push({
      id: siguienteId,
      desc: descAuto,
      cant,
      unit: servicio.unit,
      vu: servicio.vu,
      tramoId: clave,
      // Lo que puso el sistema, para saber despues si se retoco a mano.
      descTramo: descAuto,
      vuTramo: servicio.vu,
    });
    siguienteId += 1;
    agregadas += 1;
  });

  return { items: resultado, agregadas, actualizadas, sinCatalogo };
}
