import { describe, expect, it } from "vitest";
import { balanceDelAno, obraEnCurso } from "./balanceAnual";

const OBRAS = [
  { id: "1", estado: "Finalizado", fechaFin: "2026-03-10", fechaInicio: "2025-12-01" },
  { id: "2", estado: "Terminada", fechaInicio: "2026-05-02" },
  { id: "3", estado: "Finalizado", fechaFin: "2025-11-30" },
  { id: "4", estado: "En Obra", fechaInicio: "2025-10-01" },
  { id: "5", estado: "Cancelada", fechaInicio: "2026-01-15" },
  { id: "6", estado: "Programada", fechaInicio: "2026-12-01" },
];

describe("balance del año", () => {
  it("cuenta las obras entregadas por su fecha de fin y, si falta, la de inicio", () => {
    expect(balanceDelAno({ obras: OBRAS }, 2026).obrasEntregadas).toBe(2);
    expect(balanceDelAno({ obras: OBRAS }, "2025").obrasEntregadas).toBe(1);
  });

  it("en curso son las abiertas hoy: ni entregadas ni canceladas", () => {
    expect(balanceDelAno({ obras: OBRAS }, 2026).obrasEnCurso).toBe(2);
    expect(obraEnCurso({ estado: "En Obra" })).toBe(true);
    expect(obraEnCurso({ estado: "Cancelada" })).toBe(false);
    expect(obraEnCurso({ estado: "Terminada" })).toBe(false);
    expect(obraEnCurso(null)).toBe(false);
  });

  it("cuenta certificaciones e informes fechados ese año", () => {
    const balance = balanceDelAno({
      certs: [{ fecha: "2026-02-01" }, { fecha: "2025-12-31" }, null, {}],
      informes: [{ fechaInforme: "2026-06-01" }, { fecha: "2026-07-01" }, { fechaInforme: "2025-01-01", fecha: "2026-01-01" }],
    }, 2026);
    expect(balance.certificaciones).toBe(1);
    expect(balance.informes).toBe(2);
  });

  it("sin datos devuelve ceros en vez de fallar", () => {
    expect(balanceDelAno(undefined, 2026)).toEqual({
      obrasEntregadas: 0, obrasEnCurso: 0, certificaciones: 0, informes: 0,
    });
    expect(balanceDelAno({ obras: null, certs: "x", informes: undefined }, 2026).obrasEnCurso).toBe(0);
  });
});
