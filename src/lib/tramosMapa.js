// Puntos de los tramos medidos en el mapa: para poder arrastrarlos y para
// unir una linea nueva a una esquina que ya existe.
//
// Con la medicion en linea continua, el final de un tramo y el comienzo del
// siguiente son la misma esquina (mismas coordenadas). Al arrastrarla se
// tienen que mover los dos tramos juntos; si no, la linea se partiria.

import { distanciaEnMetros } from "./mapaEstatico";

const metros = (a, b) => Number(distanciaEnMetros(a, b).toFixed(2));

// Las coordenadas de una esquina compartida son el mismo numero copiado, asi
// que comparar con nueve decimales (menos de un milimetro) basta.
const claveDe = (p) => `${Number(p.lat).toFixed(9)},${Number(p.lng).toFixed(9)}`;

/**
 * Esquinas de los tramos, sin repetir, y que extremos de que tramos usan
 * cada una: [{ lat, lng, usos: [{ i, extremo: "start" | "end" }] }].
 * Los tramos escritos a mano, sin puntos, no tienen esquinas.
 */
export function verticesDeTramos(tramos) {
  const porClave = new Map();
  (Array.isArray(tramos) ? tramos : []).forEach((t, i) => {
    if (!t?.start || !t?.end) return;
    ["start", "end"].forEach((extremo) => {
      const p = t[extremo];
      const clave = claveDe(p);
      if (!porClave.has(clave)) porClave.set(clave, { lat: Number(p.lat), lng: Number(p.lng), usos: [] });
      porClave.get(clave).usos.push({ i, extremo });
    });
  });
  return [...porClave.values()];
}

/**
 * Mueve una esquina a un punto nuevo, en todos los tramos que la usan, y
 * vuelve a medir esos tramos. Mover un punto es volver a medir: si los
 * metros se habian corregido a mano, manda la medida nueva.
 */
export function moverVertice(tramos, vertice, nuevo) {
  const punto = { lat: Number(nuevo.lat), lng: Number(nuevo.lng) };
  return (Array.isArray(tramos) ? tramos : []).map((t, i) => {
    const usos = (vertice?.usos || []).filter((u) => u.i === i);
    if (!usos.length) return t;
    const movido = { ...t };
    usos.forEach((u) => { movido[u.extremo] = { ...punto }; });
    movido.ml = metros(movido.start, movido.end);
    return movido;
  });
}

let contador = 0;
/** Identificador de tramo que no se repite aunque se hagan dos en el mismo milisegundo. */
export function nuevoIdTramo() {
  contador += 1;
  return `m${Date.now()}${contador}`;
}

/** Tramo nuevo entre dos puntos, ya medido. */
export function tramoEntre(a, b, numero) {
  return {
    id: nuevoIdTramo(),
    tipo: "LVH",
    label: `LÍNEA ${numero}`,
    ml: metros(a, b),
    start: { lat: Number(a.lat), lng: Number(a.lng) },
    end: { lat: Number(b.lat), lng: Number(b.lng) },
  };
}
