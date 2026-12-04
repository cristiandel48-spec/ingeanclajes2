import { describe, expect, it } from "vitest";
import contenido from "./guiaContenido.html?raw";
import { NAV_BY_ID } from "../../config/navigation";

const valores = (atributo) => [...contenido.matchAll(new RegExp(`${atributo}="([^"]+)"`, "g"))].map((m) => m[1]);

describe("contenido de la guia del programa", () => {
  it("los botones «Abrir …» llevan a modulos que existen en el menu", () => {
    const destinos = valores("data-ir");
    expect(destinos.length).toBeGreaterThan(0);
    destinos.forEach((id) => expect(NAV_BY_ID[id], `modulo ${id}`).toBeTruthy());
  });

  it("los botones «Ver cómo» apuntan a secciones que estan en la guia", () => {
    const secciones = new Set(valores("<section id"));
    const anclas = valores("data-ancla");
    expect(anclas.length).toBeGreaterThan(0);
    anclas.forEach((id) => expect(secciones.has(id), `seccion ${id}`).toBe(true));
  });

  it("no trae nada que ejecute codigo ni restos de la version impresa", () => {
    expect(contenido).not.toMatch(/<script|javascript:|\son\w+=/i);
    expect(contenido).not.toMatch(/LOGO_SRC|Página \d|class="pie"/);
    // El nombre lo pone el programa: no va el de una persona fija.
    expect(contenido).not.toContain("Felipe");
    expect(contenido).toContain("data-nombre");
  });
});
