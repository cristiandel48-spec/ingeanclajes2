// Reporte de comisiones para nomina.
//
// Es el documento con el que se le pide a nomina que pague: quien cobra, de
// que periodo, cada venta con su cliente, lo que se hizo, la base antes de
// IVA, el porcentaje y el valor, y al final lo que hay que consignar.
//
// Aqui se arman los datos (una sola vez) y la hoja de Excel. El PDF sale de
// los mismos datos en comisionesReportePdf.js, asi los dos archivos no pueden
// decir cosas distintas.

import {
  ESTADO_COMISION,
  REGLA_COMISION,
  esBeneficiario,
  mesDe,
  nombreDeMes,
  ordenarComisiones,
} from "./comisiones";
import { getTipoCotizacionLabel, tipoCotizacionCanonico } from "./cotizaciones";
import { fmtD } from "./format";

export const EMPRESA_REPORTE = { razonSocial: "Ingeanclajes S.A.S.", nit: "900.193.965-4" };

// Que comisiones lleva el reporte.
//   porPagar  lo que nomina tiene que pagar (el uso normal).
//   pagadas   soporte de lo que ya se pago.
//   todas     las dos, para un corte completo del periodo.
// Las anuladas nunca salen: no se deben.
export const OPCIONES_INCLUIR = [
  { id: "porPagar", label: "Por pagar" },
  { id: "pagadas", label: "Pagadas" },
  { id: "todas", label: "Todas" },
];

const texto = (v) => String(v ?? "").trim();
const numero = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/**
 * «Lo que se hizo» en la venta: el tipo de sistema y la obra.
 *
 * El tipo solo se pone si la cotizacion lo trae escrito. Las cotizaciones
 * viejas no lo tienen, y el resto del programa las trata como «linea de vida»
 * por defecto: en un documento para nomina eso seria inventarse el trabajo.
 */
export function trabajoRealizado(comision, cotizacion) {
  const obra = texto(cotizacion?.obra) || texto(comision?.obra);
  if (!cotizacion) return obra;
  const propuestas = Array.isArray(cotizacion.propuestas) ? cotizacion.propuestas : [];
  const activa = propuestas.find((p) => p?.id && p.id === cotizacion.propuestaActivaId) || propuestas[0] || null;
  const tipoEscrito = texto(activa?.tipoCotizacion) || texto(cotizacion.tipoCotizacion);
  const canonico = tipoCotizacionCanonico(tipoEscrito);
  let sistema = "";
  if (canonico === "manual") sistema = texto(cotizacion.textosDocumento?.tituloPortada);
  else if (tipoEscrito) sistema = getTipoCotizacionLabel(tipoEscrito);
  // Si la obra ya se llama como el sistema, no se repite.
  if (sistema && obra && obra.toLowerCase().includes(sistema.toLowerCase())) return obra;
  return [sistema, obra].filter(Boolean).join(" · ");
}

// La ficha de quien cobra, si esta en Personal: de ahi salen la cedula y el
// cargo que nomina necesita para identificarla.
function fichaDelBeneficiario(empleados, regla) {
  const ficha = (empleados || []).find((e) => esBeneficiario({ nombre: e?.nombre, email: e?.email }, "", regla));
  return {
    nombre: texto(ficha?.nombre) || regla.beneficiario,
    documento: texto(ficha?.cedula),
    cargo: texto(ficha?.cargo),
  };
}

function entra(comision, incluir) {
  if (incluir === "pagadas") return comision.estado === ESTADO_COMISION.pagada;
  if (incluir === "todas") {
    return comision.estado === ESTADO_COMISION.porPagar || comision.estado === ESTADO_COMISION.pagada;
  }
  return comision.estado === ESTADO_COMISION.porPagar;
}

function periodoDe(filas, mes) {
  if (mes && mes !== "todo") return nombreDeMes(mes);
  const fechas = filas.map((f) => f.fechaAprobacion).filter(Boolean).sort();
  if (!fechas.length) return "Sin ventas";
  const [desde, hasta] = [fechas[0], fechas[fechas.length - 1]];
  return desde === hasta ? fmtD(desde) : `Del ${fmtD(desde)} al ${fmtD(hasta)}`;
}

/**
 * Arma el reporte.
 *
 * @param {object} datos
 * @param {string} [datos.incluir]  porPagar | pagadas | todas
 * @param {string} [datos.mes]      «2026-12» o «todo»
 *
 * Los descuentos son las comisiones que se pagaron y cuya venta despues se
 * desaprobo. No dependen del mes: mientras esten pendientes se restan de lo
 * que se va a pagar, asi que entran siempre que el reporte lleve algo por
 * pagar.
 */
export function armarReporteComisiones({
  comisiones = [],
  cotizaciones = [],
  empleados = [],
  incluir = "porPagar",
  mes = "todo",
  fechaEmision = "",
  observaciones = "",
  regla = REGLA_COMISION,
} = {}) {
  const cotizacionDe = new Map((cotizaciones || []).map((c) => [texto(c.id), c]));
  const delMes = (c) => mes === "todo" || !mes || mesDe(c.fechaAprobacion) === mes;

  const aFila = (c, i) => {
    const cotizacion = cotizacionDe.get(texto(c.cotizacionId)) || null;
    return {
      n: i + 1,
      fechaAprobacion: texto(c.fechaAprobacion).slice(0, 10),
      cotizacion: texto(c.cotizacionNumero) || texto(c.cotizacionId),
      cliente: texto(c.cliente),
      nit: texto(cotizacion?.nit),
      trabajo: trabajoRealizado(c, cotizacion),
      obraId: texto(c.obraId),
      base: Math.round(numero(c.base)),
      porcentaje: numero(c.porcentaje),
      valor: Math.round(numero(c.valor)),
      estado: c.estado,
      fechaPago: texto(c.fechaPago).slice(0, 10),
    };
  };

  // De la mas antigua a la mas reciente: asi se lee una liquidacion.
  const elegidas = ordenarComisiones((comisiones || []).filter((c) => delMes(c) && entra(c, incluir))).reverse();
  const filas = elegidas.map(aFila);

  const llevaPorPagar = incluir !== "pagadas";
  const descuentos = llevaPorPagar
    ? ordenarComisiones((comisiones || []).filter((c) => c.estado === ESTADO_COMISION.porDescontar)).reverse().map(aFila)
    : [];

  const suma = (lista, campo) => lista.reduce((s, f) => s + f[campo], 0);
  const porPagar = suma(filas.filter((f) => f.estado === ESTADO_COMISION.porPagar), "valor");
  const pagado = suma(filas.filter((f) => f.estado === ESTADO_COMISION.pagada), "valor");
  const totalDescuentos = suma(descuentos, "valor");

  return {
    titulo: "Liquidación de comisiones de ventas",
    empresa: EMPRESA_REPORTE,
    beneficiario: fichaDelBeneficiario(empleados, regla),
    concepto: `Comisión por ventas · ${String(regla.porcentaje).replace(".", ",")} % del valor antes de IVA`,
    incluir,
    periodo: periodoDe(filas, mes),
    fechaEmision: texto(fechaEmision).slice(0, 10),
    observaciones: texto(observaciones),
    filas,
    descuentos,
    totales: {
      ventas: filas.length,
      base: suma(filas, "base"),
      comision: suma(filas, "valor"),
      porPagar,
      pagado,
      descuentos: totalDescuentos,
      // Lo que nomina consigna. Puede dar negativo si los descuentos superan
      // lo pendiente: entonces no se paga nada y queda saldo en contra.
      neto: porPagar - totalDescuentos,
    },
  };
}

/** Nombre del archivo, sin extension: «Comisiones Camila Sepúlveda - Diciembre de 2026». */
export function nombreReporteComisiones(reporte) {
  return ["Comisiones", reporte.beneficiario.nombre, "-", reporte.periodo]
    .join(" ")
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Las hojas del libro de Excel (para construirXlsx de xlsxSimple.js). */
export function hojasExcelReporte(reporte) {
  const enc = (v) => ({ v, s: "encabezado" });
  const neg = (v) => ({ v, s: "negrita" });
  const tenue = (v) => ({ v, s: "tenue" });
  const fecha = (v) => (v ? { v, s: "fecha" } : "");
  const { totales, beneficiario, empresa } = reporte;

  const dato = (etiqueta, valor) => [tenue(etiqueta), valor || "—"];
  const columnas = [
    "N.º", "Fecha de aprobación", "Cotización", "Cliente", "NIT del cliente", "Trabajo realizado",
    "Obra", "Base antes de IVA", "% comisión", "Valor comisión", "Estado", "Fecha de pago",
  ];
  const filaDe = (f) => [
    f.n, fecha(f.fechaAprobacion), f.cotizacion, f.cliente, f.nit, f.trabajo,
    f.obraId, f.base, f.porcentaje, f.valor, f.estado, fecha(f.fechaPago),
  ];
  // Para que el total quede bajo su columna.
  const hasta = (indice, celdas) => [...Array(indice).fill(""), ...celdas];

  const filas = [
    [{ v: reporte.titulo, s: "titulo" }],
    [tenue(`${empresa.razonSocial} · NIT ${empresa.nit}`)],
    [],
    dato("Beneficiario", beneficiario.nombre),
    dato("Documento", beneficiario.documento),
    dato("Cargo", beneficiario.cargo),
    dato("Concepto de nómina", reporte.concepto),
    dato("Periodo", reporte.periodo),
    [tenue("Fecha de emisión"), fecha(reporte.fechaEmision) || "—"],
    [],
    columnas.map(enc),
    ...reporte.filas.map(filaDe),
    hasta(6, [neg("Total"), neg(totales.base), "", neg(totales.comision)]),
  ];
  const filaEncabezado = 11;

  if (reporte.descuentos.length) {
    filas.push(
      [],
      [neg("Descuentos: comisiones pagadas de ventas que después se desaprobaron")],
      ...reporte.descuentos.map(filaDe),
      hasta(6, [neg("Total descuentos"), "", "", neg(-totales.descuentos)]),
    );
  }

  filas.push([]);
  if (reporte.incluir !== "pagadas") {
    if (reporte.incluir === "todas") {
      filas.push(hasta(6, [neg("Ya pagado"), "", "", neg(totales.pagado)]));
      filas.push(hasta(6, [neg("Por pagar"), "", "", neg(totales.porPagar)]));
    }
    filas.push(hasta(6, [neg("NETO A PAGAR"), "", "", neg(totales.neto)]));
  } else {
    filas.push(hasta(6, [neg("TOTAL PAGADO"), "", "", neg(totales.pagado)]));
  }

  if (reporte.observaciones) filas.push([], [tenue("Observaciones")], [reporte.observaciones]);
  filas.push(
    [],
    [],
    ["Elaboró", "", "", "Aprobó (Gerencia)", "", "", "", "Recibe (Nómina)"],
    [tenue("Nombre y firma"), "", "", tenue("Nombre y firma"), "", "", "", tenue("Nombre, firma y fecha")],
  );

  return [{
    nombre: "Comisiones",
    anchos: [18, 18, 13, 34, 16, 40, 10, 18, 11, 16, 13, 14],
    filasFijas: filaEncabezado,
    filas,
  }];
}
