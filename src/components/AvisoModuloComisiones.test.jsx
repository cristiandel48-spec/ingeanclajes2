import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// El aviso lee la sesion del contexto de la aplicacion; aqui se finge para
// pintarlo como lo veria cada persona.
let sesion = {};
vi.mock("../context/AppDataContext", () => ({ useAppData: () => sesion }));

// Las pruebas corren sin navegador: el aviso recuerda en estos dos almacenes
// si ya se vio.
const almacen = () => {
  const datos = new Map();
  return { getItem: (k) => (datos.has(k) ? datos.get(k) : null), setItem: (k, v) => datos.set(k, String(v)) };
};

import AvisoModuloComisiones from "./AvisoModuloComisiones";
import { CLAVE_AVISO_COMISIONES } from "../lib/avisosModulos";

const pintar = (membresia, props = {}) => {
  sesion = { membresia, authUserEmail: membresia?.email };
  return renderToStaticMarkup(<AvisoModuloComisiones {...props} />);
};

const CAMILA = { nombre: "Camila Sepúlveda", email: "camila@prueba.local", role: "admin", activo: true };
const CRISTIAN = { nombre: "Cristian Flórez", email: "cristian@prueba.local", role: "admin", activo: true };

describe("AvisoModuloComisiones", () => {
  beforeEach(() => {
    sesion = {};
    globalThis.localStorage = almacen();
    globalThis.sessionStorage = almacen();
  });

  it("a Camila le explica sus comisiones y que es solo consulta", () => {
    const html = pintar(CAMILA);
    expect(html).toContain("Hola Camila, ya puedes ver tus comisiones por ventas");
    expect(html).toContain("te genera una comisión del 2 %");
    expect(html).toContain("01 de dic de 2026");
    // El primer paso no habla de administrar pagos.
    expect(html).not.toContain("Control de pagos");
  });

  it("a Cristian le explica como administrar el modulo", () => {
    const html = pintar(CRISTIAN);
    expect(html).toContain("Hola Cristian, ya está listo el módulo de Comisiones por ventas");
    expect(html).toContain("a Camila Sepúlveda se le reconoce el 2 %");
    expect(html).toContain("Control de pagos");
    expect(html).not.toContain("ya puedes ver tus comisiones");
  });

  it("no le sale a nadie mas, aunque sea administrador o se apellide Sepúlveda", () => {
    expect(pintar({ nombre: "Jhon Jaime Sepúlveda", email: "gerencia@prueba.local", role: "admin", activo: true })).toBe("");
    expect(pintar({ nombre: "Paola Escobar", email: "paola@prueba.local", role: "manager", activo: true, modulos: ["horarios"] })).toBe("");
  });

  it("no sale si la persona no puede entrar al modulo", () => {
    expect(pintar({ ...CAMILA, role: "manager", modulos: ["cotizacion"] })).toBe("");
    expect(pintar({ ...CAMILA, activo: false })).toBe("");
  });

  it("espera mientras haya otro instructivo en pantalla", () => {
    expect(pintar(CAMILA, { pausado: true })).toBe("");
  });

  it("no vuelve a salir a quien ya lo vio", () => {
    globalThis.localStorage.setItem(`${CLAVE_AVISO_COMISIONES}:camila@prueba.local`, "1");
    expect(pintar(CAMILA)).toBe("");
    // A Cristian, que no lo ha visto, le sigue saliendo.
    expect(pintar(CRISTIAN)).toContain("Hola Cristian");
  });
});
