// Lee una tarea de «Mis tareas» escrita a mano -«hacer cotizacion constructora
// aia envio todo al correo»- y saca lo que sirve para empezar la cotizacion:
// si es de cotizar, de que cliente habla y el celular si lo trae.
//
// Las tareas se escriben rapido, en minuscula y sin tildes, asi que todo se
// compara sin tildes ni mayusculas y por palabra completa.

import { claveRazonSocial } from "./quienRecibe";
import { sistemasDeTarea } from "./sistemasDeTarea";

const sinTildes = (s) => String(s || "")
  .normalize("NFD").replace(/[̀-ͯ]/g, "")
  .toLowerCase();

// Palabras de razon social que no distinguen a un cliente: casi todas las
// empresas se llaman «constructora algo» o «ingenieria algo». Si solo
// coincidiera una de estas, se elegiria cualquier constructora.
const GENERICAS = new Set([
  "constructora", "construcciones", "construccion", "ingenieria", "ingenieros",
  "grupo", "compania", "comercializadora", "industrias", "industria", "industrial",
  "servicios", "soluciones", "inversiones", "inmobiliaria", "promotora", "proyectos",
  "colombia", "colombiana", "sociedad", "empresa", "empresas", "corporacion",
  "fundacion", "asociacion", "obras", "civiles", "edificio", "conjunto",
  "residencial", "centro", "comercial", "planta", "sede", "the", "and",
  "del", "las", "los", "por", "para", "con", "sas", "ltda",
]);

/** ¿La tarea es de hacer o enviar una cotizacion? */
export function esTareaDeCotizacion(texto) {
  return /\bcotiz/.test(sinTildes(texto));
}

/** Primer celular colombiano (10 digitos que empiezan por 3) del texto. */
export function celularDeTarea(texto) {
  const m = String(texto || "").replace(/[\s.-]/g, "").match(/(?:^|\D)(3\d{9})(?!\d)/);
  return m ? m[1] : "";
}

// Palabras propias del nombre del cliente: sin forma juridica, sin las
// genericas y de 3 letras o mas («AIA» cuenta, «DE» no).
function palabrasPropias(nombre) {
  return sinTildes(claveRazonSocial(nombre))
    .split(" ")
    .filter((p) => p.length >= 3 && !GENERICAS.has(p));
}

/**
 * El cliente del que habla la tarea, o null si no se puede saber.
 *
 * Gana el que mas palabras propias tenga en el texto. Si dos empatan, no se
 * adivina: es mejor dejar el cliente en blanco que poner el equivocado en una
 * cotizacion.
 */
export function clienteDeTarea(texto, clientes = []) {
  const palabrasTarea = new Set(sinTildes(texto).replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean));
  let mejor = null;
  let puntos = 0;
  let empate = false;
  for (const c of clientes || []) {
    const propias = palabrasPropias(c?.nombre);
    if (!propias.length) continue;
    const coinciden = propias.filter((p) => palabrasTarea.has(p)).length;
    if (!coinciden) continue;
    if (coinciden > puntos) { mejor = c; puntos = coinciden; empate = false; }
    else if (coinciden === puntos && claveRazonSocial(c.nombre) !== claveRazonSocial(mejor?.nombre)) empate = true;
  }
  return empate ? null : mejor;
}

/**
 * Borrador para abrir una cotizacion nueva desde la tarea: el cliente con los
 * datos de su ficha, el celular si la tarea lo trae, los sistemas que nombra
 * (tipo y lineas del catalogo, ver sistemasDeTarea) y la tarea de origen, para
 * marcarla como hecha al guardar la cotizacion.
 */
export function borradorDesdeTarea(tarea, clientes = [], catalogoItems = []) {
  const c = clienteDeTarea(tarea?.texto, clientes);
  const celular = celularDeTarea(tarea?.texto);
  const { tipoCotizacion, items } = sistemasDeTarea(tarea?.texto, catalogoItems);
  return {
    nueva: true,
    tareaId: tarea?.id || null,
    tipoCotizacion,
    cliente: c?.nombre || "",
    nit: c?.nit || "",
    contacto: c?.contacto || "",
    contactoEmail: c?.email || c?.contactoEmail || "",
    telefono: celular || c?.telefono || "",
    ciudad: c?.ciudad || "",
    direccion: c?.direccion || "",
    items,
  };
}
