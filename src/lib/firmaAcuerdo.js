// Firma del acuerdo de licencia de uso del software: lo que la página pública
// (?acuerdo=<token>) le pide a la función «firma-acuerdo».
//
// El texto del acuerdo no está en la aplicación: lo entrega la función solo a
// quien trae un enlace válido, porque lleva nombres y cédulas.

import { getSupabaseClient } from "./backend/supabaseClient";

const FUNCION = "firma-acuerdo";

async function invocar(accion, datos = {}) {
  const { data, error } = await getSupabaseClient().functions.invoke(FUNCION, { body: { accion, ...datos } });
  if (error) {
    let detalle = "";
    try {
      const cuerpo = await error.context?.clone?.().json();
      detalle = cuerpo?.error || cuerpo?.message || "";
    } catch { /* sin cuerpo JSON */ }
    throw new Error(detalle || "No se pudo conectar con el servicio de firma. Revise su conexión e intente de nuevo.");
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

/**
 * ¿Quien acaba de entrar tiene el acuerdo por firmar? Devuelve { enlace, limite } o null.
 *
 * Es un recordatorio, no un candado: si la función no contesta en tres
 * segundos, o falla, se entiende que no hay nada pendiente y se sigue.
 */
export async function enlaceAcuerdoPendiente() {
  try {
    const r = await Promise.race([
      invocar("pendiente"),
      new Promise((resolver) => setTimeout(() => resolver(null), 3000)),
    ]);
    return r?.pendiente && r.token
      ? { enlace: `${window.location.origin}/?acuerdo=${r.token}`, limite: r.limite || null }
      : null;
  } catch {
    return null;
  }
}

export const abrirAcuerdo =(token) => invocar("abrir", { token });
export const firmarAcuerdo = (token, datos) => invocar("firmar", { token, ...datos });
