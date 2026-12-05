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

// Lo más que acepta la función para la imagen de la firma.
const MAX_FIRMA_CARACTERES = 380000;

/**
 * La imagen de una firma hecha en papel (escaneada o en foto), en PNG y de un
 * tamaño que la función acepte.
 *
 * Se pinta sobre blanco y se va achicando hasta que quepa: una foto de
 * celular en PNG pesa mucho más que un trazo dibujado.
 */
export async function imagenDeFirma(archivo) {
  if (!archivo.type.startsWith("image/")) throw new Error("El archivo debe ser una imagen (JPG o PNG).");
  const url = URL.createObjectURL(archivo);
  try {
    const imagen = await new Promise((resolver, rechazar) => {
      const img = new Image();
      img.onload = () => resolver(img);
      img.onerror = () => rechazar(new Error("No se pudo leer la imagen. Intente con otra."));
      img.src = url;
    });
    for (let lado = 700; lado >= 200; lado = Math.round(lado * 0.8)) {
      const escala = Math.min(1, lado / Math.max(imagen.width, imagen.height));
      const lienzo = document.createElement("canvas");
      lienzo.width = Math.max(1, Math.round(imagen.width * escala));
      lienzo.height = Math.max(1, Math.round(imagen.height * escala));
      const ctx = lienzo.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, lienzo.width, lienzo.height);
      ctx.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
      const png = lienzo.toDataURL("image/png");
      if (png.length <= MAX_FIRMA_CARACTERES) return png;
    }
    throw new Error("La imagen es demasiado pesada. Recórtela para que solo se vea la firma.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
