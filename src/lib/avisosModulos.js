import { esCamilaSepulveda, esUsuarioCamila, esUsuarioCristian } from "./agendaEspecial";
import { puedeVer } from "./permisos";

// Claves de persistencia para los avisos de bienvenida de modulos.
export const CLAVE_AVISO_HORARIOS = "ingeanclajes_aviso_horarios_v2";
export const CLAVE_AVISO_INVENTARIO = "ingeanclajes_aviso_inventario_v2";
export const CLAVE_AVISO_COMISIONES = "ingeanclajes_aviso_comisiones_v1";
// Las novedades de una tanda. Para anunciar otra, se cambia la clave y el
// contenido de AvisoNovedades: quien vio esta, vuelve a ver la nueva.
export const CLAVE_AVISO_NOVEDADES = "ingeanclajes_aviso_novedades_2026_11";
// Mensaje solo para Camila Sepúlveda: la medicion sobre la foto de Google ya
// funciona. Se pidio que salga del martes 1 al jueves 3 de diciembre de 2026,
// una vez por dia; despues no vuelve a salir.
export const CLAVE_AVISO_MEDICION_GOOGLE = "ingeanclajes_aviso_medicion_google_v1";
export const DIAS_AVISO_MEDICION_GOOGLE = ["2026-12-01", "2026-12-02", "2026-12-03"];
// Invitacion a leer la guia del programa, para Felipe Bustamante, que es
// nuevo. Se pidio que le salga en cinco inicios de sesion, la abra o la salte:
// aqui no hay «ya lo vi», lo unico que la quita es haber salido cinco veces.
export const CLAVE_AVISO_GUIA = "ingeanclajes_aviso_guia_v1";
export const VECES_AVISO_GUIA = 5;

// Dias en que el instructivo de Comisiones vuelve a salir aunque la persona ya
// lo haya visto: se pidio repetirlo el lunes 30 de noviembre, el martes 1 y el
// miercoles 2 de diciembre de 2026, para que nadie lo pase por alto en la
// semana en que arranca la regla. Sale una vez por dia; pasado el miercoles
// vuelve a lo normal y quien ya lo vio no lo ve mas.
export const DIAS_REPETIR_AVISO_COMISIONES = ["2026-11-30", "2026-12-01", "2026-12-02"];

// En un dia de repeticion la marca de «ya lo vi» es propia de ese dia: la de
// dias anteriores no cuenta, y por eso el aviso vuelve a salir.
export function claveAvisoComisionesDelDia(claveBase, dia) {
  if (!claveBase) return "";
  return DIAS_REPETIR_AVISO_COMISIONES.includes(dia) ? `${claveBase}@${dia}` : claveBase;
}

// «Ahora no» oculta el instructivo de Comisiones durante la sesion, y esa
// marca vive en el almacen de la pestaña, que no se vacia al cerrar sesion:
// quien salia y volvia a entrar en la misma pestaña no lo veia mas. Se borra
// al iniciar y al cerrar sesion para que salga en cada ingreso. Las marcas de
// «ya lo vi» van en otro almacen y no se tocan.
// Lo mismo vale para el aviso de novedades, el de la medicion con Google y la
// invitacion a la guia (con sus dos marcas: la de «cerrada» y la de «contada»).
export function olvidarAhoraNoComisiones(almacen) {
  try {
    const prefijos = [
      `${CLAVE_AVISO_COMISIONES}:`,
      `${CLAVE_AVISO_NOVEDADES}:`,
      `${CLAVE_AVISO_MEDICION_GOOGLE}:`,
      `${CLAVE_AVISO_GUIA}:`,
    ];
    const claves = [];
    for (let i = 0; i < almacen.length; i += 1) {
      const clave = almacen.key(i);
      if (clave && prefijos.some((p) => clave.startsWith(p))) claves.push(clave);
    }
    claves.forEach((clave) => almacen.removeItem(clave));
  } catch {
    // Sin almacenamiento del navegador: no hay marca que borrar.
  }
}

// ¿Le falta ver el instructivo de Comisiones hoy? Para que el de novedades
// espere a que se cierre: salen de a uno.
export function avisoComisionesPendiente(membresia, authUserEmail, hoy) {
  const nombre = personaDestinoAvisoComisiones(membresia, authUserEmail);
  if (!nombre || !puedeVer(membresia, "comisiones")) return false;
  const clave = claveAvisoComisionesDelDia(claveAvisoUsuario(CLAVE_AVISO_COMISIONES, membresia, authUserEmail, nombre), hoy);
  return !leerMarcaAviso(localStorage, clave) && !leerMarcaAviso(sessionStorage, clave);
}

// El aviso de novedades: Paola Escobar, Richard Buelvas, Camila Sepúlveda y
// Cristian Flórez, los mismos de los recorridos de Horarios e Inventario.
// A Camila se la reconoce de forma estricta, como en Comisiones: con la
// deteccion amplia, al gerente -tambien Sepúlveda- le saldria «Hola Camila».
export function personaDestinoAvisoNovedades(membresia, authUserEmail) {
  if (!membresia || membresia.activo === false) return null;
  if (esCamilaSepulveda(membresia, authUserEmail)) return "Camila";
  const nombre = personaDestinoAviso(membresia, authUserEmail);
  return nombre === "Camila" ? null : nombre;
}

// ¿Le falta ver el recorrido de novedades? Para que el mensaje de la
// medicion con Google espere a que se cierre.
export function avisoNovedadesPendiente(membresia, authUserEmail) {
  const nombre = personaDestinoAvisoNovedades(membresia, authUserEmail);
  if (!nombre) return false;
  const clave = claveAvisoUsuario(CLAVE_AVISO_NOVEDADES, membresia, authUserEmail, nombre);
  return !leerMarcaAviso(localStorage, clave) && !leerMarcaAviso(sessionStorage, clave);
}

/**
 * Clave del mensaje de la medicion con Google para hoy, o "" si no le toca:
 * solo a Camila Sepúlveda (reconocida de forma estricta, como en Comisiones)
 * y solo en los dias pedidos. La marca es del dia: verlo el martes no lo
 * quita el miercoles.
 */
export function claveAvisoMedicionGoogle(membresia, authUserEmail, hoy) {
  if (!membresia || membresia.activo === false) return "";
  if (!esCamilaSepulveda(membresia, authUserEmail)) return "";
  if (!DIAS_AVISO_MEDICION_GOOGLE.includes(hoy)) return "";
  return `${claveAvisoUsuario(CLAVE_AVISO_MEDICION_GOOGLE, membresia, authUserEmail, "Camila")}@${hoy}`;
}

// El instructivo de Comisiones es solo para dos personas: Camila Sepúlveda,
// que es quien cobra la comision, y Cristian Flórez, que administra el modulo.
//
// A Camila se la reconoce de forma estricta (su correo, o nombre y apellido
// juntos): con la deteccion amplia de los otros avisos cualquier «Sepúlveda»
// -el gerente, por ejemplo- recibiria un mensaje que habla de SUS comisiones.
export function personaDestinoAvisoComisiones(membresia, authUserEmail) {
  if (!membresia || membresia.activo === false) return null;
  if (esCamilaSepulveda(membresia, authUserEmail)) return "Camila";
  if (esUsuarioCristian(membresia, authUserEmail)) return "Cristian";
  return null;
}

// Usuarios que reciben el recorrido interactivo al iniciar sesion:
// Paola Escobar, Richard Buelvas, Camila Sepulveda y Cristian Florez.
export function personaDestinoAviso(membresia, authUserEmail) {
  if (!membresia || membresia.activo === false) return null;
  if (esUsuarioCristian(membresia, authUserEmail)) return "Cristian";
  const email = String(membresia.email || authUserEmail || "").toLowerCase();
  const nombre = String(membresia.nombre || "").toLowerCase();
  const texto = `${nombre} ${email}`;
  if (texto.includes("cristian") || texto.includes("florez") || texto.includes("flórez")) return "Cristian";
  if (texto.includes("paola") || texto.includes("escobar")) return "Paola";
  if (texto.includes("richard") || texto.includes("buelvas")) return "Richard";
  if (esUsuarioCamila(membresia, authUserEmail)) return "Camila";
  return null;
}

export function claveAvisoUsuario(base, membresia, authUserEmail, nombre) {
  if (!nombre) return "";
  return `${base}:${String(membresia?.email || authUserEmail || nombre).toLowerCase()}`;
}

export function leerMarcaAviso(almacen, clave) {
  if (!clave) return false;
  try {
    return almacen.getItem(clave) === "1";
  } catch {
    return false;
  }
}

export function guardarMarcaAviso(almacen, clave) {
  if (!clave) return;
  try {
    almacen.setItem(clave, "1");
  } catch {
    // Sin almacenamiento disponible: el aviso se cierra igual en pantalla.
  }
}

// La invitacion a la guia es para Felipe Bustamante. Al dueño no le sale
// aunque su nombre tenga un «Felipe».
export function personaDestinoAvisoGuia(membresia, authUserEmail) {
  if (!membresia || membresia.activo === false) return null;
  if (esUsuarioCristian(membresia, authUserEmail)) return null;
  const texto = `${membresia.nombre || ""} ${membresia.email || authUserEmail || ""}`.toLowerCase();
  return texto.includes("felipe") || texto.includes("bustamante") ? "Felipe" : null;
}

export function claveAvisoGuia(membresia, authUserEmail) {
  return claveAvisoUsuario(CLAVE_AVISO_GUIA, membresia, authUserEmail, personaDestinoAvisoGuia(membresia, authUserEmail));
}

// Marca de «en esta sesion ya se conto». Va aparte de la de «cerrada» para
// que recargar la pagina con la invitacion abierta no gaste otra de las cinco.
const claveGuiaContada = (clave) => `${clave}#contada`;

// En cuantos inicios de sesion ha salido ya la invitacion en este navegador.
export function vecesAvisoGuia(almacen, clave) {
  if (!clave) return 0;
  try {
    const veces = Number.parseInt(almacen.getItem(clave), 10);
    return Number.isFinite(veces) && veces > 0 ? veces : 0;
  } catch {
    return 0;
  }
}

/**
 * ¿Sale la invitacion a la guia? Sale mientras no se haya cerrado en esta
 * sesion y queden veces por gastar. Si esta sesion ya se conto, sigue saliendo
 * hasta que se cierre, aunque con ella se hayan completado las cinco.
 * `local` guarda la cuenta (dura entre sesiones); `sesion`, las marcas de hoy.
 */
export function avisoGuiaPendiente(clave, local, sesion) {
  if (!clave) return false;
  if (leerMarcaAviso(sesion, clave)) return false;
  if (leerMarcaAviso(sesion, claveGuiaContada(clave))) return true;
  return vecesAvisoGuia(local, clave) < VECES_AVISO_GUIA;
}

// Suma un inicio de sesion a la cuenta, una sola vez por sesion.
export function contarAvisoGuia(clave, local, sesion) {
  if (!clave || leerMarcaAviso(sesion, claveGuiaContada(clave))) return;
  try {
    local.setItem(clave, String(vecesAvisoGuia(local, clave) + 1));
  } catch {
    // Sin almacenamiento no hay cuenta: la invitacion saldra en cada ingreso.
  }
  guardarMarcaAviso(sesion, claveGuiaContada(clave));
}

export function avisoModuloPendiente(base, modulo, membresia, authUserEmail) {
  const nombre = personaDestinoAviso(membresia, authUserEmail);
  if (!nombre || !puedeVer(membresia, modulo)) return false;
  const clave = claveAvisoUsuario(base, membresia, authUserEmail, nombre);
  return !leerMarcaAviso(localStorage, clave) && !leerMarcaAviso(sessionStorage, clave);
}
