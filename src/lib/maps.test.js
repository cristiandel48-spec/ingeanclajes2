import { describe, it, expect } from "vitest";
import { buildMeasurementNarrative, encuadrarTramos, latLngToImagePixel, nombreDelTramo } from "./maps";

describe("nombreDelTramo", () => {
  it("con el nombre automático dice «Tramo n»; con uno puesto a mano, ese", () => {
    expect(nombreDelTramo({ label: "LÍNEA 3" }, 2)).toBe("Tramo 3");
    expect(nombreDelTramo({ label: "" }, 0)).toBe("Tramo 1");
    expect(nombreDelTramo({ label: "Cubierta norte" }, 4)).toBe("Cubierta norte");
  });
  it("el texto de la propuesta usa los mismos nombres", () => {
    expect(buildMeasurementNarrative([{ label: "LÍNEA 1", ml: 12.5, tipo: "LVH" }, { label: "Escalera", ml: 6, tipo: "ESC" }]))
      .toBe("Tramo 1 de 12.50 ML, Escalera de 6.00 ML");
  });
});

const tramo = (a, b) => ({ start: { lat: a[0], lng: a[1] }, end: { lat: b[0], lng: b[1] } });

describe("encuadrarTramos", () => {
  it("sin tramos no hay encuadre", () => {
    expect(encuadrarTramos([])).toBe(null);
    expect(encuadrarTramos(null)).toBe(null);
    expect(encuadrarTramos([{ start: null, end: null }])).toBe(null);
  });

  it("un tramo corto se acerca hasta el nivel 20: la terraza llena el recuadro", () => {
    const v = encuadrarTramos([tramo([6.20980, -75.56840], [6.20985, -75.56830])]);
    expect(v.zoom).toBe(20);
    expect(v.width).toBe(640);
    expect(v.height).toBe(260);
  });

  it("todos los puntos caen dentro de la imagen, con margen", () => {
    const tramos = [
      tramo([6.2093, -75.5697], [6.2101, -75.5683]),
      tramo([6.2101, -75.5683], [6.2094, -75.5680]),
      tramo([6.2120, -75.5710], [6.2085, -75.5660]),
    ];
    const v = encuadrarTramos(tramos);
    expect(v.zoom).toBeLessThan(18);
    for (const t of tramos) {
      for (const p of [t.start, t.end]) {
        const px = latLngToImagePixel(p.lat, p.lng, v.center, v.zoom, v.width, v.height);
        expect(px.x).toBeGreaterThanOrEqual(44 - 1);
        expect(px.x).toBeLessThanOrEqual(640 - 44 + 1);
        expect(px.y).toBeGreaterThanOrEqual(44 - 1);
        expect(px.y).toBeLessThanOrEqual(260 - 44 + 1);
      }
    }
  });

  it("una terraza de unos 20 m queda en el nivel 20 y ocupa buena parte del recuadro", () => {
    // Medidas parecidas a las de una cotizacion real: tres tramos de 12 a 23 m.
    const tramos = [
      tramo([6.21012, -75.57040], [6.21012, -75.57019]),
      tramo([6.21012, -75.57019], [6.20994, -75.57008]),
    ];
    const v = encuadrarTramos(tramos);
    expect(v.zoom).toBe(20);
    const xs = tramos.flatMap((t) => [t.start, t.end]).map((p) => latLngToImagePixel(p.lat, p.lng, v.center, v.zoom, v.width, v.height).x);
    // Antes, en el nivel 18, el dibujo ocupaba unos 40 px de los 640.
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(150);
  });

  it("usa el nivel más cercano posible: uno más ya no cabría", () => {
    const tramos = [tramo([6.2093, -75.5697], [6.2101, -75.5683])];
    const v = encuadrarTramos(tramos);
    const masCerca = encuadrarTramos(tramos, { zoomMaximo: v.zoom + 1 });
    // Con un nivel mas de techo devuelve el mismo: el siguiente no cabe.
    expect(masCerca.zoom).toBe(v.zoom);
  });
});
