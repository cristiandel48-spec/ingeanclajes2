import { describe, it, expect } from "vitest";
import { moverVertice, nuevoIdTramo, tramoEntre, verticesDeTramos } from "./tramosMapa";

const A = { lat: 6.2093, lng: -75.5697 };
const B = { lat: 6.2101, lng: -75.5683 };
const C = { lat: 6.2094, lng: -75.5680 };

describe("verticesDeTramos", () => {
  it("una línea continua comparte la esquina del medio", () => {
    const tramos = [tramoEntre(A, B, 1), tramoEntre(B, C, 2)];
    const v = verticesDeTramos(tramos);
    expect(v).toHaveLength(3);
    const medio = v.find((x) => x.lat === B.lat && x.lng === B.lng);
    expect(medio.usos).toEqual([{ i: 0, extremo: "end" }, { i: 1, extremo: "start" }]);
  });

  it("los tramos escritos a mano no tienen esquinas", () => {
    expect(verticesDeTramos([{ id: "x", tipo: "LVV", ml: 12 }])).toEqual([]);
  });
});

describe("moverVertice", () => {
  it("mueve la esquina en los dos tramos que la usan y vuelve a medirlos", () => {
    const tramos = [tramoEntre(A, B, 1), tramoEntre(B, C, 2), { id: "manual", tipo: "LVV", ml: 9 }];
    const medio = verticesDeTramos(tramos).find((x) => x.lat === B.lat);
    const nuevo = { lat: 6.2100, lng: -75.5690 };
    const r = moverVertice(tramos, medio, nuevo);
    expect(r[0].end).toEqual(nuevo);
    expect(r[1].start).toEqual(nuevo);
    expect(r[0].start).toEqual(A);
    expect(r[0].ml).not.toBe(tramos[0].ml);
    expect(r[1].ml).not.toBe(tramos[1].ml);
    // Lo que no usa la esquina queda igual, incluso el mismo objeto.
    expect(r[2]).toBe(tramos[2]);
  });

  it("manda la medida nueva aunque los metros se hubieran corregido a mano", () => {
    const t = { ...tramoEntre(A, B, 1), ml: 500 };
    const inicio = verticesDeTramos([t]).find((x) => x.lat === A.lat);
    const r = moverVertice([t], inicio, A);
    expect(r[0].ml).toBe(tramoEntre(A, B, 1).ml);
  });
});

describe("tramoEntre y nuevoIdTramo", () => {
  it("mide el tramo y lo nombra con su número", () => {
    const t = tramoEntre(A, B, 3);
    expect(t.label).toBe("LÍNEA 3");
    expect(t.tipo).toBe("LVH");
    expect(t.ml).toBeGreaterThan(170);
    expect(t.ml).toBeLessThan(190);
  });

  it("no repite identificadores aunque se pidan seguidos", () => {
    const ids = new Set(Array.from({ length: 50 }, () => nuevoIdTramo()));
    expect(ids.size).toBe(50);
  });
});
