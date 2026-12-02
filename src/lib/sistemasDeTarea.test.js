import { describe, expect, it } from "vitest";
import { sistemasDeTarea } from "./sistemasDeTarea";

// Catalogo vacio: se usa la semilla (src/data/seed.js).
const CAT = [];
const descs = (r) => r.items.map((i) => i.desc);

describe("sistemasDeTarea con tus tareas", () => {
  it("Ecoflora: caminaderos, pasamanos, anclajes y lineas de vida", () => {
    const r = sistemasDeTarea("enviar cotizacion ecoflora para unos caminaderos pasamanos y puntos de anclajes y lineas de vida", CAT);
    expect(r.tipoCotizacion).toBe("linea_vida");
    expect(descs(r)).toEqual([
      "PASARELA DE SEGURIDAD EN CUBIERTA",
      "BARANDILLA DE PROTECCION EN CABLE",
      "PUNTO DE ANCLAJE EPOXICO",
      "LINEA DE VIDA HORIZONTAL",
    ]);
    expect(r.items.every((i) => i.cant === 0 && i.vu > 0)).toBe(true);
  });

  it("Dunking: la escalera es una modificacion y la linea de vida es vertical", () => {
    const r = sistemasDeTarea("hacer cotizacion de dunking modificacion de escalera y agregarle una linea de vida", CAT);
    expect(r.tipoCotizacion).toBe("linea_vida");
    expect(descs(r)).toEqual(["LINEA DE VIDA VERTICAL"]);
  });

  it("AKT: puntos nuevos y recertificar una canastilla", () => {
    const r = sistemasDeTarea("COTIZACION AKT ENSAMBLADORA PUNTOS PARA UN POSO Y RECERTIFICAR UNA CANASTILLA", CAT);
    expect(r.tipoCotizacion).toBe("servicios");
    expect(descs(r)).toEqual(["PUNTO DE ANCLAJE EPOXICO", "RECERTIFICACION ANUAL"]);
    expect(r.items[1]).toMatchObject({ cant: 1, unit: "Global" });
  });

  it("AkzoNobel: recertificacion de puntos de anclaje", () => {
    const r = sistemasDeTarea("cotizar recertificacion de aksonobel puntos de anclajes", CAT);
    expect(r.tipoCotizacion).toBe("servicios");
    expect(descs(r)).toEqual(["RECERTIFICACION ANUAL"]);
  });

  it("Funat: mantenimiento de lineas de vida, aunque este mal escrito", () => {
    const r = sistemasDeTarea("hacer cotizacion de funat mantenimiento de cubierta 1 y mantenimineto de lineas de vuida otra", CAT);
    expect(r.tipoCotizacion).toBe("servicios");
    expect(descs(r)).toEqual(["RECERTIFICACION ANUAL", "RECERTIFICACION LINEA DE VIDA"]);
  });

  it("sin sistemas no agrega nada ni cambia el tipo", () => {
    expect(sistemasDeTarea("cotizacioin quimtia en el correo glendis", CAT)).toEqual({ tipoCotizacion: "", items: [] });
  });
});

describe("sistemasDeTarea con el catalogo de la base", () => {
  it("usa el nombre y el precio del catalogo cuando existe", () => {
    const cat = [
      { descripcion: "CAMINADERO EN REJILLA", categoria: "caminaderos", unidad: "ML", precioBase: 410000 },
      { descripcion: "PUNTO DE ANCLAJE SOLDADO", categoria: "Anclajes", unidad: "Und", precioBase: 300000 },
    ];
    const r = sistemasDeTarea("cotizar caminaderos y puntos de anclaje", cat);
    expect(r.items).toEqual([
      { desc: "CAMINADERO EN REJILLA", cant: 0, unit: "ML", vu: 410000 },
      { desc: "PUNTO DE ANCLAJE SOLDADO", cant: 0, unit: "Und", vu: 300000 },
    ]);
  });
});
