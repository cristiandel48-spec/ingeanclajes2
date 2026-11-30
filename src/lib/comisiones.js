// Comisiones de venta.
//
// La regla acordada con gerencia (30 de noviembre de 2026):
//
//   - A Camila Sepúlveda se le reconoce el 2 % de cada venta aprobada.
//   - La base es el valor de la venta ANTES de IVA: el IVA no es ingreso de la
//     empresa, se le entrega a la DIAN.
//   - Cuentan todas las cotizaciones que se aprueben, las haya hecho quien las
//     haya hecho, desde el 1 de diciembre de 2026.
//
// Una comision es una foto de la venta en el momento de aprobarla: la base, el
// porcentaje y el valor quedan escritos en el registro. Si mañana cambia el
// porcentaje, o alguien edita la cotizacion, lo que ya se causo no se mueve
// solo; un administrador decide si lo actualiza.
//
// Estados:
//   «Por pagar»      se causo y no se ha pagado.
//   «Pagada»         ya se le pago.
//   «Anulada»        la venta se desaprobo antes de pagar: no se debe nada.
//   «Por descontar»  la venta se desaprobo DESPUES de pagar: ese valor se le
//                    descuenta del siguiente pago.
//
// Aqui no hay nada de pantalla ni de base de datos: solo las reglas, para
// poder probarlas (comisiones.test.js).

import { EMAIL_CAMILA } from "./agendaEspecial";
import { getQuoteApprovalAccountingSnapshot } from "./cotizaciones";

export const REGLA_COMISION = {
  beneficiario: "Camila Sepúlveda",
  // Para reconocer su cuenta aunque el nombre este escrito de otra forma.
  beneficiarioEmail: EMAIL_CAMILA,
  porcentaje: 2,
  // Primer dia cuya aprobacion genera comision.
  desde: "2026-12-01",
};

export const ESTADO_COMISION = {
  porPagar: "Por pagar",
  pagada: "Pagada",
  anulada: "Anulada",
  porDescontar: "Por descontar",
};

const texto = (v) => String(v ?? "").trim();
const numero = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const sinTildes = (v) => texto(v).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/**
 * Si esta cuenta es la de quien cobra la comision: por su correo, o porque su
 * nombre trae todas las palabras del nombre de la regla («María Camila
 * Sepúlveda» cuenta; otro «Sepúlveda» no). La base usa la misma regla
 * (migracion 088) y tienen que coincidir.
 */
export function esBeneficiario(membresia, authUserEmail = "", regla = REGLA_COMISION) {
  const correos = [membresia?.email, authUserEmail].map((e) => texto(e).toLowerCase()).filter(Boolean);
  const correoRegla = texto(regla.beneficiarioEmail).toLowerCase();
  if (correoRegla && correos.includes(correoRegla)) return true;
  const nombre = sinTildes(membresia?.nombre);
  const palabras = sinTildes(regla.beneficiario).split(/\s+/).filter(Boolean);
  return palabras.length > 0 && palabras.every((palabra) => nombre.includes(palabra));
}

/**
 * Marcar pagos, deshacerlos y corregir valores: los administradores, menos
 * quien cobra la comision. Ella la ve, pero no se la puede pagar a si misma.
 */
export function puedePagarComisiones(membresia, authUserEmail = "") {
  if (!membresia || membresia.activo === false) return false;
  return membresia.role === "admin" && !esBeneficiario(membresia, authUserEmail);
}

// Pesos sin centavos: en Colombia no circulan y una comision de $199.999,6
// solo sirve para que la suma no cuadre con lo que se consigna.
export function calcularComision(base, porcentaje = REGLA_COMISION.porcentaje) {
  return Math.round((Math.max(0, numero(base)) * numero(porcentaje)) / 100);
}

// «COT-012» da «COM-012»: el mismo consecutivo de la cotizacion, y una sola
// comision por cotizacion aunque dos personas la aprueben a la vez.
export function idComision(cotizacionId) {
  const id = texto(cotizacionId);
  return /^COT-/i.test(id) ? id.replace(/^COT-/i, "COM-") : `COM-${id}`;
}

export function comisionDeCotizacion(comisiones, cotizacionId) {
  const id = texto(cotizacionId);
  if (!id) return null;
  return (comisiones || []).find((c) => texto(c?.cotizacionId) === id) || null;
}

// Lo que vale hoy la cotizacion antes de IVA, con la propuesta que quedo
// aprobada. Es la misma cuenta que usa la obra al crearse.
export function baseDeCotizacion(cotizacion) {
  const foto = getQuoteApprovalAccountingSnapshot(cotizacion || {});
  return Math.max(0, Math.round(numero(foto?.baseIngresoContable)));
}

export function generaComision(fechaAprobacion, regla = REGLA_COMISION) {
  const fecha = texto(fechaAprobacion).slice(0, 10);
  return Boolean(fecha) && fecha >= regla.desde;
}

/**
 * Al aprobar una cotizacion. Devuelve la lista de comisiones como debe quedar.
 *
 * - Antes de la fecha de inicio no se causa nada.
 * - Si la cotizacion ya tenia una comision pagada o por descontar, no se toca:
 *   ese dinero ya se movio y lo resuelve un administrador en la pantalla.
 * - Si estaba anulada (se desaprobo y se vuelve a aprobar) revive con el valor
 *   y la fecha de esta aprobacion.
 */
export function registrarAprobacion(comisiones, {
  cotizacion, base, obraId, fecha, regla = REGLA_COMISION, aunqueSeaAnterior = false,
}) {
  const lista = Array.isArray(comisiones) ? comisiones : [];
  if (!cotizacion?.id || !texto(fecha)) return lista;
  // `aunqueSeaAnterior`: un administrador agrega a mano una venta aprobada
  // antes de la fecha de inicio porque se acordo reconocerla (ver
  // aprobadasSinRegistrar). Al aprobar una cotizacion nunca se usa.
  if (!aunqueSeaAnterior && !generaComision(fecha, regla)) return lista;

  const baseVenta = Math.max(0, Math.round(numero(base)));
  const datos = {
    cotizacionId: cotizacion.id,
    cotizacionNumero: texto(cotizacion.numero),
    cliente: texto(cotizacion.cliente),
    obra: texto(cotizacion.obra),
    obraId: obraId || null,
    beneficiario: regla.beneficiario,
    beneficiarioEmail: texto(regla.beneficiarioEmail),
    fechaAprobacion: texto(fecha).slice(0, 10),
    base: baseVenta,
    porcentaje: regla.porcentaje,
    valor: calcularComision(baseVenta, regla.porcentaje),
    estado: ESTADO_COMISION.porPagar,
    fechaPago: null,
    notaPago: "",
    fechaAnulacion: null,
  };

  const existente = comisionDeCotizacion(lista, cotizacion.id);
  if (!existente) return [...lista, { id: idComision(cotizacion.id), ...datos }];

  const yaSeMovioDinero =
    existente.estado === ESTADO_COMISION.pagada || existente.estado === ESTADO_COMISION.porDescontar;
  if (yaSeMovioDinero) {
    // Volver a aprobar una venta ya pagada deja la comision como estaba antes
    // de desaprobarla: pagada, sin descuento pendiente.
    if (existente.estado !== ESTADO_COMISION.porDescontar) return lista;
    return lista.map((c) => (c.id === existente.id
      ? { ...c, estado: ESTADO_COMISION.pagada, fechaAnulacion: null, obraId: obraId || c.obraId || null }
      : c));
  }
  return lista.map((c) => (c.id === existente.id ? { ...c, ...datos } : c));
}

/**
 * Al desaprobar una cotizacion. Lo que no se ha pagado se anula; lo que ya se
 * pago queda «Por descontar», a la vista, para restarlo del siguiente pago.
 */
export function registrarDesaprobacion(comisiones, cotizacionId, fecha) {
  const lista = Array.isArray(comisiones) ? comisiones : [];
  const existente = comisionDeCotizacion(lista, cotizacionId);
  if (!existente) return lista;
  const dia = texto(fecha).slice(0, 10) || null;

  if (existente.estado === ESTADO_COMISION.porPagar) {
    return lista.map((c) => (c.id === existente.id
      ? { ...c, estado: ESTADO_COMISION.anulada, fechaAnulacion: dia }
      : c));
  }
  if (existente.estado === ESTADO_COMISION.pagada) {
    return lista.map((c) => (c.id === existente.id
      ? { ...c, estado: ESTADO_COMISION.porDescontar, fechaAnulacion: dia }
      : c));
  }
  return lista;
}

/** Marca como pagadas las comisiones indicadas que esten por pagar. */
export function marcarPagadas(comisiones, ids, { fecha, nota = "" }) {
  const elegidas = new Set(ids || []);
  const dia = texto(fecha).slice(0, 10);
  if (!dia) return comisiones;
  return (comisiones || []).map((c) => (
    elegidas.has(c.id) && c.estado === ESTADO_COMISION.porPagar
      ? { ...c, estado: ESTADO_COMISION.pagada, fechaPago: dia, notaPago: texto(nota) }
      : c
  ));
}

/** Deshace un pago marcado por error. */
export function deshacerPago(comisiones, id) {
  return (comisiones || []).map((c) => (
    c.id === id && c.estado === ESTADO_COMISION.pagada
      ? { ...c, estado: ESTADO_COMISION.porPagar, fechaPago: null, notaPago: "" }
      : c
  ));
}

/** El descuento de una venta caida ya se hizo: la comision queda cerrada. */
export function marcarDescontada(comisiones, id, { fecha, nota = "" }) {
  return (comisiones || []).map((c) => (
    c.id === id && c.estado === ESTADO_COMISION.porDescontar
      ? {
          ...c,
          estado: ESTADO_COMISION.anulada,
          fechaAnulacion: texto(fecha).slice(0, 10) || c.fechaAnulacion || null,
          notaPago: texto(nota) || c.notaPago || "",
        }
      : c
  ));
}

/** Pone la comision al valor que tiene hoy la cotizacion. Solo si no se ha pagado. */
export function actualizarBase(comisiones, id, baseNueva) {
  const base = Math.max(0, Math.round(numero(baseNueva)));
  return (comisiones || []).map((c) => (
    c.id === id && c.estado === ESTADO_COMISION.porPagar
      ? { ...c, base, valor: calcularComision(base, c.porcentaje) }
      : c
  ));
}

// «2026-12» -> «Diciembre de 2026».
const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
export const mesDe = (fecha) => texto(fecha).slice(0, 7);
export function nombreDeMes(mes) {
  const [anio, m] = texto(mes).split("-");
  const nombre = MESES[Number(m) - 1];
  return nombre && anio ? `${nombre} de ${anio}` : "Sin fecha";
}

/** Meses con comisiones, del mas reciente al mas antiguo. */
export function mesesConComisiones(comisiones) {
  return [...new Set((comisiones || []).map((c) => mesDe(c.fechaAprobacion)).filter(Boolean))]
    .sort()
    .reverse();
}

/**
 * Totales de un grupo de comisiones.
 *
 * `saldo` es lo que hay que consignar hoy: lo que esta por pagar menos lo que
 * se pago por ventas que despues se cayeron. Puede dar negativo.
 */
export function resumirComisiones(comisiones) {
  const r = {
    ventas: 0, baseVentas: 0,
    porPagar: 0, cantidadPorPagar: 0,
    pagado: 0, cantidadPagadas: 0,
    porDescontar: 0, cantidadPorDescontar: 0,
    anuladas: 0,
    saldo: 0,
  };
  for (const c of comisiones || []) {
    const valor = numero(c?.valor);
    if (c?.estado === ESTADO_COMISION.porPagar) {
      r.porPagar += valor; r.cantidadPorPagar += 1;
      r.ventas += 1; r.baseVentas += numero(c.base);
    } else if (c?.estado === ESTADO_COMISION.pagada) {
      r.pagado += valor; r.cantidadPagadas += 1;
      r.ventas += 1; r.baseVentas += numero(c.base);
    } else if (c?.estado === ESTADO_COMISION.porDescontar) {
      r.porDescontar += valor; r.cantidadPorDescontar += 1;
    } else if (c?.estado === ESTADO_COMISION.anulada) {
      r.anuladas += 1;
    }
  }
  r.saldo = r.porPagar - r.porDescontar;
  return r;
}

/** De la mas reciente a la mas antigua; a igual fecha, por numero de cotizacion. */
export function ordenarComisiones(comisiones) {
  return [...(comisiones || [])].sort((a, b) => (
    texto(b.fechaAprobacion).localeCompare(texto(a.fechaAprobacion)) ||
    texto(b.cotizacionNumero).localeCompare(texto(a.cotizacionNumero), "es", { numeric: true })
  ));
}

const estaAprobada = (c) => c?.estado === "Aprobada";

/**
 * Cotizaciones aprobadas que deberian tener comision y no la tienen.
 *
 * Pasa cuando alguien aprueba con una version vieja del programa abierta, o
 * cuando la tabla de comisiones todavia no existia. La cotizacion no guarda
 * cuando se aprobo, asi que se propone la fecha de inicio de su obra (se pone
 * al aprobar) y un administrador la confirma antes de registrarla.
 */
export function aprobadasSinComision(cotizaciones, obras, comisiones, regla = REGLA_COMISION) {
  return aprobadasSinRegistrar(cotizaciones, obras, comisiones)
    .filter((f) => generaComision(f.fechaSugerida, regla));
}

/**
 * TODAS las cotizaciones aprobadas que no tienen comision, sean de cuando
 * sean, de la mas reciente a la mas antigua.
 *
 * Es la lista de donde un administrador escoge ventas viejas -aprobadas antes
 * de la fecha de inicio de la regla- que se acordo reconocer. No entran solas:
 * alguien las elige una por una y confirma su fecha.
 */
export function aprobadasSinRegistrar(cotizaciones, obras, comisiones) {
  const conComision = new Set((comisiones || []).map((c) => texto(c.cotizacionId)));
  const obraDe = new Map((obras || []).map((o) => [texto(o.id), o]));
  const faltantes = [];
  for (const cot of cotizaciones || []) {
    if (!estaAprobada(cot) || conComision.has(texto(cot.id))) continue;
    // La obra guarda de que cotizacion salio; en datos viejos, con el numero
    // de la cotizacion en vez de su id.
    const obra = obraDe.get(texto(cot.obraId)) ||
      (obras || []).find((o) => {
        const vinculo = texto(o.cotizacionId);
        return Boolean(vinculo) && (vinculo === texto(cot.id) || vinculo === texto(cot.numero));
      }) || null;
    const fechaSugerida = texto(obra?.fechaInicio).slice(0, 10) || texto(cot.fecha).slice(0, 10);
    faltantes.push({ cotizacion: cot, obraId: obra?.id || cot.obraId || null, fechaSugerida });
  }
  return faltantes.sort((a, b) => (
    b.fechaSugerida.localeCompare(a.fechaSugerida) ||
    texto(b.cotizacion.numero).localeCompare(texto(a.cotizacion.numero), "es", { numeric: true })
  ));
}

/** La comision ya no coincide con lo que vale hoy la cotizacion (alguien la edito). */
export function baseDesactualizada(comision, cotizacion) {
  if (!comision || !cotizacion || comision.estado !== ESTADO_COMISION.porPagar) return null;
  if (!estaAprobada(cotizacion)) return null;
  const actual = baseDeCotizacion(cotizacion);
  return actual > 0 && actual !== Math.round(numero(comision.base)) ? actual : null;
}
