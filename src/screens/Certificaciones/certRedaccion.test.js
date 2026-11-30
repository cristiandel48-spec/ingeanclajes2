import { describe, it, expect } from "vitest";
import { construirTextoSistema, recomendacionesDeConexion } from "./certConfig";
import { sanitizarTextoSistema } from "./certSanitizer";

const lugarDe = (texto) => (texto.match(/instalados en [^,]+/) || [""])[0];

describe("«instalados en …» sin «la obra» de sobra", () => {
  const base = { tipo: "Certificación", cliente: "SRP CONSTRUCCIONES", nit: "901204204-0", direccion: "Calle 11 Sur # 29D - 27", detalle: "5 puntos de anclaje" };

  it("si el lugar trae su artículo, va sin «la obra»", () => {
    expect(lugarDe(construirTextoSistema({ ...base, lugar: "la cubierta del cuarto de ascensores" })))
      .toBe("instalados en LA CUBIERTA DEL CUARTO DE ASCENSORES");
    expect(lugarDe(construirTextoSistema({ ...base, lugar: "el tanque de agua" }))).toBe("instalados en EL TANQUE DE AGUA");
  });

  it("un nombre de obra sigue con «la obra»", () => {
    expect(lugarDe(construirTextoSistema({ ...base, lugar: "Mall Santana" }))).toBe("instalados en la obra MALL SANTANA");
  });

  it("arregla las certificaciones ya guardadas con «la obra LA …»", () => {
    const guardado = "CERTIFICA que los sistemas de protección contra caídas consistentes en: 5 puntos, instalados en la obra LA CUBIERTA DEL BLOQUE 2, a solicitud de X (NIT: 1), fueron inspeccionados";
    expect(lugarDe(sanitizarTextoSistema(guardado, "", ""))).toBe("instalados en LA CUBIERTA DEL BLOQUE 2");
    // Y no toca un nombre de obra.
    const normal = guardado.replace("LA CUBIERTA DEL BLOQUE 2", "MALL SANTANA");
    expect(lugarDe(sanitizarTextoSistema(normal, "", ""))).toBe("instalados en la obra MALL SANTANA");
  });
});

describe("recomendacionesDeConexion", () => {
  it("puntos de anclaje: una persona por punto, sin hablar de soportes", () => {
    const r = recomendacionesDeConexion({ tipoSistema: "Puntos de anclaje" });
    expect(r).toEqual(["Conectar una sola persona a la vez por cada punto de anclaje."]);
  });

  it("línea horizontal: la de siempre", () => {
    expect(recomendacionesDeConexion({ tipoSistema: "Líneas de vida horizontales" })[0]).toMatch(/dos personas/);
  });

  it("escalera o vertical: el máximo grabado en la placa", () => {
    expect(recomendacionesDeConexion({ tipo: "Certificación de Escaleras" })[0]).toMatch(/placa de identificación/);
  });

  it("varios sistemas: una frase por cada uno", () => {
    expect(recomendacionesDeConexion({ sistema: "4 puntos de anclaje y 30 m de línea de vida horizontal" })).toHaveLength(2);
  });

  it("sin pistas: la frase general", () => {
    expect(recomendacionesDeConexion({ sistema: "Mantenimiento general" })[0]).toMatch(/cada sistema/);
  });
});
