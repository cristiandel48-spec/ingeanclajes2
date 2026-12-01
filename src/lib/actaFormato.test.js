import { describe, it, expect } from "vitest";
import { buildActaPrintHtml, cantidadColombiana } from "./actaEntregaPrint";

describe("cantidades del acta", () => {
  it("van con coma decimal, como se escriben en Colombia", () => {
    expect(cantidadColombiana(24.5)).toBe("24,5");
    expect(cantidadColombiana("24.5")).toBe("24,5");
    expect(cantidadColombiana(6)).toBe("6");
    expect(cantidadColombiana(1234.5)).toBe("1.234,5");
  });

  it("lo que no es un número queda como se escribió", () => {
    expect(cantidadColombiana("1 global")).toBe("1 global");
    expect(cantidadColombiana("")).toBe("");
  });
});

describe("hoja del acta", () => {
  const html = buildActaPrintHtml({
    id: "ACT-1",
    contratante: "CLIENTE",
    sistemas: [{ cantidad: 24.5, unidad: "ml", descripcion: "Línea de vida" }],
  });

  it("muestra la cantidad con coma", () => {
    expect(html).toContain(">24,5</td>");
  });

  it("el pie dice la versión como el encabezado", () => {
    expect(html).toMatch(/FORM-SST-89 · Versión 02/);
    expect(html).not.toContain("(V-");
  });
});
