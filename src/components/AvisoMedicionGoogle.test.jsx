import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// La alerta lee la sesion del contexto de la aplicacion; aqui se finge.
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

import AvisoMedicionGoogle from "./AvisoMedicionGoogle";
import { CLAVE_AVISO_MEDICION_GOOGLE, olvidarAhoraNoComisiones } from "../lib/avisosModulos";

const pintar = (membresia, props = {}) => {
  sesion = { membresia, authUserEmail: membresia?.email };
  return renderToStaticMarkup(<AvisoMedicionGoogle onIrACotizaciones={() => {}} {...props} />);
};
const dia = (mes, d) => vi.setSystemTime(new Date(2026, mes, d, 9, 0, 0));

const CAMILA = { nombre: "Camila Sepúlveda", email: "camila@prueba.local", role: "admin", activo: true };

describe("AvisoMedicionGoogle", () => {
  beforeEach(() => {
    sesion = {};
    globalThis.localStorage = almacen();
    globalThis.sessionStorage = almacen();
    vi.useFakeTimers();
    dia(11, 1);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("a Camila le sale del martes 1 al jueves 3 de diciembre", () => {
    for (const d of [1, 2, 3]) {
      dia(11, d);
      expect(pintar(CAMILA)).toContain("Hola Camila, ya puedes medir con la foto de Google");
    }
  });

  it("ni antes ni después de esos días", () => {
    dia(10, 30);
    expect(pintar(CAMILA)).toBe("");
    dia(11, 4);
    expect(pintar(CAMILA)).toBe("");
  });

  it("no le sale a nadie más, aunque se apellide Sepúlveda", () => {
    expect(pintar({ nombre: "Jhon Jaime Sepúlveda", email: "gerencia@prueba.local", role: "admin", activo: true })).toBe("");
    expect(pintar({ nombre: "Paola Escobar", email: "paola@prueba.local", role: "admin", activo: true })).toBe("");
    expect(pintar({ nombre: "Cristian Flórez", email: "cristian@prueba.local", role: "admin", activo: true })).toBe("");
  });

  it("espera mientras haya otra alerta en pantalla", () => {
    expect(pintar(CAMILA, { pausado: true })).toBe("");
  });

  it("«Entendido» la quita por ese día; al día siguiente vuelve a salir", () => {
    globalThis.localStorage.setItem(`${CLAVE_AVISO_MEDICION_GOOGLE}:camila@prueba.local@2026-12-01`, "1");
    expect(pintar(CAMILA)).toBe("");
    dia(11, 2);
    expect(pintar(CAMILA)).toContain("Hola Camila");
  });

  it("«Ahora no» dura la sesión: al volver a entrar sale otra vez", () => {
    globalThis.sessionStorage.setItem(`${CLAVE_AVISO_MEDICION_GOOGLE}:camila@prueba.local@2026-12-01`, "1");
    expect(pintar(CAMILA)).toBe("");
    olvidarAhoraNoComisiones(globalThis.sessionStorage);
    expect(pintar(CAMILA)).toContain("Hola Camila");
  });

  it("ofrece ir a Cotizaciones solo si puede entrar", () => {
    expect(pintar(CAMILA)).toContain("Ir a Cotizaciones");
    expect(pintar({ ...CAMILA, role: "manager", modulos: ["comisiones"] })).not.toContain("Ir a Cotizaciones");
  });
});
