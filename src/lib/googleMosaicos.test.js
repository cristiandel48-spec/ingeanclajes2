import { describe, it, expect } from "vitest";
import { sesionVigente, zoomMaximoEn } from "./googleMosaicos";

describe("sesionVigente", () => {
  const ahora = 1_800_000_000;
  it("sirve una sesión a la que le queda más de un día", () => {
    expect(sesionVigente({ session: "abc", expiry: ahora + 3 * 86400 }, ahora)).toBe(true);
  });
  it("se renueva si vence en menos de un día o ya venció", () => {
    expect(sesionVigente({ session: "abc", expiry: ahora + 3600 }, ahora)).toBe(false);
    expect(sesionVigente({ session: "abc", expiry: ahora - 10 }, ahora)).toBe(false);
  });
  it("no sirve si no hay sesión guardada", () => {
    expect(sesionVigente(null, ahora)).toBe(false);
    expect(sesionVigente({ expiry: ahora + 9e6 }, ahora)).toBe(false);
  });
});

describe("zoomMaximoEn", () => {
  const medellin = { lat: 6.2098, lng: -75.5684 };
  it("toma el mayor nivel de los rectángulos que contienen el punto", () => {
    const rects = [
      { maxZoom: 18, north: 90, south: -90, east: 180, west: -180 },
      { maxZoom: 21, north: 6.3, south: 6.1, east: -75.5, west: -75.7 },
      { maxZoom: 22, north: 4.8, south: 4.5, east: -74.0, west: -74.2 },
    ];
    expect(zoomMaximoEn(rects, medellin)).toBe(21);
  });
  it("usa el valor por defecto si ningún rectángulo lo contiene", () => {
    expect(zoomMaximoEn([], medellin)).toBe(20);
    expect(zoomMaximoEn(undefined, medellin, 19)).toBe(19);
  });
});
