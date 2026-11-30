import { describe, expect, it } from "vitest";
import { marcarPagadas, registrarAprobacion, registrarDesaprobacion } from "./comisiones";
import {
  armarReporteComisiones,
  hojasExcelReporte,
  nombreReporteComisiones,
  trabajoRealizado,
} from "./comisionesReporte";

const ITEMS = [{ id: 1, desc: "LINEA DE VIDA", cant: 1, unit: "GL", vu: 1000000 }];
const cot = (id, numero, cliente, obra, extra = {}) => ({
  id, numero, cliente, obra, nit: "900.111.222-3", estado: "Aprobada", items: ITEMS, util: 10, ...extra,
});
const COTS = [
  cot("COT-101", "C-26301", "UNIVERSIDAD DE ENVIGADO", "CUBIERTA BLOQUE C", { tipoCotizacion: "linea_vida" }),
  cot("COT-102", "C-26302", "PTAR SAN FERNANDO", "PEDESTALES", { tipoCotizacion: "puntos_anclaje" }),
  cot("COT-103", "C-26303", "ALMACENES LA 33", "BODEGA NORTE"),
  cot("COT-104", "C-26304", "CONSTRUCTORA ANDINA", "TORRE 4", { tipoCotizacion: "escaleras" }),
];
const aprobar = (lista, c, base, fecha) => registrarAprobacion(lista, { cotizacion: c, base, obraId: `OB-${c.id.slice(-3)}`, fecha });

// Diciembre: 101 pagada, 102 por pagar. Enero: 103 por pagar.
// 104 se pago en diciembre y la venta se cayo en enero: por descontar.
let COMISIONES = [];
COMISIONES = aprobar(COMISIONES, COTS[0], 46200000, "2026-12-02");
COMISIONES = aprobar(COMISIONES, COTS[1], 20350000, "2026-12-09");
COMISIONES = aprobar(COMISIONES, COTS[2], 10560000, "2027-01-08");
COMISIONES = aprobar(COMISIONES, COTS[3], 7920000, "2026-12-11");
COMISIONES = marcarPagadas(COMISIONES, ["COM-101", "COM-104"], { fecha: "2026-12-31" });
COMISIONES = registrarDesaprobacion(COMISIONES, "COT-104", "2027-01-05");

const EMPLEADOS = [
  { id: "e1", nombre: "Jhon Jaime Sepúlveda", cedula: "111", cargo: "GERENTE" },
  { id: "e2", nombre: "MARIA CAMILA SEPULVEDA", cedula: "1.037.555.444", cargo: "DIRECTORA COMERCIAL" },
];

const armar = (extra = {}) => armarReporteComisiones({
  comisiones: COMISIONES, cotizaciones: COTS, empleados: EMPLEADOS, fechaEmision: "2027-01-31", ...extra,
});

describe("reporte para nomina", () => {
  it("por defecto lleva lo que esta por pagar, de la mas antigua a la mas reciente", () => {
    const r = armar();
    expect(r.filas.map((f) => f.cotizacion)).toEqual(["C-26302", "C-26303"]);
    expect(r.filas[0]).toMatchObject({
      n: 1,
      fechaAprobacion: "2026-12-09",
      cliente: "PTAR SAN FERNANDO",
      nit: "900.111.222-3",
      trabajo: "Puntos de anclaje · PEDESTALES",
      obraId: "OB-102",
      base: 20350000,
      porcentaje: 2,
      valor: 407000,
      estado: "Por pagar",
    });
  });

  it("resta lo que se pago por ventas que se cayeron y da el neto a consignar", () => {
    const r = armar();
    expect(r.descuentos.map((f) => f.cotizacion)).toEqual(["C-26304"]);
    expect(r.totales).toMatchObject({
      ventas: 2,
      base: 30910000,
      comision: 618200,
      porPagar: 618200,
      descuentos: 158400,
      neto: 459800,
    });
  });

  it("filtra por mes; los descuentos pendientes entran igual", () => {
    const r = armar({ mes: "2027-01" });
    expect(r.filas.map((f) => f.cotizacion)).toEqual(["C-26303"]);
    expect(r.periodo).toBe("Enero de 2027");
    expect(r.totales).toMatchObject({ porPagar: 211200, descuentos: 158400, neto: 52800 });
  });

  it("el reporte de pagadas no lleva descuentos ni neto por pagar", () => {
    const r = armar({ incluir: "pagadas" });
    expect(r.filas.map((f) => f.cotizacion)).toEqual(["C-26301"]);
    expect(r.filas[0].fechaPago).toBe("2026-12-31");
    expect(r.descuentos).toEqual([]);
    expect(r.totales).toMatchObject({ pagado: 924000, porPagar: 0, descuentos: 0 });
  });

  it("«todas» junta pagadas y por pagar, nunca las anuladas", () => {
    const anulada = registrarDesaprobacion(COMISIONES, "COT-102", "2027-01-10");
    const r = armar({ comisiones: anulada, incluir: "todas" });
    expect(r.filas.map((f) => f.cotizacion)).toEqual(["C-26301", "C-26303"]);
    expect(r.totales).toMatchObject({ pagado: 924000, porPagar: 211200 });
  });

  it("toma la cedula y el cargo de la ficha de la beneficiaria en Personal", () => {
    expect(armar().beneficiario).toEqual({
      nombre: "MARIA CAMILA SEPULVEDA", documento: "1.037.555.444", cargo: "DIRECTORA COMERCIAL",
    });
    // Sin ficha, queda el nombre de la regla y lo demas en blanco para llenar.
    expect(armar({ empleados: [] }).beneficiario).toEqual({ nombre: "Camila Sepúlveda", documento: "", cargo: "" });
  });

  it("sin mes, el periodo es el rango de las ventas", () => {
    expect(armar().periodo).toMatch(/^Del 09 .* 2026 al 08 .* 2027$/);
    expect(armar({ comisiones: [] }).periodo).toBe("Sin ventas");
  });

  it("el nombre del archivo no lleva caracteres que Windows rechaza", () => {
    expect(nombreReporteComisiones(armar({ mes: "2026-12" }))).toBe("Comisiones MARIA CAMILA SEPULVEDA - Diciembre de 2026");
    expect(nombreReporteComisiones({ beneficiario: { nombre: "A/B" }, periodo: "x: y?" })).toBe("Comisiones A B - x y");
  });
});

describe("lo que se hizo", () => {
  it("pone el sistema solo si la cotizacion lo trae escrito", () => {
    expect(trabajoRealizado({ obra: "X" }, COTS[0])).toBe("Línea de vida · CUBIERTA BLOQUE C");
    // Una cotizacion vieja sin tipo no se etiqueta como linea de vida.
    expect(trabajoRealizado({ obra: "X" }, COTS[2])).toBe("BODEGA NORTE");
  });

  it("sin cotizacion usa la obra guardada en la comision", () => {
    expect(trabajoRealizado({ obra: "OBRA GUARDADA" }, null)).toBe("OBRA GUARDADA");
  });

  it("no repite el sistema si la obra ya lo dice", () => {
    const c = cot("COT-9", "C-9", "CLIENTE", "Escaleras torre 2", { tipoCotizacion: "escaleras" });
    expect(trabajoRealizado({}, c)).toBe("Escaleras torre 2");
  });

  it("usa el tipo de la propuesta aprobada", () => {
    const c = cot("COT-8", "C-8", "CLIENTE", "PLANTA", {
      tipoCotizacion: "linea_vida",
      propuestaActivaId: "p2",
      propuestas: [{ id: "p1", tipoCotizacion: "linea_vida" }, { id: "p2", tipoCotizacion: "caminaderos" }],
    });
    expect(trabajoRealizado({}, c)).toBe("Caminaderos · PLANTA");
  });
});

describe("hoja de Excel", () => {
  const valores = (fila) => fila.map((c) => (c !== null && typeof c === "object" ? c.v : c));

  it("lleva los datos de quien cobra, una fila por venta y el neto", () => {
    const [hoja] = hojasExcelReporte(armar());
    const filas = hoja.filas.map(valores);
    expect(filas[0][0]).toBe("Liquidación de comisiones de ventas");
    expect(filas).toContainEqual(["Beneficiario", "MARIA CAMILA SEPULVEDA"]);
    expect(filas).toContainEqual(["Documento", "1.037.555.444"]);

    const encabezado = filas.findIndex((f) => f[0] === "N.º");
    expect(hoja.filasFijas).toBe(encabezado + 1);
    expect(filas[encabezado]).toEqual([
      "N.º", "Fecha de aprobación", "Cotización", "Cliente", "NIT del cliente", "Trabajo realizado",
      "Obra", "Base antes de IVA", "% comisión", "Valor comisión", "Estado", "Fecha de pago",
    ]);
    // Las cifras van como numero, para que nomina pueda sumar.
    expect(filas[encabezado + 1].slice(7, 10)).toEqual([20350000, 2, 407000]);
    expect(filas).toContainEqual(["", "", "", "", "", "", "NETO A PAGAR", "", "", 459800]);
    expect(filas).toContainEqual(["", "", "", "", "", "", "Total descuentos", "", "", -158400]);
  });

  it("el de pagadas cierra con el total pagado", () => {
    const [hoja] = hojasExcelReporte(armar({ incluir: "pagadas" }));
    expect(hoja.filas.map(valores)).toContainEqual(["", "", "", "", "", "", "TOTAL PAGADO", "", "", 924000]);
  });
});
