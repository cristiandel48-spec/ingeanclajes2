import { describe, it, expect } from "vitest";
import { ajustarAngulo, limitesDeTramos, metrosPorTipo, moverVertice, nuevoIdTramo, tramoEntre, tramoQueLlegaA, verticesDeTramos } from "./tramosMapa";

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

// Punto a tantos metros al este (x) y al norte (y) de A, en el plano local.
const desplazar = (p, x, y) => ({
  lat: p.lat + y / 110540,
  lng: p.lng + x / (111320 * Math.cos((p.lat * Math.PI) / 180)),
});
const plano = (p, q) => ({
  x: (q.lng - p.lng) * 111320 * Math.cos((p.lat * Math.PI) / 180),
  y: (q.lat - p.lat) * 110540,
});

describe("ajustarAngulo (lineas rectas con Shift)", () => {
  it("sin tramo anterior endereza a horizontal o vertical de la pantalla", () => {
    const { punto, angulo } = ajustarAngulo(A, desplazar(A, 10, 0.8));
    const v = plano(A, punto);
    expect(v.y).toBeCloseTo(0, 6);
    expect(v.x).toBeCloseTo(10, 1);
    expect(angulo).toBeNull();
  });

  it("con tramo anterior deja la esquina a 90° aunque la cubierta este girada", () => {
    // Tramo anterior girado 30°, de A hacia el noreste.
    const fin = desplazar(A, 20 * Math.cos(Math.PI / 6), 20 * Math.sin(Math.PI / 6));
    const anterior = { start: A, end: fin };
    // El cursor queda casi perpendicular, un poco torcido.
    const cursor = desplazar(fin, -5.6, 9);
    const { punto, angulo } = ajustarAngulo(fin, cursor, anterior);
    const u = plano(A, fin);
    const v = plano(fin, punto);
    const coseno = (u.x * v.x + u.y * v.y) / (Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y));
    expect(coseno).toBeCloseTo(0, 6);
    expect(angulo).toBe(90);
  });

  it("toma tambien los 45° y la linea que sigue derecho", () => {
    const anterior = { start: desplazar(A, -10, 0), end: A };
    expect(ajustarAngulo(A, desplazar(A, 8, 7), anterior).angulo).toBe(135);
    expect(ajustarAngulo(A, desplazar(A, 8, 0.5), anterior).angulo).toBe(180);
  });
});

describe("tramoQueLlegaA", () => {
  it("encuentra el tramo que termina en el punto, o el que empieza ahi al reves", () => {
    const t1 = tramoEntre(A, B, 1);
    const t2 = tramoEntre(B, C, 2);
    expect(tramoQueLlegaA([t1, t2], C)).toBe(t2);
    expect(tramoQueLlegaA([t1], A)).toEqual({ start: t1.end, end: t1.start });
    expect(tramoQueLlegaA([t1], C)).toBeNull();
  });
});

describe("metrosPorTipo y limitesDeTramos", () => {
  it("suma los metros por tipo de linea", () => {
    const tramos = [
      { tipo: "LVH", ml: 24.8 }, { tipo: "LVH", ml: "11.2" }, { tipo: "LVV", ml: 6 }, { tipo: "ESC", ml: "" },
    ];
    expect(metrosPorTipo(tramos)).toEqual({ LVH: 36, LVV: 6, CON: 0, ESC: 0 });
  });

  it("encierra solo los tramos con puntos", () => {
    expect(limitesDeTramos([{ ml: 5 }])).toBeNull();
    expect(limitesDeTramos([tramoEntre(A, B, 1), { ml: 3 }])).toEqual({
      sur: A.lat, norte: B.lat, oeste: A.lng, este: B.lng,
    });
  });
});
