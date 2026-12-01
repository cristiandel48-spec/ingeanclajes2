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

// Para los angulos se pasa a metros sobre un plano: en lo que mide una
// cubierta la curvatura de la Tierra no cuenta.
const M_POR_GRADO_LAT = 110540;
const mPorGradoLng = (lat) => 111320 * Math.cos((Number(lat) * Math.PI) / 180);
const aPlano = (origen, p) => ({
  x: (Number(p.lng) - Number(origen.lng)) * mPorGradoLng(origen.lat),
  y: (Number(p.lat) - Number(origen.lat)) * M_POR_GRADO_LAT,
});
const dePlano = (origen, v) => ({
  lat: Number(origen.lat) + v.y / M_POR_GRADO_LAT,
  lng: Number(origen.lng) + v.x / mPorGradoLng(origen.lat),
});

/**
 * Linea recta con Shift: lleva el punto bajo el cursor al angulo de 45° mas
 * cercano (0°, 45°, 90°…) respecto al tramo anterior. Los bordes de una
 * cubierta casi siempre son rectos entre si, y a pulso la linea queda torcida.
 * Sin tramo anterior se toman las lineas de la pantalla (horizontal y
 * vertical). Devuelve el punto ajustado y el angulo con el tramo anterior.
 */
export function ajustarAngulo(desde, cursor, anterior = null) {
  const v = aPlano(desde, cursor);
  const largo = Math.hypot(v.x, v.y);
  if (largo < 1e-6) return { punto: { lat: Number(cursor.lat), lng: Number(cursor.lng) }, angulo: null };
  const ref = anterior?.start && anterior?.end ? aPlano(anterior.start, anterior.end) : null;
  const base = ref && Math.hypot(ref.x, ref.y) > 1e-6 ? Math.atan2(ref.y, ref.x) : 0;
  const paso = Math.PI / 4;
  const giro = Math.round((Math.atan2(v.y, v.x) - base) / paso);
  const dir = base + giro * paso;
  // Se conserva lo que avanza el cursor en esa direccion, no su distancia.
  const avance = Math.max(0, v.x * Math.cos(dir) + v.y * Math.sin(dir));
  const punto = dePlano(desde, { x: avance * Math.cos(dir), y: avance * Math.sin(dir) });
  // Angulo entre los dos tramos tal como se ve en la cubierta (0 a 180°).
  const angulo = ref ? 180 - Math.abs(((((giro * 45) % 360) + 540) % 360) - 180) : null;
  return { punto, angulo };
}

/** El tramo que llega a un punto (para tomar su direccion al seguir la linea). */
export function tramoQueLlegaA(tramos, punto) {
  if (!punto) return null;
  const clave = claveDe(punto);
  const lista = Array.isArray(tramos) ? tramos : [];
  for (let i = lista.length - 1; i >= 0; i -= 1) {
    const t = lista[i];
    if (!t?.start || !t?.end) continue;
    if (claveDe(t.end) === clave) return t;
    // Si se sigue desde el comienzo de un tramo, se mira en sentido contrario.
    if (claveDe(t.start) === clave) return { start: t.end, end: t.start };
  }
  return null;
}

/** Metros por tipo de linea, que es como se cotiza. */
export function metrosPorTipo(tramos) {
  const totales = { LVH: 0, LVV: 0, CON: 0, ESC: 0 };
  (Array.isArray(tramos) ? tramos : []).forEach((t) => {
    const tipo = t?.tipo && t.tipo in totales ? t.tipo : "LVH";
    totales[tipo] += Number(t?.ml || 0);
  });
  Object.keys(totales).forEach((k) => { totales[k] = Number(totales[k].toFixed(2)); });
  return totales;
}

/** Rectangulo que encierra los tramos con puntos, o null si no hay. */
export function limitesDeTramos(tramos) {
  const puntos = (Array.isArray(tramos) ? tramos : [])
    .filter((t) => t?.start && t?.end)
    .flatMap((t) => [t.start, t.end]);
  if (!puntos.length) return null;
  return {
    sur: Math.min(...puntos.map((p) => Number(p.lat))),
    norte: Math.max(...puntos.map((p) => Number(p.lat))),
    oeste: Math.min(...puntos.map((p) => Number(p.lng))),
    este: Math.max(...puntos.map((p) => Number(p.lng))),
  };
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
