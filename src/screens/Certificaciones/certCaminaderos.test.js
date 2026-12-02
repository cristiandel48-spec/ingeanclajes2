import { describe, expect, it } from "vitest";
import {
  TIPO_CERT_CAMINADEROS, SISTEMA_CAMINADERO, buildCertForm, construirTextoSistema, descripcionCaminadero,
  esCertificacionCaminadero, esCertificacionEscalera, getCertDefaultElements, recomendacionesDeConexion,
} from "./certConfig";
import { redactarSistemasDesdeCotizacion } from "../../lib/certificacionTexto";

describe("certificacion de caminaderos", () => {
  it("describe el caminadero con material, metros y baranda", () => {
    expect(descripcionCaminadero({ material: "REJILLA GALVANIZADA", longitud: "30", baranda: true }))
      .toBe("30 m de caminadero en rejilla galvanizada con baranda lateral");
    expect(descripcionCaminadero({ material: "LÁMINA ALFAJOR ANTIDESLIZANTE", longitud: "12,5 metros", baranda: false }))
      .toBe("12,5 metros de caminadero en lámina alfajor antideslizante");
    expect(descripcionCaminadero({})).toBe("el caminadero con baranda lateral");
  });

  it("el parrafo usa los datos del caminadero cuando no hay cotizacion", () => {
    const t = construirTextoSistema({
      tipo: TIPO_CERT_CAMINADEROS, tipoSistema: SISTEMA_CAMINADERO,
      cliente: "ECOFLORA S.A.S.", nit: "900.111.222-3", lugar: "la cubierta de la planta",
      caminadero: { material: "REJILLA GALVANIZADA", longitud: "30", baranda: true },
    });
    expect(t).toMatch(/^CERTIFICA que los sistemas de protección contra caídas consistentes en: 30 m de caminadero en rejilla galvanizada con baranda lateral, instalados en LA CUBIERTA DE LA PLANTA, a solicitud de ECOFLORA S\.A\.S\. \(NIT: 900\.111\.222-3\)/);
  });

  it("si la obra trae cotizacion, manda lo cotizado", () => {
    const t = construirTextoSistema({
      tipo: TIPO_CERT_CAMINADEROS, tipoSistema: SISTEMA_CAMINADERO, cliente: "X",
      detalle: "treinta (30) metros de caminadero en rejilla",
      caminadero: { material: "OTRO", longitud: "1", baranda: false },
    });
    expect(t).toContain("treinta (30) metros de caminadero en rejilla");
    expect(t).not.toContain("1 m de caminadero");
  });

  it("es su propio tipo: no es de escaleras y trae sus elementos", () => {
    const f = buildCertForm({ tipo: TIPO_CERT_CAMINADEROS });
    expect(f.tipoSistema).toBe(SISTEMA_CAMINADERO);
    expect(f.formatoEscalera).toBe(false);
    expect(f.normativa).toBe("Resolución 4272 de 2021");
    expect(esCertificacionCaminadero(f)).toBe(true);
    expect(esCertificacionEscalera(f)).toBe(false);
    expect(getCertDefaultElements(TIPO_CERT_CAMINADEROS)).toContain("Rejilla o lámina antideslizante del caminadero");
  });

  it("una recertificacion de caminadero sigue siendo de caminadero", () => {
    expect(esCertificacionCaminadero({ tipo: "Recertificación", tipoSistema: SISTEMA_CAMINADERO })).toBe(true);
    expect(esCertificacionCaminadero({ tipo: "Certificación", tipoSistema: "Puntos de anclaje" })).toBe(false);
  });

  it("lo cotizado por metro se certifica en metros, no en piezas", () => {
    const r = redactarSistemasDesdeCotizacion({ items: [
      { desc: "CAMINADERO EN REJILLA GALVANIZADA", cant: 30, unit: "ML" },
      { desc: "LINEA DE VIDA HORIZONTAL - TRAMO 1", cant: 22.36, unit: "ML" },
      { desc: "PUNTO DE ANCLAJE CERTIFICADO", cant: 4, unit: "UND" },
    ] });
    expect(r.itemsRedactados).toEqual([
      "treinta (30) metros de caminadero en rejilla galvanizada",
      "22,36 metros de línea de vida horizontal - tramo 1",
      "cuatro (4) puntos de anclaje certificado",
    ]);
  });

  it("las recomendaciones hablan del caminadero, no de conectarse", () => {
    const r = recomendacionesDeConexion({ tipo: TIPO_CERT_CAMINADEROS, tipoSistema: SISTEMA_CAMINADERO, elementos: getCertDefaultElements(TIPO_CERT_CAMINADEROS) });
    expect(r[0]).toMatch(/^Transitar únicamente sobre el caminadero/);
    expect(r.join(" ")).not.toMatch(/número máximo de usuarios/);
  });
});
