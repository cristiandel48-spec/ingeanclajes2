import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  FICHAS_TECNICAS, SISTEMA_ESCALERA, SISTEMA_LVH, SISTEMA_LVV, SISTEMA_PA,
  fichaVencida, fichasParaCertificacion, sistemasDeCertificacion,
} from "./fichasTecnicas";

const marcadas = (cert, hoy = "2026-11-30") =>
  fichasParaCertificacion(cert, hoy).filter((f) => f.marcada).map((f) => f.id);

describe("sistemasDeCertificacion", () => {
  it("toma el tipo de sistema del formulario cuando llega", () => {
    expect(sistemasDeCertificacion({ tipoSistema: SISTEMA_PA })).toEqual([SISTEMA_PA]);
  });

  it("lo deduce del texto y los elementos cuando la certificación viene de la base", () => {
    expect(sistemasDeCertificacion({
      sistema: "CERTIFICA que los sistemas de protección contra caídas consistentes en: 5 PUNTOS DE ANCLAJE ARTICO…",
    })).toEqual([SISTEMA_PA]);
    expect(sistemasDeCertificacion({ elementos: ["Cable diámetro 5/16\"", "Soportes laterales e intermedios"] })).toEqual([SISTEMA_LVH]);
    expect(sistemasDeCertificacion({ sistema: "1 LÍNEA DE VIDA VERTICAL DE 12 M", elementos: ["Dispositivo deslizante"] })).toEqual([SISTEMA_LVV]);
  });

  it("una escalera no suma además la vertical: su ficha ya la incluye", () => {
    expect(sistemasDeCertificacion({ tipo: "Certificación de Escaleras", elementos: ["Línea de vida vertical cable de acero Ø 8mm"] }))
      .toEqual([SISTEMA_ESCALERA]);
  });

  it("junta varios sistemas en una misma certificación", () => {
    const s = sistemasDeCertificacion({ sistema: "4 puntos de anclaje y 30 m de línea de vida horizontal" });
    expect(s).toContain(SISTEMA_PA);
    expect(s).toContain(SISTEMA_LVH);
  });

  it("sin pistas no se inventa ningún sistema", () => {
    expect(sistemasDeCertificacion({ sistema: "Limpieza general" })).toEqual([]);
  });
});

describe("fichasParaCertificacion", () => {
  // La tornilleria (arandela, tuerca, varilla) son hojas de un proveedor con
  // frases de tienda: no se marcan solas, se agregan a mano si las piden.
  it("puntos de anclaje: ficha y ENERPAC, sin la tornillería", () => {
    expect(marcadas({ tipoSistema: SISTEMA_PA })).toEqual(["punto-de-anclaje", "equipo-enerpac"]);
  });

  it("línea horizontal: soportes (los dos intermedios), tensor y carro, sin la tornillería", () => {
    expect(marcadas({ tipoSistema: SISTEMA_LVH })).toEqual([
      "soporte-lateral", "soporte-intermedio", "soporte-intermedio-pitillo", "tensor", "carro-deslizador",
    ]);
  });

  it("la tornillería sigue en la lista para agregarla a mano", () => {
    const todas = fichasParaCertificacion({ tipoSistema: SISTEMA_LVH }, "2026-12-01").map((f) => f.id);
    expect(todas).toEqual(expect.arrayContaining(["arandela-plana", "tuerca-hexagonal", "varilla-roscada"]));
  });

  it("vertical y escalera", () => {
    expect(marcadas({ tipoSistema: SISTEMA_LVV })).toEqual(["linea-de-vida-vertical"]);
    expect(marcadas({ tipoSistema: SISTEMA_ESCALERA })).toEqual(["escalera-con-lvv"]);
  });

  it("las calibraciones vencidas no se marcan solas, pero siguen en la lista", () => {
    const lista = fichasParaCertificacion({ tipoSistema: SISTEMA_PA }, "2026-11-30");
    const klug = lista.find((f) => f.id === "calibracion-klug");
    expect(klug).toMatchObject({ aplica: true, vencida: true, marcada: false });
    // Vigente, sí sale marcada.
    expect(fichasParaCertificacion({ tipoSistema: SISTEMA_PA }, "2026-10-01").find((f) => f.id === "calibracion-klug").marcada).toBe(true);
  });

  it("las opcionales nunca salen marcadas solas", () => {
    const lista = fichasParaCertificacion({ tipoSistema: SISTEMA_LVH }, "2026-11-30");
    expect(lista.find((f) => f.id === "absorbedor-reporte-1").marcada).toBe(false);
  });

  it("fichaVencida compara por día", () => {
    expect(fichaVencida({ vence: "2026-10-22" }, "2026-10-22")).toBe(false);
    expect(fichaVencida({ vence: "2026-10-22" }, "2026-10-23")).toBe(true);
    expect(fichaVencida({}, "2030-01-01")).toBe(false);
  });
});

describe("archivos", () => {
  it("cada ficha del catálogo tiene su PDF en public/fichas-tecnicas", () => {
    for (const ficha of FICHAS_TECNICAS) {
      const ruta = fileURLToPath(new URL(`../../public/fichas-tecnicas/${ficha.archivo}`, import.meta.url));
      expect(existsSync(ruta), ficha.archivo).toBe(true);
    }
  });
});
