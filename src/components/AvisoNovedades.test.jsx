import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// El aviso lee la sesion del contexto de la aplicacion; aqui se finge para
// pintarlo como lo veria cada persona.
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

import AvisoNovedades, { contenidoNovedades } from "./AvisoNovedades";
import { CLAVE_AVISO_NOVEDADES, olvidarAhoraNoComisiones } from "../lib/avisosModulos";

const pintar = (membresia, props = {}) => {
  sesion = { membresia, authUserEmail: membresia?.email };
  return renderToStaticMarkup(<AvisoNovedades {...props} />);
};

const CRISTIAN = { nombre: "Cristian Flórez", email: "cristian@prueba.local", role: "admin", activo: true };
const CAMILA = { nombre: "Camila Sepúlveda", email: "camila@prueba.local", role: "admin", activo: true };
const PAOLA = { nombre: "Paola Escobar", email: "paola@prueba.local", role: "manager", activo: true, modulos: ["cotizacion", "obras", "horarios"] };
const RICHARD = { nombre: "Richard Buelvas", email: "richard@prueba.local", role: "manager", activo: true, modulos: ["certificaciones", "informes"] };

const titulos = (membresia) => contenidoNovedades(membresia).pasos.map((p) => p.titulo);

describe("AvisoNovedades", () => {
  beforeEach(() => {
    sesion = {};
    globalThis.localStorage = almacen();
    globalThis.sessionStorage = almacen();
  });

  it("les sale a Paola, Richard, Camila y Cristian con su nombre", () => {
    expect(pintar(PAOLA)).toContain("Hola Paola, esto es lo nuevo del sistema");
    expect(pintar(RICHARD)).toContain("Hola Richard, esto es lo nuevo del sistema");
    expect(pintar(CAMILA)).toContain("Hola Camila, esto es lo nuevo del sistema");
    expect(pintar(CRISTIAN)).toContain("Hola Cristian, esto es lo nuevo del sistema");
  });

  it("no le sale al gerente aunque se apellide Sepúlveda, ni a otras personas", () => {
    expect(pintar({ nombre: "Jhon Jaime Sepúlveda", email: "gerencia@prueba.local", role: "admin", activo: true })).toBe("");
    expect(pintar({ nombre: "Pedro Pérez", email: "pedro@prueba.local", role: "admin", activo: true })).toBe("");
    expect(pintar({ ...PAOLA, activo: false })).toBe("");
  });

  it("en la portada destaca la medición con Google a quien cotiza", () => {
    const html = pintar(PAOLA);
    expect(html).toContain("Medición con Google");
    expect(html).toContain("Novedades · noviembre de 2026");
  });

  it("a cada quien le muestra solo lo de sus módulos", () => {
    // Paola cotiza, maneja obras y horarios: medicion, cotizacion, acta y Horarios.
    expect(titulos(PAOLA)).toEqual([
      "Medir sobre el mapa, ahora con Google",
      "Del mapa a la cotización",
      "Acta de entrega",
      "Horarios más ágil",
    ]);
    // Richard certifica e informa: nada de la medicion ni del acta.
    expect(titulos(RICHARD)).toEqual(["Certificaciones con sus fichas técnicas", "Informe de actividades"]);
    // Cristian, administrador, lo ve todo.
    expect(titulos(CRISTIAN)).toHaveLength(6);
  });

  it("espera mientras haya otro instructivo en pantalla", () => {
    expect(pintar(CRISTIAN, { pausado: true })).toBe("");
  });

  it("no vuelve a salir a quien ya lo vio", () => {
    globalThis.localStorage.setItem(`${CLAVE_AVISO_NOVEDADES}:paola@prueba.local`, "1");
    expect(pintar(PAOLA)).toBe("");
    expect(pintar(RICHARD)).toContain("Hola Richard");
  });

  it("«Ahora no» dura la sesión: al volver a entrar sale otra vez", () => {
    globalThis.sessionStorage.setItem(`${CLAVE_AVISO_NOVEDADES}:paola@prueba.local`, "1");
    expect(pintar(PAOLA)).toBe("");
    olvidarAhoraNoComisiones(globalThis.sessionStorage);
    expect(pintar(PAOLA)).toContain("Hola Paola");
  });
});
