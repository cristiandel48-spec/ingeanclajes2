import { describe, expect, it } from "vitest";
import {
  ESTADO_COMISION,
  REGLA_COMISION,
  actualizarBase,
  aprobadasSinComision,
  aprobadasSinRegistrar,
  baseDeCotizacion,
  baseDesactualizada,
  calcularComision,
  deshacerPago,
  esBeneficiario,
  generaComision,
  idComision,
  marcarDescontada,
  marcarPagadas,
  mesesConComisiones,
  nombreDeMes,
  puedePagarComisiones,
  registrarAprobacion,
  registrarDesaprobacion,
  resumirComisiones,
} from "./comisiones";

const ITEMS = [
  { id: 1, desc: "LINEA DE VIDA", cant: 2, unit: "ML", vu: 100000 },
  { id: 2, desc: "CERTIFICACION", cant: 1, unit: "UND", vu: 50000 },
];
// 250.000 de subtotal + 25.000 de utilidad = 275.000 antes de IVA.
const COT = { id: "COT-012", numero: "C-26300", cliente: "ACME S.A.S", obra: "BODEGA", estado: "Aprobada", items: ITEMS, util: 10 };

const aprobar = (lista, extra = {}) => registrarAprobacion(lista, {
  cotizacion: COT, base: 10000000, obraId: "OB-040", fecha: "2026-12-03", ...extra,
});

describe("la regla", () => {
  it("es el 2 % desde el 1 de diciembre de 2026", () => {
    expect(REGLA_COMISION.porcentaje).toBe(2);
    expect(REGLA_COMISION.desde).toBe("2026-12-01");
  });

  it("calcula el 2 % en pesos enteros", () => {
    expect(calcularComision(10000000)).toBe(200000);
    expect(calcularComision(9999980)).toBe(200000);
    expect(calcularComision(1234567)).toBe(24691);
    expect(calcularComision(-5)).toBe(0);
    expect(calcularComision("")).toBe(0);
  });

  it("la base es el valor de la venta antes de IVA", () => {
    // Total con IVA 279.750; el IVA (4.750) no entra.
    expect(baseDeCotizacion(COT)).toBe(275000);
    expect(calcularComision(baseDeCotizacion(COT))).toBe(5500);
  });

  it("solo cuenta lo aprobado desde la fecha de inicio", () => {
    expect(generaComision("2026-11-30")).toBe(false);
    expect(generaComision("2026-12-01")).toBe(true);
    expect(generaComision("2027-01-15T10:00:00")).toBe(true);
    expect(generaComision("")).toBe(false);
  });

  it("la comision lleva el consecutivo de la cotizacion", () => {
    expect(idComision("COT-012")).toBe("COM-012");
    expect(idComision("X9")).toBe("COM-X9");
  });
});

describe("al aprobar", () => {
  it("crea la comision por pagar con la foto de la venta", () => {
    const [c] = aprobar([]);
    expect(c).toMatchObject({
      id: "COM-012",
      cotizacionId: "COT-012",
      cotizacionNumero: "C-26300",
      cliente: "ACME S.A.S",
      obra: "BODEGA",
      obraId: "OB-040",
      beneficiario: "Camila Sepúlveda",
      fechaAprobacion: "2026-12-03",
      base: 10000000,
      porcentaje: 2,
      valor: 200000,
      estado: "Por pagar",
    });
  });

  it("no crea nada antes de la fecha de inicio", () => {
    expect(aprobar([], { fecha: "2026-11-30" })).toEqual([]);
  });

  it("aprobar dos veces no duplica", () => {
    const una = aprobar([]);
    const dos = aprobar(una, { base: 12000000, fecha: "2026-12-05" });
    expect(dos).toHaveLength(1);
    expect(dos[0]).toMatchObject({ base: 12000000, valor: 240000, fechaAprobacion: "2026-12-05" });
  });

  it("no toca una comision ya pagada", () => {
    const pagada = marcarPagadas(aprobar([]), ["COM-012"], { fecha: "2026-12-31" });
    const otraVez = aprobar(pagada, { base: 99000000, fecha: "2027-01-10" });
    expect(otraVez[0]).toMatchObject({ estado: "Pagada", base: 10000000, valor: 200000, fechaPago: "2026-12-31" });
  });
});

describe("al desaprobar", () => {
  it("anula lo que no se ha pagado", () => {
    const [c] = registrarDesaprobacion(aprobar([]), "COT-012", "2026-12-10");
    expect(c).toMatchObject({ estado: "Anulada", fechaAnulacion: "2026-12-10", valor: 200000 });
  });

  it("deja por descontar lo que ya se pago", () => {
    const pagada = marcarPagadas(aprobar([]), ["COM-012"], { fecha: "2026-12-31" });
    const [c] = registrarDesaprobacion(pagada, "COT-012", "2027-01-08");
    expect(c).toMatchObject({ estado: "Por descontar", fechaPago: "2026-12-31", fechaAnulacion: "2027-01-08" });
  });

  it("volver a aprobar revive la anulada con el valor nuevo", () => {
    const anulada = registrarDesaprobacion(aprobar([]), "COT-012", "2026-12-10");
    const [c] = aprobar(anulada, { base: 8000000, fecha: "2026-12-15" });
    expect(c).toMatchObject({ estado: "Por pagar", base: 8000000, valor: 160000, fechaAprobacion: "2026-12-15", fechaAnulacion: null });
  });

  it("volver a aprobar una venta pagada quita el descuento pendiente", () => {
    const pagada = marcarPagadas(aprobar([]), ["COM-012"], { fecha: "2026-12-31" });
    const caida = registrarDesaprobacion(pagada, "COT-012", "2027-01-08");
    const [c] = aprobar(caida, { fecha: "2027-01-09" });
    expect(c).toMatchObject({ estado: "Pagada", fechaPago: "2026-12-31", fechaAnulacion: null, valor: 200000 });
  });

  it("sin comision no hace nada", () => {
    expect(registrarDesaprobacion([], "COT-012", "2026-12-10")).toEqual([]);
  });
});

describe("pagos", () => {
  const dos = [
    ...aprobar([]),
    ...registrarAprobacion([], { cotizacion: { ...COT, id: "COT-013", numero: "C-26301" }, base: 5000000, obraId: "OB-041", fecha: "2026-12-20" }),
  ];

  it("marca pagadas solo las elegidas", () => {
    const r = marcarPagadas(dos, ["COM-013"], { fecha: "2026-12-31", nota: "Transferencia" });
    expect(r[0].estado).toBe("Por pagar");
    expect(r[1]).toMatchObject({ estado: "Pagada", fechaPago: "2026-12-31", notaPago: "Transferencia" });
  });

  it("sin fecha no paga", () => {
    expect(marcarPagadas(dos, ["COM-013"], { fecha: "" })).toBe(dos);
  });

  it("deshacer un pago lo devuelve a por pagar", () => {
    const pagadas = marcarPagadas(dos, ["COM-012"], { fecha: "2026-12-31" });
    expect(deshacerPago(pagadas, "COM-012")[0]).toMatchObject({ estado: "Por pagar", fechaPago: null });
  });

  it("el saldo resta lo que hay que descontar", () => {
    const pagada = marcarPagadas(dos, ["COM-012"], { fecha: "2026-12-31" });
    const caida = registrarDesaprobacion(pagada, "COT-012", "2027-01-08");
    const r = resumirComisiones(caida);
    expect(r).toMatchObject({ porPagar: 100000, porDescontar: 200000, saldo: -100000, cantidadPorPagar: 1 });
    // La venta caida deja de contar como venta.
    expect(r.ventas).toBe(1);
    expect(r.baseVentas).toBe(5000000);
  });

  it("descontada queda anulada y sale del saldo", () => {
    const pagada = marcarPagadas(dos, ["COM-012"], { fecha: "2026-12-31" });
    const caida = registrarDesaprobacion(pagada, "COT-012", "2027-01-08");
    const cerrada = marcarDescontada(caida, "COM-012", { fecha: "2027-01-31" });
    expect(cerrada[0].estado).toBe(ESTADO_COMISION.anulada);
    expect(resumirComisiones(cerrada).saldo).toBe(100000);
  });
});

describe("cuando la cotizacion cambia despues de aprobarse", () => {
  it("avisa del valor nuevo y deja actualizarlo", () => {
    const lista = registrarAprobacion([], { cotizacion: COT, base: 275000, obraId: "OB-040", fecha: "2026-12-03" });
    expect(baseDesactualizada(lista[0], COT)).toBeNull();

    const editada = { ...COT, items: [...ITEMS, { id: 3, desc: "PUNTO DE ANCLAJE", cant: 1, unit: "UND", vu: 100000 }] };
    // 350.000 + 35.000 de utilidad.
    expect(baseDesactualizada(lista[0], editada)).toBe(385000);
    expect(actualizarBase(lista, "COM-012", 385000)[0]).toMatchObject({ base: 385000, valor: 7700 });
  });

  it("no propone cambiar una comision ya pagada", () => {
    const lista = marcarPagadas(
      registrarAprobacion([], { cotizacion: COT, base: 100, obraId: "OB-040", fecha: "2026-12-03" }),
      ["COM-012"], { fecha: "2026-12-31" },
    );
    expect(baseDesactualizada(lista[0], COT)).toBeNull();
    expect(actualizarBase(lista, "COM-012", 385000)[0].base).toBe(100);
  });
});

describe("aprobadas sin comision", () => {
  const obras = [
    { id: "OB-040", cotizacionId: "COT-012", fechaInicio: "2026-12-03" },
    { id: "OB-030", cotizacionId: "C-26200", fechaInicio: "2026-10-10" },
  ];
  const vieja = { id: "COT-005", numero: "C-26200", estado: "Aprobada", fecha: "2026-10-01", items: ITEMS };
  const pendiente = { id: "COT-014", numero: "C-26302", estado: "Pendiente", fecha: "2026-12-04", items: ITEMS };

  it("encuentra la aprobada desde diciembre que no tiene comision", () => {
    const r = aprobadasSinComision([COT, vieja, pendiente], obras, []);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ obraId: "OB-040", fechaSugerida: "2026-12-03" });
    expect(r[0].cotizacion.id).toBe("COT-012");
  });

  it("para agregar a mano ofrece tambien las anteriores a la fecha de inicio", () => {
    const r = aprobadasSinRegistrar([COT, vieja, pendiente], obras, []);
    // Las aprobadas, de la mas reciente a la mas antigua; la pendiente no.
    expect(r.map((f) => f.cotizacion.id)).toEqual(["COT-012", "COT-005"]);
    expect(r[1]).toMatchObject({ obraId: "OB-030", fechaSugerida: "2026-10-10" });
  });

  it("una venta anterior solo entra si un administrador la agrega a proposito", () => {
    const datos = { cotizacion: vieja, base: 250000, obraId: "OB-030", fecha: "2026-10-10" };
    expect(registrarAprobacion([], datos)).toEqual([]);
    const [c] = registrarAprobacion([], { ...datos, aunqueSeaAnterior: true });
    expect(c).toMatchObject({
      id: "COM-005", cotizacionId: "COT-005", fechaAprobacion: "2026-10-10",
      base: 250000, porcentaje: 2, valor: 5000, estado: "Por pagar",
    });
    // Y ya no vuelve a salir en la lista para agregar.
    expect(aprobadasSinRegistrar([vieja], obras, [c])).toEqual([]);
  });

  it("sin fecha no se agrega nada", () => {
    expect(registrarAprobacion([], { cotizacion: vieja, base: 1, fecha: "", aunqueSeaAnterior: true })).toEqual([]);
  });

  it("no repite la que ya tiene comision, aunque este anulada", () => {
    const anulada = registrarDesaprobacion(aprobar([]), "COT-012", "2026-12-10");
    expect(aprobadasSinComision([COT], obras, anulada)).toEqual([]);
  });
});

describe("quien puede pagar", () => {
  const admin = { role: "admin", activo: true, nombre: "Jhon Jaime Sepúlveda", email: "gerencia@prueba.local" };

  it("reconoce a la beneficiaria por nombre completo o por correo", () => {
    expect(esBeneficiario({ nombre: "María Camila Sepulveda" })).toBe(true);
    expect(esBeneficiario({ nombre: "Otra", email: REGLA_COMISION.beneficiarioEmail.toUpperCase() })).toBe(true);
    expect(esBeneficiario({ nombre: "Usuario" }, REGLA_COMISION.beneficiarioEmail)).toBe(true);
    // Otro Sepúlveda, u otra Camila, no son ella.
    expect(esBeneficiario(admin)).toBe(false);
    expect(esBeneficiario({ nombre: "Camila Montoya" })).toBe(false);
    expect(esBeneficiario(null)).toBe(false);
  });

  it("paga un administrador, nunca la beneficiaria ni otro rol", () => {
    expect(puedePagarComisiones(admin)).toBe(true);
    expect(puedePagarComisiones({ role: "admin", activo: true, nombre: "Camila Sepúlveda" })).toBe(false);
    expect(puedePagarComisiones({ role: "manager", activo: true, nombre: "Paola Escobar" })).toBe(false);
    expect(puedePagarComisiones({ ...admin, activo: false })).toBe(false);
    expect(puedePagarComisiones(null)).toBe(false);
  });
});

describe("meses", () => {
  it("lista los meses del mas reciente al mas antiguo, con su nombre", () => {
    const lista = [{ fechaAprobacion: "2026-12-03" }, { fechaAprobacion: "2027-01-08" }, { fechaAprobacion: "2026-12-20" }];
    expect(mesesConComisiones(lista)).toEqual(["2027-01", "2026-12"]);
    expect(nombreDeMes("2026-12")).toBe("Diciembre de 2026");
    expect(nombreDeMes("")).toBe("Sin fecha");
  });
});
