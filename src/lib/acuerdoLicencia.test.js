import { describe, expect, it } from "vitest";
import { armarAcuerdo, faltantesDe, textoPlano, FALTA } from "../../supabase/functions/firma-acuerdo/acuerdo.ts";

const COMPLETOS = {
  titularNombre: "A", titularCedula: "1", titularDomicilio: "M", titularCorreo: "a@b.co",
  empresaRazonSocial: "E", empresaNit: "9", empresaDomicilio: "D",
  representanteNombre: "R", representanteCedula: "2", fechaInicioUso: "enero",
};

describe("acuerdo de licencia", () => {
  it("sin datos no se puede firmar", () => {
    const acuerdo = armarAcuerdo({});
    expect(faltantesDe(acuerdo)).toBe(true);
    expect(textoPlano(acuerdo)).toContain(FALTA);
  });

  it("con un solo dato faltante sigue sin poderse firmar", () => {
    expect(faltantesDe(armarAcuerdo({ ...COMPLETOS, titularCedula: " " }))).toBe(true);
  });

  it("con todos los datos queda completo", () => {
    expect(faltantesDe(armarAcuerdo(COMPLETOS))).toBe(false);
  });

  it("nunca deja a la empresa sin sus datos ni ata el cierre a lo personal", () => {
    const texto = textoPlano(armarAcuerdo(COMPLETOS));
    expect(texto).toContain("En ningún caso la suspensión o la terminación implicarán la pérdida");
    expect(texto).toContain("no constituyen causal de suspensión ni de terminación");
  });
});
