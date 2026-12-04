import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// La invitacion lee la sesion del contexto de la aplicacion; aqui se finge.
let sesion = {};
vi.mock("../context/AppDataContext", () => ({ useAppData: () => sesion }));

const almacen = () => {
  const datos = new Map();
  return {
    getItem: (k) => (datos.has(k) ? datos.get(k) : null),
    setItem: (k, v) => datos.set(k, String(v)),
    removeItem: (k) => datos.delete(k),
    key: (i) => [...datos.keys()][i] ?? null,
    get length() { return datos.size; },
  };
};

import AvisoGuiaPrograma from "./AvisoGuiaPrograma";
import { CLAVE_AVISO_GUIA, olvidarAhoraNoComisiones } from "../lib/avisosModulos";

const pintar = (membresia, props = {}) => {
  sesion = { membresia, authUserEmail: membresia?.email };
  return renderToStaticMarkup(<AvisoGuiaPrograma onVerGuia={() => {}} {...props} />);
};

const FELIPE = { nombre: "Felipe Bustamante", email: "felipe@prueba.local", role: "operator", activo: true, modulos: ["obras"] };
const CLAVE = `${CLAVE_AVISO_GUIA}:felipe@prueba.local`;

describe("AvisoGuiaPrograma", () => {
  beforeEach(() => {
    sesion = {};
    globalThis.localStorage = almacen();
    globalThis.sessionStorage = almacen();
  });

  it("a Felipe lo invita a ver la guía, con los dos botones", () => {
    const html = pintar(FELIPE);
    expect(html).toContain("Felipe, mira todo lo que el programa hace por ti");
    expect(html).toContain("Ver la guía");
    expect(html).toContain("Ahora no");
    expect(html).not.toContain("Ya lo vi");
  });

  it("no le sale a nadie más", () => {
    expect(pintar({ nombre: "Paola Escobar", email: "paola@prueba.local", role: "operator", activo: true })).toBe("");
    expect(pintar({ nombre: "Richard Buelvas", email: "richard@prueba.local", role: "operator", activo: true })).toBe("");
    expect(pintar({ nombre: "Camila Sepúlveda", email: "camila@prueba.local", role: "admin", activo: true })).toBe("");
    expect(pintar({ ...FELIPE, activo: false })).toBe("");
  });

  it("espera mientras haya otro aviso en pantalla", () => {
    expect(pintar(FELIPE, { pausado: true })).toBe("");
  });

  it("sigue saliendo mientras no complete las cinco veces", () => {
    globalThis.localStorage.setItem(CLAVE, "4");
    expect(pintar(FELIPE)).toContain("Ver la guía");
    globalThis.localStorage.setItem(CLAVE, "5");
    expect(pintar(FELIPE)).toBe("");
  });

  it("cerrada, no vuelve en esa sesión; al volver a entrar sí", () => {
    globalThis.sessionStorage.setItem(CLAVE, "1");
    expect(pintar(FELIPE)).toBe("");
    olvidarAhoraNoComisiones(globalThis.sessionStorage);
    expect(pintar(FELIPE)).toContain("Ver la guía");
  });
});
