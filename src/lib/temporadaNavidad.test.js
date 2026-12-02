import { describe, expect, it } from "vitest";
import { diasParaNavidad, enTemporadaNavidad, esAnoNuevo, lineaDeTemporada, saludoDeTemporada } from "./temporadaNavidad";

const dia = (s) => { const [a, m, d] = s.split("-").map(Number); return new Date(a, m - 1, d, 10); };

describe("temporada de Navidad", () => {
  it("va del 1 de diciembre al 6 de enero", () => {
    expect(enTemporadaNavidad(dia("2026-11-30"))).toBe(false);
    expect(enTemporadaNavidad(dia("2026-12-01"))).toBe(true);
    expect(enTemporadaNavidad(dia("2027-01-06"))).toBe(true);
    expect(enTemporadaNavidad(dia("2027-01-07"))).toBe(false);
  });

  it("cuenta los dias hasta el 25", () => {
    expect(diasParaNavidad(dia("2026-12-02"))).toBe(23);
    expect(diasParaNavidad(dia("2026-12-25"))).toBe(0);
    expect(diasParaNavidad(dia("2027-01-02"))).toBeNull();
  });

  it("el saludo cambia a año nuevo el 31", () => {
    expect(saludoDeTemporada("Cristian", dia("2026-12-02"))).toBe("¡Feliz Navidad, Cristian!");
    expect(saludoDeTemporada("Cristian", dia("2026-12-31"))).toBe("¡Feliz Año Nuevo, Cristian!");
    expect(esAnoNuevo(dia("2027-01-03"))).toBe(true);
    expect(saludoDeTemporada("Cristian", dia("2027-02-01"))).toBeNull();
  });

  it("la linea de debajo dice cuanto falta o el dia que es", () => {
    expect(lineaDeTemporada(dia("2026-12-02"))).toBe("Faltan 23 días para Navidad.");
    expect(lineaDeTemporada(dia("2026-12-24"))).toBe("Hoy es Nochebuena.");
    expect(lineaDeTemporada(dia("2026-12-25"))).toBe("Hoy es Navidad.");
    expect(lineaDeTemporada(dia("2026-12-28"))).toBe("Que cierres el año con todo en orden.");
  });
});
