import { describe, it, expect } from "vitest";
import {
  CLAVE_AVISO_COMISIONES,
  CLAVE_AVISO_GUIA,
  CLAVE_AVISO_HORARIOS,
  VECES_AVISO_GUIA,
  avisoGuiaPendiente,
  claveAvisoGuia,
  contarAvisoGuia,
  guardarMarcaAviso,
  olvidarAhoraNoComisiones,
  personaDestinoAvisoGuia,
  vecesAvisoGuia,
} from "./avisosModulos";

// Un almacen como el del navegador, con lo justo para recorrerlo y borrar.
const almacen = (inicial = {}) => {
  const datos = new Map(Object.entries(inicial));
  return {
    get length() { return datos.size; },
    key: (i) => [...datos.keys()][i] ?? null,
    getItem: (k) => (datos.has(k) ? datos.get(k) : null),
    setItem: (k, v) => datos.set(k, String(v)),
    removeItem: (k) => datos.delete(k),
    claves: () => [...datos.keys()],
  };
};

describe("olvidarAhoraNoComisiones", () => {
  it("borra el «Ahora no» de Comisiones, el de siempre y el de cada día", () => {
    const sesion = almacen({
      [`${CLAVE_AVISO_COMISIONES}:camila@prueba.local`]: "1",
      [`${CLAVE_AVISO_COMISIONES}:camila@prueba.local@2026-12-01`]: "1",
      [`${CLAVE_AVISO_COMISIONES}:cristian@prueba.local@2026-12-02`]: "1",
    });
    olvidarAhoraNoComisiones(sesion);
    expect(sesion.claves()).toEqual([]);
  });

  it("no toca las marcas de otros avisos ni lo demás que haya en la sesión", () => {
    const sesion = almacen({
      [`${CLAVE_AVISO_HORARIOS}:camila@prueba.local`]: "1",
      [`${CLAVE_AVISO_COMISIONES}:camila@prueba.local`]: "1",
      ingeanclajes_recarga_por_version: "1",
    });
    olvidarAhoraNoComisiones(sesion);
    expect(sesion.claves()).toEqual([
      `${CLAVE_AVISO_HORARIOS}:camila@prueba.local`,
      "ingeanclajes_recarga_por_version",
    ]);
  });

  it("no falla si el navegador no deja usar el almacén", () => {
    const roto = { get length() { throw new Error("bloqueado"); } };
    expect(() => olvidarAhoraNoComisiones(roto)).not.toThrow();
    expect(() => olvidarAhoraNoComisiones(undefined)).not.toThrow();
  });
});

describe("invitación a la guía del programa", () => {
  const FELIPE = { nombre: "Felipe Bustamante", email: "felipe@prueba.local", role: "operator", activo: true };
  const CLAVE = `${CLAVE_AVISO_GUIA}:felipe@prueba.local`;

  // Un inicio de sesión: la pestaña arranca limpia, sale la invitación (si le
  // toca), se cuenta y la persona la cierra con cualquiera de los botones.
  const entrar = (local) => {
    const sesion = almacen();
    const salio = avisoGuiaPendiente(CLAVE, local, sesion);
    if (salio) {
      contarAvisoGuia(CLAVE, local, sesion);
      guardarMarcaAviso(sesion, CLAVE);
    }
    return salio;
  };

  it("es solo para Felipe", () => {
    expect(personaDestinoAvisoGuia(FELIPE)).toBe("Felipe");
    expect(claveAvisoGuia(FELIPE)).toBe(CLAVE);
    expect(personaDestinoAvisoGuia({ ...FELIPE, activo: false })).toBe(null);
    expect(personaDestinoAvisoGuia({ nombre: "Paola Escobar", email: "paola@prueba.local", activo: true })).toBe(null);
    expect(personaDestinoAvisoGuia({ nombre: "Camila Sepúlveda", email: "camila@prueba.local", activo: true })).toBe(null);
    expect(claveAvisoGuia({ nombre: "Richard Buelvas", email: "richard@prueba.local", activo: true })).toBe("");
    expect(personaDestinoAvisoGuia(null)).toBe(null);
  });

  it("al dueño no le sale aunque se llame Felipe", () => {
    expect(personaDestinoAvisoGuia({ nombre: "Cristian Felipe Flórez", email: "cristiandel48@gmail.com", role: "admin", activo: true })).toBe(null);
  });

  it("sale en cinco inicios de sesión y en el sexto ya no", () => {
    const local = almacen();
    const salidas = Array.from({ length: 7 }, () => entrar(local));
    expect(salidas).toEqual([true, true, true, true, true, false, false]);
    expect(vecesAvisoGuia(local, CLAVE)).toBe(VECES_AVISO_GUIA);
  });

  it("cerrarla no la quita: en el siguiente ingreso vuelve a salir", () => {
    const local = almacen();
    const sesion = almacen();
    contarAvisoGuia(CLAVE, local, sesion);
    guardarMarcaAviso(sesion, CLAVE);
    expect(avisoGuiaPendiente(CLAVE, local, sesion)).toBe(false);
    expect(avisoGuiaPendiente(CLAVE, local, almacen())).toBe(true);
  });

  it("recargar la página con la invitación abierta no gasta otra vez", () => {
    const local = almacen();
    const sesion = almacen();
    contarAvisoGuia(CLAVE, local, sesion);
    contarAvisoGuia(CLAVE, local, sesion);
    contarAvisoGuia(CLAVE, local, sesion);
    expect(vecesAvisoGuia(local, CLAVE)).toBe(1);
    expect(avisoGuiaPendiente(CLAVE, local, sesion)).toBe(true);
  });

  it("en la quinta vez sigue en pantalla hasta que la cierre, aunque recargue", () => {
    const local = almacen({ [CLAVE]: "4" });
    const sesion = almacen();
    contarAvisoGuia(CLAVE, local, sesion);
    expect(vecesAvisoGuia(local, CLAVE)).toBe(5);
    expect(avisoGuiaPendiente(CLAVE, local, sesion)).toBe(true);
    guardarMarcaAviso(sesion, CLAVE);
    expect(avisoGuiaPendiente(CLAVE, local, sesion)).toBe(false);
  });

  it("salir y volver a entrar en la misma pestaña cuenta como otro ingreso", () => {
    const local = almacen();
    const sesion = almacen();
    contarAvisoGuia(CLAVE, local, sesion);
    guardarMarcaAviso(sesion, CLAVE);
    olvidarAhoraNoComisiones(sesion);
    expect(sesion.claves()).toEqual([]);
    expect(avisoGuiaPendiente(CLAVE, local, sesion)).toBe(true);
    contarAvisoGuia(CLAVE, local, sesion);
    expect(vecesAvisoGuia(local, CLAVE)).toBe(2);
  });

  it("una cuenta dañada o un navegador sin almacén no la rompen", () => {
    expect(vecesAvisoGuia(almacen({ [CLAVE]: "hola" }), CLAVE)).toBe(0);
    expect(vecesAvisoGuia(undefined, CLAVE)).toBe(0);
    expect(avisoGuiaPendiente("", almacen(), almacen())).toBe(false);
    expect(() => contarAvisoGuia(CLAVE, undefined, undefined)).not.toThrow();
  });
});
