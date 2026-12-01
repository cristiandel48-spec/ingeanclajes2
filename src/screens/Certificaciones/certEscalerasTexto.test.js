import { describe, it, expect } from "vitest";
import {
  construirTextoSistema,
  descripcionEscalera,
  recomendacionesDeConexion,
  textoGarantia,
  tipoEscaleraDesdeTexto,
} from "./certConfig";
import { fichasParaCertificacion } from "../../lib/fichasTecnicas";

describe("descripcionEscalera", () => {
  it("nombra la escalera con su tipo y su longitud", () => {
    expect(descripcionEscalera({ tipoEscalera: "TIPO GATO", longitud: "6 metros" }))
      .toBe("una (1) escalera tipo gato de 6 metros");
    expect(descripcionEscalera({ tipoEscalera: "TIPO GATO CON LÍNEA DE VIDA VERTICAL", longitud: "6 metros" }))
      .toBe("una (1) escalera tipo gato de 6 metros con su respectiva línea de vida vertical");
    expect(descripcionEscalera({ tipoEscalera: "TIPO GATO CON JAULA DE SEGURIDAD", longitud: "8 m" }))
      .toBe("una (1) escalera tipo gato de 8 m con jaula de seguridad");
    expect(descripcionEscalera({ tipoEscalera: "ESCALERA MARINERA", longitud: "5.5 metros" }))
      .toBe("una (1) escalera marinera de 5.5 metros");
    expect(descripcionEscalera({ tipoEscalera: "ESCALERA FIJA VERTICAL" }))
      .toBe("una (1) escalera fija vertical");
  });

  it("varias escaleras van en plural", () => {
    expect(descripcionEscalera({ tipoEscalera: "TIPO GATO CON LÍNEA DE VIDA VERTICAL", longitud: "6 m", cantidad: 2 }))
      .toBe("dos (2) escaleras tipo gato de 6 m con sus respectivas líneas de vida verticales");
  });
});

describe("el párrafo de una certificación de escaleras", () => {
  const base = { tipo: "Certificación de Escaleras", tipoSistema: "Escalera fija", cliente: "Constructora Prueba", nit: "900", cantidad: 1 };

  it("sin detalle de la cotización usa el tipo elegido, no «escalera fija con línea de vida»", () => {
    const texto = construirTextoSistema({ ...base, escalera: { tipo: "ESCALERA MARINERA", longitud: "6 metros" } });
    expect(texto).toMatch(/una \(1\) escalera marinera de 6 m/);
    expect(texto).not.toMatch(/l[ií]nea de vida/i);
  });

  it("si la cotización trae el detalle, manda el detalle", () => {
    const texto = construirTextoSistema({ ...base, detalle: "una escalera tipo gato galvanizada de 7 m", escalera: { tipo: "ESCALERA MARINERA" } });
    expect(texto).toMatch(/tipo gato galvanizada/);
    expect(texto).not.toMatch(/marinera/);
  });
});

describe("tipoEscaleraDesdeTexto", () => {
  it("reconoce el tipo en el ítem de la cotización", () => {
    expect(tipoEscaleraDesdeTexto("ESCALERA TIPO GATO CON LINEA DE VIDA VERTICAL")).toBe("TIPO GATO CON LÍNEA DE VIDA VERTICAL");
    expect(tipoEscaleraDesdeTexto("Escalera tipo gato con jaula")).toBe("TIPO GATO CON JAULA DE SEGURIDAD");
    expect(tipoEscaleraDesdeTexto("ESCALERA MARINERA")).toBe("ESCALERA MARINERA");
    expect(tipoEscaleraDesdeTexto("ESCALERA TIPO GATO")).toBe("TIPO GATO");
    expect(tipoEscaleraDesdeTexto("Punto de anclaje")).toBe("");
  });
});

describe("escalera sin línea de vida", () => {
  const sinLinea = { tipoSistema: "Escalera fija", tipoEscalera: "TIPO GATO CON JAULA DE SEGURIDAD" };
  const conLinea = { tipoSistema: "Escalera fija", tipoEscalera: "TIPO GATO CON LÍNEA DE VIDA VERTICAL" };
  const marcadas = (cert) => fichasParaCertificacion(cert, "2026-12-01").filter((f) => f.marcada).map((f) => f.id);

  it("no le recomienda usar la línea de vida vertical", () => {
    expect(recomendacionesDeConexion(sinLinea).join(" ")).not.toMatch(/l[ií]nea de vida/i);
    expect(recomendacionesDeConexion(conLinea).join(" ")).toMatch(/línea de vida vertical/);
  });

  it("lleva la ficha de la escalera vertical, no la de la escalera con línea", () => {
    expect(marcadas(sinLinea)).toEqual(["escalera-vertical"]);
    expect(marcadas(conLinea)).toEqual(["escalera-con-lvv"]);
    // Las de antes, sin tipo de escalera guardado, siguen como estaban.
    expect(marcadas({ tipoSistema: "Escalera fija" })).toEqual(["escalera-con-lvv"]);
  });
});

describe("textoGarantia", () => {
  it("escribe los años en letras y en número", () => {
    expect(textoGarantia(2)).toBe("dos (2) años");
    expect(textoGarantia(1)).toBe("un (1) año");
    expect(textoGarantia(5)).toBe("cinco (5) años");
    expect(textoGarantia(undefined)).toBe("dos (2) años");
  });
});
