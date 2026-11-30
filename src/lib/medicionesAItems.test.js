import { describe, it, expect } from "vitest";
import { descripcionDelTramo, fusionarMediciones, servicioDelTramo } from "./medicionesAItems";

const CATALOGO = [
  {
    categoria: "Líneas de vida",
    items: [
      { id: "c1", desc: "LINEA DE VIDA HORIZONTAL", unit: "ML", vu: 310000 },
      { id: "c2", desc: "LÍNEA DE VIDA  VERTICAL", unit: "ML", vu: 350000 },
    ],
  },
];

const tramo = (id, tipo, ml, label) => ({ id, tipo, ml, label, start: { lat: 0, lng: 0 }, end: { lat: 0, lng: 0 } });

describe("servicioDelTramo", () => {
  it("toma nombre y precio del catálogo, sin importar tildes ni espacios", () => {
    expect(servicioDelTramo("LVH", CATALOGO)).toMatchObject({ desc: "LINEA DE VIDA HORIZONTAL", vu: 310000, deCatalogo: true });
    expect(servicioDelTramo("LVV", CATALOGO)).toMatchObject({ vu: 350000, deCatalogo: true });
  });
  it("si el catálogo no lo tiene, usa el precio de referencia y lo dice", () => {
    expect(servicioDelTramo("ESC", CATALOGO)).toMatchObject({ desc: "ESCALERA FIJA CON LINEA DE VIDA VERTICAL", vu: 1200000, deCatalogo: false });
  });
});

describe("descripcionDelTramo", () => {
  const servicio = { desc: "LINEA DE VIDA HORIZONTAL" };
  it("con el nombre automático usa el número de tramo", () => {
    expect(descripcionDelTramo(servicio, { label: "LÍNEA 2" }, 2)).toBe("LINEA DE VIDA HORIZONTAL - TRAMO 2");
  });
  it("con un nombre puesto a mano, usa ese nombre", () => {
    expect(descripcionDelTramo(servicio, { label: "Cubierta norte" }, 1)).toBe("LINEA DE VIDA HORIZONTAL - CUBIERTA NORTE");
  });
});

describe("fusionarMediciones", () => {
  const existentes = [
    { id: 1, desc: "ANCLAJE CERTIFICADO", cant: 4, unit: "UND", vu: 150000 },
    { id: 7, desc: "DISEÑO Y MEMORIA", cant: 1, unit: "GLOBAL", vu: 900000 },
  ];

  it("agrega las líneas sin borrar lo que ya había", () => {
    const r = fusionarMediciones(existentes, [tramo("a", "LVH", 45.234, "LÍNEA 1"), tramo("b", "LVV", 12, "Escalera torre")], CATALOGO);
    expect(r.agregadas).toBe(2);
    expect(r.items).toHaveLength(4);
    expect(r.items.slice(0, 2)).toEqual(existentes);
    expect(r.items[2]).toEqual({ id: 8, desc: "LINEA DE VIDA HORIZONTAL - TRAMO 1", cant: 45.23, unit: "ML", vu: 310000, tramoId: "a" });
    // El nombre sale del catálogo tal cual (con su tilde), sin espacios dobles.
    expect(r.items[3]).toMatchObject({ id: 9, desc: "LÍNEA DE VIDA VERTICAL - ESCALERA TORRE", vu: 350000, tramoId: "b" });
    // No toca la lista original.
    expect(existentes).toHaveLength(2);
  });

  it("al volver a jalar no duplica: solo actualiza los metros que cambiaron", () => {
    const primera = fusionarMediciones(existentes, [tramo("a", "LVH", 45, "LÍNEA 1")], CATALOGO).items;
    // La persona corrigió el precio y la descripción de la línea.
    primera[2] = { ...primera[2], vu: 295000, desc: "LINEA DE VIDA HORIZONTAL CUBIERTA" };
    const r = fusionarMediciones(primera, [tramo("a", "LVH", 50, "LÍNEA 1"), tramo("b", "CON", 8, "LÍNEA 2")], CATALOGO);
    expect(r.agregadas).toBe(1);
    expect(r.actualizadas).toBe(1);
    expect(r.items).toHaveLength(4);
    expect(r.items[2]).toMatchObject({ cant: 50, vu: 295000, desc: "LINEA DE VIDA HORIZONTAL CUBIERTA" });
  });

  it("si nada cambió no hay nada que hacer", () => {
    const una = fusionarMediciones([], [tramo("a", "LVH", 10)], CATALOGO).items;
    const r = fusionarMediciones(una, [tramo("a", "LVH", 10)], CATALOGO);
    expect(r).toMatchObject({ agregadas: 0, actualizadas: 0 });
  });

  it("cuenta las líneas que usan precio de referencia", () => {
    const r = fusionarMediciones([], [tramo("a", "ESC", 6), tramo("b", "LVH", 6)], CATALOGO);
    expect(r.sinCatalogo).toBe(1);
  });
});
