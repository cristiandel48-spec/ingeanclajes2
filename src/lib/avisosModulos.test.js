import { describe, it, expect } from "vitest";
import { CLAVE_AVISO_COMISIONES, CLAVE_AVISO_HORARIOS, olvidarAhoraNoComisiones } from "./avisosModulos";

// Un almacen como el del navegador, con lo justo para recorrerlo y borrar.
const almacen = (inicial = {}) => {
  const datos = new Map(Object.entries(inicial));
  return {
    get length() { return datos.size; },
    key: (i) => [...datos.keys()][i] ?? null,
    getItem: (k) => (datos.has(k) ? datos.get(k) : null),
    setItem: (k, v) => datos.set(k, String(v)),
    removeItem: (k) => datos.delete(k),
    claves: () => [...datos.keys()],
  };
};

describe("olvidarAhoraNoComisiones", () => {
  it("borra el «Ahora no» de Comisiones, el de siempre y el de cada día", () => {
    const sesion = almacen({
      [`${CLAVE_AVISO_COMISIONES}:camila@prueba.local`]: "1",
      [`${CLAVE_AVISO_COMISIONES}:camila@prueba.local@2026-12-01`]: "1",
      [`${CLAVE_AVISO_COMISIONES}:cristian@prueba.local@2026-12-02`]: "1",
    });
    olvidarAhoraNoComisiones(sesion);
    expect(sesion.claves()).toEqual([]);
  });

  it("no toca las marcas de otros avisos ni lo demás que haya en la sesión", () => {
    const sesion = almacen({
      [`${CLAVE_AVISO_HORARIOS}:camila@prueba.local`]: "1",
      [`${CLAVE_AVISO_COMISIONES}:camila@prueba.local`]: "1",
      ingeanclajes_recarga_por_version: "1",
    });
    olvidarAhoraNoComisiones(sesion);
    expect(sesion.claves()).toEqual([
      `${CLAVE_AVISO_HORARIOS}:camila@prueba.local`,
      "ingeanclajes_recarga_por_version",
    ]);
  });

  it("no falla si el navegador no deja usar el almacén", () => {
    const roto = { get length() { throw new Error("bloqueado"); } };
    expect(() => olvidarAhoraNoComisiones(roto)).not.toThrow();
    expect(() => olvidarAhoraNoComisiones(undefined)).not.toThrow();
  });
});
