// Novedades que se le muestran a cada persona la primera vez que entra
// despues de una actualizacion. Para anunciar otra tanda basta con cambiar
// VERSION_NOVEDADES y la lista: quien ya vio la anterior vuelve a ver esta.
//
// Se escribe para quien usa el sistema, no para quien lo programa: lo que va
// a notar en su trabajo, sin nombres tecnicos.

import { esCamilaSepulveda } from "./agendaEspecial";

export const VERSION_NOVEDADES = "2026-10-23";

export const NOVEDADES = [
  {
    titulo: "El cliente firma el recibido del informe",
    puntos: [
      "En el informe de actividades, «Enviar para firma» le manda al cliente un enlace para revisarlo y firmar el recibido desde el celular.",
      "Para firmar, al cliente le llega un código a su correo: así queda probado que fue él quien recibió.",
      "En el informe ves si ya lo abrió y quién firmó. «PDF con constancia» descarga el informe con la hoja de recibido firmada y un código QR de verificación.",
    ],
  },
  {
    titulo: "Correo de quien recibe en cada obra",
    puntos: [
      "Cada obra tiene ahora «Quién recibe los informes»: nombre y correo del residente o interventor del cliente.",
      "Es obligatorio: si falta, el sistema lo pide antes de registrar el avance del día. Se pide una sola vez por obra.",
      "Al aprobar una cotización se toma el contacto de la cotización, y el correo queda también en el directorio de clientes.",
    ],
  },
  {
    titulo: "Impresos y PDF",
    puntos: [
      "Todos los documentos usan la misma letra del programa, también la cotización que se envía por correo y las colillas.",
      "El informe tiene un encabezado nuevo, letra más grande y cada actividad sale junto con sus fotos.",
    ],
  },
];
// El mismo contenido, como correo para el equipo. Viaja como texto: la funcion
// de correo lo pinta dentro del marco de la empresa (cabecera y pie), igual
// que una cotizacion sin cifras.
export const ASUNTO_NOVEDADES = "Novedades del Sistema de Gestión Ingeanclajes";

export function textoCorreoNovedades(nombre, appUrl) {
  const trato = String(nombre || "").trim().split(" ")[0] || "Hola";
  const secciones = NOVEDADES.map((s) => [s.titulo.toUpperCase(), ...s.puntos.map((p) => `• ${p}`)].join("\n"));
  return [
    `${trato},`,
    "",
    "El sistema de gestión tiene mejoras importantes. Te invitamos a entrar y explorarlas.",
    ...(appUrl ? ["", `Entra aquí: ${appUrl}`] : []),
    "",
    secciones.join("\n\n"),
    "",
    "Si tienes la app instalada en el celular, ciérrala y ábrela de nuevo para recibir los cambios.",
    "",
    "Cualquier duda o error, escríbenos.",
    "",
    "Ingeanclajes S.A.S.",
  ].join("\n");
}

// Novedades para una persona en particular. Se muestran junto con las
// generales, aunque esa persona ya haya visto la tanda general, y cada una
// una sola vez (se recuerdan por su `id`). `para(user)` decide a quien le sale.
export const NOVEDADES_PERSONALES = [
  {
    id: "2026-10-23-eliminar-certificaciones",
    para: (user) => esCamilaSepulveda({ email: user?.email, nombre: user?.user_metadata?.nombre }),
    // Al principio el boton era solo de Camila; desde diciembre lo tiene todo
    // el que puede modificar certificaciones, asi que el aviso ya no lo dice.
    titulo: "Nuevo: eliminar certificaciones",
    puntos: [
      "En Certificaciones, cada certificación tiene ahora el botón «Eliminar».",
      "Antes de borrar te pide confirmar. Si la certificación ya se entregó, su código QR deja de validarla, y no se puede deshacer.",
    ],
  },
];

// Se guarda en los datos de la cuenta (user_metadata) para que quien ya las
// vio en el computador no las vuelva a ver en el celular. La copia local es
// el respaldo por si la cuenta no se pudo actualizar.
const claveLocal = (userId) => `novedades_vistas_${userId}`;
const clavePersonales = (userId) => `novedades_personales_vistas_${userId}`;

function generalesPendientes(user) {
  if (user.user_metadata?.novedades_vistas === VERSION_NOVEDADES) return false;
  try {
    if (localStorage.getItem(claveLocal(user.id)) === VERSION_NOVEDADES) return false;
  } catch { /* sin almacenamiento local: se decide solo por la cuenta */ }
  return true;
}

function personalesVistas(user) {
  const vistas = new Set(Array.isArray(user.user_metadata?.novedades_personales_vistas) ? user.user_metadata.novedades_personales_vistas : []);
  try {
    JSON.parse(localStorage.getItem(clavePersonales(user.id)) || "[]").forEach((id) => vistas.add(id));
  } catch { /* sin almacenamiento local */ }
  return vistas;
}

/** Lo que esta persona todavia no ha visto: { generales, personales }. */
export function novedadesDe(user) {
  if (!user) return { generales: [], personales: [] };
  const vistas = personalesVistas(user);
  return {
    generales: generalesPendientes(user) ? NOVEDADES : [],
    personales: NOVEDADES_PERSONALES.filter((n) => !vistas.has(n.id) && n.para(user)),
  };
}

export function novedadesPendientes(user) {
  const { generales, personales } = novedadesDe(user);
  return generales.length > 0 || personales.length > 0;
}

export async function marcarNovedadesVistas(supabase, user) {
  const vistas = [...new Set([...personalesVistas(user), ...novedadesDe(user).personales.map((n) => n.id)])];
  try {
    localStorage.setItem(claveLocal(user.id), VERSION_NOVEDADES);
    localStorage.setItem(clavePersonales(user.id), JSON.stringify(vistas));
  } catch { /* sin almacenamiento local */ }
  const { error } = await supabase.auth.updateUser({
    data: { novedades_vistas: VERSION_NOVEDADES, novedades_personales_vistas: vistas },
  });
  if (error) console.warn("No se pudo guardar que se vieron las novedades:", error.message);
}